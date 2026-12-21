# Putt Party logo, built from the "07 Final Episode" PSD logo template (values read from the PSD):
#   Lilita One, 5% horizontal arc warp on both words.
#   Top word (204px):    vertical gradient grey (220) -> white, 4px white inner stroke, hard grey (174) drop 15px down.
#   Bottom word (280px): vertical gradient green (162,211,55) -> yellow (255,244,77), 4px yellow inner stroke,
#                        hard green (69,137,3) drop 15px down.
#   Whole group: 20px black outside stroke.
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

FONT = '/home/claude/up/LilitaOne-Regular.ttf'

def word_mask(text, px, arc=0.05):
    f = ImageFont.truetype(FONT, int(px))
    l, t, r, b = f.getbbox(text)
    pad = int(px * 0.3)
    W, H = r - l + 2 * pad, b - t + 2 * pad
    im = Image.new('L', (W, H), 0)
    ImageDraw.Draw(im).text((pad - l, pad - t), text, font=f, fill=255)
    m = np.asarray(im, np.float32) / 255
    amp = arc * (r - l) * 0.5
    Ho = H + int(np.ceil(amp)) + 4
    yy, xx = np.mgrid[0:Ho, 0:W].astype(np.float32)
    lift = amp * (1 - ((xx - W / 2) / (W / 2)) ** 2)
    out = ndi.map_coordinates(m, [yy - (amp - lift), xx], order=1, mode='constant', cval=0)
    return np.clip(out, 0, 1)

def dilate(mask, r):
    d = ndi.distance_transform_edt(mask < 0.5)
    return np.clip(r + 0.5 - d, 0, 1)

def erode(mask, r):
    d = ndi.distance_transform_edt(mask >= 0.5)
    return np.clip(d - r + 0.5, 0, 1) * mask

def layer(out, rgb, a):
    a = a[..., None]
    out[..., :3] = rgb * a + out[..., :3] * (1 - a)
    out[..., 3:] = a + out[..., 3:] * (1 - a)

def word(text, px, c_bottom, c_top, stroke, drop):
    m = word_mask(text, px)
    H, W = m.shape
    ys, _ = np.nonzero(m > 0.5); y0, y1 = ys.min(), ys.max()
    t = np.clip((np.arange(H) - y0) / max(1, y1 - y0), 0, 1)[:, None, None]      # 0 at the top
    fill = np.array(c_top, np.float32) * (1 - t) + np.array(c_bottom, np.float32) * t
    fill = np.broadcast_to(fill, (H, W, 3)).copy()
    ring = m - erode(m, 4)                                                         # 4px inside stroke
    fill = fill * (1 - ring[..., None]) + np.array(stroke, np.float32) * ring[..., None]
    sh = ndi.shift(m, (15, 0), order=1, mode='constant')                           # hard drop 15px down
    return m, fill, sh, np.array(drop, np.float32)

def build(top='PUTT', bottom='PARTY', top_px=204, bottom_px=280, gap=-28):
    a = word(top, top_px, (220, 220, 220), (255, 255, 255), (255, 255, 255), (174, 174, 174))
    b = word(bottom, bottom_px, (162, 211, 55), (255, 244, 77), (255, 244, 77), (69, 137, 3))
    def bounds(m): ys, xs = np.nonzero(m > 0.02); return ys.min(), ys.max() + 16, xs.min(), xs.max()
    (ay0, ay1, ax0, ax1), (by0, by1, bx0, bx1) = bounds(a[0]), bounds(b[0])
    pad = 40
    W = max(ax1 - ax0, bx1 - bx0) + 2 * pad
    H = (ay1 - ay0) + (by1 - by0) + gap + 2 * pad
    canvas = np.zeros((H, W, 4), np.float32)
    shape = np.zeros((H, W), np.float32)
    parts = []
    for (m, fill, sh, dc), (y0, y1, x0, x1), oy in ((a, (ay0, ay1, ax0, ax1), pad), (b, (by0, by1, bx0, bx1), pad + (ay1 - ay0) + gap)):
        ox = (W - (x1 - x0)) // 2
        def place(arr):
            out = np.zeros((H, W) + arr.shape[2:], np.float32)
            crop = arr[y0:y1, x0:x1]
            out[oy:oy + crop.shape[0], ox:ox + crop.shape[1]] = crop
            return out
        pm, pf, ps = place(m), place(fill), place(sh)
        shape = np.maximum(shape, np.maximum(pm, ps))
        parts.append((pm, pf, ps, dc))
    layer(canvas, np.zeros(3), dilate(shape, 20))                                  # group: 20px black outside stroke
    for pm, pf, ps, dc in parts:
        layer(canvas, dc, ps)
        a_ = pm[..., None]
        canvas[..., :3] = pf * a_ + canvas[..., :3] * (1 - a_)
        canvas[..., 3:] = a_ + canvas[..., 3:] * (1 - a_)
    canvas[..., 3] *= 255
    im = Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8), 'RGBA')
    return im.crop(im.getbbox())

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'logo.png'
    im = build(); im.save(out); print(out, im.size)
