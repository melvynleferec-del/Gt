// Dessine les pots et les plantes en SVG. Chaque plante est calculée à partir de son âge
// (en jours de pousse) : elle grandit donc un tout petit peu à chaque minute.
import { SPECIES } from './species.js';
import { stageOf, sun } from './sim.js';

const BASE = 171;                                   // hauteur de la terre dans le dessin
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x) => 1 - (1 - x) ** 2;
const round = (s) => s.replace(/-?\d+\.\d+/g, (m) => String(Math.round(+m * 10) / 10));

// Hasard stable : la même plante garde toujours la même forme.
const hashRnd = (seed) => (i) => {
  let t = (seed + Math.imul(i + 1, 0x9e3779b9)) | 0;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * clamp(t)).toString(16).padStart(2, '0')).join('');
}

// ---------- Formes de base ----------

// Une feuille qui pointe vers le haut, sa base en (0, 0).
function leafD(l, w, shape) {
  const h = w / 2;
  switch (shape) {
    case 'round':
      return `M0 0C${h * 1.5} ${-l * 0.1} ${h * 1.3} ${-l} 0 ${-l}C${-h * 1.3} ${-l} ${-h * 1.5} ${-l * 0.1} 0 0Z`;
    case 'heart':
      return `M0 ${-l * 0.1}C${h * 0.7} ${l * 0.1} ${h * 1.5} ${-l * 0.15} ${h * 1.1} ${-l * 0.55}C${h * 0.8} ${-l * 0.8} ${h * 0.2} ${-l * 0.9} 0 ${-l}C${-h * 0.2} ${-l * 0.9} ${-h * 0.8} ${-l * 0.8} ${-h * 1.1} ${-l * 0.55}C${-h * 1.5} ${-l * 0.15} ${-h * 0.7} ${l * 0.1} 0 ${-l * 0.1}Z`;
    case 'obovate':
      return `M0 0C${h * 0.4} ${-l * 0.3} ${h * 1.4} ${-l * 0.5} ${h * 0.95} ${-l * 0.88}C${h * 0.6} ${-l * 1.03} ${-h * 0.6} ${-l * 1.03} ${-h * 0.95} ${-l * 0.88}C${-h * 1.4} ${-l * 0.5} ${-h * 0.4} ${-l * 0.3} 0 0Z`;
    case 'narrow':
      return `M0 0C${h} ${-l * 0.3} ${h * 0.8} ${-l * 0.8} 0 ${-l}C${-h * 0.8} ${-l * 0.8} ${-h} ${-l * 0.3} 0 0Z`;
    default:
      return `M0 0C${h * 1.4} ${-l * 0.2} ${h * 1.2} ${-l * 0.8} 0 ${-l}C${-h * 1.2} ${-l * 0.8} ${-h * 1.4} ${-l * 0.2} 0 0Z`;
  }
}

function leaf(x, y, ang, l, w, fill, shape = 'oval', vein = true) {
  if (l < 0.6) return '';
  const v = vein && l > 8 ? `<path d="M0 0L0 ${-l * 0.82}" stroke="#fff" stroke-opacity=".3" stroke-width="${Math.max(0.6, l / 30)}" stroke-linecap="round"/>` : '';
  return `<g transform="translate(${x} ${y}) rotate(${ang})"><path d="${leafD(l, w, shape)}" fill="${fill}" stroke="#1d3a12" stroke-opacity=".18" stroke-width=".7"/>${v}</g>`;
}

// Une feuille qui fane retombe sur le côté.
const droop = (ang, wilt) => ang + Math.sign(ang || 1) * wilt * 55;

// Tige courbe (courbe de Bézier) avec ses points et son angle (0 = vers le haut).
function stem(x0, y0, h, bend, wilt) {
  const side = bend >= 0 ? 1 : -1;
  const p0 = [x0, y0];
  const p1 = [x0 + bend * 0.2 + side * wilt * h * 0.1, y0 - h * 0.6];
  const p2 = [x0 + bend + side * wilt * h * 0.4, y0 - h + wilt * h * 0.3];
  const at = (t) => [0, 1].map((k) => (1 - t) ** 2 * p0[k] + 2 * (1 - t) * t * p1[k] + t * t * p2[k]);
  const angle = (t) => {
    const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
    const dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
    return (Math.atan2(dx, -dy) * 180) / Math.PI;
  };
  const path = (width, color) => `<path d="M${p0}Q${p1} ${p2}" stroke="${color}" stroke-width="${width}" fill="none" stroke-linecap="round"/>`;
  return { at, angle, path, top: p2 };
}

// Une jeune pousse avec ses deux cotylédons.
function sprout(x, y, s1, c, shape, size = 7) {
  const h = 3 + 16 * s1;
  const st = stem(x, y, h, (1 - s1) * 3 + c.wilt * 4, c.wilt);
  const [tx, ty] = st.top;
  const a = st.angle(1);
  const open = 12 + 50 * clamp(s1 * 2);
  const l = 2.5 + size * s1;
  return st.path(1.6, c.col('#a9cf7a')) +
    leaf(tx, ty, droop(a - open, c.wilt), l, l * (shape === 'narrow' ? 0.45 : 0.85), c.col(c.sp.color), shape, false) +
    leaf(tx, ty, droop(a + open, c.wilt), l, l * (shape === 'narrow' ? 0.45 : 0.85), c.col(c.sp.color), shape, false);
}

// ---------- Les espèces ----------
// Chaque fonction reçoit le contexte c et renvoie { svg, h, w } (taille de la plante).

const DRAW = {
  cresson(c) {
    const out = [];
    const items = Array.from({ length: 18 }, (_, i) => ({ i, x: 52 + c.R(i) * 96, y: 166 + c.R(i + 50) * 5 })).sort((a, b) => a.y - b.y);
    const k = ease(clamp(c.gr));
    let hmax = 0;
    for (const { i, x, y } of items) {
      const h = (3 + 48 * k) * (0.75 + 0.45 * c.R(i + 100));
      hmax = Math.max(hmax, h);
      const bend = (c.R(i + 150) - 0.5) * h * 0.5;
      const st = stem(x, y, h, bend, c.wilt);
      const [tx, ty] = st.top;
      const a = st.angle(1);
      const l = 2 + 8 * ease(clamp(c.gr * 1.6));
      const open = 20 + 45 * clamp(c.gr * 3);
      const fill = c.col(mix(c.sp.color, '#b5dd7a', c.R(i + 200) * 0.6));
      out.push(st.path(1.1, c.col('#d4e8b0')), leaf(tx, ty, droop(a - open, c.wilt), l, l * 1.1, fill, 'round', false), leaf(tx, ty, droop(a + open, c.wilt), l, l * 1.1, fill, 'round', false));
      if (c.st >= 5 && c.R(i + 250) > 0.5) out.push(leaf(tx, ty, a, l * 0.8, l * 0.4, fill, 'narrow', false));
    }
    return { svg: out.join(''), h: hmax, w: 100 };
  },

  radis(c) {
    const out = [];
    const [, , young, , hv] = c.sp.stages;
    let L = 0;
    [72, 100, 128].forEach((bx, j) => {
      const x = bx + (c.R(j) - 0.5) * 6;
      const sz = 0.85 + 0.3 * c.R(j + 10);
      if (c.st === 1) return out.push(sprout(x, BASE, c.s1, c, 'round', 6));
      const r = c.st >= 3 ? (2 + 11 * clamp((c.prog - young) / (hv - young), 0, 1.15)) * sz : 0;
      const n = Math.min(8, Math.floor(2 + c.gr * 6));
      L = (8 + 40 * ease(clamp(c.gr))) * sz;
      const top = BASE - r * 1.3;
      for (let k = 0; k < n; k++) {
        const side = k % 2 ? 1 : -1;
        const ang = side * (12 + 58 * (1 - k / n)) + (c.R(j * 20 + k + 30) - 0.5) * 14;
        const len = L * (0.6 + 0.4 * (1 - k / n));
        out.push(leaf(x, top, droop(ang, c.wilt), len, len * 0.5, c.col(mix(c.sp.color, '#8cc95e', k / n * 0.5)), 'obovate'));
      }
      if (r > 0) {
        const rc = c.col('#d8345f');
        out.push(`<ellipse cx="${x}" cy="${BASE - r * 0.45}" rx="${r * 0.95}" ry="${r}" fill="${rc}"/><ellipse cx="${x - r * 0.35}" cy="${BASE - r * 0.75}" rx="${r * 0.25}" ry="${r * 0.4}" fill="#fff" opacity=".3"/>`);
      }
    });
    return { svg: out.join(''), h: L * 0.9 + 10, w: 110 };
  },

  laitue(c) {
    if (c.st === 1) return { svg: sprout(100, BASE, c.s1, c, 'round', 7), h: 18, w: 20 };
    const out = [];
    const [, , young, , hv] = c.sp.stages;
    const n = Math.min(12, Math.floor(2 + c.gr * 10));
    const L = 8 + 40 * ease(clamp(c.gr));
    for (let k = 0; k < n; k++) {
      const side = k % 2 ? 1 : -1;
      const ang = droop(side * (14 + 72 * (1 - k / n)) + (c.R(k) - 0.5) * 12, c.wilt);
      const len = L * (0.6 + 0.4 * (1 - k / n));
      const fill = c.col(mix(c.sp.color, '#d4f0a0', (k / n) * 0.8));
      out.push(leaf(100 + side * 3, BASE, ang, len, len * 0.8, fill, 'round'));
      if (len > 12) {
        // bord froissé
        const r = (ang * Math.PI) / 180, d = len * 0.82;
        out.push(`<path d="M${100 + side * 3 + Math.sin(r) * d - Math.cos(r) * len * 0.3} ${BASE - Math.cos(r) * d - Math.sin(r) * len * 0.3}q${Math.cos(r) * len * 0.15} ${Math.sin(r) * len * 0.15 - 2} ${Math.cos(r) * len * 0.3} ${Math.sin(r) * len * 0.3}t${Math.cos(r) * len * 0.3} ${Math.sin(r) * len * 0.3}" stroke="#fff" stroke-opacity=".35" stroke-width="1" fill="none"/>`);
      }
    }
    const head = clamp((c.prog - young) / (hv - young));
    if (head > 0) {
      const hr = L * 0.4 * head;
      out.push(`<ellipse cx="100" cy="${BASE - hr * 0.9}" rx="${hr * 1.1}" ry="${hr}" fill="${c.col('#d9f2a2')}" stroke="#1d3a12" stroke-opacity=".15"/>`,
        leaf(100, BASE - hr * 0.2, -28, hr * 1.7, hr * 1.3, c.col('#c3e786'), 'round'), leaf(100, BASE - hr * 0.2, 28, hr * 1.7, hr * 1.3, c.col('#b8e07a'), 'round'));
    }
    return { svg: out.join(''), h: L * 0.9, w: L * 2 };
  },

  basilic(c) {
    if (c.st === 1) return { svg: sprout(100, BASE, c.s1, c, 'round', 6), h: 18, w: 20 };
    const out = [];
    const g = clamp(c.gr, 0, 1.15);
    const h = 8 + 76 * ease(Math.min(g, 1));
    const st = stem(100, BASE, h, (c.R(1) - 0.5) * 10, c.wilt * 0.7);
    out.push(st.path(2 + 2.5 * g, c.col('#5f9f3f')));
    const n = Math.min(7, 1 + Math.floor(g * 6));
    for (let k = 0; k < n; k++) {
      const t = 0.2 + 0.68 * (k / Math.max(n, 1));
      const [x, y] = st.at(t);
      const a = st.angle(t);
      const len = (5 + 19 * ease(Math.min(g, 1))) * (1 - 0.35 * (k / n));
      const flat = k % 2 === 1;
      const spread = flat ? 38 : 64;
      const fill = c.col(mix(c.sp.color, '#6cc05e', k / n * 0.6));
      out.push(leaf(x, y, droop(a - spread, c.wilt), len, len * (flat ? 0.45 : 0.62), fill), leaf(x, y, droop(a + spread, c.wilt), len, len * (flat ? 0.45 : 0.62), fill));
    }
    const [tx, ty] = st.top;
    const a = st.angle(1);
    const tl = 4 + 6 * Math.min(g, 1);
    out.push(leaf(tx, ty, a - 18, tl, tl * 0.6, c.col('#7fcf6a')), leaf(tx, ty, a + 18, tl, tl * 0.6, c.col('#7fcf6a')));
    return { svg: out.join(''), h, w: 60 };
  },

  tournesol(c) {
    if (c.st === 1) return { svg: sprout(100, BASE, c.s1, c, 'oval', 9), h: 18, w: 22 };
    const out = [];
    const [g0, , , f, hv] = c.sp.stages;
    const gh = clamp((c.prog - g0) / (f - g0));
    const h = 10 + 118 * ease(gh);
    const open = clamp((c.prog - (hv - 10)) / 10);
    const tilt = open >= 1 ? -0.5 : c.tilt;                      // jeune, la tête suit le soleil
    const st = stem(100, BASE, h, tilt * 10 + (c.R(1) - 0.5) * 4, c.wilt * 0.8);
    out.push(st.path(2.5 + 4 * gh, c.col(c.sp.color)));
    const n = Math.min(6, Math.floor(2 + gh * 5));
    for (let k = 0; k < n; k++) {
      const t = 0.1 + 0.72 * (k / n);
      const [x, y] = st.at(t);
      const a = st.angle(t);
      const side = k % 2 ? 1 : -1;
      const ang = droop(a + side * (78 + 18 * c.R(k + 10)), c.wilt);
      const len = (12 + 26 * ease(gh)) * (1 - 0.35 * (k / n));
      const rad = (ang * Math.PI) / 180;
      const px = x + Math.sin(rad) * len * 0.4, py = y - Math.cos(rad) * len * 0.4;
      out.push(`<path d="M${x} ${y}L${px} ${py}" stroke="${c.col(c.sp.color)}" stroke-width="1.4"/>`, leaf(px, py, ang, len, len * 0.85, c.col(mix('#4f8f2f', '#78b84a', k / n)), 'heart'));
    }
    const [tx, ty] = st.top;
    const a = st.angle(1) + tilt * 12;
    const bud = clamp((c.prog - (f - 12)) / 12);
    if (bud > 0) {
      const g = [];
      if (open <= 0) {
        const r = 2 + 7 * bud;
        for (let i = 0; i < 6; i++) g.push(`<ellipse cy="${-r * 0.8}" rx="${r * 0.38}" ry="${r * 0.7}" fill="${c.col('#5d9a34')}" transform="rotate(${i * 60 + 30})"/>`);
        g.push(`<circle r="${r}" fill="${c.col('#6aa83c')}"/>`);
      } else {
        const r = 5 + 9 * open, pl = 4 + 11 * open;
        for (let i = 0; i < 18; i++) g.push(`<ellipse cy="${-(r + pl / 2 - 1)}" rx="${pl * 0.26}" ry="${pl / 2}" fill="${c.col(i % 2 ? '#ffc928' : '#ffb000')}" transform="rotate(${i * 20})"/>`);
        g.push(`<circle r="${r}" fill="${c.col('#5b3a1a')}"/><circle r="${r * 0.62}" fill="none" stroke="${c.col('#8a5a2b')}" stroke-width="${r * 0.3}" stroke-dasharray="1.2 1.6"/>`);
      }
      out.push(`<g transform="translate(${tx} ${ty}) rotate(${a * 0.5}) scale(1 .92)">${g.join('')}</g>`);
    }
    return { svg: out.join(''), h: h + 10, w: 80 };
  },

  tomate(c) {
    if (c.st === 1) return { svg: sprout(100, BASE, c.s1, c, 'narrow', 9), h: 18, w: 22 };
    const out = [];
    const [g0, , , f, hv] = c.sp.stages;
    const gh = clamp((c.prog - g0) / (70 - g0));
    const h = 8 + 140 * ease(gh);
    if (c.st >= 3) out.push(`<rect x="117" y="24" width="3.6" height="150" rx="1.6" fill="#d6b46a"/><path d="M117 70h3.6M117 120h3.6" stroke="#b8924a" stroke-width="1.5"/>`);
    const n = Math.min(10, 1 + Math.floor(gh * 9));
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const q = k / n;
      const w = c.wilt * q * q;
      pts.push([102 + (k % 2 ? 4 : -3) * Math.min(1, gh * 3) + w * 28, BASE - h * q + w * h * 0.2]);
    }
    out.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${c.col('#5d8f35')}" stroke-width="${2.5 + 3 * gh}" stroke-linejoin="round" stroke-linecap="round"/>`);
    if (c.st >= 3) for (let k = 2; k < n; k += 3) out.push(`<path d="M${pts[k][0] - 2} ${pts[k][1]}Q${(pts[k][0] + 119) / 2} ${pts[k][1] + 4} 119.5 ${pts[k][1]}" stroke="#e9dcb4" stroke-width="1.4" fill="none"/>`);
    const fruitP = clamp((c.prog - f - 8) / (hv - f - 8));
    for (let k = 1; k <= n; k++) {
      const [x, y] = pts[k];
      const side = k % 2 ? 1 : -1;
      const ang = droop(side * (58 + 16 * c.R(k)), c.wilt);
      const L = (10 + 26 * ease(gh)) * (1 - 0.35 * (k / n));
      const rad = (ang * Math.PI) / 180;
      const dir = (d) => [x + Math.sin(rad) * d, y - Math.cos(rad) * d];
      const [ex, ey] = dir(L);
      const fill = c.col(mix(c.sp.color, '#5fa043', k / n * 0.6));
      out.push(`<path d="M${x} ${y}L${ex} ${ey}" stroke="${c.col('#5d8f35')}" stroke-width="1.3"/>`);
      for (const d of [0.4, 0.7]) {
        const [lx, ly] = dir(L * d);
        out.push(leaf(lx, ly, ang - 60, L * 0.36, L * 0.2, fill), leaf(lx, ly, ang + 60, L * 0.36, L * 0.2, fill));
      }
      out.push(leaf(ex, ey, ang, L * 0.4, L * 0.24, fill));
      // Grappes de fleurs puis de tomates, du côté opposé à la feuille.
      if (c.st >= 4 && k % 2 === 1 && k >= 3) {
        const j = (k - 3) / 2;
        const cx = x - side * 12, cy = y + 6;
        const fp = clamp(fruitP * 1.25 - j * 0.15);
        out.push(`<path d="M${x} ${y}Q${x - side * 8} ${y - 2} ${cx} ${cy}" stroke="${c.col('#5d8f35')}" stroke-width="1.1" fill="none"/>`);
        [[0, 0], [5, 4], [-4, 6], [2, 10]].forEach(([dx, dy], i) => {
          const fx = cx + dx * side, fy = cy + dy;
          if (fp <= 0) {
            out.push(`<g transform="translate(${fx} ${fy})">${[0, 72, 144, 216, 288].map((r) => `<ellipse cy="-2" rx="1" ry="2" fill="#ffd23f" transform="rotate(${r})"/>`).join('')}<circle r="0.9" fill="#f0a400"/></g>`);
          } else {
            const r = 1.5 + 4.5 * Math.min(1, fp * 1.5);
            const ripe = clamp((fp - 0.55) / 0.45 - i * 0.08);
            const col = ripe < 0.5 ? mix('#8bc34a', '#ff9800', ripe * 2) : mix('#ff9800', '#e53935', (ripe - 0.5) * 2);
            out.push(`<circle cx="${fx}" cy="${fy}" r="${r}" fill="${c.col(col)}"/><circle cx="${fx - r * 0.35}" cy="${fy - r * 0.35}" r="${r * 0.3}" fill="#fff" opacity=".35"/>`);
          }
        });
      }
    }
    return { svg: out.join(''), h, w: 90 };
  },
};

// ---------- Nuisibles ----------

function pestsSVG(plant, dims, interactive) {
  return plant.pests.map((p) => {
    const slug = p.k === 'limace';
    const x = 100 + p.x * dims.w * (slug ? 0.4 : 0.3);
    const y = slug ? BASE - 2 - dims.h * 0.35 * p.y : BASE - dims.h * (0.45 + 0.5 * p.y);
    const body = slug
      ? `<path d="M-9 2C-9 -3 -2 -5 4 -4C8 -3 10 -1 9 2Z" fill="#c9773a"/><path d="M5 -4L8 -10M7 -3L11 -8" stroke="#a65a25" stroke-width="1.2" stroke-linecap="round"/><circle cx="8" cy="-10" r="1.2" fill="#3b2412"/><circle cx="11" cy="-8" r="1.2" fill="#3b2412"/>`
      : [[0, 0], [4, 2.5], [-3.5, 3], [1, 5.5]].map(([dx, dy]) => `<ellipse cx="${dx}" cy="${dy}" rx="2.2" ry="1.6" fill="#a8d64a" stroke="#5e8a1f" stroke-width=".5"/>`).join('');
    const name = slug ? 'la limace' : 'les pucerons';
    return interactive
      ? `<g class="pest" data-id="${p.id}" role="button" tabindex="0" aria-label="Retirer ${name}" transform="translate(${x} ${y})"><circle r="15" fill="transparent"/>${body}</g>`
      : `<g transform="translate(${x} ${y})">${body}</g>`;
  }).join('');
}

// ---------- Le pot complet ----------

// Contexte de dessin d'une plante (âge, flétrissement, couleurs).
function context(plant, t) {
  const sp = SPECIES[plant.sp];
  const [g0, s0] = sp.stages;
  const lo = sp.wet[0];
  const thirst = plant.water < lo ? (lo - plant.water) / lo : 0;
  const weak = plant.health < 70 ? (70 - plant.health) / 70 : 0;
  const tint = plant.dead ? 0 : clamp((100 - plant.health) / 100) * 0.75;
  const s = sun(t);
  return {
    sp, st: stageOf(sp, plant.prog), prog: plant.prog,
    wilt: plant.dead ? 1 : clamp(Math.max(thirst * 0.85, weak)),
    gr: clamp((plant.prog - g0) / (sp.stages[4] - g0), 0, 1.25),
    s1: clamp((plant.prog - g0) / (s0 - g0)),
    R: hashRnd(plant.seed),
    tilt: s.day ? clamp(s.frac) * 2 - 1 : -1,
    col: (x) => (plant.dead ? mix(x, '#8a6a42', 0.85) : mix(x, '#c8b456', tint)),
  };
}

// Jusqu'où il faut montrer le ciel au-dessus du pot pour voir toute la plante.
export function plantTop(pot, t) {
  const p = pot.plant;
  if (!p) return 95;
  const c = context(p, t);
  if (c.st === 0) return 95;
  const h = DRAW[p.sp](c).h;
  return Math.round(clamp(BASE - h - 42, 0, 95));
}

export function plantSVG(pot, t, { interactive = false, label = '', top = 0 } = {}) {
  if (top === 'fit') top = plantTop(pot, t);
  const plant = pot.plant;
  const water = plant ? plant.water : 45;
  const soil = mix('#c9a27a', '#4a3020', water / 100);
  const parts = [`<ellipse cx="100" cy="246" rx="58" ry="4" fill="#000" opacity=".12"/>`,
    `<path d="M44 188H156L142 240Q141 246 135 246H65Q59 246 58 240Z" fill="#c86b3c"/><path d="M52 190H70L74 244H66Q60 244 59 238Z" fill="#fff" opacity=".1"/>`,
    `<ellipse cx="100" cy="172" rx="58" ry="8" fill="${soil}"/>`];
  if (water < 15) parts.push(`<path d="M70 170l6 2-3 3M120 168l5 3 4-1M95 174l4-2 3 2" stroke="#8a6a4a" stroke-width="1" fill="none"/>`);
  if (plant && water > (SPECIES[plant.sp].wet[1])) parts.push(`<ellipse cx="88" cy="170" rx="16" ry="2.4" fill="#cfe9ff" opacity=".55"/>`);
  if (plant) {
    const c = context(plant, t);
    const { sp, st } = c;
    const g0 = sp.stages[0];
    // Étiquette plantée dans le pot.
    parts.push(`<rect x="142" y="146" width="10" height="28" rx="2" fill="#f4e6c8"/><circle cx="147" cy="153" r="3.2" fill="${sp.color}"/>`);
    let dims = { h: 0, w: 0 };
    if (st === 0) {
      const near = clamp((plant.prog / g0 - 0.6) / 0.4);
      parts.push(`<ellipse cx="100" cy="169.5" rx="${10 + near * 4}" ry="${2 + near * 1.5}" fill="${mix(soil, '#2a1a10', 0.25)}"/>`);
      if (near > 0) parts.push(`<path d="M96 168l3 1 2-2 3 1" stroke="#2a1a10" stroke-width="0.8" fill="none" opacity="${near}"/>`);
    } else {
      const d = DRAW[plant.sp](c);
      dims = d;
      parts.push(d.svg);
    }
    if (plant.pests.length) parts.push(pestsSVG(plant, dims, interactive));
  }
  parts.push(`<rect x="36" y="172" width="128" height="18" rx="5" fill="#d9804f"/><rect x="36" y="172" width="128" height="4" rx="2" fill="#fff" opacity=".18"/><rect x="40" y="188" width="120" height="3" fill="#000" opacity=".08"/>`);
  return round(`<svg viewBox="0 ${top} 200 ${250 - top}" class="art" role="img" aria-label="${label}">${parts.join('')}</svg>`);
}
