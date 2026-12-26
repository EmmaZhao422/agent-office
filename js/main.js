// main.js - boot, modes (live / replay), and the frame loop.
import * as THREE from 'three';
import { params, nowMs, loadOffice, LiveLog, loadReplay, deriveAt, groupByAgent, shiftsInLast24h, nextCron, fmtClock, fmtDayClock, fmtAgo, clip } from './data.js';
import { createWorld, webglAvailable } from './scene.js';
import { Director } from './director.js';
import { Overlay } from './overlay.js';
import { UI } from './ui.js';

const POLL_MS = 60000;
const reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
const S = {
  office: null, world: null, director: null, overlay: null, ui: null, live: null,
  mode: 'live', demo: false, recId: null, recs: [], ds: null,
  simT: 0, speed: 60, playing: true, holdUntil: 0, selected: null,
  status: new Map(), lastDerive: 0, lastLanes: 0, snapNext: true, firstSync: true,
};

boot().catch(err => {
  console.error(err);
  const b = document.getElementById('banner'); b.dataset.mode = 'error';
  document.getElementById('banner-text').textContent = 'The office could not be opened: ' + (err && err.message ? err.message : err);
});

async function boot() {
  const office = S.office = await loadOffice();
  S.machineIds = new Set(office.machines.map(m => m.id));
  S.ui = new UI(office, {
    onPick: id => select(id), onMode: m => setMode(m, { user: true }), onRec: id => openRecording(id, { user: true }),
    onPlay: () => { if (S.mode === 'replay') { S.playing = !S.playing; if (S.playing && S.simT >= S.ds.t1) { S.simT = S.ds.t0; S.snapNext = true; } controls(); } },
    onSpeed: n => { S.speed = n; controls(); },
    onScrub: f => scrub(f), onLayout: () => layout(),
    onBannerAct: what => { if (what === 'replay-last') openRecording('last-real-day', { user: true }); else setMode('live', { user: true }); },
  });

  const canvas = document.getElementById('scene');
  if (webglAvailable()) {
    try {
      S.world = createWorld(canvas);
      S.director = new Director(S.world, office);
      S.overlay = new Overlay(document.getElementById('tags'), S.world.camera, id => select(id));
      for (const m of office.machines) S.overlay.ensure(m.id, m, 'machine');
      S.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 32), new THREE.MeshBasicMaterial({ color: 0xf2b134, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
      S.ring.rotation.x = -Math.PI / 2; S.ring.visible = false; S.world.scene.add(S.ring);
    } catch (e) { console.warn('WebGL start failed', e); S.world = null; }
  }
  if (!S.world) { document.getElementById('fallback').hidden = false; canvas.style.display = 'none'; }
  lighting();
  layout();
  window.addEventListener('resize', layout);
  // the timeline's height changes once fonts and controls are in; the phone layout stacks on top of it
  const tlEl = document.getElementById('timeline');
  if (window.ResizeObserver) new ResizeObserver(() => {
    const hNow = tlEl.offsetHeight;
    if (hNow && hNow !== S.tlH) { S.tlH = hNow; document.documentElement.style.setProperty('--tl-h', hNow + 'px'); layout(); }
  }).observe(tlEl);
  if (S.world) pickSetup(canvas);

  // data
  S.live = new LiveLog(office);
  await S.live.refresh();
  buildRecs();
  // The page always opens on the present. When nothing has run in the last 24 h the banner says so and
  // offers the real log of the last day that had shifts; nothing is replayed unless the visitor asks.
  const want = params.replay || (params.mode === 'replay' ? defaultReal() : null);
  if (want) await openRecording(want, {});
  else setMode('live', {});
  if (params.speed != null) { const v = Number(params.speed); if (v === 0) S.playing = false; else if ([1, 10, 60].includes(v)) S.speed = v; }
  if (params.t != null && S.mode === 'replay') { S.simT = S.ds.t0 + (S.ds.t1 - S.ds.t0) * Math.min(1, Math.max(0, Number(params.t))); S.snapNext = true; }
  if (params.at && S.mode === 'replay' && !isNaN(Date.parse(params.at))) { S.simT = Math.min(S.ds.t1, Math.max(S.ds.t0, Date.parse(params.at))); S.snapNext = true; }
  if (params.select) select(params.select);
  controls();
  setInterval(poll, POLL_MS);
  setInterval(lighting, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { S.prev = performance.now(); poll(); } });
  S.prev = performance.now();
  requestAnimationFrame(frame);
  window.__office = S;   // for debugging and screenshots
}

function lighting() {
  const d = new Date();
  const hour = params.hour != null ? Number(params.hour) : d.getHours() + d.getMinutes() / 60;
  if (!S.world) {   // no WebGL: still follow the clock with the page colours
    const night = hour < 6.5 || hour >= 18.5, st = document.documentElement.style;
    document.documentElement.dataset.night = night ? '1' : '0';
    st.setProperty('--sky-top', night ? '#151a36' : '#7cc4ee'); st.setProperty('--sky-bottom', night ? '#2c3160' : '#d9f1f6');
    return;
  }
  S.world.setTimeOfDay(hour);
  // the wall clock shows the viewer's local time (or the forced hour, for repeatable screenshots)
  if (params.hour != null) S.world.setClock(Math.floor(hour), Math.round((hour % 1) * 60)); else S.world.setClock(d.getHours(), d.getMinutes());
  S.lastLanes = 0;
}

function layout() {
  if (!S.world) return;
  const w = window.innerWidth, h = window.innerHeight;
  S.world.resize(w, h);
  const cam = S.world.camera;
  const narrow = w <= 820;
  const K = 2 * Math.tan((cam.fov / 2) * Math.PI / 180);   // visible world height per unit of distance
  const ACROSS = 24.5, TALL = 14.2;                        // how much room must fit, in world units
  let freeW, freeH, shiftUp, tighten;
  if (narrow) {
    // the bottom sheet covers part of the screen: push the room up into the free area, and stand closer
    const tl = document.getElementById('timeline').offsetHeight || 96;
    document.documentElement.style.setProperty('--tl-h', tl + 'px');
    const covered = (document.body.dataset.tab === 'none' ? 0 : Math.round(h * 0.30) + 8) + tl + 16 + 44;
    freeW = w; freeH = h - covered - 70; shiftUp = (covered - 70) / 2; tighten = 0.6;
  } else {
    const side = w > 1180 ? 272 : 236, right = w > 1180 ? 300 : 256;
    freeW = w - side - right - 40; freeH = h - 78 - 138; shiftUp = (138 - 78) / 2; tighten = 0.9;
  }
  cam.setViewOffset(w, h, 0, Math.round(shiftUp), w, h);
  const d = Math.max(ACROSS * h / (K * freeW), TALL * h / (K * freeH)) * tighten;
  if (!S.userZoomed) S.world.setDistance(d);
  cam.updateProjectionMatrix();
  S.lastLanes = 0;
}

// ---------------------------------------------------------------- datasets and modes

function dataset(events, t0, t1, cast) {
  const byAgent = groupByAgent(events);
  const shift = S.office.agents.map(a => a.id);
  const extra = [...byAgent.keys()].filter(id => !shift.includes(id) && !S.machineIds.has(id) && !id.startsWith('_'));
  // a recording with its own cast lists that cast first: they are the ones doing things in it
  const people = cast ? [...extra, ...shift] : [...shift, ...extra];
  return { events, byAgent, t0, t1, cast: cast || {}, people, ids: [...people, ...S.machineIds] };
}

function useDataset(ds) {
  S.ds = ds; S.status = new Map(); S.lastDerive = 0; S.lastLanes = 0; S.snapNext = true; S.presentKey = null; S.present = [];
}

function liveDataset() {
  const now = nowMs();
  return dataset(S.live.events, now - 24 * 3600e3, now);
}

// Recordings on offer: the real log of the last day that had shifts, the last 48 hours, then the reconstructions.
function buildRecs() {
  const last = S.last = S.live.lastShift();
  const keep = new Map((S.recs || []).map(r => [r.id, r]));
  const recs = [];
  if (last) {
    const label = new Date(last.day + 'T12:00:00Z').toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const old = keep.get('last-real-day');
    recs.push(old && old.day === last.day ? old : { id: 'last-real-day', title: `Last real day, ${label} (real log)`, real: true, day: last.day,
      note: `the agents' own log lines of ${last.day} (UTC), unedited` });
  }
  recs.push(keep.get('recent') || { id: 'recent', title: 'Last 48 hours (real log)', real: true });
  for (const r of S.office.replays) recs.push(keep.get(r.id) || Object.assign({}, r));
  S.recs = recs;
}
// Which real recording to open when none is named: the last 48 hours if a shift ran in them, else the last real day.
function defaultReal() {
  const recentShift = S.live.events.some(e => S.live.shiftIds.has(e.agent));
  if (!recentShift && S.last) return 'last-real-day';
  return S.live.events.length ? 'recent' : (S.last ? 'last-real-day' : (S.recs.find(r => !r.real) || {}).id);
}

function setMode(mode, o) {
  if (mode === 'replay') return openRecording(S.recId || defaultReal(), o);
  S.mode = 'live'; S.demo = false;
  useDataset(liveDataset());
  S.simT = nowMs();
  controls();
}

async function openRecording(id, o) {
  let rec = S.recs.find(r => r.id === id) || S.recs.find(r => !r.real);
  if (!rec) return setMode('live', {});
  if (rec.real && !rec.day) {
    const evs = S.live.events;
    if (!evs.length) { const alt = S.recs.find(r => !r.real); if (alt && !o.user) rec = alt; }
  }
  let ds;
  if (rec.day) {
    // one real day: every log line of that UTC day, shown from just before the first shift to just after the last
    if (!rec.events) rec.events = await S.live.loadDay(rec.day);
    const evs = rec.events, mine = evs.filter(e => S.live.shiftIds.has(e.agent));
    const a = mine.length ? mine[0].t : (evs.length ? evs[0].t : nowMs() - 3600e3);
    const b = mine.length ? mine[mine.length - 1].t : (evs.length ? evs[evs.length - 1].t : nowMs());
    ds = dataset(evs, a - 2 * 60000, b + 4 * 60000);
  } else if (rec.real) {
    const evs = S.live.events, now = nowMs();
    const t0 = evs.length ? Math.max(evs[0].t - 60000, now - 48 * 3600e3) : now - 3600e3;
    ds = dataset(evs, t0, evs.length ? Math.min(now, evs[evs.length - 1].t + 5 * 60000) : now);
  } else {
    if (!rec.events) rec.events = await loadReplay(rec);
    const evs = rec.events;
    const cast = {}; for (const c of rec.cast || []) cast[c.id] = c;
    ds = dataset(evs, evs.length ? evs[0].t - 60000 : 0, evs.length ? evs[evs.length - 1].t + 4 * 60000 : 1, cast);
  }
  S.mode = 'replay'; S.recId = rec.id; S.rec = rec; S.demo = !!o.demo; S.playing = true;
  if (!o.keepSpeed) S.speed = (ds.t1 - ds.t0) > 6 * 3600e3 ? 60 : (rec.real ? 60 : 60);
  useDataset(ds);
  S.simT = ds.t0;
  controls();
}

function scrub(f) {
  if (S.mode === 'live') {
    // dragging the live timeline steps back into the real log
    if (f > 0.995 || !S.live.events.length) return;
    const t = S.ds.t0 + (S.ds.t1 - S.ds.t0) * f;
    openRecording('recent', { user: true }).then(() => { S.simT = Math.min(S.ds.t1, Math.max(S.ds.t0, t)); S.playing = false; S.snapNext = true; controls(); });
    return;
  }
  S.simT = S.ds.t0 + (S.ds.t1 - S.ds.t0) * f; S.snapNext = true; S.lastDerive = 0; S.holdUntil = 0;
}

async function poll() {
  try { await S.live.refresh(); } catch { /* keep the last good data */ }
  buildRecs();
  if (S.mode === 'live') {
    const ds = liveDataset();
    S.ds = ds; S.lastDerive = 0; S.lastLanes = 0;   // newcomers are picked up by the presence check and walk in
  } else if (S.rec && S.rec.real && !S.rec.day) {
    S.ds.events = S.live.events; S.ds.byAgent = groupByAgent(S.live.events);
  }
  controls();
}

function controls() {
  const recs = S.recs.map(r => ({ id: r.id, title: r.title + (r.reconstructed ? ' (reconstructed)' : ''), disabled: r.real && !S.live.events.length }));
  S.ui.setControls({ mode: S.mode, recs, recId: S.mode === 'replay' ? S.recId : (S.recId || 'recent'), playing: S.playing, speed: S.speed });
}

// ---------------------------------------------------------------- helpers for the views

function defOf(id) {
  const o = S.office;
  return o.agents.find(a => a.id === id) || (o.on_call || []).find(a => a.id === id) || o.machines.find(a => a.id === id) ||
    Object.assign({}, o.guest, { id, name: id }, (S.ds && S.ds.cast[id]) || {});
}
function kindOf(id) {
  const o = S.office;
  if (o.agents.some(a => a.id === id)) return 'shift';
  if ((o.on_call || []).some(a => a.id === id)) return 'on-call';
  if (S.machineIds.has(id)) return 'machine';
  return 'guest';
}
function shiftOf(id) { return (S.office.schedule.shifts || []).find(s => s.agent === id); }

function metaFor(id, st) {
  const kind = kindOf(id), t = S.simT, bits = [];
  if (st.state === 'working' && st.since) bits.push(`since ${fmtClock(st.shiftStart || st.since)}`);
  else if (st.lastShiftEnd) bits.push(`last ${kind === 'machine' ? 'run' : 'shift'} ${st.lastShiftBlocked ? 'blocked ' : ''}${fmtAgo(t - st.lastShiftEnd)}`);
  else if (st.lastEventT) bits.push(`last event ${fmtAgo(t - st.lastEventT)}`);
  else {
    // nothing in the window that is loaded: fall back on the day indexes, which remember every day ever logged
    const ever = S.last && S.last.perAgent.get(id);
    if (S.mode === 'replay' && S.rec && S.rec.reconstructed) bits.push(kind === 'shift' ? 'not on shift in this recording' : '');
    else if (S.mode === 'replay') bits.push(kind === 'machine' ? 'no runs yet at this point' : 'no shift yet at this point');
    else if (ever) bits.push(`last shift ${fmtClock(ever, true)}`);
    else bits.push(kind === 'machine' ? 'no runs in the last 48 h' : kind === 'shift' ? 'no shifts logged yet' : '');
  }
  if (S.mode === 'live' && kind === 'shift') {
    const sh = shiftOf(id);
    if (sh && sh.enabled === false) { if (st.state === 'resting') bits.push('no schedule yet'); }
    else if (sh) { const n = nextCron(sh.cron, nowMs()); if (n) bits.push(`${S.office.schedule.placeholder ? 'planned ' : ''}next shift ${fmtClock(n)}`); }
  }
  if (kind === 'on-call') bits.push('on call');
  return bits.filter(Boolean).join(', ');
}

function select(id) {
  if (id && !(S.ds && S.ds.ids.includes(id))) id = null;
  S.selected = S.selected === id ? (id && window.innerWidth <= 820 ? id : null) : id;
  if (id === null) S.selected = null;
  if (S.overlay) S.overlay.selected = S.selected;
  S.lastDerive = 0;
}

function pickSetup(canvas) {
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('wheel', () => { S.userZoomed = true; }, { passive: true });
  canvas.addEventListener('pointerup', e => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null;
    if (moved > 6) return;
    const v = new THREE.Vector3(); let best = null, bd = 46;
    const items = [...S.director.people.values(), ...S.director.machines.values()];
    for (const p of items) {
      v.copy(p.anchor); v.y -= 0.55; v.project(S.world.camera);
      const x = (v.x * 0.5 + 0.5) * window.innerWidth, y = (-v.y * 0.5 + 0.5) * window.innerHeight;
      const d = Math.hypot(x - e.clientX, y - e.clientY);
      if (d < bd) { bd = d; best = p.id; }
    }
    if (best) { if (best !== S.selected) select(best); } else select(null);
  });
}

function lanes() {
  const ds = S.ds, N = 220, ids = ds.ids;
  const rows = ids.map(id => ({ id, color: defOf(id).color, segs: [] }));
  let prev = null;
  for (let i = 0; i <= N; i++) {
    const t = ds.t0 + (ds.t1 - ds.t0) * (i / N);
    const st = deriveAt(ds.byAgent, t, ids);
    ids.forEach((id, k) => {
      const s = st.get(id).state, segs = rows[k].segs, last = segs[segs.length - 1];
      if (last && last.state === s) last.b = (i + 1) / N; else segs.push({ a: i / N, b: (i + 1) / N, state: s });
    });
  }
  // make short events visible even when they fall between samples
  for (const e of ds.events) {
    if (e.t < ds.t0 || e.t > ds.t1) continue;
    const k = ids.indexOf(e.agent); if (k < 0) continue;
    const f = (e.t - ds.t0) / (ds.t1 - ds.t0);
    if (e.state !== 'working') rows[k].segs.push({ a: f, b: f + 0.004, state: e.state });
  }
  S.ui.drawLanes(rows);
}

// ---------------------------------------------------------------- frame

function refreshViews(now) {
  const ds = S.ds, t = S.simT;
  const status = S.status = deriveAt(ds.byAgent, t, ds.ids);
  const reduced = reducedMQ.matches;
  // visitors (anyone who is not a shift agent) are in the room only once they have logged something
  const present = ds.people.filter(id => kindOf(id) === 'shift' || status.get(id).hasEvents);
  const key = present.join();
  if (key !== S.presentKey) {
    S.presentKey = key; S.present = present;
    if (S.director) {
      S.director.setCast(present, ds.cast);
      for (const id of [...S.overlay.tags.keys()]) if (!present.includes(id) && !S.machineIds.has(id)) S.overlay.remove(id);
      for (const id of present) S.overlay.ensure(id, defOf(id), 'person');
    }
    if (S.selected && !present.includes(S.selected) && !S.machineIds.has(S.selected)) select(null);
  }
  if (S.director) {
    S.director.sync(status, { snap: S.snapNext, snapFresh: S.firstSync || S.snapNext, reduced });
    for (const [id, p] of S.director.people) {
      const st = status.get(id);
      const napping = p.act === 'nap' && !p.walking;
      S.overlay.set(id, {
        state: st.state,
        task: st.state === 'working' && !p.walking ? st.task : null,
        bubble: st.state === 'chatting' && !st.listening && st.detail ? st.detail : null,
        mark: st.state === 'blocked' ? '!' : st.state === 'done' ? '✓' : napping ? 'z' : null,
      });
    }
    for (const [id] of S.director.machines) {
      const st = status.get(id);
      S.overlay.set(id, { state: st.state, task: null, bubble: null, mark: st.state === 'blocked' ? '!' : st.state === 'done' ? '✓' : null });
    }
  }
  S.snapNext = false; S.firstSync = false;

  const row = id => ({ def: defOf(id), st: status.get(id), kind: kindOf(id), meta: metaFor(id, status.get(id)) });
  S.ui.renderRows(S.ui.el.roster, S.present.map(row), S.selected);
  S.ui.renderRows(S.ui.el.machines, [...S.machineIds].map(row), S.selected);

  const upto = ds.events.filter(e => e.t <= t && e.t >= ds.t0 - 60000);
  const note = S.mode === 'live' ? 'newest first' : `up to ${fmtClock(t)}`;
  S.ui.renderFeed(upto, defOf, note, S.mode === 'live' ? 'No activity in the last 24 hours.' : 'Nothing has happened yet at this point in the recording.');

  if (S.selected && status.has(S.selected)) {
    const id = S.selected, mine = (ds.byAgent.get(id) || []).filter(e => e.t <= t);
    const others = ds.events.filter(e => e.talking_to === id && e.t <= t);
    const evs = [...mine, ...others].sort((a, b) => a.t - b.t);
    const sh = shiftOf(id);
    S.ui.renderCard({ def: defOf(id), st: status.get(id), kind: kindOf(id), meta: metaFor(id, status.get(id)), events: evs, defOf,
      shift: sh ? sh.description : null, upto: S.mode === 'live' ? '' : fmtClock(t) });
  } else S.ui.renderCard(null);

  // banner
  const n24 = shiftsInLast24h(S.live.events, nowMs());
  if (S.mode === 'live') {
    if (S.live.error && !S.live.events.length && !S.last) S.ui.setBanner('error', 'Live: the activity log could not be reached. Retrying every minute.');
    else if (n24 > 0) S.ui.setBanner('live', `Live: ${n24} shift${n24 === 1 ? '' : 's'} in the last 24 h`);
    else {
      // the honest quiet state: say that nothing ran, why, and when the last real shift was
      const anyEnabled = (S.office.schedule.shifts || []).some(s => s.enabled !== false);
      let text = 'No shifts in the last 24 h' + (anyEnabled ? '' : ' — scheduled tasks are not enabled');
      text += S.last ? `; last real shift: ${fmtDayClock(S.last.t)} (${fmtAgo(nowMs() - S.last.t)}).` : '; no shift has been logged yet.';
      S.ui.setBanner('quiet', text, S.last ? { what: 'replay-last', label: `Replay the last real day (${S.last.day})` } : null);
    }
  } else if (S.rec.day) S.ui.setBanner('replay', `Replaying the real log of ${S.rec.day}: every line was written by the agents' own shifts that day.`, { what: 'live', label: 'Back to now' });
  else S.ui.setBanner('replay', `Replay: ${S.rec.title}${S.rec.reconstructed ? ' (reconstructed, times approximate)' : ''}`, { what: 'live', label: 'Back to now' });

  const label = S.mode === 'live' ? fmtClock(t) + ' now' : `${fmtClock(t, ds.t1 - ds.t0 > 20 * 3600e3)}${S.playing ? '' : ' (paused)'}`;
  S.ui.setTime({ t0: ds.t0, t1: ds.t1, t, label, note: S.mode === 'live' ? 'last 24 hours' : (S.rec.note || '') });
  if (now - S.lastLanes > (S.mode === 'live' ? 60000 : 1e9) || S.lastLanes === 0) { lanes(); S.lastLanes = now; }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - S.prev) / 1000); S.prev = now;
  const reduced = reducedMQ.matches;
  // advance the clock
  if (S.mode === 'live') { S.simT = nowMs(); S.ds.t1 = S.simT; S.ds.t0 = S.simT - 24 * 3600e3; }
  else if (S.playing) {
    if (S.holdUntil) { if (now > S.holdUntil) { S.holdUntil = 0; S.simT = S.ds.t0; S.snapNext = true; S.lastDerive = 0; } }
    else {
      S.simT += dt * 1000 * S.speed;
      if (S.simT >= S.ds.t1) { S.simT = S.ds.t1; S.holdUntil = now + 4000; }
    }
  }
  if (now - S.lastDerive > 250) { S.lastDerive = now; refreshViews(now); }
  else if (S.mode === 'replay') S.ui.el.head.style.left = `calc(${(Math.min(1, (S.simT - S.ds.t0) / (S.ds.t1 - S.ds.t0)) * 100).toFixed(2)}% - 1px)`;

  if (!S.world) return;
  const t = now / 1000;
  const fast = S.mode === 'replay' && S.playing ? (S.speed >= 60 ? 2.6 : S.speed >= 10 ? 1.7 : 1) : 1;
  S.director.update(dt, t, { reduced, fast });
  const sel = S.selected ? (S.director.people.get(S.selected) || S.director.machines.get(S.selected)) : null;
  S.world.focus(sel ? sel.pos : null, dt);
  S.world.tick(dt, !reduced && !params.still && !sel);
  if (S.selected) {
    const p = S.director.people.get(S.selected) || S.director.machines.get(S.selected);
    if (p) { S.ring.visible = true; S.ring.position.set(p.pos.x, p.root && S.director.machines.has(S.selected) ? 0.1 : 0.05, p.pos.z); S.ring.scale.setScalar(S.director.machines.has(S.selected) ? 1.25 : 1); }
  } else S.ring.visible = false;
  S.world.renderer.render(S.world.scene, S.world.camera);
  const items = [];
  for (const p of S.director.people.values()) items.push(p);
  for (const m of S.director.machines.values()) items.push(m);
  S.overlay.frame(items, window.innerWidth, window.innerHeight);
}
