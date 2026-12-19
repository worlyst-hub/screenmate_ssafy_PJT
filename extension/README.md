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

오프라인 확인: 저장소 루트에서 `node --test extension/src/`, `extension/`과 `web/`에서 각각 `npm run build`. Chrome에서 실제 ID·여러 탭 즉시 반영·커뮤니티 설정 적용·서버 중지 후 캐시 사용은 별도 확인이 필요합니다.
