// 💧 Калюжі на вулицях і стежках: неправильні плями з відблиском неба. У дощ і грозу — більші й темніші,
// у ясну погоду підсихають (менші), у сніг — замерзають у світлий лід.
import * as THREE from 'three';
import { T } from './mapgen.js';

const hash = (x, y, k = 0) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

export class Puddles {
  constructor() { this.mesh = null; this.type = null; }

  // map — намальована карта (cells, props), board — для висоти землі. Повертає меш або null
  build(map, board) {
    this.mesh = null; this.type = null;
    if (!map?.cells) return null;
    const outdoor = map.theme === 'city' || map.theme === 'forest' || map.theme === 'tavern' || !!map.roofs;
    if (!outdoor) return null;
    const { width: W, height: H } = map;
    const busy = new Set();
    for (const p of map.props || []) for (let j = 0; j < (p.h || 1); j++) for (let i = 0; i < (p.w || 1); i++) busy.add((p.y + j) * W + p.x + i);
    const pos = [], idx = [];
    const seed = String(map.seed || '').length;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const c = map.cells[y * W + x];
      if (busy.has(y * W + x)) continue;
      // На дорогах частіше, на траві — лише біля доріг
      let chance = 0;
      if (c === T.PATH) chance = 0.07;
      else if (c === T.GRASS && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => map.cells[(y + dy) * W + x + dx] === T.PATH)) chance = 0.03;
      if (!chance || hash(x, y, 31 + seed) > chance) continue;
      const cx = x - W / 2 + 0.2 + hash(x, y, 32) * 0.6, cz = y - H / 2 + 0.2 + hash(x, y, 33) * 0.6;
      const h0 = board.heightAt ? board.heightAt(cx, cz) : 0;
      // Не на схилі: вода стікає
      if (board.hasElev && Math.max(...[[0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].map(([a, b]) => Math.abs(board.heightAt(cx + a, cz + b) - h0))) > 0.04) continue;
      // Пляма з кількох кіл (одна калюжа = 1–3 злиті еліпси)
      const parts = 1 + Math.floor(hash(x, y, 34) * 3);
      for (let k = 0; k < parts; k++) {
        const ox = (hash(x, y, 40 + k) - 0.5) * 0.45, oz = (hash(x, y, 50 + k) - 0.5) * 0.45;
        const rx = 0.16 + hash(x, y, 60 + k) * 0.22, rz = rx * (0.55 + hash(x, y, 70 + k) * 0.5), rot = hash(x, y, 80 + k) * Math.PI;
        const N = 14, base = pos.length / 3;
        pos.push(cx + ox, h0 + 0.014 + k * 0.001, cz + oz);
        for (let i = 0; i < N; i++) {
          const a = (i / N) * Math.PI * 2, w = 0.8 + hash(x + i, y + k, 90) * 0.35;
          const lx = Math.cos(a) * rx * w, lz = Math.sin(a) * rz * w;
          pos.push(cx + ox + lx * Math.cos(rot) - lz * Math.sin(rot), h0 + 0.014 + k * 0.001, cz + oz + lx * Math.sin(rot) + lz * Math.cos(rot));
        }
        for (let i = 0; i < N; i++) idx.push(base, base + 1 + ((i + 1) % N), base + 1 + i);
      }
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.MeshPhongMaterial({ color: 0x3c4650, specular: 0xbfd4e6, shininess: 120, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
    this.mesh.userData.kind = 'puddles';
    return this.mesh;
  }

  // Погода: розмір і вигляд калюж (масштаб кожної плями — через scale усього меша не вийде, тож міняємо прозорість і колір)
  setWeather(wx) {
    if (!this.mesh) return;
    const key = `${wx.type}|${Math.round((wx.power ?? 50) / 25)}`;
    if (key === this.type) return;
    this.type = key;
    const m = this.mesh.material, p = (wx.power ?? 50) / 100;
    this.mesh.visible = true;
    if (wx.type === 'snow') { m.color.setHex(0xcfe0ea); m.specular.setHex(0xffffff); m.opacity = 0.85; m.shininess = 160; }
    else if (wx.type === 'rain' || wx.type === 'storm') { m.color.setHex(0x28323b); m.specular.setHex(0x9fb2c2); m.opacity = 0.8 + 0.15 * p; m.shininess = 110; }
    else if (wx.type === 'clear') { m.color.setHex(0x3a4651); m.specular.setHex(0x6f8090); m.opacity = 0.72; m.shininess = 70; } // у ясну погоду відбивають небо, трохи світліші
    else { m.color.setHex(0x36424d); m.specular.setHex(0x7a8c9c); m.opacity = 0.75; m.shininess = 80; }
  }
}
