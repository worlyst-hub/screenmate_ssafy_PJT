from rest_framework.throttling import SimpleRateThrottle
import base64
import hashlib
import os
import secrets
from datetime import timedelta
from urllib.parse import urlsplit

import qrcode
from qrcode.image.svg import SvgPathFillImage
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.crypto import constant_time_compare
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from assist.llm import LLMUnavailable, model_config
from assist.transcription import SpeechRecognitionError, recognize_upload
from assist.views import mask_sensitive

from .models import Utterance, VoiceSession

PAIR_TTL = timedelta(minutes=5)
IDLE_TTL = timedelta(minutes=30)


def token_digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def inactive():
    return Response({"detail": "연결이 만료되었거나 종료됐어요."}, status=410)


def session_data(session):
    return {"id": session.pk, "status": session.status,
            "expires_at": session.expires_at, "last_active_at": session.last_active_at}


class SessionList(APIView):
    def post(self, request):
        origin = os.getenv("SCREENMATE_WEB_ORIGIN", "http://localhost:5173").strip().rstrip("/")
        parsed = urlsplit(origin)
        local = parsed.hostname in {"localhost", "127.0.0.1"}
        if (not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path
                or (parsed.scheme != "https" and not (parsed.scheme == "http" and local))):
            return Response({"detail": "휴대폰용 HTTPS 웹 주소를 설정해 주세요."}, status=503)
        now = timezone.now()
        session = VoiceSession.objects.create(user=request.user, expires_at=now + PAIR_TTL, last_active_at=now)
        pair_url = f"{origin}/remote/{session.code}"
        image = qrcode.make(pair_url, image_factory=SvgPathFillImage)
        qr_image = "data:image/svg+xml;base64," + base64.b64encode(image.to_string()).decode()
        return Response({**session_data(session), "code": session.code,
                         "pair_url": pair_url, "qr_image": qr_image}, status=201)


class SessionDetail(APIView):
    def get(self, request, pk):
        session = get_object_or_404(VoiceSession, pk=pk, user=request.user)
        if session.status == VoiceSession.Status.CLOSED or session.expires_at <= timezone.now():
            return inactive()
        return Response(session_data(session))

    def delete(self, request, pk):
        session = get_object_or_404(VoiceSession, pk=pk, user=request.user)
        VoiceSession.objects.filter(pk=session.pk).update(status=VoiceSession.Status.CLOSED, phone_token_hash="")
        return Response(status=204)


class PairInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=["connected"])


class PairByCode(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, code):
        session = get_object_or_404(VoiceSession, code=code)
        if session.expires_at <= timezone.now() or session.status != VoiceSession.Status.WAITING:
            return inactive()
        return Response({"status": session.status, "expires_at": session.expires_at})

    def patch(self, request, code):
        payload = PairInput(data=request.data)
        payload.is_valid(raise_exception=True)
        session = get_object_or_404(VoiceSession, code=code)
        now = timezone.now()
        phone_token = secrets.token_urlsafe(32)
        updated = VoiceSession.objects.filter(pk=session.pk, status=VoiceSession.Status.WAITING,
                                             expires_at__gt=now).update(
            status=VoiceSession.Status.CONNECTED, expires_at=now + IDLE_TTL, last_active_at=now,
            phone_token_hash=token_digest(phone_token),
        )
        if not updated:
            return inactive()
        session.refresh_from_db()
        try:
            whisper = bool(model_config("GMS_STT_MODEL"))
        except LLMUnavailable:
            whisper = False
        return Response({**session_data(session), "phone_token": phone_token, "whisper": whisper})


class UtteranceInput(serializers.Serializer):
    text = serializers.CharField(max_length=300, required=False)
    audio = serializers.FileField(required=False)

    def validate(self, attrs):
        if len(attrs) != 1:
            raise serializers.ValidationError("문장 또는 WAV 음성 하나를 보내 주세요.")
        return attrs


class PhoneAudioThrottle(SimpleRateThrottle):
    rate = "10/min"
    scope = "phone-audio"

    def get_cache_key(self, request, view):
        return f"phone-audio:{view}"


class UtteranceList(APIView):
    def get_permissions(self):
        return [AllowAny()] if self.request.method == "POST" else super().get_permissions()

    def get(self, request, pk):
        session = get_object_or_404(VoiceSession, pk=pk, user=request.user)
        if session.status == VoiceSession.Status.CLOSED or session.expires_at <= timezone.now():
            return inactive()
        cursor = serializers.IntegerField(min_value=0, max_value=2**63 - 1)
        try:
            after = cursor.run_validation(request.query_params.get("after", 0))
        except serializers.ValidationError as error:
            return Response({"after": error.detail}, status=400)
        utterances = session.utterances.filter(pk__gt=after).order_by("pk").values("id", "text", "created_at")[:50]
        return Response({"status": session.status, "items": list(utterances)})

    def post(self, request, pk):
        session = get_object_or_404(VoiceSession, pk=pk)
        token = request.headers.get("X-ScreenMate-Phone-Token", "")
        if session.status == VoiceSession.Status.CLOSED or session.expires_at <= timezone.now():
            return inactive()
        if len(token) != 43 or not constant_time_compare(token_digest(token), session.phone_token_hash):
            return Response({"detail": "휴대폰 연결 정보가 없어요."}, status=403)
        payload = UtteranceInput(data=request.data)
        payload.is_valid(raise_exception=True)
        if "audio" in payload.validated_data:
            if not PhoneAudioThrottle().allow_request(request, session.user_id):
                return Response({"detail": "음성 요청이 많아요. 잠시 뒤 다시 시도해 주세요."}, status=429)
            try:
                text = recognize_upload(payload.validated_data["audio"])
            except SpeechRecognitionError as error:
                return Response({"detail": str(error)}, status=error.status)
        else:
            text = mask_sensitive(payload.validated_data["text"])
        now = timezone.now()
        with transaction.atomic():
            updated = VoiceSession.objects.filter(
                pk=pk, status=VoiceSession.Status.CONNECTED, expires_at__gt=now,
                phone_token_hash=session.phone_token_hash,
            ).update(last_active_at=now, expires_at=now + IDLE_TTL)
            if not updated:
                return inactive()
            item = Utterance.objects.create(session=session, text=text)
        return Response({"id": item.pk, "text": item.text, "created_at": item.created_at}, status=201)


class PhoneHistory(APIView):
    def get(self, request):
        rows = Utterance.objects.filter(session__user=request.user).order_by("-pk")
        return Response(list(rows.values("id", "text", "created_at")[:20]))

    def delete(self, request):
        Utterance.objects.filter(session__user=request.user).delete()
        return Response(status=204)
