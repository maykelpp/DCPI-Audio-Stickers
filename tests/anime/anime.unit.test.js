const test = require("node:test"); const assert = require("node:assert/strict"); const path = require("node:path");
const A = require(path.join(__dirname, "../../android/app/src/main/assets/anime.js"));

test("catálogo: 7 fondos con ids únicos y categorías femenino 2 / masculino 2 / variados 3", () => {
  assert.equal(A.FONDOS.length, 7); assert.equal(new Set(A.ids()).size, 7);
  assert.deepEqual(A.CATEGORIAS.map((c) => A.porCategoria(c[0]).length), [2, 2, 3]);
  assert.deepEqual(A.CATEGORIAS.map((c) => c[0]), ["femenino", "masculino", "variados"]);
});
test("catálogo: cada fondo tiene nombre, acento hexadecimal, foco vertical y un SVG válido", () => {
  for (const f of A.FONDOS) {
    assert.ok(f.nombre && f.nombre.length > 3, f.id); assert.match(f.acento, /^#[0-9a-f]{6}$/i, f.id); assert.ok(f.fy >= 0 && f.fy <= 100, f.id);
    assert.match(f.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 1080 1920"/, f.id); assert.ok(f.svg.endsWith("</svg>"), f.id);
  }
});
test("seguridad y peso: SVG sin scripts, filtros, imágenes ni referencias externas; ≤ 25 KB cada uno", () => {
  for (const f of A.FONDOS) {
    assert.ok(!/<script|<filter|<image|<foreignObject|<style|onload=|onerror=|javascript:|href=|@import|url\(\s*["']?https?:/i.test(f.svg), f.id);
    assert.ok(Buffer.byteLength(f.svg) <= 25 * 1024, f.id + " " + Buffer.byteLength(f.svg));
  }
});
test("uri(): data-URI del SVG, estable y nulo para ids desconocidos", () => {
  const u = A.uri("fem-sakura"); assert.ok(u.startsWith("data:image/svg+xml;charset=utf-8,")); assert.strictEqual(A.uri("fem-sakura"), u);
  assert.equal(decodeURIComponent(u.split(",").slice(1).join(",")), A.get("fem-sakura").svg);
  for (const bad of ["", "nope", null, undefined, "__proto__", "constructor", 5]) assert.equal(A.uri(bad), null, String(bad));
});
test("sanitize(): valores válidos se conservan; inválidos, hostiles o fuera de rango se normalizan", () => {
  assert.deepEqual(A.sanitize({ fondo: "mas-ciudad", intensidad: 70, cristal: false, blur: 8 }), { fondo: "mas-ciudad", intensidad: 70, cristal: false, blur: 8 });
  assert.deepEqual(A.sanitize(undefined), { fondo: "original", intensidad: 100, cristal: true, blur: 14 });
  for (const f of ["<script>alert(1)</script>", "../../x", "FEM-SAKURA", "", null, 7, {}, [], "__proto__"]) assert.equal(A.sanitize({ fondo: f }).fondo, "original", String(f));
  assert.equal(A.sanitize({ intensidad: 5 }).intensidad, 40); assert.equal(A.sanitize({ intensidad: 999 }).intensidad, 100); assert.equal(A.sanitize({ intensidad: "abc" }).intensidad, 100);
  assert.equal(A.sanitize({ blur: 1 }).blur, 4); assert.equal(A.sanitize({ blur: 9999 }).blur, 24); assert.equal(A.sanitize({ blur: NaN }).blur, 14);
  for (const x of ["texto", 5, true, [], null]) assert.deepEqual(A.sanitize(x), { fondo: "original", intensidad: 100, cristal: true, blur: 14 });
  assert.equal(A.sanitize({ cristal: 0 }).cristal, true, "solo el booleano false desactiva el cristal");
});
test("las claves heredadas de Object no se cuelan como fondos", () => { for (const k of ["toString", "hasOwnProperty", "valueOf"]) assert.equal(A.get(k), null); });
