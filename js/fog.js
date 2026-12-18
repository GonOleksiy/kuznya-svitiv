// 🌫️ Туман війни: що бачать герої (лінія зору крізь стіни не проходить) і як це показати на столі.
import * as THREE from 'three';
import { T } from './mapgen.js';

// Крізь що не видно: стіни, скелю (порожнечу) і зачинені двері (самі двері видно)
const OPAQUE = new Set([T.WALL, T.VOID, T.DOOR]);

// Клітинки, які зараз бачать фігурки-джерела. sources = [{ x, y, s, r? }] (s — розмір у клітинках, r — своя дальність)
export function computeVisible(map, sources, radius) {
  const { width: w, height: h, cells } = map;
  const vis = new Uint8Array(w * h);
  const opaque = (x, y) => x < 0 || y < 0 || x >= w || y >= h || OPAQUE.has(cells[y * w + x]);
  for (const src of sources) {
    const ox = src.x + src.s / 2, oy = src.y + src.s / 2; // центр фігурки
    const r = (src.r ?? radius) + src.s / 2; // у джерела може бути власна дальність (темнозір, факел)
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

// 🌫️ Малюємо туман шарами «хмар»: кілька прозорих площин від землі до верху стін. Карта туману — текстура
// (R — нерозвідане, G — розвідане, але зараз не видно, B — висота рельєфу); краї м'які й рвані від шуму,
// хмари повільно пливуть, а нове відкрите місце проявляється плавно (змішуємо попередню й нову текстуру).
const VERT = /* glsl */ `
uniform sampler2D uPrev, uNext;
uniform float uMix, uElevMax, uY;
uniform vec2 uSize;
varying vec2 vUv;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec2 uv = (w.xz + uSize * 0.5) / uSize;
  float e = mix(texture2D(uPrev, uv).b, texture2D(uNext, uv).b, uMix) * uElevMax;
  w.y += e;
  vUv = uv; vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uPrev, uNext;
uniform float uMix, uTime, uT, uSlices, uDm;
uniform vec2 uSize;
varying vec2 vUv;
varying vec3 vW;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
vec2 fogAt(vec2 uv) {
  vec2 a = mix(texture2D(uPrev, uv).rg, texture2D(uNext, uv).rg, uMix);
  return a;
}
void main() {
  vec2 p = vW.xz;
  float t = uTime;
  // Два шари шуму пливуть у різні боки — клуби диму
  float n1 = fbm(p * 0.33 + vec2(t * 0.045, t * 0.03) + uT * 3.1);
  float n2 = fbm(p * 0.7 - vec2(t * 0.06, -t * 0.025) + uT * 7.3);
  float n = n1 * 0.65 + n2 * 0.35;
  // Рвані краї: зсуваємо місце вибірки шумом (~пів клітинки)
  vec2 warp = (vec2(n1, n2) - 0.5) * 1.4 / uSize;
  vec2 f = fogAt(vUv + warp);
  // Ще трохи розмиваємо, щоб межа була м'якою
  vec2 px = 0.6 / uSize;
  f = f * 0.5 + 0.125 * (fogAt(vUv + warp + vec2(px.x, 0.0)) + fogAt(vUv + warp - vec2(px.x, 0.0)) + fogAt(vUv + warp + vec2(0.0, px.y)) + fogAt(vUv + warp - vec2(0.0, px.y)));
  float u = f.r, d = f.g;
  float edge = clamp(u * 2.0, 0.0, 1.0) * (1.0 - smoothstep(0.45, 0.95, u)); // смуга вздовж краю туману
  float core = smoothstep(0.0, 0.5, u + (n - 0.5) * 0.35);
  bool bottom = uT < 0.01, top = uT > 0.99;
  float aU, aD;
  vec3 col;
  if (uDm > 0.5) {
    // Майстер бачить крізь туман: синювата пелена, що пливе
    aU = core * (1.0 - pow(1.0 - 0.45, 1.0 / uSlices)) * (0.35 + 1.3 * smoothstep(0.3, 0.8, n));
    aD = d * (1.0 - pow(1.0 - 0.18, 1.0 / uSlices)) * (0.6 + 0.8 * n);
    col = mix(vec3(0.1, 0.13, 0.26), vec3(0.5, 0.56, 0.78), smoothstep(0.3, 0.85, n) * (0.4 + 0.6 * uT));
  } else {
    // Гравцям — непроглядна темрява з клубами; низ і верх суцільні, середні шари — об'єм біля краю
    aU = (bottom || top) ? core : core * (0.25 + 0.75 * smoothstep(0.25, 0.75, n));
    aD = d * (1.0 - pow(1.0 - 0.55, 1.0 / uSlices)) * (0.75 + 0.5 * n);
    col = mix(vec3(0.03, 0.035, 0.055), vec3(0.17, 0.18, 0.24), smoothstep(0.35, 0.85, n) * (0.35 + 0.65 * uT));
  }
  col += vec3(0.35, 0.5, 0.8) * edge * 0.22 * (0.5 + n);
  vec3 dimCol = mix(vec3(0.02, 0.025, 0.05), vec3(0.08, 0.1, 0.16), n);
  float a = aU + aD * (1.0 - aU);
  if (a < 0.004) discard;
  vec3 c = (col * aU + dimCol * aD * (1.0 - aU)) / max(a, 1e-4);
  gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
}`;

// Бічна «завіса» туману вздовж його краю: збоку туман виглядає суцільною стіною хмар, а не стосом площин
const CVERT = /* glsl */ `
attribute float aKind;
varying float vKind;
varying vec3 vW;
void main() {
  vKind = aKind;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const CFRAG = /* glsl */ `
uniform float uTime, uDm, uH;
varying float vKind;
varying vec3 vW;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
void main() {
  float t = uTime;
  vec2 q = vec2(vW.x * 0.7 + vW.z * 0.7, vW.y * 1.3);
  float n = fbm(q * 0.8 + vec2(t * 0.05, -t * 0.08)) * 0.65 + fbm(q * 1.7 - vec2(t * 0.07, t * 0.04)) * 0.35;
  float h = clamp(vW.y / max(uH, 0.1), 0.0, 1.0);
  bool dark = vKind > 1.5;
  float a; vec3 col;
  if (uDm > 0.5) {
    a = dark ? 0.26 : 0.1;
    col = mix(vec3(0.1, 0.13, 0.26), vec3(0.5, 0.56, 0.78), smoothstep(0.3, 0.85, n) * (0.4 + 0.6 * h));
  } else {
    a = dark ? 0.97 : 0.55;
    col = dark ? mix(vec3(0.03, 0.035, 0.055), vec3(0.17, 0.18, 0.24), smoothstep(0.35, 0.85, n) * (0.35 + 0.65 * h))
               : mix(vec3(0.02, 0.025, 0.05), vec3(0.08, 0.1, 0.16), n);
  }
  a *= 0.82 + 0.18 * n;
  gl_FragColor = vec4(col, a);
}`;

export class FogLayer {
  constructor(scene, { slices = 2 } = {}) {
    this.group = new THREE.Group();
    this.group.renderOrder = 5;
    scene.add(this.group);
    this.slices = slices;
    this.time = 0;
    this.mix = 1;
    this.key = '';
  }

  clear() {
    for (const o of this.group.children) { o.geometry.dispose(); o.material.dispose(); }
    this.group.clear();
    this.curtain = null;
    this.key = '';
  }

  hide() { this.clear(); this.prev?.dispose(); this.next?.dispose(); this.prev = this.next = null; }

  // Щокадру: хмари пливуть, нове плавно проявляється
  tick(dt) {
    if (!this.group.children.length) return;
    this.time += dt;
    if (this.mix < 1) this.mix = Math.min(1, this.mix + dt / 0.45);
    for (const m of this.group.children) { m.material.uniforms.uTime.value = this.time; if (m.material.uniforms.uMix) m.material.uniforms.uMix.value = this.mix; }
  }

  // explored — рядок '0'/'1', vis — Uint8Array, dm — показ для майстра, height — висота завіси
  update(map, explored, vis, { dm, height, elev = null }) {
    const { width: w, height: h } = map;
    let eMax = 0;
    if (elev) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) eMax = Math.max(eMax, elev(x, y));
    const key = `${w}x${h}|${dm ? 1 : 0}|${height.toFixed(2)}|${eMax.toFixed(2)}`;
    const fresh = key !== this.key || !this.next;
    if (fresh) {
      this.clear();
      this.prev?.dispose(); this.next?.dispose();
      const mk = () => { const t = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
      this.prev = mk(); this.next = mk();
    } else this.prev.image.data.set(this.next.image.data);
    const D = this.next.image.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, k = i * 4, seen = explored[i] === '1';
      D[k] = !seen && !vis[i] ? 255 : 0;
      D[k + 1] = seen && !vis[i] ? 255 : 0;
      D[k + 2] = eMax > 0 ? Math.round((elev(x, y) / eMax) * 255) : 0;
      D[k + 3] = 255;
    }
    if (fresh) this.prev.image.data.set(D);
    this.prev.needsUpdate = this.next.needsUpdate = true;
    this.mix = fresh ? 1 : 0;
    this.buildCurtain(map, explored, vis, { dm, height, elev });
    if (!fresh) return;
    this.key = key;
    const seg = eMax > 0 ? [w, h] : [1, 1];
    const geo = new THREE.PlaneGeometry(w, h, seg[0], seg[1]);
    geo.rotateX(-Math.PI / 2);
    const N = this.slices;
    for (let k = 0; k < N; k++) {
      const t = k / (N - 1);
      const mat = new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: {
          uPrev: { value: this.prev }, uNext: { value: this.next }, uMix: { value: 1 }, uTime: { value: this.time },
          uT: { value: t }, uSlices: { value: N }, uDm: { value: dm ? 1 : 0 }, uSize: { value: new THREE.Vector2(w, h) },
          uElevMax: { value: eMax }, uY: { value: 0 },
        },
      });
      const m = new THREE.Mesh(k ? geo.clone() : geo, mat);
      m.userData.slice = true;
      m.position.y = 0.02 + t * (height - 0.02);
      m.renderOrder = 5 + k;
      m.frustumCulled = false;
      this.group.add(m);
    }
  }

  // Вертикальні грані між клітинкою в тумані й світлішою сусідньою (2 — нерозвідане, 1 — розвідане, 0 — видно)
  buildCurtain(map, explored, vis, { dm, height, elev }) {
    const { width: w, height: h } = map;
    const st = (x, y) => { const i = y * w + x; return vis[i] ? 0 : explored[i] === '1' ? 1 : 2; };
    const pos = [], kind = [], idx = [];
    const E = (x, y) => (elev ? elev(Math.min(w - 1, Math.max(0, x)), Math.min(h - 1, Math.max(0, y))) : 0);
    const quad = (x0, z0, x1, z1, e, k) => {
      const b = pos.length / 3, y0 = e + 0.02, y1 = e + height;
      pos.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0);
      kind.push(k, k, k, k);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    const ox = -w / 2, oz = -h / 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const s0 = st(x, y);
      if (!s0) continue;
      const e = E(x, y);
      // Межа зі світлішою клітинкою або край карти (інакше збоку видно, що під туманом)
      if (x + 1 >= w || st(x + 1, y) < s0) quad(ox + x + 1, oz + y, ox + x + 1, oz + y + 1, e, s0);
      if (x <= 0 || st(x - 1, y) < s0) quad(ox + x, oz + y + 1, ox + x, oz + y, e, s0);
      if (y + 1 >= h || st(x, y + 1) < s0) quad(ox + x + 1, oz + y + 1, ox + x, oz + y + 1, e, s0);
      if (y <= 0 || st(x, y - 1) < s0) quad(ox + x, oz + y, ox + x + 1, oz + y, e, s0);
    }
    if (this.curtain) { this.group.remove(this.curtain); this.curtain.geometry.dispose(); this.curtain.material.dispose(); this.curtain = null; }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
    g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      vertexShader: CVERT, fragmentShader: CFRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: this.time }, uDm: { value: dm ? 1 : 0 }, uH: { value: height } },
    });
    this.curtain = new THREE.Mesh(g, mat);
    this.curtain.renderOrder = 5;
    this.curtain.frustumCulled = false;
    this.group.add(this.curtain);
  }
}
