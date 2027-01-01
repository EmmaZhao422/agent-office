// director.js - turns "what state is each agent in" into "where does each little person go".
//   working  -> own desk (or a hot desk), typing, monitor on
//   resting  -> sofa / coffee / bean bag / bookshelf / window, and wanders now and then
//   chatting -> the meeting table, in pairs, speaker shows a speech bubble
//   blocked  -> paces the aisle by the desk under a red "!"
//   done     -> stands up and cheers
import * as THREE from 'three';
import { Person, Machine } from './people.js';
import { screenTexture, stickerTexture, Cat } from './props.js';

const REST_PREF = {
  scout: ['window-1', 'coffee-1', 'sofa-1'], radar: ['sofa-2', 'bean-1', 'coffee-2'], atlas: ['bean-2', 'sofa-3', 'window-2'],
  checker: ['arm-1', 'books', 'sofa-1'], librarian: ['books', 'arm-2', 'sofa-3'], scribe: ['sofa-3', 'window-2', 'arm-1'],
  chief: ['coffee-1', 'arm-2', 'plant'], coach: ['mat', 'coffee-2'], tailor: ['arm-2', 'sofa-1'], courier: ['coffee-2', 'plant'], bridge: ['window-2', 'books', 'coffee-1'],
};
const DOOR = [9.2, 6.0];

export class Director {
  constructor(world, office) {
    this.w = world; this.office = office;
    this.people = new Map(); this.machines = new Map();
    this.hotOf = new Map(); this.pairs = new Map(); this.want = new Map();
    this.ownIds = office.agents.map(a => a.id);
    office.machines.forEach((m, i) => {
      const [x, z] = world.machineSlots[i % world.machineSlots.length];
      this.machines.set(m.id, new Machine(Object.assign({ tagLift: i % 2 ? 0 : 0.55 }, m), world.scene, x, z));
    });
    this.screenOn = new THREE.Color(); this.tmp = new THREE.Color();
    // each shift agent's desk gets a mat and a little flag in the agent's colour
    office.agents.forEach((a, i) => {
      const d = world.own[i]; if (!d) return;
      const mat = new THREE.MeshLambertMaterial({ color: a.color });
      const pad = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.012, 0.4), mat); pad.position.set(d.x - 0.02, 0.777, d.zDesk - d.faceSign * 0.1); pad.receiveShadow = true;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), new THREE.MeshLambertMaterial({ color: '#aeb9bd' })); pole.position.set(d.x + 0.68, 0.92, d.zDesk + d.faceSign * 0.18);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.012), mat); flag.position.set(d.x + 0.59, 1.02, d.zDesk + d.faceSign * 0.18);
      world.scene.add(pad, pole, flag);
    });
    // what each agent's monitor shows while it is on shift, and a sticker on the back of the monitor (see props.js)
    const stickerGeo = new THREE.CircleGeometry(0.13, 24);
    office.agents.forEach((a, i) => {
      const d = world.own[i]; if (!d) return;
      d.tex = screenTexture(a.id, a.color);
      const st = stickerTexture(a.id, a.color);
      if (st) {
        const s = new THREE.Mesh(stickerGeo, new THREE.MeshBasicMaterial({ map: st }));
        s.position.set(d.x + 0.17, 1.2, d.zMon + d.faceSign * 0.0235); s.rotation.y = d.faceSign > 0 ? 0 : Math.PI; s.rotation.z = (i % 2 ? 1 : -1) * 0.12;
        world.scene.add(s);
      }
    });
    this.guestTex = screenTexture('guest', '#1b8f81');
    this.cat = new Cat(world.scene, world.nav);
    // confetti for finished shifts: one instanced mesh, 72 flakes shared by everyone
    const N = 72;
    this.flakes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.05), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N);
    this.flakes.frustumCulled = false;
    this.flake = Array.from({ length: N }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0, w: 0 }));
    const cols = ['#f2b134', '#ef8f7c', '#9ad0c2', '#b9a4e3', '#fbfaf6', '#58c7ff'];
    for (let i = 0; i < N; i++) this.flakes.setColorAt(i, this.tmp.set(cols[i % cols.length]));
    this.flakeI = 0; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.one = new THREE.Vector3(1, 1, 1); this.zero = new THREE.Vector3(0, 0, 0);
    world.scene.add(this.flakes);
  }

  burst(p) {
    for (let k = 0; k < 18; k++) {
      const f = this.flake[this.flakeI = (this.flakeI + 1) % this.flake.length];
      f.life = 1.6 + Math.random() * 0.6;
      f.p.set(p.pos.x, 1.7, p.pos.z);
      const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 1.2;
      f.v.set(Math.cos(a) * sp, 2.6 + Math.random() * 1.6, Math.sin(a) * sp);
      f.r = Math.random() * 6; f.w = (Math.random() - 0.5) * 14;
    }
  }

  defFor(id, cast) {
    const o = this.office;
    return o.agents.find(a => a.id === id) || (o.on_call || []).find(a => a.id === id) ||
      Object.assign({}, o.guest, { id, name: id, kind: 'guest' }, (cast || {})[id] || {});
  }

  // Make sure exactly these ids have a body in the room.
  setCast(ids, cast) {
    for (const [id, p] of this.people) if (!ids.includes(id)) { p.dispose(this.w.scene); this.people.delete(id); this.hotOf.delete(id); this.want.delete(id); }
    for (const id of ids) if (!this.people.has(id)) {
      const p = new Person(this.defFor(id, cast), this.w.scene);
      p.fresh = true; p.pos.set(DOOR[0], 0, DOOR[1]); p.heading = p.targetHeading = -2.4;
      this.people.set(id, p);
    }
  }

  deskOf(id) {
    const i = this.ownIds.indexOf(id);
    if (i >= 0 && i < this.w.own.length) return this.w.own[i];
    if (!this.hotOf.has(id)) {
      const taken = new Set(this.hotOf.values());
      const free = this.w.hot.findIndex((_, k) => !taken.has(k));
      this.hotOf.set(id, free >= 0 ? free : (this.hotOf.size % this.w.hot.length));
    }
    return this.w.hot[this.hotOf.get(id)];
  }

  restSpot(p, avoid) {
    const pref = REST_PREF[p.id] || [];
    const all = this.w.rest;
    const order = [...pref.map(k => all.find(r => r.key === k)).filter(Boolean),
      ...all.slice().sort((a, b) => hash(p.id + a.key) - hash(p.id + b.key))];
    return order.find(r => (!r.used || r.used === p.id) && r !== avoid) || order[0];
  }

  // statusMap: Map(id -> status) from data.deriveAt
  sync(statusMap, o = {}) {
    const snap = !!o.snap, nav = this.w.nav;
    // 1. meeting pairs
    const live = new Set();
    for (const [id, s] of statusMap) {
      if (s.state !== 'chatting' || !this.people.has(id)) continue;
      const other = s.talkingTo && this.people.has(s.talkingTo) && statusMap.get(s.talkingTo)?.state === 'chatting' ? s.talkingTo : null;
      const key = other ? [id, other].sort().join('+') : id;
      live.add(key);
      if (!this.pairs.has(key)) {
        const used = new Set(this.pairs.values());
        let slot = 0; while (used.has(slot) && slot < 3) slot++;
        this.pairs.set(key, slot % 3);
      }
    }
    for (const k of [...this.pairs.keys()]) if (!live.has(k)) this.pairs.delete(k);

    // 2. each person
    for (const [id, p] of this.people) {
      const s = statusMap.get(id) || { state: 'resting' };
      let sig = s.state, plan = null;
      if (s.state === 'working') plan = { spot: this.deskOf(id), act: 'type' };
      else if (s.state === 'chatting') {
        const other = s.talkingTo && statusMap.get(s.talkingTo)?.state === 'chatting' && this.people.has(s.talkingTo) ? s.talkingTo : null;
        const key = other ? [id, other].sort().join('+') : id;
        const slot = this.pairs.get(key) ?? 0;
        const first = !other || !s.listening;
        plan = { spot: this.w.meet[slot * 2 + (first ? 0 : 1)], act: s.listening ? 'listen' : 'talk', partner: other };
        sig += ':' + key + ':' + (s.listening ? 'l' : 't');
      } else if (s.state === 'blocked') {
        const d = this.deskOf(id);
        plan = { pace: [[d.approach[0] - 0.8, d.approach[1]], [d.approach[0] + 0.8, d.approach[1]]] };
      } else if (s.state === 'done') {
        const d = this.deskOf(id);
        plan = { spot: { x: d.approach[0], z: d.approach[1], face: Math.PI / 4, pose: 'stand', used: null, temp: true }, act: 'celebrate' };
      } else {
        const now = performance.now();
        if (this.want.get(id) === 'resting' && p.spot && !p.spot.temp && this.w.rest.includes(p.spot)) {
          // already resting somewhere: maybe wander to another spot after a while
          if (!o.reduced && !snap && !p.walking && now > (p.restUntil || 0)) {
            const next = this.restSpot(p, p.spot);
            if (next && next !== p.spot) { p.goTo(next, next.act, nav); }
            p.restUntil = now + 50000 + Math.random() * 70000;
          }
          p.partner = null;
          continue;
        }
        const r = this.restSpot(p);
        plan = { spot: r, act: r.act };
        p.restUntil = now + 45000 + Math.random() * 80000;
      }
      p.partner = plan && plan.partner ? this.people.get(plan.partner) : null;
      if (this.want.get(id) === sig && !snap && !p.fresh) continue;
      this.want.set(id, sig);
      if (plan.pace) {
        if (snap || p.fresh && o.snapFresh) { p.teleport({ x: plan.pace[0][0], z: plan.pace[0][1], face: 0, pose: 'stand' }, 'pace'); p.spot = null; }
        p.paceBetween(plan.pace, nav);
      } else if (snap || (p.fresh && o.snapFresh)) p.teleport(plan.spot, plan.act);
      else p.goTo(plan.spot, plan.act, nav);
      p.fresh = false;
    }
    for (const [id, m] of this.machines) m.state = (statusMap.get(id) || {}).state || 'resting';
  }

  update(dt, t, o) {
    for (const p of this.people.values()) {
      if (p.partner && !p.walking && !p.partner.walking && (p.act === 'talk' || p.act === 'listen')) {
        const base = p.spot ? p.spot.face : p.heading;
        const to = Math.atan2(p.partner.pos.x - p.pos.x, p.partner.pos.z - p.pos.z);
        let d = to - base; d = Math.atan2(Math.sin(d), Math.cos(d));
        p.targetHeading = base + d * 0.6;
      }
      p.update(dt, t, o);
    }
    for (const m of this.machines.values()) m.update(dt, t, o);
    this.cat.update(dt, t, o);
    // confetti
    if (!o.reduced) for (const p of this.people.values()) {
      if (p.act === 'celebrate' && !p.walking) { if (t > (p.nextBurst || 0)) { this.burst(p); p.nextBurst = t + 1.3; } }
    }
    for (let i = 0; i < this.flake.length; i++) {
      const f = this.flake[i];
      if (f.life > 0) {
        f.life -= dt; f.v.y -= 6.5 * dt; f.v.multiplyScalar(1 - 0.9 * dt); f.p.addScaledVector(f.v, dt); f.r += f.w * dt;
        if (f.p.y < 0.05) { f.p.y = 0.05; f.v.set(0, 0, 0); f.w = 0; }
        this.m4.compose(f.p, this.q.setFromEuler(this.e.set(f.r, f.r * 0.7, f.r * 1.3)), this.one);
      } else this.m4.compose(this.zero, this.q.identity(), this.zero);
      this.flakes.setMatrixAt(i, this.m4);
    }
    this.flakes.instanceMatrix.needsUpdate = true;
    // monitors: lit while someone is typing at the desk
    for (const d of [...this.w.own, ...this.w.hot]) {
      const who = d.used ? this.people.get(d.used) : null;
      const on = who && !who.walking && who.act === 'type';
      const mat = d.screen.material;
      if (on) {
        // the agent's own picture at its own desk; plain lines of code for a guest at a hot desk
        const tex = d.tex && this.ownIds[this.w.own.indexOf(d)] === who.id ? d.tex : this.guestTex;
        if (mat.map !== tex) { mat.map = tex; mat.needsUpdate = true; }
        const f = o.reduced ? 0.95 : 0.93 + 0.07 * Math.sin(t * 5 + d.x * 3) * Math.sin(t * 1.7 + d.x);
        mat.color.setScalar(f);
      } else {
        if (mat.map) { mat.map = null; mat.needsUpdate = true; }
        mat.color.set(this.w.night > 0.5 ? '#16201f' : '#22302f');
      }
    }
  }
}

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
