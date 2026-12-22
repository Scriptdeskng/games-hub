# Writes Save the Child's scenes. Menu, win, fail and settings start from the asset kit's UI layout presets
# (resources/templates/UI Portrait: Game Menu, Level Complete Ver. 2, Game Over Ver. 1, Settings) and are written to
# scenes-preset/. Then: node <summit>/tools/bake-presets.mjs <this project>  -> scenes/ (runs on any Summit).
import json, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'scenes-preset'); os.makedirs(OUT, exist_ok=True)
SL = {'card_white': [24, 24, 32, 24], 'panel_navy': [25, 25, 37, 25]}   # 9-slices of the GUI Pro panels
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
def coinPill(id, x, y): return nine(id, 'panel_navy', x, y, 290, 104, 0.9, children=[
    spr('coinIcon', 'assets/icons/coin.png', -18, -4, 112, 112), txt('coinText', '{{coins}}', 92, 12, 176, 80, 'hud', align='center')])
def back(id='backBtn', call='close'): return btn(id, 'roundBlue', 36, 46, 120, 132, call, icon={'src': 'assets/icons/back.png', 'scale': 0.55}, sound='click')
def save(name, d):
    # popups sit on a darker, softer copy of the scene so their text stands out
    if d.get('kind') == 'popup':
        for o in d['objects']:
            if o.get('id') == 'bg': o['style'] = dict(o.get('style', {}), filter='brightness(.55) saturate(.85) blur(3px)')
    json.dump(d, open(f'{OUT}/{name}.json', 'w'), indent=1)
SCENE = 'assets/bg/scene.jpg'

# ------------------------------------------------------------------ menu: layout preset "game-menu"
save('menu', dict(kind='screen', background={'color': '#2f9fbf'}, preset='game-menu',
  preview={'livesNote': '3 free lives today', 'level': 12, 'coins': 150},
  slots={
    'settings': {'onTap': 'call:settings'},
    'logo': {'enter': {'anim': 'elasticIn', 'dur': 0.9}, 'idle': {'anim': 'bob', 'px': 10, 'dur': 2.6}},
    'play': {'onTap': 'call:play', 'iconScale': 1.6, 'enter': {'anim': 'popIn', 'delay': 0.35}, 'idle': {'anim': 'breathe', 'amt': 1.05, 'dur': 0.9}},
    'gameModes': {'label': {'text': 'HOW TO PLAY'}, 'onTap': 'call:howTo', 'skin': 'white', 'idle': None},
    'bottomIcons1': False, 'bottomIcons6': False,
    'bottomIcons2': {'onTap': 'call:toggleSound', 'icon': 'assets/icons/ic_sound.png'},
    'bottomIcons3': {'onTap': 'call:toggleMusic', 'icon': 'assets/icons/ic_music.png'},
    'bottomIcons4': {'onTap': 'call:openShop', 'icon': 'assets/icons/shop.png', 'skin': 'roundOrange'},
    'bottomIcons5': {'onTap': 'call:howTo', 'icon': 'assets/icons/ic_help.png'},
  },
  objects=[
    dict(bgfull(SCENE), under=True),
    dict(grp('menuScene', 0, 0, 1080, 1920), under=True),
    dict(coinPill('coinBar', 40, 50), anchor='top-left'),
    nine('livesPanel', 'panel_navy', 350, 44, 380, 150, 0.9, anchor='top', children=[
        grp('menuHearts', 0, 14, 380, 86), txt('livesNote', '{{livesNote}}', 14, 96, 352, 40, 'small', size=26)]),
    nine('levelPill', 'panel_navy', 390, 1080, 300, 92, 0.7, children=[txt('levelText', 'LEVEL {{level}}', 10, 6, 280, 80, 'hud', size=50)]),
  ]))

# ------------------------------------------------------------------ game
save('game', dict(kind='screen', background={'color': '#2f9fbf'},
  preview={'level': 12, 'coins': 150, 'category': 'MATHS', 'qnum': 'QUESTION 3', 'question': 'What is 7 × 8?'},
  objects=[
    bgfull(SCENE),
    grp('stage', 0, 0, 1080, 1240),
    grp('meter', 980, 330, 70, 760),
    grp('hud', 0, 0, 1080, 160, anchor='stretch-x top', children=[
        btn('pauseBtn', 'roundBlue', 36, 30, 110, 122, 'pause', icon={'src': 'assets/icons/ic_setting.png', 'scale': 0.6}, anchor='top-left'),
        nine('levelPill', 'panel_navy', 390, 40, 300, 96, 0.8, anchor='top', children=[txt('levelLabel', 'LEVEL {{level}}', 10, 8, 280, 80, 'hud', size=48)]),
        dict(coinPill('coinBar', 750, 40), anchor='top-right')]),
    grp('quiz', 30, 1230, 1020, 660, anchor='bottom', children=[
        nine('card', 'card_white', 0, 40, 1020, 620, 1.6),
        spr('flag', 'assets/ui/flag_blue.png', 330, 0, 360, 128),
        txt('catLabel', '{{category}}', 330, 16, 360, 80, 'head', size=46),
        nine('timerBack', 'panel_navy', 60, 150, 900, 40, 0.5, children=[grp('timerFill', 8, 7, 884, 22)]),
        spr('timerIcon', 'assets/icons/timer.png', 22, 134, 62, 70),
        txt('qText', '{{question}}', 60, 200, 900, 190, 'q', overflow='shrink'),
        grp('answers', 30, 400, 960, 240),
    ]),
  ]))

# ------------------------------------------------------------------ win: layout preset "level-complete-v2"
save('win', dict(kind='popup', openSound='win', preset='level-complete-v2',
  preview={'lvl': 12, 'best': 420, 'earned': 20, 'rightCount': '7 of 8 right'},
  slots={
    'back': {'onTap': 'call:home'},
    'title': {'text': 'LEVEL {{lvl}}', 'size': 100},
    'subtitle': {'text': 'CHILD SAVED!'},
    'score': {'text': 'SCORE'}, 'scoreValue': {'text': '0', 'size': 80},
    'best': {'text': 'BEST'}, 'bestValue': {'text': '{{best}}', 'size': 80},
    'youGot': {'text': 'YOU GOT'}, 'youGotValue': {'text': '+{{earned}}'},
    'diamond': {'src': 'assets/icons/coin.png'},
    'share': False,
    'restart': {'onTap': 'call:home', 'icon': False, 'label': {'text': 'MENU'}},
    'next': {'onTap': 'call:next', 'label': {'text': 'NEXT'}},
  },
  objects=[
    dict(bgfull(SCENE), under=True),
    dict(spr('dim', 'assets/fx/glow.png', 0, 0, 1080, 1920, opacity=0), under=True),
    dict(spr('rays', 'assets/fx/rotate_line.png', 40, 0, 1000, 1000, opacity=0), under=True),
    coinPill('coinBar', 750, 48),
    txt('rightLine', '{{rightCount}}', 90, 1190, 900, 70, 'head', size=46),
  ]))

# ------------------------------------------------------------------ fail: layout preset "game-over-v1"
save('fail', dict(kind='popup', openSound='lose', preset='game-over-v1',
  preview={'failMsg': 'Pull the child 2 steps up and keep going, or start the level again.', 'progress': '4 / 8', 'lifeCost': 60, 'pointCost': 100},
  slots={
    'topIcons1': False, 'topIcons2': False, 'topIcons3': False,
    'title': {'text': 'TOO CLOSE!', 'size': 110},
    'score': {'text': 'RIGHT'}, 'scoreValue': {'text': '{{progress}}', 'size': 64},
    'best': {'text': 'LIVES'}, 'bestValue': False,
    'bestBadge': {'children': [grp('failHearts', 30, 135, 199, 70)]},
    'share': {'label': {'text': '+2 STEPS UP'}, 'skin': 'green', 'icon': False, 'onTap': 'call:buyContinue', 'idle': {'anim': 'breathe', 'amt': 1.03}},
    'character': {'text': '{{failMsg}}', 'size': 38, 'wrap': True, 'overflow': 'shrink'},
    'iconButtons1': False, 'iconButtons2': False, 'iconButtons3': False, 'iconButtons4': False, 'iconButtons5': False,
    'tryAgain': {'onTap': 'call:giveUp', 'skin': 'orange', 'idle': None},
  },
  objects=[
    dict(bgfull(SCENE), under=True),
    txt('cost', '{{lifeCost}} coins  ·  −{{pointCost}} points', 238, 1036, 604, 50, 'small', size=30),
    grp('failCroc', 290, 1230, 500, 260),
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
    btn('homeBtn2', 'blue', 202, 1250, 676, 144, 'pauseHome', label={'text': 'HOME', 'size': 56}),
  ]))

# ------------------------------------------------------------------ no lives (daily lock)
save('nolives', dict(kind='popup', openSound='lose', preview={'countdown': '05:12:44', 'lifeCost': 60, 'pointCost': 100},
  objects=[
    bgfull(SCENE),
    back('backBtn', 'closeHome'),
    txt('nlTitle', 'NO LIVES LEFT', 60, 230, 960, 120, 'title', size=88),
    spr('nlHeart', 'assets/icons/heart_empty.png', 400, 420, 280, 260),
    nine('timerCard', 'card_white', 190, 780, 700, 280, 1.4, children=[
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
    nine('lifeCard', 'card_white', 90, 380, 900, 440, 1.5, children=[
        spr('icon', 'assets/icons/heart.png', 50, 100, 240, 220),
        txt('lifeTitle', 'EXTRA LIFE', 320, 70, 540, 80, 'dark', size=64, align='left'),
        txt('lifeInfo', 'Never runs out, keeps between days. Costs {{pointCost}} leaderboard points.', 320, 150, 540, 120, 'darkSmall', size=32, align='left', wrap=True),
        btn('buy', 'green', 320, 290, 360, 120, 'buyLife', label={'text': '   {{lifeCost}}', 'size': 52}, children=[spr('buyCoin', 'assets/icons/coin.png', 70, 20, 80, 80)]),
        txt('owned', 'You have {{boughtLives}}', 690, 318, 190, 70, 'darkSmall', size=28)]),
    nine('tipCard', 'card_white', 90, 860, 900, 300, 1.5, children=[
        spr('tipIcon', 'assets/icons/timer.png', 70, 90, 110, 126),
        txt('tipTitle', 'QUICK ANSWERS', 230, 60, 640, 80, 'dark', size=56, align='left'),
        txt('tipInfo', 'Answer fast for bonus points. Every right answer in a row adds a streak bonus.', 230, 130, 640, 140, 'darkSmall', size=32, align='left', wrap=True)]),
    btn('shopBack', 'green', 290, 1500, 500, 160, 'close', label={'text': 'BACK', 'size': 60}),
  ]))

def panel(h): return nine('panel', 'card_white', 90, (1920 - h) // 2, 900, h, 1.6)
save('confirmreset', dict(kind='popup', objects=[
    panel(700),
    txt('crTitle', 'RESET GAME?', 140, 680, 800, 100, 'dark', size=70),
    txt('crMsg', 'Your levels start again from level 1. Coins, leaderboard points and lives stay.', 170, 790, 740, 200, 'darkSmall', size=38, wrap=True),
    btn('crYes', 'red', 170, 1030, 360, 140, 'doReset', label={'text': 'RESET', 'size': 52}),
    btn('crNo', 'blue', 550, 1030, 360, 140, 'close', label={'text': 'CANCEL', 'size': 52}),
  ]))
save('howto', dict(kind='popup', objects=[
    panel(1240),
    txt('htTitle', 'HOW TO PLAY', 140, 390, 800, 100, 'dark', size=72),
    grp('demo', 140, 500, 800, 420),
    txt('ht1', 'Answer right and the rope pulls the child up. A wrong answer, or running out of time, lowers the child.', 150, 930, 780, 180, 'darkSmall', size=36, wrap=True),
    txt('ht2', 'Get the child to the branch to win. Too close to the crocodile and you lose a life.', 150, 1110, 780, 130, 'darkSmall', size=36, wrap=True),
    btn('htOk', 'green', 340, 1270, 400, 140, 'close', label={'text': 'GOT IT', 'size': 56}),
  ]))
print('scenes ok')
