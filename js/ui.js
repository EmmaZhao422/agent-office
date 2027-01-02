// ui.js - the panels around the office: team list, activity feed, agent card, timeline.
import { fmtClock, fmtAgo, clip } from './data.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => (typeof u === 'string' && /^https:\/\//.test(u)) ? u : null;
// Replace an element's content without losing the keyboard user's place: the lists are rebuilt often
// (every quarter second during a fast replay), and plain innerHTML would drop focus each time.
function swap(el, html) {
  const a = document.activeElement;
  let sel = null;
  if (a && a !== el && el.contains(a)) {
    if (a.dataset.id) sel = `[data-id="${CSS.escape(a.dataset.id)}"]`;
    else if (a.classList.contains('close')) sel = '.close';
    else if (a.getAttribute('href')) sel = `a[href="${CSS.escape(a.getAttribute('href'))}"]`;
  }
  el.innerHTML = html;
  if (sel) { const n = el.querySelector(sel); if (n) n.focus({ preventScroll: true }); }
}

export const STATE_WORD = { working: 'working', chatting: 'talking', resting: 'resting', blocked: 'blocked', done: 'done' };
const VERB_WORD = { start: 'started', step: 'progress', say: 'said', done: 'finished', blocked: 'blocked', note: 'note' };

export class UI {
  constructor(office, h) {
    this.office = office; this.h = h;
    this.sig = { roster: '', machines: '', feed: '', card: '' };
    this.el = { roster: $('#roster'), machines: $('#machines'), feed: $('#feed'), card: $('#card'), banner: $('#banner'),
      bannerText: $('#banner-text'), bannerAct: $('#banner-act'), rec: $('#rec'), play: $('#play'), clock: $('#clock'), lanes: $('#lanes'), head: $('#playhead'),
      scrub: $('#scrub'), t0: $('#t0'), t1: $('#t1'), tnote: $('#t-note'), feedNote: $('#feed-note') };
    const pick = e => { const b = e.target.closest('[data-id]'); if (b) h.onPick(b.dataset.id); };
    this.el.roster.addEventListener('click', pick); this.el.machines.addEventListener('click', pick);
    $('#mode-live').addEventListener('click', () => h.onMode('live'));
    $('#mode-replay').addEventListener('click', () => h.onMode('replay'));
    this.el.rec.addEventListener('change', () => h.onRec(this.el.rec.value));
    this.el.play.addEventListener('click', () => h.onPlay());
    for (const b of document.querySelectorAll('#speeds button')) b.addEventListener('click', () => h.onSpeed(Number(b.dataset.speed)));
    this.el.scrub.addEventListener('input', () => h.onScrub(this.el.scrub.value / 1000));
    $('#about-btn').addEventListener('click', () => $('#about').showModal());
    this.el.bannerAct.addEventListener('click', () => h.onBannerAct(this.el.bannerAct.dataset.what));
    $('#lnk-agents').href = `https://github.com/${office.repo}/tree/main/agents`;
    document.body.dataset.tab = 'team';
    for (const b of document.querySelectorAll('#tabs button')) b.addEventListener('click', () => {
      document.body.dataset.tab = b.dataset.tab;
      for (const x of document.querySelectorAll('#tabs button')) x.setAttribute('aria-pressed', String(x === b));
      h.onLayout();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !this.el.card.hidden) h.onPick(null); });
  }

  // action: { what, label } adds one button next to the banner text (replay the last real day / back to now)
  setBanner(mode, text, action) {
    if (this.el.banner.dataset.mode !== mode) this.el.banner.dataset.mode = mode;
    if (this.el.bannerText.textContent !== text) this.el.bannerText.textContent = text;
    const b = this.el.bannerAct;
    if (!action) { if (!b.hidden) b.hidden = true; return; }
    if (b.hidden) b.hidden = false;
    if (b.dataset.what !== action.what) b.dataset.what = action.what;
    if (b.textContent !== action.label) b.textContent = action.label;
  }

  // items: [{ def, st, kind, meta }]
  renderRows(target, items, selected) {
    const html = items.map(({ def, st, kind, meta }) => {
      const line2 = st.state === 'resting' ? def.title : (st.task || def.title);
      return `<li><button class="row" type="button" data-id="${esc(def.id)}" data-kind="${kind}" data-state="${st.state}" ${selected === def.id ? 'aria-current="true"' : ''}>
        <span class="face" aria-hidden="true" style="--agent:${esc(def.color)}">${kind === 'machine' ? 'CI' : esc((def.name || '?')[0].toUpperCase())}</span>
        <span><span class="l1"><span class="nm">${esc(def.name)}</span><span class="sr">, </span><span class="st">${STATE_WORD[st.state]}</span><span class="sr">. </span></span>
        <span class="l2">${esc(clip(line2, 60))}</span><span class="sr">. </span><span class="l3">${esc(meta || '')}</span></span></button></li>`;
    }).join('');
    const key = target === this.el.roster ? 'roster' : 'machines';
    if (html !== this.sig[key]) { this.sig[key] = html; swap(target, html); }
  }

  feedItem(e, defOf, withDay) {
    const d = defOf(e.agent);
    const to = e.talking_to ? ` to ${esc(defOf(e.talking_to).name)}` : '';
    const verb = e.event || (e.state === 'chatting' ? 'say' : e.state === 'working' ? 'step' : e.state);
    const url = safeUrl(e.artifact_url);
    const src = e.source && e.source !== 'shift' ? `<span class="src">${esc(e.source)}</span>` : '';
    const main = verb === 'say'
      ? `<span class="txt"><q>${esc(e.detail || '')}</q></span>`
      : `<span class="txt">${esc(verb === 'step' ? (e.detail || e.task) : e.task)}</span>${verb !== 'step' && e.detail ? `<span class="det">${esc(e.detail)}</span>` : ''}`;
    return `<li data-state="${esc(e.state)}"><time datetime="${esc(e.ts)}" title="${esc(e.ts)}">${fmtClock(e.t, withDay).replace(', ', '<br>')}</time><div>
      <span class="who" style="--agent:${esc(d.color)}"><i></i>${esc(d.name)}</span> <span class="verb">${VERB_WORD[verb] || esc(verb)}${to}</span>${src}
      ${main}${url ? `<a href="${esc(url)}" target="_blank" rel="noopener" aria-label="open result: ${esc(d.name)}, ${esc(clip(e.task || '', 50))} (new tab)">open result</a>` : ''}</div></li>`;
  }

  renderFeed(events, defOf, note, emptyText) {
    const last = events.slice(-60).reverse();
    const sig = last.length + '|' + (last[0] ? last[0].ts + last[0].agent : '') + '|' + note + '|' + (events[0] ? events[0].ts : '');
    if (sig === this.sig.feed) return;
    this.sig.feed = sig;
    this.el.feedNote.textContent = note || '';
    const span = last.length ? last[0].t - last[last.length - 1].t : 0;
    swap(this.el.feed, last.length ? last.map(e => this.feedItem(e, defOf, span > 20 * 3600e3)).join('')
      : `<li><span class="empty">${esc(emptyText || 'Nothing logged yet.')}</span></li>`);
  }

  renderCard(c) {
    const el = this.el.card;
    if (!c) {
      if (!el.hidden) {
        const had = el.contains(document.activeElement), id = this.cardId;
        el.hidden = true; el.innerHTML = ''; this.sig.card = ''; this.cardId = null;
        // closing by keyboard: put focus back on the row that opened the card
        if (had && id) { const row = document.querySelector(`.rows [data-id="${CSS.escape(id)}"]`); if (row) row.focus({ preventScroll: true }); }
      }
      return;
    }
    const { def, st, kind, meta, events, defOf, shift } = c;
    const kinds = { shift: 'Scheduled shift agent', 'on-call': 'On-call agent', machine: 'Machine (GitHub Actions job)', guest: 'Visiting Claude session' };
    const nowLine = st.state === 'resting' ? (st.hasEvents ? 'Resting between shifts' : 'No activity in this log yet')
      : st.state === 'chatting' ? (st.listening ? `Listening to ${esc(defOf(st.talkingTo).name)}` : `Leaving a note${st.talkingTo ? ' for ' + esc(defOf(st.talkingTo).name) : ''}`)
      : esc(st.task || '');
    const rules = (def.rules || []).slice(0, 6).map(r => `<li>${esc(r)}</li>`).join('');
    const links = [];
    if (kind === 'shift' || kind === 'on-call') links.push(`<a href="./agents/#${esc(def.id)}">Full profile: what it does and its rules</a>`);
    if (def.file) links.push(`<a href="https://github.com/${esc(this.office.repo)}/blob/main/${esc(def.file)}" target="_blank" rel="noopener">Agent file</a>`);
    if (kind !== 'guest') links.push(`<a href="https://github.com/${esc(this.office.repo)}/tree/main/activity/agents/${esc(def.id)}" target="_blank" rel="noopener">Raw log</a>`);
    if (def.repo) links.push(`<a href="https://github.com/${esc(def.repo)}/actions" target="_blank" rel="noopener">Workflow runs</a>`);
    const seen = new Set();
    for (const e of events.slice().reverse()) { const u = safeUrl(e.artifact_url); if (u && !seen.has(u) && seen.size < 3) { seen.add(u); links.push(`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(clip(u.replace(/^https:\/\/(www\.)?github\.com\//, ''), 38))}</a>`); } }
    const html = `
      <button class="close" type="button" aria-label="Close">×</button>
      <div class="card-head" data-state="${st.state}"><span class="face" aria-hidden="true" style="--agent:${esc(def.color)}">${kind === 'machine' ? 'CI' : esc((def.name || '?')[0].toUpperCase())}</span>
        <div><h2 tabindex="-1">${esc(def.name)}</h2><p>${esc(def.title || '')}</p></div></div>
      <div class="card-body">
        <div class="now" data-state="${st.state}"><b>${STATE_WORD[st.state]}</b> ${nowLine}
          ${st.detail && st.state !== 'resting' ? `<p>${esc(st.detail)}</p>` : ''}<p>${esc(meta || '')}</p></div>
        <p style="margin-top:8px"><span class="kind">${kinds[kind] || kind}</span></p>
        <h3>What it does for Emma</h3><p>${esc(def.helps || def.mission || '')}</p>
        ${def.unit ? `<h3>One shift</h3><p>${esc(def.unit)}${shift ? `. ${esc(shift)}` : ''}</p>` : ''}
        ${rules ? `<h3>Rules it never breaks</h3><ul>${rules}</ul>` : ''}
        <h3>Last ${Math.min(10, events.length) || ''} events${c.upto ? ' up to ' + c.upto : ''}</h3>
        <ol class="feed">${events.length ? events.slice(-10).reverse().map(e => this.feedItem(e, defOf, true)).join('') : '<li><span class="empty">Nothing logged in this window.</span></li>'}</ol>
        ${links.length ? `<h3>Links</h3><p class="links">${links.join('')}</p>` : ''}
      </div>`;
    if (html === this.sig.card) return;
    const keep = el.querySelector('.card-body')?.scrollTop || 0;
    const fresh = this.cardId !== def.id, fromList = fresh && document.activeElement && document.activeElement.closest && document.activeElement.closest('.rows');
    this.sig.card = html; swap(el, html); el.hidden = false; this.cardId = def.id;
    el.setAttribute('aria-label', `${def.name}: details`);
    const body = el.querySelector('.card-body'); if (body) body.scrollTop = keep;
    el.querySelector('.close').addEventListener('click', () => this.h.onPick(null));
    // opened from the team list with the keyboard: move into the card, so the next Tab reads it
    if (fromList) el.querySelector('h2').focus({ preventScroll: true });
  }

  setControls({ mode, recs, recId, playing, speed, liveOk }) {
    $('#mode-live').setAttribute('aria-pressed', String(mode === 'live'));
    $('#mode-replay').setAttribute('aria-pressed', String(mode === 'replay'));
    const opts = recs.map(r => `<option value="${esc(r.id)}"${r.id === recId ? ' selected' : ''}${r.disabled ? ' disabled' : ''}>${esc(r.title)}</option>`).join('');
    if (this.sig.rec !== opts) { this.sig.rec = opts; this.el.rec.innerHTML = opts; }
    this.el.rec.disabled = mode === 'live'; this.el.rec.parentElement.style.opacity = mode === 'live' ? .5 : 1;
    this.el.play.disabled = mode === 'live'; this.el.play.style.opacity = mode === 'live' ? .35 : 1;
    this.el.play.textContent = playing ? '❚❚' : '▶'; this.el.play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    for (const b of document.querySelectorAll('#speeds button')) { b.setAttribute('aria-pressed', String(mode === 'replay' && Number(b.dataset.speed) === speed)); b.disabled = mode === 'live'; }
  }

  setTime({ t0, t1, t, label, note }) {
    const f = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 1;
    this.el.head.style.left = `calc(${(f * 100).toFixed(2)}% - 1px)`;
    if (document.activeElement !== this.el.scrub || !this.dragging) this.el.scrub.value = String(Math.round(f * 1000));
    if (this.el.clock.textContent !== label) { this.el.clock.textContent = label; this.el.scrub.setAttribute('aria-valuetext', label); }
    const long = t1 - t0 > 20 * 3600e3;
    const a = fmtClock(t0, long), b = fmtClock(t1, long);
    if (this.el.t0.textContent !== a) this.el.t0.textContent = a;
    if (this.el.t1.textContent !== b) this.el.t1.textContent = b;
    if (this.el.tnote.textContent !== (note || '')) this.el.tnote.textContent = note || '';
  }

  // lanes: [{ color, segs: [{ a, b, state }] }]  (a, b in 0..1), ticks: [fraction]
  drawLanes(lanes) {
    const cv = this.el.lanes, r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(50, Math.round(r.width * dpr)), H = Math.max(20, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
    const css = getComputedStyle(document.documentElement);
    const col = { working: css.getPropertyValue('--working').trim(), chatting: css.getPropertyValue('--chatting').trim(),
      blocked: css.getPropertyValue('--blocked').trim(), done: css.getPropertyValue('--done').trim() };
    const n = Math.max(1, lanes.length), lh = H / n;
    lanes.forEach((ln, i) => {
      const y = Math.round(i * lh), h = Math.max(1, Math.round(lh) - Math.round(dpr));
      g.globalAlpha = 0.16; g.fillStyle = ln.color; g.fillRect(0, y, W, h); g.globalAlpha = 1;
      for (const s of ln.segs) {
        if (s.state === 'resting') continue;
        g.fillStyle = col[s.state] || ln.color;
        const x0 = Math.floor(s.a * W), x1 = Math.max(x0 + Math.ceil(1.5 * dpr), Math.ceil(s.b * W));
        g.fillRect(x0, y, x1 - x0, h);
      }
    });
  }
}
