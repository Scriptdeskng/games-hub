# Writes Penalty Goals' scenes. Menu, win, fail and settings start from the asset kit's UI layout presets
# (resources/templates/UI Portrait: Game Menu, Level Complete Ver. 2, Game Over Ver. 1, Settings) and are written to
# scenes-preset/. Then: node <summit>/tools/bake-presets.mjs <this project>  -> scenes/ (runs on any Summit).
import json, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'scenes-preset'); os.makedirs(OUT, exist_ok=True)
SL = {'sb_card': [46, 46, 50, 46], 'sb_board': [46, 46, 50, 46]}   # 9-slices of the stadium scoreboard kit (art/ui/stadium_ui.py)
def nine(id, src, x, y, w, h, k=1.0, **o):
    s = SL[src]; k *= {'sb_board': 0.55, 'sb_card': 0.62}.get(src, 1)   # the stadium kit has thicker frames than the old GUI Pro panels
    return dict(type='nine', id=id, src=f'assets/ui/{src}.png', slice=s, border=[round(v * k) for v in s], x=x, y=y, w=w, h=h, **o)
def spr(id, src, x, y, w, h, **o): return dict(type='sprite', id=id, src=src, x=x, y=y, w=w, h=h, **o)
def txt(id, t, x, y, w, h, style, **o): return dict(type='text', id=id, text=t, x=x, y=y, w=w, h=h, textStyle=style, **o)
def btn(id, skin, x, y, w, h, call, label=None, icon=None, **o):
    d = dict(type='button', id=id, skin=skin, x=x, y=y, w=w, h=h, onTap='close' if call == 'close' else 'call:' + call, **o)
    if label is not None: d['label'] = label if isinstance(label, dict) else {'text': label}
    if icon: d['icon'] = icon
    return d
def grp(id, x, y, w, h, children=(), **o): return dict(type='group', id=id, x=x, y=y, w=w, h=h, children=list(children), **o)
def bgfull(src): return spr('bg', src, 0, 0, None, None, fit='cover', anchor='stretch', style={'width': '100%', 'height': '100%'})
# the game and the menu draw the goal over the stadium, so there it sits at its true size (like the stage) on a matching fill
def bgfixed(src): return [grp('bgfill', 0, 0, 1080, 1920, anchor='stretch', style={'background': 'linear-gradient(#060e24 0%, #060e24 45%, #35803f 55%, #35803f 100%)'}), spr('bg', src, 0, 0, 1080, 1920)]
def coinPill(id, x, y): return nine(id, 'sb_board', x, y, 290, 104, 0.9, children=[
    spr('coinIcon', 'assets/icons/coin.png', -18, -4, 112, 112), txt('coinText', '{{coins}}', 92, 12, 176, 80, 'hud', align='center')])
def back(id='backBtn', call='close'): return btn(id, 'roundBlue', 36, 46, 120, 132, call, icon={'src': 'assets/icons/back.png', 'scale': 0.55}, sound='click')
def save(name, d):
    # popups sit on a darker, softer copy of the scene so their text stands out
    if d.get('kind') == 'popup':
        for o in d['objects']:
            if o.get('id') == 'bg': o['style'] = dict(o.get('style', {}), filter='brightness(.55) saturate(.85) blur(3px)')
    json.dump(d, open(f'{OUT}/{name}.json', 'w'), indent=1)
SCENE = 'assets/bg/stadium.jpg'


# ------------------------------------------------------------------ menu: layout preset "game-menu"
save('menu', dict(kind='screen', background={'color': '#0e1c40'}, preset='game-menu',
  preview={'livesNote': '3 free lives today', 'level': 12, 'coins': 150},
  slots={
    'settings': {'onTap': 'call:settings', 'skin': 'roundBlue', 'iconScale': 0.8},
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
    *[dict(o, under=True) for o in bgfixed(SCENE)],
    dict(grp('menuScene', 0, 0, 1080, 1920), under=True),
    dict(coinPill('coinBar', 40, 50), anchor='top-left'),
    nine('livesPanel', 'sb_board', 350, 44, 380, 150, 0.9, anchor='top', children=[
        grp('menuHearts', 0, 14, 380, 86), txt('livesNote', '{{livesNote}}', 14, 96, 352, 40, 'small', size=26)]),
    nine('levelPill', 'sb_board', 390, 1080, 300, 92, 0.7, children=[txt('levelText', 'LEVEL {{level}}', 10, 6, 280, 80, 'hud', size=50)]),
  ]))

# ------------------------------------------------------------------ game
save('game', dict(kind='screen', background={'color': '#0e1c40'},
  preview={'level': 12, 'coins': 150, 'scoreLine': '120 / 150', 'tip': 'SWIPE UP FROM THE BALL, OR TAP THE GOAL'},
  objects=[
    *bgfixed(SCENE),
    grp('stage', 0, 0, 1080, 1920),
    grp('hud', 0, 0, 1080, 160, anchor='stretch-x top', children=[
        btn('pauseBtn', 'roundBlue', 36, 30, 110, 122, 'pause', icon={'src': 'assets/icons/ic_setting.png', 'scale': 0.6}, anchor='top-left'),
        nine('levelPill', 'sb_board', 390, 40, 300, 96, 0.8, anchor='top', children=[txt('levelLabel', 'LEVEL {{level}}', 10, 8, 280, 80, 'hud', size=48)]),
        dict(coinPill('coinBar', 750, 40), anchor='top-right')]),
    grp('row2', 0, 160, 1080, 110, anchor='stretch-x top', children=[
        nine('kicksPill', 'sb_board', 36, 8, 420, 92, 0.8, anchor='top-left', children=[grp('kicks', 0, 10, 420, 72)]),
        nine('scorePill', 'sb_board', 624, 8, 420, 92, 0.8, anchor='top-right', children=[
            txt('scoreTitle', 'SCORE', 20, 14, 140, 64, 'small', size=30, align='left'), txt('scoreLine', '{{scoreLine}}', 140, 8, 260, 76, 'hud', size=46, align='right')])]),
    txt('tipLine', '{{tip}}', 40, 1700, 1000, 60, 'tip', anchor='bottom'),
    btn('skipBtn', 'orange', 760, 1780, 280, 110, 'skipPractice', label={'text': 'SKIP', 'size': 46}, anchor='bottom-right'),
    grp('banner', 0, 980, 1080, 200, children=[txt('bannerText', '{{banner}}', 0, 0, 1080, 130, 'banner'), txt('bannerSub', '{{bannerSub}}', 0, 128, 1080, 60, 'head', size=44)]),
  ]))

# ------------------------------------------------------------------ win: layout preset "level-complete-v2"
save('win', dict(kind='popup', openSound='win', preset='level-complete-v2',
  preview={'lvl': 12, 'best': 420, 'earned': 20, 'rightCount': '4 GOALS · TARGET 150'},
  slots={
    'back': {'onTap': 'call:home'},
    'title': {'text': 'LEVEL {{lvl}}', 'size': 100},
    'subtitle': {'text': 'TARGET BEATEN!'},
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
    dict(spr('rays', 'assets/fx/rotate_line.png', 40, 0, 1000, 1000, opacity=0), under=True),
    coinPill('coinBar', 750, 48),
    txt('rightLine', '{{rightCount}}', 90, 1190, 900, 70, 'head', size=46),
  ]))

# ------------------------------------------------------------------ fail: layout preset "game-over-v1"
save('fail', dict(kind='popup', openSound='lose', preset='game-over-v1',
  preview={'failMsg': 'Take 2 more kicks and keep going, or start the level again.', 'progress': '110 / 150', 'lifeCost': 60, 'pointCost': 100},
  slots={
    'topIcons1': False, 'topIcons2': False, 'topIcons3': False,
    'title': {'text': 'SHORT OF TARGET', 'size': 90},
    'score': {'text': 'SCORE'}, 'scoreValue': {'text': '{{progress}}', 'size': 50},
    'best': {'text': 'LIVES'}, 'bestValue': False,
    'bestBadge': {'children': [grp('failHearts', 30, 135, 199, 70)]},
    'share': {'label': {'text': '+2 KICKS'}, 'skin': 'green', 'icon': False, 'onTap': 'call:buyContinue', 'idle': {'anim': 'breathe', 'amt': 1.03}},
    'character': {'text': '{{failMsg}}', 'size': 38, 'wrap': True, 'overflow': 'shrink'},
    'iconButtons1': False, 'iconButtons2': False, 'iconButtons3': False, 'iconButtons4': False, 'iconButtons5': False,
    'tryAgain': {'onTap': 'call:giveUp', 'skin': 'orange', 'idle': None},
  },
  objects=[
    dict(bgfull(SCENE), under=True),
    txt('cost', '{{lifeCost}} coins  ·  −{{pointCost}} points', 238, 1036, 604, 50, 'small', size=30),
    spr('failBall', 'assets/art/ball.png', 470, 1260, 140, 140),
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
    nine('timerCard', 'sb_card', 190, 780, 700, 280, 1.4, children=[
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
    nine('lifeCard', 'sb_card', 90, 380, 900, 440, 1.5, children=[
        spr('icon', 'assets/icons/heart.png', 50, 100, 240, 220),
        txt('lifeTitle', 'EXTRA LIFE', 320, 70, 540, 80, 'dark', size=64, align='left'),
        txt('lifeInfo', 'Never runs out, keeps between days. Costs {{pointCost}} leaderboard points.', 320, 150, 540, 120, 'darkSmall', size=32, align='left', wrap=True),
        btn('buy', 'green', 320, 290, 360, 120, 'buyLife', label={'text': '   {{lifeCost}}', 'size': 52}, children=[spr('buyCoin', 'assets/icons/coin.png', 70, 20, 80, 80)]),
        txt('owned', 'You have {{boughtLives}}', 690, 318, 190, 70, 'darkSmall', size=28)]),
    nine('tipCard', 'sb_card', 90, 860, 900, 300, 1.5, children=[
        spr('tipIcon', 'assets/art/ball.png', 70, 90, 120, 120),
        txt('tipTitle', 'PRACTICE', 230, 60, 640, 80, 'dark', size=56, align='left'),
        txt('tipInfo', 'Every level starts with 2 practice kicks. Goals in a row add a bonus.', 230, 130, 640, 140, 'darkSmall', size=32, align='left', wrap=True)]),
    btn('shopBack', 'green', 290, 1500, 500, 160, 'close', label={'text': 'BACK', 'size': 60}),
  ]))

def panel(h): return nine('panel', 'sb_card', 90, (1920 - h) // 2, 900, h, 1.6)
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
    txt('ht1', 'Swipe up from the ball, or tap a spot in the goal, to shoot. The corners are worth the most points.', 150, 930, 780, 180, 'darkSmall', size=36, wrap=True),
    txt('ht2', 'Beat the keeper and reach the target score in 5 kicks. Miss the target and you lose a life.', 150, 1110, 780, 130, 'darkSmall', size=36, wrap=True),
    btn('htOk', 'green', 340, 1270, 400, 140, 'close', label={'text': 'GOT IT', 'size': 56}),
  ]))
print('scenes ok')
