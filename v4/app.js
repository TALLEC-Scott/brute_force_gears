/*
 * v4 — Password brute force as a real mechanical counter (three.js).
 *
 * Angle convention used throughout (matches mechanism.js):
 *   the main shaft runs along +X; around it, θ = 0 points at the viewer (+Z)
 *   and θ grows downwards across the front:  y = −r·sin θ,  z = r·cos θ.
 *   object.rotation.x = α maps θ → θ + α.
 */
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import * as M from './mechanism.js';

const TAU = Math.PI * 2;
const PSI = M.CONTACT_ANGLE; // where the transfer pinions touch the drums: up and slightly behind
const STEP_SECONDS = 0.45; // duration of one manual "Step"
const REAL_WORLD = [
  { rate: 10, label: 'Online login, rate-limited' },
  { rate: 1e4, label: 'Offline, bcrypt hashes, 1 GPU' },
  { rate: 1e11, label: 'Offline, MD5 hashes, 1 GPU' },
];

const $ = (id) => document.getElementById(id);
const ui = {
  password: $('passwordInput'), charset: $('charsetSelect'), warning: $('charsetWarning'),
  speed: $('speedRange'), speedValue: $('speedValue'),
  start: $('startButton'), step: $('stepButton'), reset: $('resetButton'),
  xray: $('xrayToggle'), explode: $('explodeToggle'), spin: $('spinToggle'),
  target: $('targetDisplay'), current: $('currentAttempt'), attempts: $('totalAttempts'),
  space: $('searchSpace'), status: $('status'), fill: $('progressFill'), percent: $('progressPercent'),
  rate: $('rateDisplay'), avg: $('avgTime'), worst: $('worstTime'), realWorld: $('realWorld'),
  stage: $('stage'), canvas: $('scene'), toast: $('toast'), mechanismNote: $('mechanismNote'),
};

/* ------------------------------------------------------------------------ */
/* Renderer, camera, lights                                                  */
/* ------------------------------------------------------------------------ */

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: ui.canvas, antialias: true, alpha: true });
} catch (err) {
  ui.stage.classList.add('no-webgl');
  ui.toast.textContent = 'This version needs WebGL, which your browser has turned off.';
  ui.toast.hidden = false;
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
const controls = new OrbitControls(camera, ui.canvas);
controls.enableDamping = true;
controls.minPolarAngle = 0.15;
controls.maxPolarAngle = Math.PI * 0.62;
controls.autoRotateSpeed = 0.6;

scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a2118, 0.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);

const MAT = {
  brass: new THREE.MeshStandardMaterial({ color: 0xc9a23a, metalness: 0.95, roughness: 0.32 }),
  carry: new THREE.MeshStandardMaterial({ color: 0xd2553a, metalness: 0.75, roughness: 0.35 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb8c0c8, metalness: 0.95, roughness: 0.25 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x2c3138, metalness: 0.6, roughness: 0.55 }),
  base: new THREE.MeshStandardMaterial({ color: 0x1b1e23, metalness: 0.2, roughness: 0.8 }),
  knob: new THREE.MeshStandardMaterial({ color: 0x7a2a1d, metalness: 0.1, roughness: 0.5 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x0e1217, transparent: true, opacity: 0.5, roughness: 0.12, metalness: 0, depthWrite: false }),
};

/* ------------------------------------------------------------------------ */
/* Geometry helpers                                                          */
/* ------------------------------------------------------------------------ */

/** θ-convention polar point → 2D shape point (shape is later turned to face ±X). */
const shapePoint = (theta, r) => new THREE.Vector2(r * Math.cos(theta - Math.PI), r * Math.sin(theta - Math.PI));

/** Extruded involute gear lying in the YZ plane, `depth` thick along X, centred on x = 0. */
function gearGeometry(N, m, depth, { phase = 0, only = null, hole = 0 } = {}) {
  const { pts } = M.gearOutline(N, m, { phase, only, flankSteps: N > 40 ? 4 : 6, rootSteps: N > 40 ? 2 : 4 });
  const shape = new THREE.Shape(pts.map(([a, r]) => shapePoint(a, r)));
  if (hole > 0) {
    const h = new THREE.Path();
    h.absarc(0, 0, hole, 0, TAU, true);
    shape.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 });
  g.translate(0, 0, -depth / 2);
  g.rotateY(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

/** Cylinder along X (CylinderGeometry is along Y). */
function rodGeometry(r, len, seg = 24) {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  g.rotateZ(-Math.PI / 2);
  return g;
}

/**
 * Character band for a drum. Character c is centred at θ = c·2π/b, upright
 * when it faces the viewer, and the next character sits just below it (so
 * advancing rolls it up into the window, like a real odometer).
 * Returns { sharp, blur } canvas textures; blur is a motion-smeared copy.
 */
function drumTextures(chars, arc, width) {
  const b = chars.length;
  const H = 192;
  const cell = Math.max(24, Math.round((H * arc) / width));
  const W = Math.min(8192, cell * b);
  const cw = W / b;

  const glyphs = document.createElement('canvas');
  glyphs.width = W; glyphs.height = H;
  const g = glyphs.getContext('2d');
  g.fillStyle = '#f4f1e8';
  g.font = `700 ${Math.round(Math.min(cw * 0.8, H * 0.9))}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let c = 0; c < b; c++) {
    // glyph right → canvas up (+X of the drum), glyph up → canvas left (top of the drum)
    g.setTransform(0, -1, 1, 0, (c + 0.5) * cw, H / 2);
    g.fillText(chars[c], 0, cw * 0.04);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);

  const paint = (smear) => {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#17191d';
    ctx.fillRect(0, 0, W, H);
    // thin dividers between characters
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let c = 0; c < b; c++) ctx.fillRect(c * cw, 0, 1, H);
    if (!smear) {
      ctx.drawImage(glyphs, 0, 0);
    } else {
      const n = 14;
      ctx.globalAlpha = 1.8 / n;
      for (let i = 0; i < n; i++) {
        const dx = (i / (n - 1) - 0.5) * cw * 1.6;
        for (const wrap of [-W, 0, W]) ctx.drawImage(glyphs, dx + wrap, 0);
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.offset.x = 0.5 / b; // centre character c on θ = c·2π/b
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  };
  return { sharp: paint(false), blur: paint(true) };
}

/* ------------------------------------------------------------------------ */
/* The machine                                                               */
/* ------------------------------------------------------------------------ */

let machine = null; // built from the current charset/length

function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material && !Object.values(MAT).includes(o.material)) {
      if (o.material.map) o.material.map.dispose();
      o.material.dispose();
    }
  });
}

function buildMachine(chars, length) {
  if (machine) {
    scene.remove(machine.root);
    disposeTree(machine.root);
  }
  machine = null;
  if (length === 0) return;

  const base = chars.length;
  const { T, s } = M.gearDesign(base);
  const Rd = Math.max(0.8, (base * 0.42) / TAU); // drum radius: ~0.42 of rim per character
  const arc = (TAU * Rd) / base;
  const w = 0.9; // drum width
  const g = 0.12; // gear face thickness
  const pad = 0.06;
  const pitchX = w + 2 * g + pad;
  const R = 1.0 * Rd; // main-gear pitch radius: just proud of the drum so the gearing is visible
  const m = (2 * R) / T; // module shared by every gear and pinion → they all mesh
  const rp = (m * s) / 2;
  const D = R + rp; // pinion shaft distance from the main shaft
  const pinY = -D * Math.sin(PSI);
  const pinZ = D * Math.cos(PSI);
  const pinLen = pitchX - w - 0.01;
  const axleR = Math.min(0.07, R * 0.25);

  const root = new THREE.Group();
  const xOf = (i, explode) => (i - (length - 1) / 2) * (pitchX + explode * 0.9);

  // Drums
  const { sharp, blur } = drumTextures(chars, arc, w);
  const drumGeo = new THREE.CylinderGeometry(Rd, Rd, w, Math.max(96, base * 6), 1, true);
  drumGeo.rotateZ(-Math.PI / 2);
  const blurGeo = drumGeo.clone().scale(1, 1.002, 1.002);
  const capGeo = new THREE.CircleGeometry(Rd, 96).rotateY(Math.PI / 2);
  const mainGeo = gearGeometry(T, m, g, { phase: PSI, hole: axleR });
  const carryGeo = gearGeometry(T, m, g * 0.92, { phase: PSI, only: M.carryTeeth(base), hole: axleR });

  const drums = [];
  for (let i = 0; i < length; i++) {
    const wheel = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ map: sharp, roughness: 0.55, metalness: 0.1, emissive: 0x2bd47a, emissiveIntensity: 0 });
    const smear = new THREE.MeshStandardMaterial({ map: blur, roughness: 0.55, metalness: 0.1, transparent: true, opacity: 0, depthWrite: false });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x3a3f47, metalness: 0.7, roughness: 0.4 });
    const drum = new THREE.Mesh(drumGeo, skin);
    const smearMesh = new THREE.Mesh(blurGeo, smear);
    const capL = new THREE.Mesh(capGeo, capMat); capL.position.x = -w / 2; capL.rotation.y = Math.PI;
    const capR = new THREE.Mesh(capGeo, capMat); capR.position.x = w / 2;
    const mainGear = new THREE.Mesh(mainGeo, MAT.brass); mainGear.position.x = -(w / 2 + g / 2);
    const carryGear = new THREE.Mesh(carryGeo, MAT.carry); carryGear.position.x = w / 2 + g / 2;
    for (const o of [drum, capL, capR, mainGear, carryGear]) { o.castShadow = true; o.receiveShadow = true; }
    smearMesh.renderOrder = 1;
    wheel.add(drum, smearMesh, capL, capR, mainGear, carryGear);
    root.add(wheel);
    drums.push({ wheel, skin, smear, capMat, prevAngle: 0, smearLevel: 0 });
  }

  // Transfer pinions: pinion i (i = −1 … length−2) drives drum i+1. Pinion −1 is the input.
  const pinGeo = gearGeometry(s, m, pinLen, { phase: M.pinionPhase(s), hole: 0 });
  const pinions = [];
  for (let i = -1; i < length - 1; i++) {
    const p = new THREE.Mesh(pinGeo, MAT.steel);
    p.castShadow = true;
    root.add(p);
    pinions.push(p);
  }

  // Shafts, frame, crank
  const shaft = new THREE.Mesh(rodGeometry(axleR * 0.8, 1), MAT.steel);
  const pinShaft = new THREE.Mesh(rodGeometry(Math.min(0.035, rp * 0.3), 1), MAT.steel);
  pinShaft.position.set(0, pinY, pinZ);
  const plateH = Math.max(R + m, pinY + rp + m) + Rd + 0.75;
  const plateGeo = new THREE.BoxGeometry(0.08, plateH, 2 * (R + m) + 0.4);
  const plateL = new THREE.Mesh(plateGeo, MAT.frame);
  const plateR = new THREE.Mesh(plateGeo, MAT.frame);
  for (const p of [plateL, plateR]) { p.position.y = -Rd - 0.5 + plateH / 2; p.position.z = -0.15 * Rd; p.castShadow = p.receiveShadow = true; }
  const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 2 * (R + m) + 1.2), MAT.base);
  baseMesh.position.y = -Rd - 0.55;
  baseMesh.receiveShadow = true;

  const crank = new THREE.Group();
  const armLen = Math.max(0.45, rp * 1.6);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, armLen, 0.1), MAT.frame);
  arm.position.y = armLen / 2;
  const handle = new THREE.Mesh(rodGeometry(0.06, 0.28), MAT.knob);
  handle.position.set(-0.14, armLen, 0);
  const hub = new THREE.Mesh(rodGeometry(0.08, 0.08), MAT.steel);
  crank.add(arm, handle, hub);
  crank.position.set(0, pinY, pinZ);

  // Smoked-glass cover with a slot: the characters in the slot are the current guess
  const zc = R + m + 0.1;
  const slotH = Math.min(arc, Rd * 0.9);
  const coverTop = R + m + 0.06;
  const coverBot = -Rd - 0.5;
  const upperH = coverTop - slotH / 2;
  const lowerH = -slotH / 2 - coverBot;
  const glassUp = new THREE.Mesh(new THREE.BoxGeometry(1, upperH, 0.02), MAT.glass);
  glassUp.position.set(0, slotH / 2 + upperH / 2, zc);
  const glassLow = new THREE.Mesh(new THREE.BoxGeometry(1, lowerH, 0.02), MAT.glass);
  glassLow.position.set(0, coverBot + lowerH / 2, zc);
  const barGeo = new THREE.BoxGeometry(1, 0.035, 0.05);
  const barUp = new THREE.Mesh(barGeo, MAT.brass); barUp.position.set(0, slotH / 2, zc);
  const barLow = new THREE.Mesh(barGeo, MAT.brass); barLow.position.set(0, -slotH / 2, zc);
  for (const o of [glassUp, glassLow]) o.renderOrder = 2;
  const cover = [glassUp, glassLow, barUp, barLow];

  root.add(shaft, pinShaft, plateL, plateR, baseMesh, crank, ...cover);
  scene.add(root);

  machine = {
    root, chars, base, length, Rd, w, g, pitchX, drums, pinions, shaft, pinShaft, plateL, plateR,
    baseMesh, crank, cover, xOf, pinY, pinZ, top: Math.max(R + m, pinY + rp + m), bottom: -Rd - 0.6, explode: ui.explode.checked ? 1 : 0, xray: -1,
  };
  layout(true);
  frameCamera();
}

/** Positions that depend on the exploded-view factor. */
function layout(force = false) {
  const k = machine;
  const want = ui.explode.checked ? 1 : 0;
  if (!force && Math.abs(k.explode - want) < 1e-3) return;
  k.explode += force ? 0 : (want - k.explode) * 0.15;
  if (force || Math.abs(k.explode - want) < 1e-3) k.explode = want;
  const e = k.explode;
  for (let i = 0; i < k.length; i++) k.drums[i].wheel.position.x = k.xOf(i, e);
  k.pinions.forEach((p, j) => {
    const i = j - 1;
    p.position.set((k.xOf(i, e) + k.xOf(i + 1, e)) / 2, k.pinY + e * 0.5, k.pinZ);
  });
  const { left, right, span, mid } = extent(e);
  k.plateL.position.x = left; k.plateR.position.x = right;
  for (const o of [k.shaft, k.baseMesh, ...k.cover]) { o.position.x = mid; o.scale.x = span + 0.08; }
  k.baseMesh.scale.x = span + 0.7;
  k.pinShaft.position.x = mid; k.pinShaft.scale.x = span;
  k.pinShaft.position.y = k.pinY + e * 0.5;
  k.crank.position.x = left - 0.1;
  k.crank.position.y = k.pinShaft.position.y;
  k.span = span;
}

function extent(e) {
  const k = machine;
  const left = k.xOf(-1, e) + k.w / 2 - 0.12;
  const right = k.xOf(k.length - 1, e) + k.w / 2 + k.g + 0.16;
  return { left, right, span: right - left, mid: (left + right) / 2 };
}

function frameCamera() {
  const k = machine;
  const { span } = extent(ui.explode.checked ? 1 : 0);
  const rect = ui.stage.getBoundingClientRect();
  const aspect = Math.max(0.3, rect.width / Math.max(1, rect.height));
  const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
  const halfW = span / 2 + 0.7;
  const halfH = (k.top - k.bottom) / 2 + 0.35;
  const dist = Math.max(halfW / (Math.tan(halfFov) * aspect), halfH / Math.tan(halfFov)) * 1.25;
  const dir = new THREE.Vector3(0.08, 0.36, 1).normalize();
  controls.target.set(0, (k.top + k.bottom) / 2, 0);
  camera.position.copy(controls.target).addScaledVector(dir, dist);
  controls.minDistance = dist * 0.3;
  controls.maxDistance = dist * 2.5;
  sun.position.set(-dist * 0.3, dist * 0.8, dist * 0.6);
  const sc = sun.shadow.camera;
  sc.left = -halfW - 1; sc.right = halfW + 1; sc.top = halfH + 2; sc.bottom = -halfH - 2;
  sc.near = 0.1; sc.far = dist * 3;
  sc.updateProjectionMatrix();
  controls.update();
}

/* ------------------------------------------------------------------------ */
/* Counter state                                                             */
/* ------------------------------------------------------------------------ */

const state = {
  chars: [], target: '', targetIdx: 0n, total: 0n,
  N: 0n, f: 0, rate: 4, running: false, found: false, queued: 0, flash: 0,
};

function configure() {
  const set = M.CHARSETS[ui.charset.value];
  const raw = ui.password.value.toUpperCase();
  const clean = Array.from(raw).filter((c) => set.chars.includes(c)).join('').slice(0, 10);
  if (clean !== ui.password.value) ui.password.value = clean;
  ui.warning.hidden = clean.length === raw.length;
  ui.warning.textContent = `Characters outside ${set.label} were removed.`;

  state.chars = set.chars;
  state.target = clean;
  state.targetIdx = clean ? M.targetIndex(clean, set.chars) : 0n;
  state.total = BigInt(set.chars.length) ** BigInt(clean.length);
  resetCounter();
  buildMachine(set.chars, clean.length);
  renderMechanismNote();
  renderRealWorld();
}

function resetCounter() {
  state.N = 0n; state.f = 0; state.running = false; state.found = false; state.queued = 0; state.flash = 0;
  ui.toast.hidden = true;
  if (machine) machine.drums.forEach((d) => (d.prevAngle = 0));
  updateButtons();
}

function updateButtons() {
  const empty = state.target.length === 0;
  ui.start.textContent = state.found ? 'Done' : state.running ? 'Pause' : state.N > 0n || state.f > 0 ? 'Resume' : 'Start';
  ui.start.disabled = empty || state.found;
  ui.step.disabled = empty || state.found || state.running;
  ui.status.textContent = empty ? 'Enter a password' : state.found ? 'Cracked' : state.running ? 'Running' : state.N > 0n ? 'Paused' : 'Idle';
  ui.status.dataset.state = state.found ? 'found' : state.running ? 'running' : 'idle';
}

function checkFound() {
  if (state.N === state.targetIdx && state.f === 0 && !state.found && state.target) {
    state.found = true; state.running = false; state.queued = 0; state.flash = 1;
    ui.toast.textContent = `Cracked “${state.target}” on attempt #${M.formatCount(state.N + 1n)} of ${M.formatCount(state.total)}`;
    ui.toast.hidden = false;
    updateButtons();
  }
}

/** Turn the input crank by `amount` attempts (may be fractional). */
function advance(amount) {
  const t = state.f + amount;
  const whole = Math.floor(t);
  let N = state.N + BigInt(whole);
  let f = t - whole;
  if (N >= state.targetIdx) { N = state.targetIdx; f = 0; }
  state.N = N; state.f = f;
  checkFound();
}

function toggleRun() {
  if (state.found || !state.target) return;
  state.running = !state.running;
  state.queued = 0;
  updateButtons();
  checkFound(); // target may be the very first candidate
}

function stepOnce() {
  if (state.found || state.running || !state.target) return;
  state.queued = Math.min(state.queued + 1, 50);
  checkFound();
}

/* ------------------------------------------------------------------------ */
/* Dashboard                                                                 */
/* ------------------------------------------------------------------------ */

function renderDashboard() {
  const L = state.target.length;
  ui.target.textContent = state.target || '–';
  ui.current.textContent = L ? M.candidate(state.N, state.chars, L) : '–';
  ui.attempts.textContent = M.formatCount(state.N);
  ui.space.textContent = L ? `${M.formatCount(state.total)}  (${state.chars.length}${supNum(L)})` : '–';
  const p = state.total > 0n ? Number((state.N * 1000000n) / state.total) / 10000 : 0;
  ui.fill.style.width = `${p}%`;
  ui.percent.textContent = p >= 1 || p === 0 ? `${Math.floor(p)}%` : `${p.toFixed(p < 0.01 ? 4 : 2)}%`;
  ui.rate.textContent = M.formatRate(state.rate);
  const total = Number(state.total);
  ui.avg.textContent = L ? M.formatDuration(total / 2 / state.rate) : '–';
  ui.worst.textContent = L ? M.formatDuration(total / state.rate) : '–';
}

const supNum = (n) => String(n).split('').map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('');

function renderRealWorld() {
  const total = Number(state.total);
  ui.realWorld.replaceChildren(...REAL_WORLD.map(({ rate, label }) => {
    const tr = document.createElement('tr');
    const a = document.createElement('td'); a.textContent = label;
    const b = document.createElement('td'); b.textContent = `≈ ${M.formatRate(rate)}`;
    const c = document.createElement('td'); c.textContent = state.target ? M.formatDuration(total / rate) : '–';
    tr.append(a, b, c);
    return tr;
  }));
}

function renderMechanismNote() {
  const b = state.chars.length;
  const L = state.target.length;
  const { T, s } = M.gearDesign(b);
  if (!L) { ui.mechanismNote.textContent = ''; return; }
  const last = L > 1 ? `The last drum turns once every ${M.formatCount(BigInt(b) ** BigInt(L))} attempts.` : '';
  ui.mechanismNote.textContent =
    `This charset uses ${T}-tooth drum gears and ${s}-tooth transfer pinions. ` +
    `Each drum carries all ${b} characters and moves one character for every full turn of the drum to its left. ${last}`;
}

/* ------------------------------------------------------------------------ */
/* Frame loop                                                                */
/* ------------------------------------------------------------------------ */

function updateMachine(dt) {
  const k = machine;
  if (!k) return;
  layout();

  const pos = M.drumPositions(state.N, state.f, k.base, k.length);
  const xrayWanted = ui.xray.checked ? 1 : 0;
  k.xray = k.xray < 0 ? xrayWanted : k.xray + (xrayWanted - k.xray) * 0.15;
  const drumOpacity = 1 - 0.82 * k.xray;
  MAT.glass.opacity = 0.5 * (1 - 0.75 * k.xray);
  state.flash = Math.max(0, state.flash - dt * 0.6);

  pos.forEach((p, i) => {
    const d = k.drums[i];
    const a = M.drumAngle(p, k.base);
    d.wheel.rotation.x = a;
    // angular speed this frame → motion-blur cross-fade (prevents the stroboscopic look)
    let da = Math.abs(a - d.prevAngle);
    da = Math.min(da, TAU - da);
    d.prevAngle = a;
    const target = THREE.MathUtils.smoothstep(da, 0.12, 0.45);
    d.smearLevel += (target - d.smearLevel) * Math.min(1, dt * 12);
    d.smear.opacity = d.smearLevel * drumOpacity;
    const transparent = k.xray > 0.01;
    for (const mat of [d.skin, d.capMat]) {
      if (mat.transparent !== transparent) { mat.transparent = transparent; mat.needsUpdate = true; }
      mat.opacity = drumOpacity;
      mat.depthWrite = !transparent;
    }
    d.skin.emissiveIntensity = state.found ? 0.15 + 0.5 * state.flash : 0;
  });

  // pinion j−1 drives drum j; the input pinion (j = 0) follows drum 0
  k.pinions.forEach((pin, j) => { pin.rotation.x = M.pinionAngle(pos[j], k.base); });
  k.crank.rotation.x = k.pinions[0].rotation.x;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (state.target && !state.found) {
    if (state.running) advance(state.rate * dt);
    else if (state.queued > 0) {
      // manual steps: ease the crank through exactly one attempt each
      state.f += dt / STEP_SECONDS;
      if (state.f >= 1) {
        state.f = 0;
        state.N += 1n;
        state.queued -= 1;
        checkFound();
      }
      updateButtons();
    }
  }
  updateMachine(dt);
  renderDashboard();
  controls.autoRotate = ui.spin.checked;
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function resize() {
  const { width, height } = ui.stage.getBoundingClientRect();
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
}

/* ------------------------------------------------------------------------ */
/* Wiring                                                                    */
/* ------------------------------------------------------------------------ */

function onSpeed() {
  state.rate = 10 ** (Number(ui.speed.value) / 10);
  ui.speedValue.textContent = M.formatRate(state.rate);
}

ui.password.addEventListener('input', configure);
ui.charset.addEventListener('change', configure);
ui.speed.addEventListener('input', onSpeed);
ui.start.addEventListener('click', toggleRun);
ui.step.addEventListener('click', stepOnce);
ui.explode.addEventListener('change', () => machine && frameCamera());
ui.reset.addEventListener('click', () => { resetCounter(); if (machine) frameCamera(); });
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type === 'text') return;
  if (e.target instanceof HTMLSelectElement) return;
  if (e.code === 'Space') { e.preventDefault(); toggleRun(); }
  if (e.code === 'ArrowRight' && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); stepOnce(); }
});
new ResizeObserver(() => { resize(); if (machine && !controls.autoRotate) frameCamera(); }).observe(ui.stage);
if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) ui.spin.checked = false;

onSpeed();
resize();
configure();
requestAnimationFrame(frame);

// for automated checks / curious visitors
window.bruteForceGears = { state, advance, toggleRun, stepOnce, configure, camera, controls };
