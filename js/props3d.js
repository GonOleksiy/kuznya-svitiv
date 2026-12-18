// Низькополігональні 3D-предмети для карти, зібрані з простих фігур Three.js.
// 1 одиниця = 1 клітинка (5 футів). Усі геометрії й матеріали спільні — так швидше.
// Детальніші моделі (дерева, каміння, бочки, колодязь…) зроблені в Blender: assets/models/props.glb
// (генерує tools/make_models.py). Меблі й декор — із CC0-паків Kenney, KayKit і Quaternius: assets/models/kit_*.glb
// і каталог kits.json (генерує tools/import_packs.py). Поки файл не завантажився — малюємо прості фігури нижче.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const Q = new URL(import.meta.url).search;
const MODELS_URL = new URL(`../assets/models/props.glb${Q}`, import.meta.url).href;
const KITS_URL = new URL(`../assets/models/kits.json${Q}`, import.meta.url).href;
const kitUrl = (k) => new URL(`../assets/models/kit_${k}.glb${Q}`, import.meta.url).href;
let models = null;      // назва → геометрія (власні моделі й моделі з наборів)
let modelsLoading = null;
let catalog = {};       // id → { kit, cat, label, size: [x, глибина, висота], light? } — моделі зі сторонніх CC0-паків
const kitState = new Map(); // набір → 'loading' | 'ok' | 'fail'
const kitListeners = new Set();
let kitTimer = 0;
const VCOL = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
VCOL.userData.shared = true;

// Геометрії з GLB: позиції можуть бути стиснуті в int16 (tools/quantize_glb.py) — розпаковуємо у float з масштабом вузла
function collect(gltf, m) {
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    const pos = g.getAttribute('position');
    if (!(pos.array instanceof Float32Array) || o.scale.x !== 1) {
      const f = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        f[i * 3] = pos.getX(i) * o.scale.x;
        f[i * 3 + 1] = pos.getY(i) * o.scale.y;
        f[i * 3 + 2] = pos.getZ(i) * o.scale.z;
      }
      g.setAttribute('position', new THREE.BufferAttribute(f, 3));
    }
    g.userData.shared = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
    m.set(o.name, g);
  });
}

export function loadPropModels() {
  if (!modelsLoading) {
    const own = new GLTFLoader().loadAsync(MODELS_URL).then((gltf) => {
      const m = new Map();
      collect(gltf, m);
      // набори (kit_*.glb) могли довантажитись раніше — не затираємо їх
      if (models) {
        for (const [k, g] of m) { if (!models.has(k)) models.set(k, g); }
        kitListeners.forEach((fn) => fn('props'));
      } else models = m;
      return m.size > 0;
    }).catch((e) => {
      console.warn('3D-моделі не завантажились, лишаю прості фігури', e);
      return false;
    });
    const cat = fetch(KITS_URL).then((r) => (r.ok ? r.json() : { models: {} })).then((j) => { catalog = j.models || {}; }).catch(() => {});
    modelsLoading = Promise.all([own, cat]).then(([ok]) => ok);
  }
  return modelsLoading;
}

// Набори моделей (меблі, цвинтар, зима…) вантажаться лише тоді, коли їх уперше попросила карта
function requestKit(kit) {
  if (kitState.has(kit)) return;
  kitState.set(kit, 'loading');
  new GLTFLoader().loadAsync(kitUrl(kit)).then((gltf) => {
    if (!models) models = new Map();
    collect(gltf, models);
    kitState.set(kit, 'ok');
    clearTimeout(kitTimer);
    kitTimer = setTimeout(() => kitListeners.forEach((fn) => fn(kit)), 60);
  }).catch((e) => {
    kitState.set(kit, 'fail');
    console.warn(`Набір моделей «${kit}» не завантажився`, e);
  });
}
// fn викликається, коли довантажився новий набір — карту варто перебудувати
export function onKitLoaded(fn) { kitListeners.add(fn); }
export const getCatalog = () => catalog;
export const kitsReady = () => Object.keys(catalog).length > 0;
// Розмір предмета в клітинках з урахуванням повороту (для редактора)
export function footprint(id, rot = 0) {
  const c = catalog[id];
  if (!c) return { w: 1, h: 1 };
  let w = Math.max(1, Math.round(c.size[0] - 0.1)), h = Math.max(1, Math.round(c.size[1] - 0.1));
  if (rot % 2) [w, h] = [h, w];
  return { w, h };
}

// Ці типи малюються в 3D; решта (килими, кістки, квіти, міст) лишаються на підлозі
export const PROP3D = new Set([
  'barrel', 'crate', 'chest', 'sack', 'rubble', 'rock', 'pillar', 'table', 'chair', 'counter',
  'fireplace', 'stove', 'bed', 'mushroom', 'crystal', 'campfire', 'log', 'bush', 'well', 'altar', 'statue', 'tree', 'stairs', 'obj',
  'torch', 'banner', 'shelf', 'candles', 'weapons', 'cage', 'coffin', 'grave', 'tent', 'cart', 'anvil', 'cauldron', 'stump', 'lantern', 'key',
  'knick', 'sign',
]);
// Що висить на стіні або стоїть упритул (розвертаємо обличчям до кімнати й притискаємо до стіни)
const WALL_HUG = new Set(['torch', 'banner', 'shelf', 'fireplace', 'stove']);
// face — куди «дивиться» предмет: s = +z, e = +x, n = -z, w = -x. FACE_WALL — де тоді стіна позаду
const FACE_A = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };
const FACE_WALL = { s: [0, -1], n: [0, 1], e: [-1, 0], w: [1, 0] };
// Моделі, в яких «перед» не +z (у чвертях оберту)
const FRONT = {};
export const KEY_HEX = { copper: '#d9783a', silver: '#d8e2ea', gold: '#ffd23f', iron: '#8c96a0' };

const mats = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!mats.has(key)) {
    const m = new THREE.MeshLambertMaterial({ color, flatShading: true, ...opts });
    m.userData.shared = true; // спільний — не знищувати при перебудові карти
    mats.set(key, m);
  }
  return mats.get(key);
}
const glow = (color) => mat(color, { emissive: color, emissiveIntensity: 1 });
// Темніший відтінок для кожної наступної сходинки вниз
const shadeHex = (hex, i) => `#${new THREE.Color(hex).multiplyScalar(1 - i * 0.18).getHexString()}`;

const geos = new Map();
function geo(key, make) {
  if (!geos.has(key)) {
    const g = make();
    g.userData.shared = true;
    geos.set(key, g);
  }
  return geos.get(key);
}

const WOOD = '#8a5a2e', WOOD_DARK = '#5c3a1c', WOOD_LIGHT = '#a8743f', STONE = '#8b8781', STONE_DARK = '#5e5a55', GOLD = '#d4a63a';

function mesh(g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}
const box = (w, h, d) => geo(`box${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt, rb, h, seg = 10) => geo(`cyl${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));

// Детермінований "випадок" за координатами, щоб предмети не змінювались при перебудові
const hash = (x, y, k = 0) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/* ---------------- Окремі предмети ---------------- */
const BUILD = {
  barrel() {
    const g = new THREE.Group();
    const body = geo('barrel', () => {
      const pts = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(0.24 + Math.sin(t * Math.PI) * 0.06, t * 0.55)); }
      return new THREE.LatheGeometry(pts, 12);
    });
    g.add(mesh(body, mat(WOOD)));
    for (const y of [0.1, 0.45]) g.add(mesh(cyl(0.29, 0.29, 0.04, 12), mat('#3b3b3b'), 0, y, 0));
    g.add(mesh(cyl(0.25, 0.25, 0.02, 12), mat(WOOD_LIGHT), 0, 0.55, 0));
    return g;
  },
  crate() {
    const g = new THREE.Group();
    g.add(mesh(box(0.62, 0.55, 0.62), mat('#a37a48'), 0, 0.275, 0));
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) g.add(mesh(box(0.06, 0.57, 0.06), mat(WOOD_DARK), x, 0.285, z));
    return g;
  },
  chest() {
    const g = new THREE.Group();
    g.add(mesh(box(0.66, 0.32, 0.44), mat('#6b3f1f'), 0, 0.16, 0));
    const lid = geo('chestlid', () => new THREE.CylinderGeometry(0.22, 0.22, 0.66, 10, 1, false, 0, Math.PI));
    g.add(mesh(lid, mat('#7a4924'), 0, 0.32, 0, 0, 0, Math.PI / 2));
    g.add(mesh(box(0.08, 0.56, 0.46), mat(GOLD), 0, 0.27, 0));
    g.add(mesh(box(0.1, 0.1, 0.05), mat('#f2d06b'), 0, 0.3, 0.24));
    return g;
  },
  sack() {
    const g = new THREE.Group();
    const s = mesh(geo('sack', () => new THREE.IcosahedronGeometry(0.26, 1)), mat('#c9b38a'), 0, 0.22, 0);
    s.scale.set(1, 0.9, 0.85);
    g.add(s);
    g.add(mesh(cyl(0.05, 0.09, 0.12, 6), mat('#a8916a'), 0, 0.47, 0));
    return g;
  },
  rock(p) {
    const g = new THREE.Group();
    const r = mesh(geo('rock', () => new THREE.DodecahedronGeometry(0.33, 0)), mat(STONE), 0, 0.18, 0, hash(p.x, p.y) * 3, hash(p.x, p.y, 1) * 3, 0);
    r.scale.set(1, 0.6 + hash(p.x, p.y, 2) * 0.4, 0.9);
    g.add(r);
    return g;
  },
  rubble(p) {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const s = 0.1 + hash(p.x, p.y, i) * 0.1;
      const r = mesh(geo('rubble', () => new THREE.DodecahedronGeometry(1, 0)), mat(i % 2 ? STONE : STONE_DARK),
        (hash(p.x, p.y, i + 5) - 0.5) * 0.6, s * 0.6, (hash(p.x, p.y, i + 9) - 0.5) * 0.6, i, i * 2, 0);
      r.scale.setScalar(s);
      g.add(r);
    }
    return g;
  },
  pillar() {
    const g = new THREE.Group();
    g.add(mesh(box(0.8, 0.14, 0.8), mat(STONE_DARK), 0, 0.07, 0));
    g.add(mesh(cyl(0.27, 0.3, 1.5, 12), mat('#a39e96'), 0, 0.89, 0));
    g.add(mesh(box(0.74, 0.14, 0.74), mat(STONE_DARK), 0, 1.71, 0));
    return g;
  },
  table(p) {
    const g = new THREE.Group();
    const w = (p.w || 1), d = (p.h || 1);
    if (w > 1 || d > 1) {
      const tw = w - 0.2, td = d - 0.25;
      g.add(mesh(box(tw, 0.07, td), mat(WOOD), 0, 0.45, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(box(0.07, 0.42, 0.07), mat(WOOD_DARK), sx * (tw / 2 - 0.08), 0.21, sz * (td / 2 - 0.08)));
    } else {
      g.add(mesh(cyl(0.4, 0.4, 0.06, 14), mat(WOOD), 0, 0.45, 0));
      g.add(mesh(cyl(0.06, 0.08, 0.42, 8), mat(WOOD_DARK), 0, 0.21, 0));
      g.add(mesh(cyl(0.22, 0.22, 0.04, 10), mat(WOOD_DARK), 0, 0.02, 0));
      g.add(mesh(cyl(0.05, 0.04, 0.1, 8), mat('#d9c9a0'), 0.12, 0.53, 0.05)); // кухоль
    }
    return g;
  },
  chair(p) {
    const g = new THREE.Group();
    g.add(mesh(box(0.34, 0.05, 0.34), mat(WOOD_LIGHT), 0, 0.27, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(box(0.04, 0.27, 0.04), mat(WOOD_DARK), sx * 0.14, 0.135, sz * 0.14));
    g.add(mesh(box(0.34, 0.3, 0.04), mat(WOOD_LIGHT), 0, 0.44, -0.15));
    g.rotation.y = Math.floor(hash(p.x, p.y) * 4) * (Math.PI / 2);
    return g;
  },
  counter(p) {
    const g = new THREE.Group();
    const w = (p.w || 1) - 0.1, d = (p.h || 1) - 0.3;
    g.add(mesh(box(w, 0.5, d), mat('#5e3a1d'), 0, 0.25, 0));
    g.add(mesh(box(w + 0.06, 0.06, d + 0.08), mat(WOOD_LIGHT), 0, 0.53, 0));
    for (let i = 0; i < (p.w || 1); i++) g.add(mesh(cyl(0.05, 0.04, 0.1, 8), mat('#d9c9a0'), -w / 2 + 0.5 + i, 0.61, 0));
    return g;
  },
  fireplace() {
    const g = new THREE.Group();
    g.add(mesh(box(0.9, 0.9, 0.6), mat(STONE), 0, 0.45, -0.1));
    g.add(mesh(box(0.5, 0.45, 0.3), mat('#1e140e'), 0, 0.25, 0.08));
    g.add(mesh(geo('flame', () => new THREE.ConeGeometry(0.12, 0.3, 6)), glow('#ff8a1e'), 0, 0.17, 0.12));
    g.add(mesh(geo('flame2', () => new THREE.ConeGeometry(0.07, 0.2, 6)), glow('#ffd24a'), 0.08, 0.12, 0.15));
    g.add(mesh(box(1.0, 0.08, 0.7), mat(STONE_DARK), 0, 0.94, -0.1));
    g.userData.light = { color: 0xff8a2a, intensity: 1.6, distance: 4, y: 0.4 };
    return g;
  },
  stove() {
    const g = BUILD.fireplace();
    g.add(mesh(cyl(0.18, 0.15, 0.2, 10), mat('#2b2b2b'), 0, 1.08, -0.1));
    return g;
  },
  bed(p) {
    const g = new THREE.Group();
    const len = Math.max(p.w || 1, p.h || 1);
    const d = len > 1 ? len - 0.15 : 0.9;
    if (!p.face && (p.w || 1) > (p.h || 1)) g.rotation.y = Math.PI / 2;
    g.add(mesh(box(0.7, 0.25, d), mat(WOOD_DARK), 0, 0.125, 0));
    g.add(mesh(box(0.64, 0.08, d - 0.25), mat('#3d5a99'), 0, 0.29, 0.1));
    g.add(mesh(box(0.5, 0.1, 0.2), mat('#f1ece0'), 0, 0.31, -d / 2 + 0.15));
    return g;
  },
  mushroom(p) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const x = (hash(p.x, p.y, i) - 0.5) * 0.5, z = (hash(p.x, p.y, i + 3) - 0.5) * 0.5, s = 0.6 + hash(p.x, p.y, i + 6) * 0.6;
      const stem = mesh(cyl(0.03 * s, 0.04 * s, 0.16 * s, 6), mat('#efe6d2'), x, 0.08 * s, z);
      const cap = mesh(geo('cap', () => new THREE.SphereGeometry(0.1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2)), glow('#45c4d8'), x, 0.15 * s, z);
      cap.scale.setScalar(s);
      g.add(stem, cap);
    }
    return g;
  },
  crystal(p) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const c = mesh(geo('crystal', () => new THREE.OctahedronGeometry(0.14, 0)), mat('#a882ff', { emissive: '#6a3fd0', emissiveIntensity: 0.6 }),
        (i - 1) * 0.15, 0.2 + i * 0.05, (hash(p.x, p.y, i) - 0.5) * 0.2, 0, i, (i - 1) * 0.3);
      c.scale.set(0.8, 2 + i * 0.4, 0.8);
      g.add(c);
    }
    g.userData.light = { color: 0x9c6cff, intensity: 0.6, distance: 2.5, y: 0.4 };
    return g;
  },
  campfire() {
    const g = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const s = mesh(geo('stone', () => new THREE.DodecahedronGeometry(0.08, 0)), mat(STONE), Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3, i, i, 0);
      g.add(s);
    }
    for (let i = 0; i < 3; i++) g.add(mesh(cyl(0.035, 0.035, 0.45, 6), mat(WOOD_DARK), 0, 0.06, 0, Math.PI / 2, (i * Math.PI) / 3, 0));
    g.add(mesh(geo('flameB', () => new THREE.ConeGeometry(0.15, 0.42, 6)), glow('#ff7a1a'), 0, 0.25, 0));
    g.add(mesh(geo('flameS', () => new THREE.ConeGeometry(0.08, 0.28, 6)), glow('#ffd84a'), 0.05, 0.2, 0.04));
    g.userData.light = { color: 0xff8a2a, intensity: 2, distance: 5, y: 0.5 };
    return g;
  },
  log(p) {
    const g = new THREE.Group();
    g.add(mesh(cyl(0.13, 0.13, 0.9, 8), mat('#6b4423'), 0, 0.13, 0, 0, 0, Math.PI / 2));
    g.rotation.y = p.rot || 0;
    return g;
  },
  bush(p) {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const s = 0.18 + hash(p.x, p.y, i) * 0.12;
      const b = mesh(geo('bush', () => new THREE.IcosahedronGeometry(1, 0)), mat(i % 2 ? '#3f6e2c' : '#4f8a36'),
        (hash(p.x, p.y, i + 4) - 0.5) * 0.4, s * 0.9, (hash(p.x, p.y, i + 8) - 0.5) * 0.4);
      b.scale.setScalar(s);
      g.add(b);
    }
    return g;
  },
  well() {
    const g = new THREE.Group();
    const ring = geo('wellring', () => new THREE.CylinderGeometry(0.42, 0.42, 0.5, 12, 1, true));
    const m = mat(STONE).clone(); m.side = THREE.DoubleSide;
    g.add(mesh(ring, m, 0, 0.25, 0));
    g.add(mesh(cyl(0.38, 0.38, 0.02, 12), mat('#1d3d55'), 0, 0.2, 0));
    for (const x of [-0.38, 0.38]) g.add(mesh(box(0.06, 1.0, 0.06), mat(WOOD_DARK), x, 0.5, 0));
    g.add(mesh(geo('wellroof', () => new THREE.ConeGeometry(0.6, 0.35, 4)), mat('#7a3a2a'), 0, 1.15, 0, 0, Math.PI / 4, 0));
    return g;
  },
  altar(p) {
    const g = new THREE.Group();
    const w = (p.w || 1) - 0.15;
    g.add(mesh(box(w, 0.5, 0.6), mat('#5b5560'), 0, 0.25, 0));
    g.add(mesh(box(w + 0.1, 0.06, 0.7), mat('#47424c'), 0, 0.53, 0));
    g.add(mesh(box(w * 0.8, 0.01, 0.2), mat('#8b1e2b'), 0, 0.565, 0));
    for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) {
      g.add(mesh(cyl(0.03, 0.03, 0.16, 6), mat('#efe6d2'), x, 0.64, -0.18));
      g.add(mesh(geo('candle', () => new THREE.ConeGeometry(0.025, 0.06, 5)), glow('#ffcc55'), x, 0.75, -0.18));
    }
    g.userData.light = { color: 0xffb347, intensity: 0.8, distance: 3, y: 0.9 };
    return g;
  },
  statue() {
    const g = new THREE.Group();
    g.add(mesh(box(0.7, 0.3, 0.7), mat(STONE_DARK), 0, 0.15, 0));
    g.add(mesh(geo('statuebody', () => new THREE.CapsuleGeometry(0.18, 0.7, 4, 8)), mat('#a9a7ad'), 0, 0.85, 0));
    g.add(mesh(geo('statuehead', () => new THREE.IcosahedronGeometry(0.13, 1)), mat('#b8b6bc'), 0, 1.42, 0));
    return g;
  },
  // Сходи між поверхами: up — проліт угору, down — отвір униз. Над ними світиться стрілка-підказка.
  stairs(p) {
    const g = new THREE.Group();
    const up = p.dir !== 'down';
    if (up) {
      // Гвинтові дерев'яні сходи до стелі: стовп, клиноподібні сходинки по колу, поручень на стійках
      const N = 14, H = 2.3, R = 0.46, turn = Math.PI * 1.75;
      g.add(mesh(cyl(0.07, 0.07, H + 0.1, 8), mat(WOOD_DARK), 0, (H + 0.1) / 2, 0));
      for (let i = 0; i < N; i++) {
        const a = (i / N) * turn, y = (i + 1) * (H / N);
        const st = mesh(box(R, 0.06, 0.26), mat(i % 2 ? '#8a6440' : '#7a5636'), Math.cos(a) * R / 2, y - 0.03, -Math.sin(a) * R / 2, 0, a, 0);
        g.add(st);
        if (i % 2 === 0) g.add(mesh(box(0.035, 0.55, 0.035), mat(WOOD_DARK), Math.cos(a) * (R - 0.02), y + 0.27, -Math.sin(a) * (R - 0.02)));
      }
    } else {
      g.add(mesh(box(0.96, 0.04, 0.96), mat('#0d0a08'), 0, 0.02, 0));
      for (let i = 0; i < 4; i++) g.add(mesh(box(0.8, 0.03, 0.16), mat(shadeHex('#6a655e', i)), 0, 0.03, 0.3 - i * 0.2));
      for (const [x, z, w, d] of [[0, -0.48, 1, 0.08], [0, 0.48, 1, 0.08], [-0.48, 0, 0.08, 1], [0.48, 0, 0.08, 1]]) g.add(mesh(box(w, 0.12, d), mat(STONE_DARK), x, 0.06, z));
    }
    const arrow = mesh(geo(up ? 'arrowUp' : 'arrowDown', () => new THREE.ConeGeometry(0.14, 0.26, 4)), glow(up ? '#ffd54a' : '#5fd0ff'), 0, up ? 2.55 : 0.45, 0, up ? 0 : Math.PI, 0, 0);
    arrow.castShadow = false;
    g.add(arrow);
    g.userData.noRandomTurn = true;
    return g;
  },
  torch(p, wall) {
    const g = new THREE.Group();
    g.add(mesh(cyl(0.03, 0.025, wall ? 0.35 : 1.0, 6), mat(WOOD_DARK), 0, wall ? 0.75 : 0.5, 0, wall ? 0.35 : 0, 0, 0));
    const f = mesh(geo('flameS', () => new THREE.ConeGeometry(0.08, 0.28, 6)), glow('#ffb03a'), 0, wall ? 1.0 : 1.1, wall ? 0.06 : 0);
    f.castShadow = false;
    g.add(f);
    g.userData.light = { color: 0xff9a3a, intensity: 1.3, distance: 4.5, y: 1.0 };
    return g;
  },
  banner() {
    const g = new THREE.Group();
    g.add(mesh(box(0.5, 0.9, 0.03), mat('#8b1e2b'), 0, 1.0, 0));
    g.add(mesh(box(0.56, 0.04, 0.05), mat(WOOD_DARK), 0, 1.46, 0));
    return g;
  },
  shelf() {
    const g = new THREE.Group();
    g.add(mesh(box(0.9, 1.1, 0.3), mat(WOOD_DARK), 0, 0.55, 0));
    for (const y of [0.3, 0.65, 0.95]) g.add(mesh(box(0.8, 0.12, 0.2), mat('#a0683a'), 0, y, 0.03));
    return g;
  },
  candles() {
    const g = new THREE.Group();
    g.add(mesh(cyl(0.03, 0.08, 0.9, 6), mat('#3b3b3b'), 0, 0.45, 0));
    for (const x of [-0.12, 0, 0.12]) {
      g.add(mesh(cyl(0.025, 0.025, 0.12, 6), mat('#efe6d2'), x, 0.96, 0));
      g.add(mesh(geo('candle', () => new THREE.ConeGeometry(0.025, 0.06, 5)), glow('#ffcc55'), x, 1.05, 0));
    }
    g.userData.light = { color: 0xffb347, intensity: 0.8, distance: 3, y: 1.0 };
    return g;
  },
  weapons() {
    const g = new THREE.Group();
    g.add(mesh(box(0.8, 0.06, 0.25), mat(WOOD_DARK), 0, 0.5, 0));
    for (const x of [-0.25, 0, 0.25]) g.add(mesh(box(0.04, 0.9, 0.04), mat('#b8bcc4'), x, 0.6, 0));
    return g;
  },
  cage() {
    const g = new THREE.Group();
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3], [0, -0.3], [0, 0.3], [-0.3, 0], [0.3, 0]]) g.add(mesh(box(0.04, 0.8, 0.04), mat('#4a4a4f'), x, 0.4, z));
    g.add(mesh(box(0.66, 0.06, 0.66), mat('#3a3a3f'), 0, 0.82, 0));
    return g;
  },
  coffin() {
    const g = new THREE.Group();
    g.add(mesh(box(0.42, 0.3, 0.85), mat('#4a2e1a'), 0, 0.15, 0));
    g.add(mesh(box(0.06, 0.02, 0.4), mat('#c9a14a'), 0, 0.31, -0.1));
    return g;
  },
  grave() {
    const g = new THREE.Group();
    g.add(mesh(box(0.5, 0.7, 0.14), mat(STONE), 0, 0.35, -0.2));
    g.add(mesh(box(0.5, 0.08, 0.7), mat('#5a4a36'), 0, 0.04, 0.1));
    return g;
  },
  tent(p) {
    const g = new THREE.Group();
    const t = mesh(geo('tent', () => new THREE.ConeGeometry(0.9, 1.2, 4)), mat('#9a7a4a'), 0, 0.6, 0, 0, Math.PI / 4, 0);
    t.scale.set(((p.w || 2) / 2), 1, ((p.h || 2) / 2));
    g.add(t);
    return g;
  },
  cart(p) {
    const g = new THREE.Group();
    const d = (p.h || 2) - 0.3;
    g.add(mesh(box(0.8, 0.35, d), mat(WOOD), 0, 0.45, 0));
    for (const x of [-0.45, 0.45]) g.add(mesh(cyl(0.25, 0.25, 0.06, 10), mat(WOOD_DARK), x, 0.25, 0, 0, 0, Math.PI / 2));
    return g;
  },
  anvil() {
    const g = new THREE.Group();
    g.add(mesh(cyl(0.2, 0.25, 0.35, 8), mat(WOOD_DARK), 0, 0.17, 0));
    g.add(mesh(box(0.5, 0.15, 0.22), mat('#3b3d42'), 0, 0.42, 0));
    return g;
  },
  cauldron() {
    const g = new THREE.Group();
    g.add(mesh(geo('cauldron', () => new THREE.SphereGeometry(0.3, 10, 6, 0, Math.PI * 2, Math.PI / 2.5, Math.PI / 1.6)), mat('#2b2b2e'), 0, 0.32, 0));
    g.add(mesh(cyl(0.25, 0.25, 0.02, 10), glow('#5dbb4a'), 0, 0.4, 0));
    return g;
  },
  stump() {
    const g = new THREE.Group();
    g.add(mesh(cyl(0.22, 0.28, 0.3, 8), mat('#6b4423'), 0, 0.15, 0));
    g.add(mesh(cyl(0.2, 0.2, 0.02, 8), mat('#c9a06a'), 0, 0.31, 0));
    return g;
  },
  lantern() {
    const g = new THREE.Group();
    g.add(mesh(cyl(0.04, 0.05, 1.5, 6), mat('#2b2b2e'), 0, 0.75, 0));
    g.add(mesh(box(0.16, 0.2, 0.16), glow('#ffd27a'), 0, 1.55, 0));
    g.userData.light = { color: 0xffc070, intensity: 1.2, distance: 4.5, y: 1.5 };
    return g;
  },
  // Ключ, що лежить на підлозі: світиться кольором замка, який він відмикає
  key(p) {
    const g = new THREE.Group();
    const c = KEY_HEX[p.c] || KEY_HEX.copper;
    const m = mat(c, { emissive: c, emissiveIntensity: 0.55 });
    const k = new THREE.Group();
    k.add(mesh(geo('keyRing', () => new THREE.TorusGeometry(0.08, 0.025, 6, 12)), m, -0.12, 0, 0));
    k.add(mesh(box(0.24, 0.035, 0.035), m, 0.06, 0, 0));
    k.add(mesh(box(0.035, 0.08, 0.035), m, 0.15, -0.04, 0));
    k.add(mesh(box(0.035, 0.06, 0.035), m, 0.1, -0.03, 0));
    k.position.y = 0.3;
    k.rotation.set(0.3, hash(p.x, p.y) * 6, 0);
    k.userData.spin = true;
    g.add(k);
    g.userData.light = { color: new THREE.Color(c).getHex(), intensity: 0.5, distance: 1.8, y: 0.35 };
    g.userData.noRandomTurn = true;
    return g;
  },
  // Поки набір моделей вантажиться — напівпрозора «коробка» на місці предмета
  knick(p) {
    const g = (KNICK[p.m] || KNICK.jar)(p);
    g.userData.noRandomTurn = !!p.sh;
    return g;
  },
  // Вивіска на кронштейні: стоїть у клітинці стіни біля дверей, висить назовні (перед = +z)
  sign(p) {
    const g = new THREE.Group(), iron = mat('#2e2a26');
    g.add(mesh(box(0.05, 0.05, 0.62), iron, 0, 1.62, 0.78));
    g.add(mesh(box(0.03, 0.3, 0.03), iron, 0, 1.5, 0.52));
    g.add(mesh(box(0.02, 0.02, 0.3), iron, 0, 1.4, 0.64, -0.8, 0, 0));
    for (const z of [0.66, 0.98]) g.add(mesh(box(0.01, 0.08, 0.01), iron, 0, 1.56, z));
    g.add(mesh(box(0.04, 0.4, 0.42), [signMat(p.m), signMat(p.m), mat(WOOD_DARK), mat(WOOD_DARK), mat(WOOD_DARK), mat(WOOD_DARK)], 0, 1.32, 0.82));
    g.userData.noRandomTurn = true;
    return g;
  },
  obj(p) {
    const g = new THREE.Group();
    const c = catalog[p.m];
    const w = (p.w || 1) * 0.7, d = (p.h || 1) * 0.7, h = Math.min(1.2, c?.size?.[2] || 0.5);
    g.add(mesh(box(w, h, d), mat('#8a7a66', { transparent: true, opacity: 0.35 }), 0, h / 2, 0));
    g.userData.noRandomTurn = true;
    return g;
  },
  tree(p) {
    const g = new THREE.Group();
    const h = p.s || 2.4;
    const v = (p.v || 0) % 4;
    g.add(mesh(cyl(0.07 * h * 0.5, 0.12 * h * 0.5, h * 0.45, 7), mat('#5b3a22'), 0, h * 0.225, 0));
    if (v === 3) {
      for (let i = 0; i < 3; i++) {
        const cone = mesh(geo(`pine${i}`, () => new THREE.ConeGeometry(0.55 - i * 0.13, 0.75, 7)), mat(['#2c5a33', '#346b3b', '#3d7a43'][i]),
          0, h * 0.4 + i * h * 0.2, 0, 0, i, 0);
        cone.scale.setScalar(h / 2.4);
        g.add(cone);
      }
    } else {
      const greens = [['#3f7a34', '#4f8f3c'], ['#4f8f3c', '#5da047'], ['#5d8a2e', '#6e9c36']][v];
      for (let i = 0; i < 4; i++) {
        const s = (0.32 + hash(p.x, p.y, i) * 0.18) * (h / 2.4);
        const c = mesh(geo('leaf', () => new THREE.IcosahedronGeometry(1, 0)), mat(greens[i % 2]),
          (hash(p.x, p.y, i + 2) - 0.5) * 0.45 * (h / 2.4), h * (0.6 + hash(p.x, p.y, i + 5) * 0.25), (hash(p.x, p.y, i + 7) - 0.5) * 0.45 * (h / 2.4));
        c.scale.setScalar(s);
        g.add(c);
      }
    }
    return g;
  },
};

/* ---------------- Моделі з Blender і CC0-наборів ---------------- */
// Повертає групу з моделлю або null (тоді малюємо прості фігури, а набір тим часом довантажується).
// opts: w/d — клітинки, у які треба вміститись; maxH — найбільша висота; stretch — розтягнути по площі (столи, ліжка);
// turn — поворот (чверті); scale — множник.
function model(name, opts = {}) {
  if (typeof opts === 'number') opts = { scale: opts };
  const g = models?.get(name);
  if (!g) {
    if (catalog[name]) requestKit(catalog[name].kit);
    return null;
  }
  const bb = g.boundingBox;
  let sx = bb.max.x - bb.min.x, sz = bb.max.z - bb.min.z;
  const sy = bb.max.y - bb.min.y;
  const grp = new THREE.Group();
  grp.userData.id = name;
  const o = mesh(g, VCOL);
  let turn = opts.turn || 0;
  // Довгий предмет — уздовж довгого боку місця
  if (opts.w && opts.d && opts.w !== opts.d && (sx > sz) !== (opts.w > opts.d) && Math.abs(sx - sz) > 0.05) turn += 1;
  if (turn % 2) [sx, sz] = [sz, sx];
  o.rotation.y = (turn * Math.PI) / 2;
  const pad = opts.pad ?? 0.92;
  let s = opts.scale ?? 1;
  if (opts.w) s = Math.min(s, (opts.w * pad) / sx);
  if (opts.d) s = Math.min(s, (opts.d * pad) / sz);
  if (opts.maxH) s = Math.min(s, opts.maxH / sy);
  if (opts.stretch && opts.w && opts.d) {
    const kx = (opts.w * pad) / sx, kz = (opts.d * pad) / sz;
    const k = Math.min(kx, kz);
    // розтягуємо не більш ніж у 1.6 раза по одній осі; висота — як у меншого боку
    const ax = Math.min(kx, k * 1.6), az = Math.min(kz, k * 1.6);
    if (turn % 2) o.scale.set(az, Math.min(1.15, k), ax); else o.scale.set(ax, Math.min(1.15, k), az);
  } else o.scale.setScalar(s);
  grp.add(o);
  grp.userData.h = sy * o.scale.y;
  grp.userData.d = sz * o.scale.z;
  return grp;
}
/* Смугаста тканина для навісів ринкових прилавків. Колір — за координатами, тож при перебудові карти прилавок той самий. */
const TENT_PAL = [
  ['#c8432f', '#f2e6cc'], ['#3f8a46', '#f0e8cc'], ['#2f6aa8', '#efe6cf'], ['#e07a2a', '#f4d36a'],
  ['#b8344a', '#f2d9a8'], ['#1f7f86', '#f2e8c8'], ['#d9a42e', '#f6ecd0'], ['#7a3f8f', '#f0dca8'],
]
const tentTex = new Map();
function stripeTexture(a, b, n) {
  const key = `${a}|${b}|${n}`;
  if (tentTex.has(key)) return tentTex.get(key);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  const w = c.width / n;
  for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(i * w, 0, w + 1, c.height); }
  // Тканина: легкі нитки й тінь у складках
  for (let i = 0; i < n; i++) {
    const g = x.createLinearGradient(i * w, 0, (i + 1) * w, 0);
    g.addColorStop(0, 'rgba(0,0,0,.16)'); g.addColorStop(.5, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(0,0,0,.12)');
    x.fillStyle = g; x.fillRect(i * w, 0, w, c.height);
  }
  x.globalAlpha = 0.08; x.fillStyle = '#000';
  for (let y = 0; y < c.height; y += 3) x.fillRect(0, y, c.width, 1);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.userData.shared = true;
  tentTex.set(key, t);
  return t;
}
const tentMats = new Map();
function tentMat(a, b, n) {
  const key = `${a}|${b}|${n}`;
  if (!tentMats.has(key)) {
    const m = new THREE.MeshLambertMaterial({ map: stripeTexture(a, b, n), side: THREE.DoubleSide });
    m.userData.shared = true;
    tentMats.set(key, m);
  }
  return tentMats.get(key);
}
// Рядок фестонів під навісом: зубці трикутниками
const scallopGeo = (n) => geo(`scallop${n}`, () => {
  const sh = new THREE.Shape();
  sh.moveTo(-0.5, 0);
  for (let i = 0; i < n; i++) { sh.lineTo(-0.5 + (i + 0.5) / n, -1); sh.lineTo(-0.5 + (i + 1) / n, 0); }
  sh.lineTo(-0.5, 0);
  return new THREE.ShapeGeometry(sh);
});
const GOODS = [['#d8452f', '#e8a23a'], ['#f0c24a', '#9ccf4a'], ['#c48a4a', '#e0b06a'], ['#7a3f8f', '#c84a5a'], ['#e8e0c8', '#d9b56a'], ['#4f8f3a', '#e86a3a']];
// 🏪 Ринковий прилавок: дерев'яна стійка, кошики з крамом, смугастий навіс із фестонами, ліхтарики й вивіска.
// Обличчям «на південь» (+z); у місті повернутий до середини площі через p.face.
function marketStall(p) {
  const g = new THREE.Group();
  const [a, b] = TENT_PAL[Math.floor(hash(p.x, p.y, 61) * TENT_PAL.length) % TENT_PAL.length];
  const W = (p.w || 2) * 0.92, D = (p.h || 2) * 0.86;
  const fz = D / 2, bz = -D / 2;
  // Стійка-прилавок спереду і полиця ззаду
  g.add(mesh(box(W * 0.94, 0.5, 0.42), mat(WOOD), 0, 0.25, fz - 0.3));
  g.add(mesh(box(W * 0.98, 0.05, 0.5), mat(WOOD_LIGHT), 0, 0.52, fz - 0.3));
  for (let i = -2; i <= 2; i++) g.add(mesh(box(0.02, 0.44, 0.01), mat(WOOD_DARK), i * W * 0.2, 0.24, fz - 0.085));
  g.add(mesh(box(W * 0.9, 0.06, 0.32), mat(WOOD_LIGHT), 0, 0.62, bz + 0.25));
  g.add(mesh(box(W * 0.9, 0.06, 0.32), mat(WOOD_LIGHT), 0, 0.98, bz + 0.25));
  g.add(mesh(box(W * 0.94, 1.2, 0.05), mat(WOOD_DARK), 0, 0.6, bz + 0.08));
  // Стовпи: передні нижчі — навіс схилом до покупця
  const hf = 1.25, hb = 1.6;
  for (const sx of [-1, 1]) {
    g.add(mesh(box(0.07, hf, 0.07), mat(WOOD_DARK), sx * W * 0.47, hf / 2, fz - 0.06));
    g.add(mesh(box(0.07, hb, 0.07), mat(WOOD_DARK), sx * W * 0.47, hb / 2, bz + 0.06));
  }
  // Навіс: смуги від задньої стіни до краю, трохи виступає вперед
  const z0 = bz, z1 = fz + 0.22, y0 = hb + 0.02, y1 = hf - 0.04;
  const len = Math.hypot(z1 - z0, y0 - y1), ang = Math.atan2(y0 - y1, z1 - z0);
  const aw = mesh(box(W * 1.04, 0.025, len), tentMat(a, b, 10), 0, (y0 + y1) / 2, (z0 + z1) / 2, ang, 0, 0);
  g.add(aw);
  // Фестони по передньому краю
  const sc = mesh(scallopGeo(10), tentMat(a, b, 10), 0, y1, z1, 0, 0, 0);
  sc.scale.set(W * 1.04, 0.16, 1);
  sc.castShadow = false;
  g.add(sc);
  // Кошики й ящики з крамом на прилавку (горбики з кульок)
  const n = Math.max(2, Math.round(W / 0.45));
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (W * 0.9 / n);
    const [c1, c2] = GOODS[Math.floor(hash(p.x + i, p.y, 66) * GOODS.length) % GOODS.length];
    g.add(mesh(box(W * 0.8 / n, 0.09, 0.3), mat(WOOD_DARK), x, 0.59, fz - 0.3));
    for (let k = 0; k < 4; k++) {
      const ball = mesh(geo('goodBall', () => new THREE.SphereGeometry(0.055, 6, 4)), mat(k % 2 ? c1 : c2), x + ((k % 2) - 0.5) * 0.1, 0.66 + (k > 1 ? 0.03 : 0), fz - 0.36 + (k > 1 ? 0.1 : 0));
      ball.castShadow = false;
      g.add(ball);
    }
  }
  // Товар на задніх полицях
  for (let i = 0; i < 5; i++) {
    const [c1] = GOODS[Math.floor(hash(p.x, p.y + i, 67) * GOODS.length) % GOODS.length];
    g.add(mesh(cyl(0.05, 0.06, 0.16, 6), mat(c1), (i - 2) * W * 0.17, 0.73, bz + 0.25));
    g.add(mesh(box(0.14, 0.12, 0.14), mat(i % 2 ? '#c9a46a' : '#a87a48'), (i - 2) * W * 0.17 + 0.05, 1.07, bz + 0.25));
  }
  // Ліхтарики під навісом
  for (const sx of [-0.3, 0.3]) {
    const lx = sx * W;
    g.add(mesh(cyl(0.006, 0.006, 0.12, 3), mat('#2a1e14'), lx, y1 - 0.05, z1 - 0.15));
    const l = mesh(geo('stallLamp', () => new THREE.SphereGeometry(0.075, 8, 6)), glow(hash(p.x, p.y, 68) < 0.5 ? '#ff8a3a' : '#ffcf5a'), lx, y1 - 0.16, z1 - 0.15);
    l.scale.y = 1.25; l.castShadow = false;
    g.add(l);
  }
  // Вивіска над навісом
  g.add(mesh(box(W * 0.45, 0.2, 0.04), mat(b), 0, hb + 0.17, bz + 0.05));
  g.add(mesh(box(W * 0.49, 0.03, 0.05), mat(WOOD_DARK), 0, hb + 0.28, bz + 0.05));
  if (!p.face) g.rotation.y = Math.floor(hash(p.x, p.y, 63) * 4) * Math.PI / 2;
  g.userData.noRandomTurn = true;
  g.userData.h = hb + 0.3;
  g.userData.d = D;
  return g;
}
// Лісові намети з моделей — приглушені відтінки тканини (полотно, хакі, сірий, вохра)
const CAMP_TINT = ['#ffffff', '#d8e0c0', '#c9c2b4', '#e6d2a8', '#b9c7d0'];
function tintModel(g, p) {
  const t = CAMP_TINT[Math.floor(hash(p.x, p.y, 64) * CAMP_TINT.length) % CAMP_TINT.length];
  if (!g || t === '#ffffff') return g;
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    o.material.userData = {};
    o.material.color.set(t);
  });
  return g;
}
/* ---------- Дрібнички (knick) і вивіски (sign) ---------- */
// Дрібнички, яких немає в паках: кубок-трофей, глечик, череп, пісочний годинник, ріг, глобус, статуетка, кістки-кубики
const KNICK = {
  trophy() { // кубок-трофей на підставці з ручками
    const g = new THREE.Group(), au = mat(GOLD, { emissive: '#3a2a08' });
    g.add(mesh(box(0.1, 0.03, 0.1), mat(WOOD_DARK), 0, 0.015, 0));
    g.add(mesh(cyl(0.012, 0.02, 0.06, 6), au, 0, 0.06, 0));
    g.add(mesh(cyl(0.055, 0.025, 0.08, 8), au, 0, 0.13, 0));
    for (const x of [-0.06, 0.06]) g.add(mesh(geo('handle', () => new THREE.TorusGeometry(0.025, 0.007, 4, 8, Math.PI)), au, x, 0.13, 0, 0, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2));
    return g;
  },
  goblet() {
    const g = new THREE.Group(), m = mat('#c0c6cc');
    g.add(mesh(cyl(0.035, 0.04, 0.01, 8), m, 0, 0.005, 0));
    g.add(mesh(cyl(0.008, 0.008, 0.06, 5), m, 0, 0.04, 0));
    g.add(mesh(cyl(0.04, 0.012, 0.06, 8), m, 0, 0.1, 0));
    return g;
  },
  jar(p) {
    const g = new THREE.Group(), c = ['#b5653a', '#7b8f5a', '#c9b48a', '#5f7f9a'][Math.floor(hash(p.x, p.y, 61) * 4)];
    g.add(mesh(cyl(0.045, 0.04, 0.1, 8), mat(c), 0, 0.05, 0));
    g.add(mesh(cyl(0.03, 0.045, 0.03, 8), mat(c), 0, 0.115, 0));
    g.add(mesh(cyl(0.032, 0.032, 0.015, 8), mat(WOOD), 0, 0.135, 0));
    return g;
  },
  skull() {
    const g = new THREE.Group(), b = mat('#e8dfc8');
    g.add(mesh(geo('skull', () => new THREE.IcosahedronGeometry(0.055, 1)), b, 0, 0.065, 0));
    g.add(mesh(box(0.06, 0.035, 0.05), b, 0, 0.02, 0.02));
    for (const x of [-0.02, 0.02]) g.add(mesh(box(0.02, 0.02, 0.01), mat('#2a2018'), x, 0.06, 0.05));
    return g;
  },
  hourglass() {
    const g = new THREE.Group(), w = mat(WOOD_DARK), gl = mat('#d9c48a', { transparent: true, opacity: 0.8 });
    for (const y of [0.005, 0.155]) g.add(mesh(box(0.08, 0.01, 0.08), w, 0, y, 0));
    for (const [x, z] of [[-0.03, -0.03], [0.03, 0.03], [-0.03, 0.03], [0.03, -0.03]]) g.add(mesh(cyl(0.004, 0.004, 0.15, 4), w, x, 0.08, z));
    g.add(mesh(geo('hgA', () => new THREE.ConeGeometry(0.03, 0.07, 8)), gl, 0, 0.045, 0, Math.PI, 0, 0));
    g.add(mesh(geo('hgA', () => new THREE.ConeGeometry(0.03, 0.07, 8)), gl, 0, 0.115, 0));
    return g;
  },
  horn() { // ріг для пиття на підставці
    const g = new THREE.Group();
    g.add(mesh(box(0.14, 0.02, 0.05), mat(WOOD_DARK), 0, 0.01, 0));
    const h = mesh(geo('horn', () => new THREE.ConeGeometry(0.03, 0.18, 7)), mat('#d8c9a0'), 0, 0.06, 0, 0, 0, Math.PI / 2 - 0.4);
    g.add(h);
    return g;
  },
  globe() {
    const g = new THREE.Group();
    g.add(mesh(cyl(0.04, 0.05, 0.02, 8), mat(WOOD_DARK), 0, 0.01, 0));
    g.add(mesh(cyl(0.006, 0.006, 0.05, 4), mat(GOLD), 0, 0.04, 0));
    g.add(mesh(geo('globe', () => new THREE.IcosahedronGeometry(0.055, 1)), mat('#4f7fa8'), 0, 0.11, 0));
    return g;
  },
  figurine(p) {
    const g = new THREE.Group(), c = mat(['#8b8781', '#c9a24a', '#7a5a3a'][Math.floor(hash(p.x, p.y, 62) * 3)]);
    g.add(mesh(cyl(0.035, 0.04, 0.02, 8), c, 0, 0.01, 0));
    g.add(mesh(cyl(0.018, 0.028, 0.09, 6), c, 0, 0.065, 0));
    g.add(mesh(geo('figHead', () => new THREE.IcosahedronGeometry(0.02, 0)), c, 0, 0.125, 0));
    return g;
  },
  dice() {
    const g = new THREE.Group();
    g.add(mesh(box(0.035, 0.035, 0.035), mat('#efe6d2'), -0.02, 0.0175, 0, 0, 0.4, 0));
    g.add(mesh(box(0.035, 0.035, 0.035), mat('#b83a3a'), 0.025, 0.0175, 0.01, 0, 1.1, 0));
    return g;
  },
  bread() {
    const g = new THREE.Group();
    g.add(mesh(geo('bread', () => { const q = new THREE.SphereGeometry(0.06, 7, 5); q.scale(1.4, 0.6, 1); return q; }), mat('#c48a45'), 0, 0.03, 0));
    return g;
  },
  pot(p) { // горщик із квіткою
    const g = new THREE.Group();
    g.add(mesh(cyl(0.05, 0.04, 0.08, 8), mat('#b5653a'), 0, 0.04, 0));
    g.add(mesh(geo('potLeaf', () => new THREE.IcosahedronGeometry(0.06, 0)), mat('#4d7d33'), 0, 0.11, 0));
    g.add(mesh(geo('potFl', () => new THREE.IcosahedronGeometry(0.022, 0)), mat(['#d8484a', '#f0d050', '#e58bb0'][Math.floor(hash(p.x, p.y, 63) * 3)]), 0.02, 0.15, 0.01));
    return g;
  },
};
// Вивіска: малюємо символ ремесла на дошці (полотно → текстура). Вид за типом будівлі p.m
const SIGN = {
  tavern: ['#7a4a22', (x) => { x.fillStyle = '#e8c66a'; x.fillRect(22, 22, 20, 26); x.fillStyle = '#f5efe0'; x.fillRect(20, 16, 24, 8); x.strokeStyle = '#e8c66a'; x.lineWidth = 4; x.beginPath(); x.arc(44, 34, 7, -Math.PI / 2, Math.PI / 2); x.stroke(); }],
  inn: ['#5a3a22', (x) => { x.fillStyle = '#e8d8b0'; x.fillRect(12, 32, 40, 10); x.fillRect(12, 22, 6, 20); x.fillStyle = '#b84a3a'; x.fillRect(20, 26, 30, 7); x.fillStyle = '#5a3a22'; x.fillRect(12, 42, 4, 8); x.fillRect(48, 42, 4, 8); }],
  smithy: ['#3e3a36', (x) => { x.fillStyle = '#9aa2aa'; x.beginPath(); x.moveTo(10, 24); x.lineTo(54, 24); x.lineTo(46, 32); x.lineTo(40, 32); x.lineTo(40, 42); x.lineTo(48, 48); x.lineTo(18, 48); x.lineTo(26, 42); x.lineTo(26, 32); x.lineTo(16, 32); x.closePath(); x.fill(); }],
  shop: ['#6a4a2a', (x) => { x.fillStyle = '#d9b45a'; x.beginPath(); x.arc(32, 38, 14, 0, Math.PI * 2); x.fill(); x.fillRect(26, 16, 12, 10); x.fillStyle = '#8a6a2a'; x.font = 'bold 16px serif'; x.textAlign = 'center'; x.fillText('$', 32, 44); }],
  alchemist: ['#3a2a4a', (x) => { x.fillStyle = '#7fd08a'; x.beginPath(); x.arc(32, 40, 13, 0, Math.PI * 2); x.fill(); x.fillStyle = '#cfe8f0'; x.fillRect(27, 14, 10, 16); x.fillStyle = '#7a5a3a'; x.fillRect(26, 10, 12, 5); }],
  library: ['#2e3a5a', (x) => { x.fillStyle = '#e8d8b0'; x.fillRect(12, 18, 19, 28); x.fillRect(33, 18, 19, 28); x.fillStyle = '#8a2a2a'; x.fillRect(31, 16, 2, 32); }],
  guard: ['#4a2a2a', (x) => { x.fillStyle = '#c0c6cc'; x.beginPath(); x.moveTo(14, 14); x.lineTo(50, 14); x.lineTo(50, 32); x.quadraticCurveTo(50, 48, 32, 54); x.quadraticCurveTo(14, 48, 14, 32); x.closePath(); x.fill(); x.fillStyle = '#b83a3a'; x.fillRect(29, 18, 6, 30); x.fillRect(20, 26, 24, 6); }],
  temple: ['#4a4a5a', (x) => { x.fillStyle = '#f0d050'; x.beginPath(); x.arc(32, 32, 10, 0, Math.PI * 2); x.fill(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; x.fillRect(32 + Math.cos(a) * 15 - 2, 32 + Math.sin(a) * 15 - 2, 4, 4); } }],
  warehouse: ['#5a4a32', (x) => { x.fillStyle = '#b08850'; x.fillRect(16, 20, 32, 28); x.strokeStyle = '#6a4a2a'; x.lineWidth = 3; x.strokeRect(16, 20, 32, 28); x.beginPath(); x.moveTo(16, 20); x.lineTo(48, 48); x.stroke(); }],
};
const signTex = new Map();
function signMat(kind) {
  if (!signTex.has(kind)) {
    const [bg, draw] = SIGN[kind] || SIGN.shop;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 64, 64);
    x.strokeStyle = '#2a1a0e'; x.lineWidth = 4; x.strokeRect(2, 2, 60, 60);
    draw(x);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true;
    const m = new THREE.MeshLambertMaterial({ map: t }); m.userData.shared = true;
    signTex.set(kind, m);
  }
  return signTex.get(kind);
}

const pickBy = (p, k, list) => list[Math.floor(hash(p.x, p.y, k) * list.length) % list.length];
const flames = (g, y = 0.27, s = 1) => {
  const a = mesh(geo('flameB', () => new THREE.ConeGeometry(0.15, 0.42, 6)), glow('#ff7a1a'), 0, y, 0);
  const b = mesh(geo('flameS', () => new THREE.ConeGeometry(0.08, 0.28, 6)), glow('#ffd84a'), 0.05 * s, y - 0.05 * s, 0.04 * s);
  a.scale.setScalar(s); b.scale.setScalar(s);
  a.castShadow = b.castShadow = false;
  g.add(a, b);
};

const isTavern = (th) => th === 'tavern';
const isOut = (th) => th === 'forest';
const isUnder = (th) => th === 'dungeon' || th === 'cave';
// Вибір моделі під стиль карти: сніг для «криги», пальми для пустелі, темні ялини для готики…
const MODEL_BUILD = {
  tree(p, st) {
    const v = (p.v || 0) % 4, h = hash(p.x, p.y, 3);
    let list;
    if (st === 'frozen') list = ['tree_pine_snow', 'kh_tree_snow_a', 'kh_tree_snow_b', 'kh_tree_snow_c', h < 0.3 ? 'tree_dead_snow' : 'tree_pine_snow'];
    else if (st === 'desert') list = ['tree_palm', 'kn_tree_palmtall', 'kn_tree_palmbend', 'kn_tree_palmdetailedshort', 'kn_tree_plateau', h < 0.4 ? 'tree_dead' : 'tree_palm'];
    else if (st === 'infernal') list = ['tree_burnt'];
    else if (st === 'swamp') list = ['tree_swamp', 'tree_dead', 'kn_tree_default_dark', 'kn_tree_cone_dark', 'tree_swamp'];
    else if (st === 'gothic') list = ['tree_dead', 'kg_pine', 'kg_pine_crooked', 'kn_tree_default_dark', 'tree_dead'];
    else if (st === 'elven') list = v === 3 ? ['tree_pine', 'kn_tree_cone', 'kn_tree_tall'] : ['tree_elven', 'tree_birch', 'kn_tree_detailed', 'kn_tree_tall', 'tree_elven'];
    else if (st === 'cartoon') list = v === 3 ? ['kn_tree_pinerounda', 'kn_tree_pinesmalla'] : ['kn_tree_default', 'kn_tree_fat', 'kn_tree_oak', 'kn_tree_detailed', 'kt_tree_high_round'];
    else if (v === 3) list = ['tree_pine', 'kn_tree_pinedefaulta', 'kn_tree_pinetalla_detailed', 'tree_pine'];
    else list = ['tree_oak', 'tree_oak2', 'tree_birch', 'kn_tree_oak', 'kn_tree_default', 'kn_tree_fat', h < 0.15 ? 'kn_tree_oak_fall' : 'tree_oak'];
    return model(pickBy(p, 7, list), (p.s || 2.4) / 2.4);
  },
  rock(p, st, th) {
    const o = { w: 1, d: 1, pad: 1.1 };
    if (st === 'frozen') return model(pickBy(p, 4, ['rock_snow', 'kh_rocks_medium', 'kh_rocks_large', 'rock_snow']), o);
    if (st === 'desert') return model(pickBy(p, 4, ['rock_sand', 'rock_sand', 'kn_rock_smalla']), o);
    // У готичному лісі частина каменів — старі надгробки
    if (st === 'gothic' && isOut(th) && hash(p.x, p.y, 16) < 0.4) return model(pickBy(p, 4, ['kg_gravestone_round', 'kg_gravestone_cross', 'kg_gravestone_broken', 'kg_gravestone_bevel', 'kg_cross_wood']), { w: 1, d: 1 });
    if (st === 'gothic') return model(pickBy(p, 4, ['kg_rocks', 'rock_b', 'kg_rocks_tall', 'rock_a']), o);
    if (isOut(th) || st === 'swamp' || st === 'elven') return model(pickBy(p, 4, ['rock_moss', 'rock_a', 'kn_stone_largea', 'kn_stone_smallc', 'rock_moss']), o);
    return model(pickBy(p, 4, ['rock_a', 'rock_b', 'kn_stone_smallc', 'rock_a']), o);
  },
  bush(p, st) {
    if (st === 'frozen') return model(pickBy(p, 5, ['bush_snow', 'bush_snow', 'kh_snow_pile']), { w: 1, d: 1 });
    if (st === 'desert') return model(pickBy(p, 5, ['kn_cactus_short', 'kn_cactus_tall', 'bush']), { w: 1, d: 1 });
    if (st === 'swamp') return model(pickBy(p, 5, ['bush', 'kn_grass_large', 'kn_plant_bushtriangle', 'kn_grass_leafslarge']), { w: 1, d: 1, scale: 1.2 });
    return model(pickBy(p, 5, ['bush', 'kn_plant_bush', 'kn_plant_bushdetailed', 'kn_plant_bushlarge', 'bush', st === 'elven' ? 'kn_flower_purplea' : 'kn_grass_leafslarge']), { w: 1, d: 1, scale: 1.2 });
  },
  rubble: (p, st) => model(pickBy(p, 6, st === 'gothic' ? ['rubble', 'kg_debris', 'kg_gravestone_debris'] : ['rubble', 'kk_rubble_half', 'kg_debris', 'rubble']), { w: 1, d: 1 }),
  barrel(p, st, th) {
    if (st === 'cartoon') return model('km_barrel', { w: 1, d: 1 });
    const list = isTavern(th) ? ['kk_barrel_small', 'q_barrel', 'kk_barrel_small_stack', 'q_barrel_apples', 'barrel', 'kk_keg'] : ['kk_barrel_small', 'q_barrel', 'barrel', 'kk_barrel_large', 'barrel'];
    return model(pickBy(p, 8, list), { w: 1, d: 1 });
  },
  crate(p, st, th) {
    if (st === 'cartoon') return model('crate');
    const list = isTavern(th) ? ['kk_box_small', 'q_crate_wooden', 'q_farmcrate_apple', 'kk_box_small_decorated', 'crate'] : ['kk_box_small', 'kk_box_large', 'q_crate_wooden', 'crate', 'q_crate_metal'];
    return model(pickBy(p, 8, list), { w: 1, d: 1 });
  },
  chest(p, st, th) {
    if (st === 'cartoon') return model('km_chest', { w: 1, d: 1 });
    const list = isTavern(th) ? ['kk_trunk_medium_a', 'q_chest_wood', 'chest'] : ['kk_chest', 'kk_chest_gold', 'kk_trunk_large_b', 'q_chest_wood', 'chest'];
    return model(pickBy(p, 8, list), { w: 1, d: 1 });
  },
  sack: (p) => model(pickBy(p, 8, ['q_bag', 'q_pouch_large', 'sack']), { w: 1, d: 1, scale: 1.3 }),
  pillar(p, st, th) {
    let list = ['kk_pillar', 'kk_pillar_decorated', 'pillar'];
    if (st === 'cartoon') list = ['km_column'];
    else if (st === 'gothic') list = ['kg_column_large', 'kg_pillar_large', 'kk_pillar_decorated'];
    else if (st === 'elven' || isOut(th)) list = ['kn_statue_column', 'kn_statue_columndamaged', 'pillar'];
    else if (th === 'cave') list = ['pillar'];
    return model(pickBy(p, 9, list), { w: 1, d: 1, maxH: 1.8, pad: 1 });
  },
  statue: (p, st) => model(pickBy(p, 9, st === 'gothic' ? ['statue', 'kg_cross_column', 'kg_pillar_obelisk'] : ['statue', 'kn_statue_head', 'kn_statue_obelisk', 'statue']), { w: 1, d: 1, maxH: 1.9 }),
  well: () => model('well'),
  table(p, st, th) {
    const w = p.w || 1, d = p.h || 1;
    if (w > 1 || d > 1) {
      let list = ['kk_table_long', 'kk_table_long_decorated_a', 'q_table_large'];
      if (st === 'cartoon') list = ['km_table'];
      else if (isTavern(th)) list = ['kk_table_long_decorated_a', 'kk_table_long_tablecloth_decorated_a', 'kk_table_long_decorated_c', 'q_table_large', 'kk_table_long_tablecloth'];
      else if (st === 'gothic') list = ['kk_table_long_tablecloth', 'kk_table_long_tablecloth_decorated_a', 'kk_table_long_broken'];
      else if (isUnder(th)) list = ['kk_table_long_broken', 'kk_table_long', 'kk_table_long_decorated_a'];
      const g = model(pickBy(p, 10, list), { w, d, stretch: true });
      if (g) g.userData.noRandomTurn = true;
      return g;
    }
    let list = ['kk_table_small', 'kk_table_small_decorated_b', 'kk_table_medium'];
    if (st === 'cartoon') list = ['km_table'];
    else if (isTavern(th)) list = ['kk_table_small_decorated_a', 'kk_table_small_decorated_b', 'kk_table_medium_decorated_a', 'kk_table_medium_tablecloth_decorated_b'];
    else if (isUnder(th)) list = ['kk_table_small', 'kk_table_medium_broken', 'kk_table_small_decorated_b'];
    return model(pickBy(p, 10, list), { w: 1, d: 1 });
  },
  chair(p, st, th) {
    const list = st === 'cartoon' ? ['km_chair'] : isTavern(th) ? ['kk_chair', 'q_chair_1', 'kk_stool', 'q_stool'] : ['kk_chair', 'kk_stool'];
    return model(pickBy(p, 11, list), { w: 1, d: 1, turn: p.face ? 0 : Math.floor(hash(p.x, p.y) * 4) });
  },
  bed(p, st, th) {
    const w = p.w || 1, d = p.h || 1;
    let list = ['kk_bed_decorated', 'q_bed_twin1', 'q_bed_twin2', 'kk_bed_frame'];
    if (isOut(th)) list = ['ks_bedroll', 'kn_bed', 'ks_bedroll_frame'];
    else if (isUnder(th)) list = ['kk_bed_floor', 'ks_bedroll', 'kk_bed_frame'];
    // З напрямком (face) ліжко будуємо вздовж осі z, а розвертає його вже buildProps3D
    if (p.face) return model(pickBy(p, 12, list), { w: 1, d: Math.max(w, d), pad: 0.95 });
    return model(pickBy(p, 12, list), { w, d, pad: 0.95 });
  },
  altar(p, st) {
    const g = model(st === 'elven' || st === 'swamp' ? 'kg_altar_wood' : 'kg_altar_stone', { w: p.w || 1, d: p.h || 1, stretch: true });
    if (!g) return null;
    g.userData.light = { color: 0xffb347, intensity: 0.8, distance: 3, y: 0.9 };
    return g;
  },
  mushroom(p, st, th) {
    if (st === 'frozen') return model('kh_snow_pile', { w: 1, d: 1 });
    if (th === 'cave' || th === 'dungeon' || st === 'infernal' || st === 'gothic') return null; // світні печерні гриби — прості фігури
    return model(pickBy(p, 13, ['kn_mushroom_redgroup', 'kn_mushroom_tangroup', 'kn_mushroom_redtall']), { scale: 1.4 });
  },
  log(p) {
    const g = model(pickBy(p, 14, ['log', 'kn_log', 'log', 'kg_trunk_long']), { w: 1, d: 1, pad: 1 });
    if (g) g.rotation.y = p.rot || 0;
    return g;
  },
  campfire(p) {
    const id = pickBy(p, 15, ['campfire', 'kn_campfire_stones', 'ks_campfire_pit', 'campfire']);
    const g = model(id, { w: 1, d: 1 });
    if (!g) return null;
    flames(g, id === 'campfire' ? 0.27 : 0.22, 0.9);
    g.userData.light = { color: 0xff8a2a, intensity: 2, distance: 5, y: 0.5 };
    return g;
  },
  torch(p, st, th, wall) {
    const id = wall ? (isTavern(th) ? 'q_lantern_wall' : 'kk_torch_mounted') : (st === 'gothic' ? 'kg_lightpost_single' : 'kk_torch_lit');
    const g = model(id, wall ? { maxH: 0.9 } : { maxH: 1.4 });
    if (!g) return null;
    if (wall) g.children[0].position.y = 0.55;
    g.userData.light = { color: 0xff9a3a, intensity: 1.3, distance: 4.5, y: wall ? 1.1 : (g.userData.h || 1) * 0.9 };
    return g;
  },
  banner(p, st, th) {
    let list = ['kk_banner_red', 'kk_banner_blue', 'kk_banner_green', 'kk_banner_patterna_red', 'kk_banner_shield_red'];
    if (st === 'gothic') list = ['kk_banner_thin_white', 'kk_banner_patternb_blue', 'kk_banner_shield_red'];
    else if (isTavern(th)) list = ['kk_banner_triple_yellow', 'kk_banner_patternc_yellow', 'kk_banner_green'];
    return model(pickBy(p, 17, list), { w: 1, maxH: 1.5 });
  },
  shelf(p, st, th) {
    const list = isTavern(th) ? ['q_shelf_small_bottles', 'q_bookcase_2', 'kk_shelves', 'q_cabinet', 'q_shelf_arch'] : ['kk_shelf_small_candles', 'kk_shelves', 'q_bookcase_2'];
    return model(pickBy(p, 18, list), { w: 1, d: 0.6, maxH: 1.4, pad: 1 });
  },
  candles(p, st) {
    const g = model(st === 'gothic' ? pickBy(p, 19, ['kg_candle_multiple', 'q_candlestick_stand']) : 'q_candlestick_stand', { w: 1, d: 1, maxH: 1.1 });
    if (!g) return null;
    g.userData.light = { color: 0xffb347, intensity: 0.8, distance: 3, y: (g.userData.h || 0.8) * 0.95 };
    return g;
  },
  weapons: (p) => model(pickBy(p, 20, ['q_weaponstand', 'q_dummy', 'q_weaponstand']), { w: 1, d: 1 }),
  cage: () => model('q_cage_small', { w: 1, d: 1 }),
  coffin: (p) => model(pickBy(p, 21, ['kg_coffin', 'kg_coffin_old']), { w: 1, d: 1, pad: 1 }),
  grave(p, st) {
    if (st === 'frozen') return model('kh_snow_pile', { w: 1, d: 1 });
    return model(pickBy(p, 22, ['kg_gravestone_round', 'kg_gravestone_cross', 'kg_gravestone_bevel', 'kg_gravestone_decorative', 'kg_grave_border', 'kg_cross_wood']), { w: 1, d: 1 });
  },
  tent(p, st, th) {
    // У місті, таверні й на ринку — ринкові прилавки з навісом; у лісі та пустелі — похідні намети
    if (th !== 'forest' && st !== 'desert') return marketStall(p);
    const list = st === 'desert' ? ['ks_tent_canvas', 'kn_tent_detailedopen'] : ['kn_tent_detailedopen', 'kn_tent_smallclosed', 'ks_tent'];
    return tintModel(model(pickBy(p, 23, list), { w: p.w || 2, d: p.h || 2, pad: 0.95, scale: 1.4 }), p);
  },
  cart: (p) => model(pickBy(p, 24, ['kt_cart', 'kt_cart_high', 'q_stall_cart_empty']), { w: p.w || 1, d: p.h || 2, pad: 1 }),
  anvil: (p) => model(pickBy(p, 25, ['q_anvil_log', 'q_anvil']), { w: 1, d: 1 }),
  cauldron(p) {
    const g = model('q_cauldron', { w: 1, d: 1, scale: 1.2 });
    if (g) g.add(mesh(cyl(0.22, 0.22, 0.02, 10), glow('#5dbb4a'), 0, (g.userData.h || 0.5) * 0.85, 0));
    return g;
  },
  stump: (p, st) => model(st === 'frozen' ? 'kh_rocks_small' : pickBy(p, 26, ['kn_stump_old', 'kn_stump_round', 'kn_stump_rounddetailed', 'kg_trunk']), { w: 1, d: 1, scale: 1.3 }),
  lantern(p, st) {
    const g = model(st === 'gothic' ? 'kg_lightpost_single' : st === 'frozen' ? 'kh_lantern' : 'kt_lantern', { w: 1, d: 1, maxH: 1.8 });
    if (!g) return null;
    g.userData.light = { color: 0xffc070, intensity: 1.2, distance: 4.5, y: (g.userData.h || 1.4) * 0.9 };
    return g;
  },
  // Предмет, поставлений у редакторі (будь-яка модель із наборів)
  obj(p) {
    const c = catalog[p.m];
    const g = model(p.m, { turn: p.rot || 0 });
    if (!g) return null;
    g.userData.noRandomTurn = true;
    const hgt = g.userData.h || 0.5;
    if (/campfire_(pit|stand)|campfire_(stones|logs)/.test(p.m)) { flames(g, 0.22, 0.9); g.userData.light = { color: 0xff8a2a, intensity: 2, distance: 5, y: 0.5 }; }
    else if (p.m === 'kg_fire_basket') { flames(g, hgt + 0.1, 0.6); g.userData.light = { color: 0xff8a2a, intensity: 1.6, distance: 4.5, y: hgt + 0.2 }; }
    else if (c?.light) {
      const big = /chandelier|lightpost|lantern|torch/.test(p.m);
      g.userData.light = { color: 0xffb04a, intensity: big ? 1.4 : 0.7, distance: big ? 4.5 : 2.6, y: Math.max(0.2, hgt * 0.85) };
    }
    return g;
  },
};

export const hasPropModels = () => !!models;

/* ---------------- Побудова для карти ---------------- */
// У скільки разів предмет збільшено по клітинках (інструмент «Позиція» → 2×2, 3×3, 4×4)
export const propK = (p) => Math.min(6, Math.max(1, Math.round(+p.k || 1)));
export function buildProps3D(map, parent, { maxLights = 10 } = {}) {
  const group = new THREE.Group();
  let lights = 0;
  const WALL = 2;
  const at = (x, y) => (x < 0 || y < 0 || x >= map.width || y >= map.height ? WALL : map.cells[y * map.width + x]);
  // Стіна поруч: [dx, dy] або null
  const wallDir = (p) => [[-1, 0], [1, 0], [0, 1], [0, -1]].find(([dx, dy]) => at(p.x + dx, p.y + dy) === WALL) || null;
  const tops = new Map(); // клітинка → предмет, на який можна щось поставити (on: true)
  const shelves = new Map(); // клітинка → полиця / шафа / стелаж (дрібнички з sh: [u, рівень])
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), bb = new THREE.Box3();
  for (const p of map.props) {
    const make = BUILD[p.type];
    if (!make) continue;
    const wall = WALL_HUG.has(p.type) ? (FACE_WALL[p.face] || wallDir(p)) : null;
    // Вигляд предмета (модель, колір) обирається за «зерном» — першими координатами. Запам'ятовуємо їх у p.sd,
    // щоб після переміщення, зміни розміру чи копії (Ctrl+D) предмет лишався тим самим
    if (!p.sd) p.sd = [p.x, p.y];
    const q = p.sd[0] === p.x && p.sd[1] === p.y ? p : { ...p, x: p.sd[0], y: p.sd[1] };
    const o = (models && MODEL_BUILD[p.type]?.(q, map.style || 'classic', map.theme, wall)) || make(q, wall);
    const kk = propK(p); // збільшення по клітинках (2×2, 3×3…)
    const w = (p.w || 1) * kk, h = (p.h || 1) * kk;
    o.position.set(p.x + w / 2 - map.width / 2, 0, p.y + h / 2 - map.height / 2);
    o.userData.cell = { x: p.x, y: p.y, w, h }; // для туману війни
    // Легкий випадковий поворот, щоб усе не стояло "по лінійці" (крім довгих меблів)
    if (!wall && !o.userData.noRandomTurn && (!['table', 'counter', 'altar', 'bed', 'chair', 'log', 'fireplace', 'stove', 'tent', 'cart', 'coffin', 'grave'].includes(p.type) || (p.type === 'table' && w === 1 && h === 1))) {
      o.rotation.y += hash(q.x, q.y, 42) * Math.PI * 2;
    }
    // Камін, піч, смолоскип, стяг, полиця біля стіни: обличчям до кімнати, спиною до стіни
    if (wall) {
      const [dx, dy] = wall;
      o.rotation.y = dx === -1 ? Math.PI / 2 : dx === 1 ? -Math.PI / 2 : dy === 1 ? Math.PI : 0;
      if (p.type !== 'fireplace' && p.type !== 'stove') {
        const off = Math.max(0, 0.48 - (o.userData.d || 0.2) / 2);
        o.position.x += dx * off;
        o.position.z += dy * off;
      }
    }
    // Напрямок «обличчям» (face): ліжко ногами до кімнати, стілець до столу, шафа від стіни. hug — притиснути спиною до стіни
    if (p.face && !wall && FACE_A[p.face] != null) {
      o.rotation.y = FACE_A[p.face] + (FRONT[o.userData.id] || 0) * Math.PI / 2;
      if (p.hug) {
        const [dx, dy] = FACE_WALL[p.face];
        const off = Math.max(0, 0.48 - (o.userData.d || 0.3) / 2);
        o.position.x += dx * off;
        o.position.z += dy * off;
      }
    }
    // Вивіска, смолоскип, ліхтар, стяг на стіні не мають пролазити крізь дах: верх — нижче за верх стіни
    if (p.type === 'sign' || (wall && ['torch', 'banner'].includes(p.type))) {
      const wx = p.type === 'sign' ? p.x : p.x + wall[0], wy = p.type === 'sign' ? p.y : p.y + wall[1];
      const wh = at(wx, wy) === WALL ? map.heights?.[wy * map.width + wx] || 0 : 0;
      if (wh > 0.3) {
        o.updateMatrixWorld(true);
        const top = bb.setFromObject(o).max.y, lim = wh - 0.12;
        if (top > lim) {
          const dy = Math.min(top - lim, 0.7);
          o.position.y -= dy;
          if (top - dy > lim) o.scale.multiplyScalar(Math.max(0.55, lim / (top - dy)));
        }
      }
    }
    // Дрібниці на стільниці / тумбі: висота — верх предмета під ними
    if (Array.isArray(p.sh)) {
      // На полиці: зсуваємось уздовж полиці на u і «пускаємо промінь» згори вниз від потрібного рівня — до дошки під ним
      const base = shelves.get(`${p.x},${p.y}`);
      if (!base) continue;
      base.updateMatrixWorld(true);
      bb.setFromObject(base);
      const a = base.rotation.y, u = +p.sh[0] || 0, lv = +p.sh[1] || 1;
      const hw = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.5;
      const px = (bb.min.x + bb.max.x) / 2 + Math.cos(a) * u * hw, pz = (bb.min.z + bb.max.z) / 2 - Math.sin(a) * u * hw;
      const y0 = bb.min.y + (bb.max.y - bb.min.y) * lv + 0.02;
      ray.set(new THREE.Vector3(px, y0, pz), down);
      ray.far = (bb.max.y - bb.min.y) * 0.45 + 0.05;
      const hit = ray.intersectObject(base, true).find((h) => h.face && h.face.normal.y > -0.2);
      if (!hit || hit.point.y < bb.min.y + 0.12) continue;
      o.position.set(px, hit.point.y - 0.002, pz);
      o.rotation.y = a + (hash(p.x * 3 + u * 10, p.y, 64) - 0.5) * 0.6;
      // Не вища за проміжок між дошками
      const s = Math.min(1, ((bb.max.y - bb.min.y) * 0.3) / Math.max(0.05, new THREE.Box3().setFromObject(o).max.y - new THREE.Box3().setFromObject(o).min.y));
      if (s < 1) o.scale.multiplyScalar(Math.max(0.5, s));
      o.traverse((m) => { m.castShadow = false; }); // інакше розмита тінь дрібнички падає крізь полицю на підлогу
      o.userData.cell = { x: p.x, y: p.y, w: 1, h: 1 };
      o.userData.prop = p;
      o.userData.baseScale = o.scale.clone();
      group.add(o);
      continue;
    }
    if (p.type === 'shelf' || (p.type === 'obj' && /shelf|bookcase|cabinet|nightstand/.test(p.m || ''))) shelves.set(`${p.x},${p.y}`, o);
    if (p.on && p.fy == null && p.fx != null) {
      const base = tops.get(`${Math.floor(p.fx)},${Math.floor(p.fz)}`);
      if (base) { base.updateMatrixWorld(true); o.position.y = new THREE.Box3().setFromObject(base).max.y - 0.005; }
    } else if (!p.on && ['table', 'counter', 'chest', 'crate', 'barrel', 'obj'].includes(p.type)) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) tops.set(`${p.x + i},${p.y + j}`, o);
    }
    // Вільне розміщення (інструмент ✋ «Рухати» чи клік на стіл / стіну): точна позиція, висота, поворот по всіх осях, розмір
    o.userData.prop = p;
    if (kk !== 1) o.scale.multiplyScalar(kk);
    o.userData.baseScale = o.scale.clone();
    if (p.fx != null && p.fz != null) {
      o.position.x = p.fx - map.width / 2;
      o.position.z = p.fz - map.height / 2;
      o.userData.cell = { x: Math.floor(p.fx), y: Math.floor(p.fz), w: 1, h: 1 };
    }
    if (p.fy != null) o.position.y = p.fy;
    if (Array.isArray(p.r)) o.rotation.set(+p.r[0] || 0, +p.r[1] || 0, +p.r[2] || 0);
    if (Array.isArray(p.sc)) o.scale.set(o.scale.x * (+p.sc[0] || 1), o.scale.y * (+p.sc[1] || 1), o.scale.z * (+p.sc[2] || 1));
    // Вогонь світить (обмежуємо кількість ламп заради швидкості)
    if (o.userData.light && lights < maxLights) {
      const L = o.userData.light;
      const light = new THREE.PointLight(L.color, L.intensity, L.distance, 2);
      light.position.set(0, L.y, 0);
      o.add(light);
      lights++;
    }
    group.add(o);
  }
  parent.add(group);
  return group;
}
