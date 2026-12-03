// Personajes ORIGINALES (siluetas de espaldas, estilo anime). Origen en los pies; la altura total ≈ 800 unidades.
const f = (n) => Math.round(n * 10) / 10;

/** Chica de pelo largo y falda al viento, mirando al horizonte (derecha). */
function girl(x, y, s, c) { // c: {dark, mid, rim, accent}
  const rim = (d, w = 3) => `<path d="${d}" fill="none" stroke="${c.rim}" stroke-width="${w}" stroke-linecap="round" opacity=".75"/>`;
  const hair = `M 10,-778 C -58,-782 -108,-740 -112,-676 C -120,-612 -152,-566 -208,-526 C -272,-482 -334,-476 -398,-432 C -334,-436 -302,-416 -264,-386 C -322,-372 -356,-344 -408,-296 C -342,-312 -304,-306 -264,-284 C -300,-254 -334,-218 -378,-170 C -304,-206 -252,-220 -200,-236 C -150,-256 -108,-304 -90,-362 L -36,-380 L 30,-560 Z`;
  const strands = `<path d="M -120,-640 C -200,-570 -300,-540 -380,-470" fill="none" stroke="${c.mid}" stroke-width="10" stroke-linecap="round" opacity=".8"/>
    <path d="M -110,-600 C -190,-520 -290,-440 -360,-330" fill="none" stroke="${c.mid}" stroke-width="9" stroke-linecap="round" opacity=".7"/>
    <path d="M -96,-560 C -160,-470 -230,-380 -290,-262" fill="none" stroke="${c.mid}" stroke-width="8" stroke-linecap="round" opacity=".6"/>`;
  const skirt = `M -68,-484 L 74,-484 C 104,-410 120,-350 150,-296 Q 100,-282 60,-300 Q 10,-278 -30,-298 Q -80,-276 -126,-296 C -100,-350 -84,-420 -68,-484 Z`;
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="${hair}" fill="${c.dark}"/>${strands}
    <ellipse cx="22" cy="-690" rx="58" ry="66" fill="${c.dark}"/>
    <path d="M -34,-716 C -10,-776 62,-782 84,-716 C 56,-742 4,-746 -34,-716 Z" fill="${c.mid}" opacity=".9"/>
    <rect x="12" y="-632" width="24" height="40" rx="10" fill="${c.dark}"/>
    <path d="M -58,-612 Q 8,-646 70,-612 L 82,-470 L -70,-470 Z" fill="${c.dark}"/>
    <path d="M -50,-612 L 12,-534 L 62,-612 Z" fill="${c.mid}"/>
    <path d="M 12,-534 L 6,-480" stroke="${c.accent}" stroke-width="12" stroke-linecap="round"/>
    <path d="M -64,-606 L -84,-470" stroke="${c.dark}" stroke-width="28" stroke-linecap="round"/>
    <path d="M 68,-606 Q 118,-540 94,-466" fill="none" stroke="${c.dark}" stroke-width="28" stroke-linecap="round"/>
    <path d="${skirt}" fill="${c.dark}"/>
    <path d="M -40,-480 C -50,-420 -60,-360 -80,-300 M 6,-480 C 10,-420 14,-360 12,-300 M 52,-480 C 70,-420 90,-360 112,-300" stroke="${c.mid}" stroke-width="5" fill="none" opacity=".8"/>
    <path d="M -32,-300 L -36,-46" stroke="${c.dark}" stroke-width="30" stroke-linecap="round"/>
    <path d="M 40,-300 L 44,-46" stroke="${c.dark}" stroke-width="30" stroke-linecap="round"/>
    <path d="M -34,-110 L -36,-70 M 42,-110 L 44,-70" stroke="${c.mid}" stroke-width="30" stroke-linecap="butt" opacity=".9"/>
    <ellipse cx="-38" cy="-22" rx="36" ry="17" fill="${c.dark}"/><ellipse cx="48" cy="-22" rx="36" ry="17" fill="${c.dark}"/>
    ${rim("M 84,-716 C 72,-764 40,-780 10,-778", 3)}${rim("M 80,-612 L 92,-470 L 150,-296", 3)}${rim("M 108,-380 L 118,-310", 2)}
  </g>`;
}

/** Chico con sudadera y bufanda al viento, manos en los bolsillos, mirando al horizonte. */
function boy(x, y, s, c) { // c: {dark, mid, rim, accent}
  const rim = (d, w = 3) => `<path d="${d}" fill="none" stroke="${c.rim}" stroke-width="${w}" stroke-linecap="round" opacity=".75"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M -86,-656 C -230,-690 -380,-640 -520,-690 C -430,-640 -330,-612 -220,-606 C -330,-596 -430,-580 -540,-596 C -420,-562 -300,-566 -190,-572 C -150,-580 -110,-600 -86,-640 Z" fill="${c.accent}" opacity=".95"/>
    <ellipse cx="14" cy="-716" rx="54" ry="60" fill="${c.dark}"/>
    <path d="M -64,-736 L -78,-806 L -44,-772 L -34,-838 L -6,-788 L 14,-852 L 34,-792 L 66,-832 L 62,-768 L 90,-776 L 70,-714 C 74,-690 52,-664 14,-664 C -40,-664 -70,-694 -64,-736 Z" fill="${c.dark}"/>
    <path d="M -30,-780 L -6,-788 M 34,-792 L 20,-770" stroke="${c.mid}" stroke-width="6" stroke-linecap="round"/>
    <path d="M -92,-646 Q 4,-690 100,-646 L 116,-432 L -104,-432 Z" fill="${c.dark}"/>
    <ellipse cx="6" cy="-650" rx="64" ry="26" fill="${c.mid}"/>
    <path d="M -92,-640 Q -128,-540 -106,-520 Q -80,-470 -52,-474" fill="none" stroke="${c.dark}" stroke-width="40" stroke-linecap="round"/>
    <path d="M 98,-640 Q 134,-544 112,-522 Q 90,-476 62,-482" fill="none" stroke="${c.dark}" stroke-width="40" stroke-linecap="round"/>
    <path d="M -104,-432 L 116,-432 L 132,-372 L -118,-372 Z" fill="${c.mid}"/>
    <path d="M -98,-372 L 104,-372 L 88,-34 L 20,-34 L 8,-300 L -10,-300 L -28,-34 L -92,-34 Z" fill="${c.dark}"/>
    <ellipse cx="-58" cy="-22" rx="44" ry="19" fill="${c.dark}"/><ellipse cx="56" cy="-22" rx="44" ry="19" fill="${c.dark}"/>
    <path d="M -64,-60 L 54,-60" stroke="${c.mid}" stroke-width="8" opacity=".8"/>
    ${rim("M 90,-776 C 84,-820 50,-850 14,-852", 3)}${rim("M 102,-640 L 116,-432 L 90,-34", 3)}${rim("M 112,-520 Q 96,-476 64,-482", 2)}
  </g>`;
}
module.exports = { girl, boy };
