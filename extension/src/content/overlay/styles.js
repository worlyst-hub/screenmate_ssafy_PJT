// 검정 위 흰색 21:1, 검정 위 노랑 약 19.6:1.
export const highContrastTheme = Object.freeze({
  '--sm-page': '#000000', '--sm-card': '#000000', '--sm-ink': '#ffffff',
  '--sm-accent': '#ffff00', '--sm-link': '#ffff00', '--sm-accent-text': '#000000',
  '--sm-accent-soft': '#000000',
})

export const styles = `
  .sm-recommend-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 12px; }
  .sm-easy[data-size=narrow] .sm-recommend-grid { grid-template-columns: minmax(0, 1fr); }
  .sm-easy .sm-recommend-action {
    display: grid; align-content: start; gap: 8px; padding: 16px; min-width: 48px; min-height: 48px;
    color: var(--sm-ink); background: var(--sm-card); border: 2px solid var(--sm-ink);
    border-radius: 12px; text-align: left; font: inherit; white-space: normal; overflow-wrap: anywhere;
  }
  .sm-recommend-title { display: flex; align-items: center; gap: 8px; font-size: 1.1em; }
  .sm-recommend-reason { font-size: 1em; }
  .sm-high-contrast .sm-recommend-action { color: #fff; background: #000; border-color: #ffff00; }
  .sm-command-status, .sm-confirm {
    margin: 16px; padding: 16px; background: #fff; color: #171717;
    border: 2px solid #17337a; font-size: calc(20px * var(--sm-scale, 1));
  }
  .sm-confirm { position: sticky; top: 0; z-index: 3; }
  .sm-confirm div { display: flex; flex-wrap: wrap; gap: 12px; }
  .sm-confirm button {
    min-width: 48px; min-height: 48px; padding: 12px 20px;
    background: #17337a; color: #fff; border: 2px solid #17337a; font: inherit;
  }
  .sm-confirm button:focus-visible { outline: 3px solid #171717; outline-offset: 3px; }
  :host {
    all: initial !important;
    position: fixed !important;
    inset: 0 !important;
    z-index: 2147483647 !important;
    display: block !important;
    pointer-events: none !important;
    font: 20px/1.5 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif !important;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  .sm-layout {
    position: fixed;
    inset: 0;
    pointer-events: none;
    font: 20px/1.5 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif;
  }

  .sm-overlay {
    position: absolute;
    inset: 0 48px 0 0;
    overflow: auto;
    background: #f7f7f8;
    color: #171717;
    pointer-events: auto;
    overscroll-behavior: contain;
  }

  .sm-overlay[hidden] {
    display: none;
    pointer-events: none;
  }

  .sm-easy {
    font-size: calc(20px * var(--sm-scale));
    line-height: 1.5;
    overflow-wrap: anywhere;
    container-type: inline-size;
  }

  .sm-easy h1, .sm-easy h2, .sm-easy h3, .sm-easy p {
    margin: 0 0 16px;
  }

  .sm-easy h1 {
    font-size: calc(28px * var(--sm-scale));
    line-height: 1.4;
  }

  .sm-easy h2 {
    font-size: calc(28px * var(--sm-scale));
    line-height: 1.4;
  }

  .sm-easy h3 {
    font-size: calc(24px * var(--sm-scale));
  }

  .sm-easy button {
    min-width: 48px;
    min-height: 52px;
    max-width: 100%;
    padding: 10px 16px;
    border: 2px solid #767676;
    border-radius: 10px;
    background: #fff;
    color: #171717;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
    overflow-wrap: anywhere;
  }

  .sm-easy button:hover:not(:disabled) {
    background: var(--sm-accent-soft);
  }

  .sm-easy button:disabled {
    background: #e6e6e6;
    color: #484848;
    cursor: default;
  }

  .sm-overlay :focus-visible, .sm-menu button:focus-visible {
    outline: 3px solid #171717;
    outline-offset: 3px;
    box-shadow: 0 0 0 6px #fff;
  }

  .sm-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 20px;
    min-height: 96px;
    padding: 20px 40px;
    background: var(--sm-accent);
    color: #fff;
  }

  .sm-brand {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 16px;
    min-width: 0;
  }

  .sm-brand h1 {
    margin: 0;
  }

  .sm-site-name {
    font-size: calc(20px * var(--sm-scale));
    color: #fff;
  }

  .sm-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }

  .sm-toolbar button {
    border-color: #fff;
    background: transparent;
    color: #fff;
    font-size: calc(20px * var(--sm-scale));
  }

  .sm-toolbar button:hover:not(:disabled), .sm-easy .sm-read:hover:not(:disabled) {
    background: var(--sm-accent);
    box-shadow: inset 0 0 0 2px #fff;
  }

  .sm-toolbar button:disabled {
    background: transparent;
    color: #fff;
    cursor: default;
  }

  .sm-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .sm-content {
    width: calc(100% - 80px);
    max-width: 1160px;
    margin: 40px 0 40px 40px;
  }

  .sm-content > * + * {
    margin-top: 32px;
  }

  .sm-content > .sm-fold-section + .sm-fold-section {
    margin-top: 16px;
  }

  .sm-section > h2 {
    margin: 0 0 16px;
    color: #171717;
  }

  .sm-dialog-card, .sm-summary-card, .sm-input-card {
    padding: 32px;
    border-radius: 12px;
  }

  .sm-dialog-card {
    border: 4px solid var(--sm-accent);
    background: #fff;
    font-size: calc(24px * var(--sm-scale));
  }

  .sm-dialog-card > h2 {
    color: var(--sm-accent);
    font-size: calc(30px * var(--sm-scale));
  }

  .sm-dialog-card .sm-action-grid {
    margin-top: 16px;
  }

  .sm-easy .sm-dialog-card .sm-action {
    width: auto;
    padding-right: 32px;
  }

  .sm-summary-card {
    background: var(--sm-accent-soft);
    border: 2px solid color-mix(in srgb, var(--sm-accent) 65%, white);
  }

  .sm-summary-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 16px;
    margin-bottom: 12px;
  }

  .sm-summary-heading h2 {
    margin: 0;
    color: color-mix(in srgb, var(--sm-accent) 85%, black);
    font-size: calc(22px * var(--sm-scale));
  }

  .sm-summary-card p {
    margin: 0;
    font-size: calc(24px * var(--sm-scale));
  }

  .sm-easy .sm-read {
    background: var(--sm-accent);
    border-color: var(--sm-accent);
    color: #fff;
    font-size: calc(20px * var(--sm-scale));
  }

  .sm-search {
    display: flex;
    align-items: stretch;
    gap: 20px;
  }

  .sm-search input {
    flex: 1;
    min-width: 0;
    min-height: 84px;
    padding: 16px 24px;
    border: 2px solid var(--sm-accent);
    border-radius: 10px;
    background: #fff;
    color: #171717;
    font: inherit;
    font-size: calc(24px * var(--sm-scale));
  }

  .sm-search input::placeholder {
    color: #666;
    opacity: 1;
  }

  .sm-easy .sm-search .sm-action {
    width: auto;
    min-height: 84px;
    flex-shrink: 0;
    padding: 12px 32px 12px 20px;
  }

  .sm-input-card {
    border: 2px solid #616161;
    margin-top: 16px;
  }

  .sm-action-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
  }

  .sm-easy .sm-action {
    display: flex;
    align-items: center;
    gap: 16px;
    width: 356px;
    min-height: 92px;
    padding: 16px 20px;
    border-color: var(--sm-accent);
    text-align: left;
    font-size: calc(26px * var(--sm-scale));
    line-height: 1.4;
  }

  .sm-action-no {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: calc(56px * var(--sm-scale));
    height: calc(56px * var(--sm-scale));
    font-size: calc(26px * var(--sm-scale));
    font-weight: 700;
    border-radius: 50%;
    background: var(--sm-accent);
    color: #fff;
  }

  .sm-action-label {
    flex: 1;
    min-width: 0;
  }

  .sm-easy .sm-more {
    margin-top: 20px;
  }

  .sm-article-list {
    display: grid;
    gap: 20px;
  }

  .sm-article-card {
    position: relative;
  }

  .sm-easy .sm-article-open {
    width: 100%;
    min-height: calc(92px * var(--sm-scale));
    padding-right: calc(190px * var(--sm-scale));
  }

  .sm-article-read {
    position: absolute;
    right: 20px;
    top: 50%;
    transform: translateY(-50%);
  }

  .sm-fold-heading {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 16px;
  }

  .sm-fold-heading h2 {
    margin: 0;
    font-size: calc(20px * var(--sm-scale));
  }

  .sm-fold-heading + * {
    margin-top: 16px;
  }

  .sm-block + .sm-block {
    margin-top: 24px;
  }

  .sm-block ul {
    padding-left: 1.5em;
  }

  .sm-block li + li {
    margin-top: 8px;
  }

  .sm-table-scroll {
    max-width: 100%;
    overflow-x: auto;
  }

  .sm-easy table {
    width: 100%;
    border-collapse: collapse;
  }

  .sm-easy td {
    padding: 12px;
    border: 1px solid #616161;
    min-width: 6em;
  }

  .sm-easy caption {
    text-align: left;
    margin-bottom: 12px;
  }

  .sm-hidden-note {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 16px;
    padding: 20px 24px;
    border-radius: 10px;
    background: #ededed;
    font-size: calc(20px * var(--sm-scale));
    color: #444;
  }

  .sm-hidden-note p {
    margin: 0;
  }

  @container (max-width: 820px) {
    .sm-action-grid .sm-action, .sm-easy .sm-dialog-card .sm-action {
      width: 100%;
    }

    .sm-easy .sm-article-open {
      padding-right: 20px;
      padding-bottom: calc(80px * var(--sm-scale));
    }

    .sm-article-read {
      top: auto;
      bottom: 16px;
      transform: none;
    }
  }

  @container (max-width: 650px) {
    .sm-topbar, .sm-dialog-card, .sm-summary-card, .sm-input-card {
      padding: 16px;
    }

    .sm-content {
      width: calc(100% - 32px);
      margin: 40px 16px;
    }

    .sm-search {
      flex-wrap: wrap;
    }

    .sm-search input, .sm-easy .sm-search .sm-action {
      width: 100%;
      flex-basis: 100%;
    }
  }

  .sm-menu {
    position: absolute;
    top: 50%;
    right: 0;
    transform: translateY(-50%);
    pointer-events: auto;
  }

  .sm-menu button {
    min-width: 48px;
    min-height: 48px;
    border: 2px solid #171717;
    border-radius: 8px 0 0 8px;
    background: #fff;
    color: #171717;
    font: 700 20px/1.5 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif;
    cursor: pointer;
    writing-mode: vertical-rl;
    padding: 12px 8px;
  }

  .sm-easy { background: var(--sm-page); color: var(--sm-ink); min-height: 100%; }
  .sm-easy button { color: var(--sm-ink); border-color: var(--sm-ink); background: var(--sm-card); }
  .sm-topbar { background: var(--sm-ink); padding: 16px 30px; min-height: 80px; }
  .sm-toolbar button, .sm-toolbar button:disabled { color: white; background: transparent; border-color: white; }
  .sm-toolbar button:hover:not(:disabled) { background: var(--sm-ink); }
  .sm-content { max-width: 1160px; width: calc(100% - 80px); margin: 28px auto; padding-bottom: 28px; }
  .sm-section > h2, .sm-summary-heading h2, .sm-dialog-card > h2 { color: var(--sm-ink); }
  .sm-summary-card { background: var(--sm-card); border: 2px solid #dfe2e8; border-left: 8px solid var(--sm-accent); padding: 20px 24px; }
  .sm-dialog-card, .sm-input-card { background: var(--sm-card); }
  .sm-easy .sm-read { background: var(--sm-ink); color: white; border-color: var(--sm-ink); }
  .sm-easy .sm-action { width: 100%; min-width: 0; min-height: 88px; border-color: var(--sm-ink); gap: 12px; padding: 12px; }
  .sm-action-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
  .sm-easy .sm-action-no { background: var(--sm-accent); color: var(--sm-accent-text); border: 2px solid var(--sm-ink); width: 48px; height: 48px; font-size: 1.1em; }
  .sm-shortcuts { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .sm-icon, .sm-icon img, .sm-sprite-clip { display: inline-block; width: 36px; height: 36px; flex: 0 0 36px; object-fit: contain; }
  .sm-sprite-clip { overflow: hidden; }
  .sm-category-grid, .sm-info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  .sm-easy .sm-category { display: flex; align-items: center; gap: 18px; padding: 0 16px 0 0; text-align: left; min-width: 0; min-height: 116px; }
  .sm-category-band { display: flex; align-items: center; justify-content: center; align-self: stretch; padding: 16px; background: var(--sm-accent-soft); border-radius: 9px; }
  .sm-category-text { flex: 1; min-width: 0; padding: 16px 0; }
  .sm-category-heading { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
  .sm-category-heading strong { font-size: 1.2em; }
  .sm-category-heading > span { border-radius: 20px; padding: 0 12px; background: var(--sm-page); }
  .sm-preview { display: -webkit-box; margin-top: 8px; font-weight: 400; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .sm-info-card { padding: 24px; border: 2px solid #dfe2e8; border-radius: 12px; background: var(--sm-card); min-width: 0; }
  .sm-info-card h3 { display: flex; align-items: center; gap: 12px; }
  .sm-info-card p:last-child { margin: 0; }
  .sm-detail-heading, .sm-detail-footer { display: flex; flex-wrap: wrap; gap: 24px; align-items: center; }
  .sm-detail-heading h2 { margin: 0; font-size: calc(30px * var(--sm-scale)); }
  .sm-detail-footer > button { flex: 1; }
  .sm-detail-footer > button + button { background: var(--sm-ink); color: white; }
  .sm-tabs { display: flex; flex-wrap: wrap; gap: 10px; }
  .sm-tabs button { display: flex; align-items: center; gap: 10px; border-radius: 40px; }
  .sm-tabs button[aria-pressed=true] { background: var(--sm-ink); color: white; }
  .sm-detail-group + .sm-detail-group { padding-top: 24px; border-top: 1px solid var(--sm-ink); }
  .sm-easy .sm-more { width: 100%; }
  .sm-article-card { display: flex; align-items: center; background: var(--sm-card); border: 2px solid var(--sm-ink); border-radius: 12px; padding: 12px; gap: 12px; }
  .sm-easy .sm-article-open { flex: 1; min-width: 0; padding: 0; border: 0; }
  .sm-easy .sm-article-read { position: static; transform: none; flex: 0 1 auto; background: var(--sm-page); color: var(--sm-ink); border: 0; }
  .sm-search input { border-color: var(--sm-ink); background: var(--sm-card); color: var(--sm-ink); }
  .sm-easy .sm-search .sm-action { background: var(--sm-accent); color: var(--sm-accent-text); }
  .sm-table-scroll { overflow: visible; }
  .sm-easy table { table-layout: fixed; }
  .sm-easy td { min-width: 0; padding: 8px; }
  .sm-easy[data-size=mid] .sm-shortcuts { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .sm-easy[data-size=narrow] .sm-shortcuts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sm-easy[data-size=narrow] .sm-category-grid, .sm-easy[data-size=narrow] .sm-info-grid,
  .sm-easy[data-size=narrow] .sm-action-grid:not(.sm-shortcuts) { grid-template-columns: minmax(0, 1fr); }
  .sm-easy[data-size=narrow] .sm-content { width: calc(100% - 32px); margin: 24px 16px; }
  .sm-easy[data-size=narrow] .sm-topbar { padding: 16px; }
  .sm-easy[data-size=narrow] .sm-toolbar { gap: 8px; }
  .sm-easy[data-size=narrow] .sm-article-card { flex-direction: column; align-items: stretch; }
  .sm-easy[data-size=narrow] .sm-shortcuts .sm-action { flex-wrap: wrap; }
  .sm-overlay { right: 0; padding-right: 48px; }
  .sm-widget-head, .sm-widget-columns { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; margin-bottom: 24px; }
  .sm-easy[data-size=wide] .sm-widget-head, .sm-easy[data-size=wide] .sm-widget-columns { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); }
  .sm-widget-head { align-items: start; }
  .sm-widget-head > .sm-recommend { grid-column: 1 / -1; min-width: 0; }
  .sm-easy[data-size=wide] .sm-widget-head > .sm-interest { grid-column: 2; grid-row: 1; }
  .sm-widget-main, .sm-widget-side { display: grid; gap: 24px; align-content: start; min-width: 0; }
  .sm-widget, .sm-interest { min-width: 0; padding: 20px; border: 1px solid var(--sm-ink); border-radius: 16px; background: var(--sm-card); color: var(--sm-ink); }
  .sm-widget-list, .sm-stock-list { list-style: none; margin: 16px 0; padding: 0; }
  .sm-widget-list li + li, .sm-stock-list li + li { border-top: 1px solid var(--sm-ink); }
  .sm-easy .sm-widget-list button { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; padding: 16px 0; border: 0; background: var(--sm-card); color: var(--sm-ink); }
  .sm-widget-list img { width: 96px; height: 72px; object-fit: cover; flex: 0 0 auto; }
  .sm-widget-story { display: grid; gap: 8px; flex: 1; min-width: 0; white-space: normal; overflow-wrap: anywhere; }
  .sm-widget-source { font-size: 1em; }
  .sm-widget-pager { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; justify-content: space-between; }
  .sm-stock-list li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; padding: 12px 0; }
  .sm-stock-change { background: #fff; color: #171717; padding: 4px; }
  .sm-stock-change.up { color: #a12216; }
  .sm-stock-change.down { color: #164ca1; }
  .sm-easy[data-size=narrow] .sm-widget-list button { flex-wrap: wrap; }
  .sm-easy[data-size=narrow] .sm-widget-story { flex-basis: 100%; }
  .sm-easy .sm-widget button { min-width: 48px; min-height: 48px; font-size: 1em; white-space: normal; }
  .sm-easy .sm-widget .sm-action-no { font-size: 1em; }
  /* 오른쪽 열은 폭이 좁아 버튼을 한 줄에 하나씩 둔다 (글자가 세로로 쌓이지 않게) */
  .sm-easy .sm-widget-side .sm-action-grid { grid-template-columns: minmax(0, 1fr); }
  .sm-overlay:has(.sm-high-contrast) { background: #000; color: #fff; }
  .sm-high-contrast .sm-topbar,
  .sm-high-contrast .sm-toolbar button:hover:not(:disabled),
  .sm-high-contrast .sm-read, .sm-high-contrast .sm-read:hover:not(:disabled),
  .sm-high-contrast .sm-detail-footer > button + button,
  .sm-high-contrast .sm-tabs button[aria-pressed=true] {
    background: #000; color: #ffff00; border-color: #ffff00;
  }
  .sm-high-contrast .sm-command-status, .sm-high-contrast .sm-confirm,
  .sm-high-contrast .sm-hidden-note, .sm-high-contrast .sm-stock-change {
    background: #000; color: #fff; border-color: #fff;
  }
  .sm-high-contrast .sm-confirm button,
  .sm-high-contrast .sm-search .sm-action,
  .sm-high-contrast .sm-action-no {
    background: #ffff00; color: #000; border-color: #ffff00;
  }
  .sm-high-contrast .sm-search .sm-action .sm-action-no { border-color: #000; }
  .sm-high-contrast .sm-info-card, .sm-high-contrast .sm-summary-card,
  .sm-high-contrast .sm-input-card, .sm-high-contrast td { border-color: #fff; }
  .sm-high-contrast input::placeholder { color: #fff; }
  .sm-high-contrast a { color: #ffff00; }
  .sm-easy.sm-high-contrast button:hover:not(:disabled),
  .sm-easy.sm-high-contrast button:disabled { background: #000; color: #fff; border-color: #fff; }
  .sm-high-contrast :focus-visible,
  .sm-high-contrast button:focus-visible { outline: 3px solid #ffff00; outline-offset: 3px; }
`
