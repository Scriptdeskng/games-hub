# Keeper kit recolouring data (run once after changing the keeper's sprite sheet).
#   assets/keeper/kit-mask.png    which kit part each pixel of the sheet belongs to:
#                                 red = shirt, green = trim, blue = shorts/sleeves, yellow = boots
#   assets/keeper/kit-colors.json every colour of each part (step 6) with its brightness and saturation relative
#                                 to that part's base colour
# At run time scripts/main.js builds a palette per part for the level's kit, runs Summit's palette swap
# (summit.recolor) with it, and keeps the swapped pixels only where the mask says that part is: so skin, face,
# socks and collar never change, and seams between two kit colours change with their part (no speckles).
import json, colorsys
from PIL import Image
im = Image.open('assets/keeper/goalkeeper.webp').convert('RGBA')
frames = json.load(open('assets/keeper/goalkeeper-texturepacker.json'))['frames']
CLOTHES = ['keeper_body', 'keeper_arm_l', 'keeper_arm_r', 'keeper_short_l', 'keeper_short_r']
LEGS = ['keeper_leg_l', 'keeper_leg_r']
BASE = {'shirt': '#d01a1a', 'trim': '#22983a', 'shorts': '#24324e', 'boots': '#4a6c9c'}
CODE = {'shirt': (255, 0, 0, 255), 'trim': (0, 255, 0, 255), 'shorts': (0, 0, 255, 255), 'boots': (255, 255, 0, 255)}
def hsv(c): return colorsys.rgb_to_hsv(*(v / 255 for v in c))
def part_of(c, legs):
    h, s, v = hsv(c); h *= 360
    if legs: return 'boots' if 195 <= h <= 235 and s > 0.2 and v > 0.3 else None
    if (h <= 7 or h >= 350) and s > 0.55 and v > 0.45: return 'shirt'
    if 80 <= h <= 170 and s > 0.3 and v > 0.18: return 'trim'
    if 200 <= h <= 240 and 0.18 <= s <= 0.8 and 0.1 <= v <= 0.55: return 'shorts'
    return None
def skinlike(c):
    h, s, v = hsv(c); h *= 360
    return 8 <= h <= 42 and 0.18 <= s <= 0.8 and v >= 0.28
def light(c):
    h, s, v = hsv(c); return s < 0.15 and v > 0.6            # collar, socks, stripes of white
mask = Image.new('RGBA', im.size, (0, 0, 0, 0)); M = mask.load(); P = im.load()
cols = {k: {} for k in BASE}
for names, legs in ((CLOTHES, False), (LEGS, True)):
    for n in names:
        f = frames['goallkeeper/' + n]; r = f['frame']
        w, h = (r['h'], r['w']) if f['rotated'] else (r['w'], r['h'])
        X0, Y0 = r['x'], r['y']
        lab = {}; skin = set()
        for y in range(h):
            for x in range(w):
                p = P[X0 + x, Y0 + y]
                if p[3] < 20: continue
                part = part_of(p[:3], legs)
                if part: lab[(x, y)] = part
                elif skinlike(p[:3]): skin.add((x, y))
        # protect skin (hands, neck, legs) and a 2 px rim around it
        prot = set(skin)
        for _ in range(2):
            prot |= {(x + dx, y + dy) for (x, y) in prot for dx in (-1, 0, 1) for dy in (-1, 0, 1)}
        # grow each part into the in-between pixels next to it (dark outlines, blends between two kit colours)
        for _ in range(4 if not legs else 1):
            add = {}
            for y in range(h):
                for x in range(w):
                    if (x, y) in lab or (x, y) in prot: continue
                    p = P[X0 + x, Y0 + y]
                    if p[3] < 20 or light(p[:3]): continue
                    cnt = {}
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            q = lab.get((x + dx, y + dy))
                            if q: cnt[q] = cnt.get(q, 0) + 1
                    if cnt: add[(x, y)] = max(cnt, key=cnt.get)
            lab.update(add)
        # drop specks: parts of fewer than 5 connected pixels (stray shading in hands and faces)
        seen = set()
        for start in list(lab):
            if start in seen: continue
            comp, stack = [], [start]; seen.add(start)
            while stack:
                c = stack.pop(); comp.append(c)
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    q = (c[0] + dx, c[1] + dy)
                    if q in lab and q not in seen and lab[q] == lab[start]: seen.add(q); stack.append(q)
            if len(comp) < 5:
                for c in comp: del lab[c]
        for (x, y), part in lab.items():
            M[X0 + x, Y0 + y] = CODE[part]
            c = tuple(min(255, round(v / 6) * 6) for v in P[X0 + x, Y0 + y][:3])
            cols[part][c] = 1
mask.save('assets/keeper/kit-mask.png')
res = {}
for part, cs in cols.items():
    bh, bs, bv = hsv(tuple(int(BASE[part][i:i + 2], 16) for i in (1, 3, 5)))
    res[part] = [['#%02x%02x%02x' % c, round(hsv(c)[2] / bv, 3), round(hsv(c)[1] / bs, 3)] for c in cs]
    print(part, len(res[part]))
json.dump({'tolerance': 6, 'parts': res}, open('assets/keeper/kit-colors.json', 'w'))
