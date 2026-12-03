const test = require("node:test"); const assert = require("node:assert/strict");
const fs = require("node:fs"); const path = require("node:path");
const { dcpi, startServer, httpNative, scriptedNative, fakeClock, flush, ASSETS } = require("./helpers");
// Quita comentarios sin cortar las URLs (https://...): un // precedido de ":" no es un comentario.
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\"'])\/\/.*$/gm, "$1");
const KOTLIN = path.join(ASSETS, "../java/com/stickersconsonido/DcpiServerBridge.kt");

async function setup(t, { native: nopts = {}, mode = "ok", clientOpts = {} } = {}) {
  const srv = await startServer(); srv.state.mode = mode;
  const native = httpNative(Object.assign({ base: srv.base }, nopts));
  const client = dcpi.createClient(Object.assign({ native }, clientOpts)); native.attach(client);
  t.after(async () => { client.stop(); await srv.close(); });
  return { srv, native, client };
}
const run = async (c) => { c.start(); await c.sync(); await flush(); return c.getState(); };

// ===================== CONEXIÓN =====================
test("conexión: servidor sano → Conectado, sin bloqueo, versiones leídas", async (t) => {
  const { client, srv, native } = await setup(t, { native: { installed: "1.2" } });
  client.start();
  assert.equal(client.getState().phase, "syncing", "start() no espera a la red: devuelve de inmediato");
  await client.sync(); await flush();
  const s = client.getState();
  assert.equal(s.conn, "online"); assert.equal(s.connText, "Conectado"); assert.equal(s.gate, null);
  assert.equal(s.server.latestVersion, "v3.0"); assert.equal(s.update.state, "available"); assert.equal(s.stale, false);
  assert.deepEqual(native.requests.sort(), ["health", "status", "version"]);
  assert.ok(srv.state.calls.every((c) => c.startsWith("GET /api/")), "solo GET a /api/*");
});
test("conexión: tiempo de espera agotado → Sin conexión (no mantenimiento)", async (t) => {
  const { client } = await setup(t, { mode: "slow", native: { timeoutMs: 150 } });
  const s = await run(client);
  assert.equal(s.conn, "offline"); assert.match(s.detail, /tiempo de espera/); assert.equal(s.gate, null); assert.equal(s.maintenance.active, false);
});
test("conexión: servidor apagado (conexión rechazada) → Sin conexión", async (t) => {
  const { client, srv } = await setup(t); await srv.close();
  const s = await run(client);
  assert.equal(s.conn, "offline"); assert.equal(s.gate, null);
});
test("conexión: respuestas 503 / 500 / 404 / 429 → Servidor con problemas, NUNCA mantenimiento", async (t) => {
  for (const mode of ["503", "500", "404", "429"]) {
    const { client } = await setup(t, { mode }); const s = await run(client);
    assert.equal(s.conn, "error", mode); assert.equal(s.gate, null, mode); assert.equal(s.maintenance.active, false, mode); assert.match(s.detail, new RegExp(mode), mode);
  }
});
test("conexión: JSON roto, vacío o HTML → Servidor con problemas", async (t) => {
  for (const mode of ["badjson", "empty", "html"]) { const { client } = await setup(t, { mode }); const s = await run(client); assert.equal(s.conn, "error", mode); assert.match(s.detail, /JSON/, mode); assert.equal(s.gate, null); }
});
test("conexión: redirección rechazada (no se sigue a otro host)", async (t) => {
  const { client, srv } = await setup(t, { mode: "redirect" }); const s = await run(client);
  assert.equal(s.conn, "error"); assert.match(s.detail, /redirección/); assert.ok(!srv.state.calls.some((c) => c.includes("evil")));
});
test("conexión: respuesta enorme → rechazada por tamaño", async (t) => {
  const { client } = await setup(t, { mode: "huge", native: { maxBytes: 1024 } }); const s = await run(client);
  assert.equal(s.conn, "error"); assert.match(s.detail, /demasiado grande/);
});
test("conexión: datos incompletos / maintenance no booleano → error visible, sin bloquear", async (t) => {
  let r = await setup(t); r.srv.state.status = {}; let s = await run(r.client);
  assert.equal(s.conn, "error"); assert.match(s.detail, /maintenance falta/); assert.equal(s.gate, null);
  r = await setup(t); r.srv.state.status = { maintenance: "true", message: "x" }; s = await run(r.client);
  assert.equal(s.conn, "error"); assert.match(s.detail, /no es booleano/); assert.equal(s.gate, null);
});
test("conexión: estado válido pero sin versiones → conectado, 'unknown' y problemas listados", async (t) => {
  const r = await setup(t); r.srv.state.status = { maintenance: false }; r.srv.state.version = { }; const s = await run(r.client);
  assert.equal(s.conn, "online"); assert.equal(s.update.state, "unknown"); assert.ok(s.problems.length >= 2); assert.match(s.detail, /version/);
});
test("conexión: /api/health caído pero /api/status bien → sigue Conectado (con nota)", async (t) => {
  const r = await setup(t);
  const orig = r.native.request.bind(r.native); r.native.request = (id, ep) => ep === "health" ? setImmediate(() => r.client.onNativeResult(id, JSON.stringify({ code: 503, body: "" }))) : orig(id, ep);
  const s = await run(r.client); assert.equal(s.conn, "online"); assert.match(s.detail, /health/); assert.equal(s.endpoints.health.state, "fail");
});

// ===================== MANTENIMIENTO =====================
test("mantenimiento: activado → pantalla con el mensaje EXACTO del servidor", async (t) => {
  const msg = "Estamos actualizando.\n\n  Vuelve a las 18:00 🚧 <b>gracias</b> & \"hasta luego\"";
  const r = await setup(t); r.srv.state.status = { maintenance: true, message: msg, latestVersion: "v3.0", minSupportedVersion: "v1.0" };
  const s = await run(r.client);
  assert.equal(s.gate.type, "maintenance"); assert.equal(s.gate.message, msg); assert.equal(s.conn, "online"); assert.equal(s.maintenance.fromCache, false);
});
test("mantenimiento: desactivado → uso normal; luego se activa y se desactiva en la siguiente sincronización", async (t) => {
  const r = await setup(t); let s = await run(r.client); assert.equal(s.gate, null);
  r.srv.state.status = { maintenance: true, message: "M1" }; await r.client.sync({ manual: false }); await flush(); s = r.client.getState(); assert.equal(s.gate.message, "M1");
  r.srv.state.status = { maintenance: false, message: "M1" }; await r.client.sync(); await flush(); assert.equal(r.client.getState().gate, null);
});
test("mantenimiento: error de conexión ≠ mantenimiento, aunque el servidor tenga mensaje", async (t) => {
  const r = await setup(t, { mode: "503" }); const s = await run(r.client);
  assert.equal(s.maintenance.active, false); assert.equal(s.gate, null); assert.equal(s.conn, "error");
});

// ===================== CACHÉ =====================
test("caché: tras 'reiniciar la app' sin conexión se conserva el último estado válido", async (t) => {
  const r = await setup(t); await run(r.client); r.client.stop();
  assert.ok(r.native.store.cache, "hay caché persistida");
  await r.srv.close();                                              // el servidor deja de estar disponible
  const native2 = httpNative({ base: r.srv.base, timeoutMs: 200 }); native2.store.cache = r.native.store.cache;
  const c2 = dcpi.createClient({ native: native2 }); native2.attach(c2); t.after(() => c2.stop());
  c2.start(); const antes = c2.getState();
  assert.equal(antes.server.latestVersion, "v3.0", "al arrancar ya muestra la caché sin esperar a la red");
  await c2.sync(); await flush(); const s = c2.getState();
  assert.equal(s.conn, "offline"); assert.equal(s.stale, true); assert.equal(s.server.latestVersion, "v3.0"); assert.ok(s.lastOkAt);
});
test("caché: mantenimiento cacheado + sin conexión → se mantiene, marcado como 'último estado conocido'", async (t) => {
  const r = await setup(t); r.srv.state.status = { maintenance: true, message: "En obras" }; await run(r.client); r.client.stop();
  await r.srv.close();
  const n2 = httpNative({ base: r.srv.base, timeoutMs: 200 }); n2.store.cache = r.native.store.cache;
  const c2 = dcpi.createClient({ native: n2 }); n2.attach(c2); t.after(() => c2.stop()); const s = await run(c2);
  assert.equal(s.conn, "offline"); assert.equal(s.gate.type, "maintenance"); assert.equal(s.gate.message, "En obras"); assert.equal(s.maintenance.fromCache, true);
});
test("caché: un fallo posterior NO sobrescribe el último estado válido", async (t) => {
  const r = await setup(t); await run(r.client); const antes = JSON.parse(r.native.store.cache).status.at;
  r.srv.state.mode = "503"; await r.client.sync(); await flush();
  const blob = JSON.parse(r.native.store.cache); assert.equal(blob.status.at, antes); assert.equal(blob.status.data.latestVersion, "v3.0");
});
test("caché: corrupta, de otra versión o con fecha futura se ignora sin romper", async (t) => {
  const bad = ["{no json", "null", "[]", JSON.stringify({ v: 99 }), JSON.stringify({ v: 1, status: { at: Date.now() + 9e9, data: { maintenance: true } } }),
    JSON.stringify({ v: 1, status: { at: Date.now(), data: { maintenance: "true" } } }), JSON.stringify({ v: 1, status: "x", version: 5 })];
  for (const b of bad) {
    const n = scriptedNative(); n.cache = b; n.setAll({ error: "network", code: 0 });
    const c = dcpi.createClient({ native: n }); n.attach(c); c.start(); await flush(); const s = c.getState(); c.stop();
    assert.equal(s.gate, null, b.slice(0, 30)); assert.equal(s.server.maintenance, null, b.slice(0, 30));
  }
});

// ===================== VERSIONES =====================
test("versiones: actualización disponible (informa, no bloquea)", async (t) => {
  const r = await setup(t, { native: { installed: "1.2" } }); const s = await run(r.client);
  assert.equal(s.update.state, "available"); assert.equal(s.update.installed, "1.2"); assert.equal(s.update.latest, "v3.0"); assert.equal(s.gate, null);
});
test("versiones: al día", async (t) => { const r = await setup(t, { native: { installed: "v3.0" } }); assert.equal((await run(r.client)).update.state, "none"); });
test("versiones: por debajo de la mínima → pantalla de actualización (producción) / solo aviso (depuración)", async (t) => {
  let r = await setup(t, { native: { installed: "1.2", debuggable: false } }); r.srv.state.status = { maintenance: false, latestVersion: "v3.0", minSupportedVersion: "v3.0" }; r.srv.state.version = { latestVersion: "v3.0", minSupportedVersion: "v3.0" };
  let s = await run(r.client); assert.equal(s.update.state, "required"); assert.equal(s.gate.type, "update-required");
  r = await setup(t, { native: { installed: "1.2", debuggable: true } }); r.srv.state.status = { maintenance: false, latestVersion: "v3.0", minSupportedVersion: "v3.0" }; r.srv.state.version = r.srv.state.status;
  s = await run(r.client); assert.equal(s.update.state, "required"); assert.equal(s.gate, null);
});
test("versiones: /api/version manda sobre /api/status; si falla, se usa el de status", async (t) => {
  let r = await setup(t, { native: { installed: "1.2" } }); r.srv.state.status = { maintenance: false, latestVersion: "1.2", minSupportedVersion: "1.0" }; r.srv.state.version = { latestVersion: "2.0", minSupportedVersion: "1.0" };
  let s = await run(r.client); assert.equal(s.server.latestVersion, "2.0"); assert.equal(s.update.state, "available");
  r = await setup(t, { native: { installed: "1.2" } }); r.srv.state.status = { maintenance: false, latestVersion: "1.5", minSupportedVersion: "1.0" };
  const orig = r.native.request.bind(r.native); r.native.request = (id, ep) => ep === "version" ? setImmediate(() => r.client.onNativeResult(id, JSON.stringify({ code: 500, body: "" }))) : orig(id, ep);
  s = await run(r.client); assert.equal(s.conn, "online"); assert.equal(s.server.latestVersion, "1.5"); assert.equal(s.update.state, "available");
});
test("versiones: versión instalada ilegible → no se alarma ('unknown')", async (t) => { const r = await setup(t, { native: { installed: "dev-build" } }); const s = await run(r.client); assert.equal(s.update.state, "unknown"); assert.equal(s.gate, null); });

// ===================== CICLO DE 12 H Y REINTENTOS (reloj falso) =====================
test("periodicidad: sincroniza al iniciar y vuelve a hacerlo cada 12 h", async () => {
  const clk = fakeClock(); const n = scriptedNative(); const c = dcpi.createClient({ native: n, now: clk.now, timers: clk.timers }); n.attach(c);
  c.start(); await flush(); assert.equal(n.requests.length, 3, "primera sincronización al iniciar");
  assert.deepEqual(clk.pending(), [dcpi.constants.SYNC_INTERVAL_MS], "siguiente programada exactamente a las 12 h");
  await clk.advance(12 * 3600e3 - 1000); assert.equal(n.requests.length, 3, "antes de las 12 h no se consulta");
  await clk.advance(1000); await flush(); assert.equal(n.requests.length, 6, "a las 12 h se consulta de nuevo");
  await clk.advance(12 * 3600e3); await flush(); assert.equal(n.requests.length, 9);
  c.stop();
});
test("reintentos: tras un fallo se reintenta con espera creciente y se vuelve a 12 h al recuperarse", async () => {
  const clk = fakeClock(); const n = scriptedNative(); n.setAll({ error: "network", code: 0 });
  const c = dcpi.createClient({ native: n, now: clk.now, timers: clk.timers }); n.attach(c);
  c.start(); await flush(); assert.equal(c.getState().conn, "offline");
  const steps = dcpi.constants.RETRY_STEPS_MS; assert.deepEqual(clk.pending(), [steps[0]]);
  await clk.advance(steps[0]); await flush(); assert.equal(n.requests.length, 6); assert.deepEqual(clk.pending(), [steps[1]]);
  await clk.advance(steps[1]); await flush(); assert.deepEqual(clk.pending(), [steps[2]]);
  n.script = scriptedNative().script;                                       // vuelve el servidor
  await clk.advance(steps[2]); await flush(); assert.equal(c.getState().conn, "online"); assert.deepEqual(clk.pending(), [dcpi.constants.SYNC_INTERVAL_MS]);
  c.stop();
});
test("periodicidad: un fallo sostenido nunca espera más de 6 h entre reintentos", async () => {
  const clk = fakeClock(); const n = scriptedNative(); n.setAll({ code: 503, body: "" });
  const c = dcpi.createClient({ native: n, now: clk.now, timers: clk.timers }); n.attach(c); c.start(); await flush();
  for (let i = 0; i < 9; i++) { const d = clk.pending()[0]; await clk.advance(d); await flush(); }
  assert.ok(clk.pending()[0] <= 6 * 3600e3); c.stop();
});
test("sincronización manual: antirrebote de 15 s y una sola en vuelo", async () => {
  const clk = fakeClock(); const n = scriptedNative(); const c = dcpi.createClient({ native: n, now: clk.now, timers: clk.timers }); n.attach(c);
  c.start(); await flush(); const base = n.requests.length;
  const early = await c.sync({ manual: true }); await flush(); assert.equal(n.requests.length, base, "dentro de 15 s no repite"); assert.equal(early.throttled, true, "y lo avisa");
  clk.jump(3e3); const mid = await c.sync({ manual: true, minGapMs: 2000 }); assert.notEqual(mid.throttled, true, "con margen propio de 2 s sí sincroniza"); await flush(); assert.equal(n.requests.length, base + 3); const base2 = n.requests.length;
  clk.jump(16e3); const a = c.sync({ manual: true }), b = c.sync({ manual: true }); assert.strictEqual(a, b, "dos pulsaciones = una sincronización"); await a; await flush();
  assert.equal(n.requests.length, base2 + 3); c.stop();
});
test("sin puente nativo: no rompe, queda 'Sin conexión' sin bloquear nada", async () => {
  const c = dcpi.createClient({ native: null }); c.start(); await c.sync(); const s = c.getState(); c.stop();
  assert.equal(s.hasNative, false); assert.equal(s.gate, null); assert.equal(s.conn, "offline");
});
test("el puente nativo que no responde no cuelga la sincronización (tope en JS)", async () => {
  const clk = fakeClock(); const n = scriptedNative(); n.request = () => {}; const c = dcpi.createClient({ native: n, now: clk.now, timers: clk.timers }); n.attach(c);
  c.start(); await flush(); assert.equal(c.getState().phase, "syncing");
  await clk.advance(dcpi.constants.CALL_TIMEOUT_MS + 10); await flush(); const s = c.getState(); c.stop();
  assert.equal(s.phase, "idle"); assert.equal(s.conn, "offline"); assert.match(s.detail, /tiempo de espera/);
});

// ===================== SEGURIDAD =====================
test("seguridad: resultados nativos con id desconocido o repetido se ignoran", async (t) => {
  const r = await setup(t); await run(r.client);
  const antes = JSON.stringify(r.client.getState().server);
  r.client.onNativeResult("id-falso", JSON.stringify({ code: 200, body: JSON.stringify({ maintenance: true, message: "falso" }) }));
  assert.equal(JSON.stringify(r.client.getState().server), antes); assert.equal(r.client.getState().gate, null);
});
test("seguridad: solo se piden los 3 endpoints públicos", async (t) => {
  const r = await setup(t); await run(r.client); assert.deepEqual([...new Set(r.native.requests)].sort(), ["health", "status", "version"]);
  assert.ok(r.srv.state.calls.every((c) => /^GET \/api\/(health|status|version)$/.test(c)), r.srv.state.calls.join(","));
});
test("seguridad (estático): ni la APK ni el cliente contienen credenciales administrativas", () => {
  const files = [path.join(ASSETS, "dcpi.js"), KOTLIN, path.join(ASSETS, "ui.js")];
  for (const f of files) { const src = stripComments(fs.readFileSync(f, "utf8"));
    for (const bad of [/ADMIN_PASSWORD/i, /SESSION_SECRET/i, /Authorization\s*[:=]/i, /Bearer\s/i, /Set-Cookie/i, /api\/admin/i, /\/api\/login/i, /password\s*[:=]\s*["'][^"']+/i]) assert.ok(!bad.test(src), path.basename(f) + " contiene " + bad);
  }
});
test("seguridad (estático): Kotlin usa URL HTTPS fija y lista blanca de endpoints", () => {
  const k = fs.readFileSync(KOTLIN, "utf8");
  assert.match(k, /BASE_URL\s*=\s*"https:\/\/dcpi-server\.dcpiurl\.workers\.dev"/);
  for (const p of ["/api/health", "/api/status", "/api/version"]) assert.ok(k.includes('"' + p + '"'), p);
  assert.ok(!/http:\/\//.test(stripComments(k)), "ninguna URL http:// en código");
  assert.match(k, /instanceFollowRedirects\s*=\s*false/);
  assert.match(k, /connectTimeout/); assert.match(k, /readTimeout/);
});
