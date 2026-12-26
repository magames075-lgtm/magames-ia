// NEXUS FIGHT — jogo de luta 2D em HTML5 Canvas (sem bibliotecas)
'use strict';
const W = 1280, H = 720, GROUND = 628, WORLD_W = 1760;
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let DPR = 1, scale = 1, offX = 0, offY = 0;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = innerWidth * DPR; cv.height = innerHeight * DPR;
  scale = Math.min(cv.width / W, cv.height / H);
  offX = (cv.width - W * scale) / 2; offY = (cv.height - H * scale) / 2;
}
addEventListener('resize', resize); resize();

// ---------- utilidades ----------
const rad = d => d * Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const easeOutBack = t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;

// ---------- assets ----------
const STAGES = [
  { name: 'NEON ROOFTOP', src: 'assets/stage_neon.jpg', fx: 'rain', floor: '#0b0a1a', reflect: true, tint: 'rgba(120,40,255,0.10)' },
  { name: 'TEMPLO DO SOL', src: 'assets/stage_temple.jpg', fx: 'petals', floor: '#2a160c', reflect: false, tint: 'rgba(255,140,40,0.08)' },
];
STAGES.forEach(s => { s.img = new Image(); s.img.src = s.src; });

const CHARS = [
  { name: 'KAI', title: 'O Relâmpago', c1: '#2ef2ff', c2: '#0a84ff', skin: '#e9b98f', hair: '#14161f', pants: '#1b2340', speed: 1.18, power: 0.9, hp: 1000, proj: '#2ef2ff', belt: '#111111', style: 'gi', hairStyle: 'spiky', band: true, wrap: '#f1f1f1', shoe: '#222', eye: '#1b6b8a' },
  { name: 'RYDA', title: 'A Fúria Rubra', c1: '#ff2e88', c2: '#ff7a18', skin: '#c98a62', hair: '#b0103c', pants: '#2a2236', speed: 0.98, power: 1.12, hp: 1000, proj: '#ff2e88', belt: '#ff2e88', style: 'crop', hairStyle: 'ponytail', band: false, wrap: '#ff2e88', shoe: '#f4f4f4', eye: '#5a2d12' },
  { name: 'TORK', title: 'Punho de Aço', c1: '#7dff4a', c2: '#1f6b3a', skin: '#8a5a3c', hair: '#0d0d0d', pants: '#3a4a2a', speed: 0.86, power: 1.3, hp: 1150, proj: '#7dff4a', belt: '#7dff4a', big: 1.1, style: 'tank', hairStyle: 'buzz', beard: true, band: false, wrap: '#d8d8d8', shoe: '#3a2a1a', eye: '#2a1a0a' },
];

// ---------- áudio sintetizado ----------
let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); }
function noise(dur, freq, gain, type = 'lowpass') {
  if (!AC) return; const t = AC.currentTime;
  const b = AC.createBuffer(1, AC.sampleRate * dur, AC.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
  const s = AC.createBufferSource(); s.buffer = b; const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = AC.createGain(); g.gain.value = gain; s.connect(f); f.connect(g); g.connect(AC.destination); s.start(t);
}
function tone(f1, f2, dur, gain, type = 'sine') {
  if (!AC) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + dur);
}
const SFX = {
  whoosh: () => noise(0.12, 1800, 0.18, 'bandpass'),
  hit: () => { noise(0.14, 900, 0.5); tone(180, 60, 0.15, 0.5, 'square'); },
  heavy: () => { noise(0.25, 600, 0.7); tone(120, 35, 0.3, 0.7, 'sawtooth'); },
  block: () => { tone(900, 500, 0.08, 0.25, 'triangle'); noise(0.06, 3000, 0.2, 'highpass'); },
  proj: () => { tone(300, 900, 0.35, 0.25, 'sawtooth'); noise(0.3, 1200, 0.15, 'bandpass'); },
  super: () => { tone(80, 600, 0.8, 0.4, 'sawtooth'); tone(160, 1200, 0.8, 0.2, 'square'); },
  ko: () => { tone(400, 40, 1.2, 0.6, 'sawtooth'); noise(0.9, 400, 0.6); },
  select: () => tone(600, 900, 0.08, 0.2, 'triangle'),
  jump: () => tone(200, 420, 0.12, 0.12, 'triangle'),
  bell: () => { tone(880, 860, 0.9, 0.3, 'sine'); tone(1320, 1300, 0.7, 0.15, 'sine'); },
};
function speak(txt) { try { const u = new SpeechSynthesisUtterance(txt); u.lang = 'en-US'; u.rate = 0.85; u.pitch = 0.6; u.volume = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} }

// ---------- entrada ----------
const keys = {}, pressed = {};
addEventListener('keydown', e => { if (!keys[e.code]) pressed[e.code] = true; keys[e.code] = true; audio(); if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', e => { keys[e.code] = false; });
const touch = { joy: null, jx: 0, jy: 0, btn: {}, btnPressed: {} };
const BTNS = [
  { id: 'P', label: 'SOCO', x: 1035, y: 600, r: 56, col: '#2ef2ff' },
  { id: 'K', label: 'CHUTE', x: 1160, y: 520, r: 56, col: '#ff2e88' },
  { id: 'S', label: 'ESPECIAL', x: 1050, y: 450, r: 48, col: '#ffb020' },
  { id: 'B', label: 'DEFESA', x: 1175, y: 655, r: 42, col: '#9aa4ff' },
];
let tapQueue = [];
function toLogical(cx, cy) { return { x: (cx * DPR - offX) / scale, y: (cy * DPR - offY) / scale }; }
function handleTouches(e) {
  e.preventDefault(); audio();
  const now = {}; let joyFound = false;
  for (const t of e.touches) {
    const p = toLogical(t.clientX, t.clientY);
    if (touch.joy && t.identifier === touch.joy.id) { joyFound = true; const dx = p.x - touch.joy.x, dy = p.y - touch.joy.y, m = Math.hypot(dx, dy), k = Math.min(1, m / 70); touch.jx = m ? dx / m * k : 0; touch.jy = m ? dy / m * k : 0; continue; }
    let hit = false;
    for (const b of BTNS) if (Math.hypot(p.x - b.x, p.y - b.y) < b.r * 1.25) { now[b.id] = true; hit = true; }
    if (!hit && p.x < W * 0.5 && !touch.joy && e.type === 'touchstart' && scene === 'fight') { touch.joy = { id: t.identifier, x: p.x, y: p.y }; joyFound = true; }
  }
  if (!joyFound) { touch.joy = null; touch.jx = touch.jy = 0; }
  for (const id in now) if (!touch.btn[id]) touch.btnPressed[id] = true;
  touch.btn = now;
}
cv.addEventListener('touchstart', e => { for (const t of e.changedTouches) tapQueue.push(toLogical(t.clientX, t.clientY)); handleTouches(e); }, { passive: false });
cv.addEventListener('touchmove', handleTouches, { passive: false });
cv.addEventListener('touchend', handleTouches, { passive: false });
cv.addEventListener('touchcancel', handleTouches, { passive: false });
cv.addEventListener('mousedown', e => { audio(); tapQueue.push(toLogical(e.clientX, e.clientY)); });

function playerInput() {
  const L = keys.KeyA || keys.ArrowLeft || touch.jx < -0.35, R = keys.KeyD || keys.ArrowRight || touch.jx > 0.35;
  const U = pressed.KeyW || pressed.ArrowUp || pressed.Space || (touch.jy < -0.55 && !touch.jumpHeld);
  touch.jumpHeld = touch.jy < -0.55;
  const D = keys.KeyS || keys.ArrowDown || touch.jy > 0.55;
  const inp = { left: L, right: R, up: U, down: D,
    p: pressed.KeyJ || pressed.KeyZ || touch.btnPressed.P, k: pressed.KeyK || pressed.KeyX || touch.btnPressed.K,
    s: pressed.KeyL || pressed.KeyC || touch.btnPressed.S, block: keys.KeyI || keys.ShiftLeft || touch.btn.B };
  return inp;
}
function clearPressed() { for (const k in pressed) delete pressed[k]; touch.btnPressed = {}; }

// ---------- poses (ângulos em graus: 0 = para baixo, + = para frente) ----------
const P = {
  idle:   { t: 8, h: 0, ua1: 40, fa1: 150, ua2: 15, fa2: 160, th1: 22, sh1: -4, th2: -18, sh2: -28, drop: 8 },
  idle2:  { t: 10, h: 3, ua1: 44, fa1: 155, ua2: 18, fa2: 165, th1: 24, sh1: -8, th2: -16, sh2: -32, drop: 13 },
  walkA:  { t: 10, h: 0, ua1: 45, fa1: 150, ua2: 20, fa2: 160, th1: 38, sh1: 10, th2: -30, sh2: -50, drop: 6 },
  walkB:  { t: 10, h: 0, ua1: 40, fa1: 150, ua2: 15, fa2: 160, th1: -15, sh1: -45, th2: 25, sh2: 5, drop: 10 },
  crouch: { t: 22, h: 6, ua1: 55, fa1: 160, ua2: 35, fa2: 165, th1: 85, sh1: -10, th2: 30, sh2: -80, drop: 48 },
  jump:   { t: 5, h: 0, ua1: 60, fa1: 165, ua2: 30, fa2: 170, th1: 75, sh1: -30, th2: 15, sh2: -70, drop: 0 },
  punch:  { t: 18, h: 4, ua1: 92, fa1: 90, ua2: 12, fa2: 150, th1: 35, sh1: 5, th2: -30, sh2: -30, drop: 12 },
  punch2: { t: 22, h: 5, ua1: 40, fa1: 150, ua2: 95, fa2: 88, th1: 40, sh1: 8, th2: -35, sh2: -35, drop: 14 },
  kick:   { t: -18, h: -4, ua1: 55, fa1: 160, ua2: -10, fa2: 120, th1: 98, sh1: 92, th2: -8, sh2: -8, drop: 2 },
  lowkick:{ t: 25, h: 6, ua1: 60, fa1: 160, ua2: 30, fa2: 165, th1: 92, sh1: 90, th2: 40, sh2: -85, drop: 55 },
  airkick:{ t: -10, h: 0, ua1: 70, fa1: 170, ua2: 0, fa2: 120, th1: 75, sh1: 70, th2: 20, sh2: -60, drop: 0 },
  special:{ t: 14, h: 4, ua1: 90, fa1: 90, ua2: 84, fa2: 87, th1: 40, sh1: 0, th2: -40, sh2: -40, drop: 18 },
  charge: { t: -8, h: -4, ua1: -40, fa1: -10, ua2: -55, fa2: -20, th1: 30, sh1: 0, th2: -30, sh2: -30, drop: 16 },
  block:  { t: -4, h: -6, ua1: 75, fa1: 172, ua2: 62, fa2: 176, th1: 20, sh1: -10, th2: -25, sh2: -30, drop: 14 },
  hit:    { t: -28, h: -22, ua1: -25, fa1: 10, ua2: -45, fa2: 0, th1: 20, sh1: 0, th2: -20, sh2: -10, drop: 10 },
  down:   { t: -88, h: -8, ua1: -115, fa1: -100, ua2: -80, fa2: -95, th1: 88, sh1: 92, th2: 80, sh2: 95, drop: 86 },
  win:    { t: 6, h: -6, ua1: 172, fa1: 178, ua2: 20, fa2: 150, th1: 18, sh1: 0, th2: -18, sh2: -10, drop: 4 },
  dash:   { t: 28, h: 6, ua1: 20, fa1: 80, ua2: -20, fa2: 60, th1: 50, sh1: 0, th2: -55, sh2: -40, drop: 18 },
};
const PK = Object.keys(P.idle);
function blend(a, b, t) { const o = {}; for (const k of PK) o[k] = lerp(a[k], b[k], t); return o; }

// ---------- golpes ----------
const MOVES = {
  punch:  { pose: 'punch',  start: 4, active: 4, rec: 9,  dmg: 55, stun: 16, kb: 4,  limb: 'fist1', r: 26, lvl: 'mid', sfx: 'hit',  shake: 0.18, stop: 4 },
  punch2: { pose: 'punch2', start: 4, active: 4, rec: 10, dmg: 60, stun: 17, kb: 5,  limb: 'fist2', r: 26, lvl: 'mid', sfx: 'hit',  shake: 0.2,  stop: 5 },
  kick:   { pose: 'kick',   start: 7, active: 5, rec: 15, dmg: 90, stun: 22, kb: 12, limb: 'foot1', r: 30, lvl: 'mid', sfx: 'heavy', shake: 0.35, stop: 8 },
  lowkick:{ pose: 'lowkick',start: 6, active: 5, rec: 16, dmg: 70, stun: 20, kb: 6,  limb: 'foot1', r: 30, lvl: 'low', sfx: 'heavy', shake: 0.25, stop: 6, knock: true },
  airkick:{ pose: 'airkick',start: 4, active: 12,rec: 4,  dmg: 80, stun: 20, kb: 8,  limb: 'foot1', r: 32, lvl: 'high',sfx: 'heavy', shake: 0.3,  stop: 7 },
  special:{ pose: 'special',start: 12,active: 1, rec: 22, proj: true, dmg: 95, stun: 22, kb: 10, cost: 0, cd: 70 },
};

// ---------- partículas / efeitos ----------
let parts = [], texts = [], rings = [], projs = [];
function sparks(x, y, col, n = 14, spd = 9) {
  for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2), s = rnd(spd * 0.3, spd); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, life: rnd(14, 28), max: 28, col, kind: 'spark', w: rnd(2, 4) }); }
  rings.push({ x, y, r: 6, max: 70 + n * 2, life: 16, col });
  parts.push({ x, y, vx: 0, vy: 0, life: 6, max: 6, col: '#fff', kind: 'flash', w: 80 });
}
function dust(x, y, n = 8) { for (let i = 0; i < n; i++) parts.push({ x: x + rnd(-20, 20), y, vx: rnd(-3, 3), vy: rnd(-2.5, -0.5), life: rnd(20, 40), max: 40, col: 'rgba(200,200,220,', kind: 'dust', w: rnd(8, 18) }); }
function popText(x, y, txt, col, size = 34) { texts.push({ x, y, txt, col, size, life: 50, max: 50 }); }

let camera = { x: WORLD_W / 2, zoom: 1, trauma: 0, sx: 0, sy: 0 };
let hitstop = 0, slowmo = 0, flashA = 0, darken = 0;
function addTrauma(v) { camera.trauma = Math.min(1, camera.trauma + v); }

// ---------- lutador ----------
class Fighter {
  constructor(ch, x, face, isCPU, idx) {
    this.ch = ch; this.x = x; this.y = GROUND; this.vx = 0; this.vy = 0; this.face = face; this.cpu = isCPU; this.idx = idx;
    this.s = 1.18 * (ch.big || 1); this.hpMax = ch.hp; this.hp = ch.hp; this.hpLag = ch.hp; this.meter = 0;
    this.state = 'idle'; this.st = 0; this.move = null; this.hitDone = false; this.pose = { ...P.idle }; this.cd = 0;
    this.combo = 0; this.comboT = 0; this.flash = 0; this.trail = []; this.wins = 0; this.chain = 0; this.blocking = false; this.inv = 0; this.ai = { t: 0, plan: null };
  }
  get onGround() { return this.y >= GROUND - 0.1; }
  joints() {
    const p = this.pose, s = this.s, f = this.face;
    const v = (x, y, a, L, up) => up ? [x + Math.sin(rad(a)) * L * s * f, y - Math.cos(rad(a)) * L * s] : [x + Math.sin(rad(a)) * L * s * f, y + Math.cos(rad(a)) * L * s];
    const hip = [this.x, this.y - (96 - p.drop) * s];
    const neck = v(hip[0], hip[1], p.t, 72, true);
    const head = v(neck[0], neck[1], p.t + p.h, 24, true);
    const sh = v(hip[0], hip[1], p.t, 64, true);
    const sh2 = [sh[0] - 8 * f * s, sh[1] + 2];
    const el1 = v(sh[0], sh[1], p.ua1, 40), fist1 = v(el1[0], el1[1], p.fa1, 38);
    const el2 = v(sh2[0], sh2[1], p.ua2, 40), fist2 = v(el2[0], el2[1], p.fa2, 38);
    const hip1 = [hip[0] + 6 * f * s, hip[1]], hip2 = [hip[0] - 6 * f * s, hip[1]];
    const kn1 = v(hip1[0], hip1[1], p.th1, 48), foot1 = v(kn1[0], kn1[1], p.sh1, 48);
    const kn2 = v(hip2[0], hip2[1], p.th2, 48), foot2 = v(kn2[0], kn2[1], p.sh2, 48);
    return { hip, neck, head, sh, sh2, el1, fist1, el2, fist2, hip1, hip2, kn1, foot1, kn2, foot2 };
  }
  hurtbox() { const crouch = this.state === 'crouch' || (this.move && this.move.pose === 'lowkick'); const h = (crouch ? 130 : 200) * this.s; return { x: this.x - 34 * this.s, y: this.y - h, w: 68 * this.s, h }; }
  setState(s) { if (this.state !== s) { this.state = s; this.st = 0; } }
  startMove(name) {
    const m = MOVES[name]; if (m.proj && this.cd > 0) return;
    this.move = { ...m, name }; this.hitDone = false; this.setState('attack'); SFX.whoosh();
    if (m.proj) this.cd = m.cd;
  }
  takeHit(att, m, hx, hy) {
    const dir = att.x < this.x ? 1 : -1;
    const canBlock = this.blocking && this.onGround && (this.state === 'idle' || this.state === 'block' || this.state === 'walk' || this.state === 'crouch') && (m.lvl !== 'low' || this.state === 'crouch' || true);
    if (canBlock && m.lvl !== 'super') {
      this.setState('block'); this.blockT = 10; this.vx = dir * m.kb * 0.6; this.hp -= Math.round(m.dmg * 0.08);
      sparks(hx, hy, '#9ad4ff', 8, 6); SFX.block(); hitstop = 3; this.meter = Math.min(100, this.meter + 4); return 'block';
    }
    const scaleC = Math.max(0.45, 1 - att.combo * 0.1);
    const dmg = Math.round(m.dmg * att.ch.power * scaleC);
    this.hp = Math.max(0, this.hp - dmg); this.flash = 8; this.move = null;
    att.combo = att.comboT > 0 ? att.combo + 1 : 1; att.comboT = 60; att.meter = Math.min(100, att.meter + 8); this.meter = Math.min(100, this.meter + 5);
    if (att.combo >= 2) popText(att.x + att.face * 60, att.y - 260, att.combo + ' HITS', att.ch.c1, 40 + Math.min(att.combo, 8) * 3);
    popText(hx, hy - 20, '' + dmg, '#fff', 26);
    const col = m.lvl === 'super' ? '#fff' : att.ch.c1;
    sparks(hx, hy, col, m.dmg > 80 ? 24 : 14, m.dmg > 80 ? 13 : 9);
    SFX[m.sfx || 'hit'](); addTrauma(m.shake || 0.2); hitstop = m.stop || 5;
    if (this.hp <= 0) { this.setState('down'); this.vx = dir * 9; this.vy = -12; this.y -= 2; return 'ko'; }
    if (m.knock || !this.onGround || m.lvl === 'super') { this.setState('down'); this.vx = dir * (m.kb * 0.7); this.vy = -9; this.y -= 2; dust(this.x, GROUND); return 'hit'; }
    this.setState('hit'); this.stun = m.stun; this.vx = dir * m.kb; return 'hit';
  }
  update(inp, opp) {
    this.st++; if (this.flash) this.flash--; if (this.cd) this.cd--; if (this.comboT) this.comboT--; else this.combo = 0; if (this.inv) this.inv--;
    this.hpLag = this.hpLag > this.hp ? this.hpLag - Math.max(2, (this.hpLag - this.hp) * 0.03) * (this.st > 0 ? 1 : 0) : this.hp;
    if (this.state !== 'attack' && this.state !== 'hit' && this.state !== 'down' && this.state !== 'win' && this.state !== 'super' && this.onGround) this.face = opp.x > this.x ? 1 : -1;
    const sp = 5.2 * this.ch.speed; let target = P.idle, tb = 0.3;
    const back = this.face === 1 ? inp.left : inp.right, fwd = this.face === 1 ? inp.right : inp.left;
    this.blocking = !!inp.block || (back && this.onGround && opp.state === 'attack') || (back && projs.some(p => p.owner !== this && Math.abs(p.x - this.x) < 260));
    switch (this.state) {
      case 'idle': case 'walk': case 'crouch': case 'block': {
        if (this.state === 'block') { target = P.block; if (--this.blockT > 0) break; this.setState('idle'); }
        if (fight.lock) { target = blend(P.idle, P.idle2, (Math.sin(this.st * 0.08) + 1) / 2); this.vx *= 0.8; break; }
        if (inp.s && this.meter >= 100) { this.doSuper(opp); break; }
        if (inp.s) { this.startMove('special'); break; }
        if (inp.down) { this.setState('crouch'); target = this.blocking ? { ...P.crouch, ua1: 80, fa1: 175 } : P.crouch; this.vx *= 0.7; if (inp.k || inp.p) this.startMove('lowkick'); break; }
        if (this.state === 'crouch') this.setState('idle');
        if (inp.p) { this.startMove(this.chain % 2 ? 'punch2' : 'punch'); this.chain++; break; }
        if (inp.k) { this.startMove('kick'); break; }
        if (inp.up) { this.vy = -17.5; this.vx = (fwd ? 1 : back ? -1 : 0) * this.face * sp * 1.1; this.setState('jump'); SFX.jump(); dust(this.x, GROUND, 6); break; }
        if (inp.block) { target = P.block; this.vx *= 0.7; break; }
        if (fwd || back) { this.setState('walk'); this.vx = (fwd ? 1 : -0.75) * this.face * sp; const c = (Math.sin(this.st * 0.22 * this.ch.speed) + 1) / 2; target = blend(P.walkA, P.walkB, c); tb = 0.35; if (back && this.blocking) target = P.block; }
        else { this.setState('idle'); this.vx *= 0.75; target = blend(P.idle, P.idle2, (Math.sin(this.st * 0.08) + 1) / 2); }
        if (this.st % 60 === 0) this.chain = 0;
        break;
      }
      case 'jump': {
        target = P.jump; tb = 0.25;
        if ((inp.k || inp.p) && !this.airDone) { this.startMove('airkick'); this.airDone = true; }
        break;
      }
      case 'attack': {
        const m = this.move; if (!m) { this.setState('idle'); break; }
        const t = this.st, total = m.start + m.active + m.rec;
        target = t < m.start ? blend(P.idle, P[m.pose], 0.55) : t < m.start + m.active ? P[m.pose] : blend(P[m.pose], P.idle, (t - m.start - m.active) / m.rec);
        tb = t < m.start + m.active ? 0.6 : 0.25;
        if (m.name === 'special' && t < m.start) target = blend(P.charge, P.special, t / m.start);
        if (this.onGround && m.name !== 'airkick') this.vx *= 0.82; if (t === m.start && this.onGround && !m.proj) this.vx += this.face * 3.5;
        if (m.proj && t === m.start) { projs.push(new Proj(this)); SFX.proj(); }
        if (!m.proj && t >= m.start && t < m.start + m.active && !this.hitDone) this.checkHit(opp, m);
        // cancelamento em combo: soco -> chute / especial
        if (this.hitDone && t > m.start + m.active && (inp.k || inp.p || inp.s) && !m.proj && m.name !== 'kick') {
          if (inp.s) { if (this.meter >= 100) { this.doSuper(opp); break; } this.move = null; this.startMove('special'); break; }
          this.move = null; inp.k ? this.startMove('kick') : (this.startMove(this.chain % 2 ? 'punch2' : 'punch'), this.chain++); break;
        }
        if (m.name === 'airkick') { if (this.onGround) { this.move = null; this.setState('idle'); dust(this.x, GROUND); } }
        else if (t >= total) { this.move = null; this.setState(this.onGround ? 'idle' : 'jump'); }
        break;
      }
      case 'hit': target = P.hit; tb = 0.5; this.vx *= 0.86; if (--this.stun <= 0) this.setState('idle'); break;
      case 'down': {
        target = P.down; tb = 0.18; if (this.onGround) { this.vx *= 0.82; if (this.st === 1 || (this.vy === 0 && this.bounced !== true)) {} }
        if (this.hp > 0 && this.st > 55 && this.onGround) { this.setState('idle'); this.inv = 30; dust(this.x, GROUND, 10); }
        break;
      }
      case 'super': this.updSuper(opp); target = this.superPose || P.dash; tb = 0.5; break;
      case 'win': target = blend(P.win, { ...P.win, drop: 10, ua1: 160 }, (Math.sin(this.st * 0.1) + 1) / 2); this.vx *= 0.8; break;
    }
    // física
    if (this.state !== 'super' || this.onGround) this.vy += 0.9; this.x += this.vx; this.y += this.vy;
    if (this.y >= GROUND) { if (this.vy > 6 && this.state === 'down') { dust(this.x, GROUND, 12); addTrauma(0.15); SFX.heavy(); this.vy = -this.vy * 0.25; if (Math.abs(this.vy) < 3) this.vy = 0; } else { if (this.state === 'jump' && this.vy > 0) { dust(this.x, GROUND, 5); this.setState('idle'); } this.vy = 0; } this.y = Math.min(this.y, GROUND); if (this.y >= GROUND) { this.y = GROUND; this.airDone = false; } }
    this.x = clamp(this.x, 300, WORLD_W - 300);
    // separação entre lutadores
    const d = opp.x - this.x; if (Math.abs(d) < 70 && Math.abs(this.y - opp.y) < 150 && opp.state !== 'down' && this.state !== 'down') { const push = (70 - Math.abs(d)) / 2; this.x -= Math.sign(d || 1) * push; opp.x += Math.sign(d || 1) * push; }
    // distância máxima (câmera)
    if (Math.abs(opp.x - this.x) > 900) this.x = opp.x - Math.sign(opp.x - this.x) * 900;
    for (const k of PK) this.pose[k] = lerp(this.pose[k], target[k], tb);
    if (this.state === 'attack' || this.state === 'super' || (this.state === 'jump' && Math.abs(this.vx) > 3)) { if (this.st % 2 === 0) this.trail.push({ pose: { ...this.pose }, x: this.x, y: this.y, face: this.face, life: 10 }); }
    this.trail.forEach(t => t.life--); this.trail = this.trail.filter(t => t.life > 0);
  }
  checkHit(opp, m) {
    if (opp.inv || opp.state === 'down') return;
    const j = this.joints(), p = j[m.limb], hb = opp.hurtbox(), r = m.r * this.s;
    if (p[0] + r > hb.x && p[0] - r < hb.x + hb.w && p[1] + r > hb.y && p[1] - r < hb.y + hb.h) {
      this.hitDone = true; const res = opp.takeHit(this, m, clamp(p[0], hb.x, hb.x + hb.w), p[1]);
      if (res === 'ko') fight.onKO(this, opp);
    }
  }
  doSuper(opp) {
    this.meter = 0; this.setState('super'); this.superHits = 0; SFX.super(); darken = 50; slowmo = 0; addTrauma(0.3);
    popText(this.x, this.y - 300, 'SUPER!', this.ch.c1, 64); hitstop = 22; this.inv = 80; speak('Super');
    for (let i = 0; i < 40; i++) { const a = rnd(0, Math.PI * 2); parts.push({ x: this.x + Math.cos(a) * 160, y: this.y - 120 + Math.sin(a) * 160, vx: -Math.cos(a) * 6, vy: -Math.sin(a) * 6, life: 24, max: 24, col: this.ch.c1, kind: 'spark', w: 3 }); }
  }
  updSuper(opp) {
    const t = this.st;
    if (t < 14) { this.superPose = P.charge; this.vx = 0; return; }
    if (t < 30) { this.superPose = P.dash; this.vx = this.face * 22; }
    const near = Math.abs(opp.x - this.x) < 120 * this.s;
    if (near && t >= 14 && this.superHits < 6 && t % 7 === 0) {
      const poses = ['punch', 'punch2', 'kick', 'punch', 'punch2', 'kick']; this.superPose = P[poses[this.superHits]]; this.vx = this.face * 2;
      const last = this.superHits === 5;
      const m = { dmg: last ? 120 : 45, stun: 30, kb: last ? 16 : 2, lvl: 'super', sfx: last ? 'heavy' : 'hit', shake: last ? 0.6 : 0.2, stop: last ? 16 : 4 };
      opp.inv = 0; const j = this.joints();
      const res = opp.takeHit(this, m, opp.x - this.face * 20, j.fist1[1]); if (!last && res !== 'ko' && opp.hp > 0) { opp.setState('hit'); opp.stun = 30; opp.vx = this.face * 2; opp.vy = 0; opp.y = GROUND; }
      if (last) { flashA = 0.8; opp.vy = -14; }
      this.superHits++; if (res === 'ko') { fight.onKO(this, opp); }
    }
    if (t > 30 && !near && this.superHits === 0) this.vx *= 0.8;
    if (t > 75 || this.superHits >= 6 && t % 7 === 6) { this.setState('idle'); this.inv = 0; }
  }
  // ---------- desenho (anatomia humana estilizada) ----------
  draw(g, ghost = 0, poseOver, xo, yo, faceO) {
    const sv = { pose: this.pose, x: this.x, y: this.y, face: this.face };
    if (poseOver) { this.pose = poseOver; this.x = xo; this.y = yo; this.face = faceO; }
    const j = this.joints(), c = this.ch, s = this.s, f = this.face;
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (ghost) {
      g.globalAlpha = ghost; g.fillStyle = c.c1;
      const M = (a, b, w1, wm, w2) => { muscle(g, a, b, w1 * s, wm * s, w2 * s); g.fill(); };
      M(j.hip, j.neck, 16, 15, 22); M(j.sh, j.el1, 8, 9, 6.5); M(j.el1, j.fist1, 7, 8, 6); M(j.sh2, j.el2, 8, 9, 6.5); M(j.el2, j.fist2, 7, 8, 6);
      M(j.hip1, j.kn1, 13, 13, 9); M(j.kn1, j.foot1, 9, 9, 7); M(j.hip2, j.kn2, 13, 13, 9); M(j.kn2, j.foot2, 9, 9, 7);
      g.beginPath(); g.arc(j.head[0], j.head[1], 18 * s, 0, 7); g.fill(); g.globalAlpha = 1;
      if (poseOver) Object.assign(this, sv); return;
    }
    const fl = this.flash > 0 && this.flash % 2 === 0;
    const K = (col, amt = 0) => fl ? '#ffffff' : amt ? shadeCol(col, amt) : col;
    const skin = c.skin, pants = c.pants;
    const part = (a, b, w1, wm, w2, col, back, bulge = 0) => {
      const base = back ? shadeCol(col, -0.28) : col;
      muscle(g, a, b, w1 * s, wm * s, w2 * s, bulge);
      g.lineWidth = 4.5; g.strokeStyle = OUT; g.stroke();
      g.fillStyle = fl ? '#fff' : shadeGrad(g, a, b, wm * s, base); g.fill();
    };
    // ---- membros de trás ----
    this.legDraw(g, j.hip2, j.kn2, j.foot2, true, K, fl);
    part(j.sh2, j.el2, 8, 9.5, 6.5, skin, true, 0.25); part(j.el2, j.fist2, 7, 8.2, 5.5, skin, true, 0.15);
    this.fist(g, j.el2, j.fist2, true, fl);
    // ---- tronco ----
    this.torso(g, j, fl);
    // ---- perna da frente ----
    this.legDraw(g, j.hip1, j.kn1, j.foot1, false, K, fl);
    this.belt(g, j, fl);
    // ---- cabeça ----
    this.headDraw(g, j, fl);
    // ---- braço da frente ----
    g.fillStyle = fl ? '#fff' : shadeCol(skin, 0.05); g.strokeStyle = OUT; g.lineWidth = 4.5; g.beginPath(); g.arc(j.sh[0], j.sh[1], 11 * s, 0, 7); g.stroke(); g.fill();
    part(j.sh, j.el1, 9, 10.5, 7, skin, false, 0.3); part(j.el1, j.fist1, 7.5, 8.8, 5.8, skin, false, 0.15);
    if (c.style === 'gi') { muscle(g, j.sh, lerpP(j.sh, j.el1, 0.55), 11 * s, 12 * s, 11 * s); g.strokeStyle = OUT; g.lineWidth = 4; g.stroke(); g.fillStyle = K(c.c2); g.fill(); }
    this.fist(g, j.el1, j.fist1, false, fl);
    if (poseOver) Object.assign(this, sv);
  }
  legDraw(g, hip, kn, ft, back, K, fl) {
    const c = this.ch, s = this.s, d = back ? -0.3 : 0;
    const pc = fl ? '#fff' : shadeCol(c.pants, d);
    const P1 = () => { muscle(g, hip, kn, 14 * s, 14.5 * s, 10.5 * s, 0.1); g.lineWidth = 4.5; g.strokeStyle = OUT; g.stroke(); g.fillStyle = fl ? '#fff' : shadeGrad(g, hip, kn, 14 * s, pc); g.fill(); };
    const flare = c.style === 'tank' ? 8 : 11.5;
    P1();
    muscle(g, kn, ft, 10.5 * s, 11 * s, flare * s, 0.05); g.lineWidth = 4.5; g.strokeStyle = OUT; g.stroke(); g.fillStyle = fl ? '#fff' : shadeGrad(g, kn, ft, 11 * s, pc); g.fill();
    // dobras do tecido
    if (!fl) { g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.6 * s; const m = lerpP(hip, kn, 0.55), m2 = lerpP(kn, ft, 0.4); g.beginPath(); g.moveTo(m[0] - 5 * s, m[1]); g.quadraticCurveTo(m[0], m[1] + 4 * s, m[0] + 5 * s, m[1] - 2 * s); g.moveTo(m2[0] - 5 * s, m2[1]); g.quadraticCurveTo(m2[0], m2[1] + 3 * s, m2[0] + 6 * s, m2[1] - 1); g.stroke(); }
    this.footDraw(g, kn, ft, back, fl);
  }
  footDraw(g, kn, ft, back, fl) {
    const c = this.ch, s = this.s, f = this.face;
    const a = Math.atan2(ft[1] - kn[1], ft[0] - kn[0]); // direção da canela
    const fa = a - Math.PI / 2 * f; // pé perpendicular, para frente
    const fx = Math.cos(fa), fy = Math.sin(fa), ux = Math.cos(a), uy = Math.sin(a);
    const P = (along, side) => [ft[0] + fx * along * s + ux * side * s, ft[1] + fy * along * s + uy * side * s];
    const barefoot = c.style === 'gi';
    const col = barefoot ? (back ? shadeCol(c.skin, -0.28) : c.skin) : (back ? shadeCol(c.shoe, -0.35) : c.shoe);
    g.beginPath(); const h1 = P(-7, -4), t1 = P(17, 2), t2 = P(19, 7), h2 = P(-8, 7);
    g.moveTo(h1[0], h1[1]); g.quadraticCurveTo(P(6, -6)[0], P(6, -6)[1], t1[0], t1[1]); g.quadraticCurveTo(P(22, 5)[0], P(22, 5)[1], t2[0], t2[1]); g.lineTo(h2[0], h2[1]); g.quadraticCurveTo(P(-11, 2)[0], P(-11, 2)[1], h1[0], h1[1]); g.closePath();
    g.lineWidth = 4; g.strokeStyle = OUT; g.stroke(); g.fillStyle = fl ? '#fff' : col; g.fill();
    if (!barefoot && !fl) { g.strokeStyle = '#eee'; g.lineWidth = 2.2 * s; g.beginPath(); const a1 = P(-8, 6), a2 = P(19, 6); g.moveTo(a1[0], a1[1]); g.lineTo(a2[0], a2[1]); g.stroke(); g.strokeStyle = c.c1; g.lineWidth = 1.6 * s; g.beginPath(); const l1 = P(2, -3), l2 = P(10, 1); g.moveTo(l1[0], l1[1]); g.lineTo(l2[0], l2[1]); g.stroke(); }
    if (barefoot && !fl) { g.strokeStyle = c.c1; g.lineWidth = 3 * s; g.beginPath(); const w1 = P(-3, -2), w2 = P(4, -3); g.moveTo(w1[0], w1[1]); g.lineTo(w2[0], w2[1]); g.stroke(); }
  }
  torso(g, j, fl) {
    const c = this.ch, s = this.s, f = this.face;
    const dx = j.neck[0] - j.hip[0], dy = j.neck[1] - j.hip[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy * f, ny = ux * f; // n aponta para frente
    const Q = (t, w) => [j.hip[0] + dx * t + nx * w * s, j.hip[1] + dy * t + ny * w * s];
    const outline = () => { g.beginPath(); const p = [Q(0, 15), Q(0.38, 13), Q(0.78, 19), Q(0.95, 13), Q(1.02, 2), Q(1.0, -12), Q(0.82, -19), Q(0.4, -13), Q(0, -14)];
      g.moveTo(p[0][0], p[0][1]); g.quadraticCurveTo(Q(0.2, 12.5)[0], Q(0.2, 12.5)[1], p[1][0], p[1][1]); g.quadraticCurveTo(Q(0.62, 20)[0], Q(0.62, 20)[1], p[2][0], p[2][1]); g.quadraticCurveTo(Q(0.92, 19)[0], Q(0.92, 19)[1], p[3][0], p[3][1]);
      g.lineTo(p[4][0], p[4][1]); g.lineTo(p[5][0], p[5][1]); g.quadraticCurveTo(Q(0.96, -20)[0], Q(0.96, -20)[1], p[6][0], p[6][1]); g.quadraticCurveTo(Q(0.6, -15)[0], Q(0.6, -15)[1], p[7][0], p[7][1]); g.quadraticCurveTo(Q(0.2, -13)[0], Q(0.2, -13)[1], p[8][0], p[8][1]); g.closePath(); };
    outline(); g.lineWidth = 5; g.strokeStyle = OUT; g.stroke();
    const mid = Q(0.55, 0), gr = g.createLinearGradient(mid[0] + nx * 20 * s, mid[1] + ny * 20 * s - 10, mid[0] - nx * 20 * s, mid[1] - ny * 20 * s);
    gr.addColorStop(0, shadeCol(c.skin, 0.18)); gr.addColorStop(0.55, c.skin); gr.addColorStop(1, shadeCol(c.skin, -0.32));
    g.fillStyle = fl ? '#fff' : gr; g.fill();
    if (fl) return;
    g.save(); outline(); g.clip();
    // músculos: peitoral e abdômen
    g.strokeStyle = shadeCol(c.skin, -0.35); g.lineWidth = 1.8 * s;
    const pc = Q(0.72, 4); g.beginPath(); g.moveTo(Q(0.86, 17)[0], Q(0.86, 17)[1]); g.quadraticCurveTo(Q(0.66, 14)[0], Q(0.66, 14)[1], pc[0], pc[1]); g.quadraticCurveTo(Q(0.66, -4)[0], Q(0.66, -4)[1], Q(0.75, -12)[0], Q(0.75, -12)[1]); g.stroke();
    for (let i = 0; i < 3; i++) { const t = 0.5 - i * 0.12; g.beginPath(); g.moveTo(Q(t, 9)[0], Q(t, 9)[1]); g.lineTo(Q(t, -1)[0], Q(t, -1)[1]); g.stroke(); }
    g.beginPath(); g.moveTo(Q(0.62, 4)[0], Q(0.62, 4)[1]); g.lineTo(Q(0.18, 4)[0], Q(0.18, 4)[1]); g.stroke();
    // roupa
    if (c.style === 'gi') { // kimono aberto
      g.fillStyle = c.c2; g.beginPath(); const a = [Q(0, 16), Q(1.05, 3), Q(1.05, -14), Q(0.82, -22), Q(0, -16)]; g.moveTo(a[0][0], a[0][1]); g.lineTo(Q(0.55, 6)[0], Q(0.55, 6)[1]); g.lineTo(a[1][0], a[1][1]); g.lineTo(a[2][0], a[2][1]); g.lineTo(a[3][0], a[3][1]); g.lineTo(a[4][0], a[4][1]); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(Q(0, 22)[0], Q(0, 22)[1]); g.lineTo(Q(0.5, 12)[0], Q(0.5, 12)[1]); g.lineTo(Q(1.05, 6)[0], Q(1.05, 6)[1]); g.lineTo(Q(1.1, 22)[0], Q(1.1, 22)[1]); g.closePath(); g.fillStyle = shadeCol(c.c2, 0.15); g.fill();
      g.strokeStyle = c.c1; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(Q(0.02, 15)[0], Q(0.02, 15)[1]); g.lineTo(Q(0.55, 6)[0], Q(0.55, 6)[1]); g.lineTo(Q(1.02, 3)[0], Q(1.02, 3)[1]); g.stroke();
    } else if (c.style === 'crop') { // top esportivo
      g.fillStyle = c.c1; g.beginPath(); g.moveTo(Q(0.58, 25)[0], Q(0.58, 25)[1]); g.quadraticCurveTo(Q(0.6, 0)[0], Q(0.6, 0)[1], Q(0.56, -25)[0], Q(0.56, -25)[1]); g.lineTo(Q(1.2, -25)[0], Q(1.2, -25)[1]); g.lineTo(Q(1.2, 25)[0], Q(1.2, 25)[1]); g.closePath(); g.fill();
      g.strokeStyle = shadeCol(c.c1, -0.4); g.lineWidth = 2 * s; g.beginPath(); g.moveTo(Q(0.58, 25)[0], Q(0.58, 25)[1]); g.quadraticCurveTo(Q(0.6, 0)[0], Q(0.6, 0)[1], Q(0.56, -25)[0], Q(0.56, -25)[1]); g.stroke();
      g.strokeStyle = c.c2; g.lineWidth = 2.5 * s; g.beginPath(); g.moveTo(Q(0.64, 25)[0], Q(0.64, 25)[1]); g.quadraticCurveTo(Q(0.66, 0)[0], Q(0.66, 0)[1], Q(0.62, -25)[0], Q(0.62, -25)[1]); g.stroke();
    } else { // regata
      g.fillStyle = c.c2; g.globalAlpha = 0.92; g.beginPath(); g.moveTo(Q(0, 25)[0], Q(0, 25)[1]); g.lineTo(Q(0.85, 25)[0], Q(0.85, 25)[1]); g.quadraticCurveTo(Q(0.88, 4)[0], Q(0.88, 4)[1], Q(1.1, -3)[0], Q(1.1, -3)[1]); g.lineTo(Q(1.1, -25)[0], Q(1.1, -25)[1]); g.lineTo(Q(0, -25)[0], Q(0, -25)[1]); g.closePath(); g.fill(); g.globalAlpha = 1;
    }
    // luz de contorno
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = c.c1 + '66'; g.lineWidth = 3 * s; outline(); g.stroke();
    g.restore();
  }
  belt(g, j, fl) {
    const c = this.ch, s = this.s, f = this.face, b = lerpP(j.hip, j.neck, 0.06);
    const dx = j.neck[0] - j.hip[0], dy = j.neck[1] - j.hip[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * f, ny = dx / L * f;
    g.strokeStyle = OUT; g.lineWidth = 12 * s; g.beginPath(); g.moveTo(b[0] - nx * 16 * s, b[1] - ny * 16 * s); g.lineTo(b[0] + nx * 16 * s, b[1] + ny * 16 * s); g.stroke();
    g.strokeStyle = fl ? '#fff' : c.belt; g.lineWidth = 8 * s; g.stroke();
    if (c.style === 'gi' || c.style === 'tank') {
      g.lineWidth = 4 * s; g.beginPath(); const k = [b[0] + nx * 6 * s, b[1] + ny * 6 * s]; g.moveTo(k[0], k[1]); g.quadraticCurveTo(k[0] + nx * 4 * s - 4 * f, k[1] + 14 * s, k[0] - nx * 8 * s, k[1] + 26 * s + Math.sin(this.st * 0.2) * 3); g.moveTo(k[0], k[1]); g.quadraticCurveTo(k[0] + nx * 10 * s, k[1] + 12 * s, k[0] + nx * 6 * s, k[1] + 24 * s + Math.cos(this.st * 0.2) * 3); g.stroke();
    }
  }
  fist(g, el, fi, back, fl) {
    const c = this.ch, s = this.s, a = Math.atan2(fi[1] - el[1], fi[0] - el[0]);
    g.save(); g.translate(fi[0], fi[1]); g.rotate(a); g.scale(1, this.face);
    const sk = back ? shadeCol(c.skin, -0.28) : c.skin;
    // faixa no pulso
    g.fillStyle = fl ? '#fff' : (back ? shadeCol(c.wrap, -0.3) : c.wrap); g.strokeStyle = OUT; g.lineWidth = 4;
    rrect(g, -9 * s, -7 * s, 8 * s, 14 * s, 2 * s); g.stroke(); g.fill();
    // punho
    g.fillStyle = fl ? '#fff' : sk; rrect(g, -2 * s, -8.5 * s, 14 * s, 16 * s, 5 * s); g.stroke(); g.fill();
    if (!fl) { g.strokeStyle = shadeCol(c.skin, -0.4); g.lineWidth = 1.4 * s; g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(5 * s, (-5 + i * 4.5) * s); g.lineTo(11 * s, (-5 + i * 4.5) * s); } g.stroke();
      g.fillStyle = shadeCol(c.skin, 0.12); rrect(g, 1 * s, 2 * s, 8 * s, 5 * s, 2.5 * s); g.fill(); }
    g.restore();
  }
  headDraw(g, j, fl) {
    const c = this.ch, s = this.s, f = this.face, p = this.pose;
    // pescoço
    muscle(g, lerpP(j.neck, j.head, -0.1), lerpP(j.neck, j.head, 0.75), 8 * s, 8.5 * s, 7 * s); g.lineWidth = 4.5; g.strokeStyle = OUT; g.stroke(); g.fillStyle = fl ? '#fff' : shadeCol(c.skin, -0.2); g.fill();
    g.save(); g.translate(j.head[0], j.head[1]); g.rotate(rad(p.t + p.h) * f); g.scale(f * s, s);
    const skin = fl ? '#fff' : c.skin, dark = fl ? '#ddd' : shadeCol(c.skin, -0.35), hair = fl ? '#fff' : c.hair;
    // cabelo de trás
    g.fillStyle = hair; g.strokeStyle = OUT; g.lineWidth = 4 / s;
    if (c.hairStyle === 'ponytail') { const sw = Math.sin(this.st * 0.15) * 4; g.beginPath(); g.moveTo(-10, -12); g.quadraticCurveTo(-30, -14 + sw, -38, 6 + sw); g.quadraticCurveTo(-26, 0, -14, 2); g.closePath(); g.stroke(); g.fill(); }
    // orelha + rosto
    const face = () => { g.beginPath(); g.moveTo(-2, -19); g.bezierCurveTo(9, -20, 14, -12, 14, -5); g.lineTo(17.5, 1.5); g.lineTo(14, 3.5); g.lineTo(14.5, 7); g.lineTo(13.5, 9.5); g.quadraticCurveTo(13, 15, 8, 17); g.quadraticCurveTo(0, 18.5, -5, 13); g.bezierCurveTo(-14, 10, -17, 2, -15, -7); g.bezierCurveTo(-13, -16, -8, -19, -2, -19); g.closePath(); };
    face(); g.stroke();
    const gr = g.createLinearGradient(14, -10, -14, 12); gr.addColorStop(0, shadeCol(c.skin, 0.15)); gr.addColorStop(1, shadeCol(c.skin, -0.3)); g.fillStyle = fl ? '#fff' : gr; g.fill();
    g.fillStyle = dark; g.beginPath(); g.ellipse(-3, 1, 3.5, 5, 0, 0, 7); g.fill(); g.strokeStyle = shadeCol(c.skin, -0.5); g.lineWidth = 1; g.stroke();
    if (!fl) {
      // sombra da mandíbula
      g.fillStyle = 'rgba(0,0,0,0.15)'; g.beginPath(); g.moveTo(-5, 13); g.quadraticCurveTo(4, 15, 11, 12); g.quadraticCurveTo(10, 17, 5, 17.5); g.quadraticCurveTo(-1, 17, -5, 13); g.fill();
      if (c.beard) { g.fillStyle = c.hair; g.beginPath(); g.moveTo(-6, 8); g.quadraticCurveTo(0, 12, 6, 11); g.lineTo(13, 10); g.quadraticCurveTo(13, 16, 8, 18.5); g.quadraticCurveTo(-1, 20, -6, 12); g.closePath(); g.fill(); }
      const ko = this.state === 'down' && this.hp <= 0, hurt = this.state === 'hit' || this.state === 'down';
      // olho
      if (ko) { g.strokeStyle = '#111'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(7, -4); g.lineTo(11, 0); g.moveTo(11, -4); g.lineTo(7, 0); g.stroke(); }
      else if (hurt) { g.strokeStyle = '#111'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(6.5, -2); g.lineTo(12, -1); g.stroke(); }
      else { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(6, -2); g.quadraticCurveTo(9.5, -5, 12.5, -2.3); g.quadraticCurveTo(9.5, 0, 6, -2); g.fill(); g.fillStyle = c.eye || '#3a2414'; g.beginPath(); g.arc(10.3, -2.3, 1.6, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(10.6, -2.3, 0.8, 0, 7); g.fill(); }
      // sobrancelha
      g.strokeStyle = c.hairStyle === 'ponytail' ? shadeCol(c.hair, -0.4) : '#111'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(5, -7.5); g.lineTo(13, hurt ? -7.5 : -5.5); g.stroke();
      // nariz e boca
      g.strokeStyle = shadeCol(c.skin, -0.45); g.lineWidth = 1.2; g.beginPath(); g.moveTo(14, -3); g.lineTo(16, 1.5); g.lineTo(13.5, 2.5); g.stroke();
      g.strokeStyle = c.beard ? '#000' : shadeCol(c.skin, -0.5); g.lineWidth = 1.5; g.beginPath();
      if (hurt) { g.ellipse(11.5, 9, 2, 2.6, 0, 0, 7); } else if (this.state === 'attack' || this.state === 'super') { g.moveTo(9, 9); g.lineTo(13.5, 8); } else if (this.state === 'win') { g.moveTo(8.5, 8); g.quadraticCurveTo(11, 11, 13.5, 8); } else { g.moveTo(9, 9.5); g.lineTo(13.5, 9); }
      g.stroke();
      if (c.hairStyle === 'ponytail') { g.fillStyle = 'rgba(255,90,120,0.35)'; g.beginPath(); g.ellipse(8, 4, 3, 1.8, 0, 0, 7); g.fill(); }
    }
    // cabelo da frente
    g.fillStyle = hair; g.strokeStyle = OUT; g.lineWidth = 3.5;
    g.beginPath();
    if (c.hairStyle === 'spiky') { g.moveTo(-15, -2); g.lineTo(-24, -6); g.lineTo(-17, -12); g.lineTo(-26, -20); g.lineTo(-13, -20); g.lineTo(-14, -31); g.lineTo(-3, -23); g.lineTo(2, -33); g.lineTo(7, -22); g.lineTo(16, -27); g.lineTo(13, -15); g.lineTo(18, -11); g.lineTo(10, -9); g.quadraticCurveTo(2, -14, -6, -9); g.quadraticCurveTo(-10, -5, -15, -2); }
    else if (c.hairStyle === 'ponytail') { g.moveTo(-16, 4); g.bezierCurveTo(-20, -14, -8, -24, 3, -22); g.bezierCurveTo(12, -21, 17, -13, 15, -7); g.quadraticCurveTo(10, -13, 4, -10); g.quadraticCurveTo(-4, -12, -8, -6); g.quadraticCurveTo(-11, -1, -16, 4); }
    else { g.moveTo(-15, -4); g.bezierCurveTo(-16, -16, -6, -21, 2, -20.5); g.bezierCurveTo(10, -20, 14, -14, 13.5, -9); g.quadraticCurveTo(4, -15, -6, -11); g.quadraticCurveTo(-11, -9, -15, -4); }
    g.closePath(); g.stroke(); g.fill();
    if (!fl) { g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-8, -17); g.quadraticCurveTo(0, -21, 7, -18); g.stroke(); }
    // faixa na testa
    if (c.band) { g.fillStyle = fl ? '#fff' : c.c1; g.beginPath(); g.moveTo(-15.5, -9); g.quadraticCurveTo(0, -13.5, 14.5, -10.5); g.lineTo(14, -6.5); g.quadraticCurveTo(0, -9.5, -15.5, -4.5); g.closePath(); g.fill();
      const t = this.st; g.strokeStyle = fl ? '#fff' : c.c1; g.lineWidth = 3.2; g.beginPath(); g.moveTo(-15, -7); g.quadraticCurveTo(-28, -6 + Math.sin(t * 0.25) * 4, -40, 0 + Math.sin(t * 0.3) * 6); g.moveTo(-15, -6); g.quadraticCurveTo(-26, 0 + Math.cos(t * 0.22) * 4, -35, 8 + Math.cos(t * 0.28) * 5); g.stroke(); }
    g.restore();
  }
}
const OUT = 'rgba(6,5,14,0.96)';
function lerpP(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
// segmento com perfil muscular (largo no meio, cantos arredondados)
function muscle(g, a, b, w1, wm, w2, bulge = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 0.001, ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const m = [a[0] + dx * 0.38, a[1] + dy * 0.38], k1 = wm * (1.28 + bulge), k2 = wm * (1.28 - bulge * 0.6);
  const an = Math.atan2(ny, nx);
  g.beginPath(); g.moveTo(a[0] + nx * w1, a[1] + ny * w1);
  g.quadraticCurveTo(m[0] + nx * k1, m[1] + ny * k1, b[0] + nx * w2, b[1] + ny * w2);
  g.arc(b[0], b[1], w2, an, an - Math.PI, true);
  g.quadraticCurveTo(m[0] - nx * k2, m[1] - ny * k2, a[0] - nx * w1, a[1] - ny * w1);
  g.arc(a[0], a[1], w1, an + Math.PI, an, true);
  g.closePath();
}
function shadeGrad(g, a, b, w, col) {
  const m = lerpP(a, b, 0.4), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; let nx = -dy / L, ny = dx / L;
  if (ny > 0 || (ny === 0 && nx > 0)) { nx = -nx; ny = -ny; } // luz vem de cima
  const gr = g.createLinearGradient(m[0] + nx * w, m[1] + ny * w, m[0] - nx * w, m[1] - ny * w);
  gr.addColorStop(0, shadeCol(col, 0.22)); gr.addColorStop(0.45, col); gr.addColorStop(1, shadeCol(col, -0.38)); return gr;
}
function shadeCol(hex, amt) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => clamp(Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt), 0, 255);
  return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
}

class Proj {
  constructor(o) { const j = o.joints(); this.owner = o; this.x = j.fist1[0] + o.face * 20; this.y = j.fist1[1]; this.vx = o.face * 11; this.life = 140; this.col = o.ch.proj; this.t = 0; }
  update(opp) {
    this.x += this.vx; this.life--; this.t++;
    if (this.t % 2 === 0) parts.push({ x: this.x - this.vx, y: this.y + rnd(-10, 10), vx: -this.vx * 0.2, vy: rnd(-1, 1), life: 18, max: 18, col: this.col, kind: 'spark', w: 3 });
    const hb = opp.hurtbox();
    if (!opp.inv && opp.state !== 'down' && this.x + 26 > hb.x && this.x - 26 < hb.x + hb.w && this.y > hb.y && this.y < hb.y + hb.h) {
      const res = opp.takeHit(this.owner, { dmg: MOVES.special.dmg, stun: 22, kb: 10, lvl: 'mid', sfx: 'heavy', shake: 0.35, stop: 7 }, this.x, this.y);
      if (res === 'ko') fight.onKO(this.owner, opp); this.life = 0;
    }
    // projéteis se anulam
    for (const p of projs) if (p !== this && p.owner !== this.owner && Math.abs(p.x - this.x) < 40) { p.life = 0; this.life = 0; sparks(this.x, this.y, '#fff', 20, 10); SFX.heavy(); }
  }
  draw(g) {
    const r = 30 + Math.sin(this.t * 0.5) * 4;
    g.save(); g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(this.x, this.y, 2, this.x, this.y, r * 1.8); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, this.col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(this.x - this.vx * 1.2, this.y, r * 2.2, r * 1.2, 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(this.x, this.y, r * 0.45, 0, 7); g.fill();
    for (let i = 0; i < 3; i++) { g.strokeStyle = this.col; g.lineWidth = 3; g.beginPath(); g.arc(this.x, this.y, r * (0.7 + i * 0.25), this.t * 0.3 + i * 2, this.t * 0.3 + i * 2 + 2.2); g.stroke(); }
    g.restore();
  }
}

// ---------- IA ----------
function cpuInput(me, op, lvl) {
  const inp = { left: false, right: false, up: false, down: false, p: false, k: false, s: false, block: false };
  const a = me.ai, dist = Math.abs(op.x - me.x), toward = op.x > me.x ? 'right' : 'left', away = toward === 'right' ? 'left' : 'right';
  const react = [0.25, 0.5, 0.78][lvl], aggr = [0.35, 0.55, 0.8][lvl];
  if (fight.lock) return inp;
  // defesa
  const threat = (op.state === 'attack' && dist < 230) || projs.some(p => p.owner === op && Math.abs(p.x - me.x) < 280 && Math.sign(p.vx) === Math.sign(me.x - p.x));
  if (threat) { if (a.defend === undefined) a.defend = Math.random() < react; if (a.defend) { if (projs.some(p => p.owner === op && Math.abs(p.x - me.x) < 200) && Math.random() < 0.3 * react && me.onGround) { inp.up = true; inp[toward] = true; } else { inp.block = true; inp[away] = true; } return inp; } } else a.defend = undefined;
  if (--a.t <= 0) {
    a.t = Math.round(rnd(8, 26) / (0.6 + aggr));
    const r = Math.random();
    if (me.meter >= 100 && dist < 380 && r < 0.5 + lvl * 0.2) a.plan = 'super';
    else if (dist > 420) a.plan = r < 0.35 && me.cd === 0 ? 'proj' : r < 0.85 ? 'approach' : 'jumpin';
    else if (dist > 160) a.plan = r < aggr * 0.7 ? 'approach' : r < aggr ? 'jumpin' : r < 0.85 && me.cd === 0 ? 'proj' : 'wait';
    else a.plan = r < aggr ? 'combo' : r < aggr + 0.15 ? 'low' : r < 0.92 ? 'retreat' : 'jump';
    a.step = 0;
  }
  a.step++;
  switch (a.plan) {
    case 'approach': inp[toward] = true; if (dist < 150) a.t = 0; break;
    case 'retreat': inp[away] = true; break;
    case 'jumpin': if (a.step === 1) { inp.up = true; inp[toward] = true; } else if (!me.onGround && dist < 170) inp.k = true; break;
    case 'jump': if (a.step === 1) inp.up = true; break;
    case 'proj': if (a.step === 1) inp.s = true; break;
    case 'super': if (a.step === 1) inp.s = true; break;
    case 'low': inp.down = true; if (a.step === 3) inp.k = true; break;
    case 'combo': if (dist > 140) inp[toward] = true; else { if (a.step % 9 === 1) inp.p = true; if (a.step === 19) inp.k = true; if (lvl >= 1 && me.hitDone && a.step === 26 && me.cd === 0) inp.s = true; } break;
  }
  return inp;
}

// ---------- luta ----------
const fight = {
  p1: null, p2: null, round: 1, timer: 99, tick: 0, lock: true, phase: 'intro', phaseT: 0, msg: '', msgT: 0, stage: STAGES[0], level: 1, winner: null,
  start(c1, c2, stage, level) {
    this.c1 = c1; this.c2 = c2; this.stage = stage; this.level = level; this.round = 1;
    this.p1 = new Fighter(c1, WORLD_W / 2 - 220, 1, false, 0); this.p2 = new Fighter(c2, WORLD_W / 2 + 220, -1, true, 1); this.newRound();
  },
  newRound() {
    const w1 = this.p1.wins, w2 = this.p2.wins;
    this.p1 = Object.assign(new Fighter(this.c1, WORLD_W / 2 - 220, 1, false, 0), { wins: w1 }); this.p2 = Object.assign(new Fighter(this.c2, WORLD_W / 2 + 220, -1, true, 1), { wins: w2 });
    this.p1.meter = this.m1 || 0; this.p2.meter = this.m2 || 0;
    projs = []; parts = []; texts = []; rings = []; this.timer = 99; this.tick = 0; this.lock = true; this.phase = 'intro'; this.phaseT = 0; this.winner = null; camera.x = WORLD_W / 2; camera.zoom = 1.25;
    this.say(this.round === 3 ? 'ROUND FINAL' : 'ROUND ' + this.round, 70); SFX.bell(); speak(this.round === 3 ? 'Final round' : 'Round ' + this.round);
  },
  say(txt, t) { this.msg = txt; this.msgT = t; this.msgMax = t; },
  onKO(att, def) {
    if (this.phase !== 'fight') return; this.phase = 'ko'; this.phaseT = 0; this.lock = true; this.winner = att;
    slowmo = 70; flashA = 1; addTrauma(0.8); SFX.ko(); this.say(def.hp <= 0 && att.hp === att.hpMax ? 'PERFECT!' : 'K.O.', 110); speak(att.hp === att.hpMax ? 'Perfect' : 'K O');
  },
  update() {
    this.phaseT++; if (this.msgT) this.msgT--;
    const lvl = this.level;
    const i1 = this.lock && this.phase !== 'fight' ? {} : playerInput();
    const i2 = cpuInput(this.p2, this.p1, lvl);
    if (this.phase === 'intro' && this.phaseT === 75) { this.say('FIGHT!', 45); this.lock = false; this.phase = 'fight'; speak('Fight'); addTrauma(0.2); }
    if (this.phase === 'fight') { if (++this.tick % 60 === 0 && this.timer > 0) this.timer--; if (this.timer === 0) { this.phase = 'ko'; this.phaseT = 0; this.lock = true; const p1 = this.p1.hp / this.p1.hpMax, p2 = this.p2.hp / this.p2.hpMax; this.winner = p1 === p2 ? null : p1 > p2 ? this.p1 : this.p2; this.say('TEMPO!', 110); SFX.bell(); } }
    this.p1.update(this.phase === 'fight' ? i1 : {}, this.p2); this.p2.update(this.phase === 'fight' ? i2 : {}, this.p1);
    projs.forEach(p => p.update(p.owner === this.p1 ? this.p2 : this.p1)); projs = projs.filter(p => p.life > 0 && p.x > -100 && p.x < WORLD_W + 100);
    if (this.phase === 'ko') {
      if (this.phaseT === 120 && this.winner) { this.winner.setState('win'); this.winner.wins++; this.say(this.winner.ch.name + ' VENCE', 120); speak(this.winner.ch.name + ' wins'); }
      if (this.phaseT === 120 && !this.winner) this.say('EMPATE', 100);
      if (this.phaseT === 260) {
        this.m1 = this.p1.meter; this.m2 = this.p2.meter;
        if (this.p1.wins >= 2 || this.p2.wins >= 2) { result = { win: this.p1.wins >= 2, p1: this.p1, p2: this.p2 }; scene = 'result'; sceneT = 0; }
        else { this.round++; this.newRound(); }
      }
    }
    // câmera
    const mid = (this.p1.x + this.p2.x) / 2, d = Math.abs(this.p1.x - this.p2.x);
    const zt = this.phase === 'intro' ? lerp(1.3, 1.08, Math.min(1, this.phaseT / 70)) : this.phase === 'ko' && this.phaseT < 110 ? 1.35 : clamp(1.32 - d / 1100, 1.0, 1.22);
    camera.zoom = lerp(camera.zoom, zt, 0.06);
    const focus = this.phase === 'ko' && this.winner && this.phaseT < 110 ? lerp(mid, (this.winner === this.p1 ? this.p2 : this.p1).x, 0.6) : mid;
    camera.x = lerp(camera.x, focus, 0.1);
    camera.x = clamp(camera.x, 500, WORLD_W - 500);
  },
};

// ---------- desenho do cenário ----------
let fxParts = [];
function drawStage(g) {
  const st = fight.stage, img = st.img, z = camera.zoom;
  // fundo com paralaxe
  g.save();
  if (img.complete && img.naturalWidth) {
    const bh = H * 1.3, bw = bh * img.naturalWidth / img.naturalHeight, par = 0.55;
    const zb = lerp(1, z, 0.5), spare = Math.max(0, bw / 2 - W / 2 / zb - 30);
    const camOff = clamp((camera.x - WORLD_W / 2) * par, -spare, spare);
    g.translate(W / 2 + camera.sx * 0.4, H * 0.86 + camera.sy * 0.4); g.scale(zb, zb);
    g.drawImage(img, -bw / 2 - camOff, -bh * 0.86, bw, bh);
  } else { g.fillStyle = '#100820'; g.fillRect(0, 0, W, H); }
  g.restore();
  g.fillStyle = st.tint; g.fillRect(0, 0, W, H);
}
function stageFx(g, front) {
  const st = fight.stage;
  if (st.fx === 'rain') {
    if (fxParts.length < 140) for (let i = 0; i < 6; i++) fxParts.push({ x: rnd(0, W + 200), y: rnd(-60, -10), v: rnd(16, 24), l: rnd(14, 30), z: Math.random() });
    g.strokeStyle = 'rgba(170,200,255,0.35)'; g.lineWidth = 1.2; g.beginPath();
    for (const p of fxParts) { if ((p.z > 0.6) !== front) continue; g.moveTo(p.x, p.y); g.lineTo(p.x - p.l * 0.25, p.y + p.l); } g.stroke();
    if (!front) fxParts.forEach(p => { p.y += p.v; p.x -= p.v * 0.25; }); fxParts = fxParts.filter(p => p.y < H);
  } else {
    if (fxParts.length < 50) fxParts.push({ x: rnd(0, W + 300), y: rnd(-40, 0), v: rnd(1, 2.4), r: rnd(3, 6), a: rnd(0, 6), z: Math.random() });
    for (const p of fxParts) { if ((p.z > 0.6) !== front) continue; g.fillStyle = 'rgba(255,170,200,0.85)'; g.beginPath(); g.ellipse(p.x, p.y, p.r, p.r * 0.5, p.a, 0, 7); g.fill(); }
    if (!front) fxParts.forEach(p => { p.y += p.v; p.x -= p.v * 0.9 + Math.sin(p.a) * 0.5; p.a += 0.03; }); fxParts = fxParts.filter(p => p.y < H + 10);
  }
}

function worldBegin(g) { g.save(); g.translate(W / 2 + camera.sx, H * 0.86 + camera.sy); g.scale(camera.zoom, camera.zoom); g.translate(-camera.x, -GROUND); }

function drawFight(g) {
  drawStage(g); stageFx(g, false);
  if (darken > 0) { g.fillStyle = 'rgba(0,0,0,' + Math.min(0.7, darken / 40) + ')'; g.fillRect(0, 0, W, H); }
  worldBegin(g);
  const fs = [fight.p1, fight.p2];
  // sombras
  for (const f of fs) { const a = clamp(1 - (GROUND - f.y) / 300, 0.2, 1); g.fillStyle = 'rgba(0,0,0,' + 0.45 * a + ')'; g.beginPath(); g.ellipse(f.x, GROUND + 4, 60 * f.s * a, 11 * a, 0, 0, 7); g.fill(); }
  // reflexo no chão molhado
  if (fight.stage.reflect) { g.save(); g.globalAlpha = 0.16; g.translate(0, GROUND * 2 + 8); g.scale(1, -1); fs.forEach(f => f.draw(g)); g.restore(); }
  // rastros
  for (const f of fs) for (const t of f.trail) { g.save(); g.globalCompositeOperation = 'lighter'; f.draw(g, t.life / 10 * 0.28, t.pose, t.x, t.y, t.face); g.restore(); }
  // brilho de aura (super cheio)
  for (const f of fs) if (f.meter >= 100 || f.state === 'super') { g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(f.x, f.y - 110 * f.s, 10, f.x, f.y - 110 * f.s, 170 * f.s); gr.addColorStop(0, f.ch.c1 + '55'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.globalAlpha = 0.6 + Math.sin(performance.now() / 120) * 0.3; g.fillRect(f.x - 200, f.y - 320, 400, 340); g.restore(); }
  const order = fight.p1.state === 'attack' ? [fight.p2, fight.p1] : [fight.p1, fight.p2];
  order.forEach(f => { g.save(); f.draw(g); g.restore(); });
  projs.forEach(p => p.draw(g));
  // partículas
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const p of parts) {
    const a = p.life / p.max;
    if (p.kind === 'spark') { g.strokeStyle = p.col; g.globalAlpha = a; g.lineWidth = p.w; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2); g.stroke(); }
    else if (p.kind === 'flash') { const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.w); gr.addColorStop(0, 'rgba(255,255,255,' + a + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.globalAlpha = 1; g.fillStyle = gr; g.fillRect(p.x - p.w, p.y - p.w, p.w * 2, p.w * 2); }
  }
  for (const r of rings) { g.globalAlpha = r.life / 16; g.strokeStyle = r.col; g.lineWidth = 5 * r.life / 16; g.beginPath(); g.arc(r.x, r.y, r.r, 0, 7); g.stroke(); }
  g.restore();
  for (const p of parts) if (p.kind === 'dust') { g.fillStyle = p.col + (p.life / p.max * 0.35) + ')'; g.beginPath(); g.arc(p.x, p.y, p.w * (1.5 - p.life / p.max), 0, 7); g.fill(); }
  // textos de dano
  for (const t of texts) { const a = t.life / t.max, k = easeOutBack(Math.min(1, (t.max - t.life) / 10)); g.save(); g.globalAlpha = Math.min(1, a * 2); g.translate(t.x, t.y - (t.max - t.life) * 0.8); g.scale(k, k); g.font = 'italic ' + t.size + 'px "Bebas Neue",Impact,sans-serif'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = '#000'; g.strokeText(t.txt, 0, 0); g.fillStyle = t.col; g.fillText(t.txt, 0, 0); g.restore(); }
  g.restore();
  stageFx(g, true);
  // vinheta
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  if (flashA > 0) { g.fillStyle = 'rgba(255,255,255,' + flashA + ')'; g.fillRect(0, 0, W, H); }
  if (fight.phase === 'ko' && fight.phaseT < 110) { g.fillStyle = '#000'; const b = Math.min(70, fight.phaseT * 4); g.fillRect(0, 0, W, b); g.fillRect(0, H - b, W, b); }
  drawHUD(g);
  if (isTouch) drawTouch(g);
}

function chamferBar(g, x, y, w, h, pct, lag, col1, col2, flip) {
  const sk = 18; g.save();
  const path = (ww) => { g.beginPath(); if (!flip) { g.moveTo(x + sk, y); g.lineTo(x + ww, y); g.lineTo(x + ww - sk * (ww / w), y + h); g.lineTo(x, y + h); } else { g.moveTo(x + w - sk, y); g.lineTo(x + w - ww, y); g.lineTo(x + w - ww + sk * (ww / w), y + h); g.lineTo(x + w, y + h); } g.closePath(); };
  path(w); g.fillStyle = 'rgba(10,8,20,0.85)'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.stroke();
  path(w * lag); g.fillStyle = '#ff3b3b'; g.fill();
  path(w * pct); const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, col1); gr.addColorStop(1, col2); g.fillStyle = pct < 0.25 && (performance.now() / 150 | 0) % 2 ? '#fff' : gr; g.fill();
  g.globalAlpha = 0.35; g.fillStyle = '#fff'; g.fillRect(flip ? x + w - w * pct : x + sk, y + 3, w * pct - sk, h * 0.3); g.restore();
}
function drawHUD(g) {
  const { p1, p2 } = fight;
  g.save();
  chamferBar(g, 40, 34, 500, 30, p1.hp / p1.hpMax, p1.hpLag / p1.hpMax, '#ffe36b', '#ff9a1a', false);
  chamferBar(g, W - 540, 34, 500, 30, p2.hp / p2.hpMax, p2.hpLag / p2.hpMax, '#ffe36b', '#ff9a1a', true);
  g.font = '34px "Bebas Neue",Impact,sans-serif'; g.textAlign = 'left'; g.fillStyle = '#fff'; g.lineWidth = 5; g.strokeStyle = '#000';
  g.strokeText(p1.ch.name, 48, 98); g.fillText(p1.ch.name, 48, 98); g.textAlign = 'right'; g.strokeText(p2.ch.name, W - 48, 98); g.fillText(p2.ch.name, W - 48, 98);
  for (let i = 0; i < 2; i++) { pip(g, 510 - i * 28, 86, i < p1.wins, p1.ch.c1); pip(g, W - 510 + i * 28, 86, i < p2.wins, p2.ch.c1); }
  // timer
  g.fillStyle = 'rgba(10,8,20,0.9)'; g.beginPath(); g.moveTo(W / 2 - 46, 22); g.lineTo(W / 2 + 46, 22); g.lineTo(W / 2 + 36, 92); g.lineTo(W / 2 - 36, 92); g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
  g.font = '64px "Bebas Neue",Impact,sans-serif'; g.textAlign = 'center'; g.fillStyle = fight.timer <= 10 ? '#ff4d4d' : '#fff'; g.fillText(String(fight.timer).padStart(2, '0'), W / 2, 84);
  // barras de super
  const my = isTouch ? 132 : H - 50; meterBar(g, 40, my, p1, false); meterBar(g, W - 340, my, p2, true);
  // mensagem central
  if (fight.msgT > 0) {
    const t = 1 - fight.msgT / fight.msgMax, k = easeOutBack(Math.min(1, t * 5)), a = fight.msgT < 12 ? fight.msgT / 12 : 1;
    g.save(); g.globalAlpha = a; g.translate(W / 2, H * 0.42); g.scale(k, k); g.rotate(-0.04);
    const ko = fight.msg === 'K.O.' || fight.msg === 'PERFECT!';
    g.font = 'italic ' + (ko ? 170 : 120) + 'px "Bebas Neue",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 14; g.strokeStyle = '#000'; g.strokeText(fight.msg, 0, 0);
    const gr = g.createLinearGradient(0, -60, 0, 60); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, ko ? '#ff3b3b' : '#ffd23f'); gr.addColorStop(1, ko ? '#7a0000' : '#ff6a00');
    g.fillStyle = gr; g.shadowColor = ko ? '#ff0040' : '#ffb000'; g.shadowBlur = 30; g.fillText(fight.msg, 0, 0); g.restore();
  }
  g.restore();
}
function pip(g, x, y, on, col) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = on ? col : 'rgba(0,0,0,0.6)'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.fillRect(-8, -8, 16, 16); g.strokeRect(-8, -8, 16, 16); g.restore(); }
function meterBar(g, x, y, f, flip) {
  const w = 300, h = 16, pct = f.meter / 100, full = pct >= 1;
  g.save(); g.fillStyle = 'rgba(10,8,20,0.85)'; g.fillRect(x, y, w, h); g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
  const gr = g.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, f.ch.c2); gr.addColorStop(1, f.ch.c1);
  g.fillStyle = full ? (performance.now() / 100 | 0) % 2 ? '#fff' : f.ch.c1 : gr; g.fillRect(flip ? x + w - w * pct : x, y + 2, w * pct, h - 4);
  g.font = '22px "Bebas Neue",Impact,sans-serif'; g.textAlign = flip ? 'right' : 'left'; g.fillStyle = full ? '#fff' : 'rgba(255,255,255,0.8)';
  g.fillText(full ? 'SUPER PRONTO! (ESPECIAL)' : 'SUPER', flip ? x + w : x, y - 6); g.restore();
}
function drawTouch(g) {
  g.save();
  if (touch.joy) {
    g.globalAlpha = 0.35; g.fillStyle = '#fff'; g.beginPath(); g.arc(touch.joy.x, touch.joy.y, 75, 0, 7); g.fill();
    g.globalAlpha = 0.7; g.beginPath(); g.arc(touch.joy.x + touch.jx * 60, touch.joy.y + touch.jy * 60, 34, 0, 7); g.fill();
  } else { g.globalAlpha = 0.22; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(190, 560, 75, 0, 7); g.stroke(); g.font = '20px Rajdhani,sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.globalAlpha = 0.5; g.fillText('ARRASTE PARA MOVER', 190, 470); }
  for (const b of BTNS) {
    const on = touch.btn[b.id], ready = b.id === 'S' && fight.p1 && fight.p1.meter >= 100;
    g.globalAlpha = on ? 0.85 : 0.45; g.fillStyle = 'rgba(10,8,20,0.6)'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill();
    g.lineWidth = on ? 6 : 4; g.strokeStyle = ready ? '#fff' : b.col; g.stroke();
    g.font = (b.r > 50 ? 22 : 18) + 'px "Bebas Neue",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.globalAlpha = 0.9; g.fillText(ready ? 'SUPER' : b.label, b.x, b.y);
  }
  g.restore();
}

// ---------- menus ----------
let scene = 'title', sceneT = 0, sel = { c1: 0, c2: 1, stage: 0, level: 1 }, result = null, menuButtons = [];
let preview = CHARS.map((c, i) => new Fighter(c, 0, 1, false, i));
function button(g, x, y, w, h, label, col, cb, active) {
  const hover = active; g.save();
  g.beginPath(); g.moveTo(x + 14, y); g.lineTo(x + w, y); g.lineTo(x + w - 14, y + h); g.lineTo(x, y + h); g.closePath();
  g.fillStyle = hover ? col : 'rgba(10,8,20,0.78)'; g.fill(); g.lineWidth = 3; g.strokeStyle = col; g.stroke();
  g.font = Math.round(h * 0.62) + 'px "Bebas Neue",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = hover ? '#0a0814' : '#fff'; g.fillText(label, x + w / 2, y + h / 2 + 2); g.restore();
  menuButtons.push({ x, y, w, h, cb });
}
function bgMenu(g, stage) {
  const img = (stage || STAGES[0]).img; if (img.complete && img.naturalWidth) { const s = Math.max(W / img.naturalWidth, H / img.naturalHeight) * 1.08, t = performance.now() / 9000; g.drawImage(img, (W - img.naturalWidth * s) / 2 + Math.sin(t) * 20, (H - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s); }
  g.fillStyle = 'rgba(5,3,15,0.55)'; g.fillRect(0, 0, W, H);
  const vg = g.createLinearGradient(0, 0, 0, H); vg.addColorStop(0, 'rgba(0,0,0,0.5)'); vg.addColorStop(0.5, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.7)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
}
function logo(g, y, size) {
  g.save(); g.translate(W / 2, y); g.rotate(-0.03); g.font = 'italic ' + size + 'px "Bebas Neue",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 12; g.strokeStyle = '#000'; g.strokeText('NEXUS FIGHT', 0, 0);
  const gr = g.createLinearGradient(-300, 0, 300, 0); gr.addColorStop(0, '#2ef2ff'); gr.addColorStop(0.5, '#fff'); gr.addColorStop(1, '#ff2e88');
  g.fillStyle = gr; g.shadowColor = '#ff2e88'; g.shadowBlur = 40; g.fillText('NEXUS FIGHT', 0, 0); g.restore();
}
function drawTitle(g) {
  bgMenu(g, STAGES[0]); stageFxMenu(g);
  logo(g, 230 + Math.sin(sceneT * 0.04) * 6, 190);
  g.font = '28px Rajdhani,sans-serif'; g.textAlign = 'center'; g.fillStyle = '#cfd6ff'; g.fillText('O TORNEIO DAS SOMBRAS NEON', W / 2, 340);
  button(g, W / 2 - 170, 420, 340, 70, 'JOGAR', '#2ef2ff', () => { scene = 'select'; sceneT = 0; SFX.select(); }, (sceneT / 30 | 0) % 2 === 0);
  button(g, W / 2 - 170, 510, 340, 56, 'COMO JOGAR', '#ff2e88', () => { scene = 'help'; SFX.select(); });
  g.font = '18px Rajdhani,sans-serif'; g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillText('MV Design · Maicon Vieira', W / 2, H - 24);
  if (pressed.Enter || pressed.Space) { scene = 'select'; sceneT = 0; SFX.select(); }
}
function stageFxMenu(g) { stageFx(g, false); stageFx(g, true); }
function drawHelp(g) {
  bgMenu(g, STAGES[1]); g.textAlign = 'center'; g.font = '72px "Bebas Neue",Impact,sans-serif'; g.fillStyle = '#fff'; g.fillText('COMO JOGAR', W / 2, 110);
  const L = [
    ['CELULAR', 'Arraste no lado esquerdo para andar · puxe para cima pular · para baixo agachar'],
    ['', 'SOCO, CHUTE, ESPECIAL (bola de energia) e DEFESA nos botões da direita'],
    ['TECLADO', 'A/D andar · W pular · S agachar · J soco · K chute · L especial · I defesa'],
    ['COMBOS', 'Soco → Soco → Chute encadeia golpes. Termine com ESPECIAL para mais dano'],
    ['SUPER', 'Bata e apanhe para encher a barra. Cheia: ESPECIAL solta o SUPER cinematográfico'],
    ['DEFESA', 'Segure para trás ou DEFESA. Agachado + chute derruba o rival'],
  ];
  L.forEach((l, i) => { g.font = '30px "Bebas Neue",Impact,sans-serif'; g.fillStyle = '#2ef2ff'; g.textAlign = 'right'; g.fillText(l[0], 300, 200 + i * 62); g.font = '24px Rajdhani,sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(l[1], 330, 200 + i * 62); });
  button(g, W / 2 - 140, 600, 280, 60, 'VOLTAR', '#ff2e88', () => { scene = 'title'; SFX.select(); });
}
function drawSelect(g) {
  bgMenu(g, STAGES[sel.stage]);
  g.textAlign = 'center'; g.font = '64px "Bebas Neue",Impact,sans-serif'; g.fillStyle = '#fff'; g.fillText('ESCOLHA SEU LUTADOR', W / 2, 80);
  // cartas
  CHARS.forEach((c, i) => {
    const x = 210 + i * 150, y = 120, w = 130, h = 150, on = sel.c1 === i;
    g.save(); g.fillStyle = on ? c.c1 + '44' : 'rgba(10,8,20,0.7)'; g.strokeStyle = on ? c.c1 : 'rgba(255,255,255,0.4)'; g.lineWidth = on ? 4 : 2;
    g.beginPath(); g.moveTo(x + 12, y); g.lineTo(x + w, y); g.lineTo(x + w - 12, y + h); g.lineTo(x, y + h); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    preview[i].st = sceneT; preview[i].pose = blend(P.idle, P.idle2, (Math.sin(sceneT * 0.08 + i) + 1) / 2); preview[i].face = 1;
    g.translate(x + w / 2, y + h + 70); g.scale(0.6, 0.6); preview[i].draw(g, 0, preview[i].pose, 0, 0, 1); g.restore();
    g.font = '26px "Bebas Neue",Impact,sans-serif'; g.fillStyle = '#fff'; g.fillText(c.name, x + w / 2, y + h + 28);
    menuButtons.push({ x, y, w, h, cb: () => { sel.c1 = i; if (sel.c2 === i) sel.c2 = (i + 1) % CHARS.length; SFX.select(); } });
  });
  // lutador grande
  const c = CHARS[sel.c1], f = preview[sel.c1];
  g.save(); g.translate(260, 640); g.scale(1.15, 1.15); g.shadowColor = c.c1; g.shadowBlur = 25; f.draw(g, 0, blend(P.idle, P.idle2, (Math.sin(sceneT * 0.08) + 1) / 2), 0, 0, 1); g.restore();
  g.textAlign = 'left'; g.font = 'italic 80px "Bebas Neue",Impact,sans-serif'; g.fillStyle = c.c1; g.fillText(c.name, 420, 400);
  g.font = '28px Rajdhani,sans-serif'; g.fillStyle = '#fff'; g.fillText(c.title, 420, 436);
  statBar(g, 'VELOCIDADE', c.speed / 1.3, 420, 470, c.c1); statBar(g, 'FORÇA', c.power / 1.35, 420, 505, c.c1); statBar(g, 'VIDA', c.hp / 1200, 420, 540, c.c1);
  // rival, cenário, dificuldade
  const rx = 760;
  g.font = '30px "Bebas Neue",Impact,sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'left';
  g.fillText('RIVAL', rx, 160); button(g, rx + 120, 128, 300, 46, '◀  ' + CHARS[sel.c2].name + '  ▶', CHARS[sel.c2].c1, () => { do sel.c2 = (sel.c2 + 1) % CHARS.length; while (sel.c2 === sel.c1 && CHARS.length > 1 && false); SFX.select(); });
  g.fillText('CENÁRIO', rx, 230); button(g, rx + 120, 198, 300, 46, STAGES[sel.stage].name, '#ffb020', () => { sel.stage = (sel.stage + 1) % STAGES.length; fxParts = []; fight.stage = STAGES[sel.stage]; SFX.select(); });
  g.fillText('NÍVEL', rx, 300); button(g, rx + 120, 268, 300, 46, ['FÁCIL', 'NORMAL', 'DIFÍCIL'][sel.level], '#7dff4a', () => { sel.level = (sel.level + 1) % 3; SFX.select(); });
  button(g, W - 400, 590, 340, 76, 'LUTAR!', '#ff2e88', startFight, (sceneT / 25 | 0) % 2 === 0);
  button(g, 40, 30, 150, 44, '◀ VOLTAR', '#9aa4ff', () => { scene = 'title'; SFX.select(); });
  if (pressed.ArrowRight || pressed.KeyD) { sel.c1 = (sel.c1 + 1) % CHARS.length; SFX.select(); }
  if (pressed.ArrowLeft || pressed.KeyA) { sel.c1 = (sel.c1 + CHARS.length - 1) % CHARS.length; SFX.select(); }
  if (pressed.Enter || pressed.KeyJ) startFight();
}
function statBar(g, label, v, x, y, col) { g.font = '20px Rajdhani,sans-serif'; g.fillStyle = '#cfd6ff'; g.fillText(label, x, y + 14); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(x + 130, y, 180, 16); g.fillStyle = col; g.fillRect(x + 130, y, 180 * clamp(v, 0, 1), 16); }
function startFight() {
  SFX.select(); audio(); fxParts = [];
  try { if (isTouch && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch (e) {}
  fight.m1 = fight.m2 = 0; fight.start(CHARS[sel.c1], CHARS[sel.c2], STAGES[sel.stage], sel.level); scene = 'fight'; sceneT = 0;
}
function drawResult(g) {
  drawFight(g); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.font = 'italic 150px "Bebas Neue",Impact,sans-serif'; g.lineWidth = 12; g.strokeStyle = '#000';
  const t = result.win ? 'VITÓRIA!' : 'DERROTA'; g.strokeText(t, W / 2, 270); g.fillStyle = result.win ? '#ffd23f' : '#ff3b3b'; g.shadowColor = g.fillStyle; g.shadowBlur = 30; g.fillText(t, W / 2, 270); g.shadowBlur = 0;
  g.font = '30px Rajdhani,sans-serif'; g.fillStyle = '#fff'; g.fillText((result.win ? result.p1 : result.p2).ch.name + ' venceu o torneio · ' + result.p1.wins + ' x ' + result.p2.wins, W / 2, 330);
  button(g, W / 2 - 330, 420, 300, 68, 'REVANCHE', '#2ef2ff', startFight, true);
  button(g, W / 2 + 30, 420, 300, 68, 'MENU', '#ff2e88', () => { scene = 'select'; SFX.select(); });
}

// ---------- loop ----------
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  acc += Math.min(100, now - last); last = now;
  const step = 1000 / 60;
  while (acc >= step) { acc -= step; update(); }
  render();
}
function update() {
  sceneT++;
  // toques em botões de menu
  for (const t of tapQueue) for (const b of menuButtons) if (t.x > b.x && t.x < b.x + b.w && t.y > b.y && t.y < b.y + b.h) { b.cb(); break; }
  tapQueue = [];
  if (scene === 'fight' || scene === 'result') {
    if (camera.trauma > 0) { camera.trauma = Math.max(0, camera.trauma - 0.025); const s = camera.trauma * camera.trauma; camera.sx = rnd(-1, 1) * 22 * s; camera.sy = rnd(-1, 1) * 16 * s; } else camera.sx = camera.sy = 0;
    if (flashA > 0) flashA = Math.max(0, flashA - 0.06); if (darken > 0) darken--;
    parts.forEach(p => { p.x += p.vx; p.y += p.vy; if (p.kind === 'spark') { p.vx *= 0.9; p.vy = p.vy * 0.9 + 0.3; } else if (p.kind === 'dust') { p.vx *= 0.95; p.vy *= 0.95; } p.life--; }); parts = parts.filter(p => p.life > 0);
    rings.forEach(r => { r.r += (r.max - r.r) * 0.25; r.life--; }); rings = rings.filter(r => r.life > 0);
    texts.forEach(t => t.life--); texts = texts.filter(t => t.life > 0);
    if (scene === 'fight') {
      if (hitstop > 0) hitstop--;
      else if (slowmo > 0) { slowmo--; if (slowmo % 3 === 0) fight.update(); }
      else fight.update();
    }
  }
  clearPressed();
}
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(scale, 0, 0, scale, offX, offY);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  menuButtons = [];
  if (scene === 'title') drawTitle(ctx); else if (scene === 'help') drawHelp(ctx); else if (scene === 'select') drawSelect(ctx); else if (scene === 'fight') drawFight(ctx); else if (scene === 'result') drawResult(ctx);
  ctx.restore();
}
requestAnimationFrame(frame);
