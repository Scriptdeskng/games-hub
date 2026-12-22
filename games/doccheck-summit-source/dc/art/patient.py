# Doc Check: the patients, in a flat modern illustration style (soft two-tone shading, no outlines).
# A patient is drawn in layers on a 600x900 canvas (sitting on the exam bed, facing us):
#   pat_<char>_<pose>.png   body, clothes, legs and the arms in a pose (plus case marks drawn on the body)
#   face_<char>_<expr>.png  the face, cropped to the head box HEAD (x, y, w, h)
# Cases (data/cases.json, tools/cases.py) choose a patient, a pose, a face and their marks.
import subprocess, math, json, sys
W, H = 600, 900
HEAD = (180, 60, 240, 280)       # face layers cover this box
def shade(c, k):
    c = c.lstrip('#'); r, g, b = (int(c[i:i+2], 16) for i in (0, 2, 4))
    f = lambda v: max(0, min(255, int(v * k if k < 1 else v + (255 - v) * (k - 1))))
    return '#%02x%02x%02x' % (f(r), f(g), f(b))
CHARS = {
  'tunde': dict(skin='#8d5a3b', hair='#1c1410', hairstyle='short', top='#2bb3a3', top2='#ffffff', bottom='#2c3e66', shoe='#f4f4f4', kind='boy'),
  'amaka': dict(skin='#6e4228', hair='#141010', hairstyle='bun', top='#f07a5a', top2='#ffd2c2', bottom='#5b4a8a', shoe='#3a2a4a', kind='woman'),
  'bello': dict(skin='#a0694a', hair='#bdbdbd', hairstyle='bald', top='#d8c08a', top2='#b8a06a', bottom='#6a4a30', shoe='#2a1e14', kind='old'),
  'zara':  dict(skin='#c48a64', hair='#2a1a10', hairstyle='puffs', top='#ffc83d', top2='#ffe7a0', bottom='#ffc83d', shoe='#e8506a', kind='girl'),
}
# arm poses: (elbow, hand) for the patient's right arm (on our left) and left arm (on our right)
REST_L, REST_R = ((182, 470), (238, 560)), ((418, 470), (362, 560))
POSES = {
  'rest':    (REST_L, REST_R),
  'tummy':   (((188, 468), (262, 498)), ((412, 468), (338, 504))),
  'head':    (REST_L, ((452, 250), (336, 118))),
  'mouth':   (REST_L, ((404, 418), (306, 252))),
  'hug':     (((206, 452), (372, 396)), ((394, 452), (228, 400))),
  'throat':  (REST_L, ((412, 432), (306, 300))),
  'cheek':   (REST_L, ((438, 384), (368, 214))),
  'nose':    (REST_L, ((402, 404), (300, 222))),
  'eye':     (REST_L, ((424, 366), (338, 176))),
  'ear':     (REST_L, ((452, 330), (392, 186))),
  'scratch': (((196, 470), (352, 482)), REST_R),
  'finger':  (REST_L, ((440, 460), (448, 330))),
}
def limb(p0, p1, p2, w0, w1, col, col2):
    """a flat rounded arm: upper part (sleeve colour) then forearm (skin), with a soft shade on one side"""
    s = f'<path d="M{p0[0]},{p0[1]} L{p1[0]},{p1[1]}" stroke="{col2}" stroke-width="{w0}" stroke-linecap="round"/>'
    s += f'<path d="M{p1[0]},{p1[1]} L{p2[0]},{p2[1]}" stroke="{col}" stroke-width="{w1}" stroke-linecap="round"/>'
    s += f'<path d="M{p1[0]+w1*.22:.0f},{p1[1]} L{p2[0]+w1*.22:.0f},{p2[1]}" stroke="{shade(col, .85)}" stroke-width="{w1*.4:.0f}" stroke-linecap="round" opacity=".6"/>'
    return s
def hand(p, col, r=24):
    return f'<circle cx="{p[0]}" cy="{p[1]}" r="{r}" fill="{col}"/><circle cx="{p[0]+6}" cy="{p[1]+6}" r="{r*.7:.0f}" fill="{shade(col, .88)}" opacity=".7"/>'
def body(cn, pose, marks=()):
    c = CHARS[cn]; sk, top, bot = c['skin'], c['top'], c['bottom']
    S = []
    # legs hanging from the bed, shoes
    for x in (250, 350):
        S.append(f'<rect x="{x-24}" y="610" width="48" height="230" rx="22" fill="{sk if c["kind"] in ("boy", "girl") else bot}"/>')
        S.append(f'<rect x="{x+6}" y="610" width="18" height="230" rx="9" fill="{shade(sk if c["kind"] in ("boy", "girl") else bot, .85)}" opacity=".7"/>')
        S.append(f'<path d="M{x-30},846 C{x-30},826 {x+26},824 {x+34},846 C{x+44},866 {x+30},878 {x+10},878 L{x-26},878 C{x-36},878 {x-36},862 {x-30},846Z" fill="{c["shoe"]}"/>')
        S.append(f'<path d="M{x-30},868 L{x+38},868" stroke="{shade(c["shoe"], .8)}" stroke-width="6"/>')
    # lap / shorts / skirt (seated, seen from the front)
    if c['kind'] == 'girl':
        S.append(f'<path d="M200,520 L400,520 L440,660 C380,680 220,680 160,660Z" fill="{top}"/><path d="M300,520 L300,670" stroke="{shade(top, .9)}" stroke-width="6" opacity=".5"/>')
    else:
        S.append(f'<path d="M206,520 L394,520 C404,560 410,600 404,640 L196,640 C190,600 196,560 206,520Z" fill="{bot}"/>')
        S.append(f'<path d="M300,540 L300,640" stroke="{shade(bot, .8)}" stroke-width="5"/>')
    # torso: shirt with a soft side shadow and collar
    S.append(f'<path d="M200,318 C240,300 360,300 400,318 C418,380 414,460 404,540 L196,540 C186,460 182,380 200,318Z" fill="{top}"/>')
    S.append(f'<path d="M340,306 C380,312 400,320 404,340 C414,400 412,470 404,540 L350,540 C366,460 366,380 340,306Z" fill="{shade(top, .88)}" opacity=".8"/>')
    if c['kind'] == 'boy': S.append(f'<path d="M206,400 L394,400 L396,430 L204,430Z" fill="{c["top2"]}" opacity=".9"/>')
    if c['kind'] == 'old': S += [f'<path d="M300,312 L300,540" stroke="{c["top2"]}" stroke-width="4"/>'] + [f'<circle cx="310" cy="{y}" r="5" fill="{c["top2"]}"/>' for y in (360, 410, 460, 510)]
    if c['kind'] == 'woman': S.append(f'<path d="M244,312 C270,350 330,350 356,312" stroke="{c["top2"]}" stroke-width="10" fill="none"/>')
    # neck
    S.append(f'<path d="M276,262 L324,262 L328,318 C312,330 288,330 272,318Z" fill="{shade(sk, .9)}"/>')
    # marks drawn on the body for some cases
    M = set(marks)
    if 'ankle' in M:
        S.append(f'<ellipse cx="350" cy="800" rx="38" ry="30" fill="#d9605a" opacity=".55"/><ellipse cx="350" cy="800" rx="28" ry="20" fill="{shade(sk, 1.1)}" opacity=".5"/>')
    if 'knee' in M:
        S.append('<ellipse cx="252" cy="712" rx="22" ry="14" fill="#e06a5a"/><path d="M238,708 l8,6 M248,704 l6,8 M258,706 l6,7" stroke="#b03a30" stroke-width="3" stroke-linecap="round"/>')
    # arms (the crossing one last)
    (eL, hL), (eR, hR) = POSES[pose]
    sleeve = top if c['kind'] != 'girl' else sk
    A = [limb((206, 336), eL, hL, 56, 46, sk, sleeve) + hand(hL, sk, 27), limb((394, 336), eR, hR, 56, 46, sk, sleeve) + hand(hR, sk, 27)]
    if pose == 'hug': A.reverse()
    S += A
    if pose == 'finger':
        S.append(f'<rect x="{hR[0]-8}" y="{hR[1]-60}" width="16" height="46" rx="8" fill="{sk}"/><circle cx="{hR[0]}" cy="{hR[1]-54}" r="10" fill="#e8584a" opacity=".85"/>')
    if 'sting' in M:
        x, y = (eR[0] + hR[0]) / 2, (eR[1] + hR[1]) / 2
        S.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="22" fill="#e8584a" opacity=".5"/><circle cx="{x:.0f}" cy="{y:.0f}" r="7" fill="#b02a2a"/>')
    if 'spots' in M or 'bites' in M:
        import random; r = random.Random(5); n = 26 if 'spots' in M else 9
        pts = [((206 + (eL[0]-206)*t + (hL[0]-eL[0])*max(0, t-1)), 0) for t in ()]
        segs = [((eL, hL)), ((eR, hR)), (((250, 640), (250, 820))), (((350, 640), (350, 820)))] if c['kind'] in ('boy', 'girl') else [((eL, hL)), ((eR, hR))]
        for _ in range(n):
            (a, b) = r.choice(segs); t = r.uniform(.1, .9); x = a[0] + (b[0]-a[0])*t + r.uniform(-12, 12); y = a[1] + (b[1]-a[1])*t + r.uniform(-12, 12)
            S.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r.uniform(5, 8) if "spots" in M else r.uniform(7, 10):.1f}" fill="#e0504a" opacity=".85"/><circle cx="{x-2:.0f}" cy="{y-2:.0f}" r="2" fill="#ffd0c8" opacity=".8"/>')
    if 'sunburn' in M:
        for (e, h) in ((eL, hL), (eR, hR)):
            S.append(f'<path d="M{e[0]},{e[1]} L{h[0]},{h[1]}" stroke="#ff4a3a" stroke-width="40" stroke-linecap="round" opacity=".28"/>')
    # head base (the face layer draws everything on top of this)
    hx, hy = 300, 190
    hair = c['hair']
    if c['hairstyle'] == 'bun': S.append(f'<circle cx="{hx}" cy="{hy-112}" r="46" fill="{hair}"/>')
    if c['hairstyle'] == 'puffs': S += [f'<circle cx="{hx-84}" cy="{hy-78}" r="44" fill="{hair}"/>', f'<circle cx="{hx+84}" cy="{hy-78}" r="44" fill="{hair}"/>']
    S.append(f'<ellipse cx="{hx-80}" cy="{hy+6}" rx="16" ry="24" fill="{shade(sk, .9)}"/><ellipse cx="{hx+80}" cy="{hy+6}" rx="16" ry="24" fill="{shade(sk, .9)}"/>')
    S.append(f'<ellipse cx="{hx}" cy="{hy}" rx="82" ry="96" fill="{sk}"/>')
    S.append(f'<path d="M{hx+30},{hy-90} C{hx+80},{hy-70} {hx+90},{hy+10} {hx+60},{hy+80} C{hx+40},{hy+96} {hx+10},{hy+98} {hx},{hy+96} C{hx+50},{hy+60} {hx+64},{hy-20} {hx+30},{hy-90}Z" fill="{shade(sk, .9)}" opacity=".7"/>')
    if c['hairstyle'] == 'short': S.append(f'<path d="M{hx-84},{hy-10} C{hx-90},{hy-90} {hx-40},{hy-112} {hx},{hy-110} C{hx+50},{hy-112} {hx+92},{hy-86} {hx+84},{hy-10} C{hx+70},{hy-60} {hx+40},{hy-74} {hx},{hy-72} C{hx-40},{hy-74} {hx-70},{hy-60} {hx-84},{hy-10}Z" fill="{hair}"/>')
    if c['hairstyle'] in ('bun', 'puffs'): S.append(f'<path d="M{hx-84},{hy-6} C{hx-92},{hy-96} {hx-30},{hy-116} {hx},{hy-114} C{hx+40},{hy-116} {hx+94},{hy-96} {hx+84},{hy-6} C{hx+72},{hy-66} {hx+30},{hy-80} {hx},{hy-78} C{hx-30},{hy-80} {hx-72},{hy-66} {hx-84},{hy-6}Z" fill="{hair}"/>')
    if c['hairstyle'] == 'bald': S.append(f'<path d="M{hx-84},{hy+10} C{hx-88},{hy-30} {hx-80},{hy-50} {hx-70},{hy-56} L{hx-66},{hy+4}Z M{hx+84},{hy+10} C{hx+88},{hy-30} {hx+80},{hy-50} {hx+70},{hy-56} L{hx+66},{hy+4}Z" fill="{hair}"/>')
    if c['kind'] == 'woman': S += [f'<circle cx="{hx-80}" cy="{hy+34}" r="7" fill="#f2c230"/>', f'<circle cx="{hx+80}" cy="{hy+34}" r="7" fill="#f2c230"/>']
    # the hand that touches the face goes over the face: drawn again in the face layer (see face())
    return '\n'.join(S)
def face(cn, expr, marks=(), pose=None):
    """face features in the head box; also redraws a hand that rests on the face, so it sits on top"""
    c = CHARS[cn]; sk = c['skin']; hx, hy = 300, 190
    S = []
    dark = '#2a1a12'
    def eyes(kind):
        out = ''
        for x in (hx - 32, hx + 32):
            if kind == 'open':  out += f'<ellipse cx="{x}" cy="{hy-6}" rx="9" ry="11" fill="{dark}"/><circle cx="{x-3}" cy="{hy-10}" r="3" fill="#fff"/>'
            if kind == 'wide':  out += f'<ellipse cx="{x}" cy="{hy-6}" rx="13" ry="15" fill="#fff"/><circle cx="{x}" cy="{hy-4}" r="7" fill="{dark}"/>'
            if kind == 'shut':  out += f'<path d="M{x-12},{hy-4} Q{x},{hy+4} {x+12},{hy-4}" stroke="{dark}" stroke-width="5" fill="none" stroke-linecap="round"/>'
            if kind == 'squint': out += f'<path d="M{x-12},{hy-10} L{x+12},{hy-2} M{x-12},{hy+2} L{x+12},{hy-4}" stroke="{dark}" stroke-width="5" fill="none" stroke-linecap="round"/>' if x < hx else f'<path d="M{x+12},{hy-10} L{x-12},{hy-2} M{x+12},{hy+2} L{x-12},{hy-4}" stroke="{dark}" stroke-width="5" fill="none" stroke-linecap="round"/>'
            if kind == 'half':  out += f'<path d="M{x-12},{hy-6} L{x+12},{hy-6}" stroke="{dark}" stroke-width="5" stroke-linecap="round"/><path d="M{x-9},{hy-4} Q{x},{hy+6} {x+9},{hy-4}Z" fill="{dark}"/>'
            if kind == 'happy': out += f'<path d="M{x-12},{hy-2} Q{x},{hy-16} {x+12},{hy-2}" stroke="{dark}" stroke-width="5" fill="none" stroke-linecap="round"/>'
        return out
    def brows(kind):
        if kind == 'flat':  return f'<path d="M{hx-46},{hy-32} L{hx-18},{hy-34} M{hx+18},{hy-34} L{hx+46},{hy-32}" stroke="{c["hair"] if c["hairstyle"] != "bald" else "#8a8a8a"}" stroke-width="7" stroke-linecap="round"/>'
        if kind == 'worry': return f'<path d="M{hx-46},{hy-28} L{hx-18},{hy-40} M{hx+18},{hy-40} L{hx+46},{hy-28}" stroke="{c["hair"] if c["hairstyle"] != "bald" else "#8a8a8a"}" stroke-width="7" stroke-linecap="round"/>'
        if kind == 'pain':  return f'<path d="M{hx-46},{hy-30} L{hx-16},{hy-38} M{hx+16},{hy-38} L{hx+46},{hy-30}" stroke="{c["hair"] if c["hairstyle"] != "bald" else "#8a8a8a"}" stroke-width="8" stroke-linecap="round"/><path d="M{hx-6},{hy-44} L{hx-4},{hy-34} M{hx+6},{hy-44} L{hx+4},{hy-34}" stroke="{shade(sk, .8)}" stroke-width="3"/>'
        if kind == 'up':    return f'<path d="M{hx-46},{hy-38} Q{hx-32},{hy-48} {hx-18},{hy-40} M{hx+18},{hy-40} Q{hx+32},{hy-48} {hx+46},{hy-38}" stroke="{c["hair"] if c["hairstyle"] != "bald" else "#8a8a8a"}" stroke-width="7" fill="none" stroke-linecap="round"/>'
    mouth_col = '#7a2e2a'
    MOUTH = {
        'smile': f'<path d="M{hx-22},{hy+40} Q{hx},{hy+58} {hx+22},{hy+40}" stroke="{mouth_col}" stroke-width="6" fill="none" stroke-linecap="round"/>',
        'grin':  f'<path d="M{hx-30},{hy+36} Q{hx},{hy+74} {hx+30},{hy+36}Z" fill="{mouth_col}"/><path d="M{hx-24},{hy+38} L{hx+24},{hy+38} L{hx+20},{hy+46} L{hx-20},{hy+46}Z" fill="#fff"/>',
        'frown': f'<path d="M{hx-20},{hy+52} Q{hx},{hy+38} {hx+20},{hy+52}" stroke="{mouth_col}" stroke-width="6" fill="none" stroke-linecap="round"/>',
        'grimace': f'<rect x="{hx-26}" y="{hy+38}" width="52" height="18" rx="8" fill="{mouth_col}"/><path d="M{hx-22},{hy+47} L{hx+22},{hy+47}" stroke="#fff" stroke-width="6"/>',
        'o':     f'<ellipse cx="{hx}" cy="{hy+48}" rx="13" ry="16" fill="{mouth_col}"/>',
        'wide':  f'<ellipse cx="{hx}" cy="{hy+48}" rx="24" ry="20" fill="{mouth_col}"/><ellipse cx="{hx}" cy="{hy+56}" rx="12" ry="7" fill="#d86a6a"/>',
        'yawn':  f'<ellipse cx="{hx}" cy="{hy+50}" rx="18" ry="24" fill="{mouth_col}"/>',
        'wavy':  f'<path d="M{hx-24},{hy+46} q8,-8 16,0 t16,0 t16,0" stroke="{mouth_col}" stroke-width="6" fill="none" stroke-linecap="round"/>',
    }
    EX = {'neutral': ('open', 'flat', 'smile'), 'happy': ('happy', 'flat', 'grin'), 'pain': ('squint', 'pain', 'grimace'), 'cough': ('shut', 'pain', 'o'),
          'sneeze': ('shut', 'up', 'wide'), 'tired': ('half', 'flat', 'yawn'), 'worried': ('wide', 'worry', 'frown'), 'sad': ('half', 'worry', 'frown'), 'dizzy': ('half', 'up', 'wavy')}
    e, b, m = EX[expr]
    S.append(eyes(e)); S.append(brows(b))
    S.append(f'<path d="M{hx-2},{hy+4} Q{hx-14},{hy+24} {hx},{hy+28} Q{hx+10},{hy+28} {hx+10},{hy+22}" fill="{shade(sk, .82)}"/>')  # nose
    S.append(MOUTH[m])
    if c['kind'] == 'old':
        S.append(f'<path d="M{hx-30},{hy+30} Q{hx},{hy+20} {hx+30},{hy+30} L{hx+26},{hy+36} Q{hx},{hy+28} {hx-26},{hy+36}Z" fill="#cfcfcf"/>')  # moustache
        S.append(f'<circle cx="{hx-32}" cy="{hy-6}" r="22" fill="none" stroke="#3a3a3a" stroke-width="4"/><circle cx="{hx+32}" cy="{hy-6}" r="22" fill="none" stroke="#3a3a3a" stroke-width="4"/><path d="M{hx-10},{hy-8} L{hx+10},{hy-8}" stroke="#3a3a3a" stroke-width="4"/>')
    if c['kind'] in ('girl', 'woman') and expr in ('neutral', 'happy'):
        S.append(f'<ellipse cx="{hx-50}" cy="{hy+22}" rx="14" ry="8" fill="#e8706a" opacity=".35"/><ellipse cx="{hx+50}" cy="{hy+22}" rx="14" ry="8" fill="#e8706a" opacity=".35"/>')
    M = set(marks)
    if 'flushed' in M or 'sunburn' in M:
        S.append(f'<ellipse cx="{hx-48}" cy="{hy+22}" rx="22" ry="13" fill="#ff3a2a" opacity=".38"/><ellipse cx="{hx+48}" cy="{hy+22}" rx="22" ry="13" fill="#ff3a2a" opacity=".38"/>')
    if 'sunburn' in M: S.append(f'<ellipse cx="{hx}" cy="{hy-10}" rx="70" ry="60" fill="#ff4a3a" opacity=".2"/><path d="M{hx-12},{hy+10} L{hx+12},{hy+10}" stroke="#ff4a3a" stroke-width="10" opacity=".4" stroke-linecap="round"/>')
    if 'rednose' in M: S.append(f'<ellipse cx="{hx}" cy="{hy+22}" rx="14" ry="10" fill="#ff4a3a" opacity=".5"/>')
    if 'sweat' in M or 'flushed' in M:
        for (x, y, s) in [(hx + 62, hy - 50, 1), (hx - 70, hy - 30, .8)]:
            S.append(f'<path d="M{x},{y} C{x-8*s},{y+14*s} {x-8*s},{y+22*s} {x},{y+24*s} C{x+8*s},{y+22*s} {x+8*s},{y+14*s} {x},{y}Z" fill="#8fd8ff"/>')
    if 'watery' in M: S += [f'<path d="M{hx-40},{hy+6} C{hx-44},{hy+16} {hx-44},{hy+24} {hx-40},{hy+28}" stroke="#8fd8ff" stroke-width="5" fill="none" stroke-linecap="round"/>', f'<path d="M{hx+40},{hy+6} C{hx+44},{hy+16} {hx+44},{hy+24} {hx+40},{hy+28}" stroke="#8fd8ff" stroke-width="5" fill="none" stroke-linecap="round"/>']
    if 'redeye' in M: S.append(f'<ellipse cx="{hx+32}" cy="{hy-6}" rx="18" ry="15" fill="#ff4a3a" opacity=".4"/>')
    if 'cheek' in M: S.append(f'<ellipse cx="{hx+52}" cy="{hy+30}" rx="30" ry="34" fill="{sk}"/><ellipse cx="{hx+58}" cy="{hy+34}" rx="20" ry="22" fill="#ff5a4a" opacity=".22"/>')
    if 'nosebleed' in M: S.append(f'<path d="M{hx+6},{hy+30} C{hx+4},{hy+38} {hx+2},{hy+44} {hx+6},{hy+50} C{hx+10},{hy+44} {hx+8},{hy+38} {hx+6},{hy+30}Z" fill="#c8282a"/>')
    if 'spots' in M:
        import random; r = random.Random(9)
        for _ in range(10):
            x, y = hx + r.uniform(-62, 62), hy + r.uniform(-60, 70)
            if (x - hx) ** 2 / 82 ** 2 + (y - hy) ** 2 / 96 ** 2 < .8: S.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r.uniform(4, 7):.1f}" fill="#e0504a" opacity=".85"/>')
    if 'shiver' in M: S.append(f'<path d="M{hx-110},{hy-40} l-14,10 M{hx-112},{hy} l-16,6 M{hx+110},{hy-40} l14,10 M{hx+112},{hy} l16,6" stroke="#5ab8e8" stroke-width="5" stroke-linecap="round"/>')
    # a hand on the face goes on top
    if pose in ('head', 'mouth', 'throat', 'cheek', 'nose', 'eye', 'ear'):
        (eL, hL), (eR, hR) = POSES[pose]
        S.append(limb(eR, eR, hR, 56, 46, sk, sk) + hand(hR, sk, 27))
    return '\n'.join(S)
def render(name, svgbody, crop=None):
    vb = f'0 0 {W} {H}' if not crop else f'{crop[0]} {crop[1]} {crop[2]} {crop[3]}'
    w, h = (W, H) if not crop else (crop[2], crop[3])
    open(f'{name}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="{vb}">{svgbody}</svg>')
    subprocess.run(['rsvg-convert', f'{name}.svg', '-o', f'{name}.png'], check=True)
if __name__ == '__main__':
    cases = json.load(open('../data/cases.json')) if len(sys.argv) > 1 else []
    done = set()
    for cs in cases:
        key = f'pat_{cs["id"]}'
        render(key, body(cs['who'], cs['pose'], cs.get('marks', [])))
        render(f'fx_{cs["id"]}', face(cs['who'], cs['face'], cs.get('marks', []), cs['pose']), HEAD)
        render(f'fh_{cs["id"]}', face(cs['who'], 'happy', [], cs['pose'] if cs['pose'] in ('head',) else None), HEAD)
    print('patients ok', len(cases))
# feeling better: each patient standing at rest, smiling
def better():
    for cn in CHARS:
        render(f'pat_ok_{cn}', body(cn, 'rest'))
        render(f'fh_{cn}', face(cn, 'happy'), HEAD)
if __name__ == '__main__': better()
