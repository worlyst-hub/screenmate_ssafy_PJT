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
| PC·휴대폰 녹음 인식 | GMS 공통 키와 주소, `GMS_STT_MODEL=whisper-1`, `LLM_MOCK=False` |
| Azure 음성 출력(선택) | `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `AZURE_SPEECH_RESOURCE_NAME`. 음성 이름은 `AZURE_SPEECH_VOICE`로 선택 |
| 네이버 웹문서 검색 | `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` |
| 휴대폰 QR | 휴대폰에서 열 수 있는 웹 HTTPS 주소를 `SCREENMATE_WEB_ORIGIN`에 입력. `ALLOWED_HOSTS`와 `CORS_ALLOWED_ORIGINS`는 배포 주소에 맞춰 설정 |

테스트는 `python manage.py test`로 실행합니다.

## 무료 쉬운 말 풀이

`python manage.py loaddata easy_terms`로 사전을 준비합니다. 로그인 후
`POST /api/simplify/`에 `Authorization: Token <로그인 토큰>`과
`Content-Type: application/json`을 지정합니다.

```json
{"text":"가드닝을 배워요."}
```

```json
{"text":"가드닝(생활 원예)을 배워요.","matches":[{"term":"가드닝","alternative":"생활 원예"}]}
```

최대 5,000자까지 받으며 서버 내부 사전만 사용합니다. 첫 등장에만 풀이를 붙이고
사전에 없는 말은 그대로 둡니다. 일부 조사만 인식하며 문장 전체를 재작성하지 않습니다.

## 외부 서비스 설정

비밀값은 서버의 환경변수 또는 이 디렉터리의 로컬 `.env`에만 넣습니다.
브라우저용 VITE 변수나 Git에 넣지 마세요. 변경 후 서버를 다시 시작합니다.

- GMS 자유 질문은 `LLM_MOCK=False`가 필요합니다. 교육용 콘솔에서 허용된
  Chat Completions 모델 ID와 HTTPS 주소를 확인합니다. 서버가
  `/chat/completions`를 붙이므로 주소에서 그 부분은 제외합니다.
  `POST /api/answers/`에 `{"text":"브라우저란 무엇인가요?"}`를 전송해 확인합니다.
- 네이버는 NAVER API HUB 웹 문서 검색을 구독한 앱의 ID와 Secret을 사용합니다.
  `GET /api/search/?query=국립국어원`으로 확인합니다.
- GMS 기본 주소는 `https://gms.ssafy.io/gmsapi/api.openai.com/v1`입니다.
  녹음은 `/audio/transcriptions`로 보내고, 답변과 AI 요약은 `/chat/completions`에서
  `gpt-5.4-mini`로 생성합니다. 녹음 질문은 두 모델의 크레딧을 모두 사용합니다.
  키보드 입력은 Whisper를 건너뜁니다. `LLM_MOCK=True`면 두 모델의 호출을 모두 끕니다.
  음성 인식에는 Azure 설정이 필요 없습니다.
- 공개 서버에서는 DEBUG를 끄고 별도 SECRET_KEY를 사용합니다. 실서비스 호출은
  각 제공자의 잔여 크레딧과 요금을 먼저 확인합니다.


## 통합본 API 빠른 참조

PC 요청은 로그인 토큰을 사용합니다. AI·음성·검색 API는 사용자당 분당 총 15회, 휴대폰 녹음 전송은 연결 소유자 기준 분당 10회까지 시도합니다. 현재 캐시 기반 제한은 프로세스별로 동작합니다.

| 방식 | 경로 | 용도 |
|---|---|---|
| POST | /api/rewrites/ | text 최대 2,000자, AI 문장 변환. 숫자가 달라지면 422 |
| POST | /api/answers/ | text 최대 1,000자, 한국어 질문 |
| POST | /api/transcriptions/ | audio 필드에 16kHz 모노 16비트 WAV, 최대 16초 |
| POST | /api/speech/ | text를 음성으로 변환 |
| GET | /api/search/?query=검색어 | 기본은 다음 검색 링크, provider=naver 요청 시 키가 있으면 네이버 API 사용 |
| POST | /api/voice-sessions/ | PC에서 연결 생성 |
| PATCH | /api/voice-sessions/{code}/ | 휴대폰에서 1회 연결 |
| POST | /api/voice-sessions/{id}/utterances/ | 휴대폰 토큰과 text 또는 audio 전송 |
| GET | /api/voice-sessions/{id}/utterances/?after=0 | PC에서 새 문장 조회 |
| GET · DELETE | /api/users/me/phone-history/ | 최근 20건 조회 또는 본인 기록 전체 삭제 |

휴대폰 전용 서버는 루트 README 절차로 실행합니다. 개발용 Django 서버는 상시 배포에 사용하지 마세요.
