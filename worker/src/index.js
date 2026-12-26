// Retention Desk write-back API (Cloudflare Worker + D1).
// Fixed inputs only: every value is checked against a short list, so no free text is ever stored.
const OUTCOMES = ['Reached, staying', 'Reached, still at risk', 'No answer', 'Left voicemail'];
const NOTES = ['Asked for a review', 'Fee concern', 'Moving assets', 'No concerns raised'];
const KINDS = ['call', 'review', 'assign', 'contacted', 'uncontacted'];
const ID_MIN = 8700000001, ID_MAX = 8700005001;
const KEEP_DAYS = 7;          // records expire after this
const VID_CAP = 500;          // most active rows one visitor can hold
const IP_WINDOW_MS = 10 * 60 * 1000, IP_CAP = 200;  // rows per IP per 10 minutes
const GLOBAL_CAP = 100000;    // most rows the whole database holds in the 7-day window
const MAX_IDS = 60;           // most clients in one bulk action
const MAX_BODY = 4096;
const ORIGINS = ['https://chimdindu87.github.io', 'http://localhost:8765'];
const VID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DAY = 86400000;

const cors = origin => ORIGINS.includes(origin) ? {
  'Access-Control-Allow-Origin': origin, 'Vary': 'Origin',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } : { 'Vary': 'Origin' };
const json = (body, status, origin, extra) => new Response(JSON.stringify(body), { status: status || 200,
  headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, cors(origin), extra || {}) });
const fail = (status, error, origin) => json({ ok: false, error }, status, origin);
const dayKey = ms => new Date(ms).toISOString().slice(0, 10);

async function ipHash(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode((env.IP_SALT || 'retention-desk') + '|' + ip));
  return [...new Uint8Array(buf)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}

function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s && s >= '2026-01-01' && s <= '2028-12-31';
}

function check(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return 'Body must be a JSON object.';
  const allowed = ['vid', 'kind', 'ids', 'outcome', 'follow_up', 'note', 'assign'];
  for (const k of Object.keys(b)) if (!allowed.includes(k)) return 'Unknown field: ' + k.slice(0, 20);
  if (typeof b.vid !== 'string' || !VID_RE.test(b.vid)) return 'Bad visitor id.';
  if (!KINDS.includes(b.kind)) return 'Unknown action.';
  if (!Array.isArray(b.ids) || !b.ids.length || b.ids.length > MAX_IDS) return 'Send 1 to ' + MAX_IDS + ' client ids.';
  if (new Set(b.ids).size !== b.ids.length) return 'Duplicate client ids.';
  for (const id of b.ids) if (!Number.isInteger(id) || id < ID_MIN || id > ID_MAX) return 'Unknown client id.';
  if (b.kind === 'call' || b.kind === 'review') { if (b.ids.length !== 1) return 'Log one client at a time.'; }
  if (b.kind === 'call') {
    if (!OUTCOMES.includes(b.outcome)) return 'Unknown outcome.';
    if (b.follow_up != null && b.follow_up !== '' && !validDate(b.follow_up)) return 'Bad follow-up date.';
    if (b.outcome === 'Reached, still at risk' && !b.follow_up) return 'A client who is still at risk needs a follow-up date.';
    if (b.note != null && b.note !== '' && !NOTES.includes(b.note)) return 'Unknown note.';
    if (b.assign != null && typeof b.assign !== 'boolean') return 'Bad assign flag.';
  } else {
    for (const k of ['outcome', 'follow_up', 'note', 'assign']) if (b[k] != null) return 'Field not allowed for this action: ' + k;
  }
  return null;
}

async function stats(env, now) {
  const r = await env.DB.prepare('SELECT COALESCE(SUM(calls),0) AS calls, COALESCE(SUM(rows),0) AS rows FROM daily WHERE day >= ?')
    .bind(dayKey(now - (KEEP_DAYS - 1) * DAY)).first();
  return { calls: r.calls, rows: r.rows };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), origin = request.headers.get('Origin') || '';
    const now = Date.now(), cut = now - KEEP_DAYS * DAY;
    if (request.method === 'OPTIONS') return new Response(null, { status: ORIGINS.includes(origin) ? 204 : 403, headers: cors(origin) });
    try {
      if (url.pathname === '/' && request.method === 'GET') return json({ ok: true, service: 'retention-desk-api', keep_days: KEEP_DAYS }, 200, origin);

      if (url.pathname === '/stats' && request.method === 'GET') {
        const s = await stats(env, now);
        return json({ ok: true, calls_7d: s.calls, keep_days: KEEP_DAYS }, 200, origin);
      }

      if (url.pathname === '/events') {
        if (origin && !ORIGINS.includes(origin)) return fail(403, 'Origin not allowed.', origin);
        if (request.method === 'GET' || request.method === 'DELETE') {
          const vid = url.searchParams.get('vid') || '';
          if (!VID_RE.test(vid)) return fail(400, 'Bad visitor id.', origin);
          if (request.method === 'DELETE') {
            await env.DB.prepare('DELETE FROM events WHERE vid = ?').bind(vid).run();
            return json({ ok: true }, 200, origin);
          }
          const { results } = await env.DB.prepare('SELECT client_id, kind, outcome, follow_up, note, assign, created_at FROM events WHERE vid = ? AND created_at >= ? ORDER BY id LIMIT ?')
            .bind(vid, cut, VID_CAP + MAX_IDS).all();
          return json({ ok: true, events: results, keep_days: KEEP_DAYS }, 200, origin);
        }
        if (request.method === 'POST') {
          if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) return fail(415, 'Send JSON.', origin);
          const text = await request.text();
          if (text.length > MAX_BODY) return fail(413, 'Request too large.', origin);
          let b; try { b = JSON.parse(text); } catch (e) { return fail(400, 'Bad JSON.', origin); }
          const err = check(b); if (err) return fail(400, err, origin);
          const ip = await ipHash(request, env), n = b.ids.length;
          const [ipRow, vidRow, s] = await Promise.all([
            env.DB.prepare('SELECT COUNT(*) AS n FROM events WHERE ip_hash = ? AND created_at >= ?').bind(ip, now - IP_WINDOW_MS).first(),
            env.DB.prepare('SELECT COUNT(*) AS n FROM events WHERE vid = ? AND created_at >= ?').bind(b.vid, cut).first(),
            stats(env, now)]);
          if (ipRow.n + n > IP_CAP) return fail(429, 'Too many saves from this network. Try again in a few minutes.', origin);
          if (vidRow.n + n > VID_CAP) return fail(429, 'You have reached the demo limit of ' + VID_CAP + ' saved actions. They clear after ' + KEEP_DAYS + ' days.', origin);
          if (s.rows + n > GLOBAL_CAP) return fail(503, 'The demo database is full right now. Try again tomorrow.', origin);
          const isCall = b.kind === 'call' || b.kind === 'review';
          const ins = env.DB.prepare('INSERT INTO events (vid, client_id, kind, outcome, follow_up, note, assign, created_at, ip_hash) VALUES (?,?,?,?,?,?,?,?,?)');
          const stmts = b.ids.map(id => ins.bind(b.vid, id, b.kind, b.kind === 'call' ? b.outcome : null,
            b.kind === 'call' && b.follow_up ? b.follow_up : null, b.kind === 'call' && b.note ? b.note : null, b.assign ? 1 : 0, now, ip));
          stmts.push(env.DB.prepare('INSERT INTO daily (day, rows, calls) VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET rows = rows + excluded.rows, calls = calls + excluded.calls')
            .bind(dayKey(now), n, isCall ? 1 : 0));
          await env.DB.batch(stmts);
          return json({ ok: true, created_at: now, calls_7d: s.calls + (isCall ? 1 : 0) }, 201, origin);
        }
        return fail(405, 'Method not allowed.', origin);
      }
      return fail(404, 'Not found.', origin);
    } catch (e) {
      console.error(e && e.stack || e);
      return fail(500, 'Something went wrong. Please try again.', origin);
    }
  },
  // Daily clean-up: delete everything older than KEEP_DAYS.
  async scheduled(event, env) {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM events WHERE created_at < ?').bind(now - KEEP_DAYS * DAY),
      env.DB.prepare('DELETE FROM daily WHERE day < ?').bind(dayKey(now - (KEEP_DAYS + 1) * DAY))]);
  }
};
