# Rebuilds the "11 Bedtime" PSD logo template with our own words, using its effect stack
# (values read from the PSD and its rendered preview): Lilita One.
#  Main line: 10% arc warp; radial-ish gold->orange fill (gradient + yellow "glow" overlay),
#             cream inner highlight 5px from the top, brown inner shadow 10px from the bottom,
#             backdrop: hard 20px chocolate outline (69,33,9) + hard near-black drop 20px down (8,5,2).
#  Second line: 5% arc warp; cream fill (243,225,189); hard rust drop shadow 20px down (159,65,0).
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

FONT = 'LilitaOne-Regular.ttf'

def word_mask(text, px, arc):
    f = ImageFont.truetype(FONT, int(px))
    l, t, r, b = f.getbbox(text)
    pad = int(px * 0.25)
    W, H = r - l + 2 * pad, b - t + 2 * pad
    im = Image.new('L', (W, H), 0)
    ImageDraw.Draw(im).text((pad - l, pad - t), text, font=f, fill=255)
    m = np.asarray(im, np.float32) / 255
    # Photoshop horizontal "Arc" warp: the middle lifts relative to the ends
    amp = arc * (r - l) * 0.5
    Ho = H + int(np.ceil(amp)) + 4
    yy, xx = np.mgrid[0:Ho, 0:W].astype(np.float32)
    lift = amp * (1 - ((xx - W / 2) / (W / 2)) ** 2)
    src_y = yy - (amp - lift)                       # sample each column from its lifted position
    out = ndi.map_coordinates(m, [src_y, xx], order=1, mode='constant', cval=0)
    return np.clip(out, 0, 1)

def trim(m, pad=60):
    ys, xs = np.nonzero(m > 0.02)
    m = m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return np.pad(m, pad)

def shift(a, dx, dy):
    return ndi.shift(a, (dy, dx), order=1, mode='constant')

def dilate(mask, r):
    d = ndi.distance_transform_edt(mask < 0.5)
    return np.clip(r + 0.5 - d, 0, 1)

def layer(out, rgb, a):
    a = a[..., None]
    out[..., :3] = rgb * a + out[..., :3] * (1 - a)
    out[..., 3:] = a + out[..., 3:] * (1 - a)

def main_line(text, px):
    m = trim(word_mask(text, px, 0.10), 80)
    H, W = m.shape
    ys, xs = np.nonzero(m > 0.5)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    yy, xx = np.mgrid[0:H, 0:W]
    # vertical gold (top) -> orange (bottom), plus a yellow glow from the top centre (the "Glow Gradient")
    tv = np.clip((yy - y0) / max(1, y1 - y0), 0, 1)
    dist = np.sqrt(((xx - (x0 + x1) / 2) / ((x1 - x0) * 0.55)) ** 2 + ((yy - y0) / ((y1 - y0) * 1.25)) ** 2)
    glow = np.clip(1 - dist, 0, 1) ** 0.8
    gold, orange, yellow = np.array([255, 196, 0.]), np.array([255, 92, 4.]), np.array([255, 222, 0.])
    base = gold * (1 - tv[..., None]) + orange * tv[..., None]
    fill = base * (1 - glow[..., None]) + yellow * glow[..., None]
    # inner highlight: cream band 5px along the top inside edge
    hi = m * (1 - shift(m, 0, 6))
    fill = fill * (1 - hi[..., None]) + np.array([255, 246, 222.]) * hi[..., None]
    # inner shadow: brown band 10px along the bottom inside edge
    lo = m * (1 - shift(m, 0, -11))
    fill = fill * (1 - lo[..., None]) + np.array([176, 80, 0.]) * lo[..., None]
    outline = dilate(m, 20)
    drop = shift(outline, 0, 20)
    out = np.zeros((H, W, 4), np.float32)
    layer(out, np.array([8, 5, 2.]), drop)
    layer(out, np.array([69, 33, 9.]), outline)
    layer(out, fill, m)
    return out

def second_line(text, px):
    m = trim(word_mask(text, px, 0.05), 60)
    H, W = m.shape
    out = np.zeros((H, W, 4), np.float32)
    layer(out, np.array([159, 65, 0.]), shift(m, 0, 20))
    layer(out, np.array([243, 225, 189.]), m)
    return out

def to_img(a):
    a = a.copy(); a[..., 3] *= 255
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
    return im.crop(im.getbbox())

def build(top, bottom, top_px=274, bottom_px=150, gap=-10):
    a = to_img(main_line(top, top_px))
    b = to_img(second_line(bottom, bottom_px)) if bottom else None
    W = max(a.width, b.width if b else 0)
    H = a.height + (b.height + gap if b else 0)
    o = Image.new('RGBA', (W, H))
    o.alpha_composite(a, ((W - a.width) // 2, 0))
    if b: o.alpha_composite(b, ((W - b.width) // 2, a.height + gap))
    return o

if __name__ == '__main__':
    top = sys.argv[1] if len(sys.argv) > 1 else 'BEDTIME'
    bottom = sys.argv[2] if len(sys.argv) > 2 else 'STORIES'
    out = sys.argv[3] if len(sys.argv) > 3 else 'logo_out.png'
    im = build(top, bottom)
    im.save(out); print(out, im.size)
