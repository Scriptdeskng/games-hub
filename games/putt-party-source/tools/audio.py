# Picks sounds from our three packs (sfx1 UI SFX Mega Pack, sfx2 BaykalArts HyperCasual, sfx3 Mad Broklis
# Hyper Casual) and converts them to mp3 for the game. Writes src/audio_manifest.json.
import csv, json, subprocess, sys, os
UP = '/home/claude/up'; OUT = '/home/claude/golf/game/assets/audio'; SRC = '/home/claude/golf/game/src'
idx = {}
for p in ('sfx1', 'sfx2', 'sfx3'):
    for line in open(f'{UP}/{p}.tsv'):
        h, path = line.rstrip('\n').split('\t')
        if not path.endswith('.meta'): idx[path] = f'{UP}/{p}/{h}/asset'
def find(suffix):
    m = [k for k in idx if k.endswith(suffix)]
    assert len(m) == 1, (suffix, m[:5]); return idx[m[0]]
SFX = {
  'putt': '/good_hit_1.wav', 'puttHard': '/good_hit_3.wav', 'swing': 'Swishes/Swish03.wav',
  'bounce': 'hit_bump_2.wav', 'bounce2': 'hit_bump_4.wav', 'post': 'hit_bump_1.wav', 'mill': 'hit_bump_5.wav',
  'cup': '/ding_1.wav', 'cupBig': 'success_2.wav', 'ace': 'levelup_1.wav', 'lip': '/pop_1.wav',
  'splash': 'Bubless/ImpactBubbles02.wav', 'bubbles': 'Bubless/TonalBubbles02.wav', 'sand': 'Footsteps/Footsteps01.wav',
  'coin': 'Collectible/Collectible02.wav', 'coinBig': 'Purchase/coins_10.wav', 'button': '/click_1.wav', 'popup': '/pop_2.wav',
  'denied': '/error_02.wav', 'charge': 'Swipes/Swipe01.wav', 'bonus': 'Collectible/Collectible05.wav', 'tick': '/click_4.wav',
  'win': 'Events/Wins/Win02.wav', 'lose': 'Events/Defeats/Lose02.wav', 'star': 'Collectible/Collectible04.wav',
  'voiceWow': 'Emotions/Wow/Wow03.wav', 'voiceOh': 'Emotions/Oh/Oh02.wav', 'voiceCool': 'Phrases/Cool/Cool01.wav', 'voiceVictory': 'Phrases/Victory/Victory04.wav',
  'voiceFail': 'Emotions/Fail/Fail02.wav', 'voiceStart': 'Phrases/Start/Start01.wav', 'voiceJoy': 'Emotions/Joy/Joy03.wav',
}
MUSIC = {'menu': 'Calm_LOOP_1.wav', 'meadow': 'Casual_game_LOOP_2.wav', 'beach': 'Casual_game_LOOP_3.wav',
         'canyon': 'Casual_game_LOOP_1.wav', 'party': 'Music/HyperCasualPack_MainMusic.wav'}
man = {'sfx': {}, 'music': {}}
def dur(f):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))
for k, s in SFX.items():
    src = find(s); out = f'{OUT}/{k}.mp3'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', src, '-ac', '1', '-ar', '44100', '-b:a', '96k', out], check=True)
    man['sfx'][k] = f'{k}.mp3'
for k, s in MUSIC.items():
    src = find(s); out = f'{OUT}/music_{k}.mp3'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', src, '-ac', '2', '-ar', '44100', '-b:a', '128k', out], check=True)
    man['music'][k] = {'file': f'music_{k}.mp3', 'duration': round(dur(src), 4)}
json.dump(man, open(f'{SRC}/audio_manifest.json', 'w'), indent=1)
print(len(man['sfx']), 'sfx', len(man['music']), 'music')
