/* Zone Sharks preview: Projections tabs (NBA + NFL). Reads preview/*_projections.json only. */
(function () {
  'use strict';

  var NBA_STATS = [
    ['minutes', 'MIN'], ['points', 'PTS'], ['rebounds', 'REB'], ['assists', 'AST'], ['threes', '3PM'],
    ['steals', 'STL'], ['blocks', 'BLK'], ['pr', 'P+R'], ['pa', 'P+A'], ['ra', 'R+A'], ['pra', 'PRA']
  ];
  var NFL_STATS = [
    ['pass_cmp', 'CMP'], ['pass_att', 'ATT'], ['pass_yds', 'PASS YDS'], ['pass_td', 'PASS TD'], ['pass_int', 'INT'],
    ['rush_att', 'RUSH ATT'], ['rush_yds', 'RUSH YDS'], ['rush_td', 'RUSH TD'],
    ['targets', 'TGT'], ['receptions', 'REC'], ['rec_yds', 'REC YDS'], ['rec_td', 'REC TD']
  ];
  var NFL_POS_COLS = {
    QB: ['pass_cmp', 'pass_att', 'pass_yds', 'pass_td', 'pass_int', 'rush_att', 'rush_yds', 'rush_td'],
    RB: ['rush_att', 'rush_yds', 'rush_td', 'targets', 'receptions', 'rec_yds', 'rec_td'],
    WR: ['targets', 'receptions', 'rec_yds', 'rec_td', 'rush_att', 'rush_yds'],
    TE: ['targets', 'receptions', 'rec_yds', 'rec_td']
  };
  var BOOK_NAMES = {
    draftkings: 'DraftKings', fanduel: 'FanDuel', betmgm: 'BetMGM', caesars: 'Caesars', betrivers: 'BetRivers',
    espnbet: 'ESPN BET', fanatics: 'Fanatics', hardrock: 'Hard Rock', fliff: 'Fliff', unibet: 'Unibet',
    pinnacle: 'Pinnacle', bovada: 'Bovada', betonline: 'BetOnline', prizepicks: 'PrizePicks', underdog: 'Underdog',
    kalshi: 'Kalshi', polymarket: 'Polymarket', polymarket_us: 'Polymarket US', novig: 'Novig', williamhill: 'Caesars', pointsbet: 'PointsBet', betparx: 'betPARX'
  };

  function mk(league) {
    return {
      league: league, status: 'idle', data: null, error: null,
      mode: 'edges', game: 'all', pos: 'all', stat: 'all', side: 'all', q: '',
      sortKey: 'edge', sortDir: 'desc', allSortKey: null, allSortDir: 'desc'
    };
  }
  var S = { nba: mk('nba'), nfl: mk('nfl') };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function num(v, dec) {
    if (!isNum(v)) return '—';
    return dec == null ? String(v) : v.toFixed(dec);
  }
  function fmtProj(v) {
    if (!isNum(v)) return '—';
    return Math.abs(v) >= 100 ? v.toFixed(1) : (Math.round(v * 10) / 10).toFixed(1);
  }
  function fmtDiff(v) {
    if (!isNum(v)) return '—';
    var r = Math.round(v * 10) / 10;
    return (r > 0 ? '+' : '') + r.toFixed(1);
  }
  function fmtPrice(v) {
    if (!isNum(v)) return '—';
    return (v > 0 ? '+' : '') + String(v);
  }
  function fmtPct(v, already) {
    if (!isNum(v)) return '—';
    var p = already ? v : v * 100;
    return (Math.round(p * 10) / 10).toFixed(1).replace(/\.0$/, '') + '%';
  }
  function book(b) {
    if (!b) return '';
    var k = String(b).toLowerCase();
    return BOOK_NAMES[k] || String(b).replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }
  function fmtET(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d) + ' ET';
    } catch (e) { return ''; }
  }
  function fmtKick(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(d) + ' ET';
    } catch (e) { return ''; }
  }

  function load(league, force) {
    var st = S[league];
    if (st.status === 'loading') return;
    if (st.status !== 'idle' && !force) return;
    st.status = 'loading';
    fetch(league + '_projections.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) {
        if (r.status === 404) { st.status = 'missing'; return null; }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (d) {
        if (d) {
          st.data = d;
          st.status = 'ready';
        }
        rerenderIfVisible(league);
      })
      .catch(function (e) {
        st.status = 'error';
        st.error = e && e.message ? e.message : 'error';
        rerenderIfVisible(league);
      });
  }

  function visible(league) {
    var h = decodeURIComponent(location.hash || '');
    return h.indexOf('#' + league + '/projections') === 0 || (h.indexOf('#' + league + '/p=') === 0 && underIsProj(league));
  }
  var projUnder = { nba: false, nfl: false };
  function underIsProj(league) { return projUnder[league]; }

  function rerenderIfVisible(league) {
    var host = document.getElementById('zs-proj-' + league);
    if (host) renderInto(host, league);
    if (league === 'nba' || league === 'nfl') refreshPlayerProj(league);
  }

  /* ---------- helpers over data ---------- */
  function playersBySlug(d) {
    var m = {};
    (d.players || []).forEach(function (p) { if (p && p.slug) m[p.slug] = p; });
    return m;
  }
  function sportPlayers(league) {
    return null;
  }
  function posted(st) {
    var d = st.data;
    if (!d) return false;
    if (d.projections_posted === false) return false;
    return true;
  }
  function injuryOf(p) {
    if (!p) return null;
    var cands = [p.injury_status, p.game_status];
    for (var i = 0; i < cands.length; i++) {
      var s = cands[i];
      if (s == null) continue;
      s = String(s).trim();
      if (/^(out|o|questionable|q|doubtful|d|probable|p|injured reserve|ir|inactive|suspended|gtd|game[- ]time decision|day[- ]to[- ]day)$/i.test(s)) return s;
    }
    return null;
  }
  function injBadge(p) {
    var s = injuryOf(p);
    if (!s) return '';
    var ab = /^(out|o)$/i.test(s) ? 'OUT' : /^(questionable|q)$/i.test(s) ? 'Q' : /^(doubtful|d)$/i.test(s) ? 'D' : /^(probable|p)$/i.test(s) ? 'P' : /^(injured reserve|ir)$/i.test(s) ? 'IR' : /^(gtd|game[- ]time decision)$/i.test(s) ? 'GTD' : s.toUpperCase();
    var cls = /out|ir/i.test(ab) ? 'out' : 'q';
    return ' <span class="zsp-inj ' + cls + '" title="Injury status: ' + esc(s) + '">' + esc(ab) + '</span>';
  }
  function gameOf(d, id) {
    var gs = d.games || [];
    for (var i = 0; i < gs.length; i++) if (gs[i].id === id) return gs[i];
    return null;
  }
  function matchup(row, d, pmap) {
    var p = pmap[row.slug];
    var g = gameOf(d, row.game_id || (p && p.game_id));
    var team = row.team || (p && p.team) || '';
    var opp = row.opponent || (p && p.opponent) || '';
    var home = p && typeof p.home === 'boolean' ? p.home : (g ? (g.home === team ? true : (g.away === team ? false : null)) : null);
    return esc(team) + ' ' + (home === true ? 'vs' : home === false ? '@' : 'vs') + ' ' + esc(opp);
  }
  var sportHead = { nba: null, nfl: null };
  var sportIdx = { nba: null, nfl: null }; // ZS44: slug -> sport slug, 'n:'+normalized name -> sport slug
  function normName(n) {
    return String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, '').replace(/[^a-z0-9]/g, '');
  }
  // Returns the slug used by the sport's player pages, or null if the player has no page.
  function pageSlug(league, slug, name) {
    var idx = sportIdx[league];
    if (idx) {
      if (slug && idx[slug]) return idx[slug];
      var n = normName(name);
      return (n && idx['n:' + n]) || null;
    }
    var api = league === 'nba' ? window.ZS_NBA : window.ZS_NFL;
    if (api && typeof api.hasPlayer === 'function') return api.hasPlayer(slug) ? slug : null;
    return undefined; // unknown yet
  }
  var teamLogos = { nba: {}, nfl: {} };
  function teamLogo(league, ab) {
    var src = ab && teamLogos[league] && teamLogos[league][ab];
    return src ? '<img class="zsp-tlogo" src="' + esc(src) + '" alt="" loading="lazy" onerror="this.remove()">' : '';
  }
  function matchupLogos(row, d, pmap, league) {
    var p = pmap[row.slug];
    var team = row.team || (p && p.team) || '';
    var opp = row.opponent || (p && p.opponent) || '';
    var g = gameOf(d, row.game_id || (p && p.game_id));
    var home = p && typeof p.home === 'boolean' ? p.home : (g ? (g.home === team ? true : (g.away === team ? false : null)) : null);
    return '<span class="zsp-mu">' + teamLogo(league, team) + '<span>' + esc(team) + '</span><i>' + (home === false ? '@' : 'vs') + '</i>' + teamLogo(league, opp) + '<span>' + esc(opp) + '</span></span>';
  }
  function loadSportHeads(league) {
    if (sportHead[league]) return;
    sportHead[league] = {};
    fetch(league + '_data.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.players) return;
      var tl = d.teams || d.teamLogos || {};
      teamLogos[league] = {};
      Object.keys(tl).forEach(function (k) { if (tl[k] && tl[k].logo) teamLogos[league][k] = tl[k].logo; });
      var ps = d.players, got = false;
      var idx = {}, dup = {}, pkeys = Array.isArray(ps) ? null : Object.keys(ps);
      (Array.isArray(ps) ? ps : pkeys.map(function (k) { return ps[k]; })).forEach(function (p, i) {
        var pslug = p && (p.slug || (pkeys ? pkeys[i] : null));
        if (pslug) {
          idx[pslug] = pslug;
          var n = normName(p.name);
          if (n) { if (idx['n:' + n] && idx['n:' + n] !== pslug) dup[n] = 1; else idx['n:' + n] = pslug; }
        }
        if (p && p.slug && p.headshot) { sportHead[league][p.slug] = p.headshot; got = true; }
        if (p && p.slug && p.name && p.headshot && !sportHead[league]['n:' + p.name]) sportHead[league]['n:' + p.name] = p.headshot;
      });
      Object.keys(dup).forEach(function (n) { delete idx['n:' + n]; });
      if (Object.keys(idx).length) sportIdx[league] = idx;
      if (got || sportIdx[league]) rerenderIfVisible(league);
    }).catch(function () {});
  }
  function headshot(row, pmap, league) {
    var p = pmap[row.slug];
    var src = (p && p.headshot) || row.headshot || '';
    if (!src && league && sportHead[league]) src = sportHead[league][row.slug] || sportHead[league]['n:' + (row.name || (p && p.name))] || '';
    if (!src) {
      var nm = String(row.name || (p && p.name) || '').trim().split(/\s+/);
      var ini = ((nm[0] || '')[0] || '') + (nm.length > 1 ? (nm[nm.length - 1][0] || '') : '');
      return '<span class="zsp-ava zsp-ava-empty" aria-hidden="true">' + esc(ini.toUpperCase()) + '</span>';
    }
    return '<img class="zsp-ava" src="' + esc(src) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">';
  }
  function canOpen(league, slug, pmap, name) {
    var p = pmap[slug];
    if (p && p.has_page === false) return false;
    var r = pageSlug(league, slug, name || (p && p.name));
    if (r === undefined) return !!p;
    return !!r;
  }
  function openSlug(league, slug, name) {
    return pageSlug(league, slug, name) || slug;
  }
  var NFL_POS_MARKET = { QB: 'player_pass_yds', RB: 'player_rush_yds', WR: 'player_reception_yds', TE: 'player_reception_yds', K: 'player_kicking_points' };
  var NFL_COL_MARKET = {
    pass_cmp: 'player_pass_completions', pass_att: 'player_pass_attempts', pass_yds: 'player_pass_yds', pass_td: 'player_pass_tds', pass_int: 'player_pass_interceptions',
    rush_att: 'player_rush_attempts', rush_yds: 'player_rush_yds', receptions: 'player_receptions', rec_yds: 'player_reception_yds'
  };
  var NBA_COL_MARKET = {
    points: 'player_points', rebounds: 'player_rebounds', assists: 'player_assists', threes: 'player_threes', steals: 'player_steals', blocks: 'player_blocks',
    pr: 'player_points_rebounds', pa: 'player_points_assists', ra: 'player_rebounds_assists', pra: 'player_points_rebounds_assists'
  };
  function nameHtml(name, p, open) {
    return '<b class="zsp-name"' + (open ? ' title="Open ' + esc(name) + '\u2019s player chart"' : '') + '>' + esc(name) + injBadge(p) + '</b>';
  }

  /* ---------- Best Edges ---------- */
  // When projections aren't posted, ignore any projection-derived fields so only lines and prices show.
  function viewData(st) {
    var d = st.data;
    if (posted(st) || !d) return d;
    if (st._masked && st._maskedFor === d) return st._masked;
    var m = {};
    Object.keys(d).forEach(function (k) { m[k] = d[k]; });
    m.props = (d.props || []).map(function (r) {
      var c = {};
      Object.keys(r).forEach(function (k) { c[k] = r[k]; });
      ['proj', 'diff', 'edge', 'edge_side', 'prob', 'market_prob', 'ev'].forEach(function (k) { c[k] = null; });
      c._unposted = true;
      return c;
    });
    st._masked = m; st._maskedFor = d;
    return m;
  }
  function edgeRows(st) {
    var d = viewData(st);
    var pmap = playersBySlug(d);
    var q = st.q.trim().toLowerCase();
    var rows = (d.props || []).filter(function (r) {
      if (!r) return false;
      if (st.game !== 'all' && r.game_id !== st.game) return false;
      if (st.pos !== 'all' && String(r.position || '').toUpperCase() !== st.pos) return false;
      if (st.stat !== 'all' && r.prop_type !== st.stat) return false;
      if (st.side !== 'all' && r.edge_side !== st.side) return false;
      if (q && String(r.name || '').toLowerCase().indexOf(q) < 0 && String(r.team || '').toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    return rows;
  }
  function sideOf(r) { return r.edge_side === 'u' ? 'u' : (r.edge_side === 'o' ? 'o' : null); }
  function priceFor(r) {
    var s = sideOf(r);
    if (!s) {
      // No favored side (projections not posted for this prop): show the best Over price, else the Under price.
      return r.over && r.over.price != null ? r.over : (r.under && r.under.price != null ? r.under : null);
      return null;
    }
    return s === 'u' ? r.under : r.over;
  }
  function sortVal(r, key, pmap) {
    switch (key) {
      case 'player': return r.name || null;
      case 'market': return r.label || r.prop_type || null;
      case 'line': return isNum(r.line) ? r.line : null;
      case 'proj': return isNum(r.proj) ? r.proj : null;
      case 'diff': return isNum(r.diff) ? r.diff : null;
      case 'absdiff': return isNum(r.diff) ? Math.abs(r.diff) : null;
      case 'side': return sideOf(r);
      case 'prob': return isNum(r.prob) ? r.prob : null;
      case 'edge': return isNum(r.edge) ? r.edge : null;
      case 'price': { var pr = priceFor(r); return pr && isNum(pr.price) ? pr.price : null; }
      case 'book': { var pb = priceFor(r); return pb && pb.book ? book(pb.book) : null; }
      case 'team': return r.team || null;
    }
    return null;
  }
  function sortRows(rows, key, dir, pmap) {
    var mul = dir === 'asc' ? 1 : -1;
    return rows.map(function (r, i) { return [r, i]; }).sort(function (a, b) {
      var va = sortVal(a[0], key, pmap), vb = sortVal(b[0], key, pmap);
      var na = va == null, nb = vb == null;
      // Edge column: rows without an edge always go last, in both directions.
      if (na && nb) return a[1] - b[1];
      if (na) return 1;
      if (nb) return -1;
      var c;
      if (typeof va === 'string' || typeof vb === 'string') c = String(va).localeCompare(String(vb));
      else c = va - vb;
      if (c === 0) return a[1] - b[1];
      return c * mul;
    }).map(function (x) { return x[0]; });
  }

  function arrow(active, dir) {
    if (!active) return '<span class="zsp-arrow">↕</span>';
    return '<span class="zsp-arrow on">' + (dir === 'asc' ? '▲' : '▼') + '</span>';
  }
  function th(key, label, cls, activeKey, dir, title) {
    var on = key === activeKey;
    return '<th class="' + (cls || '') + (on ? ' sorted' : '') + '" data-zsp-sort="' + key + '" tabindex="0" role="button" aria-sort="' + (on ? (dir === 'asc' ? 'ascending' : 'descending') : 'none') + '"' + (title ? ' title="' + esc(title) + '"' : '') + '>' + label + ' ' + arrow(on, dir) + '</th>';
  }

  function edgesTable(st) {
    var d = viewData(st), league = st.league;
    var pmap = playersBySlug(d);
    var showProj = posted(st);
    var rows = sortRows(edgeRows(st), st.sortKey, st.sortDir, pmap);
    var h = '<div class="zsp-scroll"><table class="zsp-tbl zsp-edges"><thead><tr>' +
      '<th class="zsp-rank">#</th>' +
      th('player', 'PLAYER', 'l zsp-pcol', st.sortKey, st.sortDir) +
      th('market', 'MARKET', 'l', st.sortKey, st.sortDir) +
      th('line', 'LINE', '', st.sortKey, st.sortDir) +
      th('proj', 'PROJ', '', st.sortKey, st.sortDir) +
      th('diff', 'DIFF', '', st.sortKey, st.sortDir, 'Projection minus line') +
      th('side', 'SIDE', '', st.sortKey, st.sortDir) +
      th('prob', 'CHANCE <small>StatRankings est.</small>', '', st.sortKey, st.sortDir, "StatRankings' estimated chance for the listed side") +
      th('edge', 'EDGE', '', st.sortKey, st.sortDir, 'Edge in percentage points') +
      th('price', 'BEST PRICE', '', st.sortKey, st.sortDir) +
      th('book', 'BOOK', 'l', st.sortKey, st.sortDir) +
      '</tr></thead><tbody>';
    if (!rows.length) h += '<tr><td colspan="11" class="zsp-empty">No props match these filters.</td></tr>';
    rows.forEach(function (r, i) {
      var p = pmap[r.slug];
      var side = sideOf(r);
      var pr = priceFor(r);
      var open = canOpen(league, r.slug, pmap, r.name);
      var diff = isNum(r.diff) ? r.diff : (isNum(r.proj) && isNum(r.line) ? r.proj - r.line : null);
      h += '<tr class="' + (open ? 'zsp-open' : 'zsp-noopen') + '"' + (open ? ' data-zsp-slug="' + esc(openSlug(league, r.slug, r.name)) + '" data-zsp-market="' + esc(r.prop_type) + '"' + (isNum(r.line) ? ' data-zsp-line="' + r.line + '"' : '') + ' data-zsp-side="' + (side || 'o') + '" tabindex="0"' : '') + '>' +
        '<td class="zsp-rank">' + (i + 1) + '</td>' +
        '<td class="l zsp-pcol"><div class="zsp-player">' + headshot(r, pmap, league) + '<div class="zsp-pinfo">' + nameHtml(r.name, p, open) + '<span class="zsp-sub">' + matchupLogos(r, d, pmap, league) + (r.position ? ' · ' + esc(r.position) : '') + '</span></div></div></td>' +
        '<td class="l zsp-market">' + esc(r.label || r.prop_type || '—') + '</td>' +
        '<td class="zsp-num">' + num(r.line) + '</td>' +
        '<td class="zsp-num zsp-proj">' + fmtProj(r.proj) + '</td>' +
        '<td class="zsp-num ' + (isNum(diff) ? (diff > 0 ? 'pos' : diff < 0 ? 'neg' : '') : '') + '">' + fmtDiff(diff) + '</td>' +
        '<td>' + (side ? '<span class="zsp-side ' + (side === 'o' ? 'o' : 'u') + '">' + (side === 'o' ? 'Over' : 'Under') + '</span>' : '—') + '</td>' +
        '<td class="zsp-num">' + fmtPct(r.prob) + '</td>' +
        '<td class="zsp-num zsp-edge">' + (isNum(r.edge) ? (r.edge > 0 ? '+' : '') + (Math.round(r.edge * 10) / 10).toFixed(1) + '%' : '—') + '</td>' +
        '<td class="zsp-num zsp-price">' + (pr ? fmtPrice(pr.price) : '—') + '</td>' +
        '<td class="l zsp-book">' + (pr && pr.book ? esc(book(pr.book)) : '—') + '</td>' +
        '</tr>';
    });
    h += '</tbody></table></div>';
    h += '<div class="zsp-count">' + rows.length + ' prop' + (rows.length === 1 ? '' : 's') + '</div>';
    return h;
  }

  /* ---------- All Projections ---------- */
  function statCols(st) {
    if (st.league === 'nba') return NBA_STATS;
    if (st.pos !== 'all' && NFL_POS_COLS[st.pos]) {
      var keys = NFL_POS_COLS[st.pos];
      return NFL_STATS.filter(function (c) { return keys.indexOf(c[0]) >= 0; });
    }
    return NFL_STATS;
  }
  function allRows(st) {
    var d = st.data;
    var q = st.q.trim().toLowerCase();
    return (d.players || []).filter(function (p) {
      if (!p) return false;
      if (st.game !== 'all' && p.game_id !== st.game) return false;
      if (st.pos !== 'all' && String(p.position || '').toUpperCase() !== st.pos) return false;
      if (q && String(p.name || '').toLowerCase().indexOf(q) < 0 && String(p.team || '').toLowerCase().indexOf(q) < 0) return false;
      if (st.league === 'nfl' && st.pos === 'all') {
        var s = p.stats || {};
        var any = NFL_STATS.some(function (c) { return isNum(s[c[0]]); });
        if (!any) return false;
      }
      return true;
    });
  }
  function allTable(st) {
    var d = st.data, league = st.league;
    var pmap = playersBySlug(d);
    var cols = statCols(st);
    var key = st.allSortKey || (league === 'nba' ? 'points' : (cols[2] ? cols[2][0] : cols[0][0]));
    if (key !== 'player' && key !== 'team' && !cols.some(function (c) { return c[0] === key; })) key = cols[0][0];
    var rows = allRows(st).map(function (r, i) { return [r, i]; }).sort(function (a, b) {
      var va, vb;
      if (key === 'player') { va = a[0].name || null; vb = b[0].name || null; }
      else if (key === 'team') { va = a[0].team || null; vb = b[0].team || null; }
      else { va = a[0].stats && isNum(a[0].stats[key]) ? a[0].stats[key] : null; vb = b[0].stats && isNum(b[0].stats[key]) ? b[0].stats[key] : null; }
      if (va == null && vb == null) return a[1] - b[1];
      if (va == null) return 1;
      if (vb == null) return -1;
      var c = typeof va === 'string' ? va.localeCompare(vb) : va - vb;
      if (c === 0) return a[1] - b[1];
      return st.allSortDir === 'asc' ? c : -c;
    }).map(function (x) { return x[0]; });
    var h = '<div class="zsp-scroll"><table class="zsp-tbl zsp-all"><thead><tr>' +
      th('player', 'PLAYER', 'l zsp-pcol', key, st.allSortDir) +
      th('team', 'TEAM', 'l', key, st.allSortDir);
    cols.forEach(function (c) { h += th(c[0], c[1], '', key, st.allSortDir); });
    h += '</tr></thead><tbody>';
    if (!rows.length) {
      var anyPosted = (d.players || []).some(function (p) {
        if (!p || (st.game !== 'all' && p.game_id !== st.game)) return false;
        var ps = p.stats || {};
        return Object.keys(ps).some(function (k) { return isNum(ps[k]); });
      });
      var msg = (st.league === 'nfl' && !anyPosted && !st.q.trim()) ? 'Projections not posted yet for this game.' : 'No players match these filters.';
      h += '<tr><td colspan="' + (cols.length + 2) + '" class="zsp-empty">' + msg + '</td></tr>';
    }
    rows.forEach(function (p) {
      var open = canOpen(league, p.slug, pmap, p.name);
      var defMkt = league === 'nba' ? 'player_points' : (NFL_POS_MARKET[String(p.position || '').toUpperCase()] || null);
      var row = { slug: p.slug, team: p.team, opponent: p.opponent, game_id: p.game_id };
      h += '<tr class="' + (open ? 'zsp-open' : 'zsp-noopen') + '"' + (open ? ' data-zsp-slug="' + esc(openSlug(league, p.slug, p.name)) + '"' + (defMkt ? ' data-zsp-market="' + defMkt + '"' : '') + ' tabindex="0"' : '') + '>' +
        '<td class="l zsp-pcol"><div class="zsp-player">' + headshot(p, pmap, league) + '<div class="zsp-pinfo">' + nameHtml(p.name, pmap[p.slug] || p, open) + '<span class="zsp-sub">' + matchupLogos(row, d, pmap, league) + (p.position ? ' · ' + esc(p.position) : '') + '</span></div></div></td>' +
        '<td class="l zsp-teamcell">' + (p.team ? teamLogo(league, p.team) + '<span>' + esc(p.team) + '</span>' : '—') + '</td>';
      cols.forEach(function (c) {
        var v = p.stats ? p.stats[c[0]] : null;
        var cm = (league === 'nba' ? NBA_COL_MARKET : NFL_COL_MARKET)[c[0]];
        h += '<td class="zsp-num' + (c[0] === key ? ' sorted' : '') + '"' + (open && cm ? ' data-zsp-cell-market="' + cm + '"' : '') + '>' + (isNum(v) ? (Math.round(v * 10) / 10).toFixed(1) : '—') + '</td>';
      });
      h += '</tr>';
    });
    h += '</tbody></table></div><div class="zsp-count">' + rows.length + ' player' + (rows.length === 1 ? '' : 's') + '</div>';
    return h;
  }

  /* ---------- filters ---------- */
  function positions(st) {
    var set = {};
    var d = st.data;
    (d.players || []).forEach(function (p) { if (p && p.position) set[String(p.position).toUpperCase()] = 1; });
    (d.props || []).forEach(function (p) { if (p && p.position) set[String(p.position).toUpperCase()] = 1; });
    var order = st.league === 'nba' ? ['PG', 'SG', 'SF', 'PF', 'C', 'G', 'F'] : ['QB', 'RB', 'WR', 'TE', 'K', 'DST', 'DEF'];
    return Object.keys(set).sort(function (a, b) {
      var ia = order.indexOf(a), ib = order.indexOf(b);
      if (ia < 0) ia = 99; if (ib < 0) ib = 99;
      return ia - ib || a.localeCompare(b);
    });
  }
  function markets(st) {
    var seen = {}, out = [];
    (st.data.props || []).forEach(function (r) {
      if (r && r.prop_type && !seen[r.prop_type]) { seen[r.prop_type] = 1; out.push([r.prop_type, r.label || r.prop_type]); }
    });
    return out;
  }
  function gameStrip(st) {
    var d = st.data;
    var h = '<div class="zsp-games" role="tablist" aria-label="Games">' +
      '<button type="button" class="zsp-game' + (st.game === 'all' ? ' on' : '') + '" data-zsp-game="all"><b>All Games</b><span>' + (d.games || []).length + ' slate</span></button>';
    (d.games || []).forEach(function (g) {
      h += '<button type="button" class="zsp-game' + (st.game === g.id ? ' on' : '') + '" data-zsp-game="' + esc(g.id) + '"><b class="zsp-gm">' + teamLogo(st.league, g.away) + '<span>' + esc(g.away) + '</span><i>@</i>' + teamLogo(st.league, g.home) + '<span>' + esc(g.home) + '</span></b><span>' + esc(fmtKick(g.kickoff)) + '</span></button>';
    });
    return h + '</div>';
  }
  function filters(st) {
    var h = '<div class="zsp-filters">' +
      '<div class="zsp-modes" role="tablist">' +
      '<button type="button" role="tab" class="zsp-mode' + (st.mode === 'edges' ? ' on' : '') + '" data-zsp-mode="edges" aria-selected="' + (st.mode === 'edges') + '">Best Edges</button>' +
      '<button type="button" role="tab" class="zsp-mode' + (st.mode === 'all' ? ' on' : '') + '" data-zsp-mode="all" aria-selected="' + (st.mode === 'all') + '">All Projections</button>' +
      '</div>' +
      '<input type="search" class="zsp-search" data-zsp-q placeholder="Search player or team…" value="' + esc(st.q) + '" aria-label="Search player">' +
      '<select class="zsp-sel" data-zsp-pos aria-label="Position"><option value="all">All positions</option>' +
      positions(st).map(function (p) { return '<option value="' + esc(p) + '"' + (st.pos === p ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('') + '</select>';
    if (st.mode === 'edges') {
      h += '<select class="zsp-sel" data-zsp-stat aria-label="Stat"><option value="all">All stats</option>' +
        markets(st).map(function (m) { return '<option value="' + esc(m[0]) + '"' + (st.stat === m[0] ? ' selected' : '') + '>' + esc(m[1]) + '</option>'; }).join('') + '</select>' +
        (posted(st) ? '<div class="zsp-sides">' +
        [['all', 'All'], ['o', 'Over'], ['u', 'Under']].map(function (s) { return '<button type="button" class="zsp-sidebtn' + (st.side === s[0] ? ' on' : '') + '" data-zsp-side-f="' + s[0] + '">' + s[1] + '</button>'; }).join('') +
        '</div>' : '');
    }
    h += '<select class="zsp-sel zsp-game-sel" data-zsp-game-sel aria-label="Game"><option value="all">All games</option>' +
      (st.data.games || []).map(function (g) { return '<option value="' + esc(g.id) + '"' + (st.game === g.id ? ' selected' : '') + '>' + esc(g.away) + ' @ ' + esc(g.home) + '</option>'; }).join('') + '</select>';
    h += '</div>';
    return h;
  }

  function renderInto(host, league) {
    var st = S[league];
    var ae = document.activeElement;
    var keepFocus = ae && host.contains(ae) && ae.matches('[data-zsp-q]');
    var selStart = keepFocus ? ae.selectionStart : null;
    var scrollLeft = {};
    host.querySelectorAll('.zsp-scroll').forEach(function (el, i) { scrollLeft[i] = el.scrollLeft; });

    var d = st.data;
    var h = '<section class="zsp" data-league="' + league + '">';
    if (st.status === 'idle' || st.status === 'loading') {
      h += '<div class="zsp-state">Loading projections…</div>';
    } else if (st.status === 'missing') {
      h += '<div class="zsp-state"><b>Projections loading soon</b><span>StatRankings projections for this slate will appear here once they are available.</span></div>';
    } else if (st.status === 'error') {
      h += '<div class="zsp-state"><b>Projections unavailable</b><span>Could not load projections right now (' + esc(st.error) + ').</span></div>';
    } else {
      var wk = league === 'nfl' && d.week != null ? 'Week ' + d.week : '';
      h += '<div class="zsp-head"><div class="zsp-title"><span class="zsp-shark" aria-hidden="true">🦈</span> ' + league.toUpperCase() + ' Projections</div>' +
        '<div class="zsp-meta"><span>Projections by StatRankings</span>' + (d.as_of ? '<span>Updated ' + esc(fmtET(d.as_of)) + '</span>' : '') + (wk ? '<span>' + esc(wk) + '</span>' : '') + (d.slate ? '<span>Slate ' + esc(d.slate) + '</span>' : '') + '</div></div>';
      if (!posted(st)) {
        h += '<div class="zsp-note" role="status">StatRankings hasn\'t posted ' + (wk || 'this slate\'s') + ' projections yet. Lines and prices are shown below and projections fill in automatically once posted.</div>';
      }
      h += gameStrip(st) + filters(st);
      if (!posted(st) && st.mode === 'all') {
        h += '<div class="zsp-state"><b>No projections posted yet</b><span>Switch to Best Edges to see the current lines and prices.</span></div>';
      } else {
        h += st.mode === 'edges' ? edgesTable(st) : allTable(st);
      }
    }
    h += '</section>';
    host.innerHTML = h;
    host.querySelectorAll('.zsp-scroll').forEach(function (el, i) { if (scrollLeft[i]) el.scrollLeft = scrollLeft[i]; });
    if (keepFocus) {
      var inp = host.querySelector('[data-zsp-q]');
      if (inp) { inp.focus({ preventScroll: true }); try { inp.setSelectionRange(selStart, selStart); } catch (e) {} }
    }
    bind(host, league);
  }

  function bind(host, league) {
    var st = S[league];
    host.querySelectorAll('[data-zsp-mode]').forEach(function (b) {
      b.addEventListener('click', function () { st.mode = b.dataset.zspMode; renderInto(host, league); });
    });
    host.querySelectorAll('[data-zsp-game]').forEach(function (b) {
      b.addEventListener('click', function () { st.game = b.dataset.zspGame; renderInto(host, league); });
    });
    var gs = host.querySelector('[data-zsp-game-sel]');
    if (gs) gs.addEventListener('change', function () { st.game = gs.value; renderInto(host, league); });
    var ps = host.querySelector('[data-zsp-pos]');
    if (ps) ps.addEventListener('change', function () { st.pos = ps.value; renderInto(host, league); });
    var ss = host.querySelector('[data-zsp-stat]');
    if (ss) ss.addEventListener('change', function () { st.stat = ss.value; renderInto(host, league); });
    host.querySelectorAll('[data-zsp-side-f]').forEach(function (b) {
      b.addEventListener('click', function () { st.side = b.dataset.zspSideF; renderInto(host, league); });
    });
    var q = host.querySelector('[data-zsp-q]');
    if (q) q.addEventListener('input', function () { st.q = q.value; renderInto(host, league); });
    function doSort(thEl) {
      var k = thEl.dataset.zspSort;
      if (st.mode === 'edges') {
        if (st.sortKey === k) st.sortDir = st.sortDir === 'desc' ? 'asc' : 'desc';
        else { st.sortKey = k; st.sortDir = (k === 'player' || k === 'market' || k === 'book' || k === 'side') ? 'asc' : 'desc'; }
      } else {
        var cur = st.allSortKey || (league === 'nba' ? 'points' : null);
        if (cur === k) st.allSortDir = st.allSortDir === 'desc' ? 'asc' : 'desc';
        else { st.allSortKey = k; st.allSortDir = (k === 'player' || k === 'team') ? 'asc' : 'desc'; }
      }
      renderInto(host, league);
    }
    host.querySelectorAll('[data-zsp-sort]').forEach(function (t) {
      t.addEventListener('click', function () { doSort(t); });
      t.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doSort(t); } });
    });
    function openRow(tr, ev) {
      var slug = tr.dataset.zspSlug;
      if (!slug) return;
      projUnder[league] = true;
      var api = league === 'nba' ? window.ZS_NBA : window.ZS_NFL;
      var market = tr.dataset.zspMarket || null, line = tr.dataset.zspLine != null ? Number(tr.dataset.zspLine) : null;
      var cell = ev && ev.target && ev.target.closest ? ev.target.closest('[data-zsp-cell-market]') : null;
      if (cell && tr.contains(cell)) { market = cell.dataset.zspCellMarket; line = null; }
      if (api && typeof api.openFromProjections === 'function') {
        try { api.openFromProjections(slug, market, line, tr.dataset.zspSide || null); } catch (e) { /* never leave a broken click */ }
      }
    }
    host.querySelectorAll('tr.zsp-open').forEach(function (tr) {
      tr.addEventListener('click', function (ev) { openRow(tr, ev); });
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); openRow(tr); } });
    });
  }

  /* ---------- projection on the player page ---------- */
  function projFor(league, slug, market, line) {
    var st = S[league];
    if (!st.data || !posted(st)) return null;
    var best = null;
    (st.data.props || []).forEach(function (r) {
      if (r && r.slug === slug && r.prop_type === market && isNum(r.proj)) {
        if (best == null || (isNum(line) && isNum(r.line) && Math.abs(r.line - line) < Math.abs(best.line - line))) best = r;
      }
    });
    return best;
  }
  function refreshPlayerProj(league) {
    var panel = document.querySelector(league === 'nba' ? '#nba-ov .zs-ov-panel' : '#nfl-ov .zs-ov-panel');
    if (!panel) return;
    var api = league === 'nba' ? window.ZS_NBA : window.ZS_NFL;
    if (!api || typeof api.currentPlayer !== 'function') return;
    var cur = api.currentPlayer();
    if (!cur) return;
    var r = projFor(league, cur.slug, cur.market, cur.line);
    var old = panel.querySelector('.zsp-page-proj');
    if (!r) { if (old) old.remove(); return; }
    var txt = 'Proj ' + fmtProj(r.proj);
    if (old) { if (old.textContent !== txt) old.textContent = txt; return; }
    var anchor = panel.querySelector(league === 'nba' ? '.nba-chart-title' : '.nfl-line-meta');
    if (!anchor) return;
    var span = document.createElement('span');
    span.className = 'zsp-page-proj';
    span.title = 'Projection by StatRankings';
    span.textContent = txt;
    if (league === 'nba') anchor.insertAdjacentElement('afterend', span);
    else { anchor.appendChild(document.createTextNode(' · ')); anchor.appendChild(span); }
  }

  window.ZS_PROJ = {
    mount: function (league) {
      projUnder[league] = true;
      var host = document.getElementById('zs-proj-' + league);
      if (!host) return;
      if (S[league].status === 'idle') load(league);
      loadSportHeads(league);
      renderInto(host, league);
    },
    leave: function (league) { projUnder[league] = false; },
    isUnder: function (league) { return projUnder[league]; },
    setUnder: function (league, v) { projUnder[league] = !!v; },
    afterRender: function (league) { refreshPlayerProj(league); if (S[league].status === 'idle') load(league); },
    reload: function (league) { load(league, true); },
    data: function (league) { return S[league].data; }
  };
})();
