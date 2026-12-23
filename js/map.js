// Map loading, collision and rays. The current map's data lives in the arrays below; they are
// emptied and refilled in place when the map changes, so other modules can keep their imports.
import * as THREE from '../lib/three.module.min.js?v=202612231727';
import { TEX } from './textures.js?v=202612231727';
import { MAP_DEFS } from './maps.js?v=202612231727';

export const BOXES = [], PADS = [], SPAWNS = [], PICKUPS = [], NODES = [], LINKS = [];
export const HAZ = { lava: [], water: [], ice: [], avoid: [], killY: -20, fall: false };
export const MAP = { id: null, name: '' };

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
const inRect = (r, x, z) => x > r[0] && x < r[2] && z > r[1] && z < r[3];
export const onIce = (p) => HAZ.ice.some((r) => inRect(r, p.x, p.z)) && p.y < 0.3;
export const inAvoid = (p) => HAZ.avoid.some((r) => inRect(r, p.x, p.z));
export const lavaAt = (p) => HAZ.lava.some((l) => p.x > l.x0 && p.x < l.x1 && p.z > l.z0 && p.z < l.z1 && p.y < l.y);
export const waterAt = (p) => HAZ.water.some((w) => p.x > w.x0 && p.x < w.x1 && p.z > w.z0 && p.z < w.z1 && p.y < w.y);

// ================================================================= materials (built once)
export const MATS = {};
const GLOW = { lava: true, core: true, lamp: true };
function texture(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  draw(c.getContext('2d'), 128);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function materials() {
  if (MATS.floor) return;
  for (const k in TEX) {
    const t = texture(TEX[k]);
    MATS[k] = GLOW[k] ? new THREE.MeshBasicMaterial({ map: t })
      : new THREE.MeshLambertMaterial({ map: t, bumpMap: t, bumpScale: k === 'snow' || k === 'ice' ? 0.6 : 1.5, vertexColors: true });
  }
  MATS.lava.color.setScalar(1.6); MATS.core.color.setScalar(1.5); MATS.lamp.color.setScalar(3);   // bright enough to bloom
}

// one merged mesh per material keeps draw calls (and shadow passes) cheap. Vertex colours darken the
// bottoms of walls a little, a cheap stand-in for ambient occlusion.
function merged(list, mat, k) {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  for (const [x0, y0, z0, x1, y1, z1] of list) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, g = new THREE.BoxGeometry(w, h, d), base = pos.length / 3;
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      const px = P.getX(i) + x0 + w / 2, py = P.getY(i) + y0 + h / 2, pz = P.getZ(i) + z0 + d / 2, nx = N.getX(i), ny = N.getY(i);
      pos.push(px, py, pz); nor.push(nx, ny, N.getZ(i));
      const [u, v] = Math.abs(nx) > 0.5 ? [pz, py] : Math.abs(ny) > 0.5 ? [px, pz] : [px, py];
      uv.push(u / 2, v / 2);
      let c = 1;
      if (Math.abs(ny) < 0.5 && h > 0.8 && py - y0 < 0.01) c = 1 - 0.5 * Math.min(1, 2 / h);
      else if (ny < -0.5) c = 0.7;
      col.push(c, c, c);
    }
    for (const i of g.index.array) idx.push(i + base);
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, mat); m.castShadow = !GLOW[k]; m.receiveShadow = !GLOW[k];
  return m;
}

// ================================================================= skies, painted on a canvas
function paintSky(kind) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
  const g = c.getContext('2d'), W = 2048, H = 1024;
  const grad = (stops) => { const gr = g.createLinearGradient(0, 0, 0, H); for (const [p, col] of stops) gr.addColorStop(p, col); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  const stars = (n, h) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.9})`; const s = Math.random() < 0.05 ? 2 : 1; g.fillRect(Math.random() * W, Math.random() * h, s, s); } };
  // a soft blob, drawn again across the seam so the sky wraps cleanly; it fades to its own colour, not to black
  const blob = (x, y, rx, ry, col) => { const end = col.replace(/[\d.]+\)$/, '0)'); for (const ox of [0, -W, W]) { g.save(); g.translate(x + ox, y); g.scale(1, ry / rx); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, col); gr.addColorStop(1, end); g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore(); } };
  if (kind === 'dusk') {
    grad([[0, '#120a1c'], [0.36, '#4a2238'], [0.47, '#c2583a'], [0.5, '#ffb070'], [0.56, '#3a1e1a'], [1, '#120c0a']]);
    stars(600, 340);
    for (let i = 0; i < 120; i++) blob(Math.random() * W, 300 + Math.random() * 200, 60 + Math.random() * 200, 20 + Math.random() * 40, `rgba(${200 + Math.random() * 55 | 0},${110 + Math.random() * 60 | 0},90,.32)`);
    g.save(); g.translate(340, 240); g.fillStyle = '#d88a5a'; g.beginPath(); g.arc(0, 0, 80, 0, 7); g.fill();
    g.fillStyle = 'rgba(80,30,30,.5)'; for (let i = -72; i < 72; i += 22) g.fillRect(-80, i, 160, 8);
    g.strokeStyle = 'rgba(255,220,180,.75)'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, 160, 28, -0.3, 0, 7); g.stroke(); g.restore();
  } else if (kind === 'aurora') {
    grad([[0, '#02040c'], [0.35, '#081830'], [0.5, '#1a3050'], [0.53, '#2a3a50'], [1, '#05070c']]);
    stars(1400, 480);
    for (let band = 0; band < 3; band++) {   // ribbons of green and violet light
      const y0 = 140 + band * 70;
      for (let x = 0; x < W; x += 3) {
        const y = y0 + Math.sin(x * 0.004 + band) * 40 + Math.sin(x * 0.011 + band * 2) * 18, h = 90 + Math.sin(x * 0.007 + band) * 50;
        const gr = g.createLinearGradient(0, y - h, 0, y);
        gr.addColorStop(0, 'rgba(160,80,255,0)'); gr.addColorStop(0.5, band === 1 ? 'rgba(170,90,255,.10)' : 'rgba(60,255,160,.10)'); gr.addColorStop(1, 'rgba(80,255,170,.22)');
        g.fillStyle = gr; g.fillRect(x, y - h, 3, h);
      }
    }
    g.fillStyle = '#e8eef8'; g.beginPath(); g.arc(1500, 200, 46, 0, 7); g.fill(); blob(1500, 200, 160, 160, 'rgba(200,220,255,.18)');
    g.fillStyle = 'rgba(160,170,190,.5)'; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(1480 + Math.random() * 40, 180 + Math.random() * 40, 4 + Math.random() * 8, 0, 7); g.fill(); }
  } else {
    grad([[0, '#2a6ac8'], [0.38, '#6aa6e8'], [0.5, '#cfe4ff'], [0.52, '#e8f2ff'], [1, '#e8f2ff']]);
    blob(1600, 230, 220, 220, 'rgba(255,250,220,.55)'); g.fillStyle = '#fffdf0'; g.beginPath(); g.arc(1600, 230, 34, 0, 7); g.fill();
    for (let i = 0; i < 90; i++) { const x = Math.random() * W, y = 320 + Math.random() * 180, r = 50 + Math.random() * 140; for (let k = 0; k < 6; k++) blob(x + (Math.random() - 0.5) * r * 1.6, y + (Math.random() - 0.5) * r * 0.3, r * (0.5 + Math.random() * 0.5), r * 0.35, 'rgba(255,255,255,.2)'); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function cloudTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, r = 20 + Math.random() * 70;
    for (const [dx, dy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); gr.addColorStop(0, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
let shaftTex = null;
function shaftTexture() {
  if (shaftTex) return shaftTex;
  const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  shaftTex = new THREE.CanvasTexture(c); return shaftTex;
}

// ================================================================= loading a map
let current = null;
export function loadMap(id, scene, quality) {
  const def = MAP_DEFS[id] || MAP_DEFS.foundry;
  materials();
  if (current) {
    scene.remove(current.group);
    const keep = new Set(Object.values(MATS));
    current.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && !keep.has(o.material)) { if (o.material.map && o.material.map !== shaftTex) o.material.map.dispose(); o.material.dispose(); } });
  }
  for (const a of [BOXES, PADS, SPAWNS, PICKUPS, NODES, LINKS]) a.length = 0;
  Object.assign(HAZ, { lava: [], water: [], ice: [], avoid: [], killY: -20, fall: false });
  const DECOR = [], raw = [];
  const M = { boxes: BOXES, pads: PADS, spawns: raw, pickups: PICKUPS, nodes: NODES, links: LINKS, haz: HAZ,
    box: (x0, y0, z0, x1, y1, z1, m = 'metal') => BOXES.push([x0, y0, z0, x1, y1, z1, m]), deco: (x0, y0, z0, x1, y1, z1, m) => DECOR.push([x0, y0, z0, x1, y1, z1, m]) };
  const env = def.build(M);
  for (const [x, y, z] of raw) { const [cx, cz] = M.centre(x, z); SPAWNS.push({ x, y, z, yaw: Math.atan2(x - cx, z - cz) }); }
  MAP.id = MAP_DEFS[id] ? id : 'foundry'; MAP.name = def.name;

  const group = new THREE.Group(); scene.add(group);
  const by = {};
  for (const b of [...BOXES, ...DECOR]) (by[b[6]] ||= []).push(b);
  for (const k in by) group.add(merged(by[k], MATS[k], k));
  for (const w of HAZ.water) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w.x1 - w.x0, w.z1 - w.z0), new THREE.MeshLambertMaterial({ color: 0x2a7a8a, transparent: true, opacity: 0.55, emissive: 0x0a3038 }));
    m.rotation.x = -Math.PI / 2; m.position.set((w.x0 + w.x1) / 2, w.y, (w.z0 + w.z1) / 2); group.add(m);
  }
  for (const p of PADS) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.15, 0.14, 24), new THREE.MeshLambertMaterial({ color: 0x3a3e44 })); ring.position.set(p.x, 0.07, p.z); ring.receiveShadow = true; group.add(ring);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.16, 24), new THREE.MeshBasicMaterial({ color: 0x9ff6ff })); core.position.set(p.x, 0.08, p.z); group.add(core); p.mesh = core;
  }

  // ---- lighting
  group.add(new THREE.HemisphereLight(env.hemi[0], env.hemi[1], env.hemi[2]));
  const sun = new THREE.DirectionalLight(env.sun.color, env.sun.i);
  sun.position.set(...env.sun.pos); sun.target.position.set(...env.sun.target); group.add(sun, sun.target);
  sun.castShadow = quality !== 'low'; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -env.sun.size, right: env.sun.size, top: env.sun.size, bottom: -env.sun.size, near: 10, far: 260 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
  const anim = [];
  for (const [x, y, z, c, i, r, fit] of env.lights) {
    const l = new THREE.PointLight(c, i, r, 1.3); l.position.set(x, y, z); group.add(l);
    if (!fit) continue;
    const fixture = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.9), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(3) })); fixture.position.set(x, y + 0.3, z); group.add(fixture);
    // a soft shaft of light under each lamp
    const h = y + 0.2;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 2 + h * 0.12, h, 20, 1, true), new THREE.MeshBasicMaterial({ color: c, map: shaftTexture(), transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    shaft.position.set(x, y + 0.2 - h / 2, z); group.add(shaft);
  }

  // ---- sky
  group.add(new THREE.Mesh(new THREE.SphereGeometry(420, 48, 24), new THREE.MeshBasicMaterial({ map: paintSky(env.sky), side: THREE.BackSide, fog: false, depthWrite: false })));
  scene.fog = new THREE.Fog(env.fog[0], env.fog[1], env.fog[2]);
  if (env.clouds) {
    for (const [y, o, s] of [[-30, 0.9, 1], [-55, 0.7, 1.7]]) {
      const ct = cloudTex(); ct.repeat.set(6 * s, 6 * s);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: ct, transparent: true, opacity: o, depthWrite: false, fog: false }));
      m.rotation.x = -Math.PI / 2; m.position.y = y; group.add(m);
      anim.push((t) => { ct.offset.set(t * 0.004 / s, t * 0.002 / s); });
    }
    const under = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshBasicMaterial({ color: 0xdceaf8, fog: false })); under.rotation.x = -Math.PI / 2; under.position.y = -80; group.add(under);
  }
  // ---- floating dust or falling snow
  if (env.dust) {
    const [x0, y0, z0, x1, y1, z1] = env.dust.box, n = env.dust.n, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([x0 + Math.random() * (x1 - x0), y0 + Math.random() * (y1 - y0), z0 + Math.random() * (z1 - z0)], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: env.dust.color, size: env.dust.size, transparent: true, opacity: 0.7, depthWrite: false }));
    pts.frustumCulled = false; group.add(pts);
    let last = 0;
    anim.push((t) => {
      const dt = Math.min(0.05, t - last); last = t;
      for (let i = 0; i < n; i++) {
        let y = pos[i * 3 + 1] - env.dust.fall * dt + Math.sin(t * 0.7 + i) * 0.01;
        pos[i * 3] += Math.sin(t * 0.3 + i * 1.7) * dt * 0.15;
        if (y < y0) y = y1; else if (y > y1) y = y0;
        pos[i * 3 + 1] = y;
      }
      g.attributes.position.needsUpdate = true;
    });
  }
  if (env.anim.lava) anim.push((t) => { MATS.lava.map.offset.set(Math.sin(t * 0.3) * 0.2, t * 0.05); });
  if (env.anim.core) anim.push((t) => { MATS.core.map.offset.y = -t * 0.4; });
  if (env.anim.mast) {
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2010 })); beacon.position.set(0, 12.3, 0); group.add(beacon);
    const glow = new THREE.PointLight(0xff3020, 0, 14, 1.3); glow.position.set(0, 12.5, 0); group.add(glow);
    anim.push((t) => { const on = Math.sin(t * 3) > 0.3; beacon.material.color.setRGB(on ? 4 : 0.3, 0.1, 0.05); glow.intensity = on ? 40 : 0; });
  }
  current = { group, sun, update: (t) => { for (const f of anim) f(t); } };
  return current;
}
