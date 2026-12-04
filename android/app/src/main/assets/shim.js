/* shim.js — sustituye a bridge.js de la extensión dentro del WebView.
   Registro persistente (localStorage), botón flotante 🔊 y CSS móvil. */
(function () {
  'use strict';
  if (window.__waasShim) return;
  window.__waasShim = true;

  var KEY = '__waas_log_v1', MAX = 2000, DEBOUNCE_MS = 800;
  var log = [], timer = null;

  try {
    var raw = localStorage.getItem(KEY);
    if (raw) { var p = JSON.parse(raw); if (Array.isArray(p)) log = p.slice(-MAX); }
  } catch (e) {}

  function flush() {
    timer = null;
    try { localStorage.setItem(KEY, JSON.stringify(log)); }
    catch (e) {
      try { log = log.slice(-Math.floor(MAX / 4)); localStorage.setItem(KEY, JSON.stringify(log)); } catch (e2) {}
    }
  }
  function schedule() { if (!timer) timer = setTimeout(flush, DEBOUNCE_MS); }
  function add(x) { log.push(x); if (log.length > MAX) log.splice(0, log.length - MAX); schedule(); }
  function strip(m) { var o = {}; for (var k in m) if (k !== '__waas') o[k] = m[k]; return o; }

  window.addEventListener('message', function (ev) {
    if (ev.source !== window) return;
    var m = ev.data;
    if (!m || typeof m !== 'object' || typeof m.__waas !== 'string') return;
    switch (m.__waas) {
      case 'log':
        if (Array.isArray(m.entries)) m.entries.forEach(add);
        else if ('entry' in m) add(m.entry);
        else add(strip(m));
        break;
      case 'getLog':
        window.postMessage({ __waas: 'logResponse', reqId: m.reqId, log: log.slice() }, location.origin);
        break;
      case 'clearLog':
        log = []; schedule();
        break;
    }
  });
  window.addEventListener('pagehide', function () { if (timer) { clearTimeout(timer); flush(); } });

  var CSS = [
    '#__waas_fab{position:fixed;right:14px;bottom:calc(96px + env(safe-area-inset-bottom,0px));z-index:2147483646;width:56px;height:56px;',
    'min-width:48px;min-height:48px;padding:0;border:2px solid #39ff14;border-radius:50%;background:#050806;color:#fff;',
    'font-size:24px;line-height:1;display:flex;align-items:center;justify-content:center;',
    'box-shadow:0 0 0 1px rgba(57,255,20,.25),0 0 18px rgba(57,255,20,.45),0 4px 14px rgba(0,0,0,.6);touch-action:manipulation;-webkit-tap-highlight-color:transparent}',
    '#__waas_fab:active{background:#0d130f;box-shadow:0 0 26px rgba(57,255,20,.7)}',
    '[id^="waas" i]:not(#__waas_fab),[class*="waas" i]:not(#__waas_fab){max-width:100vw!important;box-sizing:border-box}',
    '[id^="waas" i]:not(#__waas_fab){max-height:100dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
    '[id^="waas" i] button,[class*="waas" i] button{min-height:44px;min-width:44px;touch-action:manipulation}',
    '[id^="waas" i] select,[class*="waas" i] select,',
    '[id^="waas" i] input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]),',
    '[class*="waas" i] input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]){min-height:44px}'
  ].join('');

  // ---- DCPI: tema visual del panel (SOLO estilos) ----
  // El panel (ui.js) vive en un Shadow DOM, así que el CSS de la página no lo alcanza.
  // Aquí se sustituye su hoja de estilos por la identidad DCPI. No toca la lógica.
  var DCPI_CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: system-ui, "Segoe UI", Roboto, sans-serif; -webkit-tap-highlight-color: transparent; }

  /* ============ DCPI · negro / verde neón / blanco ============ */
  .overlay { position: fixed; inset: 0; z-index: 2147483001; background: rgba(0,0,0,.78); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
             display: flex; align-items: center; justify-content: center; }
  .panel, .panel.dark {
    --bg:#050806; --fg:#ffffff; --muted:#8fa699; --card:#0d130f; --line:#1c2a21; --line2:#2d4536;
    --accent:#39ff14; --accent-fg:#031004; --glow:rgba(57,255,20,.35);
    --ok:#39ff14; --ok-bg:rgba(57,255,20,.16); --warn:#ffd23f; --warn-bg:rgba(255,210,63,.16); --no:#5d7165; --err:#ff5470;
    --tap: 46px;
    color-scheme: dark;
    width: min(700px, 96vw); max-height: 94vh; overflow: auto; background: var(--bg); color: var(--fg);
    border: 1px solid var(--line2); border-radius: 18px; padding: 0 20px 16px;
    box-shadow: 0 0 0 1px rgba(57,255,20,.08), 0 0 36px rgba(57,255,20,.12), 0 20px 60px rgba(0,0,0,.7);
    font-size: 14px; line-height: 1.4; scrollbar-width: thin; scrollbar-color: var(--accent) var(--card);
    -webkit-overflow-scrolling: touch; overscroll-behavior: contain;
  }
  .panel::-webkit-scrollbar { width: 8px; } .panel::-webkit-scrollbar-track { background: var(--card); }
  .panel::-webkit-scrollbar-thumb { background: var(--line2); border-radius: 4px; } .panel::-webkit-scrollbar-thumb:hover { background: var(--accent); }
  .panel::before { content: ""; display: block; position: sticky; top: 0; z-index: 8; height: 3px; margin: 0 -20px -3px;
                   background: linear-gradient(90deg, transparent, var(--accent) 30%, var(--accent) 70%, transparent); box-shadow: 0 0 14px var(--glow); }

  header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 18px 0 10px; background: var(--bg); }
  header > div:first-child { min-width: 0; }
  h2 { margin: 0; font-size: 19px; font-weight: 800; letter-spacing: .2px; display: flex; align-items: center; gap: 10px; }
  h2::before { content: "DCPI"; flex: none; padding: 3px 8px; border-radius: 6px; background: var(--accent); color: var(--accent-fg);
               font: 800 11px/1 ui-monospace, "SF Mono", Consolas, monospace; letter-spacing: 1.5px; box-shadow: 0 0 12px var(--glow); }
  .muted { color: var(--muted); font-size: 12px; }
  header .muted { margin-top: 4px; }
  .hdr-r { display: flex; align-items: center; gap: 8px; flex: none; }
  .kofi { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-height: 36px; padding: 0 14px; border-radius: 18px;
          background: transparent; border: 1px solid var(--line2); color: var(--fg); font-size: 12.5px; font-weight: 700; text-decoration: none; white-space: nowrap;
          transition: background .12s, border-color .12s, color .12s; }
  .panel.dark .kofi { background: transparent; border-color: var(--line2); color: var(--fg); }
  .kofi:hover, .panel.dark .kofi:hover { background: var(--ok-bg); border-color: var(--accent); color: var(--accent); }
  .note { color: var(--warn); font-size: 12.5px; }

  .tabs { display: flex; gap: 6px; position: sticky; top: 0; z-index: 7; margin: 0 -20px; padding: 8px 20px; background: var(--bg); border-bottom: 1px solid var(--line); }
  .tabs button { flex: 1 1 0; min-height: var(--tap); border: 1px solid var(--line); background: var(--card); color: var(--muted); padding: 6px 8px;
                 font-size: 13px; font-weight: 700; line-height: 1.2; border-radius: 12px; margin: 0; text-align: center; touch-action: manipulation;
                 transition: background .12s, color .12s, border-color .12s, box-shadow .12s; }
  .tabs button.on { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); box-shadow: 0 0 16px var(--glow); }
  .tabs button:disabled:not(.on) { opacity: .35; }
  .tabdesc { margin: 12px 2px 0; }

  section { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px; margin: 12px 0; }
  section.off { opacity: .4; pointer-events: none; filter: grayscale(.7); }
  h3 { margin: 0 0 10px; font-size: 14.5px; font-weight: 700; display: flex; align-items: center; gap: 10px; letter-spacing: .2px; }
  h3 .n { display: inline-flex; flex: none; width: 26px; height: 26px; border-radius: 8px; background: transparent; border: 1.5px solid var(--accent); color: var(--accent);
          align-items: center; justify-content: center; font: 800 12.5px/1 ui-monospace, "SF Mono", Consolas, monospace; }
  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin: 8px 0; }
  .grow { flex: 1; }

  button { font: inherit; cursor: pointer; touch-action: manipulation; }
  button:disabled { opacity: .4; cursor: default; }
  button:active:not(:disabled) { transform: scale(.97); }
  button:focus-visible, a:focus-visible, summary:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .act { min-height: var(--tap); padding: 0 20px; border-radius: 12px; border: none; background: var(--accent); color: var(--accent-fg); font-weight: 800; font-size: 14px;
         letter-spacing: .2px; box-shadow: 0 0 0 1px var(--accent), 0 4px 18px var(--glow); transition: box-shadow .12s, filter .12s; }
  .act:hover:not(:disabled) { filter: brightness(1.08); box-shadow: 0 0 0 1px var(--accent), 0 6px 24px rgba(57,255,20,.5); }
  .act:disabled { box-shadow: none; }
  .sec { min-height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--line2); background: transparent; color: var(--fg); font-size: 13px; font-weight: 600;
         transition: background .12s, border-color .12s, color .12s; }
  .sec:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); background: var(--ok-bg); }
  .icon { width: 40px; min-width: 40px; padding: 0; text-align: center; font-size: 18px; font-weight: 700; }
  .close { flex: none; width: 40px; height: 40px; border-radius: 50%; background: transparent; border: 1px solid var(--line2); font-size: 22px; color: var(--fg); line-height: 1;
           display: inline-flex; align-items: center; justify-content: center; padding: 0; transition: background .12s, border-color .12s, color .12s; }
  .close:hover { border-color: var(--accent); color: var(--accent); background: var(--ok-bg); }

  input[type=text], input[type=number], select { min-height: 40px; padding: 6px 10px; border-radius: 10px; border: 1px solid var(--line2); background: #020403; color: var(--fg); font: inherit;
                                                  transition: border-color .12s, box-shadow .12s; }
  input[type=text] { width: 220px; max-width: 100%; }
  input[type=number] { width: 84px; text-align: center; font-family: ui-monospace, "SF Mono", Consolas, monospace; }
  select { max-width: 100%; }
  input:focus, select:focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--glow); outline: none; }
  input[type=checkbox] { width: 22px; height: 22px; flex: none; accent-color: var(--accent); margin: 1px 0 0; }
  input[type=range] { accent-color: var(--accent); }
  .meta { display: grid; grid-template-columns: auto 1fr; gap: 8px 12px; align-items: center; margin: 6px 0 12px; }
  .meta input[type=text] { width: 100%; }
  label.chk { display: flex; gap: 10px; align-items: flex-start; margin: 8px 0; min-height: 32px; }

  video { display: block; width: 100%; max-height: 280px; background: #000; border-radius: 12px; border: 1px solid var(--line2); }
  .thumb { width: 150px; height: 150px; object-fit: contain; border-radius: 12px; border: 1px solid var(--line2);
           background: repeating-conic-gradient(#1b2a20 0 25%, #0a110c 0 50%) 50% / 18px 18px; }

  /* línea de tiempo con asas */
  .track { position: relative; height: 44px; margin: 16px 12px 8px; background: var(--line); border-radius: 10px; cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none; }
  .track.audio { height: 64px; }
  .track canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .track .sel { position: absolute; top: 0; bottom: 0; background: rgba(57,255,20,.2); border-top: 2px solid var(--accent); border-bottom: 2px solid var(--accent); pointer-events: none; }
  .track .handle { position: absolute; top: -7px; bottom: -7px; width: 20px; margin-left: -10px; background: var(--accent); border-radius: 7px; cursor: ew-resize; box-shadow: 0 0 12px var(--glow); }
  .track .handle::before { content: ""; position: absolute; inset: -6px -10px; }
  .track .handle::after { content: ""; position: absolute; left: 6px; top: 12px; bottom: 12px; width: 6px; border-left: 2px solid rgba(3,16,4,.7); border-right: 2px solid rgba(3,16,4,.7); }
  .track .ph { position: absolute; top: -9px; bottom: -9px; width: 2px; margin-left: -1px; background: #fff; box-shadow: 0 0 8px #fff; pointer-events: none; }
  .times { display: flex; justify-content: space-between; font: 11px ui-monospace, "SF Mono", Consolas, monospace; color: var(--muted); margin: 0 12px; }
  .trim { display: grid; grid-template-columns: auto auto 1fr; gap: 8px 12px; align-items: center; margin-top: 6px; }
  .trim > span:nth-child(3n+1) { font-weight: 700; }

  .seg { display: inline-flex; border: 1px solid var(--line2); border-radius: 12px; overflow: hidden; }
  .seg button { border: none; min-height: 40px; padding: 0 14px; background: transparent; color: var(--fg); font-size: 13px; font-weight: 600; }
  .seg button.on { background: var(--accent); color: var(--accent-fg); font-weight: 800; }
  .summary { background: #020403; border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; margin: 8px 0; font-size: 13px; }

  /* tabla de opciones px × fps */
  table.grid { border-collapse: separate; border-spacing: 4px; margin: 8px 0; font-size: 12px; display: block; max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  table.grid th { color: var(--muted); font: 700 11.5px ui-monospace, "SF Mono", Consolas, monospace; padding: 2px 4px; text-align: center; }
  table.grid th.side { text-align: right; position: sticky; left: 0; background: var(--card); z-index: 1; padding-right: 8px; }
  table.grid td button { width: 54px; height: 40px; padding: 0; border-radius: 8px; border: 1px solid transparent; font: 600 11.5px ui-monospace, "SF Mono", Consolas, monospace; background: transparent; color: var(--no); }
  table.grid td button.ok { background: var(--ok-bg); border-color: rgba(57,255,20,.35); color: var(--fg); }
  table.grid td button.baja { background: var(--warn-bg); border-color: rgba(255,210,63,.35); color: var(--fg); }
  table.grid td button.no, table.grid td button.fuera { cursor: default; opacity: .5; }
  table.grid td button.sel { border-color: var(--fg); box-shadow: 0 0 0 1px var(--fg), 0 0 14px var(--glow); font-weight: 800; }
  .legend { display: flex; gap: 8px 14px; flex-wrap: wrap; font-size: 11.5px; color: var(--muted); }
  .legend i { display: inline-block; width: 12px; height: 12px; border-radius: 3px; vertical-align: -2px; margin-right: 5px; }
  .stale { color: var(--warn); font-size: 12.5px; font-weight: 700; }

  .bar { height: 8px; background: var(--line); border-radius: 4px; overflow: hidden; margin-top: 10px; }
  .bar > div { height: 100%; width: 0; background: linear-gradient(90deg, #1fb80a, var(--accent)); box-shadow: 0 0 12px var(--glow); transition: width .2s; }
  .status { font-size: 13px; margin: 8px 0 0; min-height: 18px; }
  .status.err { color: var(--err); font-weight: 700; }
  .result { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; margin-top: 12px; }
  details { margin-top: 12px; border-top: 1px solid var(--line); padding-top: 4px; }
  summary { cursor: pointer; color: var(--muted); font-size: 12.5px; min-height: 40px; display: flex; align-items: center; }
  summary:hover { color: var(--accent); }
  .logbox { max-height: 160px; overflow: auto; font: 11px/1.4 ui-monospace, "SF Mono", Consolas, monospace; color: #b6f5ab; background: #000; border: 1px solid var(--line); padding: 8px 10px; border-radius: 10px; white-space: pre-wrap; margin-top: 8px; }
  .logbox .e { color: var(--err); } .logbox .w { color: var(--warn); }

  /* ---- pestaña TikTok ---- */
  .tt-link { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin: 8px 0; }
  .tt-link input[type=text] { flex: 1 1 220px; width: auto; }
  .tt-prev { display: flex; gap: 12px; align-items: flex-start; flex-wrap: wrap; margin: 6px 0; }
  .tt-prev .thumb { flex: none; }
  .tt-info { flex: 1 1 200px; min-width: 0; font-size: 13px; }
  .tt-title { font-weight: 700; overflow-wrap: anywhere; margin-bottom: 4px; }
  .tt-prevbox { margin: 8px 0; }
  .tt-prevbox video { max-height: 320px; }
  .tt-files { display: grid; gap: 6px; margin: 10px 0; }
  .tt-file { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid var(--line); background: #020403; border-radius: 10px; font-size: 12.5px; }
  .tt-file span:first-child { font-weight: 700; flex: none; }
  .tt-file span:last-child { color: var(--muted); text-align: right; overflow-wrap: anywhere; min-width: 0; }
  .tt-file.ok { border-color: rgba(57,255,20,.35); } .tt-file.ok span:last-child { color: var(--ok); }
  .tt-file.bad span:last-child { color: var(--warn); }

  /* ============ Teléfonos y pantallas pequeñas ============ */
  @media (max-width: 640px) {
    .overlay { align-items: stretch; }
    .panel, .panel.dark { --tap: 50px; width: 100vw; max-width: 100vw; height: 100vh; height: 100dvh; max-height: 100vh; max-height: 100dvh; border-radius: 0; border: none;
                          padding: 0 14px calc(24px + env(safe-area-inset-bottom, 0px)); font-size: 15px; box-shadow: none; }
    .panel::before { margin: 0 -14px -3px; }
    header { position: sticky; top: 3px; z-index: 7; height: 62px; padding: 8px 0; align-items: center; margin: 0 -14px; padding-left: 14px; padding-right: 10px; border-bottom: 1px solid var(--line); }
    header .muted { margin: 2px 0 0; font-size: 10.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    h2 { font-size: 16px; white-space: nowrap; }
    .kofi { font-size: 0; min-width: 40px; padding: 0; } .kofi::before { content: "☕"; font-size: 18px; }
    .close { width: 44px; height: 44px; font-size: 26px; }
    .tabs { top: 65px; margin: 0 -14px; padding: 8px 14px; gap: 6px; }
    .tabs button { padding: 4px 4px; font-size: 12px; min-height: 52px; }
    section { padding: 14px 12px; border-radius: 14px; }
    .row > .act, .row > .sec:not(.icon) { flex: 1 1 140px; }
    .row > select { flex: 1 1 100%; min-height: var(--tap); }
    input[type=text], input[type=number], select { min-height: var(--tap); font-size: 16px; }
    input[type=text] { width: 100%; }
    .meta { grid-template-columns: 1fr; gap: 4px; }
    .meta > span { margin-top: 6px; font-weight: 600; }
    .icon { width: var(--tap); min-width: var(--tap); min-height: var(--tap); }
    .sec { min-height: 46px; }
    .seg { display: flex; width: 100%; } .seg button { flex: 1; min-height: 46px; padding: 0 8px; }
    .track { height: 52px; margin: 20px 14px 10px; } .track.audio { height: 72px; }
    .track .handle { width: 24px; margin-left: -12px; top: -9px; bottom: -9px; } .track .handle::before { inset: -8px -12px; } .track .handle::after { left: 8px; }
    .times { margin: 0 14px; }
    .trim { grid-template-columns: auto 1fr; } .trim > span:nth-child(3n) { grid-column: 1 / -1; }
    .trim .row { flex-wrap: nowrap; }
    video { max-height: 230px; }
    .thumb { width: min(150px, 38vw); height: min(150px, 38vw); }
    table.grid td button { width: 52px; height: 46px; }
    .logbox { max-height: 130px; }
    .result { gap: 12px; }
  }
  @media (max-width: 640px) and (max-height: 480px) { header { position: static; height: auto; } .tabs { top: 3px; } }
  @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
`;
  var dcpiSheet = null;
  var elizaSheet = null;
  function applyTheme() {
    try {
      var host = document.getElementById('waas-root');
      var root = host && host.shadowRoot;
      if (!root || root.__dcpi) return;
      var done = false;
      try {
        dcpiSheet = dcpiSheet || new CSSStyleSheet();
        dcpiSheet.replaceSync(DCPI_CSS);
        // La pestaña ElizaWA (ui.js) publica su CSS azul en WAAS.elizaCSS: se conserva como segunda hoja.
        var extra = (window.WAAS && window.WAAS.elizaCSS) || '';
        if (extra) { elizaSheet = elizaSheet || new CSSStyleSheet(); elizaSheet.replaceSync(extra); root.adoptedStyleSheets = [dcpiSheet, elizaSheet]; }
        else { root.adoptedStyleSheets = [dcpiSheet]; }
        done = true;
      } catch (e) {}
      var old = root.querySelectorAll('style');
      for (var i = 0; i < old.length; i++) old[i].remove();
      if (!done) { var st = document.createElement('style'); st.textContent = DCPI_CSS + ((window.WAAS && window.WAAS.elizaCSS) || ''); root.appendChild(st); }
      root.__dcpi = true;
    } catch (e) {}
  }

  function setup() {
    try {
      if (!document.querySelector('meta[name=viewport]')) {
        var mv = document.createElement('meta');
        mv.name = 'viewport'; mv.content = 'width=device-width, initial-scale=1';
        (document.head || document.documentElement).appendChild(mv);
      }
      if (!document.getElementById('__waas_css')) {
        var st = document.createElement('style');
        st.id = '__waas_css'; st.textContent = CSS;
        (document.head || document.documentElement).appendChild(st);
      }
      if (!document.getElementById('__waas_fab')) {
        var b = document.createElement('button');
        b.id = '__waas_fab'; b.type = 'button';
        b.setAttribute('aria-label', 'Stickers con sonido');
        b.textContent = '\uD83D\uDD0A';
        // El botón flotante se puede arrastrar y recuerda su posición en el dispositivo.
        var moved = false, startX = 0, startY = 0, baseX = 0, baseY = 0;
        try {
          var saved = JSON.parse(localStorage.getItem('waas-fab-position') || 'null');
          if (saved && isFinite(saved.x) && isFinite(saved.y)) {
            b.style.left = Math.max(0, Math.min(innerWidth - 56, saved.x)) + 'px';
            b.style.top = Math.max(0, Math.min(innerHeight - 56, saved.y)) + 'px';
            b.style.right = 'auto'; b.style.bottom = 'auto';
          }
        } catch (_) {}
        b.addEventListener('pointerdown', function (ev) {
          if (ev.button !== undefined && ev.button !== 0) return;
          moved = false; startX = ev.clientX; startY = ev.clientY;
          var rect = b.getBoundingClientRect(); baseX = rect.left; baseY = rect.top;
          try { b.setPointerCapture(ev.pointerId); } catch (_) {}
        });
        b.addEventListener('pointermove', function (ev) {
          if (!b.hasPointerCapture || !b.hasPointerCapture(ev.pointerId)) return;
          var dx = ev.clientX - startX, dy = ev.clientY - startY;
          if (Math.abs(dx) + Math.abs(dy) > 7) moved = true;
          if (!moved) return;
          var x = Math.max(0, Math.min(innerWidth - 56, baseX + dx));
          var y = Math.max(0, Math.min(innerHeight - 56, baseY + dy));
          b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.right = 'auto'; b.style.bottom = 'auto';
        });
        b.addEventListener('pointerup', function (ev) {
          if (moved) {
            var rect = b.getBoundingClientRect();
            try { localStorage.setItem('waas-fab-position', JSON.stringify({x:rect.left,y:rect.top})); } catch (_) {}
            ev.preventDefault(); ev.stopPropagation();
          }
        });
        b.addEventListener('click', function (ev) {
          if (moved) { moved = false; ev.preventDefault(); ev.stopPropagation(); return; }
          // El FAB debe abrir el panel directamente. postMessage queda como respaldo.
          // Detener la propagación evita que WhatsApp capture el toque.
          try { ev.preventDefault(); ev.stopPropagation(); } catch (_) {}
          applyTheme();
          // Abrir (no alternar): evita que un estado visual desincronizado lo cierre.
          try {
            if (typeof window.__WAAS_OPEN_PANEL__ === 'function') {
              window.__WAAS_OPEN_PANEL__();
              return;
            }
          } catch (err) {}
          try {
            if (window.WAAS && typeof window.WAAS.openPanel === 'function') {
              window.WAAS.openPanel();
              return;
            }
          } catch (err) {}
          // Respaldo para cuando el panel termina de montarse después del primer toque.
          try {
            window.dispatchEvent(new CustomEvent('__waas_open_panel'));
          } catch (err) {}
          try {
            window.dispatchEvent(new MessageEvent('message', {
              data: { __waas: 'togglePanel' }, source: window, origin: location.origin
            }));
          } catch (err) {
            window.postMessage({ __waas: 'togglePanel' }, location.origin);
          }
        }, true);
        (document.body || document.documentElement).appendChild(b);
      }
      applyTheme();
    } catch (e) {}
  }
  setup();
  // WhatsApp Web puede reconstruir el DOM: se re-asegura el botón.
  setInterval(setup, 3000);
})();
