# Writes Word Bunch's scenes/*.json. Layouts follow the asset kit's "UI Portrait" presets
# (resources/templates/UI Portrait: Game Menu, Level Complete Ver. 2, Game Over Ver. 1, Settings, Shop), scaled to 1080x1920.
import json, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'scenes'); os.makedirs(OUT, exist_ok=True)
TS = [72, 76, 80, 74]                      # 9-slice of Hitapps' white rounded tile (btn_white.png)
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
def coinPill(id, x, y): return nine(id, 'tile', x, y, 300, 112, 0.42, children=[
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

# ------------------------------------------------------------------ menu  (preset "Game Menu")
# small button top-left / gear top-right, logo, big round play, one wide button, row of small round buttons
save('menu', dict(kind='screen', music='main', background={'color': '#58aef5'}, preview={'livesNote': '3 free lives today', 'level': 12, 'coins': 150},
  objects=[
    bgfull('assets/bg/bg_menu.jpg'),
    grp('top', 0, 0, 1080, 190, anchor='stretch-x top', children=[
        dict(coinPill('coinBar', 36, 46), anchor='top-left'),
        btn('gear', 'plain', 914, 40, 130, 130, 'settings', icon={'src': 'assets/icons/settings.png', 'scale': 1}, anchor='top-right')]),
    spr('logo', 'assets/ui/logo.png', 90, 190, 900, 412, enter={'anim': 'elasticIn', 'dur': 0.9}, idle={'anim': 'bob', 'px': 10, 'dur': 2.6}),
    spr('playGlow', 'assets/fx/shine.png', 290, 640, 500, 500, opacity=0.7),
    btn('play', 'roundBlue', 375, 725, 330, 330, 'play', icon={'src': 'assets/icons/play.png', 'scale': 0.5}, enter={'anim': 'popIn', 'delay': 0.35}, idle={'anim': 'breathe', 'amt': 1.05, 'dur': 0.9}),
    nine('levelPill', 'tile_blue', 330, 1060, 420, 124, 0.5, children=[txt('levelText', 'LEVEL {{level}}', 20, 16, 380, 90, 'btnBlue', size=58)]),
    btn('howBtn', 'white', 290, 1185, 500, 150, 'howTo', label={'text': 'HOW TO PLAY', 'size': 46}, enter={'anim': 'popIn', 'delay': 0.5}),
    nine('livesPanel', 'tile', 220, 1370, 640, 190, 0.5, children=[
        grp('menuHearts', 0, 20, 640, 100), txt('livesNote', '{{livesNote}}', 20, 112, 600, 50, 'small', size=30)]),
    grp('bottom', 0, 1660, 1080, 200, anchor='stretch-x bottom', children=[
        btn('soundBtn', 'roundBlue', 165, 20, 160, 160, 'toggleSound', icon={'src': 'assets/icons/sound.png', 'scale': 0.42}),
        btn('musicBtn', 'roundBlue', 355, 20, 160, 160, 'toggleMusic', icon={'src': 'assets/icons/music.png', 'scale': 0.42}),
        btn('shopBtn', 'roundOrange', 565, 20, 160, 160, 'openShop', icon={'src': 'assets/icons/shop.png', 'scale': 0.44}),
        btn('helpBtn', 'roundBlue', 755, 20, 160, 160, 'howTo', label={'text': '?', 'size': 84})]),
  ]))

# ------------------------------------------------------------------ game
save('game', dict(kind='screen', music='main', background={'color': '#58aef5'},
  preview={'level': 12, 'coins': 150, 'groupsText': '1 / 4', 'hintCost': 30},
  objects=[
    bgfull('assets/bg/bg_1.jpg'),
    grp('hud', 0, 0, 1080, 300, anchor='stretch-x top', children=[
        btn('pauseBtn', 'plain', 30, 40, 130, 130, 'pause', icon={'src': 'assets/icons/settings.png', 'scale': 1}, anchor='top-left'),
        nine('levelPill', 'tile_blue', 350, 44, 380, 124, 0.5, children=[txt('levelLabel', 'LEVEL {{level}}', 20, 16, 340, 90, 'btnBlue', size=56)]),
        dict(coinPill('coinBar', 750, 50), anchor='top-right'),
        nine('livesPill', 'tile', 30, 180, 330, 100, 0.4, anchor='top-left', children=[grp('gameHearts', 0, 12, 330, 70)]),
        nine('groupsPill', 'tile', 720, 180, 330, 100, 0.4, anchor='top-right', children=[
            txt('groupsLabel', 'GROUPS', 34, 22, 160, 56, 'small', size=30, align='left'),
            txt('groupsText', '{{groupsText}}', 170, 16, 140, 66, 'hud', size=46, align='right')])]),
    grp('board', 40, 310, 1000, 1180),
    nine('triesRow', 'tile', 220, 1500, 640, 150, 0.42, children=[
        txt('triesLabel', 'MISTAKES LEFT', 20, 22, 600, 44, 'small', size=30), grp('triesDots', 20, 62, 600, 64)]),
    grp('tools', 0, 1650, 1080, 230, anchor='stretch-x bottom', children=[
        btn('shuffleBtn', 'roundWhite', 90, 20, 190, 190, 'shuffle', icon={'src': 'assets/icons/shuffle.png', 'scale': 0.5}, sound='booster'),
        btn('trashBtn', 'roundWhite', 445, 20, 190, 190, 'trash', visible=False, sound='booster', children=[
            spr('trashIcon', 'assets/icons/trash.png', 55, 45, 80, 88)]),
        btn('hintBtn', 'roundWhite', 800, 20, 190, 190, 'hint', icon={'src': 'assets/icons/lamp.png', 'scale': 0.5}, sound='hint', children=[
            nine('hintCostBack', 'tile_blue', 40, 150, 110, 64, 0.26, children=[
                spr('hintCoin', 'assets/icons/coin.png', 2, 6, 52, 52), txt('hintCost', '{{hintCost}}', 50, 8, 56, 48, 'btnBlue', size=34)])])]),
  ]))

# ------------------------------------------------------------------ win  (preset "Level Complete Ver. 2")
# back arrow; "LEVEL n / COMPLETE"; three stars; SCORE + BEST cards; "YOU GOT" circle overlapping; replay + NEXT
save('win', dict(kind='popup', openSound='bonus', preview={'lvl': 12, 'score': 420, 'best': 420, 'earned': 20, 'statLine': '4 groups  ·  no mistakes'},
  objects=[
    bgfull('assets/bg/bg_pop.jpg'),
    spr('rays', 'assets/fx/rays.png', 90, 120, 900, 870, opacity=0),
    back('homeBtn', 'home'),
    coinPill('coinBar', 744, 48),
    txt('winLevel', 'LEVEL {{lvl}}', 140, 120, 800, 110, 'title', size=96),
    spr('ribbon', 'assets/ui/ribbon.png', 230, 240, 620, 336),
    txt('winComplete', 'COMPLETE!', 330, 310, 420, 110, 'headW', size=66),
    spr('s1', 'assets/icons/star.png', 180, 560, 220, 212), spr('s2', 'assets/icons/star.png', 425, 500, 240, 232), spr('s3', 'assets/icons/star.png', 680, 560, 220, 212),
    nine('scoreCard', 'tile', 90, 830, 440, 280, 0.5, children=[txt('scoreLbl', 'SCORE', 0, 40, 440, 60, 'small', size=40), txt('scoreVal', '{{score}}', 0, 100, 440, 100, 'head', size=80)]),
    nine('bestCard', 'tile', 550, 830, 440, 280, 0.5, children=[txt('bestLbl', 'BEST', 0, 40, 440, 60, 'small', size=40), txt('bestVal', '{{best}}', 0, 100, 440, 100, 'head', size=80)]),
    grp('gotBadge', 390, 1040, 300, 300, children=[
        spr('gotBack', 'assets/ui/circle_white.png', 0, 0, 300, 300),
        txt('gotLbl', 'YOU GOT', 0, 72, 300, 50, 'small', size=34),
        txt('gotVal', '+{{earned}}', 34, 120, 160, 90, 'head', size=70, align='right'),
        spr('earnCoin', 'assets/icons/coin.png', 196, 126, 78, 78)]),
    txt('statLine', '{{statLine}}', 90, 1365, 900, 60, 'headW', size=40),
    btn('homeSq', 'white', 150, 1480, 230, 190, 'home', icon={'src': 'assets/icons/back.png', 'scale': 0.55}),
    btn('next', 'green', 400, 1480, 530, 190, 'next', label={'text': 'NEXT  ›', 'size': 72}, idle={'anim': 'breathe', 'amt': 1.04, 'dur': 0.9}),
  ]))

# ------------------------------------------------------------------ fail  (preset "Game Over Ver. 1")
# title; two round stats; action button; TRY AGAIN
save('fail', dict(kind='popup', openSound='fail', preview={'failMsg': 'Keep this board with 2 more mistakes allowed, or start it again.', 'groupsText': '2 / 4', 'lifeCost': 60},
  objects=[
    bgfull('assets/bg/bg_pop.jpg'),
    txt('failTitle', 'OUT OF MISTAKES', 60, 110, 960, 120, 'title', size=84),
    grp('heart', 340, 250, 400, 400, children=[
        spr('heartBack', 'assets/ui/heart_back.png', 0, 0, 400, 400),
        spr('heartL', 'assets/ui/heart_l.png', 70, 60, 163, 286), spr('heartR', 'assets/ui/heart_r.png', 200, 60, 183, 286)]),
    grp('stat1', 170, 690, 300, 300, children=[spr('stat1Back', 'assets/ui/circle_white.png', 0, 0, 300, 300),
        txt('stat1Lbl', 'GROUPS', 0, 78, 300, 50, 'small', size=34), txt('stat1Val', '{{groupsText}}', 0, 125, 300, 90, 'head', size=70)]),
    grp('stat2', 610, 690, 300, 300, children=[spr('stat2Back', 'assets/ui/circle_white.png', 0, 0, 300, 300),
        txt('stat2Lbl', 'LIVES', 0, 78, 300, 50, 'small', size=34), grp('failHearts', 30, 135, 240, 70)]),
    txt('msg', '{{failMsg}}', 110, 1030, 860, 150, 'headW', size=40, wrap=True, overflow='shrink'),
    btn('continue', 'green', 190, 1220, 700, 190, 'buyContinue', label={'text': '+2 MISTAKES', 'sub': '{{lifeCost}} coins  ·  −{{pointCost}} points', 'size': 62, 'subSize': 32}, idle={'anim': 'breathe', 'amt': 1.03}),
    btn('giveUp', 'orange', 240, 1450, 600, 170, 'giveUp', label={'text': 'TRY AGAIN', 'sub': 'uses a life', 'size': 56, 'subSize': 30}),
  ]))

# ------------------------------------------------------------------ no lives (daily lock)
save('nolives', dict(kind='popup', openSound='warn', preview={'countdown': '05:12:44', 'lifeCost': 60, 'pointCost': 100},
  objects=[
    bgfull('assets/bg/bg_pop.jpg'),
    back('backBtn', 'closeHome'),
    txt('nlTitle', 'NO LIVES LEFT', 60, 150, 960, 120, 'title', size=88),
    grp('cal', 290, 300, 500, 470, children=[
        spr('calL', 'assets/ui/cal_l.png', 0, 10, 246, 447), spr('calR', 'assets/ui/cal_r.png', 262, 10, 230, 447)]),
    nine('timerCard', 'tile', 190, 820, 700, 260, 0.5, children=[
        txt('nlLbl', 'FREE LIVES BACK IN', 0, 40, 700, 60, 'small', size=38), txt('nlTime', '{{countdown}}', 0, 100, 700, 120, 'head', size=96)]),
    txt('nlMsg', 'Buy a life to keep playing today. Bought lives never run out and keep between days.', 110, 1120, 860, 150, 'headW', size=38, wrap=True, overflow='shrink'),
    btn('buy', 'gold', 210, 1320, 660, 190, 'buyAndPlay', label={'text': 'BUY A LIFE', 'sub': '{{lifeCost}} coins  ·  −{{pointCost}} points', 'size': 62, 'subSize': 32}, idle={'anim': 'breathe', 'amt': 1.03}),
  ]))

# ------------------------------------------------------------------ settings  (preset "Settings")
# back arrow, title, MUSIC / SOUND toggles, one wide button (reset), BACK at the bottom
def toggle(id, label, y, call): return grp(id + 'Row', 190, y, 700, 150, children=[
    dict(type='sprite', id=id + 'Icon', src=f'assets/icons/{id}.png', x=0, y=25, w=100, h=100, style={'filter': 'drop-shadow(0 4px 0 #1b4f9c)'}),
    txt(id + 'Lbl', label, 130, 30, 260, 90, 'headW', size=58, align='left'),
    btn(id + 'Toggle', 'plain', 450, 20, 250, 110, call, sound='booster', children=[
        nine(id + 'Track', 'tile_green', 0, 0, 250, 110, 0.4), spr(id + 'Knob', 'assets/ui/circle_white.png', 136, 2, 106, 106),
        txt(id + 'State', 'ON', 30, 22, 110, 66, 'btnGreen', size=42)])])
save('pause', dict(kind='popup', objects=[
    bgfull('assets/bg/bg_pop.jpg'),
    back('backBtn', 'resume'),
    txt('setTitle', 'SETTINGS', 140, 150, 800, 120, 'title', size=92),
    toggle('music', 'MUSIC', 420, 'toggleMusic'),
    toggle('sound', 'SOUND', 620, 'toggleSound'),
    btn('resetBtn', 'red', 240, 880, 600, 160, 'askReset', label={'text': 'RESET GAME', 'size': 52}),
    btn('homeBtn2', 'blue', 240, 1080, 600, 160, 'pauseHome', label={'text': 'HOME', 'size': 56}),
    btn('resume', 'green', 290, 1500, 500, 170, 'resume', label={'text': '‹  BACK', 'size': 60}),
  ]))

# ------------------------------------------------------------------ shop  (preset "Shop")
save('shop', dict(kind='popup', preview={'coins': 240, 'lifeCost': 60, 'pointCost': 100, 'boughtLives': 0},
  objects=[
    bgfull('assets/bg/bg_pop.jpg'),
    back('backBtn', 'close'),
    coinPill('coinBar', 744, 48),
    txt('shopTitle', 'SHOP', 140, 150, 800, 120, 'title', size=96),
    nine('lifeCard', 'tile', 90, 330, 900, 420, 0.5, children=[
        spr('icon', 'assets/icons/heart.png', 50, 90, 240, 210),
        txt('lifeTitle', 'EXTRA LIFE', 320, 70, 540, 80, 'head', size=64, align='left'),
        txt('lifeInfo', 'Never runs out, keeps between days.\nCosts {{pointCost}} leaderboard points.', 320, 150, 540, 120, 'body', size=32, align='left', wrap=True),
        btn('buy', 'gold', 320, 280, 360, 110, 'buyLife', label={'text': '   {{lifeCost}}', 'size': 52}, children=[spr('buyCoin', 'assets/icons/coin.png', 90, 22, 66, 66)]),
        txt('owned', 'You have {{boughtLives}}', 690, 300, 180, 70, 'small', size=28)]),
    nine('hintCard', 'tile', 90, 790, 900, 300, 0.5, children=[
        spr('hintArt', 'assets/ui/hint_art.png', 50, 40, 220, 220),
        txt('hintTitle', 'HINTS', 320, 50, 540, 80, 'head', size=60, align='left'),
        txt('hintInfo', 'Tap the lamp during a level: a right word joins its group. {{hintCost}} coins each.', 320, 120, 540, 140, 'body', size=32, align='left', wrap=True)]),
    nine('earnCard', 'tile_sky', 90, 1130, 900, 220, 0.5, children=[
        spr('earnCoin', 'assets/icons/coin.png', 60, 50, 120, 120),
        txt('earnInfo', 'Win levels to earn coins: more for no mistakes, a bonus every 10 levels.', 220, 30, 640, 160, 'body', size=34, align='left', wrap=True)]),
    btn('shopBack', 'green', 290, 1500, 500, 170, 'close', label={'text': '‹  BACK', 'size': 60}),
  ]))

# ------------------------------------------------------------------ small popups
def panel(h=760, y=None):
    y = y if y is not None else (1920 - h) // 2
    return nine('panel', 'tile', 90, y, 900, h, 0.6)
save('confirmreset', dict(kind='popup', objects=[
    panel(700),
    txt('crTitle', 'RESET GAME?', 140, 680, 800, 100, 'head', size=70),
    txt('crMsg', 'Your levels start again from level 1. Coins, leaderboard points and lives stay.', 170, 790, 740, 200, 'body', size=38, wrap=True),
    btn('crYes', 'red', 170, 1030, 360, 150, 'doReset', label={'text': 'RESET', 'size': 52}),
    btn('crNo', 'blue', 550, 1030, 360, 150, 'close', label={'text': 'CANCEL', 'size': 52}),
  ]))
save('howto', dict(kind='popup', objects=[
    panel(1180),
    txt('htTitle', 'HOW TO PLAY', 140, 420, 800, 100, 'head', size=72),
    grp('demo', 140, 530, 800, 380),
    txt('ht1', 'Tap two words that belong together to join them. Join every word with its category card.', 150, 920, 780, 150, 'body', size=36, wrap=True),
    txt('ht2', 'A wrong pair costs a mistake. Words that fit no group go in the bin.', 150, 1080, 780, 110, 'body', size=36, wrap=True),
    btn('htOk', 'green', 340, 1220, 400, 150, 'close', label={'text': 'GOT IT', 'size': 56}),
  ]))
print('scenes ok')
