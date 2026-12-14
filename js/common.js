/**
 * 사계절 우리 반 나무 — 공통 도구 (학생·TV·교사·설정 화면이 함께 쓴다)
 *
 *  - 시작 신호(fbReady), 연결 표시, 알림(toast), 저장(store), 글자 안전하게(esc), 창(modal)
 *  - 🌸🌳🍁🎄 계절 표(SEASONS)와 지금 계절 정하기(seasonOf)
 *  - 📷 사진 줄이기(shrinkPhoto): 큰 그림(긴 변 1280px) + 썸네일(240px 정사각) 두 장 → 무료 Firebase 용량 안에서
 *  - 🖼️ 계절 모양 오너먼트 그리기(ornCanvas): 3D(Sprite 그림)·2D·교사 화면이 같은 모양을 쓴다
 *  - 🧭 자동 배치(farthestOrder): 올린 순서대로 '이미 걸린 것과 가장 먼 자리'
 *  - 🌳 2D 나무(tree2D): 3D가 안 되는 기기용 대체 화면
 */
'use strict';

/* ── 시작 신호: fb.js(모듈)가 연결을 마치면 풀린다 ── */
var fbReady = new Promise(function (res, rej) { window.__fbResolve = res; window.__fbReject = rej; });
function setConn(ok) { var c = document.getElementById('conn'); if (c) c.classList.toggle('bad', !ok); }
window.setConn = setConn;

function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function store(k, v) {
  try {
    if (v === undefined) { var s = localStorage.getItem(k); return s == null ? null : JSON.parse(s); }
    if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
  } catch (e) { return null; }
}
function toast(msg, ms) {
  var t = $('toast'); if (!t) return;
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(t._h); t._h = setTimeout(function () { t.classList.add('hidden'); }, ms || 3200);
}
function qs(k) { return new URLSearchParams(location.search).get(k); }
function baseURL() { return location.origin + location.pathname.replace(/[^/]*$/, ''); }
/** 다른 화면 주소: 기본 Firebase가 아니면 ?fb= 를 붙여 준다 */
function pageURL(page, params) {
  var p = new URLSearchParams(params || {});
  if (window.FB && window.FB.fbParam) p.set('fb', window.FB.fbParam);
  var s = p.toString();
  return baseURL() + page + (s ? '?' + s : '');
}
function timeAgo(t) {
  var d = Math.max(0, (Date.now() - (t || 0)) / 1000);
  if (d < 60) return '방금';
  if (d < 3600) return Math.floor(d / 60) + '분 전';
  if (d < 86400) return Math.floor(d / 3600) + '시간 전';
  var dt = new Date(t); return (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일';
}
function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

/** Firebase 연결 실패 화면 */
function fbFail(err) {
  var code = String(err && (err.code || err.message) || err);
  var msg = code === 'NO_CONFIG'
    ? '이 주소에는 Firebase 연결 정보가 없어요. 선생님이 알려 준 주소(QR)로 다시 들어와 주세요. (선생님이라면 setup.html에서 연결부터 해 주세요)'
    : /operation-not-allowed|admin-restricted/.test(code)
      ? 'Firebase에서 "익명 로그인"이 꺼져 있어요. 설정 안내 2단계를 확인해 주세요.'
      : '연결하지 못했어요 (' + code + '). 인터넷을 확인하고 새로고침해 주세요.';
  document.body.innerHTML = '<div class="fail"><div class="fail-ico">🌳</div><h2>연결할 수 없어요</h2><p>' + esc(msg) + '</p>' +
    '<button class="btn main" onclick="location.reload()">새로고침</button></div>';
}

/* ── 창(모달): 아래에서 올라오는 시트. data-close 단추나 바깥을 누르면 닫힘 ── */
function modal(html, cls) {
  closeModal();
  var m = document.createElement('div'); m.className = 'modal'; m.id = 'modal';
  m.innerHTML = '<div class="sheet ' + (cls || '') + '"><button class="x" data-close aria-label="닫기">✕</button>' + html + '</div>';
  m.addEventListener('click', function (e) { if (e.target === m || e.target.closest('[data-close]')) closeModal(); });
  document.body.appendChild(m); return m;
}
function closeModal() { var m = $('modal'); if (m) m.remove(); }

/* ── 효과음 (파일 없이 WebAudio) ── */
var SFX = (function () {
  var ac = null;
  function ctx() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } return ac; }
  function tone(f, t0, dur, vol, type) {
    var c = ctx(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, c.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, c.currentTime + t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + dur + 0.05);
  }
  return {
    unlock: function () { var c = ctx(); if (c && c.state === 'suspended') c.resume(); },
    chime: function () { [1318, 1568, 2093].forEach(function (f, i) { tone(f, i * 0.09, 0.9, 0.12, 'triangle'); }); },
    soft: function () { tone(880, 0, 0.4, 0.08, 'sine'); }
  };
})();

/* ────────────────────────────────────────────────────────────
 *  🌸🌳🍁🎄 계절 (design.html · CLAUDE.md 4장과 같은 값)
 * ──────────────────────────────────────────────────────────── */
var SEASON_KEYS = ['spring', 'summer', 'autumn', 'winter'];
var SEASONS = {
  spring: { key: 'spring', name: '봄', ico: '🌸', orn: '꽃', acc: '#F48FB1', dark: '#D81B60', rim: '#F06292', plate: '#D81B60', bg: '#FDEFF5' },
  summer: { key: 'summer', name: '여름', ico: '🌳', orn: '열매', acc: '#43A047', dark: '#2E7D32', rim: '#C62828', plate: '#2E7D32', bg: '#E8F6FF' },
  autumn: { key: 'autumn', name: '가을', ico: '🍁', orn: '단풍잎', acc: '#E65100', dark: '#BF360C', rim: '#8D2B0B', plate: '#BF360C', bg: '#FFF1DE' },
  winter: { key: 'winter', name: '겨울', ico: '🎄', orn: '장식 구슬', acc: '#FFB300', dark: '#1A237E', rim: '#FFC107', plate: '#1A237E', bg: '#E8EAF6' }
};
var LIM_DEFAULT = 6;   // 계절마다 한 학생이 걸 수 있는 개수(교사가 바꿈)
var HLIM_DEFAULT = 12; // 🏠 내 집 미술관에 걸 수 있는 작품 수(벽 세 면 × 4, 교사가 바꿈)

/** 날짜로 정한 계절: 3~5 봄 · 6~8 여름 · 9~11 가을 · 12~2 겨울 */
function autoSeason(d) { var m = (d || new Date()).getMonth() + 1; return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter'; }
/** 지금 계절: 선생님이 고정했으면 그것, 아니면(auto·비어 있음) 날짜로 */
function seasonOf(meta, d) { var s = meta && meta.season; return SEASONS[s] ? s : autoSeason(d); }
/** 학년도 순서(봄→겨울)에서 이 계절이 몇 번째인가 — 지난 계절 탭을 순서대로 보여 줄 때 */
function seasonIdx(s) { return SEASON_KEYS.indexOf(s); }
/** 화면 강조색을 계절에 맞게 */
function applySeasonTheme(s) {
  var S = SEASONS[s] || SEASONS.spring, r = document.documentElement.style;
  r.setProperty('--acc', S.acc); r.setProperty('--acc-dark', S.dark); r.setProperty('--season-bg', S.bg);
  document.documentElement.dataset.season = s;
}

/** 🎓 선생님 사진: 번호 '00', 이름 '선생님'(명단에는 없음 → 학생은 이 번호로 걸 수 없음) */
var TEACHER_NO = '00', TEACHER_NAME = '선생님';
/** 작가 표시: '3번 김민지' · 이름 가림이면 '3번' · 선생님은 늘 '🎓 선생님' */
function whoLabel(it, mask) { if (it.no === TEACHER_NO) return '🎓 선생님'; return mask ? Number(it.no) + '번' : Number(it.no) + '번 ' + it.n; }
/** 🎓 명단 번호 정렬 */
function stuNos(roster) { return Object.keys(roster || {}).sort(); }
/** 작품 목록(객체) → 걸린 순서대로 id 배열. 숨긴 것은 opt.all 일 때만 */
function itemOrder(items, opt) {
  return Object.keys(items || {}).filter(function (id) { var it = items[id]; return it && (opt && opt.all || !it.hid); })
    .sort(function (a, b) { return (items[a].at || 0) - (items[b].at || 0) || (a < b ? -1 : 1); });
}

/* ────────────────────────────────────────────────────────────
 *  📷 사진 줄이기 — 기기 안에서 끝낸다(서버 없음)
 *   큰 그림: 긴 변 1280px · WebP 0.8 (안 되면 JPEG) · 24만 자 넘으면 더 줄임
 *   썸네일: 240px 정사각(가운데 자르기) · 4만 자 넘으면 더 줄임
 *   작품(art): 투명 배경이면 흰 바탕을 깐다(액자에 걸리니까)
 * ──────────────────────────────────────────────────────────── */
var BIG_MAX = 1280, BIG_CHARS = 230000, TH_SIZE = 240, TH_CHARS = 38000;
/** WebP로 저장해 보고, 이 기기가 WebP를 못 만들면(PNG가 나옴) JPEG로 */
function encode(canvas, q) {
  var d = canvas.toDataURL('image/webp', q);
  if (d.indexOf('data:image/webp') !== 0) d = canvas.toDataURL('image/jpeg', q);
  return d;
}
function loadImage(src) {
  return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('IMG')); }; im.src = src; });
}
/** 파일 → 그림. 아주 큰 사진은 createImageBitmap 으로 줄이며 읽어 메모리를 아낀다(되는 기기에서만) */
function readImage(file) {
  var url = URL.createObjectURL(file);
  return loadImage(url).then(function (im) { URL.revokeObjectURL(url); return im; }, function (e) { URL.revokeObjectURL(url); throw e; });
}
/* ───────── 🎬 유튜브 영상 링크 (2026-12-14) ─────────
 *  영상은 저장하지 않고 영상 번호(yt, 11글자)만 items 에 둔다. 나무에 거는 썸네일(th)은 유튜브 썸네일 그림을
 *  정사각으로 잘라 ▶ 표시를 그려 넣은 것 — 썸네일을 못 받으면(학교망이 막음·CORS) 빨간 '영상' 카드로 대신한다.
 *  누르면 액자 창에 큰 썸네일 + ▶ → 누르면 그 자리에서 youtube-nocookie 퍼가기로 재생(앱 밖으로 안 나감). */
function parseYT(u) {
  u = String(u || '').trim(); if (!u) return '';
  var m = u.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{11}$/.test(u) ? u : '';
}
function ytImg(id) { return 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'; }
/** 영상 번호 → {th: data:…(▶ 그려 넣은 정사각 썸네일), ok: 진짜 썸네일을 받았는지} */
function ytThumb(id) {
  var ts = TH_SIZE;
  var draw = function (im) {
    var c = document.createElement('canvas'); c.width = c.height = ts; var x = c.getContext('2d');
    if (im) {
      // hqdefault 는 4:3 에 위아래 검은 띠가 있어 가운데 16:9 부분에서 정사각을 자른다
      var W = im.naturalWidth, H = im.naturalHeight, vh = W * 9 / 16, sy = (H - vh) / 2, sq = vh, sx = (W - sq) / 2;
      x.drawImage(im, sx, sy, sq, sq, 0, 0, ts, ts);
    } else {
      var g = x.createLinearGradient(0, 0, 0, ts); g.addColorStop(0, '#ff4e45'); g.addColorStop(1, '#c4161c'); x.fillStyle = g; x.fillRect(0, 0, ts, ts);
      x.fillStyle = '#fff'; x.font = '700 ' + Math.round(ts * 0.13) + 'px Pretendard, sans-serif'; x.textAlign = 'center'; x.fillText('영상', ts / 2, ts * 0.86);
    }
    // ▶ 표시: 반투명 검은 동그라미 + 흰 세모 (오너먼트로 오려도 가운데라 남는다)
    var r = ts * 0.2; x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.arc(ts / 2, ts / 2, r, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(ts / 2 - r * 0.35, ts / 2 - r * 0.5); x.lineTo(ts / 2 + r * 0.55, ts / 2); x.lineTo(ts / 2 - r * 0.35, ts / 2 + r * 0.5); x.closePath(); x.fill();
    return encode(c, 0.75);
  };
  return new Promise(function (res) {
    var im = new Image(); im.crossOrigin = 'anonymous';
    var done = false, fin = function (ok) { if (done) return; done = true; try { res({ th: draw(ok ? im : null), ok: ok }); } catch (e) { res({ th: draw(null), ok: false }); } };
    im.onload = function () { fin(im.naturalWidth > 130); }; im.onerror = function () { fin(false); };
    setTimeout(function () { fin(false); }, 6000);
    im.src = ytImg(id);
  });
}

function shrinkPhoto(file) {
  return readImage(file).then(function (im) {
    var W = im.naturalWidth || im.width, H = im.naturalHeight || im.height;
    if (!W || !H) throw new Error('EMPTY');
    // 큰 그림
    var big = null, side = BIG_MAX, q = 0.8;
    for (var tries = 0; tries < 6; tries++) {
      var k = Math.min(1, side / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h);
      big = encode(c, q);
      if (big.length < BIG_CHARS) break;
      if (q > 0.6) q -= 0.1; else side = Math.round(side * 0.82);
    }
    // 썸네일: 가운데 정사각
    var s = Math.min(W, H), sx = (W - s) / 2, sy = (H - s) / 2, th = null, ts = TH_SIZE, tq = 0.72;
    for (var t2 = 0; t2 < 5; t2++) {
      var c2 = document.createElement('canvas'); c2.width = c2.height = ts;
      var x2 = c2.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0, 0, ts, ts); x2.drawImage(im, sx, sy, s, s, 0, 0, ts, ts);
      th = encode(c2, tq);
      if (th.length < TH_CHARS) break;
      if (tq > 0.5) tq -= 0.1; else ts = Math.round(ts * 0.85);
    }
    return { big: big, th: th, w: W, h: H };
  });
}

/* ────────────────────────────────────────────────────────────
 *  🖼️ 계절 모양 오너먼트 — 사진을 계절 모양으로 오리고 테두리·장식을 그린다
 *   봄 다섯 잎 꽃 · 여름 사과(꼭지·잎) · 가을 단풍잎 · 겨울 장식 구슬(금 고리)
 * ──────────────────────────────────────────────────────────── */
var MAPLE = [.5, 0, .58, .18, .68, .12, .66, .32, .86, .2, .82, .38, 1, .42, .84, .56, .9, .68, .66, .64, .62, .82, .53, .72, .53, .98, .47, .98, .47, .72, .38, .82, .34, .64, .1, .68, .16, .56, 0, .42, .18, .38, .14, .2, .34, .32, .32, .12, .42, .18];
function shapePath(x, s, S) {
  x.beginPath();
  if (s === 'spring') {
    for (var k = 0; k < 5; k++) { var a = -Math.PI / 2 + k * 2 * Math.PI / 5, cx = S * (.5 + .26 * Math.cos(a)), cy = S * (.5 + .26 * Math.sin(a)); x.moveTo(cx + S * .25, cy); x.arc(cx, cy, S * .25, 0, 7); }
    x.moveTo(S * .8, S * .5); x.arc(S * .5, S * .5, S * .3, 0, 7);
  } else if (s === 'summer') {
    x.moveTo(.5 * S, .2 * S); x.bezierCurveTo(.62 * S, .08 * S, .98 * S, .1 * S, .98 * S, .5 * S); x.bezierCurveTo(.98 * S, .82 * S, .74 * S, S, .5 * S, .94 * S);
    x.bezierCurveTo(.26 * S, S, .02 * S, .82 * S, .02 * S, .5 * S); x.bezierCurveTo(.02 * S, .1 * S, .38 * S, .08 * S, .5 * S, .2 * S);
  } else if (s === 'autumn') {
    for (var i = 0; i < MAPLE.length; i += 2) { if (i) x.lineTo(MAPLE[i] * S, MAPLE[i + 1] * S); else x.moveTo(MAPLE[i] * S, MAPLE[i + 1] * S); }
  } else x.arc(S * .5, S * .55, S * .43, 0, 7);
  x.closePath();
}
/**
 * 오너먼트 그림(캔버스 284×284). img 가 없으면 계절 색 바탕 + 물음표(불러오는 중)
 * 3D Sprite 그림, 2D 나무, 교사 목록이 모두 이것을 쓴다
 */
function ornCanvas(s, img) {
  var S = 256, P = 14, c = document.createElement('canvas'); c.width = c.height = S + P * 2;
  var x = c.getContext('2d'), Z = SEASONS[s] || SEASONS.spring;
  x.save(); x.translate(P - 8, P - 8); x.scale((S + 16) / S, (S + 16) / S); shapePath(x, s, S); x.fillStyle = Z.rim; x.fill(); x.restore();
  x.save(); x.translate(P, P); shapePath(x, s, S); x.clip();
  if (img) x.drawImage(img, 0, 0, S, S); else { x.fillStyle = Z.bg; x.fillRect(0, 0, S, S); }
  x.restore();
  x.save(); x.translate(P, P);
  if (s === 'spring') { x.fillStyle = '#FFF59D'; x.strokeStyle = '#F06292'; x.lineWidth = 4; x.beginPath(); x.arc(S * .5, S * .5, S * .07, 0, 7); x.globalAlpha = .9; x.fill(); x.stroke(); }
  if (s === 'summer') { x.strokeStyle = '#5D4037'; x.lineWidth = 9; x.beginPath(); x.moveTo(S * .5, S * .2); x.quadraticCurveTo(S * .52, S * .06, S * .58, S * .02); x.stroke(); x.fillStyle = '#7CB342'; x.beginPath(); x.ellipse(S * .7, S * .07, S * .13, S * .05, -.4, 0, 7); x.fill(); }
  if (s === 'winter') {
    x.fillStyle = '#FFC107'; x.fillRect(S * .42, S * .06, S * .16, S * .09); x.strokeStyle = '#FFC107'; x.lineWidth = 6; x.beginPath(); x.arc(S * .5, S * .03, S * .05, 0, 7); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.4)'; x.beginPath(); x.ellipse(S * .34, S * .36, S * .09, S * .05, -.7, 0, 7); x.fill();
  }
  x.restore();
  return c;
}
/** 썸네일 dataURL → 오너먼트 그림 dataURL (교사 목록·2D 나무용, 한 번 만든 것은 기억) */
var _ornCache = {};
function ornDataURL(s, th) {
  var key = s + '|' + th.length + '|' + th.slice(-40);
  if (_ornCache[key]) return Promise.resolve(_ornCache[key]);
  return loadImage(th).then(function (im) { var u = ornCanvas(s, im).toDataURL('image/png'); _ornCache[key] = u; return u; }, function () { return ornCanvas(s, null).toDataURL('image/png'); });
}

/**
 * 🧭 가장 먼 자리 고르기: 후보점(cand) 중에서, 올린 순서대로 '이미 고른 점들과 가장 먼 점'을 하나씩.
 *  첫 개는 start에 가장 가까운 점. 앞사람 자리는 그대로라 새 작품이 와도 덜 흔들린다.
 *  후보보다 작품이 많으면 앞의 자리를 다시 쓴다(조금 비켜서). 반환: [후보 번호, …] (ids 순서대로)
 */
function farthestOrder(n, cand, dist, start) {
  var out = [], best = cand.map(function () { return Infinity; });
  for (var k = 0; k < n; k++) {
    if (k >= cand.length) { out.push(out[k % cand.length]); continue; }
    var bi = 0, bv = -Infinity;
    for (var i = 0; i < cand.length; i++) { var v = k === 0 ? -dist(cand[i], start) : best[i]; if (v > bv + 1e-9) { bv = v; bi = i; } }
    out.push(bi);
    for (var j = 0; j < cand.length; j++) { var d = dist(cand[j], cand[bi]); if (d < best[j]) best[j] = d; }
  }
  return out;
}

/* ────────────────────────────────────────────────────────────
 *  🌳 2D 나무 (3D가 안 되는 기기·교사 미리보기) — design.html 과 같은 그림
 *   tree2D(el, s, items, opt) : el 안에 16:9 SVG 를 그리고 오너먼트를 건다. opt.onPick(id)
 * ──────────────────────────────────────────────────────────── */
var TREE2D_SPOTS = (function () {
  var round = [], cone = [];
  for (var y = 150; y <= 560; y += 62) for (var x = 420; x <= 1180; x += 70) {
    var dx = (x - 800) / 400, dy = (y - 360) / 230; if (dx * dx + dy * dy <= 1) round.push({ x: x, y: y });
    var half = (y - 140) / (640 - 140) * 380; if (y >= 230 && y <= 600 && Math.abs(x - 800) <= half - 40) cone.push({ x: x, y: y });
  }
  return { round: round, cone: cone };
})();
function tree2D(el, s, items, opt) {
  opt = opt || {};
  var Z = SEASONS[s], W = 1600, H = 900;
  var sky = { spring: ['#EAF6FF', '#FDEFF5'], summer: ['#8FD3FF', '#DDF4FF'], autumn: ['#FFD9A8', '#FFF1DE'], winter: ['#0D1B3E', '#24345E'] }[s];
  var ground = { spring: '#B7E4A0', summer: '#4CAF50', autumn: '#A1887F', winter: '#EEF3FA' }[s];
  var canopy = { spring: ['#F8BBD0', '#F48FB1', '#FCE4EC'], summer: ['#2E7D32', '#43A047', '#66BB6A'], autumn: ['#E65100', '#F57C00', '#D84315', '#FFB300'], winter: ['#2E7D32'] }[s];
  var g = '<defs><linearGradient id="t2sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + sky[0] + '"/><stop offset="1" stop-color="' + sky[1] + '"/></linearGradient></defs>' +
    '<rect width="' + W + '" height="' + H + '" fill="url(#t2sky)"/>' +
    '<path d="M0,' + (H - 140) + ' Q' + W / 2 + ',' + (H - 210) + ' ' + W + ',' + (H - 140) + ' L' + W + ',' + H + ' L0,' + H + 'Z" fill="' + ground + '"/>';
  if (s === 'winter') {
    g += '<rect x="770" y="640" width="60" height="110" fill="#5D4037"/>';
    [[140, 250, 340], [250, 330, 480], [360, 400, 650]].forEach(function (a) { g += '<path d="M800,' + a[0] + ' L' + (800 + a[1]) + ',' + a[2] + ' L' + (800 - a[1]) + ',' + a[2] + 'Z" fill="#2E7D32" stroke="#1B5E20" stroke-width="6" stroke-linejoin="round"/>'; });
    g += '<path d="M800,92 l16,34 37,4 -28,24 9,36 -34,-19 -34,19 9,-36 -28,-24 37,-4Z" fill="#FFD54F" stroke="#FFA000" stroke-width="3"/>';
  } else {
    g += '<path d="M760,760 L775,520 Q800,470 825,520 L840,760Z" fill="#6D4C41"/>';
    [[800, 300, 330, 230], [560, 400, 190, 150], [1040, 400, 190, 150], [680, 220, 170, 130], [920, 220, 170, 130], [800, 470, 260, 120]]
      .forEach(function (b, i) { g += '<ellipse cx="' + b[0] + '" cy="' + b[1] + '" rx="' + b[2] + '" ry="' + b[3] + '" fill="' + canopy[i % canopy.length] + '"/>'; });
  }
  var ids = itemOrder(items), cand = s === 'winter' ? TREE2D_SPOTS.cone : TREE2D_SPOTS.round;
  var order = farthestOrder(ids.length, cand, function (a, b) { var dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; }, { x: 800, y: 360 });
  var r = Math.max(34, 62 - ids.length * 0.25);
  el.innerHTML = '<svg class="t2d" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">' + g + '<g class="orns"></g></svg>';
  var layer = el.querySelector('.orns');
  ids.forEach(function (id, k) {
    var p = cand[order[k]], j = k >= cand.length ? 14 : 0;
    var im = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    im.setAttribute('x', p.x - r + j); im.setAttribute('y', p.y - r + j); im.setAttribute('width', r * 2); im.setAttribute('height', r * 2);
    im.setAttribute('data-id', id); im.style.cursor = 'pointer';
    if (opt.mine && items[id].no === opt.mine) im.setAttribute('class', 'mine');
    layer.appendChild(im);
    ornDataURL(s, items[id].th).then(function (u) { im.setAttribute('href', u); });
    im.addEventListener('click', function () { if (opt.onPick) opt.onPick(id); });
  });
}

/** 🖼️ 작품 모아 보기(2D 액자 격자) — 집 미술관·광장 갤러리를 3D 없이 볼 때. works = [{no, id, th, cap, n}] */
function galleryHTML(works, opt) {
  opt = opt || {};
  if (!works.length) return '<p class="muted">' + esc(opt.empty || '아직 작품이 없어요.') + '</p>';
  return '<div class="gwall">' + works.map(function (w) {
    return '<button class="gfr" data-no="' + esc(w.no) + '" data-id="' + esc(w.id) + '"><span class="gmat"><img src="' + esc(w.th) + '" alt=""></span>' +
      '<b>' + esc(w.cap || '') + '</b>' + (opt.who ? '<small>' + esc(whoLabel(w, opt.mask)) + '</small>' : '') + (opt.badge && w.plaza ? '<em>🖼️ 광장</em>' : '') + '</button>';
  }).join('') + '</div>';
}
/** home(객체) → 이 번호 집의 작품 목록(걸린 순서). all = 숨긴 것까지 */
function homeWorks(home, no, all) { var h = (home || {})[no] || {}; return itemOrder(h, { all: all }).map(function (id) { return Object.assign({ no: no, id: id }, h[id]); }); }
/** 광장에 전시한 작품 전부(걸린 순서) */
function plazaWorks(home) {
  var out = []; Object.keys(home || {}).forEach(function (no) { homeWorks(home, no).forEach(function (w) { if (w.plaza === true) out.push(w); }); });
  return out.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
}

/** 3D를 그릴 수 있는 기기인가 */
function webglOK() {
  try { var c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; }
}

/**
 * 🖼️ 갤러리 액자로 크게 보기 (학생·TV 공통)
 *  큰 그림은 이때만 big/{계절}/{id} 에서 한 번 불러온다(나무에는 썸네일만)
 *  opt.nameMask: 이름을 번호로 가림 · opt.actions: 액자 아래 단추 HTML · opt.bind(m): 단추 연결
 */
function showFrame(c, s, id, it, opt) {
  opt = opt || {};
  var who = esc(whoLabel(it, opt.nameMask));
  var yt = it.yt && /^[A-Za-z0-9_-]{11}$/.test(it.yt) ? it.yt : '';
  var mat = yt
    // 🎬 영상: 큰 썸네일 + ▶ → 누르면 그 자리에서 재생 (유튜브가 막은 영상은 '유튜브에서 보기'로)
    ? '<div class="ytbox" id="ytbox"><button class="ytplay" id="ytplay" aria-label="영상 재생"><img src="' + esc(ytImg(yt)) + '" alt="" onerror="this.style.visibility=\'hidden\'"><span>▶</span></button></div>' +
      '<a class="ytout" href="https://www.youtube.com/watch?v=' + yt + '" target="_blank" rel="noopener">유튜브에서 보기 ↗</a>'
    : '<img id="fbig" src="' + esc(it.th) + '" alt="' + esc(it.cap || '사진') + '">';
  var m = modal('<div class="frame"><div class="mat' + (yt ? ' yt' : '') + '">' + mat + '</div>' +
    '<div class="plate" style="background:' + SEASONS[s].plate + '"><b>' + esc(it.cap || (yt ? '우리 반 영상' : it.k === 'art' ? '나의 작품' : '우리 반 사진')) + '</b>' + who + ' · ' + timeAgo(it.at) + '</div></div>' +
    (opt.actions || ''), 'framesheet');
  if (yt) {
    $('ytplay').onclick = function () {
      $('ytbox').innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + yt + '?autoplay=1&rel=0&playsinline=1" title="영상" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    };
  } else FB.get(opt.bigPath || ('classes/' + c + '/big/' + s + '/' + id)).then(function (b) { var im = $('fbig'); if (b && im) im.src = b; }).catch(function () {});
  if (opt.bind) opt.bind(m);
  return m;
}
