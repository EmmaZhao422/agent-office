// nav.js - a small grid and A* so characters walk around furniture instead of through it.

export class Nav {
  constructor(minX, maxX, minZ, maxZ, cell = 0.4) {
    this.minX = minX; this.minZ = minZ; this.cell = cell;
    this.w = Math.ceil((maxX - minX) / cell);
    this.h = Math.ceil((maxZ - minZ) / cell);
    this.blocked = new Uint8Array(this.w * this.h);
  }
  // Block an axis-aligned box (centre + half sizes), grown by `pad` so bodies do not clip corners.
  block(cx, cz, hx, hz, pad = 0.28) {
    const x0 = Math.floor((cx - hx - pad - this.minX) / this.cell), x1 = Math.floor((cx + hx + pad - this.minX) / this.cell);
    const z0 = Math.floor((cz - hz - pad - this.minZ) / this.cell), z1 = Math.floor((cz + hz + pad - this.minZ) / this.cell);
    for (let z = Math.max(0, z0); z <= Math.min(this.h - 1, z1); z++)
      for (let x = Math.max(0, x0); x <= Math.min(this.w - 1, x1); x++) this.blocked[z * this.w + x] = 1;
  }
  cellOf(x, z) {
    return [Math.min(this.w - 1, Math.max(0, Math.floor((x - this.minX) / this.cell))),
            Math.min(this.h - 1, Math.max(0, Math.floor((z - this.minZ) / this.cell)))];
  }
  centre(cx, cz) { return [this.minX + (cx + 0.5) * this.cell, this.minZ + (cz + 0.5) * this.cell]; }
  free(cx, cz) { return cx >= 0 && cz >= 0 && cx < this.w && cz < this.h && !this.blocked[cz * this.w + cx]; }
  nearestFree(x, z) {
    const [cx, cz] = this.cellOf(x, z);
    if (this.free(cx, cz)) return [cx, cz];
    for (let r = 1; r < 12; r++)
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        if (this.free(cx + dx, cz + dz)) return [cx + dx, cz + dz];
      }
    return [cx, cz];
  }
  lineFree(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / (this.cell * 0.5)));
    for (let i = 0; i <= n; i++) {
      const [cx, cz] = this.cellOf(ax + (bx - ax) * i / n, az + (bz - az) * i / n);
      if (!this.free(cx, cz)) return false;
    }
    return true;
  }
  // Returns a list of [x, z] waypoints from a to b (b included), smoothed.
  path(ax, az, bx, bz) {
    const [sx, sz] = this.nearestFree(ax, az), [gx, gz] = this.nearestFree(bx, bz);
    const W = this.w, N = W * this.h, start = sz * W + sx, goal = gz * W + gx;
    const g = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const open = [start]; g[start] = 0;
    const hfn = i => { const x = i % W, z = (i / W) | 0; return Math.hypot(x - gx, z - gz); };
    const f = new Float32Array(N).fill(Infinity); f[start] = hfn(start);
    let found = false;
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (cur === goal) { found = true; break; }
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % W, cz = (cur / W) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = cx + dx, nz = cz + dz;
        if (!this.free(nx, nz)) continue;
        if (dx && dz && (!this.free(cx + dx, cz) || !this.free(cx, cz + dz))) continue; // no corner cutting
        const ni = nz * W + nx;
        if (closed[ni]) continue;
        const ng = g[cur] + (dx && dz ? 1.4142 : 1);
        if (ng < g[ni]) { g[ni] = ng; came[ni] = cur; f[ni] = ng + hfn(ni); open.push(ni); }
      }
    }
    const pts = [];
    if (found) {
      for (let i = goal; i !== -1; i = came[i]) pts.push(this.centre(i % W, (i / W) | 0));
      pts.reverse();
    }
    // string-pulling: drop waypoints that a straight walk can skip
    const out = [];
    let ax0 = ax, az0 = az, i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !this.lineFree(ax0, az0, pts[j][0], pts[j][1])) j--;
      out.push(pts[j]); ax0 = pts[j][0]; az0 = pts[j][1]; i = j + 1;
    }
    out.push([bx, bz]);
    return out;
  }
}
