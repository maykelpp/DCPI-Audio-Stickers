const test = require("node:test"); const assert = require("node:assert/strict");
const { dcpi } = require("./helpers");
const D = dcpi;

test("versiones: formatos aceptados y rechazados", () => {
  for (const v of ["1.2", "1.0.37", "v3.0", "V3", "3.0.0-beta.1", "1.2.3+build5", "10.20.30.40"]) assert.ok(D.parseVersion(v), v);
  for (const v of ["", "abc", "v", "1..2", "1.2.3.4.5", "1.2-", "latest", null, undefined, 12, {}, "1.2 beta", "1.2.x", "<script>"]) assert.equal(D.parseVersion(v), null, String(v));
});
test("versiones: comparación numérica (no alfabética) y prefijo v", () => {
  const c = D.compareVersions;
  assert.equal(c("1.2", "v3.0"), -1);
  assert.equal(c("v3.0", "3.0.0"), 0);
  assert.equal(c("1.10", "1.9"), 1);
  assert.equal(c("1.0.37", "1.0.4"), 1);
  assert.equal(c("2", "2.0.0.0"), 0);
  assert.equal(c("1.2.0-beta", "1.2.0"), -1);
  assert.equal(c("1.2.0", "1.2.0-beta"), 1);
  assert.equal(c("1.2.0-alpha", "1.2.0-beta"), -1);
  assert.equal(c("1.2+a", "1.2+b"), 0);
  assert.equal(c("x", "1.0"), null);
  assert.equal(c("1.0", undefined), null);
});
test("estado: respuesta completa válida", () => {
  const r = D.validateStatus({ maintenance: false, message: "ok", latestVersion: "v3.0", minSupportedVersion: "v1.0", extra: 1 });
  assert.equal(r.ok, true); assert.deepEqual(r.problems, []);
  assert.deepEqual(r.data, { maintenance: false, message: "ok", latestVersion: "v3.0", minSupportedVersion: "v1.0" });
});
test("estado: 'maintenance' debe ser booleano (no se aceptan 'true', 1, null ni ausente)", () => {
  for (const m of ["true", "false", 1, 0, null, "", {}, []]) { const r = D.validateStatus({ maintenance: m }); assert.equal(r.ok, false, JSON.stringify(m)); assert.ok(r.problems.some((p) => p.field === "maintenance")); }
  assert.equal(D.validateStatus({}).ok, false);
});
test("estado: datos incompletos siguen siendo utilizables pero se señalan", () => {
  const r = D.validateStatus({ maintenance: true });
  assert.equal(r.ok, true); assert.equal(r.data.message, null);
  assert.deepEqual(r.problems.map((p) => p.field).sort(), ["latestVersion", "minSupportedVersion"]);
});
test("estado: campos corruptos se descartan sin romper", () => {
  const r = D.validateStatus({ maintenance: false, message: 42, latestVersion: "banana", minSupportedVersion: 3 });
  assert.equal(r.ok, true); assert.equal(r.data.message, null); assert.equal(r.data.latestVersion, null); assert.equal(r.data.minSupportedVersion, null);
  assert.equal(r.problems.length, 3);
  assert.equal(D.validateStatus({ maintenance: true, message: "x".repeat(2001) }).data.message, null);
  assert.equal(D.validateStatus({ maintenance: true, message: "x".repeat(2000) }).data.message.length, 2000);
});
test("estado: raíz que no es objeto", () => { for (const x of [null, undefined, [], "texto", 5, true]) assert.equal(D.validateStatus(x).ok, false); });
test("estado: el mensaje se conserva EXACTAMENTE (espacios, saltos, HTML, unicode)", () => {
  const msg = "  Línea 1\n<b>Línea 2</b> & \"comillas\" 🚧  ";
  assert.equal(D.validateStatus({ maintenance: true, message: msg }).data.message, msg);
});
test("versión: se leen solo latestVersion/minSupportedVersion", () => {
  assert.equal(D.validateVersionDoc({ latestVersion: "v3.0" }).ok, true);
  assert.equal(D.validateVersionDoc({ minSupportedVersion: "1.0" }).ok, true);
  assert.equal(D.validateVersionDoc({ version: "3.0" }).ok, false); // no se inventan otros nombres de campo
  assert.equal(D.validateVersionDoc([]).ok, false);
});
test("transporte: errores de red = sin conexión; el resto = servidor con problemas", () => {
  for (const e of ["timeout", "dns", "network"]) assert.equal(D.classifyRecord({ error: e }).conn, "offline", e);
  for (const e of ["ssl", "toolarge", "redirect", "unknown", "raro"]) assert.equal(D.classifyRecord({ error: e }).conn, "error", e);
  assert.equal(D.classifyRecord(null).conn, "error");
});
test("transporte: códigos HTTP", () => {
  assert.equal(D.classifyRecord({ code: 200 }).ok, true);
  assert.equal(D.classifyRecord({ code: 204 }).ok, true);
  for (const c of [301, 302, 307]) assert.match(D.classifyRecord({ code: c }).detail, /redirección/);
  assert.match(D.classifyRecord({ code: 404 }).detail, /404/);
  assert.match(D.classifyRecord({ code: 429 }).detail, /429/);
  for (const c of [500, 502, 503, 504]) { const r = D.classifyRecord({ code: c }); assert.equal(r.ok, false); assert.equal(r.conn, "error"); assert.match(r.detail, new RegExp(String(c))); }
  assert.equal(D.classifyRecord({ code: 0 }).ok, false);
});
test("cuerpo: JSON inválido y vacío", () => { assert.equal(D.parseBody({ body: "{x" }).ok, false); assert.equal(D.parseBody({ body: "" }).ok, false); assert.equal(D.parseBody({}).ok, false); assert.equal(D.parseBody({ body: '{"a":1}' }).ok, true); });
test("actualización: instalada vs última vs mínima", () => {
  const e = D.evalUpdate;
  assert.equal(e("1.2", "1.2", "1.0", true).state, "none");
  assert.equal(e("1.3", "1.2", "1.0", true).state, "none");   // más nueva que la publicada
  assert.equal(e("1.2", "v3.0", "1.0", true).state, "available");
  assert.equal(e("1.2", "v3.0", "v3.0", true).state, "required");
  assert.equal(e("1.2", "v3.0", "v3.0", true).hardBlock, true);
  assert.equal(e("1.2", "v3.0", "v3.0", false).hardBlock, false); // compilación de depuración: nunca bloquea
  assert.equal(e("1.2", "v3.0", undefined, true).state, "available");
  assert.equal(e("1.2", undefined, "1.5", true).state, "required");
  assert.equal(e("raro", "1.0", "1.0", true).state, "unknown");
  assert.equal(e("1.2", null, null, true).state, "unknown");
  assert.equal(e("1.2", "basura", "tambien basura", true).state, "unknown");
});
const now = 1_700_000_000_000;
const st = (data, at = now) => ({ data: Object.assign({ maintenance: false, message: null, latestVersion: null, minSupportedVersion: null }, data), at });
test("decisión: mantenimiento activo muestra exactamente el mensaje del servidor", () => {
  const d = D.decide({ status: st({ maintenance: true, message: "Volvemos a las 18:00\nGracias" }), installed: "1.2", now, conn: "online" });
  assert.equal(d.gate.type, "maintenance"); assert.equal(d.gate.message, "Volvemos a las 18:00\nGracias"); assert.equal(d.maintenance.serverMessage, true); assert.equal(d.maintenance.fromCache, false);
});
test("decisión: sin mensaje del servidor se usa un texto genérico y se marca", () => {
  for (const m of [null, "", "   "]) { const d = D.decide({ status: st({ maintenance: true, message: m }), installed: "1.2", now, conn: "online" }); assert.equal(d.gate.message, D.constants.DEFAULT_MAINT_MESSAGE); assert.equal(d.maintenance.serverMessage, false); }
});
test("decisión: mantenimiento desactivado no bloquea", () => { assert.equal(D.decide({ status: st({ maintenance: false, message: "texto" }), installed: "1.2", now, conn: "online" }).gate, null); });
test("decisión: sin datos (nunca hubo respuesta válida) no bloquea", () => { const d = D.decide({ status: null, installed: "1.2", now, conn: "offline" }); assert.equal(d.gate, null); assert.equal(d.maintenance.known, false); });
test("decisión: mantenimiento cacheado sin conexión se mantiene pero se marca como caché", () => { const d = D.decide({ status: st({ maintenance: true, message: "M" }, now - 3600e3), installed: "1.2", now, conn: "offline" }); assert.equal(d.gate.type, "maintenance"); assert.equal(d.maintenance.fromCache, true); });
test("decisión: mantenimiento cacheado caduca a las 24 h", () => {
  const ttl = D.constants.MAINT_CACHE_TTL_MS;
  assert.equal(D.decide({ status: st({ maintenance: true, message: "M" }, now - ttl + 1000), installed: "1.2", now, conn: "offline" }).gate.type, "maintenance");
  const d = D.decide({ status: st({ maintenance: true, message: "M" }, now - ttl - 1000), installed: "1.2", now, conn: "offline" });
  assert.equal(d.gate, null); assert.equal(d.maintenance.expired, true);
});
test("decisión: mantenimiento tiene prioridad sobre actualización obligatoria", () => {
  const d = D.decide({ status: st({ maintenance: true, message: "M", latestVersion: "9.0", minSupportedVersion: "9.0" }), installed: "1.2", now, conn: "online" });
  assert.equal(d.gate.type, "maintenance");
});
test("decisión: actualización obligatoria bloquea solo en compilaciones de producción", () => {
  const s = st({ latestVersion: "v3.0", minSupportedVersion: "v3.0" });
  assert.equal(D.decide({ status: s, installed: "1.2", debuggable: false, now, conn: "online" }).gate.type, "update-required");
  const dbg = D.decide({ status: s, installed: "1.2", debuggable: true, now, conn: "online" });
  assert.equal(dbg.gate, null); assert.equal(dbg.update.state, "required");
});
test("decisión: /api/version tiene prioridad sobre /api/status para las versiones", () => {
  const d = D.decide({ status: st({ latestVersion: "1.0", minSupportedVersion: "1.0" }), version: { data: { latestVersion: "2.0", minSupportedVersion: "1.5" }, at: now }, installed: "1.2", now, conn: "online" });
  assert.equal(d.latest, "2.0"); assert.equal(d.min, "1.5"); assert.equal(d.update.state, "required");
});
test("humanAge", () => { assert.equal(D.humanAge(null), "nunca"); assert.equal(D.humanAge(5e3), "hace unos segundos"); assert.equal(D.humanAge(5 * 60e3), "hace 5 min"); assert.equal(D.humanAge(3 * 3600e3), "hace 3 h"); assert.equal(D.humanAge(72 * 3600e3), "hace 3 días"); });
