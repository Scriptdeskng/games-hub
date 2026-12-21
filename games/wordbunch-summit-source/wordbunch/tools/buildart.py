# Copies and tints the Word Bunch art: Hitapps sprites (sprites.zip), the asset kit (resources) and kit SVG shapes.
import os, sys, json, shutil, subprocess
import numpy as np
from PIL import Image
S = '/home/claude/g3/src/9c37a709-sprites/sprites'; R = '/mnt/user-data/uploads/resources'; P = '/home/claude/bunch/assets'
def load(f): return Image.open(f'{S}/{f}').convert('RGBA')
def tint(im, hexc, keep_white=0.0):
    a = np.array(im).astype(np.float32); c = np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
    lum = a[..., :3].mean(-1, keepdims=True) / 255
    a[..., :3] = c * lum + 255 * keep_white * (1 - lum) * 0  # multiply: white -> colour, shade stays shade
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
def save(im, path): im.save(f'{P}/{path}')
# --- tiles / panels / buttons: Hitapps' white rounded button (9-slice), tinted
tile = load('btn_white.png'); save(tile, 'ui/tile.png')
COLORS = dict(blue='#3d8dff', green='#35c25a', orange='#ff9a2a', pink='#ff5c8a', purple='#9a5cff', teal='#16b8b0',
              gold='#ffc21a', red='#ff5454', sel='#ffe27a', navy='#24407a', grey='#b8c4d6', sky='#e8f4ff')
for k, v in COLORS.items(): save(tint(tile, v), f'ui/tile_{k}.png')
for f, o in [('btn_common.png', 'ui/circle_blue.png'), ('btn_orange.png', 'ui/circle_orange.png'), ('btn_toggle.png', 'ui/circle_white.png'),
             ('btn_settings.png', 'icons/settings.png'), ('btn_back.png', 'icons/back.png'), ('btn_close.png', 'icons/close.png'),
             ('lent_red.png', 'ui/ribbon.png'), ('lent_completed.png', 'ui/laurel.png'), ('icon_heart2.png', 'icons/heart.png'),
             ('icon_lamp.png', 'icons/lamp.png'), ('icon_lamp_disabled.png', 'icons/lamp_off.png'), ('icon_shuffle.png', 'icons/shuffle.png'),
             ('tutorial_hand.png', 'icons/hand.png'),
             ('tutorial_hand_circle.png', 'fx/tap_ring.png'), ('icon_win.png', 'ui/win_art.png'), ('icon_win_back.png', 'ui/win_back.png'),
             ('icon_fail.png', 'ui/fail_art.png'), ('broken_heart_back.png', 'ui/heart_back.png'), ('broken_heart_l.png', 'ui/heart_l.png'),
             ('broken_heart_r.png', 'ui/heart_r.png'), ('broken_calendar_l.png', 'ui/cal_l.png'), ('broken_calendar_r.png', 'ui/cal_r.png'),
             ('icon_calendar.png', 'ui/calendar.png'), ('RaysFx.png', 'fx/rays.png'), ('Shine.png', 'fx/shine.png'), ('Shine2.png', 'fx/shine2.png'),
             ('fx_light2.png', 'fx/light.png'), ('fx_circle.png', 'fx/ring.png'), ('fx_blink.png', 'fx/blink.png'), ('StarsFx.png', 'fx/stars.png'),
             ('fx_brokenHeart.png', 'fx/heart_bit.png'), ('bubble_piece.png', 'fx/bubble_piece.png'), ('Spark.png', 'fx/spark.png'),
             ('icon_rateUs_star_1.png', 'icons/star.png'), ('icon_free_hint.png', 'ui/hint_art.png'), ('icon_shop.png', 'ui/shop_art.png'),
             ('icon_noMoreMoves.png', 'ui/nomoves_art.png'), ('icon_inApp_lamp2.png', 'ui/lamps_art.png')] + [(f'confetti_{i}.png', f'fx/confetti_{i}.png') for i in range(1, 7)]:
    shutil.copy(f'{S}/{f}', f'{P}/{o}')
save(tint(load('icon_rateUs_star_1.png'), '#c9d3e3'), 'icons/star_off.png')
save(tint(load('icon_shuffle.png'), '#3d8dff'), 'icons/shuffle.png')
save(tint(load('btn_delete.png'), '#3d8dff'), 'icons/trash.png')
save(tint(load('icon_heart2.png'), '#c9d3e3'), 'icons/heart_off.png')
# kit art: coin, gold star burst (Effect_8 is not staged; Effect_22/25 sparkles)
Image.open(f'{R}/assets/4/Coins/Coin_58.png').convert('RGBA').resize((160, 161), Image.LANCZOS).save(f'{P}/icons/coin.png')
for n in (22, 25, 65):  # kit glows on black -> alpha from brightness, for runtime flashes
    a = np.array(Image.open(f'{R}/assets/3/Effect_{n}.png').convert('RGB').resize((384, 384), Image.LANCZOS)).astype(np.float32)
    al = a.max(-1); rgb = np.clip(a / np.maximum(al[..., None], 1) * 255, 0, 255)
    Image.fromarray(np.dstack([rgb, al]).astype(np.uint8), 'RGBA').save(f'{P}/fx/glow_{n}.png')
# kit SVG shapes (resources/shapes/0: Audio Video Solid 3, 8, 13, 21; Settings Solid 16) -> white icons
SH = {
 'play': '<path d="M13,11l16,9L13,29Z"/>',
 'sound': '<path d="M28,20a8,8,0,0,0-2.65-5.94l-2,2.24a4.94,4.94,0,0,1,0,7.4l2,2.24A8,8,0,0,0,28,20Z"/><path d="M34,20A13,13,0,0,0,29.13,9.86l-2,2.24a10,10,0,0,1,0,15.8l2,2.24A13,13,0,0,0,34,20Z"/><path d="M6.67,26,17.41,37.63A1.58,1.58,0,0,0,20,36.4V3.6a1.58,1.58,0,0,0-2.59-1.23L6.67,14H0V26Z"/>',
 'sound_off': '<path d="M17.41,37.63A1.58,1.58,0,0,0,20,36.4V3.6a1.58,1.58,0,0,0-2.59-1.23L6.67,14H0V26H6.67Z"/><path d="M39.44,12.56a1.91,1.91,0,0,0-2.71,0L32,17.29l-4.73-4.73a1.91,1.91,0,0,0-2.71,2.71L29.29,20l-4.73,4.73a1.91,1.91,0,1,0,2.71,2.71L32,22.71l4.73,4.73a1.91,1.91,0,0,0,2.71-2.71L34.71,20l4.73-4.73A1.91,1.91,0,0,0,39.44,12.56Z"/>',
 'music': '<path d="M38,7a2,2,0,0,0-1.51-1.94l-20-5A2,2,0,0,0,14,2V23.88A9.4,9.4,0,0,0,10,23c-4.42,0-8,2.91-8,6.5S5.58,36,10,36s8-2.91,8-6.5a5.440,5.440,0,0,0-.62-2.5H18V4.56l16,4V27.880A9.4,9.4,0,0,0,30,27c-4.42,0-8,2.91-8,6.5S25.58,40,30,40s8-2.91,8-6.5c0-.17,0-.33,0-.5h0Z"/>',
 'shop': '<circle cx="32.5" cy="33.5" r="3.5"/><circle cx="16.5" cy="33.5" r="3.5"/><polygon points="10 3 9 3 8 3 0 3 0 5 8.48 5 14 28 15 28 16 28 35 28 35 26 15.52 26 14.8 23 36.9 23 40 10 11.68 10 10 3"/>',
}
SH['music_off'] = '<g opacity="0.45">' + SH['music'] + '</g><path d="M3 3 L37 37" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>'
import subprocess
for name, inner in SH.items():
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 44 44" width="160" height="160"><g fill="#fff">{inner}</g></svg>'
    open('/tmp/_i.svg', 'w').write(svg); subprocess.run(['rsvg-convert', '/tmp/_i.svg', '-o', f'{P}/icons/{name}.png'], check=True)
# category icons used by the levels
LV = json.load(open('/home/claude/bunch/data/levels.json'))
used = sorted({g['icon'] for l in LV for g in l['groups']})
for ic in used: shutil.copy(f'{S}/{ic}.png', f'{P}/cat/{ic}.png')
shutil.copy('/home/claude/work/bunch_logo.png', f'{P}/ui/logo.png')
print('art ok', len(used), 'category icons')
