# ScreenMate 공동 시연 준비

## 계획 대비 현재 위치

[SKETCH 12장](SKETCH.md)의 1~8은 날짜가 아닌 작업 단계다. 4~6단계에는 화면 실행기와 음성 명령을, 5~7단계에는 추천·설치·사전·폰 연결을 완성하고 6~8단계에 통합 검증과 발표 준비를 병행한다. 현재는 마지막 통합 검증 단계다. 아래 실기기 기준을 통과해야 MVP 시연 완료로 판단한다.

| 영역 | 지금 되는 일 | 남은 확인 |
| --- | --- | --- |
| F1 | 본문 요약, 5분간 본인 요약 재조회, 쉬운 말 풀이, 재생 속도, 화면 상단 읽기 | GMS가 날짜와 금액을 보존하는지, 한국어 음성이 재생되는지 |
| F2 | PC·QR 입력, 번호 선택, 검색, 뒤로 가기, 스크롤, 글자 크기, AI 명령 제안과 확인, 내 기록 조회·삭제 | 실제 Whisper 녹음과 다양한 말투, 페이지 전환 후 화면 유지 |
| F3 | 쉬운 화면, 번호 표시, 설정 동기화, 추천과 이유 | 좁은 화면의 번호 겹침, 키보드 조작, 사이트별 누락 |
| 웹 | 회원·설정, 글과 댓글 작성·조회·수정·삭제, 좋아요, 설정 공유, 사전 1,331건 | 서로 다른 기기의 두 계정으로 글과 설정 공유 |
| 배포 | 웹·API·휴대폰이 한 주소를 사용하고 설치 페이지에서 확장 ZIP 제공 | 실제 HTTPS 주소, DB, GMS 키, 무료 사용량 점검 |

## 다음 작업 순서

1. 개발 PC에서 master를 갱신한다. 기존 수정 사항이 있으면 먼저 확인한다. 이전 작업을 임시 보관했다면 `git stash list`와 `git stash show --stat`으로 비교한다. 기존 음성 구현과 충돌할 수 있으므로 일괄 복원하지 않는다.
2. Windows Git Bash에서 프로젝트 루트로 이동한 뒤 아래 명령을 실행한다. 새 명령 기록 테이블을 포함해 DB가 갱신된다. 확장은 다시 로드하고 열려 있던 웹페이지를 새로고침한다.

```bash
git status --short --branch
git switch master && git pull --ff-only origin master && py setup_screenmate.py
```

설치가 성공하면 터미널 두 개에서 각각 `backend/venv/Scripts/python.exe backend/manage.py runserver`와 `npm --prefix web run dev`를 실행한다.

3. 아래 순서로 테스트용 DB와 서버를 연결한다. 공개 전에는 가상 계정과 예문으로 검증하고 GMS의 외부 사용 허용 범위와 크레딧을 확인한다.
4. 공개 주소의 /install에서 받은 ZIP을 압축 해제하고 Chrome 개발자 모드에서 dist를 선택한다. 개발판과 배포판의 확장 ID가 같으므로 동시에 설치하지 않는다. 설치 후 배포 사이트에서 다시 로그인한다.
5. PC 두 대에서 계정 A와 B를 만든다. A가 올린 글을 B가 보고 설정을 적용한다. B가 댓글을 쓰고 수정한다. A가 B의 댓글을 수정할 수 없고 B가 A의 글을 삭제할 수 없는지 확인한다. 재배포 후에도 데이터가 남는지 본다.
6. PC에서 /remote를 열고 QR을 만든다. 휴대폰 카메라로 5분 안에 찍고 연결해 문장을 보낸다. PC 웹에서는 질문·검색에 사용한다. 외부 사이트를 조작할 때는 그 탭의 확장 메뉴에서 휴대폰 연결을 열고 문장 수신 후 화면 명령 실행을 누른다. 실제 QR, 계정 정보, 음성 내용은 발표 자료에 노출하지 않는다.
7. 네이버·다음·정부24 등 3개 사이트에서 Alt+S → 요약 듣기 → ‘기초연금 검색해 줘’ → 실행 확인 → 결과 페이지 쉬운 화면 → 실제 보이는 번호 선택 → ‘뒤로 가’를 각각 확인한다. 페이지에 안전한 검색창이 없으면 직접 검색을 안내한다. 결제나 삭제는 실행하지 않는다. 키보드 이동, 화면 표시 1초, 음성 명령 3초, 규칙 처리 1초 목표도 측정한다.
8. 실제 팀원 이름·회고·기능 캡처·데이터 이용허락 조건을 README에 기록한다. 팀 합의 후 master에 병합하고 GitLab 13-pjt, 강사 Maintainer 권한, 커밋 캡처, 발표 자료와 제출 여부를 확인한다.

## 배포 방법

로컬은 기존 SQLite를 유지한다. 배포판은 [PostgreSQL 연결 안내](https://supabase.com/docs/guides/database/connecting-to-postgres)에 따라 별도 프로젝트를 사용한다. 개발 DB의 계정과 게시물은 자동으로 옮기지 않는다.

1. Supabase에서 프로젝트를 만들고 Connect에서 **Session pooler**의 PostgreSQL URI를 복사한다. DB 비밀번호의 특수 문자는 URL 인코딩한다. 연결 역할에 스키마 생성 권한이 필요하다. 세션 단위로 검색 경로를 설정하므로 transaction pooler는 사용하지 않는다.
2. DB에는 전용 screenmate 스키마가 만들어진다. 해당 스키마는 Supabase Data API 노출 목록에서 제외하고 anon, authenticated 역할에 접근 권한을 주지 않는다. 인증과 회원 관리는 Django에서 처리한다.
3. Render Web Service 등 HTTPS를 종료하고 X-Forwarded-Proto를 덮어쓰는 서버에서 저장소 루트의 Dockerfile로 배포한다. 사용할 브랜치는 master, 상태 검사 경로는 /api/health/다. 제공되는 무료 플랜의 휴면·용량·사용량 제한을 확인한다. 웹과 API를 따로 배포할 필요가 없다.
4. Render에서는 New → Blueprint에서 이 저장소의 master 브랜치와 render.yaml을 선택한다. 무료 플랜인지 확인하고 DATABASE_URL 입력란에만 Session pooler URI를 넣는다. Django SECRET_KEY는 자동 생성된다. 자동 배포는 꺼져 있다. 이 설정은 Supabase DB를 새로 만들지 않는다.
5. Render의 RENDER_EXTERNAL_URL을 서버 시작 시 읽어 QR과 설치 ZIP에 사용한다. 브라우저에서 배포 주소의 /remote를 열어 로그인하고 QR을 새로 만든다. 휴대폰과 PC 모두 같은 배포 서버를 사용해야 한다. 주소가 바뀌면 /install에서 배포용 확장을 다시 받아 설치한다.

| 변수 | 설정 |
| --- | --- |
| SCREENMATE_WEB_ORIGIN | Render 기본 주소를 쓰면 생략. 직접 연결한 도메인이 있을 때만 최종 HTTPS 주소를 지정 |
| DATABASE_URL | Session pooler 연결 문자열. 실행 시에만 주입 |
| SECRET_KEY | 새로 만든 50자 이상의 무작위 값. 실행 시에만 주입 |
| LLM_MOCK | auto는 GMS_API_KEY를 등록하면 실제 호출. True는 크레딧 사용 중지 |
| GMS_API_KEY | 실제 호출 시에만 실행 환경에 저장 |
| GMS_BASE_URL | https://gms.ssafy.io/gmsapi/api.openai.com/v1 |
| GMS_MODEL / GMS_STT_MODEL | gpt-5.4-mini / whisper-1 |
| NAVER_CLIENT_ID / NAVER_CLIENT_SECRET | 선택. 없으면 검색 링크 사용 |

서버 시작 시 스키마 생성, migrate, 빈 사전 초기화, 정적 파일 수집을 실행한다. 실행 중인 서버의 /api/health/가 200인지, /install에서 ZIP을 받을 수 있는지 확인한다. 로컬 터널용 8142 서버는 이 구성에서 필요 없다. 실제 API 키는 Git, VITE 환경 변수, 빌드 인수, 채팅에 넣지 않는다.

## 개인정보와 제한

- 화면 명령 기록에는 사용자, 명령 종류와 시각만 저장한다. 명령 성공 여부를 의미하지 않는다. AI 제안은 사용자가 확인한 후 실행한다.
- 폰에서 전송한 문장은 별도 기록이다. 내 설정 → 내 이용 기록에서 지울 수 있다. 녹음은 인식을 위해 GMS에 전달되며 서버에 녹음 파일로 보관하지 않는다.
- 요약은 사용자별 프로세스 메모리에 최대 5분 남는다. 서버 재시작 시 없어질 수 있다. 현재 한 Gunicorn 프로세스에 맞춰져 있다.
- 비용을 줄이려면 먼저 모의 모드에서 문자 전송과 명령을 확인한다. 이 모드에서 실제 Whisper와 AI 답변은 사용할 수 없다.
