# Penalty Goals UI kit: "stadium scoreboard" style.
#   Dark LED scoreboard boards with a brushed-steel frame and corner rivets, light steel cards for popups,
#   signage buttons (steel frame, coloured face, glass band on top), round steel-ring buttons, and icons
#   drawn as white signage glyphs with a dark rim. Rendered with rsvg-convert; open the SVGs in Inkscape.
#
#   sb_btn_<c>.png    240x130  slice [50,50,56,50]       sb_round_<c>.png  150x160
#   sb_board.png      140x140  slice [46,46,50,46]       sb_card.png       140x140  slice [46,46,50,46]
#   icons keep their old file names and proportions (assets/icons/*.png)
import subprocess, os
OUT_UI = '../../assets/ui'; OUT_IC = '../../assets/icons'
RIM = '#0b0f16'
def svg(path, w, h, body, defs='', vb=None):
    name = os.path.basename(path)
    open(f'{name}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="{vb or f"0 0 {w} {h}"}"><defs>{defs}</defs>{body}</svg>')
    subprocess.run(['rsvg-convert', f'{name}.svg', '-o', path], check=True)
def shade(c, k):
    c = c.lstrip('#'); r, g, b = (int(c[i:i+2], 16) for i in (0, 2, 4))
    f = (lambda v: v * k) if k < 1 else (lambda v: v + (255 - v) * (k - 1))
    return '#%02x%02x%02x' % tuple(max(0, min(255, round(f(v)))) for v in (r, g, b))
STEEL = ('<linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f7fa"/><stop offset=".45" stop-color="#b9c3cf"/>'
         '<stop offset=".55" stop-color="#97a3b2"/><stop offset="1" stop-color="#d6dde5"/></linearGradient>')
def rivets(w, h, inset, r=4.5):
    return ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#6a7686"/><circle cx="{x-1.2}" cy="{y-1.2}" r="{r*.45}" fill="#f4f7fa"/>'
                   for x in (inset, w - inset) for y in (inset, h - inset))

# ---------------------------------------------------------------- buttons
COL = {'green': '#2fb24a', 'amber': '#ffb21a', 'red': '#e8333a', 'blue': '#2a6ee0', 'white': '#ffffff', 'steel': '#8d99a8', 'purple': '#7a4ae0', 'sky': '#28b6e8'}
for n, c in COL.items():
    w, h, R = 240, 130, 26
    face = c if n != 'white' else '#f2f5f8'
    body = (f'<rect x="3" y="9" width="{w-6}" height="{h-12}" rx="{R}" fill="{RIM}"/>'                                   # drop
            f'<rect x="3" y="3" width="{w-6}" height="{h-12}" rx="{R}" fill="{RIM}"/>'
            f'<rect x="8" y="8" width="{w-16}" height="{h-22}" rx="{R-5}" fill="url(#steel)"/>'                            # steel frame
            f'<rect x="15" y="15" width="{w-30}" height="{h-36}" rx="{R-11}" fill="{shade(face, .7)}"/>'                   # lip
            f'<rect x="15" y="15" width="{w-30}" height="{h-42}" rx="{R-11}" fill="{face}"/>'
            f'<path d="M{15+R-11},15 H{w-15-(R-11)} A{R-11},{R-11} 0 0 1 {w-15},{15+R-11} V{15+(h-42)*.44} H15 V{15+R-11} A{R-11},{R-11} 0 0 1 {15+R-11},15Z" fill="#ffffff" opacity="{.18 if n != "white" else .0}"/>'
            f'<rect x="15" y="15" width="{w-30}" height="{h-42}" rx="{R-11}" fill="none" stroke="{RIM}" stroke-opacity=".35" stroke-width="2"/>')
    svg(f'{OUT_UI}/sb_btn_{n}.png', w, h, body, STEEL)
    w, h = 150, 160
    svg(f'{OUT_UI}/sb_round_{n}.png', w, h,
        f'<circle cx="75" cy="84" r="71" fill="{RIM}"/><circle cx="75" cy="77" r="71" fill="{RIM}"/><circle cx="75" cy="77" r="65" fill="url(#steel)"/>'
        f'<circle cx="75" cy="77" r="55" fill="{shade(face, .7)}"/><circle cx="75" cy="73" r="55" fill="{face}"/>'
        f'<path d="M24,66 A52,52 0 0 1 126,66 Z" fill="#ffffff" opacity="{.18 if n != "white" else 0}"/>'
        f'<circle cx="75" cy="73" r="55" fill="none" stroke="{RIM}" stroke-opacity=".35" stroke-width="2"/>', STEEL)

# ---------------------------------------------------------------- boards (dark LED scoreboard) and cards (light steel)
w = h = 140
svg(f'{OUT_UI}/sb_board.png', w, h,
    f'<rect x="3" y="7" width="{w-6}" height="{h-8}" rx="22" fill="{RIM}"/><rect x="3" y="3" width="{w-6}" height="{h-8}" rx="22" fill="{RIM}"/>'
    f'<rect x="8" y="8" width="{w-16}" height="{h-18}" rx="17" fill="url(#steel)"/>'
    f'<rect x="17" y="17" width="{w-34}" height="{h-36}" rx="9" fill="#0f141c"/>'
    f'<rect x="17" y="17" width="{w-34}" height="{(h-36)/2}" rx="9" fill="#ffffff" opacity=".05"/>'
    f'<rect x="22" y="22" width="{w-44}" height="{h-46}" rx="6" fill="none" stroke="#ffb21a" stroke-opacity=".28" stroke-width="2"/>'
    + rivets(w, h - 2, 12.5, 3), STEEL)
svg(f'{OUT_UI}/sb_card.png', w, h,
    f'<rect x="3" y="7" width="{w-6}" height="{h-8}" rx="26" fill="{RIM}"/><rect x="3" y="3" width="{w-6}" height="{h-8}" rx="26" fill="{RIM}"/>'
    f'<rect x="8" y="8" width="{w-16}" height="{h-18}" rx="21" fill="url(#steel)"/>'
    f'<rect x="18" y="18" width="{w-36}" height="{h-38}" rx="12" fill="#c9d2dc"/><rect x="18" y="18" width="{w-36}" height="{h-42}" rx="12" fill="#f4f7fa"/>'
    + rivets(w, h - 2, 13, 3.2), STEEL)

# ---------------------------------------------------------------- icons: white signage glyph, dark rim; old names and proportions
OLD = {'back': (48, 65), 'coin': (76, 83), 'hand': (220, 224), 'heart': (128, 128), 'heart_empty': (128, 128), 'home': (64, 73),
       'ic_help': (128, 128), 'ic_hint': (128, 128), 'ic_music': (128, 128), 'ic_music_off': (128, 128), 'ic_setting': (128, 128),
       'ic_sound': (128, 128), 'ic_sound_off': (128, 128), 'lock': (104, 156), 'next': (49, 91), 'pause': (52, 69), 'play': (49, 71),
       'shop': (131, 132), 'star': (199, 200), 'star_off': (199, 200), 'tap': (324, 326), 'timer': (61, 70), 'trophy': (96, 81)}
def icon(name, glyph, fill='#ffffff', box=(0, 0, 128, 128), extra=''):
    ow, oh = OLD[name]; k = 2 if max(ow, oh) < 200 else 1
    x, y, bw, bh = box
    body = (f'<g transform="translate(0,6)" fill="{RIM}" stroke="{RIM}" stroke-width="14" stroke-linejoin="round">{glyph}</g>'
            f'<g fill="{RIM}" stroke="{RIM}" stroke-width="14" stroke-linejoin="round">{glyph}</g><g fill="{fill}">{glyph}</g>{extra}')
    # pad the viewBox to the old proportions so the icon sits where the old one did
    ar = ow / oh
    if ar < bw / bh: nh = bw / ar; vb = f'{x} {y - (nh - bh) / 2} {bw} {nh}'
    else: nw = bh * ar; vb = f'{x - (nw - bw) / 2} {y} {nw} {bh}'
    svg(f'{OUT_IC}/{name}.png', ow * k, oh * k, body, vb=vb)
B = (-10, -10, 148, 148)
def gear():
    p = ''.join(f'<rect x="56" y="12" width="16" height="24" rx="4" transform="rotate({a} 64 64)"/>' for a in range(0, 360, 45))
    return p + '<path d="M64,28 A36,36 0 1 1 63.9,28Z M64,50 A14,14 0 1 0 64.1,50Z" fill-rule="evenodd"/>'
icon('ic_setting', gear(), box=B)
spk = '<path d="M20,50 L42,50 L68,26 L68,102 L42,78 L20,78Z"/>'
icon('ic_sound', spk + '<path d="M80,44 C90,54 90,74 80,84 L86,90 C100,76 100,52 86,38Z"/><path d="M92,30 C110,48 110,80 92,98 L98,104 C120,82 120,46 98,24Z"/>', box=B)
icon('ic_sound_off', spk + '<path d="M78,52 L86,44 L98,56 L110,44 L118,52 L106,64 L118,76 L110,84 L98,72 L86,84 L78,76 L90,64Z"/>', box=B)
note = '<path d="M46,24 L104,14 L104,84 A16,13 0 1 1 92,72 L92,36 L58,42 L58,94 A16,13 0 1 1 46,82Z"/>'
icon('ic_music', note, box=B)
icon('ic_music_off', note + '<path d="M20,28 L28,20 L110,102 L102,110Z"/>', box=B)
icon('ic_help', '<path d="M40,42 C40,22 56,14 66,14 C84,14 96,26 96,42 C96,58 80,64 76,72 L76,80 L56,80 L56,68 C56,54 76,50 76,42 C76,36 72,32 66,32 C60,32 58,36 58,42Z"/><circle cx="66" cy="100" r="12"/>', box=B)
icon('ic_hint', '<path d="M64,10 C88,10 104,28 104,50 C104,66 94,74 88,84 L88,92 L40,92 L40,84 C34,74 24,66 24,50 C24,28 40,10 64,10Z"/><rect x="44" y="98" width="40" height="10" rx="4"/><rect x="50" y="112" width="28" height="8" rx="4"/>', fill='#ffd23a', box=B)
icon('back', '<path d="M78,18 L92,32 L60,64 L92,96 L78,110 L32,64Z"/>', box=(14, 4, 96, 120))
icon('next', '<path d="M50,18 L36,32 L68,64 L36,96 L50,110 L96,64Z"/>', box=(22, 4, 84, 120))
icon('play', '<path d="M38,20 C38,14 44,11 50,14 L106,56 C112,60 112,68 106,72 L50,114 C44,117 38,114 38,108Z"/>', box=(24, 2, 98, 124))
icon('pause', '<rect x="30" y="20" width="26" height="88" rx="6"/><rect x="72" y="20" width="26" height="88" rx="6"/>', box=(16, 6, 96, 116))
icon('home', '<path d="M64,14 L116,60 L102,60 L102,112 L76,112 L76,80 L52,80 L52,112 L26,112 L26,60 L12,60Z"/>', box=(2, 2, 124, 124))
icon('shop', '<path d="M22,44 L106,44 L98,112 L30,112Z"/><path d="M44,48 L44,36 C44,20 54,14 64,14 C74,14 84,20 84,36 L84,48 L74,48 L74,36 C74,28 70,24 64,24 C58,24 54,28 54,36 L54,48Z"/>', fill='#ffb21a', box=B)
heart = '<path d="M64,110 C30,86 12,66 12,44 C12,26 26,14 42,14 C52,14 60,20 64,28 C68,20 76,14 86,14 C102,14 116,26 116,44 C116,66 98,86 64,110Z"/>'
icon('heart', heart, fill='#e8333a', box=B); icon('heart_empty', heart, fill='#4a5566', box=B)
star = '<path d="M64,8 L80,44 L118,48 L90,74 L98,112 L64,92 L30,112 L38,74 L10,48 L48,44Z"/>'
icon('star', star, fill='#ffc21a', box=B, extra='<path d="M64,22 L75,46 L64,40Z" fill="#fff7c0" opacity=".8"/>'); icon('star_off', star, fill='#3a4454', box=B)
icon('lock', '<path d="M30,56 L98,56 L98,118 L30,118Z"/><path d="M42,58 L42,40 C42,24 52,14 64,14 C76,14 86,24 86,40 L86,58 L74,58 L74,40 C74,32 70,26 64,26 C58,26 54,32 54,40 L54,58Z"/>', box=(20, 4, 88, 124))
icon('timer', '<circle cx="64" cy="72" r="46"/><rect x="54" y="10" width="20" height="16" rx="4"/>', box=(8, 4, 112, 124),
     extra=f'<path d="M64,72 L64,44 M64,72 L84,82" stroke="{RIM}" stroke-width="9" stroke-linecap="round"/><circle cx="64" cy="72" r="7" fill="{RIM}"/>')
icon('trophy', '<path d="M38,16 L90,16 L90,52 C90,70 78,80 64,80 C50,80 38,70 38,52Z"/><path d="M38,24 L18,24 C18,46 28,56 40,56 L40,48 C32,48 28,40 28,32 L38,32Z"/><path d="M90,24 L110,24 C110,46 100,56 88,56 L88,48 C96,48 100,40 100,32 L90,32Z"/><rect x="56" y="78" width="16" height="18"/><rect x="38" y="96" width="52" height="16" rx="4"/>', fill='#ffc21a', box=(4, 6, 120, 110))
glove = ('<path d="M34,118 C26,104 22,88 22,72 L22,48 C22,40 34,40 34,48 L34,64 L38,64 L38,22 C38,12 52,12 52,22 L52,58 L56,58 L56,14 C56,4 70,4 70,14 L70,58 L74,58 L74,20 C74,10 88,10 88,20 L88,62 L92,62 L92,38 C92,28 106,28 106,38 L106,82 C106,100 98,114 84,120Z"/>')
icon('hand', glove, fill='#ffffff', box=B, extra='<rect x="34" y="96" width="62" height="14" rx="5" fill="#2fb24a"/>')
icon('tap', glove, fill='#ffffff', box=(-30, -30, 188, 188), extra='<circle cx="63" cy="14" r="26" fill="none" stroke="#ffffff" stroke-width="5" opacity=".7"/>')
# coin: gold with a football star
svg(f'{OUT_IC}/coin.png', 152, 166,
    f'<circle cx="64" cy="72" r="56" fill="{RIM}"/><circle cx="64" cy="64" r="56" fill="{RIM}"/><circle cx="64" cy="64" r="49" fill="#d48a00"/><circle cx="64" cy="60" r="47" fill="#ffc21a"/>'
    f'<circle cx="64" cy="60" r="36" fill="none" stroke="#fff0a8" stroke-width="5" opacity=".75"/>'
    f'<path d="M64,34 L71,52 L90,53 L75,65 L80,84 L64,73 L48,84 L53,65 L38,53 L57,52Z" fill="#c07a00"/>', vb='-4 -4 136 148')
print('stadium ui ok')
