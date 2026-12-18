// 📍 Позначки на столі, як у Roll20 / Foundry / Owlbear Rodeo: «дивіться сюди» (пінг), лінійка, малювання маркером
// і нотатки-шпильки. Лише малювання в 3D; хто що бачить і як це ходить мережею — у main.js.
import * as THREE from 'three';

// Колір гравця з імені (однаковий у всіх)
export function nameColor(name = '') {
  let h = 0;
  for (const ch of String(name)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return new THREE.Color().setHSL((h % 360) / 360, 0.75, 0.6).getHex();
}

// Напис над столом (спрайт, завжди обличчям до камери)
function label(text, color = '#f3dfb0', size = 0.55) {
  const lines = String(text).slice(0, 90).split('\n').slice(0, 3);
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const fs = 40;
  g.font = `600 ${fs}px Georgia, serif`;
  const w = Math.min(900, Math.max(...lines.map((l) => g.measureText(l).width)) + 36), h = lines.length * fs * 1.2 + 22;
  c.width = w; c.height = h;
  g.font = `600 ${fs}px Georgia, serif`;
  g.fillStyle = 'rgba(26,16,9,0.86)';
  g.strokeStyle = 'rgba(217,164,65,0.9)';
  g.lineWidth = 3;
  const r = 14;
  g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, r); g.fill(); g.stroke();
  g.fillStyle = color;
  g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, 18, 12 + i * fs * 1.2));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set((size * w) / h, size, 1);
  s.center.set(0.5, 0);
  s.renderOrder = 40;
  return s;
}
const disposeTree = (o) => o.traverse((x) => { x.geometry?.dispose(); if (x.material) { x.material.map?.dispose(); x.material.dispose(); } });

export class Marks {
  constructor(scene) {
    this.scene = scene;
    this.fx = [];        // живі пінги
    this.rulers = new Map(); // id → група лінійки
    this.board = new THREE.Group(); // малюнки й шпильки поточного поверху
    scene.add(this.board);
  }

  // «Дивіться сюди!»: кола, що розходяться, промінь світла й ім'я
  ping(p, color = 0xffd23f, name = '') {
    const g = new THREE.Group();
    g.position.copy(p);
    const col = new THREE.Color(color);
    const rings = [0, 1, 2].map((k) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthTest: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.05; m.renderOrder = 41; m.userData.k = k;
      g.add(m);
      return m;
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 6, 12, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 3; beam.renderOrder = 41;
    g.add(beam);
    if (name) { const s = label(name, '#' + col.getHexString(), 0.45); s.position.y = 1.4; g.add(s); }
    this.scene.add(g);
    this.fx.push({ g, rings, beam, t: 0 });
  }

  // Лінійка: від a до b з написом
  ruler(id, a, b, color, text) {
    this.clearRuler(id);
    const g = new THREE.Group();
    const col = new THREE.Color(color);
    const lift = 0.08;
    const A = a.clone().setY(a.y + lift), B = b.clone().setY(b.y + lift);
    const dir = new THREE.Vector3().subVectors(B, A), len = dir.length();
    if (len > 0.01) {
      // Стрічка-пунктир (видно крізь предмети)
      const n = Math.max(1, Math.floor(len / 0.35));
      for (let k = 0; k < n; k += 2) {
        const p0 = A.clone().lerp(B, k / n), p1 = A.clone().lerp(B, Math.min(1, (k + 1) / n));
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, p0.distanceTo(p1)), new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true }));
        seg.position.copy(p0).lerp(p1, 0.5);
        seg.lookAt(p1);
        seg.renderOrder = 42;
        g.add(seg);
      }
    }
    for (const P of [A, B]) {
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true }));
      dot.rotation.x = -Math.PI / 2; dot.position.copy(P); dot.renderOrder = 42;
      g.add(dot);
    }
    const s = label(text, '#' + col.getHexString(), 0.5);
    s.position.copy(B).setY(B.y + 0.35);
    g.add(s);
    this.scene.add(g);
    this.rulers.set(id, { g, t: 0 });
  }
  clearRuler(id) { const r = this.rulers.get(id); if (r) { this.scene.remove(r.g); disposeTree(r.g); this.rulers.delete(id); } }
  // Лінійка зникає сама через кілька секунд (fade — скільки ще жити, с)
  fadeRuler(id, after = 2.5) { const r = this.rulers.get(id); if (r) r.fade = after; }

  // Малюнки маркером і шпильки-нотатки поточного поверху
  render(drawings, pins, { dm, heightAt }) {
    for (const o of [...this.board.children]) { this.board.remove(o); disposeTree(o); }
    this.pinObjs = [];
    for (const d of drawings) {
      const pts = d.pts;
      if (!pts || pts.length < 4) continue;
      const pos = [], wd = (d.w || 0.1) / 2;
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const x0 = pts[i], z0 = pts[i + 1], x1 = pts[i + 2], z1 = pts[i + 3];
        const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * wd, nz = (dx / l) * wd;
        const y0 = heightAt(x0, z0) + 0.045, y1 = heightAt(x1, z1) + 0.045;
        pos.push(x0 + nx, y0, z0 + nz, x0 - nx, y0, z0 - nz, x1 - nx, y1, z1 - nz, x0 + nx, y0, z0 + nz, x1 - nx, y1, z1 - nz, x1 + nx, y1, z1 + nz);
        // Круглі «стики», щоб лінія не рвалася на поворотах
        if (i % 6 === 0) for (let k = 0; k < 6; k++) {
          const a0 = (k / 6) * Math.PI * 2, a1 = ((k + 1) / 6) * Math.PI * 2;
          pos.push(x1, y1, z1, x1 + Math.cos(a1) * wd, y1, z1 + Math.sin(a1) * wd, x1 + Math.cos(a0) * wd, y1, z1 + Math.sin(a0) * wd);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: d.c ?? 0xffd23f, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }));
      m.renderOrder = 3;
      this.board.add(m);
    }
    for (const p of pins) {
      const g = new THREE.Group();
      g.position.set(p.x, heightAt(p.x, p.z), p.z);
      const col = p.secret ? 0x6fa8ff : 0xd94a3a;
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6), new THREE.MeshLambertMaterial({ color: 0xc8c8c8 }));
      stick.position.y = 0.45;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.35 }));
      head.position.y = 0.95;
      g.add(stick, head);
      const s = label((p.secret && dm ? '🔒 ' : '') + p.text, p.secret ? '#9cc4ff' : '#f3dfb0', 0.42);
      s.position.y = 1.15;
      g.add(s);
      g.userData.pin = p;
      this.board.add(g);
      this.pinObjs.push(g);
    }
  }

  update(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      for (const r of f.rings) {
        const t = ((f.t - r.userData.k * 0.35) % 1.2 + 1.2) % 1.2;
        const live = f.t - r.userData.k * 0.35 > 0;
        r.scale.setScalar(0.4 + t * 2.4);
        r.material.opacity = live ? Math.max(0, 1 - t / 1.2) : 0;
      }
      f.beam.material.opacity = 0.5 * Math.max(0, 1 - f.t / 3);
      if (f.t > 3.2) { this.scene.remove(f.g); disposeTree(f.g); this.fx.splice(i, 1); }
    }
    for (const [id, r] of this.rulers) {
      if (r.fade == null) continue;
      r.fade -= dt;
      if (r.fade < 0.6) r.g.traverse((x) => { if (x.material) x.material.opacity = Math.max(0, r.fade / 0.6); });
      if (r.fade <= 0) this.clearRuler(id);
    }
  }
}
