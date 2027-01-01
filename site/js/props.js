// props.js - small touches of life that are decoration only and never claim to be activity:
//   - what is drawn on a monitor while its agent is on shift (a fixed picture per kind of work),
//   - a sticker on the back of each agent's monitor (so desks seen from behind can be told apart),
//   - the office cat.
// Original drawings and shapes, made here from canvas strokes and primitives. No external artwork.
import * as THREE from 'three';

const INK = '#12312b', PAPER = '#eafff9', DIM = 'rgba(18,49,43,.32)';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true;
  return t;
}
const line = (g, x, y, w, h = 5) => { g.fillRect(x, y, w, h); };

// The picture for one kind of work. It is the same every shift: it hints at the job, it is not the agent's screen.
const SCREENS = {
  scout(g, col) {            // a checklist of postings
    for (let i = 0; i < 5; i++) {
      const y = 16 + i * 19;
      g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(16, y, 12, 12);
      if (i < 3) { g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.moveTo(18, y + 6); g.lineTo(22, y + 11); g.lineTo(30, y - 1); g.stroke(); }
      g.fillStyle = i < 3 ? INK : DIM; line(g, 40, y + 3, 80 + (i * 37) % 60);
      g.fillStyle = col; line(g, 172, y + 3, 22);
    }
  },
  radar(g, col) {            // an event stream with one spike
    g.strokeStyle = DIM; g.lineWidth = 2;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(14, 24 + i * 24); g.lineTo(198, 24 + i * 24); g.stroke(); }
    const pts = [[14, 92], [40, 86], [64, 90], [88, 78], [108, 84], [128, 34], [148, 70], [172, 62], [198, 66]];
    g.strokeStyle = col; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(128, 34, 7, 0, 7); g.fill();
    g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(128, 34, 14, 0, 7); g.stroke();
  },
  atlas(g, col) {            // a grid of routes: most fine, some gated
    for (let r = 0; r < 5; r++) for (let c = 0; c < 10; c++) {
      const k = (r * 10 + c) * 7 % 11;
      g.fillStyle = k < 7 ? col : k < 9 ? '#d9a21b' : DIM;
      g.fillRect(16 + c * 18.5, 14 + r * 20, 13, 13);
    }
  },
  checker(g, col) {          // claims marked ✓, ✗, ?
    const marks = ['✓', '✓', '✗', '?', '✓'];
    g.font = '700 19px system-ui, sans-serif'; g.textBaseline = 'middle';
    marks.forEach((m, i) => {
      const y = 22 + i * 19;
      g.fillStyle = m === '✓' ? '#1f8a54' : m === '✗' ? col : '#a36b00'; g.fillText(m, 16, y);
      g.fillStyle = INK; line(g, 44, y - 3, 96 + (i * 29) % 50); g.fillStyle = DIM; line(g, 44 + 104 + (i * 29) % 50, y - 3, 24);
    });
  },
  librarian(g, col) {        // a tidy page with a bookmark
    g.fillStyle = '#ffffff'; g.fillRect(34, 8, 144, 110);
    g.fillStyle = col; g.fillRect(150, 8, 14, 34); g.beginPath(); g.moveTo(150, 42); g.lineTo(157, 34); g.lineTo(164, 42); g.fillStyle = '#ffffff'; g.fill();
    g.fillStyle = INK; line(g, 46, 22, 70, 8);
    g.fillStyle = DIM; for (let i = 0; i < 6; i++) line(g, 46, 44 + i * 12, 118 - (i % 3) * 18, 4);
  },
  scribe(g, col) {           // a draft with a cursor
    g.fillStyle = INK; for (let i = 0; i < 4; i++) line(g, 18, 20 + i * 17, 176 - (i * 23) % 40, 6);
    line(g, 18, 88, 92, 6);
    g.fillStyle = col; g.fillRect(116, 82, 6, 18);
    g.fillStyle = DIM; line(g, 18, 108, 60, 4);
  },
  chief(g, col) {            // three columns of cards
    const cols = [3, 2, 4];
    cols.forEach((n, c) => {
      g.fillStyle = INK; line(g, 16 + c * 64, 14, 48, 5);
      for (let i = 0; i < n; i++) { g.fillStyle = [col, '#d9a21b', '#1f8a54', DIM][(c + i) % 4]; g.fillRect(16 + c * 64, 28 + i * 22, 48, 16); }
    });
  },
  bridge(g, col) {           // two shores joined by a bridge
    g.fillStyle = INK; g.fillRect(12, 74, 44, 38); g.fillRect(156, 74, 44, 38);
    g.strokeStyle = col; g.lineWidth = 6; g.beginPath(); g.moveTo(40, 74); g.quadraticCurveTo(106, 8, 172, 74); g.stroke();
    g.lineWidth = 3; for (let x = 60; x <= 152; x += 23) { const u = (x - 40) / 132, y = 74 - 132 * u * (1 - u); g.beginPath(); g.moveTo(x, y); g.lineTo(x, 74); g.stroke(); }
    g.fillStyle = col; line(g, 40, 72, 132, 6);
    g.fillStyle = DIM; for (let i = 0; i < 3; i++) line(g, 64 + i * 10, 88 + i * 10, 84 - i * 20, 4);
  },
  guest(g, col) {            // plain lines of code
    for (let i = 0; i < 7; i++) { g.fillStyle = i % 3 === 0 ? col : INK; line(g, 16 + (i % 3) * 14, 16 + i * 14, 70 + (i * 41) % 90, 5); }
  },
};

const STICKERS = {
  scout(g) { g.lineWidth = 9; g.beginPath(); g.arc(56, 56, 22, 0, 7); g.stroke(); g.beginPath(); g.moveTo(73, 73); g.lineTo(98, 98); g.stroke(); },
  radar(g) { g.lineWidth = 8; for (const r of [14, 30, 46]) { g.beginPath(); g.arc(40, 92, r, -Math.PI / 2, 0); g.stroke(); } g.beginPath(); g.arc(40, 92, 6, 0, 7); g.fill(); },
  atlas(g) { g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 36, 0, 7); g.stroke(); g.beginPath(); g.ellipse(64, 64, 15, 36, 0, 0, 7); g.stroke(); g.beginPath(); g.moveTo(28, 64); g.lineTo(100, 64); g.stroke(); },
  checker(g) { g.lineWidth = 13; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(32, 66); g.lineTo(54, 88); g.lineTo(98, 38); g.stroke(); },
  librarian(g) { g.lineWidth = 8; g.lineJoin = 'round'; g.beginPath(); g.moveTo(64, 40); g.lineTo(28, 32); g.lineTo(28, 88); g.lineTo(64, 96); g.lineTo(100, 88); g.lineTo(100, 32); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(64, 40); g.lineTo(64, 96); g.stroke(); },
  scribe(g) { g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(92, 34); g.lineTo(44, 82); g.stroke(); g.beginPath(); g.moveTo(40, 86); g.lineTo(30, 98); g.lineTo(42, 92); g.closePath(); g.fill(); g.stroke(); },
  chief(g) { g.lineWidth = 8; g.lineJoin = 'round'; g.strokeRect(34, 34, 60, 68); g.fillRect(50, 26, 28, 14); g.lineWidth = 6; for (const y of [58, 74, 88]) { g.beginPath(); g.moveTo(46, y); g.lineTo(82, y); g.stroke(); } },
  bridge(g) { g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(26, 82); g.quadraticCurveTo(64, 18, 102, 82); g.stroke(); g.beginPath(); g.moveTo(22, 82); g.lineTo(106, 82); g.stroke(); g.lineWidth = 6; for (const x of [46, 64, 82]) { g.beginPath(); g.moveTo(x, 82); g.lineTo(x, x === 64 ? 54 : 62); g.stroke(); } },
};

// A lit screen for this agent (falls back to lines of code for guests and on-call agents).
export function screenTexture(id, color) {
  const c = canvas(212, 126), g = c.getContext('2d');
  g.fillStyle = PAPER; g.fillRect(0, 0, c.width, c.height);
  (SCREENS[id] || SCREENS.guest)(g, color || '#1b8f81');
  return texture(c);
}

// A round sticker for the back of the monitor, or null when this agent has none.
export function stickerTexture(id, color) {
  if (!STICKERS[id]) return null;
  const c = canvas(128, 128), g = c.getContext('2d');
  g.fillStyle = '#fffdf8'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
  g.strokeStyle = g.fillStyle = color; STICKERS[id](g);
  return texture(c);
}

// ---------------------------------------------------------------- the office cat
// Decoration: it sleeps, sits and now and then walks to another favourite place. It is not an agent,
// has no log, and stands for nothing in the data.
const CAT_SPOTS = [[-4.7, 4.55, 0.9], [-8.7, -1.75, 1.9], [1.75, 5.5, -0.4], [8.7, -1.05, -2.2], [2.9, 1.95, 0.4]];   // x, z, facing: all on open floor

export class Cat {
  constructor(scene, nav) {
    this.nav = nav;
    const fur = new THREE.MeshLambertMaterial({ color: '#e9a15b' }), pale = new THREE.MeshLambertMaterial({ color: '#fbf3e4' }),
      dark = new THREE.MeshBasicMaterial({ color: '#2a2320' });
    const root = this.root = new THREE.Group(); root.scale.setScalar(1.75); scene.add(root);   // sized for a room of big-headed people
    const rig = this.rig = new THREE.Group(); root.add(rig);
    const m = (geo, mat, parent, x, y, z, sx = 1, sy = 1, sz = 1, shadow = false) => {
      const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = shadow; parent.add(o); return o;
    };
    const ball = new THREE.SphereGeometry(0.1, 12, 9), cone = new THREE.ConeGeometry(0.05, 0.09, 4), rod = new THREE.CapsuleGeometry(0.022, 0.2, 3, 6);
    this.body = m(ball, fur, rig, 0, 0.17, 0, 1.25, 1.05, 2.1, true);
    m(ball, pale, this.body, 0, -0.035, 0.03, 0.8, 0.7, 0.75);                     // pale belly
    this.head = new THREE.Group(); this.head.position.set(0, 0.27, 0.22); rig.add(this.head);
    m(ball, fur, this.head, 0, 0, 0, 1.05, 0.95, 0.95, true);
    m(ball, pale, this.head, 0, -0.035, 0.065, 0.55, 0.42, 0.45);                   // muzzle
    for (const s of [-1, 1]) {
      const ear = m(cone, fur, this.head, s * 0.062, 0.105, -0.005); ear.rotation.z = -s * 0.25;
      this['eye' + s] = m(ball, dark, this.head, s * 0.042, 0.012, 0.086, 0.16, 0.2, 0.08);
    }
    m(ball, new THREE.MeshLambertMaterial({ color: '#e7837a' }), this.head, 0, -0.022, 0.1, 0.13, 0.09, 0.1);   // nose
    this.legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => {
      const gp = new THREE.Group(); gp.position.set(sx * 0.075, 0.13, sz * 0.13); rig.add(gp);
      m(rod, fur, gp, 0, -0.065, 0, 1.25, 0.5, 1.25); m(ball, pale, gp, 0, -0.118, 0.012, 0.36, 0.22, 0.46);
      return gp;
    });
    this.tail = new THREE.Group(); this.tail.position.set(0, 0.2, -0.2); rig.add(this.tail);
    const t1 = m(rod, fur, this.tail, 0, 0.1, 0); this.tip = new THREE.Group(); this.tip.position.set(0, 0.21, 0); this.tail.add(this.tip);
    m(rod, fur, this.tip, 0, 0.08, 0, 1, 0.7, 1); m(ball, pale, this.tip, 0, 0.17, 0, 0.3, 0.3, 0.3);
    void t1;
    this.spot = 0; this.mode = 'sleep'; this.until = 40 + Math.random() * 50; this.clock = 0;
    this.path = []; this.heading = CAT_SPOTS[0][2]; this.k = 1;   // k: 1 curled asleep, 0 upright
    this.pos = new THREE.Vector3(CAT_SPOTS[0][0], 0, CAT_SPOTS[0][1]);
  }
  update(dt, t, o) {
    const still = !!o.reduced;
    this.clock += dt;
    if (!still && this.clock > this.until) {
      this.clock = 0;
      if (this.mode === 'sleep') { this.mode = 'sit'; this.until = 5 + Math.random() * 6; }               // wakes, has a look round
      else if (this.mode === 'sit' && !this.arrived) {                                                    // sets off
        let next = this.spot; while (next === this.spot) next = Math.floor(Math.random() * CAT_SPOTS.length);
        const [x, z] = CAT_SPOTS[next];
        this.path = this.nav.path(this.pos.x, this.pos.z, x, z); this.spot = next; this.mode = 'walk'; this.until = 1e9;
      } else { this.mode = 'sleep'; this.arrived = false; this.until = 70 + Math.random() * 110; }         // settles down again
    }
    if (this.mode === 'walk') {
      let step = 0.95 * dt;
      while (step > 0 && this.path.length) {
        const [tx, tz] = this.path[0], dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
        if (d > 1e-3) this.target = Math.atan2(dx, dz);
        if (d <= step) { this.pos.x = tx; this.pos.z = tz; this.path.shift(); step -= d; }
        else { this.pos.x += dx / d * step; this.pos.z += dz / d * step; step = 0; }
      }
      if (!this.path.length) { this.mode = 'sit'; this.arrived = true; this.clock = 0; this.until = 9 + Math.random() * 14; this.target = CAT_SPOTS[this.spot][2]; }
    }
    if (this.target != null) { let dh = this.target - this.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); this.heading += dh * Math.min(1, dt * 7); }
    const asleep = this.mode === 'sleep', walking = this.mode === 'walk', sitting = this.mode === 'sit';
    this.k += ((asleep ? 1 : 0) - this.k) * Math.min(1, dt * 3);
    const k = this.k, s = sitting ? 1 - k : 0, live = still ? 0 : 1;
    this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.heading;
    // curled: low and round; sitting: front up; walking: level
    this.rig.position.y = -0.075 * k;
    this.body.scale.set(1.25 + 0.2 * k, 1.05 - 0.2 * k + Math.sin(t * 1.6) * 0.02 * live * k, 2.1 - 0.35 * k);
    this.body.rotation.x = -0.26 * s;
    this.body.position.y = 0.17 + 0.015 * s;
    this.head.position.set(0.09 * k, 0.27 - 0.1 * k + 0.045 * s, 0.22 - 0.05 * k - 0.03 * s);
    this.head.rotation.set(0.25 * k, 0.9 * k + (sitting ? Math.sin(t * 0.6) * 0.5 * live : 0), 0);
    for (const sgn of [-1, 1]) this['eye' + sgn].scale.y = asleep || (Math.sin(t * 0.9 + 1) > 0.98) ? 0.03 : 0.2;
    const gait = walking ? Math.sin(t * 11) * 0.6 * live : 0;
    this.legs.forEach((g, i) => {
      g.rotation.x = (i === 0 || i === 3 ? gait : -gait) + (i >= 2 ? -1.2 * s : 0) - 1.3 * k * (i < 2 ? 1 : -1);
      g.position.y = 0.13 - 0.05 * k - (i >= 2 ? 0.05 * s : 0);
    });
    // tail: wrapped round when asleep, up and swishing otherwise
    this.tail.rotation.set(-1.35 - 0.15 * s + (walking ? 0.5 : 0) - 0.25 * k, 0, k * 2.25 + s * 1.15 + (asleep ? 0 : Math.sin(t * (walking ? 5 : 1.7)) * 0.35 * live));
    this.tip.rotation.set(0.5 - 0.4 * k - 0.4 * s, 0, k * 1.3 + s * 0.6 + (asleep ? Math.sin(t * 0.5) * 0.08 * live : Math.sin(t * 1.7 + 1) * 0.5 * live));
  }
}
