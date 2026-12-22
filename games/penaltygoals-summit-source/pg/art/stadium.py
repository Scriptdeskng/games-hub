# Penalty Goals: the floodlit stadium seen from behind the penalty spot (1080x1920), painted style.
# The goal: posts at x 170 and 910, crossbar y 600, goal line y 860 (GOAL below). The net is its own layer so it
# can bulge when a goal goes in.
import random, math, subprocess
W, H = 1080, 1920
GOAL = dict(l=170, r=910, top=600, base=860, depth=70)
R = random.Random(11)
S = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><defs>',
 '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050b1e"/><stop offset=".6" stop-color="#0e1c40"/><stop offset="1" stop-color="#1d3360"/></linearGradient>',
 '<linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f8a3a"/><stop offset=".5" stop-color="#3a9e44"/><stop offset="1" stop-color="#2a7d34"/></linearGradient>',
 '<linearGradient id="stand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2240"/><stop offset="1" stop-color="#2a3460"/></linearGradient>',
 '<radialGradient id="flood" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffffff"/><stop offset=".2" stop-color="#fff6d8" stop-opacity=".9"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></radialGradient>',
 '<radialGradient id="pitchlight" cx="540" cy="1100" r="900" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>',
 '<linearGradient id="post" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cfd6dc"/><stop offset=".4" stop-color="#ffffff"/><stop offset="1" stop-color="#9aa4ac"/></linearGradient>',
 '<linearGradient id="bar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#e4e9ed"/><stop offset="1" stop-color="#9aa4ac"/></linearGradient>',
 '<filter id="b3"><feGaussianBlur stdDeviation="3"/></filter><filter id="b10"><feGaussianBlur stdDeviation="10"/></filter><filter id="b30" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="30"/></filter>',
 '<filter id="grassTex" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".5 .9" numOctaves="2" seed="4"/><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 .95"/><feComposite in2="SourceGraphic" operator="in"/></filter>',
 '</defs>']
S.append(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')
# stands: tiers of crowd (dots in the stands' colours, a few flashes), then a roof edge
S.append('<path d="M0,240 L1080,240 L1080,720 L0,720Z" fill="url(#stand)"/>')
cols = ['#e8e8e8', '#f0c040', '#3a7ad8', '#e04040', '#2a2a2a', '#ffffff', '#40b060', '#d8a070', '#8a5a3a']
for row in range(26):
    y = 260 + row * 17; size = 5 + row * .14
    x = R.uniform(-8, 8)
    while x < W:
        c = R.choice(cols)
        S.append(f'<circle cx="{x:.0f}" cy="{y + R.uniform(-2, 2):.0f}" r="{size:.1f}" fill="{c}" opacity="{.55 + row*.012:.2f}"/>')
        x += size * 2.2 + R.uniform(0, 3)
for _ in range(26):  # camera flashes
    x, y = R.uniform(0, W), R.uniform(270, 690)
    S.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="9" fill="#fff" opacity=".9" filter="url(#b3)"/>')
S.append('<rect y="700" width="1080" height="20" fill="#0b1226"/>')
S.append('<path d="M0,240 L1080,240 L1080,214 L0,214Z" fill="#0b1226"/>')
# floodlights with glow
for x in (90, 990):
    S.append(f'<rect x="{x-6}" y="40" width="12" height="190" fill="#2a3352"/>')
    S.append(f'<rect x="{x-70}" y="30" width="140" height="60" rx="8" fill="#3a4466"/>')
    for i in range(4):
        for j in range(2): S.append(f'<circle cx="{x-50+i*33}" cy="{48+j*24}" r="10" fill="#fffbe8"/>')
    S.append(f'<circle cx="{x}" cy="60" r="220" fill="url(#flood)" opacity=".55"/>')
# advertising boards behind the goal
S.append('<rect y="720" width="1080" height="70" fill="#0d2a5a"/>')
for i, (t, c) in enumerate([('VUMA', '#ffc83d'), ('PLAY FAIR', '#ffffff'), ('GOAL!', '#3ad870'), ('VUMA', '#ffc83d'), ('SUMMIT', '#7fd0ff')]):
    S.append(f'<rect x="{i*216+4}" y="724" width="208" height="62" rx="4" fill="#123a7a"/><text x="{i*216+108}" y="768" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="32" fill="{c}">{t}</text>')
# pitch with mowing stripes in perspective
S.append('<path d="M0,790 L1080,790 L1080,1920 L0,1920Z" fill="url(#grass)"/>')
vx, vy = 540, -600   # vanishing point
for i in range(-12, 13, 2):
    x0 = 540 + i * 140
    a = (x0 - vx) / (1920 - vy); xt = vx + a * (790 - vy)
    a2 = (x0 + 140 - vx) / (1920 - vy); xt2 = vx + a2 * (790 - vy)
    S.append(f'<path d="M{xt:.0f},790 L{xt2:.0f},790 L{x0+140},1920 L{x0},1920Z" fill="#ffffff" opacity=".05"/>')
for k in range(9):  # across stripes
    y0 = 790 + (1920 - 790) * ((k / 9) ** 1.6); y1 = 790 + (1920 - 790) * (((k + .5) / 9) ** 1.6)
    S.append(f'<rect y="{y0:.0f}" width="1080" height="{y1-y0:.0f}" fill="#000" opacity=".05"/>')
S.append(f'<rect y="790" width="1080" height="1130" fill="#000" filter="url(#grassTex)" opacity=".25"/>')
S.append(f'<rect width="{W}" height="{H}" fill="url(#pitchlight)"/>')
# lines: goal line, six-yard box, penalty box, penalty spot, arc
L = 'stroke="#f4f8f2" stroke-width="7" fill="none" opacity=".9"'
S.append(f'<path d="M0,862 L1080,862" {L}/>')
S.append(f'<path d="M100,862 L60,1000 L1020,1000 L980,862" {L}/>')
S.append(f'<path d="M-200,862 L-330,1330 L1410,1330 L1280,862" {L}/>')
S.append('<ellipse cx="540" cy="1555" rx="14" ry="8" fill="#f4f8f2"/>')
S.append(f'<path d="M330,1330 Q540,1420 750,1330" {L}/>')
# goal: back frame and the shadow; net is a separate layer; posts and bar in front
g = GOAL
S.append(f'<path d="M{g["l"]},{g["base"]} L{g["r"]},{g["base"]} L{g["r"]+40},{g["base"]+34} L{g["l"]-40},{g["base"]+34}Z" fill="#000" opacity=".25" filter="url(#b10)"/>')
S.append(f'<path d="M{g["l"]+30},{g["top"]-g["depth"]+70} L{g["r"]-30},{g["top"]-g["depth"]+70}" stroke="#c8d0d6" stroke-width="5"/>')
S.append(f'<path d="M{g["l"]+30},{g["top"]+0} L{g["l"]+30},{g["base"]-30} M{g["r"]-30},{g["top"]} L{g["r"]-30},{g["base"]-30}" stroke="#c8d0d6" stroke-width="4" opacity=".7"/>')
stadium_back = ''.join(S)
front = []
front.append(f'<rect x="{g["l"]-14}" y="{g["top"]-14}" width="16" height="{g["base"]-g["top"]+16}" rx="7" fill="url(#post)"/>')
front.append(f'<rect x="{g["r"]-2}" y="{g["top"]-14}" width="16" height="{g["base"]-g["top"]+16}" rx="7" fill="url(#post)"/>')
front.append(f'<rect x="{g["l"]-14}" y="{g["top"]-14}" width="{g["r"]-g["l"]+28}" height="16" rx="7" fill="url(#bar)"/>')
open('stadium.svg', 'w').write(stadium_back + ''.join(front) + '</svg>')
subprocess.run(['rsvg-convert', 'stadium.svg', '-o', 'stadium.png'], check=True)
# net: a perspective mesh between the frame and the back of the goal
N = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{g["r"]-g["l"]+40}" height="{g["base"]-g["top"]+40}" viewBox="{g["l"]-20} {g["top"]-20} {g["r"]-g["l"]+40} {g["base"]-g["top"]+40}">']
for x in range(g['l'], g['r'] + 1, 22):
    xb = g['l'] + 30 + (x - g['l']) * (g['r'] - g['l'] - 60) / (g['r'] - g['l'])
    N.append(f'<path d="M{x},{g["top"]} L{xb:.1f},{g["top"]+40} L{xb:.1f},{g["base"]-30}" stroke="#ffffff" stroke-width="1.6" fill="none" opacity=".45"/>')
for y in range(g['top'] + 40, g['base'] - 29, 20):
    N.append(f'<path d="M{g["l"]+30},{y} L{g["r"]-30},{y}" stroke="#ffffff" stroke-width="1.6" opacity=".45"/>')
for y in range(g['top'], g['base'] + 1, 20):
    N.append(f'<path d="M{g["l"]},{y} L{g["l"]+30},{min(y+40, g["base"]-30)} M{g["r"]},{y} L{g["r"]-30},{min(y+40, g["base"]-30)}" stroke="#ffffff" stroke-width="1.6" opacity=".4"/>')
N.append('</svg>')
open('net.svg', 'w').write(''.join(N))
subprocess.run(['rsvg-convert', 'net.svg', '-o', 'net.png'], check=True)
print('stadium ok')
