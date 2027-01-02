// scene.js - renderer, camera, lighting by the viewer's clock, and the office itself.
// Everything static is merged into two meshes (see batch.js) so the room costs two draw calls.
import * as THREE from 'three';
import { OrbitControls } from './../vendor/three/OrbitControls.js';
import { Batch } from './batch.js';
import { Nav } from './nav.js';

export const ROOM = { minX: -10, maxX: 10, minZ: -6.5, maxZ: 6.5 };
const C = {
  floorA: '#e9cfa6', floorB: '#e3c698', slab: '#c9a877', wall: '#cfe3d8', wallTrim: '#f6f1e4', base: '#8fb3a5',
  desk: '#f3e3c6', deskEdge: '#dcc59c', leg: '#f7f5ef', chair: '#2f5d55', chairDark: '#234740',
  sofa: '#ef8f7c', sofaDark: '#d9735f', cushion: '#f6c453', rug: '#2f6f64', rugB: '#f3e3c6', rugC: '#f2b134',
  wood: '#b98454', woodDark: '#99683d', white: '#fbfaf6', metal: '#aeb9bd', dark: '#2a3336', pot: '#d98a5f',
  leaf: '#4f9d69', leafB: '#3d8457', board: '#fdfdfb', mat: '#b9a4e3', bean: '#7fb7d9', beanB: '#f2a9a0',
  counter: '#f3ede0', machine: '#eef0ee', rack: '#dfe5e3',
};

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

export function createWorld(canvas, opts = {}) {
  const mobile = Math.min(window.innerWidth, window.innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
  const target = new THREE.Vector3(-0.2, 0.7, -0.2);
  const baseDir = new THREE.Vector3(12.5, 14.5, 17).normalize();
  let baseDist = 29;
  camera.position.copy(target).addScaledVector(baseDir, baseDist);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minPolarAngle = 0.55; controls.maxPolarAngle = 1.22;
  controls.minAzimuthAngle = 0.06; controls.maxAzimuthAngle = 1.46;
  controls.rotateSpeed = 0.5; controls.zoomSpeed = 0.7;
  controls.update();
  const baseAz = controls.getAzimuthalAngle();
  let lastTouch = -1e9, swayDir = 1;
  controls.addEventListener('start', () => { lastTouch = performance.now(); });
  controls.addEventListener('end', () => { lastTouch = performance.now(); });

  // ---------------------------------------------------------------- lights
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 1, far: 60 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  const lampA = new THREE.PointLight(0xffc98a, 0, 16, 1.6); lampA.position.set(-6.2, 2.6, 2.6);
  const lampB = new THREE.PointLight(0xffd9a8, 0, 18, 1.6); lampB.position.set(-5.0, 3.0, -3.2);
  const lampC = new THREE.PointLight(0xffd9a8, 0, 18, 1.6); lampC.position.set(6.0, 3.0, 0.4);
  scene.add(lampA, lampB, lampC);

  // ---------------------------------------------------------------- static office
  const b = new Batch();            // casts + receives shadows
  const flat = new Batch();         // floor, rugs, walls: receive only
  const nav = new Nav(ROOM.minX + 0.1, ROOM.maxX - 0.1, ROOM.minZ + 0.1, ROOM.maxZ - 0.1, 0.4);
  const glow = [];                  // { mesh, kind } things that light up at night
  const E = (rx = 0, ry = 0, rz = 0) => new THREE.Euler(rx, ry, rz);

  // floor: planks with a visible slab edge, like a diorama
  flat.box(20.4, 0.5, 13.4, 0, -0.27, 0, C.slab);
  for (let i = 0; i < 16; i++) {
    const z = ROOM.minZ + 0.40625 + i * 0.8125;
    flat.box(20, 0.04, 0.8, 0, -0.005, z, i % 2 ? C.floorA : C.floorB);
  }
  // walls (back and left only: the other two are cut away)
  const WH = 3.3;
  const wallSeg = (x0, x1, y0, y1) => flat.box(x1 - x0, y1 - y0, 0.22, (x0 + x1) / 2, (y0 + y1) / 2, ROOM.minZ - 0.11, C.wall);
  const backWindows = [[-5.6, -2.4], [8.9, 9.6]];
  // back wall with one wide window and a slim one
  wallSeg(-10.22, 10, 0, 1.0); wallSeg(-10.22, 10, 2.5, WH);
  wallSeg(-10.22, -5.6, 1.0, 2.5); wallSeg(-2.4, 8.9, 1.0, 2.5); wallSeg(9.6, 10, 1.0, 2.5);
  flat.box(20.22, 0.12, 0.3, -0.11, WH + 0.06, ROOM.minZ - 0.11, C.wallTrim);
  flat.box(20, 0.16, 0.06, 0, 0.08, ROOM.minZ + 0.03, C.base);
  // left wall with two windows
  const lSeg = (z0, z1, y0, y1) => flat.box(0.22, y1 - y0, z1 - z0, ROOM.minX - 0.11, (y0 + y1) / 2, (z0 + z1) / 2, C.wall);
  const leftWindows = [[-4.6, -2.2], [2.6, 5.4]];
  lSeg(-6.5, 6.5, 0, 1.0); lSeg(-6.5, 6.5, 2.5, WH);
  lSeg(-6.5, -4.6, 1.0, 2.5); lSeg(-2.2, 2.6, 1.0, 2.5); lSeg(5.4, 6.5, 1.0, 2.5);
  flat.box(0.3, 0.12, 13.22, ROOM.minX - 0.11, WH + 0.06, -0.11, C.wallTrim);
  flat.box(0.06, 0.16, 13, ROOM.minX + 0.03, 0.08, 0, C.base);
  // window frames, sills and panes
  const paneMat = new THREE.MeshBasicMaterial({ color: 0xbfe6fb });
  const panes = new Batch();
  for (const [x0, x1] of backWindows) {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    panes.box(w, 1.5, 0.04, cx, 1.75, ROOM.minZ - 0.14, '#ffffff');
    b.box(w + 0.16, 0.08, 0.34, cx, 1.0, ROOM.minZ - 0.05, C.wallTrim);
    b.box(w + 0.1, 0.07, 0.26, cx, 2.5, ROOM.minZ - 0.09, C.wallTrim);
    const n = Math.max(1, Math.round(w / 1.1));
    for (let i = 0; i <= n; i++) b.box(0.07, 1.5, 0.26, x0 + (w * i) / n, 1.75, ROOM.minZ - 0.09, C.wallTrim);
  }
  for (const [z0, z1] of leftWindows) {
    const w = z1 - z0, cz = (z0 + z1) / 2;
    panes.box(0.04, 1.5, w, ROOM.minX - 0.14, 1.75, cz, '#ffffff');
    b.box(0.34, 0.08, w + 0.16, ROOM.minX - 0.05, 1.0, cz, C.wallTrim);
    b.box(0.26, 0.07, w + 0.1, ROOM.minX - 0.09, 2.5, cz, C.wallTrim);
    const n = Math.max(1, Math.round(w / 1.2));
    for (let i = 0; i <= n; i++) b.box(0.26, 1.5, 0.07, ROOM.minX - 0.09, 1.75, z0 + (w * i) / n, C.wallTrim);
  }
  const paneMesh = panes.build(paneMat); scene.add(paneMesh);

  // ---- desks -------------------------------------------------------
  const desks = [];     // { x, z, face, approach:[x,z], screen:Mesh, lamp }
  const screenGeo = new THREE.PlaneGeometry(0.56, 0.33);
  function plant(x, z, s = 1, kind = 0) {
    b.cyl(0.2 * s, 0.15 * s, 0.34 * s, x, 0.17 * s, z, C.pot, 10);
    if (kind === 0) {
      b.sphere(0.34 * s, x, 0.72 * s, z, C.leaf, 1, 1.15, 1, 8);
      b.sphere(0.24 * s, x + 0.2 * s, 0.98 * s, z + 0.08 * s, C.leafB, 1, 1, 1, 7);
      b.sphere(0.2 * s, x - 0.18 * s, 0.94 * s, z - 0.1 * s, C.leaf, 1, 1, 1, 7);
    } else {
      b.cyl(0.03 * s, 0.04 * s, 0.9 * s, x, 0.75 * s, z, C.woodDark, 6);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257, r = 0.26 * s;
        b.sphere(0.2 * s, x + Math.cos(a) * r, (1.1 + 0.12 * (i % 2)) * s, z + Math.sin(a) * r, i % 2 ? C.leaf : C.leafB, 1.3, 0.45, 1, 7);
      }
      b.sphere(0.2 * s, x, 1.34 * s, z, C.leaf, 1, 0.6, 1, 7);
    }
    nav.block(x, z, 0.2 * s, 0.2 * s, 0.2);
  }
  function chair(x, z, face) {       // face: direction the sitter looks (+1 = +z, -1 = -z)
    b.cyl(0.25, 0.25, 0.07, x, 0.43, z, C.chair, 14);
    b.cyl(0.035, 0.035, 0.3, x, 0.25, z, C.metal, 6);
    b.cyl(0.22, 0.26, 0.04, x, 0.08, z, C.chairDark, 10);
    b.box(0.44, 0.34, 0.06, x, 0.7, z - face * 0.25, C.chair);
    b.box(0.05, 0.22, 0.05, x, 0.52, z - face * 0.25, C.chairDark);
  }
  function deskAt(x, zChar, face, withSeat = true) {
    const zDesk = zChar + face * 0.7;      // desk centre in front of the sitter
    b.box(1.7, 0.06, 0.72, x, 0.74, zDesk, C.desk);
    b.box(1.7, 0.03, 0.72, x, 0.695, zDesk, C.deskEdge);
    b.box(0.06, 0.7, 0.6, x - 0.79, 0.35, zDesk, C.leg);
    b.box(0.06, 0.7, 0.6, x + 0.79, 0.35, zDesk, C.leg);
    if (!withSeat) return null;
    chair(x, zChar, face);
    // monitor at the far edge of the desk, screen towards the sitter
    const zMon = zDesk + face * 0.2;
    b.cyl(0.13, 0.15, 0.03, x, 0.785, zMon, C.dark, 12);
    b.box(0.05, 0.22, 0.04, x, 0.9, zMon, C.dark);
    b.box(0.64, 0.41, 0.045, x, 1.17, zMon, C.dark);
    b.box(0.5, 0.02, 0.17, x - 0.05, 0.78, zDesk - face * 0.12, C.white);   // keyboard
    b.box(0.09, 0.02, 0.12, x + 0.36, 0.78, zDesk - face * 0.12, C.white);  // mouse
    const mat = new THREE.MeshBasicMaterial({ color: 0x1d2a2c });
    const screen = new THREE.Mesh(screenGeo, mat);
    screen.position.set(x, 1.17, zMon - face * 0.026);
    screen.rotation.y = face > 0 ? Math.PI : 0;
    scene.add(screen);
    const d = { x, z: zChar, face: face > 0 ? 0 : Math.PI, approach: [x, zChar - face * 0.85], screen, zDesk, faceSign: face, zMon };
    desks.push(d);
    return d;
  }
  // Pod A: the seven shift agents (4 facing the room, 3 facing the back wall)
  const podAx = [-7.8, -6.0, -4.2, -2.4];
  const own = [];
  for (const x of podAx) own.push(deskAt(x, -3.95, +1));
  for (const x of podAx.slice(0, 3)) own.push(deskAt(x, -1.85, -1));
  deskAt(podAx[3], -1.85, -1, false);
  // printer + plant on the spare desk
  b.box(0.6, 0.3, 0.45, podAx[3] - 0.3, 0.92, -2.55, C.white); b.box(0.44, 0.03, 0.2, podAx[3] - 0.3, 0.86, -2.25, C.white);
  b.box(0.5, 0.05, 0.3, podAx[3] - 0.3, 1.09, -2.6, C.metal);
  b.cyl(0.11, 0.09, 0.16, podAx[3] + 0.45, 0.85, -2.5, C.pot, 8); b.sphere(0.19, podAx[3] + 0.45, 1.05, -2.5, C.leaf, 1, 1.1, 1, 8);
  nav.block(-5.1, -2.9, 3.6, 1.32);
  // Pod B: six hot desks for guests and on-call agents
  const podBx = [4.5, 6.3, 8.1];
  const hot = [];
  for (const x of podBx) hot.push(deskAt(x, 1.35, +1));
  for (const x of podBx) hot.push(deskAt(x, 3.45, -1));
  nav.block(6.3, 2.4, 2.75, 1.32);
  b.box(0.5, 0.3, 0.02, 6.3, 1.05, 2.4, C.rugC);   // "hot desks" tent sign
  // ---- machine corner (back wall) ------------------------------------
  const machineSlots = [[-0.4, -5.85], [0.75, -5.85], [1.9, -5.85], [3.05, -5.85]];
  b.box(4.9, 0.08, 1.0, 1.32, 0.04, -5.9, '#b9c7c2');            // raised plinth
  b.box(4.9, 0.03, 0.06, 1.32, 0.095, -5.42, C.rugC);            // safety stripe
  nav.block(1.32, -5.95, 2.45, 0.5, 0.2);
  // ---- bookshelf (back wall, left) ------------------------------------
  {
    const x0 = -9.4, w = 2.9, z = -6.2;
    b.box(w, 2.0, 0.45, x0 + w / 2, 1.0, z, C.wood);
    for (let s = 0; s < 4; s++) {
      const y = 0.18 + s * 0.48;
      b.box(w - 0.12, 0.38, 0.06, x0 + w / 2, y + 0.19, z + 0.2, C.woodDark);
      let x = x0 + 0.14, k = s * 7;
      while (x < x0 + w - 0.2) {
        const bw = 0.07 + ((k * 37) % 5) * 0.012, bh = 0.24 + ((k * 53) % 6) * 0.02;
        const col = ['#d5573b', '#3e9b5f', '#2f4b7c', '#f2b134', '#a0527a', '#1e9aa8', '#f6f1e4'][(k * 11) % 7];
        if ((k * 29) % 9 !== 0) b.box(bw, bh, 0.26, x + bw / 2, y + bh / 2, z + 0.12, col);
        x += bw + 0.012; k++;
      }
    }
    nav.block(x0 + w / 2, z, w / 2, 0.25, 0.2);
  }
  // ---- meeting corner (back right) ------------------------------------
  const MT = { x: 6.5, z: -3.5 };
  b.cyl(1.1, 1.1, 0.07, MT.x, 0.74, MT.z, C.desk, 28);
  b.cyl(1.1, 1.08, 0.03, MT.x, 0.695, MT.z, C.deskEdge, 28);
  b.cyl(0.1, 0.14, 0.66, MT.x, 0.36, MT.z, C.leg, 10); b.cyl(0.5, 0.56, 0.05, MT.x, 0.03, MT.z, C.leg, 16);
  b.box(0.3, 0.02, 0.21, MT.x - 0.3, 0.79, MT.z + 0.1, C.white, 0.4); b.box(0.3, 0.02, 0.21, MT.x + 0.35, 0.79, MT.z - 0.2, C.rugC, -0.3);
  b.cyl(0.06, 0.05, 0.1, MT.x + 0.1, 0.83, MT.z + 0.35, C.sofa, 8);
  nav.block(MT.x, MT.z, 1.0, 1.0, 0.25);
  const meet = [];
  for (const deg of [198, 250, 318, 8, 68, 122]) {   // three pairs of neighbours
    const a = deg * Math.PI / 180, r = 1.58;
    const x = MT.x + Math.cos(a) * r, z = MT.z + Math.sin(a) * r;
    b.cyl(0.21, 0.19, 0.06, x, 0.43, z, C.rugC, 12); b.cyl(0.03, 0.03, 0.4, x, 0.21, z, C.metal, 6); b.cyl(0.17, 0.2, 0.03, x, 0.02, z, C.metal, 10);
    meet.push({ x, z, face: Math.atan2(MT.x - x, MT.z - z), approach: [MT.x + Math.cos(a) * 2.15, MT.z + Math.sin(a) * 2.15], pose: 'sit', seatY: 0.14, used: null });
  }
  // whiteboard on the back wall
  b.box(3.3, 1.5, 0.06, MT.x, 1.75, ROOM.minZ + 0.04, C.metal);
  b.box(3.14, 1.34, 0.03, MT.x, 1.75, ROOM.minZ + 0.075, C.board);
  b.box(3.3, 0.05, 0.14, MT.x, 0.99, ROOM.minZ + 0.1, C.metal);
  // marker scribbles: a tiny kanban, drawn as thin boxes
  const wbz = ROOM.minZ + 0.095;
  for (let c = 0; c < 3; c++) {
    b.box(0.8, 0.03, 0.01, MT.x - 1.0 + c * 1.0, 2.25, wbz, C.dark);
    for (let r = 0; r < 3 - (c === 2 ? 1 : 0); r++)
      b.box(0.34, 0.22, 0.012, MT.x - 1.2 + c * 1.0 + (r % 2) * 0.4, 1.95 - Math.floor(r / 2) * 0.3 - (r === 2 ? 0 : 0), wbz, ['#f6c453', '#ef8f7c', '#9ad0c2', '#b9a4e3'][(c * 3 + r) % 4]);
  }
  // ---- lounge (front left) ---------------------------------------------
  const L = { x: -6.0, z: 1.75 };
  // rug
  flat.box(6.6, 0.025, 4.0, L.x, 0.03, L.z + 1.35, C.rug);
  flat.box(6.2, 0.027, 3.6, L.x, 0.032, L.z + 1.35, C.rugB);
  flat.box(5.9, 0.029, 3.3, L.x, 0.034, L.z + 1.35, C.rug);
  for (let i = 0; i < 5; i++) flat.box(0.5, 0.031, 0.5, L.x - 2.2 + i * 1.1, 0.036, L.z + 1.35 + (i % 2 ? 1.0 : -1.0), C.rugC, Math.PI / 4);
  // sofa (three seats, faces the room)
  b.box(3.5, 0.3, 0.95, L.x, 0.27, L.z, C.sofa); b.box(3.5, 0.12, 0.95, L.x, 0.06, L.z, C.sofaDark);
  b.box(3.5, 0.62, 0.26, L.x, 0.67, L.z - 0.4, C.sofa);
  b.box(0.26, 0.5, 0.95, L.x - 1.75, 0.5, L.z, C.sofaDark); b.box(0.26, 0.5, 0.95, L.x + 1.75, 0.5, L.z, C.sofaDark);
  for (let i = -1; i <= 1; i++) b.box(1.02, 0.1, 0.66, L.x + i * 1.08, 0.46, L.z + 0.1, i ? C.sofa : '#f3a08f');
  b.box(0.42, 0.42, 0.14, L.x - 1.3, 0.72, L.z - 0.2, C.cushion, 0.2);
  nav.block(L.x, L.z - 0.05, 1.9, 0.5, 0.22);
  // coffee table
  b.cyl(0.6, 0.6, 0.06, L.x, 0.4, L.z + 1.55, C.wood, 18); b.cyl(0.07, 0.07, 0.36, L.x, 0.2, L.z + 1.55, C.woodDark, 8);
  b.box(0.34, 0.03, 0.24, L.x - 0.15, 0.445, L.z + 1.5, C.rugC, 0.5); b.cyl(0.05, 0.045, 0.09, L.x + 0.25, 0.475, L.z + 1.7, C.white, 8);
  nav.block(L.x, L.z + 1.55, 0.5, 0.5, 0.2);
  // two armchairs
  const arm = (x, z, dir) => {     // dir +1 faces +x, -1 faces -x
    b.box(0.9, 0.3, 0.9, x, 0.25, z, C.bean); b.box(0.22, 0.6, 0.9, x - dir * 0.36, 0.62, z, C.bean);
    b.box(0.9, 0.2, 0.16, x, 0.5, z - 0.4, '#6aa3c6'); b.box(0.9, 0.2, 0.16, x, 0.5, z + 0.4, '#6aa3c6');
    nav.block(x, z, 0.45, 0.45, 0.2);
  };
  arm(L.x - 2.75, L.z + 1.6, +1); arm(L.x + 2.75, L.z + 1.6, -1);
  // floor lamp behind the sofa
  b.cyl(0.2, 0.22, 0.04, L.x + 2.25, 0.02, L.z - 0.55, C.dark, 12); b.cyl(0.025, 0.025, 1.7, L.x + 2.25, 0.87, L.z - 0.55, C.dark, 6);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 0.36, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe2a8, side: THREE.DoubleSide }));
  shade.position.set(L.x + 2.25, 1.82, L.z - 0.55); scene.add(shade); glow.push({ mesh: shade, kind: 'lamp' });
  nav.block(L.x + 2.25, L.z - 0.55, 0.15, 0.15, 0.15);
  // ---- coffee corner (left wall) ------------------------------------
  const K = { x: -9.5, z: 0.3 };
  b.box(0.75, 0.86, 2.3, K.x, 0.43, K.z, C.counter); b.box(0.8, 0.05, 2.36, K.x, 0.885, K.z, C.wood);
  b.box(0.42, 0.5, 0.4, K.x - 0.05, 1.16, K.z + 0.45, '#d5573b'); b.box(0.44, 0.08, 0.42, K.x - 0.05, 1.45, K.z + 0.45, C.dark);
  b.box(0.2, 0.05, 0.2, K.x + 0.16, 1.02, K.z + 0.45, C.dark); b.cyl(0.05, 0.045, 0.08, K.x + 0.16, 0.95, K.z + 0.45, C.white, 8);
  for (let i = 0; i < 3; i++) b.cyl(0.055, 0.05, 0.09, K.x - 0.1 + (i % 2) * 0.14, 0.955, K.z - 0.3 - i * 0.16, ['#f6c453', '#9ad0c2', '#ef8f7c'][i], 8);
  b.cyl(0.14, 0.14, 0.26, K.x - 0.05, 1.04, K.z - 0.85, '#9ad0c2', 10); b.cyl(0.05, 0.1, 0.07, K.x - 0.05, 1.2, K.z - 0.85, C.dark, 8); // kettle
  b.box(0.06, 0.5, 1.3, ROOM.minX + 0.05, 1.9, K.z, C.wood); // wall shelf
  for (let i = 0; i < 4; i++) b.cyl(0.07, 0.07, 0.16, ROOM.minX + 0.16, 2.0, K.z - 0.45 + i * 0.3, ['#f6c453', '#fbfaf6', '#ef8f7c', '#9ad0c2'][i], 8);
  nav.block(K.x, K.z, 0.4, 1.15, 0.22);
  // ---- nap corner (front centre): bean bags and a stretch mat ----------
  const bean = (x, z, col) => { b.sphere(0.55, x, 0.26, z, col, 1, 0.55, 1, 12); b.sphere(0.4, x, 0.52, z - 0.3, col, 1.1, 0.8, 0.7, 10); nav.block(x, z, 0.35, 0.35, 0.15); };
  bean(-0.9, 4.5, C.beanB); bean(0.75, 5.0, C.mat);
  flat.box(0.9, 0.03, 1.9, 2.6, 0.035, 4.7, '#9ad0c2', 0.25);
  // ---- plants ----------------------------------------------------------
  plant(9.3, -5.8, 1.25, 1); plant(-9.35, 5.85, 1.2, 1); plant(9.3, 5.85, 1.1, 0); plant(4.3, -5.9, 0.9, 0); plant(-9.45, 2.15, 0.8, 0);
  plant(-2.2, 5.9, 0.9, 0);
  // ---- string lights along the back wall --------------------------------
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe2a8 }), 26);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 26; i++) {
    const u = i / 25, x = -9.6 + u * 19.2, sag = Math.sin((u * 5) % 1 * Math.PI) * 0.16;
    m4.makeTranslation(x, 3.02 - sag, ROOM.minZ + 0.08); bulbs.setMatrixAt(i, m4);
    if (i < 25) b.box(0.78, 0.012, 0.012, x + 0.384, 3.02 - sag, ROOM.minZ + 0.06, C.dark);
  }
  scene.add(bulbs); glow.push({ mesh: bulbs, kind: 'bulbs' });
  // wall sign: a pinboard with coloured notes
  b.box(1.5, 1.0, 0.05, -0.9, 1.9, ROOM.minZ + 0.04, C.wood);
  for (let i = 0; i < 8; i++) b.box(0.26, 0.2, 0.012, -1.4 + (i % 4) * 0.33, 2.12 - Math.floor(i / 4) * 0.4, ROOM.minZ + 0.075, ['#f6c453', '#9ad0c2', '#ef8f7c', '#fbfaf6', '#b9a4e3'][(i * 3) % 5], (i % 3 - 1) * 0.0);

  // ---- wall clock (back wall, between the machines and the whiteboard): shows the viewer's own time ----
  const CK = { x: 4.3, y: 2.42, z: ROOM.minZ + 0.05 };
  const faceOn = E(Math.PI / 2, 0, 0);
  b.cyl(0.43, 0.43, 0.07, CK.x, CK.y, CK.z, C.dark, 32, faceOn);
  b.cyl(0.38, 0.38, 0.08, CK.x, CK.y, CK.z, C.white, 32, faceOn);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, r = 0.31, big = i % 3 === 0;
    b.cyl(big ? 0.028 : 0.015, big ? 0.028 : 0.015, 0.09, CK.x + Math.sin(a) * r, CK.y + Math.cos(a) * r, CK.z, big ? C.dark : C.metal, 8, faceOn);
  }
  b.cyl(0.035, 0.035, 0.12, CK.x, CK.y, CK.z, '#d5573b', 10, faceOn);
  const handMat = new THREE.MeshBasicMaterial({ color: 0x2a3336 });
  const hand = (len, wid, z) => {   // pivot at the centre of the face, pointing at 12
    const g = new THREE.BoxGeometry(wid, len, 0.012); g.translate(0, len / 2 - 0.035, 0);
    const m = new THREE.Mesh(g, handMat); m.position.set(CK.x, CK.y, CK.z + z); scene.add(m); return m;
  };
  const hourHand = hand(0.21, 0.04, 0.05), minuteHand = hand(0.31, 0.026, 0.058);
  function setClock(hours, minutes) {   // viewed from the room, clockwise is a negative turn about z
    minuteHand.rotation.z = -(minutes / 60) * Math.PI * 2;
    hourHand.rotation.z = -((hours % 12) / 12 + minutes / 720) * Math.PI * 2;
  }
  setClock(10, 10);

  const staticMesh = b.build(); staticMesh.castShadow = true; staticMesh.receiveShadow = true; scene.add(staticMesh);
  const flatMesh = flat.build(); flatMesh.receiveShadow = true; scene.add(flatMesh);

  // ---------------------------------------------------------------- places people can be
  const TOCAM = Math.PI / 4;
  const rest = [
    { key: 'sofa-1', x: L.x - 1.08, z: L.z + 0.12, face: 0, approach: [L.x - 1.08, L.z + 0.95], pose: 'sit', seatY: 0.16, act: 'lounge' },
    { key: 'sofa-2', x: L.x, z: L.z + 0.12, face: 0, approach: [L.x, L.z + 0.95], pose: 'sit', seatY: 0.16, act: 'lounge' },
    { key: 'sofa-3', x: L.x + 1.08, z: L.z + 0.12, face: 0, approach: [L.x + 1.08, L.z + 0.95], pose: 'sit', seatY: 0.16, act: 'lounge' },
    { key: 'arm-1', x: L.x - 2.7, z: L.z + 1.6, face: Math.PI / 2, approach: [L.x - 1.95, L.z + 2.4], pose: 'sit', seatY: 0.1, act: 'lounge' },
    { key: 'arm-2', x: L.x + 2.7, z: L.z + 1.6, face: -Math.PI / 2, approach: [L.x + 1.95, L.z + 2.4], pose: 'sit', seatY: 0.1, act: 'lounge' },
    { key: 'coffee-1', x: K.x + 0.95, z: K.z + 0.45, face: -Math.PI / 2, approach: [K.x + 1.1, K.z + 0.45], pose: 'stand', act: 'sip' },
    { key: 'coffee-2', x: K.x + 1.0, z: K.z - 0.55, face: -Math.PI / 2 + 0.5, approach: [K.x + 1.1, K.z - 0.55], pose: 'stand', act: 'sip' },
    { key: 'bean-1', x: -0.9, z: 4.62, face: 0.35, approach: [-0.9, 3.7], pose: 'nap', seatY: 0.12, act: 'nap' },
    { key: 'bean-2', x: 0.75, z: 5.12, face: 0.1, approach: [0.75, 4.2], pose: 'nap', seatY: 0.12, act: 'nap' },
    { key: 'mat', x: 2.6, z: 4.7, face: TOCAM, approach: [2.6, 3.6], pose: 'stand', act: 'stretch' },
    { key: 'books', x: -7.9, z: -5.5, face: Math.PI, approach: [-7.9, -5.1], pose: 'stand', act: 'browse' },
    { key: 'window-1', x: -4.6, z: -5.7, face: Math.PI, approach: [-4.6, -5.2], pose: 'stand', act: 'gaze' },
    { key: 'window-2', x: -3.3, z: -5.7, face: Math.PI - 0.3, approach: [-3.3, -5.2], pose: 'stand', act: 'sip' },
    { key: 'plant', x: 8.5, z: 5.5, face: TOCAM + 0.6, approach: [8.3, 5.0], pose: 'stand', act: 'gaze' },
  ];
  for (const r of rest) r.used = null;
  for (const d of [...own, ...hot]) { d.used = null; d.pose = 'sit'; d.seatY = 0.14; }

  // ---------------------------------------------------------------- time of day
  const sky = { top: new THREE.Color(), bottom: new THREE.Color() };
  const cA = new THREE.Color(), cB = new THREE.Color();
  const lerp3 = (out, night, dusk, day, dayness, twilight) => {
    cA.set(night).lerp(cB.set(day), dayness);
    return out.copy(cA).lerp(cB.set(dusk), twilight);
  };
  let night = 0;
  function setTimeOfDay(hour) {
    const ang = ((hour - 6) / 12) * Math.PI;           // 6:00 sunrise, 18:00 sunset
    const elev = Math.sin(ang);
    const dayness = THREE.MathUtils.smoothstep(elev, -0.18, 0.28);
    const twilight = Math.max(0, 1 - Math.abs(elev) / 0.32) * 0.75;
    night = 1 - dayness;
    lerp3(sky.top, '#151a36', '#e58f7a', '#7cc4ee', dayness, twilight * 0.55);
    lerp3(sky.bottom, '#2c3160', '#f7c59a', '#d9f1f6', dayness, twilight);
    hemi.color.copy(lerp3(cA.clone(), '#5a66b0', '#ffd9c0', '#eaf6ff', dayness, twilight * 0.6));
    hemi.groundColor.copy(lerp3(cA.clone(), '#3a3050', '#d8b89a', '#ecd9b8', dayness, twilight * 0.5));
    hemi.intensity = 0.75 + 0.75 * dayness;
    sun.color.copy(lerp3(cA.clone(), '#9fb0ff', '#ffb37a', '#fff0d2', dayness, twilight));
    sun.intensity = 0.55 + 1.75 * dayness;
    const az = dayness > 0.02 ? Math.cos(ang) : 0.4;   // sun travels east to west; the moon just sits
    sun.position.set(8 * az + 3, 9 + 9 * Math.max(0.15, Math.abs(elev)), 10);
    sun.target.position.set(0, 0, 0);
    lampA.intensity = 26 * night; lampB.intensity = 34 * night; lampC.intensity = 30 * night;
    paneMat.color.copy(sky.bottom).lerp(sky.top, 0.35).lerp(cB.set('#ffffff'), 0.25 * dayness);
    for (const g of glow) {
      const on = 0.35 + 0.65 * night;
      if (g.kind === 'bulbs') g.mesh.material.color.set('#fff0c8').multiplyScalar(0.55 + 0.45 * night).lerp(cB.set('#d9c9a8'), 0.5 * dayness);
      else g.mesh.material.color.set('#ffe2a8').multiplyScalar(0.7 + 0.3 * on);
    }
    document.documentElement.style.setProperty('--sky-top', '#' + sky.top.getHexString());
    document.documentElement.style.setProperty('--sky-bottom', '#' + sky.bottom.getHexString());
    document.documentElement.dataset.night = night > 0.5 ? '1' : '0';
    return night;
  }

  function resize(w, h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  // Move the camera along its current direction so the room spans the free part of the screen.
  function setDistance(d) {
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, d);
    controls.minDistance = Math.min(d * 0.5, 14); controls.maxDistance = d * 1.7;
  }
  const home = target.clone();
  let returning = false;
  // Ease the orbit target part of the way towards a point (a selected agent), or back home afterwards.
  function focus(point, dt) {
    let to;
    if (point) { to = { x: home.x + (point.x - home.x) * 0.7, z: home.z + (point.z - home.z) * 0.7 }; returning = true; }
    else if (returning) { to = home; if (Math.hypot(home.x - controls.target.x, home.z - controls.target.z) < 0.02) returning = false; }
    else return;
    const k = Math.min(1, dt * 2.2);
    const dx = (to.x - controls.target.x) * k, dz = (to.z - controls.target.z) * k;
    controls.target.x += dx; controls.target.z += dz; camera.position.x += dx; camera.position.z += dz;
  }

  function tick(dt, allowSway) {
    if (allowSway && performance.now() - lastTouch > 7000) {
      const az = controls.getAzimuthalAngle();
      if (az > baseAz + 0.11) swayDir = 1; else if (az < baseAz - 0.11) swayDir = -1;
      controls.autoRotate = true; controls.autoRotateSpeed = 0.14 * swayDir;
    } else controls.autoRotate = false;
    controls.update(dt);
  }

  return { renderer, scene, camera, controls, nav, own, hot, meet, rest, machineSlots, setTimeOfDay, setClock, resize, setDistance, focus, tick,
    get night() { return night; } };
}
