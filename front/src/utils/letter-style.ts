/**
 * Scoped CSS for the insurance letter editor and the paper letter.
 *
 * App chrome (badges, editor table, calendar, total box) uses the theme tokens
 * so it follows dark/light mode. The paper letter itself is deliberately fixed
 * white/ink: it is a print document, not a theme surface, and the Word export
 * uses the same colours.
 */
export const LETTER_CSS = `
.insurance-page { display: grid; gap: 16px; }
.insurance-head, .insurance-actions, .insurance-heading, .insurance-preview-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.insurance-head { justify-content: space-between; gap: 12px; }
.insurance-head h1 { margin: 1px 0 3px; font-size: 1.15rem; font-weight: 700; color: var(--fg); }
.insurance-title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; min-width: 0; }
.insurance-back { padding-inline: 0 6px; min-height: 30px; }
.insurance-draft-state, .insurance-preview-state {
  display: inline-flex; align-items: center; width: fit-content; gap: 6px; padding: 3px 8px;
  border-radius: 7px; border: 1px solid var(--line); color: var(--fg-muted); background: var(--surface-sunken);
  font-size: 0.75rem; font-weight: 700;
}
.insurance-draft-state::before, .insurance-preview-state::before { content: ""; inline-size: 6px; block-size: 6px; border-radius: 50%; background: currentColor; flex: none; }
.insurance-draft-state[data-tone="amber"], .insurance-preview-state[data-tone="amber"] { color: var(--warning-fg); background: var(--warning-soft); border-color: var(--warning-border); }
.insurance-draft-state[data-tone="green"], .insurance-preview-state[data-tone="green"] { color: var(--success-fg); background: var(--success-soft); border-color: var(--success-border); }
.insurance-panel { border: 1px solid var(--line); border-radius: 1rem; background: color-mix(in oklab, var(--surface) 75%, transparent); box-shadow: 0 20px 25px -5px rgb(0 0 0 / 0.1); }
.insurance-panel-head { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 14px 16px 12px; }
.insurance-panel-notice { margin: 0 16px 12px; }
.insurance-panel-head h2 { font-size: 0.9rem; font-weight: 700; color: var(--fg); margin: 0; }
.insurance-panel-head p { margin: 3px 0 0; font-size: 0.79rem; color: var(--fg-faint); }
.insurance-panel-body { padding: 14px 16px 16px; }
.insurance-summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.insurance-summary > div { background: var(--surface-sunken); border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; min-width: 0; }
.insurance-summary dt { color: var(--fg-faint); font-size: 0.75rem; }
.insurance-summary dd { margin: 2px 0 0; color: var(--fg); font-size: 0.86rem; font-weight: 700; overflow-wrap: anywhere; }
.insurance-summary dd small { display: block; font-size: 0.75rem; color: var(--warning-fg); }
.insurance-columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 15px; align-items: start; }
.insurance-fields { display: grid; gap: 15px; }
.insurance-field-group { display: grid; gap: 8px; }
.insurance-field-group + .insurance-field-group { padding-top: 13px; border-top: 1px solid var(--line); }
.insurance-field-group h3 { color: var(--brand-fg); font-size: 0.85rem; font-weight: 700; margin: 0; }
.insurance-field-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px 11px; }
.insurance-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.insurance-field.wide { grid-column: 1 / -1; }
.insurance-field label { color: var(--fg-muted); font-size: 0.8rem; font-weight: 700; }
.insurance-field label small { color: var(--fg-faint); font-weight: 400; }
.insurance-required { color: var(--danger-fg); }
.insurance-input {
  width: 100%; border: 1px solid var(--line); border-radius: 0.75rem; background: var(--surface-sunken);
  color: var(--fg); padding: 8px 10px; font-size: 0.82rem; line-height: 1.5; min-height: 38px;
  transition: border-color 0.2s; font-family: inherit;
}
.insurance-input:hover { border-color: var(--line-strong); }
.insurance-input:focus { border-color: var(--line-focus); outline: none; }
.insurance-input[aria-invalid="true"], .insurance-input[data-invalid="true"] { border-color: var(--danger-border); }
.insurance-input[dir="ltr"] { text-align: left; }
textarea.insurance-input { min-height: 55px; resize: vertical; }
.insurance-field small { color: var(--fg-faint); font-size: 0.72rem; line-height: 1.5; }
.insurance-field .insurance-field-error { color: var(--danger-fg); }
.insurance-reset-text { align-self: flex-start; min-height: 29px; padding-inline: 6px; margin-top: 1px; }
.insurance-preview { position: sticky; top: 16px; }
.insurance-preview .insurance-panel-head { align-items: center; }
.insurance-preview-well {
  max-height: clamp(420px, 76vh, 850px); overflow: auto; scrollbar-width: thin;
  padding: clamp(9px, 1.4vw, 16px); border-radius: 0 0 1rem 1rem; background: var(--surface-sunken);
  overscroll-behavior: contain;
}
.insurance-preview-well:focus-visible { outline-offset: -3px; }
.insurance-paper-frame { container-type: inline-size; }
.insurance-date-field { position: relative; }
.insurance-date-trigger { width: 100%; justify-content: space-between; display: flex; align-items: center; gap: 8px; }
.insurance-date-popup {
  position: absolute; z-index: 30; inset-inline-start: 0; top: calc(100% + 5px);
  width: min(285px, calc(100vw - 42px)); padding: 8px; border: 1px solid var(--line); border-radius: 9px;
  background: var(--surface); color: var(--fg); box-shadow: 0 10px 24px rgb(0 0 0 / 0.35);
}
.insurance-date-nav { display: grid; grid-template-columns: auto minmax(0, 1.3fr) minmax(0, 1fr) auto; gap: 4px; }
.insurance-date-nav select { min-width: 0; padding: 3px 4px; min-height: 30px; }
.insurance-date-nav button, .insurance-date-popup .insurance-date-today { min-height: 30px; padding: 2px 6px; }
.insurance-date-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; margin: 6px 0; text-align: center; }
.insurance-date-weekday { font-size: 0.58rem; color: var(--fg-faint); line-height: 1.75; }
.insurance-date-grid button {
  min-height: 29px; padding: 0; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 6px; border: 1px solid var(--line); background: var(--surface-sunken); color: var(--fg);
  font-size: 0.78rem; cursor: pointer;
}
.insurance-date-grid button.is-selected { background: var(--brand); border-color: var(--brand); color: var(--on-brand); font-weight: 700; }
.insurance-date-grid button[aria-current="date"] { box-shadow: inset 0 0 0 1px var(--info); }
.insurance-date-grid button:hover { background: var(--surface-hover); }
.insurance-date-grid button.is-selected:hover { background: var(--brand-hover); }
.insurance-date-popup .insurance-date-today { width: 100%; border: 1px solid var(--line); border-radius: 8px; background: var(--surface-sunken); color: var(--fg); cursor: pointer; }
.insurance-letter {
  direction: rtl; color: #16232b; background: #fff;
  font-family: "Nejat Letter B Nazanin", "B Nazanin", "Panel Arabic", sans-serif;
  font-size: 14pt; line-height: 1.45; overflow-wrap: anywhere;
}
.insurance-preview .insurance-letter {
  min-height: 141.4286cqi; border: 1px solid #d5dee5; box-shadow: 0 2px 6px #19344a15;
  font-size: clamp(9px, 2.352cqi, 14pt);
}
.insurance-letter { display: flex; flex-direction: column; }
.insurance-letterhead { position: relative; flex: none; }
.insurance-letterhead img, .insurance-letterfoot img { display: block; width: 100%; height: auto; }
.insurance-letterfoot { margin-top: auto; flex: none; }
.insurance-letter-meta {
  position: absolute; top: 7%; left: 10.1%; width: 14.5%; color: #161616;
  font-size: 9px; font-size: clamp(6px, 1.52cqi, 11px); line-height: 1.55; font-weight: 700;
}
.insurance-letter-meta p { margin: 0; display: flex; align-items: baseline; gap: 0.25em; }
.insurance-letter-meta p > span { flex: none; white-space: nowrap; }
.insurance-letter-meta bdi { min-width: 0; overflow-wrap: anywhere; }
.insurance-letter-token { white-space: nowrap; }
.insurance-letter-body { padding: 2.6% 4.8% 2%; }
.insurance-letter .insurance-addressee { font-weight: 700; margin: 0 0 0.35em; }
.insurance-letter .insurance-paragraph { margin: 0 0 0.42em; orphans: 2; widows: 2; text-align: justify; }
.insurance-letter .insurance-letter-table { width: 100%; table-layout: fixed; border-collapse: collapse; margin-top: 0.85em; font-size: 0.857142857em; line-height: 1.4; }
.insurance-letter-table th, .insurance-letter-table td {
  border: 1px solid #aeb8bf; padding: 0.32em 0.45em; text-align: center; vertical-align: top; overflow-wrap: anywhere;
}
.insurance-letter-table .insurance-letter-desc { text-align: start; }
.insurance-letter-table thead th { background: #f0f3f5; font-weight: 700; }
.insurance-letter-table thead th:first-child { white-space: nowrap; padding-inline: 2px; }
.insurance-letter-table .insurance-letter-total > * { font-weight: 700; background: #f5f7f8; }
.insurance-letter-table .insurance-draft-empty { padding: 0.65em; color: #586a76; }
.insurance-letter .insurance-signature {
  width: fit-content; min-width: 35%; max-width: 65%; margin: 0.95em 0 0; margin-inline: auto 0;
  text-align: center; font-weight: 700;
}
.insurance-letter bdi { unicode-bidi: isolate; }
.insurance-items { scroll-margin-block-start: 24px; }
.insurance-editor-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.insurance-editor-table th, .insurance-editor-table td { text-align: start; padding: 9px 8px; }
.insurance-editor-table th { background: var(--surface-sunken); color: var(--fg-muted); font-size: 0.78rem; }
.insurance-editor-table td { border-top: 1px solid var(--line); vertical-align: top; }
.insurance-editor-table th:first-child, .insurance-editor-table td:first-child { padding-inline-start: 12px; }
.insurance-editor-table td:first-child { font-weight: 700; }
.insurance-editor-table td:last-child, .insurance-editor-table th:last-child { text-align: center; }
.insurance-editor-table input { min-height: 38px; }
.insurance-editor-table .insurance-number-input { text-align: right; font-variant-numeric: tabular-nums; }
.insurance-row-id { display: grid; justify-items: start; align-content: start; gap: 2px; padding-block-start: 1px; }
.insurance-row-badge { display: inline-flex; border-radius: 999px; padding: 1px 7px; font-size: 0.67rem; font-weight: 600; white-space: nowrap; border: 1px solid var(--line); }
.insurance-row-badge[data-kind="report"] { color: var(--info-fg); background: var(--info-soft); border-color: var(--info-border); }
.insurance-row-badge[data-kind="manual"] { color: var(--fg-muted); background: var(--surface-sunken); }
.insurance-cell-label { display: none; }
.insurance-cell-error, .insurance-review-amount { display: block; font-size: 0.72rem; margin-block-start: 3px; line-height: 1.5; }
.insurance-cell-error { color: var(--danger-fg); }
.insurance-review-amount { color: var(--warning-fg); }
.insurance-row-delete { color: var(--fg-muted); border: 1px solid var(--line); border-radius: 8px; padding: 4px 8px; background: transparent; cursor: pointer; }
.insurance-row-delete:hover { color: var(--danger-fg); border-color: var(--danger-border); background: var(--danger-soft); }
.insurance-empty-rows { text-align: center; padding: 17px 9px; color: var(--fg-faint); border-top: 1px solid var(--line); margin: 0; }
.insurance-table-foot {
  display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;
  padding: 12px 15px; border-radius: 0 0 1rem 1rem; border-top: 1px solid var(--line); background: var(--surface-sunken);
}
.insurance-total {
  display: flex; align-items: baseline; gap: 4px 12px; flex-wrap: wrap;
  padding: 6px 12px; border-radius: 8px; background: var(--success-soft); border: 1px solid var(--success-border); color: var(--success-fg);
}
.insurance-total[data-tone="amber"] { background: var(--warning-soft); border-color: var(--warning-border); color: var(--warning-fg); }
.insurance-total strong { font-size: 1.22rem; overflow-wrap: anywhere; }
.insurance-total small { white-space: nowrap; }
.insurance-validation { margin-block-start: 1px; }
.insurance-print-meter {
  position: fixed; top: 0; left: -10000px; width: 210mm; height: 296.9mm;
  visibility: hidden; pointer-events: none; z-index: -1;
}
.insurance-letter.insurance-print-sheet { width: 210mm; margin-inline: auto; font-size: 14pt; line-height: 1.45; }
.insurance-print-sheet .insurance-letter-meta { font-size: 9pt; }
.insurance-notice { border-radius: 0.75rem; border: 1px solid var(--line); padding: 10px 12px; font-size: 0.8rem; line-height: 1.7; }
.insurance-notice[data-tone="amber"] { color: var(--warning-fg); background: var(--warning-soft); border-color: var(--warning-border); }
.insurance-notice[data-tone="rose"] { color: var(--danger-fg); background: var(--danger-soft); border-color: var(--danger-border); }
.insurance-notice[data-tone="emerald"] { color: var(--success-fg); background: var(--success-soft); border-color: var(--success-border); }
.insurance-muted { color: var(--fg-faint); font-size: 0.78rem; }
.insurance-actions button, .insurance-actions a { min-height: 39px; }
.insurance-source-table { width: 100%; border-collapse: collapse; }
.insurance-source-table th, .insurance-source-table td { padding: 6px 8px; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; text-align: start; }
.insurance-source-table th { color: var(--fg-muted); background: var(--surface-sunken); font-size: 0.78rem; }
.insurance-source-table tbody tr:last-child td { border-bottom: 0; }
.insurance-case-link { display: inline-flex; align-items: center; gap: 6px; border-radius: 0.75rem; border: 1px solid var(--brand-border); background: var(--brand-soft); color: var(--brand-fg); padding: 8px 12px; font-size: 0.75rem; font-weight: 600; transition: background 0.2s; }
.insurance-case-link:hover { background: var(--surface-hover); }
@media (max-width: 1050px) {
  .insurance-columns { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  .insurance-editor-table td, .insurance-editor-table th { padding-inline: 5px; }
  .insurance-editor-table td:first-child, .insurance-editor-table th:first-child { padding-inline-start: 8px; }
}
@media (max-width: 860px) {
  .insurance-columns { grid-template-columns: minmax(0, 1fr); }
  .insurance-preview { position: static; }
  .insurance-preview-well { max-height: 72vh; }
  .insurance-paper-frame { max-width: 620px; margin-inline: auto; }
}
@media (max-width: 620px) {
  .insurance-page { gap: 11px; }
  .insurance-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px; }
  .insurance-summary > div { padding: 5px 7px; }
  .insurance-field-grid { grid-template-columns: minmax(0, 1fr); }
  .insurance-editor-table thead { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }
  .insurance-editor-table, .insurance-editor-table tbody { display: block; }
  .insurance-editor-table tbody { display: grid; gap: 8px; padding: 8px; }
  .insurance-editor-table tr {
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas: "number action" "description description" "unit quantity" "amount amount";
    gap: 6px 9px; padding: 8px; background: var(--surface-sunken); border: 1px solid var(--line); border-radius: 9px;
  }
  .insurance-editor-table td, .insurance-editor-table td:first-child { display: block; min-width: 0; padding: 0; border: 0; }
  .insurance-editor-table td:last-child { text-align: end; }
  .insurance-row-number { grid-area: number; align-self: center; }
  .insurance-row-operation { grid-area: action; }
  .insurance-row-description { grid-area: description; }
  .insurance-row-unit { grid-area: unit; }
  .insurance-row-quantity { grid-area: quantity; }
  .insurance-row-amount { grid-area: amount; }
  .insurance-row-id { display: flex; gap: 6px; align-items: center; }
  .insurance-cell-label { display: block; margin-bottom: 3px; color: var(--fg-muted); font-size: 0.75rem; font-weight: 700; }
  .insurance-table-foot { padding: 9px; }
}
`;

export const LETTER_PRINT_CSS = `
@page { size: A4; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
.insurance-print-sheet { width: 210mm; min-height: 296.9mm; margin: 0 auto; }
.insurance-print-sheet + .insurance-print-sheet { break-before: page; page-break-before: always; }
@media print {
  .insurance-letter { color: #111; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .insurance-print-sheet { min-height: 296.9mm; }
  .insurance-print-sheet + .insurance-print-sheet { break-before: page; page-break-before: always; }
  .insurance-letter-meta { break-inside: avoid; }
  .insurance-letter-table { break-inside: auto; }
  .insurance-letter-table thead { display: table-header-group; break-after: avoid; }
  .insurance-letter-table tr { break-inside: avoid; }
  .insurance-letter-table th, .insurance-letter-table td { border-color: #808080; }
  .insurance-signature { break-inside: avoid; }
}
`;
