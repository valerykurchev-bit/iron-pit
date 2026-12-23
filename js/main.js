// Iron Pit: a fast arena deathmatch. Every player simulates themselves and decides their own
// hits; the network just carries states and events (see net.js). Bots fill an empty arena.
import * as THREE from '../lib/three.module.min.js?v=202612231542';
import { buildMap, overlaps, rayBoxes, rayBox, PADS, SPAWNS, PICKUPS, NODES, LINKS, LAVA_Y } from './map.js?v=202612231542';
import { createNet, num, str, vec, roomName } from './net.js?v=202612231542';
import { sfx, unlock, setVolume, at } from './sfx.js?v=202612231542';

const $ = (id) => document.getElementById(id);
const COLORS = ['#ff6a1a', '#29e0ff', '#7aff5a', '#ff3a6a', '#ffd23a', '#b77aff', '#f1e6d6', '#3a8aff'];
const BOT_NAMES = ['Slag', 'Rivet', 'Cinder', 'Grinder', 'Hex', 'Bolt', 'Ashcan', 'Torque'];

// ---------------------------------------------------------------- weapons
const WEAPONS = [
  { name: 'Pulse pistol', short: 'Pulse', rate: 0.3, ammo: null },
  { name: 'Scattergun', short: 'Scatter', rate: 0.95, ammo: 'shells' },
  { name: 'Rocket launcher', short: 'Rockets', rate: 0.8, ammo: 'rockets' },
  { name: 'Rail lance', short: 'Rail', rate: 1.5, ammo: 'slugs' },
];
const MAXAMMO = { shells: 50, rockets: 25, slugs: 20 };
const ICON = ['pulse', 'scatter', 'rocket', 'rail'];

// ---------------------------------------------------------------- renderer
if (matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches) { $('mobile').hidden = false; $('menu').hidden = true; }
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 200);
camera.rotation.order = 'YXZ';
scene.add(camera);
const { lavaTex } = buildMap(scene);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- actors (me, other players, bots)
const HW = 0.4, HT = 1.75, EYE = 1.55, STEP = 0.55, GRAV = 22, JUMP = 7.6;
let profile = {}; try { profile = JSON.parse(localStorage.getItem('ironpit.profile') || '{}'); } catch (e) {}
const actors = new Map();
function newActor(id, name, color, kind) {
  return { id, name, color, kind, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, ground: false,
    hp: 100, armor: 0, alive: false, w: 0, has: [true, false, false, false], ammo: { shells: 0, rockets: 0, slugs: 0 },
    cool: 0, frags: 0, deaths: 0, protect: 0, lavaT: 0, mesh: null, target: null };
}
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
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), body); head.add(skull);
  const vis = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.05), visor); vis.position.set(0, 0.02, -0.18); head.add(vis);
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.6), dark); gun.position.set(0.3, 1.15, -0.3);
  g.add(legL, legR, torso, pack, head, gun);
  g.userData = { legL, legR, head, gun };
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
function giveMesh(a) {
  if (a.mesh) { scene.remove(a.mesh); }
  a.mesh = charMesh(a.color); a.mesh.add(nameTag(a.name, a.color)); a.meshKey = a.name + a.color;
}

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
  const wish = wl > 0 ? 9 : 0;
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
  const wasGround = a.ground;
  move(a, dt);
  if (a === me && a.ground && !wasGround && v.y === 0) sfx.land();
  // jump pads
  if (a.ground) for (const p of PADS) if (Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 1.1 && Math.abs(a.pos.y) < 0.3) {
    v.set(p.v[0], p.v[1], p.v[2]); a.ground = false; if (a === me) sfx.pad();
  }
  // lava
  if (a.pos.y < LAVA_Y && a.alive) { a.lavaT -= dt; if (a.lavaT <= 0) { a.lavaT = 0.25; damage(a, 12, 'lava', 'lava', null); if (a === me) sfx.lava(); } }
}
function move(a, dt) {
  const p = a.pos, v = a.vel;
  // vertical
  p.y += v.y * dt; a.ground = false;
  let b = box(p);
  if (b) { if (v.y <= 0) { p.y = b[4]; a.ground = true; } else p.y = b[1] - HT - 0.001; v.y = 0; }
  else if (v.y <= 0) { p.y -= 0.02; if (box(p)) a.ground = true; p.y += 0.02; }   // resting on a surface
  // horizontal, one axis at a time, stepping up stairs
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
const fx = [];   // { mesh, vel, life, max, kind }
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
function particle(pos, vel, color, size, life, grav = 18) {
  const m = new THREE.Mesh(boxGeo, new THREE.MeshBasicMaterial({ color })); m.scale.setScalar(size); m.position.copy(pos);
  scene.add(m); fx.push({ mesh: m, vel, life, max: life, grav });
}
function burst(pos, color, n, speed, size = 0.08, life = 0.6) {
  for (let i = 0; i < n; i++) particle(pos, new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed * 0.8, (Math.random() - 0.5) * speed), color, size * (0.6 + Math.random()), life * (0.6 + Math.random() * 0.6));
}
const flashLights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffa040, 0, 12, 1.5); scene.add(l); return { l, t: 0 }; });
let flashI = 0;
function flash(pos, color, power, dur) { const f = flashLights[flashI++ % flashLights.length]; f.l.position.copy(pos); f.l.color.set(color); f.l.intensity = power; f.max = power; f.t = dur; f.d = dur; }
function explosion(pos) {
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.9 }));
  ball.position.copy(pos); scene.add(ball); fx.push({ mesh: ball, vel: null, life: 0.35, max: 0.35, grow: 3.4 });
  burst(pos, 0xff6a1a, 22, 14, 0.12, 0.7); burst(pos, 0x333333, 10, 6, 0.2, 1.2);
  flash(pos, 0xff8a30, 80, 0.35);
}
function beam(from, to, color, width, life) {
  const len = from.distanceTo(to), g = new THREE.BoxGeometry(width, width, len);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
  m.position.copy(from).lerp(to, 0.5); m.lookAt(to); scene.add(m); fx.push({ mesh: m, vel: null, life, max: life, fade: true });
}
function gibs(a) { const p = a.pos.clone(); p.y += 1; burst(p, 0x8a1010, 18, 10, 0.18, 1.4); burst(p, new THREE.Color(COLORS[a.color]).getHex(), 8, 9, 0.22, 1.4); }
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.life -= dt; const k = Math.max(0, f.life / f.max);
    if (f.vel) { f.vel.y -= f.grav * dt; f.mesh.position.addScaledVector(f.vel, dt); if (f.mesh.position.y < -3) f.vel.set(0, 0, 0); f.mesh.scale.multiplyScalar(0.995); }
    if (f.grow) { f.mesh.scale.setScalar(0.5 + (1 - k) * f.grow); f.mesh.material.opacity = k; }
    if (f.fade) f.mesh.material.opacity = k;
    if (f.life <= 0) { scene.remove(f.mesh); f.mesh.material.dispose(); if (f.grow || f.fade) f.mesh.geometry.dispose(); fx.splice(i, 1); }
  }
  for (const f of flashLights) if (f.t > 0) { f.t -= dt; f.l.intensity = Math.max(0, f.max * (f.t / f.d)); }
}

// ---------------------------------------------------------------- projectiles
const shots = [];   // { kind: 'pulse'|'rocket', owner, pos, vel, mesh, live (owner simulates damage), life }
const pulseGeo = new THREE.SphereGeometry(0.12, 8, 6), rocketGeo = new THREE.BoxGeometry(0.14, 0.14, 0.5);
function spawnShot(kind, ownerId, o, d, live) {
  const speed = kind === 'rocket' ? 26 : 48;
  const mesh = new THREE.Mesh(kind === 'rocket' ? rocketGeo : pulseGeo, new THREE.MeshBasicMaterial({ color: kind === 'rocket' ? 0xffd0a0 : 0x6af6ff }));
  mesh.position.copy(o); mesh.lookAt(o.clone().add(d)); scene.add(mesh);
  shots.push({ kind, owner: ownerId, pos: o.clone(), vel: d.clone().multiplyScalar(speed), mesh, live, life: 4, trail: 0 });
}
const tmpV = new THREE.Vector3();
function updateShots(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i], step = s.vel.length() * dt, dir = tmpV.copy(s.vel).normalize();
    s.life -= dt;
    let hitT = rayBoxes(s.pos, dir, step), victim = null;
    for (const a of actors.values()) {
      if (!a.alive || a.id === s.owner) continue;
      const t = rayActor(s.pos, dir, a, 0.15);
      if (t < hitT) { hitT = t; victim = a; }
    }
    if (hitT < step || s.life <= 0) {
      const p = s.pos.clone().addScaledVector(dir, Math.min(hitT, step));
      if (s.kind === 'rocket') { explosion(p); const d = me.pos.distanceTo(p); const { v, pan } = at(d, 0); sfx.boom(v, pan); if (s.live) splash(p, s.owner, victim); }
      else { burst(p, 0x6af6ff, 6, 5, 0.06, 0.3); if (s.live && victim) hurt(victim, 18, s.owner, 0, dir.clone().multiplyScalar(2)); }
      scene.remove(s.mesh); s.mesh.material.dispose(); shots.splice(i, 1); continue;
    }
    s.pos.addScaledVector(s.vel, dt); s.mesh.position.copy(s.pos);
    s.trail -= dt;
    if (s.trail <= 0) { s.trail = 0.02; particle(s.pos, new THREE.Vector3(0, 0.5, 0), s.kind === 'rocket' ? 0x888888 : 0x29a0c0, s.kind === 'rocket' ? 0.14 : 0.06, 0.4, 0); }
  }
}
function splash(p, ownerId, direct) {
  if (direct) hurt(direct, 100, ownerId, 2, new THREE.Vector3().subVectors(direct.pos, p).setY(0.5).normalize().multiplyScalar(9));
  for (const a of actors.values()) {
    if (!a.alive || a === direct) continue;
    const c = a.pos.clone(); c.y += 0.9;
    const d = c.distanceTo(p); if (d > 3.6) continue;
    const k = 1 - d / 3.6, own = a.id === ownerId;
    const push = new THREE.Vector3().subVectors(c, p).normalize().multiplyScalar(14 * k + 4);
    if (own) push.multiplyScalar(0.6);    // rocket jumps: about 6 m with a jump
    hurt(a, Math.round(90 * k * (own ? 0.5 : 1)), ownerId, 2, push);
  }
}
// ray against an actor's box; returns distance or Infinity
function rayActor(o, d, a, pad = 0) {
  const p = a.pos; return rayBox(o, d, p.x - HW - pad, p.y - pad, p.z - HW - pad, p.x + HW + pad, p.y + HT + pad, p.z + HW + pad);
}
function hitscan(o, d, ownerId) {
  let best = rayBoxes(o, d, 200), victim = null;
  for (const a of actors.values()) { if (!a.alive || a.id === ownerId) continue; const t = rayActor(o, d, a); if (t < best) { best = t; victim = a; } }
  return { t: best, victim };
}

// ---------------------------------------------------------------- firing
function eyeOf(a) { return new THREE.Vector3(a.pos.x, a.pos.y + EYE, a.pos.z); }
function dirOf(yaw, pitch) { return new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); }
function fire(a) {
  const W = WEAPONS[a.w];
  if (a.cool > 0 || !a.alive) return;
  if (W.ammo && a.ammo[W.ammo] <= 0) { if (a === me) { sfx.empty(); a.cool = 0.3; autoSwitch(a); } return; }
  if (W.ammo) a.ammo[W.ammo]--;
  a.cool = W.rate;
  const o = eyeOf(a), d = dirOf(a.yaw, a.pitch);
  const muzzle = o.clone().addScaledVector(d, 0.5); if (a === me) { muzzle.y -= 0.2; muzzle.addScaledVector(new THREE.Vector3(Math.cos(a.yaw), 0, -Math.sin(a.yaw)), 0.2); kick = 1; }
  const local = a.kind !== 'remote';
  const dist = me.pos.distanceTo(a.pos), loud = a === me ? 1 : at(dist, 0).v;
  if (a.w === 0) { spawnShot('pulse', a.id, muzzle, d, local); sfx.pistol(loud); flash(muzzle, 0x6af6ff, 8, 0.08); }
  else if (a.w === 2) { spawnShot('rocket', a.id, muzzle, d, local); sfx.rocket(loud); flash(muzzle, 0xffa040, 15, 0.1); }
  else if (a.w === 1) {
    sfx.scatter(loud); flash(muzzle, 0xffd080, 20, 0.08);
    const r = seeded(a.seed = (a.seed || 1) + 1), dmg = new Map();
    for (let i = 0; i < 10; i++) {
      const pd = d.clone().add(new THREE.Vector3((r() - 0.5) * 0.14, (r() - 0.5) * 0.14, (r() - 0.5) * 0.14)).normalize();
      const h = hitscan(o, pd, a.id), end = o.clone().addScaledVector(pd, Math.min(h.t, 60));
      beam(muzzle, end, 0xffe0a0, 0.015, 0.08); if (h.t < 60) burst(end, h.victim ? 0x8a1010 : 0xbbaa88, 2, 3, 0.05, 0.3);
      if (h.victim) dmg.set(h.victim, (dmg.get(h.victim) || 0) + 7);
    }
    if (local) for (const [v, n] of dmg) hurt(v, n, a.id, 1, d.clone().multiplyScalar(n * 0.08));
  } else if (a.w === 3) {
    sfx.rail(loud);
    const h = hitscan(o, d, a.id), end = o.clone().addScaledVector(d, Math.min(h.t, 120));
    beam(muzzle, end, new THREE.Color(COLORS[a.color]).getHex(), 0.06, 0.7); beam(muzzle, end, 0xffffff, 0.02, 0.4);
    burst(end, 0xffffff, 8, 6, 0.06, 0.4);
    if (local && h.victim) hurt(h.victim, 100, a.id, 3, d.clone().multiplyScalar(3));
  }
  if (a === me) net?.send('f', { w: a.w, o: [o.x, o.y, o.z].map(r2), d: [d.x, d.y, d.z].map(r3), sd: a.seed || 0 });
}
const r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;
function seeded(s) { return () => { s = (s * 1664525 + 1013904223) | 0; return ((s >>> 0) % 10000) / 10000; }; }
function autoSwitch(a) { for (const w of [2, 3, 1, 0]) if (a.has[w] && (!WEAPONS[w].ammo || a.ammo[WEAPONS[w].ammo] > 0)) { select(a, w); return; } }
function select(a, w) { if (a.w === w || !a.has[w]) return; a.w = w; a.cool = Math.max(a.cool, 0.25); if (a === me) { sfx.weapon(); buildViewModel(); } }

// ---------------------------------------------------------------- damage
// The shooter decides a hit. On another player's screen it is sent to them; bots and I take it here.
function hurt(victim, dmg, byId, w, push) {
  if (dmg <= 0) return;
  if (byId === 'me' && victim !== me) { hitMarker(); }
  if (victim.kind === 'remote') { net?.send('hit', { t: victim.id, d: dmg, w, k: [push.x, push.y, push.z].map(r2) }); return; }
  damage(victim, dmg, byId, w, push);
}
function damage(a, dmg, byId, w, push) {
  if (!a.alive || (a.protect > 0 && byId !== 'lava')) return;
  const save = Math.min(a.armor, Math.round(dmg * 0.66)); a.armor -= save; a.hp -= dmg - save;
  if (push) a.vel.add(push);
  if (a === me) { sfx.hurt(); $('hurt').classList.add('on'); setTimeout(() => $('hurt').classList.remove('on'), 60); }
  if (a.kind === 'bot' && byId !== a.id) a.target = actors.get(byId) || a.target;
  if (a.hp <= 0) die(a, byId, w);
}
function die(a, byId, w) {
  a.alive = false; a.hp = 0; a.deaths++;
  const killer = actors.get(byId);
  const self = !killer || killer === a;
  if (self) a.frags--; else if (killer.kind !== 'remote') killer.frags++;
  gibs(a); if (a.mesh) a.mesh.visible = false;
  const d = me.pos.distanceTo(a.pos); if (a !== me) sfx.die(at(d, 0).v);
  killFeed(a, killer, w, byId);
  if (a === me) {
    sfx.die(); net?.send('die', { by: byId === 'lava' ? 'lava' : self ? 'me' : byId, w });
    $('dead').hidden = false; $('deadBy').textContent = self ? (byId === 'lava' ? 'You fell in the lava' : 'You blew yourself up') : `Fragged by ${killer.name}`;
    deadAt = performance.now();
  } else if (a.kind === 'bot') { a.respawnAt = performance.now() + 2500; }
  if (killer === me && a !== me) { sfx.kill(); center(`You fragged ${a.name}`); }
}
const WN = ['pulse', 'scatter', 'rocket', 'rail'];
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
  // the spawn point furthest from everyone else
  let best = SPAWNS[0], bd = -1;
  for (const s of SPAWNS) {
    let d = 99; for (const o of actors.values()) if (o !== a && o.alive) d = Math.min(d, Math.hypot(o.pos.x - s.x, o.pos.y - s.y, o.pos.z - s.z));
    d += Math.random() * 6; if (d > bd) { bd = d; best = s; }
  }
  a.pos.set(best.x, best.y + 0.01, best.z); a.vel.set(0, 0, 0); a.yaw = best.yaw; a.pitch = 0;
  a.hp = 100; a.armor = 0; a.alive = true; a.w = 0; a.has = [true, false, false, false]; a.ammo = { shells: 0, rockets: 0, slugs: 0 }; a.protect = 1; a.cool = 0.3;
  if (a.mesh) a.mesh.visible = true;
  if (a === me) { $('dead').hidden = true; buildViewModel(); }
}

// ---------------------------------------------------------------- pickups
const pickMeshes = PICKUPS.map((p) => {
  const g = new THREE.Group();
  const mat = (c, basic) => (basic ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.35 }));
  if (p.k === 'health') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.5), mat(0xf1f1f1))); const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.1, 0.14), mat(0xff2a2a, true)), c2 = c1.clone(); c2.rotation.y = Math.PI / 2; c1.position.y = c2.position.y = 0.19; g.add(c1, c2); }
  else if (p.k === 'mega') g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), mat(0x3a8aff)));
  else if (p.k === 'armor') { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.3), mat(0xffd23a))); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.32), mat(0x6a5010))); }
  else if (p.k === 'ammo') g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.34), mat(0x4a8a3a)));
  else {
    const c = { scatter: 0xd08a3a, rocket: 0xff5a2a, rail: 0x29e0ff }[p.k];
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, p.k === 'rail' ? 1.2 : 0.8), mat(c)));
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.14), mat(0x2a2624)); grip.position.set(0, -0.18, 0.15); g.add(grip);
  }
  g.position.set(p.x, p.y + 0.6, p.z); scene.add(g);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.04, 16), new THREE.MeshBasicMaterial({ color: 0x5a4a40 })); ring.position.set(p.x, p.y + 0.02, p.z); scene.add(ring);
  return g;
});
const pickState = PICKUPS.map(() => 0);   // respawn time (ms), 0 = available
function tryPickups(a) {
  for (let i = 0; i < PICKUPS.length; i++) {
    if (pickState[i] > performance.now()) continue;
    const p = PICKUPS[i];
    if (Math.hypot(a.pos.x - p.x, a.pos.z - p.z) > 1 || Math.abs(a.pos.y - p.y) > 1.2) continue;
    if (!take(a, p.k)) continue;
    pickState[i] = performance.now() + p.t * 1000;
    if (a === me) { sfx.pickup(); net?.send('pk', { k: i }); }
  }
}
function take(a, k) {
  const add = (t, n) => { const before = a.ammo[t]; a.ammo[t] = Math.min(MAXAMMO[t], a.ammo[t] + n); return a.ammo[t] > before; };
  if (k === 'health') { if (a.hp >= 100) return false; a.hp = Math.min(100, a.hp + 25); return true; }
  if (k === 'mega') { if (a.hp >= 200) return false; a.hp = Math.min(200, a.hp + 100); if (a === me) center('Mega health!'); return true; }
  if (k === 'armor') { if (a.armor >= 150) return false; a.armor = Math.min(150, a.armor + 50); return true; }
  if (k === 'ammo') return add('shells', 10) | add('rockets', 4) | add('slugs', 3);
  const w = { scatter: 1, rocket: 2, rail: 3 }[k], t = WEAPONS[w].ammo;
  const had = a.has[w]; a.has[w] = true; const got = add(t, { scatter: 12, rocket: 6, rail: 6 }[k]);
  if (!had) { if (a === me) center(WEAPONS[w].name); if (a.w === 0 || a.kind === 'bot') select(a, w); }
  return got || !had;
}

// ---------------------------------------------------------------- view model (my gun)
let viewModel = null, kick = 0, bob = 0;
function buildViewModel() {
  if (viewModel) camera.remove(viewModel);
  const g = new THREE.Group(), dark = new THREE.MeshLambertMaterial({ color: 0x3a3634 }), col = [0x29e0ff, 0xd08a3a, 0xff5a2a, 0x29e0ff][me.w];
  const accent = new THREE.MeshBasicMaterial({ color: col });
  const len = [0.45, 0.6, 0.7, 0.85][me.w], w = [0.08, 0.12, 0.16, 0.08][me.w];
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(w, w, len), dark); barrel.position.z = -len / 2; g.add(barrel);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, 0.02, len * 0.6), accent); stripe.position.set(0, w / 2, -len / 2); g.add(stripe);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.08), dark); grip.position.set(0, -0.08, -0.14); g.add(grip);
  if (me.w === 1) { const b2 = barrel.clone(); b2.position.x = 0.1; g.add(b2); }
  if (me.w === 3) { for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.03), accent); r.position.z = -0.2 - i * 0.15; g.add(r); } }
  g.scale.setScalar(0.62); g.position.set(0.17, -0.16, -0.3); camera.add(g); viewModel = g;
}
camera.add(new THREE.PointLight(0xffffff, 1.2, 3, 2));   // light the gun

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
    a.yaw = num(p.y, -100, 100); a.pitch = num(p.pt, -2, 2); a.w = num(p.w, 0, 3) | 0;
    const alive = !!p.a; if (alive && !a.alive) { a.pos.copy(a.net.p); a.mesh.visible = true; } a.alive = alive; if (!alive) a.mesh.visible = false;
    a.frags = num(p.f, -999, 9999) | 0; a.deaths = num(p.d, 0, 9999) | 0;
    return;
  }
  if (!a) return;
  if (t === 'f') {   // someone fired: draw it (their client decides the damage)
    const o = new THREE.Vector3().fromArray(vec(p.o)), d = new THREE.Vector3().fromArray(vec(p.d, 1)).normalize(), w = num(p.w, 0, 3) | 0;
    const save = { yaw: a.yaw, pitch: a.pitch, pos: a.pos.clone() };
    a.pos.set(o.x, o.y - EYE, o.z); a.yaw = Math.atan2(-d.x, -d.z); a.pitch = Math.asin(Math.max(-1, Math.min(1, d.y))); a.w = w; a.cool = 0; a.seed = (num(p.sd, -1e9, 1e9) | 0) - 1;
    a.ammo = { shells: 9, rockets: 9, slugs: 9 }; a.alive = true;
    fire(a);
    a.pos.copy(save.pos); a.yaw = save.yaw; a.pitch = save.pitch;
  } else if (t === 'hit') {
    if (p.t !== net.id) return;
    damage(me, num(p.d, 0, 200), id, num(p.w, 0, 3) | 0, new THREE.Vector3().fromArray(vec(p.k, 30)));
  } else if (t === 'die') {
    a.alive = false; if (a.mesh) a.mesh.visible = false; gibs(a);
    const by = p.by === net.id ? me : p.by === 'me' ? a : p.by === 'lava' ? null : actors.get(p.by);
    killFeed(a, by, num(p.w, 0, 3) | 0, p.by === 'lava' ? 'lava' : by ? by.id : 'lava');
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
}

// ---------------------------------------------------------------- bots (only when nobody else is in the arena)
let botsOn = profile.bots !== false;
function humans() { let n = 0; for (const a of actors.values()) if (a.kind === 'remote') n++; return n; }
function botsCheck() {
  const want = botsOn && humans() === 0 && playing ? 3 : 0;
  const bots = [...actors.values()].filter((a) => a.kind === 'bot');
  if (bots.length > want) { for (const b of bots) { scene.remove(b.mesh); actors.delete(b.id); } if (want === 0 && bots.length) feed('The practice bots left the arena'); }
  if (bots.length < want) {
    const used = new Set(bots.map((b) => b.name));
    for (let i = bots.length; i < want; i++) {
      const name = BOT_NAMES.filter((n) => !used.has(n))[(Math.random() * 5) | 0] || 'Bot'; used.add(name);
      const b = newActor('bot' + Math.random().toString(36).slice(2, 7), name, (me.color + 2 + i * 2) % COLORS.length, 'bot');
      b.skill = 0.6 + Math.random() * 0.3; b.node = 0; b.stuck = 0; b.strafe = 1; b.think = 0;
      actors.set(b.id, b); giveMesh(b); spawn(b); b.node = nearestNode(b.pos);
    }
  }
}
function nearestNode(p) { let best = 0, bd = 1e9; NODES.forEach((n, i) => { const d = Math.hypot(n[0] - p.x, (n[1] - p.y) * 2, n[2] - p.z); if (d < bd) { bd = d; best = i; } }); return best; }
const nbr = NODES.map((_, i) => LINKS.filter((l) => l.includes(i)).map((l) => (l[0] === i ? l[1] : l[0])));
function canSee(a, b) {
  const o = eyeOf(a), t = eyeOf(b).add(new THREE.Vector3(0, -0.3, 0)), d = t.clone().sub(o), len = d.length();
  return rayBoxes(o, d.normalize(), len) >= len - 0.1;
}
function updateBot(b, dt) {
  if (!b.alive) { if (performance.now() > b.respawnAt) spawn(b); return; }
  b.cool -= dt; b.protect -= dt; b.think -= dt;
  // pick a target now and then
  if (b.think <= 0) {
    b.think = 0.3; let best = null, bd = 45;
    for (const a of actors.values()) if (a !== b && a.alive && a.kind !== 'remote') { const d = a.pos.distanceTo(b.pos); if (d < bd && canSee(b, a)) { bd = d; best = a; } }
    b.target = best; if (Math.random() < 0.15) b.strafe *= -1;
    if (b.target) { const d = bd; const pref = d > 18 && b.has[3] && b.ammo.slugs ? 3 : d < 7 && b.has[1] && b.ammo.shells ? 1 : b.has[2] && b.ammo.rockets ? 2 : b.has[1] && b.ammo.shells ? 1 : 0; select(b, pref); }
  }
  let fwd = 1, side = 0, jump = false;
  const node = NODES[b.node];
  let goalYaw = Math.atan2(-(node[0] - b.pos.x), -(node[2] - b.pos.z));
  if (Math.hypot(node[0] - b.pos.x, node[2] - b.pos.z) < 1.2 && Math.abs(node[1] - b.pos.y) < 1.5) { const n = nbr[b.node]; b.node = n[(Math.random() * n.length) | 0]; }
  if (b.target) {
    const t = eyeOf(b.target).add(new THREE.Vector3(0, -0.4, 0)), o = eyeOf(b), d = t.clone().sub(o);
    // rockets: aim at the feet, and lead the target a little
    if (b.w === 2) { t.y -= 1.1; t.addScaledVector(b.target.vel, d.length() / 26 * 0.6); d.copy(t).sub(o); }
    const wantYaw = Math.atan2(-d.x, -d.z), wantPitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    const turn = (3 + b.skill * 5) * dt;
    b.yaw += clampA(angleDiff(wantYaw, b.yaw), turn); b.pitch += Math.max(-turn, Math.min(turn, wantPitch - b.pitch));
    const err = Math.abs(angleDiff(wantYaw, b.yaw)) + Math.abs(wantPitch - b.pitch);
    if (err < 0.12 / b.skill && b.cool <= 0) { const sy = b.yaw, sp = b.pitch; b.yaw += (Math.random() - 0.5) * 0.08 / b.skill; b.pitch += (Math.random() - 0.5) * 0.06 / b.skill; fire(b); b.yaw = sy; b.pitch = sp; }
    // keep moving along the path while strafing
    const rel = angleDiff(goalYaw, b.yaw); fwd = Math.cos(rel); side = -Math.sin(rel) + b.strafe * 0.7;
  } else {
    b.yaw += clampA(angleDiff(goalYaw, b.yaw), 6 * dt); b.pitch *= 0.9;
  }
  // stay out of the lava: no strafing or hopping near the pit, and keep to the middle of the bridge
  const nearPit = Math.abs(b.pos.x) < 6.5 && Math.abs(b.pos.z) < 6.5;
  if (nearPit) {
    side = 0;
    if (Math.abs(b.pos.x) < 5 && Math.abs(b.pos.z) < 1.2) {   // on the bridge: steer back to z = 0
      const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
      const want = [Math.sign(NODES[b.node][0] - b.pos.x) || 1, -b.pos.z * 2];
      fwd = want[0] * fx + want[1] * fz; side = want[0] * rx + want[1] * rz;
    }
  }
  // unstick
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
  if (e.target.tagName === 'INPUT') { if (e.key === 'Escape') e.target.blur(); return; }
  keys.add(e.code);
  if (!playing) return;
  if (e.code === 'Tab') { e.preventDefault(); $('board').hidden = false; renderBoard(); }
  if (/^Digit[1-4]$/.test(e.code)) select(me, +e.code.slice(5) - 1);
  if (e.code === 'KeyT') { e.preventDefault(); openChat(); }
  if (e.code === 'Space' && !me.alive && performance.now() - deadAt > 1200) spawn(me);
});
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
  for (let i = 0; i < 4; i++) { w = (w + dir + 4) % 4; if (me.has[w]) { select(me, w); break; } }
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
$('nick').value = me.name; $('sens').value = sens; $('vol').value = profile.vol ?? 0.6; $('bots').checked = botsOn;
const room = roomName();
$('roomLine').textContent = room === 'main' ? 'You are joining the main arena, open to anyone with the link.' : `Private arena "${room}": only people with this link can join.`;
$('priv').textContent = room === 'main' ? 'Private arena' : 'Main arena';
$('priv').onclick = () => { location.hash = room === 'main' ? Math.random().toString(36).slice(2, 8) : ''; };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(location.href); $('copy').textContent = 'Link copied!'; } catch (e) { $('copy').textContent = location.href; } setTimeout(() => { $('copy').textContent = 'Copy invite link'; }, 2500); };
$('nick').addEventListener('input', () => { $('nickErr').hidden = true; });
$('nick').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('play').click(); });
$('play').addEventListener('click', () => {
  const name = str($('nick').value, 14).replace(/\s+/g, ' ').trim();
  const err = !name ? 'Type a name so the others know who fragged them.' : [...actors.values()].some((a) => a.kind === 'remote' && a.name.toLowerCase() === name.toLowerCase()) ? `${name} is already in this arena. Pick another name.` : '';
  if (err) { $('nickErr').textContent = err; $('nickErr').hidden = false; $('nick').focus(); return; }
  me.name = name; sens = Number($('sens').value); botsOn = $('bots').checked;
  unlock(); setVolume(Number($('vol').value));
  try { localStorage.setItem('ironpit.profile', JSON.stringify({ name, color: me.color, sens, vol: Number($('vol').value), bots: botsOn })); } catch (e) {}
  if (!playing) { playing = true; spawn(me); }
  botsCheck(); lock();
});

// ---------------------------------------------------------------- HUD
let hudT = 0;
function hud() {
  $('hp').textContent = Math.max(0, Math.ceil(me.hp)); $('hp').classList.toggle('low', me.hp <= 30);
  $('ar').textContent = Math.ceil(me.armor);
  const W = WEAPONS[me.w]; $('wName').textContent = W.name; $('ammo').textContent = W.ammo ? me.ammo[W.ammo] : '∞';
  $('frags').textContent = me.frags;
  const wl = $('weapons'); wl.innerHTML = '';
  WEAPONS.forEach((w, i) => { const d = document.createElement('div'); d.className = (me.has[i] ? 'have' : '') + (me.w === i ? ' cur' : ''); d.textContent = `${i + 1} ${w.short}`; const s = document.createElement('span'); s.textContent = w.ammo ? (me.has[i] ? me.ammo[w.ammo] : '—') : '∞'; d.append(s); wl.append(d); });
  const n = [...actors.values()].filter((a) => a.kind === 'remote').length + 1;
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
let last = performance.now(), sendT = 0, tick = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
  if (playing) {
    if (me.alive) {
      const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const locked = document.pointerLockElement === canvas;
      // small sub-steps keep fast falls and rockets from tunnelling through floors
      const n = Math.ceil(dt / 0.01);
      for (let i = 0; i < n; i++) physics(me, locked ? f : 0, locked ? s : 0, locked && keys.has('Space') && me.ground, dt / n);
      me.cool -= dt; me.protect -= dt;
      if (mouseDown && locked) fire(me);
      tryPickups(me);
      if (me.hp > 100) me.hp = Math.max(100, me.hp - dt);
      if (me.armor > 100) me.armor = Math.max(100, me.armor - dt * 0.5);
    } else if (performance.now() - deadAt > 4000) spawn(me);
    for (const a of actors.values()) if (a.kind === 'bot') { const n = Math.ceil(dt / 0.01); for (let i = 0; i < n; i++) updateBot(a, dt / n); }
    sendT -= dt;
    if (sendT <= 0 && net) {
      sendT = 1 / 15;
      net.send('st', { n: me.name, c: me.color, p: [me.pos.x, me.pos.y, me.pos.z].map(r2), v: [me.vel.x, me.vel.y, me.vel.z].map(r2), y: r3(me.yaw), pt: r3(me.pitch), w: me.w, a: me.alive ? 1 : 0, f: me.frags, d: me.deaths });
    }
  }
  for (const a of actors.values()) { if (a.kind === 'remote') updateRemote(a, dt); if (a.mesh && a.alive) poseMesh(a, t); }
  updateShots(dt); updateFx(dt);
  // pickups spin, and hide while respawning
  pickMeshes.forEach((m, i) => { m.visible = pickState[i] <= performance.now(); m.rotation.y = t * 1.5; m.position.y = PICKUPS[i].y + 0.6 + Math.sin(t * 2 + i) * 0.1; });
  for (const p of PADS) p.mesh.material.color.setHSL(0.52, 1, 0.6 + Math.sin(t * 6) * 0.2);
  lavaTex.offset.set(Math.sin(t * 0.3) * 0.2, t * 0.05);
  // camera
  const sp = Math.hypot(me.vel.x, me.vel.z);
  bob += dt * (me.ground ? sp : 0) * 1.4;
  camera.position.set(me.pos.x, me.pos.y + EYE + (me.alive ? 0 : -1.2) + Math.sin(bob) * 0.03 * Math.min(1, sp / 6), me.pos.z);
  camera.rotation.set(me.pitch, me.yaw, me.alive ? 0 : 0.5);
  if (!playing) { camera.position.set(Math.sin(t * 0.1) * 14, 9, Math.cos(t * 0.1) * 14); camera.lookAt(0, 0, 0); }
  if (viewModel) { kick = Math.max(0, kick - dt * 6); viewModel.position.set(0.17 + Math.sin(bob * 0.5) * 0.008, -0.16 + Math.abs(Math.cos(bob * 0.5)) * 0.008, -0.3 + kick * 0.05); viewModel.rotation.x = kick * 0.2; viewModel.visible = me.alive && playing; }
  if (centerT > 0) { centerT -= dt; if (centerT <= 0) $('center').textContent = ''; }
  if ((tick++ & 7) === 0) hud();
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
createNet(onNet).then((n) => { net = n; });
setInterval(botsCheck, 2000);
window.__started = true;
