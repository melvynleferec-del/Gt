// La simulation du jardin, en temps réel. Ce fichier ne touche pas à la page :
// il calcule seulement comment la terre sèche, comment la plante pousse et ce qui lui arrive.
import { SPECIES, STAGE_NAMES, PEST_NAMES } from './species.js';

export const HOUR = 3600e3;
export const DAY = 24 * HOUR;
const STEP = 0.25 * HOUR;               // la simulation avance par quarts d'heure

export const LIGHTS = ['sun', 'half', 'shade'];
export const LIGHT_NAMES = { sun: 'Plein soleil', half: 'Mi-ombre', shade: 'Ombre' };
const EVAP = { sun: 1.35, half: 1, shade: 0.75 };      // la terre sèche plus vite au soleil
const STAGE_THIRST = [0.55, 0.6, 0.8, 1, 1.15, 1.2];    // une grande plante boit plus
const LIGHT_GROWTH = [1, 0.65, 0.35];                   // croissance selon l'écart de lumière

export const WATER_DOSE = 35;           // un arrosoir ajoute 35 % d'humidité
export const FERT_BOOST_DAYS = 10;      // l'engrais fait pousser 25 % plus vite pendant 10 jours
export const FERT_GAP_DAYS = 7;         // et il faut attendre 7 jours entre deux apports
const MAX_PESTS = { puceron: 8, limace: 3 };
const LOG_SIZE = 80;

// Lever et coucher du soleil (heures locales), calculés à peu près pour la France.
export function sun(t) {
  const d = new Date(t);
  const y = d.getFullYear();
  const doy = (d - new Date(y, 0, 1)) / DAY;
  const len = 12 + 4.1 * Math.sin((2 * Math.PI * (doy - 80)) / 365.25);
  const winter = Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset());
  const noon = 12.9 + (d.getTimezoneOffset() < winter ? 1 : 0);
  const h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  const rise = noon - len / 2, set = noon + len / 2;
  return { rise, set, h, day: h >= rise && h < set, frac: (h - rise) / (set - rise) };
}

export function stageOf(sp, prog) {
  const [g, s, y, f, h] = sp.stages;
  if (prog < g) return 0;
  if (prog < s) return 1;
  if (prog < y) return 2;
  if (prog < (f ?? h)) return 3;
  if (prog < h) return 4;
  return 5;
}

export const stageName = (sp, st) => sp.stageNames?.[st] ?? STAGE_NAMES[st];

// Les jours où commence chaque étape : [[étape, jour], ...]
const marks = (sp) => sp.stages.map((d, i) => [i + 1, d]).filter((m) => m[1] != null);

export function newGarden(t) {
  return {
    v: 1,
    created: t,
    updated: t,
    pots: ['sun', 'sun', 'sun', 'half', 'half', 'shade'].map((light) => ({ light, plant: null })),
    basket: {},
    stats: { sown: 0, harvests: 0, lost: 0 },
  };
}

export function newPlant(sp, t) {
  return {
    sp, at: t, prog: 0,
    water: Math.min(70, SPECIES[sp].wet[1] - 5),   // le terreau est humidifié au semis
    health: 100,
    fert: 0, pests: [], pid: 0,
    dead: false, crops: 0,
    seed: (Math.random() * 1e9) | 0,
    flags: {},
    log: [{ t, m: 'Graine semée.' }],
  };
}

export function status(plant, light) {
  const sp = SPECIES[plant.sp];
  const w = plant.water;
  return {
    sp,
    st: stageOf(sp, plant.prog),
    dry: w <= 0.5,
    thirsty: w < sp.wet[0],
    soggy: w > sp.wet[1],
    gap: Math.abs(LIGHTS.indexOf(light) - LIGHTS.indexOf(sp.light)),
  };
}

export const fertActive = (p, t) => p.fert > 0 && t - p.fert < FERT_BOOST_DAYS * DAY;

// Vitesse de croissance : nombre de jours de pousse gagnés par jour réel.
export function growthRate(plant, light, t) {
  if (plant.dead) return 0;
  const s = status(plant, light);
  let g = s.dry ? 0 : s.thirsty ? 0.4 : s.soggy ? 0.5 : 1;
  if (s.st >= 1) g *= LIGHT_GROWTH[s.gap];     // une graine germe dans le noir, la plante a besoin de lumière
  if (plant.health < 30) g *= 0.5;
  if (fertActive(plant, t)) g *= 1.25;
  return g;
}

// Ce que la plante gagne ou perd en santé par heure.
function healthPerHour(plant, s, day) {
  const seed = s.st === 0;
  let harm = 0;
  if (s.dry) harm += seed ? 0.3 : 1.2;
  else if (s.thirsty) harm += seed ? 0 : 0.25;
  else if (s.soggy) harm += seed ? 0.3 : (s.sp.soggyHarm ?? 0.5);
  if (s.gap === 2 && day && !seed) harm += 0.08;
  for (const p of plant.pests) harm += p.k === 'limace' ? 0.5 : 0.2;
  return harm > 0 ? -harm : 0.8;
}

function note(plant, t, kind, m, ev) {
  plant.log.push({ t, m });
  if (plant.log.length > LOG_SIZE) plant.log.splice(0, plant.log.length - LOG_SIZE);
  ev(t, kind, m);
}

function deathCause(plant, s) {
  if (s.dry) return 'La plante est morte de soif.';
  if (s.soggy) return 'Les racines ont pourri : trop d’eau.';
  if (plant.pests.length) return `Les ${PEST_NAMES[plant.pests[0].k][1]} ont eu raison d’elle.`;
  if (s.gap === 2) return 'Elle a trop manqué de lumière.';
  return 'La plante n’a pas survécu.';
}

function die(plant, t, m, ev) {
  plant.dead = true;
  plant.health = 0;
  plant.diedAt = t;
  plant.pests = [];
  note(plant, t, 'dead', m, ev);
}

// Fait vivre une plante du temps t0 au temps t1 (en millisecondes).
export function advance(plant, light, t0, t1, ev = () => {}, rnd = Math.random) {
  let t = t0;
  while (t < t1 && !plant.dead) {
    const dt = Math.min(STEP, t1 - t);
    step(plant, light, t + dt / 2, dt / HOUR, ev, rnd);
    t += dt;
  }
}

function step(plant, light, t, h, ev, rnd) {
  const sp = SPECIES[plant.sp];
  const day = sun(t).day;
  const st0 = stageOf(sp, plant.prog);

  // 1. La terre sèche : plus vite le jour, au soleil, et quand la plante est grande.
  plant.water = Math.max(0, plant.water - (100 / sp.dry) * STAGE_THIRST[st0] * EVAP[light] * (day ? 1.3 : 0.65) * h);
  const s = status(plant, light);

  // 2. La plante pousse.
  plant.prog = Math.min(plant.prog + (growthRate(plant, light, t) * h) / 24, sp.stages[4] * 1.3);
  const st1 = stageOf(sp, plant.prog);
  if (st1 > st0) {
    const m = sp.msgs?.[st1] ?? ['', 'La graine a germé : une petite pousse sort de terre !', 'Les premières vraies feuilles apparaissent.', 'C’est maintenant une jeune plante.', 'Les premières fleurs s’ouvrent.', 'Prête à récolter !'][st1];
    note(plant, t, st1 === 5 ? 'ready' : 'stage', m, ev);
  }

  // 3. Soif.
  if (s.thirsty && !plant.flags.thirsty) note(plant, t, 'thirst', 'La terre est sèche : il faut arroser.', ev);
  if (s.dry && !plant.flags.dry) note(plant, t, 'dry', 'La terre est complètement sèche !', ev);
  plant.flags.thirsty = s.thirsty;
  plant.flags.dry = s.dry;

  // 4. Santé.
  plant.health = Math.min(100, plant.health + healthPerHour(plant, s, day) * h);
  if (plant.health <= 0) return die(plant, t, deathCause(plant, s), ev);
  if (plant.health < 30 && !plant.flags.weak) {
    plant.flags.weak = true;
    note(plant, t, 'weak', 'La plante fane : elle a besoin de soins.', ev);
  }
  if (plant.health > 50) plant.flags.weak = false;

  // 5. Nuisibles : les pucerons arrivent le jour et se multiplient, les limaces sortent la nuit.
  if (sp.pest && s.st >= 2) {
    const k = sp.pest;
    const n = plant.pests.length;
    if ((k === 'limace' ? !day : day) && n < MAX_PESTS[k]) {
      let p = (h / 60) * (plant.health < 60 || s.thirsty ? 2 : 1);
      if (k === 'puceron') p += 0.04 * n * h;
      if (rnd() < p) {
        plant.pests.push({ id: ++plant.pid, k, x: rnd() * 2 - 1, y: rnd() });
        if (n === 0) note(plant, t, 'pest', k === 'limace' ? 'Une limace est venue grignoter les feuilles.' : 'Des pucerons sont arrivés sur la plante.', ev);
      }
    }
  }
}

// ---------- Les gestes du jardinier ----------

export function water(plant, light, t) {
  plant.water = Math.min(100, plant.water + WATER_DOSE);
  if (t) plant.watered = t;
  plant.flags.thirsty = plant.flags.dry = false;
  return status(plant, light).soggy ? 'soggy' : 'ok';
}

export function fertState(plant, t) {
  const st = stageOf(SPECIES[plant.sp], plant.prog);
  if (st < 2) return { k: 'early' };
  if (plant.fert && t - plant.fert < FERT_GAP_DAYS * DAY) return { k: 'wait', until: plant.fert + FERT_GAP_DAYS * DAY, boost: plant.fert + FERT_BOOST_DAYS * DAY };
  return { k: 'ok', boost: fertActive(plant, t) ? plant.fert + FERT_BOOST_DAYS * DAY : 0 };
}

export function fertilize(plant, t, ev = () => {}) {
  const f = fertState(plant, t);
  if (f.k === 'ok') {
    plant.fert = t;
    note(plant, t, 'fert', 'Engrais ajouté : elle va pousser plus vite.', ev);
    return 'ok';
  }
  plant.health -= f.k === 'early' ? 15 : 25;
  const m = f.k === 'early' ? 'Trop tôt pour l’engrais : il a brûlé les jeunes racines.' : 'Trop d’engrais : les racines sont brûlées.';
  if (plant.health <= 0) die(plant, t, 'L’engrais a brûlé toutes les racines.', ev);
  else note(plant, t, 'burn', m, ev);
  return f.k === 'early' ? 'early' : 'burn';
}

export function removePest(plant, id) {
  plant.pests = plant.pests.filter((p) => p.id !== id);
}

export function harvest(plant, t, rnd = Math.random) {
  const sp = SPECIES[plant.sp];
  const [a, b] = sp.crop;
  const n = a + Math.floor(rnd() * (b - a + 1));
  plant.crops++;
  if (sp.regrow) {
    plant.prog = sp.regrow;
    plant.log.push({ t, m: `Récolte : ${n} ${n > 1 ? sp.crop[3] : sp.crop[2]}. Elle va en redonner.` });
  }
  return { n, keep: !!sp.regrow };
}

// ---------- Prévisions ----------

// Quand la terre passera-t-elle sous l'humidité idéale ? null : pas avant une semaine.
export function thirstAt(plant, light, t) {
  const sp = SPECIES[plant.sp];
  if (plant.water < sp.wet[0]) return t;
  const st = stageOf(sp, plant.prog);
  let w = plant.water;
  for (let x = t; x < t + 7 * DAY; x += STEP) {
    w -= (100 / sp.dry) * STAGE_THIRST[st] * EVAP[light] * (sun(x).day ? 1.3 : 0.65) * (STEP / HOUR);
    if (w < sp.wet[0]) return x;
  }
  return null;
}

// Où en est la plante dans son étape, et quand viendront la suivante et la récolte,
// si on continue à bien s'en occuper.
export function outlook(plant, light, t) {
  const s = status(plant, light);
  const m = marks(s.sp);
  const i = m.findIndex(([, d]) => d > plant.prog);
  const from = i <= 0 ? 0 : m[i - 1][1];
  let rate = s.st >= 1 ? LIGHT_GROWTH[s.gap] : 1;
  if (fertActive(plant, t)) rate *= 1.25;
  const harvestDay = s.sp.stages[4];
  return {
    st: s.st,
    next: i < 0 ? null : m[i][0],
    frac: i < 0 ? 1 : (plant.prog - from) / (m[i][1] - from),
    nextAt: i < 0 ? null : t + ((m[i][1] - plant.prog) / rate) * DAY,
    harvestAt: plant.prog >= harvestDay ? null : t + ((harvestDay - plant.prog) / rate) * DAY,
    rate: growthRate(plant, light, t),
    ideal: rate,
  };
}
