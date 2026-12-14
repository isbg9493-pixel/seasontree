// 시험용 가짜 Firebase: 같은 출처의 맨 위 창(window.top.__DB)을 여러 iframe이 함께 쓴다.
// database.rules.json 의 핵심(교사·학생 비밀번호·자기 사진만·big 주인·올리기 닫힘)을 흉내 낸다.
// update 는 '쓴 뒤의 상태(NEW)'로 검사한다(진짜 규칙의 newData 처럼) → items + big 을 한 번에 쓰는 길을 시험할 수 있다.
(function () {
  var top = window.top; if (!top.__DB) top.__DB = { data: {}, subs: [] };
  var D = top.__DB;
  var uid = (new URLSearchParams(location.search).get('uid')) || ('u' + Math.random().toString(36).slice(2, 7));
  function parts(p) { return p ? p.split('/').filter(Boolean) : []; }
  function getIn(root, p) { var o = root; for (var k of parts(p)) { if (o == null || typeof o !== 'object') return null; o = o[k]; } return o === undefined ? null : JSON.parse(JSON.stringify(o)); }
  function getP(p) { return getIn(D.data, p); }
  function clean(o) { if (o && typeof o === 'object') { for (var k in o) { o[k] = clean(o[k]); if (o[k] == null) delete o[k]; } if (!Object.keys(o).length) return null; } return o; }
  function setIn(root, p, v) {
    var ps = parts(p); if (!ps.length) return v || {};
    var o = root; for (var i = 0; i < ps.length - 1; i++) { if (o[ps[i]] == null || typeof o[ps[i]] !== 'object') o[ps[i]] = {}; o = o[ps[i]]; }
    if (v == null) delete o[ps[ps.length - 1]]; else o[ps[ps.length - 1]] = JSON.parse(JSON.stringify(v));
    return clean(root) || {};
  }
  function isT() { var h = getP('hosts/' + uid); return h != null && h === getP('secret/pin'); }
  function canRead(p) {
    if (/^classes\/\d+\/keys/.test(p)) return false;
    if (/^classList/.test(p)) return isT();
    var m = p.match(/^classes\/\d+\/try\/([^/]+)/); if (m) return m[1] === uid;
    m = p.match(/^hosts\/([^/]+)/); if (m) return m[1] === uid;
    if (/^secret/.test(p)) return false;
    return true;
  }
  /** p 에 v 를 쓰는 것이 허락되나 — NEW = 이번 쓰기를 모두 한 뒤의 전체 데이터 */
  function canWrite(p, v, NEW) {
    var nget = function (q) { return getIn(NEW, q); };
    if (p === 'secret/pin') return getP('secret/pin') == null || isT();
    var m = p.match(/^hosts\/([^/]+)$/); if (m) return m[1] === uid;
    if (isT()) return true;                                              // 교사: 학급 전체
    if (/^classList/.test(p)) return false;
    m = p.match(/^classes\/(\d+)\/try\/([^/]+)$/); if (m) return m[2] === uid && getP('classes/' + m[1] + '/meta') != null;
    m = p.match(/^classes\/(\d+)\/keys\/(\d+)$/); if (m) return getP(p) == null && v != null && getP('classes/' + m[1] + '/roster/' + m[2]) != null;
    m = p.match(/^classes\/(\d+)\/claim\/(\d+)$/); if (m) return v === uid && getP('classes/' + m[1] + '/keys/' + m[2]) != null && getP('classes/' + m[1] + '/try/' + uid) === getP('classes/' + m[1] + '/keys/' + m[2]);
    m = p.match(/^classes\/(\d+)\/items\/(spring|summer|autumn|winter)\/([^/]+)/);
    if (m) {
      var c = m[1], ip = 'classes/' + c + '/items/' + m[2] + '/' + m[3], meta = getP('classes/' + c + '/meta') || {};
      if (!(meta.open === true && meta.locked !== true)) return false;
      var cur = getP(ip), nv = nget(ip);
      if (cur == null) return nv != null && nv.uid === uid && getP('classes/' + c + '/claim/' + nv.no) === uid && /^data:image\//.test(nv.th || '') && nv.th.length < 40000 && nv.n === getP('classes/' + c + '/roster/' + nv.no + '/n') && (!nv.cap || nv.cap.length <= 40) && (nv.yt == null || /^[A-Za-z0-9_-]{11}$/.test(nv.yt));
      if (cur.uid !== uid) return false;
      if (nv == null) return true;
      return nv.uid === uid && nv.no === cur.no && nv.k === cur.k && nv.th === cur.th && (nv.hid || null) === (cur.hid || null) && getP('classes/' + c + '/claim/' + cur.no) === uid && (!nv.cap || nv.cap.length <= 40);
    }
    m = p.match(/^classes\/(\d+)\/big\/(spring|summer|autumn|winter)\/([^/]+)$/);
    if (m) {
      var ip2 = 'classes/' + m[1] + '/items/' + m[2] + '/' + m[3];
      if (v != null) { var ni = nget(ip2); return !!ni && ni.uid === uid && ni.hid !== true && typeof v === 'string' && /^data:image\//.test(v) && v.length < 240000; }
      var oi = getP(ip2); return !!oi && oi.uid === uid;
    }
    // 🏠 집 작품: 그 번호를 claim 한 기기만, 올리기 열림·감상 모드 아님, 내 것만 고치기(th·hid·star 그대로)
    m = p.match(/^classes\/(\d+)\/home\/(\d+)\/([^/]+)/);
    if (m) {
      var c2 = m[1], hp = 'classes/' + c2 + '/home/' + m[2] + '/' + m[3], meta2 = getP('classes/' + c2 + '/meta') || {};
      if (!(meta2.open === true && meta2.locked !== true) || getP('classes/' + c2 + '/claim/' + m[2]) !== uid) return false;
      var hc = getP(hp), hn = nget(hp);
      if (hc == null) return hn != null && hn.uid === uid && hn.no === m[2] && hn.n === getP('classes/' + c2 + '/roster/' + m[2] + '/n') && /^data:image\//.test(hn.th || '') && hn.th.length < 40000 && (!hn.cap || hn.cap.length <= 40) && (hn.plaza == null || typeof hn.plaza === 'boolean');
      if (hc.uid !== uid) return false;
      if (hn == null) return true;
      return hn.uid === uid && hn.th === hc.th && (hn.hid || null) === (hc.hid || null) && (hn.star || null) === (hc.star || null) && (!hn.cap || hn.cap.length <= 40) && (hn.plaza == null || typeof hn.plaza === 'boolean');
    }
    m = p.match(/^classes\/(\d+)\/hbig\/(\d+)\/([^/]+)$/);
    if (m) {
      var hp2 = 'classes/' + m[1] + '/home/' + m[2] + '/' + m[3];
      if (v != null) { var nh = nget(hp2); return !!nh && nh.uid === uid && nh.hid !== true && typeof v === 'string' && /^data:image\//.test(v) && v.length < 240000; }
      var oh = getP(hp2); return !!oh && oh.uid === uid;
    }
    return false;                                                        // 나머지는 교사만
  }
  function fire() { D.subs.forEach(function (s) { if (s.dead) return; try { if (!canRead(s.p)) { s.err && s.err(new Error('permission_denied')); return; } var v = getP(s.p); var j = JSON.stringify(v); if (j !== s.last) { s.last = j; s.cb(v); } } catch (e) { console.error(e); } }); }
  function rej() { return Promise.reject(Object.assign(new Error('PERMISSION_DENIED'), { code: 'PERMISSION_DENIED' })); }
  function apply(writes) {   // writes = [[path, value]] — 모두 허락될 때만 한꺼번에
    var NEW = JSON.parse(JSON.stringify(D.data));
    writes.forEach(function (w) { NEW = setIn(NEW, w[0], w[1]); });
    for (var i = 0; i < writes.length; i++) if (!canWrite(writes[i][0], writes[i][1], NEW)) { D.denied = (D.denied || 0) + 1; return rej(); }
    D.data = NEW; setTimeout(fire, 0); return Promise.resolve();
  }
  var FB = {
    uid: uid, fbParam: '', offset: 0, connected: true, now: Date.now, projectId: 'demo-season', dbURL: 'https://demo-season-default-rtdb.asia-southeast1.firebasedatabase.app',
    on: function (p, cb, err) { var s = { p: p, cb: cb, err: err, last: undefined }; D.subs.push(s); setTimeout(function () { if (!canRead(p)) { err && err(new Error('denied')); return; } s.last = JSON.stringify(getP(p)); cb(getP(p)); }, 0); return function () { s.dead = 1; }; },
    get: function (p) { return canRead(p) ? Promise.resolve(getP(p)) : rej(); },
    set: function (p, v) { return apply([[p, v]]); },
    update: function (p, o) { return apply(Object.keys(o).map(function (k) { return [(p ? p + '/' : '') + k, o[k]]; })); },
    remove: function (p) { return apply([[p, null]]); },
    ts: function () { return Date.now(); }
  };
  window.FB = FB; setTimeout(function () { window.setConn && window.setConn(true); window.__fbResolve(FB); }, 10);
})();
