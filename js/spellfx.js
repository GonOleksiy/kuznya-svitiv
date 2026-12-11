// ✨ Візуальні ефекти заклинань на карті: спалахи, конуси, промені, снаряди, іскри й тривалі ділянки.
// Координати світу: 1 одиниця = 1 клітинка = 5 фт, центр карти в (0,0).
import * as THREE from 'three';
import { DMG_TYPES } from './spells.js';

const FT = 1 / 5;
export const CONE_HALF = Math.atan(0.5); // ширина конуса на кінці дорівнює його довжині

const colorOf = (type) => new THREE.Color(DMG_TYPES[type]?.color ?? 0x7fd6ff);
// Свій колір (ефекти поля) або колір за типом шкоди
const colorFor = (o) => (o?.color ? new THREE.Color(o.color) : colorOf(o?.type));

// Чи потрапляє точка (світові x,z) у фігуру заклинання
export function inShape(sh, px, pz) {
  const dx = px - sh.x, dz = pz - sh.z;
  const r = sh.size * FT;
  switch (sh.shape) {
    case 'sphere': case 'cyl': case 'aura': return Math.hypot(dx, dz) <= r + 0.05;
    case 'cube': {
      const h = r / 2;
      // куб «від себе» стоїть перед заклинателем у напрямку dir
      const cx = sh.self ? sh.ox + Math.cos(sh.dir) * (h + 0.5) : sh.x, cz = sh.self ? sh.oz + Math.sin(sh.dir) * (h + 0.5) : sh.z;
      return Math.abs(px - cx) <= h + 0.05 && Math.abs(pz - cz) <= h + 0.05;
    }
    case 'cone': case 'line': {
      const ox = px - sh.ox, oz = pz - sh.oz;
      const along = ox * Math.cos(sh.dir) + oz * Math.sin(sh.dir);
      const across = -ox * Math.sin(sh.dir) + oz * Math.cos(sh.dir);
      if (along < 0.2 || along > r + 0.05) return false;
      if (sh.shape === 'line') return Math.abs(across) <= (sh.w || 5) * FT / 2 + 0.3;
      return Math.abs(across) <= along * Math.tan(CONE_HALF) + 0.3;
    }
    default: return false;
  }
}

function glowMat(color, opacity) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
}

// Пласка фігура на підлозі (для прев'ю наведення та тривалих ділянок)
function shapeMesh(sh, color, opacity) {
  const r = sh.size * FT;
  let geo;
  if (sh.shape === 'cone') geo = new THREE.CircleGeometry(r, 32, -CONE_HALF, CONE_HALF * 2);
  else if (sh.shape === 'line') { geo = new THREE.PlaneGeometry(r, (sh.w || 5) * FT); geo.translate(r / 2, 0, 0); }
  else if (sh.shape === 'cube') geo = new THREE.PlaneGeometry(r, r);
  else geo = new THREE.CircleGeometry(r, 48);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  const g = new THREE.Group();
  g.add(m);
  if (sh.shape === 'cone' || sh.shape === 'line') { g.position.set(sh.ox, 0.05, sh.oz); g.rotation.y = -sh.dir; }
  else if (sh.shape === 'cube' && sh.self) { const h = r / 2; g.position.set(sh.ox + Math.cos(sh.dir) * (h + 0.5), 0.05, sh.oz + Math.sin(sh.dir) * (h + 0.5)); }
  else g.position.set(sh.x, 0.05, sh.z);
  // Контур
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color, transparent: true, opacity: Math.min(1, opacity * 3) }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.01;
  g.add(edge);
  return g;
}

function particles(count, color, size = 0.12) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
  p.frustumCulled = false;
  return p;
}

export class SpellFX {
  constructor(scene) {
    this.scene = scene;
    this.active = [];
    this.zoneGroup = new THREE.Group();
    scene.add(this.zoneGroup);
    this.preview = null;
    this.groundY = () => 0; // висота рельєфу (задає main.js)
  }

  // ---------- Прев'ю наведення ----------
  showPreview(sh, ok = true) {
    this.hidePreview();
    if (!sh) return;
    this.preview = shapeMesh(sh, ok ? colorFor(sh) : new THREE.Color(0xff3030), 0.22);
    this.preview.renderOrder = 25;
    this.preview.position.y += this.groundY(this.preview.position.x, this.preview.position.z);
    this.scene.add(this.preview);
  }
  hidePreview() {
    if (!this.preview) return;
    this.preview.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.scene.remove(this.preview);
    this.preview = null;
  }

  // ---------- Тривалі ділянки ----------
  setZones(zones) {
    this.zoneGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.zoneGroup.clear();
    for (const z of zones) {
      const c = colorFor(z);
      const g = shapeMesh(z, z.type === 'dark' ? new THREE.Color(0x1a1030) : c, z.type === 'dark' ? 0.75 : z.flat ? 0.3 : 0.16);
      g.position.y += this.groundY(g.position.x, g.position.z);
      g.userData.pulse = Math.random() * 6;
      g.userData.base = g.children[0].material.opacity;
      // Об'ємна «завіса» для круглих ділянок
      // Магічне коло: два кільця й зірка-руна на підлозі
      if (z.ring) {
        const r = z.size * FT, mat = glowMat(c, 0.55);
        const add = (geo) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = 0.03; g.add(m); };
        if (z.shape === 'cube') { add(new THREE.RingGeometry(r * 0.36, r * 0.4, 48)); add(new THREE.RingGeometry(r * 0.44, r * 0.46, 4, 1, Math.PI / 4)); }
        else { add(new THREE.RingGeometry(r * 0.9, r * 0.96, 64)); add(new THREE.RingGeometry(r * 0.7, r * 0.73, 64)); }
        const R = (z.shape === 'cube' ? 0.4 : 0.7) * r, pts = [];
        for (let i = 0; i <= 5; i++) { const a = (i * 2 * 2 * Math.PI) / 5 - Math.PI / 2; pts.push(new THREE.Vector3(Math.cos(a) * R, 0.04, Math.sin(a) * R)); }
        const star = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.8 }));
        g.add(star);
      }
      if (!z.flat && ['sphere', 'cyl', 'aura'].includes(z.shape)) {
        const r = z.size * FT;
        const hgt = z.shape === 'sphere' ? r : z.shape === 'cyl' ? Math.min(6, Math.max(2, r)) : 1.6;
        const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, hgt, 48, 1, true),
          z.type === 'dark' ? new THREE.MeshBasicMaterial({ color: 0x0a0612, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }) : glowMat(c, 0.09));
        wall.position.y = hgt / 2;
        g.add(wall);
        if (z.type === 'dark') {
          const top = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color: 0x0a0612, transparent: true, opacity: 0.7, depthWrite: false }));
          top.rotation.x = -Math.PI / 2;
          top.position.y = hgt;
          g.add(top);
        }
      }
      this.zoneGroup.add(g);
    }
  }

  // ---------- Одноразові ефекти ----------
  // fx = { shape, type, x, z, ox, oz, dir, size, w, self, targets:[{x,z}], n }
  play(fx) {
    const c = colorFor(fx);
    const life = { t: 0, dur: 1.6, objs: [], update: [] };
    const add = (o) => { this.scene.add(o); life.objs.push(o); return o; };
    const r = (fx.size || 5) * FT;
    const burst = (x, z, rad, n = 160, up = 1) => {
      const p = add(particles(n, c, 0.14));
      const vel = [];
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = (0.4 + Math.random()) * rad * 1.6;
        vel.push(Math.cos(a) * s, (Math.random() * 1.5 + 0.3) * up, Math.sin(a) * s);
      }
      p.position.set(x, 0.3, z);
      life.update.push((k) => {
        const pos = p.geometry.attributes.position.array;
        const e = 1 - Math.pow(1 - Math.min(1, k * 1.6), 3);
        for (let i = 0; i < n; i++) { pos[i * 3] = vel[i * 3] * e; pos[i * 3 + 1] = vel[i * 3 + 1] * e - k * k * 0.6; pos[i * 3 + 2] = vel[i * 3 + 2] * e; }
        p.geometry.attributes.position.needsUpdate = true;
        p.material.opacity = 1 - k;
      });
    };
    const flash = (x, z, intensity = 3, dist = 8) => {
      const L = add(new THREE.PointLight(c, intensity, dist, 2));
      L.position.set(x, 1.2, z);
      life.update.push((k) => { L.intensity = intensity * Math.max(0, 1 - k * 1.5); });
    };
    const sparkle = (x, z, n = 60, upward = true) => {
      const p = add(particles(n, c, 0.1));
      const seeds = Array.from({ length: n }, () => [Math.random() * Math.PI * 2, 0.2 + Math.random() * 0.45, Math.random()]);
      p.position.set(x, 0, z);
      life.update.push((k) => {
        const pos = p.geometry.attributes.position.array;
        seeds.forEach(([a, rr, d], i) => {
          const kk = Math.min(1, Math.max(0, k * 1.3 - d * 0.3));
          pos[i * 3] = Math.cos(a + kk * 4) * rr; pos[i * 3 + 1] = upward ? kk * 2.2 : 2.2 - kk * 2.2; pos[i * 3 + 2] = Math.sin(a + kk * 4) * rr;
        });
        p.geometry.attributes.position.needsUpdate = true;
        p.material.opacity = 1 - k;
      });
      const ring = add(new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 40), glowMat(c, 0.8)));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.03, z);
      life.update.push((k) => { ring.scale.setScalar(1 + k); ring.material.opacity = 0.8 * (1 - k); });
    };

    switch (fx.shape) {
      case 'sphere': case 'aura': case 'cyl': {
        const cx = fx.shape === 'aura' ? fx.ox : fx.x, cz = fx.shape === 'aura' ? fx.oz : fx.z;
        const dome = add(new THREE.Mesh(fx.shape === 'cyl' ? new THREE.CylinderGeometry(1, 1, 1, 40, 1, true) : new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glowMat(c, 0.45)));
        dome.position.set(cx, 0, cz);
        const hgt = fx.shape === 'cyl' ? Math.max(3, r * 1.5) : r;
        if (fx.shape === 'cyl') dome.position.y = hgt / 2;
        life.update.push((k) => {
          const g = Math.min(1, k * 3.5);
          dome.scale.set(r * g, fx.shape === 'cyl' ? hgt : r * g, r * g);
          dome.material.opacity = 0.45 * (1 - k);
        });
        const ring = add(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), glowMat(c, 0.9)));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(cx, 0.04, cz);
        life.update.push((k) => { ring.scale.setScalar(r * Math.min(1, k * 3)); ring.material.opacity = 0.9 * (1 - k); });
        burst(cx, cz, r, Math.min(400, 80 + r * 40), fx.shape === 'cyl' ? 2.5 : 1);
        flash(cx, cz, 4, r * 3 + 4);
        break;
      }
      case 'cone': case 'line': {
        const m = add(shapeMesh(fx, c, 0.5));
        life.update.push((k) => { m.scale.setScalar(Math.min(1, k * 4)); m.traverse((o) => { if (o.material) o.material.opacity = 0.5 * (1 - k); }); });
        const n = 220, p = add(particles(n, c, 0.13));
        const seeds = Array.from({ length: n }, () => [Math.random(), (Math.random() - 0.5) * 2, Math.random() * 0.8]);
        p.position.set(fx.ox, 0.4, fx.oz);
        life.update.push((k) => {
          const pos = p.geometry.attributes.position.array;
          seeds.forEach(([d, a, h], i) => {
            const along = Math.min(1, k * 2.2) * d * r;
            const across = fx.shape === 'line' ? a * (fx.w || 5) * FT / 2 : a * along * Math.tan(CONE_HALF);
            pos[i * 3] = Math.cos(fx.dir) * along - Math.sin(fx.dir) * across;
            pos[i * 3 + 1] = h;
            pos[i * 3 + 2] = Math.sin(fx.dir) * along + Math.cos(fx.dir) * across;
          });
          p.geometry.attributes.position.needsUpdate = true;
          p.material.opacity = 1 - k;
        });
        if (fx.type === 'lightning') {
          // Ламаний розряд уздовж лінії
          const pts = [];
          for (let i = 0; i <= 14; i++) {
            const along = (i / 14) * r, j = i && i < 14 ? (Math.random() - 0.5) * 0.7 : 0;
            pts.push(new THREE.Vector3(fx.ox + Math.cos(fx.dir) * along - Math.sin(fx.dir) * j, 0.6 + Math.random() * 0.3, fx.oz + Math.sin(fx.dir) * along + Math.cos(fx.dir) * j));
          }
          const bolt = add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true })));
          life.update.push((k) => { bolt.material.opacity = k < 0.4 ? (Math.random() > 0.3 ? 1 : 0.2) : 1 - k; });
        }
        flash(fx.ox + Math.cos(fx.dir) * r / 2, fx.oz + Math.sin(fx.dir) * r / 2, 3, r + 4);
        break;
      }
      case 'cube': {
        const h = r / 2;
        const cx = fx.self ? fx.ox + Math.cos(fx.dir) * (h + 0.5) : fx.x, cz = fx.self ? fx.oz + Math.sin(fx.dir) * (h + 0.5) : fx.z;
        const box = add(new THREE.Mesh(new THREE.BoxGeometry(r, r, r), glowMat(c, 0.35)));
        box.position.set(cx, r / 2, cz);
        life.update.push((k) => { box.scale.setScalar(Math.min(1, 0.3 + k * 3)); box.material.opacity = 0.35 * (1 - k); });
        burst(cx, cz, h, 160);
        flash(cx, cz, 3, r * 2 + 4);
        break;
      }
      case 'ray': case 'touch': {
        const tgts = fx.targets?.length ? fx.targets : [{ x: fx.x, z: fx.z }];
        const n = Math.max(1, fx.n || 1);
        for (let i = 0; i < n; i++) {
          const tg = tgts[i % tgts.length];
          const delay = i * 0.12;
          const ball = add(new THREE.Mesh(new THREE.SphereGeometry(fx.shape === 'touch' ? 0.25 : 0.16, 16, 12), new THREE.MeshBasicMaterial({ color: c })));
          const glow = add(new THREE.PointLight(c, 2, 4, 2));
          const trail = add(particles(40, c, 0.1));
          const hist = [];
          const curve = (Math.random() - 0.5) * 1.2 * (n > 1 ? 1 : 0.3);
          life.update.push((k) => {
            const kk = Math.min(1, Math.max(0, (k - delay) * 3.2));
            const x = fx.ox + (tg.x - fx.ox) * kk - (tg.z - fx.oz) * curve * Math.sin(kk * Math.PI) * 0.15;
            const z = fx.oz + (tg.z - fx.oz) * kk + (tg.x - fx.ox) * curve * Math.sin(kk * Math.PI) * 0.15;
            const y = 0.9 + Math.sin(kk * Math.PI) * 0.6;
            ball.position.set(x, y, z);
            glow.position.copy(ball.position);
            ball.visible = kk > 0 && kk < 1;
            glow.intensity = ball.visible ? 2 : Math.max(0, 2 - (k - delay - 0.31) * 6);
            hist.unshift([x, y, z]);
            hist.length = Math.min(hist.length, 40);
            const pos = trail.geometry.attributes.position.array;
            hist.forEach((h, j) => { pos[j * 3] = h[0]; pos[j * 3 + 1] = h[1]; pos[j * 3 + 2] = h[2]; });
            trail.geometry.attributes.position.needsUpdate = true;
            trail.material.opacity = Math.max(0, 1 - k * 1.2);
          });
        }
        for (const tg of tgts) {
          const hit = add(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), glowMat(c, 0.6)));
          hit.position.set(tg.x, 0.9, tg.z);
          life.update.push((k) => {
            const kk = Math.max(0, (k - 0.3) * 3);
            hit.visible = kk > 0;
            hit.scale.setScalar(0.2 + Math.min(1, kk) * 0.7);
            hit.material.opacity = 0.6 * Math.max(0, 1 - kk);
          });
        }
        break;
      }
      default: { // target / self / point — іскри
        const tgts = fx.targets?.length ? fx.targets : [{ x: fx.x, z: fx.z }];
        for (const tg of tgts) sparkle(tg.x, tg.z, fx.type === 'heal' ? 80 : 60, fx.type !== 'debuff' && fx.type !== 'dark');
        flash(tgts[0].x, tgts[0].z, 1.6, 5);
      }
    }
    this.active.push(life);
  }

  update(dt) {
    for (const life of this.active) {
      life.t += dt;
      const k = Math.min(1, life.t / life.dur);
      for (const fn of life.update) fn(k);
      if (k >= 1) {
        for (const o of life.objs) { o.traverse?.((x) => { x.geometry?.dispose(); x.material?.dispose(); }); this.scene.remove(o); }
        life.done = true;
      }
    }
    this.active = this.active.filter((l) => !l.done);
    const t = performance.now() / 1000;
    this.zoneGroup.children.forEach((g) => {
      const m = g.children[0]?.material;
      if (m) m.opacity = g.userData.base * (0.8 + Math.sin(t * 1.5 + g.userData.pulse) * 0.2);
    });
  }
}
