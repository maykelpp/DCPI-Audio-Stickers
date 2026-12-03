// DCPI SERVER · cliente PÚBLICO de ElizaWA: estado de conexión, mantenimiento y versiones.
//
// Reparto de trabajo (mismo patrón que la pestaña TikTok):
//   · Kotlin (DcpiServerBridge.kt): solo transporte HTTPS a una URL FIJA, caché en disco y abrir la página de versiones.
//   · Este archivo: validación de las respuestas, decisión (mantenimiento / actualización), caché, reintentos y ciclo de 12 h.
//   · ui.js: barra de estado, pantalla de mantenimiento, aviso de actualización y módulo «Servidor».
//
// Endpoints públicos usados (solo lectura, sin credenciales): GET /api/health, /api/status, /api/version.
// De las respuestas solo se leen los campos documentados: maintenance, message, latestVersion, minSupportedVersion.
// NO hay contraseñas, secretos ni tokens administrativos en este archivo ni en la APK.
//
// El archivo es "universal": en la app se engancha a window.WAAS.dcpi; en Node (pruebas) exporta la librería.
(function (root, factory) {
  "use strict";
  var lib = factory();
  if (typeof module === "object" && module && module.exports) module.exports = lib;
  if (root && root.WAAS && !root.WAAS.dcpi) {
    try { root.WAAS.dcpi = lib.boot(root); }
    catch (e) { try { root.WAAS.error("dcpi:error-arranque", e); } catch (_) { /* sin registro */ } }
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  // ------------------------------------------------------------ constantes
  var BASE_URL = "https://dcpi-server.dcpiurl.workers.dev"; // informativo: la URL real está FIJA en Kotlin (JS no puede cambiarla)
  var ENDPOINTS = ["health", "status", "version"];
  var SYNC_INTERVAL_MS = 12 * 3600e3;         // sincronización periódica
  var MAINT_CACHE_TTL_MS = 24 * 3600e3;       // un "mantenimiento" cacheado deja de aplicarse si no se confirma en 24 h
  var MIN_MANUAL_GAP_MS = 15e3;               // antirrebote del botón «Sincronizar ahora»
  var CALL_TIMEOUT_MS = 12e3;                 // tope en JS por si el puente nativo no responde (Kotlin ya limita a 8 s)
  var RETRY_STEPS_MS = [2 * 60e3, 10 * 60e3, 30 * 60e3, 2 * 3600e3, 6 * 3600e3]; // reintentos tras un fallo
  var MAX_MESSAGE_LEN = 2000;
  var CACHE_VERSION = 1;
  var DEFAULT_MAINT_MESSAGE = "Estamos realizando tareas de mantenimiento. Inténtalo de nuevo más tarde.";

  // ------------------------------------------------------------ versiones
  // Acepta "1.2", "1.0.37", "v3.0", "3.0.0-beta.1", "1.2.3+build5". Hasta 4 segmentos numéricos.
  var VERSION_RE = /^[vV]?(\d{1,6}(?:\.\d{1,6}){0,3})(?:-([0-9A-Za-z.-]{1,32}))?(?:\+[0-9A-Za-z.-]{1,32})?$/;

  function parseVersion(s) {
    if (typeof s !== "string") return null;
    var m = VERSION_RE.exec(s.trim());
    if (!m) return null;
    return { nums: m[1].split(".").map(Number), pre: m[2] || null };
  }

  /** -1 si a<b, 0 si iguales, 1 si a>b; null si alguna no es una versión válida. */
  function compareVersions(a, b) {
    var A = parseVersion(a), B = parseVersion(b);
    if (!A || !B) return null;
    var n = Math.max(A.nums.length, B.nums.length);
    for (var i = 0; i < n; i++) {
      var x = A.nums[i] || 0, y = B.nums[i] || 0;
      if (x !== y) return x < y ? -1 : 1;
    }
    if (A.pre && !B.pre) return -1; // 1.2.0-beta < 1.2.0
    if (!A.pre && B.pre) return 1;
    if (A.pre && B.pre) return A.pre < B.pre ? -1 : A.pre > B.pre ? 1 : 0;
    return 0;
  }

  // ------------------------------------------------------------ validación de respuestas
  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }

  /** Valida /api/status. Usable solo si "maintenance" es booleano; el resto de campos son opcionales pero se comprueban. */
  function validateStatus(obj) {
    if (!isObj(obj)) return { ok: false, data: null, problems: [{ field: "(respuesta)", reason: "no es un objeto JSON" }] };
    var problems = [], data = { maintenance: null, message: null, latestVersion: null, minSupportedVersion: null };
    if (typeof obj.maintenance === "boolean") data.maintenance = obj.maintenance;
    else problems.push({ field: "maintenance", reason: obj.maintenance === undefined ? "falta" : "no es booleano" });
    if (obj.message !== undefined && obj.message !== null) {
      if (typeof obj.message !== "string") problems.push({ field: "message", reason: "no es texto" });
      else if (obj.message.length > MAX_MESSAGE_LEN) problems.push({ field: "message", reason: "demasiado largo" });
      else data.message = obj.message; // se conserva EXACTAMENTE como llegó
    }
    ["latestVersion", "minSupportedVersion"].forEach(function (f) {
      var v = obj[f];
      if (v === undefined || v === null) problems.push({ field: f, reason: "falta" });
      else if (typeof v !== "string" || !parseVersion(v)) problems.push({ field: f, reason: "no es una versión válida" });
      else data[f] = v.trim();
    });
    return { ok: data.maintenance !== null, data: data, problems: problems };
  }

  /** Valida /api/version leyendo solo los dos campos de versión documentados. Útil si trae al menos uno válido. */
  function validateVersionDoc(obj) {
    if (!isObj(obj)) return { ok: false, data: null, problems: [{ field: "(respuesta)", reason: "no es un objeto JSON" }] };
    var problems = [], data = { latestVersion: null, minSupportedVersion: null };
    ["latestVersion", "minSupportedVersion"].forEach(function (f) {
      var v = obj[f];
      if (v === undefined || v === null) problems.push({ field: f, reason: "falta" });
      else if (typeof v !== "string" || !parseVersion(v)) problems.push({ field: f, reason: "no es una versión válida" });
      else data[f] = v.trim();
    });
    return { ok: !!(data.latestVersion || data.minSupportedVersion), data: data, problems: problems };
  }

  // ------------------------------------------------------------ clasificación del transporte
  var OFFLINE_ERRORS = { dns: 1, network: 1, timeout: 1 };
  var ERROR_TEXT = {
    timeout: "tiempo de espera agotado",
    dns: "no se pudo localizar el servidor (¿sin internet?)",
    network: "sin conexión con el servidor",
    ssl: "fallo de seguridad HTTPS",
    toolarge: "la respuesta es demasiado grande",
    redirect: "redirección rechazada",
    unknown: "error desconocido",
  };

  function failure(conn, detail, code) { return { ok: false, conn: conn, detail: detail, code: code == null ? null : code }; }

  /** Solo mira el transporte (error de red / código HTTP). No interpreta el cuerpo. */
  function classifyRecord(rec) {
    if (!isObj(rec)) return failure("error", "respuesta nativa ilegible");
    if (rec.error) {
      var kind = String(rec.error);
      return failure(OFFLINE_ERRORS[kind] ? "offline" : "error", ERROR_TEXT[kind] || ERROR_TEXT.unknown);
    }
    var code = rec.code | 0;
    if (code >= 200 && code < 300) return { ok: true, conn: "online", detail: null, code: code };
    if (code >= 300 && code < 400) return failure("error", "redirección rechazada (HTTP " + code + ")", code);
    if (code === 429) return failure("error", "demasiadas consultas (HTTP 429)", code);
    if (code === 404) return failure("error", "ruta no encontrada (HTTP 404)", code);
    if (code >= 500) return failure("error", "el servidor no está disponible (HTTP " + code + ")", code);
    return failure("error", "respuesta inesperada (HTTP " + code + ")", code);
  }

  function parseBody(rec) {
    try { return { ok: true, json: JSON.parse(String(rec.body == null ? "" : rec.body)) }; }
    catch (_) { return { ok: false, detail: "la respuesta no es JSON válido" }; }
  }

  // ------------------------------------------------------------ decisión (pura)
  /** Compara la versión instalada con latestVersion / minSupportedVersion. */
  function evalUpdate(installed, latest, min, hardBlockAllowed) {
    var out = { state: "unknown", installed: installed || null, latest: latest || null, min: min || null, hardBlock: false };
    if (!parseVersion(installed) || (!parseVersion(latest) && !parseVersion(min))) return out;
    var cMin = min ? compareVersions(installed, min) : null;
    var cLat = latest ? compareVersions(installed, latest) : null;
    if (cMin === -1) { out.state = "required"; out.hardBlock = !!hardBlockAllowed; }
    else if (cLat === -1) out.state = "available";
    else out.state = "none";
    return out;
  }

  /** Construye la vista (mantenimiento + actualización + pantalla bloqueante) a partir de los últimos datos VÁLIDOS. */
  function decide(inp) {
    var st = inp.status && inp.status.data ? inp.status : null;
    var vs = inp.version && inp.version.data ? inp.version : null;
    var now = inp.now;
    var latest = (vs && vs.data.latestVersion) || (st && st.data.latestVersion) || null;
    var min = (vs && vs.data.minSupportedVersion) || (st && st.data.minSupportedVersion) || null;
    var age = st ? Math.max(0, now - st.at) : null;
    var expired = !!st && st.data.maintenance === true && age > MAINT_CACHE_TTL_MS;
    var maintActive = !!st && st.data.maintenance === true && !expired;
    var hasMsg = !!st && typeof st.data.message === "string" && st.data.message.trim() !== "";
    var maintenance = {
      active: maintActive,
      known: !!st,
      expired: expired,
      fromCache: maintActive && inp.conn !== "online",
      serverMessage: hasMsg,
      message: hasMsg ? st.data.message : DEFAULT_MAINT_MESSAGE, // exactamente lo recibido; solo hay texto propio si no llegó ninguno
      checkedAt: st ? st.at : null,
    };
    var update = evalUpdate(inp.installed, latest, min, !inp.debuggable);
    var gate = null;
    if (maintActive) gate = { type: "maintenance", title: "Mantenimiento", message: maintenance.message };
    else if (update.state === "required" && update.hardBlock) gate = { type: "update-required", title: "Actualización necesaria", message: null };
    return { maintenance: maintenance, update: update, gate: gate, latest: latest, min: min };
  }

  function humanAge(ms) {
    if (ms == null || !isFinite(ms)) return "nunca";
    var s = Math.max(0, Math.round(ms / 1000));
    if (s < 45) return "hace unos segundos";
    var m = Math.round(s / 60); if (m < 60) return "hace " + m + " min";
    var h = Math.round(m / 60); if (h < 48) return "hace " + h + " h";
    return "hace " + Math.round(h / 24) + " días";
  }

  // ------------------------------------------------------------ cliente
  function createClient(opts) {
    opts = opts || {};
    var native = opts.native || null;
    var now = opts.now || Date.now;
    var T = opts.timers || { setTimeout: function (f, ms) { return setTimeout(f, ms); }, clearTimeout: function (id) { clearTimeout(id); } };
    var storage = opts.storage || null;
    var log = opts.log || function () {};
    var rnd = opts.random || function () { return Math.random().toString(36).slice(2) + Date.now().toString(36); };

    var cfg = { installedVersion: null, debuggable: false, releasesConfigured: false, baseUrl: BASE_URL, sdk: null };
    var cache = { status: null, version: null };          // últimos datos VÁLIDOS: { data, at }
    var last = { at: null, conn: "unknown", detail: null, endpoints: {}, problems: [] };
    var syncing = null, lastStartedAt = 0, fails = 0, timer = null, nextAt = null, started = false, stopped = false;
    var pending = {}, listeners = [];

    // ---- puente nativo
    function readConfig() {
      try {
        var c = native && native.config ? JSON.parse(native.config()) : null;
        if (isObj(c)) {
          cfg.installedVersion = typeof c.installedVersion === "string" ? c.installedVersion : null;
          cfg.debuggable = c.debuggable === true;
          cfg.releasesConfigured = c.releasesConfigured === true;
          cfg.sdk = typeof c.sdk === "number" ? c.sdk : null;
        }
      } catch (e) { log("warn", "dcpi:config", e); }
    }
    function callNative(endpoint) {
      return new Promise(function (resolve) {
        if (!native) { resolve({ error: "network", code: 0 }); return; }
        var id = rnd(), t0 = now(), done = false;
        var finish = function (rec) { if (done) return; done = true; delete pending[id]; T.clearTimeout(guard); rec.ms = rec.ms != null ? rec.ms : now() - t0; resolve(rec); };
        var guard = T.setTimeout(function () { finish({ error: "timeout", code: 0 }); }, CALL_TIMEOUT_MS);
        pending[id] = finish;
        try { native.request(id, endpoint); } catch (e) { finish({ error: "unknown", code: 0 }); }
      });
    }
    /** Lo llama Kotlin (window.__dcpiNative.onResult) con el resultado crudo de una petición. */
    function onNativeResult(id, json) {
      var f = pending[id]; if (!f) return; // ids desconocidos o ya resueltos se ignoran
      var rec; try { rec = JSON.parse(json); } catch (_) { rec = null; }
      f(isObj(rec) ? rec : { error: "unknown", code: 0 });
    }

    // ---- caché persistente (último estado válido)
    function persist() {
      var blob = JSON.stringify({ v: CACHE_VERSION, status: cache.status, version: cache.version, last: last });
      try { if (native && native.cacheSet) native.cacheSet(blob); else if (storage) storage.setItem("waas-dcpi-cache", blob); }
      catch (e) { log("warn", "dcpi:cache-escritura", e); }
    }
    function loadCache() {
      var raw = null;
      try { raw = native && native.cacheGet ? native.cacheGet() : storage ? storage.getItem("waas-dcpi-cache") : null; } catch (_) { raw = null; }
      if (!raw) return;
      try {
        var c = JSON.parse(raw);
        if (!isObj(c) || c.v !== CACHE_VERSION) return;
        var t = now();
        var okAt = function (x) { return typeof x === "number" && isFinite(x) && x > 0 && x <= t + 5 * 60e3; }; // descarta fechas futuras (reloj manipulado)
        if (isObj(c.status) && okAt(c.status.at)) { var v = validateStatus(c.status.data); if (v.ok) cache.status = { data: v.data, at: c.status.at }; }
        if (isObj(c.version) && okAt(c.version.at)) { var w = validateVersionDoc(c.version.data); if (w.ok) cache.version = { data: w.data, at: c.version.at }; }
        if (isObj(c.last) && okAt(c.last.at)) { last.at = c.last.at; last.conn = "unknown"; last.detail = "último intento anterior: " + (typeof c.last.detail === "string" ? c.last.detail.slice(0, 120) : "correcto"); }
      } catch (_) { /* caché corrupta: se ignora */ }
    }

    // ---- estado público
    function snapshot() {
      var d = decide({ status: cache.status, version: cache.version, installed: cfg.installedVersion, debuggable: cfg.debuggable, now: now(), conn: last.conn });
      var s = cache.status ? cache.status.data : null;
      var connText = !native ? "Sin puente nativo" : syncing ? "Comprobando…" : last.conn === "online" ? "Conectado" : last.conn === "offline" ? "Sin conexión" : last.conn === "error" ? "Servidor con problemas" : "Sin comprobar";
      return {
        phase: syncing ? "syncing" : "idle",
        conn: last.conn, connText: connText, detail: last.detail,
        lastAttemptAt: last.at, lastOkAt: cache.status ? cache.status.at : null, nextSyncAt: nextAt,
        stale: last.conn !== "online" && !!cache.status,
        endpoints: last.endpoints, problems: last.problems,
        server: { maintenance: s ? s.maintenance : null, message: s ? s.message : null, latestVersion: d.latest, minSupportedVersion: d.min, fetchedAt: cache.status ? cache.status.at : null },
        maintenance: d.maintenance, update: d.update, gate: d.gate,
        installedVersion: cfg.installedVersion, debuggable: cfg.debuggable, hasNative: !!native, releasesConfigured: cfg.releasesConfigured,
        baseUrl: cfg.baseUrl,
      };
    }
    function emit() { var s = snapshot(); listeners.slice().forEach(function (fn) { try { fn(s); } catch (e) { log("warn", "dcpi:suscriptor", e); } }); }
    function subscribe(fn) { listeners.push(fn); try { fn(snapshot()); } catch (_) { /* nada */ } return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; }

    // ---- sincronización
    function schedule() {
      if (stopped) return;
      if (timer) T.clearTimeout(timer);
      var delay = last.conn === "online" ? SYNC_INTERVAL_MS : RETRY_STEPS_MS[Math.min(Math.max(fails, 1) - 1, RETRY_STEPS_MS.length - 1)];
      nextAt = now() + delay;
      timer = T.setTimeout(function () { timer = null; sync({ reason: "programada" }); }, Math.min(delay, 2147483000));
    }

    function sync(o) {
      o = o || {};
      if (syncing) return syncing; // una sola sincronización a la vez
      var gap = o.minGapMs != null ? o.minGapMs : MIN_MANUAL_GAP_MS;
      if (o.manual && now() - lastStartedAt < gap) return Promise.resolve(Object.assign(snapshot(), { throttled: true })); // la interfaz lo avisa
      lastStartedAt = now();
      syncing = (function () {
        emit();
        return Promise.all(ENDPOINTS.map(callNative)).then(function (recs) {
          var R = { health: recs[0], status: recs[1], version: recs[2] };
          var C = { health: classifyRecord(R.health), status: classifyRecord(R.status), version: classifyRecord(R.version) };
          var problems = [], statusV = null, versionV = null;

          if (C.status.ok) {
            var p = parseBody(R.status);
            if (!p.ok) C.status = failure("error", p.detail, C.status.code);
            else {
              var v = validateStatus(p.json);
              v.problems.forEach(function (x) { problems.push({ endpoint: "status", field: x.field, reason: x.reason }); });
              if (!v.ok) C.status = failure("error", "datos incompletos: " + (v.problems[0] ? v.problems[0].field + " " + v.problems[0].reason : "respuesta vacía"), C.status.code);
              else statusV = v;
            }
          }
          if (C.version.ok) {
            var q = parseBody(R.version);
            if (!q.ok) { C.version = failure("error", q.detail, C.version.code); }
            else {
              var w = validateVersionDoc(q.json);
              if (!w.ok) C.version = failure("error", "sin datos de versión utilizables", C.version.code);
              else versionV = w;
            }
          }

          if (statusV) { cache.status = { data: statusV.data, at: now() }; }
          if (versionV) { cache.version = { data: versionV.data, at: now() }; }

          var conn, detail = null;
          if (statusV) {
            conn = "online";
            var notes = [];
            if (!C.health.ok) notes.push("health: " + C.health.detail);
            if (!C.version.ok) notes.push("version: " + C.version.detail);
            detail = notes.length ? notes.join(" · ") : null;
          } else { conn = C.status.conn === "online" ? "error" : C.status.conn; detail = C.status.detail; }

          fails = conn === "online" ? 0 : fails + 1;
          last = { at: now(), conn: conn, detail: detail, problems: problems, endpoints: {} };
          ENDPOINTS.forEach(function (e) { last.endpoints[e] = { state: C[e].ok ? "ok" : "fail", code: C[e].code, detail: C[e].detail, ms: R[e].ms != null ? R[e].ms : null }; });
          persist();
          log(conn === "online" ? "info" : "warn", "dcpi:sync", { conn: conn, detail: detail, motivo: o.reason || (o.manual ? "manual" : "") });
        }).catch(function (e) {
          fails++; last = { at: now(), conn: "error", detail: "error interno de sincronización", problems: [], endpoints: {} };
          log("error", "dcpi:sync-error", e);
        }).then(function () { syncing = null; schedule(); emit(); return snapshot(); });
      })();
      return syncing;
    }

    function start() {
      if (started) return; started = true; stopped = false;
      readConfig(); loadCache(); emit();
      sync({ reason: "inicio" }); // NO se espera: no bloquea la interfaz
    }
    function stop() { stopped = true; if (timer) T.clearTimeout(timer); timer = null; }

    var api = {
      start: start, stop: stop, sync: function (o) { return sync(o); }, getState: snapshot, subscribe: subscribe,
      openReleases: function () { try { return !!(native && native.openReleases && native.openReleases()); } catch (_) { return false; } },
      diagnostics: function () { var s = snapshot(); return JSON.stringify({ conn: s.conn, detail: s.detail, lastAttemptAt: s.lastAttemptAt, lastOkAt: s.lastOkAt, endpoints: s.endpoints, problems: s.problems, installed: s.installedVersion, latest: s.server.latestVersion, min: s.server.minSupportedVersion, maintenance: s.maintenance.active }); },
      onNativeResult: onNativeResult, constants: { BASE_URL: BASE_URL, SYNC_INTERVAL_MS: SYNC_INTERVAL_MS, MAINT_CACHE_TTL_MS: MAINT_CACHE_TTL_MS, MIN_MANUAL_GAP_MS: MIN_MANUAL_GAP_MS, RETRY_STEPS_MS: RETRY_STEPS_MS },
      humanAge: humanAge,
    };
    return api;
  }

  // ------------------------------------------------------------ arranque en la app
  function boot(root) {
    var native = root.DcpiServer && typeof root.DcpiServer.request === "function" ? root.DcpiServer : null;
    var storage = null; try { storage = root.localStorage; } catch (_) { storage = null; }
    var W = root.WAAS;
    var log = function (level, ev, data) { try { if (W && W[level]) W[level]("dcpi:" + ev.replace(/^dcpi:/, ""), data); } catch (_) { /* sin registro */ } };
    var client = createClient({ native: native, storage: storage, log: function (l, e, d) { log(l, e, d); } });
    root.__dcpiNative = { onResult: function (id, json) { client.onNativeResult(id, json); } };
    if (root.document && root.addEventListener) {
      // Si pasaron 12 h mientras la app estaba en segundo plano, se sincroniza al volver; y al recuperar la red.
      root.document.addEventListener("visibilitychange", function () {
        if (root.document.visibilityState !== "visible") return;
        var s = client.getState();
        if (!s.lastAttemptAt || Date.now() - s.lastAttemptAt >= SYNC_INTERVAL_MS) client.sync({ reason: "al-volver" });
      });
      root.addEventListener("online", function () { if (client.getState().conn !== "online") client.sync({ reason: "red-recuperada" }); });
    }
    client.start();
    return client;
  }

  return {
    parseVersion: parseVersion, compareVersions: compareVersions, validateStatus: validateStatus, validateVersionDoc: validateVersionDoc,
    classifyRecord: classifyRecord, parseBody: parseBody, evalUpdate: evalUpdate, decide: decide, humanAge: humanAge,
    createClient: createClient, boot: boot,
    constants: { BASE_URL: BASE_URL, ENDPOINTS: ENDPOINTS, SYNC_INTERVAL_MS: SYNC_INTERVAL_MS, MAINT_CACHE_TTL_MS: MAINT_CACHE_TTL_MS, MIN_MANUAL_GAP_MS: MIN_MANUAL_GAP_MS, CALL_TIMEOUT_MS: CALL_TIMEOUT_MS, RETRY_STEPS_MS: RETRY_STEPS_MS, MAX_MESSAGE_LEN: MAX_MESSAGE_LEN, DEFAULT_MAINT_MESSAGE: DEFAULT_MAINT_MESSAGE },
  };
});
