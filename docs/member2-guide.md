# 팀원 2 시작 안내 (설치 · 개발 목록)

팀원 1이 만든 틀(T-01~T-07) 위에서 팀원 2가 바로 개발을 시작할 수 있도록 정리한 문서입니다.
설계 기준은 [SKETCH.md](../SKETCH.md), 공통 규칙은 [AGENTS.md](../AGENTS.md), 웹 페이지 기획은 [web-pages.md](./web-pages.md)입니다.

---

## 1. 먼저 할 일 (코드 전에)

1. **틀 리뷰**: 아래 세 가지를 읽고 의견 주기. 합의해야 `master`에 병합합니다
   - SKETCH 변경: 커뮤니티 "설정 나눔"(2-4장), 웹 SPA 10페이지와 담당(8장·10장), 웹 SPA 음성 기능은 확장이 맡음
   - 공동 약속: [T-05](./tasks/T-05.md) 메시지 형식 `{ type, payload }`, [T-07](./tasks/T-07.md) 메뉴 `ctx` 약속
   - [T-01](./tasks/T-01.md) 버전 고정: Python 3.11, Node.js 26
2. **`master` 병합**: 합의한 뒤 두 사람이 `sunhwan` → `master` 병합
3. **`NH` 브랜치 시작**: `master`에서 만든다 (아래 2-2)

---

## 2. 설치 절차 (Windows 기준)

### 2-1. 준비물

| 도구 | 버전 | 확인 명령 |
|------|------|----------|
| Git | 최신 | `git --version` |
| Python | **3.11** | `py -3.11 --version` |
| Node.js | **26** (LTS, `.nvmrc`) | `node --version` |
| Chrome | 최신 | – |

PowerShell에서 가상환경 스크립트가 막히면 한 번만 실행합니다.

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

### 2-2. 저장소 받기 · 브랜치

```powershell
git clone https://github.com/worlyst-hub/screenmate_ssafy_PJT.git
cd screenmate_ssafy_PJT
git checkout master
git pull
git checkout -b NH
git push -u origin NH
```

- `master` 병합 전에 미리 보고 싶으면 `git checkout sunhwan`으로 봅니다 (이 브랜치에 커밋하지 않기)
- 작업은 항상 `NH`에서 하고, `master` 병합은 두 사람이 상의한 뒤에만 합니다

### 2-3. 백엔드 (Django)

```powershell
cd backend
py -3.11 -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
python manage.py migrate
python manage.py test
python manage.py runserver
```

- `.env`에 `GMS_API_KEY`를 넣습니다. **`.env`는 절대 커밋하지 않습니다** (`.gitignore`에 들어 있음)
- 키가 없거나 비용을 아끼고 싶으면 `LLM_MOCK=True`로 두고 가짜 응답으로 개발합니다
- 확인: `http://127.0.0.1:8000/api/health/` → `{"status": "ok"}`
- 관리자 화면이 필요하면 `python manage.py createsuperuser` 후 `http://127.0.0.1:8000/admin/`

### 2-4. 웹 SPA (Vue 3)

백엔드를 켜 둔 채로 새 터미널에서:

```powershell
cd web
npm install
copy .env.example .env
npm run dev
```

- 주소: `http://localhost:5173` (포트 5173 고정. 백엔드 CORS 기본값과 같음)
- 다른 Vite 서버가 5173을 쓰고 있으면 "Found another Vite dev process" 오류가 납니다. 그 서버를 끄고 다시 실행합니다

### 2-5. 확장 프로그램 (Chrome)

```powershell
cd extension
npm install
npm run build
```

1. Chrome 주소창에 `chrome://extensions` → 오른쪽 위 **개발자 모드** 켜기
2. **압축해제된 확장 프로그램을 로드합니다** → `extension/dist` 폴더 선택
3. 아무 일반 사이트(예: 네이버)를 새로고침 → 오른쪽 끝에 **ScreenMate 손잡이**가 보이면 성공
4. `Alt+S` 또는 손잡이 클릭 → "ScreenMate 쉬운 화면 (준비 중)" 오버레이가 켜지고 꺼짐
5. 코드를 고치면: `npm run build` → 확장 카드의 새로고침(↻) → **사이트 탭도 새로고침**

- `Alt+S`가 안 되면 `chrome://extensions/shortcuts`에서 단축키 확인
- 확장 ID는 아직 PC마다 다릅니다 (ID 고정은 팀원 1이 웹→확장 연결 때 진행)

### 2-6. 무엇을 켜 두고 개발하나

| 작업 | 켜 둘 것 |
|------|---------|
| 확장 + 백엔드 (대부분) | 터미널 1: `backend/`에서 `python manage.py runserver`. 확장은 서버가 아니라 빌드 파일이라 코드를 고칠 때마다 `npm run build` → 확장 새로고침 → 사이트 새로고침 |
| 폰 말하기 화면 (`/remote/:code`) | 터미널 1: Django `runserver` + 터미널 2: `web/`에서 `npm run dev` |
| (선택) 확장 자동 빌드 | 터미널 3: `extension/`에서 `npm run dev`. content·`menu/`만 자동으로 다시 빌드되고, `background/`·`offscreen/`은 `npm run build`를 직접 실행 |

### 2-7. 테스트

```powershell
python manage.py test               # backend/ 에서
node --test extension/src/          # 저장소 루트에서 (공동 스키마 + 가짜 실행기)
```

---

## 3. 주소 모음

| 무엇 | 주소 |
|------|------|
| 백엔드 상태 확인 | `http://127.0.0.1:8000/api/health/` |
| 백엔드 관리자 | `http://127.0.0.1:8000/admin/` |
| 웹 SPA | `http://localhost:5173` |
| **폰 말하기 화면 (개발용)** | **`http://localhost:5173/remote/test`** |
| 폰 말하기 화면 (실제) | `https://<배포 주소>/remote/{code}` (확장 메뉴의 QR에 들어갈 주소) |

- 폰 말하기 화면은 웹 SPA 메뉴에 링크가 없습니다. **주소를 직접 입력**해서 들어갑니다 (개발 중에도 같음)
- `test`는 시험용 코드입니다. 진짜 코드 확인(없는 코드 404, 만료 410)은 `remote` API를 만든 뒤 연결합니다
- 폰에서 마이크를 쓰려면 **HTTPS가 필요**합니다. PC에서는 `localhost`로 개발하고, 폰 시험은 ngrok 같은 터널이나 배포 주소로 합니다

---

## 4. 팀원 2 개발 목록

담당 영역: `extension/src/menu/`·`offscreen/`·`background/`, `backend/assist`·`lexicon`·`remote`, `web/src/views/RemoteView.vue`의 말하기 기능

### 4-1. 먼저 정할 것 (팀원 2가 정함)

- [ ] GMS 모델·호출 방식
- [ ] STT 방식: Web Speech API(브라우저) vs GMS
- [ ] TTS: `chrome.tts` 한국어 음성 품질 확인
- [ ] 코드 스타일·포매터 (웹·확장 공통으로 쓸지)
- [ ] 디자인 기준값(색·글꼴·간격), 안내 문구 말투 → 팀원 1이 웹에도 반영
- [ ] 지원할 음성 명령 문장 목록 (30문장 테스트 기준)
- [ ] 실행 전 확인이 필요한 버튼 단어 목록 (결제·제출·삭제·송금 등)
- [ ] 메뉴 버튼 이름 목록 (`menu_buttons` 값, 웹 설정 페이지와 공유)

### 4-2. 백엔드

| 앱 | 할 일 | SKETCH |
|----|------|--------|
| `lexicon` | `EasyTerm` 모델, 국립국어원 데이터 수집 `manage.py collect_easy_terms`, **fixture 500개 이상** `lexicon/fixtures/easy_terms.json`, `GET /api/easy-terms/` (목록·검색·`?words=` 여러 낱말 조회) | 2-3, 6, 7 |
| `assist` | `masking.py`(전화·주민·계좌번호 가림), `llm.py`(GMS 호출 + `LLM_MOCK`), `prompts.py`, `POST /api/summaries/`(`content_hash` 캐시: 있으면 200, 새로 만들면 201, LLM 실패 503), `intent_rules.py` + `POST /api/voice-commands/`(말 → Command), `GET /api/users/me/voice-commands/` | 2-3, 5-1, 5-2, 6, 9 |
| `remote` | `VoiceSession`(5분·1회용 코드), `Utterance`, `/api/voice-sessions/` API 6개 (생성·코드 확인·상태 변경·말 보내기·말 조회·종료) | 2-5, 6, 7 |

- 앱마다 `urls.py`를 따로 만들고 `config/urls.py`에는 `include` 한 줄만 추가합니다 (두 사람이 같은 파일을 크게 고치면 충돌)
- `config/settings.py`도 필요한 줄만 추가합니다 (예: `GMS_API_KEY`, `LLM_MOCK` 읽기)
- API 키는 `backend/.env`에서만 읽고, 로그에 남기지 않습니다

### 4-3. 확장 프로그램

| 폴더 | 할 일 | 참고 |
|------|------|------|
| `menu/` | `mountMenu(container, ctx)` 안에 메뉴 채우기: 🎤 말하기 · 요약 듣기 · 쉬운 화면 켜기/끄기 · 글자 크게 · 폰으로 말하기(QR) · 연결 끊기. 펼치기·접기, 설정값(`menu_side`, `menu_open`, `menu_buttons`) 반영 | [T-07](./tasks/T-07.md) `ctx` 약속, SKETCH 2-5 |
| `offscreen/` | STT(음성 인식) → 인식된 말을 `SPEECH_TEXT`로 background에 보내기 | SKETCH 3장, 5-2 |
| `background/` | API 통신(토큰 첨부), `PAGE_PARSED` → 요약 요청, `SPEECH_TEXT` → 규칙 매칭·`/api/voice-commands/` → `RUN_COMMAND`로 현재 탭에 보내기, `SPEAK` → `chrome.tts`(`tts_rate`), 설정 조회 → `chrome.storage.local`, 폰 연결 polling | SKETCH 4-4, 5장 |

- 메시지는 `shared/messages.js`의 상수와 함수(`sendMessage`, `sendToTab`, `receiveMessage`)만 씁니다
- **메뉴 ↔ content는 메시지가 아니라 `ctx` 함수**로 부릅니다 (같은 JS 안에서 돌기 때문)
- 지금 실행기는 가짜라서 `RUN_COMMAND`를 보내면 "뒤로 갈게요 (준비 중)" 같은 결과만 돌아옵니다. 팀원 1이 실제 실행기를 만들면 그대로 진짜 동작합니다
- 실제 페이지 내용(PageModel)은 팀원 1의 DOM 수집 전까지 **가짜 PageModel 3개**(`shared/mocks/`)로 개발합니다
- `shared/`를 바꿔야 하면 PR 설명에 변경 전/후 JSON을 적고 팀원 1 리뷰를 받습니다

### 4-4. 웹 SPA (한 페이지만)

- `/remote/:code` (`web/src/views/RemoteView.vue`): 화면 틀은 팀원 1이 만들어 둠. 팀원 2는 그 안에
  - 코드 확인(`GET /api/voice-sessions/{code}/`), 연결됨 표시(`PATCH`)
  - 🎤 말하기(폰 브라우저 음성 인식) + 큰 입력창(받아쓰기 대비) → `POST .../utterances/`
  - 만료(410)·없는 코드(404) 안내, 연결 끊기
- 웹 SPA의 다른 페이지에는 음성 기능을 넣지 않습니다 (확장이 웹 페이지 위에서도 동작하므로)

### 4-5. 문서 · 테스트

- [ ] 요구사항 정의서, API 명세(`assist`·`lexicon`·`remote`)
- [ ] **데이터 출처·이용 조건** (국립국어원 데이터, 공공누리 유형) → README
- [ ] 프롬프트 설계서, 생성형 AI 활용 정리 → README
- [ ] 음성 명령 30문장 테스트, 요약이 쉬운지 점검, 시연 시나리오

---

## 5. 팀원 1을 기다려야 하는 것 (그동안 대신 쓸 것)

| 기다리는 것 | 그동안 |
|------------|--------|
| DOM 수집(실제 PageModel) | `shared/mocks/`의 가짜 PageModel 3개 |
| 실제 실행기(클릭·입력·스크롤) | 가짜 실행기 (`content/executor.js`) |
| 웹 → 확장 토큰 전달, 확장 ID 고정 | 로그인 API로 받은 토큰을 개발용으로 `chrome.storage.local`에 직접 넣어 사용 |
| 웹 설정 페이지 (`SETTINGS_UPDATED`) | `GET /api/users/me/settings/`를 직접 불러 값 사용 |

---

## 6. 작업 규칙 요약 (AGENTS.md)

- Back-end는 Django만, Front-end는 Vue 3와 순수 JS만 (React·FastAPI·CRXJS 금지)
- 커밋 접두어 `feat:` `fix:` `docs:` `refactor:` `test:` `chore:`, 한 커밋에 한 가지 목적
- 커밋 금지: `.env`, `node_modules/`, `dist/`, `venv/`, `db.sqlite3`, `*.pem`
- 상대 영역은 상의 없이 크게 바꾸지 않기 (팀원 1: `content/`, `accounts`·`recommend`·`community`, `web/` 대부분)
- 기능을 구현하면 README 진행 현황을 갱신
