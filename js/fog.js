// 🌫️ Туман війни: що бачать герої (лінія зору крізь стіни не проходить) і як це показати на столі.
import * as THREE from 'three';
import { T } from './mapgen.js';

// Крізь що не видно: стіни, скелю (порожнечу) і зачинені двері (самі двері видно)
const OPAQUE = new Set([T.WALL, T.VOID, T.DOOR]);

// Клітинки, які зараз бачать фігурки-джерела. sources = [{ x, y, s }] (s — розмір у клітинках)
export function computeVisible(map, sources, radius) {
  const { width: w, height: h, cells } = map;
  const vis = new Uint8Array(w * h);
  const opaque = (x, y) => x < 0 || y < 0 || x >= w || y >= h || OPAQUE.has(cells[y * w + x]);
  for (const src of sources) {
    const ox = src.x + src.s / 2, oy = src.y + src.s / 2; // центр фігурки
    const r = radius + src.s / 2;
    const x0 = Math.max(0, Math.floor(ox - r)), x1 = Math.min(w - 1, Math.ceil(ox + r));
    const y0 = Math.max(0, Math.floor(oy - r)), y1 = Math.min(h - 1, Math.ceil(oy + r));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w + x;
      if (vis[i]) continue;
      const tx = x + 0.5, ty = y + 0.5, dx = tx - ox, dy = ty - oy;
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      // Йдемо променем від фігурки до клітинки дрібними кроками; будь-яка непрозора клітинка дорогою закриває огляд
      const steps = Math.ceil(d * 3);
      let clear = true;
      for (let k = 1; k < steps && clear; k++) {
        const px = Math.floor(ox + (dx * k) / steps), py = Math.floor(oy + (dy * k) / steps);
        if (px === x && py === y) break;
        if (px >= src.x && px < src.x + src.s && py >= src.y && py < src.y + src.s) continue; // клітинки самої фігурки
        if (opaque(px, py)) clear = false;
      }
      if (clear) vis[i] = 1;
    }
  }
  // Стіни, що межують з видимою підлогою, теж видно (інакше під гострим кутом вони "зникають")
  const extra = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (vis[i] || !OPAQUE.has(cells[i])) continue;
    for (let j = -1; j <= 1 && !vis[i]; j++) for (let k = -1; k <= 1; k++) {
      const xx = x + k, yy = y + j;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const q = yy * w + xx;
      if (vis[q] && !OPAQUE.has(cells[q])) { extra.push(i); break; }
    }
  }
  for (const i of extra) vis[i] = 1;
  return vis;
}

// Розвідана область зберігається рядком з '0' і '1' — так вона легко потрапляє в збереження й мультиплеєр
export function emptyExplored(w, h) { return '0'.repeat(w * h); }
export function mergeExplored(explored, vis) {
  let changed = false;
  const a = explored.split('');
  for (let i = 0; i < vis.length; i++) if (vis[i] && a[i] !== '1') { a[i] = '1'; changed = true; }
  return changed ? a.join('') : explored;
}
export function setExploredRect(explored, w, r, val) {
  const a = explored.split('');
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) a[y * w + x] = val ? '1' : '0';
  return a.join('');
}

// Об'єм над набором клітинок: верхні грані + бокові лише по краю (без внутрішніх стінок)
function volumeGeometry(w, h, inSet, height, elev = null) {
  const pos = [];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const X = (x) => x - w / 2, Z = (y) => y - h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!inSet(x, y)) continue;
    const x0 = X(x), x1 = X(x + 1), z0 = Z(y), z1 = Z(y + 1), H = height + (elev ? elev(x, y) : 0);
    quad([x0, H, z0], [x0, H, z1], [x1, H, z1], [x1, H, z0]);
    // На рельєфі сусідні верхи різної висоти з'єднуємо сходинкою
    if (elev) {
      const step = (nx, ny, a, b) => {
        if (!inSet(nx, ny)) return;
        const Hn = height + elev(nx, ny);
        if (Hn < H - 0.001) quad([a[0], Hn, a[1]], [a[0], H, a[1]], [b[0], H, b[1]], [b[0], Hn, b[1]]);
      };
      step(x, y - 1, [x0, z0], [x1, z0]);
      step(x, y + 1, [x1, z1], [x0, z1]);
      step(x - 1, y, [x0, z1], [x0, z0]);
      step(x + 1, y, [x1, z0], [x1, z1]);
    }
    if (!inSet(x, y - 1)) quad([x0, 0, z0], [x0, H, z0], [x1, H, z0], [x1, 0, z0]);
    if (!inSet(x, y + 1)) quad([x1, 0, z1], [x1, H, z1], [x0, H, z1], [x0, 0, z1]);
    if (!inSet(x - 1, y)) quad([x0, 0, z1], [x0, H, z1], [x0, H, z0], [x0, 0, z0]);
    if (!inSet(x + 1, y)) quad([x1, 0, z0], [x1, H, z0], [x1, H, z1], [x1, 0, z1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

export class FogLayer {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.renderOrder = 5;
    scene.add(this.group);
    // Нерозвідане: для гравців — суцільна темрява, для майстра — напівпрозора синя завіса
    this.darkMat = new THREE.MeshBasicMaterial({ color: 0x07080d, side: THREE.DoubleSide });
    this.dmMat = new THREE.MeshBasicMaterial({ color: 0x1a2a55, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
    // Розвідане, але зараз не видно: притемнення
    this.dimMat = new THREE.MeshBasicMaterial({ color: 0x05060a, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    this.dmDimMat = new THREE.MeshBasicMaterial({ color: 0x0a1230, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  }

  clear() {
    for (const o of this.group.children) o.geometry.dispose();
    this.group.clear();
  }

  hide() { this.clear(); }

  // explored — рядок '0'/'1', vis — Uint8Array, dm — показ для майстра, height — висота завіси
  update(map, explored, vis, { dm, height, elev = null }) {
    this.clear();
    const { width: w, height: h } = map;
    const ok = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
    const unexplored = (x, y) => ok(x, y) && explored[y * w + x] !== '1' && !vis[y * w + x];
    const dim = (x, y) => ok(x, y) && explored[y * w + x] === '1' && !vis[y * w + x];
    const H = height;
    const dark = new THREE.Mesh(volumeGeometry(w, h, unexplored, H, elev), dm ? this.dmMat : this.darkMat);
    const dimm = new THREE.Mesh(volumeGeometry(w, h, dim, H * 0.98, elev), dm ? this.dmDimMat : this.dimMat);
    dark.renderOrder = 5;
    dimm.renderOrder = 6;
    this.group.add(dark, dimm);
  }
}
