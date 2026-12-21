# Generates data/levels.json for Word Bunch from tools/bunch_cats.py (seeded, so the same every time).
import json, random, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from bunch_cats import CATS
SPR = sys.argv[1] if len(sys.argv) > 1 else None
rng = random.Random(20261216)
cats = [dict(name=n, icon=i, fam=f, words=w) for n, i, f, w in CATS]
for c in cats:
    assert len(c['words']) >= 6, c['name']
    if SPR: assert os.path.exists(f"{SPR}/{c['icon']}.png"), c['icon']
allw = lambda c: set(c['words'])

def shape(n):
    if n <= 2: return [3, 3], 0
    if n == 3: return [3, 3, 3], 0
    if n <= 6: return [4, 4, 4], 0
    if n <= 15: return [4, 4, 4, 4], 0
    if n <= 40: return [4, 4, 4, 4], 1
    if n % 10 == 0: return [4] * 6, 1
    if n <= 80: return [4, 4, 4, 4, 4], 1
    return sorted([rng.choice([4, 4, 5]) for _ in range(5)], reverse=True), 2

used = {c['name']: 0 for c in cats}
levels = []
for n in range(1, 301):
    sizes, decoys = shape(n)
    for attempt in range(500):
        order = sorted(cats, key=lambda c: (used[c['name']], rng.random()))
        pick, fams = [], set()
        for c in order:
            if c['fam'] in fams: continue
            if any(allw(c) & allw(p) for p in pick): continue
            pick.append(c); fams.add(c['fam'])
            if len(pick) == len(sizes): break
        if len(pick) == len(sizes): break
    groups, taken = [], set()
    for c, k in zip(pick, sizes):
        # no word may belong to another chosen category, and no category name may be a word on the board
        pool = [w for w in c['words'] if not any(w in p['words'] for p in pick if p is not c) and w not in taken]
        ws = rng.sample(pool, k); taken |= set(ws)
        groups.append(dict(name=c['name'], icon=c['icon'], words=ws)); used[c['name']] += 1
    dec = []
    others = [c for c in cats if c['fam'] not in fams]
    rng.shuffle(others)
    for c in others:
        if len(dec) >= decoys: break
        cand = [w for w in c['words'] if w not in taken and not any(w in p['words'] for p in pick)]
        if cand: w = rng.choice(cand); dec.append(w); taken.add(w)
    levels.append(dict(groups=groups, decoys=dec))
json.dump(levels, open(os.path.join(os.path.dirname(__file__), '..', 'data', 'levels.json'), 'w'), separators=(',', ':'))
print(len(levels), 'levels', len(cats), 'categories; uses min/max', min(used.values()), max(used.values()))
print(json.dumps(levels[0])); print(json.dumps(levels[44]))
