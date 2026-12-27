// Personagens (modelos 3D animados) e veículos
import * as THREE from '../lib/three.module.min.js';
import * as SkeletonUtils from '../lib/jsm/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from '../lib/jsm/geometries/RoundedBoxGeometry.js';
import { H } from './world.js';

export const ASSETS = {}; // preenchido pelo carregador
export const MEN = ['carlos_casual', 'andre_casual', 'ethan_casual', 'leo_smart'];
export const WOMEN = ['emma_casual', 'hannah_casual', 'mei_casual', 'priya_casual'];
export const PEOPLE = MEN.concat(WOMEN);
const FACE = { Michelle: 0 };
let CLIPS = null;
function noEyes(clip) { const c = clip.clone(); c.tracks = c.tracks.filter((t) => !/Eye/.test(t.name)); return c; }
export function prepareClips() {
  const f = (arr, n) => (arr || []).find((a) => a.name.toLowerCase() === n.toLowerCase());
  const pack = (src) => { const an = src ? src.animations : []; return { idle: f(an, 'Idle'), walk: f(an, 'Walk'), run: f(an, 'Walk'), talk: f(an, 'Talk'), cheer: f(an, 'Cheer') }; };
  CLIPS = { m: pack(ASSETS.carlos_casual), f: pack(ASSETS.emma_casual) };
  const mi = ASSETS.Michelle ? ASSETS.Michelle.animations : [];
  CLIPS.Michelle = { idle: CLIPS.f.idle, walk: CLIPS.f.walk, run: CLIPS.f.walk, samba: f(mi, 'SambaDance') };
}
export class Human {
  constructor(scene, kind, tint, shadow) {
    this.kind = kind; this.root = new THREE.Group(); this.root.userData.human = this;
    const src = ASSETS[kind];
    this.model = SkeletonUtils.clone(src.scene);
    this.model.rotation.y = FACE[kind] || 0;
    this.gender = WOMEN.includes(kind) || kind === 'Michelle' ? 'f' : 'm';
    this.model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = !!shadow; o.frustumCulled = false;
        if (tint) { o.material = o.material.clone(); o.material.color.multiply(new THREE.Color(tint)); }
        if (o.material && o.material.map) o.material.map.anisotropy = 4;
      }
    });
    this.root.add(this.model); scene.add(this.root);
    this.mixer = new THREE.AnimationMixer(this.model); this.actions = {};
    for (const [k, clip] of Object.entries(kind === 'Michelle' ? CLIPS.Michelle : CLIPS[this.gender])) if (clip) this.actions[k] = this.mixer.clipAction(clip);
    if (this.actions.run) { this.actions.run = this.mixer.clipAction(this.actions.run.getClip().clone()); this.actions.run.timeScale = 2.1; }
    this.cur = null; this.play('idle', 0); if (this.actions.idle) this.actions.idle.time = Math.random() * 3; this.mixer.update(0.016); this.acc = 0; this.ry = 0;
    this.pos = this.root.position; this.yaw = 0; this.down = 0; this.vy = 0;
  }
  play(name, fade = 0.25) {
    const a = this.actions[name] || this.actions.idle; if (this.cur === a) return;
    a.reset().fadeIn(fade).play(); if (this.cur) this.cur.fadeOut(fade); this.cur = a; this.curName = name;
  }
  knock() { this.down = 0.001; if (this.cur) this.cur.paused = true; }
  update(dt, animate = true) {
    if (this.down > 0) { this.down += dt; const t = Math.min(1, this.down / 0.45); this.model.rotation.x = -t * Math.PI / 2; this.model.position.y = t * 0.25; }
    else if (animate === true) { this.mixer.update(this.acc + dt); this.acc = 0; }
    else { this.acc += dt; if (this.acc > 0.2) { this.mixer.update(this.acc); this.acc = 0; } }
    this.ry += (((this.yaw - this.ry + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 7);
    this.root.rotation.y = this.ry;
  }
  revive() { this.down = 0; this.model.rotation.x = 0; this.model.position.y = 0; if (this.cur) this.cur.paused = false; }
  dispose(scene) { scene.remove(this.root); }
}

// ---------- veículos ----------
const MAT = {}; export const ENV_MATS = [];
function mat(key, make) { if (!MAT[key]) { MAT[key] = make(); if (/^(p|glass|rim)/.test(key)) ENV_MATS.push(MAT[key]); } return MAT[key]; }
export const LIGHT_MATS = {
  head: new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff4d0', emissiveIntensity: 0.3 }),
  tail: new THREE.MeshStandardMaterial({ color: '#6a0000', emissive: '#ff1a1a', emissiveIntensity: 0.4 }),
  red: new THREE.MeshStandardMaterial({ color: '#550000', emissive: '#ff0000', emissiveIntensity: 0 }),
  blue: new THREE.MeshStandardMaterial({ color: '#000055', emissive: '#1a4dff', emissiveIntensity: 0 }),
};
const glass = () => mat('glass', () => new THREE.MeshStandardMaterial({ color: '#10161f', metalness: 0.9, roughness: 0.08 }));
const tire = () => mat('tire', () => new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.9 }));
const rim = () => mat('rim', () => new THREE.MeshStandardMaterial({ color: '#c8c8c8', metalness: 0.9, roughness: 0.25 }));
function paint(color, hq) {
  return mat('p' + color + hq, () => hq ? new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 }) : new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.35 }));
}
const GEO = {};
function geo(key, make) { return GEO[key] || (GEO[key] = make()); }

export const CAR_TYPES = {
  sedan: { L: 4.5, W: 1.85, Hb: 0.72, cab: 0.62, max: 44, acc: 11, colors: ['#c0c4c8', '#1d1f24', '#f2f2f2', '#7a1f1f', '#2c4a7a', '#4a4f55', '#9c8a6a'] },
  taxi: { L: 4.5, W: 1.85, Hb: 0.72, cab: 0.62, max: 42, acc: 10, colors: ['#ffd21f'], stripe: '#1f5fbf' },
  fusca: { L: 4.0, W: 1.6, Hb: 0.6, cab: 0.7, max: 34, acc: 7, round: true, colors: ['#7fb7be', '#e8d24a', '#c84b31', '#f2f2f2', '#5f8f4f'] },
  suv: { L: 4.8, W: 1.95, Hb: 0.95, cab: 0.75, max: 46, acc: 12, colors: ['#121417', '#f4f4f4', '#3a3f45', '#5a1010'] },
  pm: { L: 4.6, W: 1.88, Hb: 0.75, cab: 0.65, max: 52, acc: 14, colors: ['#f4f4f4'], stripe: '#1c3f94', police: true },
  bus: { L: 11.5, W: 2.55, Hb: 2.6, cab: 0.4, max: 26, acc: 5, colors: ['#e5e5e5'], stripe: '#e03a1e', bus: true },
};

export function makeCarMesh(type, color, hq) {
  const T = CAR_TYPES[type]; const g = new THREE.Group(); const p = paint(color, hq);
  const body = new THREE.Mesh(geo('body' + type, () => new RoundedBoxGeometry(T.W, T.Hb, T.L, 3, 0.22)), p); body.position.y = 0.42 + T.Hb / 2;
  g.add(body);
  if (T.bus) {
    const win = new THREE.Mesh(geo('buswin', () => new THREE.BoxGeometry(T.W + 0.02, 0.9, T.L - 1.2)), glass()); win.position.set(0, 2.1, 0.2); g.add(win);
  } else if (T.round) {
    const cab = new THREE.Mesh(geo('fcab', () => new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2)), glass()); cab.scale.set(T.W * 0.46, T.cab, T.L * 0.36); cab.position.set(0, 0.42 + T.Hb, -0.1); g.add(cab);
    const hood = new THREE.Mesh(geo('fhood', () => new THREE.SphereGeometry(1, 16, 10)), p); hood.scale.set(T.W * 0.48, 0.42, 1.0); hood.position.set(0, 0.85, 1.2); g.add(hood);
    const back = hood.clone(); back.position.z = -1.25; g.add(back);
  } else {
    const cab = new THREE.Mesh(geo('cab' + type, () => new RoundedBoxGeometry(T.W * 0.86, T.cab, T.L * 0.48, 3, 0.18)), glass()); cab.position.set(0, 0.42 + T.Hb + T.cab / 2 - 0.05, -0.25); g.add(cab);
    const roof = new THREE.Mesh(geo('roof' + type, () => new RoundedBoxGeometry(T.W * 0.84, 0.08, T.L * 0.4, 2, 0.04)), p); roof.position.set(0, 0.42 + T.Hb + T.cab - 0.05, -0.28); g.add(roof);
  }
  if (T.stripe) { const st = new THREE.Mesh(geo('stripe' + type, () => new THREE.BoxGeometry(T.W + 0.04, 0.18, T.L * 0.92)), mat('s' + T.stripe, () => new THREE.MeshStandardMaterial({ color: T.stripe, roughness: .5 }))); st.position.y = 0.42 + T.Hb * 0.55; g.add(st); }
  if (type === 'taxi') { const sign = new THREE.Mesh(geo('taxisign', () => new THREE.BoxGeometry(0.7, 0.22, 0.3)), mat('taxis', () => new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffee99', emissiveIntensity: 0.6 }))); sign.position.set(0, 0.42 + T.Hb + T.cab + 0.1, -0.3); g.add(sign); }
  const lights = {};
  if (T.police) {
    const bar = new THREE.Group(); const r = new THREE.Mesh(geo('lb', () => new THREE.BoxGeometry(0.55, 0.18, 0.3)), LIGHT_MATS.red); r.position.x = -0.3;
    const b = new THREE.Mesh(geo('lb', () => new THREE.BoxGeometry(0.55, 0.18, 0.3)), LIGHT_MATS.blue); b.position.x = 0.3; bar.add(r, b);
    bar.position.set(0, 0.42 + T.Hb + T.cab + 0.04, -0.3); g.add(bar); lights.bar = bar;
  }
  // faróis e lanternas
  const hl = geo('hl', () => new THREE.BoxGeometry(0.42, 0.16, 0.06));
  for (const sx of [-1, 1]) {
    const h = new THREE.Mesh(hl, LIGHT_MATS.head); h.position.set(sx * T.W * 0.33, 0.42 + T.Hb * 0.6, T.L / 2 + 0.01); g.add(h);
    const t = new THREE.Mesh(hl, LIGHT_MATS.tail); t.position.set(sx * T.W * 0.35, 0.42 + T.Hb * 0.6, -T.L / 2 - 0.01); g.add(t);
  }
  const wheels = [];
  const wr = T.bus ? 0.55 : 0.36;
  const wg = geo('wheel' + wr, () => new THREE.CylinderGeometry(wr, wr, 0.26, 16).rotateZ(Math.PI / 2));
  const rg = geo('rim' + wr, () => new THREE.CylinderGeometry(wr * 0.62, wr * 0.62, 0.28, 10).rotateZ(Math.PI / 2));
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const piv = new THREE.Group(); const w = new THREE.Mesh(wg, tire()); w.add(new THREE.Mesh(rg, rim()));
    piv.add(w); piv.position.set(sx * (T.W / 2 - 0.1), wr, sz * T.L * (T.bus ? 0.36 : 0.31)); g.add(piv); wheels.push({ piv, w, front: sz > 0 });
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = hq; } });
  return { group: g, wheels, lights };
}

export function makeFerrari(hq) {
  const src = ASSETS.ferrari; if (!src) return null;
  const g = src.scene.clone(true);
  const bodyM = hq ? new THREE.MeshPhysicalMaterial({ color: '#c8000a', metalness: 1, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.03 }) : new THREE.MeshStandardMaterial({ color: '#c8000a', metalness: .6, roughness: .3 });
  const det = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.5 });
  const gl = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: .25, roughness: 0, transmission: hq ? 1 : 0, transparent: !hq, opacity: hq ? 1 : 0.4 });
  const set = (n, m) => { const o = g.getObjectByName(n); if (o) o.material = m; };
  ENV_MATS.push(bodyM, det, gl); set('body', bodyM); ['rim_fl', 'rim_fr', 'rim_rr', 'rim_rl', 'trim'].forEach((n) => set(n, det)); set('glass', gl);
  g.traverse((o) => { if (o.isMesh) o.castShadow = hq; });
  const wheels = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].map((n) => g.getObjectByName(n)).filter(Boolean).map((w) => ({ piv: null, w, front: /f/.test(w.name.slice(-2, -1)), ferrari: true }));
  const holder = new THREE.Group(); holder.add(g);
  return { group: holder, wheels, lights: {} };
}

let CAR_ID = 0;
export class Car {
  constructor(scene, type, color, hq) {
    this.id = ++CAR_ID; this.type = type; this.T = CAR_TYPES[type === 'ferrari' ? 'sedan' : type];
    if (type === 'ferrari') { this.T = { ...CAR_TYPES.sedan, L: 4.6, W: 2.0, max: 68, acc: 20 }; }
    const m = type === 'ferrari' ? makeFerrari(hq) : makeCarMesh(type, color || pick(CAR_TYPES[type].colors), hq);
    this.mesh = m.group; this.wheels = m.wheels; this.lights = m.lights; scene.add(this.mesh);
    this.pos = this.mesh.position; this.yaw = 0; this.vyaw = 0; this.speed = 0; this.steer = 0; this.hp = 100;
    this.ai = 'parked'; this.r = Math.max(this.T.W, this.T.L) * 0.42; this.spin = 0; this.lean = 0; this.driver = false;
  }
  fwd() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  render(dt, t) {
    this.pos.y = H(this.pos.x, this.pos.z);
    const ty = this.yaw; this.vyaw += (((ty - this.vyaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 10);
    this.mesh.rotation.set(0, this.vyaw, 0);
    this.lean += ((-this.steer * Math.min(1, Math.abs(this.speed) / 25) * 0.06) - this.lean) * Math.min(1, dt * 6);
    this.mesh.rotation.z = this.lean;
    this.spin += this.speed * dt / 0.36;
    for (const w of this.wheels) {
      if (w.ferrari) { w.w.rotation.x = this.spin; }
      else { w.w.rotation.x = this.spin; if (w.front) w.piv.rotation.y = this.steer * 0.5; }
    }
    if (this.lights.bar) { const on = Math.floor(t * 6) % 2; this.lights.bar.children[0].material = on ? LIGHT_MATS.red : LIGHT_MATS.head; this.lights.bar.children[1].material = on ? LIGHT_MATS.head : LIGHT_MATS.blue; }
  }
  dispose(scene) { scene.remove(this.mesh); }
}
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
