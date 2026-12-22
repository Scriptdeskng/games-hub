# Save the Child: the jungle river background (1080x1920), painted look: atmospheric layers, textured foliage and bark,
# sun rays through haze, a murky river with reflections. The rope's pulley mount sits under the branch at (620, 250).
import random, math, subprocess
W, H = 1080, 1920
R = random.Random(5)
def canopy(y0, amp, step, seed, x0=-80, x1=W + 80, bottom=H):
    rr = random.Random(seed); pts = []; x = x0
    while x <= x1:
        pts.append((x, y0 - rr.uniform(0, amp))); x += rr.uniform(step * .6, step * 1.3)
    d = f'M{x0},{bottom} L{pts[0][0]:.0f},{pts[0][1]:.0f} '
    for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
        d += f'C{xa + (xb-xa)*.1:.0f},{ya - (xb-xa)*.55:.0f} {xb - (xb-xa)*.1:.0f},{yb - (xb-xa)*.55:.0f} {xb:.0f},{yb:.0f} '
    return d + f'L{x1},{bottom} Z'
def leaf(cx, cy, l, w, ang, fill, op=1, vein=None):
    s = (f'<g transform="translate({cx:.0f},{cy:.0f}) rotate({ang:.0f})" opacity="{op}">'
         f'<path d="M0,0 C{w},{-l*.2:.0f} {w*.9:.0f},{-l*.75:.0f} 0,{-l} C{-w*.9:.0f},{-l*.75:.0f} {-w},{-l*.2:.0f} 0,0Z" fill="{fill}"/>')
    if vein:  # big leaves get a lit half, a shaded half and some texture
        s += (f'<path d="M0,0 C{w},{-l*.2:.0f} {w*.9:.0f},{-l*.75:.0f} 0,{-l} Q{w*.08:.1f},{-l*.5:.0f} 0,0Z" fill="#000" opacity=".22"/>'
              f'<path d="M0,0 C{-w},{-l*.2:.0f} {-w*.9:.0f},{-l*.75:.0f} 0,{-l} Q{w*.08:.1f},{-l*.5:.0f} 0,0Z" fill="#d8f0b0" opacity=".1"/>'
              f'<path d="M0,0 C{w},{-l*.2:.0f} {w*.9:.0f},{-l*.75:.0f} 0,{-l} C{-w*.9:.0f},{-l*.75:.0f} {-w},{-l*.2:.0f} 0,0Z" fill="#071207" filter="url(#foliageTex)" opacity=".35"/>')
        for k in range(1, 6):
            t = k / 6.5
            s += f'<path d="M0,{-l*t:.0f} Q{w*.35:.0f},{-l*t - l*.06:.0f} {w*.7*(1-t*.6):.0f},{-l*t - l*.12:.0f} M0,{-l*t:.0f} Q{-w*.35:.0f},{-l*t - l*.06:.0f} {-w*.7*(1-t*.6):.0f},{-l*t - l*.12:.0f}" stroke="{vein}" stroke-width="1.5" fill="none" opacity=".35"/>' 
    if vein: s += f'<path d="M0,0 Q{w*.08:.1f},{-l*.5:.0f} 0,{-l*.96:.0f}" stroke="{vein}" stroke-width="{max(1.5, w*.05):.1f}" fill="none" opacity=".5"/>'
    return s + '</g>'
def palm(cx, cy, size, ang, c1, c2, n=9, flip=1):
    """a drooping palm/fern frond: rachis with leaflets on both sides"""
    s = f'<g transform="translate({cx},{cy}) rotate({ang}) scale({flip},1)">'
    d = f'M0,0 C{size*.25:.0f},{-size*.45:.0f} {size*.6:.0f},{-size*.55:.0f} {size:.0f},{-size*.2:.0f}'
    s += f'<path d="{d}" stroke="{c2}" stroke-width="{size*.025:.1f}" fill="none"/>'
    for i in range(1, n + 1):
        t = i / (n + 1)
        x = 3 * (1 - t) ** 2 * t * size * .25 + 3 * (1 - t) * t * t * size * .6 + t ** 3 * size
        y = 3 * (1 - t) ** 2 * t * -size * .45 + 3 * (1 - t) * t * t * -size * .55 + t ** 3 * -size * .2
        lw = size * .34 * (1 - t * .6)
        a = math.degrees(math.atan2(y, x))
        s += leaf(x, y, lw, lw * .16, a + 140, c1) + leaf(x, y, lw, lw * .16, a + 210, c1)
    return s + '</g>'
S = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">']
S.append('''<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fb9b4"/><stop offset=".45" stop-color="#c9dcc3"/><stop offset="1" stop-color="#eee6c0"/></linearGradient>
<radialGradient id="sun" cx="790" cy="520" r="620" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff8df"/><stop offset=".2" stop-color="#fff1c4" stop-opacity=".75"/><stop offset="1" stop-color="#fff1c4" stop-opacity="0"/></radialGradient>
<linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3e8cf" stop-opacity="0"/><stop offset="1" stop-color="#e3e8cf" stop-opacity=".8"/></linearGradient>
<linearGradient id="river" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fa58c"/><stop offset=".08" stop-color="#5a7a68"/><stop offset=".45" stop-color="#36594f"/><stop offset="1" stop-color="#1e3833"/></linearGradient>
<linearGradient id="bark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7b6449"/><stop offset=".45" stop-color="#5a4430"/><stop offset="1" stop-color="#2e2116"/></linearGradient>
<linearGradient id="rays" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d6" stop-opacity=".45"/><stop offset="1" stop-color="#fff6d6" stop-opacity="0"/></linearGradient>
<linearGradient id="vign" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0d1a12" stop-opacity=".55"/><stop offset=".18" stop-color="#0d1a12" stop-opacity="0"/><stop offset=".82" stop-color="#0d1a12" stop-opacity="0"/><stop offset="1" stop-color="#0d1a12" stop-opacity=".55"/></linearGradient>
<filter id="b2"><feGaussianBlur stdDeviation="2"/></filter><filter id="b6"><feGaussianBlur stdDeviation="6"/></filter><filter id="b14" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="14"/></filter>
<filter id="foliageTex" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="4" seed="7"/>
 <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.2"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<filter id="barkTex" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".012 .22" numOctaves="3" seed="11"/>
 <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2 1.1"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<filter id="waterTex" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".004 .06" numOctaves="3" seed="21"/>
 <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 2.4 -1.25"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="1"/><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 .9"/></filter>
</defs>''')
S.append(f'<rect width="{W}" height="{H}" fill="url(#sky)"/><rect width="{W}" height="{H}" fill="url(#sun)"/>')
# far hills and tree layers, each greener and darker as they come closer
layers = [(760, 150, 160, '#9fb8a2', None), (820, 110, 110, '#86a68a', None), (880, 90, 80, '#6b8f70', .9), (940, 80, 60, '#55795a', .9), (995, 60, 46, '#3f6247', .8)]
for i, (y, amp, step, col, tex) in enumerate(layers):
    S.append(f'<path d="{canopy(y, amp, step, 30 + i)}" fill="{col}"/>')
    if tex: S.append(f'<path d="{canopy(y, amp, step, 30 + i)}" fill="#0f2414" filter="url(#foliageTex)" opacity="{.35 + i*.05:.2f}"/>')
    if i < 3: S.append(f'<rect y="{y-120}" width="{W}" height="200" fill="url(#haze)" opacity=".7"/>')
# tall distant trunks with palm crowns, behind the near layer
for x, h, s in [(110, 360, .9), (290, 300, .7), (840, 380, 1.0), (1000, 330, .8)]:
    S.append(f'<path d="M{x-7},{990} C{x-4},{990-h*.5} {x+6},{990-h*.8} {x+2},{990-h} L{x+8},{990-h} C{x+12},{990-h*.8} {x+4},{990-h*.5} {x+7},990Z" fill="#4c6650" opacity=".85"/>')
    for k in range(7):
        S.append(palm(x + 4, 990 - h, 150 * s, -200 + k * 52 + R.uniform(-8, 8), '#4f7556', '#3c5a42', 7))
S.append(f'<path d="{canopy(1010, 40, 36, 44)}" fill="#2f4f36"/>')
S.append(f'<path d="{canopy(1010, 40, 36, 44)}" fill="#0a1a0e" filter="url(#foliageTex)" opacity=".5"/>')
# sun rays through the haze
S.append('<g filter="url(#b14)" opacity=".7">')
for a, w in [(-28, 60), (-14, 90), (2, 50), (16, 110), (30, 70)]:
    S.append(f'<path d="M790,420 L{790 + 1400*math.sin(math.radians(a - w/30)):.0f},{420 + 1400*math.cos(math.radians(a)):.0f} L{790 + 1400*math.sin(math.radians(a + w/30)):.0f},{420 + 1400*math.cos(math.radians(a)):.0f}Z" fill="url(#rays)"/>')
S.append('</g>')
# river: far bank shadow, reflections of the trees, slow current streaks
S.append(f'<rect y="1030" width="{W}" height="{H-1030}" fill="url(#river)"/>')
S.append(f'<g transform="translate(0,2060) scale(1,-1)" opacity=".35" filter="url(#b6)"><path d="{canopy(1010, 40, 36, 44)}" fill="#2f4f36"/></g>')
S.append(f'<path d="M0,1030 Q270,1022 540,1032 T1080,1028 L1080,1070 Q800,1056 540,1066 T0,1064Z" fill="#1c3324" opacity=".55" filter="url(#b2)"/>')
S.append(f'<rect y="1040" width="{W}" height="{H-1040}" fill="#fff" filter="url(#waterTex)" opacity=".35"/>')
y = 1090; rr = random.Random(9)
while y < H:
    k = (y - 1040) / (H - 1040)
    for _ in range(int(2 + 4 * (1 - k))):
        w = rr.uniform(80, 260) * (.6 + k); x = rr.uniform(-60, W)
        S.append(f'<rect x="{x:.0f}" y="{y:.0f}" width="{w:.0f}" height="{2+4*k:.1f}" rx="2" fill="#e8f1e2" opacity="{.10+.12*(1-k):.2f}"/>')
    y += 30 + 70 * k
# banks: muddy edges, rocks, reeds and big leaves framing the river
for side in (0, 1):
    g = f'<g transform="translate({W if side else 0},0) scale({-1 if side else 1},1)">'
    g += '<path d="M-10,920 C110,950 200,1030 190,1130 C180,1240 90,1320 -10,1350Z" fill="#2c4a2f"/>'
    g += '<path d="M-10,920 C110,950 200,1030 190,1130 C180,1240 90,1320 -10,1350Z" fill="#081208" filter="url(#foliageTex)" opacity=".55"/>'
    g += '<path d="M-10,1180 C70,1176 140,1200 170,1240 C150,1290 80,1330 -10,1350Z" fill="#5a4a34"/>'  # mud
    g += '<path d="M-10,1180 C70,1176 140,1200 170,1240" stroke="#7a6648" stroke-width="5" fill="none" opacity=".7"/>'
    for (rx, ry, s) in [(120, 1242, 1.0), (60, 1262, .7)]:
        g += (f'<g transform="translate({rx},{ry}) scale({s})"><path d="M-60,10 C-58,-24 -20,-40 12,-36 C44,-32 64,-10 60,14 C40,24 -30,26 -60,10Z" fill="#5f6460"/>'
              f'<path d="M-46,-6 C-30,-28 0,-34 24,-28" stroke="#9aa09a" stroke-width="6" fill="none" opacity=".6" stroke-linecap="round"/>'
              f'<path d="M-60,10 C-30,26 40,24 60,14 L60,20 C30,32 -40,32 -60,16Z" fill="#2c302c" opacity=".7"/></g>')
    for i in range(14):
        x = 14 + i * 13 + R.uniform(-5, 5); hgt = R.uniform(150, 280); b = R.uniform(-40, 40)
        g += f'<path d="M{x:.0f},1230 C{x+b*.3:.0f},{1230-hgt*.5:.0f} {x+b*.7:.0f},{1230-hgt*.8:.0f} {x+b:.0f},{1230-hgt:.0f}" stroke="{R.choice(["#4d6b3a", "#5e7d45", "#3e5a30"])}" stroke-width="{R.uniform(4,7):.1f}" fill="none" stroke-linecap="round"/>'
        if i % 4 == 1:
            g += f'<rect x="{x+b*.75-5:.0f}" y="{1230-hgt*.92:.0f}" width="11" height="46" rx="5" fill="#5a3e24"/>'
    g += palm(0, 1010, 360, -48, '#2f5a33', '#1f3d22', 10)
    g += palm(-10, 1120, 300, -25, '#3b6b3c', '#24452a', 9)
    g += leaf(-20, 990, 420, 130, 64, '#2a5230', 1, '#16311a') + leaf(-30, 1090, 330, 100, 84, '#3a6a3d', 1, '#1f3d22')
    g += '</g>'
    S.append(g)
# a few water lilies drifting near the banks
for x, y, s in [(170, 1440, 1.0), (920, 1540, 1.1), (110, 1730, 1.25), (950, 1830, .95)]:
    a1, a2 = math.radians(-16), math.radians(16); rx, ry = 70, 24
    p1 = (rx * math.cos(a1), ry * math.sin(a1)); p2 = (rx * math.cos(a2), ry * math.sin(a2))
    S.append(f'<g transform="translate({x},{y}) scale({s})"><ellipse cx="3" cy="8" rx="74" ry="26" fill="#0d211d" opacity=".4" filter="url(#b2)"/>'
             f'<path d="M0,0 L{p1[0]:.1f},{p1[1]:.1f} A{rx},{ry} 0 1 0 {p2[0]:.1f},{p2[1]:.1f} Z" fill="#4f7a3e"/>'
             f'<path d="M0,0 L{p1[0]:.1f},{p1[1]:.1f} A{rx},{ry} 0 1 0 {p2[0]:.1f},{p2[1]:.1f} Z" fill="#0a1a08" filter="url(#foliageTex)" opacity=".35"/>'
             '<ellipse cx="-16" cy="-7" rx="32" ry="8" fill="#8fb070" opacity=".35"/></g>')
S.append('<g transform="translate(920,1517)"><path d="M0,0 C-10,-18 -4,-30 0,-34 C4,-30 10,-18 0,0Z M0,0 C-22,-10 -26,-22 -24,-28 C-12,-24 -4,-14 0,0Z M0,0 C22,-10 26,-22 24,-28 C12,-24 4,-14 0,0Z" fill="#f0d4dc" stroke="#b98a98" stroke-width="1.5"/><circle cy="-6" r="5" fill="#e8c24a"/></g>')
# the big branch across the top: bark texture, moss, a broken stub; leaves hang from it
BR = 'M-40,140 C180,112 380,184 600,196 C700,202 800,186 880,170 C900,168 912,182 904,200 C810,232 700,250 600,250 C380,248 180,206 -40,222Z'
S.append(f'<path d="{BR}" fill="#000" opacity=".16" filter="url(#b14)" transform="translate(0,26)"/>')
S.append(f'<path d="{BR}" fill="url(#bark)"/><path d="{BR}" fill="#120a04" filter="url(#barkTex)" opacity=".7"/>')
S.append('<path d="M-40,146 C180,118 380,190 600,202 C700,207 800,192 878,176" stroke="#a48a66" stroke-width="5" fill="none" opacity=".55"/>')
S.append('<path d="M120,150 C220,150 300,176 380,190 C430,198 470,204 520,206" stroke="#5d7a3c" stroke-width="12" fill="none" opacity=".75" stroke-linecap="round"/>')  # moss
S.append('<path d="M880,172 C892,168 906,178 904,196 C896,204 884,200 880,190Z" fill="#9c8462"/><ellipse cx="892" cy="186" rx="7" ry="11" fill="#6a5238"/>')
for (x, y, a, l) in [(40, 150, -125, 190), (110, 140, -78, 170), (240, 160, -110, 180), (330, 178, -66, 150), (760, 186, -104, 170), (830, 176, -60, 180), (470, 200, -96, 140)]:
    S.append(leaf(x, y, l, l * .27, a, '#356a3a', 1, '#1a3a1e'))
for (x, y, a, l) in [(30, 210, 160, 170), (190, 214, 176, 150), (700, 240, 192, 150), (860, 206, 130, 150)]:
    S.append(leaf(x, y, l, l * .27, a, '#2a5530', 1, '#16311a'))
# hanging lianas
for x, ln in [(100, 560), (360, 400), (940, 640)]:
    d = f'M{x},196 C{x+28},{196+ln*.3} {x-26},{196+ln*.62} {x+8},{196+ln}'
    S.append(f'<path d="{d}" stroke="#3d5a2c" stroke-width="7" fill="none" stroke-linecap="round"/><path d="{d}" stroke="#6f8a4a" stroke-width="2" fill="none" opacity=".6" transform="translate(-2,0)"/>')
    for k in range(6):
        t = (k + 1) / 7
        S.append(leaf(x + R.uniform(-12, 12), 196 + ln * t, 58, 18, R.choice([-62, 62, 118, -118]), '#3f7440', 1, '#1f3d22'))
# the pulley mount under the branch (the wheel itself is a sprite so it can spin)
S.append('<path d="M606,226 L634,226 L640,262 L600,262Z" fill="#4a4c48" stroke="#1d1e1c" stroke-width="2"/><rect x="592" y="214" width="56" height="18" rx="4" fill="#5d605a" stroke="#1d1e1c" stroke-width="2"/>'
         '<path d="M590,214 C590,200 650,200 650,214" stroke="#9c8462" stroke-width="8" fill="none"/>')
S.append(f'<rect width="{W}" height="{H}" fill="url(#vign)"/>')
S.append(f'<rect width="{W}" height="{H}" filter="url(#grain)" opacity=".12"/>')
S.append('</svg>')
open('bg.svg', 'w').write('\n'.join(S))
subprocess.run(['rsvg-convert', 'bg.svg', '-o', 'bg.png'], check=True)
print('bg ok')
