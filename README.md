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

### 작업 카드 진행

| 카드 | 내용 | 상태 |
|------|------|------|
| T-01 | 저장소 뼈대 (폴더, 버전 고정, `.env.example`) | ✅ (팀원 2 확인 대기) |
| T-02 | Django 프로젝트 + 커스텀 User + 토큰 로그인 | ✅ |
| T-03 | 확장 프로그램 뼈대 (MV3, Vite 빌드) | ✅ |
| T-04 | Shadow DOM 오버레이 + `Alt+S` 켜고 끄기 | ✅ |
| T-05 | 공동 스키마 `shared/` (PageModel · Command · 메시지) + 가짜 PageModel 3개 | ✅ (팀원 2 리뷰 대기) |
| T-06 | 웹 SPA 뼈대 (라우터 10개, 로그인 상태, 공통 레이아웃, 글자 크기 조절) | ✅ |
| T-07 | 메뉴 자리(항상 표시) + 가짜 실행기 | ✅ (팀원 2 리뷰 대기: 메뉴 ctx 약속) |
| T-08 | DOM 수집: 지금 페이지 → PageModel + `data-sm-id` 꼬리표, 사이트 색 뽑기 (오버레이는 확인용 임시 화면) | ✅ |
| T-09 | 쉬운 화면 (Figma 시안 기준): 사이트 색 상단 막대, 알림(팝업) 카드, 한눈에 보기, 검색칸, 구역별 번호 버튼(처음 12개), 읽을거리 기사 카드, 숨긴 것 바, 글자 1.0~2.0배 | ✅ 2단계 화면(첫 화면 카드 → 상세), 사이트 아이콘·색, 창 크기·글자 배율 맞춤, 화면 도구 숨김, 링크 주소로 구역 나누기 (디자인 변경은 개발 완료 후) |
| T-10 | 실행기: 번호·음성 명령으로 원래 사이트 버튼 클릭·검색·읽어 주기. 결제·주문·삭제 같은 버튼은 확인 카드, 비밀번호·카드 칸은 입력·읽기 안 함 | ✅ |
| T-11 | 위젯 화면: 관심사에 맞춘 두 열 쉬운 화면 (기사 목록 사진·출처·탭·넘기기, 오른쪽 로그인 → 실시간 → 날씨 → 증권, 나머지는 접기. 기사 목록이 없는 사이트는 T-09 화면) | ✅ |
| T-12 | 커뮤니티 "설정 나눔": 글·댓글·좋아요 API(목록·상세는 로그인 없이), 웹 화면 4개, 대상별 거르기, 글 쓸 때 내 설정 자동 첨부, [내 설정에 적용]과 되돌리기, 예시 글 10개 fixture(`loaddata community_examples`) | ✅ |
| T-13 | 웹 페이지: 홈(소개·전후 비교·사용법), 설치 안내(개발자 모드 8단계), 로그인·회원가입(칸별 쉬운 말 오류), 설정(보기·듣기, 메뉴 버튼 순서, 저장 시 웹 글자·고대비 반영) | ✅ |
| T-14 | 기능 추천·이용 기록·관심사: 기록 저장(주소 정리·개인정보 거름), 추천 API(내용·구조·집단·개인 가중합 + 이유 한 줄), 내 이용 기록 요약, 관심사 직접/자동(30일 상위 주제, GMS 선택). 웹 설정에 관심사·이용 기록 탭. 확장 연결은 T-15 | ✅ |
| T-15 | 웹 ↔ 확장 연결: 확장 ID 고정(`ceaagahmpfpgkahpmjckpieclecnooei`), 웹 로그인·로그아웃 → 확장도 함께, 설정·관심사 저장 → 열린 모든 탭의 쉬운 화면에 바로 반영(글자 크기·고대비·관심사), Chrome 시작·30분마다 다시 받기, 서버가 꺼져도 마지막 설정 유지 | ✅ |
| T-16 | 쉬운 화면 "★ 많이 쓰는 기능"(추천 API, 이유 한 줄, 이미 보이는 탭은 제외), 버튼을 누르면 이용 기록 전송(로그인 시, 주소는 경로만), ★에서 누른 것은 추천 반응으로 기록, 확장↔서버 관심사 주제 단어 맞추기 | ✅ |
| T-17 | 쉬운 화면 디자인을 시안대로: 먹색 위 막대, 노란 번호 배지, 검색 창 안 검색 버튼(한 줄), 큰 노란 로그인 버튼, 제목·탭 한 줄, 사진+제목 기사 줄, 날씨 그림·큰 온도·미세먼지 색, 증권 오름 빨강/내림 파랑 | ✅ |
| T-18 | 웹 디자인을 Figma 와이어프레임대로: 먹색·노랑·미색 공통 색, "S" 로고 내비와 작은 로그인 창, 홈 한 페이지(히어로·최근 글·사용 안내·푸터), 설정 스위치·미리보기, 커뮤니티 카드 격자·글 상세 첨부 설정 카드, 웹 고대비 | ✅ |
| T-19 | 웹 디자인 다듬기: 흰 바탕·반투명 고정 헤더·알약 버튼·둥근 카드·그라데이션 히어로, 글꼴 Pretendard(`pretendard` 패키지), 웹 헤더의 글자 크기 버튼 제거(웹 글자 20px 고정, 글자 배율은 확장 쉬운 화면에만 적용) | ✅ |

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

## 설계와 달라진 점

(구현 세부가 SKETCH와 다르게 된 부분을 기록)

- 웹 SPA는 글자 크기 버튼을 두지 않고 20px로 고정한다. 설정의 글자 배율은 확장 쉬운 화면에만 적용되고, 웹에는 고대비만 맞춘다 (T-19)

- SKETCH 2-1의 두 번째 보기 모드 "번호 표시"(원래 페이지 위에 번호 배지만 띄우기)는 만들지 않았다. 쉬운 화면 하나로 가고, 웹 설정의 "기본 화면" 선택지도 뺐다. 서버 `UserSetting.default_mode` 필드는 커뮤니티 예전 글과 맞추려고 남겨 두며 값은 `easy`로 쓴다

- 확장 메시지에 `ACTION_LOG`(content → background, 이용 기록)와 `RECOMMEND`(content → background, 추천 받기)를 더했다. SKETCH 4-4 표에는 없음. 추천 결과는 탭별 1분 동안 다시 쓰고, 3초 안에 답이 없으면 ★ 칸 없이 보여 준다 (T-16)

- 웹 → 확장은 `chrome.runtime.sendMessage(확장 ID, { type: "SETTINGS_UPDATED", payload })` 하나로 로그인(`token`)·로그아웃(`token: null`)·다시 받기를 모두 처리한다. 확장은 `localhost:5173`에서 온 신호만 받고, 토큰은 `chrome.storage.local`의 `sm_token`에 둔다. 메시지 종류를 새로 만들지 않아 공동 스키마는 그대로 (T-15)

- 추천 점수는 SKETCH 2-2의 가중합 공식을 파이썬으로 직접 계산하고 scikit-learn은 쓰지 않는다. 데이터가 적고 공식이 단순해 라이브러리가 필요 없음. 관심사 자동 추출은 규칙(30일 상위 3개)이 기본이고 GMS는 있으면 쓰는 선택 사항 (T-14)

- 커뮤니티에 댓글 삭제 API `DELETE /api/posts/{id}/comments/{comment_id}/`(댓글 작성자만, 204·403)를 더했다. SKETCH 6장 표에는 댓글 목록·작성만 있음. 글 수정 때 `refresh_snapshot: true`를 보내면 지금 내 설정으로 다시 첨부한다 (T-12)
- 웹의 글 올리기·댓글 올리기·설정 적용·되돌리기·삭제는 모두 확인 창(`ConfirmDialog`)을 거친다 (T-12)
- DOM 수집은 오버레이를 켤 때만 하고, 켜져 있는 동안 페이지가 바뀌면 0.5초 뒤 다시 수집한다. 사이트 팝업(대화상자)의 글·버튼을 맨 앞(번호 1부터)에 둔다. 버튼은 최대 50개, 사이트 메뉴 링크는 `nav`로 따로 최대 30개 (T-08)
- 사이트 색은 `theme-color` → 상단 배경 → 많이 쓰인 링크·버튼 색 순서로 찾고, 회색 계열은 건너뛴 뒤 흰 글자 대비 4.5:1이 될 때까지 어둡게 한다 (T-08)
- 화면에만 필요한 정보(사이트 색, 팝업에서 나온 글·버튼, 구역별 버튼 묶음, 숨긴 광고 수)는 PageModel(공동 스키마)에 넣지 않고 `collectPage()`가 `meta`로 따로 돌려준다 (T-09)
- 오버레이 CSS는 Vue 파일의 `<style>` 대신 `overlay/styles.js` 문자열로 Shadow DOM에 넣는다. content 빌드(IIFE)가 SFC 스타일을 페이지에 넣지 못하기 때문 (T-09)
- LLM 요약이 없을 때 "한눈에 보기"는 첫 제목과 첫 문단 2~3문장(150자 이하)을 보여 준다 (T-09)
- 페이지 안 메뉴 ↔ content는 같은 JS 안이라 메시지 대신 함수로 부른다: `mountMenu(container, { runCommand, toggleOverlay, isOverlayOpen })`. `RUN_COMMAND` 메시지는 background·offscreen·폰에서 오는 명령에만 사용 (SKETCH 4-4 표는 메뉴 → content도 메시지로 적혀 있음, T-07)
- Shadow DOM 호스트는 페이지가 열리면 바로 만들고(메뉴 손잡이 항상 표시), 오버레이만 `Alt+S`로 켜고 끈다. 호스트는 클릭을 통과시키고 오버레이·메뉴만 클릭을 받는다 (T-07)
- 확장 내부 메시지는 `{ type, payload }` 형식으로 통일 (SKETCH 4-4는 종류만 정의). `shared/messages.js`의 `createMessage`·`sendMessage`·`sendToTab`·`receiveMessage` 사용 (T-05)
- `requirements.txt`에 `requests` 추가: `dj-rest-auth` 회원가입이 쓰는 `allauth.socialaccount`가 필요로 함 (T-02)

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
