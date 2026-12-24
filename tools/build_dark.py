# -*- coding: utf-8 -*-
"""빡세 다크모드 CSS 만들기 (2026-12-10 Claude, 대표 요청 '다크모드 가안')

각 화면의 원래 CSS(페이지 안 <style>, 공용 css 파일, js가 넣는 CSS)를 읽어
색이 들어간 규칙만 골라 어두운 색으로 바꾼 같은 규칙을
`html[data-theme=dark]` 아래에 다시 적어 css/dark/*.css 로 냄.

- 원본 CSS를 고치면 이 도구를 다시 돌리면 됨:  python tools/build_dark.py
- 손으로 다듬을 곳은 아래 FIX(화면별 덧붙임)에 적음. 결과 파일은 손으로 고치지 않음.
- 켜고 끄기는 js/theme.js (휴대폰 설정 따라가기 + 이 기기에서 고른 값 + ?theme=dark 미리보기)
"""
import colorsys, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'css', 'dark')
P = 'html[data-theme=dark]'

# 화면 이름 → 원본 CSS (순서대로, 뒤에 오는 게 이김)
PAGES = {
    'index':  ['index.html'],
    'map':    ['map.html', 'css/teal-light.css'],
    'events': ['events.html', 'css/teal-light.css'],
    'community': ['community.html', 'css/teal-light.css'],
    'goods':  ['goods.html', 'css/teal-light.css'],
    'mypage': ['mypage.html', 'css/teal-light.css'],
    'login':  ['login.html'],
    'join':   ['join.html'],
    'seo':    ['css/seo.css', 'css/teal-light.css', 'css/ww.css'],
    'common': ['js/feedback.js', 'js/ev.js', 'js/backexit.js', 'js/install.js'],   # js가 넣는 창들
}

# ── 색 바꾸기 ─────────────────────────────────────────
NAMED = {'white': (255, 255, 255), 'black': (0, 0, 0), '#fff': (255, 255, 255), '#000': (0, 0, 0)}


def parse_color(s):
    s = s.strip().lower()
    if s in NAMED:
        return NAMED[s] + (None,)
    m = re.fullmatch(r'#([0-9a-f]{3,8})', s)
    if m:
        h = m.group(1)
        if len(h) in (3, 4):
            h = ''.join(c * 2 for c in h)
        r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
        a = round(int(h[6:8], 16) / 255, 3) if len(h) == 8 else None
        return r, g, b, a
    m = re.fullmatch(r'rgba?\(([^)]*)\)', s)
    if m:
        p = [x.strip() for x in re.split(r'[ ,/]+', m.group(1)) if x.strip()]
        try:
            r, g, b = (float(x) for x in p[:3])
            a = p[3] if len(p) > 3 else None
            if a is not None:
                a = float(a[:-1]) / 100 if a.endswith('%') else float(a)
            return int(r), int(g), int(b), a
        except ValueError:
            return None
    return None


def fmt(r, g, b, a):
    r, g, b = (max(0, min(255, round(v))) for v in (r, g, b))
    if a is None or a >= 1:
        return '#%02X%02X%02X' % (r, g, b)
    return 'rgba(%d,%d,%d,%s)' % (r, g, b, ('%.3f' % a).rstrip('0').rstrip('.'))


def lum(r, g, b):
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255


def recolor(rgb, kind):
    """kind: bg(바탕) / fg(글자·아이콘) / line(테두리)"""
    r, g, b, a = rgb
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    L = lum(r, g, b)
    if kind == 'bg':
        if a is not None and a < .2 and L < .3:      # 옅은 검은 그림자·덮개 → 옅은 흰 덮개
            return fmt(255, 255, 255, a * .9)
        if L > .9:                                    # 흰·아주 밝은 바탕 → 어두운 청록빛 판 (흰 카드가 바탕보다 조금 밝게)
            nl = .075 + (L - .9) * .6
            h, s2 = 165 / 360, .16                  # 따뜻한 흰색·청록빛 흰색 모두 같은 청록빛 어둠으로
        elif L > .6:                                  # 옅은 색 바탕(고른 칩 등) → 어두운 색 바탕
            nl = .16 + (.9 - L) * .35
            s2 = min(s * .8, .4)
        elif L > .3:                                  # 중간 강조 바탕(청록 버튼 등) → 그대로 조금 밝게
            return fmt(*[v * 1.0 for v in (r, g, b)], a)
        else:                                         # 이미 어두운 바탕(배너·로고) → 바탕보다 살짝 밝게
            nl = max(l, .16) + .03
            s2 = s
        r2, g2, b2 = colorsys.hls_to_rgb(h, nl, s2)
        return fmt(r2 * 255, g2 * 255, b2 * 255, a)
    if kind == 'line':
        if L > .55:
            r2, g2, b2 = colorsys.hls_to_rgb(h, .25 + (1 - L) * .2, min(s, .2))
            return fmt(r2 * 255, g2 * 255, b2 * 255, a)
        if L < .25 and a is not None:                 # 반투명 검은 선 → 반투명 흰 선
            return fmt(255, 255, 255, a)
        return fmt(r, g, b, a)
    # fg
    if L > .85:                                       # 흰 글자는 그대로 (진한 버튼 위)
        return fmt(r, g, b, a)
    if L < .55:                                       # 어두운 글자 → 밝은 글자 (색조 유지)
        if s < .35:                                   # 회색빛 글자 → 밝은 회색빛
            nl = max(1 - l * .75, .62)
        else:                                         # 색 글자(청록·주황) → 같은 색조의 밝은 색
            nl = .66
        r2, g2, b2 = colorsys.hls_to_rgb(h, nl, s if s < .35 else min(s, .6))
        return fmt(r2 * 255, g2 * 255, b2 * 255, a)
    return fmt(r, g, b, a)


COLOR_RE = re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b')
PROP_KIND = [
    (re.compile(r'^(background|background-color|background-image)$'), 'bg'),
    (re.compile(r'^(color|fill|stroke|caret-color|-webkit-text-fill-color|text-decoration-color|accent-color)$'), 'fg'),
    (re.compile(r'^(border|border-(top|right|bottom|left)|border(-\w+)?-color|outline|outline-color|column-rule)$'), 'line'),
    (re.compile(r'^box-shadow$'), 'shadow'),
]


VAR_USE = {}


def learn_vars(css):
    for head, body in blocks(strip_comments(css)):
        if head.lower().startswith('@media') or head.lower().startswith('@supports'):
            learn_vars(body); continue
        for p, v in decls(body):
            k = next((k for rx, k in PROP_KIND if rx.match(p.lower())), None)
            if k in ('bg', 'fg', 'line'):
                for n in re.findall(r'var\((--[\w-]+)', v):
                    VAR_USE.setdefault(n, set()).add(k)


def var_kind(val, name=''):
    use = VAR_USE.get(name, set())
    c = COLOR_RE.search(val)
    p = parse_color(c.group(0)) if c else None
    if p and len(use) == 1:
        return next(iter(use))
    if p and use and 'bg' in use and 'fg' in use:
        L = lum(*p[:3])
        h, l, s = colorsys.rgb_to_hls(*(x / 255 for x in p[:3]))
        if L > .72: return 'bg'
        if s > .35: return 'accent'                   # 바탕·글자 둘 다 쓰는 색(청록 등) → 그대로 조금 밝게
        return 'fg'
    c = COLOR_RE.search(val)
    if not c:
        return None
    p = parse_color(c.group(0))
    if not p:
        return None
    return 'bg' if lum(*p[:3]) > .72 else 'fg'


def map_value(prop, val):
    prop = prop.strip().lower()
    kind = None
    if prop.startswith('--'):
        if 'url(' in val:
            return None
        kind = var_kind(val, prop)
    else:
        for rx, k in PROP_KIND:
            if rx.match(prop):
                kind = k
                break
    if not kind or not COLOR_RE.search(val):
        return None
    if 'url(' in val and kind != 'bg':
        return None
    if kind == 'accent':
        def ac(m):
            p = parse_color(m.group(0))
            if not p: return m.group(0)
            h, l, s_ = colorsys.rgb_to_hls(*(x / 255 for x in p[:3]))
            r2, g2, b2 = colorsys.hls_to_rgb(h, min(.42, l + .04), s_)
            return fmt(r2 * 255, g2 * 255, b2 * 255, p[3])
        nv = COLOR_RE.sub(ac, val)
        return nv if nv != val else None
    if kind == 'shadow':                              # 그림자는 어둡게 유지, 밝은 그림자(테두리 대용)만 바꿈
        def sh(m):
            p = parse_color(m.group(0))
            if not p:
                return m.group(0)
            return fmt(0, 0, 0, max(p[3] or 1, .35)) if lum(*p[:3]) < .5 else recolor(p, 'line')
        nv = COLOR_RE.sub(sh, val)
    else:
        def one(m):
            p = parse_color(m.group(0))
            return recolor(p, kind) if p else m.group(0)
        # url(...) 안 색은 건드리지 않음
        parts = re.split(r'(url\([^)]*\))', val)
        nv = ''.join(x if x.startswith('url(') else COLOR_RE.sub(one, x) for x in parts)
    return nv if nv != val else None


# ── 아주 작은 CSS 읽기 ────────────────────────────────
def keep_prop(p, v):
    p = p.strip().lower()
    if p.startswith('--'):
        return False
    k = next((k for rx, k in PROP_KIND if rx.match(p)), None)
    return k in ('bg', 'fg', 'line') and (COLOR_RE.search(v) or 'var(' in v or v.strip() in ('transparent', 'currentColor', 'currentcolor', 'inherit', 'none'))


def strip_comments(css):
    return re.sub(r'/\*.*?\*/', '', css, flags=re.S)


def blocks(css):
    """(머리말, 몸통) 목록. @media 는 몸통을 다시 읽음"""
    i, n, out = 0, len(css), []
    while i < n:
        j = css.find('{', i)
        if j < 0:
            break
        head = css[i:j].strip()
        depth, k = 1, j + 1
        while k < n and depth:
            if css[k] == '{':
                depth += 1
            elif css[k] == '}':
                depth -= 1
            k += 1
        out.append((head, css[j + 1:k - 1]))
        i = k
    return out


def decls(body):
    out = []
    for d in re.split(r';(?![^(]*\))', body):
        if ':' in d:
            p, v = d.split(':', 1)
            out.append((p.strip(), v.strip()))
    return out


def prefix_sel(sel):
    res = []
    for s in re.split(r',(?![^(]*\))', sel):
        s = s.strip()
        if not s:
            continue
        if s in (':root', 'html'):
            res.append(P)
        elif s.startswith('html'):
            res.append(P + s[4:])
        elif s.startswith(':root'):
            res.append(P + s[5:])
        else:
            res.append(P + ' ' + s)
    return ','.join(res)


KEEP_SEL = re.compile(r'[.]splash|[.]intro')


def convert(css):
    out = []
    for head, body in blocks(strip_comments(css)):
        h = head.lower()
        if h.startswith('@media') or h.startswith('@supports'):
            inner = convert(body)
            if inner.strip():
                out.append(f'{head}{{{inner}}}')
            continue
        if h.startswith('@'):
            continue                                   # @keyframes, @font-face 등은 그대로 둠
        if KEEP_SEL.search(head):
            continue                                   # 첫 화면(새벽 사진 시작 화면)은 다크모드여도 그대로 (12/10 대표)
        ds = []
        for p, v in decls(body):
            imp = v.endswith('!important')
            if imp:
                v = v[:-10].strip()
            if p.strip().lower().startswith('--car-'):
                continue                               # 로고 차 그림 색은 밝은 화면과 같게
            if 'url(' in v:
                # 사진 주소는 css/dark/ 기준으로 바뀌면 깨지므로 그대로 두고, 바탕색만 바꿈
                col = COLOR_RE.search(v)
                nv = map_value('background-color', col.group(0)) if (col and p.strip().lower() in ('background', 'background-color')) else None
                if nv:
                    ds.append(f'background-color:{nv}{" !important" if imp else ""}')
                continue
            nv = map_value(p, v)
            if nv is None and keep_prop(p, v):
                nv = v                                 # 안 바뀌는 색도 다시 적어야 원래 이기던 규칙이 계속 이김
            if nv:
                ds.append(f'{p}:{nv}{" !important" if imp else ""}')
        if ds:
            out.append(f'{prefix_sel(head)}{{{";".join(ds)}}}')
    return '\n'.join(out)


def source_css(path):
    t = open(os.path.join(ROOT, path), encoding='utf-8').read()
    if path.endswith('.html'):
        return '\n'.join(re.findall(r'<style[^>]*>(.*?)</style>', t, flags=re.S))
    if path.endswith('.js'):                           # js 안의 CSS 글 (textContent = `...`)
        return '\n'.join(re.findall(r'textContent\s*=\s*`([^`]*\{[^`]*)`', t))
    return t


# 손으로 다듬는 곳 (화면별, 자동 결과 뒤에 붙음)
BASE = f"""
{P}{{color-scheme:dark}}
{P} body{{background:#0F1716}}
{P} img{{filter:brightness(.92)}}
{P} input::placeholder,{P} textarea::placeholder{{color:#7D918C}}
"""
# 모든 화면 공통으로 맞출 곳 (자동 결과보다 뒤에 붙어서 이김)
TAIL = f"""
/* 바탕: 화면마다 같은 아주 어두운 청록빛 */
{P},{P} body{{background:#0F1716;--deep:#0F1716;--bg:#0F1716}}
/* 위 줄: 화면마다 같은 어두운 색 */
{P} header.bar,{P} .topbar,{P} .top,{P} .top.app{{background:rgba(16,24,22,.94)!important;border-bottom:1px solid #26332F!important}}
/* 로고는 밝은 화면과 똑같이 */
{P} .bm,{P} .logo-icon{{background:#14302C;color:#6FDCCD}}
{P} .logo-text,{P} .top .brand,{P} header.bar .brand{{color:#E6EFEC}}
{P} .logo-text em,{P} .brand em{{color:#E8935A}}
/* 캡슐 줄 끝 » 표시: 밝은 띠 대신 어두운 띠 + 밝은 화살표 (12/12 대표) */
{P} .chips.more::after,{P} .tabs.more::after{{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 16' fill='none' stroke='%237FDCCF' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2 2l6 6-6 6M6.5 2l6 6-6 6'/%3E%3C/svg%3E") right 8px center/13px 15px no-repeat,linear-gradient(90deg,rgba(15,23,22,0),#0F1716 45%)!important}}
/* 아래 메뉴 */
{P} .bottom-nav,{P} .bnav{{background:#121B19;border-top:1px solid #26332F}}
{P} .nav-item,{P} nav.bnav a{{color:rgba(214,228,224,.55)}}
{P} .nav-item.active,{P} nav.bnav a.on,{P} .nav-item.nav-home,{P} nav.bnav a.home{{color:#7FDCCF}}
{P} .nav-item.active .nav-item-icon,{P} nav.bnav a.on i{{background:#1E3B36}}
"""
FIX = {
    'index': f"""
/* 세차 날씨 10일 달력: 추천·비·비추 칸이 어두운 화면에서도 구분되게 (12/10) */
{P} .wx-cal .d.good,{P} .wx-cal .d.clear{{background:#1F3A35}}
{P} .wx-cal .d.rain{{background:#23272E}}
{P} .wx-cal .d.skip{{background:#3A2A20}}
{P} .wx-cal .h.su,{P} .wx-cal .su b{{color:#FF8F87}}
{P} .wx-cal .h.sa,{P} .wx-cal .sa b{{color:#86B6FF}}
/* 12/18 접근성: 새 소식 주황 배지 글씨 대비 (그동안 결과 파일에 손으로 넣었던 값을 여기로) */
{P} .ph b.ev{{color:#FF9A52;background:#141C1A;box-shadow:inset 0 0 0 1px #F07A2B}}
{P} .tile .hot.new{{background:var(--teal-l);color:#FF9A52;box-shadow:inset 0 0 0 1px #F07A2B}}
/* 2026-12-18 개편 ③ 홈: 첫 칸은 어두운 화면에서도 짙은 청록 + 라임 버튼, 카드는 어두운 카드 */
{P} .hero{{background:#17423A;color:#FFFFFF}}
{P} .hero-k{{color:#CFE6D8}}
{P} .find{{background:#DFF492;color:#162E22}}
{P} .hero .search label{{background:#10201D;border-color:transparent;box-shadow:none}}
{P} .hero .search button{{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.4);color:#FFFFFF}}
{P} .hero.srch{{background:none}}
{P} .hero.srch .search label{{background:#1D2825;border:1.5px solid var(--teal)}}
{P} .hero.srch .search button{{background:var(--teal);border:0}}
{P} .prize,{P} .first a,{P} .with-g a{{background:#1D2825;border:1px solid #3A4F48;color:#E0ECEB}}
{P} .pz-tx small{{color:#7FDCCF}}
{P} .pz-tx em,{P} .first span{{color:#B8C8C4}}
{P} .prize .go,{P} .first a::after,{P} .wx-more summary::after{{color:#9FB3AD}}
{P} .duo a{{background:#1E3B36;color:#D5F0EA}}
{P} .duo .hot{{background:#10201D;color:#7FDCCF}}
{P} .duo .hot.new{{color:#FF9A52;box-shadow:inset 0 0 0 1px #F07A2B}}
{P} .wx-more summary{{color:#7FDCCF}}
{P} .wx .wx-cal .su small{{color:#FF8F87}}
{P} .wx .wx-cal .sa small{{color:#86B6FF}}
{P} .wx .wx-cal .d.today small{{color:#7FDCCF}}
""",
    'goods': f"""
/* 협찬 브랜드 공식 로고(검은 글씨)가 어두운 바탕에 묻히지 않게 흰 바탕 유지 (12/12 대표) */
{P} .brand-mark.ci{{background:#FFFFFF;border:1px solid rgba(255,255,255,.2)}}
{P} .brand-mark.ci img{{filter:none}}
{P} .tabs.more::after{{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 16' fill='none' stroke='%237FDCCF' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2 2l6 6-6 6M6.5 2l6 6-6 6'/%3E%3C/svg%3E") right 8px center/13px 15px no-repeat,linear-gradient(90deg,rgba(15,23,22,0),#1D2825 45%)!important}}
""",
    'events': f"""
/* 이번 주 경품 카드의 브랜드 로고: 어두운 화면에서 흰 바탕 띠 위에 (12/12 대표) */
{P} .prize .pz-ci{{background:#FFFFFF;border-radius:8px;padding:4px 8px;height:34px;box-sizing:border-box;filter:none}}
""",
    'mypage': f"""
/* 색을 화면 안에 직접 적은 것들: 회원 탈퇴 글씨, 꺼진 메일 스위치 (2026-12-24) */
{P} #withdrawBtn{{color:rgba(217,220,227,.72)!important}}
{P} #mkToggle[aria-checked=false]{{background:#56625D!important}}
""",
    'community': f"""
/* 약속 장소 지도: 지도 화면과 같은 방법으로 지도 그림만 어둡게 (2026-12-24) */
{P} #mpMap img[src*="pstatic.net/styles"],{P} .rmap img[src*="pstatic.net/styles"]{{filter:invert(1) hue-rotate(180deg) brightness(1.15) contrast(.8) saturate(.75)}}
/* 꺼진 알림 스위치가 배경에 묻혀서 밝게 (2026-12-24) */
{P} .sw{{background:#56625D}}{P} .sw-row[aria-checked=true] .sw{{background:#2A9D8F}}
""",
    'map': f"""
/* 네이버 지도 그림을 어둡게 (12/10 대표). 네이버 공식 어두운 지도는 지금 열쇠로 '서비스 오류'라, 지도 그림 조각에만 색 뒤집기.
   세차장 표시·글자 상자는 그림 조각이 아니라 그대로 */
{P} #naverMap img[src*="pstatic.net/styles"]{{filter:invert(1) hue-rotate(180deg) brightness(1.15) contrast(.8) saturate(.75)}}
""",
}


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, srcs in PAGES.items():
        parts = [f'/* {name} 다크모드 — tools/build_dark.py 가 만듦. 손으로 고치지 말 것 */', BASE]
        VAR_USE.clear()
        for s in srcs:
            if os.path.exists(os.path.join(ROOT, s)):
                learn_vars(source_css(s))
        for s in srcs:
            if os.path.exists(os.path.join(ROOT, s)):
                parts.append(f'/* ← {s} */\n' + convert(source_css(s)))
        parts.append(TAIL if name != 'common' else '')
        parts.append(FIX.get(name, ''))
        open(os.path.join(OUT, name + '.css'), 'w', encoding='utf-8', newline='\n').write('\n'.join(parts) + '\n')
        print(name, sum(1 for _ in open(os.path.join(OUT, name + '.css'), encoding='utf-8')), '줄')


if __name__ == '__main__':
    main()
