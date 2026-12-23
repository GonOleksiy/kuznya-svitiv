// Ігрове поле в сцені: картинка карти на "столі", низькі стіни, сітка, дерева-фігурки.
import * as THREE from 'three';
import { Batch } from './batch.js';
import { GB, roundValid, addGrime, windowTexture, CUT_H, findBuildings } from './roofs.js';
import { PALISADE_TONE, WOODTOWER_TONE, ROCK_TONE } from './citygen.js';
import { T } from './mapgen.js';
import { renderMapCanvas, treeCanvases, getPalette, shade, makeCanvas } from './maprender.js';
import { PROP3D, buildProps3D, KEY_HEX } from './props3d.js';

let treeTextures = null;
function getTreeTextures() {
  if (!treeTextures) {
    treeTextures = treeCanvases().map((c) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.userData.shared = true;
      return t;
    });
  }
  return treeTextures;
}

const WIN_MAX_H = 0.85; // висота скла вікна (у клітинках)
function brickTexture(color) {
  const c = makeCanvas(64, 64), x = c.getContext('2d');
  x.fillStyle = shade(color, -0.45);
  x.fillRect(0, 0, 64, 64);
  for (let row = 0; row < 4; row++) {
    const off = row % 2 ? 16 : 0;
    for (let col = -1; col < 3; col++) {
      x.fillStyle = shade(color, (Math.random() - 0.5) * 0.25);
      x.fillRect(col * 32 + off + 1, row * 16 + 1, 30, 14);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// Цегла не розтягується з висотою стіни: по вертикалі текстура йде за справжньою висотою (1 клітинка = 4 ряди),
// тож висока стіна має більше рядів цегли, а сусідні стіни різної висоти — ряди на одному рівні
function brickWorldUV(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#if defined( USE_MAP ) && defined( USE_INSTANCING )
  vMapUv.y = ( instanceMatrix * vec4( position, 1.0 ) ).y;
#endif`);
  };
  mat.customProgramCacheKey = () => 'brick-world-uv';
  return mat;
}
// Деревина: волокна вздовж колоди (по вертикалі текстури) і темні сучки
function woodTexture() {
  const c = makeCanvas(64, 64), x = c.getContext('2d');
  x.fillStyle = '#d8d8d8';
  x.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 40; i++) {
    const v = 150 + Math.floor(Math.random() * 90);
    x.fillStyle = `rgba(${v},${v},${v},.5)`;
    x.fillRect(Math.random() * 64, 0, 1 + Math.random() * 2, 64);
  }
  x.fillStyle = 'rgba(60,60,60,.5)';
  for (let i = 0; i < 3; i++) { x.beginPath(); x.ellipse(Math.random() * 64, Math.random() * 64, 2, 4, 0, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// Верх стіни: кам'яні плити з фаскою (світлі — колір дає сама стіна)
function capTexture() {
  const c = makeCanvas(64, 64), x = c.getContext('2d');
  x.fillStyle = '#9a9a9a';
  x.fillRect(0, 0, 64, 64);
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const px = i * 32 + 1, py = j * 32 + 1;
    const v = 228 + Math.floor((Math.random() - 0.5) * 30);
    x.fillStyle = `rgb(${v},${v},${v})`;
    x.fillRect(px, py, 30, 30);
    x.fillStyle = 'rgba(255,255,255,.35)'; // світла фаска зверху-зліва
    x.fillRect(px, py, 30, 2); x.fillRect(px, py, 2, 30);
    x.fillStyle = 'rgba(0,0,0,.18)';       // тінь знизу-справа
    x.fillRect(px, py + 28, 30, 2); x.fillRect(px + 28, py, 2, 30);
    for (let k = 0; k < 6; k++) { // дрібні цятки
      x.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.08})`;
      x.fillRect(px + 3 + Math.random() * 24, py + 3 + Math.random() * 24, 2, 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// Вікно: дерев'яна рама з хрестом і напівпрозоре скло з відблиском
export class Board {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.group = new THREE.Group();
    this.group.matrixAutoUpdate = false; // дошка не рухається — діти не мусять перераховуватися щокадру
    scene.add(this.group);
    this.wallHeight = 0.8;
    this.map = null;
    this.wallMesh = null;
    this.gridLines = null;
    this.props3d = true; // 3D-предмети (можна вимкнути в налаштуваннях карти)
    this.sun = null;     // сонце з тінями задає main.js
  }

  build(map, image = null) {
    this.clear();
    this.map = map;
    this.propObjects = []; // 3D-предмети й дерева (туман війни ховає їх у нерозвіданому)
    const { width: w, height: h } = map;

    const cnv = image ? null : renderMapCanvas(map, { skip3d: this.props3d ? PROP3D : null, doors3d: true }).canvas;
    // Поверх над містом (overlay): порожнеча прозора — крізь неї видно місто внизу
    if (cnv && this.overlay) {
      const cx = cnv.getContext('2d'), k = cnv.width / w;
      for (let i = 0; i < w * h; i++) if (map.cells[i] === T.VOID) cx.clearRect(Math.floor((i % w) * k), Math.floor(Math.floor(i / w) * k), Math.ceil(k) + 1, Math.ceil(k) + 1);
    }
    const tex = image ? new THREE.Texture(image) : new THREE.CanvasTexture(cnv);
    tex.needsUpdate = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    // ⛰️ Рельєф: висоти в кутах клітинок (середнє сусідніх клітинок)
    this.setupElev(map);
    const groundGeo = this.hasElev ? this.terrainGeometry() : new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshBasicMaterial({ map: tex, vertexColors: this.hasElev, alphaTest: this.overlay ? 0.5 : 0 }));
    this.group.add(ground);
    this.ground = ground;

    // Прозора площина, що лише приймає тіні від 3D-предметів і стін
    const shadowCatcher = new THREE.Mesh(groundGeo.clone(), new THREE.ShadowMaterial({ opacity: 0.32 }));
    shadowCatcher.position.y = 0.003;
    shadowCatcher.receiveShadow = true;
    if (!this.overlay) this.group.add(shadowCatcher);
    this.fitSunShadow(w, h);

    // Основа-"стіл" під картою, щоб збоку карта мала товщину
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.5, h + 0.6), new THREE.MeshLambertMaterial({ color: 0x3a2a1e }));
    const floorMin = this.hasElev ? Math.min(0, ...this.corner) : 0;
    this.slabBottom = floorMin - 0.53;
    slab.position.y = floorMin - 0.28; // трохи нижче підлоги, щоб на відстані не "мерехтіла" смуга (z-fighting)
    if (!this.overlay) this.group.add(slab);
    // ⛰️ Боки рельєфу по краю карти — щоб пагорби не «висіли» над столом
    if (this.hasElev && !this.overlay) {
      const W = w + 1, bot = floorMin - 0.03, sp = [];
      const seg = (i0, j0, i1, j1) => {
        const a = this.corner[j0 * W + i0], b = this.corner[j1 * W + i1];
        const x0 = i0 - w / 2, z0 = j0 - h / 2, x1 = i1 - w / 2, z1 = j1 - h / 2;
        sp.push(x0, a, z0, x1, b, z1, x0, bot, z0, x1, b, z1, x1, bot, z1, x0, bot, z0);
      };
      for (let i = 0; i < w; i++) { seg(i, 0, i + 1, 0); seg(i, h, i + 1, h); }
      for (let j = 0; j < h; j++) { seg(0, j, 0, j + 1); seg(w, j, w, j + 1); }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
      sg.computeVertexNormals();
      this.group.add(new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: 0x5b4630, side: THREE.DoubleSide })));
    }

    // Сітка
    const pts = [];
    if (this.hasElev) {
      const cy = (i, j) => this.corner[j * (w + 1) + i] + 0.01;
      for (let j = 0; j <= h; j++) for (let i = 0; i < w; i++) pts.push(i - w / 2, cy(i, j), j - h / 2, i + 1 - w / 2, cy(i + 1, j), j - h / 2);
      for (let i = 0; i <= w; i++) for (let j = 0; j < h; j++) pts.push(i - w / 2, cy(i, j), j - h / 2, i - w / 2, cy(i, j + 1), j + 1 - h / 2);
    } else {
      for (let i = 0; i <= w; i++) pts.push(i - w / 2, 0.004, -h / 2, i - w / 2, 0.004, h / 2);
      for (let j = 0; j <= h; j++) pts.push(-w / 2, 0.004, j - h / 2, w / 2, 0.004, j - h / 2);
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.gridLines = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 }));
    this.group.add(this.gridLines);

    // Стіни
    const wallCells = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (map.cells[y * w + x] === T.WALL) wallCells.push([x, y]);
    if (wallCells.length) {
      const pal = getPalette(map.theme, map.style);
      // Текстури світлі, а колір кожної стіни задає instanceColor: стиль карти або свій колір будинку (map.tone)
      const side = addGrime(brickWorldUV(new THREE.MeshLambertMaterial({ map: brickTexture('#f2f2f2') })), 'wall', map.style === 'desert' ? 0.2 : map.style === 'swamp' || map.style === 'elven' ? 1.4 : 1);
      const top = new THREE.MeshLambertMaterial({ map: capTexture() });
      const geo = new THREE.BoxGeometry(1, 1, 1);
      geo.translate(0, 0.5, 0);
      this.wallMesh = new THREE.InstancedMesh(geo, [side, side, top, side, side, side], wallCells.length);
      this.wallMesh.frustumCulled = false;
      this.wallMesh.castShadow = true;
      this.wallMesh.receiveShadow = true;
      this.wallCells = wallCells;
      const base = new THREE.Color(pal.wall), top2 = new THREE.Color();
      wallCells.forEach(([x, y], i) => {
        const t = map.tone?.[y * w + x];
        this.wallMesh.setColorAt(i, t ? top2.setHex(t) : base);
      });
      this.wallMesh.instanceColor.needsUpdate = true;
      this.group.add(this.wallMesh);
      // 🪟 Вікна: скло над низькою стіною (map.win)
      const winCells = map.win ? wallCells.filter(([x, y]) => map.win[y * w + x]) : [];
      this.winCells = winCells;
      if (winCells.length) {
        // Скло — тонка шибка; рама — справжня дерев'яна: стійки, бруски, хрест-переплет і кам'яне підвіконня
        const wg = new THREE.BoxGeometry(0.9, 1, 0.02);
        wg.translate(0, 0.5, 0);
        this.winMesh = new THREE.InstancedMesh(wg, new THREE.MeshLambertMaterial({ map: windowTexture('glass'), transparent: true, depthWrite: false, side: THREE.DoubleSide }), winCells.length);
        this.winMesh.frustumCulled = false;
        this.group.add(this.winMesh);
        const fb = new GB(), wood = new THREE.Color(0x7a5434), dark = new THREE.Color(0x5a3c24), stone = new THREE.Color(0xd2c7b2);
        for (const sx of [-0.455, 0.455]) fb.box(sx, 0, 0, 0.09, 1, 0.17, wood);
        fb.box(0, 0, 0, 1.0, 0.08, 0.17, wood);
        fb.box(0, 0.92, 0, 1.0, 0.08, 0.17, wood);
        fb.box(0, 0, 0, 0.045, 1, 0.07, dark);
        fb.box(0, 0.47, 0, 0.92, 0.045, 0.07, dark);
        fb.box(0, -0.05, 0, 1.06, 0.06, 0.44, stone);
        this.winFrame = new THREE.InstancedMesh(fb.geometry(), new THREE.MeshLambertMaterial({ map: woodTexture(), vertexColors: true }), winCells.length);
        this.winFrame.frustumCulled = false;
        this.winFrame.castShadow = true;
        this.winFrame.receiveShadow = true;
        this.group.add(this.winFrame);
        // Перемичка над вікном: коли стіна вища за вікно, над склом знову цегла
        this.lintelMesh = new THREE.InstancedMesh(geo, [side, side, top, side, side, side], winCells.length);
        this.lintelMesh.frustumCulled = false;
        this.lintelMesh.castShadow = true;
        this.lintelMesh.receiveShadow = true;
        winCells.forEach(([x, y], i) => {
          const t = map.tone?.[y * w + x];
          this.lintelMesh.setColorAt(i, t ? top2.setHex(t) : base);
        });
        this.lintelMesh.instanceColor.needsUpdate = true;
        this.group.add(this.lintelMesh);
      }
      // Стіна над дверима: двері не ростуть вище ~1.3, а будинок буває на 2–3 поверхи — дірку до даху закладаємо цеглою
      const doorCells = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (map.cells[y * w + x] === T.DOOR) doorCells.push([x, y]);
      this.doorTopCells = doorCells;
      if (doorCells.length) {
        this.doorTopMesh = new THREE.InstancedMesh(geo, [side, side, top, side, side, side], doorCells.length);
        this.doorTopMesh.frustumCulled = false;
        this.doorTopMesh.castShadow = this.doorTopMesh.receiveShadow = true;
        doorCells.forEach(([x, y], i) => {
          let t = 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) t ||= map.tone?.[(y + dy) * w + x + dx] || 0;
          this.doorTopMesh.setColorAt(i, t ? top2.setHex(t) : base);
        });
        this.doorTopMesh.instanceColor.needsUpdate = true;
        this.group.add(this.doorTopMesh);
      }
    }
    // Стіни одного будинку — рівні зверху: однакова висота (як найвища стіна будинку, по ній лягає дах),
    // а на схилі ще й від спільного рівня (найвища точка під будинком)
    this.levelBase = null; this.levelH = null;
    {
      const bs = findBuildings(map);
      if (bs.length) {
        const lb = this.hasElev ? new Float32Array(w * h).fill(NaN) : null, lh = new Float32Array(w * h);
        for (const b of bs) {
          let base = 0, top = 0;
          for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
            const i = y * w + x;
            if (map.cells[i] === T.WALL && !map.win?.[i]) top = Math.max(top, map.heights?.[i] || 0);
            if (lb) base = Math.max(base, this.cellElev(x, y));
          }
          const ids = b.cells ? [...b.cells] : [];
          if (!ids.length) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) ids.push(y * w + x);
          for (const i of ids) {
            if (lb) lb[i] = Math.max(Number.isNaN(lb[i]) ? 0 : lb[i], base);
            if (top && map.cells[i] === T.WALL && !map.win?.[i] && (map.heights?.[i] || 0) > 0.3) lh[i] = Math.max(lh[i], top);
          }
        }
        this.levelBase = lb; this.levelH = lh;
      }
    }
    this.buildRound(map);
    this.setWallHeight(this.wallHeight);

    this.buildDoors(map);
    this.updateDoorHeights();
    this.doorRoots = [...(this.doorObjs?.values() || [])].map((d) => d.root);
    // Двері нерухомі, поки їх не відчиняють: матриці рахуємо лише при зміні
    for (const r of this.doorRoots) { r.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; }); r.updateMatrixWorld(true); }
    this.doorBatch = this.doorRoots.length ? new Batch(this.group, this.doorRoots) : null;

    // 3D-предмети
    if (this.props3d) {
      const pg = buildProps3D(map, this.group);
      this.propObjects = pg.children.slice();
      if (this.hasElev) for (const o of this.propObjects) o.position.y += this.heightAt(o.position.x, o.position.z);
      // ⚡ однакові деталі — пачками (ілюзії лишаються окремо: майстер бачить їх прозорими)
      this.propBatch = new Batch(pg, this.propObjects, { skip: (o) => !!o.userData.prop?.ill });
      // Предмети нерухомі: не перераховуємо їхні матриці щокадру (ґізмо вмикає це для вибраного)
      pg.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });
      pg.updateMatrixWorld(true);
      return;
    }

    // Дерева (паперові, коли 3D вимкнено)
    const trees = map.props.filter((p) => p.type === 'tree');
    if (trees.length) {
      const mats = getTreeTextures().map((t) => new THREE.SpriteMaterial({ map: t, alphaTest: 0.5 }));
      for (const p of trees) {
        const s = new THREE.Sprite(mats[(p.v || 0) % mats.length]);
        s.center.set(0.5, 0.04);
        const hgt = p.s || 2.2;
        s.scale.set((hgt * 256) / 384, hgt, 1);
        s.position.set(p.x - w / 2 + 0.5, this.cellElev(p.x, p.y), p.y - h / 2 + 0.5);
        s.userData.cell = { x: p.x, y: p.y, w: 1, h: 1 };
        this.propObjects.push(s);
        this.group.add(s);
      }
    }
  }

  // 🚪 Стулки дверей: відчиняються на завісах; замкнені мають окуття й кольоровий замок
  buildDoors(map) {
    this.doorObjs = new Map();
    this.doorPick = [];
    const { width: w, height: h, cells } = map;
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? T.VOID : cells[y * w + x]);
    const solid = (t) => t === T.WALL || t === T.VOID;
    // Двері круглих башт стоять у прорізі по дотичній до кола, а не по сітці
    const rdoor = new Map();
    for (const o of map.round || []) if (o.door && !o.solid) rdoor.set(o.door[1] * w + o.door[0], o);
    this.roundDoors = new Set(rdoor.keys());
    // 🚪 Дерев'яні двері з дощок: планки, поперечини, косинка ззаду, ковані петлі з заклепками, кільце-ручка й одвірок.
    // Колір і окуття — під місцевість: підземелля й замок — темний дуб і залізні ґрати у віконці, місто — фарбовані двері
    const kind = map.base || map.theme || 'dungeon';
    const hash = (x, y, k) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
    const WOOD = { dungeon: [0x4a3020, 0x3e2818], castle: [0x5a3a22, 0x4a2e1a], tavern: [0x7a4a26, 0x6b3f20], forest: [0x6b4a2a, 0x5d4024], city: [0x6b4220] };
    const PAINT = [0x6b4220, 0x2f5a3a, 0x2e4a6e, 0x7a2e24, 0x5a3a6a, 0x6b4220, 0x8a6a2e];
    const matCache = new Map();
    const lam = (c) => { if (!matCache.has(c)) matCache.set(c, new THREE.MeshLambertMaterial({ color: c })); return matCache.get(c); };
    const tint = (c, f) => new THREE.Color(c).multiplyScalar(f).getHex();
    const iron = new THREE.MeshLambertMaterial({ color: 0x2b2b30 });
    const brass = new THREE.MeshLambertMaterial({ color: 0xc9973a, emissive: 0x2a1a05 });
    const dark = iron;
    const N = 5, PW = 0.94 / N;
    const plankGeo = new THREE.BoxGeometry(PW - 0.012, 0.97, 0.07);
    const battenGeo = new THREE.BoxGeometry(0.92, 0.09, 0.03);
    const braceGeo = new THREE.BoxGeometry(0.08, 0.78, 0.03);
    const strapGeo = new THREE.BoxGeometry(0.5, 0.05, 0.015);
    const strapEndGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.015, 10);
    const studGeo = new THREE.SphereGeometry(0.016, 6, 4);
    const ringGeo = new THREE.TorusGeometry(0.055, 0.012, 6, 14);
    const plateGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.012, 10);
    const jambGeo = new THREE.BoxGeometry(0.07, 1.04, 0.16);
    const lintelGeo = new THREE.BoxGeometry(1.06, 0.08, 0.17);
    // Обшивка прорізу на всю товщу стіни — двері сидять у стіні, а не стоять окремою рамкою
    const liningGeo = new THREE.BoxGeometry(0.03, 1.06, 0.98), liningTopGeo = new THREE.BoxGeometry(1.07, 0.03, 0.98);
    const barGeo = new THREE.BoxGeometry(0.012, 0.16, 0.02);
    const winGeo = new THREE.BoxGeometry(0.2, 0.18, 0.075);
    const bandGeo = new THREE.BoxGeometry(0.96, 0.06, 0.1);
    bandGeo.translate(0.47, 0, 0);
    const knob = brass;
    const onLeaf = (pivot, geo, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; pivot.add(o); return o; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (at(x, y) !== T.DOOR) continue;
      const idx = y * w + x;
      const horiz = solid(at(x - 1, y)) || solid(at(x + 1, y)) || !(solid(at(x, y - 1)) || solid(at(x, y + 1)));
      const root = new THREE.Group();
      root.position.set(x - w / 2 + 0.5, this.cellElev(x, y), y - h / 2 + 0.5);
      root.rotation.y = horiz ? 0 : Math.PI / 2;
      const ro = rdoor.get(idx);
      if (ro) {
        const a = Math.atan2(y + 0.5 - ro.y, x + 0.5 - ro.x), rm = ro.r - 0.3;
        root.position.set(ro.x - w / 2 + Math.cos(a) * rm, this.cellElev(x, y), ro.y - h / 2 + Math.sin(a) * rm);
        root.rotation.y = -(a + Math.PI / 2);
      }
      const pivot = new THREE.Group();
      pivot.position.x = -0.47;
      const base = kind === 'city' ? PAINT[Math.floor(hash(x, y, 1) * PAINT.length) % PAINT.length] : (WOOD[kind] || WOOD.dungeon)[Math.floor(hash(x, y, 2) * 2) % (WOOD[kind] || WOOD.dungeon).length];
      const heavy = kind === 'dungeon' || kind === 'castle';
      let leaf = null;
      for (let i = 0; i < N; i++) {
        const pl = onLeaf(pivot, plankGeo, lam(tint(base, 0.88 + hash(x + i, y, 3) * 0.24)), PW * (i + 0.5), 0.5, 0);
        pl.receiveShadow = true;
        pl.userData.door = idx;
        this.doorPick.push(pl);
        leaf ||= pl;
      }
      const bat = lam(tint(base, 0.72));
      for (const by of [0.2, 0.8]) { onLeaf(pivot, battenGeo, bat, 0.47, by, -0.05); }
      onLeaf(pivot, braceGeo, bat, 0.47, 0.5, -0.05, 0, Math.atan2(0.7, 0.6) - Math.PI / 2 + 0.35);
      // Ковані петлі з боку завіс, із заклепками
      for (const by of heavy ? [0.18, 0.5, 0.82] : [0.2, 0.8]) {
        onLeaf(pivot, strapGeo, iron, 0.25, by, 0.042);
        onLeaf(pivot, strapEndGeo, iron, 0.5, by, 0.042, Math.PI / 2);
        for (const sx of [0.08, 0.24, 0.4]) onLeaf(pivot, studGeo, iron, sx, by, 0.052);
      }
      // Кільце-ручка з обох боків
      for (const z of [0.045, -0.045]) {
        onLeaf(pivot, plateGeo, brass, 0.8, 0.47, z, Math.PI / 2);
        const r = onLeaf(pivot, ringGeo, brass, 0.8, 0.41, z + Math.sign(z) * 0.01);
        r.rotation.y = 0;
      }
      // Віконце з ґратами (підземелля, замок)
      if (heavy) {
        onLeaf(pivot, winGeo, lam(0x0e0b08), 0.47, 0.8, 0.002);
        for (const bx of [-0.06, 0, 0.06]) for (const z of [0.04, -0.04]) onLeaf(pivot, barGeo, iron, 0.47 + bx, 0.8, z);
      }
      // Одвірок — не обертається разом із дверима
      const fr = lam(tint(base, 0.6));
      for (const jx of [-0.5, 0.5]) { const j = new THREE.Mesh(jambGeo, fr); j.position.set(jx, 0.52, 0); j.castShadow = true; root.add(j); }
      const li = new THREE.Mesh(lintelGeo, fr); li.position.set(0, 1.02, 0); li.castShadow = true; root.add(li);
      if (!ro) {
        const lc = lam(tint(base, 0.5));
        for (const jx of [-0.52, 0.52]) { const j = new THREE.Mesh(liningGeo, lc); j.position.set(jx, 0.53, 0); j.receiveShadow = true; root.add(j); }
        const lt = new THREE.Mesh(liningTopGeo, lc); lt.position.set(0, 1.065, 0); root.add(lt);
      }
      const k = onLeaf(pivot, studGeo, knob, 0.8, 0.47, 0.06);
      k.visible = false;
      // Окуття й замок (видно, поки двері замкнені)
      const lock = new THREE.Group();
      for (const by of [0.22, 0.78]) { const b = new THREE.Mesh(bandGeo, dark); b.position.y = by; lock.add(b); }
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.05), new THREE.MeshLambertMaterial({ color: 0xffffff, emissiveIntensity: 0.5 }));
      pad.position.set(0.8, 0.45, 0.08);
      const pad2 = pad.clone(); pad2.position.z = -0.08;
      lock.add(pad, pad2);
      lock.userData.pads = [pad, pad2];
      lock.visible = false;
      pivot.add(lock);
      root.add(pivot);
      root.userData.cell = { x, y, w: 1, h: 1 };
      this.group.add(root);
      this.propObjects.push(root);
      this.doorObjs.set(idx, { root, pivot, lock, x, y, open: 0, target: 0 });
    }
    this.setDoorState(this.doorState || {}, map.locks || {});
  }

  // doors: { індекс: { o: відчинені, u: відімкнені } }, locks: { індекс: колір ключа }
  setDoorState(doors = {}, locks = {}) {
    this.doorState = doors;
    if (!this.doorObjs) return;
    let anim = false;
    for (const [idx, d] of this.doorObjs) {
      const st = doors[idx] || {};
      const color = locks[idx];
      const locked = !!color && !st.u;
      d.lock.visible = locked;
      if (locked) for (const p of d.lock.userData.pads) { p.material.color.set(KEY_HEX[color] || '#d9783a'); p.material.emissive.set(KEY_HEX[color] || '#d9783a'); }
      d.target = st.o ? 1 : 0;
      if (d.target !== d.open) anim = true;
    }
    this.updateDoorHeights();
    if (anim && !this.doorAnim) {
      const step = () => {
        let more = false;
        for (const d of this.doorObjs.values()) {
          if (d.open === d.target) continue;
          d.open += Math.sign(d.target - d.open) * 0.08;
          if (Math.abs(d.open - d.target) < 0.08) d.open = d.target;
          else more = true;
          d.pivot.rotation.y = -d.open * Math.PI * 0.48;
          d.pivot.updateMatrix();
          d.pivot.updateMatrixWorld(true);
          this.doorBatch?.sync([d.root]);
        }
        this.doorAnim = more ? requestAnimationFrame(step) : 0;
      };
      this.doorAnim = requestAnimationFrame(step);
    }
  }

  // ⭕ Круглі вежі й башточки: гладкі циліндри з цегли замість «сходинок» із кубиків (усі — один меш)
  buildRound(map) {
    this.roundHide = new Set();
    this.roundMesh = null;
    const list = map.round || [];
    const { width: w, height: h } = map;
    const pal = getPalette(map.theme, map.style);
    const g = new GB(), wd = new GB(), rk = new GB(), fr = new GB(), wn = new GB(), st = new GB();
    this.buildPalisade(map, wd);
    this.buildRocks(map, rk);
    if (!list.length && !wd.count && !rk.count && !map.crenel?.length && !map.gates?.length && !map.wtowers?.length) return;
    const N = 40;
    for (const o of list) {
      const cells = roundValid(map, o);
      if (!cells) continue;
      for (const i of cells) this.roundHide.add(i);
      if (o.top === 'wood') { this.woodTower(map, o, cells, wd); continue; }
      let base = Infinity;
      for (const i of cells) base = Math.min(base, this.cellElev(i % w, Math.floor(i / w)));
      if (!isFinite(base)) base = 0;
      const cx = o.x - w / 2, cz = o.y - h / 2, y0 = base - 0.02, y1 = base + o.h;
      const Ro = o.r + (o.solid ? 0.4 : 0.35), Ri = Math.max(0.3, o.r - 0.95);
      const col = new THREE.Color(o.tone || pal.wall), capC = col.clone().multiplyScalar(1.12);
      const P = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
      const out = (a) => new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      // Проріз для дверей — рівний, з паралельними укосами, точно по ширині одвірка (рама дверей щільно в ньому);
      // стіна над дверима — частина того самого циліндра
      let gapA = null;
      const DHW = 0.54, dA = (a) => Math.atan2(Math.sin(a - gapA), Math.cos(a - gapA));
      if (o.door && !o.solid) gapA = Math.atan2(o.door[1] + 0.5 - o.y, o.door[0] + 0.5 - o.x);
      const gO = gapA != null ? Math.asin(Math.min(0.99, DHW / Ro)) : 0, gI = gapA != null ? Math.asin(Math.min(0.99, DHW / Ri)) : 0;
      const lint = o.h > 1.5, yl = base + Math.min(o.h - 0.1, 1.06 * Math.min(1.3, Math.max(0.25, o.h * 0.92)) + 0.02);
      const inDoor = (a) => gapA != null && Math.abs(dA(a)) < gI + 0.06;
      // Башточка при куті дому: частина кола, що всередині дому, не будується (там спільна кімната)
      const att = o.attach, inHouse = (a, r = Ro) => {
        if (!att) return false;
        const x = o.x + Math.cos(a) * r, y = o.y + Math.sin(a) * r;
        return x > att[0] + 0.98 && y > att[1] + 0.98 && x < att[2] - 0.98 && y < att[3] - 0.98;
      };
      const inGap = (a) => inDoor(a) || inHouse(a);
      // Сходи (параметри потрібні вже тут — вікна йдуть уздовж них)
      const hollow = !o.solid && o.h > 1.4, smallT = Ri < 1.2;
      const sTop = o.h - (smallT ? 0.45 : 0.7), sSweep = Math.PI * 2 * (smallT ? 1.15 : 1.0), sA0 = o.stair ?? (gapA != null ? gapA + 0.7 : 0);
      // Справжні вікна — прорізи наскрізь у стіні над сходами, що піднімаються вздовж неї (лише в порожнистих баштах)
      const wseg = new Map(), segA = (Math.PI * 2) / N;
      if (hollow) {
        const cnt = Math.max(2, Math.round(sSweep / 1.25)), step = sSweep / cnt;
        for (let j = 0; j < cnt; j++) {
          const d = step * (j + 0.6), th = sA0 + d, ys = base + (sTop * d) / sSweep;
          const yb = Math.max(base + 0.55, ys + 0.5), yt = yb + 0.55;
          if (yt > y1 - 0.2) continue;
          const k = ((Math.floor(th / segA) % N) + N) % N, am = (k + 0.5) * segA;
          if (inGap(am) || inGap(am - segA) || inGap(am + segA) || wseg.has(k)) continue;
          const ox = Math.floor(o.x + Math.cos(am) * (Ro + 0.6)), oy = Math.floor(o.y + Math.sin(am) * (Ro + 0.6)), c = map.cells[oy * w + ox];
          if (ox < 0 || oy < 0 || ox >= w || oy >= h || c === T.FLOOR || c === T.WALL || c === T.DOOR) continue;
          wseg.set(k, [yb, yt]);
        }
      }
      const up = new THREE.Vector3(0, 1, 0), dn = new THREE.Vector3(0, -1, 0);
      const wallQ = (a0, a1, r, ya, yb, nrm, inner) => g.poly(inner ? [P(a1, r, ya), P(a0, r, ya), P(a0, r, yb), P(a1, r, yb)] : [P(a0, r, ya), P(a1, r, ya), P(a1, r, yb), P(a0, r, yb)],
        inner ? [[a1 * r, ya], [a0 * r, ya], [a0 * r, yb], [a1 * r, yb]] : [[a0 * r, ya], [a1 * r, ya], [a1 * r, yb], [a0 * r, yb]], col, nrm);
      const sillC = new THREE.Color(0xd8cfbf).lerp(col, 0.3), glassW = new THREE.Color(0xffffff);
      for (let k = 0; k < N; k++) {
        const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2;
        if (inHouse(am)) continue;
        const win = wseg.get(k);
        const near = gapA != null && Math.abs(dA(am)) < gI + segA;
        if (near) {
          // Сегмент біля дверей: ріжемо точно по краю прорізу (зовні й усередині різні кути — укоси паралельні)
          for (const [r, gg, inner] of [[Ro, gO, false], [Ri, gI, true]]) {
            const r0 = dA(a0), cuts = [r0, ...[-gg, gg].filter((c) => c > r0 && c < r0 + segA), r0 + segA];
            for (let i = 0; i + 1 < cuts.length; i++) {
              const sA = cuts[i], eA = cuts[i + 1], inG = Math.abs((sA + eA) / 2) < gg;
              if (inG && !lint) continue;
              const nrm = out(gapA + (sA + eA) / 2);
              wallQ(gapA + sA, gapA + eA, r, inG ? yl : y0, y1, inner ? nrm.negate() : nrm, inner);
            }
          }
        } else if (win) {
          // Проріз: стіна нижче й вище вікна, укоси (підвіконня, перемичка, бокові), скло посередині товщі
          const [yb, yt] = win, b0 = a0 + segA * 0.12, b1 = a1 - segA * 0.12;
          for (const [ya, yz] of [[y0, yb], [yt, y1]]) { wallQ(a0, a1, Ro, ya, yz, out(am), false); wallQ(a0, a1, Ri, ya, yz, out(am).negate(), true); }
          for (const [c0, c1] of [[a0, b0], [b1, a1]]) { wallQ(c0, c1, Ro, yb, yt, out(am), false); wallQ(c0, c1, Ri, yb, yt, out(am).negate(), true); }
          g.poly([P(b0, Ri, yb), P(b1, Ri, yb), P(b1, Ro, yb), P(b0, Ro, yb)], [[0, 0], [1, 0], [1, 1], [0, 1]], sillC, up);
          g.poly([P(b0, Ro, yt), P(b1, Ro, yt), P(b1, Ri, yt), P(b0, Ri, yt)], [[0, 0], [1, 0], [1, 1], [0, 1]], col, dn);
          g.poly([P(b0, Ri, yb), P(b0, Ro, yb), P(b0, Ro, yt), P(b0, Ri, yt)], [[0, yb], [1, yb], [1, yt], [0, yt]], col, out(b0 + Math.PI / 2));
          g.poly([P(b1, Ro, yb), P(b1, Ri, yb), P(b1, Ri, yt), P(b1, Ro, yt)], [[0, yb], [1, yb], [1, yt], [0, yt]], col, out(b1 - Math.PI / 2));
          // Кам'яне підвіконня назовні
          g.poly([P(b0 - 0.02, Ro + 0.12, yb - 0.02), P(b1 + 0.02, Ro + 0.12, yb - 0.02), P(b1 + 0.02, Ro, yb - 0.02), P(b0 - 0.02, Ro, yb - 0.02)], [[0, 0], [1, 0], [1, 1], [0, 1]], sillC, up);
          g.poly([P(b0 - 0.02, Ro + 0.12, yb - 0.1), P(b1 + 0.02, Ro + 0.12, yb - 0.1), P(b1 + 0.02, Ro + 0.12, yb - 0.02), P(b0 - 0.02, Ro + 0.12, yb - 0.02)], [[0, 0], [1, 0], [1, 1], [0, 1]], sillC, out(am));
          const rm = (Ri + Ro) / 2;
          wn.poly([P(b1, rm, yb), P(b0, rm, yb), P(b0, rm, yt), P(b1, rm, yt)], [[0, 0], [1, 0], [1, 1], [0, 1]], glassW, out(am));
        } else {
          wallQ(a0, a1, Ro, y0, y1, out(am), false);
          if (!o.solid) wallQ(a0, a1, Ri, y0, y1, out(am).negate(), true);
        }
        if (!o.solid) {
          if (!near || lint || Math.abs(dA(am)) > gO) g.poly([P(a0, Ri, y1), P(a1, Ri, y1), P(a1, Ro, y1), P(a0, Ro, y1)], [[0, 0], [1, 0], [1, 1], [0, 1]], capC, up);
          // Торці там, де башточка входить у дім
          if (inHouse(a0 - (a1 - a0) / 2)) g.poly([P(a0, Ri, y0), P(a0, Ro, y0), P(a0, Ro, y1), P(a0, Ri, y1)], [[0, y0], [1, y0], [1, y1], [0, y1]], col, out(a0 - Math.PI / 2));
          if (inHouse(a1 + (a1 - a0) / 2)) g.poly([P(a1, Ro, y0), P(a1, Ri, y0), P(a1, Ri, y1), P(a1, Ro, y1)], [[0, y0], [1, y0], [1, y1], [0, y1]], col, out(a1 + Math.PI / 2));
        } else {
          // Суцільна вежа: верх — кам'яна площадка, текстура лягає рівно (за x/z), а не розтягується від центру
          const [ax, , az] = P(a1, Ro, y1), [bx, , bz] = P(a0, Ro, y1);
          g.poly([[cx, y1, cz], [ax, y1, az], [bx, y1, bz]], [[cx, cz], [ax, az], [bx, bz]], capC.clone().multiplyScalar(0.92), up);
        }
      }
      // Укоси дверного прорізу (пласкі, паралельні осі дверей) і низ перемички — в обидва боки, щоб не зникали
      if (gapA != null) {
        const two = (pts, uv, c, n) => { g.poly(pts, uv, c, n); g.poly([...pts].reverse(), [...uv].reverse(), c, n.clone().negate()); };
        const yt = lint ? yl : y1;
        for (const sg of [-1, 1]) two([P(gapA + sg * gI, Ri, y0), P(gapA + sg * gO, Ro, y0), P(gapA + sg * gO, Ro, yt), P(gapA + sg * gI, Ri, yt)], [[0, y0], [1, y0], [1, yt], [0, yt]], col, out(gapA - sg * Math.PI / 2));
        if (lint) for (let k = 0; k < 6; k++) {
          const t0 = -1 + k / 3, t1 = -1 + (k + 1) / 3;
          two([P(gapA + t0 * gI, Ri, yl), P(gapA + t1 * gI, Ri, yl), P(gapA + t1 * gO, Ro, yl), P(gapA + t0 * gO, Ro, yl)], [[0, 0], [1, 0], [1, 1], [0, 1]], col, dn);
        }
      }
      // Зубці нагорі (вежі муру)
      // Кільце парапету по краю й високі зубці через один — дугами, що йдуть по колу башти
      if (o.top === 'crenel') {
        const ring = (a0, a1, r0, ya, yb) => {
          const S = Math.max(2, Math.ceil((a1 - a0) / 0.14)), da = (a1 - a0) / S;
          for (let k = 0; k < S; k++) {
            const b0 = a0 + k * da, b1 = b0 + da, bm = (b0 + b1) / 2;
            g.poly([P(b0, Ro, ya), P(b1, Ro, ya), P(b1, Ro, yb), P(b0, Ro, yb)], [[b0 * Ro, ya], [b1 * Ro, ya], [b1 * Ro, yb], [b0 * Ro, yb]], col, out(bm));
            g.poly([P(b1, r0, ya), P(b0, r0, ya), P(b0, r0, yb), P(b1, r0, yb)], [[b1 * r0, ya], [b0 * r0, ya], [b0 * r0, yb], [b1 * r0, yb]], col, out(bm).negate());
            g.poly([P(b0, r0, yb), P(b1, r0, yb), P(b1, Ro, yb), P(b0, Ro, yb)], [[0, 0], [1, 0], [1, 0.3], [0, 0.3]], capC, up);
          }
          for (const [a, sg] of [[a0, -1], [a1, 1]]) g.poly([P(a, r0, ya), P(a, Ro, ya), P(a, Ro, yb), P(a, r0, yb)], [[0, ya], [0.3, ya], [0.3, yb], [0, yb]], col, out(a + sg * Math.PI / 2));
        };
        const T = 0.3, r0 = Ro - T, M = Math.max(10, Math.round(Ro * 6) & ~1);
        ring(0, Math.PI * 2, r0, y1, y1 + 0.22);
        for (let k = 0; k < M; k += 2) ring((k / M) * Math.PI * 2, ((k + 1) / M) * Math.PI * 2, r0, y1 + 0.22, y1 + 0.62);
      }
      // Гвинтові сходи всередині порожнистої башти. Кожна сходинка — товстий брус, вмурований у стіну (заходить у неї
      // й лежить на попередній), тож уся драбина — суцільна спіраль від підлоги. Нагорі вона виводить на галерею —
      // дерев'яне кільце вздовж стіни на кронштейнах, з поруччям і люком на дах (драбинка).
      if (hollow) {
        const small = smallT, r1 = Ri + 0.06, r0 = small ? 0.12 : Math.max(0.2, Ri - 0.55), r0g = small ? 0.12 : Math.max(0.2, Ri - 0.5);
        const top = sTop, n = Math.max(8, Math.round(top / 0.19)), sweep = sSweep, da = sweep / n;
        const a0 = sA0, la = a0 + sweep, yl = base + top;
        const stepC = new THREE.Color(0x8a6440), sideC = new THREE.Color(0x5e4128);
        const quad = (pts, uw, vh, c, nrm) => st.poly(pts, [[0, 0], [uw, 0], [uw, vh], [0, vh]], c, nrm);
        // Сегмент кільця [b0,b1]×[ra,rb] від yb до yt — верх, низ, торці й внутрішній бік
        const slab = (b0, b1, ra, rb, yb, yt, c, dk, ends = true) => {
          const L = (b1 - b0) * rb, d = rb - ra;
          quad([P(b0, ra, yt), P(b0, rb, yt), P(b1, rb, yt), P(b1, ra, yt)], d, L, c, up);
          quad([P(b0, rb, yb), P(b0, ra, yb), P(b1, ra, yb), P(b1, rb, yb)], d, L, dk, dn);
          quad([P(b1, ra, yb), P(b0, ra, yb), P(b0, ra, yt), P(b1, ra, yt)], L, yt - yb, dk, out((b0 + b1) / 2).negate());
          if (ends) {
            quad([P(b0, ra, yb), P(b0, rb, yb), P(b0, rb, yt), P(b0, ra, yt)], d, yt - yb, dk, out(b0 - Math.PI / 2));
            quad([P(b1, rb, yb), P(b1, ra, yb), P(b1, ra, yt), P(b1, rb, yt)], d, yt - yb, dk, out(b1 + Math.PI / 2));
          }
        };
        const rise = top / n;
        for (let k = 0; k < n; k++) {
          const b0 = a0 + k * da, b1 = b0 + da * 1.04, yt = base + (k + 1) * rise;
          if (inHouse((b0 + b1) / 2, r1)) continue;
          const tint = stepC.clone().multiplyScalar(0.9 + ((k * 37) % 7) / 30);
          // Брус сходинки глибиною у дві висоти — низ спирається на попередню, перша стоїть на підлозі
          slab(b0, b1, r0, r1, Math.max(base, yt - rise * 2.6), yt, tint, sideC);
          // Поруччя: стовпчик на кожній другій сходинці
          if (!small && k % 2 === 0) { const [x, , z] = P((b0 + b1) / 2, r0 + 0.04, 0); st.box(x, yt, z, 0.05, 0.6, 0.05, sideC); }
        }
        // Поручень — похила жердина по стовпчиках
        if (!small) for (let k = 0; k + 2 < n; k += 2) {
          const bm0 = a0 + (k + 0.52) * da, bm1 = a0 + (k + 2.52) * da;
          if (inHouse(bm0, r1) || inHouse(bm1, r1)) continue;
          const h0 = base + (k + 1) * rise + 0.6, h1 = base + (k + 3) * rise + 0.6, rr = r0 + 0.04;
          st.poly([P(bm0, rr - 0.03, h0 - 0.05), P(bm1, rr - 0.03, h1 - 0.05), P(bm1, rr - 0.03, h1), P(bm0, rr - 0.03, h0)], [[0, 0], [1, 0], [1, 0.05], [0, 0.05]], sideC, out((bm0 + bm1) / 2).negate());
          st.poly([P(bm0, rr - 0.03, h0), P(bm1, rr - 0.03, h1), P(bm1, rr + 0.03, h1), P(bm0, rr + 0.03, h0)], [[0, 0], [1, 0], [1, 0.05], [0, 0.05]], sideC, up);
        }
        if (small) { // центральний стовп від підлоги до галереї
          for (let k = 0; k < 8; k++) {
            const c0 = (k / 8) * Math.PI * 2, c1 = ((k + 1) / 8) * Math.PI * 2;
            st.poly([P(c0, 0.12, base), P(c1, 0.12, base), P(c1, 0.12, yl + 0.05), P(c0, 0.12, yl + 0.05)], [[0, 0], [0.1, 0], [0.1, top], [0, top]], sideC, out((c0 + c1) / 2));
          }
        }
        // Галерея нагорі: кільце довкола всієї башти, крім отвору над останнім прольотом сходів
        const hole = small ? 1.2 : 1.5, gs = Math.max(10, Math.round(Ri * 9)), gA = Math.PI * 2 - hole;
        for (let k = 0; k < gs; k++) {
          const c0 = la + (k / gs) * gA, c1 = la + ((k + 1) / gs) * gA * 1.01, cm = (c0 + c1) / 2;
          if (inHouse(cm, r1)) continue;
          slab(c0, c1, r0g, r1, yl - 0.1, yl, stepC.clone().multiplyScalar(0.92 + (k % 3) * 0.05), sideC, false);
          // Кронштейни під галереєю, вмуровані в стіну
          if (k % 2 === 0) { const [x, , z] = P(cm, r1 - 0.2, 0); st.box(x, yl - 0.42, z, 0.08, 0.32, 0.08, sideC); }
          // Поруччя галереї
          if (!small) {
            const [x, , z] = P(c0, r0g + 0.04, 0); st.box(x, yl, z, 0.05, 0.55, 0.05, sideC);
            st.poly([P(c0, r0g + 0.01, yl + 0.5), P(c1, r0g + 0.01, yl + 0.5), P(c1, r0g + 0.07, yl + 0.5), P(c0, r0g + 0.07, yl + 0.5)], [[0, 0], [1, 0], [1, 0.05], [0, 0.05]], sideC, up);
            st.poly([P(c1, r0g + 0.01, yl + 0.45), P(c0, r0g + 0.01, yl + 0.45), P(c0, r0g + 0.01, yl + 0.5), P(c1, r0g + 0.01, yl + 0.5)], [[0, 0], [1, 0], [1, 0.05], [0, 0.05]], sideC, out(cm).negate());
          }
        }
        // Драбинка з галереї до люка в даху
        { const am = la + gA * 0.5, [x, , z] = P(am, r1 - 0.12, 0), tx = -Math.sin(am), tz = Math.cos(am), yt = base + o.h;
          if (!inHouse(am, r1) && yt - yl > 0.25) {
            for (const sg of [-1, 1]) st.box(x + tx * 0.16 * sg, yl, z + tz * 0.16 * sg, 0.05, yt - yl + 0.1, 0.05, sideC);
            for (let y = yl + 0.18; y < yt; y += 0.2) st.box(x, y, z, Math.abs(tx) * 0.32 + 0.04, 0.035, Math.abs(tz) * 0.32 + 0.04, sideC);
          } }
      }
    }
    // 🏰 Зубці кам'яного муру (зовнішній край бойового ходу й квадратних веж)
    for (const [i, m] of map.crenel || []) {
      const x = i % w, y = Math.floor(i / w);
      if (map.cells[i] !== T.WALL) continue;
      const top = this.wallBase(x, y) + this.hAt(i, this.wallHeight), col = new THREE.Color(map.tone?.[i] || pal.wall).multiplyScalar(0.97);
      const X = x - w / 2, Z = y - h / 2, D = 0.24, MW = 0.3, MH = 0.42;
      const k = (x * 7 + y * 3) % 2; // зубці через один уздовж усього муру
      for (const [bit, horiz, fix] of [[1, true, 0], [2, true, 1 - D], [4, false, 0], [8, false, 1 - D]]) {
        if (!(m & bit)) continue;
        // Низький парапет на всю довжину й зубці над ним
        if (horiz) g.box(X + 0.5, top, Z + fix + D / 2, 1, 0.16, D, col); else g.box(X + fix + D / 2, top, Z + 0.5, D, 0.16, 1, col);
        for (const c of k ? [0.25] : [0.75]) {
          if (horiz) g.box(X + c, top + 0.16, Z + fix + D / 2, MW, MH - 0.16, D, col);
          else g.box(X + fix + D / 2, top + 0.16, Z + c, D, MH - 0.16, MW, col);
        }
      }
    }
    // 🚪 Брами: кам'яна арка над проїздом, стулки відчинені всередину, піднята ґрата. Окремий меш —
    // фігурки проходять під аркою, а не вилазять на неї (main.surfaceY його не бачить)
    const gt = new GB(), gw = new GB();
    for (const G of map.gates || []) {
      const W = G.horiz ? G.w : G.h, U0 = G.horiz ? G.x : G.y, V0 = G.horiz ? G.y : G.x;
      let base = Infinity;
      for (let j = G.y; j < G.y + G.h; j++) for (let i = G.x; i < G.x + G.w; i++) base = Math.min(base, this.cellElev(i, j));
      const H0 = G.wallH || 2.6, spring = Math.min(1.25, H0 * 0.42), crown = H0 - 0.45, col = new THREE.Color(0x8e8a82), dark = new THREE.Color(0x2a2a2e);
      const at = (u, v) => (G.horiz ? [u - w / 2, v - h / 2] : [v - w / 2, u - h / 2]);
      const box = (B, u, v, su, y, sy, sv, c) => { const [x, z] = at(u, v); B.box(x, y, z, G.horiz ? su : sv, sy, G.horiz ? sv : su, c); };
      const N = Math.max(8, W * 5);
      for (let k = 0; k < N; k++) {
        const u = U0 + (k + 0.5) * W / N, t = (u - U0 - W / 2) / (W / 2), ya = spring + (crown - spring) * Math.sqrt(Math.max(0, 1 - t * t));
        box(gt, u, V0 + 1, W / N + 0.01, base + ya, H0 - ya, 2, col);
      }
      // Зубці над брамою з боку поля
      const vo = G.out < 0 ? V0 + 0.12 : V0 + 1.88;
      box(gt, U0 + W / 2, vo, W, base + H0, 0.16, 0.24, col);
      for (let u = U0 + 0.25; u < U0 + W; u += 0.6) box(gt, u, vo, 0.3, base + H0 + 0.16, 0.26, 0.24, col);
      // Піднята ґрата з гострими кінцями біля зовнішнього краю арки
      const vg = G.out < 0 ? V0 + 0.45 : V0 + 1.55;
      for (let u = U0 + 0.2; u < U0 + W - 0.1; u += 0.22) {
        const t = (u - U0 - W / 2) / (W / 2), ya = spring + (crown - spring) * Math.sqrt(Math.max(0, 1 - t * t));
        box(gw, u, vg, 0.04, base + ya - 0.32, 0.34, 0.05, dark);
      }
      // Стулки: на завісах одразу за ґратою, відчинені всередину вздовж стінок проїзду — їх видно крізь арку
      const dir = G.out < 0 ? 1 : -1, L = Math.min(1.5, W / 2 - 0.05), vin = vg + dir * 0.12, hl = spring + (crown - spring) * 0.55;
      const wood = new THREE.Color(0x6b4220), band = new THREE.Color(0x2b2b30);
      for (const uh of [U0 + 0.1, U0 + W - 0.1]) {
        box(gw, uh, vin + dir * L / 2, 0.1, base, hl, L, wood);
        for (const yb of [0.25, hl - 0.3]) box(gw, uh, vin + dir * L / 2, 0.12, base + yb, 0.07, L * 0.92, band);
      }
    }
    // Двері веж муру: унизу з боку міста й на рівні бойового ходу (декор: кам'яне обрамлення, дошки, окуття)
    for (const t of map.wtowers || []) for (const [dx, dy, up] of t.doors || []) {
      const px = Math.floor(t.x + dx * (t.r + 0.5) - (dx ? 0 : 0.5)), py = Math.floor(t.y + dy * (t.r + 0.5) - (dy ? 0 : 0.5));
      if (px < 0 || py < 0 || px >= w || py >= h) continue;
      const k = py * w + px;
      const y0 = up ? this.wallBase(px, py) + this.hAt(k, this.wallHeight) : this.cellElev(px, py);
      const H = up ? 1.05 : 1.45, D = (t.r === 2 ? t.r : t.r + 0.4) - 0.06, X = t.x - w / 2 + dx * D, Z = t.y - h / 2 + dy * D;
      const along = (W, Hh, T, off, y, c, B = c === stone ? gt : gw) => B.box(X + dx * off, y, Z + dy * off, dx ? T : W, Hh, dx ? W : T, c);
      const stone = new THREE.Color(0x77736c), wood = new THREE.Color(0x5e3a1c), iron = new THREE.Color(0x2b2b30);
      along(1.0, H + 0.14, 0.16, 0.02, y0, stone);          // обрамлення
      for (let s2 = 0; s2 < 3; s2++) along(0.8 - s2 * 0.22, 0.08, 0.16, 0.02, y0 + H + 0.14 + s2 * 0.08, stone); // ступінчаста арка
      along(0.78, H, 0.1, 0.1, y0, wood);                    // стулка
      for (const yb of [0.22, H - 0.3]) along(0.8, 0.06, 0.06, 0.15, y0 + yb, iron);
      along(0.06, 0.06, 0.06, 0.17, y0 + H * 0.5, iron);     // кільце
    }
    // Бійниці веж, прапори на вежах і знамена на зовнішньому боці муру — кольори герба міста
    const cl = new GB();
    const hsh = [...String(map.cityName || 'місто')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const HER = [[0x8e1b1b, 0xd9b03a], [0x1f3f8a, 0xd9b03a], [0x245e2a, 0xe8e0c8], [0x5a2a72, 0xd9b03a], [0x1d1d22, 0xc23a2a], [0xb8862a, 0x6a1414]];
    const [hc, tc] = HER[hsh % HER.length], cloth = new THREE.Color(hc), trim = new THREE.Color(tc);
    const slitC = new THREE.Color(0x141418), frameC = new THREE.Color(0x9a958c), poleC = new THREE.Color(0x4a3420);
    const ccx = w / 2, ccy = h / 2;
    for (const t of map.wtowers || []) {
      const base = this.cellElev(Math.floor(t.x), Math.floor(t.y)), H = t.h || 4.9, D = t.r === 2 ? t.r : t.r + 0.4;
      const X0 = t.x - w / 2, Z0 = t.y - h / 2;
      const ox = t.x - ccx, oy = t.y - ccy, outDir = Math.abs(ox) > Math.abs(oy) ? [Math.sign(ox), 0] : [0, Math.sign(oy)];
      const doorFace = new Set((t.doors || []).map(([dx, dy]) => `${dx},${dy}`));
      const slit = (dx, dy, y, tall) => {
        const X = X0 + dx * D, Z = Z0 + dy * D;
        gt.box(X + dx * 0.02, y - 0.08, Z + dy * 0.02, dx ? 0.08 : 0.34, tall + 0.16, dx ? 0.34 : 0.08, frameC); // кам'яне обрамлення
        gt.box(X + dx * 0.05, y, Z + dy * 0.05, dx ? 0.06 : 0.1, tall, dx ? 0.1 : 0.06, slitC);
        gt.box(X + dx * 0.05, y + tall * 0.55, Z + dy * 0.05, dx ? 0.06 : 0.26, 0.08, dx ? 0.26 : 0.06, slitC); // хрестова бійниця
      };
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        slit(dx, dy, base + H - 1.55, 0.7); // верхній ярус — над муром з усіх боків
        const isOut = dx === outDir[0] && dy === outDir[1];
        if (isOut) slit(dx, dy, base + H * 0.38, 0.6);
        else if (!doorFace.has(`${dx},${dy}`) && dx === -outDir[0] && dy === -outDir[1]) {
          // Вікно з боку міста — ширше, з дерев'яною віконницею
          const X = X0 + dx * D, Z = Z0 + dy * D, y = base + H * 0.42;
          gt.box(X + dx * 0.02, y - 0.1, Z + dy * 0.02, dx ? 0.08 : 0.6, 0.9, dx ? 0.6 : 0.08, frameC);
          gt.box(X + dx * 0.05, y, Z + dy * 0.05, dx ? 0.06 : 0.4, 0.68, dx ? 0.4 : 0.06, slitC);
          gw.box(X + dx * 0.07 + (dy ? 0.36 : 0), y, Z + dy * 0.07 + (dx ? 0.36 : 0), dx ? 0.04 : 0.18, 0.68, dx ? 0.18 : 0.04, new THREE.Color(0x5e3a1c));
        }
      }
      // Прапор із центру площадки (вежі під конусом мають дах — його ховають разом із дахами, тож прапора там немає)
      if ((map.round || []).some((o) => o.top === 'cone' && Math.hypot(o.x - t.x, o.y - t.y) < 0.6)) continue;
      const py = base + H, ph = 1.7;
      cl.box(X0, py, Z0, 0.07, ph, 0.07, poleC);
      cl.box(X0, py + ph, Z0, 0.12, 0.1, 0.12, trim);
      const fx = outDir[1] ? 1 : 0, fz = outDir[0] ? 1 : 0; // полотнище вздовж муру
      cl.box(X0 + fx * 0.42, py + ph - 0.55, Z0 + fz * 0.42, fx ? 0.78 : 0.03, 0.48, fz ? 0.78 : 0.03, cloth);
      cl.box(X0 + fx * 0.8, py + ph - 0.55, Z0 + fz * 0.8, fx ? 0.06 : 0.035, 0.48, fz ? 0.06 : 0.035, trim);
    }
    // Знамена на зовнішньому боці муру — рідко, не біля веж і брам
    const nearTower = (x, y) => (map.wtowers || []).some((t) => Math.abs(t.x - x - 0.5) < t.r + 1.1 && Math.abs(t.y - y - 0.5) < t.r + 1.1);
    const nearGate = (x, y) => (map.gates || []).some((G) => x >= G.x - 2 && x < G.x + G.w + 2 && y >= G.y - 2 && y < G.y + G.h + 2);
    for (const [i, m] of map.crenel || []) {
      const x = i % w, y = Math.floor(i / w);
      if (map.cells[i] !== T.WALL || ((x * 13 + y * 7) % 5) || nearTower(x, y) || nearGate(x, y)) continue;
      const top = this.wallBase(x, y) + this.hAt(i, this.wallHeight), X = x - w / 2, Z = y - h / 2;
      for (const [bit, dx, dy] of [[1, 0, -1], [2, 0, 1], [4, -1, 0], [8, 1, 0]]) {
        if (!(m & bit)) continue;
        const nx = x + 0.5 + dx - ccx, ny = y + 0.5 + dy - ccy;
        if (nx * nx + ny * ny <= (x + 0.5 - ccx) ** 2 + (y + 0.5 - ccy) ** 2) continue; // лише назовні
        const fxX = X + 0.5 + dx * 0.53, fxZ = Z + 0.5 + dy * 0.53, along = (L, Hh, y0, c, T = 0.03) => cl.box(fxX, y0, fxZ, dx ? T : L, Hh, dx ? L : T, c);
        along(0.7, 0.06, top + 0.05, poleC, 0.06);           // жердина
        along(0.56, 1.35, top - 1.3, cloth);                 // полотнище
        along(0.56, 0.1, top - 1.42, trim);                  // облямівка знизу
        along(0.18, 0.4, top - 0.95, trim, 0.035);           // знак герба
      }
    }
    if (cl.count) {
      const m = new THREE.Mesh(cl.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
      m.castShadow = true;
      this.group.add(m);
    }
    this.gateMesh = null;
    if (gt.count) {
      const m = new THREE.Mesh(gt.geometry(), new THREE.MeshLambertMaterial({ map: brickTexture('#f2f2f2'), vertexColors: true }));
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
      this.gateMesh = m;
      if (gw.count) { const m2 = new THREE.Mesh(gw.geometry(), new THREE.MeshLambertMaterial({ map: woodTexture(), vertexColors: true })); m2.castShadow = true; m.add(m2); }
    }
    if (g.count) {
      const mat = new THREE.MeshLambertMaterial({ map: brickTexture('#f2f2f2'), vertexColors: true });
      this.roundMesh = new THREE.Mesh(g.geometry(), mat);
      this.roundMesh.castShadow = this.roundMesh.receiveShadow = true;
      this.group.add(this.roundMesh);
    }
    if (rk.count) {
      const m = new THREE.Mesh(rk.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
      if (this.roundMesh) this.roundMesh.add(m); else this.roundMesh = m;
    }
    if (fr.count) {
      const m = new THREE.Mesh(fr.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      m.castShadow = false; m.receiveShadow = true;
      this.group.add(m);
      if (this.roundMesh) this.roundMesh.add(m); else this.roundMesh = m;
    }
    if (wn.count) {
      const m = new THREE.Mesh(wn.geometry(), new THREE.MeshLambertMaterial({ map: windowTexture(), vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
      m.receiveShadow = true;
      this.group.add(m);
      if (this.roundMesh) this.roundMesh.add(m); else this.roundMesh = m;
    }
    // Сходи й галерея башт — окремо: на них фігурки стають, лише піднімаючись сходинка за сходинкою (main.surfaceY)
    this.stairMesh = null;
    if (st.count) {
      const m = new THREE.Mesh(st.geometry(), new THREE.MeshLambertMaterial({ map: woodTexture(), vertexColors: true }));
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
      this.stairMesh = m;
    }
    if (wd.count) {
      const m = new THREE.Mesh(wd.geometry(), new THREE.MeshLambertMaterial({ map: woodTexture(), vertexColors: true }));
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
      if (this.roundMesh) this.roundMesh.add(m); else this.roundMesh = m;
    }
  }

  // 🪵 Частокіл: кожна клітинка стіни з кольором PALISADE_TONE — ряд загострених колод з поперечиною
  buildPalisade(map, B) {
    const { width: w, height: h, cells, tone, heights } = map;
    if (!tone) return;
    const isP = (x, y) => x >= 0 && y >= 0 && x < w && y < h && cells[y * w + x] === T.WALL && (tone[y * w + x] === PALISADE_TONE || tone[y * w + x] === WOODTOWER_TONE);
    const N = 7, up = new THREE.Vector3(0, 1, 0);
    let seed = 1;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const stake = (x, z, y0, y1, rad, col) => {
      const P = (a, r, y) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
      for (let k = 0; k < N; k++) {
        const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2;
        const n = new THREE.Vector3(Math.cos(am), 0, Math.sin(am));
        B.poly([P(a0, rad, y0), P(a1, rad, y0), P(a1, rad, y1), P(a0, rad, y1)], [[k / N, y0], [(k + 1) / N, y0], [(k + 1) / N, y1], [k / N, y1]], col, n);
        B.poly([P(a0, rad, y1), P(a1, rad, y1), [x, y1 + rad * 2.4, z]], [[k / N, 0], [(k + 1) / N, 0], [(k + 0.5) / N, 0.2]], col.clone().multiplyScalar(1.15), n.clone().add(up).normalize());
      }
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (cells[i] !== T.WALL || tone[i] !== PALISADE_TONE) continue;
      this.roundHide.add(i);
      const base = this.cellElev(x, y) - 0.05, top = this.cellElev(x, y) + (heights?.[i] || 1.7);
      const ex = isP(x - 1, y) || isP(x + 1, y), ez = isP(x, y - 1) || isP(x, y + 1);
      const cxw = x - w / 2 + 0.5, czw = y - h / 2 + 0.5;
      const pts = ex && ez ? [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]] : ez ? [[0, -0.34], [0, 0], [0, 0.34]] : [[-0.34, 0], [0, 0], [0.34, 0]];
      for (const [dx, dz] of pts) {
        const c = new THREE.Color(0x7a5532).multiplyScalar(0.8 + rnd() * 0.35);
        stake(cxw + dx, czw + dz, base, top - 0.15 + rnd() * 0.25, 0.16, c);
      }
      // Поперечна жердина з внутрішнього боку
      const beam = new THREE.Color(0x5e4126);
      if (ex) B.box(cxw, base + (top - base) * 0.58, czw, 1.02, 0.12, 0.1, beam);
      if (ez) B.box(cxw, base + (top - base) * 0.58, czw, 0.1, 0.12, 1.02, beam);
    }
  }
  // 🪨 Скеля (стіни кольору ROCK_TONE): нерівні брили замість цегли
  buildRocks(map, B) {
    const { width: w, height: h, cells, tone, heights } = map;
    if (!tone) return;
    const ico = new THREE.IcosahedronGeometry(1, 1).toNonIndexed().getAttribute('position');
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (cells[i] !== T.WALL || tone[i] !== ROCK_TONE) continue;
      this.roundHide.add(i);
      const base = this.cellElev(x, y) - 0.1, hh = (heights?.[i] || 1.5) + 0.1;
      const cx = x - w / 2 + 0.5, cz = y - h / 2 + 0.5;
      const sx = 0.62 + rnd() * 0.12, sz = 0.62 + rnd() * 0.12, rot = rnd() * 6.28;
      const col = new THREE.Color(ROCK_TONE).multiplyScalar(0.85 + rnd() * 0.3);
      // Зсув вершин за їхнім напрямком — щоб сусідні брили були різні, але без дірок
      const jit = new Map();
      const vtx = (k) => {
        const vx = ico.getX(k), vy = ico.getY(k), vz = ico.getZ(k);
        const key = `${vx.toFixed(3)},${vy.toFixed(3)},${vz.toFixed(3)}`;
        if (!jit.has(key)) jit.set(key, 0.85 + rnd() * 0.3);
        const j = jit.get(key), c = Math.cos(rot), s = Math.sin(rot);
        const px = vx * sx * j, pz = vz * sz * j;
        return [cx + px * c - pz * s, base + (vy + 1) * 0.5 * hh * (0.9 + 0.1 * j), cz + px * s + pz * c];
      };
      for (let k = 0; k < ico.count; k += 3) {
        const a = vtx(k), b = vtx(k + 1), c = vtx(k + 2);
        const mid = new THREE.Vector3((a[0] + b[0] + c[0]) / 3 - cx, (a[1] + b[1] + c[1]) / 3 - base - hh / 2, (a[2] + b[2] + c[2]) / 3 - cz);
        const shade = col.clone().multiplyScalar(mid.y > hh * 0.3 ? 1.1 : 0.9);
        B.poly([a, b, c], [[0, 0], [1, 0], [0, 1]], shade, mid);
      }
    }
  }
  // 🪵 Дерев'яна вежа 2×2: зрубна основа, майданчик із поруччям, чотири стовпи під дахом (дах — у roofs.js)
  woodTower(map, o, cells, B) {
    const { width: w, height: h } = map;
    let base = Infinity;
    for (const i of cells) base = Math.min(base, this.cellElev(i % w, Math.floor(i / w)));
    if (!isFinite(base)) base = 0;
    const cx = o.x - w / 2, cz = o.y - h / 2, hs = o.r * 0.95, y1 = base + o.h;
    const log = new THREE.Color(0x7a5634), dark = new THREE.Color(0x553a22), plank = new THREE.Color(0x8d6a45);
    // Зруб: колоди горизонтальними вінцями
    for (let yy = base, k = 0; yy < y1 - 0.05; yy += 0.24, k++) {
      const c = log.clone().multiplyScalar(k % 2 ? 0.9 : 1.05);
      B.box(cx, yy, cz - hs, hs * 2 + (k % 2 ? 0.16 : 0), 0.22, 0.2, c);
      B.box(cx, yy, cz + hs, hs * 2 + (k % 2 ? 0.16 : 0), 0.22, 0.2, c);
      B.box(cx - hs, yy, cz, 0.2, 0.22, hs * 2 + (k % 2 ? 0 : 0.16), c);
      B.box(cx + hs, yy, cz, 0.2, 0.22, hs * 2 + (k % 2 ? 0 : 0.16), c);
    }
    B.box(cx, y1 - 0.06, cz, hs * 2, 0.1, hs * 2, plank); // заповнення зверху, щоб не просвічувало
    // Майданчик ширший за зруб, поруччя, стовпи
    const ph = hs + 0.3;
    B.box(cx, y1 + 0.05, cz, ph * 2, 0.12, ph * 2, plank);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box(cx + sx * (ph - 0.08), y1 + 0.1, cz + sz * (ph - 0.08), 0.14, 0.95, 0.14, dark);
    for (const s of [-1, 1]) {
      B.box(cx, y1 + 0.62, cz + s * (ph - 0.08), ph * 2, 0.08, 0.08, dark);
      B.box(cx + s * (ph - 0.08), y1 + 0.62, cz, 0.08, 0.08, ph * 2, dark);
      B.box(cx, y1 + 0.15, cz + s * (ph - 0.06), ph * 2, 0.32, 0.05, plank.clone().multiplyScalar(0.85));
      B.box(cx + s * (ph - 0.06), y1 + 0.15, cz, 0.05, 0.32, ph * 2, plank.clone().multiplyScalar(0.85));
    }
    // Підкоси під майданчиком
    for (const [sx, sz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) B.box(cx + sx * (hs + 0.15), y1 - 0.45, cz + sz * (hs + 0.15), sz ? 0.5 : 0.1, 0.4, sx ? 0.5 : 0.1, dark);
  }

  // Стулка трохи нижча за сусідні стіни
  updateDoorHeights() {
    if (!this.doorObjs || !this.map) return;
    const { width: w, height: h } = this.map;
    const hs = this.map.heights;
    for (const d of this.doorObjs.values()) {
      let wh = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = d.x + dx, yy = d.y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h || this.map.cells[yy * w + xx] !== T.WALL) continue;
        wh = Math.max(wh, this.hAt(yy * w + xx, this.wallHeight));
      }
      d.root.scale.y = Math.max(0.25, Math.min(1.3, (wh || this.wallHeight) * 0.92));
      d.wallTop = wh || this.wallHeight;
      d.root.visible = wh > 0.02 || this.wallHeight > 0.02;
      if (!d.root.matrixAutoUpdate) { d.root.updateMatrix(); d.root.updateMatrixWorld(true); }
    }
    this.doorBatch?.sync(this.doorRoots || []);
    // Цегла над дверима — від одвірка до верху сусідніх стін
    if (this.doorTopMesh) {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
      this.doorTopCells.forEach(([x, y], i) => {
        const d = this.doorObjs.get(y * w + x), e = this.cellElev(x, y);
        const lo = e + (d ? d.root.scale.y * 1.06 : 1.2), hi = this.wallBase(x, y) + (d?.wallTop || 0);
        const gap = hi - lo;
        p.set(x - w / 2 + 0.5, gap > 0.02 ? lo : e, y - h / 2 + 0.5);
        if (gap > 0.02 && d?.root.visible !== false && !this.roundDoors?.has(y * w + x)) s.set(1, gap, 1); else s.set(0.0001, 0.0001, 0.0001);
        m.compose(p, q, s);
        this.doorTopMesh.setMatrixAt(i, m);
      });
      this.doorTopMesh.instanceMatrix.needsUpdate = true;
    }
  }

  // Підганяємо "камеру" тіней сонця під розмір карти
  fitSunShadow(w, h) {
    const sun = this.sun;
    if (!sun) return;
    const r = Math.max(w, h) * 0.75 + 2;
    this.sunR = r;
    const cam = sun.shadow.camera;
    cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r;
    cam.near = 0.5; cam.far = 120;
    sun.position.set(r * 0.35, 40, r * 0.25);
    sun.target.position.set(0, 0, 0);
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.02;
    cam.updateProjectionMatrix();
  }

  // Висота стіни клітинки i з урахуванням «розрізу» (будинки без даху показуємо до першого поверху)
  hAt(i, v = this.wallHeight) {
    const hv = this.levelH?.[i] || this.map?.heights?.[i] || v;
    return this.cutCells?.has(i) ? Math.min(hv, this.cutH ?? CUT_H) : hv;
  }
  setCut(cells) {
    this.cutCells = cells;
    this.setWallHeight(this.wallHeight);
  }
  setWallHeight(v) {
    this.wallHeight = v;
    if (!this.wallMesh) return;
    const { width: w, height: h } = this.map;
    const heights = this.map.heights; // своя висота стін окремих кімнат (у клітинках), якщо задана в редакторі
    this.wallMesh.visible = v > 0.02 || !!heights?.some((x) => x > 0);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    this.wallCells.forEach(([x, y], i) => {
      // На схилі стіна починається з найнижчого кута клітинки, щоб не висіла в повітрі
      const base = this.overlay ? this.wallBase(x, y) : this.hasElev ? Math.min(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => this.corner[(y + dy) * (w + 1) + x + dx])) : 0;
      const top = this.wallBase(x, y) + Math.max(this.hAt(y * w + x, v), 0.01);
      p.set(x - w / 2 + 0.5, base, y - h / 2 + 0.5);
      s.y = Math.max(top - base, 0.01);
      // Клітинки круглих веж малює гладкий циліндр (buildRound)
      if (this.roundHide?.has(y * w + x)) { s.set(0, 0, 0); m.compose(p, q, s); s.set(1, 1, 1); } else m.compose(p, q, s);
      this.wallMesh.setMatrixAt(i, m);
    });
    this.wallMesh.instanceMatrix.needsUpdate = true;
    // Скло вікна: від підвіконня до висоти сусідніх стін
    if (this.winMesh) {
      const cellH = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : this.map.cells[y * w + x]);
      const wallish = (x, y) => cellH(x, y) === T.WALL || cellH(x, y) === T.DOOR;
      const topOf = (x, y) => (cellH(x, y) === T.WALL && !this.map.win?.[y * w + x] ? this.wallBase(x, y) + Math.max(this.hAt(y * w + x, v), 0.01) : -Infinity);
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), none = new THREE.Quaternion();
      this.winCells.forEach(([x, y], i) => {
        const along = wallish(x - 1, y) || wallish(x + 1, y);
        const nb = along ? [[x - 1, y], [x + 1, y]] : [[x, y - 1], [x, y + 1]];
        let top = Math.max(...nb.map(([a, b]) => topOf(a, b)));
        const sill = this.wallBase(x, y) + Math.max(heights?.[y * w + x] || v, 0.01);
        if (!Number.isFinite(top)) top = sill;
        const glass = Math.min(top, sill + WIN_MAX_H); // вікно не росте разом зі стіною
        p.set(x - w / 2 + 0.5, sill, y - h / 2 + 0.5);
        s.set(0.9, Math.max(glass - sill, 0.001), 1);
        m.compose(p, along ? none : turn, s);
        this.winMesh.setMatrixAt(i, m);
        s.x = 1;
        m.compose(p, along ? none : turn, s);
        this.winFrame?.setMatrixAt(i, m);
        const lt = top - glass;
        p.set(x - w / 2 + 0.5, lt > 0.01 ? glass : sill, y - h / 2 + 0.5);
        s.set(lt > 0.01 ? 1 : 0.0001, Math.max(lt, 0.0001), lt > 0.01 ? 1 : 0.0001);
        m.compose(p, none, s);
        this.lintelMesh?.setMatrixAt(i, m);
      });
      s.set(1, 1, 1);
      this.winMesh.instanceMatrix.needsUpdate = true;
      if (this.winFrame) this.winFrame.instanceMatrix.needsUpdate = true;
      if (this.lintelMesh) this.lintelMesh.instanceMatrix.needsUpdate = true;
    }
    this.updateDoorHeights();
  }

  // ⛰️ Рельєф
  setupElev(map) {
    const { width: w, height: h } = map;
    const e = Array.isArray(map.elev) && map.elev.length === w * h ? map.elev : null;
    this.elev = e;
    this.hasElev = !!e && e.some((v) => Math.abs(v) > 0.001);
    this.corner = new Float32Array((w + 1) * (h + 1));
    if (!this.hasElev) return;
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
      let s = 0, n = 0;
      for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const x = i + dx, y = j + dy;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        s += e[y * w + x]; n++;
      }
      this.corner[j * (w + 1) + i] = n ? s / n : 0;
    }
  }
  // Звідки рахувати висоту стіни: у будинку — від рівня будинку, деінде — від землі клітинки
  wallBase(x, y) {
    const v = this.levelBase?.[y * this.map.width + x];
    return v === undefined || Number.isNaN(v) ? this.cellElev(x, y) : v;
  }
  cellElev(x, y) {
    if (!this.hasElev) return 0;
    const { width: w, height: h } = this.map;
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    const c = this.corner, W = w + 1;
    return (c[y * W + x] + c[y * W + x + 1] + c[(y + 1) * W + x] + c[(y + 1) * W + x + 1]) / 4;
  }
  // Висота землі у світових координатах (x, z)
  heightAt(wx, wz) {
    if (!this.hasElev || !this.map) return 0;
    const { width: w, height: h } = this.map;
    const gx = Math.max(0, Math.min(w, wx + w / 2)), gz = Math.max(0, Math.min(h, wz + h / 2));
    const i = Math.min(w - 1, Math.floor(gx)), j = Math.min(h - 1, Math.floor(gz));
    const tx = gx - i, tz = gz - j, W = w + 1, c = this.corner;
    const a = c[j * W + i] + (c[j * W + i + 1] - c[j * W + i]) * tx;
    const b = c[(j + 1) * W + i] + (c[(j + 1) * W + i + 1] - c[(j + 1) * W + i]) * tx;
    return a + (b - a) * tz;
  }
  terrainGeometry() {
    const { width: w, height: h } = this.map;
    const W = w + 1;
    const pos = new Float32Array(W * (h + 1) * 3), uv = new Float32Array(W * (h + 1) * 2);
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
      const k = j * W + i;
      pos.set([i - w / 2, this.corner[k], j - h / 2], k * 3);
      uv.set([i / w, 1 - j / h], k * 2);
    }
    const idx = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // Світліші схили до сонця, темніші — від нього (сама підлога лишається як на пласкій карті)
    const n = g.getAttribute('normal');
    const col = new Float32Array(n.count * 3);
    for (let k = 0; k < n.count; k++) {
      const v = Math.max(0.55, Math.min(1.15, 1 - (1 - n.getY(k)) * 0.9 + (n.getX(k) * 0.45 + n.getZ(k) * 0.3)));
      col.set([v, v, v], k * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }

  setGridVisible(v) { if (this.gridLines) this.gridLines.visible = v; }

  // Туман війни змінив видимість предметів — оновлюємо пачки
  syncProps(force = false) { this.propBatch?.sync(this.propObjects, force); }

  clear() {
    this.propBatch = this.doorBatch = null;
    this.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        if (m.userData.shared) continue;
        if (m.map && !m.map.userData.shared) m.map.dispose();
        m.dispose();
      }
    });
    this.group.clear();
    this.wallMesh = null;
    this.winMesh = null;
    this.cutCells = null; this.cutSig = "";
    this.lintelMesh = null;
    this.winFrame = null;
    this.doorTopMesh = null;
    this.winCells = [];
    this.gridLines = null;
    this.ground = null;
  }
}
