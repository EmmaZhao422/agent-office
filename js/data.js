// data.js - loading the activity log and turning it into "what is everyone doing at time T".
// The derivation rules here mirror tools/office_log.py (derive_status). Keep the two in step.

export const WINDOWS = { workingMin: 45, chatMin: 4, doneMin: 2, blockedMin: 45 };

const qs = new URLSearchParams(location.search);
export const params = {
  local: !qs.has('remote') && (qs.has('local') || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)),   // ?remote forces the live source
  replay: qs.get('replay'),      // id of a recording to open
  mode: qs.get('mode'),          // "live" | "replay"
  t: qs.get('t'),                // 0..1 position in the recording
  at: qs.get('at'),              // ISO time to jump to in the recording
  speed: qs.get('speed'),        // 0 | 1 | 10 | 60
  hour: qs.get('hour'),          // force the lighting hour (0-23.99)
  now: qs.get('now'),            // pretend "now" is this ISO time (testing live mode)
  select: qs.get('agent'),       // open this agent's card
  still: qs.has('still'),        // no camera sway (screenshots)
};

export function nowMs() {
  return params.now ? Date.parse(params.now) + (performance.now() - 0) : Date.now();
}

async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}
async function getText(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}

// Try the live source (raw.githubusercontent.com) first, then the copy published with the site.
async function fromBases(bases, path, kind) {
  let lastErr;
  for (const b of bases) {
    try {
      const bust = b.startsWith('http') ? `?t=${Math.floor(Date.now() / 60000)}` : '';
      return await (kind === 'json' ? getJSON(b + path + bust) : getText(b + path + bust));
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

export function parseJSONL(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const s = line.trim();
    if (!s) continue;
    try {
      const e = JSON.parse(s);
      if (e && e.ts && e.agent && e.state) { e.t = Date.parse(e.ts); if (!isNaN(e.t)) out.push(e); }
    } catch { /* skip a damaged line rather than lose the log */ }
  }
  return out;
}

export async function loadOffice() {
  const [office, schedule, replays] = await Promise.all([
    getJSON('./data/office.json'),
    getJSON('./schedule.json').catch(() => ({ shifts: [] })),
    getJSON('./replays/index.json').catch(() => ({ replays: [] })),
  ]);
  office.schedule = schedule;
  office.replays = replays.replays || [];
  return office;
}

export function liveBases(office) {
  const raw = office.live && office.live.raw_base;
  return (params.local || !raw) ? ['./'] : [raw, './'];
}

// Live log: every known agent's index.json, then only the day files that changed.
export class LiveLog {
  constructor(office) {
    this.office = office;
    this.bases = liveBases(office);
    this.ids = [...office.agents, ...office.machines].map(a => a.id);   // on-call agents and guests are discovered below
    this.cache = new Map();   // "agent/day" -> { key, events }
    this.index = new Map();   // agent -> { day: { count, last_ts } } for every day that agent has ever logged
    this.dayCache = new Map();   // "agent/day" -> events, for replaying an older day
    this.shiftIds = new Set([...office.agents, ...(office.on_call || [])].map(a => a.id));
    this.events = [];
    this.lastOk = 0;
    this.error = null;
  }
  days() {
    const d = new Date(nowMs());
    const f = x => x.toISOString().slice(0, 10);
    return [f(new Date(d.getTime() - 864e5)), f(d)];
  }
  async refresh() {
    const want = this.days();
    let ids = this.ids.slice();
    // The derived status file names everyone who has logged at least once. It is used for two things:
    // to discover agents that are not on the roster (guest sessions), and to avoid asking the live
    // source for the log of an agent that has never logged (that request would be a 404 in the console).
    let logged = null;
    try {
      const st = await fromBases(this.bases, 'activity/derived/status.json', 'json');
      logged = new Set();
      for (const [id, a] of Object.entries(st.agents || {})) {
        if (!ids.includes(id)) ids.push(id);
        if (a && a.last_event_ts) logged.add(id);
      }
    } catch { /* derived files are optional */ }
    const local = this.bases.filter(b => !b.startsWith('http'));
    let okCount = 0;
    await Promise.all(ids.map(async id => {
      let idx;
      // never logged, as far as the derived file knows: read only the copy published with the site,
      // where build_site.py writes an empty index for everyone on the roster
      const bases = (logged && !logged.has(id) && !this.index.has(id) && local.length) ? local : this.bases;
      try { idx = await fromBases(bases, `activity/agents/${id}/index.json`, 'json'); okCount++; }
      catch { return; }
      if (idx && idx.days && Object.keys(idx.days).length) this.index.set(id, idx.days);
      await Promise.all(want.map(async day => {
        const meta = idx.days && idx.days[day];
        const ck = `${id}/${day}`;
        if (!meta) { this.cache.delete(ck); return; }
        const key = `${meta.count}|${meta.last_ts}`;
        const have = this.cache.get(ck);
        if (have && have.key === key) return;
        try {
          const text = await fromBases(this.bases, `activity/agents/${id}/${day}.jsonl`, 'text');
          this.cache.set(ck, { key, events: parseJSONL(text) });
        } catch { /* keep what we had */ }
      }));
    }));
    if (okCount) { this.lastOk = Date.now(); this.error = null; }
    else this.error = 'The activity log could not be reached.';
    const all = [];
    for (const v of this.cache.values()) all.push(...v.events);
    all.sort((a, b) => a.t - b.t);
    this.events = all;
    return all;
  }

  // When did each shift agent (not the machines) last log anything, according to the day indexes?
  // Returns { t, day, perAgent: Map(id -> ms) } or null when no shift agent has ever logged.
  lastShift() {
    let best = null; const perAgent = new Map();
    for (const [id, days] of this.index) {
      if (!this.shiftIds.has(id)) continue;
      for (const [day, meta] of Object.entries(days)) {
        const t = Date.parse(meta && meta.last_ts); if (isNaN(t)) continue;
        if (!perAgent.has(id) || t > perAgent.get(id)) perAgent.set(id, t);
        if (!best || t > best.t) best = { t, day };
      }
    }
    return best ? Object.assign(best, { perAgent }) : null;
  }

  // Every agent's and machine's real log lines for one UTC day (for "replay the last real day").
  async loadDay(day) {
    const all = [];
    await Promise.all([...this.index].map(async ([id, days]) => {
      if (!days[day]) return;
      const ck = `${id}/${day}`;
      if (!this.dayCache.has(ck)) {
        try { this.dayCache.set(ck, parseJSONL(await fromBases(this.bases, `activity/agents/${id}/${day}.jsonl`, 'text'))); }
        catch { return; }
      }
      all.push(...this.dayCache.get(ck));
    }));
    return all.sort((a, b) => a.t - b.t);
  }
}

export async function loadReplay(rec) {
  const text = await getText('./replays/' + rec.file);
  return parseJSONL(text).sort((a, b) => a.t - b.t);
}

// ---------------------------------------------------------------- derive

function blank() {
  return { state: 'resting', task: null, detail: null, talkingTo: null, artifactUrl: null, since: null,
    lastEventT: null, shiftStart: null, lastShiftEnd: null, lastShiftBlocked: false, listening: false, base: 'resting', hasEvents: false };
}

// events: sorted ascending. Returns Map(agent -> status) for time `t` (ms).
export function deriveAt(byAgent, t, ids) {
  const out = new Map();
  const M = 60000;
  for (const id of ids) {
    const st = blank();
    const mine = byAgent.get(id);
    if (mine && mine.length) {
      // binary search: last event with e.t <= t
      let lo = 0, hi = mine.length - 1, k = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (mine[m].t <= t) { k = m; lo = m + 1; } else hi = m - 1; }
      if (k >= 0) {
        st.hasEvents = true;
        const last = mine[k];
        st.lastEventT = last.t;
        let base = null;
        for (let i = k; i >= 0; i--) {
          const e = mine[i];
          if (!base && e.state !== 'chatting') base = e;
          if (e.state === 'done' || e.state === 'blocked') { st.lastShiftEnd = e.t; st.lastShiftBlocked = e.state === 'blocked'; break; }
          if (e.state === 'working') st.shiftStart = e.t;   // ends up as the first event of the open shift
          if (k - i > 400) break;
        }
        if (base) {
          const age = (t - base.t) / M;
          if (base.state === 'working' && age <= WINDOWS.workingMin) Object.assign(st, { state: 'working', task: base.task, detail: base.detail, since: base.t, artifactUrl: base.artifact_url });
          else if (base.state === 'done' && age <= WINDOWS.doneMin) Object.assign(st, { state: 'done', task: base.task, detail: base.detail, since: base.t, artifactUrl: base.artifact_url });
          else if (base.state === 'blocked' && age <= WINDOWS.blockedMin) Object.assign(st, { state: 'blocked', task: base.task, detail: base.detail, since: base.t });
        }
        st.base = st.state;
        if (last.state === 'chatting' && (t - last.t) / M <= WINDOWS.chatMin) {
          Object.assign(st, { state: 'chatting', task: last.task, detail: last.detail, talkingTo: last.talking_to || null, since: last.t });
        }
      }
    }
    out.set(id, st);
  }
  for (const [id, st] of out) {
    if (st.state === 'chatting' && st.talkingTo && !st.listening && out.has(st.talkingTo)) {
      const o = out.get(st.talkingTo);
      if (o.state === 'resting' || o.state === 'working') {
        o.base = o.state; o.state = 'chatting'; o.talkingTo = id; o.listening = true; o.detail = null; o.since = st.since;
        if (!o.task) o.task = st.task;
      }
    }
  }
  return out;
}

export function groupByAgent(events) {
  const m = new Map();
  for (const e of events) { if (!m.has(e.agent)) m.set(e.agent, []); m.get(e.agent).push(e); }
  return m;
}

export function shiftsInLast24h(events, t) {
  let n = 0;
  for (const e of events) if (e.event === 'start' && (e.source || 'shift') === 'shift' && e.t <= t && e.t > t - 864e5) n++;
  return n;
}

// ---------------------------------------------------------------- cron (UTC, 5 fields)

function field(expr, min, max) {
  const set = new Set();
  for (const part of String(expr).split(',')) {
    const m = part.match(/^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/);
    if (!m) return null;
    let a = min, b = max;
    if (m[1] !== '*') { const r = m[1].split('-').map(Number); a = r[0]; b = r.length > 1 ? r[1] : (m[2] ? max : r[0]); }
    const step = m[2] ? Number(m[2]) : 1;
    if (!step || a < min || b > max || a > b) return null;
    for (let v = a; v <= b; v += step) set.add(v);
  }
  return set;
}

export function nextCron(cron, fromMs) {
  const f = String(cron || '').trim().split(/\s+/);
  if (f.length !== 5) return null;
  const mi = field(f[0], 0, 59), ho = field(f[1], 0, 23), dm = field(f[2], 1, 31), mo = field(f[3], 1, 12);
  const dwRaw = field(f[4].replace(/7/g, '0'), 0, 6);
  if (!mi || !ho || !dm || !mo || !dwRaw) return null;
  const domAny = f[2] === '*', dowAny = f[4] === '*';
  const d = new Date(Math.floor(fromMs / 60000) * 60000 + 60000);
  for (let i = 0; i < 60 * 24 * 32; i++) {
    const okDay = (domAny && dowAny) ? true
      : (!domAny && !dowAny) ? (dm.has(d.getUTCDate()) || dwRaw.has(d.getUTCDay()))
      : (domAny ? dwRaw.has(d.getUTCDay()) : dm.has(d.getUTCDate()));
    if (okDay && mo.has(d.getUTCMonth() + 1) && ho.has(d.getUTCHours()) && mi.has(d.getUTCMinutes())) return d.getTime();
    d.setTime(d.getTime() + 60000);
  }
  return null;
}

// ---------------------------------------------------------------- formatting

export function fmtClock(ms, withDay) {
  const d = new Date(ms);
  const hm = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  if (!withDay) return hm;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + hm;
}
// "Sat 12 Dec, 12:22" in the viewer's own time zone
export function fmtDayClock(ms) {
  const d = new Date(ms);
  return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' +
    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}
export function fmtAgo(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${m % 60 ? (m % 60) + ' min ' : ''}ago`;
  return `${Math.floor(h / 24)} d ago`;
}
export function clip(s, n) {
  if (!s) return '';
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}
