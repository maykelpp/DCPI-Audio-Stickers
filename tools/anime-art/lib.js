// Generador de fondos anime ORIGINALES (SVG ligeros: solo degradados, formas y trazos; sin filtros pesados).
// Lienzo vertical 1080x1920; se adapta a cualquier pantalla con "cover". Ejecutar: node tools/anime-art/generate.js
let seed = 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const rr = (a, b) => a + (b - a) * rnd();
const f = (n) => (Math.abs(n) >= 20 ? Math.round(n) : Math.round(n * 10) / 10); // enteros en coordenadas grandes: SVG más ligeros
const W = 1080, H = 1920;

function wrap(id, defs, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`;
}
const lin = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ""}/>`).join("")}</linearGradient>`;
const rad = (id, stops) => `<radialGradient id="${id}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ""}/>`).join("")}</radialGradient>`;

function stars(n, y0, y1, color = "#fff", maxR = 2.6) { let s = ""; for (let i = 0; i < n; i++) { const r = rr(0.6, maxR); s += `<circle cx="${f(rr(0, W))}" cy="${f(rr(y0, y1))}" r="${f(r)}" fill="${color}" opacity="${f(rr(0.35, 1))}"/>`; } return s; }
function cloud(cx, cy, s, fill, op) { const e = (dx, dy, rx, ry) => `<ellipse cx="${f(cx + dx * s)}" cy="${f(cy + dy * s)}" rx="${f(rx * s)}" ry="${f(ry * s)}"/>`; return `<g fill="${fill}" opacity="${op}">${e(0, 0, 150, 34)}${e(-90, -22, 80, 36)}${e(20, -40, 90, 44)}${e(110, -14, 70, 30)}</g>`; }
function petals(n, color, y0 = 0, y1 = H) { let s = ""; for (let i = 0; i < n; i++) { const x = rr(0, W), y = rr(y0, y1), r = rr(6, 15), a = rr(0, 180); s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 0.55)}" transform="rotate(${f(a)} ${f(x)} ${f(y)})" fill="${color}" opacity="${f(rr(0.35, 0.9))}"/>`; } return s; }
function skyline(baseY, minH, maxH, fill, win, density, seedShift = 0) {
  let x = -20, s = "", w = "";
  while (x < W + 20) { const bw = rr(50, 120), bh = rr(minH, maxH); s += `<rect x="${f(x)}" y="${f(baseY - bh)}" width="${f(bw)}" height="${f(bh + 400)}" fill="${fill}"/>`;
    if (win) for (let yy = baseY - bh + 20; yy < baseY - 14; yy += 30) for (let xx = x + 10; xx < x + bw - 12; xx += 22) if (rnd() < density) w += `<rect x="${f(xx)}" y="${f(yy)}" width="9" height="14" fill="${win[Math.floor(rnd() * win.length)]}" opacity="${f(rr(0.55, 1))}"/>`;
    x += bw + rr(0, 6); }
  return s + w;
}
function mountain(baseY, peakY, x0, x1, fill, op = 1) { const pts = []; const n = 7; for (let i = 0; i <= n; i++) pts.push([x0 + (x1 - x0) * i / n, i === 0 || i === n ? baseY : baseY - (baseY - peakY) * rr(0.35, 1)]); let d = `M ${pts[0][0]},${baseY + 200} L ${pts.map((p) => p.join(",")).join(" L ")} L ${x1},${baseY + 200} Z`; return `<path d="${d}" fill="${fill}" opacity="${op}"/>`; }
function branch(x, y, pts, color) { return `<path d="M ${x},${y} ${pts.map((p) => "Q " + p.join(" ")).join(" ")}" fill="none" stroke="${color}" stroke-width="14" stroke-linecap="round"/>`; }
function blossoms(cx, cy, n, spread, colors) { let s = ""; for (let i = 0; i < n; i++) s += `<circle cx="${f(cx + rr(-spread, spread))}" cy="${f(cy + rr(-spread * 0.55, spread * 0.55))}" r="${f(rr(14, 34))}" fill="${colors[Math.floor(rnd() * colors.length)]}" opacity="${f(rr(0.55, 0.95))}"/>`; return s; }
function rain(n, color, len = 70) { let s = ""; for (let i = 0; i < n; i++) { const x = rr(-50, W), y = rr(0, H); s += `<line x1="${f(x)}" y1="${f(y)}" x2="${f(x - len * 0.18)}" y2="${f(y + len)}" stroke="${color}" stroke-width="${f(rr(1, 2.4))}" opacity="${f(rr(0.15, 0.55))}"/>`; } return s; }
function bokeh(n, colors, y0, y1) { let s = ""; for (let i = 0; i < n; i++) s += `<circle cx="${f(rr(0, W))}" cy="${f(rr(y0, y1))}" r="${f(rr(14, 60))}" fill="${colors[Math.floor(rnd() * colors.length)]}" opacity="${f(rr(0.08, 0.28))}"/>`; return s; }
function meteors(n, color) { let s = ""; for (let i = 0; i < n; i++) { const x = rr(100, W), y = rr(80, 900), l = rr(140, 300); s += `<line x1="${f(x)}" y1="${f(y)}" x2="${f(x - l)}" y2="${f(y - l * 0.55)}" stroke="${color}" stroke-width="${f(rr(2, 4))}" stroke-linecap="round" opacity="${f(rr(0.4, 0.9))}"/>`; } return s; }
const seedSet = (n) => { seed = n; };
module.exports = { W, H, rnd, rr, f, wrap, lin, rad, stars, cloud, petals, skyline, mountain, branch, blossoms, rain, bokeh, meteors, seedSet };
