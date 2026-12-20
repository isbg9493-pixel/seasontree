/* 예전 '우리 반 크리스마스트리'(xmas-tree Firebase) 내보내기 JSON → 이 사계절 나무의 크리스마스로 옮기기
 * 선생님 화면(학급 목록)에서 파일 하나를 고르면 끝. 선생님 기기가 학급 전체를 쓸 수 있어서 콘솔에서 노드마다 넣을 필요가 없다.
 *
 * 옮기는 것: 명단(빈 학급일 때만)·학생 비밀번호(아직 이 학급에서 비밀번호를 안 정한 번호만)·작품(items → xitems)·편지·보낸 편지함·선물 배달·봉투·신고
 * 옮기지 않는 것: 기기 로그인(uid·claim·try — Firebase 프로젝트마다 달라서). 학생은 번호를 고르고 예전 비밀번호를 넣으면 된다.
 * 규칙의 root 는 '쓰기 전' 값이라 명단을 먼저 다 쓴 뒤 작품을 쓴다(작품 이름 = 명단 이름 검사). */
var XIMP = (function () {
  var NODES = ['xitems', 'letters', 'sent', 'deliv', 'mailbox', 'reports'];
  function count(v) { return v ? Object.keys(v).length : 0; }
  function count2(v) { var n = 0; Object.keys(v || {}).forEach(function (k) { n += count(v[k]); }); return n; }
  function srcSummary(c) {
    return count(c.items) + '개 작품 · 편지 ' + count2(c.letters) + '통 · 선물 배달 ' + count2(c.deliv) + '개 · 명단 ' + stuNos(c.roster).length + '명';
  }
  function schoolYear() { var d = new Date(); return d.getMonth() < 2 ? d.getFullYear() - 1 : d.getFullYear(); }

  /* 여러 줄을 나눠 쓴다. 한 묶음이 거절되면 그 묶음만 한 줄씩 다시 써서 어느 줄이 안 되는지 센다. */
  function writeMany(base, map, onStep) {
    var keys = Object.keys(map), fail = [], i = 0, SIZE = 25;
    function next() {
      if (i >= keys.length) return Promise.resolve(fail);
      var part = keys.slice(i, i + SIZE), up = {};
      part.forEach(function (k) { up[k] = map[k]; });
      i += SIZE;
      return FB.update(base, up).then(null, function () {
        return Promise.all(part.map(function (k) { return FB.set(base + '/' + k, map[k]).then(null, function () { fail.push(k); }); }));
      }).then(function () { if (onStep) onStep(Math.min(i, keys.length), keys.length); return next(); });
    }
    return next();
  }

  /* 한 학급 옮기기. src = 예전 학급 자료, tc = 이 앱의 학급 코드, isNew = 새로 만들지 */
  async function run(src, tc, isNew, say, sc) {
    var P = 'classes/' + tc, now = Date.now(), res = { fail: {} };
    if (isNew) {
      var m = src.meta || {}, name = m.name || ('학급 ' + tc), up = {};
      up[P + '/meta'] = { name: name, y: schoolYear(), season: 'auto', open: true, locked: false, letters: m.letters !== false, pdf: m.pdf !== false, xlim: m.lim || null, xmig: true, created: now };
      up['classList/' + tc] = { name: name, y: schoolYear(), created: now };
      say('학급을 만드는 중…');
      await FB.update('', up);
    } else {
      // 예전 트리에서 옮겨 왔다는 표시: 학생 화면이 '예전 비밀번호를 넣으세요' 안내를 띄운다
      await FB.set(P + '/meta/xmig', true).catch(function () {});
      if (src.meta && src.meta.lim) await FB.set(P + '/meta/xlim', src.meta.lim).catch(function () {});
    }
    // 예전 코드(sc)와 다른 학급으로 옮기면, 비어 있는 예전 코드 자리에 '이 학급으로 가세요' 표시를 남긴다(예전 QR·주소용)
    if (sc && sc !== tc) {
      var old = await FB.get('classes/' + sc + '/meta').catch(function () { return null; });
      if (!old || old.alias) await FB.set('classes/' + sc + '/meta', { name: (src.meta && src.meta.name) || tc, alias: tc }).catch(function () {});
    }
    var roster = (await FB.get(P + '/roster')) || {};
    if (!stuNos(roster).length) {
      say('명단을 옮기는 중…');
      var r = {}; Object.keys(src.roster || {}).forEach(function (no) { r[no] = { n: src.roster[no].n }; });
      if (!r[TEACHER_NO]) r[TEACHER_NO] = { n: TEACHER_NAME };
      await FB.set(P + '/roster', r);
      roster = r;
    }
    // 학생 비밀번호: 이 학급에서 아직 비밀번호를 안 정한(claim 없는) 번호만, 이름이 같을 때만
    var claim = (await FB.get(P + '/claim')) || {}, keys = {};
    Object.keys(src.keys || {}).forEach(function (no) {
      if (!claim[no] && roster[no] && src.roster && src.roster[no] && roster[no].n === src.roster[no].n) keys[no] = src.keys[no];
    });
    if (count(keys)) { say('학생 비밀번호를 옮기는 중…'); res.fail.keys = await writeMany(P + '/keys', keys); }
    res.keys = count(keys);

    // 작품: 지금 이 학급에서 그 번호를 쓰는 기기가 있으면 그 기기를 주인으로(학생이 자기 작품을 고칠 수 있게)
    var items = {};
    Object.keys(src.items || {}).forEach(function (id) {
      var it = Object.assign({}, src.items[id]);
      if (claim[it.no]) it.uid = claim[it.no];
      items[id] = it;
    });
    var have = (await FB.get(P + '/xitems')) || {};
    Object.keys(have).forEach(function (id) { delete items[id]; });
    res.items = count(items);
    res.fail.xitems = await writeMany(P + '/xitems', items, function (a, b) { say('작품 옮기는 중… ' + a + ' / ' + b); });

    // 편지 묶음들: 받는(보낸) 번호/글 id 두 단계. 같은 id 는 같은 글이라 다시 옮겨도 그대로
    for (var k = 1; k < NODES.length; k++) {
      var node = NODES[k], s = src[node] || {}, flat = {};
      if (node === 'reports') { Object.keys(s).forEach(function (id) { flat[id] = s[id]; }); }
      else Object.keys(s).forEach(function (a) { Object.keys(s[a] || {}).forEach(function (id) { flat[a + '/' + id] = s[a][id]; }); });
      if (!count(flat)) continue;
      say(({ letters: '편지', sent: '보낸 편지함', deliv: '선물 배달', mailbox: '봉투', reports: '신고' })[node] + ' 옮기는 중…');
      res.fail[node] = await writeMany(P + '/' + node, flat);
      res[node] = count(flat);
    }
    return res;
  }

  function open() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      f.text().then(function (t) {
        var d; try { d = JSON.parse(t); } catch (e) { return toast('JSON 파일을 읽지 못했어요.'); }
        var cls = d.classes || {};
        if (!Object.keys(cls).length) return toast('이 파일에는 학급이 없어요. 크리스마스트리 Firebase에서 내보낸 파일인지 확인해 주세요.');
        pick(cls);
      });
    };
    inp.click();
  }

  /* 학급마다 어디로 옮길지 고르는 창 */
  function pick(cls) {
    var mine = T.classes || {}, ids = Object.keys(cls);
    var wrap = document.createElement('div'); wrap.className = 'tmodal';
    wrap.innerHTML = '<div class="tbox" style="max-height:90vh;overflow:auto"><h2>📥 예전 크리스마스트리 옮기기</h2>' +
      '<p class="muted small">학급마다 어디로 옮길지 골라 주세요. 같은 이름의 학급이 있으면 거기로, 없으면 같은 코드로 새로 만들어요. ' +
      '학생 기기 로그인은 옮겨지지 않아서, 학생은 자기 번호를 고르고 예전 비밀번호를 넣으면 돼요.</p>' +
      ids.map(function (c) {
        var s = cls[c], name = (s.meta && s.meta.name) || c;
        var same = Object.keys(mine).filter(function (m) { return mine[m].name === name; })[0];
        var opts = '<option value="">옮기지 않기</option>' +
          (mine[c] ? '' : '<option value="new:' + c + '"' + (same ? '' : ' selected') + '>새 학급 만들기 (코드 ' + c + ' 그대로)</option>') +
          Object.keys(mine).map(function (m) { return '<option value="' + m + '"' + ((same === m) || (!same && mine[c] && m === c) ? ' selected' : '') + '>기존 학급: ' + esc(mine[m].name) + ' (' + m + ')</option>'; }).join('');
        return '<div class="imp-row"><p><b>' + esc(name) + '</b> <span class="muted small">예전 코드 ' + c + ' · ' + srcSummary(s) + '</span></p>' +
          '<select data-src="' + c + '" style="width:100%;font-size:16px;padding:8px">' + opts + '</select></div>';
      }).join('') +
      '<p id="impMsg" class="muted small"></p><div class="row"><button class="btn red" id="impGo">옮기기</button><button class="btn ghost" id="impX">닫기</button></div></div>';
    document.body.appendChild(wrap);
    var close = function () { wrap.remove(); };
    wrap.querySelector('#impX').onclick = close;
    wrap.querySelector('#impGo').onclick = async function () {
      var b = this, msg = wrap.querySelector('#impMsg'), jobs = [];
      wrap.querySelectorAll('select[data-src]').forEach(function (s) { if (s.value) jobs.push([s.dataset.src, s.value]); });
      if (!jobs.length) return toast('옮길 학급을 골라 주세요.');
      b.disabled = true; wrap.querySelector('#impX').disabled = true;
      var lines = [];
      for (var i = 0; i < jobs.length; i++) {
        var sc = jobs[i][0], v = jobs[i][1], isNew = v.indexOf('new:') === 0, tc = isNew ? v.slice(4) : v;
        var nm = (cls[sc].meta && cls[sc].meta.name) || sc;
        try {
          var r = await run(cls[sc], tc, isNew, function (t) { msg.textContent = nm + ': ' + t; }, sc);
          var bad = 0; Object.keys(r.fail).forEach(function (k) { bad += (r.fail[k] || []).length; });
          lines.push('✅ ' + nm + ' → 코드 ' + tc + ': 작품 ' + r.items + '개, 편지 ' + (r.letters || 0) + '통, 선물 배달 ' + (r.deliv || 0) + '개, 비밀번호 ' + r.keys + '명' + (bad ? ' (⚠️ ' + bad + '개는 넣지 못함 — 명단 이름이 다를 수 있어요)' : ''));
          if (isNew) T.classes[tc] = { name: nm, created: Date.now() };
          if (bad) console.warn('가져오기 실패 목록', sc, r.fail);
        } catch (e) {
          console.warn(e);
          lines.push('❌ ' + nm + ': 옮기지 못했어요 (' + (e.code || e.message) + '). 보안 규칙을 새로 게시했는지 확인해 주세요.');
        }
      }
      msg.innerHTML = lines.map(esc).join('<br>');
      wrap.querySelector('#impX').disabled = false; wrap.querySelector('#impX').textContent = '다 됐어요';
      wrap.querySelector('#impX').onclick = function () { close(); home(); };
    };
  }

  return { open: open, run: run };
})();
