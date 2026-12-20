#!/usr/bin/env python3
"""세상은 지금 — PWA 아이콘 8종 생성
딥 네이비 매트 위 청록 지구본 + 중앙 오렌지 펄스(라이브 신호) 마크.
"""
import os, math
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT = os.path.join(ROOT, 'icons')
os.makedirs(OUT, exist_ok=True)
SS = 4

CY = (56, 189, 248)
ORANGE = (255, 122, 26)
RED = (255, 61, 46)


def make_icon(size, maskable=False):
    S = size * SS
    # 배경 (위 → 아래 딥 네이비 그라디언트)
    bg = Image.new('RGBA', (S, S), (0, 0, 0, 255))
    bd = ImageDraw.Draw(bg)
    for y in range(S):
        t = y / max(1, S - 1)
        r = int(8 + (4 - 8) * t)
        g = int(18 + (9 - 18) * t)
        b = int(34 + (18 - 34) * t)
        bd.line([(0, y), (S, y)], fill=(r, g, b, 255))

    padf = 0.16 if maskable else 0.0
    pad = S * padf
    inner = S - 2 * pad
    cx, cy = S / 2, S / 2
    R = inner * 0.335

    # 지구본 뒤 청록 글로우
    glow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([cx - R * 1.45, cy - R * 1.45, cx + R * 1.45, cy + R * 1.45], fill=(30, 120, 200, 70))
    glow = glow.filter(ImageFilter.GaussianBlur(S * 0.055))
    bg.alpha_composite(glow)

    # 지구본 본체 (어두운 구체 + 림)
    globe = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    dr = ImageDraw.Draw(globe)
    dr.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(7, 17, 31, 235))
    # 림 글로우 (여러 겹)
    for k, a in [(1.0, 130), (1.03, 70), (1.07, 36)]:
        rr = R * k
        w = max(2, int(R * 0.045))
        dr.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=(*CY, a), width=w)

    # 경도선 (세로 타원)
    lw = max(2, int(R * 0.036))
    for f in (0.34, 0.68):
        rx = R * f
        dr.ellipse([cx - rx, cy - R, cx + rx, cy + R], outline=(*CY, 120), width=lw)
    dr.line([(cx, cy - R), (cx, cy + R)], fill=(*CY, 120), width=lw)

    # 위도선 (수평 현)
    for f in (-0.55, 0.0, 0.55):
        y = cy + R * f
        half = math.sqrt(max(0.0, 1 - f * f)) * R
        dr.line([(cx - half, y), (cx + half, y)], fill=(*CY, 105), width=lw)

    bg.alpha_composite(globe)

    # 펄스 링 (오렌지 → 레드)
    rings = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rings)
    for k, a, col in [(0.60, 110, ORANGE), (0.98, 80, ORANGE), (1.36, 54, RED)]:
        rr = R * k
        w = max(3, int(R * 0.055))
        rd.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=(*col, a), width=w)
    rings = rings.filter(ImageFilter.GaussianBlur(S * 0.008))
    bg.alpha_composite(rings)

    # 중심 코어 (흰 테두리 + 오렌지)
    core = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    cd = ImageDraw.Draw(core)
    cr = R * 0.20
    for rr, a in [(cr * 2.1, 70), (cr * 1.5, 120)]:
        cd.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(255, 122, 26, a))
    core = core.filter(ImageFilter.GaussianBlur(S * 0.018))
    cd = ImageDraw.Draw(core)
    cd.ellipse([cx - cr, cy - cr, cx + cr, cy + cr], fill=(*ORANGE, 255))
    cd.ellipse([cx - cr * 0.42, cy - cr * 0.42, cx + cr * 0.42, cy + cr * 0.42], fill=(255, 240, 215, 255))
    bg.alpha_composite(core)

    # 작은 이벤트 점 3개 (레드/시안)
    dots = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    dd = ImageDraw.Draw(dots)
    for ang, dist, rad, col in [(205, 0.74, 0.052, RED), (335, 0.70, 0.042, CY), (120, 0.78, 0.038, ORANGE)]:
        a = math.radians(ang)
        px = cx + math.cos(a) * R * dist
        py = cy + math.sin(a) * R * dist
        rr = R * rad
        dd.ellipse([px - rr, py - rr, px + rr, py + rr], fill=(*col, 255), outline=(255, 255, 255, 200), width=max(1, int(S * 0.004)))
    bg.alpha_composite(dots)

    if maskable:
        out = bg
    else:
        mask = Image.new('L', (S, S), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.225), fill=255)
        out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        out.paste(bg, (0, 0), mask)

    return out.resize((size, size), Image.LANCZOS)


def main():
    specs = [('icon-16.png', 16), ('favicon-32.png', 32), ('favicon.png', 64), ('apple-touch-icon.png', 180),
             ('icon-192.png', 192), ('icon-512.png', 512), ('icon-192-maskable.png', 192), ('icon-512-maskable.png', 512)]
    for name, size in specs:
        maskable = 'maskable' in name
        im = make_icon(size, maskable=maskable)
        if name == 'apple-touch-icon.png':
            bg = Image.new('RGBA', (size, size), (6, 12, 22, 255))
            bg.alpha_composite(make_icon(size, maskable=True))
            im = bg
        im.save(os.path.join(OUT, name))
        print('wrote', name, size)


if __name__ == '__main__':
    main()
