/**
 * 교실 TV 화면 (tree.html)
 *
 *  ?c=학급코드 필수. &view=1 학부모 감상(입장 QR 없음) · &nm=0 이름을 번호로 가림 · &s=spring 그 계절로 시작 · &2d=1 2D
 *  · 지금 계절 3D 나무가 천천히 돌고, 새 사진이 오면 떨어지며 걸리고(효과음·배너) 카메라가 그쪽으로 돈다
 *  · 위 계절 탭으로 지난 계절 나무도 볼 수 있다(사진이 있는 계절만)
 *  · 오너먼트를 누르면 갤러리 액자로 크게
 *  · 🏠 둘레 마을(고정): 집을 누르면 집 안 미술관 · 🖼️ 광장 이젤에 새 작품이 오면 배너 + 카메라가 그쪽으로
 *  · 🚶 둘러보기(오른쪽 아래): 1인칭으로 마을을 걷고 날며 감상(xmas-tree 와 같은 조작) — 다시 누르면 자동 보기로
 */
'use strict';

var V = { c: (qs('c') || '').replace(/\D/g, ''), meta: null, items: {}, raw: {}, x: {}, home: {}, roster: {}, plazaSeen: null, cur: 'spring', view: '', t3: null, seen: null, roster: {} };
var VIEW_ONLY = qs('view') === '1', MASK = qs('nm') === '0', FORCE_2D = qs('2d') === '1';

fbReady.then(boot, fbFail);

function boot() {
  if (V.c.length !== 4) { document.body.innerHTML = '<div class="fail"><div class="fail-ico">🌳</div><h2>학급 코드가 없어요</h2><p>선생님 화면 ⚙️ 설정에서 [📺 TV 나무 열기]로 들어와 주세요.</p></div>'; return; }
  if (VIEW_ONLY) $('qr').classList.add('hidden');
  FB.on('classes/' + V.c + '/meta', function (m) {
    if (followAlias(V.c, m)) return;
    if (!m) { document.body.innerHTML = '<div class="fail"><div class="fail-ico">🌳</div><h2>그런 학급이 없어요</h2></div>'; return; }
    V.meta = m; var was = V.cur; V.cur = seasonOf(m);
    if (!V.view) V.view = SEASONS[qs('s')] ? qs('s') : V.cur;
    else if (V.view === was) V.view = V.cur;      // 지금 계절을 보던 중이면 새 계절로
    $('cname').textContent = m.name + (VIEW_ONLY ? ' · 감상' : '');
    draw(false);
  });
  var onItems = function () {
    var prev = V.seen; V.items = withXmas(V.raw, V.x);
    var s = V.view && V.items[V.view] || {};
    var fresh = prev ? itemOrder(s).filter(function (id) { return !prev[id]; }) : [];
    V.seen = {}; SEASON_KEYS.forEach(function (k) { Object.keys(V.items[k] || {}).forEach(function (id) { V.seen[id] = 1; }); });
    draw(fresh.length > 0);
    if (fresh.length) celebrate(fresh[fresh.length - 1]);
  };
  FB.on('classes/' + V.c + '/items', function (it) { V.raw = it || {}; onItems(); });
  FB.on('classes/' + V.c + '/xitems', function (x) { V.x = x || {}; onItems(); }, function () { V.x = {}; });
  FB.on('classes/' + V.c + '/roster', function (r) { V.roster = r || {}; village(); });
  FB.on('classes/' + V.c + '/home', function (h) {
    V.home = h || {};
    var pl = plazaWorks(V.home), prev = V.plazaSeen;
    V.plazaSeen = {}; pl.forEach(function (w) { V.plazaSeen[w.id] = 1; });
    village();
    var fresh = prev ? pl.filter(function (w) { return !prev[w.id]; }) : [];
    if (fresh.length) { var w = fresh[fresh.length - 1]; banner('🖼️ ' + who(w) + ' — 광장 갤러리에 새 작품!'); SFX.chime(); setTimeout(function () { if (V.t3) V.t3.focusArt(w.no, w.id); }, 900); }
  }, function () { V.home = {}; });
  $('hout').onclick = function () { if (V.t3) V.t3.exitHouse(); $('hbar').classList.add('hidden'); };
  // 입장 QR: 학생 화면 주소(+학급 코드)
  var url = pageURL('index.html', { c: V.c });
  $('qrcode').textContent = '코드 ' + V.c;
  if (window.QRCode && !VIEW_ONLY) new QRCode($('qrimg'), { text: url, width: 132, height: 132, correctLevel: QRCode.CorrectLevel.M });
  $('qr').onclick = function () { this.classList.toggle('small'); };
  $('walk').onclick = function () { if (!V.t3 || !V.t3.setMode) return; var on = V.t3.getMode() !== 'walk'; V.t3.setMode(on ? 'walk' : 'orbit'); this.classList.toggle('on', on); this.textContent = on ? '↩' : '🚶'; this.title = on ? '자동 보기로' : '둘러보기(1인칭)'; };
  $('spin').onclick = function () { if (!V.t3) return; V.t3.setAuto(!V.t3.isAuto()); this.textContent = V.t3.isAuto() ? '⏸' : '▶'; };
  $('full').onclick = function () { var d = document.documentElement; if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen().catch(function () {}); else if (document.exitFullscreen) document.exitFullscreen(); };
  if (!document.documentElement.requestFullscreen) $('full').classList.add('hidden');
  document.addEventListener('pointerdown', function () { SFX.unlock(); }, { once: true });
}

function draw(animate) {
  if (!V.meta) return;
  applySeasonTheme(V.view);
  var Z = SEASONS[V.view], items = V.items[V.view] || {};
  $('sb').textContent = Z.ico + ' ' + Z.name + (V.view === V.cur ? '' : ' (지난 계절)');
  $('cnt').textContent = Z.orn + ' ' + itemOrder(items).length + '개';
  renderTabs();
  if (webglOK() && !FORCE_2D) {
    if (V.t3) { V.t3.setSeason(V.view); V.t3.setItems(items, { animate: animate }); return; }
    if (V.loading) return;
    V.loading = import('./tree3d.js?v=' + (window.APP_V || '')).then(function (m) {
      V.loading = null; $('stage').innerHTML = '';
      V.t3 = m.createTree3D($('stage'), {
        season: V.view, auto: true, maxDpr: 1.5, onPick: pick,
        onHouse: function (no) { V.t3.enterHouse(no); $('hname').textContent = '🏠 ' + (MASK ? Number(no) + '번' : (V.roster[no] || {}).n || '') + '의 미술관'; $('hbar').classList.remove('hidden'); },
        onArt: pickArt,
        getBig: function (no, id) { return FB.get('classes/' + V.c + '/hbig/' + no + '/' + id); }
      });
      V.t3.setItems(V.items[V.view] || {}, { animate: false });
      village();
      if (V.t3.setMode) $('walk').classList.remove('hidden');
    }, function (e) { console.warn('3D 못 불러옴 → 2D', e); V.loading = null; tree2D($('stage'), V.view, items, { onPick: pick }); });
  } else tree2D($('stage'), V.view, items, { onPick: pick });
}
function village() { if (V.t3 && V.t3.setVillage) V.t3.setVillage(V.roster, V.home, { mask: MASK }); }
function banner(t) { var b = $('banner'); b.textContent = t; b.classList.add('show'); clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove('show'); }, 4200); }
function pickArt(no, id) {
  var w = ((V.home || {})[no] || {})[id]; if (!w) return;
  showFrame(V.c, V.cur, id, w, { nameMask: MASK, bigPath: 'classes/' + V.c + '/hbig/' + no + '/' + id });
}
function renderTabs() {
  var list = SEASON_KEYS.filter(function (s) { return s === V.cur || itemOrder(V.items[s] || {}).length; });
  var box = $('tabs');
  var xm = V.cur === 'winter' ? '<a class="xmlink" href="' + esc(xmasURL('tree.html', V.c)) + '">🎄 크리스마스 광장</a>' : '';
  if (list.length < 2) { box.innerHTML = xm; return; }
  box.innerHTML = list.map(function (s) { return '<button data-s="' + s + '"' + (s === V.view ? ' class="on"' : '') + '>' + SEASONS[s].ico + ' ' + SEASONS[s].name + '</button>'; }).join('') + xm;
  box.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { V.view = b.dataset.s; draw(false); }; });
}
function who(it) { return whoLabel(it, MASK); }
/** 새 사진: 배너 + 종소리 + 카메라가 그쪽으로 */
function celebrate(id) {
  var it = (V.items[V.view] || {})[id]; if (!it) return;
  var b = $('banner'); b.textContent = SEASONS[V.view].ico + ' ' + who(it) + ' — 새 작품이 걸렸어요!';
  b.classList.add('show'); clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove('show'); }, 4200);
  SFX.chime();
  setTimeout(function () { if (V.t3) V.t3.focus(id); }, 900);
}
function pick(id) {
  var it = (V.items[V.view] || {})[id]; if (!it) return;
  showFrame(V.c, V.view, id, it, { nameMask: MASK });
}
