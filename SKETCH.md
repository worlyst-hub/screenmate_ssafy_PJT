# SKETCH — ScreenMate : AI 기반 디지털 이용 보조 서비스

> SSAFY 관통 프로젝트 · 2인 팀
> 대상: 디지털 이용 취약계층 (노인 · 저시력자)
> 스택: Django REST Framework + Vue 3 (Chrome 확장 프로그램 + 웹 SPA)
> 기준 문서: 프로젝트 명세서 13회차 "최종 애플리케이션 개발" (자율 주제) · GitLab 프로젝트명 `13-pjt`

---

## 0. 명세서(13회차) 대응 점검

> 명세서의 '도서' 내용은 예시이므로 적용하지 않습니다. 다만 명세서는 **"필수 요구사항의 번호와 기준은 주제와 관계없이 동일하게 적용"** 되고,
> 자율 주제 팀은 '도서'를 **우리 주제의 핵심 대상**으로 바꿔 구현하라고 정하고 있습니다.
> ScreenMate는 특정 분야가 아닌 **모든 웹사이트**가 대상입니다. ATM의 **확대모드**처럼
> ① 많이 쓰는 기능을 골라 주고(추천) ② 어려운 말을 쉬운 말로 바꿔 주는(데이터) 것을 웹 전체로 넓힌 서비스입니다.

### 0-1. 개발 환경 점검

| 명세 항목 | 명세 내용 | ScreenMate 설계 | 판정 |
|-----------|-----------|-----------------|------|
| 개발 환경 (택 1) | Django + Vanilla JS(Vue CDN) **또는** DRF & Vue 3 SPA | **DRF & Vue 3 SPA** 선택. 웹 SPA가 본 서비스 | ✅ |
| Back-end | Django만 | Django 5.2 + DRF | ✅ |
| Front-end | Vue 또는 Vanilla JS만, 그 외 프레임워크 불가 | 웹 SPA = Vue 3 / 확장 프로그램 UI = Vue 3 + JS. `chrome.*` API·Web Speech API는 **브라우저 API**라 프레임워크가 아님 | ✅ |
| FastAPI | Proxy 서버인 경우에만 | 현재 설계에서 **사용 안 함** (DOM을 사용자 브라우저에서 읽으므로 수집 서버 불필요) | ✅ |
| 언어·툴 | Python 3.11, HTML/CSS/JS, Node.js LTS, VS Code, **Google Chrome** | 동일. Chrome 확장은 명세의 지정 브라우저와 일치 | ✅ |
| 라이브러리 | Django 5.2, Bootstrap 5.3, Vue 3, Axios | 웹 SPA: Vue 3 + Axios + Bootstrap 5.3 / 오버레이: Shadow DOM 안이라 직접 작성한 CSS | ✅ |
| 빌드 도구 | (명세 NF1302가 Vite `.env` 기능을 전제) | 웹 SPA·확장 모두 **Vite**. 확장 전용 Vite 플러그인(CRXJS 등)은 쓰지 않고 Vite 기본 multi-entry 빌드로 구성 | ✅ |
| 그 외 | vue-router, Pinia(Vue 공식), python-dotenv, scikit-learn(추천 계산) | 프레임워크가 아닌 라이브러리 | ✅ |
| 생성형 AI | 심화 과제: GMS 키로 AI를 서비스에 적용 | 요약·의도 분석·기능 분류에 GMS 키 사용, **Django에서만 호출** | ✅ |

**판정:** 명세는 Chrome 확장을 금지하지 않고, 확장도 허용된 Vue 3 + JS로 만들기 때문에 **형식에 맞습니다.**
단, 아래 두 가지는 지킵니다.
1. **웹 SPA를 본 서비스로 둡니다.** 서비스 소개·설치 안내·회원·설정(이용 기록 포함)·커뮤니티는 웹 SPA(+Django)에서 완성되고, 확장은 그 서비스를 실제 웹사이트 위에서 쓰게 해 주는 "보조 화면 클라이언트"로 설명합니다.
2. 명세가 확장 프로그램을 따로 언급하지 않으므로, 설계 발표 전에 담당 강사님께 **"Vue로 만든 확장 클라이언트 포함" 한 줄 확인**을 받아 둡니다.

### 0-2. 필수 요구사항 대응표

| # | 요구사항 | ScreenMate 구현 | 상태 |
|---|---------|-----------------|------|
| 1 | **추천** (F1301) | **기능 추천 — "확대모드"**: 어떤 웹사이트든 현재 페이지의 수많은 링크·버튼 중 사용자가 다음에 쓸 기능 몇 개를 골라 큰 버튼으로 보여 줌. 선택 기준은 데이터 기반·설명 가능 (세부 공식은 개발하며 확정) — 2-2장 | ✅ 방향 확정 |
| 2 | **API 활용** (F1302) | GMS(LLM) 요약·의도 분석, Web Speech API(음성 인식), `chrome.tts`(읽어 주기), 국립국어원·공공데이터포털 데이터 | ✅ |
| 3 | **커뮤니티** (F1303) | **설정 나눔**: 내 설정을 첨부한 글·댓글·좋아요 CRUD + [내 설정에 적용] — 2-4장 | ✅ 방향 확정 |
| 4 | **RESTful** (F1304) | 6장 API를 리소스 중심으로 설계, 상태 코드 명시 | ✅ |
| 5 | **Git 활용** (NF1301) | 14장 규칙 + README에 브랜치 용도·GitLab 커밋 스크린샷 | ✅ |
| 6 | **API Key 관리** (NF1302) | Django `python-dotenv`. Vite `.env`의 `VITE_` 변수는 **번들에 그대로 공개되므로** API 주소 같은 공개값만 둠 | ✅ |
| 7 | **데이터 확보** (NF1303) | **쉬운 말 사전**: 국립국어원 「쉽고 바른 공공언어 쓰기 평가」 지적 대상 용어·대체어 목록 + '다듬은 말' 등 실제 데이터 500개 이상 → `lexicon/fixtures/easy_terms.json`. 웹 용어 보충·"어르신용 적합" 표시는 데이터 증강 — 2-3장 | ✅ 방향 확정 |
| 8 | **페이지 다양성** (NF1304) | 웹 SPA 10개 페이지 — 8장 / 사전·커뮤니티 예시 데이터 fixture | ✅ |
| - | 배포 (F1305, 선택) | **폰 연결(QR) 기능은 HTTPS가 있어야 폰 마이크가 열리므로 사실상 필요** — 2-5장. 확장도 고정 서버 주소를 쓰므로 시연이 안정적 | 권장 |

> 데이터 확보는 **"API를 쓴다"만으로는 충족되지 않습니다.** API·파일로 받은 데이터를 Django 모델에 저장하고 `dumpdata`로 만든 **fixture가 저장소에 포함**되어야 하며, 데이터별 이용 허락 조건(공공누리 유형)을 README에 적습니다.

### 0-3. 제출물에 맞춰 미리 준비할 것
- GitLab 프로젝트명 `13-pjt`, 팀 대표 계정에 생성, 담당 강사님 Maintainer 지정
- README: 팀원·업무 분담 / 목표 대비 구현 정도 / ERD / **추천 알고리즘 기술 설명** / 핵심 기능 / 생성형 AI 활용 부분 / (배포 시) URL / 브랜치·커밋 원칙과 점검 결과 / 실행 화면 캡처
- README에 **확장 설치 방법**(`chrome://extensions` → 개발자 모드 → 압축해제된 확장 로드) 포함
- 이전 기획·설계 문서 전체, 발표 자료(edu.ssafy.com)

---

## 1. 한 줄 정의

**"사용자가 보는 실제 Chrome 화면 위에, 쉽고 큰 Vue 화면을 덮어 주는 보조 서비스"**

사용자는 평소처럼 Chrome으로 사이트에 들어갑니다. ScreenMate 버튼(또는 "도와줘")을 누르면
확장 프로그램이 **지금 열린 페이지의 HTML(F12 개발자 도구 Elements 탭에 보이는 바로 그 DOM)** 을 읽고,
그것을 기준으로 다시 만든 **Vue 화면을 원래 페이지 위에 덮어서** 보여 줍니다.
덮은 화면에서 버튼을 누르거나 말로 명령하면, 확장 프로그램이 **원래 페이지의 실제 버튼을 대신 눌러** 줍니다.

```
┌──────────── 사용자 Chrome 탭 ────────────┐
│  원래 사이트 (복잡한 메뉴·배너·작은 글씨)   │
│  ┌──────── ScreenMate 오버레이(Vue) ──────┐ │
│  │  기초연금 신청 안내          [크게] [끄기] │ │
│  │  ─────────────────────────────────── │ │
│  │  📝 쉬운 요약: 만 65세 이상이면 ...       │ │
│  │                                       │ │
│  │  [ 1 ] 온라인 신청하기                  │ │
│  │  [ 2 ] 필요한 서류 보기                 │ │
│  │  [ 3 ] 자주 묻는 질문                   │ │
│  │                                       │ │
│  │  🎤 "2번 눌러 줘"                       │ │
│  └───────────────────────────────────────┘ │
└──────────────────────────────────────────┘
```

화면 오른쪽에는 접었다 펼 수 있는 **ScreenMate 메뉴(페이지 안 메뉴)** 가 항상 붙어 있습니다.

```
┌──────────────── 사용자 Chrome 탭 ────────────────┬──────────────┐
│                                                 │ ScreenMate ▶ │  ← 누르면 접힘 (얇은 손잡이만 남음)
│                                                 │ [ 🎤 말하기 ]  │
│        원래 웹사이트 / 또는 쉬운 화면 오버레이        │ [ 요약 듣기 ]  │
│                                                 │ [ 쉬운 화면 ]  │
│                                                 │ [ 글자 크게 ]  │
│                                                 │ ──────────── │
│                                                 │ 폰으로 말하기  │
│                                                 │   ▓▓ QR ▓▓   │  ← 마이크 없는 PC용
└─────────────────────────────────────────────────┴──────────────┘
```

> "F12를 누른다"는 것은 사람이 하는 방식이고, 프로그램은 **content script가 `document`(DOM)를 직접 읽어서** 같은 정보를 얻습니다.
> 개발자 도구 Elements 탭과 똑같은, JS 실행이 끝난 **현재 상태의 DOM**이라서 JS로 그리는 사이트도 그대로 읽을 수 있습니다.

---

## 2. 핵심 기능

| # | 기능 | 사용자 입장 설명 | 담당 |
|---|------|------------------|------|
| F3 | 화면 재구성 (오버레이) | 원래 페이지 위에 큰 글씨·번호 버튼으로 다시 그린 화면을 덮음. 누르면 실제 페이지가 동작 | 팀원 1 |
| F1 | 쉬운 요약 | "이 페이지는 ○○을 신청하는 곳이에요. 할 일은 세 가지예요." + 읽어 주기 | 팀원 2 |
| F2 | 음성 조작 | "기초연금 검색해 줘", "2번 눌러 줘", "아래로", "뒤로 가" | 팀원 2 |
| R | 기능 추천 (F1301) | "이 페이지에서 많이 쓰는 기능은 이거예요" — 확대모드처럼 몇 개만 골라 크게 | 팀원 1 |
| D | 쉬운 말 사전 (NF1303) | "로그인 → 들어가기"처럼 어려운 말을 쉬운 말로 — 재구성 화면·요약·음성에 공통 사용 | 팀원 2 |
| C | 커뮤니티 (F1303) | "설정 나눔" — 나에게 맞는 설정을 글로 나누고, 버튼 하나로 내 설정에 적용 | 팀원 1 |
| M | 페이지 안 메뉴 · 폰 연결 | 오른쪽 메뉴(말하기·요약 듣기 등), QR로 휴대폰을 마이크처럼 사용 | 팀원 2 |
| - | 웹 SPA | 홈(서비스 소개), 설치 안내, 회원, 설정(메뉴 구성·이용 기록 포함), 커뮤니티, 폰 말하기 화면(QR로만 열림) | 10장 참고 |
| - | 백엔드 | LLM 요약·의도 분석, 기능 추천, 쉬운 말 사전, 커뮤니티, 회원·설정, 기록 | 10장 참고 |

### 2-1. 오버레이 보기 모드 2가지

| 모드 | 화면 | 쓰임 |
|------|------|------|
| **쉬운 화면** (기본) | 원래 페이지를 불투명하게 완전히 덮고, 재구성한 Vue 화면만 보여 줌 | 글을 읽고, 메뉴를 고르는 대부분의 상황 |
| **번호 표시** | 원래 페이지를 그대로 두고, 누를 수 있는 요소 위에 큰 번호 배지만 띄움 | 지도·표·결제처럼 재구성하기 어려운 화면에서 "3번 눌러 줘"로 조작 |

### 2-2. 기능 추천 (F1301) — 웹사이트의 "확대모드"

ATM 확대모드는 ① 수십 개 기능 중 **많이 쓰는 몇 개를 골라** ② **크고 쉬운 말로** 보여 줍니다.
ScreenMate는 ①을 **추천**, ②를 **재구성(F3) + 쉬운 말 사전**으로 구현해 모든 웹사이트에 적용합니다.

- ATM은 은행이 기능을 미리 정해 두지만, ScreenMate는 대상이 모든 사이트이므로 **데이터로 자동 선택**해야 하고, 그 근거를 README에 기술적으로 설명합니다.
- 추천된 기능은 오버레이 맨 위에 **"★ 많이 쓰는 기능"** 으로 3~5개, 나머지는 "더 보기"

**점수 신호 (초안 — 실제 개발하며 가중치·세부 공식 확정)**

| 구분 | 신호 | 처음 보는 사이트에서도? |
|------|------|------------------------|
| 내용 | 기능 이름이 무슨 기능인지 (검색·로그인·조회·신청·예약·고객센터 …) — 규칙 + LLM 분류 | ✅ |
| 구조 | 본문 영역 안인지, 크기·위치, 반복 메뉴인지 (DOM 특징) | ✅ |
| 집단 | 같은 사이트·페이지에서 다른 사용자들이 많이 누른 기능 (`ActionLog`) | 쓸수록 정확 |
| 개인 | 내가 이 사이트에서 자주 누른 기능 | 쓸수록 정확 |

```
점수(기능) = w1 × 내용 점수 + w2 × 구조 점수 + w3 × 집단 클릭 비율 + w4 × 개인 클릭 비율
→ 상위 3~5개를 "많이 쓰는 기능"으로, "왜 골랐는지" 한 줄 이유(예: "이 페이지 이용자 70%가 누른 기능") 표시
```

### 2-3. 쉬운 말 사전 (NF1303) — 화면·요약·음성 공통 데이터

**데이터 출처 (실제 데이터, 500개 이상)**
- 국립국어원 「쉽고 바른 공공언어 쓰기 평가」 용이성 평가 **지적 대상 용어와 대체어 목록** (공공데이터포털)
- 국립국어원 **'다듬은 말'** (외래어·어려운 말 → 다듬은 우리말)
- (증강) 웹에서 자주 나오는 용어(장바구니, 본인인증, 회원가입 …)를 팀이 보충, 항목마다 **"어르신용 적합"** 표시

수집 스크립트(`manage.py collect_easy_terms`)로 받아 정규화 → `EasyTerm` 모델 → `lexicon/fixtures/easy_terms.json`

**쓰이는 곳**

| 어디서 | 어떻게 |
|--------|--------|
| F3 재구성 화면 | 버튼·제목의 어려운 말을 쉬운 말로 바꿔 표시 (원래 말은 작게 함께) |
| F1 요약 | 본문에서 찾은 어려운 말과 대체어 목록을 **LLM 프롬프트에 참고로 전달** → 요약 결과를 사전으로 **다시 검사** |
| TTS 음성 요약 | 위에서 쉬워진 문장을 읽어 줌 (TTS 자체는 소리로 바꿀 뿐, 쉽게 만드는 건 그 앞 단계) |
| 웹 SPA | 쉬운 말 사전 검색·목록 페이지 |

```
페이지 본문 → ① 사전으로 어려운 말 찾기 → ② LLM 요약 (+ 바꿔 말할 목록) → ③ 사전으로 결과 검사·치환 → ④ TTS 읽어 주기
```

- 무조건 치환하면 문맥이 깨질 수 있어 **②는 참고, ③은 검사** 용도로 사용
- 단어는 사전이, 문장 구조(짧게·순서대로)는 LLM이 담당

### 2-4. 커뮤니티 (F1303) — "설정 나눔"

- **주제**: 나에게 맞는 설정(글자 크기·고대비·읽기 속도·기본 모드·메뉴 구성)을 글로 나눈다
- **누가**: 실제로 설정을 도와주는 **가족·봉사자·복지관 선생님**이 주로 쓰고, 어르신은 "나와 비슷한 사람의 설정"을 골라 적용한다
- **방식**: CRUD — 글(작성 시 내 설정값이 함께 첨부됨) · 수정 · 삭제(작성자만) · 댓글 · 좋아요
- **[내 설정에 적용]**: 글에 첨부된 설정값을 `PUT /api/users/me/settings/`로 내 설정에 덮어쓰고, `SETTINGS_UPDATED`로 확장에도 바로 반영 → 커뮤니티가 본 서비스와 이어짐
  - 적용 전에 바뀌는 항목을 보여 주고 확인을 받는다. 새 API 없이 기존 설정 API를 다시 쓴다
- **분류**: 설정 나눔(기본) / 사이트 이용 도움(팁·질문)
- **대상 표시**: 글마다 "누구에게 맞는지"(저시력, 손 떨림, 처음 쓰는 분 등)를 크게 표시
- 어르신 배려: 큰 카드·큰 글씨. 글 읽어 주기와 음성 조작은 확장이 맡는다 (웹 SPA 자체 음성 기능 없음)
- 커뮤니티 예시 데이터 일부는 fixture로 포함 (NF1304 조건)

### 2-5. 페이지 안 메뉴 · 폰 연결 (QR)

**페이지 안 메뉴 (드로어)** — Chrome 사이드 패널 대신 사용

| | Chrome 사이드 패널 | **페이지 안 메뉴 (채택)** |
|---|---|---|
| 모양 | Chrome이 정한 틀 | 자유 디자인, 접으면 얇은 손잡이만 남음 |
| 열기 | 처음엔 사용자가 직접 열어야 하고, 프로그램이 마음대로 열 수 없음 | 확장이 켜지면 항상 같은 자리에 보임 |
| 어르신 입장 | 어디서 여는지 헷갈림 | 늘 오른쪽에 있음 |

- 오버레이와 **같은 Shadow DOM** 안에 마운트 (사이트 CSS와 섞이지 않음)
- 메뉴 버튼: 🎤 말하기 · 요약 듣기 · 쉬운 화면 켜기/끄기 · 글자 크게 · 폰으로 말하기(QR) · 연결 끊기
- 펼칠 때 페이지에 오른쪽 여백을 줘서 내용을 가리지 않게 함. 레이아웃이 깨지는 사이트는 위에 겹쳐 표시
- 음성 인식(STT)은 그대로 **offscreen 문서**에서 처리 → 마이크 권한은 사이트마다가 아니라 확장 기준 1회

**웹 SPA 설정 → 메뉴에 반영**

웹 `/settings`에서 정한 값을 확장이 로그인할 때 받아 적용합니다.
메뉴 위치(왼쪽·오른쪽) · 처음에 펼쳐 둘지 · 보일 버튼과 순서 · 글자 크기 · 읽기 속도 · 폰 연결 사용 여부

**폰으로 말하기 (QR) — PC에 마이크가 없을 때**

```mermaid
sequenceDiagram
    actor U as 사용자
    participant M as 페이지 안 메뉴 (PC)
    participant BG as Background (PC)
    participant D as Django
    participant PH as 폰 브라우저<br/>웹 SPA /remote/:code

    U->>M: "폰으로 말하기"
    M->>BG: 연결 요청
    BG->>D: POST /api/voice-sessions/
    D-->>BG: 201 {id, code, expires_at(5분)}
    BG-->>M: QR 표시 (https://우리주소/remote/{code})
    U->>PH: 폰 카메라로 QR 찍기 → 페이지 열림 (앱 설치 없음)
    PH->>D: PATCH /api/voice-sessions/{code}/ {status:"connected"}
    M-->>U: "폰 연결됨"
    U->>PH: 🎤 "2번 눌러 줘" (폰 음성 인식 또는 키보드 받아쓰기)
    PH->>D: POST /api/voice-sessions/{id}/utterances/ {text}
    loop 연결 중 1초 간격
        BG->>D: GET /api/voice-sessions/{id}/utterances/?after={last_id}
    end
    D-->>BG: 새 말
    BG->>BG: SPEECH_TEXT와 같은 흐름 (규칙 매칭 → 의도 분석 → Command)
    BG-->>U: PC 스피커로 결과 읽어 주기
```

- 폰은 **입력 장치가 하나 늘어난 것**일 뿐이라, 이후 흐름(의도 분석 → Command → 실제 클릭)은 PC 마이크와 같음
- 실시간 전달은 **1초 간격 조회(polling)** 로 시작. 즉시 전달(WebSocket)은 Django Channels·Redis가 필요해 복잡하고 규정 확인도 필요하므로 이후 검토
- **HTTPS 필수**: 폰 브라우저는 HTTPS에서만 마이크를 열어 줌 → 배포 필요 (개발 중엔 ngrok 등 터널)
- **아이폰 대비**: 브라우저 음성 인식이 불안정할 수 있어 `/remote` 화면에 **큰 입력창**도 둠 → 폰 키보드의 받아쓰기 버튼으로 어떤 폰에서든 입력 가능
- **보안**: QR 코드는 5분·1회용, 로그인한 사용자에게 묶임 / 연결되면 PC 메뉴에 "폰 연결됨"과 끊기 버튼 / 30분 동안 말이 없으면 자동 종료 / 폰에서 온 명령도 결제·제출 버튼은 확인을 거침
- QR 이미지: 확장에서 QR 생성 라이브러리로 만들거나, Django에서 Python `qrcode`로 생성

---

## 3. 전체 구성

```mermaid
flowchart TB
    U([👵 사용자])

    subgraph CH[사용자 Chrome]
        PAGE[실제 웹페이지<br/>DOM]
        subgraph EXT[ScreenMate 확장 프로그램 · Vue 3]
            CS[Content Script<br/>DOM 수집기 · 실행기 · 변경 감지]
            OV[오버레이 Vue 앱<br/>Shadow DOM 안에 마운트]
            SP[페이지 안 메뉴 Vue<br/>말하기 · 요약 듣기 · QR]
            OFF[Offscreen 문서<br/>음성 인식 STT]
            BG[Background<br/>Service Worker<br/>API 통신 · TTS · 단축키]
        end
    end

    WEB[Vue 3 SPA 웹 · 본 서비스<br/>소개 · 설치 안내 · 회원 · 설정·기록 · 설정 나눔 커뮤니티]
    PHONE[폰 브라우저<br/>웹 SPA /remote 말하기 화면]

    subgraph BE[Django REST Framework]
        AS[assist 앱<br/>요약 · 의도 분석]
        AC[accounts 앱<br/>회원 · 설정]
        RM[remote 앱<br/>폰 연결 세션 · 말 전달]
        RC[recommend 앱<br/>기능 추천 · 클릭 기록]
        LX[lexicon 앱<br/>쉬운 말 사전 500+]
        CM[community 앱<br/>설정 나눔]
        DB[(DB + fixtures)]
    end
    LLM[[GMS · LLM API]]
    NIKL[[국립국어원 · 공공데이터포털<br/>쉬운 말 데이터]]

    U <--> OV
    U <--> SP
    CS -- DOM 읽기 / 실제 클릭·입력 --> PAGE
    CS -- PageModel --> OV
    OV -- 버튼 누름 → Command --> CS
    SP <--> BG
    OFF -- 인식된 말 --> BG
    CS <--> BG
    BG -- REST + 토큰 --> AS & AC & RC & LX
    WEB -- REST --> AC & LX & CM
    PHONE -- QR 연결 · 말한 내용 --> RM
    BG -- 폰 말 조회 polling --> RM
    AS --> LLM
    AS -- 어려운 말 조회 --> LX
    NIKL -. 수집 스크립트 .-> LX
    AS & AC & RC & LX & CM & RM --> DB
```

### 확장 프로그램 각 부분의 역할

| 부분 | 하는 일 | 왜 여기서? |
|------|---------|-----------|
| **Content Script** | ① 현재 DOM을 읽어 `PageModel` 생성 ② 실제 요소에 `data-sm-id` 표시 ③ 오버레이 마운트 ④ Command를 받아 실제 요소 클릭·입력·스크롤 ⑤ `MutationObserver`로 페이지 변화 감지 → 다시 읽기 | 페이지의 DOM에 직접 접근할 수 있는 유일한 곳 |
| **오버레이 (Vue)** | `PageModel`을 큰 글씨·번호 버튼 화면으로 렌더 | **Shadow DOM** 안에 마운트해서 원래 사이트 CSS와 우리 CSS가 서로 섞이지 않게 함 |
| **페이지 안 메뉴 (Vue)** | 말하기, 요약 듣기·요약 카드, 쉬운 화면 켜기/끄기, 글자 크게, 폰 연결 QR | 오버레이와 같은 Shadow DOM 안, 화면 오른쪽에 접었다 펴는 메뉴 (2-5장) |
| **Offscreen 문서** | 음성 인식(Web Speech API) | 마이크 권한을 **확장 프로그램 기준으로 한 번만** 받음 (사이트마다 다시 묻지 않게) |
| **Background** | Django API 호출, 로그인 토큰 보관, 읽어 주기(`chrome.tts`), 단축키(`Alt+S` 켜기/끄기), 메시지 중계, 폰 연결 중 말 조회(polling) | 사이트의 CORS 제약 없이 우리 서버와 통신, 탭 간 상태 유지 |

---

## 4. 설계의 핵심 — `PageModel`과 실제 요소 연결

### 4-1. DOM → PageModel 변환 (Content Script)

1. **보이는 것만 고르기**: `getComputedStyle`(display/visibility/opacity), `getBoundingClientRect`(크기 0, 화면 밖) 로 숨은 요소 제외
2. **본문 영역 찾기**: `<main>`, `<article>`, `role="main"` 우선 → 없으면 텍스트 밀도가 가장 높은 영역. (선택) 사이트별 보정 규칙(`SiteRule`)이 있으면 그 선택자 우선
3. **군더더기 제거**: `script`, `style`, 광고·배너(크기·클래스명 규칙), 쿠키 배너, 반복되는 푸터 링크
4. **요소 분류**: 제목 / 문단 / 목록 / 표 / 이미지(alt) / 링크·버튼 / 검색창·입력 폼 / 메뉴
5. **실제 요소에 꼬리표 붙이기**: 누를 수 있는 요소마다 `data-sm-id="a3"` 속성을 달고, PageModel에 같은 id와 **사람이 부를 번호 `no`** 를 넣음
6. **변화 감지**: `MutationObserver` + URL 변경 감지(SPA 사이트) → 0.5초 디바운스 후 다시 생성

### 4-2. `PageModel` 스키마 (계약서 — 1일차에 확정)

```json
{
  "url": "https://example.go.kr/service/apply",
  "title": "기초연금 신청",
  "content_hash": "a91f...",          // 요약 캐시 키
  "captured_at": "2026-12-11T09:00:00+09:00",

  "blocks": [
    { "id": "b1", "type": "heading",   "level": 1, "text": "기초연금 신청 안내" },
    { "id": "b2", "type": "paragraph", "text": "만 65세 이상 ..." },
    { "id": "b3", "type": "list",      "items": ["신분증", "통장 사본"] },
    { "id": "b4", "type": "image",     "alt": "신청 절차 안내도" },
    { "id": "b5", "type": "table",     "rows": [["구분","금액"],["단독","..."]] }
  ],

  "actions": [
    { "id": "a1", "no": 1, "kind": "link",   "label": "온라인 신청하기" },
    { "id": "a2", "no": 2, "kind": "button", "label": "필요한 서류 보기" }
  ],

  "inputs": [
    { "id": "i1", "kind": "search", "label": "검색어", "submit_id": "a9" },
    { "id": "i2", "kind": "password", "label": "비밀번호", "sensitive": true }
  ],

  "nav": [ { "id": "n1", "label": "복지서비스" } ]
}
```

> `id`는 실제 DOM 요소의 `data-sm-id`와 같습니다. 그래서 오버레이의 버튼이나 음성 명령이
> `a2`를 가리키면 실행기가 `document.querySelector('[data-sm-id="a2"]').click()` 으로 **진짜 버튼**을 누릅니다.

### 4-3. `Command` 스키마 (음성·버튼 공통)

```json
{ "action": "OPEN",   "target": "a2" }                    // "2번 눌러 줘"
{ "action": "SEARCH", "input": "i1", "query": "기초연금" }   // 실제 검색창에 입력 후 제출
{ "action": "SCROLL", "direction": "down" }
{ "action": "BACK" }
{ "action": "READ",   "target": "summary" }               // summary | page | b2
{ "action": "SUMMARIZE" }
{ "action": "ZOOM",   "direction": "in" }
{ "action": "MODE",   "value": "badge" }                   // easy | badge | off
{ "action": "HELP" }
{ "action": "UNKNOWN", "reply": "다시 한 번 말씀해 주시겠어요?" }
```

> 오버레이 버튼 클릭(F3)도, 음성 명령(F2)도 **같은 Command로 바꿔서 실행기 한 곳**으로 보냅니다.

### 4-4. 확장 내부 메시지 프로토콜

| 메시지 | 보내는 쪽 → 받는 쪽 | 내용 |
|--------|---------------------|------|
| `PAGE_PARSED` | content → background → menu | PageModel |
| `RUN_COMMAND` | menu / overlay → content | Command |
| `COMMAND_RESULT` | content → menu | 성공·실패, 안내 문구 |
| `SPEECH_TEXT` | offscreen 또는 폰(polling) → background → menu | 인식된 말 (`source`: pc / phone) |
| `SPEAK` | 어디서든 → background | 읽어 줄 문장 (`chrome.tts`) |
| `OVERLAY_TOGGLE` / `SET_MODE` | menu·단축키 → content | on/off, easy/badge |
| `PHONE_PAIR` / `PHONE_STATUS` | menu ↔ background | QR 생성 요청, 연결됨·끊김 상태 |

---

## 5. 동작 흐름

### 5-1. 오버레이 켜기 → 재구성(F3) → 요약(F1)

```mermaid
sequenceDiagram
    actor U as 사용자
    participant P as 실제 페이지 DOM
    participant CS as Content Script
    participant OV as 오버레이 (Vue)
    participant BG as Background
    participant SP as 페이지 안 메뉴
    participant D as Django assist
    participant L as LLM

    U->>BG: ScreenMate 버튼 / Alt+S / "도와줘"
    BG->>CS: OVERLAY_TOGGLE(on)
    CS->>P: 보이는 요소 수집 · data-sm-id 부여
    CS->>CS: PageModel 생성
    CS->>OV: Shadow DOM에 마운트 + PageModel 전달
    OV-->>U: 큰 글씨 · 번호 버튼 화면 (F3)
    CS->>BG: PAGE_PARSED(PageModel)
    BG->>D: POST /api/summaries/ {url, content_hash, blocks}
    alt 같은 content_hash 요약이 있음
        D-->>BG: 캐시된 요약
    else 없음
        D->>D: 쉬운 말 사전으로 본문 속 어려운 말 찾기
        D->>L: 요약 프롬프트 + 본문(개인정보 가림) + 바꿔 말할 목록
        L-->>D: 쉬운 요약
        D->>D: 사전으로 결과 검사 · 남은 어려운 말 치환
        D-->>BG: 요약
    end
    BG->>SP: 요약 표시
    BG->>U: chrome.tts로 읽어 주기 (설정에 따라)
```

### 5-2. 음성 명령(F2) → 실제 페이지 조작

```mermaid
sequenceDiagram
    actor U as 사용자
    participant OFF as Offscreen (STT)
    participant BG as Background
    participant D as Django assist
    participant CS as Content Script
    participant P as 실제 페이지

    U->>OFF: 🎤 "기초연금 검색해 줘" (메뉴의 말하기 버튼)
    OFF->>BG: SPEECH_TEXT
    Note over BG: 폰(QR)으로 말한 경우도 여기서 합류 — 2-5장
    BG->>BG: 1차 규칙 매칭 ("N번", "뒤로", "아래로")
    BG->>D: 규칙으로 안 되면 POST /api/voice-commands/ {text, actions, inputs}
    D-->>BG: Command {SEARCH, input:"i1", query:"기초연금"}
    BG->>U: "기초연금을 검색할게요" (TTS)
    BG->>CS: RUN_COMMAND
    CS->>P: i1에 값 입력 → input 이벤트 → a9(검색 버튼) 클릭
    P-->>CS: 페이지 이동 / DOM 변경
    CS->>CS: 새 페이지에서 자동 재수집 (오버레이 on 상태 유지)
    CS-->>U: 검색 결과를 다시 재구성해서 표시
```

### 5-3. 오버레이 상태

```mermaid
stateDiagram-v2
    [*] --> 꺼짐
    꺼짐 --> 수집중: 켜기 (버튼·단축키·음성)
    수집중 --> 쉬운화면: PageModel 생성 성공
    수집중 --> 번호표시: 재구성하기 어려운 페이지
    쉬운화면 --> 번호표시: "번호로 보여 줘"
    번호표시 --> 쉬운화면: "쉬운 화면"
    쉬운화면 --> 실행중: 버튼·음성 명령
    번호표시 --> 실행중: "N번 눌러 줘"
    실행중 --> 확인요청: 결제·제출·삭제 같은 버튼
    확인요청 --> 실행중: "네"
    확인요청 --> 쉬운화면: "아니요"
    실행중 --> 수집중: 페이지 이동·변경 감지
    쉬운화면 --> 원본보기: 로그인·결제 입력 필요
    원본보기 --> 쉬운화면: 다시 켜기
    쉬운화면 --> 꺼짐: 끄기
    번호표시 --> 꺼짐: 끄기
```

---

## 6. REST API (초안 · F1304 RESTful 기준)

> 원칙: URL은 **명사(리소스)**, 동작은 **HTTP Method**로 표현. 새로 만들면 `201`, 캐시·기존 결과면 `200`,
> 삭제 `204`, 검증 실패 `400`, 미로그인 `401`, 남의 글 수정 `403`, 없음 `404`, LLM 지연·실패 `503`.

**AI 보조 (팀원 2)**

| 메서드 | 경로 | 설명 | 응답 |
|-------|------|------|------|
| POST | `/api/summaries/` | PageModel 본문 → 쉬운 요약 생성 (사전 참고·검사 포함) | 201 / 캐시 적중 200 |
| GET | `/api/summaries/{id}/` | 요약 조회 | 200 / 404 |
| POST | `/api/voice-commands/` | 인식된 말 + 현재 actions/inputs → Command 해석 (기록 저장) | 201 |
| GET | `/api/users/me/voice-commands/` | 내 음성 명령 기록 | 200 |

**쉬운 말 사전 (팀원 2)**

| 메서드 | 경로 | 설명 | 응답 |
|-------|------|------|------|
| GET | `/api/easy-terms/?q=&category=&page=` | 사전 목록·검색 (확인·관리용, 웹 페이지 없음) | 200 |
| GET | `/api/easy-terms/{id}/` | 항목 상세 | 200 / 404 |
| GET | `/api/easy-terms/?words=로그인,장바구니` | 여러 낱말 한 번에 조회 (확장 재구성 화면용) | 200 |

**기능 추천 (팀원 1)**

| 메서드 | 경로 | 설명 | 응답 |
|-------|------|------|------|
| POST | `/api/action-logs/` | 사용자가 누른 기능 기록 (도메인, URL 패턴, 기능 라벨·유형) | 201 |
| POST | `/api/function-recommendations/` | 현재 페이지의 actions 목록 → 점수순 추천 기능 + 이유 | 200 |
| GET | `/api/users/me/action-logs/` | 내 이용 기록 | 200 |

**회원 · 설정 (팀원 1)**

| 메서드 | 경로 | 설명 | 응답 |
|-------|------|------|------|
| POST | `/api/auth/registration/` · `/api/auth/login/` · `/api/auth/logout/` | dj-rest-auth 기반 회원 (확장·웹 공용 토큰) | 201 / 200 |
| GET / PUT | `/api/users/me/settings/` | 글자 배율, 고대비, 읽기 속도, 자동 읽기, 기본 모드, 메뉴 위치·펼침·버튼 구성, 폰 연결 사용 | 200 |

**폰 연결 (팀원 2)**

| 메서드 | 경로 | 설명 | 응답 |
|-------|------|------|------|
| POST | `/api/voice-sessions/` | 연결 세션 생성 (5분 1회용 코드) | 201 |
| GET | `/api/voice-sessions/{code}/` | 폰이 코드 확인 | 200 / 404 · 410(만료) |
| PATCH | `/api/voice-sessions/{code}/` | 연결됨 / 끊기 (`status`) | 200 |
| POST | `/api/voice-sessions/{id}/utterances/` | 폰에서 말한 내용 전송 | 201 / 410(만료) |
| GET | `/api/voice-sessions/{id}/utterances/?after=` | PC가 새 말 조회 (polling) | 200 |
| DELETE | `/api/voice-sessions/{id}/` | 연결 종료 | 204 |

**커뮤니티 — 설정 나눔 (팀원 1)**

| 메서드 | 경로 | 설명 | 응답 |
|-------|------|------|------|
| GET / POST | `/api/posts/?category=&target=&page=` | 목록 / 작성 (작성 시 `setting_snapshot` 첨부) | 200 / 201 |
| GET / PATCH / DELETE | `/api/posts/{id}/` | 상세 / 수정 / 삭제 (작성자만) | 200 / 200 / 204 · 403 |
| GET / POST | `/api/posts/{id}/comments/` | 댓글 목록 / 작성 | 200 / 201 |
| POST / DELETE | `/api/posts/{id}/likes/` | 좋아요 / 취소 | 201 / 204 |

- 백엔드는 **사이트 HTML을 직접 가져오지 않습니다.** DOM은 사용자 브라우저에서 읽으므로 크롤링·Headless·SSRF 걱정이 없어집니다.

---

## 7. 데이터 모델 (ERD 초안)

```mermaid
erDiagram
    USER ||--|| USER_SETTING : has
    USER ||--o{ ACTION_LOG : clicks
    USER ||--o{ VOICE_COMMAND : speaks
    USER ||--o{ VOICE_SESSION : pairs
    VOICE_SESSION ||--o{ UTTERANCE : receives
    USER ||--o{ POST : writes
    USER ||--o{ COMMENT : writes
    POST ||--o{ COMMENT : has
    POST }o--o{ USER : liked_by

    USER { int id string username string nickname }
    USER_SETTING { int user_id float font_scale bool high_contrast float tts_rate bool auto_read string default_mode string menu_side bool menu_open json menu_buttons bool phone_enabled }
    VOICE_SESSION { int id int user_id string code string status datetime expires_at datetime last_active_at }
    UTTERANCE { int id int session_id text text datetime created_at }
    EASY_TERM { int id string term string easy_word text meaning string source string category bool senior_ok }
    ACTION_LOG { int id int user_id string domain string url_pattern string action_label string function_type bool was_recommended datetime clicked_at }
    SUMMARY { int id string url string content_hash text content datetime created_at }
    VOICE_COMMAND { int id int user_id string page_url string transcript json command bool success datetime created_at }
    POST { int id int user_id string category string target string title text content json setting_snapshot datetime created_at datetime updated_at }
    COMMENT { int id int post_id int user_id text content datetime created_at }
    POST_LIKE { int id int post_id int user_id datetime created_at }
```

- `EASY_TERM.source`: 공공언어 평가 목록 / 다듬은 말 / 팀 보충(증강) 구분 → README의 데이터 출처·이용 조건과 연결
- `ACTION_LOG.was_recommended`: 추천한 기능을 실제로 눌렀는지 → 추천 품질 평가 근거 (발표용)
- `VOICE_SESSION.code`: 5분·1회용, `status`: waiting / connected / closed
- `POST.category`: 설정 나눔 / 사이트 이용 도움, `POST.target`: 누구에게 맞는지(저시력 · 손 떨림 · 처음 쓰는 분 등)
- `POST.setting_snapshot`: 작성 당시 UserSetting 값(JSON). 사이트 이용 도움 글은 비워 둘 수 있음
- `POST_LIKE`: (post, user) 한 쌍에 하나만

---

## 8. 프로젝트 구조

```
screenmate/
├─ backend/                    # Django REST Framework
│  ├─ config/
│  ├─ accounts/                # 회원, UserSetting                               (팀원 1)
│  ├─ remote/                  # VoiceSession, Utterance (폰 연결)                 (팀원 2)
│  ├─ recommend/               # ActionLog, 기능 추천 점수 계산                     (팀원 1)
│  ├─ lexicon/                 # EasyTerm                                        (팀원 2)
│  │  ├─ management/commands/collect_easy_terms.py   # 국립국어원 데이터 수집·정규화
│  │  └─ fixtures/easy_terms.json                     # ★ 500개 이상 (NF1303)
│  ├─ community/               # 설정 나눔 Post·Comment·PostLike + fixtures         (팀원 1)
│  └─ assist/                  # LLM, 요약, 의도, VoiceCommand                   (팀원 2)
│     ├─ llm.py  prompts.py  intent_rules.py  masking.py
│
├─ extension/                  # Chrome 확장 (Manifest V3, Vite + Vue 3)
│  ├─ manifest.json
│  └─ src/
│     ├─ shared/               # ★ 공동: schema.js(PageModel·Command), messages.js
│     ├─ content/              # ── 팀원 1 (F3)
│     │  ├─ collector.js       # DOM → PageModel, data-sm-id 부여
│     │  ├─ executor.js        # Command → 실제 클릭·입력·스크롤
│     │  ├─ observer.js        # MutationObserver, URL 변경 감지
│     │  ├─ mount.js           # Shadow DOM 호스트 생성, Vue 앱 마운트
│     │  └─ overlay/           # 오버레이 Vue 앱
│     │     ├─ OverlayApp.vue  EasyView.vue  BadgeLayer.vue
│     │     └─ blocks/ (Heading, Paragraph, List, Table, Image, ActionButton)
│     ├─ menu/                 # ── 팀원 2 (F1·F2) 페이지 안 메뉴 (overlay와 같은 Shadow DOM에 마운트)
│     │  ├─ MenuDrawer.vue  TalkButton.vue  SummaryCard.vue  PhonePairQR.vue  ConfirmDialog.vue
│     ├─ offscreen/            # ── 팀원 2: STT
│     └─ background/           # ── 팀원 2: API 클라이언트, TTS, 메시지 중계, 단축키
│
└─ web/                        # Vue 3 SPA — 본 서비스 (Vue 3 + vue-router + Pinia + Axios + Bootstrap 5.3)
```

### 웹 SPA 페이지 (NF1304: 5개 이상 → 10개)

웹 SPA는 **서비스 소개·설치 안내·계정·설정·커뮤니티**에 집중한다. 쉬운 말 사전은 확장의 재구성 화면·요약 안에서 쓰이는 데이터라 별도 웹 페이지를 두지 않는다.

**소리는 확장이 맡는다.** 확장의 content script는 웹 SPA 페이지에서도 동작하므로, 웹 SPA에는 읽어 주기·음성 입력을 따로 넣지 않는다. 예외는 확장이 없는 폰에서 여는 `/remote/:code`뿐이다 (폰 브라우저 음성 인식, 팀원 2).
페이지별 자세한 기획은 `docs/web-pages.md`.

| URL | 페이지 | 상단 메뉴 | 담당 |
|-----|--------|:---:|------|
| `/` | 홈: ScreenMate가 무엇인지, 사용법 3단계, 시작 안내 | ✅ | 팀원 1 |
| `/install` | 확장 프로그램 설치·사용 안내 | ✅ | 팀원 1 |
| `/login` | 로그인 (웹·확장 공용 토큰) | ✅ | 팀원 1 |
| `/signup` | 회원가입 | ✅ | 팀원 1 |
| `/settings` | 탭: 보기·듣기 / 메뉴 구성·폰 연결 / **내 이용 기록**(자주 쓴 기능·추천 반응·음성 명령) | ✅ (로그인 시) | 팀원 1 |
| `/community` | 설정 나눔 목록 (분류·대상으로 거르기) | ✅ | 팀원 1 |
| `/community/new` | 글쓰기 (내 설정 자동 첨부) | – | 팀원 1 |
| `/community/:id` | 글 상세 · 첨부 설정 · [내 설정에 적용] · 댓글 · 좋아요 | – | 팀원 1 |
| `/community/:id/edit` | 글 수정 (작성자만) | – | 팀원 1 |
| `/remote/:code` | 폰 말하기 화면. **확장 메뉴의 QR이 이 주소를 담고 있어 찍으면 바로 열림** (큰 말하기 버튼 + 큰 입력창). 웹 SPA 메뉴에 링크를 두지 않고 주소로만 접속 (개발 중에도 주소 직접 입력) | 숨김 | 화면 틀 팀원 1 · QR·말하기 기능 팀원 2 |

### 접근성 디자인 기준 (오버레이·페이지 안 메뉴·웹 공통)
- 기본 글자 20px 이상, 1.0 ~ 2.0배 조절 / 버튼 최소 48×48px
- 버튼마다 **큰 번호 + 글자 + 아이콘**, 명도 대비 4.5:1 이상, 고대비 모드
- 한 화면 주요 버튼 5개 이하, 나머지는 "더 보기"
- 모든 결과는 **보여 주기 + 읽어 주기**, 오래 걸리면 "읽는 중이에요" 안내 (웹 SPA의 읽어 주기는 확장이 맡음)
- 오버레이는 항상 **[끄기] [원본 보기]** 버튼을 같은 자리에 둠 (길을 잃지 않게)

---

## 9. 보안 · 개인정보 원칙

- `type=password`, 카드번호·주민번호 입력란은 **값을 읽지도, 서버로 보내지도 않음.** 오버레이에서도 대신 입력하지 않고 "원본 보기"로 전환
- LLM에는 **화면에 보이는 텍스트만**, 전화번호·주민번호·계좌번호 패턴은 `masking.py`에서 가린 뒤 전송
- 결제·제출·삭제·송금으로 보이는 버튼은 **실행 전 반드시 음성/화면으로 확인**
- 권한은 최소로: `activeTab`, `scripting`, `storage`, `tts`, `offscreen` + 우리 API 도메인 (전체 사이트 자동 주입이 꼭 필요할 때만 `<all_urls>`)
- LLM API 키는 Django에만 (`.env`), 확장 프로그램에 넣지 않음

### 동작하지 않는 곳 (발표 때 한계로 명시)
- `chrome://` 페이지, Chrome 웹 스토어, 내장 PDF 뷰어 (확장 주입 불가)
- 다른 출처 iframe 안 내용 (필요하면 `all_frames`로 일부 대응), 닫힌(closed) Shadow DOM, canvas로 그린 화면
- → 이런 페이지는 **번호 표시 모드**나 "원본 보기"로 안내

---

## 10. 역할 분담

### 10-1. 처음 나눈 안과 달라진 점

| 처음 안 | 지금 |
|---------|------|
| 팀원 1 = 기능 3 + **백엔드 전체** | 백엔드는 크롤링이 빠져 **가벼워짐**. 대신 기능 3이 **확장 프로그램의 심장(DOM 수집·오버레이·실행기)** 이 되어 가장 무거워짐 |
| 팀원 2 = 기능 1, 2 | 기능 1·2는 **content script가 만든 PageModel과 실행기**에 기대게 됨 → 둘 사이 약속(4장)이 가장 중요 |
| (없음) | 명세서 필수 요구사항: **기능 추천**(F3 화면과 한 몸), **쉬운 말 사전 데이터**(요약·TTS와 한 몸), 커뮤니티, 페이지 5개 이상 |

### 10-2. 제안하는 분담

| 구분 | 팀원 1 — "화면을 읽고, 골라서, 크게 다시 그리는 사람" | 팀원 2 — "쉬운 말로 이해시키고, 말 듣고, 말해 주는 사람" |
|------|-----------------------------------------------|-----------------------------------------|
| 보조 기능 | **F3** 화면 재구성 (쉬운 화면 · 번호 표시) | **F1** 쉬운 요약 · **F2** 음성 조작 · TTS |
| 필수 요구사항 | **기능 추천** (F1301): 점수 계산, ActionLog, 오버레이 "많이 쓰는 기능" | **쉬운 말 사전** (NF1303): 데이터 수집·정제·fixture, 요약·TTS 연동 |
| 확장 | `content/` 전부: collector · executor · observer · mount(오버레이·메뉴를 붙일 Shadow DOM) · overlay | `menu/`(페이지 안 메뉴) · `offscreen/` · `background/` |
| Django | 프로젝트 세팅, `accounts`, `recommend` | `assist`(LLM·프롬프트·의도·마스킹), `lexicon` |
| 폰 연결 | `/remote/:code` 화면 틀(웹 SPA 라우트·레이아웃) | `remote` 앱(VoiceSession·Utterance), QR 메뉴, `/remote/:code` 말하기·전송 기능, polling |
| 웹 SPA | **전체**: SPA 뼈대(라우터·Pinia·Axios·공통 접근성 CSS), 홈, 설치 안내, 회원, 설정(메뉴 구성·이용 기록 탭), 커뮤니티 | `/remote/:code`의 QR·말하기 기능, 설정 항목 중 메뉴 버튼 목록 등 확장과 맞출 값 제공 |
| 커뮤니티 | **설정 나눔** `community` 앱 CRUD + 웹 화면 4개 + [내 설정에 적용] (한 사람이 끝까지) | – |
| 문서 | ERD, API 명세(accounts·recommend), **추천 알고리즘 기술 설명**, Git 원칙 정리 | 요구사항 정의서, API 명세(assist·lexicon), **데이터 출처·이용 조건**, 프롬프트 설계서, 생성형 AI 활용 정리 |
| 테스트 | 대상 사이트 5곳 재구성·추천·실행기 점검 | 음성 명령 30문장 테스트, 요약 쉬움 점검, 시연 시나리오 |
| **공동** | `shared/schema.js`(PageModel·Command), `shared/messages.js`, 와이어프레임, 대상 사이트 선정, manifest 권한, README·발표 자료, 통합 테스트 | ← 같음 |

> 팀원 1의 content script는 모든 기능의 입력이라 일정이 밀리면 전체가 밀립니다.
> 웹 SPA는 화면 일관성을 위해 팀원 1이 전체를 맡고(커뮤니티 포함), 팀원 2는 확장의 메뉴·음성·요약과 폰 연결 기능에 집중합니다.
> 기능 추천은 오버레이가 "무엇을 크게 보여 줄지"를 정하는 일이라 팀원 1에게 두었고, 쉬운 말 사전은 요약·TTS와 같은 흐름이라 팀원 2에게 두었습니다.
> 밀릴 때 넘기기 쉬운 조각: `BadgeLayer.vue`(번호 표시 모드), 설정 페이지의 이용 기록 탭, 오버레이의 표·이미지 블록 컴포넌트.

### 10-3. 서로 기다리지 않는 법
- **1일차**: 확장 뼈대(manifest + 빈 content/menu/background + Vite 빌드)를 함께 만들고, `shared/schema.js`와 **가짜 PageModel JSON 3개**(뉴스 기사, 공공서비스 안내, 검색 결과)를 커밋
- 팀원 2는 가짜 PageModel로 요약·음성 → Command까지 먼저 개발, 팀원 1은 실제 DOM에서 같은 JSON이 나오도록 collector 개발
- 실행기가 나오기 전엔 `RUN_COMMAND`를 받으면 콘솔에만 찍는 **가짜 executor**로 연결 테스트
- 스키마를 바꿀 땐 PR에 변경 전/후 JSON을 붙이고 상대 리뷰 필수

---

## 11. 설계 단계 체크리스트

- [x] **강사님께 한 줄 확인** (2026-12-11 가능 답변 받음): 명세 기준 형식은 맞음(0-1장). "웹 SPA가 본 서비스, Vue로 만든 Chrome 확장은 보조 클라이언트" 구성임을 공유
- [ ] GitLab `13-pjt` 생성, 강사님 Maintainer 지정, 브랜치·커밋 원칙 README에 기록
- [ ] 국립국어원 쉬운 말 데이터(공공언어 평가 대체어 목록, 다듬은 말) 내려받기·이용 허락 조건 확인 → 500개 이상 정제 가능한지 확인
- [ ] 기능 추천 신호·화면 표시 방식 초안 (세부 가중치는 개발하며 확정)
- [x] 커뮤니티 주제·범위 확정 → "설정 나눔" (2-4장), 담당 팀원 1
- [ ] 대상 사이트 5곳 선정 후 **실제로 DOM 수집이 잘 되는지 먼저 시험** (뉴스 기사, 공공서비스 안내, 포털 검색, 병원·은행 공지 등)
- [ ] 사용자 시나리오 3개 (예: "손주가 보낸 뉴스 링크 읽기", "복지 혜택 검색", "병원 진료 시간 확인")
- [ ] 와이어프레임: 오버레이 쉬운 화면(★ 많이 쓰는 기능) / 번호 표시 / 페이지 안 메뉴(펼침·접힘) / 폰 말하기 화면 / 웹 SPA 10페이지
- [ ] 배포 방식 정하기 (폰 연결은 HTTPS 필수) · 개발 중 테스트용 터널(ngrok 등)
- [ ] `PageModel`·`Command`·메시지 프로토콜 확정
- [ ] ERD, API 명세서, manifest 권한 목록
- [ ] 요약 프롬프트 초안 (쉬운 말, 3문장, 할 일 목록, 어려운 용어 풀이, 페이지에 없는 내용 금지)

### 비기능 목표
- 오버레이 켜기 → 재구성 화면 표시 **1초 이내** (요약은 뒤이어 도착해도 됨)
- 음성 명령 → 실제 동작 **3초 이내** (규칙 매칭으로 처리되는 명령은 1초 이내)
- 키보드만으로 오버레이 전체 사용 가능, 모든 버튼에 `aria-label`

---

## 12. 진행 순서 (기간에 맞춰 조정)

```mermaid
gantt
    dateFormat  X
    axisFormat  %s단계
    section 공동
    형식 확인 · 대상 사이트 · 스키마 확정        :a1, 0, 1
    확장 뼈대 · 와이어프레임 · API 명세 · ERD   :a2, 1, 2
    통합 · 사용자 테스트 · 발표 준비             :a6, 6, 8
    section 팀원 1
    accounts · collector (DOM → PageModel)   :b1, 2, 4
    Shadow DOM 오버레이 · 쉬운 화면            :b2, 3, 5
    executor · observer · 번호 표시            :b3, 4, 6
    recommend 앱 · 많이 쓰는 기능 표시          :b4, 5, 7
    section 팀원 2
    SPA 뼈대 · 쉬운 말 데이터 수집 · fixture    :c1, 2, 4
    assist 요약(사전 연동) · 페이지 안 메뉴 · TTS :c2, 3, 5
    STT(offscreen) · intent API · Command 연결 :c3, 4, 6
    사전·설정·설치 안내 · 폰 연결(QR)           :c4, 5, 7
```

**MVP 완료 기준**
1. 대상 사이트 3곳에서 "사이트 접속 → Alt+S로 오버레이 켜기 → 쉬운 화면 + 요약 읽어 주기 → '○○ 검색해 줘' → 실제 검색 → 결과 페이지 자동 재구성 → '2번 눌러 줘' → '뒤로 가'"가 끊김 없이 동작
2. 필수 요구사항: `loaddata`로 쉬운 말 500개 이상 로드 · 어떤 사이트에서든 "많이 쓰는 기능" 추천 표시와 이유 · 요약·재구성 화면에 쉬운 말 적용 · 커뮤니티 CRUD(설정 나눔·내 설정에 적용) · 웹 SPA 10페이지 이동
3. 메뉴의 말하기 버튼과 폰(QR)으로 말한 명령이 같은 결과를 냄

---

## 13. 위험 요소와 대응

| 위험 | 대응 |
|------|------|
| 추천이 "단순 UI 재구성"으로 보일 위험 | 선택 근거(점수 신호)와 "왜 골랐는지" 이유를 화면·README에 보여 주고, `was_recommended`로 추천 적중률 제시 |
| 다듬은 말이 어르신에게 오히려 낯섦 | `senior_ok` 표시로 걸러 쓰고, 무조건 치환 대신 LLM 참고 + 검사 용도 |
| 데이터 이용 조건 문제 | 출처별 공공누리 유형 확인 후 README에 명시, fixture로 저장해 시연은 외부 호출 없이 가능 |
| 사이트마다 구조가 달라 재구성 품질 들쭉날쭉 | 범용 규칙 + `SiteRule` 보정, 어려우면 번호 표시 모드로 자동 전환 |
| 오버레이 CSS가 사이트와 충돌 | Shadow DOM + `all: initial`, z-index 최상단, 폰트 직접 지정 |
| 실제 요소 클릭이 안 먹힘 (React 등 프레임워크 사이트) | `click()` 외에 `focus` · `input`/`change` 이벤트 디스패치, 값 설정은 네이티브 setter 사용 |
| 페이지가 계속 바뀌어 재수집이 과도함 | MutationObserver 디바운스, 오버레이 자신의 변경은 무시 |
| LLM 지연·비용·환각 | `content_hash` 캐시, 본문 길이 제한, 규칙 매칭 우선, "페이지에 있는 내용만" 제약 |
| 마이크 권한·브라우저 차이 | offscreen 문서에서 권한 1회, Chrome 기준 개발, 실패 시 텍스트 입력 |
| PC에 마이크가 없음 | QR로 폰 연결, 폰에서도 음성 인식이 안 되면 키보드 받아쓰기 입력창 |
| 폰 연결이 HTTPS 없이 안 됨 | 배포(HTTPS) 일정에 포함, 개발 중엔 터널 사용 |
| 페이지 안 메뉴가 사이트 내용을 가림 | 펼칠 때 페이지 여백 확보, 깨지는 사이트는 겹쳐 표시 + 접기 손잡이 |

---

## 14. 협업 규칙

- 저장소: GitLab `13-pjt` (팀 대표 계정, 강사님 Maintainer)
- 브랜치: `main` ← `develop` ← `feature/{영역}-{내용}` (예: `feature/content-collector`, `feature/assist-summary`) — 브랜치 문제가 생기면 원인 분석을 README에 기록
- 프로젝트 종료 시 원칙 준수 점검 → README에 브랜치 용도 정리 + GitLab 커밋 내역 스크린샷
- 커밋: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`
- `extension/src/shared/` 변경은 상대 리뷰 필수
- 비밀값은 `.env`로만, `.env.example` 공유 / 확장 빌드 결과물(`dist/`)은 커밋하지 않음
