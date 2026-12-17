// Ігрове поле в сцені: картинка карти на "столі", низькі стіни, сітка, дерева-фігурки.
import * as THREE from 'three';
import { Batch } from './batch.js';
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
function windowTexture() {
  const c = makeCanvas(64, 64), x = c.getContext('2d');
  x.fillStyle = 'rgba(160,205,232,.5)';
  x.fillRect(0, 0, 64, 64);
  x.fillStyle = 'rgba(255,255,255,.35)';
  x.beginPath(); x.moveTo(10, 54); x.lineTo(30, 10); x.lineTo(38, 10); x.lineTo(18, 54); x.fill();
  x.fillStyle = '#5a3d24';
  x.fillRect(0, 0, 64, 6); x.fillRect(0, 58, 64, 6); x.fillRect(0, 0, 6, 64); x.fillRect(58, 0, 6, 64);
  x.fillRect(30, 0, 4, 64); x.fillRect(0, 30, 64, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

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

    const tex = image ? new THREE.Texture(image) : new THREE.CanvasTexture(renderMapCanvas(map, { skip3d: this.props3d ? PROP3D : null }).canvas);
    tex.needsUpdate = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    // ⛰️ Рельєф: висоти в кутах клітинок (середнє сусідніх клітинок)
    this.setupElev(map);
    const groundGeo = this.hasElev ? this.terrainGeometry() : new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshBasicMaterial({ map: tex, vertexColors: this.hasElev }));
    this.group.add(ground);
    this.ground = ground;

    // Прозора площина, що лише приймає тіні від 3D-предметів і стін
    const shadowCatcher = new THREE.Mesh(groundGeo.clone(), new THREE.ShadowMaterial({ opacity: 0.32 }));
    shadowCatcher.position.y = 0.003;
    shadowCatcher.receiveShadow = true;
    this.group.add(shadowCatcher);
    this.fitSunShadow(w, h);

    // Основа-"стіл" під картою, щоб збоку карта мала товщину
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.5, h + 0.6), new THREE.MeshLambertMaterial({ color: 0x3a2a1e }));
    const floorMin = this.hasElev ? Math.min(0, ...this.corner) : 0;
    slab.position.y = floorMin - 0.28; // трохи нижче підлоги, щоб на відстані не "мерехтіла" смуга (z-fighting)
    this.group.add(slab);
    // ⛰️ Боки рельєфу по краю карти — щоб пагорби не «висіли» над столом
    if (this.hasElev) {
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
      const side = brickWorldUV(new THREE.MeshLambertMaterial({ map: brickTexture('#f2f2f2') }));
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
        const wg = new THREE.BoxGeometry(1, 1, 0.12);
        wg.translate(0, 0.5, 0);
        this.winMesh = new THREE.InstancedMesh(wg, new THREE.MeshLambertMaterial({ map: windowTexture(), transparent: true }), winCells.length);
        this.winMesh.frustumCulled = false;
        this.group.add(this.winMesh);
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
    }
    this.setWallHeight(this.wallHeight);

    this.buildDoors(map);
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
        wh = Math.max(wh, hs?.[yy * w + xx] || this.wallHeight);
      }
      d.root.scale.y = Math.max(0.25, Math.min(1.3, (wh || this.wallHeight) * 0.92));
      d.root.visible = wh > 0.02 || this.wallHeight > 0.02;
      if (!d.root.matrixAutoUpdate) { d.root.updateMatrix(); d.root.updateMatrixWorld(true); }
    }
    this.doorBatch?.sync(this.doorRoots || []);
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

  setWallHeight(v) {
    this.wallHeight = v;
    if (!this.wallMesh) return;
    const { width: w, height: h } = this.map;
    const heights = this.map.heights; // своя висота стін окремих кімнат (у клітинках), якщо задана в редакторі
    this.wallMesh.visible = v > 0.02 || !!heights?.some((x) => x > 0);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    this.wallCells.forEach(([x, y], i) => {
      // На схилі стіна починається з найнижчого кута клітинки, щоб не висіла в повітрі
      const base = this.hasElev ? Math.min(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => this.corner[(y + dy) * (w + 1) + x + dx])) : 0;
      const top = this.cellElev(x, y) + Math.max(heights?.[y * w + x] || v, 0.01);
      p.set(x - w / 2 + 0.5, base, y - h / 2 + 0.5);
      s.y = Math.max(top - base, 0.01);
      m.compose(p, q, s);
      this.wallMesh.setMatrixAt(i, m);
    });
    this.wallMesh.instanceMatrix.needsUpdate = true;
    // Скло вікна: від підвіконня до висоти сусідніх стін
    if (this.winMesh) {
      const cellH = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : this.map.cells[y * w + x]);
      const wallish = (x, y) => cellH(x, y) === T.WALL || cellH(x, y) === T.DOOR;
      const topOf = (x, y) => (cellH(x, y) === T.WALL && !this.map.win?.[y * w + x] ? this.cellElev(x, y) + Math.max(heights?.[y * w + x] || v, 0.01) : -Infinity);
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), none = new THREE.Quaternion();
      this.winCells.forEach(([x, y], i) => {
        const along = wallish(x - 1, y) || wallish(x + 1, y);
        const nb = along ? [[x - 1, y], [x + 1, y]] : [[x, y - 1], [x, y + 1]];
        let top = Math.max(...nb.map(([a, b]) => topOf(a, b)));
        const sill = this.cellElev(x, y) + Math.max(heights?.[y * w + x] || v, 0.01);
        if (!Number.isFinite(top)) top = sill;
        const glass = Math.min(top, sill + WIN_MAX_H); // вікно не росте разом зі стіною
        p.set(x - w / 2 + 0.5, sill, y - h / 2 + 0.5);
        s.set(0.9, Math.max(glass - sill, 0.001), 1);
        m.compose(p, along ? none : turn, s);
        this.winMesh.setMatrixAt(i, m);
        const lt = top - glass;
        p.set(x - w / 2 + 0.5, lt > 0.01 ? glass : sill, y - h / 2 + 0.5);
        s.set(lt > 0.01 ? 1 : 0.0001, Math.max(lt, 0.0001), lt > 0.01 ? 1 : 0.0001);
        m.compose(p, none, s);
        this.lintelMesh?.setMatrixAt(i, m);
      });
      s.set(1, 1, 1);
      this.winMesh.instanceMatrix.needsUpdate = true;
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
    this.lintelMesh = null;
    this.winCells = [];
    this.gridLines = null;
    this.ground = null;
  }
}
