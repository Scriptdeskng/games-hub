# Quote Crack art: Hitapps cryptogram sprites (sprites.zip) tinted into skins, the asset kit's backgrounds and
# effects, the kit icons shared with Word Bunch, and the PSD-template logo.
import os, shutil, json, sys, random
import numpy as np, cv2
from PIL import Image
S = '/home/claude/g4/6e4f3b54-sprites/sprites'; K = '/mnt/user-data/uploads/resources/assets'; P = '/home/claude/qc/assets'
WB = '/home/claude/bunch/assets'
def tint(src, hexc, out):
    a = np.array(Image.open(src).convert('RGBA')).astype(np.float32); c = np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
    a[..., :3] = a[..., :3] / 255 * c; Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(out)
COL = dict(green='#35c25a', blue='#3d8dff', orange='#ff9a2a', red='#ff5454', white='#ffffff', grey='#b8c4d6', navy='#24407a', sky='#e8f4ff', gold='#ffc21a', purple='#9a5cff')
for k, v in COL.items():
    tint(f'{S}/BigButtonBg.png', v, f'{P}/ui/pill_{k}.png')
    tint(f'{S}/ButtonBgWhite.png', v, f'{P}/ui/tile_{k}.png')
    tint(f'{S}/button.png', v, f'{P}/ui/circle_{k}.png')
copy = {'Cell Selected.png': 'ui/cell_sel.png', 'Group 398.png': 'icons/heart.png', 'Icon_Settings.png': 'icons/gear.png', 'Icon_Back.png': 'icons/back.png',
        'Icon_Hint.png': 'icons/hint.png', 'Shine.png': 'fx/shine.png', 'Spark.png': 'fx/spark.png', 'Star 19.png': 'fx/star.png', 'Highlight.png': 'fx/highlight.png',
        'CheckIcon.png': 'icons/check.png', 'Shine2.png': 'fx/shine2.png', 'Pop-Up Background.png': 'ui/panel.png', 'Mistake.png': 'icons/mistake.png',
        'Icon_chevron_right.png': 'icons/next.png', 'Home.png': 'icons/home_cat.png'}
for a, b in copy.items(): shutil.copy(f'{S}/{a}', f'{P}/{b}')
tint(f'{S}/Group 398.png', '#c9d3e3', f'{P}/icons/heart_off.png')
tint(f'{S}/Star 19.png', '#ffc21a', f'{P}/icons/star.png'); tint(f'{S}/Star 19.png', '#9fb3d1', f'{P}/icons/star_off.png')
for f in ['coin.png', 'play.png', 'sound.png', 'sound_off.png', 'music.png', 'music_off.png', 'shop.png']: shutil.copy(f'{WB}/icons/{f}', f'{P}/icons/{f}')
for f in ['confetti_1.png', 'confetti_2.png', 'confetti_3.png', 'confetti_4.png', 'confetti_5.png', 'confetti_6.png', 'rays.png', 'ring.png', 'glow_25.png', 'glow_65.png']: shutil.copy(f'{WB}/fx/{f}', f'{P}/fx/{f}')
shutil.copy('/home/claude/work/qc_logo.png', f'{P}/ui/logo.png')
sys.path.insert(0, '/home/claude/qc/tools'); from quotes import QUOTES
for c in sorted({q[2] for q in QUOTES}): shutil.copy(f'{S}/{c}.png', f'{P}/cat/{c}.png')
# backgrounds (kit backgrounds no other game uses: 130 and 137) with kit glows
W, H = 1080, 1920
def bg(n):
    im = cv2.imread(f'{K}/0/Background_{n}.png'); s = H / im.shape[0]; im = cv2.resize(im, (int(im.shape[1] * s), H), interpolation=cv2.INTER_CUBIC); x = (im.shape[1] - W) // 2; return im[:, x:x + W].copy()
def eff(n, size):
    e = cv2.imread(f'{K}/3/Effect_{n}.png'); return cv2.resize(e, (size, size), interpolation=cv2.INTER_AREA)
def screen(base, e, cx, cy, op):
    h, w = e.shape[:2]; x0, y0 = cx - w // 2, cy - h // 2; bx0, by0, bx1, by1 = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    b = base[by0:by1, bx0:bx1].astype(np.float32) / 255; f = e[by0 - y0:by1 - y0, bx0 - x0:bx1 - x0].astype(np.float32) / 255 * op
    base[by0:by1, bx0:bx1] = ((1 - (1 - b) * (1 - f)) * 255).astype(np.uint8)
def tintg(base, col, top, bottom, op):
    y = np.arange(H, dtype=np.float32); g = np.clip((y - top) / max(1, bottom - top), 0, 1)[:, None, None] * op
    base[:] = (base.astype(np.float32) * (1 - g) + np.array(col[::-1], np.float32) * g).astype(np.uint8)
rng = random.Random(3)
def sparkle(base, n, area):
    for _ in range(n): s = rng.randint(30, 90); screen(base, eff(rng.choice([22, 25]), s), rng.randint(area[0], area[2]), rng.randint(area[1], area[3]), rng.uniform(0.35, 0.8))
m = bg(130); tintg(m, (40, 110, 220), 0, 1, 0.25); screen(m, eff(0, 1400), W // 2, 420, 0.5); sparkle(m, 14, (40, 60, W - 40, 1800)); tintg(m, (70, 150, 240), 1100, 1920, 0.45)
cv2.imwrite(f'{P}/bg/bg_menu.jpg', m, [cv2.IMWRITE_JPEG_QUALITY, 86])
g = bg(130); tintg(g, (35, 100, 210), 0, 1, 0.55); screen(g, eff(25, 1000), 200, 160, 0.4); sparkle(g, 8, (30, 40, W - 30, 600))
cv2.imwrite(f'{P}/bg/bg_game.jpg', g, [cv2.IMWRITE_JPEG_QUALITY, 86])
pp = bg(137); tintg(pp, (40, 90, 200), 0, 1, 0.3); screen(pp, eff(65, 1700), W // 2, 640, 0.5); sparkle(pp, 16, (30, 40, W - 30, 1880))
cv2.imwrite(f'{P}/bg/bg_pop.jpg', pp, [cv2.IMWRITE_JPEG_QUALITY, 84])
print('art ok')
