/**
 * 🏠 마을 · 🖼️ 광장 갤러리 · 🎨 집 안 미술관 — 3D 부품 (tree3d.js 가 불러 쓴다)
 *
 *  집은 계절과 상관없이 늘 그대로(고정)다. 나무만 계절 따라 바뀐다.
 *   - makeHouse(no, name, color, info)  : 나무 둘레 고리에 서는 학생 집(이름 간판 + 작품 수)
 *   - makeEasel(th)                     : 광장 이젤(함께 보고 싶은 작품). th = 썸네일(먼저) → 나중에 큰 그림
 *   - buildRoom(title, works, getBig)   : 집 안 미술관(벽 세 면에 액자). works = [{no, id, th, w, h, cap}]
 *  모두 THREE 물체만 만들고, 누르기·카메라는 tree3d.js 가 맡는다. 누를 수 있는 것은 userData.pick 에 {kind, no, id}.
 */
import * as THREE from 'three';

export const VILLAGE_R = 22;        // 집이 서는 고리 반지름 (나무는 가운데, 카메라는 그 바깥 28쯤에서 돈다 → 집 안으로 들어가지 않게)
export const EASEL_R = 12.5;        // 광장 이젤 고리 반지름 (나무 수관 바깥)
export const ROOF = [0xd9534f, 0x3f7fbf, 0x2e8b57, 0xe0a030, 0x8e5bb5, 0xd2691e, 0x2a9d8f, 0xc0392b, 0x5d6d7e];
const FONT = '"Apple SD Gothic Neo","Pretendard","Malgun Gothic",sans-serif';
const flat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: .85, ...o });

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function rr(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
/** 그림(dataURL) → 텍스처. 실패하면 null */
export function loadTex(src) {
  return new Promise((res) => {
    if (!src) return res(null);
    const im = new Image();
    im.onload = () => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; res(t); };
    im.onerror = () => res(null); im.src = src;
  });
}
/** 이름 간판(스프라이트) */
export function makeSign(text, sub, mine) {
  const tex = canvasTex(512, 160, (x, w, h) => {
    rr(x, 8, 8, w - 16, h - 16, 40); x.fillStyle = mine ? '#fff4c2' : 'rgba(255,255,255,.95)'; x.fill();
    x.lineWidth = 8; x.strokeStyle = mine ? '#f2a516' : '#8d6e63'; x.stroke();
    x.fillStyle = '#3b2a20'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '800 58px ' + FONT; x.fillText(text, w / 2, sub ? 62 : 80);
    if (sub) { x.font = '700 40px ' + FONT; x.fillStyle = '#7a6255'; x.fillText(sub, w / 2, 118); }
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }));
  sp.scale.set(3.4, 1.06, 1); sp.renderOrder = 5; return sp;
}

/** 벽에 붙는 명판(판자): 스프라이트와 달리 카메라 쪽으로 돌지 않아 벽 뒤로 잘려 들어가지 않는다 — 집 안 제목·액자 이름표 */
export function makePlate(text, sub, w, h) {
  const tex = canvasTex(512, Math.round(512 * h / w), (x, W, H) => {
    rr(x, 6, 6, W - 12, H - 12, Math.min(36, H / 3)); x.fillStyle = 'rgba(255,255,255,.96)'; x.fill();
    x.lineWidth = 7; x.strokeStyle = '#8d6e63'; x.stroke();
    x.fillStyle = '#3b2a20'; x.textAlign = 'center'; x.textBaseline = 'middle';
    let fs = Math.round(H * (sub ? .36 : .46)); x.font = '800 ' + fs + 'px ' + FONT;
    while (x.measureText(text).width > W - 40 && fs > 14) { fs -= 2; x.font = '800 ' + fs + 'px ' + FONT; }   // 긴 이름은 글자를 줄여서 한 줄에
    x.fillText(text, W / 2, sub ? H * .4 : H / 2);
    if (sub) { x.font = '700 ' + Math.round(H * .22) + 'px ' + FONT; x.fillStyle = '#7a6255'; x.fillText(sub, W / 2, H * .74); }
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
}

/** 학생 집: 몸통·지붕·문·창 + 앞벽에 가장 최근 작품 작은 액자 + 이름 간판. 앞(+z)이 광장 쪽을 보게 돌려서 놓는다 */
export function makeHouse(no, name, color, info, mine) {
  const g = new THREE.Group(), pick = { kind: 'house', no };
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.6, 3.2), flat(0xfbf3e4)); body.position.y = 1.3; body.castShadow = true; body.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 1.9, 4), flat(color)); roof.position.y = 3.55; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(.9, 1.5, .08), flat(0x8d5a3b)); door.position.set(0, .75, 1.62);
  const win = new THREE.Mesh(new THREE.BoxGeometry(.7, .6, .08), new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffd36b, emissiveIntensity: .35 }));
  win.position.set(-1.15, 1.55, 1.62);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(.45, 1, .45), flat(0x9e6b4a)); chim.position.set(.9, 3.7, -.6);
  [body, roof, door, win].forEach((m) => { m.userData.pick = pick; g.add(m); }); g.add(chim);
  // 앞벽 작은 액자(가장 최근 작품) — 나중에 setFront(tex)로 채운다
  const fr = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, .08), flat(0x6d4c41)); fr.position.set(1.15, 1.6, 1.63); fr.userData.pick = pick; g.add(fr);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(.85, .85), new THREE.MeshBasicMaterial({ color: 0xf5efe6, toneMapped: false })); pic.position.set(1.15, 1.6, 1.68); pic.userData.pick = pick; g.add(pic);
  const sign = makeSign(name, info, mine); sign.position.set(0, 5.4, 0); g.add(sign);
  g.userData = { no, pick, sign, pic };
  return g;
}

/** 광장 이젤: 세 다리 + 캔버스(작품) + 작은 이름표. 캔버스 앞(+z)이 바깥(관람객) 쪽 */
export function makeEasel(no, id, label) {
  const g = new THREE.Group(), pick = { kind: 'art', no, id }, wood = flat(0x8d6e63);
  [[-.55, -.05], [.55, -.05], [0, -.75]].forEach(([x, z], i) => {   // 다리는 캔버스 뒤로(작품을 가로지르지 않게)
    const l = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 2.9, 5), wood);
    l.position.set(x * .8, 1.4, z * .6); l.rotation.x = i === 2 ? -.28 : .12; l.rotation.z = -x * .12; g.add(l);
  });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.7, .1, .14), wood); bar.position.set(0, 1.05, .2); g.add(bar);
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.15, .08), flat(0x6d4c41)); back.position.set(0, 2.2, .22); back.rotation.x = -.1; back.userData.pick = pick; g.add(back);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  pic.position.set(0, 2.2, .27); pic.rotation.x = -.1; pic.userData.pick = pick; g.add(pic);
  if (label) { const s = makeSign(label, '', false); s.scale.set(1.9, .6, 1); s.position.set(0, 3.7, .3); g.add(s); }
  g.userData = { pick, pic };
  return g;
}

/**
 * 집 안 미술관: 벽 세 면(뒤·왼쪽·오른쪽)에 액자를 4개씩(최대 12), 바닥·천장·따뜻한 조명. 제목은 뒤벽 위.
 *  works = [{no, id, th, w, h, cap}] — 처음엔 썸네일(정사각), getBig(no, id)로 큰 그림이 오면 비율에 맞춰 바꾼다.
 *  반환: { scene, frames:[mesh], center:Vector3, dispose }
 */
export function buildRoom(title, works, getBig) {
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x2b2420);
  const W = 16, D = 12, Hh = 5.2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), flat(0xb08968)); floor.rotation.x = -Math.PI / 2; sc.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), flat(0xf3ece2)); ceil.rotation.x = Math.PI / 2; ceil.position.y = Hh; sc.add(ceil);
  const wallM = flat(0xf7f1e6);
  [[0, Hh / 2, -D / 2, 0, W], [-W / 2, Hh / 2, 0, Math.PI / 2, D], [W / 2, Hh / 2, 0, -Math.PI / 2, D], [0, Hh / 2, D / 2, Math.PI, W]].forEach(([x, y, z, ry, w]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, Hh), wallM); m.position.set(x, y, z); m.rotation.y = ry; sc.add(m);
  });
  // 걸레받이 띠·러그
  const rug = new THREE.Mesh(new THREE.CircleGeometry(3.2, 32), flat(0xc0504d)); rug.rotation.x = -Math.PI / 2; rug.position.y = .01; sc.add(rug);
  sc.add(new THREE.HemisphereLight(0xfff6e8, 0x5a4636, 1.1));
  const lamp = new THREE.PointLight(0xffe2b0, 40, 30); lamp.position.set(0, Hh - .4, 0); sc.add(lamp);
  // 제목 간판
  const t = makePlate(title, works.length ? '작품 ' + works.length + '점' : '아직 작품이 없어요', 5, 1.4); t.position.set(0, Hh - .95, -D / 2 + .04); sc.add(t);
  // 액자 자리: 뒤벽 4 → 왼벽 4 → 오른벽 4
  const slots = [];
  [-5.4, -1.8, 1.8, 5.4].forEach((x) => slots.push({ p: new THREE.Vector3(x, 2.2, -D / 2 + .08), ry: 0 }));
  [-3.6, -1.2, 1.2, 3.6].forEach((z) => slots.push({ p: new THREE.Vector3(-W / 2 + .08, 2.2, z), ry: Math.PI / 2 }));
  [-3.6, -1.2, 1.2, 3.6].forEach((z) => slots.push({ p: new THREE.Vector3(W / 2 - .08, 2.2, z), ry: -Math.PI / 2 }));
  const frames = [], alive = { on: true };
  works.slice(0, slots.length).forEach((wk, i) => {
    const s = slots[i], g = new THREE.Group(), pick = { kind: 'art', no: wk.no, id: wk.id };
    g.position.copy(s.p); g.rotation.y = s.ry;
    const fit = (w, h) => { const k = Math.min(2.4 / w, 2.4 / h); return [w * k, h * k]; };
    let [fw, fh] = fit(wk.w || 1, wk.h || 1);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(fw + .36, fh + .36, .1), flat(0x6d4c41));
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(fw + .2, fh + .2), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); mat.position.z = .06;
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), new THREE.MeshBasicMaterial({ color: 0xeeeeee, toneMapped: false })); pic.position.z = .07;
    [frame, mat, pic].forEach((m) => { m.userData.pick = pick; g.add(m); });
    if (wk.cap) { const lb = makePlate(wk.cap.slice(0, 20), '', 2.3, .5); lb.position.set(0, -(fh / 2) - .55, .03); g.add(lb); }
    // 정사각 썸네일 먼저(가운데만 보이게 비율 유지는 큰 그림에서) → 큰 그림
    loadTex(wk.th).then((tx) => { if (alive.on && tx && !pic.material.map) { pic.material.map = tx; pic.material.color.set(0xffffff); pic.material.needsUpdate = true; } });
    if (getBig) getBig(wk.no, wk.id).then((src) => loadTex(src)).then((tx) => {
      if (!alive.on || !tx) return;
      const old = pic.material.map; pic.material.map = tx; pic.material.color.set(0xffffff); pic.material.needsUpdate = true; if (old) old.dispose();
    }).catch(() => {});
    sc.add(g); frames.push(g);
  });
  return {
    scene: sc, frames, center: new THREE.Vector3(0, 2.2, 0),
    dispose() { alive.on = false; sc.traverse((m) => { m.geometry && m.geometry.dispose(); if (m.material) { m.material.map && m.material.map.dispose(); m.material.dispose(); } }); }
  };
}
