// Дим із коминів: м'які клубки піднімаються, ростуть, тануть і відносяться вітром.
// Точки беремо з roofs.userData.smoke ([x, y, z, номер будинку]); коли дах будинку сховано — диму теж нема
import * as THREE from 'three';

const PER = 9; // клубків на комин
let TEX = null;
function puffTexture() {
  if (TEX) return TEX;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  TEX = new THREE.CanvasTexture(c);
  return TEX;
}

export class Smoke {
  constructor() {
    this.points = null;
    this.src = [];
    this.t = 0;
  }
  build(roofs, parent) {
    this.dispose();
    const src = roofs?.userData.smoke || [];
    this.src = src;
    this.roofs = roofs;
    if (!src.length) return;
    const n = src.length * PER;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('size', new THREE.BufferAttribute(new Float32Array(n), 1));
    geo.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(n), 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: puffTexture() }, color: { value: new THREE.Color(0xb9b6b0) }, scale: { value: 300 } },
      vertexShader: `attribute float size; attribute float alpha; varying float vA; uniform float scale;
        void main() { vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 color; varying float vA;
        void main() { vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(color, t.a * vA); if (gl_FragColor.a < 0.01) discard; }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    parent.add(this.points);
  }
  // wx — погода (вітер сильніший у бурю, дим світліший удень і темніший уночі)
  update(dt, wx, viewH = 900) {
    if (!this.points) return;
    this.t += dt;
    const pos = this.points.geometry.attributes.position, size = this.points.geometry.attributes.size, al = this.points.geometry.attributes.alpha;
    const list = this.roofs?.userData.list || [];
    const wind = wx?.type === 'storm' ? 1.6 : wx?.type === 'rain' || wx?.type === 'snow' ? 0.8 : 0.35;
    this.points.material.uniforms.scale.value = viewH * 1.15; // розмір клубка — у клітинках світу
    for (let s = 0; s < this.src.length; s++) {
      const [x, y, z, bi] = this.src[s], on = list[bi]?.visible !== false;
      for (let k = 0; k < PER; k++) {
        const i = s * PER + k;
        // Вік клубка 0…1, зі зсувом для кожного — потік без «хвиль»
        const life = 5 + (s % 3);
        const a = ((this.t / life + k / PER + s * 0.137) % 1 + 1) % 1;
        const up = a * 2.2, drift = a * a * wind * 1.6;
        pos.setXYZ(i, x + drift + Math.sin(this.t * 0.7 + k + s) * 0.08 * a, y + up, z + drift * 0.45 + Math.cos(this.t * 0.6 + k * 1.7) * 0.08 * a);
        size.setX(i, 0.3 + a * 1.1);
        al.setX(i, on ? Math.min(1, a * 6) * (1 - a) * 0.75 : 0);
      }
    }
    pos.needsUpdate = size.needsUpdate = al.needsUpdate = true;
  }
  dispose() {
    if (!this.points) return;
    this.points.parent?.remove(this.points);
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.points = null;
  }
}
