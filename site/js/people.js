// people.js - the little office people. Built from primitives only (capsules, spheres, boxes, tori);
// original designs, no external models. Each person is told where to go and what to do there
// (see director.js); this file handles walking, poses and the small animations.
import * as THREE from 'three';

const G = {
  body: new THREE.CapsuleGeometry(0.23, 0.2, 6, 14),
  head: new THREE.SphereGeometry(0.31, 20, 16),
  leg: new THREE.CapsuleGeometry(0.078, 0.14, 4, 8),
  shoe: new THREE.SphereGeometry(0.095, 10, 8),
  arm: new THREE.CapsuleGeometry(0.064, 0.17, 4, 8),
  hand: new THREE.SphereGeometry(0.072, 10, 8),
  eye: new THREE.SphereGeometry(0.04, 10, 8),
  glint: new THREE.SphereGeometry(0.013, 6, 5),
  cheek: new THREE.SphereGeometry(0.055, 8, 6),
  smile: new THREE.TorusGeometry(0.05, 0.013, 6, 12, Math.PI),
  mouthO: new THREE.SphereGeometry(0.035, 8, 6),
  hairCap: new THREE.SphereGeometry(0.328, 20, 10, 0, Math.PI * 2, 0, 1.72),
  hairBob: new THREE.SphereGeometry(0.345, 20, 12, 0, Math.PI * 2, 0, 2.15),
  bun: new THREE.SphereGeometry(0.13, 10, 8),
  dome: new THREE.SphereGeometry(0.34, 20, 10, 0, Math.PI * 2, 0, 1.42),
  brim: new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16),
  ring: new THREE.TorusGeometry(0.074, 0.014, 6, 16),
  band: new THREE.TorusGeometry(0.335, 0.026, 6, 20, Math.PI),
  cup: new THREE.CylinderGeometry(0.095, 0.095, 0.07, 14),
  roll: new THREE.TorusGeometry(0.315, 0.045, 8, 20),
  pom: new THREE.SphereGeometry(0.085, 8, 6),
  scarf: new THREE.TorusGeometry(0.19, 0.062, 8, 16),
  thin: new THREE.TorusGeometry(0.3, 0.028, 6, 20),
  strap: new THREE.TorusGeometry(0.265, 0.022, 6, 20),
  box: new THREE.BoxGeometry(1, 1, 1),
  beret: new THREE.SphereGeometry(0.3, 16, 10),
  mug: new THREE.CylinderGeometry(0.055, 0.048, 0.1, 10),
  pencil: new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6),
};
const mats = new Map();
const mat = (color) => {
  const k = String(color);
  if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color }));
  return mats.get(k);
};
const darken = (hex, f) => '#' + new THREE.Color(hex).multiplyScalar(f).getHexString();
const lighten = (hex, f) => '#' + new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), f).getHexString();

function mesh(geo, color, parent, x = 0, y = 0, z = 0, shadow = false) {
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, z);
  m.castShadow = shadow;
  parent.add(m);
  return m;
}

export class Person {
  constructor(def, scene) {
    this.def = def; this.id = def.id;
    this.root = new THREE.Group();
    this.rig = new THREE.Group(); this.root.add(this.rig);
    scene.add(this.root);
    const c = def.color, skin = def.skin || '#f1c9a5', hair = def.hair || '#3a2a1c';
    const pants = '#3d4654', shoe = '#fbf7ee';

    // legs
    this.legs = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * 0.11, 0.32, 0); this.rig.add(g);
      mesh(G.leg, pants, g, 0, -0.15, 0, true);
      const sh = mesh(G.shoe, shoe, g, 0, -0.275, 0.035); sh.scale.set(0.95, 0.6, 1.35);
      return g;
    });
    // torso
    this.torso = new THREE.Group(); this.torso.position.y = 0.62; this.rig.add(this.torso);
    const body = mesh(G.body, c, this.torso, 0, 0, 0, true); body.scale.set(1, 1, 0.9);
    this.arms = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * 0.265, 0.13, 0); this.torso.add(g);
      mesh(G.arm, c, g, 0, -0.13, 0, true);
      mesh(G.hand, skin, g, 0, -0.27, 0);
      g.userData.side = s;
      return g;
    });
    this.mug = mesh(G.mug, '#fbfaf6', this.arms[1], 0, -0.33, 0.07, false); this.mug.visible = false;
    // head
    this.head = new THREE.Group(); this.head.position.y = 1.15; this.rig.add(this.head);
    const h = mesh(G.head, skin, this.head, 0, 0, 0, true); h.scale.set(1, 0.95, 0.97);
    this.eyes = [-1, 1].map(s => {
      const e = mesh(G.eye, '#27221f', this.head, s * 0.108, 0.015, 0.277, false); e.scale.set(1, 1.15, 0.55);
      const gl = mesh(G.glint, '#ffffff', e, 0.012, 0.014, 0.03, false); gl.scale.set(1, 1, 1);
      return e;
    });
    for (const s of [-1, 1]) { const ch = mesh(G.cheek, '#f3a39a', this.head, s * 0.185, -0.075, 0.228, false); ch.scale.set(1, 0.62, 0.35); ch.rotation.y = s * 0.55; }
    this.smile = mesh(G.smile, '#7a3b34', this.head, 0, -0.085, 0.292, false); this.smile.rotation.z = Math.PI;
    this.mouthO = mesh(G.mouthO, '#7a3b34', this.head, 0, -0.105, 0.29, false); this.mouthO.scale.set(1, 1, 0.4); this.mouthO.visible = false;
    this.buildHair(def.hairStyle, hair);
    this.buildAccessory(def.accessory, c);

    // motion state
    this.pos = new THREE.Vector3(0, 0, 0); this.heading = 0; this.targetHeading = 0;
    this.pose = 'stand'; this.seatY = 0; this.act = 'idle';
    this.path = []; this.pending = null; this.spot = null; this.walking = false; this.loop = null;
    this.phase = Math.random() * 10; this.blinkAt = 1 + Math.random() * 3; this.blink = 0;
    this.speed = 1.55; this.arrivedAt = 0;
    this.anchor = new THREE.Vector3();
    this.k = { sit: 0, nap: 0, type: 0, armUp: 0, jump: 0 };  // blend weights
  }

  buildHair(style, color) {
    if (style === 'bob') {
      const m = mesh(G.hairBob, color, this.head, 0, 0.0, -0.035); m.rotation.x = -0.52; m.scale.set(1.04, 1.0, 1.04);
      const f = mesh(G.hairCap, color, this.head, 0, 0.012, 0.0); f.rotation.x = -0.32;
    } else if (style === 'bun') {
      const m = mesh(G.hairCap, color, this.head, 0, 0.012, -0.015); m.rotation.x = -0.36;
      mesh(G.bun, color, this.head, 0, 0.3, -0.13);
    } else {
      const m = mesh(G.hairCap, color, this.head, 0, 0.012, -0.012); m.rotation.x = -0.34;
    }
  }

  buildAccessory(kind, c) {
    const H = this.head, T = this.torso;
    switch (kind) {
      case 'cap': {
        const d = mesh(G.dome, c, H, 0, 0.035, 0.0); d.rotation.x = -0.16;
        const b = mesh(G.brim, darken(c, 0.78), H, 0, 0.115, 0.29); b.scale.set(1, 1, 0.95); b.rotation.x = 0.12;
        mesh(G.pom, lighten(c, 0.5), H, 0, 0.375, 0).scale.setScalar(0.35);
        break;
      }
      case 'headphones': {
        const band = mesh(G.band, '#2a3336', H, 0, 0.0, 0);
        band.scale.set(1.0, 1.02, 1);
        for (const s of [-1, 1]) {
          const cup = mesh(G.cup, '#2a3336', H, s * 0.325, -0.02, 0); cup.rotation.z = Math.PI / 2;
          const pad = mesh(G.cup, lighten(c, 0.25), H, s * 0.345, -0.02, 0); pad.rotation.z = Math.PI / 2; pad.scale.set(0.72, 1, 0.72);
        }
        break;
      }
      case 'beanie': {
        const d = mesh(G.dome, c, H, 0, 0.05, -0.01); d.rotation.x = -0.2; d.scale.set(1.02, 1.08, 1.02);
        const r = mesh(G.roll, lighten(c, 0.35), H, 0, 0.115, -0.012); r.rotation.x = Math.PI / 2 - 0.2;
        mesh(G.pom, '#fbfaf6', H, 0, 0.44, -0.08);
        break;
      }
      case 'glasses': {
        for (const s of [-1, 1]) mesh(G.ring, '#2a3336', H, s * 0.108, 0.018, 0.292, false);
        const br = mesh(G.box, '#2a3336', H, 0, 0.022, 0.3, false); br.scale.set(0.07, 0.014, 0.014);
        for (const s of [-1, 1]) { const arm = mesh(G.box, '#2a3336', H, s * 0.25, 0.02, 0.2, false); arm.scale.set(0.014, 0.014, 0.2); arm.rotation.y = s * 0.5; }
        break;
      }
      case 'bun': {
        const p = mesh(G.pencil, '#f2b134', H, 0.02, 0.31, -0.13, false); p.rotation.z = 1.2; p.rotation.y = 0.3;
        // cardigan collar
        const col = mesh(G.scarf, lighten(c, 0.45), T, 0, 0.3, 0.02, false); col.rotation.x = Math.PI / 2; col.scale.set(0.95, 0.95, 0.5);
        break;
      }
      case 'beret': {
        const b = mesh(G.beret, '#3b3a5c', H, 0.05, 0.27, -0.01); b.scale.set(1.12, 0.36, 1.12); b.rotation.z = -0.24;
        const s = mesh(G.pencil, '#3b3a5c', H, 0.0, 0.37, -0.01, false); s.scale.set(1.4, 0.18, 1.4);
        break;
      }
      case 'tie': {
        for (const s of [-1, 1]) { const col = mesh(G.box, '#fbfaf6', T, s * 0.07, 0.275, 0.17, false); col.scale.set(0.12, 0.06, 0.08); col.rotation.z = s * 0.5; col.rotation.y = s * 0.3; }
        const k = mesh(G.box, '#d5573b', T, 0, 0.235, 0.205, false); k.scale.set(0.06, 0.05, 0.03);
        const t = mesh(G.box, '#d5573b', T, 0, 0.11, 0.212, false); t.scale.set(0.075, 0.22, 0.02);
        break;
      }
      case 'scarf': {
        const s = mesh(G.scarf, '#f6e7c8', T, 0, 0.31, 0.0); s.rotation.x = Math.PI / 2;
        const tail = mesh(G.box, '#f6e7c8', T, 0.1, 0.13, 0.2, false); tail.scale.set(0.1, 0.3, 0.04); tail.rotation.z = -0.12;
        break;
      }
      case 'headband': {
        const b = mesh(G.thin, '#fbfaf6', H, 0, 0.1, -0.005, false); b.rotation.x = Math.PI / 2 - 0.12; b.scale.set(1.02, 1.02, 1.6);
        break;
      }
      case 'bag': {
        const s = mesh(G.strap, '#6b4a2b', T, 0, 0.02, 0, false); s.rotation.set(Math.PI / 2, 0.72, 0); s.scale.set(1, 0.92, 1);
        const b = mesh(G.box, '#8a6240', T, 0.26, -0.16, 0.06); b.scale.set(0.14, 0.2, 0.26);
        break;
      }
      case 'lanyard': {
        const s = mesh(G.thin, '#e5484d', T, 0, 0.24, 0.03, false); s.rotation.x = Math.PI / 2 - 0.5; s.scale.set(0.62, 0.62, 0.5);
        const b = mesh(G.box, '#fbfaf6', T, 0, 0.06, 0.212, false); b.scale.set(0.11, 0.14, 0.015);
        break;
      }
    }
  }

  dispose(scene) {
    scene.remove(this.root);
    if (this.spot && this.spot.used === this.id) this.spot.used = null;
  }

  // ---- placement ---------------------------------------------------------
  release() { if (this.spot && this.spot.used === this.id) this.spot.used = null; this.spot = null; }

  teleport(spot, act) {
    this.release();
    this.spot = spot; if (spot) spot.used = this.id;
    this.path = []; this.loop = null; this.walking = false; this.pending = null;
    this.pos.set(spot.x, 0, spot.z);
    this.heading = this.targetHeading = spot.face || 0;
    this.pose = spot.pose || 'stand'; this.seatY = spot.seatY || 0; this.act = act || 'idle';
    this.k.sit = this.pose === 'sit' ? 1 : 0; this.k.nap = this.pose === 'nap' ? 1 : 0;
    this.arrivedAt = performance.now();
  }

  // Walk to a spot (through its approach point) and start `act` on arrival.
  goTo(spot, act, nav) {
    const from = this.spot;
    this.release();
    const pts = [];
    let sx = this.pos.x, sz = this.pos.z;
    if (from && from.approach && this.pose !== 'stand' || (from && from.approach && !this.walking)) {
      pts.push(from.approach); sx = from.approach[0]; sz = from.approach[1];
    }
    const goal = spot.approach || [spot.x, spot.z];
    for (const p of nav.path(sx, sz, goal[0], goal[1])) pts.push(p);
    if (spot.approach) pts.push([spot.x, spot.z]);
    this.spot = spot; spot.used = this.id;
    this.path = pts; this.loop = null; this.walking = true;
    this.pending = { pose: spot.pose || 'stand', seatY: spot.seatY || 0, act: act || 'idle', face: spot.face || 0 };
    this.pose = 'stand'; this.act = 'walk';
  }

  // Pace back and forth between points (blocked).
  paceBetween(points, nav) {
    const from = this.spot; this.release();
    const pts = [];
    if (from && from.approach) pts.push(from.approach);
    const s = pts.length ? pts[0] : [this.pos.x, this.pos.z];
    for (const p of nav.path(s[0], s[1], points[0][0], points[0][1])) pts.push(p);
    this.path = pts; this.loop = points.map(p => p.slice()); this.loopI = 0;
    this.walking = true; this.pending = null; this.pose = 'stand'; this.act = 'pace';
  }

  // ---- per-frame -----------------------------------------------------------
  update(dt, t, o) {
    const reduced = o.reduced, fast = o.fast || 1;
    // walking
    if (this.walking) {
      if (reduced && this.pending && this.spot) { this.teleport(this.spot, this.pending.act); }
      else {
        let step = this.speed * fast * dt * (this.act === 'pace' ? 0.62 : 1);
        while (step > 0 && this.path.length) {
          const [tx, tz] = this.path[0];
          const dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz);
          if (d > 1e-3) this.targetHeading = Math.atan2(dx, dz);
          if (d <= step) { this.pos.x = tx; this.pos.z = tz; this.path.shift(); step -= d; }
          else { this.pos.x += dx / d * step; this.pos.z += dz / d * step; step = 0; }
        }
        if (!this.path.length) {
          if (this.loop) { this.loopI = (this.loopI + 1) % this.loop.length; this.path = [this.loop[this.loopI]]; }
          else {
            this.walking = false;
            if (this.pending) {
              this.pose = this.pending.pose; this.seatY = this.pending.seatY; this.act = this.pending.act;
              this.targetHeading = this.pending.face; this.pending = null; this.arrivedAt = performance.now();
            } else this.act = 'idle';
          }
        }
      }
    }
    // heading
    let dh = this.targetHeading - this.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    this.heading += dh * Math.min(1, dt * (this.walking ? 9 : 6));
    this.root.position.set(this.pos.x, 0, this.pos.z);
    this.root.rotation.y = this.heading;

    // blend weights
    const ease = (cur, to, rate) => cur + (to - cur) * Math.min(1, dt * rate);
    const k = this.k;
    k.sit = ease(k.sit, this.pose === 'sit' ? 1 : 0, 9);
    k.nap = ease(k.nap, this.pose === 'nap' ? 1 : 0, 6);
    const p = t * 1 + this.phase;
    const still = reduced ? 0 : 1;
    const walk = this.walking ? 1 : 0;
    const wp = t * (this.act === 'pace' ? 7.2 : 10.5) * (fast > 1 ? 1.25 : 1) + this.phase;

    // rig height / lean
    let y = k.sit * this.seatY + k.nap * (this.seatY + 0.02);
    let lean = -0.78 * k.nap;
    let jump = 0;
    if (this.act === 'celebrate' && still) jump = Math.abs(Math.sin(t * 6.5 + this.phase)) * 0.3;
    if (walk && still) y += Math.abs(Math.sin(wp)) * 0.035;
    this.rig.position.y = y + jump;
    this.rig.rotation.x = lean + (walk ? 0.06 : 0);
    this.rig.rotation.z = this.act === 'stretch' && still ? Math.sin(t * 0.9 + this.phase) * 0.16 : 0;

    // legs
    const legBase = -1.28 * k.sit - 1.05 * k.nap;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      let a = legBase;
      if (walk && still) a += Math.sin(wp + (i ? Math.PI : 0)) * 0.72;
      else if (k.sit > 0.5 && still) a += Math.sin(p * 1.3 + i * 1.7) * 0.07;        // dangling feet
      if (this.act === 'celebrate') a += s * 0.0;
      this.legs[i].rotation.x = a;
      this.legs[i].rotation.z = k.nap * s * 0.18;
    }
    // arms
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, A = this.arms[i];
      let rx = 0, rz = s * 0.1;
      switch (this.act) {
        case 'walk': case 'pace': rx = Math.sin(wp + (i ? 0 : Math.PI)) * 0.55 * still; if (this.act === 'pace') { rx *= 0.4; rz = s * 0.05; } break;
        case 'type': rx = -1.12 + Math.sin(t * 13 + i * 2.1 + this.phase) * 0.09 * still; rz = -s * 0.16; break;
        case 'sip': case 'lounge':
          if (i === 1) { const u = (t * 0.22 + this.phase * 0.13) % 1; const up = still ? Math.max(0, Math.sin(Math.min(1, u * 3.2) * Math.PI)) : 0; rx = -0.75 - up * 1.25; rz = -0.1 - up * 0.35; }
          else rx = this.pose === 'sit' ? -0.5 : 0;
          break;
        case 'stretch': rx = 0; rz = s * (2.55 + Math.sin(t * 0.9 + this.phase) * 0.12 * still); break;
        case 'browse': if (i === 1) { rx = -2.3 + Math.sin(t * 0.7 + this.phase) * 0.25 * still; rz = -0.1; } break;
        case 'gaze': rx = 0.25; rz = s * 0.02; break;
        case 'talk': rx = -0.75 - Math.max(0, Math.sin(t * 3.1 + i * 2.4 + this.phase)) * 0.75 * still; rz = s * 0.25; break;
        case 'listen': rx = this.pose === 'sit' ? -0.55 : 0; break;
        case 'celebrate': rx = 0; rz = s * (2.5 + Math.sin(t * 13 + i) * 0.22 * still); break;
        case 'nap': rx = -0.35; rz = s * 0.5; break;
        default: rx = this.pose === 'sit' ? -0.45 : Math.sin(p * 0.9 + i) * 0.04 * still;
      }
      A.rotation.x = ease(A.rotation.x, rx, 14); A.rotation.z = ease(A.rotation.z, rz, 14);
    }
    this.mug.visible = (this.act === 'sip' || this.act === 'lounge') && !this.walking;

    // torso breathing + head
    const br = 1 + Math.sin(p * 1.7) * 0.014 * still;
    this.torso.scale.set(1, br, 1);
    let hx = 0, hy = 0, hz = 0;
    switch (this.act) {
      case 'type': hx = 0.16 + Math.sin(t * 2.1 + this.phase) * 0.03 * still; hy = Math.sin(t * 0.5 + this.phase) * 0.07 * still; break;
      case 'talk': hx = Math.sin(t * 4.3 + this.phase) * 0.06 * still; hz = Math.sin(t * 1.9 + this.phase) * 0.05 * still; break;
      case 'listen': hx = Math.max(0, Math.sin(t * 2.4 + this.phase)) * 0.14 * still; break;
      case 'nap': hx = 0.1; hz = 0.22; break;
      case 'browse': hx = -0.3; break;
      case 'gaze': hy = Math.sin(t * 0.3 + this.phase) * 0.35 * still; hx = -0.08; break;
      case 'pace': hx = 0.26; break;
      case 'celebrate': hx = -0.2; break;
      case 'lounge': hy = Math.sin(t * 0.35 + this.phase) * 0.3 * still; break;
      case 'sip': hy = Math.sin(t * 0.27 + this.phase) * 0.2 * still; break;
      default: hy = Math.sin(t * 0.4 + this.phase) * 0.12 * still;
    }
    this.head.rotation.set(ease(this.head.rotation.x, hx, 8), ease(this.head.rotation.y, hy, 8), ease(this.head.rotation.z, hz, 8));
    this.head.position.y = 1.15 + Math.sin(p * 1.7) * 0.008 * still;

    // eyes: blink, or closed when napping
    this.blinkAt -= dt;
    if (this.blinkAt <= 0) { this.blink = 0.13; this.blinkAt = 2.2 + Math.random() * 3.6; }
    this.blink = Math.max(0, this.blink - dt);
    const closed = this.act === 'nap' || (this.blink > 0 && still);
    const happy = this.act === 'celebrate';
    for (const e of this.eyes) e.scale.y = closed ? 0.12 : (happy ? 0.75 : 1.15);
    // mouth
    const talking = this.act === 'talk';
    this.mouthO.visible = talking || this.act === 'celebrate';
    this.smile.visible = !this.mouthO.visible;
    if (talking) this.mouthO.scale.set(1, 0.5 + Math.abs(Math.sin(t * 9 + this.phase)) * 0.9 * (still || 0.5), 0.4);
    else if (this.act === 'celebrate') this.mouthO.scale.set(1.3, 1.1, 0.4);

    // label anchor: above the head, in world space
    this.anchor.set(this.pos.x, this.rig.position.y + 1.62 - k.nap * 0.5, this.pos.z - k.nap * 0.25);
  }
}

// ---------------------------------------------------------------- machines (not people)
// The GitHub Actions jobs: small server robots on a plinth by the back wall.
export class Machine {
  constructor(def, scene, x, z) {
    this.def = def; this.id = def.id;
    const g = this.root = new THREE.Group(); g.position.set(x, 0.08, z); scene.add(g);
    this.bodyG = new THREE.Group(); g.add(this.bodyG);
    const body = mesh(G.box, '#eef0ee', this.bodyG, 0, 0.62, 0, true); body.scale.set(0.78, 1.0, 0.56);
    const cap = mesh(G.box, def.color, this.bodyG, 0, 1.15, 0); cap.scale.set(0.82, 0.08, 0.6);
    const foot = mesh(G.box, '#aeb9bd', this.bodyG, 0, 0.08, 0); foot.scale.set(0.66, 0.1, 0.46);
    const face = mesh(G.box, '#22302f', this.bodyG, 0, 0.86, 0.285, false); face.scale.set(0.6, 0.34, 0.02);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0x9ad0c2 });
    this.eyes = [-1, 1].map(s => { const e = new THREE.Mesh(G.eye, this.eyeMat); e.position.set(s * 0.14, 0.88, 0.3); e.scale.set(1.5, 1.5, 0.3); this.bodyG.add(e); return e; });
    for (let i = 0; i < 3; i++) { const v = mesh(G.box, '#c9d2cf', this.bodyG, 0, 0.5 - i * 0.11, 0.285, false); v.scale.set(0.56, 0.035, 0.02); }
    const st = mesh(G.box, def.color, this.bodyG, -0.3, 0.3, 0.285, false); st.scale.set(0.1, 0.1, 0.02);
    mesh(G.pencil, '#aeb9bd', this.bodyG, 0.22, 1.36, 0, false);
    this.lightMat = new THREE.MeshBasicMaterial({ color: 0x9aa7a5 });
    this.light = new THREE.Mesh(G.pom, this.lightMat); this.light.position.set(0.22, 1.56, 0); this.bodyG.add(this.light);
    this.state = 'resting'; this.phase = Math.random() * 6;
    this.anchor = new THREE.Vector3(x, 1.95 + (def.tagLift || 0), z);
    this.pos = new THREE.Vector3(x, 0, z);
    this._c = new THREE.Color();
  }
  update(dt, t, o) {
    const still = o.reduced ? 0 : 1, s = this.state;
    const col = s === 'working' ? '#58c7ff' : s === 'blocked' ? '#ff5a5f' : s === 'done' ? '#62d98b' : '#9aa7a5';
    const pulse = s === 'working' ? 0.65 + 0.35 * Math.sin(t * 6 + this.phase) * still : s === 'blocked' ? 0.6 + 0.4 * Math.sin(t * 3) * still : 1;
    this.lightMat.color.set(col).multiplyScalar(pulse);
    this.eyeMat.color.set(s === 'blocked' ? '#ff8f8f' : s === 'resting' ? '#5d7f78' : '#b6f3e4');
    const blink = (Math.sin(t * 0.7 + this.phase * 3) > 0.985) || s === 'resting' && Math.sin(t * 0.25 + this.phase) > 0.2;
    for (const e of this.eyes) e.scale.y = blink ? 0.25 : 1.5;
    this.bodyG.position.y = s === 'working' ? Math.abs(Math.sin(t * 5 + this.phase)) * 0.025 * still : 0;
    this.bodyG.rotation.z = s === 'blocked' ? Math.sin(t * 9) * 0.02 * still : 0;
    this.light.position.y = 1.56 + (s === 'done' ? Math.abs(Math.sin(t * 5)) * 0.08 * still : 0);
  }
}
