"""
cairosvg·PIL 없는 PC(윈도우)에서 아이콘 PNG를 만드는 도구 — 크롬 '화면 찍기'로 그림
그림 자체는 tools/make_icons.py 의 svg() 하나만 씀 (두 곳에 그림을 두지 않음)

사용법:  python tools/render_icons.py
결과:    icons/ 아이콘 7개 + icons/og.png(공유 미리보기의 아이콘 부분만 새 그림으로 덮음)
"""
import os
import shutil
import struct
import subprocess
import tempfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "icons")
CHROME = next(p for p in [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
] if os.path.exists(p))

# make_icons.py 는 cairosvg를 불러오므로, svg() 부분만 읽어서 씀
_src = open(os.path.join(ROOT, "tools", "make_icons.py"), encoding="utf-8").read()
_ns = {}
exec(_src[_src.index("def svg("):_src.index("def png(")], _ns)
svg = _ns["svg"]

TMP = tempfile.mkdtemp(prefix="ppx_icons_")


def shot(html, w, h, out):
    page = os.path.join(TMP, "p.html")
    open(page, "w", encoding="utf-8").write(
        '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent;overflow:hidden}'
        'svg{display:block}</style>' + html)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1", "--default-background-color=00000000",
                    f"--window-size={w},{h}", f"--screenshot={out}", "file:///" + page.replace("\\", "/")],
                   check=True, capture_output=True)


def icon(svg_text, size, out):
    shot(svg_text.replace("<svg ", f'<svg width="{size}" height="{size}" ', 1), size, size, out)


def ico(pngs, out):
    """PNG를 그대로 담은 .ico (윈도우 비스타 이후·모든 브라우저 지원)"""
    datas = [open(p, "rb").read() for _, p in pngs]
    head = struct.pack("<HHH", 0, 1, len(datas))
    off = 6 + 16 * len(datas)
    ents = b""
    for (s, _), d in zip(pngs, datas):
        ents += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(d), off)
        off += len(d)
    open(out, "wb").write(head + ents + b"".join(datas))


def main():
    rounded, full, safe = svg(True), svg(False, 1.0), svg(False, 0.8)
    open(os.path.join(OUT, "icon.svg"), "w", encoding="utf-8").write(rounded)
    icon(rounded, 192, os.path.join(OUT, "icon-192.png"))
    icon(rounded, 512, os.path.join(OUT, "icon-512.png"))
    icon(safe, 512, os.path.join(OUT, "icon-maskable-512.png"))
    icon(full, 180, os.path.join(OUT, "apple-touch-icon.png"))
    icon(rounded, 32, os.path.join(OUT, "favicon-32.png"))
    parts = []
    for s in (16, 32, 48, 64):
        p = os.path.join(TMP, f"f{s}.png")
        icon(rounded, s, p)
        parts.append((s, p))
    ico(parts, os.path.join(OUT, "favicon.ico"))

    # og.png: 글씨·바탕은 그대로 두고 왼쪽 아이콘 자리(96,150 ~ 426,480)만 새 그림으로 덮음
    og = os.path.join(OUT, "og.png").replace("\\", "/")
    big = rounded.replace("<svg ", '<svg width="334" height="334" style="position:absolute;left:94px;top:148px" ', 1)
    shot(f'<div style="position:relative;width:1200px;height:630px"><img src="file:///{og}" width="1200" height="630">{big}</div>',
         1200, 630, os.path.join(TMP, "og.png"))
    shutil.copyfile(os.path.join(TMP, "og.png"), os.path.join(OUT, "og.png"))
    print("완료:", sorted(os.listdir(OUT)))


if __name__ == "__main__":
    main()
