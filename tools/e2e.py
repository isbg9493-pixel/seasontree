"""
사계절 우리 반 나무 — 흐름 시험 (Playwright · 가짜 Firebase tools/fakefb.js)

  교사 1 · 학생 2 · TV 1 을 한 화면(iframe 넷)에 띄워 처음부터 끝까지 돌린다.
  3D 까지 보려면 먼저:  npm i three@0.160.0 --prefix /tmp/three   (CDN 이 막힌 환경에서 로컬 사본으로)
  실행:  cd tools && python3 e2e.py      → 마지막 줄 '모두 통과 ✅' · 스크린샷 tools/shots/*.png
"""
import subprocess, time, sys, os, re, json, io
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(HERE, 'shots'); os.makedirs(SHOTS, exist_ok=True)
PORT = 8141
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
FAKE = open(os.path.join(HERE, 'fakefb.js'), encoding='utf-8').read()
QR = "window.QRCode=function(el,o){el.innerHTML='<div style=\"width:'+(o.width||100)+'px;height:'+(o.height||100)+'px;background:repeating-linear-gradient(45deg,#000 0 6px,#fff 6px 12px)\"></div>'};QRCode.CorrectLevel={M:0};"
TH = '/tmp/three/node_modules/three/'

# 시험용 사진 두 장: 큰 가로 사진(줄이기 시험) · 투명 배경 PNG(키노트 작품 흉내)
from PIL import Image, ImageDraw
def make_png(path, w, h, transparent=False):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0) if transparent else (120, 190, 240, 255))
    d = ImageDraw.Draw(im)
    for i in range(0, w, 40): d.rectangle([i, 0, i + 20, h], fill=(255, 200 - (i % 160), 80, 255))
    d.ellipse([w * .3, h * .2, w * .7, h * .8], fill=(240, 80, 120, 255))
    im.save(path)
PHOTO = '/tmp/st_photo.png'; ART = '/tmp/st_art.png'
make_png(PHOTO, 3000, 2000); make_png(ART, 900, 900, True)

H = '''<html><body style="margin:0;display:grid;grid-template-columns:1fr 1fr;gap:4px;background:#333">
<iframe id=t src="/teacher.html?uid=T" style="width:100%;height:860px;background:#fff"></iframe>
<iframe id=a src="about:blank" style="width:100%;height:860px;background:#fff"></iframe>
<iframe id=b src="about:blank" style="width:100%;height:860px;background:#fff"></iframe>
<iframe id=v src="about:blank" style="width:100%;height:860px;background:#000"></iframe></body></html>'''

SEASONS_KO = {'spring': '봄', 'summer': '여름', 'autumn': '가을', 'winter': '겨울'}
ok = []; bad = []
def check(cond, msg):
    (ok if cond else bad).append(msg); print(('  ✅ ' if cond else '  ❌ ') + msg)

errs = []
try:
  with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = br.new_context(viewport={'width': 2000, 'height': 1740})
    for pat, fn in []: pass
    # 앱 안 확인·입력 창(appkit.js): 확인은 늘 '예', 입력은 물음에 맞는 글 (예전의 브라우저 기본 창 받기 자리)
    ctx.add_init_script("window.__AK_AUTO = function (kind, msg, opt) { if (kind !== 'prompt') return true; return /연결 코드/.test(msg) ? 'KEY.classcheck-x.asia-southeast1' : /한 줄/.test(msg) ? '축구 대회 결승!' : (opt && opt.value) || ''; };")
    pg = ctx.new_page()
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in m.text else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
    ctx.route('**/js/fb.js*', lambda r: r.fulfill(body=FAKE, content_type='text/javascript'))
    ctx.route('**/qrcode.min.js', lambda r: r.fulfill(body=QR, content_type='text/javascript'))
    ctx.route('**/pretendard*', lambda r: r.fulfill(body='', content_type='text/css'))
    ctx.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
    if os.path.isdir(TH): ctx.route('**/npm/three@*/**', lambda r: r.fulfill(path=TH + re.search(r'three@[\d.]+/(.*)$', r.request.url).group(1), content_type='text/javascript'))
    else: ctx.route('**/npm/three@*/**', lambda r: r.abort())
    if os.path.isfile('/tmp/xz/node_modules/jszip/dist/jszip.min.js'): ctx.route('**/jszip.min.js', lambda r: r.fulfill(path='/tmp/xz/node_modules/jszip/dist/jszip.min.js', content_type='text/javascript'))
    ctx.route('**/i.ytimg.com/**', lambda r: r.fulfill(path=PHOTO, content_type='image/jpeg', headers={'Access-Control-Allow-Origin': '*'}))
    ctx.route('**/www.youtube-nocookie.com/**', lambda r: r.fulfill(body='<html></html>', content_type='text/html'))
    # 📋 체크보드 명단 가져오기: 엔진(bank-client)을 가짜로 — 연결 코드 모양 검사 + 명단 두 명
    HUB = "export const configFromCode=(c)=>String(c).split('.').length===3?{}:null;export async function connectHub(c){window.__hubCode=c;return{roster:async()=>[{sid:'s01',no:1,name:'허브하나'},{sid:'s02',no:2,name:'허브둘'}],className:async()=>'5학년 1반'};}"
    ctx.route('**/wonri-engine/v1/bank-client.js', lambda r: r.fulfill(body=HUB, content_type='text/javascript'))
    ctx.route('**/__h.html', lambda r: r.fulfill(body=H, content_type='text/html'))
    pg.goto(f'http://localhost:{PORT}/__h.html'); time.sleep(1.5)
    DB = lambda: pg.evaluate('window.__DB.data')
    def fr(key):
        # iframe 주소가 바뀌는 데 시간이 걸릴 수 있어 찾을 때까지 기다린다
        for _ in range(40):
            f = pg.frame(url=lambda u: key in u)
            if f: return f
            time.sleep(.25)
        return None

    print('① 교사: 비밀번호 → 학급 → 명단')
    T = pg.frame_locator('#t')
    T.locator('#pin').fill('1234abcd'); T.locator('#first').click(); time.sleep(.8)
    T.locator('#cname').fill('5학년 1반'); T.locator('#mk').click(); time.sleep(.8)
    # 📋 체크보드 명단 가져오기 → 명단 칸에 채우기만(저장은 따로)
    hub = lambda dl: dl.accept('KEY.classcheck-x.asia-southeast1') if dl.type == 'prompt' else dl.accept()
    pg.on('dialog', hub); T.locator('#rhub').click(); time.sleep(1.0); pg.remove_listener('dialog', hub)
    check(T.locator('#rtext').input_value() == '1 허브하나\n2 허브둘', '체크보드 명단 가져오기 → 명단 칸에 채움(저장 전)')
    check(pg.evaluate("localStorage.getItem('st_hub')") == 'KEY.classcheck-x.asia-southeast1', '연결 코드를 이 기기에 기억')
    T.locator('#rtext').fill('김민지\n이준호\n박서연'); T.locator('#rsave').click(); time.sleep(.8)
    d = DB(); code = list(d['classes'].keys())[0]; meta = d['classes'][code]['meta']
    check(meta['season'] == 'auto' and meta['open'] is True and meta['lim'] == 6, '학급 기본값(자동 계절·올리기 열림·6개)')
    check(len(d['classes'][code]['roster']) == 3, '명단 3명')
    SEASON = pg.evaluate('autoSeason()') if False else fr('teacher.html').evaluate('autoSeason()')

    print('② 학생 A: 이름 → 비밀번호 정하기 → 나무 (흐름 시험은 2D — 3D 는 ⑩에서 따로)')
    pg.evaluate(f"document.getElementById('a').src='/index.html?uid=A&c={code}&2d=1'"); time.sleep(1.5)
    A = pg.frame_locator('#a')
    n2d = lambda: A.locator('svg.t2d image').count()
    A.locator('.nm[data-no="01"]').click(); A.locator('#key').fill('1234'); A.locator('#key2').fill('1234'); A.locator('#kok').click(); time.sleep(.4)
    check(A.locator('#kerr').is_visible(), '쉬운 번호(1234) 거절')
    A.locator('#key').fill('2580'); A.locator('#key2').fill('2580'); A.locator('#kok').click(); time.sleep(1.5)
    a = fr('uid=A')
    check(A.locator('#stage').count() == 1, '나무 화면에 들어감')
    check(DB()['classes'][code]['claim']['01'] == 'A', 'claim = A 기기')
    check(fr('teacher.html').evaluate(f"FB.get('classes/{code}/keys').then(()=>'R',()=>'D')") == 'D', '교사도 학생 비밀번호(keys) 못 읽음')

    print('③ 학생 A: 사진 올리기 (큰 사진 → 기기에서 줄이기)')
    A.locator('#addP').click(); time.sleep(.3)
    A.locator('#file').set_input_files(PHOTO); time.sleep(2.5)
    check(not A.locator('#hang').is_disabled(), '줄이기 끝 → [나무에 걸기] 켜짐')
    A.locator('#cap').fill('운동장에서 축구!'); A.locator('#hang').click(); time.sleep(1.5)
    its = DB()['classes'][code].get('items', {}).get(SEASON, {})
    check(len(its) == 1, f'items/{SEASON} 에 1개')
    iid = list(its.keys())[0]; it = its[iid]
    big = DB()['classes'][code]['big'][SEASON][iid]
    check(it['th'].startswith('data:image/') and len(it['th']) < 40000, f'썸네일 {len(it["th"])}자 (<4만)')
    check(big.startswith('data:image/') and len(big) < 240000, f'큰 그림 {len(big)}자 (<24만) · 원본 {it["w"]}×{it["h"]}')
    check(it.get('cap') == '운동장에서 축구!', '한 줄 소개 저장')
    check(n2d() == 1, '학생 나무에 1개 걸림')
    print('④ 학생 B: 남의 사진 건드리기 → 거절')
    pg.evaluate(f"document.getElementById('b').src='/index.html?uid=B&c={code}&2d=1'"); time.sleep(1.5)
    B = pg.frame_locator('#b')
    B.locator('.nm[data-no="02"]').click(); B.locator('#key').fill('3691'); B.locator('#key2').fill('3691'); B.locator('#kok').click(); time.sleep(1.5)
    b = fr('uid=B')
    check(B.locator('svg.t2d image').count() == 1, '친구 화면에도 A 사진이 보임')
    P = f'classes/{code}'
    r = b.evaluate(f"""(async()=>{{const o=[];
      const t=async f=>{{try{{await f();o.push('OK')}}catch(e){{o.push('NO')}}}};
      await t(()=>FB.update('{P}',{{'items/{SEASON}/{iid}':null,'big/{SEASON}/{iid}':null}}));
      await t(()=>FB.set('{P}/items/{SEASON}/{iid}/cap','바꿈'));
      await t(()=>FB.set('{P}/big/{SEASON}/{iid}','data:image/png;base64,AAAA'));
      await t(()=>FB.set('{P}/items/{SEASON}/zz',{{no:'01',n:'김민지',uid:'B',k:'photo',th:'data:image/png;base64,AA',at:1}}));
      await t(()=>FB.set('{P}/meta/open',false));
      await t(()=>FB.set('{P}/big/{SEASON}/lonely','data:image/png;base64,AAAA'));
      return o.join(',')}})()""")
    check(r == 'NO,NO,NO,NO,NO,NO', '남의 사진 빼기·고치기·큰 그림 덮기·남 이름으로 걸기·설정 바꾸기·사진 없이 큰 그림만 → 모두 거절 (' + r + ')')

    print('⑤ 크게 보기 · 한 줄 고치기')
    a.evaluate(f"pick('{iid}')"); time.sleep(.6)
    src = A.locator('#fbig').get_attribute('src')
    check(src.startswith('data:image/') and len(src) == len(big), '액자에 큰 그림 불러옴')
    pg.screenshot(path=os.path.join(SHOTS, 'frame.png'), clip={'x': 1000, 'y': 0, 'width': 1000, 'height': 860})
    pg.on('dialog', lambda dl: dl.accept('축구 대회 결승!') if dl.type == 'prompt' else dl.accept())
    A.locator('#ecap').click(); time.sleep(.8)
    check(DB()['classes'][code]['items'][SEASON][iid]['cap'] == '축구 대회 결승!', '내 사진 한 줄 고치기')

    print('⑥ 교사: 숨기기 → 사라짐 → 보이기')
    T.locator('.ttabs [data-t="items"]').click(); time.sleep(.6)
    T.locator(f'[data-hid="{iid}"]').click(); time.sleep(.8)
    check(n2d() == 0 and B.locator('svg.t2d image').count() == 0, '숨기면 학생·친구 나무에서 빠짐')
    check(A.locator('.mi.hid em').count() == 1, "본인 목록에 '선생님이 숨겼어요'")
    T.locator(f'[data-hid="{iid}"]').click(); time.sleep(.8)
    check(n2d() == 1, '보이기 → 다시 걸림')
    pg.screenshot(path=os.path.join(SHOTS, 'teacher_items.png'), clip={'x': 0, 'y': 0, 'width': 1000, 'height': 860})

    print('⑥-2 선생님 사진 여러 장 올리기')
    T.locator('#tAddP').click(); time.sleep(.3)
    T.locator('#tfile').set_input_files([PHOTO, ART]); time.sleep(4)
    T.locator('#tcap').fill('우리 반 단체 사진'); T.locator('#thang').click(); time.sleep(1.2)
    tits = {k: v for k, v in DB()['classes'][code]['items'][SEASON].items() if v['no'] == '00'}
    check(len(tits) == 2 and all(v['n'] == '선생님' for v in tits.values()), '선생님 사진 2장 (번호 00 · 🎓 선생님)')
    check(all(k in DB()['classes'][code]['big'][SEASON] for k in tits), '선생님 사진 큰 그림도 저장')
    check(n2d() == 3 and B.locator('svg.t2d image').count() == 3, '학생·친구 나무에 선생님 사진도 걸림')
    r4 = b.evaluate(f"""(async()=>{{try{{await FB.set('{P}/items/{SEASON}/fake',{{no:'00',n:'선생님',uid:'B',k:'photo',th:'data:image/png;base64,AA',at:1}});return 'OK'}}catch(e){{return 'NO'}}}})()""")
    check(r4 == 'NO', '학생이 선생님 이름으로 걸기 → 거절')
    tid = list(tits.keys())[0]
    a.evaluate(f"pick('{tid}')"); time.sleep(.4)
    check('🎓 선생님' in A.locator('.plate').inner_text() and A.locator('#edel').count() == 0, '학생 액자: 🎓 선생님 표시 · 빼기 단추 없음'); a.evaluate('closeModal()')
    up = {f'items/{SEASON}/{k}': None for k in tits}; up.update({f'big/{SEASON}/{k}': None for k in tits})
    fr('teacher.html').evaluate(f"FB.update('{P}', {json.dumps(up)})"); time.sleep(.6)

    print('⑦ 계절 바꾸기(고정) → 새 나무 · 지난 계절 탭')
    NEXT = {'spring': 'summer', 'summer': 'autumn', 'autumn': 'winter', 'winter': 'spring'}[SEASON]
    T.locator('.ttabs [data-t="set"]').click(); time.sleep(.6)
    check(T.locator('#rcBox').inner_text().find('보안 규칙') >= 0, '설정 탭에 🛡️ 보안 규칙 카드')
    T.locator(f'[data-season="{NEXT}"]').click(); time.sleep(1.2)
    check(a.evaluate('S.cur') == NEXT and a.evaluate('S.view') == NEXT, f'학생 화면이 {NEXT} 로 따라감')
    check(n2d() == 0, '새 계절 나무는 비어 있음')
    check(A.locator(f'.stabs [data-s="{SEASON}"]').count() == 1, '지난 계절 탭이 생김')
    A.locator('#addP').click(); time.sleep(.3)
    A.locator('#file').set_input_files(ART); time.sleep(2)
    A.locator('#hang').click(); time.sleep(1.5)
    check(len(DB()['classes'][code]['items'][NEXT]) == 1, f'{NEXT} 나무에 1개 (투명 PNG)')
    A.locator(f'.stabs [data-s="{SEASON}"]').click(); time.sleep(1)
    check(n2d() == 1 and A.locator('#addP').count() == 0, '지난 계절 탭: 보기만(올리기 단추 없음)')
    a.evaluate(f"pick('{iid}')"); time.sleep(.5)
    check(A.locator('#ecap').count() == 0, '지난 계절 내 사진: 고치기 단추 없음'); a.evaluate('closeModal()')

    print('⑦-2 📥 사진·그림 한꺼번에 받기 (교사)')
    T.locator('.ttabs [data-t="items"]').click(); time.sleep(.6)
    check(T.locator('#zipOne').count() == 1 and T.locator('#zipAll').count() == 1, '사진 관리에 한꺼번에 받기 단추 두 개')
    zr = fr('teacher.html').evaluate('''(async()=>{ const r = await buildPhotoZip(SEASON_KEYS.concat(['home'])); if (!r) return null;
      const z = await JSZip.loadAsync(r.blob), names = Object.keys(z.files).filter(n=>!z.files[n].dir), f = await z.file(names[0]).async('uint8array');
      const one = await buildPhotoZip([S0]); const z1 = await JSZip.loadAsync(one.blob);
      return {n: r.n, miss: r.miss, names, jpg: f[0]===0xFF && f[1]===0xD8, one: Object.keys(z1.files)}; })()'''.replace('S0', repr(NEXT)))
    print('    ', zr)
    check(zr and zr['n'] >= 2 and zr['miss'] == 0 and zr['jpg'], '모두 받기: 큰 그림 원본을 JPG 로')
    check(zr and any(n.startswith(SEASONS_KO[SEASON] + '/') for n in zr['names']) and any(n.startswith(SEASONS_KO[NEXT] + '/') for n in zr['names']), '계절별 폴더')
    check(zr and len(zr['one']) == 1 and zr['one'][0].startswith('01_김민지_1_') and zr['one'][0].endswith('.jpg'), '한 계절만: 폴더 없이 번호_이름_순서')
    T.locator('.ttabs [data-t="set"]').click(); time.sleep(.6)

    print('⑦-3 🎬 유튜브 영상 링크')
    A.locator(f'.stabs [data-s="{NEXT}"]').click(); time.sleep(.8)
    A.locator('#addP').click(); time.sleep(.3)
    A.locator('#ytu').fill('그냥 글자'); time.sleep(.8)
    check('유튜브 영상 주소가 아니에요' in A.locator('#pinfo').inner_text() and A.locator('#hang').is_disabled(), '영상 주소가 아니면 안내·걸기 막힘')
    A.locator('#ytu').fill('https://youtu.be/dQw4w9WgXcQ?si=abc'); time.sleep(2.5)
    check(not A.locator('#hang').is_disabled() and '영상' in A.locator('#pinfo').inner_text() and '빨간 카드' not in A.locator('#pinfo').inner_text(), '유튜브 주소 → 진짜 썸네일에 ▶ 그려 미리보기')
    A.locator('#cap').fill('우리 반 노래'); A.locator('#hang').click(); time.sleep(1.2)
    yv = [(k, v) for k, v in DB()['classes'][code]['items'][NEXT].items() if v.get('yt')]
    check(len(yv) == 1 and yv[0][1]['yt'] == 'dQw4w9WgXcQ' and yv[0][1]['th'].startswith('data:image/') and yv[0][0] not in ((DB()['classes'][code].get('big') or {}).get(NEXT) or {}), '영상 번호만 저장(큰 그림 없음)·썸네일은 그림')
    r5 = a.evaluate(f"""(async()=>{{try{{await FB.set('{P}/items/{NEXT}/badyt',{{no:'01',n:'김민지',uid:FB.uid,k:'photo',th:'data:image/png;base64,AA',at:Date.now(),yt:'javascript:x'}});return 'OK'}}catch(e){{return 'NO'}}}})()""")
    check(r5 == 'NO', '규칙: 이상한 영상 번호 거절')
    a.evaluate(f"pick('{yv[0][0]}')"); time.sleep(.5)
    check(A.locator('#ytplay').count() == 1 and (A.locator('.ytout').get_attribute('href') or '').endswith('dQw4w9WgXcQ'), '누르면 액자에 ▶ 큰 썸네일 + 유튜브에서 보기')
    A.locator('#ytplay').click(); time.sleep(.4)
    src = A.locator('#ytbox iframe').get_attribute('src') or ''
    check(src.startswith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ') and 'autoplay=1' in src, '▶ 누르면 그 자리에서 재생(nocookie 퍼가기)')
    a.evaluate('closeModal()')
    a.evaluate(f"pick('{yv[0][0]}')"); time.sleep(.5); A.locator('#edel').click(); time.sleep(.8)
    check(not any(v.get('yt') for v in (DB()['classes'][code].get('items', {}).get(NEXT) or {}).values()), '영상도 빼기 됨')

    print('⑧ 개수 제한 · 감상 모드')
    T.locator('#lim').fill('1'); T.locator('#lim').dispatch_event('change'); time.sleep(.6)
    a.evaluate("S.view=S.cur;refresh()"); time.sleep(.6)
    A.locator('#addP').click(); time.sleep(.4)
    check(A.locator('#file').count() == 0, '개수가 차면 올리기 창이 안 열림')
    T.locator('[data-tog="locked"]').check(); time.sleep(.6)
    nid = list(DB()['classes'][code]['items'][NEXT].keys())[0]
    r3 = a.evaluate(f"""(async()=>{{try{{await FB.update('{P}',{{'items/{NEXT}/{nid}':null,'big/{NEXT}/{nid}':null}});return 'OK'}}catch(e){{return 'NO'}}}})()""")
    check(r3 == 'NO', '감상 모드에서는 내 것도 못 뺌(규칙)')
    check('감상' in A.locator('#acts').inner_text(), '학생 화면 감상 안내')
    T.locator('[data-tog="locked"]').uncheck(); time.sleep(.4)

    print('⑨ 내 것 빼기')
    a.evaluate(f"pick('{nid}')"); time.sleep(.5)
    A.locator('#edel').click(); time.sleep(.8)
    check(NEXT not in DB()['classes'][code].get('items', {}) and NEXT not in DB()['classes'][code].get('big', {}), '빼기: items·big 함께 지움')
    pg.screenshot(path=os.path.join(SHOTS, 'all.png'))
    T.locator(f'[data-season="auto"]').click(); time.sleep(.6)
    print('⑨-2 🏠 집 미술관 · 🖼️ 광장 갤러리')
    T.locator('#lim').fill('6'); T.locator('#lim').dispatch_event('change'); time.sleep(.4)
    a.evaluate('closeModal()'); A.locator('#addA').click(); time.sleep(.3)
    A.locator('#file').set_input_files(ART); time.sleep(2)
    A.locator('#cap').fill('바다 친구 돌고래'); A.locator('#hang').click(); time.sleep(1.2)
    hm = DB()['classes'][code].get('home', {}).get('01', {})
    check(len(hm) == 1 and not list(hm.values())[0].get('plaza'), '작품 → 내 집에 1점 (광장 안 고름)')
    hid1 = list(hm.keys())[0]
    check(hid1 in DB()['classes'][code].get('hbig', {}).get('01', {}), '집 작품 큰 그림(hbig) 저장')
    a.evaluate('closeModal()'); time.sleep(.2)
    check(A.locator('#mine .gfr').count() == 1, "학생 '내 집 미술관' 목록에 1점")
    A.locator('#vMy').click(); time.sleep(.5)
    check(A.locator('.modal .gfr').count() == 1, '2D: 🏠 내 집 미술관 창에 액자 1점')
    A.locator('.modal .gfr').first.click(); time.sleep(.6)
    A.locator('#aPl').click(); time.sleep(.8)
    check(DB()['classes'][code]['home']['01'][hid1].get('plaza') is True, '[🖼️ 광장에도 전시] → plaza')
    r5 = b.evaluate(f"""(async()=>{{const o=[];const t=async f=>{{try{{await f();o.push('OK')}}catch(e){{o.push('NO')}}}};
      await t(()=>FB.set('{P}/home/01/{hid1}/plaza',null));
      await t(()=>FB.update('{P}',{{'home/01/{hid1}':null,'hbig/01/{hid1}':null}}));
      await t(()=>FB.set('{P}/hbig/01/{hid1}','data:image/png;base64,AAAA'));
      await t(()=>FB.set('{P}/home/01/zz',{{no:'01',n:'김민지',uid:'B',th:'data:image/png;base64,AA',at:1}}));
      await t(()=>FB.set('{P}/home/02/zz',{{no:'02',n:'김민지',uid:'B',th:'data:image/png;base64,AA',at:1}}));
      return o.join(',')}})()""")
    check(r5 == 'NO,NO,NO,NO,NO', '친구 집 작품 내리기·빼기·큰 그림 덮기·친구 집에 걸기·이름 속이기 → 모두 거절 (' + r5 + ')')
    T.locator('.ttabs [data-t="items"]').click(); time.sleep(.5); T.locator('[data-ps="home"]').click(); time.sleep(.5)
    check(T.locator('[data-hpl]').count() == 1, '교사 🏠 집 작품 탭에 1점')
    T.locator('#tAddH').click(); time.sleep(.3)
    T.locator('#tfile').set_input_files([PHOTO]); time.sleep(2.5)
    T.locator('#thang').click(); time.sleep(1)
    t00 = DB()['classes'][code]['home'].get('00', {})
    check(len(t00) == 1 and list(t00.values())[0]['plaza'] is True and list(t00.values())[0]['n'] == '선생님', '🎓 선생님 작품 → 광장(home/00)')
    B.locator('#vPlaza').click(); time.sleep(.5)
    check(B.locator('.modal .gfr').count() == 2 and '🎓 선생님' in B.locator('.modal').inner_text(), '친구 화면 🖼️ 광장 갤러리: 2점 (학생·선생님)')
    b.evaluate('closeModal()')
    T.locator(f'[data-hhid="01|{hid1}"]').click(); time.sleep(.6)
    B.locator('#vPlaza').click(); time.sleep(.4)
    check(B.locator('.modal .gfr').count() == 1, '교사가 숨기면 광장에서 빠짐'); b.evaluate('closeModal()')
    T.locator(f'[data-hhid="01|{hid1}"]').click(); time.sleep(.5)
    print('규칙 거절 수:', pg.evaluate('window.__DB.denied||0'))

    print('⑩ 3D: TV · 학생 (따로 연 창, 같은 데이터)')
    snap = json.dumps(DB())
    def page3d(url, w=1280, h=720, init=''):
        q = br.new_page(viewport={'width': w, 'height': h}) if False else ctx.new_page()
        q.set_viewport_size({'width': w, 'height': h})
        q.add_init_script('window.__DB={data:' + snap + ',subs:[]};' + init)
        q.on('pageerror', lambda e: errs.append('PAGEERR3D ' + str(e)))
        q.goto(f'http://localhost:{PORT}/' + url)
        for _ in range(60):   # 3D 라이브러리를 처음 불러오는 데 시간이 걸린다 → 나무가 생길 때까지
            time.sleep(.5)
            try:
                if q.evaluate("(window.V&&V.t3&&V.t3.count()>0)||(window.S&&S.t3&&S.t3.count()>0)||!!document.querySelector('.qr.hidden')"): break
            except Exception: pass
        time.sleep(1.5); return q
    tvp = page3d(f'tree.html?uid=TV&c={code}')
    check(tvp.evaluate('V.t3 ? V.t3.count() : -1') == 1, 'TV 3D 나무에 1개')
    check(tvp.locator('#cnt').inner_text().endswith('1개'), 'TV 개수 표시')
    tvp.screenshot(path=os.path.join(SHOTS, 'tv3d.png'))
    xy = tvp.evaluate(f"V.t3.setAuto(false), V.t3.screenOf('{iid}')"); time.sleep(.3)
    xy = tvp.evaluate(f"V.t3.screenOf('{iid}')")
    tvp.mouse.click(xy['x'], xy['y']); time.sleep(.8)
    check(tvp.locator('.framesheet').count() == 1, 'TV: 3D 오너먼트를 누르면 액자로 크게')
    tvp.screenshot(path=os.path.join(SHOTS, 'tv3d_frame.png'))
    tvp.evaluate('closeModal()')
    check(tvp.evaluate('V.t3.houseCount()') == 3 and tvp.evaluate('V.t3.easelCount()') == 2, 'TV 3D: 집 3채(명단) · 광장 이젤 2개')
    tvp.evaluate("V.t3.lookHouse('01')"); time.sleep(2.2); tvp.screenshot(path=os.path.join(SHOTS, 'tv3d_look.png'))
    hp = tvp.evaluate("V.t3.screenOfHouse('01')"); tvp.mouse.click(hp['x'], hp['y']); time.sleep(1.5)
    check(tvp.evaluate('V.t3.inHouse()') == '01' and tvp.evaluate('V.t3.frameCount()') == 1 and tvp.locator('#hbar').is_visible(), 'TV: 집을 누르면 집 안 미술관(액자 1점)')
    tvp.screenshot(path=os.path.join(SHOTS, 'tv3d_house.png'))
    fp = tvp.evaluate('V.t3.screenOfFrame(0)'); tvp.mouse.click(fp['x'], fp['y']); time.sleep(.8)
    check(tvp.locator('.framesheet').count() == 1 and '돌고래' in tvp.locator('.plate').inner_text(), '집 안 액자를 누르면 크게 (큰 그림 hbig)')
    tvp.evaluate('closeModal()'); tvp.locator('#hout').click(); time.sleep(.6)
    check(tvp.evaluate('V.t3.inHouse()') == '', '🚪 밖으로')
    tvp.screenshot(path=os.path.join(SHOTS, 'tv3d_village.png'));
    print('⑩-2 🚶 둘러보기(1인칭)')
    check(tvp.locator('#walk').is_visible(), 'TV: 🚶 둘러보기 단추')
    tvp.locator('#walk').click(); time.sleep(.6)
    p0 = tvp.evaluate('V.t3.walkPos()')
    check(tvp.evaluate('V.t3.getMode()') == 'walk' and tvp.locator('.w3joy').is_visible() and abs((p0['x']**2 + p0['z']**2) ** .5 - 17) < .5, '켜면 나무에서 17 떨어진 땅 위 · 조이스틱 보임')
    tvp.locator('#stage canvas').click(position={'x': 300, 'y': 400}); tvp.keyboard.down('KeyW'); time.sleep(4); tvp.keyboard.up('KeyW')
    p1 = tvp.evaluate('V.t3.walkPos()'); r1 = (p1['x']**2 + p1['z']**2) ** .5
    check(3.5 < r1 < 15, f'W 로 나무 쪽으로 걷다가 나무에 부딪혀 멈춤 (거리 {r1:.1f})')
    tvp.keyboard.down('Space'); time.sleep(2); tvp.keyboard.up('Space')
    check(tvp.evaluate('V.t3.walkPos().y') > 4, 'Space 로 날아오름')
    tvp.screenshot(path=os.path.join(SHOTS, 'tv3d_walk.png'))
    found = tvp.evaluate("(async()=>{for(let a=0;a<6.3;a+=.05){V.t3.walkPos({x:Math.sin(a)*19.9,z:Math.cos(a)*19.9,yaw:a});await new Promise(r=>setTimeout(r,60));const b=document.querySelector('.w3prompt');if(b&&!b.classList.contains('hidden')&&b.textContent.includes('김민지'))return b.textContent}return ''})()")
    check('김민지' in found and '들어가기' in found, '집 문 앞에서 [🏠 김민지의 미술관 들어가기] (' + found + ')')
    tvp.screenshot(path=os.path.join(SHOTS, 'tv3d_walk_door.png'))
    tvp.locator('.w3prompt').click(); time.sleep(1.2)
    pin = tvp.evaluate('V.t3.walkPos()')
    check(tvp.evaluate('V.t3.inHouse()') == '01' and tvp.locator('#hbar').is_visible() and abs(pin['z'] - 4.6) < .5, '들어가기 → 집 안 미술관에서 걷기(🚪 띠도 보임)')
    tvp.keyboard.down('KeyW'); time.sleep(3); tvp.keyboard.up('KeyW')
    check(tvp.evaluate('V.t3.walkPos().z') > -5.5, '집 안: 벽을 뚫지 않음')
    tvp.screenshot(path=os.path.join(SHOTS, 'tv3d_walk_room.png'))
    tvp.locator('#hout').click(); time.sleep(.8)
    po = tvp.evaluate('V.t3.walkPos()'); ro = (po['x']**2 + po['z']**2) ** .5
    check(tvp.evaluate('V.t3.inHouse()') == '' and 17 < ro < 20, f'🚪 밖으로 → 그 집 문 앞(거리 {ro:.1f})')
    tvp.locator('#walk').click(); time.sleep(.6)
    check(tvp.evaluate('V.t3.getMode()') == 'orbit' and tvp.locator('.w3joy').is_hidden(), '다시 누르면 자동 보기')
    tvp.close()
    vp = page3d(f'tree.html?uid=TV2&c={code}&view=1&nm=0')
    check(vp.locator('#qr').is_hidden(), '감상 페이지: QR 없음')
    vp.evaluate(f"pick('{iid}')"); time.sleep(.4)
    check('김민지' not in vp.locator('.plate').inner_text(), '이름 가림(nm=0): 번호만'); vp.close()
    # 시험 창들은 한 브라우저라 저장소를 같이 씀(마지막은 B) → 이 기기는 A 라고 적어 둔다(실제 아이패드는 기기마다 따로)
    sp = page3d(f'index.html?uid=A&c={code}', 1024, 1366, "localStorage.setItem('st_me_" + code + "', JSON.stringify('01'));localStorage.removeItem('st_2d');")
    check(sp.evaluate('S.me') == '01', '새 창으로 열어도 같은 기기라 바로 들어감')
    check(sp.evaluate('S.t3 ? S.t3.count() : -1') == 1, '학생(아이패드 세로) 3D 나무에 1개')
    sp.screenshot(path=os.path.join(SHOTS, 'student3d_ipad.png'))
    sp.locator('#walk').click(); time.sleep(1)
    check(sp.evaluate('S.t3.getMode()') == 'walk' and sp.locator('.w3joy').is_visible(), '학생 아이패드: 🚶 둘러보기')
    sp.screenshot(path=os.path.join(SHOTS, 'student3d_walk.png')); sp.close()
finally:
    srv.kill()
real = [e for e in errs if 'PERMISSION_DENIED' not in e and 'denied' not in e]
print('ERRORS:', real[:8])
print(f'\n통과 {len(ok)} · 실패 {len(bad)}')
print('모두 통과 ✅' if not bad and not real else '실패가 있어요 ❌')
