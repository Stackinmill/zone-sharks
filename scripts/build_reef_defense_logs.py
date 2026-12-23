#!/usr/bin/env python3
"""Build The Reef's right-side opposing-position defense game logs (NBA + NFL).

Source: ESPN's free public JSON endpoints (site.api.espn.com / sports.core.api.espn.com).
No API keys and no third-party packages (Python 3 stdlib only).

Outputs (relative to the repo root):
  preview/nba_reef_def.json  - for each of the 30 defenses and each position PG/SG/SF/PF/C:
                               the opposing primary player at that position in the defense's
                               last 15 completed regular-season games (newest first).
  preview/nfl_reef_def.json  - for each of the 32 defenses and each role QB/RB1/RB2/WR1/WR2/TE1:
                               the opposing team's primary player at that role in the defense's
                               last 15 completed 2026 regular-season games (newest first).

Row conventions (both sports):
  h = 1 if the DEFENSE was at home, 0 if the defense was away (drives the Home/Away filter)
  w = result of the OPPOSING PLAYER's team (1 win, 0 loss, "T" tie) so the W/L column reads the
      same way as The Reef's left Player Log (that row's player's own result).
"""
import argparse
import datetime as dt
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
UA = "Mozilla/5.0 (compatible; ZoneSharksReef/1.0; +https://stackinmill.github.io/zone-sharks/)"
SITE = "https://site.api.espn.com/apis/site/v2/sports"
CORE = "https://sports.core.api.espn.com/v2/sports"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORKERS = 6
LAST_N = 15  # NBA rows per defense/position
NFL_LAST_N = 18  # NFL rows per defense/role: a full 18-week regular season

NBA_MAP = {"GS": "GSW", "NY": "NYK", "SA": "SAS", "NO": "NOP", "UTAH": "UTA", "WSH": "WAS"}
NFL_MAP = {"LAR": "LA", "WSH": "WAS"}
NBA_POS = ["PG", "SG", "SF", "PF", "C"]
NFL_ROLES = ["QB", "RB1", "RB2", "WR1", "WR2", "TE1"]

_lock = threading.Lock()
_stats = {"requests": 0, "retries": 0}


def get_json(url, tries=5):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.loads(r.read().decode("utf-8"))
            with _lock:
                _stats["requests"] += 1
            return data
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 404:
                break
        except Exception as e:  # network hiccup / bad JSON
            last = e
        with _lock:
            _stats["retries"] += 1
        time.sleep(1.0 + 1.5 * i)
    raise RuntimeError("failed to fetch %s: %s" % (url, last))


def pmap(fn, items):
    with ThreadPoolExecutor(max_workers=WORKERS) as ex:
        return list(ex.map(fn, items))


def et_date(iso):
    d = dt.datetime.fromisoformat(iso.replace("Z", "+00:00"))
    if d.tzinfo is None:
        d = d.replace(tzinfo=dt.timezone.utc)
    return d.astimezone(ET).strftime("%Y-%m-%d")


def num(v):
    try:
        if v is None or v == "" or v == "--":
            return 0
        return float(str(v).replace(",", ""))
    except Exception:
        return 0


def i_or_f(x):
    x = float(x)
    return int(x) if abs(x - round(x)) < 1e-9 else round(x, 1)


def short_name(ath):
    sn = ath.get("shortName")
    if sn:
        return sn
    parts = (ath.get("displayName") or "").split()
    if len(parts) >= 2:
        return parts[0][0] + ". " + " ".join(parts[1:])
    return " ".join(parts)


def team_list(sport, league):
    d = get_json("%s/%s/%s/teams" % (SITE, sport, league))
    return [(str(t["team"]["id"]), t["team"]["abbreviation"]) for t in d["sports"][0]["leagues"][0]["teams"]]


def schedule_games(sport, league, team_id, season):
    """Completed regular-season games for a team, newest first."""
    d = get_json("%s/%s/%s/teams/%s/schedule?season=%s&seasontype=2" % (SITE, sport, league, team_id, season))
    out = []
    for e in d.get("events", []):
        c = (e.get("competitions") or [{}])[0]
        st = ((c.get("status") or {}).get("type") or {})
        if not st.get("completed"):
            continue
        comps = c.get("competitors") or []

        def cid(x):
            return str(x.get("id") or (x.get("team") or {}).get("id"))
        me = next((x for x in comps if cid(x) == str(team_id)), None)
        op = next((x for x in comps if x is not me), None)
        if not me or not op:
            continue

        def score(x):
            s = x.get("score")
            if isinstance(s, dict):
                s = s.get("value", s.get("displayValue"))
            return num(s)
        ms, os_ = score(me), score(op)
        out.append({
            "id": str(e["id"]),
            "date": et_date(e["date"]),
            "week": (e.get("week") or {}).get("number"),
            "home": 1 if me.get("homeAway") == "home" else 0,
            "opp_id": cid(op),
            "def_won": 1 if ms > os_ else 0,
            "tie": ms == os_,
        })
    out.sort(key=lambda g: (g["date"], g["id"]), reverse=True)
    return out


def result_for_opp_player(g):
    if g["tie"]:
        return "T"
    return 0 if g["def_won"] else 1


# ---------------------------------------------------------------- NBA
def nba_positions(team_ids):
    """athlete id -> primary position from ESPN depth charts (best depth-chart rank wins)."""
    def one(tid):
        try:
            return get_json("%s/basketball/nba/teams/%s/depthcharts" % (SITE, tid))
        except Exception as e:
            print("  depth chart failed for team", tid, e, file=sys.stderr)
            return {}
    best = {}
    listed = {}
    for d in pmap(one, team_ids):
        for dc in d.get("depthchart", []):
            for key, v in (dc.get("positions") or {}).items():
                pos = key.upper()
                if pos not in NBA_POS:
                    continue
                for rank, a in enumerate(v.get("athletes") or []):
                    aid = str(a.get("id"))
                    if not aid or aid == "None":
                        continue
                    listed.setdefault(aid, set()).add(pos)
                    cur = best.get(aid)
                    if cur is None or rank < cur[0]:
                        best[aid] = (rank, pos)
    return {k: v[1] for k, v in best.items()}, {k: v for k, v in listed.items()}


def build_nba(season):
    teams = team_list("basketball", "nba")
    id2abbr = {tid: NBA_MAP.get(ab, ab) for tid, ab in teams}
    pos_of, listed_at = nba_positions([tid for tid, _ in teams])
    scheds = dict(zip([t for t, _ in teams], pmap(lambda t: schedule_games("basketball", "nba", t[0], season), teams)))
    need = set()
    for gs in scheds.values():
        for g in gs[:LAST_N + 3]:
            need.add(g["id"])

    def summ(gid):
        try:
            return gid, get_json("%s/basketball/nba/summary?event=%s" % (SITE, gid))
        except Exception as e:
            print("  summary failed", gid, e, file=sys.stderr)
            return gid, None
    summaries = dict(pmap(summ, sorted(need)))

    missing_pos = {}
    parsed = {}
    for gid, s in summaries.items():
        if not s:
            continue
        side = {}
        for t in (s.get("boxscore") or {}).get("players", []):
            tid = str(t["team"]["id"])
            plist = []
            for st in t.get("statistics", []):
                idx = {k: i for i, k in enumerate(st.get("keys") or [])}
                lidx = {k: i for i, k in enumerate(st.get("labels") or [])}

                def gi(stats, key, label):
                    i = idx.get(key, lidx.get(label))
                    return stats[i] if i is not None and i < len(stats) else None
                for a in st.get("athletes", []):
                    if a.get("didNotPlay"):
                        continue
                    stats = a.get("stats") or []
                    if not stats:
                        continue
                    ath = a.get("athlete") or {}
                    aid = str(ath.get("id"))
                    mins = num(gi(stats, "minutes", "MIN"))
                    if mins <= 0:
                        continue
                    pts = num(gi(stats, "points", "PTS"))
                    reb = num(gi(stats, "rebounds", "REB"))
                    ast = num(gi(stats, "assists", "AST"))
                    tpm = str(gi(stats, "threePointFieldGoalsMade-threePointFieldGoalsAttempted", "3PT") or "0-0").split("-")[0]
                    pos = pos_of.get(aid)
                    if not pos:
                        gpos = ((ath.get("position") or {}).get("abbreviation") or "").upper()
                        pos = {"C": "C", "G": "SG", "F": "SF"}.get(gpos)
                        missing_pos[aid] = (ath.get("displayName"), gpos, pos)
                    plist.append({
                        "aid": aid, "name": short_name(ath), "pos": pos, "starter": bool(a.get("starter")),
                        "min": mins, "pts": pts,
                        "fg": str(gi(stats, "fieldGoalsMade-fieldGoalsAttempted", "FG") or "0-0").replace("-", "/"),
                        "ft": str(gi(stats, "freeThrowsMade-freeThrowsAttempted", "FT") or "0-0").replace("-", "/"),
                        "tpm": num(tpm), "reb": reb, "ast": ast,
                        "stl": num(gi(stats, "steals", "STL")), "blk": num(gi(stats, "blocks", "BLK")),
                    })
            side[tid] = plist
        parsed[gid] = side

    teams_out, counts = {}, {}
    for tid, _ in teams:
        abbr = id2abbr[tid]
        out = {p: [] for p in NBA_POS}
        for g in scheds.get(tid, []):
            if all(len(out[p]) >= LAST_N for p in NBA_POS):
                break
            side = parsed.get(g["id"])
            if not side:
                continue
            opp_players = side.get(g["opp_id"])
            if opp_players is None:
                others = [k for k in side if k != tid]
                opp_players = side.get(others[0]) if others else []
            opp_abbr = id2abbr.get(g["opp_id"], g["opp_id"])
            # Pass 1: players whose primary position is p.
            chosen = {}
            for p in NBA_POS:
                cands = [x for x in opp_players if x["pos"] == p]
                if cands:
                    chosen[p] = pick_nba(cands)
            # Pass 2: nobody with that primary position played -> best opposing player listed at
            # that position on the depth chart who is not already the row for another position.
            used = {id(v) for v in chosen.values()}
            for p in NBA_POS:
                if p in chosen:
                    continue
                cands = [x for x in opp_players if p in listed_at.get(x["aid"], ()) and id(x) not in used]
                if cands:
                    chosen[p] = pick_nba(cands)
                    used.add(id(chosen[p]))
            for p in NBA_POS:
                if len(out[p]) >= LAST_N or p not in chosen:
                    continue
                pick = chosen[p]
                out[p].append({
                    "d": g["date"], "p": pick["name"], "opp": opp_abbr, "h": g["home"], "w": result_for_opp_player(g),
                    "min": i_or_f(pick["min"]), "pts": i_or_f(pick["pts"]), "fg": pick["fg"], "ft": pick["ft"],
                    "tpm": i_or_f(pick["tpm"]), "reb": i_or_f(pick["reb"]), "ast": i_or_f(pick["ast"]),
                    "pra": i_or_f(pick["pts"] + pick["reb"] + pick["ast"]), "stl": i_or_f(pick["stl"]), "blk": i_or_f(pick["blk"]),
                })
        teams_out[abbr] = out
        counts[abbr] = {p: len(out[p]) for p in NBA_POS}
    meta = {
        "generated_at": dt.datetime.now(ET).isoformat(timespec="seconds"),
        "source": "ESPN public box scores (site.api.espn.com NBA summaries + team schedules); positions from ESPN team depth charts",
        "season": "2026-27",
        "season_year": season,
        "last_n": LAST_N,
        "positions": NBA_POS,
        "fields": {
            "d": "game date (ET)", "p": "opposing primary player at the position", "opp": "that player's team",
            "h": "1 if the defense was home, 0 if away", "w": "opposing player's team result (1 W, 0 L)",
            "min": "minutes", "pts": "points", "fg": "FG made/attempted", "ft": "FT made/attempted", "tpm": "3PM",
            "reb": "rebounds", "ast": "assists", "pra": "points + rebounds + assists", "stl": "steals", "blk": "blocks",
        },
        "selection": "Per game and position: the opposing starter whose primary position is that position with >= 15 min; otherwise the opposing player at that position with the most minutes (>= 15 if any). If nobody whose primary position is that position played, the best opposing player listed at that position on the depth chart.",
        "teams": dict(sorted(teams_out.items())),
    }
    return meta, counts, missing_pos, len(need)


def pick_nba(cands):
    starters = [x for x in cands if x["starter"] and x["min"] >= 15]
    if starters:
        return max(starters, key=lambda x: x["min"])
    ok = [x for x in cands if x["min"] >= 15]
    return max(ok or cands, key=lambda x: x["min"])



# ---------------------------------------------------------------- NFL
def nfl_positions(team_ids):
    pos = {}

    def one(tid):
        try:
            return get_json("%s/football/nfl/teams/%s/roster" % (SITE, tid))
        except Exception as e:
            print("  roster failed", tid, e, file=sys.stderr)
            return {}
    for d in pmap(one, team_ids):
        for grp in d.get("athletes", []):
            for a in grp.get("items", []):
                p = (a.get("position") or {}).get("abbreviation")
                if p:
                    pos[str(a.get("id"))] = p.upper()
    return pos


def nfl_core_position(aid):
    try:
        d = get_json("%s/football/leagues/nfl/athletes/%s" % (CORE, aid), tries=3)
        return aid, ((d.get("position") or {}).get("abbreviation") or "").upper() or None
    except Exception:
        return aid, None


def build_nfl(season):
    teams = team_list("football", "nfl")
    id2abbr = {tid: NFL_MAP.get(ab, ab) for tid, ab in teams}
    pos_of = nfl_positions([tid for tid, _ in teams])
    scheds = dict(zip([t for t, _ in teams], pmap(lambda t: schedule_games("football", "nfl", t[0], season), teams)))
    need = set()
    for gs in scheds.values():
        for g in gs[:NFL_LAST_N + 2]:
            need.add(g["id"])

    def summ(gid):
        try:
            return gid, get_json("%s/football/nfl/summary?event=%s" % (SITE, gid))
        except Exception as e:
            print("  summary failed", gid, e, file=sys.stderr)
            return gid, None
    summaries = dict(pmap(summ, sorted(need)))

    raw = {}
    unknown = set()
    for gid, s in summaries.items():
        if not s:
            continue
        side = {}
        for t in (s.get("boxscore") or {}).get("players", []):
            tid = str(t["team"]["id"])
            recs = {}
            for st in t.get("statistics", []):
                cat = st.get("name")
                if cat not in ("passing", "rushing", "receiving"):
                    continue
                li = {k: i for i, k in enumerate(st.get("labels") or [])}
                for a in st.get("athletes", []):
                    ath = a.get("athlete") or {}
                    aid = str(ath.get("id"))
                    stats = a.get("stats") or []

                    def gv(lbl):
                        i = li.get(lbl)
                        return stats[i] if i is not None and i < len(stats) else None
                    r = recs.setdefault(aid, {"aid": aid, "name": short_name(ath), "pat": 0, "cmp": 0, "py": 0, "ptd": 0, "int": 0,
                                              "ra": 0, "ry": 0, "rl": 0, "rtd": 0, "rec": 0, "rcy": 0, "rcl": 0, "rctd": 0, "tgt": 0})
                    if cat == "passing":
                        ca = str(gv("C/ATT") or "0/0").split("/")
                        r["cmp"] = num(ca[0])
                        r["pat"] = num(ca[1]) if len(ca) > 1 else 0
                        r["py"] = num(gv("YDS"))
                        r["ptd"] = num(gv("TD"))
                        r["int"] = num(gv("INT"))
                    elif cat == "rushing":
                        r["ra"] = num(gv("CAR"))
                        r["ry"] = num(gv("YDS"))
                        r["rl"] = num(gv("LONG"))
                        r["rtd"] = num(gv("TD"))
                    else:
                        r["rec"] = num(gv("REC"))
                        r["rcy"] = num(gv("YDS"))
                        r["rcl"] = num(gv("LONG"))
                        r["rctd"] = num(gv("TD"))
                        r["tgt"] = num(gv("TGTS"))
            for aid in recs:
                if aid not in pos_of:
                    unknown.add(aid)
            side[tid] = recs
        raw[gid] = side
    if unknown:
        for aid, p in pmap(nfl_core_position, sorted(unknown)):
            if p:
                pos_of[aid] = p

    def role_picks(recs):
        players = list(recs.values())
        for r in players:
            r["pos"] = pos_of.get(r["aid"])
            if r["pos"] == "FB":
                r["pos"] = "RB"
        picks = {}
        qbs = [r for r in players if r["pat"] > 0 and r["pos"] in ("QB", None)]
        if qbs:
            picks["QB"] = max(qbs, key=lambda r: (r["pat"], r["py"]))
        rbs = sorted([r for r in players if r["pos"] == "RB" and (r["ra"] > 0 or r["tgt"] > 0)],
                     key=lambda r: (-r["ra"], -r["tgt"], -r["ry"]))
        if rbs:
            picks["RB1"] = rbs[0]
        if len(rbs) > 1:
            picks["RB2"] = rbs[1]
        wrs = sorted([r for r in players if r["pos"] == "WR" and (r["tgt"] > 0 or r["rec"] > 0)],
                     key=lambda r: (-r["tgt"], -r["rec"], -r["rcy"]))
        if wrs:
            picks["WR1"] = wrs[0]
        if len(wrs) > 1:
            picks["WR2"] = wrs[1]
        tes = sorted([r for r in players if r["pos"] == "TE" and (r["tgt"] > 0 or r["rec"] > 0)],
                     key=lambda r: (-r["tgt"], -r["rec"], -r["rcy"]))
        if tes:
            picks["TE1"] = tes[0]
        return picks

    teams_out, counts = {}, {}
    for tid, _ in teams:
        abbr = id2abbr[tid]
        out = {r: [] for r in NFL_ROLES}
        for g in scheds.get(tid, []):
            if all(len(out[r]) >= NFL_LAST_N for r in NFL_ROLES):
                break
            side = raw.get(g["id"])
            if not side:
                continue
            recs = side.get(g["opp_id"])
            if recs is None:
                others = [k for k in side if k != tid]
                recs = side.get(others[0]) if others else {}
            picks = role_picks(recs)
            opp_abbr = id2abbr.get(g["opp_id"], g["opp_id"])
            for role in NFL_ROLES:
                if len(out[role]) >= NFL_LAST_N or role not in picks:
                    continue
                r = picks[role]
                out[role].append({
                    "d": g["date"], "wk": g["week"], "p": r["name"], "opp": opp_abbr, "h": g["home"], "w": result_for_opp_player(g),
                    "td": i_or_f(r["rtd"] + r["rctd"]), "ra": i_or_f(r["ra"]), "ry": i_or_f(r["ry"]), "rl": i_or_f(r["rl"]),
                    "tgt": i_or_f(r["tgt"]), "rec": i_or_f(r["rec"]), "rcy": i_or_f(r["rcy"]), "rcl": i_or_f(r["rcl"]),
                    "py": i_or_f(r["py"]), "cmp": i_or_f(r["cmp"]), "pat": i_or_f(r["pat"]), "ptd": i_or_f(r["ptd"]), "int": i_or_f(r["int"]),
                })
        teams_out[abbr] = out
        counts[abbr] = {r: len(out[r]) for r in NFL_ROLES}
    meta = {
        "generated_at": dt.datetime.now(ET).isoformat(timespec="seconds"),
        "source": "ESPN public box scores (site.api.espn.com NFL summaries + team schedules); player positions from ESPN rosters",
        "season": season,
        "last_n": NFL_LAST_N,
        "roles": NFL_ROLES,
        "fields": {
            "d": "game date (ET)", "wk": "week", "p": "opposing primary player at the role", "opp": "that player's team",
            "h": "1 if the defense was home, 0 if away", "w": "opposing player's team result (1 W, 0 L, T tie)",
            "td": "rushing + receiving TDs", "ra": "rush attempts", "ry": "rush yards", "rl": "longest rush",
            "tgt": "targets", "rec": "receptions", "rcy": "receiving yards", "rcl": "longest reception",
            "py": "passing yards", "cmp": "completions", "pat": "pass attempts", "ptd": "passing TDs", "int": "interceptions",
        },
        "selection": "Per game: QB = most pass attempts; RB1/RB2 = most / 2nd-most rush attempts among RBs; WR1/WR2 = most / 2nd-most targets among WRs; TE1 = most targets among TEs.",
        "teams": dict(sorted(teams_out.items())),
    }
    return meta, counts, len(need)


def strip_generated(obj):
    o = dict(obj)
    o.pop("generated_at", None)
    return o


def write_json(path, obj):
    """Write compact JSON; keep the previous generated_at when nothing else changed (no empty commits)."""
    if os.path.exists(path):
        try:
            with open(path, encoding="utf-8") as f:
                old = json.load(f)
            if strip_generated(old) == strip_generated(obj) and old.get("generated_at"):
                obj = dict(obj)
                obj["generated_at"] = old["generated_at"]
        except Exception:
            pass
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, separators=(",", ":"), ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, path)
    return os.path.getsize(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--nba-season", type=int, default=2027, help="ESPN NBA season year (2027 = 2026-27)")
    ap.add_argument("--nfl-season", type=int, default=2026)
    ap.add_argument("--out-dir", default=os.path.join(ROOT, "preview"))
    ap.add_argument("--only", choices=["nba", "nfl"])
    a = ap.parse_args()
    t0 = time.time()
    ok = True
    if a.only in (None, "nba"):
        meta, counts, missing, ngames = build_nba(a.nba_season)
        if len(meta["teams"]) < 30:
            print("NBA: only %d teams" % len(meta["teams"]), file=sys.stderr)
            ok = False
        size = write_json(os.path.join(a.out_dir, "nba_reef_def.json"), meta)
        low = {t: c for t, c in counts.items() if min(c.values()) < 5}
        print("NBA: %d teams, %d games fetched, %s bytes" % (len(meta["teams"]), ngames, size))
        print("NBA rows per team/pos min..max:", min(min(c.values()) for c in counts.values()), max(max(c.values()) for c in counts.values()))
        if low:
            print("NBA low coverage:", low)
        if missing:
            print("NBA players not on depth charts (fallback by G/F/C):", len(missing), list(missing.values())[:15])
    if a.only in (None, "nfl"):
        meta, counts, ngames = build_nfl(a.nfl_season)
        if len(meta["teams"]) < 32:
            print("NFL: only %d teams" % len(meta["teams"]), file=sys.stderr)
            ok = False
        size = write_json(os.path.join(a.out_dir, "nfl_reef_def.json"), meta)
        low = {t: c for t, c in counts.items() if min(c.values()) < 5}
        print("NFL: %d teams, %d games fetched, %s bytes" % (len(meta["teams"]), ngames, size))
        print("NFL rows per team/role min..max:", min(min(c.values()) for c in counts.values()), max(max(c.values()) for c in counts.values()))
        if low:
            print("NFL low coverage:", low)
    print("requests %d, retries %d, %.1fs" % (_stats["requests"], _stats["retries"], time.time() - t0))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
