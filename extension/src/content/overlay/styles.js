// 고대비 모드는 사이트색과 의미색까지 검정·흰색·노랑으로 바꾼다.
export const highContrastTheme = Object.freeze({
  '--sm-page': '#000000', '--sm-card': '#000000', '--sm-ink': '#ffffff',
  '--sm-accent': '#ffff00', '--sm-link': '#ffff00', '--sm-accent-text': '#000000',
  '--sm-accent-soft': '#000000', '--sm-primary': '#ffff00', '--sm-primary-text': '#000000', '--sm-border': '#ffffff', '--sm-muted': '#ffffff',
  '--sm-badge': '#ffff00', '--sm-badge-ink': '#000000',
})

export const styles = `
  :host {
    all: initial !important; position: fixed !important; inset: 0 !important;
    z-index: 2147483647 !important; display: block !important; pointer-events: none !important;
    font: 20px/1.5 "Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif !important;
  }
  *, *::before, *::after { box-sizing: border-box; }
  .sm-layout { position: fixed; inset: 0; pointer-events: none; font: 20px/1.5 "Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif; }
  .sm-overlay { position: absolute; inset: 0; padding-right: 48px; overflow-y: auto; overflow-x: hidden; background: #F5F5F7; color: #1F2328; pointer-events: auto; overscroll-behavior: contain; }
  .sm-overlay[hidden] { display: none; pointer-events: none; }
  .sm-easy {
    --sm-border: #E5E5EA; --sm-muted: #5B5F66; --sm-badge: #FFD43B; --sm-badge-ink: #1F2328;
    font-size: calc(20px * var(--sm-scale)); line-height: 1.5; overflow-wrap: anywhere;
    container-type: inline-size; background: var(--sm-page); color: var(--sm-ink); min-height: 100%;
  }
  .sm-easy h1, .sm-easy h2, .sm-easy h3, .sm-easy p { margin: 0 0 16px; }
  .sm-easy h1, .sm-easy h2 { font-size: 1.4em; line-height: 1.4; }
  .sm-easy h3 { font-size: 1.2em; }
  .sm-easy button {
    min-width: 48px; min-height: 48px; max-width: 100%; padding: 10px 16px;
    border: 1.5px solid var(--sm-muted); border-radius: 12px; background: var(--sm-card);
    color: var(--sm-ink); font: inherit; font-weight: 700; cursor: pointer; overflow-wrap: anywhere;
  }
  .sm-easy button:hover:not(:disabled) { background: var(--sm-accent-soft); }
  .sm-easy button:disabled { background: #E3E5E8; color: #484848; cursor: default; }
  .sm-overlay :focus-visible { outline: 3px solid #1F2328; outline-offset: 3px; box-shadow: 0 0 0 6px #fff; }
  .sm-menu button:focus-visible { outline: 3px solid #FFD43B; outline-offset: 3px; }
  .sm-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .sm-topbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 20px; min-height: 80px; padding: 16px 30px; background: #1F2328; color: #fff; }
  .sm-brand { display: flex; align-items: baseline; flex-wrap: wrap; gap: 16px; min-width: 0; }
  .sm-brand h1 { margin: 0; }
  .sm-site-name { font-size: max(calc(20px * var(--sm-scale)), .8em); color: #C3C8CF; }
  .sm-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .sm-toolbar button, .sm-toolbar button:disabled { border-color: #fff; background: transparent; color: #fff; border-radius: 24px; }
  .sm-toolbar button:hover:not(:disabled) { background: #383F48; }
  .sm-content { max-width: 1440px; width: calc(100% - 64px); margin: 28px auto; padding-bottom: 28px; }
  .sm-content > * + * { margin-top: 24px; }
  .sm-action-no {
    display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto;
    min-width: calc(36px * var(--sm-scale)); height: calc(36px * var(--sm-scale)); padding: 0 4px;
    font-size: calc(20px * var(--sm-scale)); line-height: 1; font-weight: 700; vertical-align: middle;
    border: 1.5px solid var(--sm-badge-ink); border-radius: 50%; background: var(--sm-badge); color: var(--sm-badge-ink);
  }
  .sm-widget, .sm-interest, .sm-info-card, .sm-summary-card, .sm-dialog-card, .sm-input-card, .sm-article-card {
    min-width: 0; padding: 20px; border: 1px solid var(--sm-border); border-radius: 24px;
    background: var(--sm-card); color: var(--sm-ink); box-shadow: 0 2px 8px #1F232808;
  }
  .sm-dialog-card { border: 3px solid var(--sm-accent); }
  .sm-summary-card { border-left: 8px solid var(--sm-accent); }
  .sm-summary-heading, .sm-detail-heading, .sm-detail-footer { display: flex; align-items: center; flex-wrap: wrap; gap: 16px; }
  .sm-summary-heading { justify-content: space-between; margin-bottom: 12px; }
  .sm-summary-heading h2, .sm-detail-heading h2 { margin: 0; }
  .sm-summary-card p, .sm-info-card p:last-child { margin: 0; }
  .sm-easy .sm-read, .sm-detail-footer > button + button { background: #1F2328; color: #fff; border-color: #1F2328; }
  .sm-easy .sm-read:hover:not(:disabled), .sm-detail-footer > button + button:hover:not(:disabled) { background: #383F48; }
  .sm-detail-footer > button { flex: 1; }
  .sm-page-search {
    display: flex; flex-wrap: nowrap; align-items: center; gap: 8px; min-width: 0;
    padding: 6px 6px 6px 12px; border: 2px solid var(--sm-muted); border-radius: 18px; background: var(--sm-card);
  }
  .sm-page-search input { flex: 1 1 0%; min-width: 0; width: 0; min-height: 48px; padding: 8px 4px; border: 0; border-radius: 8px; background: var(--sm-card); color: var(--sm-ink); font: inherit; }
  .sm-page-search input::placeholder { color: var(--sm-muted); opacity: 1; }
  .sm-easy .sm-page-search .sm-action { flex: 0 0 auto; width: auto; min-height: 48px; padding: 10px 16px; white-space: nowrap; background: var(--sm-primary, #1F2328); color: var(--sm-primary-text, #fff); border: 2px solid #1F2328; }
  .sm-page-search-icon { display: none; }
  .sm-recommend h2 { font-size: max(calc(20px * var(--sm-scale)), .8em); color: var(--sm-muted); margin-bottom: 8px; }
  .sm-recommend-grid { display: flex; flex-wrap: wrap; gap: 10px; padding: 4px; }
  .sm-easy .sm-recommend-action { flex: 0 1 auto; max-width: 100%; overflow-wrap: anywhere; padding: 8px 12px; border-radius: 32px; border-color: var(--sm-muted); }
  .sm-recommend-title { display: flex; align-items: center; gap: 8px; white-space: normal; overflow-wrap: anywhere; }
  .sm-recommend-title strong { min-width: 0; }
  .sm-action-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
  .sm-easy .sm-action { display: flex; align-items: center; gap: 12px; width: 100%; min-width: 48px; min-height: 88px; padding: 12px; text-align: left; font-size: 1.1em; line-height: 1.4; }
  .sm-action-label { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  /* 여러 칸 버튼은 두 줄까지만 보이고 넘치는 글자는 말줄임 */
  .sm-action-grid .sm-action-label { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  .sm-shortcuts { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .sm-icon, .sm-icon img, .sm-sprite-clip { display: inline-block; width: 36px; height: 36px; flex: 0 0 36px; object-fit: contain; }
  .sm-sprite-clip { overflow: hidden; }
  .sm-category-grid, .sm-info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  .sm-easy .sm-category { display: flex; align-items: center; gap: 18px; padding: 0 16px 0 0; text-align: left; min-width: 0; min-height: 116px; border-color: var(--sm-border); border-radius: 24px; box-shadow: 0 2px 8px #1F232808; }
  .sm-easy .sm-category-compact { min-height: 88px; }
  .sm-category-compact .sm-category-heading { align-items: center; }
  .sm-category-band { display: flex; align-items: center; justify-content: center; align-self: stretch; padding: 16px; background: var(--sm-accent-soft); border-radius: 23px 0 0 23px; }
  .sm-category-text { flex: 1; min-width: 0; padding: 16px 0; }
  .sm-category-heading { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
  .sm-category-heading strong { font-size: 1.2em; }
  .sm-category-heading > span { border-radius: 20px; padding: 0 12px; background: var(--sm-page); }
  .sm-preview { display: -webkit-box; margin-top: 8px; font-weight: 400; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .sm-info-card h3 { display: flex; align-items: center; gap: 12px; }
  .sm-tabs { display: flex; flex-wrap: wrap; gap: 8px; }
  .sm-tabs button { display: flex; align-items: center; gap: 8px; border-radius: 32px; padding: 8px 12px; }
  .sm-tabs button[aria-pressed=true] { background: var(--sm-accent-soft); color: var(--sm-ink); border: 2px solid var(--sm-accent); }
  .sm-detail-group + .sm-detail-group { padding-top: 24px; border-top: 1px solid var(--sm-border); }
  .sm-easy .sm-more { margin-top: 20px; width: 100%; }
  .sm-article-list { display: grid; gap: 16px; }
  .sm-article-card { display: flex; align-items: center; padding: 12px; gap: 12px; }
  .sm-easy .sm-article-open { flex: 1; min-width: 0; padding: 0; border: 0; overflow: hidden; }
  .sm-article-open .sm-action-label { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  .sm-easy .sm-article-read { flex: 0 0 auto; white-space: nowrap; background: var(--sm-page); color: var(--sm-ink); border: 0; }
  .sm-input-card { margin-top: 16px; }
  .sm-block + .sm-block { margin-top: 24px; }
  .sm-block ul { padding-left: 1.5em; }
  .sm-block li + li { margin-top: 8px; }
  .sm-table-scroll { max-width: 100%; overflow: auto; }
  .sm-easy table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .sm-easy td { padding: 8px; border: 1px solid var(--sm-muted); }
  .sm-easy caption { text-align: left; margin-bottom: 12px; }
  .sm-hidden-note { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px; padding: 20px 24px; border-radius: 16px; background: var(--sm-card); color: var(--sm-muted); }
  .sm-hidden-note p { margin: 0; }
  .sm-widget-head, .sm-widget-columns { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }
  .sm-widget-head { align-items: start; }
  .sm-easy[data-size=wide] .sm-widget-columns { grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr); align-items: stretch; }
  .sm-widget-head > .sm-recommend { grid-column: 1; min-width: 0; }
  .sm-widget-main, .sm-widget-side { display: grid; gap: 20px; align-content: start; min-width: 0; }
  .sm-interest { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; padding: 12px 16px; }
  .sm-interest > div { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; }
  .sm-interest-label { font-size: max(calc(20px * var(--sm-scale)), .8em); color: var(--sm-muted); }
  .sm-interest strong { font-size: 1em; }
  .sm-easy .sm-text-link { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 48px; min-height: 48px; padding: 4px; border: 0; color: var(--sm-link); background: transparent; font-size: max(calc(20px * var(--sm-scale)), .8em); font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
  .sm-widget-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .sm-widget-heading h2 { margin: 0; font-size: 1.1em; }
  .sm-widget-list, .sm-stock-list { list-style: none; margin: 16px 0; padding: 0; }
  .sm-widget-list li + li, .sm-stock-list li + li { border-top: 1px solid var(--sm-border); }
  .sm-easy .sm-widget-list button { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; padding: 16px 0; border: 0; }
  .sm-widget-photo { display: block; width: 120px; height: 80px; flex: 0 0 120px; border-radius: 12px; overflow: hidden; background: var(--sm-border); }
  .sm-widget-photo img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .sm-widget-story { display: grid; gap: 8px; flex: 1; min-width: 0; white-space: normal; overflow-wrap: anywhere; }
  .sm-widget-source { font-size: max(calc(20px * var(--sm-scale)), .8em); color: var(--sm-muted); font-weight: 400; }
  .sm-widget-pager { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; justify-content: center; margin-top: 16px; }
  .sm-widget-pager button { padding: 8px; }
  .sm-account-actions { display: flex; flex-wrap: wrap; gap: 10px; padding: 4px; }
  .sm-easy .sm-account-actions button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; white-space: normal; flex-shrink: 1; max-width: 100%; }
  .sm-easy .sm-account-primary { flex-basis: 100%; min-height: 64px; background: var(--sm-primary, #FFD43B); border: 2px solid #1F2328; color: var(--sm-primary-text, #1F2328); }
  .sm-easy .sm-account-primary:hover:not(:disabled) { background: var(--sm-primary, #FFD43B); text-decoration: underline; }
  .sm-easy .sm-account-secondary { padding: 8px 12px; }
  .sm-rank h2, .sm-weather h2, .sm-stock h2 { font-size: 1em; }
  .sm-rank-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
  .sm-rank-line { display: flex; align-items: center; gap: 10px; }
  .sm-rank-line strong { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .sm-easy .sm-rank-open { width: 100%; min-height: 48px; padding: 8px 10px; text-align: left; border: 0; border-radius: 12px; background: transparent; box-shadow: none; }
  .sm-easy .sm-rank-open:hover:not(:disabled) { background: var(--sm-page); }
  .sm-rank-open strong { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  /* 순위 칸은 오른쪽 열의 남은 높이를 채운다(줄 수는 화면이 재서 맞춤) */
  .sm-easy[data-size=wide] .sm-widget-side { display: flex; flex-direction: column; }
  .sm-easy[data-size=wide] .sm-widget-side > .sm-rank { flex: 1 1 auto; }
  .sm-rank-trend { flex-shrink: 0; font-weight: 700; font-size: 0.8em; }
  .sm-rank-trend.is-up, .sm-rank-trend.is-new { color: #b42318; }
  .sm-rank-trend.is-down { color: #1d4ed8; }
  .sm-rank-line .sm-text-link { flex-shrink: 0; }
  .sm-rank-pill { flex-shrink: 0; padding: 4px 10px; border-radius: 24px; background: var(--sm-page); font-weight: 700; }
  .sm-weather-main { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
  .sm-weather-state { display: grid; text-align: center; }
  .sm-weather-icon { font-size: calc(48px * var(--sm-scale)); line-height: 1.3; }
  .sm-weather-temp { font-size: 2em; }
  .sm-weather-range, .sm-dust { font-size: max(calc(20px * var(--sm-scale)), .8em); }
  .sm-weather .sm-dust { margin: 16px 0 0; border-top: 1px solid var(--sm-border); padding-top: 12px; }
  .sm-dust-good { color: #1D5FD0; }
  .sm-dust-normal { color: #18733A; }
  .sm-dust-bad { color: #A34800; }
  .sm-dust-very-bad { color: #D0312D; }
  .sm-stock-list li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 8px; padding: 12px 0; }
  .sm-stock-list li > span { text-align: right; font-variant-numeric: tabular-nums; }
  .sm-stock-change { border-radius: 24px; padding: 4px 8px; font-size: max(calc(20px * var(--sm-scale)), .8em); white-space: nowrap; background: var(--sm-page); }
  /* 시안의 #D0312D는 이 배경에서 4.29:1이므로 같은 계열로 조금 어둡게 한다. */
  .sm-stock-change.up { color: #C52E2A; background: #FDE8E6; }
  .sm-stock-change.down { color: #1D5FD0; background: #E7F0FF; }
  .sm-others { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .sm-others > button { border: 0; padding: 8px; }
  .sm-others p { margin: 0; color: var(--sm-muted); font-size: max(calc(20px * var(--sm-scale)), .8em); }
  .sm-others-labels { flex: 1; }
  .sm-others-hidden { color: var(--sm-muted); }
  .sm-empty button { display: inline-flex; align-items: center; gap: 8px; }
  .sm-others > .sm-category-grid { flex-basis: 100%; }
  .sm-command-status, .sm-confirm { margin: 16px; padding: 16px; background: var(--sm-card); color: var(--sm-ink); border: 2px solid var(--sm-ink); }
  /* 안내줄이 본문을 밀면 누르려던 버튼 자리가 바뀌므로 화면 아래에 겹쳐 띄운다 (높이 0인 층이라 자리를 차지하지 않는다). */
  .sm-status-layer { position: sticky; bottom: 0; z-index: 3; height: 0; pointer-events: none; }
  .sm-easy .sm-command-status { position: absolute; left: 50%; bottom: 24px; width: max-content; max-width: calc(100% - 32px); margin: 0; border-radius: 12px; transform: translateX(-50%); }
  .sm-confirm { position: sticky; top: 0; z-index: 3; }
  .sm-confirm div { display: flex; flex-wrap: wrap; gap: 12px; }
  .sm-menu { position: absolute; inset: 0; z-index: 4; pointer-events: none; }
  .sm-menu button { min-width: 48px; min-height: 48px; border: 0; border-radius: 14px; background: #F2F2F4; color: #1F2328; font: 700 20px/1.5 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif; cursor: pointer; padding: 12px 8px; }
  .sm-easy[data-size=mid] .sm-shortcuts { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .sm-easy[data-size=narrow] .sm-shortcuts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sm-easy[data-size=narrow] .sm-category-grid, .sm-easy[data-size=narrow] .sm-info-grid,
  .sm-easy[data-size=narrow] .sm-action-grid:not(.sm-shortcuts) { grid-template-columns: minmax(0, 1fr); }
  .sm-easy[data-size=narrow] .sm-content { width: calc(100% - 24px); margin: 20px 12px; }
  .sm-easy[data-size=narrow] .sm-topbar { padding: 16px; }
  .sm-easy[data-size=narrow] .sm-toolbar { gap: 8px; }
  .sm-easy[data-size=narrow] .sm-article-card { flex-direction: column; align-items: stretch; }
  .sm-easy[data-size=narrow] .sm-shortcuts .sm-action { flex-wrap: wrap; }
  .sm-easy[data-size=narrow] .sm-page-search-label { display: none; }
  .sm-easy[data-size=narrow] .sm-page-search-icon { display: inline; }
  .sm-easy[data-size=narrow] .sm-page-search .sm-action { padding: 8px; }
  .sm-easy[data-size=narrow] .sm-widget { padding: 12px; }
  .sm-easy[data-size=narrow] .sm-widget-list button { gap: 8px; flex-wrap: wrap; }
  .sm-easy[data-size=narrow] .sm-widget-photo { width: 96px; height: 72px; flex-basis: 96px; }
  .sm-easy[data-size=narrow] .sm-widget-story { flex-basis: 60%; }
  .sm-easy[data-size=narrow] .sm-rank-line { flex-wrap: wrap; }
  .sm-easy[data-size=narrow] .sm-stock-list li { grid-template-columns: minmax(0, 1fr) auto; }
  .sm-easy[data-size=narrow] .sm-stock-list li strong { grid-column: 1 / -1; }
  @container (max-width: 650px) {
    .sm-page-search-label { display: none; }
    .sm-page-search-icon { display: inline; }
    .sm-easy .sm-page-search .sm-action { padding: 8px; }
  }
  .sm-overlay:has(.sm-high-contrast) { background: #000; color: #fff; }
  .sm-high-contrast .sm-topbar, .sm-high-contrast .sm-read,
  .sm-high-contrast .sm-detail-footer > button + button,
  .sm-high-contrast .sm-tabs button[aria-pressed=true] { background: #000; color: #ffff00; border-color: #ffff00; }
  .sm-high-contrast .sm-site-name, .sm-high-contrast .sm-dust span, .sm-high-contrast .sm-rank-trend { color: #fff; }
  .sm-high-contrast .sm-stock-change { background: #000; color: #fff; border: 1px solid #fff; }
  .sm-high-contrast .sm-widget-photo { background: #000; border: 1px solid #fff; }
  .sm-high-contrast .sm-category { border-color: #fff; }
  .sm-high-contrast a { color: #ffff00; }
  .sm-easy.sm-high-contrast button:hover:not(:disabled), .sm-easy.sm-high-contrast button:disabled { background: #000; color: #fff; border-color: #fff; }
  .sm-high-contrast :focus-visible, .sm-high-contrast button:focus-visible { outline: 3px solid #ffff00; outline-offset: 3px; box-shadow: 0 0 0 6px #000; }
  /* T-26 포털 첫 화면: 흰 카드, 둥근 모서리, 노랑은 번호 배지에만 */
  .sm-easy:not(.sm-high-contrast):has(.sm-portal) { --sm-page: #F5F5F7; }
  .sm-portal { display: grid; gap: 24px; }
  .sm-portal .sm-widget { border: 0; border-radius: 24px; padding: 24px 28px; box-shadow: 0 1px 2px #1F23280F, 0 8px 24px #1F23280A; }
  .sm-portal h2 { font-size: 1.2em; margin: 0 0 16px; }
  .sm-portal .sm-page-search { border: 0; border-radius: 24px; padding: 10px 10px 10px 20px; box-shadow: 0 1px 2px #1F23280F, 0 8px 24px #1F23280A; }
  .sm-easy .sm-portal .sm-page-search .sm-action { background: #1F2328; color: #fff; border-color: #1F2328; border-radius: 16px; }
  .sm-services h2 { font-size: 1.2em; color: var(--sm-ink); margin: 0 0 12px; }
  .sm-service-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
  .sm-easy .sm-service {
    display: grid; grid-template-columns: minmax(max-content, 1fr) minmax(0, auto) minmax(max-content, 1fr); align-items: center; gap: 10px;
    min-height: 104px; padding: 16px 18px; container-type: inline-size; position: relative; border: 0; border-radius: 24px; background: var(--sm-card); box-shadow: 0 1px 2px #1F23280F, 0 8px 24px #1F23280A;
  }
  .sm-easy .sm-service:hover:not(:disabled) { background: var(--sm-card); box-shadow: 0 0 0 2px #1F2328; }
  .sm-service > .sm-action-no { justify-self: start; }
  .sm-service-main { grid-column: 2; display: flex; align-items: center; justify-content: center; gap: 14px; min-width: 0; }
  /* 메뉴의 .sm-icon(22px)이 같은 Shadow DOM에 섞여 들어오므로 쉬운 화면 아이콘 크기를 분명히 정한다. */
  .sm-easy .sm-icon { width: 36px; height: 36px; flex: 0 0 36px; line-height: 0; }
  .sm-easy .sm-service .sm-icon { zoom: 1.45; }
  .sm-service-name { font-size: 1.7em; line-height: 1.25; font-weight: 800; text-align: left; word-break: keep-all; overflow-wrap: break-word; }
  .sm-service-pick { flex: none; padding: 2px 12px; border-radius: 999px; background: var(--sm-primary, #1F2328); color: var(--sm-primary-text, #fff); white-space: nowrap; }
  /* 좁은 카드에서는 이름이 쪼개지지 않게 ★만 모서리에 남긴다. */
  @container (max-width: 18em) {
    .sm-service-pick { position: absolute; top: 6px; right: 8px; padding: 0 8px; }
    .sm-service-pick-text { display: none; }
  }
  @container (max-width: 17em) {
    .sm-service-main { gap: 8px; }
    .sm-service-name { font-size: 1.3em; }
    .sm-easy .sm-service .sm-icon { zoom: 1.1; }
  }
  .sm-easy .sm-service-reason { margin: 12px 0 0; font-size: max(calc(20px * var(--sm-scale)), .8em); color: var(--sm-muted); }
  .sm-easy .sm-service-recommended { box-shadow: 0 0 0 2px #1F2328; }
  .sm-easy[data-size=mid] .sm-service-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sm-easy[data-size=narrow] .sm-service-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .sm-easy[data-size=narrow] .sm-service { min-height: 104px; padding: 14px; }
  .sm-account-note { margin: 0; }
  .sm-portal .sm-others { padding: 4px 0; }
  .sm-easy .sm-portal .sm-others > button { min-height: 64px; padding: 12px 24px; border-radius: 20px; background: #1F2328; color: #fff; }
  .sm-easy .sm-portal .sm-others > button:hover:not(:disabled) { background: #383F48; }
  .sm-high-contrast .sm-portal .sm-widget, .sm-easy.sm-high-contrast .sm-service, .sm-high-contrast .sm-portal .sm-page-search { border: 3px solid #fff; box-shadow: none; }
  .sm-easy.sm-high-contrast .sm-service-recommended { border-color: #fff; }
  .sm-easy.sm-high-contrast .sm-portal .sm-others > button, .sm-easy.sm-high-contrast .sm-portal .sm-page-search .sm-action { background: #000; color: #fff; border: 3px solid #fff; }
  /* T-28: 늘어나는 내용은 열 안에서 줄이고 버튼의 눌림은 그림자로 표현한다. */
  .sm-easy, .sm-content, .sm-portal, .sm-toolbar, .sm-services, .sm-tabs { min-width: 0; max-width: 100%; }
  .sm-widget-columns > *, .sm-service-grid > *, .sm-category-grid > * { min-width: 0; }
  .sm-widget-main { align-content: stretch; }
  .sm-widget-side { align-content: stretch; }
  .sm-widget-main > .sm-widget { height: 100%; }
  .sm-widget-heading { align-items: flex-start; flex-direction: column; }
  .sm-easy .sm-widget-list button { min-height: 120px; height: 100%; padding: 16px 12px; }
  .sm-widget-list { display: grid; grid-auto-rows: 1fr; gap: 16px; }
  .sm-widget-list li + li { border-top: 0; }
  .sm-widget-story strong { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .sm-type { margin-right: 8px; font-weight: 700; color: var(--sm-link); }
  .sm-high-contrast .sm-type { color: inherit; }
  .sm-type-extra { margin-left: 8px; white-space: nowrap; font-weight: 400; }
  .sm-widget-source { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sm-stock-list li strong { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sm-stock-list li > span { min-width: 0; overflow-wrap: anywhere; }
  .sm-service-grid { grid-auto-rows: 1fr; align-items: stretch; }
  .sm-service-name { min-width: 0; }
  .sm-others-labels { min-width: 0; flex-basis: 240px; }
  .sm-others > .sm-category-grid { width: 100%; min-width: 0; padding: 8px; }
  .sm-easy button:has(.sm-action-no), .sm-easy .sm-service, .sm-easy .sm-category {
    box-shadow: 0 4px 0 #D9D9DE, 0 8px 20px rgba(0,0,0,.08);
    transition: transform .12s ease, box-shadow .12s ease;
  }
  .sm-easy button:has(.sm-action-no):is(:hover, :focus-visible):not(:disabled),
  .sm-easy .sm-service:is(:hover, :focus-visible):not(:disabled), .sm-easy .sm-category:is(:hover, :focus-visible):not(:disabled) {
    transform: translateY(-2px); box-shadow: 0 6px 0 #D9D9DE, 0 12px 24px rgba(0,0,0,.12);
  }
  .sm-easy button:has(.sm-action-no):active:not(:disabled), .sm-easy .sm-service:active:not(:disabled), .sm-easy .sm-category:active:not(:disabled) {
    transform: translateY(3px); box-shadow: 0 1px 0 #D9D9DE, 0 3px 8px rgba(0,0,0,.08);
  }
  .sm-easy[data-size=mid] .sm-widget-columns, .sm-easy[data-size=narrow] .sm-widget-columns { grid-template-columns: minmax(0, 1fr); }
  .sm-easy[data-size=narrow] .sm-widget-list button { flex-wrap: nowrap; }
  .sm-easy[data-size=narrow] .sm-widget-story { flex-basis: 0; }
  .sm-easy[data-size=narrow] .sm-widget-photo { display: none; }
  @container (max-width: 480px) {
    .sm-easy[data-size=narrow] .sm-service-grid { grid-template-columns: minmax(0, 1fr); }
  }
  .sm-easy.sm-high-contrast button, .sm-easy.sm-high-contrast button:is(:hover, :focus-visible, :active):not(:disabled) {
    border: 3px solid #fff; box-shadow: none; transform: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .sm-easy button, .sm-easy button:is(:hover, :focus-visible, :active):not(:disabled) { transition: none; transform: none; }
  }
`
