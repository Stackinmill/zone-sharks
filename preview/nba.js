(function () {
  'use strict';

  const CORE_MARKETS = [
    { key: 'player_points', short: 'PTS', label: 'Points', dvp: 'points' },
    { key: 'player_rebounds', short: 'REB', label: 'Rebounds', dvp: 'rebounds' },
    { key: 'player_assists', short: 'AST', label: 'Assists', dvp: 'assists' },
    { key: 'player_threes', short: '3PM', label: '3PM', dvp: 'threes' },
    { key: 'player_points_rebounds_assists', short: 'PRA', label: 'PRA', dvp: 'pra' },
    { key: 'player_points_rebounds', short: 'P+R', label: 'P+R', dvp: 'pra' },
    { key: 'player_points_assists', short: 'P+A', label: 'P+A', dvp: 'pra' },
    { key: 'player_rebounds_assists', short: 'R+A', label: 'R+A', dvp: 'pra' },
    { key: 'player_steals', short: 'STL', label: 'Steals', dvp: 'steals' },
    { key: 'player_blocks', short: 'BLK', label: 'Blocks', dvp: 'blocks' },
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
    { key: 'turnovers', label: 'TOV', prop: 'player_turnovers' },
  ];
  const DVP_MAP = Object.fromEntries(DVP_COLS.map(c => [c.key, c]));

  const BOOK_SHORT = {
    draftkings: 'DK', fanduel: 'FD', pinnacle: 'PIN', hardrock: 'HR', betrivers: 'BR',
    kalshi: 'KAL', fanatics: 'FAN', prophetx: 'PX', onexbet: '1X', betmgm: 'MGM',
    dabble: 'DAB', dk_predictions: 'DKP', fliff: 'FLF', novig: 'NVG', parlayplay: 'PP',
    polymarket_us: 'PM', prizepicks: 'PRZ', rebet: 'REB', sleeper: 'SLP', underdog: 'UD', unibet: 'UNI',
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
    view: 'grid',    // 'grid' | 'player' (inside props subtab)
    // props grid filters
    side: 'o',
    q: '',
    category: 'core',
    gameId: 'all',
    logsOnly: true,
    dvpWindow: 'season', // 'season' | 'last_10' | 'last_5'
    sortKey: 'l10_pct',
    sortDir: -1,
    // player research
    playerSlug: null,
    propType: 'player_points',
    activeLine: null,
    pSide: 'o',
    window: 'L10', // 'L5' | 'L10' | 'L20' | 'S26' | 'S25' | 'H2H' | 'ALL'
    showAvg: true,
    showDvp: true,
    sideTab: 'matchup', // 'matchup' | 'splits' | 'books'
    sideDvpWin: 'season',
    sideDvpPos: null,
    railModal: false,
    railQuery: '',
    filters: {
      venue: null,   // 'home' | 'away'
      rest: null,    // '1plus' | 'b2b'
      result: null,  // 'win' | 'loss'
      min25: false,
      s26Only: false,
    },
    // defensive matchups
    defPos: 'PG',      // 'PG' | 'SG' | 'SF' | 'PF' | 'C' | 'ALL'
    defRange: 'season',// 'season' | 'last_10' | 'last_5'
    defGame: 'all',
    defShowRanks: true,
    defOnlyLines: true,
    defStat: 'points',
    defDir: 1,         // 1 = easiest (#1) first
  };

  let rootEl = null;
  let tooltipEl = null;
  let gridCache = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtOdds(n) {
    if (n == null || isNaN(n)) return '—';
    const v = Math.round(Number(n));
    return v > 0 ? '+' + v : String(v);
  }

  function fmtNum(n, d = 1) {
    if (n == null || isNaN(n)) return '—';
    return Number(n).toFixed(d);
  }

  function fmtDateShort(iso) {
    if (!iso) return '';
    const p = iso.split('-');
    return p.length === 3 ? Number(p[1]) + '/' + Number(p[2]) : iso;
  }

  function friendlyRank(statKey, srRank) {
    if (srRank == null) return null;
    return statKey === 'turnovers' ? srRank : (31 - srRank);
  }

  function rankClass(fr) {
    if (fr == null) return 'n';
    if (fr <= 10) return 'g';
    if (fr <= 20) return 'a';
    return 'r';
  }

  function getDvpEntry(statKey, pos, team, winKey) {
    const dvp = state.data && state.data.dvp;
    if (!dvp || !dvp.stats[statKey]) return null;
    const byPos = dvp.stats[statKey].by_position[pos];
    if (!byPos || !byPos[team]) return null;
    const row = byPos[team];
    const src = (winKey === 'last_10' ? row.last_10 : winKey === 'last_5' ? row.last_5 : row) || row;
    const fr = friendlyRank(statKey, src.rank);
    return { value: src.value, srRank: src.rank, rank: fr, cls: rankClass(fr) };
  }

  function hrStyle(pct) {
    if (pct == null) return { bg: 'transparent', chipBg: 'var(--bg2)', fg: 'var(--faint)' };
    if (pct >= 75) return { bg: 'rgba(52,211,153,.15)', chipBg: 'rgba(52,211,153,.24)', fg: '#4ade80' };
    if (pct >= 60) return { bg: 'rgba(52,211,153,.09)', chipBg: 'rgba(52,211,153,.18)', fg: '#4ade80' };
    if (pct >= 50) return { bg: 'rgba(43,196,174,.07)', chipBg: 'rgba(43,196,174,.16)', fg: '#7ee6d7' };
    if (pct >= 40) return { bg: 'rgba(242,182,50,.07)', chipBg: 'rgba(242,182,50,.18)', fg: '#f2b632' };
    return { bg: 'rgba(239,83,80,.10)', chipBg: 'rgba(239,83,80,.20)', fg: '#f87171' };
  }

  function altTileStyle(pct) {
    if (pct == null) return 'background:var(--bg2);color:var(--dim);';
    if (pct >= 75) return 'background:rgba(22,128,74,.42);color:#86efac;';
    if (pct >= 62) return 'background:rgba(34,139,82,.28);color:#6ee7b7;';
    if (pct >= 50) return 'background:rgba(161,120,25,.28);color:#fcd34d;';
    if (pct >= 38) return 'background:rgba(180,83,40,.28);color:#fdba74;';
    return 'background:rgba(153,36,42,.34);color:#fca5a5;';
  }

  function impliedFairOdds(pct) {
    if (pct == null) return '—';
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
    return (MARKET_META[propType] && MARKET_META[propType].label) || fallback || propType.replace(/^player_/, '').replace(/_/g, ' ');
  }

  function bookShort(key) {
    if (!key) return '';
    return BOOK_SHORT[key] || key.slice(0, 3).toUpperCase();
  }

  function bookFull(key) {
    if (!key) return '—';
    return (state.booksByKey[key] && state.booksByKey[key].name) || key;
  }

  function getLog(slug) {
    return (state.data && state.data.logs && state.data.logs[slug]) || [];
  }

  function statVal(row, propType) {
    const idx = state.fieldIdx[propType];
    return idx != null ? row[idx] : null;
  }

  function calcStats(games, propType, line, side) {
    if (!games || !games.length || line == null) {
      return { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
    }
    let hits = 0, total = 0, sum = 0, n = 0;
    for (let i = 0; i < games.length; i++) {
      const v = statVal(games[i], propType);
      if (v == null) continue;
      sum += v; n++;
      if (v === line) continue; // push excluded from hit rate denominator
      total++;
      if ((side === 'o' && v > line) || (side === 'u' && v < line)) hits++;
    }
    let streak = 0;
    for (let i = games.length - 1; i >= 0; i--) {
      const v = statVal(games[i], propType);
      if (v == null || v === line) continue;
      const hit = (side === 'o' && v > line) || (side === 'u' && v < line);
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

  function updateHash() {
    let h = '#nba';
    if (state.subtab === 'defensive') {
      h = '#nba/defensive';
    } else if (state.view === 'player' && state.playerSlug) {
      const params = new URLSearchParams();
      params.set('p', state.playerSlug);
      params.set('m', state.propType || 'player_points');
      if (state.activeLine != null) params.set('l', String(state.activeLine));
      params.set('s', state.pSide || 'o');
      h = '#nba/' + params.toString();
    }
    if (location.hash !== h) history.replaceState(null, '', h);
  }

  function parseSubHash(sub) {
    if (!sub) {
      state.subtab = 'props';
      state.view = 'grid';
      return;
    }
    const clean = sub.replace(/^\/+/, '');
    if (clean === 'defensive') {
      state.subtab = 'defensive';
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
        state.activeLine = (l != null && !isNaN(Number(l))) ? Number(l) : (pl.markets[targetM] ? pl.markets[targetM].line : null);
        state.pSide = (s === 'u' ? 'u' : 'o');
        state.sideDvpPos = pl.position;
        return;
      }
    }
    state.subtab = 'props';
    state.view = 'grid';
  }

  function openPlayer(slug, propType, side, customLine) {
    if (!state.data || !state.data.players[slug]) return;
    const pl = state.data.players[slug];
    state.subtab = 'props';
    state.view = 'player';
    state.playerSlug = slug;
    const mKey = (propType && pl.markets[propType])
      ? propType
      : (pl.markets.player_points ? 'player_points' : Object.keys(pl.markets)[0]);
    state.propType = mKey;
    state.pSide = side || state.side || 'o';
    state.activeLine = customLine != null ? customLine : (pl.markets[mKey] ? pl.markets[mKey].line : 0.5);
    state.sideDvpPos = pl.position;
    state.filters = { venue: null, rest: null, result: null, min25: false, s26Only: false };
    state.window = 'L10';
    state.railModal = false;
    updateHash();
    render();
    window.scrollTo(0, 0);
  }

  async function loadData() {
    if (state.data || state.loading) return;
    state.loading = true;
    render();
    try {
      const res = await fetch('nba_data.json?v=' + Date.now());
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const d = await res.json();
      state.data = d;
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
      state.err = e.message || 'Failed to load NBA data';
    } finally {
      state.loading = false;
      render();
    }
  }

  /* ===================== PROPS GRID ===================== */
  function buildGridRows() {
    const d = state.data;
    const rows = [];
    const side = state.side;
    const dvpWin = state.dvpWindow;

    for (const slug in d.players) {
      const pl = d.players[slug];
      if (state.logsOnly && !pl.has_log) continue;
      if (state.gameId !== 'all' && pl.game_id !== state.gameId) continue;
      if (state.q) {
        const q = state.q.toLowerCase();
        if (!pl.name.toLowerCase().includes(q) && !pl.team.toLowerCase().includes(q) && !pl.opponent.toLowerCase().includes(q)) continue;
      }
      const log = pl.has_log ? getLog(slug) : [];
      const slices = pl.has_log ? sliceGames(log, pl.opponent) : null;

      for (const mKey in pl.markets) {
        if (state.category === 'core') {
          if (!CORE_SET.has(mKey)) continue;
        } else if (state.category !== 'all') {
          if (mKey !== state.category) continue;
        }
        const mk = pl.markets[mKey];
        const line = mk.line;
        const dvpKey = propDvpKey(mKey);
        const dvp = getDvpEntry(dvpKey, pl.position, pl.opponent, dvpWin);

        const s25 = slices ? calcStats(slices.s25, mKey, line, side) : { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
        const s26 = slices ? calcStats(slices.s26, mKey, line, side) : { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
        const h2h = slices ? calcStats(slices.h2h, mKey, line, side) : { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
        const l5  = slices ? calcStats(slices.l5,  mKey, line, side) : { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
        const l10 = slices ? calcStats(slices.l10, mKey, line, side) : { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
        const l20 = slices ? calcStats(slices.l20, mKey, line, side) : { hits: 0, total: 0, pct: null, avg: null, streak: 0 };
        const full = slices ? calcStats(slices.all, mKey, line, side) : { streak: 0 };

        const price = side === 'o' ? mk.over_price : mk.under_price;
        const book = side === 'o' ? mk.over_book : mk.under_book;
        // Signed edge for the active side: if StatRankings edge favors active side, positive; else negative
        let sideEdge = null;
        if (mk.edge != null) {
          sideEdge = mk.edge_side === side ? mk.edge : -mk.edge;
        }

        rows.push({
          slug, pl, mKey, mk, line, side, price, book, dvp, dvpKey,
          sideEdge,
          absEdge: mk.edge,
          s25, s26, h2h, l5, l10, l20,
          streak: full.streak,
        });
      }
    }

    const dir = state.sortDir;
    const sk = state.sortKey;
    rows.sort((a, b) => {
      const cmpVal = (va, vb) => {
        if (va == null && vb == null) return 0;
        if (va == null) return 1;
        if (vb == null) return -1;
        if (typeof va === 'string') return va.localeCompare(vb) * dir;
        return (va - vb) * dir;
      };
      let c = 0;
      if (sk === 'l10_pct') {
        c = cmpVal(a.l10.pct, b.l10.pct);
        if (!c) c = cmpVal(a.absEdge, b.absEdge);
        if (!c) c = cmpVal(a.l5.pct, b.l5.pct);
      } else if (sk === 'edge') {
        c = cmpVal(a.sideEdge, b.sideEdge);
        if (!c) c = cmpVal(a.l10.pct, b.l10.pct);
      } else if (sk === 'player') c = cmpVal(a.pl.name, b.pl.name);
      else if (sk === 'team') c = cmpVal(a.pl.team, b.pl.team);
      else if (sk === 'pos') c = cmpVal(a.pl.position, b.pl.position);
      else if (sk === 'prop') c = cmpVal(a.line, b.line);
      else if (sk === 'proj') c = cmpVal(a.mk.proj, b.mk.proj);
      else if (sk === 'l5_avg') c = cmpVal(a.l5.avg, b.l5.avg);
      else if (sk === 'l10_avg') c = cmpVal(a.l10.avg, b.l10.avg);
      else if (sk === 'odds') c = cmpVal(a.price, b.price);
      else if (sk === 'streak') c = cmpVal(a.streak, b.streak);
      else if (sk === 'dvp') c = cmpVal(a.dvp ? a.dvp.rank : null, b.dvp ? b.dvp.rank : null);
      else if (sk === 's25_pct') c = cmpVal(a.s25.pct, b.s25.pct);
      else if (sk === 's26_pct') c = cmpVal(a.s26.pct, b.s26.pct);
      else if (sk === 'h2h_pct') c = cmpVal(a.h2h.pct, b.h2h.pct);
      else if (sk === 'l5_pct') c = cmpVal(a.l5.pct, b.l5.pct);
      else if (sk === 'l20_pct') c = cmpVal(a.l20.pct, b.l20.pct);
      return c;
    });
    return rows;
  }

  function gaugeSVG(val, max, color, label, sub) {
    const r = 17, circ = 2 * Math.PI * r;
    const frac = Math.max(0, Math.min(1, val / max));
    const dash = (frac * circ).toFixed(1);
    return '<div class="nba-ring">' +
      '<svg viewBox="0 0 42 42" width="42" height="42">' +
      '<circle cx="21" cy="21" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="3.2"/>' +
      '<circle cx="21" cy="21" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="' + dash + ' ' + circ.toFixed(1) + '"/>' +
      '</svg>' +
      '<div><div class="nba-ring-val" style="color:' + color + '">' + label + '</div>' +
      '<div class="nba-ring-lbl">' + sub + '</div></div></div>';
  }

  function renderHitCell(st) {
    if (!st || !st.total) {
      return '<td class="nba-hr-cell"><div class="nba-hr-inner"><span class="nba-num-dim">—</span></div></td>';
    }
    const c = hrStyle(st.pct);
    return '<td class="nba-hr-cell" style="background:' + c.bg + '">' +
      '<div class="nba-hr-inner">' +
      '<span class="nba-hr-frac">' + st.hits + '/' + st.total + '</span>' +
      '<span class="nba-hr-pct" style="background:' + c.chipBg + ';color:' + c.fg + '">' + st.pct + '%</span>' +
      '</div></td>';
  }

  function renderPropsGrid() {
    const d = state.data;
    const rows = buildGridRows();
    const arrow = k => state.sortKey === k ? (state.sortDir === -1 ? ' ↓' : ' ↑') : '';
    const thCls = (k, extra) => (state.sortKey === k ? 'sorted ' : '') + (extra || '');

    let gameOpts = '<option value="all">All ' + d.games.length + ' Games</option>';
    d.games.forEach(g => {
      const tip = g.tip_et.replace(/^\d{4}-\d{2}-\d{2}\s+/, '');
      const sel = state.gameId === g.id ? ' selected' : '';
      gameOpts += '<option value="' + esc(g.id) + '"' + sel + '>' + esc(g.away + ' @ ' + g.home + ' · ' + tip) + '</option>';
    });

    const catOpts = [
      { v: 'core', l: 'All Core Markets' },
      ...CORE_MARKETS.map(m => ({ v: m.key, l: m.label })),
      { v: 'all', l: 'All Posted (incl. DD/Milestones)' },
    ].map(o => '<option value="' + o.v + '"' + (state.category === o.v ? ' selected' : '') + '>' + o.l + '</option>').join('');

    let html = '<div class="nba-controls">' +
      '<div class="nba-seg" role="group" aria-label="Over or Under">' +
      '<button data-action="side" data-val="o" class="' + (state.side === 'o' ? 'on-over' : '') + '">Over</button>' +
      '<button data-action="side" data-val="u" class="' + (state.side === 'u' ? 'on-under' : '') + '">Under</button>' +
      '</div>' +
      '<div class="nba-search">' +
      '<svg viewBox="0 0 24 24" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<input type="search" id="nba-grid-q" placeholder="Search player or team…" value="' + esc(state.q) + '" autocomplete="off">' +
      '</div>' +
      '<select class="nba-sel" id="nba-grid-cat" aria-label="Stat category">' + catOpts + '</select>' +
      '<select class="nba-sel" id="nba-grid-game" aria-label="Game filter">' + gameOpts + '</select>' +
      (() => { const lc = Object.values(d.players).filter(p => p.has_log).length, tc = Object.keys(d.players).length; return lc === tc ? '<span class="nba-toggle on" title="All players on today\'s slate have full multi-season game logs">All ' + lc + ' Players Logged</span>' : '<label class="nba-toggle ' + (state.logsOnly ? 'on' : '') + '"><input type="checkbox" id="nba-grid-logs"' + (state.logsOnly ? ' checked' : '') + '> Logs Only (' + lc + '/' + tc + ')</label>'; })() +
      '<span class="nba-count">' + rows.length + ' props</span>' +
      '</div>';

    html += '<div class="nba-table-wrap"><table class="nba-tbl"><thead><tr>' +
      '<th class="' + thCls('edge') + '" data-sort="edge">Shark Edge' + arrow('edge') + '</th>' +
      '<th class="' + thCls('team') + '" data-sort="team">Team' + arrow('team') + '</th>' +
      '<th class="' + thCls('pos') + '" data-sort="pos">Pos' + arrow('pos') + '</th>' +
      '<th class="' + thCls('player', 'l') + '" data-sort="player">Player' + arrow('player') + '</th>' +
      '<th class="' + thCls('prop', 'l') + '" data-sort="prop">Prop' + arrow('prop') + '</th>' +
      '<th class="' + thCls('proj') + '" data-sort="proj">Proj' + arrow('proj') + '</th>' +
      '<th class="' + thCls('l5_avg') + '" data-sort="l5_avg">L5 Avg' + arrow('l5_avg') + '</th>' +
      '<th class="' + thCls('l10_avg') + '" data-sort="l10_avg">L10 Avg' + arrow('l10_avg') + '</th>' +
      '<th class="' + thCls('odds') + '" data-sort="odds">Odds' + arrow('odds') + '</th>' +
      '<th class="' + thCls('streak') + '" data-sort="streak">Streak' + arrow('streak') + '</th>' +
      '<th class="' + thCls('dvp') + '" data-sort="dvp"><span class="nba-th-dvp">Matchup' + arrow('dvp') +
      ' <select id="nba-dvp-win" aria-label="Matchup window">' +
      '<option value="season"' + (state.dvpWindow === 'season' ? ' selected' : '') + '>Szn</option>' +
      '<option value="last_10"' + (state.dvpWindow === 'last_10' ? ' selected' : '') + '>L10</option>' +
      '<option value="last_5"' + (state.dvpWindow === 'last_5' ? ' selected' : '') + '>L5</option>' +
      '</select></span></th>' +
      '<th class="' + thCls('s25_pct') + '" data-sort="s25_pct">\'25-\'26' + arrow('s25_pct') + '</th>' +
      '<th class="' + thCls('s26_pct') + '" data-sort="s26_pct">\'26-\'27' + arrow('s26_pct') + '</th>' +
      '<th class="' + thCls('h2h_pct') + '" data-sort="h2h_pct">H2H' + arrow('h2h_pct') + '</th>' +
      '<th class="' + thCls('l5_pct') + '" data-sort="l5_pct">L5' + arrow('l5_pct') + '</th>' +
      '<th class="' + thCls('l10_pct') + '" data-sort="l10_pct">L10' + arrow('l10_pct') + '</th>' +
      '<th class="' + thCls('l20_pct') + '" data-sort="l20_pct">L20' + arrow('l20_pct') + '</th>' +
      '</tr></thead><tbody>';

    if (!rows.length) {
      html += '<tr><td colspan="17" class="nba-empty">No props match your current filters.</td></tr>';
    } else {
      const limit = Math.min(rows.length, 300);
      for (let i = 0; i < limit; i++) {
        const r = rows[i];
        const tm = d.teams[r.pl.team] || {};
        // Ring: StatRankings edge if available, else L10 hit rate
        let ringHtml = '';
        if (r.mk.edge != null) {
          const isFav = r.mk.edge_side === state.side;
          const col = isFav ? (r.mk.edge >= 10 ? '#4ade80' : '#2bc4ae') : '#f2b632';
          const lbl = (isFav ? '+' : '') + r.mk.edge.toFixed(0) + '%';
          ringHtml = gaugeSVG(Math.min(r.mk.edge, 20), 20, col, lbl, isFav ? 'EDGE' : r.mk.edge_side.toUpperCase() + ' EDG');
        } else if (r.l10.pct != null) {
          const col = r.l10.pct >= 70 ? '#4ade80' : r.l10.pct >= 50 ? '#f2b632' : '#f87171';
          ringHtml = gaugeSVG(r.l10.pct, 100, col, r.l10.pct + '%', 'L10');
        } else {
          ringHtml = '<span class="nba-num-dim">—</span>';
        }

        const projGood = r.mk.proj != null && ((state.side === 'o' && r.mk.proj > r.line) || (state.side === 'u' && r.mk.proj < r.line));
        const projCls = r.mk.proj == null ? 'nba-num-dim' : (projGood ? 'nba-num-good' : 'nba-num-bad');

        const l5Good = r.l5.avg != null && ((state.side === 'o' && r.l5.avg > r.line) || (state.side === 'u' && r.l5.avg < r.line));
        const l5Cls = r.l5.avg == null ? 'nba-num-dim' : (l5Good ? 'nba-num-good' : 'nba-num-bad');

        const l10Good = r.l10.avg != null && ((state.side === 'o' && r.l10.avg > r.line) || (state.side === 'u' && r.l10.avg < r.line));
        const l10Cls = r.l10.avg == null ? 'nba-num-dim' : (l10Good ? 'nba-num-good' : 'nba-num-bad');

        const oddsHtml = r.price != null
          ? '<span class="nba-odds-pill">' + fmtOdds(r.price) + (r.book ? '<span class="nba-book-tag">' + esc(bookShort(r.book)) + '</span>' : '') + '</span>'
          : '<span class="nba-num-dim">—</span>';

        const dvpHtml = r.dvp
          ? '<div class="nba-mcell"><span class="nba-mcell-lbl">' + esc(r.pl.opponent) + ' vs ' + esc(r.pl.position) + '</span>' +
            '<span class="nba-rk ' + r.dvp.cls + '">#' + r.dvp.rank + '</span></div>'
          : '<span class="nba-num-dim">—</span>';

        html += '<tr data-open-player="' + esc(r.slug) + '" data-open-prop="' + esc(r.mKey) + '">' +
          '<td>' + ringHtml + '</td>' +
          '<td><span class="nba-team-cell">' + (tm.logo ? '<img src="' + esc(tm.logo) + '" alt="' + esc(r.pl.team) + '" loading="lazy">' : '') + esc(r.pl.team) + '</span></td>' +
          '<td><span class="nba-pos-badge">' + esc(r.pl.position) + '</span></td>' +
          '<td class="l"><div class="nba-player-cell"><div class="nba-av"><img src="' + esc(r.pl.headshot) + '" alt="' + esc(r.pl.name) + '" loading="lazy"></div>' +
          '<div><div class="nba-pname">' + esc(r.pl.name) + '</div><div class="nba-psub">' + esc(r.pl.home ? 'vs ' : '@ ') + esc(r.pl.opponent) + (r.pl.has_log ? '' : ' · no log') + '</div></div></div></td>' +
          '<td class="l nba-prop-cell"><span class="nba-prop-side ' + state.side + '">' + state.side + '</span>' + esc(r.line) + ' ' + esc(propLabel(r.mKey, r.mk.label)) + '</td>' +
          '<td class="' + projCls + '">' + fmtNum(r.mk.proj) + '</td>' +
          '<td class="' + l5Cls + '">' + fmtNum(r.l5.avg) + '</td>' +
          '<td class="' + l10Cls + '">' + fmtNum(r.l10.avg) + '</td>' +
          '<td>' + oddsHtml + '</td>' +
          '<td><span class="nba-streak ' + (r.streak >= 3 ? 'hot' : 'cold') + '">' + (r.pl.has_log ? r.streak : '—') + '</span></td>' +
          '<td>' + dvpHtml + '</td>' +
          renderHitCell(r.s25) +
          renderHitCell(r.s26) +
          renderHitCell(r.h2h) +
          renderHitCell(r.l5) +
          renderHitCell(r.l10) +
          renderHitCell(r.l20) +
          '</tr>';
      }
      if (rows.length > limit) {
        html += '<tr><td colspan="17" class="nba-empty">Showing top ' + limit + ' of ' + rows.length + ' props — narrow by search, game, or category to see more.</td></tr>';
      }
    }
    html += '</tbody></table></div>';
    return html;
  }

  /* ===================== PLAYER RESEARCH VIEW ===================== */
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

  function renderBarChartSVG(games, propType, line, side, pos) {
    if (!games.length) {
      return '<div class="nba-empty">No games match this window and filter combination.</div>';
    }
    const f = state.fieldIdx;
    const dvpKey = propDvpKey(propType);
    const vals = games.map(g => statVal(g, propType) ?? 0);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const maxVal = Math.max(line * 1.25, ...vals, 4);

    const n = games.length;
    const minBarSlot = n > 24 ? 30 : n > 14 ? 38 : 56;
    const padL = 36, padR = 46, padT = state.showDvp ? 36 : 22, padB = 42;
    const plotW = Math.max(580, n * minBarSlot);
    const W = padL + plotW + padR;
    const H = 268;
    const plotH = H - padT - padB;

    const yOf = v => padT + plotH - (Math.max(0, v) / maxVal) * plotH;

    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="' + (n > 14 ? 'width:' + W + 'px;max-width:none;' : 'width:100%;') + '" aria-label="Game log chart">';

    // Horizontal grid lines
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const tv = (maxVal / ticks) * i;
      const y = yOf(tv);
      svg += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="rgba(42,66,88,.45)" stroke-width="1"/>';
      svg += '<text x="' + (padL - 6) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" fill="#6d8497" font-size="10">' + Math.round(tv) + '</text>';
    }

    // Bars
    const slot = plotW / n;
    const barW = Math.max(10, Math.min(34, slot * 0.62));
    for (let i = 0; i < n; i++) {
      const g = games[i];
      const v = vals[i];
      const cx = padL + slot * i + slot / 2;
      const x = cx - barW / 2;
      const y = yOf(v);
      const bh = Math.max(3, padT + plotH - y);
      const isPush = v === line;
      const hit = !isPush && ((side === 'o' && v > line) || (side === 'u' && v < line));
      const fill = isPush ? '#f2b632' : (hit ? '#34d399' : '#e05a5a');

      const opp = g[f.opp];
      const dvp = state.showDvp ? getDvpEntry(dvpKey, pos, opp, 'season') : null;
      const dvpCol = dvp ? (dvp.cls === 'g' ? '#4ade80' : dvp.cls === 'a' ? '#f2b632' : '#f87171') : '#6d8497';

      svg += '<g class="nba-bar-g" data-gidx="' + i + '">';
      svg += '<rect class="nba-bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="4" fill="' + fill + '" fill-opacity="0.88"/>';
      // Value label
      svg += '<text x="' + cx.toFixed(1) + '" y="' + (y - 5).toFixed(1) + '" text-anchor="middle" fill="#e9f0f5" font-size="11" font-weight="600">' + v + '</text>';
      // DvP Rank badge above bar
      if (state.showDvp && dvp) {
        const ry = Math.max(13, y - 19);
        svg += '<text x="' + cx.toFixed(1) + '" y="' + ry.toFixed(1) + '" text-anchor="middle" fill="' + dvpCol + '" font-size="9.5" font-weight="600">#' + dvp.rank + '</text>';
      }
      // Opponent + Date
      if (true) {
        const prefix = g[f.home] ? 'vs ' : '@ ';
        svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 22) + '" text-anchor="middle" fill="#9fb4c4" font-size="9.5" font-weight="600">' + (n <= 15 ? prefix : '') + esc(opp) + '</text>';
        svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 9) + '" text-anchor="middle" fill="#5d7385" font-size="8.5">' + esc(fmtDateShort(g[f.date])) + '</text>';
      }
      svg += '</g>';
    }

    // Average line (toggleable)
    if (state.showAvg) {
      const ay = yOf(avg);
      svg += '<line x1="' + padL + '" y1="' + ay.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + ay.toFixed(1) + '" stroke="#2bc4ae" stroke-width="1.6" stroke-dasharray="4 4"/>';
      svg += '<rect x="' + (W - padR + 3) + '" y="' + (ay - 9).toFixed(1) + '" width="40" height="18" rx="4" fill="#10272a" stroke="#2bc4ae" stroke-width="1"/>';
      svg += '<text x="' + (W - padR + 23) + '" y="' + (ay + 3.5).toFixed(1) + '" text-anchor="middle" fill="#2bc4ae" font-size="9.5" font-weight="600">' + avg.toFixed(1) + '</text>';
    }

    // Active Prop Line
    const ly = yOf(line);
    svg += '<line x1="' + padL + '" y1="' + ly.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + ly.toFixed(1) + '" stroke="#f2b632" stroke-width="2" stroke-dasharray="6 3"/>';
    svg += '<rect x="' + (W - padR + 3) + '" y="' + (ly - 9).toFixed(1) + '" width="40" height="18" rx="4" fill="#f2b632"/>';
    svg += '<text x="' + (W - padR + 23) + '" y="' + (ly + 3.5).toFixed(1) + '" text-anchor="middle" fill="#070d14" font-size="10" font-weight="700">' + line + '</text>';

    svg += '</svg>';
    return svg;
  }

  function buildAltLadder(games, propType, activeLine, side) {
    const lowStep = activeLine < 6 || ['player_threes', 'player_steals', 'player_blocks', 'player_turnovers'].includes(propType);
    const step = lowStep ? 0.5 : 1;
    let start = activeLine - 3 * step;
    if (start < 0.5) start = 0.5;
    const lines = [];
    for (let i = 0; i < 7; i++) {
      const lv = Math.round((start + i * step) * 10) / 10;
      const st = calcStats(games, propType, lv, side);
      lines.push({ line: lv, pct: st.pct, odds: impliedFairOdds(st.pct), active: Math.abs(lv - activeLine) < 0.01 });
    }
    return lines;
  }

  function renderPlayerResearch() {
    const d = state.data;
    const pl = d.players[state.playerSlug];
    if (!pl) { state.view = 'grid'; return renderPropsGrid(); }

    const game = state.gamesById[pl.game_id];
    const tm = d.teams[pl.team] || {};
    const oppTm = d.teams[pl.opponent] || {};
    const mk = pl.markets[state.propType] || Object.values(pl.markets)[0];
    const propType = pl.markets[state.propType] ? state.propType : Object.keys(pl.markets)[0];
    const line = state.activeLine != null ? state.activeLine : (mk ? mk.line : 0.5);
    const side = state.pSide;

    const rawLog = getLog(pl.slug);
    const filteredLog = applyQuickFilters(rawLog, state.filters);
    const winGames = getWindowGames(filteredLog, pl.opponent, state.window);
    const winStats = calcStats(winGames, propType, line, side);

    const f = state.fieldIdx;
    const avgMin = winGames.length
      ? winGames.reduce((s, g) => s + (g[f.minutes] || 0), 0) / winGames.length
      : null;

    // 1. Left Slim Player Rail (60 players with logs, sorted by max PRA/PTS line)
    const railPlayers = Object.values(d.players)
      .filter(p => p.has_log)
      .sort((a, b) => {
        const pa = (a.markets.player_points && a.markets.player_points.line) || 0;
        const pb = (b.markets.player_points && b.markets.player_points.line) || 0;
        return pb - pa;
      });

    let railHtml = '<aside class="nba-rail" aria-label="Featured players">' +
      '<button class="nba-rail-search" id="nba-rail-open" title="Quick jump to player">' +
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '</button>';
    railPlayers.forEach(rp => {
      const rtm = d.teams[rp.team] || {};
      railHtml += '<button class="nba-rail-item' + (rp.slug === pl.slug ? ' on' : '') + '" data-rail-slug="' + esc(rp.slug) + '" title="' + esc(rp.name + ' (' + rp.team + ' ' + rp.position + ')') + '">' +
        '<img class="head" src="' + esc(rp.headshot) + '" alt="' + esc(rp.name) + '" loading="lazy">' +
        (rtm.logo ? '<img class="tm" src="' + esc(rtm.logo) + '" alt="' + esc(rp.team) + '" loading="lazy">' : '') +
        '</button>';
    });
    railHtml += '</aside>';

    // Matchup & Odds line in header
    let gameLine = (pl.home ? 'vs ' : '@ ') + pl.opponent;
    if (game) {
      const tip = game.tip_et.replace(/^\d{4}-\d{2}-\d{2}\s+/, '');
      gameLine += ' · ' + tip;
      if (game.odds && game.odds.total != null) {
        const sp = pl.home ? game.odds.spread_home : game.odds.spread_away;
        const spStr = sp != null ? (sp > 0 ? '+' + sp : String(sp)) : '';
        gameLine += ' · O/U ' + game.odds.total + (spStr ? ' · ' + pl.team + ' ' + spStr : '');
      }
    }

    // Best book & price for active side
    const bestPrice = mk ? (side === 'o' ? mk.over_price : mk.under_price) : null;
    const bestBook = mk ? (side === 'o' ? mk.over_book : mk.under_book) : null;
    const hitColor = winStats.pct == null ? 'var(--dim)' : (winStats.pct >= 60 ? '#4ade80' : winStats.pct >= 50 ? '#f2b632' : '#f87171');
    const projDiff = (mk && mk.proj != null) ? (mk.proj - line) : null;
    const projGood = projDiff != null && ((side === 'o' && projDiff > 0) || (side === 'u' && projDiff < 0));
    const edgeStr = (mk && mk.edge != null)
      ? ((mk.edge_side === side ? '+' : '') + mk.edge.toFixed(1) + '% ' + mk.edge_side.toUpperCase())
      : '—';

    // Header + 4 KPI Tiles
    const headerHtml = '<div class="nba-phead">' +
      '<div class="nba-phead-top">' +
      '<div class="nba-phead-left">' +
      '<button class="nba-back-btn no-capture" id="nba-back-props">← Back to Props</button>' +
      '<div class="nba-big-av"><img src="' + esc(pl.headshot) + '" alt="' + esc(pl.name) + '"></div>' +
      '<div>' +
      '<div class="nba-phead-name">' + esc(pl.name) + ' <span class="nba-pos-badge">' + esc(pl.position) + '</span></div>' +
      '<div class="nba-phead-meta">' +
      (tm.logo ? '<img src="' + esc(tm.logo) + '" alt="' + esc(pl.team) + '">' : '') +
      '<b>' + esc(pl.team) + '</b> ' + esc(gameLine) +
      '</div></div></div>' +
      '<div class="nba-phead-actions no-capture">' +
      '<button class="nba-act-btn primary" id="nba-copy-img">Copy Image</button>' +
      '<button class="nba-act-btn" id="nba-share-link">Share Link</button>' +
      '</div></div>' +
      '<div class="nba-kpis">' +
      '<div class="nba-kpi"><div class="nba-kpi-lbl">Hit Rate (' + esc(state.window) + ')</div>' +
      '<div class="nba-kpi-val" style="color:' + hitColor + '">' + (winStats.pct != null ? winStats.pct + '%' : '—') + '</div>' +
      '<div class="nba-kpi-sub">' + (winStats.total ? winStats.hits + ' of ' + winStats.total + ' · Avg ' + fmtNum(winStats.avg) : 'No games') + '</div></div>' +
      '<div class="nba-kpi"><div class="nba-kpi-lbl">StatRankings Proj</div>' +
      '<div class="nba-kpi-val" style="color:' + (projDiff == null ? 'var(--dim)' : (projGood ? '#4ade80' : '#f87171')) + '">' + fmtNum(mk && mk.proj) + '</div>' +
      '<div class="nba-kpi-sub">' + (projDiff != null ? (projDiff >= 0 ? '+' : '') + projDiff.toFixed(1) + ' vs line' : 'Projection N/A') + '</div></div>' +
      '<div class="nba-kpi"><div class="nba-kpi-lbl">Line &amp; Best Book</div>' +
      '<div class="nba-kpi-val">' + (side === 'o' ? 'o' : 'u') + esc(line) + ' <span style="font-size:15px;color:var(--teal)">' + fmtOdds(bestPrice) + '</span></div>' +
      '<div class="nba-kpi-sub">' + esc(bookFull(bestBook)) + '</div></div>' +
      '<div class="nba-kpi"><div class="nba-kpi-lbl">Edge &amp; Avg Min</div>' +
      '<div class="nba-kpi-val" style="color:var(--teal)">' + esc(edgeStr) + '</div>' +
      '<div class="nba-kpi-sub">Avg ' + fmtNum(avgMin) + ' MIN (' + winGames.length + 'g)</div></div>' +
      '</div></div>';

    // Quick Filter Chips with live game counts
    const countWith = patch => applyQuickFilters(rawLog, { ...state.filters, ...patch }).length;
    const anyFilter = !!(state.filters.venue || state.filters.rest || state.filters.result || state.filters.min25 || state.filters.s26Only);
    const qchips = [
      { id: 'venue:home', lbl: 'Home', on: state.filters.venue === 'home', n: countWith({ venue: 'home' }) },
      { id: 'venue:away', lbl: 'Away', on: state.filters.venue === 'away', n: countWith({ venue: 'away' }) },
      { id: 'rest:1plus', lbl: '1+ Days Rest', on: state.filters.rest === '1plus', n: countWith({ rest: '1plus' }) },
      { id: 'rest:b2b', lbl: '0d Rest (B2B)', on: state.filters.rest === 'b2b', n: countWith({ rest: 'b2b' }) },
      { id: 'result:win', lbl: 'Wins', on: state.filters.result === 'win', n: countWith({ result: 'win' }) },
      { id: 'result:loss', lbl: 'Losses', on: state.filters.result === 'loss', n: countWith({ result: 'loss' }) },
      { id: 'min25', lbl: '25+ Min', on: state.filters.min25, n: countWith({ min25: true }) },
      { id: 's26Only', lbl: '2026-27 Only', on: state.filters.s26Only, n: countWith({ s26Only: true }) },
    ];
    let qfHtml = '<div class="nba-qfilters no-capture">';
    qchips.forEach(c => {
      qfHtml += '<button class="nba-qchip' + (c.on ? ' on' : '') + '" data-qchip="' + c.id + '">' + esc(c.lbl) + ' <span>' + c.n + '</span></button>';
    });
    if (anyFilter) qfHtml += '<button class="nba-qchip reset" data-qchip="reset">Reset</button>';
    qfHtml += '</div>';

    // Stat Pills with live Hit-Rate % badges
    let pillsHtml = '<div class="nba-stat-pills">';
    CORE_MARKETS.forEach(cm => {
      const pm = pl.markets[cm.key];
      if (!pm) return;
      const pLine = cm.key === propType ? line : pm.line;
      const st = calcStats(winGames, cm.key, pLine, side);
      const col = hrStyle(st.pct);
      pillsHtml += '<button class="nba-spill' + (cm.key === propType ? ' on' : '') + '" data-stat-pill="' + cm.key + '">' +
        '<span>' + esc(cm.label) + '</span>' +
        '<span class="nba-spill-pct" style="background:' + col.chipBg + ';color:' + col.fg + '">' + (st.pct != null ? st.pct + '%' : '—') + '</span>' +
        '</button>';
    });
    pillsHtml += '</div>';

    // Left Column: Chart Card
    const winTabs = [
      { k: 'L5', l: 'L5' }, { k: 'L10', l: 'L10' }, { k: 'L20', l: 'L20' },
      { k: 'S26', l: 'Season' }, { k: 'H2H', l: 'H2H' }, { k: 'ALL', l: 'All' },
    ];
    const svgHtml = renderBarChartSVG(winGames, propType, line, side, pl.position);
    const altLadder = buildAltLadder(winGames, propType, line, side);

    let altHtml = '<div class="nba-alt-head"><b>Alternate Lines</b><span>' + (side === 'o' ? 'Over' : 'Under') + ' · ' + esc(state.window) + ' Hit Rate · Fair Odds</span></div>' +
      '<div class="nba-alt-ladder">';
    altLadder.forEach(a => {
      altHtml += '<button class="nba-alt-tile' + (a.active ? ' on' : '') + '" style="' + altTileStyle(a.pct) + '" data-alt-line="' + a.line + '">' +
        '<div class="nba-alt-line">' + a.line + '</div>' +
        '<div class="nba-alt-pct">' + (a.pct != null ? a.pct + '%' : '—') + '</div>' +
        '<div class="nba-alt-odds">' + esc(a.odds) + '</div>' +
        '</button>';
    });
    altHtml += '</div>';

    // Hit-Rate Summary Tiles (\'25-\'26, \'26-\'27, H2H, L5, L10, L20)
    const sl = sliceGames(filteredLog, pl.opponent);
    const tileDefs = [
      { k: 'S25', l: '\'25-\'26', gs: sl.s25 },
      { k: 'S26', l: '\'26-\'27', gs: sl.s26 },
      { k: 'H2H', l: 'H2H vs ' + pl.opponent, gs: sl.h2h },
      { k: 'L5',  l: 'L5', gs: sl.l5 },
      { k: 'L10', l: 'L10', gs: sl.l10 },
      { k: 'L20', l: 'L20', gs: sl.l20 },
    ];
    let tilesHtml = '<div class="nba-hr-tiles">';
    tileDefs.forEach(td => {
      const st = calcStats(td.gs, propType, line, side);
      const col = hrStyle(st.pct);
      tilesHtml += '<button class="nba-hr-tile' + (state.window === td.k ? ' on' : '') + '" data-win="' + td.k + '" style="background:' + (st.pct != null ? col.bg : 'var(--bg2)') + '">' +
        '<div class="nba-hr-tlbl">' + esc(td.l) + '</div>' +
        '<div class="nba-hr-tfrac">' + (st.total ? st.hits + '/' + st.total : '0/0') + '</div>' +
        '<div class="nba-hr-tpct" style="color:' + col.fg + '">' + (st.pct != null ? st.pct + '%' : '—') + '</div>' +
        '</button>';
    });
    tilesHtml += '</div>';

    const chartCardHtml = '<div class="nba-card" id="nba-chart-card">' +
      '<div class="nba-chart-top">' +
      '<div class="nba-chart-title">' +
      '<div class="nba-seg">' +
      '<button data-pside="o" class="' + (side === 'o' ? 'on-over' : '') + '">Over</button>' +
      '<button data-pside="u" class="' + (side === 'u' ? 'on-under' : '') + '">Under</button>' +
      '</div>' +
      '<div class="nba-chart-prop">' + esc(line) + ' ' + esc(propLabel(propType, mk && mk.label)) + '</div>' +
      '</div>' +
      '<div class="nba-line-adj no-capture" aria-label="Adjust line">' +
      '<button data-adj="-0.5" title="Decrease line by 0.5">−</button>' +
      '<span>' + esc(line) + '</span>' +
      '<button data-adj="0.5" title="Increase line by 0.5">+</button>' +
      '</div></div>' +
      '<div class="nba-chart-sub no-capture">' +
      '<div class="nba-win-tabs">' +
      winTabs.map(w => '<button data-win="' + w.k + '" class="' + (state.window === w.k ? 'on' : '') + '">' + w.l + '</button>').join('') +
      '</div>' +
      '<div class="nba-chart-toggles">' +
      '<button class="nba-ctog' + (state.showAvg ? ' on' : '') + '" data-ctog="avg">Avg ' + fmtNum(winStats.avg) + '</button>' +
      '<button class="nba-ctog' + (state.showDvp ? ' on' : '') + '" data-ctog="dvp">DvP Rank</button>' +
      '</div></div>' +
      '<div class="nba-svg-wrap" id="nba-chart-svg">' + svgHtml + '</div>' +
      altHtml +
      tilesHtml +
      '</div>';

    // Right Column: 3-tab Sidebar (Matchup | Splits | Books & Edge)
    const sideBody = renderSidebarBody(pl, propType, mk, line, side, rawLog, oppTm);
    const sidebarHtml = '<div class="nba-card">' +
      '<div class="nba-side-tabs">' +
      '<button data-sidetab="matchup" class="' + (state.sideTab === 'matchup' ? 'on' : '') + '">Matchup</button>' +
      '<button data-sidetab="splits" class="' + (state.sideTab === 'splits' ? 'on' : '') + '">Splits</button>' +
      '<button data-sidetab="books" class="' + (state.sideTab === 'books' ? 'on' : '') + '">Books &amp; Edge</button>' +
      '</div>' +
      sideBody +
      '</div>';

    // Quick-jump modal for player rail
    let modalHtml = '';
    if (state.railModal) {
      const rq = state.railQuery.toLowerCase();
      const opts = Object.values(d.players)
        .filter(p => !rq || p.name.toLowerCase().includes(rq) || p.team.toLowerCase().includes(rq))
        .sort((a, b) => (b.has_log ? 1 : 0) - (a.has_log ? 1 : 0) || a.name.localeCompare(b.name))
        .slice(0, 35);
      modalHtml = '<div class="nba-rail-popover" id="nba-rail-backdrop"><div class="nba-rail-modal">' +
        '<input type="search" id="nba-rail-q" placeholder="Jump to any NBA player…" value="' + esc(state.railQuery) + '" autofocus>' +
        '<div class="nba-rail-list">' +
        opts.map(op => '<button class="nba-rail-opt" data-rail-slug="' + esc(op.slug) + '">' +
          '<div class="nba-av"><img src="' + esc(op.headshot) + '" alt=""></div>' +
          '<div><div class="nba-pname">' + esc(op.name) + '</div><div class="nba-psub">' + esc(op.team + ' · ' + op.position + (op.has_log ? '' : ' · no log')) + '</div></div>' +
          '</button>').join('') +
        '</div></div></div>';
    }

    return '<div class="nba-research-layout">' +
      railHtml +
      '<div id="nba-export-root" data-player-name="' + esc(pl.name) + '" data-prop-label="' + esc(propLabel(propType, mk && mk.label)) + '">' +
      headerHtml +
      qfHtml +
      pillsHtml +
      '<div class="nba-work">' + chartCardHtml + sidebarHtml + '</div>' +
      '</div>' +
      '</div>' + modalHtml;
  }

  function renderSidebarBody(pl, propType, mk, line, side, rawLog, oppTm) {
    if (state.sideTab === 'matchup') {
      const pos = state.sideDvpPos || pl.position;
      const win = state.sideDvpWin;
      const box = (statKey, lbl) => {
        const e = getDvpEntry(statKey, pos, pl.opponent, win);
        return '<div class="nba-dvp-box"><div class="nba-dvp-stat">' + lbl + '</div>' +
          '<div class="nba-dvp-val">' + (e ? fmtNum(e.value) : '—') + '</div>' +
          '<span class="nba-rk ' + (e ? e.cls : 'n') + '">' + (e ? '#' + e.rank : '—') + '</span></div>';
      };
      return '<div class="nba-dvp-head">' +
        '<div class="nba-dvp-title">' +
        (oppTm.logo ? '<img src="' + esc(oppTm.logo) + '" alt="' + esc(pl.opponent) + '">' : '') +
        '<span>' + esc(pl.opponent) + ' Defense Allowed vs ' + esc(pos) + '</span></div></div>' +
        '<div class="nba-dvp-controls">' +
        '<div class="nba-seg">' +
        ['season', 'last_10', 'last_5'].map(w => '<button data-sdvp-win="' + w + '" class="' + (win === w ? 'on' : '') + '">' + (w === 'season' ? 'Season' : w === 'last_10' ? 'L10' : 'L5') + '</button>').join('') +
        '</div>' +
        '<div class="nba-seg">' +
        ['PG', 'SG', 'SF', 'PF', 'C'].map(p => '<button data-sdvp-pos="' + p + '" class="' + (pos === p ? 'on' : '') + '">' + p + '</button>').join('') +
        '</div></div>' +
        '<div class="nba-dvp-group-lbl">Scoring</div>' +
        '<div class="nba-dvp-grid two">' + box('points', 'PTS') + box('threes', '3PM') + '</div>' +
        '<div class="nba-dvp-group-lbl">Playmaking &amp; Boards</div>' +
        '<div class="nba-dvp-grid">' + box('rebounds', 'REB') + box('assists', 'AST') + box('pra', 'PRA') + '</div>' +
        '<div class="nba-dvp-group-lbl">Defense</div>' +
        '<div class="nba-dvp-grid">' + box('steals', 'STL') + box('blocks', 'BLK') + box('turnovers', 'TOV') + '</div>' +
        '<div class="nba-legend" style="margin-top:12px">' +
        '<span><i class="nba-dot g"></i>#1–10 Best Matchup</span>' +
        '<span><i class="nba-dot a"></i>#11–20 Neutral</span>' +
        '<span><i class="nba-dot r"></i>#21–30 Tough Defense</span>' +
        '</div>';
    }

    if (state.sideTab === 'splits') {
      const f = state.fieldIdx;
      const row = (lbl, gs) => {
        const st = calcStats(gs, propType, line, side);
        const min = gs.length ? gs.reduce((s, g) => s + (g[f.minutes] || 0), 0) / gs.length : null;
        const c = hrStyle(st.pct);
        return '<tr><td>' + esc(lbl) + '</td><td>' + gs.length + '</td><td>' + fmtNum(min) + '</td><td><b>' + fmtNum(st.avg) + '</b></td>' +
          '<td style="color:' + c.fg + ';font-weight:600">' + (st.pct != null ? st.pct + '%' : '—') + '</td></tr>';
      };
      const sl = sliceGames(rawLog, pl.opponent);
      const splits = [
        ['Season \'26-\'27', sl.s26],
        ['Last 10 Games', sl.l10],
        ['Last 5 Games', sl.l5],
        ['Home', rawLog.filter(g => g[f.home] === 1)],
        ['Away', rawLog.filter(g => g[f.home] === 0)],
        ['Team Wins', rawLog.filter(g => g[f.win] === 1)],
        ['Team Losses', rawLog.filter(g => g[f.win] === 0)],
        ['0d Rest (B2B)', rawLog.filter(g => g[f.rest_days] === 0)],
        ['1 Day Rest', rawLog.filter(g => g[f.rest_days] === 1)],
        ['2+ Days Rest', rawLog.filter(g => g[f.rest_days] != null && g[f.rest_days] >= 2)],
      ];
      return '<table class="nba-mini"><thead><tr><th>Split</th><th>GP</th><th>Min</th><th>Avg</th><th>Hit %</th></tr></thead><tbody>' +
        splits.map(s => row(s[0], s[1])).join('') +
        '</tbody></table>';
    }

    // Books & Edge tab
    const overP = mk ? fmtOdds(mk.over_price) : '—';
    const underP = mk ? fmtOdds(mk.under_price) : '—';
    const evStr = (mk && mk.edge_ev != null) ? ((mk.edge_ev >= 0 ? '+' : '') + (mk.edge_ev * 100).toFixed(1) + '%') : '—';
    const probStr = (mk && mk.edge_our_probability != null) ? (mk.edge_our_probability * 100).toFixed(1) + '%' : '—';

    let html = '<div class="nba-books-grid">' +
      '<div class="nba-book-card"><div class="nba-book-card-lbl">Best Over ' + esc(mk && mk.line) + '</div>' +
      '<div class="nba-book-card-val" style="color:#4ade80">' + overP + '</div>' +
      '<div class="nba-book-card-sub">' + esc(bookFull(mk && mk.over_book)) + '</div></div>' +
      '<div class="nba-book-card"><div class="nba-book-card-lbl">Best Under ' + esc(mk && mk.line) + '</div>' +
      '<div class="nba-book-card-val" style="color:#f87171">' + underP + '</div>' +
      '<div class="nba-book-card-sub">' + esc(bookFull(mk && mk.under_book)) + '</div></div>' +
      '<div class="nba-book-card"><div class="nba-book-card-lbl">StatRankings Edge</div>' +
      '<div class="nba-book-card-val" style="color:var(--teal)">' + (mk && mk.edge != null ? '+' + mk.edge.toFixed(1) + '% ' + mk.edge_side.toUpperCase() : '—') + '</div>' +
      '<div class="nba-book-card-sub">Proj ' + fmtNum(mk && mk.proj) + ' · Prob ' + probStr + '</div></div>' +
      '<div class="nba-book-card"><div class="nba-book-card-lbl">Fair Odds / EV</div>' +
      '<div class="nba-book-card-val">' + fmtOdds(mk && mk.edge_fair_price) + '</div>' +
      '<div class="nba-book-card-sub">EV ' + evStr + '</div></div>' +
      '</div>';

    html += '<div class="nba-dvp-group-lbl">All Posted Markets</div>' +
      '<table class="nba-mini"><thead><tr><th>Market</th><th>Line</th><th>Over</th><th>Under</th><th>Proj</th><th>Edge</th></tr></thead><tbody>';
    Object.keys(pl.markets).forEach(k => {
      const m = pl.markets[k];
      html += '<tr class="clickrow" data-stat-pill="' + esc(k) + '">' +
        '<td>' + esc(propLabel(k, m.label)) + '</td>' +
        '<td><b>' + esc(m.line) + '</b></td>' +
        '<td>' + fmtOdds(m.over_price) + '</td>' +
        '<td>' + fmtOdds(m.under_price) + '</td>' +
        '<td>' + fmtNum(m.proj) + '</td>' +
        '<td style="color:var(--teal)">' + (m.edge != null ? '+' + m.edge.toFixed(1) + '% ' + m.edge_side.toUpperCase() : '—') + '</td>' +
        '</tr>';
    });
    html += '</tbody></table>';
    return html;
  }

  /* ===================== DEFENSIVE MATCHUPS TAB ===================== */
  function renderDefensiveMatchups() {
    const d = state.data;
    const activeStat = state.defStat;
    const activeProp = DVP_MAP[activeStat].prop;
    const positions = state.defPos === 'ALL' ? ['PG', 'SG', 'SF', 'PF', 'C'] : [state.defPos];

    // Check if any player on the slate has a line for activeProp (e.g. turnovers has 0 lines tonight)
    const anyLineForProp = Object.values(d.players).some(p => p.markets && p.markets[activeProp]);

    // Build team -> opposing game mapping for tonight\'s slate
    const slateGames = d.games.filter(g => state.defGame === 'all' || g.id === state.defGame);
    const matchups = [];
    slateGames.forEach(g => {
      matchups.push({ defTeam: g.home, offTeam: g.away, game: g });
      matchups.push({ defTeam: g.away, offTeam: g.home, game: g });
    });

    const rows = [];
    matchups.forEach(m => {
      positions.forEach(pos => {
        const oppPlayers = Object.values(d.players).filter(p => p.team === m.offTeam && p.position === pos);
        let filtered = oppPlayers;
        if (state.defOnlyLines && anyLineForProp) {
          filtered = oppPlayers.filter(p => p.markets && p.markets[activeProp]);
        }
        if (!filtered.length && !state.defOnlyLines) {
          // still show defense row with no player
          filtered = [null];
        } else if (!filtered.length && state.defOnlyLines && !anyLineForProp) {
          filtered = oppPlayers.slice(0, 1);
        }

        // Sort players by line or points line descending, take top 2 per team/pos if ALL else all matching
        filtered.sort((a, b) => {
          if (!a || !b) return 0;
          const la = (a.markets[activeProp] && a.markets[activeProp].line) || (a.markets.player_points && a.markets.player_points.line) || 0;
          const lb = (b.markets[activeProp] && b.markets[activeProp].line) || (b.markets.player_points && b.markets.player_points.line) || 0;
          return lb - la;
        });

        const dvpCells = {};
        DVP_COLS.forEach(c => {
          dvpCells[c.key] = getDvpEntry(c.key, pos, m.defTeam, state.defRange);
        });

        filtered.forEach(pl => {
          let line = null, l10Avg = null, l5Avg = null, h2hAvg = null;
          if (pl) {
            line = pl.markets[activeProp] ? pl.markets[activeProp].line : null;
            if (pl.has_log) {
              const sl = sliceGames(getLog(pl.slug), m.defTeam);
              const avgOf = gs => {
                const vs = gs.map(g => statVal(g, activeProp)).filter(v => v != null);
                return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
              };
              l10Avg = avgOf(sl.l10);
              l5Avg = avgOf(sl.l5);
              h2hAvg = avgOf(sl.h2h);
            }
          }
          rows.push({
            defTeam: m.defTeam,
            offTeam: m.offTeam,
            pos,
            pl,
            line,
            l10Avg,
            l5Avg,
            h2hAvg,
            dvpCells,
            sortRank: dvpCells[activeStat] ? dvpCells[activeStat].rank : 99,
            sortVal: dvpCells[activeStat] ? dvpCells[activeStat].value : -1,
          });
        });
      });
    });

    rows.sort((a, b) => {
      const c = (a.sortRank - b.sortRank) * state.defDir;
      if (c) return c;
      return (b.line || 0) - (a.line || 0);
    });

    let gameOpts = '<option value="all">All ' + d.games.length + ' Games</option>';
    d.games.forEach(g => {
      const tip = g.tip_et.replace(/^\d{4}-\d{2}-\d{2}\s+/, '');
      gameOpts += '<option value="' + esc(g.id) + '"' + (state.defGame === g.id ? ' selected' : '') + '>' + esc(g.away + ' @ ' + g.home + ' · ' + tip) + '</option>';
    });

    let html = '<div class="nba-controls">' +
      '<div class="nba-def-pos" role="group" aria-label="Position filter">' +
      ['PG', 'SG', 'SF', 'PF', 'C', 'ALL'].map(p => '<button data-def-pos="' + p + '" class="' + (state.defPos === p ? 'on' : '') + '">' + (p === 'ALL' ? 'All' : p) + '</button>').join('') +
      '</div>' +
      '<div class="nba-seg" role="group" aria-label="Range">' +
      [['season', 'Season'], ['last_10', 'L10'], ['last_5', 'L5']].map(([v, l]) => '<button data-def-range="' + v + '" class="' + (state.defRange === v ? 'on' : '') + '">' + l + '</button>').join('') +
      '</div>' +
      '<select class="nba-sel" id="nba-def-game" aria-label="Games filter">' + gameOpts + '</select>' +
      '<label class="nba-toggle ' + (state.defShowRanks ? 'on' : '') + '"><input type="checkbox" id="nba-def-ranks"' + (state.defShowRanks ? ' checked' : '') + '> Show Rankings</label>' +
      '<label class="nba-toggle ' + (state.defOnlyLines ? 'on' : '') + '"><input type="checkbox" id="nba-def-lines"' + (state.defOnlyLines ? ' checked' : '') + '> Only Players With Lines</label>' +
      '<span class="nba-count">' + rows.length + ' matchups</span>' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;font-size:11px;color:var(--dim);">' +
      '<span>* Line, L10 Avg, L5 Avg &amp; H2H reflect the active stat column: <b style="color:var(--teal)">' + esc(DVP_MAP[activeStat].label) + '</b>. Click any stat header to sort &amp; switch.</span>' +
      '<div class="nba-legend"><span><i class="nba-dot g"></i>#1–10 Best Matchup</span><span><i class="nba-dot a"></i>#11–20 Neutral</span><span><i class="nba-dot r"></i>#21–30 Tough Defense</span></div>' +
      '</div>';

    html += '<div class="nba-table-wrap"><table class="nba-tbl"><thead><tr>' +
      '<th class="l">Defense Team</th>' +
      '<th>Pos</th>' +
      '<th class="l">Opposing Player</th>' +
      '<th>Line (' + esc(DVP_MAP[activeStat].label) + ')</th>' +
      '<th>L10 Avg</th>' +
      '<th>L5 Avg</th>' +
      '<th>H2H</th>' +
      DVP_COLS.map(c => '<th class="' + (activeStat === c.key ? 'sorted' : '') + '" data-def-stat="' + c.key + '">' + c.label + (activeStat === c.key ? (state.defDir === 1 ? ' ↑' : ' ↓') : '') + '</th>').join('') +
      '</tr></thead><tbody>';

    if (!rows.length) {
      html += '<tr><td colspan="15" class="nba-empty">No defensive matchups match your current filters.</td></tr>';
    } else {
      rows.forEach(r => {
        const dtm = d.teams[r.defTeam] || {};
        const beat = v => (r.line != null && v != null && v > r.line) ? ' class="nba-beat"' : '';
        const playerCell = r.pl
          ? '<div class="nba-player-cell"><div class="nba-av"><img src="' + esc(r.pl.headshot) + '" alt="' + esc(r.pl.name) + '" loading="lazy"></div>' +
            '<div><div class="nba-pname">' + esc(r.pl.name) + '</div><div class="nba-psub">' + esc(r.pl.team + ' · ' + r.pl.position) + '</div></div></div>'
          : '<span class="nba-num-dim">No lined player</span>';

        const dvpTds = DVP_COLS.map(c => {
          const e = r.dvpCells[c.key];
          if (!e) return '<td class="nba-num-dim">—</td>';
          if (state.defShowRanks) {
            return '<td><div class="nba-def-cell"><span class="nba-def-val ' + e.cls + '">' + fmtNum(e.value) + '</span>' +
              '<span class="nba-rk ' + e.cls + '">#' + e.rank + '</span></div></td>';
          }
          return '<td><span class="nba-def-val ' + e.cls + '">' + fmtNum(e.value) + '</span></td>';
        }).join('');

        const rowAttr = r.pl ? ' data-open-player="' + esc(r.pl.slug) + '" data-open-prop="' + esc(activeProp) + '"' : '';
        html += '<tr' + rowAttr + '>' +
          '<td class="l"><span class="nba-team-cell">' + (dtm.logo ? '<img src="' + esc(dtm.logo) + '" alt="' + esc(r.defTeam) + '" loading="lazy">' : '') + esc(dtm.name || r.defTeam) + '</span></td>' +
          '<td><span class="nba-pos-badge">' + esc(r.pos) + '</span></td>' +
          '<td class="l">' + playerCell + '</td>' +
          '<td><b>' + (r.line != null ? esc(r.line) : '—') + '</b></td>' +
          '<td' + beat(r.l10Avg) + '>' + fmtNum(r.l10Avg) + '</td>' +
          '<td' + beat(r.l5Avg) + '>' + fmtNum(r.l5Avg) + '</td>' +
          '<td' + beat(r.h2hAvg) + '>' + fmtNum(r.h2hAvg) + '</td>' +
          dvpTds +
          '</tr>';
      });
    }
    html += '</tbody></table></div>';
    return html;
  }

  /* ===================== RENDER & EVENTS ===================== */
  function render() {
    if (!rootEl) return;
    hideTooltip();

    if (state.loading) {
      rootEl.innerHTML = '<div class="nba-shell"><div class="nba-empty">Loading tonight\'s NBA slate &amp; projections…</div></div>';
      return;
    }
    if (state.err || !state.data) {
      rootEl.innerHTML = '<div class="nba-shell"><div class="nba-empty">Could not load NBA data (' + esc(state.err || 'unknown error') + ').</div></div>';
      return;
    }

    const d = state.data;
    const topBar = '<div class="nba-topbar">' +
      '<div class="nba-subnav" role="tablist">' +
      '<button data-subtab="props" class="' + (state.subtab === 'props' ? 'on' : '') + '">Player Props</button>' +
      '<button data-subtab="defensive" class="' + (state.subtab === 'defensive' ? 'on' : '') + '">Defensive Matchups</button>' +
      '</div>' +
      '<div class="nba-slate-meta">' +
      '<span class="nba-pill-meta">Slate: <b>' + esc(d.date) + '</b></span>' +
      '<span class="nba-pill-meta"><b>' + d.games.length + '</b> Games · <b>' + Object.keys(d.players).length + '</b> Players</span>' +
      '<div class="nba-legend"><span><i class="nba-dot g"></i>#1–10 Best Matchup</span><span><i class="nba-dot a"></i>#11–20 Neutral</span><span><i class="nba-dot r"></i>#21–30 Tough Defense</span></div>' +
      '</div></div>';

    const body = state.subtab === 'defensive'
      ? renderDefensiveMatchups()
      : (state.view === 'player' ? renderPlayerResearch() : renderPropsGrid());

    const footer = '<footer class="nba-foot">' +
      '<span>Data powered by <a href="https://statrankings.com/checkout?affiliate_slug=wp" target="_blank" rel="noopener">StatRankings · Use code WP for 20% off</a></span>' +
      '<span>NBA Research Preview · Zone Sharks</span>' +
      '</footer>';

    rootEl.innerHTML = '<div class="nba-shell">' + topBar + body + footer + '</div>';
    bindInteractive();
  }

  function bindInteractive() {
    // Search input (props grid)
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
    const gcat = rootEl.querySelector('#nba-grid-cat');
    if (gcat) gcat.addEventListener('change', e => { state.category = e.target.value; render(); });
    const ggame = rootEl.querySelector('#nba-grid-game');
    if (ggame) ggame.addEventListener('change', e => { state.gameId = e.target.value; render(); });
    const glogs = rootEl.querySelector('#nba-grid-logs');
    if (glogs) glogs.addEventListener('change', e => { state.logsOnly = e.target.checked; render(); });
    const gdvp = rootEl.querySelector('#nba-dvp-win');
    if (gdvp) {
      gdvp.addEventListener('click', e => e.stopPropagation());
      gdvp.addEventListener('change', e => { e.stopPropagation(); state.dvpWindow = e.target.value; render(); });
    }

    // Defensive controls
    const dgame = rootEl.querySelector('#nba-def-game');
    if (dgame) dgame.addEventListener('change', e => { state.defGame = e.target.value; render(); });
    const dranks = rootEl.querySelector('#nba-def-ranks');
    if (dranks) dranks.addEventListener('change', e => { state.defShowRanks = e.target.checked; render(); });
    const dlines = rootEl.querySelector('#nba-def-lines');
    if (dlines) dlines.addEventListener('change', e => { state.defOnlyLines = e.target.checked; render(); });

    // Rail modal search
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

    // Bar chart hover/tap tooltips
    const svgWrap = rootEl.querySelector('#nba-chart-svg');
    if (svgWrap && state.view === 'player' && state.playerSlug) {
      const pl = state.data.players[state.playerSlug];
      const filteredLog = applyQuickFilters(getLog(pl.slug), state.filters);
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
            '<div style="color:var(--dim);font-size:10.5px;">' + fmtNum(g[f.minutes]) + ' MIN' + (closeVal != null ? ' · Close ' + closeVal : '') + '</div>' +
            '<div class="nba-tt-grid">' +
            '<div>PTS <b>' + g[f.player_points] + '</b></div>' +
            '<div>REB <b>' + g[f.player_rebounds] + '</b></div>' +
            '<div>AST <b>' + g[f.player_assists] + '</b></div>' +
            '<div>3PM <b>' + g[f.player_threes] + '</b></div>' +
            '<div>STL <b>' + g[f.player_steals] + '</b></div>' +
            '<div>BLK <b>' + g[f.player_blocks] + '</b></div>' +
            '</div>';
          tt.classList.add('on');
          const cx = ev.clientX || (ev.touches && ev.touches[0] && ev.touches[0].clientX) || 120;
          const cy = ev.clientY || (ev.touches && ev.touches[0] && ev.touches[0].clientY) || 120;
          tt.style.left = Math.min(window.innerWidth - 210, Math.max(10, cx + 12)) + 'px';
          tt.style.top = Math.max(10, cy - 110) + 'px';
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

    const sub = t.closest('[data-subtab]');
    if (sub) {
      state.subtab = sub.dataset.subtab;
      if (state.subtab === 'props') state.view = 'grid';
      updateHash();
      render();
      return;
    }

    const sideBtn = t.closest('[data-action="side"]');
    if (sideBtn) {
      state.side = sideBtn.dataset.val;
      render();
      return;
    }

    const sortTh = t.closest('th[data-sort]');
    if (sortTh && !t.closest('select')) {
      const k = sortTh.dataset.sort;
      if (state.sortKey === k) state.sortDir *= -1;
      else {
        state.sortKey = k;
        state.sortDir = (k === 'dvp' || k === 'player' || k === 'team' || k === 'pos') ? 1 : -1;
      }
      render();
      return;
    }

    const defStatTh = t.closest('th[data-def-stat]');
    if (defStatTh) {
      const k = defStatTh.dataset.defStat;
      if (state.defStat === k) state.defDir *= -1;
      else { state.defStat = k; state.defDir = 1; }
      render();
      return;
    }

    const defPosBtn = t.closest('[data-def-pos]');
    if (defPosBtn) { state.defPos = defPosBtn.dataset.defPos; render(); return; }

    const defRangeBtn = t.closest('[data-def-range]');
    if (defRangeBtn) { state.defRange = defRangeBtn.dataset.defRange; render(); return; }

    const openRow = t.closest('[data-open-player]');
    if (openRow) {
      openPlayer(openRow.dataset.openPlayer, openRow.dataset.openProp, state.subtab === 'props' ? state.side : 'o');
      return;
    }

    if (t.closest('#nba-back-props')) {
      state.view = 'grid';
      updateHash();
      render();
      return;
    }

    if (t.closest('#nba-rail-open')) {
      state.railModal = true; state.railQuery = ''; render(); return;
    }
    if (t.id === 'nba-rail-backdrop') {
      state.railModal = false; render(); return;
    }

    const railBtn = t.closest('[data-rail-slug]');
    if (railBtn) {
      openPlayer(railBtn.dataset.railSlug, state.propType, state.pSide);
      return;
    }

    const pside = t.closest('[data-pside]');
    if (pside) {
      state.pSide = pside.dataset.pside;
      updateHash();
      render();
      return;
    }

    const adj = t.closest('[data-adj]');
    if (adj) {
      const delta = Number(adj.dataset.adj);
      state.activeLine = Math.max(0.5, Math.round(((state.activeLine || 0.5) + delta) * 10) / 10);
      updateHash();
      render();
      return;
    }

    const altBtn = t.closest('[data-alt-line]');
    if (altBtn) {
      state.activeLine = Number(altBtn.dataset.altLine);
      updateHash();
      render();
      return;
    }

    const winBtn = t.closest('[data-win]');
    if (winBtn) {
      state.window = winBtn.dataset.win;
      render();
      return;
    }

    const ctog = t.closest('[data-ctog]');
    if (ctog) {
      if (ctog.dataset.ctog === 'avg') state.showAvg = !state.showAvg;
      else if (ctog.dataset.ctog === 'dvp') state.showDvp = !state.showDvp;
      render();
      return;
    }

    const qchip = t.closest('[data-qchip]');
    if (qchip) {
      const id = qchip.dataset.qchip;
      if (id === 'reset') {
        state.filters = { venue: null, rest: null, result: null, min25: false, s26Only: false };
      } else if (id === 'min25') {
        state.filters.min25 = !state.filters.min25;
      } else if (id === 's26Only') {
        state.filters.s26Only = !state.filters.s26Only;
      } else {
        const [k, v] = id.split(':');
        state.filters[k] = state.filters[k] === v ? null : v;
      }
      render();
      return;
    }

    const spill = t.closest('[data-stat-pill]');
    if (spill) {
      const mKey = spill.dataset.statPill;
      const pl = state.data.players[state.playerSlug];
      state.propType = mKey;
      state.activeLine = (pl && pl.markets[mKey]) ? pl.markets[mKey].line : 0.5;
      updateHash();
      render();
      return;
    }

    const stab = t.closest('[data-sidetab]');
    if (stab) { state.sideTab = stab.dataset.sidetab; render(); return; }

    const sdvpW = t.closest('[data-sdvp-win]');
    if (sdvpW) { state.sideDvpWin = sdvpW.dataset.sdvpWin; render(); return; }

    const sdvpP = t.closest('[data-sdvp-pos]');
    if (sdvpP) { state.sideDvpPos = sdvpP.dataset.sdvpPos; render(); return; }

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

    const copyBtn = t.closest('#nba-copy-img');
    if (copyBtn) {
      const node = rootEl.querySelector('#nba-export-root');
      if (node && window.ZS_COPY && window.ZS_COPY.copyImage) {
        window.ZS_COPY.copyImage(node, copyBtn, Math.min(1120, Math.max(760, Math.round(node.getBoundingClientRect().width))));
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
})();
