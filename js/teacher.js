/**
 * 교사 화면 (teacher.html)
 *
 *  - 교사 비밀번호: hosts/{내 uid}에 입력값을 쓰고, 규칙이 secret/pin과 같으면 '교사'로 인정(xmas-tree·골든벨과 같은 방식)
 *  - 학급 만들기(코드 4자리 · 학년도) · 명단 · 학생 비밀번호 상태·초기화(비밀번호는 학생이 스스로 정함)
 *  - 🖼️ 사진 관리: 계절별로 숨기기·빼기(큰 그림까지 함께 지움)
 *  - ⚙️ 계절·설정: 계절(자동/고정) · 올리기 열기 · 감상 모드 · 계절마다 개수 · 주소·QR · 🛡️ 보안 규칙 카드 · 학급 지우기
 */
'use strict';

var T = { classes: {}, c: '', meta: null, roster: {}, claim: {}, items: {}, home: {}, tab: 'roster', ps: '', offs: [] };
var main = function () { return $('main'); };

/* 🛡️ 보안 규칙 도우미 (js/rules-card.js): 최신인지 확인 + 규칙 복사 + Firebase 규칙 화면 바로가기.
   규칙을 바꾸면 RULES_VER 와 database.rules.json 의 _rv 를 함께 올린다 */
var RULES_VER = 'r20261220a';
function rulesCard(el) { if (window.RulesCard && window.FB) RulesCard.mount({ ver: RULES_VER, projectId: FB.projectId, dbURL: FB.dbURL, card: el || null, get: function (p) { return FB.get(p); } }); }
fbReady.then(function () { rulesCard(null); boot(); }, fbFail);

function boot() {
  applySeasonTheme(autoSeason());
  FB.get('classList').then(function (v) { T.classes = v || {}; home(); }, function () { login(); });
}

/* ───────── 로그인 ───────── */
function login(msg) {
  main().innerHTML = '<section class="card login fadein"><div class="big-ico">🌳</div><h1>선생님 화면</h1>' +
    '<p class="muted">교사 비밀번호를 넣어 주세요.</p>' + (msg ? '<p class="err">' + esc(msg) + '</p>' : '') +
    '<input id="pin" type="password" placeholder="비밀번호 (4자 이상)" autocomplete="current-password">' +
    '<div class="row"><button class="btn main big" id="in">들어가기</button><button class="btn ghost" id="first">처음 비밀번호 정하기</button></div>' +
    '<p class="hint">이 Firebase를 처음 쓰면 [처음 비밀번호 정하기]를 눌러요. 잊어버리면 Firebase 콘솔 → Realtime Database → 데이터에서 <code>secret</code>을 지우고 다시 정해요.</p></section>';
  var go = function () {
    var p = $('pin').value.trim(); if (p.length < 4) return toast('4자 이상 넣어 주세요.');
    FB.set('hosts/' + FB.uid, p).then(function () { return FB.get('classList'); })
      .then(function (v) { T.classes = v || {}; home(); }, function () { login('비밀번호가 맞지 않아요.'); });
  };
  $('in').onclick = go; $('pin').onkeydown = function (e) { if (e.key === 'Enter') go(); };
  $('first').onclick = function () {
    var p = $('pin').value.trim(); if (p.length < 4) return toast('정할 비밀번호를 4자 이상 넣어 주세요.');
    FB.set('hosts/' + FB.uid, p).then(function () { return FB.set('secret/pin', p); })
      .then(function () { toast('비밀번호를 정했어요!'); return FB.get('classList'); })
      .then(function (v) { T.classes = v || {}; home(); }, function () { login('이미 비밀번호가 정해져 있어요. 그 비밀번호로 들어가 주세요.'); });
  };
}

/* ───────── 학급 목록 ───────── */
function schoolYear(d) { d = d || new Date(); return d.getMonth() + 1 >= 3 ? d.getFullYear() : d.getFullYear() - 1; }
function home() {
  stop();
  var ids = Object.keys(T.classes).sort(function (a, b) { return (T.classes[b].created || 0) - (T.classes[a].created || 0); });
  main().innerHTML = '<header class="thead"><h1>🌳 사계절 우리 반 나무 <small>선생님 화면</small></h1></header>' +
    '<div id="rcHome"></div>' +
    '<section class="card"><h2>학급 만들기</h2><div class="row"><input id="cname" placeholder="예: 5학년 1반" maxlength="30" style="flex:2">' +
    '<input id="cyear" type="number" min="2020" max="2100" value="' + schoolYear() + '" style="flex:1;max-width:140px" aria-label="학년도"><button class="btn main" id="mk">만들기</button></div>' +
    '<p class="muted small">학년도마다 새 학급을 만들어요. 지난 학급은 지우지 않으면 그대로 앨범으로 남아요.</p></section>' +
    '<section class="card"><h2>내 학급</h2><div class="clist">' + (ids.length ? ids.map(function (c) {
      return '<button class="cl" data-c="' + c + '"><b>' + esc(T.classes[c].name) + '</b><span>' + (T.classes[c].y ? T.classes[c].y + '학년도 · ' : '') + '코드 ' + c + '</span></button>';
    }).join('') : '<p class="muted">아직 없어요. 위에서 학급을 만들어 주세요.</p>') + '</div></section>';
  $('mk').onclick = makeClass;
  main().querySelectorAll('.cl').forEach(function (b) { b.onclick = function () { openClass(b.dataset.c); }; });
}
function makeClass() {
  var name = $('cname').value.trim(), y = Number($('cyear').value) || schoolYear();
  if (!name) return toast('학급 이름을 넣어 주세요.');
  var code; for (var i = 0; i < 50; i++) { code = String(1000 + Math.floor(Math.random() * 9000)); if (!T.classes[code]) break; }
  var now = Date.now(), up = {};
  up['classes/' + code + '/meta'] = { name: name, y: y, season: 'auto', open: true, locked: false, lim: LIM_DEFAULT, created: now };
  up['classList/' + code] = { name: name, y: y, created: now };
  FB.update('', up).then(function () { T.classes[code] = { name: name, y: y, created: now }; toast('학급을 만들었어요! 명단을 올려 주세요.'); T.tab = 'roster'; openClass(code); }, function (e) { toast('만들지 못했어요: ' + (e.code || e.message)); });
}

/* ───────── 학급 화면 ───────── */
function stop() { T.offs.forEach(function (f) { try { f(); } catch (e) {} }); T.offs = []; }
function openClass(c) {
  stop(); T.c = c;
  main().innerHTML = '<header class="thead"><button class="btn ghost sm" id="back">← 학급 목록</button><h1 id="ctitle"></h1><span class="sbadge" id="sb"></span><a class="btn ghost sm" href="' + esc(xmasURL('teacher.html', c)) + '">🎄 크리스마스</a>' +
    /* 🏘️ 형제 앱 '크리스마스 우리 마을'(저장소 myvillage — 같은 Firebase·같은 학급). 그쪽 선생님 화면을 새 창으로 열고 지금 학급 코드를 넘긴다 */
    '<a class="btn ghost sm" href="' + esc(location.origin + '/myvillage/teacher.html?c=' + c) + '" target="_blank" rel="noopener">🏘️ 우리 마을</a></header>' +
    '<nav class="ttabs">' +
    [['roster', '👥 명단·비밀번호'], ['items', '🖼️ 사진 관리'], ['set', '⚙️ 계절·설정']].map(function (t) {
      return '<button data-t="' + t[0] + '"' + (T.tab === t[0] ? ' class="on"' : '') + '>' + t[1] + '<span class="badge hidden" id="b_' + t[0] + '"></span></button>';
    }).join('') + '</nav><section id="pane"></section>';
  $('back').onclick = function () { FB.get('classList').then(function (v) { T.classes = v || {}; home(); }); };
  main().querySelectorAll('.ttabs button').forEach(function (b) { b.onclick = function () { T.tab = b.dataset.t; main().querySelectorAll('.ttabs button').forEach(function (x) { x.classList.toggle('on', x === b); }); render(); }; });
  var P = 'classes/' + c + '/';
  T.offs.push(FB.on(P + 'meta', function (v) {
    T.meta = v; if (!v) return home();
    var s = seasonOf(v); applySeasonTheme(s);
    $('ctitle').innerHTML = esc(v.name) + ' <small>' + (v.y ? v.y + '학년도 · ' : '') + '코드 ' + c + '</small>';
    $('sb').textContent = SEASONS[s].ico + ' 지금 ' + SEASONS[s].name + (SEASONS[v.season] ? ' (고정)' : '');
    if (!T.ps) T.ps = s;
    if (T.tab === 'set' || T.tab === 'items') render();
  }));
  T.offs.push(FB.on(P + 'roster', function (v) { T.roster = v || {}; if (T.tab === 'roster') render(); }));
  T.offs.push(FB.on(P + 'claim', function (v) { T.claim = v || {}; if (T.tab === 'roster') render(); }));
  T.offs.push(FB.on(P + 'home', function (v) { T.home = v || {}; if (T.tab === 'items') render(); }, function () { T.home = {}; }));
  T.raw = {}; T.x = {};
  T.offs.push(FB.on(P + 'xitems', function (v) { T.x = v || {}; T.items = withXmas(T.raw, T.x); if (T.tab === 'items') render(); }, function () { T.x = {}; }));
  T.offs.push(FB.on(P + 'items', function (v) {
    T.raw = v || {}; T.items = withXmas(T.raw, T.x);
    var n = 0; SEASON_KEYS.forEach(function (s) { n += Object.keys(T.items[s] || {}).length; }); badge('items', n);
    if (T.tab === 'items') render();
  }));
}
function badge(t, n) { var b = $('b_' + t); if (!b) return; b.textContent = n; b.classList.toggle('hidden', !n); }
function render() {
  var p = $('pane'); if (!p) return;
  if (T.tab === 'roster') renderRoster(p); else if (T.tab === 'items') renderItems(p); else renderSet(p);
}

/* 명단 + 비밀번호 상태 */
function renderRoster(p) {
  var nos = stuNos(T.roster), done = nos.filter(function (no) { return T.claim[no]; }).length;
  p.innerHTML = '<div class="grid2">' +
    '<section class="card"><h2>명단 올리기</h2><p class="muted small">한 줄에 한 명씩. 번호를 앞에 쓰면 그 번호로(예: <code>3 김민지</code>), 안 쓰면 순서대로 1, 2, 3…</p>' +
    '<textarea id="rtext" rows="12" placeholder="김민지&#10;이준호&#10;박서연">' + esc(nos.map(function (no) { return Number(no) + ' ' + T.roster[no].n; }).join('\n')) + '</textarea>' +
    '<div class="row"><button class="btn main" id="rsave">명단 저장</button><button class="btn ghost" id="rhub">📋 체크보드 명단 가져오기</button><span class="muted small">이름이 같은 학생은 비밀번호·사진을 그대로 둬요.</span></div></section>' +
    '<section class="card"><div class="row between"><h2>비밀번호 정한 학생 ' + done + ' / ' + nos.length + '</h2>' +
    (done < nos.length && nos.length ? '<button class="btn sm ghost" id="rkall">아직인 학생 모두 초기화</button>' : '') + '</div>' +
    '<p class="muted small">학생이 처음 들어올 때 <b>나만 아는 비밀번호 4자리</b>를 스스로 정해요. 잊어버렸거나 다른 친구가 먼저 그 이름으로 정한 것 같으면 [초기화]. (비밀번호는 선생님도 볼 수 없어요)</p>' +
    '<table class="tbl"><thead><tr><th>번호</th><th>이름</th><th>비밀번호</th><th></th></tr></thead><tbody>' +
    nos.map(function (no) {
      return '<tr><td>' + Number(no) + '</td><td>' + esc(T.roster[no].n) + '</td><td>' + (T.claim[no] ? '✅ 정함' : '<span class="muted">아직</span>') + '</td>' +
        '<td><button class="btn sm ghost" data-rk="' + no + '">초기화</button></td></tr>';
    }).join('') + '</tbody></table></section></div>';
  $('rsave').onclick = saveRoster;
  // 📋 체크보드 명단 가져오기(js/hub-roster.js): 명단 칸에 채우기만 — 확인하고 [명단 저장]을 눌러야 저장된다
  $('rhub').onclick = function () {
    if (!window.HubRoster) return toast('명단 가져오기 도구를 불러오지 못했어요. 새로 고쳐 주세요.');
    var b = $('rhub'); b.disabled = true;
    var mine = !store('st_fb');   // 기본 연결(이 앱을 만든 반)일 때만 체크보드 기본 코드를 미리 채움
    HubRoster.fetch({ key: 'st_hub', mine: mine }).then(function (r) {
      b.disabled = false;
      if (!r.list.length) return toast('체크보드에 명단이 아직 없어요.');
      $('rtext').value = r.list.map(function (x) { return x.no + ' ' + x.name; }).join('\n');
      toast('체크보드' + (r.className ? ' "' + r.className + '"' : '') + ' 명단 ' + r.list.length + '명을 채웠어요. 확인하고 [명단 저장]을 눌러 주세요.', 6000);
    }, function (e) { b.disabled = false; var m = HubRoster.why(e); if (m) toast(m, 6000); });
  };
  if ($('rkall')) $('rkall').onclick = async function () {
    var todo = nos.filter(function (no) { return !T.claim[no]; });
    if (!await AK.confirm('아직 못 들어간 학생 ' + todo.length + '명의 비밀번호를 초기화할까요?')) return;
    var up = {}; todo.forEach(function (no) { up['keys/' + no] = null; });
    FB.update('classes/' + T.c, up).then(function () { toast(todo.length + '명을 초기화했어요.'); });
  };
  p.querySelectorAll('[data-rk]').forEach(function (b) {
    b.onclick = async function () {
      var no = b.dataset.rk;
      if (!await AK.confirm(T.roster[no].n + ' 학생의 비밀번호를 초기화할까요?\n지금 접속한 기기는 나가고, 다음에 들어올 때 새 비밀번호를 정해요. (사진은 그대로 남아요)')) return;
      var up = {}; up['keys/' + no] = null; up['claim/' + no] = null;
      FB.update('classes/' + T.c, up).then(function () { toast('초기화했어요.'); });
    };
  });
}
function saveRoster() {
  var lines = $('rtext').value.split(/\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  var roster = {}, seq = 0, bad = [];
  lines.forEach(function (ln) {
    var m = ln.match(/^(\d{1,2})[\s.,)번]+(.+)$/), no, n;
    if (m) { no = Number(m[1]); n = m[2].trim(); } else { no = seq + 1; n = ln; }
    seq = Math.max(seq, no);
    n = n.replace(/[.#$\[\]\/]/g, '').slice(0, 12);
    if (!n || no < 1 || no > 99) { bad.push(ln); return; }
    var key = String(no).padStart(2, '0');
    if (roster[key]) { bad.push(ln + ' (번호 겹침)'); return; }
    roster[key] = { n: n };
  });
  if (bad.length) return toast('이 줄을 확인해 주세요:\n' + bad.slice(0, 3).join('\n'), 5000);
  if (!Object.keys(roster).length) return toast('명단이 비어 있어요.');
  // 이름이 바뀌었거나 빠진 번호는 비밀번호·접속을 지운다 (번호가 다른 학생에게 넘어가면 안 되니까). 사진은 남긴다
  var up = { roster: roster };
  Object.keys(T.roster).forEach(function (no) { if (!roster[no] || roster[no].n !== T.roster[no].n) { up['keys/' + no] = null; up['claim/' + no] = null; } });
  FB.update('classes/' + T.c, up).then(function () { toast('명단을 저장했어요. 학생들이 처음 들어올 때 비밀번호를 정해요.'); }, function (e) { toast('저장하지 못했어요: ' + (e.code || e.message)); });
}

/* 🖼️ 사진 관리: 계절 탭 → 숨기기·빼기 */
function renderItems(p) {
  if (T.ps === 'home') return renderHomeWorks(p);
  var s = T.ps || seasonOf(T.meta), all = T.items[s] || {}, ids = itemOrder(all, { all: true }).reverse();
  var total = 0; SEASON_KEYS.forEach(function (k) { total += Object.keys(T.items[k] || {}).length; });
  p.innerHTML = '<section class="card"><div class="row between"><h2>사진·작품 ' + ids.length + '개 <small class="muted">(전체 ' + total + '개 · 약 ' + sizeMB() + 'MB)</small></h2>' +
    segHTML(s) + '</div>' +
    '<div class="row tup"><button class="btn main" id="tAddP">📷 선생님 사진 올리기</button><button class="btn" id="tAddA">🎨 선생님 작품 올리기</button>' +
    '<span class="muted small">' + SEASONS[s].ico + ' ' + SEASONS[s].name + ' 나무에 \'🎓 선생님\'으로 걸려요. 개수 제한 없음 · 지난 계절에도 걸 수 있어요.</span></div>' +
    '<p class="muted small">숨기면 TV와 친구 화면에서 사라지고, 올린 학생은 \'선생님이 숨겼어요\'로 봐요. 빼기는 큰 그림까지 완전히 지워요.</p>' + zipRow('이 계절') +
    '<div class="igrid">' + (ids.length ? ids.map(function (id) {
      var it = all[id];
      return '<div class="ic' + (it.hid ? ' hid' : '') + '"><button class="ith" data-view="' + esc(id) + '"><img alt="" data-th="' + esc(id) + '"></button><b>' + esc(whoLabel(it)) + '</b>' +
        '<small>' + (it.xm ? '🎄 크리스마스' : it.k === 'art' ? '🎨 작품' : '📷 사진') + ' · ' + timeAgo(it.at) + '</small>' + (it.cap ? '<span class="cap">' + esc(it.cap) + '</span>' : '') +
        '<div class="row"><button class="btn sm" data-hid="' + esc(id) + '">' + (it.hid ? '보이기' : '숨기기') + '</button><button class="btn sm danger" data-del="' + esc(id) + '">빼기</button></div></div>';
    }).join('') : '<p class="muted">이 계절에는 아직 걸린 것이 없어요.</p>') + '</div></section>';
  p.querySelectorAll('[data-ps]').forEach(function (b) { b.onclick = function () { T.ps = b.dataset.ps; render(); }; });
  zipBind([s]);
  $('tAddP').onclick = function () { teacherCompose(s, 'photo'); };
  $('tAddA').onclick = function () { teacherCompose(s, 'art'); };
  p.querySelectorAll('img[data-th]').forEach(function (im) { var id = im.dataset.th; ornDataURL(s, all[id].th).then(function (u) { im.src = u; }); });
  p.querySelectorAll('[data-view]').forEach(function (b) { b.onclick = function () { showFrame(T.c, s, b.dataset.view, all[b.dataset.view]); }; });
  p.querySelectorAll('[data-hid]').forEach(function (b) { b.onclick = function () { var id = b.dataset.hid; FB.set('classes/' + T.c + (all[id].xm ? '/xitems/' + all[id].xm : '/items/' + s + '/' + id) + '/hid', all[id].hid ? null : true); }; });
  p.querySelectorAll('[data-del]').forEach(function (b) {
    b.onclick = async function () {
      if (!await AK.confirm('이 사진을 나무에서 완전히 뺄까요? (큰 그림까지 지워져요)')) return;
      var it = all[b.dataset.del], up = {};
      if (it && it.xm) up['xitems/' + it.xm] = null;   // 크리스마스 작품: 크리스마스 트리에서도 빠짐
      else { up['items/' + s + '/' + b.dataset.del] = null; up['big/' + s + '/' + b.dataset.del] = null; }
      FB.update('classes/' + T.c, up);
    };
  });
}
/** 계절 탭 + 🏠 집 작품 탭 */
function segHTML(s) {
  var hn = 0; Object.keys(T.home || {}).forEach(function (no) { hn += Object.keys(T.home[no] || {}).length; });
  return '<div class="seg">' + SEASON_KEYS.map(function (k) { var n = Object.keys(T.items[k] || {}).length; return '<button data-ps="' + k + '"' + (k === s ? ' class="on"' : '') + '>' + SEASONS[k].ico + ' ' + SEASONS[k].name + ' <small>' + n + '</small></button>'; }).join('') +
    '<button data-ps="home"' + (s === 'home' ? ' class="on"' : '') + '>🏠 집 작품 <small>' + hn + '</small></button></div>';
}
/** 🏠 집 작품(계절과 상관없음): 학생별로 숨기기·빼기·광장 전시 켜고 끄기 + 🎓 선생님 작품을 광장에 */
function renderHomeWorks(p) {
  var list = []; Object.keys(T.home || {}).sort().forEach(function (no) { homeWorks(T.home, no, true).forEach(function (w) { list.push(w); }); });
  list.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  var pl = list.filter(function (w) { return w.plaza && !w.hid; }).length;
  p.innerHTML = '<section class="card"><div class="row between"><h2>🏠 집 작품 ' + list.length + '점 <small class="muted">(🖼️ 광장 전시 ' + pl + '점)</small></h2>' + segHTML('home') + '</div>' +
    '<div class="row tup"><button class="btn main" id="tAddH">🖼️ 선생님 작품 광장에 걸기</button><span class="muted small">학생 작품은 각자 집 미술관에 걸리고, 학생이 고르면 광장 이젤에도 걸려요. 선생님도 광장에서 내리거나 숨길 수 있어요.</span></div>' +
    zipRow('집 작품') +
    '<div class="igrid">' + (list.length ? list.map(function (w) {
      return '<div class="ic' + (w.hid ? ' hid' : '') + '"><button class="ith" data-hv="' + esc(w.no + '|' + w.id) + '"><img alt="" src="' + esc(w.th) + '" style="object-fit:cover;border:5px solid #fff;outline:5px solid #8d6e63"></button>' +
        '<b>' + esc(whoLabel(w)) + '</b><small>' + timeAgo(w.at) + (w.plaza ? ' · 🖼️ 광장' : ' · 🏠 집') + '</small>' + (w.cap ? '<span class="cap">' + esc(w.cap) + '</span>' : '') +
        '<div class="row"><button class="btn sm" data-hpl="' + esc(w.no + '|' + w.id) + '">' + (w.plaza ? '광장에서 내리기' : '광장에 전시') + '</button>' +
        '<button class="btn sm" data-hhid="' + esc(w.no + '|' + w.id) + '">' + (w.hid ? '보이기' : '숨기기') + '</button><button class="btn sm danger" data-hdel="' + esc(w.no + '|' + w.id) + '">빼기</button></div></div>';
    }).join('') : '<p class="muted">아직 집에 걸린 작품이 없어요.</p>') + '</div></section>';
  p.querySelectorAll('[data-ps]').forEach(function (b) { b.onclick = function () { T.ps = b.dataset.ps; render(); }; });
  var at = function (k) { var a = k.split('|'); return { no: a[0], id: a[1], w: (T.home[a[0]] || {})[a[1]] }; };
  p.querySelectorAll('[data-hv]').forEach(function (b) { b.onclick = function () { var x = at(b.dataset.hv); showFrame(T.c, seasonOf(T.meta), x.id, x.w, { bigPath: 'classes/' + T.c + '/hbig/' + x.no + '/' + x.id }); }; });
  p.querySelectorAll('[data-hpl]').forEach(function (b) { b.onclick = function () { var x = at(b.dataset.hpl); FB.set('classes/' + T.c + '/home/' + x.no + '/' + x.id + '/plaza', x.w.plaza ? null : true); }; });
  p.querySelectorAll('[data-hhid]').forEach(function (b) { b.onclick = function () { var x = at(b.dataset.hhid); FB.set('classes/' + T.c + '/home/' + x.no + '/' + x.id + '/hid', x.w.hid ? null : true); }; });
  p.querySelectorAll('[data-hdel]').forEach(function (b) {
    b.onclick = async function () {
      var x = at(b.dataset.hdel); if (!await AK.confirm('이 작품을 완전히 뺄까요? (집·광장 모두, 큰 그림까지)')) return;
      var up = {}; up['home/' + x.no + '/' + x.id] = null; up['hbig/' + x.no + '/' + x.id] = null; FB.update('classes/' + T.c, up);
    };
  });
  $('tAddH').onclick = function () { teacherCompose('home', 'art'); };
  zipBind(['home']);
}

/* ───────── 📥 사진·그림 한꺼번에 받기 (2026-12-14) ─────────
 *  올린 큰 그림(big·hbig) 원본을 하나씩 읽어 ZIP 하나로. 숨긴 것은 뺀다. 우리 반 선생님용이라 이름을 그대로 넣는다.
 *  WebP 로 저장된 그림은 한글·PPT 에 바로 넣기 어려워 JPG 로 바꿔 담는다. 큰 그림이 없으면(옛 자료) 썸네일로 대신.
 *  파일 = (폴더)/번호_이름_순서_사진|작품.jpg — 순서 = 그 학생이 올린 차례 */
function zipRow(what) {
  return '<div class="row zrow"><button class="btn sm main" id="zipOne">📥 ' + what + ' 한꺼번에 받기</button><button class="btn sm" id="zipAll">📥 사계절·집 작품 모두 (폴더별)</button>' +
    '<span class="muted small">원본 크기 그림을 ZIP 하나로 받아요(JPG). 파일 이름 = 번호_이름_순서. 숨긴 것은 빠져요. 사진이 많으면 1~2분 걸려요.</span></div>';
}
function zipBind(one) {
  [['zipOne', one], ['zipAll', SEASON_KEYS.concat(['home'])]].forEach(function (z) {
    var b = $(z[0]); if (!b) return;
    b.onclick = function () {
      var label = b.textContent; b.disabled = true;
      buildPhotoZip(z[1], function (t) { b.textContent = t; }).then(function (r) {
        b.disabled = false; b.textContent = label;
        if (!r) { toast('받을 그림이 아직 없어요.'); return; }
        var a = document.createElement('a'); a.href = URL.createObjectURL(r.blob);
        a.download = ((T.meta && T.meta.name) || '우리 반') + ' ' + (z[1].length > 1 ? '사계절 전체' : z[1][0] === 'home' ? '집 작품' : SEASONS[z[1][0]].name) + ' 그림.zip';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        toast('그림 ' + r.n + '장을 내려받았어요.' + (r.miss ? ' (큰 그림이 없는 ' + r.miss + '장은 작은 그림으로)' : ''), 5000);
      }, function (e) { console.warn(e); b.disabled = false; b.textContent = label; toast('만들지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'); });
    };
  });
}
function loadJS(src) {
  return new Promise(function (ok, no) {
    if (document.querySelector('script[src="' + src + '"]')) { if (window.JSZip) return ok(); }
    var sc = document.createElement('script'); sc.src = src; sc.onload = function () { ok(); }; sc.onerror = no; document.head.appendChild(sc);
  });
}
/** data:image/… → JPG 로 바꾼 base64 (이미 JPG 면 그대로). 흰 바탕을 깔아 투명한 곳이 검게 안 나오게 */
function toJpg64(url) {
  var m = String(url || '').match(/^data:image\/(\w+);base64,(.*)$/); if (!m) return Promise.resolve(null);
  if (m[1] === 'jpeg' || m[1] === 'jpg') return Promise.resolve(m[2]);
  return new Promise(function (ok) {
    var im = new Image();
    im.onload = function () {
      var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0);
      var out = c.toDataURL('image/jpeg', 0.92); c.width = c.height = 0; ok(out.split(',')[1]);
    };
    im.onerror = function () { ok(m[2]); };   // 못 그리면 원래 형식 그대로라도 담는다
    im.src = url;
  });
}
/** keys = ['spring',…,'home'] → {blob, n, miss} 또는 받을 것이 없으면 null */
function buildPhotoZip(keys, onStep) {
  var safe = function (t) { return String(t || '').replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 20) || '이름없음'; };
  var nameOf = function (it) { return it.no === TEACHER_NO ? '선생님' : (T.roster[it.no] || {}).n || it.n; };
  var jobs = [];
  keys.forEach(function (k) {
    var folder = k === 'home' ? '집 작품' : SEASONS[k].name, cnt = {};
    var list = k === 'home'
      ? (function () { var l = []; Object.keys(T.home || {}).forEach(function (no) { homeWorks(T.home, no).forEach(function (w) { l.push(w); }); }); return l; })()
      : itemOrder(T.items[k] || {}).map(function (id) { return Object.assign({ id: id }, T.items[k][id]); });
    list.sort(function (a, b) { return (a.at || 0) - (b.at || 0); }).forEach(function (w) {
      if (w.hid) return;
      var c = cnt[w.no] = (cnt[w.no] || 0) + 1;
      jobs.push({ path: k === 'home' ? 'hbig/' + w.no + '/' + w.id : 'big/' + k + '/' + w.id, th: w.th,
        file: (keys.length > 1 ? folder + '/' : '') + w.no + '_' + safe(nameOf(w)) + '_' + c + '_' + (k === 'home' || w.k === 'art' ? '작품' : '사진') + '.jpg' });
    });
  });
  if (!jobs.length) return Promise.resolve(null);
  var zip, miss = 0;
  return loadJS('vendor/jszip.min.js').then(function () {
    zip = new window.JSZip();
    // 한 장씩 차례로(큰 그림을 한꺼번에 받으면 아이패드 메모리가 모자랄 수 있어서)
    return jobs.reduce(function (pr, j, i) {
      return pr.then(function () {
        if (onStep) onStep('그림 모으는 중… ' + (i + 1) + ' / ' + jobs.length);
        return FB.get('classes/' + T.c + '/' + j.path).catch(function () { return null; }).then(function (big) {
          if (!big) miss++;
          return toJpg64(big || j.th).then(function (b64) { if (b64) zip.file(j.file, b64, { base64: true }); });
        });
      });
    }, Promise.resolve());
  }).then(function () {
    if (onStep) onStep('파일로 묶는 중…');
    return zip.generateAsync({ type: 'blob' });
  }).then(function (blob) { return { blob: blob, n: jobs.length, miss: miss }; });
}

/** 🎓 선생님 사진·작품 올리기: 학생과 같은 줄이기(shrinkPhoto) → items + big 한 번에. 여러 장 한꺼번에 고를 수 있다 */
function teacherCompose(s, k) {
  var toHome = s === 'home', Z = toHome ? { ico: '🖼️', name: '광장 갤러리' } : SEASONS[s];
  modal('<h3>' + (k === 'art' ? '🎨 선생님 작품 올리기' : '📷 선생님 사진 올리기') + ' <small class="muted">' + Z.ico + ' ' + Z.name + ' 나무</small></h3>' +
    '<p class="hint">여러 장을 한꺼번에 고를 수 있어요(최대 20장). 한 줄 소개는 모든 사진에 같이 붙어요.</p>' +
    '<label class="pickfile"><input type="file" id="tfile" accept="image/*" multiple><span>🖼️ 그림 고르기</span></label>' +
    (toHome ? '' : '<label class="field"><span>🎬 유튜브 영상 주소 (한 줄에 하나, 그림과 같이 걸어도 돼요)</span><textarea id="tyt" rows="2" placeholder="https://youtu.be/…"></textarea></label>') +
    '<div class="tprev" id="tprev"></div>' +
    '<input id="tcap" maxlength="40" placeholder="한 줄 소개 (예: 현장체험학습 단체 사진)" autocomplete="off">' +
    '<div class="row end" style="margin-top:14px"><button class="btn ghost" data-close>취소</button><button class="btn main" id="thang" disabled>' + Z.ico + ' 나무에 걸기</button></div>');
  var got = [];
  $('tfile').onchange = function () {
    var fs = Array.prototype.slice.call(this.files || [], 0, 20); if (!fs.length) return;
    got = []; $('thang').disabled = true; $('tprev').innerHTML = '<p class="muted">그림을 줄이는 중… 0 / ' + fs.length + '</p>';
    // 한 장씩 차례로 줄인다(아이패드 메모리를 아끼려고)
    fs.reduce(function (pr, f, i) {
      return pr.then(function () {
        return shrinkPhoto(f).then(function (r) { got.push(r); }, function () {})
          .then(function () { var m = $('tprev'); if (m && m.firstChild) m.firstChild.textContent = '그림을 줄이는 중… ' + (i + 1) + ' / ' + fs.length; });
      });
    }, Promise.resolve()).then(function () {
      var box = $('tprev'); if (!box) return;
      box.innerHTML = got.length ? '' : '<p class="err">열 수 있는 그림이 없어요.</p>';
      got.forEach(function (r) { var im = document.createElement('img'); box.appendChild(im); if (toHome) im.src = r.th; else ornDataURL(s, r.th).then(function (u) { im.src = u; }); });
      $('thang').disabled = !(got.length + vids.length);
    });
  };
  // 🎬 영상 주소 → ▶ 썸네일을 미리 만들어 got 에 더한다(그림을 고른 것과 섞여도 됨)
  var vids = [], vT = 0;
  if ($('tyt')) $('tyt').oninput = function () {
    clearTimeout(vT); var v = this.value;
    vT = setTimeout(function () {
      var ids = v.split(/\s+/).map(parseYT).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).slice(0, 20);
      Promise.all(ids.map(function (id) { return ytThumb(id).then(function (r) { return { th: r.th, yt: id, w: 480, h: 360 }; }); })).then(function (rs) {
        vids = rs; var box = $('tprev'); if (!box) return;
        box.querySelectorAll('.yt').forEach(function (e) { e.remove(); });
        rs.forEach(function (r) { var im = document.createElement('img'); im.className = 'yt'; box.appendChild(im); ornDataURL(s, r.th).then(function (u) { im.src = u; }); });
        $('thang').disabled = !(got.length + vids.length);
      });
    }, 400);
  };
  $('thang').onclick = function () {
    got = got.filter(function (r) { return !r.yt; }).concat(vids);
    if (!got.length) return;
    $('thang').disabled = true; $('thang').textContent = '거는 중…';
    var cap = $('tcap').value.trim().slice(0, 40), up = {}, now = Date.now();
    got.forEach(function (r, i) {
      var id = newId() + i, it = { no: TEACHER_NO, n: TEACHER_NAME, uid: FB.uid, k: k, th: r.th, at: now + i, w: r.w, h: r.h };
      if (cap) it.cap = cap;
      if (r.yt) it.yt = r.yt;
      if (toHome) { delete it.k; it.plaza = true; up['home/' + TEACHER_NO + '/' + id] = it; up['hbig/' + TEACHER_NO + '/' + id] = r.big; return; }
      up['items/' + s + '/' + id] = it; if (r.big) up['big/' + s + '/' + id] = r.big;
    });
    FB.update('classes/' + T.c, up).then(function () { closeModal(); toast(Z.ico + ' ' + got.length + '장을 나무에 걸었어요!'); },
      function (e) { $('thang').disabled = false; $('thang').textContent = Z.ico + ' 나무에 걸기'; toast('걸지 못했어요 (' + (e.code || e.message) + '). 🛡️ 보안 규칙이 최신인지 확인해 주세요.', 6000); });
  };
}
/** 대략 쓰는 용량: 썸네일 길이 × (1 + 큰 그림은 약 6배) — 실제 큰 그림은 안 읽고 어림 */
function sizeMB() {
  var ch = 0; SEASON_KEYS.forEach(function (s) { Object.keys(T.items[s] || {}).forEach(function (id) { ch += (T.items[s][id].th || '').length * 7; }); });
  return (ch * 0.75 / 1048576).toFixed(1);
}

/* ⚙️ 계절·설정 */
function renderSet(p) {
  var m = T.meta || {}, cur = seasonOf(m);
  var stu = pageURL('index.html', { c: T.c }), tv = pageURL('tree.html', { c: T.c });
  var par = pageURL('tree.html', { c: T.c, view: 1 }), parNo = pageURL('tree.html', { c: T.c, view: 1, nm: 0 });
  p.innerHTML = '<div id="rcBox"></div><div class="grid2">' +
    '<section class="card"><h2>🌸🌳🍁🎄 계절</h2>' +
    '<div class="seg big" id="seas">' + [['auto', '📅 자동']].concat(SEASON_KEYS.map(function (k) { return [k, SEASONS[k].ico + ' ' + SEASONS[k].name]; })).map(function (o) {
      return '<button data-season="' + o[0] + '"' + ((m.season || 'auto') === o[0] ? ' class="on"' : '') + '>' + o[1] + '</button>';
    }).join('') + '</div>' +
    '<p class="muted small">📅 자동: 3~5월 봄 · 6~8월 여름 · 9~11월 가을 · 12~2월 겨울. 다음 계절을 일찍 열거나 늦게 닫고 싶으면 계절을 눌러 고정하고, 나중에 [자동]으로 돌려요.<br>' +
    '지금은 <b>' + SEASONS[cur].ico + ' ' + SEASONS[cur].name + '</b> 나무예요. 지난 계절 사진은 지워지지 않고 계절 탭에 남아요.</p></section>' +
    '<section class="card"><h2>진행</h2>' +
    tog('open', '📷 올리기 열기', '끄면 학생이 새로 올리거나 빼거나 고칠 수 없어요.', m.open === true) +
    tog('locked', '🔒 감상 모드', '켜면 모든 올리기가 멈추고 나무가 그대로 고정돼요.', m.locked === true) +
    '<label class="lim">계절마다 한 학생이 걸 수 있는 개수 <input type="number" id="lim" min="1" max="20" value="' + (typeof m.lim === 'number' ? m.lim : LIM_DEFAULT) + '"></label>' +
    '<label class="lim">🏠 집 미술관 작품 수 <input type="number" id="hlim" min="1" max="12" value="' + (typeof m.hlim === 'number' ? m.hlim : HLIM_DEFAULT) + '"></label></section>' +
    '<section class="card"><h2>주소</h2>' +
    '<div class="urlrow"><div id="qrS" class="qrbox"></div><div style="flex:1">' +
    urlLine('📱 학생 주소', stu) + urlLine('📺 교실 TV', tv, true) + urlLine('👪 학부모 감상', par) + urlLine('👪 이름 가린 감상', parNo) + urlLine('📖 다른 선생님 안내', baseURL() + 'setup.html') +
    '</div></div></section>' +
    '<section class="card"><h2>학급</h2><div class="row"><input id="rname" value="' + esc(m.name || '') + '" maxlength="30" style="flex:1"><button class="btn" id="rn">이름 바꾸기</button></div>' +
    '<p class="muted small" style="margin-top:14px">학년이 끝나 더 쓰지 않으면 지울 수 있어요. 사진·명단이 모두 지워지고 되돌릴 수 없어요.</p>' +
    '<button class="btn danger" id="delc">🗑 이 학급 지우기</button></section></div>';
  rulesCard($('rcBox'));
  if (window.QRCode) new QRCode($('qrS'), { text: stu, width: 120, height: 120, correctLevel: QRCode.CorrectLevel.M });
  p.querySelectorAll('[data-season]').forEach(function (b) { b.onclick = function () { FB.set('classes/' + T.c + '/meta/season', b.dataset.season).then(function () { toast('계절을 바꿨어요. 학생 화면과 TV가 바로 따라가요.'); }); }; });
  p.querySelectorAll('[data-tog]').forEach(function (i) { i.onchange = function () { FB.set('classes/' + T.c + '/meta/' + i.dataset.tog, i.checked); }; });
  $('hlim').onchange = function () { var v = Math.max(1, Math.min(12, Number(this.value) || HLIM_DEFAULT)); FB.set('classes/' + T.c + '/meta/hlim', v); };
  $('lim').onchange = function () { var v = Math.max(1, Math.min(20, Number(this.value) || LIM_DEFAULT)); FB.set('classes/' + T.c + '/meta/lim', v); };
  p.querySelectorAll('[data-copy]').forEach(function (b) { b.onclick = function () { navigator.clipboard.writeText(b.dataset.copy).then(function () { toast('주소를 복사했어요.'); }); }; });
  $('rn').onclick = function () {
    var n = $('rname').value.trim(); if (!n) return;
    var up = {}; up['classes/' + T.c + '/meta/name'] = n; up['classList/' + T.c + '/name'] = n;
    FB.update('', up).then(function () { toast('이름을 바꿨어요.'); });
  };
  $('delc').onclick = async function () {
    if (await AK.prompt('정말 지우려면 학급 코드 ' + T.c + ' 를 넣어 주세요.') !== T.c) return;
    var up = {}; up['classes/' + T.c] = null; up['classList/' + T.c] = null;
    FB.update('', up).then(function () { delete T.classes[T.c]; toast('학급을 지웠어요.'); home(); });
  };
}
function tog(k, t, d, on) { return '<label class="tog"><input type="checkbox" data-tog="' + k + '"' + (on ? ' checked' : '') + '><span><b>' + t + '</b><small>' + d + '</small></span></label>'; }
function urlLine(t, u, open) {
  return '<div class="url"><b>' + t + '</b><code>' + esc(u) + '</code><span class="row">' +
    '<button class="btn sm ghost" data-copy="' + esc(u) + '">복사</button>' + (open ? '<a class="btn sm soft" href="' + esc(u) + '" target="_blank" rel="noopener">열기</a>' : '') + '</span></div>';
}
