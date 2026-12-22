import io
import wave

import requests
from rest_framework import serializers
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response

from .llm import LLMUnavailable, model_config
from .views import AssistView, mask_sensitive

MAX_WAV_BYTES = 16 * 32000 + 4096


def read_wav(upload):
    if upload.size > MAX_WAV_BYTES:
        raise ValueError
    raw = upload.read(MAX_WAV_BYTES + 1)
    with wave.open(io.BytesIO(raw)) as source:
        if (source.getnchannels(), source.getsampwidth(), source.getframerate()) != (1, 2, 16000):
            raise ValueError
        frames = source.getnframes()
        if not 1600 <= frames <= 16 * 16000 or len(source.readframes(frames)) != frames * 2:
            raise ValueError
    return raw


class SpeechUpload(serializers.Serializer):
    audio = serializers.FileField()


class SpeechRecognitionError(Exception):
    def __init__(self, message, status):
        super().__init__(message)
        self.status = status


def recognize_upload(upload):
    try:
        config = model_config("GMS_STT_MODEL")
    except LLMUnavailable:
        config = None
    if not config:
        raise SpeechRecognitionError("GMS 음성 인식 설정을 확인하거나 직접 입력해 주세요.", 503)
    endpoint, key, model = config
    try:
        audio = read_wav(upload)
    except (ValueError, EOFError, wave.Error) as error:
        raise SpeechRecognitionError("16kHz 모노 WAV 음성을 보내 주세요.", 400) from error
    try:
        response = requests.post(
            endpoint + "/audio/transcriptions",
            headers={"Authorization": "Bearer " + key},
            data={"model": model, "language": "ko", "response_format": "json"},
            files={"file": ("speech.wav", audio, "audio/wav")},
            timeout=(4, 15),
            allow_redirects=False,
        )
        if response.status_code in (401, 403):
            raise SpeechRecognitionError("GMS 키와 음성 모델 사용 권한을 확인해 주세요.", 503)
        if response.status_code == 429:
            raise SpeechRecognitionError("GMS 사용 한도에 도달했어요. 직접 입력해 주세요.", 429)
        if response.status_code != 200:
            raise SpeechRecognitionError("GMS 음성 인식 요청에 실패했어요.", 502)
        result = response.json()
    except (requests.RequestException, ValueError) as error:
        raise SpeechRecognitionError("GMS 음성 인식에 연결할 수 없어요.", 502) from error
    transcript = result.get("text") if isinstance(result, dict) else None
    if not isinstance(transcript, str) or not transcript.strip():
        raise SpeechRecognitionError("음성을 알아듣지 못했어요. 다시 말하거나 직접 입력해 주세요.", 422)
    return mask_sensitive(transcript.strip())[:300]


class TranscriptionView(AssistView):
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        payload = SpeechUpload(data=request.data)
        payload.is_valid(raise_exception=True)
        try:
            return Response({"transcript": recognize_upload(payload.validated_data["audio"])})
        except SpeechRecognitionError as error:
            return Response({"detail": str(error)}, status=error.status)
