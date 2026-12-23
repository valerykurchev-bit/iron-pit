// The maps. Each build(M) fills M with boxes (collision + visuals), pads, spawns, pickups,
// bot waypoints, hazards and returns its look (sky, fog, lights).
// Boxes: [x0, y0, z0, x1, y1, z1, material]. Units are metres, y is up, +z is north.

// a wall 1 m thick along x ('x': at x = at, running in z) or z, with door gaps [g0, g1, y0, y1]
function wallOf(M, side, at, a0, a1, y0, y1, gaps, m) {
  const seg = (s0, s1, h0, h1) => {
    if (s1 - s0 < 0.01 || h1 - h0 < 0.01) return;
    if (side === 'x') M.box(at, h0, s0, at + 1, h1, s1, m); else M.box(s0, h0, at, s1, h1, at + 1, m);
  };
  let cur = a0;
  for (const [g0, g1, gy0, gy1] of [...gaps].sort((p, q) => p[0] - q[0])) { seg(cur, g0, y0, y1); seg(g0, g1, y0, gy0); seg(g0, g1, gy1, y1); cur = g1; }
  seg(cur, a1, y0, y1);
}
// brk: { side: hp } makes that wall breakable (only where there is floor on the other side!)
function roomOf(M, x0, z0, x1, z1, { ceil = 12, wallM = 'wall', floorM = 'floor', ceilM = 'ceil', doors = {}, noFloor = false, brk = {} }) {
  if (!noFloor) M.box(x0, -1, z0, x1, 0, z1, floorM);
  M.box(x0 - 1, ceil, z0 - 1, x1 + 1, ceil + 1, z1 + 1, ceilM);
  const side = (k, f) => (brk[k] ? M.breakable(brk[k], f) : f());
  side('s', () => wallOf(M, 'z', z0 - 1, x0 - 1, x1 + 1, -1, ceil, doors.s || [], wallM));
  side('n', () => wallOf(M, 'z', z1, x0 - 1, x1 + 1, -1, ceil, doors.n || [], wallM));
  side('w', () => wallOf(M, 'x', x0 - 1, z0, z1, -1, ceil, doors.w || [], wallM));
  side('e', () => wallOf(M, 'x', x1, z0, z1, -1, ceil, doors.e || [], wallM));
}
const rnd = (a, b) => a + Math.random() * (b - a);

// =========================================================================================== FOUNDRY
function foundry(M) {
  const { box, deco } = M, wall = (...a) => wallOf(M, ...a), room = (...a) => roomOf(M, ...a);
  const S = 20;
  // hub
  box(-S, -4, -S, S, 0, -4, 'floor'); box(-S, -4, 4, S, 0, S, 'floor');
  box(-S, -4, -4, -4, 0, 4, 'floor'); box(4, -4, -4, S, 0, 4, 'floor');
  box(-4, -4, -4, 4, -3, 4, 'lava');
  box(-4, -1, -1, 4, 0, 1, 'grate');
  room(-S, -S, S, S, { ceil: 12, noFloor: true, brk: { e: 60 }, doors: { n: [[-3, 3, 0, 3.3], [12, 16, 4, 7.5]], s: [[-3, 3, 0, 3.3]], e: [[-10, -6, 0, 3.3], [-2, 2, 2, 5]] } });
  box(-S, 3.4, 14, S, 4, S, 'grate'); box(-S, 4, 13.8, -6, 4.9, 14, 'rail'); box(6, 4, 13.8, 13.8, 4.9, 14, 'rail'); box(18.2, 4, 13.8, S, 4.9, 14, 'rail');
  box(-S, 3.4, -S, S, 4, -14, 'grate'); box(6, 4, -14, S, 4.9, -13.8, 'rail'); box(-13.8, 4, -14, -6, 4.9, -13.8, 'rail'); box(-S, 4, -14, -18.2, 4.9, -13.8, 'rail');
  for (let i = 0; i < 7; i++) { box(14, 0, 13 - i, 18, 3.5 - i * 0.5, 14 - i, 'step'); box(-18, 0, -14 + i, -14, 3.5 - i * 0.5, -13 + i, 'step'); }
  box(-S, 6.4, -3, -16, 7, 3, 'grate'); box(-16, 7, -3, -15.8, 7.8, -1.2, 'rail'); box(-16, 7, 1.2, -15.8, 7.8, 3, 'rail');
  box(16, 0, -3, S, 2, 3, 'metal');
  for (let i = 0; i < 3; i++) box(15 - i, 0, -1.5, 16 - i, 2 - (i + 1) * 0.5, 1.5, 'step');
  M.breakable(80, () => { for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) box(x - 1, 0, z - 1, x + 1, 5, z + 1, 'pillar'); });
  for (const [x, z, s, h] of [[-12, -6, 1.6, 1.6], [12, 7, 1.6, 1.6], [-4, 11, 1.4, 1.4], [5, -11, 1.4, 1.4], [-14, 9, 1.2, 2.4], [14, -9, 1.2, 2.4], [3, 6, 1, 1]])
    box(x - s / 2, 0, z - s / 2, x + s / 2, h, z + s / 2, 'crate');
  for (const z of [-10, 0, 10]) deco(-S, 10.6, z - 0.3, S, 11.2, z + 0.3, 'beam');
  deco(-S, 8.6, 18.6, S, 9.2, 19.2, 'pipe'); deco(-S, 9.4, 18.6, S, 10, 19.2, 'pipe');
  deco(-19.4, 0, -14, -18.8, 12, -13.4, 'pipe'); deco(18.8, 4, 13.4, 19.4, 12, 14, 'pipe');
  // corridors north
  box(-3, -1, 20, 3, 0, 28, 'floor'); box(-4, 3.3, 20, 4, 4.3, 28, 'ceil');
  box(-4, 0, 21, -3, 3.3, 28, 'panel'); box(3, 0, 21, 4, 3.3, 28, 'panel');
  box(12, 3.4, 20, 16, 4, 28, 'grate'); box(11, 7.5, 20, 17, 8.5, 28, 'ceil');
  box(11, -1, 21, 12, 7.5, 28, 'panel'); box(16, -1, 21, 17, 7.5, 28, 'panel'); box(12, -1, 21, 16, 3.4, 28, 'panel');
  deco(-0.6, 3.1, 21, 0.6, 3.3, 27, 'lamp'); deco(13.4, 7.3, 21, 14.6, 7.5, 27, 'lamp');
  // reactor hall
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
  // corridor south + cooling tunnels
  box(-3, -1, -28, 3, 0, -20, 'floor'); box(-4, 3.3, -28, 4, 4.3, -20, 'ceil');
  box(-4, 0, -27, -3, 3.3, -21, 'panel'); box(3, 0, -27, 4, 3.3, -21, 'panel');
  deco(-0.6, 3.1, -27, 0.6, 3.3, -21, 'lamp');
  room(-24, -40, 20, -28, { ceil: 6, wallM: 'concrete', noFloor: true, doors: { n: [[-3, 3, 0, 3.3]], e: [[-38, -30, 0, 6]] } });
  box(-24, -1, -40, 20, 0, -35, 'concrete'); box(-24, -1, -33, 20, 0, -28, 'concrete');
  box(-24, -1.5, -35, 20, -0.5, -33, 'concrete');
  for (const x of [-16, -8, 8]) { box(x - 0.5, 0, -30.5, x + 0.5, 6, -29.5, 'pillar'); box(x - 0.5, 0, -39, x + 0.5, 6, -38, 'pillar'); }
  box(-24, 0, -40, -20, 1.2, -38, 'crate'); box(12, 0, -31, 14, 1.2, -29, 'crate');
  deco(-24, 4.6, -29.2, 20, 5.2, -28.6, 'pipe'); deco(-24, 4.6, -39.4, 20, 5.2, -38.8, 'pipe'); deco(-24, 5.3, -39.4, 20, 5.8, -38.9, 'pipe');
  // loading yard
  box(21, -1, -40, 52, 0, 24, 'yard');
  box(52, -1, -41, 53, 14, 25, 'yardwall'); box(20, -1, -41, 53, 14, -40, 'yardwall'); box(20, -1, 24, 53, 14, 25, 'yardwall');
  box(20, -1, -28, 21, 14, -21, 'yardwall'); box(20, -1, 21, 21, 14, 24, 'yardwall');
  box(20, 6, -41, 21, 14, -28, 'yardwall'); box(20, 13, -21, 21, 14, 21, 'yardwall');
  box(21, 1.4, -3, 26, 2, 3, 'grate'); box(21, 2, -3, 26, 2.9, -2.8, 'rail'); box(21, 2, 2.8, 26, 2.9, 3, 'rail');
  for (let i = 0; i < 3; i++) box(26 + i, 0, -2, 27 + i, 1.5 - i * 0.5, 2, 'step');
  const container = (x, z, lx, lz, y = 0, m = 'cont1') => box(x - lx / 2, y, z - lz / 2, x + lx / 2, y + 2.6, z + lz / 2, m);
  container(34, -14, 6, 2.6); container(35, -14, 4, 2.6, 2.6, 'cont2'); box(30.3, 0, -12.6, 31, 1.3, -11.2, 'crate');
  container(40, -8, 2.6, 6, 0, 'cont2'); container(28, 18, 6, 2.6, 0, 'cont3'); container(48, -34, 2.6, 6, 0, 'cont3'); container(48, -34, 2.6, 4, 2.6, 'cont1');
  container(40, 6, 6, 2.6, 0, 'cont1'); box(43.8, 0, 5.6, 44.6, 1.3, 6.4, 'crate');
  // gas tanks: shoot one and it blows up and burns for a while
  box(31.5, 0, -12.4, 32.7, 1.8, -11.2, 'tank'); box(45, 0, 5.4, 46.2, 1.8, 6.6, 'tank'); box(8, 0, -39.2, 9.2, 1.8, -38, 'tank');
  container(30, -26, 6, 2.6, 0, 'cont3');
  box(44, 5.4, 16, 52, 6, 24, 'grate');
  for (const [x, z] of [[44, 16], [44, 23.4], [51.4, 16]]) box(x, 0, z, x + 0.6, 5.4, z + 0.6, 'pillar');
  box(44, 6, 16, 52, 6.9, 16.2, 'rail'); box(44, 6, 16.2, 44.2, 6.9, 21, 'rail');
  for (const [x, z] of [[24, -38], [50, -2]]) box(x - 0.2, 0, z - 0.2, x + 0.2, 9, z + 0.2, 'pillar');

  M.pads.push({ x: -11, z: 0, v: [-7.2, 21, 0] }, { x: 0, z: 10, v: [0, 16, 5] }, { x: 0, z: -10, v: [0, 16, -5] }, { x: 0, z: 33.5, v: [0, 22, 3.2] }, { x: 40, z: 20, v: [6.5, 19, 0] });
  M.haz.lava.push({ x0: -4, z0: -4, x1: 4, z1: 4, y: -2.6 });
  M.haz.water.push({ x0: -24, x1: 20, z0: -35, z1: -33, y: -0.15 });
  M.haz.avoid.push([-6.5, -6.5, 6.5, 6.5], [-5, -1.2, 5, 1.2]);   // the pit, and the bridge over it
  M.spawns.push([-16, 0, -10], [16, 0, 10], [-16, 0, 10], [16, 0, -12], [-6, 4, 17], [6, 4, -17], [10, 0, 0], [-10, 0, -12],
    [-9, 0, 33], [9, 0, 50], [-14.5, 4, 50], [14.5, 4, 35], [-20, 0, -31], [6, 0, -37], [16, 0, -31],
    [30, 0, -36], [46, 0, -12], [34, 0, 2], [34, 0, 21], [50.5, 6, 18]);
  M.centre = (x, z) => (x > 20.5 ? [36, -8] : z > 27 ? [0, 42] : z < -27 ? [-2, -34] : [0, 0]);
  M.pickups.push(
    { k: 'rocket', x: 0, y: 0, z: 0, t: 20 }, { k: 'rail', x: -18, y: 7, z: 0, t: 25 }, { k: 'mega', x: 18, y: 2, z: 0, t: 35 },
    { k: 'scatter', x: -16, y: 0, z: 16, t: 15 }, { k: 'twin', x: 16, y: 0, z: -16, t: 15 },
    { k: 'armor', x: 0, y: 4, z: 17, t: 25 }, { k: 'shard', x: 0, y: 4, z: -17, t: 15 },
    { k: 'health', x: -8, y: 0, z: -5, t: 12 }, { k: 'health', x: 8, y: 0, z: 5, t: 12 }, { k: 'health', x: -16, y: 0, z: -16, t: 12 },
    { k: 'ammo', x: -12, y: 4, z: 17, t: 15 }, { k: 'ammo', x: 12, y: 0, z: 12, t: 15 },
    { k: 'overdrive', x: 0, y: 8, z: 38.2, t: 90 }, { k: 'grenade', x: 0, y: 0, z: 50, t: 15 }, { k: 'storm', x: -14.5, y: 4, z: 54.5, t: 20 },
    { k: 'armor', x: 14.5, y: 4, z: 54.5, t: 25 }, { k: 'health', x: 14.5, y: 4, z: 42, t: 12 }, { k: 'ammo', x: -9, y: 0, z: 30.5, t: 15 }, { k: 'health', x: 9, y: 0, z: 30.5, t: 12 },
    { k: 'chain', x: -22, y: 1.2, z: -39, t: 15 }, { k: 'scatter', x: 16, y: 0, z: -31, t: 15 }, { k: 'health', x: -4, y: 0, z: -30.5, t: 12 },
    { k: 'shard', x: 4, y: 0, z: -37.5, t: 15 }, { k: 'ammo', x: -12, y: 0, z: -37, t: 15 },
    { k: 'rotary', x: 36, y: 0, z: -2, t: 20 }, { k: 'nova', x: 48, y: 6, z: 21, t: 60 }, { k: 'armor', x: 35, y: 5.2, z: -14, t: 25 },
    { k: 'health', x: 28, y: 0, z: -34, t: 12 }, { k: 'health', x: 46, y: 0, z: -20, t: 12 }, { k: 'ammo', x: 30, y: 0, z: 8, t: 15 }, { k: 'ammo', x: 46, y: 0, z: 2, t: 15 },
    { k: 'shard', x: 23.5, y: 2, z: 0, t: 15 }, { k: 'grenade', x: 26, y: 0, z: -18, t: 15 });
  M.nodes.push(
    [-12, 0, -12], [0, 0, -7.5], [12, 0, -12], [12, 0, 0], [12, 0, 12], [0, 0, 7.5], [-12, 0, 12], [-12, 0, 0], [0, 0, 0],
    [16, 0, 4.5], [16, 4, 15.5], [0, 4, 17], [-16, 4, 17], [-16, 0, -4.5], [-16, 4, -15.5], [0, 4, -17], [16, 4, -17],
    [13, 0, 0], [18, 2, 0],
    [-2, 0, 18], [0, 0, 24], [0, 0, 31], [-6, 0, 34], [9, 0, 34], [-9, 0, 50], [9, 0, 50], [-4.5, 0, 42], [-14.5, 4, 42],
    [-14.5, 4, 29.5], [14.5, 4, 29.5], [14, 4, 24], [14, 4, 18], [14.5, 4, 54.5], [-14.5, 4, 54.5],
    [2, 0, -18], [0, 0, -24], [0, 0, -31.5], [-20, 0, -31.5], [-20, 0, -37], [0, 0, -37], [16, 0, -34],
    [24, 0, -34], [36, 0, -34], [46, 0, -24], [46, 0, -4], [46, 0, 14], [36, 0, 14], [34, 0, 2], [24, 0, -10], [17, 0, -8],
    [23, 2, 0], [30.5, 0, 0]);
  M.links.push([0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [7, 8], [8, 3], [4, 9], [9, 10], [10, 11], [11, 12],
    [0, 13], [7, 13], [13, 14], [14, 15], [15, 16], [3, 17], [17, 18],
    [6, 19], [4, 19], [19, 20], [20, 21], [21, 22], [22, 26], [26, 24], [26, 27], [21, 23], [23, 25], [24, 25],
    [27, 28], [28, 29], [29, 30], [30, 31], [31, 10], [31, 11], [29, 32], [32, 33], [33, 27],
    [0, 34], [2, 34], [34, 35], [35, 36], [36, 37], [37, 38], [38, 39], [39, 40], [36, 40], [40, 41],
    [41, 42], [42, 43], [43, 44], [44, 45], [45, 46], [46, 47], [51, 48], [48, 41], [48, 49], [49, 2], [18, 50], [50, 51], [51, 47], [51, 44]);

  return {
    sky: 'dusk', fog: [0x2a1c1e, 45, 150], hemi: [0xa6b0c4, 0x4a3a30, 1.2],
    sun: { color: 0xffc89a, i: 4.6, pos: [58, 105, -34], target: [16, 0, 8], size: 64 },
    lights: [
      [0, -1, 0, 0xff5a10, 160, 30, 0],
      [-14, 11.5, -14, 0xbfd4ff, 220, 32, 1], [14, 11.5, 14, 0xbfd4ff, 220, 32, 1], [14, 11.5, -14, 0xffd9a0, 200, 32, 1], [-14, 11.5, 14, 0xffd9a0, 200, 32, 1],
      [-17, 9.8, 0, 0x9ad0ff, 110, 18, 1],
      [0, 12, 42, 0x29e0c0, 300, 42, 0],
      [-14.5, 15.5, 30, 0xff4040, 120, 26, 1], [14.5, 15.5, 54, 0xff4040, 120, 26, 1], [-10, 15.5, 54, 0xffd9a0, 140, 26, 1],
      [-18, 5.6, -34, 0x9ae8ff, 100, 18, 1], [-4, 5.6, -34, 0x9ae8ff, 100, 18, 1], [10, 5.6, -34, 0x9ae8ff, 100, 18, 1],
      [0, 3, 24, 0xffe6b0, 40, 10, 0], [0, 3, -24, 0xffe6b0, 40, 10, 0],
      [24, 9.2, -37.6, 0xfff0d0, 160, 36, 1], [50, 9.2, -2, 0xfff0d0, 160, 36, 1],
    ],
    dust: { box: [-19, 0.5, -19, 19, 11, 19], n: 500, color: 0xffc890, fall: -0.05, size: 0.035 },
    anim: { lava: true, core: true },
  };
}

// =========================================================================================== CRYO STATION
function cryo(M) {
  const { box, deco } = M, wall = (...a) => wallOf(M, ...a);
  // courtyard under the night sky
  box(-24, -1, -16, 24, 0, 16, 'snow');
  box(-7, -1, -7, 7, 0.02, 7, 'ice');
  box(-0.8, 0.02, -0.8, 0.8, 12, 0.8, 'mast');
  box(-25, -1, 16, 25, 14, 17, 'rock'); box(-25, -1, -17, 25, 14, -16, 'rock');
  deco(-25, 14, 15.8, 25, 14.4, 17.2, 'snow'); deco(-25, 14, -17.2, 25, 14.4, -15.8, 'snow');   // snow on top of the cliffs
  // the north catwalk, with gaps in its railing where the jump pads land
  box(-24, 3.4, 13, 24, 4, 16, 'grate');
  box(-19.8, 4, 12.8, -14, 4.9, 13, 'rail'); box(-10, 4, 12.8, 10, 4.9, 13, 'rail'); box(14, 4, 12.8, 19.8, 4.9, 13, 'rail');
  for (const k of [-1, 1]) {
    const X = (a, b) => (k > 0 ? [a, b] : [-b, -a]);   // mirror an x range to the west side
    // the base's courtyard wall, a door below and one above
    // the base's wall onto the courtyard, a door below and one above; the part between the base's own
    // walls (under its roof) can be blasted open, the ends and the top stay
    const wx = k > 0 ? 24 : -25;
    wall('x', wx, -17, -12, -1, 14, [], 'station'); wall('x', wx, 12, 17, -1, 14, [], 'station'); wall('x', wx, -12, 12, 8, 14, [], 'station');
    M.breakable(60, () => wall('x', wx, -12, 12, -1, 8, [[-3, 3, 0, 3.3], [6, 10, 4, 7.3]], 'station'));
    const [fx0, fx1] = X(25, 40);
    box(fx0, -1, -12, fx1, 0, 12, 'plate');
    { const [a, b] = X(24, 41); box(a, 8, -13, b, 9, 13, 'ceilw'); }
    { const [a, b] = X(40, 41); box(a, -1, -12, b, 8, 12, 'station'); }
    { const [a, b] = X(25, 41); box(a, -1, 12, b, 8, 13, 'station'); box(a, -1, -13, b, 8, -12, 'station'); }
    // mezzanine and its stairs
    { const [a, b] = X(32, 40); box(a, 3.4, -12, b, 4, 12, 'grate'); }
    { const [a, b] = X(31.8, 32); box(a, 4, -10, b, 4.9, 6, 'rail'); box(a, 4, 10, b, 4.9, 12, 'rail'); }
    for (let i = 0; i < 7; i++) { const [a, b] = X(28, 32); box(a, 0, -5 - i, b, 0.5 * (i + 1), -4 - i, 'step'); }
    // upper corridor out to the ledge over the courtyard
    { const [a, b] = X(25, 32); box(a, 3.4, 6, b, 4, 10, 'grate'); box(a, 4, 5.8, b, 4.9, 6, 'rail'); box(a, 4, 10, b, 4.9, 10.2, 'rail'); }
    { const [a, b] = X(20, 24); box(a, 3.4, 6, b, 4, 16, 'grate'); box(a, 4, 5.8, b, 4.9, 6, 'rail'); }
    { const [a, b] = X(19.8, 20); box(a, 4, 6, b, 4.9, 13, 'rail'); }
    // inside: crates, lockers, a generator
    { const [a, b] = X(37, 39.5); box(a, 0, 6, b, 2.2, 11.5, 'tank'); }
    { const [a, b] = X(26, 27.4); box(a, 0, -11.5, b, 1.4, -10.1, 'crate'); box(a, 0, 10, b, 1.4, 11.4, 'crate'); }
    { const [a, b] = X(35, 37); box(a, 0, -4, b, 1.6, -2, 'crate'); }
    // outside: a snow barrier, a container and fuel tanks
    { const [a, b] = X(15.5, 16.5); box(a, 0, -2, b, 1.2, 2, 'snowrock'); }
    { const [a, b] = X(9, 15); box(a, 0, -14.8, b, 2.6, -12.2, k > 0 ? 'cont2' : 'cont1'); }
    { const [a, b] = X(7.3, 8.7); box(a, 0, 8.3, b, 1.4, 9.7, 'crate'); }
    { const [a, b] = X(19, 21); box(a, 0, -15.5, b, 1.6, -13.5, 'crate'); }
    { const [a, b] = X(23.6, 23.9); deco(a, 3.4, -2.6, b, 3.6, 2.6, 'lamp'); }
  }
  box(-2.2, 0, -14, -0.2, 2.4, -12, 'tank'); box(0.2, 0, -14, 2.2, 2.4, -12, 'tank');
  // floodlight poles
  for (const [x, z] of [[-22, -14], [22, -14]]) box(x - 0.2, 0, z - 0.2, x + 0.2, 10, z + 0.2, 'pillar');

  M.pads.push({ x: 12, z: 7, v: [0, 15, 7] }, { x: -12, z: 7, v: [0, 15, 7] });
  M.haz.ice.push([-7, -7, 7, 7]);
  M.spawns.push([36, 0, 6], [-36, 0, 6], [28, 0, -8], [-28, 0, -8], [36, 4, -8], [-36, 4, -8], [20, 0, -12], [-20, 0, -12], [10, 0, 12], [-10, 0, 12], [0, 0, -9], [0, 4, 14.5]);
  M.centre = (x, z) => (Math.abs(x) > 24 ? [Math.sign(x) * 24, 0] : [0, 0]);
  const both = (p) => [p, { ...p, x: -p.x }];
  M.pickups.push(
    { k: 'overdrive', x: 0, y: 4, z: 14.5, t: 90 }, { k: 'mega', x: 0, y: 0.02, z: 2.5, t: 35 }, { k: 'rocket', x: 0, y: 0, z: -9, t: 20 },
    ...both({ k: 'rail', x: 38, y: 4, z: 0, t: 25 }), ...both({ k: 'armor', x: 28, y: 4, z: 8, t: 25 }),
    { k: 'twin', x: 30, y: 0, z: 8, t: 15 }, { k: 'storm', x: 36, y: 0, z: -7, t: 20 }, { k: 'chain', x: -30, y: 0, z: 8, t: 15 }, { k: 'grenade', x: -36, y: 0, z: -7, t: 15 },
    { k: 'scatter', x: 18, y: 0, z: -8, t: 15 }, { k: 'rotary', x: -18, y: 0, z: -8, t: 20 },
    ...both({ k: 'health', x: 34, y: 0, z: 10.5, t: 12 }), ...both({ k: 'health', x: 6, y: 0, z: -11, t: 12 }), ...both({ k: 'ammo', x: 38, y: 0, z: -10.5, t: 15 }),
    ...both({ k: 'ammo', x: 21, y: 4, z: 12, t: 15 }), ...both({ k: 'shard', x: 16, y: 4, z: 14.5, t: 15 }), ...both({ k: 'health', x: 18, y: 0, z: 10, t: 12 }));
  // waypoints: the centre, then the east side, mirrored to the west
  const C = [[0, 0, -9], [5, 0, 0], [-5, 0, 0], [0, 0, 5], [0, 0, -5], [0, 4, 14.5]];
  const E = [[18, 0, -5], [18, 0, 6], [6, 0, 10], [20, 0, -10], [22, 0, 0], [28, 0, 0], [36, 0, 0], [30, 0, -3], [30, 3.5, -10.5], [35, 4, -11], [36, 4, 0], [36, 4, 8], [29, 4, 8], [22, 4, 8], [22, 4, 14.5], [10, 4, 14.5], [34, 0, 8]];
  M.nodes.push(...C, ...E, ...E.map(([x, y, z]) => [-x, y, z]));
  const e = (i) => C.length + i, w = (i) => C.length + E.length + i;
  M.links.push([0, 4], [1, 3], [3, 2], [2, 4], [4, 1]);
  const side = [[0, 1], [0, 3], [0, 4], [1, 4], [4, 5], [5, 6], [5, 16], [6, 16], [5, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14], [14, 15]];
  for (const [a, b] of side) M.links.push([e(a), e(b)], [w(a), w(b)]);
  M.links.push([e(0), 1], [e(1), 1], [w(0), 2], [w(1), 2], [e(2), 3], [w(2), 3], [e(2), w(2)], [e(3), 0], [w(3), 0], [e(15), 5], [w(15), 5]);

  return {
    sky: 'aurora', fog: [0x1a2434, 40, 130], hemi: [0x6a82a8, 0x2a3040, 1.1],
    sun: { color: 0xa8c4ff, i: 2.2, pos: [-30, 80, 40], target: [0, 0, 0], size: 48 },
    lights: [
      [-22, 10.2, -14, 0xd8ecff, 200, 40, 1], [22, 10.2, -14, 0xd8ecff, 200, 40, 1],
      [32, 7.6, 0, 0xffe0b0, 80, 24, 1], [-32, 7.6, 0, 0xffe0b0, 80, 24, 1], [36, 7.6, -8, 0x9ae8ff, 45, 16, 1], [-36, 7.6, -8, 0x9ae8ff, 45, 16, 1],
      [24.6, 3.3, 0, 0xffd090, 40, 10, 0], [-24.6, 3.3, 0, 0xffd090, 40, 10, 0],
    ],
    dust: { box: [-24, 0, -16, 24, 14, 16], n: 900, color: 0xffffff, fall: 1.1, size: 0.05 },
    anim: { mast: true },
  };
}

// =========================================================================================== SKY DOCKS
function docks(M) {
  const { box, deco } = M;
  // the central platform and the deck above it
  box(-8, -2, -8, 8, 0, 8, 'deck');
  box(-1, 0, -1, 1, 7, 1, 'pillar2');
  box(-3, 7, -3, 3, 7.6, 3, 'grate');
  // railings round a platform, leaving gaps where bridges meet it
  const rails = (x0, z0, x1, z1, gaps) => {
    const edge = (ax, at, a0, a1, g) => {
      const segs = []; let cur = a0;
      for (const [g0, g1] of g.sort((p, q) => p[0] - q[0])) { segs.push([cur, g0]); cur = g1; }
      segs.push([cur, a1]);
      for (const [s0, s1] of segs) if (s1 - s0 > 0.05) ax === 'z' ? box(s0, 0, at, s1, 0.9, at + 0.2, 'rail2') : box(at, 0, s0, at + 0.2, 0.9, s1, 'rail2');
    };
    edge('z', z1 - 0.2, x0, x1, gaps.n || []); edge('z', z0, x0, x1, gaps.s || []);
    edge('x', x1 - 0.2, z0 + 0.2, z1 - 0.2, gaps.e || []); edge('x', x0, z0 + 0.2, z1 - 0.2, gaps.w || []);
  };
  const B = [[-1.5, 1.5]];
  rails(-8, -8, 8, 8, { n: B, s: B, e: B, w: B });
  // bridges
  box(-1.5, -0.6, 8, 1.5, 0, 18, 'bridge'); box(-1.5, -0.6, -18, 1.5, 0, -8, 'bridge');
  box(8, -0.6, -1.5, 18, 0, 1.5, 'bridge'); box(-18, -0.6, -1.5, -8, 0, 1.5, 'bridge');
  for (const s of [-1, 1]) {
    box(-1.7, 0, s > 0 ? 8 : -18, -1.5, 0.9, s > 0 ? 18 : -8, 'rail2'); box(1.5, 0, s > 0 ? 8 : -18, 1.7, 0.9, s > 0 ? 18 : -8, 'rail2');
    box(s > 0 ? 8 : -18, 0, -1.7, s > 0 ? 18 : -8, 0.9, -1.5, 'rail2'); box(s > 0 ? 8 : -18, 0, 1.5, s > 0 ? 18 : -8, 0.9, 1.7, 'rail2');
  }
  // north and south platforms with a tower each
  for (const s of [-1, 1]) {
    const z0 = s > 0 ? 18 : -30, z1 = s > 0 ? 30 : -18;
    box(-6, -2, z0, 6, 0, z1, 'deck');
    rails(-6, z0, 6, z1, s > 0 ? { s: B } : { n: B });
    const t0 = s > 0 ? 26 : -30, t1 = s > 0 ? 30 : -26;
    box(-2, 0, t0, 2, 5, t1, 'tower');
    box(-2, 5, t0, -1.8, 5.8, t1, 'rail2'); box(1.8, 5, t0, 2, 5.8, t1, 'rail2'); box(-1.8, 5, s > 0 ? 29.8 : -30, 1.8, 5.8, s > 0 ? 30 : -29.8, 'rail2');
    box(4.2, 0, s * 22.5 - 0.7, 5.6, 1.4, s * 22.5 + 0.7, 'crate'); box(-5.6, 0, s * 24 - 0.6, -4.4, 1.2, s * 24 + 0.6, 'crate'); box(-5.6, 1.2, s * 24 - 0.5, -4.6, 2.2, s * 24 + 0.5, 'crate');
    box(4.4, 0, s > 0 ? 20.2 : -21.3, 5.5, 1.6, s > 0 ? 21.3 : -20.2, 'tank');
  }
  // east and west platforms with a hut each
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? 18 : -30, x1 = s > 0 ? 30 : -18;
    box(x0, -2, -6, x1, 0, 6, 'deck');
    rails(x0, -6, x1, 6, s > 0 ? { w: B } : { e: B });
    const h0 = s > 0 ? 22 : -28, h1 = s > 0 ? 28 : -22, front = s > 0 ? 22 : -22.4, back = s > 0 ? 27.6 : -28;
    // the hut walls can be shot through; the corner posts hold the roof up
    for (const [cx, cz] of [[h0, -4], [h1 - 0.4, -4], [h0, 3.6], [h1 - 0.4, 3.6]]) box(cx, 0, cz, cx + 0.4, 3.5, cz + 0.4, 'tower');
    M.breakable(50, () => {
      box(h0 + 0.4, 0, -4, h1 - 0.4, 3.5, -3.6, 'tower'); box(h0 + 0.4, 0, 3.6, h1 - 0.4, 3.5, 4, 'tower');
      box(back, 0, -3.6, back + 0.4, 3.5, 3.6, 'tower');
      box(front, 0, -3.6, front + 0.4, 3.5, -1.5, 'tower'); box(front, 0, 1.5, front + 0.4, 3.5, 3.6, 'tower');
    });
    box(front, 2.6, -1.5, front + 0.4, 3.5, 1.5, 'tower');
    box(h0 - 0.2, 3.5, -4.2, h1 + 0.2, 3.9, 4.2, 'roofm');
    box(s * 29 - 0.6, 0, -5.2, s * 29 + 0.6, 1.2, -4, 'crate');
  }
  // rock islands under the platforms (just for looks)
  const rock = (x0, z0, x1, z1, depth) => { let y = -2; for (let i = 0; i < 4; i++) { const k = i * 0.18 * (x1 - x0) / 2, kz = i * 0.18 * (z1 - z0) / 2; deco(x0 + k + rnd(-0.5, 0.5), y - depth / 4, z0 + kz + rnd(-0.5, 0.5), x1 - k + rnd(-0.5, 0.5), y, z1 - kz + rnd(-0.5, 0.5), 'stone'); y -= depth / 4; } };
  rock(-8, -8, 8, 8, 9); rock(-6, 18, 6, 30, 7); rock(-6, -30, 6, -18, 7); rock(18, -6, 30, 6, 7); rock(-30, -6, -18, 6, 7);
  for (const [x, z, s] of [[-26, 24, 3], [27, -25, 4], [-30, -26, 2.5], [24, 28, 2]]) { deco(x - s, -1 - s, z - s, x + s, 0.5, z + s, 'stone'); deco(x - s * 0.6, -1 - s * 2, z - s * 0.6, x + s * 0.6, -1 - s, z + s * 0.6, 'stone'); }

  const d = 2.75;
  M.pads.push({ x: 5.5, z: 5.5, v: [-d, 19, -d] }, { x: -5.5, z: 5.5, v: [d, 19, -d] }, { x: 5.5, z: -5.5, v: [-d, 19, d] }, { x: -5.5, z: -5.5, v: [d, 19, d] },
    { x: 0, z: 22, v: [0, 17, 4.6] }, { x: 0, z: -22, v: [0, 17, -4.6] });
  M.haz.killY = -25; M.haz.fall = true;
  M.haz.avoid.push([-2, 8, 2, 18], [-2, -18, 2, -8], [8, -2, 18, 2], [-18, -2, -8, 2]);
  M.spawns.push([4, 0, 25], [-4, 0, 20], [4, 0, -25], [-4, 0, -20], [26.5, 0, 2.5], [-26.5, 0, -2.5], [20, 0, -4.5], [-20, 0, 4.5], [0, 7.6, 0], [3, 0, -3], [-3, 0, 3], [0, 5, 28], [0, 5, -28]);
  M.centre = () => [0, 0];
  M.pickups.push(
    { k: 'overdrive', x: 0, y: 7.6, z: 0, t: 90 }, { k: 'rail', x: 0, y: 5, z: 28, t: 25 }, { k: 'nova', x: 0, y: 5, z: -28, t: 60 },
    { k: 'mega', x: 25, y: 0, z: 0, t: 35 }, { k: 'armor', x: -25, y: 0, z: 0, t: 25 },
    { k: 'rocket', x: -4, y: 0, z: 27, t: 20 }, { k: 'rocket', x: 4, y: 0, z: -27, t: 20 },
    { k: 'twin', x: 4, y: 0, z: 25, t: 15 }, { k: 'chain', x: -4, y: 0, z: -25, t: 15 }, { k: 'grenade', x: 21, y: 0, z: 4.5, t: 15 }, { k: 'storm', x: -21, y: 0, z: -4.5, t: 20 },
    { k: 'scatter', x: 0, y: 0, z: 3, t: 15 }, { k: 'rotary', x: 0, y: 0, z: -3, t: 20 },
    { k: 'health', x: 4.5, y: 0, z: 19.5, t: 12 }, { k: 'health', x: -4.5, y: 0, z: -19.5, t: 12 }, { k: 'health', x: 19.5, y: 0, z: -4.5, t: 12 }, { k: 'health', x: -19.5, y: 0, z: 4.5, t: 12 },
    { k: 'ammo', x: -4.5, y: 0, z: 19.5, t: 15 }, { k: 'ammo', x: 4.5, y: 0, z: -19.5, t: 15 }, { k: 'ammo', x: 27, y: 0, z: 2.5, t: 15 }, { k: 'ammo', x: -27, y: 0, z: -2.5, t: 15 },
    { k: 'shard', x: 0, y: 0, z: 13, t: 15 }, { k: 'shard', x: 0, y: 0, z: -13, t: 15 }, { k: 'shard', x: 13, y: 0, z: 0, t: 15 }, { k: 'shard', x: -13, y: 0, z: 0, t: 15 });
  // waypoints: centre ring, bridge mouths, bridges, platforms (built for one side, rotated round)
  M.nodes.push([3.5, 0, 3.5], [-3.5, 0, 3.5], [-3.5, 0, -3.5], [3.5, 0, -3.5]);
  M.links.push([0, 1], [1, 2], [2, 3], [3, 0]);
  const rot = (x, z, r) => (r === 0 ? [x, z] : r === 1 ? [z, -x] : r === 2 ? [-x, -z] : [-z, x]);
  const ring = [[0, 1], [3, 0], [2, 3], [1, 2]];   // the two ring nodes next to each bridge mouth (N, E, S, W)
  for (let r = 0; r < 4; r++) {
    const base = M.nodes.length, hut = r % 2 === 1;
    const pts = hut ? [[0, 6], [0, 13], [0, 19.5], [4.5, 20], [-4.5, 20], [0, 25]] : [[0, 6], [0, 13], [0, 19.5], [3, 21], [-3, 21], [3.2, 25], [-3.2, 25]];
    for (const [x, z] of pts) { const [a, b] = rot(x, z, r); M.nodes.push([a, 0, b]); }
    M.links.push([ring[r][0], base], [ring[r][1], base], [base, base + 1], [base + 1, base + 2], [base + 2, base + 3], [base + 2, base + 4]);
    if (hut) M.links.push([base + 2, base + 5]); else M.links.push([base + 3, base + 5], [base + 4, base + 6]);
  }

  return {
    sky: 'day', fog: [0x9cc0e4, 90, 260], hemi: [0xcfe4ff, 0x8a7a68, 1.7],
    sun: { color: 0xfff2e0, i: 3.6, pos: [40, 90, 30], target: [0, 0, 0], size: 40 },
    lights: [],
    clouds: true,
    anim: {},
  };
}

export const MAP_DEFS = {
  foundry: { name: 'Foundry', blurb: 'Lava pit, reactor hall, tunnels and an open yard. The big one.', build: foundry },
  cryo: { name: 'Cryo Station', blurb: 'Two snowbound bases round an icy courtyard, under the northern lights.', build: cryo },
  docks: { name: 'Sky Docks', blurb: 'Floating platforms above the clouds. Mind the edge.', build: docks },
};
export const MAP_IDS = Object.keys(MAP_DEFS);
