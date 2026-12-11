"""
빡세 앱 아이콘 만들기 (B안 차 2026-12-01: 차콜 + 아이보리 차 + 라임 바퀴. 이전 그림은 git 기록에)

사용법:  python3 tools/make_icons.py
결과:    icons/ 폴더에 브라우저·휴대폰 홈 화면용 아이콘들
"""
import io
import os

import cairosvg
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icons")


def svg(rounded=True, scale=1.0, season="winter"):
    """B안 차(2026-12-01): 차콜 바탕 + 아이보리 차 + 라임 바퀴 + 오렌지·라임 반짝임
    (예전 D2안 차 모양을 B안 색으로. 11/26~12/1 물방울 그림은 git 기록에)
    rounded=False 는 꽉 찬 정사각형 (휴대폰이 알아서 모양을 깎는 용도)
    scale 은 그림 크기 비율 (가장자리가 잘리는 아이콘용으로 조금 작게)
    season="winter"(2026-12-11 대표 결정 G안): 반짝임 -> 같은 색 눈꽃, 윗변·지붕 눈, 내리는 눈.
      봄에 되돌릴 때는 season="" 로 바꾸고 render_icons.py 다시 돌림 (앱은 새 버전 빌드 필요)
    ※ 이 PC에는 cairosvg가 없어 파일은 tools/render_icons.py(크롬 화면 찍기)로 만듦 (같은 그림)"""
    import math
    r = 112 if rounded else 0
    t = f"translate(256 256) scale({scale}) translate(-256 -256)"
    winter = season == "winter"
    def spark(x, y, k, c):
        return (f'<path fill="{c}" d="M{x} {y-k}Q{x+k*.15:g} {y-k*.15:g} {x+k} {y}Q{x+k*.15:g} {y+k*.15:g} {x} {y+k}'
                f'Q{x-k*.15:g} {y+k*.15:g} {x-k} {y}Q{x-k*.15:g} {y-k*.15:g} {x} {y-k}Z"/>')
    def flake(cx, cy, k, c, w):
        out = ""
        for i in range(6):
            a = math.pi / 3 * i - math.pi / 2
            out += (f'<line x1="{cx}" y1="{cy}" x2="{cx+k*math.cos(a):.1f}" y2="{cy+k*math.sin(a):.1f}" '
                    f'stroke="{c}" stroke-width="{w}" stroke-linecap="round"/>')
            bx, by = cx + k * .55 * math.cos(a), cy + k * .55 * math.sin(a)
            for side in (-1, 1):
                b2 = a + side * math.pi / 4
                out += (f'<line x1="{bx:.1f}" y1="{by:.1f}" x2="{bx+k*.32*math.cos(b2):.1f}" y2="{by+k*.32*math.sin(b2):.1f}" '
                        f'stroke="{c}" stroke-width="{w*.8:g}" stroke-linecap="round"/>')
        return out
    if winter:
        marks = flake(392, 128, 64, "#E59A4F", 13) + flake(290, 104, 26, "#B5C95F", 7)
        dots = "".join(f'<circle cx="{x}" cy="{y}" r="{d}" fill="#FFFFFF" opacity="{o}"/>' for x, y, d, o in
                       [(210, 150, 6, .8), (90, 250, 5, .6), (470, 220, 6, .7), (480, 110, 5, .7), (120, 450, 6, .5),
                        (400, 462, 5, .5), (250, 470, 4, .45), (36, 330, 4, .5), (200, 110, 4, .6), (330, 150, 4, .5)])
        roof = ('<path d="M226 210 Q224 186 246 180 Q252 164 276 168 Q292 156 312 166 Q332 158 348 170 Q374 168 382 192 '
                'Q392 204 384 212 Q370 206 356 210 Q340 200 322 208 Q304 198 288 207 Q270 198 254 208 Q240 202 226 210 Z" '
                'fill="#FFFFFF" stroke="#9EC3E6" stroke-width="6" stroke-linejoin="round"/>')
        # 윗변 눈 (scale<1 인 깎이는 아이콘은 가장자리까지 눈이 이어지게 위·왼쪽으로 늘림)
        ext = "M-200 -200 L712 -200 L712 40 L512 40 " if scale < 1 else "M0 0 L512 0 L512 40 "
        snow_d = (ext + "Q496 52 476 46 Q456 40 440 50 Q424 60 404 52 Q384 44 364 48 Q348 40 340 30 "
                  "Q334 26 306 32 Q276 38 252 56 Q230 72 204 68 Q178 64 158 82 Q140 98 136 124 Q132 150 112 156 "
                  "Q96 160 94 180 Q92 214 74 218 Q56 220 54 196 Q52 166 40 158 Q26 150 16 164 Q6 178 0 190 "
                  + ("L-200 190 Z" if scale < 1 else "Z"))
        snow = (f'<path d="{snow_d}" fill="#9EC3E6" transform="translate(0 9)"/><path d="{snow_d}" fill="url(#sn)"/>'
                '<path d="M30 30 Q120 14 210 22" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" fill="none" opacity=".9"/>')
        defs = ('<defs><clipPath id="ic"><rect width="512" height="512" rx="%d"/></clipPath>'
                '<linearGradient id="sn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/>'
                '<stop offset="1" stop-color="#E6EEF8"/></linearGradient></defs>' % r)
    else:
        marks = spark(392, 128, 66, '#E59A4F') + spark(290, 104, 26, '#B5C95F')
        dots = roof = snow = ""
        defs = '<defs><clipPath id="ic"><rect width="512" height="512" rx="%d"/></clipPath></defs>' % r
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{defs}
  <rect width="512" height="512" rx="{r}" fill="#262B33"/>
  <g clip-path="url(#ic)"><g transform="{t}">
    {dots}{marks}
    <g transform="translate(0 34)">
      <path d="M86 340 L86 298 Q90 268 122 262 L186 252 L238 202 Q250 192 268 192 L340 192 Q358 192 370 204 L412 254 L432 260 Q450 266 450 288 L450 340 Z" fill="#F2F1EC"/>
      <path d="M250 212 L218 252 L300 252 L300 212 Z" fill="#262B33"/>
      <path d="M316 212 L316 252 L398 252 L366 212 Z" fill="#262B33"/>
      {roof}<circle cx="164" cy="342" r="38" fill="#262B33" stroke="#B5C95F" stroke-width="14"/>
      <circle cx="372" cy="342" r="38" fill="#262B33" stroke="#B5C95F" stroke-width="14"/>
    </g>
    {snow if scale < 1 else ""}
  </g>{snow if scale >= 1 else ""}</g>
</svg>'''


def png(svg_text, size):
    data = cairosvg.svg2png(bytestring=svg_text.encode(), output_width=size, output_height=size)
    return Image.open(io.BytesIO(data)).convert("RGBA")


def main():
    os.makedirs(OUT, exist_ok=True)
    rounded, full, safe = svg(True), svg(False, 1.0), svg(False, 0.8)
    open(os.path.join(OUT, "icon.svg"), "w", encoding="utf-8").write(rounded)      # 최신 브라우저 탭
    png(rounded, 192).save(os.path.join(OUT, "icon-192.png"))                       # 안드로이드 홈 화면
    png(rounded, 512).save(os.path.join(OUT, "icon-512.png"))
    png(safe, 512).save(os.path.join(OUT, "icon-maskable-512.png"))                 # 안드로이드가 모양을 깎는 용
    png(full, 180).save(os.path.join(OUT, "apple-touch-icon.png"))                  # 아이폰 홈 화면 (모서리는 아이폰이 깎음)
    png(rounded, 32).save(os.path.join(OUT, "favicon-32.png"))
    png(rounded, 64).save(os.path.join(OUT, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    print("완료:", sorted(os.listdir(OUT)))


if __name__ == "__main__":
    main()
