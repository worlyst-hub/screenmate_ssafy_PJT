# screenmate_ssafy_PJT
SSAFY_1학기_최종_관통프로젝트 "AI기반 보조 디지털 이용 서비스"

> **ScreenMate** — ATM의 확대모드처럼, 어떤 웹사이트든 크고 쉬운 화면으로 바꿔 주는 디지털 이용 보조 서비스
> 대상: 디지털 이용 취약계층 (노인 · 저시력자)

## 문서 안내

| 문서 | 역할 |
|------|------|
| [SKETCH.md](./SKETCH.md) | **설계 기준.** 무엇을 왜 어떻게 만들지 정한 문서. 개발 방향·기준이 바뀔 때만 수정 |
| README.md (이 문서) | **진행 기록이자 제출 문서.** SKETCH를 기준으로 실제 구현한 내용을 계속 반영 |

## 진행 현황

| 구분 | 기능 | 설계 (SKETCH) | 구현 |
|------|------|:---:|:---:|
| 보조 기능 | F3 화면 재구성 (오버레이: 쉬운 화면) | ✅ | ✅ (번호 겹침·작은 글자 정리 남음) |
| 보조 기능 | F1 쉬운 요약 · 읽어 주기 (TTS) | ✅ | 🔄 (구현됨, GMS 키 넣고 통합 확인 남음) |
| 보조 기능 | F2 음성 조작 (STT → 명령 → 실제 클릭) | ✅ | 🔄 (실행기·폰 음성 질문 구현, 통합 확인 남음) |
| 보조 기능 | 페이지 안 메뉴 | ✅ | ✅ (접근성 보완 남음) |
| 보조 기능 | 폰 연결 (QR) | ✅ | 🔄 (구현됨, 실기기 확인 남음) |
| 필수 요구사항 | 추천 — 기능 추천 ("많이 쓰는 기능") | ✅ | ✅ |
| 필수 요구사항 | API 활용 (LLM · 음성 인식 · TTS · 공공 데이터) | ✅ | 🔄 (GMS·Azure STT·네이버 검색 연결, 키 넣고 확인 남음) |
| 필수 요구사항 | 커뮤니티 — 설정 나눔 (CRUD + 내 설정에 적용) | ✅ | ✅ |
| 필수 요구사항 | RESTful 원칙 | ✅ | ✅ |
| 필수 요구사항 | Git 활용 | ✅ | 🔄 |
| 필수 요구사항 | API Key 관리 | ✅ | ✅ (`backend/.env`에만, `.env.example`만 커밋) |
| 필수 요구사항 | 데이터 확보 — 쉬운 말 사전 500개 이상 fixture | ✅ | ✅ (1,331건) |
| 필수 요구사항 | 페이지 다양성 — 웹 SPA 10페이지 | ✅ | ✅ (12개 경로) |

⬜ 시작 전 · 🔄 진행 중 · ✅ 완료 (2026-12-21 기준)

## 기술 스택

- Back-end: Django 5.2 · Django REST Framework (Python 3.11)
- Front-end: Vue 3 SPA (Vue Router · Pinia · Axios · Bootstrap 5.3)
- Chrome 확장 프로그램: Manifest V3 · Vite · Vue 3
- AI: GMS(LLM) — 요약 · 의도 분석 · 기능 분류

## 실행 방법

개발 환경: Python 3.11(`.python-version`), Node.js 26 LTS(`.nvmrc`). Node 24에서도 설치·빌드·테스트가 된다 (2026-12-21 확인)

실행 순서: 백엔드(8000) → 웹(5173) → 확장 빌드 후 Chrome에 로드. 웹에서 로그인하면 확장도 함께 로그인된다

### 백엔드 준비

```powershell
cd backend
py -3.11 -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env   # .env에 실제 값 입력 (커밋 금지, 없으면 개발용 기본값 사용)
python manage.py migrate
python manage.py loaddata easy_terms            # 쉬운 말 사전 1,331건
python manage.py loaddata community_examples    # (선택) 커뮤니티 예시 글
python manage.py runserver   # http://127.0.0.1:8000/api/health/ → {"status": "ok"}
python manage.py test
```

| Method | URL | 설명 |
|--------|-----|------|
| POST | `/api/auth/registration/` | 회원가입 → 201 + 토큰 |
| POST | `/api/auth/login/` · `/api/auth/logout/` | 로그인(토큰 발급) · 로그아웃 |
| GET · PUT | `/api/users/me/settings/` | 내 설정 조회·수정 (`Authorization: Token <key>`) |
| GET | `/api/health/` | 서버 상태 확인 |

- `extension/`, `web/`도 `.env.example`을 복사해 `.env`를 만든다 (`VITE_API_BASE_URL`만 사용)
### 웹 SPA 실행

```powershell
cd web
npm install
copy .env.example .env   # VITE_API_BASE_URL (공개값만)
npm run dev              # http://localhost:5173 (백엔드 runserver를 함께 켜 둔다)
```

- 경로·폴더 구조는 [web/README.md](./web/README.md)

### 확장 프로그램 빌드

```powershell
cd extension
npm install
npm run build   # dist/ 생성 (content는 IIFE 단일 파일로 따로 빌드)
```

- `chrome://extensions` → 개발자 모드 → "압축해제된 확장 프로그램 로드" → `extension/dist/` 선택
- 확장 ID 고정 절차는 [extension/README.md](./extension/README.md) 참고
- 공동 스키마 테스트: 저장소 루트에서 `node --test "extension/src/shared/*.test.js"` (확장 전체는 `node --test "extension/src/**/*.test.js"`)
- `Alt+S`는 Chrome 단축키(`chrome.commands`)라 직접 키보드로 눌러야 동작한다. 자동화 도구가 보낸 키 입력은 받지 않으므로, 자동 점검 때는 메뉴의 "3. 쉬운 화면 켜기·끄기" 버튼을 쓴다

### 실행 확인 (2026-12-21, 팀원 1 로컬)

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

| 팀원 | 브랜치 | 담당 |
|------|--------|------|
| 팀원 1 | `sunhwan` | F3 화면 재구성(확장 content · 오버레이), 기능 추천, 회원, 웹 SPA 전체, 커뮤니티(설정 나눔), 확장 ID · 로그인 틀 |
| 팀원 2 | `NH` | F1 요약 · F2 음성 · TTS · 페이지 안 메뉴 · 폰 연결(QR · 말하기 기능), 쉬운 말 사전 |

## 목표 서비스 및 실제 구현 정도

(개발 후 작성)

## 데이터베이스 모델링 (ERD)

(개발 후 작성 — 설계안은 SKETCH.md 7장)

## 추천 알고리즘 기술 설명

(개발 후 작성 — 설계안은 SKETCH.md 2-2장)

## 핵심 기능

(개발 후 작성)

## 데이터 출처 및 이용 조건

(개발 후 작성)

## 생성형 AI 활용

(개발 후 작성)

## Git 활용 원칙과 점검

- 브랜치: `master`(팀원 상의 후 병합) · `sunhwan`(팀원 1) · `NH`(팀원 2)
- 커밋 접두어: `feat:` `fix:` `docs:` `refactor:` `test:` `chore:`
- 개발 과정용 파일(AI 작업 규칙 `AGENTS.md`·`CLAUDE.md`·`.claude/`, 작업 카드 `docs/tasks/`, 팀원 안내·기획 문서, 디자인 시안, `extension/dev/` 미리보기)은 `.gitignore`로 저장소에서 빼고 각자 컴퓨터에만 둔다
- 2026-12-21: `sunhwan`(T-01~T-18, `NH` 병합 포함)을 `master`에 병합 (PR #1, fast-forward)
- (프로젝트 종료 시 브랜치 용도 정리, 원칙 준수 점검, GitLab 커밋 내역 스크린샷 추가)

## 배운 점 · 어려웠던 점 · 느낀 점

(개발 후 작성)

## 서비스 URL

(배포 시 작성)
