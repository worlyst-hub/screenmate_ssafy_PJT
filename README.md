# screenmate_ssafy_PJT

SSAFY*1학기*최종\_관통프로젝트 "AI기반 보조 디지털 이용 서비스"

> **ScreenMate** — ATM의 확대모드처럼, 어떤 웹사이트든 크고 쉬운 화면으로 바꿔 주는 디지털 이용 보조 서비스
> 대상: 디지털 이용 취약계층 (노인 · 저시력자)

## 문서 안내

[공동 시연 준비와 배포 방법](DEPLOY.md)

| 문서                     | 역할                                                                              |
| ------------------------ | --------------------------------------------------------------------------------- |
| [SKETCH.md](./SKETCH.md) | **설계 기준.** 무엇을 왜 어떻게 만들지 정한 문서. 개발 방향·기준이 바뀔 때만 수정 |
| README.md (이 문서)      | **진행 기록이자 제출 문서.** SKETCH를 기준으로 실제 구현한 내용을 계속 반영       |

## 진행 현황

| 구분 | 기능 | 설계 (SKETCH) | 구현 |
|------|------|:---:|:---:|
| 보조 기능 | F3 화면 재구성 (오버레이: 쉬운 화면) | ✅ | ✅ (번호 겹침·작은 글자 정리 남음) |
| 보조 기능 | F1 쉬운 요약 · 읽어 주기 (TTS) | ✅ | 🔄 (구현됨, GMS 키 넣고 통합 확인 남음) |
| 보조 기능 | F2 음성 조작 (STT → 명령 → 실제 클릭) | ✅ | 🔄 (실행기·폰 음성 질문 구현, 통합 확인 남음) |
| 보조 기능 | 페이지 안 메뉴 | ✅ | ✅ (접근성 보완 남음) |
| 보조 기능 | 폰 연결 (QR) | ✅ | 🔄 (구현됨, 실기기 확인 남음) |
| 필수 요구사항 | 추천 — 기능 추천 ("많이 쓰는 기능") | ✅ | ✅ |
| 필수 요구사항 | API 활용 (LLM · 음성 인식 · TTS · 공공 데이터) | ✅ | 🔄 (GMS·Whisper STT·네이버 검색 연결, 키 넣고 확인 남음) |
| 필수 요구사항 | 커뮤니티 — 설정 나눔 (CRUD + 내 설정에 적용) | ✅ | ✅ |
| 필수 요구사항 | RESTful 원칙 | ✅ | ✅ |
| 필수 요구사항 | Git 활용 | ✅ | 🔄 |
| 필수 요구사항 | API Key 관리 | ✅ | ✅ (`backend/.env`에만, `.env.example`만 커밋) |
| 필수 요구사항 | 데이터 확보 — 쉬운 말 사전 500개 이상 fixture | ✅ | ✅ (1,331건) |
| 필수 요구사항 | 페이지 다양성 — 웹 SPA | ✅ | ✅ (12개 경로) |

⬜ 시작 전 · 🔄 진행 중 · ✅ 완료 (2026-12-21 기준)

## 기술 스택

- Back-end: Django 5.2 · Django REST Framework (Python 3.11)
- Front-end: Vue 3 SPA (Vue Router · Pinia · Axios · Bootstrap 5.3)
- Chrome 확장 프로그램: Manifest V3 · Vite · Vue 3
- AI: GMS(LLM) — 요약 · 의도 분석 · 기능 분류

## 내 컴퓨터에서 시작하기

Python 3.11 이상, Node.js LTS와 npm, Chrome을 준비합니다. Windows PowerShell에서 폴더를 연 뒤 처음 한 번만 다음 명령을 실행합니다.

```powershell
python setup_screenmate.py --demo
```

새 가상환경과 누락된 환경 파일을 만들고, DB 마이그레이션, 사전 로딩, 웹·확장 빌드를 실행합니다. 기존 회원이나 활동 데이터가 있으면 예시 추가를 거부합니다. 이때는 `--demo`를 빼고 실행하세요. 기존 환경 파일은 덮어쓰지 않습니다. 기존 파일에 예시 비밀키가 남아 있다면 고유한 값으로 교체하세요.

두 터미널을 프로젝트 루트에서 각각 열어 실행합니다.

```powershell
.\backend\venv\Scripts\python.exe backend/manage.py runserver
```

```powershell
npm --prefix web run dev
```

macOS와 Linux에서는 첫 명령의 파이썬 경로를 `backend/venv/bin/python`으로 바꿉니다. Chrome의 `chrome://extensions`에서 개발자 모드를 켜고 **압축해제된 확장 프로그램을 로드**로 `extension/dist`를 선택합니다. [PC 웹](http://localhost:5173)에 가입하고 로그인하면 확장에도 인증 정보가 전달됩니다. 변경된 확장을 다시 로드한 후에는 기존 사이트 탭도 새로고침하세요.

## 무료 기능과 GMS

- 키 없이 이용할 수 있는 기능은 단어 풀이, 규칙 기반 요약, 추천, 게시글·댓글·좋아요, 휴대폰 키보드 입력, 네이버 검색 링크입니다. 브라우저 음성 인식은 지원 기기에서만 보이며 외부 음성 처리가 발생할 수 있습니다.
- AI를 사용하려면 `backend/.env`의 아래 다섯 항목만 수정하고 Django를 다시 시작합니다. 실제 키는 Git이나 VITE 변수에 넣지 마세요.
- `LLM_MOCK=True`이면 GMS를 호출하지 않습니다. False일 때 요약·답변·문장 변환·자동 관심사 분석 등에 크레딧이 들 수 있습니다. 녹음은 Whisper를 추가로 사용합니다. 휴대폰 자동 질문은 기본으로 꺼져 있습니다.
- Azure를 설정하지 않으면 서버는 Edge TTS로 음성을 시도합니다. 재생 실패 시 확장은 Chrome 음성, 웹은 기기 음성을 시도합니다. 음성·요약용 텍스트가 외부 서비스로 전송될 수 있습니다.

```dotenv
GMS_API_KEY=
GMS_BASE_URL=https://gms.ssafy.io/gmsapi/api.openai.com/v1
GMS_MODEL=gpt-5.4-mini
GMS_STT_MODEL=whisper-1
LLM_MOCK=False
```

## 실제 휴대폰 시연

1. PC에서 웹과 Django를 실행합니다. PC 웹과 확장의 주소는 로컬로 유지합니다. 휴대폰용 웹 파일은 `npm --prefix web run build`로 갱신합니다.
2. [Cloudflare Quick Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/)을 사용할 경우 별도 창에서 `cloudflared tunnel --url http://127.0.0.1:8142`를 실행합니다. 학교나 회사의 네트워크 규정을 확인하세요.
3. 발급된 HTTPS 주소만 `backend/.env`의 `SCREENMATE_WEB_ORIGIN`에 넣고 PC용 Django를 재시작합니다. 같은 파일의 ALLOWED_HOSTS나 CORS에 와일드카드를 넣지 마세요.
4. 별도 터미널에서 `.\backend\venv\Scripts\python.exe backend/manage.py runserver 127.0.0.1:8142 --settings=config.phone_settings --noreload`를 실행합니다. 휴대폰 화면·정적 파일·연결·전송만 제공합니다. 두 프로세스는 같은 SQLite 파일을 씁니다.
5. [PC 연결 화면](http://localhost:5173/remote)에서 QR을 생성해 5분 이내에 휴대폰 기본 카메라로 스캔하고 연결합니다. 키보드 입력 → PC 전송을 먼저 시험하세요. 휴대폰에서 녹음을 사용하려면 HTTPS와 마이크 권한이 필요합니다. 연결 후 30분간 전송하지 않으면 만료됩니다.
6. 시연 후 연결을 끊고 터널과 8142 서버를 종료합니다. 필요하면 내 설정 → 내 이용 기록에서 휴대폰 문장을 삭제합니다. 만료만으로 문장이 지워지지는 않습니다. 주소가 바뀌면 3단계부터 다시 진행하세요.

이 구성은 단기 시연용입니다. 일반 개발 서버와 Vite는 터널에 공개하지 마세요.

## 검증 명령

```powershell
.\backend\venv\Scripts\python.exe backend/manage.py test backend
npm --prefix web run build
npm --prefix extension run build
cd extension
node --test
```

## 이전 버전 실행 확인 (2026-12-21, 팀원 1 로컬)

새로 받은 상태에서 위 순서대로 설치·실행해 확인했다.

| 확인한 것 | 결과 |
|------|------|
| 백엔드 `manage.py test` | 35개 통과 |
| 확장 `node --test "extension/src/**/*.test.js"` | 162개 통과 |
| 확장 `npm run build` | 성공 |
| `migrate`, `loaddata easy_terms` · `community_examples` | 성공 (사전 1,331건) |
| 웹: 회원가입 → 설정 저장 | 가입하면 바로 로그인돼 설정 화면으로 이동, 글자 1.2배·고대비 저장 후 새로고침해도 유지 |
| 웹: 커뮤니티 글쓰기 · 좋아요 · 댓글 | 확인 창을 거쳐 올라가고, 글에 내 설정이 첨부됨 |
| Chrome 확장 | 웹 로그인이 확장에도 넘어감. 쉬운 화면에 고대비·글자 120% 적용, 카드 → 상세 → 처음으로 동작. 메뉴 버튼 20px · 높이 54px |

확인하지 못한 것: `Alt+S` 실제 키 입력, GMS 키가 필요한 요약·AI 답변, 외부 사이트(네이버 등)에서의 쉬운 화면, 폰 QR 실기기

남은 개선점
- 메뉴(1~5번)와 쉬운 화면(1~8번) 번호가 동시에 보여 "3번 눌러 줘"가 헷갈린다. "★ 많이 쓰는 기능" 칸은 "5 ★ 1 ↓ 설치하기"처럼 번호가 두 개 붙는다
- 쉬운 화면을 열어도 메뉴가 펼쳐진 채 남아 카드 일부를 가리고, 메뉴에는 고대비가 적용되지 않는다
- 20px보다 작은 글자: 메뉴 음성 안내 문구 17px, 쉬운 화면 "★ 많이 쓰는 기능"·번호 배지 19.2px(16px × 1.2)
- 메뉴 버튼에 `aria-label`이 없고, "질문하기"·"네이버에서 검색"에는 번호가 없다
- 웹에서도 위쪽 메뉴와 본문 버튼 번호가 겹친다 (예: 글 상세의 "5 로그아웃"과 "5 삭제")

---

아래는 제출용 항목입니다. 개발을 진행하며 채웁니다.

## 팀원 정보 및 업무 분담

| 팀원   | 브랜치    | 담당                                                                                                            |
| ------ | --------- | --------------------------------------------------------------------------------------------------------------- |
| 팀원 1 | `sunhwan` | F3 화면 재구성(확장 content · 오버레이), 기능 추천, 회원, 웹 SPA 전체, 커뮤니티(설정 나눔), 확장 ID · 로그인 틀 |
| 팀원 2 | `NH`      | F1 요약 · F2 음성 · TTS · 페이지 안 메뉴 · 폰 연결(QR · 말하기 기능), 쉬운 말 사전                              |

## 목표 서비스 및 실제 구현 정도

복잡한 웹페이지의 조작 요소를 크게 표시하고, 낯선 표현과 음성 입력을 지원합니다. 회원 설정, 관심사, 클릭 기록, 페이지별 추천, 설정 나눔과 휴대폰 연결을 구현했습니다. 브라우저에서 접근할 수 없는 내부 페이지, 다른 출처의 일부 프레임과 캔버스는 수집에 제한이 있습니다.

## 데이터베이스 모델링

```mermaid
erDiagram
    USER ||--|| USER_SETTING : settings
    USER ||--o| USER_INTEREST : topics
    USER ||--o{ ACTION_LOG : clicks
    USER ||--o{ VOICE_COMMAND : requests
    USER ||--o{ VOICE_SESSION : connects
    VOICE_SESSION ||--o{ UTTERANCE : receives
    USER ||--o{ POST : writes
    USER ||--o{ COMMENT : comments
    POST ||--o{ COMMENT : contains
    USER ||--o{ POST_LIKE : likes
    POST ||--o{ POST_LIKE : receives
    EASY_TERM {
        int id PK
        string term
        string alternative
        string variants
        int source_row UK
    }
```

UserSetting은 회원 생성 신호로 만들고 공유 글에는 작성 당시 설정을 복사합니다. PostLike는 회원·게시글 조합의 중복을 막습니다. 요약은 5분 캐시에 두며 휴대폰 발화는 연결별로 텍스트를 저장합니다. VoiceCommand에는 요청한 명령 종류와 시각만 기록합니다. 요약은 별도 테이블에 저장하지 않습니다.

## 추천 알고리즘 기술 설명

현재 페이지의 버튼마다 기능 중요도 30%, 화면 위치 20%, 다른 이용자의 최근 30일 클릭 비율 30%, 본인 클릭 비율 20%를 더해 상위 5개를 반환합니다. 페이지는 도메인과 정규화한 경로로 구분합니다. 기록이 없는 신호의 기여도는 0입니다. 예를 들어 각 값이 0.85, 1, 0.6, 0.8이면 0.795점입니다. 추천 이유는 가장 기여도가 큰 신호에서 고릅니다. 클릭 비중은 사용자 수 비율이나 추천 노출 대비 클릭률과 구별합니다.

## 핵심 기능

- 확장 메뉴에서 요약과 단어 풀이를 선택합니다. 음성이나 직접 입력으로 ‘글자 크게’, ‘아래로’, ‘3번’ 등을 입력하고 인식된 문장을 확인한 후 화면 명령 실행을 누릅니다. 번호 선택은 쉬운 화면을 먼저 켭니다.
- [쉬운 말 풀이](http://localhost:5173/words)에서 사전 풀이와 AI 문장 변환을 구분합니다. AI는 원문과 대조하고 중요한 날짜·금액·조건은 직접 확인합니다.
- 휴대폰에서 보낸 문장은 내 이용 기록에서 최근 20개까지 조회하고 전체 삭제할 수 있습니다. 댓글과 좋아요는 게시글 단위로 관리합니다.
- [백엔드 설정 및 API](backend/README.md)와 [기획 초안](SKETCH.md)을 참고하세요.

## 데이터 출처 및 이용 조건

국립국어원 [쉽고 바른 공공언어 쓰기 평가용 용어 목록](https://www.data.go.kr/data/15130006/fileData.do)을 기준으로 CSV 표기와 공백을 정리하고 용어·대안어 쌍 중복을 제거한 1,331건을 제공합니다. 원본 연번을 보존합니다. 재배포 전에 원본 배포본과 포털 이용허락 조건을 대조하세요. 예시 계정과 게시물, 클릭 기록은 시연용 데이터입니다.

## 생성형 AI 활용

GMS Whisper가 한국어 녹음을 텍스트로 변환합니다. GPT-5.4-mini에는 쉬운 한국어와 JSON 출력을 요청하고 주요 개인정보 패턴을 가립니다. 문장 재작성 시 숫자 목록이 달라지면 결과를 거부합니다. 이 검사는 문맥이나 단위까지 보장하지 않습니다.

## Git 활용 원칙과 점검

- 브랜치: `master`(팀원 상의 후 병합) · `sunhwan`(팀원 1) · `NH`(팀원 2)
- 커밋 접두어: `feat:` `fix:` `docs:` `refactor:` `test:` `chore:`
- 개발 과정용 파일(AI 작업 규칙 `AGENTS.md`·`CLAUDE.md`·`.claude/`, 작업 카드 `docs/tasks/`, 팀원 안내·기획 문서, 디자인 시안, `extension/dev/` 미리보기)은 `.gitignore`로 저장소에서 빼고 각자 컴퓨터에만 둔다
- 2026-12-21: `sunhwan`(T-01~T-18, `NH` 병합 포함)을 `master`에 병합 (PR #1, fast-forward)
- (프로젝트 종료 시 브랜치 용도 정리, 원칙 준수 점검, GitLab 커밋 내역 스크린샷 추가)

## 협업과 검증

팀원별 브랜치에서 개발하고 합의 후 master에 병합합니다. 커밋에는 feat, fix, docs, refactor, test, chore 등 목적을 표시합니다. GitLab 제출본에는 실제 커밋 내역 화면, 규칙 준수 점검과 개인 회고를 첨부합니다.

구현 과정에서 제목 블록의 단계가 없으면 확장 메시지 검증에 실패하는 문제를 확인해 단계를 수집하도록 고쳤습니다. QR 연결에서는 휴대폰의 localhost가 PC를 가리키지 않으므로 전송용 경로만 별도 서버에 구성했습니다.

## 선택 브라우저 테스트

로컬 시연 계정을 하나 만들고 GMS 모의 모드, 네이버 키 미설정, 기본 localhost QR 주소로 웹과 백엔드를 실행합니다. 별도 테스트 환경에 `python -m pip install playwright`와 `python -m playwright install chromium`을 실행한 후 `python checks/web_smoke.py`로 확인합니다. 아이디와 비밀번호는 실행 중에만 입력합니다. 테스트 계정에 연결과 예시 문장이 남습니다. 실제 기기 마이크나 확장 설치는 별도 확인이 필요합니다.

### 웹 설정과 확장 프로그램 연결 확인

웹의 내 설정에서 Alt+S 기본 화면, 글자 크기, 고대비, 읽기 속도, 메뉴 위치·순서와 펼침 여부를 저장합니다. 폰으로 말하기를 켜면 확장 메뉴에 QR 버튼이 나타납니다. QR 창의 닫기 버튼은 세션도 종료하므로 별도로 숨길 수 없습니다.

- 번호 표시 모드에서 현재 보이는 번호를 말하고 ‘화면 명령 실행’을 누릅니다. 결제 등 민감한 동작에는 기존 확인 절차가 적용됩니다. 페이지가 크게 바뀌면 번호를 껐다 켜서 대상을 다시 수집하세요.
- 자동 읽기는 새로 연 활성 탭의 앞부분을 최대 950자까지 기기 내 한국어 음성으로 읽습니다. 이 기능은 서버로 본문을 전송하지 않으며, 한국어 로컬 음성이 없는 기기에서는 작동하지 않습니다.
- 웹과 Django를 실행하고 확장 프로그램을 빌드한 뒤 일회용 계정을 환경 변수 `SM_TEST_USER`, `SM_TEST_PASSWORD`에 지정하고 `python checks/settings_smoke.py`를 실행합니다. 이 테스트는 계정 설정을 변경합니다. 웹과 Django에는 실제 요청을 보내고 Chrome 저장소와 음성 인식 결과를 모의로 제공해 빌드된 콘텐츠 스크립트를 검사합니다.
