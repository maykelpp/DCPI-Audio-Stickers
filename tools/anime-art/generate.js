// Genera assets/anime-art.generated.js con los 7 fondos. Uso: node tools/anime-art/generate.js
const fs = require("fs"), path = require("path");
const L = require("./lib"); const { girl, boy } = require("./chars");
const { W, H, wrap, lin, rad, stars, cloud, petals, skyline, mountain, branch, blossoms, rain, bokeh, meteors, seedSet, f, rr } = L;
const scenes = [];

// ---------- FEMENINO 1 · Atardecer en la azotea
seedSet(11);
scenes.push({ id: "fem-atardecer", cat: "femenino", nombre: "Atardecer en la azotea", acento: "#ff9ec4", fy: 55,
  svg: wrap("a", lin("sky", [[0, "#2b2a6b"], [0.38, "#8a3f9a"], [0.62, "#ff7aa2"], [0.82, "#ffb07a"], [1, "#ffd9a0"]]) + rad("sun", [[0, "#fff6d6", 1], [0.35, "#ffd79a", 0.9], [1, "#ff9a7a", 0]]) + lin("ray", [[0, "#fff1c9", 0.5], [1, "#fff1c9", 0]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` + stars(45, 0, 520, "#ffe9f5", 2.2) +
    `<circle cx="730" cy="960" r="330" fill="url(#sun)"/><circle cx="730" cy="960" r="128" fill="#fff3cf"/>` +
    `<polygon points="730,960 140,0 330,0" fill="url(#ray)" opacity=".5"/><polygon points="730,960 560,0 700,0" fill="url(#ray)" opacity=".35"/>` +
    cloud(200, 560, 1.5, "#ffd1e6", 0.55) + cloud(880, 430, 1.1, "#ffc3dc", 0.5) + cloud(480, 1040, 1.9, "#ff9fb8", 0.5) + cloud(950, 1120, 1.2, "#ffb1a0", 0.55) +
    skyline(1330, 90, 340, "#4b2b66", ["#ffe3a6", "#ffc27a"], 0.1) + skyline(1420, 60, 210, "#2d1a45", ["#ffd98a", "#ffb36b"], 0.12) +
    `<path d="M 330,320 q 14,-14 28,0 q 14,-14 28,0" stroke="#3a2250" stroke-width="3" fill="none"/><path d="M 470,250 q 12,-12 24,0 q 12,-12 24,0" stroke="#3a2250" stroke-width="3" fill="none"/>` +
    `<rect x="0" y="1500" width="${W}" height="${H - 1500}" fill="#1f1236"/><rect x="0" y="1494" width="${W}" height="10" fill="#34204f"/>` +
    `<g stroke="#2b1a47" stroke-width="7" fill="none"><line x1="0" y1="1380" x2="${W}" y2="1380"/><line x1="0" y1="1440" x2="${W}" y2="1440"/>${Array.from({ length: 14 }, (_, i) => `<line x1="${i * 84 + 20}" y1="1380" x2="${i * 84 + 20}" y2="1500"/>`).join("")}</g>` +
    girl(560, 1500, 1.04, { dark: "#1d1033", mid: "#38245c", rim: "#ffb38a", accent: "#ff7aa2" }) + petals(34, "#ffc6dc", 300, 1500)) });

// ---------- FEMENINO 2 · Sakura bajo la luna
seedSet(23);
scenes.push({ id: "fem-sakura", cat: "femenino", nombre: "Sakura bajo la luna", acento: "#ffa6d9", fy: 52,
  svg: wrap("b", lin("sky", [[0, "#0d1240"], [0.5, "#2c2f7a"], [0.85, "#7a5aa8"], [1, "#d49ac8"]]) + rad("moon", [[0, "#ffffff", 1], [0.5, "#e8eaff", 0.55], [1, "#bcc4ff", 0]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` + stars(90, 0, 1100, "#ffffff", 2.4) +
    `<circle cx="760" cy="520" r="360" fill="url(#moon)"/><circle cx="760" cy="520" r="150" fill="#fbfbff"/><circle cx="715" cy="480" r="20" fill="#dfe3ff" opacity=".7"/><circle cx="800" cy="560" r="28" fill="#dfe3ff" opacity=".6"/>` +
    mountain(1320, 980, -40, W + 40, "#3b3a86", 0.55) + mountain(1420, 1180, -40, W + 40, "#2a2766", 0.85) +
    branch(-20, 140, [[260, 60, 420, 230], [560, 420, 700, 360]], "#2a1740") + branch(-20, 330, [[200, 260, 300, 420]], "#2a1740") +
    blossoms(180, 190, 44, 230, ["#ffc1dc", "#ff9fc9", "#ffe0ee"]) + blossoms(520, 340, 34, 190, ["#ffc1dc", "#ff9fc9", "#ffe0ee"]) + blossoms(80, 430, 22, 120, ["#ffc1dc", "#ffe0ee"]) +
    branch(W + 20, 90, [[820, 130, 700, 260]], "#2a1740") + blossoms(900, 150, 28, 170, ["#ffc1dc", "#ff9fc9", "#ffe0ee"]) +
    `<path d="M 0,1500 Q 280,1440 540,1480 T ${W},1450 L ${W},${H} L 0,${H} Z" fill="#1c1448"/><path d="M 0,1560 Q 300,1520 600,1550 T ${W},1530 L ${W},${H} L 0,${H} Z" fill="#150f38"/>` +
    girl(500, 1560, 1.0, { dark: "#170f36", mid: "#34286a", rim: "#c9d2ff", accent: "#ff8fc7" }) + petals(44, "#ffd1e6", 0, 1700)) });

// ---------- MASCULINO 1 · Noche en la ciudad
seedSet(37);
scenes.push({ id: "mas-ciudad", cat: "masculino", nombre: "Noche en la ciudad", acento: "#74c7ff", fy: 56,
  svg: wrap("c", lin("sky", [[0, "#050a24"], [0.5, "#122a62"], [0.8, "#2c4f9a"], [1, "#6f8fd0"]]) + rad("moon", [[0, "#ffffff", 0.95], [0.6, "#cfe1ff", 0.35], [1, "#9fc2ff", 0]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` + stars(110, 0, 900, "#e8f2ff", 2.2) +
    `<circle cx="300" cy="420" r="300" fill="url(#moon)"/><circle cx="300" cy="420" r="96" fill="#f5f9ff"/>` + cloud(700, 640, 1.6, "#5b7fc2", 0.35) + cloud(220, 900, 1.3, "#6f93d6", 0.3) +
    bokeh(18, ["#74c7ff", "#ff6fb5", "#ffd36b"], 900, 1500) +
    skyline(1400, 160, 620, "#0c1740", ["#ffe08a", "#8fd3ff", "#ff9fd0"], 0.11) + skyline(1480, 100, 380, "#070f2e", ["#ffd36b", "#8fd3ff"], 0.14) +
    `<rect x="120" y="1090" width="56" height="150" rx="6" fill="#ff4fa3" opacity=".75"/><rect x="900" y="1000" width="48" height="190" rx="6" fill="#4fd1ff" opacity=".7"/>` +
    `<rect x="0" y="1560" width="${W}" height="${H - 1560}" fill="#070d26"/><rect x="0" y="1552" width="${W}" height="12" fill="#14224f"/>` +
    `<g stroke="#101c45" stroke-width="7"><line x1="0" y1="1440" x2="${W}" y2="1440"/>${Array.from({ length: 12 }, (_, i) => `<line x1="${i * 96 + 30}" y1="1440" x2="${i * 96 + 30}" y2="1560"/>`).join("")}</g>` +
    boy(560, 1560, 1.0, { dark: "#0a1233", mid: "#22397a", rim: "#9fd6ff", accent: "#ff5a7a" })) });

// ---------- MASCULINO 2 · Meteoros y viento
seedSet(41);
scenes.push({ id: "mas-meteoros", cat: "masculino", nombre: "Lluvia de meteoros", acento: "#86e0ff", fy: 54,
  svg: wrap("d", lin("sky", [[0, "#03061c"], [0.45, "#10215a"], [0.8, "#2a3d86"], [1, "#4f66b8"]]) + rad("glow", [[0, "#9fe6ff", 0.55], [1, "#9fe6ff", 0]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` + stars(120, 0, 1200, "#ffffff", 2.6) + meteors(9, "#d9f4ff") +
    `<circle cx="540" cy="1180" r="520" fill="url(#glow)"/>` +
    mountain(1380, 1020, -40, W + 40, "#1b2b6e", 0.8) + mountain(1460, 1200, -40, W + 40, "#101c52", 0.95) +
    `<path d="M 0,1530 Q 260,1470 520,1510 T ${W},1480 L ${W},${H} L 0,${H} Z" fill="#0a1238"/><path d="M 0,1600 Q 300,1560 620,1590 T ${W},1570 L ${W},${H} L 0,${H} Z" fill="#070d2a"/>` +
    boy(520, 1590, 1.02, { dark: "#070d2a", mid: "#1f3a86", rim: "#bff1ff", accent: "#35d0c0" }) + petals(24, "#bfe9ff", 600, 1600)) });

// ---------- VARIADOS 1 · Lago de estrellas
seedSet(53);
scenes.push({ id: "var-lago", cat: "variados", nombre: "Lago de estrellas", acento: "#a5bcff", fy: 50,
  svg: wrap("e", lin("sky", [[0, "#050a2a"], [0.55, "#1c2a7a"], [1, "#6a5ac0"]]) + lin("lake", [[0, "#3a3a9a"], [1, "#0a0e32"]]) + rad("moon", [[0, "#fff", 1], [0.5, "#dfe4ff", 0.5], [1, "#aab4ff", 0]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` + stars(150, 0, 960, "#fff", 2.7) + `<circle cx="540" cy="520" r="330" fill="url(#moon)"/><circle cx="540" cy="520" r="120" fill="#fbfcff"/>` +
    cloud(180, 700, 1.5, "#7d88d8", 0.35) + cloud(900, 330, 1.2, "#8f9ae6", 0.3) +
    mountain(1000, 700, -40, W + 40, "#1f2a78", 0.9) + mountain(1060, 860, -40, W + 40, "#121a58", 1) +
    `<rect x="0" y="1000" width="${W}" height="${H - 1000}" fill="url(#lake)"/>` +
    `<ellipse cx="540" cy="1260" rx="150" ry="360" fill="#e9edff" opacity=".18"/>` + Array.from({ length: 16 }, (_, i) => `<line x1="${540 - 120 + i * 16}" y1="${1040 + i * 40}" x2="${540 + 120 - i * 16}" y2="${1040 + i * 40}" stroke="#e9edff" stroke-width="4" opacity="${(0.5 - i * 0.025).toFixed(2)}"/>`).join("") +
    stars(40, 1010, 1900, "#fff", 2) + petals(22, "#cdd6ff", 1000, 1900)) });

// ---------- VARIADOS 2 · Ciudad neón bajo la lluvia
seedSet(67);
scenes.push({ id: "var-neon", cat: "variados", nombre: "Neón bajo la lluvia", acento: "#ff6fd8", fy: 56,
  svg: wrap("g", lin("sky", [[0, "#12062c"], [0.5, "#34105e"], [1, "#7a2a8a"]]) + lin("road", [[0, "#2a0f4a"], [1, "#0a0418"]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` +
    skyline(1250, 260, 900, "#1a0a3c", ["#ff6fd8", "#6fe3ff", "#ffd36b"], 0.09) + skyline(1350, 160, 560, "#0f0626", ["#6fe3ff", "#ff6fd8"], 0.07) +
    `<rect x="80" y="760" width="90" height="300" rx="8" fill="#ff3fb4" opacity=".75"/><rect x="860" y="640" width="80" height="360" rx="8" fill="#3fe0ff" opacity=".7"/><rect x="450" y="900" width="140" height="70" rx="8" fill="#ffd33f" opacity=".7"/>` +
    bokeh(16, ["#ff6fd8", "#6fe3ff", "#ffd36b"], 700, 1500) +
    `<rect x="0" y="1400" width="${W}" height="${H - 1400}" fill="url(#road)"/>` +
    Array.from({ length: 9 }, (_, i) => `<rect x="${60 + i * 120}" y="1400" width="46" height="${500}" fill="${["#ff6fd8", "#6fe3ff", "#ffd36b"][i % 3]}" opacity=".16"/>`).join("") +
    `<ellipse cx="540" cy="1700" rx="460" ry="120" fill="#ff6fd8" opacity=".14"/>` + rain(100, "#d6c7ff", 90)) });

// ---------- VARIADOS 3 · Torii al amanecer
seedSet(79);
scenes.push({ id: "var-torii", cat: "variados", nombre: "Torii al amanecer", acento: "#ffb978", fy: 55,
  svg: wrap("h", lin("sky", [[0, "#3a4a9a"], [0.4, "#c97ab0"], [0.7, "#ffb37a"], [1, "#ffe0a8"]]) + rad("sun", [[0, "#fff8dc", 1], [0.4, "#ffe6a8", 0.8], [1, "#ffb37a", 0]]) + lin("mist", [[0, "#ffe9c8", 0], [1, "#ffe9c8", 0.55]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` + stars(30, 0, 380, "#fff", 1.8) +
    `<circle cx="540" cy="1000" r="400" fill="url(#sun)"/><circle cx="540" cy="1000" r="150" fill="#fff7d8"/>` + cloud(240, 640, 1.6, "#ffd0e0", 0.5) + cloud(860, 760, 1.4, "#ffd9b8", 0.5) +
    mountain(1180, 760, -40, W + 40, "#7a5aa0", 0.6) + mountain(1260, 980, -40, W + 40, "#5a3f86", 0.8) + mountain(1340, 1120, -40, W + 40, "#3d2a68", 1) +
    `<rect x="0" y="1180" width="${W}" height="220" fill="url(#mist)"/>` +
    `<g fill="#1f1236"><rect x="320" y="1010" width="44" height="470"/><rect x="716" y="1010" width="44" height="470"/><path d="M 250,1010 Q 540,970 830,1010 L 848,1050 Q 540,1010 232,1050 Z"/><rect x="290" y="1090" width="500" height="34"/></g>` +
    `<rect x="0" y="1480" width="${W}" height="${H - 1480}" fill="#150b2a"/>` + Array.from({ length: 12 }, (_, i) => `<rect x="${i * 90 + 20}" y="1520" width="60" height="${H}" fill="#1f1236"/>`).join("").slice(0, 0) +
    `<path d="M 340,1480 L 740,1480 L 880,${H} L 200,${H} Z" fill="#251540"/>` + Array.from({ length: 7 }, (_, i) => `<rect x="${300 + i * 6}" y="${1500 + i * 60}" width="${480 - i * 12}" height="6" fill="#33205a"/>`).join("") + petals(40, "#ffd0e0", 700, 1500)) });

const out = scenes.map((s) => ({ id: s.id, cat: s.cat, nombre: s.nombre, acento: s.acento, fy: s.fy, svg: s.svg }));
const dir = process.argv[2] || path.join(__dirname, "out"); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "scenes.json"), JSON.stringify(out));
out.forEach((s) => fs.writeFileSync(path.join(dir, s.id + ".svg"), s.svg));
console.log(out.map((s) => s.id + ": " + (s.svg.length / 1024).toFixed(1) + " KB").join("\n"));
