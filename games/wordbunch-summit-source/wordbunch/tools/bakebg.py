# Bakes Word Bunch backgrounds (1080x1920) from the asset kit: a sky background + glow/flare effects (screen blend)
# + small sparkles + a soft tint at the bottom where the word tiles sit.
import cv2, numpy as np, random, sys
K = '/mnt/user-data/uploads/resources/assets'
OUT = sys.argv[1]
W, H = 1080, 1920
def bg(n):
    im = cv2.imread(f'{K}/0/Background_{n}.png', cv2.IMREAD_COLOR)
    s = H / im.shape[0]; im = cv2.resize(im, (int(im.shape[1] * s), H), interpolation=cv2.INTER_CUBIC)
    x = (im.shape[1] - W) // 2; return im[:, x:x + W].copy()
def eff(n, size):
    e = cv2.imread(f'{K}/3/Effect_{n}.png', cv2.IMREAD_UNCHANGED)
    if e.shape[2] == 4:  # premultiply alpha onto black for a screen blend
        a = e[:, :, 3:4].astype(np.float32) / 255; e = (e[:, :, :3].astype(np.float32) * a).astype(np.uint8)
    return cv2.resize(e, (size, size), interpolation=cv2.INTER_AREA)
def screen(base, e, cx, cy, op=1.0):
    h, w = e.shape[:2]; x0, y0 = cx - w // 2, cy - h // 2
    bx0, by0, bx1, by1 = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if bx0 >= bx1 or by0 >= by1: return
    b = base[by0:by1, bx0:bx1].astype(np.float32) / 255
    f = e[by0 - y0:by1 - y0, bx0 - x0:bx1 - x0].astype(np.float32) / 255 * op
    base[by0:by1, bx0:bx1] = ((1 - (1 - b) * (1 - f)) * 255).astype(np.uint8)
def tint(base, color, top, bottom, op):
    g = np.zeros((H, 1, 1), np.float32); y = np.arange(H)
    g[:, 0, 0] = np.clip((y - top) / max(1, bottom - top), 0, 1) * op
    c = np.array(color[::-1], np.float32).reshape(1, 1, 3)
    base[:] = (base.astype(np.float32) * (1 - g) + c * g).astype(np.uint8)
def sparkles(base, rng, n, area, sizes=(40, 110), op=(0.5, 0.9)):
    for _ in range(n):
        s = rng.randint(*sizes); e = eff(rng.choice([22, 25]), s)
        screen(base, e, rng.randint(area[0], area[2]), rng.randint(area[1], area[3]), rng.uniform(*op))

rng = random.Random(7)
# menu: rays + clouds, a big flare behind the logo, sparkles
m = bg(134); screen(m, eff(0, 1500), W // 2, 470, 0.55); screen(m, eff(25, 900), W // 2, 470, 0.45)
sparkles(m, rng, 14, (40, 60, W - 40, 1100)); tint(m, (86, 176, 246), 1000, 1920, 0.55); sparkles(m, rng, 8, (40, 1250, W - 40, 1850), (30, 80), (0.4, 0.8)); cv2.imwrite(f'{OUT}/bg_menu.jpg', m, [cv2.IMWRITE_JPEG_QUALITY, 86])
# win/fail backdrop: soft blue light burst
w = bg(9); tint(w, (29, 95, 194), 0, 1, 0.5); screen(w, eff(65, 1700), W // 2, 640, 0.55); screen(w, eff(25, 1000), W // 2, 640, 0.35); sparkles(w, rng, 16, (30, 40, W - 30, 1880), (30, 90), (0.35, 0.75)); cv2.imwrite(f'{OUT}/bg_pop.jpg', w, [cv2.IMWRITE_JPEG_QUALITY, 84])
# game backgrounds (one per 10 levels)
plan = [(8, '#1b5fb8', 1, 0), (136, '#1c5cae', 22, 1), (9, '#1b62b8', 25, 0), (131, '#4a35b0', 1, 1),
        (135, '#1b5fb8', 22, 0), (132, '#7a2fb0', 25, 1)]
for i, (n, col, flare, side) in enumerate(plan):
    g = bg(n)
    fx = 220 if side == 0 else W - 220
    screen(g, eff(flare, 1100), fx, 180, 0.45)
    sparkles(g, rng, 9, (30, 40, W - 30, 700), (30, 90), (0.35, 0.7))
    rgb = tuple(int(col[k:k + 2], 16) for k in (1, 3, 5))
    tint(g, rgb, 300, 1900, 0.42)
    cv2.imwrite(f'{OUT}/bg_{i + 1}.jpg', g, [cv2.IMWRITE_JPEG_QUALITY, 84])
print('ok')
