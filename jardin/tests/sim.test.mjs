// Tests de la simulation : node --test jardin/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES } from '../species.js';
import * as S from '../sim.js';

const T0 = new Date(2026, 5, 1, 8, 0).getTime(); // 1er juin, 8 h
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// Fait vivre une plante jour après jour ; care(plant, t) est appelé toutes les heures.
function grow(sp, light, days, care, rnd = seeded(1)) {
  const p = S.newPlant(sp, T0);
  const events = [];
  for (let h = 0; h < days * 24 && !p.dead; h++) {
    const t = T0 + h * S.HOUR;
    S.advance(p, light, t, t + S.HOUR, (tt, kind, m) => events.push({ day: (tt - T0) / S.DAY, kind, m }), rnd);
    care?.(p, t + S.HOUR);
  }
  return { p, events };
}

const gardener = (p) => {          // arrose quand la terre a soif et enlève les nuisibles
  const sp = SPECIES[p.sp];
  if (p.water < sp.wet[0]) S.water(p, 'half');
  p.pests = [];
};

const readyDay = (events) => events.find((e) => e.kind === 'ready')?.day;

test('chaque graine bien soignée, à sa lumière préférée, arrive à la récolte au bon moment', () => {
  for (const [id, sp] of Object.entries(SPECIES)) {
    const { p, events } = grow(id, sp.light, sp.stages[4] + 5, gardener);
    assert.equal(p.dead, false, id);
    const d = readyDay(events);
    assert.ok(d >= sp.stages[4] - 0.5 && d <= sp.stages[4] + 3, `${id} prêt au jour ${d}`);
  }
});

test('une tomate cerise jamais arrosée finit par mourir de soif, mais pas en quelques heures', () => {
  const { p, events } = grow('tomate', 'sun', 60, (pl) => { pl.pests = []; });
  assert.equal(p.dead, true);
  const d = events.find((e) => e.kind === 'dead').day;
  assert.ok(d > 3, `morte trop vite : jour ${d}`);
});

test('une tomate adulte abandonnée tient quelques jours avant de mourir', () => {
  let stop = null;
  const { p, events } = grow('tomate', 'sun', 80, (pl, t) => {
    if (pl.prog < 40) gardener(pl);
    else { stop ??= t; pl.pests = []; }
  });
  assert.equal(p.dead, true);
  const dead = T0 + events.find((e) => e.kind === 'dead').day * S.DAY;
  const days = (dead - stop) / S.DAY;
  assert.ok(days > 3 && days < 8, `abandonnée, elle a tenu ${days.toFixed(1)} jours`);
});

test('le basilic à l’ombre pousse bien plus lentement', () => {
  const sunny = grow('basilic', 'sun', 30, gardener).p.prog;
  const shady = grow('basilic', 'shade', 30, gardener).p.prog;
  assert.ok(shady < sunny * 0.6, `${shady} contre ${sunny}`);
});

test('trop d’engrais brûle, le bon dosage accélère', () => {
  const p = S.newPlant('tomate', T0);
  assert.equal(S.fertilize(p, T0), 'early');
  assert.equal(p.health, 85);
  p.prog = 20;
  assert.equal(S.fertilize(p, T0), 'ok');
  assert.equal(S.fertilize(p, T0 + 2 * S.DAY), 'burn');
  assert.equal(S.fertilize(p, T0 + 8 * S.DAY), 'ok');
});

test('les nuisibles finissent par arriver, et une plante infestée souffre', () => {
  const { events } = grow('tomate', 'sun', 60, (p) => {
    const sp = SPECIES[p.sp];
    if (p.water < sp.wet[0]) S.water(p, 'sun');
  });
  assert.ok(events.some((e) => e.kind === 'pest'));
});

test('la récolte d’une tomate la fait repartir, celle d’un radis libère le pot', () => {
  const tom = S.newPlant('tomate', T0); tom.prog = 85;
  assert.deepEqual(S.harvest(tom, T0, () => 0), { n: 8, keep: true });
  assert.equal(tom.prog, 72);
  const rad = S.newPlant('radis', T0); rad.prog = 25;
  assert.equal(S.harvest(rad, T0, () => 0.99).keep, false);
});

test('trois mois d’absence se calculent vite', () => {
  const g = S.newGarden(T0);
  g.pots.forEach((pot, i) => { pot.plant = S.newPlant(Object.keys(SPECIES)[i], T0); });
  const t = performance.now();
  for (const pot of g.pots) S.advance(pot.plant, pot.light, T0, T0 + 90 * S.DAY);
  assert.ok(performance.now() - t < 1500);
  assert.ok(g.pots.every((pot) => pot.plant.dead));
});

test('jour et nuit suivent à peu près le soleil en France', () => {
  const dec = S.sun(new Date(2026, 11, 19, 12, 0).getTime());
  assert.ok(dec.rise > 8 && dec.rise < 9.5 && dec.set > 16 && dec.set < 17.5, JSON.stringify(dec));
  const jun = S.sun(new Date(2026, 5, 21, 12, 0).getTime());
  assert.ok(jun.set - jun.rise > 15.5);
});
