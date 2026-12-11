# ScreenMate 웹 SPA

Vue 3, Vite, Pinia, Vue Router, Axios, Bootstrap 5.3으로 만든 웹 서비스 뼈대입니다. 현재 각 화면은 제목과 준비 중 문구만 표시합니다.

## 실행

`web/`에서 `.env.example`을 `.env`로 복사한 뒤 공개 API 주소를 확인합니다. 이어서 `npm install`, `npm run dev`를 실행하고 `http://localhost:5173`에 접속합니다. 배포용 빌드는 `npm run build`입니다.

## 구조

- `src/router/`: 경로, 문서 제목, 로그인 필요 경로 처리
- `src/views/`: 각 페이지 자리
- `src/components/`: 공통 헤더와 푸터
- `src/stores/`: 로그인 토큰과 글자 크기 상태
- `src/api/`: Axios 클라이언트와 토큰 처리
- `src/assets/`: 공통 접근성 CSS

## 경로

| 경로 | 화면 | 로그인 필요 |
|---|---|---|
| `/` | 홈 | 아니요 |
| `/install` | 설치 안내 | 아니요 |
| `/login` | 로그인 | 아니요 |
| `/signup` | 회원가입 | 아니요 |
| `/settings` | 내 설정 | 예 |
| `/community` | 설정 나눔 | 아니요 |
| `/community/new` | 글쓰기 | 예 |
| `/community/:id` | 글 상세 | 아니요 |
| `/community/:id/edit` | 글 수정 | 예 |
| `/remote/:code` | 폰으로 말하기 | 아니요 |

그 밖의 경로에는 404 화면을 표시합니다. 폰으로 말하기 화면은 공통 헤더와 푸터 없이 표시합니다.
