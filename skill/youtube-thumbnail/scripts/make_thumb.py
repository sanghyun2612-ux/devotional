#!/usr/bin/env python3
"""1청년함대 주일 온라인 예배 유튜브 썸네일 (1280x720) 만들기.

예)
  python3 make_thumb.py --title "두 명의 감독" --ref "열왕기상 11:1-13" \
      --date 2026-12-20 --photo 사진.jpg --out 썸네일.jpg

- 제목에서 줄을 바꾸려면 "\\n" 또는 " / " 를 넣습니다.
- --photo 를 주지 않으면 기본 예배실 사진, --no-photo 면 사진 없이 만듭니다.
- 사진은 기본으로 흑백 처리됩니다. --color 를 주면 색을 살짝 남깁니다.
"""
import argparse, datetime as dt, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageEnhance
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'assets')
FONTS = os.path.join(ASSETS, 'fonts')
W, H, L = 1280, 720, 72
ACC = (255, 122, 92)
INK = (244, 242, 238)
BG = (10, 10, 10)


def font(name, size):
    return ImageFont.truetype(os.path.join(FONTS, name), size)


def next_sunday(today=None):
    d = today or dt.date.today()
    return d + dt.timedelta(days=(6 - d.weekday()) % 7)


def fmt_date(d):
    wd = '월화수목금토일'[d.weekday()]
    return f"{d.year}. {d.month}. {d.day} " + ('주일' if wd == '일' else wd + '요일')


def cover(im, gray=True, color=False):
    im = ImageOps.exif_transpose(im).convert('RGB')
    r = max(W / im.width, H / im.height)
    w, h = round(im.width * r), round(im.height * r)
    im = im.resize((w, h), Image.LANCZOS)
    x, y = (w - W) // 2, round((h - H) * 0.62)
    im = im.crop((x, y, x + W, y + H))
    if color:
        im = ImageEnhance.Color(im).enhance(0.45)
    elif gray:
        im = ImageOps.grayscale(im).convert('RGB')
    return im


def shade(arr, stops, axis):
    """arr: HxWx3 float. stops: [(pos, alpha)], axis 'x' (left→right) or 'y' (bottom→top)."""
    n = W if axis == 'x' else H
    t = np.linspace(0, 1, n)
    ps, als = zip(*stops)
    a = np.interp(t, ps, als)
    if axis == 'x':
        a = a[None, :, None]
    else:
        a = a[::-1][:, None, None]  # stops measured from the bottom
    return arr * (1 - a) + np.array(BG) * a


def spaced(d, text, x, y, f, sp, fill, right=False):
    ws = [d.textlength(c, font=f) for c in text]
    tot = sum(ws) + sp * (len(ws) - 1)
    cx = x - tot if right else x
    for c, w in zip(text, ws):
        d.text((cx, y), c, font=f, fill=fill, anchor='lm')
        cx += w + sp
    return tot


def wrap(d, text, f, max_w):
    out = []
    for para in text.split('\n'):
        line = ''
        for w in para.split():
            t = (line + ' ' + w) if line else w
            if line and d.textlength(t, font=f) > max_w:
                out.append(line)
                line = w
            else:
                line = t
        if line:
            out.append(line)
    return out


def alpha_text(base, xy, text, f, fill, alpha, anchor='lm'):
    layer = Image.new('RGBA', base.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).text(xy, text, font=f, fill=fill + (round(255 * alpha),), anchor=anchor)
    base.alpha_composite(layer)


def make(title, ref, date, tail, photo, no_photo, opacity, color, title_font, size, out):
    canvas = np.full((H, W, 3), BG, dtype=np.float64)
    bgi = None
    if not no_photo:
        if photo:
            bgi = cover(Image.open(photo), color=color)
        else:
            bgi = Image.open(os.path.join(ASSETS, 'thumb-bg.jpg')).convert('RGB').resize((W, H))
    if bgi is not None:
        a = opacity / 100 * 0.9
        canvas = canvas * (1 - a) + np.asarray(bgi, dtype=np.float64) * a
        canvas = shade(canvas, [(0, .92), (.42, .72), (1, .25)], 'x')
        canvas = shade(canvas, [(0, .85), (.3, 0), (.75, 0), (1, .7)], 'y')
    else:
        yy, xx = np.mgrid[0:H, 0:W]
        r = np.sqrt((xx - W * .18) ** 2 + (yy - H * .55) ** 2) / (W * .75)
        r = np.clip(r, 0, 1)[..., None]
        canvas = np.array((26, 26, 26)) * (1 - r) + np.array(BG) * r
    img = Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8)).convert('RGBA')
    d = ImageDraw.Draw(img)

    # 로고 + 1TFTY + 온세계교회 1청년함대
    logo = Image.open(os.path.join(ASSETS, 'logo-white.png')).convert('RGBA')
    lw = 150
    lh = round(lw * logo.height / logo.width)
    img.alpha_composite(logo.resize((lw, lh), Image.LANCZOS), (L - 24, round(92 - lh / 2)))
    spaced(d, '1TFTY', 216, 80, font('a2z-7Bold.ttf', 34), 1.4, INK)
    alpha_text(img, (216, 113), '온세계교회 1청년함대', font('NotoSansKR-400.ttf', 17), INK, .75)

    # SUNDAY WORSHIP + 주황 점
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    tw = spaced(ImageDraw.Draw(layer), 'SUNDAY WORSHIP', W - L, 85, font('Jost-500.ttf', 18), 4, INK + (230,), right=True)
    img.alpha_composite(layer)
    d = ImageDraw.Draw(img)
    cx = W - L - tw - 18
    d.ellipse((cx - 6, 85 - 6, cx + 6, 85 + 6), fill=ACC)

    # 제목 (최대 두 줄, 넘치면 글씨를 줄임)
    tname = 'a2z-5Medium.ttf' if title_font == 'a2z' else 'GowunBatang-Bold.ttf'
    sz = size
    while True:
        f = font(tname, sz)
        lines = wrap(d, title, f, W - L * 2)
        if (len(lines) <= 2 and all(d.textlength(l, font=f) <= W - L * 2 for l in lines)) or sz <= 56:
            break
        sz -= 4
    lh = sz * 1.2
    bh = len(lines) * lh + 34 + 28
    top = H / 2 - bh * .44
    for i, l in enumerate(lines):
        d.text((L, top + lh * i + lh / 2), l, font=f, fill=INK, anchor='lm')

    # 본문
    ry = top + len(lines) * lh + 34 + 14
    d.rectangle((L, ry - 1, L + 44, ry), fill=ACC)
    d.text((L + 62, ry + 1), ref, font=font('NotoSansKR-400.ttf', 28), fill=ACC, anchor='lm')

    # 날짜 · 꼬리말, CLOSER
    by = H - 62 - 11
    line = ' · '.join([s for s in (fmt_date(date), tail.strip()) if s])
    alpha_text(img, (L, by), line, font('NotoSansKR-400.ttf', 22), INK, .8)
    d = ImageDraw.Draw(img)
    cw = spaced(d, 'CLOSER', W - L, by, font('a2z-5Medium.ttf', 22), 2.2, ACC, right=True)
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).rectangle((W - L - cw - 16 - 120, by, W - L - cw - 16, by), fill=(255, 255, 255, 153))
    img.alpha_composite(layer)

    img.convert('RGB').save(out, 'JPEG', quality=92)
    return out


def main():
    p = argparse.ArgumentParser(description='1청년함대 유튜브 썸네일')
    p.add_argument('--title', required=True, help='설교 제목 (줄바꿈: \\n 또는 " / ")')
    p.add_argument('--ref', required=True, help='성경 본문, 예: 열왕기상 11:1-13')
    p.add_argument('--date', help='YYYY-MM-DD (없으면 다가오는 주일)')
    p.add_argument('--tail', default='1청년함대 온라인 예배', help='날짜 뒤 문구')
    p.add_argument('--photo', help='배경 사진 경로')
    p.add_argument('--no-photo', action='store_true', help='사진 없이')
    p.add_argument('--opacity', type=int, default=38, help='사진 진하기 0-100 (기본 38)')
    p.add_argument('--color', action='store_true', help='사진 색을 살짝 남김 (기본은 흑백)')
    p.add_argument('--font', choices=['batang', 'a2z'], default='batang', help='제목 글꼴')
    p.add_argument('--size', type=int, default=92, help='제목 글자 크기 64-120 (기본 92)')
    p.add_argument('--out', help='저장 경로 (기본: 1TFTY_썸네일_날짜.jpg)')
    a = p.parse_args()
    date = dt.date.fromisoformat(a.date) if a.date else next_sunday()
    title = a.title.replace('\\n', '\n').replace(' / ', '\n')
    out = a.out or f'1TFTY_썸네일_{date.isoformat()}.jpg'
    make(title, a.ref, date, a.tail, a.photo, a.no_photo, max(0, min(100, a.opacity)),
         a.color, a.font, max(56, min(120, a.size)), out)
    print(out)


if __name__ == '__main__':
    sys.exit(main())
