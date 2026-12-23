export const BASE_CSS = `.acv-page {
  width: 210mm;
  min-height: 297mm;
  box-sizing: border-box;
  background: #ffffff;
  color: var(--acv-text, #1f2328);
  font-family: var(--acv-font, 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, system-ui, sans-serif);
  font-size: var(--acv-font-size, 13.5px);
  line-height: var(--acv-line-height, 1.55);
  padding: var(--acv-margin-y, 12mm) var(--acv-margin-x, 14mm);
  position: relative;
  overflow-wrap: break-word;
  -webkit-font-smoothing: antialiased;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

.acv-page *,
.acv-page *::before,
.acv-page *::after {
  box-sizing: border-box;
}

.acv-page[data-justify="true"] p,
.acv-page[data-justify="true"] li {
  text-align: justify;
  text-align-last: left;
  overflow-wrap: break-word;
}

.acv-page p,
.acv-page li {
  overflow-wrap: break-word;
}

.acv-page h1,
.acv-page h2,
.acv-page h3 {
  margin: 0 0 6px;
  font-weight: 700;
  line-height: 1.25;
  break-after: avoid;
}

.acv-page h1 {
  font-size: 1.72em;
  letter-spacing: 0.02em;
  margin-bottom: 7px;
}

.acv-page h2 {
  font-size: 1.08em;
  margin: 0 0 6px;
  padding-bottom: 3px;
}

.acv-page h3 {
  font-size: 1.05em;
  margin: 7px 0 4px;
}

.acv-page p {
  margin: 0 0 5px;
}

.acv-page ul {
  list-style-type: disc;
  margin: 3px 0 6px;
  padding-left: 1.35em;
}

.acv-page ol {
  list-style-type: decimal;
  margin: 3px 0 6px;
  padding-left: 1.45em;
}

.acv-page li {
  margin: 2.5px 0;
  padding-left: 1px;
}

.acv-page li > p {
  margin: 0;
}

.acv-page strong {
  font-weight: 650;
}

.acv-page em {
  font-style: italic;
}

.acv-page a {
  color: var(--acv-theme, #1e3a5f);
  text-decoration: none;
  border-bottom: 1px solid color-mix(in srgb, var(--acv-theme, #1e3a5f) 35%, transparent);
}

.acv-page code,
.acv-page .acv-pill {
  font-family: inherit;
  font-size: 0.88em;
  padding: 1px 6px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--acv-theme, #c8433d) 10%, transparent);
  color: var(--acv-theme, #c8433d);
  font-weight: 500;
  white-space: nowrap;
}

.acv-page .acv-bg {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 5px;
}

.acv-section {
  margin-top: var(--acv-section-gap, 10px);
}

.acv-section:first-child {
  margin-top: 0;
}

.acv-section-body > :first-child {
  margin-top: 0;
}

.acv-section-body > :last-child {
  margin-bottom: 0;
}

.acv-cols {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
  margin: 4px 0;
}

.acv-cols > .acv-col {
  min-width: 0;
  overflow-wrap: break-word;
}

.acv-cols > .acv-col:last-child {
  text-align: right;
  white-space: nowrap;
}

.acv-table {
  width: 100%;
  border-collapse: collapse;
  margin: 5px 0 8px;
  font-size: 0.95em;
}

.acv-table th,
.acv-table td {
  padding: 4px 7px;
  vertical-align: top;
  overflow-wrap: break-word;
}

.acv-table thead th {
  font-weight: 650;
  background: color-mix(in srgb, var(--acv-theme, #c8433d) 7%, transparent);
  border-bottom: 1.25px solid color-mix(in srgb, var(--acv-theme, #c8433d) 55%, #d1d5db);
}

.acv-table tbody td {
  border-bottom: 1px solid #e5e7eb;
}

.acv-table tbody tr:last-child td {
  border-bottom: 1px solid #d1d5db;
}

.acv-divider {
  border: 0;
  border-top: 1px solid color-mix(in srgb, var(--acv-theme, #c8433d) 24%, #e5e7eb);
  margin: 8px 0;
}

.acv-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--acv-icon-size, 1.25em);
  height: var(--acv-icon-size, 1.25em);
  vertical-align: -0.2em;
  line-height: 1;
  flex-shrink: 0;
}

.acv-icon svg {
  display: block;
  width: 100%;
  height: 100%;
}

.acv-icon-img {
  display: inline-block;
  width: var(--acv-icon-size, 1.25em);
  height: var(--acv-icon-size, 1.25em);
  vertical-align: -0.2em;
  object-fit: contain;
  line-height: 1;
}

.acv-icon-missing {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--acv-icon-size, 1.25em);
  height: var(--acv-icon-size, 1.25em);
  padding: 0 0.28em;
  margin: 0 0.06em;
  border: 1px dashed color-mix(in srgb, var(--acv-text, #1f2328) 32%, transparent);
  border-radius: 3px;
  color: color-mix(in srgb, var(--acv-text, #1f2328) 68%, transparent);
  font-size: 0.72em;
  line-height: 1;
  vertical-align: -0.06em;
  white-space: nowrap;
}

.acv-overlay-avatar,
.acv-overlay-badge {
  position: absolute;
  display: block;
  overflow: hidden;
  z-index: 20;
  line-height: 0;
  background: #ffffff;
}

.acv-overlay-avatar img,
.acv-overlay-badge img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.acv-overlay-avatar[data-shape="rect"],
.acv-overlay-badge[data-shape="rect"],
.acv-overlay-shape-rect {
  border-radius: 0;
}

.acv-overlay-avatar[data-shape="rounded"],
.acv-overlay-badge[data-shape="rounded"],
.acv-overlay-shape-rounded {
  border-radius: 2.5mm;
}

.acv-overlay-avatar[data-shape="circle"],
.acv-overlay-badge[data-shape="circle"],
.acv-overlay-shape-circle {
  border-radius: 50%;
}

.acv-overlay-avatar[data-shape="strip"],
.acv-overlay-badge[data-shape="strip"],
.acv-overlay-shape-strip {
  border-radius: 2mm;
}

.acv-overlay-badge[data-shape="strip"] img,
.acv-overlay-shape-strip img {
  object-fit: contain;
}

@media print {
  @page { size: A4; margin: 0; }
  .acv-page { box-shadow: none !important; margin: 0 !important; }
  .acv-section,
  .acv-cols,
  .acv-table tr { break-inside: avoid; }
  .acv-icon,
  .acv-icon-img { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
}`;

export const AGENT_ENGINEER_THEME_CSS = `.acv-page[data-template="agent-engineer"] {
  background: #ffffff;
}

.acv-page[data-template="agent-engineer"] h1 {
  font-size: 1.56em;
  letter-spacing: 0.01em;
  margin-bottom: 5px;
}

.acv-page[data-template="agent-engineer"] [data-section-id="header"] h3 {
  font-size: 1.36em;
  margin-bottom: 6px;
}

.acv-page[data-template="agent-engineer"] h2 {
  color: var(--acv-theme, #c8433d);
  font-size: 1.04em;
  letter-spacing: 0.01em;
  padding-bottom: 4px;
  border-bottom: 1.5px solid color-mix(in srgb, var(--acv-theme, #c8433d) 32%, transparent);
}

.acv-page[data-template="agent-engineer"] p {
  margin-bottom: 4px;
}

.acv-page[data-template="agent-engineer"] li {
  margin: 2px 0;
}

.acv-page[data-template="agent-engineer"] .acv-cols {
  margin: 2px 0 5px;
}

.acv-page[data-template="agent-engineer"] code,
.acv-page[data-template="agent-engineer"] .acv-pill {
  padding: 1px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--acv-theme, #c8433d) 9%, #ffffff);
  border: 1px solid color-mix(in srgb, var(--acv-theme, #c8433d) 18%, transparent);
  color: var(--acv-theme, #c8433d);
  font-weight: 600;
}

.acv-page[data-template="agent-engineer"] .acv-bg {
  border-radius: 4px;
}`;

export const CLASSIC_CN_THEME_CSS = `.acv-page[data-template="classic-cn"] {
  background: #ffffff;
}

.acv-page[data-template="classic-cn"] [data-section-id="header"] {
  text-align: center;
  padding-bottom: 9px;
  border-bottom: 2px solid var(--acv-theme, #1e3a5f);
}

.acv-page[data-template="classic-cn"] [data-section-id="header"] h1,
.acv-page[data-template="classic-cn"] [data-section-id="header"] h3 {
  color: var(--acv-theme, #1e3a5f);
  letter-spacing: 0.08em;
}

.acv-page[data-template="classic-cn"] [data-section-id="header"] .acv-cols {
  justify-content: center;
  gap: 16px;
}

.acv-page[data-template="classic-cn"] [data-section-id="header"] .acv-col:last-child {
  text-align: center;
  white-space: normal;
}

.acv-page[data-template="classic-cn"] h2 {
  color: var(--acv-theme, #1e3a5f);
  font-size: 1.06em;
  letter-spacing: 0.04em;
  padding: 2px 0 4px;
  border-bottom: 1.5px solid color-mix(in srgb, var(--acv-theme, #1e3a5f) 48%, transparent);
}

.acv-page[data-template="classic-cn"] h3 {
  color: var(--acv-theme, #1e3a5f);
}

.acv-page[data-template="classic-cn"] .acv-section:not([data-section-id="header"]) {
  margin-top: var(--acv-section-gap, 10px);
  padding-top: calc(var(--acv-section-gap, 10px) * 0.55);
  border-top: 1px solid color-mix(in srgb, var(--acv-theme, #1e3a5f) 16%, transparent);
}

.acv-page[data-template="classic-cn"] .acv-table thead th {
  background: color-mix(in srgb, var(--acv-theme, #1e3a5f) 8%, #ffffff);
}

.acv-page[data-template="classic-cn"] code,
.acv-page[data-template="classic-cn"] .acv-pill {
  padding: 1px 6px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--acv-theme, #1e3a5f) 8%, #ffffff);
  border: 1px solid color-mix(in srgb, var(--acv-theme, #1e3a5f) 16%, transparent);
  color: var(--acv-theme, #1e3a5f);
}`;

export const BANNER_MODERN_THEME_CSS = `.acv-page[data-template="banner-modern"] {
  background: #ffffff;
}

.acv-page[data-template="banner-modern"] [data-section-id="header"] {
  background: var(--acv-theme, #2563eb);
  color: #ffffff;
  margin: calc(var(--acv-margin-y, 12mm) * -1) calc(var(--acv-margin-x, 14mm) * -1) calc(var(--acv-section-gap, 10px) * 0.75);
  padding: calc(var(--acv-margin-y, 12mm) + 2mm) var(--acv-margin-x, 14mm) calc(var(--acv-margin-y, 12mm) + 1mm);
  border-radius: 0;
}

.acv-page[data-template="banner-modern"] [data-section-id="header"] h1,
.acv-page[data-template="banner-modern"] [data-section-id="header"] h3,
.acv-page[data-template="banner-modern"] [data-section-id="header"] p,
.acv-page[data-template="banner-modern"] [data-section-id="header"] strong,
.acv-page[data-template="banner-modern"] [data-section-id="header"] em,
.acv-page[data-template="banner-modern"] [data-section-id="header"] a {
  color: #ffffff;
}

.acv-page[data-template="banner-modern"] [data-section-id="header"] a {
  border-bottom-color: rgba(255, 255, 255, 0.55);
}

.acv-page[data-template="banner-modern"] [data-section-id="header"] .acv-bg {
  background: rgba(255, 255, 255, 0.18) !important;
  color: #ffffff !important;
}

.acv-page[data-template="banner-modern"] [data-section-id="header"] .acv-cols {
  margin-bottom: 0;
}

.acv-page[data-template="banner-modern"] h2 {
  color: var(--acv-theme, #2563eb);
  font-size: 1.08em;
  padding-bottom: 4px;
  border-bottom: 2px solid color-mix(in srgb, var(--acv-theme, #2563eb) 32%, transparent);
}

.acv-page[data-template="banner-modern"] h3 {
  color: var(--acv-theme, #2563eb);
}

.acv-page[data-template="banner-modern"] code,
.acv-page[data-template="banner-modern"] .acv-pill {
  padding: 1px 7px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--acv-theme, #2563eb) 10%, #ffffff);
  color: var(--acv-theme, #2563eb);
  border: 1px solid color-mix(in srgb, var(--acv-theme, #2563eb) 18%, transparent);
}

.acv-page[data-template="banner-modern"] .acv-table thead th {
  background: color-mix(in srgb, var(--acv-theme, #2563eb) 8%, #ffffff);
  color: var(--acv-theme, #2563eb);
}`;

export const SIDEBAR_TWO_COL_THEME_CSS = `.acv-page[data-template="sidebar-two-col"] {
  background: #ffffff;
}

.acv-page[data-template="sidebar-two-col"] [data-section-id="header"] {
  padding-bottom: 8px;
  border-bottom: 2px solid var(--acv-theme, #0f766e);
}

.acv-page[data-template="sidebar-two-col"] h2 {
  color: var(--acv-theme, #0f766e);
  font-size: 0.98em;
  letter-spacing: 0.03em;
  padding-bottom: 4px;
  border-bottom: 2px solid var(--acv-theme, #0f766e);
}

.acv-page[data-template="sidebar-two-col"] .acv-section:not([data-section-id="header"]) {
  display: grid;
  grid-template-columns: 28mm minmax(0, 1fr);
  column-gap: 5mm;
  align-items: start;
  margin-top: var(--acv-section-gap, 10px);
  padding-top: calc(var(--acv-section-gap, 10px) * 0.35);
  border-top: 1px solid color-mix(in srgb, var(--acv-theme, #0f766e) 18%, transparent);
}

.acv-page[data-template="sidebar-two-col"] .acv-cols {
  gap: 6px;
  font-size: 0.95em;
}

.acv-page[data-template="sidebar-two-col"] .acv-col code {
  white-space: nowrap;
}

.acv-page[data-template="sidebar-two-col"] .acv-section:not([data-section-id="header"]) > h2 {
  margin: 0;
}

.acv-page[data-template="sidebar-two-col"] .acv-section-body {
  min-width: 0;
}

.acv-page[data-template="sidebar-two-col"] code,
.acv-page[data-template="sidebar-two-col"] .acv-pill {
  border-radius: 5px;
  background: color-mix(in srgb, var(--acv-theme, #0f766e) 10%, #ffffff);
  border: 1px solid color-mix(in srgb, var(--acv-theme, #0f766e) 18%, transparent);
  color: var(--acv-theme, #0f766e);
}

.acv-page[data-template="sidebar-two-col"] .acv-table thead th {
  background: color-mix(in srgb, var(--acv-theme, #0f766e) 8%, #ffffff);
}`;

export const ACADEMIC_CN_THEME_CSS = `.acv-page[data-template="academic-cn"] {
  background: #ffffff;
  font-family: var(--acv-font, 'Songti SC', 'Noto Serif SC', 'STSong', serif);
}

.acv-page[data-template="academic-cn"] [data-section-id="header"] {
  text-align: center;
  padding-bottom: 10px;
  border-bottom: 3px double var(--acv-theme, #8b1e24);
}

.acv-page[data-template="academic-cn"] [data-section-id="header"] h1,
.acv-page[data-template="academic-cn"] [data-section-id="header"] h3 {
  color: var(--acv-theme, #8b1e24);
  letter-spacing: 0.12em;
}

.acv-page[data-template="academic-cn"] [data-section-id="header"] .acv-cols {
  justify-content: center;
  gap: 16px;
}

.acv-page[data-template="academic-cn"] [data-section-id="header"] .acv-col:last-child {
  text-align: center;
  white-space: normal;
}

.acv-page[data-template="academic-cn"] h2 {
  color: var(--acv-theme, #8b1e24);
  font-size: 1.06em;
  letter-spacing: 0.06em;
  padding-bottom: 4px;
  border-bottom: 1.5px solid color-mix(in srgb, var(--acv-theme, #8b1e24) 42%, transparent);
}

.acv-page[data-template="academic-cn"] h3 {
  color: var(--acv-theme, #8b1e24);
}

.acv-page[data-template="academic-cn"] .acv-table {
  border-collapse: collapse;
  border-top: 1.5px solid var(--acv-theme, #8b1e24);
  border-bottom: 1.5px solid var(--acv-theme, #8b1e24);
}

.acv-page[data-template="academic-cn"] .acv-table thead th {
  background: color-mix(in srgb, var(--acv-theme, #8b1e24) 8%, #ffffff);
  color: var(--acv-theme, #8b1e24);
  border-top: 1px solid var(--acv-theme, #8b1e24);
  border-bottom: 1px solid color-mix(in srgb, var(--acv-theme, #8b1e24) 55%, transparent);
}

.acv-page[data-template="academic-cn"] .acv-table tbody td {
  border-bottom: 1px solid color-mix(in srgb, var(--acv-theme, #8b1e24) 18%, #e5e7eb);
}

.acv-page[data-template="academic-cn"] .acv-table tbody tr:last-child td {
  border-bottom: 0;
}

.acv-page[data-template="academic-cn"] code,
.acv-page[data-template="academic-cn"] .acv-pill {
  border-radius: 2px;
  background: color-mix(in srgb, var(--acv-theme, #8b1e24) 8%, #ffffff);
  color: var(--acv-theme, #8b1e24);
}`;

export const DARK_GEEK_THEME_CSS = `.acv-page[data-template="dark-geek"] {
  background: #0d1117;
  color: #e6edf3;
  border: 1px solid #30363d;
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}

.acv-page[data-template="dark-geek"] h1,
.acv-page[data-template="dark-geek"] h3 {
  color: #f0f6fc;
}

.acv-page[data-template="dark-geek"] h2 {
  color: #38bdf8;
  padding-bottom: 4px;
  border-bottom: 1px solid #30363d;
}

.acv-page[data-template="dark-geek"] h2::before {
  content: "// ";
  color: #4ade80;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.acv-page[data-template="dark-geek"] p,
.acv-page[data-template="dark-geek"] li,
.acv-page[data-template="dark-geek"] td,
.acv-page[data-template="dark-geek"] th {
  color: #e6edf3;
}

.acv-page[data-template="dark-geek"] strong {
  color: #f0f6fc;
}

.acv-page[data-template="dark-geek"] a {
  color: #38bdf8;
  border-bottom-color: rgba(56, 189, 248, 0.45);
}

.acv-page[data-template="dark-geek"] code,
.acv-page[data-template="dark-geek"] .acv-pill {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  background: #161b22;
  color: #4ade80;
  border: 1px solid #30363d;
  border-radius: 4px;
  padding: 1px 6px;
}

.acv-page[data-template="dark-geek"] .acv-cols {
  border-bottom: 1px dashed #21262d;
  padding-bottom: 3px;
}

.acv-page[data-template="dark-geek"] .acv-divider {
  border-top-color: #30363d;
}

.acv-page[data-template="dark-geek"] .acv-table thead th {
  background: #161b22;
  color: #38bdf8;
  border-top: 1px solid #30363d;
  border-bottom: 1px solid #30363d;
}

.acv-page[data-template="dark-geek"] .acv-table tbody td {
  border-bottom: 1px solid #21262d;
}

.acv-page[data-template="dark-geek"] .acv-bg,
.acv-page[data-template="dark-geek"] .acv-bg * {
  color: #0d1117 !important;
}

.acv-page[data-template="dark-geek"] .acv-icon[data-icon="github"] svg,
.acv-page[data-template="dark-geek"] .acv-icon[data-icon="apple"] svg,
.acv-page[data-template="dark-geek"] .acv-icon[data-icon="openai"] svg,
.acv-page[data-template="dark-geek"] .acv-icon[data-icon="nextjs"] svg,
.acv-page[data-template="dark-geek"] .acv-icon[data-icon="anthropic"] svg {
  fill: #e6edf3 !important;
  color: #e6edf3 !important;
}

.acv-page[data-template="dark-geek"] .acv-icon-missing {
  border-color: #30363d;
  color: #8b949e;
}

.acv-page[data-template="dark-geek"] .acv-overlay-avatar,
.acv-page[data-template="dark-geek"] .acv-overlay-badge {
  background: #161b22;
}

@media print {
  .acv-page[data-template="dark-geek"] {
    background: #0d1117 !important;
    color: #e6edf3 !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
}`;

export const AGENT_ENGINEER_CSS = `${BASE_CSS}\n${AGENT_ENGINEER_THEME_CSS}`;
