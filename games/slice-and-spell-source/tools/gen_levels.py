#!/usr/bin/env python3
"""Level generator for the word-linking game.
Each level: a set of letters (from one common "base" word) + a small crossword of common words made
from those letters. Every other real word that can be made from the letters is a bonus word.
Output: levels.json (list of {letters, words:[{w,r,c,d}], rows, cols, bonus:[...] }).
"""
import json, random, re, sys
from collections import Counter
from wordfreq import zipf_frequency

random.seed(20261127)
DICT = set(w.strip() for w in open('node_modules/word-list/words.txt') if re.fullmatch(r'[a-z]{3,7}', w.strip()))
BAD = set(json.load(open('node_modules/naughty-words/en.json')))
BAD |= {w for w in DICT if any(b in w for b in ('fuck', 'shit', 'cunt', 'nigg', 'fag', 'slut', 'whore', 'rape', 'dick', 'cock', 'tits', 'anal', 'anus', 'porn', 'sex', 'nazi', 'kill', 'drug'))}
BAD |= {'gay', 'hell', 'damn', 'ass', 'arse', 'piss', 'crap', 'dam', 'bra', 'sexy', 'nude', 'nudes', 'kink', 'xxx', 'god', 'gods', 'jesus', 'satan', 'devil', 'bomb', 'gun', 'guns', 'die', 'dies', 'died', 'dead', 'death', 'murder', 'suicide', 'beer', 'wine', 'drunk', 'booze', 'weed', 'hemp', 'opium', 'nun', 'nuns', 'pope', 'dope', 'junk', 'jail', 'tit', 'hoe', 'hoes', 'pimp', 'butt', 'poop', 'pee', 'fart', 'cum', 'wank', 'bum', 'homo', 'lesbo', 'dyke', 'spic', 'chink', 'kike', 'jap', 'paki', 'wop', 'gook', 'coon', 'retard', 'idiot', 'moron', 'stupid', 'ugly', 'fat', 'abuse', 'slave', 'slaves', 'hitler', 'thug', 'thugs'}
DICT -= BAD

def z(w): return zipf_frequency(w, 'en')
# Common words the player must find: in the dictionary and frequent in real use.
# SCOWL's common tiers (10+20) keep proper names, abbreviations and slang in separate lists.
JUNK = {'hes', 'ken', 'bob', 'don', 'con', 'sic', 'thy', 'ups', 'ion', 'per', 'via', 'nor', 'ugh', 'huh', 'cam', 'pro', 'mum', 'mod', 'lab', 'max', 'mic', 'pic', 'pub', 'app', 'doc', 'hmm', 'ooh', 'aye', 'nay', 'thee', 'thou', 'hath', 'doth', 'ere', 'ain'}
SCOWL_COMMON = set(open('scowl_common.txt').read().split())
COMMON = {w for w in SCOWL_COMMON if z(w) >= 3.0} - BAD - JUNK
# Bonus words: any reasonable dictionary word (not ultra-obscure), plus SCOWL's tier 35.
BONUS_OK = ({w for w in DICT if z(w) >= 1.0} | set(open('scowl_35.txt').read().split())) - BAD

def can_make(word, pool):
    c = Counter(word)
    return all(pool[k] >= v for k, v in c.items())

# ---------------- crossword layout ----------------
def place_all(words, max_rows, max_cols, tries=60):
    best = None
    for t in range(tries):
        order = [words[0]] + random.sample(words[1:], len(words) - 1)
        grid = {}
        placed = []
        def put(w, r, c, d):
            for i, ch in enumerate(w):
                rr, cc = (r, c + i) if d == 'h' else (r + i, c)
                grid[(rr, cc)] = ch
            placed.append((w, r, c, d))
        put(order[0], 0, 0, 'h')
        ok = True
        for w in order[1:]:
            cands = []
            for (pw, pr, pc, pd) in placed:
                for i, ch in enumerate(pw):
                    for j, wc in enumerate(w):
                        if ch != wc: continue
                        d = 'v' if pd == 'h' else 'h'
                        cr, cc = (pr, pc + i) if pd == 'h' else (pr + i, pc)
                        r0, c0 = (cr - j, cc) if d == 'v' else (cr, cc - j)
                        if fits(grid, w, r0, c0, d):
                            cands.append((r0, c0, d))
            if not cands: ok = False; break
            # prefer placements that keep the grid compact and add crossings
            def score(p):
                g2 = dict(grid)
                r0, c0, d = p
                for i, ch in enumerate(w):
                    g2[(r0, c0 + i) if d == 'h' else (r0 + i, c0)] = ch
                rs = [k[0] for k in g2]; cs = [k[1] for k in g2]
                h, wd = max(rs) - min(rs) + 1, max(cs) - min(cs) + 1
                return (max(h / max_rows, wd / max_cols), h * wd) , random.random()
            cands.sort(key=score)
            put(w, *cands[0])
        if not ok: continue
        rs = [k[0] for k in grid]; cs = [k[1] for k in grid]
        h, wd = max(rs) - min(rs) + 1, max(cs) - min(cs) + 1
        if h > max_rows or wd > max_cols: continue
        area = h * wd
        if best is None or area < best[0]:
            best = (area, [(w, r - min(rs), c - min(cs), d) for (w, r, c, d) in placed], h, wd)
    return best

def fits(grid, w, r0, c0, d):
    for i, ch in enumerate(w):
        r, c = (r0, c0 + i) if d == 'h' else (r0 + i, c0)
        g = grid.get((r, c))
        if g is not None and g != ch: return False
        if g is None:
            # no side-by-side neighbours (keeps it a proper crossword)
            n1, n2 = ((r - 1, c), (r + 1, c)) if d == 'h' else ((r, c - 1), (r, c + 1))
            if n1 in grid or n2 in grid: return False
    # cells before/after the word must be empty
    before = (r0, c0 - 1) if d == 'h' else (r0 - 1, c0)
    after = (r0, c0 + len(w)) if d == 'h' else (r0 + len(w), c0)
    if before in grid or after in grid: return False
    # must not run fully along an existing word (all cells already filled)
    if all(((r0, c0 + i) if d == 'h' else (r0 + i, c0)) in grid for i in range(len(w))): return False
    return True

# ---------------- level plan ----------------
def plan(n):
    """letters, number of words, grid limits for level n (1-based)."""
    if n <= 3: L, k = 3 + (n >= 2), 2 + (n >= 3)
    elif n <= 12: L, k = 4, 3 + (n >= 8)
    elif n <= 40: L, k = 5, 4 + (n >= 22) + (n >= 32)
    elif n <= 120: L, k = 6, 5 + (n >= 70) + (n >= 100)
    else: L, k = 7, 6 + (n >= 200) + (n >= 300)
    return L, k

def make_level(n, used_bases):
    L, k = plan(n)
    bases = [w for w in COMMON if len(w) == L and w not in used_bases and len(set(w)) >= L - 1]
    random.shuffle(bases)
    for base in bases:
        pool = Counter(base)
        subs = sorted({w for w in COMMON if len(w) >= 3 and w != base and can_make(w, pool)}, key=lambda w: -z(w))
        if len(subs) < k - 1: continue
        # mostly common words; a mix of lengths, longer words in later levels
        top = subs[:max(k * 3, 10)]
        for attempt in range(25):
            pick = [base] + random.sample(top, k - 1)
            lay = place_all(pick, max_rows=8 if L <= 5 else 9, max_cols=9 if L <= 6 else 10)
            if lay:
                area, placed, h, wd = lay
                bonus = sorted(w for w in BONUS_OK if len(w) >= 3 and w not in pick and can_make(w, pool))
                letters = list(base); random.shuffle(letters)
                if ''.join(letters) in pick: random.shuffle(letters)
                used_bases.add(base)
                return {'letters': ''.join(letters).upper(), 'rows': h, 'cols': wd,
                        'words': [{'w': w.upper(), 'r': r, 'c': c, 'd': d} for (w, r, c, d) in placed],
                        'bonus': [b.upper() for b in bonus]}
    raise RuntimeError(f'no level {n}')

if __name__ == '__main__':
    N = int(sys.argv[1]) if len(sys.argv) > 1 else 400
    used = set(); out = []
    # level 1 is the tutorial: hand-picked
    for n in range(1, N + 1):
        out.append(make_level(n, used))
        if n % 50 == 0: print(n, file=sys.stderr)
    json.dump(out, open('levels.json', 'w'), separators=(',', ':'))
    print('levels', len(out), 'common', len(COMMON), 'bonus dict', len(BONUS_OK))
