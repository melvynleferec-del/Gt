// Mon petit jardin : l'interface. La simulation est dans sim.js, les dessins dans draw.js.
import { SPECIES, SPECIES_IDS, PEST_NAMES } from './species.js';
import * as S from './sim.js';
import { plantSVG, plantTop } from './draw.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;

// ---------- Le temps ----------
// En vrai temps par défaut. Pour une démo : index.html?vitesse=3600 (une seconde = une heure),
// avec un jardin à part pour ne pas abîmer le vrai.
const SPEED = Math.min(1e6, Math.max(1, Number(new URLSearchParams(location.search).get('vitesse')) || 1));
const KEY = SPEED > 1 ? 'petit-jardin-demo' : 'petit-jardin';
let clock = { real: Date.now(), game: Date.now() };
const now = () => (SPEED === 1 ? Date.now() : clock.game + (Date.now() - clock.real) * SPEED);

const dayMonth = (d, opts) => d.toLocaleDateString('fr-FR', opts).replace(/(^|\s)1(\s)/, '$11er$2');
const fmtTime = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const fmtDate = (t) => `${dayMonth(new Date(t), { weekday: 'short', day: 'numeric', month: 'short' })} à ${fmtTime(t)}`;
const fmtHour = (h) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function fmtDur(ms) {
  const m = Math.round(ms / 60e3);
  if (m < 1) return 'moins d’une minute';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${h} h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d} j ${h % 24} h` : `${d} j`;
}

function fmtWhen(t, ref) {
  const d = new Date(t), r = new Date(ref);
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(r.getFullYear(), r.getMonth(), r.getDate())) / S.DAY);
  const hh = `${d.getHours()} h`;
  if (days <= 0) return `aujourd’hui vers ${hh}`;
  if (days === 1) return `demain vers ${hh}`;
  if (days < 7) return `${d.toLocaleDateString('fr-FR', { weekday: 'long' })} vers ${hh}`;
  return `le ${dayMonth(d, { day: 'numeric', month: 'long' })}`;
}

function fmtPast(t, ref) {
  const d = new Date(t), r = new Date(ref);
  const days = Math.round((new Date(r.getFullYear(), r.getMonth(), r.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / S.DAY);
  if (days <= 0) return `aujourd’hui à ${fmtTime(t)}`;
  if (days === 1) return `hier à ${fmtTime(t)}`;
  return fmtDate(t);
}

const cropText = (sp, n) => `${n} ${n > 1 ? sp.crop[3] : sp.crop[2]}`;
const plantDay = (p, t) => Math.floor((t - p.at) / S.DAY) + 1;

// ---------- Sauvegarde ----------
let canSave = true;
function load() {
  try {
    const g = JSON.parse(localStorage.getItem(KEY));
    if (g && g.v === 1 && Array.isArray(g.pots) && g.pots.length) return g;
  } catch { canSave = false; }
  return null;
}
function save() {
  if (!canSave) return;
  try { localStorage.setItem(KEY, JSON.stringify(G)); } catch { canSave = false; toast('Ce navigateur ne peut pas enregistrer ton jardin.'); }
}

let G = load() || S.newGarden(now());
if (SPEED > 1) clock = { real: Date.now(), game: G.updated };
if (G.updated > now()) G.updated = now();       // l'horloge du téléphone a reculé
navigator.storage?.persist?.().catch(() => {});

// ---------- Faire vivre le jardin jusqu'à maintenant ----------
function sync() {
  const t = now();
  const events = [];
  G.pots.forEach((pot, i) => {
    if (pot.plant && !pot.plant.dead) {
      S.advance(pot.plant, pot.light, G.updated, t, (tt, kind, m) => {
        events.push({ i, t: tt, kind, m, sp: pot.plant.sp });
        if (kind === 'dead') G.stats.lost++;
      });
    }
  });
  const from = G.updated;
  G.updated = Math.max(G.updated, t);
  save();
  return { t, from, events };
}

function tick(catchUp = false) {
  const { t, from, events } = sync();
  render(t);
  if (catchUp && t - from > 30 * 60e3) showAway(t, t - from, events);
  else announce(events);
}

// Pendant qu'on regarde l'app : une petite bulle pour ce qui compte.
function announce(events) {
  const big = events.filter((e) => ['stage', 'ready', 'pest', 'dead', 'thirst', 'weak'].includes(e.kind));
  if (big.length) {
    const e = big[big.length - 1];
    toast(`${SPECIES[e.sp].name} : ${e.m}`);
    navigator.vibrate?.(30);
  }
}

// ---------- Le ciel ----------
function renderSky(t) {
  const s = S.sun(t);
  const time = s.h < s.rise - 0.6 || s.h > s.set + 0.6 ? 'night' : Math.abs(s.h - s.rise) <= 0.6 ? 'dawn' : Math.abs(s.h - s.set) <= 0.6 ? 'dusk' : 'day';
  const root = document.documentElement;
  if (root.dataset.time !== time) {
    root.dataset.time = time;
    document.querySelector('meta[name=theme-color]').content = time === 'night' ? '#0b1230' : '#5cb7ea';
  }
  const sunEl = $('sunball'), moon = $('moon');
  sunEl.hidden = !s.day;
  moon.hidden = s.day;
  if (s.day) {
    sunEl.style.left = `${8 + s.frac * 84}%`;
    sunEl.style.top = `${32 - Math.sin(s.frac * Math.PI) * 18}%`;
  } else {
    const len = 24 - (s.set - s.rise);
    const nf = (((s.h - s.set) % 24) + 24) % 24 / len;
    moon.style.left = `${8 + nf * 84}%`;
    moon.style.top = `${30 - Math.sin(nf * Math.PI) * 16}%`;
  }
  $('clock').textContent = `${cap(dayMonth(new Date(t), { weekday: 'long', day: 'numeric', month: 'long' }))} · ${fmtTime(t)}`;
  $('daynote').textContent = s.day ? `Il fait jour · coucher du soleil vers ${fmtHour(s.set)}` : `C’est la nuit, les plantes se reposent · lever du soleil vers ${fmtHour(s.rise)}`;
}

// ---------- Les pots ----------
function chipsFor(pot) {
  const p = pot.plant;
  if (!p) return '';
  const s = S.status(p, pot.light);
  const out = [];
  if (p.dead) out.push(['dead', 'heart', 'Morte']);
  else {
    if (s.st === 5) out.push(['ready', 'basket', 'À récolter']);
    if (p.pests.length) out.push(['pest', 'bug', PEST_NAMES[p.pests[0].k][1].replace(/^./, (c) => c.toUpperCase())]);
    if (s.thirsty) out.push(['', 'drop', 'Soif']);
    else if (s.soggy) out.push(['soggy', 'drop', 'Trop d’eau']);
    if (p.health < 30) out.push(['weak', 'heart', 'Faible']);
  }
  return out.length ? `<span class="chips">${out.slice(0, 3).map(([k, i, l]) => `<span class="chip ${k}">${icon(i)}${l}</span>`).join('')}</span>` : '';
}

function potCard(pot, i, t, top) {
  const light = `<span class="light ${pot.light}" title="${S.LIGHT_NAMES[pot.light]}">${icon(pot.light)}</span>`;
  const p = pot.plant;
  if (!p) {
    return `<button class="pot empty l-${pot.light}" data-pot="${i}" aria-label="Pot ${i + 1}, vide, ${S.LIGHT_NAMES[pot.light]} : semer une graine">${light}${plantSVG(pot, t, { top })}<span class="name">Pot vide</span><span class="sub">${icon('plus')}Semer</span></button>`;
  }
  const sp = SPECIES[p.sp];
  const s = S.status(p, pot.light);
  const sub = p.dead ? 'Morte, à vider' : `Jour ${plantDay(p, t)} · ${S.stageName(sp, s.st)}`;
  return `<button class="pot l-${pot.light}" data-pot="${i}" aria-label="${esc(`${sp.name}, ${sub}`)}">${light}${chipsFor(pot)}${plantSVG(pot, t, { label: sp.name, top })}<span class="name">${sp.name}</span><span class="sub">${sub}</span>${p.dead ? '' : `<span class="wbar" title="Humidité de la terre"><i style="width:${Math.round(p.water)}%"></i></span>`}</button>`;
}

function renderPots(t) {
  const focused = document.activeElement?.dataset?.pot;
  // Même cadrage pour tous les pots : ils gardent la même taille, et le ciel s'agrandit quand les plantes montent.
  const top = Math.min(...G.pots.map((pot) => plantTop(pot, t)));
  $('pots').innerHTML = G.pots.map((pot, i) => potCard(pot, i, t, top)).join('');
  if (focused != null) $('pots').querySelector(`[data-pot="${focused}"]`)?.focus();
}

$('pots').addEventListener('click', (e) => {
  const b = e.target.closest('[data-pot]');
  if (!b) return;
  const i = +b.dataset.pot;
  if (G.pots[i].plant) openPlant(i);
  else openSeeds(i);
});

// ---------- Fenêtres (avec le bouton retour du téléphone) ----------
function openSheet(d) {
  d.showModal();
  history.pushState({ sheet: d.id }, '');
}
for (const d of document.querySelectorAll('dialog.sheet')) {
  d.addEventListener('close', () => {
    if (d.dataset.swap) delete d.dataset.swap;
    else if (history.state?.sheet === d.id) history.back();
  });
  d.addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target === d) d.close(); });
}
addEventListener('popstate', () => { for (const d of document.querySelectorAll('dialog.sheet[open]')) d.close(); });

function ask({ title, body, ok = 'OK', cancel = 'Annuler', danger = false, input = null }) {
  const d = $('msgDlg');
  $('mTitle').textContent = title;
  $('mBody').innerHTML = body;
  $('mOk').textContent = ok;
  $('mOk').className = danger ? 'btn danger' : 'btn';
  $('mCancel').hidden = !cancel;
  $('mCancel').textContent = cancel || '';
  $('mInput').hidden = input == null;
  $('mInput').value = input ?? '';
  d.returnValue = '';
  d.showModal();
  return new Promise((resolve) => {
    d.addEventListener('close', () => resolve(d.returnValue === 'ok' ? (input != null ? $('mInput').value : true) : false), { once: true });
  });
}

let toastTimer = 0;
function toast(msg) {
  const el = $('toast');
  const host = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
  if (el.parentNode !== host) host.appendChild(el);
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

// ---------- Semer ----------
let seedPot = null;
const noon = new Date(2026, 5, 21, 13).getTime();
const miniArt = Object.fromEntries(SPECIES_IDS.map((id) => {
  const sp = SPECIES[id];
  return [id, plantSVG({ light: sp.light, plant: { sp: id, prog: sp.stages[4], water: 60, health: 100, pests: [], dead: false, seed: 11 } }, noon, { label: sp.name, top: 'fit' })];
}));
const thirstLevel = (sp) => (sp.dry < 35 ? 'Arrosage : tous les jours' : sp.dry < 50 ? 'Arrosage : régulier' : 'Arrosage : modéré');
const facts = (sp) => [
  `${icon('clock')}Récolte ≈ ${sp.stages[4]} jours`,
  `${icon(sp.light)}${S.LIGHT_NAMES[sp.light]}`,
  `${icon('drop')}${thirstLevel(sp)}`,
].map((f) => `<span class="fact">${f}</span>`).join('');

function openSeeds(i) {
  seedPot = i;
  const pot = G.pots[i];
  $('seedPot').textContent = `Pot ${i + 1} · ${S.LIGHT_NAMES[pot.light]} (tu pourras le déplacer)`;
  $('seedList').innerHTML = SPECIES_IDS.map((id) => {
    const sp = SPECIES[id];
    return `<button class="seed" data-sp="${id}">${miniArt[id]}<span><b>${sp.name}</b><small>${sp.short}</small><span class="facts">${facts(sp)}</span>${sp.light === pot.light ? '<em>Idéal pour ce pot</em>' : ''}</span></button>`;
  }).join('');
  openSheet($('seedDlg'));
}

$('seedList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-sp]');
  if (!b || seedPot == null) return;
  const { t } = sync();
  const id = b.dataset.sp;
  G.pots[seedPot].plant = S.newPlant(id, t);
  G.stats.sown++;
  save();
  const sd = $('seedDlg');
  sd.dataset.swap = '1';
  sd.close();
  openPlant(seedPot, true);
  const sp = SPECIES[id];
  toast(`Graine de ${sp.name.toLowerCase()} semée ! Germination dans ${sp.stages[0] < 2 ? 'un jour ou deux' : `environ ${Math.round(sp.stages[0])} jours`}.`);
  render(t);
});

// ---------- La fiche d'une plante ----------
let current = null;

function openPlant(i, replace = false) {
  current = i;
  renderDetail(now());
  const d = $('plantDlg');
  d.showModal();
  if (replace) history.replaceState({ sheet: d.id }, '');
  else history.pushState({ sheet: d.id }, '');
  d.querySelector('.sheet-in').scrollTop = 0;
}

function hintFor(pot, t) {
  const p = pot.plant;
  const sp = SPECIES[p.sp];
  const s = S.status(p, pot.light);
  if (p.dead) return [true, `${p.log[p.log.length - 1]?.m ?? ''} Arrache-la pour libérer le pot et semer une nouvelle graine.`];
  if (s.st === 5) return [true, sp.regrow ? 'C’est le moment de récolter ! Elle en redonnera ensuite.' : 'C’est le moment de récolter !'];
  if (s.dry) return [true, 'La terre est complètement sèche : arrose vite, la plante souffre.'];
  if (p.pests.length) return [true, p.pests[0].k === 'limace' ? 'Une limace grignote les feuilles : touche-la pour l’enlever.' : 'Des pucerons sucent la sève : touche-les pour les enlever.'];
  if (s.thirsty) return [true, 'La terre est sèche : c’est le moment d’arroser.'];
  if (s.soggy) return [true, 'La terre est détrempée : n’arrose plus pendant un moment, sinon les racines vont pourrir.'];
  if (s.st >= 1 && s.gap === 2) return [true, `Elle manque cruellement de lumière : passe le pot en ${S.LIGHT_NAMES[sp.light].toLowerCase()}.`];
  if (s.st >= 1 && s.gap === 1) return [false, `Elle préfère ${sp.light === 'sun' ? 'le plein soleil' : sp.light === 'half' ? 'la mi-ombre' : 'l’ombre'} : elle y pousserait plus vite.`];
  if (p.health < 60) return [false, 'Elle reprend des forces doucement : garde la terre bien humide.'];
  if (s.st === 0) return [false, 'La graine est sous la terre. Garde la terre humide : elle va germer.'];
  const f = S.fertState(p, t);
  if (f.k === 'ok' && !f.boost) return [false, 'Tout va bien. Un peu d’engrais la ferait pousser plus vite.'];
  if (!S.sun(t).day) return [false, 'C’est la nuit : la plante se repose. Tout va bien.'];
  const tips = sp.tips;
  return [false, `Tout va bien. ${tips[Math.floor(t / S.DAY) % tips.length]}`];
}

function renderDetail(t) {
  const pot = G.pots[current];
  const p = pot?.plant;
  if (!p) return;
  const sp = SPECIES[p.sp];
  const s = S.status(p, pot.light);
  const o = S.outlook(p, pot.light, t);

  $('pName').textContent = sp.name;
  $('pSown').textContent = `Pot ${current + 1} · semis du ${fmtDate(p.at)}`;
  for (const l of S.LIGHTS) $('pStageBox').classList.toggle(`l-${l}`, l === pot.light);
  $('pArt').innerHTML = plantSVG(pot, t, { interactive: true, top: 'fit', label: `${sp.name}, ${S.stageName(sp, s.st)}` });

  $('pStage').textContent = p.dead ? 'Morte' : S.stageName(sp, s.st);
  $('pDay').textContent = p.dead ? '' : `Jour ${plantDay(p, t)}`;
  $('pStageBar').style.width = `${Math.round((p.dead ? 0 : o.frac) * 100)}%`;
  let next = '';
  if (p.dead) next = `Morte le ${fmtDate(p.diedAt)}.`;
  else if (o.next == null) next = sp.regrow ? 'Prête ! Récolte-la et elle en redonnera.' : 'Prête ! Tu peux récolter.';
  else {
    const slow = s.dry ? 'en pause : la terre est sèche' : s.thirsty ? 'ralentie : elle a soif' : s.soggy ? 'ralentie : trop d’eau' : p.health < 30 ? 'ralentie : elle est faible' : '';
    next = `Prochaine étape, ${S.stageName(sp, o.next).toLowerCase()} : ${fmtWhen(o.nextAt, t)} (dans ${fmtDur(o.nextAt - t)}).`;
    if (o.next !== 5) next += ` Récolte ${fmtWhen(o.harvestAt, t).replace(/^le /, 'vers le ')}.`;
    if (slow) next += ` Croissance ${slow}.`;
  }
  $('pNext').textContent = next;

  const [alert, hint] = hintFor(pot, t);
  $('pHint').textContent = hint;
  $('pHint').className = alert ? 'hint alert' : 'hint';

  const alive = !p.dead;
  for (const id of ['aWater', 'aFert']) $(id).disabled = !alive;
  $('aPests').disabled = !p.pests.length;
  $('aPests').querySelector('span').textContent = p.pests.length ? `Enlever (${p.pests.length})` : 'Nuisibles';
  $('aHarvest').disabled = !(alive && s.st === 5);
  $('aRemove').textContent = alive ? 'Arracher la plante' : 'Vider le pot';
  $('aRemove').className = alive ? 'link-danger' : 'btn danger';

  $('gWaterTxt').textContent = `${Math.round(p.water)} %`;
  $('gWater').style.width = `${p.water}%`;
  $('gWaterIdeal').style.cssText = `left:${sp.wet[0]}%;width:${sp.wet[1] - sp.wet[0]}%`;
  let wn = `Idéal : entre ${sp.wet[0]} et ${sp.wet[1]} %. `;
  if (!alive) wn = '';
  else if (s.thirsty) wn += 'À arroser maintenant.';
  else if (s.soggy) wn += 'Trop mouillée, attends avant d’arroser.';
  else {
    const at = S.thirstAt(p, pot.light, t);
    wn += at ? `Prochain arrosage ${fmtWhen(at, t)}.` : 'Pas besoin d’arroser avant une semaine.';
  }
  if (alive && p.watered) wn += ` Dernier arrosage : ${fmtPast(p.watered, t)}.`;
  $('gWaterNote').textContent = wn;

  $('gHealthTxt').textContent = `${Math.round(p.health)} %`;
  $('gHealth').style.width = `${p.health}%`;

  for (const b of $('gLight').querySelectorAll('button')) {
    b.setAttribute('aria-pressed', String(b.dataset.light === pot.light));
    b.disabled = !alive;
  }
  $('gLightNote').textContent = s.gap === 0 ? `Parfait : c’est la place préférée de la plante.` : `Elle préfère : ${S.LIGHT_NAMES[sp.light].toLowerCase()}.${s.st === 0 ? ' (La graine, elle, germe même dans le noir.)' : ''}`;

  const f = S.fertState(p, t);
  $('gFertNote').textContent = !alive ? '' : f.k === 'early' ? 'Pas encore : attends ses premières vraies feuilles.' : f.k === 'wait' ? `Effet en cours. Prochain apport possible ${fmtWhen(f.until, t)}.` : f.boost ? `Effet en cours jusqu’à ${fmtWhen(f.boost, t).replace(/^le /, '')}. Tu peux en remettre.` : 'Possible : elle poussera 25 % plus vite pendant 10 jours.';

  $('pLog').innerHTML = p.log.slice(-30).reverse().map((l) => `<li><time>${fmtDate(l.t)}</time>${esc(l.m)}</li>`).join('');
}

function act(fn) {
  return async () => {
    const { t, events } = sync();
    const pot = G.pots[current];
    if (!pot?.plant) return;
    await fn(pot, pot.plant, t);
    save();
    render(now());
    announce(events);
  };
}

const logIt = (p, t, m) => p.log.push({ t, m });

function animate(cls, ms) {
  const box = $('pStageBox');
  box.classList.remove(cls);
  void box.offsetWidth;
  box.classList.add(cls);
  setTimeout(() => box.classList.remove(cls), ms);
}

function floatText(text) {
  const f = $('pFloat');
  f.textContent = text;
  f.classList.remove('show');
  void f.offsetWidth;
  f.classList.add('show');
}

$('aWater').addEventListener('click', act((pot, p, t) => {
  const r = S.water(p, pot.light, t);
  animate('pouring', 1500);
  navigator.vibrate?.(20);
  toast(r === 'soggy' ? 'Attention : la terre est détrempée, les racines risquent de pourrir.' : 'Arrosée !');
}));

$('aFert').addEventListener('click', act(async (pot, p, t) => {
  const f = S.fertState(p, t);
  if (f.k !== 'ok') {
    const ok = await ask({
      title: 'Attention',
      body: `<p>${f.k === 'early' ? 'La plante est encore trop jeune : l’engrais va brûler ses racines.' : 'Elle a déjà eu de l’engrais il y a moins de 7 jours : en remettre va brûler ses racines.'}</p>`,
      ok: 'En mettre quand même', danger: true,
    });
    if (!ok) return;
  }
  const r = S.fertilize(p, t);
  if (p.dead) G.stats.lost++;
  toast(r === 'ok' ? 'Engrais ajouté : elle va pousser plus vite.' : 'Aïe, les racines sont brûlées…');
}));

function removePests(p, ids) {
  const els = ids.map((id) => $('pArt').querySelector(`.pest[data-id="${id}"]`)).filter(Boolean);
  els.forEach((el) => el.classList.add('gone'));
  ids.forEach((id) => S.removePest(p, id));
  save();
  setTimeout(() => render(now()), 260);
}

$('aPests').addEventListener('click', act((pot, p, t) => {
  if (!p.pests.length) return;
  const k = p.pests[0].k;
  removePests(p, p.pests.map((x) => x.id));
  logIt(p, t, `${PEST_NAMES[k][1].replace(/^./, (c) => c.toUpperCase())} enlevés à la main.`);
  toast(k === 'limace' ? 'Limaces enlevées !' : 'Pucerons enlevés !');
}));

function pestTap(e) {
  const g = e.target.closest('.pest');
  if (!g) return;
  const pot = G.pots[current];
  const p = pot?.plant;
  if (!p) return;
  const id = +g.dataset.id;
  removePests(p, [id]);
  if (!p.pests.length) {
    logIt(p, now(), 'Nuisibles enlevés à la main.');
    toast('Plus aucun nuisible !');
  }
}
$('pArt').addEventListener('click', pestTap);
$('pArt').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pestTap(e); } });

$('aHarvest').addEventListener('click', act((pot, p, t) => {
  if (S.stageOf(SPECIES[p.sp], p.prog) < 5) return;
  const sp = SPECIES[p.sp];
  const { n, keep } = S.harvest(p, t);
  const b = (G.basket[p.sp] ||= { n: 0, first: t });
  b.n += n;
  b.last = t;
  G.stats.harvests++;
  navigator.vibrate?.([20, 40, 20]);
  floatText(`+${cropText(sp, n)}`);
  if (keep) toast(`Récolte : ${cropText(sp, n)} ! Elle va en redonner.`);
  else {
    toast(`Récolte : ${cropText(sp, n)} ! Le pot est libre.`);
    setTimeout(() => {
      pot.plant = null;
      save();
      $('plantDlg').close();
      render(now());
    }, 1100);
  }
}));

$('gLight').addEventListener('click', (e) => {
  const b = e.target.closest('[data-light]');
  if (!b || b.disabled) return;
  const { t } = sync();
  const pot = G.pots[current];
  if (!pot?.plant || pot.light === b.dataset.light) return;
  pot.light = b.dataset.light;
  logIt(pot.plant, t, `Pot déplacé : ${S.LIGHT_NAMES[pot.light].toLowerCase()}.`);
  save();
  render(t);
});

$('aRemove').addEventListener('click', act(async (pot, p) => {
  if (!p.dead) {
    const ok = await ask({ title: `Arracher ${SPECIES[p.sp].name.toLowerCase()} ?`, body: '<p>La plante sera perdue et le pot vidé.</p>', ok: 'Arracher', danger: true });
    if (!ok) return;
  }
  pot.plant = null;
  $('plantDlg').close();
}));

// ---------- Pendant ton absence ----------
function showAway(t, ms, events) {
  if ($('plantDlg').open || $('seedDlg').open || $('msgDlg').open) return announce(events);
  const important = events.filter((e) => e.kind !== 'fert' && e.kind !== 'burn');
  const lines = important.slice(-12).map((e) => `<li><b>${SPECIES[e.sp].name}</b> · ${esc(fmtDate(e.t))}<br>${esc(e.m)}</li>`);
  const todo = [];
  G.pots.forEach((pot, i) => {
    const p = pot.plant;
    if (!p) return;
    const s = S.status(p, pot.light);
    const name = `${SPECIES[p.sp].name} (pot ${i + 1})`;
    if (p.dead) todo.push(`${name} : vider le pot`);
    else {
      if (s.st === 5) todo.push(`${name} : récolter`);
      if (s.thirsty) todo.push(`${name} : arroser`);
      if (p.pests.length) todo.push(`${name} : enlever les ${PEST_NAMES[p.pests[0].k][1]}`);
    }
  });
  if (!G.pots.some((p) => p.plant)) return;
  ask({
    title: 'Pendant ton absence',
    body: `<p>Dernière visite il y a ${fmtDur(ms)}.</p>` +
      (lines.length ? `<h4>Ce qui s’est passé</h4><ul>${lines.join('')}</ul>` : '<p>Rien de spécial : tout a poussé tranquillement.</p>') +
      (todo.length ? `<h4>À faire maintenant</h4><ul>${todo.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''),
    ok: 'Au jardin !', cancel: null,
  });
}

// ---------- Onglets ----------
function showView(v) {
  for (const b of document.querySelectorAll('.tabs button')) {
    if (b.dataset.view === v) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== `v-${v}`;
  if (v === 'basket') renderBasket(now());
  scrollTo(0, 0);
}
document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-view]');
  if (b) showView(b.dataset.view);
});

// ---------- Guide des graines ----------
$('guide').innerHTML = SPECIES_IDS.map((id) => {
  const sp = SPECIES[id];
  const pest = sp.pest ? `${PEST_NAMES[sp.pest][1]}` : 'aucun';
  return `<article class="card fiche">${miniArt[id]}<div><h3>${sp.name}</h3><i>${sp.latin}</i><p>${sp.about}</p><div class="facts"><span class="fact">${icon('sprout')}Germe en ≈ ${sp.stages[0]} j</span>${facts(sp)}<span class="fact">${icon('bug')}Nuisibles : ${pest}</span>${sp.regrow ? `<span class="fact">${icon('basket')}Repousse après récolte</span>` : ''}</div></div></article>`;
}).join('');

// Installer l'app sur l'écran d'accueil.
let installEvt = null;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function renderInstall() {
  const box = $('install');
  if (standalone) return (box.hidden = true);
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (installEvt) {
    box.innerHTML = '<p><b>Installe le jardin sur ton écran d’accueil</b> pour l’ouvrir comme une vraie app.</p><div class="row-btns"><button id="bInstall" class="btn">Installer l’app</button></div>';
    $('bInstall').onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; renderInstall(); };
  } else if (ios) {
    box.innerHTML = '<p><b>Installe le jardin sur ton écran d’accueil :</b> dans Safari, touche le bouton Partager, puis « Sur l’écran d’accueil ».</p>';
  } else {
    box.innerHTML = '<p><b>Installe le jardin sur ton écran d’accueil :</b> dans le menu du navigateur, choisis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>';
  }
  box.hidden = false;
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; renderInstall(); });

// ---------- Récoltes ----------
function renderBasket(t) {
  const ids = SPECIES_IDS.filter((id) => G.basket[id]?.n);
  const list = ids.length
    ? `<ul class="harvests">${ids.map((id) => {
      const sp = SPECIES[id], b = G.basket[id];
      return `<li>${miniArt[id]}<div><b>${cropText(sp, b.n)}</b><small>Première récolte le ${dayMonth(new Date(b.first), { day: 'numeric', month: 'long', year: 'numeric' })}</small></div></li>`;
    }).join('')}</ul>`
    : '<div class="card"><p>Ton panier est vide pour l’instant.</p><p>Le cresson est le plus rapide : environ une semaine entre la graine et la récolte.</p></div>';
  $('basket').innerHTML = list +
    `<div class="stats"><div><b>${G.stats.sown}</b><span>graines semées</span></div><div><b>${G.stats.harvests}</b><span>récoltes</span></div><div><b>${G.stats.lost}</b><span>plantes perdues</span></div></div>` +
    `<p class="since">Jardinier ou jardinière depuis le ${dayMonth(new Date(G.created), { day: 'numeric', month: 'long', year: 'numeric' })}${SPEED > 1 ? ' (jardin de démo)' : ''}.</p>`;
}

const encode = (g) => btoa(unescape(encodeURIComponent(JSON.stringify(g))));
const decode = (s) => JSON.parse(decodeURIComponent(escape(atob(s.trim()))));

$('bExport').addEventListener('click', async () => {
  sync();
  const code = encode(G);
  try {
    await navigator.clipboard.writeText(code);
    toast('Code copié ! Garde-le précieusement.');
  } catch {
    ask({ title: 'Ton code de sauvegarde', body: '<p>Copie ce code et garde-le précieusement.</p>', input: code, cancel: null });
  }
});

$('bImport').addEventListener('click', async () => {
  const code = await ask({ title: 'Restaurer un jardin', body: '<p>Colle ton code de sauvegarde. Le jardin actuel sera remplacé.</p>', input: '', ok: 'Restaurer' });
  if (!code) return;
  try {
    const g = decode(code);
    if (g?.v !== 1 || !Array.isArray(g.pots)) throw new Error('code');
    G = g;
    if (SPEED > 1) clock = { real: Date.now(), game: G.updated };
    tick(true);
    toast('Jardin restauré !');
    renderBasket(now());
  } catch {
    toast('Ce code ne marche pas. Vérifie que tu l’as copié en entier.');
  }
});

$('bReset').addEventListener('click', async () => {
  const ok = await ask({ title: 'Tout recommencer ?', body: '<p>Toutes tes plantes et tes récoltes seront effacées.</p>', ok: 'Tout effacer', danger: true });
  if (!ok) return;
  G = S.newGarden(now());
  save();
  render(now());
  renderBasket(now());
  toast('Un nouveau jardin t’attend.');
});

// ---------- Affichage ----------
function render(t) {
  renderSky(t);
  renderPots(t);
  if ($('plantDlg').open) renderDetail(t);
}

if (SPEED > 1) {
  $('demo').hidden = false;
  $('demo').innerHTML = `Mode démo : le temps passe ${SPEED.toLocaleString('fr-FR')} fois plus vite, dans un jardin à part. <a href="./">Revenir au vrai temps</a>`;
}

renderInstall();
tick(true);
if (!G.welcomed) {
  G.welcomed = true;
  save();
  ask({
    title: 'Bienvenue au jardin !',
    body: '<p>Ici, tout pousse <b>en vrai temps</b>, même quand l’app est fermée : le cresson se coupe en une semaine, les radis en 3 à 4 semaines, la tomate donne ses fruits en 3 mois.</p><p style="margin-top:8px">Touche un pot vide pour semer une graine, puis reviens chaque jour l’arroser et la soigner.</p>',
    ok: 'C’est parti', cancel: null,
  });
}
setInterval(() => tick(false), SPEED > 1 ? 1000 : 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(true); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
