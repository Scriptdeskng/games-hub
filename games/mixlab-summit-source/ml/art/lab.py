# Mix Lab art, glossy cartoon style (soft gradients, big white highlights, chunky rounded shapes):
#   lab.png        the lab room (1080x1920): tiled wall, shelves with bottles, window, the bench
#   beaker_*.png   the beaker glass (front) and back; its inside is x 70..330, y 60..560 of a 400x600 canvas
#   flask_glass.png / flask_liquid.png   an Erlenmeyer flask; the liquid shape is white so the game can colour it
#   boom.png, smoke.png, bubble.png      the explosion cloud, a smoke puff, a bubble
#   board.png      the order board;  UI kit: btn_*.png, circle_*.png, tile.png, panel.png;  ic_*.png icons
import subprocess, math, random
def svg(name, w, h, body, defs=''):
    open(f'{name}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs>{defs}</defs>{body}</svg>')
    subprocess.run(['rsvg-convert', f'{name}.svg', '-o', f'{name}.png'], check=True)
R = random.Random(2)
# ---------------------------------------------------------------- room
D = ('<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a4aa8"/><stop offset="1" stop-color="#7a64c8"/></linearGradient>'
     '<linearGradient id="bench" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a6a"/><stop offset=".08" stop-color="#2a1e52"/><stop offset="1" stop-color="#1c1438"/></linearGradient>'
     '<linearGradient id="top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ee8ff"/><stop offset="1" stop-color="#5ac0e8"/></linearGradient>'
     '<radialGradient id="lamp" cx="540" cy="760" r="720" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
     '<filter id="b8"><feGaussianBlur stdDeviation="8"/></filter>')
S = ['<rect width="1080" height="1920" fill="url(#wall)"/>']
for y in range(0, 1260, 90):     # wall tiles
    for x in range(-45 * ((y // 90) % 2), 1080, 90):
        S.append(f'<rect x="{x+4}" y="{y+4}" width="82" height="82" rx="14" fill="#ffffff" opacity=".07"/>')
S.append('<rect width="1080" height="1920" fill="url(#lamp)"/>')
# window with a starry sky
S.append('<rect x="60" y="300" width="250" height="300" rx="30" fill="#2a1e52"/><rect x="76" y="316" width="218" height="268" rx="20" fill="#1a2a6a"/>')
for _ in range(20): S.append(f'<circle cx="{R.uniform(86, 284):.0f}" cy="{R.uniform(326, 574):.0f}" r="{R.uniform(1.5, 3.5):.1f}" fill="#fff" opacity=".8"/>')
S.append('<circle cx="250" cy="370" r="28" fill="#fff6c0"/><circle cx="262" cy="362" r="24" fill="#1a2a6a"/>')
S.append('<rect x="180" y="316" width="10" height="268" fill="#2a1e52"/><rect x="76" y="446" width="218" height="10" fill="#2a1e52"/>')
# shelves with bottles on both sides
def bottle(x, y, h, c, kind):
    if kind == 0:  # round flask
        return (f'<rect x="{x-8}" y="{y-h}" width="16" height="{h*.45:.0f}" fill="#d8f4ff" opacity=".8"/><circle cx="{x}" cy="{y-h*.35:.0f}" r="{h*.35:.0f}" fill="#d8f4ff" opacity=".8"/>'
                f'<circle cx="{x}" cy="{y-h*.3:.0f}" r="{h*.28:.0f}" fill="{c}"/><circle cx="{x-h*.12:.0f}" cy="{y-h*.42:.0f}" r="{h*.08:.0f}" fill="#fff" opacity=".7"/>')
    return (f'<rect x="{x-14}" y="{y-h}" width="28" height="{h}" rx="8" fill="#d8f4ff" opacity=".8"/><rect x="{x-10}" y="{y-h*.6:.0f}" width="20" height="{h*.58:.0f}" rx="6" fill="{c}"/>'
            f'<rect x="{x-16}" y="{y-h-10}" width="32" height="14" rx="5" fill="#ffffff"/><rect x="{x-8}" y="{y-h+6}" width="5" height="{h*.6:.0f}" rx="2" fill="#fff" opacity=".6"/>')
for sx in (720,):
    for row, sy in enumerate((420, 640)):
        S.append(f'<rect x="{sx}" y="{sy}" width="320" height="22" rx="10" fill="#2a1e52"/><rect x="{sx}" y="{sy}" width="320" height="8" rx="4" fill="#8a74d8"/>')
        for i in range(5):
            S.append(bottle(sx + 34 + i * 62, sy, R.uniform(70, 120), R.choice(['#ff5a7a', '#ffd23a', '#3ad8ff', '#7aff6a', '#c07aff', '#ff9a3a']), R.randint(0, 1)))
S.append('<rect x="40" y="640" width="300" height="22" rx="10" fill="#2a1e52"/><rect x="40" y="640" width="300" height="8" rx="4" fill="#8a74d8"/>')
for i in range(4): S.append(bottle(80 + i * 70, 640, R.uniform(70, 110), R.choice(['#ff5a7a', '#ffd23a', '#3ad8ff', '#7aff6a', '#c07aff']), (i + 1) % 2))
# periodic-table style poster
S.append('<rect x="380" y="120" width="320" height="200" rx="20" fill="#ffffff" opacity=".92"/>')
cols = ['#ff7a8a', '#ffd23a', '#7ae0ff', '#9aff7a', '#c79aff']
for r in range(4):
    for c in range(7):
        if (r, c) in [(0, 1), (0, 2), (0, 3), (0, 4), (0, 5)]: continue
        S.append(f'<rect x="{400 + c*42}" y="{140 + r*42}" width="36" height="36" rx="6" fill="{cols[(r*7+c) % 5]}"/>')
# the lab bench (the play area sits on it)
S.append('<rect x="0" y="1240" width="1080" height="680" fill="url(#bench)"/><rect x="0" y="1210" width="1080" height="44" rx="12" fill="url(#top)"/><rect x="0" y="1210" width="1080" height="10" fill="#d8f8ff"/>')
S.append('<rect x="40" y="1300" width="1000" height="560" rx="40" fill="#ffffff" opacity=".05"/>')
svg('lab', 1080, 1920, ''.join(S), D)
# ---------------------------------------------------------------- beaker (front glass with marks; back glass separate)
BW, BH = 400, 600
glassD = ('<linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff" stop-opacity=".55"/><stop offset=".18" stop-color="#ffffff" stop-opacity=".12"/>'
          '<stop offset=".8" stop-color="#ffffff" stop-opacity=".08"/><stop offset="1" stop-color="#ffffff" stop-opacity=".4"/></linearGradient>')
outline = 'M50,40 L70,60 L70,520 C70,550 90,570 120,570 L280,570 C310,570 330,550 330,520 L330,60 L350,40'
svg('beaker_back', BW, BH, '<path d="M70,60 L330,60 L330,520 C330,550 310,570 280,570 L120,570 C90,570 70,550 70,520Z" fill="#cfefff" opacity=".22"/>')
F = [f'<path d="{outline}" fill="none" stroke="#e8fbff" stroke-width="12" stroke-linejoin="round" stroke-linecap="round" opacity=".95"/>',
     '<path d="M70,60 L330,60 L330,520 C330,550 310,570 280,570 L120,570 C90,570 70,550 70,520Z" fill="url(#g)"/>',
     '<rect x="96" y="90" width="22" height="420" rx="11" fill="#fff" opacity=".55"/><rect x="128" y="90" width="8" height="360" rx="4" fill="#fff" opacity=".35"/>']
for i in range(1, 4):   # capacity marks for 3 pours
    y = 560 - i * 150
    F.append(f'<path d="M300,{y} L330,{y}" stroke="#ffffff" stroke-width="6" stroke-linecap="round" opacity=".85"/><text x="290" y="{y+8}" text-anchor="end" font-family="Arial Black, Arial" font-size="22" fill="#fff" opacity=".7">{i}</text>')
svg('beaker_front', BW, BH, ''.join(F), glassD)
# ---------------------------------------------------------------- flask (glass + a white liquid shape for tinting)
FW, FH = 200, 260
flaskPath = 'M78,14 L122,14 L122,92 L186,222 C194,240 182,254 162,254 L38,254 C18,254 6,240 14,222 L78,92Z'
liquid = 'M70,140 L130,140 L176,226 C182,238 174,246 160,246 L40,246 C26,246 18,238 24,226Z'
svg('flask_liquid', FW, FH, f'<path d="{liquid}" fill="#ffffff"/>')
svg('flask_glass', FW, FH, f'<path d="{flaskPath}" fill="#cfefff" opacity=".2"/><path d="{flaskPath}" fill="none" stroke="#e8fbff" stroke-width="9" stroke-linejoin="round"/>'
    '<rect x="70" y="6" width="60" height="18" rx="8" fill="#e8fbff"/><path d="M46,214 L88,128" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".6"/><path d="M88,30 L88,84" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".55"/>'
    '<ellipse cx="100" cy="150" rx="40" ry="6" fill="#fff" opacity=".25"/>')
# ---------------------------------------------------------------- boom, smoke, bubble
B = []
pts = []
for i in range(24):
    a = i / 24 * math.pi * 2; r = 220 if i % 2 == 0 else 130
    pts.append(f'{300 + r*math.cos(a):.0f},{300 + r*math.sin(a):.0f}')
B.append(f'<polygon points="{" ".join(pts)}" fill="#ffd23a"/>')
pts2 = [f'{300 + (160 if i % 2 == 0 else 95)*math.cos(i/24*math.pi*2 + .13):.0f},{300 + (160 if i % 2 == 0 else 95)*math.sin(i/24*math.pi*2 + .13):.0f}' for i in range(24)]
B.append(f'<polygon points="{" ".join(pts2)}" fill="#ff7a2a"/>')
for (x, y, r) in [(300, 300, 110), (220, 260, 70), (380, 250, 75), (250, 360, 70), (360, 360, 72), (300, 210, 60)]:
    B.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#5a5470"/><circle cx="{x-r*.25:.0f}" cy="{y-r*.3:.0f}" r="{r*.55:.0f}" fill="#7a7494"/>')
B.append('<text x="300" y="335" text-anchor="middle" font-family="Arial Black, Arial" font-weight="900" font-size="96" fill="#ffffff" stroke="#2a1e52" stroke-width="10" paint-order="stroke">BOOM!</text>')
svg('boom', 600, 600, ''.join(B))
svg('smoke', 200, 200, '<circle cx="100" cy="110" r="60" fill="#6a6484"/><circle cx="70" cy="90" r="42" fill="#7a7494"/><circle cx="130" cy="88" r="46" fill="#7a7494"/><circle cx="96" cy="70" r="38" fill="#8a84a4"/>')
svg('bubble', 80, 80, '<circle cx="40" cy="40" r="34" fill="#ffffff" opacity=".25" stroke="#ffffff" stroke-width="4" stroke-opacity=".8"/><circle cx="28" cy="28" r="8" fill="#fff" opacity=".9"/>')
# ---------------------------------------------------------------- order board (chalkboard on a wooden frame)
svg('board', 1000, 300, '<rect x="0" y="10" width="1000" height="290" rx="40" fill="#1c1438"/><rect x="0" y="0" width="1000" height="286" rx="40" fill="#c08a4a"/>'
    '<rect x="22" y="22" width="956" height="242" rx="26" fill="#2c4a46"/><rect x="22" y="22" width="956" height="60" rx="26" fill="#ffffff" opacity=".05"/>'
    '<circle cx="60" cy="60" r="10" fill="#8a5a2a"/><circle cx="940" cy="60" r="10" fill="#8a5a2a"/>')
# ---------------------------------------------------------------- UI kit: glossy candy glass
def pill(name, top, mid, bot, w=220, h=120):
    r = h * .44
    body = (f'<rect x="4" y="16" width="{w-8}" height="{h-20}" rx="{r}" fill="{bot}"/>'
            f'<rect x="4" y="4" width="{w-8}" height="{h-20}" rx="{r}" fill="url(#g{name})"/>'
            f'<rect x="{r*.5:.0f}" y="10" width="{w - r:.0f}" height="{h*.26:.0f}" rx="{h*.13:.0f}" fill="#ffffff" opacity=".55"/>'
            f'<rect x="4" y="4" width="{w-8}" height="{h-20}" rx="{r}" fill="none" stroke="#ffffff" stroke-width="4" opacity=".5"/>')
    svg(name, w, h, body, f'<linearGradient id="g{name}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{top}"/><stop offset="1" stop-color="{mid}"/></linearGradient>')
COLS = {'violet': ('#c08aff', '#8a4ae8', '#5a2aa8'), 'lime': ('#c8ff6a', '#6ad82a', '#3a9a1a'), 'cyan': ('#8af0ff', '#2ab8e8', '#1a7aa8'),
        'orange': ('#ffd06a', '#ff8a2a', '#c0501a'), 'pink': ('#ffa8d0', '#ff4a9a', '#b8206a'), 'white': ('#ffffff', '#e4e8f8', '#a8acd0'), 'grey': ('#e0e0ec', '#a8a8c0', '#70708a')}
for n, (t, m, b) in COLS.items():
    pill(f'btn_{n}', t, m, b)
    svg(f'circle_{n}', 140, 150, f'<circle cx="70" cy="80" r="64" fill="{b}"/><circle cx="70" cy="70" r="64" fill="url(#c{n})"/><ellipse cx="70" cy="36" rx="38" ry="18" fill="#fff" opacity=".55"/><circle cx="70" cy="70" r="62" fill="none" stroke="#fff" stroke-width="4" opacity=".5"/>',
        f'<linearGradient id="c{n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{t}"/><stop offset="1" stop-color="{m}"/></linearGradient>')
svg('tile', 120, 120, '<rect x="2" y="12" width="116" height="106" rx="30" fill="#a8acd0"/><rect x="2" y="2" width="116" height="108" rx="30" fill="#ffffff"/><rect x="10" y="8" width="100" height="24" rx="12" fill="#eef0ff"/>')
svg('panel', 120, 120, '<rect x="2" y="12" width="116" height="106" rx="30" fill="#140e2a"/><rect x="2" y="2" width="116" height="108" rx="30" fill="#2a1e52"/><rect x="2" y="2" width="116" height="108" rx="30" fill="none" stroke="#8a74d8" stroke-width="4"/>')
# ---------------------------------------------------------------- icons (white glyphs for buttons; colour ones for coin, heart, star, hint)
I = {
 'gear': ''.join(f'<rect x="56" y="12" width="16" height="24" rx="5" fill="#fff" transform="rotate({a} 64 64)"/>' for a in range(0, 360, 45)) + '<circle cx="64" cy="64" r="32" fill="#fff"/><circle cx="64" cy="64" r="13" fill="#8a4ae8"/>',
 'sound': '<path d="M20,48 L44,48 L72,24 L72,104 L44,80 L20,80Z" fill="#fff"/><path d="M86,44 C96,54 96,74 86,84 M98,32 C116,50 116,78 98,96" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round"/>',
 'sound_off': '<path d="M20,48 L44,48 L72,24 L72,104 L44,80 L20,80Z" fill="#fff"/><path d="M88,48 L116,80 M116,48 L88,80" stroke="#fff" stroke-width="10" stroke-linecap="round"/>',
 'music': '<path d="M48,30 L104,16 L104,84" stroke="#fff" stroke-width="10" fill="none" stroke-linejoin="round"/><path d="M48,30 L48,98" stroke="#fff" stroke-width="10"/><ellipse cx="36" cy="100" rx="18" ry="14" fill="#fff"/><ellipse cx="92" cy="86" rx="18" ry="14" fill="#fff"/>',
 'music_off': '<path d="M48,30 L104,16 L104,84" stroke="#fff" stroke-width="10" fill="none" stroke-linejoin="round"/><path d="M48,30 L48,98" stroke="#fff" stroke-width="10"/><ellipse cx="36" cy="100" rx="18" ry="14" fill="#fff"/><ellipse cx="92" cy="86" rx="18" ry="14" fill="#fff"/><path d="M16,16 L112,112" stroke="#ff4a9a" stroke-width="12" stroke-linecap="round"/>',
 'back': '<path d="M80,20 L36,64 L80,108" stroke="#fff" stroke-width="18" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
 'help': '<path d="M42,44 C42,24 86,20 86,46 C86,62 64,62 64,82" stroke="#fff" stroke-width="14" fill="none" stroke-linecap="round"/><circle cx="64" cy="106" r="9" fill="#fff"/>',
 'shop': '<path d="M20,40 L108,40 L98,104 C97,110 92,114 86,114 L42,114 C36,114 31,110 30,104Z" fill="#fff"/><path d="M44,40 C44,18 84,18 84,40" stroke="#fff" stroke-width="9" fill="none"/>',
 'play': '<path d="M40,22 L108,64 L40,106Z" fill="#fff" stroke="#fff" stroke-width="10" stroke-linejoin="round"/>',
 'trash': '<rect x="30" y="38" width="68" height="76" rx="10" fill="#fff"/><rect x="22" y="24" width="84" height="14" rx="6" fill="#fff"/><rect x="52" y="12" width="24" height="12" rx="4" fill="#fff"/><path d="M50,54 L50,98 M64,54 L64,98 M78,54 L78,98" stroke="#ff8a2a" stroke-width="6"/>',
 'hint': '<circle cx="64" cy="54" r="38" fill="#ffd23a"/><rect x="46" y="86" width="36" height="22" rx="6" fill="#c0c4e0"/><rect x="50" y="108" width="28" height="10" rx="5" fill="#a0a4c0"/><circle cx="52" cy="42" r="10" fill="#fff" opacity=".7"/>',
 'heart': '<path d="M64,112 C30,88 10,66 10,42 C10,22 26,10 42,10 C54,10 60,18 64,26 C68,18 74,10 86,10 C102,10 118,22 118,42 C118,66 98,88 64,112Z" fill="#ff4a9a"/><ellipse cx="38" cy="36" rx="12" ry="8" fill="#fff" opacity=".55"/>',
 'heart_empty': '<path d="M64,112 C30,88 10,66 10,42 C10,22 26,10 42,10 C54,10 60,18 64,26 C68,18 74,10 86,10 C102,10 118,22 118,42 C118,66 98,88 64,112Z" fill="#4a3a7a"/>',
 'coin': '<polygon points="64,8 112,36 112,92 64,120 16,92 16,36" fill="#c0901a"/><polygon points="64,4 110,30 110,86 64,112 18,86 18,30" fill="#ffd23a"/><path d="M52,40 L76,40 L76,52 L88,84 C90,90 86,94 80,94 L48,94 C42,94 38,90 40,84 L52,52Z" fill="#fff" opacity=".9"/><path d="M46,78 L82,78 L86,88 L42,88Z" fill="#3ad8ff"/>',
 'star': '<path d="M64,10 L80,46 L118,48 L88,72 L98,110 L64,88 L30,110 L40,72 L10,48 L48,46Z" fill="#ffd23a" stroke="#c0901a" stroke-width="5" stroke-linejoin="round"/><path d="M50,40 L62,36" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".7"/>',
 'star_off': '<path d="M64,10 L80,46 L118,48 L88,72 L98,110 L64,88 L30,110 L40,72 L10,48 L48,46Z" fill="#4a3a7a" stroke="#2a1e52" stroke-width="5" stroke-linejoin="round"/>',
 'flask': '<path d="M50,12 L78,12 L78,48 L112,106 C116,114 110,120 100,120 L28,120 C18,120 12,114 16,106 L50,48Z" fill="#fff"/><path d="M40,80 L88,80 L104,108 L24,108Z" fill="#3ad8ff"/>',
 'check': '<circle cx="64" cy="64" r="56" fill="#6ad82a"/><path d="M36,66 L56,86 L94,44" stroke="#fff" stroke-width="16" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
}
for k, v in I.items(): svg(f'ic_{k}', 128, 128, v)
print('lab ok')
