// Pruebas del estilo ANIME y del aviso del servidor (Chromium + Playwright).
// Uso: node tests/anime/anime.playwright.js [carpeta_capturas]
let chromium; try { ({ chromium } = require("playwright")); } catch (_) { ({ chromium } = require("/opt/npm-tools/node_modules/playwright")); }
let sharp = null; try { sharp = require("sharp"); } catch (_) { try { sharp = require("/opt/npm-tools/node_modules/sharp"); } catch (__) { sharp = null; } }
const fs = require("fs"), path = require("path");
const ASSETS = path.join(__dirname, "../../android/app/src/main/assets"); const SHOTS = process.argv[2] || "";
const ORDER = ["shim.js", "logger.js", "dcpi.js", "anime.js", "convert.js", "wa.js", "ui.js", "main.js"];
const results = []; const ok = (n, c, x = "") => { results.push(!!c); console.log((c ? "✔ " : "✘ ") + n + (x ? "  → " + x : "")); };
const OK_STATUS = { health: { code: 200, body: "{}" }, status: { code: 200, body: JSON.stringify({ maintenance: false, message: "ok", latestVersion: "1.2", minSupportedVersion: "1.0" }) }, version: { code: 200, body: JSON.stringify({ latestVersion: "1.2", minSupportedVersion: "1.0" }) } };
const CAT_LABEL = { femenino: "Femenino", masculino: "Masculino", variados: "Otros fondos" };
const lum = (r, g, b) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const parseRgb = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s); const p = m[1].split(",").map((x) => parseFloat(x)); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };

async function launch(browser, { script = OK_STATUS, saved = null, vp = { width: 412, height: 915 }, installed = "1.2" } = {}) {
  const page = await (await browser.newContext({ viewport: vp })).newPage(); const errs = []; page.errs = errs;
  page.on("pageerror", (e) => errs.push(e.message));
  await page.route("https://web.whatsapp.com/**", (r) => r.fulfill({ contentType: "text/html", body: '<html><body><div id="app" style="background:#0b141a;color:#e9edef">WhatsApp stub</div></body></html>' }));
  await page.goto("https://web.whatsapp.com/");
  await page.evaluate(({ script, saved, installed }) => {
    window.require = () => ({}); window.__d = () => {}; window.DCPITikTok = { start() {} };
    window.ElizaWA = { available() { return true; }, hasFolder() { return true; }, pickFolder() {}, listStatuses() {}, listArchive() {}, archive() {} };
    window.__script = script;
    window.DcpiServer = { request(id, ep) { setTimeout(() => { const r = window.__script[ep]; window.__dcpiNative.onResult(id, JSON.stringify(r.error ? r : { ok: r.code < 300, code: r.code, body: r.body })); }, 10); }, cacheGet() { return ""; }, cacheSet() {}, config() { return JSON.stringify({ installedVersion: installed, debuggable: true, releasesConfigured: false, sdk: 34 }); }, openReleases() { return false; } };
    window.__keys0 = Object.keys(localStorage);
    if (saved) localStorage.setItem("waas-eliza", JSON.stringify(saved));
  }, { script, saved, installed });
  for (const f of ORDER) await page.evaluate(fs.readFileSync(path.join(ASSETS, f), "utf8"));
  await page.waitForTimeout(600); return page;
}
const SR = `document.getElementById('waas-root').shadowRoot`;
const open = async (page) => { await page.evaluate(() => window.__WAAS_OPEN_PANEL__()); await page.waitForTimeout(250); };
const tab = (page, name) => page.evaluate((n) => { const r = document.getElementById("waas-root").shadowRoot; [...r.querySelectorAll("nav.tabs button")].find((b) => b.textContent === n).click(); }, name).then(() => page.waitForTimeout(350));
const app = (page, label) => page.evaluate((l) => { const e = document.getElementById("waas-root").shadowRoot.querySelector("div.elizawa-blue:not(.panel)") || document.getElementById("waas-root").shadowRoot.querySelector(".panel"); [...document.getElementById("waas-root").shadowRoot.querySelectorAll(".eliza-app")].find((a) => a.textContent.includes(l)).click(); }, label).then(() => page.waitForTimeout(400));
const goAjustes = async (page) => { await open(page); await tab(page, "ElizaWA"); await app(page, "Ajustes"); };
const state = (page) => page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot, ov = r.querySelector(".overlay"), pn = r.querySelector(".panel"), L = [...r.querySelectorAll(".anime-layer")];
  return { ovOn: ov.classList.contains("anime-on"), pnOn: pn.classList.contains("anime-on"), glass: pn.classList.contains("anime-glass"), layers: L.length, ops: L.map((l) => +getComputedStyle(l).opacity), onCls: L.map((l) => l.classList.contains("on")), imgs: L.map((l) => l.style.backgroundImage.includes("data:image/svg+xml") ? "svg" : l.style.backgroundImage.slice(0, 20)),
    pnBg: getComputedStyle(pn).backgroundColor, accent: getComputedStyle(pn).getPropertyValue("--accent").trim(), saved: (JSON.parse(localStorage.getItem("waas-eliza") || "{}").anime || {}).fondo }; });
const pick = async (page, id) => {
  const cat = await page.evaluate((i) => WAAS.anime.get(i).cat, id);
  await page.evaluate((t) => { const r = document.getElementById("waas-root").shadowRoot; [...r.querySelectorAll(".eliza-chip")].find((b) => b.textContent.includes(t)).click(); }, CAT_LABEL[cat]); await page.waitForTimeout(120);
  const nombre = await page.evaluate((i) => WAAS.anime.get(i).nombre, id);
  await page.evaluate((n) => { const r = document.getElementById("waas-root").shadowRoot; r.querySelector('.anime-thumb[title="' + n + '"]').click(); }, nombre); await page.waitForTimeout(950);
};
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + ".png") }); };

(async () => {
  const browser = await chromium.launch(); let page, s;
  const IDS = ["fem-atardecer", "fem-sakura", "mas-ciudad", "mas-meteoros", "var-lago", "var-neon", "var-torii"];

  // ===== A) fondo original por defecto + estructura de Ajustes
  page = await launch(browser); await goAjustes(page); s = await state(page);
  ok("Por defecto se mantiene el fondo ORIGINAL (sin capas activas)", !s.ovOn && !s.pnOn && s.ops.every((o) => o === 0), JSON.stringify({ ovOn: s.ovOn, ops: s.ops }));
  const sect = await page.evaluate(() => { const t = [...document.getElementById("waas-root").shadowRoot.querySelectorAll(".eliza-tool h4")].map((h) => h.textContent); return t; });
  ok("Ajustes tiene «Personalización Anime» y «Estado del servidor»", sect.some((t) => /Personalización Anime/.test(t)) && sect.some((t) => /Estado del servidor/.test(t)), sect.join(" | "));
  ok("La app «⚙️ Ajustes» aparece en el inicio del teléfono ElizaWA", await page.evaluate(() => !!document.getElementById("waas-root").shadowRoot.querySelector(".eliza-back")));
  const untouched = await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot, pn = r.querySelector(".panel"), ov = r.querySelector(".overlay"); return { fade: ov.classList.contains("anime-fade"), tr: getComputedStyle(pn).transitionProperty, anime: [...pn.classList].filter((c) => /anime/.test(c)) }; });
  ok("Sin usar anime el panel NO cambia: sin clases ni transiciones nuevas", !untouched.fade && untouched.anime.length === 0 && !/background-color/.test(untouched.tr), JSON.stringify(untouched));
  await shot(page, "a1_ajustes_original");

  // ===== B) cada fondo se aplica con cristal, acento y persistencia
  for (const id of IDS) {
    await pick(page, id); s = await state(page);
    const glassOk = await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot; const c = r.querySelector(".eliza-tool"); const b = getComputedStyle(c).backdropFilter || getComputedStyle(c).webkitBackdropFilter; return /blur/.test(b); });
    const alpha = parseRgb(s.pnBg).a;
    ok("Fondo «" + id + "»: aplicado con capa, cristal y panel translúcido", s.ovOn && s.pnOn && s.glass && s.ops.includes(1) && s.imgs.some((i) => i === "svg") && glassOk && alpha < 0.6 && s.saved === id, "alfa panel=" + alpha.toFixed(2) + " acento=" + s.accent);
    await shot(page, "b_" + id);
  }
  const tabsBg = await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot; return parseFloat(getComputedStyle(r.querySelector("nav.tabs")).backgroundColor.split(",")[3]); });
  ok("Barra de pestañas fija: fondo propio (≥ 60 %) para que no se transparente el contenido que pasa por debajo", tabsBg >= 0.6, "alfa " + tabsBg);
  // ===== C) fundido cruzado
  await pick(page, "fem-atardecer");
  const cat = await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot; [...r.querySelectorAll(".eliza-chip")].find((b) => b.textContent.includes("Masculino")).click(); });
  await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot; window.__t0 = performance.now(); r.querySelector('.anime-thumb[title="Noche en la ciudad"]').click(); });
  await page.waitForTimeout(330);
  const mid = await state(page);
  ok("Transición suave: a mitad del cambio AMBAS capas están a medio fundir (sin saltos)", mid.ops.length === 2 && mid.ops.every((o) => o > 0.03 && o < 0.97), "opacidades " + mid.ops.map((o) => o.toFixed(2)).join(" / "));
  await page.waitForTimeout(700); s = await state(page);
  ok("…y al terminar solo una capa queda visible", s.ops.filter((o) => o > 0.99).length === 1 && s.ops.filter((o) => o < 0.01).length === 1, s.ops.join(" / "));
  const tr = await page.evaluate(() => getComputedStyle(document.getElementById("waas-root").shadowRoot.querySelector(".anime-layer")).transitionDuration);
  ok("Duración del fundido 0,7 s", tr === "0.7s", tr);
  // cambios rápidos seguidos: gana el último y no queda estado a medias
  await page.evaluate(async () => { const E = JSON.parse(localStorage.getItem("waas-eliza")); const r = document.getElementById("waas-root").shadowRoot; for (const n of ["Sakura bajo la luna", "Atardecer en la azotea"]) { const c = [...r.querySelectorAll(".eliza-chip")].find((b) => b.textContent.includes("Femenino")); c.click(); r.querySelector('.anime-thumb[title="' + n + '"]').click(); } });
  await page.waitForTimeout(1100); s = await state(page);
  ok("Dos cambios rápidos seguidos: gana el último y queda una sola capa visible", s.saved === "fem-atardecer" && s.ops.filter((o) => o > 0.99).length === 1 && s.ops.filter((o) => o < 0.01).length === 1, s.saved + " " + s.ops.join("/"));
  // ===== D) intensidad y cristal
  await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot; const sl = r.querySelector('input[aria-label="Intensidad del fondo"]'); sl.value = 60; sl.dispatchEvent(new Event("input", { bubbles: true })); }); await page.waitForTimeout(800);
  s = await state(page); ok("Intensidad 60 %: la capa se transparenta (WhatsApp se asoma)", s.ops.some((o) => Math.abs(o - 0.6) < 0.03), s.ops.join(" / "));
  await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot; const sl = r.querySelector('input[aria-label="Intensidad del fondo"]'); sl.value = 100; sl.dispatchEvent(new Event("input", { bubbles: true })); });
  const toggleGlass = (v) => page.evaluate((v) => { const r = document.getElementById("waas-root").shadowRoot; const c = [...r.querySelectorAll("label.chk")].find((l) => /Efecto cristal/.test(l.textContent)).querySelector("input"); c.checked = v; c.dispatchEvent(new Event("change", { bubbles: true })); }, v);
  await toggleGlass(false); await page.waitForTimeout(300);
  s = await state(page); const noGlass = await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot; const c = [...r.querySelectorAll(".eliza-tool")].find((a) => a.offsetParent !== null); const b = getComputedStyle(c).backdropFilter || ""; const card = getComputedStyle(r.querySelector(".panel")).getPropertyValue("--card"); return { b, a: parseFloat(card.split(",")[3]) }; });
  ok("Cristal desactivado: sin desenfoque y tarjetas más opacas (modo ahorro)", !s.glass && !/blur/.test(noGlass.b) && noGlass.a >= 0.8, JSON.stringify(noGlass));
  await toggleGlass(true); await page.waitForTimeout(300);

  // ===== E) volver al fondo original
  await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot; [...r.querySelectorAll(".eliza-chip")].find((b) => b.textContent.includes("Fondo original")).click(); }); await page.waitForTimeout(1000);
  s = await state(page);
  ok("«Volver al fondo original» restaura el aspecto de siempre", !s.ovOn && !s.pnOn && s.ops.every((o) => o === 0) && s.saved === "original" && parseRgb(s.pnBg).a === 1, JSON.stringify({ ovOn: s.ovOn, ops: s.ops, bg: s.pnBg }));
  await shot(page, "e_vuelta_original");
  ok("Sin errores de JavaScript", page.errs.length === 0, page.errs.join("|")); await page.context().close();

  // ===== F) persistencia + se ve en TODAS las pestañas
  page = await launch(browser, { saved: { anime: { fondo: "mas-meteoros", intensidad: 90, cristal: true, blur: 16 } } }); await open(page); s = await state(page);
  ok("Al abrir la app el fondo guardado ya está aplicado (pestaña Video)", s.ovOn && s.pnOn && s.ops.includes(0.9) && s.saved === "mas-meteoros", JSON.stringify({ ops: s.ops }));
  await shot(page, "f_video_con_anime");
  for (const t of ["Imagen + audio", "TikTok", "ElizaWA"]) { await tab(page, t); s = await state(page); ok("Fondo anime visible en la pestaña «" + t + "»", s.pnOn && s.ops.includes(0.9)); }
  await page.context().close();
  // ajustes corruptos / hostiles
  for (const bad of [{ anime: { fondo: "<script>", intensidad: "x", blur: 9999 } }, { anime: "texto" }, { anime: { fondo: "no-existe" } }]) { page = await launch(browser, { saved: bad }); await open(page); s = await state(page); ok("Ajustes anime inválidos se ignoran sin romper (" + JSON.stringify(bad).slice(0, 38) + "…)", !s.pnOn && page.errs.length === 0); await page.context().close(); }

  // ===== G) adaptación a distintos tamaños de pantalla
  for (const vp of [{ width: 360, height: 640 }, { width: 412, height: 915 }, { width: 768, height: 1024 }, { width: 1280, height: 800 }, { width: 1920, height: 1080 }]) {
    page = await launch(browser, { vp, saved: { anime: { fondo: "fem-atardecer" } } }); await open(page); await page.waitForTimeout(900);
    const g = await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot, L = [...r.querySelectorAll(".anime-layer")].find((l) => l.classList.contains("on")), b = L.getBoundingClientRect(), p = r.querySelector(".panel"), pr = p.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), vw: innerWidth, vh: innerHeight, size: getComputedStyle(L).backgroundSize, pw: Math.round(pr.width), over: p.scrollWidth > p.clientWidth + 1 }; });
    ok("Pantalla " + vp.width + "×" + vp.height + ": el fondo cubre todo (cover) y el panel no desborda", g.w === g.vw && g.h === g.vh && /^cover(, cover)*$/.test(g.size) && g.pw <= g.vw && !g.over, JSON.stringify(g));
    if (vp.width === 1280) await shot(page, "g_escritorio"); await page.context().close();
  }

  // ===== H) WhatsApp visible y sin interferencias
  page = await launch(browser); const before = await page.evaluate(() => ({ body: [...document.body.children].map((e) => e.id || e.tagName).sort().join(","), app: getComputedStyle(document.getElementById("app")).cssText.length + "|" + getComputedStyle(document.getElementById("app")).backgroundColor, keys: window.__keys0.join(",") }));
  await goAjustes(page); await pick(page, "fem-sakura");
  const after = await page.evaluate(() => ({ body: [...document.body.children].map((e) => e.id || e.tagName).sort().join(","), app: getComputedStyle(document.getElementById("app")).cssText.length + "|" + getComputedStyle(document.getElementById("app")).backgroundColor, keys: Object.keys(localStorage), k0: window.__keys0 }));
  ok("WhatsApp Web no se modifica (mismos elementos y estilos en la página)", before.body === after.body && before.app === after.app, before.body);
  ok("Solo se guardan claves propias (waas-*) en el almacenamiento", after.keys.filter((k) => !after.k0.includes(k)).every((k) => /^(__)?waas/.test(k)), after.keys.filter((k) => !after.k0.includes(k)).join(","));
  const fab = await page.evaluate(() => { const f = document.getElementById("__waas_fab"), r = f.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { vis: getComputedStyle(f).display !== "none", top: t === f }; });
  ok("Con el fondo anime el botón 🔊 sigue visible y pulsable por encima", fab.vis && fab.top, JSON.stringify(fab));
  const ctl = await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot; const q = (s) => r.querySelector(s); const vis = (e) => !!e && e.getBoundingClientRect().width > 0; return { close: vis(q("header button.close, header .close, header button[aria-label]")) || vis([...r.querySelectorAll("header button")].pop()), tabs: vis(q("nav.tabs")), bar: vis(q(".dcpi-bar")) }; });
  ok("Cabecera, pestañas y barra de estado siguen visibles", ctl.close && ctl.tabs && ctl.bar, JSON.stringify(ctl));
  await page.evaluate(() => { document.getElementById("waas-root").shadowRoot.querySelector("header").querySelectorAll("button"); });
  await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot; [...r.querySelectorAll("header button")].pop().click(); }); await page.waitForTimeout(300);
  const closed = await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot, ov = r.querySelector(".overlay"); return getComputedStyle(ov).display; });
  ok("Al cerrar el panel desaparece todo el fondo anime y WhatsApp queda libre", closed === "none", closed); await page.context().close();

  // ===== I) legibilidad medida sobre capturas (contraste real)
  if (!sharp) console.log("· (sin sharp: se omite la medición de contraste)");
  else {
    const worst = [];
    for (const glassOn of [true, false]) {
      for (const id of IDS) {
        page = await launch(browser, { saved: { anime: { fondo: id, intensidad: 100, cristal: glassOn, blur: 14 } } }); await open(page); await page.waitForTimeout(1000);
        for (const view of ["video", "ajustes"]) {
          if (view === "ajustes") { await tab(page, "ElizaWA"); await app(page, "Ajustes"); } else await tab(page, "Video");
          await page.waitForTimeout(250);
          const sel = view === "video" ? [[".muted", 2, "muted"], ["h3", 1, "titulo"], [".tabs button:not(.on)", 1, "pestaña"], [".sec", 1, "botón"], ["section p", 1, "texto"]] : [[".eliza-tool h4", 1, "titulo"], [".muted", 2, "muted"], [".sec", 1, "botón"], [".dcpi-notice p", 1, "comunicado"], [".anime-name", 1, "miniatura"]];
          // 1) se leen TODOS los colores del texto antes de tocar nada (hay transiciones de color en los botones)
          const colors = await page.evaluate((sel) => { const r = document.getElementById("waas-root").shadowRoot; const out = []; for (const [q, n, tag] of sel) for (let k = 0; k < n; k++) { const el = [...r.querySelectorAll(q)].filter((e) => e.getBoundingClientRect().width > 4 && e.offsetParent !== null)[k]; if (el) out.push({ q, k, tag, color: getComputedStyle(el).color }); } return out; }, sel);
          // 2) texto transparente y sin transiciones, una sola vez
          await page.evaluate(() => { const st = document.createElement("style"); st.id = "__t"; st.textContent = ".panel * { color: transparent !important; text-shadow: none !important; transition: none !important; }"; document.getElementById("waas-root").shadowRoot.append(st); });
          await page.waitForTimeout(120);
          // 3) se captura el fondo real que queda detrás de cada texto
          for (const c of colors) {
            const rect = await page.evaluate(({ q, k }) => { const r = document.getElementById("waas-root").shadowRoot; const el = [...r.querySelectorAll(q)].filter((e) => e.getBoundingClientRect().width > 4 && e.offsetParent !== null)[k]; el.scrollIntoView({ block: "center" }); const b = el.getBoundingClientRect(); return { x: Math.max(0, Math.floor(b.left)), y: Math.max(0, Math.floor(b.top)), w: Math.ceil(b.width), h: Math.ceil(b.height) }; }, { q: c.q, k: c.k });
            await page.waitForTimeout(60);
            const vp2 = page.viewportSize(); const clip = { x: rect.x, y: rect.y, width: Math.max(2, Math.min(rect.w, vp2.width - rect.x)), height: Math.max(2, Math.min(rect.h, vp2.height - rect.y)) };
            const buf = await page.screenshot({ clip });
            const { data, info: im } = await sharp(buf).raw().toBuffer({ resolveWithObject: true }); let L = 0, n2 = 0; for (let p = 0; p < data.length; p += im.channels) { L += lum(data[p], data[p + 1], data[p + 2]); n2++; }
            const fg = parseRgb(c.color); worst.push({ id, view, glassOn, tag: c.tag, cr: ratio(lum(fg.r, fg.g, fg.b), L / n2), dbg: c.color + " bgL=" + (L / n2).toFixed(3) });
          }
          await page.evaluate(() => { const st = document.getElementById("waas-root").shadowRoot.getElementById("__t"); if (st) st.remove(); });
        }
        await page.context().close();
      }
    }
    for (const g of [true, false]) { const sub = worst.filter((w) => w.glassOn === g); const min = sub.reduce((a, b) => (b.cr < a.cr ? b : a)); ok("Legibilidad (" + (g ? "con cristal" : "sin cristal") + "): contraste mínimo ≥ 4,5:1 en " + sub.length + " mediciones", min.cr >= 4.5, "peor caso " + min.cr.toFixed(2) + ":1 en " + min.id + "/" + min.view + "/" + min.tag); }
    if (process.env.DEBUG_CONTRAST) worst.slice().sort((a, b) => a.cr - b.cr).slice(0, 6).forEach((w) => console.log("  [debug]", w.id, w.view, w.tag, w.cr.toFixed(2), w.dbg));
    const byId = {}; worst.forEach((w) => { byId[w.id] = Math.min(byId[w.id] || 99, w.cr); }); console.log("  contraste mínimo por fondo:", Object.entries(byId).map(([k, v]) => k + "=" + v.toFixed(1)).join(" · "));
  }

  // ===== J) aviso del servidor: contenido, estado y prohibiciones
  page = await launch(browser); await goAjustes(page);
  const txt = await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot; const n = r.querySelector(".dcpi-notice"); const card = [...r.querySelectorAll(".eliza-tool")].find((a) => a.querySelector("h4") && /Estado del servidor/.test(a.querySelector("h4").textContent)); return { notice: n.textContent, card: card.textContent, title: n.querySelector("h5").textContent }; });
  for (const [name, re] of [["el servidor continúa funcionando por ahora", /continúa funcionando con normalidad por ahora/], ["faltan aproximadamente siete meses", /aproximadamente siete meses/], ["última versión con soporte del servidor", /última versión con soporte del servidor/], ["seguirá disponible con funciones locales", /seguirá disponible con las funciones que puedan funcionar de forma local/], ["funciones del servidor podrían dejar de estar disponibles", /podrían dejar de estar disponibles/], ["la fecha definitiva se comunicará oficialmente", /fecha definitiva se comunicará oficialmente/]]) ok("Comunicado: " + name, re.test(txt.notice));
  ok("Comunicado: NO dice que el servidor ya fue cancelado", !/cancelad[oa]s?\b/i.test(txt.card) && !/ya no funciona|dejó de funcionar|se canceló|fue cancel/i.test(txt.card), "");
  ok("Comunicado: NO inventa ninguna fecha (años, meses con día, dd/mm)", !/\b20\d\d\b/.test(txt.card) && !/\b\d{1,2}\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/i.test(txt.card) && !/\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/.test(txt.card));
  ok("La sección se llama «Estado del servidor» y muestra el estado actual (conectado)", /Estado del servidor/.test(txt.card) && /Funcionando ✔/.test(txt.card), "");
  await shot(page, "j_estado_servidor"); await page.context().close();
  for (const [name, sc, re] of [["sin conexión", { health: { error: "network", code: 0 }, status: { error: "network", code: 0 }, version: { error: "network", code: 0 } }, /Sin conexión desde este dispositivo/], ["HTTP 503", { health: { code: 503, body: "" }, status: { code: 503, body: "" }, version: { code: 503, body: "" } }, /Respuesta con problemas/]]) {
    page = await launch(browser, { script: sc }); await goAjustes(page); const t2 = await page.evaluate(() => [...document.getElementById("waas-root").shadowRoot.querySelectorAll(".eliza-tool")].find((a) => a.querySelector("h4") && /Estado del servidor/.test(a.querySelector("h4").textContent)).textContent);
    ok("Estado actual refleja «" + name + "» y el comunicado sigue sin dar nada por cancelado", re.test(t2) && /continúa funcionando con normalidad por ahora/.test(t2) && !/cancelad[oa]/i.test(t2)); await page.context().close();
  }
  // el servidor NO se elimina: el cliente y las rutas siguen presentes
  const k = fs.readFileSync(path.join(ASSETS, "../java/com/stickersconsonido/DcpiServerBridge.kt"), "utf8"), d = fs.readFileSync(path.join(ASSETS, "dcpi.js"), "utf8");
  ok("El servidor y sus conexiones siguen intactos (3 endpoints + URL fija + cliente)", ["/api/health", "/api/status", "/api/version", "dcpi-server.dcpiurl.workers.dev"].every((x) => k.includes(x)) && /function boot\(/.test(d));

  // ===== K) rendimiento / estructura del arte
  const art = require(path.join(ASSETS, "anime.js")); let tot = 0, big = 0, bad = [];
  art.FONDOS.forEach((f) => { const kb = Buffer.byteLength(f.svg) / 1024; tot += kb; big = Math.max(big, kb); if (/<filter|<image|<script|<foreignObject|href=|url\(http|@import|<style/i.test(f.svg)) bad.push(f.id); });
  ok("Arte ligero: 7 fondos, cada SVG ≤ 25 KB y ≤ 150 KB en total", art.FONDOS.length === 7 && big <= 25 && tot <= 150, tot.toFixed(0) + " KB total, mayor " + big.toFixed(1) + " KB");
  ok("Arte seguro y barato de pintar: sin filtros SVG, imágenes, scripts, estilos ni referencias externas", bad.length === 0, bad.join(","));
  page = await launch(browser); await goAjustes(page);
  const perf = []; for (const id of IDS) { const ms = await page.evaluate(async (i) => { const E = null; const t = performance.now(); const r = document.getElementById("waas-root").shadowRoot; const cat = WAAS.anime.get(i); [...r.querySelectorAll(".eliza-chip")].find((b) => b.textContent.includes(({ femenino: "Femenino", masculino: "Masculino", variados: "Otros fondos" })[cat.cat])).click(); r.querySelector('.anime-thumb[title="' + cat.nombre + '"]').click(); await new Promise((res) => setTimeout(res, 0)); await WAAS.eliza.applyAnime(); return performance.now() - t; }, id); perf.push(ms); }
  const nodes = await page.evaluate(() => ({ layers: document.getElementById("waas-root").shadowRoot.querySelectorAll(".anime-layer").length }));
  ok("Cambiar de fondo decodifica y pinta en < 300 ms (Chromium sin GPU) con solo 2 capas en el DOM", Math.max(...perf) < 300 && nodes.layers === 2, "máx " + Math.max(...perf).toFixed(0) + " ms · medios " + (perf.reduce((a, b) => a + b, 0) / perf.length).toFixed(0) + " ms");
  await page.context().close();

  await browser.close();
  console.log(results.every(Boolean) ? `\nTODO OK (${results.length} comprobaciones)` : `\nHAY FALLOS (${results.filter((x) => !x).length} de ${results.length})`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error("FALLO DEL TEST:", e.stack || e.message); process.exit(1); });
