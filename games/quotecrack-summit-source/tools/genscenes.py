# Writes Quote Crack's scenes/*.json. Layouts follow the asset kit's "UI Portrait" presets
# (resources/templates/UI Portrait: Game Menu, Level Complete Ver. 2, Game Over Ver. 1, Settings, Shop), scaled to 1080x1920.
import json, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'scenes-preset'); os.makedirs(OUT, exist_ok=True)
# scenes-preset/ holds the scenes as written here (menu, win, fail and pause start from a layout preset).
# Then: node <summit>/tools/bake-presets.mjs <this project>  -> scenes/ (presets expanded: runs on any Summit)
TS = [34, 34, 34, 34]                      # 9-slice of the white rounded tile (tile_*.png)
def B(k): return [round(v * k) for v in TS]
def nine(id, src, x, y, w, h, k=0.5, **o): return dict(type='nine', id=id, src=f'assets/ui/{src}.png', slice=TS, border=B(k), x=x, y=y, w=w, h=h, **o)
def spr(id, src, x, y, w, h, **o): return dict(type='sprite', id=id, src=src, x=x, y=y, w=w, h=h, **o)
def txt(id, t, x, y, w, h, style, **o): return dict(type='text', id=id, text=t, x=x, y=y, w=w, h=h, textStyle=style, **o)
def btn(id, skin, x, y, w, h, call, label=None, icon=None, **o):
    d = dict(type='button', id=id, skin=skin, x=x, y=y, w=w, h=h, onTap='close' if call == 'close' else 'call:' + call, **o)
    if label is not None: d['label'] = label if isinstance(label, dict) else {'text': label}
    if icon: d['icon'] = icon
    return d
def grp(id, x, y, w, h, kids=(), children=None, **o): return dict(type='group', id=id, x=x, y=y, w=w, h=h, children=list(children if children is not None else kids), **o)
def bgfull(src): return spr('bg', src, 0, 0, None, None, fit='cover', anchor='stretch', style={'width': '100%', 'height': '100%'})
def coinPill(id, x, y): return nine(id, 'tile_white', x, y, 300, 112, 0.8, children=[
    spr('coinIcon', 'assets/icons/coin.png', 6, 6, 100, 100), txt('coinText', '{{coins}}', 100, 14, 180, 84, 'hud', align='center')])
def back(id='backBtn', call='close'): return btn(id, 'plain', 30, 40, 130, 130, call, icon={'src': 'assets/icons/back.png', 'scale': 1}, sound='close')
def centre_kids(d):
    # children of a full-width group keep their place relative to the middle (wide screens)
    for o in d['objects']:
        if o.get('type') == 'group' and 'stretch-x' in str(o.get('anchor', '')):
            v = 'bottom' if 'bottom' in o['anchor'] else 'top'
            for c in o['children']:
                c.setdefault('anchor', v)
    return d
def save(name, d): json.dump(centre_kids(d), open(f'{OUT}/{name}.json', 'w'), indent=1)


# ------------------------------------------------------------------ menu: layout preset "game-menu"
save('menu', dict(kind='screen', background={'color': '#3a86e8'}, preset='game-menu',
  preview={'livesNote': '3 free lives today', 'level': 12, 'coins': 150},
  slots={
    'settings': {'onTap': 'call:settings'},
    'logo': {'enter': {'anim': 'elasticIn', 'dur': 0.9}, 'idle': {'anim': 'bob', 'px': 10, 'dur': 2.6}},
    'play': {'onTap': 'call:play', 'iconScale': 2.2, 'enter': {'anim': 'popIn', 'delay': 0.35}, 'idle': {'anim': 'breathe', 'amt': 1.05, 'dur': 0.9}},
    'gameModes': {'label': {'text': 'HOW TO PLAY'}, 'onTap': 'call:howTo', 'skin': 'white', 'idle': None},
    'bottomIcons1': False, 'bottomIcons6': False,
    'bottomIcons2': {'onTap': 'call:toggleSound', 'icon': 'assets/icons/sound.png'},
    'bottomIcons3': {'onTap': 'call:toggleMusic', 'icon': 'assets/icons/music.png'},
    'bottomIcons4': {'onTap': 'call:openShop', 'icon': 'assets/icons/shop.png', 'skin': 'roundOrange'},
    'bottomIcons5': {'onTap': 'call:howTo', 'icon': False, 'label': {'text': '?', 'size': 84}},
  },
  objects=[
    dict(bgfull('assets/bg/bg_menu.jpg'), under=True),
    dict(spr('playGlow', 'assets/fx/shine.png', 240, 645, 600, 600, opacity=0.8), under=True),
    dict(coinPill('coinBar', 36, 46), anchor='top-left'),
    nine('livesPanel', 'tile_white', 340, 40, 400, 150, 0.8, anchor='top', children=[
        grp('menuHearts', 0, 12, 400, 86), txt('livesNote', '{{livesNote}}', 14, 96, 372, 44, 'small', size=26)]),
    nine('levelPill', 'pill_orange', 380, 1070, 320, 92, 0.35, children=[txt('levelText', 'LEVEL {{level}}', 20, 8, 280, 76, 'btnLight', size=50)]),
  ]))

# ------------------------------------------------------------------ game
save('game', dict(kind='screen', background={'color': '#3a86e8'},
  preview={'level': 12, 'coins': 150, 'hintCost': 30, 'category': 'PROVERBS'},
  objects=[
    bgfull('assets/bg/bg_game.jpg'),
    grp('hud', 0, 0, 1080, 300, anchor='stretch-x top', children=[
        btn('pauseBtn', 'plain', 40, 50, 110, 110, 'pause', icon={'src': 'assets/icons/gear.png', 'scale': 0.8}, anchor='top-left'),
        nine('levelPill', 'pill_white', 360, 50, 360, 110, 0.4, children=[txt('levelLabel', 'LEVEL {{level}}', 20, 12, 320, 86, 'btnDark', size=54)]),
        dict(coinPill('coinBar', 750, 50), anchor='top-right'),
        nine('heartsPill', 'pill_white', 40, 190, 340, 96, 0.36, anchor='top-left', children=[grp('triesHearts', 0, 13, 340, 70)]),
        nine('catPill', 'pill_white', 560, 190, 480, 96, 0.36, anchor='top-right', children=[
            spr('catIcon', 'assets/cat/Proverbs.png', 18, 8, 80, 80), txt('catName', '{{category}}', 104, 14, 360, 68, 'btnDark', size=40, align='left')])]),
    grp('board', 40, 330, 1000, 860),
    grp('tools', 0, 1222, 1080, 130, children=[
        btn('hintBtn', 'blue', 380, 10, 320, 110, 'hint', label={'text': '   HINT', 'size': 46}, children=[
            spr('hintIcon', 'assets/icons/hint.png', 40, 22, 48, 66),
            nine('hintCostBack', 'pill_white', 214, -30, 120, 60, 0.25, children=[spr('hintCoin', 'assets/icons/coin.png', 4, 6, 48, 48), txt('hintCost', '{{hintCost}}', 50, 4, 64, 52, 'btnDark', size=34)])])]),
    grp('keyboard', 24, 1380, 1032, 500, anchor='bottom'),
  ]))

# ------------------------------------------------------------------ win: layout preset "level-complete-v2"
save('win', dict(kind='popup', openSound='win', preset='level-complete-v2',
  preview={'lvl': 12, 'score': 420, 'best': 420, 'earned': 20, 'quote': 'KNOWLEDGE IS POWER', 'author': 'Francis Bacon'},
  slots={
    'back': {'onTap': 'call:home'},
    'title': {'text': 'LEVEL {{lvl}}', 'size': 100},
    'subtitle': {'text': 'CRACKED!'},
    'score': {'text': 'SCORE'}, 'scoreValue': {'text': '0', 'size': 80},
    'best': {'text': 'BEST'}, 'bestValue': {'text': '{{best}}', 'size': 80},
    'youGot': {'text': 'YOU GOT'}, 'youGotValue': {'text': '+{{earned}}'},
    'diamond': {'src': 'assets/icons/coin.png'},
    'share': False,
    'restart': {'onTap': 'call:home', 'icon': False, 'label': {'text': 'MENU'}},
    'next': {'onTap': 'call:next', 'label': {'text': 'NEXT'}},
  },
  objects=[
    dict(bgfull('assets/bg/bg_pop.jpg'), under=True),
    dict(spr('rays', 'assets/fx/shine.png', 40, 0, 1000, 1000, opacity=0), under=True),
    coinPill('coinBar', 744, 48),
    txt('quoteLine', '“{{quote}}”', 90, 1176, 900, 96, 'headW', size=40, wrap=True, overflow='shrink'),
    txt('authorLine', '— {{author}}', 90, 1290, 900, 60, 'headW', size=34),
  ]))

# ------------------------------------------------------------------ fail: layout preset "game-over-v1"
save('fail', dict(kind='popup', openSound='wrong', preset='game-over-v1',
  preview={'failMsg': 'Keep this quote with 2 more mistakes allowed, or start it again.', 'progress': '60%', 'lifeCost': 60, 'pointCost': 100},
  slots={
    'topIcons1': False, 'topIcons2': False, 'topIcons3': False,
    'title': {'text': 'OUT OF MISTAKES', 'size': 96},
    'score': {'text': 'CRACKED'}, 'scoreValue': {'text': '{{progress}}', 'size': 64},
    'best': {'text': 'LIVES'}, 'bestValue': False,
    'bestBadge': {'children': [grp('failHearts', 30, 135, 199, 70)]},
    'share': {'label': {'text': '+2 MISTAKES'}, 'skin': 'green', 'icon': False, 'onTap': 'call:buyContinue', 'idle': {'anim': 'breathe', 'amt': 1.03}},
    'character': {'text': '{{failMsg}}', 'size': 38, 'wrap': True, 'overflow': 'shrink'},
    'iconButtons1': False, 'iconButtons2': False, 'iconButtons3': False, 'iconButtons4': False, 'iconButtons5': False,
    'tryAgain': {'onTap': 'call:giveUp', 'skin': 'orange', 'idle': None},
  },
  objects=[
    dict(bgfull('assets/bg/bg_pop.jpg'), under=True),
    txt('cost', '{{lifeCost}} coins  ·  −{{pointCost}} points', 238, 1036, 604, 50, 'headW', size=30),
    spr('brokenHeart', 'assets/icons/mistake.png', 465, 1260, 150, 150),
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
    dict(bgfull('assets/bg/bg_pop.jpg'), under=True),
    btn('homeBtn2', 'blue', 202, 1250, 676, 144, 'pauseHome', label={'text': 'HOME', 'size': 56}),
  ]))

# ------------------------------------------------------------------ no lives (daily lock)
save('nolives', dict(kind='popup', openSound='wrong', preview={'countdown': '05:12:44', 'lifeCost': 60, 'pointCost': 100},
  objects=[
    bgfull('assets/bg/bg_pop.jpg'),
    back('backBtn', 'closeHome'),
    txt('nlTitle', 'NO LIVES LEFT', 60, 220, 960, 120, 'title', size=88),
    spr('nlHeart', 'assets/icons/heart_off.png', 390, 420, 300, 280),
    nine('timerCard', 'tile_white', 190, 820, 700, 260, 0.9, children=[
        txt('nlLbl', 'FREE LIVES BACK IN', 0, 40, 700, 60, 'small', size=38), txt('nlTime', '{{countdown}}', 0, 100, 700, 120, 'head', size=96)]),
    txt('nlMsg', 'Buy a life to keep playing today. Bought lives never run out and keep between days.', 110, 1120, 860, 150, 'headW', size=38, wrap=True, overflow='shrink'),
    btn('buy', 'green', 210, 1320, 660, 170, 'buyAndPlay', label={'text': 'BUY A LIFE', 'sub': '{{lifeCost}} coins  ·  −{{pointCost}} points', 'size': 60, 'subSize': 30}, idle={'anim': 'breathe', 'amt': 1.03}),
  ]))

# ------------------------------------------------------------------ shop
save('shop', dict(kind='popup', preview={'coins': 240, 'lifeCost': 60, 'pointCost': 100, 'boughtLives': 0, 'hintCost': 30},
  objects=[
    bgfull('assets/bg/bg_pop.jpg'),
    back('backBtn', 'close'),
    coinPill('coinBar', 744, 48),
    txt('shopTitle', 'SHOP', 140, 150, 800, 120, 'title', size=96),
    nine('lifeCard', 'tile_white', 90, 330, 900, 420, 0.9, children=[
        spr('icon', 'assets/icons/heart.png', 50, 90, 240, 224),
        txt('lifeTitle', 'EXTRA LIFE', 320, 70, 540, 80, 'head', size=64, align='left'),
        txt('lifeInfo', 'Never runs out, keeps between days.\nCosts {{pointCost}} leaderboard points.', 320, 150, 540, 120, 'body', size=32, align='left', wrap=True),
        btn('buy', 'green', 320, 280, 360, 110, 'buyLife', label={'text': '   {{lifeCost}}', 'size': 52}, children=[spr('buyCoin', 'assets/icons/coin.png', 90, 22, 66, 66)]),
        txt('owned', 'You have {{boughtLives}}', 690, 300, 180, 70, 'small', size=28)]),
    nine('hintCard', 'tile_white', 90, 790, 900, 300, 0.9, children=[
        nine('hintArtBack', 'tile_blue', 50, 40, 220, 220, 0.9, children=[spr('hintArt', 'assets/icons/hint.png', 70, 50, 80, 115)]),
        txt('hintTitle', 'HINTS', 320, 50, 540, 80, 'head', size=60, align='left'),
        txt('hintInfo', 'Tap the lamp during a level: the chosen letter is revealed. {{hintCost}} coins each.', 320, 120, 540, 140, 'body', size=32, align='left', wrap=True)]),
    btn('shopBack', 'green', 290, 1500, 500, 160, 'close', label={'text': '‹  BACK', 'size': 60}),
  ]))

def panel(h):
    return nine('panel', 'tile_white', 90, (1920 - h) // 2, 900, h, 1.4)
save('confirmreset', dict(kind='popup', objects=[
    panel(700),
    txt('crTitle', 'RESET GAME?', 140, 680, 800, 100, 'head', size=70),
    txt('crMsg', 'Your levels start again from level 1. Coins, leaderboard points and lives stay.', 170, 790, 740, 200, 'body', size=38, wrap=True),
    btn('crYes', 'red', 170, 1030, 360, 140, 'doReset', label={'text': 'RESET', 'size': 52}),
    btn('crNo', 'blue', 550, 1030, 360, 140, 'close', label={'text': 'CANCEL', 'size': 52}),
  ]))
save('howto', dict(kind='popup', objects=[
    panel(1180),
    txt('htTitle', 'HOW TO PLAY', 140, 420, 800, 100, 'head', size=72),
    grp('demo', 140, 540, 800, 340),
    txt('ht1', 'Every letter of the quote has a number. The same number is always the same letter.', 150, 900, 780, 150, 'body', size=36, wrap=True),
    txt('ht2', 'Tap a box, then type its letter. A wrong letter costs a mistake.', 150, 1060, 780, 110, 'body', size=36, wrap=True),
    btn('htOk', 'green', 340, 1210, 400, 140, 'close', label={'text': 'GOT IT', 'size': 56}),
  ]))
print('scenes ok')
