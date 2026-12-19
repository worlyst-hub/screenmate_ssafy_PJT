# ScreenMate 백엔드

Django 5.2와 Django REST Framework 기반 API 서버입니다. 자유 질문에 대한 LLM 답변, 쉬운 본문 요약, 쉬운 말 사전, 네이버 웹문서 검색, 한국어 음성 인식과 음성 출력, 휴대폰 QR 연결을 제공합니다.

## 로컬 실행

백엔드 폴더에서 가상환경을 활성화한 뒤 다음 명령을 실행합니다.

```powershell
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py migrate
python manage.py loaddata easy_terms
python manage.py runserver
```

`/api/health/`에서 서버를 확인합니다. 이미 `.env`가 있으면 기존 파일을 사용합니다.

| 용도 | `.env` 항목 |
|---|---|
| 자유 질문과 LLM 요약 | `GMS_API_KEY`, `GMS_BASE_URL`, `GMS_MODEL`, `LLM_MOCK=False` |
| 음성 인식과 출력 | `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `AZURE_SPEECH_RESOURCE_NAME`. 음성 이름은 `AZURE_SPEECH_VOICE`로 선택 |
| 네이버 웹문서 검색 | `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` |
| 휴대폰 QR | 휴대폰에서 열 수 있는 웹 HTTPS 주소를 `SCREENMATE_WEB_ORIGIN`에 입력. `ALLOWED_HOSTS`와 `CORS_ALLOWED_ORIGINS`는 배포 주소에 맞춰 설정 |

테스트는 `python manage.py test`로 실행합니다.
