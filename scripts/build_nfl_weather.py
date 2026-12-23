#!/usr/bin/env python3
"""Build preview/nfl_weather.json for the Zone Sharks NFL Weather tab.

REAL DATA ONLY.
  * Game logs / box-score stats: nflverse weekly player stats (stats_player_week_2023..2026).
  * Game weather: nflverse schedules games.csv (roof, temp, wind) + nflverse play-by-play
    `weather` string ("Rain Temp: 50 F, Humidity: 86%, Wind: E 15 mph") which carries the
    game-time condition and fills temp/wind where the schedule columns are empty (2026).
  * Week 16 forecasts / venue: ESPN scoreboard + game summary (AccuWeather forecast).
All HTTP downloads run concurrently (ThreadPoolExecutor, 16 workers).
"""
import csv, io, json, os, re, sys, time, unicodedata, urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
CACHE = os.environ.get('NFL_WX_CACHE', '/workspace/zs21_wrcb/wx')
os.makedirs(CACHE, exist_ok=True)
SEASONS = [2023, 2024, 2025, 2026]

URLS = {'games': 'https://github.com/nflverse/nflverse-data/releases/download/schedules/games.csv'}
for y in SEASONS:
    URLS[f'ps_{y}'] = f'https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_{y}.csv'
    URLS[f'pbp_{y}'] = f'https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_{y}.csv.gz'
URLS['espn_sb'] = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=2026&seasontype=2&week=16'

def fetch(key):
    url = URLS[key]
    ext = '.json' if key.startswith('espn') else ('.csv.gz' if url.endswith('.gz') else '.csv')
    path = os.path.join(CACHE, key + ext)
    if os.path.exists(path) and os.path.getsize(path) > 1000 and os.environ.get('NFL_WX_REFRESH') != '1' and not key.startswith('espn'):
        return key, path
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 ZoneSharks'})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    with open(path, 'wb') as f:
        f.write(data)
    return key, path

def fetch_espn_summary(eid):
    req = urllib.request.Request('https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=' + str(eid), headers={'User-Agent': 'Mozilla/5.0 ZoneSharks'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return str(eid), json.load(r)

def norm(n):
    n = unicodedata.normalize('NFKD', str(n)).encode('ascii', 'ignore').decode().lower()
    n = n.replace('.', '').replace("'", '')
    n = re.sub(r'[^a-z ]', ' ', n)
    n = re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', ' ', n)
    return ' '.join(n.split())

def num(v):
    try:
        if v is None or v == '' or v != v:
            return None
        return float(v)
    except Exception:
        return None

def iv(v):
    x = num(v)
    return None if x is None else int(round(x))

def parse_weather(w):
    """Return (cond_text, temp, wind) parsed from the nflverse pbp weather string."""
    if not isinstance(w, str) or not w.strip():
        return None, None, None
    cond = w.split('Temp:')[0].strip().rstrip(',').strip()
    t = re.search(r'Temp:\s*(-?\d+)', w)
    wd = re.search(r'Wind:\s*(?:[A-Za-z]+\s+)?(\d+)\s*mph', w)
    return cond or None, (int(t.group(1)) if t else None), (int(wd.group(1)) if wd else None)

def classify(cond_text, indoor):
    if indoor:
        return 'dome'
    c = (cond_text or '').lower()
    if not c or c in ('n/a',):
        return 'unknown'
    if 'indoor' in c or 'controlled climate' in c:
        return 'dome'
    if re.search(r'snow|flurries|wintry|sleet', c):
        return 'snow'
    if re.search(r'rain|drizzle|shower|thunder|storm|mist', c) and 'chance of rain' not in c and 'rain possible' not in c:
        return 'rain'
    if re.search(r'cloud|overcast|fog|sun & clouds|sun/clouds', c):
        return 'cloudy'
    if re.search(r'sun|clear|fair|cold|warm|mild|blustery|crisp', c):
        return 'clear'
    return 'unknown'

def main():
    t0 = time.time()
    import pandas as pd
    D = json.load(open(os.path.join(SITE, 'preview', 'nfl_data.json')))
    slate_games = D.get('games') or [D['game']]
    slate_ids = {g['external_game_id'] for g in slate_games}

    with ThreadPoolExecutor(max_workers=16) as ex:
        files = dict(ex.map(fetch, list(URLS)))

    G = pd.read_csv(files['games'], low_memory=False)
    G = G[G.season.isin(SEASONS)]
    pbp = {}
    for y in SEASONS:
        d = pd.read_csv(files[f'pbp_{y}'], usecols=['game_id', 'weather'], low_memory=False)
        pbp.update(d.groupby('game_id').weather.first().to_dict())

    games = {}
    for r in G.to_dict('records'):
        gid = r['game_id']
        played = num(r.get('home_score')) is not None
        roof = r.get('roof') if isinstance(r.get('roof'), str) else None
        indoor = roof in ('dome', 'closed')
        wtxt = pbp.get(gid)
        cond_text, wt, ww = parse_weather(wtxt if isinstance(wtxt, str) else None)
        temp = iv(r.get('temp'))
        wind = iv(r.get('wind'))
        src = 'schedule'
        if temp is None and wt is not None:
            temp, src = wt, 'pbp'
        if wind is None and ww is not None:
            wind = ww
        if indoor:
            wind = 0
            cond_indoor = True
            if temp is None:
                temp = wt if wt is not None else None
        cond = classify(cond_text, indoor)
        if not indoor and cond == 'dome':
            cond = 'unknown'  # roof says outdoors/open; trust the roof
        games[gid] = {
            'd': r['gameday'], 's': int(r['season']), 'w': int(r['week']), 't': r['game_type'],
            'home': r['home_team'], 'away': r['away_team'], 'roof': roof, 'stadium': r.get('stadium'),
            'temp': temp, 'wind': wind, 'cond': cond, 'cond_raw': cond_text,
            'away_score': iv(r.get('away_score')), 'home_score': iv(r.get('home_score')),
            'played': played, 'espn': str(r.get('espn') or ''), 'loc': r.get('location'),
        }

    # ESPN Week 16 forecasts
    espn_fc = {}
    try:
        sb = json.load(open(files['espn_sb']))
        ev_ids = [e['id'] for e in sb.get('events', [])]
        sb_w = {e['id']: (e.get('weather') or {}) for e in sb.get('events', [])}
        with ThreadPoolExecutor(max_workers=16) as ex:
            sums = dict(ex.map(fetch_espn_summary, ev_ids))
        for e in sb.get('events', []):
            c = e['competitions'][0]
            w = dict(sb_w.get(e['id']) or {})
            sw = (sums.get(str(e['id'])) or {}).get('gameInfo', {}).get('weather') or {}
            for k, v in sw.items():
                w.setdefault(k, v)
            comp = [x for x in c['competitors']]
            home = next(x['team']['abbreviation'] for x in comp if x['homeAway'] == 'home')
            away = next(x['team']['abbreviation'] for x in comp if x['homeAway'] == 'away')
            espn_fc[str(e['id'])] = {
                'home': home, 'away': away, 'cond_txt': w.get('displayValue'),
                'temp': w.get('temperature'), 'gust': w.get('gust'), 'precip': w.get('precipitation'),
                'indoor': bool(c['venue'].get('indoor')), 'venue': c['venue'].get('fullName'),
                'date': e.get('date'),
            }
    except Exception as ex_:
        print('ESPN forecast fetch failed:', ex_, file=sys.stderr)

    upcoming = {}
    for gid in slate_ids:
        g = games.get(gid)
        if not g:
            continue
        fc = espn_fc.get(g['espn'], {})
        roof = g['roof']
        indoor = roof in ('dome', 'closed') or (roof is None and fc.get('indoor'))
        if roof is None:
            roof = 'dome' if fc.get('indoor') else 'outdoors'
        cond_txt = fc.get('cond_txt')
        upcoming[gid] = {
            'd': g['d'], 'away': g['away'], 'home': g['home'], 'roof': roof,
            'stadium': g['stadium'] or fc.get('venue'),
            'fc_temp': fc.get('temp'), 'fc_cond': cond_txt,
            'fc_gust': fc.get('gust'), 'fc_precip': fc.get('precip'),
            'cond': 'dome' if indoor else classify(cond_txt, False),
            'indoor': bool(indoor),
        }

    # Player weekly stats
    frames = [pd.read_csv(files[f'ps_{y}'], low_memory=False) for y in SEASONS]
    P = pd.concat(frames, ignore_index=True)
    P['norm'] = P.player_display_name.map(norm)
    by_name = {}
    for pid, nm in zip(P.player_id, P.norm):
        by_name.setdefault(nm, set()).add(pid)
    pos_of = P.groupby('player_id').position.agg(lambda x: x.mode().iloc[0] if len(x.mode()) else '').to_dict()

    props = {}
    for pr in D['props']:
        props.setdefault(pr['slug'], {})[pr['prop_type']] = pr['line']

    P_groups = {pid: g for pid, g in P.groupby('player_id')}
    out_players = {}
    unmatched = []
    total_rows = 0
    for slug, p in D['players'].items():
        cands = by_name.get(norm(p['name']), set())
        pid = None
        if len(cands) == 1:
            pid = next(iter(cands))
        elif len(cands) > 1:
            same = [c for c in cands if str(pos_of.get(c, '')).upper() == str(p['position']).upper()]
            pid = same[0] if same else sorted(cands)[0]
        rows = []
        if pid is not None and pid in P_groups:
            g = P_groups[pid].sort_values(['season', 'week'])
            for r in g.to_dict('records'):
                gm = games.get(r['game_id'])
                if not gm or not gm['played']:
                    continue
                team = r['team']
                ha = 'H' if team == gm['home'] else 'A'
                roof = gm['roof'] or ''
                indoor = roof in ('dome', 'closed')
                wind = gm['wind']
                temp = gm['temp']
                cond = 'dome' if indoor else gm['cond']
                if indoor:
                    ctxt = 'Dome' if roof == 'dome' else 'Roof closed'
                    if temp is not None:
                        ctxt += f' · {temp}°'
                else:
                    base = {'rain': 'Rain', 'snow': 'Snow', 'cloudy': 'Cloudy', 'clear': 'Clear'}.get(cond, 'Outdoor')
                    if gm['cond_raw'] and cond in ('rain', 'snow'):
                        base = gm['cond_raw'][:28]
                    bits = [base]
                    if wind is not None:
                        bits.append(f'{wind} mph')
                    if temp is not None:
                        bits.append(f'{temp}°')
                    ctxt = ' · '.join(bits)
                st = lambda k: int(num(r.get(k)) or 0)
                rush_td, rec_td = st('rushing_tds'), st('receiving_tds')
                rows.append({
                    'gid': r['game_id'],
                    'd': gm['d'], 's': gm['s'], 'w': gm['w'], 'pt': 1 if gm['t'] != 'REG' else 0,
                    'tm': team, 'opp': r['opponent_team'], 'ha': ha, 'roof': roof or None,
                    'wind': wind, 'temp': temp, 'cond': cond, 'cond_txt': ctxt,
                    'pass_yds': st('passing_yards'), 'pass_td': st('passing_tds'), 'cmp': st('completions'),
                    'att': st('attempts'), 'int': st('passing_interceptions'),
                    'rush_yds': st('rushing_yards'), 'rush_att': st('carries'), 'rush_td': rush_td,
                    'rec': st('receptions'), 'rec_yds': st('receiving_yards'), 'tgt': st('targets'), 'rec_td': rec_td,
                    'total_td': rush_td + rec_td,
                })
        if pid is None:
            unmatched.append(slug)
        total_rows += len(rows)
        espn_id = None
        m = re.search(r'/full/(\d+)\.png', p.get('headshot') or '')
        if m:
            espn_id = m.group(1)
        gid = p.get('game_id')
        ext = next((x['external_game_id'] for x in slate_games if x['id'] == gid), None)
        out_players[slug] = {
            'name': p['name'], 'team': p['team'], 'opp': p.get('opponent'), 'pos': p['position'],
            'headshot': p.get('headshot'), 'espn_id': espn_id, 'home': bool(p.get('home')),
            'game': ext, 'lines': props.get(slug, {}), 'log': rows,
        }

    cols = ['gid', 'd', 's', 'w', 'pt', 'tm', 'opp', 'ha', 'roof', 'wind', 'temp', 'cond', 'cond_raw',
            'pass_yds', 'pass_td', 'cmp', 'att', 'int', 'rush_yds', 'rush_att', 'rush_td',
            'rec', 'rec_yds', 'tgt', 'rec_td', 'total_td']
    raw_lookup = {}
    for gid, gm in games.items():
        raw_lookup[(gm['d'], gm['home'])] = gm['cond_raw']
        raw_lookup[(gm['d'], gm['away'])] = gm['cond_raw']
    for slug, p in out_players.items():
        comp = []
        for row in p['log']:
            row = dict(row)
            row['cond_raw'] = raw_lookup.get((row['d'], row['tm']))
            if row['cond'] == 'dome':
                row['cond_raw'] = None
            comp.append([row.get(c) for c in cols])
        p['log'] = comp
        p.pop('espn_id', None)

    # ---- Full-game box scores for every game referenced by a player log ----
    def ctxt_for(gm):
        roof = gm['roof'] or ''
        indoor = roof in ('dome', 'closed')
        temp, wind = gm['temp'], gm['wind']
        cond = 'dome' if indoor else gm['cond']
        if indoor:
            t = 'Dome' if roof == 'dome' else 'Roof closed'
            if temp is not None:
                t += f' \u00b7 {temp}\u00b0'
            return t
        base = {'rain': 'Rain', 'snow': 'Snow', 'cloudy': 'Cloudy', 'clear': 'Clear'}.get(cond, 'Outdoor')
        if gm['cond_raw'] and cond in ('rain', 'snow'):
            base = gm['cond_raw'][:28]
        bits = [base]
        if wind is not None:
            bits.append(f'{wind} mph')
        if temp is not None:
            bits.append(f'{temp}\u00b0')
        return ' \u00b7 '.join(bits)

    ref_gids = set()
    for slug, p in out_players.items():
        for row in p['log']:
            ref_gids.add(row[0])
    boxes = {}
    Pb = P[P.game_id.isin(ref_gids)]
    by_game = {gid: g for gid, g in Pb.groupby('game_id')}
    missing_boxes = []
    for gid in sorted(ref_gids):
        gm = games.get(gid)
        if not gm:
            missing_boxes.append(gid)
            continue
        roof = gm['roof'] or None
        indoor = roof in ('dome', 'closed')
        box = {
            'd': gm['d'], 's': gm['s'], 'w': gm['w'], 'pt': 0 if gm['t'] == 'REG' else 1,
            'away': gm['away'], 'home': gm['home'],
            'away_score': gm['away_score'], 'home_score': gm['home_score'],
            'stadium': gm['stadium'] if isinstance(gm['stadium'], str) else None,
            'roof': roof, 'wind': 0 if indoor else gm['wind'], 'temp': gm['temp'],
            'cond': 'dome' if indoor else gm['cond'], 'cond_txt': ctxt_for(gm),
            'teams': {},
        }
        g = by_game.get(gid)
        recs = g.to_dict('records') if g is not None else []
        for tm in (gm['away'], gm['home']):
            st = lambda r, k: int(num(r.get(k)) or 0)
            ps, ru, rc = [], [], []
            for r in recs:
                if r['team'] != tm:
                    continue
                nm = r['player_display_name']
                pos = r['position'] if isinstance(r['position'], str) else ''
                if st(r, 'attempts') > 0:
                    ps.append([nm, pos, st(r, 'completions'), st(r, 'attempts'), st(r, 'passing_yards'), st(r, 'passing_tds'), st(r, 'passing_interceptions')])
                if st(r, 'carries') > 0:
                    ru.append([nm, pos, st(r, 'carries'), st(r, 'rushing_yards'), st(r, 'rushing_tds')])
                if st(r, 'targets') > 0 or st(r, 'receptions') > 0:
                    rc.append([nm, pos, st(r, 'receptions'), st(r, 'targets'), st(r, 'receiving_yards'), st(r, 'receiving_tds')])
            ps.sort(key=lambda x: (-x[3], -x[4], x[0]))
            ru.sort(key=lambda x: (-x[3], -x[2], x[0]))
            rc.sort(key=lambda x: (-x[4], -x[3], x[0]))
            box['teams'][tm] = {'pass': ps, 'rush': ru, 'rec': rc}
        boxes[gid] = box
    bout = {
        'meta': {
            'generated_at': time.strftime('%Y-%m-%dT%H:%M:%S%z'),
            'source': 'nflverse weekly player stats (stats_player_week 2023-2026) + nflverse schedules games.csv (scores, stadium, roof, temp, wind) + nflverse play-by-play weather strings',
            'rows': {
                'pass': ['name', 'pos', 'cmp', 'att', 'yds', 'td', 'int'],
                'rush': ['name', 'pos', 'att', 'yds', 'td'],
                'rec': ['name', 'pos', 'rec', 'tgt', 'yds', 'td'],
            },
            'games': len(boxes),
        },
        'games': boxes,
    }
    bdst = os.path.join(SITE, 'preview', 'nfl_weather_boxes.json')
    with open(bdst, 'w') as f:
        json.dump(bout, f, separators=(',', ':'), ensure_ascii=False)
    import gzip as _gz, shutil as _sh
    with open(bdst, 'rb') as fi, _gz.open(bdst + '.gz', 'wb', compresslevel=9) as fo:
        _sh.copyfileobj(fi, fo)
    print(f'boxes {len(boxes)} games · missing {len(missing_boxes)} · {os.path.getsize(bdst)/1024:.0f} KB · gz {os.path.getsize(bdst+".gz")/1024:.0f} KB')

    out = {
        'meta': {
            'generated_at': time.strftime('%Y-%m-%dT%H:%M:%S%z'),
            'season': D['meta'].get('season'), 'week': D['meta'].get('week'),
            'seasons': SEASONS,
            'sources': {
                'stats': 'nflverse weekly player stats (stats_player_week 2023-2026)',
                'weather': 'nflverse schedules games.csv (roof/temp/wind) + nflverse play-by-play weather strings (condition, temp, wind)',
                'forecast': 'ESPN scoreboard / game summary Week 16 forecast (AccuWeather)',
            },
            'notes': 'Dome / closed-roof games: wind = 0, condition = dome. wind/temp null = not recorded. Player logs are columnar arrays (see cols).',
        },
        'cols': cols,
        'upcoming': upcoming,
        'players': out_players,
    }
    dst = os.path.join(SITE, 'preview', 'nfl_weather.json')
    with open(dst, 'w') as f:
        json.dump(out, f, separators=(',', ':'), ensure_ascii=False)
    import gzip, shutil
    with open(dst, 'rb') as fi, gzip.open(dst + '.gz', 'wb', compresslevel=9) as fo:
        shutil.copyfileobj(fi, fo)
    size = os.path.getsize(dst)
    print(f'gz {os.path.getsize(dst+".gz")/1024:.0f} KB · players {len(out_players)} · game rows {total_rows} · unmatched {unmatched} · {size/1024:.0f} KB · {time.time()-t0:.1f}s')

if __name__ == '__main__':
    main()
