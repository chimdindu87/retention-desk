// Query tool for Ask the Data: Claude asks, this code does the counting, so every figure is exact.
// Same rules as the app: days since joining and chance of leaving are measured at the as-of date,
// chance comes from the risk table (AUM band x 30-day stage), AUM at risk = AUM x chance.
import { DATA } from './clients.js';

const DAY = 86400000;
const L = DATA.lookups, C = DATA.cols, ASOF = Date.parse(DATA.asOf + 'T00:00:00Z');
const ix = Object.fromEntries(C.map((c, i) => [c, i]));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const BANDS = ['Under $50K', '$50K-100K', '$100K-150K', '$150K-250K', '$250K+'];

export const LISTS = {
  segment: L['Market Segment'], client_type: L['Client Type'], engagement: L['Engagement'], last_touch: L['Last Touch Point'],
  money_outflow: L['Money Outflow'], offer: L['Retention Offer'], nps_type: L['NPS Type'], wallet: L['Wallet Income Indicator'],
  risk_tier: ['High', 'Medium', 'Low'], aum_band: BANDS, status: ['Active', 'Left'],
  call_status: ['Not contacted', 'Contacted', 'Follow-up', 'Retained'],
};

function bandOf(aum) { let b = 0; DATA.risk.bands.forEach((x, i) => { if (aum >= x) b = i; }); return b; }
const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
const asOfDays = d => Math.round((ASOF - Date.parse(d + 'T00:00:00Z')) / DAY);

// Base records, built once per Worker instance.
const BASE = DATA.rows.map(r => {
  const g = k => r[ix[k]];
  const active = !g('att'), dsj = asOfDays(g('join')), aum = g('aum'), b = bandOf(aum);
  const p = active ? DATA.risk.p[b][Math.min(4, Math.floor(dsj / 30))] : null;
  const attr = g('attr') || null;
  return {
    id: g('id'), name: g('name'), segment: L['Market Segment'][g('seg')], client_type: L['Client Type'][g('type')], aum,
    status: active ? 'Active' : 'Left', joined: g('join'), left: attr, days_since_joining: dsj,
    days_to_leave: attr ? days(g('join'), attr) : null,
    engagement: L['Engagement'][g('eng')], last_touch: L['Last Touch Point'][g('touch')], money_outflow: L['Money Outflow'][g('outflow')],
    offer: L['Retention Offer'][g('offer')], nps_type: L['NPS Type'][g('npsType')], nps_score: g('npsScore'), wallet: L['Wallet Income Indicator'][g('wallet')],
    appreciation_rate: g('appRate'), appreciation_amount: g('appAmt'), income: g('income'), advisor: g('advisor'), advisor_tenure: g('tenure'),
    aum_lost: g('lost'), aum_band: BANDS[b],
    chance: p == null ? null : Math.round(p * 100), _p: p,
    risk_tier: p == null ? null : p >= 0.75 ? 'High' : p >= 0.5 ? 'Medium' : 'Low',
    aum_at_risk: p == null ? null : Math.round(aum * p),
    in_window: active && dsj < 120, peak_window: active && dsj >= 60 && dsj < 90,
  };
});
const BY_ID = new Map(BASE.map(c => [c.id, c]));

// The visitor's own logged calls, replayed with the same rules as the app.
export function callState(events) {
  const map = { 'Reached, staying': 'Retained', 'Reached, still at risk': 'Follow-up', 'No answer': 'Contacted', 'Left voicemail': 'Contacted' };
  const cs = new Map();
  for (const e of events) {
    const c = cs.get(e.client_id) || { call_status: 'Not contacted', assigned_to_me: false, follow_up: null, calls_logged: 0, last_outcome: null };
    if (e.kind === 'call') { c.call_status = e.follow_up && map[e.outcome] !== 'Retained' ? 'Follow-up' : map[e.outcome]; c.follow_up = e.follow_up || null; c.calls_logged++; c.last_outcome = e.outcome; if (e.assign) c.assigned_to_me = true; }
    else if (e.kind === 'review') { c.call_status = c.call_status === 'Retained' ? 'Retained' : 'Follow-up'; }
    else if (e.kind === 'assign') c.assigned_to_me = true;
    else if (e.kind === 'contacted') { if (c.call_status === 'Not contacted') c.call_status = 'Contacted'; }
    else if (e.kind === 'uncontacted') { if (c.call_status === 'Contacted') c.call_status = 'Not contacted'; }
    cs.set(e.client_id, c);
  }
  return cs;
}
const NOCALL = { call_status: 'Not contacted', assigned_to_me: false, follow_up: null, calls_logged: 0, last_outcome: null };

const NUM = ['aum', 'days_since_joining', 'days_to_leave', 'nps_score', 'appreciation_rate', 'appreciation_amount', 'income', 'advisor_tenure', 'aum_lost', 'chance', 'aum_at_risk', 'calls_logged'];
const DATES = ['joined', 'left', 'follow_up'];
const TEXT = ['name', 'advisor', 'id'];
export const FIELDS = Object.keys(LISTS).concat(NUM, DATES, TEXT, ['in_window', 'peak_window', 'assigned_to_me', 'last_outcome']);
const GROUPS = Object.keys(LISTS).concat(['join_month', 'left_month', 'join_quarter', 'days_band', 'income_band', 'advisor_tenure_band', 'nps_score_band']);
const METRICS = ['count', 'active', 'left', 'leave_rate', 'sum_aum', 'avg_aum', 'median_aum', 'sum_aum_at_risk', 'expected_leavers', 'sum_aum_lost', 'median_income', 'avg_nps_score', 'median_appreciation_rate', 'median_days_to_leave', 'avg_chance'];

function groupKey(c, g) {
  if (g === 'join_month') return c.joined.slice(0, 7);
  if (g === 'left_month') return c.left ? c.left.slice(0, 7) : null;
  if (g === 'join_quarter') return c.joined.slice(0, 4) + ' Q' + (Math.floor((+c.joined.slice(5, 7) - 1) / 3) + 1);
  if (g === 'days_band') { const d = c.days_since_joining; return d < 30 ? '0-29' : d < 60 ? '30-59' : d < 90 ? '60-89' : d < 120 ? '90-119' : '120+'; }
  if (g === 'income_band') { const v = c.income; return v < 50000 ? 'Under $50K' : v < 100000 ? '$50K-100K' : v < 150000 ? '$100K-150K' : v < 250000 ? '$150K-250K' : '$250K+'; }
  if (g === 'advisor_tenure_band') { const v = c.advisor_tenure; return v < 5 ? 'Under 5 years' : v < 10 ? '5-9 years' : v < 20 ? '10-19 years' : '20+ years'; }
  if (g === 'nps_score_band') { const v = c.nps_score; return v < 25 ? '0-24' : v < 50 ? '25-49' : v < 75 ? '50-74' : '75-100'; }
  return c[g];
}
const ORDER = {
  days_band: ['0-29', '30-59', '60-89', '90-119', '120+'], income_band: BANDS, aum_band: BANDS, risk_tier: ['High', 'Medium', 'Low'],
  advisor_tenure_band: ['Under 5 years', '5-9 years', '10-19 years', '20+ years'], nps_score_band: ['0-24', '25-49', '50-74', '75-100'],
};

const med = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r1 = v => v == null ? null : Math.round(v * 10) / 10;
function metric(cs, m) {
  const act = cs.filter(c => c.status === 'Active');
  switch (m) {
    case 'count': return cs.length;
    case 'active': return act.length;
    case 'left': return cs.length - act.length;
    case 'leave_rate': return cs.length ? r1((cs.length - act.length) / cs.length * 100) : null;
    case 'sum_aum': return cs.reduce((s, c) => s + c.aum, 0);
    case 'avg_aum': return cs.length ? Math.round(cs.reduce((s, c) => s + c.aum, 0) / cs.length) : null;
    case 'median_aum': return Math.round(med(cs.map(c => c.aum)));
    case 'sum_aum_at_risk': return Math.round(act.reduce((s, c) => s + c.aum * c._p, 0));
    case 'expected_leavers': return r1(act.reduce((s, c) => s + c._p, 0));
    case 'sum_aum_lost': return cs.reduce((s, c) => s + (c.aum_lost || 0), 0);
    case 'median_income': return Math.round(med(cs.map(c => c.income)));
    case 'avg_nps_score': return cs.length ? r1(cs.reduce((s, c) => s + c.nps_score, 0) / cs.length) : null;
    case 'median_appreciation_rate': return r1(med(cs.map(c => c.appreciation_rate)));
    case 'median_days_to_leave': { const v = med(cs.filter(c => c.days_to_leave != null && c.days_to_leave >= 0).map(c => c.days_to_leave)); return v == null ? null : r1(v); }
    case 'avg_chance': return act.length ? r1(act.reduce((s, c) => s + c._p, 0) / act.length * 100) : null;
  }
}

class QErr extends Error {}
const bad = m => { throw new QErr(m); };
function oneOf(name, v, list) {
  if (v == null) return null;
  const a = Array.isArray(v) ? v : [v];
  if (!a.length || a.length > 20) bad(name + ' needs 1 to 20 values.');
  for (const x of a) if (!list.includes(x)) bad(name + ' must be from: ' + list.join(', ') + '. Got "' + String(x).slice(0, 40) + '".');
  return new Set(a);
}
const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function filterFn(f, calls) {
  f = f || {};
  if (typeof f !== 'object' || Array.isArray(f)) bad('filters must be an object.');
  const sets = {};
  for (const k of Object.keys(LISTS)) if (f[k] != null) sets[k] = oneOf(k, f[k], LISTS[k]);
  const rng = [['aum_min', 'aum', 1], ['aum_max', 'aum', -1], ['days_min', 'days_since_joining', 1], ['days_max', 'days_since_joining', -1],
    ['income_min', 'income', 1], ['income_max', 'income', -1], ['nps_score_min', 'nps_score', 1], ['nps_score_max', 'nps_score', -1],
    ['chance_min', 'chance', 1], ['chance_max', 'chance', -1], ['tenure_min', 'advisor_tenure', 1], ['tenure_max', 'advisor_tenure', -1]];
  for (const [k] of rng) if (f[k] != null && (typeof f[k] !== 'number' || !isFinite(f[k]))) bad(k + ' must be a number.');
  const drng = [['joined_from', 'joined', 1], ['joined_to', 'joined', -1], ['left_from', 'left', 1], ['left_to', 'left', -1], ['follow_up_from', 'follow_up', 1], ['follow_up_to', 'follow_up', -1]];
  for (const [k] of drng) if (f[k] != null && !isDate(f[k])) bad(k + ' must be YYYY-MM-DD.');
  const known = new Set(Object.keys(LISTS).concat(rng.map(x => x[0]), drng.map(x => x[0]), ['in_window', 'peak_window', 'assigned_to_me', 'name_contains', 'advisor_contains', 'client_ids', 'has_follow_up']));
  for (const k of Object.keys(f)) if (!known.has(k)) bad('Unknown filter: ' + k.slice(0, 30) + '. Allowed: ' + [...known].join(', '));
  if (f.client_ids != null && (!Array.isArray(f.client_ids) || f.client_ids.length > 50)) bad('client_ids must be a list of up to 50 ids.');
  const ids = f.client_ids ? new Set(f.client_ids.map(Number)) : null;
  const nm = typeof f.name_contains === 'string' ? f.name_contains.toLowerCase().slice(0, 40) : null;
  const adv = typeof f.advisor_contains === 'string' ? f.advisor_contains.toLowerCase().slice(0, 40) : null;
  const CALLK = new Set(['call_status', 'follow_up', 'assigned_to_me', 'calls_logged']);
  return (c, cc) => {
    const v = k => CALLK.has(k) ? cc[k] : c[k];
    for (const k in sets) if (!sets[k].has(v(k))) return false;
    for (const [k, fld, dir] of rng) if (f[k] != null) { const x = v(fld); if (x == null || (dir > 0 ? x < f[k] : x > f[k])) return false; }
    for (const [k, fld, dir] of drng) if (f[k] != null) { const x = v(fld); if (!x || (dir > 0 ? x < f[k] : x > f[k])) return false; }
    for (const k of ['in_window', 'peak_window', 'assigned_to_me']) if (typeof f[k] === 'boolean' && v(k) !== f[k]) return false;
    if (typeof f.has_follow_up === 'boolean' && !!cc.follow_up !== f.has_follow_up) return false;
    if (ids && !ids.has(c.id)) return false;
    if (nm && !c.name.toLowerCase().includes(nm)) return false;
    if (adv && !c.advisor.toLowerCase().includes(adv)) return false;
    return true;
  };
}

const OUT = ['id', 'name', 'segment', 'client_type', 'aum', 'status', 'joined', 'days_since_joining', 'chance', 'risk_tier', 'aum_at_risk', 'call_status'];
function pick(c, fields) { const o = {}; for (const k of fields) if (c[k] != null) o[k] = c[k]; return o; }

// Runs one query. Returns { result } or { error } (errors go back to Claude so it can fix its query).
export function runQuery(input, calls) {
  try {
    if (!input || typeof input !== 'object') bad('Input must be an object.');
    const action = input.action || 'list';
    if (!['list', 'group', 'summary', 'coverage'].includes(action)) bad('action must be list, group, summary or coverage.');
    const status = input.filters && input.filters.status ? null : 'Active';
    const pass = filterFn(input.filters, calls);
    const CK = new Set(['call_status', 'follow_up', 'assigned_to_me', 'calls_logged', 'last_outcome']);
    const val = (c, k) => CK.has(k) ? (calls.get(c.id) || NOCALL)[k] : c[k];
    let cs = [];
    for (const c of BASE) { if (status && c.status !== status) continue; if (pass(c, calls.get(c.id) || NOCALL)) cs.push(c); }
    const scope = (input.filters && input.filters.status) ? 'status as filtered' : 'active clients only (set filters.status to include clients who left)';

    if (action === 'list') {
      const by = input.sort_by || 'aum';
      if (!FIELDS.includes(by)) bad('sort_by must be one of: ' + FIELDS.join(', '));
      const dir = input.order === 'asc' ? 1 : -1, lim = Math.max(1, Math.min(25, input.limit | 0 || 10));
      const fields = Array.isArray(input.fields) && input.fields.length ? input.fields.filter(f => FIELDS.includes(f)).slice(0, 14) : OUT;
      if (!fields.includes('name')) fields.unshift('name');
      cs.sort((a, b) => { const x = val(a, by), y = val(b, by); if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * dir || b.aum - a.aum; });
      return { result: { scope, matched: cs.length, sorted_by: by + (dir > 0 ? ' ascending' : ' descending'), shown: Math.min(lim, cs.length), rows: cs.slice(0, lim).map(c => pick(Object.assign({}, c, calls.get(c.id) || NOCALL), fields)) } };
    }
    const metrics = Array.isArray(input.metrics) && input.metrics.length ? input.metrics : ['count', 'sum_aum'];
    for (const m of metrics) if (!METRICS.includes(m)) bad('metrics must be from: ' + METRICS.join(', '));
    if (metrics.length > 6) bad('At most 6 metrics.');
    if (action === 'summary') return { result: { scope, matched: cs.length, metrics: Object.fromEntries(metrics.map(m => [m, metric(cs, m)])) } };
    if (action === 'group') {
      const g1 = input.group_by, g2 = input.group_by_2 || null;
      if (!GROUPS.includes(g1) || (g2 && !GROUPS.includes(g2))) bad('group_by must be one of: ' + GROUPS.join(', '));
      const groups = new Map();
      const gk = (c, g) => CK.has(g) ? val(c, g) : groupKey(c, g);
      for (const c of cs) { const k1 = gk(c, g1); if (k1 == null) continue; const k2 = g2 ? gk(c, g2) : ''; if (k2 == null) continue; const k = k1 + '\u0001' + k2; if (!groups.has(k)) groups.set(k, { k1, k2, cs: [] }); groups.get(k).cs.push(c); }
      let rows = [...groups.values()].map(g => Object.assign(g2 ? { [g1]: g.k1, [g2]: g.k2 } : { [g1]: g.k1 }, Object.fromEntries(metrics.map(m => [m, metric(g.cs, m)]))));
      if (input.sort_by && metrics.includes(input.sort_by)) rows.sort((a, b) => (input.order === 'asc' ? 1 : -1) * ((a[input.sort_by] ?? -1e18) - (b[input.sort_by] ?? -1e18)));
      else rows.sort((a, b) => { const o = ORDER[g1]; if (o) return o.indexOf(a[g1]) - o.indexOf(b[g1]) || String(a[g2] || '').localeCompare(String(b[g2] || '')); return String(a[g1]).localeCompare(String(b[g1])) || String(a[g2] || '').localeCompare(String(b[g2] || '')); });
      if (rows.length > 60) bad('Too many groups (' + rows.length + '). Add a filter or use a coarser grouping.');
      return { result: { scope, matched: cs.length, groups: rows } };
    }
    // coverage: the Call Coverage Planner. Window clients sorted by AUM at risk; how much a number of calls reaches.
    const win = cs.filter(c => c.in_window).sort((a, b) => b.aum * b._p - a.aum * a._p);
    const tot = win.reduce((s, c) => s + c.aum * c._p, 0), totExp = win.reduce((s, c) => s + c._p, 0);
    let n;
    if (input.calls != null) { if (!Number.isInteger(input.calls) || input.calls < 0) bad('calls must be a whole number.'); n = Math.min(input.calls, win.length); }
    else if (input.target_share != null) { if (typeof input.target_share !== 'number' || input.target_share <= 0 || input.target_share > 100) bad('target_share must be 1 to 100 (percent).'); let s = 0; n = 0; while (n < win.length && s < tot * input.target_share / 100) { s += win[n].aum * win[n]._p; n++; } }
    else bad('coverage needs calls or target_share.');
    const top = win.slice(0, n), got = top.reduce((s, c) => s + c.aum * c._p, 0);
    return { result: { scope: 'active clients in the 120-day window, ranked by AUM at risk', window_clients: win.length, calls: n, aum_at_risk_total: Math.round(tot), aum_at_risk_reached: Math.round(got),
      share_reached_pct: tot ? r1(got / tot * 100) : 0, expected_leavers_total: r1(totExp), expected_leavers_reached: r1(top.reduce((s, c) => s + c._p, 0)) } };
  } catch (e) {
    if (e instanceof QErr) return { error: e.message };
    throw e;
  }
}

export const TOOL = {
  name: 'query_clients',
  description: `Query all ${BASE.length.toLocaleString('en-US')} client records (data as of ${DATA.asOf}). The code does the counting, so use it for every figure about clients.
action:
- "list": clients matching filters, sorted (sort_by, order "desc" default, limit up to 25, optional fields).
- "summary": metrics over all matching clients.
- "group": metrics per group (group_by, optional group_by_2 for a cross-tab, optional sort_by a metric).
- "coverage": the Call Coverage Planner. Window clients ranked by AUM at risk; give calls (how many top clients get a call) or target_share (percent of AUM at risk to reach). Returns calls needed, AUM at risk and expected leavers reached.
Filters default to ACTIVE clients. Set filters.status to ["Active","Left"] for leave rates or anything about clients who left, or ["Left"] for leavers only.
Filters (all optional): ${Object.keys(LISTS).map(k => k + ' [' + LISTS[k].join(' | ') + ']').join('; ')}; aum_min, aum_max, days_min, days_max (days since joining), income_min, income_max, nps_score_min, nps_score_max, chance_min, chance_max (percent), tenure_min, tenure_max (advisor years); joined_from, joined_to, left_from, left_to, follow_up_from, follow_up_to (YYYY-MM-DD); in_window, peak_window, assigned_to_me, has_follow_up (true/false); name_contains, advisor_contains; client_ids.
call_status, follow_up, calls_logged and last_outcome come from the calls this user logged in the app; every logged call and follow-up is theirs, so "my follow-ups" or "my calls" means all of them. assigned_to_me only marks clients they assigned to themselves; use it only when the question is about assigned clients.
Fields: ${FIELDS.join(', ')}.
Metrics: ${METRICS.join(', ')}. leave_rate and money are computed exactly; sum_aum_at_risk and expected_leavers use active clients only.
group_by: ${GROUPS.join(', ')}.`,
  input_schema: {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ['list', 'summary', 'group', 'coverage'] },
      filters: { type: 'object' },
      sort_by: { type: 'string' }, order: { type: 'string', enum: ['asc', 'desc'] }, limit: { type: 'integer' },
      fields: { type: 'array', items: { type: 'string' } },
      group_by: { type: 'string' }, group_by_2: { type: 'string' },
      metrics: { type: 'array', items: { type: 'string' } },
      calls: { type: 'integer' }, target_share: { type: 'number' },
    },
    required: ['action'],
  },
};
export { BY_ID };
