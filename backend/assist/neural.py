import asyncio
import hashlib
import os

import edge_tts
from django.core.cache import cache
from django.http import HttpResponse
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .views import mask_sensitive, summary_permissions
from .azure_speech import speech_config, synthesize_azure

VOICE = "ko-KR-SunHiNeural"
RATE = "-5%"


class SpeechInput(serializers.Serializer):
    text = serializers.CharField(max_length=1000)


async def synthesize(text):
    audio = bytearray()
    async for chunk in edge_tts.Communicate(text, VOICE, rate=RATE).stream():
        if chunk["type"] == "audio":
            audio.extend(chunk["data"])
        if len(audio) > 1_000_000:
            raise ValueError("Speech audio limit exceeded")
    if not audio:
        raise ValueError("Speech provider returned no audio")
    return bytes(audio)


class NeuralSpeechView(APIView):
    def get_permissions(self):
        return summary_permissions()

    def post(self, request):
        payload = SpeechInput(data=request.data)
        payload.is_valid(raise_exception=True)
        text = mask_sensitive(payload.validated_data["text"])
        config = speech_config()
        voice = (os.getenv("AZURE_SPEECH_VOICE", "").strip() or VOICE) if config else VOICE
        provider = "azure:" + config[1] if config else "edge"
        fingerprint = hashlib.sha256((provider + voice + RATE + text).encode()).hexdigest()
        key = "screenmate:tts:" + fingerprint
        audio = cache.get(key)
        if audio is None:
            try:
                if config:
                    audio = synthesize_azure(text, config, voice)
                else:
                    audio = asyncio.run(asyncio.wait_for(synthesize(text), timeout=15))
            except Exception:
                return Response({"detail": "자연스러운 음성을 준비하지 못했어요."}, status=503)
            cache.set(key, audio, 300)
        response = HttpResponse(audio, content_type="audio/mpeg")
        response["Cache-Control"] = "no-store"
        response["X-ScreenMate-Voice-Provider"] = "azure" if config else "edge"
        return response
