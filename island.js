/* island.js — hòn đảo 3D cho màn đăng nhập (camera bay vòng quanh) và trang chủ (góc nhìn chéo, bấm vào toà nhà).
   Có canvas và renderer riêng, không dính gì tới sân đấu. Mọi mô hình dựng bằng hình khối, không cần tải file. */
import * as THREE from 'https://artifactcdn.diabrowser.engineering/ajax/libs/three.js/three.module.js';

const SEA_Y = -1.1;
const BUILDINGS = [
  { key: 'hall', label: 'BẢNG VINH QUANG', x: -17, z: -4, ay: 10.2 },
  { key: 'guild', label: 'GUILD', x: -13, z: 8, ay: 8.2, soon: true },
  { key: 'tourney', label: 'GIẢI ĐẤU', x: -24, z: 13, ay: 9.6, soon: true },
  { key: 'arena', label: 'ĐẤU TRƯỜNG', x: 0, z: -6, ay: 6.2 },
  { key: 'shop', label: 'SHOP', x: 2, z: 7.5, ay: 6.4 },
  { key: 'forge', label: 'THỢ RÈN', x: 10, z: 6, ay: 5.4 },
  { key: 'events', label: 'TT HOẠT ĐỘNG', x: 15, z: -3, ay: 9.6 },
  { key: 'portal', label: 'PHỤ BẢN', x: 15, z: 11, ay: 7.6 },
  { key: 'yacht', label: 'VÒNG QUAY', x: -9, z: -20, ay: 5.2 }
];
const OUTLINE = [[-23, -5], [-19, -10], [-12, -12], [-6, -14], [2, -15], [9, -13], [16, -11], [21, -6], [23, 0], [21, 7], [19, 13], [14, 16], [8, 15], [3, 17], [-3, 19], [-9, 18], [-15, 19], [-20, 16], [-24, 10], [-25, 2]];
const PATHS = [
  [[0, -1.5], [1, 2.5], [2, 5]], [[1, 2.5], [-6, 3.5], [-12, 5.2]], [[-6, 3.5], [-8, -1], [-14, -2.5]],
  [[-13, 11], [-16, 13.5], [-21, 13]], [[1, 2.5], [8, 3.5], [12.5, -0.5]], [[8, 3.5], [10, 5]], [[10, 8], [12, 9.5], [14.5, 9]]
];

function rngMaker(seed) { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const mesh = (geo, c, o) => new THREE.Mesh(geo, c && c.isMaterial ? c : mat(c, o));
const box = (w, h, d, c, o) => mesh(new THREE.BoxGeometry(w, h, d), c, o);
const cyl = (rt, rb, h, c, s = 16, o) => mesh(new THREE.CylinderGeometry(rt, rb, h, s), c, o);
const ball = (r, c, o, seg = 14) => mesh(new THREE.SphereGeometry(r, seg, seg - 2), c, o);
function put(g, m, x = 0, y = 0, z = 0) { m.position.set(x, y, z); g.add(m); return m; }

function stripeTex(c1, c2, n) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 8; const x = cv.getContext('2d');
  for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? c2 : c1; x.fillRect(i * 256 / n, 0, 256 / n + 1, 8); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
function swirlTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d');
  const g = x.createRadialGradient(128, 128, 4, 128, 128, 128); g.addColorStop(0, '#eaffff'); g.addColorStop(.45, '#5ed2ff'); g.addColorStop(1, '#1b6dff');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 7; x.lineCap = 'round';
  for (let k = 0; k < 5; k++) { x.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * 5 + k * Math.PI * 2 / 5, r = 8 + t * 112; const px = 128 + Math.cos(a) * r, py = 128 + Math.sin(a) * r; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.center.set(.5, .5); return t;
}
function pointInPoly(x, z, poly) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) ins = !ins;
  }
  return ins;
}
function distSeg(px, pz, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1; let t = ((px - a.x) * dx + (pz - a.z) * dz) / l; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (a.x + t * dx), pz - (a.z + t * dz));
}

export function createIsland(opts) {
  const { onPick, isBlocked } = opts;
  const wrap = document.createElement('div'); wrap.id = 'isl';
  wrap.innerHTML = '<div id="isl-lbl"></div>'; document.body.appendChild(wrap);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  wrap.insertBefore(renderer.domElement, wrap.firstChild);
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x9fdcff, 90, 230);
  const camera = new THREE.PerspectiveCamera(36, 1, .5, 600);
  const anim = [], pick = [], byKey = {};

  /* ---- ánh sáng ---- */
  scene.add(new THREE.HemisphereLight(0xffffff, 0x78b8e8, 1.8));
  const sun = new THREE.DirectionalLight(0xfff0d0, 1.9); sun.position.set(-26, 48, 28); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 36, bottom: -36, near: 1, far: 140 }); sun.shadow.bias = -.0006;
  scene.add(sun);

  /* ---- biển ---- */
  const seaGeo = new THREE.PlaneGeometry(420, 420, 70, 70); seaGeo.rotateX(-Math.PI / 2);
  const seaMat = new THREE.MeshPhongMaterial({ color: 0x2aa6ea, flatShading: true, shininess: 70, specular: 0x9ad8ff });
  const sea = new THREE.Mesh(seaGeo, seaMat); sea.position.y = SEA_Y; sea.receiveShadow = true; scene.add(sea);
  const sp = seaGeo.attributes.position, sx0 = new Float32Array(sp.count), sz0 = new Float32Array(sp.count);
  for (let i = 0; i < sp.count; i++) { sx0[i] = sp.getX(i); sz0[i] = sp.getZ(i); }

  /* ---- đảo ---- */
  const curve = new THREE.CatmullRomCurve3(OUTLINE.map(([x, z]) => new THREE.Vector3(x, 0, z)), true);
  const pts = curve.getPoints(150).map((p) => ({ x: p.x, z: p.z })); pts.pop();
  const cen = pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, z: a.z + p.z / pts.length }), { x: 0, z: 0 });
  const shapeOf = (k) => new THREE.Shape(pts.map((p) => new THREE.Vector2(cen.x + (p.x - cen.x) * k, -(cen.z + (p.z - cen.z) * k))));
  const extrude = (k, depth, base, mats) => {
    const g = new THREE.ExtrudeGeometry(shapeOf(k), { depth, bevelEnabled: true, bevelThickness: .25, bevelSize: .35, bevelSegments: 2, curveSegments: 1 });
    g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, mats); m.position.y = base; m.receiveShadow = true; m.castShadow = true; scene.add(m); return m;
  };
  extrude(1.06, 1.2, -1.75, [mat(0xf3dca0), mat(0xe6c785)]);
  extrude(1, 1.0, -1.25, [mat(0x72c94c), mat(0xb98a55)]);
  const flat = (k, y, color, op) => {
    const g = new THREE.ShapeGeometry(shapeOf(k)); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); m.position.y = y; m.renderOrder = 1; scene.add(m); return m;
  };
  flat(1.28, SEA_Y + .2, 0x7fe2ff, .5); const foam = flat(1.12, SEA_Y + .22, 0xffffff, .55);
  anim.push((t) => { foam.material.opacity = .4 + .22 * Math.sin(t * 1.6); foam.scale.setScalar(1 + Math.sin(t * 1.1) * .008); });

  /* ---- đường đi ---- */
  const strip = (pp, w) => {
    const c = new THREE.CatmullRomCurve3(pp.map(([x, z]) => new THREE.Vector3(x, .05, z))), n = 40, pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const p = c.getPoint(i / n), tg = c.getTangent(i / n), sx = -tg.z * w / 2, sz = tg.x * w / 2;
      pos.push(p.x - sx, .05, p.z - sz, p.x + sx, .05, p.z + sz); if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat(0xf3dfa6, { side: THREE.DoubleSide })); m.receiveShadow = true; scene.add(m);
  };
  PATHS.forEach((p) => strip(p, 1.7));
  const pathSegs = []; PATHS.forEach((p) => { for (let i = 0; i < p.length - 1; i++) pathSegs.push([{ x: p[i][0], z: p[i][1] }, { x: p[i + 1][0], z: p[i + 1][1] }]); });

  /* ---- toà nhà ---- */
  const stripes = stripeTex('#2d8bff', '#ffffff', 12);
  const defs = {};

  defs.hall = () => {
    const g = new THREE.Group(), gold = mat(0xffc93a, { emissive: 0x4a3000 });
    put(g, cyl(4.2, 4.8, .8, 0xb83b3b, 8), 0, .4); put(g, cyl(3.2, 3.6, 1.2, 0xd04848, 8), 0, 1.4); put(g, box(2.8, .4, 2.8, 0xf2d27a), 0, 2.2);
    put(g, box(.75, 2.4, .85, gold), -.55, 3.6); put(g, box(.75, 2.4, .85, gold), .55, 3.6);
    put(g, box(2.1, 2.3, 1.2, gold), 0, 5.95); put(g, ball(.85, gold), 0, 7.75); put(g, cyl(.05, .6, 1.1, gold, 8), 0, 8.85);
    put(g, box(.55, 2, .55, gold), -1.45, 5.9); const arm = put(g, box(.55, 2.2, .55, gold), 1.5, 6.4); arm.rotation.z = -.3;
    const sw = put(g, box(.22, 3.8, .12, 0xe8f0ff), 2.1, 8.8); sw.rotation.z = -.3;
    const sh = put(g, cyl(.9, .9, .18, 0x2d6fd6, 14), -1.9, 5.8); sh.rotation.z = Math.PI / 2;
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; put(g, cyl(.14, .14, 1.6, 0xffd24a, 8), Math.cos(a) * 3.9, 1.6, Math.sin(a) * 3.9); }
    return g;
  };
  defs.guild = () => {
    const g = new THREE.Group(), wall = 0xd9aa72, roof = 0x9a4f35;
    const house = (x, z, w, h, d) => { put(g, box(w, h, d, wall), x, h / 2, z); const c = mesh(new THREE.ConeGeometry(Math.max(w, d) * .78, h * .55, 4), roof); c.rotation.y = Math.PI / 4; put(g, c, x, h + h * .275, z); };
    house(0, 0, 5, 4.4, 5); house(-4.2, 1.8, 3, 3, 3); house(4.2, 0, 3.4, 2.7, 3.2);
    put(g, cyl(1, 1.2, 6.4, 0xc89560, 8), -3.4, 3.2, -3.6); put(g, cyl(.05, 1.4, 1.6, 0xb8302f, 8), -3.4, 7.2, -3.6);
    for (let i = -3; i <= 3; i++) put(g, box(1.2, 1.1, .5, wall), i * 1.5, .55, 5.4);
    put(g, cyl(.08, .08, 3.2, 0x5a4030, 6), 0, 6.1, 0);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.2), mat(0xd62839, { side: THREE.DoubleSide })); fl.position.set(1, 7.2, 0); g.add(fl);
    anim.push((t) => { fl.rotation.y = Math.sin(t * 3) * .35; });
    return g;
  };
  defs.tourney = () => {
    const g = new THREE.Group();
    put(g, box(7, .45, 2.4, 0x9b6b3f), 3.2, 0, -.6); for (let i = 0; i < 3; i++) put(g, cyl(.15, .15, 1.4, 0x6b4a2a, 6), 1 + i * 2.4, -.5, .4);
    const ship = new THREE.Group(); ship.position.set(0, 5.6, 0); g.add(ship);
    const hull = ball(1, 0x2f7bff, {}, 22); hull.scale.set(5, 2, 2); ship.add(hull);
    for (const x of [-2, 0, 2]) { const r = 2 * Math.sqrt(1 - (x / 5) ** 2); const b = cyl(r + .04, r + .04, .55, 0xffd23a, 20, { side: THREE.DoubleSide }); b.rotation.z = Math.PI / 2; put(ship, b, x, 0, 0); }
    put(ship, box(3.2, .8, 1.2, 0x8a5a30), 0, -2.5, 0); put(ship, cyl(.06, .06, .7, 0x4a3020, 6), -1.2, -2, 0); put(ship, cyl(.06, .06, .7, 0x4a3020, 6), 1.2, -2, 0);
    put(ship, box(1.6, 2.2, .14, 0xffd23a), -4.4, 0, 0); put(ship, box(1.6, .14, 2.2, 0xffd23a), -4.4, 0, 0);
    const prop = new THREE.Group(); prop.position.set(-5.3, 0, 0); ship.add(prop); put(prop, box(.12, 2.2, .3, 0xeeeeee)); put(prop, box(.12, .3, 2.2, 0xeeeeee));
    anim.push((t) => { ship.position.y = 5.6 + Math.sin(t * 1.2) * .3; ship.rotation.z = Math.sin(t * .9) * .03; prop.rotation.x = t * 14; });
    return g;
  };
  defs.arena = () => {
    const g = new THREE.Group(), R = 6.2;
    put(g, cyl(R + .5, R + .8, .8, 0xd9953a, 40), 0, .4);
    put(g, mesh(new THREE.CylinderGeometry(R, R, 3.2, 40, 1, true), 0xf0b64a, { side: THREE.DoubleSide }), 0, 1.6);
    const rim = put(g, mesh(new THREE.TorusGeometry(R, .28, 8, 40), 0xffe08a), 0, 3.25); rim.rotation.x = Math.PI / 2;
    put(g, cyl(R - .6, R - .6, 2.4, 0xe8c777, 40), 0, 1.2); put(g, cyl(R - 1.5, R - 1.5, 1.7, 0xdfb865, 40), 0, .85); put(g, cyl(R - 2.4, R - 2.4, 1, 0xd6a955, 40), 0, .5);
    put(g, cyl(R - 3.4, R - 3.4, .5, 0xf3dd9a, 40), 0, .55); put(g, cyl(1.3, 1.3, .06, 0xffc93a, 24, { emissive: 0x553300 }), 0, .83);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; put(g, box(.6, 4.3, .6, 0xffe9b0), Math.cos(a) * R, 2.15, Math.sin(a) * R); put(g, ball(.42, 0xffc93a, { emissive: 0x4a3000 }, 8), Math.cos(a) * R, 4.5, Math.sin(a) * R); }
    put(g, box(3.4, 3.6, 1.6, 0xf6c35a), 0, 1.8, R + .5); put(g, box(1.7, 2.5, .3, 0x4f301a), 0, 1.25, R + 1.35);
    const top = put(g, box(4, .4, 2, 0xd9953a), 0, 3.8, R + .5); top.rotation.x = .08;
    const fls = [];
    for (const a of [-.9, -.3, .3, .9]) { const x = Math.sin(a) * R * 1.02, z = -Math.cos(a) * R * 1.02; put(g, cyl(.06, .06, 2.4, 0x5a4030, 6), x, 5.4, z); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .9), mat(0xd62839, { side: THREE.DoubleSide })); f.position.set(x + .75, 6.2, z); g.add(f); fls.push(f); }
    anim.push((t) => fls.forEach((f, i) => { f.rotation.y = Math.sin(t * 3 + i) * .35; }));
    return g;
  };
  defs.shop = () => {
    const g = new THREE.Group();
    put(g, cyl(2.6, 2.9, 2.4, 0xfff0c8, 16), 0, 1.2);
    put(g, mesh(new THREE.SphereGeometry(2.75, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0xffc83a, { emissive: 0x3a2800 }), 0, 2.4);
    put(g, ball(.3, 0xfff0c8, {}, 8), 0, 5.2); put(g, box(1.3, 1.9, .2, 0x6b3f1e), 0, .95, 2.6);
    const aw = put(g, mesh(new THREE.BoxGeometry(3.6, .2, 1.8), mat(0xffffff, { map: stripeTex('#e53935', '#ffffff', 6) })), 0, 2.3, 3.2); aw.rotation.x = .35;
    put(g, box(1.2, 1, 1.2, 0xb07a3c), 2.4, .5, 3.4); put(g, box(1, .8, 1, 0xc28a46), -2.3, .4, 3.5); put(g, box(.9, .7, .9, 0xb07a3c), 2.5, 1.35, 3.3);
    const coin = put(g, cyl(.9, .9, .16, 0xffc93a, 20, { emissive: 0x6a4a00 }), 0, 6.6); coin.rotation.x = Math.PI / 2;
    anim.push((t) => { coin.rotation.z = t * 2; coin.position.y = 6.6 + Math.sin(t * 2) * .2; });
    return g;
  };
  defs.forge = () => {
    const g = new THREE.Group();
    put(g, box(3.8, 2.4, 3.2, 0x9a948c), 0, 1.2); const r = mesh(new THREE.ConeGeometry(3.2, 1.7, 4), 0x7a3f2a); r.rotation.y = Math.PI / 4; put(g, r, 0, 3.25);
    put(g, box(.9, 3.2, .9, 0x6e6860), 1.1, 3.4, -.8); put(g, box(1.2, .9, .12, 0xff7a1a, { emissive: 0xff5a00 }), -.6, 1.2, 1.62);
    put(g, box(1, .5, .6, 0x3a3f4a), 2.6, .65, 1.8); put(g, box(.4, .5, .4, 0x3a3f4a), 2.6, .25, 1.8);
    const puffs = []; for (let i = 0; i < 4; i++) { const p = ball(.45, 0xffffff, { transparent: true, opacity: .6 }, 8); p.position.set(1.1, 5, -.8); g.add(p); puffs.push(p); }
    anim.push((t) => puffs.forEach((p, i) => { const k = ((t * .35 + i / 4) % 1); p.position.y = 5 + k * 3; p.position.x = 1.1 + k * .8; p.scale.setScalar(.6 + k * 1.4); p.material.opacity = .6 * (1 - k); }));
    return g;
  };
  defs.events = () => {
    const g = new THREE.Group();
    put(g, cyl(4.7, 5.1, .7, 0xe8d3a0, 28), 0, .35); put(g, cyl(.75, .95, 4, 0xffffff, 12), 0, 2.7);
    put(g, cyl(5.5, 5.5, .3, 0x2d6fd6, 28), 0, 4.7);
    put(g, mesh(new THREE.ConeGeometry(5.6, 2.9, 24), mat(0xffffff, { map: stripes })), 0, 6.3); put(g, ball(.38, 0xffc93a, { emissive: 0x4a3000 }, 10), 0, 7.9);
    put(g, cyl(.05, .05, 1.6, 0x5a4030, 6), 0, 8.4); const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .8), mat(0xd62839, { side: THREE.DoubleSide })); fl.position.set(.7, 9, 0); g.add(fl);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; put(g, cyl(.14, .14, 4, 0xffd24a, 8), Math.cos(a) * 4.3, 2.7, Math.sin(a) * 4.3); }
    const ride = new THREE.Group(); g.add(ride); const cols = [0xff6a6a, 0x6ad0ff, 0xffd24a, 0x7ee07a];
    const hs = [];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, h = new THREE.Group(); h.position.set(Math.cos(a) * 3.1, 1.5, Math.sin(a) * 3.1); h.rotation.y = -a;
      put(h, box(1.5, .7, .5, cols[i % 4]), 0, 0, 0); put(h, box(.55, .6, .45, cols[i % 4]), .8, .5, 0); put(h, box(.12, 2.4, .12, 0xffffff), 0, .9, 0); ride.add(h); hs.push(h);
    }
    anim.push((t) => { ride.rotation.y = t * .5; hs.forEach((h, i) => { h.position.y = 1.5 + Math.sin(t * 2.2 + i * .8) * .35; }); fl.rotation.y = Math.sin(t * 3) * .35; });
    return g;
  };
  defs.portal = () => {
    const g = new THREE.Group();
    put(g, cyl(4.6, 5, .5, 0x8d9aa8, 8), 0, .25); put(g, cyl(3.6, 4, .45, 0x9aa8b8, 8), 0, .72);
    const ring = put(g, mesh(new THREE.TorusGeometry(2.8, .5, 10, 32), 0x7d8aa0), 0, 4.2);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; put(g, box(.34, .34, .34, 0x57d0ff, { emissive: 0x2aa6ea }), Math.cos(a) * 2.8, 4.2 + Math.sin(a) * 2.8, .38); }
    const tex = swirlTex(), disc = new THREE.Mesh(new THREE.CircleGeometry(2.55, 40), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .92, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    disc.position.set(0, 4.2, 0); g.add(disc);
    for (const sx of [-3.9, 3.9]) { put(g, cyl(.45, .6, 2.4, 0x7d8aa0, 6), sx, 1.9); put(g, mesh(new THREE.OctahedronGeometry(.5), 0x57d0ff, { emissive: 0x2aa6ea }), sx, 3.5); }
    const lt = new THREE.PointLight(0x4cc8ff, 14, 16); lt.position.set(0, 4.2, 2.2); g.add(lt);
    anim.push((t) => { tex.rotation = -t * 1.1; disc.scale.setScalar(1 + Math.sin(t * 3) * .02); ring.rotation.z = t * .1; });
    return g;
  };
  defs.yacht = () => {
    const g = new THREE.Group(), hull = new THREE.Group(); g.add(hull);
    put(hull, box(8, 1.4, 2.8, 0xffffff), 0, .7); put(hull, box(8.04, .22, 2.84, 0xd62839), 0, .3);
    const bow = mesh(new THREE.ConeGeometry(1.98, 3, 4), 0xffffff); bow.rotation.z = -Math.PI / 2; bow.rotation.x = Math.PI / 4; bow.scale.set(1, 1, .7); put(hull, bow, 5.5, .7);
    put(hull, box(6.2, 1, 2.4, 0xffffff), -.4, 1.9); put(hull, box(6.24, .3, 2.44, 0x2a4a8a), -.4, 1.95); put(hull, box(4, .9, 2, 0xffffff), -.8, 2.85); put(hull, box(4.04, .28, 2.04, 0x2a4a8a), -.8, 2.9);
    put(hull, cyl(.42, .5, 1.3, 0xd62839, 10), -1.6, 3.9); put(hull, cyl(.06, .06, 2.2, 0x777777, 6), 1.2, 4.2);
    const wake = mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .45, depthWrite: false })); wake.rotation.x = -Math.PI / 2; wake.scale.set(7, 3.4, 1); wake.position.y = .08; g.add(wake);
    anim.push((t) => { hull.position.y = Math.sin(t * 1.3) * .12; hull.rotation.z = Math.sin(t * 1.1) * .025; wake.material.opacity = .35 + .1 * Math.sin(t * 2); });
    return g;
  };

  BUILDINGS.forEach((b) => {
    const g = defs[b.key](); g.position.set(b.x, b.key === 'yacht' ? SEA_Y + .1 : b.key === 'tourney' ? SEA_Y + .7 : 0, b.z);
    if (b.key === 'hall') g.rotation.y = .5; if (b.key === 'guild') g.rotation.y = .35; if (b.key === 'yacht') g.rotation.y = .2; if (b.key === 'events') g.rotation.y = -.2; if (b.key === 'portal') g.rotation.y = -.5; if (b.key === 'forge') g.rotation.y = -.3;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = o.material.opacity > .8 && o.material.blending !== THREE.AdditiveBlending; o.receiveShadow = false; } });
    g.userData.key = b.key; g.userData.baseScale = 1; scene.add(g); byKey[b.key] = g; pick.push(g);
  });
  /* ao nước + ghế nhỏ */
  const pond = new THREE.Mesh(new THREE.CircleGeometry(3, 28), new THREE.MeshPhongMaterial({ color: 0x57c7f5, flatShading: true, shininess: 80 })); pond.rotation.x = -Math.PI / 2; pond.position.set(8.5, .06, 12.5); scene.add(pond);
  const pr = new THREE.Mesh(new THREE.TorusGeometry(3.05, .22, 6, 28), mat(0x9aa0a8)); pr.rotation.x = Math.PI / 2; pr.position.set(8.5, .1, 12.5); scene.add(pr);

  /* ---- cây, bụi, hoa, đá (rải ngẫu nhiên, tránh toà nhà và đường) ---- */
  const rnd = rngMaker(20261126), excl = BUILDINGS.filter((b) => b.x > -26 && b.key !== 'yacht').map((b) => ({ x: b.x, z: b.z, r: { arena: 8.5, hall: 5.5, guild: 7, carousel: 6.5, events: 7, portal: 6.5, shop: 4.6, forge: 4.4, tourney: 5 }[b.key] || 5 }));
  excl.push({ x: 8.5, z: 12.5, r: 4.4 });
  const okSpot = (x, z, pad) => pointInPoly(x, z, pts) && !excl.some((e) => Math.hypot(x - e.x, z - e.z) < e.r + pad) && !pathSegs.some(([a, b]) => distSeg(x, z, a, b) < 1.6 + pad) && pts.every((p) => Math.hypot(x - p.x, z - p.z) > 1.2);
  const spots = [];
  const backRing = Array.from({ length: 14 }, (_, i) => ({ x: -8 + i * 1.8 + (rnd() - .5), z: -11.4 + (rnd() - .5) * 1.4 }));
  backRing.forEach((s) => { if (okSpot(s.x, s.z, -4)) spots.push(s); });
  for (let i = 0; i < 700 && spots.length < 78; i++) { const x = -24 + rnd() * 47, z = -15 + rnd() * 34; if (okSpot(x, z, .3) && !spots.some((s) => Math.hypot(s.x - x, s.z - z) < 2.1)) spots.push({ x, z }); }
  const pine = spots.filter((_, i) => i % 3 !== 0), round = spots.filter((_, i) => i % 3 === 0);
  const inst = (geo, material, list, fn) => {
    const m = new THREE.InstancedMesh(geo, material, Math.max(1, list.length)), d = new THREE.Object3D(), col = new THREE.Color();
    list.forEach((s, i) => { const o = fn(s, i); d.position.set(s.x, o.y || 0, s.z); d.scale.setScalar(o.s); d.rotation.set(0, o.r || 0, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); col.set(o.c); m.setColorAt(i, col); });
    m.count = list.length; m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
  };
  const sz = (s) => .85 + ((Math.abs(s.x * 13.37 + s.z * 7.7) % 1) * .6);
  const green = (s, base) => { const c = new THREE.Color(base); c.offsetHSL((rnd() - .5) * .04, 0, (rnd() - .5) * .08); return c; };
  inst(new THREE.CylinderGeometry(.16, .24, 1.3, 6).translate(0, .65, 0), mat(0x8a5a30), spots, (s) => ({ s: sz(s), c: 0xffffff }));
  inst(new THREE.ConeGeometry(1.15, 2.4, 7).translate(0, 2, 0), mat(0xffffff), pine, (s) => ({ s: sz(s), c: green(s, 0x2f9a4a) }));
  inst(new THREE.ConeGeometry(.85, 1.9, 7).translate(0, 3.1, 0), mat(0xffffff), pine, (s) => ({ s: sz(s), c: green(s, 0x3cb458) }));
  inst(new THREE.IcosahedronGeometry(1.3, 0).translate(0, 2.3, 0), mat(0xffffff), round, (s) => ({ s: sz(s), c: green(s, 0x4cc058), r: s.x }));
  const small = [];
  for (let i = 0; i < 500 && small.length < 90; i++) { const x = -24 + rnd() * 47, z = -15 + rnd() * 34; if (okSpot(x, z, -.4)) small.push({ x, z }); }
  inst(new THREE.IcosahedronGeometry(.55, 0).translate(0, .3, 0), mat(0xffffff), small.slice(0, 40), (s) => ({ s: .7 + rnd() * .7, c: green(s, 0x3da84e) }));
  const fcol = [0xff6a8a, 0xffe14a, 0xffffff, 0xff9a3c];
  inst(new THREE.IcosahedronGeometry(.17, 0).translate(0, .2, 0), mat(0xffffff), small.slice(40), (s, i) => ({ s: 1, c: fcol[i % 4] }));
  const rocks = []; for (let i = 0; i < 14; i++) { const p = pts[Math.floor(rnd() * pts.length)]; const x = cen.x + (p.x - cen.x) * .96, z = cen.z + (p.z - cen.z) * .96; if (!excl.some((e) => Math.hypot(x - e.x, z - e.z) < e.r)) rocks.push({ x, z }); }
  inst(new THREE.DodecahedronGeometry(.8, 0).translate(0, .2, 0), mat(0xffffff), rocks, (s) => ({ s: .5 + rnd() * .9, c: 0x9a9ea6, r: rnd() * 6 }));

  /* ---- xa xa: đảo nhỏ, mây, chim ---- */
  [[-70, -46, 1.1], [62, -52, 1.4], [78, 34, .9], [-64, 52, 1]].forEach(([x, z, s]) => {
    const g = new THREE.Group(); put(g, cyl(5, 8, 3.4, 0xb98a55, 8), 0, 0); put(g, cyl(4.6, 5.2, .6, 0x72c94c, 8), 0, 1.8); put(g, ball(2.6, 0x4cc058, {}, 8), 0, 3.4); g.scale.setScalar(s); g.position.set(x, SEA_Y + .6, z); scene.add(g);
  });
  const clouds = [], cm = mat(0xffffff, { emissive: 0x888888 });
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group(), n = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) { const b = mesh(new THREE.IcosahedronGeometry(2 + rnd() * 1.6, 1), cm); b.position.set(k * 2.6 - n * 1.3, rnd() * .9, (rnd() - .5) * 1.4); b.scale.y = .62; g.add(b); }
    const north = i % 2 === 0; g.position.set(-110 + rnd() * 220, 5 + rnd() * 9, north ? -(30 + rnd() * 48) : 42 + rnd() * 28); g.userData.v = .4 + rnd() * .7; scene.add(g); clouds.push(g);
  }
  anim.push((t, dt) => clouds.forEach((c) => { c.position.x += c.userData.v * dt; if (c.position.x > 115) c.position.x = -115; }));
  const birds = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group(), wm = mat(0xffffff, { side: THREE.DoubleSide }), mk = (s) => { const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, s * 1.3, 0, -.25, s * 1.3, 0, .25], 3)); gm.computeVertexNormals(); return gm; };
    const l = new THREE.Mesh(mk(-1), wm), r = new THREE.Mesh(mk(1), wm); g.add(l, r); g.scale.setScalar(1.1); g.userData = { l, r, a: i * 1.1, rad: 9 + i * 1.6, cx: 33, cz: -16 }; scene.add(g); birds.push(g);
  }
  anim.push((t) => birds.forEach((b) => { const u = b.userData, a = u.a + t * (.35 - u.rad * .008); b.position.set(u.cx + Math.cos(a) * u.rad, 13 + Math.sin(t * .8 + u.a) * .8, u.cz + Math.sin(a) * u.rad * .7); b.rotation.y = -a - Math.PI / 2 * 0; const f = Math.sin(t * 9 + u.a) * .5; u.l.rotation.z = f; u.r.rotation.z = -f; }));

  /* ---- nhãn ---- */
  const lblBox = wrap.querySelector('#isl-lbl'), labels = {};
  BUILDINGS.forEach((b) => {
    const d = document.createElement('div'); d.className = 'lbl' + (b.soon ? ' soon' : ''); d.dataset.k = b.key; d.innerHTML = `<span>${b.label}</span>${b.soon ? '<i>sắp ra mắt</i>' : ''}<em class="dot hidden"></em>`;
    d.addEventListener('click', () => { if (!isBlocked()) onPick(b.key); }); d.addEventListener('mouseenter', () => { hover = b.key; }); d.addEventListener('mouseleave', () => { if (hover === b.key) hover = null; });
    lblBox.appendChild(d); labels[b.key] = d;
  });

  /* ---- chế độ camera và vòng lặp ---- */
  let mode = 'off', hover = null, running = false, raf = 0, last = 0, T = 0, snap = true, W = 1, H = 1, fresh = true;
  const camPos = new THREE.Vector3(0, 60, 60), camTgt = new THREE.Vector3(0, 0, 5), goalP = new THREE.Vector3(), goalT = new THREE.Vector3(), tmp = new THREE.Vector3();
  function resize() {
    W = innerWidth; H = innerHeight; renderer.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  function goals() {
    if (mode === 'login') { const a = T * .07 + .6; goalP.set(Math.sin(a) * 66, 17 + Math.sin(T * .2) * 2.5, Math.cos(a) * 66); goalT.set(0, 3, 2); }
    else { const z = Math.max(1, 58 / (34.5 * camera.aspect)); goalP.set(0, 40 * z, 5 + 35 * z); goalT.set(0, 0, 5); }
  }
  const ray = new THREE.Raycaster(), mp = new THREE.Vector2();
  function hit(e) {
    const r = renderer.domElement.getBoundingClientRect(); mp.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mp, camera); const h = ray.intersectObjects(pick, true)[0]; if (!h) return null;
    let o = h.object; while (o && !o.userData.key) o = o.parent; return o ? o.userData.key : null;
  }
  const cv = renderer.domElement;
  cv.addEventListener('pointermove', (e) => { if (mode === 'home' && !isBlocked()) hover = hit(e); else hover = null; });
  cv.addEventListener('pointerleave', () => { hover = null; });
  cv.addEventListener('click', (e) => { if (mode !== 'home' || isBlocked()) return; const k = hit(e); if (k) onPick(k); });

  function placeLabels() {
    for (const b of BUILDINGS) {
      const d = labels[b.key]; if (mode !== 'home') { d.style.display = 'none'; continue; }
      tmp.set(b.x, b.ay, b.z).project(camera); const vis = tmp.z < 1;
      d.style.display = vis ? '' : 'none'; d.style.left = ((tmp.x + 1) / 2 * W).toFixed(1) + 'px'; d.style.top = ((1 - tmp.y) / 2 * H).toFixed(1) + 'px';
      d.classList.toggle('hov', hover === b.key);
    }
  }
  function loop(now) {
    raf = requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000); last = now; T += dt;
    goals(); if (snap) { camPos.copy(goalP); camTgt.copy(goalT); snap = false; } else { const k = 1 - Math.exp(-dt * 2.4); camPos.lerp(goalP, k); camTgt.lerp(goalT, k); }
    camera.position.copy(camPos); camera.lookAt(camTgt);
    for (let i = 0; i < sp.count; i++) { const x = sx0[i], z = sz0[i]; sp.setY(i, Math.sin(x * .16 + T * 1.1) * .07 + Math.cos(z * .13 + T * 1.4) * .06 + Math.sin((x + z) * .07 + T * .6) * .05); }
    sp.needsUpdate = true;
    for (const f of anim) f(T, dt);
    for (const g of pick) { const want = hover === g.userData.key ? 1.05 : 1; g.userData.baseScale += (want - g.userData.baseScale) * Math.min(1, dt * 12); g.scale.setScalar(g.userData.baseScale); }
    cv.style.cursor = hover ? 'pointer' : '';
    placeLabels(); renderer.render(scene, camera);
  }
  return {
    setMode(m, instant) {
      if (m === 'off') { mode = 'off'; hover = null; wrap.style.display = 'none'; if (running) { cancelAnimationFrame(raf); running = false; } return; }
      const was = mode; mode = m; wrap.style.display = ''; wrap.classList.toggle('login', m === 'login');
      if (instant || fresh || was === 'off' && m === 'login') snap = true; fresh = false;
      if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(loop); }
    },
    setHighlight(key) { for (const k of Object.keys(labels)) labels[k].classList.toggle('hl', k === key); },
    setBadges(o) { for (const k of Object.keys(labels)) { const n = o[k] || 0, e = labels[k].querySelector('.dot'); e.textContent = n; e.classList.toggle('hidden', !n); } },
    get mode() { return mode; }
  };
}
