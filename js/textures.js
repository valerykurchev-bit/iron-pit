// Textures, all drawn in code on small canvases (pixel-art look, repeating every 2 m).
import * as THREE from '../lib/three.module.min.js?v=202612231825';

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
export const TEX = {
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
  // ---- Cryo Station
  snow: (g, s) => { g.fillStyle = '#d8e2ec'; g.fillRect(0, 0, s, s); grain(g, s, ['#c4d0dc', '#e8f0f8', '#b8c6d4', '#f4f8fc'], 2600); grime(g, s, 'rgba(150,170,195,.35)', 14); grime(g, s, 'rgba(255,255,255,.5)', 10); },
  ice: (g, s) => { g.fillStyle = '#7ab4d0'; g.fillRect(0, 0, s, s); grime(g, s, 'rgba(200,235,250,.5)', 18); grime(g, s, 'rgba(40,90,130,.4)', 10);
    g.strokeStyle = 'rgba(230,250,255,.7)'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { g.beginPath(); let x = rnd(0, s), y = rnd(0, s); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += rnd(-30, 30); y += rnd(-30, 30); g.lineTo(x, y); } g.stroke(); } },
  station: (g, s) => { g.fillStyle = '#8a929c'; g.fillRect(0, 0, s, s); grain(g, s, ['#808892', '#949ca6', '#7a828c'], 1200);
    for (let y = 0; y < s; y += 64) bevel(g, 0, y, s, 64, '#aab2bc', '#4a525c', 2); g.fillStyle = '#c23a2a'; g.fillRect(0, 54, s, 6); g.fillStyle = '#e8e8e8'; g.fillRect(0, 50, s, 3);
    rivets(g, [[6, 6], [s - 10, 6], [6, 70], [s - 10, 70]], '#c8d0d8', '#3a424c'); grime(g, s, 'rgba(30,40,50,.25)', 8); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(0, 0, s, 3); },
  plate: (g, s) => { g.fillStyle = '#5a6068'; g.fillRect(0, 0, s, s); grain(g, s, ['#525860', '#646a72'], 900);
    for (let y = 4; y < s; y += 12) for (let x = (y / 12 % 2) * 12 + 4; x < s; x += 24) { g.fillStyle = '#7a8088'; g.fillRect(x, y, 8, 3); g.fillStyle = '#3a4048'; g.fillRect(x, y + 3, 8, 1); }
    bevel(g, 0, 0, s, s, '#7a8088', '#2a3038', 2); },
  ceilw: (g, s) => { g.fillStyle = '#5a626c'; g.fillRect(0, 0, s, s); for (let i = 0; i < s; i += 32) { g.fillStyle = '#3a424c'; g.fillRect(i, 0, 2, s); g.fillRect(0, i, s, 2); } g.fillStyle = '#e8f4ff'; g.fillRect(40, 40, 48, 48); },
  rock: (g, s) => { g.fillStyle = '#4a4e56'; g.fillRect(0, 0, s, s); grain(g, s, ['#3e424a', '#565a62', '#5e626a', '#34383e'], 2400); grime(g, s, 'rgba(20,22,28,.4)', 16); grime(g, s, 'rgba(120,130,145,.3)', 10);
    g.strokeStyle = 'rgba(20,22,26,.6)'; for (let i = 0; i < 6; i++) { g.beginPath(); let x = rnd(0, s), y = rnd(0, s); g.moveTo(x, y); for (let k = 0; k < 3; k++) { x += rnd(-25, 25); y += rnd(5, 25); g.lineTo(x, y); } g.stroke(); } },
  snowrock: (g, s) => { TEX.rock(g, s); g.fillStyle = 'rgba(230,238,246,.85)'; g.fillRect(0, 0, s, 18); grime(g, s, 'rgba(230,238,246,.5)', 8); },
  mast: (g, s) => { for (let y = 0; y < s; y += 32) { g.fillStyle = (y / 32) % 2 ? '#e8e8e8' : '#c42a1a'; g.fillRect(0, y, s, 32); } for (let x = 0; x < s; x += 16) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, 0, 2, s); } grain(g, s, ['rgba(0,0,0,.15)'], 600); },
  tank: (g, s) => { g.fillStyle = '#c8a020'; g.fillRect(0, 0, s, s); grain(g, s, ['#b89018', '#d8b030'], 900); g.fillStyle = '#222'; g.fillRect(0, 50, s, 28); g.fillStyle = '#c8a020'; g.font = 'bold 20px sans-serif'; g.fillText('H₂', 50, 71); rust(g, s, 20); g.fillStyle = 'rgba(240,246,250,.9)'; g.fillRect(0, 0, s, 8); },
  // ---- Sky Docks
  deck: (g, s) => { g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 16) { g.fillStyle = ['#7a5a3a', '#6e5032', '#866444', '#72543a'][(y / 16) % 4]; g.fillRect(0, y, s, 15); g.fillStyle = '#3a2a1a'; g.fillRect(0, y + 15, s, 1); for (let x = (y * 7) % 64; x < s; x += 64) g.fillRect(x, y, 1, 15); }
    grain(g, s, ['rgba(40,25,10,.3)', 'rgba(255,220,180,.12)'], 1400); g.fillStyle = '#6a6e74'; g.fillRect(0, 0, s, 4); g.fillRect(0, 0, 4, s); rivets(g, [[8, 1], [40, 1], [72, 1], [104, 1]], '#aab0b6'); },
  bridge: (g, s) => { g.fillStyle = '#1a1c1e'; g.fillRect(0, 0, s, s); for (let i = 0; i < s; i += 8) { g.fillStyle = '#8a9098'; g.fillRect(i, 0, 2, s); } for (let i = 0; i < s; i += 32) { g.fillStyle = '#a8aeb6'; g.fillRect(0, i, s, 4); } bevel(g, 0, 0, s, s, '#c8ced6', '#3a3e44', 3); },
  rail2: (g, s) => { g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, s, s); for (let x = 0; x < s; x += 32) { g.fillStyle = '#c42a1a'; g.fillRect(x, 0, 16, s); } grain(g, s, ['rgba(0,0,0,.12)'], 500); bevel(g, 0, 0, s, s, '#ffffff', '#8a8a8a', 3); },
  tower: (g, s) => { g.fillStyle = '#b8b0a4'; g.fillRect(0, 0, s, s); grain(g, s, ['#aca498', '#c4bcb0', '#a09888'], 2000);
    for (let y = 0; y < s; y += 32) bevel(g, 0, y, s, 32, '#d4ccc0', '#7a7266', 2); g.fillStyle = '#2a5a8a'; g.fillRect(0, 100, s, 8); grime(g, s, 'rgba(60,50,40,.2)', 10); },
  roofm: (g, s) => { g.fillStyle = '#6a7a86'; g.fillRect(0, 0, s, s); for (let x = 0; x < s; x += 12) { g.fillStyle = '#8a9aa6'; g.fillRect(x, 0, 4, s); g.fillStyle = '#4a5a66'; g.fillRect(x + 8, 0, 2, s); } rust(g, s, 18); },
  pillar2: (g, s) => { g.fillStyle = '#d8d4cc'; g.fillRect(0, 0, s, s); grain(g, s, ['#ccc8c0', '#e4e0d8'], 1200); for (let x = 8; x < s; x += 32) bevel(g, x, 0, 16, s, '#f4f0e8', '#9a968e'); g.fillStyle = '#2a5a8a'; g.fillRect(0, 56, s, 8); },
  stone: (g, s) => { g.fillStyle = '#7a6e60'; g.fillRect(0, 0, s, s); grain(g, s, ['#6e6254', '#867a6c', '#5e5446', '#8e8274'], 2600); grime(g, s, 'rgba(40,34,26,.45)', 18); grime(g, s, 'rgba(90,110,60,.35)', 6); },
};

