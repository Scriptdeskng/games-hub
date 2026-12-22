# Save the Child: the crocodile as whole frames with the mouth at 0, 12, 24 and 36 degrees (croc_f0..croc_f3.png,
# 1000x520). Like a real crocodile, the whole skull (snout, eye and head) tips back at the jaw joint J and the lower jaw
# drops a little; the inside of the mouth is drawn to fit between the jaws for each angle. water_front.png comes from croc.py.
import subprocess, math, random, re
exec(open('croc.py').read().split("BODY = (")[0])   # shared defs, scales(), shade_col(), colours
rnd.seed(12)
J = (602, 302)                       # jaw joint
def rot(p, deg, c=J):
    a = math.radians(deg); x, y = p[0] - c[0], p[1] - c[1]
    return (c[0] + x * math.cos(a) - y * math.sin(a), c[1] + x * math.sin(a) + y * math.cos(a))
f = lambda p: f'{p[0]:.1f},{p[1]:.1f}'
BODY = ('M14,322 C60,312 130,290 210,270 C300,248 400,226 500,212 C560,204 600,204 626,214 C650,226 660,256 652,292'
        ' L640,318 C620,360 590,398 540,418 C440,446 320,440 220,414 C140,394 70,352 14,322Z')
# skull: head with the raised eye and the long snout, one shape so it tips back in one piece
SKULL = ('M548,216 C578,198 616,190 650,200 C676,208 690,222 704,228 C770,224 850,232 902,244 C918,236 942,236 954,248'
         ' C968,258 974,276 964,292 C950,300 936,296 920,300 C900,292 880,300 856,296 C830,302 800,294 770,300'
         ' C740,296 700,304 668,300 C640,304 616,304 596,300 L580,262Z')
UPPER_EDGE = [(x, 300 + 2.5 * math.sin(x / 26)) for x in range(612, 952, 8)]        # where the upper teeth sit
LOWJ = ('M600,306 C640,306 668,300 700,306 C740,300 780,308 820,302 C860,308 900,300 946,304 C960,306 962,318 950,328'
        ' C900,350 790,360 700,352 C660,348 628,336 600,322Z')
LOWER_EDGE = [(x, 305 + 2.5 * math.sin(x / 26 + 1.3)) for x in range(612, 946, 8)]
UT = [(676, 22, 8), (700, 16, 7), (724, 26, 9), (750, 18, 7), (774, 24, 8), (800, 15, 7), (826, 22, 8), (852, 30, 9), (878, 18, 7), (902, 24, 8), (926, 34, 10), (948, 20, 7)]
LT_ = [(690, 16, 7), (716, 22, 8), (742, 14, 7), (768, 20, 8), (796, 15, 7), (822, 24, 8), (848, 16, 7), (874, 20, 8), (900, 30, 9), (926, 18, 7)]
def tooth(x, y, ln, w, down=True, fill='url(#tooth)', op=1):
    s = 1 if down else -1
    return (f'<path d="M{x-w},{y} Q{x-w*.25:.1f},{y+s*ln*.6:.1f} {x+1.5:.1f},{y+s*ln} Q{x+w*.35:.1f},{y+s*ln*.5:.1f} {x+w},{y-s*1}Z"'
            f' fill="{fill}" stroke="#6b6040" stroke-width="1.3" opacity="{op}"/>')
def body_svg():
    B = [f'<clipPath id="cb"><path d="{BODY}"/></clipPath>', f'<path d="{BODY}" fill="url(#back)"/>', f'<path d="{BODY}" fill="#000" filter="url(#mottle)" opacity=".9"/>']
    B.append(scales('cb', 0, 680, 210, 450, 26, 20, shade_col, lambda x: -0.13 * (x - 300)))
    for i in range(26):
        t = i / 25; x = 40 + t * 500; y = 312 - t * 92 - 18 * math.sin(t * math.pi)
        s = 15 - t * 6 + (6 if i < 9 else 0) * (1 - i / 9)
        B.append(scute(x, y + 4, s, '#3f4a28' if i % 2 else '#465230'))
    for i in range(20):
        t = i / 19; x = 140 + t * 400; y = 330 - t * 82 - 14 * math.sin(t * math.pi)
        B.append(scute(x + 12, y + 2, 9 - t * 3, '#4a5532'))
    B.append(f'<path d="{BODY}" fill="url(#shade)"/>')
    B.append('<path d="M60,306 C160,274 300,244 420,226 C500,214 560,208 600,210" stroke="url(#shine)" stroke-width="16" fill="none" opacity=".6" stroke-linecap="round"/>')
    B.append(f'<path d="{BODY}" fill="none" stroke="{EDGE}" stroke-width="2.5" stroke-opacity=".8"/>')
    B.append('<path d="M470,392 C482,436 502,468 540,476 C560,480 584,476 590,466 C566,462 540,448 528,404Z" fill="#5a6238" stroke="#1c2212" stroke-width="2" stroke-opacity=".7"/>')
    B.append(f'<rect width="{W}" height="{H}" fill="#000" filter="url(#grain)" opacity=".25" clip-path="url(#cb)"/>')
    return ''.join(B)
def scute(x, y, s, col):
    return (f'<path d="M{x-s*1.1:.1f},{y+s*.5:.1f} C{x-s*.6:.1f},{y-s*.6:.1f} {x-s*.15:.1f},{y-s*1.35:.1f} {x+s*.1:.1f},{y-s*1.45:.1f} C{x+s*.4:.1f},{y-s*1.0:.1f} {x+s*.9:.1f},{y-s*.2:.1f} {x+s*1.1:.1f},{y+s*.5:.1f}Z"'
            f' fill="{col}" stroke="{EDGE}" stroke-opacity=".7" stroke-width="2"/>')
def mouth_svg(a):
    """the inside of the mouth between the tipped-back skull (-a) and the dropped lower jaw (+a*.3)"""
    if a <= 0: return ''
    up = [rot(p, -a) for p in UPPER_EDGE[:-24]]; lo = [rot(p, a * .3) for p in LOWER_EDGE[:-24]]
    tipU, tipL = up[-1], lo[-1]
    ctrl = ((tipU[0] + tipL[0]) / 2 - 45, (tipU[1] + tipL[1]) / 2)        # inner cheek curves back between the tips
    gape = (J[0] - 10, J[1] + 2)
    d = f'M{f(gape)} ' + ' '.join(f'L{f(p)}' for p in up) + f' Q{f(ctrl)} {f(tipL)} ' + ' '.join(f'L{f(p)}' for p in reversed(lo)) + 'Z'
    g = (f'<defs><linearGradient id="mi" gradientUnits="userSpaceOnUse" x1="{J[0]}" y1="0" x2="{tipU[0]:.0f}" y2="0">'
         f'<stop offset="0" stop-color="#2a1e14"/><stop offset=".3" stop-color="#6a5440"/><stop offset=".7" stop-color="#a89070"/><stop offset="1" stop-color="#c2ad88"/></linearGradient><linearGradient id="mv" gradientUnits="userSpaceOnUse" x1="0" y1="{min(p[1] for p in up):.0f}" x2="0" y2="{max(p[1] for p in lo):.0f}"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".45" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".15"/></linearGradient>'
         f'<clipPath id="cm"><path d="{d}"/></clipPath></defs>')
    g += f'<path d="{d}" fill="url(#mi)"/><path d="{d}" fill="url(#mv)"/>'
    g += '<g clip-path="url(#cm)">'
    # palate ridges along the roof, the far side's teeth, then the tongue on the floor
    for x in range(640, 760, 22):
        p0 = rot((x, 300), -a); p1 = rot((x - 6, 318), -a)
        g += f'<path d="M{f(p0)} L{f(p1)}" stroke="#a87a62" stroke-width="3" opacity=".45" stroke-linecap="round"/>'
    for (x, ln, w) in UT[1:5:2]:
        p = rot((x - 14, 312), -a); g += f'<g transform="translate({p[0]:.1f},{p[1]:.1f}) rotate({-a})">{tooth(0, 0, ln * .7, w * .7, True, "#d9cca6", .8)}</g>'
    for (x, ln, w) in LT_[0:4:2]:
        p = rot((x - 12, 300), a * .3); g += f'<g transform="translate({p[0]:.1f},{p[1]:.1f}) rotate({a*.3})">{tooth(0, 0, ln * .7, w * .7, False, "#d9cca6", .8)}</g>'
    tg = [rot((x, 304 - 12 * math.sin(min(1, (x - 610) / 60) * math.pi / 2)), a * .3) for x in range(612, 740, 12)]
    tb = [rot((x, 312), a * .3) for x in range(740, 611, -12)]
    g += f'<path d="M{f(tg[0])} ' + ' '.join(f'L{f(p)}' for p in tg[1:]) + ' ' + ' '.join(f'L{f(p)}' for p in tb) + 'Z" fill="#a88a6c"/>'
    g += f'<path d="M{f(tg[0])} ' + ' '.join(f'L{f(p)}' for p in tg[1:]) + '" stroke="#cbb090" stroke-width="2.5" fill="none" opacity=".6"/>'
    # the throat: dark and soft at the back of the gape
    g += f'<ellipse cx="{J[0]+14}" cy="{J[1]-4}" rx="{14+a*.9:.0f}" ry="{6+a*.6:.0f}" fill="#2a120c" opacity=".7" filter="url(#soft)" transform="rotate({-a*.4:.0f} {J[0]} {J[1]})"/>'
    g += '</g>'
    # fleshy corner where the jaws meet, running back under the eye
    c0 = rot((640, 300), -a); c1 = rot((646, 306), a * .3)
    g += f'<path d="M{f(c0)} Q{J[0]-14},{J[1]+4} {f(c1)}" stroke="#6e5a3a" stroke-width="7" fill="none" stroke-linecap="round"/>'
    return g
def lower_svg(a):
    L = [f'<clipPath id="cl"><path d="{LOWJ}"/></clipPath>']
    for x, ln, w in LT_:
        L.append(tooth(x, 306, ln, w, False))
    L.append(f'<path d="{LOWJ}" fill="url(#jawlow)"/>')
    L.append(scales('cl', 600, 980, 300, 362, 16, 12, lambda y: '#a49c70', None, .35))
    L.append('<path d="M640,330 C740,342 860,338 940,318" stroke="#6f6a44" stroke-width="2" fill="none" opacity=".7"/>')
    L.append(f'<path d="{LOWJ}" fill="none" stroke="{EDGE}" stroke-width="2.5" stroke-opacity=".85"/>')
    return f'<g transform="rotate({a*.3:.2f} {J[0]} {J[1]})">' + ''.join(L) + '</g>'
def skull_svg(a):
    U = [f'<clipPath id="cs"><path d="{SKULL}"/></clipPath>']
    for x, ln, w in UT:
        U.append(tooth(x, 297, ln, w, True))
    U.append(f'<path d="{SKULL}" fill="url(#snout)"/>')
    U.append(f'<path d="{SKULL}" fill="#000" filter="url(#mottle)" opacity=".5"/>')
    U.append(scales('cs', 540, 980, 190, 306, 15, 11, shade_col, lambda x: (x - 630) * 0.02, .45))
    for x, y in [(700, 270), (730, 278), (760, 272), (790, 280), (820, 274), (850, 281), (880, 276), (910, 282)]:
        U.append(f'<circle cx="{x}" cy="{y}" r="2.6" fill="#2a3018" opacity=".8"/>')
    U.append('<path d="M700,240 C770,232 850,238 900,250" stroke="url(#shine)" stroke-width="10" fill="none" stroke-linecap="round"/>')
    U.append('<ellipse cx="938" cy="246" rx="15" ry="10" fill="#5d6a3b" stroke="#1c2212" stroke-width="2" stroke-opacity=".8"/><ellipse cx="941" cy="244" rx="5" ry="3" fill="#151a0b"/>')
    U.append('<path d="M612,236 C626,242 640,254 644,270" stroke="#2c3418" stroke-width="3" fill="none" opacity=".6"/>')
    U.append(f'<path d="{SKULL}" fill="none" stroke="{EDGE}" stroke-width="2.5" stroke-opacity=".85"/>')
    # the eye on its raised socket
    U.append('<ellipse cx="618" cy="206" rx="34" ry="22" fill="#55603a" stroke="#1c2212" stroke-width="2.5" stroke-opacity=".8"/>')
    U.append('<ellipse cx="620" cy="203" rx="19" ry="14" fill="url(#iris)" stroke="#262b14" stroke-width="2.5"/>')
    U.append('<ellipse cx="622" cy="203" rx="3.2" ry="12" fill="#0d0d08"/>')
    U.append('<path d="M603,198 C612,191 630,190 638,197" stroke="#fff8d8" stroke-width="2.4" fill="none" opacity=".75" stroke-linecap="round"/>')
    U.append('<path d="M596,196 C606,186 632,184 644,194 C632,190 610,190 596,198Z" fill="#4b5631"/>')
    U.append('<path d="M594,212 C608,220 632,221 646,212" stroke="#2c3418" stroke-width="3" fill="none"/>')
    for k in range(5):
        U.append(f'<circle cx="{594 + k*12}" cy="{184 - (k%2)*3}" r="3.5" fill="#3f4a28"/>')
    U.append(f'<rect width="{W}" height="{H}" fill="#000" filter="url(#grain)" opacity=".22" clip-path="url(#cs)"/>')
    return f'<g transform="rotate({-a:.2f} {J[0]} {J[1]})">' + ''.join(U) + '</g>'
# the neck behind the joint fills the gap as the skull tips back
NECK = '<path d="M560,214 C590,204 616,206 630,220 C646,240 648,280 640,316 C620,330 590,330 566,318Z" fill="#55603a"/>'
body = body_svg()
for i, a in enumerate([0, 10, 20, 30]):
    s = svg(body + NECK + mouth_svg(a) + lower_svg(a) + skull_svg(a))
    open(f'croc_f{i}.svg', 'w').write(s)
    subprocess.run(['rsvg-convert', f'croc_f{i}.svg', '-o', f'croc_f{i}.png'], check=True)
print('frames ok')
