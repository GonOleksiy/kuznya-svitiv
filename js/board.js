// Ігрове поле в сцені: картинка карти на "столі", низькі стіни, сітка, дерева-фігурки.
import * as THREE from 'three';
import { T } from './mapgen.js';
import { renderMapCanvas, treeCanvases, getPalette, shade, makeCanvas } from './maprender.js';
import { PROP3D, buildProps3D } from './props3d.js';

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
  return t;
}

export class Board {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.group = new THREE.Group();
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

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
    ground.rotation.x = -Math.PI / 2;
    this.group.add(ground);

    // Прозора площина, що лише приймає тіні від 3D-предметів і стін
    const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShadowMaterial({ opacity: 0.32 }));
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.y = 0.003;
    shadowCatcher.receiveShadow = true;
    this.group.add(shadowCatcher);
    this.fitSunShadow(w, h);

    // Основа-"стіл" під картою, щоб збоку карта мала товщину
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.5, h + 0.6), new THREE.MeshLambertMaterial({ color: 0x3a2a1e }));
    slab.position.y = -0.28; // трохи нижче підлоги, щоб на відстані не "мерехтіла" смуга (z-fighting)
    this.group.add(slab);

    // Сітка
    const pts = [];
    for (let i = 0; i <= w; i++) pts.push(i - w / 2, 0.004, -h / 2, i - w / 2, 0.004, h / 2);
    for (let j = 0; j <= h; j++) pts.push(-w / 2, 0.004, j - h / 2, w / 2, 0.004, j - h / 2);
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.gridLines = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 }));
    this.group.add(this.gridLines);

    // Стіни
    const wallCells = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (map.cells[y * w + x] === T.WALL) wallCells.push([x, y]);
    if (wallCells.length) {
      const pal = getPalette(map.theme, map.style);
      const side = new THREE.MeshLambertMaterial({ map: brickTexture(pal.wall) });
      const top = new THREE.MeshLambertMaterial({ color: new THREE.Color(shade(pal.wall, 0.15)) });
      const geo = new THREE.BoxGeometry(1, 1, 1);
      geo.translate(0, 0.5, 0);
      this.wallMesh = new THREE.InstancedMesh(geo, [side, side, top, side, side, side], wallCells.length);
      this.wallMesh.frustumCulled = false;
      this.wallMesh.castShadow = true;
      this.wallMesh.receiveShadow = true;
      this.wallCells = wallCells;
      this.group.add(this.wallMesh);
    }
    this.setWallHeight(this.wallHeight);

    // 3D-предмети
    if (this.props3d) {
      this.propObjects = buildProps3D(map, this.group).children;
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
        s.position.set(p.x - w / 2 + 0.5, 0, p.y - h / 2 + 0.5);
        s.userData.cell = { x: p.x, y: p.y, w: 1, h: 1 };
        this.propObjects.push(s);
        this.group.add(s);
      }
    }
  }

  // Підганяємо "камеру" тіней сонця під розмір карти
  fitSunShadow(w, h) {
    const sun = this.sun;
    if (!sun) return;
    const r = Math.max(w, h) * 0.75 + 2;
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
      p.set(x - w / 2 + 0.5, 0, y - h / 2 + 0.5);
      s.y = Math.max(heights?.[y * w + x] || v, 0.01);
      m.compose(p, q, s);
      this.wallMesh.setMatrixAt(i, m);
    });
    this.wallMesh.instanceMatrix.needsUpdate = true;
  }

  setGridVisible(v) { if (this.gridLines) this.gridLines.visible = v; }

  clear() {
    this.group.traverse((o) => {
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
    this.gridLines = null;
  }
}
