// Автомузика: генеративна музика наживо через Web Audio API — без файлів і без чужих авторських прав.
// Кожна локація (тема/стиль карти) має свій «характер»: лад, темп, інструменти, ударні, звуки довкілля.
// Настрій: дослідження, бій, напруга, спокій. Зміна сцени — плавний перехід (кросфейд).

const SCALES = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  hijaz: [0, 1, 4, 5, 7, 8, 10],
};

// root — MIDI-нота тоніки; prog — ступені ладу для акордів по тактах; c* — варіант для бою
export const FLAVORS = {
  tavern: { name: '🍺 Таверна', root: 50, mode: 'mixolydian', tempo: 100, steps: 12, prog: [0, 6, 3, 0], lead: 'pluck', leadOct: 24, arp: 'harp', arpEvery: 3, pad: 'pad', padVel: 0.45, bass: 'pluck', kit: 'tavern', amb: ['crowd', 'fire'], wet: 0.18, cmode: 'dorian', ctempo: 148 },
  forest: { name: '🌲 Ліс', root: 55, mode: 'dorian', tempo: 76, prog: [0, 3, 6, 4], lead: 'flute', leadOct: 12, arp: 'harp', arpEvery: 4, pad: 'pad', amb: ['wind', 'birds'], wet: 0.32, cmode: 'aeolian', ctempo: 138 },
  dungeon: { name: '🏰 Підземелля', root: 50, mode: 'aeolian', tempo: 60, prog: [0, 5, 3, 4], lead: 'bell', leadOct: 12, leadProb: 0.45, pad: 'pad', drone: true, kit: 'distant', amb: ['drips', 'wind'], wet: 0.45, cmode: 'aeolian', ctempo: 132 },
  cave: { name: '🕳️ Печера', root: 45, mode: 'phrygian', tempo: 54, prog: [0, 1, 0, 6], lead: 'bell', leadOct: 24, leadProb: 0.35, pad: 'pad', drone: true, amb: ['drips'], wet: 0.6, cmode: 'phrygian', ctempo: 126 },
  frozen: { name: '❄️ Крига', root: 52, mode: 'lydian', tempo: 66, prog: [0, 1, 4, 1], lead: 'bell', leadOct: 24, arp: 'bell', arpEvery: 4, pad: 'choir', amb: ['wind'], wet: 0.55, cmode: 'aeolian', ctempo: 136 },
  infernal: { name: '🔥 Пекло', root: 47, mode: 'hijaz', tempo: 84, prog: [0, 1, 0, 6], lead: 'brass', leadOct: 12, leadProb: 0.55, pad: 'choir', drone: true, kit: 'infernal', amb: ['fire'], wet: 0.35, cmode: 'hijaz', ctempo: 150 },
  swamp: { name: '🐸 Болото', root: 48, mode: 'dorian', tempo: 68, prog: [0, 6, 3, 0], lead: 'pluck', leadOct: 12, leadProb: 0.5, pad: 'pad', drone: true, amb: ['frogs', 'insects'], wet: 0.35, cmode: 'aeolian', ctempo: 130 },
  desert: { name: '🏜️ Пустеля', root: 50, mode: 'hijaz', tempo: 92, prog: [0, 1, 0, 6], lead: 'oud', leadOct: 12, drone: true, kit: 'desert', amb: ['wind'], wet: 0.25, cmode: 'hijaz', ctempo: 144 },
  gothic: { name: '🦇 Готика', root: 50, mode: 'harmonic', tempo: 64, prog: [0, 5, 3, 4], lead: 'bell', leadOct: 12, pad: 'organ', padVel: 0.7, amb: ['wind'], wet: 0.5, cmode: 'harmonic', ctempo: 138 },
  elven: { name: '🌿 Ельфійський', root: 57, mode: 'lydian', tempo: 72, prog: [0, 1, 4, 0], lead: 'flute', leadOct: 12, arp: 'harp', arpEvery: 2, pad: 'choir', amb: ['birds'], wet: 0.45, cmode: 'dorian', ctempo: 132 },
  cartoon: { name: '🎈 Мультяшний', root: 60, mode: 'ionian', tempo: 116, prog: [0, 4, 5, 3], lead: 'pluck', leadOct: 12, arp: 'bell', arpEvery: 4, bass: 'pluck', kit: 'bouncy', amb: [], wet: 0.15, cmode: 'mixolydian', ctempo: 150 },
};

export const MOODS = {
  auto: 'Авто (бій — коли кинуто ініціативу)',
  explore: '🧭 Дослідження',
  combat: '⚔️ Бій',
  tense: '😨 Напруга',
  calm: '🔥 Спокій / відпочинок',
};
const MOOD_LABEL = { explore: 'дослідження', combat: 'бій', tense: 'напруга', calm: 'спокій' };

// Ударні: рядок на такт, «x» — удар
const KITS = {
  battle: { kick: 'x.......x.x.....', taiko: 'x.....x.....x...', snare: '....x.......x...', hat: '..x...x...x...x.', fill: true },
  tavern: { dum: 'x.....x.....', tek: '...x.....x.x', shaker: 'x.xx.xx.xx.x' },
  desert: { dum: 'x.....x...x.....', tek: '...x.x.....x..x.', shaker: 'x.x.x.x.x.x.x.x.' },
  bouncy: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  infernal: { taiko: 'x.....x.x.......', tom: '............x.x.' },
  distant: { taiko: 'x...............', every: 4 },
  heart: { kick: 'x..x............' },
};

function buildPreset(flavor, mood) {
  const F = FLAVORS[flavor] || FLAVORS.dungeon;
  const P = { ...F, flavor, mood, steps: F.steps || 16, leadProb: F.leadProb ?? 0.75, padVel: F.padVel ?? 0.6 };
  if (mood === 'combat') {
    const modal = ['hijaz', 'phrygian'].includes(F.cmode);
    Object.assign(P, {
      mode: F.cmode, tempo: F.ctempo, steps: 16, prog: modal ? [0, 1, 0, 6] : [0, 5, 6, 4],
      kit: 'battle', ostinato: true, stabs: true, drone: false, pad: F.pad === 'choir' ? 'choir' : 'pad', padVel: 0.35,
      arp: null, bass: null, leadProb: 0.6, lead: ['bell', 'flute'].includes(F.lead) ? 'brass' : F.lead,
      amb: (F.amb || []).filter((a) => a === 'fire' || a === 'wind'), wet: Math.min(F.wet, 0.3),
    });
  } else if (mood === 'tense') {
    Object.assign(P, {
      mode: 'phrygian', tempo: 58, steps: 16, prog: [0, 1, 0, 1], kit: 'heart', drone: true, pad: 'pad', padVel: 0.35,
      lead: 'bell', leadOct: 24, leadProb: 0.3, arp: null, bass: null, wet: 0.55,
    });
  } else if (mood === 'calm') {
    Object.assign(P, {
      tempo: Math.round(F.tempo * 0.8), kit: null, leadProb: 0.55,
      amb: [...new Set([...(F.amb || []).filter((a) => a !== 'crowd'), 'fire'])],
    });
  }
  P.label = `${F.name} · ${MOOD_LABEL[mood] || mood}`;
  return P;
}

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  constructor() {
    this.ctx = null;
    this.on = false;
    this.volume = 0.5;
    this.session = null;
    this.key = '';
    this.want = { flavor: 'dungeon', mood: 'explore' };
  }

  get label() { return this.session?.P.label || buildPreset(this.want.flavor, this.want.mood).label; }

  ensure() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.volume * this.volume * 2;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    comp.connect(this.master);
    this.master.connect(ctx.destination);
    this.bus = ctx.createGain();
    this.bus.connect(comp);
    // Реверберація з синтезованим «залом»
    this.reverb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 3.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    this.reverb.buffer = ir;
    this.reverb.connect(comp);
    // Шум для ударних і довкілля
    const nlen = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, nlen, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;
    return true;
  }

  setEnabled(on) {
    this.on = on;
    if (on) {
      if (!this.ensure()) return false;
      this.ctx.resume();
      this.apply();
    } else if (this.session) {
      this.session.stop(1.2);
      this.session = null;
      this.key = '';
    }
    return true;
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v * v * 2, this.ctx.currentTime, 0.1);
  }

  setScene(flavor, mood) {
    this.want = { flavor, mood };
    if (this.on) this.apply();
  }

  apply() {
    const key = `${this.want.flavor}|${this.want.mood}`;
    if (key === this.key && this.session) return;
    this.key = key;
    const old = this.session;
    const toCombat = this.want.mood === 'combat';
    this.session = new Session(this, buildPreset(this.want.flavor, this.want.mood), toCombat ? 0.8 : 3);
    if (old) old.stop(toCombat ? 1 : 3);
  }
}

class Session {
  constructor(m, P, fadeIn) {
    this.m = m; this.P = P; this.ctx = m.ctx;
    const ctx = this.ctx, now = ctx.currentTime;
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0.0001, now);
    this.out.gain.exponentialRampToValueAtTime(1, now + fadeIn);
    this.out.connect(m.bus);
    const wet = ctx.createGain();
    wet.gain.value = P.wet;
    this.out.connect(wet);
    wet.connect(m.reverb);
    this.wetNode = wet;
    this.loops = [];
    this.step = 0;
    this.next = now + 0.08;
    this.A = null; this.B = null;
    this.rng = Math.random;
    for (const a of P.amb || []) this.startLoop(a);
    if (P.mood === 'combat') this.sting(this.next);
    this.timer = setInterval(() => this.tick(), 60);
    this.tick();
  }

  stop(fade) {
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(Math.max(this.out.gain.value, 0.0001), t);
    this.out.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    setTimeout(() => {
      clearInterval(this.timer);
      for (const s of this.loops) try { s.stop(); } catch { /* вже зупинено */ }
      this.out.disconnect();
      this.wetNode.disconnect();
    }, fade * 1000 + 300);
    this.stopped = true;
  }

  tick() {
    if (this.stopped && this.ctx.currentTime > this.next + 0.5) return;
    const spb = 60 / this.P.tempo / (this.P.steps / 4);
    const ahead = document.hidden ? 1.6 : 0.3; // фонова вкладка будить таймер рідко — плануємо далі наперед
    while (this.next < this.ctx.currentTime + ahead) {
      this.play(this.step, this.next, spb);
      this.step++;
      this.next += spb;
    }
  }

  // ---- Музична теорія ----
  deg(d, oct = 0) {
    const sc = SCALES[this.P.mode] || SCALES.aeolian;
    const o = Math.floor(d / 7), i = ((d % 7) + 7) % 7;
    return this.P.root + oct + sc[i] + 12 * o;
  }
  chord(d, oct = 0) { return [d, d + 2, d + 4].map((x) => this.deg(x, oct)); }
  pick(a) { return a[Math.floor(this.rng() * a.length)]; }

  motif() {
    const S = this.P.steps;
    const R = S === 12
      ? [[0, 3, 6, 9], [0, 2, 3, 6, 8, 9], [0, 6, 9], [0, 3, 4, 5, 6, 9], [0, 1, 2, 3, 6, 9]]
      : [[0, 4, 8, 12], [0, 6, 8, 12, 14], [0, 3, 4, 8, 10, 12], [0, 8, 12], [0, 4, 6, 8, 12], [0, 2, 4, 8, 12, 14], [0, 4, 8, 10, 11, 12]];
    const on = this.pick(R);
    let d = this.pick([0, 2, 4]);
    return on.map((s, i) => {
      const len = (on[i + 1] ?? S) - s;
      const n = { s, d, len: Math.max(1, len * 0.92), v: 0.55 + (s % 4 === 0 ? 0.25 : 0) + this.rng() * 0.15 };
      d = Math.max(-3, Math.min(7, d + this.pick([-2, -1, -1, 1, 1, 2, 0, 3, -3])));
      return n;
    });
  }

  play(step, t, spb) {
    const P = this.P, S = P.steps, bar = Math.floor(step / S), s = step % S, barDur = spb * S;
    const deg = P.prog[bar % P.prog.length];
    const cyc = bar % 4;
    if (s === 0) {
      if (bar % 8 === 0 && (!this.A || this.rng() < 0.6)) { this.A = this.motif(); this.B = this.motif(); }
      this.cur = cyc === 2 ? this.B : this.A;
      this.leadOn = this.rng() < P.leadProb;
      if (P.pad) for (const n of this.chord(deg)) this.inst(P.pad, t, n, barDur * 1.05, P.padVel);
      if (P.drone && bar % 2 === 0) {
        this.inst('pad', t, P.root - 12, barDur * 2.1, 0.8);
        this.inst('pad', t, P.root - 5, barDur * 2.1, 0.45);
      }
      if (P.bass) {
        this.inst(P.bass, t, this.deg(deg, -12), barDur * 0.45, 0.8);
        this.inst(P.bass, t + barDur / 2, this.deg(deg + (bar % 2 ? 4 : 0), -12), barDur * 0.45, 0.6);
      }
      if (P.stabs && bar % 2 === 0) for (const n of this.chord(deg, 12)) this.inst('brass', t, n, spb * 3, 0.55);
    }
    if (P.ostinato && s % 2 === 0) {
      const n = this.deg(deg, -12) + [0, 0, 7, 0, 12, 0, 7, 0][(s / 2) % 8];
      this.inst('strings', t, n, spb * 1.6, s % 4 === 0 ? 0.9 : 0.6);
    }
    if (this.leadOn && this.cur) {
      const last = this.cur[this.cur.length - 1];
      for (const n of this.cur) {
        if (n.s !== s) continue;
        const d = cyc === 3 && n === last ? 0 : n.d;
        this.inst(P.lead, t, this.deg(deg + d, P.leadOct), n.len * spb, n.v);
      }
    }
    if (P.arp && s % P.arpEvery === 0) {
      const ch = this.chord(deg, 12), notes = [ch[0], ch[1], ch[2], ch[0] + 12];
      const i = (s / P.arpEvery) % 4;
      this.inst(P.arp, t, notes[bar % 2 ? 3 - i : i], spb * P.arpEvery * 1.5, 0.45);
    }
    const kit = P.kit && KITS[P.kit];
    if (kit && bar % (kit.every || 1) === 0) {
      const fill = kit.fill && cyc === 3 && s >= 12;
      for (const [name, pat] of Object.entries(kit)) {
        if (typeof pat !== 'string' || pat[s] !== 'x') continue;
        if (fill && name !== 'kick') continue;
        this.drum(name, t, 0.85 + this.rng() * 0.15);
      }
      if (fill) this.drum('tom', t, 0.6 + (s - 12) * 0.12, 1 - (s - 12) * 0.08);
    }
    for (const a of P.amb || []) this.ambEvent(a, t);
  }

  // Вступний удар на початку бою
  sting(t) {
    this.drum('taiko', t, 1);
    this.drum('kick', t, 1);
    for (const n of this.chord(0, 0)) this.inst('brass', t, n, 1.2, 0.8);
  }

  // ---- Інструменти ----
  osc(type, f, t, end, dest, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = f; o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(end);
    return o;
  }
  gainEnv(t, a, peak, hold, rel, dest = this.out) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
    g.connect(dest);
    return g;
  }
  decayEnv(t, peak, decay, dest = this.out) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    g.connect(dest);
    return g;
  }
  lp(f, q = 0.7, dest) {
    const b = this.ctx.createBiquadFilter();
    b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q;
    b.connect(dest);
    return b;
  }

  inst(name, t, midi, dur, vel = 0.7) {
    const ctx = this.ctx, f = mtof(midi);
    switch (name) {
      case 'pad': {
        const a = Math.min(1.5, dur * 0.3), rel = 1.4;
        const g = this.gainEnv(t, a, 0.05 * vel, Math.max(0, dur - a), rel);
        const flt = this.lp(Math.min(1400, f * 5), 0.5, g);
        const end = t + dur + rel + 0.1;
        this.osc('sawtooth', f, t, end, flt, -7);
        this.osc('sawtooth', f, t, end, flt, 7);
        this.osc('sine', f / 2, t, end, g);
        break;
      }
      case 'organ': {
        const g = this.gainEnv(t, 0.06, 0.035 * vel, Math.max(0, dur - 0.06), 0.4);
        [1, 2, 3, 4].forEach((h, i) => {
          const hg = ctx.createGain(); hg.gain.value = [1, 0.6, 0.35, 0.2][i]; hg.connect(g);
          this.osc('sine', f * h, t, t + dur + 0.5, hg);
        });
        break;
      }
      case 'choir': {
        const a = Math.min(0.9, dur * 0.4);
        const g = this.gainEnv(t, a, 0.09 * vel, Math.max(0, dur - a), 1.2);
        const end = t + dur + 1.3;
        for (const [fr, q, k] of [[700, 7, 1], [1150, 8, 0.7], [2600, 9, 0.3]]) {
          const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fr; b.Q.value = q;
          const bg = ctx.createGain(); bg.gain.value = k * 2.2; b.connect(bg); bg.connect(g);
          const o = this.osc('sawtooth', f, t, end, b, (this.rng() - 0.5) * 12);
          const lfo = ctx.createOscillator(), lg = ctx.createGain();
          lfo.frequency.value = 4.5 + this.rng(); lg.gain.value = 6; lfo.connect(lg); lg.connect(o.detune);
          lfo.start(t); lfo.stop(end);
        }
        break;
      }
      case 'pluck':
      case 'oud':
      case 'harp': {
        const decay = name === 'harp' ? 2.4 : name === 'oud' ? 1.1 : Math.min(1.6, dur * 2 + 0.4);
        const g = this.decayEnv(t, (name === 'harp' ? 0.13 : 0.2) * vel, decay);
        const flt = ctx.createBiquadFilter();
        flt.type = 'lowpass'; flt.Q.value = name === 'oud' ? 5 : 1;
        flt.frequency.setValueAtTime(f * (name === 'harp' ? 10 : 7), t);
        flt.frequency.exponentialRampToValueAtTime(f * 1.4, t + 0.35);
        flt.connect(g);
        this.osc(name === 'harp' ? 'triangle' : 'sawtooth', f, t, t + decay, flt);
        this.osc('triangle', f * 2, t, t + decay * 0.5, flt, 4);
        break;
      }
      case 'flute': {
        const g = this.gainEnv(t, 0.08, 0.13 * vel, Math.max(0, dur - 0.1), 0.2);
        const end = t + dur + 0.3;
        const o = this.osc('sine', f, t, end, g);
        this.osc('triangle', f, t, end, this.lp(f * 3, 0.5, g));
        const lfo = ctx.createOscillator(), lg = ctx.createGain();
        lfo.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.007, t + 0.3);
        lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(end);
        const n = this.noiseSrc(t, end), b = ctx.createBiquadFilter();
        b.type = 'bandpass'; b.frequency.value = f * 2; b.Q.value = 2;
        const ng = ctx.createGain(); ng.gain.value = 0.15; n.connect(b); b.connect(ng); ng.connect(g);
        break;
      }
      case 'bell': {
        [[1, 1, 3], [2.76, 0.45, 1.6], [5.4, 0.22, 0.9], [8.9, 0.1, 0.5]].forEach(([h, k, dec]) => {
          const g = this.decayEnv(t, 0.07 * vel * k, dec);
          this.osc('sine', f * h, t, t + dec, g);
        });
        break;
      }
      case 'strings': {
        const g = this.gainEnv(t, 0.01, 0.12 * vel, Math.max(0, dur * 0.4), 0.12);
        this.osc('sawtooth', f, t, t + dur + 0.2, this.lp(f * 4, 1, g));
        break;
      }
      case 'brass': {
        const g = this.gainEnv(t, 0.04, 0.09 * vel, Math.max(0, dur - 0.05), 0.25);
        const flt = ctx.createBiquadFilter();
        flt.type = 'lowpass'; flt.Q.value = 2;
        flt.frequency.setValueAtTime(f, t);
        flt.frequency.exponentialRampToValueAtTime(f * 6, t + 0.08);
        flt.frequency.exponentialRampToValueAtTime(f * 3, t + 0.4);
        flt.connect(g);
        this.osc('sawtooth', f, t, t + dur + 0.3, flt, -5);
        this.osc('sawtooth', f, t, t + dur + 0.3, flt, 5);
        break;
      }
    }
  }

  noiseSrc(t, end) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.m.noise; n.loop = true;
    n.start(t, Math.random() * 1.5); n.stop(end);
    return n;
  }
  noiseHit(t, type, freq, q, peak, decay) {
    const g = this.decayEnv(t, peak, decay);
    const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = q;
    b.connect(g);
    this.noiseSrc(t, t + decay + 0.05).connect(b);
  }
  sweep(t, f0, f1, sweepT, peak, decay, type = 'sine') {
    const g = this.decayEnv(t, peak, decay);
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + sweepT);
    o.connect(g); o.start(t); o.stop(t + decay + 0.05);
  }

  drum(name, t, vel = 1, pitch = 1) {
    switch (name) {
      case 'kick': this.sweep(t, 150, 45, 0.15, 0.9 * vel, 0.4); break;
      case 'taiko': this.sweep(t, 95, 52, 0.3, 0.85 * vel, 0.9); this.noiseHit(t, 'lowpass', 600, 1, 0.3 * vel, 0.12); break;
      case 'tom': this.sweep(t, 190 * pitch, 115 * pitch, 0.2, 0.55 * vel, 0.4); break;
      case 'snare': this.noiseHit(t, 'highpass', 1500, 0.7, 0.35 * vel, 0.18); this.sweep(t, 200, 160, 0.1, 0.2 * vel, 0.12, 'triangle'); break;
      case 'hat': this.noiseHit(t, 'highpass', 7000, 0.7, 0.12 * vel, 0.05); break;
      case 'shaker': this.noiseHit(t, 'bandpass', 5500, 1.5, 0.08 * vel, 0.07); break;
      case 'dum': this.sweep(t, 110, 78, 0.25, 0.6 * vel, 0.35); this.noiseHit(t, 'lowpass', 400, 1, 0.15 * vel, 0.08); break;
      case 'tek': this.noiseHit(t, 'bandpass', 2600, 2, 0.28 * vel, 0.06); this.sweep(t, 420, 380, 0.05, 0.12 * vel, 0.06); break;
    }
  }

  // ---- Звуки довкілля ----
  startLoop(a) {
    const ctx = this.ctx, t = ctx.currentTime;
    const mk = (freq, q, gain, lfoRate, lfoDepth, type = 'bandpass') => {
      const n = ctx.createBufferSource(); n.buffer = this.m.noise; n.loop = true;
      const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain;
      n.connect(b); b.connect(g); g.connect(this.out);
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = lfoRate; lg.gain.value = lfoDepth; lfo.connect(lg); lg.connect(b.frequency);
      n.start(t); lfo.start(t);
      this.loops.push(n, lfo);
    };
    if (a === 'wind') mk(420, 0.8, 0.05, 0.07, 260);
    if (a === 'crowd') { mk(380, 1.2, 0.035, 0.3, 120); mk(900, 2, 0.012, 0.5, 200); }
    if (a === 'insects') mk(4800, 9, 0.02, 6, 300);
    if (a === 'fire') mk(300, 0.6, 0.02, 0.2, 80, 'lowpass');
  }

  ambEvent(a, t) {
    const r = this.rng();
    if (a === 'drips' && r < 0.035) this.sweep(t, 1400 + this.rng() * 1200, 900, 0.07, 0.05, 0.25);
    else if (a === 'fire' && r < 0.3) this.noiseHit(t + this.rng() * 0.05, 'highpass', 2500, 0.7, 0.02 + this.rng() * 0.05, 0.02);
    else if (a === 'birds' && r < 0.02) {
      const base = 2400 + this.rng() * 1500;
      for (let i = 0; i < 2 + Math.floor(this.rng() * 3); i++) this.sweep(t + i * 0.11, base, base * 1.35, 0.06, 0.035, 0.09);
    } else if (a === 'crowd' && r < 0.015) this.inst('bell', t, 96 + Math.floor(this.rng() * 6), 0.2, 0.25);
    else if (a === 'frogs' && r < 0.025) {
      const f = 110 + this.rng() * 50;
      for (let i = 0; i < 3; i++) this.sweep(t + i * 0.09, f, f * 0.8, 0.05, 0.12, 0.07, 'triangle');
    }
  }
}
