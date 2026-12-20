"""크리스마스트리(xmas-tree) Firebase 내보내기 JSON → 사계절 나무(seasontree) 가져오기 JSON

쓰는 법
  python3 migrate.py 크리스마스_내보내기.json [옮길 학급코드 ...]

  - 크리스마스_내보내기.json: Firebase 콘솔(xmas-tree 프로젝트) → Realtime Database → 맨 위 ⋮ → 'JSON 내보내기'로 받은 파일
  - 학급코드를 안 적으면 안에 있는 학급을 모두 옮긴다.

만드는 파일 (out/ 폴더)
  학급마다 classes_{코드}_xmas.json 하나. 시즌트리 Firebase 콘솔에서
  'classes/{코드}' 노드를 열고 ⋮ → 'JSON 가져오기'를 하면 안 된다(그 반의 다른 계절 사진이 지워짐).
  대신 이 파일은 크리스마스 부분(xitems·letters·sent·deliv·mailbox·reports)만 들어 있으니,
  각 하위 노드(classes/{코드}/xitems 등)에 하나씩 가져오기를 하거나, Claude에게 넘겨서 한 번에 넣는다.
  시즌트리에 같은 학급코드가 아직 없으면 classes_{코드}_new_class.json(명단·학급 정보 포함)을
  classes/{코드}에 그대로 가져오면 된다.

바꾸는 것
  items → xitems (시즌트리 안에서 크리스마스 오너먼트·선물·카드·스티커 자리)
  학생 기기 로그인(uid)은 Firebase 프로젝트마다 달라서 옮길 수 없다. 학생은 시즌트리에서
  자기 번호를 다시 고르면 되고, 옮긴 작품은 선생님 화면에서 관리한다.
"""
import json
import os
import sys

XMAS_ONLY = ['xitems', 'letters', 'sent', 'deliv', 'mailbox', 'reports']


def convert_class(c):
    out = {}
    if 'items' in c:
        out['xitems'] = c['items']
    for k in XMAS_ONLY[1:]:
        if k in c:
            out[k] = c[k]
    return out


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    data = json.load(open(sys.argv[1], encoding='utf-8'))
    classes = data.get('classes', data)
    want = sys.argv[2:] or list(classes.keys())
    os.makedirs('out', exist_ok=True)
    for code in want:
        if code not in classes:
            print('없는 학급코드:', code)
            continue
        c = classes[code]
        x = convert_class(c)
        p = os.path.join('out', 'classes_%s_xmas.json' % code)
        json.dump(x, open(p, 'w', encoding='utf-8'), ensure_ascii=False)
        new_class = dict(x)
        for k in ['meta', 'roster', 'keys']:
            if k in c:
                new_class[k] = c[k]
        p2 = os.path.join('out', 'classes_%s_new_class.json' % code)
        json.dump(new_class, open(p2, 'w', encoding='utf-8'), ensure_ascii=False)
        n = {k: len(v) if isinstance(v, dict) else 1 for k, v in x.items()}
        print(code, (c.get('meta') or {}).get('name', ''), '→', n)
    print('완료: out/ 폴더를 확인하세요.')


if __name__ == '__main__':
    main()
