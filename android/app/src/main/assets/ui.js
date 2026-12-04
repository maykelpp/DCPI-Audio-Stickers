// Interfaz: panel en Shadow DOM que se abre con el botón de la extensión.
// Tres pestañas, cada una con su formulario: video con su sonido, imagen + audio, y video o GIF + otro audio.
// En la app Android (DCPI) se añade una cuarta: TikTok, que usa el puente nativo window.DCPITikTok (ver TikTokBridge.kt).
// Sin innerHTML (WhatsApp Web usa Trusted Types): todo el DOM se crea con createElement.
(() => {
  const WAAS = (window.WAAS = window.WAAS || {});
  const log = (lvl, ev, data) => WAAS.log(lvl, ev, data);
  const FRAME = 1 / 30;     // paso del ajuste fino
  const MIN_LEN = 0.3;      // duración mínima de un tramo
  const DEFAULT_LEN = 10;   // tramo inicial al abrir un archivo

  const CSS = `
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


  /* DCPI Glass v2: profundidad real, capas y superficies translúcidas */
  .panel.anime-glass {
    background: linear-gradient(145deg,rgba(13,22,28,.78),rgba(4,9,13,.88)) !important;
    border:1px solid rgba(255,255,255,.18);
    box-shadow: inset 0 1px 0 rgba(255,255,255,.14), inset 0 -1px 0 rgba(255,255,255,.035),
      0 22px 70px rgba(0,0,0,.62), 0 0 0 1px rgba(255,255,255,.035);
    backdrop-filter: blur(26px) saturate(155%);
    -webkit-backdrop-filter: blur(26px) saturate(155%);
  }
  .panel.anime-glass.glass-clear {
    background:linear-gradient(135deg,rgba(10,18,26,.56),rgba(3,7,12,.70)) !important;
    backdrop-filter:blur(18px) saturate(180%);-webkit-backdrop-filter:blur(18px) saturate(180%);
  }
  .panel.anime-glass.glass-crystal {
    background:linear-gradient(135deg,rgba(235,248,255,.17),rgba(15,27,39,.67) 42%,rgba(3,8,14,.80)) !important;
    border-color:rgba(235,248,255,.28);
    backdrop-filter:blur(34px) saturate(190%);-webkit-backdrop-filter:blur(34px) saturate(190%);
  }
  .panel.anime-on section,.panel.anime-on .eliza-tool,.panel.anime-on .eliza-card,
  .panel.anime-on .summary,.panel.anime-on .tt-file {
    background:linear-gradient(145deg,rgba(255,255,255,.105),rgba(255,255,255,.035)) !important;
    border:1px solid rgba(255,255,255,.16);
    box-shadow:inset 0 1px 0 rgba(255,255,255,.10),0 10px 28px rgba(0,0,0,.18);
    backdrop-filter:blur(18px) saturate(150%);-webkit-backdrop-filter:blur(18px) saturate(150%);
  }
  .panel.anime-on input[type=text],.panel.anime-on input[type=number],.panel.anime-on select,
  .panel.anime-on .logbox {
    background:rgba(2,7,12,.48);border-color:rgba(255,255,255,.20);
    box-shadow:inset 0 1px 3px rgba(0,0,0,.22);
  }
  .panel.anime-on .tabs {background:rgba(4,10,16,.52);border-bottom-color:rgba(255,255,255,.14);
    backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);}
  .tabs button.waas-tab {display:flex;align-items:center;justify-content:center;gap:7px;position:relative;
    background:linear-gradient(145deg,rgba(255,255,255,.095),rgba(255,255,255,.025));
    border:1px solid rgba(255,255,255,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 5px 16px rgba(0,0,0,.16);
    backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);}
  .tabs button.waas-tab .waas-tab-arrow {font-size:15px;opacity:.65;transition:transform .2s,opacity .2s;}
  .tabs button.waas-tab.on {background:linear-gradient(135deg,var(--accent),color-mix(in srgb,var(--accent) 65%,#fff));
    border-color:rgba(255,255,255,.42);box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 7px 22px var(--glow);}
  .tabs button.waas-tab.on .waas-tab-arrow {transform:rotate(180deg);opacity:1;}
  .tabs button.waas-tab:not(.on) {color:var(--fg);}
  .tabs button.waas-tab:active {transform:translateY(1px) scale(.985);}
  .anime-layer {background-size:cover;background-repeat:no-repeat;background-position:center center;}
  .anime-video {position:absolute;inset:0;width:100%;height:100%;max-height:none;object-fit:cover;opacity:var(--anime-op,1);filter:blur(var(--anime-blur,0px));}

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

  const ELIZA_CSS = `
  .panel.elizawa-blue { --bg:#061326; --fg:#eaf6ff; --muted:#91b5d5; --card:#0b2340; --line:#16416a; --line2:#2470ad; --accent:#28a8ff; --accent-fg:#031526; --glow:rgba(40,168,255,.42); --ok:#45c4ff; --ok-bg:rgba(40,168,255,.17);
    box-shadow: 0 0 0 1px var(--line2), 0 0 36px var(--glow), 0 20px 60px rgba(0,0,0,.7); }
  .panel.elizawa-blue.tone-cielo { --bg:#0a2038; --card:#10345a; --line:#1f5a8c; --line2:#3b8fd0; --muted:#a6c8e6; --accent:#7cd0ff; --glow:rgba(124,208,255,.40); --ok:#8fdaff; --ok-bg:rgba(124,208,255,.18); }
  .panel.elizawa-blue.tone-medianoche { --bg:#030a18; --card:#071530; --line:#10275a; --line2:#1f3f8f; --muted:#7e98c9; --accent:#4d7cff; --accent-fg:#020716; --glow:rgba(77,124,255,.42); --ok:#7a9dff; --ok-bg:rgba(77,124,255,.18); }
  .panel.elizawa-blue.tone-electrico { --bg:#04102b; --card:#081c47; --line:#0f3a7a; --line2:#0a6cc4; --muted:#86b4e6; --accent:#00b3ff; --accent-fg:#001a2b; --glow:rgba(0,179,255,.50); --ok:#33c5ff; --ok-bg:rgba(0,179,255,.20); }
  .elizawa-blue .act:hover:not(:disabled) { box-shadow: 0 0 0 1px var(--accent), 0 6px 24px var(--glow); }
  .elizawa-blue .eliza-card { background:linear-gradient(145deg,var(--card),var(--bg)); border:1px solid var(--line2); border-radius:16px; padding:12px; margin:10px 0; box-shadow:0 8px 24px var(--glow); animation:elizaRise .35s ease both; }
  .elizawa-blue .eliza-hero { display:flex; align-items:center; gap:12px; margin:12px 0 2px; padding:12px 14px; border:1px solid var(--line2); border-radius:16px; background:linear-gradient(135deg,var(--card),var(--bg)); box-shadow:0 0 22px var(--glow); }
  .elizawa-blue .eliza-avatar { width:48px; height:48px; flex:0 0 auto; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:27px; line-height:1; border:2px solid var(--accent); background:var(--bg); box-shadow:0 0 14px var(--glow); overflow:hidden; }
  .elizawa-blue .eliza-avatar:not(.foto) { animation:elizaBeat 2.4s ease-in-out infinite; }
  .elizawa-blue .eliza-avatar img { width:100%; height:100%; object-fit:cover; display:block; }
  .elizawa-blue .eliza-name { font-size:18px; font-weight:800; color:var(--accent); text-shadow:0 0 12px var(--glow); overflow-wrap:anywhere; }
  .elizawa-blue .eliza-ded { color:var(--muted); font-size:12.5px; margin-top:2px; overflow-wrap:anywhere; }
  .elizawa-blue .eliza-days { display:inline-block; margin-top:6px; padding:3px 10px; border-radius:999px; border:1px solid var(--accent); color:var(--accent); background:var(--ok-bg); font-size:12px; font-weight:700; }
  .elizawa-blue .eliza-mods { display:flex; gap:8px; overflow-x:auto; padding:10px 2px 4px; scrollbar-width:none; }
  .elizawa-blue .eliza-mod { flex:0 0 auto; white-space:nowrap; }
  .elizawa-blue .eliza-mod.on { border-color:var(--accent); background:var(--accent); color:var(--accent-fg); }
  .elizawa-blue .eliza-badge { display:inline-block; min-width:18px; margin-left:7px; padding:1px 6px; border-radius:999px; background:var(--accent); color:var(--accent-fg); font-size:11px; font-weight:800; text-align:center; }
  .elizawa-blue .eliza-mod.on .eliza-badge { background:var(--accent-fg); color:var(--accent); }
  .elizawa-blue .eliza-status { margin:8px 2px 4px; min-height:18px; overflow-wrap:anywhere; }
  .elizawa-blue .eliza-bar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin:8px 0; }
  .elizawa-blue .eliza-chip { min-height:34px; padding:0 12px; font-size:12.5px; }
  .elizawa-blue .eliza-chip.on { border-color:var(--accent); color:var(--accent); background:var(--ok-bg); }
  .elizawa-blue .eliza-selbar { position:sticky; top:0; z-index:2; display:flex; flex-wrap:wrap; gap:8px; align-items:center; padding:8px 10px; margin:8px 0; border:1px solid var(--accent); border-radius:12px; background:var(--card); }
  .elizawa-blue .eliza-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; }
  .elizawa-blue .eliza-tile { border:1px solid var(--line2); border-radius:12px; padding:6px; background:var(--card); min-width:0; }
  .elizawa-blue .eliza-tile .eliza-preview { max-height:120px; }
  .elizawa-blue .eliza-tile .eliza-noprev { height:70px; font-size:11px; }
  .elizawa-blue .eliza-tile .eliza-play { width:26px; height:26px; font-size:11px; right:6px; bottom:6px; }
  .elizawa-blue .eliza-tname { font-size:10.5px; margin-top:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--muted); }
  .elizawa-blue .eliza-tilehead, .elizawa-blue .eliza-cardhead { display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:6px; }
  .elizawa-blue .eliza-check { width:20px; height:20px; accent-color:var(--accent); flex:0 0 auto; }
  .elizawa-blue .eliza-badges { display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end; }
  .elizawa-blue .eliza-saved, .elizawa-blue .eliza-new, .elizawa-blue .eliza-star { font-size:11px; font-weight:700; padding:2px 8px; border-radius:999px; }
  .elizawa-blue .eliza-saved { background:var(--ok-bg); color:var(--ok); border:1px solid var(--ok); }
  .elizawa-blue .eliza-new { color:var(--accent); border:1px solid var(--accent); }
  .elizawa-blue .eliza-star { color:#ffd76a; border:1px solid #ffd76a; background:rgba(255,215,106,.12); }
  .elizawa-blue .eliza-thumb { position:relative; cursor:pointer; }
  .elizawa-blue .eliza-preview { display:block; width:100%; max-height:260px; object-fit:contain; border-radius:12px; background:#020b17; }
  .elizawa-blue .eliza-noprev { display:flex; align-items:center; justify-content:center; height:96px; border-radius:12px; background:#020b17; color:var(--muted); font-size:13px; }
  .elizawa-blue .eliza-play { position:absolute; right:10px; bottom:10px; width:34px; height:34px; border-radius:50%; background:rgba(3,21,38,.78); border:1px solid var(--accent); color:var(--accent); display:flex; align-items:center; justify-content:center; font-size:14px; }
  .elizawa-blue .eliza-actions { display:flex; flex-wrap:wrap; gap:8px; margin-top:9px; }
  .elizawa-blue .eliza-field { display:block; margin:10px 0; }
  .elizawa-blue .eliza-field > span { display:block; margin-bottom:4px; }
  .elizawa-blue input[type=text], .elizawa-blue input[type=date], .elizawa-blue select, .elizawa-blue textarea { width:100%; }
  .elizawa-blue textarea { min-height:90px; border-radius:10px; border:1px solid var(--line2); background:#020b17; color:var(--fg); padding:8px; font:12px ui-monospace,monospace; }
  .elizawa-blue input[type=range] { width:100%; accent-color:var(--accent); }
  .elizawa-blue .eliza-tones, .elizawa-blue .eliza-emojis { display:flex; flex-wrap:wrap; gap:8px; margin:6px 0 2px; }
  .elizawa-blue .eliza-emojis button { min-width:44px; font-size:20px; padding:0 8px; }
  .elizawa-blue .eliza-emojis button.on { border-color:var(--accent); background:var(--ok-bg); }
  .elizawa-blue .eliza-tone::before { content:""; display:inline-block; width:12px; height:12px; border-radius:50%; margin-right:8px; vertical-align:-1px; background:var(--dot); box-shadow:0 0 8px var(--dot); }
  .elizawa-blue .eliza-tone.on { border-color:var(--accent); color:var(--accent); background:var(--ok-bg); }
  .elizawa-blue .eliza-tone-cielo { --dot:#7cd0ff; } .elizawa-blue .eliza-tone-oceano { --dot:#28a8ff; } .elizawa-blue .eliza-tone-medianoche { --dot:#4d7cff; } .elizawa-blue .eliza-tone-electrico { --dot:#00b3ff; }
  .elizawa-blue .eliza-wm-prev { display:block; width:min(240px,100%); aspect-ratio:1/1; border-radius:14px; border:1px solid var(--line2); margin:10px 0; background:#020b17; }
  .elizawa-blue .sec.danger { border-color:#ff5470; color:#ff9aab; }
  .elizawa-blue .eliza-tool { border:1px solid var(--line2); border-radius:14px; padding:12px; margin:10px 0; background:linear-gradient(145deg,var(--card),var(--bg)); }
  .elizawa-blue .eliza-tool h4 { margin:0 0 4px; color:var(--accent); font-size:14px; }
  .elizawa-blue .eliza-stats { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin-top:8px; }
  .elizawa-blue .eliza-stat { border:1px solid var(--line); border-radius:10px; padding:8px 10px; }
  .elizawa-blue .eliza-stat b { display:block; font-size:18px; color:var(--accent); }
  .elizawa-blue .eliza-stat span { font-size:11.5px; color:var(--muted); }
  .elizawa-blue .eliza-diag div { font-size:12.5px; padding:2px 0; }
  .elizawa-blue .eliza-diag .ok { color:var(--ok); } .elizawa-blue .eliza-diag .bad { color:#ff9aab; }
  .elizawa-blue .eliza-qbox { border:1px solid var(--accent); border-radius:14px; padding:12px; margin:10px 0; background:var(--card); box-shadow:0 0 22px var(--glow); }
  .elizawa-blue .eliza-qimg { display:block; width:min(220px,70%); aspect-ratio:1/1; object-fit:contain; margin:8px auto; border-radius:12px; background:repeating-conic-gradient(#0b2340 0% 25%, #061326 0% 50%) 50%/16px 16px; }
  .elizawa-blue .eliza-qbox audio { width:100%; margin-top:6px; }
  .eliza-viewer { position:fixed; inset:0; z-index:2147483000; background:rgba(2,8,18,.95); display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; padding:14px; }
  .eliza-viewer .vmedia { max-width:100%; max-height:66vh; border-radius:14px; box-shadow:0 0 40px rgba(40,168,255,.45); background:#000; }
  .eliza-viewer .vname { color:#91b5d5; font-size:12px; overflow-wrap:anywhere; text-align:center; }
  .eliza-viewer .vbar { display:flex; gap:8px; flex-wrap:wrap; justify-content:center; }
  .eliza-viewer button { min-height:44px; padding:0 16px; border-radius:12px; border:1px solid #2470ad; background:#0b2340; color:#eaf6ff; font-weight:700; font-size:14px; cursor:pointer; }
  .eliza-viewer button.vgo { background:#28a8ff; color:#031526; border:none; }
  .eliza-viewer button.vx { position:absolute; top:12px; right:12px; width:44px; padding:0; font-size:22px; border-radius:50%; }
  .elizawa-blue .eliza-watermark { position:relative; display:inline-block; padding:5px 9px; border:1px solid rgba(95,190,255,.55); border-radius:8px; color:#bde8ff; background:rgba(0,20,45,.72); font-size:11px; letter-spacing:1.5px; text-shadow:0 0 9px #159cff; }
  .elizawa-blue .eliza-widget { margin:12px 0 4px; padding:14px; border:1px solid var(--line2); border-radius:20px; background:linear-gradient(135deg,var(--card),var(--bg)); box-shadow:0 0 22px var(--glow); }
  .elizawa-blue .eliza-widget-top { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:8px; }
  .elizawa-blue .eliza-widget-num { font-size:34px; font-weight:900; line-height:1; color:var(--accent); text-shadow:0 0 14px var(--glow); }
  .elizawa-blue .eliza-appgrid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:18px 8px; padding:18px 4px 10px; }
  .elizawa-blue .eliza-app { all:unset; box-sizing:border-box; display:flex; flex-direction:column; align-items:center; gap:7px; cursor:pointer; min-width:0; -webkit-tap-highlight-color:transparent; }
  .elizawa-blue .eliza-icon { position:relative; width:62px; height:62px; border-radius:18px; display:flex; align-items:center; justify-content:center; font-size:30px; box-shadow:0 8px 18px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.35); transition:transform .12s ease; }
  .elizawa-blue .eliza-app:active .eliza-icon { transform:scale(.9); }
  .elizawa-blue .eliza-app:focus-visible .eliza-icon { outline:2px solid #fff; outline-offset:2px; }
  .elizawa-blue .eliza-applabel { font-size:11.5px; font-weight:700; color:var(--fg); text-align:center; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .elizawa-blue .eliza-appbadge { position:absolute; top:-6px; right:-6px; min-width:20px; padding:1px 6px; border-radius:999px; background:#ff4d6d; color:#fff; font-size:11px; font-weight:800; text-align:center; border:2px solid var(--bg); box-sizing:border-box; }
  .elizawa-blue .eliza-apphead { display:flex; align-items:center; gap:12px; margin:12px 0 2px; }
  .elizawa-blue .eliza-back { min-height:40px; padding:0 14px; }
  .elizawa-blue .eliza-apptitle { font-size:17px; font-weight:800; color:var(--accent); text-shadow:0 0 12px var(--glow); }
  .elizawa-blue .eliza-appwin.slide { animation:elizaSlide .26s ease both; }
  .elizawa-blue .eliza-inline { display:block; width:100%; max-height:300px; border-radius:12px; background:#000; }
  .elizawa-blue .eliza-thumb.playing { cursor:default; }
  @keyframes elizaSlide { from { opacity:0; transform:translateX(26px); } to { opacity:1; transform:translateX(0); } }
  .dcpi-bar { display:flex; align-items:center; gap:8px; width:calc(100% - 24px); margin:8px 12px 0; padding:7px 12px; min-height:36px; box-sizing:border-box; border:1px solid var(--line2); border-radius:12px; background:var(--card); color:var(--fg); font:inherit; font-size:12.5px; text-align:left; cursor:pointer; }
  .dcpi-dot { width:10px; height:10px; flex:0 0 auto; border-radius:50%; background:var(--no); }
  .dcpi-dot.online { background:var(--ok); box-shadow:0 0 8px var(--ok); } .dcpi-dot.offline { background:var(--warn); } .dcpi-dot.error { background:var(--err); } .dcpi-dot.syncing { animation:dcpiPulse 1s ease-in-out infinite; }
  .dcpi-barver { margin-left:auto; color:var(--muted); white-space:nowrap; }
  .dcpi-banner { display:flex; align-items:center; gap:10px; margin:8px 12px 0; padding:9px 12px; border:1px solid var(--accent); border-radius:12px; background:var(--ok-bg); font-size:12.5px; }
  .dcpi-banner.required { border-color:var(--err); background:rgba(255,84,112,.14); }
  .dcpi-banner span { flex:1; overflow-wrap:anywhere; }
  .dcpi-banner button { min-height:32px; padding:0 10px; font-size:12px; }
  .dcpi-gate { margin:12px; padding:24px 18px; text-align:center; border:1px solid var(--line2); border-radius:20px; background:linear-gradient(145deg,var(--card),var(--bg)); box-shadow:0 0 30px var(--glow); }
  .dcpi-gate-icon { font-size:46px; line-height:1; margin-bottom:8px; }
  .dcpi-gate h3 { display:block; width:100%; margin:0 0 10px; text-align:center; font-size:20px; color:var(--accent); text-shadow:0 0 12px var(--glow); }
  .dcpi-gate-msg { margin:0 0 14px; font-size:15px; line-height:1.45; white-space:pre-wrap; overflow-wrap:anywhere; user-select:text; -webkit-user-select:text; }
  .dcpi-gate-meta { margin:6px 0 14px; font-size:12px; }
  .dcpi-gate .eliza-actions { justify-content:center; }
  .panel.dcpi-locked > :not(header):not(.dcpi-bar):not(.dcpi-gate) { display:none !important; }
  .dcpi-row { display:flex; justify-content:space-between; gap:12px; padding:4px 0; font-size:13px; }
  .dcpi-row > span:last-child { text-align:right; overflow-wrap:anywhere; }
  .dcpi-quote { margin:8px 0; padding:8px 12px; border-left:3px solid var(--accent); background:rgba(0,0,0,.25); border-radius:8px; white-space:pre-wrap; overflow-wrap:anywhere; font-size:13px; user-select:text; -webkit-user-select:text; }
  .dcpi-chip { all:unset; box-sizing:border-box; display:flex; align-items:center; gap:8px; margin-top:8px; padding:6px 10px; border:1px solid var(--line2); border-radius:999px; font-size:12px; color:var(--fg); cursor:pointer; }
  .dcpi-ok { color:var(--ok); } .dcpi-bad { color:var(--err); } .dcpi-warn { color:var(--warn); }
  @keyframes dcpiPulse { 0%,100% { opacity:1; } 50% { opacity:.25; } }
  .overlay.anime-fade .panel { transition: background-color .6s ease, box-shadow .6s ease; } /* solo tras usar un fondo anime: sin cambios para quien no lo use */
  .anime-video { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; z-index:0; opacity:var(--anime-op,1); pointer-events:none; display:none; }
  .anime-layer { position:absolute; inset:0; z-index:0; pointer-events:none; opacity:0; background-size:cover; background-repeat:no-repeat; background-position:center 55%; transition:opacity .7s ease; will-change:opacity; }
  .anime-layer.on { opacity:var(--anime-op,1); }
  .overlay.anime-on { background:rgba(4,6,16,.30); }
  .overlay.anime-on > .panel { position:relative; z-index:1; }
  .overlay.anime-on .panel.anime-on { --bg:rgba(7,9,22,.46); --card:rgba(10,14,34,.62); --line:rgba(255,255,255,.20); --line2:rgba(255,255,255,.34); --fg:#ffffff; --muted:#f0f3ff;
    --accent:var(--anime-accent,#7cd0ff); --glow:var(--anime-glow,rgba(124,208,255,.4)); --ok:var(--anime-accent,#7cd0ff); --ok-bg:rgba(255,255,255,.16); --accent-fg:#0a0d1f;
    background-color:rgba(7,9,22,.27); border-color:rgba(255,255,255,.26); box-shadow:0 0 0 1px rgba(255,255,255,.14), 0 20px 60px rgba(0,0,0,.45); text-shadow:0 1px 3px rgba(0,0,0,.5); }
  .overlay.anime-on .panel.anime-on:not(.anime-glass) { --bg:rgba(7,9,22,.80); --card:rgba(10,14,34,.88); background-color:rgba(7,9,22,.72); }
  .overlay.anime-on .panel.anime-on nav.tabs { background:rgba(8,10,26,.74); } /* barra fija: el contenido que pasa por debajo no debe transparentarse */
  .overlay.anime-on .panel.anime-on header { background:rgba(8,10,26,.5); border-bottom:1px solid rgba(255,255,255,.16); }
  .overlay.anime-on .panel.anime-glass :is(header, nav.tabs, section, details, .eliza-card, .eliza-tool, .eliza-widget, .eliza-hero, .eliza-tile, .eliza-qbox, .dcpi-bar, .dcpi-banner, .dcpi-gate, .eliza-selbar) { -webkit-backdrop-filter:blur(var(--anime-blur,14px)) saturate(1.35); backdrop-filter:blur(var(--anime-blur,14px)) saturate(1.35); }
  .overlay.anime-on .panel.anime-on :is(input[type=text], input[type=date], select, textarea) { background:rgba(0,0,0,.42); border-color:rgba(255,255,255,.28); color:#fff; }
  .overlay.anime-on .panel.anime-on .sec { background:rgba(6,9,26,.58); border-color:rgba(255,255,255,.36); color:#fff; }
  .overlay.anime-on .panel.anime-on .sec:hover:not(:disabled) { background:rgba(40,48,96,.72); }
  .overlay.anime-on .panel.anime-on .tabs button:not(.on) { background:rgba(6,9,26,.55); border-color:rgba(255,255,255,.30); color:#fff; }
  .promo-banner { margin:8px 0; border:1px solid var(--line2); border-radius:14px; overflow:hidden; background:rgba(0,0,0,.2); max-height:180px; }
  .promo-banner img,.promo-banner video { display:block; width:100%; max-height:180px; object-fit:cover; }
  .tab-menu-toggle { display:none; min-height:42px; min-width:46px; margin:8px 0; border:1px solid var(--line2); border-radius:12px; background:var(--card); color:var(--fg); font-size:24px; align-items:center; justify-content:center; }
  .tab-menu-panel { position:sticky; top:65px; z-index:9; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; padding:10px; margin:8px 0; border:1px solid var(--line2); border-radius:14px; background:rgba(5,15,30,.94); box-shadow:0 12px 28px rgba(0,0,0,.35); }
  .panel.tabs-bottom { display:flex; flex-direction:column; }
  .panel.tabs-bottom > nav.tabs { order:20; position:sticky; bottom:0; top:auto; margin-top:auto; border-top:1px solid var(--line); border-bottom:0; }
  .panel.tabs-menu .tab-menu-toggle { display:inline-flex; }
  .eliza-accordion-head { width:100%; display:flex; align-items:center; justify-content:space-between; gap:12px; padding:8px 2px; border:0; background:transparent; color:var(--fg); text-align:left; font-weight:800; }
  .eliza-accordion-head[aria-expanded="true"] .eliza-chevron { transform:rotate(180deg); }
  .eliza-chevron { color:var(--accent); font-size:20px; transition:transform .18s; }
  .eliza-accordion-body { padding-top:8px; }
  .panel.glass-clear :is(header,nav.tabs,section,details,.eliza-card,.eliza-tool,.eliza-widget,.eliza-hero,.eliza-tile,.eliza-qbox,.eliza-selbar,.tabs button,.sec,.act,.summary) { background-color:rgba(255,255,255,.075); border-color:rgba(255,255,255,.25); backdrop-filter:blur(var(--anime-blur,14px)) saturate(1.4); -webkit-backdrop-filter:blur(var(--anime-blur,14px)) saturate(1.4); }
  .panel.glass-crystal :is(header,nav.tabs,section,details,.eliza-card,.eliza-tool,.eliza-widget,.eliza-hero,.eliza-tile,.eliza-qbox,.eliza-selbar,.tabs button,.sec,.act,.summary) { background:linear-gradient(135deg,rgba(255,255,255,.23),rgba(255,255,255,.045)); border-color:rgba(255,255,255,.38); backdrop-filter:blur(calc(var(--anime-blur,14px) + 4px)) saturate(1.6); -webkit-backdrop-filter:blur(calc(var(--anime-blur,14px) + 4px)) saturate(1.6); box-shadow:inset 0 1px rgba(255,255,255,.25),0 10px 28px rgba(0,0,0,.2); }
  .panel.glass-clear .eliza-tool,.panel.glass-clear .eliza-card,.panel.glass-clear .eliza-hero,.panel.glass-clear section { background:rgba(255,255,255,.07); border-color:rgba(255,255,255,.26); }
  .panel.glass-crystal .eliza-tool,.panel.glass-crystal .eliza-card,.panel.glass-crystal .eliza-hero,.panel.glass-crystal section { background:linear-gradient(135deg,rgba(255,255,255,.22),rgba(255,255,255,.045)); border-color:rgba(255,255,255,.38); box-shadow:inset 0 1px rgba(255,255,255,.28),0 10px 28px rgba(0,0,0,.18); }
  .anime-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(112px,1fr)); gap:10px; margin:10px 0; }
  .anime-thumb { all:unset; box-sizing:border-box; display:flex; flex-direction:column; gap:6px; padding:6px; border:2px solid var(--line2); border-radius:14px; background:var(--card); cursor:pointer; text-align:center; -webkit-tap-highlight-color:transparent; }
  .anime-thumb.sel { border-color:var(--accent); box-shadow:0 0 14px var(--glow); }
  .anime-thumb:focus-visible { outline:2px solid #fff; outline-offset:2px; }
  .anime-prev { display:block; width:100%; aspect-ratio:9/14; border-radius:10px; background-size:cover; background-repeat:no-repeat; background-color:#0b1230; }
  .anime-name { font-size:11.5px; font-weight:700; line-height:1.2; color:var(--fg); }
  .dcpi-notice { margin:10px 0 8px; padding:12px 14px; border:1px solid var(--line2); border-left:4px solid var(--warn); border-radius:12px; background:rgba(0,0,0,.22); }
  .dcpi-notice h5 { margin:0 0 6px; font-size:14px; color:var(--warn); }
  .dcpi-notice p { margin:0 0 8px; font-size:13px; line-height:1.45; overflow-wrap:anywhere; }
  .dcpi-notice p:last-child { margin-bottom:0; }
  @keyframes elizaRise { from { opacity:0; transform:translateY(12px) perspective(500px) rotateX(5deg); } to { opacity:1; transform:translateY(0) perspective(500px) rotateX(0); } }
  @keyframes elizaBeat { 0%,100% { transform:scale(1); } 12% { transform:scale(1.14); } 24% { transform:scale(1); } 36% { transform:scale(1.1); } 48% { transform:scale(1); } }
  `;
  WAAS.elizaCSS = ELIZA_CSS;

  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (k === "class") el.className = v;
        else if (k === "style") el.style.cssText = v;
        else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
        else if (k in el) el[k] = v;
        else el.setAttribute(k, v);
      }
    }
    for (const c of children.flat()) if (c != null) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }

  function attachStyles(root) {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS + ELIZA_CSS);
      root.adoptedStyleSheets = [sheet];
    } catch (e) {
      log("warn", "ui:estilos-fallback", e);
      root.append(h("style", { textContent: CSS + ELIZA_CSS }));
    }
  }

  function download(blob, name) {
    const a = h("a", { href: URL.createObjectURL(blob), download: name });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  async function saveLog() {
    const stored = await WAAS.getStoredLog();
    const entries = stored && stored.length ? stored : WAAS.entries;
    const content = JSON.stringify({ exportado: new Date().toISOString(), version: WAAS.VERSION, ua: navigator.userAgent, entradas: entries }, null, 1);
    const blob = new Blob([content], { type: "application/json" });
    const name = "registro-stickers-con-sonido-" + new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19) + ".json";
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: "Registro JSON", accept: { "application/json": [".json"] } }] });
        const w = await handle.createWritable();
        await w.write(blob);
        await w.close();
        log("info", "registro:guardado", { nombre: handle.name, entradas: entries.length });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
        log("warn", "registro:selector-fallo", e);
      }
    }
    download(blob, name);
    log("info", "registro:descargado", { nombre: name, entradas: entries.length });
  }
  WAAS.saveLog = saveLog;

  const fmtT = (t) => (t >= 60 ? Math.floor(t / 60) + ":" + (t % 60).toFixed(2).padStart(5, "0") : t.toFixed(2) + " s");
  const fmtB = (b) => (b >= 1e6 ? (b / 1e6).toFixed(2) + " MB" : Math.round(b / 1000) + " KB");
  const isDark = () => {
    try {
      return document.body.classList.contains("dark") || document.documentElement.classList.contains("dark") ||
        matchMedia("(prefers-color-scheme: dark)").matches;
    } catch (e) { return false; }
  };
  const store = {
    get(k, def) { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } },
  };
  const baseName = (f) => (f && f.name.replace(/\.[^.]+$/, "")) || "sticker";

  // ---- ElizaWA: ajustes guardados, registro de módulos y marca de agua real
  const ELIZA_KEY = "waas-eliza";
  const ELIZA_TONES = { cielo: "Cielo", oceano: "Océano", medianoche: "Medianoche", electrico: "Eléctrico" };
  const WM_POS = [["br", "Abajo a la derecha"], ["bl", "Abajo a la izquierda"], ["tr", "Arriba a la derecha"], ["tl", "Arriba a la izquierda"]];
  const WM_COLORS = { hielo: ["#d6f0ff", "#159cff", "Hielo"], cielo: ["#8fd0ff", "#0a84ff", "Cielo"], blanco: ["#ffffff", "#5fbeff", "Blanco"], rosa: ["#ffd1ec", "#ff5db1", "Rosa"] };
  const ELIZA_EMOJIS = ["💙", "🦋", "🌊", "✨", "🐬", "🌙", "⭐", "🫶"];
  const ELIZA_FRASES = ["Tú eres mi color favorito", "Contigo todo es más azul", "Mi lugar favorito eres tú", "Gracias por existir", "Eres mi casualidad favorita", "Siempre tú 💙"];
  const clampN = (v, a, b, d) => { v = +v; return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
  const sanitizeEliza = (s) => {
    s = s && typeof s === "object" ? s : {};
    const wm = s.wm && typeof s.wm === "object" ? s.wm : {};
    const av = s.avatar && typeof s.avatar === "object" ? s.avatar : {};
    const au = s.auto && typeof s.auto === "object" ? s.auto : {};
    const foto = typeof av.foto === "string" && av.foto.length < 60000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(av.foto) ? av.foto : "";
    const emoji = typeof av.emoji === "string" && av.emoji.trim() ? Array.from(av.emoji.trim()).slice(0, 4).join("") : "💙";
    return {
      nombre: typeof s.nombre === "string" ? s.nombre.slice(0, 24) : "Eliza",
      dedicatoria: typeof s.dedicatoria === "string" ? s.dedicatoria.slice(0, 140) : "",
      tono: ELIZA_TONES[s.tono] ? s.tono : "oceano",
      avatar: { tipo: av.tipo === "foto" && foto ? "foto" : "emoji", emoji, foto },
      aniversario: typeof s.aniversario === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.aniversario) ? s.aniversario : "",
      auto: { on: au.on === true, min: [2, 5, 15, 30].includes(+au.min) ? +au.min : 5 },
      vista: s.vista === "rejilla" ? "rejilla" : "tarjetas",
      modulo: typeof s.modulo === "string" ? s.modulo.slice(0, 24) : "estados",
      fav: Array.isArray(s.fav) ? s.fav.filter((x) => typeof x === "string").slice(0, 500) : [],
      anime: WAAS.anime ? WAAS.anime.sanitize(s.anime) : { fondo: "original", intensidad: 100, cristal: true, blur: 14 },
      ui: (() => {
        const u = s.ui && typeof s.ui === "object" ? s.ui : {};
        const safeUrl = (v) => typeof v === "string" && /^https:\/\//i.test(v) && v.length < 2048 && v.indexOf("\\") < 0 && v.indexOf("\"") < 0 && v.indexOf(" ") < 0 ? v : "";
        const tabs = {};
        if (u.tabs && typeof u.tabs === "object") Object.keys(u.tabs).slice(0, 12).forEach((k) => { const v = u.tabs[k]; if (v && typeof v === "object") tabs[k] = { url: safeUrl(v.url), kind: v.kind === "video" ? "video" : "image", fit: ["cover","contain","fill"].includes(v.fit) ? v.fit : "cover", pos: typeof v.pos === "string" && /^(\d{1,3})%\s+(\d{1,3})%$/.test(v.pos) ? v.pos : "50% 50%" }; });
        return { nav: ["top", "bottom", "menu"].includes(u.nav) ? u.nav : "top",
          glass: ["soft", "clear", "crystal"].includes(u.glass) ? u.glass : "soft",
          accent: /^#[0-9a-f]{6}$/i.test(u.accent || "") ? u.accent : "#28a8ff",
          accent2: /^#[0-9a-f]{6}$/i.test(u.accent2 || "") ? u.accent2 : "#a855f7",
          wallpaper: safeUrl(u.wallpaper), wallpaperKind: u.wallpaperKind === "video" ? "video" : "image",
          wallpaperFit: ["cover","contain","fill"].includes(u.wallpaperFit) ? u.wallpaperFit : "cover",
          wallpaperPos: typeof u.wallpaperPos === "string" && /^(\d{1,3})%\s+(\d{1,3})%$/.test(u.wallpaperPos) ? u.wallpaperPos : "50% 50%",
          wallpaperSound: u.wallpaperSound === true, bannerUrl: safeUrl(u.bannerUrl), bannerKind: u.bannerKind === "video" ? "video" : "image", bannerSound: u.bannerSound === true, tabs };
      })(),
      wm: {
        on: wm.on === true,
        text: typeof wm.text === "string" ? wm.text.slice(0, 28) : "DCPI · ElizaWA",
        pos: WM_POS.some((p) => p[0] === wm.pos) ? wm.pos : "br",
        color: WM_COLORS[wm.color] ? wm.color : "hielo",
        tam: clampN(wm.tam, 4, 10, 6),
        op: clampN(wm.op, 0.4, 1, 1),
      },
    };
  };
  const elizaState = sanitizeEliza(store.get(ELIZA_KEY, {}));
  const saveEliza = () => store.set(ELIZA_KEY, elizaState);
  // Sustituye los ajustes EN SITIO (otros módulos guardan una referencia a este objeto).
  const replaceEliza = (obj) => { const n = sanitizeEliza(obj); Object.keys(elizaState).forEach((k) => delete elizaState[k]); Object.assign(elizaState, n); saveEliza(); };

  // Registro de módulos: cada módulo es { id, icon, title, order, build(ctx) -> { el, show?, onStatuses?, onArchive?, onSettings?, badge? } }.
  const ELIZA_MODULES = [];
  WAAS.eliza = {
    register(def) {
      if (def && def.id && typeof def.build === "function" && !ELIZA_MODULES.some((m) => m.id === def.id)) ELIZA_MODULES.push(def);
      return WAAS.eliza;
    },
    list: () => ELIZA_MODULES.map((m) => m.id),
  };

  // Dibuja la marca sobre un lienzo (2D u OffscreenCanvas). Convert.js la llama en cada cuadro del sticker.
  function drawWatermark(ctx, w, hgt, force) {
    const wm = elizaState.wm;
    const text = String(wm.text || "").trim();
    if (!text || !(wm.on || force)) return;
    const col = WM_COLORS[wm.color] || WM_COLORS.hielo;
    ctx.save();
    try {
      ctx.globalAlpha = wm.op;
      const font = (n) => "700 " + n + "px system-ui, 'Segoe UI', Roboto, sans-serif";
      let fs = Math.max(10, Math.round(w * wm.tam / 100));
      ctx.font = font(fs);
      let tw = ctx.measureText(text).width;
      while (tw > w * 0.8 && fs > 8) { fs -= 1; ctx.font = font(fs); tw = ctx.measureText(text).width; }
      const padX = Math.round(fs * 0.7), padY = Math.round(fs * 0.45), m = Math.round(w * 0.04);
      const bw = Math.round(tw + padX * 2), bh = Math.round(fs + padY * 2);
      const x = wm.pos === "bl" || wm.pos === "tl" ? m : w - m - bw;
      const y = wm.pos === "tl" || wm.pos === "tr" ? m : hgt - m - bh;
      const r = Math.round(bh / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + bw, y, x + bw, y + bh, r);
      ctx.arcTo(x + bw, y + bh, x, y + bh, r);
      ctx.arcTo(x, y + bh, x, y, r);
      ctx.arcTo(x, y, x + bw, y, r);
      ctx.closePath();
      ctx.fillStyle = "rgba(3,21,38,0.62)"; ctx.fill();
      ctx.lineWidth = Math.max(1, Math.round(fs * 0.08)); ctx.strokeStyle = col[1]; ctx.stroke();
      ctx.shadowColor = col[1]; ctx.shadowBlur = Math.round(fs * 0.45);
      ctx.fillStyle = col[0]; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillText(text, x + padX, y + bh / 2 + 1);
    } finally { ctx.restore(); }
  }
  WAAS.watermark = { draw: drawWatermark, get enabled() { return !!(elizaState.wm.on && String(elizaState.wm.text || "").trim()); } };

  function mount() {
    if (document.getElementById("waas-root")) return;
    const host = h("div", { id: "waas-root" });
    document.body.append(host);
    const root = host.attachShadow({ mode: "open" });
    attachStyles(root);

    // Estado compartido: solo puede haber una operación a la vez en todo el panel.
    const G = { busy: false, forms: [], refreshTabs: () => {} };
    const setBusy = (b) => { G.busy = b; G.forms.forEach((f) => f.refresh()); G.refreshTabs(); };
    const run = async (name, fn) => {
      const ac = new AbortController();
      G.abort = ac;
      setBusy(true);
      try { return await WAAS.run(name, () => fn(ac.signal)); } finally { G.abort = null; setBusy(false); }
    };

    // ============================================================ línea de tiempo con asas
    // kind "video": muestra el video y salta al cuadro donde quedan las asas.
    // kind "audio": muestra la forma de onda; el reproductor queda oculto.
    function makeTrimmer(kind, hint) {
      const isVideo = kind === "video";
      const media = isVideo ? h("video", { playsInline: true, preload: "auto" }) : h("audio", { preload: "auto" });
      const wave = isVideo ? null : h("canvas");
      const selBar = h("div", { class: "sel" });
      const hS = h("div", { class: "handle", title: "Inicio del tramo (arrastra)" });
      const hE = h("div", { class: "handle", title: "Fin del tramo (arrastra)" });
      const ph = h("div", { class: "ph" });
      const track = h("div", { class: "track" + (isVideo ? "" : " audio"), title: "Haz clic o arrastra para moverte" }, wave, selBar, ph, hS, hE);
      const tLeft = h("span"), tRight = h("span");
      const playSegBtn = h("button", { class: "sec", textContent: "▶ Tramo" });
      const playCurBtn = h("button", { class: "sec", textContent: "▶ Desde el cursor" });
      const playEndBtn = h("button", { class: "sec", textContent: "▶ Final del tramo" });
      const curLbl = h("span", { class: "muted grow", style: "text-align:right" });
      const startNum = h("input", { type: "number", min: 0, step: 0.01 });
      const endNum = h("input", { type: "number", min: 0, step: 0.01 });
      const startCur = h("button", { class: "sec", textContent: "⤓ cursor", title: "Usar la posición del cursor como inicio" });
      const endCur = h("button", { class: "sec", textContent: "⤓ cursor", title: "Usar la posición del cursor como fin" });
      const lenLbl = h("span", { class: "muted" });
      const t = { start: 0, end: 0, playhead: 0, stopAt: null, dur: 0, offset: 0, url: null, peaks: null, peakMax: 1, muted: false };
      const listeners = new Set();
      const emit = () => listeners.forEach((fn) => fn());
      const mkStep = (txt, title, fn) => h("button", { class: "sec icon", textContent: txt, title, onclick: fn });
      const el = h("div", null,
        isVideo ? media : null, track, h("div", { class: "times" }, tLeft, tRight),
        h("div", { class: "row" }, playSegBtn, playCurBtn, playEndBtn, curLbl),
        h("div", { class: "trim" },
          h("span", null, "Inicio"),
          h("span", { class: "row", style: "margin:0" }, mkStep("−", "Un cuadro antes", () => setStart(t.start - FRAME)), startNum, mkStep("+", "Un cuadro después", () => setStart(t.start + FRAME))),
          h("span", { class: "row", style: "margin:0" }, startCur),
          h("span", null, "Fin"),
          h("span", { class: "row", style: "margin:0" }, mkStep("−", "Un cuadro antes", () => setEnd(t.end - FRAME)), endNum, mkStep("+", "Un cuadro después", () => setEnd(t.end + FRAME))),
          h("span", { class: "row", style: "margin:0" }, endCur, lenLbl)),
        hint ? h("div", { class: "muted", style: "margin-top:6px" }, hint) : null);

      const layout = () => {
        const d = t.dur || 1;
        const pct = (x) => Math.max(0, Math.min(100, (x / d) * 100)) + "%";
        selBar.style.left = pct(t.start);
        selBar.style.width = Math.max(0, ((t.end - t.start) / d) * 100) + "%";
        hS.style.left = pct(t.start);
        hE.style.left = pct(t.end);
        ph.style.left = pct(t.playhead);
        tLeft.textContent = "0 s";
        tRight.textContent = fmtT(t.dur);
        curLbl.textContent = "cursor " + fmtT(t.playhead);
        if (root.activeElement !== startNum) startNum.value = t.start.toFixed(2);
        if (root.activeElement !== endNum) endNum.value = t.end.toFixed(2);
        lenLbl.textContent = "duración " + fmtT(t.end - t.start);
      };

      const drawWave = () => {
        if (!wave) return;
        const w = track.clientWidth, hh = track.clientHeight;
        if (!w) return;
        const dpr = window.devicePixelRatio || 1;
        wave.width = Math.round(w * dpr); wave.height = Math.round(hh * dpr);
        const ctx = wave.getContext("2d");
        ctx.clearRect(0, 0, wave.width, wave.height);
        if (!t.peaks) return;
        ctx.fillStyle = getComputedStyle(track).getPropertyValue("--muted").trim() || "#667781";
        const n = t.peaks.length, cols = wave.width, mid = wave.height / 2, norm = 1 / (t.peakMax || 1);
        for (let x = 0; x < cols; x++) {
          const a = Math.floor((x / cols) * n), b = Math.max(a + 1, Math.floor(((x + 1) / cols) * n));
          let p = 0;
          for (let i = a; i < b && i < n; i++) if (t.peaks[i] > p) p = t.peaks[i];
          const hgt = Math.max(1, p * norm * (wave.height - 4));
          ctx.fillRect(x, mid - hgt / 2, 1, hgt);
        }
      };
      if (wave && typeof ResizeObserver !== "undefined") new ResizeObserver(drawWave).observe(track);

      // Saltos encadenados: el siguiente se pide cuando terminó el anterior (arrastre fluido).
      let seeking = false, pendingSeek = null;
      const seekTo = (x) => { pendingSeek = x; if (!seeking) doSeek(); };
      const doSeek = () => {
        if (pendingSeek == null) return;
        const x = pendingSeek; pendingSeek = null; seeking = true;
        t.playhead = x;
        media.currentTime = t.offset + x;
        layout();
      };
      media.addEventListener("seeked", () => { seeking = false; if (pendingSeek != null) doSeek(); });

      const changed = () => { layout(); emit(); };
      const setStart = (x, seek = true) => {
        if (!t.dur) return;
        t.start = Math.max(0, Math.min(x, t.end - MIN_LEN));
        changed();
        if (seek) { stop(); seekTo(t.start); }
      };
      const setEnd = (x, seek = true) => {
        if (!t.dur) return;
        t.end = Math.min(t.dur, Math.max(x, t.start + MIN_LEN));
        changed();
        if (seek) { stop(); seekTo(Math.max(t.start, t.end - FRAME)); }
      };

      const tAt = (ev) => {
        const r = track.getBoundingClientRect();
        return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * t.dur;
      };
      let drag = null;
      track.addEventListener("pointerdown", (ev) => {
        if (!t.dur || G.busy) return;
        drag = ev.target === hS ? "s" : ev.target === hE ? "e" : "p";
        track.setPointerCapture(ev.pointerId);
        stop();
        applyDrag(ev);
      });
      track.addEventListener("pointermove", (ev) => { if (drag) applyDrag(ev); });
      const endDrag = () => { drag = null; };
      track.addEventListener("pointerup", endDrag);
      track.addEventListener("pointercancel", endDrag);
      const applyDrag = (ev) => {
        const x = tAt(ev);
        if (drag === "s") setStart(x);
        else if (drag === "e") setEnd(x);
        else seekTo(x);
      };
      startNum.addEventListener("change", () => setStart(+startNum.value || 0));
      endNum.addEventListener("change", () => setEnd(+endNum.value || 0));
      startCur.addEventListener("click", () => setStart(t.playhead));
      endCur.addEventListener("click", () => setEnd(t.playhead));

      let raf = 0;
      const tick = () => {
        t.playhead = Math.max(0, media.currentTime - t.offset);
        layout();
        if (t.stopAt != null && media.currentTime >= t.offset + t.stopAt) { stop(); return; }
        if (!media.paused) raf = requestAnimationFrame(tick);
      };
      function stop() {
        cancelAnimationFrame(raf);
        if (!media.paused) media.pause();
        t.stopAt = null;
      }
      const play = (from, to, muted = t.muted) => {
        stop();
        t.stopAt = to;
        media.muted = muted;
        seeking = false; pendingSeek = null;
        media.currentTime = t.offset + from;
        return media.play().then(() => { raf = requestAnimationFrame(tick); }).catch((e) => log("warn", "ui:reproducir", e));
      };
      const toggleRange = (from, to) => { if (!media.paused) stop(); else play(from, to); };
      playSegBtn.addEventListener("click", () => toggleRange(t.start, t.end));
      playCurBtn.addEventListener("click", () => toggleRange(t.playhead >= t.start && t.playhead < t.end - 0.1 ? t.playhead : t.start, t.end));
      playEndBtn.addEventListener("click", () => toggleRange(Math.max(t.start, t.end - 2), t.end));

      const load = (file, { duration, offset = 0, peaks = null, peakMax = 1 }) => {
        stop();
        if (t.url) URL.revokeObjectURL(t.url);
        t.url = URL.createObjectURL(file);
        Object.assign(t, { dur: duration, offset, start: 0, end: Math.min(duration, DEFAULT_LEN), playhead: 0, peaks, peakMax });
        media.addEventListener("loadeddata", () => seekTo(0), { once: true });
        media.src = t.url;
        changed();
        requestAnimationFrame(drawWave);
      };
      const clear = () => {
        stop();
        if (t.url) URL.revokeObjectURL(t.url);
        t.url = null;
        media.removeAttribute("src");
        Object.assign(t, { dur: 0, start: 0, end: 0, playhead: 0, peaks: null });
        changed();
        drawWave();
      };

      layout();
      return {
        el, media, load, clear, stop, play, layout, drawWave,
        onChange: (fn) => listeners.add(fn),
        setMuted: (m) => { t.muted = m; media.muted = m; },
        get loaded() { return t.dur > 0; },
        get start() { return t.start; },
        get end() { return t.end; },
        get len() { return t.end - t.start; },
        get key() { return t.start.toFixed(3) + "-" + t.end.toFixed(3); },
      };
    }

    // ============================================================ secciones comunes
    const section = (n, title, ...body) => h("section", { class: "off" }, h("h3", null, h("span", { class: "n" }, String(n)), title), ...body);

    // Selector de archivo: botón + texto de estado.
    function makePicker(label, accept, hint) {
      const input = h("input", { type: "file", accept, style: "display:none" });
      const btn = h("button", { class: "act", textContent: label });
      const info = h("span", { class: "muted" }, hint);
      btn.addEventListener("click", () => input.click());
      return {
        el: h("div", { class: "row" }, btn, info, input), btn, info,
        onPick: (fn) => input.addEventListener("change", () => {
          const f = input.files && input.files[0];
          input.value = "";
          if (f) fn(f);
        }),
      };
    }

    // Sección de audio aparte (pestañas 2 y 3): archivo + tramo con forma de onda.
    function makeAudioSource(onChange) {
      const picker = makePicker("Elegir audio…", "audio/*,video/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac,.mp4,.mov,.webm",
        "MP3, M4A, OGG, WAV… o un video del que tomar el sonido.");
      const trimmer = makeTrimmer("audio", "Elige de dónde a dónde suena. Arrastra las asas o escribe los segundos.");
      const wrap = h("div", { style: "display:none" }, trimmer.el);
      const s = { file: null };
      const pick = async (f) => {
        picker.info.textContent = "Leyendo " + f.name + "…";
        await run("audio", async () => {
          try {
            const a = await WAAS.probeAudio(f);
            s.file = f;
            trimmer.load(f, { duration: a.duration, peaks: a.peaks, peakMax: a.peakMax });
            wrap.style.display = "";
            picker.info.textContent = `${f.name} · ${fmtT(a.duration)}${a.peakMax < 0.001 ? " · parece no tener sonido" : ""}`;
            log("info", "ui:audio-elegido", { nombre: f.name, tipo: f.type, bytes: f.size, duracion: a.duration, canales: a.channels, pico: +a.peakMax.toFixed(4) });
          } catch (e) {
            log("error", "ui:audio-error", e);
            picker.info.textContent = "No se pudo leer: " + e.message;
            s.file = null;
            trimmer.clear();
            wrap.style.display = "none";
          }
        });
        onChange();
      };
      picker.onPick(pick);
      trimmer.onChange(onChange);
      return {
        els: [picker.el, wrap], trimmer, picker, load: pick,
        get ready() { return !!s.file && trimmer.loaded; },
        get params() { return s.file ? { file: s.file, start: trimmer.start, dur: trimmer.len } : null; },
        get key() { return s.file ? s.file.name + s.file.size + "|" + trimmer.key : ""; },
      };
    }

    // Formato: encuadre + (opcional) tabla de resolución × fps.
    // getParams() devuelve { visual, audio, fit } o null si faltan datos.
    function makeFormat({ getParams, grid = true, sync = true, still = false, extras = [] }) {
      const f = { mode: "ajustar", an: null, anKey: null, sel: null };
      const segAjustar = h("button", { textContent: "Ajustar (bordes transparentes)", class: "on" });
      const segRecortar = h("button", { textContent: "Recortar (llenar el cuadro)" });
      const calcBtn = h("button", { class: "act", textContent: "Calcular opciones" });
      const calcInfo = h("span", { class: "muted" });
      const staleLbl = h("div", { class: "stale", style: "display:none" }, "Algo cambió: vuelve a calcular las opciones.");
      // Barra propia del cálculo (la de "Crear y enviar" es solo para crear).
      const calcBarIn = h("div");
      const calcBar = h("div", { class: "bar", style: "display:none" }, calcBarIn);
      const gridHost = h("div");
      const selLbl = h("div", { class: "row", style: "font-weight:600" });
      const legend = h("div", { class: "legend" },
        h("span", null, h("i", { style: "background:var(--ok-bg);border:1px solid var(--ok)" }), "cabe"),
        h("span", null, h("i", { style: "background:var(--warn-bg);border:1px solid var(--warn)" }), "cabe bajando la calidad"),
        h("span", null, h("i", { style: "border:1px solid var(--line)" }), "✕ supera 1 MB (WhatsApp lo rechaza)"),
        h("span", null, "★ recomendada · valores en KB"));
      const syncNum = h("input", { type: "number", min: 0, max: 1000, step: 10, value: store.get("waas-compensacion-ms", 0) });
      syncNum.addEventListener("change", () => { store.set("waas-compensacion-ms", +syncNum.value || 0); api.onUpdate(); });
      const stillChk = h("input", { type: "checkbox", onchange: () => api.onUpdate() });
      const advRows = [];
      if (sync) advRows.push(h("div", { class: "row" }, h("span", null, "Compensar desfase (ms)"), syncNum,
        h("span", { class: "muted" }, "Normalmente 0. Si en algún celular el audio va atrasado, la imagen esperará este tiempo.")));
      if (still) advRows.push(h("label", { class: "chk" }, stillChk, h("span", null, "Enviar como imagen fija (experimental)",
        h("div", { class: "muted" }, "Por defecto la imagen se envía como un sticker animado de un solo cuadro que dura lo que el audio, igual que los stickers con sonido conocidos. Marca esto para probar si WhatsApp también acepta el sonido en un sticker fijo."))));
      const advanced = advRows.length ? h("details", null, h("summary", null, "Avanzado"), ...advRows) : null;

      // Clave del análisis: solo lo que cambia los cuadros del sticker. El audio se sube aparte (no
      // suma al peso del sticker), así que solo cuenta su duración cuando la animación se ajusta a él.
      const fileId = (x) => (x ? x.name + "|" + x.size + "|" + x.lastModified : "");
      const key = () => {
        const p = getParams();
        if (!p) return null;
        const v = p.visual;
        const followsAudio = v.kind === "image" || p.fit !== "independiente";
        return JSON.stringify([v.kind, fileId(v.file), v.start, v.dur, followsAudio ? p.fit : "", followsAudio ? +p.audio.dur.toFixed(3) : "", f.mode]);
      };
      // Clave del resultado: todo lo que cambia el sticker o su audio (el paquete y el autor se aplican al enviar).
      const fullKey = () => {
        const p = getParams();
        if (!p) return null;
        return JSON.stringify([key(), fileId(p.audio.file), +p.audio.start.toFixed(3), +p.audio.dur.toFixed(3), p.fit, f.sel, api.options()]);
      };
      const fresh = () => !!f.an && f.anKey === key();
      const CALC_HINT = "Lee el tramo una vez y estima el peso de cada combinación.";
      const reset = () => { if (f.an) WAAS.release(f.an); f.an = null; f.sel = null; gridHost.textContent = ""; selLbl.textContent = ""; calcInfo.textContent = CALC_HINT; };
      calcInfo.textContent = CALC_HINT;

      const renderGrid = () => {
        gridHost.textContent = "";
        const an = f.an;
        if (!an) return;
        const L = WAAS.limits;
        const thead = h("tr", null, h("th", { class: "side" }, "px \\ fps"), L.FPS_LIST.map((x) => h("th", null, String(x))));
        const rows = L.SIDES.map((side) => h("tr", null, h("th", { class: "side" }, String(side)), L.FPS_LIST.map((fps) => {
          const c = an.cells.find((x) => x.side === side && x.fps === fps);
          const isAuto = an.auto && an.auto.side === side && an.auto.fps === fps;
          const isSel = f.sel && f.sel.side === side && f.sel.fps === fps;
          const can = !!c && (c.estado === "ok" || c.estado === "baja");
          const label = !c || c.estado === "fuera" ? "·" : c.estado === "no" ? "✕" : (isAuto ? "★" : "") + Math.round(c.est / 1000);
          const title = !c || c.estado === "fuera" ? "No disponible para este tramo"
            : c.estado === "no" ? `≈ ${fmtB(c.estMin)} aun con la calidad mínima: supera 1 MB`
            : c.estado === "baja" ? `≈ ${fmtB(c.est)} con la calidad normal: se bajará la calidad para que quepa`
            : `≈ ${fmtB(c.est)}`;
          return h("td", null, h("button", {
            class: (c ? c.estado : "fuera") + (isSel ? " sel" : ""), textContent: label, title, disabled: !can,
            onclick: () => { f.sel = { side, fps }; renderGrid(); api.onUpdate(); },
          }));
        })));
        gridHost.append(h("table", { class: "grid" }, thead, rows));
        const c = f.sel && an.cells.find((x) => x.side === f.sel.side && x.fps === f.sel.fps);
        selLbl.textContent = c ? `Elegido: ${c.side} px · ${c.fps} fps · ≈ ${fmtB(c.est)}${c.estado === "baja" ? " (con menos calidad)" : ""}` : "Ninguna combinación cabe en 1 MB: acorta el tramo.";
      };

      segAjustar.addEventListener("click", () => { f.mode = "ajustar"; api.onUpdate(); });
      segRecortar.addEventListener("click", () => { f.mode = "recortar"; api.onUpdate(); });
      calcBtn.addEventListener("click", async () => {
        const p = getParams();
        if (!p) return;
        reset();
        const k = key();
        api.onUpdate();
        try {
          const an = await run("analizar", (signal) => WAAS.analyze({
            ...p, mode: f.mode, signal,
            onProgress: (txt, frac) => { calcInfo.textContent = txt; api.setProgress(frac); },
          }));
          f.an = an; f.anKey = k;
          f.sel = an.auto ? { side: an.auto.side, fps: an.auto.fps } : null;
          calcInfo.textContent = `Listo en ${(an.ms / 1000).toFixed(1)} s. Elige una casilla (★ = recomendada).`;
          renderGrid();
        } catch (e) {
          calcInfo.textContent = e.name === "AbortError" ? "Cancelado" : "Error: " + e.message;
        }
        api.setProgress(0);
        api.onUpdate();
      });

      const body = [...extras, h("div", { class: "row" }, h("span", null, "Encuadre"), h("span", { class: "seg" }, segAjustar, segRecortar))];
      if (grid) body.push(h("div", { class: "row" }, calcBtn, calcInfo), calcBar, staleLbl, gridHost, selLbl, legend);
      if (advanced) body.push(advanced);

      const api = {
        body,
        onUpdate: () => {},
        setProgress: (frac) => { calcBar.style.display = frac > 0 ? "" : "none"; calcBarIn.style.width = Math.round(frac * 100) + "%"; },
        refresh() {
          const has = !!getParams();
          const stale = !!f.an && !fresh();
          staleLbl.style.display = stale ? "" : "none";
          gridHost.style.opacity = stale ? ".35" : "";
          gridHost.style.pointerEvents = stale ? "none" : "";
          calcBtn.disabled = G.busy || !has;
          segAjustar.disabled = segRecortar.disabled = G.busy;
          segAjustar.classList.toggle("on", f.mode === "ajustar");
          segRecortar.classList.toggle("on", f.mode === "recortar");
        },
        // ¿Se puede crear ya? Con tabla hace falta haber calculado y elegido una casilla.
        get ready() { return grid ? fresh() && !!f.sel : !!getParams(); },
        reset,
        fullKey,
        options: () => ({ syncMs: sync ? +syncNum.value || 0 : 0, still: still && stillChk.checked }),
        // Devuelve el análisis y la combinación para crear. Sin tabla se analiza en el momento.
        async prepare(signal, onProgress) {
          const p = getParams();
          if (grid) return { an: f.an, side: f.sel.side, fps: f.sel.fps, audio: p.audio, temp: false };
          const an = await WAAS.analyze({ ...p, mode: f.mode, signal, onProgress });
          return { an, side: an.auto.side, fps: an.auto.fps, audio: p.audio, temp: true };
        },
      };
      return api;
    }

    // Crear y enviar: datos del paquete, creación, vista previa y envío.
    function makeCreate({ fmt, getBase }) {
      const META_KEY = "waas-metadatos";
      const packInput = h("input", { type: "text", maxLength: 128, placeholder: "Ej.: Mis memes" });
      const authorInput = h("input", { type: "text", maxLength: 128, placeholder: "Ej.: tu nombre o apodo" });
      const loadMeta = () => { const m = store.get(META_KEY, {}) || {}; packInput.value = m.paquete || ""; authorInput.value = m.autor || ""; };
      const saveMeta = () => store.set(META_KEY, { paquete: packInput.value, autor: authorInput.value });
      loadMeta();
      packInput.addEventListener("change", saveMeta);
      authorInput.addEventListener("change", saveMeta);
      const createBtn = h("button", { class: "act", textContent: "Crear sticker" });
      const cancelBtn = h("button", { class: "sec", textContent: "Cancelar", style: "display:none" });
      const barIn = h("div");
      const status = h("div", { class: "status" });
      const resImg = h("img", { class: "thumb", alt: "vista previa del sticker" });
      const resAudio = h("audio", { controls: true });
      const resInfo = h("div", { class: "muted", style: "max-width:380px" });
      const togetherBtn = h("button", { class: "sec", textContent: "▶ Ver y oír juntos" });
      const destSel = h("select", null,
        h("option", { value: "abierto-solo", textContent: "Enviar al chat abierto" }),
        h("option", { value: "abierto", textContent: "Enviar al chat abierto y abrir Reenviar" }),
        h("option", { value: "propio", textContent: "Guardar en mi chat (Tú) y abrir Reenviar" }));
      const sendBtn = h("button", { class: "act", textContent: "Enviar" });
      const dlBtn = h("button", { class: "sec", textContent: "Descargar .webp y .ogg" });
      const galBtn = h("button", { class: "sec", textContent: "🖼 Guardar en galería", style: window.ElizaWA && typeof window.ElizaWA.saveDataToGallery === "function" ? "" : "display:none" });
      const staleNote = h("div", { class: "stale", style: "display:none;margin-top:8px" },
        "Cambiaste algo después de crear este sticker. Pulsa «Crear sticker con los cambios»; si lo envías ahora, se envía la versión anterior.");
      const resultBox = h("div", { class: "result" }, resImg, h("div", null, resAudio, h("div", { class: "row" }, togetherBtn), resInfo));
      const result = h("div", { style: "display:none" }, staleNote, resultBox,
        h("div", { class: "row", style: "margin-top:10px" }, destSel, sendBtn, galBtn, dlBtn));
      const c = { result: null, key: null, urls: [] };
      const setStatus = (txt, frac, isErr) => {
        status.textContent = txt || "";
        status.className = "status" + (isErr ? " err" : "");
        if (frac != null) barIn.style.width = Math.round(frac * 100) + "%";
      };
      const revoke = () => { c.urls.forEach((u) => URL.revokeObjectURL(u)); c.urls = []; };
      const clear = () => { c.result = null; c.key = null; result.style.display = "none"; revoke(); setStatus("", 0); };

      createBtn.addEventListener("click", async () => {
        if (!fmt.ready) return;
        result.style.display = "none";
        try {
          const k = fmt.fullKey();
          const res = await run("crear", async (signal) => {
            const p = await fmt.prepare(signal, (t, f) => setStatus(t, f * 0.3));
            try {
              return await WAAS.create(p.an, {
                side: p.side, fps: p.fps, audio: p.audio, ...fmt.options(),
                packName: packInput.value, publisher: authorInput.value,
                onProgress: (t, f) => setStatus(t, f), signal,
              });
            } finally {
              if (p.temp) WAAS.release(p.an);
            }
          });
          c.result = res;
          c.key = k;
          revoke();
          const u1 = URL.createObjectURL(res.webp), u2 = URL.createObjectURL(res.ogg);
          c.urls.push(u1, u2);
          resImg.src = u1; resAudio.src = u2;
          const i = res.info;
          const durTxt = Math.abs(i.duracion - i.duracionAudio) > 0.05 ? `imagen ${fmtT(i.duracion)} · audio ${fmtT(i.duracionAudio)}` : fmtT(i.duracion);
          resInfo.textContent = `${durTxt} · ${i.lado} px${i.fps ? " · " + i.fps + " fps" : ""}${i.isAnimated ? "" : " · fijo"} · calidad ${Math.round(i.calidad * 100)} · sticker ${fmtB(i.webpBytes)}${i.estimado ? " (estimado " + fmtB(i.estimado) + ")" : ""} · audio ${fmtB(i.oggBytes)} a ${i.audioKbps} kbps`;
          result.style.display = "";
          setStatus("Sticker listo. Revisa la vista previa y envíalo.", 1);
        } catch (e) {
          setStatus(e.name === "AbortError" ? "Cancelado" : "Error: " + e.message, 0, e.name !== "AbortError");
        }
        // run() desbloquea el panel antes de que el resultado quede guardado: se refresca otra vez aquí
        // (sin esto, el botón Enviar quedaba gris hasta cambiar de pestaña).
        api.onUpdate();
      });
      cancelBtn.addEventListener("click", () => { if (G.abort) G.abort.abort(); });

      // Reproduce la animación desde el principio junto con el audio, como al tocar el sticker.
      togetherBtn.addEventListener("click", () => {
        if (!c.result) return;
        const u = resImg.src;
        resImg.src = "";
        resImg.src = u;
        resAudio.currentTime = 0;
        resAudio.play().catch((e) => log("warn", "ui:reproducir", e));
      });

      sendBtn.addEventListener("click", async () => {
        if (!c.result) return;
        const dest = destSel.value;
        try {
          await run("enviar", async () => {
            // Aplica el paquete y el autor escritos ahora (pueden haber cambiado después de crear).
            const i = c.result.info;
            if (packInput.value.trim() !== (i.paquete || "") || authorInput.value.trim() !== (i.autor || "")) {
              c.result.webp = await WAAS.retagWebp(c.result.webp, { packName: packInput.value, publisher: authorInput.value, soundSha: i.soundSha256 });
              i.paquete = packInput.value.trim(); i.autor = authorInput.value.trim();
              log("info", "metadatos:actualizados", { paquete: i.paquete, autor: i.autor, webpBytes: c.result.webp.size });
            }
            saveMeta();
            await WAAS.wa.publish(c.result, {
              destino: dest === "propio" ? "propio" : "abierto",
              abrirReenviar: dest !== "abierto-solo",
              onProgress: (t) => setStatus(t),
            });
          });
          setStatus(dest === "abierto-solo" ? "Enviado." : "Enviado. Elige en el diálogo los chats a los que reenviarlo.", 1);
          api.onSent();
        } catch (e) {
          setStatus("Error al enviar: " + e.message, 0, true);
        }
      });
      galBtn.addEventListener("click", async () => {
        if (!c.result) return;
        const base = getBase(), B = window.ElizaWA;
        const toB64 = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1] || ""); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
        try {
          B.saveDataToGallery(base + ".webp", "image/webp", await toB64(c.result.webp));
          B.saveDataToGallery(base + ".ogg", "audio/ogg", await toB64(c.result.ogg));
          setStatus("Guardado en la galería (el audio queda en Música/ElizaWA).", 1);
          log("info", "ui:galeria", { base });
        } catch (e) { setStatus("No se pudo guardar en la galería: " + e.message, 0, true); }
      });
      dlBtn.addEventListener("click", () => {
        if (!c.result) return;
        const base = getBase();
        download(c.result.webp, base + ".webp");
        download(c.result.ogg, base + ".ogg");
        log("info", "ui:descarga-archivos", { base });
      });

      const api = {
        body: [
          h("div", null,
            h("div", { class: "muted" }, "Datos del sticker (opcional): WhatsApp los muestra debajo del sticker. Se recuerdan."),
            h("div", { class: "meta" }, h("span", null, "Paquete"), packInput, h("span", null, "Autor"), authorInput)),
          h("div", { class: "row" }, createBtn, cancelBtn), h("div", { class: "bar" }, barIn), status, result,
        ],
        onSent: () => {},
        onUpdate: () => {},
        setStatus, clear, loadMeta,
        get hasResult() { return !!c.result; },
        refresh() {
          const stale = !!c.result && c.key !== fmt.fullKey();
          const done = !!c.result && !stale;
          createBtn.textContent = done ? "✓ Sticker creado" : c.result ? "Crear sticker con los cambios" : "Crear sticker";
          createBtn.disabled = G.busy || !fmt.ready || done;
          staleNote.style.display = stale ? "" : "none";
          resultBox.style.opacity = stale ? ".45" : "";
          sendBtn.disabled = G.busy || !c.result;
          cancelBtn.style.display = G.busy && api.isActive() ? "" : "none";
        },
        isActive: () => true,
      };
      return api;
    }

    // Arma un formulario completo a partir de sus secciones de origen.
    function makeForm({ id, title, desc, sources, fmt, getBase, onShow, stop }) {
      const create = makeCreate({ fmt, getBase });
      let n = 0;
      const secs = sources.map((s) => section(++n, s.title, ...s.body));
      const secFmt = section(++n, "Formato", ...fmt.body);
      const secCreate = section(++n, "Crear y enviar", ...create.body);
      const el = h("div", { style: "display:none" }, h("div", { class: "muted tabdesc" }, desc), ...secs, secFmt, secCreate);
      const form = {
        id, title, el, create, stop,
        refresh() {
          sources.forEach((s, i) => secs[i].classList.toggle("off", G.busy || (s.enabled ? !s.enabled() : false)));
          secFmt.classList.toggle("off", !sources.every((s) => s.ready()));
          secCreate.classList.toggle("off", !fmt.ready && !create.hasResult);
          fmt.refresh();
          create.refresh();
        },
        show(on) { el.style.display = on ? "" : "none"; if (on) { create.loadMeta(); if (onShow) onShow(); } else stop(); },
      };
      fmt.onUpdate = () => form.refresh();
      create.onUpdate = () => form.refresh();
      create.isActive = () => el.style.display !== "none";
      create.onSent = () => close(true);
      return form;
    }

    // ============================================================ pestaña 1: video con su sonido
    function videoForm() {
      const picker = makePicker("Elegir video…", "video/*,.mov,.mp4,.webm,.mkv", "Cualquier video con sonido.");
      const trimmer = makeTrimmer("video", "Arrastra las asas verdes: el video muestra el cuadro donde quedan. Haz clic o arrastra en la barra para mover el cursor.");
      const s = { file: null };
      const changed = () => form.refresh();
      const fmt = makeFormat({
        getParams: () => (s.file && trimmer.loaded ? {
          visual: { kind: "video", file: s.file, start: trimmer.start, dur: trimmer.len },
          audio: { file: s.file, start: trimmer.start, dur: trimmer.len }, fit: "repetir",
        } : null),
      });
      const pick = async (f) => {
        trimmer.stop();
        fmt.reset();
        form.create.clear();
        picker.info.textContent = "Leyendo " + f.name + "…";
        await run("video", async () => {
          try {
            const meta = await WAAS.probeVideo(f);
            s.file = f;
            trimmer.load(f, meta);
            picker.info.textContent = `${f.name} · ${fmtT(meta.duration)} · ${meta.width}×${meta.height}`;
            log("info", "ui:video-elegido", { nombre: f.name, tipo: f.type, bytes: f.size, ...meta });
          } catch (e) {
            log("error", "ui:video-error", e);
            picker.info.textContent = "No se pudo leer: " + e.message;
            s.file = null;
            trimmer.clear();
          }
        });
        changed();
      };
      picker.onPick(pick);
      trimmer.onChange(changed);
      const form = makeForm({
        id: "video", title: "Video",
        desc: "Un video con su propio sonido: se recorta el tramo y la imagen y el audio van juntos.",
        sources: [
          { title: "Video", body: [picker.el], ready: () => !!s.file },
          { title: "Tramo", body: [trimmer.el], ready: () => trimmer.loaded, enabled: () => trimmer.loaded },
        ],
        fmt, getBase: () => baseName(s.file), stop: () => trimmer.stop(),
      });
      form.loadFile = pick; // lo usa la pestaña TikTok para mandar el video al editor
      return form;
    }

    // ============================================================ pestaña 2: imagen + audio
    function imageForm() {
      const picker = makePicker("Elegir imagen…", "image/*", "JPG, PNG, WebP… (una foto, un dibujo, un meme).");
      const thumb = h("img", { class: "thumb", alt: "imagen elegida", style: "display:none" });
      const animNote = h("div", { class: "note", style: "display:none" }, "Es una imagen animada: aquí solo se usa su primer cuadro. Para que se mueva, usa la pestaña «Video o GIF + audio».");
      const s = { file: null, url: null };
      const changed = () => form.refresh();
      const audio = makeAudioSource(changed);
      const fmt = makeFormat({
        grid: false, sync: false, still: true,
        getParams: () => (s.file && audio.ready ? { visual: { kind: "image", file: s.file }, audio: audio.params, fit: "repetir" } : null),
      });
      const pick = async (f) => {
        form.create.clear();
        picker.info.textContent = "Leyendo " + f.name + "…";
        await run("imagen", async () => {
          try {
            const meta = await WAAS.probeImage(f);
            s.file = f;
            if (s.url) URL.revokeObjectURL(s.url);
            s.url = URL.createObjectURL(f);
            thumb.src = s.url; thumb.style.display = "";
            animNote.style.display = meta.animated ? "" : "none";
            picker.info.textContent = `${f.name} · ${meta.width}×${meta.height}`;
            log("info", "ui:imagen-elegida", { nombre: f.name, tipo: f.type, bytes: f.size, ...meta });
          } catch (e) {
            log("error", "ui:imagen-error", e);
            picker.info.textContent = "No se pudo leer: " + e.message;
            s.file = null; thumb.style.display = "none"; animNote.style.display = "none";
          }
        });
        changed();
      };
      picker.onPick(pick);
      const form = makeForm({
        id: "imagen", title: "Imagen + audio",
        desc: "Una imagen fija con el sonido que elijas. El sticker dura lo que dure el tramo de audio.",
        sources: [
          { title: "Imagen", body: [picker.el, thumb, animNote], ready: () => !!s.file },
          { title: "Audio", body: audio.els, ready: () => audio.ready },
        ],
        fmt, getBase: () => baseName(s.file), stop: () => audio.trimmer.stop(),
      });
      form.loadFile = pick; // ElizaWA puede enviar una imagen directamente al editor.
      return form;
    }

    // ============================================================ pestaña 3: video o GIF + otro audio
    function mixForm() {
      const picker = makePicker("Elegir video o GIF…", "video/*,image/gif,image/webp,image/apng,.gif,.mov,.mp4,.webm,.mkv",
        "Un video (su sonido se ignora) o un GIF animado.");
      const vTrim = makeTrimmer("video", "Elige el tramo de la animación. El sonido de este video no se usa.");
      vTrim.setMuted(true);
      const vWrap = h("div", { style: "display:none" }, vTrim.el);
      const gifImg = h("img", { class: "thumb", alt: "GIF elegido", style: "display:none" });
      const s = { file: null, kind: null, gif: null, url: null };
      const changed = () => { updateSummary(); form.refresh(); };
      const audio = makeAudioSource(changed);

      const FIT_KEY = "waas-ajuste-duracion-v2";
      const fitSel = h("select", null,
        h("option", { value: "independiente", textContent: "Que cada uno dure lo suyo" }),
        h("option", { value: "repetir", textContent: "Repetir la animación hasta que termine el audio" }),
        h("option", { value: "congelar", textContent: "Dejar quieto el último cuadro hasta que termine el audio" }));
      fitSel.value = store.get(FIT_KEY, "independiente");
      fitSel.addEventListener("change", () => { store.set(FIT_KEY, fitSel.value); changed(); });
      const summary = h("div", { class: "summary" });
      const fitRow = h("div", null, h("div", { class: "row" }, h("span", null, "Si duran distinto"), fitSel));
      const testBtn = h("button", { class: "sec", textContent: "▶ Probar juntos" });
      const vDur = () => (s.kind === "gif" ? s.gif.duration : vTrim.len);

      function updateSummary() {
        summary.textContent = "";
        if (!s.file || !audio.ready) { summary.append("Elige la animación y el audio para ver cuánto durará el sticker."); fitRow.style.display = "none"; return; }
        const v = vDur(), a = audio.params.dur;
        const same = Math.abs(v - a) < 0.05;
        fitRow.style.display = same ? "none" : "";
        if (same) { summary.append(`Animación y audio duran lo mismo: ${fmtT(a)}.`); return; }
        const fit = fitSel.value;
        let txt = `Animación ${fmtT(v)} · audio ${fmtT(a)}. `;
        if (fit === "independiente") txt += "Cada uno conserva su duración: al tocar el sticker, la animación y el audio empiezan juntos y terminan por separado. Cambiar el audio no obliga a recalcular las opciones.";
        else if (v > a) txt += `La animación es más larga: se corta a ${fmtT(a)}.`;
        else if (fit === "repetir") txt += `El sticker dura ${fmtT(a)}: la animación se repite ${(a / v).toFixed(1).replace(".", ",")} veces.`;
        else txt += `El sticker dura ${fmtT(a)}: la animación se detiene en su último cuadro a los ${fmtT(v)}.`;
        summary.append(txt);
      }

      testBtn.addEventListener("click", () => {
        if (!s.file || !audio.ready) return;
        const a = audio.params;
        if (s.kind === "gif") { const u = gifImg.src; gifImg.src = ""; gifImg.src = u; }
        else vTrim.play(vTrim.start, vTrim.end, true);
        audio.trimmer.play(a.start, a.start + a.dur, false);
      });

      const fmt = makeFormat({
        extras: [summary, fitRow, h("div", { class: "row" }, testBtn, h("span", { class: "muted" }, "Vista previa: la animación se reproduce una vez, como en WhatsApp."))],
        getParams: () => {
          if (!s.file || !audio.ready) return null;
          const visual = s.kind === "gif" ? { kind: "gif", file: s.file, start: 0, dur: s.gif.duration } : { kind: "video", file: s.file, start: vTrim.start, dur: vTrim.len };
          return { visual, audio: audio.params, fit: fitSel.value };
        },
      });

      const pickAnim = async (f) => {
        vTrim.stop();
        fmt.reset();
        form.create.clear();
        picker.info.textContent = "Leyendo " + f.name + "…";
        await run("animacion", async () => {
          try {
            if (s.url) { URL.revokeObjectURL(s.url); s.url = null; }
            if (WAAS.isAnimationFile(f) || (f.type || "").startsWith("image/")) {
              const g = await WAAS.probeAnimation(f);
              if (!g.animated) throw new Error("es una imagen fija. Usa la pestaña «Imagen + audio».");
              s.file = f; s.kind = "gif"; s.gif = g;
              s.url = URL.createObjectURL(f);
              gifImg.src = s.url; gifImg.style.display = ""; vWrap.style.display = "none";
              vTrim.clear();
              picker.info.textContent = `${f.name} · ${fmtT(g.duration)} · ${g.frames} cuadros · ${g.width}×${g.height} · se usa completo`;
              log("info", "ui:gif-elegido", { nombre: f.name, tipo: f.type, bytes: f.size, cuadros: g.frames, duracion: g.duration, ancho: g.width, alto: g.height });
            } else {
              const meta = await WAAS.probeVideo(f);
              s.file = f; s.kind = "video"; s.gif = null;
              vTrim.load(f, meta);
              vWrap.style.display = ""; gifImg.style.display = "none";
              picker.info.textContent = `${f.name} · ${fmtT(meta.duration)} · ${meta.width}×${meta.height}`;
              log("info", "ui:video-elegido", { nombre: f.name, tipo: f.type, bytes: f.size, sinSuAudio: true, ...meta });
            }
          } catch (e) {
            log("error", "ui:animacion-error", e);
            picker.info.textContent = "No se pudo usar: " + e.message;
            s.file = null; s.kind = null; s.gif = null;
            vTrim.clear(); vWrap.style.display = "none"; gifImg.style.display = "none";
          }
        });
        changed();
      };
      picker.onPick(pickAnim);
      vTrim.onChange(changed);
      updateSummary();

      const form = makeForm({
        id: "mezcla", title: "Video o GIF + audio",
        desc: "Una animación (video sin su sonido, o un GIF) con el audio que elijas.",
        sources: [
          { title: "Animación", body: [picker.el, vWrap, gifImg], ready: () => !!s.file },
          { title: "Audio", body: audio.els, ready: () => audio.ready },
        ],
        fmt, getBase: () => baseName(s.file),
        stop: () => { vTrim.stop(); audio.trimmer.stop(); },
      });
      form.loadAnimation = pickAnim; // los usa la pestaña TikTok
      form.loadAudio = (f) => audio.load(f);
      return form;
    }

    // ============================================================ pestaña 4: TikTok (TikWM, solo en la app Android)
    // Kotlin hace toda la red por HTTPS (TikWM) y guarda vídeo y audio en el almacenamiento local de la app.
    // Aquí solo se pide el enlace, se muestra la vista previa y se pasan los archivos al editor actual.
    function tiktokForm() {
      const NB = window.DCPITikTok;
      const SAVE_KEY = "waas-tiktok-copia";
      const CHUNK = 1024 * 1024;
      const LINK_RE = /(?:^|[^A-Za-z0-9.@-])((?:https?:\/\/)?(?:[a-z0-9-]+\.)*tiktok\.com\/[^\s"'<>]*)/gi;
      const findLinks = (txt) => {
        const out = [];
        for (const m of String(txt || "").matchAll(LINK_RE)) {
          let u = m[1].replace(/[.,;)\]!?]+$/, "");
          if (!/^https?:\/\//i.test(u)) u = "https://" + u;
          if (!out.includes(u)) out.push(u);
        }
        return out;
      };

      const s = { req: null, cur: null, meta: {}, video: null, audio: null, ready: false, coverUrl: null, vidUrl: null };

      // ---- enlace
      const input = h("input", { type: "text", placeholder: "Pega aquí el enlace de TikTok", inputMode: "url", autocomplete: "off", spellcheck: false });
      const pasteBtn = h("button", { class: "sec", textContent: "Pegar" });
      const goBtn = h("button", { class: "act", textContent: "Analizar" });
      const linkNote = h("div", { class: "muted" });
      const saveChk = h("input", { type: "checkbox", checked: store.get(SAVE_KEY, true) !== false });
      saveChk.addEventListener("change", () => store.set(SAVE_KEY, saveChk.checked));
      const saveRow = h("label", { class: "chk" }, saveChk,
        h("span", null, "Guardar también una copia en Descargas/DCPI (vídeo y audio ya quedan guardados dentro de la app)."));

      // ---- vista previa y archivos
      const cover = h("img", { class: "thumb", alt: "portada del vídeo", style: "display:none" });
      const title = h("div", { class: "tt-title" });
      const meta = h("div", { class: "muted" });
      const prev = h("div", { class: "tt-prev" }, cover, h("div", { class: "tt-info" }, title, meta));
      const vid = h("video", { controls: true, playsInline: true, preload: "metadata", style: "display:none" });
      const fileRow = (label) => {
        const st = h("span", null, "—");
        const el = h("div", { class: "tt-file" }, h("span", null, label), st);
        return { el, set: (txt, cls) => { st.textContent = txt; el.className = "tt-file" + (cls ? " " + cls : ""); } };
      };
      const rowV = fileRow("Vídeo"), rowA = fileRow("Audio");
      const photoGrid = h("div", { class: "tt-files" });
      const selectedPhotos = new Set();
      const photoFiles = new Map();
      const savePhotosBtn = h("button", { class: "act", textContent: "Guardar fotos seleccionadas", disabled: true });\n      const sendPhotoBtn = h("button", { class: "sec", textContent: "Abrir foto seleccionada en el editor", disabled: true });
      const barIn = h("div");
      const status = h("div", { class: "status" });
      const setStatus = (txt, frac, isErr) => {
        if (txt != null) status.textContent = txt;
        status.className = "status" + (isErr ? " err" : "");
        if (frac != null) barIn.style.width = Math.round(frac * 100) + "%";
      };
      const cancelBtn = h("button", { class: "sec", textContent: "Cancelar", style: "display:none" });

      // ---- usar
      const sendBtn = h("button", { class: "act", textContent: "Enviar vídeo al editor" });
      const sendMixBtn = h("button", { class: "sec", textContent: "Enviar vídeo + audio a «Video o GIF + audio»" });
      const copyBtn = h("button", { class: "sec", textContent: "Guardar copia en Descargas" });

      const resetResult = () => {
        try { vid.pause(); } catch (e) { /* nada */ }
        vid.removeAttribute("src"); vid.removeAttribute("poster");
        try { vid.load(); } catch (e) { /* nada */ }
        vid.style.display = "none";
        cover.removeAttribute("src"); cover.style.display = "none";
        photoGrid.replaceChildren(); selectedPhotos.clear(); photoFiles.clear(); savePhotosBtn.disabled = true; sendPhotoBtn.disabled = true;
        if (s.vidUrl) URL.revokeObjectURL(s.vidUrl);
        if (s.coverUrl) URL.revokeObjectURL(s.coverUrl);
        Object.assign(s, { meta: {}, video: null, audio: null, ready: false, coverUrl: null, vidUrl: null });
        title.textContent = ""; meta.textContent = "";
        rowV.set("—"); rowA.set("—");
        setStatus("", 0);
      };

      // Trae un archivo local desde Kotlin por trozos base64 y lo convierte en File (como si lo hubieras elegido).
      async function pull(req, kind, name, mime, size, onFrac) {
        const parts = [];
        let off = 0;
        while (off < size) {
          const b64 = NB.readChunk(req, kind, off, CHUNK);
          if (!b64) throw new Error("No se pudo leer el archivo local (" + kind + ").");
          const bin = atob(b64);
          const u8 = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          parts.push(u8);
          off += u8.length;
          if (onFrac) onFrac(Math.min(1, off / size));
          await new Promise((r) => setTimeout(r, 0));
        }
        return new File(parts, name, { type: mime, lastModified: Date.now() });
      }

      function showInfo(ev) {
        title.textContent = ev.title || "(sin título)";
        meta.textContent = [ev.author && "@" + ev.author, ev.duration > 0 && fmtT(ev.duration), ev.music && "♪ " + ev.music].filter(Boolean).join(" · ");
        rowV.set(ev.hasVideo ? "esperando…" : "esta publicación no tiene vídeo (es de fotos)", ev.hasVideo ? "" : "bad");
        rowA.set(ev.hasAudio ? "esperando…" : "sin audio aparte (el vídeo trae su sonido)", ev.hasAudio ? "" : "bad");
      }

      function showCover(req, ev) {
        pull(req, "cover", "portada", ev.mime || "image/jpeg", ev.size).then((f) => {
          if (s.req !== req) return;
          if (s.coverUrl) URL.revokeObjectURL(s.coverUrl);
          s.coverUrl = URL.createObjectURL(f);
          cover.src = s.coverUrl;
          if (vid.style.display === "none") cover.style.display = "";
        }).catch((e) => log("warn", "tiktok:portada", e));
      }

      // Eventos de Kotlin que llegan una vez terminada la descarga (p. ej. «guardar copia»).
      function afterEvent(ev) {
        if (ev.type === "saved") {
          const ok = ev.paths && ev.paths.length;
          setStatus(ok ? "Copia guardada en " + ev.paths.join(" · ") : "No se pudo guardar la copia en Descargas.", null, !ok);
          log(ok ? "info" : "warn", "tiktok:copia", { rutas: ev.paths });
        }
      }
      window.__dcpiTT = (ev) => {
        try {
          if (!ev || ev.req !== s.req) return;
          if (s.cur) s.cur.onEvent(ev); else afterEvent(ev);
        } catch (e) { log("error", "tiktok:evento", e); }
      };

      // Una descarga completa en Kotlin: analiza con TikWM y baja vídeo + audio. Se resuelve con «ready».
      function nativeJob(req, link, signal) {
        return new Promise((resolve, reject) => {
          let timer = null;
          let onAbort = null;
          const finish = (fn, v) => {
            clearTimeout(timer);
            signal.removeEventListener("abort", onAbort);
            if (s.cur && s.cur.req === req) s.cur = null;
            fn(v);
          };
          const fail = (e) => { try { NB.cancel(req); } catch (x) { /* nada */ } finish(reject, e); };
          const bump = () => { clearTimeout(timer); timer = setTimeout(() => fail(new Error("TikWM no respondió a tiempo.")), 120000); };
          onAbort = () => fail(new Error("Cancelado."));
          signal.addEventListener("abort", onAbort);
          const handle = (ev) => {
            switch (ev.type) {
              case "status": setStatus(ev.msg, null); break;
              case "info": showInfo(ev); log("info", "tiktok:info", { id: ev.id, duracion: ev.duration, video: ev.hasVideo, audio: ev.hasAudio }); break;
              case "progress": {
                const f = ev.total > 0 ? Math.min(1, ev.done / ev.total) : 0;
                const row = ev.kind === "audio" ? rowA : rowV;
                row.set("descargando… " + fmtB(ev.done) + (ev.total > 0 ? " / " + fmtB(ev.total) : ""));
                setStatus(null, ev.kind === "audio" ? 0.6 + 0.15 * f : 0.05 + 0.55 * f);
                break;
              }
              case "file":
                s.meta[ev.kind] = ev;
                if (ev.kind === "cover") showCover(req, ev);
                else (ev.kind === "audio" ? rowA : rowV).set("✓ descargado · " + fmtB(ev.size), "ok");
                break;
              case "warn": rowA.set(ev.msg, "bad"); log("warn", "tiktok:aviso", { msg: ev.msg }); break;
              case "saved": afterEvent(ev); break;
              case "photo": {
                const kind = ev.kind;
                pull(req, kind, ev.name, ev.mime || "image/jpeg", ev.size).then((file) => {
                  if (s.req !== req) return;
                  photoFiles.set(kind, file);
                  const url = URL.createObjectURL(file);
                  const check = h("input", { type: "checkbox", checked: true });
                  selectedPhotos.add(kind);
                  check.addEventListener("change", () => { if (check.checked) selectedPhotos.add(kind); else selectedPhotos.delete(kind); savePhotosBtn.disabled = selectedPhotos.size === 0; sendPhotoBtn.disabled = selectedPhotos.size === 0; });
                  photoGrid.append(h("label", { class: "chk" }, check, h("img", { src: url, alt: "Foto " + (ev.index + 1), style: "width:76px;height:76px;object-fit:cover;border-radius:8px" }), h("span", null, "Foto " + (ev.index + 1))));
                  savePhotosBtn.disabled = selectedPhotos.size === 0;
                }).catch((e) => log("warn", "tiktok:foto", e));
                break;
              }
              case "photos_saved": setStatus(ev.paths && ev.paths.length ? "Fotos guardadas en " + ev.paths.join(" · ") : "No se pudieron guardar las fotos.", null, !(ev.paths && ev.paths.length)); break;
              case "ready": finish(resolve, ev); break;
              case "error": finish(reject, new Error(ev.msg || "Error desconocido.")); break;
              case "cancelled": finish(reject, new Error("Cancelado.")); break;
              default: break;
            }
          };
          s.cur = { req, onEvent: (ev) => { bump(); handle(ev); } };
          form.refresh();
          bump();
          try { NB.start(link, req, !!saveChk.checked); } catch (e) { fail(e); }
        });
      }

      const go = async () => {
        if (G.busy) return;
        const links = findLinks(input.value);
        if (!links.length) { setStatus("Pega un enlace de TikTok (tiktok.com, vm.tiktok.com, vt.tiktok.com…).", 0, true); return; }
        linkNote.textContent = links.length > 1 ? `Se encontraron ${links.length} enlaces: se usa el primero.` : "";
        input.value = links[0];
        resetResult();
        const req = "tt" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        s.req = req;
        log("info", "tiktok:analizar", { enlace: links[0] });
        await run("tiktok", async (signal) => {
          try {
            setStatus("Analizando el enlace con TikWM…", 0.03);
            const done = await nativeJob(req, links[0], signal);
            if (s.meta.video) {
              const m = s.meta.video;
              s.video = await pull(req, "video", m.name, m.mime || "video/mp4", m.size,
                (f) => setStatus("Preparando el vídeo para el editor…", 0.75 + 0.15 * f));
              s.vidUrl = URL.createObjectURL(s.video);
              if (s.coverUrl) vid.poster = s.coverUrl;
              vid.src = s.vidUrl;
              vid.style.display = ""; cover.style.display = "none";
              rowV.set("✓ " + s.video.name + " · " + fmtB(s.video.size), "ok");
            }
            if (s.meta.audio) {
              const m = s.meta.audio;
              s.audio = await pull(req, "audio", m.name, m.mime || "audio/mpeg", m.size,
                (f) => setStatus("Preparando el audio…", 0.9 + 0.1 * f));
              rowA.set("✓ " + s.audio.name + " · " + fmtB(s.audio.size), "ok");
            }
            s.ready = !!(s.video || s.audio || photoFiles.size);
            const saved = done && done.saved && done.saved.length ? done.saved : null;
            setStatus(saved ? "Listo. Copia guardada en " + saved.join(" · ") : "Listo. Vídeo y audio guardados dentro de la app.", 1);
            log("info", "tiktok:listo", { video: s.video && s.video.size, audio: s.audio && s.audio.size, copia: !!saved });
          } catch (e) {
            const cancelled = /^Cancelado/.test(e.message || "");
            setStatus(cancelled ? "Cancelado." : (e.message || String(e)), 0, !cancelled);
            if (!cancelled) log("error", "tiktok:error", e);
            if (!(s.video || s.audio)) { rowV.set("—"); rowA.set("—"); }
          }
        });
        form.refresh();
      };

      const sendVideo = async () => {
        if (!s.video || G.busy) return;
        const idx = G.forms.findIndex((f) => f.id === "video");
        if (idx < 0) return;
        log("info", "tiktok:enviar-editor", { nombre: s.video.name, bytes: s.video.size });
        selectTab(idx);
        await G.forms[idx].loadFile(s.video);
      };
      const sendMix = async () => {
        if (!s.video || G.busy) return;
        const idx = G.forms.findIndex((f) => f.id === "mezcla");
        if (idx < 0) return;
        log("info", "tiktok:enviar-mezcla", { video: s.video.name, audio: s.audio ? s.audio.name : "(sonido del vídeo)" });
        selectTab(idx);
        await G.forms[idx].loadAnimation(s.video);
        await G.forms[idx].loadAudio(s.audio || s.video);
      };

      pasteBtn.addEventListener("click", () => {
        let txt = "";
        try { txt = NB.clipboard() || ""; } catch (e) { /* nada */ }
        if (!txt.trim()) { setStatus("El portapapeles está vacío. Copia un enlace de TikTok y pulsa «Pegar».", 0, true); return; }
        input.value = txt.trim();
        if (findLinks(txt).length) go(); else setStatus("Lo pegado no contiene un enlace de TikTok.", 0, true);
      });
      goBtn.addEventListener("click", go);
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
      cancelBtn.addEventListener("click", () => { if (G.abort) G.abort.abort(); });
      sendBtn.addEventListener("click", () => sendVideo().catch((e) => log("error", "tiktok:enviar-error", e)));
      sendMixBtn.addEventListener("click", () => sendMix().catch((e) => log("error", "tiktok:mezcla-error", e)));
      sendPhotoBtn.addEventListener("click", async () => {
        if (G.busy || !selectedPhotos.size) return;
        const kind = Array.from(selectedPhotos).sort()[0];
        const file = photoFiles.get(kind);
        const idx = G.forms.findIndex((f) => f.id === "imagen");
        if (!file || idx < 0) return;
        setStatus("Abriendo " + file.name + " en el editor de imagen…", null);
        selectTab(idx);
        await G.forms[idx].loadFile(file);
      });
      savePhotosBtn.addEventListener("click", () => {
        if (!s.req || !selectedPhotos.size) return;
        setStatus("Guardando fotos seleccionadas en Galería…", null);
        try { NB.savePhotos(s.req, JSON.stringify(Array.from(selectedPhotos))); }
        catch (e) { setStatus("No se pudieron guardar las fotos.", null, true); }
      });
      copyBtn.addEventListener("click", () => {
        if (!s.ready || !s.req) return;
        setStatus("Guardando copia en Descargas/DCPI…", null);
        try { NB.saveCopy(s.req); } catch (e) { setStatus("No se pudo guardar la copia.", null, true); }
      });

      const secLink = section(1, "Enlace de TikTok",
        h("div", { class: "tt-link" }, input, pasteBtn, goBtn), linkNote, saveRow,
        h("div", { class: "muted" }, "TikWM solo se usa para resolver el enlace y bajar los archivos. El resto ocurre en tu teléfono."));
      const secPrev = section(2, "Vista previa y archivos", prev, h("div", { class: "tt-prevbox" }, vid),
        h("div", { class: "tt-files" }, rowV.el, rowA.el), photoGrid, h("div", { class: "row" }, savePhotosBtn), h("div", { class: "bar" }, barIn), status, h("div", { class: "row" }, cancelBtn));
      secPrev.classList.remove("off"); // la vista previa y «Cancelar» siempre se pueden usar
      const secOut = section(3, "Usar en el editor", h("div", { class: "row" }, sendBtn), h("div", { class: "row" }, sendMixBtn), h("div", { class: "row" }, copyBtn));

      const form = {
        id: "tiktok", title: "TikTok",
        el: h("div", { style: "display:none" },
          h("div", { class: "muted tabdesc" }, "Pega un enlace de TikTok: se bajan el vídeo y su audio a tu teléfono y los mandas al editor para crear stickers con sonido."),
          secLink, secPrev, secOut),
        refresh() {
          secLink.classList.toggle("off", G.busy);
          secOut.classList.toggle("off", G.busy || !s.video);
          sendBtn.disabled = G.busy || !s.video;
          sendMixBtn.disabled = G.busy || !s.video;
          copyBtn.disabled = G.busy || !s.ready;
          cancelBtn.style.display = s.cur ? "" : "none";
        },
        show(on) { form.el.style.display = on ? "" : "none"; if (!on) form.stop(); else form.refresh(); },
        stop() { try { vid.pause(); } catch (e) { /* nada */ } },
      };
      form.refresh();
      return form;
    }

    // ============================================================ ElizaWA · sistema de módulos
    // Aplica el tema azul (y el tono elegido) solo mientras la pestaña ElizaWA está activa.
    function applyElizaTheme() {
      const panelEl = root.querySelector(".panel");
      if (!panelEl) return;
      const on = !!G.forms[active] && G.forms[active].id === "elizawa";
      panelEl.classList.toggle("elizawa-blue", on);
      for (const k of Object.keys(ELIZA_TONES)) panelEl.classList.toggle("tone-" + k, on && elizaState.tono === k);
      panelEl.style.setProperty("--accent", elizaState.ui.accent);
      panelEl.style.setProperty("--anime-accent", elizaState.ui.accent);
      panelEl.style.setProperty("--glass-accent2", elizaState.ui.accent2);
    }

    function registerElizaBuiltins() {
      if (WAAS.eliza.builtins) return;
      WAAS.eliza.builtins = true;
      WAAS.eliza.register({ id: "estados", icon: "📥", title: "Estados", order: 10, build: moduloEstados });
      WAAS.eliza.register({ id: "archivo", icon: "🗂", title: "Archivo", order: 20, build: moduloArchivo });
      WAAS.eliza.register({ id: "tools", icon: "🧰", title: "ElizaWA Tools", order: 30, build: moduloTools });
      WAAS.eliza.register({ id: "ajustes", icon: "⚙️", title: "Ajustes", order: 60, color: ["#a78bfa", "#5b6bff"], build: moduloAjustes });
      WAAS.eliza.register({ id: "estilo", icon: "🎨", title: "Estilo", order: 40, build: moduloEstilo });
    }

    function elizaWAForm() {
      registerElizaBuiltins();
      const bridge = window.ElizaWA;
      const E = elizaState;
      const has = (fn) => typeof bridge[fn] === "function";
      const S = { statuses: [], archive: [], saved: new Set(), sel: new Set(), selA: new Set(), filtro: "todos", q: "", orden: "recientes", fA: "todos", qA: "", ordA: "recientes" };
      const status = h("div", { class: "muted eliza-status", textContent: "Conecta una vez la carpeta de estados de WhatsApp." });
      const say = (m) => { status.textContent = m; };
      const fmt = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round((n || 0) / 1024)) + " KB");
      const fmtDate = (ms) => { try { return ms > 0 ? new Date(ms).toLocaleDateString("es", { day: "numeric", month: "short" }) : ""; } catch (_) { return ""; } };
      const guessMime = (name) => (/\.(mp4|m4v|3gp|webm|mkv|mov)$/i.test(name || "") ? "video/mp4" : "image/jpeg");
      const isToday = (ms) => ms > 0 && new Date(ms).toDateString() === new Date().toDateString();
      const norm = (it, source) => {
        const name = it.name || "archivo", mime = it.mime || guessMime(name);
        return { source, id: it.id || name, name, mime, size: it.size || 0, modified: it.modified || 0, preview: it.preview || "", isVideo: mime.startsWith("video/") };
      };
      const refreshSaved = () => {
        try { S.saved = new Set(JSON.parse(has("savedIds") ? bridge.savedIds() : "[]")); } catch (_) { S.saved = new Set(); }
      };

      // ---- encabezado personal
      const avatarEl = h("div", { class: "eliza-avatar" });
      const heroName = h("div", { class: "eliza-name" });
      const heroDed = h("div", { class: "eliza-ded" });
      const daysEl = h("div", { class: "eliza-days" });
      const hero = h("div", { class: "eliza-hero" }, avatarEl, h("div", null, heroName, heroDed, daysEl));
      const daysText = () => {
        if (!E.aniversario) return "";
        const [y, m, d] = E.aniversario.split("-").map(Number);
        const now = new Date();
        const n = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(y, m - 1, d)) / 86400000);
        if (n === 0) return "🎉 ¡Hoy es el día!";
        if (n > 0) return "💙 " + n.toLocaleString("es") + (n === 1 ? " día juntos" : " días juntos");
        return "⏳ Faltan " + (-n) + (n === -1 ? " día" : " días");
      };
      const renderHero = () => {
        heroName.textContent = E.nombre.trim() ? "Para " + E.nombre.trim() : "ElizaWA";
        heroDed.textContent = E.dedicatoria.trim() || "Centro azul de estados: vista previa, archivo y creación de stickers.";
        if (E.avatar.tipo === "foto" && E.avatar.foto) { avatarEl.replaceChildren(h("img", { alt: "", src: E.avatar.foto })); avatarEl.classList.add("foto"); }
        else { avatarEl.replaceChildren(); avatarEl.textContent = E.avatar.emoji; avatarEl.classList.remove("foto"); }
        const t = daysText();
        daysEl.textContent = t; daysEl.style.display = t ? "" : "none";
      };

      // ---- traer un estado o un archivo guardado (por trozos base64, como la pestaña TikTok)
      let pulling = false;
      async function pull(entry, onFrac) {
        const CH = 1024 * 1024, parts = [];
        let off = 0;
        for (;;) {
          const b64 = bridge.readChunk(entry.source, entry.id, off, CH);
          if (!b64) break;
          const bin = atob(b64), u8 = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          parts.push(u8); off += u8.length;
          if (onFrac && entry.size) onFrac(Math.min(1, off / entry.size));
          if (entry.size && off >= entry.size) break;
          await new Promise((r) => setTimeout(r, 0));
        }
        if (!off) throw new Error("No se pudo leer el archivo. Comprueba que la carpeta siga autorizada.");
        return new File(parts, entry.name, { type: entry.mime, lastModified: Date.now() });
      }
      async function toEditor(entry, mode) {
        if (pulling) return;
        if (G.busy) { say("Espera a que termine la operación en curso."); return; }
        closeViewer();
        pulling = true;
        try {
          const wantId = mode === "mix" ? "mezcla" : (entry.isVideo ? "video" : "imagen");
          const idx = G.forms.findIndex((f) => f.id === wantId);
          if (idx < 0) { say("No se encontró el editor necesario."); return; }
          say("Leyendo " + entry.name + "…");
          const file = await pull(entry, (fr) => say("Leyendo " + entry.name + "… " + Math.round(fr * 100) + " %"));
          log("info", "elizawa:enviar-editor", { origen: entry.source, nombre: entry.name, bytes: file.size, editor: wantId });
          selectTab(idx);
          if (mode === "mix") await G.forms[idx].loadAnimation(file); else await G.forms[idx].loadFile(file);
        } catch (e) {
          say(e.message || String(e));
          log("error", "elizawa:enviar-error", e);
        } finally { pulling = false; }
      }

      // ---- visor a tamaño completo
      const viewer = h("div", { class: "eliza-viewer", style: "display:none" });
      let viewerUrl = null;
      function closeViewer() {
        viewer.style.display = "none"; viewer.replaceChildren();
        if (viewerUrl) { URL.revokeObjectURL(viewerUrl); viewerUrl = null; }
      }
      async function view(item) {
        if (pulling) return;
        pulling = true;
        try {
          say("Abriendo " + item.name + "…");
          const file = await pull(item, (fr) => say("Abriendo " + item.name + "… " + Math.round(fr * 100) + " %"));
          closeViewer();
          viewerUrl = URL.createObjectURL(file);
          const media = item.isVideo
            ? h("video", { class: "vmedia", src: viewerUrl, controls: true, playsInline: true })
            : h("img", { class: "vmedia", src: viewerUrl, alt: item.name });
          const bar = h("div", { class: "vbar" });
          if (item.source === "status" && !S.saved.has(item.id)) bar.append(h("button", { textContent: "💾 Guardar", onclick: () => { say("Guardando " + item.name + "…"); bridge.archive(item.id); closeViewer(); } }));
          bar.append(h("button", { class: "vgo", textContent: item.source === "archive" ? "Enviar al editor" : "Convertir en sticker", onclick: () => toEditor(item, "sticker") }));
          bar.append(h("button", { textContent: "🖼 Galería", onclick: () => galleryItem(item) }));
          if (item.isVideo) bar.append(h("button", { textContent: "⚡ Rápido", onclick: () => quick(item) }));
          viewer.replaceChildren(h("button", { class: "vx", textContent: "×", title: "Cerrar", onclick: closeViewer }), media, h("div", { class: "vname", textContent: item.name + " · " + fmt(item.size) }), bar);
          viewer.style.display = "flex";
          say("");
        } catch (e) { say(e.message || String(e)); log("error", "elizawa:visor", e); } finally { pulling = false; }
      }
      root.append(viewer);

      // ---- guardar en la galería del teléfono (código nativo: MediaStore)
      const blobB64 = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1] || ""); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
      const galleryItem = (it) => {
        if (!has("saveToGallery")) { say("Esta versión de la app no puede guardar en la galería. Actualiza la APK."); return; }
        say("Guardando " + it.name + " en la galería…");
        bridge.saveToGallery(it.source, it.id, it.name, it.mime);
      };
      const galleryMany = (items) => {
        if (!items.length) { say("No hay nada seleccionado."); return; }
        if (!has("saveToGallery")) { say("Esta versión de la app no puede guardar en la galería. Actualiza la APK."); return; }
        say("Guardando " + items.length + (items.length === 1 ? " archivo" : " archivos") + " en la galería…");
        items.forEach((it) => bridge.saveToGallery(it.source, it.id, it.name, it.mime));
      };
      async function galleryBlob(blob, name, mime) {
        if (!has("saveDataToGallery")) { download(blob, name); say("Esta versión de la app no puede guardar en la galería; se intentó una descarga normal."); return; }
        try { say("Guardando " + name + " en la galería…"); bridge.saveDataToGallery(name, mime, await blobB64(blob)); }
        catch (e) { say("No se pudo guardar: " + (e.message || e)); log("error", "elizawa:galeria", e); }
      }

      // ---- vista previa reproducible dentro de la propia tarjeta
      const inlineUrls = new Set();
      const dropInline = () => { inlineUrls.forEach((u) => URL.revokeObjectURL(u)); inlineUrls.clear(); };
      const playingNow = () => Array.from(root.querySelectorAll("video.eliza-inline")).some((v) => !v.paused && !v.ended);
      async function playInline(it, th) {
        if (pulling || th.querySelector("video")) return;
        pulling = true;
        try {
          say("Cargando " + it.name + "…");
          const file = await pull(it, (fr) => say("Cargando " + it.name + "… " + Math.round(fr * 100) + " %"));
          const url = URL.createObjectURL(file); inlineUrls.add(url);
          const v = h("video", { class: "eliza-inline", src: url, controls: true, playsInline: true });
          th.replaceChildren(v); th.classList.add("playing");
          v.play().catch(() => say("Toca ▶ para reproducir."));
          say(it.name + " · " + fmt(it.size));
        } catch (e) { say(e.message || String(e)); log("error", "elizawa:reproducir", e); } finally { pulling = false; }
      }

      // ---- sticker rápido: un toque, con audio del propio vídeo y duración automática
      const qImg = h("img", { class: "eliza-qimg", alt: "Sticker creado" });
      const qAudio = h("audio", { controls: true });
      const qInfo = h("div", { class: "muted" });
      const qSend = h("button", { class: "act", textContent: "Enviar a WhatsApp" });
      const qTogether = h("button", { class: "sec", textContent: "▶ Ver y oír" });
      const qDl = h("button", { class: "sec", textContent: "Descargar" });
      const qGal = h("button", { class: "sec", textContent: "🖼 Guardar en galería" });
      const qCancel = h("button", { class: "sec danger", textContent: "Cancelar", style: "display:none" });
      const qClose = h("button", { class: "sec", textContent: "Cerrar" });
      const quickBox = h("div", { class: "eliza-qbox", style: "display:none" },
        h("div", { style: "font-weight:800", textContent: "⚡ Sticker rápido" }), qImg, qAudio, qInfo,
        h("div", { class: "eliza-actions" }, qSend, qTogether, qGal, qDl, qCancel, qClose));
      let quickRes = null, quickUrls = [], quickBase = "sticker";
      const dropQuick = () => { quickRes = null; quickUrls.forEach((u) => URL.revokeObjectURL(u)); quickUrls = []; quickBox.style.display = "none"; };
      function showQuick(res, item) {
        dropQuick();
        quickRes = res; quickBase = item.name.replace(/\.[^.]+$/, "") || "sticker";
        const u1 = URL.createObjectURL(res.webp), u2 = URL.createObjectURL(res.ogg);
        quickUrls.push(u1, u2); qImg.src = u1; qAudio.src = u2;
        const i = res.info;
        qInfo.textContent = fmtT(i.duracion) + " · " + i.lado + " px" + (i.fps ? " · " + i.fps + " fps" : "") + " · sticker " + fmtB(i.webpBytes) + " · audio " + fmtB(i.oggBytes);
        quickBox.style.display = "";
      }
      qClose.addEventListener("click", dropQuick);
      qCancel.addEventListener("click", () => { if (G.abort) G.abort.abort(); });
      qTogether.addEventListener("click", () => { if (!quickRes) return; const u = qImg.src; qImg.src = ""; qImg.src = u; qAudio.currentTime = 0; qAudio.play().catch((e) => log("warn", "ui:reproducir", e)); });
      qDl.addEventListener("click", () => { if (!quickRes) return; download(quickRes.webp, quickBase + ".webp"); download(quickRes.ogg, quickBase + ".ogg"); });
      qGal.addEventListener("click", async () => {
        if (!quickRes) return;
        await galleryBlob(quickRes.webp, quickBase + ".webp", "image/webp");
        await galleryBlob(quickRes.ogg, quickBase + ".ogg", "audio/ogg");
      });
      qSend.addEventListener("click", async () => {
        if (!quickRes || G.busy) return;
        try {
          await run("enviar", async () => { await WAAS.wa.publish(quickRes, { destino: "propio", abrirReenviar: true, onProgress: (t) => say(t) }); });
          say("Enviado. Elige en el diálogo los chats a los que reenviarlo.");
        } catch (e) { say("Error al enviar: " + (e.message || e)); }
      });
      async function quick(item) {
        if (pulling) return;
        if (G.busy) { say("Espera a que termine la operación en curso."); return; }
        if (!item.isVideo) { say("El sticker rápido es para vídeos (llevan su propio sonido). En imágenes usa «Convertir en sticker» y elige un audio."); return; }
        closeViewer();
        pulling = true;
        let file;
        try {
          say("Leyendo " + item.name + "…");
          file = await pull(item, (fr) => say("Leyendo " + item.name + "… " + Math.round(fr * 100) + " %"));
        } catch (e) { say(e.message || String(e)); log("error", "elizawa:rapido-lectura", e); return; } finally { pulling = false; }
        qCancel.style.display = "";
        try {
          const res = await run("rapido", async (signal) => {
            const meta = await WAAS.probeVideo(file);
            let dur = Math.max(0.5, Math.min(meta.duration || 6, 6));
            for (let intento = 0; ; intento++) {
              try { return await WAAS.convert({ file, start: 0, duration: dur, signal, onProgress: (t) => say("⚡ " + t) }); }
              catch (e) {
                if (e.name === "AbortError" || intento >= 2) throw e;
                dur = Math.max(1, dur * 0.6);
                say("⚡ Ajustando la duración a " + dur.toFixed(1) + " s para que quepa en 1 MB…");
              }
            }
          });
          showQuick(res, item);
          say("⚡ Sticker listo. Revisa la vista previa y envíalo.");
        } catch (e) {
          say(e.name === "AbortError" ? "Cancelado" : "Error: " + (e.message || e));
          if (e.name !== "AbortError") log("error", "elizawa:rapido", e);
        } finally { qCancel.style.display = "none"; }
      }

      // ---- guardado automático (la lógica pesada está en Kotlin; aquí solo se relee la carpeta cada cierto tiempo)
      let autoTimer = null;
      const setupAuto = () => {
        if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
        if (E.auto.on && has("setAutoSave")) autoTimer = setInterval(() => { if (bridge.hasFolder()) bridge.listStatuses(); }, E.auto.min * 60000);
      };

      // ---- utilidades compartidas con los módulos
      const twoStep = (btn, idle, armed, fn) => {
        const val = (x) => (typeof x === "function" ? x() : x);
        let t = null;
        const paint = () => { if (!t) { btn.textContent = val(idle); btn.classList.remove("danger"); } };
        btn.addEventListener("click", () => {
          if (t) { clearTimeout(t); t = null; paint(); fn(); return; }
          btn.textContent = val(armed); btn.classList.add("danger");
          t = setTimeout(() => { t = null; paint(); }, 4000);
        });
        paint();
        return { refresh: paint };
      };
      const thumb = (it) => (it.preview
        ? h("div", { class: "eliza-thumb" }, h("img", { class: "eliza-preview", alt: "Vista previa de " + it.name, src: "data:image/jpeg;base64," + it.preview }), it.isVideo ? h("span", { class: "eliza-play", textContent: "▶" }) : null)
        : h("div", { class: "eliza-thumb eliza-noprev", textContent: it.isVideo ? "🎞 Vídeo" : "🖼 Imagen" }));
      // Pinta una lista como tarjetas o como rejilla de miniaturas, con casilla de selección.
      const renderItems = (box, items, o) => {
        box.replaceChildren();
        const grid = E.vista === "rejilla";
        box.classList.toggle("eliza-grid", grid);
        if (!items.length) { box.append(h("p", { class: "muted", textContent: o.empty })); return; }
        for (const it of items) {
          const chk = h("input", { type: "checkbox", class: "eliza-check", checked: o.sel.has(it.id), title: "Seleccionar" });
          chk.addEventListener("change", () => { if (chk.checked) o.sel.add(it.id); else o.sel.delete(it.id); o.onSel(); });
          const th = thumb(it);
          th.addEventListener("click", () => (it.isVideo ? playInline(it, th) : view(it)));
          const badges = h("div", { class: "eliza-badges" }, ...(o.badges ? o.badges(it) : []));
          if (grid) box.append(h("article", { class: "eliza-tile" }, h("div", { class: "eliza-tilehead" }, chk, badges), th, h("div", { class: "eliza-tname", textContent: it.name })));
          else box.append(h("article", { class: "eliza-card" }, h("div", { class: "eliza-cardhead" }, chk, badges), th,
            h("div", { style: "font-weight:700;overflow-wrap:anywhere;margin-top:8px", textContent: it.name }),
            h("div", { class: "muted", textContent: [it.isVideo ? "Vídeo" : "Imagen", fmt(it.size), fmtDate(it.modified)].filter(Boolean).join(" · ") }),
            h("div", { class: "eliza-actions" }, ...o.actions(it))));
        }
      };
      const chipRow = (defs, getCur, onPick) => {
        const btns = defs.map(([k, label]) => h("button", { class: "sec eliza-chip", textContent: label, onclick: () => onPick(k) }));
        return { btns, paint(counts) { btns.forEach((b, i) => { b.classList.toggle("on", defs[i][0] === getCur()); b.textContent = defs[i][1] + (counts && counts[defs[i][0]] != null ? " (" + counts[defs[i][0]] + ")" : ""); }); } };
      };
      const selectEl = (opts, cur, onPick) => {
        const s = h("select", null, ...opts.map(([v, t]) => h("option", { value: v, textContent: t })));
        s.value = cur; s.addEventListener("change", () => onPick(s.value));
        return s;
      };
      const saveMany = (ids) => {
        const todo = ids.filter((id) => !S.saved.has(id));
        if (!todo.length) { say("Ya está todo guardado."); return; }
        say("Guardando " + todo.length + (todo.length === 1 ? " estado…" : " estados…"));
        todo.forEach((id) => bridge.archive(id));
      };

      const C = { bridge, E, S, has, h, say, fmt, fmtDate, isToday, norm, thumb, renderItems, chipRow, selectEl, twoStep, saveMany,
        view, quick, toEditor, galleryItem, galleryMany, galleryBlob, playInline, setupAuto, renderHero, saveEliza, replaceEliza, applyElizaTheme,
        pickFolder: () => bridge.pickFolder(), registry: () => ELIZA_MODULES.map((m) => m.id) };
      C.onSettings = () => {
        renderHero(); applyElizaTheme(); setupAuto();
        if (has("setAutoSave")) bridge.setAutoSave(!!E.auto.on);
        if (WAAS.eliza.applyAnime) WAAS.eliza.applyAnime();
        C.notify("onSettings"); C.rerender();
      };
      C.setConnected = () => {};

      // ---- eventos nativos
      window.__elizaWA = {
        onEvent(type, message) {
          say(message);
          if (type === "folder") { C.setConnected(true); say(message + ". Cargando estados…"); }
          if (type === "error" && !bridge.hasFolder()) C.setConnected(false);
        },
        onList(raw) {
          let data; try { data = JSON.parse(raw); } catch (_) { say("No se pudo interpretar la lista."); return; }
          S.statuses = (data.items || []).map((it) => norm(it, "status"));
          const ids = new Set(S.statuses.map((x) => x.id));
          for (const id of Array.from(S.sel)) if (!ids.has(id)) S.sel.delete(id);
          refreshSaved();
          if (playingNow()) { S.dirty = true; C.updateBadges(); return; } // no interrumpir un vídeo que se está viendo
          say(S.statuses.length ? S.statuses.length + " estados encontrados" : "No hay estados disponibles en esa carpeta.");
          C.notify("onStatuses"); C.updateBadges(); paintWidget();
        },
        onArchived(raw) {
          let item; try { item = JSON.parse(raw); } catch (_) { say("Guardado, pero no se pudo mostrar el resultado."); return; }
          say("Guardado en ElizaWA: " + item.name); refreshSaved(); bridge.listArchive(); C.notify("onStatuses"); C.updateBadges(); paintWidget();
        },
        onArchiveList(raw) {
          let data; try { data = JSON.parse(raw); } catch (_) { say("No se pudo leer el archivo."); return; }
          S.archive = (data.items || []).map((it) => norm(it, "archive"));
          const names = new Set(S.archive.map((x) => x.id));
          for (const id of Array.from(S.selA)) if (!names.has(id)) S.selA.delete(id);
          refreshSaved();
          if (playingNow()) { S.dirty = true; C.updateBadges(); return; }
          notify("onArchive"); C.notify("onStatuses"); C.updateBadges(); paintWidget();
        },
      };

      // ---- pantalla de inicio tipo teléfono: cada módulo registrado es una "aplicación"
      refreshSaved();
      const PALETA = [["#28a8ff", "#0a5cff"], ["#7a7bff", "#3b2db8"], ["#22d3c5", "#0a7fa8"], ["#ff7ac6", "#7a3cff"], ["#ffb84d", "#e0662a"], ["#5ee08a", "#0f8f6a"]];
      const okColor = (c) => typeof c === "string" && /^#[0-9a-fA-F]{3,8}$/.test(c);
      const heroWrap = h("div", null, hero);
      const widget = h("div", { class: "eliza-widget" });
      const grid = h("div", { class: "eliza-appgrid" });
      const homeBody = h("div", null, widget, grid);
      const appHead = h("div", { class: "eliza-apphead", style: "display:none" });
      const bodies = h("div", { class: "eliza-appwin", style: "display:none" });
      const mods = [];
      const notify = (fn, ...a) => mods.forEach((m) => { try { if (m.inst[fn]) m.inst[fn](...a); } catch (e) { log("error", "elizawa:modulo-" + m.def.id, { fn, msg: e.message }); } });
      const updateBadges = () => mods.forEach((m) => { if (m.badgeEl) { const b = m.inst.badge ? m.inst.badge() : ""; m.badgeEl.textContent = b ? String(b) : ""; m.badgeEl.style.display = b ? "" : "none"; } });
      const rerender = () => { notify("onStatuses"); notify("onArchive"); updateBadges(); paintWidget(); };
      C.notify = notify; C.updateBadges = updateBadges; C.rerender = rerender;
      const unsavedCount = () => S.statuses.filter((x) => !S.saved.has(x.id)).length;
      function paintWidget() {
        const u = unsavedCount();
        const lines = [];
        if (!bridge.hasFolder()) {
          lines.push(h("div", { class: "eliza-widget-top" }, h("div", null, h("div", { style: "font-weight:800", textContent: "Conecta tus estados" }), h("div", { class: "muted", textContent: "Elige la carpeta .Statuses de WhatsApp una sola vez." })),
            h("button", { class: "act", textContent: "Conectar", onclick: () => bridge.pickFolder() })));
        } else {
          lines.push(h("div", { class: "eliza-widget-top" },
            h("div", null, h("div", { class: "eliza-widget-num", textContent: String(u) }), h("div", { class: "muted", textContent: u === 1 ? "estado nuevo sin guardar" : "estados nuevos sin guardar" })),
            u ? h("button", { class: "act", textContent: "💾 Guardar", onclick: () => C.saveMany(S.statuses.map((x) => x.id)) }) : null));
        }
        lines.push(h("div", { class: "muted", textContent: "💾 Guardado automático: " + (E.auto.on ? "activado" : "desactivado") + " · 🗂 " + S.archive.length + (S.archive.length === 1 ? " guardado" : " guardados") }));
        widget.replaceChildren(...lines);
      }
      sortedMods().forEach((def, idx) => {
        try {
          const inst = def.build(C) || {};
          if (!inst.el) return;
          inst.el.style.display = "none";
          const pal = Array.isArray(def.color) && okColor(def.color[0]) && okColor(def.color[1]) ? def.color : PALETA[idx % PALETA.length];
          const badgeEl = h("span", { class: "eliza-appbadge", style: "display:none" });
          const btn = h("button", { class: "eliza-app", title: def.title },
            h("span", { class: "eliza-icon", style: "background:linear-gradient(145deg," + pal[0] + "," + pal[1] + ")" }, def.icon, badgeEl),
            h("span", { class: "eliza-applabel", textContent: def.title }));
          btn.addEventListener("click", () => openApp(def.id));
          mods.push({ def, inst, btn, badgeEl });
          grid.append(btn); bodies.append(inst.el);
        } catch (e) { log("error", "elizawa:modulo-build", { id: def.id, msg: e.message }); }
      });
      function sortedMods() { return ELIZA_MODULES.slice().sort((a, b) => (a.order || 100) - (b.order || 100)); }
      let curApp = null;
      function goHome() {
        curApp = null; E.modulo = ""; saveEliza();
        dropInline();
        heroWrap.style.display = ""; homeBody.style.display = ""; appHead.style.display = "none"; bodies.style.display = "none";
        mods.forEach((x) => { x.inst.el.style.display = "none"; });
        if (S.dirty) { S.dirty = false; rerender(); }
        updateBadges(); paintWidget();
      }
      function openApp(id) {
        const m = mods.find((x) => x.def.id === id);
        if (!m) { goHome(); return; }
        dropInline();
        curApp = id; E.modulo = id; saveEliza();
        heroWrap.style.display = "none"; homeBody.style.display = "none"; appHead.style.display = ""; bodies.style.display = "";
        mods.forEach((x) => { x.inst.el.style.display = x === m ? "" : "none"; });
        appHead.replaceChildren(
          h("button", { class: "sec eliza-back", textContent: "← Inicio", onclick: goHome }),
          h("span", { class: "eliza-apptitle", textContent: m.def.icon + " " + m.def.title }));
        bodies.classList.remove("slide"); void bodies.offsetWidth; bodies.classList.add("slide");
        if (S.dirty) { S.dirty = false; rerender(); }
        if (m.inst.show) { try { m.inst.show(); } catch (e) { log("error", "elizawa:modulo-show", { id, msg: e.message }); } }
      }
      C.openApp = openApp; C.goHome = goHome; WAAS.eliza.openApp = openApp;
      renderHero();
      if (has("setAutoSave")) { try { bridge.setAutoSave(!!E.auto.on); } catch (_) { /* nada */ } }
      setupAuto();
      if (E.auto.on && has("setAutoSave")) setTimeout(() => { if (bridge.hasFolder()) bridge.listStatuses(); }, 3000);
      goHome(); updateBadges();
      return {
        id: "elizawa", title: "ElizaWA",
        el: h("div", { class: "elizawa-blue", style: "display:none" }, heroWrap, appHead, status, quickBox, homeBody, bodies),
        refresh() {},
        show(on) {
          this.el.style.display = on ? "" : "none";
          if (on) { bridge.listArchive(); if (bridge.hasFolder()) bridge.listStatuses(); paintWidget(); }
          else { closeViewer(); dropInline(); }
        },
        stop() {},
      };
    }

    // ------------------------------------------------------------ módulo 📥 Estados
    function moduloEstados(C) {
      const { S, E, bridge, h, say } = C;
      const chooseBtn = h("button", { class: "act", textContent: "Conectar carpeta de estados", onclick: () => bridge.pickFolder() });
      const refreshBtn = h("button", { class: "sec", textContent: "Actualizar", onclick: () => { say("Leyendo estados…"); bridge.listStatuses(); } });
      C.setConnected = (v) => { chooseBtn.style.display = v ? "none" : ""; refreshBtn.style.display = v ? "" : "none"; };
      C.setConnected(bridge.hasFolder());

      const search = h("input", { type: "text", placeholder: "🔎 Buscar por nombre…", autocomplete: "off" });
      search.addEventListener("input", () => { S.q = search.value.trim().toLowerCase(); render(); });
      const chips = C.chipRow([["todos", "Todos"], ["imagen", "Imágenes"], ["video", "Vídeos"], ["hoy", "Hoy"], ["nuevos", "Sin guardar"]], () => S.filtro, (k) => { S.filtro = k; render(); });
      const order = C.selectEl([["recientes", "Más recientes"], ["antiguos", "Más antiguos"], ["pesados", "Más pesados"]], S.orden, (v) => { S.orden = v; render(); });
      const viewBtn = h("button", { class: "sec", onclick: () => { E.vista = E.vista === "rejilla" ? "tarjetas" : "rejilla"; C.saveEliza(); C.rerender(); } });
      const selInfo = h("span", { class: "muted" });
      const selAll = h("button", { class: "sec", textContent: "Seleccionar visibles", onclick: () => { visible().forEach((x) => S.sel.add(x.id)); render(); } });
      const selNone = h("button", { class: "sec", textContent: "Quitar selección", onclick: () => { S.sel.clear(); render(); } });
      const saveSel = h("button", { class: "act", onclick: () => { C.saveMany(Array.from(S.sel)); S.sel.clear(); render(); } });
      const galSel = h("button", { class: "sec", onclick: () => C.galleryMany(S.statuses.filter((x) => S.sel.has(x.id))) });
      const selBar = h("div", { class: "eliza-selbar", style: "display:none" }, selInfo, saveSel, galSel, selAll, selNone);
      const saveNew = h("button", { class: "act", onclick: () => C.saveMany(S.statuses.map((x) => x.id)) });
      const count = h("div", { class: "muted" });
      const list = h("div");

      const passes = (it) => {
        const f = S.filtro;
        const okF = f === "todos" || (f === "imagen" && !it.isVideo) || (f === "video" && it.isVideo) || (f === "hoy" && C.isToday(it.modified)) || (f === "nuevos" && !S.saved.has(it.id));
        return okF && (!S.q || it.name.toLowerCase().includes(S.q));
      };
      const sorters = { recientes: (a, b) => b.modified - a.modified, antiguos: (a, b) => a.modified - b.modified, pesados: (a, b) => b.size - a.size };
      const visible = () => S.statuses.filter(passes).sort(sorters[S.orden] || sorters.recientes);
      const unsaved = () => S.statuses.filter((x) => !S.saved.has(x.id)).length;

      function render() {
        const items = visible();
        chips.paint({ todos: S.statuses.length, imagen: S.statuses.filter((x) => !x.isVideo).length, video: S.statuses.filter((x) => x.isVideo).length, hoy: S.statuses.filter((x) => C.isToday(x.modified)).length, nuevos: unsaved() });
        viewBtn.textContent = E.vista === "rejilla" ? "☰ Tarjetas" : "▦ Rejilla";
        const n = S.sel.size;
        selBar.style.display = n ? "" : "none";
        selInfo.textContent = n + (n === 1 ? " seleccionado" : " seleccionados");
        saveSel.textContent = "💾 Guardar (" + n + ")"; galSel.textContent = "🖼 Galería (" + n + ")";
        const u = unsaved();
        saveNew.style.display = u ? "" : "none"; saveNew.textContent = "💾 Guardar todos los nuevos (" + u + ")";
        count.textContent = S.statuses.length ? items.length + " de " + S.statuses.length + " estados" : "";
        C.renderItems(list, items, {
          sel: S.sel, onSel: render, empty: S.statuses.length ? "Nada coincide con el filtro." : "Aún no hay estados cargados.",
          badges: (it) => [S.saved.has(it.id) ? h("span", { class: "eliza-saved", textContent: "✓ Guardado" }) : h("span", { class: "eliza-new", textContent: "Nuevo" })],
          actions: (it) => [
            h("button", { class: "sec", textContent: S.saved.has(it.id) ? "✓ Guardado" : "💾 Guardar", disabled: S.saved.has(it.id), onclick: () => { say("Guardando " + it.name + "…"); bridge.archive(it.id); } }),
            h("button", { class: "act", textContent: "Convertir en sticker", onclick: () => C.toEditor(it, "sticker") }),
            ...(it.isVideo ? [h("button", { class: "sec", textContent: "⚡ Rápido", onclick: () => C.quick(it) }), h("button", { class: "sec", textContent: "Con otro audio", onclick: () => C.toEditor(it, "mix") })] : []),
            h("button", { class: "sec", textContent: "👁 Ver", onclick: () => C.view(it) }),
            h("button", { class: "sec", textContent: "🖼 Galería", onclick: () => C.galleryItem(it) }),
          ],
        });
      }
      return {
        el: h("div", null,
          h("div", { class: "eliza-bar" }, chooseBtn, refreshBtn, viewBtn),
          search, h("div", { class: "eliza-bar" }, chips.btns), h("div", { class: "eliza-bar" }, order),
          saveNew, selBar, count, list),
        show: render, onStatuses: render, onSettings: render,
        badge: unsaved,
      };
    }

    // ------------------------------------------------------------ módulo 🗂 Archivo
    function moduloArchivo(C) {
      const { S, E, bridge, h, say } = C;
      const search = h("input", { type: "text", placeholder: "🔎 Buscar en el archivo…", autocomplete: "off" });
      search.addEventListener("input", () => { S.qA = search.value.trim().toLowerCase(); render(); });
      const chips = C.chipRow([["todos", "Todos"], ["fav", "⭐ Favoritos"], ["imagen", "Imágenes"], ["video", "Vídeos"]], () => S.fA, (k) => { S.fA = k; render(); });
      const order = C.selectEl([["recientes", "Más recientes"], ["antiguos", "Más antiguos"], ["pesados", "Más pesados"]], S.ordA, (v) => { S.ordA = v; render(); });
      const viewBtn = h("button", { class: "sec", onclick: () => { E.vista = E.vista === "rejilla" ? "tarjetas" : "rejilla"; C.saveEliza(); C.rerender(); } });
      const refreshBtn = h("button", { class: "sec", textContent: "Actualizar archivo", onclick: () => bridge.listArchive() });
      const selInfo = h("span", { class: "muted" });
      const selAll = h("button", { class: "sec", textContent: "Seleccionar visibles", onclick: () => { visible().forEach((x) => S.selA.add(x.id)); render(); } });
      const selNone = h("button", { class: "sec", textContent: "Quitar selección", onclick: () => { S.selA.clear(); render(); } });
      const delSel = h("button", { class: "sec" });
      const delCtl = C.twoStep(delSel, () => "🗑 Borrar (" + S.selA.size + ")", () => "¿Seguro? Borrar " + S.selA.size, () => {
        const names = Array.from(S.selA);
        E.fav = E.fav.filter((f) => !names.includes(f)); C.saveEliza();
        say("Borrando " + names.length + (names.length === 1 ? " archivo…" : " archivos…"));
        names.forEach((n) => bridge.deleteArchive(n)); S.selA.clear();
      });
      const galSelA = h("button", { class: "sec", onclick: () => C.galleryMany(S.archive.filter((x) => S.selA.has(x.id))) });
      const selBar = h("div", { class: "eliza-selbar", style: "display:none" }, selInfo, galSelA, delSel, selAll, selNone);
      const count = h("div", { class: "muted" });
      const list = h("div");

      const isFav = (n) => E.fav.includes(n);
      const toggleFav = (n) => { E.fav = isFav(n) ? E.fav.filter((x) => x !== n) : E.fav.concat(n); C.saveEliza(); render(); };
      const passes = (it) => {
        const f = S.fA;
        const okF = f === "todos" || (f === "fav" && isFav(it.name)) || (f === "imagen" && !it.isVideo) || (f === "video" && it.isVideo);
        return okF && (!S.qA || it.name.toLowerCase().includes(S.qA));
      };
      const sorters = { recientes: (a, b) => b.modified - a.modified, antiguos: (a, b) => a.modified - b.modified, pesados: (a, b) => b.size - a.size };
      const visible = () => S.archive.filter(passes).sort(sorters[S.ordA] || sorters.recientes);

      function render() {
        const items = visible();
        chips.paint({ todos: S.archive.length, fav: S.archive.filter((x) => isFav(x.name)).length, imagen: S.archive.filter((x) => !x.isVideo).length, video: S.archive.filter((x) => x.isVideo).length });
        viewBtn.textContent = E.vista === "rejilla" ? "☰ Tarjetas" : "▦ Rejilla";
        const n = S.selA.size;
        selBar.style.display = n ? "" : "none";
        selInfo.textContent = n + (n === 1 ? " seleccionado" : " seleccionados");
        delCtl.refresh(); galSelA.textContent = "🖼 Galería (" + n + ")";
        count.textContent = S.archive.length ? items.length + " de " + S.archive.length + (S.archive.length === 1 ? " guardado" : " guardados") + " · " + C.fmt(S.archive.reduce((a, x) => a + x.size, 0)) : "";
        C.renderItems(list, items, {
          sel: S.selA, onSel: render, empty: S.archive.length ? "Nada coincide con el filtro." : "Todavía no has guardado estados.",
          badges: (it) => [isFav(it.name) ? h("span", { class: "eliza-star", textContent: "⭐" }) : null],
          actions: (it) => {
            const del = h("button", { class: "sec" });
            C.twoStep(del, "Borrar", "¿Seguro? Toca otra vez", () => { E.fav = E.fav.filter((x) => x !== it.name); C.saveEliza(); say("Borrando " + it.name + "…"); bridge.deleteArchive(it.name); });
            return [
              h("button", { class: "act", textContent: "Enviar al editor", onclick: () => C.toEditor(it, "sticker") }),
              ...(it.isVideo ? [h("button", { class: "sec", textContent: "⚡ Rápido", onclick: () => C.quick(it) }), h("button", { class: "sec", textContent: "Con otro audio", onclick: () => C.toEditor(it, "mix") })] : []),
              h("button", { class: "sec", textContent: isFav(it.name) ? "★ Favorito" : "☆ Favorito", onclick: () => toggleFav(it.name) }),
              h("button", { class: "sec", textContent: "👁 Ver", onclick: () => C.view(it) }),
              h("button", { class: "sec", textContent: "🖼 Galería", onclick: () => C.galleryItem(it) }),
              del,
            ];
          },
        });
      }
      return {
        el: h("div", null, h("div", { class: "eliza-bar" }, refreshBtn, viewBtn), search, h("div", { class: "eliza-bar" }, chips.btns), h("div", { class: "eliza-bar" }, order),
          h("div", { class: "muted", textContent: "Copias guardadas en el almacenamiento privado de la app. Borrar aquí nunca toca la carpeta de WhatsApp." }), selBar, count, list),
        show: render, onArchive: render, onSettings: render,
        badge: () => S.archive.length || "",
      };
    }

    // ------------------------------------------------------------ módulo 🧰 ElizaWA Tools
    function moduloTools(C) {
      const { S, E, bridge, h, say, has } = C;
      let openTool = "auto";
      const tool = (id, title, desc, ...body) => {
        const article = h("article", { class: "eliza-tool eliza-accordion" });
        const head = h("button", { class: "eliza-accordion-head", type:"button", "aria-expanded": id === openTool ? "true" : "false" },
          h("span", {textContent:title}), h("span", {class:"eliza-chevron",textContent:"⌄"}));
        const content = h("div", {class:"eliza-accordion-body",style:id === openTool ? "" : "display:none"},
          desc ? h("div",{class:"muted",textContent:desc}) : null, ...body);
        head.addEventListener("click",()=>{
          openTool = openTool === id ? "" : id;
          root.querySelectorAll(".eliza-accordion").forEach((a)=>{
            const b=a.querySelector(".eliza-accordion-head"), c=a.querySelector(".eliza-accordion-body");
            const yes=a===article && openTool===id;
            if(b)b.setAttribute("aria-expanded",yes?"true":"false");
            if(c)c.style.display=yes?"":"none";
          });
        });
        article.append(head,content); return article;
      };

      // 1) guardado automático
      const autoOn = h("input", { type: "checkbox", checked: !!E.auto.on });
      const autoMin = C.selectEl([["2", "cada 2 min"], ["5", "cada 5 min"], ["15", "cada 15 min"], ["30", "cada 30 min"]], String(E.auto.min), (v) => { E.auto.min = +v; C.saveEliza(); C.setupAuto(); });
      const autoNote = h("div", { class: "muted" });
      const autoNow = h("button", { class: "sec", textContent: "Guardar ahora los nuevos", onclick: () => C.saveMany(S.statuses.map((x) => x.id)) });
      const paintAuto = () => {
        autoOn.checked = !!E.auto.on; autoMin.value = String(E.auto.min);
        autoNote.textContent = !has("setAutoSave") ? "Esta versión de la app no incluye el guardado automático nativo (actualiza la APK)."
          : E.auto.on ? "Activado: los estados nuevos se copian solos mientras la app esté abierta y al abrirla. Al activarlo se guardan también los estados que ya hay."
          : "Desactivado. Actívalo para no perder estados antes de que WhatsApp los borre (a las 24 h).";
        autoOn.disabled = !has("setAutoSave");
      };
      autoOn.addEventListener("change", () => {
        E.auto.on = autoOn.checked; C.saveEliza();
        if (has("setAutoSave")) bridge.setAutoSave(E.auto.on);
        C.setupAuto(); paintAuto();
        if (E.auto.on && bridge.hasFolder()) { say("Guardado automático activado. Revisando estados…"); bridge.listStatuses(); }
      });
      const tAuto = tool("auto", "💾 Guardado automático", "Copia los estados nuevos al archivo sin que toques nada.",
        h("label", { class: "chk" }, autoOn, h("span", null, "Guardar estados nuevos automáticamente")), autoMin, autoNote, h("div", { class: "eliza-actions" }, autoNow));

      // 2) estadísticas
      const statsBox = h("div", { class: "eliza-stats" });
      const stat = (v, l) => h("div", { class: "eliza-stat" }, h("b", { textContent: String(v) }), h("span", { textContent: l }));
      const paintStats = () => {
        const sImg = S.statuses.filter((x) => !x.isVideo).length, sVid = S.statuses.length - sImg;
        const aImg = S.archive.filter((x) => !x.isVideo).length, aVid = S.archive.length - aImg;
        statsBox.replaceChildren(
          stat(S.statuses.length, "estados ahora (" + sImg + " img · " + sVid + " vídeo)"), stat(S.statuses.filter((x) => !S.saved.has(x.id)).length, "sin guardar"),
          stat(S.archive.length, "guardados (" + aImg + " img · " + aVid + " vídeo)"), stat(C.fmt(S.archive.reduce((a, x) => a + x.size, 0)), "espacio usado"),
          stat(E.fav.filter((f) => S.archive.some((x) => x.name === f)).length, "favoritos"), stat(S.statuses.filter((x) => C.isToday(x.modified)).length, "estados de hoy"));
      };
      const tStats = tool("stats", "📊 Estadísticas", "Un vistazo a tus estados y a tu archivo.", statsBox);

      // 3) limpieza de archivo antiguo
      const daysSel = C.selectEl([["7", "más de 7 días"], ["15", "más de 15 días"], ["30", "más de 30 días"], ["60", "más de 60 días"], ["90", "más de 90 días"]], "30", () => paintClean());
      const cleanInfo = h("div", { class: "muted" });
      const cleanBtn = h("button", { class: "sec" });
      const oldItems = () => { const lim = Date.now() - (+daysSel.value) * 864e5; return S.archive.filter((x) => x.modified > 0 && x.modified < lim && !E.fav.includes(x.name)); };
      const cleanCtl = C.twoStep(cleanBtn, () => "🧹 Borrar " + oldItems().length + " antiguos", () => "¿Seguro? Borrar " + oldItems().length, () => {
        const names = oldItems().map((x) => x.name);
        say("Borrando " + names.length + " archivos antiguos…"); names.forEach((n) => bridge.deleteArchive(n));
      });
      const paintClean = () => { const n = oldItems().length; cleanInfo.textContent = n ? n + " guardados coinciden (los favoritos ⭐ se conservan)." : "No hay guardados tan antiguos."; cleanBtn.style.display = n ? "" : "none"; cleanCtl.refresh(); };
      const tClean = tool("clean", "🧹 Limpieza del archivo", "Borra copias viejas para liberar espacio. Los favoritos no se tocan.", daysSel, cleanInfo, h("div", { class: "eliza-actions" }, cleanBtn));

      // 4) copia de ajustes
      const ta = h("textarea", { placeholder: "Aquí aparecen tus ajustes. Pega aquí unos ajustes para aplicarlos.", spellcheck: false });
      const cfgNote = h("div", { class: "muted" });
      const showCfg = h("button", { class: "sec", textContent: "Mostrar mis ajustes", onclick: () => { ta.value = JSON.stringify(E); cfgNote.textContent = "Cópialos o guárdalos donde quieras."; } });
      const copyCfg = h("button", { class: "sec", textContent: "Copiar", onclick: async () => {
        if (!ta.value) ta.value = JSON.stringify(E);
        try { await navigator.clipboard.writeText(ta.value); cfgNote.textContent = "Copiado al portapapeles."; }
        catch (_) { ta.focus(); ta.select(); try { cfgNote.textContent = document.execCommand("copy") ? "Copiado." : "Selecciónalo y cópialo a mano."; } catch (e) { cfgNote.textContent = "Selecciónalo y cópialo a mano."; } }
      } });
      const applyCfg = h("button", { class: "act", textContent: "Aplicar ajustes pegados", onclick: () => {
        let obj; try { obj = JSON.parse(ta.value); } catch (_) { cfgNote.textContent = "Eso no parece un JSON válido."; return; }
        if (!obj || typeof obj !== "object") { cfgNote.textContent = "Ajustes no válidos."; return; }
        C.replaceEliza(obj); C.onSettings(); cfgNote.textContent = "Ajustes aplicados.";
      } });
      const tCfg = tool("cfg", "📦 Copia de ajustes", "Guarda o pasa tu personalización (nombre, foto, tonos, marca de agua, favoritos) a otro dispositivo.", ta, h("div", { class: "eliza-actions" }, showCfg, copyCfg, applyCfg), cfgNote);

      // 5) diagnóstico del puente nativo
      const diagBox = h("div", { class: "eliza-diag" });
      const NEED = ["available", "hasFolder", "pickFolder", "listStatuses", "archive", "listArchive", "readChunk", "deleteArchive", "savedIds", "setAutoSave", "autoSaveEnabled", "saveToGallery", "saveDataToGallery"];
      const paintDiag = () => {
        const miss = NEED.filter((n) => !has(n));
        diagBox.replaceChildren(h("div", { class: miss.length ? "bad" : "ok", textContent: miss.length ? "Faltan " + miss.length + " funciones nativas: actualiza la APK." : "✔ Puente nativo completo (" + NEED.length + " funciones)" }),
          ...NEED.map((n) => h("div", { class: has(n) ? "ok" : "bad", textContent: (has(n) ? "✔ " : "✘ ") + n })),
          h("div", { class: "muted", textContent: "Módulos cargados: " + C.registry().join(", ") }));
      };
      const tDiag = tool("diag", "🩺 Diagnóstico del puente", "Comprueba que la app y la interfaz hablan el mismo idioma.", diagBox);

      // 6) atajos y restablecer
      const reset = h("button", { class: "sec" });
      C.twoStep(reset, "Restablecer ElizaWA", "¿Seguro? Se borran tus ajustes", () => { C.replaceEliza({}); C.onSettings(); cfgNote.textContent = "Ajustes restablecidos."; });
      const tMisc = tool("misc", "⚙️ Atajos", "Acciones rápidas de mantenimiento.",
        h("div", { class: "eliza-actions" },
          h("button", { class: "sec", textContent: "Releer estados", onclick: () => { say("Leyendo estados…"); bridge.listStatuses(); } }),
          h("button", { class: "sec", textContent: "Cambiar carpeta", onclick: () => bridge.pickFolder() }),
          h("button", { class: "sec", textContent: "🖼 Todo el archivo → galería", onclick: () => C.galleryMany(S.archive) }), reset));

      const navSelect = C.selectEl([["top","Pestañas arriba"],["bottom","Pestañas abajo"],["menu","Panel de tres puntos"]], E.ui.nav, (v)=>{E.ui.nav=v;C.saveEliza();applyNavLayout();});
      const tNav = tool("nav", "▦ Barra de navegación", "Elige cómo mostrar las pestañas de la aplicación.", navSelect);

      const all = () => { paintAuto(); paintStats(); paintClean(); paintDiag(); };
      return {
        el: h("div", null, h("div", { class: "muted", textContent: "ElizaWA Tools · herramientas del módulo. Aquí se suman las funciones avanzadas." }), tAuto, tStats, tClean, tCfg, tDiag, tMisc, tNav,
          h("article",{class:"eliza-tool dcpi-notice"},h("h5",{textContent:"TikTok Web · próximamente"}),h("p",{textContent:"Se viene un proyecto conjunto con WhatsApp Web para ampliar las herramientas de ElizaWA."}))),
        show: all, onStatuses: () => { paintStats(); }, onArchive: () => { paintStats(); paintClean(); }, onSettings: all,
      };
    }

    // ------------------------------------------------------------ módulo 🎨 Estilo
    function moduloEstilo(C) {
      const { E, h } = C;
      // emoji o foto del encabezado
      const emojiBtns = ELIZA_EMOJIS.map((e) => h("button", { class: "sec", textContent: e, onclick: () => { E.avatar.emoji = e; E.avatar.tipo = "emoji"; C.saveEliza(); C.renderHero(); paintAvatar(); } }));
      const emojiIn = h("input", { type: "text", maxLength: 8, placeholder: "Otro emoji…", autocomplete: "off" });
      emojiIn.addEventListener("input", () => { const v = emojiIn.value.trim(); if (!v) return; E.avatar.emoji = Array.from(v).slice(0, 4).join(""); E.avatar.tipo = "emoji"; C.saveEliza(); C.renderHero(); paintAvatar(); });
      const fileIn = h("input", { type: "file", accept: "image/*", style: "display:none" });
      const photoNote = h("div", { class: "muted" });
      fileIn.addEventListener("change", async () => {
        const f = fileIn.files && fileIn.files[0]; fileIn.value = "";
        if (!f) return;
        try {
          const bmp = await createImageBitmap(f);
          const s = Math.min(bmp.width, bmp.height), c = document.createElement("canvas");
          c.width = c.height = 96;
          c.getContext("2d").drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 96, 96);
          E.avatar.foto = c.toDataURL("image/jpeg", 0.82); E.avatar.tipo = "foto";
          C.saveEliza(); C.renderHero(); paintAvatar(); photoNote.textContent = "Foto aplicada.";
        } catch (e) { photoNote.textContent = "No se pudo leer esa foto."; }
      });
      const pickPhoto = h("button", { class: "sec", textContent: "📷 Elegir foto…", onclick: () => fileIn.click() });
      const noPhoto = h("button", { class: "sec", textContent: "Quitar foto", onclick: () => { E.avatar.foto = ""; E.avatar.tipo = "emoji"; C.saveEliza(); C.renderHero(); paintAvatar(); } });
      const paintAvatar = () => { emojiBtns.forEach((b, i) => b.classList.toggle("on", E.avatar.tipo === "emoji" && ELIZA_EMOJIS[i] === E.avatar.emoji)); noPhoto.style.display = E.avatar.foto ? "" : "none"; };

      // textos
      const nameIn = h("input", { type: "text", maxLength: 24, value: E.nombre, placeholder: "Nombre (opcional)", autocomplete: "off" });
      const dedIn = h("input", { type: "text", maxLength: 140, value: E.dedicatoria, placeholder: "Una dedicatoria (opcional)", autocomplete: "off" });
      nameIn.addEventListener("input", () => { E.nombre = nameIn.value; C.saveEliza(); C.renderHero(); });
      dedIn.addEventListener("input", () => { E.dedicatoria = dedIn.value; C.saveEliza(); C.renderHero(); });
      const frases = ELIZA_FRASES.map((f) => h("button", { class: "sec eliza-chip", textContent: f, onclick: () => { dedIn.value = f; E.dedicatoria = f; C.saveEliza(); C.renderHero(); } }));
      const dateIn = h("input", { type: "date", value: E.aniversario });
      dateIn.addEventListener("change", () => { E.aniversario = /^\d{4}-\d{2}-\d{2}$/.test(dateIn.value) ? dateIn.value : ""; C.saveEliza(); C.renderHero(); });

      // tono azul
      const toneKeys = Object.keys(ELIZA_TONES);
      const toneBtns = toneKeys.map((k) => h("button", { class: "sec eliza-tone eliza-tone-" + k, textContent: ELIZA_TONES[k], onclick: () => { E.tono = k; C.saveEliza(); paintTone(); C.applyElizaTheme(); } }));
      const paintTone = () => toneBtns.forEach((b, i) => b.classList.toggle("on", toneKeys[i] === E.tono));

      // marca de agua
      const wmOn = h("input", { type: "checkbox", checked: !!E.wm.on });
      const wmText = h("input", { type: "text", maxLength: 28, value: E.wm.text, placeholder: "DCPI · ElizaWA", autocomplete: "off" });
      const wmPos = C.selectEl(WM_POS, E.wm.pos, () => wmChanged());
      const colorKeys = Object.keys(WM_COLORS);
      const wmColors = colorKeys.map((k) => h("button", { class: "sec eliza-chip", textContent: WM_COLORS[k][2], onclick: () => { E.wm.color = k; wmChanged(); } }));
      const wmTam = h("input", { type: "range", min: 4, max: 10, step: 1, value: E.wm.tam });
      const wmOp = h("input", { type: "range", min: 40, max: 100, step: 5, value: Math.round(E.wm.op * 100) });
      const wmState = h("div", { class: "muted" });
      const prevCanvas = h("canvas", { class: "eliza-wm-prev", width: 240, height: 240 });
      const drawPreview = () => {
        const c = prevCanvas.getContext("2d");
        const g = c.createLinearGradient(0, 0, 240, 240);
        g.addColorStop(0, "#124b7d"); g.addColorStop(1, "#061326");
        c.clearRect(0, 0, 240, 240); c.fillStyle = g; c.fillRect(0, 0, 240, 240);
        c.font = "84px serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.globalAlpha = 0.5; c.fillText(E.avatar.emoji || "💙", 120, 112); c.globalAlpha = 1;
        WAAS.watermark.draw(c, 240, 240, true);
        wmColors.forEach((b, i) => b.classList.toggle("on", colorKeys[i] === E.wm.color));
        wmState.textContent = !String(E.wm.text).trim() ? "Escribe un texto para la marca." : E.wm.on ? "Activada: se dibujará en cada sticker nuevo (cualquier pestaña)." : "Desactivada: así se vería si la activas.";
      };
      function wmChanged() { E.wm.on = wmOn.checked; E.wm.text = wmText.value; E.wm.pos = wmPos.value; E.wm.tam = clampN(wmTam.value, 4, 10, 6); E.wm.op = clampN(wmOp.value / 100, 0.4, 1, 1); C.saveEliza(); drawPreview(); }
      wmOn.addEventListener("change", wmChanged); wmText.addEventListener("input", wmChanged); wmTam.addEventListener("input", wmChanged); wmOp.addEventListener("input", wmChanged);

      const U = E.ui;
      const glassStyle = C.selectEl([["soft","Glass suave"],["clear","Glass transparente"],["crystal","Glass cristalino"]], U.glass, (v)=>{U.glass=v;C.saveEliza();WAAS.eliza.applyAnime();});
      const accentIn = h("input",{type:"color",value:U.accent});
      const accent2In = h("input",{type:"color",value:U.accent2});
      const wallpaperIn = h("input",{type:"text",value:U.wallpaper,placeholder:"URL HTTPS directa de imagen o vídeo"});
      const wallpaperKind = C.selectEl([["image","Imagen"],["video","Vídeo MP4/WebM"]],U.wallpaperKind,(v)=>{U.wallpaperKind=v;C.saveEliza();WAAS.eliza.applyAnime();});
      const wallpaperSound = h("input",{type:"checkbox",checked:U.wallpaperSound});
      const bannerUrl = h("input",{type:"text",value:U.bannerUrl,placeholder:"URL HTTPS de banner"});
      const bannerKind = C.selectEl([["image","Banner estático"],["video","Banner animado (vídeo)"]],U.bannerKind,(v)=>{U.bannerKind=v;C.saveEliza();renderPromoBanner();});
      const bannerSound = h("input",{type:"checkbox",checked:U.bannerSound});
      bannerUrl.addEventListener("change",()=>{U.bannerUrl=bannerUrl.value.trim().startsWith("https://")?bannerUrl.value.trim():"";C.saveEliza();renderPromoBanner();});
      bannerSound.addEventListener("change",()=>{U.bannerSound=bannerSound.checked;C.saveEliza();renderPromoBanner();});
      accentIn.addEventListener("input",()=>{U.accent=accentIn.value;C.saveEliza();WAAS.eliza.applyAnime();C.applyElizaTheme();});
      accent2In.addEventListener("input",()=>{U.accent2=accent2In.value;C.saveEliza();WAAS.eliza.applyAnime();C.applyElizaTheme();});
      wallpaperIn.addEventListener("change",()=>{U.wallpaper=wallpaperIn.value.trim().startsWith("https://")?wallpaperIn.value.trim():"";C.saveEliza();WAAS.eliza.applyAnime();});
      wallpaperSound.addEventListener("change",()=>{U.wallpaperSound=wallpaperSound.checked;C.saveEliza();WAAS.eliza.applyAnime();});
      const sync = () => {
        nameIn.value = E.nombre; dedIn.value = E.dedicatoria; dateIn.value = E.aniversario;
        wmOn.checked = !!E.wm.on; wmText.value = E.wm.text; wmPos.value = E.wm.pos; wmTam.value = E.wm.tam; wmOp.value = Math.round(E.wm.op * 100);
        wallpaperIn.value=U.wallpaper; wallpaperSound.checked=U.wallpaperSound;
        bannerUrl.value=U.bannerUrl; bannerSound.checked=U.bannerSound;
        paintTone(); paintAvatar(); drawPreview();
      };
      sync();
      const sec = (title, ...b) => h("article", { class: "eliza-tool" }, h("h4", { textContent: title }), ...b);
      const field = (t, el) => h("label", { class: "eliza-field" }, h("span", { class: "muted", textContent: t }), el);
      return {
        el: h("div", null,
          sec("💙 Encabezado", h("div", { class: "eliza-emojis" }, emojiBtns), field("Otro emoji", emojiIn), h("div", { class: "eliza-actions" }, pickPhoto, noPhoto), fileIn, photoNote),
          sec("✍️ Textos", field("Nombre", nameIn), field("Dedicatoria", dedIn), h("div", { class: "eliza-actions" }, frases), field("Fecha especial (cuenta los días juntos)", dateIn)),
          sec("🎨 Tono de azul", h("div", { class: "eliza-tones" }, toneBtns)),
          sec("🧊 Estilos Glass", field("Tipo de cristal",glassStyle),field("Color principal",accentIn),field("Color secundario",accent2In)),
          sec("🌌 Wallpapers",field("URL HTTPS de fondo",wallpaperIn),field("Tipo de fondo",wallpaperKind),h("label",{class:"chk"},wallpaperSound,h("span",null,"Permitir sonido del vídeo"))),
          sec("▰ Banners",field("URL HTTPS del banner",bannerUrl),field("Tipo",bannerKind),h("label",{class:"chk"},bannerSound,h("span",null,"Permitir sonido del banner"))),
          sec("💧 Marca de agua",
            h("label", { class: "chk" }, wmOn, h("span", null, "Poner marca de agua en los stickers que cree (opcional).")),
            field("Texto de la marca", wmText), field("Posición", wmPos), h("div", { class: "muted", textContent: "Color" }), h("div", { class: "eliza-tones" }, wmColors),
            field("Tamaño", wmTam), field("Opacidad", wmOp), prevCanvas, wmState)),
        show: drawPreview, onSettings: sync,
      };
    }

    // ============================================================ DCPI SERVER · interfaz
    // ============================================================ ANIME · capas de fondo con transición suave
    // Los fondos son recursos de la propia app (SVG incluidos en anime.js). Solo se dibuja dentro del panel de ElizaWA
    // (shadow DOM): no se toca el DOM, los estilos ni los datos de WhatsApp Web.
    let animeLayers = null, animeIdx = 0, animeToken = 0, animeCurrent = null, animeVideo = null;
    const hexRgba = (hex, a) => { const m = /^#([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return "rgba(124,208,255," + a + ")"; const n = parseInt(m[1], 16); return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")"; };

    function mountAnime(overlayEl) {
      const a = h("div", { class: "anime-layer", "aria-hidden": "true" }), b = h("div", { class: "anime-layer", "aria-hidden": "true" });
      animeVideo = h("video", { class:"anime-video", playsInline:true, loop:true, muted:true, controls:true, preload:"metadata" });
      overlayEl.insertBefore(animeVideo, overlayEl.firstChild);
      overlayEl.insertBefore(b, overlayEl.firstChild); overlayEl.insertBefore(a, overlayEl.firstChild);
      animeLayers = [a, b];
      WAAS.eliza.applyAnime = applyAnime;
      applyAnime();
    }

    /** Aplica los ajustes de fondo. Si el fondo cambia, hace un fundido cruzado entre dos capas (sin parpadeos: decodifica antes). */
    async function applyAnime() {
      const A = WAAS.anime, cfg = elizaState.anime, tok = ++animeToken;
      const ov = root.querySelector(".overlay"), pn = root.querySelector(".panel");
      if (!ov || !pn || !animeLayers || !cfg) return;
      const uiCfg = elizaState.ui || {};
      const tabId = G.forms[active] && G.forms[active].id;
      const tabWall = tabId && uiCfg.tabs && uiCfg.tabs[tabId];
      const customUrl = tabWall && tabWall.url ? tabWall.url : uiCfg.wallpaper;
      const customKind = tabWall && tabWall.url ? tabWall.kind : uiCfg.wallpaperKind;
      const wallFit = tabWall && tabWall.url ? tabWall.fit : uiCfg.wallpaperFit;
      const wallPos = tabWall && tabWall.url ? tabWall.pos : uiCfg.wallpaperPos;
      const fondo = customUrl ? null : (A && cfg.fondo !== "original" ? A.get(cfg.fondo) : null);
      const custom = !!customUrl;
      ov.style.setProperty("--anime-op", String(cfg.intensidad / 100));
      ov.style.setProperty("--anime-blur", cfg.blur + "px");
      ov.style.setProperty("--glass-accent", uiCfg.accent || "#28a8ff");
      ov.style.setProperty("--glass-accent2", uiCfg.accent2 || "#a855f7");
      ov.classList.add("anime-fade");
      ov.classList.toggle("anime-on", !!fondo || custom); pn.classList.toggle("anime-on", !!fondo || custom);
      pn.classList.toggle("anime-glass", cfg.cristal !== false);
      pn.classList.toggle("glass-clear", uiCfg.glass === "clear");
      pn.classList.toggle("glass-crystal", uiCfg.glass === "crystal");
      if (!fondo && !custom) { animeLayers.forEach((l) => l.classList.remove("on")); if (animeVideo) { animeVideo.pause(); animeVideo.removeAttribute("src"); animeVideo.style.display="none"; } animeCurrent = null; return; }
      const accent = fondo ? fondo.acento : (uiCfg.accent || "#28a8ff");
      ov.style.setProperty("--anime-accent", accent); ov.style.setProperty("--anime-glow", hexRgba(accent, 0.4));
      const key = custom ? "custom:" + customKind + ":" + customUrl + ":" + uiCfg.wallpaperSound : fondo.id;
      if (animeCurrent === key) return;
      if (custom && customKind === "video") {
        animeLayers.forEach((l) => l.classList.remove("on"));
        animeVideo.style.display = "block"; animeVideo.style.objectFit = wallFit || "cover"; animeVideo.style.objectPosition = wallPos || "50% 50%"; animeVideo.src = customUrl;
        animeVideo.muted = !uiCfg.wallpaperSound;
        animeVideo.play().catch(() => { animeVideo.muted = true; });
        animeCurrent = key; return;
      }
      if (animeVideo) { animeVideo.pause(); animeVideo.removeAttribute("src"); animeVideo.style.display="none"; }
      const url = customUrl || A.uri(fondo.id);
      try { const im = new Image(); im.src = url; if (im.decode) await im.decode(); } catch (_) { /* si no decodifica, el navegador lo pintará igualmente */ }
      if (tok !== animeToken) return; // el usuario cambió otra vez mientras cargaba
      const next = animeLayers[1 - animeIdx], prev = animeLayers[animeIdx];
      next.style.backgroundImage = "linear-gradient(rgba(4,6,18,.26),rgba(4,6,18,.26)),url(\"" + url + "\")"; next.style.backgroundSize = custom ? (wallFit === "fill" ? "100% 100%" : wallFit) : "cover"; next.style.backgroundPosition = custom ? (wallPos || "50% 50%") : ("center " + (fondo ? fondo.fy : 50) + "%");
      next.classList.add("on"); prev.classList.remove("on");
      animeIdx = 1 - animeIdx; animeCurrent = key;
    }

    // ------------------------------------------------------------ app «⚙️ Ajustes»: Personalización Anime
    function moduloAjustes(C) {
      const { h, E } = C;
      const A = WAAS.anime;
      const card = (title, ...body) => h("article", { class: "eliza-tool" }, h("h4", { textContent: title }), ...body);
      const row = (k, v, cls) => h("div", { class: "dcpi-row" }, h("span", { class: "muted", textContent: k }), h("span", { class: cls || "", textContent: v }));
      const animeBox = h("div"), uiBox = h("div"), wrap = h("div", null, animeBox, uiBox);
      let cat = (A && A.get(E.anime.fondo) && A.get(E.anime.fondo).cat) || "femenino";

      function paintAnime() {
        if (!A) return h("div", { class: "muted", textContent: "El catálogo de fondos anime no se cargó (falta anime.js)." });
        const cur = A.get(E.anime.fondo);
        const setFondo = (id) => { E.anime.fondo = id; C.saveEliza(); WAAS.eliza.applyAnime(); renderAnime(); };
        const chips = [["femenino", "👩 Femenino"], ["masculino", "👨 Masculino"], ["variados", "🌌 Otros fondos"]].map(([k, t]) => {
          return h("button", { class: "sec eliza-chip" + (cat === k ? " on" : ""), textContent: t, onclick: () => { cat = k; renderAnime(); } });
        });
        const orig = h("button", { class: "sec eliza-chip" + (E.anime.fondo === "original" ? " on" : ""), textContent: "↩ Fondo original", onclick: () => setFondo("original") });
        const grid = h("div", { class: "anime-grid" }, ...A.porCategoria(cat).map((f) => {
          const sel = E.anime.fondo === f.id;
          return h("button", { class: "anime-thumb" + (sel ? " sel" : ""), type: "button", title: f.nombre, "aria-pressed": sel ? "true" : "false", onclick: () => setFondo(f.id) },
            h("span", { class: "anime-prev", style: 'background-image:url("' + A.uri(f.id) + '");background-position:center ' + f.fy + "%" }),
            h("span", { class: "anime-name", textContent: (sel ? "✓ " : "") + f.nombre }));
        }));
        const op = h("input", { type: "range", min: A.LIMITS.opMin, max: A.LIMITS.opMax, step: 5, value: E.anime.intensidad, "aria-label": "Intensidad del fondo" });
        op.addEventListener("input", () => { E.anime.intensidad = +op.value; C.saveEliza(); WAAS.eliza.applyAnime(); });
        const glass = h("input", { type: "checkbox", checked: E.anime.cristal !== false });
        const bl = h("input", { type: "range", min: A.LIMITS.blurMin, max: A.LIMITS.blurMax, step: 2, value: E.anime.blur, disabled: E.anime.cristal === false, "aria-label": "Desenfoque del cristal" });
        glass.addEventListener("change", () => { E.anime.cristal = glass.checked; bl.disabled = !glass.checked; C.saveEliza(); WAAS.eliza.applyAnime(); });
        bl.addEventListener("input", () => { E.anime.blur = +bl.value; C.saveEliza(); WAAS.eliza.applyAnime(); });
        return card("🌸 Personalización Anime",
          h("div", { class: "muted", textContent: "Fondo actual: " + (cur ? cur.nombre : "original (negro y neón)") }),
          h("div", { class: "eliza-bar" }, ...chips, orig), grid,
          h("label", { class: "eliza-field" }, h("span", { class: "muted", textContent: "Intensidad del fondo (menos = se transparenta más)" }), op),
          h("label", { class: "chk" }, glass, h("span", null, "Efecto cristal (glassmorphism). Desactívalo si tu teléfono va justo.")),
          h("label", { class: "eliza-field" }, h("span", { class: "muted", textContent: "Desenfoque del cristal" }), bl),
          h("div", { class: "muted", textContent: "Ilustraciones originales en estilo anime incluidas en la app. Solo cambian el aspecto del panel de ElizaWA: tus chats y datos de WhatsApp no se tocan." }));
      }

      function paintUi() {
        const U = E.ui;
        const nav = C.selectEl([["top","Pestañas arriba"],["bottom","Pestañas abajo"],["menu","Panel de tres puntos"]], U.nav, (v) => { U.nav=v; C.saveEliza(); applyNavLayout(); });
        const glass = C.selectEl([["soft","Glass suave"],["clear","Glass transparente"],["crystal","Glass cristalino"]], U.glass, (v) => { U.glass=v; C.saveEliza(); applyAnime(); });
        const url = h("input", {type:"text", value:U.wallpaper, placeholder:"URL HTTPS directa de imagen o MP4"});
        const kind = C.selectEl([["image","Imagen"],["video","Vídeo MP4/WebM"]], U.wallpaperKind, (v)=>{U.wallpaperKind=v;C.saveEliza();applyAnime();});
        const fit = C.selectEl([["cover","Cubrir pantalla"],["contain","Mostrar completa"],["fill","Estirar"]], U.wallpaperFit || "cover", (v)=>{U.wallpaperFit=v;C.saveEliza();animeCurrent=null;applyAnime();});
        const pos = C.selectEl([["50% 50%","Centro"],["50% 0%","Arriba"],["50% 100%","Abajo"],["0% 50%","Izquierda"],["100% 50%","Derecha"],["25% 25%","Arriba izquierda"],["75% 25%","Arriba derecha"],["25% 75%","Abajo izquierda"],["75% 75%","Abajo derecha"]], U.wallpaperPos || "50% 50%", (v)=>{U.wallpaperPos=v;C.saveEliza();animeCurrent=null;applyAnime();});
        const sound = h("input", {type:"checkbox",checked:U.wallpaperSound});
        sound.addEventListener("change",()=>{U.wallpaperSound=sound.checked;C.saveEliza();applyAnime();});
        const tabSelect = C.selectEl(G.forms.map(f=>[f.id,f.title]), G.forms[active].id, ()=>paintTab());
        const tabUrl = h("input",{type:"text",placeholder:"URL HTTPS propia para esta pestaña"});
        const tabKind = C.selectEl([["image","Imagen"],["video","Vídeo MP4/WebM"]],"image",()=>saveTab());
        const tabFit = C.selectEl([["cover","Cubrir"],["contain","Completa"],["fill","Estirar"]],"cover",()=>saveTab());
        const tabPos = C.selectEl([["50% 50%","Centro"],["50% 0%","Arriba"],["50% 100%","Abajo"],["0% 50%","Izquierda"],["100% 50%","Derecha"]],"50% 50%",()=>saveTab());
        function paintTab(){const v=U.tabs[tabSelect.value]||{};tabUrl.value=v.url||"";tabKind.value=v.kind||"image";tabFit.value=v.fit||"cover";tabPos.value=v.pos||"50% 50%";}
        function saveTab(){U.tabs[tabSelect.value]={url:tabUrl.value.trim().startsWith("https://")?tabUrl.value.trim():"",kind:tabKind.value,fit:tabFit.value,pos:tabPos.value};C.saveEliza();animeCurrent=null;applyAnime();}
        tabUrl.addEventListener("change",saveTab); tabSelect.addEventListener("change",paintTab); paintTab();
        const accent = h("input", {type:"color", value:U.accent});
        const accent2 = h("input", {type:"color", value:U.accent2});
        url.addEventListener("change",()=>{U.wallpaper=url.value.trim().startsWith("https://")?url.value.trim():"";C.saveEliza();applyAnime();});
        accent.addEventListener("input",()=>{U.accent=accent.value;C.saveEliza();applyElizaTheme();applyAnime();});
        accent2.addEventListener("input",()=>{U.accent2=accent2.value;C.saveEliza();applyElizaTheme();applyAnime();});
        return card("Interfaz y efectos Glass", field("Barra de navegación",nav), field("Estilo Glass",glass), field("Wallpaper global (URL HTTPS)",url), field("Tipo de wallpaper",kind), field("Encuadre global",fit), field("Posición global",pos),
          h("label",{class:"chk"},sound,h("span",null,"Intentar reproducir sonido del fondo (el navegador puede exigir interacción)")),
          field("Color principal",accent), field("Color secundario",accent2), h("hr"),
          field("Personalizar fondo de pestaña",tabSelect),field("URL propia",tabUrl),field("Tipo de fondo",tabKind),field("Encuadre de pestaña",tabFit),field("Posición de pestaña",tabPos),
          h("div",{class:"muted",textContent:"Se necesita una URL HTTPS directa de imagen o MP4/WebM. Los enlaces compartidos de TikTok no son necesariamente reproducibles como archivo directo."}));
      }
      function renderAnime() { animeBox.replaceChildren(paintAnime()); }   // los deslizadores solo se redibujan cuando cambia el fondo o la categoría
      function render() { renderAnime(); uiBox.replaceChildren(paintUi()); }
      render();
      return { el: h("div", null, wrap), show: render, onSettings: () => { cat = (A && A.get(E.anime.fondo) && A.get(E.anime.fondo).cat) || cat; render(); } };
    }

    // ============================================================ panel
    G.forms = [videoForm(), imageForm(), mixForm()];
    // La pestaña TikTok solo existe dentro de la app Android, donde Kotlin expone el puente DCPITikTok.
    if (window.DCPITikTok && typeof window.DCPITikTok.start === "function") {
      try { G.forms.push(tiktokForm()); } catch (e) { log("error", "ui:tiktok-error-montaje", e); }
    }
    // ElizaWA usa únicamente la carpeta que el usuario autoriza mediante el selector SAF de Android.
    if (window.ElizaWA && typeof window.ElizaWA.available === "function") {
      try { G.forms.push(elizaWAForm()); } catch (e) { log("error", "ui:elizawa-error-montaje", e); }
    }
    const TAB_KEY = "waas-pestana";
    let active = Math.max(0, G.forms.findIndex((f) => f.id === store.get(TAB_KEY, "video")));
    const tabBtns = G.forms.map((f, i) => h("button", { class: "waas-tab", type: "button", title: f.title, "aria-label": "Abrir " + f.title, onclick: () => { selectTab(i); navMenu.style.display = "none"; } }, h("span", { class: "waas-tab-label", textContent: f.title }), h("span", { class: "waas-tab-arrow", "aria-hidden": "true", textContent: "⌄" })));
    const navMenuBtns = G.forms.map((f, i) => h("button", { class: "sec", textContent: f.title, onclick: () => { selectTab(i); navMenu.style.display = "none"; } }));
    const navMenu = h("div", { class: "tab-menu-panel", style: "display:none" }, ...navMenuBtns);
    const navToggle = h("button", { class: "tab-menu-toggle", type: "button", textContent: "⋯", title: "Abrir pestañas", onclick: () => { navMenu.style.display = navMenu.style.display === "none" ? "grid" : "none"; } });
    const tabsNav = h("nav", { class: "tabs" }, tabBtns);
    function applyNavLayout() {
      const mode = elizaState.ui.nav;
      tabsNav.style.display = mode === "menu" ? "none" : "flex";
      navToggle.style.display = mode === "menu" ? "inline-flex" : "none";
      navMenu.style.display = "none";
      panel.classList.toggle("tabs-bottom", mode === "bottom");
      panel.classList.toggle("tabs-menu", mode === "menu");
    }
    function selectTab(i) {
      if (G.busy) return;
      active = i;
      store.set(TAB_KEY, G.forms[i].id);
      G.forms.forEach((f, j) => f.show(j === i));
      applyElizaTheme();
      if (WAAS.eliza.applyAnime) WAAS.eliza.applyAnime();
      G.refreshTabs();
      G.forms[i].refresh();
      log("info", "ui:pestana", { pestana: G.forms[i].id });
    }
    G.refreshTabs = () => tabBtns.forEach((b, i) => { b.classList.toggle("on", i === active); b.disabled = G.busy && i !== active; });

    const logBox = h("div", { class: "logbox" });
    const tools = h("details", null, h("summary", null, "Herramientas de prueba (registro, diagnóstico)"),
      h("div", { class: "row" },
        h("button", { class: "sec", textContent: "Diagnóstico", onclick: () => WAAS.wa.diagnose().catch((e) => log("error", "diagnostico:error", e)) }),
        h("button", { class: "sec", textContent: "Guardar registro…", onclick: () => saveLog().catch((e) => log("error", "registro:error", e)) }),
        h("button", { class: "sec", textContent: "Ver registro completo", onclick: () => window.postMessage({ __waas: "openLog" }, location.origin) })),
      logBox);

    const promoBanner = h("div",{class:"promo-banner",style:"display:none"});
    function renderPromoBanner(){
      promoBanner.replaceChildren();
      const U=elizaState.ui;
      if(!U.bannerUrl){promoBanner.style.display="none";return;}
      promoBanner.style.display="";
      if(U.bannerKind==="video"){
        const v=h("video",{src:U.bannerUrl,playsInline:true,loop:true,autoplay:true,muted:!U.bannerSound,controls:true});
        v.play().catch(()=>{v.muted=true;}); promoBanner.append(v);
      } else promoBanner.append(h("img",{src:U.bannerUrl,alt:"Banner ElizaWA"}));
    }
    const closeBtn = h("button", { class: "close", title: "Cerrar", textContent: "×" });
    const panel = h("div", { class: "panel" },
      h("header", null, h("div", null, h("h2", null, "Stickers con sonido"), h("div", { class: "muted" }, "Versión " + WAAS.VERSION + " · todo se procesa en tu navegador · máximo 1 MB por sticker")),
        h("div", { class: "hdr-r" },
          h("a", { class: "kofi", href: "https://ko-fi.com/shirtep", target: "_blank", rel: "noopener", title: "La extensión es gratis. Si te sirve, puedes apoyar el proyecto en Ko-fi.", textContent: "☕ Apoyar" }),
          closeBtn)),
      promoBanner, tabsNav, navToggle, navMenu,
      G.forms.map((f) => f.el), tools);
    const overlay = h("div", { class: "overlay", style: "display:none" }, panel);
    root.append(overlay);
    mountAnime(overlay); // fondos anime: capas dentro del panel de ElizaWA (no tocan WhatsApp Web)
    applyNavLayout();
    renderPromoBanner();

    const showEntry = (e) => {
      logBox.append(h("div", { class: e.level === "error" ? "e" : e.level === "warn" ? "w" : "" },
        e.ts.slice(11, 19) + " " + e.event + (e.data != null ? " " + JSON.stringify(e.data).slice(0, 260) : "")));
      while (logBox.childNodes.length > 200) logBox.firstChild.remove();
      logBox.scrollTop = logBox.scrollHeight;
    };
    WAAS.entries.slice(-30).forEach(showEntry);
    WAAS.onLog(showEntry);

    const open = () => {
      panel.classList.toggle("dark", isDark());
      overlay.style.display = "";
      G.forms[active].show(true);
      log("info", "ui:abrir", null);
    };
    function close(force) {
      if (G.busy && force !== true) return;
      G.forms.forEach((f) => f.stop());
      overlay.style.display = "none";
    }
    const toggle = () => (overlay.style.display === "none" ? open() : close());
    const openPanel = () => {
      // Idempotente: cada toque del FAB garantiza que el panel quede abierto.
      panel.classList.toggle("dark", isDark());
      overlay.style.display = "flex";
      G.forms[active].show(true);
      log("info", "ui:abrir-fab", null);
    };
    window.addEventListener("message", (ev) => {
      if (ev.data && ev.data.__waas === "togglePanel") openPanel();
    });
    window.addEventListener("__waas_open_panel", openPanel);
    WAAS.togglePanel = toggle;
    WAAS.openPanel = openPanel;
    window.__WAAS_OPEN_PANEL__ = openPanel;
    closeBtn.addEventListener("click", close);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });

    selectTab(active);
    log("info", "ui:montada", null);
    window.postMessage({ __waas: "uiReady" }, location.origin);
  }

  WAAS.mountUI = mount;
})();
