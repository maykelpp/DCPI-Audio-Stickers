// Pruebas de interfaz de DCPI SERVER (Chromium + Playwright). Uso: node tests/dcpi/ui.playwright.js [carpeta_capturas]
let chromium; try { ({ chromium } = require("playwright")); } catch (_) { ({ chromium } = require("/opt/npm-tools/node_modules/playwright")); }
const fs = require("fs"), path = require("path");
const ASSETS = path.join(__dirname, "../../android/app/src/main/assets"); const SHOTS = process.argv[2] || "";
const results = []; const ok = (n, c, x = "") => { results.push(!!c); console.log((c ? "✔ " : "✘ ") + n + (x ? "  → " + x : "")); };
const ORDER = ["shim.js", "logger.js", "dcpi.js", "convert.js", "wa.js", "ui.js", "main.js"];
const OKS = (o = {}) => ({ health: { code: 200, body: "{}" }, status: { code: 200, body: JSON.stringify(Object.assign({ maintenance: false, message: "Estamos realizando mejoras en DCPI. Inténtalo de nuevo más tarde.", latestVersion: "v3.0", minSupportedVersion: "v1.0" }, o)) }, version: { code: 200, body: JSON.stringify({ latestVersion: "v3.0", minSupportedVersion: "v1.0" }) } });

async function launch(browser, { script = OKS(), installed = "1.2", debuggable = false, cache = null, delay = 20, native = true, releases = false } = {}) {
  const page = await (await browser.newContext({ viewport: { width: 412, height: 915 } })).newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.route("https://web.whatsapp.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<html><body>x</body></html>" }));
  await page.goto("https://web.whatsapp.com/");
  await page.evaluate(({ script, installed, debuggable, cache, delay, native, releases, animeFondo }) => {
    window.require = () => ({}); window.__d = () => {}; window.DCPITikTok = { start() {} };
    window.ElizaWA = { available() { return true; }, hasFolder() { return true; }, pickFolder() {}, listStatuses() {}, listArchive() {}, archive() {} };
    window.__script = script; window.__reqs = []; window.__cache = cache; window.__delay = delay;
    if (animeFondo) localStorage.setItem("waas-eliza", JSON.stringify({ anime: { fondo: animeFondo } }));
    if (native) window.DcpiServer = {
      request(id, ep) { window.__reqs.push(ep); setTimeout(() => { const r = window.__script[ep]; window.__dcpiNative.onResult(id, JSON.stringify(r.error ? r : { ok: r.code < 300, code: r.code, body: r.body })); }, window.__delay); },
      cacheGet() { return window.__cache || ""; }, cacheSet(j) { window.__cache = j; },
      config() { return JSON.stringify({ installedVersion: installed, debuggable, releasesConfigured: releases, sdk: 34, baseUrl: "https://dcpi-server.dcpiurl.workers.dev" }); }, openReleases() { window.__opened = true; return releases; },
    };
  }, { script, installed, debuggable, cache, delay, native, releases, animeFondo: process.env.ANIME_FONDO || "" });
  for (const f of ORDER) await page.evaluate(fs.readFileSync(path.join(ASSETS, f), "utf8"));
  await page.waitForTimeout(700);
  page.errs = errs; return page;
}
const root = `document.getElementById('waas-root').shadowRoot`;
const view = (page) => page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot, p = r.querySelector(".panel"), q = (s) => r.querySelector(s), vis = (e) => !!e && getComputedStyle(e).display !== "none" && e.offsetParent !== null;
  return { bar: q(".dcpi-bar")?.textContent.trim(), dot: q(".dcpi-bar .dcpi-dot")?.className, banner: vis(q(".dcpi-banner")) ? q(".dcpi-banner").textContent.trim() : null, bannerReq: !!q(".dcpi-banner.required") && vis(q(".dcpi-banner")),
    gate: vis(q(".dcpi-gate")), gateTitle: q(".dcpi-gate h3")?.textContent, gateMsg: q(".dcpi-gate-msg")?.textContent, gateMeta: [...r.querySelectorAll(".dcpi-gate-meta")].map((x) => x.textContent).join(" | "),
    tabsVisible: vis(q("nav.tabs")), bg: getComputedStyle(p).backgroundColor, locked: p.classList.contains("dcpi-locked") }; });
const noJunk = (page) => page.evaluate(() => { const g = document.getElementById("waas-root").shadowRoot.querySelector(".dcpi-gate"); return !!g && !/null|undefined|NaN/.test(g.textContent); });
const openPanel = async (page) => { await page.evaluate(() => window.__WAAS_OPEN_PANEL__()); await page.waitForTimeout(300); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + ".png") }); };

(async () => {
  const browser = await chromium.launch(); let page, v;

  // 1) Normal
  page = await launch(browser); await openPanel(page); v = await view(page);
  ok("Normal: barra «Conectado» con punto verde y versión nueva", /DCPI Server · Conectado/.test(v.bar) && /online/.test(v.dot) && /⬆ v3\.0/.test(v.bar), v.bar);
  ok("Normal: aviso inline de versión nueva (sin ventana emergente) y panel usable", /Hay una versión nueva: v3\.0 \(tienes 1\.2\)/.test(v.banner) && !v.gate && v.tabsVisible, v.banner);
  ok("Normal: se consultaron exactamente los 3 endpoints públicos", JSON.stringify((await page.evaluate(() => window.__reqs)).sort()) === '["health","status","version"]');
  await shot(page, "01_normal_aviso");
  await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot; [...r.querySelectorAll("nav.tabs button")].find((b) => b.textContent === "ElizaWA").click(); }); await page.waitForTimeout(500);
  const home = await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot, e = r.querySelector("div.elizawa-blue:not(.panel)"); return { icons: [...e.querySelectorAll(".eliza-applabel")].map((x) => x.textContent), chip: e.querySelector(".dcpi-chip")?.textContent.trim() }; });
  ok("Inicio ElizaWA: icono «Servidor» y chip de estado", home.icons.includes("Servidor") && /Conectado · ⬆ v3\.0/.test(home.chip), home.icons.join(",") + " | " + home.chip);
  await shot(page, "02_inicio_con_servidor");
  await page.evaluate(() => { const e = document.getElementById("waas-root").shadowRoot.querySelector("div.elizawa-blue:not(.panel)"); [...e.querySelectorAll(".eliza-app")].find((a) => a.textContent.includes("Servidor")).click(); }); await page.waitForTimeout(400);
  const app = await page.evaluate(() => { const e = document.getElementById("waas-root").shadowRoot.querySelector("div.elizawa-blue:not(.panel)"); return e.querySelector(".eliza-appwin").textContent; });
  ok("App Servidor: conexión, mantenimiento, versiones y detalle técnico", ["Conectado", "Desactivado", "Instalada", "1.2", "v3.0", "Hay una versión nueva", "GET /api/status", "sin configurar", "nunca descarga ni instala"].every((t) => app.includes(t)));
  await shot(page, "03_app_servidor");
  await page.evaluate(() => { const e = document.getElementById("waas-root").shadowRoot.querySelector("div.elizawa-blue:not(.panel)"); [...e.querySelectorAll("button")].find((b) => b.textContent.includes("Sincronizar")).click(); }); await page.waitForTimeout(300);
  ok("Botón «Sincronizar ahora»: antirrebote (no repite en <15 s)", (await page.evaluate(() => window.__reqs.length)) === 3);
  ok("Normal: sin errores de JavaScript", page.errs.length === 0, page.errs.join("|")); await page.context().close();

  // 2) Mantenimiento con mensaje multilínea exacto
  const MSG = "Estamos actualizando.\n\n  Vuelve a las 18:00 🚧 <b>gracias</b> & \"hasta luego\"";
  page = await launch(browser, { script: OKS({ maintenance: true, message: MSG }) }); await openPanel(page); v = await view(page);
  ok("Mantenimiento: pantalla de mantenimiento visible", v.gate && v.gateTitle === "Mantenimiento" && v.locked, v.gateTitle);
  ok("Mantenimiento: muestra EXACTAMENTE el mensaje del servidor (saltos, HTML, comillas, emoji)", v.gateMsg === MSG, JSON.stringify(v.gateMsg));
  ok("Mantenimiento: oculta el resto de pestañas y usa el tema azul", !v.tabsVisible && (!!process.env.ANIME_FONDO || v.bg === "rgb(6, 19, 38)"), v.bg);
  ok("Mantenimiento: la barra sigue visible y marca 🛠", /🛠 mantenimiento/.test(v.bar), v.bar);
  ok("Mantenimiento: la pantalla no muestra «null», «undefined» ni «NaN»", await noJunk(page));
  const cen = await page.evaluate(() => { const r = document.getElementById("waas-root").shadowRoot, g = r.querySelector(".dcpi-gate"), h3 = r.querySelector(".dcpi-gate h3"), rg = g.getBoundingClientRect(), rg3 = document.createRange(); rg3.selectNodeContents(h3); const tx = rg3.getBoundingClientRect(); return { dx: Math.abs((tx.left + tx.right) / 2 - (rg.left + rg.right) / 2) }; });
  ok("Mantenimiento: el título está centrado de verdad (posición medida, no solo el estilo)", cen.dx < 6, "desviación " + Math.round(cen.dx) + " px");
  await shot(page, "04_mantenimiento");
  const noInj = await page.evaluate(() => !document.getElementById("waas-root").shadowRoot.querySelector(".dcpi-gate-msg b"));
  ok("Mantenimiento: el HTML del mensaje NO se interpreta (sin inyección)", noInj);
  // el mantenimiento se levanta desde el servidor y «Reintentar» lo detecta
  await page.evaluate((o) => { window.__script.status.body = JSON.stringify(Object.assign(JSON.parse(window.__script.status.body), { maintenance: false })); }, null);
  await page.evaluate(() => { document.getElementById("waas-root").shadowRoot.querySelector(".dcpi-gate .act").click(); }); await page.waitForTimeout(200);
  ok("Reintentar demasiado pronto: lo dice en lugar de ignorarlo", /Espera unos segundos/.test(await page.evaluate(() => document.getElementById("waas-root").shadowRoot.querySelector(".dcpi-gate .act").textContent)));
  await page.waitForTimeout(2300);
  await page.evaluate(() => { document.getElementById("waas-root").shadowRoot.querySelector(".dcpi-gate .act").click(); }); await page.waitForTimeout(600);
  v = await view(page);
  ok("Reintentar: si el servidor desactiva el mantenimiento, vuelve el uso normal", !v.gate && v.tabsVisible && !v.locked, JSON.stringify({ gate: v.gate, tabs: v.tabsVisible }));
  await page.context().close();

  // 3) Errores de servidor / conexión NO son mantenimiento
  for (const [name, sc, expect] of [["HTTP 503", { health: { code: 503, body: "" }, status: { code: 503, body: "<html>" }, version: { code: 503, body: "" } }, /Servidor con problemas/], ["sin conexión", { health: { error: "network", code: 0 }, status: { error: "network", code: 0 }, version: { error: "dns", code: 0 } }, /Sin conexión/], ["tiempo agotado", { health: { error: "timeout", code: 0 }, status: { error: "timeout", code: 0 }, version: { error: "timeout", code: 0 } }, /Sin conexión/], ["JSON roto", { health: { code: 200, body: "{}" }, status: { code: 200, body: "{no" }, version: { code: 200, body: "{}" } }, /Servidor con problemas/]]) {
    page = await launch(browser, { script: sc }); await openPanel(page); v = await view(page);
    ok("Error «" + name + "»: se informa, NO se confunde con mantenimiento y el panel sigue usable", expect.test(v.bar) && !v.gate && v.tabsVisible && !/mantenimiento/.test(v.bar), v.bar);
    if (name === "sin conexión") await shot(page, "05_sin_conexion"); await page.context().close();
  }

  // 4) Caché: mantenimiento activo + sin conexión → se conserva, marcado como último estado conocido
  const cache = JSON.stringify({ v: 1, status: { at: Date.now() - 2 * 3600e3, data: { maintenance: true, message: "En obras hasta mañana", latestVersion: "v3.0", minSupportedVersion: "v1.0" } }, version: null, last: { at: Date.now() - 2 * 3600e3, conn: "online", detail: null } });
  page = await launch(browser, { script: { health: { error: "network", code: 0 }, status: { error: "network", code: 0 }, version: { error: "network", code: 0 } }, cache }); await openPanel(page); v = await view(page);
  ok("Caché: sin conexión conserva el mantenimiento y muestra el mensaje guardado", v.gate && v.gateMsg === "En obras hasta mañana" && /Sin conexión/.test(v.gateMeta) && /último estado conocido/.test(v.gateMeta), v.gateMeta);
  ok("Mantenimiento en caché: la pantalla no muestra «null» ni «undefined»", await noJunk(page));
  await shot(page, "06_mantenimiento_cache"); await page.context().close();
  const old = JSON.stringify({ v: 1, status: { at: Date.now() - 30 * 3600e3, data: { maintenance: true, message: "Viejo", latestVersion: "1.2", minSupportedVersion: "1.0" } }, version: null, last: null });
  page = await launch(browser, { script: { health: { error: "network", code: 0 }, status: { error: "network", code: 0 }, version: { error: "network", code: 0 } }, cache: old }); await openPanel(page); v = await view(page);
  ok("Caché: un mantenimiento sin confirmar en 30 h ya no bloquea (caduca a las 24 h)", !v.gate && v.tabsVisible); await page.context().close();

  // 5) Versiones
  const REQ = OKS({ latestVersion: "v3.0", minSupportedVersion: "v3.0" }); REQ.version = { code: 200, body: JSON.stringify({ latestVersion: "v3.0", minSupportedVersion: "v3.0" }) };
  page = await launch(browser, { script: REQ, installed: "1.2", debuggable: false, releases: true }); await openPanel(page); v = await view(page);
  ok("Versión por debajo de la mínima (producción): pantalla «Actualización necesaria»", v.gate && v.gateTitle === "Actualización necesaria" && /1\.2/.test(v.gateMsg) && /v3\.0/.test(v.gateMsg) && !v.tabsVisible, v.gateMsg);
  ok("Actualización obligatoria: la pantalla no muestra «null» ni «undefined»", await noJunk(page));
  await shot(page, "07_actualizacion_obligatoria");
  await page.evaluate(() => { [...document.getElementById("waas-root").shadowRoot.querySelectorAll(".dcpi-gate button")].find((b) => b.textContent === "Ver versiones").click(); });
  ok("«Ver versiones» usa el puente nativo (URL verificada en Kotlin, no en JS)", await page.evaluate(() => window.__opened === true)); await page.context().close();
  page = await launch(browser, { script: REQ, installed: "1.2", debuggable: true }); await openPanel(page); v = await view(page);
  ok("Versión por debajo de la mínima (depuración): aviso rojo, NO bloquea", !v.gate && v.bannerReq && v.tabsVisible, v.banner); await shot(page, "08_depuracion_aviso"); await page.context().close();
  page = await launch(browser, { installed: "v3.0" }); await openPanel(page); v = await view(page);
  ok("Versión al día: sin aviso", !v.banner && !v.gate && /v3\.0/.test(v.bar)); await page.context().close();
  page = await launch(browser, { installed: "dev-build" }); await openPanel(page); v = await view(page);
  ok("Versión instalada no comparable: no alarma ni bloquea", !v.banner && !v.gate); await page.context().close();
  page = await launch(browser); await openPanel(page);
  await page.evaluate(() => { document.getElementById("waas-root").shadowRoot.querySelector('.dcpi-banner button[title^="Ocultar"]').click(); }); v = await view(page);
  ok("Aviso de versión: se puede ocultar y no vuelve a molestar", v.banner === null);
  await page.reload(); await page.context().close();

  // 6) El arranque no bloquea
  page = await launch(browser, { delay: 4000 }); v = await view(page);
  await openPanel(page); v = await view(page);
  ok("Arranque no bloqueante: el panel abre y se usa mientras el servidor aún no respondió", /Comprobando/.test(v.bar) && v.tabsVisible && !v.gate, v.bar);
  await shot(page, "09_comprobando"); await page.context().close();

  // 7) APK antigua sin puente DcpiServer
  page = await launch(browser, { native: false }); await openPanel(page); v = await view(page);
  ok("Sin puente nativo (APK antigua): lo indica y no rompe nada", /Sin puente nativo/.test(v.bar) && !v.gate && v.tabsVisible && page.errs.length === 0, v.bar + " " + page.errs.join("|")); await page.context().close();

  await browser.close();
  console.log(results.every(Boolean) ? `\nTODO OK (${results.length} comprobaciones de interfaz)` : `\nHAY FALLOS (${results.filter((x) => !x).length} de ${results.length})`);
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error("FALLO DEL TEST:", e.message); process.exit(1); });
