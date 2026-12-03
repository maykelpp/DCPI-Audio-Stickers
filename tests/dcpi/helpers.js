// Utilidades de prueba: servidor local, transporte nativo simulado y relojes falsos.
// OJO: el "transporte nativo" de aquí reproduce el CONTRATO de DcpiServerBridge.kt (timeout, tope de tamaño,
// sin redirecciones, clasificación de errores). No ejecuta el código Kotlin real.
const http = require("node:http");
const path = require("node:path");
const ASSETS = path.join(__dirname, "../../android/app/src/main/assets");
const dcpi = require(path.join(ASSETS, "dcpi.js"));

function startServer() {
  const state = { mode: "ok", calls: [], status: { maintenance: false, message: "", latestVersion: "v3.0", minSupportedVersion: "v1.0" }, version: { latestVersion: "v3.0", minSupportedVersion: "v1.0" } };
  const server = http.createServer((req, res) => {
    state.calls.push(req.method + " " + req.url);
    const send = (code, body, type = "application/json; charset=utf-8", headers = {}) => { res.writeHead(code, { "content-type": type, ...headers }); res.end(typeof body === "string" ? body : JSON.stringify(body)); };
    const m = state.mode;
    if (m === "slow") return setTimeout(() => send(200, {}), 5000);
    if (m === "503") return send(503, "<html>Service Unavailable</html>", "text/html");
    if (m === "500") return send(500, { error: "boom" });
    if (m === "404") return send(404, { error: "no existe" });
    if (m === "429") return send(429, { error: "rate" });
    if (m === "redirect") return send(302, "", "text/plain", { location: "http://evil.example/api/status" });
    if (m === "badjson") return send(200, "{esto no es json", "application/json");
    if (m === "empty") return send(200, "");
    if (m === "html") return send(200, "<html><body>Login</body></html>", "text/html");
    if (m === "huge") return send(200, JSON.stringify({ maintenance: false, message: "x".repeat(20000) }));
    if (req.url === "/api/health") return send(200, { ok: true });
    if (req.url === "/api/status") return send(200, state.status);
    if (req.url === "/api/version") return send(200, state.version);
    send(404, { error: "ruta" });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, state, base: "http://127.0.0.1:" + server.address().port, close: () => new Promise((r) => { server.closeAllConnections && server.closeAllConnections(); server.close(r); }) })));
}

// Transporte nativo simulado con HTTP real. Whitelist de endpoints como en Kotlin.
function httpNative(opts) {
  const o = Object.assign({ base: "", timeoutMs: 400, maxBytes: 2048, installed: "1.2", debuggable: false, releasesConfigured: false }, opts);
  const store = { cache: null };
  const self = {
    requests: [], client: null,
    attach(c) { self.client = c; return self; },
    config() { return JSON.stringify({ installedVersion: o.installed, debuggable: o.debuggable, releasesConfigured: o.releasesConfigured, sdk: 34 }); },
    cacheGet() { return store.cache; }, cacheSet(j) { store.cache = j; },
    openReleases() { return o.releasesConfigured; },
    request(callId, endpoint) {
      self.requests.push(endpoint);
      const paths = { health: "/api/health", status: "/api/status", version: "/api/version" };
      const deliver = (rec) => setImmediate(() => self.client.onNativeResult(callId, JSON.stringify(rec)));
      if (!paths[endpoint]) return deliver({ error: "unknown", code: 0 });
      const t0 = Date.now();
      const req = http.get(o.base + paths[endpoint], { timeout: o.timeoutMs }, (res) => {
        const chunks = []; let n = 0, over = false;
        res.on("data", (c) => { n += c.length; if (n > o.maxBytes) { over = true; res.destroy(); } else chunks.push(c); });
        res.on("close", () => { if (over) return deliver({ error: "toolarge", code: res.statusCode }); deliver({ ok: res.statusCode >= 200 && res.statusCode < 300, code: res.statusCode, contentType: res.headers["content-type"] || "", body: Buffer.concat(chunks).toString("utf8"), ms: Date.now() - t0 }); });
      });
      req.on("timeout", () => { req.destroy(); deliver({ error: "timeout", code: 0 }); });
      req.on("error", (e) => { if (e.code === "ENOTFOUND") return deliver({ error: "dns", code: 0 }); if (e.code === "ECONNREFUSED" || e.code === "ECONNRESET" || e.code === "EHOSTUNREACH") return deliver({ error: "network", code: 0 }); if (!req.destroyed || e.code) deliver({ error: "network", code: 0 }); });
    },
    store,
  };
  return self;
}

// Nativo guionizado (respuestas inmediatas, sin red) para probar tiempos con reloj falso.
function scriptedNative(opts) {
  const o = Object.assign({ installed: "1.2", debuggable: false }, opts);
  const self = { script: { health: { code: 200, body: "{}" }, status: { code: 200, body: JSON.stringify({ maintenance: false, message: "", latestVersion: "1.2", minSupportedVersion: "1.0" }) }, version: { code: 200, body: JSON.stringify({ latestVersion: "1.2", minSupportedVersion: "1.0" }) } },
    requests: [], client: null, cache: null,
    attach(c) { self.client = c; return self; },
    config() { return JSON.stringify({ installedVersion: o.installed, debuggable: o.debuggable, releasesConfigured: false }); },
    cacheGet() { return self.cache; }, cacheSet(j) { self.cache = j; }, openReleases() { return false; },
    request(id, ep) { self.requests.push(ep); const r = self.script[ep]; setImmediate(() => self.client.onNativeResult(id, JSON.stringify(r.error ? r : { ok: r.code < 300, code: r.code, body: r.body }))); },
    setAll(rec) { ["health", "status", "version"].forEach((k) => { self.script[k] = rec; }); },
  };
  return self;
}

function fakeClock(start = 1_700_000_000_000) {
  let t = start; const q = []; let seq = 0;
  return {
    now: () => t,
    timers: { setTimeout(fn, ms) { const id = ++seq; q.push({ id, at: t + ms, fn }); return id; }, clearTimeout(id) { const i = q.findIndex((x) => x.id === id); if (i >= 0) q.splice(i, 1); } },
    pending: () => q.map((x) => x.at - t).sort((a, b) => a - b),
    async advance(ms) { const end = t + ms; for (;;) { q.sort((a, b) => a.at - b.at); const nxt = q[0]; if (!nxt || nxt.at > end) break; q.shift(); t = Math.max(t, nxt.at); nxt.fn(); await flush(); } t = end; },
    jump(ms) { t += ms; },
  };
}
const flush = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };
const settle = async (client) => { await flush(); await client.sync({ reason: "espera" }); }; // devuelve la promesa en vuelo si la hay

module.exports = { dcpi, startServer, httpNative, scriptedNative, fakeClock, flush, ASSETS };
