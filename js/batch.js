// batch.js - merge many small static shapes into one mesh with vertex colours (one draw call).
import * as THREE from 'three';

export class Batch {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.idx = []; this.count = 0; }
  // geometry: any BufferGeometry; m: Matrix4 placing it in the world; color: hex or THREE.Color
  add(geometry, m, color) {
    const g = geometry.index ? geometry : geometry.toNonIndexed();
    const p = g.attributes.position, n = g.attributes.normal;
    const c = new THREE.Color(color);
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const v = new THREE.Vector3();
    const base = this.count;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.col.push(c.r, c.g, c.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    this.count += p.count;
    return this;
  }
  box(w, h, d, x, y, z, color, ry = 0) {
    return this.add(Batch.unitBox, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(w, h, d)), color);
  }
  cyl(rTop, rBot, h, x, y, z, color, seg = 14, rot) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
    const q = new THREE.Quaternion(); if (rot) q.setFromEuler(rot);
    return this.add(g, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)), color);
  }
  sphere(r, x, y, z, color, sx = 1, sy = 1, sz = 1, seg = 12) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4));
    return this.add(g, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)), color);
  }
  build(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return new THREE.Mesh(g, material || new THREE.MeshLambertMaterial({ vertexColors: true }));
  }
}
Batch.unitBox = new THREE.BoxGeometry(1, 1, 1);
