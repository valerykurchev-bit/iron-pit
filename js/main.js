// Iron Pit: a fast arena deathmatch. Every player simulates themselves and decides their own
// hits; the network just carries states and events (see net.js). Bots fill an empty arena.
import * as THREE from '../lib/three.module.min.js?v=202612231853';
import { EffectComposer } from '../lib/addons/postprocessing/EffectComposer.js?v=202612231853';
import { RenderPass } from '../lib/addons/postprocessing/RenderPass.js?v=202612231853';
import { ShaderPass } from '../lib/addons/postprocessing/ShaderPass.js?v=202612231853';
import { UnrealBloomPass } from '../lib/addons/postprocessing/UnrealBloomPass.js?v=202612231853';
import { OutputPass } from '../lib/addons/postprocessing/OutputPass.js?v=202612231853';
import { RoomEnvironment } from '../lib/addons/environments/RoomEnvironment.js?v=202612231853';
import { loadMap, MAP, HAZ, overlaps, rayBoxes, rayBox, rayNormal, rayCell, cellsNear, breakCells, brokenBits, bitsCells, CELLS, LAMPS, rayLamp, breakLamp, lampBits, bitsLamps, PADS, SPAWNS, PICKUPS, NODES, LINKS, onIce, lavaAt, waterAt } from './map.js?v=202612231853';
import { MAP_DEFS, MAP_IDS } from './maps.js?v=202612231853';
import { gunModel, handsModel, MUZZLE } from './guns.js?v=202612231853';
import { createNet, num, str, vec, roomName } from './net.js?v=202612231853';
import { sfx, unlock, setVolume, at } from './sfx.js?v=202612231853';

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
const BUILD = new URL(import.meta.url).searchParams.get('v') || '0';   // this copy of the game; newer stamps sort higher
const WN = ['pulse', 'scatter', 'twin', 'chain', 'rotary', 'grenade', 'rocket', 'storm', 'rail', 'nova', 'gas tank'];
const W_TANK = 10;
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
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 500);
camera.rotation.order = 'YXZ';
scene.add(camera);
// reflections for the metal on the guns
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
// High quality: bloom on bright things, a soft vignette, then tone mapping
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.4, 1.0);
composer.addPass(bloom);
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv - 0.5; c.rgb *= 1.0 - dot(d, d) * 0.75; gl_FragColor = c; }',
}));
composer.addPass(new OutputPass());
let level = loadMap('foundry', scene, quality);
const ENV_I = { foundry: 0.45, cryo: 0.5, docks: 0.9 };
scene.environmentIntensity = ENV_I[MAP.id];
function applyQuality() {
  const pr = quality === 'low' ? 1 : Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr);
  renderer.shadowMap.enabled = quality !== 'low'; level.sun.castShadow = quality !== 'low';
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  resize();
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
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
  decalI++; m.visible = true; m.material = mat; m.position.copy(p).addScaledVector(n, 0.01); m.lookAt(tmpV2.copy(m.position).add(n)); m.rotateZ(Math.random() * 6.3); m.scale.setScalar(size);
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
  const gun = new THREE.Group(); gun.position.set(0.3, 1.12, -0.18);
  g.add(legL, legR, torso, pack, head, gun);
  for (const o of g.children) o.castShadow = true;
  g.userData = { legL, legR, head, gun, body, gunW: -1 };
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
function physics(a, fwd, side, jump, dt) {
  const v = a.vel, sy = Math.sin(a.yaw), cy = Math.cos(a.yaw);
  let wx = -sy * fwd + cy * side, wz = -cy * fwd - sy * side;
  const wl = Math.hypot(wx, wz); if (wl > 0) { wx /= wl; wz /= wl; }
  const wish = wl > 0 ? (waterAt(a.pos) ? 6 : 9) : 0;
  if (a.ground) {
    const sp = Math.hypot(v.x, v.z), ice = onIce(a.pos);   // ice: almost no grip
    if (sp > 0) { const drop = Math.max(sp, 3) * (ice ? 0.4 : 6) * dt, k = Math.max(sp - drop, 0) / sp; v.x *= k; v.z *= k; }
    accelerate(v, wx, wz, wish, ice ? 2 : 10, dt);
    if (jump) { v.y = JUMP; a.ground = false; if (a === me) sfx.jump(); }
  } else {
    accelerate(v, wx, wz, Math.min(wish, 1.1), 14, dt);   // air strafing
    accelerate(v, wx, wz, wish, 0.6, dt);                  // a little air control
  }
  v.y -= GRAV * dt;
  const wasGround = a.ground, fall = v.y, wet = waterAt(a.pos);
  move(a, dt);
  if (a === me && a.ground && !wasGround && fall < -4) sfx.land();
  if (!wet && waterAt(a.pos)) { const d = me.pos.distanceTo(a.pos); if (d < 30) { if (a === me) sfx.splash(); for (let i = 0; i < 14; i++) smoke.add(tmpV2.set(a.pos.x, a.pos.y + 0.2, a.pos.z), R(2), 3 + Math.random() * 3, R(2), 0xbfe8ff, 0.12, 0.6, 14, 0.5, 0, 0.8); } }
  if (a.ground) for (const p of PADS) if (Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 1.1 && Math.abs(a.pos.y) < 0.3) {
    v.set(p.v[0], p.v[1], p.v[2]); a.ground = false; if (a === me) sfx.pad();
    for (let i = 0; i < 12; i++) sparks.add(tmpV2.set(p.x + R(0.7), 0.2, p.z + R(0.7)), 0, 4 + Math.random() * 4, 0, 0x9ff6ff, 0.12, 0.5, 0, 2);
  }
  if (a.alive && lavaAt(a.pos)) { a.lavaT -= dt; if (a.lavaT <= 0) { a.lavaT = 0.25; damage(a, 12, 'lava', 'lava', null); if (a === me) sfx.lava(); sparkBurst(a.pos.clone().setY(a.pos.y + 0.5), 0xff8a20, 6, 3, 0.1, 0.5); } }
  if (a.pos.y < HAZ.killY && a.alive) damage(a, 999, 'lava', 'lava', null);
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
      let hitT = rayBoxes(s.pos, dir, step); const wn = rayNormal().clone(), wc = rayCell();
      for (const a of actors.values()) {
        if (!a.alive || a.id === s.owner) continue;
        const t = rayActor(s.pos, dir, a, s.kind === 'nova' ? 0.4 : 0.15);
        if (t < hitT) { hitT = t; victim = a; }
      }
      if (hitT < step || s.life <= 0) { done = true; s.cell = !victim && hitT < step ? wc : null; p = s.pos.clone().addScaledVector(dir, Math.min(hitT, step)); n = victim || hitT >= step ? null : wn; }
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
      else if (s.live && n && s.cell) hitCell(s.cell, P.dmg * s.mult, s.owner);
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
  const big = maxDmg > 130; blastCells(p, big ? 4 : 2.5, (big ? 200 : 110) * Math.min(mult, 2), ownerId);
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
  const wall = rayBoxes(o, d, 200), n = rayNormal().clone(), cell = rayCell(), hits = [];
  let best = wall, victim = null;
  for (const a of actors.values()) {
    if (!a.alive || a.id === ownerId) continue;
    const t = rayActor(o, d, a);
    if (t < wall) hits.push(a);
    if (t < best) { best = t; victim = a; }
  }
  return { t: best, victim, wall, cell: victim ? null : cell, n: victim ? null : n, hits: through ? hits : victim ? [victim] : [] };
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
    if (a.kind !== 'remote') shootLamp(o, pd, Math.min(h.t, 120));
    if (h.t < 120) {
      if (h.victim) { for (let k = 0; k < 3; k++) smoke.add(end, R(2), Math.random() * 3, R(2), 0x8a0a0a, 0.09, 0.5, 14, 0.5); out.set(h.victim, (out.get(h.victim) || 0) + dmg); }
      else {
        if (i % (n > 4 ? 2 : 1) === 0) { sparkBurst(end, 0xffd890, 3, 4, 0.045, 0.25, 16); smoke.add(end, h.n.x * 0.6, h.n.y * 0.6 + 0.3, h.n.z * 0.6, 0x8a8478, 0.18, 0.6, 0, 1, 2.5, 0.4); }
        decal(end, h.n, n > 4 ? 0.1 : 0.12, holeMat);
        if (h.cell && a.kind !== 'remote') hitCell(h.cell, dmg, a.id);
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
  if (a === me) { kick = 1; firedT = 0; muzzleFlash(); if (mult > 1) sfx.odHit(); }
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
      if (h.wall < 150) { sparkBurst(end, 0xffffff, 10, 6, 0.06, 0.5); decal(end, h.n || rayNormal(), 0.4, scorchMat); if (local && h.cell) hitCell(h.cell, 100 * mult, a.id); }
      if (local) shootLamp(o, d, Math.min(h.wall, 150));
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

// ---------------------------------------------------------------- breakable walls, gas tanks and lamps
// The player whose shot it was decides what breaks and tells everyone ('br'); others just remove those blocks.
// A gas tank that breaks goes up a moment later: the breaker's game deals the blast damage, and the burning
// patch it leaves hurts whoever stands in it (each game burns its own players).
const CELL_COL = { crate: 0x6c4c2e, wall: 0x4a4650, pillar: 0x5a5650, station: 0x9aa2ac, tank: 0xc8a020, snowrock: 0xd8e2ec, tower: 0xb8b0a4 };
let brQueue = [], lampQueue = [], booms = [], fires = [];
function hitCell(c, dmg, by) { if (!c.alive) return; c.hp -= dmg; if (c.hp <= 0) wreck([c], by); }
function blastCells(p, r, dmg, by) {
  const dead = [];
  for (const [c, d] of cellsNear(p, r)) { c.hp -= dmg * (1 - d / r); if (c.hp <= 0) dead.push(c); }
  if (dead.length) wreck(dead, by);
  for (const L of LAMPS) if (L.alive && L.p.distanceTo(p) < r + 1.5) popLamp(L, true);
}
function wreck(list, by) {
  // a tank that is hit anywhere goes all at once
  const more = [];
  for (const c of list) if (c[6] === 'tank') for (const o of c.g.cells) if (o.alive && o !== c) more.push(o);
  const gone = breakCells(more.length ? [...list, ...more] : list);
  if (!gone.length) return;
  debris(gone, by, true);
  for (const c of gone) brQueue.push(c.id);
}
// effects for blocks that just broke, on every player's screen. `by` is who broke them; `local` is true in the breaker's game.
function debris(gone, by, local) {
  const mid = new THREE.Vector3();
  gone.forEach((c, i) => {
    mid.set((c[0] + c[3]) / 2, (c[1] + c[4]) / 2, (c[2] + c[5]) / 2);
    for (const d of decals) if (d.visible && d.position.x > c[0] - 0.05 && d.position.x < c[3] + 0.05 && d.position.y > c[1] - 0.05 && d.position.y < c[4] + 0.05 && d.position.z > c[2] - 0.05 && d.position.z < c[5] + 0.05) d.visible = false;
    if (c[6] === 'tank' && !c.g.boom) {   // the tank will blow in a moment
      c.g.boom = true; const b = c.g.b;
      booms.push({ t: 0.18, p: new THREE.Vector3((b[0] + b[3]) / 2, b[1] + 0.9, (b[2] + b[5]) / 2), by, local, base: b[1] });
    }
    if (i > 60) return;   // a big blast: effects for the first blocks are plenty
    const col = CELL_COL[c[6]] ?? 0x6a6460;
    chunks(mid, col, i < 20 ? 3 : 1, c);
    for (let k = 0; k < 3; k++) smoke.add(tmpV2.set(mid.x + R(0.4), mid.y + R(0.4), mid.z + R(0.4)), R(4), Math.random() * 5, R(4), col, 0.1 + Math.random() * 0.1, 1.2 + Math.random(), 18, 0.4);
    if (i % 2 === 0) puff(mid, 0x8a8478, 2, 0.8, 1.6, 0.4, 0.3);
  });
  const c = gone[0], d = me.pos.distanceTo(tmpV2.set((c[0] + c[3]) / 2, (c[1] + c[4]) / 2, (c[2] + c[5]) / 2));
  sfx.crumble(at(d, 0).v * Math.min(1, 0.5 + gone.length / 10));
}
function updateBooms(dt) {
  for (let i = booms.length - 1; i >= 0; i--) {
    const b = booms[i]; b.t -= dt; if (b.t > 0) continue;
    booms.splice(i, 1);
    explosion(b.p, null); fireball(b.p, 0xff6a20, 4.5, 0.5); flash(b.p, 0xff7a20, 200, 0.5, 22);
    sfx.tank(at(me.pos.distanceTo(b.p), 0).v);
    // the breaker's game deals the blast (and it can set off the next tank)
    if (b.local) { WI[b.by] = W_TANK; splash(b.p, b.by, null, 0, 120, 5, 8, 1); }
    fires.push({ p: new THREE.Vector3(b.p.x, b.base + 0.05, b.p.z), t: 7, by: b.by, r: 1.8, tick: 0, snd: 0 });
    decal(new THREE.Vector3(b.p.x, b.base + 0.02, b.p.z), UP, 3.2, scorchMat);
  }
  for (let i = fires.length - 1; i >= 0; i--) {
    const f = fires[i]; f.t -= dt; if (f.t <= 0) { fires.splice(i, 1); continue; }
    const k = Math.min(1, f.t / 2);
    // flames and smoke
    for (let n = 0; n < 3; n++) { const a = Math.random() * 6.3, r = Math.random() * f.r * k; sparks.add(tmpV2.set(f.p.x + Math.cos(a) * r, f.p.y + 0.1, f.p.z + Math.sin(a) * r), R(0.4), 1.5 + Math.random() * 2.5, R(0.4), n ? 0xff7a1a : 0xffc040, 0.35 + Math.random() * 0.3, 0.5, -1, 2, 1); }
    if (Math.random() < dt * 8) smoke.add(tmpV2.set(f.p.x + R(f.r), f.p.y + 1.2, f.p.z + R(f.r)), R(0.3), 1.5 + Math.random(), R(0.3), 0x1a1816, 0.5 + Math.random() * 0.4, 2.5, 0, 1, 2.5, 0.35);
    if (Math.random() < dt * 4) flash(tmpV2.set(f.p.x, f.p.y + 1, f.p.z), 0xff7a20, 25 + Math.random() * 25, 0.3, 9);
    if ((f.snd -= dt) <= 0) { f.snd = 0.3; const d = me.pos.distanceTo(f.p); if (d < 25) sfx.crackle(at(d, 0).v); }
    // whoever stands in it burns: 4 damage every 0.25 s (each game burns its own players)
    if ((f.tick -= dt) > 0) continue;
    f.tick = 0.25;
    for (const a of actors.values()) {
      if (a.kind === 'remote' || !a.alive) continue;
      const dx = a.pos.x - f.p.x, dz = a.pos.z - f.p.z;
      if (dx * dx + dz * dz < (f.r * k + 0.3) ** 2 && a.pos.y < f.p.y + 1.2 && a.pos.y > f.p.y - 0.5) damage(a, 4, actors.get(f.by) ? f.by : a.id, W_TANK, null);
    }
  }
}
// ---- falling chunks: real little blocks that tumble and bounce, then sink away
const CHUNKS = 260, chunkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.05 }), CHUNKS);
chunkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); chunkMesh.frustumCulled = false; chunkMesh.castShadow = true; chunkMesh.count = 0; scene.add(chunkMesh);
const chunkList = [], chunkM = new THREE.Matrix4(), chunkQ = new THREE.Quaternion(), chunkE = new THREE.Euler(), chunkS = new THREE.Vector3(), chunkC = new THREE.Color(), HIDE = new THREE.Vector3(0, -999, 0);
let chunkI = 0;
function chunks(p, col, n, cell) {
  for (let k = 0; k < n; k++) {
    const sz = 0.12 + Math.random() * 0.22, pos = new THREE.Vector3(p.x + R(0.4), p.y + R(0.4), p.z + R(0.4));
    const floor = Math.max(cell ? cell.g.b[1] - 0.01 : -50, pos.y - rayBoxes(pos, DOWN, 40));
    const c = { pos, vel: new THREE.Vector3(R(5), 1 + Math.random() * 4, R(5)), rot: new THREE.Vector3(R(6), R(6), R(6)), spin: new THREE.Vector3(R(14), R(14), R(14)), sz, floor, life: 3.5 + Math.random() * 2 };
    const slot = chunkI++ % CHUNKS; chunkList[slot] = c;
    chunkC.setHex(col).multiplyScalar(0.7 + Math.random() * 0.5); chunkMesh.setColorAt(slot, chunkC);
  }
  if (chunkMesh.instanceColor) chunkMesh.instanceColor.needsUpdate = true;
}
function updateChunks(dt) {
  let top = 0;
  for (let i = 0; i < chunkList.length; i++) {
    const c = chunkList[i]; let s = 0;
    if (c && c.life > 0) {
      c.life -= dt; c.vel.y -= 22 * dt; c.pos.addScaledVector(c.vel, dt);
      if (c.pos.y - c.sz / 2 < c.floor) {
        c.pos.y = c.floor + c.sz / 2;
        if (c.vel.y < -1.5) { c.vel.y *= -0.3; c.vel.x *= 0.6; c.vel.z *= 0.6; c.spin.multiplyScalar(0.5); }
        else { c.vel.set(c.vel.x * 0.85, 0, c.vel.z * 0.85); c.spin.multiplyScalar(0.85); }
      }
      c.rot.addScaledVector(c.spin, dt);
      s = c.sz * Math.min(1, c.life / 0.6);
    }
    chunkS.setScalar(Math.max(s, 0.0001));
    if (c) { chunkE.set(c.rot.x, c.rot.y, c.rot.z); chunkQ.setFromEuler(chunkE); }
    chunkM.compose(s > 0 ? c.pos : HIDE, chunkQ, chunkS); chunkMesh.setMatrixAt(i, chunkM);
    if (s > 0) top = i + 1;
  }
  chunkMesh.count = top; chunkMesh.instanceMatrix.needsUpdate = true;
}
// ---- lamps: shoot one and it pops, rains glass and goes dark
function popLamp(L, local) {
  if (!breakLamp(L)) return;
  const d = me.pos.distanceTo(L.p); sfx.glass(at(d, 0).v);
  sparkBurst(L.p, 0xfff0c0, 14, 7, 0.05, 0.6); flash(L.p, 0xfff0d0, 60, 0.12, 10);
  for (let k = 0; k < 10; k++) sparks.add(L.p, R(2.5), -Math.random() * 2, R(2.5), 0xd8f0ff, 0.05, 1.2, 18, 0.4);   // falling glass
  L.sputter = 2 + Math.random() * 4;
  if (local) lampQueue.push(LAMPS.indexOf(L));
}
function shootLamp(o, d, max) { const L = rayLamp(o, d, max); if (L) popLamp(L, true); }
function updateLamps(dt) {
  for (const L of LAMPS) {
    if (L.alive) continue;
    if ((L.sputter -= dt) > 0) { if (L.light.intensity > 0) L.light.intensity = Math.max(0, L.light.intensity - dt * L.i0 * 8); continue; }
    // a broken lamp sparks and flickers now and then
    L.sputter = 3 + Math.random() * 6; L.light.intensity = L.i0 * 0.5;
    sparkBurst(L.p, 0xffe0a0, 6, 4, 0.04, 0.5); const d = me.pos.distanceTo(L.p); if (d < 20) sfx.glass(at(d, 0).v * 0.3);
  }
}
function sendBreaks() {
  while (brQueue.length || lampQueue.length) net?.send('br', { m: MAP.id, c: brQueue.splice(0, 500), l: lampQueue.splice(0, 50) });
}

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
    $('dead').hidden = false; $('deadBy').textContent = self ? (byId === 'lava' ? (a.pos.y < -8 ? 'You fell to your death' : 'You fell in the lava') : 'You blew yourself up') : `Fragged by ${killer.name}`;
    deadAt = performance.now();
  } else if (a.kind === 'bot') a.respawnAt = performance.now() + 2500;
  if (killer === me && a !== me) { sfx.kill(); center(`You fragged ${a.name}`); }
}
function killFeed(victim, killer, w, byId) {
  let text;
  if (byId === 'lava') text = victim.pos.y < -8 ? `${victim.name} fell to their death` : `${victim.name} fell in the lava`;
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

// ---------------------------------------------------------------- pickups
let pickMeshes = [], pickState = [];
function buildPickups() {
  for (const m of pickMeshes) scene.remove(m, m.userData.ring);
  pickState = PICKUPS.map(() => 0);
  pickMeshes = PICKUPS.map((p) => {
  const g = new THREE.Group();
  const mat = (c, basic) => (basic ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.35 }));
  if (p.k === 'health') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.5), mat(0xf1f1f1))); const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.1, 0.14), mat(0xff2a2a, true)), c2 = c1.clone(); c2.rotation.y = Math.PI / 2; c1.position.y = c2.position.y = 0.19; g.add(c1, c2); }
  else if (p.k === 'mega') g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), mat(0x3a8aff)));
  else if (p.k === 'overdrive') { g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), mat(0xc070ff, true))); const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: 0xb050ff, wireframe: true })); g.add(s); }
  else if (p.k === 'armor') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.3), mat(0xffd23a))); const n = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.32), mat(0x6a5010)); n.position.y = 0.15; g.add(n); }
  else if (p.k === 'shard') g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mat(0xffd23a)));
  else if (p.k === 'ammo') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.36), mat(0x3a5a2a))); const s = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.37), mat(0xd6a420)); g.add(s); }
  else { const m = gunModel(PICK_W[p.k]); m.scale.setScalar(1.5); m.position.z = 0.15; g.add(m); }
  g.position.set(p.x, p.y + 0.6, p.z); scene.add(g);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.04, 16), new THREE.MeshBasicMaterial({ color: p.k === 'overdrive' ? 0x7a3aaa : 0x5a4a40 })); ring.position.set(p.x, p.y + 0.02, p.z); scene.add(ring);
  g.userData.ring = ring;
  return g;
  });
}
buildPickups();
function tryPickups(a) {
  for (let i = 0; i < PICKUPS.length; i++) {
    if (pickState[i] > performance.now()) continue;
    const p = PICKUPS[i];
    if (Math.hypot(a.pos.x - p.x, a.pos.z - p.z) > 1 || Math.abs(a.pos.y - p.y) > 1.2) continue;
    if (!take(a, p.k)) continue;
    pickState[i] = performance.now() + p.t * 1000;
    sparkBurst(new THREE.Vector3(p.x, p.y + 0.6, p.z), 0xfff0c0, 10, 3, 0.06, 0.4, -1);
    if (a === me) { sfx.pickup(); net?.send('pk', { k: i, m: MAP.id }); }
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
let viewModel = null, kick = 0, bob = 0, muzzleT = 0, firedT = 9, raiseT = 0, lastYaw = 0, lastPitch = 0, swayX = 0, swayY = 0;
const VM_SCALE = [1.0, 0.9, 0.9, 0.9, 0.8, 0.9, 0.8, 0.9, 0.85, 0.9];
const flashTex = decalTex((g) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.3, 'rgba(255,200,90,.9)'); gr.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = gr; g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 12 : 32; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.fill();
});
const muzzleMesh = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
muzzleMesh.renderOrder = 10;
function muzzleFlash() { muzzleT = 0.05; muzzleMesh.rotation.z = Math.random() * 6.3; muzzleMesh.material.color.set(me.w === 9 || me.w === 5 ? 0x9aff7a : me.w === 0 || me.w === 8 ? 0x9af6ff : me.w === 7 ? 0xffe070 : 0xffffff); }
function buildViewModel() {
  if (viewModel) camera.remove(viewModel);
  const g = gunModel(me.w);
  muzzleMesh.position.set(0, MUZZLE[me.w][1], MUZZLE[me.w][0] - 0.03); muzzleMesh.scale.setScalar(me.w === 2 ? 0.3 : me.w === 8 ? 0.14 : me.w === 0 ? 0.14 : 0.22); g.add(muzzleMesh);
  g.scale.setScalar(VM_SCALE[me.w]); g.rotation.y = 0.05; camera.add(g); viewModel = g;
  g.traverse((m) => { if (m.material && m !== muzzleMesh) { m.renderOrder = 5; m.castShadow = false; } });
  const h = handsModel(me.w, COLORS[me.color]); g.add(h.right, h.left);
  g.traverse((m) => { if (m.material && m !== muzzleMesh) { m.renderOrder = 5; m.castShadow = false; } });
  for (const k of ['spinner', 'pump', 'drum', 'tip', 'bolt']) g.userData[k] = g.getObjectByName(k);
  g.userData.core = g.getObjectByName('novaCore');
  raiseT = 0.3;   // the new gun comes up from below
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
    a.mapId = MAP_DEFS[p.mp] ? p.mp : 'foundry';
    a.away = a.mapId !== MAP.id; a.est = !!p.e;   // still on the last map (or loading)
    // a game from before this check, or an older build: it can't play with us properly, so say so once
    const bv = typeof p.bv === 'string' ? p.bv.slice(0, 16) : '';
    if (!bv || bv < BUILD) { if (!a.toldOld) { a.toldOld = true; feed(`${name} has an old version of the game open and needs to reload the page`); } }
    else if (bv > BUILD) newVersion();
    const alive = !!p.a && !a.away; if (alive && !a.alive) { a.pos.copy(a.net.p); a.mesh.visible = true; } a.alive = alive; if (!alive) a.mesh.visible = false;
    a.frags = num(p.f, -999, 9999) | 0; a.deaths = num(p.d, 0, 9999) | 0;
    return;
  }
  if (t === 'vote') { if (MAP_DEFS[p.m]) round.votes.set(id, p.m); return; }
  if (t === 'rs') { if (a) a.rsAt = performance.now(); onRound(id, p); return; }
  if (t === 'br') {
    if (p.m !== MAP.id) return;
    if (Array.isArray(p.c)) { const gone = breakCells(p.c.slice(0, 3000).map((i) => CELLS[i | 0]).filter(Boolean)); if (gone.length) debris(gone, id, false); }
    if (Array.isArray(p.l)) for (const i of p.l.slice(0, 100)) if (LAMPS[i | 0]) popLamp(LAMPS[i | 0], false);
    return;
  }
  if (!a) return;
  if (a.away && t !== 'msg' && t !== 'die') return;
  if (t === 'f') {   // someone fired: draw it (their client decides the damage)
    const o = new THREE.Vector3().fromArray(vec(p.o)), d = new THREE.Vector3().fromArray(vec(p.d, 1)).normalize(), w = num(p.w, 0, NW - 1) | 0;
    const save = { yaw: a.yaw, pitch: a.pitch, pos: a.pos.clone(), od: a.od, alive: a.alive };
    a.pos.set(o.x, o.y - EYE, o.z); a.yaw = Math.atan2(-d.x, -d.z); a.pitch = Math.asin(Math.max(-1, Math.min(1, d.y))); a.w = w; a.cool = 0; a.seed = (num(p.sd, -1e9, 1e9) | 0) - 1;
    a.alive = true; a.od = p.od ? 1 : 0;
    fire(a);
    a.pos.copy(save.pos); a.yaw = save.yaw; a.pitch = save.pitch; a.od = save.od; a.alive = save.alive;
  } else if (t === 'hit') {
    if (p.t !== net.id) return;
    damage(me, num(p.d, 0, 600), id, num(p.w, 0, NW) | 0, new THREE.Vector3().fromArray(vec(p.k, 30)));
  } else if (t === 'die') {
    if (a.away) { killFeed(a, actors.get(p.by), num(p.w, 0, NW) | 0, p.by === 'lava' ? 'lava' : p.by); return; }
    a.alive = false; if (a.mesh) a.mesh.visible = false; gibs(a);
    const by = p.by === net.id ? me : p.by === 'me' ? a : p.by === 'lava' ? null : actors.get(p.by);
    killFeed(a, by, num(p.w, 0, NW) | 0, p.by === 'lava' ? 'lava' : by ? by.id : 'lava');
    if (by === me) { me.frags++; sfx.kill(); center(`You fragged ${a.name}`); }
    sfx.die(at(me.pos.distanceTo(a.pos), 0).v);
  } else if (t === 'pk') { if (p.m !== MAP.id) return; const k = num(p.k, 0, PICKUPS.length - 1) | 0; pickState[k] = performance.now() + PICKUPS[k].t * 1000; }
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
  if (m.userData.gunW !== a.w) { const gm = gunModel(a.w); gm.scale.setScalar(1.15); m.userData.gun.clear(); m.userData.gun.add(gm); m.userData.gunW = a.w; }
  m.userData.head.rotation.x = a.pitch * 0.6; m.userData.gun.rotation.x = a.pitch;
  m.userData.gun.position.y = 1.12 + a.pitch * 0.2;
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
let nbr = [];
const linkNodes = () => { nbr = NODES.map((_, i) => LINKS.filter((l) => l.includes(i)).map((l) => (l[0] === i ? l[1] : l[0]))); };
linkNodes();
// the smallest danger zone (pit, bridge) the point is in
function avoidAt(p) { let best = null, ba = 1e9; for (const r of HAZ.avoid) if (p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3]) { const ar = (r[2] - r[0]) * (r[3] - r[1]); if (ar < ba) { ba = ar; best = r; } } return best; }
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
  // near a drop or a pit: no strafing or hopping; on a narrow bridge keep to the middle
  const zone = avoidAt(b.pos), nearPit = !!zone;
  if (zone) {
    side = 0;
    const [x0, z0, x1, z1] = zone, w = x1 - x0, h = z1 - z0;
    if (w < h * 0.6 || h < w * 0.6) {
      const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
      const want = w < h ? [((x0 + x1) / 2 - b.pos.x) * 2, Math.sign(NODES[b.node][2] - b.pos.z) || 1] : [Math.sign(NODES[b.node][0] - b.pos.x) || 1, ((z0 + z1) / 2 - b.pos.z) * 2];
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
  else if (b.ground && !HAZ.fall && Math.random() < dt * 0.4) jump = true;
  // where there are drops to fall from: never jump or strafe towards open air (a railing is no excuse to hop)
  if (HAZ.fall && (jump || side) && !floorAhead(b, fwd, side)) {
    jump = false; b.strafe *= -1; side = 0;
    if (!floorAhead(b, fwd, 0)) fwd = 0;
  }
  physics(b, fwd, side, jump && b.ground, dt);
  tryPickups(b);
  if (b.hp > 100) b.hp -= dt;
}
const DOWN = new THREE.Vector3(0, -1, 0), tmpF = new THREE.Vector3();
function floorAhead(b, fwd, side) {
  let wx = -Math.sin(b.yaw) * fwd + Math.cos(b.yaw) * side, wz = -Math.cos(b.yaw) * fwd - Math.sin(b.yaw) * side;
  const l = Math.hypot(wx, wz); if (l < 0.01) return true; wx /= l; wz /= l;
  return rayBoxes(tmpF.set(b.pos.x + wx * 1.8, b.pos.y + 0.5, b.pos.z + wz * 1.8), DOWN, 8) < 8;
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
  if (round.ph === 'vote' && /^Digit[1-9]$/.test(e.code)) { const id = MAP_IDS[+e.code.slice(5) - 1]; if (id) castVote(id); return; }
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
  else if (playing && $('chat').hidden && $('vote').hidden) { $('menu').hidden = false; $('play').textContent = 'Resume'; }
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
  if (!playing) { playing = true; if (!round.synced) round.end = performance.now() + ROUND_MS; spawn(me); }
  botsCheck(); lock();
});

// ---------------------------------------------------------------- rounds and the map vote
// One player's browser keeps the round clock and counts the votes, and tells everyone every 2 seconds.
// It is the lowest id among players already in step with the room ('est'), so a newcomer never takes
// over with a fresh clock; when the host leaves, the next one carries on.
const FRAG_LIMIT = 20, ROUND_MS = 10 * 60 * 1000, VOTE_MS = 15000;
const round = { r: 0, map: 'foundry', ph: 'play', end: performance.now() + ROUND_MS, votes: new Map(), synced: false, est: false, tally: null };
let rsT = 0, connAt = 0;
const myId = () => (net ? net.id : 'me');
function hostId() {
  // Only players whose round messages actually reach me count, and the lowest id among them wins.
  // If the player everyone else follows can't be heard here, I run the round myself.
  const now = performance.now();
  let h = round.est ? myId() : null, known = false;
  for (const [id, a] of actors) {
    if (a.kind !== 'remote' || !a.est) continue;
    known = true;
    if (now - (a.rsAt || -1e9) < 5000 && (h === null || id < h)) h = id;
  }
  if (h !== null) return h;
  // Not in step yet. Start the clock myself only when nobody is running a round, or after a long silence
  // from the ones who say they are. Count from when I got connected, so a slow connection doesn't count.
  if (!net) return myId();
  if (!connAt) return null;
  return now - connAt > (known ? 9000 : 3500) ? myId() : null;
}
const amHost = () => playing && hostId() === myId();
function tallies() {
  const v = Object.fromEntries(MAP_IDS.map((id) => [id, 0]));
  for (const [id, m] of round.votes) if ((id === myId() || actors.has(id)) && v[m] !== undefined) v[m]++;
  return v;
}
function sendRound() { rsT = 2; net?.send('rs', { m: round.map, ph: round.ph === 'vote' ? 1 : 0, t: Math.max(0, Math.round(round.end - performance.now())), r: round.r, v: tallies(), dz: brokenBits(), lz: lampBits() }); }

function roundTick(dt) {
  if (net && net.connected && !connAt) connAt = performance.now();
  if (!amHost()) return;
  round.est = round.synced = true;
  const now = performance.now();
  // (frag counts from the last round can still arrive for a moment after a new one starts)
  if (round.ph === 'play' && (now > round.end || (now - (round.startAt || 0) > 3000 && ranked().some((a) => a.frags >= FRAG_LIMIT)))) startVote();
  else if (round.ph === 'vote' && now > round.end) endVote();
  rsT -= dt; if (rsT <= 0) sendRound();
}
function startVote() { round.ph = 'vote'; round.end = performance.now() + VOTE_MS; round.votes.clear(); round.tally = null; enterVote(); sendRound(); }
function endVote() {
  const v = tallies(); let top = -1, best = [];
  for (const id of MAP_IDS) { if (v[id] > top) { top = v[id]; best = [id]; } else if (v[id] === top) best.push(id); }
  let win;
  if (top === 0) win = MAP_IDS[(MAP_IDS.indexOf(round.map) + 1) % MAP_IDS.length];   // nobody voted: next map
  else { const other = best.filter((id) => id !== round.map); const pool = other.length ? other : best; win = pool[(Math.random() * pool.length) | 0]; }
  newRound(round.r + 1, win, performance.now() + ROUND_MS, true); sendRound();
}
function onRound(id, p) {
  if (!p || typeof p !== 'object') return;
  const r = num(p.r, 0, 1e6) | 0, m = MAP_DEFS[p.m] ? p.m : 'foundry', end = performance.now() + num(p.t, 0, ROUND_MS);
  // Rounds only move forward: a newer round wins whoever sends it, and an older one (from a host whose
  // tab was asleep while the others moved on) is ignored. Otherwise only the host's word counts.
  if (round.synced && r < round.r) return;
  if (id !== hostId() && !(round.synced && r > round.r)) return;
  if (p.ph) {
    if (round.ph !== 'vote' || round.r !== r) { round.r = r; if (m !== MAP.id) switchMap(m); round.map = m; round.ph = 'vote'; round.votes.clear(); enterVote(); }
    round.end = end;
    round.tally = p.v && typeof p.v === 'object' ? Object.fromEntries(MAP_IDS.map((k) => [k, num(p.v[k], 0, 99) | 0])) : null;
  } else if (r !== round.r || m !== round.map || round.ph !== 'play') newRound(r, m, end, round.synced && r !== round.r);
  else round.end = end;
  round.synced = round.est = true;
  if (round.r === r && MAP.id === m) {   // holes made and lamps shot out before I joined
    if (p.dz) for (const c of breakCells(bitsCells(p.dz))) c.g.boom = true;
    for (const L of bitsLamps(p.lz)) breakLamp(L);
  }
}
function newRound(r, map, end, reset) {
  Object.assign(round, { r, map, ph: 'play', end, tally: null, startAt: performance.now() }); round.votes.clear();
  if (reset) for (const a of actors.values()) if (a.kind !== 'remote') { a.frags = 0; a.deaths = 0; }
  if (map !== MAP.id || reset) switchMap(map);   // a new round also rebuilds every broken wall
  leaveVote();
  if (reset && playing) center(`Round ${r + 1}: ${MAP.name}`);
}
function switchMap(id) {
  level = loadMap(id, scene, quality); round.map = MAP.id;
  scene.environmentIntensity = ENV_I[MAP.id] ?? 0.6;
  renderer.shadowMap.enabled = quality !== 'low';
  buildPickups(); linkNodes();
  for (const s of shots) { scene.remove(s.mesh); s.mesh.material.dispose(); } shots.length = 0; brQueue = []; lampQueue = []; booms = []; fires = []; chunkList.length = 0; chunkMesh.count = 0;
  for (const d of decals) d.visible = false;
  for (const a of actors.values()) if (a.kind === 'remote' && a.mesh) { a.alive = false; a.mesh.visible = false; }
  respawnAll();
  $('mapLine').textContent = `Map: ${MAP.name}`;
}
function respawnAll() {
  for (const a of actors.values()) if (a.kind === 'bot') { spawn(a); a.node = nearestNode(a.pos); a.target = null; }
  if (playing) spawn(me);
}
function castVote(id) { round.votes.set(myId(), id); net?.send('vote', { m: id }); sfx.weapon(); voteUi(); }
function enterVote() {
  if (!playing) return;
  $('vote').hidden = false; $('hud').hidden = true; mouseDown = false;
  if (document.pointerLockElement) document.exitPointerLock();
  const best = ranked()[0];
  $('voteWin').textContent = best ? `${best === me ? 'You win' : `${best.name} wins`} the round with ${best.frags} frag${best.frags === 1 ? '' : 's'}` : '';
  renderBoard('voteRows');
  const el = $('voteMaps'); el.innerHTML = '';
  MAP_IDS.forEach((id, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = `mapCard m-${id}`; b.dataset.id = id;
    const k = document.createElement('i'); k.textContent = i + 1;
    const h = document.createElement('b'); h.textContent = MAP_DEFS[id].name;
    const pp = document.createElement('small'); pp.textContent = MAP_DEFS[id].blurb;
    const n = document.createElement('span'); n.className = 'votes';
    b.append(k, h, pp, n); b.onclick = () => castVote(id); el.append(b);
  });
  voteUi();
}
function voteUi() {
  if ($('vote').hidden) return;
  $('voteT').textContent = Math.max(0, Math.ceil((round.end - performance.now()) / 1000));
  const v = amHost() ? tallies() : round.tally || tallies(), mine = round.votes.get(myId());
  for (const b of $('voteMaps').children) {
    const n = v[b.dataset.id] || 0; b.querySelector('.votes').textContent = `${n} vote${n === 1 ? '' : 's'}`;
    b.classList.toggle('mine', mine === b.dataset.id); b.classList.toggle('cur', round.map === b.dataset.id);
  }
}
function leaveVote() {
  if ($('vote').hidden) return;
  $('vote').hidden = true;
  if (playing) { $('hud').hidden = false; $('menu').hidden = true; }
}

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
  const left = Math.max(0, round.end - performance.now()) / 1000, clock = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  const away = [...actors.values()].filter((a) => a.kind === 'remote' && a.away);
  $('roomInfo').textContent = `${room === 'main' ? 'Main arena' : `Arena "${room}"`} · ${n} player${n === 1 ? '' : 's'} · ${MAP.name} · ${round.ph === 'vote' ? 'map vote' : `${clock} left`} · first to ${FRAG_LIMIT}${net && !net.connected ? ' · connecting…' : ''}${away.length ? ` · ${away.length === 1 ? `${away[0].name} is` : `${away.length} players are`} on another map` : ''}`;
  if (round.ph === 'vote') voteUi();
  if (!me.alive) $('deadHint').textContent = performance.now() - deadAt > 1200 ? 'Click or press Space to respawn' : 'Respawning…';
  if (!$('board').hidden) renderBoard();
}
function ranked() { return [...actors.values()].filter((a) => (a.kind !== 'remote' || a.net) && !a.away).sort((a, b) => b.frags - a.frags || a.deaths - b.deaths); }
function renderBoard(into = 'boardRows') {
  const rows = ranked();
  const tb = $(into); tb.innerHTML = '';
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
  roundTick(dt);
  if (brQueue.length || lampQueue.length) { if (net) sendBreaks(); else { brQueue = []; lampQueue = []; } }
  const frozen = round.ph === 'vote';
  if (playing) {
    if (frozen) { me.vel.set(0, 0, 0); }
    else if (me.alive) {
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
    if (!frozen) for (const a of actors.values()) if (a.kind === 'bot') { const n = Math.ceil(dt / 0.01); for (let i = 0; i < n; i++) updateBot(a, dt / n); }
    sendT -= dt;
    if (sendT <= 0 && net) {
      sendT = 1 / 15;
      net.send('st', { n: me.name, c: me.color, p: [me.pos.x, me.pos.y, me.pos.z].map(r2), v: [me.vel.x, me.vel.y, me.vel.z].map(r2), y: r3(me.yaw), pt: r3(me.pitch), w: me.w, a: me.alive ? 1 : 0, f: me.frags, d: me.deaths, o: me.od > 0 ? 1 : 0, mp: MAP.id, e: round.est ? 1 : 0, bv: BUILD });
    }
  }
  for (const a of actors.values()) { if (a.kind === 'remote') updateRemote(a, dt); if (a.mesh && a.alive) poseMesh(a, t); }
  updateShots(dt); updateFx(dt); updateBooms(dt); updateChunks(dt); updateLamps(dt); sparks.update(dt); smoke.update(dt);
  level.update(t);
  pickMeshes.forEach((m, i) => { m.visible = pickState[i] <= performance.now(); m.rotation.y = t * 1.5; m.position.y = PICKUPS[i].y + 0.6 + Math.sin(t * 2 + i) * 0.1; });
  for (const p of PADS) p.mesh.material.color.setHSL(0.52, 1, 0.6 + Math.sin(t * 6) * 0.2);
  for (const l of HAZ.lava) if (Math.random() < dt * 3) sparks.add(tmpV2.set(l.x0 + Math.random() * (l.x1 - l.x0), l.y + 0.2, l.z0 + Math.random() * (l.z1 - l.z0)), R(0.5), 2 + Math.random() * 2, R(0.5), 0xffa030, 0.12, 0.8, 4);   // lava embers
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
    raiseT = Math.max(0, raiseT - dt); firedT += dt;
    // the gun lags a little behind fast turns
    let dy = me.yaw - lastYaw; dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
    swayX += (Math.max(-0.05, Math.min(0.05, -dy * 0.6)) - swayX) * Math.min(1, dt * 12); swayY += (Math.max(-0.04, Math.min(0.04, (me.pitch - lastPitch) * 0.5)) - swayY) * Math.min(1, dt * 12);
    lastYaw = me.yaw; lastPitch = me.pitch;
    const rz = raiseT / 0.3;
    viewModel.position.set(0.2 + Math.sin(bob * 0.5) * 0.008 + swayX, -0.19 + Math.abs(Math.cos(bob * 0.5)) * 0.008 - rz * rz * 0.25 + swayY - Math.min(0.03, me.vel.y * -0.002), -0.38 + kick * 0.05);
    viewModel.rotation.set(kick * 0.2 - rz * 0.6, 0.05 + swayX * 2, swayX * -3);
    viewModel.visible = me.alive && playing;
    const u = viewModel.userData;
    if (u.pump) { const f = firedT < 0.15 ? 0 : firedT < 0.32 ? (firedT - 0.15) / 0.17 : firedT < 0.5 ? 1 - (firedT - 0.32) / 0.18 : 0; u.pump.position.z = f * 0.09; }   // rack the pump
    if (u.drum) u.drum.rotation.z = ((me.ammo.grenades | 0) + 1 - Math.min(1, Math.max(0, (firedT - 0.1) / 0.25))) * Math.PI / 3;              // turn to the next chamber
    if (u.tip) u.tip.visible = firedT > 0.6;                                                                                          // reload the tube
    if (u.bolt) u.bolt.position.z = firedT < 0.06 ? 0.03 : 0;
    if (viewModel.userData.spinner) viewModel.userData.spinner.rotation.z += dt * me.spin * 40;
    if (viewModel.userData.core) viewModel.userData.core.scale.setScalar(1 + (me.chargeT > 0 ? (0.8 - me.chargeT) * 0.8 : 0) + Math.sin(t * 6) * 0.06);
    muzzleT -= dt; muzzleMesh.visible = muzzleT > 0;
  }
  if (centerT > 0) { centerT -= dt; if (centerT <= 0) $('center').textContent = ''; }
  if ((tick++ & 7) === 0) hud();
  if (quality === 'low') renderer.render(scene, camera); else composer.render(dt);
}
applyQuality();
requestAnimationFrame(frame);
createNet(onNet).then((n) => { net = n; });
// ---- updates: a tab left open keeps running the old game. Look for a new version every two minutes,
// and reload when it's safe: in the menu, or while I'm dead.
let updating = false;
function newVersion() {
  if (updating) return;
  updating = true; $('update').hidden = false;
}
setInterval(() => {
  if (updating) { if (!playing || (!me.alive && round.ph !== 'vote')) location.reload(); return; }
  if (Math.random() < 1 / 120) fetch('index.html?nc=' + Date.now(), { cache: 'no-store' }).then((r) => r.text()).then((h) => { const v = /main\.js\?v=(\d+)/.exec(h); if (v && v[1] > BUILD) newVersion(); }).catch(() => {});
}, 1000);
$('updateNow').onclick = () => location.reload();
setInterval(botsCheck, 2000);
if (new URLSearchParams(location.search).has('test')) window.__ip = { me, actors, spawn, fire, select, take, shots, botsCheck, renderer, scene, get sun() { return level.sun; }, explosion, railTrail, switchMap, round, MAP, HAZ, CELLS, blastCells, hitCell, LAMPS, popLamp, get fires() { return fires; }, startVote, endVote, castVote, get net() { return net; } };   // only for automated tests
window.__started = true;
