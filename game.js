// Tir au Canyon : un stand de tir en WebXR pour Meta Quest (et jouable à la souris).
import * as THREE from './vendor/three.module.min.js';

// ---------- Réglages ----------
const ROUND = 60;                       // durée d'une partie (secondes)
const COUNTDOWN = 3;                    // décompte avant le départ
const EYE = new THREE.Vector3(0, 1.6, 0); // hauteur des yeux (les cibles se tournent vers ce point)
const RECORD_KEY = 'tir-canyon-record';
const C = { cream: '#fbf1dc', gold: '#ffc83d', red: '#d62f2f', wood: '#8a5530', ink: '#2b180a' };

const $ = (id) => document.getElementById(id);
const now = () => performance.now() / 1000;
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutBack = (x) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2;
const fmt = (n) => n.toLocaleString('fr-FR');

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Moteur 3D ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
$('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const HORIZON = new THREE.Color('#f4a261');
scene.background = HORIZON.clone();
scene.fog = new THREE.Fog(HORIZON, 45, 260);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 1200);
camera.position.copy(EYE);
scene.add(camera);

scene.add(new THREE.HemisphereLight('#ffe1b8', '#8a5a3a', 2.2));
const sun = new THREE.DirectionalLight('#ffc78a', 2.6);
sun.position.set(-40, 30, -100);
scene.add(sun);

// ---------- Décor : canyon au coucher du soleil ----------
function buildWorld() {
  const rnd = seeded(7);

  // Ciel en dégradé
  const skyGeo = new THREE.SphereGeometry(500, 32, 20);
  const top = new THREE.Color('#2a3b6e'), mid = new THREE.Color('#e0735a'), col = new THREE.Color();
  const sp = skyGeo.attributes.position, skyCols = [];
  for (let i = 0; i < sp.count; i++) {
    const h = sp.getY(i) / 500;
    if (h < 0) col.copy(HORIZON);
    else if (h < 0.18) col.lerpColors(HORIZON, mid, h / 0.18);
    else col.lerpColors(mid, top, Math.min(1, (h - 0.18) / 0.5));
    skyCols.push(col.r, col.g, col.b);
  }
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(skyCols, 3));
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -2;
  scene.add(sky);

  // Soleil couchant
  const sunDir = new THREE.Vector3(-0.32, 0.07, -1).normalize();
  for (const [r, color, opacity] of [[60, '#ffd08a', 0.22], [34, '#ffe7b0', 0.45], [20, '#fff4d6', 1]]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, fog: false, depthWrite: false }));
    disc.position.copy(sunDir).multiplyScalar(480);
    disc.lookAt(0, 0, 0);
    disc.renderOrder = -1;
    scene.add(disc);
  }

  // Sol de sable : un disque finement découpé autour du joueur + un grand anneau au loin.
  // (De très grands triangles qui passent sous la caméra peuvent mal calculer leur profondeur
  //  sur certains GPU et masquer les objets proches.)
  const sandA = new THREE.Color('#e3ad70'), sandB = new THREE.Color('#c98c55');
  const groundMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const geo of [new THREE.RingGeometry(0.001, 40, 48, 20), new THREE.RingGeometry(40, 600, 48, 12)]) {
    geo.rotateX(-Math.PI / 2);
    const gc = [];
    for (let i = 0; i < geo.attributes.position.count; i++) {
      col.lerpColors(sandA, sandB, rnd());
      gc.push(col.r, col.g, col.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
    scene.add(new THREE.Mesh(geo, groundMat));
  }

  // Mesas (grands plateaux rocheux)
  const rockA = new THREE.Color('#b4532a'), rockB = new THREE.Color('#8e3a1f');
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + rnd() * 0.25;
    const d = 70 + rnd() * 110, r = 9 + rnd() * 16, h = 12 + rnd() * 30;
    const mat = new THREE.MeshLambertMaterial({ color: col.lerpColors(rockA, rockB, rnd()).clone(), flatShading: true });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r, h, 7), mat);
    base.position.set(Math.sin(a) * d, h / 2, -Math.cos(a) * d);
    base.rotation.y = rnd() * 3;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.8, h * 0.25, 7),
      new THREE.MeshLambertMaterial({ color: '#c9703f', flatShading: true }));
    cap.position.set(base.position.x, h + h * 0.125, base.position.z);
    cap.rotation.y = base.rotation.y;
    scene.add(base, cap);
  }

  // Cactus (derrière la zone des cibles pour ne pas les cacher)
  const cactusMat = new THREE.MeshLambertMaterial({ color: '#4f7a3a', flatShading: true });
  const limb = (r, h) => new THREE.CylinderGeometry(r, r * 1.1, h, 7);
  for (let i = 0; i < 12; i++) {
    const a = (rnd() * 2 - 1) * Math.PI * 0.9 + (i % 2 ? 0 : Math.PI);
    const d = 18 + rnd() * 22, h = 2.4 + rnd() * 2.2;
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(limb(0.28, h), cactusMat); trunk.position.y = h / 2;
    g.add(trunk);
    for (const side of [-1, 1]) {
      if (rnd() < 0.25) continue;
      const y = h * (0.35 + rnd() * 0.25), up = 0.6 + rnd() * 0.8;
      const arm = new THREE.Mesh(limb(0.17, 0.55), cactusMat);
      arm.rotation.z = Math.PI / 2; arm.position.set(side * 0.5, y, 0);
      const fore = new THREE.Mesh(limb(0.16, up), cactusMat);
      fore.position.set(side * 0.75, y + up / 2 - 0.05, 0);
      g.add(arm, fore);
    }
    g.position.set(Math.sin(a) * d, 0, -Math.cos(a) * d);
    g.rotation.y = rnd() * 6;
    scene.add(g);
  }

  // Cailloux
  const stoneMat = new THREE.MeshLambertMaterial({ color: '#9c6a45', flatShading: true });
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2 + rnd() * 0.7, 0), stoneMat);
    const a = rnd() * Math.PI * 2, d = 4 + rnd() * 40;
    s.position.set(Math.sin(a) * d, 0.05, -Math.cos(a) * d);
    s.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    s.scale.y = 0.6;
    scene.add(s);
  }

  // Comptoir du stand de tir
  const stripes = document.createElement('canvas');
  stripes.width = 256; stripes.height = 16;
  const sg = stripes.getContext('2d');
  for (let i = 0; i < 8; i++) { sg.fillStyle = i % 2 ? C.cream : C.red; sg.fillRect(i * 32, 0, 32, 16); }
  const stripeTex = new THREE.CanvasTexture(stripes);
  stripeTex.colorSpace = THREE.SRGBColorSpace;
  stripeTex.wrapS = THREE.RepeatWrapping; stripeTex.repeat.set(2, 1);
  const woodMat = new THREE.MeshLambertMaterial({ color: C.wood });
  const counter = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.07, 0.5), woodMat);
  counter.position.set(0, 1.0, -1.3);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.96, 0.04), new THREE.MeshLambertMaterial({ map: stripeTex }));
  skirt.position.set(0, 0.48, -1.53);
  scene.add(counter, skirt);
}
buildWorld();

// ---------- Panneaux texte (canvas → texture) ----------
function makePanel(w, h, pxW, pxH) {
  const cv = document.createElement('canvas');
  cv.width = pxW; cv.height = pxH;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false }));
  return { ctx: cv.getContext('2d'), tex, mesh, W: pxW, H: pxH };
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
}

// Panneau en bois : menu et résultats (on tire dessus pour jouer)
const board = makePanel(2.6, 1.4625, 1024, 576);
board.group = new THREE.Group();
board.group.position.set(0, 1.75, -4.4);
board.group.add(board.mesh);
for (const x of [-1.0, 1.0]) {
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), new THREE.MeshLambertMaterial({ color: '#5e3519' }));
  post.position.set(x, -1.2, -0.06);
  board.group.add(post);
}
board.group.lookAt(EYE.x, board.group.position.y, EYE.z);
scene.add(board.group);

// Tableau des scores pendant la partie
const hud = makePanel(2.6, 0.65, 1024, 256);
hud.mesh.position.set(0, 3.8, -7);
hud.mesh.lookAt(EYE);
hud.mesh.visible = false;
scene.add(hud.mesh);

// ---------- État du jeu ----------
let state = 'menu';            // menu | count | play | over
let score = 0, combo = 0, shots = 0, hits = 0;
let countStart = 0, playStart = 0, nextSpawn = 0, restartAt = 0, lastBeep = 0;
let newRecord = false;
let record = 0;
try { record = Number(localStorage.getItem(RECORD_KEY)) || 0; } catch { /* stockage indisponible */ }
const multiplier = () => Math.min(4, 1 + Math.floor(combo / 3));
const accuracy = () => (shots ? Math.round((hits / shots) * 100) : 0);

function drawBoard() {
  const { ctx: g, W, H } = board;
  g.clearRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#7a4728' : '#6c3d21';
    g.fillRect(0, (i * H) / 4, W, H / 4);
    g.fillStyle = 'rgba(0,0,0,.28)';
    g.fillRect(0, (i * H) / 4, W, 4);
  }
  g.lineWidth = 18; g.strokeStyle = '#3b2412'; g.strokeRect(9, 9, W - 18, H - 18);
  g.fillStyle = '#c9a06b';
  for (const [x, y] of [[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34]]) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';

  if (state === 'over') {
    g.fillStyle = C.cream; g.font = '50px Rye, Georgia, serif';
    g.fillText('Partie terminée', W / 2, 110);
    g.fillStyle = C.gold; g.font = '128px Rye, Georgia, serif';
    g.fillText(fmt(score), W / 2, 250);
    g.fillStyle = C.cream; g.font = '600 38px Rubik, sans-serif';
    g.fillText(`Précision ${accuracy()} %   ·   Record ${fmt(record)}`, W / 2, 320);
    if (newRecord) {
      g.fillStyle = C.red; roundRect(g, W / 2 - 190, 350, 380, 58, 12); g.fill();
      g.fillStyle = '#fff'; g.font = '800 34px Rubik, sans-serif';
      g.fillText('Nouveau record !', W / 2, 391);
    }
  } else {
    g.fillStyle = C.gold; g.font = '100px Rye, Georgia, serif';
    g.fillText('Tir au Canyon', W / 2, 160);
    g.fillStyle = C.cream; g.font = '600 40px Rubik, sans-serif';
    g.fillText(record ? `Record : ${fmt(record)}` : '60 secondes pour faire le meilleur score', W / 2, 245);
    g.font = '400 32px Rubik, sans-serif';
    g.fillText('Centre = 100 · anneaux = 50 / 25 · cible dorée = 250', W / 2, 305);
    g.fillText('3 touches d\'affilée = combo, jusqu\'à x4', W / 2, 352);
  }
  // Petite cible + appel à l'action
  const cx = W / 2 - 300, cy = 470;
  [[34, C.red], [26, C.cream], [18, C.red], [10, C.gold]].forEach(([r, c]) => { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); });
  g.fillStyle = C.gold; g.font = '800 42px Rubik, sans-serif'; g.textAlign = 'left';
  g.fillText(state === 'over' ? 'Tire ici pour rejouer' : 'Tire ici pour jouer', cx + 56, cy + 15);
  board.tex.needsUpdate = true;
}

let hudKey = '';
function drawHud(timeLeft, countLeft) {
  const key = state === 'count' ? `c${Math.ceil(countLeft)}` : `${score}|${Math.ceil(timeLeft)}|${multiplier()}`;
  if (key === hudKey) return;
  hudKey = key;
  const { ctx: g, W, H } = hud;
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(43,24,10,.84)'; roundRect(g, 6, 6, W - 12, H - 12, 28); g.fill();
  g.lineWidth = 6; g.strokeStyle = C.gold; g.stroke();
  g.textBaseline = 'alphabetic';
  if (state === 'count') {
    g.textAlign = 'center'; g.fillStyle = C.gold; g.font = '150px Rye, Georgia, serif';
    g.fillText(String(Math.ceil(countLeft)), W / 2, 185);
  } else {
    const t = Math.max(0, Math.ceil(timeLeft)), mult = multiplier();
    g.font = '600 30px Rubik, sans-serif'; g.fillStyle = 'rgba(251,241,220,.75)';
    g.textAlign = 'left'; g.fillText('Score', 60, 78);
    g.textAlign = 'center'; g.fillText('Temps', W / 2, 78);
    g.textAlign = 'right'; g.fillText('Combo', W - 60, 78);
    g.font = '92px Rye, Georgia, serif';
    g.textAlign = 'left'; g.fillStyle = C.cream; g.fillText(fmt(score), 56, 190);
    g.textAlign = 'center'; g.fillStyle = t <= 10 ? '#ff6b5a' : C.cream;
    g.fillText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, W / 2, 190);
    g.textAlign = 'right'; g.fillStyle = mult > 1 ? C.gold : 'rgba(251,241,220,.5)';
    g.fillText(`x${mult}`, W - 56, 190);
  }
  hud.tex.needsUpdate = true;
}

// ---------- Sons (synthétisés, aucun fichier) ----------
const audio = (() => {
  let ctx = null, out = null, noiseBuf = null;
  function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch { ctx = null; }
  }
  function tone(f, dur, { type = 'sine', vol = 0.2, to = 0, at = 0 } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.03);
  }
  function noise(dur, { vol = 0.3, freq = 2000 } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.7;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + dur + 0.03);
  }
  return {
    unlock,
    shoot() { noise(0.13, { vol: 0.55, freq: 1700 }); tone(440, 0.09, { type: 'square', vol: 0.05, to: 110 }); },
    hit(pts, mult) {
      const b = 660 * (1 + (mult - 1) * 0.12);
      tone(b, 0.12, { vol: 0.2 }); tone(b * 1.5, 0.16, { vol: 0.18, at: 0.05 });
      if (pts >= 100) tone(b * 2, 0.28, { vol: 0.16, at: 0.1 });
    },
    expire() { tone(240, 0.16, { type: 'triangle', vol: 0.07, to: 150 }); },
    comboLost() { tone(320, 0.22, { type: 'sawtooth', vol: 0.05, to: 120 }); },
    tick(high) { tone(high ? 1320 : 880, 0.07, { type: 'square', vol: 0.06 }); },
    go() { tone(660, 0.12, { vol: 0.2 }); tone(990, 0.3, { vol: 0.22, at: 0.1 }); },
    end(rec) {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, { type: 'triangle', vol: 0.17, at: i * 0.12 }));
      if (rec) [1047, 1319, 1568].forEach((f, i) => tone(f, 0.3, { vol: 0.14, at: 0.6 + i * 0.1 }));
    },
  };
})();

// Vibrations des manettes
function buzz(src, strength, ms) {
  try {
    const gp = src && src.gamepad;
    if (!gp) return;
    const h = gp.hapticActuators && gp.hapticActuators[0];
    if (h && h.pulse) h.pulse(strength, ms);
    else if (gp.vibrationActuator) gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength });
  } catch { /* pas de vibration disponible */ }
}

// ---------- Cibles ----------
function targetTexture(gold) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d'), R = 128;
  const rings = gold ? ['#9a6400', '#ffe27a', '#e0a400', '#fff3c0', '#ffcc33'] : [C.red, C.cream, C.red, C.cream, C.gold];
  rings.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(R, R, R * (1 - i * 0.2), 0, Math.PI * 2); g.fill(); });
  g.lineWidth = 6; g.strokeStyle = '#3b2412'; g.beginPath(); g.arc(R, R, R - 3, 0, Math.PI * 2); g.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const faceGeo = new THREE.CircleGeometry(0.5, 48);
const backGeo = new THREE.CylinderGeometry(0.53, 0.53, 0.06, 32).rotateX(Math.PI / 2);
const faceMat = new THREE.MeshBasicMaterial({ map: targetTexture(false) });
const goldMat = new THREE.MeshBasicMaterial({ map: targetTexture(true) });
const backMat = new THREE.MeshLambertMaterial({ color: '#5e3519' });

const targets = [];
let maxAngle = 0.9;

function updateMaxAngle() {
  if (renderer.xr.isPresenting) { maxAngle = THREE.MathUtils.degToRad(65); return; }
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = camera.aspect < 1 ? 85 : 70; // écran en hauteur (téléphone) : on élargit la vue
  camera.updateProjectionMatrix();
  const halfH = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
  maxAngle = Math.min(THREE.MathUtils.degToRad(50), halfH * 0.72);
}

function spawnTarget(p) {
  const gold = p > 0.1 && Math.random() < 0.08;
  let pos = null, a = 0;
  for (let k = 0; k < 12 && !pos; k++) {
    a = rand(-maxAngle, maxAngle);
    const d = rand(6, gold ? 10 : 14);
    const cand = new THREE.Vector3(Math.sin(a) * d, rand(0.9, 3.2), -Math.cos(a) * d);
    if (targets.every((t) => t.base.distanceTo(cand) > 1.7)) pos = cand;
  }
  if (!pos) return;
  const moving = gold || Math.random() < (p < 0.2 ? 0 : 0.25 + 0.45 * p);
  const vertical = !gold && Math.random() < 0.3;
  const group = new THREE.Group();
  const face = new THREE.Mesh(faceGeo, gold ? goldMat : faceMat);
  face.position.z = 0.031;
  group.add(new THREE.Mesh(backGeo, backMat), face);
  group.position.copy(pos);
  group.scale.setScalar(0.001);
  const tg = {
    group, face, gold, base: pos, born: now(),
    life: gold ? 2.4 : lerp(3.8, 2.3, p),
    size: gold ? 0.6 : p > 0.5 ? rand(0.7, 1) : 1,
    axis: vertical ? new THREE.Vector3(0, 0.6, 0) : new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
    amp: moving ? (gold ? rand(1.5, 2.2) : rand(0.8, 1.8)) : 0,
    speed: gold ? rand(2.5, 3.5) : rand(1, 2),
    phase: rand(0, Math.PI * 2),
  };
  face.userData.target = tg;
  targets.push(tg);
  scene.add(group);
}

function removeTarget(tg) {
  const i = targets.indexOf(tg);
  if (i >= 0) targets.splice(i, 1);
  scene.remove(tg.group);
}

function updateTargets(t) {
  for (let i = targets.length - 1; i >= 0; i--) {
    const tg = targets[i], age = t - tg.born, left = tg.life - age;
    if (left <= 0) { removeTarget(tg); audio.expire(); continue; }
    let s = age < 0.25 ? easeOutBack(age / 0.25) : 1;
    if (left < 0.35) s *= left / 0.35;
    tg.group.scale.setScalar(Math.max(0.001, s * tg.size));
    tg.group.position.copy(tg.base).addScaledVector(tg.axis, Math.sin(tg.phase + age * tg.speed) * tg.amp);
    tg.group.position.y += Math.sin(age * 2.2 + tg.phase) * 0.05;
    tg.group.lookAt(EYE);
  }
}

// ---------- Effets : éclats, traçantes, points qui s'envolent ----------
const BURST_N = 28;
const RED_COLS = [C.red, C.cream, C.gold, '#5e3519'].map((c) => new THREE.Color(c));
const GOLD_COLS = ['#ffcc33', '#fff3c0', '#ffe27a', '#ffffff'].map((c) => new THREE.Color(c));
const bursts = [];
for (let i = 0; i < 8; i++) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BURST_N * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(BURST_N * 3), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.075, vertexColors: true, transparent: true, depthWrite: false }));
  pts.visible = false; pts.frustumCulled = false;
  scene.add(pts);
  bursts.push({ pts, vel: new Float32Array(BURST_N * 3), t0: 0 });
}
let burstIdx = 0;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

function burst(p, palette) {
  const b = bursts[burstIdx++ % bursts.length];
  const pos = b.pts.geometry.attributes.position, colA = b.pts.geometry.attributes.color;
  const toEye = tmp.copy(EYE).sub(p).normalize();
  for (let i = 0; i < BURST_N; i++) {
    pos.setXYZ(i, p.x, p.y, p.z);
    tmp2.set(rand(-1, 1), rand(-0.6, 1.2), rand(-1, 1)).normalize().addScaledVector(toEye, 0.7).normalize().multiplyScalar(rand(1.5, 4.2));
    b.vel[i * 3] = tmp2.x; b.vel[i * 3 + 1] = tmp2.y; b.vel[i * 3 + 2] = tmp2.z;
    const c = palette[i % palette.length];
    colA.setXYZ(i, c.r, c.g, c.b);
  }
  pos.needsUpdate = true; colA.needsUpdate = true;
  b.t0 = now(); b.pts.visible = true; b.pts.material.opacity = 1;
}

function updateBursts(t, dt) {
  for (const b of bursts) {
    if (!b.pts.visible) continue;
    const age = t - b.t0;
    if (age > 0.7) { b.pts.visible = false; continue; }
    const pos = b.pts.geometry.attributes.position, a = pos.array;
    for (let i = 0; i < BURST_N; i++) {
      b.vel[i * 3 + 1] -= 7 * dt;
      a[i * 3] += b.vel[i * 3] * dt; a[i * 3 + 1] += b.vel[i * 3 + 1] * dt; a[i * 3 + 2] += b.vel[i * 3 + 2] * dt;
    }
    pos.needsUpdate = true;
    b.pts.material.opacity = 1 - age / 0.7;
  }
}

const tracerGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 6);
const tracers = [];
for (let i = 0; i < 6; i++) {
  const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: '#fff0b8', transparent: true, depthWrite: false, fog: false }));
  m.visible = false;
  scene.add(m);
  tracers.push({ m, t0: 0 });
}
let tracerIdx = 0;
const UP = new THREE.Vector3(0, 1, 0);
function tracer(from, to) {
  const tr = tracers[tracerIdx++ % tracers.length];
  const dir = tmp.copy(to).sub(from), len = dir.length();
  tr.m.position.copy(from).addScaledVector(dir, 0.5);
  tr.m.quaternion.setFromUnitVectors(UP, dir.normalize());
  tr.m.scale.set(1, len, 1);
  tr.m.visible = true; tr.t0 = now();
}
function updateTracers(t) {
  for (const tr of tracers) {
    if (!tr.m.visible) continue;
    const age = t - tr.t0;
    if (age > 0.09) tr.m.visible = false; else tr.m.material.opacity = 1 - age / 0.09;
  }
}

const popTex = new Map();
const popups = [];
function popup(p, text, color) {
  const key = text + color;
  if (!popTex.has(key)) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const g = cv.getContext('2d');
    g.font = '84px Rye, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = C.ink; g.strokeText(text, 128, 66);
    g.fillStyle = color; g.fillText(text, 128, 66);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    popTex.set(key, tex);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: popTex.get(key), transparent: true, depthTest: false, fog: false }));
  const d = p.distanceTo(EYE);
  s.scale.set(d * 0.11, d * 0.055, 1);
  s.position.copy(p);
  s.renderOrder = 5;
  scene.add(s);
  popups.push({ s, t0: now(), y0: p.y, d });
}
function updatePopups(t) {
  for (let i = popups.length - 1; i >= 0; i--) {
    const pp = popups[i], age = t - pp.t0;
    if (age > 0.9) { scene.remove(pp.s); pp.s.material.dispose(); popups.splice(i, 1); continue; }
    pp.s.position.y = pp.y0 + age * 0.08 * pp.d;
    pp.s.material.opacity = age < 0.6 ? 1 : 1 - (age - 0.6) / 0.3;
  }
}

// ---------- Pistolet ----------
const MUZZLE = new THREE.Vector3(0, 0.012, -0.21);
function makeGun() {
  const g = new THREE.Group();
  const dark = new THREE.MeshLambertMaterial({ color: '#34302d' });
  const brass = new THREE.MeshLambertMaterial({ color: '#c8892f' });
  const grip = new THREE.MeshLambertMaterial({ color: '#7a4728' });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.05, 0.12), dark);
  body.position.set(0, 0, 0.02);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.17, 10).rotateX(Math.PI / 2), dark);
  barrel.position.set(0, 0.012, -0.11);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 10).rotateX(Math.PI / 2), brass);
  band.position.set(0, 0.012, -0.19);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.04, 8).rotateX(Math.PI / 2), brass);
  drum.position.set(0, 0.006, -0.02);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.045), grip);
  handle.position.set(0, -0.06, 0.065); handle.rotation.x = -0.35;
  const flash = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 8).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffd36b', transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
  flash.position.set(0, 0.012, -0.26); flash.visible = false;
  g.add(body, barrel, band, drum, handle, flash);
  g.userData = { flash, kick: 0, flashUntil: 0 };
  return g;
}
function animateGun(gun, t, dt) {
  const u = gun.userData;
  u.flash.visible = t < u.flashUntil;
  u.kick = Math.max(0, u.kick - dt * 9);
}

// ---------- Tir ----------
const raycaster = new THREE.Raycaster();
function hittables() {
  const list = targets.map((t) => t.face);
  if (board.group.visible) list.push(board.mesh);
  return list;
}
function castRay(origin, dir) {
  raycaster.set(origin, dir);
  raycaster.far = 300;
  return raycaster.intersectObjects(hittables(), false)[0] || null;
}

function shoot(origin, dir, gun, src) {
  audio.unlock();
  const t = now();
  const hit = castRay(origin, dir);
  const muzzle = gun.localToWorld(MUZZLE.clone());
  tracer(muzzle, hit ? hit.point : origin.clone().addScaledVector(dir, 60));
  gun.userData.kick = 1; gun.userData.flashUntil = t + 0.05;
  audio.shoot();
  buzz(src, 0.3, 25);
  if (state === 'play') shots++;
  if (!hit) {
    if (state === 'play') { if (combo >= 3) audio.comboLost(); combo = 0; }
    return;
  }
  if (hit.object === board.mesh) { if (t >= restartAt) startGame(); return; }
  hitTarget(hit.object.userData.target, hit.point, src);
}

function hitTarget(tg, point, src) {
  let pts = 250;
  if (!tg.gold) {
    const l = tg.face.worldToLocal(point.clone());
    const r = Math.hypot(l.x, l.y) / 0.5;
    pts = r < 0.2 ? 100 : r < 0.6 ? 50 : 25;
  }
  combo++; hits++;
  const mult = multiplier(), gain = pts * mult;
  score += gain;
  removeTarget(tg);
  burst(point, tg.gold ? GOLD_COLS : RED_COLS);
  popup(point, `+${gain}`, pts >= 100 ? C.gold : C.cream);
  audio.hit(pts, mult);
  buzz(src, pts >= 100 ? 1 : 0.6, pts >= 100 ? 90 : 50);
}

// ---------- Déroulement d'une partie ----------
function clearTargets(withBurst) {
  for (const tg of [...targets]) {
    if (withBurst) burst(tg.group.position, tg.gold ? GOLD_COLS : RED_COLS);
    removeTarget(tg);
  }
}

function startGame() {
  audio.unlock();
  clearTargets(false);
  score = 0; combo = 0; shots = 0; hits = 0; newRecord = false;
  state = 'count'; countStart = now(); lastBeep = COUNTDOWN + 1; hudKey = '';
  board.group.visible = false;
  hud.mesh.visible = true;
  $('menu').hidden = true;
}

function endGame() {
  state = 'over';
  clearTargets(true);
  newRecord = score > record;
  if (newRecord) {
    record = score;
    try { localStorage.setItem(RECORD_KEY, String(record)); } catch { /* stockage indisponible */ }
  }
  restartAt = now() + 1.5;
  audio.end(newRecord);
  hud.mesh.visible = false;
  drawBoard();
  board.group.visible = true;
  if (!renderer.xr.isPresenting) showMenu();
}

function backToMenu() {
  clearTargets(false);
  state = 'menu';
  hud.mesh.visible = false;
  board.group.visible = true;
  drawBoard();
}

function showMenu() {
  const res = $('result');
  if (state === 'over') {
    res.hidden = false;
    res.innerHTML = `<strong>${fmt(score)}</strong>Précision ${accuracy()} % · Record ${fmt(record)}${newRecord ? ' · <em>Nouveau record !</em>' : ''}`;
    $('lead').hidden = true;
    $('mouse').textContent = 'Rejouer sans casque';
  } else {
    res.hidden = true;
    $('lead').hidden = false;
    $('mouse').textContent = 'Jouer sans casque';
  }
  $('menu').hidden = false;
}

function update(t, dt) {
  let timeLeft = ROUND, countLeft = 0;
  if (state === 'count') {
    countLeft = COUNTDOWN - (t - countStart);
    if (countLeft <= 0) {
      state = 'play'; playStart = t; nextSpawn = t; hudKey = ''; lastBeep = 99;
      audio.go();
    } else if (Math.ceil(countLeft) < lastBeep) {
      lastBeep = Math.ceil(countLeft); audio.tick(false);
    }
  }
  if (state === 'play') {
    const elapsed = t - playStart, p = Math.min(1, elapsed / ROUND);
    timeLeft = ROUND - elapsed;
    if (timeLeft <= 0) endGame();
    else {
      const maxAlive = 2 + Math.floor(p * 4);
      if ((t >= nextSpawn || targets.length === 0) && targets.length < maxAlive) {
        spawnTarget(p);
        nextSpawn = t + lerp(1.0, 0.45, p);
      }
      const sec = Math.ceil(timeLeft);
      if (sec <= 5 && sec < lastBeep) { lastBeep = sec; audio.tick(true); }
    }
  }
  if (state === 'count' || state === 'play') drawHud(timeLeft, countLeft);

  updateTargets(t);
  updateBursts(t, dt);
  updateTracers(t);
  updatePopups(t);
}

// ---------- Manettes VR ----------
const controllers = [0, 1].map((i) => {
  const c = renderer.xr.getController(i);
  const gun = makeGun();
  c.add(gun);
  const laser = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({ color: '#ff6b3d', transparent: true, opacity: 0.55 }));
  laser.scale.z = 4;
  c.add(laser);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff6b3d', depthTest: false, fog: false }));
  dot.renderOrder = 6; dot.visible = false;
  scene.add(dot);
  c.userData = { gun, laser, dot, src: null };
  c.visible = false;
  c.addEventListener('connected', (e) => { c.userData.src = e.data; c.visible = e.data.targetRayMode === 'tracked-pointer'; });
  c.addEventListener('disconnected', () => { c.userData.src = null; c.visible = false; dot.visible = false; });
  c.addEventListener('selectstart', () => {
    if (!c.visible) return;
    const origin = c.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion()));
    shoot(origin, dir, gun, c.userData.src);
  });
  scene.add(c);
  return c;
});

const rayDir = new THREE.Vector3(), rayOrigin = new THREE.Vector3(), rayQuat = new THREE.Quaternion();
function updateControllers(t, dt) {
  for (const c of controllers) {
    const { gun, laser, dot } = c.userData;
    animateGun(gun, t, dt);
    gun.position.z = gun.userData.kick * 0.035;
    gun.rotation.x = gun.userData.kick * 0.25;
    if (!c.visible || !renderer.xr.isPresenting) { dot.visible = false; continue; }
    c.getWorldPosition(rayOrigin);
    rayDir.set(0, 0, -1).applyQuaternion(c.getWorldQuaternion(rayQuat));
    const hit = castRay(rayOrigin, rayDir);
    laser.scale.z = hit ? hit.distance : 4;
    dot.visible = !!hit;
    if (hit) { dot.position.copy(hit.point); dot.scale.setScalar(Math.max(1, hit.distance / 4)); }
  }
}

// ---------- Souris / doigt ----------
const deskGun = makeGun();
deskGun.scale.setScalar(1.15);
deskGun.position.set(0.17, -0.19, -0.38);
camera.add(deskGun);
const pointer = new THREE.Vector2(0, 0);
const canvas = renderer.domElement;
function setPointer(e) {
  const r = canvas.getBoundingClientRect();
  pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
}
canvas.addEventListener('pointermove', setPointer);
canvas.addEventListener('pointerdown', (e) => {
  if (renderer.xr.isPresenting) return;
  setPointer(e);
  raycaster.setFromCamera(pointer, camera);
  shoot(raycaster.ray.origin.clone(), raycaster.ray.direction.clone(), deskGun, null);
});

const aimBase = new THREE.Vector3(), aimPoint = new THREE.Vector3();
function updateDeskGun(t, dt) {
  animateGun(deskGun, t, dt);
  if (renderer.xr.isPresenting) return;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(hittables(), false)[0];
  aimPoint.copy(hit ? hit.point : raycaster.ray.at(30, tmp));
  deskGun.position.set(0.17, -0.19, -0.38 + deskGun.userData.kick * 0.05);
  deskGun.getWorldPosition(aimBase);
  deskGun.lookAt(aimBase.multiplyScalar(2).sub(aimPoint)); // l'avant du pistolet est -Z
  deskGun.rotateX(deskGun.userData.kick * 0.3);
}

$('mouse').addEventListener('click', () => { audio.unlock(); startGame(); });

// ---------- Entrée en VR ----------
async function setupVR() {
  const btn = $('vr'), note = $('vrnote');
  let ok = false;
  try { ok = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr'); } catch { ok = false; }
  if (!ok) {
    btn.disabled = true;
    note.textContent = 'Pas de casque VR détecté ici. Pour jouer en VR, ouvre cette page dans le navigateur du Meta Quest.';
    return;
  }
  btn.disabled = false;
  note.textContent = 'Casque détecté : clique sur « Entrer en VR », puis tire sur le panneau en bois avec la gâchette.';
  btn.addEventListener('click', async () => {
    audio.unlock();
    try {
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
      await renderer.xr.setSession(session);
    } catch (err) {
      note.textContent = `Impossible de lancer la VR : ${err && err.message ? err.message : err}`;
    }
  });
}
renderer.xr.addEventListener('sessionstart', () => {
  $('menu').hidden = true;
  deskGun.visible = false;
  backToMenu();
  updateMaxAngle();
});
renderer.xr.addEventListener('sessionend', () => {
  deskGun.visible = true;
  backToMenu();
  updateMaxAngle();
  showMenu();
});

// ---------- Démarrage ----------
window.addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  renderer.setSize(window.innerWidth, window.innerHeight);
  updateMaxAngle();
});

let last = now();
renderer.setAnimationLoop(() => {
  const t = now(), dt = Math.min(0.1, t - last);
  last = t;
  update(t, dt);
  scene.updateMatrixWorld();
  updateControllers(t, dt);
  updateDeskGun(t, dt);
  renderer.render(scene, camera);
});

updateMaxAngle();
drawBoard();
$('loading').remove();
setupVR();
// Redessine les panneaux une fois les polices chargées
Promise.race([
  Promise.all([document.fonts.load('64px Rye'), document.fonts.load('600 32px Rubik'), document.fonts.load('800 32px Rubik')]),
  new Promise((r) => setTimeout(r, 2500)),
]).then(() => { drawBoard(); hudKey = ''; popTex.clear(); }).catch(() => {});

// Petit accès pour les tests automatiques
window.__tir = {
  get state() { return state; },
  get score() { return score; },
  targetsOnScreen() {
    return targets.map((tg) => {
      const p = tg.group.getWorldPosition(new THREE.Vector3()).project(camera);
      return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
    });
  },
};
