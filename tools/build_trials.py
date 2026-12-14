# build_trials.py - 체험단소식 공개 목록(data/trials.json) 만들기 (2026-12-02, Claude)
# 입력: D:\AI_Team\insta\체험단조사\verified.json (원본과 대조한 내부 목록, 메모 포함)
# 출력: data/trials.json — 공개해도 되는 칸만. 아래 검사를 통과한 항목만 넣고, 걸린 항목은 이유와 함께 보고(보류)
# 안전장치: 결과가 형식 검사를 통과하지 못하거나, 기존 공개 목록보다 항목 수가 절반 넘게 줄면 파일을 바꾸지 않음
#          (정상 마감은 목록에서 빠지지 않고 '마감'으로 남으므로 이 감소에 해당하지 않음)
# 사용: py -3 tools/build_trials.py            → 검사 후 data/trials.json 갱신
#       py -3 tools/build_trials.py --check    → 검사만
import json, re, sys, pathlib, datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path(r'D:\AI_Team\insta\체험단조사\verified.json')
OUT = ROOT / 'data' / 'trials.json'
PUBLIC = ['id', 'brand', 'account', 'title', 'category', 'type', 'region', 'item', 'start', 'end', 'announce', 'announce_how',
          'people', 'channel', 'mission', 'how', 'condition', 'cost', 'apply', 'post', 'source', 'checked']
CATS = {'세차용품', '차량용품', '방문 체험', '무료 증정 이벤트'}
TYPES = {'배송형', '방문형', '응모형'}
# 신청·원본 링크로 허용하는 곳 (그 밖의 주소는 보류 → 대표에게 보고)
DOMAINS = ('instagram.com', 'getcha.kr', 'naver.com', 'naver.me', 'forms.gle', 'docs.google.com', 'revu.net',
           'reviewnote.co.kr', 'gangnam-mat.com', 'dinnerqueen.net', 'gyeon.co.kr', 'gyeonquartz.co.kr', 'sonax.co.kr', 'theclass.co.kr',
           # 2026-12-07 대표 지시로 넓힘: 국내 체험단 모집 사이트 (접속·사이트 이름 확인함). 한글 주소는 퓨니코드로 적음
           'xn--939au0g4vj8sq.net',      # 강남맛집.net (실제 신청 주소. gangnam-mat.com은 접속 안 됨)
           'xn--o39a04kpnjo4k9hgflp.com', # 가보자체험단
           'ddok.it', 'mrblog.net', 'seoulouba.co.kr', '4blog.net', 'reviewplace.co.kr', 'ringble.co.kr', 'chvu.co.kr',
           'tble.kr', 'cometoplay.kr', 'modublog.co.kr', 'popomon.com', 'storyn.kr', 'dailyview.kr', 'real-review.kr',
           'noww.kr',                     # 나우체험단 (2026-12-10 대표 허용, 덱스워시 운양점 공고)
           'modan.kr')                    # 모두의체험단 (2026-12-14 대표 허용, 홍세차장 동작구 공고)
DATE = re.compile(r'^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$')
ID = re.compile(r'^[a-z0-9][a-z0-9-]{2,60}$')

def url_ok(u):
    m = re.match(r'^https://([^/\s"\'<>]+)(/[^\s"\'<>]*)?$', u or '')
    if not m: return False
    host = m.group(1).lower().split(':')[0]
    return any(host == d or host.endswith('.' + d) for d in DOMAINS)

def check(x):
    why = []
    for k in ('id', 'brand', 'title', 'category', 'type', 'apply', 'checked'):
        if not x.get(k): why.append(f'{k} 없음')
    if x.get('id') and not ID.match(x['id']): why.append('id 형식')
    if x.get('category') and x['category'] not in CATS: why.append('분류 값')
    if x.get('type') and x['type'] not in TYPES: why.append('참여 유형 값')
    if x.get('type') == '방문형' and not x.get('region'): why.append('방문형인데 지역 없음')
    for k in ('start', 'end', 'announce', 'checked'):
        if x.get(k) and not DATE.match(str(x[k])): why.append(f'{k} 날짜 형식')
    if x.get('start') and x.get('end') and x['start'][:10] > x['end'][:10]: why.append('시작이 마감보다 늦음')
    for k in ('apply', 'post'):
        if x.get(k) and not url_ok(x[k]): why.append(f'{k} 주소가 허용 목록 밖')
    if not x.get('end') and not x.get('checked'): why.append('마감도 확인 시각도 없음')
    if x.get('people') is not None and not (isinstance(x['people'], int) and 0 < x['people'] < 100000): why.append('인원 값')
    for k, v in x.items():
        if isinstance(v, str) and re.search(r'예시|시안|test|시험', v, re.I) and k not in ('memo',): why.append(f'{k}에 예시/시험 표시')
    return why

def main():
    src = json.loads(SRC.read_text(encoding='utf-8'))
    ok, held, seen = [], [], set()
    for x in src.get('items', []):
        if x.get('test') or x.get('hidden'): held.append((x.get('id'), '시험/비공개 표시')); continue
        why = check(x)
        if x.get('id') in seen: why.append('id 중복')
        key = (x.get('brand'), x.get('title'), str(x.get('end', ''))[:10])
        if key in seen: why.append('같은 업체·제목·마감 중복')
        if why: held.append((x.get('id'), ', '.join(why))); continue
        seen.add(x['id']); seen.add(key)
        pub = {k: x[k] for k in PUBLIC if x.get(k) not in (None, '')}
        # 작은 사진(업체 공식 게시물 첫 장, tools/fetch_trial_images.py 가 저장). no_img 이면 안 씀
        if not x.get('no_img') and (ROOT / 'data' / 'trials-img' / f"{x['id']}-s.jpg").exists() and (ROOT / 'data' / 'trials-img' / f"{x['id']}.jpg").exists():
            pub['img'] = f"data/trials-img/{x['id']}"
        ok.append(pub)
    now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).strftime('%Y-%m-%d %H:%M')
    out = {'updated': max([x['checked'] for x in ok] or [now]), 'built': now, 'items': ok}
    print(f'통과 {len(ok)}건, 보류 {len(held)}건')
    for i, w in held: print(f'  보류 {i}: {w}')
    if '--check' in sys.argv: return
    if OUT.exists():
        old = json.loads(OUT.read_text(encoding='utf-8'))
        if len(old.get('items', [])) >= 4 and len(ok) < len(old['items']) / 2:
            print(f'중단: 공개 항목이 {len(old["items"])} → {len(ok)}건으로 절반 넘게 줄어듦(오작동 의심). 파일을 바꾸지 않음'); sys.exit(2)
    OUT.parent.mkdir(exist_ok=True)
    text = json.dumps(out, ensure_ascii=False, indent=1)
    json.loads(text)
    OUT.write_text(text + '\n', encoding='utf-8')
    print(f'저장: {OUT}')

if __name__ == '__main__':
    main()
