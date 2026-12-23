// Weapon models, built from shaped parts: extruded side profiles, rounded boxes, cylinders and rings,
// with metal, polymer, wood and leather surfaces that pick up the scene's reflections.
// Every gun points down -z, with the trigger near the origin. Units are metres.
// Moving parts are named groups: 'spinner' (rotary barrels), 'pump' (shotgun fore-end), 'drum'
// (grenade cylinder), 'tip' (the rocket waiting in the tube), 'novaCore'.
import * as THREE from '../lib/three.module.min.js?v=202612231825';
import { RoundedBoxGeometry } from '../lib/addons/geometries/RoundedBoxGeometry.js?v=202612231825';

const ACCENTS = [0x29e0ff, 0xd08a3a, 0xd08a3a, 0xffc040, 0xff9a2a, 0x7aff5a, 0xff5a2a, 0xffd23a, 0x29e0ff, 0x7aff5a];
// where the muzzle is on each gun: [z, y]
export const MUZZLE = [[-0.27, 0.03], [-0.64, 0.017], [-0.6, 0.012], [-0.64, 0.012], [-0.69, 0], [-0.43, 0.012], [-0.74, 0.04], [-0.56, 0.008], [-0.83, 0.005], [-0.43, 0.0]];
// where the left hand holds each gun: [z, y of the axis it wraps round, radius]
const LEFT = [[0.05, -0.085, 0.034], [-0.32, -0.013, 0.031], [-0.3, -0.006, 0.04], [-0.27, 0.005, 0.033], [-0.02, 0, 0.074], [-0.3, 0.012, 0.034], [-0.3, 0.04, 0.064], [-0.37, 0.008, 0.05], [-0.36, 0.005, 0.042], [-0.17, -0.02, 0.075]];

function canvasTex(size, draw, srgb = false) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
let M = null;
function mats() {
  if (M) return M;
  // fine noise for roughness and surface texture, with scratches and streaks for wear
  const noise = canvasTex(256, (g, s) => {
    g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 16000; i++) { const v = 140 + Math.random() * 115 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * s, Math.random() * s, 1, 1); }
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '70,70,70' : '235,235,235'},.5)`; g.lineWidth = 1; g.beginPath(); const x = Math.random() * s, y = Math.random() * s, a = Math.random() * 6.3, l = 4 + Math.random() * 30; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  });
  const wood = canvasTex(256, (g, s) => {
    g.fillStyle = '#6b4226'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) { g.fillStyle = `rgba(${60 + Math.random() * 40 | 0},${30 + Math.random() * 20 | 0},10,${0.2 + Math.random() * 0.3})`; g.fillRect(0, y + Math.sin(y * 0.15) * 3, s, 1); }
    for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(40,20,8,.35)'; g.beginPath(); g.ellipse(Math.random() * s, Math.random() * s, 10 + Math.random() * 20, 3 + Math.random() * 4, 0, 0, 7); g.stroke(); }
  }, true);
  const knurl = canvasTex(64, (g, s) => { g.fillStyle = '#909090'; g.fillRect(0, 0, s, s); g.fillStyle = '#d0d0d0'; for (let y = 0; y < s; y += 4) for (let x = (y / 4) % 2 * 2; x < s; x += 4) g.fillRect(x, y, 2, 2); });
  knurl.repeat.set(4, 4);
  const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, roughnessMap: noise, bumpMap: noise, bumpScale: 0.15, envMapIntensity: 0.9, ...extra });
  M = {
    steel: std(0x6a6e74, 0.9, 0.38), dark: std(0x26282c, 0.8, 0.5), poly: std(0x2a2c30, 0.05, 0.75, { bumpScale: 0.4 }), olive: std(0x4a5232, 0.25, 0.65),
    grip: std(0x232427, 0.05, 0.9, { bumpMap: knurl, bumpScale: 1.2 }), blued: std(0x1c2430, 0.95, 0.3),
    wood: new THREE.MeshStandardMaterial({ map: wood, metalness: 0, roughness: 0.55, bumpMap: wood, bumpScale: 0.3 }), brass: std(0xc8a050, 1, 0.3),
    red: std(0xa82a1e, 0.1, 0.6), yellow: std(0xd6a420, 0.2, 0.6), warhead: std(0x5a6040, 0.4, 0.5),
    glass: new THREE.MeshStandardMaterial({ color: 0x9ad8ff, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.35 }),
    lens: new THREE.MeshStandardMaterial({ color: 0x203040, metalness: 0.5, roughness: 0.05, emissive: 0x081420 }),
    black: new THREE.MeshBasicMaterial({ color: 0x050505 }),
    leather: std(0x16120f, 0.05, 0.8, { bumpScale: 0.5, envMapIntensity: 0.4 }), pad: std(0x2a2622, 0.05, 0.7, { envMapIntensity: 0.4 }),
  };
  return M;
}
const accentMat = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.4 });
const glowMat = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.4) });

function builder(g) {
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  const b = {
    group: g,
    // rounded box (rx tilts it forward/back)
    B: (w, h, d, x, y, z, mat, r = 0.004, rx = 0) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), mat, x, y, z, rx),
    // cylinder along z; rBack is the radius at the back (+z), rFront at the front (-z)
    C: (rBack, len, x, y, z, mat, seg = 18, rFront = rBack) => add(new THREE.CylinderGeometry(rBack, rFront, len, seg), mat, x, y, z, Math.PI / 2),
    // cylinder along x (pins and screws)
    CX: (r, len, x, y, z, mat, seg = 10) => add(new THREE.CylinderGeometry(r, r, len, seg), mat, x, y, z, 0, 0, Math.PI / 2),
    // cylinder standing up (along y)
    CY: (r, len, x, y, z, mat, seg = 12) => add(new THREE.CylinderGeometry(r, r, len, seg), mat, x, y, z),
    // ring round the z axis
    T: (r, tube, x, y, z, mat, arc = Math.PI * 2, rz = 0) => add(new THREE.TorusGeometry(r, tube, 8, 24, arc), mat, x, y, z, 0, 0, rz),
    // ring standing in the y-z plane (a handle or a trigger guard)
    TS: (r, tube, x, y, z, mat, arc, rot = 0) => add(new THREE.TorusGeometry(r, tube, 6, 16, arc), mat, x, y, z, rot, Math.PI / 2, 0),
    // side profile: [forward, up] points, extruded sideways to a thickness
    X: (pts, thick, x, mat, bevel = 0.003) => {
      const s = new THREE.Shape(); pts.forEach(([u, v], i) => (i ? s.lineTo(u, v) : s.moveTo(u, v)));
      const geo = new THREE.ExtrudeGeometry(s, { depth: thick - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
      geo.translate(0, 0, -(thick - bevel * 2) / 2); geo.rotateY(Math.PI / 2);   // shape forward -> world -z, depth -> world x
      return add(geo, mat, x, 0, 0);
    },
    S: (r, x, y, z, mat) => add(new THREE.SphereGeometry(r, 20, 14), mat, x, y, z),
    // a named sub-assembly that can move on its own
    part: (name, x = 0, y = 0, z = 0) => { const sg = new THREE.Group(); sg.name = name; sg.position.set(x, y, z); g.add(sg); return builder(sg); },
  };
  return b;
}
// pistol grip with a trigger and guard; the grip slants back at the bottom
function grip(b, m, thick = 0.036, mat = m.grip) {
  b.X([[0.005, -0.015], [-0.045, -0.015], [-0.075, -0.125], [-0.03, -0.13], [-0.012, -0.11], [-0.004, -0.06]], thick, 0, mat, 0.006);
  b.TS(0.024, 0.0035, 0, -0.032, -0.03, m.dark, Math.PI, Math.PI);   // trigger guard
  b.X([[0.006, -0.012], [0.0, -0.012], [-0.006, -0.04], [0.0, -0.042]], 0.007, 0, m.steel, 0.001);   // curved trigger
  b.CX(0.003, thick + 0.004, 0, -0.008, 0.002, m.steel);                 // trigger pin
}
// accessory rail with cross slots, from z0 (front) to z1 (back)
function rail(b, m, z0, z1, y, w = 0.022) {
  b.B(w, 0.006, z1 - z0, 0, y, (z0 + z1) / 2, m.dark, 0.0015);
  for (let z = z0 + 0.006; z < z1; z += 0.012) b.B(w + 0.002, 0.004, 0.006, 0, y + 0.004, z, m.dark, 0.001);
}
const screws = (b, m, pts, w) => { for (const [y, z] of pts) b.CX(0.0035, w + 0.002, 0, y, z, m.steel, 8); };

const BUILD = [
  // 0 Pulse pistol
  (b, m, a, gl) => {
    b.X([[-0.06, 0.0], [0.2, 0.0], [0.212, 0.012], [0.212, 0.05], [-0.045, 0.05], [-0.06, 0.035]], 0.042, 0, m.steel);
    b.X([[-0.05, 0], [0.17, 0], [0.17, -0.022], [0.045, -0.022], [0.025, -0.03], [-0.05, -0.02]], 0.038, 0, m.poly);
    grip(b, m, 0.04);
    for (let i = 0; i < 7; i++) b.B(0.044, 0.032, 0.0025, 0, 0.028, 0.045 - i * 0.0065, m.dark, 0.001);   // grip serrations on the slide
    for (const x of [-0.0215, 0.0215]) b.B(0.002, 0.012, 0.1, x, 0.026, -0.085, gl, 0.001);                // energy windows
    b.C(0.013, 0.05, 0, 0.03, -0.235, m.dark); b.T(0.015, 0.003, 0, 0.03, -0.258, a); b.C(0.007, 0.004, 0, 0.03, -0.261, m.black);
    b.C(0.008, 0.07, 0, -0.012, -0.135, gl, 12);                                                           // power cell under the barrel
    b.B(0.03, 0.012, 0.01, 0, 0.057, 0.04, m.dark, 0.002); b.B(0.006, 0.012, 0.008, 0, 0.057, -0.19, m.dark, 0.002);
    b.B(0.004, 0.004, 0.002, 0, 0.061, -0.195, gl, 0.001); b.B(0.004, 0.004, 0.002, -0.009, 0.061, 0.035, gl, 0.001); b.B(0.004, 0.004, 0.002, 0.009, 0.061, 0.035, gl, 0.001);
    b.B(0.044, 0.01, 0.05, 0, -0.133, 0.053, m.dark, 0.003);                                               // magazine base
    b.B(0.006, 0.008, 0.02, 0.021, -0.006, -0.03, m.dark, 0.002);                                          // slide stop
    screws(b, m, [[-0.012, 0.02], [-0.012, -0.13]], 0.038);
  },
  // 1 Scattergun (pump action)
  (b, m, a) => {
    b.X([[-0.09, 0.035], [0.1, 0.035], [0.1, -0.03], [-0.02, -0.03], [-0.09, -0.02]], 0.052, 0, m.blued);
    b.B(0.004, 0.025, 0.07, 0.027, 0.012, -0.01, m.black, 0.001);                                          // ejection port
    b.B(0.002, 0.02, 0.05, 0.0265, 0.012, -0.012, m.steel, 0.001);                                         // bolt face showing through it
    b.C(0.017, 0.52, 0, 0.017, -0.36, m.blued); b.C(0.015, 0.44, 0, -0.016, -0.32, m.dark);
    b.C(0.019, 0.04, 0, 0.017, -0.6, m.dark); b.C(0.011, 0.004, 0, 0.017, -0.621, m.black);                // muzzle
    for (let i = 0; i < 5; i++) b.B(0.03, 0.004, 0.012, 0, 0.034, -0.15 - i * 0.07, m.dark, 0.001);        // heat-shield ribs
    b.B(0.026, 0.006, 0.38, 0, 0.037, -0.33, m.dark, 0.002);
    b.B(0.03, 0.055, 0.02, 0, 0.0, -0.57, m.dark, 0.004); screws(b, m, [[0, -0.57]], 0.03);               // barrel clamp
    b.B(0.006, 0.008, 0.006, 0, 0.044, -0.6, m.brass, 0.002);                                              // bead sight
    const pump = b.part('pump');
    pump.C(0.029, 0.17, 0, -0.013, -0.32, m.poly, 20);
    for (let i = 0; i < 7; i++) pump.C(0.0298, 0.005, 0, -0.013, -0.25 - i * 0.024, m.dark, 20);
    pump.B(0.008, 0.008, 0.14, 0.03, -0.01, -0.2, m.steel, 0.002); pump.B(0.008, 0.008, 0.14, -0.03, -0.01, -0.2, m.steel, 0.002);   // action bars
    b.X([[-0.09, 0.03], [-0.12, 0.022], [-0.36, 0.018], [-0.372, -0.1], [-0.33, -0.104], [-0.16, -0.05], [-0.1, -0.062], [-0.09, -0.02]], 0.044, 0, m.poly, 0.006);
    b.B(0.046, 0.125, 0.012, 0, -0.04, 0.37, m.pad, 0.004);                                                // recoil pad
    b.TS(0.022, 0.0035, 0, -0.03, -0.0, m.dark, Math.PI, Math.PI); b.X([[0.006, -0.012], [0, -0.012], [-0.006, -0.038], [0, -0.04]], 0.007, 0, m.steel, 0.001);
    for (let i = 0; i < 5; i++) { b.C(0.0088, 0.05, 0.034, -0.0, 0.085 - i * 0.022, m.red, 10); b.C(0.0092, 0.012, 0.034, -0.0, 0.11 - i * 0.022 + 0.0, m.brass, 10); }   // side-saddle shells
    b.B(0.006, 0.03, 0.12, 0.027, 0.0, 0.085, m.dark, 0.002);
    b.B(0.053, 0.006, 0.05, 0, 0.034, 0.03, a, 0.002);
    b.CX(0.008, 0.02, -0.024, -0.075, 0.25, m.steel); b.T(0.012, 0.003, -0.034, -0.075, 0.25, m.steel);   // sling swivel
    screws(b, m, [[0.01, -0.05], [0.01, 0.06]], 0.052);
  },
  // 2 Twin scatter (double barrel)
  (b, m, a) => {
    for (const x of [-0.0185, 0.0185]) { b.C(0.018, 0.5, x, 0.012, -0.33, m.blued); b.C(0.0195, 0.015, x, 0.012, -0.575, m.dark); b.C(0.013, 0.003, x, 0.012, -0.583, m.black); }
    b.B(0.01, 0.006, 0.48, 0, 0.033, -0.33, m.dark, 0.002); b.B(0.006, 0.006, 0.006, 0, 0.038, -0.57, m.brass, 0.002);
    b.B(0.032, 0.008, 0.46, 0, -0.008, -0.33, m.dark, 0.002);                                              // lower rib
    b.X([[-0.1, 0.035], [0.08, 0.035], [0.085, 0.0], [0.08, -0.02], [-0.1, -0.03]], 0.062, 0, m.steel);
    for (const x of [-0.0315, 0.0315]) b.B(0.002, 0.04, 0.12, x, 0.003, -0.01, m.brass, 0.001);            // engraved side plates
    b.B(0.0635, 0.012, 0.11, 0, 0.012, -0.01, a, 0.003);
    b.CX(0.008, 0.066, 0, 0.0, -0.09, m.steel);                                                            // hinge pin
    b.X([[0.1, -0.006], [0.36, -0.006], [0.37, -0.028], [0.1, -0.042]], 0.05, 0, m.wood, 0.006);
    b.X([[-0.1, 0.03], [-0.14, 0.02], [-0.37, 0.012], [-0.38, -0.1], [-0.34, -0.104], [-0.17, -0.055], [-0.11, -0.07], [-0.1, -0.025]], 0.046, 0, m.wood, 0.007);
    b.B(0.048, 0.118, 0.01, 0, -0.045, 0.378, m.pad, 0.003);
    b.B(0.012, 0.008, 0.045, 0, 0.041, 0.06, m.steel, 0.003); b.B(0.02, 0.006, 0.012, 0, 0.046, 0.082, m.steel, 0.002);   // top lever
    b.TS(0.024, 0.0035, 0, -0.03, -0.005, m.dark, Math.PI, Math.PI); b.B(0.007, 0.024, 0.005, 0, -0.026, 0.0, m.steel, 0.002); b.B(0.007, 0.022, 0.005, 0, -0.026, -0.016, m.steel, 0.002);
  },
  // 3 Chain rifle (assault rifle)
  (b, m, a, gl) => {
    b.X([[-0.1, 0.04], [0.16, 0.04], [0.16, 0.0], [-0.1, 0.0]], 0.05, 0, m.dark);
    b.X([[-0.06, 0], [0.09, 0], [0.09, -0.035], [0.06, -0.042], [-0.06, -0.032]], 0.046, 0, m.poly);
    b.X([[0.16, 0.035], [0.42, 0.035], [0.42, -0.025], [0.16, -0.025]], 0.052, 0, m.poly, 0.005);
    for (let i = 0; i < 5; i++) for (const x of [-0.0265, 0.0265]) b.B(0.002, 0.012, 0.03, x, 0.006, -0.2 - i * 0.046, m.black, 0.001);   // handguard slots
    b.C(0.009, 0.14, 0, 0.012, -0.49, m.steel); b.C(0.015, 0.06, 0, 0.012, -0.585, m.dark);
    for (let i = 0; i < 3; i++) for (const x of [-0.016, 0.016]) b.B(0.004, 0.006, 0.008, x, 0.014, -0.57 - i * 0.014, m.black, 0.001);   // muzzle brake ports
    b.B(0.006, 0.03, 0.006, 0, 0.048, -0.4, m.dark, 0.002);                                                // front sight post
    rail(b, m, -0.42, 0.1, 0.044);
    b.B(0.032, 0.036, 0.065, 0, 0.069, -0.02, m.dark, 0.006); b.C(0.017, 0.01, 0, 0.069, -0.055, m.dark, 16); b.C(0.014, 0.002, 0, 0.069, -0.061, m.lens, 16);
    b.B(0.024, 0.024, 0.002, 0, 0.07, -0.053, m.glass, 0.001); b.B(0.003, 0.003, 0.001, 0, 0.07, 0.0, glowMat(0xff2020), 0.001);
    b.CX(0.006, 0.01, 0.019, 0.07, -0.02, m.dark, 8);                                                      // brightness knob
    // curved magazine with ribs
    b.X([[0.025, -0.03], [0.078, -0.03], [0.074, -0.09], [0.06, -0.165], [0.004, -0.155], [0.016, -0.09]], 0.032, 0, m.poly, 0.004);
    for (let i = 0; i < 4; i++) b.B(0.034, 0.004, 0.05, 0, -0.06 - i * 0.025, 0.04 - i * 0.004, m.dark, 0.001, -0.15);
    grip(b, m);
    b.C(0.011, 0.2, 0, 0.02, 0.18, m.dark);
    b.X([[-0.26, 0.035], [-0.33, 0.035], [-0.335, -0.09], [-0.3, -0.09], [-0.26, -0.01]], 0.04, 0, m.poly, 0.006);
    b.B(0.042, 0.124, 0.008, 0, -0.027, 0.334, m.pad, 0.003);
    const bolt = b.part('bolt'); bolt.B(0.012, 0.012, 0.03, 0.03, 0.03, 0.07, m.steel, 0.003);
    b.B(0.002, 0.02, 0.06, 0.0255, 0.02, 0.02, m.black, 0.001);                                            // ejection port
    b.B(0.0515, 0.006, 0.12, 0, 0.02, 0.0, a, 0.002);
    b.CX(0.006, 0.012, -0.028, 0.01, -0.02, m.steel); b.B(0.004, 0.012, 0.02, -0.028, 0.01, -0.02, m.dark, 0.001);   // selector
    screws(b, m, [[0.02, 0.12], [0.02, -0.08]], 0.05);
  },
  // 4 Rotary cannon (six spinning barrels)
  (b, m, a) => {
    b.C(0.07, 0.2, 0, 0, 0.0, m.dark, 24); b.T(0.071, 0.004, 0, 0, -0.1, a);
    for (let i = 0; i < 8; i++) { const an = (i / 8) * Math.PI * 2; b.CX(0.005, 0.01, Math.cos(an) * 0.071, Math.sin(an) * 0.071, 0.09, m.steel); }   // housing bolts
    b.B(0.11, 0.09, 0.14, 0, -0.07, 0.08, m.steel, 0.01);
    for (let i = 0; i < 5; i++) b.B(0.112, 0.004, 0.1, 0, -0.04 - i * 0.012, 0.08, m.dark, 0.001);         // motor vents
    b.TS(0.065, 0.008, 0, 0.065, 0.0, m.dark, Math.PI);
    b.B(0.09, 0.1, 0.13, 0.1, -0.07, 0.03, m.olive, 0.008); b.B(0.092, 0.012, 0.132, 0.1, -0.02, 0.03, m.dark, 0.003);   // ammo box
    // the belt: rounds running from the box up into the gun
    for (let i = 0; i < 9; i++) { const t = i / 8, x = 0.1 - t * 0.06, y = -0.015 + Math.sin(t * Math.PI) * 0.035, z = 0.03 - t * 0.07; b.CY(0.0055, 0.028, x, y, z, m.brass, 8); b.B(0.014, 0.004, 0.012, x, y - 0.01, z, m.dark, 0.001); }
    grip(b, m, 0.04);
    b.C(0.03, 0.06, 0, 0, 0.13, m.dark, 18, 0.05);                                                         // motor cap
    const sp = b.part('spinner', 0, 0, -0.12);
    for (let i = 0; i < 6; i++) { const an = (i / 6) * Math.PI * 2; sp.C(0.011, 0.56, Math.cos(an) * 0.04, Math.sin(an) * 0.04, -0.29, m.blued, 12); sp.C(0.0075, 0.004, Math.cos(an) * 0.04, Math.sin(an) * 0.04, -0.572, m.black, 10); }
    sp.C(0.012, 0.56, 0, 0, -0.29, m.dark);
    for (const z of [-0.05, -0.34, -0.55]) sp.C(0.058, 0.03, 0, 0, z, m.dark, 24);
  },
  // 5 Grenade launcher (revolving drum)
  (b, m, a) => {
    b.X([[-0.08, 0.03], [0.12, 0.03], [0.12, -0.03], [-0.08, -0.03]], 0.05, 0, m.dark);
    const drum = b.part('drum', 0, -0.005, -0.06);
    drum.C(0.065, 0.14, 0, 0, 0, m.steel, 24);
    for (let i = 0; i < 6; i++) { const an = (i / 6) * Math.PI * 2 + 0.5; const f = drum.B(0.014, 0.014, 0.125, Math.cos(an) * 0.063, Math.sin(an) * 0.063, 0, m.dark, 0.003); f.rotation.z = an; drum.C(0.016, 0.003, Math.cos(an) * 0.038, Math.sin(an) * 0.038, -0.071, m.black, 12); drum.C(0.012, 0.004, Math.cos(an) * 0.038, Math.sin(an) * 0.038, 0.071, m.brass, 12); }
    drum.T(0.066, 0.004, 0, 0, -0.05, a);
    b.C(0.03, 0.28, 0, 0.012, -0.27, m.dark, 20); b.C(0.036, 0.04, 0, 0.012, -0.4, m.steel, 20); b.C(0.024, 0.004, 0, 0.012, -0.421, m.black, 16);
    for (let i = 0; i < 4; i++) b.T(0.031, 0.003, 0, 0.012, -0.18 - i * 0.05, m.steel);
    b.X([[0.2, -0.018], [0.245, -0.018], [0.238, -0.125], [0.205, -0.125]], 0.03, 0, m.grip, 0.005);
    b.B(0.004, 0.035, 0.02, 0.012, 0.06, -0.14, m.steel, 0.001); b.B(0.004, 0.035, 0.02, -0.012, 0.06, -0.14, m.steel, 0.001);   // ladder sight
    for (let i = 0; i < 3; i++) b.B(0.028, 0.003, 0.003, 0, 0.05 + i * 0.01, -0.14, m.steel, 0.001);
    for (const x of [-0.02, 0.02]) b.C(0.006, 0.22, x, 0.0, 0.18, m.steel, 8);
    b.B(0.06, 0.1, 0.016, 0, -0.02, 0.29, m.pad, 0.006);
    grip(b, m);
  },
  // 6 Rocket launcher
  (b, m, a) => {
    b.C(0.06, 0.86, 0, 0.04, -0.2, m.olive, 24);
    b.C(0.07, 0.06, 0, 0.04, -0.62, m.dark, 24); b.C(0.05, 0.004, 0, 0.04, -0.651, m.black, 20);
    b.C(0.072, 0.12, 0, 0.04, 0.26, m.dark, 24, 0.052);
    b.T(0.061, 0.006, 0, 0.04, -0.5, a); b.T(0.061, 0.006, 0, 0.04, 0.12, a);
    for (const z of [-0.36, -0.1]) b.T(0.0615, 0.004, 0, 0.04, z, m.dark);                                 // straps
    b.B(0.032, 0.05, 0.12, -0.078, 0.085, -0.15, m.dark, 0.006); b.B(0.03, 0.02, 0.04, -0.055, 0.07, -0.15, m.dark, 0.004);
    b.C(0.013, 0.004, -0.078, 0.088, -0.212, m.lens); b.C(0.013, 0.004, -0.078, 0.088, -0.088, glowMat(0xff4020));
    b.CX(0.008, 0.012, -0.1, 0.085, -0.15, m.dark);                                                        // range knob
    b.B(0.05, 0.07, 0.16, 0, -0.03, 0.08, m.poly, 0.01);
    b.B(0.002, 0.03, 0.08, 0.061, 0.04, -0.3, m.yellow, 0.001); b.B(0.002, 0.012, 0.05, 0.061, 0.06, 0.0, m.red, 0.001);
    grip(b, m, 0.04);
    b.X([[0.22, -0.015], [0.26, -0.015], [0.255, -0.11], [0.225, -0.11]], 0.03, 0, m.grip, 0.005);
    b.B(0.05, 0.025, 0.12, 0, 0.003, 0.2, m.pad, 0.008);                                                   // shoulder pad
    const tip = b.part('tip');                                                                             // the rocket waiting in the tube
    tip.C(0.044, 0.1, 0, 0.04, -0.69, m.warhead, 16, 0.006); tip.C(0.045, 0.02, 0, 0.04, -0.64, m.red, 16);
  },
  // 7 Storm blaster (rapid plasma)
  (b, m, a, gl) => {
    b.X([[-0.08, 0.05], [0.22, 0.05], [0.25, 0.02], [0.25, -0.03], [-0.08, -0.03]], 0.07, 0, m.steel, 0.006);
    for (const [x, y] of [[-0.02, 0.02], [0.02, 0.02], [0, -0.014]]) { b.C(0.011, 0.3, x, y, -0.39, m.blued, 12); b.C(0.006, 0.004, x, y, -0.541, gl, 10); }
    for (let i = 0; i < 5; i++) b.T(0.042, 0.006, 0, 0.008, -0.29 - i * 0.04, a);
    b.C(0.05, 0.03, 0, 0.008, -0.53, m.dark, 20);
    for (let i = 0; i < 7; i++) b.B(0.072, 0.02, 0.006, 0, 0.06, -0.01 - i * 0.03, m.dark, 0.002);         // cooling fins
    b.C(0.022, 0.15, 0, -0.055, -0.13, gl, 16); b.C(0.025, 0.012, 0, -0.055, -0.05, m.dark, 16); b.C(0.025, 0.012, 0, -0.055, -0.21, m.dark, 16);
    for (let i = 0; i < 4; i++) b.B(0.004, 0.044, 0.004, Math.cos(i * 1.57) * 0.024, -0.055 + Math.sin(i * 1.57) * 0.024, -0.13, m.dark, 0.001);   // cage over the cell
    rail(b, m, -0.2, 0.15, 0.075, 0.03);
    b.B(0.074, 0.03, 0.08, 0, 0.01, 0.05, m.dark, 0.004);
    for (let i = 0; i < 3; i++) b.B(0.002, 0.006, 0.006, 0.037, 0.02, 0.03 + i * 0.012, gl, 0.001);        // charge lights
    grip(b, m, 0.04);
    b.X([[-0.08, 0.04], [-0.26, 0.03], [-0.27, -0.08], [-0.22, -0.08], [-0.1, -0.03]], 0.044, 0, m.poly, 0.006);
    screws(b, m, [[0.0, -0.04], [0.0, 0.18], [0.035, 0.18]], 0.07);
  },
  // 8 Rail lance
  (b, m, a, gl) => {
    b.X([[-0.12, 0.045], [0.2, 0.045], [0.2, -0.035], [-0.12, -0.035]], 0.06, 0, m.dark, 0.005);
    b.B(0.042, 0.012, 0.63, 0, 0.032, -0.49, m.steel, 0.003); b.B(0.042, 0.012, 0.63, 0, -0.022, -0.49, m.steel, 0.003);
    for (let i = 0; i < 6; i++) { b.T(0.033, 0.007, 0, 0.005, -0.26 - i * 0.09, a); b.B(0.05, 0.068, 0.01, 0, 0.005, -0.215 - i * 0.09, m.dark, 0.002); }
    b.B(0.008, 0.008, 0.6, 0, 0.005, -0.49, gl, 0.002);
    b.B(0.052, 0.075, 0.022, 0, 0.005, -0.81, m.steel, 0.005);
    for (const x of [-0.042, 0.042]) { b.C(0.014, 0.12, x, 0.0, -0.02, m.glass, 14); b.C(0.008, 0.11, x, 0.0, -0.02, gl, 10); b.C(0.016, 0.012, x, 0, -0.085, m.steel, 14); b.C(0.016, 0.012, x, 0, 0.045, m.steel, 14); }
    // scope
    b.C(0.018, 0.17, 0, 0.088, -0.06, m.dark, 18); b.C(0.022, 0.03, 0, 0.088, -0.15, m.dark, 18); b.C(0.017, 0.003, 0, 0.088, -0.166, m.lens, 16);
    b.C(0.02, 0.025, 0, 0.088, 0.03, m.dark, 18); b.C(0.015, 0.002, 0, 0.088, 0.043, m.lens, 16);
    b.CY(0.008, 0.012, 0, 0.11, -0.06, m.dark, 12); b.CX(0.008, 0.012, 0.022, 0.088, -0.06, m.dark, 12);   // turrets
    b.B(0.012, 0.025, 0.02, 0, 0.06, -0.02, m.dark, 0.003); b.B(0.012, 0.025, 0.02, 0, 0.06, -0.11, m.dark, 0.003);
    b.X([[-0.12, 0.03], [-0.34, 0.022], [-0.352, -0.085], [-0.3, -0.085], [-0.16, -0.03], [-0.12, -0.035]], 0.04, 0, m.poly, 0.006);
    b.B(0.042, 0.11, 0.008, 0, -0.03, 0.352, m.pad, 0.003);
    b.B(0.03, 0.012, 0.08, 0, 0.032, 0.25, m.pad, 0.004);                                                  // cheek rest
    grip(b, m);
    screws(b, m, [[0.02, 0.1], [0.02, -0.08], [-0.02, 0.1]], 0.06);
  },
  // 9 Nova cannon
  (b, m, a, gl) => {
    b.X([[-0.1, 0.07], [0.18, 0.08], [0.26, 0.05], [0.26, -0.06], [0.1, -0.08], [-0.1, -0.06]], 0.14, 0, m.steel, 0.01);
    b.S(0.066, 0, 0.12, -0.06, m.glass); const core = b.S(0.036, 0, 0.12, -0.06, gl); core.name = 'novaCore';
    b.TS(0.07, 0.007, 0, 0.12, -0.06, m.dark, Math.PI * 2); b.T(0.07, 0.007, 0, 0.12, -0.06, m.dark);
    for (let i = 0; i < 3; i++) { const an = (i / 3) * Math.PI * 2 + Math.PI / 2; b.B(0.02, 0.02, 0.17, Math.cos(an) * 0.055, Math.sin(an) * 0.055, -0.34, m.dark, 0.005); b.B(0.006, 0.006, 0.14, Math.cos(an) * 0.045, Math.sin(an) * 0.045, -0.34, gl, 0.002); }
    b.C(0.032, 0.05, 0, 0, -0.29, a, 20); b.C(0.02, 0.004, 0, 0, -0.316, gl, 16);
    for (let i = 0; i < 4; i++) b.B(0.144, 0.008, 0.06, 0, -0.03 + i * 0.022, 0.0, m.dark, 0.002);
    for (const x of [-0.072, 0.072]) { b.B(0.004, 0.06, 0.12, x, 0.0, 0.1, m.dark, 0.002); for (let i = 0; i < 3; i++) b.B(0.002, 0.008, 0.008, x * 1.03, 0.03 - i * 0.015, 0.14, gl, 0.001); }
    for (let i = 0; i < 5; i++) b.CX(0.004, 0.146, 0, -0.04, 0.2 - i * 0.02, m.dark, 8);                  // heat sink rods
    grip(b, m, 0.042);
    b.X([[0.2, -0.07], [0.24, -0.07], [0.235, -0.16], [0.205, -0.16]], 0.032, 0, m.grip, 0.005);
  },
];

// merge a group's parts into one mesh per material (a gun has dozens of parts; this keeps draw calls low).
// Named parts (the moving bits) and sub-groups stay separate.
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
    const m = mats(), g = new THREE.Group(), b = builder(g);
    BUILD[w](b, m, accentMat(ACCENTS[w]), glowMat(ACCENTS[w]));
    mergeGroup(g);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    cache[w] = g;
  }
  return cache[w].clone();
}

// ---------------------------------------------------------------- first-person hands
// gloved hands and sleeves in the player's colour: the right hand on the grip, the left round the fore-end
function limb(b, from, to, r0, r1, mat) {
  const a = new THREE.Vector3(...from), c = new THREE.Vector3(...to), d = c.clone().sub(a), len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 14), mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  b.group.add(m); return m;
}
export function handsModel(w, color) {
  const m = mats(), sleeve = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.35), roughness: 0.95, metalness: 0, envMapIntensity: 0.3 });
  const right = new THREE.Group(), left = new THREE.Group(), R = builder(right), L = builder(left);
  // right hand: palm behind the grip, three fingers wrapped round it, the index finger along the guard, the thumb over the top
  const hand = R.part('rhand', 0, -0.07, 0.045); hand.group.rotation.x = -0.26;
  hand.B(0.052, 0.09, 0.034, 0.002, 0.0, 0.03, m.leather, 0.012);
  for (const y of [-0.004, -0.026, -0.048]) { const f = hand.T(0.027, 0.0095, 0, y, 0.004, m.leather, Math.PI * 1.05); f.rotation.set(-Math.PI / 2, 0, -0.05); }
  hand.B(0.03, 0.012, 0.012, 0.022, -0.026, 0.02, m.pad, 0.005);                                          // knuckle pad
  R.C(0.0085, 0.05, 0.021, -0.012, -0.018, m.leather, 10);                                               // index finger along the frame
  R.C(0.0092, 0.05, -0.024, -0.004, 0.012, m.leather, 10);                                               // thumb
  limb(R, [0.004, -0.115, 0.075], [0.05, -0.24, 0.32], 0.03, 0.034, m.leather);
  limb(R, [0.04, -0.21, 0.26], [0.11, -0.38, 0.66], 0.044, 0.05, sleeve);
  R.T(0.036, 0.006, 0.042, -0.215, 0.27, m.black).lookAt(new THREE.Vector3(0.11, -0.38, 0.66));        // cuff
  // left hand: palm under the fore-end, fingers curled over the far side, thumb along the near side
  const [z, y, r] = LEFT[w];
  L.B(0.05, 0.024, 0.075, -0.012, y - r - 0.006, z + 0.005, m.leather, 0.01);
  for (let i = 0; i < 4; i++) L.T(r + 0.007, 0.0095, 0, y, z - 0.026 + i * 0.018, m.leather, Math.PI / 2 + 0.7, -Math.PI / 2 - 0.15);
  L.C(0.0095, 0.06, -(r + 0.005), y - 0.002, z + 0.008, m.leather, 10);
  L.B(0.03, 0.014, 0.014, -(r * 0.7), y - r - 0.002, z + 0.04, m.pad, 0.006);                               // knuckles under the palm
  const wr = [-0.1, y - r - 0.06, z + 0.1], el = [-0.75, y - 0.55, z + 0.5];
  limb(L, [-0.015, y - r - 0.01, z + 0.03], wr, 0.032, 0.04, m.leather);                                  // wrist
  limb(L, [wr[0] + 0.02, wr[1] + 0.02, wr[2] - 0.02], el, 0.052, 0.07, sleeve);                            // forearm, off to the lower left
  L.T(0.05, 0.01, wr[0] + 0.03, wr[1] + 0.012, wr[2] - 0.02, m.black).lookAt(new THREE.Vector3(...el));
  for (const g of [right, left]) g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return { right, left };
}
