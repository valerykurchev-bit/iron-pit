// Iron Pit: a fast arena deathmatch. Every player simulates themselves and decides their own
// hits; the network just carries states and events (see net.js). Bots fill an empty arena.
import * as THREE from '../lib/three.module.min.js?v=202612231613';
import { buildMap, overlaps, rayBoxes, rayBox, rayNormal, PADS, SPAWNS, PICKUPS, NODES, LINKS, LAVA_Y, WATER } from './map.js?v=202612231613';
import { createNet, num, str, vec, roomName } from './net.js?v=202612231613';
import { sfx, unlock, setVolume, at } from './sfx.js?v=202612231613';

const $ = (id) => document.getElementById(id);
const COLORS = ['#ff6a1a', '#29e0ff', '#7aff5a', '#ff3a6a', '#ffd23a', '#b77aff', '#f1e6d6', '#3a8aff'];
const BOT_NAMES = ['Slag', 'Rivet', 'Cinder', 'Grinder', 'Hex', 'Bolt', 'Ashcan', 'Torque', 'Sprocket', 'Flux'];

// ---------------------------------------------------------------- weapons (keys 1-9, then 0)
const WEAPONS = [
  { name: 'Pulse pistol', short: 'Pulse', rate: 0.4, ammo: null, col: 0x29e0ff },
  { name: 'Scattergun', short: 'Scatter', rate: 1.0, ammo: 'shells', col: 0xd08a3a },
  { name: 'Twin scatter', short: 'Twin', rate: 1.2, ammo: 'shells', use: 2, col: 0xd08a3a },
  { name: 'Chain rifle', short: 'Chain', rate: 0.1, ammo: 'bullets', col: 0xffc040 },
  { name: 'Rotary cannon', short: 'Rotary', rate: 0.14, ammo: 'bullets', col: 0xff9a2a },
  { name: 'Grenade launcher', short: 'Grenade', rate: 0.9, ammo: 'grenades', col: 0x7aff5a },
  { name: 'Rocket launcher', short: 'Rocket', rate: 0.85, ammo: 'rockets', col: 0xff5a2a },
  { name: 'Storm blaster', short: 'Storm', rate: 0.1, ammo: 'cells', col: 0xffd23a },
  { name: 'Rail lance', short: 'Rail', rate: 1.5, ammo: 'slugs', col: 0x29e0ff },
  { name: 'Nova cannon', short: 'Nova', rate: 2.5, ammo: 'cells', use: 50, col: 0x7aff5a },
];
const NW = WEAPONS.length;
const WN = ['pulse', 'scatter', 'twin', 'chain', 'rotary', 'grenade', 'rocket', 'storm', 'rail', 'nova'];
const MAXAMMO = { shells: 100, bullets: 200, grenades: 50, rockets: 50, cells: 200, slugs: 50 };
const noAmmo = () => ({ shells: 0, bullets: 0, grenades: 0, rockets: 0, cells: 0, slugs: 0 });
const PICK_W = { scatter: 1, twin: 2, chain: 3, rotary: 4, grenade: 5, rocket: 6, storm: 7, rail: 8, nova: 9 };
const PICK_N = { scatter: 10, twin: 10, chain: 50, rotary: 50, grenade: 10, rocket: 5, storm: 50, rail: 10, nova: 50 };
const OD_MULT = 3, OD_TIME = 20;

// ---------------------------------------------------------------- renderer
if (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) { $('mobile').hidden = false; $('menu').hidden = true; }
let profile = {}; try { profile = JSON.parse(localStorage.getItem('ironpit.profile') || '{}'); } catch (e) {}
let quality = profile.quality === 'low' ? 'low' : 'high';
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 500);
camera.rotation.order = 'YXZ';
scene.add(camera);
const { lavaTex, coreTex, sun } = buildMap(scene, quality);
function applyQuality() {
  renderer.setPixelRatio(quality === 'low' ? 1 : Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = quality !== 'low'; sun.castShadow = quality !== 'low';
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  resize();
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  for (const p of [sparks, smoke]) p.mat.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
}
addEventListener('resize', resize);

// ---------------------------------------------------------------- particles: two big pools, one draw call each
class Pool {
  constructor(n, additive) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.size = new Float32Array(n); this.alpha = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.grav = new Float32Array(n);
    this.drag = new Float32Array(n); this.s0 = new Float32Array(n); this.grow = new Float32Array(n); this.a0 = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('pcol', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('psize', new THREE.BufferAttribute(this.size, 1)); g.setAttribute('palpha', new THREE.BufferAttribute(this.alpha, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `uniform float uScale; attribute vec3 pcol; attribute float psize; attribute float palpha; varying vec3 vC; varying float vA;
        void main() { vC = pcol; vA = palpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = palpha > 0.0 ? psize * uScale / -mv.z : 0.0; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vC, vA * (1.0 - smoothstep(0.25, 0.5, d))); }`,
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; scene.add(this.pts); this.geo = g;
  }
  add(p, vx, vy, vz, color, size, life, grav = 0, drag = 0, grow = 0, alpha = 1) {
    const i = this.i++ % this.n, j = i * 3, c = tmpC.set(color);
    this.pos[j] = p.x; this.pos[j + 1] = p.y; this.pos[j + 2] = p.z; this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    this.col[j] = c.r; this.col[j + 1] = c.g; this.col[j + 2] = c.b;
    this.size[i] = this.s0[i] = size; this.life[i] = this.max[i] = life; this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow; this.alpha[i] = this.a0[i] = alpha;
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      const j = i * 3, k = this.life[i] / this.max[i], dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[j + 1] -= this.grav[i] * dt; this.vel[j] *= dr; this.vel[j + 1] *= dr; this.vel[j + 2] *= dr;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      this.alpha[i] = this.a0[i] * Math.min(1, k * 1.6); this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - k));
    }
    for (const a of ['position', 'pcol', 'psize', 'palpha']) this.geo.attributes[a].needsUpdate = true;
  }
}
const tmpC = new THREE.Color();
const sparks = new Pool(3000, true), smoke = new Pool(2000, false);
const R = (k = 1) => (Math.random() - 0.5) * 2 * k;
function sparkBurst(p, color, n, speed, size = 0.06, life = 0.4, grav = 14) { for (let i = 0; i < n; i++) sparks.add(p, R(speed), R(speed) + speed * 0.3, R(speed), color, size * (0.6 + Math.random() * 0.8), life * (0.5 + Math.random()), grav, 1.5); }
function puff(p, color, n, size = 0.3, life = 0.8, rise = 0.6, alpha = 0.5) { for (let i = 0; i < n; i++) smoke.add(p, R(0.6), rise + R(0.3), R(0.6), color, size * (0.7 + Math.random() * 0.6), life * (0.7 + Math.random() * 0.6), 0, 1, 2, alpha); }

// ---------------------------------------------------------------- decals (bullet holes, scorch marks)
function decalTex(draw) { const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const holeMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, map: decalTex((g) => {
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.25, 'rgba(10,8,6,.95)'); gr.addColorStop(0.45, 'rgba(40,30,20,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }) });
const scorchMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, map: decalTex((g) => {
  for (let i = 0; i < 40; i++) { const a = Math.random() * 7, r = Math.random() * 26, x = 32 + Math.cos(a) * r * 0.5, y = 32 + Math.sin(a) * r * 0.5, s = 6 + Math.random() * 14; const gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, 'rgba(8,6,4,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); } }) });
const decals = []; let decalI = 0;
const planeGeo = new THREE.PlaneGeometry(1, 1);
function decal(p, n, size, mat) {
  if (!n || n.lengthSq() < 0.5) return;
  let m = decals[decalI % 140];
  if (!m) { m = new THREE.Mesh(planeGeo, mat); scene.add(m); decals.push(m); }
  decalI++; m.material = mat; m.position.copy(p).addScaledVector(n, 0.01); m.lookAt(tmpV2.copy(m.position).add(n)); m.rotateZ(Math.random() * 6.3); m.scale.setScalar(size);
}
const tmpV2 = new THREE.Vector3();

// ---------------------------------------------------------------- actors (me, other players, bots)
const HW = 0.4, HT = 1.75, EYE = 1.55, STEP = 0.55, GRAV = 22, JUMP = 7.6;
const actors = new Map();
function newActor(id, name, color, kind) {
  return { id, name, color, kind, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, ground: false,
    hp: 100, armor: 0, alive: false, w: 0, has: startHas(), ammo: noAmmo(), cool: 0, frags: 0, deaths: 0, protect: 0, lavaT: 0,
    od: 0, spin: 0, chargeT: 0, mesh: null, target: null };
}
const startHas = () => WEAPONS.map((_, i) => i === 0);
const me = newActor('me', str(profile.name, 14), Number.isInteger(profile.color) ? profile.color : (Math.random() * COLORS.length) | 0, 'me');
actors.set('me', me);

function charMesh(color) {
  const g = new THREE.Group(), col = new THREE.Color(COLORS[color] || COLORS[0]);
  const body = new THREE.MeshLambertMaterial({ color: col }), dark = new THREE.MeshLambertMaterial({ color: 0x2a2624 }), visor = new THREE.MeshBasicMaterial({ color: col.clone().lerp(new THREE.Color(0xffffff), 0.5) });
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.8, 0.26), dark), legR = legL.clone();
  legL.geometry.translate(0, -0.4, 0); legL.position.set(-0.14, 0.8, 0); legR.position.set(0.14, 0.8, 0);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.36), body); torso.position.y = 1.12;
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.16), dark); pack.position.set(0, 1.16, 0.25);
  const head = new THREE.Group(); head.position.y = 1.55;
  head.add(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), body));
  const vis = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.05), visor); vis.position.set(0, 0.02, -0.18); head.add(vis);
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.6), dark); gun.position.set(0.3, 1.15, -0.3);
  g.add(legL, legR, torso, pack, head, gun);
  for (const o of g.children) o.castShadow = true;
  g.userData = { legL, legR, head, gun, body };
  scene.add(g);
  return g;
}
function nameTag(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48;
  const x = c.getContext('2d'); x.font = '700 30px "Chakra Petch", sans-serif'; x.textAlign = 'center';
  x.lineWidth = 6; x.strokeStyle = '#000'; x.strokeText(text, 128, 34); x.fillStyle = COLORS[color] || '#fff'; x.fillText(text, 128, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: true, transparent: true }));
  s.scale.set(1.6, 0.3, 1); s.position.y = 2.15; return s;
}
function giveMesh(a) { if (a.mesh) scene.remove(a.mesh); a.mesh = charMesh(a.color); a.mesh.add(nameTag(a.name, a.color)); a.meshKey = a.name + a.color; }

// ---------------------------------------------------------------- movement (Quake-style acceleration)
const box = (p) => overlaps(p.x - HW, p.y, p.z - HW, p.x + HW, p.y + HT, p.z + HW);
function accelerate(v, dx, dz, wishspeed, accel, dt) {
  const cur = v.x * dx + v.z * dz, add = wishspeed - cur;
  if (add <= 0) return;
  const s = Math.min(accel * dt * wishspeed, add); v.x += s * dx; v.z += s * dz;
}
const inWater = (p) => p.x > WATER.x0 && p.x < WATER.x1 && p.z > WATER.z0 && p.z < WATER.z1 && p.y < WATER.y;
function physics(a, fwd, side, jump, dt) {
  const v = a.vel, sy = Math.sin(a.yaw), cy = Math.cos(a.yaw);
  let wx = -sy * fwd + cy * side, wz = -cy * fwd - sy * side;
  const wl = Math.hypot(wx, wz); if (wl > 0) { wx /= wl; wz /= wl; }
  const wish = wl > 0 ? (inWater(a.pos) ? 6 : 9) : 0;
  if (a.ground) {
    const sp = Math.hypot(v.x, v.z);
    if (sp > 0) { const drop = Math.max(sp, 3) * 6 * dt, k = Math.max(sp - drop, 0) / sp; v.x *= k; v.z *= k; }
    accelerate(v, wx, wz, wish, 10, dt);
    if (jump) { v.y = JUMP; a.ground = false; if (a === me) sfx.jump(); }
  } else {
    accelerate(v, wx, wz, Math.min(wish, 1.1), 14, dt);   // air strafing
    accelerate(v, wx, wz, wish, 0.6, dt);                  // a little air control
  }
  v.y -= GRAV * dt;
  const wasGround = a.ground, fall = v.y, wet = inWater(a.pos);
  move(a, dt);
  if (a === me && a.ground && !wasGround && fall < -4) sfx.land();
  if (!wet && inWater(a.pos)) { const d = me.pos.distanceTo(a.pos); if (d < 30) { if (a === me) sfx.splash(); for (let i = 0; i < 14; i++) smoke.add(tmpV2.set(a.pos.x, WATER.y, a.pos.z), R(2), 3 + Math.random() * 3, R(2), 0xbfe8ff, 0.12, 0.6, 14, 0.5, 0, 0.8); } }
  if (a.ground) for (const p of PADS) if (Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 1.1 && Math.abs(a.pos.y) < 0.3) {
    v.set(p.v[0], p.v[1], p.v[2]); a.ground = false; if (a === me) sfx.pad();
    for (let i = 0; i < 12; i++) sparks.add(tmpV2.set(p.x + R(0.7), 0.2, p.z + R(0.7)), 0, 4 + Math.random() * 4, 0, 0x9ff6ff, 0.12, 0.5, 0, 2);
  }
  if (a.pos.y < LAVA_Y && a.alive) { a.lavaT -= dt; if (a.lavaT <= 0) { a.lavaT = 0.25; damage(a, 12, 'lava', 'lava', null); if (a === me) sfx.lava(); sparkBurst(a.pos.clone().setY(LAVA_Y + 0.5), 0xff8a20, 6, 3, 0.1, 0.5); } }
  if (a.pos.y < -20 && a.alive) damage(a, 999, 'lava', 'lava', null);
}
function move(a, dt) {
  const p = a.pos, v = a.vel;
  p.y += v.y * dt; a.ground = false;
  let b = box(p);
  if (b) { if (v.y <= 0) { p.y = b[4]; a.ground = true; } else p.y = b[1] - HT - 0.001; v.y = 0; }
  else if (v.y <= 0) { p.y -= 0.02; if (box(p)) a.ground = true; p.y += 0.02; }
  for (const ax of ['x', 'z']) {
    const old = p[ax]; p[ax] += v[ax] * dt;
    b = box(p);
    if (!b) continue;
    const lift = b[4] - p.y;
    if (lift > 0 && lift <= STEP && (a.ground || v.y <= 0)) { const oy = p.y; p.y = b[4] + 0.001; if (box(p)) { p.y = oy; p[ax] = old; v[ax] = 0; } }
    else { p[ax] = old; v[ax] = 0; }
  }
}

// ---------------------------------------------------------------- effects
const fx = [];   // short-lived meshes: fireballs, beams, rail spirals
const flashLights = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffa040, 0, 14, 1.5); scene.add(l); return { l, t: 0 }; });
let flashI = 0, shake = 0;
function flash(pos, color, power, dur, range = 14) { const f = flashLights[flashI++ % flashLights.length]; f.l.position.copy(pos); f.l.color.set(color); f.l.intensity = power; f.l.distance = range; f.max = power; f.t = dur; f.d = dur; }
const ballGeo = new THREE.IcosahedronGeometry(1, 2);
function fireball(pos, color, size, life) {
  const m = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.copy(pos); scene.add(m); fx.push({ mesh: m, life, max: life, grow: size });
}
function explosion(pos, n, big = false) {
  const k = big ? 2 : 1, col = big ? 0x7aff5a : 0xffa030;
  fireball(pos, col, 3.2 * k, 0.35 * k); fireball(pos, big ? 0xe0ffe0 : 0xffe0a0, 1.6 * k, 0.18 * k);
  for (let i = 0; i < 30 * k; i++) sparks.add(pos, R(9 * k), R(6 * k) + 4, R(9 * k), big ? 0x9aff7a : i % 2 ? 0xff7a1a : 0xffc040, 0.5 * k, 0.45, -2, 3, 1.5);
  sparkBurst(pos, big ? 0xc0ffb0 : 0xffd080, 26 * k, 16 * k, 0.08, 0.8, 18);
  puff(pos, big ? 0x5a6a5a : 0x6a6460, 12 * k, 1.1 * k, 1.8, 1.2, 0.35);
  for (let i = 0; i < 8; i++) smoke.add(pos, R(10), R(6) + 6, R(10), 0x1a1816, 0.14, 1.4, 20, 0.2);   // debris
  flash(pos, big ? 0x7aff5a : 0xff8a30, 140 * k, 0.4 * k, 18 * k);
  if (n) decal(pos, n, 2.2 * k, scorchMat);
  const d = me.pos.distanceTo(pos); shake = Math.max(shake, (big ? 1 : 0.5) * Math.max(0, 1 - d / (14 * k)));
}
function beam(from, to, color, width, life, additive = true) {
  const len = from.distanceTo(to); if (len < 0.01) return;
  const m = new THREE.Mesh(new THREE.BoxGeometry(width, width, len), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false }));
  m.position.copy(from).lerp(to, 0.5); m.lookAt(to); scene.add(m); fx.push({ mesh: m, life, max: life, fade: true, own: true });
}
// rail trail: a bright core plus a spiral of particles in the shooter's colour that slowly spreads and fades
function railTrail(from, to, color) {
  beam(from, to, 0xffffff, 0.025, 0.35); beam(from, to, color, 0.07, 0.6);
  const d = to.clone().sub(from), len = d.length(); d.normalize();
  const u = new THREE.Vector3(0, 1, 0).cross(d); if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize(); const v = d.clone().cross(u);
  const n = Math.min(900, Math.floor(len * 14)), base = new Float32Array(n * 3), rad = new Float32Array(n * 3), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const s = 1.2 + (i / n) * Math.max(0, len - 1.2), a = s * 4.2, c = Math.cos(a), sn = Math.sin(a);
    base.set([from.x + d.x * s, from.y + d.y * s, from.z + d.z * s], i * 3);
    rad.set([u.x * c + v.x * sn, u.y * c + v.y * sn, u.z * c + v.z * sn], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.05, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.frustumCulled = false; scene.add(m);
  fx.push({ mesh: m, life: 1.6, max: 1.6, fade: true, own: true, spiral: { base, rad, pos, g } });
  flash(to, color, 30, 0.3);
}
function gibs(a) {
  const p = a.pos.clone(); p.y += 1;
  for (let i = 0; i < 26; i++) smoke.add(p, R(6), Math.random() * 7, R(6), i % 3 ? 0x7a0a0a : 0x4a0606, 0.16 + Math.random() * 0.14, 1.4, 18, 0.5);
  for (let i = 0; i < 8; i++) smoke.add(p, R(5), Math.random() * 6, R(5), COLORS[a.color], 0.25, 1.4, 18, 0.5);
  puff(p, 0x5a0a0a, 6, 0.6, 0.8, 0.3, 0.5);
}
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.life -= dt; const k = Math.max(0, f.life / f.max);
    if (f.grow) { f.mesh.scale.setScalar(0.3 + (1 - k) * f.grow); f.mesh.material.opacity = k; }
    if (f.fade) f.mesh.material.opacity = k;
    if (f.spiral) {
      const s = f.spiral, r = 0.09 + (1 - k) * 0.22;
      for (let j = 0; j < s.pos.length; j++) s.pos[j] = s.base[j] + s.rad[j] * r + (j % 3 === 1 ? (1 - k) * 0.4 : 0);
      s.g.attributes.position.needsUpdate = true;
    }
    if (f.life <= 0) { scene.remove(f.mesh); f.mesh.material.dispose(); if (f.own) f.mesh.geometry.dispose(); fx.splice(i, 1); }
  }
  for (const f of flashLights) if (f.t > 0) { f.t -= dt; f.l.intensity = Math.max(0, f.max * (f.t / f.d)); }
}

// ---------------------------------------------------------------- projectiles
const PROJ = {
  pulse: { speed: 50, dmg: 15, col: 0x6af6ff, r: 0.13 },
  storm: { speed: 55, dmg: 14, col: 0xffc840, r: 0.12 },
  rocket: { speed: 28, col: 0xffd0a0 },
  grenade: { speed: 20, col: 0x5a7a3a },
  nova: { speed: 13, col: 0x7aff5a },
};
const shots = [];
const boltGeo = new THREE.SphereGeometry(1, 8, 6), rocketGeo = new THREE.CylinderGeometry(0.07, 0.09, 0.55, 8).rotateX(Math.PI / 2), grenGeo = new THREE.IcosahedronGeometry(0.12, 1);
const novaLight = new THREE.PointLight(0x7aff5a, 0, 16, 1.4); scene.add(novaLight);
function spawnShot(kind, ownerId, o, d, live, mult) {
  const P = PROJ[kind];
  let mesh;
  if (kind === 'rocket') { mesh = new THREE.Mesh(rocketGeo, new THREE.MeshLambertMaterial({ color: 0x8a8a80, emissive: 0x332a20 })); }
  else if (kind === 'grenade') { mesh = new THREE.Mesh(grenGeo, new THREE.MeshLambertMaterial({ color: P.col })); }
  else {
    mesh = new THREE.Mesh(boltGeo, new THREE.MeshBasicMaterial({ color: P.col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    mesh.scale.set(kind === 'nova' ? 0.45 : P.r, kind === 'nova' ? 0.45 : P.r, kind === 'nova' ? 0.45 : P.r * 3.5);
  }
  mesh.position.copy(o); mesh.lookAt(tmpV2.copy(o).add(d)); scene.add(mesh);
  const vel = d.clone().multiplyScalar(P.speed); if (kind === 'grenade') vel.y += 3;
  shots.push({ kind, owner: ownerId, pos: o.clone(), vel, mesh, live, mult, life: kind === 'grenade' ? 2.5 : kind === 'nova' ? 6 : 4, trail: 0, zap: 0, age: 0 });
}
const tmpV = new THREE.Vector3();
function updateShots(dt) {
  let novaOn = false;
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]; s.life -= dt; s.age += dt;
    let done = false, p = null, n = null, victim = null;
    if (s.kind === 'grenade') {
      s.vel.y -= GRAV * dt;
      for (const ax of ['x', 'y', 'z']) {
        const old = s.pos[ax]; s.pos[ax] += s.vel[ax] * dt;
        if (overlaps(s.pos.x - 0.12, s.pos.y - 0.12, s.pos.z - 0.12, s.pos.x + 0.12, s.pos.y + 0.12, s.pos.z + 0.12)) {
          s.pos[ax] = old; const sp = Math.abs(s.vel[ax]);
          s.vel[ax] *= -0.5; for (const o of ['x', 'y', 'z']) if (o !== ax) s.vel[o] *= 0.75;
          if (sp > 3) { const d = me.pos.distanceTo(s.pos); if (d < 30) sfx.bounce(at(d, 0).v); }
        }
      }
      for (const a of actors.values()) if (a.alive && (a.id !== s.owner || s.age > 0.4) && rayActor(s.pos, UP, a, 0.15) === 0) { victim = a; break; }
      s.mesh.position.copy(s.pos); s.mesh.rotation.x += dt * 8;
      if (victim || s.life <= 0) { done = true; p = s.pos.clone(); n = victim ? null : UP; }
    } else {
      const step = s.vel.length() * dt, dir = tmpV.copy(s.vel).normalize();
      let hitT = rayBoxes(s.pos, dir, step); const wn = rayNormal().clone();
      for (const a of actors.values()) {
        if (!a.alive || a.id === s.owner) continue;
        const t = rayActor(s.pos, dir, a, s.kind === 'nova' ? 0.4 : 0.15);
        if (t < hitT) { hitT = t; victim = a; }
      }
      if (hitT < step || s.life <= 0) { done = true; p = s.pos.clone().addScaledVector(dir, Math.min(hitT, step)); n = victim || hitT >= step ? null : wn; }
      else { s.pos.addScaledVector(s.vel, dt); s.mesh.position.copy(s.pos); }
    }
    // trails
    s.trail -= dt;
    if (!done && s.trail <= 0) {
      if (s.kind === 'rocket') { s.trail = 0.015; smoke.add(s.pos, R(0.3), 0.5, R(0.3), 0x8a8680, 0.22, 1.1, 0, 1, 3, 0.45); sparks.add(s.pos, 0, 0, 0, 0xffa040, 0.3, 0.08); }
      else if (s.kind === 'grenade') { s.trail = 0.04; smoke.add(s.pos, 0, 0.3, 0, 0x9a9690, 0.12, 0.7, 0, 1, 2, 0.35); }
      else if (s.kind === 'nova') { s.trail = 0.02; for (let k = 0; k < 3; k++) sparks.add(s.pos, R(2), R(2), R(2), 0x9aff7a, 0.25, 0.4, 0, 2); }
      else { s.trail = 0.02; sparks.add(s.pos, 0, 0, 0, PROJ[s.kind].col, PROJ[s.kind].r * 1.6, 0.12); }
    }
    if (s.kind === 'nova' && !done) {
      novaOn = true; novaLight.position.copy(s.pos); s.mesh.scale.setScalar(0.45 + Math.sin(s.age * 30) * 0.05);
      // it zaps anyone it can see on the way
      s.zap -= dt;
      if (s.zap <= 0) {
        s.zap = 0.15;
        for (const a of actors.values()) {
          if (!a.alive || a.id === s.owner) continue;
          const c = a.pos.clone(); c.y += 1;
          if (c.distanceTo(s.pos) > 9 || !clearLine(s.pos, c)) continue;
          zigzag(s.pos, c, 0x9aff7a); const d = me.pos.distanceTo(s.pos); sfx.zap(at(d, 0).v);
          if (s.live) hurt(a, 8 * s.mult, s.owner, 9, null);
        }
      }
    }
    if (!done) continue;
    const d = me.pos.distanceTo(p), loud = at(d, 0).v;
    if (s.kind === 'rocket' || s.kind === 'grenade') { explosion(p, n); sfx.boom(loud); if (s.live) splash(p, s.owner, victim, 100, 90, 3.6, s.kind === 'rocket' ? 6 : 5, s.mult); }
    else if (s.kind === 'nova') { explosion(p, n, true); sfx.nova(loud); if (s.live) splash(p, s.owner, victim, 200, 180, 7, 9, s.mult); }
    else {
      const P = PROJ[s.kind];
      sparkBurst(p, P.col, 8, 5, 0.07, 0.3, 6); flash(p, P.col, 6, 0.1, 6); if (n) decal(p, n, 0.35, scorchMat);
      if (s.live && victim) hurt(victim, P.dmg * s.mult, s.owner, s.kind === 'pulse' ? 0 : 7, tmpV.copy(s.vel).normalize().multiplyScalar(1.5));
    }
    scene.remove(s.mesh); s.mesh.material.dispose(); shots.splice(i, 1);
  }
  novaLight.intensity = novaOn ? 60 : 0;
}
const UP = new THREE.Vector3(0, 1, 0);
function zigzag(a, b, color) {
  let prev = a.clone();
  for (let i = 1; i <= 5; i++) { const q = a.clone().lerp(b, i / 5); if (i < 5) q.add(new THREE.Vector3(R(0.4), R(0.4), R(0.4))); beam(prev, q, color, 0.04, 0.12); prev = q; }
}
function clearLine(a, b) { const d = b.clone().sub(a), len = d.length(); return rayBoxes(a, d.normalize(), len) >= len - 0.05; }
function splash(p, ownerId, direct, directDmg, maxDmg, radius, pushK, mult) {
  if (direct) hurt(direct, directDmg * mult, ownerId, WI[ownerId] ?? 6, new THREE.Vector3().subVectors(direct.pos, p).setY(0.5).normalize().multiplyScalar(pushK * 1.5));
  for (const a of actors.values()) {
    if (!a.alive || a === direct) continue;
    const c = a.pos.clone(); c.y += 0.9;
    const d = c.distanceTo(p); if (d > radius || !clearLine(p, c)) continue;
    const k = 1 - d / radius, own = a.id === ownerId;
    const push = new THREE.Vector3().subVectors(c, p).normalize().multiplyScalar(pushK * 2.3 * k + 4);
    if (own) push.multiplyScalar(0.6);    // rocket jumps: about 6 m with a jump
    hurt(a, Math.round(maxDmg * k * (own ? 0.5 : mult)), ownerId, WI[ownerId] ?? 6, push);
  }
}
const WI = {};   // which weapon each owner's last explosive came from (for the kill feed)
function rayActor(o, d, a, pad = 0) {
  const p = a.pos;
  if (d === UP) { return o.x > p.x - HW - pad && o.x < p.x + HW + pad && o.y > p.y - pad && o.y < p.y + HT + pad && o.z > p.z - HW - pad && o.z < p.z + HW + pad ? 0 : Infinity; }
  return rayBox(o, d, p.x - HW - pad, p.y - pad, p.z - HW - pad, p.x + HW + pad, p.y + HT + pad, p.z + HW + pad);
}
function hitscan(o, d, ownerId, through = false) {
  const wall = rayBoxes(o, d, 200), n = rayNormal().clone(), hits = [];
  let best = wall, victim = null;
  for (const a of actors.values()) {
    if (!a.alive || a.id === ownerId) continue;
    const t = rayActor(o, d, a);
    if (t < wall) hits.push(a);
    if (t < best) { best = t; victim = a; }
  }
  return { t: best, victim, wall, n: victim ? null : n, hits: through ? hits : victim ? [victim] : [] };
}

// ---------------------------------------------------------------- firing
function eyeOf(a) { return new THREE.Vector3(a.pos.x, a.pos.y + EYE, a.pos.z); }
function dirOf(yaw, pitch) { return new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); }
const r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;
function seeded(s) { return () => { s = (s * 1664525 + 1013904223) | 0; return ((s >>> 0) % 10000) / 10000; }; }
const canUse = (a, w) => a.has[w] && (!WEAPONS[w].ammo || a.ammo[WEAPONS[w].ammo] >= (WEAPONS[w].use || 1));
// bullets and pellets: hitscan with a little spread, tracers, sparks, dust and holes in the walls
function bullets(a, o, d, muzzle, n, sx, sy, dmg, r, tracer) {
  const out = new Map(), right = new THREE.Vector3(Math.cos(a.yaw), 0, -Math.sin(a.yaw)), up = right.clone().cross(d).normalize();
  for (let i = 0; i < n; i++) {
    const pd = d.clone().addScaledVector(right, (r() - 0.5) * sx).addScaledVector(up, (r() - 0.5) * sy).normalize();
    const h = hitscan(o, pd, a.id), end = o.clone().addScaledVector(pd, Math.min(h.t, 120));
    if (tracer && (n === 1 || i % 3 === 0)) beam(muzzle, end, tracer, 0.012, 0.06);
    if (h.t < 120) {
      if (h.victim) { for (let k = 0; k < 3; k++) smoke.add(end, R(2), Math.random() * 3, R(2), 0x8a0a0a, 0.09, 0.5, 14, 0.5); out.set(h.victim, (out.get(h.victim) || 0) + dmg); }
      else {
        if (i % (n > 4 ? 2 : 1) === 0) { sparkBurst(end, 0xffd890, 3, 4, 0.045, 0.25, 16); smoke.add(end, h.n.x * 0.6, h.n.y * 0.6 + 0.3, h.n.z * 0.6, 0x8a8478, 0.18, 0.6, 0, 1, 2.5, 0.4); }
        decal(end, h.n, n > 4 ? 0.1 : 0.12, holeMat);
      }
    }
  }
  return out;
}
function fire(a) {
  const w = a.w, W = WEAPONS[w], remote = a.kind === 'remote';
  if (a.cool > 0 || !a.alive) return;
  if (!remote && W.ammo && a.ammo[W.ammo] < (W.use || 1)) { if (a === me) { sfx.empty(); a.cool = 0.3; } autoSwitch(a); return; }
  // the nova cannon charges for a moment first
  if (w === 9 && !remote && !a.launch) { a.chargeT = 0.8; a.cool = W.rate; if (a === me) sfx.charge(); else sfx.charge(at(me.pos.distanceTo(a.pos), 0).v); return; }
  if (!remote && W.ammo) a.ammo[W.ammo] -= W.use || 1;
  a.cool = W.rate;
  const mult = a.od > 0 ? OD_MULT : 1, local = !remote;
  const o = eyeOf(a), d = dirOf(a.yaw, a.pitch);
  const right = new THREE.Vector3(Math.cos(a.yaw), 0, -Math.sin(a.yaw));
  const muzzle = o.clone().addScaledVector(d, 0.6).addScaledVector(right, 0.22); muzzle.y -= 0.22;
  if (a === me) { kick = 1; muzzleFlash(); if (mult > 1) sfx.odHit(); }
  const loud = a === me ? 1 : at(me.pos.distanceTo(a.pos), 0).v;
  const seed = a.seed = (a.seed || 1) + 1, r = seeded(seed);
  let dmg = null;
  switch (w) {
    case 0: spawnShot('pulse', a.id, muzzle, d, local, mult); sfx.pistol(loud); flash(muzzle, 0x6af6ff, 10, 0.08); break;
    case 7: { const side = (a.side = -(a.side || 1)); muzzle.addScaledVector(right, side * 0.05); spawnShot('storm', a.id, muzzle, d, local, mult); sfx.storm(loud); flash(muzzle, 0xffc840, 10, 0.06); break; }
    case 6: WI[a.id] = 6; spawnShot('rocket', a.id, muzzle, d, local, mult); sfx.rocket(loud); flash(muzzle, 0xffa040, 20, 0.1); puff(muzzle, 0x8a8680, 4, 0.3, 0.6); break;
    case 5: WI[a.id] = 5; spawnShot('grenade', a.id, muzzle, d, local, mult); sfx.grenade(loud); flash(muzzle, 0xffa040, 10, 0.08); puff(muzzle, 0x8a8680, 3, 0.25, 0.5); break;
    case 9: WI[a.id] = 9; spawnShot('nova', a.id, muzzle, d, local, mult); sfx.zap(loud); flash(muzzle, 0x7aff5a, 60, 0.3); break;
    case 1: sfx.scatter(loud); flash(muzzle, 0xffd080, 25, 0.08); puff(muzzle, 0xb0aca6, 3, 0.22, 0.45, 0.6, 0.3); dmg = bullets(a, o, d, muzzle, 10, 0.12, 0.09, 6, r, 0xffe0a0); if (a === me) shells(2); break;
    case 2: sfx.twin(loud); flash(muzzle, 0xffd080, 40, 0.1); puff(muzzle, 0xb0aca6, 5, 0.26, 0.5, 0.6, 0.3); dmg = bullets(a, o, d, muzzle, 20, 0.34, 0.12, 6, r, 0xffe0a0); if (a === me) { shells(2); me.pitch = Math.min(1.55, me.pitch + 0.03); } break;
    case 3: sfx.chain(loud); flash(muzzle, 0xffd080, 14, 0.05); dmg = bullets(a, o, d, muzzle, 1, 0.05, 0.05, 8, r, 0xffd890); if (a === me) { shells(1); me.pitch = Math.min(1.55, me.pitch + 0.006); } break;
    case 4: {
      a.spin = Math.min(1, a.spin + 0.14); a.cool = 0.14 - 0.085 * a.spin;
      sfx.rotary(loud); flash(muzzle, 0xffd080, 16, 0.05); dmg = bullets(a, o, d, muzzle, 1, 0.07, 0.07, 6, r, 0xffd890); if (a === me) shells(1);
      break;
    }
    case 8: {
      sfx.rail(loud);
      const h = hitscan(o, d, a.id, true), end = o.clone().addScaledVector(d, Math.min(h.wall, 150));
      railTrail(muzzle, end, new THREE.Color(COLORS[a.color]).getHex());
      if (h.wall < 150) { sparkBurst(end, 0xffffff, 10, 6, 0.06, 0.5); decal(end, h.n || rayNormal(), 0.4, scorchMat); }
      if (local) for (const v of h.hits) hurt(v, 100 * mult, a.id, 8, d.clone().multiplyScalar(3));
      break;
    }
  }
  if (dmg && local) for (const [v, n] of dmg) hurt(v, n * mult, a.id, w, d.clone().multiplyScalar(n * 0.06));
  if (a === me) net?.send('f', { w, o: [o.x, o.y, o.z].map(r2), d: [d.x, d.y, d.z].map(r3), sd: seed, od: mult > 1 ? 1 : 0 });
}
function tickWeapon(a, dt) {
  a.cool -= dt;
  if (a.w !== 4 || a.cool > 0.2) a.spin = Math.max(0, a.spin - dt * 1.2);
  if (a.chargeT > 0) {
    a.chargeT -= dt;
    if (a.w !== 9 || !a.alive) a.chargeT = 0;
    else {
      sparks.add(eyeOf(a).addScaledVector(dirOf(a.yaw, a.pitch), 0.8), R(1), R(1), R(1), 0x9aff7a, 0.12, 0.2);
      if (a.chargeT <= 0) { a.launch = true; a.cool = 0; fire(a); a.launch = false; a.cool = WEAPONS[9].rate - 0.8; }
    }
  }
  if (a.od > 0) { a.od -= dt; if (a === me && a.od <= 0) center('Overdrive wore off'); }
}
function autoSwitch(a) { for (const w of [8, 6, 2, 4, 7, 3, 1, 5, 0]) if (canUse(a, w)) { select(a, w); return; } }
function select(a, w) { if (a.w === w || !a.has[w]) return; a.w = w; a.chargeT = 0; a.cool = Math.max(a.cool, 0.25); if (a === me) { sfx.weapon(); buildViewModel(); } }

// ---------------------------------------------------------------- damage
function hurt(victim, dmg, byId, w, push) {
  if (dmg <= 0) return;
  if (byId === 'me' && victim !== me) hitMarker();
  if (victim.kind === 'remote') { net?.send('hit', { t: victim.id, d: Math.round(dmg), w, k: push ? [push.x, push.y, push.z].map(r2) : [0, 0, 0] }); return; }
  damage(victim, dmg, byId, w, push);
}
function damage(a, dmg, byId, w, push) {
  if (!a.alive || (a.protect > 0 && byId !== 'lava')) return;
  const save = Math.min(a.armor, Math.round(dmg * 0.66)); a.armor -= save; a.hp -= dmg - save;
  if (push) a.vel.add(push);
  if (a === me) {
    sfx.hurt(); $('hurt').classList.add('on'); setTimeout(() => $('hurt').classList.remove('on'), 60);
    const from = actors.get(byId);
    if (from && from !== me) {   // show where it came from
      const ang = Math.atan2(-(from.pos.x - me.pos.x), -(from.pos.z - me.pos.z)) - me.yaw;
      const el = $('dmgDir'); el.style.transform = `rotate(${-ang}rad)`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    }
    shake = Math.max(shake, Math.min(0.4, dmg / 150));
  }
  if (a.kind === 'bot' && byId !== a.id) a.target = actors.get(byId) || a.target;
  if (a.hp <= 0) die(a, byId, w);
}
function die(a, byId, w) {
  a.alive = false; a.hp = 0; a.deaths++; a.chargeT = 0; a.od = 0;
  const killer = actors.get(byId), self = !killer || killer === a;
  if (self) a.frags--; else if (killer.kind !== 'remote') killer.frags++;
  gibs(a); if (a.mesh) a.mesh.visible = false;
  if (a !== me) sfx.die(at(me.pos.distanceTo(a.pos), 0).v);
  killFeed(a, killer, w, byId);
  if (a === me) {
    sfx.die(); net?.send('die', { by: byId === 'lava' ? 'lava' : self ? 'me' : byId, w });
    $('dead').hidden = false; $('deadBy').textContent = self ? (byId === 'lava' ? (a.pos.y < -10 ? 'You fell out of the world' : 'You fell in the lava') : 'You blew yourself up') : `Fragged by ${killer.name}`;
    deadAt = performance.now();
  } else if (a.kind === 'bot') a.respawnAt = performance.now() + 2500;
  if (killer === me && a !== me) { sfx.kill(); center(`You fragged ${a.name}`); }
}
function killFeed(victim, killer, w, byId) {
  let text;
  if (byId === 'lava') text = `${victim.name} fell in the lava`;
  else if (!killer || killer === victim) text = `${victim.name} blew themself up`;
  else text = `${killer.name}  [${WN[w] ?? '?'}]  ${victim.name}`;
  feed(text, victim === me || killer === me);
}
function feed(text, mine) {
  const d = document.createElement('div'); d.textContent = text; if (mine) d.className = 'me';
  $('feed').append(d); while ($('feed').children.length > 5) $('feed').firstChild.remove();
  setTimeout(() => d.remove(), 6000);
}
let centerT = 0;
function center(text) { $('center').textContent = text; centerT = 2; }
let hmT = 0;
function hitMarker() { sfx.hit(); $('hitmark').classList.add('on'); clearTimeout(hmT); hmT = setTimeout(() => $('hitmark').classList.remove('on'), 80); }

// ---------------------------------------------------------------- spawning
function spawn(a) {
  let best = SPAWNS[0], bd = -1;
  for (const s of SPAWNS) {
    let d = 99; for (const o of actors.values()) if (o !== a && o.alive) d = Math.min(d, Math.hypot(o.pos.x - s.x, o.pos.y - s.y, o.pos.z - s.z));
    d += Math.random() * 8; if (d > bd) { bd = d; best = s; }
  }
  a.pos.set(best.x, best.y + 0.01, best.z); a.vel.set(0, 0, 0); a.yaw = best.yaw; a.pitch = 0;
  Object.assign(a, { hp: 100, armor: 0, alive: true, w: 0, has: startHas(), ammo: noAmmo(), protect: 1, cool: 0.3, od: 0, spin: 0, chargeT: 0 });
  if (a.mesh) a.mesh.visible = true;
  sparkBurst(a.pos.clone().setY(a.pos.y + 1), COLORS[a.color], 20, 4, 0.08, 0.6, -2);
  if (a === me) { $('dead').hidden = true; buildViewModel(); }
}

// ---------------------------------------------------------------- gun models (first person and pickups)
// parts: [width, height, depth, x, y, z, material]; the gun points down -z
const GUNS = [
  [[0.09, 0.1, 0.36, 0, 0, -0.12, 'm'], [0.06, 0.06, 0.12, 0, 0.01, -0.36, 'd'], [0.07, 0.03, 0.2, 0, 0.065, -0.12, 'a'], [0.045, 0.045, 0.03, 0, 0.01, -0.43, 'g']],
  [[0.1, 0.12, 0.26, 0, 0, -0.05, 'm'], [0.06, 0.06, 0.62, 0, 0.03, -0.45, 'd'], [0.09, 0.07, 0.22, 0, -0.04, -0.4, 'w'], [0.08, 0.11, 0.2, 0, -0.02, 0.18, 'w'], [0.062, 0.015, 0.1, 0, 0.065, -0.7, 'a']],
  [[0.15, 0.12, 0.24, 0, 0, -0.05, 'm'], [0.065, 0.065, 0.56, -0.035, 0.02, -0.43, 'd'], [0.065, 0.065, 0.56, 0.035, 0.02, -0.43, 'd'], [0.15, 0.05, 0.24, 0, -0.04, -0.35, 'w'], [0.1, 0.12, 0.22, 0, -0.02, 0.18, 'w'], [0.15, 0.075, 0.03, 0, 0.02, -0.6, 'a']],
  [[0.1, 0.14, 0.42, 0, 0, -0.1, 'm'], [0.04, 0.04, 0.3, 0, 0.02, -0.45, 'd'], [0.07, 0.07, 0.16, 0, 0.02, -0.38, 'd'], [0.06, 0.18, 0.09, 0, -0.13, -0.18, 'd'], [0.102, 0.02, 0.3, 0, 0.04, -0.1, 'a'], [0.02, 0.04, 0.04, 0, 0.09, -0.25, 'a']],
  [[0.18, 0.18, 0.3, 0, 0, -0.05, 'm'], [0.04, 0.06, 0.18, 0, 0.13, -0.05, 'd'], [0.17, 0.17, 0.04, 0, 0, -0.52, 'a', 1], ...[0, 1, 2, 3, 4, 5].map((i) => [0.035, 0.035, 0.5, Math.cos(i * 1.047) * 0.055, Math.sin(i * 1.047) * 0.055, -0.4, 'd', 1])],
  [[0.15, 0.15, 0.48, 0, 0.02, -0.25, 'm'], [0.2, 0.2, 0.18, 0, -0.02, -0.02, 'd'], [0.17, 0.17, 0.04, 0, 0.02, -0.48, 'a'], [0.152, 0.02, 0.3, 0, 0.1, -0.25, 'a']],
  [[0.17, 0.17, 0.8, 0, 0.04, -0.25, 'd'], [0.18, 0.18, 0.05, 0, 0.04, -0.58, 'a'], [0.18, 0.18, 0.05, 0, 0.04, 0.08, 'a'], [0.03, 0.08, 0.1, -0.1, 0.13, -0.25, 'm'], [0.19, 0.19, 0.06, 0, 0.04, -0.66, 'm']],
  [[0.14, 0.13, 0.5, 0, 0, -0.15, 'm'], ...[0, 1, 2, 3].map((i) => [0.16, 0.15, 0.03, 0, 0, -0.1 - i * 0.09, 'g']), [0.035, 0.035, 0.25, -0.03, 0, -0.48, 'd'], [0.035, 0.035, 0.25, 0.03, 0, -0.48, 'd']],
  [[0.08, 0.11, 0.86, 0, 0, -0.25, 'd'], [0.02, 0.02, 0.8, -0.055, 0.03, -0.27, 'm'], [0.02, 0.02, 0.8, 0.055, 0.03, -0.27, 'm'], ...[0, 1, 2, 3].map((i) => [0.12, 0.12, 0.03, 0, 0, -0.15 - i * 0.15, 'a']), [0.05, 0.05, 0.04, 0, 0, -0.7, 'g']],
  [[0.26, 0.22, 0.5, 0, 0.02, -0.2, 'm'], [0.12, 0.06, 0.3, 0, 0.15, -0.2, 'g'], [0.02, 0.24, 0.3, -0.14, 0.02, -0.25, 'd'], [0.02, 0.24, 0.3, 0.14, 0.02, -0.25, 'd'], [0.2, 0.2, 0.06, 0, 0.02, -0.48, 'a']],
];
const MUZZLE_Z = [-0.45, -0.77, -0.72, -0.61, -0.68, -0.5, -0.7, -0.62, -0.72, -0.52];
function gunModel(w, lit) {
  const col = WEAPONS[w].col, g = new THREE.Group(), spinner = new THREE.Group(); spinner.position.z = -0.4;
  const M = {
    d: new THREE.MeshLambertMaterial({ color: 0x2e2a28, emissive: lit ? 0x141210 : 0 }), m: new THREE.MeshLambertMaterial({ color: 0x5a5652, emissive: lit ? 0x221e1c : 0 }),
    w: new THREE.MeshLambertMaterial({ color: 0x6a4228, emissive: lit ? 0x22140a : 0 }), a: new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.35 }),
    g: new THREE.MeshBasicMaterial({ color: new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.35) }),
  };
  for (const [x, y, z, px, py, pz, m, spin] of GUNS[w]) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), M[m]);
    if (spin) { mesh.position.set(px, py, pz + 0.4); spinner.add(mesh); } else { mesh.position.set(px, py, pz); g.add(mesh); }
  }
  if (spinner.children.length) g.add(spinner);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.08), M.d); grip.position.set(0, -0.11, 0.02); grip.rotation.x = 0.25; g.add(grip);
  g.userData.spinner = spinner;
  return g;
}

// ---------------------------------------------------------------- pickups
const pickMeshes = PICKUPS.map((p) => {
  const g = new THREE.Group();
  const mat = (c, basic) => (basic ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.35 }));
  if (p.k === 'health') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.5), mat(0xf1f1f1))); const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.1, 0.14), mat(0xff2a2a, true)), c2 = c1.clone(); c2.rotation.y = Math.PI / 2; c1.position.y = c2.position.y = 0.19; g.add(c1, c2); }
  else if (p.k === 'mega') g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), mat(0x3a8aff)));
  else if (p.k === 'overdrive') { g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), mat(0xc070ff, true))); const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: 0xb050ff, wireframe: true })); g.add(s); }
  else if (p.k === 'armor') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.3), mat(0xffd23a))); const n = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.32), mat(0x6a5010)); n.position.y = 0.15; g.add(n); }
  else if (p.k === 'shard') g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mat(0xffd23a)));
  else if (p.k === 'ammo') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.36), mat(0x3a5a2a))); const s = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.37), mat(0xd6a420)); g.add(s); }
  else { const m = gunModel(PICK_W[p.k], true); m.scale.setScalar(1.6); m.position.z = 0.3; g.add(m); }
  g.position.set(p.x, p.y + 0.6, p.z); scene.add(g);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.04, 16), new THREE.MeshBasicMaterial({ color: p.k === 'overdrive' ? 0x7a3aaa : 0x5a4a40 })); ring.position.set(p.x, p.y + 0.02, p.z); scene.add(ring);
  return g;
});
const pickState = PICKUPS.map(() => 0);
function tryPickups(a) {
  for (let i = 0; i < PICKUPS.length; i++) {
    if (pickState[i] > performance.now()) continue;
    const p = PICKUPS[i];
    if (Math.hypot(a.pos.x - p.x, a.pos.z - p.z) > 1 || Math.abs(a.pos.y - p.y) > 1.2) continue;
    if (!take(a, p.k)) continue;
    pickState[i] = performance.now() + p.t * 1000;
    sparkBurst(new THREE.Vector3(p.x, p.y + 0.6, p.z), 0xfff0c0, 10, 3, 0.06, 0.4, -1);
    if (a === me) { sfx.pickup(); net?.send('pk', { k: i }); }
  }
}
function take(a, k) {
  const add = (t, n) => { const before = a.ammo[t]; a.ammo[t] = Math.min(MAXAMMO[t], a.ammo[t] + n); return a.ammo[t] > before; };
  if (k === 'health') { if (a.hp >= 100) return false; a.hp = Math.min(100, a.hp + 25); return true; }
  if (k === 'mega') { if (a.hp >= 200) return false; a.hp = Math.min(200, a.hp + 100); if (a === me) center('Mega health!'); return true; }
  if (k === 'armor') { if (a.armor >= 150) return false; a.armor = Math.min(150, a.armor + 50); return true; }
  if (k === 'shard') { a.armor = Math.min(200, a.armor + 5); return true; }
  if (k === 'overdrive') { a.od = OD_TIME; if (a === me) { center('OVERDRIVE! Triple damage'); sfx.overdrive(); } return true; }
  if (k === 'ammo') { let got = false; for (const [t, n] of [['shells', 10], ['bullets', 50], ['grenades', 5], ['rockets', 5], ['cells', 50], ['slugs', 5]]) got = add(t, n) || got; return got; }
  const w = PICK_W[k], t = WEAPONS[w].ammo;
  const had = a.has[w]; a.has[w] = true; const got = add(t, PICK_N[k]);
  if (!had) { if (a === me) center(WEAPONS[w].name); if (a.w === 0 || a.kind === 'bot') select(a, w); }
  return got || !had;
}

// ---------------------------------------------------------------- view model (my gun)
let viewModel = null, kick = 0, bob = 0, muzzleT = 0;
const flashTex = decalTex((g) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.3, 'rgba(255,200,90,.9)'); gr.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = gr; g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 12 : 32; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.fill();
});
const muzzleMesh = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
muzzleMesh.renderOrder = 10;
function muzzleFlash() { muzzleT = 0.05; muzzleMesh.rotation.z = Math.random() * 6.3; muzzleMesh.material.color.set(me.w === 9 || me.w === 5 ? 0x9aff7a : me.w === 0 || me.w === 8 ? 0x9af6ff : me.w === 7 ? 0xffe070 : 0xffffff); }
function buildViewModel() {
  if (viewModel) camera.remove(viewModel);
  const g = gunModel(me.w, false);
  muzzleMesh.position.set(0, 0.02, MUZZLE_Z[me.w] - 0.05); muzzleMesh.scale.setScalar(me.w === 2 ? 0.34 : me.w === 8 ? 0.16 : 0.24); g.add(muzzleMesh);
  g.scale.setScalar(0.62); g.rotation.y = 0.06; camera.add(g); viewModel = g;
  for (const m of g.children) if (m.material) m.renderOrder = 5;
}
function shells(n) {   // brass flying out of the side of my gun
  for (let i = 0; i < n; i++) { const p = camera.localToWorld(new THREE.Vector3(0.2, -0.12, -0.35)), r = new THREE.Vector3(Math.cos(me.yaw), 0, -Math.sin(me.yaw)); smoke.add(p, r.x * 2.5 + R(0.6) + me.vel.x, 2.5 + Math.random() + me.vel.y * 0.5, r.z * 2.5 + R(0.6) + me.vel.z, 0xd6a040, 0.035, 0.7, 16, 0); }
  sfx.shell();
}
camera.add(new THREE.PointLight(0xfff0e0, 0.12, 2, 2));   // light the gun a little

// ---------------------------------------------------------------- other players
let net = null;
function onNet(id, t, p) {
  if (t === 'bye') { const a = actors.get(id); if (a) { if (a.mesh) scene.remove(a.mesh); actors.delete(id); feed(`${a.name} left`); } return; }
  if (!p || typeof p !== 'object') return;
  let a = actors.get(id);
  if (t === 'st') {
    const name = str(p.n, 14) || 'Player', color = num(p.c, 0, COLORS.length - 1, 0) | 0;
    if (!a) { a = newActor(id, name, color, 'remote'); actors.set(id, a); a.pos.fromArray(vec(p.p)); feed(`${name} joined`); botsCheck(); }
    if (a.name !== name || a.color !== color) { a.name = name; a.color = color; }
    if (!a.mesh || a.meshKey !== name + color) giveMesh(a);
    a.net = { p: new THREE.Vector3().fromArray(vec(p.p)), v: new THREE.Vector3().fromArray(vec(p.v, 60)), at: performance.now() };
    a.yaw = num(p.y, -100, 100); a.pitch = num(p.pt, -2, 2); a.w = num(p.w, 0, NW - 1) | 0; a.od = p.o ? 1 : 0;
    const alive = !!p.a; if (alive && !a.alive) { a.pos.copy(a.net.p); a.mesh.visible = true; } a.alive = alive; if (!alive) a.mesh.visible = false;
    a.frags = num(p.f, -999, 9999) | 0; a.deaths = num(p.d, 0, 9999) | 0;
    return;
  }
  if (!a) return;
  if (t === 'f') {   // someone fired: draw it (their client decides the damage)
    const o = new THREE.Vector3().fromArray(vec(p.o)), d = new THREE.Vector3().fromArray(vec(p.d, 1)).normalize(), w = num(p.w, 0, NW - 1) | 0;
    const save = { yaw: a.yaw, pitch: a.pitch, pos: a.pos.clone(), od: a.od };
    a.pos.set(o.x, o.y - EYE, o.z); a.yaw = Math.atan2(-d.x, -d.z); a.pitch = Math.asin(Math.max(-1, Math.min(1, d.y))); a.w = w; a.cool = 0; a.seed = (num(p.sd, -1e9, 1e9) | 0) - 1;
    a.alive = true; a.od = p.od ? 1 : 0;
    fire(a);
    a.pos.copy(save.pos); a.yaw = save.yaw; a.pitch = save.pitch; a.od = save.od;
  } else if (t === 'hit') {
    if (p.t !== net.id) return;
    damage(me, num(p.d, 0, 600), id, num(p.w, 0, NW - 1) | 0, new THREE.Vector3().fromArray(vec(p.k, 30)));
  } else if (t === 'die') {
    a.alive = false; if (a.mesh) a.mesh.visible = false; gibs(a);
    const by = p.by === net.id ? me : p.by === 'me' ? a : p.by === 'lava' ? null : actors.get(p.by);
    killFeed(a, by, num(p.w, 0, NW - 1) | 0, p.by === 'lava' ? 'lava' : by ? by.id : 'lava');
    if (by === me) { me.frags++; sfx.kill(); center(`You fragged ${a.name}`); }
    sfx.die(at(me.pos.distanceTo(a.pos), 0).v);
  } else if (t === 'pk') { const k = num(p.k, 0, PICKUPS.length - 1) | 0; pickState[k] = performance.now() + PICKUPS[k].t * 1000; }
  else if (t === 'msg') { feed(`${a.name}: ${str(p.m, 100)}`); }
}
function updateRemote(a, dt) {
  if (!a.net || !a.mesh) return;
  const age = Math.min(0.2, (performance.now() - a.net.at) / 1000);
  const target = a.net.p.clone().addScaledVector(a.net.v, age);
  if (a.pos.distanceTo(target) > 4) a.pos.copy(target); else a.pos.lerp(target, Math.min(1, dt * 14));
  a.vel.copy(a.net.v);
}
function poseMesh(a, t) {
  const m = a.mesh; if (!m) return;
  m.position.copy(a.pos); m.rotation.y = a.yaw;
  const sp = Math.hypot(a.vel.x, a.vel.z), sw = Math.sin(t * 12) * Math.min(1, sp / 6) * 0.7;
  m.userData.legL.rotation.x = sw; m.userData.legR.rotation.x = -sw;
  m.userData.head.rotation.x = a.pitch * 0.6; m.userData.gun.rotation.x = a.pitch;
  m.userData.gun.position.y = 1.15 + a.pitch * 0.2;
  m.userData.body.emissive.set(a.od > 0 ? 0x8030c0 : 0).multiplyScalar(a.od > 0 ? 0.6 + Math.sin(t * 10) * 0.3 : 0);
}

// ---------------------------------------------------------------- bots (only when nobody else is in the arena)
let botsOn = profile.bots !== false;
const BOTS = 5;
function humans() { let n = 0; for (const a of actors.values()) if (a.kind === 'remote') n++; return n; }
function botsCheck() {
  const want = botsOn && humans() === 0 && playing ? BOTS : 0;
  const bots = [...actors.values()].filter((a) => a.kind === 'bot');
  if (bots.length > want) { for (const b of bots) { scene.remove(b.mesh); actors.delete(b.id); } if (want === 0 && bots.length) feed('The practice bots left the arena'); }
  if (bots.length < want) {
    const used = new Set(bots.map((b) => b.name));
    for (let i = bots.length; i < want; i++) {
      const free = BOT_NAMES.filter((n) => !used.has(n)), name = free[(Math.random() * free.length) | 0] || 'Bot'; used.add(name);
      const b = newActor('bot' + Math.random().toString(36).slice(2, 7), name, (me.color + 1 + i) % COLORS.length, 'bot');
      b.skill = 0.55 + Math.random() * 0.35; b.node = 0; b.stuck = 0; b.strafe = 1; b.think = 0;
      actors.set(b.id, b); giveMesh(b); spawn(b); b.node = nearestNode(b.pos);
    }
  }
}
function nearestNode(p) { let best = 0, bd = 1e9; NODES.forEach((n, i) => { const d = Math.hypot(n[0] - p.x, (n[1] - p.y) * 2, n[2] - p.z); if (d < bd && clearLine(new THREE.Vector3(p.x, p.y + 1, p.z), new THREE.Vector3(n[0], n[1] + 1, n[2]))) { bd = d; best = i; } }); return best; }
const nbr = NODES.map((_, i) => LINKS.filter((l) => l.includes(i)).map((l) => (l[0] === i ? l[1] : l[0])));
function canSee(a, b) { return clearLine(eyeOf(a), eyeOf(b).add(new THREE.Vector3(0, -0.3, 0))); }
function botWeapon(b, d) {
  const order = d < 6 ? [2, 1, 4, 3, 7, 8, 0] : d < 18 ? [6, 9, 4, 7, 2, 3, 8, 5, 1, 0] : [8, 4, 3, 7, 6, 0];
  for (const w of order) if (canUse(b, w)) return w;
  return 0;
}
const SPEED = [50, 0, 0, 0, 0, 20, 28, 55, 0, 13];
function updateBot(b, dt) {
  if (!b.alive) { if (performance.now() > b.respawnAt) spawn(b); return; }
  tickWeapon(b, dt); b.protect -= dt; b.think -= dt;
  if (b.think <= 0) {
    b.think = 0.3; let best = null, bd = 60;
    for (const a of actors.values()) if (a !== b && a.alive && a.kind !== 'remote') { const d = a.pos.distanceTo(b.pos); if (d < bd && canSee(b, a)) { bd = d; best = a; } }
    b.target = best; if (Math.random() < 0.15) b.strafe *= -1;
    if (best && b.chargeT <= 0) select(b, botWeapon(b, bd));
  }
  let fwd = 1, side = 0, jump = false;
  const node = NODES[b.node];
  const goalYaw = Math.atan2(-(node[0] - b.pos.x), -(node[2] - b.pos.z));
  if (Math.hypot(node[0] - b.pos.x, node[2] - b.pos.z) < 1.2 && Math.abs(node[1] - b.pos.y) < 1.5) { const n = nbr[b.node]; b.node = n[(Math.random() * n.length) | 0]; }
  if (b.target) {
    const t = eyeOf(b.target).add(new THREE.Vector3(0, -0.4, 0)), o = eyeOf(b), d = t.clone().sub(o), dist = d.length();
    const sp = SPEED[b.w];
    if (sp) { t.addScaledVector(b.target.vel, (dist / sp) * 0.7); if (b.w === 6) t.y -= 1.1; if (b.w === 5) t.y += dist * 0.08; d.copy(t).sub(o); }
    const wantYaw = Math.atan2(-d.x, -d.z), wantPitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    const turn = (3 + b.skill * 5) * dt;
    b.yaw += clampA(angleDiff(wantYaw, b.yaw), turn); b.pitch += Math.max(-turn, Math.min(turn, wantPitch - b.pitch));
    const err = Math.abs(angleDiff(wantYaw, b.yaw)) + Math.abs(wantPitch - b.pitch);
    if (err < 0.12 / b.skill && b.cool <= 0) { const sy = b.yaw, spt = b.pitch; b.yaw += R(0.04) / b.skill; b.pitch += R(0.03) / b.skill; fire(b); b.yaw = sy; b.pitch = spt; }
    const rel = angleDiff(goalYaw, b.yaw); fwd = Math.cos(rel); side = -Math.sin(rel) + b.strafe * 0.7;
  } else {
    b.yaw += clampA(angleDiff(goalYaw, b.yaw), 6 * dt); b.pitch *= 0.9;
  }
  // stay out of the lava: no strafing or hopping near the pit, and keep to the middle of the bridge
  const nearPit = Math.abs(b.pos.x) < 6.5 && Math.abs(b.pos.z) < 6.5;
  if (nearPit) {
    side = 0;
    if (Math.abs(b.pos.x) < 5 && Math.abs(b.pos.z) < 1.2) {
      const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
      const want = [Math.sign(NODES[b.node][0] - b.pos.x) || 1, -b.pos.z * 2];
      fwd = want[0] * fx + want[1] * fz; side = want[0] * rx + want[1] * rz;
    }
  }
  const onLedge = b.pos.y > 3 && b.target;   // don't strafe off walkways and catwalks
  if (onLedge) side *= 0.3;
  const sp = Math.hypot(b.vel.x, b.vel.z);
  b.stuck = sp < 1.5 ? b.stuck + dt : 0;
  if (b.stuck > 0.6) jump = true;
  if (b.stuck > 2.5) { b.node = nearestNode(b.pos); b.stuck = 0; }
  if (nearPit) jump = false;
  else if (b.ground && Math.random() < dt * 0.4) jump = true;
  physics(b, fwd, side, jump && b.ground, dt);
  tryPickups(b);
  if (b.hp > 100) b.hp -= dt;
}
const angleDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const clampA = (d, m) => Math.max(-m, Math.min(m, d));

// ---------------------------------------------------------------- input
const keys = new Set();
let mouseDown = false, playing = false, deadAt = 0, sens = Number(profile.sens) || 1;
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') { if (e.key === 'Escape') e.target.blur(); return; }
  keys.add(e.code);
  if (!playing) return;
  if (e.code === 'Tab') { e.preventDefault(); $('board').hidden = false; renderBoard(); }
  if (/^Digit[0-9]$/.test(e.code)) select(me, (+e.code.slice(5) + 9) % 10);
  if (e.code === 'KeyQ') select(me, lastW);
  if (e.code === 'KeyT') { e.preventDefault(); openChat(); }
  if (e.code === 'Space' && !me.alive && performance.now() - deadAt > 1200) spawn(me);
});
let lastW = 0, curW = 0;
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Tab') $('board').hidden = true; });
addEventListener('blur', () => { keys.clear(); mouseDown = false; });
canvas.addEventListener('mousedown', (e) => { if (!playing) return; if (document.pointerLockElement !== canvas) { lock(); return; } if (e.button === 0) { mouseDown = true; if (!me.alive && performance.now() - deadAt > 1200) spawn(me); } });
addEventListener('mouseup', () => { mouseDown = false; });
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas || !me.alive) return;
  me.yaw = angleDiff(me.yaw - e.movementX * 0.0022 * sens, 0); me.pitch = Math.max(-1.55, Math.min(1.55, me.pitch - e.movementY * 0.0022 * sens));
});
addEventListener('wheel', (e) => {
  if (!playing || document.pointerLockElement !== canvas) return;
  const dir = Math.sign(e.deltaY); let w = me.w;
  for (let i = 0; i < NW; i++) { w = (w + dir + NW) % NW; if (me.has[w]) { select(me, w); break; } }
}, { passive: true });
function lock() { canvas.requestPointerLock?.()?.catch?.(() => {}); }
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) { $('menu').hidden = true; $('hud').hidden = false; }
  else if (playing && $('chat').hidden) { $('menu').hidden = false; $('play').textContent = 'Resume'; }
});
function openChat() { document.exitPointerLock(); $('chat').hidden = false; $('chatIn').value = ''; $('chatIn').focus(); }
$('chat').addEventListener('submit', (e) => {
  e.preventDefault(); const m = str($('chatIn').value.trim(), 100);
  if (m) { net?.send('msg', { m }); feed(`${me.name}: ${m}`, true); }
  $('chat').hidden = true; lock();
});
$('chatIn').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('chat').hidden = true; lock(); } });

// ---------------------------------------------------------------- menu
function colorsUi() {
  const el = $('colors'); el.innerHTML = '';
  COLORS.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', `Colour ${i + 1}`); b.setAttribute('aria-pressed', String(me.color === i)); b.onclick = () => { me.color = i; colorsUi(); }; el.append(b); });
}
colorsUi();
$('nick').value = me.name; $('sens').value = sens; $('vol').value = profile.vol ?? 0.6; $('bots').checked = botsOn; $('quality').value = quality;
$('quality').addEventListener('change', () => { quality = $('quality').value; applyQuality(); saveProfile(); });
const room = roomName();
$('roomLine').textContent = room === 'main' ? 'You are joining the main arena, open to anyone with the link.' : `Private arena "${room}": only people with this link can join.`;
$('priv').textContent = room === 'main' ? 'Private arena' : 'Main arena';
$('priv').onclick = () => { location.hash = room === 'main' ? Math.random().toString(36).slice(2, 8) : ''; };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(location.href); $('copy').textContent = 'Link copied!'; } catch (e) { $('copy').textContent = location.href; } setTimeout(() => { $('copy').textContent = 'Copy invite link'; }, 2500); };
$('nick').addEventListener('input', () => { $('nickErr').hidden = true; });
$('nick').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('play').click(); });
function saveProfile() { try { localStorage.setItem('ironpit.profile', JSON.stringify({ name: me.name, color: me.color, sens, vol: Number($('vol').value), bots: botsOn, quality })); } catch (e) {} }
$('play').addEventListener('click', () => {
  const name = str($('nick').value, 14).replace(/\s+/g, ' ').trim();
  const err = !name ? 'Type a name so the others know who fragged them.' : [...actors.values()].some((a) => a.kind === 'remote' && a.name.toLowerCase() === name.toLowerCase()) ? `${name} is already in this arena. Pick another name.` : '';
  if (err) { $('nickErr').textContent = err; $('nickErr').hidden = false; $('nick').focus(); return; }
  me.name = name; sens = Number($('sens').value); botsOn = $('bots').checked;
  unlock(); setVolume(Number($('vol').value)); saveProfile();
  if (!playing) { playing = true; spawn(me); }
  botsCheck(); lock();
});

// ---------------------------------------------------------------- HUD
function hud() {
  $('hp').textContent = Math.max(0, Math.ceil(me.hp)); $('hp').classList.toggle('low', me.hp <= 30);
  $('ar').textContent = Math.ceil(me.armor);
  const W = WEAPONS[me.w]; $('wName').textContent = W.name; $('ammo').textContent = W.ammo ? me.ammo[W.ammo] : '∞';
  $('frags').textContent = me.frags;
  const wl = $('weapons'); wl.innerHTML = '';
  WEAPONS.forEach((w, i) => {
    const d = document.createElement('div'); d.className = (me.has[i] ? 'have' : '') + (me.w === i ? ' cur' : '');
    const k = document.createElement('i'); k.textContent = (i + 1) % 10; d.append(k, w.short);
    const s = document.createElement('span'); s.textContent = w.ammo ? (me.has[i] ? me.ammo[w.ammo] : '–') : '∞'; d.append(s); wl.append(d);
  });
  $('odBox').hidden = !(me.od > 0); $('odT').textContent = Math.ceil(me.od); $('odTint').hidden = !(me.od > 0);
  const n = humans() + 1;
  $('roomInfo').textContent = `${room === 'main' ? 'Main arena' : `Arena "${room}"`} · ${n} player${n === 1 ? '' : 's'}${net && !net.connected ? ' · connecting…' : ''}`;
  if (!me.alive) $('deadHint').textContent = performance.now() - deadAt > 1200 ? 'Click or press Space to respawn' : 'Respawning…';
  if (!$('board').hidden) renderBoard();
}
function renderBoard() {
  const rows = [...actors.values()].filter((a) => a.kind !== 'remote' || a.net).sort((a, b) => b.frags - a.frags || a.deaths - b.deaths);
  const tb = $('boardRows'); tb.innerHTML = '';
  for (const a of rows) {
    const tr = document.createElement('tr'); if (a === me) tr.className = 'me';
    const td = document.createElement('td'), dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = COLORS[a.color];
    td.append(dot, document.createTextNode(a.name + (a.kind === 'bot' ? ' (bot)' : a === me ? ' (you)' : '')));
    const f = document.createElement('td'); f.textContent = a.frags; const d = document.createElement('td'); d.textContent = a.deaths;
    tr.append(td, f, d); tb.append(tr);
  }
}

// ---------------------------------------------------------------- main loop
let last = performance.now(), sendT = 0, tick = 0, stepD = 0, roll = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
  if (playing) {
    if (me.alive) {
      const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const locked = document.pointerLockElement === canvas;
      const n = Math.ceil(dt / 0.01);   // small sub-steps keep fast falls and rockets from tunnelling through floors
      for (let i = 0; i < n; i++) physics(me, locked ? f : 0, locked ? s : 0, locked && keys.has('Space') && me.ground, dt / n);
      tickWeapon(me, dt); me.protect -= dt;
      if (mouseDown && locked) fire(me);
      tryPickups(me);
      if (me.hp > 100) me.hp = Math.max(100, me.hp - dt);
      if (me.armor > 100) me.armor = Math.max(100, me.armor - dt * 0.5);
      if (me.w !== curW) { lastW = curW; curW = me.w; }
      const sp = Math.hypot(me.vel.x, me.vel.z);
      if (me.ground && sp > 3) { stepD += sp * dt; if (stepD > 2.4) { stepD = 0; sfx.step(); } }
    } else if (performance.now() - deadAt > 4000) spawn(me);
    for (const a of actors.values()) if (a.kind === 'bot') { const n = Math.ceil(dt / 0.01); for (let i = 0; i < n; i++) updateBot(a, dt / n); }
    sendT -= dt;
    if (sendT <= 0 && net) {
      sendT = 1 / 15;
      net.send('st', { n: me.name, c: me.color, p: [me.pos.x, me.pos.y, me.pos.z].map(r2), v: [me.vel.x, me.vel.y, me.vel.z].map(r2), y: r3(me.yaw), pt: r3(me.pitch), w: me.w, a: me.alive ? 1 : 0, f: me.frags, d: me.deaths, o: me.od > 0 ? 1 : 0 });
    }
  }
  for (const a of actors.values()) { if (a.kind === 'remote') updateRemote(a, dt); if (a.mesh && a.alive) poseMesh(a, t); }
  updateShots(dt); updateFx(dt); sparks.update(dt); smoke.update(dt);
  pickMeshes.forEach((m, i) => { m.visible = pickState[i] <= performance.now(); m.rotation.y = t * 1.5; m.position.y = PICKUPS[i].y + 0.6 + Math.sin(t * 2 + i) * 0.1; });
  for (const p of PADS) p.mesh.material.color.setHSL(0.52, 1, 0.6 + Math.sin(t * 6) * 0.2);
  lavaTex.offset.set(Math.sin(t * 0.3) * 0.2, t * 0.05); coreTex.offset.y = -t * 0.4;
  if (Math.random() < dt * 3) sparks.add(new THREE.Vector3(R(3.5), LAVA_Y + 0.2, R(3.5)), R(0.5), 2 + Math.random() * 2, R(0.5), 0xffa030, 0.12, 0.8, 4);   // lava embers
  // camera
  const sp = Math.hypot(me.vel.x, me.vel.z);
  bob += dt * (me.ground ? sp : 0) * 1.4;
  const side = me.vel.x * Math.cos(me.yaw) - me.vel.z * Math.sin(me.yaw);
  roll += (-side * 0.004 - roll) * Math.min(1, dt * 10);
  shake = Math.max(0, shake - dt * 1.6);
  const sk = shake * shake * 0.3;
  camera.position.set(me.pos.x + R(sk), me.pos.y + EYE + (me.alive ? 0 : -1.2) + Math.sin(bob) * 0.03 * Math.min(1, sp / 6) + R(sk), me.pos.z + R(sk));
  camera.rotation.set(me.pitch + R(sk * 0.3), me.yaw + R(sk * 0.3), me.alive ? roll : 0.5);
  if (!playing) { camera.position.set(Math.sin(t * 0.08) * 13, 8, Math.cos(t * 0.08) * 13); camera.lookAt(0, 1, 0); }
  if (viewModel) {
    kick = Math.max(0, kick - dt * 6);
    viewModel.position.set(0.19 + Math.sin(bob * 0.5) * 0.008, -0.18 + Math.abs(Math.cos(bob * 0.5)) * 0.008, -0.3 + kick * 0.05); viewModel.rotation.x = kick * 0.2; viewModel.visible = me.alive && playing;
    viewModel.userData.spinner.rotation.z += dt * me.spin * 40;
    muzzleT -= dt; muzzleMesh.visible = muzzleT > 0;
  }
  if (centerT > 0) { centerT -= dt; if (centerT <= 0) $('center').textContent = ''; }
  if ((tick++ & 7) === 0) hud();
  renderer.render(scene, camera);
}
applyQuality();
requestAnimationFrame(frame);
createNet(onNet).then((n) => { net = n; });
setInterval(botsCheck, 2000);
if (new URLSearchParams(location.search).has('test')) window.__ip = { me, actors, spawn, fire, select, take, shots, botsCheck, renderer, scene, sun, explosion, railTrail };   // only for automated tests
window.__started = true;
