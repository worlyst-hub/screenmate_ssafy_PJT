import io
import os
import re
import wave
from xml.sax.saxutils import escape, quoteattr

import requests
from rest_framework import serializers
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .views import mask_sensitive, summary_permissions

MAX_WAV_BYTES = 16 * 32000 + 4096


def speech_config():
    key = os.getenv("AZURE_SPEECH_KEY", "").strip()
    region = os.getenv("AZURE_SPEECH_REGION", "").strip().lower()
    resource = os.getenv("AZURE_SPEECH_RESOURCE_NAME", "").strip().lower()
    if not key or not re.fullmatch(r"[a-z0-9]+", region):
        return None
    return key, region, resource


def synthesize_azure(text, config, voice):
    key, region, _ = config
    ssml = (
        '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ko-KR">'
        f'<voice name={quoteattr(voice)}><prosody rate="-5%">{escape(text)}</prosody></voice></speak>'
    )
    with requests.post(
        f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1",
        headers={"Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml",
                 "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3"},
        data=ssml.encode(),
        timeout=(4, 12),
        stream=True,
        allow_redirects=False,
    ) as response:
        response.raise_for_status()
        audio = bytearray()
        for chunk in response.iter_content(16384):
            audio.extend(chunk)
            if len(audio) > 1_000_000:
                raise ValueError("음성 파일이 너무 깁니다.")
    if not audio:
        raise ValueError("음성 데이터가 없습니다.")
    return bytes(audio)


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
    config = speech_config()
    if config is None or not re.fullmatch(r"[a-z0-9-]+", config[2]):
        raise SpeechRecognitionError("Azure Speech 키, 리전, 리소스 이름을 확인해 주세요.", 503)
    try:
        audio = read_wav(upload)
    except (ValueError, EOFError, wave.Error) as error:
        raise SpeechRecognitionError("16kHz 모노 WAV 음성을 보내 주세요.", 400) from error
    key, _, resource = config
    try:
        response = requests.post(
            f"https://{resource}.cognitiveservices.azure.com/stt/speech/recognition/conversation/cognitiveservices/v1",
            params={"language": "ko-KR", "format": "simple"},
            headers={"Ocp-Apim-Subscription-Key": key,
                     "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000", "Accept": "application/json"},
            data=audio,
            timeout=(4, 15),
            allow_redirects=False,
        )
        if response.status_code in (401, 403):
            raise SpeechRecognitionError("Azure Speech 키와 리소스 설정을 확인해 주세요.", 503)
        response.raise_for_status()
        result = response.json()
    except (requests.RequestException, ValueError) as error:
        raise SpeechRecognitionError("Azure 음성 인식에 연결할 수 없어요.", 502) from error
    transcript = result.get("DisplayText", "") if isinstance(result, dict) and result.get("RecognitionStatus") == "Success" else ""
    if not isinstance(transcript, str) or not transcript.strip():
        raise SpeechRecognitionError("음성을 알아듣지 못했어요. 다시 말하거나 직접 입력해 주세요.", 422)
    return mask_sensitive(transcript.strip())[:300]


class TranscriptionView(APIView):
    parser_classes = [MultiPartParser, FormParser]

    def get_permissions(self):
        return summary_permissions()

    def post(self, request):
        payload = SpeechUpload(data=request.data)
        payload.is_valid(raise_exception=True)
        try:
            return Response({"transcript": recognize_upload(payload.validated_data["audio"])})
        except SpeechRecognitionError as error:
            return Response({"detail": str(error)}, status=error.status)
