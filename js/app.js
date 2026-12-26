/* Daniel Inc. · low-poly 3D desk (three.js). Change U to use another GitHub account.
   Repos load live from the GitHub API on every page load. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { heightNormal, grain, normalMap, pipeline, wood, deskMirror, lightCone } from './fx.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { makeOS } from './os.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const U = 'danieltheparasite', A = 'https://api.github.com', MAX = 24, R = document.documentElement;
const $ = s => document.querySelector(s), E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ls = { g: k => { try { return localStorage.getItem(k); } catch { return null; } }, s: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const S = { feed: [], items: [], busy: false, fileOpen: false, act: null, ev: [], sig: '', dirty: false, user: null, list: [], sel: null, cached: false, ok: false, view: 'home', lid: false, la: 0, scr: 'desk', typed: '', pend: null, theme: (+ls.g('dinc-theme') || 0) % 5 };
const THEMES = [[210, 0xffe14d], [335, 0xff8ad0], [150, 0x7dffb0], [28, 0xffa94d], [265, 0xb8aaff]]; // [hue, sticky-note color]
const hsh = s => Math.abs([...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7));
const LC = { JavaScript: '#f1e05a', TypeScript: '#3178c6', Python: '#3572a5', HTML: '#e34c26', CSS: '#9b5cf0', Java: '#b07219', C: '#8a8a8a', 'C++': '#f34b7d', Go: '#00add8', Rust: '#dea584', Shell: '#89e051', 'Jupyter Notebook': '#da5b0b' };
const raw = l => !l ? '#8b93a7' : LC[l] || `hsl(${hsh(l) % 360} 65% 62%)`;
const ago = t => { const s = (Date.now() - t) / 1e3; for (const [n, w] of [[31536e3, 'year'], [2592e3, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute']]) if (s >= n) { const v = Math.floor(s / n); return v + ' ' + w + (v > 1 ? 's' : '') + ' ago'; } return 'just now'; };
const site$ = u => u && (/^https?:/.test(u) ? u : 'https://' + u);
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ctex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const wrapT = (x, t, px, py, w, lh, max) => { let l = '', n = 0; for (const s of String(t).split(/\s+/)) { const tt = l ? l + ' ' + s : s; if (x.measureText(tt).width > w && l) { x.fillText(l, px, py); py += lh; l = s; if (++n >= max) return py; } else l = tt; } x.fillText(l, px, py); return py + lh; };

/* renderer, camera, controls */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.06;
$('#stage').append(renderer.domElement);
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0, 12, 30); scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; document.querySelector('.fallback')?.remove();
const cam = new THREE.PerspectiveCamera(42, 1, .1, 60);
const HOME = { p: new THREE.Vector3(0, 3, 6.6), t: new THREE.Vector3(0, 1.2, 0) }, BOOKV = { p: new THREE.Vector3(-2.2, 2.2, 3.7), t: new THREE.Vector3(-2.7, .1, 1.1) };
cam.position.copy(HOME.p);
const ctl = new OrbitControls(cam, renderer.domElement);
Object.assign(ctl, { enableDamping: true, minDistance: 2, maxDistance: 8.5, minPolarAngle: .25, maxPolarAngle: 1.4, minAzimuthAngle: -1, maxAzimuthAngle: 1, enablePan: false }); ctl.target.copy(HOME.t);

/* low-poly helpers */
const M = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, envMapIntensity: .25, ...o });
const add = (g, m, x, y, z, p = scene) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
const bx = (p, w, h, d, c, x, y, z, o) => add(Math.max(w, h, d) > 3 || Math.min(w, h, d) < .008 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 3, Math.min(.025, Math.min(w, h, d) * .25)), c.isMaterial ? c : M(c, o), x, y, z, p);
const cy = (p, rt, rb, h, s, c, x, y, z, o) => add(new THREE.CylinderGeometry(rt, rb, h, s >= 8 ? 48 : s === 6 ? 24 : s), c.isMaterial ? c : M(c, o), x, y, z, p);
const ico = (p, r, c, x, y, z, o, d = 0) => add(new THREE.IcosahedronGeometry(r, d), c.isMaterial ? c : M(c, o), x, y, z, p);
const grp = (x, y, z, ud) => { const g = new THREE.Group(); g.position.set(x, y, z); g.userData = ud || {}; scene.add(g); return g; };

/* lights */
const hemi = new THREE.HemisphereLight(0xffffff, 0x222244, 1.05); scene.add(hemi);
const moon = new THREE.DirectionalLight(0x8899ff, 1.3); moon.position.set(3, 6, -4); scene.add(moon);
const key = new THREE.DirectionalLight(0xffe2b8, 1.9); key.position.set(-2, 6, 6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .01; key.shadow.radius = 6; Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5, bottom: -3 }); scene.add(key);
const lampSpot = new THREE.SpotLight(0xffe14d, 15, 10, .8, .7, 1.4), lampGlow = new THREE.PointLight(0xffe14d, 3, 7, 1.6), glow = new THREE.PointLight(0x9a6bff, 0, 5, 1.6);
lampSpot.position.set(-3.8, 2.3, -.3); lampSpot.target.position.set(-3, 0, .4); lampGlow.position.set(-3.8, 2.3, -.1); glow.position.set(0, 1.1, .5); scene.add(lampSpot, lampSpot.target, lampGlow, glow);

/* room: wall with window, desk, night city */
const wallMat = M(0x333355), woodMat = M(0x6b3f2a), deskMat = M(0x7a4a30, { roughness: .6 });
bx(scene, 4, 8, .2, wallMat, -5, 1.4, -1.8); bx(scene, 4, 8, .2, wallMat, 5, 1.4, -1.8); bx(scene, 6, 3.7, .2, wallMat, 0, -.75, -1.8); bx(scene, 6, 1.8, .2, wallMat, 0, 4.5, -1.8);
bx(scene, 6.8, .14, .5, woodMat, 0, 1.12, -1.6); bx(scene, .1, 2.5, .1, woodMat, 0, 2.35, -1.82); bx(scene, 6, .1, .1, woodMat, 0, 2.35, -1.82);
for (let i = 0; i < 6; i++) bx(scene, 6.1, .014, .12, i % 2 ? 0x9a6a48 : 0x805236, 0, 3.55 - i * .085, -1.6).rotation.x = .55;
[[14.4, .2, 14, 0x2a2622, 0, -2.7, 5.2], [14.4, .2, 14, wallMat, 0, 5.5, 5.2], [.2, 8, 14, wallMat, -7.1, 1.4, 5.2], [.2, 8, 14, wallMat, 7.1, 1.4, 5.2]].forEach(a => { bx(scene, ...a).castShadow = false; });
const dg = new RoundedBoxGeometry(9.6, .16, 3.7, 4, .045); for (let i = 0, P = dg.attributes.position, V = dg.attributes.uv; i < P.count; i++) V.setXY(i, P.getX(i) / 9.6 + .5, .5 - P.getZ(i) / 3.7 + P.getY(i) * .3); add(dg, deskMat, 0, -.08, .15);
const wd = wood(); for (const m of [deskMat, woodMat]) { m.map = wd.map; m.normalMap = wd.normal; } deskMat.roughnessMap = wd.rough; deskMat.roughness = 1; deskMat.normalScale.set(.25, .25);
const mirror = deskMirror(wd.rough); scene.add(mirror);
wallMat.normalMap = normalMap(5, 4); wallMat.normalScale.set(.32, .32);
add(new THREE.PlaneGeometry(6, 2.6), new THREE.MeshPhysicalMaterial({ color: 0x8899cc, transparent: true, opacity: .05, roughness: .03, envMapIntensity: .4, depthWrite: false }), 0, 2.35, -1.84).castShadow = false;
for (const x of [-3.02, 3.02]) bx(scene, .12, 2.66, .3, woodMat, x, 2.35, -1.72); bx(scene, 6.16, .1, .3, woodMat, 0, 3.63, -1.72); for (const x of [-4.5, 4.5]) for (const z of [-1.55, 1.85]) bx(scene, .3, 2.44, .3, 0x2a2d38, x, -1.38, z);
const sk = cvs(512, 512), sx2 = sk.getContext('2d'), sg = sx2.createLinearGradient(0, 0, 0, 512); [[.2, '#0a0e2c'], [.44, '#252463'], [.6, '#6f4485'], [.71, '#d9737a'], [.82, '#ffc27c']].forEach(a => sg.addColorStop(...a)); sx2.fillStyle = sg; sx2.fillRect(0, 0, 512, 512);
for (let i = 0; i < 140; i++) { sx2.fillStyle = `rgba(230,236,255,${Math.random() * .8})`; sx2.fillRect(Math.random() * 512, Math.random() * 250, 1.2, 1.2); }
const sky = new THREE.Mesh(new THREE.PlaneGeometry(30, 11), new THREE.MeshBasicMaterial({ map: ctex(sk), fog: false })); sky.position.set(0, 2.2, -11); scene.add(sky);
const WN = 2600, win = new THREE.InstancedMesh(new THREE.BoxGeometry(.055, .075, .02), new THREE.MeshBasicMaterial({ toneMapped: false }), WN), mtx = new THREE.Matrix4(), col = new THREE.Color(), WP = [0xffc46b, 0xffd9a0, 0xfff1d6, 0x9fd8ff, 0xffb27a], wOn = [], blink = []; let wi = 0;
const facade = (w, h, hu, l) => { const W = w * 90 | 0, H = h * 90 | 0, a = cvs(W, H), e = cvs(W, H), x = a.getContext('2d'), y = e.getContext('2d'), g = x.createLinearGradient(0, 0, 0, H), wide = Math.random() < .35, cw = wide ? 22 : 13;
  g.addColorStop(0, `hsl(${hu} 26% ${20 + l * 10}%)`); g.addColorStop(1, `hsl(${hu + 30} 30% ${8 + l * 9}%)`); x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let r = 10; r < H - 10; r += 16) { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, r + 12, W, 2); for (let c = 5; c < W - cw; c += cw) { const lit = Math.random() < .28; x.fillStyle = 'rgba(160,190,240,.16)'; x.fillRect(c, r, cw - 4, 9); if (lit) { y.fillStyle = x.fillStyle = ['#ffc46b', '#ffe3b0', '#bfe6ff'][Math.random() * 3 | 0]; x.fillRect(c, r, cw - 4, 9); y.globalAlpha = .3 + Math.random() * .7; y.fillRect(c, r, cw - 4, 9); } } }
  return new THREE.MeshStandardMaterial({ map: ctex(a), emissiveMap: ctex(e), emissive: 0xffffff, roughness: .6 }); };
for (let l = 0; l < 3; l++) for (let x = -8; x < 8;) { const w = .55 + Math.random() * .8, h = 1.3 + l * .75 + Math.random() * 1.7, z = -4.2 - l * 2.4 - Math.random() * .6, m = facade(w, h, 215 + Math.random() * 40, l), roof = M(0x1c2036), top = -1.4 + h, cx = x + w / 2;
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * .7), [m, m, roof, roof, m, m]); b.position.set(cx, -1.4 + h / 2, z); scene.add(b); bx(scene, w + .05, .06, w * .74, 0x2a2f48, cx, top, z);
  const q = Math.random(); if (q < .3) { cy(scene, .11, .11, .2, 12, 0x4a3a34, cx, top + .2, z); cy(scene, 0, .13, .1, 12, 0x2e2422, cx, top + .35, z); } else if (q < .6) bx(scene, w * .55, .3, w * .4, 0x252a44, cx, top + .17, z); else if (q < .8) cy(scene, .008, .014, .6, 6, 0x8890a8, cx, top + .3, z);
  x += w + .04 + Math.random() * .1; }
win.count = 0; scene.add(win);
add(new THREE.CylinderGeometry(.28, .5, 6, 4), M(0x1a2230, { emissive: 0x6a5a8a, emissiveIntensity: .4 }), 2.6, 1.6, -7.2).rotation.y = Math.PI / 4; cy(scene, .02, .05, 1.3, 4, M(0xdddddd, { emissive: 0xffffff, emissiveIntensity: .6 }), 2.6, 5.2, -7.2);
const hc = cvs(4, 128), hg = hc.getContext('2d'), hgr = hg.createLinearGradient(0, 0, 0, 128); hgr.addColorStop(0, 'rgba(255,140,60,0)'); hgr.addColorStop(1, 'rgba(255,140,60,.55)'); hg.fillStyle = hgr; hg.fillRect(0, 0, 4, 128);
const haze = new THREE.Mesh(new THREE.PlaneGeometry(26, 7), new THREE.MeshBasicMaterial({ map: ctex(hc), transparent: true, depthWrite: false, fog: false })); haze.position.set(0, .9, -10); scene.add(haze);


grain(wallMat, [5, 5, 5], .11, .03); grain(deskMat, [18, 18, 18], .025, .04); grain(woodMat, [14, 14, 14], .07, .14);
const cy0 = (p, a, b, h, n, c, x, y, z) => add(new THREE.CylinderGeometry(a, b, h, n), c?.isMaterial ? c : M(c), x, y, z, p);
/* wall-mounted pipe lamp, its bulb buried under sticky notes */
const pipe = M(0xb8925a, { metalness: .9, roughness: .3, envMapIntensity: 1.1 }), lamp = new THREE.Group(); scene.add(lamp);
cy(lamp, .28, .28, .06, 10, pipe, -3.8, 3.2, -1.67).rotation.x = Math.PI / 2; cy(lamp, .07, .07, 1.05, 6, pipe, -3.8, 3.2, -1.17).rotation.x = Math.PI / 2;
ico(lamp, .11, pipe, -3.8, 3.2, -.65); cy(lamp, .07, .07, .6, 6, pipe, -3.8, 2.9, -.65); cy(lamp, .12, .12, .2, 8, pipe, -3.8, 2.5, -.65);
const bulbM = M(0xffe9a0, { emissive: 0xffc861, emissiveIntensity: .3 }); add(new THREE.SphereGeometry(.34, 64, 24, 0, Math.PI * 2, 0, 1.3), M(0xb8925a, { metalness: .9, roughness: .26, side: THREE.DoubleSide, envMapIntensity: 1.1 }), -3.8, 2.2, -.65, lamp).castShadow = false; ico(lamp, .15, bulbM, -3.8, 2.19, -.65, null, 4).castShadow = false; lampSpot.castShadow = true; lampSpot.shadow.mapSize.set(1024, 1024); lampSpot.shadow.bias = -.001; lampSpot.shadow.radius = 5;
const curl = () => { const g = new THREE.PlaneGeometry(.3, .3, 10, 10), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, (P.getY(i) - .15) ** 2 * .45); g.computeVertexNormals(); return g; };
for (const [y, z] of [[3.2, -1.05], [3.02, -.65], [2.62, -.65]]) add(new THREE.TorusGeometry(.085, .018, 12, 32), pipe, -3.8, y, z, lamp).rotation.x = y === 3.2 ? 0 : Math.PI / 2;
const notes = [], bc = new THREE.Vector3(-3.8, 2.25, -.65);
const nc = cvs(128, 128), ng = nc.getContext('2d'); ng.fillStyle = '#fff'; ng.fillRect(0, 0, 128, 128); ng.strokeStyle = 'rgba(40,30,60,.6)'; ng.lineWidth = 3; for (let y = 32; y < 110; y += 19) { ng.beginPath(); ng.moveTo(16, y); for (let x = 16; x < 70 + Math.random() * 42; x += 7) ng.lineTo(x, y + Math.random() * 7 - 3.5); ng.stroke(); }
const scrib = ctex(nc);
for (let i = 0; i < 13; i++) {
  const m = add(curl(), M(0xffe14d, { side: THREE.DoubleSide, map: scrib, emissiveMap: scrib }), 0, 0, 0, lamp); m.castShadow = false; notes.push(m);
  if (i < 9) { const a = -1.3 + i * .33; m.scale.setScalar(.4); m.position.set(-3.8 + Math.sin(a) * .35, 2.23 - (i % 2) * .04, -.65 + Math.cos(a) * .35); m.rotation.set(-.2, a, (i % 3 - 1) * .16, 'YXZ'); }
  else { m.scale.setScalar(.8); m.position.set(-3.8 + (i % 2 ? .1 : -.07), 3.04 - (i - 9) * .2, -.55); m.rotation.z = (i % 2 ? 1 : -1) * .13; }
}

lamp.userData = { kind: 'lamp', tip: '<b>Lamp</b><br>Click to dim it, then switch it off' };

/* ASUS ROG Zephyrus: closed black metal lid with erratic strip lights, glowing keys */
const MET = { metalness: .9, roughness: .28, envMapIntensity: 1.3 };
const LZ = .15, lap = grp(0, 0, LZ, { kind: 'laptop', tip: `<b>Daniel's ASUS ROG Zephyrus</b><br>AMD Ryzen AI 9 HX 370 (2.00 GHz)<br>32 GB RAM · 1.86 TB storage<br>NVIDIA RTX 5070 Ti Laptop GPU, 12 GB` });
const nz = cvs(128, 128), nx = nz.getContext('2d'); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const v = 215 + Math.random() * 40 | 0; nx.fillStyle = `rgb(${v},${v},${v})`; nx.fillRect(x, y, 1, 1); }
const nzT = new THREE.CanvasTexture(nz); nzT.wrapS = nzT.wrapT = THREE.RepeatWrapping;
const alu = M(0x46474d, { flatShading: false, metalness: .85, roughness: .48, roughnessMap: nzT, envMapIntensity: 1.1 }), dark = M(0x101115, { flatShading: false, roughness: .6 });
const slab = (w, d, h, r, m, x, y, z, p) => { const q = new THREE.Shape(), a = w / 2 - r, c = d / 2 - r; [[a, c, 0], [-a, c, 1], [-a, -c, 2], [a, -c, 3]].forEach(([i, j, k]) => q.absarc(i, j, r, k * Math.PI / 2, (k + 1) * Math.PI / 2)); const e = new THREE.ExtrudeGeometry(q, { depth: h - .012, bevelThickness: .006, bevelSize: .006, bevelOffset: -.006, bevelSegments: 2, curveSegments: 8 }); e.rotateX(-Math.PI / 2); e.translate(0, -h / 2 + .006, 0); return add(e, m, x, y, z, p); };
slab(3, 2.1, .11, .09, grain(alu, [60, 60, 60], .008, .12), 0, .055, .3, lap); alu.normalMap = normalMap(8, 6); alu.normalScale.set(.015, .015);
for (const x of [-1.3, 1.3]) for (const z of [-.6, 1.2]) cy(lap, .07, .07, .012, 16, 0x050505, x, -.004, z, { roughness: 1 });
for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { bx(lap, .004, .05, .018, 0x020203, s * 1.501, .055, -.66 + i * .03); bx(lap, .05, .045, .004, 0x020203, s * (.45 + i * .065), .055, -.751); }
bx(lap, 2.86, .002, .004, 0x08090b, 0, .075, 1.351);
const soft = cvs(128, 128), sx = soft.getContext('2d'), rg = sx.createRadialGradient(64, 64, 8, 64, 64, 64); rg.addColorStop(0, '#fff'); rg.addColorStop(1, 'rgba(255,255,255,0)'); sx.fillStyle = rg; sx.fillRect(0, 0, 128, 128); const softT = ctex(soft);
const decal = (w, d, o, y, z, p) => { const m = add(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: softT, transparent: true, depthWrite: false, toneMapped: false, ...o }), 0, y, z, p); m.rotation.x = -Math.PI / 2; m.castShadow = m.receiveShadow = false; return m; };
decal(3.9, 3, { color: 0x000000, opacity: .7 }, .002, .3, lap);
cy(lap, .05, .05, 2.3, 24, dark, 0, .15, -.75).rotation.z = Math.PI / 2; for (const x of [-1.22, 1.22]) cy(lap, .062, .062, .2, 24, alu, x, .15, -.75).rotation.z = Math.PI / 2;
const dot = cvs(32, 32), dx = dot.getContext('2d'); dx.fillStyle = '#383b42'; dx.fillRect(0, 0, 32, 32); dx.fillStyle = '#050506'; for (let i = 0; i < 16; i++) { dx.beginPath(); dx.arc(i % 4 * 8 + 4, (i >> 2) * 8 + 4, 2.4, 0, 7); dx.fill(); }
const dT = ctex(dot); dT.wrapS = dT.wrapT = THREE.RepeatWrapping; dT.repeat.set(3, 10); const grille = M(0xffffff, { map: dT, bumpMap: dT, bumpScale: .4, metalness: .6, roughness: .55 });
for (const x of [-1.29, 1.29]) bx(lap, .24, .004, .9, grille, x, .111, -.17);
bx(lap, 2.28, .003, .76, dark, 0, .1095, -.21);
slab(1.3, .66, .004, .03, M(0x32353c, { flatShading: false, metalness: .3, roughness: .32 }), 0, .111, .8, lap);
const ROWS = [Array(14).fill(15 / 14), [...Array(13).fill(1), 2], [1.5, ...Array(12).fill(1), 1.5], [1.75, ...Array(11).fill(1), 2.25], [2.25, ...Array(10).fill(1), 2.75], [1.25, 1, 1.25, 1.25, 5, 1, 1, 1, 1.25]], U1 = 2.2 / 15;
const cap1 = M(0x17191f, { flatShading: false, roughness: .55 });
const LEG = ['esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 del', '` 1 2 3 4 5 6 7 8 9 0 - = ⌫', 'tab Q W E R T Y U I O P [ ] \\', "caps A S D F G H J K L ; ' enter", 'shift Z X C V B N M , . / shift', 'ctrl fn ❖ alt _ alt ctrl ◀ ▲▼ ▶'].map(r => r.split(' '));
const kc = cvs(1100, 375), kx = kc.getContext('2d'), kgeo = []; kx.fillStyle = '#dbe8ff'; kx.textAlign = 'center'; kx.textBaseline = 'middle';
ROWS.forEach((row, r) => { let x = -1.1; row.forEach((u, i) => { const w = u * U1, z = -.52 + r * .125, k = new THREE.BoxGeometry(w - .018, .01, r ? .108 : .09); k.translate(x + w / 2, .112, z); kgeo.push(k); kx.font = `${LEG[r][i]?.length > 1 ? 17 : 26}px sans-serif`; if (LEG[r][i] !== '_') kx.fillText(LEG[r][i] || '', (x + w / 2 + 1.1) * 500, (z + .59) * 500); x += w; }); });
add(mergeGeometries(kgeo), grain(cap1, [90, 90, 90], .08, .05), 0, 0, 0, lap);
const leg = add(new THREE.PlaneGeometry(2.2, .75), new THREE.MeshBasicMaterial({ map: ctex(kc), transparent: true, depthWrite: false }), 0, .1176, -.215, lap); leg.rotation.x = -Math.PI / 2; leg.castShadow = false;
decal(2.5, .95, { color: 0x8fb8ff, opacity: .16 }, .11, -.21, lap);
[[-1, [[-.55, .12], [-.35, .15], [-.14, .09], [.04, .13], [.22, .04]]], [1, [[-.45, .09], [-.24, .13], [-.04, .15]]]].forEach(([s, l]) => l.forEach(([z, d]) => bx(lap, .004, .032, d, 0x020203, s * 1.501, .055, z)));
const lidP = new THREE.Group(); lidP.position.set(0, .12, -.75); lap.add(lidP);
slab(3, 2.1, .045, .09, alu, 0, .0225, 1.05, lidP); cy(lidP, .012, .012, .002, 12, 0x14223a, 0, -.002, 2.075);
bx(lidP, .55, .003, .1, M(0x9a9da6, { metalness: .95, roughness: .25 }), -.95, .046, 1.9);
bx(lidP, 2.92, .002, 1.99, M(0x040405, { roughness: .12, metalness: .4 }), 0, -.0005, 1.05);
const cv = cvs(1024, 640), g = cv.getContext('2d'), tex = ctex(cv);
const scr = add(new THREE.PlaneGeometry(2.8, 1.75), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, -.0025, 1.05, lidP); scr.rotation.x = Math.PI / 2; scr.castShadow = false;
/* Slash Lighting: seven separate diagonal segments with a slow sweep */
const slash = [], yaw = -Math.atan2(1.4, 2.3), LEN = Math.hypot(2.3, 1.4) / 7;
for (let i = 0; i < 7; i++) { const f = (i + .5) / 7, x = -1.15 + f * 2.3, z = .35 + f * 1.4;
  const m = bx(lidP, LEN * .76, .003, .026, new THREE.MeshBasicMaterial({ toneMapped: false }), x, .0462, z); m.rotation.y = yaw; m.castShadow = false;
  const h = decal(LEN, .16, { color: 0xbfe9ff, blending: THREE.AdditiveBlending }, .0458, z, lidP); h.position.x = x; h.rotation.order = 'YXZ'; h.rotation.y = yaw; slash.push([m, h]); }

/* RGB mouse (Kreo Hawk): faceted shell, split buttons, wheel, RGB glow */
const rgbM = new THREE.MeshBasicMaterial({ toneMapped: false }), mo = grp(1.95, 0, .65, { kind: 'mouse', tip: "<b>Daniel's Kreo Hawk Gaming Mouse</b>" }); mo.rotation.y = .25;
const coat = (c, o) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .3, metalness: .3, clearcoat: 1, clearcoatRoughness: .15, envMapIntensity: .9, ...o });
let mg = new THREE.SphereGeometry(.5, 96, 48, 0, Math.PI * 2, 0, Math.PI / 2); mg.deleteAttribute('uv'); mg.deleteAttribute('normal'); mg = mergeVertices(mg, 1e-4);
for (let i = 0, P = mg.attributes.position; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), flare = .2 * Math.max(0, -x * 2) * Math.max(0, 1 - y * 2) ** 2 * Math.exp(-(((z - .04) / .22) ** 2)); P.setXYZ(i, x * (1.04 - .12 * z) - flare, y * (1 + .25 * z), z); }
mg.computeVertexNormals();
add(mg, grain(coat(0x17181e, { roughness: .42 }), [50, 50, 50], .05, .22), 0, .012, 0, mo).scale.set(.3, .22, .56);
const top = z => .012 + .22 * Math.sqrt(Math.max(0, .25 - (z / .56) ** 2)) * (1 + .25 * z / .56), tube = (pts) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, .0038, 8), M(0x020203), 0, 0, 0, mo);
tube([-.265, -.2, -.12, -.03].map(z => new THREE.Vector3(0, top(z) + .001, z))); tube([-.1, -.05, 0, .05, .1].map(x => new THREE.Vector3(x, top(-.02) - x * x * 3.2, -.02)));
cy(mo, .032, .032, .026, 24, M(0x0a0a0c, { roughness: .9 }), 0, top(-.15) - .012, -.15).rotation.z = Math.PI / 2; add(new THREE.TorusGeometry(.032, .004, 8, 32), rgbM, 0, top(-.15) - .012, -.15, mo).rotation.y = Math.PI / 2;
bx(mo, .012, .022, .07, coat(0x2c2e37), -.128, .06, -.05); bx(mo, .012, .022, .07, coat(0x2c2e37), -.126, .06, .035);
const ring = add(new THREE.TorusGeometry(.5, .012, 8, 64), rgbM, 0, .012, 0, mo); ring.rotation.x = Math.PI / 2; ring.scale.set(.3, .56, .6);
const mLight = new THREE.PointLight(0xffffff, 1.4, 2, 2); mLight.position.set(1.95, .25, .65); scene.add(mLight);

/* big red button: changes the theme */
const btn = grp(-2.3, 0, -1.05, { kind: 'btn', tip: '<b>Big red button</b><br>Changes the theme' }); cy(btn, .5, .55, .1, 14, 0x1c1d24, 0, .05, 0);
const cap = cy(btn, .38, .4, .16, 14, new THREE.MeshPhysicalMaterial({ color: 0xe3101e, emissive: 0xc0000c, emissiveIntensity: 1.3, roughness: .18, clearcoat: 1 }), 0, .18, 0); let capT = 0;
cap.geometry = new THREE.LatheGeometry([[0, -.08], [.39, -.08], [.398, .04], [.365, .105], [.26, .15], [.13, .17], [0, .176]].map(p => new THREE.Vector2(...p)), 64);
add(new THREE.TorusGeometry(.43, .028, 16, 64), M(0xc8ccd4, { metalness: 1, roughness: .18, envMapIntensity: 1.1 }), 0, .105, 0, btn).rotation.x = Math.PI / 2;

/* toy car: sleek teal coupe with underglow, drag it around the desk */
const car = grp(1.9, 0, 1.55, { kind: 'car', tip: '<b>Toy car</b><br>Drag me around' }), carT = new THREE.Vector3(1.9, 0, 1.55), wheels = [];
const paint = new THREE.MeshPhysicalMaterial({ color: 0x14c8b4, metalness: .55, roughness: .3, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.1 }), glass = M(0x0b1622, { metalness: .7, roughness: .08, envMapIntensity: 1.4 }), blk = M(0x15161a, { roughness: .5 });
const shp = a => new THREE.Shape(a.map(([x, y]) => new THREE.Vector2(x, y))), ext = (a, d) => { const e = new THREE.ExtrudeGeometry(shp(a), { depth: d - .016, bevelThickness: .008, bevelSize: .006, bevelOffset: -.006, bevelSegments: 4 }); e.translate(0, 0, -d / 2 + .008); return e; };
add(ext([[-.21, 0], [.21, 0], [.21, .03], [.15, .05], [.04, .056], [-.1, .058], [-.2, .052], [-.21, .04]], .2), paint, 0, .035, 0, car); add(ext([[-.15, 0], [-.085, .05], [.03, .052], [.115, 0]], .17), glass, -.02, .09, 0, car);
bx(car, .014, .048, .176, paint, -.02, .114, 0); bx(car, .115, .006, .176, paint, -.027, .143, 0); bx(car, .04, .008, .2, blk, .215, .04, 0);
bx(car, .025, .006, .19, blk, -.19, .118, 0); bx(car, .008, .03, .008, blk, -.19, .1, .07); bx(car, .008, .03, .008, blk, -.19, .1, -.07);
const lt = new THREE.MeshBasicMaterial({ color: 0xfff3c4, toneMapped: false }), tl2 = new THREE.MeshBasicMaterial({ color: 0xff2a38, toneMapped: false }), ug = new THREE.MeshBasicMaterial({ color: 0x14ffe0, toneMapped: false });
bx(car, .008, .016, .055, lt, .212, .066, .065); bx(car, .008, .016, .055, lt, .212, .066, -.065); bx(car, .008, .014, .17, tl2, -.212, .062, 0); bx(car, .34, .008, .17, ug, 0, .03, 0);
for (const z of [-.11, .11]) bx(car, .022, .016, .028, paint, .055, .1, z);
const carGlow = new THREE.PointLight(0x14e8d0, 1.6, 1.8, 2);
for (const [x, z] of [[.13, .105], [.13, -.105], [-.13, .105], [-.13, -.105]]) { const w = new THREE.Group(); w.position.set(x, .045, z); car.add(w); add(new THREE.TorusGeometry(.032, .014, 16, 32), M(0x0c0c0e, { roughness: .95 }), 0, 0, 0, w); const rim = M(0xd5d9e2, { metalness: 1, roughness: .22, envMapIntensity: 1.2 }); cy(w, .022, .022, .018, 24, blk, 0, 0, 0).rotation.x = Math.PI / 2; for (let k = 0; k < 5; k++) bx(w, .044, .006, .024, rim, 0, 0, 0).rotation.z = k * Math.PI / 5; cy(w, .007, .007, .032, 16, rim, 0, 0, 0).rotation.x = Math.PI / 2; wheels.push(w); }

const OB = [[-1.75, 1.75, -1.3, 1.6], [1.6, 2.3, .3, 1], [-2.85, -1.75, -1.6, -.5], [-4.5, -2.85, -.95, .7], [2.9, 4.8, -.35, .75]]; // laptop, mouse, red button, file, book stacks
function avoid(v) { const r = .24; for (const [x0, x1, z0, z1] of openB ? OB.concat([[-4.05, -1.95, .7, 1.6]]) : OB) if (v.x > x0 - r && v.x < x1 + r && v.z > z0 - r && v.z < z1 + r) { const d = [v.x - x0 + r, x1 + r - v.x, v.z - z0 + r, z1 + r - v.z], k = d.indexOf(Math.min(...d)); if (k === 0) v.x = x0 - r; else if (k === 1) v.x = x1 + r; else if (k === 2) v.z = z0 - r; else v.z = z1 + r; } return v; }
/* confidential dossier: pixel-art file with the live GitHub overview */
const fcv = cvs(768, 720), fg = fcv.getContext('2d'), sc = cvs(256, 240), P = sc.getContext('2d'), ftex = ctex(fcv), pic = new Image(); ftex.magFilter = THREE.NearestFilter; pic.src = 'assets/profile.png'; const wp = new Image(); wp.src = 'assets/wallpaper.png'; wp.onload = () => paintScr(); pic.onload = () => { paintScr(); paintFile(); };
const file = grp(-3.65, 0, -.12, { kind: 'file', tip: '<b>Top secret</b><br>Click to open the profile dossier' }); file.rotation.y = .12;
bx(file, 1.5, .03, 1.4, 0xc9a15f, 0, .015, 0, { roughness: .9 }); add(new THREE.PlaneGeometry(1.46, 1.36), new THREE.MeshBasicMaterial({ map: ftex, toneMapped: false }), 0, .0335, 0, file).rotation.x = -Math.PI / 2;
function paintFile() {
  if (!S.fileOpen) { closedFile(fg); ftex.magFilter = THREE.LinearFilter; ftex.needsUpdate = true; return; }
  ftex.magFilter = THREE.NearestFilter;
  const W = 256, H = 240, u = S.user || {}, h2 = (hue + 150) % 360, ok = pic.complete && pic.naturalWidth, ct = t => { const m = (Date.now() - t) / 6e4; return m < 1 ? 'now' : m < 60 ? Math.floor(m) + 'm' : m < 1440 ? Math.floor(m / 60) + 'h' : Math.floor(m / 1440) + 'd'; };
  P.imageSmoothingEnabled = false; P.textAlign = 'left'; P.textBaseline = 'top';
  if (!S.fileOpen) {
    P.fillStyle = '#d9b36e'; P.fillRect(0, 0, W, H); P.fillStyle = 'rgba(90,55,10,.14)'; for (let i = 0; i < 200; i++) P.fillRect((i * 97) % W, (i * 53) % H, 1, 1); P.fillStyle = 'rgba(0,0,0,.1)'; P.fillRect(0, 0, W, 3); P.fillRect(0, H - 3, W, 3); P.fillRect(0, 0, 3, H); P.fillRect(W - 3, 0, 3, H);
    P.save(); P.translate(88, 120); P.rotate(-.14); P.strokeStyle = '#c0262d'; P.lineWidth = 3; P.strokeRect(-60, -15, 120, 30); P.fillStyle = '#c0262d'; P.font = '700 19px "Pixelify Sans",monospace'; P.textAlign = 'center'; P.textBaseline = 'middle'; P.fillText('TOP SECRET', 0, 1); P.restore(); P.textAlign = 'left'; P.textBaseline = 'top';
    P.fillStyle = '#f4f1ea'; P.fillRect(150, 20, 86, 100); P.fillStyle = '#111'; P.fillRect(156, 26, 74, 74); if (ok) P.drawImage(pic, 156, 26, 74, 74); P.fillStyle = '#8a8d96'; P.fillRect(184, 14, 18, 12); P.fillStyle = '#333'; P.font = '500 7px "Space Mono",monospace'; P.fillText('@' + U, 157, 106);
    P.fillStyle = '#5a3a12'; P.font = '500 9px "Space Mono",monospace'; P.fillText('DANIEL INC. / CONFIDENTIAL', 10, 214);
  } else {
    P.fillStyle = '#efe6cf'; P.fillRect(0, 0, W, H); P.fillStyle = '#2a2620'; P.fillRect(0, 0, W, 16); P.fillStyle = '#ffd166'; P.font = '700 11px "Pixelify Sans",monospace'; P.fillText('PROFILE DOSSIER · CONFIDENTIAL', 6, 2);
    P.fillStyle = S.ok && !S.cached ? (Math.floor(Date.now() / 500) % 2 ? '#3dff7a' : '#1c6b38') : '#8a8d96'; P.fillRect(168, 5, 6, 6); P.fillStyle = '#fff'; P.font = '700 9px "Pixelify Sans",monospace'; P.fillText(S.ok && !S.cached ? 'LIVE' : 'OFFLINE', 178, 3); P.font = '500 7px "Space Mono",monospace'; if (S.t) P.fillText(S.t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), 206, 4);
    P.fillStyle = '#111'; P.fillRect(7, 21, 38, 38); if (ok) P.drawImage(pic, 9, 23, 34, 34);
    P.fillStyle = '#2a2620'; P.font = '700 13px "Pixelify Sans",monospace'; P.fillText((u.name || U).slice(0, 24), 52, 22); P.font = '500 8px "Space Mono",monospace'; P.fillStyle = '#6b6350'; P.fillText('@' + U, 52, 37); P.fillStyle = '#2a2620'; wrapT(P, u.bio || 'Projects by Daniel Inc.', 52, 47, 198, 10, 2);
    const stars = S.list.reduce((a, r) => a + r.st, 0), forks = S.list.reduce((a, r) => a + r.f, 0);
    [[S.list.length, 'repos'], [stars, 'stars'], [forks, 'forks'], [u.followers || 0, 'followers'], [u.following || 0, 'following']].forEach(([n, l], i) => { const x = 7 + i * 49; P.fillStyle = '#2a2620'; P.fillRect(x, 66, 45, 22); P.fillStyle = `hsl(${h2} 80% 62%)`; P.font = '700 11px "Pixelify Sans",monospace'; P.fillText(n, x + 4, 66); P.fillStyle = '#d9d2bd'; P.font = '500 7px "Space Mono",monospace'; P.fillText(l, x + 4, 79); });
    const a = S.act || { days: [], weeks: [], total: 0 }, mx = Math.max(1, ...a.days), wm = Math.max(1, ...a.weeks); P.fillStyle = '#6b6350'; P.font = '500 7px "Space Mono",monospace'; P.fillText(`90 DAYS · ${a.total} COMMITS`, 7, 92); P.fillText('PER WEEK', 138, 92);
    for (let i = 0; i < 91; i++) { const n = a.days[i] || 0, lv = n ? 1 + Math.min(3, Math.floor(n / (mx / 3.01))) : 0; P.fillStyle = lv ? `hsl(${h2} 75% ${72 - lv * 12}%)` : '#d8cfb4'; P.fillRect(7 + ((i / 7) | 0) * 8, 101 + (i % 7) * 7, 7, 6); }
    a.weeks.forEach((n, c) => { const h = Math.round(n / wm * 42); P.fillStyle = `hsl(${h2} 75% 55%)`; P.fillRect(138 + c * 9, 148 - h, 7, Math.max(1, h)); }); P.fillStyle = '#2a2620'; P.fillRect(138, 149, 117, 1);
    const lc = {}; S.list.forEach(r => { const k = r.l || 'Other'; lc[k] = (lc[k] || 0) + 1; }); const en = Object.entries(lc).sort((x, y) => y[1] - x[1]).slice(0, 6), tot = S.list.length || 1; let lx = 7;
    en.forEach(([k, n]) => { const w = Math.max(2, Math.round(n / tot * 242)); P.fillStyle = raw(k); P.fillRect(lx, 155, w, 6); lx += w; });
    en.slice(0, 4).forEach(([k, n], i) => { P.fillStyle = raw(k); P.fillRect(7 + i * 62, 165, 5, 5); P.fillStyle = '#2a2620'; P.font = '500 7px "Space Mono",monospace'; P.fillText(`${k.slice(0, 8)} ${Math.round(n / tot * 100)}%`, 15 + i * 62, 164); });
    P.fillStyle = '#2a2620'; P.fillRect(7, 176, 242, 1); P.fillStyle = '#6b6350'; P.font = '700 7px "Space Mono",monospace'; P.fillText('LIVE FEED', 7, 179); P.font = '500 7px "Space Mono",monospace';
    if (!S.items.length) P.fillText('Waiting for activity…', 7, 190);
    S.items.slice(0, 5).forEach((f, i) => { P.fillStyle = f.k === 'ev' ? '#2a2620' : '#a1241b'; P.fillText((ct(f.t) + '  ' + f.txt).slice(0, 56), 7, 190 + i * 9); });
  }
  fg.imageSmoothingEnabled = false; fg.drawImage(sc, 0, 0, 768, 720); ftex.needsUpdate = true;
}

/* low-poly hands (palm, four fingers, thumb, sleeve) */
function mkHand(s) {
  const g = new THREE.Group(), sk = M(0xf0b48e, { roughness: .6 }), fs = [];
  const nail = M(0xe79a90, { roughness: .3 }), lathe = (pts, m, p, z = 0) => { const o = add(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(a => new THREE.Vector2(...a))).getPoints(36), 28), m, 0, 0, z, p); o.rotation.x = -Math.PI / 2; return o; };
  const tipNail = (p, z) => add(new THREE.SphereGeometry(1, 16, 12), nail, 0, .024, z, p).scale.set(.018, .007, .028);
  const pg = new THREE.SphereGeometry(1, 40, 28), P = pg.attributes.position, sq = v => Math.sign(v) * Math.abs(v) ** .72; for (let i = 0; i < P.count; i++) { const z = P.getZ(i); P.setXYZ(i, sq(P.getX(i)) * .165 * (1 - .14 * z), P.getY(i) * .066, sq(z) * .2); } pg.computeVertexNormals(); add(pg, sk, 0, 0, 0, g);
  lathe([[.001, 0], [.098, .02], [.082, .14], [.096, .3]], sk, g, .12).rotation.x = Math.PI / 2; lathe([[.11, 0], [.125, .03], [.112, .07], [.135, .35], [.15, .75]], M(0x3b4270), g, .34).rotation.x = Math.PI / 2;
  [[-.114, .21], [-.038, .26], [.038, .25], [.114, .19]].forEach(([x, l]) => { const f = new THREE.Group(); f.position.set(x, 0, -.15); g.add(f); lathe([[.001, -.02], [.037, 0], [.032, l * .28], [.037, l * .5], [.03, l * .6]], sk, f); const f2 = new THREE.Group(); f2.position.z = -l * .55; f.add(f2); lathe([[.03, -.01], [.028, l * .16], [.031, l * .26], [.025, l * .4], [.001, l * .47]], sk, f2); tipNail(f2, -l * .33); fs.push(f); });
  const th = new THREE.Group(); th.position.set(-s * .14, -.01, 0); th.rotation.y = s * .7; g.add(th); lathe([[.001, -.03], [.056, .01], [.04, .09], [.042, .14], [.031, .21], [.001, .24]], sk, th); tipNail(th, -.19);
  g.userData.fs = fs; g.traverse(o => o.raycast = () => {}); g.scale.setScalar(1.15); g.visible = false; g.position.set(s * .9, -.8, 3.4); scene.add(g); return g;
}
const hands = [mkHand(-1), mkHand(1)]; let hMode = 'rest', lidWant = false, lidGo = false;
const edge = a => new THREE.Vector3(0, .12 - 2.1 * Math.sin(a), -.75 + LZ + 2.1 * Math.cos(a));
const handGoal = i => { const s = i ? 1 : -1; if (hMode === 'lid') return edge(S.la).add(new THREE.Vector3(s * .8, .12, .22)); if (hMode === 'type') return new THREE.Vector3(s * .55, .42, .3); return new THREE.Vector3(s * .9, -.8, 3.4); };

hands.forEach(h => h.traverse(o => { if (o.isMesh) o.material = new THREE.MeshPhysicalMaterial({ color: o.material.color, roughness: .6, sheen: .5, sheenColor: 0xff5a3c, sheenRoughness: .5 }); }));
/* repository books (one per repo, each a different color) */
function closedFile(g) {
  const T = (t, x, y, f, c = '#3b2a12') => { g.font = f; g.fillStyle = c; g.fillText(t, x, y); }, R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  g.save(); g.textAlign = 'left'; g.textBaseline = 'top'; const m = g.createLinearGradient(0, 0, 768, 720); m.addColorStop(0, '#e6c385'); m.addColorStop(1, '#c99a55'); R(0, 0, 768, 720, m);
  for (let i = 0; i < 5000; i++) R((i * 197.3) % 768, (i * 89.7) % 720, 1 + i % 3, 1, i % 2 ? 'rgba(90,55,15,.18)' : 'rgba(255,240,205,.2)');
  R(40, 0, 3, 720, 'rgba(90,55,15,.3)'); R(70, 28, 300, 58, '#f4efe0'); T('DANIEL INC.', 88, 40, '700 34px Courier New');
  T('CASE FILE  DI-' + new Date().getFullYear(), 74, 110, '700 24px Courier New'); ['SUBJECT:', 'CLEARANCE:', 'STATUS:', 'NOTES:'].forEach((t, i) => { T(t, 74, 180 + i * 52, '700 24px Courier New'); R(250, 180 + i * 52, [170, 90, 130, 180][i], 24, '#17120c'); });
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 18; g.translate(590, 190); g.rotate(.07); R(-120, -140, 240, 290, '#faf7ee'); g.shadowColor = 'transparent'; R(-102, -122, 204, 210, '#222'); if (pic.complete && pic.naturalWidth) g.drawImage(pic, -102, -122, 204, 210); T('@' + U, -102, 106, '20px Courier New');
  g.strokeStyle = '#8b929e'; g.lineWidth = 7; g.beginPath(); g.roundRect(-55, -172, 34, 100, 17); g.roundRect(-47, -150, 18, 68, 9); g.stroke(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.translate(330, 500); g.rotate(-.13); g.strokeStyle = g.fillStyle = 'rgba(178,28,36,.85)'; g.lineWidth = 8; g.strokeRect(-240, -62, 480, 124); g.lineWidth = 2; g.strokeRect(-228, -50, 456, 100); g.textAlign = 'center'; g.textBaseline = 'middle'; T('CONFIDENTIAL', 0, 4, '900 62px Courier New', g.fillStyle);
  g.setTransform(1, 0, 0, 1, 0, 0); g.strokeStyle = 'rgba(100,55,20,.28)'; g.lineWidth = 9; g.beginPath(); g.arc(650, 590, 70, .4, 5.6); g.stroke(); g.textAlign = 'left'; T('EYES ONLY. CLICK TO OPEN.', 74, 650, '700 24px Courier New'); g.restore();
}
const books = [], ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), OPEN = new THREE.Vector3(-2.5, .0125, 1.15); let openB = null;
const inside = new THREE.Group(), cL = cvs(512, 400), cR = cvs(512, 400), cN = cvs(256, 208), pgM = c => new THREE.MeshBasicMaterial({ map: ctex(c) });
const pL = add(new THREE.PlaneGeometry(.9, .7), pgM(cL), -1, .1085, 0, inside), pR = add(new THREE.PlaneGeometry(.9, .7), pgM(cR), .02, .0845, 0, inside), nt = add(new THREE.PlaneGeometry(.44, .36), pgM(cN), .2, .0865, .17, inside);
[pL, pR, nt].forEach(p => { p.rotation.x = -Math.PI / 2; p.castShadow = false; }); nt.rotation.z = .12; nt.userData.kind = 'note'; inside.visible = false;
const cloth = normalMap(27, 27), pc = cvs(64, 64), px = pc.getContext('2d'); px.fillStyle = '#f3ead2'; px.fillRect(0, 0, 64, 64); px.fillStyle = 'rgba(120,95,60,.35)'; for (let y = 2; y < 64; y += 5) px.fillRect(0, y, 64, 1.5);
const pagesT = ctex(pc), pages = (g, x) => add(new THREE.BoxGeometry(.94, .07, .72), M(0xf2d890, { map: pagesT, metalness: .45, roughness: .42 }), x, .0475, 0, g);
function shelf() {
  books.forEach(b => { b.remove(inside); b.traverse(o => { if (o.isMesh || o.isPoints) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } }); scene.remove(b); }); books.length = 0; openB = null; inside.visible = false;
  S.list.slice(0, MAX).forEach((r, i) => {
    const hu = hsh(r.n) % 360, col = new THREE.Color().setHSL(hu / 360, .5, .17, THREE.SRGBColorSpace), k = i % 12, g = new THREE.Group();
    grain(bx(g, 1, .025, .78, col, 0, 0, 0, { normalMap: cloth }).material, [40, 40, 40], .14, .15); pages(g, .02); for (let n = 0; n < 9; n++) bx(g, .935, .0022, .722 + Math.random() * .012, 0xefe0b4, .025 + Math.random() * .016, .0165 + n * .0078, 0); for (const z of [-.37, .375]) bx(g, .006, .122, .014, 0xd9b45a, -.525, .0475, z, { metalness: .9, roughness: .3, envMapIntensity: 1 }); bx(g, .03, .12, .78, col.clone().offsetHSL(0, 0, -.08), -.51, .0475, 0);
    const lb = pages(g, -1); lb.visible = false; const cp = new THREE.Group(); cp.position.set(-.5, .095, 0); g.add(cp); bx(cp, 1, .025, .78, col, .5, 0, 0, { normalMap: cloth });
    const GOLD = '#e7c46a', RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    const leather = (w, h) => { const c = cvs(w, h), x = c.getContext('2d'); x.fillStyle = `hsl(${hu} 45% 13%)`; x.fillRect(0, 0, w, h); for (let n = 0; n < w * h / 45; n++) { x.fillStyle = n % 2 ? 'rgba(0,0,0,.28)' : 'rgba(255,225,190,.08)'; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } return [c, x]; };
    const eye = (x, a, b, z, awake) => { x.lineWidth = z * .1; x.beginPath(); x.moveTo(a - z, b); x.quadraticCurveTo(a, b + (awake ? -z : z * .55), a + z, b); if (awake) x.quadraticCurveTo(a, b + z, a - z, b); x.stroke(); if (awake) { x.beginPath(); x.ellipse(a, b, z * .17, z * .42, 0, 0, 7); x.fill(); } else for (let n = -2; n <= 2; n++) { x.beginPath(); x.moveTo(a + n * z * .3, b + z * .32); x.lineTo(a + n * z * .4, b + z * .55); x.stroke(); } };
    const art = awake => { const [c, x] = leather(592, 80); x.fillStyle = GOLD; x.fillRect(0, 5, 592, 3); x.fillRect(0, 72, 592, 3); x.strokeStyle = x.fillStyle = awake ? '#9ff7ff' : GOLD; eye(x, 50, 40, 25, awake); x.fillStyle = GOLD; x.textBaseline = 'middle'; x.font = '700 32px Georgia,serif'; x.fillText(r.n.slice(0, 20), 96, 42); x.font = '22px serif'; x.fillText(r.h ? '✦ PORTAL' : RUNES.slice(hu % 18, hu % 18 + 4), 458, 42); return ctex(c); };
    const cover = awake => { const [c, x] = leather(296, 376), glow = awake ? '#9ff7ff' : GOLD; x.strokeStyle = GOLD; x.lineWidth = 4; x.strokeRect(14, 14, 268, 348); x.lineWidth = 1.5; x.strokeRect(22, 22, 252, 332);
      [[22, 22, 0], [274, 22, 1.571], [274, 354, 3.142], [22, 354, 4.712]].forEach(([a, b, q]) => { for (const z of [14, 30, 46]) { x.beginPath(); x.arc(a, b, z, q, q + 1.571); x.stroke(); } });
      x.strokeStyle = x.fillStyle = x.shadowColor = glow; x.shadowBlur = awake ? 18 : 5; x.lineWidth = 2; for (const z of [58, 88]) { x.beginPath(); x.arc(148, 198, z, 0, 7); x.stroke(); }
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '18px serif'; for (let n = 0; n < 16; n++) { const a = n / 16 * 6.283; x.save(); x.translate(148 + Math.cos(a) * 73, 198 + Math.sin(a) * 73); x.rotate(a + 1.571); x.fillText(RUNES[(n * 7 + hu) % RUNES.length], 0, 0); x.restore(); }
      x.globalAlpha = .45; x.beginPath(); for (let n = 0; n <= 5; n++) x.lineTo(148 + Math.cos(n * 2.513 - 1.571) * 58, 198 + Math.sin(n * 2.513 - 1.571) * 58); x.stroke(); x.globalAlpha = 1; eye(x, 148, 198, 34, awake);
      x.shadowBlur = 0; x.fillStyle = GOLD; x.font = '700 28px Georgia,serif'; (r.n.match(/.{1,15}/g) || []).slice(0, 2).forEach((t, n) => x.fillText(t, 148, 58 + n * 30)); x.font = 'italic 19px Georgia,serif'; x.fillText(r.h ? 'open the portal' : 'read the pages', 148, 326); return ctex(c); };
    const tex = [art(false), art(true)], sp = add(new THREE.PlaneGeometry(.74, .1), new THREE.MeshBasicMaterial({ map: tex[0] }), -.527, .0475, 0, g); sp.rotation.y = -Math.PI / 2; sp.castShadow = false;
    const tex2 = [cover(false), cover(true)], cm = add(new THREE.PlaneGeometry(.74, .94), new THREE.MeshStandardMaterial({ map: tex2[0], emissive: 0xffffff, emissiveMap: tex2[0], emissiveIntensity: .3, roughness: .5 }), .5, .0135, 0, cp); cm.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); cm.castShadow = false; cm.material.normalMap = heightNormal(tex2[0].image, 2.5);
    const gilt = { metalness: 1, roughness: .26, envMapIntensity: 1.4 }; for (const a of [.035, .965]) for (const z of [-.36, .36]) bx(cp, .085, .032, .085, 0xc9a04a, a, 0, z, gilt); bx(cp, .09, .034, .12, 0xc9a04a, .965, 0, 0, gilt);
    add(new THREE.OctahedronGeometry(.034), M(0x7ee8ff, { emissive: 0x2ab8ff, emissiveIntensity: 1.8 }), .965, .034, 0, cp);
    const spark = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 120 }, (_, n) => (Math.random() - (n % 3 === 1 ? 0 : .5)) * [1.2, .5, .9][n % 3]), 3)), new THREE.PointsMaterial({ color: 0x9ff7ff, size: .028, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); spark.visible = false; spark.raycast = () => {}; g.add(spark);
    const rib = bx(g, .2, .006, .05, col.clone().offsetHSL(.5, .2, .15), .56, .075, .2);
    g.userData = { kind: 'book', r, cp, lb, sp, tex, rib, cm, tex2, spark, home: new THREE.Vector3(3.35 + (i < 12 ? 0 : 1), .0125 + k * .125, .2 + (Math.random() - .5) * .06), hr: Math.PI / 2 + (Math.random() - .5) * .08 };
    g.position.copy(g.userData.home); g.rotation.y = g.userData.hr; scene.add(g); books.push(g);
  });
}
function paintBook() {
  const r = S.sel; if (!r) return; const a = cL.getContext('2d'), b = cR.getContext('2d');
  [a, b].forEach(x => { x.fillStyle = '#f7f0dc'; x.fillRect(0, 0, 512, 400); x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(x === a ? 500 : 0, 0, 12, 400); x.fillStyle = '#2a2620'; x.textBaseline = 'top'; });
  a.font = '700 34px "Pixelify Sans",monospace'; wrapT(a, r.n, 28, 28, 456, 38, 2); a.font = '500 20px "Space Mono",monospace'; a.fillText(r.l || 'No language', 28, 150); a.fillText(`${r.st} stars  ${r.f} forks`, 28, 184); a.fillText('Updated ' + ago(r.p), 28, 218);
  b.font = '500 21px "Space Mono",monospace'; wrapT(b, r.d || 'No description yet.', 28, 28, 456, 30, 10);
  const n = cN.getContext('2d'); n.fillStyle = '#' + new THREE.Color(THEMES[S.theme][1]).getHexString(); n.fillRect(0, 0, 256, 208); n.fillStyle = '#222'; n.textBaseline = 'top';
  if (r.h) { n.font = '700 20px "Pixelify Sans",monospace'; n.fillText('Website', 16, 14); n.font = '700 16px "Courier New",Courier,monospace'; wrapT(n, site$(r.h).replace(/^https?:\/\//, ''), 16, 56, 224, 22, 3); n.font = '500 15px "Pixelify Sans",monospace'; n.fillText('Click to open', 16, 170); }
  [pL, pR, nt].forEach(p => p.material.map.needsUpdate = true); nt.visible = !!r.h;
}

/* laptop screen: pixel-art wallpaper of Daniel, or a browser typing the website address */
function fit(x, t, maxW, size) { let s = size; x.font = `${s}px "Courier New",Courier,monospace`; while (x.measureText(t).width > maxW && s > 11) { s--; x.font = `${s}px "Courier New",Courier,monospace`; } if (x.measureText(t).width > maxW) { let n = t.length; while (n > 4 && x.measureText('…' + t.slice(-n)).width > maxW) n--; t = '…' + t.slice(-n); } return t; }
function paintScr() {
  const w = 1024, h = 640; g.textBaseline = 'middle';
  if (S.scr === 'browser') {
    g.fillStyle = '#e9ebf3'; g.fillRect(0, 0, w, h); g.fillStyle = '#cfd3e2'; g.fillRect(0, 0, w, 34); g.fillStyle = '#f7f8fc'; g.fillRect(12, 6, 240, 28); g.fillStyle = `hsl(${hue + 150} 80% 55%)`; g.fillRect(22, 14, 12, 12);
    g.fillStyle = '#2a2d3a'; g.font = '14px sans-serif'; g.fillText(((S.typed || '').replace(/^https?:\/\//, '').split('/')[0] || 'New tab').slice(0, 24), 42, 21);
    g.fillStyle = '#f7f8fc'; g.fillRect(0, 34, w, 42); g.fillStyle = '#6b7088'; g.font = '22px sans-serif'; g.fillText('‹   ›   ⟳', 18, 56); g.fillStyle = '#fff'; g.fillRect(120, 40, w - 160, 30); g.strokeStyle = '#c4c9da'; g.lineWidth = 2; g.strokeRect(120, 40, w - 160, 30);
    g.fillStyle = '#4a9d5b'; g.fillRect(132, 50, 9, 9); g.fillStyle = '#1b1d27'; g.fillText(fit(g, (S.typed || '') + (Math.floor(Date.now() / 450) % 2 ? '|' : ' '), w - 160 - 52, 17), 152, 56);
    g.fillStyle = '#8a8fa3'; g.font = '20px sans-serif'; g.fillText('Loading…', w / 2 - 40, h / 2);
  } else {
    if (wp.complete && wp.naturalWidth) { g.imageSmoothingEnabled = false; g.drawImage(wp, 0, 0, w, h); g.imageSmoothingEnabled = true; } else { g.fillStyle = '#3a2a4a'; g.fillRect(0, 0, w, h); }
    [['Recycle Bin', 18, '#e8e8ee'], ['Docs', 100, '#ffd166']].forEach(([n, y, c]) => { g.fillStyle = c; g.fillRect(24, y, 34, 34); g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.shadowColor = '#000'; g.shadowBlur = 4; g.fillText(n, 20, y + 46); g.shadowBlur = 0; });
  }
  g.fillStyle = 'rgba(14,16,26,.93)'; g.fillRect(0, h - 40, w, 40);
  for (let i = 0; i < 8; i++) { g.fillStyle = ['#4cc2ff', '#e8e8ee', '#ffd166', '#a78bfa', '#ff7a7a', '#7dffb0', '#ffa94d', '#9fd8ff'][i]; g.fillRect(w / 2 - 100 + i * 26, h - 30, 20, 20); }
  g.fillStyle = '#e8e8ee'; g.font = '15px sans-serif'; g.fillText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), w - 78, h - 20); tex.needsUpdate = true;
}

/* themes: the big red button cycles them (room, desk, lamp light and sticky notes) */
const LV = [1, .4, 0]; let lv = 0, hue = 210;
function lights() { const v = LV[lv]; lampSpot.intensity = 20 * v; lampGlow.intensity = 2 * v; bulbM.emissiveIntensity = .35 * v; hemi.intensity = 1.05 * (.2 + .8 * v); key.intensity = 1.9 * (.2 + .8 * v); moon.intensity = 1.3 * (.35 + .65 * v); notes.forEach(m => m.material.emissive.copy(m.material.color).multiplyScalar(.28 * v)); }
const dimLights = () => { lv = (lv + 1) % 3; lights(); };
function tint() {
  const [h, n] = THEMES[S.theme]; hue = h; R.style.setProperty('--h', h); const c = (o, s, l) => new THREE.Color().setHSL(((h + o) % 360 + 360) % 360 / 360, s, l, THREE.SRGBColorSpace);
  scene.background = c(0, .45, .06); scene.fog.color.copy(scene.background); wallMat.color.copy(c(-4, .24, .23)); hemi.color.copy(c(0, .25, .84)); hemi.groundColor.copy(c(40, .25, .36)); moon.color.copy(c(20, .8, .7)); deskMat.color.setHSL(.06, .24, .4, THREE.SRGBColorSpace); woodMat.color.setHSL(.056, .34, .3, THREE.SRGBColorSpace);
  lampSpot.color.set(n); lampGlow.color.set(n); notes.forEach((m, i) => { m.material.color.set(n).offsetHSL(0, 0, (i % 3 - 1) * .04); m.material.emissive.copy(m.material.color).multiplyScalar(.28 * LV[lv]); }); paintBook(); paintFile();
}
const press = () => { capT = performance.now() + 220; S.theme = (S.theme + 1) % THEMES.length; ls.s('dinc-theme', S.theme); tint(); };

/* camera moves, laptop lid, typing, deployed site on the laptop screen */
const site = $('#site'), bar = $('#bar'); let goal = null, tmr = 0;
const go = v => { goal = { p: v.p.clone(), t: v.t.clone() }; };
function setOut() { const r = S.sel, u = r && site$(r.h); $('#out').href = S.view === 'screen' && u ? u : r ? r.u : 'https://github.com/' + U; $('#out').textContent = S.view === 'screen' && u ? 'Open site in new tab' : 'Open on GitHub'; }
function setView(v) { S.view = v; bar.hidden = v === 'home'; ctl.enabled = v !== 'screen'; setOut(); }
const hideSite = () => { site.hidden = true; if (site.src && site.src !== 'about:blank') site.src = 'about:blank'; };
function pick(r) { if (S.view === 'screen' || S.sel === r) return; const b = books.find(x => x.userData.r === r); if (!b) return; S.sel = r; openB = b; b.add(inside); paintBook(); setView('book'); go(BOOKV); if (r.h) setTimeout(() => { if (S.sel === r && S.view === 'book') typeSite(); }, 1600); }
function eject() { clearInterval(tmr); os.hide(); S.wantOS = false; S.fileOpen = false; paintFile(); if (S.dirty) { S.dirty = false; setTimeout(() => { shelf(); items(); }, 600); } S.typed = ''; S.scr = 'desk'; hMode = 'rest'; S.pend = null; hideSite(); S.sel = null; openB = null; paintScr(); setView('home'); go(HOME); }
const FILEV = { p: new THREE.Vector3(-3.65, 3, 1.2), t: new THREE.Vector3(-3.65, .03, -.12) };
function openFile() { if (S.view === 'screen') return; S.sel = null; openB = null; S.fileOpen = true; tip.style.opacity = 0; paintFile(); setView('file'); go(FILEV); }
const scrRect = () => { cam.updateMatrixWorld(); scr.updateWorldMatrix(true, false); const P = (x, y) => { const v = scr.localToWorld(new THREE.Vector3(x, y, 0)).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }; const a = P(-1.4, .875), b = P(1.4, -.875); return [a[0], a[1], b[0] - a[0], b[1] - a[1]]; };
const os = makeOS({ user: U, repos: () => S.list, profile: () => S.user, close: () => eject(), activity: () => S.items, shutdown: () => { eject(); S.lid = false; } });
function openOS() { S.wantOS = false; S.sel = null; openB = null; S.fileOpen = false; tip.style.opacity = 0; hMode = 'rest'; setView('screen'); zoomScr(); os.show(); os.place(...scrRect()); }
function openLid() { if (!S.lid && !lidWant) { lidWant = true; hMode = 'lid'; } }
function typeSite() { S.pend = S.sel; if (!S.lid) openLid(); else startType(); }
function zoomScr() { scr.updateWorldMatrix(true, false); const c = scr.localToWorld(new THREE.Vector3()), n = new THREE.Vector3(0, 0, 1).transformDirection(scr.matrixWorld), k = Math.tan(cam.fov * Math.PI / 360), d = Math.max(.93 / k, 1.48 / (k * cam.aspect)) * 1.16; goal = { p: c.clone().addScaledVector(n, d), t: c }; }
function startType() {
  const u = site$(S.pend.h); S.scr = 'browser'; S.typed = ''; hMode = 'type'; setView('screen'); zoomScr(); paintScr(); let i = 0; clearInterval(tmr);
  tmr = setInterval(() => { S.typed = u.slice(0, ++i); paintScr(); if (i >= u.length) { clearInterval(tmr); setTimeout(() => { if (S.view === 'screen') { site.src = u; site.hidden = false; place(); hMode = 'rest'; } }, 700); } }, 85);
}
function place() {
  cam.updateMatrixWorld(); scr.updateWorldMatrix(true, false); const P = (x, y) => { const v = scr.localToWorld(new THREE.Vector3(x, y, 0)).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
  const a = P(-1.4, .875 - 1.75 * 76 / 640), b = P(1.4, -.875 + 1.75 * 40 / 640); Object.assign(site.style, { left: a[0] + 'px', top: a[1] + 'px', width: b[0] - a[0] + 'px', height: b[1] - a[1] + 'px' });
}

grain(paint, [40, 40, 40], .05, .25); 
decal(1, .9, { color: 0, opacity: .6 }, .003, .65, scene).position.x = 1.95; decal(1.3, 1.3, { color: 0, opacity: .55 }, .0025, -1.05, scene).position.x = -2.3;
[lt, tl2, ug].forEach(m => m.color.multiplyScalar(2.2));  grain(paint, [40, 40, 40], .05, .25);
notes.forEach(n => { n.material.onBeforeCompile = sh => { sh.vertexShader = 'varying vec3 vN;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvN=(modelMatrix*vec4(transformed,1.)).xyz;'); sh.fragmentShader = 'varying vec3 vN;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=1.+2.4*exp(-pow(distance(vN,vec3(-3.8,2.25,-.65))*3.2,2.));'); }; });
const halo = (x, y, z, size, color, opacity) => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: softT, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false })); h.position.set(x, y, z); h.scale.setScalar(size); h.raycast = () => {}; scene.add(h); return h; };
const lampHalo = halo(-3.8, 2.22, -.45, 1.5, 0xffd36b, .09); blink.forEach(b => halo(b.position.x, b.position.y, b.position.z + .05, .22, 0xff3030, .16));
for (const [z, o] of [[-5.6, .35], [-8.2, .5]]) { const p = haze.clone(); p.material = haze.material.clone(); p.material.opacity = o; p.position.z = z; scene.add(p); }
let hov = null, typing = false; const popped = new Set();
renderer.domElement.addEventListener('pointerleave', () => hov = null);
const paperN = normalMap(6, 8); file.traverse(o => { if (o.material?.isMeshStandardMaterial) { o.material.normalMap = paperN; o.material.normalScale.set(.25, .25); } });
const par = new THREE.Vector2(), aim = new THREE.Vector2(); addEventListener('pointermove', e => aim.set(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5));
const chrome = M(0xdfe3ea, { metalness: 1, roughness: .2, envMapIntensity: 1.3 });
car.children.slice().forEach(c => { if (!wheels.includes(c)) car.remove(c); }); Object.assign(paint, { metalness: .65, roughness: .22 });
const WX = Math.max(...wheels.map(w => Math.abs(w.position.x)));
const shell = (pts, depth, bevel, mat) => { const q = new THREE.Shape(); q.moveTo(...pts[0]); pts.slice(1).forEach(a => a.length > 2 ? q.quadraticCurveTo(...a) : q.lineTo(...a)); const e = new THREE.ExtrudeGeometry(q, { depth, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 32 }); e.translate(0, 0, -depth / 2); return add(e, mat, 0, 0, 0, car); };
const ink = M(0x0a0b0e, { roughness: .45, metalness: .5 }), pane = M(0x0d1826, { metalness: .8, roughness: .05, envMapIntensity: 1.6 });
shell([[-.255, .045], [-.262, .125], [-.2, .14, -.11, .125], [.06, .108], [.2, .094, .272, .058], [.27, .038], [WX + .062, .038], [WX, .172, WX - .062, .038], [-WX + .062, .038], [-WX, .172, -WX - .062, .038]], .135, .02, paint);
shell([[-.11, .112], [-.04, .182, .015, .18], [.07, .176, .145, .098]], .082, .026, pane);
shell([[-.205, .128], [-.07, .196, .012, .188], [.012, .18], [-.06, .172, -.13, .124]], .022, .005, paint);
for (const z of [-.06, .06]) { bx(car, .012, .055, .01, ink, -.228, .158, z); const lamp2 = bx(car, .048, .007, .034, M(0xffffff, { emissive: 0xcfe8ff, emissiveIntensity: 2 }), .225, .087, z * .9); lamp2.rotation.z = -.3; cy(car, .012, .012, .02, 16, chrome, -.262, .062, z * .55).rotation.z = Math.PI / 2; }
bx(car, .06, .009, .2, paint, -.238, .19, 0); for (const z of [-.101, .101]) bx(car, .062, .026, .006, ink, -.238, .187, z);
for (const z of [-.079, .079]) { bx(car, .075, .03, .005, ink, -.02, .082, z).rotation.z = .18; bx(car, .14, .01, .008, ink, .0, .042, z); }
bx(car, .05, .008, .17, ink, .255, .033, 0); bx(car, .006, .012, .13, M(0xff2030, { emissive: 0xff1020, emissiveIntensity: 1.8 }), -.263, .108, 0); car.scale.setScalar(1.15);
carGlow.intensity = .25; mLight.intensity = .3; mo.traverse(m => { if (m.geometry === mg) Object.assign(m.material, { roughness: .65, metalness: .05, clearcoat: .25, envMapIntensity: .45 }); });

add(new THREE.CapsuleGeometry(.011, .03, 6, 10), chrome, 0, .122, -.05, mo).rotation.x = Math.PI / 2;
add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, .04, -.27], [0, .012, -.5], [.22, .012, -.8], [.1, .012, -1.2], [.3, .012, -1.9]].map(p => new THREE.Vector3(...p))), 120, .011, 8), M(0x23242c, { roughness: .75, normalMap: normalMap(160, 3) }), 0, 0, 0, mo);
// "Car Concept" by Eric Chadwick, (c) 2024 Darmstadt Graphics Group, CC BY 4.0. The built-in car stays if this fails to load.
new GLTFLoader().load('assets/supercar.glb', g => {
  const m = g.scene, size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()); if (size.z > size.x) m.rotation.y = Math.PI / 2;
  m.scale.setScalar(.72 / Math.max(size.x, size.z)); const bb = new THREE.Box3().setFromObject(m), c = bb.getCenter(new THREE.Vector3()); m.position.set(-c.x, -bb.min.y, -c.z);
  m.traverse(o => { o.raycast = () => {}; if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const q = o.material; q.flatShading = true; q.roughness = Math.max(q.roughness, .4); if (q.clearcoat) q.clearcoat = .35; q.needsUpdate = true; });
  car.clear(); car.scale.setScalar(1); car.add(m); carGlow.visible = false;
  const hitBox = new THREE.Mesh(new THREE.BoxGeometry(.74, .22, .34), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); hitBox.position.y = .11; car.add(hitBox);
}, undefined, () => {});
// photographic hardwood (three.js examples) for the desk and window timber
const wt = f => { const t = new THREE.TextureLoader().load(`assets/wood_${f}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1.5); t.anisotropy = 16; t.magFilter = THREE.NearestFilter; return t; };
const wdif = wt('diffuse'), wbump = wt('bump'); wdif.colorSpace = THREE.SRGBColorSpace;
for (const m of [deskMat, woodMat]) { m.map = wdif; m.normalMap = null; m.bumpMap = wbump; m.bumpScale = 1.4; m.needsUpdate = true; }
deskMat.roughnessMap = wt('roughness'); deskMat.roughness = .85;
// pink-violet city light spilling through the window
RectAreaLightUniformsLib.init(); const cityLight = new THREE.RectAreaLight(0xf2b8d4, .55, 6, 2.4); cityLight.position.set(0, 2.35, -1.7); cityLight.lookAt(0, .3, 2.5); scene.add(cityLight);
// window mouldings and brass latch
for (const x of [-2.93, 2.93]) bx(scene, .05, 2.56, .05, woodMat, x, 2.35, -1.55);
for (const y of [1.1, 3.56]) bx(scene, 5.9, .05, .05, woodMat, 0, y, -1.55);
const latchM = new THREE.MeshPhysicalMaterial({ color: 0xc9a04a, metalness: 1, roughness: .22, clearcoat: .6 });
cy(scene, .05, .05, .035, 32, latchM, 0, 2.18, -1.6).rotation.x = Math.PI / 2; bx(scene, .19, .034, .03, latchM, .075, 2.18, -1.565);
// loose sheets under the dossier and a steel paperclip
const ragged = (w, d) => { const g = new THREE.BoxGeometry(w, .004, d, 30, 1, 30), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); if (Math.abs(x) > w / 2 - .001 || Math.abs(z) > d / 2 - .001) { const n = Math.sin(x * 91 + z * 57) * .007; P.setXYZ(i, x + n, P.getY(i), z + n); } } return g; };
const fb = new THREE.Box3().setFromObject(file), fs = fb.getSize(new THREE.Vector3()), fc = fb.getCenter(new THREE.Vector3()); file.position.y += .016;
[[.07, 0xf4f0e4], [-.05, 0xe9e4d6], [.02, 0xfaf7ee]].forEach(([a, col], n) => { const sheet = add(ragged(fs.x * .9, fs.z * .88), M(col, { roughness: .9, emissive: 0xffd9a0, emissiveIntensity: .05, normalMap: normalMap(5, 6) }), fc.x + a * .6, .004 + n * .005, fc.z - a * .4, scene); sheet.rotation.y = a; file.attach(sheet); });
const clip = add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0], [0, .2], [.07, .2], [.07, -.02], [.018, -.02], [.018, .15], [.05, .15], [.05, .04]].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', .15), 160, .006, 10), latchM, fc.x - fs.x * .18, fb.max.y + .024, fb.min.z + .02, scene); file.attach(clip);
const carShade = decal(.6, .4, { color: 0, opacity: .7 }, .0035, 0, scene);
const shaft = add(new THREE.ConeGeometry(.9, 2.3, 48, 1, true), lightCone(), -3.6, 1.15, -.4); shaft.raycast = () => {};
shaft.castShadow = shaft.receiveShadow = false;
/* pointer: hover tooltips, clicks, car dragging */
const tip = $('#tip'), cvEl = renderer.domElement, plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pv = new THREE.Vector3(); let down = null, drag = false;
const vis = o => { while (o) { if (!o.visible) return false; o = o.parent; } return true; }, own = o => { while (o) { if (o.userData.kind) return o; o = o.parent; } return null; };
const hit = e => { mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, cam); const h = ray.intersectObjects(scene.children, true).find(x => vis(x.object)); return h && own(h.object); };
cvEl.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; const o = hit(e); if (o && o.userData.kind === 'car') { drag = true; ctl.enabled = false; } });
cvEl.addEventListener('pointerup', e => {
  if (drag) { drag = false; ctl.enabled = S.view !== 'screen'; return; } if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const o = hit(e); if (!o) return; const k = o.userData.kind; if (k === 'book') pick(o.userData.r); else if (k === 'note') typeSite(); else if (k === 'laptop') { if (S.view === 'screen') return; if (S.lid) openOS(); else { S.wantOS = true; go({ p: new THREE.Vector3(0, 2.5, 4.3), t: new THREE.Vector3(0, .6, 0) }); openLid(); } } else if (k === 'btn') press(); else if (k === 'lamp') dimLights(); else if (k === 'file') openFile();
});
cvEl.addEventListener('pointermove', e => {
  hov = S.view === 'home' && !drag ? hit(e) || null : null;
  if (drag) { ray.setFromCamera(mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), cam); if (ray.ray.intersectPlane(plane, pv)) carT.set(Math.max(-4.3, Math.min(4.3, pv.x)), 0, Math.max(-1.4, Math.min(1.75, pv.z))); avoid(carT); return; }
  if (S.view === 'screen') return; const o = hit(e), d = o && !(o.userData.kind === 'file' && S.fileOpen) && (o.userData.tip || (o.userData.r && `<b>${E(o.userData.r.n)}</b>${o.userData.r.h ? '<br>Has a live site' : ''}`)); cvEl.style.cursor = o ? 'pointer' : ''; tip.style.opacity = d ? 1 : 0; if (d) { tip.innerHTML = d; tip.style.transform = `translate(${Math.min(e.clientX + 14, innerWidth - 310)}px,${e.clientY + 14}px)`; }
});

/* GitHub data (ETag cached: 304 replies cost no rate limit); re-synced every minute */
async function gh(path) {
  const k = 'dinc:' + path; let c = null; try { c = JSON.parse(ls.g(k)); } catch {}
  try {
    let r = null;
    if (!S.noProxy) { try { r = await fetch('/api/gh?path=' + encodeURIComponent(path), { cache: 'no-cache' }); if (!r.ok) { r = null; S.noProxy = true; } } catch { r = null; S.noProxy = true; } } // optional Vercel proxy, see README
    if (!r) { r = await fetch(A + path, { cache: 'no-cache', headers: { Accept: 'application/vnd.github+json', ...(c && c.t ? { 'If-None-Match': c.t } : {}) } }); if (r.status === 304 && c) return c.d; if (!r.ok) throw 0; }
    const d = await r.json(); ls.s(k, JSON.stringify({ t: r.headers.get('ETag'), d })); return d;
  } catch { if (c) { S.cached = true; return c.d; } throw 0; }
}
async function repos() { let all = []; for (let p = 1; p <= 3; p++) { const d = await gh(`/users/${U}/repos?per_page=100&sort=pushed&page=${p}`); all = all.concat(d); if (d.length < 100) break; } return all; }
function activity(ev, list) {
  const m = {}, k = d => d.toISOString().slice(0, 10);
  for (const e of ev) if (e.type === 'PushEvent') { const d = k(new Date(e.created_at)); m[d] = (m[d] || 0) + Math.max(1, (e.payload && e.payload.size) || 1); }
  if (!ev.length) list.forEach(r => { const d = k(new Date(r.p)); m[d] = (m[d] || 0) + 1; });
  const days = []; for (let i = 90; i >= 0; i--) days.push(m[k(new Date(Date.now() - i * 864e5))] || 0);
  const weeks = []; for (let c = 0; c < 13; c++) weeks.push(days.slice(c * 7, c * 7 + 7).reduce((a, b) => a + b, 0));
  return { days, weeks, total: days.reduce((a, b) => a + b, 0) };
}
const prog = (n, t) => window.boot && window.boot.p(n, t);
const slim = r => ({ id: r.id, n: r.n, h: r.h, d: r.d, l: r.l, st: r.st, f: r.f, ar: r.ar, p: r.p });
function diff(old, cur, u, ou) {
  const out = [], add = (k, txt, r) => out.push({ t: Date.now(), k, txt, r }), pm = new Map(old.map(r => [r.id, r])), cm = new Map(cur.map(r => [r.id, r])), pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  for (const r of cur) { const o = pm.get(r.id); if (!o) { add('new', `New repository: ${r.n}`, r.n); continue; }
    if (o.n !== r.n) add('ren', `Renamed ${o.n} to ${r.n}`, r.n);
    if ((o.h || '') !== (r.h || '')) add('site', r.h ? `Website ${o.h ? 'changed' : 'added'} on ${r.n}: ${r.h.replace(/^https?:\/\//, '')}` : `Website removed from ${r.n}`, r.n);
    if ((o.d || '') !== (r.d || '')) add('desc', `Description updated on ${r.n}`, r.n);
    if (o.l !== r.l) add('lang', `${r.n} language is now ${r.l || 'none'}`, r.n);
    if (o.st !== r.st) add('star', `${r.n} ${r.st > o.st ? 'gained' : 'lost'} ${pl(Math.abs(r.st - o.st), 'star')}`, r.n);
    if (o.f !== r.f) add('fork', `${r.n} ${r.f > o.f ? 'gained' : 'lost'} ${pl(Math.abs(r.f - o.f), 'fork')}`, r.n);
    if (!!o.ar !== !!r.ar) add('arch', r.ar ? `${r.n} was archived` : `${r.n} was unarchived`, r.n);
    if (r.p > o.p) add('push', `New push to ${r.n}`, r.n); }
  for (const o of old) if (!cm.has(o.id)) add('del', `Repository removed (deleted or made private): ${o.n}`, o.n);
  if (u && ou) { if ((ou.bio || '') !== (u.bio || '')) add('bio', 'Profile bio updated'); if ((ou.name || '') !== (u.name || '')) add('name', 'Profile name updated'); if (u.followers !== ou.followers) add('fol', `Followers ${u.followers > ou.followers ? 'up' : 'down'} to ${u.followers}`); if (u.following !== ou.following) add('fing', `Following ${u.following > ou.following ? 'up' : 'down'} to ${u.following}`); }
  return out;
}
function evText(e) {
  const r = ((e.repo && e.repo.name) || '').split('/').pop(), p = e.payload || {};
  switch (e.type) { case 'PushEvent': { const n = Math.max(1, p.size || 0); return `Pushed ${n} commit${n > 1 ? 's' : ''} to ${r}`; } case 'CreateEvent': return p.ref_type === 'repository' ? `Created repository ${r}` : `Created ${p.ref_type} ${p.ref || ''} in ${r}`; case 'DeleteEvent': return `Deleted ${p.ref_type} ${p.ref || ''} in ${r}`; case 'WatchEvent': return `Starred ${e.repo.name}`; case 'ForkEvent': return `Forked ${e.repo.name}`; case 'PullRequestEvent': return `${p.action} a pull request in ${r}`; case 'IssuesEvent': return `${p.action} an issue in ${r}`; case 'ReleaseEvent': return `Released ${(p.release && p.release.tag_name) || ''} in ${r}`; case 'PublicEvent': return `Made ${r} public`; default: return null; }
}
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; d.onclick = () => d.remove(); $('#toasts').append(d); setTimeout(() => d.remove(), 9000); }
function mergeFeed() {
  const pushed = new Set(S.feed.filter(f => f.k === 'push').map(f => f.r));
  const evs = S.ev.map(e => ({ t: +new Date(e.created_at), k: 'ev', txt: evText(e), r: ((e.repo && e.repo.name) || '').split('/').pop(), e })).filter(x => x.txt && !(x.e.type === 'PushEvent' && pushed.has(x.r) && Date.now() - x.t < 18e5));
  S.items = [...S.feed, ...evs].sort((a, b) => b.t - a.t).slice(0, 30);
  $('#feed').innerHTML = S.items.length ? S.items.map(f => `<li class="${f.k === 'ev' ? '' : 'chg'}"><time>${ago(f.t)}</time> ${E(f.txt)}</li>`).join('') : '<li>No activity yet. Changes on GitHub show up here within a few minutes.</li>';
}
async function sync(first) {
  if (S.busy) return; S.busy = true;
  try {
    S.cached = false; const [u, r, e1, e2] = await Promise.allSettled([gh(`/users/${U}`), repos(), gh(`/users/${U}/events/public?per_page=100&page=1`), gh(`/users/${U}/events/public?per_page=100&page=2`)]);
    if (u.status === 'fulfilled') S.user = u.value; S.ok = r.status === 'fulfilled';
    if (S.ok) {
      S.list = r.value.map(x => ({ id: x.id, n: x.name, d: x.description, l: x.language, st: x.stargazers_count, f: x.forks_count, ar: x.archived, p: +new Date(x.pushed_at || x.created_at), c: +new Date(x.created_at), u: x.html_url, h: x.homepage, tp: x.topics })).sort((a, b) => b.p - a.p);
      const sig = S.list.map(x => x.id + x.n).join(), changed = sig !== S.sig; S.sig = sig;
      if (!S.cached) { // compare with the previous snapshot (also catches changes made while the page was closed)
        let old = null; try { old = JSON.parse(ls.g('dinc-snap')); } catch {} const us = S.user ? { bio: S.user.bio, name: S.user.name, followers: S.user.followers, following: S.user.following } : null;
        if (old && old.repos) { const ch = diff(old.repos, S.list, us, old.user); if (ch.length) { S.feed.unshift(...ch.reverse()); S.feed.length = Math.min(S.feed.length, 40); ch.slice(-4).reverse().forEach(c => toast(c.txt)); if (ch.length > 4) toast(`+${ch.length - 4} more changes`); } }
        ls.s('dinc-snap', JSON.stringify({ repos: S.list.map(slim), user: us }));
      }
      books.forEach(b => { const n = S.list.find(x => x.id === b.userData.r.id); if (n) b.userData.r = n; });
      if (S.sel) { const n = S.list.find(x => x.id === S.sel.id); if (n) { S.sel = n; paintBook(); setOut(); } else { S.dirty = true; eject(); } }
      if (changed && !first) { if (openB) S.dirty = true; else shelf(); }
    }
    S.ev = [...(e1.value || []), ...(e2.value || [])]; S.act = activity(S.ev, S.list); S.t = new Date(); mergeFeed(); items(); paintFile(); paintScr();
    const l = $('#live'); l.textContent = S.ok && !S.cached ? '● Live' : '● Offline'; l.classList.toggle('off', !S.ok || S.cached); l.title = 'Last checked ' + S.t.toLocaleTimeString(); l.classList.add('pulse'); setTimeout(() => l.classList.remove('pulse'), 700);
  } finally { S.busy = false; }
}
function items() {
  $('#items').innerHTML = S.list.slice(0, MAX).map((r, i) => `<li><button data-i="${i}" style="--lc:hsl(${hsh(r.n) % 360} 55% 50%)"><i></i>${E(r.n)}${r.h ? '<small>live</small>' : ''}</button></li>`).join('') || '<li>No public repositories found.</li>';
  $('#sync').textContent = S.ok ? (S.cached ? 'GitHub did not answer; showing the copy saved on your last visit.' : `Live from github.com/${U}, rechecked automatically.${S.list.length > MAX ? ` The desk shows the ${MAX} most recent of ${S.list.length}.` : ''}`) : 'GitHub did not answer. Check your connection and press R.';
}
async function load() { prog(25, `Calling github.com/${U}…`); await sync(true); prog(85, 'Stacking the books…'); S.sel = null; shelf(); items(); prog(100, 'Ready'); setTimeout(() => $('#loader').classList.add('done'), 450); }
async function refresh() { const b = $('#b-refresh'); b.disabled = true; b.textContent = 'Syncing…'; eject(); await load(); b.disabled = false; b.textContent = 'Refresh'; }

/* UI wiring */
$('#b-list').onclick = e => { const l = $('#list'); l.hidden = !l.hidden; e.currentTarget.setAttribute('aria-expanded', !l.hidden); };
$('#items').onclick = e => { const b = e.target.closest('button'); if (b) pick(S.list[+b.dataset.i]); };
$('#b-refresh').onclick = refresh; $('#back').onclick = eject;
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || (e.target.matches('input') && e.key !== 'Escape')) return; const k = e.key.toLowerCase(); if (k === 'escape') eject(); else if (k === 'r') refresh(); });
const fx = pipeline(renderer, scene, cam, mirror); win.material.color.setScalar(1.35); scr.material.color.setScalar(1.15);
let tw = null; const still = matchMedia('(prefers-reduced-motion: reduce)');
function size() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h); fx.size(w, h); cam.aspect = w / h; cam.fov = w / h < 1 ? 62 : 42; cam.updateProjectionMatrix(); }
addEventListener('resize', () => { size(); if (S.view === 'screen') zoomScr(); });

/* loop */
const clock = new THREE.Clock(), prev = new THREE.Vector3(); let lastT = 0, fl = 0;
renderer.setAnimationLoop(() => {
  const t = clock.getElapsedTime(), dt = Math.min(.05, t - lastT); lastT = t;
  if (goal) { if (!tw || tw.g !== goal) tw = { g: goal, p: cam.position.clone(), t: ctl.target.clone(), s: t }; const k = still.matches ? 1 : Math.min(1, (t - tw.s) / 1.1), e = k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; cam.position.lerpVectors(tw.p, goal.p, e); ctl.target.lerpVectors(tw.t, goal.t, e); if (k === 1) goal = tw = null; }
  ctl.update(); cam.position.set(Math.max(-6.4, Math.min(6.4, cam.position.x)), Math.max(.4, Math.min(5, cam.position.y)), Math.max(-1, Math.min(9, cam.position.z)));
  /* lid opened by the two hands */
  if (lidWant && !S.lid) { if (!lidGo && hands[0].position.distanceTo(handGoal(0)) < .25) lidGo = true; if (lidGo) { S.la += (-1.85 - S.la) * (1 - Math.pow(.96, Math.max(1, dt * 60))); if (S.la < -1.84) { S.la = -1.85; S.lid = true; lidWant = lidGo = false; if (S.pend) startType(); else if (S.wantOS) openOS(); else hMode = 'rest'; } } }
  const over = S.view === 'home' && hov?.userData.kind === 'laptop';
  if (!S.lid && !lidWant) S.la += ((over ? -.24 : 0) - S.la) * Math.min(1, dt * 8);
  if (S.view === 'home' && !lidWant && S.lid && over) { hMode = 'type'; typing = true; } else if (typing) { if (S.view === 'home') hMode = 'rest'; typing = false; }
  if (['mouse', 'car'].includes(hov?.userData.kind)) popped.add(hov);
  popped.forEach(o => { const s0 = o.userData.s0 ??= o.scale.x; o.scale.setScalar(o.scale.x + (s0 * (o === hov ? 1.12 : 1) - o.scale.x) * .2); });
  books.forEach(b => { if (b === openB) return; const on = b === hov; b.userData.sp.material.map = b.userData.tex[+on]; const m = b.userData.cm.material; m.map = m.emissiveMap = b.userData.tex2[+on]; m.emissiveIntensity = on ? .85 : .3; b.userData.spark.visible = on; b.userData.spark.position.y = .1 + (t * .2) % .3; b.userData.spark.rotation.y = t * .3; b.userData.rib.rotation.y = on ? Math.sin(t * 9) * .3 : 0; if (on) b.position.z += (b.userData.home.z + .25 - b.position.z) * .2; });
  lidP.rotation.x = S.la; glow.intensity = S.lid ? 2.5 + Math.sin(t * 3) * .2 : 0;
  hands.forEach((h, i) => { h.position.lerp(handGoal(i), .12); h.visible = hMode !== 'rest' || h.position.y > -.3; h.userData.fs.forEach((f, j) => f.rotation.x = hMode === 'type' ? -.2 - Math.abs(Math.sin(t * 13 + j * 1.9 + i * 2.3)) * .4 : -.15); });
  slash.forEach(([m, h], i) => { const k = matchMedia('(prefers-reduced-motion: reduce)').matches ? .7 : .45 + .55 * Math.pow(.5 + .5 * Math.sin(t * 2.2 - i * .7), 3); m.material.color.setRGB(2.2 * k, 2.7 * k, 3 * k); h.material.opacity = .4 * k; });
  /* RGB mouse, big button, books, toy car */
  rgbM.color.setHSL((t * .25) % 1, 1, .5); mLight.color.copy(rgbM.color); rgbM.color.multiplyScalar(1.15); shaft.material.uniforms.t.value = t;
  if (Math.random() < .08) { const i = (Math.random() * wi) | 0; wOn[i] ^= 1; win.setColorAt(i, col.set(wOn[i] ? WP[i % 5] : 0x050608)); win.instanceColor.needsUpdate = true; } blink.forEach((b, i) => b.visible = Math.sin(t * 1.4 + i * 2) > .5);
  carGlow.position.set(car.position.x, .1, car.position.z); carShade.position.set(car.position.x, .0035, car.position.z); shaft.visible = lampHalo.visible = lv < 2; shaft.material.color.copy(lampSpot.color); if (S.fileOpen && ((t * 2) | 0) !== fl) { fl = (t * 2) | 0; paintFile(); }
  cap.position.y += ((performance.now() < capT ? .12 : .18) - cap.position.y) * .3;
  books.forEach(b => { const op = b === openB, u = b.userData; b.position.lerp(op ? OPEN : u.home, .12); b.rotation.y += ((op ? 0 : u.hr) - b.rotation.y) * .12; u.cp.rotation.z += ((op ? -3.1 : 0) - u.cp.rotation.z) * .12; u.lb.visible = u.cp.rotation.z < -.4; if (op) inside.visible = u.cp.rotation.z < -2.6; });
  if (!openB) inside.visible = false;
  prev.copy(car.position); car.position.lerp(carT, .3); avoid(car.position); const dx = car.position.x - prev.x, dz = car.position.z - prev.z, mv = Math.hypot(dx, dz);
  if (mv > .004) { let da = Math.atan2(-dz, dx) - car.rotation.y; da = ((da + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; car.rotation.y += da * .25; wheels.forEach(w => w.rotation.z -= mv / .045); }
  if (S.view === 'screen' && !site.hidden) place();
  if (os.on) os.place(...scrRect());
  if (S.view === 'home' && !still.matches) par.lerp(aim, .04); else par.multiplyScalar(.85); cam.setViewOffset(innerWidth, innerHeight, par.x * 22, par.y * 14, innerWidth, innerHeight); fx.render();
});
size(); tint(); paintScr();
if (!still.matches) { cam.position.set(0, 3.8, 8.4); go(HOME); }
(document.fonts ? Promise.all([document.fonts.load('700 16px "Pixelify Sans"'), document.fonts.load('15px "Space Mono"')]).catch(() => 0) : Promise.resolve()).then(() => { paintScr(); paintBook(); paintFile(); load(); const tick = () => { if (!document.hidden && Date.now() - S.t > (S.noProxy ? 3e5 : 6e4)) sync(false); }; setInterval(tick, 15000); document.addEventListener('visibilitychange', tick); });
