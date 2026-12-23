// The map: four connected areas built from axis-aligned boxes (simple collision and hit tests).
//   Foundry (hub)      x -20..20,  z -20..20   lava pit, bridge, walkways, sniper perch
//   Reactor hall       x -16..16,  z  28..56   glowing core, catwalk ring, Overdrive platform
//   Cooling tunnels    x -24..20,  z -40..-28  pillars, water channel, pipes
//   Loading yard       x  21..52,  z -40..24   open sky, containers, balcony, watchtower
// Units are roughly metres; y is up, +z is north.
import * as THREE from '../lib/three.module.min.js?v=202612231613';

export const BOXES = [];   // [x0, y0, z0, x1, y1, z1, material]
const DECOR = [];          // boxes you can see but not touch (pipes, beams, light fittings)
const box = (x0, y0, z0, x1, y1, z1, m = 'metal') => BOXES.push([x0, y0, z0, x1, y1, z1, m]);
const deco = (x0, y0, z0, x1, y1, z1, m) => DECOR.push([x0, y0, z0, x1, y1, z1, m]);

// a wall 1 m thick along x ('x': at x = at, running in z) or z, with door gaps [g0, g1, y0, y1]
function wall(side, at, a0, a1, y0, y1, gaps, m) {
  const seg = (s0, s1, h0, h1) => {
    if (s1 - s0 < 0.01 || h1 - h0 < 0.01) return;
    if (side === 'x') box(at, h0, s0, at + 1, h1, s1, m); else box(s0, h0, at, s1, h1, at + 1, m);
  };
  let cur = a0;
  for (const [g0, g1, gy0, gy1] of [...gaps].sort((p, q) => p[0] - q[0])) { seg(cur, g0, y0, y1); seg(g0, g1, y0, gy0); seg(g0, g1, gy1, y1); cur = g1; }
  seg(cur, a1, y0, y1);
}
// a room: walls just outside x0..x1, z0..z1, with a ceiling and (optionally) a floor
function room(x0, z0, x1, z1, { ceil = 12, wallM = 'wall', floorM = 'floor', doors = {}, noFloor = false }) {
  if (!noFloor) box(x0, -1, z0, x1, 0, z1, floorM);
  box(x0 - 1, ceil, z0 - 1, x1 + 1, ceil + 1, z1 + 1, 'ceil');
  wall('z', z0 - 1, x0 - 1, x1 + 1, -1, ceil, doors.s || [], wallM);
  wall('z', z1, x0 - 1, x1 + 1, -1, ceil, doors.n || [], wallM);
  wall('x', x0 - 1, z0, z1, -1, ceil, doors.w || [], wallM);
  wall('x', x1, z0, z1, -1, ceil, doors.e || [], wallM);
}

// ================================================================= Foundry (hub)
const S = 20;
box(-S, -4, -S, S, 0, -4, 'floor'); box(-S, -4, 4, S, 0, S, 'floor');
box(-S, -4, -4, -4, 0, 4, 'floor'); box(4, -4, -4, S, 0, 4, 'floor');
box(-4, -4, -4, 4, -3, 4, 'lava');
box(-4, -1, -1, 4, 0, 1, 'grate');
room(-S, -S, S, S, { ceil: 12, noFloor: true, doors: {
  n: [[-3, 3, 0, 3.3], [12, 16, 4, 7.5]],
  s: [[-3, 3, 0, 3.3]],
  e: [[-10, -6, 0, 3.3], [-2, 2, 2, 5]],
} });
// walkways with railings (gaps for the stairs and the drop in the middle)
box(-S, 3.4, 14, S, 4, S, 'grate'); box(-S, 4, 13.8, -6, 4.9, 14, 'rail'); box(6, 4, 13.8, 13.8, 4.9, 14, 'rail'); box(18.2, 4, 13.8, S, 4.9, 14, 'rail');
box(-S, 3.4, -S, S, 4, -14, 'grate'); box(6, 4, -14, S, 4.9, -13.8, 'rail'); box(-13.8, 4, -14, -6, 4.9, -13.8, 'rail'); box(-S, 4, -14, -18.2, 4.9, -13.8, 'rail');
for (let i = 0; i < 7; i++) { box(14, 0, 13 - i, 18, 3.5 - i * 0.5, 14 - i, 'step'); box(-18, 0, -14 + i, -14, 3.5 - i * 0.5, -13 + i, 'step'); }
// sniper perch
box(-S, 6.4, -3, -16, 7, 3, 'grate'); box(-16, 7, -3, -15.8, 7.8, -1.2, 'rail'); box(-16, 7, 1.2, -15.8, 7.8, 3, 'rail');
// east platform and its steps
box(16, 0, -3, S, 2, 3, 'metal');
for (let i = 0; i < 3; i++) box(15 - i, 0, -1.5, 16 - i, 2 - (i + 1) * 0.5, 1.5, 'step');
for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) box(x - 1, 0, z - 1, x + 1, 5, z + 1, 'pillar');
for (const [x, z, s, h] of [[-12, -6, 1.6, 1.6], [12, 7, 1.6, 1.6], [-4, 11, 1.4, 1.4], [5, -11, 1.4, 1.4], [-14, 9, 1.2, 2.4], [14, -9, 1.2, 2.4], [3, 6, 1, 1]])
  box(x - s / 2, 0, z - s / 2, x + s / 2, h, z + s / 2, 'crate');
for (const z of [-10, 0, 10]) deco(-S, 10.6, z - 0.3, S, 11.2, z + 0.3, 'beam');
deco(-S, 8.6, 18.6, S, 9.2, 19.2, 'pipe'); deco(-S, 9.4, 18.6, S, 10, 19.2, 'pipe');
deco(-19.4, 0, -14, -18.8, 12, -13.4, 'pipe'); deco(18.8, 4, 13.4, 19.4, 12, 14, 'pipe');

// ================================================================= corridors north (lower and upper)
box(-3, -1, 20, 3, 0, 28, 'floor'); box(-4, 3.3, 20, 4, 4.3, 28, 'ceil');
box(-4, 0, 21, -3, 3.3, 28, 'panel'); box(3, 0, 21, 4, 3.3, 28, 'panel');
box(12, 3.4, 20, 16, 4, 28, 'grate'); box(11, 7.5, 20, 17, 8.5, 28, 'ceil');
box(11, -1, 21, 12, 7.5, 28, 'panel'); box(16, -1, 21, 17, 7.5, 28, 'panel'); box(12, -1, 21, 16, 3.4, 28, 'panel');
deco(-0.6, 3.1, 21, 0.6, 3.3, 27, 'lamp'); deco(13.4, 7.3, 21, 14.6, 7.5, 27, 'lamp');

// ================================================================= Reactor hall
room(-16, 28, 16, 56, { ceil: 16, wallM: 'panel', doors: { s: [[-3, 3, 0, 3.3], [12, 16, 4, 7.5]] } });
box(-16, 3.4, 28, 16, 4, 31, 'grate'); box(-16, 3.4, 53, 16, 4, 56, 'grate');
box(-16, 3.4, 31, -13, 4, 53, 'grate'); box(13, 3.4, 31, 16, 4, 53, 'grate');
box(-13, 4, 31, -12.8, 4.9, 40, 'rail'); box(-13, 4, 44, -12.8, 4.9, 53, 'rail'); box(12.8, 4, 31, 13, 4.9, 53, 'rail');
box(-12.8, 4, 52.8, 12.8, 4.9, 53, 'rail'); box(-12.8, 4, 31, -3, 4.9, 31.2, 'rail'); box(3, 4, 31, 12.8, 4.9, 31.2, 'rail');
for (let i = 0; i < 7; i++) box(-13 + i, 0, 40, -12 + i, 3.5 - i * 0.5, 44, 'step');
box(-3, 0, 39, 3, 16, 45, 'core');
box(-5, 7.4, 37, 5, 8, 47, 'grate');
for (const [x0, z0, x1, z1] of [[-5, 46.8, 5, 47], [-5, 37.2, -4.8, 46.8], [4.8, 37.2, 5, 46.8]]) box(x0, 8, z0, x1, 8.6, z1, 'rail');
for (const [x, z] of [[-11, 36], [11, 36], [-11, 49], [11, 49]]) box(x - 1, 0, z - 1, x + 1, 2.2, z + 1, 'crate');
deco(-16, 12, 41, -3, 12.6, 41.6, 'pipe'); deco(3, 12, 41, 16, 12.6, 41.6, 'pipe'); deco(-16, 13, 42.4, -3, 13.6, 43, 'pipe'); deco(3, 13, 42.4, 16, 13.6, 43, 'pipe');
for (const x of [-15.6, 15.2]) deco(x, 4, 33, x + 0.4, 16, 33.4, 'pipe');

// ================================================================= corridor south + Cooling tunnels
box(-3, -1, -28, 3, 0, -20, 'floor'); box(-4, 3.3, -28, 4, 4.3, -20, 'ceil');
box(-4, 0, -27, -3, 3.3, -21, 'panel'); box(3, 0, -27, 4, 3.3, -21, 'panel');
deco(-0.6, 3.1, -27, 0.6, 3.3, -21, 'lamp');
room(-24, -40, 20, -28, { ceil: 6, wallM: 'concrete', noFloor: true, doors: { n: [[-3, 3, 0, 3.3]], e: [[-38, -30, 0, 6]] } });
box(-24, -1, -40, 20, 0, -35, 'concrete'); box(-24, -1, -33, 20, 0, -28, 'concrete');
box(-24, -1.5, -35, 20, -0.5, -33, 'concrete');                         // water channel, half a metre deep
for (const x of [-16, -8, 8]) { box(x - 0.5, 0, -30.5, x + 0.5, 6, -29.5, 'pillar'); box(x - 0.5, 0, -39, x + 0.5, 6, -38, 'pillar'); }
box(-24, 0, -40, -20, 1.2, -38, 'crate'); box(12, 0, -31, 14, 1.2, -29, 'crate');
deco(-24, 4.6, -29.2, 20, 5.2, -28.6, 'pipe'); deco(-24, 4.6, -39.4, 20, 5.2, -38.8, 'pipe'); deco(-24, 5.3, -39.4, 20, 5.8, -38.9, 'pipe');

// ================================================================= Loading yard (open sky)
box(21, -1, -40, 52, 0, 24, 'yard');
box(52, -1, -41, 53, 14, 25, 'yardwall'); box(20, -1, -41, 53, 14, -40, 'yardwall'); box(20, -1, 24, 53, 14, 25, 'yardwall');
box(20, -1, -28, 21, 14, -21, 'yardwall'); box(20, -1, 21, 21, 14, 24, 'yardwall');
box(20, 6, -41, 21, 14, -28, 'yardwall'); box(20, 13, -21, 21, 14, 21, 'yardwall');
// balcony outside the hub's east platform, with steps down into the yard
box(21, 1.4, -3, 26, 2, 3, 'grate'); box(21, 2, -3, 26, 2.9, -2.8, 'rail'); box(21, 2, 2.8, 26, 2.9, 3, 'rail');
for (let i = 0; i < 3; i++) box(26 + i, 0, -2, 27 + i, 1.5 - i * 0.5, 2, 'step');
// containers (some stacked) with crates to climb them
const container = (x, z, lx, lz, y = 0, m = 'cont1') => box(x - lx / 2, y, z - lz / 2, x + lx / 2, y + 2.6, z + lz / 2, m);
container(34, -14, 6, 2.6); container(35, -14, 4, 2.6, 2.6, 'cont2'); box(30.3, 0, -12.6, 31, 1.3, -11.2, 'crate');
container(40, -8, 2.6, 6, 0, 'cont2'); container(28, 18, 6, 2.6, 0, 'cont3'); container(48, -34, 2.6, 6, 0, 'cont3'); container(48, -34, 2.6, 4, 2.6, 'cont1');
container(40, 6, 6, 2.6, 0, 'cont1'); box(43.8, 0, 5.6, 44.6, 1.3, 6.4, 'crate');
container(30, -26, 6, 2.6, 0, 'cont3');
// watchtower in the north-east corner, 6 m up
box(44, 5.4, 16, 52, 6, 24, 'grate');
for (const [x, z] of [[44, 16], [44, 23.4], [51.4, 16]]) box(x, 0, z, x + 0.6, 5.4, z + 0.6, 'pillar');
box(44, 6, 16, 52, 6.9, 16.2, 'rail'); box(44, 6, 16.2, 44.2, 6.9, 21, 'rail');
for (const [x, z] of [[24, -38], [50, -2]]) box(x - 0.2, 0, z - 0.2, x + 0.2, 9, z + 0.2, 'pillar');

// ================================================================= gameplay data
export const PADS = [
  { x: -11, z: 0, v: [-7.2, 21, 0] },          // hub: to the sniper perch
  { x: 0, z: 10, v: [0, 16, 5] },               // hub: to the north walkway
  { x: 0, z: -10, v: [0, 16, -5] },             // hub: to the south walkway
  { x: 0, z: 33.5, v: [0, 22, 3.2] },           // reactor: up to the core platform
  { x: 40, z: 20, v: [6.5, 19, 0] },            // yard: to the watchtower
];
export const LAVA_Y = -2.6;
export const WATER = { x0: -24, x1: 20, z0: -35, z1: -33, y: -0.15 };

const centre = (x, z) => (x > 20.5 ? [36, -8] : z > 27 ? [0, 42] : z < -27 ? [-2, -34] : [0, 0]);
export const SPAWNS = [
  [-16, 0, -10], [16, 0, 10], [-16, 0, 10], [16, 0, -12], [-6, 4, 17], [6, 4, -17], [10, 0, 0], [-10, 0, -12],
  [-9, 0, 33], [9, 0, 50], [-14.5, 4, 50], [14.5, 4, 35],
  [-20, 0, -31], [6, 0, -37], [16, 0, -31],
  [30, 0, -36], [46, 0, -12], [34, 0, 2], [34, 0, 21], [50.5, 6, 18],
].map(([x, y, z]) => { const [cx, cz] = centre(x, z); return { x, y, z, yaw: Math.atan2(x - cx, z - cz) }; });

// weapons: scatter twin chain rotary grenade rocket storm rail nova
// items:   health mega armor shard ammo overdrive
export const PICKUPS = [
  // hub
  { k: 'rocket', x: 0, y: 0, z: 0, t: 20 }, { k: 'rail', x: -18, y: 7, z: 0, t: 25 }, { k: 'mega', x: 18, y: 2, z: 0, t: 35 },
  { k: 'scatter', x: -16, y: 0, z: 16, t: 15 }, { k: 'twin', x: 16, y: 0, z: -16, t: 15 },
  { k: 'armor', x: 0, y: 4, z: 17, t: 25 }, { k: 'shard', x: 0, y: 4, z: -17, t: 15 },
  { k: 'health', x: -8, y: 0, z: -5, t: 12 }, { k: 'health', x: 8, y: 0, z: 5, t: 12 }, { k: 'health', x: -16, y: 0, z: -16, t: 12 },
  { k: 'ammo', x: -12, y: 4, z: 17, t: 15 }, { k: 'ammo', x: 12, y: 0, z: 12, t: 15 },
  // reactor
  { k: 'overdrive', x: 0, y: 8, z: 38.2, t: 90 }, { k: 'grenade', x: 0, y: 0, z: 50, t: 15 }, { k: 'storm', x: -14.5, y: 4, z: 54.5, t: 20 },
  { k: 'armor', x: 14.5, y: 4, z: 54.5, t: 25 }, { k: 'health', x: 14.5, y: 4, z: 42, t: 12 }, { k: 'ammo', x: -9, y: 0, z: 30.5, t: 15 }, { k: 'health', x: 9, y: 0, z: 30.5, t: 12 },
  // tunnels
  { k: 'chain', x: -22, y: 1.2, z: -39, t: 15 }, { k: 'scatter', x: 16, y: 0, z: -31, t: 15 }, { k: 'health', x: -4, y: 0, z: -30.5, t: 12 },
  { k: 'shard', x: 4, y: 0, z: -37.5, t: 15 }, { k: 'ammo', x: -12, y: 0, z: -37, t: 15 },
  // yard
  { k: 'rotary', x: 36, y: 0, z: -2, t: 20 }, { k: 'nova', x: 48, y: 6, z: 21, t: 60 }, { k: 'armor', x: 35, y: 5.2, z: -14, t: 25 },
  { k: 'health', x: 28, y: 0, z: -34, t: 12 }, { k: 'health', x: 46, y: 0, z: -20, t: 12 }, { k: 'ammo', x: 30, y: 0, z: 8, t: 15 }, { k: 'ammo', x: 46, y: 0, z: 2, t: 15 },
  { k: 'shard', x: 23.5, y: 2, z: 0, t: 15 }, { k: 'grenade', x: 26, y: 0, z: -18, t: 15 },
];

// bot waypoints [x, y, z] and the straight, walkable links between them
export const NODES = [
  [-12, 0, -12], [0, 0, -7.5], [12, 0, -12], [12, 0, 0], [12, 0, 12], [0, 0, 7.5], [-12, 0, 12], [-12, 0, 0], [0, 0, 0],   // 0-8 hub floor
  [16, 0, 4.5], [16, 4, 15.5], [0, 4, 17], [-16, 4, 17], [-16, 0, -4.5], [-16, 4, -15.5], [0, 4, -17], [16, 4, -17],         // 9-16 walkways
  [13, 0, 0], [18, 2, 0],                                                                                                     // 17-18 east platform
  [-2, 0, 18], [0, 0, 24], [0, 0, 31], [-6, 0, 34], [9, 0, 34], [-9, 0, 50], [9, 0, 50], [-4.5, 0, 42], [-14.5, 4, 42],     // 19-27 north corridor + reactor floor
  [-14.5, 4, 29.5], [14.5, 4, 29.5], [14, 4, 24], [14, 4, 18], [14.5, 4, 54.5], [-14.5, 4, 54.5],                           // 28-33 reactor catwalk, upper corridor
  [2, 0, -18], [0, 0, -24], [0, 0, -31.5], [-20, 0, -31.5], [-20, 0, -37], [0, 0, -37], [16, 0, -34],                       // 34-40 south corridor + tunnels
  [24, 0, -34], [36, 0, -34], [46, 0, -24], [46, 0, -4], [46, 0, 14], [36, 0, 14], [34, 0, 2], [24, 0, -10], [17, 0, -8],    // 41-49 yard + hub east door
  [23, 2, 0], [30.5, 0, 0],                                                                                                   // 50-51 balcony
];
export const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [7, 8], [8, 3], [4, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [7, 13], [13, 14], [14, 15], [15, 16], [3, 17], [17, 18],
  [6, 19], [4, 19], [19, 20], [20, 21], [21, 22], [22, 26], [26, 24], [26, 27], [21, 23], [23, 25], [24, 25],
  [27, 28], [28, 29], [29, 30], [30, 31], [31, 10], [31, 11], [29, 32], [32, 33], [33, 27],
  [0, 34], [2, 34], [34, 35], [35, 36], [36, 37], [37, 38], [38, 39], [39, 40], [36, 40], [40, 41],
  [41, 42], [42, 43], [43, 44], [44, 45], [45, 46], [46, 47], [51, 48], [48, 41], [48, 49], [49, 2], [18, 50], [50, 51], [51, 47], [51, 44]];

// ================================================================= collision + rays
export function overlaps(x0, y0, z0, x1, y1, z1) {
  for (const b of BOXES) if (x1 > b[0] && x0 < b[3] && y1 > b[1] && y0 < b[4] && z1 > b[2] && z0 < b[5]) return b;
  return null;
}
const rayN = new THREE.Vector3(), lastN = new THREE.Vector3();
// distance along the ray to the first box (or max); the hit face's normal is then in rayNormal()
export function rayBoxes(o, d, max = 300) {
  let best = max; rayN.set(0, 1, 0);
  for (const b of BOXES) { const t = rayBox(o, d, b[0], b[1], b[2], b[3], b[4], b[5], true); if (t < best) { best = t; rayN.copy(lastN); } }
  return best;
}
export const rayNormal = () => rayN;
export function rayBox(o, d, x0, y0, z0, x1, y1, z1, wantN = false) {
  let tmin = 0, tmax = Infinity, axis = -1, sign = 0;
  const lo = [x0, y0, z0], hi = [x1, y1, z1], oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(dd[a]) < 1e-9) { if (oo[a] < lo[a] || oo[a] > hi[a]) return Infinity; continue; }
    let t1 = (lo[a] - oo[a]) / dd[a], t2 = (hi[a] - oo[a]) / dd[a], s = -1;
    if (t1 > t2) { [t1, t2] = [t2, t1]; s = 1; }
    if (t1 > tmin) { tmin = t1; axis = a; sign = s; }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }
  if (wantN) { lastN.set(0, 0, 0); if (axis >= 0) lastN.setComponent(axis, sign); }
  return tmin;
}

// ================================================================= textures, drawn in code
const TS = 128;
function tex(draw) {
  const c = document.createElement('canvas'); c.width = c.height = TS;
  draw(c.getContext('2d'), TS);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);
function grain(g, s, cols, n) { for (let i = 0; i < n; i++) { g.fillStyle = cols[(Math.random() * cols.length) | 0]; g.fillRect((Math.random() * s) | 0, (Math.random() * s) | 0, 1 + (Math.random() * 2 | 0), 1 + (Math.random() * 2 | 0)); } }
function grime(g, s, col, n) { for (let i = 0; i < n; i++) { const x = rnd(0, s), y = rnd(0, s), r = rnd(4, 18); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } }
function bevel(g, x, y, w, h, hi, lo, k = 2) { g.fillStyle = hi; g.fillRect(x, y, w, k); g.fillRect(x, y, k, h); g.fillStyle = lo; g.fillRect(x, y + h - k, w, k); g.fillRect(x + w - k, y, k, h); }
function rivets(g, pts, c1 = '#8a847c', c2 = '#2a2624') { for (const [x, y] of pts) { g.fillStyle = c2; g.fillRect(x, y + 1, 3, 3); g.fillStyle = c1; g.fillRect(x, y, 2, 2); } }
function rust(g, s, n) { for (let i = 0; i < n; i++) { g.fillStyle = ['#7a3f1c', '#8f4a1e', '#5e2f16'][i % 3]; g.fillRect(rnd(0, s), rnd(0, s), 1 + rnd(0, 2), rnd(3, 16)); } }
function hazard(g, x, y, w, h) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#d6a420'; g.fillRect(x, y, w, h); g.fillStyle = '#1a1816'; for (let i = -h; i < w + h; i += 16) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + 8, y + h); g.lineTo(x + i + 8 + h, y); g.lineTo(x + i + h, y); g.fill(); } g.restore(); }
function contTex(g, s, c) { g.fillStyle = c; g.fillRect(0, 0, s, s); for (let x = 0; x < s; x += 8) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x, 0, 3, s); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 4, 0, 1, s); } grain(g, s, ['rgba(0,0,0,.25)', 'rgba(120,60,30,.4)'], 900); rust(g, s, 40); bevel(g, 0, 0, s, s, 'rgba(255,255,255,.2)', 'rgba(0,0,0,.4)', 4); }
const TEX = {
  floor: (g, s) => { g.fillStyle = '#4c4641'; g.fillRect(0, 0, s, s); grain(g, s, ['#433e3a', '#57514b', '#5c4c3e', '#3a3430'], 1400);
    for (const [x, y] of [[0, 0], [64, 0], [0, 64], [64, 64]]) { bevel(g, x + 1, y + 1, 62, 62, '#6a625a', '#28231f'); rivets(g, [[x + 5, y + 5], [x + 56, y + 5], [x + 5, y + 56], [x + 56, y + 56]]); }
    g.fillStyle = 'rgba(0,0,0,.2)'; for (let i = 8; i < 60; i += 6) g.fillRect(70, i + 64, 50, 2); grime(g, s, 'rgba(20,14,10,.35)', 10); },
  metal: (g, s) => { g.fillStyle = '#5c5650'; g.fillRect(0, 0, s, s); grain(g, s, ['#4e4843', '#68615a', '#6e4a30'], 1000);
    bevel(g, 0, 0, s, s / 2, '#7a736b', '#2c2824'); bevel(g, 0, s / 2, s, s / 2, '#7a736b', '#2c2824'); rust(g, s, 40); grime(g, s, 'rgba(30,18,10,.3)', 8);
    rivets(g, [[6, 6], [s - 10, 6], [6, s / 2 + 6], [s - 10, s / 2 + 6]]); },
  wall: (g, s) => { g.fillStyle = '#3e3c40'; g.fillRect(0, 0, s, s); grain(g, s, ['#36343a', '#48464c', '#4c3c34'], 1400);
    for (let y = 0; y < s; y += 32) { bevel(g, 0, y, s, 32, '#5a585e', '#1e1c20', 2); for (let x = (y / 32 % 2) * 32; x < s; x += 64) { g.fillStyle = '#26242a'; g.fillRect(x, y, 2, 32); } }
    rust(g, s, 30); grime(g, s, 'rgba(10,8,8,.35)', 10); },
  panel: (g, s) => { g.fillStyle = '#4a5058'; g.fillRect(0, 0, s, s); grain(g, s, ['#424850', '#525a62', '#3c4048'], 1000);
    bevel(g, 2, 2, s / 2 - 4, s - 4, '#6a7480', '#22262c'); bevel(g, s / 2 + 2, 2, s / 2 - 4, s - 4, '#6a7480', '#22262c');
    g.fillStyle = '#1c2026'; g.fillRect(20, 40, 24, 48); g.fillStyle = '#3ad0ff'; for (let i = 0; i < 5; i++) g.fillRect(24, 44 + i * 9, 16, 3);
    g.fillStyle = '#2a2e34'; for (let i = 0; i < 8; i++) g.fillRect(s / 2 + 12, 16 + i * 12, 40, 4);
    rivets(g, [[6, 6], [54, 6], [6, 118], [54, 118], [70, 6], [118, 6], [70, 118], [118, 118]], '#9aa4ae'); grime(g, s, 'rgba(10,10,14,.3)', 6); },
  ceil: (g, s) => { g.fillStyle = '#2e2c2e'; g.fillRect(0, 0, s, s); grain(g, s, ['#262426', '#383638'], 900); for (let i = 0; i < s; i += 32) { g.fillStyle = '#1a181a'; g.fillRect(i, 0, 3, s); g.fillRect(0, i, s, 3); } },
  grate: (g, s) => { g.fillStyle = '#121214'; g.fillRect(0, 0, s, s); for (let i = 0; i < s; i += 10) { g.fillStyle = '#6a6660'; g.fillRect(i, 0, 3, s); g.fillRect(0, i, s, 3); g.fillStyle = '#8a857e'; g.fillRect(i, 0, 1, s); g.fillRect(0, i, s, 1); } rust(g, s, 25); bevel(g, 0, 0, s, s, '#9a948c', '#2a2624', 3); },
  rail: (g, s) => { hazard(g, 0, 0, s, s); grain(g, s, ['rgba(0,0,0,.25)', 'rgba(255,255,255,.1)'], 400); },
  step: (g, s) => { g.fillStyle = '#5a524a'; g.fillRect(0, 0, s, s); grain(g, s, ['#4c463f', '#6a6058'], 900); for (let i = 6; i < s; i += 10) { g.fillStyle = '#3a342e'; g.fillRect(0, i, s, 3); } hazard(g, 0, 0, s, 12); },
  pillar: (g, s) => { g.fillStyle = '#504c48'; g.fillRect(0, 0, s, s); grain(g, s, ['#46423e', '#5c5852', '#6e4a30'], 1000);
    for (let x = 8; x < s; x += 32) bevel(g, x, 0, 16, s, '#6e6a64', '#2a2826'); g.fillStyle = '#ff6a1a'; g.fillRect(0, 56, s, 4); g.fillStyle = '#ffb070'; g.fillRect(0, 57, s, 1); rust(g, s, 30); },
  crate: (g, s) => { g.fillStyle = '#6c4c2e'; g.fillRect(0, 0, s, s); grain(g, s, ['#5c3f25', '#7c5836', '#4e3420'], 1400); for (let y = 0; y < s; y += 16) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y, s, 1); }
    g.strokeStyle = '#3a2814'; g.lineWidth = 10; g.strokeRect(5, 5, s - 10, s - 10); g.lineWidth = 8; g.beginPath(); g.moveTo(10, 10); g.lineTo(s - 10, s - 10); g.stroke();
    g.fillStyle = '#8a8478'; for (const [x, y] of [[4, 4], [s - 12, 4], [4, s - 12], [s - 12, s - 12]]) g.fillRect(x, y, 8, 8); },
  lava: (g, s) => { g.fillStyle = '#c23a08'; g.fillRect(0, 0, s, s); grime(g, s, 'rgba(255,200,40,.8)', 30); grime(g, s, 'rgba(120,10,0,.6)', 20); grain(g, s, ['#ff7a1a', '#ffb02a', '#8a1a04'], 900); },
  core: (g, s) => { g.fillStyle = '#0a2a2a'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 16) { g.fillStyle = '#29e0c0'; g.fillRect(0, y + 4, s, 6); g.fillStyle = '#c8fff4'; g.fillRect(0, y + 6, s, 2); } for (let x = 0; x < s; x += 32) { g.fillStyle = '#123'; g.fillRect(x, 0, 6, s); } },
  concrete: (g, s) => { g.fillStyle = '#5e5c58'; g.fillRect(0, 0, s, s); grain(g, s, ['#545250', '#6a6864', '#4a4846', '#706c66'], 2200); grime(g, s, 'rgba(20,30,20,.3)', 12);
    g.fillStyle = '#3e3c3a'; g.fillRect(0, 0, s, 2); g.fillRect(0, 64, s, 2); g.fillRect(0, 0, 2, s); for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(30,40,30,.4)'; g.fillRect(rnd(0, s), 0, 2, rnd(20, 90)); } },
  yard: (g, s) => { g.fillStyle = '#56524c'; g.fillRect(0, 0, s, s); grain(g, s, ['#4a4640', '#625e58', '#3e3a36', '#6a5a48'], 2600); grime(g, s, 'rgba(20,16,12,.4)', 14);
    g.fillStyle = '#c9a227'; g.fillRect(0, 60, s, 6); g.fillStyle = 'rgba(0,0,0,.3)'; for (let i = 0; i < 4; i++) g.fillRect(rnd(0, s), rnd(0, s), rnd(10, 40), 1); },
  yardwall: (g, s) => { g.fillStyle = '#4a4440'; g.fillRect(0, 0, s, s); grain(g, s, ['#403a36', '#56504a', '#5a4434'], 1600);
    for (let y = 0; y < s; y += 16) for (let x = ((y / 16) % 2) * 16; x < s; x += 32) bevel(g, x, y, 32, 16, '#5e5852', '#2a2522', 1);
    rust(g, s, 30); grime(g, s, 'rgba(0,0,0,.3)', 10); },
  cont1: (g, s) => contTex(g, s, '#8a2c22'), cont2: (g, s) => contTex(g, s, '#2a5a8a'), cont3: (g, s) => contTex(g, s, '#3a6a32'),
  beam: (g, s) => { g.fillStyle = '#3a3634'; g.fillRect(0, 0, s, s); bevel(g, 0, 0, s, s, '#5a5450', '#1a1816', 6); for (let x = 12; x < s; x += 32) { g.fillStyle = '#1a1816'; g.beginPath(); g.arc(x, s / 2, 6, 0, 7); g.fill(); } },
  pipe: (g, s) => { const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, '#3a3e42'); gr.addColorStop(0.35, '#8a9096'); gr.addColorStop(1, '#22262a'); g.fillStyle = gr; g.fillRect(0, 0, s, s); for (let x = 0; x < s; x += 40) { g.fillStyle = '#16181a'; g.fillRect(x, 0, 6, s); } },
  lamp: (g, s) => { g.fillStyle = '#fff4d8'; g.fillRect(0, 0, s, s); },
};

export const MATS = {};
const GLOW = { lava: true, core: true, lamp: true };
// one merged mesh per material keeps draw calls (and shadow passes) cheap
function merged(list, mat, k) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const [x0, y0, z0, x1, y1, z1] of list) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, g = new THREE.BoxGeometry(w, h, d), base = pos.length / 3;
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      const px = P.getX(i) + x0 + w / 2, py = P.getY(i) + y0 + h / 2, pz = P.getZ(i) + z0 + d / 2, nx = N.getX(i), ny = N.getY(i);
      pos.push(px, py, pz); nor.push(nx, ny, N.getZ(i));
      const [u, v] = Math.abs(nx) > 0.5 ? [pz, py] : Math.abs(ny) > 0.5 ? [px, pz] : [px, py];
      uv.push(u / 2, v / 2);   // textures repeat every 2 m
    }
    for (const i of g.index.array) idx.push(i + base);
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, mat); m.castShadow = !GLOW[k]; m.receiveShadow = !GLOW[k];
  return m;
}

export function buildMap(scene, quality) {
  for (const k in TEX) {
    const t = tex(TEX[k]);
    MATS[k] = GLOW[k] ? new THREE.MeshBasicMaterial({ map: t }) : new THREE.MeshLambertMaterial({ map: t, bumpMap: t, bumpScale: 1.5 });
  }
  const by = {};
  for (const b of [...BOXES, ...DECOR]) (by[b[6]] ||= []).push(b);
  for (const k in by) scene.add(merged(by[k], MATS[k], k));
  const water = new THREE.Mesh(new THREE.PlaneGeometry(WATER.x1 - WATER.x0, WATER.z1 - WATER.z0), new THREE.MeshLambertMaterial({ color: 0x2a7a8a, transparent: true, opacity: 0.55, emissive: 0x0a3038 }));
  water.rotation.x = -Math.PI / 2; water.position.set((WATER.x0 + WATER.x1) / 2, WATER.y, (WATER.z0 + WATER.z1) / 2); scene.add(water);
  for (const p of PADS) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.15, 0.14, 24), new THREE.MeshLambertMaterial({ color: 0x3a3e44 })); ring.position.set(p.x, 0.07, p.z); ring.receiveShadow = true; scene.add(ring);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.16, 24), new THREE.MeshBasicMaterial({ color: 0x9ff6ff })); core.position.set(p.x, 0.08, p.z); scene.add(core); p.mesh = core;
  }

  // ---- lighting: a dusk sun over the yard (with shadows), coloured lamps inside
  scene.add(new THREE.HemisphereLight(0xa6b0c4, 0x4a3a30, 1.2));
  const sun = new THREE.DirectionalLight(0xffc89a, 4.6);
  sun.position.set(58, 105, -34); sun.target.position.set(16, 0, 8); scene.add(sun, sun.target);
  {
    sun.castShadow = quality !== 'low'; sun.shadow.mapSize.set(4096, 4096);
    Object.assign(sun.shadow.camera, { left: -64, right: 64, top: 64, bottom: -64, near: 10, far: 240 });
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
  }
  const L = (x, y, z, c, i, r, fit = true) => {
    const l = new THREE.PointLight(c, i, r, 1.3); l.position.set(x, y, z); scene.add(l);
    if (fit) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.9), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y + 0.3, z); scene.add(m); }
  };
  L(0, -1, 0, 0xff5a10, 160, 30, false);                                                   // the lava's glow
  L(-14, 11.5, -14, 0xbfd4ff, 220, 32); L(14, 11.5, 14, 0xbfd4ff, 220, 32); L(14, 11.5, -14, 0xffd9a0, 200, 32); L(-14, 11.5, 14, 0xffd9a0, 200, 32);
  L(-17, 9.8, 0, 0x9ad0ff, 110, 18);
  L(0, 12, 42, 0x29e0c0, 300, 42, false);                                                  // the reactor core
  L(-14.5, 15.5, 30, 0xff4040, 120, 26); L(14.5, 15.5, 54, 0xff4040, 120, 26); L(-10, 15.5, 54, 0xffd9a0, 140, 26);
  for (const x of [-18, -4, 10]) L(x, 5.6, -34, 0x9ae8ff, 100, 18);                        // tunnels
  L(0, 3, 24, 0xffe6b0, 40, 10, false); L(0, 3, -24, 0xffe6b0, 40, 10, false);
  L(24, 9.2, -37.6, 0xfff0d0, 160, 36); L(50, 9.2, -2, 0xfff0d0, 160, 36);                  // yard floodlights

  // ---- sky: dusk gradient, stars, clouds and a ringed planet, all painted here
  const sky = document.createElement('canvas'); sky.width = 1024; sky.height = 512;
  const g = sky.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#120a1c'); gr.addColorStop(0.36, '#4a2238'); gr.addColorStop(0.47, '#c2583a'); gr.addColorStop(0.5, '#ffb070'); gr.addColorStop(0.56, '#3a1e1a'); gr.addColorStop(1, '#120c0a');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.8})`; g.fillRect(Math.random() * 1024, Math.random() * 170, 1, 1); }
  for (let i = 0; i < 70; i++) { const x = Math.random() * 1024, y = 150 + Math.random() * 100, w = 60 + Math.random() * 180; const cg = g.createRadialGradient(x, y, 0, x, y, w / 2); cg.addColorStop(0, `rgba(${200 + Math.random() * 55 | 0},${110 + Math.random() * 60 | 0},90,.35)`); cg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = cg; g.fillRect(x - w / 2, y - w / 4, w, w / 2); }
  g.save(); g.translate(170, 120); g.fillStyle = '#d88a5a'; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill();
  g.fillStyle = 'rgba(80,30,30,.5)'; for (let i = -36; i < 36; i += 11) g.fillRect(-40, i, 80, 4);
  g.strokeStyle = 'rgba(255,220,180,.75)'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, 80, 14, -0.3, 0, 7); g.stroke(); g.restore();
  const st = new THREE.CanvasTexture(sky); st.colorSpace = THREE.SRGBColorSpace;
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.MeshBasicMaterial({ map: st, side: THREE.BackSide, fog: false, depthWrite: false })));
  scene.fog = new THREE.Fog(0x2a1c1e, 45, 150);
  return { lavaTex: MATS.lava.map, coreTex: MATS.core.map, sun };
}
