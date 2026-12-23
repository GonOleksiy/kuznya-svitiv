// 🌦️ Погода й час доби на карті: хмари (тіні, що пливуть), туман, дощ, гроза з блискавками, сніг;
// світло залежить від години: ранок, полудень, вечір, ніч. Налаштування — state.weather = { type, power, hour }.
// Круглий швидкий вибір (як колесо): зовнішнє кільце — погода чи час, внутрішнє — сила (%) або година, тягнеш ручку.
import * as THREE from 'three';

export const WEATHERS = {
  clear: { icon: '☀️', name: 'Ясно' },
  cloud: { icon: '☁️', name: 'Хмари' },
  mist: { icon: '🌫️', name: 'Туман' },
  rain: { icon: '🌧️', name: 'Дощ' },
  storm: { icon: '⛈️', name: 'Гроза' },
  snow: { icon: '🌨️', name: 'Сніг' },
};
export const DEFAULT_WEATHER = { type: 'clear', power: 50, hour: 12 };
export const weatherOf = (s) => ({ ...DEFAULT_WEATHER, ...(s?.weather || {}) });
export const fmtHour = (h) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
// Висота сонця: 1 — полудень, 0 — схід о 5:00 і захід о 20:00, −1 — глупа ніч
export const sunElev = (h) => { const x = ((h - 5 + 24) % 24); return x < 15 ? Math.sin((x / 15) * Math.PI) : -Math.sin(((x - 15) / 9) * Math.PI); };
export const isNight = (h) => sunElev(h) < -0.05;

// Підказки майстру (без жорстких правил — вирішує ДМ)
export function weatherHint(w) {
  const p = w.power, strong = p >= 60;
  const t = {
    clear: '',
    cloud: strong ? 'Похмуро: сонця немає, тіні густі.' : '',
    mist: strong ? 'Густий туман: далі кількох клітинок майже нічого не видно, легко сховатися.' : 'Легкий туман: далекі цілі розмиті.',
    rain: strong ? 'Злива: відкритий вогонь гасне, далеко не видно й не чути, стежки розкисли.' : 'Дощ: факели шиплять, сліди змиває.',
    storm: 'Гроза: вітер збиває стріли й крила, грім глушить звуки, відкритий вогонь гасне, блискавка може влучити у високе.',
    snow: strong ? 'Хуртовина: видимість мала, сніг сповільнює рух, холодно без теплого одягу.' : 'Сніг: сліди видно добре, земля слизька.',
  }[w.type];
  return t || '';
}

/* ---------- Текстури ---------- */
function blobTexture(seed, dark) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 256, y = rnd() * 256, r = 30 + rnd() * 60;
    for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, dark ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.7)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(x + dx, y + dy, r, 0, Math.PI * 2); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 15);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

const BOX = { x: 44, y: 22, z: 44 }; // об'єм опадів довкола центру огляду
const lerp = (a, b, t) => a + (b - a) * t;
const C = (h) => new THREE.Color(h);
// Відтінок світла за висотою сонця: ніч — синя, світанок/захід — помаранчевий, день — білий
function dayTint(e, out) {
  const night = C(0x7080c0), dusk = C(0xffb070), day = C(0xffffff);
  if (e >= 0.35) return out.copy(day);
  if (e >= 0) return out.copy(dusk).lerp(day, e / 0.35);
  if (e >= -0.25) return out.copy(night).lerp(dusk, (e + 0.25) / 0.25);
  return out.copy(night);
}

export class Weather {
  // ctx: { scene, hemi, sun, board, target: () => Vector3 (центр огляду), mobile }
  constructor(ctx) {
    Object.assign(this, ctx);
    this.base = null; // світло стилю карти (STYLE_LIGHT)
    this.cfg = { ...DEFAULT_WEATHER };
    this.flash = 0;
    this.nextBolt = 4;
    this.scene.fog = new THREE.FogExp2(0xcfd4da, 0); // завжди є (щільність 0) — без перекомпіляції матеріалів
    this.group = new THREE.Group();
    this.scene.add(this.group);
    // 🌧️ Дощ (короткі відрізки) і 🌨️ сніг (м'які пластівці) — над усією картою, див. fit()
    this.rainGeo = new THREE.BufferGeometry();
    this.rain = new THREE.LineSegments(this.rainGeo, new THREE.LineBasicMaterial({ color: 0xaecbe8, transparent: true, opacity: 0.55, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.snowGeo = new THREE.BufferGeometry();
    this.snow = new THREE.Points(this.snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.3, map: dotTexture(), transparent: true, depthWrite: false, opacity: 0.9 }));
    this.snow.frustumCulled = false;
    this.box = { ...BOX };
    this.alloc();
    // ☁️ Тіні хмар і 🌫️ пасма туману — площини над картою
    this.shadowTex = blobTexture(7, true);
    this.clouds = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0 }));
    this.clouds.renderOrder = 2;
    this.mistTex = blobTexture(11, false);
    this.mist = [0.5, 1.3].map((y, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.mistTex.clone(), transparent: true, depthWrite: false, opacity: 0, color: 0xe8ecef }));
      m.material.map.needsUpdate = true;
      m.position.y = y;
      m.renderOrder = 3 + i;
      return m;
    });
    this.group.add(this.rain, this.snow, this.clouds, ...this.mist);
    this.tint = new THREE.Color();
  }
  // Скільки крапель: густота як раніше в кубі 44×44, але на всю площу карти
  alloc() {
    const B = this.box, dens = (this.mobile ? 1400 : 3000) / (BOX.x * BOX.z);
    const n = Math.round(Math.min(this.mobile ? 4000 : 12000, Math.max(this.mobile ? 1400 : 3000, B.x * B.z * dens)));
    this.rainN = n;
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.drops = Array.from({ length: n }, () => [(Math.random() - 0.5) * B.x, Math.random() * B.y, (Math.random() - 0.5) * B.z]);
    this.flakes = Array.from({ length: n }, () => [(Math.random() - 0.5) * B.x, Math.random() * B.y, (Math.random() - 0.5) * B.z, Math.random() * 6.28]);
  }
  setBase(L) { this.base = L; }
  set(cfg) { this.cfg = { ...DEFAULT_WEATHER, ...cfg }; }

  // Розмір карти — для тіней хмар і туману
  fit(w, h) {
    const bx = Math.max(BOX.x, w + 6), bz = Math.max(BOX.z, h + 6);
    if (bx !== this.box.x || bz !== this.box.z) { this.box = { x: bx, y: BOX.y, z: bz }; this.alloc(); }
    this.clouds.scale.set(w, 1, h);
    this.clouds.position.y = 0.06;
    this.shadowTex.repeat.set(w / 30, h / 30);
    for (const m of this.mist) { m.scale.set(w, 1, h); m.material.map.repeat.set(w / 24, h / 24); }
  }

  update(dt) {
    const L = this.base;
    if (!L) return;
    const { type, power, hour } = this.cfg;
    const p = Math.max(0, Math.min(100, power)) / 100;
    const e = sunElev(hour);
    // Світло доби: вночі темно й синьо, на світанку тепло
    const day = e >= 0 ? 0.62 + 0.38 * Math.min(1, e / 0.5) : Math.max(0.42, 0.62 + e * 0.7);
    const gloom = { clear: 0, cloud: 0.3, mist: 0.2, rain: 0.35, storm: 0.55, snow: 0.2 }[type] * p;
    dayTint(e, this.tint);
    let flash = 0;
    if (type === 'storm' && p > 0.1) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) { this.flash = 1; this.nextBolt = 2 + Math.random() * (9 - p * 5); }
    }
    if (this.flash > 0) { flash = this.flash > 0.6 || (this.flash > 0.3 && this.flash < 0.4) ? 1 : 0; this.flash = Math.max(0, this.flash - dt * 2.2); }
    const mult = day * (1 - gloom) + flash * 1.4;
    this.mult = mult; this.elev = e; // для тла (backdrop.js)
    this.hemi.intensity = L.hemi * mult;
    this.hemi.color.setHex(L.sky).multiply(this.tint);
    this.sun.intensity = L.sunInt * Math.max(0, e > 0 ? Math.min(1, e * 2.2) : 0.18) * (1 - gloom * 1.2 < 0.15 ? 0.15 : 1 - gloom * 1.2) + flash * 2;
    this.sun.color.setHex(L.sun).multiply(this.tint);
    // Сонце рухається небом (вночі — місяць з протилежного боку)
    const R = this.board.sunR || 30, ang = (((hour - 5 + 24) % 24) / 15) * Math.PI;
    const ce = Math.max(0.25, Math.abs(Math.sin(ang)));
    this.sun.position.set(Math.cos(ang) * R * (e >= 0 ? 1 : -1), 12 + 30 * ce, R * 0.3);
    const g = this.board.ground?.material;
    if (g) g.color.setRGB(this.tint.r, this.tint.g, this.tint.b).multiplyScalar(Math.min(1, mult * 1.05) + flash * 0.3);
    const bg = new THREE.Color(L.bg);
    this.scene.background?.copy?.(bg.multiplyScalar(0.6 + 0.4 * Math.min(1, mult)));
    // Туман (і легкий серпанок у дощ та сніг)
    // Щільність — відносно відстані до камери, щоб і зблизька, і здалеку туман виглядав однаково
    const rel = { mist: 0.35 + 0.5 * p, rain: 0.22 * p, storm: 0.3 * p, snow: 0.3 * p }[type] || 0;
    const dist = Math.max(5, this.camera ? this.camera.position.distanceTo(this.target()) : 40);
    this.scene.fog.density = rel / dist;
    this.scene.fog.color.setHex(type === 'snow' ? 0xe6ecf2 : type === 'mist' ? 0xcfd6dc : 0x6f7a86).multiplyScalar(Math.max(0.35, Math.min(1, mult)));
    // Хмари й туман пливуть
    const cl = { cloud: 0.55, rain: 0.6, storm: 0.75, snow: 0.35, mist: 0.15 }[type] || 0;
    this.clouds.material.opacity = cl * p;
    this.clouds.visible = cl * p > 0.01;
    this.shadowTex.offset.x += dt * (0.004 + (type === 'storm' ? 0.01 : 0)) * (1 + p);
    this.shadowTex.offset.y += dt * 0.0015;
    this.mist.forEach((m, i) => {
      const o = type === 'mist' ? (0.15 + 0.3 * p) * (i ? 0.6 : 1) : 0;
      m.material.opacity = o;
      m.visible = o > 0.01;
      m.material.map.offset.x += dt * (i ? -0.006 : 0.004);
      m.material.map.offset.y += dt * 0.002;
    });
    const c = { x: 0, z: 0 }, BX = this.box; // опади — над усією картою (центр карти — 0, 0)
    // 🌧️ Дощ і гроза
    const rainOn = (type === 'rain' || type === 'storm') && p > 0.02;
    this.rain.visible = rainOn;
    if (rainOn) {
      const count = Math.floor(this.rainN * (type === 'storm' ? Math.min(1, 0.4 + p) : p));
      const wind = type === 'storm' ? 6 * p : 1.5;
      const speed = 22 + 10 * p, len = 0.5 + 0.5 * p;
      const a = this.rainGeo.attributes.position.array;
      for (let i = 0; i < this.rainN; i++) {
        const d = this.drops[i];
        if (i >= count) { a.fill(0, i * 6, i * 6 + 6); continue; }
        d[1] -= speed * dt; d[0] += wind * dt;
        if (d[1] < 0) { d[1] += BX.y; d[0] = (Math.random() - 0.5) * BX.x; d[2] = (Math.random() - 0.5) * BX.z; }
        if (d[0] > BX.x / 2) d[0] -= BX.x;
        const x = c.x + d[0], y = d[1], z = c.z + d[2];
        a[i * 6] = x; a[i * 6 + 1] = y; a[i * 6 + 2] = z;
        a[i * 6 + 3] = x - wind * 0.03 * len; a[i * 6 + 4] = y + len; a[i * 6 + 5] = z;
      }
      this.rainGeo.attributes.position.needsUpdate = true;
      this.rain.material.opacity = 0.35 + 0.3 * p;
    }
    // 🌨️ Сніг
    const snowOn = type === 'snow' && p > 0.02;
    this.snow.visible = snowOn;
    if (snowOn) {
      const count = Math.floor(this.rainN * p);
      const a = this.snowGeo.attributes.position.array, t = performance.now() / 1000;
      const fall = 1.2 + 1.8 * p, wind = 0.6 + 2.5 * p * p;
      for (let i = 0; i < this.rainN; i++) {
        const d = this.flakes[i];
        if (i >= count) { a[i * 3 + 1] = -50; continue; }
        d[1] -= fall * dt; d[0] += wind * dt;
        if (d[1] < 0) { d[1] += BX.y; d[0] = (Math.random() - 0.5) * BX.x; d[2] = (Math.random() - 0.5) * BX.z; }
        if (d[0] > BX.x / 2) d[0] -= BX.x;
        a[i * 3] = c.x + d[0] + Math.sin(t + d[3]) * 0.3;
        a[i * 3 + 1] = d[1];
        a[i * 3 + 2] = c.z + d[2] + Math.cos(t * 0.8 + d[3]) * 0.3;
      }
      this.snowGeo.attributes.position.needsUpdate = true;
    }
  }
}

/* ================= Круглий швидкий вибір ================= */
// onChange(patch) — майстер змінив погоду; get() — поточні налаштування
export function mountWeatherDial(root, get, onChange) {
  const OUTER = [['cloud'], ['mist'], ['clear'], ['snow'], ['storm'], ['rain'], ['time', '🕒', 'Час доби'], ['close', '✖', 'Закрити']];
  const TIMES = [['t6', '🌅', 'Світанок · 06:00', 6], ['t12', '☀️', 'Полудень · 12:00', 12], ['t19', '🌇', 'Вечір · 19:00', 19], ['t0', '🌙', 'Північ · 00:00', 0], ['weather', '🌦️', 'Погода'], ['close', '✖', 'Закрити']];
  let mode = 'weather';
  root.className = 'wx-dial hidden';
  const draw = () => {
    const w = get();
    const items = mode === 'weather' ? OUTER.map(([k, ic, nm]) => [k, ic || WEATHERS[k].icon, nm || WEATHERS[k].name]) : TIMES;
    const n = items.length, R = 92;
    const val = mode === 'weather' ? w.power / 100 : ((w.hour - 12 + 24) % 24) / 24; // 0 — верх кола
    const ang = val * Math.PI * 2 - Math.PI / 2, kr = 50;
    const kx = 120 + Math.cos(ang) * kr, ky = 120 + Math.sin(ang) * kr;
    const arc = mode === 'weather' ? `<path d="M120 70 A50 50 0 ${val > 0.5 ? 1 : 0} 1 ${kx.toFixed(1)} ${ky.toFixed(1)}" class="wx-arc"/>` : '';
    root.innerHTML = `<svg viewBox="0 0 240 240" class="wx-svg"><circle cx="120" cy="120" r="112" class="wx-ring"/><circle cx="120" cy="120" r="70" class="wx-hole"/>
        <circle cx="120" cy="120" r="50" class="wx-track"/>${arc}${mode === 'time' ? '<line x1="80" y1="120" x2="160" y2="120" class="wx-hz"/>' : ''}
        <circle cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="9" class="wx-knob"/></svg>
      ${items.map(([k, ic, nm], i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2 - Math.PI / n * 0;
        const on = mode === 'weather' ? w.type === k : (k[0] === 't' && Math.round(w.hour) === +k.slice(1));
        return `<button class="wx-seg ${on ? 'on' : ''}" data-wx="${k}" title="${nm}" style="left:${(120 + Math.cos(a) * R).toFixed(1)}px;top:${(120 + Math.sin(a) * R).toFixed(1)}px">${ic}</button>`;
      }).join('')}
      <div class="wx-mid">${mode === 'weather' ? `<span class="wx-ic">${WEATHERS[w.type].icon}</span><small>${w.type === 'clear' ? WEATHERS.clear.name : `${Math.round(w.power)}%`}</small>` : `<span class="wx-ic">${isNight(w.hour) ? '🌙' : '☀️'}</span><small>${fmtHour(w.hour)}</small>`}</div>`;
  };
  // Тягнемо ручку по колу
  let dragging = false;
  const fromPointer = (e) => {
    const r = root.getBoundingClientRect(), k = r.width / 240;
    const x = (e.clientX - r.left) / k - 120, y = (e.clientY - r.top) / k - 120;
    let a = Math.atan2(y, x) + Math.PI / 2;
    if (a < 0) a += Math.PI * 2;
    const v = a / (Math.PI * 2);
    if (mode === 'weather') onChange({ power: Math.round(v * 100) });
    else onChange({ hour: Math.round(((v * 24 + 12) % 24) * 4) / 4 });
    draw();
  };
  root.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const b = e.target.closest('[data-wx]');
    if (b) {
      const k = b.dataset.wx;
      if (k === 'close') { root.classList.add('hidden'); return; }
      if (k === 'time' || k === 'weather') { mode = k; draw(); return; }
      if (k[0] === 't' && /^t\d+$/.test(k)) onChange({ hour: +k.slice(1) });
      else if (WEATHERS[k]) onChange({ type: k, ...(k !== 'clear' && get().power < 10 ? { power: 50 } : {}) });
      draw();
      return;
    }
    const r = root.getBoundingClientRect(), k = r.width / 240;
    const d = Math.hypot((e.clientX - r.left) / k - 120, (e.clientY - r.top) / k - 120);
    if (d < 30 || d > 72) return;
    dragging = true;
    root.setPointerCapture(e.pointerId);
    fromPointer(e);
  });
  root.addEventListener('pointermove', (e) => { if (dragging) fromPointer(e); });
  root.addEventListener('pointerup', () => { dragging = false; });
  root.addEventListener('wheel', (e) => {
    e.preventDefault();
    const w = get(), d = e.deltaY > 0 ? -1 : 1;
    if (mode === 'weather') onChange({ power: Math.max(0, Math.min(100, w.power + d * 5)) });
    else onChange({ hour: (w.hour + d * 0.5 + 24) % 24 });
    draw();
  }, { passive: false });
  return {
    toggle(on = root.classList.contains('hidden')) { root.classList.toggle('hidden', !on); if (on) draw(); },
    redraw() { if (!root.classList.contains('hidden')) draw(); },
  };
}
