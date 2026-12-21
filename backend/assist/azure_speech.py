import os
import re
from xml.sax.saxutils import escape, quoteattr

import requests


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
