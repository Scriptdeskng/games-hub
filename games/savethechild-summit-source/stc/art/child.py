# Save the Child: a boy of about ten hanging from the rope, in a painted, realistic style (400x720 canvas).
# The rope comes in at the top centre (200, 0). child_base + face_calm / face_scared / face_happy (same canvas).
import subprocess
W, H = 400, 720
SK, SK_L, SK_D, SK_DD = '#7a4a2c', '#9a6440', '#5e3620', '#3f2414'
EDGE = '#2a170c'
DEFS = f'''<defs>
<linearGradient id="limb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{SK_L}"/><stop offset=".45" stop-color="{SK}"/><stop offset="1" stop-color="{SK_D}"/></linearGradient>
<linearGradient id="limbR" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="{SK_D}"/><stop offset=".55" stop-color="{SK}"/><stop offset="1" stop-color="{SK_L}"/></linearGradient>
<radialGradient id="face" cx=".4" cy=".36" r=".72"><stop offset="0" stop-color="#a86c45"/><stop offset=".55" stop-color="{SK}"/><stop offset="1" stop-color="{SK_D}"/></radialGradient>
<linearGradient id="shirt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5f9a9a"/><stop offset=".55" stop-color="#3f7a7c"/><stop offset="1" stop-color="#2b5a5e"/></linearGradient>
<linearGradient id="shorts" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a08a60"/><stop offset=".6" stop-color="#806a44"/><stop offset="1" stop-color="#5e4c30"/></linearGradient>
<linearGradient id="hair" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1d16"/><stop offset="1" stop-color="#120c08"/></linearGradient>
<pattern id="rope" width="20" height="22" patternUnits="userSpaceOnUse"><rect width="20" height="22" fill="#b89664"/><path d="M-4,6 L24,-5 M-4,17 L24,6 M-4,28 L24,17" stroke="#7f6238" stroke-width="5"/><path d="M-4,3 L24,-8 M-4,14 L24,3 M-4,25 L24,14" stroke="#d8bd8a" stroke-width="2" opacity=".7"/></pattern>
<linearGradient id="ropeShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient>
<filter id="cloth" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" seed="2"/><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 1"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<filter id="blur3"><feGaussianBlur stdDeviation="3"/></filter>
</defs>'''
def svg(body): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{DEFS}{body}</svg>'
def rope(x, y0, y1, w=18):
    return (f'<rect x="{x-w/2}" y="{y0}" width="{w}" height="{y1-y0}" fill="url(#rope)"/><rect x="{x-w/2}" y="{y0}" width="{w}" height="{y1-y0}" fill="url(#ropeShade)"/>'
            f'<rect x="{x-w/2}" y="{y0}" width="{w}" height="{y1-y0}" fill="none" stroke="#4a361c" stroke-width="1.5" stroke-opacity=".7"/>')
def seg(p, q, r0, r1, grad='limb'):
    """a tapered limb segment from p (radius r0) to q (radius r1), with round ends"""
    import math
    (x0, y0), (x1, y1) = p, q; a = math.atan2(y1 - y0, x1 - x0); nx, ny = -math.sin(a), math.cos(a)
    pts = [(x0 + nx * r0, y0 + ny * r0), (x1 + nx * r1, y1 + ny * r1), (x1 - nx * r1, y1 - ny * r1), (x0 - nx * r0, y0 - ny * r0)]
    d = 'M' + ' L'.join(f'{u:.1f},{v:.1f}' for u, v in pts) + 'Z'
    return (f'<path d="{d}" fill="url(#{grad})" stroke="{EDGE}" stroke-width="1.6" stroke-opacity=".55"/>'
            f'<circle cx="{x1}" cy="{y1}" r="{r1}" fill="url(#{grad})"/><circle cx="{x0}" cy="{y0}" r="{r0}" fill="url(#{grad})"/>')
def limb2(p0, p1, p2, r0, r1, r2, grad='limb'):
    """one smooth tapered limb through a bent joint (shoulder/hip -> elbow/knee -> wrist/ankle)"""
    import math
    def n(a, b):
        dx, dy = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dy); return (-dy / l, dx / l)
    na, nb = n(p0, p1), n(p1, p2); nm = ((na[0] + nb[0]) / 2, (na[1] + nb[1]) / 2); l = math.hypot(*nm); nm = (nm[0] / l, nm[1] / l)
    L = [(p0[0] + na[0] * r0, p0[1] + na[1] * r0), (p1[0] + nm[0] * r1, p1[1] + nm[1] * r1), (p2[0] + nb[0] * r2, p2[1] + nb[1] * r2)]
    R = [(p0[0] - na[0] * r0, p0[1] - na[1] * r0), (p1[0] - nm[0] * r1, p1[1] - nm[1] * r1), (p2[0] - nb[0] * r2, p2[1] - nb[1] * r2)]
    f = lambda p: f'{p[0]:.1f},{p[1]:.1f}'
    d = (f'M{f(L[0])} Q{f(L[1])} {f(((L[1][0]+L[2][0])/2, (L[1][1]+L[2][1])/2))} T{f(L[2])}'
         f' A{r2},{r2} 0 0 1 {f(R[2])} Q{f(R[1])} {f(((R[1][0]+R[0][0])/2, (R[1][1]+R[0][1])/2))} T{f(R[0])} A{r0},{r0} 0 0 1 {f(L[0])}Z')
    return f'<path d="{d}" fill="url(#{grad})" stroke="{EDGE}" stroke-width="1.6" stroke-opacity=".55"/>'
B = []
B.append(rope(200, -4, 440))
# legs: hanging loosely, one knee slightly bent; bare feet pointing down
B.append(limb2((178, 512), (170, 604), (168, 682), 23, 15, 10, 'limb'))
B.append(limb2((222, 512), (238, 600), (230, 678), 23, 15, 10, 'limbR'))
for x, y, a in [(166, 690, 4), (232, 686, -10)]:
    B.append(f'<g transform="translate({x},{y}) rotate({a})"><path d="M-11,-12 C-14,4 -12,22 -4,30 C2,34 10,30 11,22 C13,8 12,-6 10,-12Z" fill="url(#limb)" stroke="{EDGE}" stroke-width="1.5" stroke-opacity=".6"/>'
             f'<path d="M-6,28 l2,4 M0,30 l1,5 M6,27 l1,4" stroke="{SK_DD}" stroke-width="2" stroke-linecap="round" opacity=".7"/></g>')
B.append('<path d="M168,600 C172,606 172,612 168,616 M236,596 C240,602 240,608 236,612" stroke="#3f2414" stroke-width="2" fill="none" opacity=".5"/>')  # knees
# shorts with folds
B.append(f'<path d="M140,438 L262,438 C268,470 272,505 274,540 C254,548 228,546 214,536 L202,494 L188,536 C172,546 146,548 128,540 C130,505 134,470 140,438Z" fill="url(#shorts)" stroke="{EDGE}" stroke-width="1.8" stroke-opacity=".6"/>')
B.append('<path d="M150,470 C160,490 168,505 172,530 M250,468 C246,490 240,508 232,528 M202,450 L202,494" stroke="#4a3a22" stroke-width="2.5" fill="none" opacity=".55"/>')
B.append(f'<path d="M140,438 L262,438" stroke="#4a3a22" stroke-width="5" opacity=".5"/>')
B.append(f'<path d="M128,540 C146,548 172,546 188,536 L190,528 C172,538 148,540 130,532Z M214,536 C228,546 254,548 274,540 L272,532 C254,540 230,538 212,528Z" fill="#4a3a22" opacity=".5"/>')
# shirt: pulled up by the raised arms, creased at the armpits
B.append(f'<path d="M150,292 C176,282 224,282 250,292 C266,330 270,380 268,444 L134,444 C130,380 134,330 150,292Z" fill="url(#shirt)" stroke="{EDGE}" stroke-width="1.8" stroke-opacity=".6"/>')
B.append('<path d="M154,300 C170,330 176,360 172,400 M246,300 C230,332 226,362 230,402 M170,410 C190,420 214,420 232,410" stroke="#1f4446" stroke-width="3" fill="none" opacity=".45"/>')
B.append('<path d="M158,296 C178,306 222,306 242,296" stroke="#8cc0bc" stroke-width="3" fill="none" opacity=".5"/>')
B.append(f'<rect x="130" y="280" width="140" height="170" fill="#000" filter="url(#cloth)" opacity=".18"/>')
# rope round the waist, twice, with a knot
for dy in (0, 14):
    B.append(f'<path d="M132,{420+dy} C160,{434+dy} 240,{434+dy} 270,{420+dy} L270,{432+dy} C240,{446+dy} 160,{446+dy} 132,{432+dy}Z" fill="url(#rope)" stroke="#4a361c" stroke-width="1.5" stroke-opacity=".8"/>')
B.append('<path d="M184,426 C190,410 210,410 216,426 C214,448 186,448 184,426Z" fill="url(#rope)" stroke="#4a361c" stroke-width="1.8"/>')
B.append('<path d="M196,448 C192,466 194,480 198,490 M206,448 C212,464 212,476 210,486" stroke="#9a7a48" stroke-width="7" fill="none" stroke-linecap="round"/>')
# neck and head
B.append(f'<path d="M186,250 L184,296 C194,302 206,302 216,296 L214,250Z" fill="url(#limb)" stroke="{EDGE}" stroke-width="1.5" stroke-opacity=".5"/>')
B.append(f'<ellipse cx="156" cy="206" rx="9" ry="14" fill="{SK}" stroke="{EDGE}" stroke-width="1.5" stroke-opacity=".6"/><ellipse cx="244" cy="206" rx="9" ry="14" fill="{SK_D}" stroke="{EDGE}" stroke-width="1.5" stroke-opacity=".6"/>')
B.append(f'<path d="M158,196 C158,160 178,146 200,146 C222,146 242,160 242,196 C242,232 230,258 200,264 C170,258 158,232 158,196Z" fill="url(#face)" stroke="{EDGE}" stroke-width="1.8" stroke-opacity=".6"/>')
B.append('<path d="M170,246 C184,262 216,262 230,246 C222,258 210,264 200,264 C190,264 178,258 170,246Z" fill="#000" opacity=".15"/>')  # jaw shadow
# hair: short, close-cropped, with a soft hairline
B.append(f'<path d="M156,190 C152,156 172,136 200,134 C230,134 250,154 246,190 C240,174 232,166 222,164 C206,160 190,160 176,166 C166,170 160,178 156,190Z" fill="url(#hair)"/>')
B.append('<path d="M160,186 C162,170 172,160 186,156 M214,154 C230,158 240,168 242,184" stroke="#3d2c22" stroke-width="2" fill="none" opacity=".7"/>')
# arms raised to the rope
B.append(limb2((154, 312), (124, 214), (192, 62), 19, 14, 11, 'limb'))
B.append(limb2((246, 312), (278, 216), (208, 102), 19, 14, 11, 'limbR'))
B.append('<path d="M150,300 C146,320 150,340 158,352" stroke="#1f4446" stroke-width="4" fill="none" opacity=".4"/>')
for x, y, side in [(196, 54, 1), (204, 96, -1)]:
    B.append(f'<path d="M{x-17},{y-12} C{x-14},{y-24} {x+14},{y-24} {x+17},{y-12} L{x+16},{y+14} C{x+10},{y+22} {x-10},{y+22} {x-16},{y+14}Z" fill="url(#limb)" stroke="{EDGE}" stroke-width="1.6" stroke-opacity=".6"/>')
    for k in (-8, 0, 8):
        B.append(f'<path d="M{x+k},{y-14} L{x+k},{y+12}" stroke="{SK_DD}" stroke-width="1.6" opacity=".55"/>')
    B.append(f'<path d="M{x-17},{y-2} C{x-22},{y+4} {x-20},{y+12} {x-14},{y+12}" stroke="{SK_D}" stroke-width="7" fill="none" stroke-linecap="round"/>')  # thumb
open('child_base.svg', 'w').write(svg(''.join(B)))

def eyes(look_y=3, wide=False, lidc=None):
    s = ''
    for x in (182, 218):
        ry = 7.5 if wide else 6
        s += (f'<path d="M{x-12},200 C{x-6},{200-ry*1.2} {x+6},{200-ry*1.2} {x+12},200 C{x+6},{200+ry} {x-6},{200+ry} {x-12},200Z" fill="#efe6dc"/>'
              f'<circle cx="{x}" cy="{200+look_y*.6:.1f}" r="{5.2 if not wide else 4.4}" fill="#3a2214"/><circle cx="{x}" cy="{200+look_y*.6:.1f}" r="2.4" fill="#0c0705"/>'
              f'<circle cx="{x-1.8}" cy="{198+look_y*.6:.1f}" r="1.3" fill="#ffffff"/>'
              f'<path d="M{x-13},200 C{x-6},{200-ry*1.35} {x+6},{200-ry*1.35} {x+13},199" stroke="#1a0e08" stroke-width="2.6" fill="none" stroke-linecap="round"/>')
    return s
NOSE = (f'<path d="M199,208 C197,215 195,221 195,225 C198,228 202,228 205,225 C205,221 203,215 201,208" fill="{SK_D}" opacity=".28"/><path d="M203,210 C205,216 206,221 205,224" stroke="#b07850" stroke-width="1.6" fill="none" opacity=".5"/>'
        f'<ellipse cx="195" cy="227" rx="2.6" ry="1.7" fill="#2a160c" opacity=".85"/><ellipse cx="205" cy="227" rx="2.6" ry="1.7" fill="#2a160c" opacity=".85"/>'
        f'<path d="M190,228 C188,222 192,218 196,220 M210,228 C212,222 208,218 204,220" stroke="{SK_DD}" stroke-width="1.6" fill="none" opacity=".7"/>')
FACES = {
    'calm': eyes(2) + NOSE +
        f'<path d="M170,184 C176,180 186,180 192,183 M208,183 C214,180 224,180 230,184" stroke="#1a0e08" stroke-width="3.2" fill="none" stroke-linecap="round"/>'
        f'<path d="M188,242 C194,240 206,240 212,242 C208,247 192,247 188,242Z" fill="#5a2e24"/><path d="M189,242 C196,244 204,244 211,242" stroke="#2a140c" stroke-width="1.6" fill="none"/>',
    'scared': eyes(6, True) + NOSE +
        f'<path d="M170,182 C176,174 186,174 192,178 M208,178 C214,174 224,174 230,182" stroke="#1a0e08" stroke-width="3.2" fill="none" stroke-linecap="round"/>'
        f'<path d="M193,172 C196,176 204,176 207,172" stroke="{SK_D}" stroke-width="1.6" fill="none" opacity=".8"/>'
        f'<path d="M188,240 C192,236 208,236 212,240 C212,250 206,256 200,256 C194,256 188,250 188,240Z" fill="#2a100c"/>'
        f'<path d="M190,240 C196,238 204,238 210,240 L209,243 C203,241 197,241 191,243Z" fill="#e8dfd2"/>'
        f'<path d="M188,240 C192,234 208,234 212,240" stroke="#5a2e24" stroke-width="2.4" fill="none"/>'
        '<path d="M238,170 C234,178 234,184 238,186 C242,186 244,180 240,170Z" fill="#cfe8f0" opacity=".85"/>',
    'happy': eyes(1) + NOSE +
        f'<path d="M170,182 C176,177 186,177 192,181 M208,181 C214,177 224,177 230,182" stroke="#1a0e08" stroke-width="3.2" fill="none" stroke-linecap="round"/>'
        f'<path d="M184,238 C192,242 208,242 216,238 C214,252 206,256 200,256 C194,256 186,252 184,238Z" fill="#3a1610"/>'
        f'<path d="M186,239 C194,242 206,242 214,239 L213,244 C205,246 195,246 187,244Z" fill="#efe8de"/>'
        f'<path d="M180,236 C184,240 186,240 188,238 M220,236 C216,240 214,240 212,238" stroke="{SK_DD}" stroke-width="2" fill="none"/>',
}
for k, v in FACES.items(): open(f'face_{k}.svg', 'w').write(svg(v))
# hanging rope tile and the pulley
open('rope_tile.svg', 'w').write('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="44" viewBox="0 0 20 44"><defs>'
  '<linearGradient id="s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient></defs>'
  '<rect width="20" height="44" fill="#b89664"/><path d="M-4,6 L24,-5 M-4,17 L24,6 M-4,28 L24,17 M-4,39 L24,28 M-4,50 L24,39" stroke="#7f6238" stroke-width="5"/>'
  '<path d="M-4,3 L24,-8 M-4,14 L24,3 M-4,25 L24,14 M-4,36 L24,25 M-4,47 L24,36" stroke="#d8bd8a" stroke-width="2" opacity=".7"/><rect width="20" height="44" fill="url(#s)"/></svg>')
P = ['<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><defs>'
     '<radialGradient id="m" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#a7a9a4"/><stop offset=".6" stop-color="#6d706b"/><stop offset="1" stop-color="#3d3f3b"/></radialGradient>'
     '<radialGradient id="w" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#8a6a48"/><stop offset="1" stop-color="#4e3720"/></radialGradient></defs>',
     '<circle cx="60" cy="60" r="54" fill="url(#m)" stroke="#262725" stroke-width="3"/><circle cx="60" cy="60" r="44" fill="none" stroke="#2f302d" stroke-width="6" opacity=".7"/>',
     '<circle cx="60" cy="60" r="38" fill="url(#w)" stroke="#2a1c0e" stroke-width="2"/>']
for a in range(0, 360, 72):
    P.append(f'<rect x="56.5" y="24" width="7" height="34" rx="3" fill="#3b2a18" opacity=".8" transform="rotate({a} 60 60)"/>')
P.append('<circle cx="60" cy="60" r="11" fill="url(#m)" stroke="#262725" stroke-width="2"/><circle cx="57" cy="57" r="3" fill="#e0e2dc"/></svg>')
open('pulley.svg', 'w').write(''.join(P))
for n in ['child_base', 'face_calm', 'face_scared', 'face_happy', 'rope_tile', 'pulley']:
    subprocess.run(['rsvg-convert', f'{n}.svg', '-o', f'{n}.png'], check=True)
print('child ok')
