#!/usr/bin/env python3
"""Build preview/nba_tracking.json for the Zone Sharks NBA preview from official NBA.com stats.

Pulls (Season=2026-27, Regular Season), all from https://stats.nba.com/stats/ :
  - leaguedashptstats  PtMeasureType=Passing     LastNGames 0 / 10 / 5   -> players[*].opp.{season,l10,l5}
  - leaguedashptstats  PtMeasureType=Rebounding  LastNGames 0 / 10 / 5   -> players[*].opp.{season,l10,l5}
  - commonallplayers   (name / playercode fallback for matching)
  - leaguedashteamshotlocations MeasureType=Opponent DistanceRange=By Zone LastNGames 0 / 10 / 5
                                                                    -> team_def_zones[ABBR].{season,l10,l5}
  - shotchartdetail    ContextMeasure=FGA PlayerID=<id> TeamID=0        -> players[*].shots

Slate players come from preview/nba_data.json (keyed by the same slug).
Python 3 stdlib only.  Note: stats.nba.com drops plain curl connections but answers Python urllib fine.

Usage: python3 build_nba_tracking.py [--site PREVIEW_DIR] [--out FILE] [--workers 4] [--season 2026-27]
"""
import argparse, datetime, json, os, re, sys, time, unicodedata, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

ap = argparse.ArgumentParser()
ap.add_argument('--site', default='/workspace/zs21_wrcb/site/preview')
ap.add_argument('--out', default='')
ap.add_argument('--workers', type=int, default=4)
ap.add_argument('--season', default='2026-27')
A = ap.parse_args()
OUT = A.out or os.path.join(A.site, 'nba_tracking.json')
SEASON = A.season

BASE = 'https://stats.nba.com/stats/'
HEADERS = {
    'Host': 'stats.nba.com',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': 'https://www.nba.com/',
    'Origin': 'https://www.nba.com',
    'x-nba-stats-origin': 'stats',
    'x-nba-stats-token': 'true',
    'Connection': 'keep-alive',
}

def fetch(endpoint, params, tries=5, timeout=35):
    url = BASE + endpoint + '?' + urllib.parse.urlencode(params, safe='+')
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode('utf-8'))
        except Exception as e:  # timeouts, resets, 5xx
            last = e
            wait = min(20, 2 ** i + 1)
            print(f'  retry {i+1}/{tries} {endpoint} ({type(e).__name__}: {e}); wait {wait}s', file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError(f'NBA.com request failed after {tries} tries: {endpoint} {params}: {last}')

def rs_rows(d):
    rs = d.get('resultSets') or d.get('resultSet')
    if isinstance(rs, list):
        rs = rs[0]
    return rs, [dict(zip(rs['headers'], row)) for row in rs['rowSet']]

SUFFIX = {'jr', 'sr', 'ii', 'iii', 'iv'}
def norm(n):
    n = unicodedata.normalize('NFKD', str(n)).encode('ascii', 'ignore').decode().lower()
    n = n.replace('-', ' ').replace('.', '').replace("'", '').replace('\u2019', '')
    n = re.sub(r'[^a-z ]', ' ', n)
    return ' '.join(w for w in n.split() if w not in SUFFIX)

def r1(v):
    return None if v is None else round(float(v), 1)
def pct1(v):
    return None if v is None else round(float(v) * 100, 1)
def gp_of(*vals):
    vals = [v for v in vals if v is not None]
    return int(max(vals)) if vals else None

# ---------------- slate ----------------
nba = json.load(open(os.path.join(A.site, 'nba_data.json')))
slate = nba.get('players', {})
team_names = {v['name']: k for k, v in nba.get('teams', {}).items()}
print(f'Slate {nba.get("date")}: {len(slate)} players')

WINDOWS = [('season', 0), ('l10', 10), ('l5', 5)]

# ---------------- passing / rebounding ----------------
passing, rebounding = {}, {}
PT_COMMON = dict(College='', Conference='', Country='', DateFrom='', DateTo='', Division='', DraftPick='',
                 DraftYear='', GameScope='', Height='', LeagueID='00', Location='', Month=0, OpponentTeamID=0,
                 Outcome='', PORound=0, PerMode='PerGame', PlayerExperience='', PlayerOrTeam='Player',
                 PlayerPosition='', Season=SEASON, SeasonSegment='', SeasonType='Regular Season',
                 StarterBench='', TeamID=0, VsConference='', VsDivision='', Weight='')
for key, n in WINDOWS:
    for pt, store in (('Passing', passing), ('Rebounding', rebounding)):
        d = fetch('leaguedashptstats', dict(PT_COMMON, LastNGames=n, PtMeasureType=pt))
        _, rows = rs_rows(d)
        store[key] = {int(r['PLAYER_ID']): r for r in rows}
        print(f'  {pt} {key}: {len(rows)} players')

_, allp = rs_rows(fetch('commonallplayers', dict(LeagueID='00', Season=SEASON, IsOnlyCurrentSeason=1)))
print(f'  commonallplayers: {len(allp)} players')

# id -> (set of normalized names/codes, team)
ids = {}
def add_id(pid, team, *names):
    s, t = ids.setdefault(int(pid), (set(), team))
    for nm in names:
        if nm:
            s.add(norm(str(nm).replace('_', ' ').replace('-', ' ')))
    if team and not t:
        ids[int(pid)] = (s, team)
for key, _ in WINDOWS:
    for store in (passing, rebounding):
        for pid, r in store[key].items():
            add_id(pid, r.get('TEAM_ABBREVIATION'), r.get('PLAYER_NAME'))
for r in allp:
    add_id(r['PERSON_ID'], r.get('TEAM_ABBREVIATION'), r.get('DISPLAY_FIRST_LAST'), r.get('PLAYERCODE'), r.get('PLAYER_SLUG'))

def match(slug, p):
    want = {norm(p.get('name', '')), norm(slug.replace('-', ' '))}
    team = p.get('team')
    cands = [pid for pid, (names, t) in ids.items() if names & want]
    same = [pid for pid in cands if ids[pid][1] == team]
    if len(same) == 1:
        return same[0], 'name+team'
    if len(cands) == 1:
        return cands[0], 'name'
    # last resort: same last name + same first initial on the same team, if unique
    ln = norm(p.get('name', '')).split()
    if ln:
        loose = [pid for pid, (names, t) in ids.items() if t == team and any(
            nm.split() and nm.split()[-1] == ln[-1] and nm.split()[0][:1] == ln[0][:1] for nm in names)]
        if len(loose) == 1:
            return loose[0], 'loose'
    return None, 'unmatched' if not cands else 'ambiguous'

# ---------------- team defensive shot zones ----------------
ZONE_ORDER = ['Restricted Area', 'In The Paint (Non-RA)', 'Mid-Range', 'Left Corner 3', 'Right Corner 3',
              'Above the Break 3', 'Backcourt', 'Corner 3']
ZONE_KEYS = {'Restricted Area': 'ra', 'In The Paint (Non-RA)': 'paint', 'Mid-Range': 'mid',
             'Left Corner 3': 'lc3', 'Right Corner 3': 'rc3', 'Corner 3': 'c3', 'Above the Break 3': 'atb3'}
OUT_ZONES = ['ra', 'paint', 'mid', 'c3', 'lc3', 'rc3', 'atb3']
team_def = {}
ZL_COMMON = dict(Conference='', DateFrom='', DateTo='', DistanceRange='By Zone', Division='', GameScope='',
                 GameSegment='', LeagueID='00', Location='', MeasureType='Opponent', Month=0, OpponentTeamID=0,
                 Outcome='', PORound=0, PaceAdjust='N', PerMode='PerGame', Period=0, PlayerExperience='',
                 PlayerPosition='', PlusMinus='N', Rank='N', Season=SEASON, SeasonSegment='',
                 SeasonType='Regular Season', ShotClockRange='', StarterBench='', TeamID=0, VsConference='', VsDivision='')
for key, n in WINDOWS:
    d = fetch('leaguedashteamshotlocations', dict(ZL_COMMON, LastNGames=n))
    rs = d.get('resultSets') or d.get('resultSet')
    cats = rs['headers'][0]['columnNames']
    vals = {}  # abbr -> zone_key -> (fg_pct_raw, fga_raw)
    for row in rs['rowSet']:
        abbr = team_names.get(row[1])
        if not abbr:
            print(f'  WARN unknown team name {row[1]}', file=sys.stderr)
            continue
        z = {}
        for i, cat in enumerate(cats):
            k = ZONE_KEYS.get(cat)
            if not k:
                continue
            fgm, fga, fgp = row[2 + 3 * i], row[3 + 3 * i], row[4 + 3 * i]
            if fgp is None and fga:
                fgp = (fgm or 0) / fga
            z[k] = (fgp, fga)
        vals[abbr] = z
    # ranks: 1 = lowest opponent FG% allowed (toughest); ties share the lower rank
    ranks = {}
    for k in OUT_ZONES:
        order = sorted((a for a in vals if vals[a].get(k, (None,))[0] is not None), key=lambda a: vals[a][k][0])
        prev, pr = None, 0
        for i, a in enumerate(order):
            v = vals[a][k][0]
            rk = pr if (prev is not None and abs(v - prev) < 1e-12) else i + 1
            ranks.setdefault(a, {})[k] = rk
            prev, pr = v, rk
    for a, z in vals.items():
        team_def.setdefault(a, {})[key] = {
            k: {'fg_pct': pct1(z[k][0]), 'fga': r1(z[k][1]), 'rank': ranks.get(a, {}).get(k)}
            for k in OUT_ZONES if k in z}
    print(f'  team def zones {key}: {len(vals)} teams')
team_def = {a: team_def[a] for a in sorted(team_def)}

# ---------------- players: opportunity + ids ----------------
players = {}
matched = {}
match_notes = {}
for slug, p in slate.items():
    pid, how = match(slug, p)
    match_notes[slug] = how
    if pid is None:
        print(f'  WARN no NBA.com id for {slug} ({p.get("name")}, {p.get("team")})', file=sys.stderr)
        continue
    matched[slug] = pid
    if how != 'name+team':
        print(f'  matched {slug} -> {pid} by {how}')

def opp_block(pid, key):
    pa = passing[key].get(pid)
    rb = rebounding[key].get(pid)
    if pa is None and rb is None:
        return None
    pa = pa or {}
    rb = rb or {}
    return {
        'gp': gp_of(pa.get('GP'), rb.get('GP')),
        'pot_ast': r1(pa.get('POTENTIAL_AST')),
        'sec_ast': r1(pa.get('SECONDARY_AST')),
        'ast_pts': r1(pa.get('AST_POINTS_CREATED')),
        'passes_made': r1(pa.get('PASSES_MADE')),
        'passes_rec': r1(pa.get('PASSES_RECEIVED')),
        'ast': r1(pa.get('AST')),
        'reb_chances': r1(rb.get('REB_CHANCES')),
        'reb': r1(rb.get('REB')),
        'reb_chance_pct': pct1(rb.get('REB_CHANCE_PCT')),
        'contested_reb': r1(rb.get('REB_CONTEST')),
        'uncontested_reb': r1(rb.get('REB_UNCONTEST')),
        'deferred_chances': r1(rb.get('REB_CHANCE_DEFER')),
    }

# ---------------- shot charts ----------------
SHOT_ZONE = {'Restricted Area': 'ra', 'In The Paint (Non-RA)': 'paint', 'Mid-Range': 'mid',
             'Left Corner 3': 'lc3', 'Right Corner 3': 'rc3', 'Above the Break 3': 'atb3'}
SC_COMMON = dict(AheadBehind='', ClutchTime='', ContextFilter='', ContextMeasure='FGA', DateFrom='', DateTo='',
                 EndPeriod=10, EndRange=28800, GameID='', GameSegment='', LastNGames=0, LeagueID='00', Location='',
                 Month=0, OpponentTeamID=0, Outcome='', Period=0, PlayerPosition='', PointDiff='', Position='',
                 RangeType=0, RookieYear='', Season=SEASON, SeasonSegment='', SeasonType='Regular Season',
                 StartPeriod=1, StartRange=0, TeamID=0, VsConference='', VsDivision='')

def zone_key(r):
    k = SHOT_ZONE.get(r.get('SHOT_ZONE_BASIC'))
    if k:
        return k
    # Backcourt / unknown: fall back on shot type + location
    if str(r.get('SHOT_TYPE', '')).startswith('3'):
        x, y = r.get('LOC_X') or 0, r.get('LOC_Y') or 0
        if y <= 92 and abs(x) >= 220:
            return 'lc3' if x < 0 else 'rc3'
        return 'atb3'
    return 'paint' if (r.get('SHOT_DISTANCE') or 0) < 8 else 'mid'

def fmt_date(s):
    s = str(s)
    return f'{s[:4]}-{s[4:6]}-{s[6:8]}' if len(s) == 8 and s.isdigit() else s

def shots_for(item):
    i, (slug, pid) = item
    time.sleep(0.25 * (i % max(1, A.workers)))  # stagger the first wave
    d = fetch('shotchartdetail', dict(SC_COMMON, PlayerID=pid))
    _, rows = rs_rows(d)
    games = {}
    for r in rows:
        gid = str(r['GAME_ID'])
        games[gid] = max(games.get(gid, ''), str(r['GAME_DATE']))
    order = sorted(games, key=lambda g: (games[g], g), reverse=True)  # newest first
    idx = {g: j for j, g in enumerate(order)}
    out = []
    for r in sorted(rows, key=lambda r: (idx[str(r['GAME_ID'])], r.get('PERIOD') or 0, -(r.get('MINUTES_REMAINING') or 0),
                                        -(r.get('SECONDS_REMAINING') or 0), r.get('GAME_EVENT_ID') or 0)):
        out.append([int(r['LOC_X']), int(r['LOC_Y']), 1 if r['SHOT_MADE_FLAG'] else 0, idx[str(r['GAME_ID'])],
                    int(r['SHOT_DISTANCE'] or 0), r.get('ACTION_TYPE') or '', zone_key(r)])
    return slug, {'games': [fmt_date(games[g]) for g in order], 'rows': out}

shots = {}
shot_fail = []
items = list(enumerate(sorted(matched.items())))
with ThreadPoolExecutor(max_workers=max(1, A.workers)) as ex:
    futs = {ex.submit(shots_for, it): it[1][0] for it in items}
    for f, slug in futs.items():
        try:
            s, data = f.result()
            shots[s] = data
        except Exception as e:
            shot_fail.append(slug)
            print(f'  WARN shot chart failed for {slug}: {e}', file=sys.stderr)

for slug in slate:
    pid = matched.get(slug)
    if pid is None:
        continue
    players[slug] = {
        'nba_id': pid,
        'opp': {key: opp_block(pid, key) for key, _ in WINDOWS},
        'shots': shots.get(slug, {'games': [], 'rows': []}),
    }

out = {
    'generated_at': datetime.datetime.now().astimezone().isoformat(timespec='seconds'),
    'season': SEASON,
    'source': 'NBA.com Official Stats',
    'team_def_zones': team_def,
    'players': players,
}
tmp = OUT + '.tmp'
with open(tmp, 'w') as f:
    json.dump(out, f, separators=(',', ':'), ensure_ascii=False)
os.replace(tmp, OUT)

# ---------------- summary ----------------
n = len(slate)
opp_ok = sum(1 for s in players if all(players[s]['opp'][k] is not None for k in ('season', 'l10', 'l5')))
opp_season = sum(1 for s in players if players[s]['opp']['season'] is not None)
shot_ok = sum(1 for s in players if players[s]['shots']['rows'])
tz_ok = sum(1 for a in team_def if all(k in team_def[a] and all(z in team_def[a][k] for z in OUT_ZONES) for k in ('season', 'l10', 'l5')))
print(f'Wrote {OUT} ({os.path.getsize(OUT):,} bytes)')
print(f'Slate players: {n}; matched NBA.com ids: {len(matched)}; opportunity stats all windows: {opp_ok}; season: {opp_season}; shot chart rows: {shot_ok}')
print(f'Teams with all zones in season/l10/l5: {tz_ok}/{len(team_def)}')
miss = [s for s in slate if s not in matched]
if miss: print('Unmatched:', miss)
if shot_fail: print('Shot chart failures:', shot_fail)
no_shots = [s for s in players if not players[s]['shots']['rows']]
if no_shots: print('No shot rows:', no_shots)
