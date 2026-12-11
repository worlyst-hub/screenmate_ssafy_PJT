# ScreenMate 작업 규칙 (AI 에이전트 공통)

이 파일은 Codex와 Claude Code가 함께 읽는 공통 규칙입니다. Claude Code는 `CLAUDE.md`에서 이 파일을 불러옵니다.
같은 실수가 반복되면 여기에 한 줄을 추가하고, 200줄을 넘기지 않습니다.

## 프로젝트

- SSAFY 1학기 관통 프로젝트(13-pjt, 자율 주제). 디지털 취약계층(노인·저시력자)을 위한 AI 디지털 이용 보조 서비스
- ATM 확대모드처럼 아무 웹사이트 위에 크고 쉬운 Vue 화면을 덮어 주고, 요약·음성 조작·기능 추천을 제공
- 응답, 주석, 문서는 한국어로 작성

## 문서 역할

- **`SKETCH.md` = 설계 기준.** 무엇을 왜 어떻게 만들지 정한 문서. 구현은 이 문서를 기준으로 한다
  - 개발 방향이나 기준(기능 범위, 구조, 스키마, API, 역할)을 바꿔야 할 때만 수정한다. 수정 전에 사용자에게 확인한다
- **`README.md` = 진행 기록이자 제출 문서.** SKETCH를 기준으로 실제로 구현한 내용을 반영해 계속 고친다
  - 기능을 구현하거나 바꿀 때마다 진행 현황, 실행 방법, 핵심 기능 설명을 갱신한다
- 구현이 SKETCH와 달라질 때
  - 방향·기준 자체가 바뀌는 경우 → `SKETCH.md` 수정 (+ README 반영)
  - 구현 세부만 다른 경우 → `README.md`의 "설계와 달라진 점"에 기록

## 현재 상태

- 틀 완료 (T-01~T-06): Django 프로젝트·토큰 로그인, 확장 MV3 빌드, Shadow DOM 오버레이(`Alt+S`), 공동 스키마 `extension/src/shared/`
- `web/` 뼈대 완료(T-06, 팀원 1 영역): 10개 경로는 빈 화면, 로그인 상태(Pinia `auth`)·Axios `api/client.js`·글자 크기(`ui`) 준비됨. 진행 현황은 README.md, 작업 카드는 `docs/tasks/`
- 확장 메시지는 `shared/messages.js`의 `{ type, payload }` 형식과 함수만 쓴다. 문자열을 직접 쓰지 않는다
- 페이지 안 메뉴(`menu/index.js`의 `mountMenu`)는 `content/index.js`가 넘기는 `ctx` 함수(`runCommand`·`toggleOverlay`·`isOverlayOpen`)로 content와 통신한다. 실행기는 지금 가짜(`content/executor.js`)

## 저장소 구조 (예정)

```
backend/     Django 5.2 + DRF  (accounts, assist, recommend, lexicon, community, remote)
extension/   Chrome 확장 MV3, Vite + Vue 3  (content, overlay, menu, offscreen, background, shared)
web/         Vue 3 SPA — 본 서비스  (Vue Router, Pinia, Axios, Bootstrap 5.3)
docs/        기획·설계 문서
```

## 과제 규정 (반드시 지킴)

- Back-end는 Django만. Front-end는 Vue 3와 순수 JS만. React 등 다른 프레임워크 금지
- FastAPI는 쓰지 않는다
- 확장 프로그램은 Vite 기본 multi-entry 빌드로 묶는다. 확장 전용 Vite 플러그인(CRXJS 등)은 쓰지 않는다
- Python 3.11, Node.js LTS, Django 5.2, Vue 3, Axios, Bootstrap 5.3
- API는 RESTful로: URL은 명사(리소스), 동작은 HTTP Method, 상황에 맞는 상태 코드(201·204·400·401·403·404 등)
- 핵심 데이터(쉬운 말 사전)는 실제 데이터 500개 이상을 loaddata 가능한 fixture로 포함

## 비밀값

- API 키(GMS 등)는 `backend/.env`에만 둔다. `.env`는 커밋하지 않고 `.env.example`만 커밋
- Vite의 `VITE_` 변수는 빌드 결과에 공개되므로 API 주소 같은 공개값만 넣는다
- 확장 프로그램 코드에 LLM 키를 넣지 않는다. LLM 호출은 Django에서만
- 비밀값을 출력하거나 로그에 남기지 않는다

## Git 규칙

- `master`: 팀원 두 명이 상의한 뒤에만 병합. 에이전트는 `master`에 직접 커밋·push·병합하지 않는다
- 개인 작업 브랜치: 팀원 1 `sunhwan`, 팀원 2 `NH`. 지금 체크아웃된 브랜치에서만 작업
- 커밋 접두어: `feat:` `fix:` `docs:` `refactor:` `test:` `chore:`
- 한 커밋에는 한 가지 목적만. 사용자가 요청할 때만 커밋·push
- 커밋하면 안 되는 것: `.env`, `node_modules/`, `dist/`, `venv/`, `db.sqlite3`, `CLAUDE.local.md`, `.claude/settings.local.json`

## 역할 범위 (상대 영역은 상의 없이 크게 바꾸지 않음)

- 팀원 1: `extension/src/content/`(DOM 수집·오버레이·실행기·Shadow DOM 마운트), `backend/accounts`·`recommend`·`community`, `web/` 전체, 확장 ID 고정·로그인 방식 틀
- 팀원 2: `extension/src/menu/`·`offscreen/`·`background/`, `backend/assist`·`lexicon`·`remote`, `web/`의 `/remote/:code` QR·말하기 기능
- 공동: `extension/src/shared/`(PageModel·Command 스키마, 메시지 형식). 변경 시 PR 설명에 변경 전/후 JSON을 적고 상대 리뷰를 받는다
- 커뮤니티: 주제 "설정 나눔"(SKETCH 2-4), 백엔드·화면 모두 팀원 1
- 웹 SPA 페이지 구성과 담당은 `docs/web-pages.md`를 따른다

## 작업 분담 (Codex · Claude Code)

- **Claude Code**: 작업 카드 작성, Codex 결과 검토, README 갱신, 커밋·push
- **Codex**: 작업 카드(`docs/tasks/T-xx.md`)대로 코드를 구현하고 완료 조건을 실행해 확인한다
  - 커밋·push하지 않는다. 카드의 "파일" 범위 밖은 고치지 않는다. 범위 밖 수정이 필요하면 멈추고 이유를 적는다
- 작업 카드 형식: 담당 / 목표 / 파일 / 기준(SKETCH 장) / 완료 조건 / 하지 말 것 / 수정 요청 / 상태

## 작업 원칙

- 작게 바꾸고, 바꾼 이유를 설명한다. 요청받지 않은 대규모 리팩터링은 하지 않는다
- 새 패키지를 쓰면 `requirements.txt` 또는 `package.json`에 반영하고, 규정 위반(프레임워크 여부)인지 먼저 확인한다
- 개인정보: 비밀번호·카드번호 입력값은 읽지도 서버로 보내지도 않는다. LLM에는 화면에 보이는 텍스트만, 가림 처리 후 보낸다
- 결제·제출·삭제·송금 같은 버튼은 실행 전에 사용자 확인을 거치게 만든다

## 접근성 기준 (오버레이·메뉴·웹 공통)

- 기본 글자 20px 이상, 1.0~2.0배 조절 / 버튼 최소 48×48px / 명도 대비 4.5:1 이상
- 버튼마다 번호·글자·아이콘을 함께 표시하고 `aria-label`을 단다
- 결과는 보여 주기와 읽어 주기를 함께 제공. 단, 웹 SPA는 소리 기능을 직접 넣지 않고 확장이 읽어 준다 (예외: `/remote/:code` 폰 음성 인식)

## 실행 명령

- backend (`backend/`, 가상환경 `venv/`): `python manage.py migrate`, `python manage.py runserver`, `python manage.py test`
- extension (`extension/`): `npm run build` 후 `chrome://extensions`에서 새로고침. `npm run dev`는 content만 다시 빌드
- 확장 테스트 (저장소 루트): `node --test extension/src/` (공동 스키마 + 실행기)
- web (`web/`): `npm run dev`(포트 5173 고정), `npm run build`
