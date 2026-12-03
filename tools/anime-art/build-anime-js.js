// Compone assets/anime.js a partir de las escenas generadas. Uso: node tools/anime-art/build-anime-js.js [carpeta_out]
const fs = require("fs"), path = require("path");
const dir = process.argv[2] || path.join(__dirname, "out");
const scenes = JSON.parse(fs.readFileSync(path.join(dir, "scenes.json"), "utf8"));
const data = scenes.map((s) => `    { id: ${JSON.stringify(s.id)}, cat: ${JSON.stringify(s.cat)}, nombre: ${JSON.stringify(s.nombre)}, acento: ${JSON.stringify(s.acento)}, fy: ${s.fy},\n      svg: ${JSON.stringify(s.svg)} }`).join(",\n");
const out = `// ElizaWA · catálogo de fondos ANIME (ilustraciones ORIGINALES en SVG; sin personajes ni marcas de terceros).
// Generado por tools/anime-art/build-anime-js.js — no editar a mano: cambia tools/anime-art/generate.js y vuelve a generar.
// Cada fondo es un SVG vertical 1080x1920 (solo degradados y formas, sin filtros) que se adapta a cualquier pantalla con "cover".
// Para AÑADIR un fondo: agrega una escena en generate.js (o un objeto {id, cat, nombre, acento, fy, svg} a FONDOS) y regenera.
(function (root, factory) {
  "use strict";
  var lib = factory();
  if (typeof module === "object" && module && module.exports) module.exports = lib;
  if (root && root.WAAS && !root.WAAS.anime) root.WAAS.anime = lib;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  var CATEGORIAS = [["femenino", "Femenino"], ["masculino", "Masculino"], ["variados", "Variados"]];
  var FONDOS = [
${data}
  ];
  var LIMITS = { opMin: 40, opMax: 100, blurMin: 4, blurMax: 24 };
  var cache = {};
  function get(id) { for (var i = 0; i < FONDOS.length; i++) if (FONDOS[i].id === id) return FONDOS[i]; return null; }
  function ids() { return FONDOS.map(function (f) { return f.id; }); }
  function porCategoria(cat) { return FONDOS.filter(function (f) { return f.cat === cat; }); }
  /** URI de datos del SVG (se calcula bajo demanda y se guarda en caché). */
  function uri(id) { var f = get(id); if (!f) return null; return cache[id] || (cache[id] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(f.svg)); }
  function clamp(v, a, b, d) { v = +v; return isFinite(v) ? Math.min(b, Math.max(a, Math.round(v))) : d; }
  /** Normaliza y valida los ajustes guardados (nunca confía en lo almacenado). */
  function sanitize(o) {
    o = o && typeof o === "object" && !Array.isArray(o) ? o : {};
    return {
      fondo: o.fondo === "original" || get(o.fondo) ? o.fondo : "original",
      intensidad: clamp(o.intensidad, LIMITS.opMin, LIMITS.opMax, 100),
      cristal: o.cristal !== false,
      blur: clamp(o.blur, LIMITS.blurMin, LIMITS.blurMax, 14),
    };
  }
  return { CATEGORIAS: CATEGORIAS, FONDOS: FONDOS, LIMITS: LIMITS, get: get, ids: ids, porCategoria: porCategoria, uri: uri, sanitize: sanitize };
});
`;
fs.writeFileSync(path.join(__dirname, "../../android/app/src/main/assets/anime.js"), out);
console.log("assets/anime.js: " + (out.length / 1024).toFixed(1) + " KB · " + scenes.length + " fondos");
