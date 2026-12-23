#!/usr/bin/env python3
"""Build preview/nba_quarters.json for the Zone Sharks NBA "Every Quarter" tab from official NBA.com stats.

Pulls https://stats.nba.com/stats/playergamelogs (Season=2026-27, Regular Season, LastNGames=0) for
Period=0 (full game, used only to cross-check) and Period=1..4 (per-quarter points + minutes), in parallel.

For every slate player in preview/nba_data.json (matched by NBA.com player id from nba_tracking.json,
falling back to normalized name) it writes the chronological 2026-27 regular-season game log:
  {"d": "YYYY-MM-DD", "opp": "BOS", "ha": "H"|"A", "q": [q1,q2,q3,q4] pts, "m": [q1..q4] minutes, "tot": q1+..+q4}
Every game the player appeared in is included; a quarter with no NBA.com row (did not play that quarter,
e.g. Q4 bench in a blowout) is stored as 0 pts / 0 min. Overtime points are not part of q / tot.

If NBA.com is missing a quarter row although the player clearly played that quarter (full-game minutes
exceed the sum of the quarter minutes), the gap is recorded in "flags". A flagged quarter counts as a MISS
when the points known to be scored there are below the threshold, and is left out of the hit-rate
denominator otherwise (never guessed).

Python 3 stdlib only.  Usage: python3 build_nba_quarters.py [--site PREVIEW_DIR] [--out FILE] [--season 2026-27]
"""
import argparse, datetime, gzip, json, os, re, sys, time, unicodedata, urllib.parse, urllib.request, zlib
from concurrent.futures import ThreadPoolExecutor

ap = argparse.ArgumentParser()
ap.add_argument('--site', default='/workspace/zs21_wrcb/site/preview')
ap.add_argument('--out', default='')
ap.add_argument('--season', default='2026-27')
ap.add_argument('--workers', type=int, default=4)
A = ap.parse_args()
OUT = A.out or os.path.join(A.site, 'nba_quarters.json')
SEASON = A.season

BASE = 'https://stats.nba.com/stats/'
HEADERS = {
    'Host': 'stats.nba.com',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Accept-Encoding': 'gzip, deflate',
    'Referer': 'https://www.nba.com/',
    'Origin': 'https://www.nba.com',
    'x-nba-stats-origin': 'stats',
    'x-nba-stats-token': 'true',
    'Connection': 'keep-alive',
}

def fetch(endpoint, params, tries=5, timeout=60):
    url = BASE + endpoint + '?' + urllib.parse.urlencode(params, safe='+')
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                b = r.read()
                enc = (r.headers.get('Content-Encoding') or '').lower()
                if enc == 'gzip':
                    b = gzip.decompress(b)
                elif enc == 'deflate':
                    b = zlib.decompress(b)
                return json.loads(b.decode('utf-8'))
        except Exception as e:
            last = e
            wait = min(20, 2 ** i + 1)
            print(f'  retry {i+1}/{tries} {endpoint} Period={params.get("Period")} ({type(e).__name__}: {e}); wait {wait}s', file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError(f'NBA.com request failed after {tries} tries: {endpoint} {params}: {last}')

def rows_of(d):
    rs = d.get('resultSets') or d.get('resultSet')
    if isinstance(rs, list):
        rs = rs[0]
    return [dict(zip(rs['headers'], row)) for row in rs['rowSet']]

def gamelogs(period):
    p = dict(Counter=1000, DateFrom='', DateTo='', Direction='DESC', ISTRound='', LeagueID='00', MeasureType='Base',
             Period=period, LastNGames=0, Month=0, OpponentTeamID=0, PaceAdjust='N', PerMode='Totals',
             PlayerExperience='', PlayerPosition='', PlusMinus='N', Rank='N', Season=SEASON, SeasonSegment='',
             SeasonType='Regular Season', ShotClockRange='', Sort='PTS', StarterBench='', TeamID=0, TwoWay=0,
             VsConference='', VsDivision='')
    return period, rows_of(fetch('playergamelogs', p))

SUFFIX = {'jr', 'sr', 'ii', 'iii', 'iv'}
def norm(n):
    n = unicodedata.normalize('NFKD', str(n)).encode('ascii', 'ignore').decode().lower()
    n = n.replace('-', ' ').replace('.', '').replace("'", '').replace('\u2019', '')
    n = re.sub(r'[^a-z ]', ' ', n)
    return ' '.join(w for w in n.split() if w not in SUFFIX)

t0 = time.time()
with ThreadPoolExecutor(max_workers=max(1, A.workers)) as ex:
    P = dict(ex.map(gamelogs, [0, 1, 2, 3, 4]))
for k in range(5):
    print(f'  Period={k}: {len(P[k])} player-game rows')
if any(not P[k] for k in range(5)):
    raise SystemExit('NBA.com returned no rows for one of the periods; not writing output')

full = {(int(r['PLAYER_ID']), r['GAME_ID']): r for r in P[0]}
qs = {}
for k in range(1, 5):
    for r in P[k]:
        qs.setdefault((int(r['PLAYER_ID']), r['GAME_ID']), {})[k] = r

# games each player appeared in = union of quarter GAME_IDs, plus full-game rows with minutes > 0
games_by_player = {}
for (pid, gid) in qs:
    games_by_player.setdefault(pid, set()).add(gid)
for (pid, gid), r in full.items():
    if (r.get('MIN') or 0) > 0:
        games_by_player.setdefault(pid, set()).add(gid)

names_by_id = {}
for r in P[0]:
    names_by_id.setdefault(norm(r['PLAYER_NAME']), set()).add(int(r['PLAYER_ID']))

# overtime games: full-game minutes clearly above regulation quarter minutes
def is_ot(f, q):
    if f is None:
        return False
    return float(f.get('MIN') or 0) - sum(float(v.get('MIN') or 0) for v in q.values()) > 0.5 and len(q) == 4

# ---------------- slate ----------------
nba = json.load(open(os.path.join(A.site, 'nba_data.json')))
slate = nba.get('players', {})
trk = {}
trk_path = os.path.join(A.site, 'nba_tracking.json')
if os.path.exists(trk_path):
    try:
        trk = json.load(open(trk_path)).get('players', {})
    except Exception as e:
        print('  warn: could not read nba_tracking.json:', e, file=sys.stderr)
print(f'Slate {nba.get("date")}: {len(slate)} players')

def opp_of(matchup, team):
    parts = re.split(r'\s+(?:vs\.|@)\s+', str(matchup or ''))
    if len(parts) == 2:
        return parts[1] if parts[0] == team else parts[0]
    return ''

out_players = {}
unmatched, no_games, flags_all = [], [], []
n_games = 0
for slug, p in slate.items():
    pid = (trk.get(slug) or {}).get('nba_id')
    if not pid:
        cands = set()
        for nm in (norm(p.get('name', '')), norm(slug.replace('-', ' '))):
            cands |= names_by_id.get(nm, set())
        if len(cands) == 1:
            pid = cands.pop()
    if not pid:
        unmatched.append(slug)
        continue
    pid = int(pid)
    logs = []
    for gid in games_by_player.get(pid, set()):
        q = qs.get((pid, gid), {})
        f = full.get((pid, gid))
        ref = f or next(iter(q.values()))
        if f is not None and (f.get('MIN') or 0) == 0 and not q:
            continue  # DNP
        team = ref['TEAM_ABBREVIATION']
        matchup = ref['MATCHUP']
        pts = [int(q[k]['PTS'] or 0) if k in q else 0 for k in range(1, 5)]
        mins = [round(float(q[k]['MIN'] or 0), 1) if k in q else 0 for k in range(1, 5)]
        g = {
            'd': str(ref['GAME_DATE'])[:10],
            'opp': opp_of(matchup, team),
            'ha': 'A' if '@' in str(matchup) else 'H',
            'q': pts,
            'm': mins,
            'tot': sum(pts),
            '_gid': gid,
        }
        if f is not None:
            miss = [k for k in range(1, 5) if k not in q]
            gap_min = float(f.get('MIN') or 0) - sum(float(v.get('MIN') or 0) for v in q.values())
            gap_pts = int(f.get('PTS') or 0) - sum(int(v.get('PTS') or 0) for v in q.values())
            if miss and gap_min > 0.5:
                # NBA.com omitted a quarter row although the player logged minutes there
                if len(miss) == 1:
                    k = miss[0]
                    g['m'][k - 1] = round(gap_min, 1)
                    fl = {'q': k, 'pts_max': max(gap_pts, 0)}
                    if gap_pts <= 0:
                        g['q'][k - 1] = 0  # full-game points already fully accounted for by the other quarters
                    else:
                        g['flags'] = [fl]  # points scored there unknown (could include OT)
                else:
                    g['flags'] = [{'q': miss, 'pts_max': max(gap_pts, 0)}]
                if g.get('flags'):
                    flags_all.append((slug, g['d'], g['flags']))
            elif not miss and gap_pts < 0:
                pass
        logs.append(g)
    logs.sort(key=lambda g: (g['d'], g['_gid']))
    for g in logs:
        g.pop('_gid', None)
    if not logs:
        no_games.append(slug)
    n_games += len(logs)
    out_players[slug] = {'nba_id': pid, 'name': p.get('name'), 'team': p.get('team'), 'gp': len(logs), 'games': logs}

out = {
    'slate_date': nba.get('date'),
    'generated_at': datetime.datetime.now().astimezone().isoformat(timespec='seconds'),
    'season': SEASON,
    'season_type': 'Regular Season',
    'source': 'NBA.com stats playergamelogs Period=1..4 (official per-quarter points and minutes)',
    'fields': {'d': 'date', 'opp': 'opponent', 'ha': 'H home / A away', 'q': 'points Q1-Q4', 'm': 'minutes Q1-Q4',
               'tot': 'Q1-Q4 points (excludes OT)', 'flags': 'quarter rows missing from NBA.com although minutes were played; pts_max = upper bound on points scored there'},
    'players': out_players,
}
tmp = OUT + '.tmp'
with open(tmp, 'w') as fh:
    json.dump(out, fh, separators=(',', ':'), ensure_ascii=False)
os.replace(tmp, OUT)
size = os.path.getsize(OUT)
print(f'Wrote {OUT}: {len(out_players)}/{len(slate)} slate players matched, {n_games} player-games, '
      f'{len(no_games)} matched with no 2026-27 games, {size/1024:.0f} KB, {time.time()-t0:.1f}s')
if unmatched:
    print('  UNMATCHED:', unmatched)
if no_games:
    print('  no games yet:', no_games)
if flags_all:
    print('  data gaps flagged:', flags_all)
