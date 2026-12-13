/**
 * 🧊 3D 계절 나무 (three.js 0.160, CDN + importmap) — 학생 화면과 교실 TV가 함께 쓴다
 *
 *  T = createTree3D(div, { season, auto, onPick(id), maxDpr, names })
 *    T.setSeason(s)                 계절 장면 다시 만들기(나무·땅·하늘·날리는 것)
 *    T.setItems(items, {animate})   items = { id: {th, no, n, …} } → 오너먼트(Sprite) 걸기. 새로 온 것은 떨어지며 걸림
 *    T.focus(id)                    그 오너먼트 쪽으로 카메라를 천천히 돌림
 *    T.setAuto(b) · T.count() · T.dispose()
 *    🏠 T.setVillage(roster, home, {me, mask})  집(고정, 계절과 무관) + 🖼️ 광장 이젤(home 중 plaza:true)
 *    T.enterHouse(no) · T.exitHouse() · T.inHouse()   집 안 미술관(벽에 액자) ↔ 바깥
 *    T.focusArt(no, id) · T.lookHouse(no)   광장 이젤·그 집 쪽으로 카메라
 *    opt.onHouse(no) · opt.onArt(no, id) · opt.getBig(no, id) → Promise<dataURL>
 *
 *  · 오너먼트 그림 = common.js ornCanvas(계절 모양으로 오린 썸네일 + 테두리) → Sprite(늘 카메라를 봄 → 사진이 잘 보임)
 *  · 자리 = 수관 겉면 후보점 중 '이미 걸린 것과 가장 먼 점'(farthestOrder, 올린 순서대로) → 새 작품이 와도 앞사람 자리는 그대로
 *  · 끌어서 돌려 보기·두 손가락 확대(OrbitControls). auto 면 천천히 저절로 돈다(TV)
 *  · 오너먼트를 누르면(끌지 않고 톡) opt.onPick(id) → 화면 쪽에서 갤러리 액자로 크게
 *  🚶 둘러보기(1인칭, 2026-12-13 — xmas-tree 와 같은 조작): T.setMode('walk'|'orbit') · T.getMode()
 *    조이스틱/WASD 이동 · 끌어서 둘러보기 · [▲][▼]/Space·Shift 위아래 날기 · Ctrl 빠르게 · 휠·두 손가락 = 망원
 *    나무·집·이젤에 부딪히고, 집 문 앞(땅 가까이)에서 [들어가기] → opt.onHouse(no)(화면 쪽 '🚪 밖으로' 띠와 같은 길).
 *    집 안 미술관에서도 걸어 다니고, 밖으로 나오면 그 집 문 앞에서 나무 쪽을 보며 선다.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeHouse, makeEasel, buildRoom, loadTex, VILLAGE_R, EASEL_R, ROOF } from './village3d.js?v=20261213e';

/* 계절 장면 값 (색은 design3d.html 과 같음) */
const SCENE = {
  spring: { sky: ['#BFE6FF', '#FDEFF5'], fog: 0xf6e9f0, ground: 0xa8dc8f, canopy: [0xf8bbd0, 0xf48fb1, 0xfce4ec], fall: { c: 0xffc1d9, n: 260, size: .32, speed: .012, sway: .9 }, bloom: .18, light: 1.1 },
  summer: { sky: ['#6EC6FF', '#DDF4FF'], fog: 0xd7efff, ground: 0x4caf50, canopy: [0x2e7d32, 0x43a047, 0x66bb6a], fall: { c: 0xfff59d, n: 120, size: .22, speed: -.002, sway: 1.4 }, bloom: .22, light: 1.35 },
  autumn: { sky: ['#FFB877', '#FFF1DE'], fog: 0xffe2c2, ground: 0xa1887f, canopy: [0xe65100, 0xf57c00, 0xd84315, 0xffb300], fall: { c: 0xff8f3a, n: 220, size: .42, speed: .02, sway: 1.2 }, bloom: .2, light: 1.15 },
  winter: { sky: ['#0D1B3E', '#2A3D6E'], fog: 0x1a2647, ground: 0xeef3fa, canopy: [0x1b5e20, 0x2e7d32], fall: { c: 0xffffff, n: 500, size: .35, speed: .035, sway: .6 }, bloom: .65, light: .75 }
};
const flat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: .85, ...o });
let _soft = null;
function softTex() {
  if (_soft) return _soft;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (_soft = new THREE.CanvasTexture(c));
}
function skyTex(a, b) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* 계절 나무 + 오너먼트 후보점(spots) */
function buildTree(s) {
  const g = new THREE.Group(), S = SCENE[s], spots = [];
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.55, .9, s === 'winter' ? 2.2 : 5.2, 9), flat(0x6d4c41));
  trunk.position.y = s === 'winter' ? 1.1 : 2.6; trunk.castShadow = true; g.add(trunk);
  if (s === 'winter') {
    const cones = [[2.2, 5.2, 5.4], [5.3, 4.2, 4.6], [8.0, 3.0, 3.8]];
    cones.forEach(([y, r, h], i) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), flat(S.canopy[i % 2])); m.position.y = y + h / 2; m.castShadow = true; g.add(m);
    });
    g.userData.col = { cones, spheres: [], trunkH: 2.2 };   // 🚶 둘러보기 부딪힘
    const sh = new THREE.Shape();
    for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? .38 : .9; k ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .25, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xffb000, emissiveIntensity: 1.8 }));
    star.geometry.center(); star.position.y = 12.3; g.add(star); g.userData.star = star;
    for (let h = 2.8; h < 11.2; h += .95) {
      const r = Math.max(.6, 5.2 * (1 - (h - 2.2) / 9.6)) + .45, n = Math.max(4, Math.round(r * 2.6));
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + h; spots.push(new THREE.Vector3(Math.sin(a) * r, h, Math.cos(a) * r)); }
    }
    const cols = [0xff4d5e, 0xffd34d, 0x6fd3ff, 0x8dff8a];
    for (let i = 0; i < 90; i++) {
      const t = i / 90, h = 2.4 + t * 9.2, r = 5.2 * (1 - (h - 2.2) / 9.6) + .05, a = t * Math.PI * 2 * 5;
      const b = new THREE.Mesh(new THREE.SphereGeometry(.09, 6, 4), new THREE.MeshStandardMaterial({ color: cols[i % 4], emissive: cols[i % 4], emissiveIntensity: 2.4 }));
      b.position.set(Math.sin(a) * r, h, Math.cos(a) * r); g.add(b);
    }
  } else {
    const blobs = [[0, 8.2, 0, 4.4], [-3.2, 6.6, .6, 3], [3.2, 6.6, -.4, 3], [-1.4, 9.8, -1.2, 2.8], [1.6, 9.6, 1.2, 2.8], [0, 6.2, 2.6, 2.8], [0, 6.4, -2.8, 2.8]];
    blobs.forEach(([x, y, z, r], i) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), flat(S.canopy[i % S.canopy.length])); m.position.set(x, y, z); m.castShadow = true; g.add(m); });
    g.userData.col = { cones: [], spheres: blobs, trunkH: 5.2 };   // 🚶 둘러보기 부딪힘(수관 덩어리 = 공)
    [[-1, 4.8, 0, .9], [1, 4.8, 0, -.9]].forEach(([x, y, z, rz]) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(.18, .32, 2.6, 6), flat(0x6d4c41)); b.position.set(x, y, z); b.rotation.z = rz; g.add(b); });
    // 피보나치 구 방향으로 가장 바깥 덩어리 겉면을 찾아 조금 앞에 후보점
    const N = 160, gold = Math.PI * (3 - Math.sqrt(5)), O = new THREE.Vector3(0, 8, 0);
    for (let i = 0; i < N; i++) {
      const yv = 1 - (i / (N - 1)) * 1.6, rr = Math.sqrt(Math.max(0, 1 - yv * yv)), th = gold * i, dir = new THREE.Vector3(Math.cos(th) * rr, yv, Math.sin(th) * rr);
      let best = null;
      blobs.forEach(([x, y, z, r]) => { const oc = O.clone().sub(new THREE.Vector3(x, y, z)), b = oc.dot(dir), d = b * b - (oc.lengthSq() - r * r); if (d < 0) return; const t = -b + Math.sqrt(d); if (best == null || t > best) best = t; });
      if (best != null && 8 + dir.y * best > 5.3) spots.push(O.clone().addScaledVector(dir, best + .75));
    }
    if (s === 'summer') for (let i = 0; i < 14; i++) { const p = spots[(i * 37) % spots.length]; const a = new THREE.Mesh(new THREE.SphereGeometry(.28, 8, 6), flat(0xe53935)); a.position.copy(p).multiplyScalar(.95); g.add(a); }
  }
  g.userData.spots = spots; return g;
}
function buildGround(s) {
  const g = new THREE.Group(), S = SCENE[s];
  const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 56), flat(S.ground, { roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
  const rnd = (k) => { const v = Math.sin(k * 99.13) * 43758.5; return v - Math.floor(v); };
  for (let i = 0; i < 90; i++) {
    const a = rnd(i) * Math.PI * 2, r0 = 7 + rnd(i + 7) * 34, r = r0 > 18 && r0 < 26 ? r0 + 9 : r0, x = Math.cos(a) * r, z = Math.sin(a) * r; let m;
    if (s === 'spring') { m = new THREE.Mesh(new THREE.SphereGeometry(.22, 6, 4), flat([0xffffff, 0xff8fb3, 0xfff176][i % 3])); m.position.set(x, .2, z); }
    else if (s === 'summer') { m = new THREE.Mesh(new THREE.ConeGeometry(.35, 1.1, 5), flat(0x2e7d32)); m.position.set(x, .5, z); }
    else if (s === 'autumn') { m = new THREE.Mesh(new THREE.SphereGeometry(.6, 5, 3), flat([0xd84315, 0xffb300, 0x8d6e63][i % 3])); m.scale.y = .35; m.position.set(x, .1, z); }
    else { m = new THREE.Mesh(new THREE.SphereGeometry(.9, 6, 4), flat(0xffffff)); m.scale.y = .4; m.position.set(x, 0, z); }
    m.receiveShadow = true; g.add(m);
  }
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + .3, r = 48, t = new THREE.Group();
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(.25, .4, 2.4, 6), flat(0x6d4c41)); tr.position.y = 1.2; t.add(tr);
    const top = s === 'winter' ? new THREE.Mesh(new THREE.ConeGeometry(1.8, 4, 7), flat(0x1b5e20)) : new THREE.Mesh(new THREE.IcosahedronGeometry(2, 0), flat(S.canopy[i % S.canopy.length]));
    top.position.y = s === 'winter' ? 4 : 3.6; t.add(top); t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.add(t);
  }
  return g;
}
/* 날리는 것: 봄 꽃잎 · 여름 반딧불(위로 둥실) · 가을 낙엽 · 겨울 눈 */
function buildFall(s) {
  const f = SCENE[s].fall, n = f.n, pos = new Float32Array(n * 3), v = new Float32Array(n), TOP = 20, SP = 46;
  for (let i = 0; i < n; i++) { pos.set([(Math.random() - .5) * SP, Math.random() * TOP, (Math.random() - .5) * SP], i * 3); v[i] = f.speed * (.6 + Math.random() * .8); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: f.size, color: f.c, map: softTex(), transparent: true, depthWrite: false, blending: s === 'summer' ? THREE.AdditiveBlending : THREE.NormalBlending }));
  return {
    obj: pts,
    tick(now, dt) {
      const P = geo.attributes.position.array;
      for (let i = 0; i < n; i++) { P[i * 3 + 1] -= v[i] * 60 * dt; P[i * 3] += Math.sin(now / 1400 + i) * .006 * f.sway; if (P[i * 3 + 1] < 0) P[i * 3 + 1] = TOP; if (P[i * 3 + 1] > TOP) P[i * 3 + 1] = 1; }
      geo.attributes.position.needsUpdate = true;
    }
  };
}

export function createTree3D(host, opt = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!opt.snapshot });
  renderer.setPixelRatio(Math.min(opt.maxDpr || 2, window.devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'tree3d';
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 300);
  camera.position.set(0, 8.5, 28);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 6.8, 0); controls.enableDamping = true; controls.minDistance = 8; controls.maxDistance = 62;
  controls.maxPolarAngle = Math.PI * .49; controls.enablePan = false; controls.autoRotate = !!opt.auto; controls.autoRotateSpeed = .5;
  const composer = new EffectComposer(renderer);
  const rpass = new RenderPass(scene, camera); composer.addPass(rpass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(800, 450), .3, .5, .9); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const W = () => host.clientWidth || 800, H = () => host.clientHeight || 450;
  function resize() {
    renderer.setSize(W(), H()); composer.setSize(W(), H()); camera.aspect = W() / H();
    camera.fov = camera.aspect < 1 ? 62 : camera.aspect < 1.4 ? 50 : 42;   // 세로 화면(아이패드 세워 들기)도 나무가 안 잘리게
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(host); resize();

  const hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(12, 20, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20 }); scene.add(sun);

  let season = null, world = null, falling = null;
  const orns = new Map();          // id → { sp, home, t0, sig }
  let items = {};

  function disposeObj(o) { o.traverse((m) => { m.geometry && m.geometry.dispose(); if (m.material) { if (m.material.map && m.material.map !== _soft) m.material.map.dispose(); m.material.dispose(); } }); }
  function setSeason(s) {
    if (s === season) return;
    season = s; const S = SCENE[s];
    if (world) { scene.remove(world.root); disposeObj(world.root); }
    orns.clear();
    const root = new THREE.Group(); scene.add(root);
    const tree = buildTree(s); root.add(tree); root.add(buildGround(s));
    falling = buildFall(s); root.add(falling.obj);
    world = { root, tree };
    scene.background = skyTex(S.sky[0], S.sky[1]); scene.fog = new THREE.Fog(S.fog, 42, 115);
    hemi.intensity = S.light; sun.intensity = s === 'winter' ? .35 : 1.3; sun.color.set(s === 'autumn' ? 0xffd2a0 : 0xffffff);
    bloom.strength = S.bloom;
    layout(false);
  }

  /* 오너먼트 그림: 먼저 빈 모양(계절 색)으로 걸고, 썸네일이 읽히면 사진으로 바꾼다 */
  function texFor(s, th, sp) {
    const t = new THREE.CanvasTexture(window.ornCanvas(s, null)); t.colorSpace = THREE.SRGBColorSpace;
    window.loadImage(th).then((im) => {
      if (season !== s || !sp.parent) return;
      const t2 = new THREE.CanvasTexture(window.ornCanvas(s, im)); t2.colorSpace = THREE.SRGBColorSpace; t2.anisotropy = 4;
      const old = sp.material.map; sp.material.map = t2; sp.material.needsUpdate = true; old && old.dispose();
    }).catch(() => {});
    return t;
  }
  /** items 가 바뀔 때마다: 순서대로 자리를 다시 매기고, 없어진 것은 빼고, 새것은(animate면) 떨어뜨린다 */
  function layout(animate) {
    if (!world) return;
    const ids = window.itemOrder(items), spots = world.tree.userData.spots;
    const order = window.farthestOrder(ids.length, spots, (a, b) => a.distanceToSquared(b), new THREE.Vector3(0, 7.5, 9));
    const keep = new Set(ids);
    for (const [id, o] of orns) if (!keep.has(id)) { world.root.remove(o.sp); o.sp.material.map && o.sp.material.map.dispose(); o.sp.material.dispose(); orns.delete(id); }
    const size = Math.max(1.15, 2.1 - ids.length * .009);
    ids.forEach((id, k) => {
      const it = items[id], home = spots[order[k]].clone();
      if (k >= spots.length) home.add(new THREE.Vector3(.35, -.35, .35));   // 자리가 모자라면 조금 비켜서
      let o = orns.get(id);
      if (!o || o.sig !== it.th.length + '|' + it.th.slice(-24)) {
        if (o) { world.root.remove(o.sp); o.sp.material.dispose(); }
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, alphaTest: .05, toneMapped: false }));
        sp.material.map = texFor(season, it.th, sp); sp.userData.id = id;
        const isNew = !o && animate;
        o = { sp, home, t0: isNew ? performance.now() : 0, sig: it.th.length + '|' + it.th.slice(-24) };
        sp.position.copy(isNew ? home.clone().add(new THREE.Vector3(0, 9, 0)) : home);
        world.root.add(sp); orns.set(id, o);
      }
      o.home = home; o.sp.scale.set(size, size, 1);
    });
  }


  /* ───────── 🚶 둘러보기(1인칭) ───────── */
  const EYE = 1.6, SPEED = 7, FLY = 6, LIMIT = 44, TOP = 30;
  let mode = 'orbit', fovK = 1, vert = 0, prompt = null, orbitSave = null;
  const wp = new THREE.Vector3(0, EYE, 17), keys = {}, joy = { x: 0, y: 0, id: null };
  let wyaw = 0, wpitch = 0;
  const wpts = new Map(); let wdrag = null, wpinch = null;
  function zoomBy(f) { fovK = Math.max(1, Math.min(3, fovK * f)); }
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (mode !== 'walk') return;
    wpts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (wpts.size === 2) { const [a, b] = [...wpts.values()]; wpinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; wdrag = null; return; }
    wdrag = { x: e.clientX, y: e.clientY, yaw: wyaw, pitch: wpitch, id: e.pointerId };
    try { renderer.domElement.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ }
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (mode !== 'walk' || !wpts.has(e.pointerId)) return;
    wpts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (wpinch && wpts.size >= 2) { const [a, b] = [...wpts.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1; zoomBy(d / wpinch.d); wpinch.d = d; return; }
    if (!wdrag || wdrag.id !== e.pointerId) return;
    const k = .005 / fovK;   // 망원일수록 천천히 돌아야 덜 어지럽다
    wyaw = wdrag.yaw - (e.clientX - wdrag.x) * k;
    wpitch = Math.max(-1.35, Math.min(1.2, wdrag.pitch - (e.clientY - wdrag.y) * k * .85));
  });
  const wup = (e) => { wpts.delete(e.pointerId); if (wpts.size < 2) wpinch = null; if (wdrag && wdrag.id === e.pointerId) wdrag = null; };
  renderer.domElement.addEventListener('pointerup', wup); renderer.domElement.addEventListener('pointercancel', wup);
  renderer.domElement.addEventListener('wheel', (e) => { if (mode !== 'walk') return; e.preventDefault(); zoomBy(Math.exp(-e.deltaY * .0015)); }, { passive: false });
  // ⌨️ 키보드: e.code 로 읽음(한글 입력 상태여도 됨). 글 쓰는 칸에서는 무시
  const KEYMAP = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', KeyQ: 'tl', ArrowRight: 'tr', KeyE: 'tr',
    Space: 'up', ShiftLeft: 'down', ShiftRight: 'down', ControlLeft: 'run', ControlRight: 'run', KeyR: 'run' };
  const typing = (e) => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
  const kd = (e) => { if (mode !== 'walk' || typing(e) || !KEYMAP[e.code] || document.querySelector('.modal-bg')) return; keys[KEYMAP[e.code]] = true; e.preventDefault(); };
  const ku = (e) => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; };
  const kclear = () => { Object.keys(keys).forEach((k) => { keys[k] = false; }); };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', kclear);
  // 화면 위 단추(HUD): 조이스틱 · ▲▼ 날기 · 들어가기 · 안내
  const hud = document.createElement('div'); hud.className = 'w3hud hidden';
  hud.innerHTML = '<div class="w3joy"><div class="w3knob"></div></div><div class="w3fly"><button data-v="1" aria-label="위로 날기">▲</button><button data-v="-1" aria-label="아래로">▼</button></div>' +
    '<div class="w3zoom"><button data-z="in" aria-label="확대">＋</button><button data-z="out" aria-label="축소">－</button></div>' +
    '<button class="w3prompt hidden"></button><p class="w3hint"></p>';
  host.appendChild(hud);
  const hq = (q) => hud.querySelector(q);
  hud.querySelectorAll('[data-v]').forEach((b) => {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); vert = Number(b.dataset.v); try { b.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ } });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => b.addEventListener(ev, () => { vert = 0; }));
  });
  hud.querySelectorAll('[data-z]').forEach((b) => {
    let t = 0; const go = () => { zoomBy(b.dataset.z === 'in' ? 1.06 : 1 / 1.06); t = setTimeout(go, 50); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); zoomBy(b.dataset.z === 'in' ? 1.12 : 1 / 1.12); t = setTimeout(go, 350); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => clearTimeout(t)));
  });
  {
    const jEl = hq('.w3joy'), knob = hq('.w3knob');
    const mv = (e) => {
      const r = jEl.getBoundingClientRect(), R0 = r.width / 2; let x = (e.clientX - r.left - R0) / R0, y = (e.clientY - r.top - R0) / R0;
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      joy.x = x; joy.y = y; knob.style.transform = 'translate(' + (x * R0 * .55) + 'px,' + (y * R0 * .55) + 'px)';
    };
    jEl.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); joy.id = e.pointerId; try { jEl.setPointerCapture(e.pointerId); } catch (er) { /* 무시 */ } mv(e); });
    jEl.addEventListener('pointermove', (e) => { if (joy.id === e.pointerId) mv(e); });
    const end = () => { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; };
    jEl.addEventListener('pointerup', end); jEl.addEventListener('pointercancel', end);
  }
  hq('.w3prompt').addEventListener('click', (e) => { e.stopPropagation(); if (prompt && prompt.act) prompt.act(); });
  let hintT = 0;
  function hint(t) { const h = hq('.w3hint'); h.textContent = t; h.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('show'), 7000); }
  function setPrompt(p) { prompt = p; const b = hq('.w3prompt'); if (!p) { b.classList.add('hidden'); return; } b.textContent = p.text; b.classList.remove('hidden'); }
  const houseName = (no) => (village.mask ? Number(no) + '번' : (village.roster[no] || {}).n || '');
  /** 집 문 앞(나무 쪽으로 d 만큼 나온 곳) — 문은 나무를 보고 있다 */
  function doorAt(no, d) { const h = houses.get(no); if (!h) return null; const p = h.g.position, L = Math.hypot(p.x, p.z) || 1; return new THREE.Vector3(p.x - p.x / L * d, EYE, p.z - p.z / L * d); }

  /** 걷기·날기 + 부딪힘 (나무·집·이젤). 집 안은 벽 안쪽만 */
  function move(dt) {
    let f = -joy.y, sd = joy.x, v = vert;
    if (keys.f) f += 1; if (keys.b) f -= 1; if (keys.l) sd -= 1; if (keys.r) sd += 1;
    if (keys.up) v += 1; if (keys.down) v -= 1;
    if (keys.tl) wyaw += dt * 1.9; if (keys.tr) wyaw -= dt * 1.9;
    const l = Math.hypot(f, sd); if (l > 1) { f /= l; sd /= l; }
    const fx = -Math.sin(wyaw), fz = -Math.cos(wyaw), sp = (room ? 3.2 : SPEED) * (keys.run ? 1.8 : 1);
    let nx = wp.x + (fx * f - fz * sd) * sp * dt, nz = wp.z + (fz * f + fx * sd) * sp * dt;
    if (room) { wp.set(Math.max(-7.3, Math.min(7.3, nx)), EYE, Math.max(-5.3, Math.min(5.3, nz))); return; }
    const ny = Math.max(EYE, Math.min(TOP, wp.y + Math.max(-1, Math.min(1, v)) * FLY * dt));
    const p = new THREE.Vector3(nx, ny, nz), col = world && world.tree.userData.col;
    const pushH = (cx, cz, rr) => { const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d < rr) { const k = d < .01 ? 1 : rr / d; p.x = cx + (d < .01 ? rr : dx * k); p.z = cz + (d < .01 ? 0 : dz * k); } };
    if (col) {
      if (p.y < col.trunkH + .3) pushH(0, 0, 1.3);   // 줄기
      // 겨울 트리 원뿔: 맨 아래 원뿔은 땅까지 막는다(가지 밑으로 기어 들어가지 않게)
      col.cones.forEach(([y0, r, h], i) => { if (p.y < y0 + h && (i === 0 || p.y > y0 - .3)) pushH(0, 0, Math.max(.4, r * (1 - Math.max(0, p.y - y0) / h)) + .6); });
      col.spheres.forEach(([x, y, z, r]) => {   // 수관 덩어리(공): 옆으로 밀어낸다 → 날아오를 때 수관을 따라 미끄러져 위로 넘어갈 수 있음
        const rr = r + .6, dy = p.y - y;
        if (Math.abs(dy) < rr) pushH(x, z, Math.sqrt(rr * rr - dy * dy));
      });
    }
    if (p.y < 4.6) for (const h of houses.values()) pushH(h.g.position.x, h.g.position.z, 2.9);
    if (p.y < 3.8) for (const e of easels.values()) pushH(e.g.position.x, e.g.position.z, .9);
    const L = Math.hypot(p.x, p.z); if (L > LIMIT) { p.x *= LIMIT / L; p.z *= LIMIT / L; }
    wp.copy(p);
  }
  /** 집 문 앞 가까이(땅 위)면 [들어가기] */
  function nearby() {
    if (room || wp.y > 3.5) { if (prompt) setPrompt(null); return; }
    let best = null, bd = 3.4;
    for (const no of houses.keys()) { const d0 = doorAt(no, 1.9), d = Math.hypot(wp.x - d0.x, wp.z - d0.z); if (d < bd) { bd = d; best = no; } }
    if (best) { if (!prompt || prompt.key !== best) setPrompt({ key: best, text: '🏠 ' + houseName(best) + '의 미술관 들어가기', act: () => { setPrompt(null); if (opt.onHouse) opt.onHouse(best); else enterHouse(best); } }); }
    else if (prompt) setPrompt(null);
  }
  /** 'walk' ↔ 'orbit'. 걷기를 끄면 시작 전에 보던 자리로 돌아간다(집 안이면 집 안 보기로) */
  function setMode(m) {
    if (m === mode) return;
    if (m === 'walk') {
      orbitSave = { pos: camera.position.clone(), tgt: controls.target.clone(), auto: controls.autoRotate };
      controls.enabled = false; turn = null;
      if (room) { wp.set(0, EYE, 4.6); wyaw = 0; wpitch = -.02; }
      else { const a = Math.atan2(camera.position.x, camera.position.z); wp.set(Math.sin(a) * 17, EYE, Math.cos(a) * 17); wyaw = a; wpitch = .3; }   // 지금 보던 쪽 땅 위에서 나무를 올려다보며
      fovK = 1; mode = 'walk'; hud.classList.remove('hidden'); host.classList.add('walking');
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();   // Space 가 단추를 다시 누르지 않게
      hint(matchMedia('(pointer:coarse)').matches
        ? '왼쪽 아래 동그라미로 걷고, 화면을 끌어 둘러봐요. ▲▼로 하늘을 날아요! 집 문 앞에 가면 들어갈 수 있어요.'
        : 'W·A·S·D 걷기 · 끌어서 둘러보기 · Space 위로 / Shift 아래로 날기 · Ctrl 빠르게 · 휠 확대. 집 문 앞에 가면 들어갈 수 있어요.');
    } else {
      mode = 'orbit'; kclear(); vert = 0; setPrompt(null); hud.classList.add('hidden'); host.classList.remove('walking');
      controls.enabled = true;
      if (room) { controls.target.set(0, 2.3, -1); camera.position.set(0, 2.5, 5.2); }
      else if (orbitSave) { camera.position.copy(orbitSave.pos); controls.target.copy(orbitSave.tgt); controls.autoRotate = orbitSave.auto; }
      resize();
    }
  }
  function fitWalkFov() {
    const a = camera.aspect || 16 / 9, base = 62 / fovK;
    const goal = a < .75 ? Math.min(95, 2 * Math.atan(Math.tan(base * Math.PI / 360) * .75 / a) * 180 / Math.PI) : base;
    const f = camera.fov + (goal - camera.fov) * .15;
    if (Math.abs(f - camera.fov) > .01) { camera.fov = f; camera.updateProjectionMatrix(); }
  }

  /* 누르면(끌지 않고 톡) 그 오너먼트 */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let downAt = null;
  const el = renderer.domElement;
  el.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  el.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) return;
    const r = el.getBoundingClientRect();
    ptr.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, camera);
    if (room) {
      const h2 = ray.intersectObjects(room.frames, true).find((h) => h.object.userData.pick), pk = h2 && h2.object.userData.pick;
      if (pk && opt.onArt) opt.onArt(pk.no, pk.id);
      return;
    }
    // 간판·굴뚝처럼 누를 수 없는 것에 먼저 맞아도, 그 뒤의 집·이젤·오너먼트를 고른다
    const hit = ray.intersectObjects([...orns.values()].map((o) => o.sp).concat(vroot.children), true).find((h) => h.object.userData.id || h.object.userData.pick);
    if (!hit) return;
    if (hit.object.userData.id && opt.onPick) return opt.onPick(hit.object.userData.id);
    const pk = hit.object.userData.pick;
    if (pk && pk.kind === 'house' && opt.onHouse) opt.onHouse(pk.no);
    if (pk && pk.kind === 'art' && opt.onArt) opt.onArt(pk.no, pk.id);
  });

  /* ───────── 🏠 마을(고정) · 🖼️ 광장 이젤 ─────────
   *  vroot 는 계절을 바꿔도 지우지 않는다(집은 그대로). roster·home 이 바뀌면 다시 짓는다(간판 글·이젤 수가 달라지므로) */
  const vroot = new THREE.Group(); scene.add(vroot);
  let village = { roster: {}, home: {}, me: '', mask: false }, vsig = '', easels = new Map(), houses = new Map();
  function homeList(no) { const h = (village.home || {})[no] || {}; return window.itemOrder(h).map((id) => Object.assign({ no, id }, h[id])); }
  function plazaList() {
    const out = []; Object.keys(village.home || {}).forEach((no) => homeList(no).forEach((w) => { if (w.plaza === true) out.push(w); }));
    return out.sort((a, b) => (a.at || 0) - (b.at || 0));
  }
  function setVillage(roster, home, o = {}) {
    village = { roster: roster || {}, home: home || {}, me: o.me || '', mask: !!o.mask };
    const nos = Object.keys(village.roster).sort(), pl = plazaList();
    const sig = JSON.stringify([nos.map((n) => n + ':' + village.roster[n].n + ':' + homeList(n).map((w) => w.id).join(',')), pl.map((w) => w.id), village.me, village.mask]);
    if (sig === vsig) return; vsig = sig;
    disposeObj(vroot); vroot.clear(); houses.clear(); easels.clear();
    // 집: 고리에 고르게. 카메라 기본 자리(앞, +z)는 비워 두면 나무가 가려지지 않는다 → 앞쪽 ±25°는 빈 길
    const gap = .44, span = Math.PI * 2 - gap * 2;
    nos.forEach((no, i) => {
      const a = gap + (nos.length === 1 ? span / 2 : span * i / Math.max(1, nos.length - 1)), n = homeList(no).length;
      const name = village.mask ? Number(no) + '번' : Number(no) + '. ' + village.roster[no].n;
      const h = makeHouse(no, name, ROOF[Number(no) % ROOF.length], n ? '🖼️ ' + n : '', no === village.me);
      h.position.set(Math.sin(a) * VILLAGE_R, 0, Math.cos(a) * VILLAGE_R); h.rotation.y = a + Math.PI;
      vroot.add(h); houses.set(no, { g: h, a });
      const last = homeList(no).slice(-1)[0];
      if (last) loadTex(last.th).then((tx) => { if (tx && h.parent) { h.userData.pic.material.map = tx; h.userData.pic.material.needsUpdate = true; } });
    });
    // 광장 이젤: 한 고리에 18개까지, 넘치면 바깥 고리
    pl.forEach((w, i) => {
      const ring = Math.floor(i / 18), k = i % 18, cnt = Math.min(18, pl.length - ring * 18), a = (k + .5) / cnt * Math.PI * 2 + ring * .17;
      const who = w.no === '00' ? '🎓 선생님' : village.mask ? Number(w.no) + '번' : village.roster[w.no] ? village.roster[w.no].n : '';
      const e = makeEasel(w.no, w.id, who), r = EASEL_R + ring * 2.6;
      e.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); e.rotation.y = a;
      vroot.add(e); easels.set(w.id, { g: e, a });
      loadTex(w.th).then((tx) => { if (tx && e.parent) { e.userData.pic.material.map = tx; e.userData.pic.material.needsUpdate = true; } });
    });
    if (room && room.no && village.roster[room.no]) enterHouse(room.no, true);   // 집 안에 있는 동안 작품이 바뀌면 다시 건다
  }

  /* ───────── 🎨 집 안 미술관 ───────── */
  let room = null;
  function enterHouse(no, keepCam) {
    if (!village.roster[no] && no !== '00') return;
    const was = room; if (was) was.r.dispose();
    const title = (village.mask ? Number(no) + '번' : village.roster[no].n) + '의 미술관';
    const r = buildRoom(title, homeList(no), opt.getBig || null);
    room = { r, no, frames: r.frames, prev: was ? was.prev : { pos: camera.position.clone(), tgt: controls.target.clone(), auto: controls.autoRotate, min: controls.minDistance, max: controls.maxDistance, pol: controls.maxPolarAngle } };
    rpass.scene = r.scene; bloom.strength = .12;
    if (!keepCam) { controls.target.set(0, 2.3, -1); camera.position.set(0, 2.5, 5.2); }
    controls.minDistance = 1.2; controls.maxDistance = 6.5; controls.maxPolarAngle = Math.PI * .62; controls.autoRotate = false;
    turn = null;
    if (mode === 'walk' && !keepCam) { wp.set(0, EYE, 4.6); wyaw = 0; wpitch = -.02; fovK = 1; setPrompt(null); }   // 🚶 문 안쪽에서 뒤벽을 보며
  }
  function exitHouse() {
    if (!room) return; const p = room.prev, was = room.no; room.r.dispose(); room = null;
    if (mode === 'walk') { const d = doorAt(was, 3.2); if (d) { wp.copy(d); wyaw = Math.atan2(d.x, d.z); wpitch = .12; } }   // 🚶 그 집 문 앞에서 나무 쪽을 보며
    rpass.scene = scene; bloom.strength = SCENE[season].bloom;
    controls.minDistance = p.min; controls.maxDistance = p.max; controls.maxPolarAngle = p.pol; controls.autoRotate = p.auto;
    camera.position.copy(p.pos); controls.target.copy(p.tgt);
  }

  /* 카메라를 그 오너먼트 쪽으로 (나무 둘레를 돌아서) */
  let turn = null;
  function turnTo(x, z) {
    const from = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
    let to = Math.atan2(x, z), d = to - from; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    turn = { from, d, t0: performance.now(), dur: 1400 };
  }
  // 바로 뒤에서 보면 집이 화면 아래로 빠진다 → 광장 건너편 조금 옆에서 보면 나무 옆에 그 집이 보인다
  function lookHouse(no) { if (room || mode === 'walk') return; const h = houses.get(no); if (h) { const a = h.a + Math.PI - .55; turnTo(Math.sin(a), Math.cos(a)); } }
  function focusArt(no, id) { if (room || mode === 'walk') return; const e = easels.get(id); if (e) turnTo(Math.sin(e.a), Math.cos(e.a)); }
  function focus(id) {
    const o = orns.get(id); if (!o || room || mode === 'walk') return;
    const from = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
    let to = Math.atan2(o.home.x, o.home.z), d = to - from; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    turn = { from, d, t0: performance.now(), dur: 1400 };
  }

  function proj(v) { const p = v.project(camera), r = el.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; }
  let last = performance.now(), raf = 0, alive = true;
  function loop(now) {
    if (!alive) return;
    const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now;
    falling && falling.tick(now, dt);
    let i = 0;
    for (const o of orns.values()) {
      if (o.t0) {
        const k = Math.min(1, (now - o.t0) / 1100), e = 1 - Math.pow(1 - k, 3), bounce = Math.sin(k * Math.PI) * .6;
        o.sp.position.copy(o.home).add(new THREE.Vector3(0, (1 - e) * 9 + bounce * (1 - k), 0)); if (k >= 1) o.t0 = 0;
      } else { o.sp.position.copy(o.home); o.sp.position.y += Math.sin(now / 900 + i) * .05; }
      i++;
    }
    if (turn) {
      const k = Math.min(1, (now - turn.t0) / turn.dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const a = turn.from + turn.d * e, dx = camera.position.x - controls.target.x, dz = camera.position.z - controls.target.z, R = Math.hypot(dx, dz);
      camera.position.x = controls.target.x + Math.sin(a) * R; camera.position.z = controls.target.z + Math.cos(a) * R;
      if (k >= 1) turn = null;
    }
    if (world && world.tree.userData.star) world.tree.userData.star.rotation.y += dt;
    // 🖼️ 이젤은 늘 보는 사람 쪽으로 돈다(고리 건너편 이젤도 작품이 보이게)
    if (!room) for (const e of easels.values()) e.g.rotation.y = Math.atan2(camera.position.x - e.g.position.x, camera.position.z - e.g.position.z);
    // 카메라 바로 옆 집의 간판은 화면을 크게 가린다 → 가까우면 숨김
    if (!room) for (const h of houses.values()) h.g.userData.sign.visible = camera.position.distanceTo(h.g.position) > 14;
    if (mode === 'walk') {
      move(Math.min(.1, raw)); nearby();   // 느린 기기에서도 걷는 속도가 같게(그림 한 장 사이 시간을 .1초까지 셈)
      camera.position.copy(wp); camera.rotation.set(wpitch, wyaw, 0, 'YXZ'); fitWalkFov();
    } else controls.update();
    composer.render();
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);

  setSeason(opt.season || 'spring');
  return {
    setSeason,
    setItems(next, o = {}) { items = next || {}; layout(!!o.animate); },
    focus, focusArt, lookHouse, setVillage, enterHouse: (no) => enterHouse(no), exitHouse, inHouse: () => (room ? room.no : ''),
    houseCount: () => houses.size, easelCount: () => easels.size, frameCount: () => (room ? room.frames.length : 0),
    /** 시험·캡처용: 이젤·집 화면 위치 */
    screenOfArt(id) { const e = easels.get(id); if (!e) return null; return proj(e.g.position.clone().setY(2)); },
    screenOfHouse(no) { const h = houses.get(no); if (!h) return null; return proj(h.g.position.clone().setY(1.4)); },
    screenOfFrame(i) { if (!room || !room.frames[i]) return null; return proj(room.frames[i].getWorldPosition(new THREE.Vector3())); },
    setMode, getMode: () => mode, walkPos(p) { if (p) { wp.set(p.x, p.y || EYE, p.z); if (p.yaw != null) wyaw = p.yaw; } return { x: wp.x, y: wp.y, z: wp.z, yaw: wyaw }; },   // 시험용: 지금 자리(넣으면 옮김)
    setAuto(b) { if (mode === 'walk' && orbitSave) orbitSave.auto = !!b; else controls.autoRotate = !!b; },
    isAuto() { return mode === 'walk' && orbitSave ? orbitSave.auto : controls.autoRotate; },
    count() { return orns.size; },
    /** 시험·캡처용: 오너먼트 화면 위치 */
    // (proj: 세계 좌표 → 화면 좌표)
    screenOf(id) { const o = orns.get(id); if (!o) return null; const p = o.sp.position.clone().project(camera), r = el.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; },
    dispose() { alive = false; window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', kclear); hud.remove(); if (room) room.r.dispose(); disposeObj(vroot); cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); if (world) disposeObj(world.root); renderer.dispose(); el.remove(); }
  };
}
