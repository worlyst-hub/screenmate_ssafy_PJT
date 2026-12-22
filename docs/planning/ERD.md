# ScreenMate 데이터베이스 모델링 (ERD)

![ERD](erd.png)

```mermaid
erDiagram
    USER ||--|| USER_SETTING : "설정"
    USER ||--o| USER_INTEREST : "관심사"
    USER ||--o{ ACTION_LOG : "이용 기록"
    USER ||--o{ VOICE_COMMAND : "화면 명령"
    USER ||--o{ VOICE_SESSION : "휴대폰 연결"
    VOICE_SESSION ||--o{ UTTERANCE : "보낸 문장"
    USER ||--o{ POST : "글 작성"
    USER ||--o{ COMMENT : "댓글 작성"
    POST ||--o{ COMMENT : "댓글"
    USER ||--o{ POST_LIKE : "좋아요"
    POST ||--o{ POST_LIKE : "좋아요"
```

| 테이블 (앱) | 담는 데이터 | 관계 |
|------|------|------|
| USER (accounts) | 아이디·비밀번호·이메일·닉네임, 관리자 여부(`is_staff`) | — |
| USER_SETTING (accounts) | 글자 배율, 고대비, 읽기 속도, 자동 읽기, 기본 화면, 메뉴 위치·펼침·버튼 순서, 휴대폰 연결 사용 | USER 1:1, 회원가입 때 자동 생성 |
| USER_INTEREST (recommend) | 관심사 모드(직접·자동), 관심 주제, 고정 주제, 자동 분석 이유·이전 주제 | USER 1:1 |
| ACTION_LOG (recommend) | 누른 버튼의 도메인·정리된 경로·버튼 이름·기능 종류·주제, 추천으로 눌렀는지, 누른 시각 (기능 추천의 집단·개인 신호) | USER 1:N |
| VOICE_COMMAND (assist) | 화면 명령 종류와 시각만 (내용은 저장하지 않음) | USER 1:N |
| VOICE_SESSION (remote) | 휴대폰 연결 코드, 상태(대기·연결·종료), 만료 시각, 휴대폰 토큰 해시 | USER 1:N |
| UTTERANCE (remote) | 휴대폰에서 보낸 문장 | VOICE_SESSION 1:N |
| POST (community) | 분류(설정 나눔·이용 도움), 대상, 제목·내용, 작성 당시 내 설정 복사본(`setting_snapshot`) | USER 1:N |
| COMMENT (community) | 댓글 내용·시각 | POST 1:N, USER 1:N |
| POST_LIKE (community) | 좋아요 (회원·글 조합 중복 금지) | POST 1:N, USER 1:N |
| EASY_TERM (lexicon) | 어려운 말·쉬운 말·다른 표기, 원본 연번 (국립국어원 1,331건) | 독립 테이블 |

요약 결과는 테이블에 저장하지 않고 5분 캐시에만 둡니다.
