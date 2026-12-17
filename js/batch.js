// ⚡ Пакування однакових деталей: тисячі дрібних мешів (дерева, бочки, дошки дверей) малюються кількома
// InstancedMesh замість тисяч окремих викликів відеокарти. Оригінальні меші лишаються у сцені на «прихованому» шарі:
// по них і далі клацають, лазять, їх ховає туман війни й рухає ґізмо — а копії в пачці підлаштовуються (sync).
import * as THREE from 'three';

export const HIDDEN_LAYER = 2;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const M = new THREE.Matrix4();

// Ключ матеріалу без кольору (колір іде в колір екземпляра)
function matKey(m) {
  return [m.type, m.map?.uuid, m.alphaMap?.uuid, m.emissiveMap?.uuid, m.emissive?.getHex(), m.emissiveIntensity, m.transparent, m.opacity,
    m.side, m.vertexColors, m.alphaTest, m.depthWrite, m.flatShading, m.wireframe, m.fog].join('|');
}
// Чи видно меш (і всіх його батьків до root)
function chainVisible(o, root) {
  for (let x = o; x; x = x.parent) { if (!x.visible) return false; if (x === root) return true; }
  return true;
}

export class Batch {
  // parent — група, до якої додаються пачки; roots — предмети (кожен — свій туман/рух)
  constructor(parent, roots, { skip } = {}) {
    this.parent = parent;
    this.meshes = [];
    parent.updateMatrixWorld(true);
    this.inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
    const buckets = new Map();
    for (const root of roots) {
      if (skip?.(root)) continue;
      let bad = false;
      const ms = [];
      root.traverse((o) => {
        if (o.isLight || o.isSprite || o.isPoints || o.isLine || o.isInstancedMesh || o.isSkinnedMesh) bad = true;
        else if (o.isMesh) {
          if (Array.isArray(o.material) || o.material.userData?.noBatch || o.material.userData?.anim) bad = true;
          else if (chainVisible(o, root)) ms.push(o);
        }
      });
      if (bad || !ms.length) continue;
      for (const o of ms) {
        const k = `${o.geometry.uuid}#${matKey(o.material)}#${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}`;
        let b = buckets.get(k);
        if (!b) buckets.set(k, (b = []));
        b.push({ o, root });
      }
    }
    for (const list of buckets.values()) {
      if (list.length < 3) continue; // поодинокі — як були
      const src = list[0].o;
      const mat = src.material.clone();
      mat.userData = {};
      if (mat.color) mat.color.set(0xffffff);
      const im = new THREE.InstancedMesh(src.geometry, mat, list.length);
      im.castShadow = src.castShadow;
      im.receiveShadow = src.receiveShadow;
      im.frustumCulled = false;
      im.userData.batch = true;
      list.forEach(({ o, root }, i) => {
        im.setColorAt(i, o.material.color || new THREE.Color(1, 1, 1));
        o.layers.set(HIDDEN_LAYER);
        (root.userData.batched ||= []).push({ o, im, i });
      });
      im.instanceColor.needsUpdate = true;
      parent.add(im);
      this.meshes.push(im);
    }
    this.sync(roots);
  }

  // Оновити копії предметів (після туману війни, руху, відчинення дверей)
  // force — оновити й ті, чия видимість не змінилася (предмет зрушили)
  sync(roots, force = true) {
    const touched = new Set();
    for (const root of roots) {
      const list = root.userData.batched;
      if (!list || root.userData.live) continue;
      let vis = true;
      if (root.userData.roofHid) vis = false;
      else for (let x = root; x && x !== this.parent; x = x.parent) if (!x.visible) { vis = false; break; }
      if (!force && root.userData.bv === vis) continue;
      root.userData.bv = vis;
      if (vis) root.updateWorldMatrix(true, true);
      for (const { o, im, i } of list) {
        im.setMatrixAt(i, vis && chainVisible(o, root) ? M.multiplyMatrices(this.inv, o.matrixWorld) : ZERO);
        touched.add(im);
      }
    }
    for (const im of touched) im.instanceMatrix.needsUpdate = true;
  }

  // Предмет «наживо» (його тягне ґізмо чи він прозорий-ілюзія): показуємо справжні меші, копії ховаємо
  setLive(root, live) {
    root.matrixAutoUpdate = live;
    if (!live) { root.updateMatrix(); root.updateMatrixWorld(true); }
    const list = root.userData.batched;
    if (!list) return;
    root.userData.live = live;
    for (const { o, im, i } of list) {
      o.layers.set(live ? 0 : HIDDEN_LAYER);
      if (live) { im.setMatrixAt(i, ZERO); im.instanceMatrix.needsUpdate = true; }
    }
    if (!live) this.sync([root]);
  }
}
