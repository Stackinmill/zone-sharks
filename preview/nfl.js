(function(){
'use strict';

let DATA = null;
let LOADING = false;
let MOUNTED = false;

const ST = {
  view: 'props',        // 'props' | 'player' | 'touchdowns' | 'roles'
  // Props grid filters
  side: 'o',            // 'o' | 'u'
  q: '',
  team: 'ALL',          // 'ALL' | 'WAS' | 'ATL'
  cat: 'ALL',           // 'ALL' | 'Passing' | 'Rushing' | 'Receiving' | 'Touchdowns' | 'Other'
  sort: 'shark',        // 'shark' | 'edge' | 'l10' | 'l5' | 's26' | 'h2h' | 'proj' | 'player'
  sortDir: 'desc',
  // Player research state
  slug: null,
  market: 'player_reception_yds',
  line: null,
  pSide: 'o',
  range: 'l10',         // 's26' | 'l10' | 'l5' | 'h2h' | 's25' | 'all'
  sideTab: 'alignment', // 'alignment' | 'routetree' | 'coverage' | 'matchup'
  rtMode: 'tree',       // 'tree' | 'table'
  // Touchdowns state
  tdPos: 'ALL',
  tdTeam: 'ALL',
  tdMarket: 'player_anytime_td',
  // Roles state
  roleMode: 'receiving', // 'receiving' | 'rushing' | 'passing'
  expandedRole: null,    // e.g. 'WAS:WR1'
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtOdds = p => (p === null || p === undefined || isNaN(p)) ? '—' : (Number(p) > 0 ? '+' + Number(p) : String(Number(p)));
const fmt1 = v => (v === null || v === undefined || isNaN(v)) ? '—' : Number(v).toFixed(1);
const fmt2 = v => (v === null || v === undefined || isNaN(v)) ? '—' : Number(v).toFixed(2);

const CAT_MAP = {
  player_pass_yds: 'Passing', player_pass_completions: 'Passing', player_pass_attempts: 'Passing',
  player_pass_tds: 'Passing', player_pass_interceptions: 'Passing', player_longest_completion: 'Passing',
  player_pass_rush_yds: 'Passing',
  player_rush_yds: 'Rushing', player_rush_attempts: 'Rushing', player_rush_longest: 'Rushing',
  player_rush_reception_yds: 'Rushing',
  player_reception_yds: 'Receiving', player_receptions: 'Receiving', player_reception_longest: 'Receiving',
  player_targets: 'Receiving',
  player_anytime_td: 'Touchdowns', player_1st_td: 'Touchdowns', player_last_td: 'Touchdowns',
  player_2plus_td: 'Touchdowns', player_3plus_td: 'Touchdowns', team_first_td_scorer: 'Touchdowns',
};
const catOf = pt => CAT_MAP[pt] || 'Other';

const SHORT_LABELS = {
  player_pass_yds: 'Pass Yds', player_pass_completions: 'Completions', player_pass_attempts: 'Pass Att',
  player_pass_tds: 'Pass TDs', player_pass_interceptions: 'INTs', player_longest_completion: 'Long Comp',
  player_pass_rush_yds: 'Pass+Rush', player_rush_yds: 'Rush Yds', player_rush_attempts: 'Rush Att',
  player_rush_longest: 'Long Rush', player_rush_reception_yds: 'Rush+Rec',
  player_reception_yds: 'Rec Yds', player_receptions: 'Receptions', player_reception_longest: 'Long Rec',
  player_anytime_td: 'Anytime TD', player_1st_td: '1st TD', player_last_td: 'Last TD',
  player_2plus_td: '2+ TDs', player_3plus_td: '3+ TDs', team_first_td_scorer: 'Team 1st TD',
  player_kicking_points: 'Kick Pts', player_field_goals_made: 'FGs Made', player_extra_points_made: 'XPs Made',
  player_defensive_interceptions: 'Def INT',
};
const shortLabel = pt => SHORT_LABELS[pt] || pt;
function gameAway(){ return (DATA && DATA.game && DATA.game.away) || 'AWAY'; }
function gameHome(){ return (DATA && DATA.game && DATA.game.home) || 'HOME'; }
function teamFull(abbr){
  if(!DATA || !DATA.game) return abbr;
  if(abbr === DATA.game.away) return DATA.game.away_name || abbr;
  if(abbr === DATA.game.home) return DATA.game.home_name || abbr;
  return (DATA.teamLogos && DATA.teamLogos[abbr] && DATA.teamLogos[abbr].name) || abbr;
}
function teamNick(abbr){
  const full = teamFull(abbr);
  return full.split(' ').slice(-1)[0];
}
function teamSpreadStr(abbr){
  const sp = DATA && DATA.game && DATA.game.spread;
  if(sp && Array.isArray(sp.entries)){
    const e = sp.entries.find(x => x.team === abbr);
    if(e) return abbr + ' ' + (e.point > 0 ? '+' + e.point : e.point);
  }
  return abbr;
}
function favSpreadStr(){
  const sp = DATA && DATA.game && DATA.game.spread;
  if(sp && sp.favorite) return sp.favorite + ' -' + sp.points;
  return (DATA && DATA.game && DATA.game.line_display) || '';
}

// In StatRankings FPA boards, rank 32 = gives up MOST (softest/green), rank 1 = toughest/red.
function fpaRkClass(rk){
  if(!rk) return 'rk-na';
  if(rk >= 22) return 'rk-easy';
  if(rk >= 12) return 'rk-mid';
  return 'rk-hard';
}
// In StatRankings alignmentAllowed boards, rank 1 = gives up MOST (softest/green), rank 32 = toughest/red.
function highIsSoftRkClass(rk){
  if(!rk) return 'rk-na';
  if(rk <= 11) return 'rk-easy';
  if(rk <= 21) return 'rk-mid';
  return 'rk-hard';
}
function hrClass(pct){
  if(pct === null || pct === undefined) return 'hr-na';
  if(pct >= 65) return 'hr-hi';
  if(pct >= 45) return 'hr-mid';
  return 'hr-lo';
}
function gaugeColor(score){
  if(score >= 70) return '#34d399';
  if(score >= 50) return '#f2b632';
  return '#ef5350';
}
function renderGauge(score){
  const s = Math.max(0, Math.min(99, Math.round(score || 50)));
  const r = 15, c = 2 * Math.PI * r, off = c * (1 - s / 100);
  const col = gaugeColor(s);
  return '<div class="nfl-gauge"><svg viewBox="0 0 38 38">' +
    '<circle cx="19" cy="19" r="' + r + '" fill="none" stroke="#18293b" stroke-width="3.2"/>' +
    '<circle cx="19" cy="19" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/>' +
    '</svg><span>' + s + '</span></div>';
}

function posGroup(pos){
  if(['QB','RB','WR','TE'].includes(pos)) return pos;
  return 'WR';
}

function calcSlice(games, statKey, line, side){
  if(!games || !games.length) return { hits: 0, total: 0, pct: null, avg: null };
  if(!(statKey in (games[0].stats || {}))) return { hits: 0, total: 0, pct: null, avg: null };
  const vals = games.map(g => Number(g.stats[statKey] || 0));
  const hits = vals.filter(v => side === 'u' ? v < line : v > line).length;
  const avg = vals.reduce((a,b) => a + b, 0) / vals.length;
  return { hits, total: vals.length, pct: Math.round(1000 * hits / vals.length) / 10, avg: Math.round(avg * 10) / 10 };
}

function calcStreak(games, statKey, line, side){
  if(!games || !games.length || !(statKey in (games[0].stats || {}))) return 0;
  let k = 0;
  for(const g of games){
    const v = Number(g.stats[statKey] || 0);
    const ok = side === 'u' ? v < line : v > line;
    if(ok) k++; else break;
  }
  return k;
}

function calcSharkScore(prop, side){
  const p = DATA.players[prop.slug];
  const games = p ? p.games : [];
  const effLine = prop.line !== null ? prop.line : 0.5;
  const l10 = calcSlice(games.slice(0, 10), prop.prop_type, effLine, side);
  const l5  = calcSlice(games.slice(0, 5), prop.prop_type, effLine, side);
  const hrScore = l10.pct !== null ? (l10.pct * 0.65 + (l5.pct ?? l10.pct) * 0.35) : 50;
  const def = DATA.defense[prop.opponent];
  const fpa = def && def.fantasyPointsAllowed ? def.fantasyPointsAllowed[posGroup(prop.position)] : null;
  // For over: higher FPA rank (e.g. 31) is better; for under: lower FPA rank is better
  const matchScore = fpa ? (side === 'o' ? (fpa.rank / 32) * 100 : ((33 - fpa.rank) / 32) * 100) : 50;
  let edgeBonus = 0;
  if(prop.edge !== null && prop.edge !== undefined){
    edgeBonus = (prop.edge_side === side) ? Math.min(20, prop.edge * 0.8) : -Math.min(12, prop.edge * 0.4);
  }
  return Math.max(15, Math.min(98, Math.round(hrScore * 0.55 + matchScore * 0.30 + 15 * 0.5 + edgeBonus)));
}

function syncHash(){
  let h = '#nfl';
  if(ST.view === 'touchdowns') h = '#nfl/touchdowns';
  else if(ST.view === 'roles') h = '#nfl/roles';
  else if(ST.view === 'player'){
    const parts = ['p=' + encodeURIComponent(ST.slug), 'm=' + encodeURIComponent(ST.market)];
    if(ST.line !== null) parts.push('l=' + ST.line);
    parts.push('s=' + ST.pSide);
    h = '#nfl/' + parts.join('&');
  }
  history.replaceState(null, '', h);
}

function parseSubHash(sub){
  if(!sub){ ST.view = 'props'; return; }
  if(sub === 'touchdowns' || sub === 'td'){ ST.view = 'touchdowns'; return; }
  if(sub === 'roles' || sub === 'role-matchups'){ ST.view = 'roles'; return; }
  if(sub.startsWith('p=')){
    const sp = new URLSearchParams(sub);
    const sl = sp.get('p');
    if(sl && DATA && DATA.players[sl]) ST.slug = sl;
    const m = sp.get('m');
    if(m) ST.market = m;
    const l = sp.get('l');
    ST.line = (l !== null && !isNaN(parseFloat(l))) ? parseFloat(l) : null;
    const s = sp.get('s');
    ST.pSide = (s === 'u') ? 'u' : 'o';
    ST.view = 'player';
    return;
  }
  ST.view = 'props';
}

function openPlayer(slug, market, line, side){
  ST.slug = slug;
  const pProps = DATA.props.filter(x => x.slug === slug);
  if(market){
    ST.market = market;
  } else if(pProps.length){
    const pref = pProps.find(x => !catOf(x.prop_type).startsWith('Touch')) || pProps[0];
    ST.market = pref.prop_type;
  } else {
    ST.market = 'player_reception_yds';
  }
  const match = pProps.find(x => x.prop_type === ST.market);
  ST.line = (line !== null && line !== undefined) ? Number(line) : (match && match.line !== null ? match.line : 0.5);
  ST.pSide = side || 'o';
  ST.view = 'player';
  syncHash();
  render();
  window.scrollTo(0, 0);
}

/* ==================== TOP BAR & GAME BANNER ==================== */
function renderHeaderBar(){
  const g = DATA.game;
  const away = g.away, home = g.home;
  const homeLogo = DATA.teamLogos[home] ? DATA.teamLogos[home].logo : '';
  const awayLogo = DATA.teamLogos[away] ? DATA.teamLogos[away].logo : '';
  const injCount = (g.injuries[home] || []).filter(x => x.designation === 'Out' || x.designation === 'Questionable').length +
                   (g.injuries[away] || []).filter(x => x.designation === 'Out' || x.designation === 'Questionable').length;

  return '' +
  '<div class="nfl-topbar">' +
    '<div class="nfl-subnav">' +
      '<button data-nfl-nav="props" class="' + (ST.view === 'props' || ST.view === 'player' ? 'on' : '') + '">Player Props</button>' +
      '<button data-nfl-nav="touchdowns" class="' + (ST.view === 'touchdowns' ? 'on' : '') + '">Touchdowns</button>' +
      '<button data-nfl-nav="roles" class="' + (ST.view === 'roles' ? 'on' : '') + '">Role Matchups</button>' +
    '</div>' +
    '<div class="nfl-gb-meta">' +
      '<span class="nfl-pill teal">Week ' + DATA.meta.week + ' · Preview</span>' +
      '<span class="nfl-pill"><b>' + esc(g.kickoff_display) + '</b></span>' +
      '<span class="nfl-pill"><b>' + DATA.props.length + '</b> Props · <b>' + Object.keys(DATA.players).length + '</b> Players</span>' +
    '</div>' +
  '</div>' +
  '<div class="nfl-game-banner">' +
    '<div class="nfl-gb-teams">' +
      '<div class="nfl-gb-team"><img src="' + awayLogo + '" alt="' + esc(away) + '"><div><div class="tn">' + esc(g.away_name) + '</div><div class="ti">Implied <b>' + g.implied[away].points + '</b> (' + esc(g.implied[away].rank) + ') · ' + esc(teamSpreadStr(away)) + '</div></div></div>' +
      '<div class="nfl-gb-at">@</div>' +
      '<div class="nfl-gb-team"><img src="' + homeLogo + '" alt="' + esc(home) + '"><div><div class="tn">' + esc(g.home_name) + '</div><div class="ti">Implied <b>' + g.implied[home].points + '</b> (' + esc(g.implied[home].rank) + ') · ' + esc(teamSpreadStr(home)) + '</div></div></div>' +
    '</div>' +
    '<div class="nfl-gb-meta">' +
      '<span class="nfl-pill">O/U <b>' + g.total.value + '</b> (' + esc(g.total.rank) + ')</span>' +
      '<span class="nfl-pill">Spread <b>' + esc(favSpreadStr()) + '</b></span>' +
      '<span class="nfl-pill warn"><b>' + injCount + '</b> Key Injuries</span>' +
    '</div>' +
  '</div>';
}

/* ==================== 1. PROPS GRID ==================== */
function renderPropsGrid(){
  const side = ST.side;
  let rows = DATA.props.filter(pr => {
    if(ST.team !== 'ALL' && pr.team !== ST.team) return false;
    if(ST.cat !== 'ALL' && catOf(pr.prop_type) !== ST.cat) return false;
    if(ST.q){
      const q = ST.q.toLowerCase();
      if(!pr.player.toLowerCase().includes(q) && !pr.label.toLowerCase().includes(q) && !pr.team.toLowerCase().includes(q)) return false;
    }
    return true;
  }).map(pr => {
    const p = DATA.players[pr.slug];
    const games = p ? p.games : [];
    const effLine = pr.line !== null ? pr.line : 0.5;
    const s25 = calcSlice(games.filter(g => g.season === 2025), pr.prop_type, effLine, side);
    const s26 = calcSlice(games.filter(g => g.season === 2026), pr.prop_type, effLine, side);
    const h2h = calcSlice(games.filter(g => g.opp === pr.opponent), pr.prop_type, effLine, side);
    const l5  = calcSlice(games.slice(0, 5), pr.prop_type, effLine, side);
    const l10 = calcSlice(games.slice(0, 10), pr.prop_type, effLine, side);
    const streak = calcStreak(games, pr.prop_type, effLine, side);
    const shark = calcSharkScore(pr, side);
    const oddsObj = side === 'u' ? pr.under : pr.over;
    const def = DATA.defense[pr.opponent];
    const fpa = def && def.fantasyPointsAllowed ? def.fantasyPointsAllowed[posGroup(pr.position)] : null;
    return { pr, p, effLine, s25, s26, h2h, l5, l10, streak, shark, oddsObj, fpa };
  });

  const dir = ST.sortDir === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    const val = (x) => {
      if(ST.sort === 'shark') return x.shark;
      if(ST.sort === 'edge') return (x.pr.edge_side === side ? 1 : -1) * (x.pr.edge ?? -99);
      if(ST.sort === 'l10') return x.l10.pct ?? -1;
      if(ST.sort === 'l5') return x.l5.pct ?? -1;
      if(ST.sort === 's26') return x.s26.pct ?? -1;
      if(ST.sort === 'h2h') return x.h2h.pct ?? -1;
      if(ST.sort === 'proj') return x.pr.proj ?? -1;
      if(ST.sort === 'streak') return x.streak;
      if(ST.sort === 'player') return x.pr.player;
      return x.shark;
    };
    const va = val(a), vb = val(b);
    if(typeof va === 'string') return va.localeCompare(vb) * dir;
    return ((va > vb ? 1 : va < vb ? -1 : 0) * dir);
  });

  const th = (key, label, cls) => '<th data-sort="' + key + '" class="' + (cls || '') + (ST.sort === key ? ' sorted' : '') + '">' + label + (ST.sort === key ? (ST.sortDir === 'desc' ? ' ↓' : ' ↑') : '') + '</th>';

  const hrTd = (sl) => {
    if(!sl || !sl.total) return '<td><div class="nfl-hr-cell hr-na"><b>0/0</b><span>—</span></div></td>';
    return '<td><div class="nfl-hr-cell ' + hrClass(sl.pct) + '"><b>' + Math.round(sl.pct) + '%</b><span>' + sl.hits + '/' + sl.total + '</span></div></td>';
  };

  let html = '' +
  '<div class="nfl-controls">' +
    '<div class="nfl-seg">' +
      '<button data-side="o" class="' + (side === 'o' ? 'on-over' : '') + '">Over</button>' +
      '<button data-side="u" class="' + (side === 'u' ? 'on-under' : '') + '">Under</button>' +
    '</div>' +
    '<div class="nfl-search">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<input id="nfl-q" type="search" value="' + esc(ST.q) + '" placeholder="Search player or prop…">' +
    '</div>' +
    '<div class="nfl-seg">' +
      '<button data-team="ALL" class="' + (ST.team === 'ALL' ? 'on' : '') + '">Both</button>' +
      '<button data-team="' + esc(gameAway()) + '" class="' + (ST.team === gameAway() ? 'on' : '') + '">' + esc(gameAway()) + '</button>' +
      '<button data-team="' + esc(gameHome()) + '" class="' + (ST.team === gameHome() ? 'on' : '') + '">' + esc(gameHome()) + '</button>' +
    '</div>' +
    '<select id="nfl-cat" class="nfl-select">' +
      ['ALL','Passing','Rushing','Receiving','Touchdowns','Other'].map(c =>
        '<option value="' + c + '"' + (ST.cat === c ? ' selected' : '') + '>' + (c === 'ALL' ? 'All Markets' : c) + '</option>'
      ).join('') +
    '</select>' +
    '<div class="nfl-count">Showing <b>' + rows.length + '</b> of ' + DATA.props.length + ' props</div>' +
  '</div>';

  html += '<div class="nfl-table-wrap"><table class="nfl-table"><thead><tr>' +
    th('shark', 'Shark Edge', 'c') +
    th('player', 'Player') +
    '<th>Prop</th>' +
    th('proj', 'Proj / L5 Avg', 'r') +
    '<th>Best Odds</th>' +
    th('streak', 'Streak', 'c') +
    '<th class="c">Matchup</th>' +
    th('s26', "'26 Szn", 'c') +
    '<th class="c">&#39;25 Szn</th>' +
    th('h2h', 'H2H', 'c') +
    th('l5', 'L5', 'c') +
    th('l10', 'L10', 'c') +
  '</tr></thead><tbody>';

  for(const row of rows){
    const { pr, p, s25, s26, h2h, l5, l10, streak, shark, oddsObj, fpa } = row;
    const tLogo = DATA.teamLogos[pr.team] ? DATA.teamLogos[pr.team].logo : '';
    const head = (p && p.headshot) || '';
    const role = (p && p.depthRole) || pr.position;
    const inj = p && p.injury && (p.injury.designation === 'Out' || p.injury.designation === 'Questionable')
      ? '<span class="nfl-inj-tag ' + (p.injury.designation === 'Out' ? 'out' : '') + '">' + esc(p.injury.designation === 'Questionable' ? 'Q' : 'OUT') + '</span>' : '';
    const lineStr = pr.line !== null ? (side === 'u' ? 'u' : 'o') + pr.line + ' ' + shortLabel(pr.prop_type) : shortLabel(pr.prop_type);
    const projStr = pr.proj !== null ? fmt1(pr.proj) : '—';
    const l5AvgStr = l5.avg !== null ? fmt1(l5.avg) : '—';
    const rk = fpa ? fpa.rank : null;
    const rkCls = side === 'o' ? fpaRkClass(rk) : fpaRkClass(rk ? 33 - rk : null);

    html += '<tr data-open-player="' + esc(pr.slug) + '" data-open-market="' + esc(pr.prop_type) + '" data-open-line="' + (pr.line !== null ? pr.line : 0.5) + '">' +
      '<td class="c">' + renderGauge(shark) + '</td>' +
      '<td><div class="nfl-pcell">' +
        '<div class="nfl-av">' +
          (head ? '<img class="head" src="' + head + '" alt="' + esc(pr.player) + '" crossorigin="anonymous">' : '') +
          (tLogo ? '<img class="tm" src="' + tLogo + '" alt="' + esc(pr.team) + '" crossorigin="anonymous">' : '') +
        '</div>' +
        '<div><div class="nfl-pname">' + esc(pr.player) + '</div>' +
        '<div class="nfl-psub"><span class="nfl-role-tag">' + esc(role) + '</span><span>' + esc(pr.team) + ' vs ' + esc(pr.opponent) + '</span>' + inj + '</div></div>' +
      '</div></td>' +
      '<td><b style="color:var(--text)">' + esc(lineStr) + '</b>' +
        (pr.edge !== null ? '<div style="font-size:10px;color:' + (pr.edge_side === side ? '#4ade80' : 'var(--faint)') + '">SR Edge ' + fmt1(pr.edge) + '% (' + pr.edge_side.toUpperCase() + ')</div>' : '') +
      '</td>' +
      '<td class="r"><b style="color:var(--teal)">' + projStr + '</b><div style="font-size:10px;color:var(--dim)">L5: ' + l5AvgStr + '</div></td>' +
      '<td><span class="nfl-odds-chip">' + fmtOdds(oddsObj && oddsObj.price) + ' <span class="nfl-book-tag">' + esc((oddsObj && oddsObj.book) || '') + '</span></span></td>' +
      '<td class="c"><b style="color:' + (streak >= 3 ? '#4ade80' : 'var(--dim)') + '">' + streak + '</b></td>' +
      '<td class="c"><span class="nfl-rk-badge ' + rkCls + '">' + esc(pr.opponent) + ' vs ' + posGroup(pr.position) + ' #' + (rk || '—') + '</span></td>' +
      hrTd(s26) + hrTd(s25) + hrTd(h2h) + hrTd(l5) + hrTd(l10) +
    '</tr>';
  }
  html += '</tbody></table></div>';
  return html;
}

/* ==================== 2. PLAYER RESEARCH VIEW ==================== */
function renderBarChart(games, statKey, line, side, oppAbbr){
  if(!games || !games.length){
    return '<div class="nfl-chart-empty">No games in this range for this player. Try switching to Season, L10, or All (24–26).</div>';
  }
  const chronological = games.slice().reverse();
  const vals = chronological.map(g => Number((g.stats && g.stats[statKey]) || 0));
  const avg = vals.reduce((a,b) => a + b, 0) / vals.length;
  const maxV = Math.max(line * 1.25, ...vals, 1);

  const barW = chronological.length > 14 ? 44 : Math.max(46, Math.floor(540 / Math.max(chronological.length, 5)));
  const gap = 10;
  const padL = 38, padR = 18, padT = 26, padB = 46;
  const chartW = Math.max(540, padL + padR + chronological.length * (barW + gap));
  const chartH = 230;
  const plotH = chartH - padT - padB;
  const yOf = v => padT + plotH - (v / maxV) * plotH;

  let svg = '<div class="nfl-chart-scroll"><svg class="nfl-chart-svg" viewBox="0 0 ' + chartW + ' ' + chartH + '" style="min-width:' + Math.min(chartW, 560) + 'px">';

  // Grid lines
  for(let i = 0; i <= 4; i++){
    const gv = (maxV / 4) * i;
    const gy = yOf(gv);
    svg += '<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (chartW - padR) + '" y2="' + gy.toFixed(1) + '" stroke="#172738" stroke-width="1"/>';
    svg += '<text x="' + (padL - 6) + '" y="' + (gy + 3).toFixed(1) + '" text-anchor="end" fill="#5d7385" font-size="9.5">' + (maxV >= 10 ? Math.round(gv) : gv.toFixed(1)) + '</text>';
  }

  // Avg dashed line
  const yAvg = yOf(avg);
  svg += '<line x1="' + padL + '" y1="' + yAvg.toFixed(1) + '" x2="' + (chartW - padR) + '" y2="' + yAvg.toFixed(1) + '" stroke="#2bc4ae" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.8"/>';
  svg += '<text x="' + (chartW - padR) + '" y="' + (yAvg - 4).toFixed(1) + '" text-anchor="end" fill="#2bc4ae" font-size="9.5" font-weight="600">AVG ' + fmt1(avg) + '</text>';

  // Bars
  chronological.forEach((g, idx) => {
    const v = vals[idx];
    const hit = side === 'u' ? v < line : v > line;
    const col = hit ? '#34d399' : '#ef5350';
    const bx = padL + idx * (barW + gap) + gap / 2;
    const by = yOf(v);
    const bh = Math.max(3, padT + plotH - by);
    const dt = g.date ? g.date.slice(5).replace('-', '/') : ('W' + g.week);
    const isH2H = g.opp === oppAbbr;
    svg += '<g>';
    svg += '<title>' + esc((g.home ? 'vs ' : '@ ') + g.opp + ' (' + g.date + ', ' + g.result + ' ' + g.score + '): ' + v) + '</title>';
    svg += '<rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barW + '" height="' + bh.toFixed(1) + '" rx="4" fill="' + col + '" opacity="' + (isH2H ? '1' : '0.88') + '"' + (isH2H ? ' stroke="#f2b632" stroke-width="1.5"' : '') + '/>';
    svg += '<text x="' + (bx + barW / 2).toFixed(1) + '" y="' + (by - 5).toFixed(1) + '" text-anchor="middle" fill="' + col + '" font-size="10.5" font-weight="700">' + v + '</text>';
    svg += '<text x="' + (bx + barW / 2).toFixed(1) + '" y="' + (padT + plotH + 14) + '" text-anchor="middle" fill="' + (isH2H ? '#f2b632' : '#9fb4c4') + '" font-size="9.5" font-weight="600">' + (g.home ? 'vs' : '@') + esc(g.opp) + '</text>';
    svg += '<text x="' + (bx + barW / 2).toFixed(1) + '" y="' + (padT + plotH + 26) + '" text-anchor="middle" fill="#5d7385" font-size="8.5">' + esc(dt) + '</text>';
    if(g.season !== 2026){
      svg += '<text x="' + (bx + barW / 2).toFixed(1) + '" y="' + (padT + plotH + 37) + '" text-anchor="middle" fill="#466075" font-size="8">&#39;' + String(g.season).slice(2) + '</text>';
    }
    svg += '</g>';
  });

  // Prop Line solid marker
  const yLine = yOf(line);
  svg += '<line x1="' + padL + '" y1="' + yLine.toFixed(1) + '" x2="' + (chartW - padR) + '" y2="' + yLine.toFixed(1) + '" stroke="#e9f0f5" stroke-width="1.8"/>';
  svg += '<rect x="' + padL + '" y="' + (yLine - 9).toFixed(1) + '" width="56" height="16" rx="4" fill="#e9f0f5"/>';
  svg += '<text x="' + (padL + 28) + '" y="' + (yLine + 2.5).toFixed(1) + '" text-anchor="middle" fill="#070d14" font-size="9.5" font-weight="700">LINE ' + line + '</text>';

  svg += '</svg></div>';
  return svg;
}

/* --- Route Tree SVG Football Field Diagram --- */
function renderRouteTreeSvg(routeTree){
  if(!routeTree || !routeTree.length) return '<div class="nfl-chart-empty">No route tree data for this position.</div>';
  const byKey = {};
  routeTree.forEach(r => { byKey[r.key] = r; });
  const maxRate = Math.max(...routeTree.map(r => r.rate || 0), 1);

  // Origin at WR spot (x=190, y=228) on a 380x255 dark football field schematic
  const paths = {
    'go':                 { d: 'M190,225 L190,34', lx: 190, ly: 24, label: 'GO' },
    'post':               { d: 'M190,225 L190,110 L110,44', lx: 92, ly: 36, label: 'POST' },
    'corner':             { d: 'M190,225 L190,110 L282,44', lx: 300, ly: 36, label: 'CORNER' },
    'in-dig':             { d: 'M190,225 L190,118 L90,118', lx: 66, ly: 118, label: 'DIG / IN' },
    'deep-out':           { d: 'M190,225 L190,118 L295,118', lx: 325, ly: 118, label: 'DEEP OUT' },
    'hitch-curl':         { d: 'M190,225 L190,148 Q190,162 172,162', lx: 146, ly: 166, label: 'HITCH' },
    'slant':              { d: 'M190,225 L190,185 L122,148', lx: 96, ly: 146, label: 'SLANT' },
    'quick-out':          { d: 'M190,225 L190,185 L278,185', lx: 314, ly: 185, label: 'QUICK OUT' },
    'shallow-cross-drag': { d: 'M190,225 L190,198 L75,198', lx: 46, ly: 198, label: 'DRAG' },
    'screen':             { d: 'M190,225 Q225,235 256,225', lx: 292, ly: 226, label: 'SCREEN' },
    'swing':              { d: 'M190,225 Q150,238 118,225', lx: 84, ly: 226, label: 'SWING' },
    'wheel':              { d: 'M190,225 Q255,212 260,150 L260,82', lx: 260, ly: 72, label: 'WHEEL' },
    'texas-angle':        { d: 'M190,225 L162,196 L186,170', lx: 218, ly: 168, label: 'ANGLE' },
  };

  let svg = '<div class="nfl-rt-field"><svg viewBox="0 0 380 255" style="width:100%;height:auto;display:block">';
  // Yard lines
  [55, 105, 155, 205].forEach((y, i) => {
    svg += '<line x1="12" y1="' + y + '" x2="368" y2="' + y + '" stroke="#173042" stroke-width="1" stroke-dasharray="4 4"/>';
    svg += '<text x="16" y="' + (y - 3) + '" fill="#3f6278" font-size="8.5">' + ((4 - i) * 5) + ' YD</text>';
  });
  // LOS
  svg += '<line x1="12" y1="225" x2="368" y2="225" stroke="#2bc4ae" stroke-width="1.4" opacity="0.65"/>';
  svg += '<text x="364" y="220" text-anchor="end" fill="#2bc4ae" font-size="8.5" font-weight="600">LOS</text>';

  // Draw routes (sorted lowest rate first so highest rate sits on top)
  const ordered = Object.keys(paths)
    .filter(k => byKey[k] && byKey[k].rate > 0)
    .sort((a,b) => (byKey[a].rate || 0) - (byKey[b].rate || 0));

  for(const k of ordered){
    const r = byKey[k];
    const p = paths[k];
    const ratio = r.rate / maxRate;
    const sw = (1.5 + ratio * 3.5).toFixed(1);
    const col = (r.yprr !== null && r.yprr >= 2.2) ? '#34d399' : (r.yprr !== null && r.yprr >= 1.2) ? '#2bc4ae' : '#60a5fa';
    const op = (0.35 + ratio * 0.65).toFixed(2);
    svg += '<path d="' + p.d + '" fill="none" stroke="' + col + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round" opacity="' + op + '"/>';
    if(r.rate >= 4.5 || ordered.indexOf(k) >= ordered.length - 6){
      svg += '<rect x="' + (p.lx - 30) + '" y="' + (p.ly - 10) + '" width="60" height="19" rx="4" fill="#08131f" stroke="' + col + '" stroke-width="1" opacity="0.95"/>';
      svg += '<text x="' + p.lx + '" y="' + (p.ly + 2) + '" text-anchor="middle" fill="#e9f0f5" font-size="8.2" font-weight="700">' + p.label + ' ' + r.rate.toFixed(0) + '%</text>';
    }
  }
  svg += '<circle cx="190" cy="225" r="5" fill="#2bc4ae" stroke="#070d14" stroke-width="1.5"/>';
  svg += '</svg><div style="display:flex;justify-content:space-between;font-size:10px;color:var(--dim);margin-top:4px">' +
    '<span>Line thickness = Route Usage %</span>' +
    '<span><b style="color:#34d399">●</b> Elite YPRR (2.2+) · <b style="color:#2bc4ae">●</b> Solid (1.2+) · <b style="color:#60a5fa">●</b> Depth</span>' +
  '</div></div>';
  return svg;
}

/* --- Side Panel Tabs (Alignment / Route Tree / Coverage / Matchup) --- */
function renderSidePanel(p){
  const opp = p.opponent;
  const def = DATA.defense[opp];
  const oppName = teamNick(opp);

  let body = '';
  if(ST.sideTab === 'alignment'){
    const aa = def.alignmentAllowed;
    const alignRows = [
      { label: 'Slot', tgt: aa.slot_targets, rec: aa.slot_receptions, rate: aa.slot_target_rate, fppr: aa.slot_fppr, dot: '#38bdf8' },
      { label: 'Wide / Perimeter', tgt: aa.perimeter_targets, rec: aa.perimeter_receptions, rate: aa.perimeter_target_rate, fppr: aa.perimeter_fppr, dot: '#a78bfa' },
      { label: 'Left Aligned', tgt: aa.left_targets, rec: null, rate: null, fppr: aa.left_fppr, dot: '#34d399' },
      { label: 'Right Aligned', tgt: aa.right_targets, rec: null, rate: null, fppr: aa.right_fppr, dot: '#f2b632' },
    ];
    const slotSoft = aa.slot_fppr && aa.perimeter_fppr && aa.slot_fppr.rank < aa.perimeter_fppr.rank;
    body += '<div class="nfl-card">' +
      '<div class="nfl-card-head"><div class="nfl-card-title">' + oppName + ' Defense vs. Alignment <small>Rank #1 = gives up most</small></div></div>' +
      '<table class="nfl-mini-tbl"><thead><tr><th>Alignment</th><th class="r">Targets</th><th class="r">Rec</th><th class="r">Tgt Rate</th><th class="r">FP / Route</th></tr></thead><tbody>' +
      alignRows.map(r => '<tr>' +
        '<td><span style="color:' + r.dot + '">●</span> <b>' + r.label + '</b></td>' +
        '<td class="r">' + (r.tgt ? r.tgt.display + ' <span class="nfl-rk-badge ' + highIsSoftRkClass(r.tgt.rank) + '">#' + r.tgt.rank + '</span>' : '—') + '</td>' +
        '<td class="r">' + (r.rec ? r.rec.display : '—') + '</td>' +
        '<td class="r">' + (r.rate ? r.rate.display : '—') + '</td>' +
        '<td class="r">' + (r.fppr ? r.fppr.display + ' <span class="nfl-rk-badge ' + highIsSoftRkClass(r.fppr.rank) + '">#' + r.fppr.rank + '</span>' : '—') + '</td>' +
      '</tr>').join('') +
      '</tbody></table>' +
      '<div class="nfl-callout"><b>' + oppName + ' Split:</b> ' +
        (slotSoft
          ? 'Softer vs <b>Slot</b> (#' + aa.slot_fppr.rank + ' FP/Rte allowed) than <b>Wide/Perimeter</b> (#' + aa.perimeter_fppr.rank + ').'
          : 'Softer vs <b>Wide/Perimeter</b> (#' + aa.perimeter_fppr.rank + ' FP/Rte allowed) than <b>Slot</b> (#' + aa.slot_fppr.rank + ').') +
      '</div></div>';

    // Player by Alignment
    const pa = p.alignment;
    if(pa){
      const pRows = [];
      if(pa.slot_rate && pa.slot_rate.value !== null)
        pRows.push({ label: 'Slot', pct: pa.slot_rate.value, snaps: pa.slot_snaps && pa.slot_snaps.value, tr: pa.slot_target_rate && pa.slot_target_rate.display, yprr: pa.slot_yprr && pa.slot_yprr.value, yprrDisp: pa.slot_yprr && pa.slot_yprr.display });
      if(pa.perimeter_rate && pa.perimeter_rate.value !== null)
        pRows.push({ label: 'Wide / Perimeter', pct: pa.perimeter_rate.value, snaps: null, tr: pa.perimeter_target_rate && pa.perimeter_target_rate.display, yprr: pa.perimeter_yprr && pa.perimeter_yprr.value, yprrDisp: pa.perimeter_yprr && pa.perimeter_yprr.display });
      if(pa.inline_te_rate && pa.inline_te_rate.value !== null && pa.inline_te_rate.value > 0)
        pRows.push({ label: 'In-Line TE', pct: pa.inline_te_rate.value, snaps: pa.inline_te_snaps && pa.inline_te_snaps.value, tr: pa.inline_te_target_rate && pa.inline_te_target_rate.display, yprr: pa.inline_te_yprr && pa.inline_te_yprr.value, yprrDisp: pa.inline_te_yprr && pa.inline_te_yprr.display });
      if(pa.move_te_rate && pa.move_te_rate.value !== null && pa.move_te_rate.value > 0)
        pRows.push({ label: 'Move TE', pct: pa.move_te_rate.value, snaps: pa.move_te_snaps && pa.move_te_snaps.value, tr: null, yprr: null, yprrDisp: null });
      if(pa.backfield_rate_derived && pa.backfield_rate_derived.value > 0)
        pRows.push({ label: 'Backfield (Derived)', pct: pa.backfield_rate_derived.value, snaps: null, tr: null, yprr: null, yprrDisp: null });

      const maxPct = Math.max(...pRows.map(x => x.pct || 0), 0);
      const maxYprr = Math.max(...pRows.map(x => x.yprr || 0), 0);
      const primary = pRows.find(x => x.pct === maxPct);

      body += '<div class="nfl-card">' +
        '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(p.name) + ' by Alignment <small>2026 Season</small></div></div>' +
        '<table class="nfl-mini-tbl"><thead><tr><th>Alignment</th><th class="r">Rate %</th><th class="r">Tgt Rate</th><th class="r">YPRR</th></tr></thead><tbody>' +
        pRows.map(r => '<tr>' +
          '<td><b>' + r.label + '</b>' +
            (r.pct === maxPct && maxPct > 0 ? '<span class="nfl-badge-sm used">Most Used</span>' : '') +
            (r.yprr && r.yprr === maxYprr && maxYprr > 0 ? '<span class="nfl-badge-sm best">Best</span>' : '') +
            '<div class="nfl-bar-bg"><div class="nfl-bar-fill" style="width:' + Math.min(100, r.pct || 0) + '%"></div></div>' +
          '</td>' +
          '<td class="r"><b>' + fmt1(r.pct) + '%</b></td>' +
          '<td class="r">' + (r.tr || '—') + '</td>' +
          '<td class="r"><b style="color:#4ade80">' + (r.yprrDisp || '—') + '</b></td>' +
        '</tr>').join('') +
        '</tbody></table>';

      if(pa.left_rate && pa.right_rate && pa.left_rate.value !== null){
        body += '<div style="display:flex;justify-content:space-between;font-size:11px;color:var(--dim);margin-top:8px;padding-top:8px;border-top:1px solid var(--line)">' +
          '<span>Left Alignment: <b style="color:var(--text)">' + esc(pa.left_rate.display) + '</b></span>' +
          '<span>Right Alignment: <b style="color:var(--text)">' + esc(pa.right_rate.display) + '</b></span>' +
        '</div>';
      }
      if(primary){
        body += '<div class="nfl-callout"><b>Alignment Matchup:</b> ' + esc(p.name) + ' lines up primarily in <b>' + primary.label + ' (' + fmt1(primary.pct) + '%)</b>. ' +
          oppName + ' ranks <b>#' + (primary.label === 'Slot' ? aa.slot_fppr.rank : aa.perimeter_fppr.rank) + '</b> in FP/Route allowed to that spot.</div>';
      }
      body += '</div>';
    } else {
      body += '<div class="nfl-card"><div class="nfl-card-title">Alignment</div><div style="font-size:12px;color:var(--dim);margin-top:6px">Route alignment splits apply to WRs, TEs, and RBs. Check the <b>Coverage</b> tab for ' + esc(p.name) + '&#39;s QB Man vs Zone passing splits.</div></div>';
    }
  }
  else if(ST.sideTab === 'routetree'){
    const rt = p.routeTree || [];
    body += '<div class="nfl-card">' +
      '<div class="nfl-card-head">' +
        '<div class="nfl-card-title">Route Tree <small>' + (p.usage && p.usage.routes_run ? p.usage.routes_run.display + ' routes' : '13 StatRankings routes') + '</small></div>' +
        '<div class="nfl-seg">' +
          '<button data-rt-mode="tree" class="' + (ST.rtMode === 'tree' ? 'on' : '') + '">Tree</button>' +
          '<button data-rt-mode="table" class="' + (ST.rtMode === 'table' ? 'on' : '') + '">Table</button>' +
        '</div>' +
      '</div>';
    if(!rt.length){
      body += '<div class="nfl-chart-empty">No route tree stats available for ' + esc(p.name) + ' (' + esc(p.position) + ').</div>';
    } else {
      if(ST.rtMode === 'tree') body += renderRouteTreeSvg(rt);
      body += '<table class="nfl-mini-tbl"><thead><tr><th>Route</th><th class="r">Usage %</th><th class="r">TPRR</th><th class="r">YPRR</th></tr></thead><tbody>' +
        rt.map(r => '<tr>' +
          '<td><b>' + esc(r.label) + '</b><div class="nfl-bar-bg"><div class="nfl-bar-fill" style="width:' + Math.min(100, (r.rate || 0) * 2.8) + '%"></div></div></td>' +
          '<td class="r"><b>' + esc(r.rate_display || (fmt1(r.rate) + '%')) + '</b>' + (r.rate_rank ? ' <span style="font-size:9.5px;color:var(--faint)">#' + r.rate_rank + '</span>' : '') + '</td>' +
          '<td class="r">' + esc(r.tprr_display || '—') + '</td>' +
          '<td class="r"><b style="color:' + ((r.yprr || 0) >= 2.0 ? '#4ade80' : 'var(--text)') + '">' + esc(r.yprr_display || '—') + '</b></td>' +
        '</tr>').join('') +
        '</tbody></table>';
    }
    body += '</div>';
  }
  else if(ST.sideTab === 'coverage'){
    const cov = def.coverage;
    const shells = [
      { label: 'Cover 3', m: cov.cover_3 },
      { label: 'Cover 4', m: cov.cover_4 },
      { label: 'Cover 1', m: cov.cover_1 },
      { label: 'Cover 2', m: cov.cover_2 },
      { label: 'Cover 6', m: cov.cover_6 },
      { label: 'Cover 2 Man', m: cov.cover_2m },
      { label: 'Cover 0', m: cov.cover_0 },
    ].filter(x => x.m && x.m.value !== null).sort((a,b) => b.m.value - a.m.value);

    body += '<div class="nfl-card">' +
      '<div class="nfl-card-head"><div class="nfl-card-title">' + oppName + ' Defense Coverage Profile <small>2026 Season</small></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">' +
        '<div class="nfl-kpi"><div class="k">Man vs Zone</div><div class="v" style="font-size:17px">' + esc(cov.man_rate.display) + ' / ' + esc(cov.zone_rate.display) + '</div><div class="s">Man #' + cov.man_rate.rank + ' · Zone #' + cov.zone_rate.rank + '</div></div>' +
        '<div class="nfl-kpi"><div class="k">1-High vs 2-High</div><div class="v" style="font-size:17px">' + esc(cov.single_high_rate.display) + ' / ' + esc(cov.two_high_rate.display) + '</div><div class="s">1-Hi #' + cov.single_high_rate.rank + ' · 2-Hi #' + cov.two_high_rate.rank + '</div></div>' +
      '</div>' +
      '<table class="nfl-mini-tbl"><thead><tr><th>Coverage Scheme</th><th class="r">Usage %</th><th class="r">NFL Rank</th></tr></thead><tbody>' +
      shells.map(s => '<tr>' +
        '<td><b>' + s.label + '</b><div class="nfl-bar-bg"><div class="nfl-bar-fill" style="width:' + Math.min(100, s.m.value * 2.2) + '%"></div></div></td>' +
        '<td class="r"><b>' + esc(s.m.display) + '</b></td>' +
        '<td class="r"><span class="nfl-rk-badge rk-na">#' + s.m.rank + '</span></td>' +
      '</tr>').join('') +
      '</tbody></table>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;font-size:11px;color:var(--dim)">' +
        '<div>vs Man: <b style="color:var(--text)">' + esc(cov.ypa_vs_man.display) + ' YPA</b> · PR ' + esc(cov.passer_rating_vs_man.display) + '</div>' +
        '<div>vs Zone: <b style="color:var(--text)">' + esc(cov.ypa_vs_zone.display) + ' YPA</b> · PR ' + esc(cov.passer_rating_vs_zone.display) + '</div>' +
      '</div></div>';

    // Player vs Coverage
    const pc = p.coverage || {};
    if(p.position === 'QB'){
      body += '<div class="nfl-card">' +
        '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(p.name) + ' vs. Man & Zone</div></div>' +
        '<table class="nfl-mini-tbl"><thead><tr><th>Metric</th><th class="r">vs Man</th><th class="r">vs Zone</th></tr></thead><tbody>' +
          '<tr><td>Throw Rate</td><td class="r"><b>' + esc((pc.man_throw_rate && pc.man_throw_rate.display) || '—') + '</b></td><td class="r"><b>' + esc((pc.zone_throw_rate && pc.zone_throw_rate.display) || '—') + '</b></td></tr>' +
          '<tr><td>Pass Yards</td><td class="r">' + esc((pc.pass_yds_vs_man && pc.pass_yds_vs_man.display) || '—') + '</td><td class="r">' + esc((pc.pass_yds_vs_zone && pc.pass_yds_vs_zone.display) || '—') + '</td></tr>' +
          '<tr><td>Comp %</td><td class="r">' + esc((pc.comp_pct_vs_man && pc.comp_pct_vs_man.display) || '—') + '</td><td class="r">' + esc((pc.comp_pct_vs_zone && pc.comp_pct_vs_zone.display) || '—') + '</td></tr>' +
          '<tr><td>Passer Rating</td><td class="r"><b>' + esc((pc.passer_rating_vs_man && pc.passer_rating_vs_man.display) || '—') + '</b></td><td class="r"><b>' + esc((pc.passer_rating_vs_zone && pc.passer_rating_vs_zone.display) || '—') + '</b></td></tr>' +
          '<tr><td>ANY / A</td><td class="r">' + esc((pc.any_a_vs_man && pc.any_a_vs_man.display) || '—') + '</td><td class="r">' + esc((pc.any_a_vs_zone && pc.any_a_vs_zone.display) || '—') + '</td></tr>' +
        '</tbody></table></div>';
    } else {
      const heavyZone = cov.zone_rate.value >= 70;
      const ym = pc.yprr_vs_man && pc.yprr_vs_man.value;
      const yz = pc.yprr_vs_zone && pc.yprr_vs_zone.value;
      const fitGood = heavyZone ? (yz !== null && yz >= 1.6) : (ym !== null && ym >= 1.6);
      body += '<div class="nfl-card">' +
        '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(p.name) + ' vs. Coverage</div>' +
          '<span class="nfl-rk-badge ' + (fitGood ? 'rk-easy' : 'rk-mid') + '">' + (fitGood ? 'Strong Coverage Fit' : 'Neutral Fit') + '</span>' +
        '</div>' +
        '<table class="nfl-mini-tbl"><thead><tr><th>Metric</th><th class="r">vs Man</th><th class="r">vs Zone</th></tr></thead><tbody>' +
          '<tr><td>Yards / Route (YPRR)</td><td class="r"><b>' + esc((pc.yprr_vs_man && pc.yprr_vs_man.display) || '—') + '</b></td><td class="r"><b style="color:var(--teal)">' + esc((pc.yprr_vs_zone && pc.yprr_vs_zone.display) || '—') + '</b></td></tr>' +
          '<tr><td>Targets / Route (TPRR)</td><td class="r">' + esc((pc.tprr_vs_man && pc.tprr_vs_man.display) || '—') + '</td><td class="r">' + esc((pc.tprr_vs_zone && pc.tprr_vs_zone.display) || '—') + '</td></tr>' +
          '<tr><td>Win Rate</td><td class="r">' + esc((pc.win_rate_vs_man && pc.win_rate_vs_man.display) || '—') + '</td><td class="r">' + esc((pc.win_rate_vs_zone && pc.win_rate_vs_zone.display) || '—') + '</td></tr>' +
          '<tr><td>Target Separation</td><td class="r">' + esc((pc.separation_vs_man && pc.separation_vs_man.display) || '—') + '</td><td class="r">' + esc((pc.separation_vs_zone && pc.separation_vs_zone.display) || '—') + '</td></tr>' +
          '<tr><td>Routes Run</td><td class="r">' + esc((pc.routes_vs_man && pc.routes_vs_man.display) || '—') + '</td><td class="r">' + esc((pc.routes_vs_zone && pc.routes_vs_zone.display) || '—') + '</td></tr>' +
        '</tbody></table>';
      if(pc.shell_rates){
        const sh = pc.shell_rates;
        body += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">' +
          '<div class="nfl-kpi"><div class="k">vs 1-High Shell</div><div class="v" style="font-size:17px">' + esc((sh.single_high && sh.single_high.value) || '—') + '</div><div class="s">' + esc((sh.single_high && sh.single_high.rank) || '') + ' YPRR</div></div>' +
          '<div class="nfl-kpi"><div class="k">vs 2-High Shell</div><div class="v" style="font-size:17px">' + esc((sh.two_high && sh.two_high.value) || '—') + '</div><div class="s">' + esc((sh.two_high && sh.two_high.rank) || '') + ' YPRR</div></div>' +
        '</div>';
      }
      body += '<div class="nfl-callout"><b>Shell Matchup:</b> ' + oppName + ' runs <b>' + esc(cov.zone_rate.display) + ' Zone</b> (#' + cov.zone_rate.rank + ') and <b>' + esc(cov.two_high_rate.display) + ' 2-High</b>. Top scheme: <b>' + (shells[0] ? shells[0].label + ' (' + shells[0].m.display + ')' : 'Zone') + '</b>.</div></div>';
    }
  }
  else { // 'matchup'
    if(p.wrCb){
      const w = p.wrCb;
      body += '<div class="nfl-card">' +
        '<div class="nfl-card-head"><div class="nfl-card-title">WR / CB Matchup Card</div><span class="nfl-rk-badge rk-easy">Grade ' + fmt1(w.grade) + '</span></div>' +
        '<div style="font-size:12px;margin-bottom:8px">Primary Defender: <b style="color:var(--teal)">' + esc(w.cb_name || 'Zone Rotation') + '</b> (' + esc(w.cb_alignment || '') + ')</div>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">' +
          '<div class="nfl-kpi"><div class="k">CB Tgt/G</div><div class="v" style="font-size:16px">' + fmt2(w.cb_targets_allowed_pg) + '</div></div>' +
          '<div class="nfl-kpi"><div class="k">CB FP/Rte</div><div class="v" style="font-size:16px">' + fmt2(w.cb_fp_per_route_allowed) + '</div></div>' +
          '<div class="nfl-kpi"><div class="k">1st Read %</div><div class="v" style="font-size:16px">' + fmt1(w.first_read_rate) + '%</div></div>' +
        '</div></div>';
    }

    // Team Share table
    const teamPlayers = Object.values(DATA.players)
      .filter(x => x.team === p.team && ['WR','TE','RB'].includes(x.position) && x.usage && x.usage.target_share && x.usage.target_share.value !== null)
      .sort((a,b) => (b.usage.target_share.value || 0) - (a.usage.target_share.value || 0))
      .slice(0, 7);
    body += '<div class="nfl-card">' +
      '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(p.team) + ' Target & Red Zone Share</div></div>' +
      '<table class="nfl-mini-tbl"><thead><tr><th>Player</th><th class="r">Tgt Share</th><th class="r">Snap %</th><th class="r">RZ Opps</th></tr></thead><tbody>' +
      teamPlayers.map(tp => '<tr style="cursor:pointer;' + (tp.slug === p.slug ? 'background:rgba(43,196,174,.1)' : '') + '" data-rail="' + esc(tp.slug) + '">' +
        '<td><b>' + esc(tp.name) + '</b> <span style="font-size:10px;color:var(--faint)">' + esc(tp.position) + '</span></td>' +
        '<td class="r"><b style="color:var(--teal)">' + esc(tp.usage.target_share.display) + '</b></td>' +
        '<td class="r">' + esc((tp.usage.snap_rate && tp.usage.snap_rate.display) || '—') + '</td>' +
        '<td class="r">' + (tp.redZone ? tp.redZone.rz_opps : 0) + '</td>' +
      '</tr>').join('') +
      '</tbody></table></div>';

    // Recent opponent game history vs this defense
    const rm = DATA.roleMatchups[opp];
    const roleCat = p.position === 'QB' ? rm.passing : (p.position === 'RB' ? rm.rushing : rm.receiving);
    const roleRow = roleCat.find(r => r.role.startsWith(posGroup(p.position) + '1')) || roleCat[0];
    if(roleRow && roleRow.logs && roleRow.logs.length){
      body += '<div class="nfl-card">' +
        '<div class="nfl-card-head"><div class="nfl-card-title">Recent ' + esc(roleRow.role) + 's vs ' + esc(opp) + ' <small>2026 Logs</small></div></div>' +
        '<table class="nfl-mini-tbl"><thead><tr><th>Wk</th><th>Player</th><th class="r">Stat Line</th><th class="r">PPR</th></tr></thead><tbody>' +
        roleRow.logs.slice(0, 6).map(l => {
          const lineTxt = p.position === 'QB'
            ? (l.pass_yds + ' yds, ' + l.pass_tds + ' TD')
            : (p.position === 'RB' && l.rush_yds !== undefined)
              ? (l.rush_att + ' att, ' + l.rush_yds + ' yds, ' + l.rush_tds + ' TD')
              : (l.receptions + '/' + l.targets + ' · ' + l.rec_yds + ' yds' + (l.rec_tds ? ' · ' + l.rec_tds + ' TD' : ''));
          return '<tr><td>W' + l.week + '</td><td><b>' + esc(l.player) + '</b> <span style="font-size:10px;color:var(--faint)">' + esc(l.opp) + '</span></td><td class="r">' + lineTxt + '</td><td class="r"><b>' + fmt1(l.fp_ppr) + '</b></td></tr>';
        }).join('') +
        '</tbody></table></div>';
    }
  }

  return '<div class="nfl-side-tabs">' +
    [
      ['alignment', 'Alignment'],
      ['routetree', 'Route Tree'],
      ['coverage', 'Coverage'],
      ['matchup', 'Matchup'],
    ].map(([k, lbl]) => '<button data-side-tab="' + k + '" class="' + (ST.sideTab === k ? 'on' : '') + '">' + lbl + '</button>').join('') +
  '</div>' + body;
}

function renderPlayerView(){
  const p = DATA.players[ST.slug] || Object.values(DATA.players)[0];
  const pProps = DATA.props.filter(x => x.slug === p.slug);
  const curProp = pProps.find(x => x.prop_type === ST.market) || pProps[0] || { prop_type: ST.market, label: shortLabel(ST.market), line: 0.5, proj: null, edge: null, edge_side: 'o', over: null, under: null };
  const line = ST.line !== null ? ST.line : (curProp.line !== null ? curProp.line : 0.5);
  const side = ST.pSide;

  const allGames = p.games || [];
  const g26 = allGames.filter(g => g.season === 2026);
  const g25 = allGames.filter(g => g.season === 2025);
  const gH2H = allGames.filter(g => g.opp === p.opponent);
  const sliceMap = {
    s26: g26,
    l10: allGames.slice(0, 10),
    l5:  allGames.slice(0, 5),
    h2h: gH2H,
    s25: g25,
    all: allGames,
  };
  const chartGames = sliceMap[ST.range] || allGames.slice(0, 10);
  const chartStats = calcSlice(chartGames, ST.market, line, side);

  const shark = calcSharkScore(Object.assign({}, curProp, { slug: p.slug, position: p.position, opponent: p.opponent, line }), side);
  const def = DATA.defense[p.opponent];
  const fpa = def && def.fantasyPointsAllowed ? def.fantasyPointsAllowed[posGroup(p.position)] : null;
  const shareLabel = p.position === 'QB' ? 'CPOE' : (p.position === 'RB' ? 'Touch Share' : 'Target Share');
  const shareVal = p.position === 'QB'
    ? ((p.usage && p.usage.cpoe && p.usage.cpoe.display) || '—')
    : (p.position === 'RB'
        ? ((p.usage && p.usage.touch_share && p.usage.touch_share.display) || (p.usage && p.usage.snap_rate && p.usage.snap_rate.display) || '—')
        : ((p.usage && p.usage.target_share && p.usage.target_share.display) || '—'));

  // Left rail grouped by ATL then WAS (offensive players with games)
  const railPlayers = Object.values(DATA.players)
    .filter(x => ['QB','RB','WR','TE'].includes(x.position) && (x.games.length > 0 || DATA.props.some(pr => pr.slug === x.slug)))
    .sort((a,b) => {
      const ca = DATA.props.filter(x => x.slug === a.slug).length;
      const cb = DATA.props.filter(x => x.slug === b.slug).length;
      return cb - ca;
    });
  const awayT = gameAway(), homeT = gameHome();
  const awayRail = railPlayers.filter(x => x.team === awayT);
  const homeRail = railPlayers.filter(x => x.team === homeT);

  const railHtml = '<div class="nfl-rail">' +
    '<div class="nfl-rail-sep">' + esc(awayT) + '</div>' +
    awayRail.map(rp => '<button class="nfl-rail-btn ' + (rp.slug === p.slug ? 'on' : '') + '" data-rail="' + esc(rp.slug) + '" title="' + esc(rp.name + ' (' + rp.depthRole + ')') + '">' +
      '<img src="' + (rp.headshot || '') + '" alt="' + esc(rp.name) + '" crossorigin="anonymous"><span>' + esc(rp.name.split(' ').slice(-1)[0]) + '</span></button>').join('') +
    '<div class="nfl-rail-sep">' + esc(homeT) + '</div>' +
    homeRail.map(rp => '<button class="nfl-rail-btn ' + (rp.slug === p.slug ? 'on' : '') + '" data-rail="' + esc(rp.slug) + '" title="' + esc(rp.name + ' (' + rp.depthRole + ')') + '">' +
      '<img src="' + (rp.headshot || '') + '" alt="' + esc(rp.name) + '" crossorigin="anonymous"><span>' + esc(rp.name.split(' ').slice(-1)[0]) + '</span></button>').join('') +
  '</div>';

  // Stat pills
  const pillsHtml = pProps.map(pr => {
    const el = pr.line !== null ? pr.line : 0.5;
    const s10 = calcSlice(allGames.slice(0, 10), pr.prop_type, el, side);
    const pctStr = s10.pct !== null ? Math.round(s10.pct) + '%' : '—';
    return '<button class="nfl-spill ' + (pr.prop_type === ST.market ? 'on' : '') + '" data-market="' + esc(pr.prop_type) + '" data-mline="' + el + '">' +
      '<span>' + esc(shortLabel(pr.prop_type)) + '</span>' +
      '<span class="pct ' + hrClass(s10.pct) + '">' + pctStr + '</span>' +
    '</button>';
  }).join('');

  // Hit-Rate Summary Strip
  const ranges = [
    ['s25', "'25 Szn", g25],
    ['s26', "'26 Szn", g26],
    ['h2h', 'H2H vs ' + p.opponent, gH2H],
    ['l5',  'L5', allGames.slice(0, 5)],
    ['l10', 'L10', allGames.slice(0, 10)],
    ['all', 'All 24-26', allGames],
  ];
  const stripHtml = '<div class="nfl-hr-strip">' +
    ranges.map(([rk, lbl, arr]) => {
      const sl = calcSlice(arr, ST.market, line, side);
      const cls = sl.total ? hrClass(sl.pct) : 'hr-na';
      return '<div class="nfl-hr-tile ' + cls + (ST.range === rk ? ' on' : '') + '" data-range="' + rk + '">' +
        '<div class="t">' + lbl + '</div>' +
        '<div class="f">' + sl.hits + '/' + sl.total + '</div>' +
        '<div class="p">' + (sl.pct !== null ? Math.round(sl.pct) + '%' : '—') + '</div>' +
      '</div>';
    }).join('') +
  '</div>';

  // Alt line quick buttons around current line
  const step = (ST.market.includes('yds') || ST.market.includes('longest')) ? 5 : 1;
  const altLines = [-2, -1, 0, 1, 2].map(k => Math.max(0.5, Math.round((line + k * step) * 2) / 2))
    .filter((v, i, a) => a.indexOf(v) === i);
  const altHtml = '<div class="nfl-alt-row">' +
    '<span style="font-size:10.5px;color:var(--faint);align-self:center;margin-right:4px">ALT LINES:</span>' +
    altLines.map(al => {
      const sl = calcSlice(allGames.slice(0, 10), ST.market, al, side);
      return '<button class="nfl-alt-chip ' + (al === line ? 'on' : '') + '" data-alt="' + al + '">' +
        '<b>' + (side === 'u' ? 'u' : 'o') + al + '</b>' +
        '<span style="color:var(--dim)">L10 ' + (sl.pct !== null ? Math.round(sl.pct) + '%' : '—') + '</span>' +
      '</button>';
    }).join('') +
  '</div>';

  const tLogo = DATA.teamLogos[p.team] ? DATA.teamLogos[p.team].logo : '';
  const oppLogo = DATA.teamLogos[p.opponent] ? DATA.teamLogos[p.opponent].logo : '';
  const injBadge = p.injury && (p.injury.designation === 'Out' || p.injury.designation === 'Questionable')
    ? '<span class="nfl-inj-tag ' + (p.injury.designation === 'Out' ? 'out' : '') + '">' + esc(p.injury.designation + (p.injury.injury ? ' · ' + p.injury.injury : '')) + '</span>' : '';

  const mainCol = '<div class="nfl-pr-main" id="nfl-export-card">' +
    '<div class="nfl-card">' +
      '<div class="nfl-phead">' +
        '<div class="nfl-phead-left">' +
          '<button class="nfl-back-btn no-capture" data-nfl-nav="props">← Props</button>' +
          '<div class="nfl-phead-av">' +
            '<img class="head" src="' + (p.headshot || '') + '" alt="' + esc(p.name) + '" crossorigin="anonymous">' +
            (tLogo ? '<img class="tm" src="' + tLogo + '" alt="' + esc(p.team) + '" crossorigin="anonymous">' : '') +
          '</div>' +
          '<div>' +
            '<div class="nfl-phead-name">' + esc(p.name) + ' <span class="nfl-role-tag">' + esc(p.depthRole) + '</span> ' + injBadge + '</div>' +
            '<div class="nfl-phead-sub">' + esc(p.team) + ' vs ' + esc(p.opponent) + ' · ' + esc(DATA.game.kickoff_display) + ' · Spread ' + esc(favSpreadStr()) + ' · O/U ' + DATA.game.total.value + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="nfl-phead-actions no-capture">' +
          '<button class="nfl-act-btn primary" id="nfl-copy-btn">Copy Image</button>' +
          '<button class="nfl-act-btn" id="nfl-share-btn">Share Link</button>' +
        '</div>' +
      '</div>' +

      '<div class="nfl-kpis">' +
        '<div class="nfl-kpi"><div class="k">Shark Edge</div><div class="v" style="color:' + gaugeColor(shark) + '">' + shark + '</div><div class="s">' + (curProp.edge !== null ? 'SR Edge ' + fmt1(curProp.edge) + '%' : 'Composite') + '</div></div>' +
        '<div class="nfl-kpi"><div class="k">Graph Avg</div><div class="v" style="color:var(--teal)">' + (chartStats.avg !== null ? fmt1(chartStats.avg) : '—') + '</div><div class="s">' + chartStats.hits + '/' + chartStats.total + ' (' + (chartStats.pct !== null ? Math.round(chartStats.pct) + '%' : '—') + ')</div></div>' +
        '<div class="nfl-kpi"><div class="k">' + shareLabel + '</div><div class="v">' + esc(shareVal) + '</div><div class="s">Snap ' + esc((p.usage && p.usage.snap_rate && p.usage.snap_rate.display) || '—') + '</div></div>' +
        '<div class="nfl-kpi"><div class="k">Matchup</div><div class="v" style="color:' + (fpa && fpa.rank >= 22 ? '#4ade80' : fpa && fpa.rank <= 11 ? '#f87171' : '#f2b632') + '">#' + (fpa ? fpa.rank : '—') + '</div><div class="s">' + esc(p.opponent) + ' vs ' + posGroup(p.position) + '</div></div>' +
      '</div>' +

      '<div class="nfl-stat-pills">' + pillsHtml + '</div>' +

      '<div class="nfl-chart-bar">' +
        '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<div class="nfl-seg">' +
            '<button data-pside="o" class="' + (side === 'o' ? 'on-over' : '') + '">Over</button>' +
            '<button data-pside="u" class="' + (side === 'u' ? 'on-under' : '') + '">Under</button>' +
          '</div>' +
          '<div class="nfl-line-adj">' +
            '<button data-ladj="-1" aria-label="Decrease line">−</button>' +
            '<span class="lv">' + line + '</span>' +
            '<button data-ladj="1" aria-label="Increase line">+</button>' +
          '</div>' +
          '<span style="font-size:12px;color:var(--dim)"><b>' + esc(shortLabel(ST.market)) + '</b>' +
            (curProp.proj !== null ? ' · Proj <b style="color:var(--teal)">' + fmt1(curProp.proj) + '</b>' : '') +
          '</span>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:6px">' +
          (curProp.over ? '<span class="nfl-odds-chip">O ' + fmtOdds(curProp.over.price) + ' <span class="nfl-book-tag">' + esc(curProp.over.book) + '</span></span>' : '') +
          (curProp.under ? '<span class="nfl-odds-chip">U ' + fmtOdds(curProp.under.price) + ' <span class="nfl-book-tag">' + esc(curProp.under.book) + '</span></span>' : '') +
        '</div>' +
      '</div>' +

      renderBarChart(chartGames, ST.market, line, side, p.opponent) +
      stripHtml +
      altHtml +
    '</div>' +
  '</div>';

  return '<div class="nfl-pr-layout">' + railHtml + mainCol + '<div class="nfl-pr-side">' + renderSidePanel(p) + '</div></div>';
}

/* ==================== 3. TOUCHDOWNS TAB ==================== */
function renderTouchdowns(){
  const renderDefCard = (defTeam, oppName) => {
    const d = DATA.defense[defTeam];
    const fpa = d.fantasyPointsAllowed;
    const rz = d.redZoneDefense;
    const tLogo = DATA.teamLogos[defTeam] ? DATA.teamLogos[defTeam].logo : '';
    const rows = [
      { label: 'vs WR', rk: fpa.WR.rank, val: fpa.WR.display + ' FPPG' },
      { label: 'vs TE', rk: fpa.TE.rank, val: fpa.TE.display + ' FPPG' },
      { label: 'vs RB', rk: fpa.RB.rank, val: fpa.RB.display + ' FPPG' },
      { label: 'vs QB', rk: fpa.QB.rank, val: fpa.QB.display + ' FPPG' },
    ];
    const sorted = rows.slice().sort((a,b) => b.rk - a.rk);
    return '<div class="nfl-card">' +
      '<div class="nfl-card-head">' +
        '<div class="nfl-card-title"><img src="' + tLogo + '" style="width:20px;height:20px" alt="' + defTeam + '">' + esc(teamNick(defTeam)) + ' Defense <small>faces ' + esc(oppName) + '</small></div>' +
        '<span class="nfl-rk-badge ' + fpaRkClass(rz.rz_td_pct.rank) + '">RZ TD% ' + esc(rz.rz_td_pct.display) + ' (#' + rz.rz_td_pct.rank + ')</span>' +
      '</div>' +
      rows.map(r => {
        // Diverging bar from center (rank 16.5): >16.5 extends right in green (softer), <16.5 extends left in red (tougher)
        const delta = (r.rk - 16.5) / 15.5; // -1 to +1
        const pct = Math.min(48, Math.abs(delta) * 48);
        const left = delta >= 0 ? 50 : (50 - pct);
        const col = delta >= 0.25 ? '#34d399' : delta <= -0.25 ? '#ef5350' : '#f2b632';
        return '<div class="nfl-div-row">' +
          '<b>' + r.label + '</b>' +
          '<div class="nfl-div-track"><div class="nfl-div-mid"></div><div class="nfl-div-bar" style="left:' + left.toFixed(1) + '%;width:' + pct.toFixed(1) + '%;background:' + col + '"></div></div>' +
          '<div style="text-align:right"><span class="nfl-rk-badge ' + fpaRkClass(r.rk) + '">#' + r.rk + '</span></div>' +
        '</div>';
      }).join('') +
      '<div style="font-size:11px;color:var(--dim);margin-top:8px;padding-top:8px;border-top:1px solid var(--line)">' +
        'Leakiest <b style="color:#4ade80">' + sorted[0].label + ' (#' + sorted[0].rk + ')</b> · Toughest <b style="color:#f87171">' + sorted[3].label + ' (#' + sorted[3].rk + ')</b> · RZ TDs Allowed: <b>' + rz.rz_rush_tds.display + ' Rush</b> / <b>' + rz.rz_pass_tds.display + ' Pass</b>' +
      '</div></div>';
  };

  const list = DATA.touchdowns.players.filter(td => {
    if(ST.tdPos !== 'ALL' && td.position !== ST.tdPos) return false;
    if(ST.tdTeam !== 'ALL' && td.team !== ST.tdTeam) return false;
    if(!td.markets[ST.tdMarket]) return false;
    return true;
  });

  const maxRz = Math.max(...list.map(x => x.rz_opps || 0), 1);

  const awayT = gameAway(), homeT = gameHome();
  let html = '<div class="nfl-td-def-grid">' +
    renderDefCard(homeT, teamNick(awayT)) +
    renderDefCard(awayT, teamNick(homeT)) +
  '</div>';

  html += '<div class="nfl-controls">' +
    '<div class="nfl-seg">' +
      ['ALL','WR','TE','RB','QB'].map(pos => '<button data-td-pos="' + pos + '" class="' + (ST.tdPos === pos ? 'on' : '') + '">' + (pos === 'ALL' ? 'All Pos' : pos) + '</button>').join('') +
    '</div>' +
    '<div class="nfl-seg">' +
      [['ALL','Both Teams'],[awayT, teamNick(awayT)],[homeT, teamNick(homeT)]].map(([k,l]) => '<button data-td-team="' + k + '" class="' + (ST.tdTeam === k ? 'on' : '') + '">' + l + '</button>').join('') +
    '</div>' +
    '<div class="nfl-seg">' +
      [['player_anytime_td','Anytime TD'],['player_1st_td','1st TD'],['player_2plus_td','2+ TD'],['player_last_td','Last TD']].map(([k,l]) => '<button data-td-mkt="' + k + '" class="' + (ST.tdMarket === k ? 'on' : '') + '">' + l + '</button>').join('') +
    '</div>' +
    '<div class="nfl-count"><b>' + list.length + '</b> players</div>' +
  '</div>';

  html += '<div class="nfl-table-wrap"><table class="nfl-table"><thead><tr>' +
    '<th>Player</th>' +
    '<th>Odds</th>' +
    '<th class="r">SR Proj / Edge</th>' +
    '<th class="c">2026 TDs</th>' +
    '<th class="c">Season Rate</th>' +
    '<th class="c">L10</th>' +
    '<th class="c">L5</th>' +
    '<th class="c">H2H</th>' +
    '<th>Red Zone Volume</th>' +
    '<th class="c">Opp Matchup</th>' +
  '</tr></thead><tbody>';

  for(const td of list){
    const mkt = td.markets[ST.tdMarket] || {};
    const pObj = DATA.players[td.slug];
    const tLogo = DATA.teamLogos[td.team] ? DATA.teamLogos[td.team].logo : '';
    const def = DATA.defense[td.opponent];
    const fpa = def && def.fantasyPointsAllowed ? def.fantasyPointsAllowed[posGroup(td.position)] : null;
    const l5Pct = td.l5_total ? Math.round(100 * td.l5_td_games / td.l5_total) : null;
    const l10Pct = td.l10_total ? Math.round(100 * td.l10_td_games / td.l10_total) : null;
    const alignStr = (td.position === 'RB' && pObj && pObj.alignment && pObj.alignment.backfield_rate_derived)
      ? 'Backfield (' + fmt1(pObj.alignment.backfield_rate_derived.value) + '%)'
      : (pObj && pObj.alignment && pObj.alignment.slot_rate && pObj.alignment.slot_rate.value !== null
          ? (pObj.alignment.slot_rate.value >= 50 ? 'Mostly Slot (' + fmt1(pObj.alignment.slot_rate.value) + '%)' : 'Wide (' + fmt1(pObj.alignment.perimeter_rate.value) + '%)')
          : td.position);

    html += '<tr data-open-player="' + esc(td.slug) + '" data-open-market="player_anytime_td" data-open-line="0.5">' +
      '<td><div class="nfl-pcell">' +
        '<div class="nfl-av"><img class="head" src="' + (td.headshot || '') + '" alt="' + esc(td.name) + '" crossorigin="anonymous">' + (tLogo ? '<img class="tm" src="' + tLogo + '" alt="' + esc(td.team) + '" crossorigin="anonymous">' : '') + '</div>' +
        '<div><div class="nfl-pname">' + esc(td.name) + '</div><div class="nfl-psub"><span class="nfl-role-tag">' + esc(td.depthRole) + '</span><span>' + esc(alignStr) + '</span></div></div>' +
      '</div></td>' +
      '<td><span class="nfl-odds-chip">' + fmtOdds(mkt.over && mkt.over.price) + ' <span class="nfl-book-tag">' + esc((mkt.over && mkt.over.book) || '') + '</span></span></td>' +
      '<td class="r"><b style="color:var(--teal)">' + (mkt.proj !== null && mkt.proj !== undefined ? fmt2(mkt.proj) + ' TD' : '—') + '</b>' +
        (mkt.edge !== null && mkt.edge !== undefined ? '<div style="font-size:10px;color:' + (mkt.edge_side === 'o' ? '#4ade80' : 'var(--dim)') + '">Edge ' + fmt1(mkt.edge) + '% (' + (mkt.edge_side || 'o').toUpperCase() + ')</div>' : '') +
      '</td>' +
      '<td class="c"><b>' + td.tds_2026 + '</b><div style="font-size:10px;color:var(--dim)">' + td.rush_tds_2026 + 'R / ' + td.rec_tds_2026 + 'Rec</div></td>' +
      '<td><div class="nfl-hr-cell ' + hrClass(td.td_rate_2026) + '"><b>' + (td.td_rate_2026 !== null ? Math.round(td.td_rate_2026) + '%' : '—') + '</b><span>' + td.games_with_td_2026 + '/' + td.games_2026 + '</span></div></td>' +
      '<td><div class="nfl-hr-cell ' + hrClass(l10Pct) + '"><b>' + (l10Pct !== null ? l10Pct + '%' : '—') + '</b><span>' + td.l10_td_games + '/' + td.l10_total + '</span></div></td>' +
      '<td><div class="nfl-hr-cell ' + hrClass(l5Pct) + '"><b>' + (l5Pct !== null ? l5Pct + '%' : '—') + '</b><span>' + td.l5_td_games + '/' + td.l5_total + '</span></div></td>' +
      '<td class="c"><b>' + td.h2h_tds + ' TD</b><div style="font-size:10px;color:var(--dim)">in ' + td.h2h_games + 'g</div></td>' +
      '<td style="min-width:165px"><div><b>' + td.rz_opps + '</b> RZ opps <span style="font-size:10px;color:var(--dim)">(' + td.rz_rush_att + ' att · ' + td.rz_targets + ' tgt)</span></div>' +
        '<div class="nfl-bar-bg"><div class="nfl-bar-fill g" style="width:' + Math.min(100, Math.round(100 * td.rz_opps / maxRz)) + '%"></div></div>' +
      '</td>' +
      '<td class="c"><span class="nfl-rk-badge ' + fpaRkClass(fpa && fpa.rank) + '">' + esc(td.opponent) + ' vs ' + posGroup(td.position) + ' #' + (fpa ? fpa.rank : '—') + '</span></td>' +
    '</tr>';
  }
  html += '</tbody></table></div>';
  return html;
}

/* ==================== 4. ROLE MATCHUPS TAB ==================== */
function renderRoleMatchups(){
  const mode = ST.roleMode; // 'receiving' | 'rushing' | 'passing'

  const renderPanel = (offTeam, defTeam) => {
    const rm = DATA.roleMatchups[defTeam];
    const offLogo = DATA.teamLogos[offTeam] ? DATA.teamLogos[offTeam].logo : '';
    const defLogo = DATA.teamLogos[defTeam] ? DATA.teamLogos[defTeam].logo : '';
    const defName = teamFull(defTeam);
    const offName = teamFull(offTeam);

    let html = '<div class="nfl-role-panel">' +
      '<div class="nfl-role-hdr">' +
        '<div class="match"><img src="' + offLogo + '" alt="' + offTeam + '"><span>' + offTeam + ' Offense</span><span style="color:var(--faint)">vs</span><img src="' + defLogo + '" alt="' + defTeam + '"><span>' + defTeam + ' Defense</span></div>' +
        '<span class="nfl-pill">13 GP · 2026</span>' +
      '</div>';

    // Top table: Defense Allows per game by role
    const rows = rm[mode] || [];
    html += '<div class="nfl-role-subhdr"><b>' + defName + ' Allows / Game</b><span>Click any role for weekly opponent logs</span></div>';

    if(mode === 'receiving'){
      html += '<table class="nfl-role-tbl"><thead><tr><th>Role</th><th>Pos Rank</th><th>TGT</th><th>REC</th><th>REC YDS</th><th>REC TD</th><th>FPPG</th></tr></thead><tbody>';
      for(const r of rows){
        const pos = r.role.replace(/[0-9]+$/, '');
        const fpa = rm.fpaRanks[pos];
        const rkCls = fpaRkClass(fpa && fpa.rank);
        const key = defTeam + ':' + r.role;
        const exp = ST.expandedRole === key;
        html += '<tr class="clickable" data-exp-role="' + key + '">' +
          '<td><span class="nfl-role-tag">' + r.role + '</span> ' + (exp ? '▾' : '▸') + '</td>' +
          '<td><span class="nfl-rk-badge ' + rkCls + '">#' + (fpa ? fpa.rank : '—') + '</span></td>' +
          '<td>' + fmt1(r.targets_pg) + '</td>' +
          '<td>' + fmt1(r.rec_pg) + '</td>' +
          '<td><span class="nfl-role-cell ' + rkCls + '">' + fmt1(r.rec_yds_pg) + '</span></td>' +
          '<td>' + r.rec_tds_total + '</td>' +
          '<td><b>' + fmt1(r.fp_pg) + '</b></td>' +
        '</tr>';
        if(exp){
          html += '<tr><td colspan="7" style="text-align:left;padding:4px 0"><div class="nfl-role-logs">' +
            '<b style="color:var(--teal)">2026 Opposing ' + r.role + 's vs ' + defTeam + ':</b> ' +
            r.logs.slice(0, 8).map(l => 'W' + l.week + ' ' + esc(l.player) + ' (' + esc(l.opp) + ': <b>' + l.receptions + '/' + l.targets + ', ' + l.rec_yds + 'y' + (l.rec_tds ? ', ' + l.rec_tds + 'TD' : '') + '</b>)').join(' · ') +
          '</div></td></tr>';
        }
      }
      html += '</tbody></table>';
    }
    else if(mode === 'rushing'){
      html += '<table class="nfl-role-tbl"><thead><tr><th>Role</th><th>Pos Rank</th><th>ATT</th><th>RUSH YDS</th><th>YPC</th><th>RUSH TD</th><th>FPPG</th></tr></thead><tbody>';
      for(const r of rows){
        const pos = r.role.replace(/[0-9]+$/, '');
        const fpa = rm.fpaRanks[pos];
        const rkCls = fpaRkClass(fpa && fpa.rank);
        const key = defTeam + ':' + r.role;
        const exp = ST.expandedRole === key;
        html += '<tr class="clickable" data-exp-role="' + key + '">' +
          '<td><span class="nfl-role-tag">' + r.role + '</span> ' + (exp ? '▾' : '▸') + '</td>' +
          '<td><span class="nfl-rk-badge ' + rkCls + '">#' + (fpa ? fpa.rank : '—') + '</span></td>' +
          '<td>' + fmt1(r.rush_att_pg) + '</td>' +
          '<td><span class="nfl-role-cell ' + rkCls + '">' + fmt1(r.rush_yds_pg) + '</span></td>' +
          '<td>' + fmt2(r.ypc) + '</td>' +
          '<td>' + r.rush_tds_total + '</td>' +
          '<td><b>' + fmt1(r.fp_pg) + '</b></td>' +
        '</tr>';
        if(exp){
          html += '<tr><td colspan="7" style="text-align:left;padding:4px 0"><div class="nfl-role-logs">' +
            '<b style="color:var(--teal)">2026 Opposing ' + r.role + 's vs ' + defTeam + ':</b> ' +
            r.logs.slice(0, 8).map(l => 'W' + l.week + ' ' + esc(l.player) + ' (' + esc(l.opp) + ': <b>' + l.rush_att + ' att, ' + l.rush_yds + 'y' + (l.rush_tds ? ', ' + l.rush_tds + 'TD' : '') + '</b>)').join(' · ') +
          '</div></td></tr>';
        }
      }
      html += '</tbody></table>';
    }
    else { // passing
      html += '<table class="nfl-role-tbl"><thead><tr><th>Role</th><th>QB Rank</th><th>CMP</th><th>ATT</th><th>PASS YDS</th><th>TD / INT</th><th>RUSH YDS</th><th>FPPG</th></tr></thead><tbody>';
      for(const r of rows){
        const fpa = rm.fpaRanks.QB;
        const rkCls = fpaRkClass(fpa && fpa.rank);
        const key = defTeam + ':' + r.role;
        const exp = ST.expandedRole === key;
        html += '<tr class="clickable" data-exp-role="' + key + '">' +
          '<td><span class="nfl-role-tag">QB1</span> ' + (exp ? '▾' : '▸') + '</td>' +
          '<td><span class="nfl-rk-badge ' + rkCls + '">#' + (fpa ? fpa.rank : '—') + '</span></td>' +
          '<td>' + fmt1(r.comp_pg) + '</td>' +
          '<td>' + fmt1(r.att_pg) + '</td>' +
          '<td><span class="nfl-role-cell ' + rkCls + '">' + fmt1(r.pass_yds_pg) + '</span></td>' +
          '<td>' + r.pass_tds_total + ' / ' + r.ints_total + '</td>' +
          '<td>' + fmt1(r.rush_yds_pg) + '</td>' +
          '<td><b>' + fmt1(r.fp_pg) + '</b></td>' +
        '</tr>';
        if(exp){
          html += '<tr><td colspan="8" style="text-align:left;padding:4px 0"><div class="nfl-role-logs">' +
            '<b style="color:var(--teal)">2026 Opposing QBs vs ' + defTeam + ':</b> ' +
            r.logs.slice(0, 8).map(l => 'W' + l.week + ' ' + esc(l.player) + ' (' + esc(l.opp) + ': <b>' + l.pass_yds + 'y, ' + l.pass_tds + 'TD, ' + l.ints + 'INT</b>)').join(' · ') +
          '</div></td></tr>';
        }
      }
      html += '</tbody></table>';
    }

    // Bottom table: Offense Players holding those roles this week
    const offPlayers = Object.values(DATA.players).filter(p => {
      if(p.team !== offTeam) return false;
      if(mode === 'receiving') return ['WR','TE','RB'].includes(p.position);
      if(mode === 'rushing') return ['RB','QB'].includes(p.position);
      return p.position === 'QB';
    }).map(p => {
      const g26 = p.games.filter(g => g.season === 2026);
      const n = g26.length || 1;
      const sum = k => g26.reduce((a,g) => a + Number((g.stats && g.stats[k]) || 0), 0);
      const propKey = mode === 'receiving' ? 'player_reception_yds' : (mode === 'rushing' ? 'player_rush_yds' : 'player_pass_yds');
      const prop = DATA.props.find(pr => pr.slug === p.slug && pr.prop_type === propKey);
      const l5 = prop ? calcSlice(p.games.slice(0, 5), propKey, prop.line, 'o') : null;
      return {
        p, gp: g26.length, prop, l5, propKey,
        tgt_pg: sum('player_targets') / n, rec_pg: sum('player_receptions') / n, rec_yds_pg: sum('player_reception_yds') / n,
        rush_att_pg: sum('player_rush_attempts') / n, rush_yds_pg: sum('player_rush_yds') / n,
        pass_yds_pg: sum('player_pass_yds') / n, pass_tds: sum('player_pass_tds'),
      };
    }).filter(x => x.gp > 0 || x.prop).sort((a,b) => {
      if(mode === 'receiving') return b.rec_yds_pg - a.rec_yds_pg;
      if(mode === 'rushing') return b.rush_yds_pg - a.rush_yds_pg;
      return b.pass_yds_pg - a.pass_yds_pg;
    }).slice(0, 9);

    html += '<div class="nfl-role-subhdr"><b>' + offName + ' Players</b><span>Click player to open research</span></div>';
    if(mode === 'receiving'){
      html += '<table class="nfl-role-tbl"><thead><tr><th>Player</th><th>GP</th><th>TGT/G</th><th>REC/G</th><th>YDS/G</th><th>Line</th><th>L5</th></tr></thead><tbody>' +
        offPlayers.map(x => '<tr class="clickable" data-open-player="' + esc(x.p.slug) + '" data-open-market="' + x.propKey + '" data-open-line="' + (x.prop ? x.prop.line : 0.5) + '">' +
          '<td><span class="nfl-role-tag">' + esc(x.p.depthRole) + '</span> <b>' + esc(x.p.name) + '</b></td>' +
          '<td>' + x.gp + '</td><td>' + fmt1(x.tgt_pg) + '</td><td>' + fmt1(x.rec_pg) + '</td><td><b>' + fmt1(x.rec_yds_pg) + '</b></td>' +
          '<td>' + (x.prop ? 'o' + x.prop.line : '—') + '</td>' +
          '<td>' + (x.l5 && x.l5.pct !== null ? '<span class="nfl-rk-badge ' + (x.l5.pct >= 60 ? 'rk-easy' : x.l5.pct >= 40 ? 'rk-mid' : 'rk-hard') + '">' + Math.round(x.l5.pct) + '%</span>' : '—') + '</td>' +
        '</tr>').join('') +
      '</tbody></table>';
    } else if(mode === 'rushing'){
      html += '<table class="nfl-role-tbl"><thead><tr><th>Player</th><th>GP</th><th>ATT/G</th><th>YDS/G</th><th>RZ Att</th><th>Line</th><th>L5</th></tr></thead><tbody>' +
        offPlayers.map(x => '<tr class="clickable" data-open-player="' + esc(x.p.slug) + '" data-open-market="' + x.propKey + '" data-open-line="' + (x.prop ? x.prop.line : 0.5) + '">' +
          '<td><span class="nfl-role-tag">' + esc(x.p.depthRole) + '</span> <b>' + esc(x.p.name) + '</b></td>' +
          '<td>' + x.gp + '</td><td>' + fmt1(x.rush_att_pg) + '</td><td><b>' + fmt1(x.rush_yds_pg) + '</b></td><td>' + (x.p.redZone ? x.p.redZone.rz_rush_att : 0) + '</td>' +
          '<td>' + (x.prop ? 'o' + x.prop.line : '—') + '</td>' +
          '<td>' + (x.l5 && x.l5.pct !== null ? '<span class="nfl-rk-badge ' + (x.l5.pct >= 60 ? 'rk-easy' : x.l5.pct >= 40 ? 'rk-mid' : 'rk-hard') + '">' + Math.round(x.l5.pct) + '%</span>' : '—') + '</td>' +
        '</tr>').join('') +
      '</tbody></table>';
    } else {
      html += '<table class="nfl-role-tbl"><thead><tr><th>Player</th><th>GP</th><th>PASS YDS/G</th><th>PASS TD</th><th>RUSH YDS/G</th><th>Line</th><th>L5</th></tr></thead><tbody>' +
        offPlayers.map(x => '<tr class="clickable" data-open-player="' + esc(x.p.slug) + '" data-open-market="' + x.propKey + '" data-open-line="' + (x.prop ? x.prop.line : 0.5) + '">' +
          '<td><span class="nfl-role-tag">' + esc(x.p.depthRole) + '</span> <b>' + esc(x.p.name) + '</b></td>' +
          '<td>' + x.gp + '</td><td><b>' + fmt1(x.pass_yds_pg) + '</b></td><td>' + x.pass_tds + '</td><td>' + fmt1(x.rush_yds_pg) + '</td>' +
          '<td>' + (x.prop ? 'o' + x.prop.line : '—') + '</td>' +
          '<td>' + (x.l5 && x.l5.pct !== null ? '<span class="nfl-rk-badge ' + (x.l5.pct >= 60 ? 'rk-easy' : x.l5.pct >= 40 ? 'rk-mid' : 'rk-hard') + '">' + Math.round(x.l5.pct) + '%</span>' : '—') + '</td>' +
        '</tr>').join('') +
      '</tbody></table>';
    }

    html += '</div>';
    return html;
  };

  return '<div class="nfl-controls">' +
    '<div class="nfl-seg">' +
      [['receiving','Receiving'],['rushing','Rushing'],['passing','Passing']].map(([k,l]) =>
        '<button data-role-mode="' + k + '" class="' + (mode === k ? 'on' : '') + '">' + l + '</button>'
      ).join('') +
    '</div>' +
    '<div style="font-size:11.5px;color:var(--dim)">Role Matchups derived from 2026 weekly game-logs-against + official 32-team FPPG Allowed ranks (<b style="color:#4ade80">#22–32</b> softest · <b style="color:#f87171">#1–11</b> toughest).</div>' +
  '</div>' +
  '<div class="nfl-roles-grid">' +
    renderPanel(gameAway(), gameHome()) +
    renderPanel(gameHome(), gameAway()) +
  '</div>';
}

/* ==================== RENDER & EVENTS ==================== */
function render(){
  const root = document.getElementById('panel-nfl');
  if(!root) return;
  if(!DATA){
    root.innerHTML = '<div class="nfl-shell"><div class="empty">Loading NFL research data…</div></div>';
    return;
  }

  let body = '';
  if(ST.view === 'props') body = renderPropsGrid();
  else if(ST.view === 'player') body = renderPlayerView();
  else if(ST.view === 'touchdowns') body = renderTouchdowns();
  else if(ST.view === 'roles') body = renderRoleMatchups();

  root.innerHTML = '<div class="nfl-shell">' +
    renderHeaderBar() +
    body +
    '<div class="nfl-footer">' +
      '<span>Data powered by <a href="https://statrankings.com/checkout?affiliate_slug=wp" target="_blank" rel="noopener">StatRankings</a> · Use code <b style="color:var(--teal)">WP</b> for 20% off</span>' +
      '<span>Week ' + DATA.meta.week + ' · ' + esc(DATA.game.away) + ' @ ' + esc(DATA.game.home) + ' · Updated ' + esc(DATA.meta.updated_label || 'Dec 21, 2026') + '</span>' +
    '</div>' +
  '</div>';

  bindEvents(root);
}

function bindEvents(root){
  root.querySelectorAll('[data-nfl-nav]').forEach(b => b.addEventListener('click', () => {
    ST.view = b.dataset.nflNav;
    syncHash();
    render();
  }));

  // Props Grid controls
  root.querySelectorAll('[data-side]').forEach(b => b.addEventListener('click', () => { ST.side = b.dataset.side; render(); }));
  root.querySelectorAll('[data-team]').forEach(b => b.addEventListener('click', () => { ST.team = b.dataset.team; render(); }));
  const qEl = root.querySelector('#nfl-q');
  if(qEl){
    qEl.addEventListener('input', () => { ST.q = qEl.value; render(); const n = document.getElementById('nfl-q'); if(n){ n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
  }
  const catEl = root.querySelector('#nfl-cat');
  if(catEl) catEl.addEventListener('change', () => { ST.cat = catEl.value; render(); });
  root.querySelectorAll('th[data-sort]').forEach(th => th.addEventListener('click', () => {
    const k = th.dataset.sort;
    if(ST.sort === k) ST.sortDir = ST.sortDir === 'desc' ? 'asc' : 'desc';
    else { ST.sort = k; ST.sortDir = k === 'player' ? 'asc' : 'desc'; }
    render();
  }));

  // Open Player Research from any table row
  root.querySelectorAll('[data-open-player]').forEach(tr => tr.addEventListener('click', () => {
    openPlayer(tr.dataset.openPlayer, tr.dataset.openMarket, parseFloat(tr.dataset.openLine), ST.side);
  }));

  // Player Research controls
  root.querySelectorAll('[data-rail]').forEach(b => b.addEventListener('click', () => {
    openPlayer(b.dataset.rail, null, null, ST.pSide);
  }));
  root.querySelectorAll('[data-market]').forEach(b => b.addEventListener('click', () => {
    ST.market = b.dataset.market;
    ST.line = parseFloat(b.dataset.mline);
    syncHash();
    render();
  }));
  root.querySelectorAll('[data-pside]').forEach(b => b.addEventListener('click', () => {
    ST.pSide = b.dataset.pside;
    syncHash();
    render();
  }));
  root.querySelectorAll('[data-ladj]').forEach(b => b.addEventListener('click', () => {
    const d = parseInt(b.dataset.ladj, 10);
    const step = (ST.market.includes('yds') || ST.market.includes('longest')) ? 1 : 0.5;
    const cur = ST.line !== null ? ST.line : 0.5;
    ST.line = Math.max(0.5, Math.round((cur + d * step) * 2) / 2);
    syncHash();
    render();
  }));
  root.querySelectorAll('[data-alt]').forEach(b => b.addEventListener('click', () => {
    ST.line = parseFloat(b.dataset.alt);
    syncHash();
    render();
  }));
  root.querySelectorAll('[data-range]').forEach(b => b.addEventListener('click', () => {
    ST.range = b.dataset.range;
    render();
  }));
  root.querySelectorAll('[data-side-tab]').forEach(b => b.addEventListener('click', () => {
    ST.sideTab = b.dataset.sideTab;
    render();
  }));
  root.querySelectorAll('[data-rt-mode]').forEach(b => b.addEventListener('click', () => {
    ST.rtMode = b.dataset.rtMode;
    render();
  }));

  // Copy Image & Share Link
  const copyBtn = root.querySelector('#nfl-copy-btn');
  if(copyBtn) copyBtn.addEventListener('click', () => {
    const card = document.getElementById('nfl-export-card');
    if(card && window.ZS_COPY) window.ZS_COPY.copyImage(card, copyBtn, 860);
  });
  const shareBtn = root.querySelector('#nfl-share-btn');
  if(shareBtn) shareBtn.addEventListener('click', () => {
    syncHash();
    const url = location.href;
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(url).then(() => {
        if(window.ZS_COPY) window.ZS_COPY.toast('Link copied to clipboard');
      });
    }
  });

  // Touchdowns controls
  root.querySelectorAll('[data-td-pos]').forEach(b => b.addEventListener('click', () => { ST.tdPos = b.dataset.tdPos; render(); }));
  root.querySelectorAll('[data-td-team]').forEach(b => b.addEventListener('click', () => { ST.tdTeam = b.dataset.tdTeam; render(); }));
  root.querySelectorAll('[data-td-mkt]').forEach(b => b.addEventListener('click', () => { ST.tdMarket = b.dataset.tdMkt; render(); }));

  // Role Matchups controls
  root.querySelectorAll('[data-role-mode]').forEach(b => b.addEventListener('click', () => { ST.roleMode = b.dataset.roleMode; ST.expandedRole = null; render(); }));
  root.querySelectorAll('[data-exp-role]').forEach(tr => tr.addEventListener('click', () => {
    const k = tr.dataset.expRole;
    ST.expandedRole = (ST.expandedRole === k) ? null : k;
    render();
  }));
}

function loadData(subHash){
  if(DATA){
    parseSubHash(subHash);
    render();
    return;
  }
  if(LOADING) return;
  LOADING = true;
  render();
  fetch('nfl_data.json?t=' + Date.now(), { cache: 'no-store' })
    .then(r => { if(!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => {
      DATA = d;
      LOADING = false;
      parseSubHash(subHash);
      render();
    })
    .catch(err => {
      LOADING = false;
      const root = document.getElementById('panel-nfl');
      if(root) root.innerHTML = '<div class="nfl-shell"><div class="empty">Could not load NFL preview data (' + esc(err.message) + ').</div></div>';
    });
}

window.ZS_NFL = {
  onShow(subHash){
    MOUNTED = true;
    loadData(subHash || '');
  }
};
})();
