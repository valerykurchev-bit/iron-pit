// Weapon models, built from shaped parts: extruded side profiles, rounded boxes, cylinders and rings,
// with metal, polymer and wood surfaces that pick up the scene's reflections.
// Every gun points down -z, with the trigger near the origin. Units are metres.
import * as THREE from '../lib/three.module.min.js?v=202612231727';
import { RoundedBoxGeometry } from '../lib/addons/geometries/RoundedBoxGeometry.js?v=202612231727';

const ACCENTS = [0x29e0ff, 0xd08a3a, 0xd08a3a, 0xffc040, 0xff9a2a, 0x7aff5a, 0xff5a2a, 0xffd23a, 0x29e0ff, 0x7aff5a];
// where the muzzle is on each gun: [z, y]
export const MUZZLE = [[-0.27, 0.03], [-0.62, 0.017], [-0.58, 0.012], [-0.6, 0.012], [-0.69, 0], [-0.43, 0.01], [-0.66, 0.04], [-0.55, 0.005], [-0.82, 0.005], [-0.43, 0.0]];

function canvasTex(size, draw, srgb = false) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
let M = null;
function mats() {
  if (M) return M;
  // fine noise for roughness and a little surface texture; streaks for wear
  const noise = canvasTex(128, (g, s) => { g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, s, s); for (let i = 0; i < 5000; i++) { const v = 140 + Math.random() * 115 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * s, Math.random() * s, 1, 1); } for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(90,90,90,.5)'; g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 20, 1); } });
  const wood = canvasTex(128, (g, s) => { g.fillStyle = '#6b4226'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 2) { g.fillStyle = `rgba(${60 + Math.random() * 40 | 0},${30 + Math.random() * 20 | 0},10,${0.2 + Math.random() * 0.3})`; g.fillRect(0, y + Math.sin(y * 0.2) * 2, s, 1); } }, true);
  const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, roughnessMap: noise, bumpMap: noise, bumpScale: 0.15, envMapIntensity: 0.9, ...extra });
  M = {
    steel: std(0x6a6e74, 0.9, 0.38), dark: std(0x26282c, 0.8, 0.5), poly: std(0x2a2c30, 0.05, 0.75, { bumpScale: 0.4 }), olive: std(0x4a5232, 0.25, 0.65),
    wood: new THREE.MeshStandardMaterial({ map: wood, metalness: 0, roughness: 0.55, bumpMap: wood, bumpScale: 0.3 }), brass: std(0xc8a050, 1, 0.3),
    red: std(0xa82a1e, 0.1, 0.6), yellow: std(0xd6a420, 0.2, 0.6),
    glass: new THREE.MeshStandardMaterial({ color: 0x9ad8ff, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.35 }),
    black: new THREE.MeshBasicMaterial({ color: 0x050505 }),
  };
  return M;
}
const accentMat = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.4 });
const glowMat = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.4) });

function builder(g) {
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  return {
    // rounded box
    B: (w, h, d, x, y, z, mat, r = 0.004) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), mat, x, y, z),
    // cylinder along z (r2 = radius at the back)
    C: (r, len, x, y, z, mat, seg = 18, r2 = r) => add(new THREE.CylinderGeometry(r, r2, len, seg), mat, x, y, z, Math.PI / 2),
    // cylinder standing up (along y)
    CY: (r, len, x, y, z, mat, seg = 12) => add(new THREE.CylinderGeometry(r, r, len, seg), mat, x, y, z),
    // ring round the z axis
    T: (r, tube, x, y, z, mat, arc = Math.PI * 2) => add(new THREE.TorusGeometry(r, tube, 8, 24, arc), mat, x, y, z),
    // ring standing in the y-z plane (a handle or a trigger guard)
    TS: (r, tube, x, y, z, mat, arc, rot = 0) => add(new THREE.TorusGeometry(r, tube, 6, 16, arc), mat, x, y, z, rot, Math.PI / 2, 0),
    // side profile: [forward, up] points, extruded sideways to a thickness
    X: (pts, thick, x, mat, bevel = 0.003) => {
      const s = new THREE.Shape(); pts.forEach(([u, v], i) => (i ? s.lineTo(u, v) : s.moveTo(u, v)));
      const geo = new THREE.ExtrudeGeometry(s, { depth: thick - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
      geo.translate(0, 0, -(thick - bevel * 2) / 2); geo.rotateY(-Math.PI / 2);   // shape x (forward) -> world -z, depth -> world x
      return add(geo, mat, x, 0, 0);
    },
    S: (r, x, y, z, mat) => add(new THREE.SphereGeometry(r, 20, 14), mat, x, y, z),
  };
}
function grip(b, m, thick = 0.036, mat = m.poly) {
  b.X([[0.005, -0.015], [-0.045, -0.015], [-0.075, -0.125], [-0.03, -0.13], [-0.012, -0.11]], thick, 0, mat, 0.006);
  b.TS(0.024, 0.0035, 0, -0.032, -0.03, m.dark, Math.PI, Math.PI);   // trigger guard
  b.B(0.007, 0.026, 0.006, 0, -0.03, -0.022, m.steel, 0.002);         // trigger
}

const BUILD = [
  // 0 Pulse pistol
  (b, m, a, gl) => {
    b.X([[-0.06, 0.0], [0.2, 0.0], [0.212, 0.012], [0.212, 0.05], [-0.045, 0.05], [-0.06, 0.035]], 0.042, 0, m.steel);
    b.X([[-0.05, 0], [0.17, 0], [0.17, -0.022], [0.045, -0.022], [0.025, -0.03], [-0.05, -0.02]], 0.038, 0, m.poly);
    grip(b, m, 0.04);
    for (let i = 0; i < 6; i++) b.B(0.044, 0.036, 0.003, 0, 0.026, 0.028 - i * 0.008, m.dark, 0.001);
    b.B(0.045, 0.012, 0.1, 0, 0.024, -0.075, gl, 0.003);
    b.C(0.013, 0.05, 0, 0.03, -0.235, m.dark); b.T(0.015, 0.003, 0, 0.03, -0.258, a);
    b.B(0.03, 0.012, 0.01, 0, 0.057, 0.04, m.dark, 0.002); b.B(0.006, 0.012, 0.008, 0, 0.057, -0.19, m.dark, 0.002);
    b.B(0.004, 0.004, 0.002, 0, 0.061, -0.195, gl, 0.001);
  },
  // 1 Scattergun (pump action)
  (b, m, a) => {
    b.X([[-0.09, 0.035], [0.1, 0.035], [0.1, -0.03], [-0.02, -0.03], [-0.09, -0.02]], 0.052, 0, m.steel);
    b.B(0.004, 0.025, 0.07, 0.027, 0.012, -0.01, m.black, 0.001);   // ejection port
    b.C(0.017, 0.52, 0, 0.017, -0.36, m.steel); b.C(0.015, 0.44, 0, -0.016, -0.32, m.dark);
    b.C(0.029, 0.17, 0, -0.013, -0.32, m.poly, 16);
    for (let i = 0; i < 6; i++) b.C(0.0298, 0.006, 0, -0.013, -0.25 - i * 0.028, m.dark, 16);
    b.B(0.03, 0.055, 0.02, 0, 0.0, -0.57, m.dark, 0.004);
    b.B(0.006, 0.008, 0.006, 0, 0.038, -0.61, m.brass, 0.002);
    b.X([[-0.09, 0.03], [-0.12, 0.022], [-0.36, 0.018], [-0.372, -0.1], [-0.33, -0.104], [-0.16, -0.05], [-0.1, -0.062], [-0.09, -0.02]], 0.044, 0, m.poly, 0.006);
    b.B(0.046, 0.125, 0.012, 0, -0.04, 0.37, m.dark, 0.004);   // recoil pad
    b.TS(0.022, 0.0035, 0, -0.03, -0.0, m.dark, Math.PI, Math.PI); b.B(0.007, 0.024, 0.006, 0, -0.028, 0.006, m.steel, 0.002);
    for (let i = 0; i < 4; i++) { b.CY(0.0085, 0.042, 0.032, 0.004, 0.03 - i * 0.02, m.red); b.CY(0.009, 0.01, 0.032, -0.022, 0.03 - i * 0.02, m.brass); }
    b.B(0.053, 0.006, 0.05, 0, 0.034, 0.03, a, 0.002);
  },
  // 2 Twin scatter (double barrel)
  (b, m, a) => {
    for (const x of [-0.0185, 0.0185]) { b.C(0.018, 0.5, x, 0.012, -0.33, m.steel); b.C(0.0195, 0.015, x, 0.012, -0.575, m.dark); b.C(0.013, 0.003, x, 0.012, -0.583, m.black); }
    b.B(0.01, 0.006, 0.48, 0, 0.033, -0.33, m.dark, 0.002); b.B(0.006, 0.006, 0.006, 0, 0.038, -0.57, m.brass, 0.002);
    b.X([[-0.1, 0.035], [0.08, 0.035], [0.08, -0.02], [-0.1, -0.03]], 0.062, 0, m.steel);
    b.B(0.0635, 0.012, 0.11, 0, 0.012, -0.01, a, 0.003);
    b.X([[0.1, -0.006], [0.36, -0.006], [0.37, -0.028], [0.1, -0.042]], 0.05, 0, m.wood, 0.006);
    b.X([[-0.1, 0.03], [-0.14, 0.02], [-0.37, 0.012], [-0.38, -0.1], [-0.34, -0.104], [-0.17, -0.055], [-0.11, -0.07], [-0.1, -0.025]], 0.046, 0, m.wood, 0.007);
    b.B(0.012, 0.008, 0.045, 0, 0.041, 0.06, m.steel, 0.003);
    b.TS(0.024, 0.0035, 0, -0.03, -0.005, m.dark, Math.PI, Math.PI); b.B(0.007, 0.024, 0.005, 0, -0.026, 0.0, m.steel, 0.002); b.B(0.007, 0.022, 0.005, 0, -0.026, -0.016, m.steel, 0.002);
  },
  // 3 Chain rifle (assault rifle)
  (b, m, a, gl) => {
    b.X([[-0.1, 0.04], [0.16, 0.04], [0.16, 0.0], [-0.1, 0.0]], 0.05, 0, m.dark);
    b.X([[-0.06, 0], [0.09, 0], [0.09, -0.035], [0.06, -0.042], [-0.06, -0.032]], 0.046, 0, m.poly);
    b.X([[0.16, 0.035], [0.42, 0.035], [0.42, -0.025], [0.16, -0.025]], 0.052, 0, m.poly, 0.005);
    for (let i = 0; i < 5; i++) b.B(0.054, 0.012, 0.03, 0, 0.006, -0.2 - i * 0.046, m.dark, 0.003);
    b.C(0.009, 0.14, 0, 0.012, -0.49, m.steel); b.C(0.015, 0.05, 0, 0.012, -0.575, m.dark);
    for (let i = 0; i < 3; i++) b.B(0.032, 0.004, 0.006, 0, 0.026, -0.56 - i * 0.012, m.black, 0.001);
    b.B(0.022, 0.008, 0.52, 0, 0.044, -0.16, m.dark, 0.002);
    for (let i = 0; i < 17; i++) b.B(0.025, 0.005, 0.007, 0, 0.049, 0.08 - i * 0.03, m.dark, 0.001);
    b.B(0.032, 0.036, 0.065, 0, 0.069, -0.02, m.dark, 0.006);
    b.B(0.024, 0.024, 0.002, 0, 0.07, -0.053, m.glass, 0.001); b.B(0.003, 0.003, 0.001, 0, 0.07, 0.0, glowMat(0xff2020), 0.001);
    b.X([[0.025, -0.03], [0.078, -0.03], [0.065, -0.165], [0.004, -0.155]], 0.032, 0, m.poly, 0.004);
    grip(b, m);
    b.C(0.011, 0.2, 0, 0.02, 0.18, m.dark);
    b.X([[-0.26, 0.035], [-0.33, 0.035], [-0.335, -0.09], [-0.3, -0.09], [-0.26, -0.01]], 0.04, 0, m.poly, 0.006);
    b.B(0.012, 0.012, 0.03, 0.03, 0.03, 0.07, m.steel, 0.003);
    b.B(0.0515, 0.006, 0.12, 0, 0.02, 0.0, a, 0.002);
  },
  // 4 Rotary cannon (six spinning barrels)
  (b, m, a) => {
    b.C(0.07, 0.2, 0, 0, 0.0, m.dark, 24); b.T(0.071, 0.004, 0, 0, -0.1, a);
    b.B(0.11, 0.09, 0.14, 0, -0.07, 0.08, m.steel, 0.01);
    b.TS(0.065, 0.008, 0, 0.065, 0.0, m.dark, Math.PI);
    b.B(0.09, 0.1, 0.13, 0.1, -0.07, 0.03, m.olive, 0.008);
    b.B(0.02, 0.03, 0.1, 0.055, -0.03, -0.03, m.dark, 0.004);
    for (let i = 0; i < 5; i++) b.CY(0.005, 0.03, 0.055, -0.012, -0.07 + i * 0.012, m.brass, 8);
    grip(b, m, 0.04);
    const sp = new THREE.Group(); sp.name = 'spinner'; sp.position.z = -0.12; b.group.add(sp);
    const s = builder(sp);
    for (let i = 0; i < 6; i++) { const an = (i / 6) * Math.PI * 2; s.C(0.011, 0.56, Math.cos(an) * 0.04, Math.sin(an) * 0.04, -0.29, m.steel, 12); s.C(0.0075, 0.004, Math.cos(an) * 0.04, Math.sin(an) * 0.04, -0.572, m.black, 10); }
    s.C(0.012, 0.56, 0, 0, -0.29, m.dark);
    for (const z of [-0.05, -0.34, -0.55]) s.C(0.058, 0.03, 0, 0, z, m.dark, 24);
  },
  // 5 Grenade launcher (revolving drum)
  (b, m, a) => {
    b.X([[-0.08, 0.03], [0.12, 0.03], [0.12, -0.03], [-0.08, -0.03]], 0.05, 0, m.dark);
    b.C(0.065, 0.14, 0, -0.005, -0.06, m.steel, 24);
    for (let i = 0; i < 6; i++) { const an = (i / 6) * Math.PI * 2 + 0.5; const f = b.B(0.014, 0.014, 0.125, Math.cos(an) * 0.063, -0.005 + Math.sin(an) * 0.063, -0.06, m.dark, 0.003); f.rotation.z = an; b.C(0.016, 0.003, Math.cos(an) * 0.038, -0.005 + Math.sin(an) * 0.038, -0.131, m.black, 12); }
    b.T(0.066, 0.004, 0, -0.005, -0.11, a);
    b.C(0.03, 0.28, 0, 0.012, -0.27, m.dark, 20); b.C(0.036, 0.04, 0, 0.012, -0.4, m.steel, 20); b.C(0.024, 0.004, 0, 0.012, -0.421, m.black, 16);
    b.X([[0.2, -0.018], [0.245, -0.018], [0.238, -0.125], [0.205, -0.125]], 0.03, 0, m.poly, 0.005);
    b.B(0.02, 0.04, 0.012, 0, 0.055, -0.12, m.steel, 0.003);
    for (const x of [-0.02, 0.02]) b.C(0.006, 0.22, x, 0.0, 0.18, m.steel, 8);
    b.B(0.06, 0.1, 0.016, 0, -0.02, 0.29, m.poly, 0.006);
    grip(b, m);
  },
  // 6 Rocket launcher
  (b, m, a) => {
    b.C(0.06, 0.86, 0, 0.04, -0.2, m.olive, 24);
    b.C(0.07, 0.06, 0, 0.04, -0.62, m.dark, 24); b.C(0.05, 0.004, 0, 0.04, -0.651, m.black, 20);
    b.C(0.072, 0.12, 0, 0.04, 0.26, m.dark, 24, 0.052);
    b.T(0.061, 0.006, 0, 0.04, -0.5, a); b.T(0.061, 0.006, 0, 0.04, 0.12, a);
    b.B(0.032, 0.05, 0.12, -0.078, 0.085, -0.15, m.dark, 0.006); b.B(0.03, 0.02, 0.04, -0.055, 0.07, -0.15, m.dark, 0.004);
    b.C(0.013, 0.004, -0.078, 0.088, -0.212, m.glass); b.C(0.013, 0.004, -0.078, 0.088, -0.088, glowMat(0xff4020));
    b.B(0.05, 0.07, 0.16, 0, -0.03, 0.08, m.poly, 0.01);
    b.B(0.002, 0.03, 0.08, 0.061, 0.04, -0.3, m.yellow, 0.001);
    grip(b, m, 0.04);
    b.X([[0.22, -0.015], [0.26, -0.015], [0.255, -0.11], [0.225, -0.11]], 0.03, 0, m.poly, 0.005);
  },
  // 7 Storm blaster (rapid plasma)
  (b, m, a, gl) => {
    b.X([[-0.08, 0.05], [0.22, 0.05], [0.25, 0.02], [0.25, -0.03], [-0.08, -0.03]], 0.07, 0, m.steel, 0.006);
    for (const [x, y] of [[-0.02, 0.02], [0.02, 0.02], [0, -0.014]]) b.C(0.011, 0.3, x, y, -0.39, m.dark, 12);
    for (let i = 0; i < 5; i++) b.T(0.042, 0.006, 0, 0.008, -0.29 - i * 0.04, a);
    b.C(0.05, 0.03, 0, 0.008, -0.53, m.dark, 20);
    for (let i = 0; i < 7; i++) b.B(0.072, 0.02, 0.006, 0, 0.06, -0.01 - i * 0.03, m.dark, 0.002);
    b.C(0.022, 0.15, 0, -0.055, -0.13, gl, 16); b.C(0.025, 0.012, 0, -0.055, -0.05, m.dark, 16); b.C(0.025, 0.012, 0, -0.055, -0.21, m.dark, 16);
    grip(b, m, 0.04);
    b.X([[-0.08, 0.04], [-0.26, 0.03], [-0.27, -0.08], [-0.22, -0.08], [-0.1, -0.03]], 0.044, 0, m.poly, 0.006);
  },
  // 8 Rail lance
  (b, m, a, gl) => {
    b.X([[-0.12, 0.045], [0.2, 0.045], [0.2, -0.035], [-0.12, -0.035]], 0.06, 0, m.dark, 0.005);
    b.B(0.042, 0.012, 0.63, 0, 0.032, -0.49, m.steel, 0.003); b.B(0.042, 0.012, 0.63, 0, -0.022, -0.49, m.steel, 0.003);
    for (let i = 0; i < 6; i++) b.T(0.033, 0.007, 0, 0.005, -0.26 - i * 0.09, a);
    b.B(0.008, 0.008, 0.6, 0, 0.005, -0.49, gl, 0.002);
    b.B(0.052, 0.075, 0.022, 0, 0.005, -0.81, m.steel, 0.005);
    for (const x of [-0.042, 0.042]) { b.C(0.014, 0.12, x, 0.0, -0.02, m.glass, 14); b.C(0.008, 0.11, x, 0.0, -0.02, gl, 10); }
    b.C(0.018, 0.17, 0, 0.088, -0.06, m.dark, 18); b.C(0.022, 0.03, 0, 0.088, -0.15, m.dark, 18); b.C(0.017, 0.003, 0, 0.088, -0.166, m.glass, 16);
    b.B(0.012, 0.025, 0.02, 0, 0.06, -0.02, m.dark, 0.003); b.B(0.012, 0.025, 0.02, 0, 0.06, -0.11, m.dark, 0.003);
    b.X([[-0.12, 0.03], [-0.34, 0.022], [-0.352, -0.085], [-0.3, -0.085], [-0.16, -0.03], [-0.12, -0.035]], 0.04, 0, m.poly, 0.006);
    grip(b, m);
  },
  // 9 Nova cannon
  (b, m, a, gl) => {
    b.X([[-0.1, 0.07], [0.18, 0.08], [0.26, 0.05], [0.26, -0.06], [0.1, -0.08], [-0.1, -0.06]], 0.14, 0, m.steel, 0.01);
    b.S(0.066, 0, 0.12, -0.06, m.glass); const core = b.S(0.036, 0, 0.12, -0.06, gl); core.name = 'novaCore';
    b.TS(0.07, 0.007, 0, 0.12, -0.06, m.dark, Math.PI * 2); b.T(0.07, 0.007, 0, 0.12, -0.06, m.dark);
    for (let i = 0; i < 3; i++) { const an = (i / 3) * Math.PI * 2 + Math.PI / 2; b.B(0.02, 0.02, 0.17, Math.cos(an) * 0.055, Math.sin(an) * 0.055, -0.34, m.dark, 0.005); }
    b.C(0.032, 0.05, 0, 0, -0.29, a, 20); b.C(0.02, 0.004, 0, 0, -0.316, gl, 16);
    for (let i = 0; i < 4; i++) b.B(0.144, 0.008, 0.06, 0, -0.03 + i * 0.022, 0.0, m.dark, 0.002);
    grip(b, m, 0.042);
    b.X([[0.2, -0.07], [0.24, -0.07], [0.235, -0.16], [0.205, -0.16]], 0.032, 0, m.poly, 0.005);
  },
];

// merge a group's parts into one mesh per material (a gun has dozens of parts; this keeps draw calls low).
// Named parts (the spinning barrels, the nova core) and sub-groups stay separate.
function mergeGroup(g) {
  const by = new Map();
  for (const o of [...g.children]) {
    if (!o.isMesh) { if (o.isGroup) mergeGroup(o); continue; }
    if (o.name) continue;
    o.updateMatrix();
    let geo = o.geometry.clone().applyMatrix4(o.matrix); if (geo.index) { const n = geo.toNonIndexed(); geo.dispose(); geo = n; }
    if (!by.has(o.material)) by.set(o.material, []);
    by.get(o.material).push(geo); g.remove(o); o.geometry.dispose();
  }
  for (const [mat, list] of by) {
    const n = list.reduce((t, x) => t + x.attributes.position.count, 0), out = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const arr = new Float32Array(n * size); let off = 0;
      for (const x of list) { const at = x.attributes[name]; if (at) arr.set(at.array, off); off += x.attributes.position.count * size; }
      out.setAttribute(name, new THREE.BufferAttribute(arr, size));
    }
    list.forEach((x) => x.dispose());
    out.computeBoundingSphere();
    const mesh = new THREE.Mesh(out, mat); mesh.castShadow = true; g.add(mesh);
  }
}
const cache = [];
export function gunModel(w) {
  if (!cache[w]) {
    const m = mats(), g = new THREE.Group(), b = builder(g); b.group = g;
    BUILD[w](b, m, accentMat(ACCENTS[w]), glowMat(ACCENTS[w]));
    mergeGroup(g);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    cache[w] = g;
  }
  return cache[w].clone();
}
