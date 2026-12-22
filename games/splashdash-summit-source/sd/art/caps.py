# Splash Dash shop caps (cosmetic only) and a few extra game sprites.
#   head_cap_<id>.png / face_cap_<id>.png   the player's head with that cap (same 160x320 canvas as pool.py)
#   cap_<id>.png                            shop icon (160x150)
#   ic_stroke.png                           arm-stroke arrow for the tap pads
#   ripple.png, glint.png                   wake ring and water sparkle
import subprocess, math
def svg(name, w, h, body, defs=''):
    open(f'{name}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs>{defs}</defs>{body}</svg>')
    subprocess.run(['rsvg-convert', f'{name}.svg', '-o', f'{name}.png'], check=True)
NAVY = '#12305e'
SK, SKD = '#c98a5e', '#a86c44'
CAP_BACK = 'M52,66 C52,40 64,32 80,32 C96,32 108,40 108,66 C108,82 96,92 80,92 C64,92 52,82 52,66Z'      # cap seen from behind
CAP_FACE = 'M52,58 C52,36 64,30 80,30 C96,30 108,36 108,58 C98,52 62,52 52,58Z'                         # cap over a face-up head
def star(cx, cy, r):
    pts = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5; rr = r if k % 2 == 0 else r * .45
        pts.append(f'{cx + rr * math.cos(a):.1f},{cy + rr * math.sin(a):.1f}')
    return f'<path d="M{" L".join(pts)}Z" fill="#ffffff"/>'
# id: (name, price, base colour, pattern drawn inside the cap, shine)
CAPS = {
    'gold':    ('GOLD',    0,   '#ffd23a', ''),
    'flame':   ('FLAME',   80,  '#e8281e', '<path d="M40,96 C48,70 54,80 58,62 C62,76 66,70 70,50 C74,70 80,64 82,44 C86,66 92,70 96,56 C100,72 104,76 112,64 L120,100Z" fill="#ff9a1a"/>'
                                            '<path d="M44,98 C52,82 58,88 62,76 C66,86 72,82 76,68 C80,84 86,82 90,72 C94,86 100,86 108,80 L116,100Z" fill="#ffe04a"/>'),
    'stars':   ('STARS',   100, '#1a3a8a', star(66, 46, 7) + star(92, 50, 6) + star(78, 66, 7) + star(60, 74, 5) + star(98, 74, 5) + star(80, 38, 4)),
    'naija':   ('NAIJA',   120, '#ffffff', '<rect x="40" y="20" width="27" height="90" fill="#0a8a3a"/><rect x="93" y="20" width="27" height="90" fill="#0a8a3a"/>'),
    'zebra':   ('ZEBRA',   150, '#f4f4f4', ''.join(f'<path d="M{x},20 C{x+10},40 {x-6},60 {x+6},100" stroke="#1a1a1a" stroke-width="7" fill="none"/>' for x in (50, 64, 78, 92, 106))),
    'rainbow': ('RAINBOW', 180, '#ff4a4a', ''.join(f'<rect x="40" y="{30 + i * 11}" width="80" height="11" fill="{c}"/>' for i, c in enumerate(['#ff4a4a', '#ff9a2a', '#ffe04a', '#3ad07a', '#2a8ae8', '#8a4ae8']))),
    'chrome':  ('CHROME',  250, 'url(#chrome)', '<path d="M60,40 C70,34 84,34 94,40" stroke="#ffffff" stroke-width="6" fill="none" opacity=".9" stroke-linecap="round"/>'),
}
DEFS = ('<linearGradient id="chrome" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f8fc"/><stop offset=".45" stop-color="#9aa8b8"/>'
        '<stop offset=".55" stop-color="#5a6878"/><stop offset="1" stop-color="#dfe8f0"/></linearGradient>'
        f'<clipPath id="cb"><path d="{CAP_BACK}"/></clipPath><clipPath id="cf"><path d="{CAP_FACE}"/></clipPath>')
for cid, (name, price, base, pat) in CAPS.items():
    shine = '<path d="M56,48 C64,38 72,36 80,36" stroke="#ffffff" stroke-width="5" fill="none" opacity=".45" stroke-linecap="round"/>'
    H = (f'<ellipse cx="80" cy="64" rx="28" ry="30" fill="{SKD}"/><ellipse cx="53" cy="70" rx="5" ry="8" fill="{SK}"/><ellipse cx="107" cy="70" rx="5" ry="8" fill="{SK}"/>'
         f'<path d="{CAP_BACK}" fill="{base}"/><g clip-path="url(#cb)">{pat}</g>{shine}'
         f'<path d="{CAP_BACK}" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="2"/><path d="M52,74 C64,80 96,80 108,74" stroke="#1a1a24" stroke-width="5" fill="none"/>')
    svg(f'head_cap_{cid}', 160, 320, H, DEFS)
    F = (f'<ellipse cx="80" cy="66" rx="27" ry="30" fill="{SK}"/><path d="{CAP_FACE}" fill="{base}"/><g clip-path="url(#cf)">{pat}</g>'
         f'<path d="{CAP_FACE}" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="2"/>'
         f'<rect x="58" y="62" width="44" height="6" rx="3" fill="#1a1a24"/><ellipse cx="68" cy="66" rx="10" ry="8" fill="#1a2a4a"/><ellipse cx="92" cy="66" rx="10" ry="8" fill="#1a2a4a"/>'
         f'<ellipse cx="65" cy="63" rx="4" ry="2.5" fill="#9ae0ff"/><ellipse cx="89" cy="63" rx="4" ry="2.5" fill="#9ae0ff"/>'
         f'<path d="M74,80 C76,82 84,82 86,80" stroke="{SKD}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M72,88 C76,92 84,92 88,88" stroke="#8a3a2a" stroke-width="3" fill="none" stroke-linecap="round"/>')
    svg(f'face_cap_{cid}', 160, 320, F, DEFS)
    # shop icon: the cap big, with a navy outline
    svg(f'cap_{cid}', 160, 150,
        f'<g transform="translate(-48,-6) scale(1.6)"><path d="{CAP_BACK}" fill="{NAVY}" stroke="{NAVY}" stroke-width="7" transform="translate(0,3)"/>'
        f'<path d="{CAP_BACK}" fill="{NAVY}" stroke="{NAVY}" stroke-width="7"/><path d="{CAP_BACK}" fill="{base}"/><g clip-path="url(#cb)">{pat}</g>{shine}'
        f'<path d="M52,74 C64,80 96,80 108,74" stroke="#1a1a24" stroke-width="5" fill="none"/></g>', DEFS)
open('caps.json', 'w').write(__import__('json').dumps([{'id': k, 'name': v[0], 'price': v[1]} for k, v in CAPS.items()]))

# arm-stroke arrow (for the pads): a curved arrow sweeping back like an arm pull
def arrow(name, flip):
    g = (f'<path d="M30,112 C30,52 60,20 104,22 L104,6 L132,34 L104,62 L104,46 C74,46 56,70 56,112Z"/>')
    tf = 'transform="translate(160,0) scale(-1,1)"' if flip else ''
    svg(name, 160, 140, f'<g {tf}><g transform="translate(0,6)" fill="{NAVY}" stroke="{NAVY}" stroke-width="12" stroke-linejoin="round">{g}</g>'
        f'<g fill="{NAVY}" stroke="{NAVY}" stroke-width="12" stroke-linejoin="round">{g}</g><g fill="#ffffff">{g}</g></g>')
arrow('ic_stroke_l', False); arrow('ic_stroke_r', True)
svg('ripple', 200, 120, '<ellipse cx="100" cy="60" rx="92" ry="52" fill="none" stroke="#ffffff" stroke-width="6" opacity=".8"/>')
svg('glint', 60, 60, '<path d="M30,0 C32,22 38,28 60,30 C38,32 32,38 30,60 C28,38 22,32 0,30 C22,28 28,22 30,0Z" fill="#ffffff"/>')
print('caps ok')
