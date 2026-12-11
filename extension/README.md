# ScreenMate Chrome 확장 프로그램

Chrome MV3 확장 프로그램의 초기 뼈대입니다. 현재는 content script, background service worker, offscreen 문서에 동작 확인용 로그만 있습니다.

## 빌드와 로드

Node.js LTS에서 `extension/`으로 이동해 `npm install`, `npm run build`를 실행합니다. `dist/`에 `manifest.json`, `background.js`, `content.js`, `src/offscreen/index.html`이 생성됩니다. 개발 중에는 `npm run dev`로 content script를 변경할 때 다시 빌드합니다. 다른 엔트리를 변경하면 `npm run build`를 다시 실행합니다.

Chrome의 `chrome://extensions`에서 개발자 모드를 켠 뒤 **압축해제된 확장 프로그램을 로드합니다**를 눌러 `extension/dist/`를 선택합니다. 빌드 후 확장 프로그램 카드와 테스트 페이지를 새로고침합니다. 일반 http/https 페이지의 개발자 도구 콘솔에서 `[ScreenMate] content script loaded`를 확인합니다.

## 확장 ID 고정

팀원 1이 Chrome에서 확장 프로그램을 패키징해 개인 키(`.pem`)와 공개 키를 생성합니다. 공개 키의 Base64 문자열을 `public/manifest.json`의 최상위 `key` 필드에 넣고 팀원과 공유합니다. 같은 `key`를 사용하면 두 사람의 확장 ID가 같아집니다. **`.pem` 개인 키는 커밋하거나 공유하지 않습니다.** 현재 manifest에는 `key`가 없으며, 팀원 1이 공개 키를 준비한 뒤 추가합니다.
