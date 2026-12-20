/**
 * 학생 화면 (index.html) — 아이패드
 *
 * 흐름: 학급 코드 → 내 이름 고르기 → 비밀번호(처음엔 스스로 정함) → 지금 계절 3D 나무
 *   [📷 사진 올리기] [🎨 작품 올리기] → 그림 고르기(기기에서 줄임) → 한 줄 쓰기 → [🌳 나무에 걸기]
 *   → 그 계절 모양 오너먼트로 나무에 걸리고 TV에도 바로 나타난다
 *   오너먼트를 누르면 갤러리 액자로 크게(큰 그림은 이때만 불러옴). 내 것이면 한 줄 고치기·빼기
 *   지난 계절 탭: 보기만(올리기·고치기 막힘)
 *   🏠 내 집 미술관(계절과 상관없이 고정): 🎨 작품은 내 집 벽에 걸리고, [🖼️ 광장에도 전시]하면 나무 둘레 이젤에도 걸린다.
 *      3D 에서는 집을 누르면 집 안으로(친구 집도 구경), 2D·작은 기기는 액자 격자 창으로
 *
 * 이 기기에 기억하는 것: st_c(학급 코드), st_me_{코드}(내 번호), st_2d(2D로 보기)
 * 비밀번호 방식은 xmas-tree 와 같다: try → keys(처음만) → claim (규칙이 try===keys 확인)
 */
'use strict';

var S = { c: '', meta: null, roster: {}, claim: {}, items: {}, home: {}, me: '', cur: 'spring', view: 'spring', offs: [], t3: null, t3load: null, seen: {}, dayT: 0 };
var app = function () { return $('app'); };

fbReady.then(start, fbFail);

function start() {
  var c = (qs('c') || store('st_c') || '').replace(/\D/g, '');
  if (c.length === 4) openClass(c); else showCode();
}

/* ───────── 1. 학급 코드 ───────── */
function showCode(msg) {
  stopAll();
  applySeasonTheme(autoSeason());
  app().innerHTML =
    '<section class="gate card fadein">' +
    '<div class="gate-ico">' + SEASONS[autoSeason()].ico + '</div><h1>사계절 우리 반 나무</h1>' +
    '<p class="muted">선생님이 알려 준 학급 코드 4자리를 넣어 주세요.</p>' +
    '<input id="code" inputmode="numeric" maxlength="4" placeholder="예: 1234" autocomplete="off">' +
    (msg ? '<p class="err">' + esc(msg) + '</p>' : '') +
    '<button class="btn main big" id="go">들어가기</button></section>';
  $('code').focus();
  var go = function () { var v = $('code').value.replace(/\D/g, ''); if (v.length !== 4) return toast('숫자 4자리를 넣어 주세요.'); openClass(v); };
  $('go').onclick = go;
  $('code').onkeydown = function (e) { if (e.key === 'Enter') go(); };
}

function openClass(c) {
  FB.get('classes/' + c + '/meta').then(function (meta) {
    if (meta && meta.alias && meta.alias !== c && /^\d{4}$/.test(meta.alias)) { store('st_c', meta.alias); return openClass(meta.alias); }
    if (!meta) { store('st_c', null); return showCode('그런 학급 코드가 없어요. 다시 확인해 주세요.'); }
    S.c = c; store('st_c', c);
    stopAll();
    S.offs.push(FB.on('classes/' + c + '/meta', function (m) {
      S.meta = m; if (!m) return showCode('학급이 닫혔어요.');
      var was = S.cur; S.cur = seasonOf(m);
      if (S.view === was || !S.me) S.view = S.cur;   // 지금 계절을 보던 중이면 새 계절로 따라간다
      refresh();
    }));
    S.offs.push(FB.on('classes/' + c + '/roster', function (r) { S.roster = r || {}; refresh(); renderVillage(); }));
    S.offs.push(FB.on('classes/' + c + '/claim', function (cl) {
      S.claim = cl || {};
      // 다른 기기가 내 이름을 비밀번호로 다시 가져가면 이 기기는 나간다
      if (S.me && S.claim[S.me] !== FB.uid) { var was = S.me; S.me = ''; store('st_me_' + S.c, null); showNames('다른 기기에서 ' + (S.roster[was] ? S.roster[was].n : '') + ' 이름으로 들어갔어요. 이 기기에서 다시 하려면 비밀번호를 넣어 주세요.'); return; }
      refresh();
    }));
    S.offs.push(FB.on('classes/' + c + '/home', function (h) {
      S.home = h || {};
      if (S.me) { renderVillage(); renderActs(); renderMine(); }
    }, function () { S.home = {}; }));
    S.raw = {}; S.x = {};
    var onItems = function () { S.items = withXmas(S.raw, S.x); if (S.me) { drawTree(true); renderActs(); renderMine(); renderTabs(); } };
    S.offs.push(FB.on('classes/' + c + '/items', function (it) { S.raw = it || {}; onItems(); }));
    S.offs.push(FB.on('classes/' + c + '/xitems', function (x) { S.x = x || {}; onItems(); }, function () { S.x = {}; }));
    var saved = store('st_me_' + c);
    FB.get('classes/' + c + '/claim').then(function (cl) {
      if (saved && cl && cl[saved] === FB.uid) { S.me = saved; enterHome(); } else showNames();
    });
    // 자정이 지나면 계절을 다시 계산(자동 계절일 때 3월 1일 같은 날)
    clearTimeout(S.dayT);
    var now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
    S.dayT = setTimeout(function () { if (S.meta) { var was = S.cur; S.cur = seasonOf(S.meta); if (S.view === was) S.view = S.cur; refresh(); } }, next - now);
  }).catch(function (e) { showCode('연결 오류: ' + (e.code || e.message)); });
}

function stopAll() {
  if (S.t3) { try { S.t3.dispose(); } catch (e) {} S.t3 = null; }
  S.offs.forEach(function (f) { try { f(); } catch (e) {} }); S.offs = [];
}
function refresh() {
  if (S.me && $('stage')) { applySeasonTheme(S.view); renderHead(); renderTabs(); drawTree(false); renderActs(); renderMine(); }
  else if ($('names')) { renderNameList(); if ($('cname') && S.meta) $('cname').textContent = S.meta.name; }
}

/* ───────── 2. 이름 고르기 + 비밀번호 ───────── */
function showNames(msg) {
  if (S.t3) { try { S.t3.dispose(); } catch (e) {} S.t3 = null; }
  applySeasonTheme(S.cur);
  app().innerHTML =
    '<section class="gate card fadein wide">' +
    '<h2 id="cname">' + esc(S.meta ? S.meta.name : '') + '</h2><p class="muted">내 이름을 눌러 주세요.</p>' +
    (msg ? '<p class="err">' + esc(msg) + '</p>' : '') +
    '<div class="names" id="names"></div>' +
    '<button class="btn ghost sm" id="other">다른 학급 코드</button></section>';
  $('other').onclick = function () { store('st_c', null); showCode(); };
  renderNameList();
}
function renderNameList() {
  var box = $('names'); if (!box) return;
  var nos = stuNos(S.roster);
  if (!nos.length) { box.innerHTML = '<p class="muted">아직 선생님이 명단을 올리지 않았어요.</p>'; return; }
  box.innerHTML = nos.map(function (no) {
    var fresh = !S.claim[no];
    return '<button class="nm' + (fresh ? ' fresh' : '') + '" data-no="' + no + '"><small>' + Number(no) + (fresh ? ' · 처음' : '') + '</small>' + esc(S.roster[no].n) + '</button>';
  }).join('');
  box.querySelectorAll('.nm').forEach(function (b) { b.onclick = function () { askKey(b.dataset.no); }; });
}
function askKey(no, forceMode) {
  var n = S.roster[no] ? S.roster[no].n : '';
  var isNew = forceMode ? forceMode === 'new' : !S.claim[no];
  modal('<h3>' + esc(n) + (isNew ? ', 처음 왔어요! 👋' : ' 맞나요?') + '</h3>' +
    (isNew
      ? '<p class="muted">나만 아는 <b>비밀번호 4자리</b>를 정해요. 이 번호가 있어야 내 사진을 나만 고칠 수 있어요.<br>🔒 친구에게 알려 주지 마세요. 잊어버리면 선생님께 말해요.</p>' +
        '<input id="key" inputmode="numeric" maxlength="4" placeholder="새 비밀번호" autocomplete="off" class="keyin">' +
        '<input id="key2" inputmode="numeric" maxlength="4" placeholder="한 번 더" autocomplete="off" class="keyin" style="margin-top:10px">'
      : '<p class="muted">내가 정한 <b>비밀번호 4자리</b>를 넣어 주세요.</p>' +
        '<input id="key" inputmode="numeric" maxlength="4" placeholder="비밀번호" autocomplete="off" class="keyin">') +
    '<p class="err hidden" id="kerr"></p>' +
    (isNew ? '' : '<p class="hint">내 이름인데 처음 들어오는 거라면 선생님께 말해 주세요. (누가 내 이름으로 먼저 정했을 수 있어요)</p>') +
    '<div class="row end"><button class="btn ghost" data-close>취소</button><button class="btn main" id="kok">' + (isNew ? '정하고 들어가기' : '확인') + '</button></div>');
  setTimeout(function () { $('key').focus(); }, 50);
  var P = 'classes/' + S.c + '/';
  var ok = function () {
    var k = $('key').value.replace(/\D/g, '');
    if (k.length !== 4) return showErr('숫자 4자리를 넣어 주세요.');
    if (isNew && $('key2').value.replace(/\D/g, '') !== k) { $('key2').value = ''; return showErr('두 번 넣은 번호가 달라요. 다시 넣어 주세요.'); }
    if (isNew && /^(\d)\1{3}$|^(0123|1234|2345|3456|4567|5678|6789|9876|4321)$/.test(k)) return showErr('너무 쉬운 번호예요. 친구가 맞히기 어려운 번호로 정해 주세요.');
    $('kok').disabled = true;
    // 순서가 중요: try → keys(처음만) → claim. 한 번에 묶으면 규칙이 옛 값으로 비교해서 거절된다
    FB.set(P + 'try/' + FB.uid, k)
      .then(function () {
        if (!isNew) return;
        return FB.set(P + 'keys/' + no, k).catch(function () {
          // 이미 있다 = 지난번에 정하다 끊겼거나 다른 기기가 먼저 정함 → 같은 번호면 claim 이 된다
          return FB.set(P + 'claim/' + no, FB.uid).then(function () { return 'DONE'; }, function () { throw Object.assign(new Error('TAKEN'), { code: 'TAKEN' }); });
        });
      })
      .then(function (r) { if (r !== 'DONE') return FB.set(P + 'claim/' + no, FB.uid); })
      .then(function () { S.me = no; store('st_me_' + S.c, no); closeModal(); enterHome(); toast((isNew ? '비밀번호를 정했어요! ' : '') + '반가워요, ' + n + '! ' + SEASONS[S.cur].ico); })
      .catch(function (e) {
        $('kok').disabled = false;
        if (e && e.code === 'TAKEN') { closeModal(); askKey(no, 'enter'); return toast('이 이름은 이미 비밀번호가 정해져 있어요. 내가 정한 적이 없다면 선생님께 [초기화]를 부탁하세요.', 6000); }
        $('key').value = ''; if ($('key2')) $('key2').value = '';
        showErr(isNew ? '정하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.' : '비밀번호가 맞지 않아요. 처음 들어왔거나 잊어버렸다면 선생님께 [초기화]를 부탁하세요.');
      });
  };
  function showErr(m) { var e = $('kerr'); e.textContent = m; e.classList.remove('hidden'); var el = $('key'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  $('kok').onclick = ok;
  ['key', 'key2'].forEach(function (id) { if ($(id)) $(id).onkeydown = function (e) { if (e.key === 'Enter') ok(); }; });
}

/* ───────── 3. 나무 화면 ───────── */
function myName() { return S.roster[S.me] ? S.roster[S.me].n : ''; }
function isOpen() { return S.meta && S.meta.open === true && S.meta.locked !== true; }
function hlim() { var L = S.meta && S.meta.hlim; return typeof L === 'number' ? L : HLIM_DEFAULT; }
function lim() { var L = S.meta && S.meta.lim; return typeof L === 'number' ? L : LIM_DEFAULT; }
function seasonItems(s) { return (S.items && S.items[s]) || {}; }
function myIds(s) { var it = seasonItems(s); return itemOrder(it, { all: true }).filter(function (id) { return it[id].no === S.me && !it[id].xm; }); }  // 크리스마스 작품은 크리스마스 화면에서 고친다
function canEdit() { return S.view === S.cur && isOpen(); }
function want3D() { return webglOK() && store('st_2d') !== true && !/[?&]2d=1/.test(location.search); }

function enterHome() {
  S.view = S.cur;
  applySeasonTheme(S.view);
  app().innerHTML =
    '<header class="shead"><span class="sbadge" id="sb"></span><b class="cn" id="cn"></b><span class="me" id="meName"></span>' +
    '<button class="btn ghost sm hidden" id="walk">🚶 둘러보기</button><button class="btn ghost sm" id="mode"></button><button class="btn ghost sm" id="out">나가기</button></header>' +
    '<nav class="stabs" id="stabs"></nav>' +
    '<div class="stage" id="stage"><div class="stage-msg">나무를 심는 중…</div></div>' +
    '<p class="tip" id="tip"></p>' +
    '<section class="acts" id="acts"></section>' +
    '<section class="card mine" id="mine"></section>';
  $('out').onclick = async function () { if (!await AK.confirm('이 기기에서 나갈까요? 다음에 비밀번호로 다시 들어와요.')) return; store('st_me_' + S.c, null); S.me = ''; showNames(); };
  // 🚶 둘러보기(1인칭): 3D 나무가 생긴 뒤에만 보임. 다시 누르면 돌려 보기로
  $('walk').onclick = function () { if (!S.t3 || !S.t3.setMode) return; var on = S.t3.getMode() !== 'walk'; S.t3.setMode(on ? 'walk' : 'orbit'); this.textContent = on ? '↩ 돌려 보기' : '🚶 둘러보기'; var st = $('stage'); if (on && st && st.scrollIntoView) st.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  $('mode').onclick = function () { $('walk').classList.add('hidden'); $('walk').textContent = '🚶 둘러보기'; store('st_2d', want3D() ? true : null); if (S.t3) { S.t3.dispose(); S.t3 = null; } $('stage').innerHTML = ''; drawTree(false); renderHead(); };
  S.seen = {};
  renderHead(); renderTabs(); drawTree(false); renderActs(); renderMine();
}
function renderHead() {
  if (!$('sb')) return;
  var Z = SEASONS[S.view];
  $('sb').textContent = Z.ico + ' ' + Z.name + ' 나무' + (S.view === S.cur ? '' : ' (지난 계절)');
  $('cn').textContent = S.meta ? S.meta.name : '';
  $('meName').textContent = Number(S.me) + '번 ' + myName();
  $('mode').textContent = want3D() ? '📋 2D로 보기' : '🧊 3D로 보기';
  $('tip').textContent = want3D() ? '👆 끌어서 나무를 돌려 보고, 두 손가락으로 크게 볼 수 있어요. 사진을 누르면 크게 보여요.' : '👆 사진을 누르면 크게 보여요.';
  if (!webglOK()) $('mode').classList.add('hidden');
}
/** 계절 탭: 지금 계절 + 사진이 있는 지난 계절(봄→겨울 순) */
function renderTabs() {
  var box = $('stabs'); if (!box) return;
  var list = SEASON_KEYS.filter(function (s) { return s === S.cur || Object.keys(seasonItems(s)).length; });
  if (list.length < 2) { box.innerHTML = ''; box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  box.innerHTML = list.map(function (s) {
    var Z = SEASONS[s], n = itemOrder(seasonItems(s)).length;
    return '<button data-s="' + s + '"' + (s === S.view ? ' class="on"' : '') + '>' + Z.ico + ' ' + Z.name + (s === S.cur ? ' · 지금' : '') + ' <small>' + n + '</small></button>';
  }).join('');
  box.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { S.view = b.dataset.s; refresh(); }; });
}

/** 나무 그리기: 3D(되면) 또는 2D. animate = 새로 온 사진을 떨어뜨리며 걸기 */
function drawTree(animate) {
  var st = $('stage'); if (!st) return;
  var items = seasonItems(S.view);
  // 처음 보는 사진만 떨어뜨린다(화면을 다시 그릴 때 전부 떨어지지 않게)
  var fresh = Object.keys(items).filter(function (id) { return !S.seen[id]; });
  Object.keys(items).forEach(function (id) { S.seen[id] = 1; });
  if (want3D()) {
    if (S.t3) { S.t3.setSeason(S.view); S.t3.setItems(items, { animate: animate && fresh.length > 0 }); return; }
    if (S.t3load) return;
    S.t3load = import('./tree3d.js?v=' + (window.APP_V || '')).then(function (m) {
      S.t3load = null; if (!$('stage') || !want3D()) return;
      st.innerHTML = '';
      try {
        S.t3 = m.createTree3D(st, {
          season: S.view, onPick: pick,
          onHouse: function (no) { goHouse(no); },
          onArt: function (no, id) { pickArt(no, id); },
          getBig: function (no, id) { return FB.get('classes/' + S.c + '/hbig/' + no + '/' + id); }
        });
      }
      catch (e) { console.warn('3D 실패 → 2D', e); store('st_2d', true); drawTree(false); renderHead(); return; }
      S.t3.setItems(seasonItems(S.view), { animate: false });
      renderVillage();
      if (S.t3.setMode && $('walk')) $('walk').classList.remove('hidden');
    }, function (e) { S.t3load = null; console.warn('3D 못 불러옴 → 2D', e); store('st_2d', true); drawTree(false); renderHead(); });
  } else {
    tree2D(st, S.view, items, { onPick: pick, mine: S.me });
  }
}
function renderActs() {
  var box = $('acts'); if (!box) return;
  if (S.view !== S.cur) { box.innerHTML = '<p class="hint">🍂 지난 계절 나무예요. 보기만 할 수 있어요. <button class="btn sm soft" id="toNow">' + SEASONS[S.cur].ico + ' 지금 계절로</button></p>' + visitBtns(); $('toNow').onclick = function () { S.view = S.cur; refresh(); }; wireVisit(); return; }
  var n = myIds(S.cur).length, L = lim(), Z = SEASONS[S.cur];
  if (!isOpen()) { box.innerHTML = '<p class="hint">' + (S.meta && S.meta.locked ? '🔒 지금은 감상 시간이에요. 나무를 구경해 보세요.' : '⏸ 선생님이 올리기를 잠시 닫았어요.') + '</p>' + visitBtns(); wireVisit(); return; }
  var hn = homeWorks(S.home, S.me, true).length;
  box.innerHTML = '<button class="btn soft big" id="addP">📷 사진 → ' + Z.ico + ' 나무</button><button class="btn big art" id="addA">🎨 작품 → 🏠 내 집</button>' +
    '<span class="cnt">' + Z.orn + ' <b>' + n + '</b>/' + L + ' · 🏠 <b>' + hn + '</b>/' + hlim() + '</span>';
  $('addP').onclick = function () { compose('photo'); };
  $('addA').onclick = function () { composeArt(); };
  box.insertAdjacentHTML('beforeend', visitBtns()); wireVisit();
}
function renderMine() {
  var box = $('mine'); if (!box) return;
  var it = seasonItems(S.view), ids = myIds(S.view);
  box.innerHTML = '<h2>🗂️ 내가 건 ' + SEASONS[S.view].orn + ' <small class="muted">' + ids.length + '개</small></h2>' +
    (ids.length ? '<div class="mgrid">' + ids.map(function (id) {
      return '<button class="mi' + (it[id].hid ? ' hid' : '') + '" data-id="' + esc(id) + '"><img alt="" data-th="' + esc(id) + '"><span>' + esc(it[id].cap || '') + '</span>' + (it[id].hid ? '<em>선생님이 숨겼어요</em>' : '') + '</button>';
    }).join('') + '</div>' : '<p class="muted">아직 없어요. ' + (S.view === S.cur ? '위의 단추로 첫 사진을 걸어 보세요!' : '') + '</p>');
  box.querySelectorAll('img[data-th]').forEach(function (im) { var id = im.dataset.th; ornDataURL(S.view, it[id].th).then(function (u) { im.src = u; }); });
  box.querySelectorAll('.mi').forEach(function (b) { b.onclick = function () { pick(b.dataset.id); if (S.t3) S.t3.focus(b.dataset.id); }; });
  // 🏠 내 집 작품 (계절과 상관없이)
  var hw = homeWorks(S.home, S.me, true);
  box.insertAdjacentHTML('beforeend', '<h2 style="margin-top:18px">🏠 내 집 미술관 <small class="muted">' + hw.length + ' / ' + hlim() + '</small></h2>' +
    galleryHTML(hw, { badge: true, empty: '아직 없어요. [🎨 작품 → 🏠 내 집]으로 첫 작품을 걸어 보세요!' }));
  box.querySelectorAll('.gfr').forEach(function (b) { b.onclick = function () { pickArt(b.dataset.no, b.dataset.id); }; });
  hw.forEach(function (w) { if (w.hid) { var b = box.querySelector('.gfr[data-id="' + w.id + '"] b'); if (b) b.textContent = '선생님이 숨겼어요'; } });
}

/** 오너먼트를 눌렀을 때: 갤러리 액자로 크게 (내 것이면 한 줄 고치기·빼기) */
function pick(id) {
  var s = S.view, it = seasonItems(s)[id]; if (!it) return;
  var mine = it.no === S.me && it.uid === FB.uid && !it.xm;
  var acts = it.xm ? '<p class="hint">🎄 크리스마스 마을에서 건 작품이에요. 고치려면 크리스마스 마을로 가요.</p>' : mine && canEdit()
    ? '<div class="row end" style="margin-top:14px"><button class="btn ghost" id="ecap">✏️ 한 줄 고치기</button><button class="btn danger" id="edel">🗑 빼기</button></div>'
    : mine && S.view !== S.cur ? '<p class="hint">지난 계절 사진은 고칠 수 없어요.</p>' : '';
  showFrame(S.c, s, id, it, {
    actions: acts,
    bind: function () {
      if ($('ecap')) $('ecap').onclick = async function () {
        var v = await AK.prompt('한 줄 소개 (40자까지)', it.cap || ''); if (v == null) return;
        v = v.trim().slice(0, 40);
        FB.set('classes/' + S.c + '/items/' + s + '/' + id + '/cap', v || null).then(function () { toast('고쳤어요!'); closeModal(); }, function () { toast('고치지 못했어요. 올리기가 닫혔는지 확인해 주세요.'); });
      };
      if ($('edel')) $('edel').onclick = async function () {
        if (!await AK.confirm('이 사진을 나무에서 뺄까요?')) return;
        var up = {}; up['items/' + s + '/' + id] = null; up['big/' + s + '/' + id] = null;
        FB.update('classes/' + S.c, up).then(function () { toast('뺐어요.'); closeModal(); }, function () { toast('빼지 못했어요. 다시 눌러 주세요.'); });
      };
    }
  });
}

/* ───────── 🏠 마을 · 집 미술관 · 🖼️ 광장 갤러리 ───────── */
function renderVillage() { if (S.t3 && S.t3.setVillage) S.t3.setVillage(S.roster, S.home, { me: S.me }); }
function visitBtns() {
  return '<span class="visit">' + (S.cur === 'winter' ? '<a class="btn ghost" href="' + esc(xmasURL('index.html', S.c)) + '">🎄 크리스마스 마을</a>' : '') + '<button class="btn ghost" id="vMy">🏠 내 집 미술관</button><button class="btn ghost" id="vPlaza">🖼️ 광장 갤러리 <small>' + plazaWorks(S.home).length + '</small></button><button class="btn ghost" id="vFriends">🏘️ 친구 집 구경</button></span>';
}
function wireVisit() {
  if ($('vMy')) $('vMy').onclick = function () { goHouse(S.me); };
  if ($('vPlaza')) $('vPlaza').onclick = showPlaza;
  if ($('vFriends')) $('vFriends').onclick = function () {
    modal('<h3>🏘️ 친구 집 구경</h3><div class="names">' + stuNos(S.roster).map(function (no) {
      var n = homeWorks(S.home, no).length;
      return '<button class="nm" data-h="' + no + '"><small>' + Number(no) + (no === S.me ? ' · 나' : '') + '</small>' + esc(S.roster[no].n) + '<small>🖼️ ' + n + '</small></button>';
    }).join('') + '</div>');
    document.querySelectorAll('[data-h]').forEach(function (b) { b.onclick = function () { closeModal(); goHouse(b.dataset.h); }; });
  };
}
/** 집 들어가기: 3D 면 집 안 미술관으로, 아니면 액자 격자 창 */
function goHouse(no) {
  if (!S.roster[no]) return;
  if (S.t3 && S.t3.enterHouse) {
    S.t3.enterHouse(no); houseBar(no);
    var st = $('stage'); if (st && st.scrollIntoView) st.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  var w = homeWorks(S.home, no);
  modal('<h3>🏠 ' + esc(S.roster[no].n) + '의 미술관</h3>' + galleryHTML(w, { badge: true, empty: '아직 걸린 작품이 없어요.' }) +
    (no === S.me && isOpen() ? '<div class="row end" style="margin-top:14px"><button class="btn art main" id="hAdd">🎨 작품 걸기</button></div>' : ''), 'framesheet');
  document.querySelectorAll('.modal .gfr').forEach(function (b) { b.onclick = function () { pickArt(b.dataset.no, b.dataset.id); }; });
  if ($('hAdd')) $('hAdd').onclick = composeArt;
}
/** 3D 집 안: 위에 '○○의 미술관 · 🚪 밖으로' 띠 */
function houseBar(no) {
  var st = $('stage'); if (!st) return;
  var old = $('hbar'); if (old) old.remove();
  var bar = document.createElement('div'); bar.id = 'hbar'; bar.className = 'hbar';
  bar.innerHTML = '<b>🏠 ' + esc(S.roster[no] ? S.roster[no].n : '') + '의 미술관</b>' +
    (no === S.me && isOpen() ? '<button class="btn sm main" id="hbAdd">🎨 작품 걸기</button>' : '') + '<button class="btn sm" id="hbOut">🚪 밖으로</button>';
  st.appendChild(bar);
  $('hbOut').onclick = function () { if (S.t3) S.t3.exitHouse(); bar.remove(); };
  if ($('hbAdd')) $('hbAdd').onclick = composeArt;
}
function showPlaza() {
  var w = plazaWorks(S.home);
  modal('<h3>🖼️ 광장 갤러리 <small class="muted">' + w.length + '점</small></h3><p class="muted small">친구들이 함께 보고 싶어서 광장에 내놓은 작품이에요. 3D 화면에서는 나무 둘레 이젤에 걸려 있어요.</p>' +
    galleryHTML(w, { who: true, empty: '아직 광장에 나온 작품이 없어요.' }), 'framesheet');
  document.querySelectorAll('.modal .gfr').forEach(function (b) { b.onclick = function () { pickArt(b.dataset.no, b.dataset.id); }; });
}
/** 집 작품을 크게: 내 것이면 광장에 전시/내리기 · 한 줄 고치기 · 빼기 */
function pickArt(no, id) {
  var w = ((S.home || {})[no] || {})[id]; if (!w) return;
  var mine = no === S.me && w.uid === FB.uid, ok = mine && isOpen() && !w.hid;
  var acts = ok ? '<div class="row end" style="margin-top:14px"><button class="btn ' + (w.plaza ? 'ghost' : 'soft') + '" id="aPl">' + (w.plaza ? '🖼️ 광장에서 내리기' : '🖼️ 광장에도 전시') + '</button>' +
    '<button class="btn ghost" id="aCap">✏️ 한 줄 고치기</button><button class="btn danger" id="aDel">🗑 빼기</button></div>' : '';
  showFrame(S.c, S.cur, id, w, {
    bigPath: 'classes/' + S.c + '/hbig/' + no + '/' + id, actions: acts,
    bind: function () {
      var P = 'classes/' + S.c + '/home/' + no + '/' + id;
      if ($('aPl')) $('aPl').onclick = function () {
        FB.set(P + '/plaza', w.plaza ? null : true).then(function () { toast(w.plaza ? '광장에서 내렸어요. 내 집에는 그대로 있어요.' : '🖼️ 광장 이젤에 걸었어요!'); closeModal(); if (!w.plaza && S.t3) { S.t3.exitHouse(); var b = $('hbar'); if (b) b.remove(); setTimeout(function () { S.t3.focusArt(no, id); }, 400); } }, function () { toast('바꾸지 못했어요.'); });
      };
      if ($('aCap')) $('aCap').onclick = async function () {
        var v = await AK.prompt('한 줄 소개 (40자까지)', w.cap || ''); if (v == null) return;
        FB.set(P + '/cap', v.trim().slice(0, 40) || null).then(function () { toast('고쳤어요!'); closeModal(); }, function () { toast('고치지 못했어요.'); });
      };
      if ($('aDel')) $('aDel').onclick = async function () {
        if (!await AK.confirm('이 작품을 내 집에서 뺄까요? (광장에서도 빠져요)')) return;
        var up = {}; up['home/' + no + '/' + id] = null; up['hbig/' + no + '/' + id] = null;
        FB.update('classes/' + S.c, up).then(function () { toast('뺐어요.'); closeModal(); }, function () { toast('빼지 못했어요.'); });
      };
    }
  });
}
/** 🎨 작품 → 내 집 미술관 (계절과 상관없이). '광장에도 전시'를 고르면 이젤에도 */
function composeArt() {
  if (!isOpen()) return toast('지금은 올릴 수 없어요.');
  if (homeWorks(S.home, S.me, true).length >= hlim()) return toast('내 집에는 ' + hlim() + '점까지 걸 수 있어요. 하나를 빼고 다시 올려 주세요.', 4500);
  closeModal();
  modal('<h3>🎨 내 집 미술관에 작품 걸기</h3>' +
    '<p class="hint">키노트에서 그린 그림은 <b>공유(⬆️) → 내보내기 → 이미지 → PNG</b>로 사진 앱에 저장한 뒤 골라요. 내 집 벽에 액자로 걸려요.</p>' +
    '<label class="pickfile"><input type="file" id="file" accept="image/*"><span>🖼️ 그림 고르기</span></label>' +
    '<div class="prev hidden" id="prev"><img id="pimg" alt="" style="width:120px;height:120px;object-fit:cover;border:6px solid #fff;outline:6px solid #8d6e63"><div class="pinfo" id="pinfo"></div></div>' +
    '<input id="cap" maxlength="40" placeholder="작품 제목 (예: 바다 친구 돌고래)" autocomplete="off">' +
    '<label class="tog2"><input type="checkbox" id="toPlaza"> 🖼️ <b>광장 갤러리에도 전시</b> <small>친구들과 함께 봐요 (나중에 바꿀 수 있어요)</small></label>' +
    '<div class="row end" style="margin-top:14px"><button class="btn ghost" data-close>취소</button><button class="btn main" id="hang" disabled>🏠 내 집에 걸기</button></div>');
  var got = null;
  $('file').onchange = function () {
    var f = this.files && this.files[0]; if (!f) return;
    $('hang').disabled = true; $('pinfo').textContent = '그림을 줄이는 중…'; $('prev').classList.remove('hidden');
    shrinkPhoto(f).then(function (r) {
      got = r; $('pimg').src = r.th;
      $('pinfo').innerHTML = '좋아요!<br><small class="muted">저장 크기 약 ' + Math.round((r.big.length + r.th.length) * 0.75 / 1024) + 'KB</small>';
      $('hang').disabled = false;
    }).catch(function () { got = null; $('pinfo').textContent = '이 그림은 열 수 없어요. 다른 그림을 골라 주세요.'; });
  };
  $('hang').onclick = function () {
    if (!got) return;
    $('hang').disabled = true; $('hang').textContent = '거는 중…';
    var id = newId(), cap = $('cap').value.trim().slice(0, 40), pl = $('toPlaza').checked;
    var it = { no: S.me, n: myName(), uid: FB.uid, th: got.th, at: Date.now(), w: got.w, h: got.h };
    if (cap) it.cap = cap; if (pl) it.plaza = true;
    var up = {}; up['home/' + S.me + '/' + id] = it; up['hbig/' + S.me + '/' + id] = got.big;
    FB.update('classes/' + S.c, up).then(function () {
      closeModal(); SFX.unlock(); SFX.chime(); toast(pl ? '🏠 내 집과 🖼️ 광장에 걸었어요!' : '🏠 내 집 미술관에 걸었어요!');
      if (S.t3) { if (pl) { S.t3.exitHouse(); var b = $('hbar'); if (b) b.remove(); setTimeout(function () { S.t3.focusArt(S.me, id); }, 500); } else { goHouse(S.me); } }
    }, function (e) {
      $('hang').disabled = false; $('hang').textContent = '🏠 내 집에 걸기';
      toast('걸지 못했어요 (' + (e.code || e.message) + '). 올리기가 닫혔거나 인터넷이 끊겼을 수 있어요.', 5000);
    });
  };
}

/* ───────── 4. 사진·작품 올리기 ───────── */
function compose(k) {
  var s = S.cur, Z = SEASONS[s];
  if (!isOpen()) return toast('지금은 올릴 수 없어요.');
  if (myIds(s).length >= lim()) return toast('이번 계절에는 ' + lim() + '개까지 걸 수 있어요. 하나를 빼고 다시 올려 주세요.', 4500);
  var art = k === 'art';
  modal('<h3>' + (art ? '🎨 작품 올리기' : '📷 사진 올리기') + '</h3>' +
    (art ? '<p class="hint">키노트에서 그린 그림은 <b>공유(⬆️) → 내보내기 → 이미지 → PNG</b>로 사진 앱에 저장한 뒤 골라요.</p>'
      : '<p class="hint">친구 얼굴이 나온 사진은 그 친구에게 먼저 물어보고 올려요. 🤝</p>') +
    '<label class="pickfile"><input type="file" id="file" accept="image/*"><span>🖼️ 그림 고르기</span></label>' +
    (art ? '' : '<div class="ytrow"><span>또는 🎬</span><input id="ytu" inputmode="url" autocomplete="off" placeholder="유튜브 영상 주소 붙여 넣기"></div>') +
    '<div class="prev hidden" id="prev"><canvas id="pc" width="284" height="284"></canvas><div class="pinfo" id="pinfo"></div></div>' +
    '<input id="cap" maxlength="40" placeholder="한 줄 소개 (예: 운동회 이어달리기!)" autocomplete="off">' +
    '<div class="row end" style="margin-top:14px"><button class="btn ghost" data-close>취소</button><button class="btn main" id="hang" disabled>' + Z.ico + ' 나무에 걸기</button></div>');
  var got = null;
  $('file').onchange = function () {
    var f = this.files && this.files[0]; if (!f) return;
    if (!/^image\//.test(f.type || 'image/')) return toast('그림 파일을 골라 주세요.');
    $('hang').disabled = true; $('pinfo').textContent = '그림을 줄이는 중…'; $('prev').classList.remove('hidden');
    shrinkPhoto(f).then(function (r) {
      got = r;
      return loadImage(r.th).then(function (im) {
        var c = $('pc'); if (!c) return; var x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(ornCanvas(s, im), 0, 0);
        $('pinfo').innerHTML = '그림 모양 그대로 걸려요.<br><small class="muted">저장 크기 약 ' + Math.round((r.big.length + r.th.length) * 0.75 / 1024) + 'KB</small>';
        $('hang').disabled = false;
      });
    }).catch(function () { got = null; $('pinfo').textContent = '이 그림은 열 수 없어요. 다른 그림을 골라 주세요.'; });
    if ($('ytu')) $('ytu').value = '';
  };
  // 🎬 유튜브 주소 → 영상 번호만 저장, 나무에는 ▶ 썸네일(영상 파일은 올리지 않음)
  var ytT = 0;
  if ($('ytu')) $('ytu').oninput = function () {
    clearTimeout(ytT); var v = this.value;
    ytT = setTimeout(function () {
      var id = parseYT(v); got = null; $('hang').disabled = true;
      if (!v.trim()) { $('prev').classList.add('hidden'); return; }
      $('prev').classList.remove('hidden');
      if (!id) { $('pinfo').textContent = '유튜브 영상 주소가 아니에요. 영상 페이지의 [공유] → [복사]로 받은 주소를 붙여 넣어 주세요.'; return; }
      $('pinfo').textContent = '영상 그림을 가져오는 중…';
      ytThumb(id).then(function (r) {
        if (parseYT($('ytu') ? $('ytu').value : '') !== id) return;   // 그사이 주소가 바뀜
        got = { th: r.th, yt: id, w: 480, h: 360 };
        return loadImage(r.th).then(function (im) {
          var c = $('pc'); if (!c) return; var x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(ornCanvas(s, im), 0, 0);
          $('pinfo').innerHTML = '🎬 영상이 나무에 걸려요.<br><small class="muted">누르면 크게 재생돼요' + (r.ok ? '' : ' (영상 그림을 못 받아 빨간 카드로 걸려요)') + '</small>';
          $('hang').disabled = false;
        });
      });
    }, 350);
  };
  $('hang').onclick = function () {
    if (!got) return;
    if (myIds(s).length >= lim()) return toast('이번 계절에는 ' + lim() + '개까지예요.');
    $('hang').disabled = true; $('hang').textContent = '거는 중…';
    var id = newId(), cap = $('cap').value.trim().slice(0, 40), it = { no: S.me, n: myName(), uid: FB.uid, k: k, th: got.th, at: Date.now(), w: got.w, h: got.h };
    if (cap) it.cap = cap;
    if (got.yt) it.yt = got.yt;
    // 썸네일(items)과 큰 그림(big)을 한 번에 — 규칙이 big 주인을 '새' items 로 확인한다 (영상은 큰 그림 없음)
    var up = {}; up['items/' + s + '/' + id] = it; if (got.big) up['big/' + s + '/' + id] = got.big;
    FB.update('classes/' + S.c, up).then(function () {
      closeModal(); SFX.unlock(); SFX.chime(); toast(Z.ico + ' 나무에 걸었어요!');
      setTimeout(function () { if (S.t3) S.t3.focus(id); }, 300);
    }, function (e) {
      $('hang').disabled = false; $('hang').textContent = Z.ico + ' 나무에 걸기';
      toast('걸지 못했어요 (' + (e.code || e.message) + '). 올리기가 닫혔거나 인터넷이 끊겼을 수 있어요.', 5000);
    });
  };
}
