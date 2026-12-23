// Оточення карти: дерев'яний стіл під нею (латунна рамка, свічки, кубики, книги, монети) і тло кімнати.
// Усе будується кодом, без сторонніх моделей. Колір тла залежить від стилю карти й часу доби.
import * as THREE from 'three';

const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });

// Дошки столу: теплий горіх, волокна вздовж, темні шви й кілька сучків
function plankTexture() {
  const S = 1024, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d'), N = 6, ph = S / N;
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) {
    const l = 25 + rnd() * 8, y0 = i * ph;
    x.fillStyle = `hsl(${21 + rnd() * 8} ${40 + rnd() * 10}% ${l}%)`;
    x.fillRect(0, y0, S, ph);
    for (let k = 0; k < 46; k++) {
      const y = y0 + rnd() * ph, a = 2 + rnd() * 5, p = rnd() * 6.28;
      x.strokeStyle = rnd() < 0.6 ? `rgba(24,11,4,${0.08 + rnd() * 0.2})` : `rgba(255,205,140,${0.03 + rnd() * 0.07})`;
      x.lineWidth = 0.8 + rnd() * 2;
      x.beginPath();
      for (let q = 0; q <= 16; q++) x.lineTo((q / 16) * S, y + Math.sin((q / 16) * 6.283 + p) * a); // хвиля замкнена — шва нема
      x.stroke();
    }
    if (rnd() < 0.7) {
      const kx = 120 + rnd() * (S - 240), ky = y0 + ph * (0.35 + rnd() * 0.3);
      for (let k = 5; k > 0; k--) { x.fillStyle = `rgba(26,11,4,${0.11 + (5 - k) * 0.05})`; x.beginPath(); x.ellipse(kx, ky, k * 8, k * 4, 0, 0, 6.283); x.fill(); }
    }
    x.fillStyle = 'rgba(8,3,1,.8)'; x.fillRect(0, y0, S, 4);
    x.fillStyle = 'rgba(255,210,150,.1)'; x.fillRect(0, y0 + 4, S, 2);
    const jx = rnd() * S; // стик двох дощок
    x.fillStyle = 'rgba(8,3,1,.65)'; x.fillRect(jx, y0, 4, ph);
    for (const o of [-16, 18]) for (const yy of [0.22, 0.78]) { x.fillStyle = '#120904'; x.beginPath(); x.arc(jx + o, y0 + ph * yy, 4, 0, 6.283); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,214,140,1)'); g.addColorStop(0.25, 'rgba(255,160,70,.42)'); g.addColorStop(1, 'rgba(255,120,30,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export class Backdrop {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.u = { top: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, night: { value: 0 }, t: { value: 0 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // Глибокий колір угорі, сяйво біля обрію, рідкі вогники (вночі їх більше)
      fragmentShader: `varying vec3 d; uniform vec3 top, glow; uniform float night, t;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
        void main(){
          vec3 n = normalize(d);
          float g = exp(-abs(n.y - .02) * 4.2);
          vec3 c = mix(top, glow, g * .85);
          vec2 q = vec2(atan(n.z, n.x) * 26., n.y * 30.), i = floor(q), f = fract(q) - .5;
          float r = h(i), on = step(1. - .05 - night * .12, r);
          vec2 o = vec2(h(i + 3.), h(i + 7.)) * .6 - .3;
          float s = on * smoothstep(.12, .0, length(f - o)) * (.55 + .45 * sin(t * (.6 + r) + r * 40.)) * smoothstep(-.35, .1, n.y);
          c += vec3(1., .82, .55) * s * (.35 + night * .5);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.renderOrder = 1000; // останнім серед непрозорих — фарбує лише порожні пікселі
    this.dome.frustumCulled = false;
    scene.add(this.dome);
    this.wood = plankTexture();
    this.glowT = glowTexture();
    this.flames = [];
  }

  // w, h — розмір карти в клітинках; y — низ її дерев'яної основи
  fit(w, h, y) {
    const key = `${w}|${h}|${y.toFixed(2)}`;
    if (key === this.key) return;
    this.key = key;
    this.group.traverse((o) => { o.geometry?.dispose(); if (o.material && !o.material.userData.keep) o.material.dispose(); });
    this.group.clear();
    this.flames = [];
    this.group.position.y = y - 0.01;
    const W = w / 2 + 0.3, H = h / 2 + 0.3, R = Math.hypot(W, H) * 1.25 + 14;

    // Стільниця: до країв плавно темніє
    const geo = new THREE.RingGeometry(0.01, R, 72, 10).rotateX(-Math.PI / 2);
    const p = geo.attributes.position, uv = geo.attributes.uv, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      uv.setXY(i, x / 13, z / 13);
      const out = Math.hypot(Math.max(0, Math.abs(x) - W), Math.max(0, Math.abs(z) - H)) / (R - Math.min(W, H));
      const v = Math.pow(Math.max(0, 1 - out * 1.15), 1.6);
      col.set([v, v * 0.97, v * 0.94], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const top = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: this.wood, vertexColors: true }));
    top.receiveShadow = true;
    this.group.add(top);
    this.contact(W, H);
    this.frame(W, H);
    this.clutter(W, H);
  }

  // М'яка тінь від основи карти на стільниці
  contact(W, H) {
    const e = 2.4, pos = [], col = [], idx = [];
    const ring = (x, z, a) => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(i * x, 0.02, j * z); col.push(0, 0, 0, a); } };
    ring(W - 0.2, H - 0.2, 0.75); ring(W + e * 0.4, H + e * 0.4, 0.3); ring(W + e, H + e, 0);
    for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) { const a = r * 4 + k, b = r * 4 + ((k + 1) % 4); idx.push(a, a + 4, b, b, a + 4, b + 4); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(idx);
    this.group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })));
  }

  // Латунна окантовка з наріжниками
  frame(W, H) {
    const brass = lam(0xc08a35, { emissive: 0x3a2408 }), dark = lam(0x7a5220, { emissive: 0x1c1004 });
    const box = (sx, sy, sz, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(x, y, z); this.group.add(o); return o; };
    for (const s of [-1, 1]) {
      box(W * 2 + 0.12, 0.1, 0.12, 0, 0.36, s * (H + 0.03), brass);
      box(0.12, 0.1, H * 2 + 0.12, s * (W + 0.03), 0.36, 0, brass);
      box(W * 2 + 0.2, 0.1, 0.2, 0, 0.05, s * (H + 0.06), dark);
      box(0.2, 0.1, H * 2 + 0.2, s * (W + 0.06), 0.05, 0, dark);
      for (const t of [-1, 1]) {
        box(0.62, 0.5, 0.62, s * (W - 0.04), 0.25, t * (H - 0.04), dark);
        const k = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), brass);
        k.position.set(s * (W - 0.04), 0.58, t * (H - 0.04));
        k.scale.y = 0.7;
        this.group.add(k);
      }
    }
  }

  // Речі майстра навколо карти
  clutter(W, H) {
    const S = Math.min(2.4, Math.max(1, Math.max(W, H) / 15));
    const at = (x, z, ry = 0) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(S); g.rotation.y = ry; this.group.add(g); return g; };
    const put = (g, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);

    const candle = (x, z, hs) => {
      const g = at(x, z), wax = lam(0xefe0bd, { emissive: 0x5a3a14 }), brass = lam(0xb07c2c, { emissive: 0x2c1a06 });
      put(g, cyl(0.95, 1.05, 0.1, 18), brass, 0, 0.05, 0);
      hs.forEach(([cx, cz, h, r]) => {
        put(g, cyl(r * 0.93, r, h, 12), wax, cx, 0.1 + h / 2, cz);
        put(g, new THREE.SphereGeometry(r * 0.35, 6, 5), wax, cx + r * 0.85, 0.1 + h * 0.62, cz + r * 0.3);
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd98a, fog: false }));
        f.position.set(cx, h + 0.33, cz); f.scale.set(0.8, 2, 0.8); g.add(f);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.75, fog: false }));
        sp.position.copy(f.position); sp.scale.setScalar(2.4); g.add(sp);
        this.flames.push({ f, sp, p: this.flames.length * 2.1 });
      });
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.glowT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.4, fog: false }));
      pool.position.y = 0.04; g.add(pool);
    };
    const m = 2.3 * S; // відступ від рамки
    candle(-W - m, -H * 0.55, [[-0.3, 0, 1.5, 0.3], [0.38, 0.28, 0.95, 0.26], [0.2, -0.45, 0.6, 0.24]]);
    candle(W + m, H * 0.45, [[0, 0, 1.25, 0.32], [0.5, -0.35, 0.7, 0.25]]);

    // Кубики: d20, d8, d6, d4
    const dice = at(-W * 0.45, H + m * 0.9, 0.5);
    put(dice, new THREE.IcosahedronGeometry(0.55), lam(0x9c2436, { emissive: 0x200508 }), 0, 0.44, 0, 0.36, 0.2, 0.1);
    put(dice, new THREE.OctahedronGeometry(0.46), lam(0x2f8f86, { emissive: 0x041c1a }), 1.35, 0.27, 0.35, 0.95, 0.3, 0);
    put(dice, new THREE.BoxGeometry(0.58, 0.58, 0.58), lam(0xe3d3ac), 0.75, 0.29, -0.95, 0, 0.5, 0);
    put(dice, new THREE.TetrahedronGeometry(0.46), lam(0x6a4ab8, { emissive: 0x0c0620 }), -1.1, 0.17, 0.5, 0.615, 0.785, 0);

    // Стос книг і перо в чорнильниці
    const books = at(W + m * 1.05, -H * 0.5, -0.35);
    [[2.3, 0.42, 1.65, 0x5b1f28, 0], [2.05, 0.34, 1.5, 0x23466b, 0.2], [1.75, 0.3, 1.25, 0x2f5d3a, -0.14]].reduce((y, [a, b, c, color, r]) => {
      put(books, new THREE.BoxGeometry(a - 0.12, b * 0.76, c - 0.08), lam(0xe0cfa4), 0.05, y + b / 2, 0, 0, r, 0);
      for (const k of [0.06, 0.94]) put(books, new THREE.BoxGeometry(a, b * 0.12, c), lam(color, { emissive: 0x080404 }), 0, y + b * k, 0, 0, r, 0);
      return y + b;
    }, 0);
    const ink = at(W * 0.55, -H - m * 0.95, 0.3);
    put(ink, cyl(0.3, 0.42, 0.5, 8), lam(0x24304a, { emissive: 0x04060c }), 0, 0.25, 0);
    put(ink, cyl(0.2, 0.2, 0.12, 8), lam(0xb07c2c), 0, 0.55, 0);
    put(ink, new THREE.ConeGeometry(0.17, 1.9, 4), lam(0xf0e6d0), 0.42, 1.35, 0, 0, 0, -0.42).scale.z = 0.25;

    // Монети й згорнута карта
    const coins = at(W * 0.5, H + m * 0.85), gold = lam(0xd9a441, { emissive: 0x3a2406 });
    [[0, 0, 5], [0.62, 0.15, 3], [0.2, 0.62, 2], [1.35, 0.5, 1], [-0.7, 0.55, 1]].forEach(([x, z, n]) => {
      for (let i = 0; i < n; i++) put(coins, cyl(0.29, 0.29, 0.075, 14), gold, x + Math.sin(i * 7 + x) * 0.04, 0.04 + i * 0.08, z + Math.cos(i * 5) * 0.04);
    });
    const scroll = at(-W * 0.5, -H - m * 0.9, 0.12), paper = lam(0xdcc592);
    put(scroll, cyl(0.26, 0.26, 3.4, 12), paper, 0, 0.27, 0, 0, 0, Math.PI / 2);
    put(scroll, cyl(0.28, 0.28, 0.2, 12), lam(0x8c1f2b), 0, 0.27, 0, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) put(scroll, new THREE.SphereGeometry(0.17, 8, 6), lam(0x6b4220), s * 1.8, 0.27, 0);
  }

  // light: { sky, bg } стилю; tint — колір доби; e — висота сонця (−1…1); mult — загальна яскравість
  update(t, camera, L, tint, e, mult) {
    this.dome.position.copy(camera.position);
    const k = Math.max(0.25, Math.min(1, mult));
    this.u.top.value.setHex(L.bg).multiplyScalar(0.55 + 0.45 * k);
    this.u.glow.value.setHex(L.sky).multiply(tint).multiplyScalar(0.05 + 0.13 * k).lerp(this.u.top.value, 0.25);
    this.u.night.value = Math.max(0, Math.min(1, 0.3 - e * 2));
    this.u.t.value = t;
    for (const { f, sp, p } of this.flames) {
      const w = 1 + Math.sin(t * 9 + p) * 0.06 + Math.sin(t * 23 + p * 3) * 0.05;
      f.scale.y = 2 * w;
      sp.material.opacity = 0.62 * w;
    }
  }
}
