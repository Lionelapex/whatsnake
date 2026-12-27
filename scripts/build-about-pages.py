#!/usr/bin/env python3
"""Puts fresh numbers into the project pages in public/about: the map of reports and the list of snakes with few photos.

    python3 scripts/build-about-pages.py

Run it after data/regions.json or ml/photos.csv.gz changes. It only replaces the parts between the BUILD markers.
"""
import collections
import csv
import gzip
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
load = lambda p: json.loads((ROOT / p).read_text(encoding='utf-8'))
FEW = 40
PUFF_ADDER = '30851'
# Round 4 also learned from some photos that are not on the public list. How many, for each dangerous snake.
EXTRA = {'95800': 32, '30861': 29, '30477': 28, '116499': 23, '31007': 19, '73701': 17, '116502': 16, '94806': 12, '30456': 11, '31037': 7,
         '797722': 6, '30820': 6, '30405': 6, '30810': 6, '31085': 4, '30857': 3, '30662': 2, '30652': 2, '32152': 1, '30488': 1, '30486': 1}
BINS = [(50_000, 5), (5_000, 4), (1_000, 3), (100, 2), (0, 1)]


def put(page, name, text):
    file = ROOT / 'public/about' / page
    old = file.read_text(encoding='utf-8')
    new, n = re.subn(rf'(<!-- BUILD {name} -->).*?(<!-- END {name} -->)', lambda m: f'{m[1]}\n{text}\n{m[2]}', old, flags=re.S)
    assert n == 1, f'{page}: no place for {name}'
    file.write_text(new, encoding='utf-8')


def points(ring):
    x = y = 0
    out = []
    for i in range(0, len(ring), 2):
        x, y = x + ring[i], y + ring[i + 1]
        out.append((x, -y))
    return out


def simplify(p, gap):
    """Douglas-Peucker without recursion: drops points that lie closer than `gap` to a straight line."""
    keep, todo = {0, len(p) - 1}, [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        (x1, y1), (x2, y2) = p[a], p[b]
        length = ((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5
        far, at = 0, None
        for i in range(a + 1, b):
            x, y = p[i]
            d = abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / length if length else ((x - x1) ** 2 + (y - y1) ** 2) ** 0.5
            if d > far:
                far, at = d, i
        if far > gap:
            keep.add(at)
            todo += [(a, at), (at, b)]
    return [p[i] for i in sorted(keep)]


# ---- the map ----
shapes, reports = collections.defaultdict(list), collections.Counter()
for r in load('data/regions.json')['regions']:
    reports[r['country']] += sum(r['snakes'].values())
    for ring in r['rings']:
        p = points(ring)
        half = len(p) // 2  # a closed ring has no straight line from first to last point, so do it in two halves
        q = simplify(p[:half + 1], 9)[:-1] + simplify(p[half:], 9)
        if len(q) > 3:
            shapes[r['country']].append('M' + 'L'.join(f'{round(x / 4)} {round(y / 4)}' for x, y in q) + 'z')
total = sum(reports.values())
paths = [
    # Two layers: the lower one is the border. The upper one closes the thin gaps between the provinces of a country.
    f'<g class="r{next(c for low, c in BINS if n >= low)}" data-n="{html.escape(name)}" data-c="{n:,}"><use href="#c{i}"/><path id="c{i}" d="{"".join(shapes[name])}"/></g>'
    for i, (name, n) in enumerate(reports.most_common()) if shapes[name]
]
put('story/index.html', 'MAP', '\n'.join(paths))
put('story/index.html', 'TABLE', '\n'.join(f'<li><span>{html.escape(n)}</span><b>{c:,}</b></li>' for n, c in reports.most_common()))
print(f'{total:,} reports, South Africa {reports["South Africa"] / total:.1%}, Zimbabwe {reports["Zimbabwe"]:,}')

# ---- dangerous snakes with few photos ----
known = {c['id'] for c in load('public/model/labels.json')['classes']}
with gzip.open(ROOT / 'ml/photos.csv.gz', 'rt') as f:
    photos = collections.Counter(r['cls'] for r in csv.DictReader(f) if r['split'] == 'train')
photos.update(EXTRA)
risky = sorted((photos[s['id']], s['commonName'], s['scientificName'], s['id']) for s in load('data/species.json')
               if s['danger'] in ('deadly', 'dangerous') and s['id'] in known)
few = [r for r in risky if r[0] < FEW]
row = lambda n, name, latin, sid, cls='': f'<li{cls}><a href="../../#/snakes/{sid}">{html.escape(name)}</a><i>{html.escape(latin)}</i><span class="bar" style="--n:{n}"></span><b>{n:,}</b></li>'
most = next(r for r in risky if r[3] == PUFF_ADDER)
put('take-part/index.html', 'FEW', '\n'.join([row(*most, ' class="most"')] + [row(*r) for r in few]))
print(f'{len(few)} of {len(risky)} dangerous snakes have fewer than {FEW} photos; most: {most[1]} {most[0]}')
