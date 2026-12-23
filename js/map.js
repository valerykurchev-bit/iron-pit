// The arena: a rusted foundry floor around a lava pit, two high walkways, stairs, a sniper perch
// and jump pads. Everything is axis-aligned boxes, which keeps collision and hit tests simple.
// Units are roughly metres; y is up.
import * as THREE from '../lib/three.module.min.js?v=202612231542';

// solid boxes: [x0, y0, z0, x1, y1, z1, material]
export const BOXES = [];
const box = (x0, y0, z0, x1, y1, z1, m = 'metal') => BOXES.push([x0, y0, z0, x1, y1, z1, m]);

const S = 20;                    // half-size of the arena
// floor around the lava pit (pit is x,z in [-4, 4])
box(-S, -4, -S, S, 0, -4, 'floor'); box(-S, -4, 4, S, 0, S, 'floor');
box(-S, -4, -4, -4, 0, 4, 'floor'); box(4, -4, -4, S, 0, 4, 'floor');
box(-4, -4, -4, 4, -3, 4, 'lava');                      // pit bottom
box(-4, -1, -1, 4, 0, 1, 'grate');                      // bridge over the pit
// outer walls and ceiling
box(-S - 1, -4, -S - 1, S + 1, 12, -S, 'wall'); box(-S - 1, -4, S, S + 1, 12, S + 1, 'wall');
box(-S - 1, -4, -S, -S, 12, S, 'wall'); box(S, -4, -S, S + 1, 12, S, 'wall');
box(-S, 12, -S, S, 13, S, 'wall');
// north and south walkways, 4 m up, with railings
box(-S, 3.4, 14, S, 4, S, 'grate'); box(-S, 4, 13.8, -6, 4.9, 14, 'rail'); box(6, 4, 13.8, 13.8, 4.9, 14, 'rail'); box(18.2, 4, 13.8, S, 4.9, 14, 'rail');
box(-S, 3.4, -S, S, 4, -14, 'grate'); box(6, 4, -14, S, 4.9, -13.8, 'rail'); box(-13.8, 4, -14, -6, 4.9, -13.8, 'rail'); box(-S, 4, -14, -18.2, 4.9, -13.8, 'rail');
// stairs down from the walkways (north: east end, south: west end)
for (let i = 0; i < 7; i++) {
  box(14, 0, 13 - i, 18, 3.5 - i * 0.5, 14 - i, 'step');
  box(-18, 0, -14 + i, -14, 3.5 - i * 0.5, -13 + i, 'step');
}
// sniper perch on the west wall, 7 m up (reached by the west jump pad)
box(-S, 6.4, -3, -16, 7, 3, 'grate'); box(-16, 7, -3, -15.8, 7.8, -1.2, 'rail'); box(-16, 7, 1.2, -15.8, 7.8, 3, 'rail');
// east platform, 2 m up, with steps
box(16, 0, -3, S, 2, 3, 'metal');
for (let i = 0; i < 3; i++) box(15 - i, 0, -1.5, 16 - i, 2 - (i + 1) * 0.5, 1.5, 'step');
// pillars and crates for cover
for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) box(x - 1, 0, z - 1, x + 1, 5, z + 1, 'pillar');
for (const [x, z, s, h] of [[-12, -6, 1.6, 1.6], [12, 7, 1.6, 1.6], [-4, 11, 1.4, 1.4], [5, -11, 1.4, 1.4], [-14, 9, 1.2, 2.4], [14, -9, 1.2, 2.4], [3, 6, 1, 1]])
  box(x - s / 2, 0, z - s / 2, x + s / 2, h, z + s / 2, 'crate');

// jump pads: standing on one launches you
export const PADS = [
  { x: -11, z: 0, v: [-7.2, 21, 0] },       // to the perch
  { x: 0, z: 10, v: [0, 16, 5] },            // to the north walkway
  { x: 0, z: -10, v: [0, 16, -5] },          // to the south walkway
];
export const LAVA_Y = -2.6;

export const SPAWNS = [
  [-16, 0, -10], [16, 0, 10], [-16, 0, 10], [16, 0, -10], [-6, 4, 17], [6, 4, -17], [10, 0, 0], [-10, 0, -12], [0, 0, 16], [0, 0, -16],
].map(([x, y, z]) => ({ x, y, z, yaw: Math.atan2(x, z) }));   // facing the middle

// k: rocket | rail | scatter | health | mega | armor | ammo
export const PICKUPS = [
  { k: 'rocket', x: 0, y: 0, z: 0, t: 20 },
  { k: 'rail', x: -18, y: 7, z: 0, t: 25 },
  { k: 'scatter', x: 10, y: 0, z: -14, t: 15 }, { k: 'scatter', x: -10, y: 0, z: 14, t: 15 },
  { k: 'mega', x: 18, y: 2, z: 0, t: 35 },
  { k: 'armor', x: 0, y: 4, z: 17, t: 25 }, { k: 'armor', x: 0, y: 4, z: -17, t: 25 },
  { k: 'health', x: -8, y: 0, z: -5, t: 12 }, { k: 'health', x: 8, y: 0, z: 5, t: 12 }, { k: 'health', x: -16, y: 0, z: -16, t: 12 }, { k: 'health', x: 16, y: 0, z: 16, t: 12 },
  { k: 'ammo', x: -12, y: 4, z: 17, t: 15 }, { k: 'ammo', x: 12, y: 4, z: -17, t: 15 }, { k: 'ammo', x: 12, y: 0, z: 12, t: 15 }, { k: 'ammo', x: -12, y: 0, z: -14, t: 15 },
];

// waypoints for the bots: [x, y, z] and links
export const NODES = [
  [-12, 0, -12], [0, 0, -7.5], [12, 0, -12], [12, 0, 0], [12, 0, 12], [0, 0, 7.5], [-12, 0, 12], [-12, 0, 0],   // 0-7 ground ring
  [0, 0, 0],                                                                                                 // 8 bridge
  [16, 0, 4.5], [16, 4, 15.5], [0, 4, 17], [-16, 4, 17],                                                     // 9-12 north stairs + walkway
  [-16, 0, -4.5], [-16, 4, -15.5], [0, 4, -17], [16, 4, -17],                                                // 13-16 south stairs + walkway
  [13, 0, 0], [18, 2, 0],                                                                                    // 17-18 east steps + platform
];
export const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [7, 8], [8, 3], [4, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [7, 13], [13, 14], [14, 15], [15, 16], [3, 17], [17, 18]];

// ---------------------------------------------------------------- collision + rays
export function overlaps(x0, y0, z0, x1, y1, z1) {
  for (const b of BOXES) if (x1 > b[0] && x0 < b[3] && y1 > b[1] && y0 < b[4] && z1 > b[2] && z0 < b[5]) return b;
  return null;
}
// distance along the ray to the first box, or Infinity
export function rayBoxes(o, d, max = 200) {
  let best = max;
  for (const b of BOXES) { const t = rayBox(o, d, b[0], b[1], b[2], b[3], b[4], b[5]); if (t < best) best = t; }
  return best;
}
export function rayBox(o, d, x0, y0, z0, x1, y1, z1) {
  let tmin = 0, tmax = Infinity;
  const lo = [x0, y0, z0], hi = [x1, y1, z1], oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(dd[a]) < 1e-9) { if (oo[a] < lo[a] || oo[a] > hi[a]) return Infinity; continue; }
    let t1 = (lo[a] - oo[a]) / dd[a], t2 = (hi[a] - oo[a]) / dd[a];
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }
  return tmin;
}

// ---------------------------------------------------------------- textures, drawn in code
function tex(draw, size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function noise(g, s, cols, n = 600) { for (let i = 0; i < n; i++) { g.fillStyle = cols[(Math.random() * cols.length) | 0]; g.fillRect((Math.random() * s) | 0, (Math.random() * s) | 0, 1 + (Math.random() * 2 | 0), 1); } }
const TEX = {
  floor: () => tex((g, s) => { g.fillStyle = '#4a4440'; g.fillRect(0, 0, s, s); noise(g, s, ['#3e3936', '#56504a', '#5b4a3c', '#3a332e']);
    g.fillStyle = '#2a2624'; g.fillRect(0, 0, s, 2); g.fillRect(0, 0, 2, s); g.fillStyle = '#6a625a'; for (const [x, y] of [[6, 6], [s - 8, 6], [6, s - 8], [s - 8, s - 8]]) g.fillRect(x, y, 2, 2); }),
  metal: () => tex((g, s) => { g.fillStyle = '#5a554f'; g.fillRect(0, 0, s, s); noise(g, s, ['#4c4742', '#67615a', '#6e4a30', '#7a5232'], 500);
    g.fillStyle = '#34302c'; g.fillRect(0, s / 2 - 1, s, 2); g.fillRect(s / 2 - 1, 0, 2, s); g.fillStyle = '#8a5a34'; for (let i = 0; i < 30; i++) g.fillRect((Math.random() * s) | 0, (Math.random() * s) | 0, 2, 3); }),
  wall: () => tex((g, s) => { g.fillStyle = '#3c3a3e'; g.fillRect(0, 0, s, s); noise(g, s, ['#343236', '#46444a', '#4a3a32']);
    for (let y = 0; y < s; y += 16) { g.fillStyle = '#242226'; g.fillRect(0, y, s, 2); g.fillStyle = '#56545a'; g.fillRect(0, y + 2, s, 1); }
    g.fillStyle = '#6e3a1e'; for (let i = 0; i < 12; i++) { const x = (Math.random() * s) | 0; g.fillRect(x, (Math.random() * s) | 0, 1, 4 + (Math.random() * 10 | 0)); } }),
  grate: () => tex((g, s) => { g.fillStyle = '#1a1a1c'; g.fillRect(0, 0, s, s); g.fillStyle = '#6a6660';
    for (let i = 0; i < s; i += 8) { g.fillRect(i, 0, 2, s); g.fillRect(0, i, s, 2); } noise(g, s, ['#8a5a34', '#4a4640'], 120); }),
  rail: () => tex((g, s) => { g.fillStyle = '#c9a227'; g.fillRect(0, 0, s, s); g.fillStyle = '#1c1a18'; for (let i = -s; i < s; i += 16) { g.save(); g.translate(i, 0); g.transform(1, 0, 1, 1, 0, 0); g.fillRect(0, 0, 8, s); g.restore(); } }),
  step: () => tex((g, s) => { g.fillStyle = '#585048'; g.fillRect(0, 0, s, s); noise(g, s, ['#4a443e', '#6a6058']); g.fillStyle = '#c9a227'; g.fillRect(0, 0, s, 4); }),
  pillar: () => tex((g, s) => { g.fillStyle = '#4e4a46'; g.fillRect(0, 0, s, s); noise(g, s, ['#44403c', '#5a5650', '#6e4a30']);
    g.fillStyle = '#2c2a28'; for (let x = 6; x < s; x += 16) g.fillRect(x, 0, 3, s); g.fillStyle = '#ff6a1a'; g.fillRect(0, 28, s, 2); }),
  crate: () => tex((g, s) => { g.fillStyle = '#6a4a2c'; g.fillRect(0, 0, s, s); noise(g, s, ['#5a3e24', '#7a5634']);
    g.strokeStyle = '#3a2814'; g.lineWidth = 4; g.strokeRect(2, 2, s - 4, s - 4); g.beginPath(); g.moveTo(4, 4); g.lineTo(s - 4, s - 4); g.stroke(); }),
  lava: () => tex((g, s) => { g.fillStyle = '#c23a08'; g.fillRect(0, 0, s, s); noise(g, s, ['#ff7a1a', '#ffb02a', '#8a1a04', '#ff5a10'], 900); }),
};

export const MATS = {};
export function buildMap(scene) {
  for (const k in TEX) {
    const t = TEX[k]();
    MATS[k] = k === 'lava' ? new THREE.MeshBasicMaterial({ map: t }) : new THREE.MeshLambertMaterial({ map: t });
  }
  for (const b of BOXES) {
    const [x0, y0, z0, x1, y1, z1, m] = b, w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const geo = new THREE.BoxGeometry(w, h, d);
    // texture repeats about every 2 m on each face
    const uv = geo.attributes.uv, pos = geo.attributes.position, nrm = geo.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i));
      const px = pos.getX(i) + x0 + w / 2, py = pos.getY(i) + y0 + h / 2, pz = pos.getZ(i) + z0 + d / 2;
      const [u, v] = nx > 0.5 ? [pz, py] : ny > 0.5 ? [px, pz] : [px, py];
      uv.setXY(i, u / 2, v / 2);
    }
    const mesh = new THREE.Mesh(geo, MATS[m]);
    mesh.position.set(x0 + w / 2, y0 + h / 2, z0 + d / 2);
    scene.add(mesh);
  }
  // jump pads: glowing discs
  for (const p of PADS) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.1, 0.12, 20), new THREE.MeshBasicMaterial({ color: 0x29e0ff }));
    ring.position.set(p.x, 0.06, p.z); scene.add(ring);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.14, 20), new THREE.MeshBasicMaterial({ color: 0xe8ffff }));
    core.position.set(p.x, 0.07, p.z); scene.add(core); p.mesh = core;
  }
  // lights: warm lava glow, cold work lights
  scene.add(new THREE.HemisphereLight(0xa8b4c8, 0x4a3020, 2.2));
  const lava = new THREE.PointLight(0xff5a10, 140, 30, 1.4); lava.position.set(0, -1, 0); scene.add(lava);
  for (const [x, y, z, c, i] of [[-14, 10, -14, 0xbfd4ff, 220], [14, 10, 14, 0xbfd4ff, 220], [14, 10, -14, 0xffd9a0, 200], [-14, 10, 14, 0xffd9a0, 200], [-18, 10, 0, 0x9ad0ff, 140], [18, 6, 0, 0x7aff9a, 90]]) {
    const l = new THREE.PointLight(c, i, 32, 1.4); l.position.set(x, y, z); scene.add(l);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, 0.8), new THREE.MeshBasicMaterial({ color: c })); lamp.position.set(x, 11.9, z); scene.add(lamp);
  }
  scene.fog = new THREE.Fog(0x1a1412, 18, 60);
  scene.background = new THREE.Color(0x1a1412);
  return { lavaTex: MATS.lava.map };
}
