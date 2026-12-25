"""Makes data/regions.json: the outlines on the map, and which snakes have been recorded in each region.

    pip install shapely
    python3 scripts/build-map-data.py            # downloads about 550 pages of records, takes a few minutes
    python3 scripts/build-map-data.py --offline  # uses the last download again

Outlines: Natural Earth, public domain. Records: GBIF.org, the open database of wildlife records.
Only a count for each snake in each wide region is kept. No single place ever goes into the app.
"""
import collections
import concurrent.futures as cf
import datetime
import json
import pathlib
import sys
import tempfile
import time
import urllib.parse
import urllib.request

import shapely
from shapely.geometry import Point, box, shape

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = pathlib.Path(tempfile.gettempdir()) / 'whatsnake-map'
GBIF = 'https://api.gbif.org/v1'
OUTLINES = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson'

# Snakes that GBIF files under another name.
GBIF_NAME = {
    '1714705': 'Thelotornis capensis oatesi',
    '1649495': 'Lycodonomorphus inornatus',
    '1439531': 'Lamprophis guttatus',
    '1630796': 'Afrotyphlops mucruso',
}
# Snakes without usable records, placed by the range text in data/species.json. Shown without a count.
BY_HAND = {
    '1545887': ['ZW-MA'],  # Nyanga rinkhals
    '1714208': ['TZ'],  # Dagger-toothed vine snake
    '30993': ['EG'],  # Field's horned viper, in Sinai
}

# These countries are split into provinces, because they have enough records. All others are one region.
SPLIT = {'ZA', 'NA', 'BW', 'ZW', 'MZ', 'ZM'}
# Towns too small to tap join the district around them.
JOIN = {
    'BW-GA': 'BW-SE', 'BW-LO': 'BW-SE', 'BW-JW': 'BW-SO', 'BW-FR': 'BW-NE', 'BW-SP': 'BW-CE', 'BW-ST': 'BW-CE',
    'ZW-HA': 'ZW-ME', 'ZW-BU': 'ZW-MN',
}
NAMES = {
    'ZW-ME': 'Mashonaland East and Harare', 'ZW-MN': 'Matabeleland North and Bulawayo',
    'NA-CA': 'Zambezi (Caprivi)', 'NA-OK': 'Kavango East and West', 'NA-KA': 'Karas',
}
COUNTRIES = dict(
    DZ='Algeria', AO='Angola', BJ='Benin', BW='Botswana', BF='Burkina Faso', BI='Burundi', CM='Cameroon', CV='Cape Verde',
    CF='Central African Republic', TD='Chad', KM='Comoros', CG='Congo', CD='Congo (DRC)', CI='C\u00f4te d\u2019Ivoire', DJ='Djibouti',
    EG='Egypt', GQ='Equatorial Guinea', ER='Eritrea', SZ='Eswatini', ET='Ethiopia', GA='Gabon', GM='Gambia', GH='Ghana',
    GN='Guinea', GW='Guinea-Bissau', KE='Kenya', LS='Lesotho', LR='Liberia', LY='Libya', MG='Madagascar', MW='Malawi',
    ML='Mali', MR='Mauritania', MU='Mauritius', MA='Morocco', MZ='Mozambique', NA='Namibia', NE='Niger', NG='Nigeria',
    RW='Rwanda', ST='S\u00e3o Tom\u00e9 and Pr\u00edncipe', SN='Senegal', SC='Seychelles', SL='Sierra Leone', SO='Somalia', ZA='South Africa',
    SS='South Sudan', SD='Sudan', TZ='Tanzania', TG='Togo', TN='Tunisia', UG='Uganda', ZM='Zambia', ZW='Zimbabwe', EH='Western Sahara',
)

TOLERANCE = 0.03  # degrees, about 3 km
NEAR = 0.1  # a record just off the simplified coast still counts for that coast
MAX_ERROR_M = 50_000
SAHARA_NORTH = 27 + 40 / 60  # the border between Morocco and Western Sahara, as on United Nations maps
LAND = box(-30, -36, 60, 38)  # leaves out islands near Antarctica


def get(url):
    for i in range(5):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return json.load(r)
        except OSError as e:
            error = e
            time.sleep(2 * i + 1)
    raise error


def key_of(s):
    name = GBIF_NAME.get(s['id'], s['scientificName'])
    m = get(f'{GBIF}/species/match?class=Squamata&' + urllib.parse.urlencode({'name': name}))
    return m['usageKey'] if m['matchType'] in ('EXACT', 'FUZZY') else None


def fetch(species):
    with cf.ThreadPoolExecutor(8) as pool:
        keys = dict(zip([s['id'] for s in species], pool.map(key_of, species)))
        print('no name in GBIF:', [s['commonName'] for s in species if not keys[s['id']]])
        base = f'{GBIF}/occurrence/search?hasCoordinate=true&hasGeospatialIssue=false&limit=300'
        # Sinai is part of Egypt, but GBIF counts it as Asia.
        areas = ['continent=AFRICA', 'continent=ASIA&country=EG']

        def page(job):
            sid, area, offset = job
            d = get(f'{base}&{area}&taxonKey={keys[sid]}&offset={offset}')
            rows = [(sid, o['decimalLatitude'], o['decimalLongitude'], o.get('coordinateUncertaintyInMeters'), o['basisOfRecord']) for o in d['results']]
            return d['count'], rows

        first = [(sid, area, 0) for sid, k in keys.items() if k for area in areas]
        rows, rest = [], []
        for (sid, area, _), (count, r) in zip(first, pool.map(page, first)):
            rows += r
            rest += [(sid, area, o) for o in range(300, count, 300)]
        for _, r in pool.map(page, rest):
            rows += r
    (CACHE / 'records.json').write_text(json.dumps(rows))
    (CACHE / 'outlines.json').write_text(json.dumps(get(OUTLINES)))


def outlines():
    parts = collections.defaultdict(list)
    for f in json.loads((CACHE / 'outlines.json').read_text())['features']:
        p = f['properties']
        country = 'SO' if p['adm0_a3'] == 'SOL' else p['iso_a2']
        if country not in COUNTRIES:
            continue
        rid = p['iso_3166_2'] if country in SPLIT else country
        rid = JOIN.get(rid, rid)
        g = shape(f['geometry']).buffer(0).intersection(LAND)
        if country in ('MA', 'EH'):
            parts['MA'].append(g.intersection(box(-30, SAHARA_NORTH, 60, 38)))
            parts['EH'].append(g.intersection(box(-30, -36, 60, SAHARA_NORTH)))
            continue
        parts[rid].append(g)
        if country in SPLIT and p['iso_3166_2'] == rid:
            NAMES.setdefault(rid, p['name'])
    ids = sorted(parts)
    # Neighbours are simplified together, so that no gaps open between them.
    shapes = shapely.coverage_simplify([shapely.union_all(parts[i], grid_size=0.0001) for i in ids], TOLERANCE)
    return ids, shapes


def rings(geometry):
    """Outer rings as steps of 0.01 degree. Specks are left out, unless there is nothing else."""
    polygons = sorted(getattr(geometry, 'geoms', [geometry]), key=lambda g: -g.area)
    kept = [g for i, g in enumerate(polygons) if i == 0 or g.area > 0.004]
    out = []
    for g in kept:
        for ring in [g.exterior, *g.interiors]:
            flat, last = [], (0, 0)
            for lon, lat in list(ring.coords)[:-1]:
                now = (round(lon * 100), round(lat * 100))
                if now != last or not flat:
                    flat += [now[0] - last[0], now[1] - last[1]]
                last = now
            if len(flat) >= 6:
                out.append(flat)
    return out


def main():
    CACHE.mkdir(exist_ok=True)
    species = json.loads((ROOT / 'data/species.json').read_text())
    if '--offline' not in sys.argv:
        fetch(species)
    ids, shapes = outlines()
    tree = shapely.STRtree(shapes)
    counts = {i: collections.Counter() for i in ids}
    lost = 0
    for sid, lat, lon, error, basis in json.loads((CACHE / 'records.json').read_text()):
        if basis in ('FOSSIL_SPECIMEN', 'LIVING_SPECIMEN') or (error or 0) > MAX_ERROR_M:
            continue
        near = tree.query_nearest(Point(lon, lat), max_distance=NEAR, all_matches=False)
        if len(near):
            counts[ids[near[0]]][sid] += 1
        else:
            lost += 1
    for sid, places in BY_HAND.items():
        for rid in places:
            counts[rid].setdefault(sid, 0)
    made = datetime.datetime.fromtimestamp((CACHE / 'records.json').stat().st_mtime, datetime.timezone.utc).date().isoformat()
    regions = [
        {
            'id': i,
            'name': NAMES.get(i) or COUNTRIES[i],
            'country': COUNTRIES[i[:2]],
            'rings': rings(g),
            'snakes': dict(sorted(counts[i].items(), key=lambda kv: (-kv[1], kv[0]))),
        }
        for i, g in zip(ids, shapes)
    ]
    out = ROOT / 'data/regions.json'
    out.write_text(
        '{"checked":"%s","regions":[\n' % made
        + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in regions)
        + '\n]}\n'
    )
    print(len(regions), 'regions,', sum(sum(c.values()) for c in counts.values()), 'records placed,', lost, 'outside,', out.stat().st_size // 1024, 'KB')
    everywhere = set().union(*counts.values())
    print('in no region:', [s['commonName'] for s in species if s['id'] not in everywhere])


if __name__ == '__main__':
    main()
