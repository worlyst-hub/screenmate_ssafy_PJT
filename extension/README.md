# ScreenMate Chrome 확장 프로그램

Chrome MV3 확장 프로그램입니다. 웹 로그인과 설정·관심사를 확장에 연결하고, 열린 탭의 쉬운 화면에 글자 크기·고대비·관심사를 반영합니다.

## 빌드와 로드

Node.js LTS에서 `extension/`으로 이동해 `npm install`, `npm run build`를 실행합니다. `dist/`에 `manifest.json`, `background.js`, `content.js`, `src/offscreen/index.html`이 생성됩니다. 개발 중에는 `npm run dev`로 content script를 변경할 때 다시 빌드합니다. 다른 엔트리를 변경하면 `npm run build`를 다시 실행합니다.

Chrome의 `chrome://extensions`에서 개발자 모드를 켠 뒤 **압축해제된 확장 프로그램을 로드합니다**를 눌러 `extension/dist/`를 선택합니다. 빌드 후 확장 프로그램 카드와 테스트 페이지를 새로고침합니다. 일반 http/https 페이지에서 `Alt+S`로 쉬운 화면을 엽니다.

## 확장 ID 고정

`public/manifest.json`에 공개 `key`를 넣었으며 고정 ID는 `ceaagahmpfpgkahpmjckpieclecnooei`입니다. 팀원 2도 저장소를 받아 다시 빌드하고 확장을 새로고침하면 같은 ID를 사용합니다. 키를 넣기 전에 로드한 확장은 삭제한 뒤 `extension/dist/`를 다시 로드합니다. **개인 키(`.pem`)는 저장소 밖에 보관하며 커밋하거나 공유하지 않습니다.**

## 웹 로그인과 설정 동기화 (T-15)

웹의 `http://localhost:5173` 또는 `http://127.0.0.1:5173`에서 로그인·회원가입하면 확장에도 로그인하고, 로그아웃하면 확장의 토큰·설정·관심사를 지웁니다. 이미 로그인한 웹을 다시 열어도 한 번 연결합니다. 웹의 `VITE_EXTENSION_ID`는 비우면 고정 ID를 사용합니다. 배포할 때는 manifest의 허용 주소와 확장의 `VITE_SCREENMATE_WEB_ORIGIN`을 함께 맞춰야 합니다.

설정·관심사 저장과 커뮤니티 [내 설정에 적용]은 기존 `SETTINGS_UPDATED` 메시지로 알립니다. background는 `assistRequest()`로 두 API를 다시 조회하고 `chrome.storage.local`에 저장합니다. 브라우저 시작·확장 설치/업데이트 및 30분 알람에서도 조회하며, 중복 조회는 합칩니다. 네트워크 오류에는 기존 값을 보존하고 401 또는 로그아웃에는 세 값을 지웁니다. 다른 계정으로 로그인할 때는 이전 계정의 캐시를 먼저 지웁니다. 추가 패키지는 없습니다.

팀원 2가 읽을 저장소 형식: `sm_settings`는 `/api/users/me/settings/` 응답 전체인 `{ font_scale: 1.6, high_contrast: true, tts_rate: 1.0, auto_read: false, default_mode: 'easy', menu_side: 'right', menu_open: false, menu_buttons: ['voice', 'summary', 'easy', 'font', 'phone', 'disconnect'], phone_enabled: false }`입니다. `sm_interests`는 `/api/users/me/interests/` 응답 중 `{ mode: 'manual', topics: ['news', 'health'] }`만 저장합니다(`mode`: `manual`/`auto`). `storage.onChanged`의 `local` 영역에서 각 키의 `newValue`를 읽고, 삭제되어 없으면 기본값으로 돌아갑니다. 메뉴 관련 값과 `tts_rate`·`auto_read`는 저장만 하며 실제 메뉴·읽어 주기 연결은 팀원 2가 담당합니다.

열린 모든 탭은 설정 변경을 즉시 받고, 오버레이의 가−/가+는 해당 탭에서만 적용합니다. 다시 열면 서버에서 받은 배율을 씁니다. 고대비는 검정·흰색·노랑을 사용합니다. **결과 메모:** `default_mode: 'badge'`는 읽어 두지만 번호 표시 화면이 아직 없어 쉬운 화면을 표시합니다.

오프라인 확인: 저장소 루트에서 `node --test "extension/src/**/*.test.js"`, `extension/`과 `web/`에서 각각 `npm run build`. Chrome에서 실제 ID·여러 탭 즉시 반영·커뮤니티 설정 적용·서버 중지 후 캐시 사용은 별도 확인이 필요합니다.

## 이용 기록과 많이 쓰는 기능 (T-16)

쉬운 화면을 열면 content가 입력칸을 제외한 버튼·짧은 링크 최대 200개를 `RECOMMEND`로 보내고, background가 기존 `postAssist()`로 `/api/function-recommendations/`를 호출합니다. 로그인하지 않아도 추천을 받을 수 있으며, 응답 전체를 3초로 제한하고 같은 주소·버튼 목록의 응답과 진행 중 요청을 탭별로 1분간 재사용합니다. 실패 응답도 잠시 재사용해 서버가 꺼졌을 때 반복 요청을 막습니다. 계정 변경·탭 닫힘 때 캐시를 비웁니다. 결과는 검색창 아래 **★ 많이 쓰는 기능**과 이유 한 줄로 표시하고, 실패·빈 결과·사라진 대상이면 추천 칸을 숨깁니다. 원래 화면은 추천을 기다리지 않고 표시됩니다.

쉬운 화면·메뉴·음성·폰의 `OPEN`은 기존 실행기를 통과해 성공한 경우에만 `ACTION_LOG`로 `/api/action-logs/`에 기록됩니다. 로그인 토큰이 없으면 서버에 기록 요청을 보내지 않습니다. 확인 대기·취소·실패, 입력칸과 민감 대상은 기록하지 않으며 주소는 `location.origin + location.pathname`, 라벨은 최대 100자만 보냅니다. 입력값·본문·쿼리·해시는 보내지 않고 요청 정보도 로그에 남기지 않습니다. ★ 버튼을 직접 눌렀을 때만 `was_recommended: true`이며, 확인이 필요한 기능도 승인 후 같은 표시를 유지합니다. 주제는 서버의 14개 단어로 맞춥니다(`entertain/enter/star → entertainment`, `stock → finance`, `shop/store → shopping`, `cafe → community`). 서버 관심사 `entertainment`는 연예 탭 정렬에도 반영됩니다.

추천 상태와 클릭 출처는 `content/recommend.js`에서 관리합니다. 기존 `PageModel`·`Command` 형식은 그대로이며, 첫 화면에서 이미 표시한 대상의 번호는 재사용하고 새 추천 대상은 기존 화면 번호 뒤에 배정합니다. 상세 화면에서는 추천 번호를 해제합니다. 고대비·글자 배율을 함께 따르며 버튼의 접근성 이름에는 번호·기능 이름·추천 이유가 들어갑니다.

1차 수정: 수집한 `meta`의 위젯·구역 탭과 페이지·순위 넘김 버튼은 추천 후보에서 제외하고 메일 같은 바로 가기는 유지합니다. 위젯 화면의 추천 칸은 그리드 한 줄 전체를 차지하며, 넓은 화면의 관심사 줄은 검색창 옆에 둡니다. 검색창은 추천 칸 높이만큼 늘어나지 않고, 추천 버튼은 넓은 화면에서 자동 줄바꿈하며 좁은 화면에서는 한 줄에 하나씩 표시합니다. 일반 홈도 검색창 다음의 추천 칸에 같은 버튼 배치를 적용합니다.

공동 메시지 변경(팀원 2 리뷰 필요): 기존 종류·함수는 유지하고 두 종류만 뒤에 추가했습니다. 향후 PR 설명에 아래 변경 전/후를 포함하며, SKETCH 4-4 반영은 리뷰 후 별도로 진행합니다.

변경 전:
```json
["PAGE_PARSED","RUN_COMMAND","COMMAND_RESULT","SPEECH_TEXT","SPEAK","OVERLAY_TOGGLE","SET_MODE","PHONE_PAIR","PHONE_STATUS","SETTINGS_UPDATED"]
```

변경 후:
```json
["PAGE_PARSED","RUN_COMMAND","COMMAND_RESULT","SPEECH_TEXT","SPEAK","OVERLAY_TOGGLE","SET_MODE","PHONE_PAIR","PHONE_STATUS","SETTINGS_UPDATED","ACTION_LOG","RECOMMEND"]
```

| 메시지 | content → background payload | background 응답 |
|---|---|---|
| `ACTION_LOG` | `{ "url": "https://www.daum.net/", "action_label": "통합검색", "topic": "news", "was_recommended": true }` | `{ "ok": true }`, 비로그인 `{ "ok": false, "signedIn": false }`, 실패 `{ "ok": false }` |
| `RECOMMEND` | `{ "url": "https://plus.gov.kr/", "actions": [{ "id": "a3", "no": 3, "label": "통합검색", "kind": "button" }] }` | `{ "ok": true, "items": [{ "id": "a3", "label": "통합검색", "reason": "이 페이지 이용자 90%가 누른 기능이에요" }] }`, 실패 `{ "ok": false }` |

T-16 1차 수정 오프라인 확인: `node --test extension/src/` **159개 통과**, `extension/`에서 `npm.cmd run build` 성공. 기존 설치 패키지만 사용했으며 추가 패키지·설치는 없습니다. 빌드의 `api.js` 정적·동적 import 중복 안내는 청크 분리가 되지 않는다는 경고이며 빌드는 성공합니다. 이번 수정의 Chrome 시각 확인과 Django 실연동 재확인은 실행하지 않았습니다.
