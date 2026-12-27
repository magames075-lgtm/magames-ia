// VIDA LOKA RJ — construção do mundo (cidade, orla, morro, pontos turísticos)
import * as THREE from '../lib/three.module.min.js';
import { mergeGeometries } from '../lib/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from '../lib/jsm/geometries/RoundedBoxGeometry.js';

export const XS = []; for (let x = -400; x <= 400; x += 80) XS.push(x);
export const ZS = []; for (let z = -320; z <= 160; z += 80) ZS.push(z);
export const ROAD_W = 16, LANE = 4, WALK = 10;
export const MORRO = { x: -600, z: -140 };
export const CORCO = { x: 40, z: -560 };
export const WATER_Y = -0.6;

// ---------- aleatório determinístico ----------
let seed = 1337;
export function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
export const rr = (a, b) => a + (b - a) * rnd();
export const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

// ---------- relevo ----------
const gauss = (x, z, cx, cz, r, h) => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function cityMask(x, z) { // 1 dentro da cidade plana
  const dx = Math.max(0, Math.abs(x) - 430), dz = Math.max(0, -340 - z, z - 186);
  return 1 - sstep(0, 45, Math.hypot(dx, dz));
}
export function H(x, z) {
  let h = 0;
  const n = Math.sin(x * 0.045) * Math.cos(z * 0.038) * 5 + Math.sin(x * 0.11 + z * 0.07) * 2;
  h = Math.max(h, gauss(x, z, MORRO.x, MORRO.z, 175, 78) + n * 0.6);
  h = Math.max(h, gauss(x, z, CORCO.x, CORCO.z, 200, 128) + n);
  h = Math.max(h, gauss(x, z, -260, -560, 170, 70) + n);
  h = Math.max(h, gauss(x, z, 380, -520, 220, 90) + n);
  const ex = Math.max(0, Math.abs(x) - 560), ez = Math.max(0, -z - 480);
  h = Math.max(h, ex * 0.42 + ez * 0.3 + (ex + ez > 0 ? n * 2 : 0));
  h *= 1 - cityMask(x, z);
  if (z > 228) h -= (z - 228) * 0.09; // praia descendo para o mar
  if (Math.abs(x) > 470 && z > 150 && z < 240) h = Math.max(h, (Math.abs(x) - 470) * 0.3);
  return h;
}

// ---------- texturas procedurais ----------
function ctex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function noiseFill(g, w, h, base, amt) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h / 6; i++) { const v = Math.random() * amt; g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${v})`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
}
export function makeTextures() {
  const T = {};
  T.wall = ctex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#e9e6e0', 0.06);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * 64 + 14, y = j * 64 + 12;
      g.fillStyle = '#5d6b78'; g.fillRect(x - 3, y - 3, 42, 46);
      const gr = g.createLinearGradient(x, y, x + 36, y + 40); gr.addColorStop(0, '#9fb6c9'); gr.addColorStop(.5, '#3d4f60'); gr.addColorStop(1, '#22303d');
      g.fillStyle = gr; g.fillRect(x, y, 36, 40);
      g.fillStyle = '#d8d3c8'; g.fillRect(x - 4, y + 42, 44, 5); // peitoril
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 17, y, 2, 40);
    }
  });
  T.wallEm = ctex(256, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      if (Math.random() < 0.45) { const c = pick(['#ffd28a', '#ffe9b8', '#bfe3ff', '#ffc070']); g.fillStyle = c; g.fillRect(i * 64 + 14, j * 64 + 12, 36, 40); }
    }
  });
  T.asphalt = ctex(256, 64, (g, w, h) => {
    noiseFill(g, w, h, '#3a3b3f', 0.12);
    g.fillStyle = '#e8e8e8'; g.fillRect(0, 3, w, 2); g.fillRect(0, h - 5, w, 2);
    g.fillStyle = '#f2c230'; g.fillRect(0, h / 2 - 2, w, 1.6); g.fillRect(0, h / 2 + 1, w, 1.6);
    g.fillStyle = '#ddd'; for (let x = 0; x < w; x += 64) { g.fillRect(x, h * 0.25 - 1, 34, 1.6); g.fillRect(x, h * 0.75 - 1, 34, 1.6); }
  });
  T.inter = ctex(64, 64, (g, w, h) => noiseFill(g, w, h, '#38393d', 0.12));
  T.zebra = ctex(128, 32, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(240,240,240,.92)'; for (let x = 4; x < w; x += 16) g.fillRect(x, 0, 9, h); });
  T.walk = ctex(128, 128, (g, w, h) => {
    noiseFill(g, w, h, '#b9b3a8', 0.08); g.strokeStyle = 'rgba(70,60,50,.35)'; g.lineWidth = 1;
    for (let i = 0; i <= w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  });
  T.calcadao = ctex(256, 128, (g, w, h) => { // ondas de Copacabana
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#151515';
    for (let band = -1; band < 4; band++) {
      g.beginPath(); const y0 = band * 40 + 8;
      for (let x = 0; x <= w; x += 2) g.lineTo(x, y0 + Math.sin(x / w * Math.PI * 4) * 12);
      for (let x = w; x >= 0; x -= 2) g.lineTo(x, y0 + 20 + Math.sin(x / w * Math.PI * 4) * 12);
      g.closePath(); g.fill();
    }
  });
  T.house = ctex(64, 64, (g, w, h) => {
    noiseFill(g, w, h, '#eeeeee', 0.12);
    g.fillStyle = '#2e3540'; g.fillRect(10, 18, 16, 14); g.fillRect(38, 30, 14, 34);
    g.fillStyle = '#8a8a8a'; g.fillRect(8, 31, 20, 3);
  });
  T.field = ctex(256, 512, (g, w, h) => {
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#2f8a3a' : '#2a7d34'; g.fillRect(0, i * 32, w, 32); }
    g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(12, 12, w - 24, h - 24); g.beginPath(); g.moveTo(12, h / 2); g.lineTo(w - 12, h / 2); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, 40, 0, 7); g.stroke(); g.strokeRect(w / 2 - 60, 12, 120, 60); g.strokeRect(w / 2 - 60, h - 72, 120, 60);
  });
  T.glow = ctex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,240,200,1)'); r.addColorStop(.25, 'rgba(255,200,120,.6)'); r.addColorStop(1, 'rgba(255,160,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  return T;
}

export function textSprite(text, color = '#ffd23a', bg = 'rgba(0,0,0,.65)', scale = 1) {
  const c = document.createElement('canvas'); const g = c.getContext('2d');
  g.font = 'bold 44px system-ui,Arial'; const w = Math.ceil(g.measureText(text).width) + 40; c.width = w; c.height = 72;
  g.font = 'bold 44px system-ui,Arial'; g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, 72, 16); g.fill();
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 20, 38);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false }));
  s.scale.set(w / 72 * 3 * scale, 3 * scale, 1); return s;
}

// ---------- colisão ----------
const CS = 32; const GRID = new Map();
export const BOXES = [];
export function addBox(minx, minz, maxx, maxz, h = 30, tag) {
  const b = { minx, minz, maxx, maxz, h, tag, base0: 0 }; BOXES.push(b);
  for (let cx = Math.floor(minx / CS); cx <= Math.floor(maxx / CS); cx++)
    for (let cz = Math.floor(minz / CS); cz <= Math.floor(maxz / CS); cz++) {
      const k = cx * 10007 + cz; if (!GRID.has(k)) GRID.set(k, []); GRID.get(k).push(b);
    }
  return b;
}
// empurra um círculo para fora das caixas; devolve a normal do choque ou null
export function collide(p, r, y = 0) {
  let hit = null;
  const cx0 = Math.floor((p.x - r) / CS), cx1 = Math.floor((p.x + r) / CS), cz0 = Math.floor((p.z - r) / CS), cz1 = Math.floor((p.z + r) / CS);
  for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
    const list = GRID.get(cx * 10007 + cz); if (!list) continue;
    for (const b of list) {
      if (y > b.h + b.base0) continue;
      const qx = Math.max(b.minx, Math.min(p.x, b.maxx)), qz = Math.max(b.minz, Math.min(p.z, b.maxz));
      let dx = p.x - qx, dz = p.z - qz; const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 < 1e-6) { // centro dentro da caixa: sai pelo lado mais perto
          const opts = [[p.x - b.minx, -1, 0], [b.maxx - p.x, 1, 0], [p.z - b.minz, 0, -1], [b.maxz - p.z, 0, 1]].sort((a, c) => a[0] - c[0]);
          const o = opts[0]; p.x += o[1] * (o[0] + r); p.z += o[2] * (o[0] + r); hit = { x: o[1], z: o[2] };
        } else { const d = Math.sqrt(d2); dx /= d; dz /= d; p.x = qx + dx * r; p.z = qz + dz * r; hit = { x: dx, z: dz }; }
      }
    }
  }
  // mar fundo e limites
  if (H(p.x, p.z) < -1.4) { const back = Math.min(1.5, 0.5 + r); p.z -= back; hit = hit || { x: 0, z: -1 }; }
  const L = 1050; if (Math.abs(p.x) > L) { p.x = Math.sign(p.x) * L; hit = { x: -Math.sign(p.x), z: 0 }; } if (Math.abs(p.z) > L) { p.z = Math.sign(p.z) * L; hit = { x: 0, z: -Math.sign(p.z) }; }
  return hit;
}

// ---------- pontos de interesse ----------
export const POI = {};
function lotSidewalk(i, j, a, b) { // ponto na calçada em frente ao lote
  const x0 = XS[i] + 12, z0 = ZS[j] + 12; const cx = x0 + 14 + a * 28, cz = z0 + 14 + b * 28;
  return b === 0 ? new THREE.Vector3(cx, 0, ZS[j] + WALK) : new THREE.Vector3(cx, 0, ZS[j + 1] - WALK);
}

// ---------- construção ----------
export function buildWorld(scene, Q, T) {
  const W = { lampGlow: null, bMat: null, water: null, foam: null, cristoMat: null, kites: [], beacons: null, cable: null, stars: null, dynamic: [] };
  const stdShadow = (m) => { m.castShadow = Q.shadow; m.receiveShadow = Q.shadow; return m; };

  // --- terreno ---
  const SEG = Q.low ? 150 : 220, SIZE = 2400;
  const tg = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position; const col = new Float32Array(pos.count * 3); const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i); const m = cityMask(x, z); let h = H(x, z); pos.setY(i, h - m * 0.25);
    if (m > 0.6) c.set('#8d8a84');
    else if (z > 184 && h < 2.5) c.set(h < WATER_Y + 0.4 ? '#b9a57a' : '#e9d7a8');
    else { const gr = 0.5 + 0.5 * Math.sin(x * 0.07) * Math.cos(z * 0.06); c.setRGB(0.20 + gr * 0.08 + (h > 60 ? 0.06 : 0), 0.36 + gr * 0.1, 0.16); if (h < 3 && m > 0.1) c.lerp(new THREE.Color('#8b7d62'), 0.5); }
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3)); tg.computeVertexNormals();
  const ground = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  ground.receiveShadow = Q.shadow; scene.add(ground);

  // --- calçada da cidade ---
  const base = new THREE.PlaneGeometry(860, 508); base.rotateX(-Math.PI / 2); base.translate(0, 0.0, -340 + 254);
  const uvb = base.attributes.uv; for (let i = 0; i < uvb.count; i++) uvb.setXY(i, uvb.getX(i) * 860 / 4, uvb.getY(i) * 508 / 4);
  const baseM = new THREE.Mesh(base, new THREE.MeshStandardMaterial({ map: T.walk, roughness: 0.9 })); baseM.receiveShadow = Q.shadow; scene.add(baseM);

  // --- ruas ---
  const roads = [], inters = [], zebras = [];
  const roadPlane = (len, alongX, cx, cz) => {
    const g = new THREE.PlaneGeometry(len, ROAD_W); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 32);
    if (!alongX) g.rotateY(Math.PI / 2); g.translate(cx, 0.03, cz); return g;
  };
  for (const z of ZS) roads.push(roadPlane(XS[XS.length - 1] - XS[0] + ROAD_W, true, 0, z));
  for (const x of XS) roads.push(roadPlane(ZS[ZS.length - 1] - ZS[0] + ROAD_W, false, x, (ZS[0] + ZS[ZS.length - 1]) / 2));
  for (const x of XS) for (const z of ZS) {
    const g = new THREE.PlaneGeometry(ROAD_W, ROAD_W); g.rotateX(-Math.PI / 2); g.translate(x, 0.045, z); inters.push(g);
    for (const [ox, oz, rot] of [[0, -ROAD_W / 2 - 1.6, 0], [0, ROAD_W / 2 + 1.6, 0], [-ROAD_W / 2 - 1.6, 0, 1], [ROAD_W / 2 + 1.6, 0, 1]]) {
      const zg = new THREE.PlaneGeometry(ROAD_W - 2, 3); zg.rotateX(-Math.PI / 2); if (rot) zg.rotateY(Math.PI / 2); zg.translate(x + ox, 0.06, z + oz); zebras.push(zg);
    }
  }
  const roadMat = new THREE.MeshStandardMaterial({ map: T.asphalt, roughness: 0.75, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const rm = new THREE.Mesh(mergeGeometries(roads), roadMat); rm.receiveShadow = Q.shadow; scene.add(rm);
  const im = new THREE.Mesh(mergeGeometries(inters), new THREE.MeshStandardMaterial({ map: T.inter, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); im.receiveShadow = Q.shadow; scene.add(im);
  const zm = new THREE.Mesh(mergeGeometries(zebras), new THREE.MeshStandardMaterial({ map: T.zebra, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); scene.add(zm);
  // avenida até o morro (estrada de terra batida pintada)
  const dirt = new THREE.PlaneGeometry(170, 12, 40, 1); dirt.rotateX(-Math.PI / 2);
  const dp = dirt.attributes.position; for (let i = 0; i < dp.count; i++) { const x = dp.getX(i) - 485, z = dp.getZ(i) - 160; dp.setXYZ(i, x, H(x, z) + 0.12, z); }
  const dirtUv = dirt.attributes.uv; for (let i = 0; i < dirtUv.count; i++) dirtUv.setX(i, dirtUv.getX(i) * 170 / 32);
  dirt.computeVertexNormals(); scene.add(new THREE.Mesh(dirt, roadMat));

  // --- calçadão de Copacabana ---
  const cg = new THREE.PlaneGeometry(880, 16); cg.rotateX(-Math.PI / 2); cg.translate(0, 0.02, 176);
  const cuv = cg.attributes.uv; for (let i = 0; i < cuv.count; i++) cuv.setXY(i, cuv.getX(i) * 880 / 16, cuv.getY(i) * 1);
  const calc = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ map: T.calcadao, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1 })); calc.receiveShadow = Q.shadow; scene.add(calc);

  // --- prédios (instanciados, janelas escalonadas no shader) ---
  const bMat = new THREE.MeshStandardMaterial({ map: T.wall, emissiveMap: T.wallEm, emissive: 0xffe2b0, emissiveIntensity: 0, roughness: 0.75, metalness: 0.05 });
  bMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_INSTANCING
  vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  float hs = abs(normal.x) > 0.5 ? sc.z : sc.x;
  vec2 rep = abs(normal.y) > 0.5 ? vec2(0.0) : vec2(hs / 12.0, sc.y / 13.0);
  #ifdef USE_MAP
    vMapUv = vMapUv * rep + vec2(0.0, 0.0);
  #endif
  #ifdef USE_EMISSIVEMAP
    vEmissiveMapUv = vEmissiveMapUv * rep + vec2(floor(sc.x * 3.7) * 0.25, floor(sc.z * 1.3) * 0.25);
  #endif
#endif`);
  };
  W.bMat = bMat;
  const blds = []; // {x,z,w,d,h,color}
  const PAL = { centro: ['#9fb4c8', '#c9ccd1', '#8ea0b3', '#b7c2cc', '#d4d0c8'], orla: ['#efe6d4', '#f6f2ea', '#e2d3b6', '#dfe7ea', '#f0dcc8'], lapa: ['#e07a5f', '#f2cc8f', '#81b29a', '#5b8fd1', '#e9c46a', '#f4a261', '#d885a3'], bairro: ['#e8e2d6', '#d7cfc2', '#f1e7d0', '#c9d6df', '#e7d3c1'] };
  const special = { '8,1': 'estadio', '4,3': 'praca', '1,2': 'praca' };
  const poiLots = {
    '6,3,0,0': ['Delegacia', '#2d5fa8', 18], '3,2,1,0': ['Hospital', '#f4f4f4', 22], '5,0,0,1': ['Prefeitura', '#e9dcc0', 26],
    '6,0,1,1': ['Câmara', '#d9c6a0', 20], '2,5,0,1': ['Boteco do Zé', '#2f9e5b', 7], '7,4,1,1': ['Padaria Pão Nosso', '#e0a040', 8],
    '4,1,1,0': ['Banco', '#1f3c6e', 34], '9,4,0,1': ['Shopping', '#c8c8d0', 18], '1,4,1,0': ['Igreja', '#f1ede4', 16], '0,1,0,0': ['Oficina', '#7a7a7a', 8]
  };
  const signs = [];
  for (let i = 0; i < XS.length - 1; i++) for (let j = 0; j < ZS.length - 1; j++) {
    const x0 = XS[i] + 12, x1 = XS[i + 1] - 12, z0 = ZS[j] + 12, z1 = ZS[j + 1] - 12;
    const sp = special[i + ',' + j];
    if (sp === 'estadio') {
      buildStadium(scene, (x0 + x1) / 2, (z0 + z1) / 2, T, Q); addBox(x0, z0, x1, z1, 22, 'estadio');
      POI['Estádio'] = new THREE.Vector3((x0 + x1) / 2, 0, z1 + 2); signs.push(['ESTÁDIO DO POVO', (x0 + x1) / 2, 30, (z0 + z1) / 2]); continue;
    }
    if (sp === 'praca') { buildPraca(scene, x0, z0, x1, z1, Q, W); POI[i === 4 ? 'Praça da Paz' : 'Praça XV'] = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2 + 14); continue; }
    const area = (i >= 4 && i <= 6 && j <= 1) ? 'centro' : (j === 5 ? 'orla' : (i >= 1 && i <= 3 && j >= 1 && j <= 3) ? 'lapa' : 'bairro');
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      const cx = x0 + 14 + a * 28, cz = z0 + 14 + b * 28;
      const pk = poiLots[i + ',' + j + ',' + a + ',' + b];
      let w = rr(18, 25), d = rr(18, 25), h, color;
      if (pk) { h = pk[2]; color = pk[1]; w = 24; d = 24; POI[pk[0]] = lotSidewalk(i, j, a, b); signs.push([pk[0].toUpperCase(), cx, h + 3, cz]); }
      else {
        if (rnd() < 0.08) continue; // terreno vazio / estacionamento
        h = area === 'centro' ? rr(45, 125) : area === 'orla' ? rr(26, 50) : area === 'lapa' ? rr(7, 15) : rr(9, 30);
        color = pick(PAL[area]);
      }
      blds.push({ x: cx + rr(-1.5, 1.5), z: cz + rr(-1.5, 1.5), w, d, h, color });
    }
  }
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  const bIM = new THREE.InstancedMesh(box, bMat, blds.length); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  blds.forEach((b, k) => { m4.compose(v.set(b.x, 0, b.z), q, s.set(b.w, b.h, b.d)); bIM.setMatrixAt(k, m4); bIM.setColorAt(k, c.set(b.color)); addBox(b.x - b.w / 2, b.z - b.d / 2, b.x + b.w / 2, b.z + b.d / 2, b.h, 'bld').base0 = 0; });
  stdShadow(bIM); scene.add(bIM);
  // telhados: caixas d'água e ar-condicionado, antenas com luz vermelha
  const roofs = []; const beac = [];
  blds.forEach((b) => { if (b.h > 14) { roofs.push([b.x + rr(-b.w / 4, b.w / 4), b.h, b.z + rr(-b.d / 4, b.d / 4), rr(3, 6), rr(2, 3.5), rr(3, 6)]); } if (b.h > 70) beac.push(b.x, b.h + 8, b.z); });
  const rIM = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: '#8b8d91', roughness: 0.8 }), roofs.length);
  roofs.forEach((r, k) => { m4.compose(v.set(r[0], r[1], r[2]), q, s.set(r[3], r[4], r[5])); rIM.setMatrixAt(k, m4); }); scene.add(rIM);
  const ant = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.25, 8, 5).translate(0, 4, 0), new THREE.MeshStandardMaterial({ color: '#555' }), beac.length / 3);
  for (let k = 0; k < beac.length / 3; k++) { m4.makeTranslation(beac[k * 3], beac[k * 3 + 1] - 8, beac[k * 3 + 2]); ant.setMatrixAt(k, m4); } scene.add(ant);
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(beac, 3));
  W.beacons = new THREE.Points(bg, new THREE.PointsMaterial({ color: 0xff2222, size: 5, map: T.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  scene.add(W.beacons);
  // letreiros
  for (const [t, x, y, z] of signs) { const sp = textSprite(t); sp.position.set(x, y, z); scene.add(sp); }
  // faixa azul na delegacia, cruz no hospital
  if (POI['Hospital']) { const cr = textSprite('✚ HOSPITAL', '#ff2a2a', 'rgba(255,255,255,.85)', 1.2); cr.position.set(POI['Hospital'].x, 26, POI['Hospital'].z - 14); scene.add(cr); }

  // --- postes de luz ---
  const lamps = [];
  for (const z of ZS) for (let x = -390; x <= 390; x += 40) { if (XS.some((xx) => Math.abs(xx - x) < 10)) continue; lamps.push([x, z - 9.5], [x, z + 9.5]); }
  for (const x of XS) for (let z = -310; z <= 150; z += 40) { if (ZS.some((zz) => Math.abs(zz - z) < 10)) continue; lamps.push([x - 9.5, z], [x + 9.5, z]); }
  for (let x = -420; x <= 420; x += 30) lamps.push([x, 184]);
  const poleG = mergeGeometries([new THREE.CylinderGeometry(0.12, 0.18, 8, 6).translate(0, 4, 0), new THREE.BoxGeometry(1.4, 0.25, 0.5).translate(0.5, 8, 0)]);
  const pIM = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: '#3b3f45', metalness: 0.6, roughness: 0.4 }), lamps.length);
  const gpos = [];
  lamps.forEach((l, k) => { m4.makeTranslation(l[0], 0, l[1]); pIM.setMatrixAt(k, m4); gpos.push(l[0] + 0.8, 7.8, l[1]); }); scene.add(pIM);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(gpos, 3));
  W.lampGlow = new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xffc27a, size: 9, map: T.glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(W.lampGlow);
  // poças de luz no chão (decalques aditivos)
  const poolG = new THREE.PlaneGeometry(10, 10); poolG.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolG, new THREE.MeshBasicMaterial({ map: T.glow, color: 0xffa860, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }), lamps.length);
  lamps.forEach((l, k) => { m4.makeTranslation(l[0] + 0.8, 0.08, l[1]); pools.setMatrixAt(k, m4); }); scene.add(pools); W.lampPools = pools;

  // --- orla: palmeiras, guarda-sóis, quiosques ---
  const palms = []; for (let x = -420; x <= 420; x += 17) { palms.push([x + rr(-2, 2), 169.5]); if (rnd() < .7) palms.push([x + rr(-3, 3), 186 + rr(0, 4)]); }
  buildPalms(scene, palms, Q);
  const umb = []; for (let k = 0; k < 70; k++) umb.push([rr(-400, 400), rr(196, 226)]);
  const umbG = mergeGeometries([new THREE.ConeGeometry(1.8, 0.8, 10, 1, true).translate(0, 2.3, 0), new THREE.CylinderGeometry(0.04, 0.04, 2.3, 4).translate(0, 1.15, 0)]);
  const uIM = new THREE.InstancedMesh(umbG, new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), umb.length);
  umb.forEach((u, k) => { m4.compose(v.set(u[0], H(u[0], u[1]), u[1]), q.setFromEuler(new THREE.Euler(rr(-.15, .15), 0, rr(-.15, .15))), s.set(1, 1, 1)); uIM.setMatrixAt(k, m4); uIM.setColorAt(k, c.set(pick(['#ff3b3b', '#ffd23a', '#2ea0ff', '#2fd17a', '#ff7ad1', '#ffffff', '#ff8c1a']))); });
  q.identity(); uIM.castShadow = Q.shadow; scene.add(uIM);
  const kiosks = [-300, -150, 0, 150, 300];
  for (const kx of kiosks) {
    const k = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 4), new THREE.MeshStandardMaterial({ color: '#f5f5f5' }));
    body.position.y = 1.5; const roof = new THREE.Mesh(new THREE.BoxGeometry(7, 0.4, 6), new THREE.MeshStandardMaterial({ color: '#1f8f4e' })); roof.position.y = 3.3;
    k.add(body, roof); k.position.set(kx, 0, 190); stdShadow(body); scene.add(k); addBox(kx - 2.5, 188, kx + 2.5, 192, 4).base0 = 0;
    const sp = textSprite(pick(['ÁGUA DE COCO', 'MATE GELADO', 'BISCOITO GLOBO', 'AÇAÍ', 'CAIPIRINHA']), '#fff', 'rgba(20,120,60,.85)', 0.6); sp.position.set(kx, 5, 190); scene.add(sp);
  }
  POI['Feira da Orla'] = new THREE.Vector3(-150, 0, 180); POI['Posto 6'] = new THREE.Vector3(300, 0, 200); POI['Roda de Samba'] = new THREE.Vector3(-60, 0, 205);
  POI['Píer'] = new THREE.Vector3(-380, 0, 196);
  // píer de madeira
  const pier = new THREE.Mesh(new THREE.BoxGeometry(8, 0.6, 70), new THREE.MeshStandardMaterial({ color: '#7a5a3a', roughness: 0.9 })); pier.position.set(-380, 0.2, 230); stdShadow(pier); scene.add(pier);

  // --- mar ---
  const wg = new THREE.PlaneGeometry(3000, 1400, Q.low ? 60 : 120, Q.low ? 28 : 56); wg.rotateX(-Math.PI / 2); wg.translate(0, WATER_Y, 236 + 700);
  const wMat = new THREE.MeshStandardMaterial({ color: '#0f5f80', roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.92 });
  const wu = { value: 0 }; wMat.userData.t = wu;
  wMat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = wu;
    sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float w1 = sin(position.x * 0.06 + uT * 1.1) * 0.35 + sin(position.z * 0.09 - uT * 1.6) * 0.45 + sin((position.x + position.z) * 0.15 + uT * 2.3) * 0.15;
      transformed.y += w1;`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      float dx = cos(position.x * 0.06 + uT * 1.1) * 0.35 * 0.06 + cos((position.x + position.z) * 0.15 + uT * 2.3) * 0.15 * 0.15;
      float dz = cos(position.z * 0.09 - uT * 1.6) * 0.45 * 0.09 + cos((position.x + position.z) * 0.15 + uT * 2.3) * 0.15 * 0.15;
      objectNormal = normalize(vec3(-dx, 1.0, -dz));`);
  };
  W.water = new THREE.Mesh(wg, wMat); W.water.receiveShadow = Q.shadow; scene.add(W.water);
  const fg = new THREE.PlaneGeometry(1000, 3, 100, 1); fg.rotateX(-Math.PI / 2);
  W.foam = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
  W.foam.position.set(0, WATER_Y + 0.25, 234.5); scene.add(W.foam);

  // --- Pão de Açúcar e Morro da Urca, com bondinho ---
  const rock = (sx, sy, sz, x, z) => {
    const g = new THREE.SphereGeometry(1, 28, 20); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const n = 1 + 0.06 * Math.sin(p.getX(i) * 9 + p.getZ(i) * 5) + 0.04 * Math.sin(p.getY(i) * 13); p.setXYZ(i, p.getX(i) * n, p.getY(i), p.getZ(i) * n); }
    g.computeVertexNormals(); const cc = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const yy = p.getY(i); const cl = yy > 0.75 ? new THREE.Color('#3f6b35') : new THREE.Color('#6f6a62').lerp(new THREE.Color('#4a5a40'), Math.max(0, Math.sin(i))); cc[i * 3] = cl.r; cc[i * 3 + 1] = cl.g; cc[i * 3 + 2] = cl.b; }
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
    m.scale.set(sx, sy, sz); m.position.set(x, -18, z); m.castShadow = Q.shadow; scene.add(m); return m;
  };
  rock(58, 140, 66, 620, 470); rock(60, 75, 55, 500, 420);
  const p1 = new THREE.Vector3(505, 56, 420), p2 = new THREE.Vector3(612, 120, 466);
  const cableG = new THREE.BufferGeometry().setFromPoints([p1, p2]); scene.add(new THREE.Line(cableG, new THREE.LineBasicMaterial({ color: '#222' })));
  const cab = new THREE.Mesh(new THREE.BoxGeometry(3, 2.6, 3), new THREE.MeshStandardMaterial({ color: '#d6e9f5', metalness: .3, roughness: .3 })); scene.add(cab);
  W.cable = { mesh: cab, a: p1, b: p2 };

  // --- Cristo Redentor ---
  const ch = H(CORCO.x, CORCO.z);
  const stone = new THREE.MeshStandardMaterial({ color: '#e9e6df', roughness: 0.9, emissive: '#fff6e0', emissiveIntensity: 0 }); W.cristoMat = stone;
  const cristo = new THREE.Group();
  const ped = new THREE.Mesh(new THREE.BoxGeometry(9, 9, 9), stone); ped.position.y = 4.5;
  const robe = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4.2, 20, 14), stone); robe.position.y = 19;
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.3, 5, 14), stone); chest.position.y = 30;
  const arms = new THREE.Mesh(new RoundedBoxGeometry(28, 2.3, 2.3, 2, 0.6), stone); arms.position.y = 31.5;
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 12), stone); head.position.y = 34.8;
  cristo.add(ped, robe, chest, arms, head); cristo.traverse((o) => { if (o.isMesh) o.castShadow = Q.shadow; });
  cristo.position.set(CORCO.x, ch - 1, CORCO.z); cristo.rotation.y = 0.15; scene.add(cristo); addBox(CORCO.x - 5, CORCO.z - 5, CORCO.x + 5, CORCO.z + 5, 999);
  POI['Cristo Redentor'] = new THREE.Vector3(CORCO.x, 0, CORCO.z + 12);
  const cs = textSprite('CRISTO REDENTOR', '#fff', 'rgba(0,0,0,.4)', 1.4); cs.position.set(CORCO.x, ch + 46, CORCO.z); scene.add(cs);

  // --- Morro da Esperança (favela) ---
  buildFavela(scene, Q, W, T);
  POI['QG do Morro'] = new THREE.Vector3(MORRO.x + 20, 0, MORRO.z + 10);
  POI['Galpão da Zona Oeste'] = new THREE.Vector3(480, 0, -200);
  const gal = new THREE.Mesh(new THREE.BoxGeometry(30, 9, 20), new THREE.MeshStandardMaterial({ color: '#6f7f86', metalness: .4, roughness: .6 })); gal.position.set(480, 4.5 + H(480, -215), -215); stdShadow(gal); scene.add(gal);
  addBox(465, -225, 495, -205, 9 + H(480, -215)).base0 = -50;
  const gs = textSprite('GALPÃO Z.O.', '#fff', 'rgba(0,0,0,.6)'); gs.position.set(480, 14 + H(480, -215), -215); scene.add(gs);

  // --- mata atlântica nos morros ---
  const trees = [];
  for (let k = 0; k < Q.trees * 3 && trees.length < Q.trees; k++) {
    const x = rr(-1000, 1000), z = rr(-1000, 200); const h = H(x, z);
    if (h < 6 || cityMask(x, z) > 0.01) continue;
    if (Math.hypot(x - MORRO.x, z - MORRO.z) < 150 && rnd() < 0.85) continue;
    trees.push([x, h, z, rr(0.8, 1.7)]);
  }
  const trunkG = new THREE.CylinderGeometry(0.3, 0.5, 4, 5).translate(0, 2, 0);
  const crownG = new THREE.IcosahedronGeometry(3.2, 1).translate(0, 6, 0);
  const tIM = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: '#5a3d26' }), trees.length);
  const cIM = new THREE.InstancedMesh(crownG, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), trees.length);
  trees.forEach((t, k) => { m4.compose(v.set(t[0], t[1] - 0.5, t[2]), q, s.set(t[3], t[3] * rr(0.9, 1.4), t[3])); tIM.setMatrixAt(k, m4); cIM.setMatrixAt(k, m4); cIM.setColorAt(k, c.setHSL(rr(0.22, 0.32), rr(0.45, 0.7), rr(0.18, 0.32))); });
  cIM.castShadow = Q.shadow; scene.add(tIM, cIM);

  // --- estrelas ---
  const sp = []; for (let k = 0; k < 1500; k++) { const th = rnd() * Math.PI * 2, ph = rnd() * Math.PI * 0.45; sp.push(Math.cos(th) * Math.cos(ph) * 1800, Math.sin(ph) * 1800 + 50, Math.sin(th) * Math.cos(ph) * 1800); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  W.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); scene.add(W.stars);

  return W;
}

function buildPalms(scene, list, Q) {
  const trunk = new THREE.CylinderGeometry(0.22, 0.38, 9, 7, 6).translate(0, 4.5, 0);
  const tp = trunk.attributes.position; for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); tp.setX(i, tp.getX(i) + Math.pow(y / 9, 2) * 1.2); }
  trunk.computeVertexNormals();
  const leaves = [];
  for (let k = 0; k < 8; k++) {
    const g = new THREE.PlaneGeometry(1.3, 5.2, 1, 6); g.translate(0, 2.6, 0); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -Math.pow(y / 5.2, 2) * 2.4); p.setX(i, p.getX(i) * (1 - y / 6)); }
    g.rotateX(-Math.PI / 2 + 0.5); g.rotateY(k / 8 * Math.PI * 2); g.translate(1.2, 9, 0); leaves.push(g);
  }
  const lg = mergeGeometries(leaves); lg.computeVertexNormals();
  const tI = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: '#8a6a4a', roughness: 1 }), list.length);
  const lI = new THREE.InstancedMesh(lg, new THREE.MeshStandardMaterial({ color: '#2f7d32', side: THREE.DoubleSide, roughness: 0.8 }), list.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  list.forEach((p, k) => { const sc = rr(0.85, 1.25); m4.compose(v.set(p[0], H(p[0], p[1]), p[1]), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr(0, 6.28)), s.set(sc, sc, sc)); tI.setMatrixAt(k, m4); lI.setMatrixAt(k, m4); });
  tI.castShadow = lI.castShadow = Q.shadow; scene.add(tI, lI);
}

function buildPraca(scene, x0, z0, x1, z1, Q, W) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#3f8a3c', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 })); m.position.set((x0 + x1) / 2, 0.03, (z0 + z1) / 2); m.receiveShadow = Q.shadow; scene.add(m);
  const fount = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.5, 1.2, 24), new THREE.MeshStandardMaterial({ color: '#cfcac0' })); fount.position.set((x0 + x1) / 2, 0.6, (z0 + z1) / 2); scene.add(fount);
  const wat = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.2, 24), new THREE.MeshStandardMaterial({ color: '#3aa7d8', roughness: .1, metalness: .3 })); wat.position.set((x0 + x1) / 2, 1.15, (z0 + z1) / 2); scene.add(wat);
  addBox((x0 + x1) / 2 - 5, (z0 + z1) / 2 - 5, (x0 + x1) / 2 + 5, (z0 + z1) / 2 + 5, 1.2).base0 = 0;
  const crown = new THREE.IcosahedronGeometry(3.5, 1), trunk = new THREE.CylinderGeometry(0.35, 0.5, 4, 6);
  const cm = new THREE.MeshStandardMaterial({ color: '#2e6b2a', flatShading: true }), tm = new THREE.MeshStandardMaterial({ color: '#5a3d26' });
  for (let k = 0; k < 10; k++) {
    const x = rr(x0 + 4, x1 - 4), z = rr(z0 + 4, z1 - 4); if (Math.hypot(x - (x0 + x1) / 2, z - (z0 + z1) / 2) < 9) continue;
    const t = new THREE.Mesh(trunk, tm); t.position.set(x, 2, z); const cr = new THREE.Mesh(crown, cm); cr.position.set(x, 6, z); cr.castShadow = Q.shadow; scene.add(t, cr); addBox(x - .5, z - .5, x + .5, z + .5, 4).base0 = 0;
  }
}

function buildStadium(scene, x, z, T, Q) {
  const prof = []; const R = 27;
  prof.push(new THREE.Vector2(R - 8, 0), new THREE.Vector2(R - 8, 1.5), new THREE.Vector2(R, 14), new THREE.Vector2(R + 0.6, 16), new THREE.Vector2(R + 0.6, 0));
  const g = new THREE.LatheGeometry(prof, 48); g.scale(1, 1, 1.25);
  const st = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#dcdcdc', side: THREE.DoubleSide, roughness: .8 })); st.position.set(x, 0, z); st.castShadow = Q.shadow; scene.add(st);
  const roof = new THREE.Mesh(new THREE.TorusGeometry(R - 2, 2.2, 6, 48), new THREE.MeshStandardMaterial({ color: '#f2f2f2', roughness: .4 })); roof.rotation.x = Math.PI / 2; roof.scale.set(1, 1.25, 1); roof.position.set(x, 16.5, z); scene.add(roof);
  const f = new THREE.PlaneGeometry(24, 40); f.rotateX(-Math.PI / 2); const fm = new THREE.Mesh(f, new THREE.MeshStandardMaterial({ map: T.field, roughness: 1 })); fm.position.set(x, 0.1, z); scene.add(fm);
}

function buildFavela(scene, Q, W, T) {
  const houses = []; const occ = new Set();
  for (let k = 0; k < Q.favela * 6 && houses.length < Q.favela; k++) {
    const a = rr(0, Math.PI * 2), r = Math.sqrt(rnd()) * 175; const x = MORRO.x + Math.cos(a) * r, z = MORRO.z + Math.sin(a) * r;
    const h = H(x, z); if (h < 3 || (r < 22)) continue; if (cityMask(x, z) > 0.02) continue;
    const key = Math.floor(x / 7) + ',' + Math.floor(z / 7); if (occ.has(key)) continue; occ.add(key);
    const w = rr(4.5, 6.8), d = rr(4.5, 6.8), ht = rnd() < 0.55 ? rr(2.8, 3.6) : rr(5.6, 7.2);
    houses.push({ x, z, w, d, ht, y: h - 1.2, col: pick(['#b5653d', '#c77a4a', '#a85a35', '#9a948a', '#f6d365', '#7fb7be', '#e88d97', '#a8d08d', '#f2f2f2', '#d97c4b', '#5ba3d0']) });
  }
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const IM = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ map: T.house, roughness: .95 }), houses.length);
  const tanks = houses.filter(() => rnd() < 0.6);
  const TK = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.8, 0.8, 1.2, 10).translate(0, 0.6, 0), new THREE.MeshStandardMaterial({ color: '#2364aa', roughness: .5 }), tanks.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  houses.forEach((hs, k) => {
    m4.compose(v.set(hs.x, hs.y, hs.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr(-0.2, 0.2)), s.set(hs.w, hs.ht + 1.2, hs.d)); IM.setMatrixAt(k, m4); IM.setColorAt(k, c.set(hs.col));
    addBox(hs.x - hs.w / 2, hs.z - hs.d / 2, hs.x + hs.w / 2, hs.z + hs.d / 2, hs.ht + 1.2).base0 = hs.y;
  });
  tanks.forEach((hs, k) => { m4.compose(v.set(hs.x + rr(-1, 1), hs.y + hs.ht + 1.2, hs.z + rr(-1, 1)), q.identity(), s.set(1, 1, 1)); TK.setMatrixAt(k, m4); });
  IM.castShadow = IM.receiveShadow = Q.shadow; scene.add(IM, TK);
  // luzes da favela à noite
  const lp = []; houses.forEach((hs) => { if (rnd() < 0.5) lp.push(hs.x + rr(-2, 2), hs.y + hs.ht * 0.7 + 1, hs.z + rr(-2, 2)); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  W.favelaGlow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffb060, size: 4, map: T.glow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(W.favelaGlow);
  // pipas no céu
  for (let k = 0; k < 14; k++) {
    const kg = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ color: pick(['#ff2d55', '#ffd60a', '#0a84ff', '#30d158', '#ff9f0a', '#bf5af2']), side: THREE.DoubleSide }));
    kg.rotation.z = Math.PI / 4; const bx = MORRO.x + rr(-120, 120), bz = MORRO.z + rr(-120, 120);
    kg.userData = { bx, bz, by: H(bx, bz) + rr(25, 45), ph: rr(0, 6) }; scene.add(kg); W.kites.push(kg);
  }
}
