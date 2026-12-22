# Doc Check: the clinic room background (1080x1920), the flat UI kit (buttons, panels, clipboard, speech bubble,
# result badges), advice icons, and UI icons, all in the same flat modern style.
import subprocess, math
def svg(name, w, h, body, defs=''):
    open(f'{name}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs>{defs}</defs>{body}</svg>')
    subprocess.run(['rsvg-convert', f'{name}.svg', '-o', f'{name}.png'], check=True)
# ---------------------------------------------------------------- room
W, H = 1080, 1920
S = []
S.append('<rect width="1080" height="1920" fill="#d8efe9"/>')
S.append('<rect y="0" width="1080" height="70" fill="#c6e6de"/>')                                  # cornice
S.append('<rect y="1060" width="1080" height="860" fill="#f1dcc0"/>')                               # floor
for x in range(-200, 1300, 120):
    S.append(f'<path d="M{x},1060 L{x - 260},1920" stroke="#e5ccaa" stroke-width="4"/>')
S.append('<rect y="1040" width="1080" height="28" fill="#b9ddd3"/>')                                # skirting
S.append('<rect y="560" width="1080" height="10" fill="#c6e6de"/>')                                 # dado rail
S.append('<rect y="570" width="1080" height="470" fill="#cde9e2"/>')
# window with blinds and a city/palm view
S.append('<rect x="60" y="150" width="300" height="340" rx="14" fill="#ffffff"/><rect x="76" y="166" width="268" height="308" rx="8" fill="#9fdcf2"/>')
S.append('<circle cx="290" cy="230" r="34" fill="#fff4c0"/><path d="M76,400 L130,330 L180,380 L240,300 L344,420 L344,474 L76,474Z" fill="#7fc8a8"/>')
S.append('<path d="M120,474 C118,420 128,380 140,360" stroke="#5a8a5a" stroke-width="7" fill="none"/>' + ''.join(f'<path d="M140,360 q{dx},{dy} {dx*2},{dy*1.6}" stroke="#4aa86a" stroke-width="9" fill="none" stroke-linecap="round"/>' for dx, dy in [(-24, 6), (24, 4), (-14, -12), (16, -14)]))
for y in range(176, 300, 18):
    S.append(f'<rect x="76" y="{y}" width="268" height="10" fill="#ffffff" opacity=".85"/>')
S.append('<rect x="60" y="490" width="300" height="16" rx="6" fill="#e9f4f1"/>')
# eye chart and a clock
S.append('<rect x="760" y="140" width="220" height="300" rx="10" fill="#ffffff"/>')
for i, (t, s) in enumerate([('E', 60), ('F P', 40), ('T O Z', 30), ('L P E D', 22), ('P E C F D', 16)]):
    S.append(f'<text x="870" y="{210 + i*48 - (4-i)*4}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="{s}" fill="#2a3a4a">{t}</text>')
S.append('<circle cx="560" cy="200" r="66" fill="#ffffff"/><circle cx="560" cy="200" r="58" fill="#f6fbfa"/><path d="M560,200 L560,160 M560,200 L590,212" stroke="#2a3a4a" stroke-width="7" stroke-linecap="round"/>')
S.append(''.join(f'<circle cx="{560 + 48*math.sin(a*math.pi/6):.0f}" cy="{200 - 48*math.cos(a*math.pi/6):.0f}" r="4" fill="#9ab"/>' for a in range(12)))
# shelf with jars and a plant
S.append('<rect x="720" y="560" width="300" height="16" rx="6" fill="#ffffff"/>')
for x, h, c in [(740, 70, '#f9a88a'), (790, 90, '#8ad0f0'), (850, 60, '#ffd86a'), (900, 80, '#b8e0a0')]:
    S.append(f'<rect x="{x}" y="{560-h}" width="44" height="{h}" rx="10" fill="{c}"/><rect x="{x-2}" y="{560-h-12}" width="48" height="16" rx="6" fill="#ffffff"/>')
S.append('<path d="M960,560 L1000,560 L994,500 L966,500Z" fill="#f08a5a"/>' + ''.join(f'<path d="M980,500 q{dx},{dy} {dx*1.6},{dy*1.8}" stroke="#3aa86a" stroke-width="12" fill="none" stroke-linecap="round"/>' for dx, dy in [(-20, -30), (20, -34), (-4, -44), (-30, -10), (30, -12)]))
# the exam bed behind the patient: mattress, paper roll, frame
S.append('<rect x="200" y="880" width="680" height="110" rx="26" fill="#4fb8b0"/><rect x="200" y="880" width="680" height="34" rx="17" fill="#6fd0c6"/>')
S.append('<rect x="340" y="876" width="400" height="120" fill="#ffffff" opacity=".7"/>')
S.append('<rect x="230" y="990" width="20" height="120" rx="8" fill="#9aa8b0"/><rect x="830" y="990" width="20" height="120" rx="8" fill="#9aa8b0"/><rect x="230" y="1050" width="620" height="16" rx="8" fill="#b8c4ca"/>')
S.append('<ellipse cx="540" cy="1130" rx="380" ry="34" fill="#c9b08e" opacity=".5"/>')
# a doctor's desk corner in front (bottom right): lamp-free, simple
svg('room', W, H, ''.join(S))
# ---------------------------------------------------------------- UI kit: pills (9-slice friendly), circles, panels
def pill(name, top, bot, w=220, h=120):
    r = h * .42
    body = (f'<rect x="4" y="14" width="{w-8}" height="{h-18}" rx="{r}" fill="{bot}"/>'
            f'<rect x="4" y="4" width="{w-8}" height="{h-20}" rx="{r}" fill="{top}"/>'
            f'<rect x="{r*.6:.0f}" y="12" width="{w - r*1.2:.0f}" height="{h*.2:.0f}" rx="{h*.1:.0f}" fill="#ffffff" opacity=".28"/>')
    svg(name, w, h, body)
for n, t, b in [('teal', '#22b3a6', '#16857c'), ('coral', '#ff7a5c', '#d0503a'), ('yellow', '#ffc83d', '#d49a12'), ('white', '#ffffff', '#c8d6dc'), ('grey', '#b8c4ca', '#8a979e'), ('blue', '#3d8dff', '#1e62c8'), ('green', '#3ec46d', '#24904a'), ('red', '#f0505a', '#b42a34')]:
    pill(f'btn_{n}', t, b)
    svg(f'circle_{n}', 140, 150, f'<circle cx="70" cy="80" r="64" fill="{b}"/><circle cx="70" cy="70" r="64" fill="{t}"/><ellipse cx="70" cy="34" rx="34" ry="12" fill="#fff" opacity=".28"/>')
svg('card', 120, 120, '<rect x="2" y="10" width="116" height="108" rx="30" fill="#000" opacity=".12"/><rect x="2" y="2" width="116" height="110" rx="30" fill="#ffffff"/>')
svg('panel_dark', 120, 120, '<rect x="2" y="10" width="116" height="108" rx="30" fill="#000" opacity=".15"/><rect x="2" y="2" width="116" height="110" rx="30" fill="#1f4a5a"/>')
svg('bubble', 220, 160, '<path d="M30,4 L190,4 C206,4 216,14 216,30 L216,110 C216,126 206,134 190,134 L70,134 L36,158 L44,134 L30,134 C14,134 4,126 4,110 L4,30 C4,14 14,4 30,4Z" fill="#ffffff"/>')
# clipboard for the diagnosis card
svg('clipboard', 240, 300, '<rect x="6" y="20" width="228" height="276" rx="26" fill="#c4875a"/><rect x="6" y="20" width="228" height="268" rx="26" fill="#d9995f"/>'
    '<rect x="24" y="44" width="192" height="236" rx="14" fill="#ffffff"/><rect x="80" y="4" width="80" height="46" rx="14" fill="#8a9aa4"/><rect x="92" y="14" width="56" height="18" rx="9" fill="#5e6e78"/>')
# result badges
svg('ok', 200, 200, '<circle cx="100" cy="106" r="92" fill="#24904a"/><circle cx="100" cy="96" r="92" fill="#3ec46d"/><path d="M58,98 L88,128 L144,70" stroke="#fff" stroke-width="22" fill="none" stroke-linecap="round" stroke-linejoin="round"/>')
svg('no', 200, 200, '<circle cx="100" cy="106" r="92" fill="#b42a34"/><circle cx="100" cy="96" r="92" fill="#f0505a"/><path d="M66,62 L134,130 M134,62 L66,130" stroke="#fff" stroke-width="22" stroke-linecap="round"/>')
# ---------------------------------------------------------------- icons: advice and UI (flat, 128px)
I = {
 'rest':    '<rect x="14" y="70" width="100" height="26" rx="8" fill="#5a8ad8"/><rect x="14" y="52" width="34" height="22" rx="8" fill="#ffffff"/><rect x="44" y="56" width="70" height="18" rx="8" fill="#8ab4f0"/><rect x="14" y="96" width="8" height="18" fill="#3a5a98"/><rect x="106" y="96" width="8" height="18" fill="#3a5a98"/><text x="86" y="42" font-family="Arial" font-weight="700" font-size="26" fill="#5a8ad8">z</text><text x="100" y="26" font-family="Arial" font-weight="700" font-size="20" fill="#5a8ad8">z</text>',
 'water':   '<path d="M34,20 L94,20 L86,112 C86,118 80,120 74,120 L54,120 C48,120 42,118 42,112Z" fill="#d8f0ff"/><path d="M38,56 L90,56 L86,112 C86,118 80,120 74,120 L54,120 C48,120 42,118 42,112Z" fill="#3ab0f0"/><ellipse cx="64" cy="56" rx="26" ry="6" fill="#8ad8ff"/>',
 'doctor':  '<path d="M40,16 L40,56 C40,80 88,80 88,56 L88,16" stroke="#3a4a5a" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M64,76 L64,96 C64,116 100,116 100,96 L100,82" stroke="#3a4a5a" stroke-width="9" fill="none"/><circle cx="100" cy="74" r="14" fill="#22b3a6"/><circle cx="100" cy="74" r="6" fill="#ffffff"/>',
 'wash':    '<path d="M30,70 C30,50 50,44 64,52 L98,40 C108,38 112,50 102,54 L76,64 L104,64 C114,64 114,78 104,78 L78,78 L96,82 C106,84 104,96 94,96 L56,96 C40,96 30,86 30,70Z" fill="#e8b08a"/><circle cx="96" cy="22" r="10" fill="#8ad8ff"/><circle cx="74" cy="16" r="7" fill="#8ad8ff"/><circle cx="110" cy="40" r="6" fill="#8ad8ff"/>',
 'ice':     '<rect x="22" y="40" width="54" height="54" rx="10" fill="#bfe8ff" transform="rotate(-12 49 67)"/><rect x="56" y="54" width="50" height="50" rx="10" fill="#8ad4f8" transform="rotate(10 81 79)"/><path d="M30,48 L46,44" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
 'shade':   '<path d="M14,62 C14,30 40,14 64,14 C88,14 114,30 114,62 Z" fill="#ff7a5c"/><path d="M14,62 C24,54 34,54 44,62 C54,54 74,54 84,62 C94,54 104,54 114,62" fill="#d0503a"/><path d="M64,14 L64,110 C64,120 52,120 52,110" stroke="#5a4a3a" stroke-width="7" fill="none" stroke-linecap="round"/>',
 'eat':     '<ellipse cx="64" cy="84" rx="52" ry="20" fill="#ffffff"/><ellipse cx="64" cy="78" rx="38" ry="12" fill="#f4c070"/><circle cx="50" cy="72" r="10" fill="#e8504a"/><circle cx="76" cy="70" r="12" fill="#3ec46d"/><path d="M20,30 L20,60 M108,30 L108,60" stroke="#8a9aa4" stroke-width="7" stroke-linecap="round"/>',
 'sleep':   '<path d="M84,16 C58,22 42,46 46,72 C50,98 76,116 104,108 C80,124 40,112 28,82 C16,52 40,18 84,16Z" fill="#ffc83d"/><circle cx="96" cy="44" r="5" fill="#ffc83d"/><circle cx="108" cy="70" r="4" fill="#ffc83d"/>',
 'dentist': '<path d="M30,30 C30,14 50,12 64,20 C78,12 98,14 98,30 C98,56 90,64 86,96 C84,114 74,116 70,100 L64,78 L58,100 C54,116 44,114 42,96 C38,64 30,56 30,30Z" fill="#ffffff" stroke="#c8d6dc" stroke-width="5"/>',
 'firstaid': '<rect x="14" y="30" width="100" height="80" rx="16" fill="#f0505a"/><rect x="46" y="18" width="36" height="16" rx="6" fill="#b42a34"/><path d="M64,48 L64,92 M42,70 L86,70" stroke="#fff" stroke-width="14" stroke-linecap="round"/>',
 # UI icons (white glyphs)
 'gear':    ''.join(f'<rect x="56" y="10" width="16" height="26" rx="5" fill="#fff" transform="rotate({a} 64 64)"/>' for a in range(0, 360, 45)) + '<circle cx="64" cy="64" r="34" fill="#fff"/><circle cx="64" cy="64" r="14" fill="#22b3a6"/>',
 'sound':   '<path d="M20,48 L44,48 L72,24 L72,104 L44,80 L20,80Z" fill="#fff"/><path d="M86,44 C96,54 96,74 86,84 M98,32 C116,50 116,78 98,96" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round"/>',
 'sound_off': '<path d="M20,48 L44,48 L72,24 L72,104 L44,80 L20,80Z" fill="#fff"/><path d="M88,48 L116,80 M116,48 L88,80" stroke="#fff" stroke-width="10" stroke-linecap="round"/>',
 'music':   '<path d="M48,30 L104,16 L104,84" stroke="#fff" stroke-width="10" fill="none" stroke-linejoin="round"/><path d="M48,30 L48,98" stroke="#fff" stroke-width="10"/><ellipse cx="36" cy="100" rx="18" ry="14" fill="#fff"/><ellipse cx="92" cy="86" rx="18" ry="14" fill="#fff"/>',
 'music_off': '<path d="M48,30 L104,16 L104,84" stroke="#fff" stroke-width="10" fill="none" stroke-linejoin="round"/><path d="M48,30 L48,98" stroke="#fff" stroke-width="10"/><ellipse cx="36" cy="100" rx="18" ry="14" fill="#fff"/><ellipse cx="92" cy="86" rx="18" ry="14" fill="#fff"/><path d="M16,16 L112,112" stroke="#f0505a" stroke-width="12" stroke-linecap="round"/>',
 'back':    '<path d="M80,20 L36,64 L80,108" stroke="#fff" stroke-width="18" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
 'help':    '<path d="M42,44 C42,24 86,20 86,46 C86,62 64,62 64,82" stroke="#fff" stroke-width="14" fill="none" stroke-linecap="round"/><circle cx="64" cy="106" r="9" fill="#fff"/>',
 'shop':    '<path d="M20,40 L108,40 L98,104 C97,110 92,114 86,114 L42,114 C36,114 31,110 30,104Z" fill="#fff"/><path d="M44,40 C44,18 84,18 84,40" stroke="#fff" stroke-width="9" fill="none"/>',
 'play':    '<path d="M40,22 L108,64 L40,106Z" fill="#fff" stroke="#fff" stroke-width="10" stroke-linejoin="round"/>',
 'heart':   '<path d="M64,112 C30,88 10,66 10,42 C10,22 26,10 42,10 C54,10 60,18 64,26 C68,18 74,10 86,10 C102,10 118,22 118,42 C118,66 98,88 64,112Z" fill="#f0505a"/><ellipse cx="38" cy="36" rx="12" ry="8" fill="#fff" opacity=".45"/>',
 'heart_empty': '<path d="M64,112 C30,88 10,66 10,42 C10,22 26,10 42,10 C54,10 60,18 64,26 C68,18 74,10 86,10 C102,10 118,22 118,42 C118,66 98,88 64,112Z" fill="#c8d6dc"/>',
 'coin':    '<circle cx="64" cy="68" r="54" fill="#d49a12"/><circle cx="64" cy="62" r="54" fill="#ffc83d"/><circle cx="64" cy="62" r="38" fill="#ffd86a"/><path d="M64,36 L64,88 M50,50 C50,40 78,40 78,52 C78,64 50,60 50,72 C50,84 78,84 78,74" stroke="#d49a12" stroke-width="8" fill="none" stroke-linecap="round"/>',
 'star':    '<path d="M64,10 L80,46 L118,48 L88,72 L98,110 L64,88 L30,110 L40,72 L10,48 L48,46Z" fill="#ffc83d" stroke="#d49a12" stroke-width="5" stroke-linejoin="round"/>',
 'star_off':'<path d="M64,10 L80,46 L118,48 L88,72 L98,110 L64,88 L30,110 L40,72 L10,48 L48,46Z" fill="#c8d6dc" stroke="#9aa8b0" stroke-width="5" stroke-linejoin="round"/>',
 'fifty':   '<text x="64" y="82" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="46" fill="#fff">50:50</text>',
 'steth':   '<path d="M40,16 L40,56 C40,80 88,80 88,56 L88,16" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M64,76 L64,96 C64,116 100,116 100,96 L100,82" stroke="#fff" stroke-width="10" fill="none"/><circle cx="100" cy="72" r="14" fill="#fff"/>',
}
for k, v in I.items():
    svg(f'ic_{k}', 128, 128, v)
print('clinic ok')
