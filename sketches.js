'use strict';

/* ============================================================
   Kleine Strichzeichnungen für jede Übung (SVG, 64 × 48).
   Figur = Textfarbe, Geräte = Akzentfarbe.
   ============================================================ */

const Sketch = (() => {
  // Figur
  const H = (x, y) => `<circle class="sk-head" cx="${x}" cy="${y}" r="3.3"/>`;
  const L = (...p) => {
    let pts = '';
    for (let i = 0; i < p.length; i += 2) pts += `${p[i]},${p[i + 1]} `;
    return `<polyline class="sk-body" points="${pts.trim()}"/>`;
  };
  // Geräte
  const E = (...p) => L(...p).replace('sk-body', 'sk-eq');
  const plate = (x, y, r = 5) => `<circle class="sk-plate" cx="${x}" cy="${y}" r="${r}"/><circle class="sk-dot" cx="${x}" cy="${y}" r="1"/>`;
  const bar = (x1, x2, y) =>
    E(x1, y, x2, y) +
    `<rect class="sk-plate" x="${x1}" y="${y - 5}" width="3.5" height="10" rx="1"/>` +
    `<rect class="sk-plate" x="${x2 - 3.5}" y="${y - 5}" width="3.5" height="10" rx="1"/>`;
  const db = (x, y) =>
    E(x - 3, y, x + 3, y) +
    `<rect class="sk-plate" x="${x - 4.5}" y="${y - 2.5}" width="2.5" height="5" rx="0.8"/>` +
    `<rect class="sk-plate" x="${x + 2}" y="${y - 2.5}" width="2.5" height="5" rx="0.8"/>`;
  const dbv = (x, y) =>
    E(x, y - 3, x, y + 3) +
    `<rect class="sk-plate" x="${x - 2.5}" y="${y - 4.5}" width="5" height="2.5" rx="0.8"/>` +
    `<rect class="sk-plate" x="${x - 2.5}" y="${y + 2}" width="5" height="2.5" rx="0.8"/>`;
  const bench = (x1, x2, y) => E(x1, y, x2, y) + E(x1 + 4, y, x1 + 4, 45) + E(x2 - 4, y, x2 - 4, 45);
  const ground = (x1 = 6, x2 = 58) => `<line class="sk-ground" x1="${x1}" y1="45" x2="${x2}" y2="45"/>`;
  const motion = (d) => `<path class="sk-motion" d="${d}"/>`;

  const S = {
    kniebeuge: () =>
      ground() + bar(8, 56, 12) +
      L(26, 14, 38, 14) + L(26, 14, 21, 18, 20, 12) + L(38, 14, 43, 18, 44, 12) +
      L(32, 13, 32, 26) + L(28, 26, 36, 26) +
      L(28, 26, 20, 34, 23, 44) + L(36, 26, 44, 34, 41, 44) + H(32, 8.5),

    beinpresse: () =>
      ground() + E(10, 22, 18, 40, 34, 40) + E(24, 40, 24, 45) +
      E(44, 20, 49, 38) + E(48, 28, 58, 10) + plate(52, 20, 4) +
      L(16, 24, 23, 37) + L(23, 37, 33, 25, 45, 29) + L(17, 27, 24, 33, 28, 36) + H(14, 20),

    ausfallschritte: () =>
      ground() +
      L(32, 11, 32, 27) + L(32, 27, 42, 32, 42, 44) + L(32, 27, 24, 42, 16, 44) +
      L(32, 13, 35, 20, 35, 26) + dbv(35, 29) + H(32, 7.5),

    beinstrecker: () =>
      ground() + E(12, 34, 30, 34) + E(12, 34, 10, 16) + E(26, 34, 26, 45) +
      L(15, 15, 17, 32) + L(17, 32, 31, 32) + L(31, 32, 46, 27) +
      `<circle class="sk-plate" cx="46" cy="30" r="2.6"/>` +
      L(16, 18, 22, 27, 25, 32) + H(14, 11),

    wadenheben: () =>
      ground() + `<rect class="sk-plate" x="25" y="38" width="14" height="7" rx="1"/>` +
      L(32, 9, 32, 24) + L(32, 24, 31, 33, 31, 38) + L(30, 38, 35, 36) +
      L(32, 11, 35, 18, 35, 24) + dbv(35, 27) +
      motion('M42 34 L42 26 M39.5 28.5 L42 26 L44.5 28.5') + H(32, 5.5),

    bankdruecken: () =>
      ground() + bench(12, 44, 32) +
      L(13, 29.5, 34, 29.5) + L(34, 29.5, 44, 23, 48, 44) +
      L(19, 29.5, 18, 21, 19, 14) + plate(19, 11, 5) + H(9.5, 28),

    schraegbankdruecken: () =>
      ground() + E(30, 36, 42, 36) + E(30, 36, 14, 20) + E(24, 36, 24, 45) + E(38, 36, 38, 45) +
      L(17, 21, 30, 33) + L(30, 33, 42, 32, 44, 44) +
      L(21, 25, 21, 16, 25, 9) + plate(25, 7, 4.5) + H(14, 16.5),

    butterfly: () =>
      ground() + E(24, 31, 40, 31) + E(32, 31, 32, 45) +
      L(32, 13, 32, 30) + L(25, 15, 39, 15) +
      L(25, 15, 16, 15, 16, 7) + L(39, 15, 48, 15, 48, 7) +
      `<rect class="sk-plate" x="14" y="3" width="4" height="5" rx="1"/>` +
      `<rect class="sk-plate" x="46" y="3" width="4" height="5" rx="1"/>` +
      L(29, 30, 26, 38, 26, 44) + L(35, 30, 38, 38, 38, 44) + H(32, 9.5) +
      motion('M20 4 Q24 1 28 3') + motion('M44 4 Q40 1 36 3'),

    dips: () =>
      ground() + E(14, 20, 14, 45) + E(50, 20, 50, 45) + E(9, 20, 21, 20) + E(43, 20, 55, 20) +
      L(32, 13, 32, 29) + L(26, 15, 38, 15) +
      L(26, 15, 19, 14, 18, 20) + L(38, 15, 45, 14, 46, 20) +
      L(30, 29, 29, 37, 32, 42) + L(34, 29, 35, 37, 37, 42) + H(32, 9.5),

    schulterdruecken: () =>
      ground() + bar(8, 56, 5) +
      L(32, 17, 32, 31) + L(26, 19, 38, 19) +
      L(26, 19, 20, 13, 21, 5) + L(38, 19, 44, 13, 43, 5) +
      L(29, 31, 27, 44) + L(35, 31, 37, 44) + H(32, 13.5),

    kreuzheben: () =>
      ground() +
      L(37, 21, 24, 28) + L(24, 28, 33, 34, 30, 44) + L(30, 44, 35, 44) +
      L(37, 21, 36, 33) + plate(36, 38, 6) + H(40.5, 18),

    rudern: () =>
      ground() +
      L(39, 22, 23, 26) + L(23, 26, 31, 34, 28, 44) + L(28, 44, 33, 44) +
      L(37, 23, 30, 19, 32, 29) + plate(32, 33, 5) + H(42.5, 19.5) +
      motion('M44 34 L44 27 M41.5 29.5 L44 27 L46.5 29.5'),

    latzug: () =>
      ground() + E(32, 1, 32, 8) + E(13, 19, 15, 17, 49, 17, 51, 19) + E(24, 34, 40, 34) + E(32, 34, 32, 45) +
      L(32, 16, 32, 33) + L(26, 20, 38, 20) +
      L(26, 20, 19, 26, 17, 18) + L(38, 20, 45, 26, 47, 18) +
      L(29, 33, 23, 37, 24, 44) + L(35, 33, 41, 37, 40, 44) + H(32, 12),

    klimmzuege: () =>
      E(8, 4, 56, 4) +
      L(32, 15, 32, 30) + L(27, 17, 37, 17) +
      L(27, 17, 21, 12, 20, 4) + L(37, 17, 43, 12, 44, 4) +
      L(30, 30, 29, 39, 31, 45) + L(34, 30, 35, 39, 33, 45) + H(32, 11.5),

    crunches: () =>
      ground() +
      L(31, 41, 20, 32) + L(31, 41, 39, 32, 46, 42) + L(46, 42, 50, 42) +
      L(20, 32, 15, 35, 14, 30) + H(17, 27.5) +
      motion('M24 22 Q30 22 33 28'),

    beinheben: () =>
      E(22, 4, 42, 4) +
      L(32, 4, 32, 15) + L(32, 15, 32, 30) + L(32, 30, 50, 30) + L(50, 30, 50, 27) + H(28, 12) +
      motion('M44 44 Q50 40 51 34 M48.5 36 L51 34 L53 36.5'),

    russiantwist: () =>
      ground() +
      L(30, 41, 22, 28) + L(30, 41, 40, 32, 48, 36) +
      L(22, 29, 28, 35, 33, 31) + plate(35, 30, 3.5) + H(20, 24) +
      motion('M30 22 Q36 20 41 24 M38.5 21.5 L41 24 L38 25'),

    bizepscurls: () =>
      ground() +
      L(32, 10, 32, 26) + L(32, 26, 30, 44) + L(32, 26, 35, 44) +
      L(33, 12, 34, 22, 41, 15) + db(42, 14) + H(32, 6.5) +
      motion('M38 27 A10 10 0 0 0 46 20'),

    hammercurls: () =>
      ground() +
      L(32, 10, 32, 26) + L(27, 12, 37, 12) +
      L(27, 12, 26, 21, 23, 14) + dbv(23, 13) +
      L(37, 12, 38, 21, 38, 28) + dbv(38, 30) +
      L(30, 26, 28, 44) + L(34, 26, 36, 44) + H(32, 6.5),

    trizepsdruecken: () =>
      ground() + `<circle class="sk-plate" cx="47" cy="3.5" r="2.2"/>` + E(46, 5, 40, 27) +
      L(30, 10, 31, 26) + L(31, 26, 29, 44) + L(31, 26, 34, 44) +
      L(31, 12, 32, 21, 40, 27) + `<rect class="sk-plate" x="38.5" y="26" width="4" height="3" rx="1"/>` +
      H(30, 6.5) + motion('M44 20 Q47 26 44 31'),

    frenchpress: () =>
      ground() + bench(12, 44, 33) +
      L(13, 30.5, 34, 30.5) + L(34, 30.5, 44, 24, 48, 44) +
      L(18, 30.5, 20, 17, 12, 19) + db(11, 19) + H(9.5, 29) +
      motion('M14 13 Q20 8 25 13'),

    generic: () =>
      `<g transform="translate(32 24) rotate(-30)">` +
      E(-14, 0, 14, 0) +
      `<rect class="sk-plate" x="-17" y="-8" width="5" height="16" rx="1.5"/>` +
      `<rect class="sk-plate" x="12" y="-8" width="5" height="16" rx="1.5"/>` +
      `<rect class="sk-plate" x="-21" y="-5" width="4" height="10" rx="1.2"/>` +
      `<rect class="sk-plate" x="17" y="-5" width="4" height="10" rx="1.2"/></g>`,
  };

  function svg(key) {
    const fn = S[key] || S.generic;
    return `<svg class="sketch" viewBox="0 0 64 48" aria-hidden="true">${fn()}</svg>`;
  }

  return { svg, keys: Object.keys(S) };
})();
