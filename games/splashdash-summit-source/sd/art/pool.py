# Splash Dash art: a top-down competition pool, drawn as clean "broadcast graphics" vector art.
#   pool.png         1080x1920 scene: deck tiles, the pool (water y 300..1290 = 25 m, five 200px lanes from x 40),
#                    lane ropes, bottom lane lines with T ends, backstroke flags at 5 m, starting blocks, the control deck
#   caustics.png     soft light-ripple tile laid over the water and slowly moved by the game
#   swimmer parts    (top-down, heading up, all on one 160x320 canvas so they stack):
#                    legs_i, body_i (race suit), head_i (cap from behind), face_i (face up, for backstroke),
#                    and arm_i on its own 44x180 canvas, pivot at the shoulder (22,166)  — i = swimmer 0..4
#   foam.png, splash.png, drop.png, shadow.png   water effects
#   UI kit:  btn_*.png (240x130, slice [52,56,62,56]), circle_*.png (150x160), panel.png / card.png (130, slice [40,40,48,40])
#   icons:   ic_*.png (white glyph, navy outline);  medals: medal_1/2/3.png
import subprocess, math, random
def svg(name, w, h, body, defs=''):
    open(f'{name}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs>{defs}</defs>{body}</svg>')
    subprocess.run(['rsvg-convert', f'{name}.svg', '-o', f'{name}.png'], check=True)
R = random.Random(7)
NAVY = '#12305e'
# ---------------------------------------------------------------- the pool scene
PX0, PX1, PY0, PY1 = 40, 1040, 300, 1290          # water
LANE = 200
D = ('<linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1fb8e0"/><stop offset=".5" stop-color="#26c6ea"/><stop offset="1" stop-color="#1aa8d8"/></linearGradient>'
     '<linearGradient id="edge" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0a6aa0" stop-opacity=".45"/><stop offset=".06" stop-color="#0a6aa0" stop-opacity="0"/>'
     '<stop offset=".94" stop-color="#0a6aa0" stop-opacity="0"/><stop offset="1" stop-color="#0a6aa0" stop-opacity=".45"/></linearGradient>'
     '<linearGradient id="deckDark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a4a86"/><stop offset="1" stop-color="#0e2a54"/></linearGradient>'
     f'<clipPath id="water_clip"><rect x="{PX0}" y="{PY0}" width="{PX1-PX0}" height="{PY1-PY0}"/></clipPath>'
     '<radialGradient id="glow" cx=".5" cy=".45" r=".7"><stop offset="0" stop-color="#9af0ff" stop-opacity=".35"/><stop offset=".6" stop-color="#9af0ff" stop-opacity="0"/><stop offset="1" stop-color="#04406a" stop-opacity=".35"/></radialGradient>'
     '<filter id="soft"><feGaussianBlur stdDeviation="3"/></filter><filter id="soft8"><feGaussianBlur stdDeviation="8"/></filter>'
     '<pattern id="deck" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="#e9eef3"/><rect x="2" y="2" width="56" height="56" rx="4" fill="#f6f9fb"/></pattern>'
     '<pattern id="tiles" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="none" stroke="#ffffff" stroke-opacity=".10" stroke-width="2"/></pattern>')
S = ['<rect width="1080" height="1920" fill="url(#deck)"/>']
# deck stripes and a drain grille along the pool
S.append(f'<rect x="0" y="{PY0-70}" width="1080" height="14" fill="#cfd9e2"/>')
# the dark control deck (below the blocks)
S.append(f'<rect x="0" y="1395" width="1080" height="525" fill="url(#deckDark)"/><rect x="0" y="1395" width="1080" height="8" fill="#2a6ab0"/>')
for x in range(-200, 1200, 120):   # faint diagonal speed stripes
    S.append(f'<path d="M{x},1920 L{x+260},1403 L{x+300},1403 L{x+40},1920Z" fill="#ffffff" opacity=".035"/>')
# coping (rounded white edge) and gutter
S.append(f'<rect x="{PX0-26}" y="{PY0-26}" width="{PX1-PX0+52}" height="{PY1-PY0+52}" rx="22" fill="#ffffff"/>')
S.append(f'<rect x="{PX0-26}" y="{PY0-26}" width="{PX1-PX0+52}" height="{PY1-PY0+52}" rx="22" fill="none" stroke="#c4d2de" stroke-width="3"/>')
S.append(f'<rect x="{PX0-8}" y="{PY0-8}" width="{PX1-PX0+16}" height="{PY1-PY0+16}" rx="8" fill="#0d6c9e"/>')
# water
S.append(f'<rect x="{PX0}" y="{PY0}" width="{PX1-PX0}" height="{PY1-PY0}" fill="url(#water)"/>')
S.append(f'<rect x="{PX0}" y="{PY0}" width="{PX1-PX0}" height="{PY1-PY0}" fill="url(#tiles)"/>')
S.append(f'<rect x="{PX0}" y="{PY0}" width="{PX1-PX0}" height="{PY1-PY0}" fill="url(#edge)"/>')
# depth and light: brighter in the middle, darker at the walls, soft light shafts, gentle surface waves
S.append(f'<rect x="{PX0}" y="{PY0}" width="{PX1-PX0}" height="{PY1-PY0}" fill="url(#glow)"/>')
SH = []
for i, x in enumerate(range(PX0 - 300, PX1, 170)):
    SH.append(f'<path d="M{x},{PY0} L{x+90},{PY0} L{x+390},{PY1} L{x+250},{PY1}Z" fill="#ffffff" opacity="{0.05 + 0.03 * (i % 3):.2f}"/>')
S.append(f'<g clip-path="url(#water_clip)" filter="url(#soft8)">{"".join(SH)}</g>')
WV = []
R2 = random.Random(3)
for _ in range(70):
    x, y, w = R2.uniform(PX0, PX1 - 60), R2.uniform(PY0 + 10, PY1 - 10), R2.uniform(40, 110)
    WV.append(f'<path d="M{x:.0f},{y:.0f} q{w/4:.0f},-7 {w/2:.0f},0 t{w/2:.0f},0" stroke="#ffffff" stroke-width="3" fill="none" opacity="{R2.uniform(.10, .22):.2f}" stroke-linecap="round"/>')
S.append(f'<g clip-path="url(#water_clip)">{"".join(WV)}</g>')

# bottom lane lines with T ends (seen through the water: dark navy, soft)
G = ['<g opacity=".55" filter="url(#soft)">']
for i in range(5):
    cx = PX0 + LANE * i + LANE / 2
    G.append(f'<rect x="{cx-9}" y="{PY0+80}" width="18" height="{PY1-PY0-160}" fill="#0a2a5a"/>')
    for yy in (PY0 + 80, PY1 - 80): G.append(f'<rect x="{cx-40}" y="{yy-9}" width="80" height="18" fill="#0a2a5a"/>')
    G.append(f'<rect x="{cx-9}" y="{PY0}" width="18" height="40" fill="#0a2a5a"/><rect x="{cx-30}" y="{PY0+22}" width="60" height="18" fill="#0a2a5a"/>')
    G.append(f'<rect x="{cx-9}" y="{PY1-40}" width="18" height="40" fill="#0a2a5a"/><rect x="{cx-30}" y="{PY1-40}" width="60" height="18" fill="#0a2a5a"/>')
G.append('</g>'); S += G
# lane ropes: discs, red for the last 5 m at each end, then alternating blue/white
M = (PY1 - PY0) / 25.0
def rope(x, edge=False):
    out = [f'<rect x="{x-3}" y="{PY0}" width="6" height="{PY1-PY0}" fill="#0a3a6a" opacity=".5"/>']
    y = PY0 + 8; k = 0
    while y < PY1 - 6:
        m = (y - PY0) / M
        c = '#ff4a4a' if (m < 5 or m > 20) else ('#ffffff' if k % 2 else '#2a7ae8')
        if abs(m - 12.5) < .6: c = '#ffd23a'
        out.append(f'<ellipse cx="{x}" cy="{y+3}" rx="13" ry="8" fill="#000" opacity=".18"/><ellipse cx="{x}" cy="{y}" rx="13" ry="8" fill="{c}"/>'
                   f'<ellipse cx="{x-3}" cy="{y-3}" rx="6" ry="2.5" fill="#fff" opacity=".55"/>')
        y += 19; k += 1
    return ''.join(out)
for k in range(1, 5): S.append(rope(PX0 + LANE * k))
# backstroke flags at 5 m from each wall
for m in (5, 20):
    y = PY0 + m * M
    S.append(f'<line x1="{PX0-30}" y1="{y}" x2="{PX1+30}" y2="{y}" stroke="#0a2a4a" stroke-width="3" opacity=".7"/>')
    cols = ['#ff4a4a', '#ffffff', '#2a7ae8', '#ffd23a']
    for j, x in enumerate(range(PX0 - 10, PX1 + 10, 34)):
        S.append(f'<path d="M{x},{y} L{x+28},{y} L{x+14},{y+26}Z" fill="{cols[j % 4]}" stroke="#0a2a4a" stroke-width="1.5" opacity=".95"/>')
    for x in (PX0 - 34, PX1 + 34): S.append(f'<circle cx="{x}" cy="{y}" r="9" fill="#5a6a7a"/>')
# touch pads at both walls
for y in (PY0, PY1 - 14):
    for i in range(5):
        S.append(f'<rect x="{PX0+LANE*i+20}" y="{y}" width="{LANE-40}" height="14" rx="4" fill="#ffe04a" opacity=".9"/>')
# starting blocks below the pool, lane numbers
for i in range(5):
    cx = PX0 + LANE * i + LANE / 2
    S.append(f'<rect x="{cx-58}" y="{PY1+30}" width="116" height="86" rx="12" fill="#0a2a4a" opacity=".25" transform="translate(0,6)"/>')
    S.append(f'<rect x="{cx-58}" y="{PY1+30}" width="116" height="86" rx="12" fill="#ffffff" stroke="#b8c6d4" stroke-width="3"/>')
    S.append(f'<rect x="{cx-46}" y="{PY1+40}" width="92" height="50" rx="8" fill="#2f3e52"/><rect x="{cx-46}" y="{PY1+40}" width="92" height="6" rx="3" fill="#56667a"/>')
    S.append(f'<text x="{cx}" y="{PY1+108}" font-family="Passion One" font-weight="bold" font-size="22" text-anchor="middle" fill="{NAVY}">{i+1}</text>')
    # lane numbers at the far wall
    S.append(f'<text x="{cx}" y="{PY0-36}" font-family="Passion One" font-weight="bold" font-size="30" text-anchor="middle" fill="#9aaabb">{i+1}</text>')
svg('pool', 1080, 1920, ''.join(S), D)

# caustics: a soft light-ripple tile (512x512, tileable because every ripple is drawn wrapped)
C = []
for _ in range(46):
    x, y, r = R.uniform(0, 512), R.uniform(0, 512), R.uniform(20, 60)
    pts = []
    for a in range(0, 360, 30):
        rr = r * R.uniform(.7, 1.25); pts.append((x + rr * math.cos(math.radians(a)), y + rr * math.sin(math.radians(a))))
    d = 'M' + ' '.join(f'{px:.0f},{py:.0f}' for px, py in pts) + 'Z'
    for dx in (-512, 0, 512):
        for dy in (-512, 0, 512):
            C.append(f'<path d="{d}" transform="translate({dx},{dy})" fill="none" stroke="#ffffff" stroke-width="{R.uniform(2.5, 5):.1f}" stroke-linejoin="round" opacity="{R.uniform(.25, .5):.2f}"/>')
svg('caustics', 512, 512, f'<g filter="url(#c)">{"".join(C)}</g>', '<filter id="c"><feGaussianBlur stdDeviation="2.2"/></filter>')

# ---------------------------------------------------------------- swimmers (five looks)
SW = [  # skin, skin shade, cap, cap shade, suit, suit trim
    ('#c98a5e', '#a86c44', '#ffd23a', '#e0a800', '#12305e', '#ffd23a'),   # 0: player — gold cap, navy suit
    ('#7a4a2e', '#5e3820', '#ff4a5a', '#c82838', '#1a1a2a', '#ff4a5a'),
    ('#f0c8a8', '#d8a888', '#2a7ae8', '#1a58b8', '#2a2a3a', '#2a7ae8'),
    ('#a86a42', '#884e2e', '#3ad07a', '#209a54', '#203a2a', '#3ad07a'),
    ('#e0b088', '#c08a64', '#ff8a2a', '#d0661a', '#3a1a3a', '#ff8a2a'),
]
for i, (sk, skd, cap, capd, suit, trim) in enumerate(SW):
    # legs: two legs from the hips (y 190) to the feet (y 312), slightly apart
    L = []
    for s in (-1, 1):
        x0 = 80 + s * 14
        L.append(f'<path d="M{x0-13},186 C{x0-14},230 {x0-10},262 {x0-7},292 L{x0+7},292 C{x0+9},262 {x0+12},230 {x0+13},186Z" fill="{sk}"/>')
        L.append(f'<path d="M{x0-8},288 C{x0-10},300 {x0-8},316 {x0},318 C{x0+8},316 {x0+10},300 {x0+8},288Z" fill="{skd}"/>')
        L.append(f'<path d="M{x0-13},186 C{x0-14},214 {x0-12},230 {x0-11},244 L{x0+11},244 C{x0+12},230 {x0+14},214 {x0+13},186Z" fill="{suit}"/>')   # knee-length race suit
        L.append(f'<rect x="{x0+s*6-2}" y="190" width="4" height="52" fill="{trim}" opacity=".9"/>')
    svg(f'legs_{i}', 160, 320, ''.join(L))
    # body: shoulders (y 92) to hips, race suit with straps
    B = [f'<path d="M36,104 C36,90 50,84 80,84 C110,84 124,90 124,104 C124,130 112,150 106,170 C104,186 100,196 80,198 C60,196 56,186 54,170 C48,150 36,130 36,104Z" fill="{sk}"/>',
         f'<path d="M52,110 C60,104 68,104 72,110 L88,110 C92,104 100,104 108,110 C110,132 104,150 104,170 C102,188 98,198 80,200 C62,198 58,188 56,170 C56,150 50,132 52,110Z" fill="{suit}"/>',
         f'<path d="M56,118 C62,150 62,180 66,196" stroke="{trim}" stroke-width="5" fill="none"/><path d="M104,118 C98,150 98,180 94,196" stroke="{trim}" stroke-width="5" fill="none"/>',
         f'<path d="M44,100 C52,92 64,90 72,92" stroke="#ffffff" stroke-width="4" fill="none" opacity=".25" stroke-linecap="round"/>']
    svg(f'body_{i}', 160, 320, ''.join(B))
    # head from behind (freestyle / butterfly): cap dome, goggle strap, ears
    H = [f'<ellipse cx="80" cy="64" rx="28" ry="30" fill="{skd}"/>',
         f'<ellipse cx="53" cy="70" rx="5" ry="8" fill="{sk}"/><ellipse cx="107" cy="70" rx="5" ry="8" fill="{sk}"/>',
         f'<path d="M52,66 C52,40 64,32 80,32 C96,32 108,40 108,66 C108,82 96,92 80,92 C64,92 52,82 52,66Z" fill="{cap}"/>',
         f'<path d="M56,48 C64,38 72,36 80,36" stroke="#ffffff" stroke-width="5" fill="none" opacity=".45" stroke-linecap="round"/>',
         f'<path d="M80,34 L80,90" stroke="{capd}" stroke-width="3" opacity=".6"/>',
         f'<path d="M52,74 C64,80 96,80 108,74" stroke="#1a1a24" stroke-width="5" fill="none"/>']
    svg(f'head_{i}', 160, 320, ''.join(H))
    # face up (backstroke): face, goggles, cap over the top
    F = [f'<ellipse cx="80" cy="66" rx="27" ry="30" fill="{sk}"/>',
         f'<path d="M52,58 C52,36 64,30 80,30 C96,30 108,36 108,58 C98,52 62,52 52,58Z" fill="{cap}"/>',
         f'<path d="M52,58 C62,54 98,54 108,58" stroke="{capd}" stroke-width="3" fill="none"/>',
         f'<rect x="58" y="62" width="44" height="6" rx="3" fill="#1a1a24"/><ellipse cx="68" cy="66" rx="10" ry="8" fill="#1a2a4a"/><ellipse cx="92" cy="66" rx="10" ry="8" fill="#1a2a4a"/>',
         f'<ellipse cx="65" cy="63" rx="4" ry="2.5" fill="#9ae0ff"/><ellipse cx="89" cy="63" rx="4" ry="2.5" fill="#9ae0ff"/>',
         f'<path d="M74,80 C76,82 84,82 86,80" stroke="{skd}" stroke-width="3" fill="none" stroke-linecap="round"/>',
         f'<path d="M72,88 C76,92 84,92 88,88" stroke="#8a3a2a" stroke-width="3" fill="none" stroke-linecap="round"/>']
    svg(f'face_{i}', 160, 320, ''.join(F))
    # arm: straight arm pointing forward (up) from the shoulder pivot (22,166); hand at the top
    A = [f'<path d="M12,166 C10,120 12,70 15,34 L29,34 C32,70 34,120 32,166 C30,176 14,176 12,166Z" fill="{sk}"/>',
         f'<path d="M14,40 C12,24 14,8 22,4 C30,8 32,24 30,40Z" fill="{skd}"/>',
         f'<path d="M16,160 C15,120 16,80 18,46" stroke="#ffffff" stroke-width="3" fill="none" opacity=".22" stroke-linecap="round"/>']
    svg(f'arm_{i}', 44, 180, ''.join(A))
# water effects
svg('foam', 200, 260, '<g filter="url(#f)">' + ''.join(
    f'<circle cx="{100 + R.uniform(-1, 1) * (20 + y * .28):.0f}" cy="{y}" r="{R.uniform(6, 14) * (1 - y / 400):.1f}" fill="#ffffff" opacity="{.85 - y / 360:.2f}"/>'
    for y in range(10, 250, 4)) + '</g>', '<filter id="f"><feGaussianBlur stdDeviation="2"/></filter>')
svg('splash', 200, 200, '<circle cx="100" cy="100" r="70" fill="none" stroke="#ffffff" stroke-width="12" opacity=".9"/><circle cx="100" cy="100" r="46" fill="#ffffff" opacity=".35"/>'
    + ''.join(f'<circle cx="{100+86*math.cos(a):.0f}" cy="{100+86*math.sin(a):.0f}" r="7" fill="#ffffff"/>' for a in [k * math.pi / 5 for k in range(10)]))
svg('drop', 40, 40, '<circle cx="20" cy="20" r="14" fill="#ffffff"/><circle cx="15" cy="15" r="5" fill="#bdf2ff"/>')
svg('shadow', 160, 320, '<ellipse cx="80" cy="170" rx="60" ry="140" fill="#063a5a" opacity=".35" filter="url(#s)"/>', '<filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter>')

# ---------------------------------------------------------------- UI kit: flat "sticker" sports style (navy outline, darker lip, light top band)
def shade(c, k):
    c = c.lstrip('#'); r, g, b = (int(c[i:i+2], 16) for i in (0, 2, 4))
    f = (lambda v: v * k) if k < 1 else (lambda v: v + (255 - v) * (k - 1))
    return '#%02x%02x%02x' % tuple(max(0, min(255, round(f(v)))) for v in (r, g, b))
COL = {'aqua': '#22c4ea', 'yellow': '#ffcf2a', 'coral': '#ff5e52', 'navy': '#2a5aa8', 'white': '#ffffff', 'grey': '#a8b6c4', 'green': '#36cf72'}
for n, c in COL.items():
    w, h = 240, 130
    body = (f'<rect x="4" y="10" width="{w-8}" height="{h-14}" rx="36" fill="{NAVY}"/>'
            f'<rect x="10" y="10" width="{w-20}" height="{h-24}" rx="30" fill="{shade(c, .72)}"/>'
            f'<rect x="10" y="10" width="{w-20}" height="{h-36}" rx="30" fill="{c}"/>'
            f'<rect x="22" y="18" width="{w-44}" height="30" rx="15" fill="{shade(c, 1.45)}" opacity=".9"/>'
            f'<rect x="4" y="4" width="{w-8}" height="{h-8}" rx="36" fill="none" stroke="{NAVY}" stroke-width="8"/>')
    svg(f'btn_{n}', w, h, body)
    w, h = 150, 160
    svg(f'circle_{n}', w, h, f'<circle cx="75" cy="83" r="69" fill="{NAVY}"/><circle cx="75" cy="79" r="63" fill="{shade(c, .72)}"/><circle cx="75" cy="73" r="63" fill="{c}"/>'
        f'<ellipse cx="75" cy="38" rx="40" ry="18" fill="{shade(c, 1.45)}" opacity=".9"/><circle cx="75" cy="77" r="69" fill="none" stroke="{NAVY}" stroke-width="8"/>')
svg('panel', 130, 130, f'<rect x="4" y="4" width="122" height="122" rx="32" fill="{NAVY}"/><rect x="10" y="10" width="110" height="104" rx="26" fill="#1d4a8e"/>'
    f'<rect x="10" y="10" width="110" height="94" rx="26" fill="#25599f"/><rect x="4" y="4" width="122" height="122" rx="32" fill="none" stroke="{NAVY}" stroke-width="8"/>')
svg('card', 130, 130, f'<rect x="4" y="4" width="122" height="122" rx="32" fill="{NAVY}"/><rect x="10" y="10" width="110" height="104" rx="26" fill="#bfe6f4"/>'
    f'<rect x="10" y="10" width="110" height="94" rx="26" fill="#ffffff"/><rect x="4" y="4" width="122" height="122" rx="32" fill="none" stroke="{NAVY}" stroke-width="8"/>')
# tap pads (left / right): a big rounded pad with a hand print
svg('pad', 130, 130, f'<rect x="4" y="4" width="122" height="122" rx="40" fill="{NAVY}"/><rect x="10" y="10" width="110" height="104" rx="34" fill="#0f78a8"/>'
    f'<rect x="10" y="10" width="110" height="94" rx="34" fill="#1aa6d8"/><rect x="4" y="4" width="122" height="122" rx="40" fill="none" stroke="{NAVY}" stroke-width="8"/>')

# ---------------------------------------------------------------- icons: white glyph on a navy outline with a drop
def icon(name, glyph, size=128, fill='#ffffff'):
    body = (f'<g transform="translate(0,6)" fill="{NAVY}" stroke="{NAVY}" stroke-width="14" stroke-linejoin="round">{glyph}</g>'
            f'<g fill="{NAVY}" stroke="{NAVY}" stroke-width="14" stroke-linejoin="round">{glyph}</g>'
            f'<g fill="{fill}">{glyph}</g>')
    svg(f'ic_{name}', size, size, body)
def gear():
    p = []
    for k in range(8):
        a = k * 45
        p.append(f'<rect x="56" y="14" width="16" height="22" rx="4" transform="rotate({a} 64 64)"/>')
    return ''.join(p) + '<path d="M64,30 A34,34 0 1 1 63.9,30Z M64,50 A14,14 0 1 0 64.1,50Z" fill-rule="evenodd"/>'
icon('gear', gear())
spk = '<path d="M22,50 L44,50 L70,26 L70,102 L44,78 L22,78Z"/>'
icon('sound', spk + '<path d="M82,44 C92,54 92,74 82,84 L88,90 C102,76 102,52 88,38Z"/><path d="M94,30 C112,48 112,80 94,98 L100,104 C122,82 122,46 100,24Z"/>')
icon('sound_off', spk + '<path d="M84,46 L92,38 L104,50 L116,38 L124,46 L112,58 L124,70 L116,78 L104,66 L92,78 L84,70 L96,58Z" transform="translate(-14,6)"/>')
note = '<path d="M46,24 L104,14 L104,84 A16,13 0 1 1 92,72 L92,36 L58,42 L58,94 A16,13 0 1 1 46,82Z"/>'
icon('music', note)
icon('music_off', note + '<path d="M20,28 L28,20 L110,102 L102,110Z"/>')
icon('back', '<path d="M78,18 L92,32 L60,64 L92,96 L78,110 L32,64Z"/>')
icon('play', '<path d="M38,20 C38,14 44,11 50,14 L106,56 C112,60 112,68 106,72 L50,114 C44,117 38,114 38,108Z"/>')
icon('help', '<path d="M40,42 C40,22 56,14 66,14 C84,14 96,26 96,42 C96,58 80,64 76,72 L76,80 L56,80 L56,68 C56,54 76,50 76,42 C76,36 72,32 66,32 C60,32 58,36 58,42Z"/><circle cx="66" cy="100" r="12"/>')
icon('shop', '<path d="M24,44 L104,44 L96,110 L32,110Z"/><path d="M44,48 L44,36 C44,20 54,14 64,14 C74,14 84,20 84,36 L84,48 L74,48 L74,36 C74,28 70,24 64,24 C58,24 54,28 54,36 L54,48Z"/>')
heart = '<path d="M64,110 C30,86 12,66 12,44 C12,26 26,14 42,14 C52,14 60,20 64,28 C68,20 76,14 86,14 C102,14 116,26 116,44 C116,66 98,86 64,110Z"/>'
icon('heart', heart, fill='#ff5e6a'); icon('heart_empty', heart, fill='#5a6f8e')
star = '<path d="M64,8 L80,44 L118,48 L90,74 L98,112 L64,92 L30,112 L38,74 L10,48 L48,44Z"/>'
icon('star', star, fill='#ffd23a'); icon('star_off', star, fill='#4a6a96')
icon('check', '<path d="M18,64 L34,48 L54,68 L96,22 L112,38 L54,100Z"/>', fill='#36cf72')
icon('clock', '<circle cx="64" cy="70" r="46"/><rect x="54" y="8" width="20" height="16" rx="4"/>', fill='#ffffff')
svg('ic_clock', 128, 128, open('ic_clock.svg').read().split('</defs>')[1].replace('</svg>', '') + f'<path d="M64,70 L64,42" stroke="{NAVY}" stroke-width="9" stroke-linecap="round"/><path d="M64,70 L84,80" stroke="{NAVY}" stroke-width="9" stroke-linecap="round"/><circle cx="64" cy="70" r="7" fill="{NAVY}"/>')
icon('bolt', '<path d="M76,8 L26,74 L58,74 L48,120 L102,50 L70,50Z"/>', fill='#ffd23a')
icon('hand', '<path d="M40,110 C30,96 24,80 24,66 L24,46 C24,40 34,40 34,46 L34,62 L38,62 L38,24 C38,16 50,16 50,24 L50,58 L54,58 L54,16 C54,8 66,8 66,16 L66,58 L70,58 L70,22 C70,14 82,14 82,22 L82,62 L86,62 L86,38 C86,30 98,30 98,38 L98,78 C98,96 90,110 76,114Z"/>')
icon('trophy', '<path d="M38,16 L90,16 L90,52 C90,70 78,80 64,80 C50,80 38,70 38,52Z"/><path d="M38,24 L18,24 C18,46 28,56 40,56 L40,48 C32,48 28,40 28,32 L38,32Z"/><path d="M90,24 L110,24 C110,46 100,56 88,56 L88,48 C96,48 100,40 100,32 L90,32Z"/><rect x="56" y="78" width="16" height="18"/><rect x="38" y="96" width="52" height="16" rx="4"/>', fill='#ffd23a')
# coin: gold coin with a wave
svg('ic_coin', 128, 128, f'<circle cx="64" cy="70" r="54" fill="{NAVY}"/><circle cx="64" cy="64" r="54" fill="{NAVY}"/><circle cx="64" cy="64" r="47" fill="#e0a400"/><circle cx="64" cy="60" r="45" fill="#ffcf2a"/>'
    f'<circle cx="64" cy="60" r="34" fill="none" stroke="#fff3b0" stroke-width="5" opacity=".8"/>'
    f'<path d="M36,66 C44,56 52,56 58,62 C64,68 72,68 78,62 C84,56 90,56 94,60" stroke="#c88a00" stroke-width="8" fill="none" stroke-linecap="round"/>'
    f'<path d="M36,52 C44,42 52,42 58,48 C64,54 72,54 78,48 C84,42 90,42 94,46" stroke="#c88a00" stroke-width="8" fill="none" stroke-linecap="round"/>')
# medals
for n, (c, cd, rib) in {'1': ('#ffd23a', '#d89a00', '#ff5e52'), '2': ('#dfe8f0', '#9aaabb', '#2a7ae8'), '3': ('#e8a060', '#a8622a', '#36cf72')}.items():
    svg(f'medal_{n}', 128, 160, f'<path d="M36,0 L60,60 L80,60 L56,0Z" fill="{rib}" stroke="{NAVY}" stroke-width="6" stroke-linejoin="round"/><path d="M92,0 L68,60 L48,60 L72,0Z" fill="{shade(rib, .8)}" stroke="{NAVY}" stroke-width="6" stroke-linejoin="round"/>'
        f'<circle cx="64" cy="104" r="48" fill="{NAVY}"/><circle cx="64" cy="104" r="40" fill="{cd}"/><circle cx="64" cy="100" r="38" fill="{c}"/>'
        f'<text x="64" y="120" font-family="Passion One" font-weight="bold" font-size="52" text-anchor="middle" fill="{cd}">{n}</text>')
print('art ok')
