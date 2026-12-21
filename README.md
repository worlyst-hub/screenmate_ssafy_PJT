# screenmate_ssafy_PJT

SSAFY*1학기*최종\_관통프로젝트 "AI기반 보조 디지털 이용 서비스"

> **ScreenMate** — ATM의 확대모드처럼, 어떤 웹사이트든 크고 쉬운 화면으로 바꿔 주는 디지털 이용 보조 서비스
> 대상: 디지털 이용 취약계층 (노인 · 저시력자)

## 문서 안내

| 문서                     | 역할                                                                              |
| ------------------------ | --------------------------------------------------------------------------------- |
| [SKETCH.md](./SKETCH.md) | **설계 기준.** 무엇을 왜 어떻게 만들지 정한 문서. 개발 방향·기준이 바뀔 때만 수정 |
| README.md (이 문서)      | **진행 기록이자 제출 문서.** SKETCH를 기준으로 실제 구현한 내용을 계속 반영       |

## 진행 현황

| 구분          | 기능                                             |         설계 (SKETCH)         |       구현        |
| ------------- | ------------------------------------------------ | :---------------------------: | :---------------: |
| 보조 기능     | F3 화면 재구성 (오버레이: 쉬운 화면 · 번호 표시) |              ✅               |        🔄         |
| 보조 기능     | F1 쉬운 요약 · 읽어 주기 (TTS)                   |              ✅               |        ⬜         |
| 보조 기능     | F2 음성 조작 (STT → 명령 → 실제 클릭)            |              ✅               |        ⬜         |
| 보조 기능     | 페이지 안 메뉴                                   |              ✅               |        ⬜         |
| 보조 기능     | 폰 연결 (QR) — 마지막에 시도                     |              ✅               |        ⬜         |
| 필수 요구사항 | 추천 — 기능 추천 ("많이 쓰는 기능")              | ✅ (세부 공식은 개발 중 확정) |        ⬜         |
| 필수 요구사항 | API 활용 (LLM · 음성 인식 · TTS · 공공 데이터)   |              ✅               |        ⬜         |
| 필수 요구사항 | 커뮤니티 — 설정 나눔 (CRUD + 내 설정에 적용)     |              ✅               |        ⬜         |
| 필수 요구사항 | RESTful 원칙                                     |              ✅               |        ⬜         |
| 필수 요구사항 | Git 활용                                         |              ✅               |        🔄         |
| 필수 요구사항 | API Key 관리                                     |              ✅               |        ⬜         |
| 필수 요구사항 | 데이터 확보 — 쉬운 말 사전 500개 이상 fixture    |              ✅               |        ⬜         |
| 필수 요구사항 | 페이지 다양성 — 웹 SPA 10페이지                  |              ✅               | 🔄 (경로·빈 화면) |

⬜ 시작 전 · 🔄 진행 중 · ✅ 완료

## 기술 스택

- Back-end: Django 5.2 · Django REST Framework (Python 3.11)
- Front-end: Vue 3 SPA (Vue Router · Pinia · Axios · Bootstrap 5.3)
- Chrome 확장 프로그램: Manifest V3 · Vite · Vue 3
- AI: GMS(LLM) — 요약 · 의도 분석 · 기능 분류

## 실행 방법

개발 환경: Python 3.11(`.python-version`), Node.js 26 LTS(`.nvmrc`)

### 백엔드 준비

```powershell
cd backend
py -3.11 -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env   # .env에 실제 값 입력 (커밋 금지, 없으면 개발용 기본값 사용)
python manage.py migrate
python manage.py runserver   # http://127.0.0.1:8000/api/health/ → {"status": "ok"}
python manage.py test
```

| Method    | URL                                      | 설명                                             |
| --------- | ---------------------------------------- | ------------------------------------------------ |
| POST      | `/api/auth/registration/`                | 회원가입 → 201 + 토큰                            |
| POST      | `/api/auth/login/` · `/api/auth/logout/` | 로그인(토큰 발급) · 로그아웃                     |
| GET · PUT | `/api/users/me/settings/`                | 내 설정 조회·수정 (`Authorization: Token <key>`) |
| GET       | `/api/health/`                           | 서버 상태 확인                                   |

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

---

아래는 제출용 항목입니다. 개발을 진행하며 채웁니다.

## 팀원 정보 및 업무 분담

| 팀원   | 브랜치    | 담당                                                                                                            |
| ------ | --------- | --------------------------------------------------------------------------------------------------------------- |
| 팀원 1 | `sunhwan` | F3 화면 재구성(확장 content · 오버레이), 기능 추천, 회원, 웹 SPA 전체, 커뮤니티(설정 나눔), 확장 ID · 로그인 틀 |
| 팀원 2 | `NH`      | F1 요약 · F2 음성 · TTS · 페이지 안 메뉴 · 폰 연결(QR · 말하기 기능), 쉬운 말 사전                              |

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
- (프로젝트 종료 시 브랜치 용도 정리, 원칙 준수 점검, GitLab 커밋 내역 스크린샷 추가)

## 배운 점 · 어려웠던 점 · 느낀 점

(개발 후 작성)

## 서비스 URL

(배포 시 작성)
