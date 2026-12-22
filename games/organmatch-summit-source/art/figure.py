# Organ Match: the translucent body figure (an anatomy-chart "glass body" with a faint skeleton) and the medical
# background, both 1080x1920. Organ places are in parts.json (anatomy.py).
import subprocess, math, random
W, H = 1080, 1920
R = random.Random(3)
# ---------------------------------------------------------------- background
B = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><defs>',
     '<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c2a3e"/><stop offset=".55" stop-color="#103a52"/><stop offset="1" stop-color="#08202f"/></linearGradient>',
     '<radialGradient id="glow" cx="540" cy="820" r="760" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2f8fb0" stop-opacity=".55"/><stop offset=".5" stop-color="#1a6a8a" stop-opacity=".18"/><stop offset="1" stop-color="#1a6a8a" stop-opacity="0"/></radialGradient>',
     '<pattern id="grid" width="54" height="54" patternUnits="userSpaceOnUse"><path d="M54,0 L0,0 0,54" fill="none" stroke="#5fc8e8" stroke-width="1" opacity=".12"/></pattern>',
     '<radialGradient id="fade" cx="540" cy="860" r="900" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient><mask id="m"><rect width="1080" height="1920" fill="url(#fade)"/></mask>',
     '<filter id="b8"><feGaussianBlur stdDeviation="8"/></filter></defs>',
     f'<rect width="{W}" height="{H}" fill="url(#g)"/><rect width="{W}" height="{H}" fill="url(#glow)"/>',
     f'<rect width="{W}" height="{H}" fill="url(#grid)" mask="url(#m)"/>']
# scan rings behind the figure, a few soft particles
for r, op in [(420, .1), (520, .07), (640, .05)]:
    B.append(f'<ellipse cx="540" cy="820" rx="{r}" ry="{r*1.25:.0f}" fill="none" stroke="#7fdcff" stroke-width="2" opacity="{op}" stroke-dasharray="6 14"/>')
for _ in range(40):
    x, y, s = R.uniform(0, W), R.uniform(0, 1500), R.uniform(2, 6)
    B.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{s:.1f}" fill="#9fe6ff" opacity="{R.uniform(.08, .3):.2f}" filter="url(#b8)"/>' if s > 4 else f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{s/2:.1f}" fill="#bff0ff" opacity="{R.uniform(.15, .4):.2f}"/>')
B.append('</svg>')
open('bg.svg', 'w').write(''.join(B))
subprocess.run(['rsvg-convert', 'bg.svg', '-o', 'bg.png'], check=True)
# ---------------------------------------------------------------- the glass body
BODY = ('M540,186 C610,186 656,236 656,318 C656,392 628,446 592,470 L590,520 C640,540 720,548 784,580 C820,600 836,640 838,690'
        ' L872,1000 C882,1080 900,1160 912,1236 C918,1262 904,1272 892,1252 L860,1232 L846,1238 C826,1150 806,1060 790,960'
        ' L768,800 C760,880 744,960 736,1040 C752,1110 772,1180 776,1260 C780,1330 770,1390 760,1440 L320,1440'
        ' C310,1390 300,1330 304,1260 C308,1180 328,1110 344,1040 C336,960 320,880 312,800 L290,960 C274,1060 254,1150 234,1238'
        ' L220,1232 L188,1252 C176,1272 162,1262 168,1236 C180,1160 198,1080 208,1000 L242,690 C244,640 260,600 296,580'
        ' C360,548 440,540 490,520 L488,470 C452,446 424,392 424,318 C424,236 470,186 540,186Z')
F = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><defs>',
     '<linearGradient id="skin" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9fdcf0" stop-opacity=".34"/><stop offset=".5" stop-color="#d8f4ff" stop-opacity=".16"/><stop offset="1" stop-color="#9fdcf0" stop-opacity=".34"/></linearGradient>',
     '<linearGradient id="fadeb" x1="0" y1="1240" x2="0" y2="1440" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="fb"><rect width="1080" height="1920" fill="url(#fadeb)"/></mask>',
     '<filter id="glowf" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>',
     f'<clipPath id="cb"><path d="{BODY}"/></clipPath></defs><g mask="url(#fb)">']
F.append(f'<path d="{BODY}" fill="url(#skin)"/>')
F.append(f'<path d="{BODY}" fill="none" stroke="#8fe6ff" stroke-width="4" opacity=".8" filter="url(#glowf)"/>')
# skeleton, faint
SK = 'stroke="#e8fbff" fill="none" opacity=".22" stroke-linecap="round"'
F.append(f'<g clip-path="url(#cb)">')
F.append(f'<ellipse cx="540" cy="300" rx="96" ry="112" {SK} stroke-width="6"/>')  # skull
F.append(f'<path d="M478,366 C500,420 580,420 602,366 M486,320 C500,300 520,300 528,318 M552,318 C560,300 580,300 594,320" {SK} stroke-width="4"/>')
for i in range(7):  # neck vertebrae
    F.append(f'<rect x="528" y="{462 + i*14}" width="24" height="10" rx="4" fill="#e8fbff" opacity=".16"/>')
F.append(f'<path d="M532,566 C470,560 400,566 330,600 M548,566 C610,560 680,566 750,600" {SK} stroke-width="9"/>')  # collarbones
F.append(f'<path d="M540,580 L540,860" {SK} stroke-width="16"/>')  # sternum
for i in range(10):   # ribs
    y = 620 + i * 40; sp = 150 + 60 * math.sin(min(1, (i + 2) / 7) * math.pi / 2) - i * 4
    F.append(f'<path d="M540,{y - 10} C{540 - sp*.5:.0f},{y - 24} {540 - sp:.0f},{y + 10} {540 - sp + 10:.0f},{y + 70}" {SK} stroke-width="7"/>')
    F.append(f'<path d="M540,{y - 10} C{540 + sp*.5:.0f},{y - 24} {540 + sp:.0f},{y + 10} {540 + sp - 10:.0f},{y + 70}" {SK} stroke-width="7"/>')
for i in range(18):   # spine
    F.append(f'<rect x="526" y="{600 + i*36}" width="28" height="28" rx="6" fill="#e8fbff" opacity=".13"/>')
F.append(f'<path d="M380,1240 C360,1180 380,1130 440,1140 C490,1150 520,1200 540,1210 C560,1200 590,1150 640,1140 C700,1130 720,1180 700,1240 C680,1300 620,1340 540,1340 C460,1340 400,1300 380,1240Z" {SK} stroke-width="8"/>')  # pelvis
for side in (-1, 1):  # arm bones
    F.append(f'<path d="M{540 + side*250},{620} L{540 + side*290},{960} L{540 + side*334},{1230}" {SK} stroke-width="12"/>')
F.append('</g></g></svg>')
open('body.svg', 'w').write(''.join(F))
subprocess.run(['rsvg-convert', 'body.svg', '-o', 'body.png'], check=True)
print('figure ok')
