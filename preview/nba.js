(function () {
  'use strict';
  var ZGL_GAMES = []; // ZS46: games drawn in the current player chart, indexed by data-gidx

  const CORE_MARKETS = [
    { key: 'player_points', short: 'PTS', label: 'Points', dvp: 'points' },
    { key: 'player_rebounds', short: 'REB', label: 'Rebounds', dvp: 'rebounds' },
    { key: 'player_assists', short: 'AST', label: 'Assists', dvp: 'assists' },
    { key: 'player_threes', short: '3PM', label: '3PM', dvp: 'threes' },
    { key: 'player_points_rebounds_assists', short: 'PRA', label: 'PRA', dvp: 'pra' },
    { key: 'player_points_rebounds', short: 'P+R', label: 'P+R', dvp: 'pr' },
    { key: 'player_points_assists', short: 'P+A', label: 'P+A', dvp: 'pa' },
    { key: 'player_rebounds_assists', short: 'R+A', label: 'R+A', dvp: 'ra' },
    { key: 'player_steals', short: 'STL', label: 'Steals', dvp: 'steals' },
    { key: 'player_blocks', short: 'BLK', label: 'Blocks', dvp: 'blocks' },
    { key: 'player_turnovers', short: 'TOV', label: 'Turnovers', dvp: 'turnovers' },
    { key: 'player_blocks_steals', short: 'B+S', label: 'Blk+Stl', dvp: 'blocks' },
  ];
  const CORE_SET = new Set(CORE_MARKETS.map(m => m.key));
  const MARKET_META = Object.fromEntries(CORE_MARKETS.map(m => [m.key, m]));

  const DVP_COLS = [
    { key: 'points', label: 'PTS', prop: 'player_points' },
    { key: 'rebounds', label: 'REB', prop: 'player_rebounds' },
    { key: 'assists', label: 'AST', prop: 'player_assists' },
    { key: 'threes', label: '3PM', prop: 'player_threes' },
    { key: 'pra', label: 'PRA', prop: 'player_points_rebounds_assists' },
    { key: 'steals', label: 'STL', prop: 'player_steals' },
    { key: 'blocks', label: 'BLK', prop: 'player_blocks' },
    { key: 'stocks', label: 'S+B', prop: 'player_blocks_steals' },
    { key: 'turnovers', label: 'TOV', prop: 'player_turnovers' },
  ];
  const DVP_MAP = Object.fromEntries(DVP_COLS.map(c => [c.key, c]));

  const TEAM_COLORS = {
    ATL: '#E03A3E', BOS: '#007A33', BKN: '#8A94A6', CHA: '#00788C', CHI: '#CE1141',
    CLE: '#860038', DAL: '#00538C', DEN: '#FEC524', DET: '#C8102E', GSW: '#1D428A',
    HOU: '#CE1141', IND: '#FDBB30', LAC: '#C8102E', LAL: '#FDB927', MEM: '#5D76A9',
    MIA: '#98002E', MIL: '#00471B', MIN: '#236192', NOP: '#C8102E', NYK: '#F58426',
    OKC: '#007AC1', ORL: '#0077C0', PHI: '#006BB6', PHX: '#E56020', POR: '#E03A3E',
    SAC: '#5A2D81', SAS: '#C4CED4', TOR: '#CE1141', UTA: '#753BBD', WAS: '#E31837',
  };

  const BOOK_SHORT = {
    draftkings: 'DK', fanduel: 'FD', pinnacle: 'PIN', hardrock: 'HR', betrivers: 'BR',
    kalshi: 'KAL', fanatics: 'FAN', prophetx: 'PX', onexbet: '1X', betmgm: 'MGM',
    bovada: 'BOV', dabble: 'DAB', dk_predictions: 'DKP', fliff: 'FLF', novig: 'NVG',
    parlayplay: 'PP', polymarket_us: 'PM', prizepicks: 'PRZ', rebet: 'REB',
    sleeper: 'SLP', underdog: 'UD', unibet: 'UNI',
  };

  const state = {
    data: null,
    loading: false,
    err: null,
    fieldIdx: {},
    booksByKey: {},
    gamesById: {},
    // navigation
    subtab: 'props', // 'props' | 'defensive'
    view: 'grid',    // 'grid' | 'player'
    // props grid filters
    side: 'o',
    q: '',
    category: 'core', // 'core' | specific market key
    gameId: 'all',
    minHit: 0,       // 0 | 50 | 60 | 70 | 80 | 90
    minOdds: 'any',  // 'any' | '-250' | '-200' | '-150' | '-125' | '100'
    book: 'all',
    dvpWindow: 'season', // 'season' | 'last_10' | 'last_5'
    sortKey: 'edge',
    sortDir: -1,
    hrQuick: 'all',  // 'all' | 'l10_70' | 'l10_80' | 'h2h_70'
    favOnly: false,
    // player research
    playerSlug: null,
    propType: 'player_points',
    activeLine: null,
    pSide: 'o',
    window: 'L10', // 'L5' | 'L10' | 'L20' | 'S26' | 'S25' | 'H2H' | 'ALL'
    showAvg: true,
    showDvp: true,
    sideDvpWin: 'season',
    sideDvpPos: null,
    logCardTab: 'gamelog', // 'gamelog' | 'books'
    szMode: 'fg', // 'fg' | 'vol'
    reefWindow: 'l10', reefLoc: 'all', reefDefSplit: 'season', reefSlug: null,
    reefDef: null, reefDefLoading: false, reefDefErr: null,
    railModal: false,
    railQuery: '',
    filters: {
      venue: null,   // 'home' | 'away'
      rest: null,    // '1plus' | 'b2b'
      result: null,  // 'win' | 'loss'
      min25: false,
      s26Only: false,
    },
    splits: [],       // [{slug, mode:'with'|'without', kind:'tm'|'opp'}] profile With/Without
    todayOut: false,
    reefSplits: [],   // independent Reef With/Without
    reefTodayOut: false,
    showAlt: true,
    overlayPushed: false,
    gridScrollY: 0,
    lastFocusEl: null,
    // defensive matchups
    defPos: 'PG',      // 'ALL' | 'PG' | 'SG' | 'SF' | 'PF' | 'C'
    defRange: 'season',// 'season' | 'last_10' | 'last_5'
    defGame: 'all',
    defShowRanks: true,
    defOnlyLines: true,
    defStat: 'points',
    defDir: 1,
    // ZS28 extras
    extras: null,
    extrasLoading: false,
    extrasErr: null,
    sideTab: 'overview',
    minWin: 'season',
    qsWin: 'season',
    wowyMate: null,
  };

  let rootEl = null;
  let tooltipEl = null;
  let gridCache = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtOdds(n) {
    if (n == null || isNaN(Number(n))) return '—';
    const v = Math.round(Number(n));
    return v > 0 ? '+' + v : String(v);
  }

  function fmtNum(n, d = 1) {
    if (n == null || isNaN(Number(n))) return '—';
    return Number(n).toFixed(d);
  }

  function fmtDateShort(iso) {
    if (!iso) return '';
    const p = String(iso).split('-');
    return p.length === 3 ? Number(p[1]) + '/' + Number(p[2]) : iso;
  }

  function fmtTipShort(tipEt) {
    if (!tipEt) return '';
    return String(tipEt).replace(/^\d{4}-\d{2}-\d{2}\s+/, '').replace(/\s+ET$/, '');
  }

  function teamColor(abbr) {
    return TEAM_COLORS[abbr] || '#2e3a52';
  }

  function friendlyRank(statKey, srRank) {
    if (srRank == null || isNaN(Number(srRank))) return null;
    const r = Number(srRank);
    return statKey === 'turnovers' ? r : (31 - r);
  }

  function rankClass(fr) {
    if (fr == null) return 'n';
    if (fr <= 10) return 'g';
    if (fr <= 20) return 'a';
    return 'r';
  }

  // Safety net for any daily load: give every player a real DvP position and build missing combo boards.
  function normalizeNbaDvpData(d) {
    if (!d) return d;
    const std = ['PG', 'SG', 'SF', 'PF', 'C'];
    const generic = {
      G: ['PG', 'SG'], GUARD: ['PG', 'SG'], F: ['SF', 'PF'], FORWARD: ['SF', 'PF'],
      W: ['SF', 'SG'], WING: ['SF', 'SG'], CENTER: ['C']
    };
    const tokens = x => Array.isArray(x) ? x.flatMap(tokens) : String(x || '').toUpperCase().split(/[^A-Z]+/).filter(Boolean);
    const norm = x => String(x || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const resolve = (own, projected) => {
      if (std.includes(own)) return own;
      const a = tokens(projected), b = tokens(own);
      for (const t of a.concat(b)) {
        if (std.includes(t)) return t;
      }
      for (const t of a.concat(b)) {
        if (generic[t]) return generic[t][0];
      }
      return null;
    };
    const roster = Array.isArray(d.def_roster) ? d.def_roster : [];
    Object.values(d.players || {}).forEach(pl => {
      if (std.includes(pl.position)) return;
      const rp = roster.find(r => r.slug === pl.slug) || roster.find(r => norm(r.name) === norm(pl.name));
      const mapped = resolve(pl.position, rp && rp.positions);
      if (mapped) {
        pl.listed_position = pl.position;
        pl.position = mapped;
      }
    });
    roster.forEach(rp => {
      const positions = Array.isArray(rp.positions) ? rp.positions : [];
      if (positions.length && positions.every(t => std.includes(t))) return;
      const expanded = [];
      tokens(positions).forEach(t => {
        (std.includes(t) ? [t] : (generic[t] || [])).forEach(v => { if (!expanded.includes(v)) expanded.push(v); });
      });
      const known = d.players && d.players[rp.slug];
      if (known && std.includes(known.position) && !expanded.includes(known.position)) expanded.unshift(known.position);
      if (expanded.length) rp.positions = expanded;
    });

    const stats = d.dvp && d.dvp.stats;
    if (!stats) return d;
    const combos = { pr: ['points', 'rebounds'], pa: ['points', 'assists'], ra: ['rebounds', 'assists'] };
    Object.keys(combos).forEach(key => {
      if (stats[key]) return;
      const parts = combos[key];
      if (!parts.every(c => stats[c] && stats[c].by_position)) return;
      const by_position = {};
      std.forEach(pos => {
        const comps = parts.map(c => stats[c].by_position[pos] || {});
        const dd = {};
        Object.keys(comps[0]).forEach(t => { dd[t] = {}; });
        [null, 'last_5', 'last_10'].forEach(win => {
          const vals = {};
          Object.keys(dd).forEach(t => {
            const v = comps.map(c => {
              const e = c[t] || {};
              return (win ? (e[win] || {}) : e).value;
            });
            if (v.every(x => x != null && !isNaN(Number(x)))) vals[t] = Number(v.reduce((a, x) => a + Number(x), 0).toFixed(1));
          });
          Object.keys(dd).forEach(t => {
            const e = t in vals
              ? { rank: 1 + Object.values(vals).filter(x => x < vals[t]).length, value: vals[t] }
              : { rank: null, value: null };
            if (win) dd[t][win] = e; else Object.assign(dd[t], e);
          });
        });
        by_position[pos] = dd;
      });
      stats[key] = { board_id: 'computed:' + parts.join('+'), computed_from: parts, by_position };
    });
    return d;
  }

  function getDvpEntry(statKey, pos, team, winKey) {
    let dvp = state.data && state.data.dvp;
    if (statKey === 'stocks') {
      const xs = state.extras && state.extras.stocks;
      if (!xs) return null;
      dvp = { stats: { stocks: { by_position: xs } } };
    }
    if (!dvp || !dvp.stats || !dvp.stats[statKey]) return null;
    const byPos = dvp.stats[statKey].by_position && dvp.stats[statKey].by_position[pos];
    if (!byPos || !byPos[team]) return null;
    const row = byPos[team];
    const src = (winKey === 'last_10' ? row.last_10 : winKey === 'last_5' ? row.last_5 : row) || row;
    const fr = friendlyRank(statKey, src.rank);
    return { value: src.value, srRank: src.rank, rank: fr, cls: rankClass(fr) };
  }

  // Exact color thresholds: >=70% bright green, 50-69% amber, <50% red
  function hrStyle(pct) {
    if (pct == null || isNaN(pct)) {
      return { bg: 'transparent', chipBg: 'var(--zs-nba-surface2)', fg: 'var(--zs-nba-faint)', border: 'var(--zs-nba-border)' };
    }
    if (pct >= 80) {
      return { bg: 'rgba(34, 197, 94, .16)', chipBg: 'rgba(34, 197, 94, .26)', fg: '#4ade80', border: 'rgba(34, 197, 94, .38)' };
    }
    if (pct >= 70) {
      return { bg: 'rgba(34, 197, 94, .10)', chipBg: 'rgba(34, 197, 94, .20)', fg: '#4ade80', border: 'rgba(34, 197, 94, .30)' };
    }
    if (pct >= 50) {
      return { bg: 'rgba(245, 158, 11, .09)', chipBg: 'rgba(245, 158, 11, .20)', fg: '#fbbf24', border: 'rgba(245, 158, 11, .30)' };
    }
    return { bg: 'rgba(239, 68, 68, .11)', chipBg: 'rgba(239, 68, 68, .22)', fg: '#f87171', border: 'rgba(239, 68, 68, .32)' };
  }

  function altTileStyle(pct) {
    if (pct == null || isNaN(pct)) return 'background:var(--zs-nba-bg);color:var(--zs-nba-dim);';
    if (pct >= 70) return 'background:rgba(22, 128, 61, .36);color:#86efac;';
    if (pct >= 50) return 'background:rgba(161, 108, 16, .30);color:#fcd34d;';
    return 'background:rgba(153, 27, 27, .34);color:#fca5a5;';
  }

  function impliedFairOdds(pct) {
    if (pct == null || isNaN(pct)) return '—';
    const p = Math.max(0.02, Math.min(0.98, pct / 100));
    if (p >= 0.5) return String(-Math.round((p / (1 - p)) * 100));
    return '+' + Math.round(((1 - p) / p) * 100);
  }

  function propDvpKey(propType) {
    const m = MARKET_META[propType];
    if (m) return m.dvp;
    if (propType === 'player_turnovers') return 'turnovers';
    return 'points';
  }

  function propLabel(propType, fallback) {
    const ex = EXTRA_MARKETS.find(m => m.key === propType);
    return (MARKET_META[propType] && MARKET_META[propType].label) || (ex && ex.label) || fallback || propType.replace(/^player_/, '').replace(/_/g, ' ');
  }

  function bookShort(key) {
    if (!key) return '';
    return BOOK_SHORT[key] || String(key).slice(0, 3).toUpperCase();
  }

  function bookFull(key) {
    if (!key) return '—';
    return (state.booksByKey[key] && state.booksByKey[key].name) || key;
  }

  function getLog(slug) {
    return (state.data && state.data.logs && state.data.logs[slug]) || [];
  }

  // Yes/No markets. Double-double / triple-double are worked out from each game's box score
  // (10+ in at least two, or three, of PTS, REB, AST, STL, BLK): 1 = Yes, 0 = No.
  // First field goal / first basket have no game-by-game result in the logs.
  const DD_MARKETS = { player_double_double: 2, player_triple_double: 3 };
  const NO_HISTORY_MARKETS = new Set(['player_first_field_goal', 'player_first_basket']);
  const DD_CATS = ['player_points', 'player_rebounds', 'player_assists', 'player_steals', 'player_blocks'];
  const EXTRA_MARKETS = [
    { key: 'player_double_double', short: 'DD', label: 'Double-Double' },
    { key: 'player_triple_double', short: 'TD', label: 'Triple-Double' },
    { key: 'player_first_field_goal', short: '1st FG', label: 'First Field Goal' },
    { key: 'player_first_basket', short: '1st Bsk', label: 'First Basket' },
    { key: 'player_points_10plus', short: 'PTS', label: '10+ Points' },
    { key: 'player_points_15plus', short: 'PTS', label: '15+ Points' },
  ];
  function isDDMarket(k) { return Object.prototype.hasOwnProperty.call(DD_MARKETS, k); }
  function isNoHistoryMarket(k) { return NO_HISTORY_MARKETS.has(k); }
  function isYesNoMarket(k) { return isDDMarket(k) || isNoHistoryMarket(k); }
  function sideWord(k, side, cap) {
    if (isYesNoMarket(k)) return side === 'u' ? 'No' : 'Yes';
    return side === 'u' ? (cap ? 'Under' : 'under') : (cap ? 'Over' : 'over');
  }

  function statVal(row, propType) {
    if (isDDMarket(propType)) {
      let cats = 0, seen = false;
      for (let i = 0; i < DD_CATS.length; i++) {
        const idx = state.fieldIdx[DD_CATS[i]];
        if (idx == null) continue;
        const v = row[idx];
        if (v == null || isNaN(Number(v))) continue;
        seen = true;
        if (Number(v) >= 10) cats++;
      }
      return seen ? (cats >= DD_MARKETS[propType] ? 1 : 0) : null;
    }
    if (isNoHistoryMarket(propType)) return null;
    // Milestone markets (e.g. player_points_15plus, line 14.5) use the logged base stat.
    const ms = /^(.*)_\d+plus$/.exec(propType);
    if (ms && state.fieldIdx[propType] == null && state.fieldIdx[ms[1]] != null) {
      return row[state.fieldIdx[ms[1]]];
    }
    const idx = state.fieldIdx[propType];
    return idx != null ? row[idx] : null;
  }

  function calcStats(games, propType, line, side) {
    if (!games || !games.length || line == null || isNaN(Number(line))) {
      return { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
    }
    const ln = Number(line);
    let hits = 0, total = 0, sum = 0, n = 0;
    for (let i = 0; i < games.length; i++) {
      const v = statVal(games[i], propType);
      if (v == null || isNaN(Number(v))) continue;
      const nv = Number(v);
      sum += nv; n++;
      if (nv === ln) continue;
      total++;
      if ((side === 'o' && nv > ln) || (side === 'u' && nv < ln)) hits++;
    }
    let streak = 0;
    for (let i = games.length - 1; i >= 0; i--) {
      const v = statVal(games[i], propType);
      if (v == null || isNaN(Number(v))) continue;
      const nv = Number(v);
      if (nv === ln) continue;
      const hit = (side === 'o' && nv > ln) || (side === 'u' && nv < ln);
      if (hit) streak++; else break;
    }
    return {
      hits,
      total,
      pct: total ? Math.round((hits / total) * 100) : null,
      avg: n ? sum / n : null,
      streak,
    };
  }

  function sliceGames(log, opp) {
    const f = state.fieldIdx;
    const s25 = [];
    const s26 = [];
    const h2h = [];
    for (let i = 0; i < log.length; i++) {
      const g = log[i];
      if (g[f.season] === 2025) s25.push(g);
      else if (g[f.season] === 2026) s26.push(g);
      if (opp && g[f.opp] === opp) h2h.push(g);
    }
    return {
      s25,
      s26,
      h2h,
      l5: log.slice(-5),
      l10: log.slice(-10),
      l20: log.slice(-20),
      all: log,
    };
  }

  function applyQuickFilters(log, filters) {
    const f = state.fieldIdx;
    return log.filter(g => {
      if (filters.venue === 'home' && g[f.home] !== 1) return false;
      if (filters.venue === 'away' && g[f.home] !== 0) return false;
      if (filters.rest === '1plus' && (g[f.rest_days] == null || g[f.rest_days] < 1)) return false;
      if (filters.rest === 'b2b' && g[f.rest_days] !== 0) return false;
      if (filters.result === 'win' && g[f.win] !== 1) return false;
      if (filters.result === 'loss' && g[f.win] !== 0) return false;
      if (filters.min25 && (g[f.minutes] == null || g[f.minutes] < 25)) return false;
      if (filters.s26Only && g[f.season] !== 2026) return false;
      return true;
    });
  }

  function toast(msg) {
    if (window.ZS_COPY && window.ZS_COPY.toast) {
      window.ZS_COPY.toast(msg);
      return;
    }
    let t = document.getElementById('zs-toast');
    if (!t) { t = document.createElement('div'); t.id = 'zs-toast'; t.className = 'zs-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 3000);
  }

  function ensureTooltip() {
    if (!tooltipEl) {
      tooltipEl = document.createElement('div');
      tooltipEl.className = 'nba-tooltip';
      document.body.appendChild(tooltipEl);
    }
    return tooltipEl;
  }

  function hideTooltip() {
    if (tooltipEl) tooltipEl.classList.remove('on');
  }

  /* ===================== FAVORITES (saved in this browser) ===================== */
  const FAV_KEY = 'zs_fav_nba_v1';
  let favSet = null;
  function favs() {
    if (favSet) return favSet;
    favSet = new Set();
    try { const a = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); if (Array.isArray(a)) a.forEach(x => favSet.add(String(x))); } catch (e) {}
    return favSet;
  }
  function favId(slug, mKey) { return slug + '|' + mKey; }
  function toggleFav(id) {
    const f = favs();
    if (f.has(id)) f.delete(id); else f.add(id);
    try { localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(f))); } catch (e) {}
    return f.has(id);
  }
  function heartSVG(on) {
    return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.1C1.4 8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.6 3.5 4.3 6.9-1.8 4.5-9.3 9.1-9.3 9.1z" fill="' + (on ? '#fb7185' : 'none') + '" stroke="' + (on ? '#fb7185' : 'currentColor') + '" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  }
  function favBtnHtml(slug, mKey, extra) {
    const on = favs().has(favId(slug, mKey));
    return '<button type="button" class="zs-fav-btn' + (on ? ' on' : '') + (extra ? ' ' + extra : '') + '" data-fav="' + esc(favId(slug, mKey)) + '" aria-pressed="' + on + '" title="' + (on ? 'Remove from Favorites' : 'Add to Favorites') + '" aria-label="' + (on ? 'Remove from Favorites' : 'Add to Favorites') + '">' + heartSVG(on) + '</button>';
  }

  /* ===================== WITH/WITHOUT SPLITS (teammates + opponents) ===================== */
  // A player's log "covers" a date only if that date lies within the span of that
  // player's own logged games for the relevant team. Games outside that span are never
  // counted as "without", so a missing log is never treated as proof a player was out.
  const TEAM_DATE_CACHE = {};
  function teamGameDates(team) {
    if (TEAM_DATE_CACHE[team]) return TEAM_DATE_CACHE[team];
    const f = state.fieldIdx;
    const set = new Set();
    Object.keys(state.data.logs || {}).forEach(slug => {
      (state.data.logs[slug] || []).forEach(g => { if (g[f.team] === team) set.add(g[f.date]); });
    });
    TEAM_DATE_CACHE[team] = set;
    return set;
  }
  function nbaNameOf(slug) {
    const p = state.data.players && state.data.players[slug];
    if (p && p.name) return p.name;
    const lp = state.data.log_players && state.data.log_players[slug];
    return (lp && lp.name) || slug;
  }
  function nbaTeamOf(slug) {
    const p = state.data.players && state.data.players[slug];
    if (p && p.team) return p.team;
    const lp = state.data.log_players && state.data.log_players[slug];
    return (lp && lp.team) || null;
  }
  function otherInfo(slug, team) {
    const f = state.fieldIdx;
    const log = getLog(slug);
    const dates = log.filter(g => g[f.team] === team).map(g => g[f.date]).sort();
    if (!dates.length) return null;
    return { played: new Set(dates), first: dates[0], last: dates[dates.length - 1], teamDates: teamGameDates(team) };
  }
  function teammateInfo(pl, mateSlug) { return otherInfo(mateSlug, pl.team); }
  function mateStatus(info, g, f) {
    const dt = g[f.date];
    if (!info || g[f.team] == null) return null;
    if (dt < info.first || dt > info.last) return null;
    if (!info.teamDates.has(dt)) return null;
    return info.played.has(dt) ? 'with' : 'without';
  }
  function splitStatus(pl, split, g) {
    const f = state.fieldIdx;
    if (!split || !g) return null;
    if (split.kind === 'opp') {
      const oppTeam = nbaTeamOf(split.slug) || pl.opponent;
      if (g[f.opp] !== oppTeam) return null;
      const info = otherInfo(split.slug, oppTeam);
      if (!info) return null;
      const dt = g[f.date];
      if (dt < info.first || dt > info.last) return null;
      if (!info.teamDates.has(dt)) return null;
      return info.played.has(dt) ? 'with' : 'without';
    }
    return mateStatus(otherInfo(split.slug, g[f.team] || pl.team), g, f);
  }
  function coverageCounts(pl, log, slug, kind) {
    let w = 0, wo = 0;
    const split = { slug, kind, mode: 'with' };
    log.forEach(g => { const st = splitStatus(pl, split, g); if (st === 'with') w++; else if (st === 'without') wo++; });
    return { with: w, without: wo, covered: w + wo };
  }
  function rosterSlugsForTeam(team) {
    const seen = new Set();
    const out = [];
    const add = (slug, name) => {
      if (!slug || seen.has(slug) || !getLog(slug).length) return;
      seen.add(slug);
      out.push({ slug, name: name || nbaNameOf(slug) });
    };
    Object.values(state.data.players || {}).forEach(tp => { if (tp.team === team) add(tp.slug, tp.name); });
    Object.keys(state.data.log_players || {}).forEach(slug => {
      const lp = state.data.log_players[slug];
      if (lp && lp.team === team) add(slug, lp.name);
    });
    return out;
  }
  function teammateOptions(pl, log) {
    const out = [];
    rosterSlugsForTeam(pl.team).forEach(tp => {
      if (tp.slug === pl.slug) return;
      const c = coverageCounts(pl, log, tp.slug, 'tm');
      if (!c.covered) return;
      out.push({ slug: tp.slug, name: tp.name, with: c.with, without: c.without, covered: c.covered, kind: 'tm' });
    });
    out.sort((a, b) => b.without - a.without || b.covered - a.covered || a.name.localeCompare(b.name));
    return out;
  }
  function opponentOptions(pl, log) {
    const out = [];
    rosterSlugsForTeam(pl.opponent).forEach(tp => {
      const c = coverageCounts(pl, log, tp.slug, 'opp');
      if (!c.covered) return;
      out.push({ slug: tp.slug, name: tp.name, with: c.with, without: c.without, covered: c.covered, kind: 'opp' });
    });
    out.sort((a, b) => b.without - a.without || b.covered - a.covered || a.name.localeCompare(b.name));
    return out;
  }
  function splitsOf(scope) { return scope === 'reef' ? state.reefSplits : state.splits; }
  function todayOutOf(scope) { return scope === 'reef' ? state.reefTodayOut : state.todayOut; }
  function setTodayOut(scope, on) { if (scope === 'reef') state.reefTodayOut = !!on; else state.todayOut = !!on; }
  function applySplits(log, pl, splits) {
    if (!splits || !splits.length) return log;
    return log.filter(g => splits.every(sp => splitStatus(pl, sp, g) === sp.mode));
  }
  function applyMateFilter(log, pl) { return applySplits(log, pl, state.splits); }
  function nbaOutSlugs(pl) {
    const roster = Array.isArray(state.data.def_roster) ? state.data.def_roster : [];
    const teams = new Set([pl.team, pl.opponent]);
    const out = [];
    roster.forEach(rp => {
      if (!teams.has(rp.team)) return;
      if (!['OUT', 'O'].includes(String(rp.injury_status || '').toUpperCase())) return;
      if (rp.slug === pl.slug) return;
      if (!getLog(rp.slug).length) return;
      out.push({ slug: rp.slug, name: rp.name || nbaNameOf(rp.slug), kind: rp.team === pl.team ? 'tm' : 'opp' });
    });
    return out;
  }
  function todayOutActive(pl, scope) {
    const outs = nbaOutSlugs(pl);
    if (!outs.length) return false;
    const splits = splitsOf(scope);
    return outs.every(o => splits.some(s => s.slug === o.slug && s.mode === 'without'));
  }
  function toggleTodayOut(pl, scope) {
    const outs = nbaOutSlugs(pl);
    const splits = splitsOf(scope);
    if (todayOutActive(pl, scope)) {
      const drop = new Set(outs.map(o => o.slug));
      const next = splits.filter(s => !drop.has(s.slug));
      if (scope === 'reef') state.reefSplits = next; else state.splits = next;
      setTodayOut(scope, false);
    } else {
      outs.forEach(o => {
        const hit = splits.find(s => s.slug === o.slug);
        if (hit) hit.mode = 'without';
        else splits.push({ slug: o.slug, mode: 'without', kind: o.kind });
      });
      setTodayOut(scope, true);
    }
  }
  function addSplit(scope, slug, kind) {
    if (!slug) return;
    const splits = splitsOf(scope);
    if (splits.some(s => s.slug === slug)) return;
    splits.push({ slug, mode: 'without', kind: kind === 'opp' ? 'opp' : 'tm' });
  }
  function notableOutsForGame(pl, g) {
    const f = state.fieldIdx;
    const date = g[f.date], team = g[f.team], opp = g[f.opp];
    if (!date || !team || !opp || opp !== pl.opponent) return [];
    const outs = [];
    const consider = (slug, kind, sideTeam) => {
      if (!slug || slug === pl.slug) return;
      const info = otherInfo(slug, sideTeam);
      if (!info) return;
      if (date < info.first || date > info.last) return;
      if (!info.teamDates.has(date)) return;
      if (!info.played.has(date)) outs.push({ slug, name: nbaNameOf(slug), kind });
    };
    const loggedFor = sideTeam => {
      const seen = new Set();
      Object.keys(state.data.logs || {}).forEach(slug => {
        if (seen.has(slug)) return;
        if (getLog(slug).some(row => row[f.team] === sideTeam)) { seen.add(slug); }
      });
      return Array.from(seen);
    };
    loggedFor(team).forEach(slug => consider(slug, 'tm', team));
    loggedFor(opp).forEach(slug => consider(slug, 'opp', opp));
    outs.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : (a.kind === 'tm' ? -1 : 1)));
    return outs;
  }
  function outsLabel(outs) {
    if (!outs || !outs.length) return '';
    const names = outs.map(o => o.name);
    if (names.length <= 4) return names.join(', ');
    return names.slice(0, 4).join(', ') + ' +' + (names.length - 4);
  }
  function h2hOutMark(cx, y) {
    return '<circle class="zs-h2h-out" cx="' + cx.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="5" fill="#f59e0b" stroke="#0b0e14" stroke-width="1"/>' +
      '<text x="' + cx.toFixed(1) + '" y="' + (y + 3.1).toFixed(1) + '" text-anchor="middle" fill="#0b0e14" font-size="8" font-weight="800">!</text>';
  }
  function renderSplitControls(pl, log, scope, shown) {
    const mateOpts = teammateOptions(pl, log);
    const oppOpts = opponentOptions(pl, log);
    const splits = splitsOf(scope).filter(s => {
      const pool = s.kind === 'opp' ? oppOpts : mateOpts;
      return pool.some(o => o.slug === s.slug) || getLog(s.slug).length;
    });
    if (scope === 'reef') state.reefSplits = splits; else state.splits = splits;
    const outs = nbaOutSlugs(pl);
    const onOut = todayOutActive(pl, scope);
    setTodayOut(scope, onOut);
    const prefix = scope === 'reef' ? 'reef' : 'prof';
    if (!mateOpts.length && !oppOpts.length && !outs.length && !splits.length) return '';
    let html = '<div class="zs-split no-capture' + (scope === 'reef' ? ' reef-split' : '') + '" data-split-scope="' + scope + '">';
    html += '<div class="zs-split-row">';
    if (mateOpts.length) {
      html += '<span class="zs-split-ctl"><label for="nba-' + prefix + '-tm">Teammate</label>' +
        '<select id="nba-' + prefix + '-tm" class="nba-sel" data-split-add="' + scope + '" data-split-kind="tm" aria-label="Add teammate With or Without split">' +
        '<option value="">Add teammate</option>' +
        mateOpts.filter(m => !splits.some(s => s.slug === m.slug)).map(m => '<option value="' + esc(m.slug) + '">' + esc(m.name) + '</option>').join('') +
        '</select></span>';
    }
    if (oppOpts.length) {
      html += '<span class="zs-split-ctl"><label for="nba-' + prefix + '-opp">Opponent</label>' +
        '<select id="nba-' + prefix + '-opp" class="nba-sel" data-split-add="' + scope + '" data-split-kind="opp" aria-label="Add opponent With or Without split">' +
        '<option value="">Add opponent</option>' +
        oppOpts.filter(m => !splits.some(s => s.slug === m.slug)).map(m => '<option value="' + esc(m.slug) + '">' + esc(m.name) + '</option>').join('') +
        '</select></span>';
    }
    if (outs.length) {
      html += '<button type="button" class="zs-today-out' + (onOut ? ' on' : '') + '" data-today-out="' + scope + '" aria-pressed="' + onOut + '">Today\'s Out</button>';
    }
    if (splits.length) html += '<button type="button" class="zs-split-clear" data-split-clear="' + scope + '">Clear</button>';
    html += '</div>';
    if (splits.length === 1) {
      const sp = splits[0];
      const pool = sp.kind === 'opp' ? oppOpts : mateOpts;
      const sel = pool.find(m => m.slug === sp.slug) || { with: 0, without: 0, covered: 0, name: nbaNameOf(sp.slug) };
      html += '<div class="zs-split-row"><span class="nba-seg zs-mate-mode">' +
        '<button type="button" data-split-mode="' + scope + '" data-split-slug="' + esc(sp.slug) + '" data-mode="with" class="' + (sp.mode === 'with' ? 'on' : '') + '">With <span>' + sel.with + '</span></button>' +
        '<button type="button" data-split-mode="' + scope + '" data-split-slug="' + esc(sp.slug) + '" data-mode="without" class="' + (sp.mode === 'without' ? 'on' : '') + '">Without <span>' + sel.without + '</span></button>' +
        '</span><span class="zs-split-n">' + esc(sel.name) + (sp.kind === 'opp' ? ' · Opp' : '') + ' · ' + sel.covered + ' covered games · showing ' + shown + '</span>' +
        '<button type="button" class="zs-split-clear" data-split-remove="' + scope + '" data-split-slug="' + esc(sp.slug) + '">Remove</button></div>';
    } else if (splits.length > 1) {
      html += '<div class="zs-split-chips">' + splits.map(sp => {
        const nm = nbaNameOf(sp.slug);
        return '<span class="zs-split-chip ' + sp.mode + (sp.kind === 'opp' ? ' opp' : '') + '">' +
          '<button type="button" data-split-toggle="' + scope + '" data-split-slug="' + esc(sp.slug) + '" title="Toggle With / Without">' +
          (sp.mode === 'with' ? 'With ' : 'Without ') + esc(nm) + (sp.kind === 'opp' ? ' <small>Opp</small>' : '') +
          '</button><button type="button" class="zs-split-x" data-split-remove="' + scope + '" data-split-slug="' + esc(sp.slug) + '" aria-label="Remove ' + esc(nm) + '">×</button></span>';
      }).join('') + '</div>';
      html += '<div class="zs-split-n">Showing ' + shown + ' games matching every chip</div>';
    }
    html += '</div>';
    return html;
  }
  function handleSplitClick(t) {
    const add = null;
    const today = t.closest('[data-today-out]');
    if (today) {
      const pl = state.data.players[state.playerSlug];
      if (pl) toggleTodayOut(pl, today.dataset.todayOut);
      render();
      return true;
    }
    const clr = t.closest('[data-split-clear]');
    if (clr) {
      if (clr.dataset.splitClear === 'reef') { state.reefSplits = []; state.reefTodayOut = false; }
      else { state.splits = []; state.todayOut = false; }
      render();
      return true;
    }
    const rm = t.closest('[data-split-remove]');
    if (rm) {
      const scope = rm.dataset.splitRemove;
      const slug = rm.dataset.splitSlug;
      if (scope === 'reef') state.reefSplits = state.reefSplits.filter(s => s.slug !== slug);
      else state.splits = state.splits.filter(s => s.slug !== slug);
      render();
      return true;
    }
    const tog = t.closest('[data-split-toggle]');
    if (tog) {
      const scope = tog.dataset.splitToggle;
      const slug = tog.dataset.splitSlug;
      splitsOf(scope).forEach(s => { if (s.slug === slug) s.mode = s.mode === 'with' ? 'without' : 'with'; });
      render();
      return true;
    }
    const md = t.closest('[data-split-mode]');
    if (md) {
      const scope = md.dataset.splitMode;
      const slug = md.dataset.splitSlug;
      splitsOf(scope).forEach(s => { if (s.slug === slug) s.mode = md.dataset.mode === 'with' ? 'with' : 'without'; });
      render();
      return true;
    }
    return !!add;
  }
  function bindSplitSelects(scopeRoot) {
    (scopeRoot || rootEl).querySelectorAll('[data-split-add]').forEach(sel => {
      if (sel._zsSplitBound) return;
      sel._zsSplitBound = true;
      sel.addEventListener('change', ev => {
        addSplit(sel.dataset.splitAdd, ev.target.value, sel.dataset.splitKind);
        render();
      });
    });
  }

  const REDUCED = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function updateHash() {
    let h = '#nba';
    if (state.view === 'player' && state.playerSlug) {
      const params = new URLSearchParams();
      params.set('p', state.playerSlug);
      params.set('m', state.propType || 'player_points');
      if (state.activeLine != null) params.set('l', String(state.activeLine));
      params.set('s', state.pSide || 'o');
      h = '#nba/' + params.toString();
    }
    if (location.hash !== h) history.replaceState(null, '', h);
    if (h === '#nba' && state.subtab === 'defensive') history.replaceState(null, '', '#nba/defensive');
    if (h === '#nba' && state.subtab === 'projections') history.replaceState(null, '', '#nba/projections');
    if (h === '#nba' && state.subtab === 'quarters') history.replaceState(null, '', '#nba/quarters');
    if (h === '#nba' && state.subtab === 'trends') history.replaceState(null, '', '#nba/trends');
  }

  function parseSubHash(sub) {
    if (!sub) {
      state.subtab = 'props';
      state.view = 'grid';
      return;
    }
    const clean = String(sub).replace(/^\/+/, '');
    if (clean === 'defensive') {
      state.subtab = 'defensive';
      return;
    }
    if (clean === 'quarters') {
      state.subtab = 'quarters';
      state.view = 'grid';
      return;
    }
    if (clean === 'trends') {
      state.subtab = 'trends';
      state.view = 'grid';
      return;
    }
    if (clean === 'projections') {
      state.subtab = 'projections';
      if (state.view !== 'player') state.view = 'grid';
      return;
    }
    if (clean.startsWith('p=')) {
      const params = new URLSearchParams(clean);
      const slug = params.get('p');
      const m = params.get('m');
      const l = params.get('l');
      const s = params.get('s');
      if (slug && state.data && state.data.players[slug]) {
        state.subtab = 'props';
        state.view = 'player';
        state.playerSlug = slug;
        const pl = state.data.players[slug];
        const targetM = (m && pl.markets[m]) ? m : (pl.markets.player_points ? 'player_points' : Object.keys(pl.markets)[0]);
        state.propType = targetM;
        state.activeLine = (l != null && l !== '' && !isNaN(Number(l))) ? Number(l) : (pl.markets[targetM] ? pl.markets[targetM].line : null);
        state.pSide = (s === 'u' ? 'u' : 'o');
        state.sideDvpPos = pl.position;
        return;
      }
    }
    state.subtab = 'props';
    state.view = 'grid';
  }

  function playerHash() {
    const params = new URLSearchParams();
    params.set('p', state.playerSlug);
    params.set('m', state.propType || 'player_points');
    if (state.activeLine != null) params.set('l', String(state.activeLine));
    params.set('s', state.pSide || 'o');
    return '#nba/' + params.toString();
  }
  let projReturn = false;
  function baseHash() { return state.subtab === 'defensive' ? '#nba/defensive' : (state.subtab === 'projections' ? '#nba/projections' : (state.subtab === 'quarters' ? '#nba/quarters' : (state.subtab === 'trends' ? '#nba/trends' : '#nba'))); }

  function openPlayer(slug, propType, side, customLine) {
    if (!state.data || !state.data.players[slug]) return;
    const pl = state.data.players[slug];
    const wasOpen = state.view === 'player';
    const prevSlug = state.playerSlug;
    if (!wasOpen) {
      state.gridScrollY = window.scrollY || window.pageYOffset || 0;
      state.lastFocusEl = document.activeElement;
      if (state.subtab !== 'projections') projReturn = false;
    }
    state.lastOpenedSlug = slug;
    state.view = 'player';
    state.playerSlug = slug;
    const mKey = (propType && pl.markets[propType])
      ? propType
      : (pl.markets.player_points ? 'player_points' : Object.keys(pl.markets)[0]);
    state.propType = mKey;
    state.pSide = side === 'u' ? 'u' : 'o';
    state.activeLine = customLine != null ? Number(customLine) : (pl.markets[mKey] ? pl.markets[mKey].line : 0.5);
    state.sideDvpPos = pl.position;
    state.railModal = false;
    if (!wasOpen) {
      state.filters = { venue: null, rest: null, result: null, min25: false, s26Only: false };
      state.splits = [];
      state.todayOut = false;
      state.similarOnly = false;
    } else if (prevSlug && prevSlug !== slug) {
      state.splits = [];
      state.todayOut = false;
      state.similarOnly = false;
    }
    if (!wasOpen) {
      history.pushState({ zsNbaOverlay: 1 }, '', playerHash());
      state.overlayPushed = true;
    } else {
      history.replaceState(history.state, '', playerHash());
    }
    render();
    if (!wasOpen) {
      const panel = rootEl.querySelector('.zs-ov-panel');
      if (panel) { panel.scrollTop = 0; try { panel.focus({ preventScroll: true }); } catch (e) { panel.focus(); } }
    }
  }

  function restoreGridPosition() {
    if (!state.restorePending || state.view === 'player') return;
    state.restorePending = false;
    window.scrollTo(0, state.gridScrollY || 0);
    let lf = state.lastFocusEl;
    if (!lf || !document.contains(lf) || lf === document.body) {
      const slug = state.lastOpenedSlug;
      lf = slug ? rootEl.querySelector('[data-open-player="' + slug + '"]') : null;
      if (lf && !lf.hasAttribute('tabindex')) lf.setAttribute('tabindex', '-1');
    }
    if (lf && document.contains(lf)) { try { lf.focus({ preventScroll: true }); } catch (e) {} }
    state.lastFocusEl = null;
  }

  function finishCloseOverlay() {
    state.view = 'grid';
    state.playerSlug = null;
    state.railModal = false;
    state.overlayPushed = false;
    state.restorePending = true;
    render();
    let lf = state.lastFocusEl;
    if (!lf || !document.contains(lf) || lf === document.body) {
      const slug = state.lastOpenedSlug;
      lf = slug ? rootEl.querySelector('[data-open-player="' + slug + '"]') : null;
      if (lf && !lf.hasAttribute('tabindex')) lf.setAttribute('tabindex', '-1');
    }
    if (lf && document.contains(lf)) { try { lf.focus({ preventScroll: true }); } catch (e) {} }
    state.lastFocusEl = null;
  }

  function closeOverlay() {
    if (state.view !== 'player') return;
    if (state.overlayPushed) {
      history.back(); // popstate closes the overlay
    } else {
      history.replaceState(null, '', baseHash());
      finishCloseOverlay();
    }
  }

  window.addEventListener('popstate', () => {
    if (!rootEl || !state.data) return;
    const h = decodeURIComponent(location.hash || '');
    if (!(h === '#nba' || h.startsWith('#nba/'))) return;
    const sub = h.startsWith('#nba/') ? h.slice(5) : '';
    const isPlayer = sub.replace(/^\/+/, '').startsWith('p=');
    if (state.view === 'player' && !isPlayer) { finishCloseOverlay(); return; }
    if (isPlayer) {
      const wasOpen = state.view === 'player';
      parseSubHash(sub);
      if (!wasOpen) { state.gridScrollY = window.scrollY || 0; state.overlayPushed = false; }
      render();
    }
  });

  async function loadData() {
    if (state.data || state.loading) return;
    state.loading = true;
    render();
    try {
      const r = await fetch('./nba_data.json?t=' + Math.floor(Date.now() / 60000));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = normalizeNbaDvpData(await r.json());
      state.data = d;
      Object.keys(TEAM_DATE_CACHE).forEach(k => { delete TEAM_DATE_CACHE[k]; });
      loadExtras();
      loadTracking();
      loadNbaResearch();
      loadNbaSimilar();
      state.fieldIdx = {};
      (d.log_fields || []).forEach((k, i) => { state.fieldIdx[k] = i; });
      state.booksByKey = {};
      (d.books || []).forEach(b => { state.booksByKey[b.key] = b; });
      state.gamesById = {};
      (d.games || []).forEach(g => { state.gamesById[g.id] = g; });
      gridCache = null;
      if (state._pendingHash != null) {
        parseSubHash(state._pendingHash);
        state._pendingHash = null;
      }
    } catch (e) {
      state.err = e.message || String(e);
    } finally {
      state.loading = false;
      render();
    }
  }

  /* ===================== PROPS GRID ===================== */
  function buildGridRows() {
    const d = state.data;
    const key = state.side + '|' + state.dvpWindow;
    if (gridCache && gridCache.key === key) return gridCache.rows;

    const rows = [];
    const players = Object.values(d.players || {});
    for (let i = 0; i < players.length; i++) {
      const pl = players[i];
      const log = getLog(pl.slug);
      const sl = log.length ? sliceGames(log, pl.opponent) : null;
      const mKeys = Object.keys(pl.markets || {});
      for (let j = 0; j < mKeys.length; j++) {
        const mKey = mKeys[j];
        if (!CORE_SET.has(mKey)) continue;
        const mk = pl.markets[mKey];
        if (!mk || mk.line == null) continue;
        const line = Number(mk.line);
        const price = state.side === 'o' ? mk.over_price : mk.under_price;
        const book = state.side === 'o' ? mk.over_book : mk.under_book;
        const hasStat = state.fieldIdx[mKey] != null && sl != null;

        const l5 = hasStat ? calcStats(sl.l5, mKey, line, state.side) : { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
        const l10 = hasStat ? calcStats(sl.l10, mKey, line, state.side) : { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
        const l20 = hasStat ? calcStats(sl.l20, mKey, line, state.side) : { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
        const s26 = hasStat ? calcStats(sl.s26, mKey, line, state.side) : { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
        const s25 = hasStat ? calcStats(sl.s25, mKey, line, state.side) : { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
        const h2h = hasStat ? calcStats(sl.h2h, mKey, line, state.side) : { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
        const fullStreak = hasStat ? calcStats(log, mKey, line, state.side).streak : 0;

        const dvp = getDvpEntry(propDvpKey(mKey), pl.position, pl.opponent, state.dvpWindow);
        const alignedEdge = (mk.edge != null && mk.edge_side === state.side) ? Number(mk.edge) : null;
        const score = alignedEdge != null ? Math.min(99, Math.round(50 + alignedEdge * 2.2)) : (l10.pct != null ? l10.pct : 0);
        const avgDelta = l10.avg != null ? (l10.avg - line) : null;

        rows.push({
          slug: pl.slug,
          name: pl.name,
          team: pl.team,
          pos: pl.position,
          opp: pl.opponent,
          home: pl.home,
          gameId: pl.game_id,
          headshot: pl.headshot,
          hasLog: pl.has_log,
          mKey,
          mLabel: propLabel(mKey, mk.label),
          line,
          price: price != null ? Number(price) : null,
          book,
          proj: mk.proj != null ? Number(mk.proj) : null,
          edge: alignedEdge,
          score,
          l5, l10, l20, s26, s25, h2h,
          avgDelta,
          streak: fullStreak,
          dvp,
          dvpRank: dvp ? dvp.rank : 99,
        });
      }
    }
    gridCache = { key, rows };
    return rows;
  }

  function gaugeSVG(val, max, color, label, sub) {
    const pct = Math.max(0, Math.min(1, val / max));
    const r = 14, c = 2 * Math.PI * r;
    const dash = (pct * c).toFixed(1);
    return '<span class="nba-gauge"><svg viewBox="0 0 36 36">' +
      '<circle cx="18" cy="18" r="' + r + '" fill="none" stroke="rgba(46,58,82,.6)" stroke-width="2.6"/>' +
      '<circle cx="18" cy="18" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="2.6" stroke-linecap="round" ' +
      'stroke-dasharray="' + dash + ' ' + c.toFixed(1) + '" transform="rotate(-90 18 18)"/>' +
      '<text x="18" y="' + (sub ? '16.5' : '21') + '" text-anchor="middle" fill="' + color + '" font-size="' + (sub ? '8.5' : '10') + '" font-weight="700">' + esc(label) + '</text>' +
      (sub ? '<text x="18" y="25" text-anchor="middle" fill="#6b7a90" font-size="6.2" font-weight="600">' + esc(sub) + '</text>' : '') +
      '</svg></span>';
  }

  function renderHitCell(st) {
    if (!st || !st.total || st.pct == null) {
      return '<td class="nba-hr-cell"><span class="nba-hr-na">—</span></td>';
    }
    const c = hrStyle(st.pct);
    return '<td class="nba-hr-cell" style="background:' + c.bg + '">' +
      '<span class="nba-hr-inner"><span class="nba-hr-frac">' + st.hits + '/' + st.total + '</span>' +
      '<span class="nba-hr-chip" style="background:' + c.chipBg + ';color:' + c.fg + '">' + st.pct + '%</span></span></td>';
  }

  // Compact Game Selector Strip (shared by Player Props and Defensive Matchups)
  function railLast(name) {
    const parts = String(name || '').trim().split(/\s+/);
    const suf = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i;
    if (parts.length >= 3 && suf.test(parts[parts.length - 1])) return parts[parts.length - 2] + ' ' + parts[parts.length - 1];
    if (parts.length >= 2 && suf.test(parts[parts.length - 1])) return parts.join(' ');
    return parts[parts.length - 1] || name;
  }

  function gameStripHtml(sel, attr) {
  let gamesHtml = '<div class="nba-games-strip">' +
    '<button class="nba-game-chip nba-game-chip-all' + (sel === 'all' ? ' on' : '') + '" data-game-pill="all">' +
    '<div class="nba-gc-top">All Games</div>' +
    '<div class="nba-gc-sub"><b>' + (state.data.games || []).length + '</b> Slate</div>' +
    '</button>';
  (state.data.games || []).forEach(g => {
    const awayTm = state.data.teams[g.away] || {};
    const homeTm = state.data.teams[g.home] || {};
    const ou = g.odds && g.odds.total != null ? 'O/U ' + g.odds.total : '';
    const sp = g.odds && g.odds.spread_home != null ? (g.odds.spread_home > 0 ? g.home + ' +' + g.odds.spread_home : g.home + ' ' + g.odds.spread_home) : '';
    gamesHtml += '<button class="nba-game-chip' + (sel === g.id ? ' on' : '') + '" data-game-pill="' + esc(g.id) + '">' +
      '<div class="nba-gc-top">' +
      (awayTm.logo ? '<img src="' + esc(awayTm.logo) + '" alt="' + esc(g.away) + '">' : '') +
      '<span>' + esc(g.away) + '</span>' +
      '<span class="nba-gc-at">@</span>' +
      (homeTm.logo ? '<img src="' + esc(homeTm.logo) + '" alt="' + esc(g.home) + '">' : '') +
      '<span>' + esc(g.home) + '</span>' +
      '</div>' +
      '<div class="nba-gc-sub"><span>' + esc(fmtTipShort(g.tip_et)) + '</span>' +
      (ou ? '<b>' + esc(ou) + '</b>' : '') +
      (sp ? '<span>' + esc(sp) + '</span>' : '') +
      '</div></button>';
  });
  gamesHtml += '</div>';

    return attr && attr !== 'data-game-pill' ? gamesHtml.split('data-game-pill=').join(attr + '=') : gamesHtml;
  }

  function renderPropsGrid() {
    const d = state.data;
    const allRows = buildGridRows();
    const q = state.q.trim().toLowerCase();
    const minOddsNum = state.minOdds === 'any' ? null : Number(state.minOdds);

    const rows = allRows.filter(r => {
      if (state.category !== 'core' && r.mKey !== state.category) return false;
      if (state.gameId !== 'all' && r.gameId !== state.gameId) return false;
      if (state.minHit > 0 && (r.l10.pct == null || r.l10.pct < state.minHit)) return false;
      if (state.hrQuick === 'l10_70' && (r.l10.pct == null || r.l10.pct < 70)) return false;
      if (state.hrQuick === 'l10_80' && (r.l10.pct == null || r.l10.pct < 80)) return false;
      if (state.hrQuick === 'h2h_70' && (r.h2h.pct == null || r.h2h.pct < 70)) return false;
      if (minOddsNum != null && (r.price == null || r.price < minOddsNum)) return false;
      if (state.book !== 'all' && r.book !== state.book) return false;
      if (state.favOnly && !favs().has(favId(r.slug, r.mKey))) return false;
      if (q && !(r.name.toLowerCase().includes(q) || r.team.toLowerCase().includes(q) || r.opp.toLowerCase().includes(q) || r.mLabel.toLowerCase().includes(q))) return false;
      return true;
    });

    const nn = v => (v == null || (typeof v === 'number' && !isFinite(v))) ? null : v;
    const getVal = r => {
      switch (state.sortKey) {
        case 'edge': return nn(r.edge);
        case 'player': return r.name;
        case 'prop': return nn(r.line);
        case 'l10_avg': return nn(r.l10.avg);
        case 'odds': return nn(r.price);
        case 'streak': return nn(r.streak);
        case 'dvp': return nn(r.dvpRank);
        case 'l5_pct': return nn(r.l5.pct);
        case 'l10_pct': return nn(r.l10.pct);
        case 'l20_pct': return nn(r.l20.pct);
        case 'h2h_pct': return nn(r.h2h.pct);
        case 's26_pct': return nn(r.s26.pct);
        case 's25_pct': return nn(r.s25.pct);
        default: return nn(r.l10.pct);
      }
    };

    rows.sort((a, b) => {
      const av = getVal(a), bv = getVal(b);
      const am = av == null, bm = bv == null;
      if (am || bm) {
        if (am && bm) return 0;
        return am ? 1 : -1; // empty values always at the bottom
      }
      if (typeof av === 'string') { const c = av.localeCompare(bv) * state.sortDir; if (c) return c; }
      else if (av !== bv) return (av - bv) * state.sortDir;
      const al = a.l20.pct != null ? a.l20.pct : -1;
      const bl = b.l20.pct != null ? b.l20.pct : -1;
      if (al !== bl) return bl - al;
      return (b.edge || -99) - (a.edge || -99);
    });

    const arrow = k => state.sortKey === k ? '<span class="nba-sort-arrow on">' + (state.sortDir === -1 ? '▼' : '▲') + '</span>' : '<span class="nba-sort-arrow idle">↕</span>';
    const thCls = (k, extra) => (state.sortKey === k ? 'sorted ' : '') + (extra || '');

    // 1. Compact Game Selector Strip
    const gamesHtml = gameStripHtml(state.gameId, 'data-game-pill');

    // 2. Stat Category Pill Bar
    let catHtml = '<div class="nba-cat-bar">' +
      '<button class="nba-cat-pill' + (state.category === 'core' ? ' on' : '') + '" data-cat-pill="core">All Stats</button>';
    CORE_MARKETS.forEach(m => {
      catHtml += '<button class="nba-cat-pill' + (state.category === m.key ? ' on' : '') + '" data-cat-pill="' + esc(m.key) + '">' + esc(m.short) + '</button>';
    });
    catHtml += '</div>';

    // 3. High-Density Filter Toolbar
    const booksInRows = new Set();
    allRows.forEach(r => { if (r.book) booksInRows.add(r.book); });
    const bookList = Array.from(booksInRows).sort((a, b) => bookFull(a).localeCompare(bookFull(b)));
    const anyActive = state.q || state.category !== 'core' || state.gameId !== 'all' || state.minHit > 0 || state.hrQuick !== 'all' || state.favOnly || state.minOdds !== 'any' || state.book !== 'all';

    let html = gamesHtml + catHtml + '<div class="nba-controls">' +
      '<div class="nba-seg">' +
      '<button data-grid-side="o" class="' + (state.side === 'o' ? 'on-over' : '') + '">Over</button>' +
      '<button data-grid-side="u" class="' + (state.side === 'u' ? 'on-under' : '') + '">Under</button>' +
      '</div>' +
      '<div class="nba-search">' +
      '<svg viewBox="0 0 24 24" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<input id="nba-grid-q" type="text" value="' + esc(state.q) + '" placeholder="Search player, team, prop...">' +
      '</div>' +
      '<select id="nba-grid-minhit" class="nba-sel" aria-label="Minimum L10 Hit Rate">' +
      '<option value="0"' + (state.minHit === 0 ? ' selected' : '') + '>Hit Rate: Any</option>' +
      '<option value="50"' + (state.minHit === 50 ? ' selected' : '') + '>L10 ≥ 50%</option>' +
      '<option value="60"' + (state.minHit === 60 ? ' selected' : '') + '>L10 ≥ 60%</option>' +
      '<option value="70"' + (state.minHit === 70 ? ' selected' : '') + '>L10 ≥ 70%</option>' +
      '<option value="80"' + (state.minHit === 80 ? ' selected' : '') + '>L10 ≥ 80%</option>' +
      '<option value="90"' + (state.minHit === 90 ? ' selected' : '') + '>L10 ≥ 90%</option>' +
      '</select>' +
      '<select id="nba-grid-minodds" class="nba-sel" aria-label="Minimum Odds">' +
      '<option value="any"' + (state.minOdds === 'any' ? ' selected' : '') + '>Odds: Any</option>' +
      '<option value="-250"' + (state.minOdds === '-250' ? ' selected' : '') + '>-250 or better</option>' +
      '<option value="-200"' + (state.minOdds === '-200' ? ' selected' : '') + '>-200 or better</option>' +
      '<option value="-150"' + (state.minOdds === '-150' ? ' selected' : '') + '>-150 or better</option>' +
      '<option value="-125"' + (state.minOdds === '-125' ? ' selected' : '') + '>-125 or better</option>' +
      '<option value="100"' + (state.minOdds === '100' ? ' selected' : '') + '>+100 (Plus Money)</option>' +
      '</select>' +
      '<select id="nba-grid-book" class="nba-sel" aria-label="Sportsbook">' +
      '<option value="all"' + (state.book === 'all' ? ' selected' : '') + '>All Books</option>' +
      bookList.map(bk => '<option value="' + esc(bk) + '"' + (state.book === bk ? ' selected' : '') + '>' + esc(bookFull(bk)) + '</option>').join('') +
      '</select>' +
      '<div class="nba-hr-quick" role="group" aria-label="Hit-rate quick filter">' +
      [['all', 'All'], ['l10_70', 'L10 ≥ 70%'], ['l10_80', 'L10 ≥ 80%'], ['h2h_70', 'H2H ≥ 70%']].map(([k, l]) =>
        '<button type="button" class="nba-chip-btn' + (state.hrQuick === k ? ' on' : '') + '" data-hr-quick="' + k + '">' + l + '</button>').join('') +
      '</div>' +
      '<div class="nba-sort-ctl">' +
      '<label for="nba-grid-sort">Sort:</label>' +
      '<select id="nba-grid-sort" class="nba-sel" aria-label="Sort by">' +
      [['l10_pct', 'L10'], ['l5_pct', 'L5'], ['l20_pct', 'L20'], ['h2h_pct', 'H2H'], ['s26_pct', 'Season'], ['s25_pct', "'25-'26"], ['l10_avg', 'Avg'], ['odds', 'Odds'], ['dvp', 'Matchup'], ['edge', 'Shark Edge'], ['streak', 'Streak'], ['player', 'Player']].map(([k, l]) =>
        '<option value="' + k + '"' + (state.sortKey === k ? ' selected' : '') + '>' + l + '</option>').join('') +
      '</select>' +
      '<button type="button" class="nba-sort-dir" id="nba-grid-sortdir" title="Toggle ascending / descending" aria-label="Toggle sort direction">' + (state.sortDir === -1 ? '▼ Desc' : '▲ Asc') + '</button>' +
      '</div>' +
      (anyActive ? '<button class="nba-reset-btn" id="nba-grid-reset">Reset</button>' : '') +
      '<span class="nba-count">' + rows.length.toLocaleString() + ' props</span>' +
      '</div>';

    // 4. High-Density Dense Sortable Table
    html += '<div class="nba-table-wrap"><table class="nba-tbl"><thead><tr>' +
      '<th class="' + thCls('edge') + '" data-sort="edge">Edge' + arrow('edge') + '</th>' +
      '<th class="' + thCls('player', 'l') + '" data-sort="player">Player' + arrow('player') + '</th>' +
      '<th class="' + thCls('prop', 'l') + '" data-sort="prop">Prop' + arrow('prop') + '</th>' +
      '<th class="' + thCls('odds') + '" data-sort="odds">Odds' + arrow('odds') + '</th>' +
      '<th class="' + thCls('l10_avg') + '" data-sort="l10_avg">L10 Avg' + arrow('l10_avg') + '</th>' +
      '<th class="' + thCls('streak') + '" data-sort="streak">Streak' + arrow('streak') + '</th>' +
      '<th class="' + thCls('dvp') + '" data-sort="dvp"><span class="nba-th-dvp">Matchup' + arrow('dvp') +
      ' <select id="nba-dvp-win" aria-label="Matchup window">' +
      '<option value="season"' + (state.dvpWindow === 'season' ? ' selected' : '') + '>Szn</option>' +
      '<option value="last_10"' + (state.dvpWindow === 'last_10' ? ' selected' : '') + '>L10</option>' +
      '<option value="last_5"' + (state.dvpWindow === 'last_5' ? ' selected' : '') + '>L5</option>' +
      '</select></span></th>' +
      '<th class="' + thCls('l5_pct') + '" data-sort="l5_pct">L5' + arrow('l5_pct') + '</th>' +
      '<th class="' + thCls('l10_pct') + '" data-sort="l10_pct">L10' + arrow('l10_pct') + '</th>' +
      '<th class="' + thCls('l20_pct') + '" data-sort="l20_pct">L20' + arrow('l20_pct') + '</th>' +
      '<th class="' + thCls('h2h_pct') + '" data-sort="h2h_pct">H2H' + arrow('h2h_pct') + '</th>' +
      '<th class="' + thCls('s26_pct') + '" data-sort="s26_pct">Season' + arrow('s26_pct') + '</th>' +
      '<th class="' + thCls('s25_pct') + '" data-sort="s25_pct">\'25-\'26' + arrow('s25_pct') + '</th>' +
      '</tr></thead><tbody>';

    if (!rows.length) {
      html += '<tr><td colspan="13"><div class="nba-empty">No props match the current filters. Try loosening Hit Rate, Odds, or Book.</div></td></tr>';
    } else {
      const cap = Math.min(rows.length, 300);
      for (let i = 0; i < cap; i++) {
        const r = rows[i];
        const tm = d.teams[r.team] || {};
        const ringCol = teamColor(r.team);
        const edgeGauge = r.edge != null
          ? gaugeSVG(Math.min(25, r.edge), 25, r.edge >= 8 ? '#4ade80' : r.edge >= 3 ? '#22d3ee' : '#fbbf24', '+' + Math.round(r.edge) + '%', 'EDGE')
          : gaugeSVG(r.l10.pct || 0, 100, (r.l10.pct || 0) >= 70 ? '#4ade80' : (r.l10.pct || 0) >= 50 ? '#fbbf24' : '#64748b', r.l10.pct != null ? r.l10.pct + '%' : '—', 'L10');

        const streakHtml = r.streak >= 3
          ? '<span class="nba-streak hot">🔥' + r.streak + '</span>'
          : (r.streak === 2 ? '<span class="nba-streak warm">' + r.streak + '</span>' : '<span class="nba-streak">' + r.streak + '</span>');

        const dvpHtml = r.dvp
          ? '<span class="nba-match-cell"><span class="nba-match-opp">' + esc(r.opp) + ' vs ' + esc(r.pos) + '</span><span class="nba-rk ' + r.dvp.cls + '">#' + r.dvp.rank + '</span></span>'
          : '<span class="nba-rk n">—</span>';

        const deltaGood = r.avgDelta != null && ((state.side === 'o' && r.avgDelta > 0) || (state.side === 'u' && r.avgDelta < 0));
        const deltaCls = r.avgDelta == null ? 'neu' : (Math.abs(r.avgDelta) < 0.05 ? 'neu' : (deltaGood ? 'pos' : 'neg'));
        const deltaStr = r.avgDelta != null ? ((r.avgDelta >= 0 ? '+' : '') + r.avgDelta.toFixed(1)) : '—';

        html += '<tr data-open-player="' + esc(r.slug) + '" data-open-prop="' + esc(r.mKey) + '" data-open-line="' + r.line + '">' +
          '<td>' + edgeGauge + '</td>' +
          '<td class="l"><div class="nba-pl-cell">' +
          '<span class="nba-av" style="--ring-col:' + ringCol + '"><img crossorigin="anonymous" src="' + esc(r.headshot) + '" alt="' + esc(r.name) + '" loading="lazy"></span>' +
          '<div><div class="nba-pl-name">' + esc(r.name) + '</div>' +
          '<div class="nba-pl-sub">' +
          (tm.logo ? '<img src="' + esc(tm.logo) + '" alt="' + esc(r.team) + '" loading="lazy">' : '') +
          '<b>' + esc(r.team) + '</b> <span class="nba-pos-tag">' + esc(r.pos) + '</span> ' +
          '<span>' + (r.home ? 'vs ' : '@ ') + esc(r.opp) + '</span>' +
          '</div></div></div></td>' +
          '<td class="l"><span class="nba-prop-txt">' +
          '<span class="nba-prop-side ' + state.side + '">' + state.side + '</span>' +
          '<span class="nba-prop-line">' + r.line + '</span>' +
          '<span class="nba-prop-lbl">' + esc(r.mLabel) + '</span></span></td>' +
          '<td><span class="nba-odds-pill' + (r.price != null && r.price > 0 ? ' plus' : '') + '">' + fmtOdds(r.price) +
          (r.book ? '<span class="nba-book-tag">' + esc(bookShort(r.book)) + '</span>' : '') + '</span></td>' +
          '<td><span class="nba-avg-cell"><span class="nba-avg-val">' + fmtNum(r.l10.avg) + '</span>' +
          '<span class="nba-avg-delta ' + deltaCls + '">' + deltaStr + '</span></span></td>' +
          '<td>' + streakHtml + '</td>' +
          '<td>' + dvpHtml + '</td>' +
          renderHitCell(r.l5) +
          renderHitCell(r.l10) +
          renderHitCell(r.l20) +
          renderHitCell(r.h2h) +
          renderHitCell(r.s26) +
          renderHitCell(r.s25) +
          '</tr>';
      }
    }
    html += '</tbody></table></div>';
    if (state.gameId && state.gameId !== 'all') html += renderQuarterSplits([state.gameId]);
    if (rows.length > 300) {
      html += '<div style="text-align:center;font-size:11px;color:var(--zs-nba-dim);margin-top:8px;">Showing top 300 of ' + rows.length.toLocaleString() + ' props — use filters above to narrow.</div>';
    }
    return html;
  }

  /* ===================== PLAYER RESEARCH PAGE ===================== */
  function getWindowGames(filteredLog, opp, win) {
    const sl = sliceGames(filteredLog, opp);
    if (win === 'L5') return sl.l5;
    if (win === 'L10') return sl.l10;
    if (win === 'L20') return sl.l20;
    if (win === 'S26') return sl.s26;
    if (win === 'S25') return sl.s25;
    if (win === 'H2H') return sl.h2h;
    return sl.all;
  }


  // ZS26: on phones the game chart is laid out to the card's width so every game is visible without sideways scrolling.
  function zsFitPhoneW(kind){
    const iw = window.innerWidth || document.documentElement.clientWidth || 0;
    if(!iw || iw > 760) return 0;
    let m = 0;
    try {
      const el = document.querySelector(kind === 'nfl' ? '#panel-nfl .nfl-chart-scroll' : '#nba-chart-svg .zs-scrub');
      if(el && el.clientWidth > 120) m = el.clientWidth;
    } catch(e){}
    if(!m) m = iw - (kind === 'nfl' ? 68 : 48);
    return Math.max(220, Math.floor(m));
  }
  function zsRotLabel(cx, y, txt, fill, size, weight, family){
    const c = cx.toFixed(1), yy = y.toFixed(1);
    return '<text transform="rotate(-90 ' + c + ' ' + yy + ')" x="' + c + '" y="' + yy + '" text-anchor="end" dominant-baseline="central" fill="' + fill + '"' + (family ? ' font-family="' + family + '"' : '') + ' font-size="' + size + '" font-weight="' + weight + '">' + txt + '</text>';
  }

  function renderYesNoChartSVG(games, propType, side) {
    ZGL_GAMES = games || [];
    const f = state.fieldIdx;
    const n = games.length;
    const minBarSlot = n > 24 ? 34 : n > 14 ? 46 : 64;
    let padL = 40, padR = 16, padT = 30, padB = 54;
    let plotW = Math.max(580, n * minBarSlot);
    let W = padL + plotW + padR;
    let H = 300;
    const fitW = zsFitPhoneW('nba');
    const fit = fitW > 0;
    if (fit) { padL = 30; padR = 8; W = fitW; plotW = W - padL - padR; }
    let plotH = H - padT - padB;
    let baseY = padT + plotH;
    let yYes = padT + plotH * 0.18;
    let hYes = baseY - yYes;
    let hNo = Math.round(plotH * 0.16);
    const slot = plotW / n;
    const barW = fit ? Math.max(3, Math.min(64, slot * 0.8)) : Math.max(14, Math.min(64, slot * 0.8));
    const rot = fit && slot < 30;
    const labStep = rot ? Math.max(1, Math.ceil(11.5 / slot)) : 1;
    const dateStep = rot ? Math.max(labStep, Math.ceil(12 / slot)) : 1;
    const showVals = !fit || slot >= 7;
    if (rot) { padB = 66; H = 312; }
    plotH = H - padT - padB; baseY = padT + plotH; yYes = padT + plotH * 0.18; hYes = baseY - yYes; hNo = Math.round(plotH * 0.16);
    let svg = '<svg class="nba-yn-chart" viewBox="0 0 ' + W + ' ' + H + '" data-vb-w="' + W + '" style="' + (!fit && n > 14 ? 'width:' + W + 'px;max-width:none;' : 'width:100%;') + '" aria-label="Yes or no by game chart">';
    svg += '<line x1="' + padL + '" y1="' + yYes.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yYes.toFixed(1) + '" stroke="rgba(46,58,82,.42)" stroke-width="1"/>';
    svg += '<text x="' + (padL - 6) + '" y="' + (yYes + 3.5).toFixed(1) + '" text-anchor="end" fill="#94a3b8" font-size="10" font-weight="700">Yes</text>';
    svg += '<line x1="' + padL + '" y1="' + baseY.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + baseY.toFixed(1) + '" stroke="rgba(148,163,184,.55)" stroke-width="1.2"/>';
    svg += '<text x="' + (padL - 6) + '" y="' + (baseY + 3.5).toFixed(1) + '" text-anchor="end" fill="#94a3b8" font-size="10" font-weight="700">No</text>';
    const scrub = [];
    let yesN = 0, known = 0;
    for (let i = 0; i < n; i++) {
      const g = games[i];
      const raw = statVal(g, propType);
      const knownG = raw != null && !isNaN(Number(raw));
      const yes = knownG && Number(raw) === 1;
      if (knownG) { known++; if (yes) yesN++; }
      const hit = knownG && (side === 'u' ? !yes : yes);
      const fill = !knownG ? '#334155' : (hit ? '#1f9d4d' : '#c9302c');
      const cx = padL + slot * i + slot / 2;
      const x = cx - barW / 2;
      const bh = yes ? hYes : hNo;
      const y = baseY - bh;
      const opp = g[f.opp] || '';
      const mins = g[f.minutes] != null ? Math.round(Number(g[f.minutes])) + 'm' : '—';
      const plNow = state.data.players[state.playerSlug];
      const isH2H = !!(plNow && opp === plNow.opponent);
      const h2hOuts = isH2H && plNow ? notableOutsForGame(plNow, g) : [];
      const rad = Math.min(3, barW / 2, bh);
      const dPath = 'M ' + x.toFixed(1) + ' ' + baseY.toFixed(1) +
        ' L ' + x.toFixed(1) + ' ' + (y + rad).toFixed(1) +
        ' Q ' + x.toFixed(1) + ' ' + y.toFixed(1) + ' ' + (x + rad).toFixed(1) + ' ' + y.toFixed(1) +
        ' L ' + (x + barW - rad).toFixed(1) + ' ' + y.toFixed(1) +
        ' Q ' + (x + barW).toFixed(1) + ' ' + y.toFixed(1) + ' ' + (x + barW).toFixed(1) + ' ' + (y + rad).toFixed(1) +
        ' L ' + (x + barW).toFixed(1) + ' ' + baseY.toFixed(1) + ' Z';
      svg += '<g class="nba-bar-g zs-gl-bar" role="button" aria-label="' + esc((g[f.date] || '') + ' ' + (g[f.home] ? 'vs ' : '@ ') + (g[f.opp] || '') + ' · click to view game log') + '" data-gidx="' + i + '" data-yn="' + (knownG ? (yes ? 'yes' : 'no') : 'na') + '">';
      svg += '<rect class="zs-bar-slot" x="' + (padL + slot * i).toFixed(1) + '" y="' + padT + '" width="' + slot.toFixed(1) + '" height="' + (plotH + padB - 4) + '" fill="transparent"/>';
      svg += '<path class="nba-bar" d="' + dPath + '" fill="' + fill + '"' + (isH2H ? ' stroke="#fbbf24" stroke-width="1.8"' : '') + '/>';
      if (h2hOuts.length) svg += h2hOutMark(cx, Math.max(padT + 6, y - 8));
      const lbl = knownG ? (yes ? 'Yes' : 'No') : '—';
      const vfs = fit ? (slot >= 22 ? 11 : slot >= 15 ? 9 : 7.5) : (barW >= 30 ? 13 : 11);
      if (!showVals) {
        // too narrow for a label on every bar
      } else if (rot && lbl.length > 2) {
        svg += zsRotLabel(cx, y - 4 - 11, lbl, '#f8fafc', 8, 800);
      } else if (yes && bh >= 24 && !(fit && barW < 22)) {
        svg += '<text class="zs-bar-val" x="' + cx.toFixed(1) + '" y="' + (y + 16).toFixed(1) + '" text-anchor="middle" fill="#ffffff" font-size="' + vfs + '" font-weight="800">' + lbl + '</text>';
      } else {
        svg += '<text class="zs-bar-val" x="' + cx.toFixed(1) + '" y="' + (y - 5).toFixed(1) + '" text-anchor="middle" fill="#f8fafc" font-size="' + (fit ? vfs : 11.5) + '" font-weight="800">' + lbl + '</text>';
      }
      const cats = DD_CATS.map(k => g[f[k]] != null ? Number(g[f[k]]) : 0);
      if (fit && slot < 24) {
        if (i % labStep === 0) svg += zsRotLabel(cx, padT - 4 - 24, cats.join('-'), '#94a3b8', 7.5, 700);
      } else {
        svg += '<text x="' + cx.toFixed(1) + '" y="' + (padT - 12) + '" text-anchor="middle" fill="#94a3b8" font-size="9" font-weight="700">' + cats.join('-') + '</text>';
      }
      const prefix = g[f.home] ? 'vs ' : '@ ';
      if (rot) {
        if (i % labStep === 0) {
          svg += zsRotLabel(cx, baseY + 6, esc(opp), isH2H ? '#fbbf24' : '#cbd5e1', 8.5, 600);
          if (i % dateStep === 0) svg += zsRotLabel(cx, baseY + 32, esc(fmtDateShort(g[f.date])), '#64748b', 8, 400);
        }
      } else {
      svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 34) + '" text-anchor="middle" fill="' + (isH2H ? '#fbbf24' : '#cbd5e1') + '" font-size="' + (fit ? 9 : 9.5) + '" font-weight="600">' + ((fit ? slot >= 34 : n <= 16) ? prefix : '') + esc(opp) + (h2hOuts.length ? ' •' : '') + '</text>';
      svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 21) + '" text-anchor="middle" fill="#64748b" font-size="8.5">' + esc(fmtDateShort(g[f.date])) + '</text>';
      svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 9) + '" text-anchor="middle" fill="#475569" font-size="8.5" font-weight="600">' + esc(mins) + '</text>';
      }
      svg += '</g>';
      const resStr = (g[f.win] ? 'W' : 'L') + ' ' + g[f.team_score] + '-' + g[f.opp_score];
      scrub.push({
        cx: +(cx / W * 100).toFixed(3),
        date: g[f.date], opp: (g[f.home] ? 'vs ' : '@ ') + opp, v: lbl,
        res: !knownG ? 'push' : (hit ? 'hit' : 'miss'),
        ou: (knownG ? lbl : '—') + ' · ' + propLabel(propType) + ' · PTS-REB-AST-STL-BLK ' + cats.join('-'),
        hitLbl: !knownG ? '—' : (hit ? sideWord(propType, side, true) + ' hit' : sideWord(propType, side, true) + ' missed'),
        extra: resStr + ' · ' + mins,
        outs: h2hOuts.length ? ('Out: ' + outsLabel(h2hOuts)) : '',
      });
    }
    svg += '</svg>';
    const legend = '<div class="zs-rank-legend nba-yn-legend"><b>Tall bar = Yes</b>, short bar = No (green = the ' + sideWord(propType, side, true) + ' side hit). Number above each bar = PTS-REB-AST-STL-BLK. ' +
      esc(propLabel(propType)) + ' = 10+ in at least ' + (DD_MARKETS[propType] === 3 ? 'three' : 'two') + ' of those.' +
      (known ? ' <b>' + yesN + ' Yes</b> in ' + known + ' games.' : '') + '</div>';
    return '<div class="zs-scrub" data-scrub="' + esc(JSON.stringify(scrub)) + '" tabindex="0" role="slider" aria-label="Game log scrubber. Use left and right arrow keys." aria-valuemin="1" aria-valuemax="' + n + '" aria-valuenow="' + n + '">' +
      svg +
      '<div class="zs-scrub-line" hidden></div><div class="zs-scrub-read" hidden aria-live="polite"></div>' +
      '</div>' + legend;
  }

  function renderBarChartSVG(games, propType, line, side, pos) {
    if (isNoHistoryMarket(propType)) {
      return '<div class="nba-empty nba-nohist">No game-by-game history for this market.</div>';
    }
    if (!games.length) {
      return '<div class="nba-empty">No games match this window and filter combination.</div>';
    }
    if (isDDMarket(propType)) return renderYesNoChartSVG(games, propType, side);
    ZGL_GAMES = games || [];
    const f = state.fieldIdx;
    const dvpKey = propDvpKey(propType);
    const vals = games.map(g => {
      const v = statVal(g, propType);
      return v == null || isNaN(Number(v)) ? 0 : Number(v);
    });
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const rawMax = Math.max(line * 1.25, ...vals, 4);
    const maxVal = rawMax * 1.14;

    const n = games.length;
    const minBarSlot = n > 24 ? 34 : n > 14 ? 46 : 64;
    let padL = 34, padR = 48, padT = 30, padB = 54;
    let plotW = Math.max(580, n * minBarSlot);
    let W = padL + plotW + padR;
    let H = 300;
    const fitW = zsFitPhoneW('nba');
    const fit = fitW > 0;
    if (fit) { padL = 26; padR = 46; W = fitW; plotW = W - padL - padR; }
    const slot = plotW / n;
    const barW = fit ? Math.max(3, Math.min(64, slot * 0.8)) : Math.max(14, Math.min(64, slot * 0.8)); // wide flat bars
    const rot = fit && slot < 30;
    const labStep = rot ? Math.max(1, Math.ceil(11.5 / slot)) : 1;
    const dateStep = rot ? Math.max(labStep, Math.ceil(12 / slot)) : 1;
    const rankStep = rot ? Math.max(1, Math.ceil(8 / slot)) : 1;
    const showVals = !fit || slot >= 7;
    const maxLbl = Math.max.apply(null, vals.map(v => String(v).length));
    if (rot) { padB = 66; H = 312; if (maxLbl >= 3) padT = 44; else if (fit && slot < 16) padT = 36; }
    let plotH = H - padT - padB;

    const yOf = v => padT + plotH - (Math.max(0, v) / maxVal) * plotH;
    const ly = yOf(line);
    const ay = yOf(avg);

    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" data-vb-w="' + W + '" style="' + (!fit && n > 14 ? 'width:' + W + 'px;max-width:none;' : 'width:100%;') + '" aria-label="Game log chart">';

    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const tv = (maxVal / ticks) * i;
      const y = yOf(tv);
      svg += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="rgba(46,58,82,.42)" stroke-width="1"/>';
      svg += '<text x="' + (padL - 6) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" fill="#64748b" font-size="10">' + Math.round(tv) + '</text>';
    }

    if (state.showAvg) {
      svg += '<line x1="' + padL + '" y1="' + ay.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + ay.toFixed(1) + '" stroke="#22d3ee" stroke-width="1.4" stroke-dasharray="4 4" stroke-opacity="0.8"/>';
    }

    const baseY = padT + plotH;
    let anyRank = false;
    const scrub = [];

    for (let i = 0; i < n; i++) {
      const g = games[i];
      const v = vals[i];
      const cx = padL + slot * i + slot / 2;
      const x = cx - barW / 2;
      const y = yOf(v);
      const bh = Math.max(3, baseY - y);
      const isPush = v === line;
      const over = v > line;
      const hit = !isPush && ((side === 'o' && v > line) || (side === 'u' && v < line));
      const fill = isPush ? '#d97706' : (hit ? '#1f9d4d' : '#c9302c');

      const opp = g[f.opp] || '';
      const mins = g[f.minutes] != null ? Math.round(Number(g[f.minutes])) + 'm' : '—';
      const dvp = state.showDvp ? getDvpEntry(dvpKey, pos, opp, 'season') : null;
      if (dvp) anyRank = true;
      const plNow = state.data.players[state.playerSlug];
      const isH2H = !!(plNow && opp === plNow.opponent);
      const h2hOuts = isH2H && plNow ? notableOutsForGame(plNow, g) : [];

      const rad = Math.min(3, barW / 2, bh);
      const dPath = 'M ' + x.toFixed(1) + ' ' + baseY.toFixed(1) +
        ' L ' + x.toFixed(1) + ' ' + (y + rad).toFixed(1) +
        ' Q ' + x.toFixed(1) + ' ' + y.toFixed(1) + ' ' + (x + rad).toFixed(1) + ' ' + y.toFixed(1) +
        ' L ' + (x + barW - rad).toFixed(1) + ' ' + y.toFixed(1) +
        ' Q ' + (x + barW).toFixed(1) + ' ' + y.toFixed(1) + ' ' + (x + barW).toFixed(1) + ' ' + (y + rad).toFixed(1) +
        ' L ' + (x + barW).toFixed(1) + ' ' + baseY.toFixed(1) + ' Z';

      svg += '<g class="nba-bar-g zs-gl-bar" role="button" aria-label="' + esc((g[f.date] || '') + ' ' + (g[f.home] ? 'vs ' : '@ ') + (g[f.opp] || '') + ' · click to view game log') + '" data-gidx="' + i + '">';
      svg += '<rect class="zs-bar-slot" x="' + (padL + slot * i).toFixed(1) + '" y="' + padT + '" width="' + slot.toFixed(1) + '" height="' + (plotH + padB - 4) + '" fill="transparent"/>';
      svg += '<path class="nba-bar" d="' + dPath + '" fill="' + fill + '"' + (isH2H ? ' stroke="#fbbf24" stroke-width="1.8"' : '') + '/>';
      if (h2hOuts.length) svg += h2hOutMark(cx, Math.max(padT + 6, y - 8));

      // Value printed inside the bar when it fits, otherwise just above it
      const inside = bh >= 24 && !(fit && barW < 20);
      const vfs = fit ? (slot >= 22 ? 11 : slot >= 15 ? 9 : 7.5) : (barW >= 30 ? 13 : 11);
      const vstr = String(v);
      if (!showVals) {
        // too narrow for a value on every bar; the scrub readout shows it
      } else if (fit && vstr.length * vfs * 0.62 > barW + 1 && slot < 20) {
        svg += zsRotLabel(cx, y - 3 - vstr.length * 7.5 * 0.62 / 2 - 1, vstr, '#f8fafc', 7.5, 800);
      } else if (inside) {
        let vyIn = y + 16;
        if (Math.abs((vyIn - 4) - ly) < 8) vyIn = Math.min(baseY - 5, ly + 15); // keep the value clear of the line
        svg += '<text class="zs-bar-val" x="' + cx.toFixed(1) + '" y="' + vyIn.toFixed(1) + '" text-anchor="middle" fill="#ffffff" font-size="' + vfs + '" font-weight="800">' + v + '</text>';
      } else {
        let valY = y - 5;
        if (valY > ly - 9 && valY < ly + 12) valY = ly - 9; // keep the value clear of the line and its badge
        svg += '<text class="zs-bar-val" x="' + cx.toFixed(1) + '" y="' + valY.toFixed(1) + '" text-anchor="middle" fill="#f8fafc" font-size="' + (fit ? vfs : 11.5) + '" font-weight="800">' + v + '</text>';
      }

      // Opponent defensive rank (current season) above the bar, yellow R:#
      if (state.showDvp && dvp) {
        if (fit && slot < 24) {
          if (i % rankStep === 0) svg += zsRotLabel(cx, padT - 4 - 10, 'R:' + dvp.rank, '#facc15', 8, 800);
        } else {
          svg += '<text class="zs-bar-rank" x="' + cx.toFixed(1) + '" y="' + (padT - 12) + '" text-anchor="middle" fill="#facc15" font-size="10" font-weight="800">R:' + dvp.rank + '</text>';
        }
      }

      const prefix = g[f.home] ? 'vs ' : '@ ';
      if (rot) {
        if (i % labStep === 0) {
          svg += zsRotLabel(cx, baseY + 6, esc(opp), isH2H ? '#fbbf24' : '#cbd5e1', 8.5, 600);
          if (i % dateStep === 0) svg += zsRotLabel(cx, baseY + 32, esc(fmtDateShort(g[f.date])), '#64748b', 8, 400);
        }
      } else {
      svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 34) + '" text-anchor="middle" fill="' + (isH2H ? '#fbbf24' : '#cbd5e1') + '" font-size="' + (fit ? 9 : 9.5) + '" font-weight="600">' + ((fit ? slot >= 34 : n <= 16) ? prefix : '') + esc(opp) + (h2hOuts.length ? ' •' : '') + '</text>';
      svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 21) + '" text-anchor="middle" fill="#64748b" font-size="8.5">' + esc(fmtDateShort(g[f.date])) + '</text>';
      svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 9) + '" text-anchor="middle" fill="#475569" font-size="8.5" font-weight="600">' + esc(mins) + '</text>';
      }
      svg += '</g>';

      const resStr = (g[f.win] ? 'W' : 'L') + ' ' + g[f.team_score] + '-' + g[f.opp_score];
      scrub.push({
        cx: +(cx / W * 100).toFixed(3),
        date: g[f.date], opp: (g[f.home] ? 'vs ' : '@ ') + opp, v: v,
        res: isPush ? 'push' : (hit ? 'hit' : 'miss'),
        ou: isPush ? 'Push · on the line' : (over ? 'Over ' + line : (v < line ? 'Under ' + line : 'Push · on the line')),
        hitLbl: isPush ? 'Push' : (hit ? (side === 'o' ? 'Over hit' : 'Under hit') : (side === 'o' ? 'Over missed' : 'Under missed')),
        extra: resStr + ' · ' + mins + (dvp ? ' · R:' + dvp.rank : ''),
        outs: h2hOuts.length ? ('Out: ' + outsLabel(h2hOuts)) : '',
      });
    }

    svg += '<line x1="' + padL + '" y1="' + ly.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + ly.toFixed(1) + '" stroke="#f59e0b" stroke-width="2" stroke-dasharray="6 3"/>';

    if (state.showAvg) {
      let badgeAy = ay;
      if (Math.abs(badgeAy - ly) < 19) badgeAy = ay < ly ? ly - 20 : ly + 20;
      badgeAy = Math.max(12, Math.min(H - padB - 8, badgeAy));
      svg += '<rect x="' + (W - padR + 3) + '" y="' + (badgeAy - 9).toFixed(1) + '" width="42" height="18" rx="4" fill="#0d1f26" stroke="#22d3ee" stroke-width="1"/>';
      svg += '<text x="' + (W - padR + 24) + '" y="' + (badgeAy + 3.5).toFixed(1) + '" text-anchor="middle" fill="#22d3ee" font-size="9.5" font-weight="700">' + avg.toFixed(1) + '</text>';
    }
    svg += '<rect x="' + (W - padR + 3) + '" y="' + (ly - 9).toFixed(1) + '" width="42" height="18" rx="4" fill="#f59e0b"/>';
    svg += '<text x="' + (W - padR + 24) + '" y="' + (ly + 3.5).toFixed(1) + '" text-anchor="middle" fill="#0b0e14" font-size="10" font-weight="700">' + line + '</text>';

    const ovPl = state.data && state.playerSlug ? state.data.players[state.playerSlug] : null;
    const ovChoice = ovPl ? nbaActiveOverlay(ovPl) : null;
    if (ovChoice) {
      const ovVals = games.map(g => nbaOverlayValue(ovPl, g, ovChoice));
      const ovNums = ovVals.filter(v => v != null && isFinite(v));
      if (ovNums.length) {
        const ovMax = Math.max.apply(null, ovNums.concat([1])) * 1.15;
        const ovY = v => padT + plotH - (Math.max(0, v) / ovMax) * plotH;
        let dPath = '';
        ovVals.forEach((v, i) => {
          if (v == null || !isFinite(v)) return;
          const cx = padL + slot * i + slot / 2;
          dPath += (dPath ? ' L ' : 'M ') + cx.toFixed(1) + ' ' + ovY(v).toFixed(1);
          svg += '<circle cx="' + cx.toFixed(1) + '" cy="' + ovY(v).toFixed(1) + '" r="2.4" fill="#c4b5fd"/>';
        });
        if (dPath) svg += '<path d="' + dPath + '" fill="none" stroke="#a78bfa" stroke-width="2"/>';
        svg += '<text x="' + (padL + 4) + '" y="' + (padT + 10) + '" fill="#c4b5fd" font-size="9">' + esc(ovChoice.name) + '</text>';
      }
    }

    svg += '</svg>';
    const legend = (state.showDvp && anyRank)
      ? '<div class="zs-rank-legend"><b>R:#</b> = opponent\'s <u>current</u> 2026-27 season defensive rank vs ' + esc(pos) + ' (1 = allows the most, easiest for ' + (dvpKey === 'turnovers' ? 'turnovers' : 'overs') + '). It is today\'s rank, not the rank on that game\'s date.</div>'
      : '';
    return '<div class="zs-scrub" data-scrub="' + esc(JSON.stringify(scrub)) + '" tabindex="0" role="slider" aria-label="Game log scrubber. Use left and right arrow keys." aria-valuemin="1" aria-valuemax="' + n + '" aria-valuenow="' + n + '">' +
      svg +
      '<div class="zs-scrub-line" hidden></div><div class="zs-scrub-read" hidden aria-live="polite"></div>' +
      '</div>' + legend;
  }

  function buildAltLadder(games, propType, activeLine, side, mk) {
    const lowStep = activeLine < 6 || ['player_threes', 'player_steals', 'player_blocks', 'player_turnovers', 'player_blocks_steals'].includes(propType);
    const step = lowStep ? 0.5 : 1;
    const lineSet = new Set();

    // Include posted alt_lines if available
    if (mk && Array.isArray(mk.alt_lines)) {
      mk.alt_lines.forEach(lv => {
        if (lv != null && !isNaN(Number(lv))) lineSet.add(Math.round(Number(lv) * 10) / 10);
      });
    }
    if (mk && mk.line != null) lineSet.add(Math.round(Number(mk.line) * 10) / 10);

    // Fill surrounding ladder around activeLine up to 7 tiles
    for (let offset = -3; offset <= 3; offset++) {
      const lv = Math.round((activeLine + offset * step) * 10) / 10;
      if (lv >= 0.5) lineSet.add(lv);
    }

    const sorted = Array.from(lineSet).sort((a, b) => a - b);
    // Keep 7 centered around activeLine
    let idx = sorted.findIndex(v => Math.abs(v - activeLine) < 0.01);
    if (idx < 0) idx = Math.floor(sorted.length / 2);
    let start = Math.max(0, idx - 3);
    if (start + 7 > sorted.length) start = Math.max(0, sorted.length - 7);
    const picked = sorted.slice(start, start + 7);

    const mainLine = mk && mk.line != null ? Number(mk.line) : null;
    const mainPrice = mk ? (side === 'o' ? mk.over_price : mk.under_price) : null;

    return picked.map(lv => {
      const st = calcStats(games, propType, lv, side);
      const isMain = mainLine != null && Math.abs(lv - mainLine) < 0.01;
      return {
        line: lv,
        pct: st.pct,
        odds: isMain && mainPrice != null ? fmtOdds(mainPrice) : impliedFairOdds(st.pct),
        isLive: isMain && mainPrice != null,
        active: Math.abs(lv - activeLine) < 0.01,
      };
    });
  }

  function renderPlayerResearch() {
    const d = state.data;
    const pl = d.players[state.playerSlug];
    if (!pl) { state.view = 'grid'; return renderPropsGrid(); }

    const game = state.gamesById[pl.game_id];
    const tm = d.teams[pl.team] || {};
    const oppTm = d.teams[pl.opponent] || {};
    const propType = pl.markets[state.propType] ? state.propType : Object.keys(pl.markets)[0];
    const mk = pl.markets[propType];
    const ynMkt = isYesNoMarket(propType);
    const noHist = isNoHistoryMarket(propType);
    const ddMkt = isDDMarket(propType);
    const line = ynMkt ? 0.5 : (state.activeLine != null ? Number(state.activeLine) : (mk ? Number(mk.line) : 0.5));
    const side = state.pSide;
    const yesRate = gs => { const st = calcStats(gs, propType, 0.5, 'o'); return st.total ? st.hits / st.total : null; };
    const pctTxt = r => r == null ? '—' : Math.round(r * 100) + '%';

    const rawLog = getLog(pl.slug);
    const filteredLog = applyMateFilter(applyQuickFilters(rawLog, state.filters), pl);
    let winGames = getWindowGames(filteredLog, pl.opponent, state.window);
    if (state.similarOnly) {
      const fSim = state.fieldIdx;
      const keys = new Set(nbaSimilarChartGames(pl).map(g => g[fSim.date] + '|' + g[fSim.opp]));
      winGames = filteredLog.filter(g => keys.has(g[fSim.date] + '|' + g[fSim.opp]));
    }
    const winStats = calcStats(winGames, propType, line, side);

    const f = state.fieldIdx;
    const avgMin = winGames.length
      ? winGames.reduce((s, g) => s + (Number(g[f.minutes]) || 0), 0) / winGames.length
      : null;

    // 1. Slim Left Player Rail
    const railPlayers = Object.values(d.players)
      .filter(p => p.has_log)
      .sort((a, b) => {
        const pa = (a.markets.player_points && a.markets.player_points.line) || 0;
        const pb = (b.markets.player_points && b.markets.player_points.line) || 0;
        return pb - pa;
      });

    let railHtml = '<aside class="nba-rail" aria-label="Quick player switch">' +
      '<button class="nba-rail-search" id="nba-rail-open" title="Quick jump to player">' +
      '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '</button>';
    railPlayers.forEach(rp => {
      const rtm = d.teams[rp.team] || {};
      railHtml += '<button class="nba-rail-item' + (rp.slug === pl.slug ? ' on' : '') + '" data-rail-slug="' + esc(rp.slug) + '" title="' + esc(rp.name + ' (' + rp.team + ' ' + rp.position + ')') + '">' +
        '<img class="head" crossorigin="anonymous" src="' + esc(rp.headshot) + '" alt="' + esc(rp.name) + '" loading="lazy">' +
        '<span class="nba-rail-name">' + esc(railLast(rp.name)) + '</span>' +
        (rtm.logo ? '<img class="tm" src="' + esc(rtm.logo) + '" alt="' + esc(rp.team) + '" loading="lazy">' : '') +
        '</button>';
    });
    railHtml += '</aside>';

    // Matchup & Odds line
    let gameLine = (pl.home ? 'vs ' : '@ ') + pl.opponent;
    if (game) {
      gameLine += ' · ' + fmtTipShort(game.tip_et) + ' ET';
      if (game.odds && game.odds.total != null) {
        const sp = pl.home ? game.odds.spread_home : game.odds.spread_away;
        const spStr = sp != null ? (sp > 0 ? '+' + sp : String(sp)) : '';
        gameLine += ' · O/U ' + game.odds.total + (spStr ? ' · ' + pl.team + ' ' + spStr : '');
      }
    }

    const bestPrice = mk ? (side === 'o' ? mk.over_price : mk.under_price) : null;
    const bestBook = mk ? (side === 'o' ? mk.over_book : mk.under_book) : null;
    const projDiff = (mk && mk.proj != null) ? (Number(mk.proj) - line) : null;

    // Market switcher pills across all available core markets
    let pillsHtml = '<div class="nba-stat-pills">';
    CORE_MARKETS.concat(EXTRA_MARKETS).forEach(cm => {
      const pm = pl.markets[cm.key];
      if (!pm || pm.line == null) return;
      const yn = isYesNoMarket(cm.key);
      const pSide = yn ? (cm.key === propType ? side : 'o') : side;
      const pLine = yn ? 0.5 : (cm.key === propType ? line : Number(pm.line));
      const st = calcStats(winGames, cm.key, pLine, pSide);
      const col = hrStyle(st.pct);
      pillsHtml += '<button class="nba-spill' + (cm.key === propType ? ' on' : '') + '" data-stat-pill="' + esc(cm.key) + '"' + (yn ? ' title="' + esc(cm.label) + ' · ' + sideWord(cm.key, pSide, true) + '"' : '') + '>' +
        '<span>' + esc(cm.label) + '</span>' +
        '<span class="nba-spill-pct" style="background:' + col.chipBg + ';color:' + col.fg + '">' + (st.pct != null ? st.pct + '%' : '—') + '</span>' +
        '</button>';
    });
    pillsHtml += '</div>';

    // Header Card
    const headerHtml = '<div class="nba-phead">' +
      '<div class="nba-phead-top">' +
      '<div class="nba-phead-left">' +
      '<button class="nba-back-btn no-capture" id="nba-back-props">← Props</button>' +
      '<div class="nba-big-av" style="--ring-col:' + teamColor(pl.team) + '"><img crossorigin="anonymous" src="' + esc(pl.headshot) + '" alt="' + esc(pl.name) + '"></div>' +
      '<div>' +
      '<div class="nba-phead-name">' + esc(pl.name) + ' <span class="nba-pos-badge">' + esc(pl.position) + '</span></div>' +
      '<div class="nba-phead-meta">' +
      (tm.logo ? '<img src="' + esc(tm.logo) + '" alt="' + esc(pl.team) + '">' : '') +
      '<b>' + esc(pl.team) + '</b> ' + esc(gameLine) +
      (avgMin != null ? ' · Avg ' + fmtNum(avgMin) + ' MIN' : '') +
      '</div></div></div>' +
      '<div class="nba-phead-actions no-capture">' +
      '<button class="nba-act-btn primary" id="nba-copy-img">Copy Image</button>' +
      '<button class="nba-act-btn" id="nba-share-link">Share</button>' +
      '</div></div>' +
      pillsHtml +
      oppCallouts(pl, propType) +
      '</div>';

    // Quick Filter Pills (All, Home, Away, Wins, Losses, B2B, 1+ Rest, 25+ Min, 2026-27)
    const countWith = patch => applyQuickFilters(rawLog, { ...state.filters, ...patch }).length;
    const anyFilter = !!(state.filters.venue || state.filters.rest || state.filters.result || state.filters.min25 || state.filters.s26Only);
    const qchips = [
      { id: 'reset', lbl: 'All', on: !anyFilter, n: rawLog.length },
      { id: 'venue:home', lbl: 'Home', on: state.filters.venue === 'home', n: countWith({ venue: 'home' }) },
      { id: 'venue:away', lbl: 'Away', on: state.filters.venue === 'away', n: countWith({ venue: 'away' }) },
      { id: 'result:win', lbl: 'Wins', on: state.filters.result === 'win', n: countWith({ result: 'win' }) },
      { id: 'result:loss', lbl: 'Losses', on: state.filters.result === 'loss', n: countWith({ result: 'loss' }) },
      { id: 'rest:b2b', lbl: 'B2B', on: state.filters.rest === 'b2b', n: countWith({ rest: 'b2b' }) },
      { id: 'rest:1plus', lbl: '1+ Rest', on: state.filters.rest === '1plus', n: countWith({ rest: '1plus' }) },
      { id: 'min25', lbl: '25+ Min', on: state.filters.min25, n: countWith({ min25: true }) },
      { id: 's26Only', lbl: '2026-27', on: state.filters.s26Only, n: countWith({ s26Only: true }) },
    ];
    const simN = nbaSimilarChartGames(pl).length;
    if (simN) qchips.push({ id: 'similar', lbl: 'Similar', on: !!state.similarOnly, n: simN });
    let qfHtml = '<div class="nba-qfilters no-capture">';
    qchips.forEach(c => {
      qfHtml += '<button class="nba-qchip' + (c.on ? ' on' : '') + '" data-qchip="' + c.id + '">' + esc(c.lbl) + ' <span>' + c.n + '</span></button>';
    });
    qfHtml += '</div>';
    qfHtml += renderSplitControls(pl, applyQuickFilters(rawLog, state.filters), 'profile', filteredLog.length);

    // Bar Chart SVG
    const svgHtml = renderBarChartSVG(winGames, propType, line, side, pl.position);

    // Hit-Rate Summary Strip (L5, L10, L20, 2026-27, 2025-26, H2H, Avg)
    const sl = sliceGames(filteredLog, pl.opponent);
    const stripDefs = [
      { k: 'L5',  l: 'L5', gs: sl.l5 },
      { k: 'L10', l: 'L10', gs: sl.l10 },
      { k: 'L20', l: 'L20', gs: sl.l20 },
      { k: 'S26', l: '2026-27', gs: sl.s26 },
      { k: 'S25', l: '2025-26', gs: sl.s25 },
      { k: 'H2H', l: 'H2H ' + pl.opponent, gs: sl.h2h },
    ];
    let stripHtml = '<div class="nba-hr-strip zs-tabs">';
    stripDefs.forEach(td => {
      const st = calcStats(td.gs, propType, line, side);
      const c = hrStyle(st.pct);
      const active = state.window === td.k;
      stripHtml += '<button class="nba-hr-card' + (active ? ' on' : '') + '" data-win-tab="' + td.k + '" style="background:' + c.bg + ';border-color:' + c.border + '">' +
        '<span class="nba-hrc-lbl">' + esc(td.l) + '</span>' +
        '<span class="nba-hrc-pct" style="color:' + c.fg + '">' + (st.pct != null ? st.pct + '%' : '—') + '</span>' +
        '<span class="nba-hrc-sub">' + (st.total ? st.hits + '/' + st.total + (ynMkt ? ' ' + sideWord(propType, side, true) : ' · ' + fmtNum(st.avg)) : (noHist ? '—' : '0g')) + '</span>' +
        '</button>';
    });
    // Avg summary card
    stripHtml += '<div class="nba-hr-card avg-card">' +
      '<span class="nba-hrc-lbl">' + esc(state.window) + (ddMkt ? ' Yes Rate' : ' Avg') + '</span>' +
      '<span class="nba-hrc-pct" style="color:var(--zs-nba-cyan)">' + (ddMkt ? pctTxt(yesRate(winGames)) : fmtNum(winStats.avg)) + '</span>' +
      '<span class="nba-hrc-sub">' + (ddMkt ? (winStats.total ? calcStats(winGames, propType, 0.5, 'o').hits + '/' + winStats.total + ' Yes' : '—') : (winStats.avg != null ? ((winStats.avg - line >= 0 ? '+' : '') + (winStats.avg - line).toFixed(1) + ' vs ' + line) : '—')) + '</span>' +
      '</div></div>';

    // Alt-Line Ladder
    const altLadder = buildAltLadder(winGames, propType, line, side, mk);
    const hasPostedAlts = !!(mk && Array.isArray(mk.alt_lines) && mk.alt_lines.length > 1);
    let altHtml = '<div class="nba-alt-section"><div class="nba-alt-head">' +
      '<b>Alternate Lines</b><span>' + (side === 'o' ? 'Over' : 'Under') + ' · ' + esc(state.window) + ' Hit Rate · Live / Fair Odds</span>' +
      (hasPostedAlts ? '<button type="button" class="zs-switch no-capture' + (state.showAlt ? ' on' : '') + '" id="nba-alt-switch" role="switch" aria-checked="' + state.showAlt + '"><i></i><span>Show Alt Lines</span></button>' : '') +
      '</div>' +
      (hasPostedAlts && !state.showAlt ? '' : '<div class="nba-alt-ladder">');
    if (!(hasPostedAlts && !state.showAlt)) altLadder.forEach(a => {
      altHtml += '<button class="nba-alt-tile' + (a.active ? ' on' : '') + '" style="' + altTileStyle(a.pct) + '" data-alt-line="' + a.line + '">' +
        '<div class="nba-alt-line">' + a.line + '</div>' +
        '<div class="nba-alt-pct">' + (a.pct != null ? a.pct + '%' : '—') + '</div>' +
        '<div class="nba-alt-odds">' + esc(a.odds) + (a.isLive ? ' <span class="nba-alt-live">LIVE</span>' : '') + '</div>' +
        '</button>';
    });
    altHtml += (hasPostedAlts && !state.showAlt ? '' : '</div>') + '</div>';

    if (ynMkt) altHtml = '';

    const leftChartCard = '<div class="nba-card">' +
      '<div class="nba-chart-head">' +
      '<div class="nba-chart-left">' +
      '<div class="nba-seg">' +
      '<button data-player-side="o" class="' + (side === 'o' ? 'on-over' : '') + '">' + (ynMkt ? 'Yes' : 'Over') + '</button>' +
      '<button data-player-side="u" class="' + (side === 'u' ? 'on-under' : '') + '">' + (ynMkt ? 'No' : 'Under') + '</button>' +
      '</div>' +
      '<span class="nba-chart-title">' + (ynMkt ? sideWord(propType, side, true) + ' · ' : esc(line) + ' ') + esc(propLabel(propType, mk && mk.label)) + '</span>' +
      (bestPrice != null ? '<span class="nba-chart-odds-badge"><b>' + fmtOdds(bestPrice) + '</b> ' + esc(bookFull(bestBook)) + '</span>' : '') +
      (mk && mk.proj != null ? '<span class="nba-chart-proj-badge">Proj ' + fmtNum(mk.proj) + (projDiff != null ? ' (' + (projDiff >= 0 ? '+' : '') + projDiff.toFixed(1) + ')' : '') + '</span>' : '') +
      '</div>' +
      (ynMkt ? '' : '<div class="nba-chart-right no-capture">' +
      '<div class="nba-stepper">' +
      '<button id="nba-line-dec" aria-label="Decrease line">−</button>' +
      '<span>' + esc(line) + '</span>' +
      '<button id="nba-line-inc" aria-label="Increase line">+</button>' +
      '</div></div>') + '</div>' +
      '<div class="nba-chart-subbar">' + qfHtml +
      '<div class="nba-chart-toggles no-capture">' +
      (ynMkt ? '' : '<button class="nba-mini-tog' + (state.showAvg ? ' on' : '') + '" id="nba-tog-avg">Avg ' + fmtNum(winStats.avg) + '</button>' +
      '<button class="nba-mini-tog' + (state.showDvp ? ' on' : '') + '" id="nba-tog-dvp">DvP</button>') +
      '</div></div>' +
      renderNbaOverlayToggles(pl) +
      '<div class="nba-svg-wrap" id="nba-chart-svg">' + svgHtml + '</div>' +
      stripHtml +
      altHtml +
      '</div>';

    // Right Side Panel: 3 Stacked Context Cards
    const rightSideStack = renderSideStack(pl, propType, mk, line, side, rawLog, winGames, oppTm);

    // Quick-jump Player Modal
    let modalHtml = '';
    if (state.railModal) {
      const rq = state.railQuery.trim().toLowerCase();
      const matches = Object.values(d.players)
        .filter(p => !rq || p.name.toLowerCase().includes(rq) || p.team.toLowerCase().includes(rq))
        .slice(0, 35);
      modalHtml = '<div class="nba-modal-bg" id="nba-rail-modal-bg"><div class="nba-modal">' +
        '<input id="nba-rail-q" type="text" value="' + esc(state.railQuery) + '" placeholder="Jump to any NBA player on tonight\'s slate..." autofocus>' +
        '<div class="nba-modal-list">' +
        matches.map(p => '<button class="nba-modal-item" data-rail-slug="' + esc(p.slug) + '">' +
          '<img src="' + esc(p.headshot) + '" alt="' + esc(p.name) + '">' +
          '<div><b>' + esc(p.name) + '</b><div style="font-size:11px;color:var(--zs-nba-dim)">' + esc(p.team) + ' · ' + esc(p.position) + ' · ' + (p.home ? 'vs ' : '@ ') + esc(p.opponent) + '</div></div>' +
          '</button>').join('') +
        '</div></div></div>';
    }

    const alignedEdge = (mk && mk.edge != null && mk.edge_side === side) ? Number(mk.edge) : null;
    const kpiScore = alignedEdge != null ? Math.min(99, Math.round(50 + alignedEdge * 2.2)) : null;
    const kpiEdgeTxt = alignedEdge != null ? (alignedEdge >= 0 ? '+' : '') + alignedEdge.toFixed(1) + '%' : '—';
    const hrTxt = winStats.pct != null ? winStats.pct + '%' : '—';
    const winLbl = ({ L5: 'L5', L10: 'L10', L20: 'L20', S26: '2026-27', S25: '2025-26', H2H: 'H2H', ALL: 'All' })[state.window] || state.window;
    const kpiHtml = '<div class="zs-kpi3">' +
      '<div class="zs-kpi"><div class="zs-kpi-k">Shark Edge</div>' +
      '<div class="zs-kpi-v" style="color:' + (kpiScore == null ? '#94a3b8' : kpiScore >= 65 ? '#4ade80' : kpiScore >= 50 ? '#fbbf24' : '#f87171') + '">' +
      (kpiScore != null ? '<span data-count="' + kpiScore + '">' + kpiScore + '</span>' : '—') + '</div>' +
      '<div class="zs-meter"><i data-fill="' + (kpiScore != null ? kpiScore : 0) + '" style="width:' + (kpiScore != null ? kpiScore : 0) + '%"></i></div>' +
      '<div class="zs-kpi-s">' + (alignedEdge != null ? 'Edge ' + kpiEdgeTxt + ' · ' + (side === 'o' ? 'Over' : 'Under') : 'No edge posted for this side') + '</div></div>' +
      '<div class="zs-kpi"><div class="zs-kpi-k">' + esc(winLbl) + ' Hit Rate</div>' +
      '<div class="zs-kpi-v" style="color:' + hrStyle(winStats.pct).fg + '">' + (winStats.pct != null ? '<span data-count="' + winStats.pct + '" data-suffix="%">' + winStats.pct + '%</span>' : '—') + '</div>' +
      '<div class="zs-meter"><i data-fill="' + (winStats.pct != null ? winStats.pct : 0) + '" style="width:' + (winStats.pct != null ? winStats.pct : 0) + '%"></i></div>' +
      '<div class="zs-kpi-s">' + (noHist ? 'No game-by-game history' : (winStats.total ? winStats.hits + '/' + winStats.total + ' games' : 'No games') + ' · ' + (ynMkt ? sideWord(propType, side, true) : (side === 'o' ? 'Over' : 'Under') + ' ' + esc(line))) + '</div></div>' +
      '<div class="zs-kpi"><div class="zs-kpi-k">' + (ddMkt ? 'Yes Rate' : 'Graph Avg') + '</div>' +
      '<div class="zs-kpi-v" style="color:#22d3ee">' + (ddMkt ? pctTxt(yesRate(winGames)) : (winStats.avg != null ? '<span data-count="' + winStats.avg.toFixed(1) + '" data-dec="1">' + fmtNum(winStats.avg) + '</span>' : '—')) + '</div>' +
      '<div class="zs-meter cyan"><i data-fill="' + (ddMkt ? (yesRate(winGames) != null ? Math.round(yesRate(winGames) * 100) : 0) : (winStats.avg != null ? Math.max(0, Math.min(100, winStats.avg / Math.max(line * 1.5, 1) * 100)) : 0)) + '" style="width:' + (ddMkt ? (yesRate(winGames) != null ? Math.round(yesRate(winGames) * 100) : 0) : (winStats.avg != null ? Math.max(0, Math.min(100, winStats.avg / Math.max(line * 1.5, 1) * 100)) : 0)) + '%"></i></div>' +
      '<div class="zs-kpi-s">' + (ddMkt ? (winStats.total ? calcStats(winGames, propType, 0.5, 'o').hits + '/' + winStats.total + ' games Yes' : '—') : noHist ? '—' : (winStats.avg != null ? ((winStats.avg - line >= 0 ? '+' : '') + (winStats.avg - line).toFixed(1) + ' vs line ' + line) : '—')) + (avgMin != null ? ' · ' + fmtNum(avgMin) + ' min' : '') + '</div></div>' +
      '</div>';

    return '<div class="nba-player-layout">' +
      railHtml +
      '<div id="nba-export-root" class="nba-export-wrap">' +
      headerHtml +
      kpiHtml +
      '<div class="nba-main-grid">' + leftChartCard + rightSideStack + '</div>' +
      '</div></div>' + renderReefNba(pl) + modalHtml;
  }



  /* ===================== ZS29: THE REEF (player reef log + opponent defense matchup) ===================== */
  const REEF_NBA_COLS = [
    { k: 'min', lbl: 'MIN', f: 'minutes' },
    { k: 'player_points', lbl: 'PTS', f: 'player_points', m: 'player_points', dvp: 'points' },
    { k: 'player_threes', lbl: '3PM', f: 'player_threes', m: 'player_threes', dvp: 'threes' },
    { k: 'player_rebounds', lbl: 'REB', f: 'player_rebounds', m: 'player_rebounds', dvp: 'rebounds' },
    { k: 'player_assists', lbl: 'AST', f: 'player_assists', m: 'player_assists', dvp: 'assists' },
    { k: 'player_points_rebounds_assists', lbl: 'PRA', f: 'player_points_rebounds_assists', m: 'player_points_rebounds_assists', dvp: 'pra' },
    { k: 'player_steals', lbl: 'STL', f: 'player_steals', m: 'player_steals', dvp: 'steals' },
    { k: 'player_blocks', lbl: 'BLK', f: 'player_blocks', m: 'player_blocks', dvp: 'blocks' },
  ];
  function reefSyncSlug(slug) {
    if (state.reefSlug !== slug) { state.reefSlug = slug; state.reefWindow = 'l10'; state.reefLoc = 'all'; state.reefDefSplit = 'season'; state.reefSplits = []; state.reefTodayOut = false; }
  }
  function reefNbaGames(pl) {
    const f = state.fieldIdx;
    let log = getLog(pl.slug).slice();
    const loc = state.reefLoc || 'all';
    if (loc === 'home') log = log.filter(g => g[f.home] === 1);
    else if (loc === 'away') log = log.filter(g => g[f.home] !== 1);
    log = applySplits(log, pl, state.reefSplits);
    const w = state.reefWindow || 'l10';
    if (w === 'h2h') log = log.filter(g => g[f.opp] === pl.opponent);
    else if (w === 'l5') log = log.slice(-5);
    else if (w === 'l20') log = log.slice(-20);
    else if (w === 'l10') log = log.slice(-10);
    return log.slice().reverse(); // newest first
  }
  function reefNum(v) { return (v == null || v === '' || isNaN(Number(v))) ? null : Number(v); }
  function reefLineOf(pl, m) {
    const mk = m && pl.markets && pl.markets[m];
    return (mk && mk.line != null && !isNaN(Number(mk.line))) ? Number(mk.line) : null;
  }
  function reefCls(v, line) {
    if (v == null || line == null) return '';
    if (v === line) return 'reef-push';
    return v > line ? 'reef-over' : 'reef-under';
  }
  function reefHrCls(pct) {
    if (pct == null) return 'n';
    if (pct >= 60) return 'g';
    if (pct >= 45) return 'a';
    return 'r';
  }
  function reefFmt(v, dec) {
    if (v == null) return '—';
    return dec === 0 ? String(Math.round(v)) : (Math.abs(v - Math.round(v)) < 0.001 && dec == null ? String(Math.round(v)) : Number(v).toFixed(dec == null ? 1 : dec));
  }
  function reefWinLabel() {
    const w = state.reefWindow || 'l10';
    const loc = state.reefLoc || 'all';
    return (w === 'h2h' ? 'H2H' : w.toUpperCase()) + (loc === 'all' ? '' : ' · ' + (loc === 'home' ? 'Home' : 'Away'));
  }
  // Shared summary math: avg, hits/decided (pushes excluded from the rate).
  function reefColStats(vals, line) {
    let sum = 0, n = 0, hits = 0, dec = 0;
    vals.forEach(v => {
      if (v == null) return;
      sum += v; n++;
      if (line == null || v === line) return;
      dec++;
      if (v > line) hits++;
    });
    return { avg: n ? sum / n : null, hits, dec, pct: dec ? Math.round(hits / dec * 100) : null };
  }
  function renderReefNbaLog(pl, games) {
    const f = state.fieldIdx;
    const cols = REEF_NBA_COLS;
    const lines = {};
    cols.forEach(c => { lines[c.k] = c.m ? reefLineOf(pl, c.m) : null; });
    const valOf = (g, c) => reefNum(g[f[c.f]]);
    let head = '<tr><th class="l reef-c1">DATE</th><th class="l reef-c2">OPP</th><th>W/L</th><th>REST</th>' +
      cols.map(c => '<th' + (lines[c.k] != null ? ' class="reef-hasline" title="Line ' + lines[c.k] + '"' : '') + '>' + c.lbl + (lines[c.k] != null ? '<small>' + lines[c.k] + '</small>' : '') + '</th>').join('') + '</tr>';
    let body = '';
    if (!games.length) {
      body = '<tr><td class="reef-empty" colspan="' + (cols.length + 4) + '">No games in this split' + ((state.reefWindow === 'h2h') ? ' vs ' + esc(pl.opponent) : '') + '.</td></tr>';
    }
    games.forEach(g => {
      const win = g[f.win];
      const rest = g[f.rest_days];
      const h2hOuts = (g[f.opp] === pl.opponent) ? notableOutsForGame(pl, g) : [];
      body += '<tr' + (h2hOuts.length ? ' class="reef-h2h-inj"' : '') + '><td class="l reef-c1">' + esc(fmtDateShort(g[f.date])) + '<small class="reef-yr">\'' + String(g[f.date] || '').slice(2, 4) + '</small></td>' +
        '<td class="l reef-c2">' + (g[f.home] === 1 ? 'vs ' : '@ ') + esc(g[f.opp]) + (h2hOuts.length ? '<small class="reef-h2h-out">Out: ' + esc(outsLabel(h2hOuts)) + '</small>' : '') + '</td>' +
        '<td class="' + (win === 1 ? 'reef-w' : 'reef-l') + '">' + (win === 1 ? 'W' : (win === 0 ? 'L' : '—')) + '</td>' +
        '<td>' + (rest == null ? '—' : (Number(rest) === 0 ? 'B2B' : Number(rest) + 'd')) + '</td>' +
        cols.map(c => {
          const v = valOf(g, c);
          return '<td class="' + reefCls(v, lines[c.k]) + '">' + (v == null ? '—' : reefFmt(v)) + '</td>';
        }).join('') + '</tr>';
    });
    const stats = {};
    cols.forEach(c => { stats[c.k] = reefColStats(games.map(g => valOf(g, c)), lines[c.k]); });
    const avgRow = '<tr class="reef-sum reef-avg"><td class="l reef-c1" colspan="2">AVG</td><td colspan="2">' + games.length + ' GP</td>' +
      cols.map(c => {
        const a = stats[c.k].avg;
        return '<td class="' + reefCls(a, lines[c.k]) + '">' + (a == null ? '—' : a.toFixed(1)) + '</td>';
      }).join('') + '</tr>';
    const hrRow = '<tr class="reef-sum reef-hr"><td class="l reef-c1" colspan="2">HIT RATE</td><td colspan="2"><small>Over line</small></td>' +
      cols.map(c => {
        const st = stats[c.k];
        if (lines[c.k] == null || st.pct == null) return '<td class="reef-na">—</td>';
        return '<td><span class="reef-hr-pill ' + reefHrCls(st.pct) + '"><b>' + st.pct + '%</b><small>' + st.hits + '/' + st.dec + '</small></span></td>';
      }).join('') + '</tr>';
    const blRow = '<tr class="reef-sum reef-bl"><td class="l reef-c1" colspan="2">BEST LINES</td><td colspan="2"><small>O / U</small></td>' +
      cols.map(c => {
        if (!c.m || lines[c.k] == null) return '<td class="reef-na">—</td>';
        const mk = pl.markets[c.m];
        return '<td class="reef-bl-cell" data-stat-pill="' + esc(c.m) + '" title="Show ' + esc(propLabel(c.m, mk.label)) + ' on the chart"><b>' + lines[c.k] + '</b><small><span class="o">' + fmtOdds(mk.over_price) + '</span> / <span class="u">' + fmtOdds(mk.under_price) + '</span></small></td>';
      }).join('') + '</tr>';
    return '<div class="reef-scroll"><table class="reef-tbl"><thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + avgRow + hrRow + blRow + '</tfoot></table></div>';
  }
  /* ===================== ZS30: REEF RIGHT CARD - opposing-position defense game log (ESPN public box scores) ===================== */
  const RDEF = { slug: null, view: 'log', win: 'l10', loc: 'all' };
  function rdefSync(slug) { if (RDEF.slug !== slug) { RDEF.slug = slug; RDEF.view = 'log'; RDEF.win = 'l10'; RDEF.loc = 'all'; } }
  async function loadReefDef() {
    if (state.reefDef || state.reefDefLoading || state.reefDefErr) return;
    state.reefDefLoading = true;
    try {
      const r = await fetch('./nba_reef_def.json?t=' + Math.floor(Date.now() / 60000));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      state.reefDef = await r.json();
    } catch (e) {
      state.reefDefErr = e.message || String(e);
    } finally {
      state.reefDefLoading = false;
      if (state.data) render();
    }
  }
  function rdefPos(pl) {
    const p = String(pl.position || '').toUpperCase();
    if (['PG', 'SG', 'SF', 'PF', 'C'].includes(p)) return p;
    if (p === 'G') return 'SG';
    if (p === 'F') return 'SF';
    return 'SF';
  }
  function rdefRows(pl) {
    const d = state.reefDef;
    const t = d && d.teams && d.teams[pl.opponent];
    let rows = (t && t[rdefPos(pl)]) ? t[rdefPos(pl)].slice() : [];
    if (RDEF.loc === 'home') rows = rows.filter(r => r.h === 1);
    else if (RDEF.loc === 'away') rows = rows.filter(r => r.h !== 1);
    const n = RDEF.win === 'l5' ? 5 : (RDEF.win === 'l15' ? 15 : 10);
    return rows.slice(0, n);
  }
  function rdefLabel() {
    return RDEF.win.toUpperCase() + (RDEF.loc === 'all' ? '' : ' · ' + (RDEF.loc === 'home' ? 'Home' : 'Away'));
  }
  const RDEF_NBA_FIELD = { min: 'min', player_points: 'pts', player_threes: 'tpm', player_rebounds: 'reb', player_assists: 'ast',
    player_points_rebounds_assists: 'pra', player_steals: 'stl', player_blocks: 'blk' };
  function renderReefNbaDefLog(pl, rows) {
    const cols = REEF_NBA_COLS;
    const lines = {};
    cols.forEach(c => { lines[c.k] = c.m ? reefLineOf(pl, c.m) : null; });
    const valOf = (r, c) => reefNum(r[RDEF_NBA_FIELD[c.k]]);
    const head = '<tr><th class="l reef-c1">DATE</th><th class="l reef-c2">PLAYER</th><th>W/L</th>' +
      cols.map(c => '<th' + (lines[c.k] != null ? ' class="reef-hasline" title="' + esc(pl.name) + ' line ' + lines[c.k] + '"' : '') + '>' + c.lbl + (lines[c.k] != null ? '<small>' + lines[c.k] + '</small>' : '') + '</th>').join('') + '</tr>';
    let body = '';
    if (!rows.length) body = '<tr><td class="reef-empty" colspan="' + (cols.length + 3) + '">No games in this split.</td></tr>';
    rows.forEach(r => {
      const w = r.w;
      body += '<tr><td class="l reef-c1">' + esc(fmtDateShort(r.d)) + '<small class="reef-yr">\'' + String(r.d || '').slice(2, 4) + '</small></td>' +
        '<td class="l reef-c2 reef-pl" title="' + esc(r.p + ' (' + r.opp + ')') + (r.h === 1 ? ' · ' + esc(pl.opponent) + ' home' : ' · ' + esc(pl.opponent) + ' away') + '"><b>' + esc(r.p) + '</b> <small>' + esc(r.opp) + '</small></td>' +
        '<td class="' + (w === 1 ? 'reef-w' : (w === 0 ? 'reef-l' : '')) + '">' + (w === 1 ? 'W' : (w === 0 ? 'L' : 'T')) + '</td>' +
        cols.map(c => { const v = valOf(r, c); return '<td class="' + reefCls(v, lines[c.k]) + '">' + (v == null ? '—' : reefFmt(v)) + '</td>'; }).join('') + '</tr>';
    });
    const stats = {};
    cols.forEach(c => { stats[c.k] = reefColStats(rows.map(r => valOf(r, c)), lines[c.k]); });
    const avgRow = '<tr class="reef-sum reef-avg"><td class="l reef-c1" colspan="2">AVG</td><td>' + rows.length + ' GP</td>' +
      cols.map(c => { const a = stats[c.k].avg; return '<td class="' + reefCls(a, lines[c.k]) + '">' + (a == null ? '—' : a.toFixed(1)) + '</td>'; }).join('') + '</tr>';
    const hrRow = '<tr class="reef-sum reef-hr"><td class="l reef-c1" colspan="2">HIT RATE</td><td><small>Over</small></td>' +
      cols.map(c => {
        const st = stats[c.k];
        if (lines[c.k] == null || st.pct == null) return '<td class="reef-na">—</td>';
        return '<td><span class="reef-hr-pill ' + reefHrCls(st.pct) + '"><b>' + st.pct + '%</b><small>' + st.hits + '/' + st.dec + '</small></span></td>';
      }).join('') + '</tr>';
    const blRow = '<tr class="reef-sum reef-bl"><td class="l reef-c1" colspan="2">BEST LINES</td><td><small>O / U</small></td>' +
      cols.map(c => {
        if (!c.m || lines[c.k] == null) return '<td class="reef-na">—</td>';
        const mk = pl.markets[c.m];
        return '<td class="reef-bl-cell" data-stat-pill="' + esc(c.m) + '" title="Show ' + esc(propLabel(c.m, mk.label)) + ' on the chart"><b>' + lines[c.k] + '</b><small><span class="o">' + fmtOdds(mk.over_price) + '</span> / <span class="u">' + fmtOdds(mk.under_price) + '</span></small></td>';
      }).join('') + '</tr>';
    return '<div class="reef-scroll" data-reef-scroll="def"><table class="reef-tbl"><thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + avgRow + hrRow + blRow + '</tfoot></table></div>';
  }
  function renderReefNbaRight(pl, games) {
    rdefSync(pl.slug);
    loadReefDef();
    const pos = rdefPos(pl);
    const oppTm = (state.data.teams && state.data.teams[pl.opponent]) || {};
    const logo = oppTm.logo ? '<img src="' + esc(oppTm.logo) + '" alt="' + esc(pl.opponent) + '">' : '';
    const title = '<div class="reef-card-title">' + logo + '<span>' + esc(pos) + 's vs ' + esc(pl.opponent) + ' Defense</span></div>';
    const toggle = '<div class="reef-pills reef-view" role="group" aria-label="Defense card view">' +
      [['log', 'Game Log'], ['ranks', 'Ranks']].map(([k, l]) => '<button type="button" data-rdef-view="' + k + '" class="' + (RDEF.view === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>';
    if (RDEF.view === 'ranks') {
      return renderReefNbaDefense(pl, games, toggle);
    }
    let inner;
    if (state.reefDefErr) inner = '<div class="reef-empty-box">Defense game log could not be loaded. Flip to Ranks for the StatRankings view.</div>';
    else if (!state.reefDef) inner = '<div class="reef-empty-box">Loading ' + esc(pos) + 's vs ' + esc(pl.opponent) + ' game log…</div>';
    else {
      const rows = rdefRows(pl);
      const filters = '<div class="reef-filters reef-dfilters">' +
        '<div class="reef-pills" role="group" aria-label="Defense log window">' + [['l5', 'L5'], ['l10', 'L10'], ['l15', 'L15']].map(([k, l]) => '<button type="button" data-rdef-win="' + k + '" class="' + (RDEF.win === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
        '<div class="reef-pills" role="group" aria-label="Defense home or away">' + [['all', 'All'], ['home', 'Home'], ['away', 'Away']].map(([k, l]) => '<button type="button" data-rdef-loc="' + k + '" class="' + (RDEF.loc === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
        '</div>';
      inner = '<div class="reef-dbar"><small>' + rows.length + ' game' + (rows.length === 1 ? '' : 's') + ' · ' + esc(rdefLabel()) + ' · opposing ' + esc(pos) + 's</small>' + filters + '</div>' +
        renderReefNbaDefLog(pl, rows) +
        '<div class="reef-note">ESPN box scores · opposing primary ' + esc(pos) + ' in each game · W/L = that player\'s team result · Home/Away = ' + esc(pl.opponent) + ' home/away · green/red vs ' + esc(pl.name) + '\'s lines · HIT RATE = share of opposing ' + esc(pos) + 's who cleared his line</div>';
    }
    return '<div class="reef-card reef-def reef-dlog">' +
      '<div class="reef-card-head">' + title + toggle + '</div>' + inner + '</div>';
  }

  function renderReefNbaDefense(pl, games, toggle) {
    const f = state.fieldIdx;
    const pos = pl.position;
    const win = state.reefDefSplit || 'season';
    const seg = '<div class="nba-seg reef-seg" role="group" aria-label="Defense window">' +
      [['season', 'Season'], ['last_10', 'L10'], ['last_5', 'L5']].map(([k, l]) => '<button type="button" data-reef-dvp="' + k + '" class="' + (win === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>';
    const oppTm = (state.data.teams && state.data.teams[pl.opponent]) || {};
    const rowsDef = [
      ['player_points', 'PTS', 'points'], ['player_threes', '3PM', 'threes'], ['player_rebounds', 'REB', 'rebounds'],
      ['player_assists', 'AST', 'assists'], ['player_points_rebounds_assists', 'PRA', 'pra'], ['player_steals', 'STL', 'steals'],
      ['player_blocks', 'BLK', 'blocks'], ['player_blocks_steals', 'S+B', 'stocks'],
    ];
    let rows = '';
    rowsDef.forEach(([m, lbl, dk]) => {
      const line = reefLineOf(pl, m);
      let vals;
      if (m === 'player_blocks_steals') {
        vals = games.map(g => {
          const a = reefNum(g[f.player_blocks_steals]);
          if (a != null) return a;
          const s = reefNum(g[f.player_steals]), b = reefNum(g[f.player_blocks]);
          return (s == null && b == null) ? null : (s || 0) + (b || 0);
        });
      } else vals = games.map(g => reefNum(g[f[m]]));
      const st = reefColStats(vals, line);
      const e = getDvpEntry(dk, pos, pl.opponent, win);
      const avgCls = reefCls(st.avg, line);
      const allowCls = (e && line != null) ? reefCls(e.value, line) : '';
      rows += '<tr><td class="l reef-stat">' + lbl + '</td>' +
        '<td>' + (line != null ? '<b>' + line + '</b>' : '<span class="reef-na">—</span>') + '</td>' +
        '<td class="' + avgCls + '">' + (st.avg != null ? st.avg.toFixed(1) : '—') + '</td>' +
        '<td class="' + allowCls + '">' + (e && e.value != null ? fmtNum(e.value) : '—') + '</td>' +
        '<td>' + (e && e.rank != null ? '<span class="nba-rk ' + e.cls + '">#' + e.rank + '</span>' : '<span class="reef-na">—</span>') + '</td></tr>';
    });
    return '<div class="reef-card reef-def reef-dlog">' +
      '<div class="reef-card-head"><div class="reef-card-title">' + (oppTm.logo ? '<img src="' + esc(oppTm.logo) + '" alt="' + esc(pl.opponent) + '">' : '') +
      '<span>' + esc(pos) + 's vs ' + esc(pl.opponent) + ' Defense</span></div>' + (toggle || '') + seg + '</div>' +
      '<div class="reef-def-wrap"><table class="reef-tbl reef-def-tbl"><thead><tr><th class="l">STAT</th><th>LINE</th><th>AVG<br><small>' + esc(reefWinLabel()) + '</small></th><th>ALLOWED/G<br><small>' + esc(pos) + 's</small></th><th>RANK</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="reef-note">StatRankings DvP · #1 = softest matchup · AVG follows the Reef log filters</div></div>';
  }
  function renderReefNba(pl) {
    reefSyncSlug(pl.slug);
    const games = reefNbaGames(pl);
    const w = state.reefWindow || 'l10', loc = state.reefLoc || 'all';
    const reefBase = (() => {
      const f = state.fieldIdx;
      let log = getLog(pl.slug).slice();
      if (loc === 'home') log = log.filter(g => g[f.home] === 1);
      else if (loc === 'away') log = log.filter(g => g[f.home] !== 1);
      return log;
    })();
    const filters = '<div class="reef-filters">' +
      '<div class="reef-pills" role="group" aria-label="Reef log window">' + [['l5', 'L5'], ['l10', 'L10'], ['l20', 'L20'], ['h2h', 'H2H']].map(([k, l]) => '<button type="button" data-reef-win="' + k + '" class="' + (w === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
      '<div class="reef-pills" role="group" aria-label="Reef home or away">' + [['all', 'All'], ['home', 'Home'], ['away', 'Away']].map(([k, l]) => '<button type="button" data-reef-loc="' + k + '" class="' + (loc === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
      '</div>';
    const left = '<div class="reef-card reef-log">' +
      '<div class="reef-card-head"><div class="reef-card-title"><span>Player Reef Log</span><small>' + esc(pl.name) + ' · ' + games.length + ' game' + (games.length === 1 ? '' : 's') + ' · ' + esc(reefWinLabel()) + '</small></div>' + filters + '</div>' +
      renderSplitControls(pl, reefBase, 'reef', games.length) +
      renderReefNbaLog(pl, games) +
      '<div class="reef-legend"><span><i class="reef-over"></i>Over line</span><span><i class="reef-under"></i>Under line</span><span><i class="reef-push"></i>Push</span><span>Tap a Best Lines cell to load that prop</span></div></div>';
    return '<section class="reef" id="nba-reef" aria-label="The Reef">' + reefHeadHtml('NBA') +
      '<div class="reef-grid">' + left + renderReefNbaRight(pl, games) + '</div></section>';
  }
  function reefHeadHtml() {
    return '<div class="reef-head"><div class="reef-title"><svg class="reef-fin" viewBox="0 0 40 32" aria-hidden="true"><path d="M3 29 C9 20 13 6 22 2 C20 12 24 18 31 22 C34 24 36 26 37 29 Z" fill="currentColor"></path><path d="M14 29 C18 25 24 24 31 26 C27 28 22 29 14 29 Z" fill="currentColor" opacity=".55"></path></svg>' +
      '<h3>The Reef</h3><span class="reef-sub">Shark log &amp; matchup waters · StatRankings + ESPN box scores</span></div></div>';
  }

  /* ===================== ZS32: NBA.com TRACKING - shot chart dots, opponent zone defense ranks, Opportunity ===================== */
  const TRK = { win: 'l5', shots: 'mm', oppWin: 'season', sel: null };
  async function loadTracking() {
    if (state.tracking || state.trackingLoading || state.trackingTried) return;
    state.trackingLoading = true;
    try {
      const r = await fetch('./nba_tracking.json?v=' + Math.floor(Date.now() / 60000));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      state.tracking = await r.json();
      state.trackingErr = null;
    } catch (e) {
      state.trackingErr = e.message || String(e);
    } finally {
      state.trackingLoading = false;
      state.trackingTried = true;
      if (state.data) render();
    }
  }
  function trkPlayer(pl) {
    const t = state.tracking;
    return (t && t.players && t.players[pl.slug]) || null;
  }
  function trkDefTeam(pl) {
    const t = state.tracking;
    const dz = t && t.team_def_zones;
    if (!dz) return null;
    const opp = String(pl.opponent || '').toUpperCase();
    return dz[opp] || dz[pl.opponent] || null;
  }
  function numOrNull(v) { return (v != null && v !== '' && !isNaN(Number(v))) ? Number(v) : null; }
  function trkSeason() { return (state.tracking && state.tracking.season) || '2026-27'; }
  const TRK_WIN_LBL = { season: 'Season', l10: 'L10', l5: 'L5' };
  function trkSeg(attr, cur, keys) {
    return '<div class="nba-seg no-capture nba-trk-seg" role="group">' + keys.map(k =>
      '<button type="button" ' + attr + '="' + k + '" class="' + (cur === k ? 'on' : '') + '">' + TRK_WIN_LBL[k] + '</button>').join('') + '</div>';
  }
  function defRkCls(r) {
    if (r == null) return 'n';
    return r <= 10 ? 'r' : (r <= 20 ? 'a' : 'g');
  }
  function defRkTint(r) {
    if (r == null) return 'rgba(71,85,105,.30)';
    if (r <= 10) return 'rgba(220,38,38,.42)';
    if (r <= 20) return 'rgba(217,119,6,.40)';
    return 'rgba(22,163,74,.44)';
  }
  function defRkChip(z, opp, short) {
    const r = z ? numOrNull(z.rank) : null;
    if (r == null) return '<span class="nba-x-rk n">—</span>';
    const fg = numOrNull(z.fg_pct);
    return '<span class="nba-x-rk nba-trk-drk ' + defRkCls(r) + '" title="' + esc(opp) + ' defense allows ' + (fg != null ? fg.toFixed(1) + '% ' : '') + 'from this zone · rank ' + r + ' of 30 (1 = toughest, 30 = softest)">' + (short ? '#' : 'Rank ') + Math.round(r) + '</span>';
  }
  // NBA.com (loc_x, loc_y) tenths of a foot from hoop center -> our SVG (hoop at 250, 52.5; 1 unit = 0.1 ft).
  function trkMapShot(lx, ly) {
    let x = 250 + lx, y = 52.5 + ly;
    x = Math.max(7, Math.min(493, x));
    y = Math.max(6, Math.min(463, y));
    return [x, y];
  }
  function trkShotsInWin(tp, win) {
    const sh = tp && tp.shots;
    if (!sh || !Array.isArray(sh.rows)) return null;
    const maxIdx = win === 'l5' ? 4 : (win === 'l10' ? 9 : Infinity);
    return sh.rows.filter(r => Array.isArray(r) && numOrNull(r[0]) != null && numOrNull(r[1]) != null && (Number(r[3]) || 0) <= maxIdx);
  }
  function trkShotDots(rows, mode) {
    if (!rows || mode === 'off') return '';
    let out = '<g class="nba-trk-dots">';
    rows.forEach((r, i) => {
      const made = Number(r[2]) === 1 || r[2] === true;
      if (mode === 'makes' && !made) return;
      if (mode === 'misses' && made) return;
      const [x, y] = trkMapShot(Number(r[0]), Number(r[1]));
      const cls = mode === 'att' ? 'att' : (made ? 'mk' : 'ms');
      out += '<g class="nba-trk-shot ' + cls + '" data-trk-shot="' + i + '" tabindex="-1" transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')">' +
        '<circle r="9" class="nba-trk-hit"></circle>' +
        '<svg class="nba-trk-ball" x="-6.2" y="-6.2" width="12.4" height="12.4" viewBox="0 0 20 20"><circle class="bb" cx="10" cy="10" r="9.2"></circle>' +
        '<circle class="bo" cx="10" cy="10" r="9.2"></circle><path class="bs" d="M10 0.8 V19.2 M0.8 10 H19.2 M3.4 3.4 C 7.2 6.6 7.2 13.4 3.4 16.6 M16.6 3.4 C 12.8 6.6 12.8 13.4 16.6 16.6"></path></svg></g>';
    });
    return out + '</g>';
  }
  function trkShotDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    return m ? Number(m[2]) + '/' + Number(m[3]) : String(s || '');
  }
  function bindShotTips() {
    const svg = rootEl.querySelector('svg.nba-x-court[data-trk-slug]');
    if (!svg) return;
    const pl = state.data.players[svg.dataset.trkSlug];
    const tp = pl && trkPlayer(pl);
    const rows = tp ? trkShotsInWin(tp, TRK.win) : null;
    if (!rows) return;
    const games = (tp.shots && tp.shots.games) || [];
    const tt = ensureTooltip();
    svg.querySelectorAll('[data-trk-shot]').forEach(g => {
      const show = ev => {
        const r = rows[Number(g.dataset.trkShot)];
        if (!r) return;
        const made = Number(r[2]) === 1 || r[2] === true;
        let dist = numOrNull(r[4]);
        if (dist != null && dist > 94) dist = dist / 10;
        const act = r[5] ? String(r[5]) : '';
        const date = trkShotDate(games[Number(r[3]) || 0]);
        tt.innerHTML = '<div class="nba-trk-tt"><b class="' + (made ? 'mk' : 'ms') + '">' + (made ? 'Made' : 'Missed') + '</b>' +
          (act ? ' · ' + esc(act) : '') + (dist != null ? ' · ' + Math.round(dist) + ' ft' : '') + (date ? ' · ' + esc(date) : '') + '</div>';
        tt.classList.add('on', 'nba-trk-tt-box');
        const rect = g.getBoundingClientRect();
        const cx = (ev && ev.clientX) || rect.left + rect.width / 2;
        const cy = (ev && ev.clientY) || rect.top;
        const w = tt.offsetWidth || 220;
        tt.style.left = Math.min(window.innerWidth - w - 10, Math.max(10, cx + 12)) + 'px';
        tt.style.top = Math.max(10, cy - tt.offsetHeight - 12) + 'px';
        svg.querySelectorAll('.nba-trk-shot.sel').forEach(e => e.classList.remove('sel'));
        g.classList.add('sel');
      };
      const hide = () => { tt.classList.remove('on', 'nba-trk-tt-box'); g.classList.remove('sel'); };
      // Mouse hover only; touch taps are handled by click (touch fires a synthetic mouseleave right after the tap).
      g.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse') show(ev); });
      g.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse') show(ev); });
      g.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') hide(); });
      g.addEventListener('click', ev => { ev.stopPropagation(); show(ev); });
    });
    svg.addEventListener('click', ev => { if (!ev.target.closest('[data-trk-shot]')) { tt.classList.remove('on', 'nba-trk-tt-box'); } });
  }

  function oppCallouts(pl, propType) {
    loadTracking();
    const wantsA = /(^|_)assists$/.test(propType) || /_assists(_|$)/.test(propType);
    const wantsR = /rebounds/.test(propType) && !/rebounds_assists$/.test(propType) || /_rebounds_assists$/.test(propType);
    if (!wantsA && !wantsR) return '';
    const tp = trkPlayer(pl);
    const o = tp && tp.opp;
    if (!o) return '';
    const v = (w, k) => numOrNull(o[w] && o[w][k]);
    const f = n => n == null ? '—' : n.toFixed(1);
    let out = '<div class="nba-trk-calls no-capture">';
    if (wantsA && (v('season', 'pot_ast') != null || v('l5', 'pot_ast') != null)) {
      out += '<button type="button" class="nba-trk-call ast" data-opp-jump="1" title="Potential assists per game (NBA.com tracking) · open Opportunity">' +
        '<span class="k">Pot. AST</span> <b>' + f(v('season', 'pot_ast')) + '</b> <small>(L5: ' + f(v('l5', 'pot_ast')) + ')</small><span class="go">Opportunity ›</span></button>';
    }
    if (wantsR && (v('season', 'reb_chances') != null || v('l5', 'reb_chances') != null)) {
      out += '<button type="button" class="nba-trk-call reb" data-opp-jump="1" title="Rebound chances per game (NBA.com tracking) · open Opportunity">' +
        '<span class="k">Reb Chances</span> <b>' + f(v('season', 'reb_chances')) + '</b> <small>(L5: ' + f(v('l5', 'reb_chances')) + ')</small><span class="go">Opportunity ›</span></button>';
    }
    out += '</div>';
    return out.indexOf('<button') >= 0 ? out : '';
  }
  function oppTile(lbl, val, kind) {
    const n = numOrNull(val);
    const txt = n == null ? '—' : (kind === 'pct' ? n.toFixed(1) + '%' : n.toFixed(1));
    return '<div class="nba-x-tile"><div class="nba-x-tile-k">' + esc(lbl) + '</div><div class="nba-x-tile-v">' + txt + '</div></div>';
  }
  function renderOpportunity(pl) {
    loadTracking();
    if (!state.tracking) {
      if (state.trackingErr) return '<div class="nba-card"><div class="nba-side-card-title">Opportunity</div><div class="nba-empty" style="padding:18px 8px">NBA.com tracking data is not available right now.</div></div>';
      return '<div class="nba-card"><div class="nba-side-card-title">Opportunity</div><div class="nba-empty" style="padding:18px 8px">Loading…</div></div>';
    }
    const tp = trkPlayer(pl);
    const o = tp && tp.opp;
    if (!o) return extrasNone(pl, 'Opportunity', 'no NBA.com tracking for this player yet');
    const w = TRK.oppWin;
    const d = o[w] || {};
    const seg = trkSeg('data-opp-win', w, ['season', 'l10', 'l5']);
    const ast = numOrNull(d.ast), pot = numOrNull(d.pot_ast);
    const conv = (ast != null && pot) ? Math.min(100, ast / pot * 100) : null;
    const passing = '<div class="nba-trk-sub"><div class="nba-trk-sub-h"><span>Passing Opportunity</span>' + (d.gp != null ? '<small>' + esc(d.gp) + ' GP</small>' : '') + '</div>' +
      '<div class="nba-x-tiles">' +
      oppTile('Potential Assists', d.pot_ast) + oppTile('Assists', d.ast) + oppTile('Secondary Assists', d.sec_ast) +
      oppTile('AST Pts Created', d.ast_pts) + oppTile('Passes Made', d.passes_made) + oppTile('Passes Received', d.passes_rec) +
      '</div>' +
      '<div class="nba-trk-conv"><div class="nba-trk-conv-l"><span>Assist conversion · AST / Pot. AST</span><b>' + (conv != null ? conv.toFixed(1) + '%' : '—') + '</b></div>' +
      '<div class="nba-trk-conv-bar"><i style="width:' + (conv != null ? conv.toFixed(1) : 0) + '%"></i></div></div></div>';
    const rebounding = '<div class="nba-trk-sub"><div class="nba-trk-sub-h"><span>Rebounding Opportunity</span></div>' +
      '<div class="nba-x-tiles">' +
      oppTile('Rebound Chances', d.reb_chances) + oppTile('Rebounds', d.reb) + oppTile('Reb Chance %', d.reb_chance_pct, 'pct') +
      oppTile('Contested Reb', d.contested_reb) + oppTile('Uncontested Reb', d.uncontested_reb) + oppTile('Deferred Chances', d.deferred_chances) +
      '</div></div>';
    return '<div class="nba-card nba-trk-opp">' + xHead('Opportunity', pl.name + ' · ' + TRK_WIN_LBL[w] + ' per game', seg) +
      passing + rebounding +
      xNote('Potential assists = passes that would be assists if the teammate scored · Rebound chances = balls within reach of a rebound · per game · ' + trkSeason()) +
      '<div class="nba-trk-src">NBA.com Official Tracking · ' + esc(trkSeason()) + '</div></div>';
  }

  /* ===================== ZS28: NBA EXTRAS (play types, shot zones, drives, clutch, minutes, with/without, quarter splits, stocks) ===================== */
  function extras() { return state.extras || null; }
  function extrasPlayer(pl) {
    const x = extras();
    return (x && x.players && x.players[pl.slug]) || null;
  }
  async function loadExtras() {
    if (state.extras || state.extrasLoading) return;
    state.extrasLoading = true;
    try {
      const r = await fetch('./nba_extras.json?t=' + Math.floor(Date.now() / 60000));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      state.extras = await r.json();
      state.extrasErr = null;
    } catch (e) {
      state.extrasErr = e.message || String(e);
    } finally {
      state.extrasLoading = false;
      if (state.data) render();
    }
  }

  const SIDE_TABS = [
    ['overview', 'Overview'], ['playtypes', 'Play Types'], ['shotzones', 'Shot Zones'],
    ['drives', 'Drives'], ['clutch', 'Clutch'], ['opportunity', 'Opportunity'], ['minutes', 'Minutes'], ['wowy', 'With/Without'],
  ];

  // Cell helpers. Cells are [value, rank, out_of]; missing = below StatRankings minimum -> dash.
  function cVal(c) { return (Array.isArray(c) && c[0] != null && !isNaN(Number(c[0]))) ? Number(c[0]) : null; }
  function cRank(c) { return (Array.isArray(c) && c[1] != null) ? Number(c[1]) : null; }
  function cOut(c) { return (Array.isArray(c) && c[2] != null) ? Number(c[2]) : null; }
  function fmtCell(c, kind) {
    const v = cVal(c);
    if (v == null) return '—';
    if (kind === 'pct') return v.toFixed(1) + '%';
    if (kind === 'num2') return v.toFixed(2);
    if (kind === 'int') return String(Math.round(v));
    return v.toFixed(1);
  }
  function rankPctile(c) {
    const r = cRank(c), n = cOut(c);
    if (r == null || !n || n < 2) return null;
    return (n - r) / (n - 1);
  }
  function rankBadge(c, invert) {
    const r = cRank(c);
    if (r == null) return '<span class="nba-x-rk n">—</span>';
    let p = rankPctile(c);
    if (p != null && invert) p = 1 - p;
    const cls = p == null ? 'n' : (p >= 0.67 ? 'g' : p >= 0.33 ? 'a' : 'r');
    return '<span class="nba-x-rk ' + cls + '" title="League rank #' + r + (cOut(c) ? ' of ' + cOut(c) : '') + '">#' + r + '</span>';
  }
  function extrasPending(label) {
    if (state.extrasErr) return '<div class="nba-card"><div class="nba-side-card-title">' + esc(label) + '</div><div class="nba-empty" style="padding:18px 8px">Could not load these stats right now.</div></div>';
    return '<div class="nba-card"><div class="nba-side-card-title">' + esc(label) + '</div><div class="nba-empty" style="padding:18px 8px">Loading…</div></div>';
  }
  function extrasNone(pl, label, why) {
    return '<div class="nba-card"><div class="nba-side-card-head"><div class="nba-side-card-title">' + esc(label) + '</div></div>' +
      '<div class="nba-empty" style="padding:18px 8px">No ' + esc(label) + ' data for ' + esc(pl.name) + (why ? ' — ' + esc(why) : '') + '.</div></div>';
  }
  function xHead(title, sub, right) {
    return '<div class="nba-side-card-head"><div class="nba-side-card-title"><span>' + esc(title) + '</span>' +
      (sub ? '<small class="nba-x-sub">' + esc(sub) + '</small>' : '') + '</div>' + (right || '') + '</div>';
  }
  function xNote(txt) { return '<div class="nba-x-note">' + esc(txt) + '</div>'; }

  function renderPlayTypes(pl) {
    if (!extras()) return extrasPending('Play Types');
    const xp = extrasPlayer(pl);
    const pt = xp && xp.play_types;
    if (!pt) return extrasNone(pl, 'Play Types', 'below the StatRankings minimum');
    const types = [
      ['isolation', 'Isolation'], ['transition', 'Transition'], ['pick-and-roll-ball-handler', 'PnR Ball Handler'],
      ['pick-and-roll-roll-man', 'PnR Roll Man'], ['post-up', 'Post-Up'], ['spot-up', 'Spot-Up'], ['handoff', 'Handoff'],
      ['cut', 'Cut'], ['off-screen', 'Off Screen'], ['putback', 'Putback'],
    ];
    let rows = '';
    let any = false;
    types.forEach(([k, lbl]) => {
      const t = pt[k] || {};
      if (cVal(t.freq) != null || cVal(t.poss) != null || cVal(t.ppp) != null) any = true;
      const fw = cVal(t.freq);
      rows += '<tr><td class="l">' + esc(lbl) +
        '<span class="nba-x-bar"><i style="width:' + (fw != null ? Math.max(0, Math.min(100, fw)) : 0) + '%"></i></span></td>' +
        '<td>' + fmtCell(t.freq, 'pct') + '</td>' +
        '<td>' + fmtCell(t.poss) + '</td>' +
        '<td><b>' + fmtCell(t.ppp, 'num2') + '</b></td>' +
        '<td>' + (cVal(t.ppp) != null ? rankBadge(t.ppp) : '<span class="nba-x-rk n">—</span>') + '</td></tr>';
    });
    if (!any) return extrasNone(pl, 'Play Types', 'below the StatRankings minimum');
    return '<div class="nba-card">' + xHead('Play Types', pl.name + ' · 2026-27') +
      '<div class="nba-x-tblwrap"><table class="nba-mini nba-x-tbl"><thead><tr><th class="l">Play Type</th><th>Freq</th><th>Poss/G</th><th>PPP</th><th>PPP Rk</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>' +
      xNote('Freq = share of his finished possessions · PPP = points per possession · rank #1 = best PPP · — = below minimum') + '</div>';
  }

  const SHOT_ZONES = [
    ['ra', 'Restricted Area', 'RA'], ['paint', 'Paint (Non-RA)', 'Paint'], ['mid', 'Mid-Range', 'Mid'],
    ['corner3', 'Corner 3', 'C3'], ['atb3', 'Above-the-Break 3', 'ATB3'],
  ];
  function zoneFill(c) {
    const p = rankPctile(c);
    if (cVal(c) == null || p == null) return { fill: 'rgba(91,103,124,.22)', stroke: 'rgba(91,103,124,.55)', txt: '#8e9bb0' };
    if (p >= 0.67) return { fill: 'rgba(34,197,94,.42)', stroke: 'rgba(74,222,128,.85)', txt: '#dcfce7' };
    if (p >= 0.33) return { fill: 'rgba(245,158,11,.38)', stroke: 'rgba(251,191,36,.85)', txt: '#fef3c7' };
    return { fill: 'rgba(239,68,68,.38)', stroke: 'rgba(248,113,113,.85)', txt: '#fee2e2' };
  }
  function zoneTint(c) {
    // Translucent hot/cold tint so the hardwood shows through.
    const p = rankPctile(c);
    if (cVal(c) == null || p == null) return 'rgba(71,85,105,.28)';
    if (p >= 0.67) return 'rgba(22,163,74,.46)';
    if (p >= 0.33) return 'rgba(217,119,6,.40)';
    return 'rgba(220,38,38,.44)';
  }
  function shotCourtSvg(sz, vol, ctx) {
    ctx = ctx || {};
    const dfn = !!ctx.def;
    const dz = ctx.dz || {};
    const drank = k => { const z = dz[k]; const r = z ? numOrNull(z.rank) : null; return r; };
    // Half court, 500 x 470 units (1 unit = 0.1 ft). Hoop at (250, 52.5).
    const shadeOf = k => vol ? (sz[k] || {}).freq : (sz[k] || {}).pct;
    const mainOf = t => {
      if (vol) return cVal(t.freq) != null ? fmtCell(t.freq, 'pct') : 'Low vol';
      return cVal(t.pct) != null ? fmtCell(t.pct, 'pct') : 'Low vol';
    };
    const zone = (d, k, dk) => '<path d="' + d + '" fill="' + (dfn ? defRkTint(drank(dk || k)) : zoneTint(shadeOf(k))) + '" data-zone="' + k + '"></path>';
    const pctTxt = v => { const n = numOrNull(v); return n == null ? null : n.toFixed(1) + '%'; };
    const defMain = k => { const r = drank(k); return r == null ? '—' : 'Rank ' + Math.round(r); };
    const defSub = k => { const z = dz[k] || {}; const p = pctTxt(z.fg_pct); return (p ? p + ' allowed' : '—') + (ctx.opp ? ' · ' + ctx.opp : ''); };
    const pill = (x, y, k, name, w) => {
      const t = sz[k] || {};
      const main = dfn ? defMain(k) : mainOf(t);
      const sub = dfn ? defSub(k) : vol
        ? (cVal(t.att) != null ? fmtCell(t.att) + ' att/g' : 'Low vol') + ' · share'
        : (cVal(t.att) != null ? fmtCell(t.att) + ' att/g' : 'Low vol') + ' · ' + (cVal(t.freq) != null ? fmtCell(t.freq, 'pct') : 'Low vol');
      const h = 58;
      return '<g class="nba-x-pill" data-pill="' + k + '">' +
        '<rect x="' + (x - w / 2) + '" y="' + (y - h / 2) + '" width="' + w + '" height="' + h + '" rx="12" fill="rgba(15,20,30,.84)" stroke="rgba(255,255,255,.28)" stroke-width="1.5"></rect>' +
        '<text x="' + x + '" y="' + (y - 13) + '" class="nba-x-pn">' + esc(name) + '</text>' +
        '<text x="' + x + '" y="' + (y + 8) + '" class="nba-x-pv' + (main === 'Low vol' ? ' nba-x-lowvol' : '') + '">' + main + '</text>' +
        '<text x="' + x + '" y="' + (y + 23) + '" class="nba-x-ps">' + esc(sub) + '</text>' +
        '</g>';
    };
    const cpill = (x, anchor) => {
      // Corner 3 strip is narrow: small horizontal badge at the baseline corner, extending inward.
      const t = sz.corner3 || {};
      const dk = anchor === 'l' ? 'lc3' : 'rc3';
      const w = 62, h = 40, y = 8;
      const x0 = anchor === 'l' ? x : x - w;
      const cx = x0 + w / 2;
      const main = dfn ? defMain(dk) : mainOf(t);
      return '<g class="nba-x-pill" data-pill="corner3">' +
        '<rect x="' + x0 + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="9" fill="rgba(15,20,30,.84)" stroke="rgba(255,255,255,.28)" stroke-width="1.5"></rect>' +
        '<text x="' + cx + '" y="' + (y + 16) + '" class="nba-x-pn-c">Corner 3</text>' +
        '<text x="' + cx + '" y="' + (y + 33) + '" class="nba-x-pv-c' + (main === 'Low vol' ? ' nba-x-lowvol-c' : '') + '">' + main + '</text>' +
        '</g>';
    };
    let planks = '';
    for (let i = 0, x = 0; x < 500; i++, x += 25) {
      planks += '<rect x="' + x + '" y="0" width="25" height="470" fill="' + (i % 2 ? '#C49A6C' : '#CDA376') + '"></rect>';
      planks += '<rect x="' + (x + 24.2) + '" y="0" width="0.9" height="470" fill="rgba(90,58,30,.28)"></rect>';
    }
    let grain = '';
    const seeds = [[12, 60, 90], [40, 210, 120], [66, 30, 70], [90, 330, 110], [118, 140, 80], [140, 20, 140], [165, 260, 90], [190, 80, 120], [215, 350, 70], [240, 170, 130], [262, 40, 100], [290, 290, 90], [315, 120, 120], [340, 10, 80], [366, 230, 110], [390, 70, 90], [415, 320, 120], [440, 150, 80], [465, 20, 130], [488, 260, 90]];
    seeds.forEach(([x, y, len], i) => {
      grain += '<path d="M' + x + ' ' + y + ' c 2 ' + (len * 0.3) + ' -2 ' + (len * 0.6) + ' 0 ' + len + '" stroke="' + (i % 2 ? 'rgba(120,80,42,.16)' : 'rgba(255,236,205,.20)') + '" stroke-width="1.2" fill="none"></path>';
    });
    let s = '<svg class="nba-x-court" viewBox="0 0 500 470" role="img" aria-label="Shot zones on a hardwood half court"' + (ctx.slug ? ' data-trk-slug="' + esc(ctx.slug) + '"' : '') + '>';
    s += '<defs><clipPath id="zs-court-clip"><rect x="0" y="0" width="500" height="470" rx="10"></rect></clipPath>' +
      '<symbol id="zs-bball" viewBox="0 0 20 20"><circle class="bb" cx="10" cy="10" r="9.2" fill="currentColor"></circle>' +
      '<g class="bs"><circle cx="10" cy="10" r="9.2"></circle><path d="M10 0.8 V19.2 M0.8 10 H19.2"></path>' +
      '<path d="M3.4 3.4 C 7.2 6.6 7.2 13.4 3.4 16.6 M16.6 3.4 C 12.8 6.6 12.8 13.4 16.6 16.6"></path></g></symbol></defs>';
    s += '<g clip-path="url(#zs-court-clip)">';
    // Hardwood floor
    s += '<rect x="0" y="0" width="500" height="470" fill="#C89E72"></rect>' + planks + grain;
    // Zone tints
    s += zone('M0 0 H500 V470 H0 Z', 'atb3');
    s += zone('M0 0 H30 V140 H0 Z', 'corner3', 'lc3');
    s += zone('M470 0 H500 V140 H470 Z', 'corner3', 'rc3');
    s += zone('M30 0 H470 V140 A237.5 237.5 0 0 1 30 140 Z', 'mid');
    s += zone('M170 0 H330 V190 H170 Z', 'paint');
    // Slightly darker stained inner key (inside the inner lane lines)
    s += '<rect x="190" y="0" width="120" height="190" fill="rgba(92,58,28,.20)"></rect>';
    s += zone('M210 52.5 A40 40 0 0 0 290 52.5 Z', 'ra');
    // White court markings
    const W = 'fill="none" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"';
    s += '<g ' + W + '>' +
      '<rect x="170" y="0" width="160" height="190"></rect>' +
      '<rect x="190" y="0" width="120" height="190"></rect>' +
      '<path d="M210 52.5 A40 40 0 0 0 290 52.5"></path>' +
      '<path d="M190 190 A60 60 0 0 0 310 190"></path>' +
      '<path d="M30 0 V140 A237.5 237.5 0 0 0 470 140 V0"></path>' +
      '<path d="M220 40 H280" stroke-width="3.5"></path>' +
      '</g>';
    s += '<path d="M190 190 A60 60 0 0 1 310 190" fill="none" stroke="#ffffff" stroke-width="3" stroke-dasharray="9 7"></path>';
    // Backboard + hoop
    s += '<rect x="247" y="44" width="6" height="4" fill="#ffffff"></rect>';
    s += '<circle cx="250" cy="52.5" r="7.5" fill="none" stroke="#f97316" stroke-width="3"></circle>';
    // Shot dots sit above the zone tints but under the zone badges so badge labels stay readable.
    if (ctx.dots) s += ctx.dots;
    // Badges
    s += pill(250, 104, 'ra', 'Restricted', 92);
    s += pill(250, 166, 'paint', 'Paint', 92);
    s += pill(104, 118, 'mid', 'Mid-Range', 104);
    s += pill(396, 118, 'mid', 'Mid-Range', 104);
    s += cpill(5, 'l');
    s += cpill(495, 'r');
    s += pill(250, 392, 'atb3', 'Above-the-Break 3', 150);
    s += '</g>';
    s += '<rect x="1" y="1" width="498" height="468" rx="10" fill="none" stroke="rgba(120,80,42,.55)" stroke-width="2"></rect>';
    s += '</svg>';
    return s;
  }
  function renderShotZones(pl) {
    if (!extras()) return extrasPending('Shot Zones');
    const xp = extrasPlayer(pl);
    const sz = xp && xp.shot_zones;
    if (!sz) return extrasNone(pl, 'Shot Zones', 'below the StatRankings minimum');
    loadTracking();
    const mode = state.szMode === 'vol' ? 'vol' : (state.szMode === 'def' ? 'def' : 'fg');
    const vol = mode === 'vol';
    const dfn = mode === 'def';
    const opp = String(pl.opponent || '');
    const dt = trkDefTeam(pl);
    const dz = (dt && dt[TRK.win]) || null;
    const tp = trkPlayer(pl);
    const rows = tp ? trkShotsInWin(tp, TRK.win) : null;
    const seg = '<div class="nba-seg no-capture nba-sz-seg" role="group" aria-label="Shot zones view">' +
      '<button type="button" data-sz-mode="fg" class="' + (mode === 'fg' ? 'on' : '') + '">FG%</button>' +
      '<button type="button" data-sz-mode="vol" class="' + (vol ? 'on' : '') + '">Volume</button>' +
      '<button type="button" data-sz-mode="def" class="' + (dfn ? 'on' : '') + '">Def Rank</button></div>';
    const dots = trkShotDots(rows, TRK.shots);
    const court = shotCourtSvg(sz, vol, { def: dfn, dz: dz || {}, opp: opp, dots: dots, slug: rows ? pl.slug : null });

    // Shot chart controls (independent of the main chart filters)
    let ctl = '';
    if (rows) {
      const n = rows.length, made = rows.filter(r => Number(r[2]) === 1 || r[2] === true).length;
      const shown = TRK.shots === 'makes' ? made : (TRK.shots === 'misses' ? n - made : (TRK.shots === 'off' ? 0 : n));
      const pct = n ? (made / n * 100).toFixed(1) + '%' : '—';
      const winSeg = trkSeg('data-trk-win', TRK.win, ['season', 'l10', 'l5']);
      const shotSeg = '<div class="nba-seg no-capture nba-trk-seg nba-trk-shots" role="group" aria-label="Shot dots">' +
        [['att', 'Attempts'], ['makes', 'Makes'], ['misses', 'Misses'], ['mm', 'M + M'], ['off', 'Off']].map(([k, l]) =>
          '<button type="button" data-trk-shots="' + k + '" class="' + (TRK.shots === k ? 'on' : '') + ' ' + k + '">' + l + '</button>').join('') + '</div>';
      const count = '<span class="nba-trk-count" title="' + esc(TRK_WIN_LBL[TRK.win]) + ' shot attempts"><b>' + n + ' FGA</b> · ' + made + '/' + n + ' (' + pct + ')' +
        ((TRK.shots === 'makes' || TRK.shots === 'misses' || TRK.shots === 'off') ? ' <small>· ' + shown + ' shown</small>' : '') + '</span>';
      const legend = TRK.shots === 'off' ? '' : '<div class="nba-trk-dlegend">' +
        (TRK.shots === 'att' ? '<span><i class="att"></i>Attempt</span>' : '') +
        (TRK.shots === 'makes' || TRK.shots === 'mm' ? '<span><i class="mk"></i>Made</span>' : '') +
        (TRK.shots === 'misses' || TRK.shots === 'mm' ? '<span><i class="ms"></i>Missed</span>' : '') +
        '<span class="hint">Hover or tap a ball for details</span></div>';
      ctl = '<div class="nba-trk-ctl no-capture"><div class="nba-trk-ctl-row"><span class="nba-trk-lbl">Shots</span>' + winSeg + shotSeg + '</div>' +
        '<div class="nba-trk-ctl-row"><span class="nba-trk-lbl">' + esc(TRK_WIN_LBL[TRK.win]) + '</span>' + count + '</div></div>' + legend;
    } else if (state.tracking && !tp) {
      ctl = '<div class="nba-trk-ctl no-capture"><div class="nba-trk-ctl-row"><span class="nba-trk-lbl">Defense</span>' + trkSeg('data-trk-win', TRK.win, ['season', 'l10', 'l5']) +
        '</div><div class="nba-trk-na">Shot locations not available for ' + esc(pl.name) + ' yet.</div></div>';
    } else if (state.trackingErr) {
      ctl = '';
    }

    const low = '<span class="nba-x-lowvol-t" title="Below the StatRankings minimum attempts for FG%">Low vol</span>';
    const showDef = !!state.tracking;
    let body = '';
    SHOT_ZONES.forEach(([k, lbl]) => {
      const t = sz[k] || {};
      const shade = vol ? t.freq : t.pct;
      let defCell = '';
      if (showDef) {
        if (k === 'corner3') {
          defCell = '<td class="nba-trk-dc"><span class="nba-trk-lr"><small>L</small>' + defRkChip(dz && (dz.lc3 || dz.c3), opp, true) + '</span> <span class="nba-trk-lr"><small>R</small>' + defRkChip(dz && (dz.rc3 || dz.c3), opp, true) + '</span></td>';
        } else {
          defCell = '<td class="nba-trk-dc">' + defRkChip(dz && dz[k], opp) + '</td>';
        }
      }
      body += '<tr' + (dfn ? ' class="nba-trk-defrow"' : '') + '><td class="l"><i class="nba-x-dot" style="background:' + zoneFill(shade).stroke + '"></i>' + esc(lbl) + '</td>' +
        '<td><b>' + (cVal(t.pct) != null ? fmtCell(t.pct, 'pct') : low) + '</b></td><td>' + (cVal(t.pct) != null ? rankBadge(t.pct) : '<span class="nba-x-rk n">Low vol</span>') + '</td>' +
        '<td>' + (cVal(t.att) != null ? fmtCell(t.att) : low) + '</td>' +
        '<td' + (vol ? ' class="nba-sz-vol"' : '') + '>' + (cVal(t.freq) != null ? (vol ? '<b>' : '') + fmtCell(t.freq, 'pct') + (vol ? '</b>' : '') : low) + '</td>' + defCell + '</tr>';
    });
    let legend = vol
      ? '<div class="nba-x-legend"><span><i style="background:rgba(34,197,94,.7)"></i>Top third shot share</span><span><i style="background:rgba(245,158,11,.7)"></i>Middle</span><span><i style="background:rgba(239,68,68,.7)"></i>Bottom third</span></div>'
      : '<div class="nba-x-legend"><span><i style="background:rgba(34,197,94,.7)"></i>Top third FG%</span><span><i style="background:rgba(245,158,11,.7)"></i>Middle</span><span><i style="background:rgba(239,68,68,.7)"></i>Bottom third</span><span><i style="background:rgba(91,103,124,.6)"></i>Low vol</span></div>';
    if (dfn) {
      legend = '<div class="nba-x-legend nba-trk-deflg"><span><b>vs ' + esc(opp) + ' defense · ' + esc(TRK_WIN_LBL[TRK.win]) + '</b></span><span><i style="background:rgba(239,68,68,.75)"></i>Rank 1–10 tough</span><span><i style="background:rgba(245,158,11,.75)"></i>11–20</span><span><i style="background:rgba(34,197,94,.75)"></i>21–30 soft</span></div>' +
        (!dz && state.tracking ? '<div class="nba-trk-na">No ' + esc(opp) + ' zone defense ranks available.</div>' : '');
    }
    const note = dfn
      ? 'Def Rank = how ' + opp + ' defends each zone (' + TRK_WIN_LBL[TRK.win] + ') · Rank 1 = toughest defense, 30 = softest · corners split Left / Right · player zone stats from StatRankings'
      : (vol
        ? 'Volume = share of his shot attempts from each zone · zone colors follow league shot-share rank · Low vol = below the StatRankings minimum'
        : 'Zone colors follow league FG% rank · Freq = share of his shot attempts · Low vol = below the StatRankings minimum attempts');
    const src = rows || (dz && dfn) ? '<div class="nba-trk-src">Shot locations &amp; defense zones: NBA.com Official Stats · ' + esc(trkSeason()) + '</div>' : '';
    return '<div class="nba-card">' + xHead('Shot Zones', pl.name + ' · 2026-27' + (dfn ? ' · vs ' + opp + ' defense' : ''), seg) +
      ctl +
      '<div class="nba-x-courtwrap">' + court + '</div>' +
      legend +
      '<div class="nba-x-tblwrap"><table class="nba-mini nba-x-tbl nba-trk-sztbl"><thead><tr><th class="l">Zone</th><th>FG%</th><th>Rk</th><th>Att/G</th><th>' + (vol ? 'Share' : 'Freq') + '</th>' + (showDef ? '<th class="nba-trk-dc">' + esc(opp) + ' Def Rk</th>' : '') + '</tr></thead><tbody>' +
      body + '</tbody></table></div>' +
      xNote(note) + src + '</div>';
  }

  function tile(lbl, c, kind, invert, sub) {
    return '<div class="nba-x-tile"><div class="nba-x-tile-k">' + esc(lbl) + '</div>' +
      '<div class="nba-x-tile-v">' + fmtCell(c, kind) + '</div>' +
      '<div class="nba-x-tile-r">' + (cVal(c) != null ? rankBadge(c, invert) : '<span class="nba-x-rk n">—</span>') + (sub ? '<span class="nba-x-tile-s">' + esc(sub) + '</span>' : '') + '</div></div>';
  }
  function renderDrives(pl) {
    if (!extras()) return extrasPending('Drives');
    const xp = extrasPlayer(pl);
    const dr = xp && xp.drives;
    if (!dr) return extrasNone(pl, 'Drives', 'below the StatRankings minimum');
    const tiles = [
      ['Drives / G', 'drives', 'num'], ['Drive Pts / G', 'pts', 'num'], ['Drive FGA / G', 'fga', 'num'],
      ['Drive FTA / G', 'fta', 'num'], ['Drive AST / G', 'ast', 'num'], ['Drive FG%', 'fg_pct', 'pct'],
      ['Pts / Drive', 'ppd', 'num2'], ['Pass Rate', 'pass_rate', 'pct'], ['TOV Rate', 'tov_rate', 'pct', true],
    ];
    return '<div class="nba-card">' + xHead('Drives', pl.name + ' · 2026-27') +
      '<div class="nba-x-tiles">' + tiles.map(([l, k, kind, inv]) => tile(l, dr[k], kind, inv)).join('') + '</div>' +
      xNote('A drive is a touch starting 20+ ft from the basket · # = league rank · TOV Rate rank #1 = lowest · — = below minimum') + '</div>';
  }
  function renderClutch(pl) {
    if (!extras()) return extrasPending('Clutch');
    const xp = extrasPlayer(pl);
    const cl = xp && xp.clutch;
    if (!cl) return extrasNone(pl, 'Clutch', 'needs 5+ clutch games and 15+ clutch minutes');
    const tiles = [
      ['Usage', 'usg', 'pct'], ['True Shooting', 'ts', 'pct'], ['Net Rating', 'net', 'num'],
      ['Off Rating', 'ortg', 'num'], ['Def Rating', 'drtg', 'num', true], ['Assist %', 'ast_pct', 'pct'],
      ['Turnover %', 'tov_pct', 'pct', true], ['Team Pts Share', 'pts_share', 'pct'], ['Team FGA Share', 'fga_share', 'pct'],
      ['FT Pts Share', 'ft_pts_share', 'pct'], ['Unassisted FG Share', 'unast_share', 'pct'],
    ];
    return '<div class="nba-card">' + xHead('Clutch', pl.name + ' · last 5 min, within 5 pts') +
      '<div class="nba-x-tiles">' + tiles.map(([l, k, kind, inv]) => tile(l, cl[k], kind, inv)).join('') + '</div>' +
      xNote('# = league rank among qualified players · Def Rating and Turnover % rank #1 = lowest · — = below minimum') + '</div>';
  }
  function renderMinutes(pl) {
    if (!extras()) return extrasPending('Minutes');
    const xp = extrasPlayer(pl);
    const mi = xp && xp.minutes;
    if (!mi) return extrasNone(pl, 'Minutes', '');
    const w = state.minWin || 'season';
    const g = k => (mi[k] && mi[k][w]) || null;
    const seg = '<div class="nba-seg no-capture">' + [['season', 'Season'], ['last_5', 'L5'], ['last_10', 'L10']].map(([k, l]) =>
      '<button type="button" data-min-win="' + k + '" class="' + (w === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>';
    const tiles = [
      ['Minutes / G', 'mpg', 'num'], ['Std Dev', 'sd', 'num', true], ['24+ Min Games', 'm24', 'pct'],
      ['30+ Min Games', 'm30', 'pct'], ['34+ Min Games', 'm34', 'pct'], ['38+ Min Games', 'm38', 'pct'],
      ['Close Game Min', 'close', 'num'], ['Blowout Min', 'blowout', 'num'], ['Blowout Drop', 'blowout_drop', 'num', true],
      ['Big Spread Min', 'big_spread', 'num'], ['Tight Spread Min', 'tight_spread', 'num'],
    ];
    const wl = w === 'season' ? '2026-27' : (w === 'last_5' ? 'Last 5' : 'Last 10');
    return '<div class="nba-card">' + xHead('Minutes', pl.name + ' · ' + wl, seg) +
      '<div class="nba-x-tiles">' + tiles.map(([l, k, kind, inv]) => tile(l, g(k), kind, inv)).join('') + '</div>' +
      xNote('Close = games decided by 5 or fewer · Blowout = decided by 20+ · Big spread = closing line 10+ · Tight spread = within 4.5 · — = no games in that split') + '</div>';
  }
  function wowyRows(pl) {
    const x = extras();
    if (!x || !x.wowy) return null;
    const t = x.wowy[pl.team];
    return (t && t[pl.slug]) || [];
  }
  function renderWowy(pl) {
    if (!extras()) return extrasPending('With/Without');
    const rows = wowyRows(pl);
    if (!rows || !rows.length) return extrasNone(pl, 'With/Without', 'no teammate has 3+ games on both sides yet');
    let sel = rows.find(r => r.absent_slug === state.wowyMate) || rows[0];
    const opts = rows.slice().sort((a, b) => String(a.absent).localeCompare(String(b.absent)));
    const picker = '<select id="nba-wowy-sel" class="nba-sel no-capture" aria-label="Without teammate">' +
      opts.map(r => '<option value="' + esc(r.absent_slug) + '"' + (r.absent_slug === sel.absent_slug ? ' selected' : '') + '>Without ' + esc(r.absent) + '</option>').join('') + '</select>';
    const stats = [
      ['Minutes', 'minutes', 'num'], ['Usage', 'usage', 'pct'], ['PTS', 'points', 'num'], ['REB', 'rebounds', 'num'],
      ['AST', 'assists', 'num'], ['3PM', 'threes', 'num'], ['PTS / 36', 'points_per36', 'num'], ['REB / 36', 'rebounds_per36', 'num'], ['AST / 36', 'assists_per36', 'num'],
    ];
    const f = (v, kind) => (v == null || isNaN(Number(v))) ? '—' : (kind === 'pct' ? Number(v).toFixed(1) + '%' : Number(v).toFixed(1));
    const fd = (v, kind) => {
      if (v == null || isNaN(Number(v))) return '<span style="color:var(--zs-nba-faint)">—</span>';
      const n = Number(v);
      const col = Math.abs(n) < 0.05 ? 'var(--zs-nba-dim)' : (n > 0 ? '#4ade80' : '#f87171');
      return '<b style="color:' + col + '">' + (n > 0 ? '+' : '') + n.toFixed(1) + (kind === 'pct' ? '' : '') + '</b>';
    };
    let body = '<tr><td class="l">Games</td><td>' + (sel.games_with != null ? Math.round(sel.games_with) : '—') + '</td><td>' + (sel.games_without != null ? Math.round(sel.games_without) : '—') + '</td><td>—</td></tr>';
    stats.forEach(([lbl, k, kind]) => {
      body += '<tr><td class="l">' + esc(lbl) + '</td><td>' + f(sel[k + '_with'], kind) + '</td><td>' + f(sel[k + '_without'], kind) + '</td><td>' + fd(sel[k + '_diff'], kind) + '</td></tr>';
    });
    return '<div class="nba-card">' + xHead('With / Without', pl.name, picker) +
      '<div class="nba-x-tblwrap"><table class="nba-mini nba-x-tbl nba-x-wowy"><thead><tr><th class="l">Stat</th><th>With ' + esc(sel.absent.split(' ').slice(-1)[0]) + '</th><th>Without</th><th>+/-</th></tr></thead><tbody>' +
      body + '</tbody></table></div>' +
      xNote('Game-based: "with" = ' + sel.absent + ' played that game · 2026-27 · +/- = without minus with · only teammates with 3+ games on each side are listed') + '</div>';
  }

  function renderSideTabs(pl, overviewHtml) {
    const tab = state.sideTab || 'overview';
    let body = overviewHtml;
    if (tab === 'playtypes') body = renderPlayTypes(pl) + renderNbaRsPlayer(pl, 'nba-player-playtypes') + nbaRsForTeam(pl.opponent, 'nba-player-playtypes').map(renderNbaRsSection).join('');
    else if (tab === 'shotzones') body = renderShotZones(pl);
    else if (tab === 'drives') body = renderDrives(pl);
    else if (tab === 'opportunity') body = renderOpportunity(pl);
    else if (tab === 'clutch') body = renderClutch(pl);
    else if (tab === 'minutes') body = renderMinutes(pl);
    else if (tab === 'wowy') body = renderWowy(pl) + nbaOnOffCard(pl) + renderNbaRsPlayer(pl, 'nba-player-withwithout') + nbaRsForTeam(pl.team, 'nba-player-withwithout').map(renderNbaRsSection).join('');
    const strip = '<div class="nba-side-tabs no-capture" role="tablist" aria-label="Player stat groups">' +
      SIDE_TABS.map(([k, l]) => '<button type="button" role="tab" data-nba-side-tab="' + k + '" aria-selected="' + (tab === k ? 'true' : 'false') + '" class="' + (tab === k ? 'on' : '') + '">' + esc(l) + '</button>').join('') +
      '</div>';
    return '<div class="nba-side-col">' + strip + '<div class="nba-side-body">' + body + '</div></div>';
  }

  function qsCell(team, period, metric, win) {
    const x = extras();
    const t = x && x.quarter_splits && x.quarter_splits[team];
    const c = t && t[period] && t[period][metric] && t[period][metric][win];
    return c || null;
  }
  function renderQuarterSplits(gameIds) {
    const d = state.data;
    const games = (d.games || []).filter(g => !gameIds || gameIds.includes(g.id));
    if (!games.length) return '';
    if (!extras()) return '<div class="nba-card nba-qs-card">' + xHead('Quarter Splits', '') + '<div class="nba-empty" style="padding:14px 8px">' + (state.extrasErr ? 'Could not load quarter splits right now.' : 'Loading…') + '</div></div>';
    const win = state.qsWin || 'season';
    const seg = '<div class="nba-seg no-capture">' + [['season', 'Season'], ['last_5', 'L5'], ['last_10', 'L10']].map(([k, l]) =>
      '<button type="button" data-qs-win="' + k + '" class="' + (win === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>';
    const periods = [['q1', '1st Quarter'], ['q2', '2nd Quarter'], ['q3', '3rd Quarter'], ['q4', '4th Quarter'], ['h1', '1st Half'], ['h2', '2nd Half']];
    const metrics = [['pts', 'Points', 'num', false], ['allowed', 'Allowed', 'num', true], ['win', 'Win %', 'pct', false], ['total', 'Total', 'num', false]];
    const teamLogo = ab => { const t = d.teams[ab] || {}; return t.logo ? '<img src="' + esc(t.logo) + '" alt="' + esc(ab) + '">' : ''; };
    const val = (c, kind, invert) => '<span class="nba-qs-v">' + fmtCell(c, kind) + '</span>' + (cVal(c) != null && cRank(c) != null ? rankBadge(c, invert) : '');
    let html = '';
    games.forEach(g => {
      const A = g.away, H = g.home;
      let rows = '';
      periods.forEach(([pk, pl]) => {
        metrics.forEach(([mk, ml, kind, inv], i) => {
          rows += '<tr' + (i === 0 ? ' class="nba-qs-first"' : '') + '>' +
            (i === 0 ? '<td class="l nba-qs-period" rowspan="4">' + esc(pl) + '</td>' : '') +
            '<td class="l nba-qs-metric">' + ml + '</td>' +
            '<td>' + val(qsCell(A, pk, mk, win), kind, inv) + '</td>' +
            '<td>' + val(qsCell(H, pk, mk, win), kind, inv) + '</td></tr>';
        });
      });
      html += '<div class="nba-qs-game"><div class="nba-qs-title"><span>' + teamLogo(A) + '<b>' + esc(A) + '</b></span><span class="nba-qs-at">@</span><span>' + teamLogo(H) + '<b>' + esc(H) + '</b></span><small>' + esc(fmtTipShort(g.tip_et)) + ' ET</small></div>' +
        '<table class="nba-mini nba-x-tbl nba-qs-tbl"><thead><tr><th class="l" colspan="2">Split</th><th>' + teamLogo(A) + ' ' + esc(A) + '</th><th>' + teamLogo(H) + ' ' + esc(H) + '</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    });
    const wl = win === 'season' ? '2026-27 season' : (win === 'last_5' ? 'last 5 games' : 'last 10 games');
    return '<div class="nba-card nba-qs-card">' + xHead('Quarter Splits', 'Team scoring by quarter & half · ' + wl, seg) +
      '<div class="nba-qs-games' + (games.length > 1 ? ' multi' : '') + '">' + html + '</div>' +
      xNote('Points / Allowed = team points scored and allowed in that period · Win % = share of games the team outscored its opponent · Total = combined points of both teams · # = league rank (Allowed: lower is better) · 1st-half points scored is not published by StatRankings') + '</div>';
  }

  function renderSideStack(pl, propType, mk, line, side, rawLog, winGames, oppTm) {
    const ynSide = isYesNoMarket(propType);
    const ddSide = isDDMarket(propType);
    const noHistSide = isNoHistoryMarket(propType);
    const f = state.fieldIdx;
    const pos = state.sideDvpPos || pl.position;
    const win = state.sideDvpWin;

    // Card 1: Matchup DvP Card
    const dvpBox = (statKey, lbl) => {
      const e = getDvpEntry(statKey, pos, pl.opponent, win);
      const cls = e ? e.cls : 'n';
      return '<div class="nba-dvp-box ' + cls + '">' +
        '<div class="nba-dvp-stat">' + lbl + '</div>' +
        '<div class="nba-dvp-val">' + (e ? fmtNum(e.value) : '—') + '</div>' +
        '<span class="nba-rk ' + cls + '">' + (e ? '#' + e.rank : '—') + '</span></div>';
    };

    const dvpCard = '<div class="nba-card">' +
      '<div class="nba-side-card-head">' +
      '<div class="nba-side-card-title">' +
      (oppTm.logo ? '<img src="' + esc(oppTm.logo) + '" alt="' + esc(pl.opponent) + '">' : '') +
      '<span>' + esc(pl.opponent) + ' DvP vs ' + esc(pos) + '</span></div>' +
      '<div class="nba-seg">' +
      ['season', 'last_10', 'last_5'].map(w => '<button data-sdvp-win="' + w + '" class="' + (win === w ? 'on' : '') + '">' + (w === 'season' ? 'Szn' : w === 'last_10' ? 'L10' : 'L5') + '</button>').join('') +
      '</div></div>' +
      '<div class="nba-dvp-controls">' +
      '<div class="nba-seg">' +
      ['PG', 'SG', 'SF', 'PF', 'C'].map(p => '<button data-sdvp-pos="' + p + '" class="' + (pos === p ? 'on' : '') + '">' + p + '</button>').join('') +
      '</div></div>' +
      '<div class="nba-dvp-grid">' +
      dvpBox('points', 'PTS') + dvpBox('rebounds', 'REB') + dvpBox('assists', 'AST') + dvpBox('threes', '3PM') +
      dvpBox('pra', 'PRA') +
      (['player_points_rebounds', 'player_points_assists', 'player_rebounds_assists'].includes(propType)
        ? dvpBox(propDvpKey(propType), MARKET_META[propType].short) : '') + dvpBox('steals', 'STL') + dvpBox('blocks', 'BLK') + dvpBox('stocks', 'S+B') + dvpBox('turnovers', 'TOV') +
      '</div></div>';

    // Card 2: Split Comparison Card
    const sl = sliceGames(rawLog, pl.opponent);
    const splitRows = [
      ['Season \'26-\'27', sl.s26],
      ['Last 10 Games', sl.l10],
      ['Last 5 Games', sl.l5],
      ['H2H vs ' + pl.opponent, sl.h2h],
      ['Home', rawLog.filter(g => g[f.home] === 1)],
      ['Away', rawLog.filter(g => g[f.home] === 0)],
      ['Wins', rawLog.filter(g => g[f.win] === 1)],
      ['Losses', rawLog.filter(g => g[f.win] === 0)],
      ['0d Rest (B2B)', rawLog.filter(g => g[f.rest_days] === 0)],
    ];
    const splitCard = '<div class="nba-card">' +
      '<div class="nba-side-card-head"><div class="nba-side-card-title">Split Comparison</div></div>' +
      '<table class="nba-mini"><thead><tr><th>Split</th><th>GP</th><th>Min</th><th>' + (ddSide ? 'Yes %' : 'Avg') + '</th><th>Hit %</th></tr></thead><tbody>' +
      splitRows.map(([lbl, gs]) => {
        const st = calcStats(gs, propType, line, side);
        const min = gs.length ? gs.reduce((s, g) => s + (Number(g[f.minutes]) || 0), 0) / gs.length : null;
        const c = hrStyle(st.pct);
        return '<tr><td>' + esc(lbl) + '</td><td>' + gs.length + '</td><td>' + fmtNum(min) + '</td>' +
          '<td><b>' + (ddSide ? (st.total ? Math.round(calcStats(gs, propType, 0.5, 'o').hits / st.total * 100) + '%' : '—') : fmtNum(st.avg)) + '</b></td>' +
          '<td style="color:' + c.fg + ';font-weight:700">' + (st.pct != null ? st.pct + '%' : '—') + '</td></tr>';
      }).join('') +
      '</tbody></table></div>';

    // Card 3: Game Log Quick-Stats / Books & Edge Toggle
    let logCardBody = '';
    if (state.logCardTab === 'gamelog') {
      const recent = winGames.slice(-10).reverse();
      const exMeta = EXTRA_MARKETS.find(m => m.key === propType);
      const shortStat = (MARKET_META[propType] && MARKET_META[propType].short) || (exMeta && exMeta.short) || 'VAL';
      if (noHistSide) {
        logCardBody = '<div class="nba-empty" style="padding:18px 8px">No game-by-game history for this market.</div>';
      } else if (!recent.length) {
        logCardBody = '<div class="nba-empty" style="padding:18px 8px">No games in current window.</div>';
      } else {
        logCardBody = '<table class="nba-mini"><thead><tr><th>Date</th><th>Opp</th><th>Min</th><th>PTS</th><th>REB</th><th>AST</th><th>' + esc(shortStat) + '</th></tr></thead><tbody>' +
          recent.map(g => {
            const val = statVal(g, propType);
            const nv = val != null ? Number(val) : null;
            const cls = nv == null ? '' : (nv === line ? 'nba-gl-push' : ((side === 'o' && nv > line) || (side === 'u' && nv < line) ? 'nba-gl-hit' : 'nba-gl-miss'));
            return '<tr>' +
              '<td>' + esc(fmtDateShort(g[f.date])) + '</td>' +
              '<td>' + (g[f.home] ? 'vs ' : '@ ') + esc(g[f.opp]) + '</td>' +
              '<td>' + (g[f.minutes] != null ? Math.round(Number(g[f.minutes])) : '—') + '</td>' +
              '<td>' + (g[f.player_points] != null ? g[f.player_points] : '—') + '</td>' +
              '<td>' + (g[f.player_rebounds] != null ? g[f.player_rebounds] : '—') + '</td>' +
              '<td>' + (g[f.player_assists] != null ? g[f.player_assists] : '—') + '</td>' +
              '<td class="' + cls + '">' + (nv != null ? (ddSide ? (nv === 1 ? 'Yes' : 'No') : nv) : '—') + '</td>' +
              '</tr>';
          }).join('') +
          '</tbody></table>';
      }
    } else {
      const overP = mk ? fmtOdds(mk.over_price) : '—';
      const underP = mk ? fmtOdds(mk.under_price) : '—';
      const evStr = (mk && mk.edge_ev != null) ? ((mk.edge_ev >= 0 ? '+' : '') + (mk.edge_ev * 100).toFixed(1) + '%') : '—';
      const probStr = (mk && mk.edge_our_probability != null) ? (mk.edge_our_probability * 100).toFixed(1) + '%' : '—';
      logCardBody = '<div class="nba-books-grid">' +
        '<div class="nba-book-card"><div class="nba-book-card-lbl">' + (ynSide ? 'Yes' : 'Best Over ' + esc(mk && mk.line)) + '</div>' +
        '<div class="nba-book-card-val" style="color:#4ade80">' + overP + '</div>' +
        '<div class="nba-book-card-sub">' + esc(bookFull(mk && mk.over_book)) + '</div></div>' +
        '<div class="nba-book-card"><div class="nba-book-card-lbl">' + (ynSide ? 'No' : 'Best Under ' + esc(mk && mk.line)) + '</div>' +
        '<div class="nba-book-card-val" style="color:#f87171">' + underP + '</div>' +
        '<div class="nba-book-card-sub">' + esc(bookFull(mk && mk.under_book)) + '</div></div>' +
        '<div class="nba-book-card"><div class="nba-book-card-lbl">StatRankings Edge</div>' +
        '<div class="nba-book-card-val" style="color:#34d399">' + (mk && mk.edge != null ? '+' + mk.edge.toFixed(1) + '% ' + String(mk.edge_side || '').toUpperCase() : '—') + '</div>' +
        '<div class="nba-book-card-sub">Proj ' + fmtNum(mk && mk.proj) + ' · Prob ' + probStr + '</div></div>' +
        '<div class="nba-book-card"><div class="nba-book-card-lbl">Fair Odds / EV</div>' +
        '<div class="nba-book-card-val">' + fmtOdds(mk && mk.edge_fair_price) + '</div>' +
        '<div class="nba-book-card-sub">EV ' + evStr + '</div></div>' +
        '</div>' +
        '<table class="nba-mini"><thead><tr><th>Market</th><th>Line</th><th>Over</th><th>Under</th><th>Proj</th></tr></thead><tbody>' +
        Object.keys(pl.markets || {}).filter(k => CORE_SET.has(k)).map(k => {
          const m = pl.markets[k];
          return '<tr class="clickrow" data-stat-pill="' + esc(k) + '">' +
            '<td>' + esc(propLabel(k, m.label)) + '</td>' +
            '<td><b>' + esc(m.line) + '</b></td>' +
            '<td>' + fmtOdds(m.over_price) + '</td>' +
            '<td>' + fmtOdds(m.under_price) + '</td>' +
            '<td>' + fmtNum(m.proj) + '</td></tr>';
        }).join('') +
        '</tbody></table>';
    }

    const logCard = '<div class="nba-card">' +
      '<div class="nba-side-card-head">' +
      '<div class="nba-side-card-title">' + (state.logCardTab === 'gamelog' ? 'Game Log Quick-Stats' : 'Books & Markets') + '</div>' +
      '<div class="nba-seg no-capture">' +
      '<button data-logcard-tab="gamelog" class="' + (state.logCardTab === 'gamelog' ? 'on' : '') + '">Game Log</button>' +
      '<button data-logcard-tab="books" class="' + (state.logCardTab === 'books' ? 'on' : '') + '">Books</button>' +
      '</div></div>' + logCardBody + '</div>';

    const overviewHtml = '<div class="nba-side-stack">' + dvpCard + splitCard + logCard +
      renderNbaSimilar(pl, propType, line, side) +
      renderNbaRsPlayer(pl, 'nba-player-overview') +
      renderNbaRsPlayer(pl, 'nba-player-matchup') +
      nbaRsForTeam(pl.team, 'nba-player-overview').map(renderNbaRsSection).join('') +
      nbaRsForTeam(pl.opponent, 'nba-player-overview').map(renderNbaRsSection).join('') +
      nbaRsForTeam(pl.opponent, 'nba-player-matchup').map(renderNbaRsSection).join('') +
      '</div>';
    return renderSideTabs(pl, overviewHtml);
  }

  /* ===================== DEFENSIVE MATCHUPS HEATMAP ===================== */
  function renderDefensiveMatchups() {
    const d = state.data;
    const activeStat = state.defStat;
    const activeProp = DVP_MAP[activeStat].prop;
    const positions = state.defPos === 'ALL' ? ['PG', 'SG', 'SF', 'PF', 'C'] : [state.defPos];

    const games = state.defGame === 'all' ? (d.games || []) : (d.games || []).filter(g => g.id === state.defGame);
    const playersByTeamPos = {};
    Object.values(d.players || {}).forEach(pl => {
      const k = pl.team + '|' + pl.position;
      if (!playersByTeamPos[k]) playersByTeamPos[k] = [];
      playersByTeamPos[k].push(pl);
    });

    // Fallback for a team/position spot with nobody at that primary position: the slate roster from
    // StatRankings daily projections (d.def_roster) lists every position a player can fill.
    const roster = Array.isArray(d.def_roster) ? d.def_roster : [];
    const isOut = rp => ['OUT', 'O'].includes(String(rp.injury_status || '').toUpperCase());
    const fillPlayer = rp => {
      const known = d.players[rp.slug];
      if (known) return known;
      const gm = (d.games || []).find(g => g.away === rp.team || g.home === rp.team);
      return {
        slug: rp.slug, name: rp.name, team: rp.team, position: rp.positions[0],
        opponent: rp.opponent || (gm ? (gm.away === rp.team ? gm.home : gm.away) : null),
        headshot: rp.headshot, markets: {}, defFillOnly: true,
      };
    };
    // Spots are filled per offensive team: primary-position players first (unchanged), then empty spots.
    const oppPickByTeam = {};
    const pickForTeam = offTeam => {
      if (oppPickByTeam[offTeam]) return oppPickByTeam[offTeam];
      const picks = {};
      ['PG', 'SG', 'SF', 'PF', 'C'].forEach(pos => {
        const candidates = (playersByTeamPos[offTeam + '|' + pos] || []).slice().sort((a, b) => {
          // Players with a posted line for the selected stat always come first; points line only ranks players without one
          const lineOf = (pl, m) => (pl.markets[m] && pl.markets[m].line != null) ? Number(pl.markets[m].line) : null;
          const al = lineOf(a, activeProp), bl = lineOf(b, activeProp);
          if ((al != null) !== (bl != null)) return al != null ? -1 : 1;
          if (al != null) return bl - al;
          return (lineOf(b, 'player_points') || 0) - (lineOf(a, 'player_points') || 0);
        });
        if (candidates[0]) picks[pos] = candidates[0];
      });
      ['PG', 'SG', 'SF', 'PF', 'C'].forEach(pos => {
        if (picks[pos] || !roster.length) return;
        const used = new Set(Object.values(picks).map(pl => pl.slug));
        const eligible = roster.filter(rp => rp.team === offTeam && !isOut(rp) &&
          (rp.positions || []).includes(pos));
        if (!eligible.length) return;
        const score = rp => {
          const known = d.players[rp.slug];
          const hasLine = !!(known && known.markets && known.markets[activeProp] && known.markets[activeProp].line != null);
          return [used.has(rp.slug) ? 1 : 0, Number(rp.minutes) > 0 ? 0 : 1, hasLine ? 0 : 1,
            -(Number(rp.minutes) || 0), -(Number(rp.points) || 0)];
        };
        eligible.sort((a, b) => {
          const sa = score(a), sb = score(b);
          for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return sa[i] - sb[i];
          return String(a.name).localeCompare(String(b.name));
        });
        picks[pos] = fillPlayer(eligible[0]);
      });
      oppPickByTeam[offTeam] = picks;
      return picks;
    };

    const rows = [];
    games.forEach(g => {
      [[g.home, g.away], [g.away, g.home]].forEach(([defTeam, offTeam]) => {
        positions.forEach(pos => {
          const oppPlayer = pickForTeam(offTeam)[pos] || null;
          const mk = oppPlayer && oppPlayer.markets[activeProp];
          if (state.defOnlyLines && (!oppPlayer || !mk || mk.line == null)) return;

          const log = oppPlayer ? getLog(oppPlayer.slug) : [];
          const sl = log.length ? sliceGames(log, defTeam) : null;
          const l10Avg = sl ? calcStats(sl.l10, activeProp, mk ? mk.line : 0, 'o').avg : null;
          const l5Avg = sl ? calcStats(sl.l5, activeProp, mk ? mk.line : 0, 'o').avg : null;
          const h2hAvg = sl ? calcStats(sl.h2h, activeProp, mk ? mk.line : 0, 'o').avg : null;

          const stats = {};
          DVP_COLS.forEach(c => {
            stats[c.key] = getDvpEntry(c.key, pos, defTeam, state.defRange);
          });

          rows.push({
            defTeam,
            offTeam,
            pos,
            oppPlayer,
            line: mk ? Number(mk.line) : null,
            l10Avg, l5Avg, h2hAvg,
            stats,
          });
        });
      });
    });

    rows.sort((a, b) => {
      const ae = a.stats[activeStat];
      const be = b.stats[activeStat];
      const ar = ae ? ae.rank : 99;
      const br = be ? be.rank : 99;
      return (ar - br) * state.defDir;
    });

    let html = gameStripHtml(state.defGame, 'data-def-game-pill') + '<div class="nba-controls">' +
      '<div class="nba-seg">' +
      ['season', 'last_10', 'last_5'].map(w => '<button data-def-range="' + w + '" class="' + (state.defRange === w ? 'on' : '') + '">' + (w === 'season' ? 'Season' : w === 'last_10' ? 'L10' : 'L5') + '</button>').join('') +
      '</div>' +
      '<div class="nba-seg">' +
      ['ALL', 'PG', 'SG', 'SF', 'PF', 'C'].map(p => '<button data-def-pos="' + p + '" class="' + (state.defPos === p ? 'on' : '') + '">' + (p === 'ALL' ? 'All' : p) + '</button>').join('') +
      '</div>' +

      '<label class="nba-toggle' + (state.defShowRanks ? ' on' : '') + '"><input type="checkbox" id="nba-def-ranks"' + (state.defShowRanks ? ' checked' : '') + '> Ranks</label>' +
      '<label class="nba-toggle' + (state.defOnlyLines ? ' on' : '') + '"><input type="checkbox" id="nba-def-lines"' + (state.defOnlyLines ? ' checked' : '') + '> Posted Lines Only</label>' +
      '<span class="nba-count">' + rows.length + ' matchups</span>' +
      '</div>';

    html += '<div class="nba-table-wrap"><table class="nba-tbl"><thead><tr>' +
      '<th class="l">Defense</th><th>Pos</th><th class="l">Opposing Player</th>' +
      '<th>Line</th><th>L10 Avg</th><th>L5 Avg</th><th>H2H</th>' +
      DVP_COLS.map(c => {
        const sorted = state.defStat === c.key;
        return '<th class="' + (sorted ? 'sorted' : '') + '" data-def-stat="' + c.key + '">' + esc(c.label) + (sorted ? '<span class="nba-sort-arrow">' + (state.defDir === 1 ? '↑' : '↓') + '</span>' : '') + '</th>';
      }).join('') +
      '</tr></thead><tbody>';

    if (!rows.length) {
      html += '<tr><td colspan="15"><div class="nba-empty">No defensive matchups match the current filters.</div></td></tr>';
    } else {
      rows.forEach(r => {
        const defTm = d.teams[r.defTeam] || {};
        const offTm = d.teams[r.offTeam] || {};
        const clickAttrs = r.oppPlayer && !r.oppPlayer.defFillOnly
          ? ' data-open-player="' + esc(r.oppPlayer.slug) + '" data-open-prop="' + esc(activeProp) + '"' + (r.line != null ? ' data-open-line="' + r.line + '"' : '')
          : '';
        const hi = v => (v != null && r.line != null && v > r.line) ? ' class="nba-def-avg-hi"' : '';

        html += '<tr' + clickAttrs + '>' +
          '<td class="l"><span class="nba-pl-sub">' +
          (defTm.logo ? '<img src="' + esc(defTm.logo) + '" alt="' + esc(r.defTeam) + '" loading="lazy">' : '') +
          '<b style="color:var(--zs-nba-text);font-size:12px">' + esc(defTm.name || r.defTeam) + '</b></span></td>' +
          '<td><span class="nba-pos-tag">' + esc(r.pos) + '</span></td>' +
          '<td class="l">' + (r.oppPlayer
            ? '<div class="nba-pl-cell" style="min-width:160px"><span class="nba-av" style="--ring-col:' + teamColor(r.offTeam) + ';width:26px;height:26px"><img src="' + esc(r.oppPlayer.headshot) + '" alt="' + esc(r.oppPlayer.name) + '" loading="lazy"></span>' +
              '<div><div class="nba-pl-name">' + esc(r.oppPlayer.name) + '</div><div class="nba-pl-sub">' +
              (offTm.logo ? '<img src="' + esc(offTm.logo) + '" alt="' + esc(r.offTeam) + '" loading="lazy">' : '') +
              esc(r.offTeam) + '</div></div></div>'
            : '<span style="color:var(--zs-nba-faint)">—</span>') + '</td>' +
          '<td><b>' + (r.line != null ? r.line : '—') + '</b></td>' +
          '<td' + hi(r.l10Avg) + '>' + fmtNum(r.l10Avg) + '</td>' +
          '<td' + hi(r.l5Avg) + '>' + fmtNum(r.l5Avg) + '</td>' +
          '<td' + hi(r.h2hAvg) + '>' + fmtNum(r.h2hAvg) + '</td>' +
          DVP_COLS.map(c => {
            const e = r.stats[c.key];
            const cls = e ? e.cls : 'n';
            return '<td class="nba-def-hm ' + cls + '"><span class="nba-def-stat-cell">' +
              '<span class="nba-def-val">' + (e ? fmtNum(e.value) : '—') + '</span>' +
              (state.defShowRanks ? '<span class="nba-rk ' + cls + '">' + (e ? '#' + e.rank : '—') + '</span>' : '') +
              '</span></td>';
          }).join('') +
          '</tr>';
      });
    }
    html += '</tbody></table></div>';
    html += renderQuarterSplits(state.defGame === 'all' ? null : [state.defGame]);
    return html;
  }

  /* ===================== SHELL RENDER & EVENTS ===================== */
  /* ===================== MOTION ===================== */
  let prevTabRect = null;
  function finishAnimations() {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-count]').forEach(el => {
      if (el._zsRaf) cancelAnimationFrame(el._zsRaf);
      el._zsRaf = null;
      el.textContent = el.dataset.final != null ? el.dataset.final : el.textContent;
    });
    rootEl.querySelectorAll('[data-fill]').forEach(el => { el.style.transition = 'none'; el.style.width = el.dataset.fill + '%'; });
    rootEl.querySelectorAll('.zs-tab-ind').forEach(el => el.style.transition = 'none');
    rootEl.querySelectorAll('.zs-tab-ghost').forEach(g => g.remove());
    rootEl.querySelectorAll('.zs-tab-sliding').forEach(g => g.classList.remove('zs-tab-sliding'));
    rootEl.querySelectorAll('.zs-chart-enter').forEach(c => { c.classList.remove('zs-chart-enter'); if (c.getAnimations) c.getAnimations({ subtree: true }).forEach(a => { try { a.finish(); } catch (e) {} }); });
    rootEl.querySelectorAll('.zs-ov-panel *').forEach(el => { if (el.getAnimations) el.getAnimations().forEach(a => { if (a.effect && a.effect.getTiming && a.effect.getTiming().iterations !== Infinity) { try { a.finish(); } catch (e) {} } }); });
  }
  function animateCounts(scope) {
    const reduce = REDUCED();
    scope.querySelectorAll('[data-count]').forEach(el => {
      const finalTxt = el.textContent;
      el.dataset.final = finalTxt;
      const target = Number(el.dataset.count);
      if (reduce || !isFinite(target)) return;
      const dec = Number(el.dataset.dec || 0);
      const suffix = el.dataset.suffix || '';
      const dur = 380, t0 = performance.now();
      const tick = now => {
        const k = Math.min(1, (now - t0) / dur);
        const eased = 1 - Math.pow(1 - k, 3);
        if (k >= 1) { el.textContent = finalTxt; el._zsRaf = null; return; }
        el.textContent = (target * eased).toFixed(dec) + suffix;
        el._zsRaf = requestAnimationFrame(tick);
      };
      el._zsRaf = requestAnimationFrame(tick);
    });
    scope.querySelectorAll('[data-fill]').forEach(el => {
      if (reduce) return;
      el.style.transition = 'none';
      el.style.width = '0%';
      void el.offsetWidth;
      el.style.transition = 'width 380ms cubic-bezier(.2,.7,.3,1)';
      el.style.width = el.dataset.fill + '%';
    });
  }
  function placeTabIndicator(strip, animate) {
    if (!strip) return;
    let ind = strip.querySelector('.zs-tab-ind');
    if (!ind) { ind = document.createElement('span'); ind.className = 'zs-tab-ind'; ind.setAttribute('aria-hidden', 'true'); strip.appendChild(ind); }
    const on = strip.querySelector('.on[data-win-tab], .on[data-range]');
    if (!on) { ind.style.opacity = '0'; return; }
    const r = { left: on.offsetLeft, top: on.offsetTop, width: on.offsetWidth, height: on.offsetHeight };
    const from = animate && prevTabRect && !REDUCED() ? prevTabRect : null;
    ind.style.transition = 'none';
    const set = q => { ind.style.left = q.left + 'px'; ind.style.top = q.top + 'px'; ind.style.width = q.width + 'px'; ind.style.height = q.height + 'px'; ind.style.opacity = '1'; };
    if (from) {
      set(from);
      void ind.offsetWidth;
      ind.style.transition = 'left 260ms cubic-bezier(.2,.7,.3,1), top 260ms cubic-bezier(.2,.7,.3,1), width 260ms cubic-bezier(.2,.7,.3,1), height 260ms cubic-bezier(.2,.7,.3,1)';
    }
    set(r);
    prevTabRect = r;
  }
  let tabJustChanged = false;

  /* scrubber */
  function bindScrub(scope) {
    scope.querySelectorAll('.zs-scrub').forEach(box => {
      let data = [];
      try { data = JSON.parse(box.dataset.scrub || '[]'); } catch (e) {}
      if (!data.length) return;
      const lineEl = box.querySelector('.zs-scrub-line');
      const readEl = box.querySelector('.zs-scrub-read');
      const svg = box.querySelector('svg');
      let cur = -1;
      const show = idx => {
        idx = Math.max(0, Math.min(data.length - 1, idx));
        cur = idx;
        const d = data[idx];
        const boxR = box.getBoundingClientRect();
        const svgR = svg.getBoundingClientRect();
        const x = svgR.left - boxR.left + box.scrollLeft + svgR.width * d.cx / 100;
        lineEl.hidden = false; readEl.hidden = false;
        lineEl.style.left = x + 'px';
        lineEl.className = 'zs-scrub-line ' + d.res;
        readEl.className = 'zs-scrub-read ' + d.res;
        readEl.innerHTML = '<div class="zs-sr-top">' + esc(d.date) + ' · ' + esc(d.opp) + '</div>' +
          '<div class="zs-sr-val">' + esc(d.v) + '</div>' +
          '<div class="zs-sr-ou">' + esc(d.ou) + ' · <b>' + esc(d.hitLbl) + '</b></div>' +
          '<div class="zs-sr-x">' + esc(d.extra) + '</div>' +
          (d.outs ? '<div class="zs-sr-out">' + esc(d.outs) + '</div>' : '');
        const rw = readEl.offsetWidth || 150;
        let left = x + 12;
        const visRight = box.scrollLeft + box.clientWidth;
        if (left + rw > visRight - 4) left = x - rw - 12;
        readEl.style.left = Math.max(box.scrollLeft + 2, left) + 'px';
        box.setAttribute('aria-valuenow', String(idx + 1));
        box.setAttribute('aria-valuetext', d.date + ' ' + d.opp + ', ' + d.v + ', ' + d.ou + ', ' + d.hitLbl);
        svg.querySelectorAll('.nba-bar-g, .nfl-bar-g').forEach(g => g.classList.toggle('zs-scrub-on', Number(g.dataset.gidx != null ? g.dataset.gidx : g.dataset.barIdx) === idx));
      };
      const hide = () => {
        lineEl.hidden = true; readEl.hidden = true; cur = -1;
        svg.querySelectorAll('.zs-scrub-on').forEach(g => g.classList.remove('zs-scrub-on'));
      };
      const idxAt = clientX => {
        const svgR = svg.getBoundingClientRect();
        const pct = (clientX - svgR.left) / svgR.width * 100;
        let best = 0, bd = Infinity;
        data.forEach((d, i) => { const dd = Math.abs(d.cx - pct); if (dd < bd) { bd = dd; best = i; } });
        return best;
      };
      let pid = null, sx = 0, sy = 0, axis = null;
      box.addEventListener('pointerdown', ev => {
        pid = ev.pointerId; sx = ev.clientX; sy = ev.clientY;
        axis = ev.pointerType === 'mouse' ? 'x' : null;
        if (ev.pointerType === 'mouse') show(idxAt(ev.clientX));
      });
      box.addEventListener('pointermove', ev => {
        if (ev.pointerType === 'mouse') { show(idxAt(ev.clientX)); return; }
        if (pid !== ev.pointerId) return;
        if (axis == null) {
          const dx = Math.abs(ev.clientX - sx), dy = Math.abs(ev.clientY - sy);
          if (dx < 6 && dy < 6) return;
          axis = dx > dy ? 'x' : 'y';
          if (axis === 'x') { try { box.setPointerCapture(pid); } catch (e) {} }
        }
        if (axis === 'x') { ev.preventDefault(); show(idxAt(ev.clientX)); }
      });
      const end = ev => {
        if (ev.pointerType !== 'mouse' && pid === ev.pointerId && axis == null) show(idxAt(ev.clientX)); // tap
        pid = null; axis = null;
      };
      box.addEventListener('pointerup', end);
      box.addEventListener('pointercancel', () => { pid = null; axis = null; });
      box.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') hide(); });
      box.addEventListener('keydown', ev => {
        if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
          ev.preventDefault();
          const start = cur < 0 ? data.length - 1 : cur;
          show(cur < 0 ? start : start + (ev.key === 'ArrowRight' ? 1 : -1));
        } else if (ev.key === 'Home') { ev.preventDefault(); show(0); }
        else if (ev.key === 'End') { ev.preventDefault(); show(data.length - 1); }
        else if (ev.key === 'Escape' && cur >= 0) { hide(); }
      });
      box.addEventListener('focus', () => { if (cur < 0) show(data.length - 1); });
    });
  }

  /* overlay keyboard: Esc + focus trap */
  document.addEventListener('keydown', ev => {
    if (!rootEl || state.view !== 'player') return;
    const ov = rootEl.querySelector('.zs-ov-panel');
    if (!ov) return;
    if (ev.key === 'Escape') {
      if (state.railModal) { state.railModal = false; render(); return; }
      ev.preventDefault(); closeOverlay(); return;
    }
    if (ev.key === 'Tab') {
      const f = Array.from(ov.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(el => el.offsetParent !== null && !el.disabled);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (ev.shiftKey && (document.activeElement === first || document.activeElement === ov)) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
  });

  function slideTabHighlight(strip, animate) {
    const on = strip && strip.querySelector('.on[data-win-tab]');
    if (on) {
      const rect = { left: on.offsetLeft, top: on.offsetTop, width: on.offsetWidth, height: on.offsetHeight };
      if (animate && prevTabRect && !REDUCED()) {
        const dx = prevTabRect.left - rect.left, dy = prevTabRect.top - rect.top;
        if (dx || dy) {
          strip.querySelectorAll('.zs-tab-ghost').forEach(g => g.remove());
          const ghost = document.createElement('span');
          ghost.className = 'zs-tab-ghost';
          ghost.setAttribute('aria-hidden', 'true');
          ghost.style.left = rect.left + 'px'; ghost.style.top = rect.top + 'px';
          ghost.style.width = rect.width + 'px'; ghost.style.height = rect.height + 'px';
          strip.appendChild(ghost);
          on.classList.add('zs-tab-sliding');
          const anim = ghost.animate([
            { transform: 'translate(' + dx + 'px,' + dy + 'px)', width: prevTabRect.width + 'px', height: prevTabRect.height + 'px' },
            { transform: 'translate(0,0)' }
          ], { duration: 260, easing: 'cubic-bezier(.2,.7,.3,1)' });
          const done = () => { ghost.remove(); on.classList.remove('zs-tab-sliding'); };
          anim.onfinish = done; anim.oncancel = done;
        }
      }
      prevTabRect = rect;
    }
  }

  function afterRenderMotion() {
    if (!rootEl) return;
    const ov = rootEl.querySelector('.zs-ov-panel');
    if (!ov) { prevTabRect = null; return; }
    animateCounts(ov);
    slideTabHighlight(ov.querySelector('.zs-tabs'), tabJustChanged);
    tabJustChanged = false;
    const chart = ov.querySelector('.nba-svg-wrap');
    if (chart && ov.dataset.tabAnim === '1' && !REDUCED()) {
      chart.classList.remove('zs-chart-enter'); void chart.offsetWidth; chart.classList.add('zs-chart-enter');
    }
    bindScrub(ov);
    if (prevPanelScroll) ov.scrollTop = prevPanelScroll;
    const sc = ov.querySelector('#nba-chart-svg .zs-scrub');
    if (sc && prevChartScroll) sc.scrollLeft = prevChartScroll;
    if (sc && sc.scrollWidth > sc.clientWidth + 4 && (!prevPanelHad || chartScrollKey !== prevChartScrollKey)) sc.scrollLeft = sc.scrollWidth;
    prevChartScrollKey = chartScrollKey;
    if (focusKey) { const el = ov.querySelector(focusKey); if (el) { try { el.focus({ preventScroll: true }); } catch (e) {} } }
  }


  /* ---- In-card updates: refresh only the open panel's contents, keep panel/backdrop nodes ---- */
  const FOCUS_ATTRS = ['data-win-tab', 'data-stat-pill', 'data-player-side', 'data-alt-line', 'data-qchip', 'data-mate-mode', 'data-sdvp-win', 'data-sdvp-pos', 'data-logcard-tab', 'data-rail-slug', 'data-fav', 'data-zs-ov-close'];
  function focusSelectorFor(el) {
    if (!el) return null;
    if (el.id) return '#' + CSS.escape(el.id);
    for (const a of FOCUS_ATTRS) { if (el.hasAttribute && el.hasAttribute(a)) return '[' + a + '="' + CSS.escape(el.getAttribute(a)) + '"]'; }
    if (el.classList && el.classList.contains('zs-scrub')) return '.zs-scrub';
    return null;
  }
  function keepImages(scope, oldImgs) {
    const pool = oldImgs.slice();
    scope.querySelectorAll('img').forEach(img => {
      const src = img.getAttribute('src');
      const i = pool.findIndex(o => o.getAttribute('src') === src);
      if (i < 0) return;
      const o = pool.splice(i, 1)[0];
      Array.from(o.attributes).forEach(a => { if (!img.hasAttribute(a.name)) o.removeAttribute(a.name); });
      Array.from(img.attributes).forEach(a => { if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value); });
      img.replaceWith(o);
    });
  }
  function refreshPanelOnly() {
    const panel = rootEl.querySelector('.zs-ov-panel');
    const x = panel.querySelector(':scope > .zs-ov-x');
    hideTooltip();
    prevPanelScroll = panel.scrollTop;
    const prevChart = panel.querySelector('#nba-chart-svg .zs-scrub');
    chartScrollKey = [state.playerSlug, state.propType, state.window].join('|');
    prevPanelHad = true;
    prevChartScroll = prevChart ? prevChart.scrollLeft : 0;
    const ae = document.activeElement;
    focusKey = ae && panel.contains(ae) ? focusSelectorFor(ae) : null;
    const html = renderPlayerResearch();
    if (state.view !== 'player' || !state.data.players[state.playerSlug]) { render(); return; }
    const oldImgs = Array.from(panel.querySelectorAll('img'));
    Array.from(panel.childNodes).forEach(n => { if (n !== x) panel.removeChild(n); });
    if (x) x.insertAdjacentHTML('afterend', html); else panel.insertAdjacentHTML('beforeend', html);
    keepImages(panel, oldImgs);
    panel.dataset.tabAnim = '0';
    bindPanelInteractive();
    afterRenderMotion();
  }
  let prevPanelScroll = 0, prevChartScroll = 0, focusKey = null;
  let chartScrollKey = null, prevChartScrollKey = null, prevPanelHad = false;
  // ===================== ZS34: NBA "Every Quarter" tab (#nba/quarters) =====================
  const EQ = {
    data: null, loading: false, err: null, tried: false,
    thr: 3, win: 'l10', game: 'all', q: '', minGp: 0,
    sortKey: 'all', sortDir: -1, open: {},
  };
  const EQ_WINS = [['season', 'Season', 0], ['l10', 'L10', 10], ['l5', 'L5', 5]];

  async function loadQuarters() {
    if (EQ.data || EQ.loading || EQ.tried) return;
    EQ.loading = true;
    try {
      const r = await fetch('./nba_quarters.json?t=' + Math.floor(Date.now() / 60000));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      EQ.data = await r.json();
      EQ.err = null;
    } catch (e) {
      EQ.err = e.message || String(e);
    } finally {
      EQ.loading = false;
      EQ.tried = true;
      if (state.data) render();
    }
  }

  function eqWinLabel() { const w = EQ_WINS.find(x => x[0] === EQ.win); return w ? w[1] : 'L10'; }

  // Quarter outcome vs threshold: 'hit' | 'miss' | 'unk' (NBA.com missing that quarter row)
  function eqQState(g, i, thr) {
    const fl = g.flags;
    if (fl && fl.length) {
      for (const f of fl) {
        const qs = Array.isArray(f.q) ? f.q : [f.q];
        if (qs.indexOf(i + 1) >= 0) {
          if (qs.length === 1 && f.pts_max != null && f.pts_max < thr) return 'miss';
          if (qs.length > 1 && f.pts_max != null && f.pts_max < thr) return 'miss';
          return 'unk';
        }
      }
    }
    return (g.q[i] || 0) >= thr ? 'hit' : 'miss';
  }
  function eqAllState(g, thr) {
    let unk = false;
    for (let i = 0; i < 4; i++) {
      const s = eqQState(g, i, thr);
      if (s === 'miss') return 'miss';
      if (s === 'unk') unk = true;
    }
    return unk ? 'unk' : 'hit';
  }

  function eqWindowGames(slug) {
    const p = EQ.data && EQ.data.players && EQ.data.players[slug];
    if (!p) return [];
    const games = p.games || [];
    const w = EQ_WINS.find(x => x[0] === EQ.win);
    const n = w ? w[2] : 10;
    return n ? games.slice(Math.max(0, games.length - n)) : games.slice();
  }

  function eqStats(slug, thr) {
    const games = eqWindowGames(slug);
    const qh = [0, 0, 0, 0], qn = [0, 0, 0, 0], qpts = [0, 0, 0, 0], qmin = [0, 0, 0, 0];
    let hits = 0, n = 0;
    games.forEach(g => {
      const a = eqAllState(g, thr);
      if (a !== 'unk') { n++; if (a === 'hit') hits++; }
      for (let i = 0; i < 4; i++) {
        const s = eqQState(g, i, thr);
        if (s !== 'unk') { qn[i]++; if (s === 'hit') qh[i]++; }
        qpts[i] += g.q[i] || 0;
        qmin[i] += g.m[i] || 0;
      }
    });
    const gp = games.length;
    // current streak: consecutive most-recent games hitting all 4 quarters
    let streak = 0;
    for (let k = games.length - 1; k >= 0; k--) {
      if (eqAllState(games[k], thr) === 'hit') streak++; else break;
    }
    return {
      gp, hits, n, pct: n ? hits / n * 100 : null,
      qh, qn, qpct: qn.map((x, i) => x ? qh[i] / x * 100 : null),
      qavg: qpts.map(v => gp ? v / gp : null), qmin: qmin.map(v => gp ? v / gp : null),
      streak, games,
    };
  }

  function eqRows() {
    const d = state.data;
    const rows = [];
    Object.keys(d.players || {}).forEach(slug => {
      const pl = d.players[slug];
      if (EQ.game !== 'all' && pl.game_id !== EQ.game) return;
      if (EQ.q) {
        const hay = (pl.name + ' ' + pl.team + ' ' + (pl.opponent || '')).toLowerCase();
        if (!hay.includes(EQ.q.toLowerCase())) return;
      }
      const has = !!(EQ.data && EQ.data.players && EQ.data.players[slug]);
      const st = has ? eqStats(slug, EQ.thr) : null;
      if (EQ.minGp && (!st || st.gp < EQ.minGp)) return;
      rows.push({ slug, pl, st });
    });
    const key = EQ.sortKey, dir = EQ.sortDir;
    const val = r => {
      if (!r.st) return null;
      if (key === 'all') return r.st.pct;
      if (key === 'streak') return r.st.streak;
      if (key === 'gp') return r.st.gp;
      const m = /^q([1-4])$/.exec(key);
      if (m) return r.st.qpct[+m[1] - 1];
      return r.st.pct;
    };
    rows.sort((a, b) => {
      if (key === 'name') return dir * a.pl.name.localeCompare(b.pl.name);
      const va = val(a), vb = val(b);
      if (va == null && vb == null) return a.pl.name.localeCompare(b.pl.name);
      if (va == null) return 1;
      if (vb == null) return -1;
      if (va !== vb) return dir * (va - vb);
      if (key === 'all' && a.st.hits !== b.st.hits) return b.st.hits - a.st.hits;
      if (a.st.n !== b.st.n) return b.st.n - a.st.n;
      return a.pl.name.localeCompare(b.pl.name);
    });
    return rows;
  }

  function eqRateCls(pct) {
    if (pct == null) return 'na';
    if (pct >= 60) return 'hi';
    if (pct >= 40) return 'mid';
    if (pct >= 20) return 'low';
    return 'zero';
  }
  function eqPctTxt(pct) { return pct == null ? '—' : Math.round(pct) + '%'; }

  function eqSortArrow(k) {
    if (EQ.sortKey !== k) return '';
    return '<span class="nba-eq-arrow">' + (EQ.sortDir < 0 ? '▼' : '▲') + '</span>';
  }

  function eqDetailHtml(r) {
    const st = r.st, pl = r.pl, thr = EQ.thr;
    const games = st.games.slice().reverse(); // newest first
    let rows = '';
    games.forEach(g => {
      const a = eqAllState(g, thr);
      let cells = '';
      for (let i = 0; i < 4; i++) {
        const s = eqQState(g, i, thr);
        const fl = s === 'unk';
        cells += '<td class="nba-eq-qc ' + (s === 'hit' ? 'hit' : (s === 'miss' ? 'miss' : 'unk')) + '">' +
          '<b>' + (fl ? '?' : (g.q[i] || 0)) + '</b><small>' + (g.m[i] ? Number(g.m[i]).toFixed(1) : '0') + 'm</small></td>';
      }
      const dt = fmtDateShort(g.d);
      rows += '<tr><td class="nba-eq-gd">' + esc(dt) + '</td>' +
        '<td class="nba-eq-go">' + (g.ha === 'A' ? '@' : 'vs') + ' ' + esc(g.opp) + '</td>' +
        cells +
        '<td class="nba-eq-gt">' + g.tot + '</td>' +
        '<td class="nba-eq-gb"><span class="nba-eq-badge ' + (a === 'hit' ? 'hit' : (a === 'miss' ? 'miss' : 'unk')) + '">' + (a === 'hit' ? 'HIT' : (a === 'miss' ? 'MISS' : 'N/A')) + '</span></td></tr>';
    });
    const mk = pl.markets && pl.markets.player_points;
    const matchup = (pl.home ? 'vs ' : '@ ') + (pl.opponent || '');
    return '<div class="nba-eq-card" id="nba-eq-card-' + esc(r.slug) + '">' +
      '<div class="nba-eq-card-h">' +
      '<span class="nba-av nba-eq-card-av" style="--ring-col:' + teamColor(pl.team) + '"><img crossorigin="anonymous" src="' + esc(pl.headshot || '') + '" alt="' + esc(pl.name) + '"></span>' +
      '<div class="nba-eq-card-t"><div class="nba-eq-card-name">' + esc(pl.name) + '</div>' +
      '<div class="nba-eq-card-sub">' + esc(pl.team) + ' · ' + esc(pl.position || '') + ' · Tonight ' + esc(matchup) + (mk && mk.line != null ? ' · Pts line ' + mk.line : '') + '</div>' +
      '<div class="nba-eq-card-readout">Score <b>' + thr + '+ PTS</b> in Every Quarter · <b>' + esc(eqWinLabel()) + '</b></div></div>' +
      '<div class="nba-eq-card-rate ' + eqRateCls(st.pct) + '"><b>' + eqPctTxt(st.pct) + '</b><small>' + st.hits + '/' + st.n + ' all 4 Q</small></div>' +
      '<button type="button" class="nba-eq-copy no-capture" data-eq-copy="' + esc(r.slug) + '">⧉ Copy Image</button>' +
      '<button type="button" class="nba-eq-close no-capture" data-eq-close="' + esc(r.slug) + '" aria-label="Close">✕</button>' +
      '</div>' +
      '<div class="nba-eq-card-sum">' +
      [0, 1, 2, 3].map(i => '<span class="nba-eq-qs"><i>Q' + (i + 1) + '</i> <b class="' + eqRateCls(st.qpct[i]) + '">' + eqPctTxt(st.qpct[i]) + '</b> <small>' + st.qh[i] + '/' + st.qn[i] + ' · ' + (st.qavg[i] == null ? '—' : st.qavg[i].toFixed(1)) + ' pts · ' + (st.qmin[i] == null ? '—' : st.qmin[i].toFixed(1)) + ' min</small></span>').join('') +
      '<span class="nba-eq-qs"><i>Streak</i> <b>' + st.streak + '</b> <small>straight all-4 games</small></span>' +
      '</div>' +
      '<div class="nba-eq-gt-wrap"><table class="nba-eq-grid"><thead><tr><th>Date</th><th>Opp</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th><th>Tot</th><th>All 4</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="8" class="nba-eq-none">No 2026-27 games in this window</td></tr>') +
      '</tbody></table></div>' +
      '<div class="nba-eq-card-f">Green = ' + thr + '+ points in that quarter · Red = under ' + thr + ' (0 if he sat that quarter) · small text = minutes · Q1–Q4 only (OT excluded) · Official NBA.com ' + esc((EQ.data && EQ.data.season) || '2026-27') + ' · Zone Sharks</div>' +
      '</div>';
  }

  function eqResultsHtml() {
    if (!EQ.data) {
      return '<div class="nba-empty">' + (EQ.err ? 'Could not load quarter logs: ' + esc(EQ.err) : 'Loading per-quarter game logs…') + '</div>';
    }
    const rows = eqRows();
    const thr = EQ.thr;
    let body = '';
    rows.forEach((r, idx) => {
      const pl = r.pl, st = r.st;
      const open = !!EQ.open[r.slug];
      const matchup = (pl.home ? 'vs ' : '@ ') + (pl.opponent || '');
      let qcells = '';
      for (let i = 0; i < 4; i++) {
        if (!st) { qcells += '<td class="nba-eq-q">—</td>'; continue; }
        qcells += '<td class="nba-eq-q"><b class="' + eqRateCls(st.qpct[i]) + '">' + eqPctTxt(st.qpct[i]) + '</b>' +
          '<small><span>' + (st.qavg[i] == null ? '—' : st.qavg[i].toFixed(1)) + 'p</span><span class="nba-eq-sep"> · </span><span>' + (st.qmin[i] == null ? '—' : st.qmin[i].toFixed(1)) + 'm</span></small></td>';
      }
      body += '<tr class="nba-eq-row' + (open ? ' open' : '') + '" data-eq-row="' + esc(r.slug) + '" tabindex="0">' +
        '<td class="nba-eq-rk">' + (idx + 1) + '</td>' +
        '<td class="nba-eq-pl"><div class="nba-eq-plc">' +
        '<span class="nba-av" style="--ring-col:' + teamColor(pl.team) + '"><img crossorigin="anonymous" src="' + esc(pl.headshot || '') + '" alt="" loading="lazy"></span>' +
        '<span class="nba-eq-pn"><b>' + esc(pl.name) + '</b><small>' + esc(pl.team) + ' · ' + esc(pl.position || '') + ' · ' + esc(matchup) + '</small></span>' +
        '<span class="nba-eq-caret">' + (open ? '▾' : '▸') + '</span></div></td>' +
        '<td class="nba-eq-all">' + (st ? '<b class="' + eqRateCls(st.pct) + '">' + eqPctTxt(st.pct) + '</b><small>' + st.hits + '/' + st.n + (st.gp !== st.n ? ' known' : '') + '</small>' : '—') + '</td>' +
        qcells +
        '<td class="nba-eq-str">' + (st ? (st.streak > 0 ? '<b class="on">' + st.streak + '</b>' : '<b>0</b>') + '<small>' + st.gp + ' GP</small>' : '—') + '</td>' +
        '</tr>';
      if (open && st) {
        body += '<tr class="nba-eq-detail" data-eq-detail="' + esc(r.slug) + '"><td colspan="9">' + eqDetailHtml(r) + '</td></tr>';
      }
    });
    if (!rows.length) body = '<tr><td colspan="9" class="nba-eq-none">No players match these filters</td></tr>';
    return '<div class="nba-eq-count"><b>' + rows.length + '</b> players · Score <b>' + thr + '+</b> in every quarter · <b>' + esc(eqWinLabel()) + '</b> · tap a player for the game-by-game quarter grid</div>' +
      '<div class="nba-eq-tbl-wrap"><table class="nba-eq-tbl"><thead><tr>' +
      '<th class="nba-eq-rk">#</th>' +
      '<th class="nba-eq-pl sortable' + (EQ.sortKey === 'name' ? ' on' : '') + '" data-eq-sort="name">Player</th>' +
      '<th class="nba-eq-all sortable' + (EQ.sortKey === 'all' ? ' on' : '') + '" data-eq-sort="all">All 4 Qtrs' + eqSortArrow('all') + '</th>' +
      [1, 2, 3, 4].map(i => '<th class="nba-eq-q sortable' + (EQ.sortKey === 'q' + i ? ' on' : '') + '" data-eq-sort="q' + i + '">Q' + i + eqSortArrow('q' + i) + '</th>').join('') +
      '<th class="nba-eq-str sortable' + (EQ.sortKey === 'streak' ? ' on' : '') + '" data-eq-sort="streak">Streak' + eqSortArrow('streak') + '</th>' +
      '</tr></thead><tbody>' + body + '</tbody></table></div>';
  }

  function eqSyncControls() {
    const root = rootEl.querySelector('.nba-eq');
    if (!root) return;
    const thr = EQ.thr;
    const sl = root.querySelector('#nba-eq-slider');
    if (sl && Number(sl.value) !== thr) sl.value = String(thr);
    if (sl) sl.style.setProperty('--eq-fill', ((thr - 1) / 9 * 100) + '%');
    const ro = root.querySelector('#nba-eq-readout');
    if (ro) ro.innerHTML = 'Score <b>' + thr + '+ PTS</b> in Every Quarter';
    const big = root.querySelector('#nba-eq-thr');
    if (big) big.textContent = thr + '+';
    root.querySelectorAll('[data-eq-preset]').forEach(b => b.classList.toggle('on', Number(b.dataset.eqPreset) === thr));
    root.querySelectorAll('[data-eq-win]').forEach(b => b.classList.toggle('on', b.dataset.eqWin === EQ.win));
    root.querySelectorAll('[data-eq-min]').forEach(b => b.classList.toggle('on', Number(b.dataset.eqMin) === EQ.minGp));
    const gs = root.querySelector('#nba-eq-game');
    if (gs && gs.value !== EQ.game) gs.value = EQ.game;
  }

  function eqUpdateResults() {
    const box = rootEl.querySelector('#nba-eq-results');
    if (!box) return;
    const oldImgs = Array.from(box.querySelectorAll('img'));
    box.innerHTML = eqResultsHtml();
    keepImages(box, oldImgs);
    eqSyncControls();
  }

  function renderQuarters() {
    if (!EQ.data && !EQ.tried) loadQuarters();
    const d = state.data;
    let gameOpts = '<option value="all">All ' + (d.games || []).length + ' Games</option>';
    (d.games || []).forEach(g => {
      gameOpts += '<option value="' + esc(g.id) + '"' + (EQ.game === g.id ? ' selected' : '') + '>' + esc(g.away) + ' @ ' + esc(g.home) + ' · ' + esc(fmtTipShort(g.tip_et)) + '</option>';
    });
    const gen = EQ.data && EQ.data.generated_at ? String(EQ.data.generated_at).slice(0, 16).replace('T', ' ') : '';
    return '<div class="nba-eq">' +
      '<div class="nba-eq-hero">' +
      '<div class="nba-eq-hero-top"><div><div class="nba-eq-title">Every Quarter</div>' +
      '<div class="nba-eq-sub">How often each player scores the line in <b>all four quarters</b> · official NBA.com per-quarter logs' + (gen ? ' · updated ' + esc(gen) + ' ET' : '') + '</div></div></div>' +
      '<div class="nba-eq-thr-bar">' +
      '<div class="nba-eq-readout" id="nba-eq-readout">Score <b>' + EQ.thr + '+ PTS</b> in Every Quarter</div>' +
      '<div class="nba-eq-slider-row">' +
      '<button type="button" class="nba-eq-step" data-eq-step="-1" aria-label="Lower point line">−</button>' +
      '<div class="nba-eq-thr-big" id="nba-eq-thr">' + EQ.thr + '+</div>' +
      '<input type="range" id="nba-eq-slider" min="1" max="10" step="1" value="' + EQ.thr + '" aria-label="Points in every quarter">' +
      '<button type="button" class="nba-eq-step" data-eq-step="1" aria-label="Raise point line">+</button>' +
      '</div>' +
      '<div class="nba-eq-scale"><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span><span>10</span></div>' +
      '<div class="nba-eq-presets">' + [2, 3, 4, 5].map(n => '<button type="button" class="nba-eq-pill' + (EQ.thr === n ? ' on' : '') + '" data-eq-preset="' + n + '">' + n + '+</button>').join('') + '</div>' +
      '</div>' +
      '<div class="nba-eq-filters">' +
      '<div class="nba-eq-seg" role="group" aria-label="Window">' + EQ_WINS.map(w => '<button type="button" data-eq-win="' + w[0] + '" class="' + (EQ.win === w[0] ? 'on' : '') + '">' + w[1] + '</button>').join('') + '</div>' +
      '<select id="nba-eq-game" class="nba-eq-select" aria-label="Game filter">' + gameOpts + '</select>' +
      '<input type="search" id="nba-eq-search" class="nba-eq-search" placeholder="Search player…" value="' + esc(EQ.q) + '" autocomplete="off">' +
      '<div class="nba-eq-seg nba-eq-min" role="group" aria-label="Minimum games"><span class="nba-eq-lbl">Min GP</span>' + [[0, 'All'], [5, '5+'], [10, '10+']].map(m => '<button type="button" data-eq-min="' + m[0] + '" class="' + (EQ.minGp === m[0] ? 'on' : '') + '">' + m[1] + '</button>').join('') + '</div>' +
      '</div>' +
      '</div>' +
      '<div id="nba-eq-results">' + eqResultsHtml() + '</div>' +
      '</div>';
  }

  function eqSetThr(v) {
    v = Math.max(1, Math.min(10, Math.round(Number(v) || 1)));
    if (v === EQ.thr) { eqSyncControls(); return; }
    EQ.thr = v;
    eqUpdateResults();
  }

  function bindQuarters() {
    const root = rootEl.querySelector('.nba-eq');
    if (!root || root._eqBound) return;
    root._eqBound = true;
    const sl = root.querySelector('#nba-eq-slider');
    if (sl) sl.addEventListener('input', e => eqSetThr(e.target.value));
    const se = root.querySelector('#nba-eq-search');
    if (se) se.addEventListener('input', e => { EQ.q = e.target.value.trim(); eqUpdateResults(); });
    const gs = root.querySelector('#nba-eq-game');
    if (gs) gs.addEventListener('change', e => { EQ.game = e.target.value || 'all'; eqUpdateResults(); });
    eqSyncControls();
  }

  function eqHandleClick(t) {
    if (state.subtab !== 'quarters') return false;
    const step = t.closest('[data-eq-step]');
    if (step) { eqSetThr(EQ.thr + Number(step.dataset.eqStep)); return true; }
    const pre = t.closest('[data-eq-preset]');
    if (pre) { eqSetThr(pre.dataset.eqPreset); return true; }
    const win = t.closest('[data-eq-win]');
    if (win) { EQ.win = win.dataset.eqWin; eqUpdateResults(); return true; }
    const mn = t.closest('[data-eq-min]');
    if (mn) { EQ.minGp = Number(mn.dataset.eqMin) || 0; eqUpdateResults(); return true; }
    const so = t.closest('[data-eq-sort]');
    if (so) {
      const k = so.dataset.eqSort;
      if (EQ.sortKey === k) EQ.sortDir = -EQ.sortDir;
      else { EQ.sortKey = k; EQ.sortDir = k === 'name' ? 1 : -1; }
      eqUpdateResults();
      return true;
    }
    const cp = t.closest('[data-eq-copy]');
    if (cp) {
      const node = rootEl.querySelector('#nba-eq-card-' + CSS.escape(cp.dataset.eqCopy));
      if (node && window.ZS_COPY && window.ZS_COPY.copyImage) {
        window.ZS_COPY.copyImage(node, cp, Math.min(900, Math.max(560, Math.round(node.getBoundingClientRect().width))));
      } else toast('Image export unavailable');
      return true;
    }
    const cl = t.closest('[data-eq-close]');
    if (cl) { delete EQ.open[cl.dataset.eqClose]; eqUpdateResults(); return true; }
    if (t.closest('.nba-eq-detail')) return true;
    const row = t.closest('[data-eq-row]');
    if (row) {
      const s = row.dataset.eqRow;
      if (EQ.open[s]) delete EQ.open[s]; else EQ.open[s] = true;
      eqUpdateResults();
      return true;
    }
    return false;
  }
  // ===================== end ZS34 =====================

  function render() {
    if (!rootEl) return;
    hideTooltip();
    const prevPanel = rootEl.querySelector('.zs-ov-panel');
    prevPanelScroll = prevPanel ? prevPanel.scrollTop : 0;
    const prevChart = rootEl.querySelector('#nba-chart-svg .zs-scrub');
    chartScrollKey = state.view === 'player' ? [state.playerSlug, state.propType, state.window].join('|') : null;
    prevPanelHad = !!prevPanel;
    prevChartScroll = prevChart ? prevChart.scrollLeft : 0;
    const ae = document.activeElement;
    focusKey = prevPanel && ae && prevPanel.contains(ae) ? focusSelectorFor(ae) : null;

    if (!state.loading && !state.err && state.data && state.view === 'player' && state.playerSlug
        && state.data.players[state.playerSlug] && rootEl.querySelector('.zs-ov-panel')) {
      refreshPanelOnly();
      return;
    }
    if (state.loading) {
      rootEl.innerHTML = '<div class="nba-shell"><div class="nba-empty">Loading NBA StatRankings slate...</div></div>';
      return;
    }
    if (state.err) {
      rootEl.innerHTML = '<div class="nba-shell"><div class="nba-empty">Failed to load NBA data: ' + esc(state.err) + '</div></div>';
      return;
    }
    if (!state.data) return;

    const d = state.data;
    const nPlayers = Object.keys(d.players || {}).length;
    const nGames = (d.games || []).length;

    let bodyHtml = '';
    if (state.subtab === 'projections') {
      bodyHtml = '<div id="zs-proj-nba"></div>';
    } else if (state.subtab === 'quarters') {
      bodyHtml = renderQuarters();
    } else if (state.subtab === 'defensive') {
      bodyHtml = renderDefensiveMatchups();
    } else if (state.subtab === 'trends') {
      bodyHtml = renderNbaTrends();
    } else {
      bodyHtml = renderPropsGrid();
    }
    const overlayOpen = state.subtab === 'quarters' ? false : state.subtab !== 'defensive' ? (state.view === 'player' && state.playerSlug) : (state.view === 'player' && state.playerSlug);
    let overlayHtml = '';
    if (overlayOpen) {
      overlayHtml = '<div class="zs-ov" id="nba-ov">' +
        '<div class="zs-ov-backdrop" data-zs-ov-close="1"></div>' +
        '<div class="zs-ov-panel" role="dialog" aria-modal="true" aria-label="Player research" tabindex="-1" data-tab-anim="' + (tabJustChanged ? '1' : '0') + '">' +
        '<button type="button" class="zs-ov-x no-capture" data-zs-ov-close="1" aria-label="Close player research" title="Close (Esc)">✕</button>' +
        renderPlayerResearch() +
        '</div></div>';
    }

    rootEl.innerHTML = '<div class="nba-shell">' +
      '<div class="nba-topbar">' +
      '<div class="nba-subnav">' +
      '<button data-subtab="props" class="' + (state.subtab === 'props' ? 'on' : '') + '">Player Props</button>' +
      '<button data-subtab="defensive" class="' + (state.subtab === 'defensive' ? 'on' : '') + '">Defensive Matchups</button>' +
      '<button data-subtab="projections" class="' + (state.subtab === 'projections' ? 'on' : '') + '">Projections</button>' +
      '<button data-subtab="quarters" class="' + (state.subtab === 'quarters' ? 'on' : '') + '">Every Quarter</button>' +
      '<button data-subtab="trends" class="' + (state.subtab === 'trends' ? 'on' : '') + '">Trends</button>' +
      '</div>' +
      '<div class="nba-slate-meta">' +
      '<span class="nba-pill-meta">Slate: <b>' + esc(d.date || '') + '</b></span>' +
      '<span class="nba-pill-meta"><b>' + nGames + '</b> Games · <b>' + nPlayers + '</b> Players</span>' +
      '<span class="nba-legend">' +
      '<span><i class="nba-dot g"></i>#1–10 Easiest</span>' +
      '<span><i class="nba-dot a"></i>#11–20 Neutral</span>' +
      '<span><i class="nba-dot r"></i>#21–30 Toughest</span>' +
      '</span></div></div>' +
      bodyHtml +
      '<div class="nba-promo-foot">' +
      '<span>Zone Sharks NBA Research · Powered by live StatRankings projections, 3-season game logs &amp; 30-team DvP</span>' +
      '<span>Want full StatRankings access? <a href="https://statrankings.com/checkout?affiliate_slug=wp" target="_blank" rel="noopener">Use code WP for 20% off →</a></span>' +
      '</div>' + overlayHtml + '</div>';

    document.body.classList.toggle('zs-ov-lock', !!overlayOpen);
    bindInteractive();
    if (state.subtab === 'quarters') bindQuarters();
    if (state.subtab === 'trends') bindNbaResearch();
    afterRenderMotion();
    if (window.ZS_PROJ) {
      if (state.subtab === 'projections') window.ZS_PROJ.mount('nba');
      else window.ZS_PROJ.leave('nba');
      window.ZS_PROJ.afterRender('nba');
    }
    if (state.restorePending && state.view !== 'player') setTimeout(restoreGridPosition, 0);
  }

  function bindInteractive() {
    bindShotTips();
    const wowySel = rootEl.querySelector('#nba-wowy-sel');
    if (wowySel && !wowySel._zsBound) { wowySel._zsBound = true; wowySel.addEventListener('change', ev => { state.wowyMate = ev.target.value || null; render(); }); }
    bindSplitSelects(rootEl);
    const gq = rootEl.querySelector('#nba-grid-q');
    if (gq) {
      gq.addEventListener('input', e => {
        state.q = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = rootEl.querySelector('#nba-grid-q');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (_) {} }
      });
    }
    const gsort = rootEl.querySelector('#nba-grid-sort');
    if (gsort) gsort.addEventListener('change', e => {
      const k = e.target.value;
      state.sortKey = k;
      state.sortDir = (k === 'dvp' || k === 'player') ? 1 : -1;
      render();
    });
    const ghit = rootEl.querySelector('#nba-grid-minhit');
    if (ghit) ghit.addEventListener('change', e => { state.minHit = Number(e.target.value) || 0; render(); });
    const godds = rootEl.querySelector('#nba-grid-minodds');
    if (godds) godds.addEventListener('change', e => { state.minOdds = e.target.value; render(); });
    const gbook = rootEl.querySelector('#nba-grid-book');
    if (gbook) gbook.addEventListener('change', e => { state.book = e.target.value; render(); });
    const gdvp = rootEl.querySelector('#nba-dvp-win');
    if (gdvp) {
      gdvp.addEventListener('click', e => e.stopPropagation());
      gdvp.addEventListener('change', e => { e.stopPropagation(); state.dvpWindow = e.target.value; render(); });
    }

    const dgame = rootEl.querySelector('#nba-def-game');
    if (dgame) dgame.addEventListener('change', e => { state.defGame = e.target.value; render(); });
    const dranks = rootEl.querySelector('#nba-def-ranks');
    if (dranks) dranks.addEventListener('change', e => { state.defShowRanks = e.target.checked; render(); });
    const dlines = rootEl.querySelector('#nba-def-lines');
    if (dlines) dlines.addEventListener('change', e => { state.defOnlyLines = e.target.checked; render(); });

    const rq = rootEl.querySelector('#nba-rail-q');
    if (rq) {
      rq.addEventListener('input', e => {
        state.railQuery = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = rootEl.querySelector('#nba-rail-q');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (_) {} }
      });
    }

    // Bar chart hover/tap tooltips (replaced by the drag/hover scrubber when present)
    const svgWrap = rootEl.querySelector('#nba-chart-svg');
    if (svgWrap && !svgWrap.querySelector('.zs-scrub') && state.view === 'player' && state.playerSlug) {
      const pl = state.data.players[state.playerSlug];
      const filteredLog = applyMateFilter(applyQuickFilters(getLog(pl.slug), state.filters), pl);
      const winGames = getWindowGames(filteredLog, pl.opponent, state.window);
      const f = state.fieldIdx;
      const tt = ensureTooltip();

      svgWrap.querySelectorAll('.nba-bar-g').forEach(gEl => {
        const showTT = ev => {
          const idx = Number(gEl.dataset.gidx);
          const g = winGames[idx];
          if (!g) return;
          const resStr = (g[f.win] ? 'W' : 'L') + ' ' + g[f.team_score] + '-' + g[f.opp_score];
          const closeIdx = f['close_' + state.propType];
          const closeVal = closeIdx != null ? g[closeIdx] : null;
          tt.innerHTML = '<div class="nba-tt-head"><span>' + esc((g[f.home] ? 'vs ' : '@ ') + g[f.opp]) + ' · ' + esc(g[f.date]) + '</span><span>' + esc(resStr) + '</span></div>' +
            '<div class="nba-tt-sub">' + fmtNum(g[f.minutes]) + ' MIN' + (closeVal != null ? ' · Close ' + closeVal : '') + '</div>' +
            '<div class="nba-tt-grid">' +
            '<div>PTS<b>' + (g[f.player_points] ?? '—') + '</b></div>' +
            '<div>REB<b>' + (g[f.player_rebounds] ?? '—') + '</b></div>' +
            '<div>AST<b>' + (g[f.player_assists] ?? '—') + '</b></div>' +
            '<div>3PM<b>' + (g[f.player_threes] ?? '—') + '</b></div>' +
            '<div>STL<b>' + (g[f.player_steals] ?? '—') + '</b></div>' +
            '<div>BLK<b>' + (g[f.player_blocks] ?? '—') + '</b></div>' +
            '<div>TOV<b>' + (g[f.player_turnovers] ?? '—') + '</b></div>' +
            '<div>PRA<b>' + (g[f.player_points_rebounds_assists] ?? '—') + '</b></div>' +
            '</div>' +
            ((g[f.opp] === pl.opponent && notableOutsForGame(pl, g).length) ? '<div class="nba-tt-sub">Out: ' + esc(outsLabel(notableOutsForGame(pl, g))) + '</div>' : '');
          tt.classList.add('on');
          const cx = ev.clientX || (ev.touches && ev.touches[0] && ev.touches[0].clientX) || 120;
          const cy = ev.clientY || (ev.touches && ev.touches[0] && ev.touches[0].clientY) || 120;
          tt.style.left = Math.min(window.innerWidth - 220, Math.max(10, cx + 14)) + 'px';
          tt.style.top = Math.max(10, cy - 125) + 'px';
        };
        gEl.addEventListener('mouseenter', showTT);
        gEl.addEventListener('mousemove', showTT);
        gEl.addEventListener('mouseleave', hideTooltip);
        gEl.addEventListener('click', showTT);
      });
    }
  }

  function bindPanelInteractive() {
    bindShotTips();
    const wowySel = rootEl.querySelector('#nba-wowy-sel');
    if (wowySel && !wowySel._zsBound) { wowySel._zsBound = true; wowySel.addEventListener('change', ev => { state.wowyMate = ev.target.value || null; render(); }); }
    bindSplitSelects(rootEl);
    const rq = rootEl.querySelector('#nba-rail-q');
    if (rq) {
      rq.addEventListener('input', e => {
        state.railQuery = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = rootEl.querySelector('#nba-rail-q');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (_) {} }
      });
    }

    // Bar chart hover/tap tooltips (replaced by the drag/hover scrubber when present)
    const svgWrap = rootEl.querySelector('#nba-chart-svg');
    if (svgWrap && !svgWrap.querySelector('.zs-scrub') && state.view === 'player' && state.playerSlug) {
      const pl = state.data.players[state.playerSlug];
      const filteredLog = applyMateFilter(applyQuickFilters(getLog(pl.slug), state.filters), pl);
      const winGames = getWindowGames(filteredLog, pl.opponent, state.window);
      const f = state.fieldIdx;
      const tt = ensureTooltip();

      svgWrap.querySelectorAll('.nba-bar-g').forEach(gEl => {
        const showTT = ev => {
          const idx = Number(gEl.dataset.gidx);
          const g = winGames[idx];
          if (!g) return;
          const resStr = (g[f.win] ? 'W' : 'L') + ' ' + g[f.team_score] + '-' + g[f.opp_score];
          const closeIdx = f['close_' + state.propType];
          const closeVal = closeIdx != null ? g[closeIdx] : null;
          tt.innerHTML = '<div class="nba-tt-head"><span>' + esc((g[f.home] ? 'vs ' : '@ ') + g[f.opp]) + ' · ' + esc(g[f.date]) + '</span><span>' + esc(resStr) + '</span></div>' +
            '<div class="nba-tt-sub">' + fmtNum(g[f.minutes]) + ' MIN' + (closeVal != null ? ' · Close ' + closeVal : '') + '</div>' +
            '<div class="nba-tt-grid">' +
            '<div>PTS<b>' + (g[f.player_points] ?? '—') + '</b></div>' +
            '<div>REB<b>' + (g[f.player_rebounds] ?? '—') + '</b></div>' +
            '<div>AST<b>' + (g[f.player_assists] ?? '—') + '</b></div>' +
            '<div>3PM<b>' + (g[f.player_threes] ?? '—') + '</b></div>' +
            '<div>STL<b>' + (g[f.player_steals] ?? '—') + '</b></div>' +
            '<div>BLK<b>' + (g[f.player_blocks] ?? '—') + '</b></div>' +
            '<div>TOV<b>' + (g[f.player_turnovers] ?? '—') + '</b></div>' +
            '<div>PRA<b>' + (g[f.player_points_rebounds_assists] ?? '—') + '</b></div>' +
            '</div>' +
            ((g[f.opp] === pl.opponent && notableOutsForGame(pl, g).length) ? '<div class="nba-tt-sub">Out: ' + esc(outsLabel(notableOutsForGame(pl, g))) + '</div>' : '');
          tt.classList.add('on');
          const cx = ev.clientX || (ev.touches && ev.touches[0] && ev.touches[0].clientX) || 120;
          const cy = ev.clientY || (ev.touches && ev.touches[0] && ev.touches[0].clientY) || 120;
          tt.style.left = Math.min(window.innerWidth - 220, Math.max(10, cx + 14)) + 'px';
          tt.style.top = Math.max(10, cy - 125) + 'px';
        };
        gEl.addEventListener('mouseenter', showTT);
        gEl.addEventListener('mousemove', showTT);
        gEl.addEventListener('mouseleave', hideTooltip);
        gEl.addEventListener('click', showTT);
      });
    }
  }


  function handleClick(e) {
    const t = e.target;

    // Subtab switch
    if (eqHandleClick(t)) return;

    // Subtab switch
    const subBtn = t.closest('[data-subtab]');
    if (subBtn) {
      state.subtab = subBtn.dataset.subtab;
      if (state.subtab === 'props' || state.subtab === 'projections' || state.subtab === 'quarters' || state.subtab === 'trends') state.view = 'grid';
      updateHash();
      render();
      return;
    }

    // ZS28 side tabs and range switches
    const szModeBtn = t.closest('[data-sz-mode]');
    if (szModeBtn) { const m = szModeBtn.dataset.szMode; state.szMode = (m === 'vol' || m === 'def') ? m : 'fg'; render(); return; }
    const trkWinBtn = t.closest('[data-trk-win]');
    if (trkWinBtn) { TRK.win = trkWinBtn.dataset.trkWin; render(); return; }
    const trkShotsBtn = t.closest('[data-trk-shots]');
    if (trkShotsBtn) { TRK.shots = trkShotsBtn.dataset.trkShots; render(); return; }
    const oppWinBtn = t.closest('[data-opp-win]');
    if (oppWinBtn) { TRK.oppWin = oppWinBtn.dataset.oppWin; render(); return; }
    if (t.closest('[data-opp-jump]')) {
      state.sideTab = 'opportunity';
      render();
      const card = rootEl.querySelector('.nba-trk-opp');
      if (card && card.scrollIntoView) { try { card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) { card.scrollIntoView(); } }
      return;
    }
    const reefWinBtn = t.closest('[data-reef-win]');
    if (reefWinBtn) { state.reefWindow = reefWinBtn.dataset.reefWin; render(); return; }
    const reefLocBtn = t.closest('[data-reef-loc]');
    if (reefLocBtn) { state.reefLoc = reefLocBtn.dataset.reefLoc; render(); return; }
    const rdefViewBtn = t.closest('[data-rdef-view]');
    if (rdefViewBtn) { RDEF.view = rdefViewBtn.dataset.rdefView === 'ranks' ? 'ranks' : 'log'; render(); return; }
    const rdefWinBtn = t.closest('[data-rdef-win]');
    if (rdefWinBtn) { RDEF.win = rdefWinBtn.dataset.rdefWin; render(); return; }
    const rdefLocBtn = t.closest('[data-rdef-loc]');
    if (rdefLocBtn) { RDEF.loc = rdefLocBtn.dataset.rdefLoc; render(); return; }
    const reefDvpBtn = t.closest('[data-reef-dvp]');
    if (reefDvpBtn) { state.reefDefSplit = reefDvpBtn.dataset.reefDvp; render(); return; }
    const sideTabBtn = t.closest('[data-nba-side-tab]');
    if (sideTabBtn) {
      state.sideTab = sideTabBtn.dataset.nbaSideTab;
      render();
      const on = rootEl.querySelector('.nba-side-tabs button.on');
      if (on && on.scrollIntoView) { try { on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {} }
      return;
    }
    const minWinBtn = t.closest('[data-min-win]');
    if (minWinBtn) { state.minWin = minWinBtn.dataset.minWin; render(); return; }
    const qsWinBtn = t.closest('[data-qs-win]');
    if (qsWinBtn) { state.qsWin = qsWinBtn.dataset.qsWin; render(); return; }

    // Back to Props Grid
    if (t.closest('#nba-back-props') || t.closest('[data-zs-ov-close]')) {
      closeOverlay();
      return;
    }

    // Game strip pill
    const dgpill = t.closest('[data-def-game-pill]');
    if (dgpill) {
      state.defGame = dgpill.dataset.defGamePill;
      render();
      return;
    }

    const gpill = t.closest('[data-game-pill]');
    if (gpill) {
      state.gameId = gpill.dataset.gamePill;
      render();
      return;
    }

    // Stat category pill
    const cpill = t.closest('[data-cat-pill]');
    if (cpill) {
      state.category = cpill.dataset.catPill;
      render();
      return;
    }

    // Grid reset
    if (t.closest('#nba-grid-reset')) {
      state.q = '';
      state.category = 'core';
      state.gameId = 'all';
      state.minHit = 0;
      state.hrQuick = 'all';
      state.favOnly = false;
      state.minOdds = 'any';
      state.book = 'all';
      render();
      return;
    }

    // Grid Over / Under
    const gside = t.closest('[data-grid-side]');
    if (gside) {
      state.side = gside.dataset.gridSide;
      render();
      return;
    }

    const sdir = t.closest('#nba-grid-sortdir');
    if (sdir) { state.sortDir *= -1; render(); return; }
    const hrq = t.closest('[data-hr-quick]');
    if (hrq) { state.hrQuick = hrq.dataset.hrQuick; render(); return; }

    // Grid sort
    const sortTh = t.closest('[data-sort]');
    if (sortTh && !t.closest('select')) {
      const k = sortTh.dataset.sort;
      if (state.sortKey === k) state.sortDir *= -1;
      else { state.sortKey = k; state.sortDir = (k === 'dvp' || k === 'player') ? 1 : -1; }
      render();
      return;
    }

    // Favorites
    const favBtn = t.closest('[data-fav]');
    if (favBtn) {
      e.preventDefault();
      e.stopPropagation();
      const on = toggleFav(favBtn.dataset.fav);
      const id = favBtn.dataset.fav;
      rootEl.querySelectorAll('[data-fav]').forEach(b => {
        if (b.dataset.fav !== id) return;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
        b.title = on ? 'Remove from Favorites' : 'Add to Favorites';
        b.innerHTML = heartSVG(on);
      });
      const ff = rootEl.querySelector('#nba-fav-filter');
      if (ff) ff.innerHTML = heartSVG(state.favOnly) + ' Favorites <span>' + favs().size + '</span>';
      if (state.favOnly && !on) render();
      return;
    }
    if (t.closest('#nba-fav-filter')) { state.favOnly = !state.favOnly; render(); return; }
    if (t.closest('#nba-alt-switch')) { state.showAlt = !state.showAlt; render(); return; }
    if (handleSplitClick(t)) return;

    // Open Player Research from row
    const openRow = t.closest('[data-open-player]');
    if (openRow) {
      const slug = openRow.dataset.openPlayer;
      const prop = openRow.dataset.openProp;
      const ln = openRow.dataset.openLine != null ? Number(openRow.dataset.openLine) : null;
      openPlayer(slug, prop, state.side, ln);
      return;
    }

    // Defensive controls
    const drange = t.closest('[data-def-range]');
    if (drange) { state.defRange = drange.dataset.defRange; render(); return; }
    const dpos = t.closest('[data-def-pos]');
    if (dpos) { state.defPos = dpos.dataset.defPos; render(); return; }
    const dstat = t.closest('[data-def-stat]');
    if (dstat) {
      const k = dstat.dataset.defStat;
      if (state.defStat === k) state.defDir *= -1;
      else { state.defStat = k; state.defDir = 1; }
      render();
      return;
    }

    // Rail & Modal
    if (t.closest('#nba-rail-open')) { state.railModal = true; state.railQuery = ''; render(); return; }
    if (t.id === 'nba-rail-modal-bg') { state.railModal = false; render(); return; }
    const railItem = t.closest('[data-rail-slug]');
    if (railItem) { openPlayer(railItem.dataset.railSlug, state.propType, state.pSide, null); return; }

    // Player Over / Under
    const pside = t.closest('[data-player-side]');
    if (pside) { state.pSide = pside.dataset.playerSide; updateHash(); render(); return; }

    // Hit-Rate Summary Strip window click
    const wtab = t.closest('[data-win-tab]');
    if (wtab) { state.window = wtab.dataset.winTab; tabJustChanged = true; render(); return; }

    // Line stepper
    if (t.closest('#nba-line-dec') || t.closest('#nba-line-inc')) {
      const dir = t.closest('#nba-line-inc') ? 1 : -1;
      const cur = state.activeLine != null ? Number(state.activeLine) : 0.5;
      const step = (cur < 6 || ['player_threes', 'player_steals', 'player_blocks', 'player_turnovers', 'player_blocks_steals'].includes(state.propType)) ? 0.5 : 1;
      state.activeLine = Math.max(0.5, Math.round((cur + dir * step) * 10) / 10);
      updateHash();
      render();
      return;
    }

    // Alt-line tile
    const alt = t.closest('[data-alt-line]');
    if (alt) {
      state.activeLine = Number(alt.dataset.altLine);
      updateHash();
      render();
      return;
    }

    // Chart overlay toggles
    if (t.closest('#nba-tog-avg')) { state.showAvg = !state.showAvg; render(); return; }
    if (t.closest('#nba-tog-dvp')) { state.showDvp = !state.showDvp; render(); return; }
    const ovlBtn = t.closest('[data-nba-ovl]');
    if (ovlBtn) { state.chartOverlay = ovlBtn.dataset.nbaOvl || null; render(); return; }

    // Quick filter chips
    const qchip = t.closest('[data-qchip]');
    if (qchip) {
      const id = qchip.dataset.qchip;
      if (id === 'similar') {
        state.similarOnly = !state.similarOnly;
        render();
        return;
      }
      if (id === 'reset') {
        state.similarOnly = false;
        state.filters = { venue: null, rest: null, result: null, min25: false, s26Only: false };
      } else if (id.startsWith('venue:')) {
        const v = id.split(':')[1];
        state.filters.venue = state.filters.venue === v ? null : v;
      } else if (id.startsWith('rest:')) {
        const v = id.split(':')[1];
        state.filters.rest = state.filters.rest === v ? null : v;
      } else if (id.startsWith('result:')) {
        const v = id.split(':')[1];
        state.filters.result = state.filters.result === v ? null : v;
      } else if (id === 'min25') {
        state.filters.min25 = !state.filters.min25;
      } else if (id === 's26Only') {
        state.filters.s26Only = !state.filters.s26Only;
      }
      render();
      return;
    }

    // Market switcher pill
    const spill = t.closest('[data-stat-pill]');
    if (spill) {
      const mKey = spill.dataset.statPill;
      const pl = state.data.players[state.playerSlug];
      state.propType = mKey;
      state.activeLine = (pl && pl.markets[mKey]) ? Number(pl.markets[mKey].line) : 0.5;
      if (isYesNoMarket(mKey)) state.activeLine = 0.5;
      updateHash();
      render();
      return;
    }

    // Side panel DvP window / position / Game Log card tab
    const sdvpW = t.closest('[data-sdvp-win]');
    if (sdvpW) { state.sideDvpWin = sdvpW.dataset.sdvpWin; render(); return; }
    const sdvpP = t.closest('[data-sdvp-pos]');
    if (sdvpP) { state.sideDvpPos = sdvpP.dataset.sdvpPos; render(); return; }
    const lctab = t.closest('[data-logcard-tab]');
    if (lctab) { state.logCardTab = lctab.dataset.logcardTab; render(); return; }

    // Share Link
    if (t.closest('#nba-share-link')) {
      updateHash();
      const url = location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => toast('Link copied! Share it anywhere.')).catch(() => toast(url));
      } else {
        toast(url);
      }
      return;
    }

    // Copy Image
    const copyBtn = t.closest('#nba-copy-img');
    if (copyBtn) {
      finishAnimations();
      const node = rootEl.querySelector('#nba-export-root');
      if (node && window.ZS_COPY && window.ZS_COPY.copyImage) {
        window.ZS_COPY.copyImage(node, copyBtn, Math.min(1180, Math.max(780, Math.round(node.getBoundingClientRect().width))));
      } else {
        toast('Image export unavailable');
      }
      return;
    }
  }

  function init() {
    rootEl = document.getElementById('panel-nba');
    if (!rootEl) return;
    rootEl.addEventListener('click', handleClick);
  }

  window.ZS_NBA = {
    hasPlayer(slug) { return !!(state.data && state.data.players && state.data.players[slug]); },
    currentPlayer() {
      if (state.view !== 'player' || !state.playerSlug) return null;
      return { slug: state.playerSlug, market: state.propType, line: state.activeLine };
    },
    openFromProjections(slug, market, line, side) {
      if (!state.data || !state.data.players[slug]) return;
      projReturn = true;
      const pl = state.data.players[slug];
      openPlayer(slug, market && pl.markets[market] ? market : null, side === 'u' ? 'u' : 'o', line != null && isFinite(line) ? line : null);
    },
    slateDate() { return (state.data && state.data.date) || '2026-12-21'; },
    onShow(subHash) {
      if (!rootEl) init();
      if (!state.data) {
        state._pendingHash = subHash || '';
        loadData();
      } else {
        if (subHash != null) parseSubHash(subHash);
        render();
      }
    },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // ZS26: phones lay the game chart out to the card width, so redraw it when that width changes (rotation).
  (function(){
    let lastW = window.innerWidth, tmr = 0;
    window.addEventListener('resize', function(){
      const w = window.innerWidth;
      if (w === lastW) return;
      lastW = w;
      clearTimeout(tmr);
      tmr = setTimeout(function(){
        try {
          const sc = document.querySelector('#nba-chart-svg .zs-scrub');
          if (sc && sc.offsetParent) { const svg = sc.querySelector('svg'); const fitted = svg && Math.abs(svg.viewBox.baseVal.width - sc.clientWidth) < 2; if (w <= 760 || fitted) render(); }
        } catch(e){}
      }, 150);
    });
  })();


  // ===================== ZS46: click any game bar -> Game Log / Box Score modal =====================
  const ZGL = { open: false, slug: null, g: null, from: null, q: null, qP: null, qErr: null };

  function zglName(slug) {
    const lp = state.data && state.data.log_players && state.data.log_players[slug];
    const p = state.data && state.data.players && state.data.players[slug];
    return (p && p.name) || (lp && lp.name) || slug;
  }
  function zglTeam(t) { return (state.data && state.data.teams && state.data.teams[t]) || {}; }
  function zglLogo(t) { const x = zglTeam(t); return x.logo || ''; }
  function zglTeamName(t) { const x = zglTeam(t); return x.name || t || ''; }
  function zglNum(v) {
    if (v == null || v === '' || isNaN(Number(v))) return '—';
    const n = Number(v);
    return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
  }
  function zglLongDate(d) {
    const dt = new Date(String(d) + 'T12:00:00');
    if (isNaN(dt)) return d || '';
    return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }
  function zglSeasonLbl(g, f) {
    const s = Number(g[f.season]);
    const lbl = isNaN(s) ? '' : s + '-' + String(s + 1).slice(2);
    const st = g[f.season_type];
    return lbl + (st && st !== 'REG' ? ' · ' + (st === 'POST' ? 'Playoffs' : st === 'PLAYIN' || st === 'PI' ? 'Play-In' : st) : '');
  }
  function zglLoadQuarters() {
    if (ZGL.q || ZGL.qP) return ZGL.qP || Promise.resolve(ZGL.q);
    ZGL.qP = fetch('./nba_quarters.json?t=' + Math.floor(Date.now() / 60000))
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(d => { ZGL.q = (typeof EQ !== 'undefined' && EQ.data) ? EQ.data : d; if (typeof EQ !== 'undefined' && !EQ.data) EQ.data = d; return ZGL.q; })
      .catch(e => { ZGL.qP = null; ZGL.qErr = e.message || String(e); return null; });
    return ZGL.qP;
  }
  function zglQuarterFor(slug, date) {
    const q = ZGL.q || (typeof EQ !== 'undefined' && EQ.data) || null;
    if (!q || !q.players || !q.players[slug]) return null;
    return (q.players[slug].games || []).find(x => x.d === date) || null;
  }
  function zglTeammates(team, date, opp) {
    const f = state.fieldIdx;
    const logs = (state.data && state.data.logs) || {};
    const out = [];
    Object.keys(logs).forEach(slug => {
      const row = (logs[slug] || []).find(g => g[f.team] === team && g[f.date] === date && (!opp || g[f.opp] === opp));
      if (row) out.push({ slug, g: row });
    });
    out.sort((a, b) => (Number(b.g[f.minutes]) || 0) - (Number(a.g[f.minutes]) || 0) || zglName(a.slug).localeCompare(zglName(b.slug)));
    return out;
  }
  function zglStat(lbl, v, hi) {
    return '<div class="zsgl-cell' + (hi ? ' hi' : '') + '"><span class="zsgl-k">' + esc(lbl) + '</span><span class="zsgl-v">' + esc(zglNum(v)) + '</span></div>';
  }
  function zglHtml() {
    const f = state.fieldIdx;
    const slug = ZGL.slug, g = ZGL.g;
    if (!g) return '<div class="wxb-loading">No game log found for this game.</div>';
    const team = g[f.team], opp = g[f.opp], home = !!g[f.home];
    const ts = g[f.team_score], os = g[f.opp_score];
    const win = g[f.win] === 1 ? 'W' : g[f.win] === 0 ? 'L' : '';
    const away = home ? opp : team, homeT = home ? team : opp;
    const awayS = home ? os : ts, homeS = home ? ts : os;
    const aL = zglLogo(away), hL = zglLogo(homeT);
    const pl = (state.data.players && state.data.players[slug]) || {};
    const lp = (state.data.log_players && state.data.log_players[slug]) || {};
    const hs = pl.headshot || '';
    const name = zglName(slug);
    const stats = [
      ['MIN', g[f.minutes]], ['PTS', g[f.player_points]], ['REB', g[f.player_rebounds]], ['AST', g[f.player_assists]],
      ['3PM', g[f.player_threes]], ['STL', g[f.player_steals]], ['BLK', g[f.player_blocks]], ['TO', g[f.player_turnovers]],
      ['STL+BLK', g[f.player_blocks_steals]],
    ].filter(x => f[ {MIN:'minutes',PTS:'player_points',REB:'player_rebounds',AST:'player_assists','3PM':'player_threes',STL:'player_steals',BLK:'player_blocks',TO:'player_turnovers','STL+BLK':'player_blocks_steals'}[x[0]] ] != null);
    const combos = [['PRA', 'player_points_rebounds_assists'], ['P+R', 'player_points_rebounds'], ['P+A', 'player_points_assists'], ['R+A', 'player_rebounds_assists']]
      .filter(x => f[x[1]] != null).map(x => [x[0], g[f[x[1]]]]);
    const qg = zglQuarterFor(slug, g[f.date]);
    let qHtml = '';
    if (qg && Array.isArray(qg.q)) {
      qHtml = '<div class="wxb-tbl-block zsgl-grp"><div class="wxb-tbl-title">Quarter Splits <small>NBA.com</small></div>' +
        '<table class="wxb-tbl zsgl-qtbl"><thead><tr><th></th><th class="num">Q1</th><th class="num">Q2</th><th class="num">Q3</th><th class="num">Q4</th><th class="num">Total</th></tr></thead><tbody>' +
        '<tr class="cur"><td class="wxb-nm">PTS</td>' + qg.q.slice(0, 4).map(v => '<td class="num">' + esc(zglNum(v)) + '</td>').join('') + '<td class="num hi">' + esc(zglNum(qg.tot)) + '</td></tr>' +
        (Array.isArray(qg.m) ? '<tr><td class="wxb-nm">MIN</td>' + qg.m.slice(0, 4).map(v => '<td class="num">' + esc(zglNum(v)) + '</td>').join('') + '<td class="num">' + esc(zglNum(qg.m.slice(0, 4).reduce((a, b) => a + (Number(b) || 0), 0))) + '</td></tr>' : '') +
        '</tbody></table></div>';
    }
    const mates = zglTeammates(team, g[f.date], opp);
    const cols = [['MIN', 'minutes'], ['PTS', 'player_points'], ['REB', 'player_rebounds'], ['AST', 'player_assists'], ['3PM', 'player_threes'], ['STL', 'player_steals'], ['BLK', 'player_blocks'], ['TO', 'player_turnovers'], ['PRA', 'player_points_rebounds_assists']].filter(c => f[c[1]] != null);
    const mateRows = mates.map(m => {
      const cur = m.slug === slug;
      const mp = (state.data.players && state.data.players[m.slug]) || {};
      return '<tr' + (cur ? ' class="cur"' : '') + '><td class="wxb-nm' + (cur ? ' cur' : '') + '"><span class="wxb-name-txt">' + esc(zglName(m.slug)) + '</span>' + (cur ? '<span class="wxb-cur-tag">Selected</span>' : '') + '</td>' +
        '<td>' + (mp.position ? '<span class="wxb-pos">' + esc(mp.position) + '</span>' : '<span class="wxb-pos">—</span>') + '</td>' +
        cols.map(c => '<td class="num' + (c[0] === 'PTS' ? ' hi' : '') + '">' + esc(zglNum(m.g[f[c[1]]])) + '</td>').join('') + '</tr>';
    }).join('');
    const restTxt = g[f.rest_days] == null ? '' : (g[f.rest_days] === 0 ? 'Back-to-back' : g[f.rest_days] < 0 ? '' : g[f.rest_days] + ' day' + (g[f.rest_days] === 1 ? '' : 's') + ' rest');
    return '<div class="wxb-head">' +
        '<div class="wxb-kicker">📋 Game Log · Box Score · ' + esc(zglSeasonLbl(g, f)) + '</div>' +
        '<div class="wxb-score">' +
          '<span class="wxb-sc-team">' + (aL ? '<img src="' + esc(aL) + '" alt="">' : '') + '<b>' + esc(away) + '</b> <span class="wxb-sc-n' + (Number(awayS) > Number(homeS) ? ' won' : '') + '">' + esc(awayS == null ? '—' : awayS) + '</span></span>' +
          '<span class="wxb-sc-at">@</span>' +
          '<span class="wxb-sc-team"><span class="wxb-sc-n' + (Number(homeS) > Number(awayS) ? ' won' : '') + '">' + esc(homeS == null ? '—' : homeS) + '</span> <b>' + esc(homeT) + '</b>' + (hL ? '<img src="' + esc(hL) + '" alt="">' : '') + '</span>' +
        '</div>' +
        '<div class="wxb-sub">' + esc(zglLongDate(g[f.date])) + ' · ' + esc(zglTeamName(team)) + ' ' + (home ? 'vs' : '@') + ' ' + esc(zglTeamName(opp)) + (win ? ' · <b class="zsgl-res ' + win.toLowerCase() + '">' + (win === 'W' ? 'Win' : 'Loss') + '</b>' : '') + (restTxt ? ' · ' + esc(restTxt) : '') + '</div>' +
        '<div class="wxb-sel-note">Viewing from <b>' + esc(name) + '</b>’s game log · highlighted in teal</div>' +
      '</div>' +
      '<section class="wxb-team zsgl-player">' +
        '<div class="wxb-team-head">' + (hs ? '<img class="zsgl-hs" src="' + esc(hs) + '" alt="" onerror="this.style.visibility=\'hidden\'">' : (zglLogo(team) ? '<img src="' + esc(zglLogo(team)) + '" alt="">' : '')) +
          '<div class="wxb-team-id"><div class="wxb-team-name">' + esc(name) + ' <span class="wxb-cur-tag zsgl-tag">Selected</span></div><div class="wxb-team-sub">' + esc(pl.position || '') + (pl.position ? ' · ' : '') + esc(team) + ' · ' + (home ? 'Home' : 'Away') + '</div></div>' +
          '<div class="wxb-team-score won">' + esc(zglNum(g[f.player_points])) + '<small> PTS</small></div></div>' +
        '<div class="wxb-tbl-block zsgl-grp"><div class="wxb-tbl-title">Box Score Line</div><div class="zsgl-grid">' + stats.map(x => zglStat(x[0], x[1], x[0] === 'PTS')).join('') + '</div></div>' +
        (combos.length ? '<div class="wxb-tbl-block zsgl-grp"><div class="wxb-tbl-title">Combos</div><div class="zsgl-grid">' + combos.map(x => zglStat(x[0], x[1])).join('') + '</div></div>' : '') +
        qHtml +
      '</section>' +
      '<section class="wxb-team zsgl-mates">' +
        '<div class="wxb-team-head">' + (zglLogo(team) ? '<img src="' + esc(zglLogo(team)) + '" alt="">' : '') +
          '<div class="wxb-team-id"><div class="wxb-team-name">' + esc(zglTeamName(team)) + ' · players in this game</div><div class="wxb-team-sub">' + mates.length + ' player' + (mates.length === 1 ? '' : 's') + ' with game logs in Zone Sharks data</div></div>' +
          '<div class="wxb-team-score' + (win === 'W' ? ' won' : '') + '">' + esc(ts == null ? '—' : ts) + '</div></div>' +
        '<div class="wxb-tbl-block zsgl-scroll"><table class="wxb-tbl"><thead><tr><th class="wxb-nm">Player</th><th>Pos</th>' + cols.map(c => '<th class="num">' + c[0] + '</th>').join('') + '</tr></thead><tbody>' +
          (mateRows || '<tr><td class="wxb-none" colspan="' + (cols.length + 2) + '">None recorded</td></tr>') + '</tbody></table></div>' +
      '</section>' +
      '<div class="wxb-foot">Box score lines: StatRankings NBA game logs' + (qg ? ' · Quarter splits: NBA.com' : '') + '. Shows every ' + esc(team) + ' player tracked in the Zone Sharks data who played on ' + esc(g[f.date]) + '.</div>';
  }
  function zglRender() {
    const body = document.getElementById('nbab-content');
    if (!body) return;
    const keep = body.scrollTop;
    body.innerHTML = zglHtml();
    body.scrollTop = keep;
  }
  function zglOpen(slug, g) {
    if (!slug || !g) return;
    ZGL.open = true; ZGL.slug = slug; ZGL.g = g; ZGL.from = document.activeElement;
    let back = document.getElementById('nbab-back');
    if (!back) {
      back = document.createElement('div');
      back.id = 'nbab-back';
      back.className = 'wxb-back nbab-back no-capture';
      back.innerHTML = '<div class="wxb-panel" id="nbab-panel" role="dialog" aria-modal="true" aria-label="Game log and box score" tabindex="-1">' +
        '<button type="button" class="wxb-close" id="nbab-close" aria-label="Close box score">✕</button>' +
        '<div class="wxb-content" id="nbab-content"></div></div>';
      document.body.appendChild(back);
      back.addEventListener('click', ev => { if (ev.target === back) zglClose(); });
      back.querySelector('#nbab-close').addEventListener('click', () => zglClose());
    }
    back.hidden = false;
    document.documentElement.classList.add('wxb-lock');
    zglRender();
    const panel = back.querySelector('#nbab-panel');
    try { panel.focus({ preventScroll: true }); } catch (e) { panel.focus(); }
    if (!zglQuarterFor(slug, g[state.fieldIdx.date]) && !ZGL.q) {
      zglLoadQuarters().then(() => { if (ZGL.open && ZGL.g === g) zglRender(); });
    }
  }
  function zglClose(skipFocus) {
    const back = document.getElementById('nbab-back');
    if (!back || back.hidden) return;
    back.hidden = true;
    ZGL.open = false;
    document.documentElement.classList.remove('wxb-lock');
    if (!skipFocus && ZGL.from && ZGL.from.focus) { try { ZGL.from.focus({ preventScroll: true }); } catch (e) {} }
  }
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && ZGL.open) { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); zglClose(); }
  }, true);
  window.addEventListener('hashchange', () => { if (ZGL.open && state.view !== 'player') zglClose(true); });
  (function zglBind() {
    let downX = 0, downY = 0, moved = false, isDown = false;
    const barOf = ev => {
      const t = ev.target;
      if (!t || !t.closest) return null;
      const direct = t.closest('#nba-chart-svg .nba-bar-g');
      if (direct) return direct;
      const svg = t.closest('#nba-chart-svg svg');
      if (!svg || typeof ev.clientX !== 'number') return null;
      const u = document.elementFromPoint(ev.clientX, ev.clientY);
      const hit = u && u.closest ? u.closest('#nba-chart-svg .nba-bar-g') : null;
      if (hit) return hit;
      // Very dense phone charts: the tap can land in a hairline gap between slots. Use the nearest column by x.
      let best = null, bd = Infinity;
      svg.querySelectorAll('.nba-bar-g').forEach(g => {
        const r = g.getBoundingClientRect();
        if (ev.clientY < r.top - 2 || ev.clientY > r.bottom + 2) return;
        const d = Math.abs((r.left + r.right) / 2 - ev.clientX);
        if (d < bd) { bd = d; best = g; }
      });
      return best && bd <= Math.max(12, best.getBoundingClientRect().width) ? best : null;
    };
    document.addEventListener('pointerdown', ev => { downX = ev.clientX; downY = ev.clientY; moved = false; isDown = true; }, true);
    document.addEventListener('pointerup', () => { isDown = false; }, true);
    document.addEventListener('pointermove', ev => { if (isDown && (Math.abs(ev.clientX - downX) > 8 || Math.abs(ev.clientY - downY) > 8)) moved = true; }, true);
    document.addEventListener('click', ev => {
      const bar = barOf(ev);
      if (!bar || moved) return;
      const idx = parseInt(bar.dataset.gidx, 10);
      const slug = state.playerSlug;
      const g = ZGL_GAMES[idx];
      if (!slug || !g) return;
      ev.stopPropagation();
      zglOpen(slug, g);
    });
  })();

  /* ==========================================================================
     NBA research features — pace, play-type defense, style, lineups, overlays,
     trends, similar matchups. Finished research JSON only; no scoring model.
     ========================================================================== */
  state.research = null;
  state.researchLoading = false;
  state.similar = null;
  state.similarLoading = false;
  state.similarOnly = false;
  state.chartOverlay = null;
  state.trSit = 'tonight';
  state.trMinHit = 70;
  state.trQ = '';
  state.trTeam = 'ALL';

  function nbaSlateDate() {
    return (state.data && state.data.date) || '2026-12-28';
  }
  async function loadNbaResearch() {
    if (state.research || state.researchLoading) return;
    state.researchLoading = true;
    try {
      const r = await fetch('./nba_research.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      state.research = await r.json();
    } catch (e) {
      state.research = { date: '', sections: [] };
    } finally {
      state.researchLoading = false;
      if (state.data) render();
    }
  }
  async function loadNbaSimilar() {
    if (state.similar || state.similarLoading) return;
    state.similarLoading = true;
    try {
      const r = await fetch('./nba_similar.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      state.similar = await r.json();
    } catch (e) {
      state.similar = { date: '', players: {} };
    } finally {
      state.similarLoading = false;
      if (state.data) render();
    }
  }
  function nbaRsSections() {
    return (state.research && Array.isArray(state.research.sections)) ? state.research.sections : [];
  }
  function nbaRsCell(v) { return (v === null || v === undefined || v === '') ? null : v; }
  function nbaRsRowHasData(row) {
    if (!Array.isArray(row) || !row.length) return false;
    return row.slice(1).some(c => nbaRsCell(c) !== null) || (row.length === 1 && nbaRsCell(row[0]) !== null);
  }
  function nbaRsSectionHasData(sec) {
    if (!sec) return false;
    const rows = Array.isArray(sec.rows) ? sec.rows.filter(nbaRsRowHasData) : [];
    const chart = sec.chart && Array.isArray(sec.chart.series) && sec.chart.series.some(s => s && Array.isArray(s.points) && s.points.length);
    return rows.length > 0 || !!chart;
  }
  function nbaRsPlacement(sec) {
    const p = String((sec && sec.placement) || '');
    const known = ['nba-player-overview', 'nba-player-playtypes', 'nba-player-withwithout', 'nba-player-matchup'];
    return known.indexOf(p) >= 0 ? p : 'nba-player-overview';
  }
  function nbaRsForPlayer(slug, placement) {
    return nbaRsSections().filter(sec => {
      if (!nbaRsSectionHasData(sec)) return false;
      if (nbaRsPlacement(sec) !== placement) return false;
      const players = Array.isArray(sec.players) ? sec.players : [];
      return players.indexOf(slug) >= 0;
    });
  }
  function nbaRsLeague(placement) {
    return nbaRsSections().filter(sec => {
      if (!nbaRsSectionHasData(sec)) return false;
      if (nbaRsPlacement(sec) !== placement) return false;
      const players = Array.isArray(sec.players) ? sec.players : [];
      return !players.length;
    });
  }
  function nbaRsForTeam(team, placement) {
    return nbaRsLeague(placement).filter(sec => !sec.team || sec.team === team);
  }
  function renderNbaRsSection(sec) {
    if (!nbaRsSectionHasData(sec)) return '';
    const cols = Array.isArray(sec.columns) && sec.columns.length ? sec.columns : ['Stat', 'Value'];
    const rows = (sec.rows || []).filter(nbaRsRowHasData);
    let html = '<div class="nba-card nba-rs-card">' + xHead(sec.title || sec.id || 'Research', sec.team || '') ;
    if (rows.length) {
      html += '<div class="nba-rs-tblwrap"><table class="nba-mini nba-x-tbl"><thead><tr>' +
        cols.map((c, i) => '<th' + (i ? '' : ' class="l"') + '>' + esc(c) + '</th>').join('') +
        '</tr></thead><tbody>' +
        rows.map(row => '<tr>' + cols.map((_, i) => {
          const v = nbaRsCell(row[i]);
          if (v === null) return '<td' + (i ? '' : ' class="l"') + '></td>';
          return '<td' + (i ? '' : ' class="l"') + '>' + (i ? '<b>' : '') + esc(v) + (i ? '</b>' : '') + '</td>';
        }).join('') + '</tr>').join('') +
        '</tbody></table></div>';
    }
    if (sec.note) html += '<div class="nba-rs-note">' + esc(sec.note) + '</div>';
    html += '</div>';
    return html;
  }
  function renderNbaRsPlayer(pl, placement) {
    return nbaRsForPlayer(pl.slug, placement).map(renderNbaRsSection).join('');
  }

  function nbaSimilarPack(pl) {
    if (!state.similar || !pl) return null;
    if (state.similar.date && nbaSlateDate() && state.similar.date !== nbaSlateDate()) return null;
    const pack = state.similar.players && state.similar.players[pl.slug];
    if (!pack || !Array.isArray(pack.games) || !pack.games.length) return null;
    if (pack.opponent && pl.opponent && String(pack.opponent).toUpperCase() !== String(pl.opponent).toUpperCase()) return null;
    return pack;
  }
  const NBA_SIM_STAT = {
    points: 'player_points', pts: 'player_points', rebounds: 'player_rebounds', reb: 'player_rebounds',
    assists: 'player_assists', ast: 'player_assists', threes: 'player_threes', tpm: 'player_threes',
    steals: 'player_steals', blocks: 'player_blocks', turnovers: 'player_turnovers',
    pra: 'player_points_rebounds_assists', pts_reb_ast: 'player_points_rebounds_assists',
    pts_reb: 'player_points_rebounds', pts_ast: 'player_points_assists', reb_ast: 'player_rebounds_assists',
    minutes: 'minutes', min: 'minutes'
  };
  function nbaFindLogGame(pl, date, opp) {
    const f = state.fieldIdx;
    const d = String(date || '');
    const o = String(opp || '').toUpperCase();
    return getLog(pl.slug).find(g => String(g[f.date]) === d && String(g[f.opp] || '').toUpperCase() === o) || null;
  }
  function nbaSimStatFromFallback(stats, market) {
    if (!stats || typeof stats !== 'object') return null;
    if (stats[market] != null && stats[market] !== '') return Number(stats[market]);
    const keys = Object.keys(stats);
    for (let i = 0; i < keys.length; i++) {
      const mapped = NBA_SIM_STAT[keys[i]] || keys[i];
      if (mapped === market && stats[keys[i]] != null && stats[keys[i]] !== '') return Number(stats[keys[i]]);
    }
    return null;
  }
  function nbaSimilarResolved(pl, market) {
    const pack = nbaSimilarPack(pl);
    if (!pack) return [];
    return pack.games.map(g => {
      const log = nbaFindLogGame(pl, g.date, g.opponent);
      let val = log ? statVal(log, market) : null;
      if (val == null) val = nbaSimStatFromFallback(g.stats, market);
      return { date: g.date, opponent: g.opponent, reason: g.reason || '', log: log, value: (val != null && isFinite(Number(val))) ? Number(val) : null };
    });
  }
  function nbaSimilarChartGames(pl) {
    return nbaSimilarResolved(pl, state.propType).map(x => x.log).filter(Boolean);
  }
  function renderNbaSimilar(pl, propType, line, side) {
    loadNbaSimilar();
    const pack = nbaSimilarPack(pl);
    if (!pack) return '';
    const rows = nbaSimilarResolved(pl, propType);
    const valued = rows.filter(r => r.value != null);
    let hits = 0, n = 0, sum = 0;
    valued.forEach(r => {
      sum += r.value;
      if (line != null && Math.abs(r.value - line) < 1e-9) return;
      n++;
      if (line != null && ((side === 'u' && r.value < line) || (side !== 'u' && r.value > line))) hits++;
    });
    const simAvg = valued.length ? sum / valued.length : null;
    const simPct = n ? (100 * hits / n) : null;
    const seasonGames = sliceGames(getLog(pl.slug), pl.opponent).s26;
    const season = calcStats(seasonGames, propType, line, side);
    const traits = Array.isArray(pack.traits) ? pack.traits.filter(Boolean) : [];
    let html = '<div class="nba-card nba-rs-card">' + xHead('Similar Matchups', pl.name + ' vs defenses like ' + pl.opponent + ' · ' + rows.length + ' game' + (rows.length === 1 ? '' : 's'));
    if (traits.length) html += '<div class="nba-sim-traits">' + traits.map(t => '<span>' + esc(t) + '</span>').join('') + '</div>';
    html += '<div class="nba-sim-kpis">' +
      '<div class="nba-dvp-box"><div class="nba-dvp-stat">Similar avg</div><div class="nba-dvp-val">' + (simAvg != null ? fmtNum(simAvg) : '') + '</div></div>' +
      '<div class="nba-dvp-box"><div class="nba-dvp-stat">Similar hit</div><div class="nba-dvp-val">' + (simPct != null ? Math.round(simPct) + '%' : '') + '</div></div>' +
      '<div class="nba-dvp-box"><div class="nba-dvp-stat">Season avg</div><div class="nba-dvp-val">' + (season.avg != null ? fmtNum(season.avg) : '') + '</div></div>' +
      '<div class="nba-dvp-box"><div class="nba-dvp-stat">Season hit</div><div class="nba-dvp-val">' + (season.pct != null ? season.pct + '%' : '') + '</div></div>' +
      '</div>';
    html += '<div class="nba-rs-tblwrap"><table class="nba-mini"><thead><tr><th>Date</th><th>Opp</th><th>Why similar</th><th>' + esc(propLabel(propType)) + '</th></tr></thead><tbody>' +
      rows.map(r => {
        let cls = '';
        if (r.value != null && line != null) {
          if (Math.abs(r.value - line) < 1e-9) cls = 'push';
          else {
            const over = r.value > line;
            cls = ((side === 'u' && !over) || (side !== 'u' && over)) ? 'over' : 'under';
          }
        }
        return '<tr><td>' + esc(r.date || '') + '</td><td><b>' + esc(r.opponent || '') + '</b></td><td>' + esc(r.reason || '') + '</td>' +
          '<td class="nba-sim-hit ' + cls + '">' + (r.value != null ? fmtNum(r.value) : '') + '</td></tr>';
      }).join('') +
      '</tbody></table></div>' +
      '<div class="nba-rs-note">Green / red = over / under today\'s line. Push is neutral. The Similar chart filter does not change The Reef.</div></div>';
    return html;
  }

  function nbaOverlayChoices(pl) {
    const out = [{ id: 'minutes', name: 'Minutes', unit: '' }];
    const pts = { id: 'player_points', name: 'Points', unit: '' };
    if (state.propType !== 'player_points') out.push(pts);
    const seen = { minutes: true, 'player_points': state.propType === 'player_points' };
    nbaRsSections().forEach(sec => {
      const players = Array.isArray(sec.players) ? sec.players : [];
      if (players.length && players.indexOf(pl.slug) < 0) return;
      const series = sec.chart && Array.isArray(sec.chart.series) ? sec.chart.series : [];
      series.forEach((s, i) => {
        if (!s || !s.name || !Array.isArray(s.points) || !s.points.length) return;
        const key = String(s.name).toLowerCase();
        if (key === 'minutes' || (key === 'points' && state.propType === 'player_points')) return;
        out.push({ id: 'rs:' + (sec.id || 'chart') + ':' + i, name: s.name, unit: s.unit || '', series: s });
      });
    });
    return out;
  }
  function nbaOverlayValue(pl, game, choice) {
    if (!choice) return null;
    const f = state.fieldIdx;
    if (choice.id === 'minutes') return game[f.minutes] != null ? Number(game[f.minutes]) : null;
    if (choice.id === 'player_points') return game[f.player_points] != null ? Number(game[f.player_points]) : null;
    if (choice.series) {
      const d = String(game[f.date] || '');
      const hit = (choice.series.points || []).find(pt => String(pt.date) === d);
      return hit && hit.value != null && isFinite(Number(hit.value)) ? Number(hit.value) : null;
    }
    return null;
  }
  function renderNbaOverlayToggles(pl) {
    const choices = nbaOverlayChoices(pl);
    if (!choices.length) return '';
    return '<div class="nba-ovl-row no-capture" role="group" aria-label="Chart overlays">' +
      '<button type="button" data-nba-ovl="" class="' + (!state.chartOverlay ? 'on' : '') + '">No overlay</button>' +
      choices.map(c => '<button type="button" data-nba-ovl="' + esc(c.id) + '" class="' + (state.chartOverlay === c.id ? 'on' : '') + '">' + esc(c.name) + (c.unit && String(c.name).toLowerCase().indexOf(String(c.unit).toLowerCase()) < 0 ? ' (' + esc(c.unit) + ')' : '') + '</button>').join('') +
      '</div>';
  }
  function nbaActiveOverlay(pl) {
    if (!state.chartOverlay) return null;
    return nbaOverlayChoices(pl).find(c => c.id === state.chartOverlay) || null;
  }

  function nbaOnOffCard(pl) {
    const f = state.fieldIdx;
    const log = getLog(pl.slug).filter(g => g[f.season] === 2026);
    if (!log.length) return '';
    let w = 0, l = 0, pts = 0, opp = 0;
    log.forEach(g => {
      if (g[f.win] === 1) w++; else l++;
      pts += Number(g[f.team_score]) || 0;
      opp += Number(g[f.opp_score]) || 0;
    });
    const n = log.length;
    return '<div class="nba-card nba-rs-card">' + xHead('Team results in his games', pl.team + ' · 2026-27 · ' + n + ' games') +
      '<div class="nba-rs-kpis">' +
      '<div class="nba-dvp-box"><div class="nba-dvp-stat">Record</div><div class="nba-dvp-val">' + w + '-' + l + '</div></div>' +
      '<div class="nba-dvp-box"><div class="nba-dvp-stat">Team PPG</div><div class="nba-dvp-val">' + fmtNum(pts / n) + '</div></div>' +
      '<div class="nba-dvp-box"><div class="nba-dvp-stat">Opp PPG</div><div class="nba-dvp-val">' + fmtNum(opp / n) + '</div></div>' +
      '<div class="nba-dvp-box"><div class="nba-dvp-stat">Net</div><div class="nba-dvp-val">' + ((pts - opp) / n >= 0 ? '+' : '') + fmtNum((pts - opp) / n) + '</div></div>' +
      '</div>' +
      '<div class="nba-rs-note">Team record and scoring in games this player logged. Combination and on/off lineups appear here when posted.</div></div>';
  }

  function nbaTrendRows() {
    const d = state.data;
    if (!d) return [];
    const f = state.fieldIdx;
    const sit = state.trSit || 'tonight';
    const minHit = Number(state.trMinHit) || 70;
    const rows = [];
    Object.values(d.players || {}).forEach(pl => {
      if (state.trTeam !== 'ALL' && pl.team !== state.trTeam) return;
      if (state.trQ) {
        const q = state.trQ.toLowerCase();
        if (!(pl.name + ' ' + pl.team).toLowerCase().includes(q)) return;
      }
      const log = getLog(pl.slug);
      if (!log.length) return;
      Object.keys(pl.markets || {}).forEach(mKey => {
        if (!CORE_SET.has(mKey)) return;
        const mk = pl.markets[mKey];
        if (!mk || mk.line == null) return;
        if (state.trQ) {
          const q = state.trQ.toLowerCase();
          const lbl = (mk.label || mKey);
          if (!(pl.name + ' ' + pl.team + ' ' + lbl).toLowerCase().includes(q) && !(pl.name + ' ' + pl.team).toLowerCase().includes(q)) return;
        }
        let games = [];
        let minN = 6;
        let sitLbl = '';
        if (sit === 'tonight') {
          games = log.filter(g => pl.home ? g[f.home] === 1 : g[f.home] !== 1);
          minN = 6;
          sitLbl = pl.home ? 'Home' : 'Away';
        } else if (sit === 'h2h') {
          games = log.filter(g => g[f.opp] === pl.opponent);
          minN = 2;
          sitLbl = 'H2H vs ' + pl.opponent;
        } else if (sit === 'l10') {
          games = log.slice(-10);
          minN = 8;
          sitLbl = 'Last 10';
        } else if (sit === 'season') {
          games = log.filter(g => g[f.season] === 2026);
          minN = 8;
          sitLbl = '2026-27';
        } else if (sit === 'out') {
          const outs = nbaOutSlugs(pl).filter(o => o.kind === 'tm');
          if (!outs.length) return;
          games = applySplits(log, pl, outs.map(o => ({ slug: o.slug, mode: 'without', kind: 'tm' })));
          minN = 3;
          sitLbl = 'Without ' + outs.map(o => o.name).join(', ');
        }
        const st = calcStats(games, mKey, mk.line, 'o');
        if (!st.total || st.total < minN || st.pct == null) return;
        if (st.pct + 1e-9 < minHit) return;
        rows.push({ slug: pl.slug, name: pl.name, team: pl.team, opp: pl.opponent, home: pl.home, market: mKey, label: mk.label || mKey, line: mk.line, sit: sitLbl, hits: st.hits, total: st.total, pct: st.pct, avg: st.avg });
      });
    });
    rows.sort((a, b) => b.pct - a.pct || b.total - a.total || a.name.localeCompare(b.name));
    return rows;
  }
  function renderNbaTrends() {
    loadNbaResearch();
    const rows = nbaTrendRows();
    const sits = [['tonight', 'Tonight (H/A)'], ['h2h', 'Head-to-head'], ['l10', 'Last 10'], ['season', 'Season'], ['out', 'Key teammate out']];
    const teams = Array.from(new Set(Object.values(state.data.players || {}).map(p => p.team))).sort();
    let html = '<div class="nba-card"><div class="nba-side-card-head"><div class="nba-side-card-title">Slate Trends <small class="nba-x-sub">Overs that keep hitting in tonight\'s situation</small></div></div>' +
      '<div class="nba-tr-controls">' +
      sits.map(([k, l]) => '<button type="button" class="nba-qchip' + (state.trSit === k ? ' on' : '') + '" data-nba-tr-sit="' + k + '">' + l + '</button>').join('') +
      [['60', '≥ 60%'], ['70', '≥ 70%'], ['80', '≥ 80%']].map(([k, l]) => '<button type="button" class="nba-qchip' + (String(state.trMinHit) === k ? ' on' : '') + '" data-nba-tr-min="' + k + '">' + l + '</button>').join('') +
      '<button type="button" class="nba-qchip' + (state.trTeam === 'ALL' ? ' on' : '') + '" data-nba-tr-team="ALL">All Teams</button>' +
      teams.map(t => '<button type="button" class="nba-qchip' + (state.trTeam === t ? ' on' : '') + '" data-nba-tr-team="' + t + '">' + t + '</button>').join('') +
      '<input id="nba-tr-q" type="search" placeholder="Search player or market..." value="' + esc(state.trQ) + '" style="min-width:180px;background:var(--zs-nba-surface);border:1px solid var(--zs-nba-border2);border-radius:8px;padding:6px 10px;">' +
      '<span class="nba-count"><b>' + rows.length + '</b> props · min sample H/A 6 · H2H 2 · L10 8 · season 8 · teammate out 3</span>' +
      '</div>' +
      '<div class="nba-table-wrap"><table class="nba-tbl nba-tr-table"><thead><tr><th class="l">Player</th><th>Market</th><th>Line</th><th>Situation</th><th>Hit rate</th><th>Avg</th></tr></thead><tbody>';
    if (!rows.length) html += '<tr><td colspan="6"><div class="nba-empty">No props meet this situation and sample minimum.</div></td></tr>';
    rows.forEach(r => {
      html += '<tr data-open-player="' + esc(r.slug) + '" data-open-prop="' + esc(r.market) + '" data-open-line="' + r.line + '">' +
        '<td class="l"><div class="nba-pl-name">' + esc(r.name) + '</div><div class="nba-pl-sub"><b>' + esc(r.team) + '</b> ' + (r.home ? 'vs ' : '@ ') + esc(r.opp) + '</div></td>' +
        '<td>' + esc(r.label) + '</td><td>o' + r.line + '</td><td>' + esc(r.sit) + '</td>' +
        '<td><b>' + r.pct + '%</b> <span style="color:var(--zs-nba-dim)">' + r.hits + '/' + r.total + '</span></td>' +
        '<td>' + fmtNum(r.avg) + '</td></tr>';
    });
    html += '</tbody></table></div></div>';
    html += nbaRsLeague('nba-player-overview').concat(nbaRsLeague('nba-player-matchup')).map(renderNbaRsSection).join('');
    return html;
  }

  function bindNbaResearch() {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-nba-tr-sit]').forEach(b => b.addEventListener('click', () => { state.trSit = b.dataset.nbaTrSit; render(); }));
    rootEl.querySelectorAll('[data-nba-tr-min]').forEach(b => b.addEventListener('click', () => { state.trMinHit = Number(b.dataset.nbaTrMin); render(); }));
    rootEl.querySelectorAll('[data-nba-tr-team]').forEach(b => b.addEventListener('click', () => { state.trTeam = b.dataset.nbaTrTeam; render(); }));
    const tq = rootEl.querySelector('#nba-tr-q');
    if (tq) tq.addEventListener('input', () => {
      state.trQ = tq.value;
      render();
      const n = document.getElementById('nba-tr-q');
      if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    });
  }

})();
