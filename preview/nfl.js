(function(){
'use strict';

let DATA = null;
let LOADING = false;
let MOUNTED = false;

const ST = {
  view: 'props',        // 'props' | 'player' | 'touchdowns' | 'roles'
  showInj: false,       // inline injury report drawer toggle
  // Props grid filters
  side: 'o',            // 'o' | 'u'
  q: '',
  team: 'ALL',
  cat: 'ALL',           // 'ALL' | 'Passing' | 'Rushing' | 'Receiving' | 'Touchdowns' | 'Kicking' | 'Defense'
  hrFilter: 'ALL',
  hr80: false,
  favOnly: false,
  underView: 'props',
  overlayPushed: false,
  splits: [],               // [{slug, mode:'with'|'without', kind:'tm'|'opp'}]
  todayOut: false,
  sort: 'shark',        // 'shark' | 'edge' | 'l10' | 'l5' | 's26' | 's25' | 'h2h' | 'proj' | 'streak' | 'player'
  sortDir: 'desc',
  // Player research state
  slug: null,
  market: 'player_reception_yds',
  line: null,
  pSide: 'o',
  range: 'l10',         // 'l5' | 'l10' | 's26' | 's25' | 'h2h' | 'all'
  locFilter: 'all',     // 'all' | 'home' | 'away'
  ptOnly: false,        // player chart: primetime games only (kickoff >= 7:00 PM ET)
  similarOnly: false,   // player chart: similar-matchup games only (does not affect The Reef)
  sideTab: 'alignment', // 'alignment' | 'routetree' | 'coverage' | 'matchup'
  rtMode: 'tree',       // 'tree' | 'table'
  // Touchdowns state
  tdPos: 'ALL',
  tdTeam: 'ALL',
  tdMarket: 'player_anytime_td',
  tdQ: '',
  tdSort: null,        // null = default feed order; else column key
  tdSortDir: 'desc',
  tdL10Min: 'ALL',     // 'ALL' | '50' | '60' | '70' | '80'
  tdHasOdds: false,
  // Roles state
  roleMode: 'receiving', // 'receiving' | 'rushing' | 'passing'
  game: 'all',          // multi-game slate: 'all' | game id
  slatePt: false,       // slate quick-filter: Week 16 primetime games only
  expandedRole: null,
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtOdds = p => (p === null || p === undefined || isNaN(p)) ? '—' : (Number(p) > 0 ? '+' + Number(p) : String(Number(p)));
const fmt1 = v => (v === null || v === undefined || isNaN(v)) ? '—' : Number(v).toFixed(1);
const fmt2 = v => (v === null || v === undefined || isNaN(v)) ? '—' : Number(v).toFixed(2);
function fmtCountDisp(metric){
  if(!metric) return '—';
  const n = Number(metric.value);
  if(metric.value !== null && metric.value !== undefined && metric.value !== '' && isFinite(n) && Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  return metric.display || '—';
}
function ordinalRank(n){
  const v = Math.abs(Math.round(Number(n)));
  if(!isFinite(v)) return '';
  const mod100 = v % 100;
  if(mod100 >= 11 && mod100 <= 13) return v + 'th';
  switch(v % 10){
    case 1: return v + 'st';
    case 2: return v + 'nd';
    case 3: return v + 'rd';
    default: return v + 'th';
  }
}
function shellShareSubtitle(cell){
  if(!cell || cell.value === null || cell.value === undefined || cell.value === '') return '—';
  const rankTxt = cell.rank || (cell.rank_number != null ? ordinalRank(cell.rank_number) : '');
  const pool = cell.pool;
  if(rankTxt && pool) return 'of his routes, ' + rankTxt + ' of ' + pool;
  if(rankTxt) return 'of his routes, ' + rankTxt;
  if(pool) return 'of his routes, pool of ' + pool;
  return 'of his routes';
}
function gamesHaveStat(games, statKey){
  return (games || []).some(g => g && g.stats && Object.prototype.hasOwnProperty.call(g.stats, statKey));
}
function defaultMarketFor(slug){
  const p = DATA && DATA.players ? DATA.players[slug] : null;
  const pos = String((p && p.position) || '').toUpperCase();
  const pref = { QB: 'player_pass_yds', RB: 'player_rush_yds', WR: 'player_reception_yds', TE: 'player_reception_yds', K: 'player_kicking_points' }[pos];
  const props = (DATA && DATA.props ? DATA.props : []).filter(x => x.slug === slug);
  if(pref && props.some(x => x.prop_type === pref)) return pref;
  const nonTd = props.find(x => catOf(x.prop_type) !== 'Touchdowns');
  if(nonTd) return nonTd.prop_type;
  if(props[0]) return props[0].prop_type;
  return pref || 'player_reception_yds';
}
function hasStatValue(v){
  return v !== null && v !== undefined && v !== '';
}
function fmtNullableNum(v, digits){
  if(v !== 0 && !hasStatValue(v)) return null;
  const n = Number(v);
  if(!isFinite(n)) return null;
  if(digits === 0 || Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  return n.toFixed(digits == null ? 1 : digits);
}
function fmtPct100(v){
  if(v !== 0 && !hasStatValue(v)) return null;
  const n = Number(v);
  if(!isFinite(n)) return null;
  return fmt1(n) + '%';
}
function usagePctDisplay(cell){
  if(!cell || (cell.value !== 0 && !hasStatValue(cell.value))) return '—';
  const d = cell.display;
  if(d && String(d).indexOf('%') >= 0) return String(d);
  return fmt1(cell.value) + '%';
}
function usagePlainDisplay(cell){
  if(!cell || (cell.value !== 0 && !hasStatValue(cell.value))) return '—';
  if(cell.display !== null && cell.display !== undefined && cell.display !== '') return String(cell.display);
  return fmt1(cell.value);
}
function rankOfTotal(rank, peerTotal){
  if(rank !== 0 && !hasStatValue(rank)) return '';
  const rk = ordinalRank(rank);
  if(!rk) return '';
  if(peerTotal !== 0 && hasStatValue(peerTotal)) return rk + ' of ' + peerTotal;
  return rk;
}
function renderUsageStatCards(p){
  const u = p.usage || {};
  const specs = [
    { key: 'route_participation', label: 'Route Participation', pct: true },
    { key: 'first_read_share', label: 'First-Read Share', pct: true },
    { key: 'adot', label: 'aDOT', pct: false },
    { key: 'target_separation', label: 'Separation', pct: false },
  ];
  if(!specs.some(s => u[s.key] && (u[s.key].value === 0 || hasStatValue(u[s.key].value)))) return '';
  return '<div class="nfl-card">' +
    '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(p.name) + ' Usage <small>2026</small></div></div>' +
    '<div class="nfl-kpi-strip nfl-usage-strip">' +
    specs.map(s => {
      const cell = u[s.key];
      const val = s.pct ? usagePctDisplay(cell) : usagePlainDisplay(cell);
      const rk = rankOfTotal(cell && cell.rank, cell && cell.peer_total);
      return '<div class="nfl-kpi"><div class="k">' + s.label + '</div><div class="v" style="font-size:16px">' + esc(val) + '</div><div class="s">' + esc(rk || '—') + '</div></div>';
    }).join('') +
    '</div></div>';
}
function renderCatchQuality(p){
  const rows = Array.isArray(p.catch_quality) ? p.catch_quality : [];
  const usable = rows.filter(r => r && ((r.display !== null && r.display !== undefined && r.display !== '') || r.value === 0 || hasStatValue(r.value)));
  if(!usable.length) return '';
  return '<div class="nfl-card">' +
    '<div class="nfl-card-head"><div class="nfl-card-title">Catch Quality</div></div>' +
    '<div class="nfl-kpi-strip nfl-catch-strip">' +
    usable.map(r => {
      const disp = (r.display !== null && r.display !== undefined && r.display !== '') ? String(r.display) : String(r.value);
      const rk = rankOfTotal(r.rank, r.peer_total);
      return '<div class="nfl-kpi"><div class="k">' + esc(r.label || 'Stat') + '</div><div class="v" style="font-size:16px">' + esc(disp) + '</div>' +
        (rk ? '<div class="s">' + esc(rk) + '</div>' : '') + '</div>';
    }).join('') +
    '</div></div>';
}
function shellRowHasData(r){
  if(!r || !r.shell) return false;
  return ['yprr','routes','targets','target_share','receptions','yards','fp_per_route','defense_rate'].some(k => r[k] === 0 || hasStatValue(r[k]));
}
function renderShellPerformance(p, oppName){
  const rows = (Array.isArray((p.coverage || {}).by_shell) ? p.coverage.by_shell : []).filter(shellRowHasData);
  if(!rows.length) return '';
  const cols = [
    { key: 'yprr', label: 'YPRR', fmt: v => fmtNullableNum(v, 2) },
    { key: 'routes', label: 'Routes', fmt: v => fmtNullableNum(v, 0) },
    { key: 'targets', label: 'Targets', fmt: v => fmtNullableNum(v, 0) },
    { key: 'target_share', label: 'Tgt Share', fmt: fmtPct100 },
    { key: 'receptions', label: 'Rec', fmt: v => fmtNullableNum(v, 0) },
    { key: 'yards', label: 'Yards', fmt: v => fmtNullableNum(v, 0) },
    { key: 'fp_per_route', label: 'FP/Route', fmt: v => fmtNullableNum(v, 2) },
    { key: 'defense_rate', label: (oppName || 'Opp') + ' Use', fmt: fmtPct100 },
  ].filter(c => rows.some(r => r[c.key] === 0 || hasStatValue(r[c.key])));
  return '<div class="nfl-card">' +
    '<div class="nfl-card-head"><div class="nfl-card-title">Performance by Coverage Shell</div></div>' +
    '<div class="nfl-tbl-hint">Swipe sideways for more columns</div><div class="nfl-tbl-scroll"><table class="nfl-mini-tbl"><thead><tr><th>Coverage</th>' +
    cols.map(c => '<th class="r">' + esc(c.label) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.map(r => '<tr><td><b>' + esc(r.shell) + '</b></td>' +
      cols.map(c => {
        const txt = (r[c.key] === 0 || hasStatValue(r[c.key])) ? c.fmt(r[c.key]) : null;
        return '<td class="r">' + esc(txt || '—') + '</td>';
      }).join('') +
    '</tr>').join('') +
    '</tbody></table></div></div>';
}
const PERSONNEL_HELP = {
  '10': '1 RB, 0 TE',
  '11': '1 RB, 1 TE',
  '12': '1 RB, 2 TE',
  '13': '1 RB, 3 TE',
  '21': '2 RB, 1 TE',
  '22': '2 RB, 2 TE',
};
function personnelCode(raw){
  return String(raw || '').replace(/\s*personnel$/i, '').trim();
}
function personnelRowHasData(r){
  if(!r || !personnelCode(r.personnel)) return false;
  return ['route_participation','target_rate','yprr'].some(k => r[k] === 0 || hasStatValue(r[k]));
}
function renderPersonnelSplits(p){
  const rows = (Array.isArray(p.personnel_splits) ? p.personnel_splits : []).filter(personnelRowHasData);
  if(!rows.length) return '';
  const cols = [
    { key: 'route_participation', label: 'Route %', fmt: fmtPct100 },
    { key: 'target_rate', label: 'Tgt Rate', fmt: fmtPct100 },
    { key: 'yprr', label: 'YPRR', fmt: v => fmtNullableNum(v, 2) },
  ].filter(c => rows.some(r => r[c.key] === 0 || hasStatValue(r[c.key])));
  return '<div class="nfl-card">' +
    '<div class="nfl-card-head"><div class="nfl-card-title">Personnel Splits</div></div>' +
    '<div class="nfl-tbl-hint">Swipe sideways for more columns</div><div class="nfl-tbl-scroll"><table class="nfl-mini-tbl"><thead><tr><th>Personnel</th>' +
    cols.map(c => '<th class="r">' + c.label + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.map(r => {
      const code = personnelCode(r.personnel);
      const help = PERSONNEL_HELP[code];
      return '<tr><td><b>' + esc(code) + ' personnel</b>' + (help ? '<div class="nfl-personnel-note">' + esc(help) + '</div>' : '') + '</td>' +
        cols.map(c => {
          const txt = (r[c.key] === 0 || hasStatValue(r[c.key])) ? c.fmt(r[c.key]) : null;
          return '<td class="r">' + esc(txt || '—') + '</td>';
        }).join('') +
      '</tr>';
    }).join('') +
    '</tbody></table></div></div>';
}
function sideRowHasData(d){
  if(!d || typeof d !== 'object') return false;
  return ['yprr','targets','target_rate','receptions','catch_rate','yards'].some(k => d[k] === 0 || hasStatValue(d[k]));
}
function qbEntryHasValue(entry){
  if(!entry) return false;
  if(entry.display !== null && entry.display !== undefined && entry.display !== '') return true;
  return entry.value === 0 || hasStatValue(entry.value);
}
function teamItemHasCount(item){
  return item && item.label && (item.count === 0 || hasStatValue(item.count));
}
function renderQbPassProfile(p){
  const profile = p.qb_pass_profile;
  if(!profile || typeof profile !== 'object') return '';
  const qbRows = (Array.isArray(profile.qb) ? profile.qb : []).filter(qbEntryHasValue);
  const teamGroups = (Array.isArray(profile.team) ? profile.team : []).map(g => {
    const items = (g && Array.isArray(g.items) ? g.items : []).filter(teamItemHasCount);
    return { title: g && g.title, items };
  }).filter(g => g.items.length);
  if(!qbRows.length && !teamGroups.length) return '';
  let html = '';
  if(qbRows.length){
    html += '<div class="nfl-card">' +
      '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(p.name) + ' Passing Profile</div></div>' +
      '<div class="nfl-kpi-strip nfl-catch-strip">' +
      qbRows.map(r => {
        const disp = (r.display !== null && r.display !== undefined && r.display !== '') ? String(r.display) : String(r.value);
        const rk = rankOfTotal(r.rank, r.peer_total);
        return '<div class="nfl-kpi"><div class="k">' + esc(r.label || 'Stat') + '</div><div class="v" style="font-size:16px">' + esc(disp) + '</div>' +
          (rk ? '<div class="s">' + esc(rk) + '</div>' : '') + '</div>';
      }).join('') +
      '</div></div>';
  }
  if(teamGroups.length){
    const teamLabel = teamNick(p.team) || p.team;
    html += '<div class="nfl-card">' +
      '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(teamLabel) + ' Team Data</div></div>' +
      '<div class="nfl-team-note">These numbers include all of the team\'s quarterbacks.</div>' +
      teamGroups.map(g => {
        const total = g.items.reduce((sum, it) => sum + Number(it.count || 0), 0);
        return '<div class="nfl-team-group">' +
          (g.title ? '<div class="nfl-team-group-title">' + esc(g.title) + '</div>' : '') +
          g.items.map(it => {
            const count = Number(it.count || 0);
            const pct = total > 0 ? (100 * count / total) : 0;
            return '<div class="nfl-team-row">' +
              '<div class="nfl-team-row-hdr"><span>' + esc(it.label) + '</span><span>' + esc(String(it.count)) + ' · ' + fmt1(pct) + '%</span></div>' +
              '<div class="nfl-bar-bg"><div class="nfl-bar-fill" style="width:' + Math.max(0, Math.min(100, pct)).toFixed(1) + '%"></div></div>' +
            '</div>';
          }).join('') +
        '</div>';
      }).join('') +
    '</div>';
  }
  return html;
}
function renderSideEfficiency(p){
  const se = p.side_efficiency;
  if(!se || typeof se !== 'object') return '';
  const rows = [['Left', se.left], ['Right', se.right]].filter(x => sideRowHasData(x[1]));
  if(!rows.length) return '';
  const cols = [
    { key: 'targets', label: 'Targets', fmt: v => fmtNullableNum(v, 0) },
    { key: 'target_rate', label: 'Tgt Rate', fmt: fmtPct100 },
    { key: 'receptions', label: 'Rec', fmt: v => fmtNullableNum(v, 0) },
    { key: 'catch_rate', label: 'Catch Rate', fmt: fmtPct100 },
    { key: 'yards', label: 'Yards', fmt: v => fmtNullableNum(v, 0) },
    { key: 'yprr', label: 'YPRR', fmt: v => fmtNullableNum(v, 2) },
  ].filter(c => rows.some(x => x[1][c.key] === 0 || hasStatValue(x[1][c.key])) || (c.key === 'yprr' && rows.some(x => x[1].yprr_rank === 0 || hasStatValue(x[1].yprr_rank))));
  return '<div class="nfl-card">' +
    '<div class="nfl-card-head"><div class="nfl-card-title">Left vs. Right Efficiency</div></div>' +
    '<div class="nfl-tbl-hint">Swipe sideways for more columns</div><div class="nfl-tbl-scroll"><table class="nfl-mini-tbl"><thead><tr><th>Side</th>' +
    cols.map(c => '<th class="r">' + c.label + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.map(([label, d]) => '<tr><td><b>' + label + '</b></td>' +
      cols.map(c => {
        if(c.key === 'yprr'){
          const y = (d.yprr === 0 || hasStatValue(d.yprr)) ? c.fmt(d.yprr) : null;
          const rk = (d.yprr_rank === 0 || hasStatValue(d.yprr_rank)) ? ('#' + d.yprr_rank) : '';
          const txt = y ? (y + (rk ? ' ' + rk : '')) : (rk || '—');
          return '<td class="r">' + esc(txt) + '</td>';
        }
        const txt = (d[c.key] === 0 || hasStatValue(d[c.key])) ? c.fmt(d[c.key]) : null;
        return '<td class="r">' + esc(txt || '—') + '</td>';
      }).join('') +
    '</tr>').join('') +
    '</tbody></table></div></div>';
}
const initialsOf = name => String(name || '?').trim().split(/\s+/).map(w => w[0] || '').slice(0, 2).join('').toUpperCase() || '?';

function avatarHtml(src, name, cls){
  const ini = esc(initialsOf(name));
  if(!src) return '<span class="nfl-avatar-fb ' + (cls || '') + '">' + ini + '</span>';
  return '<img class="' + (cls || 'nfl-avatar') + '" src="' + esc(src) + '" alt="' + esc(name) + '" crossorigin="anonymous" onerror="this.onerror=null;var s=document.createElement(\'span\');s.className=\'nfl-avatar-fb\';s.textContent=\'' + ini + '\';this.replaceWith(s)">';
}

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
  player_kicking_points: 'Kicking', player_field_goals_made: 'Kicking', player_extra_points_made: 'Kicking',
  player_defensive_interceptions: 'Defense', player_tackles_assists: 'Defense', player_sacks: 'Defense',
};
const catOf = pt => CAT_MAP[pt] || 'Other';

const SHORT_LABELS = {
  player_pass_yds: 'Pass Yds', player_pass_completions: 'Completions', player_pass_attempts: 'Pass Att',
  player_pass_tds: 'Pass TDs', player_pass_interceptions: 'INTs', player_longest_completion: 'Long Comp',
  player_pass_rush_yds: 'Pass+Rush', player_rush_yds: 'Rush Yds', player_rush_attempts: 'Rush Att',
  player_rush_longest: 'Long Rush', player_rush_reception_yds: 'Rush+Rec',
  player_reception_yds: 'Rec Yds', player_receptions: 'Receptions', player_reception_longest: 'Long Rec',
  player_targets: 'Targets',
  player_anytime_td: 'Anytime TD', player_1st_td: '1st TD', player_last_td: 'Last TD',
  player_2plus_td: '2+ TDs', player_3plus_td: '3+ TDs', team_first_td_scorer: 'Team 1st TD',
  player_kicking_points: 'Kick Pts', player_field_goals_made: 'FGs Made', player_extra_points_made: 'XPs Made',
  player_defensive_interceptions: 'Def INT',
  player_tackles_assists: 'Tackles+Ast', player_solo_tackles: 'Tackles', player_assists: 'Assists',
  player_sacks: 'Sacks', player_4plus_td: '4+ TDs',
};
const shortLabel = pt => SHORT_LABELS[pt] || pt;

function gameAway(){ return (DATA && DATA.game && DATA.game.away) || 'AWAY'; }
function gameHome(){ return (DATA && DATA.game && DATA.game.home) || 'HOME'; }
function teamFull(abbr){
  if(!DATA || !DATA.game) return abbr;
  for(const g of [DATA.game].concat(slateGames())){
    if(!g) continue;
    if(abbr === g.away) return g.away_name || abbr;
    if(abbr === g.home) return g.home_name || abbr;
  }
  return (DATA.teamLogos && DATA.teamLogos[abbr] && DATA.teamLogos[abbr].name) || abbr;
}
function railLast(name){
  const parts = String(name || '').trim().split(/\s+/);
  const suf = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i;
  if(parts.length >= 3 && suf.test(parts[parts.length - 1])) return parts[parts.length - 2] + ' ' + parts[parts.length - 1];
  if(parts.length >= 2 && suf.test(parts[parts.length - 1])) return parts.join(' ');
  return parts[parts.length - 1] || name;
}
function teamNick(abbr){
  const full = teamFull(abbr);
  return full.split(' ').slice(-1)[0];
}

/* ==================== MULTI-GAME SLATE ==================== */
(function(){
  if(document.getElementById('nfl-multigame-css')) return;
  const st = document.createElement('style'); st.id = 'nfl-multigame-css';
  st.textContent = '.nfl-games-strip{display:flex;align-items:stretch;gap:6px;overflow-x:auto;padding-bottom:4px;margin:0 0 10px;scrollbar-width:thin}'
    + '.nfl-game-chip{flex:0 0 auto;display:flex;flex-direction:column;justify-content:center;gap:2px;background:var(--zs-surf);border:1px solid var(--zs-bdr2);border-radius:8px;padding:6px 10px;cursor:pointer;color:var(--zs-dim);text-align:left;min-width:112px;font:inherit}'
    + '.nfl-game-chip:hover{background:var(--zs-surf2);color:var(--zs-text)}'
    + '.nfl-game-chip.on{border-color:rgba(16,185,129,.65);background:rgba(16,185,129,.11);color:var(--zs-text)}'
    + '.nfl-game-chip-all{min-width:92px;align-items:center;text-align:center}'
    + '.nfl-gc-top{display:flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700;color:var(--zs-text);white-space:nowrap}'
    + '.nfl-gc-top img{width:16px;height:16px;object-fit:contain}.nfl-gc-at{color:var(--zs-faint);font-weight:500}'
    + '.nfl-gc-sub{display:flex;gap:6px;font-size:10.5px;white-space:nowrap}.nfl-gc-sub b{color:var(--zs-text)}'
    + '.nfl-slate-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:4px}'
    + '.nfl-slate-card{display:flex;flex-direction:column;gap:4px;background:linear-gradient(135deg,var(--zs-surf) 0%,var(--zs-surf2) 55%,var(--zs-surf) 100%);border:1px solid var(--zs-bdr2);border-radius:10px;padding:8px 10px;cursor:pointer;color:var(--zs-text);text-align:left;font:inherit}'
    + '.nfl-slate-card:hover{border-color:rgba(16,185,129,.65)}'
    + '.nfl-slate-when{font-size:10.5px;color:var(--zs-dim);font-weight:600}'
    + '.nfl-slate-row{display:flex;align-items:center;gap:6px;font-size:12px}.nfl-slate-row img{width:18px;height:18px;object-fit:contain}'
    + '.nfl-slate-row b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.nfl-slate-row span{color:var(--zs-dim);font-size:11px}.nfl-slate-row i{font-style:normal;color:var(--zs-dim);font-size:11px;min-width:52px;text-align:right}'
    + '.nfl-slate-foot{font-size:10.5px;color:var(--zs-dim)}'
    + '@media (max-width:980px){.nfl-slate-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}'
    + '@media (max-width:560px){.nfl-slate-grid{grid-template-columns:1fr}}';
  document.head.appendChild(st);
})();

const SLATE_DATA = { players: null, props: null, touchdowns: null, game: null };
function slateGames(){ return (DATA && Array.isArray(DATA.games)) ? DATA.games : []; }
/* ---- Primetime: kickoff at 7:00 PM ET (19:00) or later (TNF / SNF / MNF / Saturday night / holiday night) ---- */
function nflKickoffMinutesET(g){
  const iso = String((g && (g.kickoff_iso || g.kickoff)) || '');
  const m = iso.match(/T(\d{2}):(\d{2})/);
  if(m) return Number(m[1]) * 60 + Number(m[2]);
  const dm = String((g && g.kickoff_display) || '').match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if(!dm) return null;
  let h = Number(dm[1]) % 12;
  if(/pm/i.test(dm[3])) h += 12;
  return h * 60 + Number(dm[2]);
}
function isPrimetimeGame(g){
  if(!g) return false;
  if(g.pt === true) return true;
  const mins = nflKickoffMinutesET(g);
  return mins !== null && mins >= 19 * 60;
}
function primetimeGames(){ return slateGames().filter(isPrimetimeGame); }
function primetimeGameIds(){ return new Set(primetimeGames().map(g => g.id)); }
function slatePrimetimeOn(){ return !!ST.slatePt && !selectedGame() && primetimeGames().length > 0; }
function ptSlotOfGameId(id){ const g = slateGames().find(x => x.id === id); return g && isPrimetimeGame(g) ? (g.pt_slot || 'PT') : ''; }
const PT_MOON = '\u{1F319}';
function isMultiSlate(){ return slateGames().length > 1; }
function selectedGame(){ const id = ST.game; return (id && id !== 'all') ? (slateGames().find(g => g.id === id) || null) : null; }
function gameOfTeam(team){ return slateGames().find(g => g.away === team || g.home === team) || null; }
function applyGameScope(){
  if(!DATA || !isMultiSlate()) return;
  if(!SLATE_DATA.players){ SLATE_DATA.players = DATA.players; SLATE_DATA.props = DATA.props; SLATE_DATA.touchdowns = DATA.touchdowns; SLATE_DATA.game = DATA.game; }
  const g = (ST.view === 'player' && (ST.underView === 'quarters' || ST.underView === 'drives')) ? null : selectedGame();
  const ptScope = !g && slatePrimetimeOn() && !(ST.view === 'player' && (ST.underView === 'quarters' || ST.underView === 'drives'));
  if(ptScope){
    const ids = primetimeGameIds();
    const ptTeams = new Set(primetimeGames().flatMap(x => [x.away, x.home]));
    const inPt = x => x.game_id ? ids.has(x.game_id) : ptTeams.has(x.team);
    const players = {};
    Object.keys(SLATE_DATA.players).forEach(k => { if(inPt(SLATE_DATA.players[k])) players[k] = SLATE_DATA.players[k]; });
    DATA.players = players;
    DATA.props = SLATE_DATA.props.filter(inPt);
    DATA.touchdowns = Object.assign({}, SLATE_DATA.touchdowns, { players: (SLATE_DATA.touchdowns.players || []).filter(inPt) });
    DATA.game = SLATE_DATA.game;
  } else if(g){
    const inG = x => x.game_id ? x.game_id === g.id : (x.team === g.away || x.team === g.home);
    const players = {};
    Object.keys(SLATE_DATA.players).forEach(k => { if(inG(SLATE_DATA.players[k])) players[k] = SLATE_DATA.players[k]; });
    DATA.players = players;
    DATA.props = SLATE_DATA.props.filter(inG);
    DATA.touchdowns = Object.assign({}, SLATE_DATA.touchdowns, { players: (SLATE_DATA.touchdowns.players || []).filter(inG) });
    DATA.game = g;
  } else {
    DATA.players = SLATE_DATA.players; DATA.props = SLATE_DATA.props; DATA.touchdowns = SLATE_DATA.touchdowns; DATA.game = SLATE_DATA.game;
  }
  const teams = g ? [g.away, g.home] : (ptScope ? primetimeGames() : slateGames()).flatMap(x => [x.away, x.home]);
  if(ST.team !== 'ALL' && !teams.includes(ST.team)) ST.team = 'ALL';
  if(ST.tdTeam !== 'ALL' && !teams.includes(ST.tdTeam)) ST.tdTeam = 'ALL';
}
function scopeGames(){ const g = selectedGame(); return g ? [g] : (slatePrimetimeOn() ? primetimeGames() : slateGames()); }
function teamButtons(){
  const g = selectedGame();
  if(g || !isMultiSlate()) return { list: [gameAway(), gameHome()], all: true };
  if(slatePrimetimeOn()) return { list: primetimeGames().flatMap(x => [x.away, x.home]), all: false };
  return { list: slateGames().flatMap(x => [x.away, x.home]), all: false };
}
function shortKick(g){ return String(g.kickoff_display || '').replace(' ET', ''); }
function logoOf(t){ return (DATA.teamLogos[t] && DATA.teamLogos[t].logo) ? '<img src="' + esc(DATA.teamLogos[t].logo) + '" alt="' + esc(t) + '">' : ''; }
function favOf(g){ const sp = g.spread || {}; return sp.favorite ? sp.favorite + ' -' + sp.points : ''; }
function renderGameStrip(){
  if(!isMultiSlate()) return '';
  const sel = selectedGame();
  let h = '<div class="nfl-games-strip" role="tablist" aria-label="Games">' +
    '<button type="button" class="nfl-game-chip nfl-game-chip-all' + (!sel && !slatePrimetimeOn() ? ' on' : '') + '" data-nfl-game="all"><span class="nfl-gc-top">All Games</span><span class="nfl-gc-sub"><b>' + slateGames().length + '</b> ' + esc(DATA.meta.slate || 'Slate') + '</span></button>' +
    '<button type="button" class="nfl-game-chip nfl-game-chip-all nfl-pt-chip' + (slatePrimetimeOn() ? ' on' : '') + '" data-nfl-pt="1" aria-pressed="' + slatePrimetimeOn() + '" title="Primetime games only: kickoff 7:00 PM ET or later"><span class="nfl-gc-top">' + PT_MOON + ' Primetime</span><span class="nfl-gc-sub"><b>' + primetimeGames().length + '</b> night games</span></button>';
  slateGames().forEach(g => {
    h += '<button type="button" class="nfl-game-chip' + (sel && sel.id === g.id ? ' on' : '') + '" data-nfl-game="' + esc(g.id) + '">' +
      '<span class="nfl-gc-top">' + logoOf(g.away) + '<span>' + esc(g.away) + '</span><span class="nfl-gc-at">@</span>' + logoOf(g.home) + '<span>' + esc(g.home) + '</span></span>' +
      '<span class="nfl-gc-sub"><span>' + esc(shortKick(g)) + '</span><b>O/U ' + esc(g.total.value) + '</b><span>' + esc(favOf(g)) + '</span></span></button>';
  });
  return h + '</div>';
}
function teamSpreadOf(g, abbr){
  const sp = g.spread;
  if(sp && Array.isArray(sp.entries)){
    const e = sp.entries.find(x => x.team === abbr);
    if(e) return (e.point > 0 ? '+' : '') + e.point + ' (' + e.price + ')';
  }
  return '';
}
function renderSlateBanners(){
  let h = '<div class="nfl-slate-grid">';
  slateGames().forEach(g => {
    const inj = g.injuries || {};
    const key = t => (inj[t] || []).filter(x => x.designation === 'Out' || x.designation === 'Questionable' || x.designation === 'Doubtful').length;
    h += '<button type="button" class="nfl-slate-card" data-nfl-game="' + esc(g.id) + '">' +
      '<span class="nfl-slate-when">' + esc(g.kickoff_display) + '</span>' +
      '<span class="nfl-slate-row">' + logoOf(g.away) + '<b>' + esc(g.away_name) + '</b><span>' + esc(teamSpreadOf(g, g.away)) + '</span><i>Imp ' + esc(g.implied[g.away].points) + '</i></span>' +
      '<span class="nfl-slate-row">' + logoOf(g.home) + '<b>' + esc(g.home_name) + '</b><span>' + esc(teamSpreadOf(g, g.home)) + '</span><i>Imp ' + esc(g.implied[g.home].points) + '</i></span>' +
      '<span class="nfl-slate-foot">O/U <b>' + esc(g.total.value) + '</b> · ' + (key(g.away) + key(g.home)) + ' key injuries</span>' +
    '</button>';
  });
  return h + '</div>';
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

// FPA rank: 32 = gives up MOST (softest/green), 1 = toughest/red
function fpaRkClass(rk){
  if(!rk) return 'rk-na';
  if(rk >= 22) return 'rk-easy';
  if(rk >= 12) return 'rk-mid';
  return 'rk-hard';
}
// AlignmentAllowed rank: 1 = gives up MOST (softest/green), 32 = toughest/red
function highIsSoftRkClass(rk){
  if(!rk) return 'rk-na';
  if(rk <= 11) return 'rk-easy';
  if(rk <= 21) return 'rk-mid';
  return 'rk-hard';
}
function hrClass(pct){
  if(pct === null || pct === undefined || isNaN(pct)) return 'hr-na';
  if(pct >= 65) return 'hr-hi';
  if(pct >= 45) return 'hr-mid';
  return 'hr-lo';
}
function gaugeColor(score){
  if(score >= 70) return '#22c55e';
  if(score >= 50) return '#f59e0b';
  return '#ef4444';
}
function renderGauge(score){
  const s = Math.max(0, Math.min(99, Math.round(score || 50)));
  const r = 13.5, c = 2 * Math.PI * r, off = c * (1 - s / 100);
  const col = gaugeColor(s);
  return '<div class="nfl-gauge"><svg viewBox="0 0 34 34">' +
    '<circle cx="17" cy="17" r="' + r + '" fill="none" stroke="#1e2636" stroke-width="3"/>' +
    '<circle cx="17" cy="17" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="3" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/>' +
    '</svg><span>' + s + '</span></div>';
}

function renderPfHrCell(slice){
  if(!slice || slice.missing || !slice.total || slice.pct === null || slice.pct === undefined){
    return '<td class="pf-hr-td"><div class="pf-hr-cell hr-na"><span class="frac">' + (slice && slice.missing ? '—' : '0/0') + '</span></div></td>';
  }
  const cls = hrClass(slice.pct);
  return '<td class="pf-hr-td"><div class="pf-hr-cell ' + cls + '">' +
    '<span class="frac">' + slice.hits + '/' + slice.total + '</span>' +
    '<span class="pct-pill">' + Math.round(slice.pct) + '%</span>' +
  '</div></td>';
}

function posGroup(pos){
  if(['QB','RB','WR','TE'].includes(pos)) return pos;
  return 'WR';
}

function calcSlice(games, statKey, line, side){
  if(!games || !games.length) return { hits: 0, total: 0, pct: null, avg: null };
  if(!gamesHaveStat(games, statKey)) return { hits: 0, total: 0, pct: null, avg: null, missing: true };
  const vals = games.map(g => Number((g.stats && g.stats[statKey]) || 0));
  const hits = vals.filter(v => side === 'u' ? v < line : v > line).length;
  const avg = vals.reduce((a,b) => a + b, 0) / vals.length;
  return { hits, total: vals.length, pct: Math.round(1000 * hits / vals.length) / 10, avg: Math.round(avg * 10) / 10 };
}

function calcStreak(games, statKey, line, side){
  if(!games || !games.length || !gamesHaveStat(games, statKey)) return 0;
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
  const matchScore = fpa ? (side === 'o' ? (fpa.rank / 32) * 100 : ((33 - fpa.rank) / 32) * 100) : 50;
  let edgeBonus = 0;
  if(prop.edge !== null && prop.edge !== undefined){
    edgeBonus = (prop.edge_side === side) ? Math.min(20, prop.edge * 0.8) : -Math.min(12, prop.edge * 0.4);
  }
  return Math.max(15, Math.min(98, Math.round(hrScore * 0.55 + matchScore * 0.30 + 7.5 + edgeBonus)));
}

/* ===================== FAVORITES (saved in this browser) ===================== */
const FAV_KEY = 'zs_fav_nfl_v1';
let favSet = null;
function favs(){
  if(favSet) return favSet;
  favSet = new Set();
  try { const a = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); if(Array.isArray(a)) a.forEach(x => favSet.add(String(x))); } catch(e){}
  return favSet;
}
function favId(slug, m){ return slug + '|' + m; }
function toggleFav(id){
  const f = favs();
  if(f.has(id)) f.delete(id); else f.add(id);
  try { localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(f))); } catch(e){}
  return f.has(id);
}
function heartSVG(on){
  return '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.1C1.4 8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.6 3.5 4.3 6.9-1.8 4.5-9.3 9.1-9.3 9.1z" fill="' + (on ? '#fb7185' : 'none') + '" stroke="' + (on ? '#fb7185' : 'currentColor') + '" stroke-width="1.8" stroke-linejoin="round"/></svg>';
}
function favBtnHtml(slug, m, extra){
  const on = favs().has(favId(slug, m));
  return '<button type="button" class="zs-fav-btn' + (on ? ' on' : '') + (extra ? ' ' + extra : '') + '" data-fav="' + esc(favId(slug, m)) + '" aria-pressed="' + on + '" title="' + (on ? 'Remove from Favorites' : 'Add to Favorites') + '" aria-label="' + (on ? 'Remove from Favorites' : 'Add to Favorites') + '">' + heartSVG(on) + '</button>';
}

/* ===================== WITH/WITHOUT SPLITS (teammates + opponents) ===================== */
// A player's log covers a game only if that game's date is within the span of that
// player's own logged games for the relevant team. Outside that span a missing game is
// "not covered", never "without".
const TEAM_DATE_CACHE = {};
function teamGameDates(team){
  if(TEAM_DATE_CACHE[team]) return TEAM_DATE_CACHE[team];
  const set = new Set();
  Object.values(DATA.players || {}).forEach(tp => (tp.games || []).forEach(g => { if(g.team === team) set.add(g.date); }));
  TEAM_DATE_CACHE[team] = set;
  return set;
}
function nflNameOf(slug){
  const tp = DATA.players[slug];
  return (tp && tp.name) || slug;
}
function nflTeamOf(slug){
  const tp = DATA.players[slug];
  return (tp && tp.team) || null;
}
function otherInfo(slug, team){
  const tp = DATA.players[slug];
  if(!tp) return null;
  const dates = (tp.games || []).filter(g => g.team === team).map(g => g.date).sort();
  if(!dates.length) return null;
  return { played: new Set(dates), first: dates[0], last: dates[dates.length - 1], teamDates: teamGameDates(team) };
}
function teammateInfo(p, mateSlug){ return otherInfo(mateSlug, p.team); }
function mateStatus(info, g){
  if(!info || !g.date) return null;
  if(g.date < info.first || g.date > info.last) return null;
  if(!info.teamDates.has(g.date)) return null;
  return info.played.has(g.date) ? 'with' : 'without';
}
function splitStatus(p, split, g){
  if(!split || !g) return null;
  if(split.kind === 'opp'){
    const oppTeam = nflTeamOf(split.slug) || p.opponent;
    if(g.opp !== oppTeam) return null;
    const info = otherInfo(split.slug, oppTeam);
    if(!info) return null;
    if(g.date < info.first || g.date > info.last) return null;
    if(!info.teamDates.has(g.date)) return null;
    return info.played.has(g.date) ? 'with' : 'without';
  }
  return mateStatus(otherInfo(split.slug, g.team || p.team), g);
}
function coverageCounts(p, games, slug, kind){
  let w = 0, wo = 0;
  const split = { slug, kind, mode: 'with' };
  games.forEach(g => { const st = splitStatus(p, split, g); if(st === 'with') w++; else if(st === 'without') wo++; });
  return { with: w, without: wo, covered: w + wo };
}
function rosterSlugsForTeam(team){
  return Object.values(DATA.players || {}).filter(tp => tp.team === team && (tp.games || []).length).map(tp => ({ slug: tp.slug, name: tp.name }));
}
function teammateOptions(p, games){
  const out = [];
  rosterSlugsForTeam(p.team).forEach(tp => {
    if(tp.slug === p.slug) return;
    const c = coverageCounts(p, games, tp.slug, 'tm');
    if(!c.covered) return;
    out.push({ slug: tp.slug, name: tp.name, with: c.with, without: c.without, covered: c.covered, kind: 'tm' });
  });
  out.sort((a,b) => b.without - a.without || b.covered - a.covered || a.name.localeCompare(b.name));
  return out;
}
function opponentOptions(p, games){
  const out = [];
  rosterSlugsForTeam(p.opponent).forEach(tp => {
    const c = coverageCounts(p, games, tp.slug, 'opp');
    if(!c.covered) return;
    out.push({ slug: tp.slug, name: tp.name, with: c.with, without: c.without, covered: c.covered, kind: 'opp' });
  });
  out.sort((a,b) => b.without - a.without || b.covered - a.covered || a.name.localeCompare(b.name));
  return out;
}
function splitsOf(scope){ return scope === 'reef' ? REEF.splits : ST.splits; }
function todayOutOf(scope){ return scope === 'reef' ? REEF.todayOut : ST.todayOut; }
function setTodayOut(scope, on){ if(scope === 'reef') REEF.todayOut = !!on; else ST.todayOut = !!on; }
function applySplits(games, p, splits){
  if(!splits || !splits.length) return games;
  return games.filter(g => splits.every(sp => splitStatus(p, sp, g) === sp.mode));
}
function applyMateFilter(games, p){ return applySplits(games, p, ST.splits); }
function normName(s){
  return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
function findPlayerByName(name, team){
  const n = normName(name);
  return Object.values(DATA.players || {}).find(tp => (!team || tp.team === team) && normName(tp.name) === n) || null;
}
function gameInjuriesFor(p){
  const PG = (typeof isMultiSlate === 'function' && isMultiSlate() && ((p.game_id && slateGames().find(g => g.id === p.game_id)) || gameOfTeam(p.team))) || DATA.game;
  return (PG && PG.injuries) || {};
}
function nflOutSlugs(p){
  const inj = gameInjuriesFor(p);
  const out = [];
  [p.team, p.opponent].forEach(team => {
    (inj[team] || []).forEach(x => {
      if(x.designation !== 'Out') return;
      const tp = findPlayerByName(x.name, team);
      if(!tp || tp.slug === p.slug || !(tp.games || []).length) return;
      out.push({ slug: tp.slug, name: tp.name, kind: team === p.team ? 'tm' : 'opp' });
    });
  });
  return out;
}
function todayOutActive(p, scope){
  const outs = nflOutSlugs(p);
  if(!outs.length) return false;
  const splits = splitsOf(scope) || [];
  return outs.every(o => splits.some(s => s.slug === o.slug && s.mode === 'without'));
}
function toggleTodayOut(p, scope){
  const outs = nflOutSlugs(p);
  const splits = splitsOf(scope);
  if(todayOutActive(p, scope)){
    const drop = new Set(outs.map(o => o.slug));
    const next = splits.filter(s => !drop.has(s.slug));
    if(scope === 'reef') REEF.splits = next; else ST.splits = next;
    setTodayOut(scope, false);
  } else {
    outs.forEach(o => {
      const hit = splits.find(s => s.slug === o.slug);
      if(hit) hit.mode = 'without';
      else splits.push({ slug: o.slug, mode: 'without', kind: o.kind });
    });
    setTodayOut(scope, true);
  }
}
function addSplit(scope, slug, kind){
  if(!slug) return;
  const splits = splitsOf(scope);
  if(splits.some(s => s.slug === slug)) return;
  splits.push({ slug, mode: 'without', kind: kind === 'opp' ? 'opp' : 'tm' });
}
function notableOutsForGame(p, g){
  if(!g || !g.date || g.opp !== p.opponent) return [];
  const outs = [];
  const consider = (slug, kind, sideTeam) => {
    if(!slug || slug === p.slug) return;
    const info = otherInfo(slug, sideTeam);
    if(!info) return;
    if(g.date < info.first || g.date > info.last) return;
    if(!info.teamDates.has(g.date)) return;
    if(!info.played.has(g.date)) outs.push({ slug, name: nflNameOf(slug), kind });
  };
  Object.values(DATA.players || {}).forEach(tp => {
    if((tp.games || []).some(row => row.team === g.team)) consider(tp.slug, 'tm', g.team);
    if((tp.games || []).some(row => row.team === g.opp)) consider(tp.slug, 'opp', g.opp);
  });
  outs.sort((a,b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : (a.kind === 'tm' ? -1 : 1)));
  return outs;
}
function outsLabel(outs){
  if(!outs || !outs.length) return '';
  const names = outs.map(o => o.name);
  if(names.length <= 4) return names.join(', ');
  return names.slice(0, 4).join(', ') + ' +' + (names.length - 4);
}
function h2hOutMark(cx, y){
  return '<circle class="zs-h2h-out" cx="' + cx.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="5" fill="#f59e0b" stroke="#0b0e14" stroke-width="1"/>' +
    '<text x="' + cx.toFixed(1) + '" y="' + (y + 3.1).toFixed(1) + '" text-anchor="middle" fill="#0b0e14" font-size="8" font-weight="800">!</text>';
}
function renderSplitControls(p, games, scope, shown){
  if(!REEF.splits) REEF.splits = [];
  const mateOpts = teammateOptions(p, games);
  const oppOpts = opponentOptions(p, games);
  let splits = (splitsOf(scope) || []).filter(s => getLogSafe(s.slug));
  if(scope === 'reef') REEF.splits = splits; else ST.splits = splits;
  const outs = nflOutSlugs(p);
  const onOut = todayOutActive(p, scope);
  setTodayOut(scope, onOut);
  const prefix = scope === 'reef' ? 'reef' : 'prof';
  if(!mateOpts.length && !oppOpts.length && !outs.length && !splits.length) return '';
  let html = '<div class="zs-split' + (scope === 'reef' ? ' reef-split' : '') + '" data-split-scope="' + scope + '">';
  html += '<div class="zs-split-row">';
  if(mateOpts.length){
    html += '<span class="zs-split-ctl"><label for="nfl-' + prefix + '-tm">Teammate</label>' +
      '<select id="nfl-' + prefix + '-tm" class="nfl-sel" data-split-add="' + scope + '" data-split-kind="tm" aria-label="Add teammate With or Without split">' +
      '<option value="">Add teammate</option>' +
      mateOpts.filter(m => !splits.some(s => s.slug === m.slug)).map(m => '<option value="' + esc(m.slug) + '">' + esc(m.name) + '</option>').join('') +
      '</select></span>';
  }
  if(oppOpts.length){
    html += '<span class="zs-split-ctl"><label for="nfl-' + prefix + '-opp">Opponent</label>' +
      '<select id="nfl-' + prefix + '-opp" class="nfl-sel" data-split-add="' + scope + '" data-split-kind="opp" aria-label="Add opponent With or Without split">' +
      '<option value="">Add opponent</option>' +
      oppOpts.filter(m => !splits.some(s => s.slug === m.slug)).map(m => '<option value="' + esc(m.slug) + '">' + esc(m.name) + '</option>').join('') +
      '</select></span>';
  }
  if(outs.length){
    html += '<button type="button" class="zs-today-out' + (onOut ? ' on' : '') + '" data-today-out="' + scope + '" aria-pressed="' + onOut + '">Today\'s Out</button>';
  }
  if(splits.length) html += '<button type="button" class="zs-split-clear" data-split-clear="' + scope + '">Clear</button>';
  html += '</div>';
  if(splits.length === 1){
    const sp = splits[0];
    const pool = sp.kind === 'opp' ? oppOpts : mateOpts;
    const sel = pool.find(m => m.slug === sp.slug) || { with: 0, without: 0, covered: 0, name: nflNameOf(sp.slug) };
    html += '<div class="zs-split-row"><span class="nfl-seg zs-mate-mode">' +
      '<button type="button" data-split-mode="' + scope + '" data-split-slug="' + esc(sp.slug) + '" data-mode="with" class="' + (sp.mode === 'with' ? 'on' : '') + '">With <span>' + sel.with + '</span></button>' +
      '<button type="button" data-split-mode="' + scope + '" data-split-slug="' + esc(sp.slug) + '" data-mode="without" class="' + (sp.mode === 'without' ? 'on' : '') + '">Without <span>' + sel.without + '</span></button>' +
      '</span><span class="zs-split-n">' + esc(sel.name) + (sp.kind === 'opp' ? ' · Opp' : '') + ' · ' + sel.covered + ' covered games · showing ' + shown + '</span>' +
      '<button type="button" class="zs-split-clear" data-split-remove="' + scope + '" data-split-slug="' + esc(sp.slug) + '">Remove</button></div>';
  } else if(splits.length > 1){
    html += '<div class="zs-split-chips">' + splits.map(sp => {
      const nm = nflNameOf(sp.slug);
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
function getLogSafe(slug){ const tp = DATA.players[slug]; return !!(tp && (tp.games || []).length); }
function handleSplitClick(t){
  const today = t.closest('[data-today-out]');
  if(today){
    const p = DATA.players[ST.slug];
    if(p) toggleTodayOut(p, today.dataset.todayOut);
    render();
    return true;
  }
  const clr = t.closest('[data-split-clear]');
  if(clr){
    if(clr.dataset.splitClear === 'reef'){ REEF.splits = []; REEF.todayOut = false; }
    else { ST.splits = []; ST.todayOut = false; }
    render();
    return true;
  }
  const rm = t.closest('[data-split-remove]');
  if(rm){
    const scope = rm.dataset.splitRemove;
    const slug = rm.dataset.splitSlug;
    if(scope === 'reef') REEF.splits = (REEF.splits || []).filter(s => s.slug !== slug);
    else ST.splits = (ST.splits || []).filter(s => s.slug !== slug);
    render();
    return true;
  }
  const tog = t.closest('[data-split-toggle]');
  if(tog){
    splitsOf(tog.dataset.splitToggle).forEach(s => { if(s.slug === tog.dataset.splitSlug) s.mode = s.mode === 'with' ? 'without' : 'with'; });
    render();
    return true;
  }
  const md = t.closest('[data-split-mode]');
  if(md){
    splitsOf(md.dataset.splitMode).forEach(s => { if(s.slug === md.dataset.splitSlug) s.mode = md.dataset.mode === 'with' ? 'with' : 'without'; });
    render();
    return true;
  }
  return false;
}
const REDUCED = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let overlayPushed = false, gridScrollY = 0, lastFocusEl = null, lastOpenedSlug = null, prevTabRect = null, tabJustChanged = false;
let prevPanelScroll = 0, focusKey = null;

function playerHash(){
  const parts = ['p=' + encodeURIComponent(ST.slug), 'm=' + encodeURIComponent(ST.market)];
  if(ST.line !== null) parts.push('l=' + ST.line);
  parts.push('s=' + ST.pSide);
  return '#nfl/' + parts.join('&');
}
function baseHash(){
  if(ST.underView === 'touchdowns') return '#nfl/touchdowns';
  if(ST.underView === 'trends') return '#nfl/trends';
  if(ST.underView === 'roles') return '#nfl/roles';
  if(ST.underView === 'projections') return '#nfl/projections';
  if(ST.underView === 'weather') return '#nfl/weather';
  if(ST.underView === 'trenches') return '#nfl/trenches';
  if(ST.underView === 'quarters') return '#nfl/quarters';
  if(ST.underView === 'drives') return '#nfl/drives';
  return '#nfl';
}
let restorePending = false;
function restoreGridPosition(){
  if(!restorePending || ST.view === 'player') return;
  restorePending = false;
  window.scrollTo(0, gridScrollY || 0);
  let lf = lastFocusEl;
  if(!lf || !document.contains(lf) || lf === document.body){
    lf = lastOpenedSlug ? document.querySelector('#panel-nfl [data-open-player="' + lastOpenedSlug + '"]') : null;
    if(lf && !lf.hasAttribute('tabindex')) lf.setAttribute('tabindex', '-1');
  }
  if(lf && document.contains(lf)){ try { lf.focus({ preventScroll: true }); } catch(e){} }
  lastFocusEl = null;
}
function finishCloseOverlay(){
  ST.view = ST.underView || 'props';
  overlayPushed = false;
  restorePending = true;
  render();
}
function closeOverlay(){
  if(ST.view !== 'player') return;
  if(overlayPushed){ history.back(); }
  else { history.replaceState(null, '', baseHash()); finishCloseOverlay(); }
}
window.addEventListener('popstate', () => {
  if(!DATA) return;
  const h = decodeURIComponent(location.hash || '');
  if(!(h === '#nfl' || h.startsWith('#nfl/'))) return;
  const sub = h.startsWith('#nfl/') ? h.slice(5) : '';
  const isPlayer = sub.startsWith('p=');
  if(ST.view === 'player' && !isPlayer){ finishCloseOverlay(); return; }
  if(isPlayer){
    const wasOpen = ST.view === 'player';
    parseSubHash(sub);
    if(!wasOpen){ gridScrollY = window.scrollY || 0; overlayPushed = false; }
    render();
  }
});
document.addEventListener('keydown', ev => {
  if(ST.view !== 'player') return;
  const root = document.getElementById('panel-nfl');
  const ov = root && root.querySelector('.zs-ov-panel');
  if(!ov) return;
  if(ev.key === 'Escape'){ ev.preventDefault(); closeOverlay(); return; }
  if(ev.key === 'Tab'){
    const f = Array.from(ov.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(el => el.offsetParent !== null && !el.disabled);
    if(!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if(ev.shiftKey && (document.activeElement === first || document.activeElement === ov)){ ev.preventDefault(); last.focus(); }
    else if(!ev.shiftKey && document.activeElement === last){ ev.preventDefault(); first.focus(); }
  }
});

function syncHash(){
  let h = '#nfl';
  if(ST.view === 'touchdowns') h = '#nfl/touchdowns';
  else if(ST.view === 'trends') h = '#nfl/trends';
  else if(ST.view === 'roles') h = '#nfl/roles';
  else if(ST.view === 'projections') h = '#nfl/projections';
  else if(ST.view === 'weather') h = '#nfl/weather' + (WXD.slug ? '&p=' + encodeURIComponent(WXD.slug) : '');
  else if(ST.view === 'quarters') h = '#nfl/quarters';
  else if(ST.view === 'drives') h = '#nfl/drives';
  else if(ST.view === 'trenches') h = '#nfl/trenches' + (TRS.mode === 'game' && TRS.game ? '&g=' + encodeURIComponent(TRS.game) : TRS.mode !== 'game' ? '&v=' + TRS.mode : '');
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
  if(sub === 'trends'){ ST.view = 'trends'; return; }
  if(sub === 'roles' || sub === 'role-matchups'){ ST.view = 'roles'; return; }
  if(sub === 'projections'){ ST.view = 'projections'; return; }
  if(sub === 'quarters' || sub === 'every-quarter'){ ST.view = 'quarters'; return; }
  if(sub === 'drives' || sub === 'drive-splits'){ ST.view = 'drives'; return; }
  if(sub === 'trenches' || sub.startsWith('trenches&')){
    ST.view = 'trenches';
    const tp = new URLSearchParams(sub.slice(8));
    const tg = tp.get('g'), tv = tp.get('v');
    if(tg){ TRS.game = tg.toUpperCase(); TRS.mode = 'game'; }
    else if(tv === 'slate' || tv === 'board'){ TRS.mode = tv; }
    return;
  }
  if(sub === 'weather' || sub.startsWith('weather&')){
    ST.view = 'weather';
    const wp = new URLSearchParams(sub.slice(7)).get('p');
    if(wp && wp !== WXD.slug){ WXD.slug = wp; WXD.stat = null; WXD.line = null; WXD.lineTouched = false; }
    return;
  }
  if(sub.startsWith('p=')){
    const sp = new URLSearchParams(sub);
    const sl = sp.get('p');
    if(sl && DATA && DATA.players[sl]) ST.slug = sl;
    const m = sp.get('m');
    if(m) ST.market = m;
    else if(ST.slug) ST.market = defaultMarketFor(ST.slug);
    const l = sp.get('l');
    ST.line = (l !== null && !isNaN(parseFloat(l))) ? parseFloat(l) : null;
    const s = sp.get('s');
    ST.pSide = (s === 'u') ? 'u' : 'o';
    ST.view = 'player';
    if(ST.line === null && ST.slug){
      const match = DATA.props.find(x => x.slug === ST.slug && x.prop_type === ST.market);
      if(match && match.line !== null) ST.line = match.line;
    }
    return;
  }
  ST.view = 'props';
}

function openPlayer(slug, market, line, side){
  const wasOpen = ST.view === 'player';
  if(!wasOpen){
    ST.underView = (ST.view === 'touchdowns' || ST.view === 'trends' || ST.view === 'roles' || ST.view === 'projections' || ST.view === 'weather' || ST.view === 'trenches' || ST.view === 'quarters' || ST.view === 'drives') ? ST.view : 'props';
    gridScrollY = window.scrollY || window.pageYOffset || 0;
    lastFocusEl = document.activeElement;
    lastOpenedSlug = slug;
    ST.splits = []; ST.todayOut = false;
  }
  ST.slug = slug;
  const pProps = DATA.props.filter(x => x.slug === slug);
  if(market){
    ST.market = market;
  } else if(wasOpen && ST.market) {
    // keep current market when switching players from the rail if available
  } else {
    ST.market = defaultMarketFor(slug);
  }
  const match = pProps.find(x => x.prop_type === ST.market);
  ST.line = (line !== null && line !== undefined && !isNaN(line)) ? Number(line) : (match && match.line !== null ? match.line : 0.5);
  ST.pSide = side || 'o';
  if(!wasOpen){ ST.locFilter = 'all'; ST.ptOnly = false; ST.similarOnly = false; }
  ST.view = 'player';
  if(!wasOpen){ history.pushState({ zsNflOverlay: 1 }, '', playerHash()); overlayPushed = true; }
  else history.replaceState(history.state, '', playerHash());
  render();
  if(!wasOpen){
    const panel = document.querySelector('#panel-nfl .zs-ov-panel');
    if(panel){ panel.scrollTop = 0; try { panel.focus({ preventScroll: true }); } catch(e){ panel.focus(); } }
  }
}

/* ==================== TOP BAR & GAME HEADER CARD ==================== */
function renderHeaderBar(){
  const g = DATA.game;
  const away = g.away, home = g.home;
  const slateAll = isMultiSlate() && !selectedGame();
  const homeLogo = DATA.teamLogos[home] ? DATA.teamLogos[home].logo : '';
  const awayLogo = DATA.teamLogos[away] ? DATA.teamLogos[away].logo : '';
  const awayInjs = (g.injuries && g.injuries[away]) ? g.injuries[away].filter(x => x.designation === 'Out' || x.designation === 'Questionable') : [];
  const homeInjs = (g.injuries && g.injuries[home]) ? g.injuries[home].filter(x => x.designation === 'Out' || x.designation === 'Questionable') : [];
  const injCount = awayInjs.length + homeInjs.length;

  let injDrawer = '';
  if(ST.showInj && injCount > 0){
    const renderCol = (abbr, list) => '<div class="nfl-inj-col"><h4>' + esc(teamFull(abbr)) + ' (' + list.length + ')</h4><div class="nfl-inj-list">' +
      (list.length ? list.map(x => '<span class="nfl-inj-chip"><span class="nfl-inj-st ' + (x.designation === 'Out' ? 'out' : 'q') + '">' + esc(x.designation === 'Out' ? 'OUT' : 'Q') + '</span><b>' + esc(x.player || x.name) + '</b> <span style="color:var(--zs-dim)">' + esc(x.position || '') + (x.injury ? ' · ' + x.injury : '') + '</span></span>').join('') : '<span style="font-size:11px;color:var(--zs-faint)">No key injuries</span>') +
    '</div></div>';
    injDrawer = '<div class="nfl-inj-drawer">' + renderCol(away, awayInjs) + renderCol(home, homeInjs) + '</div>';
  }

  return '' +
  '<div class="nfl-topbar">' +
    '<div class="nfl-subnav">' +
      '<button data-nfl-nav="props" class="' + (ST.view === 'props' || ST.view === 'player' ? 'on' : '') + '">Player Props</button>' +
      '<button data-nfl-nav="touchdowns" class="' + (ST.view === 'touchdowns' ? 'on' : '') + '">Touchdowns</button>' +
      '<button data-nfl-nav="trends" class="' + (ST.view === 'trends' || (ST.view === 'player' && ST.underView === 'trends') ? 'on' : '') + '">Trends</button>' +
      '<button data-nfl-nav="roles" class="' + (ST.view === 'roles' ? 'on' : '') + '">Role Matchups</button>' +
      '<button data-nfl-nav="projections" class="' + (ST.view === 'projections' || (ST.view === 'player' && ST.underView === 'projections') ? 'on' : '') + '">Projections</button>' +
      '<button data-nfl-nav="weather" class="' + (ST.view === 'weather' ? 'on' : '') + '">🌦️ Weather</button>' +
      '<button data-nfl-nav="trenches" class="' + (ST.view === 'trenches' ? 'on' : '') + '">🧱 Trenches</button>' +
      '<button data-nfl-nav="quarters" class="' + (ST.view === 'quarters' || (ST.view === 'player' && ST.underView === 'quarters') ? 'on' : '') + '">⏱️ Every Quarter</button>' +
      '<button data-nfl-nav="drives" class="' + (ST.view === 'drives' || (ST.view === 'player' && ST.underView === 'drives') ? 'on' : '') + '">🏈 Drive Splits</button>' +
    '</div>' +
    '<div class="nfl-gb-meta">' +
      '<span class="nfl-pill teal">Week ' + esc(DATA.meta.week) + ' · Zone Sharks NFL</span>' +
      '<span class="nfl-pill"><b>' + esc(slateAll ? (DATA.meta.slate || 'Slate') + ' · ' + slateGames().length + ' games' : g.kickoff_display) + '</b></span>' +
      '<span class="nfl-pill"><b>' + DATA.props.length + '</b> Props · <b>' + Object.keys(DATA.players).length + '</b> Players</span>' +
    '</div>' +
  '</div>' +
  ((ST.view === 'weather' || ST.view === 'trenches' || ST.view === 'quarters' || ST.view === 'drives' || (ST.view === 'player' && (ST.underView === 'quarters' || ST.underView === 'drives'))) ? '' : slateAll ? renderSlateBanners() : '<div class="nfl-game-banner">' +
    '<div class="nfl-gb-teams">' +
      '<div class="nfl-gb-team"><img src="' + esc(awayLogo) + '" alt="' + esc(away) + '"><div><div class="tn">' + esc(g.away_name) + '</div><div class="ti">Implied <b>' + g.implied[away].points + '</b> (' + esc(g.implied[away].rank) + ') · ' + esc(teamSpreadStr(away)) + '</div></div></div>' +
      '<div class="nfl-gb-at">@</div>' +
      '<div class="nfl-gb-team"><img src="' + esc(homeLogo) + '" alt="' + esc(home) + '"><div><div class="tn">' + esc(g.home_name) + '</div><div class="ti">Implied <b>' + g.implied[home].points + '</b> (' + esc(g.implied[home].rank) + ') · ' + esc(teamSpreadStr(home)) + '</div></div></div>' +
    '</div>' +
    '<div class="nfl-gb-meta">' +
      '<span class="nfl-pill">O/U <b>' + g.total.value + '</b> (' + esc(g.total.rank) + ')</span>' +
      '<span class="nfl-pill">Spread <b>' + esc(favSpreadStr()) + '</b></span>' +
      '<button type="button" class="nfl-pill warn btn-pill" id="nfl-inj-toggle"><b>' + injCount + '</b> Key Injuries ' + (ST.showInj ? '▴' : '▾') + '</button>' +
    '</div>' +
  '</div>') + (slateAll ? '' : injDrawer);
}

/* ==================== 1. PROPS GRID ==================== */
function renderPropsGrid(){
  const side = ST.side;
  const awayT = gameAway(), homeT = gameHome();

  // Category counts for pill bar
  const catOrder = ['ALL', 'Passing', 'Rushing', 'Receiving', 'Touchdowns', 'Kicking', 'Defense'];
  const catCounts = { ALL: 0 };
  for(const pr of DATA.props){
    if(ST.team !== 'ALL' && pr.team !== ST.team) continue;
    const c = catOf(pr.prop_type);
    catCounts.ALL++;
    catCounts[c] = (catCounts[c] || 0) + 1;
  }

  let rows = DATA.props.filter(pr => {
    if(ST.team !== 'ALL' && pr.team !== ST.team) return false;
    if(ST.cat !== 'ALL' && catOf(pr.prop_type) !== ST.cat) return false;
    if(ST.q){
      const q = ST.q.toLowerCase();
      if(!pr.player.toLowerCase().includes(q) && !pr.label.toLowerCase().includes(q) && !shortLabel(pr.prop_type).toLowerCase().includes(q) && !pr.team.toLowerCase().includes(q)) return false;
    }
    return true;
  }).map(pr => {
    const p = DATA.players[pr.slug];
    const games = p ? p.games : [];
    const effLine = pr.line !== null ? pr.line : 0.5;
    let s25 = calcSlice(games.filter(g => g.season === 2025), pr.prop_type, effLine, side);
    let s26 = calcSlice(games.filter(g => g.season === 2026), pr.prop_type, effLine, side);
    let h2h = calcSlice(games.filter(g => g.opp === pr.opponent), pr.prop_type, effLine, side);
    let l5  = calcSlice(games.slice(0, 5), pr.prop_type, effLine, side);
    let l10 = calcSlice(games.slice(0, 10), pr.prop_type, effLine, side);
    // Markets not stored on the game log (1st TD, Last TD, Team 1st TD) use the saved hit-rate slices.
    const storedSlice = (k, cur) => {
      const st = pr.rates && pr.rates[k];
      if(cur.avg === null && st && st.avg !== null && st.avg !== undefined) return { hits: st.hits, total: st.total, pct: st.pct, avg: st.avg };
      return cur;
    };
    l5 = storedSlice('l5', l5);
    l10 = storedSlice('l10', l10);
    s25 = storedSlice('s25', s25);
    s26 = storedSlice('s26', s26);
    h2h = storedSlice('h2h', h2h);
    const streak = calcStreak(games, pr.prop_type, effLine, side);
    const shark = calcSharkScore(pr, side);
    const oddsObj = side === 'u' ? pr.under : pr.over;
    const def = DATA.defense[pr.opponent];
    const fpa = def && def.fantasyPointsAllowed ? def.fantasyPointsAllowed[posGroup(pr.position)] : null;
    return { pr, p, effLine, s25, s26, h2h, l5, l10, streak, shark, oddsObj, fpa };
  });

  // Hit-rate filter
  if(ST.hrFilter === 'l10_60') rows = rows.filter(r => r.l10.pct !== null && r.l10.pct >= 60);
  else if(ST.hrFilter === 'l10_70') rows = rows.filter(r => r.l10.pct !== null && r.l10.pct >= 70);
  else if(ST.hrFilter === 'l5_80') rows = rows.filter(r => r.l5.pct !== null && r.l5.pct >= 80);
  else if(ST.hrFilter === 'h2h_60') rows = rows.filter(r => r.h2h.total > 0 && r.h2h.pct !== null && r.h2h.pct >= 60);
  if(ST.favOnly) rows = rows.filter(r => favs().has(favId(r.pr.slug, r.pr.prop_type)));

  if(ST.hr80) rows = rows.filter(r => r.l10.pct !== null && r.l10.pct >= 80);

  const dir = ST.sortDir === 'asc' ? 1 : -1;
  const nn = v => (v == null || (typeof v === 'number' && !isFinite(v))) ? null : v;
  rows.sort((a, b) => {
    const val = (r) => {
      switch(ST.sort){
        case 'player': return r.pr.player;
        case 'edge':   return nn(r.pr.edge);
        case 'proj':   return nn(r.l10.avg ?? r.pr.proj);
        case 'odds':   return nn(r.oddsObj ? r.oddsObj.price : null);
        case 'streak': return nn(r.streak);
        case 's26':    return nn(r.s26.pct);
        case 's25':    return nn(r.s25.pct);
        case 'h2h':    return (r.h2h.total > 0) ? nn(r.h2h.pct) : null;
        case 'l5':     return nn(r.l5.pct);
        case 'l10':    return nn(r.l10.pct);
        default:       return nn(r.shark);
      }
    };
    const va = val(a), vb = val(b);
    const am = va == null, bm = vb == null;
    if(am || bm){ if(am && bm) return 0; return am ? 1 : -1; } // empty values always at the bottom
    if(typeof va === 'string') return va.localeCompare(vb) * dir;
    const c = (va - vb) * dir;
    if(c) return c;
    return (b.shark || 0) - (a.shark || 0);
  });

  const th = (key, lbl, cls) => {
    const active = ST.sort === key;
    const arrow = active ? ' <span class="nfl-sort-arrow on">' + (ST.sortDir === 'desc' ? '▼' : '▲') + '</span>' : ' <span class="nfl-sort-arrow idle">↕</span>';
    return '<th class="sortable ' + (cls || '') + (active ? ' sorted' : '') + '" data-sort="' + key + '">' + lbl + arrow + '</th>';
  };

  // Stat-market pill bar
  let html = '<div class="nfl-cat-bar">' +
    catOrder.filter(c => c === 'ALL' || (catCounts[c] || 0) > 0).map(c => {
      const lbl = c === 'ALL' ? 'All Markets' : (c === 'Touchdowns' ? 'TDs' : c);
      return '<button class="nfl-cat-pill ' + (ST.cat === c ? 'on' : '') + '" data-cat-pill="' + c + '">' + lbl + ' <span class="cnt">' + (catCounts[c] || 0) + '</span></button>';
    }).join('') +
  '</div>';

  // Filter toolbar
  html += '<div class="nfl-controls">' +
    '<div class="nfl-seg">' +
      '<button data-side="o" class="' + (side === 'o' ? 'on-over' : '') + '">Over</button>' +
      '<button data-side="u" class="' + (side === 'u' ? 'on-under' : '') + '">Under</button>' +
    '</div>' +
    '<div class="nfl-search"><span class="ico">⌕</span><input id="nfl-q" type="text" placeholder="Search player or prop..." value="' + esc(ST.q) + '"></div>' +
    '<div class="nfl-seg">' +
      '<button data-team="ALL" class="' + (ST.team === 'ALL' ? 'on' : '') + '">' + (teamButtons().all ? 'Both' : 'All') + '</button>' +
      teamButtons().list.map(t => '<button data-team="' + t + '" class="' + (ST.team === t ? 'on' : '') + '">' + t + '</button>').join('') +
    '</div>' +
    '<div class="nfl-hr-filters">' +
      [['ALL','All HR'],['l10_60','L10 ≥ 60%'],['l10_70','L10 ≥ 70%'],['l10_80','L10 ≥ 80%'],['l5_80','L5 ≥ 80%'],['h2h_60','H2H ≥ 60%']].map(([k, lbl]) =>
        '<button class="nfl-chip-btn ' + ((k === 'l10_80' ? ST.hr80 : (ST.hrFilter === k && !(k === 'ALL' && ST.hr80))) ? 'on' : '') + '" data-hr-filter="' + k + '">' + lbl + '</button>'
      ).join('') +
    '</div>' +
    '<div class="nfl-sort-ctl">' +
      '<label for="nfl-sort-sel">Sort:</label>' +
      '<select id="nfl-sort-sel" class="nfl-sel" aria-label="Sort by">' +
      [['l10','L10'],['l5','L5'],['h2h','H2H'],['s26',"'26 Season"],['s25',"'25"],['proj','Avg'],['odds','Odds'],['shark','Shark Edge'],['streak','Streak'],['player','Player']].map(([k, l]) =>
        '<option value="' + k + '"' + (ST.sort === k ? ' selected' : '') + '>' + l + '</option>').join('') +
      '</select>' +
      '<button type="button" class="nfl-sort-dir" id="nfl-sort-dir" title="Toggle ascending / descending" aria-label="Toggle sort direction">' + (ST.sortDir === 'desc' ? '▼ Desc' : '▲ Asc') + '</button>' +
    '</div>' +
    '<div class="nfl-count">Showing <b>' + rows.length + '</b> of ' + DATA.props.length + '</div>' +
  '</div>';

  html += '<div class="nfl-table-wrap"><table class="nfl-table"><thead><tr>' +
    th('shark', 'Shark', 'c') +
    th('player', 'Player') +
    '<th>Prop</th>' +
    th('proj', 'L5 / L10 Avg', 'r') +
    th('odds', 'Odds', 'c') +
    th('streak', 'Strk', 'c') +
    '<th class="c">Opp Rank</th>' +
    th('s25', "'25", 'c') +
    th('s26', "'26", 'c') +
    th('h2h', 'H2H', 'c') +
    th('l5', 'L5', 'c') +
    th('l10', 'L10', 'c') +
  '</tr></thead><tbody>';

  if(!rows.length){
    html += '<tr><td colspan="12" style="text-align:center;padding:32px;color:var(--zs-dim)">No props match your active filters. Try clearing the search or hit-rate filter.</td></tr>';
  }

  for(const r of rows){
    const pr = r.pr, p = r.p;
    const prefix = side === 'u' ? 'u' : 'o';
    const lineDisp = pr.line !== null ? (prefix + pr.line + ' ') : '';
    const oddsPrice = r.oddsObj ? fmtOdds(r.oddsObj.price) : '—';
    const oddsBook = r.oddsObj && r.oddsObj.book ? r.oddsObj.book.slice(0, 8) : '';
    const fpaRk = r.fpa ? r.fpa.rank : null;
    const fpaCls = fpaRkClass(fpaRk);
    const l5Col = r.l5.avg !== null ? ((side === 'u' ? r.l5.avg < r.effLine : r.l5.avg > r.effLine) ? 'var(--zs-green-hi)' : 'var(--zs-red-hi)') : 'var(--zs-dim)';
    const l10Col = r.l10.avg !== null ? ((side === 'u' ? r.l10.avg < r.effLine : r.l10.avg > r.effLine) ? 'var(--zs-green-hi)' : 'var(--zs-red-hi)') : 'var(--zs-dim)';
    const injBadge = (p && p.injury && (p.injury.designation === 'Questionable' || p.injury.designation === 'Out'))
      ? '<span class="nfl-inj-st ' + (p.injury.designation === 'Out' ? 'out' : 'q') + '">' + (p.injury.designation === 'Out' ? 'O' : 'Q') + '</span>'
      : '';

    html += '<tr data-open-player="' + esc(pr.slug) + '" data-open-market="' + esc(pr.prop_type) + '" data-open-line="' + r.effLine + '">' +
      '<td class="c">' + renderGauge(r.shark) + '</td>' +
      '<td><div class="nfl-pcell">' +
        avatarHtml(p && p.headshot, pr.player) +
        '<div>' +
          '<div class="nfl-pname">' + esc(pr.player) + injBadge + '</div>' +
          '<div class="nfl-pmeta"><span class="nfl-role-tag">' + esc((p && p.depthRole) || pr.position) + '</span><span>' + esc(pr.team) + ' vs ' + esc(pr.opponent) + '</span></div>' +
        '</div>' +
      '</div></td>' +
      '<td>' +
        '<div class="nfl-prop-main">' + esc(lineDisp + shortLabel(pr.prop_type)) + '</div>' +
        (pr.edge !== null && pr.edge !== undefined
          ? '<div class="nfl-prop-sub">SR Proj ' + fmt1(pr.proj) + ' · Edge ' + fmt1(pr.edge) + '% (' + (pr.edge_side === 'u' ? 'U' : 'O') + ')</div>'
          : (pr.proj !== null && pr.proj !== undefined ? '<div class="nfl-prop-sub">SR Proj ' + fmt1(pr.proj) + '</div>' : '')) +
      '</td>' +
      '<td class="r nfl-num">' +
        '<div style="font-weight:700;color:' + l5Col + '">' + fmt1(r.l5.avg) + ' <span style="font-size:9.5px;color:var(--zs-faint);font-weight:400">L5</span></div>' +
        '<div style="font-size:10.5px;color:' + l10Col + '">' + fmt1(r.l10.avg) + ' <span style="font-size:9.5px;color:var(--zs-faint)">L10</span></div>' +
      '</td>' +
      '<td class="c"><span class="nfl-odds-pill">' + oddsPrice + (oddsBook ? ' <span class="bk">' + esc(oddsBook) + '</span>' : '') + '</span></td>' +
      '<td class="c"><span class="nfl-streak ' + (r.streak >= 3 ? 'hot' : '') + '">' + r.streak + '</span></td>' +
      '<td class="pf-match-td"><div class="pf-match-box ' + fpaCls + '"><span class="mlbl">' + esc(pr.opponent) + ' vs ' + posGroup(pr.position) + '</span><span class="mrk">' + (fpaRk ? '#' + fpaRk : '—') + '</span></div></td>' +
      renderPfHrCell(r.s25) +
      renderPfHrCell(r.s26) +
      renderPfHrCell(r.h2h) +
      renderPfHrCell(r.l5) +
      renderPfHrCell(r.l10) +
    '</tr>';
  }
  html += '</tbody></table></div>';
  return html;
}

/* ==================== 2. PLAYER RESEARCH VIEW ==================== */
let LAST_CHART_GAMES = [];

function oppRankFor(opp, position){
  const def = DATA.defense && DATA.defense[opp];
  const fpa = def && def.fantasyPointsAllowed ? def.fantasyPointsAllowed[posGroup(position)] : null;
  return fpa && fpa.rank != null ? fpa.rank : null;
}


// ZS26: on phones the game chart is laid out to the card's width so every game is visible without sideways scrolling.
function zsFitPhoneW(){
  const iw = window.innerWidth || document.documentElement.clientWidth || 0;
  if(!iw || iw > 760) return 0;
  let m = 0;
  try {
    const el = document.querySelector('#panel-nfl .nfl-chart-scroll');
    if(el && el.clientWidth > 120) m = el.clientWidth;
  } catch(e){}
  if(!m) m = iw - 68;
  return Math.max(220, Math.floor(m));
}
function zsRotLabel(cx, y, txt, fill, size, weight){
  const c = cx.toFixed(1), yy = y.toFixed(1);
  return '<text transform="rotate(-90 ' + c + ' ' + yy + ')" x="' + c + '" y="' + yy + '" text-anchor="end" dominant-baseline="central" fill="' + fill + '" font-family="IBM Plex Mono,monospace" font-size="' + size + '" font-weight="' + weight + '">' + txt + '</text>';
}

function renderBarChart(games, statKey, line, side, oppAbbr, position){
  if(!games || !games.length){
    LAST_CHART_GAMES = [];
    return '<div class="nfl-chart-box"><div class="nfl-chart-empty">No games match this range/filter for this player. Try switching to Season, L10, All (24–26), or clearing Home/Away' + (ST.ptOnly ? ' or Primetime' : '') + '</div></div>';
  }
  if(!gamesHaveStat(games, statKey)){
    LAST_CHART_GAMES = [];
    return '<div class="nfl-chart-box"><div class="nfl-chart-empty">Game logs do not include ' + esc(shortLabel(statKey)) + ' results, so this chart cannot score those games.</div></div>';
  }
  const chronological = games.slice().reverse();
  LAST_CHART_GAMES = chronological;
  const vals = chronological.map(g => Number((g.stats && g.stats[statKey]) || 0));
  const avg = vals.reduce((a,b) => a + b, 0) / vals.length;
  const maxV = Math.max(line * 1.25, ...vals, 1) * 1.06;

  const n = chronological.length;
  let barW = n > 14 ? 40 : Math.max(46, Math.floor(560 / Math.max(n, 5)));
  let gap = n > 14 ? 8 : 10;
  const badgeTxt = 'LINE ' + line;
  const badgeW = Math.max(58, badgeTxt.length * 6.4 + 12);
  const avgLabel = 'AVG ' + fmt1(avg);
  const avgPad = Math.ceil(avgLabel.length * 6.4 + 12);
  let padL = Math.max(78, Math.ceil(badgeW + 10)), padR = Math.max(58, avgPad), padT = 30, padB = 48;
  let chartW = Math.max(540, padL + padR + n * (barW + gap));
  let chartH = 262;
  const fitW = zsFitPhoneW();
  const fit = fitW > 0;
  if(fit){
    padL = Math.max(70, Math.ceil(badgeW + 8)); padR = Math.max(52, avgPad);
    const sl = (fitW - padL - padR) / n;
    gap = Math.max(0.6, Math.min(gap, sl * 0.2));
    barW = Math.max(1, sl - gap);
    chartW = fitW;
  }
  const slot = barW + gap;
  const rot = fit && slot < 30;
  const labStep = rot ? Math.max(1, Math.ceil(11.5 / slot)) : 1;
  const dateStep = rot ? Math.max(labStep, Math.ceil(12 / slot)) : 1;
  const rankStep = rot ? Math.max(1, Math.ceil(12 / slot)) : 1;
  const showVals = !fit || slot >= 7;
  const maxLbl = Math.max.apply(null, vals.map(v => String(v).length));
  if(rot){ padB = 78; chartH = 292; if(maxLbl >= 3) padT = 44; else if(slot < 16) padT = 36; }
  else if(fit && maxLbl >= 3 && slot < 40){ padT = 40; }
  const plotH = chartH - padT - padB;
  const yOf = v => padT + plotH - (v / maxV) * plotH;
  const yLine = Math.max(padT + 4, Math.min(padT + plotH - 4, yOf(line)));

  let svg = '<div class="nfl-chart-box" id="nfl-chart-box">' +
    '<div class="zs-scrub" tabindex="0" role="slider" aria-label="Game log scrubber. Use left and right arrow keys." aria-valuemin="1" aria-valuemax="' + n + '">';
  let inner = '<svg class="nfl-chart-svg" viewBox="0 0 ' + chartW + ' ' + chartH + '" style="' + (fit ? 'width:100%;' : 'width:' + chartW + 'px;max-width:none;') + '">';

  let axisPin = '<div class="nfl-chart-axis-pin" style="width:' + padL + 'px;height:' + chartH + 'px" aria-hidden="true">';
  for(let i = 0; i <= 4; i++){
    const gv = (maxV / 4) * i;
    const gy = yOf(gv);
    inner += '<line x1="' + padL + '" y1="' + gy.toFixed(1) + '" x2="' + (chartW - padR) + '" y2="' + gy.toFixed(1) + '" stroke="#192232" stroke-width="1"/>';
    axisPin += '<span class="nfl-chart-axis-lbl" style="top:' + gy.toFixed(1) + 'px">' + (maxV >= 10 ? Math.round(gv) : gv.toFixed(1)) + '</span>';
  }

  const yAvg = yOf(avg);
  inner += '<line x1="' + padL + '" y1="' + yAvg.toFixed(1) + '" x2="' + (chartW - padR) + '" y2="' + yAvg.toFixed(1) + '" stroke="#2bc4ae" stroke-width="1.3" stroke-dasharray="4 3" opacity="0.85"/>';
  if(!(fit && slot < 34)) inner += '<text x="' + (chartW - 6) + '" y="' + (yAvg - 5).toFixed(1) + '" text-anchor="end" fill="#2bc4ae" font-family="IBM Plex Mono,monospace" font-size="9.5" font-weight="600">' + avgLabel + '</text>';

  let anyRank = false;
  const scrub = [];
  chronological.forEach((g, idx) => {
    const v = vals[idx];
    const isPush = v === line;
    const hit = !isPush && (side === 'u' ? v < line : v > line);
    const col = isPush ? '#d97706' : (hit ? '#1f9d4d' : '#c9302c');
    const bx = padL + idx * (barW + gap) + gap / 2;
    const by = yOf(v);
    const bh = Math.max(4, padT + plotH - by);
    const dt = g.date ? g.date.slice(5).replace('-', '/') : ('W' + g.week);
    const isH2H = g.opp === oppAbbr;
    const rk = oppRankFor(g.opp, position);
    if(rk != null) anyRank = true;
    const plNow = DATA.players[ST.slug];
    const h2hOuts = (isH2H && plNow) ? notableOutsForGame(plNow, g) : [];

    const glLbl = ((g.date || ('Week ' + g.week)) + ' ' + (g.home ? 'vs ' : '@ ') + (g.opp || '') + (g.pt ? ' · ' + PT_MOON + ' ' + (g.pt_slot || 'Primetime') : '') + ' · ' + v + ' ' + shortLabel(statKey) + ' · click to view game log');
    inner += '<g class="nfl-bar-g zs-gl-bar" data-bar-idx="' + idx + '" role="button" aria-label="' + esc(glLbl) + '"><title>' + esc(glLbl) + '</title>';
    inner += '<rect x="' + (bx - gap / 2).toFixed(1) + '" y="' + padT + '" width="' + (barW + gap) + '" height="' + (plotH + padB - 4) + '" fill="transparent"/>';
    inner += '<rect class="bar-rect" x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barW + '" height="' + bh.toFixed(1) + '" rx="3" fill="' + col + '"' + (isH2H ? ' stroke="#fbbf24" stroke-width="1.8"' : '') + '/>';
    const cx = bx + barW / 2;
    if(h2hOuts.length) inner += h2hOutMark(cx, Math.max(padT + 6, by - 8));
    const inside = bh >= 24 && !(fit && barW < 20);
    const vfs = fit ? (slot >= 22 ? 11 : slot >= 15 ? 9 : 7.5) : (barW >= 34 ? 13 : 11);
    const vstr = String(v);
    if(!showVals){
      // too narrow for a value on every bar; the scrub readout shows it
    } else if(fit && vstr.length * vfs * 0.62 > barW + 1 && slot < 20){
      inner += zsRotLabel(cx, by - 3 - vstr.length * 7.5 * 0.62 / 2 - 1, vstr, '#f8fafc', 7.5, 800);
    } else if(inside){
      let vyIn = by + 17;
      if(Math.abs((vyIn - 4) - yLine) < 8) vyIn = Math.min(padT + plotH - 5, yLine + 15);
      inner += '<text x="' + cx.toFixed(1) + '" y="' + vyIn.toFixed(1) + '" text-anchor="middle" fill="#ffffff" font-family="IBM Plex Mono,monospace" font-size="' + vfs + '" font-weight="800">' + v + '</text>';
    } else {
      let vy = by - 5;
      if(vy > yLine - 9 && vy < yLine + 12) vy = yLine - 9; // keep the value clear of the line and its badge
      inner += '<text x="' + cx.toFixed(1) + '" y="' + vy.toFixed(1) + '" text-anchor="middle" fill="#f8fafc" font-family="IBM Plex Mono,monospace" font-size="' + (fit ? vfs : 11.5) + '" font-weight="800">' + v + '</text>';
    }
    if(rk != null){
      if(fit && slot < 24){
        if(idx % rankStep === 0) inner += zsRotLabel(cx, padT - 4 - 10, 'R:' + rk, '#facc15', 8, 800);
      } else {
        inner += '<text x="' + cx.toFixed(1) + '" y="' + (padT - 12) + '" text-anchor="middle" fill="#facc15" font-family="IBM Plex Mono,monospace" font-size="10" font-weight="800">R:' + rk + '</text>';
      }
    }
    const baseY = padT + plotH;
    if(rot){
      if(idx % labStep === 0){
        inner += zsRotLabel(cx, baseY + 6, esc(g.opp), isH2H ? '#fbbf24' : '#cbd5e1', 8.5, 600);
        if(idx % dateStep === 0) inner += zsRotLabel(cx, baseY + 32, esc(dt) + (g.season !== 2026 ? " '" + String(g.season).slice(2) : ''), '#64748b', 8, 400);
      }
    } else {
    inner += '<text x="' + cx.toFixed(1) + '" y="' + (padT + plotH + 15) + '" text-anchor="middle" fill="' + (isH2H ? '#fbbf24' : '#cbd5e1') + '" font-family="IBM Plex Mono,monospace" font-size="9.5" font-weight="600">' + (fit && slot < 40 ? '' : (g.home ? 'vs ' : '@ ')) + esc(g.opp) + (h2hOuts.length ? ' •' : '') + '</text>';
    inner += '<text x="' + cx.toFixed(1) + '" y="' + (padT + plotH + 27) + '" text-anchor="middle" fill="#64748b" font-family="IBM Plex Mono,monospace" font-size="8.5">' + esc(dt) + (g.season !== 2026 ? " '" + String(g.season).slice(2) : '') + '</text>';
    inner += '<text x="' + cx.toFixed(1) + '" y="' + (padT + plotH + 38) + '" text-anchor="middle" fill="#475569" font-family="IBM Plex Mono,monospace" font-size="8">' + (g.home ? 'HOME' : 'AWAY') + '</text>';
    }
    inner += '</g>';

    scrub.push({
      cx: +(cx / chartW * 100).toFixed(3),
      date: g.date || ('Week ' + g.week), opp: (g.home ? 'vs ' : '@ ') + g.opp, v: v,
      res: isPush ? 'push' : (hit ? 'hit' : 'miss'),
      ou: isPush ? 'Push · on the line' : (v > line ? 'Over ' + line : 'Under ' + line),
      hitLbl: isPush ? 'Push' : (hit ? (side === 'o' ? 'Over hit' : 'Under hit') : (side === 'o' ? 'Over missed' : 'Under missed')),
      extra: ((g.result || '') + ' ' + (g.score || '')).trim() + (g.snap_pct != null ? ' · Snap ' + g.snap_pct + '%' : '') + (rk != null ? ' · R:' + rk : ''),
      outs: h2hOuts.length ? ('Out: ' + outsLabel(h2hOuts)) : '',
    });
  });

  inner += '<line x1="' + padL + '" y1="' + yLine.toFixed(1) + '" x2="' + (chartW - padR) + '" y2="' + yLine.toFixed(1) + '" stroke="#f8fafc" stroke-width="1.8" stroke-dasharray="6 3"/>';
  inner += '</svg>';
  axisPin += '<b class="nfl-chart-line-badge" style="top:' + (yLine - 9).toFixed(1) + 'px;width:' + badgeW.toFixed(0) + 'px">' + esc(badgeTxt) + '</b></div>';

  svg += axisPin + '<div class="nfl-chart-scroll zs-scrub-scroll">' + inner + '</div>' +
    '<div class="zs-scrub-line" hidden></div><div class="zs-scrub-read" hidden aria-live="polite"></div></div></div>';
  svg = svg.replace('<div class="zs-scrub" ', '<div class="zs-scrub" data-scrub="' + esc(JSON.stringify(scrub)) + '" ');
  if(anyRank){
    svg += '<div class="zs-rank-legend"><b>R:#</b> = that opponent\'s <u>current</u> 2026 fantasy-points-allowed rank vs ' + esc(posGroup(position)) + ' (higher = more allowed). Defensive ranks are loaded for all 32 teams, so every opponent gets a label. It is the current rank, not the rank on that game\'s date.</div>';
  }
  return svg;
}

function renderRouteTreeSvg(routeTree){
  const byKey = {};
  (routeTree || []).forEach(r => { byKey[r.key] = r; });

  const specs = [
    { key: 'go',           d: 'M 170 218 L 170 30',                          lx: 170, ly: 20,  lbl: 'Go' },
    { key: 'post',         d: 'M 170 218 L 170 112 L 100 42',                lx: 84,  ly: 36,  lbl: 'Post' },
    { key: 'corner',       d: 'M 170 218 L 170 112 L 246 42',                lx: 262, ly: 36,  lbl: 'Corner' },
    { key: 'deep-in',      d: 'M 170 218 L 170 96 L 62 96',                  lx: 48,  ly: 90,  lbl: 'Deep In' },
    { key: 'deep-out',     d: 'M 170 218 L 170 96 L 278 96',                 lx: 292, ly: 90,  lbl: 'Deep Out' },
    { key: 'cross',        d: 'M 170 218 L 170 156 Q 116 146 58 124',        lx: 44,  ly: 120, lbl: 'Cross' },
    { key: 'hitch-curl',   d: 'M 170 218 L 170 132 L 146 148',               lx: 124, ly: 152, lbl: 'Hitch' },
    { key: 'comeback',     d: 'M 170 218 L 170 124 L 214 146',               lx: 234, ly: 146, lbl: 'Comeback' },
    { key: 'slant',        d: 'M 170 218 L 170 184 L 112 162',               lx: 92,  ly: 162, lbl: 'Slant' },
    { key: 'quick-out',    d: 'M 170 218 L 170 180 L 246 180',               lx: 274, ly: 178, lbl: 'Out' },
    { key: 'drag',         d: 'M 170 218 L 170 198 L 76 198',                lx: 54,  ly: 196, lbl: 'Drag' },
    { key: 'flat',         d: 'M 170 218 Q 214 214 252 204',                 lx: 276, ly: 204, lbl: 'Flat' },
    { key: 'screen',       d: 'M 170 218 Q 210 232 240 230',                 lx: 268, ly: 232, lbl: 'Screen' },
    { key: 'swing',        d: 'M 170 218 Q 124 234 96 226',                  lx: 72,  ly: 230, lbl: 'Swing' },
  ];

  let svg = '<div class="nfl-rt-svg-wrap"><svg class="nfl-rt-svg" viewBox="0 0 340 250">';
  // Field yardage lines
  [44, 88, 132, 176, 218].forEach((y, i) => {
    const isLos = i === 4;
    svg += '<line x1="14" y1="' + y + '" x2="326" y2="' + y + '" stroke="' + (isLos ? '#2bc4ae' : '#182435') + '" stroke-width="' + (isLos ? '1.6' : '1') + '" ' + (isLos ? 'stroke-dasharray="5 3"' : '') + '/>';
    if(!isLos){
      svg += '<text x="18" y="' + (y - 3) + '" fill="#475569" font-family="IBM Plex Mono,monospace" font-size="8">+' + ((4 - i) * 5) + 'y</text>';
    } else {
      svg += '<text x="18" y="' + (y + 11) + '" fill="#2bc4ae" font-family="IBM Plex Mono,monospace" font-size="8.5" font-weight="600">LOS</text>';
    }
  });

  for(const sp of specs){
    const r = byKey[sp.key];
    if(!r) continue;
    const rate = Number(r.rate || 0);
    const yprr = Number(r.yprr || 0);
    const sw = Math.max(1.8, Math.min(5.2, 1.4 + rate * 0.16));
    const col = yprr >= 2.2 ? '#4ade80' : (rate >= 12 ? '#2bc4ae' : '#64748b');
    const op = rate >= 10 ? '0.96' : '0.58';
    svg += '<g><title>' + esc(r.label + ': ' + (r.rate_display || fmt1(rate) + '%') + ' · TPRR ' + (r.tprr_display || '—') + ' · YPRR ' + (r.yprr_display || '—')) + '</title>';
    svg += '<path d="' + sp.d + '" fill="none" stroke="' + col + '" stroke-width="' + sw.toFixed(1) + '" stroke-linecap="round" stroke-linejoin="round" opacity="' + op + '"/>';
    svg += '<text x="' + sp.lx + '" y="' + sp.ly + '" text-anchor="middle" fill="' + col + '" font-family="IBM Plex Mono,monospace" font-size="8.5" font-weight="700">' + sp.lbl + ' ' + Math.round(rate) + '%</text>';
    svg += '</g>';
  }
  svg += '<circle cx="170" cy="218" r="5.5" fill="#2bc4ae" stroke="#0b0e14" stroke-width="1.8"/>';
  svg += '</svg></div>';
  return svg;
}

function renderSidePanel(p){
  const opp = p.opponent;
  const def = DATA.defense[opp];
  const oppName = teamNick(opp);
  const fpa = def && def.fantasyPointsAllowed ? def.fantasyPointsAllowed[posGroup(p.position)] : null;

  let body = '';
  if(ST.sideTab === 'alignment'){
    const aa = def.alignmentAllowed;
    const alignRows = [
      { label: 'Slot', tgt: aa.slot_targets, rec: aa.slot_receptions, rate: aa.slot_target_rate, fppr: aa.slot_fppr, dot: '#38bdf8' },
      { label: 'Wide / Perimeter', tgt: aa.perimeter_targets, rec: aa.perimeter_receptions, rate: aa.perimeter_target_rate, fppr: aa.perimeter_fppr, dot: '#a78bfa' },
      { label: 'Left Aligned', tgt: aa.left_targets, rec: aa.left_receptions, rate: aa.left_target_rate, fppr: aa.left_fppr, dot: '#4ade80' },
      { label: 'Right Aligned', tgt: aa.right_targets, rec: aa.right_receptions, rate: aa.right_target_rate, fppr: aa.right_fppr, dot: '#fbbf24' },
    ];
    const slotRk = aa.slot_fppr && aa.slot_fppr.rank;
    const periRk = aa.perimeter_fppr && aa.perimeter_fppr.rank;
    let splitTxt = '';
    if(slotRk && periRk){
      if(slotRk === periRk) splitTxt = esc(oppName) + ' ranks <b>#' + slotRk + '</b> in both Slot and Wide/Perimeter FP/Route allowed. Rank #1 allows the most.';
      else if(slotRk < periRk) splitTxt = esc(oppName) + ' allows more FP/Route vs <b>Slot</b> (#' + slotRk + ') than <b>Wide/Perimeter</b> (#' + periRk + '). Rank #1 allows the most.';
      else splitTxt = esc(oppName) + ' allows more FP/Route vs <b>Wide/Perimeter</b> (#' + periRk + ') than <b>Slot</b> (#' + slotRk + '). Rank #1 allows the most.';
    }
    body += '<div class="nfl-card">' +
      '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(oppName) + ' Defense vs. Alignment <small>#1 = most allowed</small></div></div>' +
      '<table class="nfl-mini-tbl"><thead><tr><th>Alignment</th><th class="r">Targets</th><th class="r">Rec</th><th class="r">Tgt %</th><th class="r">FP / Rte</th></tr></thead><tbody>' +
      alignRows.map(r => '<tr>' +
        '<td><span style="color:' + r.dot + ';margin-right:5px">●</span><b>' + r.label + '</b></td>' +
        '<td class="r">' + (r.tgt ? r.tgt.display + ' <span class="nfl-rk-badge rk-na">#' + r.tgt.rank + '</span>' : '—') + '</td>' +
        '<td class="r">' + (r.rec ? r.rec.display : '—') + '</td>' +
        '<td class="r">' + (r.rate ? r.rate.display : '—') + '</td>' +
        '<td class="r">' + (r.fppr ? r.fppr.display + ' <span class="nfl-rk-badge ' + highIsSoftRkClass(r.fppr.rank) + '">#' + r.fppr.rank + '</span>' : '—') + '</td>' +
      '</tr>').join('') +
      '</tbody></table>' +
      (splitTxt ? '<div class="nfl-callout"><b>' + esc(oppName) + ' Split:</b> ' + splitTxt + '</div>' : '') +
      '</div>';

    const pa = p.alignment;
    if(pa){
      const pRows = [];
      if(pa.slot_rate && pa.slot_rate.value !== null)
        pRows.push({ label: 'Slot', pct: pa.slot_rate.value, tr: pa.slot_target_rate && pa.slot_target_rate.display, yprr: pa.slot_yprr && pa.slot_yprr.value, yprrDisp: pa.slot_yprr && pa.slot_yprr.display, cls: 'b' });
      if(pa.perimeter_rate && pa.perimeter_rate.value !== null)
        pRows.push({ label: 'Wide / Perimeter', pct: pa.perimeter_rate.value, tr: pa.perimeter_target_rate && pa.perimeter_target_rate.display, yprr: pa.perimeter_yprr && pa.perimeter_yprr.value, yprrDisp: pa.perimeter_yprr && pa.perimeter_yprr.display, cls: '' });
      if(pa.inline_te_rate && pa.inline_te_rate.value !== null && pa.inline_te_rate.value > 0)
        pRows.push({ label: 'In-Line TE', pct: pa.inline_te_rate.value, tr: pa.inline_te_target_rate && pa.inline_te_target_rate.display, yprr: pa.inline_te_yprr && pa.inline_te_yprr.value, yprrDisp: pa.inline_te_yprr && pa.inline_te_yprr.display, cls: 'g' });
      if(pa.move_te_rate && pa.move_te_rate.value !== null && pa.move_te_rate.value > 0)
        pRows.push({ label: 'Move TE', pct: pa.move_te_rate.value, tr: null, yprr: null, yprrDisp: null, cls: 'a' });
      if(pa.backfield_rate_derived && pa.backfield_rate_derived.value > 0)
        pRows.push({ label: 'Backfield', pct: pa.backfield_rate_derived.value, tr: null, yprr: null, yprrDisp: null, cls: 'a' });

      const maxPct = Math.max(...pRows.map(x => x.pct || 0), 0);
      const maxYprr = Math.max(...pRows.map(x => x.yprr || 0), 0);
      const primary = pRows.find(x => x.pct === maxPct);

      if(pRows.length) body += '<div class="nfl-card">' +
        '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(p.name) + ' by Alignment <small>2026</small></div></div>' +
        '<table class="nfl-mini-tbl"><thead><tr><th>Alignment</th><th class="r">Rate %</th><th class="r">Tgt %</th><th class="r">YPRR</th></tr></thead><tbody>' +
        pRows.map(r => '<tr>' +
          '<td><b>' + r.label + '</b>' +
            (r.pct === maxPct && maxPct > 0 ? '<span class="nfl-badge-sm used">Most</span>' : '') +
            (r.yprr && r.yprr === maxYprr && maxYprr > 0 ? '<span class="nfl-badge-sm best">Best</span>' : '') +
            '<div class="nfl-bar-bg"><div class="nfl-bar-fill ' + r.cls + '" style="width:' + Math.min(100, r.pct || 0) + '%"></div></div>' +
          '</td>' +
          '<td class="r"><b>' + fmt1(r.pct) + '%</b></td>' +
          '<td class="r">' + (r.tr || '—') + '</td>' +
          '<td class="r"><b style="color:var(--zs-green-hi)">' + (r.yprrDisp || '—') + '</b></td>' +
        '</tr>').join('') +
        '</tbody></table>';

      if(pRows.length && pa.left_rate && pa.right_rate && pa.left_rate.value !== null){
        const lv = Number(pa.left_rate.value || 0), rv = Number(pa.right_rate.value || 0);
        const tot = (lv + rv) || 1;
        body += '<div class="nfl-split-ratio" style="margin-top:10px;padding-top:8px;border-top:1px solid var(--zs-bdr)">' +
          '<div class="nfl-split-ratio-hdr"><span style="color:var(--zs-dim)">Left: <b style="color:var(--zs-green-hi)">' + esc(pa.left_rate.display) + '</b></span><span style="color:var(--zs-dim)">Right: <b style="color:var(--zs-amber-hi)">' + esc(pa.right_rate.display) + '</b></span></div>' +
          '<div class="nfl-split-ratio-bar"><div style="width:' + Math.round(100 * lv / tot) + '%;background:#22c55e"></div><div style="width:' + Math.round(100 * rv / tot) + '%;background:#f59e0b"></div></div>' +
        '</div>';
      }
      if(pRows.length && primary){
        const oppRk = primary.label === 'Slot' ? aa.slot_fppr.rank : aa.perimeter_fppr.rank;
        body += '<div class="nfl-callout"><b>Alignment Matchup:</b> ' + esc(p.name) + ' aligns most in <b>' + primary.label + ' (' + fmt1(primary.pct) + '%)</b>. ' +
          esc(oppName) + ' ranks <b>#' + oppRk + '</b> in FP/Route allowed there. Rank #1 allows the most.</div>';
      }
      if(pRows.length) body += '</div>';
    } else {
      const qbProfile = p.position === 'QB' ? renderQbPassProfile(p) : '';
      if(qbProfile) body += qbProfile;
      else body += '<div class="nfl-card"><div class="nfl-card-title">Alignment</div><div style="font-size:12px;color:var(--zs-dim);margin-top:6px">Route alignment splits apply to WRs, TEs, and RBs. Check the <b>Coverage</b> tab for ' + esc(p.name) + '&#39;s Man vs Zone splits.</div></div>';
    }
    if(pa && p.position === 'QB') body += renderQbPassProfile(p);
    body += renderSideEfficiency(p);
    body += renderPersonnelSplits(p);
    body += renderNflRsPlayer(p, 'nfl-player-alignment');
  }
  else if(ST.sideTab === 'routetree'){
    body += renderUsageStatCards(p);
    body += renderCatchQuality(p);
    const rt = p.routeTree || [];
    body += '<div class="nfl-card">' +
      '<div class="nfl-card-head">' +
        '<div class="nfl-card-title">Route Tree' + ((p.routeTree && p.routeTree.length && p.usage && p.usage.routes_run) ? ' <small>' + fmtCountDisp(p.usage.routes_run) + ' routes</small>' : '') + '</div>' +
        '<div class="nfl-seg">' +
          '<button data-rt-mode="tree" class="' + (ST.rtMode === 'tree' ? 'on' : '') + '">Diagram</button>' +
          '<button data-rt-mode="table" class="' + (ST.rtMode === 'table' ? 'on' : '') + '">Table</button>' +
        '</div>' +
      '</div>';
    if(!rt.length){
      body += '<div class="nfl-chart-empty">No route tree stats available for ' + esc(p.name) + ' (' + esc(p.position) + ').</div>';
    } else {
      if(ST.rtMode === 'tree') body += renderRouteTreeSvg(rt);
      body += '<table class="nfl-mini-tbl"><thead><tr><th>Route</th><th class="r">Route %</th><th class="r">TPRR</th><th class="r">YPRR</th></tr></thead><tbody>' +
        rt.map(r => '<tr>' +
          '<td><b>' + esc(r.label) + '</b><div class="nfl-bar-bg"><div class="nfl-bar-fill ' + ((r.yprr || 0) >= 2.0 ? 'g' : '') + '" style="width:' + Math.min(100, (r.rate || 0) * 2.8) + '%"></div></div></td>' +
          '<td class="r"><b>' + esc(r.rate_display || (fmt1(r.rate) + '%')) + '</b>' + (r.rate_rank ? ' <span style="font-size:9.5px;color:var(--zs-faint)">#' + r.rate_rank + '</span>' : '') + '</td>' +
          '<td class="r">' + esc(r.tprr_display || '—') + '</td>' +
          '<td class="r"><b style="color:' + ((r.yprr || 0) >= 2.0 ? 'var(--zs-green-hi)' : 'var(--zs-txt)') + '">' + esc(r.yprr_display || '—') + '</b></td>' +
        '</tr>').join('') +
        '</tbody></table>';
    }
    body += '</div>';
    body += renderNflRsPlayer(p, 'nfl-player-routes');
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

    const manV = Number(cov.man_rate.value || 0), zoneV = Number(cov.zone_rate.value || 0);
    const sh1V = Number(cov.single_high_rate.value || 0), sh2V = Number(cov.two_high_rate.value || 0);

    body += '<div class="nfl-card">' +
      '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(oppName) + ' Coverage Profile <small>2026</small></div></div>' +
      '<div class="nfl-split-ratio">' +
        '<div class="nfl-split-ratio-hdr"><span>Man: <b style="color:var(--zs-amber-hi)">' + esc(cov.man_rate.display) + '</b> <span style="color:var(--zs-faint)">#' + cov.man_rate.rank + '</span></span><span>Zone: <b style="color:var(--zs-cyan)">' + esc(cov.zone_rate.display) + '</b> <span style="color:var(--zs-faint)">#' + cov.zone_rate.rank + '</span></span></div>' +
        '<div class="nfl-split-ratio-bar"><div style="width:' + Math.min(100, manV) + '%;background:#f59e0b"></div><div style="width:' + Math.min(100, zoneV) + '%;background:#38bdf8"></div></div>' +
      '</div>' +
      '<div class="nfl-split-ratio">' +
        '<div class="nfl-split-ratio-hdr"><span>1-High: <b style="color:var(--zs-accent)">' + esc(cov.single_high_rate.display) + '</b> <span style="color:var(--zs-faint)">#' + cov.single_high_rate.rank + '</span></span><span>2-High: <b style="color:#a78bfa">' + esc(cov.two_high_rate.display) + '</b> <span style="color:var(--zs-faint)">#' + cov.two_high_rate.rank + '</span></span></div>' +
        '<div class="nfl-split-ratio-bar"><div style="width:' + Math.min(100, sh1V) + '%;background:#2bc4ae"></div><div style="width:' + Math.min(100, sh2V) + '%;background:#a78bfa"></div></div>' +
      '</div>' +
      '<table class="nfl-mini-tbl"><thead><tr><th>Scheme</th><th class="r">Usage %</th><th class="r">Rank</th></tr></thead><tbody>' +
      shells.map(s => '<tr>' +
        '<td><b>' + s.label + '</b><div class="nfl-bar-bg"><div class="nfl-bar-fill b" style="width:' + Math.min(100, s.m.value * 2.2) + '%"></div></div></td>' +
        '<td class="r"><b>' + esc(s.m.display) + '</b></td>' +
        '<td class="r"><span class="nfl-rk-badge rk-na">#' + s.m.rank + '</span></td>' +
      '</tr>').join('') +
      '</tbody></table>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;padding-top:8px;border-top:1px solid var(--zs-bdr);font-size:11px;color:var(--zs-dim)" class="nfl-num">' +
        '<div>vs Man: <b style="color:var(--zs-txt)">' + esc(cov.ypa_vs_man.display) + ' YPA</b> · PR ' + esc(cov.passer_rating_vs_man.display) + '</div>' +
        '<div>vs Zone: <b style="color:var(--zs-txt)">' + esc(cov.ypa_vs_zone.display) + ' YPA</b> · PR ' + esc(cov.passer_rating_vs_zone.display) + '</div>' +
      '</div></div>';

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
      body += renderShellPerformance(p, oppName);
    } else {
      const heavyZone = cov.zone_rate.value >= 70;
      const ym = pc.yprr_vs_man && pc.yprr_vs_man.value;
      const yz = pc.yprr_vs_zone && pc.yprr_vs_zone.value;
      const fitGood = heavyZone ? (yz !== null && yz >= 1.6) : (ym !== null && ym >= 1.6);
      body += '<div class="nfl-card">' +
        '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(p.name) + ' vs. Coverage</div>' +
          '<span class="nfl-rk-badge ' + (fitGood ? 'rk-easy' : 'rk-mid') + '">' + (fitGood ? 'Strong Fit' : 'Neutral Fit') + '</span>' +
        '</div>' +
        '<table class="nfl-mini-tbl"><thead><tr><th>Metric</th><th class="r">vs Man</th><th class="r">vs Zone</th></tr></thead><tbody>' +
          '<tr><td>Yards / Route (YPRR)</td><td class="r"><b>' + esc((pc.yprr_vs_man && pc.yprr_vs_man.display) || '—') + '</b></td><td class="r"><b style="color:var(--zs-accent)">' + esc((pc.yprr_vs_zone && pc.yprr_vs_zone.display) || '—') + '</b></td></tr>' +
          '<tr><td>Targets / Route (TPRR)</td><td class="r">' + esc((pc.tprr_vs_man && pc.tprr_vs_man.display) || '—') + '</td><td class="r">' + esc((pc.tprr_vs_zone && pc.tprr_vs_zone.display) || '—') + '</td></tr>' +
          '<tr><td>Win Rate</td><td class="r">' + esc((pc.win_rate_vs_man && pc.win_rate_vs_man.display) || '—') + '</td><td class="r">' + esc((pc.win_rate_vs_zone && pc.win_rate_vs_zone.display) || '—') + '</td></tr>' +
          '<tr><td>Target Separation</td><td class="r">' + esc((pc.separation_vs_man && pc.separation_vs_man.display) || '—') + '</td><td class="r">' + esc((pc.separation_vs_zone && pc.separation_vs_zone.display) || '—') + '</td></tr>' +
          '<tr><td>Routes Run</td><td class="r">' + esc(fmtCountDisp(pc.routes_vs_man)) + '</td><td class="r">' + esc(fmtCountDisp(pc.routes_vs_zone)) + '</td></tr>' +
        '</tbody></table>';
      if(pc.shell_rates){
        const sh = pc.shell_rates;
        const sh1 = sh.single_high, sh2 = sh.two_high;
        body += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">' +
          '<div class="nfl-kpi"><div class="k">vs 1-High Shell</div><div class="v" style="font-size:17px">' + esc((sh1 && sh1.value) || '—') + '</div><div class="s wrap">' + esc(shellShareSubtitle(sh1)) + '</div></div>' +
          '<div class="nfl-kpi"><div class="k">vs 2-High Shell</div><div class="v" style="font-size:17px">' + esc((sh2 && sh2.value) || '—') + '</div><div class="s wrap">' + esc(shellShareSubtitle(sh2)) + '</div></div>' +
        '</div>';
      }
      body += '<div class="nfl-callout"><b>Shell Matchup:</b> ' + esc(oppName) + ' runs <b>' + esc(cov.zone_rate.display) + ' Zone</b> (#' + cov.zone_rate.rank + ') and <b>' + esc(cov.two_high_rate.display) + ' 2-High</b>. Primary shell: <b>' + (shells[0] ? shells[0].label + ' (' + shells[0].m.display + ')' : 'Zone') + '</b>.</div></div>';
      body += renderShellPerformance(p, oppName);
    }
    body += renderNflRsPlayer(p, 'nfl-player-coverage');
  }
  else { // 'matchup'
    // Opponent Defensive Rank Overview Cards
    const rz = def && def.redZoneDefense;
    body += '<div class="nfl-card">' +
      '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(oppName) + ' Defensive Snapshot</div><span class="nfl-rk-badge ' + fpaRkClass(fpa && fpa.rank) + '">' + esc(opp) + ' vs ' + posGroup(p.position) + ' #' + (fpa ? fpa.rank : '—') + '</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">' +
        '<div class="nfl-kpi"><div class="k">FPA vs ' + posGroup(p.position) + '</div><div class="v" style="font-size:16px">' + esc((fpa && fpa.display) || '—') + '</div><div class="s">Rank #' + (fpa ? fpa.rank : '—') + '</div></div>' +
        '<div class="nfl-kpi"><div class="k">RZ TD %</div><div class="v" style="font-size:16px">' + esc((rz && rz.rz_td_pct && rz.rz_td_pct.display) || '—') + '</div><div class="s">Rank #' + (rz && rz.rz_td_pct ? rz.rz_td_pct.rank : '—') + '</div></div>' +
        '<div class="nfl-kpi"><div class="k">Zone Rate</div><div class="v" style="font-size:16px">' + esc((def && def.coverage && def.coverage.zone_rate && def.coverage.zone_rate.display) || '—') + '</div><div class="s">Rank #' + (def && def.coverage && def.coverage.zone_rate ? def.coverage.zone_rate.rank : '—') + '</div></div>' +
      '</div></div>';

    if(p.wrCb){
      const w = p.wrCb;
      const advCls = (w.grade || 0) >= 65 ? 'rk-easy' : ((w.grade || 0) >= 45 ? 'rk-mid' : 'rk-hard');
      body += '<div class="nfl-card">' +
        '<div class="nfl-card-head"><div class="nfl-card-title">WR / CB Matchup Card</div>' + (w.grade !== null && w.grade !== undefined ? '<span class="nfl-rk-badge ' + advCls + '">Grade ' + fmt1(w.grade) + '</span>' : '') + '</div>' +
        '<div style="font-size:12px;margin-bottom:8px;color:var(--zs-dim)">Primary Defender: <b style="color:var(--zs-accent)">' + esc(w.cb_name || 'Zone Rotation') + '</b>' + (w.cb_alignment ? ' · ' + esc(w.cb_alignment) : '') + '</div>' +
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
      '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(p.team) + ' Target & RZ Share</div></div>' +
      '<table class="nfl-mini-tbl"><thead><tr><th>Player</th><th class="r">Tgt Share</th><th class="r">Snap %</th><th class="r">RZ Opps</th></tr></thead><tbody>' +
      teamPlayers.map(tp => '<tr class="clickable" style="' + (tp.slug === p.slug ? 'background:rgba(43,196,174,.12)' : '') + '" data-rail="' + esc(tp.slug) + '">' +
        '<td><b>' + esc(tp.name) + '</b> <span style="font-size:10px;color:var(--zs-faint)">' + esc(tp.position) + '</span>' +
          '<div class="nfl-bar-bg"><div class="nfl-bar-fill" style="width:' + Math.min(100, (tp.usage.target_share.value || 0) * 3) + '%"></div></div>' +
        '</td>' +
        '<td class="r"><b style="color:var(--zs-accent)">' + esc(tp.usage.target_share.display) + '</b></td>' +
        '<td class="r">' + esc((tp.usage.snap_rate && tp.usage.snap_rate.display) || '—') + '</td>' +
        '<td class="r">' + (tp.redZone ? tp.redZone.rz_opps : 0) + '</td>' +
      '</tr>').join('') +
      '</tbody></table></div>';

    // Recent opponent logs vs this defense
    const rm = DATA.roleMatchups[opp];
    const roleCat = p.position === 'QB' ? rm.passing : (p.position === 'RB' ? rm.rushing : rm.receiving);
    const roleRow = roleCat.find(r => r.role.startsWith(posGroup(p.position) + '1')) || roleCat[0];
    if(roleRow && roleRow.logs && roleRow.logs.length){
      body += '<div class="nfl-card">' +
        '<div class="nfl-card-head"><div class="nfl-card-title">Recent ' + esc(roleRow.role) + 's vs ' + esc(opp) + ' <small>2026</small></div></div>' +
        '<table class="nfl-mini-tbl"><thead><tr><th>Wk</th><th>Player</th><th class="r">Stat Line</th><th class="r">PPR</th></tr></thead><tbody>' +
        roleRow.logs.slice(0, 6).map(l => {
          const lineTxt = p.position === 'QB'
            ? (l.pass_yds + 'y, ' + l.pass_tds + ' TD')
            : (p.position === 'RB' && l.rush_yds !== undefined)
              ? (l.rush_att + ' att, ' + l.rush_yds + 'y' + (l.rush_tds ? ', ' + l.rush_tds + ' TD' : ''))
              : (l.receptions + '/' + l.targets + ' · ' + l.rec_yds + 'y' + (l.rec_tds ? ' · ' + l.rec_tds + ' TD' : ''));
          return '<tr><td>W' + l.week + '</td><td><b>' + esc(l.player) + '</b> <span style="font-size:10px;color:var(--zs-faint)">' + esc(l.opp) + '</span></td><td class="r">' + lineTxt + '</td><td class="r"><b>' + fmt1(l.fp_ppr) + '</b></td></tr>';
        }).join('') +
        '</tbody></table></div>';
    }
    body += renderSimilarMatchups(p);
    const rzCard = renderRedZoneMatchup(p);
    const rbGapCard = renderRbRunGaps(p);
    const rzMerged = !!rzCard && !!nflRsPlayerTitle(p.slug, 'Red Zone Matchup');
    const rbGapsMerged = !!rbGapCard && !!nflRsPlayerTitle(p.slug, 'Run Gaps');
    body += rzCard;
    body += renderExplosivePlays(p);
    body += rbGapCard;
    body += nflRsForPlayer(p.slug, 'nfl-player-matchup').filter(sec => !(p.position === 'RB' && sec.title === 'Run Gaps' && rbGapsMerged)).map(renderNflRsSection).join('');
    body += renderNflRsPlayer(p, 'nfl-props');
    body += nflRsForPlayer(p.slug, 'nfl-touchdowns').filter(sec => !(sec.title === 'Red Zone Matchup' && rzMerged)).map(renderNflRsSection).join('');
    body += nflRsOrphanPlayerSections(p.slug).map(renderNflRsSection).join('');
  }

  return '<div class="nfl-side-col">' +
    '<div class="nfl-side-tabs">' +
      [['alignment','Alignment'],['routetree','Route Tree'],['coverage','Coverage'],['matchup','Matchup']].map(([k, lbl]) =>
        '<button data-side-tab="' + k + '" class="' + (ST.sideTab === k ? 'on' : '') + '">' + lbl + '</button>'
      ).join('') +
    '</div>' + body + '</div>';
}

function injAsOfLabel(inj){
  const raw = inj && typeof inj.as_of === 'string' ? inj.as_of.trim() : '';
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!m) return '(current)';
  const mon = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m[2] - 1];
  if(!mon) return '(current)';
  return '(current, as of ' + mon + ' ' + (+m[3]) + ')';
}

/* ===================== ZS29: THE REEF (player reef log + opponent defense matchup) ===================== */
let REEF = { slug: null, reefWindow: 'l10', reefLoc: 'all', splits: [], todayOut: false };
function reefSync(slug){ if(REEF.slug !== slug) REEF = { slug, reefWindow: 'l10', reefLoc: 'all', splits: [], todayOut: false }; }
function reefNum(v){ return (v === null || v === undefined || v === '' || isNaN(Number(v))) ? null : Number(v); }
function reefFmt(v){ if(v === null) return '—'; return Math.abs(v - Math.round(v)) < 0.001 ? String(Math.round(v)) : Number(v).toFixed(1); }
function reefCls(v, line){ if(v === null || line === null) return ''; if(v === line) return 'reef-push'; return v > line ? 'reef-over' : 'reef-under'; }
function reefHrCls(pct){ if(pct === null) return 'n'; if(pct >= 60) return 'g'; if(pct >= 45) return 'a'; return 'r'; }
function reefPropsOf(p){ const m = {}; DATA.props.filter(x => x.slug === p.slug).forEach(x => { if(!(x.prop_type in m)) m[x.prop_type] = x; }); return m; }
function reefWinLabel(p){
  return (REEF.reefWindow === 'h2h' ? 'H2H' : (REEF.reefWindow === 'season' ? 'Season' : REEF.reefWindow.toUpperCase())) + (REEF.reefLoc === 'all' ? '' : ' · ' + (REEF.reefLoc === 'home' ? 'Home' : 'Away'));
}
// NFL logs are newest first. Missing counting stats are zeros in the StatRankings logs (same rule as the chart).
function reefNflGames(p){
  let gs = (p.games || []).slice();
  if(REEF.reefLoc === 'home') gs = gs.filter(g => g.home);
  else if(REEF.reefLoc === 'away') gs = gs.filter(g => !g.home);
  gs = applySplits(gs, p, REEF.splits || []);
  if(REEF.reefWindow === 'h2h') gs = gs.filter(g => g.opp === p.opponent);
  else if(REEF.reefWindow === 'l5') gs = gs.slice(0, 5);
  else if(REEF.reefWindow === 'season') gs = gs.filter(g => g.season === ((DATA.meta && DATA.meta.season) || 2026) && g.season_type === 'REG');
  else if(REEF.reefWindow === 'l20') gs = gs.slice(0, 20);
  else if(REEF.reefWindow === 'l10') gs = gs.slice(0, 10);
  return gs;
}
function reefNflVal(g, c){
  const s = g.stats || {};
  if(c.f === 'snap_pct') return reefNum(g.snap_pct);
  if(c.f === 'td'){
    if(s.total_tds !== undefined && s.total_tds !== null) return Number(s.total_tds);
    const r = Number(s.rush_tds || 0) + Number(s.rec_tds || 0);
    if(r > 0) return r;
    return Number(s.player_anytime_td || 0);
  }
  return Number(s[c.f] || 0);
}
function reefNflCols(p){
  const pos = p.position;
  if(pos === 'QB') return [
    { f: 'player_pass_yds', lbl: 'PASS YDS', m: ['player_pass_yds'] },
    { f: 'player_pass_completions', lbl: 'COMP', m: ['player_pass_completions'] },
    { f: 'player_pass_attempts', lbl: 'ATT', m: ['player_pass_attempts'] },
    { f: 'player_pass_tds', lbl: 'PASS TD', m: ['player_pass_tds'] },
    { f: 'player_pass_interceptions', lbl: 'INT', m: ['player_pass_interceptions'] },
    { f: 'player_rush_attempts', lbl: 'RUSH ATT', m: ['player_rush_attempts'] },
    { f: 'player_rush_yds', lbl: 'RUSH YDS', m: ['player_rush_yds'] },
  ];
  if(pos === 'RB') return [
    { f: 'snap_pct', lbl: 'SNAP%', pct: true },
    { f: 'td', lbl: 'TD', m: ['player_anytime_td', 'player_2plus_td'] },
    { f: 'player_rush_attempts', lbl: 'RUSH ATT', m: ['player_rush_attempts'] },
    { f: 'player_rush_yds', lbl: 'RUSH YDS', m: ['player_rush_yds'] },
    { f: 'player_rush_longest', lbl: 'RUSH LNG', m: ['player_rush_longest'] },
    { f: 'player_receptions', lbl: 'REC', m: ['player_receptions'] },
    { f: 'player_reception_yds', lbl: 'REC YDS', m: ['player_reception_yds'] },
  ];
  return [
    { f: 'snap_pct', lbl: 'SNAP%', pct: true },
    { f: 'td', lbl: 'TD', m: ['player_anytime_td', 'player_2plus_td'] },
    { f: 'player_targets', lbl: 'TGT' },
    { f: 'player_receptions', lbl: 'REC', m: ['player_receptions'] },
    { f: 'player_reception_yds', lbl: 'REC YDS', m: ['player_reception_yds'] },
    { f: 'player_reception_longest', lbl: 'REC LNG', m: ['player_reception_longest'] },
  ];
}
function reefColStats(vals, line){
  let sum = 0, n = 0, hits = 0, dec = 0;
  vals.forEach(v => { if(v === null) return; sum += v; n++; if(line === null || v === line) return; dec++; if(v > line) hits++; });
  return { avg: n ? sum / n : null, hits, dec, pct: dec ? Math.round(hits / dec * 100) : null };
}
function reefRoleKey(p){
  const dr = String(p.depthRole || '');
  const pos = posGroup(p.position);
  if(pos === 'QB') return 'QB1';
  const m = dr.match(/(\d)/);
  let n = m ? Number(m[1]) : 1;
  if(pos === 'WR') return 'WR' + Math.min(Math.max(n, 1), 3);
  if(pos === 'TE') return n >= 2 ? 'TE2' : 'TE1';
  if(pos === 'RB') return n >= 2 ? 'RB2' : 'RB1';
  return pos + '1';
}
function renderReefNflLog(p, games){
  const cols = reefNflCols(p);
  const props = reefPropsOf(p);
  const lines = {};
  cols.forEach(c => {
    lines[c.f] = null; c.mk = null;
    (c.m || []).forEach(mk => { if(lines[c.f] === null && props[mk] && props[mk].line !== null && props[mk].line !== undefined){ lines[c.f] = Number(props[mk].line); c.mk = props[mk]; } });
  });
  const head = '<tr><th class="l reef-c1">DATE</th><th class="l reef-c2">OPP</th><th>W/L</th>' +
    cols.map(c => '<th' + (lines[c.f] !== null ? ' class="reef-hasline" title="Line ' + lines[c.f] + '"' : '') + '>' + c.lbl + (lines[c.f] !== null ? '<small>' + lines[c.f] + '</small>' : '') + '</th>').join('') + '</tr>';
  let body = '';
  if(!games.length) body = '<tr><td class="reef-empty" colspan="' + (cols.length + 3) + '">No games in this split' + (REEF.reefWindow === 'h2h' ? ' vs ' + esc(p.opponent) : '') + '.</td></tr>';
  games.forEach(g => {
    const res = String(g.result || '').toUpperCase();
    const h2hOuts = (g.opp === p.opponent) ? notableOutsForGame(p, g) : [];
    body += '<tr' + (h2hOuts.length ? ' class="reef-h2h-inj"' : '') + '><td class="l reef-c1">' + esc(String(g.date || '').slice(5).replace('-', '/').replace(/^0/, '').replace(/\/0/, '/')) + '<small class="reef-yr">\'' + String(g.date || '').slice(2, 4) + '</small></td>' +
      '<td class="l reef-c2">' + (g.home ? 'vs ' : '@ ') + esc(g.opp) + (h2hOuts.length ? '<small class="reef-h2h-out">Out: ' + esc(outsLabel(h2hOuts)) + '</small>' : '') + '</td>' +
      '<td class="' + (res === 'W' ? 'reef-w' : (res === 'L' ? 'reef-l' : '')) + '">' + esc(res || '—') + (res === 'T' ? '' : '') + '</td>' +
      cols.map(c => { const v = reefNflVal(g, c); return '<td class="' + reefCls(v, lines[c.f]) + '">' + (v === null ? '—' : reefFmt(v) + (c.pct ? '%' : '')) + '</td>'; }).join('') + '</tr>';
  });
  const stats = {};
  cols.forEach(c => { stats[c.f] = reefColStats(games.map(g => reefNflVal(g, c)), lines[c.f]); });
  const avgRow = '<tr class="reef-sum reef-avg"><td class="l reef-c1" colspan="2">AVG</td><td>' + games.length + ' GP</td>' +
    cols.map(c => { const a = stats[c.f].avg; return '<td class="' + reefCls(a, lines[c.f]) + '">' + (a === null ? '—' : a.toFixed(1) + (c.pct ? '%' : '')) + '</td>'; }).join('') + '</tr>';
  const hrRow = '<tr class="reef-sum reef-hr"><td class="l reef-c1" colspan="2">HIT RATE</td><td><small>Over</small></td>' +
    cols.map(c => { const st = stats[c.f]; if(lines[c.f] === null || st.pct === null) return '<td class="reef-na">—</td>';
      return '<td><span class="reef-hr-pill ' + reefHrCls(st.pct) + '"><b>' + st.pct + '%</b><small>' + st.hits + '/' + st.dec + '</small></span></td>'; }).join('') + '</tr>';
  const blRow = '<tr class="reef-sum reef-bl"><td class="l reef-c1" colspan="2">BEST LINES</td><td><small>O / U</small></td>' +
    cols.map(c => { if(lines[c.f] === null || !c.mk) return '<td class="reef-na">—</td>';
      const mk = c.mk;
      return '<td class="reef-bl-cell" data-market="' + esc(mk.prop_type) + '" data-mline="' + lines[c.f] + '" title="Show ' + esc(mk.label || mk.prop_type) + ' on the chart"><b>' + lines[c.f] + '</b><small><span class="o">' + fmtOdds(mk.over && mk.over.price) + '</span> / <span class="u">' + fmtOdds(mk.under && mk.under.price) + '</span></small></td>'; }).join('') + '</tr>';
  return '<div class="reef-scroll"><table class="reef-tbl"><thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + avgRow + hrRow + blRow + '</tfoot></table></div>';
}
function renderReefNflDefense(p, games){
  const opp = p.opponent;
  const pos = posGroup(p.position);
  const rm = DATA.roleMatchups && DATA.roleMatchups[opp];
  const def = DATA.defense && DATA.defense[opp];
  const role = reefRoleKey(p);
  const props = reefPropsOf(p);
  const logo = (DATA.teamLogos[opp] && DATA.teamLogos[opp].logo) ? '<img src="' + esc(DATA.teamLogos[opp].logo) + '" alt="' + esc(opp) + '">' : '';
  const fpa = (def && def.fantasyPointsAllowed && def.fantasyPointsAllowed[pos]) || (rm && rm.fpaRanks && rm.fpaRanks[pos]) || null;
  const title = esc(role) + 's vs ' + esc(opp) + ' Defense';
  if(!rm){
    return '<div class="reef-card reef-def reef-dlog"><div class="reef-card-head"><div class="reef-card-title">' + logo + '<span>' + title + '</span></div></div>' +
      '<div class="reef-empty-box">Role matchup data for ' + esc(opp) + ' is not posted yet.</div>' +
      (fpa ? '<div class="reef-note">FPPG allowed vs ' + esc(pos) + ': ' + esc(fpa.display) + ' · <span class="nfl-rk-badge ' + fpaRkClass(fpa.rank) + '">#' + fpa.rank + '</span></div>' : '') + '</div>';
  }
  const rec = (rm.receiving || []).find(r => r.role === role) || null;
  const rushRole = pos === 'QB' ? 'QB1' : role;
  const rush = (rm.rushing || []).find(r => r.role === rushRole) || null;
  const pass = (rm.passing || []).find(r => r.role === 'QB1') || null;
  const avgOf = (f, td) => { const st = reefColStats(games.map(g => reefNflVal(g, { f })), null); return st.avg; };
  const lineOf = keys => { for(const k of keys){ if(props[k] && props[k].line !== null && props[k].line !== undefined) return { line: Number(props[k].line), mk: props[k] }; } return null; };
  const rows = [];
  const add = (lbl, allowed, opts) => rows.push(Object.assign({ lbl, allowed }, opts || {}));
  add('FPPG Allowed vs ' + pos, fpa ? fpa.value : null, { rank: fpa ? fpa.rank : null, season: true });
  if(pos === 'RB' || pos === 'QB'){
    if(rush){
      add('Rush Att / G', rush.rush_att_pg, { f: 'player_rush_attempts', m: ['player_rush_attempts'] });
      add('Rush Yds / G', rush.rush_yds_pg, { f: 'player_rush_yds', m: ['player_rush_yds'] });
      add('Yards / Carry', rush.ypc);
      add('Rush TDs Allowed', rush.rush_tds_total, { season: true });
    }
  }
  if(pos === 'QB'){
    if(pass){
      add('Completions / G', pass.comp_pg, { f: 'player_pass_completions', m: ['player_pass_completions'] });
      add('Pass Att / G', pass.att_pg, { f: 'player_pass_attempts', m: ['player_pass_attempts'] });
      add('Pass Yds / G', pass.pass_yds_pg, { f: 'player_pass_yds', m: ['player_pass_yds'] });
      add('Pass TDs Allowed', pass.pass_tds_total, { season: true });
      add('INTs Forced', pass.ints_total, { season: true });
    }
  } else {
    if(rec){
      add('Targets / G', rec.targets_pg, { f: 'player_targets' });
      add('Receptions / G', rec.rec_pg, { f: 'player_receptions', m: ['player_receptions'] });
      add('Rec Yds / G', rec.rec_yds_pg, { f: 'player_reception_yds', m: ['player_reception_yds'] });
      add('Rec TDs Allowed', rec.rec_tds_total, { season: true });
    }
    if(pos !== 'RB' && rec) add('Role FPPG', rec.fp_pg);
  }
  if(pos === 'RB' && rush) add('Role FPPG', rush.fp_pg);
  let body = '';
  rows.forEach(r => {
    const li = r.m ? lineOf(r.m) : null;
    const line = li ? li.line : null;
    const avg = r.f ? avgOf(r.f) : null;
    const al = reefNum(r.allowed);
    body += '<tr><td class="l reef-stat">' + esc(r.lbl) + (r.season && !/FPPG/.test(r.lbl) ? ' <small class="reef-tag">season</small>' : '') + '</td>' +
      '<td>' + (line !== null ? '<b>' + line + '</b>' : '<span class="reef-na">—</span>') + '</td>' +
      '<td class="' + (avg !== null ? reefCls(avg, line) : '') + '">' + (r.f ? (avg !== null ? avg.toFixed(1) : '—') : '<span class="reef-na">—</span>') + '</td>' +
      '<td class="' + (al !== null && line !== null && !r.season ? reefCls(al, line) : '') + '">' + (al !== null ? (Math.abs(al) >= 100 ? al.toFixed(0) : al.toFixed(al % 1 === 0 && /TDs|INTs/.test(r.lbl) ? 0 : (r.lbl === 'Yards / Carry' ? 2 : 1))) : '—') + '</td>' +
      '<td>' + (r.rank ? '<span class="nfl-rk-badge ' + fpaRkClass(r.rank) + '">#' + r.rank + '</span>' : '<span class="reef-na">—</span>') + '</td></tr>';
  });
  const gp = (rec && rec.games) || (rush && rush.games) || null;
  return '<div class="reef-card reef-def reef-dlog">' +
    '<div class="reef-card-head"><div class="reef-card-title">' + logo + '<span>' + title + '</span>' + (fpa ? '<span class="nfl-rk-badge ' + fpaRkClass(fpa.rank) + '">vs ' + esc(pos) + ' #' + fpa.rank + '</span>' : '') + '</div></div>' +
    '<div class="reef-def-wrap"><table class="reef-tbl reef-def-tbl"><thead><tr><th class="l">STAT</th><th>LINE</th><th>AVG<br><small>' + esc(reefWinLabel(p)) + '</small></th><th>ALLOWED<br><small>' + esc(role) + 's</small></th><th>RANK</th></tr></thead><tbody>' + body + '</tbody></table></div>' +
    '<div class="reef-note">StatRankings Role Matchups' + (gp ? ' · ' + gp + ' games' : '') + ' · FPPG rank: #32 = most allowed (softest) · #1 = toughest · AVG follows the Reef log filters</div></div>';
}
/* ===================== ZS30: REEF RIGHT CARD - opposing-role defense game log (ESPN public box scores) ===================== */
const RDEF = { slug: null, view: 'log', win: 'l10', loc: 'all' };
let RDEF_DATA = null, RDEF_LOADING = false, RDEF_ERR = null;
function rdefSync(slug){ if(RDEF.slug !== slug){ RDEF.slug = slug; RDEF.view = 'log'; RDEF.win = 'l10'; RDEF.loc = 'all'; } }
function loadReefDef(){
  if(RDEF_DATA || RDEF_LOADING || RDEF_ERR) return;
  RDEF_LOADING = true;
  fetch('nfl_reef_def.json?t=' + Math.floor(Date.now() / 60000))
    .then(r => { if(!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(d => { RDEF_DATA = d; })
    .catch(err => { RDEF_ERR = String(err && err.message || err); })
    .finally(() => { RDEF_LOADING = false; if(DATA) render(); });
}
// Role shown on the defense card follows the player's depth-chart role (WR3 -> WR2, TE2 -> TE1, QB1 -> QB).
function rdefRoleKey(p){
  const r = reefRoleKey(p);
  if(r === 'QB1') return 'QB';
  if(r === 'WR3') return 'WR2';
  if(r === 'TE2') return 'TE1';
  return r;
}
function rdefRows(p){
  const t = RDEF_DATA && RDEF_DATA.teams && RDEF_DATA.teams[p.opponent];
  let rows = (t && t[rdefRoleKey(p)]) ? t[rdefRoleKey(p)].slice() : [];
  if(RDEF.loc === 'home') rows = rows.filter(r => r.h === 1);
  else if(RDEF.loc === 'away') rows = rows.filter(r => r.h !== 1);
  if(RDEF.win === 'season') return rows; // all stored 2026 regular-season games
  return rows.slice(0, RDEF.win === 'l5' ? 5 : 10);
}
function rdefLabel(){ return (RDEF.win === 'season' ? 'Season' : RDEF.win.toUpperCase()) + (RDEF.loc === 'all' ? '' : ' · ' + (RDEF.loc === 'home' ? 'Home' : 'Away')); }
const RDEF_NFL_FIELD = { td: 'td', player_rush_attempts: 'ra', player_rush_yds: 'ry', player_rush_longest: 'rl', player_targets: 'tgt',
  player_receptions: 'rec', player_reception_yds: 'rcy', player_reception_longest: 'rcl', player_pass_yds: 'py',
  player_pass_completions: 'cmp', player_pass_attempts: 'pat', player_pass_tds: 'ptd', player_pass_interceptions: 'int' };
function rdefCols(p){ return reefNflCols(p).filter(c => c.f !== 'snap_pct'); }
function rdefVal(r, c){ const k = RDEF_NFL_FIELD[c.f]; const v = k ? r[k] : null; return (v === null || v === undefined) ? null : Number(v); }
function rdefDate(d){ return String(d || '').slice(5).replace('-', '/').replace(/^0/, '').replace(/\/0/, '/'); }
function renderReefNflDefLog(p, rows){
  const cols = rdefCols(p);
  const props = reefPropsOf(p);
  const lines = {};
  cols.forEach(c => {
    lines[c.f] = null; c.mk = null;
    (c.m || []).forEach(mk => { if(lines[c.f] === null && props[mk] && props[mk].line !== null && props[mk].line !== undefined){ lines[c.f] = Number(props[mk].line); c.mk = props[mk]; } });
  });
  const head = '<tr><th class="l reef-c1">DATE</th><th class="l reef-c2">PLAYER</th><th>W/L</th>' +
    cols.map(c => '<th' + (lines[c.f] !== null ? ' class="reef-hasline" title="' + esc(p.name) + ' line ' + lines[c.f] + '"' : '') + '>' + c.lbl + (lines[c.f] !== null ? '<small>' + lines[c.f] + '</small>' : '') + '</th>').join('') + '</tr>';
  let body = '';
  if(!rows.length) body = '<tr><td class="reef-empty" colspan="' + (cols.length + 3) + '">No games in this split.</td></tr>';
  rows.forEach(r => {
    const w = r.w;
    body += '<tr><td class="l reef-c1">' + esc(rdefDate(r.d)) + '<small class="reef-yr">\'' + String(r.d || '').slice(2, 4) + '</small></td>' +
      '<td class="l reef-c2 reef-pl" title="' + esc(r.p + ' (' + r.opp + ')') + (r.wk ? ' · Week ' + r.wk : '') + '"><b>' + esc(r.p) + '</b> <small>' + esc(r.opp) + '</small></td>' +
      '<td class="' + (w === 1 ? 'reef-w' : (w === 0 ? 'reef-l' : '')) + '">' + (w === 1 ? 'W' : (w === 0 ? 'L' : 'T')) + '</td>' +
      cols.map(c => { const v = rdefVal(r, c); return '<td class="' + reefCls(v, lines[c.f]) + '">' + (v === null ? '—' : reefFmt(v)) + '</td>'; }).join('') + '</tr>';
  });
  const stats = {};
  cols.forEach(c => { stats[c.f] = reefColStats(rows.map(r => rdefVal(r, c)), lines[c.f]); });
  const avgRow = '<tr class="reef-sum reef-avg"><td class="l reef-c1" colspan="2">AVG</td><td>' + rows.length + ' GP</td>' +
    cols.map(c => { const a = stats[c.f].avg; return '<td class="' + reefCls(a, lines[c.f]) + '">' + (a === null ? '—' : a.toFixed(1)) + '</td>'; }).join('') + '</tr>';
  const hrRow = '<tr class="reef-sum reef-hr"><td class="l reef-c1" colspan="2">HIT RATE</td><td><small>Over</small></td>' +
    cols.map(c => { const st = stats[c.f]; if(lines[c.f] === null || st.pct === null) return '<td class="reef-na">—</td>';
      return '<td><span class="reef-hr-pill ' + reefHrCls(st.pct) + '"><b>' + st.pct + '%</b><small>' + st.hits + '/' + st.dec + '</small></span></td>'; }).join('') + '</tr>';
  const blRow = '<tr class="reef-sum reef-bl"><td class="l reef-c1" colspan="2">BEST LINES</td><td><small>O / U</small></td>' +
    cols.map(c => { if(lines[c.f] === null || !c.mk) return '<td class="reef-na">—</td>';
      const mk = c.mk;
      return '<td class="reef-bl-cell" data-market="' + esc(mk.prop_type) + '" data-mline="' + lines[c.f] + '" title="Show ' + esc(mk.label || mk.prop_type) + ' on the chart"><b>' + lines[c.f] + '</b><small><span class="o">' + fmtOdds(mk.over && mk.over.price) + '</span> / <span class="u">' + fmtOdds(mk.under && mk.under.price) + '</span></small></td>'; }).join('') + '</tr>';
  return '<div class="reef-scroll" data-reef-scroll="def"><table class="reef-tbl"><thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + avgRow + hrRow + blRow + '</tfoot></table></div>';
}
function renderReefNflRight(p, games){
  rdefSync(p.slug);
  loadReefDef();
  const opp = p.opponent;
  const role = rdefRoleKey(p);
  const logo = (DATA.teamLogos[opp] && DATA.teamLogos[opp].logo) ? '<img src="' + esc(DATA.teamLogos[opp].logo) + '" alt="' + esc(opp) + '">' : '';
  const title = '<div class="reef-card-title">' + logo + '<span>' + esc(role) + 's vs ' + esc(opp) + ' Defense</span></div>';
  const toggle = '<div class="reef-pills reef-view" role="group" aria-label="Defense card view">' +
    [['log','Game Log'],['ranks','Ranks']].map(([k,l]) => '<button type="button" data-rdef-view="' + k + '" class="' + (RDEF.view === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>';
  if(RDEF.view === 'ranks'){
    return renderReefNflDefense(p, games).replace(/<div class="reef-card-head">([\s\S]*?)<\/div>/, '<div class="reef-card-head">$1' + toggle + '</div>');
  }
  let inner;
  if(RDEF_ERR) inner = '<div class="reef-empty-box">Defense game log could not be loaded. Flip to Ranks for the StatRankings view.</div>';
  else if(!RDEF_DATA) inner = '<div class="reef-empty-box">Loading ' + esc(role) + 's vs ' + esc(opp) + ' game log…</div>';
  else {
    const rows = rdefRows(p);
    const filters = '<div class="reef-filters reef-dfilters">' +
      '<div class="reef-pills" role="group" aria-label="Defense log window">' + [['l5','L5'],['l10','L10'],['season','Season']].map(([k,l]) => '<button type="button" data-rdef-win="' + k + '" class="' + (RDEF.win === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
      '<div class="reef-pills" role="group" aria-label="Defense home or away">' + [['all','All'],['home','Home'],['away','Away']].map(([k,l]) => '<button type="button" data-rdef-loc="' + k + '" class="' + (RDEF.loc === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
      '</div>';
    inner = '<div class="reef-dbar"><small>' + rows.length + ' game' + (rows.length === 1 ? '' : 's') + ' · ' + esc(rdefLabel()) + ' · opposing ' + esc(role) + 's</small>' + filters + '</div>' +
      renderReefNflDefLog(p, rows) +
      '<div class="reef-note">ESPN box scores · opposing ' + esc(role) + ' in each game · W/L = that player\'s team result · Home/Away = ' + esc(opp) + ' home/away · green/red vs ' + esc(p.name) + '\'s lines · HIT RATE = share of opposing ' + esc(role) + 's who cleared his line</div>';
  }
  return '<div class="reef-card reef-def reef-dlog"><div class="reef-card-head">' + title + toggle + '</div>' + inner + '</div>';
}

function renderReefNfl(p){
  reefSync(p.slug);
  const games = reefNflGames(p);
  const reefBase = (() => {
    let gs = (p.games || []).slice();
    if(REEF.reefLoc === 'home') gs = gs.filter(g => g.home);
    else if(REEF.reefLoc === 'away') gs = gs.filter(g => !g.home);
    return gs;
  })();
  const filters = '<div class="reef-filters">' +
    '<div class="reef-pills" role="group" aria-label="Reef log window">' + [['l5','L5'],['l10','L10'],['season','Season'],['h2h','H2H']].map(([k,l]) => '<button type="button" data-reef-win="' + k + '" class="' + (REEF.reefWindow === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
    '<div class="reef-pills" role="group" aria-label="Reef home or away">' + [['all','All'],['home','Home'],['away','Away']].map(([k,l]) => '<button type="button" data-reef-loc="' + k + '" class="' + (REEF.reefLoc === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
    '</div>';
  const left = '<div class="reef-card reef-log">' +
    '<div class="reef-card-head"><div class="reef-card-title"><span>Player Reef Log</span><small>' + esc(p.name) + ' · ' + esc(p.position) + ' · ' + games.length + ' game' + (games.length === 1 ? '' : 's') + ' · ' + esc(reefWinLabel(p)) + '</small></div>' + filters + '</div>' +
    renderSplitControls(p, reefBase, 'reef', games.length) +
    renderReefNflLog(p, games) +
    '<div class="reef-legend"><span><i class="reef-over"></i>Over line</span><span><i class="reef-under"></i>Under line</span><span><i class="reef-push"></i>Push</span><span>Tap a Best Lines cell to load that prop</span></div></div>';
  return '<section class="reef" id="nfl-reef" aria-label="The Reef">' +
    '<div class="reef-head"><div class="reef-title"><svg class="reef-fin" viewBox="0 0 40 32" aria-hidden="true"><path d="M3 29 C9 20 13 6 22 2 C20 12 24 18 31 22 C34 24 36 26 37 29 Z" fill="currentColor"></path><path d="M14 29 C18 25 24 24 31 26 C27 28 22 29 14 29 Z" fill="currentColor" opacity=".55"></path></svg>' +
    '<h3>The Reef</h3><span class="reef-sub">Shark log &amp; matchup waters · StatRankings + ESPN box scores</span></div></div>' +
    '<div class="reef-grid">' + left + renderReefNflRight(p, games) + '</div></section>';
}

function renderPlayerView(){
  const p = DATA.players[ST.slug] || Object.values(DATA.players)[0];
  const pProps = DATA.props.filter(x => x.slug === p.slug);
  const curProp = pProps.find(x => x.prop_type === ST.market) || pProps[0] || { prop_type: ST.market, label: shortLabel(ST.market), line: 0.5, proj: null, edge: null, edge_side: 'o', over: null, under: null };
  const line = ST.line !== null ? ST.line : (curProp.line !== null ? curProp.line : 0.5);
  const side = ST.pSide;

  const allGamesRaw = p.games || [];
  const locBase = ST.locFilter === 'home' ? allGamesRaw.filter(g => g.home) : (ST.locFilter === 'away' ? allGamesRaw.filter(g => !g.home) : allGamesRaw);
  const ptBase = ST.ptOnly ? locBase.filter(g => g.pt === true) : locBase;
  let locGames = applyMateFilter(ptBase, p);
  if(ST.similarOnly){
    const simLogs = nflSimilarChartGames(p);
    const keys = new Set(simLogs.map(g => g.date + '|' + g.opp));
    locGames = locGames.filter(g => keys.has(g.date + '|' + g.opp));
  }
  const g26 = locGames.filter(g => g.season === 2026);
  const g25 = locGames.filter(g => g.season === 2025);
  const gH2H = locGames.filter(g => g.opp === p.opponent);
  const sliceMap = {
    l5:  locGames.slice(0, 5),
    l10: locGames.slice(0, 10),
    s26: g26,
    s25: g25,
    h2h: gH2H,
    all: locGames,
  };
  const chartGames = ST.similarOnly ? locGames : (sliceMap[ST.range] || locGames.slice(0, 10));
  let chartStats = calcSlice(chartGames, ST.market, line, side);
  if(!ST.similarOnly && chartStats.avg === null && curProp && curProp.rates && ['l5','l10','s26','s25','h2h'].includes(ST.range)){
    const st = curProp.rates[ST.range];
    if(st && st.avg !== null && st.avg !== undefined) chartStats = { hits: st.hits, total: st.total, pct: st.pct, avg: st.avg };
  }

  const shark = calcSharkScore(Object.assign({}, curProp, { slug: p.slug, position: p.position, opponent: p.opponent, line }), side);
  const def = DATA.defense[p.opponent];
  const fpa = def && def.fantasyPointsAllowed ? def.fantasyPointsAllowed[posGroup(p.position)] : null;
  const shareLabel = p.position === 'QB' ? 'CPOE' : (p.position === 'RB' ? 'Touch Share' : 'Target Share');
  const shareVal = p.position === 'QB'
    ? ((p.usage && p.usage.cpoe && p.usage.cpoe.display) || '—')
    : (p.position === 'RB'
        ? ((p.usage && p.usage.touch_share && p.usage.touch_share.display) || (p.usage && p.usage.snap_rate && p.usage.snap_rate.display) || '—')
        : ((p.usage && p.usage.target_share && p.usage.target_share.display) || '—'));
  const PG = (isMultiSlate() && ((p.game_id && slateGames().find(g => g.id === p.game_id)) || gameOfTeam(p.team))) || DATA.game;
  const teamImp = PG.implied && PG.implied[p.team] ? PG.implied[p.team].points : '—';

  // Left player rail
  const railPlayers = Object.values(DATA.players)
    .filter(x => ['QB','RB','WR','TE'].includes(x.position) && (x.games.length > 0 || DATA.props.some(pr => pr.slug === x.slug)))
    .filter(x => !isMultiSlate() || !x.game_id || !p.game_id || x.game_id === p.game_id)
    .sort((a,b) => DATA.props.filter(x => x.slug === b.slug).length - DATA.props.filter(x => x.slug === a.slug).length);
  const awayT = gameAway(), homeT = gameHome();
  const railHtml = '<div class="nfl-rail">' +
    '<div class="nfl-rail-sep">' + esc(awayT) + '</div>' +
    railPlayers.filter(x => x.team === awayT).map(rp => '<button class="nfl-rail-btn ' + (rp.slug === p.slug ? 'on' : '') + '" data-rail="' + esc(rp.slug) + '" title="' + esc(rp.name + ' (' + rp.depthRole + ')') + '">' +
      avatarHtml(rp.headshot, rp.name) + '<span>' + esc(railLast(rp.name)) + '</span></button>').join('') +
    '<div class="nfl-rail-sep">' + esc(homeT) + '</div>' +
    railPlayers.filter(x => x.team === homeT).map(rp => '<button class="nfl-rail-btn ' + (rp.slug === p.slug ? 'on' : '') + '" data-rail="' + esc(rp.slug) + '" title="' + esc(rp.name + ' (' + rp.depthRole + ')') + '">' +
      avatarHtml(rp.headshot, rp.name) + '<span>' + esc(railLast(rp.name)) + '</span></button>').join('') +
  '</div>';

  // Market Switcher Pills
  const pillsHtml = pProps.map(pr => {
    const el = pr.line !== null ? pr.line : 0.5;
    let s10 = calcSlice(allGamesRaw.slice(0, 10), pr.prop_type, el, side);
    if(s10.pct === null && pr.rates && pr.rates.l10 && pr.rates.l10.pct !== null && pr.rates.l10.pct !== undefined) s10 = pr.rates.l10;
    const pctStr = s10.pct !== null ? Math.round(s10.pct) + '%' : '—';
    return '<button class="nfl-spill ' + (pr.prop_type === ST.market ? 'on' : '') + '" data-market="' + esc(pr.prop_type) + '" data-mline="' + el + '">' +
      '<span>' + esc(shortLabel(pr.prop_type)) + '</span>' +
      '<span class="pct ' + hrClass(s10.pct) + '">' + pctStr + '</span>' +
    '</button>';
  }).join('');

  // Hit-Rate Summary Split Strip
  const ranges = [
    ['l5',  'L5', sliceMap.l5],
    ['l10', 'L10', sliceMap.l10],
    ['s26', "'26 Szn", sliceMap.s26],
    ['s25', "'25 Szn", sliceMap.s25],
    ['h2h', 'H2H vs ' + p.opponent, sliceMap.h2h],
    ['all', 'All 24–26', sliceMap.all],
  ];
  const stripHtml = '<div class="nfl-hr-strip zs-tabs">' +
    ranges.map(([k, lbl, gs]) => {
      const sl = calcSlice(gs, ST.market, line, side);
      return '<button class="nfl-split-card ' + (ST.range === k ? 'on' : '') + '" data-range="' + k + '">' +
        '<div class="slbl">' + esc(lbl) + '</div>' +
        '<div class="sfrac">' + (sl.missing ? '—' : (sl.hits + '/' + sl.total)) + '</div>' +
        '<div class="spct ' + hrClass(sl.pct) + '">' + (sl.pct !== null ? Math.round(sl.pct) + '%' : '—') + '</div>' +
        '<div class="savg">' + (sl.avg !== null ? 'Avg ' + fmt1(sl.avg) : '—') + '</div>' +
      '</button>';
    }).join('') +
  '</div>';

  // Alt Lines
  const baseLine = curProp.line !== null ? curProp.line : 0.5;
  const step = (ST.market.includes('yds') || ST.market.includes('longest')) ? 5 : 1;
  const alts = [-2, -1, 0, 1, 2].map(i => Math.round((baseLine + i * step) * 2) / 2).filter(v => v >= 0.5);
  const altHtml = '<div class="nfl-alt-row"><span class="nfl-alt-lbl">Alt Lines</span>' +
    alts.map(al => {
      const sl = calcSlice(locGames.slice(0, 10), ST.market, al, side);
      return '<button class="nfl-alt-pill ' + (Math.abs(al - line) < 0.01 ? 'on' : '') + '" data-alt="' + al + '">' +
        (side === 'u' ? 'u' : 'o') + al + ' <span style="color:var(--zs-faint)">L10 ' + (sl.pct !== null ? Math.round(sl.pct) + '%' : '—') + '</span>' +
      '</button>';
    }).join('') +
  '</div>';

  const oPrice = curProp.over ? fmtOdds(curProp.over.price) : '—';
  const oBook = curProp.over && curProp.over.book ? curProp.over.book.slice(0, 8) : '';
  const uPrice = curProp.under ? fmtOdds(curProp.under.price) : '—';
  const uBook = curProp.under && curProp.under.book ? curProp.under.book.slice(0, 8) : '';

  const mainHtml = '<div class="nfl-main-card" id="nfl-export-card">' +
    '<div class="nfl-phead">' +
      '<div class="nfl-phead-l">' +
        '<button class="nfl-back-btn" data-zs-ov-close="1">← Props</button>' +
        avatarHtml(p.headshot, p.name, 'nfl-phead-ava') +
        '<div>' +
          '<div class="nfl-phead-name">' + esc(p.name) + ' <span class="nfl-role-tag">' + esc(p.depthRole || p.position) + '</span>' + (p.jersey ? '<span style="font-size:13px;color:var(--zs-faint);font-family:var(--zs-font-num)">#' + esc(p.jersey) + '</span>' : '') + '</div>' +
          '<div class="nfl-phead-sub">' + esc(p.team) + ' vs ' + esc(p.opponent) + ' · Implied ' + teamImp + ' · ' + esc(PG.kickoff_display) + ' · O/U ' + PG.total.value + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="nfl-phead-actions no-capture">' +
        '<button class="nfl-act-btn primary" id="nfl-copy-btn">Copy Image</button>' +
        '<button class="nfl-act-btn" id="nfl-share-btn">Share Link</button>' +
      '</div>' +
    '</div>' +

    '<div class="zs-kpi3">' +
      '<div class="zs-kpi"><div class="zs-kpi-k">Shark Edge</div><div class="zs-kpi-v" style="color:' + gaugeColor(shark) + '"><span data-count="' + shark + '">' + shark + '</span></div>' +
        '<div class="zs-meter"><i data-fill="' + shark + '" style="width:' + shark + '%"></i></div>' +
        '<div class="zs-kpi-s">' + (curProp.edge !== null && curProp.edge !== undefined ? 'SR Edge ' + fmt1(curProp.edge) + '% (' + (curProp.edge_side === 'u' ? 'U' : 'O') + ')' : 'Composite score') + '</div></div>' +
      '<div class="zs-kpi"><div class="zs-kpi-k">' + esc(({l5:'L5', l10:'L10', s26:"'26 Season", s25:"'25 Season", h2h:'H2H', all:'All'})[ST.range] || ST.range) + (ST.ptOnly ? ' ' + PT_MOON + ' Primetime' : '') + ' Hit Rate</div>' +
        '<div class="zs-kpi-v ' + hrClass(chartStats.pct) + '">' + (chartStats.pct !== null ? '<span data-count="' + Math.round(chartStats.pct) + '" data-suffix="%">' + Math.round(chartStats.pct) + '%</span>' : '—') + '</div>' +
        '<div class="zs-meter"><i data-fill="' + (chartStats.pct !== null ? Math.round(chartStats.pct) : 0) + '" style="width:' + (chartStats.pct !== null ? Math.round(chartStats.pct) : 0) + '%"></i></div>' +
        '<div class="zs-kpi-s">' + (chartStats.missing ? 'No game-level results' : (chartStats.hits + '/' + chartStats.total + ' games')) + ' · ' + (side === 'u' ? 'Under' : 'Over') + ' ' + line + '</div></div>' +
      '<div class="zs-kpi"><div class="zs-kpi-k">Graph Avg</div><div class="zs-kpi-v" style="color:var(--zs-accent)">' + (chartStats.avg !== null ? '<span data-count="' + fmt1(chartStats.avg) + '" data-dec="1">' + fmt1(chartStats.avg) + '</span>' : '—') + '</div>' +
        '<div class="zs-meter cyan"><i data-fill="' + (chartStats.avg !== null ? Math.max(0, Math.min(100, chartStats.avg / Math.max(line * 1.5, 1) * 100)) : 0).toFixed(0) + '" style="width:' + (chartStats.avg !== null ? Math.max(0, Math.min(100, chartStats.avg / Math.max(line * 1.5, 1) * 100)) : 0).toFixed(0) + '%"></i></div>' +
        '<div class="zs-kpi-s">' + (chartStats.avg !== null ? ((chartStats.avg - line >= 0 ? '+' : '') + (chartStats.avg - line).toFixed(1) + ' vs line ' + line) : '—') + ' · ' + esc(shareLabel) + ' ' + esc(shareVal) + '</div></div>' +
    '</div>' +
    renderNflGradeBreakdown(p, curProp) +

    (function(){
      const inj = (PG.injuries && PG.injuries[p.team]) || [];
      const list = inj.filter(x => x.designation === 'Out' || x.designation === 'Questionable' || x.designation === 'Doubtful');
      if(!list.length) return '';
      return '<div class="zs-inj-line"><b>' + esc(p.team) + ' injury report</b> <span class="zs-inj-asof">' + injAsOfLabel(PG.injuries) + '</span> ' +
        list.map(x => '<span class="nfl-inj-chip"><span class="nfl-inj-st ' + (x.designation === 'Out' ? 'out' : 'q') + '">' + esc(x.designation === 'Out' ? 'OUT' : (x.designation === 'Doubtful' ? 'D' : 'Q')) + '</span><b>' + esc(x.name) + '</b> <span style="color:var(--zs-dim)">' + esc(x.position || '') + (x.injury ? ' · ' + esc(x.injury) : '') + '</span></span>').join('') + '</div>';
    })() +
    '<div class="nfl-stat-pills">' + pillsHtml + '</div>' +

    '<div class="nfl-line-bar">' +
      '<div class="nfl-line-left">' +
        '<div class="nfl-seg">' +
          '<button data-pside="o" class="' + (side === 'o' ? 'on-over' : '') + '">Over</button>' +
          '<button data-pside="u" class="' + (side === 'u' ? 'on-under' : '') + '">Under</button>' +
        '</div>' +
        '<div class="nfl-stepper">' +
          '<button data-ladj="-1" title="Decrease line">−</button>' +
          '<span class="val">' + line + '</span>' +
          '<button data-ladj="1" title="Increase line">+</button>' +
        '</div>' +
        '<span class="nfl-line-meta"><b>' + esc(shortLabel(ST.market)) + '</b>' + (curProp.proj !== null && curProp.proj !== undefined ? ' · Proj ' + fmt1(curProp.proj) : '') + '</span>' +
      '</div>' +
      '<div class="nfl-line-right">' +
        '<div class="nfl-seg">' +
          [['all','All'],['home','Home'],['away','Away']].map(([k, lbl]) => {
            const ap = ST.locFilter !== k && ((k === 'home' && p.home === true) || (k === 'away' && p.home === false));
            return '<button data-loc="' + k + '" class="' + (ST.locFilter === k ? 'on' : ap ? 'zs-applies' : '') + '"' + (ap ? ' title="' + esc(p.name) + ' is ' + (p.home ? 'home' : 'away') + ' this week — click to filter ' + lbl + ' games"' : '') + '>' + lbl + '</button>';
          }).join('') +
        '</div>' +
        (function(){
          const upPT = isPrimetimeGame(PG);
          const ap = upPT && !ST.ptOnly;
          return '<button type="button" class="nfl-pt-toggle' + (ST.ptOnly ? ' on' : ap ? ' zs-applies' : '') + '" data-pt="1" aria-pressed="' + ST.ptOnly + '" title="' + (ap ? 'This week\'s game is Primetime — click to filter' : 'Show primetime games only (kickoff 7:00 PM ET or later), combined with All / Home / Away') + '">' + PT_MOON + ' Primetime</button>';
        })() +
        (function(){
          const n = nflSimilarChartGames(p).length;
          if(!n) return '';
          return '<button type="button" class="nfl-pt-toggle nfl-sim-toggle' + (ST.similarOnly ? ' on' : '') + '" data-similar="1" aria-pressed="' + ST.similarOnly + '" title="Show only similar-matchup games on this chart">Similar (' + n + ')</button>';
        })() +
        '<span class="nfl-odds-pill">O ' + oPrice + (oBook ? ' <span class="bk">' + esc(oBook) + '</span>' : '') + '</span>' +
        '<span class="nfl-odds-pill">U ' + uPrice + (uBook ? ' <span class="bk">' + esc(uBook) + '</span>' : '') + '</span>' +
      '</div>' +
    '</div>' +
    renderSplitControls(p, ptBase, 'profile', locGames.length) +

    renderBarChart(chartGames, ST.market, line, side, p.opponent, p.position) +
    stripHtml +
    altHtml +
  '</div>';

  return '<div class="nfl-player-wrap">' + railHtml + mainHtml + renderSidePanel(p) + '</div>' + (['QB','RB','WR','TE'].includes(p.position) ? renderReefNfl(p) : '');
}

/* ==================== 3. TOUCHDOWNS TAB ==================== */
function renderTouchdowns(){
  const renderDefCard = (defTeam, oppName) => {
    const d = DATA.defense[defTeam];
    const fpa = d.fantasyPointsAllowed;
    const rz = d.redZoneDefense;
    const tLogo = DATA.teamLogos[defTeam] ? DATA.teamLogos[defTeam].logo : '';
    const rows = [
      { label: 'vs WR', rk: fpa.WR.rank },
      { label: 'vs TE', rk: fpa.TE.rank },
      { label: 'vs RB', rk: fpa.RB.rank },
      { label: 'vs QB', rk: fpa.QB.rank },
    ];
    const sorted = rows.slice().sort((a,b) => b.rk - a.rk);
    return '<div class="nfl-card">' +
      '<div class="nfl-card-head">' +
        '<div class="nfl-card-title"><img src="' + esc(tLogo) + '" style="width:20px;height:20px" alt="' + esc(defTeam) + '">' + esc(teamNick(defTeam)) + ' Defense <small>faces ' + esc(oppName) + '</small></div>' +
        '<span class="nfl-rk-badge ' + fpaRkClass(rz.rz_td_pct.rank) + '">RZ TD% ' + esc(rz.rz_td_pct.display) + ' (#' + rz.rz_td_pct.rank + ')</span>' +
      '</div>' +
      rows.map(r => {
        const delta = (r.rk - 16.5) / 15.5;
        const pct = Math.min(48, Math.abs(delta) * 48);
        const left = delta >= 0 ? 50 : (50 - pct);
        const col = delta >= 0.25 ? '#22c55e' : delta <= -0.25 ? '#ef4444' : '#f59e0b';
        return '<div class="nfl-div-row">' +
          '<b>' + r.label + '</b>' +
          '<div class="nfl-div-track"><div class="nfl-div-mid"></div><div class="nfl-div-bar" style="left:' + left.toFixed(1) + '%;width:' + pct.toFixed(1) + '%;background:' + col + '"></div></div>' +
          '<div style="text-align:right"><span class="nfl-rk-badge ' + fpaRkClass(r.rk) + '">#' + r.rk + '</span></div>' +
        '</div>';
      }).join('') +
      '<div style="font-size:11px;color:var(--zs-dim);margin-top:8px;padding-top:8px;border-top:1px solid var(--zs-bdr)">' +
        'Leakiest <b style="color:var(--zs-green-hi)">' + sorted[0].label + ' (#' + sorted[0].rk + ')</b> · Toughest <b style="color:var(--zs-red-hi)">' + sorted[3].label + ' (#' + sorted[3].rk + ')</b> · RZ TDs: <b>' + rz.rz_rush_tds.display + ' Rush</b> / <b>' + rz.rz_pass_tds.display + ' Pass</b>' +
      '</div></div>';
  };

  const tdPrice = m => { if(!m) return null; const v = (m.price !== undefined && m.price !== null) ? m.price : (m.over ? m.over.price : null); return (v === null || v === undefined || isNaN(v)) ? null : Number(v); };
  const tdBook = m => { if(!m) return ''; return m.book || (m.over && m.over.book) || ''; };
  const list = DATA.touchdowns.players.filter(td => {
    if(ST.tdPos !== 'ALL' && td.position !== ST.tdPos) return false;
    if(ST.tdTeam !== 'ALL' && td.team !== ST.tdTeam) return false;
    const mk = td.markets[ST.tdMarket];
    if(!mk) return false;
    if(ST.tdQ){
      const q = ST.tdQ.toLowerCase().trim();
      const hay = (td.name + ' ' + td.team + ' ' + teamNick(td.team) + ' ' + teamFull(td.team)).toLowerCase();
      if(q && !hay.includes(q)) return false;
    }
    if(ST.tdL10Min !== 'ALL'){
      if(!td.l10_total) return false;
      if(100 * td.l10_td_games / td.l10_total < Number(ST.tdL10Min) - 0.001) return false;
    }
    if(ST.tdHasOdds && tdPrice(mk) === null) return false;
    return true;
  });

  // ---- Sorting (ZS-45) ----
  const TD_SORTS = [['player','Player'],['odds','Odds'],['proj','SR Proj'],['edge','SR Edge'],['tds','2026 TDs'],['szn','Season Rate'],['l10','L10'],['l5','L5'],['h2h','H2H'],['rz','Red Zone Volume'],['opp','Opp Matchup']];
  const nn = v => (v === null || v === undefined || (typeof v === 'number' && !isFinite(v))) ? null : v;
  const tdVal = (td, key) => {
    const mk = td.markets[ST.tdMarket] || {};
    switch(key){
      case 'player': return td.name;
      case 'odds':   return tdPrice(mk);
      case 'proj':   return nn(mk.proj);
      case 'edge':   return nn(mk.edge);
      case 'tds':    return nn(td.tds_2026);
      case 'szn':    return td.games_2026 ? nn(td.td_rate_2026 !== null && td.td_rate_2026 !== undefined ? td.td_rate_2026 : 100 * td.games_with_td_2026 / td.games_2026) : null;
      case 'l10':    return td.l10_total ? 100 * td.l10_td_games / td.l10_total : null;
      case 'l5':     return td.l5_total ? 100 * td.l5_td_games / td.l5_total : null;
      case 'h2h':    return td.h2h_games ? nn(td.h2h_tds) : null;
      case 'rz':     return nn(td.rz_opps);
      case 'opp': {
        const def = DATA.defense[td.opponent];
        const fpa = def && def.fantasyPointsAllowed ? def.fantasyPointsAllowed[posGroup(td.position)] : null;
        return fpa ? nn(fpa.rank) : null;
      }
    }
    return null;
  };
  const tdTie = (a, b) => (b.l10_total ? b.l10_td_games / b.l10_total : -1) - (a.l10_total ? a.l10_td_games / a.l10_total : -1) || (b.tds_2026 || 0) - (a.tds_2026 || 0);
  if(ST.tdSort){
    const dir = ST.tdSortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      const va = tdVal(a, ST.tdSort), vb = tdVal(b, ST.tdSort);
      const am = va === null, bm = vb === null;
      if(am || bm){ if(am && bm) return tdTie(a, b); return am ? 1 : -1; } // blanks / dashes always at the bottom
      if(typeof va === 'string') return va.localeCompare(vb) * dir || tdTie(a, b);
      // hit-rate ties: break by games played in the sample, then TDs
      let c = (va - vb) * dir;
      if(!c && ST.tdSort === 'l10') c = ((a.l10_total || 0) - (b.l10_total || 0)) * dir * -1;
      return c || tdTie(a, b);
    });
  }

  const maxRz = Math.max(...list.map(x => x.rz_opps || 0), 1);
  const awayT = gameAway(), homeT = gameHome();

  let html = '<div class="nfl-td-def-grid">' +
    ((isMultiSlate() && !selectedGame()) ? scopeGames().flatMap(g => [renderDefCard(g.home, teamNick(g.away)), renderDefCard(g.away, teamNick(g.home))]) : [renderDefCard(homeT, teamNick(awayT)), renderDefCard(awayT, teamNick(homeT))]).join('') +
  '</div>';

  html += '<div class="nfl-controls nfl-td-controls">' +
    '<div class="nfl-seg">' +
      ['ALL','WR','TE','RB','QB'].map(pos => '<button data-td-pos="' + pos + '" class="' + (ST.tdPos === pos ? 'on' : '') + '">' + (pos === 'ALL' ? 'All Pos' : pos) + '</button>').join('') +
    '</div>' +
    '<div class="nfl-seg">' +
      [['ALL', teamButtons().all ? 'Both Teams' : 'All Teams']].concat(teamButtons().list.map(t => [t, teamButtons().all ? teamNick(t) : t])).map(([k,l]) => '<button data-td-team="' + k + '" class="' + (ST.tdTeam === k ? 'on' : '') + '">' + l + '</button>').join('') +
    '</div>' +
    '<div class="nfl-seg">' +
      [['player_anytime_td','Anytime TD'],['player_1st_td','1st TD'],['player_2plus_td','2+ TD'],['player_last_td','Last TD']].map(([k,l]) => '<button data-td-mkt="' + k + '" class="' + (ST.tdMarket === k ? 'on' : '') + '">' + l + '</button>').join('') +
    '</div>' +
    '<div class="nfl-search"><span class="ico">⌕</span><input id="nfl-td-q" type="text" placeholder="Search player or team..." value="' + esc(ST.tdQ) + '"></div>' +
    '<div class="nfl-hr-filters nfl-td-l10f" role="group" aria-label="Minimum L10 TD rate">' +
      [['ALL','Any L10'],['50','L10 ≥ 50%'],['60','L10 ≥ 60%'],['70','L10 ≥ 70%'],['80','L10 ≥ 80%']].map(([k,l]) => '<button type="button" class="nfl-chip-btn ' + (ST.tdL10Min === k ? 'on' : '') + '" data-td-l10="' + k + '">' + l + '</button>').join('') +
      '<button type="button" class="nfl-chip-btn ' + (ST.tdHasOdds ? 'on' : '') + '" data-td-odds="1" aria-pressed="' + ST.tdHasOdds + '">Has Odds</button>' +
    '</div>' +
    '<div class="nfl-sort-ctl nfl-td-sort-ctl">' +
      '<label for="nfl-td-sort-sel">Sort:</label>' +
      '<select id="nfl-td-sort-sel" class="nfl-sel" aria-label="Sort touchdowns by">' +
        '<option value=""' + (!ST.tdSort ? ' selected' : '') + '>Default</option>' +
        TD_SORTS.map(([k, l]) => '<option value="' + k + '"' + (ST.tdSort === k ? ' selected' : '') + '>' + l + '</option>').join('') +
      '</select>' +
      '<button type="button" class="nfl-sort-dir" id="nfl-td-sort-dir" title="Toggle ascending / descending" aria-label="Toggle sort direction">' + (ST.tdSortDir === 'desc' ? '▼ Desc' : '▲ Asc') + '</button>' +
    '</div>' +
    '<div class="nfl-count"><b>' + list.length + '</b> players' + (ST.tdSort ? ' · sorted by ' + esc((TD_SORTS.find(x => x[0] === ST.tdSort) || [0, ''])[1]) + ' ' + (ST.tdSortDir === 'desc' ? '▼' : '▲') : '') + '</div>' +
  '</div>';

  const tth = (key, lbl, cls) => {
    const active = ST.tdSort === key;
    const arrow = active ? ' <span class="nfl-sort-arrow on">' + (ST.tdSortDir === 'desc' ? '▼' : '▲') + '</span>' : ' <span class="nfl-sort-arrow idle">↕</span>';
    return '<th class="sortable ' + (cls || '') + (active ? ' sorted' : '') + '" data-td-sort="' + key + '" tabindex="0" role="button" aria-sort="' + (active ? (ST.tdSortDir === 'desc' ? 'descending' : 'ascending') : 'none') + '">' + lbl + arrow + '</th>';
  };
  html += '<div class="nfl-table-wrap"><table class="nfl-table nfl-td-table"><thead><tr>' +
    tth('player', 'Player') +
    tth('odds', 'Odds', 'c') +
    '<th class="r sortable' + ((ST.tdSort === 'proj' || ST.tdSort === 'edge') ? ' sorted' : '') + '" data-td-sort="proj" data-td-sort-alt="edge" tabindex="0" role="button" title="Click to sort by SR projection; click the Edge value to sort by edge">SR Proj / Edge' +
      (ST.tdSort === 'proj' ? ' <span class="nfl-sort-arrow on">' + (ST.tdSortDir === 'desc' ? '▼' : '▲') + '</span>' : ' <span class="nfl-sort-arrow idle">↕</span>') +
      (ST.tdSort === 'edge' ? ' <span class="nfl-td-edge-tag">Edge ' + (ST.tdSortDir === 'desc' ? '▼' : '▲') + '</span>' : '') + '</th>' +
    tth('tds', '2026 TDs', 'c') +
    tth('szn', 'Season Rate', 'c') +
    tth('l10', 'L10', 'c') +
    tth('l5', 'L5', 'c') +
    tth('h2h', 'H2H', 'c') +
    tth('rz', 'Red Zone Volume') +
    tth('opp', 'Opp Matchup', 'c') +
  '</tr></thead><tbody>';

  if(!list.length) html += '<tr><td colspan="10" class="c" style="padding:22px;color:var(--zs-dim)">No players match these filters.</td></tr>';
  for(const td of list){
    const mkt = td.markets[ST.tdMarket];
    const p = DATA.players[td.slug];
    const def = DATA.defense[td.opponent];
    const fpa = def && def.fantasyPointsAllowed ? def.fantasyPointsAllowed[posGroup(td.position)] : null;
    const l10Pct = td.l10_total ? Math.round(100 * td.l10_td_games / td.l10_total) : null;
    const l5Pct = td.l5_total ? Math.round(100 * td.l5_td_games / td.l5_total) : null;
    const sznSlice = { hits: td.games_with_td_2026, total: td.games_2026, pct: td.td_rate_2026 };
    const l10Slice = { hits: td.l10_td_games, total: td.l10_total, pct: l10Pct };
    const l5Slice  = { hits: td.l5_td_games, total: td.l5_total, pct: l5Pct };
    const price = tdPrice(mkt), book = tdBook(mkt);

    html += '<tr data-open-player="' + esc(td.slug) + '" data-open-market="player_anytime_td" data-open-line="0.5">' +
      '<td><div class="nfl-pcell">' +
        avatarHtml(p && p.headshot, td.name) +
        '<div>' +
          '<div class="nfl-pname">' + esc(td.name) + '</div>' +
          '<div class="nfl-pmeta"><span class="nfl-role-tag">' + esc(td.depthRole || td.position) + '</span><span>' + esc(td.alignment_note || td.team) + '</span></div>' +
        '</div>' +
      '</div></td>' +
      '<td class="c"><span class="nfl-odds-pill">' + fmtOdds(price) + (book && price !== null ? ' <span class="bk">' + esc(book.slice(0, 8)) + '</span>' : '') + '</span></td>' +
      '<td class="r nfl-num">' +
        '<div style="font-weight:700;color:var(--zs-accent)">' + (mkt.proj !== null && mkt.proj !== undefined ? fmt2(mkt.proj) + ' TD' : '—') + '</div>' +
        (mkt.edge !== null && mkt.edge !== undefined ? '<div style="font-size:10px;color:var(--zs-dim)">Edge ' + fmt1(mkt.edge) + '% (' + (mkt.edge_side === 'u' ? 'U' : 'O') + ')</div>' : '') +
      '</td>' +
      '<td class="c nfl-num"><b>' + td.tds_2026 + '</b><div style="font-size:10px;color:var(--zs-dim)">' + td.rush_tds_2026 + 'R / ' + td.rec_tds_2026 + 'Rec</div></td>' +
      renderPfHrCell(sznSlice) +
      renderPfHrCell(l10Slice) +
      renderPfHrCell(l5Slice) +
      '<td class="c nfl-num"><b>' + td.h2h_tds + ' TD</b><div style="font-size:10px;color:var(--zs-dim)">in ' + td.h2h_games + 'g</div></td>' +
      '<td style="min-width:170px"><div class="nfl-num"><b>' + td.rz_opps + '</b> RZ opps <span style="font-size:10px;color:var(--zs-dim)">(' + td.rz_rush_att + ' att · ' + td.rz_targets + ' tgt)</span></div>' +
        '<div class="nfl-bar-bg"><div class="nfl-bar-fill g" style="width:' + Math.min(100, Math.round(100 * td.rz_opps / maxRz)) + '%"></div></div>' +
      '</td>' +
      '<td class="pf-match-td"><div class="pf-match-box ' + fpaRkClass(fpa && fpa.rank) + '"><span class="mlbl">' + esc(td.opponent) + ' vs ' + posGroup(td.position) + '</span><span class="mrk">' + (fpa ? '#' + fpa.rank : '—') + '</span></div></td>' +
    '</tr>';
  }
  html += '</tbody></table></div>';
  html += renderTouchdownsResearch();
  return html;
}

/* ==================== 4. ROLE MATCHUPS TAB ==================== */
function renderRoleMatchups(){
  const mode = ST.roleMode;

  const renderPanel = (offTeam, defTeam) => {
    const rm = DATA.roleMatchups[defTeam];
    const offLogo = DATA.teamLogos[offTeam] ? DATA.teamLogos[offTeam].logo : '';
    const defLogo = DATA.teamLogos[defTeam] ? DATA.teamLogos[defTeam].logo : '';
    const defName = teamFull(defTeam);
    const offName = teamFull(offTeam);

    let html = '<div class="nfl-role-panel">' +
      '<div class="nfl-role-hdr">' +
        '<div class="match"><img src="' + esc(offLogo) + '" alt="' + esc(offTeam) + '"><span>' + esc(offTeam) + ' Offense</span><span style="color:var(--zs-faint)">vs</span><img src="' + esc(defLogo) + '" alt="' + esc(defTeam) + '"><span>' + esc(defTeam) + ' Defense</span></div>' +
        '<span class="nfl-pill">2026 Season</span>' +
      '</div>';

    const rows = rm[mode] || [];
    html += '<div class="nfl-role-subhdr"><b>' + esc(defName) + ' Allows / Game</b><span>Click any role for weekly logs</span></div>';

    if(mode === 'receiving'){
      html += '<table class="nfl-role-tbl" data-zss="roles"><thead><tr><th>Role</th><th>Rank</th><th>TGT</th><th>REC</th><th>REC YDS</th><th>TD</th><th>FPPG</th></tr></thead><tbody>';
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
            '<b style="color:var(--zs-accent)">2026 Opposing ' + r.role + 's vs ' + esc(defTeam) + ':</b> ' +
            r.logs.slice(0, 8).map(l => 'W' + l.week + ' ' + esc(l.player) + ' (' + esc(l.opp) + ': <b>' + l.receptions + '/' + l.targets + ', ' + l.rec_yds + 'y' + (l.rec_tds ? ', ' + l.rec_tds + 'TD' : '') + '</b>)').join(' · ') +
          '</div></td></tr>';
        }
      }
      html += '</tbody></table>';
    }
    else if(mode === 'rushing'){
      html += '<table class="nfl-role-tbl" data-zss="roles"><thead><tr><th>Role</th><th>Rank</th><th>ATT</th><th>RUSH YDS</th><th>YPC</th><th>TD</th><th>FPPG</th></tr></thead><tbody>';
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
            '<b style="color:var(--zs-accent)">2026 Opposing ' + r.role + 's vs ' + esc(defTeam) + ':</b> ' +
            r.logs.slice(0, 8).map(l => 'W' + l.week + ' ' + esc(l.player) + ' (' + esc(l.opp) + ': <b>' + l.rush_att + ' att, ' + l.rush_yds + 'y' + (l.rush_tds ? ', ' + l.rush_tds + 'TD' : '') + '</b>)').join(' · ') +
          '</div></td></tr>';
        }
      }
      html += '</tbody></table>';
    }
    else {
      html += '<table class="nfl-role-tbl" data-zss="roles"><thead><tr><th>Role</th><th>Rank</th><th>CMP</th><th>ATT</th><th>PASS YDS</th><th>TD/INT</th><th>RUSH</th><th>FPPG</th></tr></thead><tbody>';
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
          '<td>' + r.pass_tds_total + '/' + r.ints_total + '</td>' +
          '<td>' + fmt1(r.rush_yds_pg) + '</td>' +
          '<td><b>' + fmt1(r.fp_pg) + '</b></td>' +
        '</tr>';
        if(exp){
          html += '<tr><td colspan="8" style="text-align:left;padding:4px 0"><div class="nfl-role-logs">' +
            '<b style="color:var(--zs-accent)">2026 Opposing QBs vs ' + esc(defTeam) + ':</b> ' +
            r.logs.slice(0, 8).map(l => 'W' + l.week + ' ' + esc(l.player) + ' (' + esc(l.opp) + ': <b>' + l.pass_yds + 'y, ' + l.pass_tds + 'TD, ' + l.ints + 'INT</b>)').join(' · ') +
          '</div></td></tr>';
        }
      }
      html += '</tbody></table>';
    }

    // Bottom table: Offense Players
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

    html += '<div class="nfl-role-subhdr"><b>' + esc(offName) + ' Players</b><span>Click to open research</span></div>';
    if(mode === 'receiving'){
      html += '<table class="nfl-role-tbl" data-zss="roles"><thead><tr><th>Player</th><th>GP</th><th>TGT/G</th><th>REC/G</th><th>YDS/G</th><th>Line</th><th>L5</th></tr></thead><tbody>' +
        offPlayers.map(x => '<tr class="clickable" data-open-player="' + esc(x.p.slug) + '" data-open-market="' + x.propKey + '" data-open-line="' + (x.prop ? x.prop.line : 0.5) + '">' +
          '<td><span class="nfl-role-tag">' + esc(x.p.depthRole) + '</span> <b>' + esc(x.p.name) + '</b></td>' +
          '<td>' + x.gp + '</td><td>' + fmt1(x.tgt_pg) + '</td><td>' + fmt1(x.rec_pg) + '</td><td><b>' + fmt1(x.rec_yds_pg) + '</b></td>' +
          '<td>' + (x.prop ? 'o' + x.prop.line : '—') + '</td>' +
          '<td>' + (x.l5 && x.l5.pct !== null ? '<span class="nfl-rk-badge ' + (x.l5.pct >= 60 ? 'rk-easy' : x.l5.pct >= 40 ? 'rk-mid' : 'rk-hard') + '">' + Math.round(x.l5.pct) + '%</span>' : '—') + '</td>' +
        '</tr>').join('') +
      '</tbody></table>';
    } else if(mode === 'rushing'){
      html += '<table class="nfl-role-tbl" data-zss="roles"><thead><tr><th>Player</th><th>GP</th><th>ATT/G</th><th>YDS/G</th><th>RZ Att</th><th>Line</th><th>L5</th></tr></thead><tbody>' +
        offPlayers.map(x => '<tr class="clickable" data-open-player="' + esc(x.p.slug) + '" data-open-market="' + x.propKey + '" data-open-line="' + (x.prop ? x.prop.line : 0.5) + '">' +
          '<td><span class="nfl-role-tag">' + esc(x.p.depthRole) + '</span> <b>' + esc(x.p.name) + '</b></td>' +
          '<td>' + x.gp + '</td><td>' + fmt1(x.rush_att_pg) + '</td><td><b>' + fmt1(x.rush_yds_pg) + '</b></td><td>' + (x.p.redZone ? x.p.redZone.rz_rush_att : 0) + '</td>' +
          '<td>' + (x.prop ? 'o' + x.prop.line : '—') + '</td>' +
          '<td>' + (x.l5 && x.l5.pct !== null ? '<span class="nfl-rk-badge ' + (x.l5.pct >= 60 ? 'rk-easy' : x.l5.pct >= 40 ? 'rk-mid' : 'rk-hard') + '">' + Math.round(x.l5.pct) + '%</span>' : '—') + '</td>' +
        '</tr>').join('') +
      '</tbody></table>';
    } else {
      html += '<table class="nfl-role-tbl" data-zss="roles"><thead><tr><th>Player</th><th>GP</th><th>PASS/G</th><th>TD</th><th>RUSH/G</th><th>Line</th><th>L5</th></tr></thead><tbody>' +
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
    '<div style="font-size:11.5px;color:var(--zs-dim)">2026 Role Matchups + 32-team FPPG Allowed ranks (<b style="color:var(--zs-green-hi)">#22–32</b> softest · <b style="color:var(--zs-amber-hi)">#12–21</b> mid · <b style="color:var(--zs-red-hi)">#1–11</b> toughest).</div>' +
  '</div>' +
  '<div class="nfl-roles-grid">' +
    scopeGames().flatMap(g => [renderPanel(g.away, g.home), renderPanel(g.home, g.away)]).join('') +
  '</div>';
}


/* ---- In-card updates: refresh only the open panel's contents, keep panel/backdrop nodes ---- */
const NFL_FOCUS_ATTRS = ['data-range', 'data-market', 'data-pside', 'data-loc', 'data-ladj', 'data-alt', 'data-side-tab', 'data-rt-mode', 'data-mate-mode', 'data-rail', 'data-fav', 'data-zs-ov-close'];
function nflFocusSelectorFor(el){
  if(!el) return null;
  if(el.id) return '#' + CSS.escape(el.id);
  for(const a of NFL_FOCUS_ATTRS){ if(el.hasAttribute && el.hasAttribute(a)) return '[' + a + '="' + CSS.escape(el.getAttribute(a)) + '"]'; }
  if(el.classList && el.classList.contains('zs-scrub')) return '.zs-scrub';
  return null;
}
function nflKeepImages(scope, oldImgs){
  const pool = oldImgs.slice();
  scope.querySelectorAll('img').forEach(img => {
    const src = img.getAttribute('src');
    const i = pool.findIndex(o => o.getAttribute('src') === src);
    if(i < 0) return;
    const o = pool.splice(i, 1)[0];
    Array.from(o.attributes).forEach(a => { if(!img.hasAttribute(a.name)) o.removeAttribute(a.name); });
    Array.from(img.attributes).forEach(a => { if(o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value); });
    img.replaceWith(o);
  });
}
function refreshNflPanelOnly(root){
  const panel = root.querySelector('.zs-ov-panel');
  const x = panel.querySelector(':scope > .zs-ov-x');
  prevPanelScroll = panel.scrollTop;
  prevPanelHad = true;
  const prevNsc = panel.querySelector('.nfl-chart-scroll');
  prevChartScroll = prevNsc ? prevNsc.scrollLeft : 0;
  const ae = document.activeElement;
  focusKey = ae && panel.contains(ae) ? nflFocusSelectorFor(ae) : null;
  const html = renderPlayerView();
  if(ST.view !== 'player'){ render(); return; }
  const oldImgs = Array.from(panel.querySelectorAll('img'));
  Array.from(panel.childNodes).forEach(n => { if(n !== x) panel.removeChild(n); });
  if(x) x.insertAdjacentHTML('afterend', html); else panel.insertAdjacentHTML('beforeend', html);
  nflKeepImages(panel, oldImgs);
  panel.dataset.tabAnim = '0';
  bindEvents(panel);
  afterRenderMotion(root);
}

/* ==================== RENDER & EVENTS ==================== */
function render(){
  const root = document.getElementById('panel-nfl');
  if(!root) return;
  if(!DATA){
    root.innerHTML = '<div class="nfl-shell"><div class="empty">Loading NFL research data…</div></div>';
    return;
  }

  applyGameScope();
  if(ST.view === 'player' && ST.slug && DATA.players[ST.slug] && root.querySelector('.zs-ov-panel')){
    refreshNflPanelOnly(root);
    return;
  }
  const overlayOpen = ST.view === 'player';
  const under = overlayOpen ? (ST.underView || 'props') : ST.view;
  let body = '';
  if(under === 'weather') body = renderWeather();
  else if(under === 'trenches') body = renderTrenches();
  else if(under === 'touchdowns') body = renderTouchdowns();
  else if(under === 'trends') body = renderNflTrends();
  else if(under === 'roles') body = renderRoleMatchups();
  else if(under === 'quarters') body = renderQuartersTab();
  else if(under === 'drives') body = renderDrivesTab();
  else if(under === 'projections') body = '<div id="zs-proj-nfl"></div>';
  else body = renderPropsGrid() + renderNflRsLeague('nfl-props');

  const prevPanel = document.querySelector('#panel-nfl .zs-ov-panel');
  prevPanelScroll = prevPanel ? prevPanel.scrollTop : 0;
  prevPanelHad = !!prevPanel;
  const prevNsc = document.querySelector('#panel-nfl .nfl-chart-scroll');
  prevChartScroll = prevNsc ? prevNsc.scrollLeft : 0;
  const ae = document.activeElement;
  focusKey = prevPanel && ae && prevPanel.contains(ae) ? nflFocusSelectorFor(ae) : null;

  let overlayHtml = '';
  if(overlayOpen){
    overlayHtml = '<div class="zs-ov" id="nfl-ov">' +
      '<div class="zs-ov-backdrop" data-zs-ov-close="1"></div>' +
      '<div class="zs-ov-panel" role="dialog" aria-modal="true" aria-label="Player research" tabindex="-1" data-tab-anim="' + (tabJustChanged ? '1' : '0') + '">' +
      '<button type="button" class="zs-ov-x" data-zs-ov-close="1" aria-label="Close player research" title="Close (Esc)">✕</button>' +
      renderPlayerView() +
      '</div></div>';
  }

  root.innerHTML = '<div class="nfl-shell">' +
    renderHeaderBar() +
    (under === 'projections' || under === 'trenches' || under === 'quarters' || under === 'drives' ? '' : renderGameStrip()) +
    body + overlayHtml +
    '<div class="nfl-footer">' +
      '<span>Data powered by <a href="https://statrankings.com/checkout?affiliate_slug=wp" target="_blank" rel="noopener">StatRankings</a> · Use code <b style="color:var(--zs-accent)">WP</b> for 20% off</span>' +
      '<span>ZONE SHARKS · Week ' + esc(DATA.meta.week) + ' · ' + esc((isMultiSlate() && !selectedGame()) ? scopeGames().map(g => g.away + ' @ ' + g.home).join(', ') : DATA.game.away + ' @ ' + DATA.game.home) + ' · Updated ' + esc(DATA.meta.updated_label || 'Dec 21, 2026') + '</span>' +
    '</div>' +
  '</div>';

  bindEvents(root);
  zssRefresh();
  if(under === 'weather') bindWeather(root);
  if(under === 'trenches') bindTrenches(root);
  if(under === 'quarters') bindQuartersTab(root);
  if(under === 'drives') bindDrivesTab(root);
  if(under === 'trends') bindNflResearch(root);
  document.body.classList.toggle('zs-ov-lock', overlayOpen && document.getElementById('panel-nfl').classList.contains('on'));
  afterRenderMotion(root);
  if(window.ZS_PROJ){
    if(under === 'projections') window.ZS_PROJ.mount('nfl');
    else window.ZS_PROJ.leave('nfl');
    window.ZS_PROJ.afterRender('nfl');
  }
  if(restorePending && ST.view !== 'player') setTimeout(restoreGridPosition, 0);
}

function bindChartTooltips(root){
  const box = root.querySelector('#nfl-chart-box');
  const tt = root.querySelector('#nfl-tooltip');
  if(!box || !tt || !LAST_CHART_GAMES.length) return;

  const line = ST.line !== null ? ST.line : 0.5;
  const side = ST.pSide;
  const mkt = ST.market;

  box.querySelectorAll('.nfl-bar-g').forEach(gEl => {
    const idx = parseInt(gEl.dataset.barIdx, 10);
    const g = LAST_CHART_GAMES[idx];
    if(!g) return;

    const showTip = (ev) => {
      const st = g.stats || {};
      const val = Number(st[mkt] || 0);
      const hit = side === 'u' ? val < line : val > line;
      const details = [];
      if(g.snap_pct !== undefined && g.snap_pct !== null) details.push(['Snap %', g.snap_pct + '%']);
      if(st.player_pass_yds > 0 || st.player_pass_attempts > 0) details.push(['Pass', (st.player_pass_completions || 0) + '/' + (st.player_pass_attempts || 0) + ' · ' + (st.player_pass_yds || 0) + 'y']);
      if(st.player_pass_tds > 0) details.push(['Pass TD', st.player_pass_tds]);
      if(st.player_rush_attempts > 0 || st.player_rush_yds > 0) details.push(['Rush', (st.player_rush_attempts || 0) + ' att · ' + (st.player_rush_yds || 0) + 'y']);
      if(st.player_targets > 0 || st.player_receptions > 0) details.push(['Rec/Tgt', (st.player_receptions || 0) + '/' + (st.player_targets || 0)]);
      if(st.player_reception_yds > 0) details.push(['Rec Yds', st.player_reception_yds]);
      if(st.total_tds > 0) details.push(['Total TD', st.total_tds]);

      tt.innerHTML = '<div class="nfl-tt-head">' +
          '<span class="nfl-tt-opp">' + (g.home ? 'vs ' : '@ ') + esc(g.opp) + ' · ' + esc(g.date || ('W' + g.week)) + '</span>' +
          '<span class="nfl-tt-res">' + esc((g.result || '') + ' ' + (g.score || '')) + '</span>' +
        '</div>' +
        '<div class="nfl-tt-main">' +
          '<span style="color:var(--zs-dim)">' + esc(shortLabel(mkt)) + '</span>' +
          '<span class="nfl-tt-val ' + (hit ? 'hit' : 'miss') + '">' + val + ' <span style="font-size:10px">(' + (hit ? 'HIT' : 'MISS') + ')</span></span>' +
        '</div>' +
        (details.length ? '<div class="nfl-tt-grid">' + details.slice(0, 6).map(([k,v]) => '<div>' + k + ': <b>' + esc(v) + '</b></div>').join('') + '</div>' : '');

      const rect = box.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const left = Math.max(8, Math.min(rect.width - 210, x - 95));
      const top = Math.max(8, y - 115);
      tt.style.left = left + 'px';
      tt.style.top = top + 'px';
      tt.classList.add('show');
    };

    gEl.addEventListener('mouseenter', showTip);
    gEl.addEventListener('mousemove', showTip);
    gEl.addEventListener('mouseleave', () => tt.classList.remove('show'));
  });
}

function finishAnimations(root){
  root.querySelectorAll('[data-count]').forEach(el => {
    if(el._zsRaf) cancelAnimationFrame(el._zsRaf);
    el._zsRaf = null;
    if(el.dataset.final != null) el.textContent = el.dataset.final;
  });
  root.querySelectorAll('[data-fill]').forEach(el => { el.style.transition = 'none'; el.style.width = el.dataset.fill + '%'; });
  root.querySelectorAll('.zs-tab-ghost').forEach(g => g.remove());
  root.querySelectorAll('.zs-tab-sliding').forEach(g => g.classList.remove('zs-tab-sliding'));
  root.querySelectorAll('.zs-chart-enter').forEach(c => c.classList.remove('zs-chart-enter'));
  root.querySelectorAll('.zs-ov-panel *').forEach(el => { if(el.getAnimations) el.getAnimations().forEach(a => { if(a.effect && a.effect.getTiming && a.effect.getTiming().iterations !== Infinity){ try { a.finish(); } catch(e){} } }); });
}
function animateCounts(scope){
  const reduce = REDUCED();
  scope.querySelectorAll('[data-count]').forEach(el => {
    const finalTxt = el.textContent;
    el.dataset.final = finalTxt;
    const target = Number(el.dataset.count);
    if(reduce || !isFinite(target)) return;
    const dec = Number(el.dataset.dec || 0);
    const suffix = el.dataset.suffix || '';
    const dur = 380, t0 = performance.now();
    const tick = now => {
      const k = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      if(k >= 1){ el.textContent = finalTxt; el._zsRaf = null; return; }
      el.textContent = (target * eased).toFixed(dec) + suffix;
      el._zsRaf = requestAnimationFrame(tick);
    };
    el._zsRaf = requestAnimationFrame(tick);
  });
  scope.querySelectorAll('[data-fill]').forEach(el => {
    if(reduce) return;
    el.style.transition = 'none';
    el.style.width = '0%';
    void el.offsetWidth;
    el.style.transition = 'width 380ms cubic-bezier(.2,.7,.3,1)';
    el.style.width = el.dataset.fill + '%';
  });
}
function slideTabHighlight(strip, animate){
  const on = strip && strip.querySelector('.on[data-range]');
  if(!on) return;
  const rect = { left: on.offsetLeft, top: on.offsetTop, width: on.offsetWidth, height: on.offsetHeight };
  if(animate && prevTabRect && !REDUCED()){
    const dx = prevTabRect.left - rect.left, dy = prevTabRect.top - rect.top;
    if(dx || dy){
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
function bindScrub(scope){
  scope.querySelectorAll('.zs-scrub').forEach(box => {
    let data = [];
    try { data = JSON.parse(box.dataset.scrub || '[]'); } catch(e){}
    if(!data.length) return;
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
      const x = svgR.left - boxR.left + svgR.width * d.cx / 100;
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
      if(left + rw > box.clientWidth - 4) left = x - rw - 12;
      readEl.style.left = Math.max(2, left) + 'px';
      box.setAttribute('aria-valuenow', String(idx + 1));
      box.setAttribute('aria-valuetext', d.date + ' ' + d.opp + ', ' + d.v + ', ' + d.ou + ', ' + d.hitLbl);
      svg.querySelectorAll('.nfl-bar-g').forEach(g => g.classList.toggle('zs-scrub-on', Number(g.dataset.barIdx) === idx));
    };
    const hide = () => {
      lineEl.hidden = true; readEl.hidden = true; cur = -1;
      svg.querySelectorAll('.zs-scrub-on').forEach(g => g.classList.remove('zs-scrub-on'));
    };
    const idxAt = clientX => {
      const svgR = svg.getBoundingClientRect();
      const pct = (clientX - svgR.left) / svgR.width * 100;
      let best = 0, bd = Infinity;
      data.forEach((d, i) => { const dd = Math.abs(d.cx - pct); if(dd < bd){ bd = dd; best = i; } });
      return best;
    };
    let pid = null, sx = 0, sy = 0, axis = null;
    box.addEventListener('pointerdown', ev => {
      pid = ev.pointerId; sx = ev.clientX; sy = ev.clientY;
      axis = ev.pointerType === 'mouse' ? 'x' : null;
      if(ev.pointerType === 'mouse') show(idxAt(ev.clientX));
    });
    box.addEventListener('pointermove', ev => {
      if(ev.pointerType === 'mouse'){ show(idxAt(ev.clientX)); return; }
      if(pid !== ev.pointerId) return;
      if(axis == null){
        const dx = Math.abs(ev.clientX - sx), dy = Math.abs(ev.clientY - sy);
        if(dx < 6 && dy < 6) return;
        axis = dx > dy ? 'x' : 'y';
        if(axis === 'x'){ try { box.setPointerCapture(pid); } catch(e){} }
      }
      if(axis === 'x'){ ev.preventDefault(); show(idxAt(ev.clientX)); }
    });
    box.addEventListener('pointerup', ev => {
      if(ev.pointerType !== 'mouse' && pid === ev.pointerId && axis == null) show(idxAt(ev.clientX));
      pid = null; axis = null;
    });
    box.addEventListener('pointercancel', () => { pid = null; axis = null; });
    box.addEventListener('pointerleave', ev => { if(ev.pointerType === 'mouse') hide(); });
    box.addEventListener('keydown', ev => {
      if(ev.key === 'ArrowLeft' || ev.key === 'ArrowRight'){
        ev.preventDefault();
        if(cur < 0) show(data.length - 1);
        else show(cur + (ev.key === 'ArrowRight' ? 1 : -1));
      } else if(ev.key === 'Home'){ ev.preventDefault(); show(0); }
      else if(ev.key === 'End'){ ev.preventDefault(); show(data.length - 1); }
    });
    box.addEventListener('focus', () => { if(cur < 0) show(data.length - 1); });
  });
}
let prevChartScroll = 0, prevChartKey = null, prevPanelHad = false;
function afterRenderMotion(root){
  const ov = root.querySelector('.zs-ov-panel');
  if(!ov){ prevTabRect = null; return; }
  animateCounts(ov);
  slideTabHighlight(ov.querySelector('.zs-tabs'), tabJustChanged);
  const chart = ov.querySelector('#nfl-chart-box');
  if(chart && ov.dataset.tabAnim === '1' && !REDUCED()){
    chart.classList.remove('zs-chart-enter'); void chart.offsetWidth; chart.classList.add('zs-chart-enter');
  }
  tabJustChanged = false;
  bindScrub(ov);
  if(prevPanelScroll) ov.scrollTop = prevPanelScroll;
  const nsc = ov.querySelector('.nfl-chart-scroll');
  if(nsc && prevChartScroll) nsc.scrollLeft = prevChartScroll;
  const nkey = [ST.slug, ST.market, ST.range].join('|');
  if(nsc && nsc.scrollWidth > nsc.clientWidth + 4 && (!prevPanelHad || nkey !== prevChartKey)) nsc.scrollLeft = nsc.scrollWidth;
  prevChartKey = nkey;
  if(focusKey){ const el = ov.querySelector(focusKey); if(el){ try { el.focus({ preventScroll: true }); } catch(e){} } }
}

function bindEvents(root){
  root.querySelectorAll('[data-reef-win]').forEach(b => b.addEventListener('click', () => { REEF.reefWindow = b.dataset.reefWin; render(); }));
  root.querySelectorAll('[data-reef-loc]').forEach(b => b.addEventListener('click', () => { REEF.reefLoc = b.dataset.reefLoc; render(); }));
  root.querySelectorAll('[data-rdef-view]').forEach(b => b.addEventListener('click', () => { RDEF.view = b.dataset.rdefView === 'ranks' ? 'ranks' : 'log'; render(); }));
  root.querySelectorAll('[data-rdef-win]').forEach(b => b.addEventListener('click', () => { RDEF.win = b.dataset.rdefWin; render(); }));
  root.querySelectorAll('[data-rdef-loc]').forEach(b => b.addEventListener('click', () => { RDEF.loc = b.dataset.rdefLoc; render(); }));
  root.querySelectorAll('[data-zs-ov-close]').forEach(b => { if(b._zsCloseBound) return; b._zsCloseBound = true; b.addEventListener('click', () => closeOverlay()); });

  // Favorites
  document.querySelectorAll('#panel-nfl [data-fav]').forEach(b => b.addEventListener('click', ev => {
    ev.preventDefault(); ev.stopPropagation();
    const id = b.dataset.fav;
    const on = toggleFav(id);
    document.querySelectorAll('#panel-nfl [data-fav]').forEach(x => {
      if(x.dataset.fav !== id) return;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', String(on));
      x.title = on ? 'Remove from Favorites' : 'Add to Favorites';
      x.innerHTML = heartSVG(on);
    });
    const ff = document.querySelector('#nfl-fav-filter');
    if(ff) ff.innerHTML = heartSVG(ST.favOnly) + ' Favorites <span>' + favs().size + '</span>';
    if(ST.favOnly && !on) render();
  }));
  const favFilter = document.querySelector('#nfl-fav-filter');
  if(favFilter) favFilter.addEventListener('click', () => { ST.favOnly = !ST.favOnly; render(); });
  root.querySelectorAll('[data-split-add]').forEach(sel => {
    sel.addEventListener('change', ev => { addSplit(sel.dataset.splitAdd, ev.target.value, sel.dataset.splitKind); render(); });
  });
  root.querySelectorAll('[data-today-out], [data-split-clear], [data-split-remove], [data-split-toggle], [data-split-mode]').forEach(el => {
    el.addEventListener('click', ev => { ev.preventDefault(); handleSplitClick(el); });
  });

  root.querySelectorAll('[data-nfl-nav]').forEach(b => b.addEventListener('click', () => {
    ST.view = b.dataset.nflNav;
    syncHash();
    render();
  }));

  const injBtn = root.querySelector('#nfl-inj-toggle');
  if(injBtn) injBtn.addEventListener('click', () => { ST.showInj = !ST.showInj; render(); });

  // Props Grid controls
  root.querySelectorAll('[data-cat-pill]').forEach(b => b.addEventListener('click', () => { ST.cat = b.dataset.catPill; render(); }));
  root.querySelectorAll('[data-side]').forEach(b => b.addEventListener('click', () => { ST.side = b.dataset.side; render(); }));
  root.querySelectorAll('[data-nfl-pt]').forEach(b => b.addEventListener('click', () => { ST.slatePt = !slatePrimetimeOn(); ST.game = 'all'; ST.team = 'ALL'; ST.tdTeam = 'ALL'; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
  root.querySelectorAll('[data-nfl-game]').forEach(b => b.addEventListener('click', () => { ST.slatePt = false; ST.game = b.dataset.nflGame; ST.team = 'ALL'; ST.tdTeam = 'ALL'; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
  root.querySelectorAll('[data-team]').forEach(b => b.addEventListener('click', () => { ST.team = b.dataset.team; render(); }));
  root.querySelectorAll('[data-hr-filter]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.hrFilter;
      if(k === 'l10_80'){ ST.hr80 = !ST.hr80; if(ST.hr80) ST.hrFilter = 'ALL'; }
      else { ST.hrFilter = k; ST.hr80 = false; }
      render(); }));
  const ssel = root.querySelector('#nfl-sort-sel');
  if(ssel) ssel.addEventListener('change', e => { const k = e.target.value; ST.sort = k; ST.sortDir = k === 'player' ? 'asc' : 'desc'; render(); });
  const sdir = root.querySelector('#nfl-sort-dir');
  if(sdir) sdir.addEventListener('click', () => { ST.sortDir = ST.sortDir === 'desc' ? 'asc' : 'desc'; render(); });

  const qEl = root.querySelector('#nfl-q');
  if(qEl){
    qEl.addEventListener('input', () => {
      ST.q = qEl.value;
      render();
      const n = document.getElementById('nfl-q');
      if(n){ n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    });
  }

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
  root.querySelectorAll('[data-loc]').forEach(b => b.addEventListener('click', () => {
    ST.locFilter = b.dataset.loc;
    render();
  }));
  root.querySelectorAll('[data-pt]').forEach(b => b.addEventListener('click', () => {
    ST.ptOnly = !ST.ptOnly;
    render();
  }));
  root.querySelectorAll('[data-similar]').forEach(b => b.addEventListener('click', () => {
    ST.similarOnly = !ST.similarOnly;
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
    tabJustChanged = true;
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

  if(!root.querySelector('.zs-scrub')) bindChartTooltips(root);
  const syncTblHints = () => {
    root.querySelectorAll('.nfl-tbl-scroll').forEach(sc => {
      const hint = sc.previousElementSibling;
      if(hint && hint.classList.contains('nfl-tbl-hint')) hint.hidden = sc.scrollWidth <= sc.clientWidth + 2;
    });
  };
  syncTblHints();
  requestAnimationFrame(syncTblHints);

  // Copy Image & Share Link
  const copyBtn = root.querySelector('#nfl-copy-btn');
  if(copyBtn) copyBtn.addEventListener('click', () => {
    finishAnimations(root);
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
  const tdQEl = root.querySelector('#nfl-td-q');
  if(tdQEl){
    tdQEl.addEventListener('input', () => {
      ST.tdQ = tdQEl.value;
      render();
      const n = document.getElementById('nfl-td-q');
      if(n){ n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    });
  }

  // Touchdowns sorting + extra filters (ZS-45)
  const tdSetSort = (k) => {
    if(!k){ ST.tdSort = null; ST.tdSortDir = 'desc'; return; }
    if(ST.tdSort === k) ST.tdSortDir = ST.tdSortDir === 'desc' ? 'asc' : 'desc';
    else { ST.tdSort = k; ST.tdSortDir = k === 'player' ? 'asc' : 'desc'; }
  };
  root.querySelectorAll('th[data-td-sort]').forEach(th => {
    const go = () => { tdSetSort(th.dataset.tdSort); render(); };
    th.addEventListener('click', go);
    th.addEventListener('keydown', e => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); go(); } });
  });
  const tdSel = root.querySelector('#nfl-td-sort-sel');
  if(tdSel) tdSel.addEventListener('change', e => { const k = e.target.value || null; ST.tdSort = k; ST.tdSortDir = k === 'player' ? 'asc' : 'desc'; render(); });
  const tdDir = root.querySelector('#nfl-td-sort-dir');
  if(tdDir) tdDir.addEventListener('click', () => {
    if(!ST.tdSort){ ST.tdSort = 'l10'; ST.tdSortDir = 'desc'; }
    else ST.tdSortDir = ST.tdSortDir === 'desc' ? 'asc' : 'desc';
    render();
  });
  root.querySelectorAll('[data-td-l10]').forEach(b => b.addEventListener('click', () => { ST.tdL10Min = b.dataset.tdL10; render(); }));
  root.querySelectorAll('[data-td-odds]').forEach(b => b.addEventListener('click', () => { ST.tdHasOdds = !ST.tdHasOdds; render(); }));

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
    loadNflResearch();
    loadNflSimilar();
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
      Object.keys(TEAM_DATE_CACHE).forEach(k => { delete TEAM_DATE_CACHE[k]; });
      LOADING = false;
      parseSubHash(subHash);
      loadNflResearch();
      loadNflSimilar();
      loadTrenches();
      render();
    })
    .catch(err => {
      LOADING = false;
      const root = document.getElementById('panel-nfl');
      if(root) root.innerHTML = '<div class="nfl-shell"><div class="empty">Could not load NFL preview data (' + esc(err.message) + ').</div></div>';
    });
}

window.ZS_NFL = {
  hasPlayer(slug){ return !!(DATA && DATA.players && DATA.players[slug]); },
  currentPlayer(){
    if(ST.view !== 'player' || !ST.slug) return null;
    return { slug: ST.slug, market: ST.market, line: ST.line };
  },
  openFromProjections(slug, market, line, side){
    if(!DATA || !DATA.players[slug]) return;
    // ZS44: if the requested market isn't offered for this player, fall back to the player's default chart.
    if(market && !DATA.props.some(x => x.slug === slug && x.prop_type === market)){ market = null; line = null; }
    if(!market){
      const pos = String(DATA.players[slug].position || '').toUpperCase();
      const pref = { QB: 'player_pass_yds', RB: 'player_rush_yds', WR: 'player_reception_yds', TE: 'player_reception_yds', K: 'player_kicking_points' }[pos];
      if(pref && DATA.props.some(x => x.slug === slug && x.prop_type === pref)) market = pref;
    }
    openPlayer(slug, market || null, (line !== null && line !== undefined && isFinite(line)) ? Number(line) : null, side === 'u' ? 'u' : 'o');
  },
  slateDate(){ return (DATA && DATA.game && DATA.game.kickoff_iso ? DATA.game.kickoff_iso.slice(0, 10) : '2026-12-21'); },
  onShow(subHash){
    MOUNTED = true;
    loadData(subHash || '');
  }
};

// ZS26: phones lay the game chart out to the card width, so redraw it when that width changes (rotation).
(function(){
  let lastW = window.innerWidth, tmr = 0;
  window.addEventListener('resize', function(){
    const w = window.innerWidth;
    if(w === lastW) return;
    lastW = w;
    clearTimeout(tmr);
    tmr = setTimeout(function(){
      try {
        const sc = document.querySelector('#panel-nfl .nfl-chart-scroll');
        if(sc && sc.offsetParent){ const svg = sc.querySelector('svg'); const fitted = svg && Math.abs(svg.viewBox.baseVal.width - sc.clientWidth) < 2; if(w <= 760 || fitted) render(); }
      } catch(e){}
    }, 150);
  });
})();

/* ==========================================================================
   NFL Weather Lab (#nfl/weather) — interactive weather splits on real game logs
   Data: nfl_weather.json (nflverse stats + nflverse game weather + ESPN Week 16 forecast)
   ========================================================================== */
let WX = null, WX_LOADING = false, WX_ERR = null;
const WXD = { slug: 'josh-allen', stat: null, line: null, lineTouched: false, wind: 0, tmax: 90, env: 'all', season: 'all', pickOpen: false, pickQ: '',
  loc: 'all', pt: false, win: 'all', splits: [], todayOut: false, pos: 'ALL', team: 'ALL', q: '' };

const WX_STATS = {
  QB: [['pass_yds', 'Pass Yds', 'player_pass_yds'], ['pass_td', 'Pass TDs', 'player_pass_tds'], ['cmp', 'Completions', 'player_pass_completions'], ['rush_yds', 'Rush Yds', 'player_rush_yds'], ['rush_att', 'Rush Att', 'player_rush_attempts'], ['int', 'INTs', 'player_pass_interceptions']],
  RB: [['rush_yds', 'Rush Yds', 'player_rush_yds'], ['rush_att', 'Rush Att', 'player_rush_attempts'], ['rec_yds', 'Rec Yds', 'player_reception_yds'], ['rec', 'Receptions', 'player_receptions'], ['tgt', 'Targets', null], ['total_td', 'TDs', 'player_anytime_td']],
  WR: [['rec_yds', 'Rec Yds', 'player_reception_yds'], ['rec', 'Receptions', 'player_receptions'], ['tgt', 'Targets', null], ['total_td', 'TDs', 'player_anytime_td'], ['rush_yds', 'Rush Yds', 'player_rush_yds']],
};
WX_STATS.TE = WX_STATS.WR;
WX_STATS.K = [['total_td', 'TDs', null]];
const WX_FEATURED = ['josh-allen', 'jordan-love', 'caleb-williams', 'bo-nix', 'joe-burrow', 'saquon-barkley', 'james-cook', 'jamarr-chase', 'justin-jefferson'];
const WX_ENVS = [['all', 'All'], ['outdoor', 'Outdoor Only'], ['rain', 'Rain'], ['snow', 'Snow'], ['rainsnow', 'Rain / Snow'], ['dome', 'Dome']];

function loadWx(){
  if(WX || WX_LOADING) return;
  WX_LOADING = true;
  fetch('nfl_weather.json?t=' + Date.now(), { cache: 'no-store' })
    .then(r => { if(!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => {
      const ix = {}; d.cols.forEach((c, i) => ix[c] = i);
      Object.keys(d.players).forEach(slug => {
        const p = d.players[slug];
        p.slug = slug;
        p.games = p.log.map(a => { const o = {}; d.cols.forEach((c, i) => o[c] = a[i]); return o; });
        delete p.log;
        p.games.forEach(wxTagGame);
      });
      WX = d; WX_LOADING = false;
      wxbLoad();
      wxpLoad();
      if(ST.view === 'weather') render();
    })
    .catch(err => { WX_LOADING = false; WX_ERR = String(err); if(ST.view === 'weather') render(); });
}

function wxPlayer(){
  if(!WX) return null;
  const ok = x => x && (x.games || []).length && wxInScope(x);
  if(!ok(WX.players[WXD.slug])){
    const f = WX_FEATURED.find(s => ok(WX.players[s]));
    WXD.slug = f || Object.keys(WX.players).find(s => ok(WX.players[s])) || WXD.slug;
  }
  return WX.players[WXD.slug] || null;
}
function wxStatDefs(p){ return WX_STATS[p.pos] || WX_STATS.WR; }
function wxStatDef(p){
  const defs = wxStatDefs(p);
  return defs.find(d => d[0] === WXD.stat) || defs[0];
}
function wxDefaultLine(p, def){
  const live = def[2] && p.lines ? p.lines[def[2]] : null;
  if(live !== null && live !== undefined) return Number(live);
  const vals = p.games.filter(g => g.s === 2026).map(g => Number(g[def[0]] || 0));
  if(!vals.length) return 0.5;
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return Math.max(0.5, Math.floor(avg) + 0.5);
}
function wxEnsureStat(p){
  const def = wxStatDef(p);
  if(WXD.stat !== def[0]){ WXD.stat = def[0]; WXD.lineTouched = false; }
  if(!WXD.lineTouched || WXD.line === null) WXD.line = wxDefaultLine(p, def);
  return def;
}

function wxIsIndoor(g){ return g.cond === 'dome' || g.roof === 'dome' || g.roof === 'closed'; }
function wxMatch(g){
  if(WXD.season !== 'all' && String(g.s) !== String(WXD.season)) return false;
  if(WXD.wind > 0){
    if(wxIsIndoor(g)) return false;
    if(g.wind === null || g.wind === undefined || g.wind < WXD.wind) return false;
  }
  if(WXD.tmax < 90){
    if(g.temp === null || g.temp === undefined || g.temp > WXD.tmax) return false;
  }
  const e = WXD.env;
  if(e === 'outdoor' && wxIsIndoor(g)) return false;
  if(e === 'rain' && g.cond !== 'rain') return false;
  if(e === 'snow' && g.cond !== 'snow') return false;
  if(e === 'rainsnow' && !(g.cond === 'rain' || g.cond === 'snow')) return false;
  if(e === 'dome' && !wxIsIndoor(g)) return false;
  return true;
}
function wxSplit(p, def){
  const key = def[0], line = Number(WXD.line);
  const pool = wxBasePool(p);
  const match = [], rest = [];
  pool.forEach(g => { (wxMatch(g) ? match : rest).push(g); });
  const agg = arr => {
    const n = arr.length;
    if(!n) return { n: 0, avg: null, hits: 0, hr: null };
    const sum = arr.reduce((a, g) => a + Number(g[key] || 0), 0);
    const hits = arr.filter(g => Number(g[key] || 0) > line).length;
    return { n, avg: sum / n, hits, hr: hits / n * 100 };
  };
  const m = agg(match), r = agg(rest), base = agg(pool);
  return { match, rest, m, r, base, pool };
}
function wxFilterActive(){ return WXD.wind > 0 || WXD.tmax < 90 || WXD.env !== 'all'; }
function wxBaseActive(){ return WXD.loc !== 'all' || WXD.pt || WXD.win !== 'all' || (WXD.splits || []).length > 0; }
function wxFilterLabel(){
  const bits = [];
  if(WXD.wind > 0) bits.push('Wind ≥ ' + WXD.wind + ' mph');
  if(WXD.tmax < 90) bits.push('Temp ≤ ' + WXD.tmax + '°F');
  const e = WX_ENVS.find(x => x[0] === WXD.env);
  if(WXD.env !== 'all' && e) bits.push(e[1]);
  if(WXD.season !== 'all') bits.push(WXD.season + ' season');
  bits.push.apply(bits, wxBaseBits());
  return bits.length ? bits.join(' · ') : 'All games';
}
const wx1 = v => (v === null || v === undefined || isNaN(v)) ? '—' : Number(v).toFixed(1);
function wxCondIcon(g){
  if(wxIsIndoor(g)) return '🏟️';
  if(g.cond === 'rain') return '🌧️';
  if(g.cond === 'snow') return '❄️';
  if(g.cond === 'cloudy') return '☁️';
  if(g.cond === 'clear') return '☀️';
  return '';
}
function wxCondLabel(g){
  if(wxIsIndoor(g)) return g.roof === 'closed' ? 'Roof closed' : 'Dome';
  if(g.cond_raw) return g.cond_raw.length > 26 ? g.cond_raw.slice(0, 25) + '…' : g.cond_raw;
  return { rain: 'Rain', snow: 'Snow', cloudy: 'Cloudy', clear: 'Clear' }[g.cond] || 'Not recorded';
}
function wxRoofLabel(g){
  return { outdoors: 'Outdoors', open: 'Roof open', closed: 'Roof closed', dome: 'Dome' }[g.roof] || (g.roof || '—');
}
function wxShortDate(d){
  const m = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const p = String(d || '').split('-');
  return p.length === 3 ? m[parseInt(p[1], 10) - 1] + ' ' + parseInt(p[2], 10) + " '" + p[0].slice(2) : d;
}
function wxTeamLogo(t){
  const L = DATA && DATA.teamLogos && DATA.teamLogos[t];
  return L && L.logo ? L.logo : '';
}

function wxForecastBadge(p){
  const u = WX.upcoming && WX.upcoming[p.game];
  if(!u) return '';
  const indoor = u.indoor;
  const icon = indoor ? '🏟️' : (u.cond === 'rain' ? '🌧️' : u.cond === 'snow' ? '❄️' : u.cond === 'cloudy' ? '☁️' : '☀️');
  const bits = [];
  if(indoor) bits.push('Dome');
  if(u.fc_cond) bits.push(indoor ? 'Outside: ' + u.fc_cond : u.fc_cond);
  if(u.fc_temp !== null && u.fc_temp !== undefined) bits.push(u.fc_temp + '°F');
  if(!indoor && u.fc_gust !== null && u.fc_gust !== undefined) bits.push('Gusts ' + u.fc_gust + ' mph');
  if(!indoor && u.fc_precip !== null && u.fc_precip !== undefined) bits.push(u.fc_precip + '% precip');
  return '<div class="wx-fc' + (u.cond === 'rain' || u.cond === 'snow' ? ' wet' : '') + '">' +
    '<span class="wx-fc-ic">' + icon + '</span>' +
    '<span><b>Week ' + esc(WX.meta.week) + ' forecast</b> · ' + esc(u.stadium || '') + '<br><span class="wx-fc-sub">' + esc(bits.join(' · ')) + '</span></span>' +
  '</div>';
}

function wxPickerHtml(p){
  const logo = wxTeamLogo(p.team);
  const chips = WX_FEATURED.filter(s => WX.players[s] && WX.players[s].games.length && wxListOk(WX.players[s])).map(s => {
    const q = WX.players[s];
    return '<button type="button" class="wx-chip' + (s === p.slug ? ' on' : '') + '" data-wx-pick="' + esc(s) + '">' +
      (q.headshot ? '<img src="' + esc(q.headshot) + '" alt="" loading="lazy">' : '') + esc(q.name) + '</button>';
  }).join('');
  return '<div class="wx-hero">' +
    '<div class="wx-hero-main">' +
      '<div class="wx-hs">' + avatarHtml(p.headshot, p.name, 'wx-hs-img') + (logo ? '<img class="wx-hs-logo" src="' + esc(logo) + '" alt="">' : '') + '</div>' +
      '<div class="wx-hero-id">' +
        '<div class="wx-kicker">🌦️ NFL Weather Lab · <span>Prototype</span></div>' +
        '<div class="wx-name">' + esc(p.name) + '</div>' +
        '<div class="wx-meta"><span class="wx-pos">' + esc(p.pos) + '</span> ' + esc(p.team) + ' · Week ' + esc(WX.meta.week) + ': ' + (p.home ? 'vs ' : '@ ') + esc(p.opp || '') + ' · ' + p.games.length + ' games logged (' + esc(WX.meta.seasons[0]) + '–' + esc(WX.meta.seasons[WX.meta.seasons.length - 1]) + ')</div>' +
        '<div class="wx-hero-acts no-capture">' +
          '<button type="button" class="wx-pick-btn no-capture" id="wx-pick-btn" aria-expanded="' + (WXD.pickOpen ? 'true' : 'false') + '">Change player ▾</button>' +
          '<button type="button" class="nfl-act-btn primary wx-copy-btn no-capture" id="wx-copy-btn" title="Copy this Weather card as an image">📷 Copy Image</button>' +
        '</div>' +
      '</div>' +
      wxForecastBadge(p) +
    '</div>' +
    '<div class="wx-picker no-capture" id="wx-picker"' + (WXD.pickOpen ? '' : ' hidden') + '>' +
      '<input type="search" id="wx-pick-q" placeholder="Search any Week ' + esc(WX.meta.week) + ' player…" value="' + esc(WXD.pickQ) + '" autocomplete="off">' +
      '<div class="wx-pick-list" id="wx-pick-list">' + wxPickListHtml() + '</div>' +
    '</div>' +
    '<div class="wx-chips no-capture"><span class="wx-chips-lbl">Featured</span>' + chips + '</div>' +
  '</div>';
}
function wxPickListHtml(){
  const q = WXD.pickQ.trim().toLowerCase();
  const list = Object.values(WX.players).filter(x => x.games.length && wxListOk(x) && (!q || x.name.toLowerCase().includes(q) || x.team.toLowerCase() === q || x.pos.toLowerCase() === q));
  list.sort((a, b) => a.name.localeCompare(b.name));
  if(!list.length) return '<div class="wx-pick-empty">No players match</div>';
  return list.map(x => '<button type="button" class="wx-pick-item' + (x.slug === WXD.slug ? ' on' : '') + '" data-wx-pick="' + esc(x.slug) + '">' +
    (x.headshot ? '<img src="' + esc(x.headshot) + '" alt="" loading="lazy">' : '') +
    '<span>' + esc(x.name) + '</span><small>' + esc(x.pos) + ' · ' + esc(x.team) + ' · ' + x.games.length + ' g</small></button>').join('');
}

function wxStatBarHtml(p, def){
  const pills = wxStatDefs(p).map(d => '<button type="button" class="wx-stat' + (d[0] === def[0] ? ' on' : '') + '" data-wx-stat="' + d[0] + '">' + esc(d[1]) + '</button>').join('');
  const live = def[2] && p.lines && p.lines[def[2]] !== undefined;
  return '<div class="wx-statbar no-capture">' +
    '<div class="wx-stats">' + pills + '</div>' +
    '<div class="wx-line">' +
      '<span class="wx-line-lbl">Prop Line</span>' +
      '<button type="button" class="wx-step" data-wx-line="-0.5" aria-label="Lower line">−0.5</button>' +
      '<input type="number" step="0.5" inputmode="decimal" id="wx-line-in" value="' + esc(WXD.line) + '" aria-label="Prop line">' +
      '<button type="button" class="wx-step" data-wx-line="0.5" aria-label="Raise line">+0.5</button>' +
      '<span class="wx-line-src">' + (live && !WXD.lineTouched ? 'Live line' : (live ? 'Edited · live ' + esc(p.lines[def[2]]) : 'Season avg line')) + '</span>' +
    '</div>' +
  '</div>';
}

function wxRangeFill(el, min, max, val, invert){
  const pct = (val - min) / (max - min) * 100;
  el.style.setProperty('--wx-fill', pct.toFixed(2) + '%');
}
function wxControlsHtml(){
  const windLbl = WXD.wind > 0 ? 'Wind ≥ ' + WXD.wind + ' mph' : 'Any Wind';
  const tempLbl = WXD.tmax < 90 ? 'Temp ≤ ' + WXD.tmax + '°F' : 'Any Temp';
  const tick = v => '<span style="left:' + (v / 25 * 100) + '%">' + (v === 25 ? '25+' : v) + '</span>';
  const tticks = [15, 32, 45, 60, 75, 90].map(v => '<span style="left:' + ((v - 15) / 75 * 100) + '%">' + (v === 90 ? 'Any' : v + '°') + '</span>').join('');
  const p0 = wxPlayer();
  const wp = v => { const ap = v > 0 && WXD.wind !== v && wxWindApplies(p0, v); return '<button type="button" class="wx-preset' + (WXD.wind === v ? ' on' : ap ? ' zs-applies' : '') + '"' + (ap ? ' title="' + esc(wxApplyTitle(p0, 'Wind ' + v + '+ mph')) + '"' : '') + ' data-wx-wind="' + v + '">' + (v === 0 ? 'Any' : v + '+') + '</button>'; };
  const tp = v => { const ap = v < 90 && WXD.tmax !== v && wxTempApplies(p0, v); return '<button type="button" class="wx-preset' + (WXD.tmax === v ? ' on' : ap ? ' zs-applies' : '') + '"' + (ap ? ' title="' + esc(wxApplyTitle(p0, 'Temp ≤ ' + v + '°F')) + '"' : '') + ' data-wx-temp="' + v + '">' + (v === 90 ? 'Any' : '≤ ' + v + '°F') + '</button>'; };
  const seasons = ['all'].concat(WX.meta.seasons.slice().reverse().map(String));
  return '<div class="wx-controls no-capture">' +
    '<div class="wx-ctl wx-ctl-wind">' +
      '<div class="wx-ctl-head"><span class="wx-ctl-title">💨 Wind Speed</span><output class="wx-readout' + (WXD.wind > 0 ? ' on' : '') + '" id="wx-wind-out">' + windLbl + '</output></div>' +
      '<input type="range" class="wx-range" id="wx-wind" min="0" max="25" step="1" value="' + WXD.wind + '" aria-label="Minimum wind speed (mph)">' +
      '<div class="wx-ticks">' + [0, 5, 10, 15, 20, 25].map(tick).join('') + '</div>' +
      '<div class="wx-presets">' + [0, 10, 15, 20].map(wp).join('') + '</div>' +
    '</div>' +
    '<div class="wx-ctl wx-ctl-temp">' +
      '<div class="wx-ctl-head"><span class="wx-ctl-title">🌡️ Max Temperature</span><output class="wx-readout' + (WXD.tmax < 90 ? ' on' : '') + '" id="wx-temp-out">' + tempLbl + '</output></div>' +
      '<input type="range" class="wx-range" id="wx-temp" min="15" max="90" step="1" value="' + WXD.tmax + '" aria-label="Maximum temperature (°F)">' +
      '<div class="wx-ticks">' + tticks + '</div>' +
      '<div class="wx-presets">' + [90, 45, 35].map(tp).join('') + '</div>' +
    '</div>' +
    '<div class="wx-ctl wx-ctl-env">' +
      '<div class="wx-ctl-head"><span class="wx-ctl-title">Conditions &amp; Environment</span></div>' +
      '<div class="wx-pills">' + WX_ENVS.map(e => '<button type="button" class="wx-pill' + (WXD.env === e[0] ? ' on' : wxEnvApplies(p0, e[0]) ? ' zs-applies' : '') + '"' + (WXD.env !== e[0] && wxEnvApplies(p0, e[0]) ? ' title="' + esc(wxApplyTitle(p0, e[1])) + '"' : '') + ' data-wx-env="' + e[0] + '">' + esc(e[1]) + '</button>').join('') + '</div>' +
      '<div class="wx-ctl-head wx-season-head"><span class="wx-ctl-title">Seasons</span></div>' +
      '<div class="wx-pills">' + seasons.map(s => '<button type="button" class="wx-pill' + (String(WXD.season) === s ? ' on' : '') + '" data-wx-season="' + s + '">' + (s === 'all' ? 'All Seasons' : s) + '</button>').join('') +
        '<button type="button" class="wx-pill wx-reset" data-wx-reset="1">↺ Reset</button></div>' +
    '</div>' +
  '</div>';
}

function wxSplitHtml(p, def, S){
  const unit = /yds/.test(def[0]) ? ' yds' : '';
  const active = wxFilterActive();
  const hrCls = hr => hr === null ? '' : (hr >= 60 ? ' good' : hr <= 40 ? ' bad' : '');
  let delta = '<span class="wx-delta flat">—</span>';
  if(active && S.m.avg !== null && S.r.avg !== null){
    const d = S.m.avg - S.r.avg;
    const cls = d > 0.05 ? 'up' : d < -0.05 ? 'down' : 'flat';
    delta = '<span class="wx-delta ' + cls + '">' + (d > 0 ? '+' : '') + d.toFixed(1) + unit + ' vs other games</span>';
  } else if(!active){
    delta = '<span class="wx-delta flat">Move a slider to compare</span>';
  }
  return '<div class="wx-split">' +
    '<div class="wx-sp wx-sp-match">' +
      '<div class="wx-sp-top"><span class="wx-sp-title">Matching Weather Games</span><span class="wx-sp-filter">' + esc(wxFilterLabel()) + '</span></div>' +
      '<div class="wx-sp-grid">' +
        '<div class="wx-kpi"><div class="wx-kpi-v" id="wx-m-n">' + S.m.n + '<small> of ' + S.pool.length + ' games</small></div><div class="wx-kpi-l">Games</div></div>' +
        '<div class="wx-kpi"><div class="wx-kpi-v" id="wx-m-avg">' + wx1(S.m.avg) + '</div><div class="wx-kpi-l">Avg ' + esc(def[1]) + '</div></div>' +
        '<div class="wx-kpi"><div class="wx-kpi-v' + hrCls(S.m.hr) + '" id="wx-m-hr">' + (S.m.hr === null ? '—' : Math.round(S.m.hr) + '%') + '</div><div class="wx-kpi-l">Over ' + esc(WXD.line) + ' · ' + S.m.hits + '/' + S.m.n + '</div></div>' +
        '<div class="wx-kpi wx-kpi-delta"><div class="wx-kpi-v" id="wx-m-delta">' + delta + '</div><div class="wx-kpi-l">Delta vs Rest</div></div>' +
      '</div>' +
    '</div>' +
    '<div class="wx-sp wx-sp-rest">' +
      '<div class="wx-sp-top"><span class="wx-sp-title">Excluded / Other Games</span><span class="wx-sp-filter">Baseline avg ' + wx1(S.base.avg) + '</span></div>' +
      '<div class="wx-sp-grid">' +
        '<div class="wx-kpi"><div class="wx-kpi-v" id="wx-r-n">' + S.r.n + '<small> games</small></div><div class="wx-kpi-l">Games</div></div>' +
        '<div class="wx-kpi"><div class="wx-kpi-v" id="wx-r-avg">' + wx1(S.r.avg) + '</div><div class="wx-kpi-l">Avg ' + esc(def[1]) + '</div></div>' +
        '<div class="wx-kpi"><div class="wx-kpi-v' + hrCls(S.r.hr) + '" id="wx-r-hr">' + (S.r.hr === null ? '—' : Math.round(S.r.hr) + '%') + '</div><div class="wx-kpi-l">Over ' + esc(WXD.line) + ' · ' + S.r.hits + '/' + S.r.n + '</div></div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

function wxChartHtml(p, def, S, width){
  const games = S.match.slice().sort((a, b) => a.d < b.d ? -1 : 1);
  if(!games.length){
    return '<div class="wx-empty"><div class="wx-empty-ic">🌬️</div><div class="wx-empty-t">0 games match ' + esc(wxFilterLabel()) + '</div><div class="wx-empty-s">Slide down to see more games</div><button type="button" class="wx-pill wx-reset no-capture" data-wx-reset="1">↺ Reset filters</button></div>';
  }
  const W = Math.max(300, width || 900);
  const narrow = W < 560;
  const H = narrow ? 290 : 340;
  const padL = 34, padR = 10, padT = 22, padB = narrow ? 70 : 76;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const line = Number(WXD.line);
  const vals = games.map(g => Number(g[def[0]] || 0));
  const maxV = Math.max(line * 1.25, ...vals, 1);
  const top = maxV * 1.12;
  const y = v => padT + plotH - (Math.max(0, v) / top) * plotH;
  const n = games.length;
  const slot = plotW / n;
  const bw = Math.max(3, Math.min(narrow ? 26 : 40, slot * 0.68));
  const showVals = slot >= 22;
  const labelEvery = slot >= 44 ? 1 : slot >= 24 ? 2 : slot >= 12 ? 4 : 0;
  const key = def[0];
  let s = '<svg class="wx-chart-svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Game log bar chart">';
  // gridlines
  const steps = 4;
  for(let i = 0; i <= steps; i++){
    const v = top * i / steps, yy = y(v);
    s += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '" class="wx-grid"/>';
    s += '<text x="' + (padL - 5) + '" y="' + (yy + 3).toFixed(1) + '" class="wx-axis" text-anchor="end">' + Math.round(v) + '</text>';
  }
  games.forEach((g, i) => {
    const v = Number(g[key] || 0);
    const cx = padL + slot * i + slot / 2;
    const over = v > line;
    const yy = y(v), bh = Math.max(1, padT + plotH - yy);
    const tip = g.d + ' ' + (g.ha === 'H' ? 'vs ' : '@ ') + g.opp + ' · ' + def[1] + ' ' + v + ' · ' + wxCondLabel(g) + (wxIsIndoor(g) ? '' : ' · wind ' + (g.wind === null ? '?' : g.wind + ' mph')) + ' · ' + (g.temp === null ? '?°' : g.temp + '°F');
    const gid = g.gid || '';
    s += '<g class="wx-bar wx-bar-click" data-wx-gid="' + esc(gid) + '" role="button" tabindex="0" aria-label="' + esc(tip + ' · open full game box score') + '">' +
      '<rect class="wx-bar-hit" fill="none" pointer-events="all" x="' + (padL + slot * i).toFixed(1) + '" y="' + padT + '" width="' + slot.toFixed(1) + '" height="' + (H - padT).toFixed(1) + '"/>' +
      '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + yy.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="' + Math.min(4, bw / 3).toFixed(1) + '" fill="' + (over ? '#22c55e' : '#ef4444') + '" class="' + (over ? 'wx-over' : 'wx-under') + '"/>';
    if(showVals) s += '<text x="' + cx.toFixed(1) + '" y="' + (yy - 4).toFixed(1) + '" class="wx-val ' + (over ? 'o' : 'u') + '" text-anchor="middle">' + v + '</text>';
    s += '</g>';
    const by = padT + plotH;
    if(labelEvery && (i % labelEvery === 0 || i === n - 1)){
      s += '<text x="' + cx.toFixed(1) + '" y="' + (by + 15) + '" class="wx-xl" text-anchor="middle">' + esc((g.ha === 'H' ? '' : '@') + g.opp) + '</text>';
      if(slot * labelEvery >= 40) s += '<text x="' + cx.toFixed(1) + '" y="' + (by + 27) + '" class="wx-xl dim" text-anchor="middle">' + esc(wxShortDate(g.d).replace(/ '\d\d$/, '')) + (g.pt ? ' P' : '') + '</text>';
    }
    const badgeY = by + (slot * labelEvery >= 40 || !labelEvery ? 44 : 42);
    if(slot >= 30){
      const windTxt = wxIsIndoor(g) ? 'dome' : (g.wind === null ? '—mph' : g.wind + 'mph');
      s += '<text x="' + cx.toFixed(1) + '" y="' + badgeY + '" class="wx-wx' + (!wxIsIndoor(g) && g.wind >= 15 ? ' windy' : '') + '" text-anchor="middle">' + esc(windTxt) + '</text>';
      s += '<text x="' + cx.toFixed(1) + '" y="' + (badgeY + 15) + '" class="wx-wx" text-anchor="middle">' + wxCondIcon(g) + (g.temp === null ? '' : ' ' + g.temp + '°') + '</text>';
    } else if(slot >= 11){
      s += '<text x="' + cx.toFixed(1) + '" y="' + badgeY + '" class="wx-wx sm' + (!wxIsIndoor(g) && g.wind >= 15 ? ' windy' : '') + '" text-anchor="middle">' + (wxIsIndoor(g) ? 'D' : (g.wind === null ? '' : g.wind)) + '</text>';
      if(g.cond === 'rain' || g.cond === 'snow') s += '<text x="' + cx.toFixed(1) + '" y="' + (badgeY + 13) + '" class="wx-wx sm" text-anchor="middle">' + wxCondIcon(g) + '</text>';
    }
  });
  // prop line
  const ly = y(line);
  s += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + ly.toFixed(1) + '" y2="' + ly.toFixed(1) + '" class="wx-line-prop"/>';
  s += '<text x="' + (W - padR - 2) + '" y="' + (ly - 4).toFixed(1) + '" class="wx-line-lbl prop" text-anchor="end">Line ' + esc(line) + '</text>';
  if(S.m.avg !== null){
    const ay = y(S.m.avg);
    s += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + ay.toFixed(1) + '" y2="' + ay.toFixed(1) + '" class="wx-line-avg"/>';
    s += '<text x="' + (padL + 2) + '" y="' + (ay - 4).toFixed(1) + '" class="wx-line-lbl avg">Avg ' + S.m.avg.toFixed(1) + '</text>';
  }
  s += '</svg>';
  return s;
}

function wxTableHtml(p, def, S){
  const games = S.match.slice().sort((a, b) => a.d < b.d ? 1 : -1);
  if(!games.length) return '<div class="wx-tbl-empty">No matching games for ' + esc(wxFilterLabel()) + '.</div>';
  const defs = wxStatDefs(p);
  const line = Number(WXD.line);
  const head = '<tr><th>Date</th><th>Season</th><th>Opp</th><th>Venue</th><th>Wind</th><th>Temp</th><th>Condition</th>' + defs.map(d => '<th class="num' + (d[0] === def[0] ? ' sel' : '') + '">' + esc(d[1]) + '</th>').join('') + '</tr>';
  const rows = games.map(g => {
    const v = Number(g[def[0]] || 0);
    return '<tr class="wx-row-click" data-wx-gid="' + esc(g.gid || '') + '" tabindex="0" role="button" title="Open full game box score">' +
      '<td class="nw">' + esc(g.d) + '</td>' +
      '<td class="nw">' + g.s + ' · ' + (g.pt ? 'P' : 'W') + g.w + '</td>' +
      '<td class="nw">' + (g.ha === 'H' ? 'vs ' : '@ ') + esc(g.opp) + '</td>' +
      '<td class="nw">' + esc(wxRoofLabel(g)) + '</td>' +
      '<td class="num' + (!wxIsIndoor(g) && g.wind >= 15 ? ' windy' : '') + '">' + (g.wind === null ? '—' : g.wind) + '</td>' +
      '<td class="num">' + (g.temp === null ? '—' : g.temp + '°') + '</td>' +
      '<td class="nw"><span class="wx-cond c-' + esc(wxIsIndoor(g) ? 'dome' : g.cond) + '">' + wxCondIcon(g) + ' ' + esc(wxCondLabel(g)) + '</span></td>' +
      defs.map(d => {
        const x = Number(g[d[0]] || 0);
        const cls = d[0] === def[0] ? (' sel ' + (x > line ? 'o' : 'u')) : '';
        return '<td class="num' + cls + '">' + x + '</td>';
      }).join('') +
    '</tr>';
  }).join('');
  return '<table class="wx-tbl" data-zss="weather"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table>';
}

/* ---- Week 16 StatRankings line / projection / edge strip (nfl_projections.json, lazy-loaded once) ---- */
let WXP = null, WXP_LOADING = false, WXP_ERR = null, WXP_IX = null;
const wxpNum = v => typeof v === 'number' && isFinite(v);
function wxpNorm(s){
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9 ]+/g, '').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '').replace(/\s+/g, '');
}
function wxpLoad(){
  if(WXP || WXP_LOADING) return;
  WXP_LOADING = true;
  fetch('nfl_projections.json?t=' + Date.now(), { cache: 'no-store' })
    .then(r => { if(!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => {
      const ix = { slug: {}, name: {}, bySlug: {} };
      (d.props || []).forEach(r => {
        if(!r || !r.slug) return;
        ix.slug[r.slug + '|' + r.prop_type] = r;
        (ix.bySlug[r.slug] = ix.bySlug[r.slug] || []).push(r);
      });
      (d.players || []).forEach(p => { if(p && p.slug && p.name) ix.name[wxpNorm(p.name) + '|' + (p.team || '')] = p.slug; });
      WXP = d; WXP_IX = ix; WXP_LOADING = false;
      if(ST.view === 'weather' && WX){
        const root = document.getElementById('panel-nfl');
        if(root && root.querySelector('#wx-results')) wxUpdateResults();
      }
    })
    .catch(err => { WXP_LOADING = false; WXP_ERR = String(err); });
}
function wxpSlug(p){
  if(!WXP_IX) return null;
  if(WXP_IX.bySlug[p.slug]) return p.slug;
  return WXP_IX.name[wxpNorm(p.name) + '|' + (p.team || '')] || null;
}
function wxpFmt(v){ return wxpNum(v) ? (Math.round(v * 10) / 10).toFixed(1) : ''; }
function wxpLineFmt(v){ return wxpNum(v) ? String(Math.round(v * 10) / 10) : ''; }
function wxpDiffFmt(v){ const r = Math.round(v * 10) / 10; return (r > 0 ? '+' : r < 0 ? '\u2212' : '') + Math.abs(r).toFixed(1); }
function wxProjHtml(p, def, S){
  if(!WXP){ if(!WXP_ERR) wxpLoad(); return WXP_ERR ? '' : '<div class="wx-proj wx-proj-load"><span class="wx-proj-k">Week ' + esc(WX.meta.week) + ' Line &amp; Projection</span><span class="wx-proj-muted">Loading\u2026</span></div>'; }
  const week = WXP.week || WX.meta.week;
  const pt = def[2];
  const slug = wxpSlug(p);
  const all = slug ? (WXP_IX.bySlug[slug] || []) : [];
  const row = (slug && pt) ? WXP_IX.slug[slug + '|' + pt] : null;
  const head = '<span class="wx-proj-k">Week ' + esc(week) + ' \u00b7 ' + esc(def[1]) + '</span>';
  if(!row || !wxpNum(row.line)){
    let msg;
    if(!pt) msg = 'No prop market for ' + esc(def[1]);
    else if(all.length){
      const labels = [];
      wxStatDefs(p).forEach(d => { if(d[2] && d[0] !== def[0] && all.some(r => r.prop_type === d[2] && wxpNum(r.line))) labels.push(d[1]); });
      msg = 'No line posted for this stat' + (labels.length ? ' \u00b7 lines posted: ' + esc(labels.join(', ')) : '');
    } else msg = 'No Week ' + esc(week) + ' lines posted for ' + esc(p.name);
    return '<div class="wx-proj wx-proj-none">' + head + '<span class="wx-proj-muted">' + msg + '</span></div>';
  }
  const line = row.line;
  const hasProj = wxpNum(row.proj);
  const cells = [];
  cells.push('<div class="wx-proj-c"><div class="wx-proj-l">Current Line</div><div class="wx-proj-v wx-proj-line">' + esc(wxpLineFmt(line)) + '</div></div>');
  if(hasProj){
    const diff = wxpNum(row.diff) ? row.diff : row.proj - line;
    const dcls = diff > 0.049 ? ' up' : diff < -0.049 ? ' down' : '';
    cells.push('<div class="wx-proj-c"><div class="wx-proj-l">SR Projection</div><div class="wx-proj-v">' + esc(wxpFmt(row.proj)) + '<small class="wx-proj-diff' + dcls + '">' + esc(wxpDiffFmt(diff)) + '</small></div></div>');
    if(wxpNum(row.edge) && (row.edge_side === 'o' || row.edge_side === 'u')){
      const over = row.edge_side === 'o';
      const e = Math.round(row.edge * 10) / 10;
      cells.push('<div class="wx-proj-c"><div class="wx-proj-l">Edge</div><div class="wx-proj-v"><span class="wx-proj-edge ' + (over ? 'o' : 'u') + '">' + (over ? 'Over' : 'Under') + ' ' + (e > 0 ? '+' : e < 0 ? '\u2212' : '') + Math.abs(e).toFixed(1) + '%</span></div></div>');
    } else {
      cells.push('<div class="wx-proj-c"><div class="wx-proj-l">Edge</div><div class="wx-proj-v wx-proj-muted">\u2014</div></div>');
    }
  } else {
    cells.push('<div class="wx-proj-c"><div class="wx-proj-l">SR Projection</div><div class="wx-proj-v wx-proj-pending">Proj pending</div></div>');
  }
  // Filtered weather average vs the posted line / projection.
  const avg = S && S.m ? S.m.avg : null;
  const cmp = [];
  if(wxpNum(avg)){
    const lbl = wxFilterActive() ? 'Weather avg ' : 'Avg ';
    const vl = avg - line;
    cmp.push('<span>' + lbl + '<b>' + esc(wxpFmt(avg)) + '</b> \u00b7 vs Line <b class="' + (vl > 0.049 ? 'up' : vl < -0.049 ? 'down' : '') + '">' + esc(wxpDiffFmt(vl)) + '</b></span>');
    if(hasProj){ const vp = avg - row.proj; cmp.push('<span>vs Proj <b class="' + (vp > 0.049 ? 'up' : vp < -0.049 ? 'down' : '') + '">' + esc(wxpDiffFmt(vp)) + '</b></span>'); }
  }
  const btns = [];
  const cur = Number(WXD.line);
  if(Math.abs(cur - line) > 0.001) btns.push('<button type="button" class="wx-proj-btn" data-wxp-use="' + esc(line) + '">Use Line ' + esc(wxpLineFmt(line)) + '</button>');
  else btns.push('<span class="wx-proj-inuse">Hit-rate line = ' + esc(wxpLineFmt(line)) + '</span>');
  if(hasProj){
    const pl = Math.round(row.proj * 2) / 2;
    if(Math.abs(cur - pl) > 0.001) btns.push('<button type="button" class="wx-proj-btn" data-wxp-use="' + esc(pl) + '">Use Proj ' + esc(wxpLineFmt(pl)) + '</button>');
  }
  return '<div class="wx-proj' + (hasProj ? '' : ' wx-proj-pend') + '">' +
    '<div class="wx-proj-head">' + head + (hasProj ? '<span class="wx-proj-src">StatRankings</span>' : '') + '</div>' +
    '<div class="wx-proj-grid">' + cells.join('') + '</div>' +
    (cmp.length || btns.length ? '<div class="wx-proj-foot">' + (cmp.length ? '<div class="wx-proj-cmp">' + cmp.join('') + '</div>' : '') + '<div class="wx-proj-btns no-capture">' + btns.join('') + '</div></div>' : '') +
  '</div>';
}

/* ---- Similar Weather: one-click filters matching the player's Week 16 forecast ---- */
let WX_SIM_PREV = null;
function wxSimilarPreset(p){
  const u = WX && WX.upcoming && WX.upcoming[p.game];
  if(!u) return null;
  const pr = { wind: 0, tmax: 90, env: 'all', bits: [] };
  if(u.indoor || u.roof === 'dome' || u.roof === 'closed'){
    pr.env = 'dome'; pr.bits.push('Dome / closed roof');
    return pr;
  }
  pr.env = 'outdoor'; pr.bits.push('Outdoor');
  if(u.cond === 'rain' || u.cond === 'snow'){ pr.env = u.cond; pr.bits.push(u.cond === 'rain' ? 'Rain' : 'Snow'); }
  // Logs record sustained wind, which runs well below forecast gusts, so step the minimum down from the gust (capped at 12 mph so the split keeps a usable sample).
  const gust = Number(u.fc_gust);
  if(u.fc_gust !== null && u.fc_gust !== undefined && isFinite(gust) && gust >= 10){
    pr.wind = Math.max(0, Math.min(12, Math.round(gust - 12)));
    pr.bits.push('Wind \u2265 ' + pr.wind + ' mph (forecast gusts ' + gust + ')');
  } else if(isFinite(gust)) pr.bits.push('Light wind (' + gust + ' mph gusts)');
  const t = Number(u.fc_temp);
  if(u.fc_temp !== null && u.fc_temp !== undefined && isFinite(t)){
    pr.tmax = Math.max(15, Math.min(90, Math.round(t + 10)));
    pr.bits.push(pr.tmax < 90 ? 'Temp \u2264 ' + pr.tmax + '\u00b0F (forecast ' + t + '\u00b0F)' : 'Forecast ' + t + '\u00b0F');
  }
  return pr;
}
function wxSimilarOn(p){
  const pr = wxSimilarPreset(p);
  return !!pr && WXD.wind === pr.wind && WXD.tmax === pr.tmax && WXD.env === pr.env;
}
function wxSimilarBarHtml(p){
  const pr = wxSimilarPreset(p);
  if(!pr) return '';
  const on = wxSimilarOn(p);
  const u = WX.upcoming[p.game];
  const fc = [];
  if(u.indoor) fc.push('Dome'); else if(u.fc_cond) fc.push(u.fc_cond);
  if(u.fc_temp !== null && u.fc_temp !== undefined) fc.push(u.fc_temp + '\u00b0F');
  if(!u.indoor && u.fc_gust !== null && u.fc_gust !== undefined) fc.push('gusts ' + u.fc_gust + ' mph');
  return '<div class="wx-simbar no-capture">' +
    '<button type="button" class="wx-similar' + (on ? ' on' : '') + '" id="wx-similar" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      '<span class="wx-similar-ic">\ud83c\udf26\ufe0f</span><span>Similar Weather</span><span class="wx-similar-state">' + (on ? 'ON \u00b7 tap to clear' : 'Match Week ' + esc(WX.meta.week) + ' forecast') + '</span>' +
    '</button>' +
    '<div class="wx-sim-note">' + (on ? '<b>Filtering to games like this week:</b> ' : '<b>Week ' + esc(WX.meta.week) + ' forecast:</b> ') +
      esc(on ? pr.bits.join(' \u00b7 ') : fc.join(' \u00b7 ')) + '</div>' +
  '</div>';
}
function wxSimilarSync(root){
  const p = wxPlayer(); if(!p) return;
  const b = root.querySelector('#wx-similar'); if(!b) return;
  const bar = b.closest('.wx-simbar');
  if(bar){ const tmp = document.createElement('div'); tmp.innerHTML = wxSimilarBarHtml(p); if(tmp.firstChild) bar.replaceWith(tmp.firstChild); }
  wxSimilarBind(root);
}
function wxSimilarToggle(){
  const p = wxPlayer(); if(!p) return;
  const pr = wxSimilarPreset(p); if(!pr) return;
  if(wxSimilarOn(p)){
    const prev = WX_SIM_PREV || { wind: 0, tmax: 90, env: 'all' };
    WXD.wind = prev.wind; WXD.tmax = prev.tmax; WXD.env = prev.env; WX_SIM_PREV = null;
  } else {
    WX_SIM_PREV = { wind: WXD.wind, tmax: WXD.tmax, env: WXD.env };
    WXD.wind = pr.wind; WXD.tmax = pr.tmax; WXD.env = pr.env;
  }
  wxUpdateResults();
}
function wxSimilarBind(root){
  const b = root.querySelector('#wx-similar');
  if(b) b.onclick = wxSimilarToggle;
}

/* ---- Copy Image for the Weather card (reuses Preview V1 html-to-image + headshot inlining) ---- */
function wxCopyImage(btn){
  const lab = document.querySelector('#panel-nfl #wx-lab');
  if(!lab || !window.ZS_COPY || !window.ZS_COPY.copyImage) return;
  let w = Math.max(340, Math.round(lab.getBoundingClientRect().width));
  const restore = [];
  const setStyle = (el, prop, val) => { restore.push([el, prop, el.style[prop]]); el.style[prop] = val; };
  // Phones: the game-log table scrolls sideways, so widen the capture just enough to show every column,
  // and redraw the chart at that width so it fills the image instead of sitting narrow on the left.
  const wrap = lab.querySelector('.wx-tbl-wrap'), tbl = wrap && wrap.querySelector('table.wx-tbl');
  if(tbl && tbl.scrollWidth > wrap.clientWidth + 1){
    w = Math.max(w, Math.min(1200, tbl.scrollWidth + 64));
    setStyle(wrap, 'overflow', 'visible');
    const chart = lab.querySelector('#wx-chart'), svg = chart && chart.querySelector('svg.wx-chart-svg');
    const p = wxPlayer();
    if(svg && p){
      const prevHtml = chart.innerHTML;
      restore.push([chart, '__html', prevHtml]);
      const def = wxEnsureStat(p);
      chart.innerHTML = wxChartHtml(p, def, wxSplit(p, def), w - 24);
    }
  }
  const undo = () => {
    restore.splice(0).forEach(([el, prop, val]) => { if(prop === '__html') el.innerHTML = val; else el.style[prop] = val; });
  };
  try { window.ZS_COPY.copyImage(lab, btn, w); } finally { setTimeout(undo, 400); }  // clone happens synchronously inside copyImage
}

function wxResultsHtml(p, def){
  const S = wxSplit(p, def);
  return wxProjHtml(p, def, S) +
    wxSplitHtml(p, def, S) +
    '<div class="wx-card wx-chart-card">' +
      '<div class="wx-card-head"><span class="wx-card-title">Game Log · ' + esc(def[1]) + '</span>' +
        '<span class="wx-legend"><i class="o"></i>Over ' + esc(WXD.line) + '<i class="u"></i>Under<i class="lp"></i>Prop line<i class="la"></i>Filtered avg</span>' +
        '<span class="wx-card-count" id="wx-chart-count">' + S.m.n + ' games · ' + esc(wxFilterLabel()) + '</span>' +
        '<span class="wx-box-cue no-capture">👆 Tap any bar or game row for full two-team box score</span></div>' +
      '<div class="wx-chart" id="wx-chart">' + wxChartHtml(p, def, S, wxChartWidth()) + '</div>' +
      '<div class="wx-chart-note">Oldest → newest (left to right). Wind shown in mph under each bar; teal = 15+ mph.</div>' +
    '</div>' +
    '<div class="wx-card">' +
      '<div class="wx-card-head"><span class="wx-card-title">Matching Game Log</span><span class="wx-card-count" id="wx-tbl-count">' + S.m.n + ' games</span>' +
        '<span class="wx-box-cue no-capture">👆 Tap any game row for full two-team box score</span></div>' +
      '<div class="wx-tbl-wrap" id="wx-tbl">' + wxTableHtml(p, def, S) + '</div>' +
    '</div>';
}
function wxChartWidth(){
  const el = document.querySelector('#panel-nfl #wx-chart');
  if(el && el.clientWidth) return el.clientWidth;
  const root = document.getElementById('panel-nfl');
  const w = root && root.clientWidth ? root.clientWidth : window.innerWidth;
  return Math.max(300, w - (window.innerWidth < 760 ? 26 : 36));
}

function renderWeather(){
  if(WX_ERR) return '<div class="wx-lab"><div class="wx-empty"><div class="wx-empty-t">Weather data failed to load</div><div class="wx-empty-s">' + esc(WX_ERR) + '</div></div></div>';
  if(!WX){ loadWx(); return '<div class="wx-lab"><div class="empty">Loading NFL weather history…</div></div>'; }
  const p = wxPlayer();
  if(!p) return '<div class="wx-lab"><div class="wx-empty"><div class="wx-empty-t">No weather logs available</div></div></div>';
  const def = wxEnsureStat(p);
  return wxSlateFiltersHtml() + '<div class="wx-lab" id="wx-lab">' +
    wxPickerHtml(p) +
    wxStatBarHtml(p, def) +
    wxBaseFiltersHtml(p) +
    wxSimilarBarHtml(p) +
    wxControlsHtml() +
    '<div id="wx-results">' + wxResultsHtml(p, def) + '</div>' +
    '<div class="wx-src">Game logs: ' + esc(WX.meta.sources.stats) + '. Game weather: ' + esc(WX.meta.sources.weather) + '. Week ' + esc(WX.meta.week) + ' forecast: ' + esc(WX.meta.sources.forecast) + '. Dome / closed-roof games count as 0 mph wind.</div>' +
  '</div>';
}

function wxUpdateResults(){
  const root = document.getElementById('panel-nfl');
  if(!root || !WX) return;
  const p = wxPlayer(); if(!p) return;
  const def = wxEnsureStat(p);
  const box = root.querySelector('#wx-results');
  if(box) box.innerHTML = wxResultsHtml(p, def);
  zssRefresh();
  const wo = root.querySelector('#wx-wind-out');
  if(wo){ wo.textContent = WXD.wind > 0 ? 'Wind ≥ ' + WXD.wind + ' mph' : 'Any Wind'; wo.classList.toggle('on', WXD.wind > 0); }
  const to = root.querySelector('#wx-temp-out');
  if(to){ to.textContent = WXD.tmax < 90 ? 'Temp ≤ ' + WXD.tmax + '°F' : 'Any Temp'; to.classList.toggle('on', WXD.tmax < 90); }
  root.querySelectorAll('[data-wx-wind]').forEach(b => b.classList.toggle('on', Number(b.dataset.wxWind) === WXD.wind));
  root.querySelectorAll('[data-wx-temp]').forEach(b => b.classList.toggle('on', Number(b.dataset.wxTemp) === WXD.tmax));
  root.querySelectorAll('[data-wx-env]').forEach(b => b.classList.toggle('on', b.dataset.wxEnv === WXD.env));
  root.querySelectorAll('[data-wx-season]').forEach(b => b.classList.toggle('on', b.dataset.wxSeason === String(WXD.season)));
  const ws = root.querySelector('#wx-wind'); if(ws && Number(ws.value) !== WXD.wind) ws.value = WXD.wind;
  const ts = root.querySelector('#wx-temp'); if(ts && Number(ts.value) !== WXD.tmax) ts.value = WXD.tmax;
  [ws, ts].forEach(el => { if(el) wxRangeFill(el, Number(el.min), Number(el.max), Number(el.value)); });
  wxBindResults(root);
  wxSimilarSync(root);
}
function wxReset(){ WXD.wind = 0; WXD.tmax = 90; WXD.env = 'all'; WXD.season = 'all'; WXD.loc = 'all'; WXD.pt = false; WXD.win = 'all'; WXD.splits = []; WXD.todayOut = false; render(); }
function wxSelectPlayer(slug){
  if(!WX || !WX.players[slug]) return;
  WXD.slug = slug; WXD.stat = null; WX_SIM_PREV = null; WXD.splits = []; WXD.todayOut = false; WXD.q = ''; WXD.lineTouched = false; WXD.line = null; WXD.pickOpen = false; WXD.pickQ = '';
  try { history.replaceState(null, '', '#nfl/weather&p=' + encodeURIComponent(slug)); } catch(e){}
  render();
}
let wxbDelegated = false;
function wxbFromEvent(ev){
  // Resolve the clicked bar/row. If the event target is the bare SVG (e.g. the bar moved under the pointer
  // between press and release), fall back to whatever sits under the pointer now, then to the column's x position.
  let t = ev.target && ev.target.closest ? ev.target.closest('[data-wx-gid]') : null;
  if(t) return t;
  const chart = ev.target && ev.target.closest ? ev.target.closest('#wx-chart') : null;
  if(!chart || typeof ev.clientX !== 'number') return null;
  const u = document.elementFromPoint(ev.clientX, ev.clientY);
  t = u && u.closest ? u.closest('#wx-chart [data-wx-gid]') : null;
  if(t) return t;
  const svg = chart.querySelector('svg.wx-chart-svg');
  if(!svg) return null;
  const bars = [...svg.querySelectorAll('.wx-bar-click')];
  for(const g of bars){
    const h = g.querySelector('.wx-bar-hit'); if(!h) continue;
    const r = h.getBoundingClientRect();
    if(ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) return g;
  }
  return null;
}
function wxbDelegate(){
  if(wxbDelegated) return;
  wxbDelegated = true;
  // Don't let a mouse/touch press focus the SVG <g> (focus can scroll the page); keyboard focus still works.
  document.addEventListener('mousedown', ev => {
    const t = ev.target && ev.target.closest ? ev.target.closest('#wx-results [data-wx-gid]') : null;
    if(t) ev.preventDefault();
  }, true);
  document.addEventListener('click', ev => {
    const inWx = ev.target && ev.target.closest ? ev.target.closest('#wx-results') : null;
    if(!inWx) return;
    const t = wxbFromEvent(ev);
    if(!t) return;
    const gid = t.getAttribute('data-wx-gid');
    if(!gid) return;
    ev.stopPropagation();
    wxbOpen(gid);
  });
  document.addEventListener('keydown', ev => {
    if(ev.key !== 'Enter' && ev.key !== ' ') return;
    const t = ev.target && ev.target.closest ? ev.target.closest('#wx-results [data-wx-gid]') : null;
    if(!t || !t.getAttribute('data-wx-gid')) return;
    ev.preventDefault();
    wxbOpen(t.getAttribute('data-wx-gid'));
  });
}
function wxBindResults(root){
  root.querySelectorAll('#wx-results [data-wx-reset]').forEach(b => { b.onclick = wxReset; });
  root.querySelectorAll('#wx-results [data-wxp-use]').forEach(b => { b.onclick = () => {
    const v = parseFloat(b.dataset.wxpUse); if(isNaN(v)) return;
    WXD.line = v; WXD.lineTouched = true;
    const inp = root.querySelector('#wx-line-in'); if(inp) inp.value = WXD.line;
    const src = root.querySelector('.wx-line-src'); if(src) src.textContent = 'Edited';
    wxUpdateResults();
  }; });
  wxbDelegate();
  if(WX) wxbLoad().catch(() => {});
}
let wxResizeBound = false;
function bindWeather(root){
  const lab = root.querySelector('#wx-lab');
  if(!lab || !WX) return;
  const wind = lab.querySelector('#wx-wind');
  const temp = lab.querySelector('#wx-temp');
  if(wind){
    wxRangeFill(wind, 0, 25, WXD.wind);
    wind.addEventListener('input', () => { WXD.wind = Number(wind.value); wxRangeFill(wind, 0, 25, WXD.wind); wxUpdateResults(); });
  }
  if(temp){
    wxRangeFill(temp, 15, 90, WXD.tmax);
    temp.addEventListener('input', () => { WXD.tmax = Number(temp.value); wxRangeFill(temp, 15, 90, WXD.tmax); wxUpdateResults(); });
  }
  lab.querySelectorAll('[data-wx-wind]').forEach(b => b.addEventListener('click', () => { WXD.wind = Number(b.dataset.wxWind); wxUpdateResults(); }));
  lab.querySelectorAll('[data-wx-temp]').forEach(b => b.addEventListener('click', () => { WXD.tmax = Number(b.dataset.wxTemp); wxUpdateResults(); }));
  lab.querySelectorAll('[data-wx-env]').forEach(b => b.addEventListener('click', () => { WXD.env = b.dataset.wxEnv; wxUpdateResults(); }));
  lab.querySelectorAll('[data-wx-season]').forEach(b => b.addEventListener('click', () => { WXD.season = b.dataset.wxSeason; wxUpdateResults(); }));
  lab.querySelectorAll('.wx-controls [data-wx-reset]').forEach(b => b.addEventListener('click', wxReset));
  lab.querySelectorAll('[data-wx-stat]').forEach(b => b.addEventListener('click', () => { WXD.stat = b.dataset.wxStat; WXD.lineTouched = false; WXD.line = null; render(); }));
  lab.querySelectorAll('[data-wx-line]').forEach(b => b.addEventListener('click', () => {
    WXD.line = Math.max(0, Math.round((Number(WXD.line) + Number(b.dataset.wxLine)) * 2) / 2); WXD.lineTouched = true;
    const inp = lab.querySelector('#wx-line-in'); if(inp) inp.value = WXD.line;
    const src = lab.querySelector('.wx-line-src'); if(src) src.textContent = 'Edited';
    wxUpdateResults();
  }));
  const li = lab.querySelector('#wx-line-in');
  if(li) li.addEventListener('input', () => { const v = parseFloat(li.value); if(!isNaN(v)){ WXD.line = v; WXD.lineTouched = true; wxUpdateResults(); } });
  const pb = lab.querySelector('#wx-pick-btn');
  const picker = lab.querySelector('#wx-picker');
  if(pb && picker) pb.addEventListener('click', () => {
    WXD.pickOpen = picker.hidden; picker.hidden = !picker.hidden; pb.setAttribute('aria-expanded', String(!picker.hidden));
    if(!picker.hidden){ const q = picker.querySelector('#wx-pick-q'); if(q) q.focus(); }
  });
  const pq = lab.querySelector('#wx-pick-q');
  if(pq) pq.addEventListener('input', () => { WXD.pickQ = pq.value; const l = lab.querySelector('#wx-pick-list'); if(l){ l.innerHTML = wxPickListHtml(); wxBindPicks(lab); } });
  wxBindPicks(lab);
  wxBindResults(root);
  wxSimilarBind(root);
  wxBindBase(root);
  const cb = lab.querySelector('#wx-copy-btn');
  if(cb) cb.addEventListener('click', () => wxCopyImage(cb));
  if(!wxResizeBound){
    wxResizeBound = true;
    let lw = window.innerWidth, t = 0;
    window.addEventListener('resize', () => {
      if(window.innerWidth === lw) return;
      lw = window.innerWidth;
      clearTimeout(t);
      t = setTimeout(() => { if(ST.view === 'weather' && WX) wxUpdateResults(); }, 150);
    });
  }
}


/* ==================== ZS54: Weather slate filters + base NFL filters on the Weather player view ==================== */
/* Weather log rows store pt = 1 for PLAYOFF games (shown as "P"), not primetime. Primetime comes from the
   pt / pt_slot tags on the nfl_data.json game logs, joined by season + week + season type + team + opponent
   (dates differ by a day for some rows, so dates are not used for the join). Nothing is fabricated: a row with
   no matching nfl_data game would stay untagged (currently every row matches). */
let WX_TAG_IX = null;
function wxTagIndex(){
  if(WX_TAG_IX) return WX_TAG_IX;
  const src = SLATE_DATA.players || (DATA && DATA.players) || {};
  const ix = {};
  Object.values(src).forEach(tp => (tp.games || []).forEach(g => {
    const st = g.season_type === 'POST' ? 'POST' : 'REG';
    const k = [g.season, g.week, st, g.team, g.opp].join('|');
    const cur = ix[k] || (ix[k] = { prime: false, slot: '' });
    if(g.pt === true){ cur.prime = true; cur.slot = g.pt_slot || cur.slot; }
  }));
  WX_TAG_IX = ix;
  return ix;
}
function wxStOf(g){ return g.pt ? 'POST' : 'REG'; }
function wxTagGame(g){
  const hit = wxTagIndex()[[g.s, g.w, wxStOf(g), g.tm, g.opp].join('|')];
  g.prime = !!(hit && hit.prime);
  g.prime_slot = hit ? (hit.slot || '') : '';
  g.team = g.tm;
  g.home = g.ha === 'H';
  g.wk = g.s * 100 + (g.pt ? 50 : 0) + Number(g.w || 0);
}
function wxGameOfPlayer(p){
  if(!p) return null;
  return slateGames().find(g => g.external_game_id === p.game) || gameOfTeam(p.team) || null;
}
function wxScopeGames(){
  const g = selectedGame();
  if(g) return [g];
  if(slatePrimetimeOn()) return primetimeGames();
  return null; // all games
}
function wxInScope(p){
  const gs = wxScopeGames();
  if(!gs || !p) return true;
  return gs.some(g => (p.game && g.external_game_id === p.game) || p.team === g.away || p.team === g.home);
}
function wxListOk(x){
  if(!wxInScope(x)) return false;
  if(WXD.pos !== 'ALL' && x.pos !== WXD.pos) return false;
  if(WXD.team !== 'ALL' && x.team !== WXD.team) return false;
  const q = (WXD.q || '').trim().toLowerCase();
  if(q && !(x.name.toLowerCase().includes(q) || x.team.toLowerCase() === q || x.pos.toLowerCase() === q)) return false;
  return true;
}
function wxScopeTeams(){
  const gs = wxScopeGames() || slateGames();
  return gs.flatMap(g => [g.away, g.home]);
}
function wxSlateFiltersHtml(){
  if(!WX || !isMultiSlate()) return '';
  const teams = wxScopeTeams();
  if(WXD.team !== 'ALL' && !teams.includes(WXD.team)) WXD.team = 'ALL';
  const inScope = Object.values(WX.players).filter(x => x.games.length && wxInScope(x));
  const posList = ['QB', 'RB', 'WR', 'TE', 'K'].filter(ps => inScope.some(x => x.pos === ps));
  if(WXD.pos !== 'ALL' && !posList.includes(WXD.pos)) WXD.pos = 'ALL';
  const shown = inScope.filter(wxListOk).length;
  const gs = wxScopeGames();
  const scopeLbl = gs ? (slatePrimetimeOn() && !selectedGame() ? PT_MOON + ' Primetime · ' : '') + gs.map(g => g.away + ' @ ' + g.home).join(', ') : 'All ' + slateGames().length + ' games';
  const logo = t => { const u = wxTeamLogo(t); return u ? '<img src="' + esc(u) + '" alt="">' : ''; };
  return '<div class="wx-slate-filters no-capture" id="wx-slate-filters">' +
    '<div class="wx-sf-search"><span class="ico">⌕</span><input type="search" id="wx-sf-q" placeholder="Search player name…" value="' + esc(WXD.q) + '" autocomplete="off" aria-label="Search Weather players"></div>' +
    '<div class="wx-sf-row" role="group" aria-label="Position"><span class="wx-sf-lbl">Position</span>' +
      '<button type="button" class="wx-sf-bub' + (WXD.pos === 'ALL' ? ' on' : '') + '" data-wx-pos="ALL">All Positions</button>' +
      posList.map(ps => '<button type="button" class="wx-sf-bub' + (WXD.pos === ps ? ' on' : '') + '" data-wx-pos="' + ps + '">' + ps + '</button>').join('') +
    '</div>' +
    '<div class="wx-sf-row" role="group" aria-label="Team"><span class="wx-sf-lbl">Team</span>' +
      '<button type="button" class="wx-sf-bub' + (WXD.team === 'ALL' ? ' on' : '') + '" data-wx-team="ALL">All Teams</button>' +
      teams.map(t => '<button type="button" class="wx-sf-bub wx-sf-team' + (WXD.team === t ? ' on' : '') + '" data-wx-team="' + esc(t) + '">' + logo(t) + esc(t) + '</button>').join('') +
    '</div>' +
    '<div class="wx-sf-note"><b>' + shown + '</b> player' + (shown === 1 ? '' : 's') + ' · ' + scopeLbl + ' · pick one below or with Change player</div>' +
    '<div class="wx-sf-results" id="wx-sf-results"' + ((WXD.q || '').trim() ? '' : ' hidden') + '>' + wxSfResultsHtml() + '</div>' +
  '</div>';
}
function wxSfResultsHtml(){
  if(!WX) return '';
  const list = Object.values(WX.players).filter(x => x.games.length && wxListOk(x)).sort((a, b) => a.name.localeCompare(b.name));
  if(!list.length) return '<div class="wx-pick-empty">No players match</div>';
  return list.slice(0, 60).map(x => '<button type="button" class="wx-pick-item' + (x.slug === WXD.slug ? ' on' : '') + '" data-wx-pick="' + esc(x.slug) + '">' +
    (x.headshot ? '<img src="' + esc(x.headshot) + '" alt="" loading="lazy">' : '') +
    '<span>' + esc(x.name) + '</span><small>' + esc(x.pos) + ' · ' + esc(x.team) + ' · ' + x.games.length + ' g</small></button>').join('');
}

/* ---- With / Without (same rules as the player chart, keyed by season + week so off-by-one dates still line up) ---- */
let WX_WK_IX = null;
function wxWeekIndex(){
  if(WX_WK_IX) return WX_WK_IX;
  const src = SLATE_DATA.players || (DATA && DATA.players) || {};
  const played = {}, teamWeeks = {};
  Object.keys(src).forEach(slug => {
    const tp = src[slug];
    (tp.games || []).forEach(g => {
      const st = g.season_type === 'POST' ? 'POST' : 'REG';
      const wk = g.season * 100 + (st === 'POST' ? 50 : 0) + Number(g.week || 0);
      const pk = slug + '|' + g.team;
      (played[pk] || (played[pk] = new Set())).add(wk);
      (teamWeeks[g.team] || (teamWeeks[g.team] = new Set())).add(wk);
    });
  });
  const info = {};
  Object.keys(played).forEach(pk => {
    const arr = [...played[pk]].sort((a, b) => a - b);
    info[pk] = { played: played[pk], first: arr[0], last: arr[arr.length - 1] };
  });
  WX_WK_IX = { info, teamWeeks };
  return WX_WK_IX;
}
function wxOtherInfo(slug, team){
  const ix = wxWeekIndex();
  const inf = ix.info[slug + '|' + team];
  if(!inf) return null;
  return { played: inf.played, first: inf.first, last: inf.last, teamWeeks: ix.teamWeeks[team] || new Set() };
}
function wxMateStatus(info, g){
  if(!info || g.wk === undefined) return null;
  if(g.wk < info.first || g.wk > info.last) return null;
  if(!info.teamWeeks.has(g.wk)) return null;
  return info.played.has(g.wk) ? 'with' : 'without';
}
function wxSplitStatus(p, split, g){
  if(!split || !g) return null;
  if(split.kind === 'opp'){
    const oppTeam = nflTeamOf(split.slug) || p.opp;
    if(g.opp !== oppTeam) return null;
    return wxMateStatus(wxOtherInfo(split.slug, oppTeam), g);
  }
  return wxMateStatus(wxOtherInfo(split.slug, g.tm || p.team), g);
}
function wxCoverage(p, games, slug, kind){
  let w = 0, wo = 0;
  const split = { slug, kind };
  games.forEach(g => { const st = wxSplitStatus(p, split, g); if(st === 'with') w++; else if(st === 'without') wo++; });
  return { with: w, without: wo, covered: w + wo };
}
function wxRoster(team){
  const src = SLATE_DATA.players || (DATA && DATA.players) || {};
  return Object.values(src).filter(tp => tp.team === team && (tp.games || []).length).map(tp => ({ slug: tp.slug, name: tp.name }));
}
function wxTeammateOptions(p, games){
  const out = [];
  wxRoster(p.team).forEach(tp => {
    if(tp.slug === p.slug) return;
    const c = wxCoverage(p, games, tp.slug, 'tm');
    if(c.covered) out.push({ slug: tp.slug, name: tp.name, with: c.with, without: c.without, covered: c.covered });
  });
  return out.sort((a, b) => b.without - a.without || b.covered - a.covered || a.name.localeCompare(b.name));
}
function wxOpponentOptions(p, games){
  const out = [];
  wxRoster(p.opp).forEach(tp => {
    const c = wxCoverage(p, games, tp.slug, 'opp');
    if(c.covered) out.push({ slug: tp.slug, name: tp.name, with: c.with, without: c.without, covered: c.covered });
  });
  return out.sort((a, b) => b.without - a.without || b.covered - a.covered || a.name.localeCompare(b.name));
}
function wxAsDataPlayer(p){
  const dp = (DATA && DATA.players && DATA.players[p.slug]) || {};
  return { slug: p.slug, team: p.team, opponent: p.opp, game_id: dp.game_id };
}
function wxOutSlugs(p){ try { return nflOutSlugs(wxAsDataPlayer(p)); } catch(e){ return []; } }
function wxTodayOutActive(p){
  const outs = wxOutSlugs(p);
  if(!outs.length) return false;
  return outs.every(o => WXD.splits.some(s => s.slug === o.slug && s.mode === 'without'));
}
function wxApplySplits(games){
  const sp = WXD.splits || [];
  if(!sp.length) return games;
  const p = wxPlayer();
  return games.filter(g => sp.every(s => wxSplitStatus(p, s, g) === s.mode));
}
function wxNewestFirst(a, b){ return (b.d || '') < (a.d || '') ? -1 : (b.d || '') > (a.d || '') ? 1 : 0; }
function wxLocPtPool(p){
  let gs = p.games.filter(g => WXD.season === 'all' || String(g.s) === String(WXD.season));
  if(WXD.loc === 'home') gs = gs.filter(g => g.ha === 'H');
  else if(WXD.loc === 'away') gs = gs.filter(g => g.ha === 'A');
  if(WXD.pt) gs = gs.filter(g => g.prime === true);
  return gs;
}
function wxBasePool(p){
  let gs = wxApplySplits(wxLocPtPool(p));
  if(WXD.win === 'h2h') gs = gs.filter(g => g.opp === p.opp);
  if(WXD.win === 'l5' || WXD.win === 'l10') gs = gs.slice().sort(wxNewestFirst).slice(0, WXD.win === 'l5' ? 5 : 10);
  return gs;
}
function wxBaseBits(){
  const bits = [];
  if(WXD.loc === 'home') bits.push('Home');
  if(WXD.loc === 'away') bits.push('Away');
  if(WXD.pt) bits.push(PT_MOON + ' Primetime');
  if(WXD.win === 'l5') bits.push('L5');
  if(WXD.win === 'l10') bits.push('L10');
  if(WXD.win === 'h2h') bits.push('H2H');
  (WXD.splits || []).forEach(s => bits.push((s.mode === 'with' ? 'With ' : 'Without ') + nflNameOf(s.slug) + (s.kind === 'opp' ? ' (Opp)' : '')));
  return bits;
}
function wxSplitControlsHtml(p, games, shown){
  WXD.splits = (WXD.splits || []).filter(s => getLogSafe(s.slug));
  const mateOpts = wxTeammateOptions(p, games);
  const oppOpts = wxOpponentOptions(p, games);
  const splits = WXD.splits;
  const outs = wxOutSlugs(p);
  const onOut = wxTodayOutActive(p);
  if(!mateOpts.length && !oppOpts.length && !outs.length && !splits.length) return '';
  let html = '<div class="zs-split wx-split-ctl" data-wx-split-scope="weather">';
  html += '<div class="zs-split-row">';
  if(mateOpts.length){
    html += '<span class="zs-split-ctl"><label for="wx-tm">Teammate</label>' +
      '<select id="wx-tm" class="nfl-sel" data-wx-split-kind="tm" aria-label="Add teammate With or Without split">' +
      '<option value="">Add teammate</option>' +
      mateOpts.filter(m => !splits.some(s => s.slug === m.slug)).map(m => '<option value="' + esc(m.slug) + '">' + esc(m.name) + '</option>').join('') +
      '</select></span>';
  }
  if(oppOpts.length){
    html += '<span class="zs-split-ctl"><label for="wx-opp">Opponent</label>' +
      '<select id="wx-opp" class="nfl-sel" data-wx-split-kind="opp" aria-label="Add opponent With or Without split">' +
      '<option value="">Add opponent</option>' +
      oppOpts.filter(m => !splits.some(s => s.slug === m.slug)).map(m => '<option value="' + esc(m.slug) + '">' + esc(m.name) + '</option>').join('') +
      '</select></span>';
  }
  if(outs.length) html += '<button type="button" class="zs-today-out' + (onOut ? ' on' : '') + '" data-wx-today-out="1" aria-pressed="' + onOut + '">Today\'s Out</button>';
  if(splits.length) html += '<button type="button" class="zs-split-clear" data-wx-split-clear="1">Clear</button>';
  html += '</div>';
  if(splits.length === 1){
    const sp = splits[0];
    const pool = sp.kind === 'opp' ? oppOpts : mateOpts;
    const sel = pool.find(m => m.slug === sp.slug) || { with: 0, without: 0, covered: 0, name: nflNameOf(sp.slug) };
    html += '<div class="zs-split-row"><span class="nfl-seg zs-mate-mode">' +
      '<button type="button" data-wx-split-mode="with" data-wx-split-slug="' + esc(sp.slug) + '" class="' + (sp.mode === 'with' ? 'on' : '') + '">With <span>' + sel.with + '</span></button>' +
      '<button type="button" data-wx-split-mode="without" data-wx-split-slug="' + esc(sp.slug) + '" class="' + (sp.mode === 'without' ? 'on' : '') + '">Without <span>' + sel.without + '</span></button>' +
      '</span><span class="zs-split-n">' + esc(sel.name) + (sp.kind === 'opp' ? ' · Opp' : '') + ' · ' + sel.covered + ' covered games · showing ' + shown + '</span>' +
      '<button type="button" class="zs-split-clear" data-wx-split-remove="' + esc(sp.slug) + '">Remove</button></div>';
  } else if(splits.length > 1){
    html += '<div class="zs-split-chips">' + splits.map(sp => {
      const nm = nflNameOf(sp.slug);
      return '<span class="zs-split-chip ' + sp.mode + (sp.kind === 'opp' ? ' opp' : '') + '">' +
        '<button type="button" data-wx-split-toggle="' + esc(sp.slug) + '" title="Toggle With / Without">' +
        (sp.mode === 'with' ? 'With ' : 'Without ') + esc(nm) + (sp.kind === 'opp' ? ' <small>Opp</small>' : '') +
        '</button><button type="button" class="zs-split-x" data-wx-split-remove="' + esc(sp.slug) + '" aria-label="Remove ' + esc(nm) + '">×</button></span>';
    }).join('') + '</div>';
    html += '<div class="zs-split-n">Showing ' + shown + ' games matching every chip</div>';
  }
  html += '</div>';
  return html;
}
function wxBaseFiltersHtml(p){
  const up = wxGameOfPlayer(p);
  const upPT = isPrimetimeGame(up);
  const locAp = k => WXD.loc !== k && ((k === 'home' && p.home === true) || (k === 'away' && p.home === false));
  const ptAp = upPT && !WXD.pt;
  const locPt = wxLocPtPool(p);
  const ptN = locPt.filter(g => g.prime).length;
  const wins = [['all', 'All Games'], ['l5', 'L5'], ['l10', 'L10'], ['h2h', 'H2H vs ' + (p.opp || '')]];
  const pool = wxBasePool(p);
  return '<div class="wx-base no-capture" id="wx-base">' +
    '<div class="wx-base-row">' +
      '<span class="wx-base-lbl">Game Filters</span>' +
      '<div class="nfl-seg wx-loc">' +
        [['all', 'All'], ['home', 'Home'], ['away', 'Away']].map(([k, lbl]) => {
          const ap = locAp(k);
          return '<button type="button" data-wx-loc="' + k + '" class="' + (WXD.loc === k ? 'on' : ap ? 'zs-applies' : '') + '"' + (ap ? ' title="' + esc(p.name) + ' is ' + (p.home ? 'home' : 'away') + ' this week — click to filter ' + lbl + ' games"' : '') + '>' + lbl + '</button>';
        }).join('') +
      '</div>' +
      '<button type="button" class="nfl-pt-toggle' + (WXD.pt ? ' on' : ptAp ? ' zs-applies' : '') + '" data-wx-pt="1" aria-pressed="' + WXD.pt + '" title="' + (ptAp ? 'This week\'s game is Primetime — click to filter' : 'Show primetime games only (kickoff 7:00 PM ET or later), combined with All / Home / Away') + '">' + PT_MOON + ' Primetime</button>' +
      '<div class="wx-wins" role="group" aria-label="Sample window">' + wins.map(([k, lbl]) => '<button type="button" class="wx-pill' + (WXD.win === k ? ' on' : '') + '" data-wx-win="' + k + '">' + esc(lbl) + '</button>').join('') + '</div>' +
      '<span class="wx-base-count">' + pool.length + ' game' + (pool.length === 1 ? '' : 's') + (WXD.pt ? '' : ' · ' + ptN + ' primetime') + '</span>' +
    '</div>' +
    wxSplitControlsHtml(p, locPt.filter(g => WXD.win !== 'h2h' || g.opp === p.opp), pool.length) +
  '</div>';
}

/* ---- Gold "applies to this game" hints (unselected filters that match this week's game / forecast) ---- */
function wxUpcoming(p){ return (p && WX && WX.upcoming && WX.upcoming[p.game]) || null; }
function wxUpcomingIndoor(u){ return !!(u && (u.indoor || u.roof === 'dome' || u.roof === 'closed')); }
function wxEnvApplies(p, env){
  const u = wxUpcoming(p); if(!u || env === 'all') return false;
  const indoor = wxUpcomingIndoor(u);
  if(env === 'outdoor') return !indoor;
  if(env === 'dome') return indoor;
  if(indoor) return false;
  if(env === 'rain') return u.cond === 'rain';
  if(env === 'snow') return u.cond === 'snow';
  if(env === 'rainsnow') return u.cond === 'rain' || u.cond === 'snow';
  return false;
}
function wxWindApplies(p, v){
  const u = wxUpcoming(p); if(!u || wxUpcomingIndoor(u)) return false;
  const gust = Number(u.fc_gust);
  return u.fc_gust !== null && u.fc_gust !== undefined && isFinite(gust) && gust >= v;
}
function wxTempApplies(p, v){
  const u = wxUpcoming(p); if(!u) return false;
  const t = Number(u.fc_temp);
  return u.fc_temp !== null && u.fc_temp !== undefined && isFinite(t) && t <= v;
}
function wxApplyTitle(p, label){
  const u = wxUpcoming(p);
  const bits = [];
  if(u){
    if(wxUpcomingIndoor(u)) bits.push('Dome'); else if(u.fc_cond) bits.push(u.fc_cond);
    if(u.fc_temp !== null && u.fc_temp !== undefined) bits.push(u.fc_temp + '°F');
    if(!wxUpcomingIndoor(u) && u.fc_gust !== null && u.fc_gust !== undefined) bits.push('gusts ' + u.fc_gust + ' mph');
  }
  return 'This week\'s forecast' + (bits.length ? ' (' + bits.join(', ') + ')' : '') + ' matches ' + label + ' — click to filter';
}
function wxBindBase(root){
  const lab = root.querySelector('#wx-lab');
  if(!lab) return;
  lab.querySelectorAll('[data-wx-loc]').forEach(b => b.addEventListener('click', () => { WXD.loc = b.dataset.wxLoc; render(); }));
  lab.querySelectorAll('[data-wx-pt]').forEach(b => b.addEventListener('click', () => { WXD.pt = !WXD.pt; render(); }));
  lab.querySelectorAll('[data-wx-win]').forEach(b => b.addEventListener('click', () => { WXD.win = b.dataset.wxWin; render(); }));
  lab.querySelectorAll('[data-wx-split-kind]').forEach(sel => sel.addEventListener('change', () => {
    const slug = sel.value; if(!slug) return;
    if(!WXD.splits.some(s => s.slug === slug)) WXD.splits.push({ slug, mode: 'without', kind: sel.dataset.wxSplitKind === 'opp' ? 'opp' : 'tm' });
    render();
  }));
  lab.querySelectorAll('[data-wx-today-out]').forEach(b => b.addEventListener('click', () => {
    const p = wxPlayer(); if(!p) return;
    const outs = wxOutSlugs(p);
    if(wxTodayOutActive(p)){ const drop = new Set(outs.map(o => o.slug)); WXD.splits = WXD.splits.filter(s => !drop.has(s.slug)); }
    else outs.forEach(o => { const hit = WXD.splits.find(s => s.slug === o.slug); if(hit) hit.mode = 'without'; else WXD.splits.push({ slug: o.slug, mode: 'without', kind: o.kind }); });
    render();
  }));
  lab.querySelectorAll('[data-wx-split-clear]').forEach(b => b.addEventListener('click', () => { WXD.splits = []; render(); }));
  lab.querySelectorAll('[data-wx-split-remove]').forEach(b => b.addEventListener('click', () => { WXD.splits = WXD.splits.filter(s => s.slug !== b.dataset.wxSplitRemove); render(); }));
  lab.querySelectorAll('[data-wx-split-toggle]').forEach(b => b.addEventListener('click', () => { WXD.splits.forEach(s => { if(s.slug === b.dataset.wxSplitToggle) s.mode = s.mode === 'with' ? 'without' : 'with'; }); render(); }));
  lab.querySelectorAll('[data-wx-split-mode]').forEach(b => b.addEventListener('click', () => { WXD.splits.forEach(s => { if(s.slug === b.dataset.wxSplitSlug) s.mode = b.dataset.wxSplitMode === 'with' ? 'with' : 'without'; }); render(); }));
  const sf = root.querySelector('#wx-slate-filters');
  if(sf){
    sf.querySelectorAll('[data-wx-pos]').forEach(b => b.addEventListener('click', () => { WXD.pos = b.dataset.wxPos; render(); }));
    sf.querySelectorAll('[data-wx-team]').forEach(b => b.addEventListener('click', () => { WXD.team = b.dataset.wxTeam; render(); }));
    const q = sf.querySelector('#wx-sf-q');
    if(q) q.addEventListener('input', () => {
      WXD.q = q.value;
      const res = sf.querySelector('#wx-sf-results');
      if(res){ res.hidden = !WXD.q.trim(); res.innerHTML = wxSfResultsHtml(); wxBindPicks(res); }
      const note = sf.querySelector('.wx-sf-note b');
      if(note) note.textContent = String(Object.values(WX.players).filter(x => x.games.length && wxListOk(x)).length);
    });
    wxBindPicks(sf);
  }
}

function wxBindPicks(lab){
  lab.querySelectorAll('[data-wx-pick]').forEach(b => { b.onclick = () => wxSelectPlayer(b.dataset.wxPick); });
}


/* ==========================================================================
   NFL Weather — Full Game Box Score panel (click any chart bar / game-log row)
   Data: nfl_weather_boxes.json (nflverse weekly player stats + games.csv), lazy-loaded.
   ========================================================================== */
let WXB = null, WXB_P = null, WXB_ERR = null;
const WXBS = { gid: null, side: 'both', from: null, slug: null, scrollY: 0 };
function wxbLoad(){
  if(WXB) return Promise.resolve(WXB);
  if(WXB_P) return WXB_P;
  WXB_ERR = null;
  WXB_P = fetch('nfl_weather_boxes.json', { cache: 'default' })
    .then(r => { if(!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(d => { WXB = d; return d; })
    .catch(err => { WXB_P = null; WXB_ERR = String(err && err.message || err); throw err; });
  return WXB_P;
}
function wxbNorm(n){
  return String(n || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[.'\u2019]/g, '').replace(/[^a-z ]/g, ' ').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, ' ').split(/\s+/).filter(Boolean).join(' ');
}
let WXB_NAME_IX = null;
function wxbSlugFor(name, team){
  if(!WX) return null;
  if(!WXB_NAME_IX){
    WXB_NAME_IX = {};
    Object.keys(WX.players).forEach(sl => {
      const q = WX.players[sl];
      if(!(q.games || []).length) return;
      const k = wxbNorm(q.name);
      (WXB_NAME_IX[k] = WXB_NAME_IX[k] || []).push(sl);
    });
  }
  const c = WXB_NAME_IX[wxbNorm(name)] || [];
  if(!c.length) return null;
  if(c.length === 1) return c[0];
  return c.find(sl => (WX.players[sl].games || []).some(g => g.tm === team)) || c[0];
}
function wxbTeamName(t){
  try { return (DATA && DATA.teamLogos && DATA.teamLogos[t] && DATA.teamLogos[t].name) || t; } catch(e){ return t; }
}
function wxbRoofBadge(g){
  return { outdoors: 'Outdoors', open: 'Retractable · open', closed: 'Retractable · closed', dome: 'Dome' }[g.roof] || (g.roof || '');
}
function wxbIndoor(g){ return g.cond === 'dome' || g.roof === 'dome' || g.roof === 'closed'; }
function wxbLongDate(d){
  const dt = new Date(String(d) + 'T12:00:00');
  if(isNaN(dt)) return d;
  return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
function wxbWeatherBadges(g){
  const b = [];
  if(wxbIndoor(g)){
    b.push('<span class="wxb-badge dome">🏟️ ' + (g.roof === 'closed' ? 'Roof closed' : 'Dome') + '</span>');
    if(g.temp !== null && g.temp !== undefined) b.push('<span class="wxb-badge">🌡️ ' + g.temp + '°F</span>');
    b.push('<span class="wxb-badge">💨 0 mph wind</span>');
    return b.join('');
  }
  const ic = { rain: '🌧️', snow: '❄️', cloudy: '☁️', clear: '☀️' }[g.cond] || '🌤️';
  const raw = (g.cond_txt || '').split(' · ')[0] || ({ rain: 'Rain', snow: 'Snow', cloudy: 'Cloudy', clear: 'Clear' }[g.cond] || 'Outdoor');
  b.push('<span class="wxb-badge c-' + esc(g.cond) + '">' + ic + ' ' + esc(raw) + '</span>');
  b.push('<span class="wxb-badge' + (g.wind >= 15 ? ' windy' : '') + '">💨 ' + (g.wind === null || g.wind === undefined ? 'Wind n/a' : g.wind + ' mph wind') + '</span>');
  b.push('<span class="wxb-badge">🌡️ ' + (g.temp === null || g.temp === undefined ? 'Temp n/a' : g.temp + '°F') + '</span>');
  return b.join('');
}
function wxbPosBadge(pos){
  const p = String(pos || '').toUpperCase();
  const cls = { QB: 'qb', RB: 'rb', FB: 'rb', WR: 'wr', TE: 'te' }[p] || 'oth';
  return '<span class="wxb-pos p-' + cls + '">' + esc(p || '—') + '</span>';
}
function wxbEnsurePlayer(name, pos, team){
  if(!WX || !WXB) return null;
  const existing = wxbSlugFor(name, team);
  if(existing) return existing;
  const target = wxbNorm(name);
  if(!target) return null;
  const dynSlug = 'box-' + target.replace(/[^a-z0-9]+/g, '-');
  if(WX.players[dynSlug]) return dynSlug;
  const games = [];
  let latestTeam = team || '';
  let latestPos = pos || '';
  Object.keys(WXB.games).forEach(gid => {
    const g = WXB.games[gid];
    if(!g || !g.teams) return;
    Object.keys(g.teams).forEach(tm => {
      const tb = g.teams[tm];
      if(!tb) return;
      const pr = (tb.pass || []).find(r => wxbNorm(r[0]) === target);
      const rr = (tb.rush || []).find(r => wxbNorm(r[0]) === target);
      const cr = (tb.rec || []).find(r => wxbNorm(r[0]) === target);
      if(!pr && !rr && !cr) return;
      const pPos = (pr && pr[1]) || (rr && rr[1]) || (cr && cr[1]) || pos || '';
      const pass_yds = pr ? Number(pr[4]) || 0 : 0, pass_td = pr ? Number(pr[5]) || 0 : 0;
      const cmp = pr ? Number(pr[2]) || 0 : 0, att = pr ? Number(pr[3]) || 0 : 0, intr = pr ? Number(pr[6]) || 0 : 0;
      const rush_att = rr ? Number(rr[2]) || 0 : 0, rush_yds = rr ? Number(rr[3]) || 0 : 0, rush_td = rr ? Number(rr[4]) || 0 : 0;
      const rec = cr ? Number(cr[2]) || 0 : 0, tgt = cr ? Number(cr[3]) || 0 : 0, rec_yds = cr ? Number(cr[4]) || 0 : 0, rec_td = cr ? Number(cr[5]) || 0 : 0;
      const ha = tm === g.home ? 'H' : 'A';
      const opp = tm === g.home ? g.away : g.home;
      games.push({
        gid, d: g.d, s: g.s, w: g.w, pt: g.pt ? 1 : 0, tm, opp, ha,
        roof: g.roof || 'outdoors', wind: g.wind, temp: g.temp,
        cond: g.cond || 'clear', cond_raw: g.cond_txt || '',
        pass_yds, pass_td, cmp, att, int: intr,
        rush_yds, rush_att, rush_td, rec, rec_yds, tgt, rec_td,
        total_td: rush_td + rec_td
      });
      if(pPos) latestPos = pPos;
    });
  });
  if(!games.length) return null;
  games.sort((a, b) => String(a.d).localeCompare(String(b.d)) || (a.w - b.w));
  latestTeam = games[games.length - 1].tm || latestTeam;
  WX.players[dynSlug] = {
    slug: dynSlug, name, team: latestTeam, opp: '', pos: latestPos || 'WR',
    headshot: '', home: false, game: null, lines: {}, games
  };
  if(WXB_NAME_IX) (WXB_NAME_IX[target] = WXB_NAME_IX[target] || []).push(dynSlug);
  return dynSlug;
}
function wxbCurName(){
  if(WXBS.from === 'profile') return WXBS.curName ? wxbNorm(WXBS.curName) : null;
  return WX && WX.players[WXBS.slug] ? wxbNorm(WX.players[WXBS.slug].name) : null;
}
function wxbNameCell(row, team){
  const name = row[0];
  const cur = wxbCurName();
  if(WXBS.from === 'profile'){
    return '<td class="wxb-nm' + (cur && wxbNorm(name) === cur ? ' cur' : '') + '"><span class="wxb-name-txt">' + esc(name) + '</span>' +
      (cur && wxbNorm(name) === cur ? '<span class="wxb-cur-tag">Selected</span>' : '') + '</td>';
  }
  const isCur = cur && wxbNorm(name) === cur;
  const slug = wxbSlugFor(name, team);
  let inner;
  if(isCur){
    inner = '<span class="wxb-name-txt">' + esc(name) + '</span>';
  } else if(slug && slug !== WXBS.slug){
    inner = '<button type="button" class="wxb-name-btn" data-wxb-jump="' + esc(slug) + '" title="Open ' + esc(name) + ' in the Weather tab">' + esc(name) + '</button>';
  } else {
    inner = '<button type="button" class="wxb-name-btn" data-wxb-jump-name="' + esc(name) + '" data-wxb-jump-pos="' + esc(row[1] || '') + '" data-wxb-jump-team="' + esc(team || '') + '" title="Open ' + esc(name) + ' in the Weather tab">' + esc(name) + '</button>';
  }
  return '<td class="wxb-nm' + (isCur ? ' cur' : '') + '">' + inner + (isCur ? '<span class="wxb-cur-tag">Selected</span>' : '') + '</td>';
}
function wxbTable(title, cols, rows, team, hiIdx){
  const head = '<tr><th class="wxb-nm">Player</th><th>Pos</th>' + cols.map(c => '<th class="num">' + c + '</th>').join('') + '</tr>';
  let body;
  if(!rows || !rows.length){
    body = '<tr><td class="wxb-none" colspan="' + (cols.length + 2) + '">None recorded</td></tr>';
  } else {
    body = rows.map(r => {
      const cur = wxbCurName();
      const isCur = cur && wxbNorm(r[0]) === cur;
      return '<tr' + (isCur ? ' class="cur"' : '') + '>' + wxbNameCell(r, team) + '<td>' + wxbPosBadge(r[1]) + '</td>' +
        r.slice(2).map((v, i) => '<td class="num' + (i + 2 === hiIdx ? ' hi' : '') + '">' + esc(v) + '</td>').join('') + '</tr>';
    }).join('');
  }
  return '<div class="wxb-tbl-block"><div class="wxb-tbl-title">' + title + '<small>' + (rows ? rows.length : 0) + '</small></div>' +
    '<table class="wxb-tbl"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
}
function wxbTeamHtml(g, team){
  const t = (g.teams && g.teams[team]) || { pass: [], rush: [], rec: [] };
  const logo = wxTeamLogo(team);
  const isAway = team === g.away;
  const score = isAway ? g.away_score : g.home_score;
  const other = isAway ? g.home_score : g.away_score;
  const won = score !== null && other !== null && score > other;
  return '<section class="wxb-team" data-wxb-team="' + esc(team) + '">' +
    '<div class="wxb-team-head">' + (logo ? '<img src="' + esc(logo) + '" alt="">' : '') +
      '<div class="wxb-team-id"><div class="wxb-team-name">' + esc(wxbTeamName(team)) + '</div><div class="wxb-team-sub">' + (isAway ? 'Away' : 'Home') + '</div></div>' +
      '<div class="wxb-team-score' + (won ? ' won' : '') + '">' + (score === null || score === undefined ? '—' : score) + '</div></div>' +
    wxbTable('Passing', ['CMP', 'ATT', 'YDS', 'TD', 'INT'], t.pass, team, 4) +
    wxbTable('Rushing', ['ATT', 'YDS', 'TD'], t.rush, team, 3) +
    wxbTable('Receiving', ['REC', 'TGT', 'YDS', 'TD'], t.rec, team, 4) +
  '</section>';
}
function wxbPanelHtml(){
  const gid = WXBS.gid;
  if(WXBS.from === 'profile' && WXBS.fallback && (!WXB || !WXB.games[gid])) return zsGlFallbackHtml(WXBS.fallback);
  if(!WXB){
    return '<div class="wxb-loading">' + (WXB_ERR ? 'Box score data failed to load (' + esc(WXB_ERR) + '). <button type="button" class="wx-pill" data-wxb-retry="1">Retry</button>' : 'Loading full game box score…') + '</div>';
  }
  const g = WXB.games[gid];
  if(!g) return '<div class="wxb-loading">No box score found for ' + esc(gid) + '.</div>';
  const aL = wxTeamLogo(g.away), hL = wxTeamLogo(g.home);
  const sel = WXBS.from === 'profile' ? (WXBS.curName ? { name: WXBS.curName } : null) : (WX && WX.players[WXBS.slug]);
  const sideBtn = (k, lbl) => '<button type="button" class="wxb-side' + (WXBS.side === k ? ' on' : '') + '" data-wxb-side="' + esc(k) + '">' + lbl + '</button>';
  const teams = WXBS.side === 'both' ? [g.away, g.home] : [WXBS.side === 'away' ? g.away : g.home];
  return '<div class="wxb-head">' +
      '<div class="wxb-kicker">📋 Full Game Box Score · ' + esc(g.s) + ' ' + (g.pt ? 'Playoffs' : 'Week ' + esc(g.w)) + '</div>' +
      '<div class="wxb-score">' +
        '<span class="wxb-sc-team">' + (aL ? '<img src="' + esc(aL) + '" alt="">' : '') + '<b>' + esc(g.away) + '</b> <span class="wxb-sc-n' + (g.away_score > g.home_score ? ' won' : '') + '">' + esc(g.away_score) + '</span></span>' +
        '<span class="wxb-sc-at">@</span>' +
        '<span class="wxb-sc-team"><span class="wxb-sc-n' + (g.home_score > g.away_score ? ' won' : '') + '">' + esc(g.home_score) + '</span> <b>' + esc(g.home) + '</b>' + (hL ? '<img src="' + esc(hL) + '" alt="">' : '') + '</span>' +
      '</div>' +
      '<div class="wxb-sub">' + esc(wxbLongDate(g.d)) + (g.stadium ? ' · ' + esc(g.stadium) : '') + (wxbRoofBadge(g) ? ' · <span class="wxb-roof">' + esc(wxbRoofBadge(g)) + '</span>' : '') + '</div>' +
      '<div class="wxb-badges">' + wxbWeatherBadges(g) + '</div>' +
      (sel ? '<div class="wxb-sel-note">Viewing from <b>' + esc(sel.name) + '</b>' + (WXBS.from === 'profile' ? '’s game log' : '’s weather log') + ' · highlighted in teal</div>' : '') +
    '</div>' +
    '<div class="wxb-sides" role="tablist">' + sideBtn('both', 'Both Teams') + sideBtn('away', esc(g.away)) + sideBtn('home', esc(g.home)) + '</div>' +
    '<div class="wxb-body' + (WXBS.side === 'both' ? ' both' : ' single') + '">' + teams.map(t => wxbTeamHtml(g, t)).join('') + '</div>' +
    '<div class="wxb-foot">Box scores: nflverse weekly player stats · Scores, stadium &amp; roof: nflverse schedules · Weather: nflverse game weather. Tap a player name to open their Weather tab.</div>';
}
function wxbRenderPanel(){
  const panel = document.getElementById('wxb-panel');
  if(!panel) return;
  const body = panel.querySelector('#wxb-content');
  const keepScroll = body ? body.scrollTop : 0;
  if(body){ body.innerHTML = wxbPanelHtml(); body.scrollTop = keepScroll; }
  wxbBindPanel(panel);
}
function wxbBindPanel(panel){
  panel.querySelectorAll('[data-wxb-side]').forEach(b => { b.onclick = () => { WXBS.side = b.dataset.wxbSide; wxbRenderPanel(); }; });
  panel.querySelectorAll('[data-wxb-jump]').forEach(b => { b.onclick = () => { const sl = b.dataset.wxbJump; wxbClose(true); wxSelectPlayer(sl); window.scrollTo(0, 0); }; });
  panel.querySelectorAll('[data-wxb-jump-name]').forEach(b => {
    b.onclick = () => {
      const sl = wxbEnsurePlayer(b.dataset.wxbJumpName, b.dataset.wxbJumpPos, b.dataset.wxbJumpTeam);
      if(!sl) return;
      wxbClose(true); wxSelectPlayer(sl); window.scrollTo(0, 0);
    };
  });
  const rt = panel.querySelector('[data-wxb-retry]');
  if(rt) rt.onclick = () => { wxbLoad().then(wxbRenderPanel, wxbRenderPanel); wxbRenderPanel(); };
}
function wxbOpen(gid, opts){
  opts = opts || {};
  if(!gid && !(opts.from === 'profile' && opts.fallback)) return;
  WXBS.gid = gid || '__gl_fallback__'; WXBS.side = 'both';
  WXBS.from = opts.from === 'profile' ? 'profile' : 'weather';
  WXBS.curName = opts.name || null;
  WXBS.fallback = opts.fallback || null;
  WXBS.slug = WXBS.from === 'profile' ? (opts.slug || null) : WXD.slug;
  WXBS.focusEl = document.activeElement;
  let back = document.getElementById('wxb-back');
  if(!back){
    back = document.createElement('div');
    back.id = 'wxb-back';
    back.className = 'wxb-back';
    back.innerHTML = '<div class="wxb-panel" id="wxb-panel" role="dialog" aria-modal="true" aria-label="Full game box score" tabindex="-1">' +
      '<button type="button" class="wxb-close" id="wxb-close" aria-label="Close box score">✕</button>' +
      '<div class="wxb-content" id="wxb-content"></div></div>';
    document.body.appendChild(back);
    back.addEventListener('click', ev => { if(ev.target === back) wxbClose(); });
    back.querySelector('#wxb-close').addEventListener('click', () => wxbClose());
  }
  back.hidden = false;
  document.documentElement.classList.add('wxb-lock');
  wxbRenderPanel();
  const panel = back.querySelector('#wxb-panel');
  try { panel.focus({ preventScroll: true }); } catch(e){ panel.focus(); }
  if(!WXB){
    wxbLoad().then(() => { if(WXBS.gid === gid) wxbRenderPanel(); }, () => { if(WXBS.gid === gid) wxbRenderPanel(); });
  }
}
function wxbClose(skipFocus){
  const back = document.getElementById('wxb-back');
  if(!back || back.hidden) return;
  back.hidden = true;
  WXBS.gid = null;
  document.documentElement.classList.remove('wxb-lock');
  if(!skipFocus && WXBS.focusEl && WXBS.focusEl.focus){ try { WXBS.focusEl.focus({ preventScroll: true }); } catch(e){} }
}
document.addEventListener('keydown', ev => {
  if(ev.key === 'Escape' && WXBS.gid){ ev.preventDefault(); ev.stopPropagation(); wxbClose(); }
}, true);
window.addEventListener('hashchange', () => { if(WXBS.gid && !(WXBS.from === 'profile' ? ST.view === 'player' : ST.view === 'weather')) wxbClose(true); });



/* ==========================================================================
   ZS46: click any game bar on an NFL player chart -> that game's full box score
   (same panel as the Weather tab). Falls back to the player's own stat line
   from nfl_data.json when the game has no two-team box score (pre-2023 games).
   ========================================================================== */
const ZSGL_STAT_LABELS = {
  player_pass_completions: 'Pass Cmp', player_pass_attempts: 'Pass Att', player_pass_yds: 'Pass Yds', player_pass_tds: 'Pass TD',
  player_pass_interceptions: 'INT', player_longest_completion: 'Long Cmp',
  player_rush_attempts: 'Rush Att', player_rush_yds: 'Rush Yds', player_rush_longest: 'Long Rush', rush_tds: 'Rush TD',
  player_targets: 'Targets', player_receptions: 'Rec', player_reception_yds: 'Rec Yds', player_reception_longest: 'Long Rec', rec_tds: 'Rec TD',
  player_rush_reception_yds: 'Rush+Rec Yds', player_pass_rush_yds: 'Pass+Rush Yds',
  total_tds: 'Total TD', player_anytime_td: 'Anytime TD',
  player_field_goals_made: 'FG Made', player_extra_points_made: 'XP Made', player_kicking_points: 'Kick Pts'
};
const ZSGL_GROUPS = [
  ['Passing', ['player_pass_completions', 'player_pass_attempts', 'player_pass_yds', 'player_pass_tds', 'player_pass_interceptions', 'player_longest_completion', 'player_pass_rush_yds']],
  ['Rushing', ['player_rush_attempts', 'player_rush_yds', 'player_rush_longest', 'rush_tds']],
  ['Receiving', ['player_targets', 'player_receptions', 'player_reception_yds', 'player_reception_longest', 'rec_tds', 'player_rush_reception_yds']],
  ['Touchdowns', ['total_tds', 'player_anytime_td']],
  ['Kicking', ['player_field_goals_made', 'player_extra_points_made', 'player_kicking_points']]
];
function zsGlFmt(v){
  if(v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  if(isNaN(n)) return String(v);
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}
function zsGlFindBox(g){
  if(!WXB || !WXB.games || !g) return null;
  const pt = g.season_type && g.season_type !== 'REG' ? 1 : 0;
  let byDate = null;
  const ids = Object.keys(WXB.games);
  for(const gid of ids){
    const b = WXB.games[gid];
    if(!b || b.s !== g.season) continue;
    const hasTeam = g.team ? (b.home === g.team || b.away === g.team) : true;
    const hasOpp = g.opp ? (b.home === g.opp || b.away === g.opp) : true;
    if(!hasTeam || !hasOpp) continue;
    if(b.w === g.week && (b.pt ? 1 : 0) === pt) return gid;
    if(g.date && b.d === g.date) byDate = gid;
  }
  return byDate;
}
function zsGlFallbackHtml(fb){
  const p = fb.p, g = fb.g, st = g.stats || {};
  const tm = g.team || p.team || '';
  const logo = tm ? wxTeamLogo(tm) : '';
  const oppLogo = g.opp ? wxTeamLogo(g.opp) : '';
  const sc = String(g.score || '').split('-').map(x => x.trim());
  const res = g.result || '';
  const wk = (g.season_type && g.season_type !== 'REG' ? 'Playoffs · ' : 'Week ') + (g.week != null ? g.week : '—');
  const groups = [];
  const used = {};
  ZSGL_GROUPS.forEach(([title, keys]) => {
    const cells = [];
    keys.forEach(k => {
      if(!(k in st) || st[k] === null || st[k] === undefined) return;
      used[k] = 1;
      cells.push([ZSGL_STAT_LABELS[k] || k, st[k]]);
    });
    const anyNonZero = cells.some(c => Number(c[1]) !== 0);
    const relevant = title === 'Kicking' ? (p.position === 'K' || anyNonZero)
      : title === 'Passing' ? (p.position === 'QB' || anyNonZero)
      : true;
    if(cells.length && relevant && (anyNonZero || title !== 'Touchdowns' || p.position !== 'K')) groups.push([title, cells]);
  });
  const extra = Object.keys(st).filter(k => !used[k] && st[k] !== null && st[k] !== undefined && !/^player_(2|3|4)plus_td$/.test(k));
  if(extra.length) groups.push(['Other', extra.map(k => [ZSGL_STAT_LABELS[k] || k.replace(/^player_/, '').replace(/_/g, ' '), st[k]])]);
  if(g.snap_pct !== null && g.snap_pct !== undefined) groups.push(['Snaps', [['Snap %', g.snap_pct + '%']]]);
  const grid = groups.map(([title, cells]) =>
    '<div class="wxb-tbl-block zsgl-grp"><div class="wxb-tbl-title">' + esc(title) + '</div><div class="zsgl-grid">' +
    cells.map(([k, v]) => '<div class="zsgl-cell"><span class="zsgl-k">' + esc(k) + '</span><span class="zsgl-v">' + esc(zsGlFmt(v)) + '</span></div>').join('') +
    '</div></div>').join('');
  return '<div class="wxb-head">' +
      '<div class="wxb-kicker">📋 Game Log · ' + esc(g.season) + ' ' + esc(wk) + '</div>' +
      '<div class="wxb-score zsgl-score">' +
        '<span class="wxb-sc-team">' + (logo ? '<img src="' + esc(logo) + '" alt="">' : '') + '<b>' + esc(tm || '—') + '</b>' + (sc[0] ? ' <span class="wxb-sc-n' + (res === 'W' ? ' won' : '') + '">' + esc(sc[0]) + '</span>' : '') + '</span>' +
        '<span class="wxb-sc-at">' + (g.home ? 'vs' : '@') + '</span>' +
        '<span class="wxb-sc-team">' + (sc[1] ? '<span class="wxb-sc-n' + (res === 'L' ? ' won' : '') + '">' + esc(sc[1]) + '</span> ' : '') + '<b>' + esc(g.opp || '—') + '</b>' + (oppLogo ? '<img src="' + esc(oppLogo) + '" alt="">' : '') + '</span>' +
      '</div>' +
      '<div class="wxb-sub">' + esc(g.date ? wxbLongDate(g.date) : '') + ' · ' + (g.home ? 'Home' : 'Away') + (res ? ' · <b class="zsgl-res ' + esc(res.toLowerCase()) + '">' + esc(res === 'W' ? 'Win' : res === 'L' ? 'Loss' : res === 'T' ? 'Tie' : res) + '</b>' : '') + (g.score ? ' ' + esc(g.score) : '') + '</div>' +
    '</div>' +
    '<section class="wxb-team zsgl-player">' +
      '<div class="wxb-team-head">' + (p.headshot ? '<img class="zsgl-hs" src="' + esc(p.headshot) + '" alt="" onerror="this.style.visibility=\'hidden\'">' : (logo ? '<img src="' + esc(logo) + '" alt="">' : '')) +
        '<div class="wxb-team-id"><div class="wxb-team-name">' + esc(p.name) + ' <span class="wxb-cur-tag zsgl-tag">Selected</span></div><div class="wxb-team-sub">' + esc(p.position || '') + (tm ? ' · ' + esc(tm) : '') + '</div></div></div>' +
      (grid || '<div class="wxb-loading">No stats recorded for this game.</div>') +
    '</section>' +
    '<div class="wxb-foot">Player game log from Zone Sharks NFL data. A full two-team box score is available for games from the 2023 season on.</div>';
}
function zsGlOpenNfl(idx, fromEl){
  const p = DATA && DATA.players[ST.slug];
  const g = LAST_CHART_GAMES[idx];
  if(!p || !g) return;
  const fb = { p, g };
  const opts = { from: 'profile', slug: ST.slug, name: p.name, fallback: fb };
  const show = () => {
    let gid = null;
    try { gid = zsGlFindBox(g); } catch(e){ gid = null; }
    wxbOpen(gid, opts);
    const back = document.getElementById('wxb-back');
    if(back && fromEl) WXBS.focusEl = fromEl;
  };
  if(WXB){ show(); return; }
  // open right away with the player's own line, then upgrade to the full box score once it loads
  wxbOpen(null, opts);
  wxbLoad().then(() => { if(WXBS.from === 'profile' && WXBS.fallback === fb) show(); }, () => {});
}
(function zsGlBindNfl(){
  let downX = 0, downY = 0, moved = false, isDown = false;
  const barOf = ev => {
    const t = ev.target;
    if(!t || !t.closest) return null;
    const direct = t.closest('#panel-nfl .nfl-chart-svg .nfl-bar-g');
    if(direct) return direct;
    const svg = t.closest('#panel-nfl svg.nfl-chart-svg');
    if(!svg || typeof ev.clientX !== 'number') return null;
    const u = document.elementFromPoint(ev.clientX, ev.clientY);
    const hit = u && u.closest ? u.closest('#panel-nfl .nfl-chart-svg .nfl-bar-g') : null;
    if(hit) return hit;
    // Very dense phone charts: the tap can land in a hairline gap between slots. Use the nearest column by x.
    let best = null, bd = Infinity;
    svg.querySelectorAll('.nfl-bar-g').forEach(g => {
      const r = g.getBoundingClientRect();
      if(ev.clientY < r.top - 2 || ev.clientY > r.bottom + 2) return;
      const d = Math.abs((r.left + r.right) / 2 - ev.clientX);
      if(d < bd){ bd = d; best = g; }
    });
    return best && bd <= Math.max(12, best.getBoundingClientRect().width) ? best : null;
  };
  document.addEventListener('pointerdown', ev => { downX = ev.clientX; downY = ev.clientY; moved = false; isDown = true; }, true);
  document.addEventListener('pointerup', () => { isDown = false; }, true);
  document.addEventListener('pointercancel', () => { isDown = false; moved = true; }, true);
  document.addEventListener('pointermove', ev => { if(isDown && (Math.abs(ev.clientX - downX) > 8 || Math.abs(ev.clientY - downY) > 8)) moved = true; }, true);
  document.addEventListener('click', ev => {
    const bar = barOf(ev);
    if(!bar) return;
    if(moved) return; // drag / scrub, not a tap
    const idx = parseInt(bar.dataset.barIdx, 10);
    if(isNaN(idx)) return;
    ev.stopPropagation();
    zsGlOpenNfl(idx, bar);
  });
})();

/* ==========================================================================
   NFL Trenches & Run Gaps (#nfl/trenches) — StatRankings TrenchPlay+, ARBY, Run Gaps, Run Concepts
   Data: nfl_trenches.json (lazy-loaded once when the tab opens)
   ========================================================================== */
let TR = null, TR_LOADING = false, TR_ERR = null;
const TRS = { game: null, mode: 'game', lbSort: 'rank' };

function loadTrenches(){
  if(TR || TR_LOADING) return;
  TR_LOADING = true;
  fetch('nfl_trenches.json?t=' + Date.now(), { cache: 'no-store' })
    .then(r => { if(!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => { TR = d; TR_LOADING = false; if(ST.view === 'trenches' || ST.view === 'player') render(); })
    .catch(err => { TR_LOADING = false; TR_ERR = String(err && err.message || err); if(ST.view === 'trenches' || ST.view === 'player') render(); });
}
function trOrd(n){
  if(n === null || n === undefined || !isFinite(n)) return '';
  const v = n % 100, s = ['th','st','nd','rd'];
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
function trLogo(abbr){
  const L = DATA && DATA.teamLogos ? (DATA.teamLogos[abbr] || (abbr === 'LA' ? DATA.teamLogos.LAR : null)) : null;
  return L && L.logo ? L.logo : '';
}
function trImg(abbr, cls){
  const u = trLogo(abbr);
  return u ? '<img class="' + (cls || 'tr-logo') + '" src="' + esc(u) + '" alt="' + esc(abbr) + '" loading="lazy">' : '';
}
function trGame(){
  if(!TR || !TR.games.length) return null;
  return TR.games.find(g => g.id === TRS.game) || TR.games[0];
}
function trTier(c){ return c && c.tier ? ' tr-' + c.tier : ''; }
function trVal(c, opts){
  opts = opts || {};
  if(!c) return '<span class="tr-na">—</span>';
  const rk = (opts.rank !== false && c.r) ? ' <small>(' + trOrd(c.r) + ')</small>' : '';
  return '<span class="tr-v' + (opts.plain ? '' : trTier(c)) + '">' + esc(c.d) + rk + '</span>';
}
function trPair(p){
  if(!p) return '<span class="tr-na">—</span>';
  return '<span class="tr-pair">' + trVal(p.season) + '<span class="tr-sep">/</span>' + trVal(p.l3 !== undefined ? p.l3 : p.l5) + '</span>';
}

function trPickerHtml(){
  const days = [];
  TR.games.forEach(g => { if(!days.includes(g.day)) days.push(g.day); });
  let h = '<div class="tr-picker no-capture-keep">';
  days.forEach(day => {
    h += '<div class="tr-day"><span class="tr-day-lbl">' + esc(day) + '</span><div class="tr-chips">';
    TR.games.filter(g => g.day === day).forEach(g => {
      const on = TRS.mode === 'game' && trGame() && trGame().id === g.id;
      h += '<button type="button" class="tr-chip' + (on ? ' on' : '') + '" data-tr-game="' + esc(g.id) + '">' + trImg(g.away, 'tr-chip-logo') + '<b>' + esc(g.away) + '</b><span class="tr-at">@</span><b>' + esc(g.home) + '</b>' + trImg(g.home, 'tr-chip-logo') + '</button>';
    });
    h += '</div></div>';
  });
  return h + '</div>';
}

function trToolbarHtml(){
  return '<div class="tr-toolbar">' +
    '<div class="tr-title-wrap"><span class="tr-title">🧱 Trenches &amp; Run Gaps</span><span class="tr-sub">Week ' + esc(TR.meta.week) + ' · ' + TR.games.length + ' games · Source: StatRankings</span></div>' +
    '<div class="tr-modes">' +
      '<button type="button" class="tr-mode' + (TRS.mode === 'game' ? ' on' : '') + '" data-tr-mode="game">Game View</button>' +
      '<button type="button" class="tr-mode' + (TRS.mode === 'slate' ? ' on' : '') + '" data-tr-mode="slate">Slate View</button>' +
      '<button type="button" class="tr-mode' + (TRS.mode === 'board' ? ' on' : '') + '" data-tr-mode="board">🏆 ARBY RB Leaderboard</button>' +
    '</div>' +
  '</div>';
}

function trSlateHtml(){
  let h = '<div class="tr-slate">';
  TR.games.forEach(g => {
    const a = g.sides[0], b = g.sides[1];
    const chip = s => '<div class="tr-slate-side"><div class="tr-slate-team">' + trImg(s.team, 'tr-slate-logo') + '<b>' + esc(s.team) + '</b><span class="tr-slate-opp">vs ' + esc(s.opp) + '</span></div>' +
      '<div class="tr-slate-rating' + (s.arby_rb ? ' tr-' + (s.arby_rb.tier === 'good' ? 'good' : s.arby_rb.tier === 'bad' ? 'bad' : 'mid') : '') + '"><b>' + (s.arby_rb ? esc(s.arby_rb.rating.toFixed(1)) : '—') + '</b><small>' + (s.arby_rb ? trOrd(s.arby_rb.rank) : '') + '</small></div>' +
      '<div class="tr-slate-mini"><span>OL ARBY ' + trVal(s.ol_arby.season) + '</span><span>Opp ARBY alw ' + trVal(s.opp_arby_allowed.season) + '</span></div></div>';
    h += '<button type="button" class="tr-slate-card" data-tr-game="' + esc(g.id) + '">' +
      '<div class="tr-slate-head"><span>' + esc(g.kickoff) + '</span><span>' + esc(g.spread || '') + (g.total !== null && g.total !== undefined ? ' · O/U ' + esc(g.total) : '') + '</span></div>' +
      '<div class="tr-slate-match">' + trImg(g.away, 'tr-slate-big') + '<b>' + esc(g.away) + '</b><span class="tr-at">@</span><b>' + esc(g.home) + '</b>' + trImg(g.home, 'tr-slate-big') + '</div>' +
      '<div class="tr-slate-sides">' + chip(a) + chip(b) + '</div>' +
    '</button>';
  });
  return h + '</div>' + trSlateTableHtml();
}

function trSlateTableHtml(){
  const sides = [];
  TR.games.forEach(g => (g.sides || []).forEach(sd => sides.push({ g, s: sd })));
  const v = c => c ? trVal(c) : '<span class="tr-na">—</span>';
  let h = '<div class="tr-card tr-slate-tbl-card"><div class="tr-card-head"><span class="tr-card-title">Slate Table · ARBY RB Matchups</span><span class="tr-card-note">Tap any column header to sort · tap a row to open the game</span></div>' +
    '<div class="tr-tbl-wrap"><table class="tr-tbl tr-lb tr-slate-tbl" data-zss="tr-slate"><thead><tr>' +
    '<th class="l">Game</th><th class="l">Offense</th><th>Opp</th><th>ARBY RB Rank</th><th>Rating</th><th>OL ARBY/carry</th><th>RB Yds/carry</th><th>Opp ARBY allowed</th><th>Opp RB YPC allowed</th></tr></thead><tbody>';
  sides.forEach(({ g, s }) => {
    const a = s.arby_rb;
    const tier = a ? (a.tier === 'good' ? 'good' : a.tier === 'bad' ? 'bad' : 'mid') : 'mid';
    h += '<tr data-tr-game="' + esc(g.id) + '" tabindex="0"><td class="l tr-slate-ko">' + esc(g.away) + ' @ ' + esc(g.home) + '</td>' +
      '<td class="l"><span class="tr-lb-team">' + trImg(s.team, 'tr-lb-logo') + '<b>' + esc(s.team) + '</b></span></td>' +
      '<td><span class="tr-lb-team">' + trImg(s.opp, 'tr-lb-logo') + esc(s.opp) + '</span></td>' +
      '<td class="tr-lb-rk">' + (a && a.rank !== null && a.rank !== undefined ? esc(a.rank) : '—') + '</td>' +
      '<td>' + (a && a.rating !== null && a.rating !== undefined ? '<span class="tr-v tr-' + tier + '">' + esc(Number(a.rating).toFixed(1)) + '</span>' : '<span class="tr-na">—</span>') + '</td>' +
      '<td>' + v(s.ol_arby && s.ol_arby.season) + '</td><td>' + v(s.rb_ypc && s.rb_ypc.season) + '</td><td>' + v(s.opp_arby_allowed && s.opp_arby_allowed.season) + '</td><td>' + v(s.opp_rb_ypc_allowed && s.opp_rb_ypc_allowed.season) + '</td></tr>';
  });
  return h + '</tbody></table></div></div>';
}

function trBoardHtml(){
  const rows = TR.leaderboard.slice();
  let h = '<div class="tr-card tr-board"><div class="tr-card-head"><span class="tr-card-title">🏆 ARBY RB Matchup Leaderboard · Week ' + esc(TR.meta.week) + '</span><span class="tr-card-note">Rank 1 = best RB matchup · Rating 0-100 · Tap a row to open the game</span></div>' +
    '<div class="tr-tbl-wrap"><table class="tr-tbl tr-lb" data-zss="tr-board"><thead><tr><th>Rk</th><th class="l">Offense</th><th>Opp</th><th>Rating</th><th>OL ARBY/carry</th><th>RB Yds/carry</th><th>Opp ARBY allowed</th><th>Opp RB YPC allowed</th></tr></thead><tbody>';
  rows.forEach(r => {
    const tier = r.tier === 'good' ? 'good' : r.tier === 'bad' ? 'bad' : 'mid';
    h += '<tr data-tr-game="' + esc(r.game) + '" tabindex="0"><td class="tr-lb-rk">' + esc(r.rank) + '</td>' +
      '<td class="l"><span class="tr-lb-team">' + trImg(r.team, 'tr-lb-logo') + '<b>' + esc(r.team) + '</b></span></td>' +
      '<td><span class="tr-lb-team">' + trImg(r.opp, 'tr-lb-logo') + esc(r.opp) + '</span></td>' +
      '<td><span class="tr-v tr-' + tier + '">' + (r.rating !== null && r.rating !== undefined ? esc(r.rating.toFixed(1)) : '—') + '</span></td>' +
      '<td>' + trVal(r.ol_arby) + '</td><td>' + trVal(r.rb_ypc) + '</td><td>' + trVal(r.opp_arby_allowed) + '</td><td>' + trVal(r.opp_rb_ypc_allowed) + '</td></tr>';
  });
  return h + '</tbody></table></div></div>';
}

function trMatchupTableHtml(g){
  const A = g.sides[0], H = g.sides[1];
  const row = (label, fa, fh, cls) => '<tr class="' + (cls || '') + '"><td class="tr-m-a">' + fa(A) + '</td><th>' + label + '</th><td class="tr-m-h">' + fh(H) + '</td></tr>';
  const grp = t => '<tr class="tr-m-grp"><td colspan="3">' + t + '</td></tr>';
  const ratingCell = s => s.arby_rb ? '<span class="tr-v tr-rating tr-' + (s.arby_rb.tier === 'good' ? 'good' : s.arby_rb.tier === 'bad' ? 'bad' : 'mid') + '">' + esc(s.arby_rb.rating.toFixed(1)) + '</span>' : '<span class="tr-na">—</span>';
  const rankCell = s => s.arby_rb ? '<span class="tr-v tr-' + (s.arby_rb.tier === 'good' ? 'good' : s.arby_rb.tier === 'bad' ? 'bad' : 'mid') + '">' + trOrd(s.arby_rb.rank) + ' <small>of 32</small></span>' : '<span class="tr-na">—</span>';
  const opr = s => s.o_pressure_matchup_rank ? '<span class="tr-v">' + esc(s.o_pressure_matchup_rank) + ' <small>of 32</small></span>' : '<span class="tr-na" title="Not published by StatRankings for this game">—</span>';
  let h = '<div class="tr-card"><div class="tr-card-head"><span class="tr-card-title">Trench Matchups</span><span class="tr-card-note">Season / Last 3 where shown · ' + esc(TR.meta.last3) + '</span></div>' +
    '<div class="tr-tbl-wrap"><table class="tr-tbl tr-match"><thead><tr><th class="tr-m-a"><span class="tr-th-team">' + trImg(A.team, 'tr-th-logo') + esc(A.team) + ' offense <small>vs ' + esc(A.opp) + ' D</small></span></th><th>Metric</th><th class="tr-m-h"><span class="tr-th-team">' + trImg(H.team, 'tr-th-logo') + esc(H.team) + ' offense <small>vs ' + esc(H.opp) + ' D</small></span></th></tr></thead><tbody>';
  h += grp('ARBY run game');
  h += row('ARBY RB matchup rank', rankCell, rankCell);
  h += row('ARBY RB rating (0-100)', ratingCell, ratingCell);
  h += row('OL ARBY/carry <small>Season / L3</small>', s => trPair(s.ol_arby), s => trPair(s.ol_arby));
  h += row('RB yards/carry <small>Season / L3</small>', s => trPair(s.rb_ypc), s => trPair(s.rb_ypc));
  h += row('Opp ARBY allowed <small>Season / L3</small>', s => trPair(s.opp_arby_allowed), s => trPair(s.opp_arby_allowed));
  h += row('Opp RB YPC allowed <small>Season / L3</small>', s => trPair(s.opp_rb_ypc_allowed), s => trPair(s.opp_rb_ypc_allowed));
  h += grp('Pass protection &amp; pressure');
  h += row('OL pressure rate over expected <small>Season / L3</small>', s => trPair(s.ol_poe), s => trPair(s.ol_poe));
  h += row('Opp D pressure over expected <small>Season / L3</small>', s => trPair(s.opp_d_poe), s => trPair(s.opp_d_poe));
  h += row('Opp D sack %', s => trVal(s.opp_sack_pct), s => trVal(s.opp_sack_pct));
  h += row('Opp D QB hit %', s => trVal(s.opp_qb_hit_pct), s => trVal(s.opp_qb_hit_pct));
  h += row('O-Pressure matchup rank', opr, opr);
  h += grp('Run blocking');
  h += row('Stuff rate (runs stopped at/behind LOS) <small>Season / L3</small>', s => trPair(s.stuff_rate), s => trPair(s.stuff_rate));
  h += row('Power success <small>Season / L3</small>', s => trPair(s.power_success), s => trPair(s.power_success));
  h += row('Opp D stacked box rate <small>Season / L3</small>', s => trPair(s.opp_stacked_box), s => trPair(s.opp_stacked_box));
  h += '</tbody></table></div></div>';
  return h;
}

function trGapSideHtml(s){
  const gaps = s.run_gaps;
  const maxRate = Math.max(1, ...gaps.map(x => x.off_rate ? x.off_rate.v : 0));
  let best = null;
  gaps.forEach(x => { if(x.off_ypc && x.def_ypc_allowed){ const score = (x.off_ypc.v + x.def_ypc_allowed.v) / 2 * (0.5 + (x.off_rate ? x.off_rate.v : 0) / 100); if(!best || score > best.score) best = { score, x }; } });
  let h = '<div class="tr-gap-side">' +
    '<div class="tr-gap-head"><span class="tr-gap-title">' + trImg(s.team, 'tr-th-logo') + '<b>' + esc(s.team) + '</b> run game <span class="tr-vs">vs</span> ' + trImg(s.opp, 'tr-th-logo') + '<b>' + esc(s.opp) + '</b> run defense</span>' +
    (best ? '<span class="tr-gap-best">Top gap: <b>' + esc(best.x.label) + '</b></span>' : '') + '</div>' +
    '<div class="tr-gap-scroll"><div class="tr-gap-grid">';
  // Defense row (top)
  h += '<div class="tr-gap-rowlbl tr-gap-deflbl">' + esc(s.opp) + ' D<br><small>allowed</small></div>';
  gaps.forEach(x => {
    const d = x.def_ypc_allowed;
    const tier = d && d.tier ? d.tier : 'na';
    h += '<div class="tr-gap-cell tr-gap-def tr-' + tier + (best && best.x === x ? ' best' : '') + '">' +
      '<span class="tr-gap-name">' + esc(x.label) + '</span>' +
      '<b class="tr-gap-num">' + (d ? esc(d.d) : '—') + '</b>' +
      '<small class="tr-gap-unit">YPC allowed' + (d && d.r ? ' · ' + trOrd(d.r) : '') + '</small>' +
      '<span class="tr-gap-rate">' + (x.def_rate_faced ? esc(x.def_rate_faced.d) : '—') + '<span class="tr-of"> of runs</span></span>' +
    '</div>';
  });
  // Field arrows + offense
  h += '<div class="tr-gap-rowlbl tr-gap-offlbl">' + esc(s.team) + ' O<br><small>run game</small></div>';
  gaps.forEach(x => {
    const pct = x.off_rate ? x.off_rate.v : 0;
    const bh = Math.round(14 + 46 * pct / maxRate);
    const tier = x.off_ypc && x.off_ypc.tier ? x.off_ypc.tier : 'na';
    h += '<div class="tr-gap-cell tr-gap-off' + (best && best.x === x ? ' best' : '') + '">' +
      '<span class="tr-gap-rate off">' + (x.off_rate ? esc(x.off_rate.d) : '—') + '<span class="tr-of"> of runs</span></span>' +
      '<b class="tr-gap-num tr-' + tier + '">' + (x.off_ypc ? esc(x.off_ypc.d) : '—') + ' <small>YPC</small></b>' +
      '<span class="tr-gap-bar tr-' + tier + '" style="height:' + bh + 'px"></span>' +
      '<span class="tr-gap-att">' + (x.off_att ? esc(x.off_att.d) + ' car' : '') + '</span>' +
    '</div>';
  });
  h += '</div></div></div>';
  return h;
}
function trGapsHtml(g){
  return '<div class="tr-card"><div class="tr-card-head"><span class="tr-card-title">Run Gaps</span><span class="tr-card-note">Gap rates &amp; YPC from the offense\'s side · NFL avg ' + esc(TR.meta.nfl_avg_gap_ypc) + ' YPC</span></div>' +
    '<div class="tr-gap-legend"><span><i class="tr-sw good"></i>Favorable for offense</span><span><i class="tr-sw mid"></i>Neutral</span><span><i class="tr-sw bad"></i>Tough</span><span class="tr-gap-legend-note">Top row = opponent defense YPC allowed at that gap · Bottom = offense carry share, YPC and carries</span></div>' +
    '<div class="tr-gap-sides">' + trGapSideHtml(g.sides[0]) + trGapSideHtml(g.sides[1]) + '</div></div>';
}

function trConceptsSideHtml(s){
  let h = '<div class="tr-con-side"><div class="tr-gap-head"><span class="tr-gap-title">' + trImg(s.team, 'tr-th-logo') + '<b>' + esc(s.team) + '</b> offense <span class="tr-vs">vs</span> ' + trImg(s.opp, 'tr-th-logo') + '<b>' + esc(s.opp) + '</b> defense</span></div>' +
    '<div class="tr-tbl-wrap"><table class="tr-tbl tr-con"><thead><tr><th class="l">Concept</th><th>' + esc(s.team) + ' rate <small>Season / L5</small></th><th>' + esc(s.opp) + ' D YPA allowed <small>Season / L5</small></th></tr></thead><tbody>';
  s.run_concepts.forEach(c => {
    const rate = c.off_rate;
    h += '<tr><td class="l"><b>' + esc(c.label) + '</b><span class="tr-con-bar"><i style="width:' + Math.min(100, Math.round((rate.season ? rate.season.v : 0) * 2)) + '%"></i></span></td>' +
      '<td><span class="tr-pair">' + (rate.season ? '<span class="tr-v">' + esc(rate.season.d) + (rate.season.r ? ' <small>(' + trOrd(rate.season.r) + ')</small>' : '') + '</span>' : '—') + '<span class="tr-sep">/</span>' + (rate.l5 ? '<span class="tr-v">' + esc(rate.l5.d) + '</span>' : '—') + '</span></td>' +
      '<td>' + trPair({ season: c.opp_ypa_allowed.season, l3: c.opp_ypa_allowed.l5 }) + '</td></tr>';
  });
  return h + '</tbody></table></div></div>';
}
function trConceptsHtml(g){
  return '<div class="tr-card"><div class="tr-card-head"><span class="tr-card-title">Run Concepts</span><span class="tr-card-note">Concept rate = share of the offense\'s RB rushes · Opp D YPA allowed rank 1 = fewest allowed</span></div>' +
    '<div class="tr-con-sides">' + trConceptsSideHtml(g.sides[0]) + trConceptsSideHtml(g.sides[1]) + '</div></div>';
}

function trGameHtml(g){
  const A = g.sides[0], H = g.sides[1];
  const rating = s => s.arby_rb ? '<span class="tr-hero-rating tr-' + (s.arby_rb.tier === 'good' ? 'good' : s.arby_rb.tier === 'bad' ? 'bad' : 'mid') + '"><b>' + esc(s.arby_rb.rating.toFixed(1)) + '</b><small>ARBY RB ' + trOrd(s.arby_rb.rank) + '</small></span>' : '';
  return '<div class="tr-capture" id="tr-capture">' +
    '<div class="tr-hero">' +
      '<div class="tr-hero-team">' + trImg(g.away, 'tr-hero-logo') + '<div><div class="tr-hero-name">' + esc(g.away_name) + '</div>' + rating(A) + '</div></div>' +
      '<div class="tr-hero-mid"><span class="tr-hero-ko">' + esc(g.kickoff) + '</span><span class="tr-hero-at">@</span><span class="tr-hero-line">' + esc(g.spread || '') + (g.total !== null && g.total !== undefined ? ' · O/U ' + esc(g.total) : '') + '</span>' +
        '<button type="button" class="nfl-act-btn primary tr-copy-btn no-capture" id="tr-copy-btn" title="Copy this Trenches card as an image">📷 Copy Image</button></div>' +
      '<div class="tr-hero-team home">' + '<div><div class="tr-hero-name">' + esc(g.home_name) + '</div>' + rating(H) + '</div>' + trImg(g.home, 'tr-hero-logo') + '</div>' +
    '</div>' +
    trMatchupTableHtml(g) +
    trGapsHtml(g) +
    trConceptsHtml(g) +
    '<div class="tr-src">Source: StatRankings · TrenchPlay+, ARBY, Run Gaps &amp; Run Concepts · Week ' + esc(TR.meta.week) + '. ' + esc(TR.meta.notes.ranks) + ' ' + esc(TR.meta.notes.o_pressure_rank) + '</div>' +
  '</div>';
}

function renderTrenches(){
  if(TR_ERR) return '<div class="tr-lab"><div class="empty">Trenches data failed to load (' + esc(TR_ERR) + ').</div></div>';
  if(!TR){ loadTrenches(); return '<div class="tr-lab"><div class="empty">Loading NFL trenches &amp; run gaps…</div></div>'; }
  let body = '';
  if(TRS.mode === 'slate') body = trSlateHtml();
  else if(TRS.mode === 'board') body = trBoardHtml();
  else { const g = trGame(); body = g ? trGameHtml(g) : '<div class="empty">No trenches data</div>'; }
  return '<div class="tr-lab" id="tr-lab">' + trToolbarHtml() + (TRS.mode === 'board' ? '' : trPickerHtml()) + body +
    (TRS.mode !== 'game' ? '<div class="tr-src">Source: StatRankings · ARBY RB matchup ranks &amp; ratings · Week ' + esc(TR.meta.week) + '</div>' : '') + '</div>';
}

function trCopyImage(btn){
  const card = document.querySelector('#panel-nfl #tr-capture');
  if(!card || !window.ZS_COPY || !window.ZS_COPY.copyImage) return;
  let w = Math.max(360, Math.round(card.getBoundingClientRect().width));
  const restore = [];
  card.querySelectorAll('.tr-tbl-wrap, .tr-gap-scroll').forEach(el => {
    if(el.scrollWidth > el.clientWidth + 1){
      w = Math.max(w, Math.min(1200, el.scrollWidth + 48));
      restore.push([el, el.style.overflow]); el.style.overflow = 'visible';
    }
  });
  try { window.ZS_COPY.copyImage(card, btn, w); } finally { setTimeout(() => restore.forEach(([el, v]) => { el.style.overflow = v; }), 400); }
}

function bindTrenches(root){
  root.querySelectorAll('[data-tr-mode]').forEach(b => b.addEventListener('click', () => { TRS.mode = b.dataset.trMode; syncHash(); render(); }));
  root.querySelectorAll('[data-tr-game]').forEach(b => {
    const go = () => { TRS.game = b.dataset.trGame; TRS.mode = 'game'; syncHash(); render(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    b.addEventListener('click', go);
    b.addEventListener('keydown', ev => { if(ev.key === 'Enter' || ev.key === ' '){ ev.preventDefault(); go(); } });
  });
  const cp = root.querySelector('#tr-copy-btn');
  if(cp) cp.addEventListener('click', () => trCopyImage(cp));
}


/* ==================== ZS-45: universal click-to-sort for NFL tables ====================
   Tables tagged data-zss="roles|weather|trenches" get clickable headers (asc/desc toggle,
   arrow indicator). Sorting is done on the rendered rows, so it works for every column
   without touching data files. Blanks / dashes (—) always sink to the bottom. */
const ZSS = {};   // table key -> { col, dir }
function zssText(td){
  if(!td) return '';
  return (td.innerText || td.textContent || '').replace(/\s+/g, ' ').trim();
}
function zssParse(txt){
  const t = String(txt || '').trim();
  if(!t || /^[—–-]+$/.test(t) || /^(n\/a|na)$/i.test(t) || /^0\/0$/.test(t)) return null;
  if(/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  // hit-rate cells like "8/10 80%" -> use the percentage
  let m = t.match(/(\d+)\s*\/\s*(\d+)\s+(\d+(?:\.\d+)?)\s*%/);
  if(m) return Number(m[3]) + Number(m[1]) / 1000;
  // "TD/INT" style "3/1" -> first number, tie-break by second (negative)
  m = t.match(/^#?(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/);
  if(m) return Number(m[1]) - Number(m[2]) / 1000;
  m = t.match(/^o(-?\d+(?:\.\d+)?)$/i);   // prop line "o49.5"
  if(m) return Number(m[1]);
  m = t.match(/^[+-]?\d[\d,]*(?:\.\d+)?/);
  if(m && /^[+-]?\d/.test(t.replace(/^#/, ''))) return Number(m[0].replace(/,/g, ''));
  m = t.match(/#(\d+)/);
  if(m && !/[a-z]{3}/i.test(t.replace(/#[0-9]+/, ''))) return Number(m[1]);
  // leading text then a number, e.g. "W15" -> keep as string for stable alpha/numeric compare
  return t.toLowerCase();
}
function zssLabel(th){
  return (th.dataset.zssLabel !== undefined) ? th.dataset.zssLabel : (th.dataset.zssLabel = th.innerHTML);
}
function zssKey(tbl){
  const all = [...document.querySelectorAll('#panel-nfl table[data-zss]')].filter(t => t.dataset.zss === tbl.dataset.zss);
  return tbl.dataset.zss + ':' + all.indexOf(tbl);
}
function zssApply(tbl, key){
  const st = ZSS[key];
  const hr = tbl.tHead && tbl.tHead.rows[0];
  if(!hr) return;
  [...hr.cells].forEach((th, i) => {
    const base = zssLabel(th);
    th.classList.add('sortable', 'zss-th');
    th.setAttribute('tabindex', '0');
    th.setAttribute('role', 'button');
    const on = st && st.col === i;
    th.classList.toggle('sorted', !!on);
    th.setAttribute('aria-sort', on ? (st.dir === 'asc' ? 'ascending' : 'descending') : 'none');
    th.innerHTML = base + (on ? ' <span class="nfl-sort-arrow on">' + (st.dir === 'desc' ? '▼' : '▲') + '</span>' : ' <span class="nfl-sort-arrow idle">↕</span>');
  });
  if(!st) return;
  const tb = tbl.tBodies[0];
  if(!tb) return;
  // group each data row with any detail rows that follow it (e.g. expanded role logs)
  const groups = [];
  [...tb.rows].forEach(tr => {
    const detail = tr.cells.length === 1 && tr.cells[0].hasAttribute('colspan');
    if(detail && groups.length) groups[groups.length - 1].extra.push(tr);
    else groups.push({ tr, extra: [], i: groups.length });
  });
  if(groups.length && groups[0].tr.cells.length === 1 && groups[0].tr.cells[0].hasAttribute('colspan')) return; // empty-state row
  const dir = st.dir === 'asc' ? 1 : -1;
  const val = g => zssParse(zssText(g.tr.cells[st.col]));
  groups.forEach(g => { g.v = val(g); });
  groups.sort((a, b) => {
    const am = a.v === null, bm = b.v === null;
    if(am || bm){ if(am && bm) return a.i - b.i; return am ? 1 : -1; }
    let c;
    if(typeof a.v === 'string' || typeof b.v === 'string') c = String(a.v).localeCompare(String(b.v), undefined, { numeric: true });
    else c = a.v - b.v;
    return c ? c * dir : a.i - b.i;
  });
  groups.forEach(g => { tb.appendChild(g.tr); g.extra.forEach(x => tb.appendChild(x)); });
}
function zssRefresh(){
  document.querySelectorAll('#panel-nfl table[data-zss]').forEach(tbl => {
    if(tbl.dataset.zss === 'weather' && !tbl.tBodies[0]) return;
    zssApply(tbl, zssKey(tbl));
  });
}
function zssClick(th){
  const tbl = th.closest('table[data-zss]');
  if(!tbl) return;
  const key = zssKey(tbl);
  const col = [...th.parentNode.cells].indexOf(th);
  const st = ZSS[key];
  const txt = zssText(tbl.tBodies[0] && tbl.tBodies[0].rows[0] && tbl.tBodies[0].rows[0].cells[col]);
  const isText = typeof zssParse(txt) === 'string' && !/^\d{4}-\d{2}-\d{2}/.test(txt);
  const lbl = (th.dataset.zssLabel || th.innerText || '').replace(/<[^>]*>/g, '').trim().toLowerCase();
  const isRank = /^(rk|rank|arby rb rank)$/.test(lbl);
  if(st && st.col === col) st.dir = st.dir === 'desc' ? 'asc' : 'desc';
  else ZSS[key] = { col, dir: (isText || isRank) ? 'asc' : 'desc' };
  zssApply(tbl, key);
}
if(!window.__zsUniversalSort){
  window.__zsUniversalSort = true;
  document.addEventListener('click', e => {
    const th = e.target.closest && e.target.closest('#panel-nfl th.zss-th');
    if(th){ e.preventDefault(); e.stopPropagation(); zssClick(th); }
  });
  document.addEventListener('keydown', e => {
    if(e.key !== 'Enter' && e.key !== ' ') return;
    const th = e.target.closest && e.target.closest('#panel-nfl th.zss-th');
    if(th){ e.preventDefault(); zssClick(th); }
  });
}

/* ==================== ZS47: NFL "Every Quarter" rushing tab (#nfl/quarters) ==================== */
const NEQ = {
  data: null, loading: false, err: null, tried: false,
  thr: 5, win: 'season', game: 'all', pos: 'ALL', q: '', pt: false,
  sortKey: 'all', sortDir: -1, open: {},
};
const NEQ_WINS = [['season', 'Season', 0], ['l10', 'L10', 10], ['l5', 'L5', 5]];
const NEQ_THRS = [5, 10, 15, 20];
const NEQ_POS = [['ALL', 'All'], ['RB', 'RB'], ['QB', 'QB'], ['WR', 'WR']];

function neqLoad(){
  if(NEQ.data || NEQ.loading || NEQ.tried) return;
  NEQ.loading = true;
  fetch('./nfl_quarters.json?t=' + Math.floor(Date.now() / 60000))
    .then(r => { if(!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(d => { NEQ.data = d; NEQ.err = null; })
    .catch(e => { NEQ.err = String(e && e.message || e); })
    .finally(() => { NEQ.loading = false; NEQ.tried = true; if(ST.view === 'quarters') render(); });
}
function neqWinLabel(){ const w = NEQ_WINS.find(x => x[0] === NEQ.win); return w ? w[1] : 'Season'; }
function neqAllPlayers(){ return SLATE_DATA.players || (DATA && DATA.players) || {}; }
function neqWindowGames(p){
  const games = (p.games || []).slice().sort((a, b) => (a.week - b.week) || String(a.date).localeCompare(String(b.date)));
  const w = NEQ_WINS.find(x => x[0] === NEQ.win);
  const n = w ? w[2] : 0;
  return n ? games.slice(Math.max(0, games.length - n)) : games;
}
function neqQV(g, i){ return Number(g['q' + (i + 1)]) || 0; }
function neqQHit(g, i, thr){ return neqQV(g, i) >= thr; }
function neqQCount(g, thr){ let c = 0; for(let i = 0; i < 4; i++) if(neqQHit(g, i, thr)) c++; return c; }
function neqStats(p, thr){
  const games = neqWindowGames(p);
  const gp = games.length;
  const qh = [0, 0, 0, 0], qy = [0, 0, 0, 0];
  let all = 0, three = 0, tot = 0;
  games.forEach(g => {
    const c = neqQCount(g, thr);
    if(c === 4) all++;
    if(c >= 3) three++;
    for(let i = 0; i < 4; i++){ if(neqQHit(g, i, thr)) qh[i]++; qy[i] += neqQV(g, i); }
    tot += Number(g.tot) || 0;
  });
  let streakAll = 0, streak3 = 0, a = true, b = true;
  for(let k = games.length - 1; k >= 0 && (a || b); k--){
    const c = neqQCount(games[k], thr);
    if(a){ if(c === 4) streakAll++; else a = false; }
    if(b){ if(c >= 3) streak3++; else b = false; }
  }
  return {
    gp, all, three, allPct: gp ? all / gp * 100 : null, threePct: gp ? three / gp * 100 : null,
    qh, qpct: qh.map(x => gp ? x / gp * 100 : null), qavg: qy.map(v => gp ? v / gp : null),
    avg: gp ? tot / gp : null, streakAll, streak3, streak: streakAll > 0 ? streakAll : streak3,
    streakKind: streakAll > 0 ? 'all' : (streak3 > 0 ? '3+' : ''), games,
  };
}
function neqRows(){
  if(!NEQ.data) return [];
  const rows = [];
  const allP = neqAllPlayers();
  Object.keys(NEQ.data.players || {}).forEach(slug => {
    const p = NEQ.data.players[slug];
    if(NEQ.game !== 'all' && p.game_id !== NEQ.game) return;
    if(NEQ.pt && NEQ.game === 'all' && !primetimeGameIds().has(p.game_id)) return;
    if(NEQ.pos !== 'ALL' && String(p.pos || '').toUpperCase() !== NEQ.pos) return;
    if(NEQ.q){
      const hay = (p.name + ' ' + p.team + ' ' + (p.opp || '')).toLowerCase();
      if(!hay.includes(NEQ.q.toLowerCase())) return;
    }
    rows.push({ slug, p, st: neqStats(p, NEQ.thr), hasProfile: !!allP[slug] });
  });
  const key = NEQ.sortKey, dir = NEQ.sortDir;
  const val = r => {
    const s = r.st;
    if(!s.gp) return null;
    if(key === 'all') return s.allPct;
    if(key === 'three') return s.threePct;
    if(key === 'avg') return s.avg;
    if(key === 'streak') return s.streakAll * 1000 + s.streak3;
    const m = /^q([1-4])$/.exec(key);
    if(m) return s.qpct[+m[1] - 1];
    return s.allPct;
  };
  rows.sort((a, b) => {
    if(key === 'name') return dir * a.p.name.localeCompare(b.p.name) || a.p.name.localeCompare(b.p.name);
    const va = val(a), vb = val(b);
    if(va == null && vb == null) return a.p.name.localeCompare(b.p.name);
    if(va == null) return 1;
    if(vb == null) return -1;
    if(va !== vb) return dir * (va - vb);
    if(key === 'all' && a.st.all !== b.st.all) return b.st.all - a.st.all;
    if(key === 'three' && a.st.three !== b.st.three) return b.st.three - a.st.three;
    if((a.st.avg || 0) !== (b.st.avg || 0)) return (b.st.avg || 0) - (a.st.avg || 0);
    return a.p.name.localeCompare(b.p.name);
  });
  return rows;
}
function neqRateCls(pct){
  if(pct == null) return 'na';
  if(pct >= 60) return 'hi';
  if(pct >= 40) return 'mid';
  if(pct >= 20) return 'low';
  return 'zero';
}
function neqPct(pct){ return pct == null ? '—' : Math.round(pct) + '%'; }
function neqArrow(k){ return NEQ.sortKey !== k ? '' : '<span class="nfl-eq-arrow">' + (NEQ.sortDir < 0 ? '▼' : '▲') + '</span>'; }
function neqDateShort(s){
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  return m ? (Number(m[2]) + '/' + Number(m[3])) : String(s || '');
}
function neqMatchup(p){ return (p.home ? 'vs ' : '@ ') + (p.opp || ''); }
function neqLineTxt(p){ return p.rush_line != null ? 'Rush ' + p.rush_line : ''; }
function neqNameHtml(r, cls){
  const p = r.p;
  if(!r.hasProfile) return '<b class="' + cls + '">' + esc(p.name) + '</b>';
  return '<b class="' + cls + ' nfl-eq-link" data-eq-player="' + esc(r.slug) + '" role="link" tabindex="0" title="Open ' + esc(p.name) + ' rushing yards chart">' + esc(p.name) + '</b>';
}

function neqDetailHtml(r){
  const st = r.st, p = r.p, thr = NEQ.thr;
  const games = st.games.slice().reverse();
  let rows = '';
  games.forEach(g => {
    const c = neqQCount(g, thr);
    let cells = '';
    for(let i = 0; i < 4; i++){
      const hit = neqQHit(g, i, thr);
      cells += '<td class="nfl-eq-qc ' + (hit ? 'hit' : 'miss') + '"><b>' + neqQV(g, i) + '</b></td>';
    }
    const hasOt = g.ot != null;
    rows += '<tr><td class="nfl-eq-gd">W' + esc(g.week) + ' <small>' + esc(neqDateShort(g.date)) + '</small></td>' +
      '<td class="nfl-eq-go">' + (g.home ? 'vs' : '@') + ' ' + esc(g.opp) + '</td>' +
      cells +
      (hasOt ? '' : '') +
      '<td class="nfl-eq-gt">' + g.tot + (hasOt ? '<small class="nfl-eq-ot">OT ' + (g.ot > 0 ? '+' : '') + g.ot + '</small>' : '') + '</td>' +
      '<td class="nfl-eq-ga">' + (g.att || 0) + '</td>' +
      '<td class="nfl-eq-gb"><span class="nfl-eq-badge ' + (c === 4 ? 'hit' : (c >= 3 ? 'three' : 'miss')) + '">' + c + '/4</span></td></tr>';
  });
  return '<div class="nfl-eq-card" id="nfl-eq-card-' + esc(r.slug) + '">' +
    '<div class="nfl-eq-card-h">' +
    '<span class="nfl-eq-av nfl-eq-card-av">' + avatarHtml(p.headshot, p.name, 'nfl-eq-av-img') + '</span>' +
    '<div class="nfl-eq-card-t"><div class="nfl-eq-card-name">' + neqNameHtml(r, '') + '</div>' +
    '<div class="nfl-eq-card-sub">' + esc(p.team) + ' · ' + esc(p.pos || '') + ' · Week 16 ' + esc(neqMatchup(p)) + (p.rush_line != null ? ' · Rush yds line ' + p.rush_line : '') + '</div>' +
    '<div class="nfl-eq-card-readout">Rush for <b>' + thr + '+ YDS</b> in Every Quarter · <b>' + esc(neqWinLabel()) + '</b></div></div>' +
    '<div class="nfl-eq-card-rate ' + neqRateCls(st.allPct) + '"><b>' + neqPct(st.allPct) + '</b><small>' + st.all + '/' + st.gp + ' all 4 Q</small></div>' +
    '<div class="nfl-eq-card-rate three ' + neqRateCls(st.threePct) + '"><b>' + neqPct(st.threePct) + '</b><small>' + st.three + '/' + st.gp + ' 3+ Q</small></div>' +
    '<button type="button" class="nfl-eq-copy no-capture" data-eq-copy="' + esc(r.slug) + '">⧉ Copy Image</button>' +
    '<button type="button" class="nfl-eq-close no-capture" data-eq-close="' + esc(r.slug) + '" aria-label="Close">✕</button>' +
    '</div>' +
    '<div class="nfl-eq-card-sum">' +
    [0, 1, 2, 3].map(i => '<span class="nfl-eq-qs"><i>Q' + (i + 1) + '</i> <b class="' + neqRateCls(st.qpct[i]) + '">' + neqPct(st.qpct[i]) + '</b> <small>' + st.qh[i] + '/' + st.gp + ' · ' + (st.qavg[i] == null ? '—' : st.qavg[i].toFixed(1)) + ' yds</small></span>').join('') +
    '<span class="nfl-eq-qs"><i>Avg Rush</i> <b>' + (st.avg == null ? '—' : st.avg.toFixed(1)) + '</b> <small>yds/game</small></span>' +
    '<span class="nfl-eq-qs"><i>Streak</i> <b>' + st.streakAll + '</b> <small>all 4 Q · ' + st.streak3 + ' straight 3+ Q</small></span>' +
    '</div>' +
    '<div class="nfl-eq-gt-wrap"><table class="nfl-eq-grid"><thead><tr><th>Week</th><th>Opp</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th><th>Tot</th><th>Att</th><th>Qtrs</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="9" class="nfl-eq-none">No 2026 games in this window</td></tr>') +
    '</tbody></table></div>' +
    '<div class="nfl-eq-card-f">Green = ' + thr + '+ rushing yards in that quarter · Red = under ' + thr + ' (0 if no carry) · Tot = official game rushing yards (includes OT) · nflverse 2026 play-by-play · Zone Sharks</div>' +
    '</div>';
}

function neqResultsHtml(){
  if(!NEQ.data){
    return '<div class="nfl-eq-none">' + (NEQ.err ? 'Could not load quarter logs: ' + esc(NEQ.err) : 'Loading per-quarter rushing logs…') + '</div>';
  }
  const rows = neqRows();
  const thr = NEQ.thr;
  let body = '';
  rows.forEach((r, idx) => {
    const p = r.p, st = r.st;
    const open = !!NEQ.open[r.slug];
    let qcells = '';
    for(let i = 0; i < 4; i++){
      qcells += '<td class="nfl-eq-q">' + (st.gp ? '<b class="' + neqRateCls(st.qpct[i]) + '">' + neqPct(st.qpct[i]) + '</b><small>' + st.qh[i] + '/' + st.gp + ' · ' + st.qavg[i].toFixed(1) + 'y</small>' : '—') + '</td>';
    }
    const line = neqLineTxt(p);
    body += '<tr class="nfl-eq-row' + (open ? ' open' : '') + '" data-eq-row="' + esc(r.slug) + '" tabindex="0">' +
      '<td class="nfl-eq-rk">' + (idx + 1) + '</td>' +
      '<td class="nfl-eq-pl"><div class="nfl-eq-plc">' +
      '<span class="nfl-eq-av' + (r.hasProfile ? ' nfl-eq-link-av' : '') + '"' + (r.hasProfile ? ' data-eq-player="' + esc(r.slug) + '"' : '') + '>' + avatarHtml(p.headshot, p.name, 'nfl-eq-av-img') + '</span>' +
      '<span class="nfl-eq-pn">' + neqNameHtml(r, '') + '<small>' + esc(p.team) + ' · ' + esc(p.pos || '') + ' · ' + esc(neqMatchup(p)) + (line ? ' · <i class="nfl-eq-line">' + esc(line) + '</i>' : '') + '</small></span>' +
      '<span class="nfl-eq-caret">' + (open ? '▾' : '▸') + '</span></div></td>' +
      '<td class="nfl-eq-all">' + (st.gp ? '<b class="' + neqRateCls(st.allPct) + '">' + neqPct(st.allPct) + '</b><small>' + st.all + '/' + st.gp + '</small>' : '—') + '</td>' +
      '<td class="nfl-eq-three">' + (st.gp ? '<b class="' + neqRateCls(st.threePct) + '">' + neqPct(st.threePct) + '</b><small>' + st.three + '/' + st.gp + '</small>' : '—') + '</td>' +
      qcells +
      '<td class="nfl-eq-avg">' + (st.avg == null ? '—' : '<b>' + st.avg.toFixed(1) + '</b><small>' + st.gp + ' GP</small>') + '</td>' +
      '<td class="nfl-eq-str">' + (st.gp ? (st.streak > 0 ? '<b class="on' + (st.streakKind === '3+' ? ' three' : '') + '">' + st.streak + '</b>' : '<b>0</b>') + '<small>' + (st.streakKind === 'all' ? 'all 4Q' : (st.streakKind === '3+' ? '3+ Q' : st.gp + ' GP')) + '</small>' : '—') + '</td>' +
      '</tr>';
    if(open){
      body += '<tr class="nfl-eq-detail" data-eq-detail="' + esc(r.slug) + '"><td colspan="11">' + neqDetailHtml(r) + '</td></tr>';
    }
  });
  if(!rows.length) body = '<tr><td colspan="11" class="nfl-eq-none">No players match these filters</td></tr>';
  const th = (k, cls, label) => '<th class="' + cls + ' sortable' + (NEQ.sortKey === k ? ' on' : '') + '" data-eq-sort="' + k + '" tabindex="0" role="button" aria-sort="' + (NEQ.sortKey === k ? (NEQ.sortDir < 0 ? 'descending' : 'ascending') : 'none') + '">' + label + neqArrow(k) + '</th>';
  return '<div class="nfl-eq-count"><b>' + rows.length + '</b> rushers · <b>' + thr + '+</b> rushing yards in every quarter · <b>' + esc(neqWinLabel()) + '</b> · tap a row for the game-by-game quarter grid · tap a name for the player chart</div>' +
    '<div class="nfl-eq-tbl-wrap"><table class="nfl-eq-tbl"><thead><tr>' +
    '<th class="nfl-eq-rk">#</th>' +
    th('name', 'nfl-eq-pl', 'Player') +
    th('all', 'nfl-eq-all', 'All 4Q') +
    th('three', 'nfl-eq-three', '3+ Qtrs') +
    [1, 2, 3, 4].map(i => th('q' + i, 'nfl-eq-q', 'Q' + i)).join('') +
    th('avg', 'nfl-eq-avg', 'Avg Rush') +
    th('streak', 'nfl-eq-str', 'Streak') +
    '</tr></thead><tbody>' + body + '</tbody></table></div>';
}

function neqGameChips(){
  const gs = slateGames();
  let h = '<div class="nfl-eq-games" role="tablist" aria-label="Week 16 games">' +
    '<button type="button" class="nfl-eq-gchip all' + (NEQ.game === 'all' && !NEQ.pt ? ' on' : '') + '" data-eq-game="all">All ' + gs.length + ' Games</button>' +
    '<button type="button" class="nfl-eq-gchip nfl-pt-chip' + (NEQ.pt && NEQ.game === 'all' ? ' on' : '') + '" data-eq-pt="1" aria-pressed="' + (NEQ.pt && NEQ.game === 'all') + '" title="Primetime games only: kickoff 7:00 PM ET or later">' + PT_MOON + ' Primetime <small>' + primetimeGames().length + '</small></button>';
  gs.forEach(g => {
    h += '<button type="button" class="nfl-eq-gchip' + (NEQ.game === g.id ? ' on' : '') + '" data-eq-game="' + esc(g.id) + '">' +
      logoOf(g.away) + '<span>' + esc(g.away) + '</span><span class="nfl-eq-at">@</span>' + logoOf(g.home) + '<span>' + esc(g.home) + '</span>' +
      '<small>' + esc(String(g.weekday || '').slice(0, 3)) + '</small></button>';
  });
  return h + '</div>';
}

function renderQuartersTab(){
  if(!NEQ.data && !NEQ.tried) neqLoad();
  return '<div class="nfl-eq">' +
    '<div class="nfl-eq-hero">' +
    '<div class="nfl-eq-hero-top"><div><div class="nfl-eq-title">⏱️ Every Quarter · Rushing Yards</div>' +
    '<div class="nfl-eq-sub">How often each rusher gains the yard line in <b>every quarter</b> (Q1, Q2, Q3 and Q4) · official 2026 nflverse play-by-play, Weeks 1–15</div></div></div>' +
    '<div class="nfl-eq-controls">' +
    '<div class="nfl-eq-ctl"><span class="nfl-eq-lbl">Rush yds in each quarter</span><div class="nfl-eq-presets">' + NEQ_THRS.map(n => '<button type="button" class="nfl-eq-pill' + (NEQ.thr === n ? ' on' : '') + '" data-eq-thr="' + n + '">' + n + '+</button>').join('') + '</div></div>' +
    '<div class="nfl-eq-ctl"><span class="nfl-eq-lbl">Window</span><div class="nfl-eq-seg" role="group" aria-label="Window">' + NEQ_WINS.map(w => '<button type="button" data-eq-win="' + w[0] + '" class="' + (NEQ.win === w[0] ? 'on' : '') + '">' + w[1] + '</button>').join('') + '</div></div>' +
    '<div class="nfl-eq-ctl"><span class="nfl-eq-lbl">Position</span><div class="nfl-eq-seg" role="group" aria-label="Position">' + NEQ_POS.map(x => '<button type="button" data-eq-pos="' + x[0] + '" class="' + (NEQ.pos === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></div>' +
    '<div class="nfl-eq-ctl nfl-eq-ctl-search"><span class="nfl-eq-lbl">Search</span><input type="search" id="nfl-eq-search" class="nfl-eq-search" placeholder="Player or team…" value="' + esc(NEQ.q) + '" autocomplete="off"></div>' +
    '</div>' +
    '<div class="nfl-eq-readout" id="nfl-eq-readout">Rush for <b>' + NEQ.thr + '+ YDS</b> in Every Quarter · <b>' + esc(neqWinLabel()) + '</b></div>' +
    neqGameChips() +
    '</div>' +
    '<div id="nfl-eq-results">' + neqResultsHtml() + '</div>' +
    '</div>';
}

function neqSyncControls(){
  const root = document.querySelector('#panel-nfl .nfl-eq');
  if(!root) return;
  root.querySelectorAll('[data-eq-thr]').forEach(b => b.classList.toggle('on', Number(b.dataset.eqThr) === NEQ.thr));
  root.querySelectorAll('[data-eq-win]').forEach(b => b.classList.toggle('on', b.dataset.eqWin === NEQ.win));
  root.querySelectorAll('[data-eq-pos]').forEach(b => b.classList.toggle('on', b.dataset.eqPos === NEQ.pos));
  root.querySelectorAll('[data-eq-game]').forEach(b => b.classList.toggle('on', b.dataset.eqGame === NEQ.game && !(NEQ.pt && b.dataset.eqGame === 'all')));
  root.querySelectorAll('[data-eq-pt]').forEach(b => { const on = NEQ.pt && NEQ.game === 'all'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  const ro = root.querySelector('#nfl-eq-readout');
  if(ro) ro.innerHTML = 'Rush for <b>' + NEQ.thr + '+ YDS</b> in Every Quarter · <b>' + esc(neqWinLabel()) + '</b>';
}
function neqUpdateResults(){
  const box = document.querySelector('#panel-nfl #nfl-eq-results');
  if(!box) return;
  box.innerHTML = neqResultsHtml();
  neqSyncControls();
}
function neqOpenPlayer(slug){
  if(!neqAllPlayers()[slug]) return;
  openPlayer(slug, 'player_rush_yds', null, 'o');
}
function neqSort(k){
  if(NEQ.sortKey === k) NEQ.sortDir = -NEQ.sortDir;
  else { NEQ.sortKey = k; NEQ.sortDir = k === 'name' ? 1 : -1; }
  neqUpdateResults();
}
function bindQuartersTab(root){
  const se = root.querySelector('#nfl-eq-search');
  if(se && !se._neqBound){
    se._neqBound = true;
    se.addEventListener('input', e => { NEQ.q = e.target.value.trim(); neqUpdateResults(); });
  }
  if(root._neqClickBound) return;
  root._neqClickBound = true;
  root.addEventListener('click', ev => {
    if(ST.view !== 'quarters' && !(ST.view === 'player' && ST.underView === 'quarters')) return;
    const t = ev.target;
    if(!t.closest || !t.closest('.nfl-eq')) return;
    const pl = t.closest('[data-eq-player]');
    if(pl){ ev.preventDefault(); ev.stopPropagation(); neqOpenPlayer(pl.dataset.eqPlayer); return; }
    if(ST.view !== 'quarters') return;
    const thr = t.closest('[data-eq-thr]');
    if(thr){ NEQ.thr = Number(thr.dataset.eqThr) || 5; neqUpdateResults(); return; }
    const win = t.closest('[data-eq-win]');
    if(win){ NEQ.win = win.dataset.eqWin; neqUpdateResults(); return; }
    const pos = t.closest('[data-eq-pos]');
    if(pos){ NEQ.pos = pos.dataset.eqPos; neqUpdateResults(); return; }
    const gm = t.closest('[data-eq-game]');
    if(gm){ NEQ.game = gm.dataset.eqGame || 'all'; NEQ.pt = false; neqUpdateResults(); return; }
    const ptb = t.closest('[data-eq-pt]');
    if(ptb){ NEQ.pt = !(NEQ.pt && NEQ.game === 'all'); NEQ.game = 'all'; neqUpdateResults(); return; }
    const so = t.closest('[data-eq-sort]');
    if(so){ neqSort(so.dataset.eqSort); return; }
    const cp = t.closest('[data-eq-copy]');
    if(cp){
      const node = root.querySelector('#nfl-eq-card-' + CSS.escape(cp.dataset.eqCopy));
      if(node && window.ZS_COPY && window.ZS_COPY.copyImage){
        const cw = Math.round(node.getBoundingClientRect().width);
        window.ZS_COPY.copyImage(node, cp, cw < 560 ? cw : Math.min(900, cw));
      }
      return;
    }
    const cl = t.closest('[data-eq-close]');
    if(cl){ delete NEQ.open[cl.dataset.eqClose]; neqUpdateResults(); return; }
    if(t.closest('.nfl-eq-detail')) return;
    const row = t.closest('[data-eq-row]');
    if(row){
      const s = row.dataset.eqRow;
      if(NEQ.open[s]) delete NEQ.open[s]; else NEQ.open[s] = true;
      neqUpdateResults();
    }
  });
  root.addEventListener('keydown', ev => {
    if(ev.key !== 'Enter' && ev.key !== ' ') return;
    const t = ev.target;
    if(!t.closest) return;
    const pl = t.closest('[data-eq-player]');
    if(pl && t === pl){ ev.preventDefault(); ev.stopPropagation(); neqOpenPlayer(pl.dataset.eqPlayer); return; }
    const so = t.closest('[data-eq-sort]');
    if(so && t === so){ ev.preventDefault(); neqSort(so.dataset.eqSort); return; }
    const row = t.closest('[data-eq-row]');
    if(row && t === row && ST.view === 'quarters'){
      ev.preventDefault();
      const s = row.dataset.eqRow;
      if(NEQ.open[s]) delete NEQ.open[s]; else NEQ.open[s] = true;
      neqUpdateResults();
    }
  });
}
/* ==================== end ZS47 ==================== */

/* ==================== ZS48: NFL "Drive Splits" tab (#nfl/drives) ==================== */
const NDS = {
  data: null, loading: false, err: null, tried: false,
  drive: 'd1', mode: 'rec', win: 'season', game: 'all', pos: 'ALL', min: true, q: '', pt: false,
  sortKey: 'share', sortDir: -1, open: {},
};
const NDS_DRIVES = [['d1', 'Drive 1'], ['d2', 'Drive 2'], ['d3', 'Drive 3'], ['d4', 'Drive 4'], ['d5p', 'Drive 5+'], ['all', 'All Drives']];
const NDS_WINS = [['season', 'Season', 0], ['l10', 'L10', 10], ['l5', 'L5', 5]];
const NDS_POS = [['ALL', 'All'], ['WR', 'WR'], ['TE', 'TE'], ['RB', 'RB'], ['QB', 'QB']];
const NDS_BUCKETS = ['d1', 'd2', 'd3', 'd4', 'd5p'];
// game row: [week, opp, home, team, then per bucket: tgt, rec, rec_yds, rec_td, rec_fd, att, rush_yds, rush_td, rush_fd, team_tgt, team_carries]

function ndsLoad(){
  if(NDS.data || NDS.loading || NDS.tried) return;
  NDS.loading = true;
  fetch('./nfl_drives.json?t=' + Math.floor(Date.now() / 60000))
    .then(r => { if(!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(d => { NDS.data = d; NDS.err = null; })
    .catch(e => { NDS.err = String(e && e.message || e); })
    .finally(() => { NDS.loading = false; NDS.tried = true; if(ST.view === 'drives') render(); });
}
function ndsAllPlayers(){ return SLATE_DATA.players || (DATA && DATA.players) || {}; }
function ndsDriveLabel(k){ const d = NDS_DRIVES.find(x => x[0] === k); return d ? d[1] : 'Drive 1'; }
function ndsWinLabel(){ const w = NDS_WINS.find(x => x[0] === NDS.win); return w ? w[1] : 'Season'; }
function ndsIsRec(){ return NDS.mode !== 'rush'; }
function ndsVolLabel(pl){ return ndsIsRec() ? (pl ? 'Targets' : 'Tgts') : 'Carries'; }
function ndsWindowGames(p){
  const games = (p.games || []).slice().sort((a, b) => a[0] - b[0]);
  const w = NDS_WINS.find(x => x[0] === NDS.win);
  const n = w ? w[2] : 0;
  return n ? games.slice(Math.max(0, games.length - n)) : games;
}
// aggregate one drive bucket ('all' = every bucket) over the window
function ndsAgg(games, bucket, rec){
  const o = { vol: 0, rec: 0, yds: 0, td: 0, fd: 0, team: 0, gp: 0 };
  games.forEach(g => {
    let teamDrive = 0;
    NDS_BUCKETS.forEach((b, i) => {
      if(bucket !== 'all' && b !== bucket) return;
      const k = 4 + i * 11;
      if(rec){
        o.vol += g[k] || 0; o.rec += g[k + 1] || 0; o.yds += g[k + 2] || 0; o.td += g[k + 3] || 0; o.fd += g[k + 4] || 0;
        o.team += g[k + 9] || 0; teamDrive += g[k + 9] || 0;
      } else {
        o.vol += g[k + 5] || 0; o.yds += g[k + 6] || 0; o.td += g[k + 7] || 0; o.fd += g[k + 8] || 0;
        o.team += g[k + 10] || 0; teamDrive += g[k + 10] || 0;
      }
    });
    if(teamDrive > 0) o.gp++;
  });
  o.share = o.team > 0 ? o.vol / o.team * 100 : null;
  o.ypc = o.vol > 0 ? o.yds / o.vol : null;
  return o;
}
function ndsStats(p, drive, mode){
  const rec = mode !== 'rush';
  const games = ndsWindowGames(p);
  const normal = ndsAgg(games, 'all', rec);
  const sel = ndsAgg(games, drive, rec);
  const delta = (sel.share != null && normal.share != null) ? sel.share - normal.share : null;
  const matrix = NDS_BUCKETS.map(b => {
    const a = ndsAgg(games, b, rec);
    a.delta = (a.share != null && normal.share != null) ? a.share - normal.share : null;
    return a;
  });
  return { gp: games.length, sel, normal, delta, matrix, games };
}
function ndsPct(v){ return v == null ? '—' : v.toFixed(1) + '%'; }
function ndsDelta(v){ if(v == null) return '—'; const r = Math.round(v * 10) / 10; return (r > 0 ? '+' : (r < 0 ? '−' : '')) + Math.abs(r).toFixed(1) + '%'; }
function ndsDeltaCls(v){ if(v == null) return 'na'; const r = Math.round(v * 10) / 10; return r > 0 ? 'up' : (r < 0 ? 'down' : 'flat'); }
function ndsMatchup(p){ return (p.home ? 'vs ' : '@ ') + (p.opp || ''); }
function ndsArrow(k){ return NDS.sortKey !== k ? '' : '<span class="nfl-ds-arrow">' + (NDS.sortDir < 0 ? '▼' : '▲') + '</span>'; }
function ndsNameHtml(r, cls){
  const p = r.p;
  if(!r.hasProfile) return '<b class="' + cls + '">' + esc(p.name) + '</b>';
  return '<b class="' + cls + ' nfl-ds-link" data-ds-player="' + esc(r.slug) + '" role="link" tabindex="0" title="Open ' + esc(p.name) + ' ' + (ndsIsRec() ? 'receiving' : 'rushing') + ' yards chart">' + esc(p.name) + '</b>';
}
function ndsRows(){
  if(!NDS.data) return [];
  const rows = [];
  const allP = ndsAllPlayers();
  const rec = ndsIsRec();
  Object.keys(NDS.data.players || {}).forEach(slug => {
    const p = NDS.data.players[slug];
    if(NDS.game !== 'all' && p.game_id !== NDS.game) return;
    if(NDS.pt && NDS.game === 'all' && !primetimeGameIds().has(p.game_id)) return;
    if(NDS.pos !== 'ALL' && String(p.pos || '').toUpperCase() !== NDS.pos) return;
    if(NDS.q){
      const hay = (p.name + ' ' + p.team + ' ' + (p.opp || '')).toLowerCase();
      if(!hay.includes(NDS.q.toLowerCase())) return;
    }
    const st = ndsStats(p, NDS.drive, NDS.mode);
    if(NDS.min && st.sel.vol < 3) return;
    if(!NDS.min && st.normal.vol < 1 && st.sel.vol < 1) return;
    rows.push({ slug, p, st, hasProfile: !!allP[slug] });
  });
  const key = NDS.sortKey, dir = NDS.sortDir;
  const val = r => {
    const s = r.st;
    if(key === 'share') return s.sel.share;
    if(key === 'normal') return s.normal.share;
    if(key === 'delta') return s.delta;
    if(key === 'vol') return s.sel.vol;
    if(key === 'rec') return rec ? s.sel.rec : s.sel.ypc;
    if(key === 'yds') return s.sel.yds;
    if(key === 'td') return s.sel.td;
    if(key === 'fd') return s.sel.fd;
    return s.sel.share;
  };
  rows.sort((a, b) => {
    if(key === 'name') return dir * a.p.name.localeCompare(b.p.name);
    const va = val(a), vb = val(b);
    if(va == null && vb == null) return a.p.name.localeCompare(b.p.name);
    if(va == null) return 1;
    if(vb == null) return -1;
    if(va !== vb) return dir * (va - vb);
    if(a.st.sel.vol !== b.st.sel.vol) return b.st.sel.vol - a.st.sel.vol;
    return a.p.name.localeCompare(b.p.name);
  });
  return rows;
}

function ndsDetailHtml(r){
  const p = r.p, st = r.st, rec = ndsIsRec();
  const labels = ['Drive 1', 'Drive 2', 'Drive 3', 'Drive 4', 'Drive 5+'];
  const cols = NDS_BUCKETS.map((b, i) => ({ b, label: labels[i], a: st.matrix[i] }));
  const selIdx = NDS_BUCKETS.indexOf(NDS.drive);
  const head = '<tr><th class="nfl-ds-mh">Metric</th>' + cols.map((c, i) => '<th class="' + (i === selIdx ? 'sel' : '') + '">' + c.label + '</th>').join('') + '<th class="all">All Drives</th></tr>';
  const cell = (c, i, html, cls) => '<td class="' + (cls || '') + (i === selIdx ? ' sel' : '') + '">' + html + '</td>';
  const rowS = '<tr><td class="nfl-ds-mh">' + (rec ? 'Target Share' : 'Carry Share') + '</td>' + cols.map((c, i) => cell(c, i, '<b>' + ndsPct(c.a.share) + '</b>')).join('') + '<td class="all"><b>' + ndsPct(st.normal.share) + '</b></td></tr>';
  const rowD = '<tr><td class="nfl-ds-mh">Delta vs Normal</td>' + cols.map((c, i) => cell(c, i, '<b class="nfl-ds-dl ' + ndsDeltaCls(c.a.delta) + '">' + ndsDelta(c.a.delta) + '</b>')).join('') + '<td class="all">—</td></tr>';
  const rowV = '<tr><td class="nfl-ds-mh">' + ndsVolLabel() + '</td>' + cols.map((c, i) => cell(c, i, c.a.vol + ' <small>/ ' + c.a.team + ' team</small>')).join('') + '<td class="all">' + st.normal.vol + ' <small>/ ' + st.normal.team + ' team</small></td></tr>';
  const rowR = rec ? '<tr><td class="nfl-ds-mh">Receptions</td>' + cols.map((c, i) => cell(c, i, String(c.a.rec))).join('') + '<td class="all">' + st.normal.rec + '</td></tr>'
    : '<tr><td class="nfl-ds-mh">Yds / Carry</td>' + cols.map((c, i) => cell(c, i, c.a.ypc == null ? '—' : c.a.ypc.toFixed(1))).join('') + '<td class="all">' + (st.normal.ypc == null ? '—' : st.normal.ypc.toFixed(1)) + '</td></tr>';
  const rowY = '<tr><td class="nfl-ds-mh">' + (rec ? 'Rec Yards' : 'Rush Yards') + '</td>' + cols.map((c, i) => cell(c, i, String(c.a.yds))).join('') + '<td class="all">' + st.normal.yds + '</td></tr>';
  const rowT = '<tr><td class="nfl-ds-mh">TDs</td>' + cols.map((c, i) => cell(c, i, String(c.a.td))).join('') + '<td class="all">' + st.normal.td + '</td></tr>';
  const rowF = '<tr><td class="nfl-ds-mh">1st Downs</td>' + cols.map((c, i) => cell(c, i, String(c.a.fd))).join('') + '<td class="all">' + st.normal.fd + '</td></tr>';
  // mini bars of share by drive
  const maxS = Math.max(1, ...st.matrix.map(a => a.share || 0), st.normal.share || 0);
  const bars = '<div class="nfl-ds-bars">' + cols.map((c, i) => {
    const s = c.a.share;
    return '<div class="nfl-ds-bar' + (i === selIdx ? ' sel' : '') + '"><div class="nfl-ds-bar-t"><i style="height:' + (s == null ? 0 : Math.round(s / maxS * 100)) + '%"></i>' +
      (st.normal.share != null ? '<u style="bottom:' + Math.round(st.normal.share / maxS * 100) + '%"></u>' : '') + '</div>' +
      '<b>' + ndsPct(s) + '</b><small>' + c.label + '</small></div>';
  }).join('') + '</div>';
  return '<div class="nfl-ds-card" id="nfl-ds-card-' + esc(r.slug) + '">' +
    '<div class="nfl-ds-card-h">' +
    '<span class="nfl-ds-av nfl-ds-card-av">' + avatarHtml(p.headshot, p.name, 'nfl-ds-av-img') + '</span>' +
    '<div class="nfl-ds-card-t"><div class="nfl-ds-card-name">' + ndsNameHtml(r, '') + '</div>' +
    '<div class="nfl-ds-card-sub">' + esc(p.team) + ' · ' + esc(p.pos || '') + ' · Week 16 ' + esc(ndsMatchup(p)) + ' · ' + st.gp + ' games (' + esc(ndsWinLabel()) + ')</div>' +
    '<div class="nfl-ds-card-readout">' + (rec ? 'Target' : 'Carry') + ' share by drive · <b>' + esc(ndsDriveLabel(NDS.drive)) + '</b> · <b>' + esc(ndsWinLabel()) + '</b></div></div>' +
    '<div class="nfl-ds-card-rate"><b>' + ndsPct(st.sel.share) + '</b><small>' + esc(ndsDriveLabel(NDS.drive)) + ' share</small></div>' +
    '<div class="nfl-ds-card-rate"><b class="nfl-ds-dl ' + ndsDeltaCls(st.delta) + '">' + ndsDelta(st.delta) + '</b><small>vs ' + ndsPct(st.normal.share) + ' normal</small></div>' +
    '<button type="button" class="nfl-ds-copy no-capture" data-ds-copy="' + esc(r.slug) + '">📷 Copy Image</button>' +
    '<button type="button" class="nfl-ds-close no-capture" data-ds-close="' + esc(r.slug) + '" aria-label="Close">✕</button>' +
    '</div>' +
    bars +
    '<div class="nfl-ds-mx-wrap"><table class="nfl-ds-mx"><thead>' + head + '</thead><tbody>' + rowS + rowD + rowV + rowR + rowY + rowT + rowF + '</tbody></table></div>' +
    '<div class="nfl-ds-card-f">Drive N = ' + esc(p.team) + '’s Nth possession of the game · dashed line = normal share across all drives · ' + (rec ? 'targets' : 'carries (excl. QB kneels)') + ' · nflverse 2026 play-by-play, Weeks 1–15 · Zone Sharks</div>' +
    '</div>';
}

function ndsResultsHtml(){
  if(!NDS.data){
    return '<div class="nfl-ds-none">' + (NDS.err ? 'Could not load drive splits: ' + esc(NDS.err) : 'Loading drive splits…') + '</div>';
  }
  const rows = ndsRows();
  const rec = ndsIsRec();
  let body = '';
  rows.forEach((r, idx) => {
    const p = r.p, st = r.st, s = st.sel;
    const open = !!NDS.open[r.slug];
    body += '<tr class="nfl-ds-row' + (open ? ' open' : '') + '" data-ds-row="' + esc(r.slug) + '" tabindex="0">' +
      '<td class="nfl-ds-rk">' + (idx + 1) + '</td>' +
      '<td class="nfl-ds-pl"><div class="nfl-ds-plc">' +
      '<span class="nfl-ds-av' + (r.hasProfile ? ' nfl-ds-link-av' : '') + '"' + (r.hasProfile ? ' data-ds-player="' + esc(r.slug) + '"' : '') + '>' + avatarHtml(p.headshot, p.name, 'nfl-ds-av-img') + '</span>' +
      '<span class="nfl-ds-pn">' + ndsNameHtml(r, '') + '<small>' + esc(p.team) + ' · ' + esc(p.pos || '') + ' · ' + esc(ndsMatchup(p)) + '</small></span>' +
      '<span class="nfl-ds-caret">' + (open ? '▾' : '▸') + '</span></div></td>' +
      '<td class="nfl-ds-share"><b>' + ndsPct(s.share) + '</b><small>' + s.vol + '/' + s.team + '</small></td>' +
      '<td class="nfl-ds-normal"><b>' + ndsPct(st.normal.share) + '</b><small>' + st.normal.vol + '/' + st.normal.team + '</small></td>' +
      '<td class="nfl-ds-delta"><b class="nfl-ds-dl ' + ndsDeltaCls(st.delta) + '">' + ndsDelta(st.delta) + '</b></td>' +
      '<td class="nfl-ds-vol"><b>' + s.vol + '</b><small>' + st.gp + ' GP</small></td>' +
      '<td class="nfl-ds-rec">' + (rec ? '<b>' + s.rec + '</b>' : (s.ypc == null ? '—' : '<b>' + s.ypc.toFixed(1) + '</b>')) + '</td>' +
      '<td class="nfl-ds-yds"><b>' + s.yds + '</b></td>' +
      '<td class="nfl-ds-td"><b' + (s.td > 0 ? ' class="on"' : '') + '>' + s.td + '</b></td>' +
      '<td class="nfl-ds-fd"><b>' + s.fd + '</b></td>' +
      '</tr>';
    if(open) body += '<tr class="nfl-ds-detail" data-ds-detail="' + esc(r.slug) + '"><td colspan="11">' + ndsDetailHtml(r) + '</td></tr>';
  });
  if(!rows.length) body = '<tr><td colspan="11" class="nfl-ds-none">No players match these filters</td></tr>';
  const th = (k, cls, label) => '<th class="' + cls + ' sortable' + (NDS.sortKey === k ? ' on' : '') + '" data-ds-sort="' + k + '" tabindex="0" role="button" aria-sort="' + (NDS.sortKey === k ? (NDS.sortDir < 0 ? 'descending' : 'ascending') : 'none') + '">' + label + ndsArrow(k) + '</th>';
  return '<div class="nfl-ds-count"><b>' + rows.length + '</b> players · <b>' + esc(ndsDriveLabel(NDS.drive)) + '</b> · ' + (rec ? 'Receiving / Targets' : 'Rushing / Carries') + ' · <b>' + esc(ndsWinLabel()) + '</b>' + (NDS.min ? ' · min 3+ ' + ndsVolLabel().toLowerCase() + ' on this drive' : '') + ' · tap a row for the Drive 1–5+ matrix · tap a name for the player chart</div>' +
    '<div class="nfl-ds-tbl-wrap"><table class="nfl-ds-tbl"><thead><tr>' +
    '<th class="nfl-ds-rk">#</th>' +
    th('name', 'nfl-ds-pl', 'Player') +
    th('share', 'nfl-ds-share', 'Drive Share') +
    th('normal', 'nfl-ds-normal', 'Normal Share') +
    th('delta', 'nfl-ds-delta', 'Delta') +
    th('vol', 'nfl-ds-vol', ndsVolLabel()) +
    th('rec', 'nfl-ds-rec', rec ? 'Rec' : 'YPC') +
    th('yds', 'nfl-ds-yds', 'Yds') +
    th('td', 'nfl-ds-td', 'TDs') +
    th('fd', 'nfl-ds-fd', '1st Dn') +
    '</tr></thead><tbody>' + body + '</tbody></table></div>';
}

function ndsGameChips(){
  const gs = slateGames();
  let h = '<div class="nfl-ds-games" role="tablist" aria-label="Week 16 games">' +
    '<button type="button" class="nfl-ds-gchip all' + (NDS.game === 'all' && !NDS.pt ? ' on' : '') + '" data-ds-game="all">All ' + gs.length + ' Games</button>' +
    '<button type="button" class="nfl-ds-gchip nfl-pt-chip' + (NDS.pt && NDS.game === 'all' ? ' on' : '') + '" data-ds-pt="1" aria-pressed="' + (NDS.pt && NDS.game === 'all') + '" title="Primetime games only: kickoff 7:00 PM ET or later">' + PT_MOON + ' Primetime <small>' + primetimeGames().length + '</small></button>';
  gs.forEach(g => {
    h += '<button type="button" class="nfl-ds-gchip' + (NDS.game === g.id ? ' on' : '') + '" data-ds-game="' + esc(g.id) + '">' +
      logoOf(g.away) + '<span>' + esc(g.away) + '</span><span class="nfl-ds-at">@</span>' + logoOf(g.home) + '<span>' + esc(g.home) + '</span>' +
      '<small>' + esc(String(g.weekday || '').slice(0, 3)) + '</small></button>';
  });
  return h + '</div>';
}
function ndsReadoutHtml(){
  return '<b>' + esc(ndsDriveLabel(NDS.drive)) + '</b> · ' + (ndsIsRec() ? 'Target share' : 'Carry share') + ' vs normal share · <b>' + esc(ndsWinLabel()) + '</b>';
}
function renderDrivesTab(){
  if(!NDS.data && !NDS.tried) ndsLoad();
  return '<div class="nfl-ds">' +
    '<div class="nfl-ds-hero">' +
    '<div class="nfl-ds-hero-top"><div><div class="nfl-ds-title">🏈 Drive Splits · Target &amp; Carry Share by Drive</div>' +
    '<div class="nfl-ds-sub">Each player’s share of team <b>targets</b> or <b>carries</b> on the offense’s 1st, 2nd, 3rd, 4th and 5th+ drive of the game, compared with their normal share · official 2026 nflverse play-by-play, Weeks 1–15</div></div></div>' +
    '<div class="nfl-ds-controls">' +
    '<div class="nfl-ds-ctl"><span class="nfl-ds-lbl">Drive</span><div class="nfl-ds-presets">' + NDS_DRIVES.map(x => '<button type="button" class="nfl-ds-pill' + (NDS.drive === x[0] ? ' on' : '') + '" data-ds-drive="' + x[0] + '">' + x[1] + '</button>').join('') + '</div></div>' +
    '<div class="nfl-ds-ctl"><span class="nfl-ds-lbl">Mode</span><div class="nfl-ds-seg" role="group" aria-label="Mode"><button type="button" data-ds-mode="rec" class="' + (ndsIsRec() ? 'on' : '') + '">Receiving / Targets</button><button type="button" data-ds-mode="rush" class="' + (!ndsIsRec() ? 'on' : '') + '">Rushing / Carries</button></div></div>' +
    '<div class="nfl-ds-ctl"><span class="nfl-ds-lbl">Window</span><div class="nfl-ds-seg" role="group" aria-label="Window">' + NDS_WINS.map(w => '<button type="button" data-ds-win="' + w[0] + '" class="' + (NDS.win === w[0] ? 'on' : '') + '">' + w[1] + '</button>').join('') + '</div></div>' +
    '<div class="nfl-ds-ctl"><span class="nfl-ds-lbl">Position</span><div class="nfl-ds-seg" role="group" aria-label="Position">' + NDS_POS.map(x => '<button type="button" data-ds-pos="' + x[0] + '" class="' + (NDS.pos === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></div>' +
    '<div class="nfl-ds-ctl"><span class="nfl-ds-lbl">Min sample</span><div class="nfl-ds-seg" role="group" aria-label="Min sample"><button type="button" data-ds-min="1" class="' + (NDS.min ? 'on' : '') + '">Min 3+</button><button type="button" data-ds-min="0" class="' + (!NDS.min ? 'on' : '') + '">All</button></div></div>' +
    '<div class="nfl-ds-ctl nfl-ds-ctl-search"><span class="nfl-ds-lbl">Search</span><input type="search" id="nfl-ds-search" class="nfl-ds-search" placeholder="Player or team…" value="' + esc(NDS.q) + '" autocomplete="off"></div>' +
    '</div>' +
    '<div class="nfl-ds-readout" id="nfl-ds-readout">' + ndsReadoutHtml() + '</div>' +
    ndsGameChips() +
    '</div>' +
    '<div id="nfl-ds-results">' + ndsResultsHtml() + '</div>' +
    '</div>';
}
function ndsSyncControls(){
  const root = document.querySelector('#panel-nfl .nfl-ds');
  if(!root) return;
  root.querySelectorAll('[data-ds-drive]').forEach(b => b.classList.toggle('on', b.dataset.dsDrive === NDS.drive));
  root.querySelectorAll('[data-ds-mode]').forEach(b => b.classList.toggle('on', b.dataset.dsMode === NDS.mode));
  root.querySelectorAll('[data-ds-win]').forEach(b => b.classList.toggle('on', b.dataset.dsWin === NDS.win));
  root.querySelectorAll('[data-ds-pos]').forEach(b => b.classList.toggle('on', b.dataset.dsPos === NDS.pos));
  root.querySelectorAll('[data-ds-min]').forEach(b => b.classList.toggle('on', (b.dataset.dsMin === '1') === NDS.min));
  root.querySelectorAll('[data-ds-game]').forEach(b => b.classList.toggle('on', b.dataset.dsGame === NDS.game && !(NDS.pt && b.dataset.dsGame === 'all')));
  root.querySelectorAll('[data-ds-pt]').forEach(b => { const on = NDS.pt && NDS.game === 'all'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  const ro = root.querySelector('#nfl-ds-readout');
  if(ro) ro.innerHTML = ndsReadoutHtml();
}
function ndsUpdateResults(){
  const box = document.querySelector('#panel-nfl #nfl-ds-results');
  if(!box) return;
  box.innerHTML = ndsResultsHtml();
  ndsSyncControls();
}
function ndsOpenPlayer(slug){
  if(!ndsAllPlayers()[slug]) return;
  openPlayer(slug, ndsIsRec() ? 'player_reception_yds' : 'player_rush_yds', null, 'o');
}
function ndsSort(k){
  if(NDS.sortKey === k) NDS.sortDir = -NDS.sortDir;
  else { NDS.sortKey = k; NDS.sortDir = k === 'name' ? 1 : -1; }
  ndsUpdateResults();
}
function ndsToggleRow(s){
  if(NDS.open[s]) delete NDS.open[s]; else NDS.open[s] = true;
  ndsUpdateResults();
}
function bindDrivesTab(root){
  const se = root.querySelector('#nfl-ds-search');
  if(se && !se._ndsBound){
    se._ndsBound = true;
    se.addEventListener('input', e => { NDS.q = e.target.value.trim(); ndsUpdateResults(); });
  }
  if(root._ndsClickBound) return;
  root._ndsClickBound = true;
  root.addEventListener('click', ev => {
    if(ST.view !== 'drives' && !(ST.view === 'player' && ST.underView === 'drives')) return;
    const t = ev.target;
    if(!t.closest || !t.closest('.nfl-ds')) return;
    const pl = t.closest('[data-ds-player]');
    if(pl){ ev.stopPropagation(); ndsOpenPlayer(pl.dataset.dsPlayer); return; }
    let b;
    if((b = t.closest('[data-ds-drive]'))){ NDS.drive = b.dataset.dsDrive; ndsUpdateResults(); return; }
    if((b = t.closest('[data-ds-mode]'))){ NDS.mode = b.dataset.dsMode === 'rush' ? 'rush' : 'rec'; ndsUpdateResults(); return; }
    if((b = t.closest('[data-ds-win]'))){ NDS.win = b.dataset.dsWin; ndsUpdateResults(); return; }
    if((b = t.closest('[data-ds-pos]'))){ NDS.pos = b.dataset.dsPos; ndsUpdateResults(); return; }
    if((b = t.closest('[data-ds-min]'))){ NDS.min = b.dataset.dsMin === '1'; ndsUpdateResults(); return; }
    if((b = t.closest('[data-ds-game]'))){ NDS.game = b.dataset.dsGame || 'all'; NDS.pt = false; ndsUpdateResults(); return; }
    if((b = t.closest('[data-ds-pt]'))){ NDS.pt = !(NDS.pt && NDS.game === 'all'); NDS.game = 'all'; ndsUpdateResults(); return; }
    if((b = t.closest('[data-ds-sort]'))){ ndsSort(b.dataset.dsSort); return; }
    if((b = t.closest('[data-ds-copy]'))){
      const node = root.querySelector('#nfl-ds-card-' + CSS.escape(b.dataset.dsCopy));
      if(node && window.ZS_COPY && window.ZS_COPY.copyImage){
        const cw = Math.round(node.getBoundingClientRect().width);
        window.ZS_COPY.copyImage(node, b, cw < 560 ? cw : Math.min(900, cw));
      }
      return;
    }
    if((b = t.closest('[data-ds-close]'))){ delete NDS.open[b.dataset.dsClose]; ndsUpdateResults(); return; }
    if(t.closest('.nfl-ds-detail')) return;
    const row = t.closest('[data-ds-row]');
    if(row) ndsToggleRow(row.dataset.dsRow);
  });
  root.addEventListener('keydown', ev => {
    if(ev.key !== 'Enter' && ev.key !== ' ') return;
    const t = ev.target;
    if(!t.closest) return;
    const pl = t.closest('[data-ds-player]');
    if(pl && t === pl){ ev.preventDefault(); ev.stopPropagation(); ndsOpenPlayer(pl.dataset.dsPlayer); return; }
    const so = t.closest('[data-ds-sort]');
    if(so && t === so){ ev.preventDefault(); ndsSort(so.dataset.dsSort); return; }
    const row = t.closest('[data-ds-row]');
    if(row && t === row && ST.view === 'drives'){ ev.preventDefault(); ndsToggleRow(row.dataset.dsRow); }
  });
}
/* ==================== end ZS48 ==================== */

/* ==================== PRIMETIME quick-filter on the NFL Projections tab ====================
   projections.js is shared with NBA, so the NFL-only Primetime chip is added here after each
   projections render, and non-primetime rows are hidden (other projections filters keep working). */
(function(){
  let projPt = false;
  let busy = false;
  const teamOfRow = tr => {
    const mu = tr.querySelector('.zsp-mu span');
    if(mu && mu.textContent.trim()) return mu.textContent.trim();
    const tc = tr.querySelector('.zsp-teamcell span');
    return tc ? tc.textContent.trim() : '';
  };
  function applyProjPrimetime(){
    const host = document.getElementById('zs-proj-nfl');
    if(!host || !DATA) return;
    const strip = host.querySelector('.zsp-games');
    if(!strip) return;
    busy = true;
    try {
      const ptGames = primetimeGames();
      const ptTeams = new Set(ptGames.flatMap(g => [g.away, g.home]));
      const allBtn = strip.querySelector('[data-zsp-game="all"]');
      const sel = host.querySelector('[data-zsp-game-sel]');
      const specificOn = !!strip.querySelector('[data-zsp-game].on:not([data-zsp-game="all"])') || !!(sel && sel.value && sel.value !== 'all');
      const gameSel = !specificOn;
      let chip = strip.querySelector('[data-nfl-proj-pt]');
      if(!chip && allBtn){
        allBtn.insertAdjacentHTML('afterend', '<button type="button" class="zsp-game nfl-pt-chip nfl-proj-pt" data-nfl-proj-pt="1" title="Primetime games only: kickoff 7:00 PM ET or later"><b>' + PT_MOON + ' Primetime</b><span>' + ptGames.length + ' night games</span></button>');
        chip = strip.querySelector('[data-nfl-proj-pt]');
      }
      const on = projPt && gameSel;
      if(projPt && !gameSel) projPt = false;
      if(chip){
        chip.classList.toggle('on', on);
        chip.setAttribute('aria-pressed', String(on));
      }
      if(allBtn) allBtn.classList.toggle('nfl-pt-allmuted', on);
      const rows = Array.from(host.querySelectorAll('tbody tr')).filter(tr => !tr.querySelector('.zsp-empty'));
      let shown = 0;
      rows.forEach(tr => {
        const hide = on && !ptTeams.has(teamOfRow(tr));
        tr.classList.toggle('nfl-pt-hidden', hide);
        if(!hide) shown++;
      });
      const count = host.querySelector('.zsp-count');
      if(count){
        if(on){
          const unit = /player/.test(count.textContent) ? 'player' : 'prop';
          const want = shown + ' ' + unit + (shown === 1 ? '' : 's') + ' \u00b7 ' + PT_MOON + ' Primetime (' + ptGames.map(g => g.away + ' @ ' + g.home).join(', ') + ')';
          if(count.textContent !== want) count.textContent = want;
        }
      }
      let empty = host.querySelector('.nfl-pt-proj-empty');
      if(on && rows.length && shown === 0){
        if(!empty){
          const tb = host.querySelector('tbody');
          if(tb){ empty = document.createElement('tr'); empty.className = 'nfl-pt-proj-empty'; empty.innerHTML = '<td colspan="20" class="zsp-empty">No players match these filters in the primetime games.</td>'; tb.appendChild(empty); }
        }
      } else if(empty){ empty.remove(); }
    } finally {
      busy = false;
    }
  }
  document.addEventListener('click', ev => {
    const t = ev.target;
    if(!t || !t.closest) return;
    const host = document.getElementById('zs-proj-nfl');
    if(!host || !host.contains(t)) return;
    const chip = t.closest('[data-nfl-proj-pt]');
    if(chip){
      ev.preventDefault();
      ev.stopPropagation();
      const allBtn = host.querySelector('[data-zsp-game="all"]');
      const wasOn = projPt && allBtn && allBtn.classList.contains('on');
      projPt = !wasOn;
      if(!projPt && allBtn) allBtn.click(); // re-render restores the original row count text
      else if(allBtn && !allBtn.classList.contains('on')) allBtn.click();
      else applyProjPrimetime();
      return;
    }
    if(t.closest('[data-zsp-game]')){ if(ev.isTrusted) projPt = false; setTimeout(applyProjPrimetime, 0); }
  }, true);
  document.addEventListener('change', ev => {
    const t = ev.target;
    if(t && t.matches && t.matches('[data-zsp-game-sel]') && t.closest('#zs-proj-nfl')){ projPt = false; setTimeout(applyProjPrimetime, 0); }
  }, true);
  const startObserver = () => {
    const panel = document.getElementById('panel-nfl');
    if(!panel) return;
    new MutationObserver(() => {
      if(busy) return;
      if(document.querySelector('#zs-proj-nfl .zsp-games')) applyProjPrimetime();
    }).observe(panel, { childList: true, subtree: true });
  };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startObserver);
  else startObserver();
})();


/* ==========================================================================
   NFL research features (Preview V1) — explosive plays, red zone, TD alignment,
   slate trends, finished grade components, first TD, RB run gaps, research JSON
   ========================================================================== */
let NFL_RS = null, NFL_RS_LOADING = false, NFL_RS_ERR = null;
const TRSIT = { sit: 'tonight', minHit: 70, q: '', team: 'ALL', pos: 'ALL' };

function loadNflResearch(){
  if(NFL_RS || NFL_RS_LOADING) return;
  NFL_RS_LOADING = true;
  fetch('nfl_research.json?t=' + Date.now(), { cache: 'no-store' })
    .then(r => { if(!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => { NFL_RS = d && typeof d === 'object' ? d : { date: '', sections: [] }; NFL_RS_LOADING = false; render(); })
    .catch(err => { NFL_RS_ERR = String(err && err.message || err); NFL_RS_LOADING = false; NFL_RS = { date: '', sections: [] }; });
}
function nflRsSections(){
  return (NFL_RS && Array.isArray(NFL_RS.sections)) ? NFL_RS.sections : [];
}
function nflRsCell(v){
  if(v === null || v === undefined || v === '') return null;
  return v;
}
function nflRsRowHasData(row){
  if(!Array.isArray(row) || !row.length) return false;
  return row.slice(1).some(c => nflRsCell(c) !== null) || (row.length === 1 && nflRsCell(row[0]) !== null);
}
function nflRsSectionHasData(sec){
  if(!sec) return false;
  const rows = Array.isArray(sec.rows) ? sec.rows.filter(nflRsRowHasData) : [];
  const chart = sec.chart && Array.isArray(sec.chart.series) && sec.chart.series.some(s => s && Array.isArray(s.points) && s.points.length);
  return rows.length > 0 || !!chart;
}
function nflRsPlacement(sec){
  const p = String((sec && sec.placement) || '');
  const known = ['nfl-player-alignment','nfl-player-routes','nfl-player-coverage','nfl-player-matchup','nfl-touchdowns','nfl-props'];
  return known.indexOf(p) >= 0 ? p : 'nfl-player-matchup';
}
function nflRsForPlayer(slug, placement){
  return nflRsSections().filter(sec => {
    if(!nflRsSectionHasData(sec)) return false;
    if(nflRsPlacement(sec) !== placement) return false;
    const players = Array.isArray(sec.players) ? sec.players : [];
    return players.indexOf(slug) >= 0;
  });
}
function nflRsLeague(placement){
  return nflRsSections().filter(sec => {
    if(!nflRsSectionHasData(sec)) return false;
    if(nflRsPlacement(sec) !== placement) return false;
    const players = Array.isArray(sec.players) ? sec.players : [];
    return !players.length;
  });
}
function nflRsOrphanPlayerSections(slug){
  const known = { alignment:1, routetree:1, coverage:1, matchup:1 };
  return nflRsSections().filter(sec => {
    if(!nflRsSectionHasData(sec)) return false;
    const players = Array.isArray(sec.players) ? sec.players : [];
    if(players.indexOf(slug) < 0) return false;
    const pl = nflRsPlacement(sec);
    if(pl === 'nfl-touchdowns' || pl === 'nfl-props') return false;
    const tab = pl.replace('nfl-player-', '').replace('routes', 'routetree');
    return !known[tab === 'routetree' ? 'routetree' : tab];
  });
}
function renderNflRsSection(sec){
  if(!nflRsSectionHasData(sec)) return '';
  const cols = Array.isArray(sec.columns) && sec.columns.length ? sec.columns : ['Stat', 'Value'];
  const rows = (sec.rows || []).filter(nflRsRowHasData);
  const goldCols = Array.isArray(sec.goldColumns) ? sec.goldColumns : [];
  let html = '<div class="nfl-card nfl-rs-card">' +
    '<div class="nfl-card-head"><div class="nfl-card-title">' + esc(sec.title || sec.id || 'Research') +
    (sec.team ? ' <small>' + esc(sec.team) + '</small>' : '') + '</div></div>';
  if(rows.length){
    html += '<div class="nfl-rs-tblwrap"><table class="nfl-mini-tbl"><thead><tr>' +
      cols.map((c, i) => {
        const gold = goldCols.indexOf(i) >= 0;
        const cls = (i ? 'r' : '') + (gold ? ' nfl-rs-goldcol nfl-rs-gold' : '');
        return '<th' + (cls.trim() ? ' class="' + cls.trim() + '"' : '') + '>' + esc(c) + '</th>';
      }).join('') +
      '</tr></thead><tbody>' +
      rows.map(row => '<tr>' + cols.map((_, i) => {
        const v = nflRsCell(row[i]);
        const gold = goldCols.indexOf(i) >= 0;
        const cls = (i ? 'r' : '') + (gold ? ' nfl-rs-goldcol' : '');
        const attr = cls.trim() ? ' class="' + cls.trim() + '"' : '';
        if(v === null) return '<td' + attr + '></td>';
        if(gold) {
          const parts = String(v).split('\n');
          const goldHtml = '<b class="nfl-rs-gold">' + esc(parts[0]) + '</b>' +
            (parts.length > 1 ? '<span class="nfl-rs-gold nfl-rs-gold-lbl">' + parts.slice(1).map(esc).join(' ') + '</span>' : '');
          return '<td' + attr + '>' + goldHtml + '</td>';
        }
        return '<td' + attr + '>' + (i ? '<b>' : '') + esc(v) + (i ? '</b>' : '') + '</td>';
      }).join('') + '</tr>').join('') +
      '</tbody></table></div>';
  }
  if(sec.note) html += '<div class="nfl-rs-note">' + esc(sec.note) + '</div>';
  html += '</div>';
  return html;
}
function renderNflRsPlayer(p, placement){
  return nflRsForPlayer(p.slug, placement).map(renderNflRsSection).join('');
}
function renderNflRsLeague(placement){
  return nflRsLeague(placement).map(renderNflRsSection).join('');
}

function nflHasNum(v){
  return v !== null && v !== undefined && v !== '' && isFinite(Number(v));
}
function nflDisp(cell){
  if(!cell) return null;
  if(typeof cell === 'object'){
    if(cell.display !== null && cell.display !== undefined && cell.display !== '' && cell.display !== '-') return String(cell.display);
    if(cell.d !== null && cell.d !== undefined && cell.d !== '' && cell.d !== '-') return String(cell.d);
    if(nflHasNum(cell.value)) return String(cell.value);
    if(nflHasNum(cell.v)) return String(cell.v);
    return null;
  }
  if(nflHasNum(cell) || (typeof cell === 'string' && cell && cell !== '-')) return String(cell);
  return null;
}
function nflRankTxt(cell){
  if(!cell || typeof cell !== 'object') return '';
  if(cell.rank !== null && cell.rank !== undefined && cell.rank !== '') return '#' + cell.rank;
  if(cell.r !== null && cell.r !== undefined && cell.r !== '') return '#' + cell.r;
  if(cell.rank_number !== null && cell.rank_number !== undefined) return '#' + cell.rank_number;
  return '';
}

function renderExplosivePlays(p){
  const rs = nflRsForPlayer(p.slug, 'nfl-player-matchup').filter(s => /explosive/i.test(String(s.id || '') + ' ' + String(s.title || '')));
  const usageExp = p.usage && (p.usage.explosive_runs || p.usage.explosive_plays || p.usage.explosive_receptions);
  const usageTxt = nflDisp(usageExp);
  if(!rs.length && !usageTxt) return '';
  let html = '';
  if(usageTxt){
    html += '<div class="nfl-card nfl-rs-card"><div class="nfl-card-head"><div class="nfl-card-title">Explosive Plays <small>' + esc(p.name) + '</small></div></div>' +
      '<div class="nfl-rs-kpis"><div class="nfl-kpi"><div class="k">Player</div><div class="v" style="font-size:16px">' + esc(usageTxt) + '</div><div class="s">' + esc(nflRankTxt(usageExp) || 'season') + '</div></div></div></div>';
  }
  return html;
}

function nflRsPlayerTitle(slug, title){
  return nflRsSections().find(sec => nflRsSectionHasData(sec) && sec.title === title && Array.isArray(sec.players) && sec.players.indexOf(slug) >= 0) || null;
}
function nflRsTableInner(sec){
  if(!sec) return '';
  const cols = Array.isArray(sec.columns) && sec.columns.length ? sec.columns : ['Stat', 'Value'];
  const rows = (sec.rows || []).filter(nflRsRowHasData);
  let html = '';
  if(rows.length){
    html += '<div class="nfl-rs-tblwrap"><table class="nfl-mini-tbl"><thead><tr>' +
      cols.map((c, i) => '<th' + (i ? ' class="r"' : '') + '>' + esc(c) + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows.map(row => '<tr>' + cols.map((_, i) => {
        const v = nflRsCell(row[i]);
        if(v === null) return '<td' + (i ? ' class="r"' : '') + '></td>';
        return '<td' + (i ? ' class="r"' : '') + '>' + (i ? '<b>' : '') + esc(v) + (i ? '</b>' : '') + '</td>';
      }).join('') + '</tr>').join('') +
      '</tbody></table></div>';
  }
  if(sec.note) html += '<div class="nfl-rs-note">' + esc(sec.note) + '</div>';
  return html;
}

function renderRedZoneMatchup(p){
  const rz = p.redZone || {};
  const def = DATA.defense[p.opponent] || {};
  const dRz = def.redZoneDefense || (DATA.touchdowns && DATA.touchdowns.redZoneDefense && DATA.touchdowns.redZoneDefense[p.opponent]) || {};
  const kpis = [];
  const share = p.position === 'RB' ? rz.rz_rush_share : rz.rz_target_share;
  const shareLbl = p.position === 'RB' ? 'RZ carry share' : (p.position === 'QB' ? 'RZ pass share' : 'RZ target share');
  if(nflHasNum(share)) kpis.push({ k: shareLbl, v: fmt1(share) + '%', s: p.team });
  if(nflHasNum(rz.rz_opps)) kpis.push({ k: 'Inside the 20', v: String(rz.rz_opps), s: (nflHasNum(rz.rz_targets) ? rz.rz_targets + ' tgt' : '') + (nflHasNum(rz.rz_rush_att) ? (rz.rz_targets ? ' · ' : '') + rz.rz_rush_att + ' rush' : '') });
  const i5 = rz.inside_5 || rz.rz_inside_5 || rz.i5_opps;
  if(nflHasNum(i5) || (i5 && nflDisp(i5))) kpis.push({ k: 'Inside the 5', v: nflDisp(i5) || String(i5), s: p.name });
  if(dRz.rz_tds_pg && nflDisp(dRz.rz_tds_pg)) kpis.push({ k: p.opponent + ' RZ TDs / g', v: nflDisp(dRz.rz_tds_pg), s: nflRankTxt(dRz.rz_tds_pg) });
  if(dRz.rz_td_pct && nflDisp(dRz.rz_td_pct)) kpis.push({ k: p.opponent + ' RZ TD%', v: nflDisp(dRz.rz_td_pct), s: nflRankTxt(dRz.rz_td_pct) });
  if(dRz.rz_rush_tds && nflDisp(dRz.rz_rush_tds)) kpis.push({ k: 'RZ rush TDs allowed', v: nflDisp(dRz.rz_rush_tds), s: nflRankTxt(dRz.rz_rush_tds) });
  if(dRz.rz_pass_tds && nflDisp(dRz.rz_pass_tds)) kpis.push({ k: 'RZ pass TDs allowed', v: nflDisp(dRz.rz_pass_tds), s: nflRankTxt(dRz.rz_pass_tds) });
  const tdChance = rz.td_chance || rz.tdChance;
  if(nflHasNum(tdChance) || (tdChance && nflDisp(tdChance))) kpis.push({ k: 'TD chance', v: nflDisp(tdChance) || String(tdChance), s: 'posted' });
  const rs = nflRsPlayerTitle(p.slug, 'Red Zone Matchup');
  if(!kpis.length && !rs) return '';
  return '<div class="nfl-card nfl-rs-card"><div class="nfl-card-head"><div class="nfl-card-title">Red Zone Matchup <small>' + esc(p.name) + ' vs ' + esc(p.opponent) + '</small></div></div>' +
    (kpis.length ? '<div class="nfl-rs-kpis">' + kpis.map(x => '<div class="nfl-kpi"><div class="k">' + esc(x.k) + '</div><div class="v" style="font-size:16px">' + esc(x.v) + '</div><div class="s">' + esc(x.s || '') + '</div></div>').join('') + '</div>' : '') +
    nflRsTableInner(rs) + '</div>';
}

function trSideForTeam(team){
  if(!TR || !TR.games) return null;
  for(let i = 0; i < TR.games.length; i++){
    const sides = TR.games[i].sides || [];
    for(let j = 0; j < sides.length; j++) if(sides[j].team === team) return sides[j];
  }
  return null;
}
function renderRbRunGaps(p){
  if(p.position !== 'RB') return '';
  if(!TR){ loadTrenches(); return ''; }
  const side = trSideForTeam(p.team);
  const gaps = side && Array.isArray(side.run_gaps) ? side.run_gaps : [];
  if(!gaps.length) return '';
  const rs = nflRsPlayerTitle(p.slug, 'Run Gaps');
  const rsRows = rs && Array.isArray(rs.rows) ? rs.rows : [];
  const byGap = {};
  rsRows.forEach(r => { if(r && r[0]) byGap[String(r[0])] = r; });
  const merged = !!rsRows.length;
  let html = '<div class="nfl-card nfl-rs-card"><div class="nfl-card-head"><div class="nfl-card-title">' + (merged ? 'Run Gaps' : 'Team Run Gaps') + ' <small>' + esc(p.team) + ' offense vs ' + esc(p.opponent) + ' run defense</small></div></div>';
  if(!merged){
    html += '<div class="nfl-rs-tblwrap"><table class="nfl-mini-tbl nfl-gap-mini"><thead><tr><th>Gap</th><th class="r">' + esc(p.team) + ' YPC</th><th class="r">' + esc(p.team) + ' att</th><th class="r">' + esc(p.opponent) + ' YPC allowed</th><th class="r">Def rank</th></tr></thead><tbody>' +
      gaps.map(g => {
        const off = g.off_ypc, def = g.def_ypc_allowed, att = g.off_att;
        if(!nflDisp(off) && !nflDisp(def)) return '';
        return '<tr><td><b>' + esc(g.label || g.short || g.gap) + '</b></td>' +
          '<td class="r">' + esc(nflDisp(off) || '') + (nflRankTxt(off) ? ' <span class="nfl-rk-badge rk-na">' + esc(nflRankTxt(off)) + '</span>' : '') + '</td>' +
          '<td class="r">' + esc(nflDisp(att) || '') + '</td>' +
          '<td class="r"><b>' + esc(nflDisp(def) || '') + '</b></td>' +
          '<td class="r">' + esc(nflRankTxt(def) || '') + '</td></tr>';
      }).join('') +
      '</tbody></table></div>' +
      '<div class="nfl-rs-note">Team run-gap rates from Trenches. Defense ranks: 1 = fewest yards allowed.</div></div>';
    return html;
  }
  const cell = v => { const x = nflRsCell(v); return x === null ? '' : esc(x); };
  html += '<div class="nfl-rs-tblwrap"><table class="nfl-mini-tbl nfl-gap-mini"><thead><tr><th>Gap</th><th class="r">Player carries</th><th class="r">Share of carries</th><th class="r">Player YPC</th><th class="r">Explosive runs (10+)</th><th class="r">' + esc(p.team) + ' YPC</th><th class="r">' + esc(p.team) + ' att</th><th class="r">' + esc(p.opponent) + ' YPC allowed</th><th class="r">Def rank</th></tr></thead><tbody>';
  gaps.forEach(g => {
    const lab = g.label || g.short || g.gap;
    const off = g.off_ypc, def = g.def_ypc_allowed, att = g.off_att;
    const rr = byGap[String(lab)] || [];
    if(!nflDisp(off) && !nflDisp(def) && !rr.length) return;
    html += '<tr><td><b>' + esc(lab) + '</b></td>' +
      '<td class="r">' + cell(rr[1]) + '</td>' +
      '<td class="r">' + cell(rr[2]) + '</td>' +
      '<td class="r">' + cell(rr[3]) + '</td>' +
      '<td class="r">' + cell(rr[4]) + '</td>' +
      '<td class="r">' + esc(nflDisp(off) || '') + (nflRankTxt(off) ? ' <span class="nfl-rk-badge rk-na">' + esc(nflRankTxt(off)) + '</span>' : '') + '</td>' +
      '<td class="r">' + esc(nflDisp(att) || '') + '</td>' +
      '<td class="r"><b>' + esc(nflDisp(def) || '') + '</b></td>' +
      '<td class="r">' + esc(nflRankTxt(def) || '') + '</td></tr>';
  });
  const tot = byGap['All carries with a recorded gap'];
  if(tot){
    html += '<tr><td><b>' + esc(tot[0]) + '</b></td>' +
      '<td class="r">' + cell(tot[1]) + '</td>' +
      '<td class="r">' + cell(tot[2]) + '</td>' +
      '<td class="r">' + cell(tot[3]) + '</td>' +
      '<td class="r">' + cell(tot[4]) + '</td>' +
      '<td class="r"></td><td class="r"></td><td class="r"></td><td class="r"></td></tr>';
  }
  html += '</tbody></table></div>' +
    '<div class="nfl-rs-note">Team run-gap rates from Trenches. Defense ranks: 1 = fewest yards allowed.</div>' +
    (rs.note ? '<div class="nfl-rs-note">' + esc(rs.note) + '</div>' : '') + '</div>';
  return html;
}

function nflGradeComponents(p, prop){
  const bags = [];
  if(prop && prop.grade_components) bags.push(prop.grade_components);
  if(prop && prop.components) bags.push(prop.components);
  if(p && p.grade_components) bags.push(p.grade_components);
  const keys = [['opportunity','Opportunity'],['quality','Quality'],['matchup','Matchup'],['environment','Environment']];
  const found = {};
  bags.forEach(b => {
    if(!b || typeof b !== 'object') return;
    keys.forEach(([k]) => {
      const v = b[k] !== undefined ? b[k] : b[k[0].toUpperCase() + k.slice(1)];
      if(nflHasNum(v) || (v && typeof v === 'object' && nflHasNum(v.value))) found[k] = nflHasNum(v) ? Number(v) : Number(v.value);
    });
  });
  nflRsForPlayer(p.slug, 'nfl-player-matchup').concat(nflRsForPlayer(p.slug, 'nfl-props')).forEach(sec => {
    if(!/grade|component|shark/i.test(String(sec.id || '') + ' ' + String(sec.title || ''))) return;
    (sec.rows || []).forEach(row => {
      const lab = String(row[0] || '').toLowerCase();
      keys.forEach(([k, lbl]) => {
        if(lab.indexOf(k) >= 0 || lab.indexOf(lbl.toLowerCase()) >= 0){
          const v = nflRsCell(row[1]);
          if(v !== null && isFinite(Number(v))) found[k] = Number(v);
        }
      });
    });
  });
  const out = keys.filter(([k]) => found[k] !== undefined).map(([k, lbl]) => ({ k: lbl, v: found[k] }));
  return out;
}
function renderNflGradeBreakdown(p, prop){
  const comps = nflGradeComponents(p, prop);
  if(!comps.length) return '';
  return '<div class="nfl-grade-row" aria-label="Shark Edge components">' +
    comps.map(c => '<div class="nfl-grade-cell"><div class="k">' + esc(c.k) + '</div><div class="v">' + esc(Math.round(c.v)) + '</div></div>').join('') +
    '</div>';
}

function nflTrendSlice(games, market, line, side){
  return calcSlice(games, market, line, side);
}
function nflTonightGames(p){
  const games = p.games || [];
  return p.home ? games.filter(g => g.home) : games.filter(g => !g.home);
}
function nflOutMateGames(p){
  const outs = nflOutSlugs(p).filter(o => o.kind === 'tm');
  if(!outs.length) return { games: [], label: '' };
  const splits = outs.map(o => ({ slug: o.slug, mode: 'without', kind: 'tm' }));
  return { games: applySplits(p.games || [], p, splits), label: outs.map(o => o.name).join(', ') };
}
function buildNflTrendRows(){
  const sit = TRSIT.sit;
  const minHit = Number(TRSIT.minHit) || 70;
  const rows = [];
  (DATA.props || []).forEach(pr => {
    const p = DATA.players[pr.slug];
    if(!p || !(p.games || []).length) return;
    if(pr.line === null || pr.line === undefined) return;
    if(TRSIT.team !== 'ALL' && pr.team !== TRSIT.team) return;
    if(TRSIT.pos !== 'ALL' && pr.position !== TRSIT.pos) return;
    if(TRSIT.q){
      const q = TRSIT.q.toLowerCase();
      if(!(pr.player + ' ' + pr.label + ' ' + pr.team).toLowerCase().includes(q)) return;
    }
    const side = 'o';
    const line = pr.line;
    let games = [];
    let minN = 6;
    let sitLbl = '';
    if(sit === 'tonight'){
      games = nflTonightGames(p);
      minN = 4;
      sitLbl = p.home ? 'Home' : 'Away';
    } else if(sit === 'h2h'){
      games = (p.games || []).filter(g => g.opp === p.opponent);
      minN = 2;
      sitLbl = 'H2H vs ' + p.opponent;
    } else if(sit === 'l10'){
      games = (p.games || []).slice(0, 10);
      minN = 8;
      sitLbl = 'Last 10';
    } else if(sit === 'season'){
      games = (p.games || []).filter(g => g.season === 2026);
      minN = 6;
      sitLbl = '2026 season';
    } else if(sit === 'out'){
      const pack = nflOutMateGames(p);
      games = pack.games;
      minN = 3;
      sitLbl = pack.label ? ('Without ' + pack.label) : '';
      if(!pack.label) return;
    }
    const sl = nflTrendSlice(games, pr.prop_type, line, side);
    if(!sl.total || sl.total < minN || sl.pct === null) return;
    if(sl.pct + 1e-9 < minHit) return;
    rows.push({
      slug: pr.slug, player: pr.player, team: pr.team, position: pr.position,
      market: pr.prop_type, label: pr.label, line: line, sit: sitLbl,
      hits: sl.hits, total: sl.total, pct: sl.pct, avg: sl.avg, opponent: pr.opponent, home: p.home
    });
  });
  rows.sort((a, b) => b.pct - a.pct || b.total - a.total || a.player.localeCompare(b.player));
  return rows;
}
function renderNflTrends(){
  loadNflResearch();
  const rows = buildNflTrendRows();
  const sits = [['tonight','Tonight (H/A)'],['h2h','Head-to-head'],['l10','Last 10'],['season','Season'],['out','Key teammate out']];
  let html = '<div class="nfl-card"><div class="nfl-card-head"><div class="nfl-card-title">Slate Trends <small>Overs that keep hitting in tonight\'s situation</small></div></div>' +
    '<div class="nfl-tr-controls">' +
    '<div class="nfl-seg">' + sits.map(([k,l]) => '<button type="button" data-tr-sit="' + k + '" class="' + (TRSIT.sit === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
    '<div class="nfl-hr-filters" role="group" aria-label="Minimum hit rate">' +
      [['60','≥ 60%'],['70','≥ 70%'],['80','≥ 80%']].map(([k,l]) => '<button type="button" class="nfl-chip-btn ' + (String(TRSIT.minHit) === k ? 'on' : '') + '" data-tr-min="' + k + '">' + l + '</button>').join('') +
    '</div>' +
    '<div class="nfl-seg">' +
      [['ALL','All Pos'],['QB','QB'],['RB','RB'],['WR','WR'],['TE','TE']].map(([k,l]) => '<button type="button" data-tr-pos="' + k + '" class="' + (TRSIT.pos === k ? 'on' : '') + '">' + l + '</button>').join('') +
    '</div>' +
    '<div class="nfl-seg">' +
      [['ALL','All Teams']].concat((typeof teamButtons === 'function' ? teamButtons().list : []).map(t => [t, t])).map(([k,l]) => '<button type="button" data-tr-team="' + k + '" class="' + (TRSIT.team === k ? 'on' : '') + '">' + l + '</button>').join('') +
    '</div>' +
    '<div class="nfl-search"><span class="ico">⌕</span><input id="nfl-tr-q" type="text" placeholder="Search player or market..." value="' + esc(TRSIT.q) + '"></div>' +
    '<div class="nfl-count"><b>' + rows.length + '</b> props · min sample: H/A 4 · H2H 2 · L10 8 · season 6 · teammate out 3</div>' +
    '</div>';
  html += '<div class="nfl-table-wrap"><table class="nfl-table nfl-tr-table"><thead><tr><th>Player</th><th>Market</th><th class="c">Line</th><th>Situation</th><th class="c">Hit rate</th><th class="c">Avg</th></tr></thead><tbody>';
  if(!rows.length) html += '<tr><td colspan="6" class="c" style="padding:22px;color:var(--zs-dim)">No props meet this situation and sample minimum.</td></tr>';
  rows.forEach(r => {
    html += '<tr data-open-player="' + esc(r.slug) + '" data-open-market="' + esc(r.market) + '" data-open-line="' + r.line + '">' +
      '<td><div class="nfl-pname">' + esc(r.player) + '</div><div class="nfl-pmeta">' + esc(r.team) + ' · ' + esc(r.position) + ' · ' + (r.home ? 'vs ' : '@ ') + esc(r.opponent) + '</div></td>' +
      '<td>' + esc(r.label) + '</td>' +
      '<td class="c nfl-num">o' + r.line + '</td>' +
      '<td>' + esc(r.sit) + '</td>' +
      '<td class="c nfl-tr-hit ' + hrClass(r.pct) + '">' + Math.round(r.pct) + '% <span style="font-size:10px;color:var(--zs-dim)">' + r.hits + '/' + r.total + '</span></td>' +
      '<td class="c nfl-num">' + (r.avg !== null ? fmt1(r.avg) : '') + '</td>' +
    '</tr>';
  });
  html += '</tbody></table></div></div>';
  html += renderNflRsLeague('nfl-props');
  return html;
}

function renderTouchdownsResearch(){
  loadNflResearch();
  return renderNflRsLeague('nfl-touchdowns');
}

function bindNflResearch(root){
  root.querySelectorAll('[data-tr-sit]').forEach(b => b.addEventListener('click', () => { TRSIT.sit = b.dataset.trSit; render(); }));
  root.querySelectorAll('[data-tr-min]').forEach(b => b.addEventListener('click', () => { TRSIT.minHit = Number(b.dataset.trMin); render(); }));
  root.querySelectorAll('[data-tr-pos]').forEach(b => b.addEventListener('click', () => { TRSIT.pos = b.dataset.trPos; render(); }));
  root.querySelectorAll('[data-tr-team]').forEach(b => b.addEventListener('click', () => { TRSIT.team = b.dataset.trTeam; render(); }));
  const tq = root.querySelector('#nfl-tr-q');
  if(tq) tq.addEventListener('input', () => {
    TRSIT.q = tq.value;
    render();
    const n = document.getElementById('nfl-tr-q');
    if(n){ n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
  });
}


/* ===== Similar Matchups (finished data only; no similarity model in this repo) ===== */
let NFL_SIM = null, NFL_SIM_LOADING = false;
function loadNflSimilar(){
  if(NFL_SIM || NFL_SIM_LOADING) return;
  NFL_SIM_LOADING = true;
  fetch('nfl_similar.json?t=' + Date.now(), { cache: 'no-store' })
    .then(r => { if(!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => { NFL_SIM = d && typeof d === 'object' ? d : { date: '', players: {} }; NFL_SIM_LOADING = false; render(); })
    .catch(() => { NFL_SIM = { date: '', players: {} }; NFL_SIM_LOADING = false; });
}
function nflSlateDate(){
  const iso = DATA && DATA.game && DATA.game.kickoff_iso;
  return iso ? String(iso).slice(0, 10) : ((DATA && DATA.meta && DATA.meta.updated_label) ? '' : '2026-12-28');
}
function nflSimilarPack(p){
  if(!NFL_SIM || !p) return null;
  const slate = (DATA && DATA.game && DATA.game.kickoff_iso) ? String(DATA.game.kickoff_iso).slice(0, 10) : '2026-12-28';
  if(NFL_SIM.date && slate && NFL_SIM.date !== slate) return null;
  const pack = NFL_SIM.players && NFL_SIM.players[p.slug];
  if(!pack || !Array.isArray(pack.games) || !pack.games.length) return null;
  if(pack.opponent && p.opponent && String(pack.opponent).toUpperCase() !== String(p.opponent).toUpperCase()) return null;
  return pack;
}
const NFL_SIM_STAT = {
  targets: 'player_targets', receptions: 'player_receptions', receiving_yards: 'player_reception_yds',
  rec_yds: 'player_reception_yds', receiving_yds: 'player_reception_yds',
  rushing_yards: 'player_rush_yds', rush_yds: 'player_rush_yds', carries: 'player_rush_attempts',
  rush_attempts: 'player_rush_attempts', rushing_attempts: 'player_rush_attempts',
  passing_yards: 'player_pass_yds', pass_yds: 'player_pass_yds', passing_tds: 'player_pass_tds',
  pass_tds: 'player_pass_tds', completions: 'player_pass_completions', attempts: 'player_pass_attempts',
  interceptions: 'player_pass_interceptions', anytime_td: 'player_anytime_td', total_tds: 'total_tds',
  reception_yds: 'player_reception_yds', longest_reception: 'player_reception_longest',
  longest_rush: 'player_rush_longest', rush_reception_yds: 'player_rush_reception_yds'
};
function nflFindLogGame(p, date, opp){
  const d = String(date || '');
  const o = String(opp || '').toUpperCase();
  return (p.games || []).find(g => String(g.date) === d && String(g.opp || '').toUpperCase() === o) || null;
}
function nflSimStatFromFallback(stats, market){
  if(!stats || typeof stats !== 'object') return null;
  if(stats[market] !== null && stats[market] !== undefined && stats[market] !== '') return Number(stats[market]);
  const keys = Object.keys(stats);
  for(let i = 0; i < keys.length; i++){
    const mapped = NFL_SIM_STAT[keys[i]] || keys[i];
    if(mapped === market && stats[keys[i]] !== null && stats[keys[i]] !== undefined && stats[keys[i]] !== '') return Number(stats[keys[i]]);
  }
  return null;
}
function nflSimilarResolved(p, market){
  const pack = nflSimilarPack(p);
  if(!pack) return [];
  return pack.games.map(g => {
    const log = nflFindLogGame(p, g.date, g.opponent);
    let val = null;
    if(log && log.stats && log.stats[market] !== null && log.stats[market] !== undefined) val = Number(log.stats[market]);
    else val = nflSimStatFromFallback(g.stats, market);
    return { date: g.date, opponent: g.opponent, reason: g.reason || '', log: log, value: (val !== null && isFinite(val)) ? val : null };
  });
}
function nflSimilarChartGames(p){
  return nflSimilarResolved(p, ST.market).map(x => x.log).filter(Boolean);
}
function nflHitClass(val, line, side){
  if(val === null || line === null || line === undefined) return '';
  if(Math.abs(val - line) < 1e-9) return 'push';
  const over = val > line;
  const hit = side === 'u' ? !over : over;
  return hit ? 'over' : 'under';
}
function renderSimilarMatchups(p){
  loadNflSimilar();
  const pack = nflSimilarPack(p);
  if(!pack) return '';
  const line = ST.line !== null ? ST.line : 0.5;
  const side = ST.pSide;
  const rows = nflSimilarResolved(p, ST.market);
  const valued = rows.filter(r => r.value !== null);
  let hits = 0, n = 0, sum = 0;
  valued.forEach(r => {
    sum += r.value;
    if(Math.abs(r.value - line) < 1e-9) return;
    n++;
    if(side === 'u' ? r.value < line : r.value > line) hits++;
  });
  const simAvg = valued.length ? sum / valued.length : null;
  const simPct = n ? (100 * hits / n) : null;
  const seasonGames = (p.games || []).filter(g => g.season === 2026);
  const season = calcSlice(seasonGames, ST.market, line, side);
  const traits = Array.isArray(pack.traits) ? pack.traits.filter(Boolean) : [];
  let html = '<div class="nfl-card nfl-rs-card"><div class="nfl-card-head"><div class="nfl-card-title">Similar Matchups <small>' +
    esc(p.name) + ' vs defenses like ' + esc(p.opponent) + ' · ' + rows.length + ' game' + (rows.length === 1 ? '' : 's') + '</small></div></div>';
  if(traits.length) html += '<div class="nfl-sim-traits">' + traits.map(t => '<span>' + esc(t) + '</span>').join('') + '</div>';
  html += '<div class="nfl-sim-kpis">' +
    '<div class="nfl-kpi"><div class="k">Similar avg</div><div class="v" style="font-size:16px">' + (simAvg !== null ? fmt1(simAvg) : '') + '</div><div class="s">' + valued.length + ' games</div></div>' +
    '<div class="nfl-kpi"><div class="k">Similar hit rate</div><div class="v" style="font-size:16px">' + (simPct !== null ? Math.round(simPct) + '%' : '') + '</div><div class="s">' + (n ? hits + '/' + n : '') + ' vs ' + line + '</div></div>' +
    '<div class="nfl-kpi"><div class="k">Season avg</div><div class="v" style="font-size:16px">' + (season.avg !== null ? fmt1(season.avg) : '') + '</div><div class="s">2026</div></div>' +
    '<div class="nfl-kpi"><div class="k">Season hit rate</div><div class="v" style="font-size:16px">' + (season.pct !== null ? Math.round(season.pct) + '%' : '') + '</div><div class="s">' + (season.total ? season.hits + '/' + season.total : '') + '</div></div>' +
    '</div>';
  html += '<div class="nfl-rs-tblwrap"><table class="nfl-mini-tbl"><thead><tr><th>Date</th><th>Opp</th><th>Why similar</th><th class="r">' + esc(shortLabel(ST.market)) + '</th></tr></thead><tbody>' +
    rows.map(r => {
      const cls = r.value !== null ? nflHitClass(r.value, line, side) : '';
      const shown = r.value !== null ? (Math.abs(r.value - Math.round(r.value)) < 1e-9 ? String(Math.round(r.value)) : fmt1(r.value)) : '';
      return '<tr><td>' + esc(r.date || '') + '</td><td><b>' + esc(r.opponent || '') + '</b></td><td>' + esc(r.reason || '') + '</td>' +
        '<td class="r nfl-sim-hit ' + cls + '">' + esc(shown) + '</td></tr>';
    }).join('') +
    '</tbody></table></div>' +
    '<div class="nfl-rs-note">Green / red = over / under today\'s line of ' + esc(line) + '. Push is neutral. Chart filter Similar shows only these games and does not change The Reef.</div></div>';
  return html;
}

})();
