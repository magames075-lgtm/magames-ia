// VIDA LOKA RJ — mundo aberto no navegador (Three.js). Feito por MaGames.
import * as THREE from './lib/three.module.min.js';
import { GLTFLoader } from './lib/jsm/GLTFLoader.js';
import { DRACOLoader } from './lib/jsm/DRACOLoader.js';
import { Sky } from './lib/jsm/Sky.js';
import { EffectComposer } from './lib/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './lib/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './lib/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './lib/jsm/postprocessing/OutputPass.js';
import * as WD from './js/world.js';
import { ASSETS, prepareClips, Human, Car, CAR_TYPES, LIGHT_MATS, ENV_MATS, MEN, WOMEN, PEOPLE } from './js/entities.js';
import { Audio } from './js/audio.js';

const { XS, ZS, LANE, WALK, H, POI, collide } = WD;
const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const QUALS = {
  baixo: { low: true, pr: Math.min(window.devicePixelRatio || 1, 1.75), shadow: false, bloom: false, peds: 16, traffic: 10, favela: 230, trees: 260, cops: 3, aa: true, fog: 0.0016 },
  alto: { low: false, pr: Math.min(window.devicePixelRatio || 1, 2), shadow: true, bloom: true, peds: 30, traffic: 20, favela: 460, trees: 650, cops: 5, aa: true, fog: 0.0011 },
};
let qKey = localStorage.getItem('rv_q') || (isTouch ? 'baixo' : 'alto'); if (!QUALS[qKey]) qKey = 'baixo';
const Q = QUALS[qKey]; $('qLbl').textContent = qKey === 'alto' ? 'Alto' : 'Leve';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapA = (a) => ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);
const pickR = (a) => a[Math.floor(Math.random() * a.length)];

// ---------- renderização ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: 'high-performance' });
renderer.setPixelRatio(Q.pr); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = Q.shadow; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xc9dcea, Q.fog);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 4200);
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6b5a40, 0.7); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d8, 2.0); sun.castShadow = Q.shadow;
if (Q.shadow) { sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -75; sc.right = 75; sc.top = 75; sc.bottom = -75; sc.near = 10; sc.far = 420; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; }
scene.add(sun, sun.target);
const sky = new Sky(); sky.scale.setScalar(3800); scene.add(sky);
const skyU = sky.material.uniforms; skyU.turbidity.value = 3.5; skyU.rayleigh.value = 2.2; skyU.mieCoefficient.value = 0.005; skyU.mieDirectionalG.value = 0.82;
const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null; const skyScene = new THREE.Scene();
function updateEnv() { scene.remove(sky); skyScene.add(sky); const rt = pmrem.fromScene(skyScene, 0, 1, 5000); skyScene.remove(sky); scene.add(sky); const old = envRT; envRT = rt; const list = ENV_MATS.concat(W ? [W.water.material] : []); for (const m of list) { const first = !m.envMap; m.envMap = rt.texture; m.envMapIntensity = m === (W && W.water.material) ? 0.8 : 0.45; if (first) m.needsUpdate = true; } if (old) old.dispose(); }
let composer = null, bloom = null;
if (Q.bloom) {
  composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.35, 0.45, 0.92); composer.addPass(bloom); composer.addPass(new OutputPass());
}
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); if (composer) composer.setSize(innerWidth, innerHeight); });

// ---------- carreiras ----------
const CAREERS = {
  cidadao: { nome: 'Cidadão comum', icon: '🧢', desc: 'Motorista de app, entregador, empreendedor. Vida honesta… ou quase.', ranks: ['Desempregado', 'Entregador', 'Motorista de app', 'Microempreendedor', 'Empresário', 'Magnata da Orla'], gun: false, start: 'Praça XV', car: 'fusca', tipos: ['corrida', 'entrega', 'corrida', 'ir'] },
  policial: { nome: 'Policial', icon: '👮', desc: 'Patrulhe, persiga suspeitos e suba na corporação. A corregedoria está de olho.', ranks: ['Recruta', 'Soldado', 'Cabo', 'Sargento', 'Tenente', 'Capitão', 'Coronel', 'Comandante-Geral'], gun: true, start: 'Delegacia', car: 'pm', tipos: ['perseguir', 'patrulha', 'perseguir', 'ir'] },
  politico: { nome: 'Político', icon: '🎤', desc: 'Discursos, votos, alianças e propinas. De vereador a presidente.', ranks: ['Cabo eleitoral', 'Vereador', 'Deputado estadual', 'Deputado federal', 'Prefeito', 'Governador', 'Senador', 'Presidente da República'], gun: false, start: 'Prefeitura', car: 'suv', tipos: ['discurso', 'propina', 'discurso', 'ir'] },
  milicia: { nome: 'Miliciano', icon: '🕶️', desc: 'Cobre “taxas”, domine territórios e fuja da polícia.', ranks: ['Olheiro', 'Cobrador', 'Braço direito', 'Chefe de área', 'Dono da Zona Oeste'], gun: true, start: 'Galpão da Zona Oeste', car: 'suv', tipos: ['cobrar', 'dominar', 'entrega', 'fuga'] },
  faccao: { nome: 'Facção do Morro', icon: '🔥', desc: 'Suba na hierarquia do morro, segure a área e escape das operações.', ranks: ['Fogueteiro', 'Soldado', 'Gerente', 'Frente', 'Dono do Morro'], gun: true, start: 'QG do Morro', car: 'sedan', tipos: ['entrega', 'dominar', 'fuga', 'entrega'] },
};
const C = () => CAREERS[S.career];
function defaultState() { return { name: 'Zé', gender: 'm', career: 'cidadao', xp: { cidadao: 0, policial: 0, politico: 0, milicia: 0, faccao: 0 }, money: 300, hp: 100, time: 9.5, story: [], investig: 0, votos: 0, done: 0, wanted: 0, voice: true, radio: 0, pos: null }; }
let S = defaultState();
const rankIdx = (c = S.career) => Math.floor(Math.sqrt((S.xp[c] || 0) / 120));
function rankName(c = S.career) { const r = CAREERS[c].ranks; const i = rankIdx(c); return i < r.length ? r[i] : `${r[r.length - 1]} (lenda nv. ${i - r.length + 2})`; }

// ---------- estado do jogo ----------
let W = null, running = false, paused = false, gtime = 0;
const P = { h: null, pos: new THREE.Vector3(), yaw: 0, vy: 0, car: null, atkCD: 0, speed: 0, bustT: 0, ground: 0 };
const cars = [], peds = [], dancers = [];
let camYaw = 0, camPitch = 0.22, lastLook = 0, shake = 0;
let M = null, nextMissionAt = 0, lostT = 0, envT = 0, saveT = 0, narrBusy = false;

// ---------- entrada ----------
const K = {}; const IN = { mx: 0, mz: 0, run: false, brake: false, atk: false, act: false, jump: false };
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
  K[e.code] = true;
  if (e.code === 'KeyE' || e.code === 'KeyF') IN.act = true;
  if (e.code === 'Space') { IN.jump = true; e.preventDefault(); }
  if (e.code === 'KeyR') cycleRadio();
  if (e.code === 'KeyH' && P.car) Audio.horn();
  if (e.code === 'Tab' || e.code === 'Escape') { e.preventDefault(); togglePhone(); }
});
addEventListener('keyup', (e) => { K[e.code] = false; });
let mouseDown = false;
canvas.addEventListener('mousedown', (e) => { if (!running || isTouch) return; if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.(); else if (e.button === 0) mouseDown = true; });
addEventListener('mouseup', () => { mouseDown = false; });
addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { camYaw -= e.movementX * 0.0028; camPitch = clamp(camPitch + e.movementY * 0.002, -0.35, 1.1); lastLook = gtime; } });
// toque
const joy = { id: null, x: 0, y: 0, bx: 0, by: 0 }; const look = { id: null, x: 0, y: 0 };
if (isTouch) {
  $('touch').classList.remove('hide');
  const jz = $('joy'), jb = $('joyBase'), jk = $('joyKnob');
  jz.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; joy.id = t.identifier; joy.bx = t.clientX; joy.by = t.clientY; jb.style.display = 'block'; jb.style.left = (t.clientX - 60) + 'px'; jb.style.top = (t.clientY - 60 - (innerHeight * 0.4)) + 'px'; e.preventDefault(); }, { passive: false });
  jz.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === joy.id) { let dx = t.clientX - joy.bx, dy = t.clientY - joy.by; const m = Math.hypot(dx, dy); if (m > 50) { dx *= 50 / m; dy *= 50 / m; } joy.x = dx / 50; joy.y = dy / 50; jk.style.left = (33 + dx) + 'px'; jk.style.top = (33 + dy) + 'px'; } e.preventDefault(); }, { passive: false });
  const jEnd = (e) => { for (const t of e.changedTouches) if (t.identifier === joy.id) { joy.id = null; joy.x = joy.y = 0; jb.style.display = 'none'; jk.style.left = jk.style.top = '33px'; } };
  jz.addEventListener('touchend', jEnd); jz.addEventListener('touchcancel', jEnd);
  const lz = $('look');
  lz.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; look.id = t.identifier; look.x = t.clientX; look.y = t.clientY; }, { passive: true });
  lz.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === look.id) { camYaw -= (t.clientX - look.x) * 0.006; camPitch = clamp(camPitch + (t.clientY - look.y) * 0.004, -0.35, 1.1); look.x = t.clientX; look.y = t.clientY; lastLook = gtime; } e.preventDefault(); }, { passive: false });
  lz.addEventListener('touchend', (e) => { for (const t of e.changedTouches) if (t.identifier === look.id) look.id = null; });
  const hold = (id, key) => { const b = $(id); b.addEventListener('touchstart', (e) => { IN[key] = true; if (key === 'act') IN.act = true; if (key === 'jump') IN.jump = true; b.classList.add('on'); e.preventDefault(); }, { passive: false }); b.addEventListener('touchend', (e) => { if (key !== 'act' && key !== 'jump') IN[key] = false; b.classList.remove('on'); e.preventDefault(); }, { passive: false }); };
  hold('bAct', 'act'); hold('bAtk', 'atk'); hold('bRun', 'run'); hold('bBrk', 'brake'); hold('bJmp', 'jump');
}
function readInput() {
  let mx = 0, mz = 0;
  if (K.KeyW || K.ArrowUp) mz += 1; if (K.KeyS || K.ArrowDown) mz -= 1; if (K.KeyD || K.ArrowRight) mx += 1; if (K.KeyA || K.ArrowLeft) mx -= 1;
  if (joy.id !== null) { mx += joy.x; mz -= joy.y; }
  IN.mx = clamp(mx, -1, 1); IN.mz = clamp(mz, -1, 1);
  IN.runK = K.ShiftLeft || K.ShiftRight; IN.atkK = mouseDown || K.KeyJ; IN.brakeK = K.Space;
}

// ---------- interface ----------
const toastEl = $('toast'), subEl = $('sub'); let toastT = 0, subT = 0;
function toast(t, color = '#ffd23a', dur = 2.6) { toastEl.textContent = t; toastEl.style.color = color; toastEl.style.opacity = 1; toastT = dur; }
function sub(t, dur = 5) { subEl.textContent = t; subEl.style.opacity = 1; subT = dur; }
function speak(t) {
  if (!S.voice || !window.speechSynthesis || !t) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'pt-BR'; const v = speechSynthesis.getVoices().find((x) => /pt(-|_)BR/i.test(x.lang)); if (v) u.voice = v; u.rate = 1.05; speechSynthesis.speak(u); } catch (e) { }
}
function setMissionUI(title, text) { $('mTitle').textContent = title; $('mText').textContent = text; }
function hint(t) { const h = $('hint'); if (t) { h.textContent = t; h.classList.remove('hide'); } else h.classList.add('hide'); }
let choiceEl = null;
function choice(text, opts) {
  paused = true; if (document.pointerLockElement) document.exitPointerLock();
  choiceEl = document.createElement('div'); choiceEl.className = 'scr glass'; choiceEl.style.zIndex = 30;
  const p = document.createElement('div'); p.style.cssText = 'max-width:560px;font-size:18px;text-align:center;margin-bottom:14px;line-height:1.4'; p.textContent = text; choiceEl.appendChild(p);
  opts.forEach(([label, fn], i) => { const b = document.createElement('button'); b.className = 'mb' + (i ? ' alt' : ''); b.textContent = label; b.onclick = () => { choiceEl.remove(); choiceEl = null; paused = false; fn(); }; choiceEl.appendChild(b); });
  document.body.appendChild(choiceEl);
}
const cross = document.createElement('div'); cross.style.cssText = 'position:fixed;left:50%;top:46%;width:22px;height:22px;margin:-11px;border:2px solid #fffa;border-radius:50%;pointer-events:none;display:none;z-index:5'; document.body.appendChild(cross);

// ---------- dinheiro, procurado ----------
function addMoney(v) { S.money = Math.max(0, Math.round(S.money + v)); if (v > 0) Audio.cash(); }
function addWanted(n, reason) {
  const before = S.wanted; S.wanted = clamp(S.wanted + n, 0, 5); lostT = 0;
  if (S.wanted > before) { toast('★'.repeat(S.wanted) + (reason ? '  ' + reason : ''), '#ffd23a', 2); }
}
function crimeAgainst(target) {
  if (S.career === 'policial' && target && target.suspect) return;
  addWanted(1, S.career === 'policial' ? 'Corregedoria!' : 'Agressão');
}

// ---------- marcador de missão ----------
const marker = new THREE.Group();
const beamM = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 90, 20, 1, true), beamM); beam.position.y = 45;
const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.25, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffd23a })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.3;
marker.add(beam, ring); marker.visible = false; scene.add(marker);

// ---------- carregamento ----------
async function load() {
  const loader = new GLTFLoader(); const draco = new DRACOLoader(); draco.setDecoderPath('lib/draco/'); loader.setDRACOLoader(draco); const files = [['Michelle', 'models/Michelle.glb'], ['ferrari', 'models/ferrari.glb']].concat(PEOPLE.map((p) => [p, 'models/people/' + p + '.glb']));
  const prog = {}; const upd = () => { const v = Object.values(prog); $('lb').style.width = (v.reduce((a, b) => a + b, 0) / files.length * 80) + '%'; };
  await Promise.all(files.map(([k, url]) => new Promise((res) => {
    loader.load(url, (g) => { ASSETS[k] = g; prog[k] = 1; upd(); res(); }, (e) => { if (e.total) { prog[k] = e.loaded / e.total; upd(); } }, (err) => { console.warn('falhou', url, err); prog[k] = 1; res(); });
  })));
  $('lt').textContent = 'Montando o Rio…'; await new Promise((r) => setTimeout(r, 30));
  prepareClips();
  const T = WD.makeTextures(); W = WD.buildWorld(scene, Q, T);
  $('lb').style.width = '92%'; await new Promise((r) => setTimeout(r, 30));
  buildMinimap();
  for (let i = 0; i < Q.traffic; i++) { const tp = i < 2 ? 'pm' : i < 4 ? 'taxi' : i === 5 ? 'bus' : pickR(['sedan', 'sedan', 'taxi', 'fusca', 'suv']); const c = new Car(scene, tp, null, !Q.low); c.ai = 'traffic'; c.driver = true; c.cruise = tp === 'bus' ? 10 : rand(11, 16); spawnOnLane(c, 0, 99999); cars.push(c); }
  const fer = new Car(scene, ASSETS.ferrari ? 'ferrari' : 'suv', null, !Q.low); fer.pos.set(300, 0, 166.5); fer.yaw = fer.vyaw = Math.PI / 2; cars.push(fer);
  [[-40, 166.5, 'sedan'], [120, 166.5, 'suv'], [-250, -86.5, 'fusca'], [260, 6.5, 'sedan']].forEach(([x, z, t]) => { const c = new Car(scene, t, null, !Q.low); c.pos.set(x, 0, z); c.yaw = c.vyaw = Math.PI / 2; cars.push(c); });
  for (let i = 0; i < Q.peds; i++) peds.push(makePed());
  const rs = POI['Roda de Samba'];
  for (let i = 0; i < 3; i++) { const d = new Human(scene, 'Michelle', ['#ffffff', '#ffe0f0', '#e0f0ff'][i], Q.shadow); d.pos.set(rs.x + Math.cos(i * 2.1) * 3, 0, rs.z + Math.sin(i * 2.1) * 3); d.yaw = Math.atan2(rs.x - d.pos.x, rs.z - d.pos.z); d.play('samba', 0); d.actions.samba && (d.actions.samba.time = i * 1.3); dancers.push(d); }
  setTime(9.5); updateEnv();
  $('lb').style.width = '100%';
  renderer.compile(scene, camera);
  $('sLoad').classList.add('hide'); $('sMenu').classList.remove('hide');
  $('bCont').style.display = localStorage.getItem('rv_save') ? '' : 'none';
  camera.position.set(-120, 60, 320); camera.lookAt(0, 30, 0);
  requestAnimationFrame(loop);
}

// ---------- pedestres ----------
function corner(i, j, a, b) { return new THREE.Vector3(XS[i] + a * WALK, 0, ZS[j] + b * WALK); }
function makePed() {
  const kind = pickR(PEOPLE.filter((k) => ASSETS[k]));
  const h = new Human(scene, kind, null, Q.shadow && !Q.low);
  const p = { h, n: null, tgt: null, state: 'walk', t: 0, sp: rand(1.2, 1.5) };
  placePed(p, true); return p;
}
function placePed(p, anywhere) {
  for (let k = 0; k < 40; k++) {
    const n = { i: Math.floor(Math.random() * XS.length), j: Math.floor(Math.random() * ZS.length), a: Math.random() < .5 ? -1 : 1, b: Math.random() < .5 ? -1 : 1 };
    const c = corner(n.i, n.j, n.a, n.b); const d = P.h ? d2(c, P.pos) : 0;
    if (anywhere && !P.h) { p.n = n; break; }
    if (d > 45 && d < 150) { p.n = n; break; }
  }
  if (!p.n) { const ci = clamp(Math.round((P.pos.x - XS[0]) / 80) + Math.floor(rand(-1, 2)), 0, XS.length - 1), cj = clamp(Math.round((P.pos.z - ZS[0]) / 80) + Math.floor(rand(-1, 2)), 0, ZS.length - 1); p.n = { i: ci, j: cj, a: Math.random() < .5 ? -1 : 1, b: Math.random() < .5 ? -1 : 1 }; }
  p.h.pos.copy(corner(p.n.i, p.n.j, p.n.a, p.n.b)); p.h.revive(); p.state = 'walk'; p.t = 0; p.suspect = false; pedNext(p);
}
function pedNext(p, awayFrom) {
  const { i, j, a, b } = p.n; const opts = [];
  if (a === 1 && i < XS.length - 1) opts.push([{ i: i + 1, j, a: -1, b }, 3]); if (a === -1 && i > 0) opts.push([{ i: i - 1, j, a: 1, b }, 3]);
  if (b === 1 && j < ZS.length - 1) opts.push([{ i, j: j + 1, a, b: -1 }, 3]); if (b === -1 && j > 0) opts.push([{ i, j: j - 1, a, b: 1 }, 3]);
  opts.push([{ i, j, a: -a, b }, 0.7], [{ i, j, a, b: -b }, 0.7]);
  let ch;
  if (awayFrom) { ch = opts.map((o) => o[0]).sort((x, y) => d2(corner(y.i, y.j, y.a, y.b), awayFrom) - d2(corner(x.i, x.j, x.a, x.b), awayFrom))[0]; }
  else { let tot = opts.reduce((s, o) => s + o[1], 0), r = Math.random() * tot; for (const o of opts) { r -= o[1]; if (r <= 0) { ch = o[0]; break; } } ch = ch || opts[0][0]; }
  p.n = ch; p.tgt = corner(ch.i, ch.j, ch.a, ch.b);
}
function scare(at, radius) { for (const p of peds) if (p.state === 'walk' && d2(p.h.pos, at) < radius) { p.state = 'flee'; p.t = 7; pedNext(p, at); } }
function updatePeds(dt) {
  const crowd = M && M.tipo === 'discurso' && M.stage === 1 ? P.pos : null;
  for (const p of peds) {
    const h = p.h; const dist = d2(h.pos, P.pos);
    if (p.state === 'down') { p.t -= dt; h.update(dt, false); if (p.t <= 0 && dist > 40) placePed(p); continue; }
    if (dist > 175) { if (WD.cityMask(P.pos.x, P.pos.z) > 0.3 || dist > 600) placePed(p); else { h.update(dt, false); } continue; }
    if (crowd && dist < 70 && p.state !== 'flee') {
      const ang = (peds.indexOf(p) / peds.length) * Math.PI * 2; const tx = crowd.x + Math.sin(ang + 1) * 6, tz = crowd.z + Math.cos(ang + 1) * 6;
      const dx = tx - h.pos.x, dz = tz - h.pos.z, m = Math.hypot(dx, dz);
      if (m > 0.6) { h.pos.x += dx / m * 3 * dt; h.pos.z += dz / m * 3 * dt; h.yaw = Math.atan2(dx, dz); h.play('run'); } else { h.yaw = Math.atan2(crowd.x - h.pos.x, crowd.z - h.pos.z); h.play(Math.sin(gtime * 0.7 + peds.indexOf(p)) > 0.3 ? 'cheer' : 'idle'); }
    } else {
      if (p.state === 'flee') { p.t -= dt; if (p.t <= 0) p.state = 'walk'; }
      const sp = p.state === 'flee' ? 4.8 : p.sp; const dx = p.tgt.x - h.pos.x, dz = p.tgt.z - h.pos.z, m = Math.hypot(dx, dz);
      if (m < 0.5) pedNext(p, p.state === 'flee' ? P.pos : null);
      else { h.pos.x += dx / m * sp * dt; h.pos.z += dz / m * sp * dt; h.yaw = Math.atan2(dx, dz); }
      h.play(p.state === 'flee' ? 'run' : 'walk');
    }
    h.pos.y = H(h.pos.x, h.pos.z);
    h.update(dt, dist < (Q.low ? 90 : 150));
  }
  for (const d of dancers) d.update(dt, d2(d.pos, P.pos) < 160);
}
function knockPed(p, byCar) { if (p.state === 'down') return; p.state = 'down'; p.t = 14; p.h.knock(); scare(p.h.pos, 30); if (byCar) Audio.crash(0.5); else Audio.punch(); }

// ---------- trânsito ----------
function laneSet(c, axis, line, dir, along) {
  c.lane = { axis, line, dir }; c.plan = null; c.nextK = null;
  if (axis === 'x') { c.pos.set(along, 0, ZS[line] + dir * LANE); c.yaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
  else { c.pos.set(XS[line] - dir * LANE, 0, along); c.yaw = dir > 0 ? 0 : Math.PI; }
}
function spawnOnLane(c, minD, maxD) {
  for (let k = 0; k < 60; k++) {
    const axis = Math.random() < 0.5 ? 'x' : 'z'; const dir = Math.random() < 0.5 ? 1 : -1;
    const line = Math.floor(Math.random() * (axis === 'x' ? ZS.length : XS.length));
    const nodes = axis === 'x' ? XS : ZS; const seg = Math.floor(Math.random() * (nodes.length - 1));
    const along = nodes[seg] + rand(14, 66);
    laneSet(c, axis, line, dir, along); c.vyaw = c.yaw; c.speed = c.cruise || 12;
    const d = P.h ? d2(c.pos, P.pos) : 999; if (d >= minD && d <= maxD && !cars.some((o) => o !== c && d2(o.pos, c.pos) < 12)) return true;
  }
  return false;
}
function trafficStep(c, dt, cruise, careful) {
  const L = c.lane; const nodes = L.axis === 'x' ? XS : ZS; let along = L.axis === 'x' ? c.pos.x : c.pos.z; const dir = L.dir;
  if (c.nextK === null) { c.nextK = -1; for (let k = 0; k < nodes.length; k++) { const kk = dir > 0 ? k : nodes.length - 1 - k; if ((nodes[kk] - along) * dir > 9) { c.nextK = kk; break; } } c.plan = null; }
  if (c.nextK === -1) { laneSet(c, L.axis, L.line, -dir, along); c.vyaw = c.yaw; return; }
  const nd = (nodes[c.nextK] - along) * dir;
  if (!c.plan && nd < 32) {
    const opts = []; const crossCount = L.axis === 'x' ? ZS.length : XS.length;
    if (dir > 0 ? c.nextK < nodes.length - 1 : c.nextK > 0) opts.push({ turn: false }, { turn: false });
    for (const ndir of [1, -1]) { if (ndir > 0 ? L.line < crossCount - 1 : L.line > 0) { const sw = L.axis === 'x' ? XS[c.nextK] - ndir * LANE : ZS[c.nextK] + ndir * LANE; if ((sw - along) * dir > 1) opts.push({ turn: true, nd: ndir, at: sw, line: c.nextK }); } }
    c.plan = opts.length ? pickR(opts) : { turn: false };
  }
  // velocidade alvo e obstáculos à frente
  let target = cruise; const f = c.fwd();
  if (careful) {
    const check = (p, extra) => { const rx = p.x - c.pos.x, rz = p.z - c.pos.z; const fw = rx * f.x + rz * f.z; const lat = Math.abs(rx * f.z - rz * f.x); if (fw > 0 && fw < 16 + extra && lat < 2.2) target = Math.min(target, fw < 7 + extra ? 0 : cruise * (fw - 7) / 9); };
    for (const o of cars) if (o !== c) check(o.pos, o.T.L / 2); for (const p of peds) if (p.state !== 'down') check(p.h.pos, 0); check(P.car ? P.car.pos : P.pos, 0);
    if (c.plan && c.plan.turn && Math.abs(c.plan.at - along) < 14) target = Math.min(target, 7);
  }
  c.speed += clamp(target - c.speed, -14 * dt, 5 * dt);
  along += dir * c.speed * dt;
  if (c.plan && c.plan.turn && (along - c.plan.at) * dir >= 0) {
    const pl = c.plan; const perp = L.axis === 'x' ? c.pos.z : c.pos.x;
    c.lane = { axis: L.axis === 'x' ? 'z' : 'x', line: pl.line, dir: pl.nd }; c.nextK = null; c.plan = null;
    if (c.lane.axis === 'z') { c.pos.x = pl.at; c.pos.z = perp; c.yaw = pl.nd > 0 ? 0 : Math.PI; } else { c.pos.z = pl.at; c.pos.x = perp; c.yaw = pl.nd > 0 ? Math.PI / 2 : -Math.PI / 2; }
    return;
  }
  if (L.axis === 'x') c.pos.x = along; else c.pos.z = along;
  if (c.plan && !c.plan.turn && nd < -9) { c.nextK = null; c.plan = null; }
}
function chaseStep(c, dt, target, fast) {
  const dx = target.x - c.pos.x, dz = target.z - c.pos.z, dist = Math.hypot(dx, dz);
  const desired = Math.atan2(dx, dz); let diff = wrapA(desired - c.yaw);
  if (c.rev > 0) { c.rev -= dt; c.speed = Math.max(c.speed - 20 * dt, -8); c.steer = -Math.sign(diff); }
  else { c.steer = clamp(diff * 2, -1, 1); const want = dist < 14 ? 3 : c.T.max * fast; c.speed += clamp(want - c.speed, -18 * dt, c.T.acc * dt); }
  c.yaw += c.steer * dt * 1.9 * clamp(Math.abs(c.speed) / 8, 0, 1) * Math.sign(c.speed || 1);
  const f = c.fwd(); c.pos.x += f.x * c.speed * dt; c.pos.z += f.z * c.speed * dt;
  const hit = collide(c.pos, c.r, c.pos.y);
  if (hit) { c.speed *= 0.6; c.stuck = (c.stuck || 0) + dt; if (c.stuck > 1) { c.rev = 1.1; c.stuck = 0; } } else c.stuck = Math.max(0, (c.stuck || 0) - dt);
}
function updateCars(dt) {
  for (const c of cars) {
    if (c === P.car) continue;
    if (c.ai === 'traffic') { trafficStep(c, dt, c.cruise, true); if (d2(c.pos, P.pos) > 330) { if (!spawnOnLane(c, 120, 300)) spawnOnLane(c, 0, 999999); } }
    else if (c.ai === 'suspect') trafficStep(c, dt, c.hp > 0 ? (d2(c.pos, P.pos) < 60 ? 30 : 24) : 0, false);
    else if (c.ai === 'police') chaseStep(c, dt, P.car ? P.car.pos : P.pos, 0.55 + S.wanted * 0.09);
    else if (c.ai === 'parked' || c.ai === 'wreck') { c.speed *= Math.max(0, 1 - dt * 3); if (Math.abs(c.speed) > 0.2) { const f = c.fwd(); c.pos.x += f.x * c.speed * dt; c.pos.z += f.z * c.speed * dt; collide(c.pos, c.r); } }
    // atropelamentos por carros da IA
    if (Math.abs(c.speed) > 8 && c.ai !== 'parked') for (const p of peds) if (p.state !== 'down' && d2(p.h.pos, c.pos) < 2) knockPed(p, true);
    c.steer *= 0.9;
    c.render(dt, gtime);
  }
}

// ---------- jogador ----------
function spawnPlayer() {
  if (P.h) P.h.dispose(scene);
  P.h = new Human(scene, S.skin && ASSETS[S.skin] ? S.skin : (S.gender === 'f' ? 'emma_casual' : 'carlos_casual'), null, Q.shadow);
  const st = S.pos ? new THREE.Vector3(S.pos[0], 0, S.pos[1]) : POI[C().start].clone();
  P.pos = P.h.pos; P.pos.set(st.x, H(st.x, st.z), st.z); P.car = null; P.yaw = 0;
  camYaw = 0; camera.position.set(st.x, 10, st.z - 10);
  const own = new Car(scene, C().car, S.career === 'politico' ? '#121417' : null, !Q.low); own.owned = true;
  const sp = parkSpot(P.pos); own.pos.copy(sp.car); own.yaw = own.vyaw = sp.yaw; cars.push(own);
  if (sp.walk && WD.cityMask(st.x, st.z) > 0.5) { P.pos.set(sp.walk.x, 0, sp.walk.z); camYaw = sp.yaw + Math.PI / 2; }
}
function parkSpot(p) {
  let best = null, bd = 1e9;
  for (const z of ZS) for (const sgn of [-1, 1]) { const x = clamp(p.x, XS[0] + 12, XS[XS.length - 1] - 12); const d = Math.hypot(p.x - x, p.z - (z + sgn * 6.5)); if (d < bd) { bd = d; best = { car: new THREE.Vector3(x, 0, z + sgn * 6.5), yaw: Math.PI / 2, walk: new THREE.Vector3(x + 3, 0, z + sgn * 9.5) }; } }
  for (const x of XS) for (const sgn of [-1, 1]) { const z = clamp(p.z, ZS[0] + 12, ZS[ZS.length - 1] - 12); const d = Math.hypot(p.x - (x + sgn * 6.5), p.z - z); if (d < bd) { bd = d; best = { car: new THREE.Vector3(x + sgn * 6.5, 0, z), yaw: 0, walk: new THREE.Vector3(x + sgn * 9.5, 0, z + 3) }; } }
  if (bd > 40) { const q = p.clone(); q.x += 5; collide(q, 2.5); return { car: q, yaw: 0, walk: null }; }
  return best;
}
function nearestCar(maxD) { let best = null, bd = maxD; for (const c of cars) { const d = d2(c.pos, P.pos); if (d < bd && c.ai !== 'wreck') { bd = d; best = c; } } return best; }
function enterCar(c) {
  if (c.ai === 'traffic' || c.ai === 'suspect') {
    if (S.career === 'policial') sub('“Polícia! Preciso do veículo!”'); else { addWanted(1, 'Roubo de carro'); sub('“Ei! Meu carro!”'); }
    const out = peds.find((p) => p.state !== 'down' && d2(p.h.pos, P.pos) > 60); if (out) { out.h.pos.copy(c.pos).add(new THREE.Vector3(2, 0, 0)); out.state = 'flee'; out.t = 6; pedNext(out, c.pos); }
  } else if (c.ai === 'police' || (c.type === 'pm' && S.career !== 'policial')) addWanted(2, 'Roubou uma viatura!');
  else if (!c.owned && c.ai === 'parked' && Math.random() < 0.5 && S.career !== 'policial') addWanted(1, 'Alguém viu você levando o carro');
  c.ai = 'player'; c.driver = true; c.owned = true; P.car = c; P.h.root.visible = false; Audio.setRadio(true); showRadio();
  if (M && M.tipo === 'corrida') M.text = M.stage === 0 ? 'Vá buscar o passageiro.' : M.text;
}
function exitCar() {
  const c = P.car; if (!c) return; if (Math.abs(c.speed) > 12) { sub('Rápido demais para pular!'); return; }
  const side = new THREE.Vector3(Math.cos(c.yaw) * -2.4, 0, Math.sin(c.yaw) * 2.4);
  P.pos.set(c.pos.x + side.x, 0, c.pos.z + side.z); collide(P.pos, 0.45); P.pos.y = H(P.pos.x, P.pos.z);
  c.ai = c.hp <= 0 ? 'wreck' : 'parked'; c.steer = 0; P.car = null; P.h.root.visible = true; Audio.setRadio(false); Audio.setEngine(false, 0, 1);
}
function updateFoot(dt) {
  const f = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw)), r = new THREE.Vector3(-Math.cos(camYaw), 0, Math.sin(camYaw));
  const mv = f.multiplyScalar(IN.mz).add(r.multiplyScalar(IN.mx)); const mag = Math.min(1, mv.length());
  const running = IN.run || IN.runK || (isTouch && mag > 0.92);
  const sp = mag < 0.05 ? 0 : (running ? 5.8 : 1.8 * Math.max(0.5, mag));
  if (mag > 0.05) { mv.normalize(); P.yaw += wrapA(Math.atan2(mv.x, mv.z) - P.yaw) * Math.min(1, dt * 12); P.pos.x += mv.x * sp * dt; P.pos.z += mv.z * sp * dt; }
  P.speed = sp; collide(P.pos, 0.42, P.pos.y);
  const g = H(P.pos.x, P.pos.z);
  if (IN.jump && P.pos.y <= g + 0.05) { P.vy = 5.2; } IN.jump = false;
  P.vy -= 16 * dt; P.pos.y += P.vy * dt; if (P.pos.y < g) { P.pos.y = g; P.vy = 0; }
  P.h.yaw = P.yaw; P.h.play(sp > 3.5 ? 'run' : sp > 0.1 ? 'walk' : (M && M.tipo === 'discurso' && M.stage === 1 ? 'talk' : 'idle')); P.h.update(dt);
  // cutucar pedestres
  for (const p of peds) if (p.state !== 'down' && d2(p.h.pos, P.pos) < 0.8) { const dx = p.h.pos.x - P.pos.x, dz = p.h.pos.z - P.pos.z; const m = Math.hypot(dx, dz) || 1; p.h.pos.x += dx / m * 0.05; p.h.pos.z += dz / m * 0.05; }
  // ação
  const near = nearestCar(4.5);
  if (near && !(M && M.blockCar)) hint((isTouch ? 'ENTRAR' : 'E') + ': entrar no ' + carName(near)); else hint(null);
  if (IN.act) { IN.act = false; if (near) enterCar(near); }
  if ((IN.atk || IN.atkK) && P.atkCD <= 0) attack();
}
function carName(c) { return { sedan: 'carro', taxi: 'táxi', fusca: 'Fusca', suv: 'SUV', pm: 'viatura', bus: 'ônibus', ferrari: 'esportivo' }[c.type] || 'carro'; }
function updateDrive(dt) {
  const c = P.car; const T = c.T; let thr = IN.mz; if (IN.run || IN.runK) thr = Math.max(thr, 1); if (IN.brake) thr = -1;
  const hand = IN.brakeK || (isTouch && IN.jump); const nitro = IN.runK && IN.mz > 0;
  if (c.hp <= 0) thr = 0;
  if (thr > 0) c.speed += (c.speed < 0 ? 30 : T.acc * (nitro ? 1.5 : 1)) * thr * dt;
  else if (thr < 0) { if (c.speed > 0.5) c.speed -= 32 * dt; else c.speed = Math.max(c.speed - T.acc * 0.7 * dt, -13); }
  else c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), (1.5 + Math.abs(c.speed) * 0.06) * dt);
  if (hand) c.speed *= 1 - 1.6 * dt;
  const maxS = T.max * (nitro ? 1.2 : 1); c.speed = clamp(c.speed, -14, maxS);
  c.steer += (IN.mx - c.steer) * Math.min(1, dt * 7);
  const v = c.speed; const rate = (2.0 - Math.min(1, Math.abs(v) / 55) * 1.1) * (hand ? 1.7 : 1);
  c.yaw -= c.steer * rate * clamp(Math.abs(v) / 6, 0, 1) * Math.sign(v) * dt;
  const f = c.fwd(); c.pos.x += f.x * v * dt; c.pos.z += f.z * v * dt;
  const hit = collide(c.pos, c.r, c.pos.y);
  if (hit) { const imp = Math.abs(v); if (imp > 7) { Audio.crash(Math.min(1, imp / 30)); shake = Math.min(1, imp / 25); c.hp -= imp * 0.7; } c.speed = -v * 0.25; }
  for (const o of cars) {
    if (o === c) continue; const dd = d2(o.pos, c.pos), mind = (o.r + c.r) * 0.8;
    if (dd < mind && dd > 0.01) {
      const nx = (o.pos.x - c.pos.x) / dd, nz = (o.pos.z - c.pos.z) / dd; const push = mind - dd;
      o.pos.x += nx * push * 0.6; o.pos.z += nz * push * 0.6; c.pos.x -= nx * push * 0.4; c.pos.z -= nz * push * 0.4;
      const imp = Math.abs(c.speed); if (imp > 6) { Audio.crash(Math.min(1, imp / 30)); shake = 0.6; c.hp -= imp * 0.4; o.hp -= imp * 0.6; if (o.ai === 'traffic') { o.ai = 'parked'; o.speed = c.speed * 0.5; o.yaw = c.yaw; } if (o.type === 'pm' && S.wanted === 0 && S.career !== 'policial') addWanted(1, 'Bateu na viatura'); }
      c.speed *= 0.55;
    }
  }
  if (Math.abs(v) > 5) for (const p of peds) if (p.state !== 'down' && d2(p.h.pos, c.pos) < 2.3) { knockPed(p, true); crimeAgainst(p); }
  if (c.hp <= 0 && !c.dead) { c.dead = true; toast('O CARRO PIFOU!', '#ff6b3b'); Audio.crash(1); }
  c.render(dt, gtime); P.pos.set(c.pos.x, c.pos.y, c.pos.z); P.speed = Math.abs(v);
  Audio.setEngine(true, v, T.max);
  if (IN.act) { IN.act = false; exitCar(); }
  IN.jump = false; hint(null);
}
function attack() {
  const gun = C().gun;
  if (gun) {
    P.atkCD = 0.3; P.yaw = camYaw; Audio.shot(); scare(P.pos, 55); flash();
    let best = null, ba = 0.28;
    const consider = (pos, obj) => { const dx = pos.x - P.pos.x, dz = pos.z - P.pos.z, dist = Math.hypot(dx, dz); if (dist > 48 || dist < 0.3) return; const a = Math.abs(wrapA(Math.atan2(dx, dz) - camYaw)); if (a < ba) { ba = a; best = obj; } };
    for (const p of peds) if (p.state !== 'down') consider(p.h.pos, p);
    for (const c of cars) if (c !== P.car && (c.ai === 'police' || c.ai === 'suspect' || c.type === 'pm')) consider(c.pos, c);
    if (best && best.h) { knockPed(best); crimeAgainst(best); }
    else if (best) { best.hp -= 22; if (best.ai === 'suspect') { if (best.hp <= 0) sub('O alvo foi parado!'); } else { addWanted(S.wanted < 2 ? 2 : 1, 'Atirou na polícia!'); if (best.hp <= 0) { best.ai = 'wreck'; best.speed *= 0.3; } } }
    else if (S.wanted === 0 && S.career !== 'policial' && Math.random() < 0.3) addWanted(1, 'Disparo em via pública');
  } else {
    P.atkCD = 0.55; let best = null, bd = 1.9;
    for (const p of peds) if (p.state !== 'down') { const d = d2(p.h.pos, P.pos); if (d < bd) { bd = d; best = p; } }
    if (best) { knockPed(best); crimeAgainst(best); } else Audio.punch();
  }
}
let flashL = null;
function flash() { if (!flashL) { flashL = new THREE.PointLight(0xffc060, 0, 14); scene.add(flashL); } flashL.position.set(P.pos.x + Math.sin(camYaw), P.pos.y + 1.4, P.pos.z + Math.cos(camYaw)); flashL.intensity = 40; }

// ---------- polícia ----------
function updatePolice(dt) {
  const cops = cars.filter((c) => c.ai === 'police');
  const want = Math.min(S.wanted, Q.cops);
  if (cops.length < want) {
    let c = cars.find((x) => x.type === 'pm' && x.ai === 'traffic' && d2(x.pos, P.pos) < 260);
    if (!c) { c = new Car(scene, 'pm', null, !Q.low); c.cruise = 14; spawnOnLane(c, 110, 220) || spawnOnLane(c, 60, 400); cars.push(c); c.temp = true; }
    c.ai = 'police';
  }
  if (cops.length > want) { const c = cops[0]; c.ai = 'traffic'; c.cruise = 14; spawnOnLane(c, 150, 400); if (c.temp) { c.dispose(scene); cars.splice(cars.indexOf(c), 1); } }
  let nearest = 1e9; for (const c of cops) nearest = Math.min(nearest, d2(c.pos, P.pos));
  LIGHT_MATS.red.emissiveIntensity = LIGHT_MATS.blue.emissiveIntensity = 3;
  Audio.setSiren(S.wanted > 0 ? clamp(1 - nearest / 200, 0, 1) : 0);
  if (S.wanted > 0) {
    if (nearest > 110) { lostT += dt; if (lostT > 11) { lostT = 0; S.wanted--; toast(S.wanted ? '★'.repeat(S.wanted) : 'Você despistou a polícia!', '#7dff6a'); } } else lostT = 0;
    if (!P.car) { const close = cops.find((c) => d2(c.pos, P.pos) < 6.5 && Math.abs(c.speed) < 6); if (close) { P.bustT += dt; if (P.bustT > 1.6) busted(); } else P.bustT = Math.max(0, P.bustT - dt); }
    if (S.wanted >= 3 && nearest < 38) { const dmg = (S.wanted - 2) * 3.2 * dt; if (P.car) P.car.hp -= dmg * 1.5; else S.hp -= dmg; if (Math.random() < dt * 2) Audio.shot(); }
  }
}
function busted() {
  P.bustT = 0; const fine = Math.round(S.money * 0.12); addMoney(-fine); S.wanted = 0; if (P.car) exitCar();
  toast('PRESO!', '#3ad2ff', 3); sub(`Você pagou R$ ${fine.toLocaleString('pt-BR')} de fiança e foi liberado na delegacia.`, 5);
  failMission('Você foi preso.'); teleport(POI['Delegacia']);
}
function knockedOut() {
  S.hp = 100; const cost = Math.min(S.money, 250); addMoney(-cost); S.wanted = 0; if (P.car) exitCar();
  toast('VOCÊ DESMAIOU', '#ff4f4f', 3); sub(`Acordou no hospital. Conta: R$ ${cost}.`, 5); failMission('Você desmaiou.'); teleport(POI['Hospital']);
}
function teleport(p) { if (P.car) { P.car.pos.set(p.x, 0, p.z); P.car.speed = 0; } P.pos.set(p.x, H(p.x, p.z), p.z); for (const c of cars) if (c.ai === 'police') { c.ai = 'traffic'; spawnOnLane(c, 150, 400); } }

// ---------- missões ----------
const LUG = () => Object.keys(POI);
const randCorner = (minD, maxD) => { for (let k = 0; k < 80; k++) { const c = corner(Math.floor(Math.random() * XS.length), Math.floor(Math.random() * ZS.length), Math.random() < .5 ? -1 : 1, Math.random() < .5 ? -1 : 1); const d = d2(c, P.pos); if (d > minD && d < maxD) return c; } return corner(5, 3, 1, 1); };
const poiOr = (name, fallback) => (name && POI[name]) ? name : fuzzyPOI(name) || fallback || pickR(LUG());
function fuzzyPOI(n) { if (!n) return null; n = n.toLowerCase(); return LUG().find((k) => k.toLowerCase().includes(n) || n.includes(k.toLowerCase())) || null; }
function newMission(spec) {
  const m = { tipo: spec.tipo, titulo: spec.titulo, fala: spec.fala || '', stage: 0, t: 0, reward: spec.reward || 500, xp: spec.xp || 90, text: '', from: spec.local, to: spec.local2 };
  const tp = m.tipo;
  if (tp === 'ir') { m.from = poiOr(m.from); m.tgt = POI[m.from]; m.text = `Vá até: ${m.from}`; }
  else if (tp === 'corrida') { m.tgt = randCorner(90, 300); m.text = 'Passageiro esperando. Pegue um carro e vá buscar.'; m.pax = new Human(scene, pickR(PEOPLE), null, false); m.pax.pos.copy(m.tgt); m.pax.yaw = Math.random() * 6; }
  else if (tp === 'entrega') { m.from = poiOr(m.from); m.to = poiOr(m.to, pickR(LUG().filter((k) => k !== m.from))); if (m.to === m.from) m.to = pickR(LUG().filter((k) => k !== m.from)); m.tgt = POI[m.from]; m.text = `Pegue a encomenda em: ${m.from}`; }
  else if (tp === 'perseguir') { const c = new Car(scene, pickR(['sedan', 'suv', 'fusca']), '#20232a', !Q.low); c.ai = 'suspect'; c.cruise = 24; c.suspect = true; c.hp = 90; spawnOnLane(c, 70, 160) || spawnOnLane(c, 30, 400); cars.push(c); m.car = c; m.text = 'Alcance o veículo marcado e encoste nele (ou pare o motor dele).'; m.hold = 0; }
  else if (tp === 'patrulha') { m.pts = [randCorner(80, 250), randCorner(100, 350), randCorner(100, 350)]; m.tgt = m.pts[0]; m.text = 'Patrulha: ponto 1 de 3.'; }
  else if (tp === 'discurso') { m.from = poiOr(m.from, pickR(['Praça da Paz', 'Feira da Orla', 'QG do Morro', 'Estádio', 'Roda de Samba', 'Praça XV'])); m.tgt = POI[m.from]; m.text = `Vá discursar em: ${m.from}`; m.hold = 0; }
  else if (tp === 'propina') { m.from = poiOr(m.from, 'Boteco do Zé'); m.tgt = POI[m.from]; m.text = `Encontro discreto em: ${m.from}`; }
  else if (tp === 'cobrar') { const pool = ['Padaria Pão Nosso', 'Boteco do Zé', 'Feira da Orla', 'Posto 6', 'Oficina', 'Shopping', 'Píer'].filter((k) => POI[k]); m.pts = pool.sort(() => Math.random() - .5).slice(0, 3); m.tgt = POI[m.pts[0]]; m.text = `Passe em: ${m.pts[0]} (1/3)`; m.hold = 0; }
  else if (tp === 'fuga') { m.text = 'A polícia está atrás de você. Despiste!'; m.started = false; }
  else if (tp === 'dominar') { m.from = poiOr(m.from, pickR(['QG do Morro', 'Píer', 'Galpão da Zona Oeste', 'Feira da Orla'])); m.tgt = POI[m.from]; m.text = `Vá até ${m.from} e segure a área.`; m.hold = 0; }
  else return newMission({ ...spec, tipo: 'ir' });
  M = m; setMissionUI(m.titulo, m.text); toast(m.titulo, '#ffd23a', 2.5); if (m.fala) { sub(m.fala, 7); speak(m.fala); }
  return m;
}
function failMission(reason) {
  if (!M) return; if (M.car && M.car.suspect) { M.car.ai = 'traffic'; M.car.suspect = false; } if (M.pax) M.pax.dispose(scene);
  setMissionUI('Missão falhou', reason + ' Abra o celular para outra.'); M = null; nextMissionAt = gtime + 8;
}
function completeMission(extra) {
  const m = M; if (!m) return; if (m.pax) m.pax.dispose(scene);
  const r0 = rankIdx(); addMoney(m.reward); S.xp[S.career] += m.xp; S.done++;
  if (m.car && m.car.suspect) { m.car.suspect = false; m.car.ai = 'parked'; m.car.temp = true; }
  toast(`MISSÃO CUMPRIDA  +R$ ${m.reward.toLocaleString('pt-BR')}`, '#7dff6a', 3);
  S.story.push({ q: 'n', t: `✔ ${m.titulo}${extra ? ' — ' + extra : ''}` });
  if (rankIdx() > r0) { setTimeout(() => { toast('PROMOÇÃO: ' + rankName().toUpperCase(), '#ffd23a', 4); Audio.fanfare(); speak('Agora você é ' + rankName()); }, 2200); }
  setMissionUI('Livre', 'Explore a cidade. Uma nova missão chega já já…'); M = null; nextMissionAt = gtime + 6; save();
}
function updateMission(dt) {
  if (!M) { marker.visible = false; if (nextMissionAt && gtime > nextMissionAt) { nextMissionAt = 0; nextMission(); } return; }
  const m = M; m.t += dt; const pos = P.car ? P.car.pos : P.pos; let tgt = m.tgt; let txt = m.text;
  const near = (p, r) => p && d2(pos, p) < r;
  if (m.tipo === 'ir') { if (near(tgt, 8)) completeMission(); }
  else if (m.tipo === 'corrida') {
    if (m.pax) { m.pax.update(dt, true); m.pax.pos.y = H(m.pax.pos.x, m.pax.pos.z); }
    if (!P.car) txt = m.stage === 0 ? 'Pegue um carro (chegue perto e aperte ENTRAR).' : 'Volte para o carro!';
    else if (m.stage === 0) { txt = 'Vá buscar o passageiro.'; if (near(tgt, 9) && P.car.speed < 4) { m.stage = 1; m.pax.dispose(scene); m.pax = null; m.dest = randCorner(200, 520); m.dist = d2(m.dest, pos); m.timer = m.dist / 13 + 25; m.tgt = m.dest; sub(pickR(['“Boa tarde! Pode seguir pelo caminho mais rápido.”', '“Tô atrasado, irmão, acelera aí!”', '“Moço, liga o ar, por favor.”', '“Vai pela orla que é mais bonito.”']), 4); } }
    else { m.timer -= dt; txt = `Leve o passageiro. Tempo: ${Math.max(0, m.timer).toFixed(0)} s`; if (near(m.dest, 9) && P.car.speed < 4) { m.reward = Math.round(40 + m.dist * 0.12 + Math.max(0, m.timer) * 2); completeMission(m.timer > 0 ? 'cinco estrelas' : 'atrasado'); return; } }
  }
  else if (m.tipo === 'entrega') {
    if (m.stage === 0) { if (near(tgt, 8)) { m.stage = 1; m.tgt = POI[m.to]; m.dist = d2(m.tgt, pos); m.timer = m.dist / 10 + 35; sub('Encomenda na mão. Corre!', 3); } }
    else { m.timer -= dt; txt = `Entregue em ${m.to}. Tempo: ${Math.max(0, m.timer).toFixed(0)} s`; if (m.timer <= 0) { failMission('Atrasou a entrega.'); return; } if (near(m.tgt, 8)) { completeMission(); return; } }
  }
  else if (m.tipo === 'perseguir') {
    const c = m.car; tgt = c.pos; const dd = d2(pos, c.pos);
    if (dd < 9 || c.hp <= 0) m.hold += dt; else m.hold = Math.max(0, m.hold - dt * 0.5);
    txt = `Alcance o veículo marcado. Distância: ${dd.toFixed(0)} m ${m.hold > 0 ? '• abordando ' + Math.round(m.hold / 2.5 * 100) + '%' : ''}`;
    if (m.hold > 2.5) { c.speed = 0; completeMission(S.career === 'policial' ? 'suspeito detido' : 'alvo encurralado'); return; }
    if (dd > 380) { failMission('O alvo escapou.'); return; }
  }
  else if (m.tipo === 'patrulha') { if (near(tgt, 9)) { m.stage++; if (m.stage >= 3) { completeMission(); return; } m.tgt = m.pts[m.stage]; m.text = `Patrulha: ponto ${m.stage + 1} de 3.`; if (Math.random() < 0.35) sub(pickR(['Central: “Viatura, tudo tranquilo aí?”', 'Central: “Atenção, suspeito de moto na área.”', 'Central: “Prossiga na patrulha.”']), 4); } }
  else if (m.tipo === 'discurso') {
    if (m.stage === 0) { if (near(tgt, 10)) { m.stage = 1; sub('Desça do carro e fique perto do povo.', 3); } }
    else { if (!P.car && near(tgt, 11)) m.hold += dt; txt = P.car ? 'Desça do carro para discursar.' : `Discursando… ${Math.round(m.hold / 14 * 100)}%`; if (Math.random() < dt * 0.5 && !P.car) sub(pickR(['“Povo do Rio! Chega de buraco na rua!”', '“Saúde, educação e praia limpa pra todo mundo!”', '“Eu sou do povo e trabalho pelo povo!”', '“Vamos acabar com a fila do posto!”']), 3);
      if (m.hold >= 14) { const v = Math.round(rand(800, 2500) * (1 + rankIdx())); S.votos += v; completeMission(`+${v.toLocaleString('pt-BR')} votos`); return; } }
  }
  else if (m.tipo === 'propina') {
    if (near(tgt, 8) && !m.asked) { m.asked = true; const val = Math.round(rand(4, 12) * (1 + rankIdx())) * 1000;
      choice(`Um empresário puxa você num canto do ${m.from}: “Libera a obra e esse envelope de R$ ${val.toLocaleString('pt-BR')} é seu.”`, [
        ['💰 Aceitar o envelope', () => { m.reward = val; m.xp = 60; S.investig += 34; completeMission('dinheiro sujo'); if (S.investig >= 100) { S.investig = 0; setTimeout(() => { addWanted(4, 'OPERAÇÃO DA POLÍCIA FEDERAL!'); speak('A Polícia Federal está atrás de você!'); }, 3000); } else sub(`Investigação: ${S.investig}%`, 4); }],
        ['🙅 Recusar e denunciar', () => { m.reward = 300; m.xp = 200; S.investig = Math.max(0, S.investig - 20); completeMission('ficha limpa'); }],
      ]); }
  }
  else if (m.tipo === 'cobrar') {
    if (near(tgt, 8)) { m.hold += dt; txt = `Cobrando em ${m.pts[m.stage]}… ${Math.round(m.hold / 3 * 100)}%`; if (m.hold >= 3) { m.hold = 0; addMoney(Math.round(rand(300, 800) * (1 + rankIdx() * 0.5))); sub(pickR(['“Tá aqui, tá aqui… não precisa de confusão.”', '“Esse mês tá difícil, mas toma.”', '“Tudo certo, chefe.”']), 3); if (Math.random() < 0.35) addWanted(1, 'Denúncia anônima'); m.stage++; if (m.stage >= 3) { m.reward = 400; completeMission(); return; } m.tgt = POI[m.pts[m.stage]]; m.text = `Passe em: ${m.pts[m.stage]} (${m.stage + 1}/3)`; } }
  }
  else if (m.tipo === 'fuga') { tgt = null; if (!m.started) { m.started = true; addWanted(2, 'Operação policial!'); } txt = S.wanted ? `Despiste a polícia! ${'★'.repeat(S.wanted)}` : ''; if (m.started && S.wanted === 0 && m.t > 3) { completeMission('sumiu do radar'); return; } }
  else if (m.tipo === 'dominar') {
    if (near(tgt, 16)) { if (m.hold === 0) addWanted(1, 'Movimentação suspeita'); m.hold += dt; txt = `Segurando ${m.from}… ${Math.round(m.hold / 20 * 100)}%`; if (m.hold >= 20) { completeMission('área dominada'); return; } }
  }
  $('mText').textContent = txt;
  if (tgt) { marker.visible = true; marker.position.set(tgt.x, H(tgt.x, tgt.z), tgt.z); ring.rotation.z += dt; beamM.opacity = 0.22 + Math.sin(gtime * 4) * 0.08; beamM.color.set(m.tipo === 'perseguir' ? 0xff3b3b : 0xffd23a); } else marker.visible = false;
}
const FALAS = {
  corrida: ['Notificação do app: corrida nova perto de você.', 'Mais um passageiro chamando. Bora fazer o dinheiro do aluguel.'],
  entrega: ['Pedido saindo! Cliente com fome não espera.', 'Encomenda importante. Não pode atrasar.'],
  perseguir: ['Central: veículo suspeito em fuga. Todas as viaturas!', 'Central: carro roubado avistado. Faça a abordagem.'],
  patrulha: ['Central: inicie a patrulha no setor.', 'Ronda de rotina. Olho aberto.'],
  discurso: ['A eleição tá chegando. Hora de falar com o povo.', 'O povo quer ouvir você. Capricha no discurso.'],
  propina: ['Um “amigo” quer conversar em particular…', 'Recado no zap: “Precisamos falar. Pessoalmente.”'],
  cobrar: ['Dia de passar recolhendo a “taxa de segurança”.', 'O chefe mandou recolher.'],
  fuga: ['Sujou! A polícia chegou na área.', 'Alguém te dedurou. Some daqui!'],
  dominar: ['Rivais querem tomar a área. Segura lá!', 'Hora de marcar território.'],
  ir: ['Tem gente te esperando.', 'Passa lá que o assunto é sério.'],
};
const TITULOS = { corrida: 'Corrida de app', entrega: 'Entrega urgente', perseguir: 'Perseguição', patrulha: 'Patrulha', discurso: 'Comício', propina: 'Proposta indecente', cobrar: 'Ronda da cobrança', fuga: 'Fuga', dominar: 'Segurar a área', ir: 'Encontro' };
function procMission() {
  const tipos = Math.random() < 0.18 ? Object.keys(TITULOS) : C().tipos; const tipo = pickR(tipos);
  const lvl = 1 + rankIdx(); const base = { corrida: 120, entrega: 300, perseguir: 700, patrulha: 450, discurso: 400, propina: 0, cobrar: 0, fuga: 900, dominar: 1200, ir: 250 }[tipo];
  const local = tipo === 'ir' ? pickR(LUG()) : null;
  return newMission({ tipo, titulo: TITULOS[tipo] + (local ? ': ' + local : ''), fala: pickR(FALAS[tipo]), reward: Math.round(base * (1 + lvl * 0.35)), xp: 70 + lvl * 15, local });
}
async function nextMission(userText) {
  if (M) return; const online = navigator.onLine && (userText || S.story.some((s) => s.q === 'u'));
  if (online && !narrBusy) { const ok = await askNarrator(userText || 'continue minha história com o próximo capítulo'); if (ok) return; }
  if (!M) procMission();
}
async function askNarrator(userText) {
  narrBusy = true; setMissionUI('Narrador', 'Escrevendo o próximo capítulo…');
  const hist = S.story.slice(-6).map((s) => (s.q === 'u' ? 'Jogador: ' : 'Narrador: ') + s.t).join(' | ');
  const prompt = `Você é o narrador de um jogo de ficção em mundo aberto ambientado no Rio de Janeiro, estilo série brasileira. Sem violência gráfica e sem instruções de crimes reais. Personagem: ${S.name}, vida: ${C().nome}, cargo: ${rankName()}, dinheiro R$ ${S.money}. Resumo: ${hist}. O jogador escreveu agora: "${String(userText).slice(0, 300)}". Locais do mapa: ${LUG().join(', ')}. Tipos de missão possíveis: ir, entrega, corrida, perseguir, patrulha, discurso, propina, cobrar, fuga, dominar. Crie a PRÓXIMA missão seguindo o que o jogador quer. Responda SOMENTE com JSON: {"fala":"narração curta, 1 ou 2 frases","titulo":"título curto","tipo":"um dos tipos","local":"um local do mapa","local2":"outro local do mapa","recompensa":numero entre 200 e 20000}`;
  try {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 16000);
    const r = await fetch('https://text.pollinations.ai/' + encodeURIComponent(prompt) + '?model=openai&seed=' + Math.floor(Math.random() * 1e6), { signal: ctl.signal });
    clearTimeout(to); if (!r.ok) throw new Error('narrador ' + r.status); const txt = await r.text(); const a = txt.indexOf('{'), b = txt.lastIndexOf('}'); const j = JSON.parse(txt.slice(a, b + 1)); if (!j.fala && !j.titulo) throw new Error('vazio');
    const tipo = TITULOS[j.tipo] ? j.tipo : pickR(C().tipos);
    const fala = String(j.fala || '').slice(0, 240); S.story.push({ q: 'n', t: fala }); renderStory();
    narrBusy = false; if (M) return true;
    newMission({ tipo, titulo: String(j.titulo || TITULOS[tipo]).slice(0, 48), fala, local: j.local, local2: j.local2, reward: clamp(Math.round(Number(j.recompensa) || 800), 200, 20000), xp: 90 + rankIdx() * 20 });
    return true;
  } catch (e) { narrBusy = false; return false; }
}

// ---------- celular ----------
function renderStory() { const el = $('story'); el.innerHTML = ''; S.story.slice(-12).forEach((s) => { const d = document.createElement('div'); d.textContent = (s.q === 'u' ? '✍️ ' : '🎬 ') + s.t; d.style.marginBottom = '4px'; if (s.q === 'u') d.style.color = '#ffd23a'; el.appendChild(d); }); el.scrollTop = 1e6; }
function togglePhone(force) {
  if (!running) return; const ph = $('phone'); const open = force !== undefined ? force : ph.classList.contains('hide');
  ph.classList.toggle('hide', !open); paused = open || !!choiceEl; if (open) { renderStory(); if (document.pointerLockElement) document.exitPointerLock(); }
}
$('bPhone').onclick = () => togglePhone(); $('bClose').onclick = () => togglePhone(false);
$('bNarr').onclick = async () => { const t = $('storyIn').value.trim(); if (!t) return; S.story.push({ q: 'u', t }); $('storyIn').value = ''; renderStory(); togglePhone(false); if (M) failMission('Você mudou de planos.'); nextMissionAt = 0; const ok = await askNarrator(t); if (!ok && !M) { sub('Sem internet: o narrador improvisou.', 3); procMission(); } };
$('bNext').onclick = () => { togglePhone(false); if (M) failMission('Missão abandonada.'); nextMissionAt = 0; procMission(); };
$('bCareer').onclick = () => { togglePhone(false); showCareer(true); };
$('bQual').onclick = () => { save(); localStorage.setItem('rv_q', qKey === 'alto' ? 'baixo' : 'alto'); location.reload(); };
$('bSave').onclick = () => { save(); toast('JOGO SALVO', '#7dff6a'); };
$('bRadio').onclick = () => cycleRadio();
const vb = document.createElement('button'); vb.className = 'mb alt'; vb.onclick = () => { S.voice = !S.voice; vb.textContent = '🔊 Narração por voz: ' + (S.voice ? 'ligada' : 'desligada'); }; $('bSave').before(vb);
function cycleRadio() { Audio.station = (Audio.station + 1) % 4; S.radio = Audio.station; Audio.setRadio(!!P.car || $('bRadio').dataset.on === '1'); showRadio(); }
function showRadio() { const r = $('radio'); r.textContent = '📻 ' + Audio.STATIONS[Audio.station]; r.style.opacity = 1; clearTimeout(r._t); r._t = setTimeout(() => { r.style.opacity = 0; }, 2500); }
function save() { try { S.pos = [P.pos.x, P.pos.z]; localStorage.setItem('rv_save', JSON.stringify(S)); } catch (e) { } }

// ---------- menus ----------
let pickCareer = 'cidadao', pickGender = 'm', pickSkin = 'carlos_casual', changing = false;
function showCareer(change) {
  changing = change; paused = true; $('sCareer').classList.remove('hide'); const g = $('careers'); g.innerHTML = '';
  const gen = document.createElement('div'); gen.style.cssText = 'grid-column:1/-1;display:flex;gap:10px;justify-content:center';
  gen.style.flexWrap = 'wrap';
  const NOMES = { carlos_casual: 'Carlos', andre_casual: 'André', ethan_casual: 'Thiago', leo_smart: 'Léo', emma_casual: 'Bia', hannah_casual: 'Ana', mei_casual: 'Mei', priya_casual: 'Jaque' };
  PEOPLE.forEach((k) => { const b = document.createElement('div'); b.className = 'card' + (pickSkin === k ? ' sel' : ''); b.innerHTML = `<b>${WOMEN.includes(k) ? '👩' : '🧔'} ${NOMES[k]}</b>`; b.style.cssText = 'flex:1;min-width:90px;padding:8px;text-align:center'; b.onclick = () => { pickSkin = k; pickGender = WOMEN.includes(k) ? 'f' : 'm'; showCareer(change); }; gen.appendChild(b); });
  if (!change) g.appendChild(gen);
  for (const [k, c] of Object.entries(CAREERS)) { const d = document.createElement('div'); d.className = 'card' + (pickCareer === k ? ' sel' : ''); d.innerHTML = `<b>${c.icon} ${c.nome}</b><span>${c.desc}</span>${change ? `<br><small>Seu cargo: ${rankName(k)}</small>` : ''}`; d.onclick = () => { pickCareer = k; showCareer(change); }; g.appendChild(d); }
  $('pname').style.display = change ? 'none' : ''; $('story0').style.display = change ? 'none' : ''; $('story0').previousElementSibling.style.display = change ? 'none' : '';
  $('bStart').textContent = change ? 'MUDAR DE VIDA' : 'COMEÇAR';
}
$('bNew').onclick = () => { Audio.init(); Audio.resume(); $('sMenu').classList.add('hide'); pickCareer = 'cidadao'; showCareer(false); };
$('bCont').onclick = () => { Audio.init(); Audio.resume(); try { S = { ...defaultState(), ...JSON.parse(localStorage.getItem('rv_save')) }; } catch (e) { S = defaultState(); } $('sMenu').classList.add('hide'); startGame(); };
$('bStart').onclick = () => {
  $('sCareer').classList.add('hide');
  if (changing) { if (M) failMission('Você mudou de vida.'); S.career = pickCareer; paused = false; toast('NOVA VIDA: ' + C().nome.toUpperCase()); sub(`Agora você é ${rankName()}.`, 4); nextMissionAt = gtime + 3; return; }
  S = defaultState(); S.career = pickCareer; S.gender = pickGender; S.skin = pickSkin; S.name = ($('pname').value.trim() || (pickGender === 'f' ? 'Rafa' : 'Zé')).slice(0, 20);
  const s0 = $('story0').value.trim(); if (s0) S.story.push({ q: 'u', t: s0 });
  startGame();
};
function startGame() {
  $('hud').classList.remove('hide'); Audio.station = S.radio || 0; spawnPlayer(); running = true; paused = false; setTime(S.time);
  toast(`${C().icon} ${C().nome.toUpperCase()}`, '#ffd23a', 3); sub(`${S.name}, ${rankName()}. ${isTouch ? 'Use o joystick e os botões.' : 'Clique na tela para mirar com o mouse.'}`, 6);
  setMissionUI('Livre', 'Sua primeira missão chega em instantes…'); nextMissionAt = gtime + 4; renderStory();
}

// ---------- dia e noite ----------
const sunDir = new THREE.Vector3(); const cDay = new THREE.Color(0xa9c8e2), cDusk = new THREE.Color(0xd9865a), cNight = new THREE.Color(0x0b1020); const tmpC = new THREE.Color();
let dayF = 1;
function setTime(h) {
  S.time = (h + 24) % 24; const el = Math.sin((S.time - 6) / 12 * Math.PI) * 72; const az = (S.time - 6) / 12 * 180 - 90;
  const phi = THREE.MathUtils.degToRad(90 - Math.max(el, -8)), th = THREE.MathUtils.degToRad(az); sunDir.setFromSphericalCoords(1, phi, th);
  skyU.sunPosition.value.copy(sunDir);
  const day = THREE.MathUtils.smoothstep(el, -6, 10), dusk = Math.max(0, 1 - Math.abs(el - 4) / 12) * (el > -6 ? 1 : 0); dayF = day;
  sun.intensity = 0.2 + 2.0 * day; sun.color.setRGB(1, 0.82 + 0.18 * (1 - dusk), 0.62 + 0.38 * (1 - dusk)); if (day < 0.1) sun.color.setRGB(0.55, 0.65, 1);
  hemi.intensity = 0.12 + 0.5 * day; hemi.color.setRGB(0.5 + 0.3 * day, 0.6 + 0.3 * day, 0.85 + 0.15 * day);
  tmpC.copy(cNight).lerp(cDay, day).lerp(cDusk, dusk * 0.5); scene.fog.color.copy(tmpC);
  renderer.toneMappingExposure = 0.7 + 0.2 * day;
  const night = 1 - day;
  if (W) { W.bMat.emissiveIntensity = night * 0.9; W.lampGlow.material.opacity = night; W.lampPools.material.opacity = night * 0.55; W.favelaGlow.material.opacity = night; W.stars.material.opacity = night; W.cristoMat.emissiveIntensity = night * 0.5; W.beacons.material.opacity = 0.3 + night * 0.7; }
  LIGHT_MATS.head.emissiveIntensity = 0.3 + night * 1.6; LIGHT_MATS.tail.emissiveIntensity = 0.4 + night * 2.5;
  if (bloom) bloom.strength = 0.2 + night * 0.4;
}

// ---------- minimapa ----------
let mmOff = null; const MMS = 1600, MMO = 800;
function buildMinimap() {
  mmOff = document.createElement('canvas'); mmOff.width = mmOff.height = MMS; const g = mmOff.getContext('2d');
  const img = g.createImageData(MMS, MMS);
  for (let y = 0; y < MMS; y += 4) for (let x = 0; x < MMS; x += 4) {
    const wx = x - MMO, wz = y - MMO; const h = H(wx, wz); let c;
    if (h < WD.WATER_Y) c = [30, 90, 140]; else if (wz > 184 && h < 3) c = [220, 200, 150]; else if (WD.cityMask(wx, wz) > 0.6) c = [70, 70, 76]; else { const v = Math.min(1, h / 120); c = [40 + v * 40, 90 - v * 20, 45]; }
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) { const i = ((y + dy) * MMS + x + dx) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255; }
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = '#c9c9c9'; for (const z of ZS) g.fillRect(XS[0] - 8 + MMO, z - 8 + MMO, XS[XS.length - 1] - XS[0] + 16, 16); for (const x of XS) g.fillRect(x - 8 + MMO, ZS[0] - 8 + MMO, 16, ZS[ZS.length - 1] - ZS[0] + 16);
  g.fillStyle = '#2a2a30'; for (const b of WD.BOXES) if (b.tag === 'bld') g.fillRect(b.minx + MMO, b.minz + MMO, b.maxx - b.minx, b.maxz - b.minz);
  g.font = 'bold 22px system-ui'; g.fillStyle = '#ffd23a'; g.textAlign = 'center';
  for (const [k, p] of Object.entries(POI)) { g.beginPath(); g.arc(p.x + MMO, p.z + MMO, 6, 0, 7); g.fill(); }
}
const mmc = $('mm').getContext('2d');
function drawMinimap() {
  if (!mmOff) return; const g = mmc; const S2 = 300; const sc = 0.55; const p = P.car ? P.car.pos : P.pos;
  g.save(); g.clearRect(0, 0, S2, S2); g.beginPath(); g.arc(150, 150, 150, 0, 7); g.clip(); g.fillStyle = '#123'; g.fillRect(0, 0, S2, S2);
  g.translate(150, 150); g.rotate(camYaw + Math.PI); g.scale(1 / sc, 1 / sc); g.drawImage(mmOff, -(p.x + MMO), -(p.z + MMO));
  const dot = (q, col, r) => { g.fillStyle = col; g.beginPath(); g.arc(q.x - p.x, q.z - p.z, r * sc, 0, 7); g.fill(); };
  for (const c of cars) if (c.ai === 'police') dot(c.pos, Math.floor(gtime * 4) % 2 ? '#ff2a2a' : '#2a6bff', 9);
  if (M && marker.visible) { const t = marker.position; const dx = t.x - p.x, dz = t.z - p.z, dd = Math.hypot(dx, dz); const lim = 140 * sc; const k = dd > lim ? lim / dd : 1; dot({ x: p.x + dx * k, z: p.z + dz * k }, '#ffd23a', 11); }
  g.restore();
  g.save(); g.translate(150, 150); g.fillStyle = '#fff'; g.beginPath(); const yy = (P.car ? P.car.yaw : P.yaw) - camYaw; g.rotate(-yy + Math.PI); g.moveTo(0, -14); g.lineTo(10, 12); g.lineTo(0, 6); g.lineTo(-10, 12); g.closePath(); g.fill(); g.restore();
  g.fillStyle = '#fff'; g.font = 'bold 22px system-ui'; g.textAlign = 'center'; g.save(); g.translate(150, 150); g.rotate(camYaw + Math.PI); g.fillText('N', 0, -120); g.restore();
}

// ---------- câmera ----------
const camTarget = new THREE.Vector3(), camWant = new THREE.Vector3();
function updateCamera(dt) {
  let dist, hgt;
  if (P.car) {
    const c = P.car; dist = c.type === 'bus' ? 15 : 8.5 + Math.min(4, Math.abs(c.speed) / 12); hgt = 1.4;
    if (gtime - lastLook > 1.4 && Math.abs(c.speed) > 2) camYaw += wrapA((c.speed < -1 ? c.yaw + Math.PI : c.yaw) - camYaw) * Math.min(1, dt * 3);
    camTarget.set(c.pos.x, c.pos.y + 1.6, c.pos.z);
  } else { dist = 4.6; hgt = 1.55; camTarget.set(P.pos.x, P.pos.y + hgt, P.pos.z); }
  const cp = Math.cos(camPitch), spch = Math.sin(camPitch);
  camWant.set(camTarget.x - Math.sin(camYaw) * dist * cp, camTarget.y + dist * spch + 0.4, camTarget.z - Math.cos(camYaw) * dist * cp);
  const gy = H(camWant.x, camWant.z) + 0.6; if (camWant.y < gy) camWant.y = gy;
  const k = 1 - Math.exp(-dt * (P.car ? 8 : 14)); camera.position.lerp(camWant, k);
  if (shake > 0) { camera.position.x += (Math.random() - .5) * shake * 0.6; camera.position.y += (Math.random() - .5) * shake * 0.6; shake = Math.max(0, shake - dt * 2); }
  camera.lookAt(camTarget);
  const fov = P.car ? 62 + Math.min(14, Math.abs(P.car.speed) * 0.25) : 62; if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
}

// ---------- laço principal ----------
let last = performance.now(), hudT = 0, fpsA = 60;
function update(dt) {
  gtime += dt; readInput();
  setTime(S.time + dt * (24 / 720));
  envT += dt; if (envT > (Q.low ? 50 : 20)) { envT = 0; updateEnv(); }
  if (P.atkCD > 0) P.atkCD -= dt;
  if (flashL && flashL.intensity > 0) flashL.intensity = Math.max(0, flashL.intensity - dt * 400);
  if (P.car) updateDrive(dt); else updateFoot(dt);
  updateCars(dt); updatePeds(dt); updatePolice(dt); updateMission(dt);
  if (S.hp <= 0) knockedOut(); if (P.car && P.car.hp <= 0 && Math.random() < dt * 0.3) { S.hp -= 15; }
  if (S.wanted === 0 && S.hp < 100) S.hp = Math.min(100, S.hp + dt * 3);
  // água e detalhes
  W.water.material.userData.t.value = gtime; W.foam.position.z = 234.5 + Math.sin(gtime * 0.8) * 1.5; W.foam.material.opacity = 0.35 + Math.sin(gtime * 0.8 + 1) * 0.2;
  const cb = W.cable; const u = (Math.sin(gtime * 0.05) + 1) / 2; cb.mesh.position.lerpVectors(cb.a, cb.b, u).y -= 2;
  for (const k of W.kites) { const d = k.userData; k.position.set(d.bx + Math.sin(gtime * 0.3 + d.ph) * 8, d.by + Math.sin(gtime * 1.3 + d.ph) * 2, d.bz + Math.cos(gtime * 0.25 + d.ph) * 8); k.rotation.y = gtime * 0.5 + d.ph; }
  if (Q.shadow) { const p = P.car ? P.car.pos : P.pos; const ld = sunDir.y > 0.05 ? sunDir : new THREE.Vector3(-sunDir.x, -sunDir.y, -sunDir.z); sun.position.set(p.x + ld.x * 200, p.y + Math.max(30, ld.y * 200), p.z + ld.z * 200); sun.target.position.copy(p); }
  else { sun.position.copy(sunDir).multiplyScalar(300); }
  updateCamera(dt); if (window.__dbgCam) { camera.position.copy(window.__dbgCam[0]); camera.lookAt(window.__dbgCam[1]); }
  cross.style.display = !P.car && C().gun && !isTouch ? 'block' : 'none';
  saveT += dt; if (saveT > 30) { saveT = 0; save(); }
  hudT -= dt; if (hudT <= 0) { hudT = 0.12; updateHUD(); }
}
function updateHUD() {
  $('money').textContent = 'R$ ' + S.money.toLocaleString('pt-BR');
  $('stars').innerHTML = '<b>' + '★'.repeat(S.wanted) + '</b>' + '★'.repeat(5 - S.wanted);
  $('hp').style.width = clamp(S.hp, 0, 100) + '%';
  $('career').textContent = `${C().icon} ${rankName()}${S.career === 'politico' ? ' • ' + S.votos.toLocaleString('pt-BR') + ' votos' : ''}`;
  const h = Math.floor(S.time), mi = Math.floor((S.time - h) * 60); $('clock').textContent = `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
  const sp = $('speed'); if (P.car) { sp.classList.remove('hide'); sp.textContent = Math.round(Math.abs(P.car.speed) * 3.6) + ' km/h'; } else sp.classList.add('hide');
  drawMinimap();
}
function loop(now) {
  requestAnimationFrame(loop); let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) toastEl.style.opacity = 0; } if (subT > 0) { subT -= dt; if (subT <= 0) subEl.style.opacity = 0; }
  if (running && !paused) { try { update(dt); } catch (e) { if (!window.__errs) window.__errs = []; if (window.__errs.length < 20) { window.__errs.push(String(e && e.stack || e)); console.error(e); } } }
  else if (!running) { const t = now / 1000; camera.position.set(Math.sin(t * 0.05) * 260, 70, 330 + Math.cos(t * 0.05) * 60); camera.lookAt(0, 20, 0); if (W) W.water.material.userData.t.value = t; }
  if (composer) composer.render(); else renderer.render(scene, camera);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (running) { save(); paused = true; } } else if (running && $('phone').classList.contains('hide') && $('sCareer').classList.contains('hide') && !choiceEl) paused = false; last = performance.now(); });
window.__rv = { get S() { return S; }, set camYaw(v) { camYaw = v; }, THREE, P, addWanted, procMission, askNarrator, attack, enterCar, nearestCar, cars, peds, get M() { return M; }, POI, newMission, setTime, teleport, IN, K };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
load().catch((e) => { $('lt').textContent = 'Erro ao carregar: ' + e.message; console.error(e); });
