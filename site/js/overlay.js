// overlay.js - name tags, task labels, speech bubbles and status marks, drawn as HTML over the canvas
// so the text stays crisp. Each tag follows a 3D anchor point above a head.
import * as THREE from 'three';
import { clip } from './data.js';

export class Overlay {
  constructor(root, camera, onPick) {
    this.root = root; this.camera = camera; this.onPick = onPick;
    this.tags = new Map(); this.v = new THREE.Vector3();
    this.selected = null;
  }
  ensure(id, def, kind) {
    if (this.tags.has(id)) return this.tags.get(id);
    const el = document.createElement('div');
    el.className = 'tag'; el.dataset.kind = kind; el.dataset.state = 'resting';
    el.innerHTML = `<div class="bubble" hidden></div><div class="mark" hidden></div>
      <button class="chip" type="button"><i class="dot"></i><span class="nm"></span></button><div class="task" hidden></div>`;
    el.style.setProperty('--agent', def.color || '#8b93a1');
    el.querySelector('.nm').textContent = def.short || def.name || id;
    el.querySelector('.chip').addEventListener('click', e => { e.stopPropagation(); this.onPick(id); });
    el.querySelector('.chip').setAttribute('aria-label', `Open ${def.name || id}`);
    this.root.appendChild(el);
    const t = { el, bubble: el.querySelector('.bubble'), mark: el.querySelector('.mark'), task: el.querySelector('.task'), sig: '' };
    this.tags.set(id, t);
    return t;
  }
  remove(id) { const t = this.tags.get(id); if (t) { t.el.remove(); this.tags.delete(id); } }
  // view: { state, task, bubble, mark }  (strings or null)
  set(id, view) {
    const t = this.tags.get(id); if (!t) return;
    const sig = [view.state, view.task, view.bubble, view.mark, this.selected === id].join('|');
    if (sig === t.sig) return;
    t.sig = sig;
    t.el.dataset.state = view.state;
    t.el.classList.toggle('sel', this.selected === id);
    t.task.hidden = !view.task; if (view.task) t.task.textContent = clip(view.task, 30);
    t.bubble.hidden = !view.bubble; if (view.bubble) t.bubble.textContent = clip(view.bubble, 84);
    t.mark.hidden = !view.mark; if (view.mark) { t.mark.textContent = view.mark; t.mark.dataset.m = view.mark; }
  }
  // items: [{ id, anchor: Vector3 }]
  frame(items, w, h) {
    const placed = [];
    const list = [];
    for (const it of items) {
      const t = this.tags.get(it.id); if (!t) continue;
      const v = this.v.copy(it.anchor).project(this.camera);
      if (v.z > 1 || v.z < -1) { t.el.style.display = 'none'; continue; }
      list.push({ t, id: it.id, x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, z: v.z });
    }
    // nearest first, so the people in front keep their place and the ones behind move up
    list.sort((a, b) => a.z - b.z);
    for (const it of list) {
      const t = it.t;
      if (!t.w || t.measured !== t.sig) {
        t.el.classList.remove('compact');
        t.w = t.el.offsetWidth || 60; t.hh = t.el.offsetHeight || 20; t.chipW = t.el.querySelector('.chip').offsetWidth || 50; t.measured = t.sig;
      }
      if (it.x < -20 || it.x > w + 20 || it.y < 0) { t.el.style.display = 'none'; continue; }   // owner is off screen
      // a tag that would collide first drops its task line, and only then moves up
      const canCompact = !t.task.hidden && this.selected !== it.id;
      const hitAt = (x, y, half, hh) => placed.find(p => Math.abs(p.x - x) < (p.half + half) * 0.86 && y > p.y - p.h && y - hh < p.y);
      let half = t.w / 2, hh = t.hh, compact = false;
      let x = Math.min(w - half - 6, Math.max(half + 6, it.x)), y = it.y;
      if (canCompact && hitAt(x, y, half, hh)) { compact = true; half = t.chipW / 2; hh = 22; x = Math.min(w - half - 6, Math.max(half + 6, it.x)); }
      for (let tries = 0; tries < 5; tries++) {
        const hit = hitAt(x, y, half, hh);
        if (!hit) break;
        y = hit.y - hit.h - 2;
      }
      if (t.compact !== compact) { t.compact = compact; t.el.classList.toggle('compact', compact); }
      t.hh2 = hh;
      placed.push({ x, y, half, h: hh });
      t.el.style.display = '';
      t.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      t.el.style.zIndex = String(1000 - Math.round(it.z * 900) + (this.selected === it.id ? 2000 : 0) + (t.bubble.hidden ? 0 : 1000));
    }
  }
}
