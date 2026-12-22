# Organ Match: the anatomy art, drawn as realistic medical illustrations in SVG.
#   body.svg     the translucent body figure with a faint skeleton (1080x1920 overlay)
#   bg.svg       the clean medical background (1080x1920)
#   <part>.svg   each organ / body part on its own canvas, sized to its place on the body (see PARTS)
# Render: python3 anatomy.py   (writes PNGs at 2x for sharp dragging)
import math, random, subprocess, json
R = random.Random(8)
OUT = '.'
def run(name, w, h, body, defs='', scale=2):
    s = f'<svg xmlns="http://www.w3.org/2000/svg" width="{w*scale:.0f}" height="{h*scale:.0f}" viewBox="0 0 {w} {h}"><defs>{COMMON}{defs}</defs>{body}</svg>'
    open(f'{OUT}/{name}.svg', 'w').write(s)
    subprocess.run(['rsvg-convert', f'{OUT}/{name}.svg', '-o', f'{OUT}/{name}.png'], check=True)
COMMON = '''<filter id="tex" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="3"/>
<feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.8 1.05"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<filter id="fine" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".35" numOctaves="2" seed="5"/>
<feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.5 .95"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<filter id="soft"><feGaussianBlur stdDeviation="2"/></filter>
<linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'''
def rg(id, stops, cx=.4, cy=.35, r=.75):
    return f'<radialGradient id="{id}" cx="{cx}" cy="{cy}" r="{r}">' + ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops) + '</radialGradient>'
def shape(d, grad, edge, extra='', tex=.35, fine=.0):
    s = f'<path d="{d}" fill="url(#{grad})"/>'
    if tex: s += f'<path d="{d}" fill="#000" filter="url(#tex)" opacity="{tex}"/>'
    if fine: s += f'<path d="{d}" fill="#000" filter="url(#fine)" opacity="{fine}"/>'
    return s + extra + f'<path d="{d}" fill="none" stroke="{edge}" stroke-width="1.6" stroke-opacity=".8"/>'

# where each part sits on the body: centre x, centre y, width, height (stage pixels)
PARTS = {
  'brain': (540, 300, 190, 150), 'trachea': (540, 560, 44, 150), 'lungs': (540, 735, 420, 330), 'heart': (575, 800, 150, 170),
  'liver': (468, 925, 290, 165), 'stomach': (628, 945, 170, 190), 'spleen': (735, 905, 66, 112), 'pancreas': (585, 1010, 210, 62),
  'kidneyR': (432, 1070, 82, 124), 'kidneyL': (650, 1070, 82, 124), 'smallint': (540, 1150, 270, 210), 'largeint': (540, 1130, 390, 300),
  'bladder': (540, 1300, 112, 92),
  'eyeR': (498, 362, 56, 28), 'eyeL': (582, 362, 56, 28), 'nose': (540, 405, 46, 66), 'mouth': (540, 452, 78, 32),
  'earR': (430, 350, 36, 74), 'earL': (650, 350, 36, 74), 'handR': (196, 1330, 116, 170), 'handL': (884, 1330, 116, 170),
}
json.dump(PARTS, open('parts.json', 'w'))

# ---------------------------------------------------------------- organs
def brain():
    w, h = PARTS['brain'][2:]
    d = f'M{w/2},8 C{w*.2},4 6,{h*.3} 8,{h*.55} C10,{h*.85} {w*.3},{h-4} {w/2},{h*.9} C{w*.7},{h-4} {w-10},{h*.85} {w-8},{h*.55} C{w-6},{h*.3} {w*.8},4 {w/2},8Z'
    defs = rg('br', [(0, '#f6d2cc'), (.6, '#e2aaa4'), (1, '#a8706e')]) + f'<clipPath id="bc"><path d="{d}"/></clipPath>'
    g = ''
    rr = random.Random(2)
    for _ in range(34):   # gyri: winding folds
        x, y = rr.uniform(10, w - 10), rr.uniform(10, h - 10); pts = [(x, y)]
        for k in range(5): x += rr.uniform(-18, 18); y += rr.uniform(-14, 14); pts.append((x, y))
        p = f'M{pts[0][0]:.0f},{pts[0][1]:.0f} ' + ' '.join(f'Q{a[0]:.0f},{a[1]:.0f} {(a[0]+b[0])/2:.0f},{(a[1]+b[1])/2:.0f}' for a, b in zip(pts[1:], pts[2:]))
        g += f'<path d="{p}" stroke="#9a5e5c" stroke-width="2.2" fill="none" opacity=".55" stroke-linecap="round"/><path d="{p}" stroke="#fde4de" stroke-width="1.2" fill="none" opacity=".5" transform="translate(-1.5,-1.5)"/>'
    extra = f'<g clip-path="url(#bc)">{g}</g><path d="M{w/2},10 C{w/2-4},{h*.4} {w/2+4},{h*.6} {w/2},{h*.9}" stroke="#7a4442" stroke-width="3.5" fill="none"/>'
    extra += f'<ellipse cx="{w*.35}" cy="{h*.28}" rx="{w*.2}" ry="{h*.12}" fill="url(#gloss)" opacity=".5"/>'
    run('brain', w, h, shape(d, 'br', '#7a4442', extra, .25), defs)
def trachea():
    w, h = PARTS['trachea'][2:]
    d = f'M{w*.18},0 L{w*.82},0 L{w*.8},{h} L{w*.2},{h}Z'
    defs = f'<linearGradient id="tr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b98a84"/><stop offset=".4" stop-color="#ecd0c8"/><stop offset="1" stop-color="#a87670"/></linearGradient>'
    rings = ''.join(f'<path d="M{w*.18},{y} Q{w/2},{y+7} {w*.82},{y}" stroke="#f8e8e2" stroke-width="5" fill="none" opacity=".85"/><path d="M{w*.18},{y+5} Q{w/2},{y+12} {w*.82},{y+5}" stroke="#8a5a54" stroke-width="1.4" fill="none" opacity=".6"/>' for y in range(6, h - 4, 13))
    run('trachea', w, h, shape(d, 'tr', '#6e4440', rings, .15), defs)
def lungs():
    w, h = PARTS['lungs'][2:]
    R_ = f'M{w*.44},{h*.12} C{w*.36},{h*.02} {w*.22},{h*.02} {w*.14},{h*.16} C{w*.04},{h*.36} {w*.02},{h*.7} {w*.05},{h*.94} C{w*.18},{h*.99} {w*.34},{h*.97} {w*.45},{h*.9} C{w*.47},{h*.6} {w*.47},{h*.3} {w*.44},{h*.12}Z'
    L_ = f'M{w*.56},{h*.12} C{w*.64},{h*.02} {w*.78},{h*.02} {w*.86},{h*.16} C{w*.96},{h*.36} {w*.98},{h*.7} {w*.95},{h*.94} C{w*.84},{h*.99} {w*.72},{h*.98} {w*.64},{h*.92} C{w*.6},{h*.8} {w*.56},{h*.7} {w*.6},{h*.6} C{w*.55},{h*.5} {w*.54},{h*.3} {w*.56},{h*.12}Z'
    defs = rg('lu', [(0, '#f4c0bc'), (.55, '#dc8c8a'), (1, '#9a4a52')], .45, .3, .8)
    g = ''
    for d in (R_, L_):
        g += shape(d, 'lu', '#6a2a34', '', .45, .25)
    # fissures between lobes
    g += f'<path d="M{w*.08},{h*.55} C{w*.2},{h*.5} {w*.32},{h*.4} {w*.44},{h*.3} M{w*.1},{h*.72} C{w*.24},{h*.66} {w*.36},{h*.6} {w*.45},{h*.58}" stroke="#7a3a44" stroke-width="2.4" fill="none" opacity=".7"/>'
    g += f'<path d="M{w*.92},{h*.62} C{w*.8},{h*.52} {w*.68},{h*.4} {w*.57},{h*.3}" stroke="#7a3a44" stroke-width="2.4" fill="none" opacity=".7"/>'
    # bronchial tree (cartilage colour) from the top centre
    br = f'M{w/2},0 L{w/2},{h*.12} M{w/2},{h*.12} C{w*.46},{h*.16} {w*.4},{h*.2} {w*.34},{h*.3} M{w/2},{h*.12} C{w*.54},{h*.16} {w*.6},{h*.2} {w*.66},{h*.3}'
    br += f' M{w*.34},{h*.3} L{w*.26},{h*.4} M{w*.34},{h*.3} L{w*.32},{h*.5} M{w*.66},{h*.3} L{w*.74},{h*.4} M{w*.66},{h*.3} L{w*.68},{h*.5}'
    g += f'<path d="{br}" stroke="#8a5a54" stroke-width="16" fill="none" stroke-linecap="round" opacity=".55"/><path d="{br}" stroke="#ecd6cc" stroke-width="11" fill="none" stroke-linecap="round" opacity=".9"/>'
    for d in (R_, L_):
        g += f'<path d="{d}" fill="url(#gloss)" opacity=".25" transform="translate(0,-6)"/>'
    run('lungs', w, h, g, defs)
def heart():
    w, h = PARTS['heart'][2:]
    d = f'M{w*.3},{h*.3} C{w*.1},{h*.34} {w*.04},{h*.55} {w*.14},{h*.7} C{w*.28},{h*.88} {w*.5},{h*.98} {w*.7},{h*.96} C{w*.9},{h*.86} {w*.98},{h*.62} {w*.9},{h*.42} C{w*.82},{h*.26} {w*.6},{h*.22} {w*.3},{h*.3}Z'
    defs = (rg('ht', [(0, '#e0605a'), (.55, '#b02a30'), (1, '#6a1218')], .42, .38, .8)
            + '<linearGradient id="ao" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d04a48"/><stop offset=".5" stop-color="#f08a80"/><stop offset="1" stop-color="#a02a30"/></linearGradient>'
            + '<linearGradient id="vn" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a4a9a"/><stop offset=".5" stop-color="#6a7ad0"/><stop offset="1" stop-color="#2a3478"/></linearGradient>')
    g = ''
    g += f'<path d="M{w*.2},{h*.36} L{w*.2},{h*.02} L{w*.34},{h*.02} L{w*.36},{h*.32}Z" fill="url(#vn)" stroke="#1a2458" stroke-width="1.5"/>'  # vena cava
    g += f'<path d="M{w*.4},{h*.32} C{w*.38},{h*.1} {w*.5},{h*.02} {w*.66},{h*.04} C{w*.8},{h*.06} {w*.86},{h*.16} {w*.84},{h*.26} L{w*.74},{h*.26} C{w*.74},{h*.18} {w*.7},{h*.14} {w*.64},{h*.14} C{w*.56},{h*.14} {w*.52},{h*.2} {w*.54},{h*.32}Z" fill="url(#ao)" stroke="#5a1014" stroke-width="1.5"/>'  # aortic arch
    for x in (.5, .6, .7):
        g += f'<path d="M{w*x},{h*.1} L{w*(x-.01)},0" stroke="#c04040" stroke-width="7" stroke-linecap="round"/>'
    g += f'<path d="M{w*.5},{h*.36} C{w*.56},{h*.24} {w*.7},{h*.2} {w*.84},{h*.24} L{w*.86},{h*.32} C{w*.74},{h*.3} {w*.64},{h*.34} {w*.6},{h*.42}Z" fill="url(#vn)" stroke="#1a2458" stroke-width="1.5"/>'  # pulmonary trunk
    g += shape(d, 'ht', '#4a0a10', '', .35, .15)
    # coronary vessels and fat in the grooves
    g += f'<path d="M{w*.56},{h*.36} C{w*.5},{h*.55} {w*.52},{h*.75} {w*.6},{h*.92}" stroke="#e8d08a" stroke-width="7" fill="none" opacity=".7" stroke-linecap="round"/>'
    g += f'<path d="M{w*.56},{h*.36} C{w*.5},{h*.55} {w*.52},{h*.75} {w*.6},{h*.92} M{w*.55},{h*.5} C{w*.66},{h*.56} {w*.76},{h*.6} {w*.86},{h*.58} M{w*.54},{h*.66} C{w*.42},{h*.7} {w*.32},{h*.72} {w*.22},{h*.68}" stroke="#a02028" stroke-width="2.6" fill="none"/>'
    g += f'<path d="M{w*.58},{h*.4} C{w*.52},{h*.58} {w*.54},{h*.76} {w*.62},{h*.9}" stroke="#3a4a9a" stroke-width="2" fill="none" opacity=".8"/>'
    g += f'<ellipse cx="{w*.4}" cy="{h*.5}" rx="{w*.14}" ry="{h*.1}" fill="url(#gloss)" opacity=".5"/>'
    run('heart', w, h, g, defs)
def liver():
    w, h = PARTS['liver'][2:]
    d = f'M{w*.04},{h*.3} C{w*.1},{h*.06} {w*.4},{h*.02} {w*.7},{h*.08} C{w*.86},{h*.12} {w*.98},{h*.2} {w*.97},{h*.32} C{w*.8},{h*.5} {w*.6},{h*.62} {w*.4},{h*.8} C{w*.25},{h*.95} {w*.08},{h*.92} {w*.04},{h*.7} C{w*.01},{h*.55} {w*.02},{h*.42} {w*.04},{h*.3}Z'
    defs = rg('lv', [(0, '#c05a46'), (.6, '#8e3424'), (1, '#4e160e')], .35, .3, .85)
    g = shape(d, 'lv', '#3a0e08', '', .35, .2)
    g += f'<path d="M{w*.6},{h*.08} C{w*.56},{h*.3} {w*.5},{h*.5} {w*.48},{h*.7}" stroke="#e0b0a0" stroke-width="2" fill="none" opacity=".6"/>'  # falciform ligament
    g += f'<path d="M{w*.38},{h*.78} C{w*.42},{h*.9} {w*.5},{h*.92} {w*.52},{h*.84} C{w*.48},{h*.78} {w*.42},{h*.74} {w*.38},{h*.78}Z" fill="#5a8a3a" stroke="#2a4a1a" stroke-width="1.2"/>'  # gallbladder
    g += f'<path d="{d}" fill="url(#gloss)" opacity=".35" transform="translate(0,-4) scale(1,.9)"/>'
    run('liver', w, h, g, defs)
def stomach():
    w, h = PARTS['stomach'][2:]
    d = (f'M{w*.4},0 L{w*.56},0 L{w*.56},{h*.14} C{w*.8},{h*.08} {w*.98},{h*.24} {w*.96},{h*.48} C{w*.94},{h*.74} {w*.76},{h*.96} {w*.48},{h*.98}'
         f' C{w*.28},{h*.99} {w*.1},{h*.9} {w*.02},{h*.78} L{w*.1},{h*.68} C{w*.2},{h*.78} {w*.36},{h*.8} {w*.5},{h*.72} C{w*.62},{h*.62} {w*.6},{h*.42} {w*.48},{h*.3} C{w*.42},{h*.24} {w*.4},{h*.14} {w*.4},0Z')
    defs = rg('st', [(0, '#f4b4a8'), (.6, '#d87a74'), (1, '#8a3a40')], .55, .35, .8)
    g = shape(d, 'st', '#5a1a20', '', .3, .15)
    for k in range(6):  # rugae-like surface folds and the big curve
        g += f'<path d="M{w*(.56+k*.06)},{h*(.2+k*.02)} C{w*(.7+k*.03)},{h*(.4+k*.04)} {w*(.62+k*.02)},{h*(.62+k*.03)} {w*(.4+k*.03)},{h*(.84+k*.01)}" stroke="#a84a50" stroke-width="1.6" fill="none" opacity=".45"/>'
    g += f'<path d="M{w*.6},{h*.2} C{w*.86},{h*.24} {w*.9},{h*.5} {w*.8},{h*.66}" stroke="url(#gloss)" stroke-width="12" fill="none" opacity=".6" stroke-linecap="round"/>'
    run('stomach', w, h, g, defs)
def spleen():
    w, h = PARTS['spleen'][2:]
    d = f'M{w*.5},{h*.02} C{w*.9},{h*.06} {w*.98},{h*.4} {w*.9},{h*.7} C{w*.8},{h*.96} {w*.4},{h*.99} {w*.2},{h*.9} C{w*.4},{h*.7} {w*.42},{h*.4} {w*.2},{h*.2} C{w*.26},{h*.08} {w*.38},{h*.02} {w*.5},{h*.02}Z'
    defs = rg('sp', [(0, '#a05a78'), (.6, '#6e2a48'), (1, '#3a0e22')], .55, .35, .8)
    run('spleen', w, h, shape(d, 'sp', '#2a0818', f'<path d="{d}" fill="url(#gloss)" opacity=".3"/>', .3, .2), defs)
def pancreas():
    w, h = PARTS['pancreas'][2:]
    d = f'M{w*.02},{h*.5} C{w*.04},{h*.1} {w*.2},{h*.02} {w*.3},{h*.2} C{w*.5},{h*.1} {w*.7},{h*.12} {w*.96},{h*.3} C{w*.99},{h*.5} {w*.9},{h*.62} {w*.7},{h*.6} C{w*.5},{h*.66} {w*.35},{h*.7} {w*.25},{h*.86} C{w*.1},{h*.98} {w*.01},{h*.8} {w*.02},{h*.5}Z'
    defs = rg('pa', [(0, '#f6d29a'), (.6, '#e0a868'), (1, '#9a6a34')], .45, .35, .8) + f'<clipPath id="pc"><path d="{d}"/></clipPath>'
    lob = ''.join(f'<circle cx="{R.uniform(0, w):.0f}" cy="{R.uniform(0, h):.0f}" r="{R.uniform(5, 9):.1f}" fill="none" stroke="#b0783e" stroke-width="1.2" opacity=".5"/>' for _ in range(40))
    run('pancreas', w, h, shape(d, 'pa', '#6a4018', f'<g clip-path="url(#pc)">{lob}</g>', .2), defs)
def kidney(name, flip):
    w, h = PARTS[name][2:]
    d = f'M{w*.55},{h*.06} C{w*.9},{h*.08} {w*.98},{h*.45} {w*.92},{h*.7} C{w*.84},{h*.96} {w*.5},{h*.98} {w*.38},{h*.86} C{w*.32},{h*.7} {w*.5},{h*.62} {w*.48},{h*.5} C{w*.46},{h*.4} {w*.3},{h*.34} {w*.32},{h*.2} C{w*.34},{h*.1} {w*.44},{h*.05} {w*.55},{h*.06}Z'
    defs = rg('kd', [(0, '#c0504a'), (.6, '#8a2420'), (1, '#4a0c0a')], .6, .35, .8)
    g = f'<g transform="translate({w if flip else 0},0) scale({-1 if flip else 1},1)">'
    g += f'<path d="M{w*.42},{h*.55} C{w*.3},{h*.62} {w*.16},{h*.8} {w*.12},{h}" stroke="#e8c8a0" stroke-width="6" fill="none"/>'  # ureter
    g += f'<path d="M{w*.44},{h*.46} L{w*.02},{h*.44} M{w*.44},{h*.52} L{w*.04},{h*.56}" stroke="#c03a3a" stroke-width="5"/><path d="M{w*.44},{h*.49} L{w*.03},{h*.5}" stroke="#3a4a9a" stroke-width="5"/>'
    g += shape(d, 'kd', '#3a0808', f'<path d="{d}" fill="url(#gloss)" opacity=".35" transform="translate(2,-3)"/>', .3, .15)
    g += f'<path d="M{w*.4},{h*.08} C{w*.5},{h*-.02} {w*.8},{h*.0} {w*.82},{h*.1} C{w*.7},{h*.14} {w*.5},{h*.14} {w*.4},{h*.08}Z" fill="#e8c060" stroke="#8a6a20" stroke-width="1.2"/>'  # adrenal gland
    run(name, w, h, g + '</g>', defs)
def tube(points, width, col, edge, shine=True):
    d = 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in points)
    s = f'<path d="{d}" stroke="{edge}" stroke-width="{width+3}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
    s += f'<path d="{d}" stroke="{col}" stroke-width="{width}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
    if shine: s += f'<path d="{d}" stroke="#ffe8e0" stroke-width="{width*.28:.1f}" fill="none" stroke-linecap="round" opacity=".35" transform="translate(-{width*.18:.1f},-{width*.18:.1f})"/>'
    return s
def smallint():
    w, h = PARTS['smallint'][2:]
    rr = random.Random(4); g = ''
    for k in range(9):   # coiled loops, back to front
        cx, cy = rr.uniform(w * .22, w * .78), rr.uniform(h * .22, h * .78)
        pts = []
        for i in range(40):
            t = i / 39 * math.pi * rr.uniform(1.4, 2.2); r = 30 + 18 * math.sin(t * 1.7)
            pts.append((cx + math.cos(t + k) * r * 1.3, cy + math.sin(t + k) * r * .85))
        shade = ['#e6a090', '#dc9282', '#eeb0a0'][k % 3]
        g += tube(pts, 22, shade, '#8a4a44')
    run('smallint', w, h, g)
def largeint():
    w, h = PARTS['largeint'][2:]
    path = [(w*.2, h*.92), (w*.12, h*.75), (w*.1, h*.45), (w*.14, h*.14), (w*.3, h*.08), (w*.5, h*.12), (w*.7, h*.08), (w*.86, h*.14), (w*.9, h*.45), (w*.88, h*.75), (w*.78, h*.88), (w*.6, h*.94), (w*.52, h*.99)]
    # smooth the path with many points, then draw the colon with its pouches (haustra)
    pts = []
    for a, b in zip(path, path[1:]):
        for i in range(12): t = i / 12; pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    pts.append(path[-1])
    g = tube(pts, 46, '#c88a6e', '#6a3a2a')
    for i in range(0, len(pts) - 1, 5):
        (x0, y0), (x1, y1) = pts[i], pts[min(i + 1, len(pts) - 1)]
        a = math.atan2(y1 - y0, x1 - x0) + math.pi / 2
        g += f'<path d="M{x0 + math.cos(a)*21:.1f},{y0 + math.sin(a)*21:.1f} L{x0 - math.cos(a)*21:.1f},{y0 - math.sin(a)*21:.1f}" stroke="#8a5040" stroke-width="2.4" opacity=".7"/>'
    g += f'<path d="M{w*.2},{h*.92} C{w*.22},{h*.98} {w*.26},{h*.99} {w*.28},{h*.96}" stroke="#c88a6e" stroke-width="9" fill="none" stroke-linecap="round"/>'  # appendix
    run('largeint', w, h, g)
def bladder():
    w, h = PARTS['bladder'][2:]
    d = f'M{w*.5},{h*.08} C{w*.86},{h*.06} {w*.98},{h*.4} {w*.86},{h*.66} C{w*.76},{h*.86} {w*.6},{h*.96} {w*.5},{h*.98} C{w*.4},{h*.96} {w*.24},{h*.86} {w*.14},{h*.66} C{w*.02},{h*.4} {w*.14},{h*.06} {w*.5},{h*.08}Z'
    defs = rg('bl', [(0, '#f8d8c8'), (.6, '#e4a890'), (1, '#9a5a48')], .45, .35, .8)
    g = f'<path d="M{w*.2},{h*.36} C{w*.1},{h*.2} {w*.06},{h*.08} {w*.04},0 M{w*.8},{h*.36} C{w*.9},{h*.2} {w*.94},{h*.08} {w*.96},0" stroke="#e8c8a0" stroke-width="6" fill="none"/>'
    g += shape(d, 'bl', '#6a3428', f'<path d="{d}" fill="url(#gloss)" opacity=".4" transform="translate(0,-3)"/>', .2, .1)
    run('bladder', w, h, g, defs)
# ---------------------------------------------------------------- body parts
SK, SK_L, SK_D = '#c48a64', '#dcaa84', '#8e5a3c'
def eye(name, flip):
    w, h = PARTS[name][2:]
    defs = rg('ir', [(0, '#6a4a2a'), (.6, '#3a2414'), (1, '#1a0e06')], .5, .5, .6)
    g = f'<g transform="translate({w if flip else 0},0) scale({-1 if flip else 1},1)">'
    g += f'<path d="M2,{h*.6} C{w*.2},{h*.05} {w*.75},{h*.02} {w-2},{h*.5} C{w*.75},{h*.98} {w*.25},{h*.98} 2,{h*.6}Z" fill="{SK_D}"/>'
    g += f'<path d="M5,{h*.58} C{w*.22},{h*.18} {w*.74},{h*.16} {w-5},{h*.5} C{w*.74},{h*.86} {w*.24},{h*.88} 5,{h*.58}Z" fill="#f4eee6"/>'
    g += f'<circle cx="{w*.5}" cy="{h*.52}" r="{h*.34}" fill="url(#ir)"/><circle cx="{w*.5}" cy="{h*.52}" r="{h*.15}" fill="#050302"/><circle cx="{w*.44}" cy="{h*.42}" r="{h*.08}" fill="#fff"/>'
    g += f'<path d="M3,{h*.58} C{w*.22},{h*.12} {w*.75},{h*.1} {w-3},{h*.5}" stroke="#2a160c" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
    g += f'<path d="M2,{h*.4} C{w*.3},{-h*.1} {w*.7},{-h*.12} {w-2},{h*.3}" stroke="{SK_D}" stroke-width="1.5" fill="none" opacity=".7"/>'
    run(name, w, h, g + '</g>', defs)
def nose():
    w, h = PARTS['nose'][2:]
    defs = f'<linearGradient id="ns" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{SK_D}"/><stop offset=".45" stop-color="{SK_L}"/><stop offset="1" stop-color="{SK_D}"/></linearGradient>'
    d = f'M{w*.38},0 C{w*.36},{h*.4} {w*.18},{h*.6} {w*.08},{h*.78} C{w*.02},{h*.92} {w*.2},{h*.98} {w*.34},{h*.92} C{w*.42},{h*.98} {w*.58},{h*.98} {w*.66},{h*.92} C{w*.8},{h*.98} {w*.98},{h*.92} {w*.92},{h*.78} C{w*.82},{h*.6} {w*.64},{h*.4} {w*.62},0Z'
    g = shape(d, 'ns', SK_D, '', .1)
    g += f'<ellipse cx="{w*.34}" cy="{h*.86}" rx="{w*.1}" ry="{h*.05}" fill="#3a1e10"/><ellipse cx="{w*.66}" cy="{h*.86}" rx="{w*.1}" ry="{h*.05}" fill="#3a1e10"/>'
    g += f'<path d="M{w*.5},{h*.1} L{w*.5},{h*.7}" stroke="#f0c8a4" stroke-width="3" opacity=".5" stroke-linecap="round"/>'
    run('nose', w, h, g, defs)
def mouth():
    w, h = PARTS['mouth'][2:]
    defs = '<linearGradient id="lp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a4a44"/><stop offset="1" stop-color="#c8746a"/></linearGradient>'
    g = f'<path d="M2,{h*.5} C{w*.2},{h*.1} {w*.38},{h*.02} {w*.5},{h*.2} C{w*.62},{h*.02} {w*.8},{h*.1} {w-2},{h*.5} C{w*.7},{h*.56} {w*.3},{h*.56} 2,{h*.5}Z" fill="url(#lp)" stroke="#5a2420" stroke-width="1.2"/>'
    g += f'<path d="M2,{h*.5} C{w*.3},{h*.62} {w*.7},{h*.62} {w-2},{h*.5} C{w*.78},{h*.98} {w*.22},{h*.98} 2,{h*.5}Z" fill="url(#lp)" stroke="#5a2420" stroke-width="1.2"/>'
    g += f'<path d="M3,{h*.5} C{w*.3},{h*.6} {w*.7},{h*.6} {w-3},{h*.5}" stroke="#3a1210" stroke-width="2.4" fill="none"/>'
    g += f'<ellipse cx="{w*.5}" cy="{h*.74}" rx="{w*.18}" ry="{h*.07}" fill="#fff" opacity=".3"/>'
    run('mouth', w, h, g, defs)
def ear(name, flip):
    w, h = PARTS[name][2:]
    defs = rg('er', [(0, SK_L), (.6, SK), (1, SK_D)], .5, .4, .8)
    d = f'M{w*.2},{h*.12} C{w*.5},{-h*.02} {w*.96},{h*.06} {w*.96},{h*.38} C{w*.96},{h*.62} {w*.7},{h*.72} {w*.62},{h*.86} C{w*.56},{h*.98} {w*.3},{h*1.0} {w*.24},{h*.86} C{w*.1},{h*.6} {w*.04},{h*.3} {w*.2},{h*.12}Z'
    g = f'<g transform="translate({w if flip else 0},0) scale({-1 if flip else 1},1)">' + shape(d, 'er', SK_D, '', .1)
    g += f'<path d="M{w*.36},{h*.2} C{w*.66},{h*.12} {w*.8},{h*.3} {w*.72},{h*.48} C{w*.64},{h*.6} {w*.5},{h*.62} {w*.48},{h*.76}" stroke="{SK_D}" stroke-width="3" fill="none"/>'
    g += f'<ellipse cx="{w*.5}" cy="{h*.46}" rx="{w*.12}" ry="{h*.1}" fill="#6a3a24" opacity=".7"/></g>'
    run(name, w, h, g, defs)
def hand(name, flip):
    w, h = PARTS[name][2:]
    defs = (f'<linearGradient id="hd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{SK_D}"/><stop offset=".45" stop-color="{SK_L}"/><stop offset="1" stop-color="{SK}"/></linearGradient>')
    g = f'<g transform="translate({w if flip else 0},0) scale({-1 if flip else 1},1)">'
    palm = f'M{w*.32},0 L{w*.68},0 C{w*.72},{h*.16} {w*.78},{h*.34} {w*.76},{h*.58} L{w*.25},{h*.6} C{w*.22},{h*.36} {w*.28},{h*.16} {w*.32},0Z'
    g += f'<path d="{palm}" fill="url(#hd)" stroke="{SK_D}" stroke-width="1.5"/>'
    for (x, ln, wd) in [(.3, .36, .1), (.43, .43, .11), (.56, .44, .11), (.68, .38, .1)]:
        g += f'<rect x="{w*(x-wd/2):.1f}" y="{h*.52:.1f}" width="{w*wd:.1f}" height="{h*ln:.1f}" rx="{w*wd/2:.1f}" fill="url(#hd)" stroke="{SK_D}" stroke-width="1.5"/>'
        g += f'<path d="M{w*(x-wd/3):.1f},{h*(.52+ln*.55):.1f} L{w*(x+wd/3):.1f},{h*(.52+ln*.55):.1f}" stroke="{SK_D}" stroke-width="1.2" opacity=".6"/>'
        g += f'<ellipse cx="{w*x:.1f}" cy="{h*(.52+ln*.92):.1f}" rx="{w*wd*.32:.1f}" ry="{h*.025:.1f}" fill="#f0d0b8" opacity=".7"/>'
    g += f'<path d="M{w*.78},{h*.34} C{w*.92},{h*.42} {w*.96},{h*.54} {w*.9},{h*.66} C{w*.86},{h*.72} {w*.8},{h*.7} {w*.8},{h*.62} C{w*.8},{h*.54} {w*.76},{h*.48} {w*.72},{h*.44}Z" fill="url(#hd)" stroke="{SK_D}" stroke-width="1.5"/>'  # thumb
    run(name, w, h, g + '</g>', defs)

brain(); trachea(); lungs(); heart(); liver(); stomach(); spleen(); pancreas(); kidney('kidneyR', False); kidney('kidneyL', True)
smallint(); largeint(); bladder(); eye('eyeR', False); eye('eyeL', True); nose(); mouth(); ear('earR', False); ear('earL', True); hand('handR', False); hand('handL', True)
print('parts ok')
