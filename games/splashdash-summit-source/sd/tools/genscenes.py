# Writes Splash Dash's scenes. Menu, win, fail and settings start from the asset kit's UI layout presets
# (resources/templates/UI Portrait: Game Menu, Level Complete Ver. 2, Game Over Ver. 1, Settings) and are written to
# scenes-preset/. Then: node <summit>/tools/bake-presets.mjs <this project>  -> scenes/ (runs on any Summit).
import json, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'scenes-preset'); os.makedirs(OUT, exist_ok=True)
SL = {'card': [40, 40, 48, 40], 'panel': [40, 40, 48, 40], 'pad': [44, 44, 52, 44]}   # 9-slices of the pool UI kit (art/pool.py)
def nine(id, src, x, y, w, h, k=1.0, **o):
    s = SL[src]; return dict(type='nine', id=id, src=f'assets/ui/{src}.png', slice=s, border=[round(v * k) for v in s], x=x, y=y, w=w, h=h, **o)
def spr(id, src, x, y, w, h, **o): return dict(type='sprite', id=id, src=src, x=x, y=y, w=w, h=h, **o)
def txt(id, t, x, y, w, h, style, **o): return dict(type='text', id=id, text=t, x=x, y=y, w=w, h=h, textStyle=style, **o)
def btn(id, skin, x, y, w, h, call, label=None, icon=None, **o):
    d = dict(type='button', id=id, skin=skin, x=x, y=y, w=w, h=h, onTap='close' if call == 'close' else 'call:' + call, **o)
    if label is not None: d['label'] = label if isinstance(label, dict) else {'text': label}
    if icon: d['icon'] = icon
    return d
def grp(id, x, y, w, h, children=(), **o): return dict(type='group', id=id, x=x, y=y, w=w, h=h, children=list(children), **o)
def bgfull(src): return spr('bg', src, 0, 0, None, None, fit='cover', anchor='stretch', style={'width': '100%', 'height': '100%'})
def coinPill(id, x, y): return nine(id, 'panel', x, y, 290, 104, 0.8, children=[
    spr('coinIcon', 'assets/icons/ic_coin.png', -14, -4, 112, 112), txt('coinText', '{{coins}}', 92, 12, 176, 80, 'hud', align='center')])
def back(id='backBtn', call='close'): return btn(id, 'roundNavy', 36, 46, 120, 128, call, icon={'src': 'assets/icons/ic_back.png', 'scale': 0.5}, sound='click')
def save(name, d):
    # popups sit on a darker, softer copy of the scene so their text stands out
    if d.get('kind') == 'popup':
        for o in d['objects']:
            if o.get('id') == 'bg': o['style'] = dict(o.get('style', {}), filter='brightness(.62) saturate(.9) blur(4px)')
    json.dump(d, open(f'{OUT}/{name}.json', 'w'), indent=1)
SCENE = 'assets/bg/pool.jpg'




# ------------------------------------------------------------------ menu: layout preset "game-menu"
save('menu', dict(kind='screen', background={'color': '#0e2a54'}, preset='game-menu',
  preview={'livesNote': '3 free lives today', 'level': 12, 'coins': 150},
  slots={
    'settings': {'onTap': 'call:settings', 'skin': 'roundNavy', 'iconScale': 0.8},
    'logo': {'enter': {'anim': 'elasticIn', 'dur': 0.9}, 'idle': {'anim': 'bob', 'px': 10, 'dur': 2.6}},
    'play': {'onTap': 'call:play', 'iconScale': 1.3, 'enter': {'anim': 'popIn', 'delay': 0.35}, 'idle': {'anim': 'breathe', 'amt': 1.05, 'dur': 0.9}},
    'gameModes': {'label': {'text': 'HOW TO PLAY'}, 'onTap': 'call:howTo', 'skin': 'white', 'idle': None},
    'bottomIcons1': False, 'bottomIcons6': False,
    'bottomIcons2': {'onTap': 'call:toggleSound', 'icon': 'assets/icons/ic_sound.png'},
    'bottomIcons3': {'onTap': 'call:toggleMusic', 'icon': 'assets/icons/ic_music.png'},
    'bottomIcons4': {'onTap': 'call:openShop', 'icon': 'assets/icons/ic_shop.png', 'skin': 'roundYellow'},
    'bottomIcons5': {'onTap': 'call:howTo', 'icon': 'assets/icons/ic_help.png'},
  },
  objects=[
    dict(grp('fill', 0, 0, 1080, 1920, anchor='stretch', style={'background': 'linear-gradient(#e9eef3 50%, #0e2a54 50%)'}), under=True),
    dict(spr('bg', 'assets/bg/pool.jpg', 0, 0, 1080, 1920), under=True),
    dict(grp('menuScene', 0, 0, 1080, 1920), under=True),
    dict(coinPill('coinBar', 40, 50), anchor='top-left'),
    nine('livesPanel', 'panel', 350, 44, 380, 150, 0.8, anchor='top', children=[
        grp('menuHearts', 0, 14, 380, 86), txt('livesNote', '{{livesNote}}', 14, 96, 352, 40, 'small', size=28)]),
    nine('levelPill', 'panel', 390, 1080, 300, 92, 0.6, children=[txt('levelText', 'LEVEL {{level}}', 10, 6, 280, 80, 'hud', size=52)]),
  ]))

# ------------------------------------------------------------------ game: the pool sits at its true size (0,0,1080,1920) so lanes line up with the code
save('game', dict(kind='screen', background={'color': '#0e2a54'},
  preview={'level': 12, 'coins': 150, 'race': '25M FREESTYLE', 'time': '0.00', 'place': '1ST', 'tip': 'TAP LEFT, RIGHT, LEFT, RIGHT'},
  objects=[
    grp('fill', 0, 0, 1080, 1920, anchor='stretch', style={'background': 'linear-gradient(#e9eef3 50%, #0e2a54 50%)'}),
    spr('pool', 'assets/bg/pool.jpg', 0, 0, 1080, 1920),
    grp('caustics', 40, 300, 1000, 990),
    grp('swim', 0, 0, 1080, 1920),
    grp('hud', 0, 0, 1080, 160, anchor='stretch-x top', children=[
        btn('pauseBtn', 'roundNavy', 36, 26, 110, 118, 'pause', icon={'src': 'assets/icons/ic_gear.png', 'scale': 0.55}, anchor='top-left'),
        nine('levelPill', 'panel', 390, 34, 300, 96, 0.7, anchor='top', children=[txt('levelLabel', 'LEVEL {{level}}', 10, 8, 280, 80, 'hud', size=50)]),
        dict(coinPill('coinBar', 750, 34), anchor='top-right')]),
    grp('row2', 0, 150, 1080, 110, anchor='stretch-x top', children=[
        nine('triesPill', 'panel', 36, 8, 300, 90, 0.7, anchor='top-left', children=[grp('tries', 0, 9, 300, 72)]),
        nine('racePill', 'panel', 360, 8, 380, 90, 0.7, anchor='top', children=[grp('tracker', 16, 10, 348, 70)]),
        nine('timePill', 'panel', 764, 8, 280, 90, 0.7, anchor='top-right', children=[
            spr('clock', 'assets/icons/ic_clock.png', 6, 4, 82, 82), txt('timeLabel', '{{time}}', 90, 12, 176, 66, 'hud', size=46)])]),
    txt('callout', '', 0, 680, 1080, 160, 'title', size=120),
    grp('deck', 0, 1400, 1080, 520, children=[
        spr('boltIcon', 'assets/icons/ic_bolt.png', 36, 4, 76, 76),
        nine('staminaBack', 'panel', 108, 10, 410, 64, 0.5, children=[grp('staminaFill', 12, 13, 386, 34)]),
        nine('speedPill', 'panel', 534, 2, 236, 80, 0.6, children=[txt('speedLabel', '{{speed}}', 8, 6, 220, 68, 'hud', size=42)]),
        nine('placePill', 'panel', 786, 2, 254, 80, 0.6, children=[txt('placeLabel', '{{place}}', 8, 6, 238, 68, 'hud', size=48)]),
        grp('beat', 40, 96, 1000, 64),
        nine('padL', 'pad', 40, 176, 490, 288, 1.0, children=[grp('ringL', 0, 0, 490, 288), spr('arrowL', 'assets/icons/ic_stroke_l.png', 165, 34, 160, 140), txt('padLText', 'LEFT', 0, 186, 490, 80, 'pad')]),
        nine('padR', 'pad', 550, 176, 490, 288, 1.0, children=[grp('ringR', 0, 0, 490, 288), spr('arrowR', 'assets/icons/ic_stroke_r.png', 165, 34, 160, 140), txt('padRText', 'RIGHT', 0, 186, 490, 80, 'pad')]),
        txt('tipLine', '{{tip}}', 0, 474, 1080, 46, 'tip', size=34)]),
    grp('coach', 0, 0, 1080, 1920),
  ]))

# ------------------------------------------------------------------ win: layout preset "level-complete-v2"
save('win', dict(kind='popup', openSound='win', preset='level-complete-v2',
  preview={'lvl': 12, 'best': 420, 'earned': 20, 'winSub': '1ST PLACE!', 'rightCount': 'TIME 14.32s  ·  BEST 13.90s'},
  slots={
    'back': {'onTap': 'call:home'},
    'title': {'text': 'LEVEL {{lvl}}', 'size': 100},
    'subtitle': {'text': '{{winSub}}'},
    'score': {'text': 'SCORE'}, 'scoreValue': {'text': '0', 'size': 80},
    'best': {'text': 'BEST'}, 'bestValue': {'text': '{{best}}', 'size': 80},
    'youGot': {'text': 'YOU GOT'}, 'youGotValue': {'text': '+{{earned}}'},
    'diamond': {'src': 'assets/icons/ic_coin.png'},
    'share': False,
    'restart': {'onTap': 'call:home', 'icon': False, 'label': {'text': 'MENU'}},
    'next': {'onTap': 'call:next', 'label': {'text': 'NEXT'}},
  },
  objects=[
    dict(bgfull(SCENE), under=True),
    dict(spr('rays', 'assets/fx/rotate_line.png', 40, 0, 1000, 1000, opacity=0), under=True),
    coinPill('coinBar', 750, 48),
    txt('rightLine', '{{rightCount}}', 90, 1190, 900, 70, 'head', size=46),
  ]))

# ------------------------------------------------------------------ fail: layout preset "game-over-v1"
save('fail', dict(kind='popup', openSound='lose', preset='game-over-v1',
  preview={'failMsg': 'Buy 2 more races, or start the level again.', 'progress': '4TH', 'lifeCost': 60, 'pointCost': 100},
  slots={
    'topIcons1': False, 'topIcons2': False, 'topIcons3': False,
    'title': {'text': 'OUT OF RACES', 'size': 100},
    'score': {'text': 'BEST PLACE'}, 'scoreValue': {'text': '{{progress}}', 'size': 64},
    'best': {'text': 'LIVES'}, 'bestValue': False,
    'bestBadge': {'children': [grp('failHearts', 30, 135, 199, 70)]},
    'share': {'label': {'text': '+2 RACES'}, 'skin': 'green', 'icon': False, 'onTap': 'call:buyContinue', 'idle': {'anim': 'breathe', 'amt': 1.03}},
    'character': {'text': '{{failMsg}}', 'size': 38, 'wrap': True, 'overflow': 'shrink'},
    'iconButtons1': False, 'iconButtons2': False, 'iconButtons3': False, 'iconButtons4': False, 'iconButtons5': False,
    'tryAgain': {'onTap': 'call:giveUp', 'skin': 'yellow', 'idle': None},
  },
  objects=[
    dict(bgfull(SCENE), under=True),
    txt('cost', '{{lifeCost}} coins  ·  −{{pointCost}} points', 238, 1036, 604, 50, 'small', size=30),
    spr('failBoom', 'assets/icons/ic_heart_empty.png', 420, 1250, 240, 240),
  ]))
# ------------------------------------------------------------------ settings: layout preset "settings"
save('pause', dict(kind='popup', preset='settings',
  slots={
    'back': {'onTap': 'call:resume'},
    'title': {'text': 'SETTINGS'},
    'musicToggle': {'onTap': 'call:toggleMusic', 'sound': 'click'},
    'soundToggle': {'onTap': 'call:toggleSound', 'sound': 'click'},
    'removeAds': {'label': {'text': 'RESET GAME'}, 'skin': 'red', 'icon': False, 'onTap': 'call:askReset'},
    'backButton': {'onTap': 'call:resume'},
  },
  objects=[
    dict(bgfull(SCENE), under=True),
    btn('homeBtn2', 'coral', 202, 1250, 676, 144, 'pauseHome', label={'text': 'HOME', 'size': 56}),
  ]))

# ------------------------------------------------------------------ no lives (daily lock)
save('nolives', dict(kind='popup', openSound='lose', preview={'countdown': '05:12:44', 'lifeCost': 60, 'pointCost': 100},
  objects=[
    bgfull(SCENE),
    back('backBtn', 'closeHome'),
    txt('nlTitle', 'NO LIVES LEFT', 60, 230, 960, 120, 'title', size=88),
    spr('nlHeart', 'assets/icons/ic_heart_empty.png', 400, 420, 280, 260),
    nine('timerCard', 'card', 190, 780, 700, 280, 1.4, children=[
        txt('nlLbl', 'FREE LIVES BACK IN', 0, 46, 700, 60, 'darkSmall', size=38), txt('nlTime', '{{countdown}}', 0, 110, 700, 120, 'dark', size=96)]),
    txt('nlMsg', 'Buy a life to keep playing today. Bought lives never run out and keep between days.', 110, 1110, 860, 150, 'body', size=38, wrap=True, overflow='shrink'),
    btn('buy', 'green', 210, 1320, 660, 170, 'buyAndPlay', label={'text': 'BUY A LIFE', 'sub': '{{lifeCost}} coins  ·  −{{pointCost}} points', 'size': 60, 'subSize': 30}, idle={'anim': 'breathe', 'amt': 1.03}),
  ]))

# ------------------------------------------------------------------ shop
save('shop', dict(kind='popup', preview={'coins': 240, 'lifeCost': 60, 'pointCost': 100, 'boughtLives': 0},
  objects=[
    bgfull(SCENE),
    back('backBtn', 'close'),
    coinPill('coinBar', 750, 48),
    txt('shopTitle', 'SHOP', 140, 200, 800, 120, 'title', size=100),
    nine('lifeCard', 'card', 90, 330, 900, 380, 1.5, children=[
        spr('icon', 'assets/icons/ic_heart.png', 50, 80, 220, 200),
        txt('lifeTitle', 'EXTRA LIFE', 300, 50, 560, 80, 'dark', size=62, align='left'),
        txt('lifeInfo', 'Never runs out, keeps between days. Costs {{pointCost}} leaderboard points.', 300, 124, 560, 110, 'darkSmall', size=31, align='left', wrap=True),
        btn('buy', 'green', 300, 238, 360, 116, 'buyLife', label={'text': '   {{lifeCost}}', 'size': 50}, children=[spr('buyCoin', 'assets/icons/ic_coin.png', 70, 18, 80, 80)]),
        txt('owned', 'You have {{boughtLives}}', 670, 264, 210, 70, 'darkSmall', size=28)]),
    nine('capsCard', 'card', 90, 740, 900, 760, 1.5, children=[
        txt('capsTitle', 'SWIM CAPS', 40, 34, 820, 80, 'dark', size=62),
        txt('capsInfo', 'Just for looks: they never change your speed.', 40, 104, 820, 50, 'darkSmall', size=30),
        grp('caps', 30, 170, 840, 560)]),
    btn('shopBack', 'green', 290, 1560, 500, 150, 'close', label={'text': 'BACK', 'size': 60}),
  ]))

def panel(h): return nine('panel', 'card', 90, (1920 - h) // 2, 900, h, 1.6)
save('confirmreset', dict(kind='popup', objects=[
    panel(700),
    txt('crTitle', 'RESET GAME?', 140, 680, 800, 100, 'dark', size=70),
    txt('crMsg', 'Your levels start again from level 1. Coins, leaderboard points and lives stay.', 170, 790, 740, 200, 'darkSmall', size=38, wrap=True),
    btn('crYes', 'red', 170, 1030, 360, 140, 'doReset', label={'text': 'RESET', 'size': 52}),
    btn('crNo', 'navy', 550, 1030, 360, 140, 'close', label={'text': 'CANCEL', 'size': 52}),
  ]))
save('howto', dict(kind='popup', preview={'howtoTitle': 'FREESTYLE', 'howto1': 'Tap LEFT and RIGHT in turn, like arm strokes.', 'howto2': 'Keep a steady beat: tap when the ring meets the pad. Too fast or out of turn tires your swimmer.'},
  objects=[
    panel(1300),
    txt('htTitle', '{{howtoTitle}}', 140, 340, 800, 100, 'dark', size=80),
    grp('demo', 140, 450, 800, 440),
    txt('ht1', '{{howto1}}', 150, 900, 780, 150, 'dark', size=42, wrap=True),
    txt('ht2', '{{howto2}}', 150, 1050, 780, 200, 'darkSmall', size=36, wrap=True),
    btn('htOk', 'green', 340, 1290, 400, 140, 'close', label={'text': 'GOT IT', 'size': 60}),
  ]))
save('results', dict(kind='popup', openSound='swipe', preview={'raceName': '25M FREESTYLE', 'qualify': 'TOP 3 TO GO THROUGH', 'bonusText': 'Dive +50  ·  Rhythm +72  ·  Target time +80'},
  objects=[
    panel(1340),
    txt('rsTitle', 'RESULTS', 140, 330, 800, 100, 'dark', size=86),
    txt('rsRace', '{{raceName}}', 140, 430, 800, 60, 'darkSmall', size=40),
    grp('rows', 130, 510, 820, 560),
    txt('rsBonus', '{{bonusText}}', 130, 1080, 820, 110, 'darkSmall', size=34, wrap=True),
    txt('rsQualify', '{{qualify}}', 130, 1190, 820, 70, 'dark', size=46),
    btn('rsNext', 'green', 290, 1290, 500, 150, 'resultsNext', label={'text': 'CONTINUE', 'size': 60}),
    btn('rsRetry', 'yellow', 290, 1290, 500, 150, 'resultsRetry', label={'text': 'RACE AGAIN', 'size': 60}),
  ]))
print('scenes ok')
