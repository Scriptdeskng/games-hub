#!/usr/bin/env python3
"""Word Rush logo, drawn in the style of the "Puzzle Pieces" template from the PSD Logo Templates pack
(03_PuzzlePieces.psd): a small orange word on top of a big blue word, both with a light top edge and a darker
bottom lip, one thick navy outline around both, and a thin white outline outside that. Font: Lilita One (OFL,
bundled with the pack, in assets/fonts/).

Change the name and run it again:
    python3 tools/make_logo.py --top WORD --bottom RUSH --out assets/ui/logo.png
Needs Python 3 with Pillow, numpy and scipy (pip install pillow numpy scipy).
"""
import argparse, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, '..', 'assets', 'fonts', 'LilitaOne-Regular.ttf')

# colours measured from the template's own PNG
NAVY = (33, 58, 71)
WHITE = (255, 255, 255)
ORANGE = dict(top=(241, 145, 41), bottom=(248, 131, 53), light=(243, 203, 103), lip=(168, 96, 46))
BLUE = dict(top=(55, 228, 255), bottom=(47, 148, 214), light=(150, 240, 255), lip=(40, 122, 182))


def word_mask(text, size, tracking=0.0):
    font = ImageFont.truetype(FONT, size)
    # draw letter by letter so tracking can be tightened like the template
    widths = [font.getbbox(ch)[2] - font.getbbox(ch)[0] if ch != ' ' else size * 0.3 for ch in text]
    W = int(sum(widths) + size * 0.4 + tracking * size * len(text)) + 40
    H = int(size * 1.4)
    im = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(im)
    x = 20
    for ch, w in zip(text, widths):
        if ch != ' ':
            b = font.getbbox(ch)
            d.text((x - b[0], 10), ch, font=font, fill=255)
        x += w + tracking * size
    a = np.array(im) > 127
    ys, xs = np.where(a)
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def shade(mask, pal, light_px, lip_px):
    h, w = mask.shape
    t = np.linspace(0, 1, h)[:, None]
    rgb = np.zeros((h, w, 3))
    for i in range(3):
        rgb[..., i] = pal['top'][i] * (1 - t) + pal['bottom'][i] * t
    up = np.zeros_like(mask); up[:-lip_px] = mask[lip_px:]          # mask moved up: what is left at the bottom is the lip
    lip = mask & ~up
    down = np.zeros_like(mask); down[light_px:] = mask[:-light_px]  # mask moved down: what is left at the top is the light edge
    light = mask & ~down
    rgb[lip] = pal['lip']
    rgb[light] = pal['light']
    return rgb


def build(top, bottom, out, width=1400):
    S = 380                                   # big word size (the template's PIECES)
    s = 206                                   # small word size (PUZZLE)
    mt, mb = word_mask(top, s, -0.01), word_mask(bottom, S, -0.02)
    nav, wht = int(S * 0.064), int(S * 0.045)
    pad = nav + wht + 12
    gap = -int(S * 0.02)                      # the words touch: their outlines merge
    W = max(mt.shape[1], mb.shape[1]) + pad * 2
    H = mt.shape[0] + mb.shape[0] + gap + pad * 2 + int(S * 0.05)
    canvas_mask = np.zeros((H, W), bool)
    rgb = np.zeros((H, W, 3))
    x1, y1 = (W - mt.shape[1]) // 2, pad
    x2, y2 = (W - mb.shape[1]) // 2, pad + mt.shape[0] + gap + int(S * 0.05)
    canvas_mask[y1:y1 + mt.shape[0], x1:x1 + mt.shape[1]] |= mt
    canvas_mask[y2:y2 + mb.shape[0], x2:x2 + mb.shape[1]] |= mb
    # outlines from the distance to the letters (round, like Photoshop strokes)
    dist = distance_transform_edt(~canvas_mask)
    navy = dist <= nav
    white = dist <= nav + wht
    img = np.zeros((H, W, 4))
    img[white] = (*WHITE, 255)
    img[navy] = (*NAVY, 255)
    a = shade(mt, ORANGE, max(3, s // 34), max(4, s // 16))
    b = shade(mb, BLUE, max(4, S // 40), max(6, S // 22))
    sub = img[y1:y1 + mt.shape[0], x1:x1 + mt.shape[1]]
    sub[mt, :3] = a[mt]; sub[mt, 3] = 255
    sub = img[y2:y2 + mb.shape[0], x2:x2 + mb.shape[1]]
    sub[mb, :3] = b[mb]; sub[mb, 3] = 255
    # soft edge on the outside (anti-aliasing from the distance)
    edge = np.clip(nav + wht + 1 - dist, 0, 1)
    img[..., 3] = np.where(canvas_mask, 255, img[..., 3] * edge)
    im = Image.fromarray(img.astype(np.uint8), 'RGBA')
    # draw at 2x and scale down: smoother letter edges
    k = width / im.width
    im = im.resize((width, int(im.height * k)), Image.LANCZOS)
    im.save(out)
    print('wrote', out, im.size)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--top', default='WORD')
    ap.add_argument('--bottom', default='RUSH')
    ap.add_argument('--out', default=os.path.join(HERE, '..', 'assets', 'ui', 'logo.png'))
    ap.add_argument('--width', type=int, default=1000)
    a = ap.parse_args()
    build(a.top.upper(), a.bottom.upper(), a.out, a.width)
