# Save the Child: a realistic Nile crocodile in side view, drawn in parts on one 1000x520 canvas so the jaws can open
# about the hinge (640, 298): croc_body (body, tail, head, eye), croc_mouth (inside of the mouth), croc_upper, croc_lower,
# water_front (the water in front of the body). Painted look: gradients, scale texture, noise; no cartoon outlines.
import subprocess, math, random
W, H = 1000, 520
rnd = random.Random(12)
EDGE = '#1c2212'
DEFS = '''<defs>
<linearGradient id="back" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b5631"/><stop offset=".35" stop-color="#5d6a3b"/><stop offset=".7" stop-color="#7d7c4a"/><stop offset="1" stop-color="#a39a68"/></linearGradient>
<linearGradient id="snout" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#55603a"/><stop offset=".55" stop-color="#6f7546"/><stop offset="1" stop-color="#8f8a5a"/></linearGradient>
<linearGradient id="jawlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b6ad80"/><stop offset=".5" stop-color="#cfc69a"/><stop offset="1" stop-color="#9c9468"/></linearGradient>
<linearGradient id="tooth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3ecd2"/><stop offset="1" stop-color="#cdbf92"/></linearGradient>
<radialGradient id="mouth" cx="650" cy="300" r="300" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5e3a2e"/><stop offset=".45" stop-color="#b8826a"/><stop offset="1" stop-color="#e0b99a"/></radialGradient>
<radialGradient id="iris" cx=".45" cy=".4" r=".6"><stop offset="0" stop-color="#e8d27a"/><stop offset=".55" stop-color="#b59a3a"/><stop offset="1" stop-color="#5f5118"/></radialGradient>
<linearGradient id="shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".35"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
<linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n"/>
 <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.1" result="a"/><feComposite in="a" in2="SourceGraphic" operator="in"/></filter>
<filter id="mottle" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".018 .05" numOctaves="3" seed="9" result="n"/>
 <feColorMatrix in="n" type="matrix" values="0 0 0 0 .12  0 0 0 0 .14  0 0 0 0 .06  0 0 0 -2.4 1.25" result="a"/><feComposite in="a" in2="SourceGraphic" operator="in"/></filter>
<filter id="soft"><feGaussianBlur stdDeviation="1.2"/></filter>
</defs>'''
def svg(body): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{DEFS}{body}</svg>'
def scales(clip, x0, x1, y0, y1, cw, ch, tint, curve=None, op=.55):
    """a field of irregular scale tiles clipped to a shape; each row bends with the body"""
    out = [f'<g clip-path="url(#{clip})" opacity="{op}">']
    y = y0; row = 0
    while y < y1:
        x = x0 + (row % 2) * cw / 2
        while x < x1:
            yy = y + (curve(x) if curve else 0)
            w = cw * rnd.uniform(.8, 1.05); h = ch * rnd.uniform(.8, 1.05)
            l = rnd.uniform(-.06, .06)
            c = tint(yy)
            out.append(f'<rect x="{x:.1f}" y="{yy:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{min(w,h)*.35:.1f}" fill="{c}" fill-opacity="{.25+l+.2:.2f}" stroke="#20260f" stroke-opacity=".45" stroke-width="1.6"/>')
            x += cw
        y += ch; row += 1
    return ''.join(out) + '</g>'
def shade_col(y):  # scales get lighter lower down the flank
    k = max(0, min(1, (y - 210) / 170)); a = (78, 92, 52); b = (170, 162, 112)
    return '#%02x%02x%02x' % tuple(int(a[i] + (b[i] - a[i]) * k + rnd.uniform(-10, 10)) for i in range(3))

BODY = ('M14,322 C60,312 130,290 210,270 C300,248 400,226 500,212 C560,204 606,200 636,210 C664,220 676,246 672,280'
        ' L668,300 C650,352 610,396 540,418 C440,446 320,440 220,414 C140,394 70,352 14,322Z')
HEAD = 'M548,214 C580,198 616,190 650,200 C684,210 704,226 712,246 C700,262 690,280 676,298 L600,292Z'
B = [f'<clipPath id="cb"><path d="{BODY}"/></clipPath>']
# body base, mottling, scales, light and shade
B.append(f'<path d="{BODY}" fill="url(#back)"/>')
B.append(f'<path d="{BODY}" fill="#000" filter="url(#mottle)" opacity=".9"/>')
curve = lambda x: -0.11 * x * (x < 640) + 30
B.append(scales('cb', 0, 680, 210, 450, 26, 20, shade_col, lambda x: -0.13 * (x - 300)))
# dorsal scutes: two rows of keeled plates, taller toward the tail where they form the crest
def scute(x, y, s, col):
    return (f'<path d="M{x-s*1.1:.1f},{y+s*.5:.1f} C{x-s*.6:.1f},{y-s*.6:.1f} {x-s*.15:.1f},{y-s*1.35:.1f} {x+s*.1:.1f},{y-s*1.45:.1f} C{x+s*.4:.1f},{y-s*1.0:.1f} {x+s*.9:.1f},{y-s*.2:.1f} {x+s*1.1:.1f},{y+s*.5:.1f}Z"'
            f' fill="{col}" stroke="{EDGE}" stroke-opacity=".7" stroke-width="2"/>'
            f'<path d="M{x-s*.2:.1f},{y-s*1.1:.1f} C{x-s*.5:.1f},{y-s*.5:.1f} {x-s*.8:.1f},{y:.1f} {x-s*.9:.1f},{y+s*.4:.1f}" stroke="#8b9160" stroke-width="2" fill="none" opacity=".7"/>')
for i in range(26):
    t = i / 25; x = 40 + t * 500; y = 312 - t * 92 - 18 * math.sin(t * math.pi) + rnd.uniform(-2, 2)
    s = 15 - t * 6 + (6 if i < 9 else 0) * (1 - i / 9)
    B.append(scute(x, y + 4, s, '#3f4a28' if i % 2 else '#465230'))
for i in range(20):
    t = i / 19; x = 140 + t * 400; y = 330 - t * 82 - 14 * math.sin(t * math.pi)
    B.append(scute(x + 12, y + 2, 9 - t * 3, '#4a5532'))
B.append(f'<path d="{BODY}" fill="url(#shade)"/>')
B.append(f'<path d="M60,306 C160,274 300,244 420,226 C500,214 570,206 620,208" stroke="url(#shine)" stroke-width="16" fill="none" opacity=".6" stroke-linecap="round"/>')
B.append(f'<path d="{BODY}" fill="none" stroke="{EDGE}" stroke-width="2.5" stroke-opacity=".8"/>')
# front leg under the water
B.append('<path d="M470,392 C482,436 502,468 540,476 C560,480 584,476 590,466 C566,462 540,448 528,404Z" fill="#5a6238" stroke="#1c2212" stroke-width="2" stroke-opacity=".7"/>')
B.append('<path d="M548,470 l14,10 M562,468 l16,8 M574,464 l16,4" stroke="#2a3018" stroke-width="3" stroke-linecap="round"/>')
B.append(f'<rect width="{W}" height="{H}" fill="#000" filter="url(#grain)" opacity=".25" clip-path="url(#cb)"/>')
open('croc_body.svg', 'w').write(svg(''.join(B)))
Hd = [f'<clipPath id="ch"><path d="{HEAD}"/></clipPath>']
# head: skull table and the raised eye
Hd.append(f'<path d="{HEAD}" fill="url(#snout)"/>')
Hd.append(scales('ch', 540, 690, 190, 300, 14, 12, shade_col, None, .5))
Hd.append(f'<path d="{HEAD}" fill="none" stroke="{EDGE}" stroke-width="2" stroke-opacity=".35"/>')
Hd.append('<path d="M612,236 C626,240 640,250 646,262" stroke="#2c3418" stroke-width="3" fill="none" opacity=".7"/>')  # ear flap
Hd.append('<ellipse cx="618" cy="206" rx="34" ry="22" fill="#55603a" stroke="#1c2212" stroke-width="2.5" stroke-opacity=".8"/>')  # orbit
Hd.append('<ellipse cx="620" cy="203" rx="19" ry="14" fill="url(#iris)" stroke="#262b14" stroke-width="2.5"/>')
Hd.append('<ellipse cx="622" cy="203" rx="3.2" ry="12" fill="#0d0d08"/>')
Hd.append('<path d="M603,198 C612,191 630,190 638,197" stroke="#fff8d8" stroke-width="2.4" fill="none" opacity=".75" stroke-linecap="round"/>')
Hd.append('<path d="M596,196 C606,186 632,184 644,194 C632,190 610,190 596,198Z" fill="#4b5631"/>')  # upper lid
Hd.append('<path d="M594,212 C608,220 632,221 646,212" stroke="#2c3418" stroke-width="3" fill="none"/>')
for k in range(5):
    Hd.append(f'<circle cx="{594 + k*12}" cy="{184 - (k%2)*3}" r="3.5" fill="#3f4a28"/>')  # bumpy brow ridge
open('croc_head.svg', 'w').write(svg(''.join(Hd)))
# ---- inside of the mouth (shown as the jaws open)
fan = ' '.join(f'{640 + 255*math.cos(math.radians(a)):.0f},{298 + 255*math.sin(math.radians(a)):.0f}' for a in range(-34, 7, 2))
M = [f'<polygon points="640,298 {fan}" fill="url(#mouth)"/>',
     '<path d="M648,302 C720,288 800,288 860,300 C800,316 720,316 648,308Z" fill="#c98f78" opacity=".9"/>',
     '<path d="M660,300 C720,294 790,294 840,300" stroke="#8a5644" stroke-width="2" fill="none" opacity=".6"/>']
open('croc_mouth.svg', 'w').write(svg(''.join(M)))
# ---- upper jaw: long tapering snout, wavy lip line, nostril knob at the tip, irregular teeth
UP = ('M632,302 C636,266 652,238 690,230 C760,222 840,232 900,244 C916,236 940,236 952,248 C966,258 972,276 962,292'
      ' C950,300 936,296 920,300 C900,292 880,300 856,296 C830,302 800,294 770,300 C740,296 700,304 668,300 C656,302 644,302 632,302Z')
U = [f'<clipPath id="cu"><path d="{UP}"/></clipPath>']
for x, ln, w in [(676, 22, 8), (700, 16, 7), (724, 26, 9), (750, 18, 7), (774, 24, 8), (800, 15, 7), (826, 22, 8), (852, 30, 9), (878, 18, 7), (902, 24, 8), (926, 34, 10), (948, 20, 7)]:
    U.append(f'<path d="M{x-w},297 Q{x-w*.2},{297+ln*.6:.0f} {x+1},{297+ln} Q{x+w*.3},{297+ln*.55:.0f} {x+w},296Z" fill="url(#tooth)" stroke="#6b6040" stroke-width="1.4"/>')
U.append(f'<path d="{UP}" fill="url(#snout)"/>')
U.append(scales('cu', 630, 980, 224, 306, 15, 11, shade_col, lambda x: (x - 630) * 0.02, .45))
for x, y in [(700, 270), (730, 278), (760, 272), (790, 280), (820, 274), (850, 281), (880, 276), (910, 282)]:
    U.append(f'<circle cx="{x}" cy="{y}" r="2.6" fill="#2a3018" opacity=".8"/>')  # sensory pits
U.append('<path d="M694,240 C770,232 850,238 900,250" stroke="url(#shine)" stroke-width="10" fill="none" stroke-linecap="round"/>')
U.append('<ellipse cx="938" cy="246" rx="15" ry="10" fill="#5d6a3b" stroke="#1c2212" stroke-width="2" stroke-opacity=".8"/><ellipse cx="941" cy="244" rx="5" ry="3" fill="#151a0b"/>')
U.append(f'<path d="{UP}" fill="none" stroke="{EDGE}" stroke-width="2.5" stroke-opacity=".85"/>')
U.append(f'<rect width="{W}" height="{H}" fill="#000" filter="url(#grain)" opacity=".25" clip-path="url(#cu)"/>')
open('croc_upper.svg', 'w').write(svg(''.join(U)))
# ---- lower jaw: pale underside, teeth pointing up, the big 4th tooth showing over the lip
LOW = ('M630,302 C668,306 700,300 740,306 C780,300 820,308 860,302 C890,306 920,300 948,304 C960,306 962,318 950,328'
       ' C900,350 790,360 700,352 C664,348 640,332 630,302Z')
L = [f'<clipPath id="cl"><path d="{LOW}"/></clipPath>']
for x, ln, w in [(690, 16, 7), (716, 22, 8), (742, 14, 7), (768, 20, 8), (796, 15, 7), (822, 24, 8), (848, 16, 7), (874, 20, 8), (900, 30, 9), (926, 18, 7)]:
    L.append(f'<path d="M{x-w},306 Q{x-w*.2},{306-ln*.6:.0f} {x+1},{306-ln} Q{x+w*.3},{306-ln*.55:.0f} {x+w},306Z" fill="url(#tooth)" stroke="#6b6040" stroke-width="1.4"/>')
L.append(f'<path d="{LOW}" fill="url(#jawlow)"/>')
L.append(scales('cl', 630, 980, 300, 362, 16, 12, lambda y: '#a49c70', None, .35))
L.append('<path d="M664,330 C740,342 860,338 940,318" stroke="#6f6a44" stroke-width="2" fill="none" opacity=".7"/>')
L.append(f'<path d="{LOW}" fill="none" stroke="{EDGE}" stroke-width="2.5" stroke-opacity=".85"/>')
open('croc_lower.svg', 'w').write(svg(''.join(L)))
# ---- the water in front of the body: murky river with a broken highlight line
F = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><defs>'
     '<linearGradient id="wf" x1="0" y1="340" x2="0" y2="520" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#4d6f60" stop-opacity=".6"/><stop offset=".25" stop-color="#3e6355" stop-opacity=".9"/><stop offset=".7" stop-color="#3a5e52" stop-opacity=".9"/><stop offset="1" stop-color="#3a5e52" stop-opacity="0"/></linearGradient><radialGradient id="wfx" cx="500" cy="430" r="520" gradientTransform="translate(0,300) scale(1,.3)" gradientUnits="userSpaceOnUse"><stop offset=".7" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient><mask id="wm"><rect width="1000" height="520" fill="url(#wfx)"/></mask>'
     '<filter id="wn" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".006 .08" numOctaves="2" seed="3"/><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 2.2 -1.15"/></filter></defs>']
pts = []; x = 0
while x <= W:
    pts.append((x, 344 + 5 * math.sin(x / 37) + 3 * math.sin(x / 13 + 1))); x += 10
wave = 'M' + ' L'.join(f'{a:.0f},{b:.1f}' for a, b in pts)
F.append(f'<g mask="url(#wm)"><path d="{wave} L{W},{H} L0,{H}Z" fill="url(#wf)"/></g>')
F.append(f'<g mask="url(#wm)"><rect y="350" width="{W}" height="{H-350}" filter="url(#wn)" opacity=".4"/></g>')
F.append(f'<path d="{wave}" stroke="#d8efe6" stroke-width="3" fill="none" opacity=".75" stroke-dasharray="60 14 30 10 90 20"/>')
F.append('</svg>')
open('water_front.svg', 'w').write(''.join(F))
for n in ['croc_mouth', 'croc_head', 'croc_body', 'croc_upper', 'croc_lower', 'water_front']:
    subprocess.run(['rsvg-convert', f'{n}.svg', '-o', f'{n}.png'], check=True)
print('croc ok')
