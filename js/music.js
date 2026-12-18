// Автомузика: власні теми для кожної локації, зіграні наживо через Web Audio API — без файлів і без чужих авторських прав.
// Кожна локація має свою партитуру (мелодія, гармонія по тактах, форма A–A'–B–A''), свої інструменти, ритм і звуки довкілля.
// Настрій: дослідження, бій, напруга, спокій. Бій і напруга — спільні теми в ладу й тембрах локації;
// у бою друга частина цитує мотив локації. Зміна сцени — плавний перехід (кросфейд).
// Варіації (інший інструмент, підголосок терцією нижче, оздоблення, проріджування) і короткі імпровізовані
// інтерлюдії не дають темі набриднути за довгу гру.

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

// root — MIDI-нота тоніки; tempo — чверті за хвилину; meter — восьмих у такті (8 = 4/4, 6 = 6/8 або 3/4);
// lead/lead2 — головний і другий голос (з октавою); acc — супровід; kit — ударні; amb — довкілля;
// room/hall — посил на малу й велику реверберацію; trim — вирівнювання гучності в дБ (дослідження, спокій); c* — для бою
export const FLAVORS = {
  tavern: { name: '🍺 Таверна', root: 50, mode: 'mixolydian', tempo: 150, meter: 6, lead: 'lute', leadOct: 12, lead2: 'flute', lead2Oct: 12, acc: ['bass', 'jig'], bassInst: 'kbass', kit: 'tavern', amb: ['crowd', 'fire'], room: 0.3, hall: 0.06, trim: [0, -2.5], cmode: 'dorian', ctempo: 148 },
  forest: { name: '🌲 Ліс', root: 55, mode: 'dorian', tempo: 84, meter: 8, lead: 'flute', leadOct: 12, lead2: 'harp', lead2Oct: 12, acc: ['pad', 'arp', 'bass'], arpInst: 'harp', arpEvery: 1, bassInst: 'kbass', bassSoft: true, pad: 'pad', padVel: 0.5, amb: ['wind', 'birds'], room: 0.1, hall: 0.3, trim: [0, 5.5], cmode: 'aeolian', ctempo: 138 },
  dungeon: { name: '🏰 Підземелля', root: 50, mode: 'aeolian', tempo: 66, meter: 8, lead: 'cello', leadOct: 0, lead2: 'bell', lead2Oct: 12, acc: ['drone', 'pad'], pad: 'pad', padVel: 0.55, kit: 'distant', amb: ['drips', 'wind'], room: 0.05, hall: 0.45, trim: [0, 5.5], cmode: 'aeolian', ctempo: 132 },
  cave: { name: '🕳️ Печера', root: 45, mode: 'phrygian', tempo: 56, meter: 8, lead: 'marimba', leadOct: 12, lead2: 'bell', lead2Oct: 24, acc: ['drone', 'pad'], pad: 'choir', padVel: 0.45, amb: ['drips'], room: 0.05, hall: 0.6, trim: [5, 6.5], cmode: 'phrygian', ctempo: 126 },
  frozen: { name: '❄️ Крига', root: 52, mode: 'lydian', tempo: 72, meter: 6, lead: 'celesta', leadOct: 12, lead2: 'flute', lead2Oct: 12, acc: ['waltz', 'pad'], waltzInst: 'harp', pad: 'choir', padVel: 0.5, amb: ['wind'], room: 0.05, hall: 0.55, trim: [4, -2], cmode: 'aeolian', ctempo: 136 },
  infernal: { name: '🔥 Пекло', root: 47, mode: 'hijaz', tempo: 84, meter: 8, lead: 'brass', leadOct: 12, lead2: 'organ', lead2Oct: 12, acc: ['drone', 'pad', 'bass'], pad: 'choir', padVel: 0.6, bassInst: 'cello', kit: 'infernal', amb: ['fire'], room: 0.1, hall: 0.35, trim: [-3.5, 4.5], cmode: 'hijaz', ctempo: 150 },
  swamp: { name: '🐸 Болото', root: 48, mode: 'dorian', tempo: 70, meter: 8, swing: 0.18, lead: 'reed', leadOct: 12, lead2: 'lute', lead2Oct: 12, acc: ['walk', 'pad'], bassInst: 'kbass', pad: 'pad', padVel: 0.4, kit: 'swamp', amb: ['frogs', 'insects'], room: 0.2, hall: 0.25, trim: [3, 5], cmode: 'aeolian', ctempo: 130 },
  desert: { name: '🏜️ Пустеля', root: 50, mode: 'hijaz', tempo: 92, meter: 8, lead: 'oud', leadOct: 12, lead2: 'ney', lead2Oct: 12, acc: ['drone', 'bass'], bassInst: 'kbass', kit: 'desert', amb: ['wind'], room: 0.18, hall: 0.2, trim: [3, 0], cmode: 'hijaz', ctempo: 144 },
  gothic: { name: '🦇 Готика', root: 50, mode: 'harmonic', tempo: 96, meter: 6, lead: 'harpsi', leadOct: 12, lead2: 'organ', lead2Oct: 12, acc: ['waltz', 'pad'], waltzInst: 'pizz', pad: 'organ', padVel: 0.55, kit: 'gothic', amb: ['wind'], room: 0.08, hall: 0.5, trim: [1, 2.5], cmode: 'harmonic', ctempo: 138 },
  elven: { name: '🌿 Ельфійський', root: 57, mode: 'lydian', tempo: 76, meter: 8, lead: 'flute', leadOct: 0, lead2: 'harp', lead2Oct: 0, acc: ['arp', 'pad'], arpInst: 'harp', arpEvery: 1, pad: 'choir', padVel: 0.5, amb: ['birds'], room: 0.05, hall: 0.45, trim: [0, 5], cmode: 'dorian', ctempo: 132 },
  cartoon: { name: '🎈 Мультяшний', root: 60, mode: 'ionian', tempo: 120, meter: 8, lead: 'marimba', leadOct: 0, lead2: 'reed', lead2Oct: 0, acc: ['oompah'], bassInst: 'kbass', chordInst: 'pizz', kit: 'bouncy', amb: [], room: 0.18, hall: 0.08, trim: [2, 3.5], cmode: 'mixolydian', ctempo: 150 },
};

export const MOODS = {
  auto: 'Авто (бій — коли кинуто ініціативу)',
  explore: '🧭 Дослідження',
  combat: '⚔️ Бій',
  tense: '😨 Напруга',
  calm: '🔥 Спокій / відпочинок',
};
const MOOD_LABEL = { explore: 'дослідження', combat: 'бій', tense: 'напруга', calm: 'спокій' };

// ---- Партитури ----
// Мелодія: такти через «|», нота — ступінь ладу від тоніки (0 — тоніка, 7 — октава вище, -1 — ступінь нижче),
// «#»/«b» — підвищити/знизити на півтон, «/n» — тривалість у восьмих (без неї — одна восьма), «r» — пауза.
// Гармонія: акорд на такт (ступінь ладу; «,» — два акорди в такті), M — мажорний, m — мінорний, p — квінта без терції.
const THEMES = {
  // Ре міксолідійський, джига 6/8: лютня веде, флейта-рекордер відповідає; бас і перебір лютні, бойран
  tavern: {
    A: { ch: '0 0 6 6 0 3 6 0', m: '4 2 0 2 4 7 | 9/2 7 4/2 2 | 6 4 6 8 7 6 | 8/2 6 4/3 | 4 2 0 2 4 7 | 8 7 5 7/2 5 | 6 8 6 4/2 6 | 7/2 4 7/3' },
    B: { ch: '3 3 0 0 1 1 6 0', m: '10/2 8 7/2 5 | 3 5 7 10/3 | 9/2 7 4/2 7 | 9 10 9 7/3 | 8/2 7 8 9 10 | 11/3 8/3 | 6 8 10 9 8 6 | 7/2 9 7/3' },
  },
  // Соль дорійський: пасторальна флейта над перебором арфи, світла шоста ступінь (мі) — «лісове» забарвлення
  forest: {
    A: { ch: '0 3 0 3 2 6 3 0', m: '4/3 5 4/2 2/2 | 3/2 5/2 4/4 | 4/3 5 7/2 6 5 | 5 4 3/2 1/4 | 2/3 4 7/2 6/2 | 6/3 7 8/2 6/2 | 5/2 7/2 6 5 3/2 | 4/2 0/6' },
    B: { ch: '2 6 3 0 2 6 3 4', m: '9/4 8 7 6/2 | 8/3 7 6/4 | 10/2 9 8 7/4 | 4/3 5 7/4 | 9/2 11/2 10/2 9/2 | 8/3 10 8/2 6/2 | 7/2 5 7 10/4 | 8/4 r/4' },
  },
  // Ре мінор: повільна віолончель у низькому регістрі, гармонічна домінанта (ля мажор); у B — дзвін над склепінням
  dungeon: {
    A: { ch: '0 0 5 5 3 3 4M 4M', m: '0/4 2/2 1/2 | 4/6 3 2 | 2/4 1/2 0/2 | -2/6 r/2 | 3/4 5/2 4/2 | 3/3 2 1/4 | 1/4 -1#/4 | -3/8' },
    B: { ch: '5 3 0 4M 5 3 6 4M', m: '9/3 8 7/4 | 10/3 9 8/4 | 7/2 9/2 11/4 | 8/4 6#/4 | 9/3 8 7/2 5/2 | 3/2 5/2 7/4 | 6/2 8/2 9/2 8/2 | 8/4 r/4' },
    leadB: 'lead2',
  },
  // Ля фригійський: рідкі краплі маримби, напівтон ля–сі-бемоль, багато тиші й відлуння
  cave: {
    A: { ch: '0 1 0 1 5 1 6 0', m: '7/2 r/2 8/2 7/2 | r/4 5/4 | 4/3 r 2/2 r/2 | 1/6 r/2 | 5/2 r/2 7/2 9/2 | 8/6 r/2 | 6/2 4/2 3/2 1/2 | 0/8' },
    B: { ch: '5 5 1 1 6 6 1 0', m: '2/2 3 2 0/4 | r/2 5/2 4/4 | 3/2 1/2 r/4 | 1/2 0/2 -1/4 | -1/2 1/2 3/4 | 4/2 3/2 1/4 | 1/4 2/4 | 0/8' },
  },
  // Мі лідійський, повільний вальс 3/4: челеста й хор, підвищена четверта (ля-дієз) — «крижаний блиск»
  frozen: {
    A: { ch: '0 1 0 1 5 2 1 4', m: '4/2 6 7 9/2 | 8/3 7 5/2 | 4/2 6 7 11/2 | 10/4 r/2 | 9/2 8 7 5/2 | 6/2 4/2 2/2 | 3/3 5 8/2 | 6/6' },
    B: { ch: '5 2 1 4 5 2 1 0', m: '12/3 11 9/2 | 11/4 9/2 | 10/2 8/2 5/2 | 6/4 r/2 | 9 11 12/2 11/2 | 13/3 11 9/2 | 10/3 9 8/2 | 7/6' },
  },
  // Сі хіджаз: важкі мідні над квінтовими акордами хору, тайко; збільшена секунда до–ре-дієз
  infernal: {
    A: { ch: '0p 0p 1p 1p 0p 0p 6p 1p', m: '0/2 1/2 2/2 1/2 | 0/6 r/2 | 1/2 2/2 3/2 4/2 | 5/4 4/4 | 7/2 6/2 5/2 4/2 | 5/2 4 2 1/4 | 6/3 5 4/4 | 1/4 0/4' },
    B: { ch: '3p 3p 1p 1p 5p 5p 1p 0p', m: '10/4 9/2 8/2 | 9/2 8/2 7/4 | 8/3 9 10/4 | 11/4 10 9 8/2 | 12/3 11 10/4 | 11/2 10/2 9/4 | 8/2 9/2 8/2 7/2 | 7/8' },
  },
  // До дорійський, ліниве свінгове блюзове коло: кларнет-очерет над «крокуючим» басом
  swamp: {
    A: { ch: '0 0 3 3 0 6 3 0', m: 'r/2 4 2 0/2 2/2 | 3 2 0/6 | 5/3 3 5/2 7/2 | 6/4 5/4 | 4/2 2 0 -1/4 | -1/2 1/2 3/4 | 5/3 4 3/4 | 0/8' },
    B: { ch: '6 6 2 2 3 3 4 4', m: '6/3 8 9/4 | 8/2 6/2 4/4 | 9/3 8 7/2 9/2 | 11/6 r/2 | 10/3 9 8 7 5/2 | 7/4 5/4 | 4/2 6/2 8/2 6/2 | 4/4 6/2 r/2' },
  },
  // Ре хіджаз: уд і най над бурдоном, ритм максум на дарбуці
  desert: {
    A: { ch: '0 0 6 6 3 3 1 0', m: '0 1 2/2 3 2 1 0 | 1/2 0/6 | 4/2 5 4 3/2 2/2 | 1/4 6/4 | 3/2 5/2 7/2 6 5 | 5/2 4 3 1/4 | 1/2 2 3 2/2 1/2 | 0/8' },
    B: { ch: '3 3 0 0 6 6 1 0', m: '10/4 9 8 7/2 | 8/2 7/2 5/4 | 7/2 9/2 11/4 | 12 11 10 9 8/4 | 6/2 8/2 10/4 | 11/2 10 9 8/4 | 8/3 9 10/2 8/2 | 7/8' },
    leadB: 'lead2',
  },
  // Ре гармонічний мінор, моторошний вальс: клавесин і орган, піцикато, литаври
  gothic: {
    A: { ch: '0 4 0 4 3 0 4 0', m: '4/2 4 5 4/2 | 6/4 4/2 | 7/2 7 8 7/2 | 6/2 4/2 1/2 | 3/2 5/2 7/2 | 9/3 8 7/2 | 6/2 8/2 6/2 | 7/6' },
    B: { ch: '5 3 1 4 5 3 4 0', m: '12/4 11/2 | 10/4 9/2 | 8/2 10/2 12/2 | 13/4 11/2 | 12/2 11 10 9/2 | 10/2 9 8 7/2 | 8/2 6/2 4/2 | 7/6' },
  },
  // Ля лідійський: флейта над арфою й хором, широкі стрибки вгору, мажор другого ступеня (сі мажор)
  elven: {
    A: { ch: '0 1 0 1 5 4 1 0', m: '4/3 3 4/2 6/2 | 8/4 7 5 3/2 | 4/3 6 7/2 9/2 | 10/6 8/2 | 9/3 8 7/2 5/2 | 6/3 4 1/4 | 3/2 5/2 8/4 | 7/8' },
    B: { ch: '5 2 1 1 5 2 4 4', m: '12/6 11 9 | 11/4 9/4 | 10/2 8/2 5/2 8/2 | 10/8 | 9/2 12/2 11/2 9/2 | 8/3 9 11/4 | 13/4 11/4 | 8/4 r/4' },
  },
  // До мажор: стрибуча маримба, «ум-па» баса й піцикато, кларнет на повторах
  cartoon: {
    A: { ch: '0 5 3 4 0 5 1 4', m: '0 2 4 7 4/2 2/2 | 5/2 4 5 7/2 r/2 | 3/2 5/2 7/2 5/2 | 4 4 6 4 1/2 r/2 | 0 2 4 7 9/2 7/2 | 8/2 7 5 4/2 r/2 | 8 9 8 7 5/2 1/2 | 4/2 6/2 7/2 r/2' },
    B: { ch: '3 3 0 0 3 3 1 4', m: '10/2 9 8 7/2 5/2 | 7/2 5/2 3/4 | 4 7 9 7 11/4 | 9/2 7/2 r/4 | 10/2 9 8 7/2 10/2 | 12/4 10/4 | 8/2 10/2 8/2 5/2 | 6/2 4/2 1/2 r/2' },
  },
};

// Бій: героїчна тема мідних над остинато струнних; лад і тембри — від локації.
// Для модальних ладів (фригійський, хіджаз) — своя гармонія без мінорної домінанти.
const COMBAT = {
  A: { ch: '0 0 5 5 3 3 4 4M', m: '0/2 r 0 2/2 4/2 | 3/3 2 1/4 | 2/2 r 2 4/2 7/2 | 5/6 4 2 | 3/2 r 3 5/2 7/2 | 7/4 5/2 3/2 | 4/2 r 4 6/2 8/2 | 8/4 6#/4' },
  B: { ch: '5 5 6 6 5 5 4 4M', m: '7/2 5 7 9/4 | 8/2 7 5 4/4 | 6/2 8 10 8/4 | 10/4 8/4 | 9/2 7 9 12/4 | 11/2 9 7 9/4 | 8/2 6/2 4/4 | 4/4 6#/4' },
  modalA: '0 0 1 1 0 0 6 1',
  modalB: '1 1 6 6 1 1 0 0',
};

// Напруга: поодинокі ноти дзвона над бурдоном і тремоло струнних, серцебиття
const TENSE = {
  A: { ch: '0 0 1 1 0 0 6 1', m: 'r/4 7/2 8/2 | 7/8 | r/4 4/2 5/2 | 4/8 | r/2 9/2 8/2 7/2 | 8/8 | r/4 4/4 | 3/4 1/4' },
  B: { ch: '5 5 1 1 3 3 1 0', m: 'r/8 | r/6 11/2 | 10/8 | r/8 | r/4 8/4 | 7/8 | r/8 | r/8' },
};

// Ударні: рядок на такт по шістнадцятих; X — акцент, x — удар, o — тихий удар
const KITS = {
  battle: { kick: 'X.......x.x.....', taiko: 'X.....x.....x...', snare: '....X.......X..o', hat: '..x...x...x...x.', fill: true },
  tavern: { bod: 'X.x.x.X.x.x.', shaker: '..o...o...o.' },
  desert: { dum: 'X.......X.......', tek: '..x...x.....x...', shaker: 'o...o...o...o.o.' },
  bouncy: { kick: 'X.......x.......', snare: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.' },
  infernal: { taiko: 'X.....x.x.......', tom: '............x.x.' },
  distant: { taiko: 'x...............', every: 2 },
  heart: { kick: 'X..x............' },
  swamp: { tek: '....o.......o.o.', shaker: '..o...o...o...o.' },
  gothic: { timp: 'X...........', every: 2 },
};

function parseMel(str, meter, where) {
  return str.split('|').map((bar, bi) => {
    let u = 0;
    const notes = [];
    for (const tok of bar.trim().split(/\s+/)) {
      const [p, l] = tok.split('/');
      const len = l ? +l : 1;
      if (p !== 'r') {
        const m = p.match(/^(-?\d+)([#b]?)$/);
        if (m) notes.push({ u, len, d: +m[1], acc: m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0 });
      }
      u += len;
    }
    if (u !== meter) console.warn(`music: ${where}, такт ${bi + 1}: ${u} восьмих замість ${meter}`);
    return notes;
  });
}
const parseCh = (str) => str.trim().split(/\s+/).map((b) => b.split(','));
function makeSection(spec, meter, where, ch) {
  const mel = parseMel(spec.m, meter, where), chords = parseCh(ch || spec.ch);
  return mel.map((notes, i) => ({ notes, ch: chords[i % chords.length] }));
}

// Найближча до center октава для мелодії
const octNear = (root, center) => 12 * Math.round((center - root) / 12);

function buildPreset(flavor, mood) {
  const F = FLAVORS[flavor] || FLAVORS.dungeon;
  const trim = F.trim || [0, 0];
  const P = { ...F, flavor, mood, padVel: F.padVel ?? 0.5, arpEvery: F.arpEvery || 2, swing: F.swing || 0, gainDb: mood === 'calm' ? trim[1] : mood === 'combat' ? -1.5 : mood === 'tense' ? 0 : trim[0] };
  const T = THEMES[flavor] || THEMES.dungeon;
  P.theme = { A: makeSection(T.A, F.meter, `${flavor} A`), B: makeSection(T.B, F.meter, `${flavor} B`), leadB: T.leadB };
  if (mood === 'combat') {
    const modal = ['hijaz', 'phrygian'].includes(F.cmode);
    Object.assign(P, {
      mode: F.cmode, tempo: F.ctempo, meter: 8, swing: 0,
      lead: 'brass', leadOct: octNear(F.root, 60), lead2: 'strings', lead2Oct: octNear(F.root, 60),
      color: ['lute', 'harp', 'flute', 'oud', 'reed', 'marimba', 'harpsi', 'celesta'].includes(F.lead) ? F.lead : null,
      colorOct: F.leadOct,
      acc: ['ostinato', 'pad', 'stabs', 'timp'], pad: F.pad === 'choir' || F.pad === 'organ' ? F.pad : 'pad', padVel: 0.4,
      kit: 'battle', amb: (F.amb || []).filter((a) => a === 'fire' || a === 'wind'),
      room: 0.12, hall: Math.min(F.hall, 0.25),
    });
    P.combat = {
      A: makeSection(COMBAT.A, 8, 'бій A', modal ? COMBAT.modalA : null),
      B: makeSection(COMBAT.B, 8, 'бій B', modal ? COMBAT.modalB : null),
    };
    // Цитата мотиву локації: перші чотири такти її теми (якщо розмір 4/4)
    if (F.meter === 8) P.combat.Q = P.theme.A.slice(0, 4);
  } else if (mood === 'tense') {
    const mode = ['hijaz', 'harmonic', 'phrygian'].includes(F.mode) ? F.mode : 'phrygian';
    Object.assign(P, {
      mode, tempo: 58, meter: 8, swing: 0,
      lead: F.lead === 'celesta' || F.lead === 'marimba' ? F.lead : 'bell', leadOct: octNear(F.root, 72),
      lead2: F.lead2 === 'harp' ? 'harp' : 'celesta', lead2Oct: octNear(F.root, 72),
      acc: ['drone', 'trem'], pad: 'pad', padVel: 0.35, kit: 'heart', room: 0.05, hall: 0.55,
    });
    P.tense = { A: makeSection(TENSE.A, 8, 'напруга A'), B: makeSection(TENSE.B, 8, 'напруга B') };
  } else if (mood === 'calm') {
    Object.assign(P, {
      tempo: Math.round(F.tempo * 0.78), kit: null,
      acc: F.meter === 6 ? ['waltz', 'pad'] : ['pad', 'arp'], arpInst: F.arpInst || 'harp', arpEvery: 2, waltzInst: F.waltzInst || 'harp',
      pad: F.pad || 'pad', padVel: 0.4,
      amb: [...new Set([...(F.amb || []).filter((a) => a !== 'crowd'), 'fire'])],
      hall: Math.max(F.hall, 0.3),
    });
  }
  P.label = `${F.name} · ${MOOD_LABEL[mood] || mood}`;
  return P;
}

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Реверберація: шум, що згасає й темнішає з часом (високі гаснуть швидше), трохи ранніх відбиттів, стерео
function makeIR(ctx, sec, pow, damp) {
  const sr = ctx.sampleRate, len = Math.floor(sr * sec), ir = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const k = Math.max(0.04, 0.85 * Math.pow(1 - t, damp));
      lp += k * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * Math.pow(1 - t, pow);
    }
    for (let r = 0; r < 7; r++) {
      const at = Math.floor(sr * (0.007 + Math.random() * 0.05));
      if (at < len) d[at] += (Math.random() < 0.5 ? -1 : 1) * (0.5 - r * 0.05);
    }
  }
  return ir;
}

// Щипкові струни (алгоритм Карплуса — Стронга): звук рахується один раз на висоту й кешується
const KS_SR = 32000;
const KS = {
  lute: { t60: 1.5, bright: 0.5, len: 1.7, pos: 0.18, gain: 0.3, body: 330 },
  harp: { t60: 3.2, bright: 0.3, len: 2.8, pos: 0.3, gain: 0.26 },
  oud: { t60: 1.2, bright: 0.7, len: 1.5, pos: 0.12, gain: 0.3, body: 260 },
  harpsi: { t60: 1.8, bright: 0.95, len: 1.9, pos: 0.08, gain: 0.2 },
  pizz: { t60: 0.4, bright: 0.35, len: 0.55, pos: 0.25, gain: 0.34 },
  kbass: { t60: 1.4, bright: 0.25, len: 1.5, pos: 0.2, gain: 0.5 },
};

export class Music {
  constructor() {
    this.ctx = null;
    this.on = false;
    this.volume = 0.5;
    this.session = null;
    this.key = '';
    this.want = { flavor: 'dungeon', mood: 'explore' };
    this.ks = new Map();
    this.waves = {};
  }

  get label() { return this.session?.P.label || buildPreset(this.want.flavor, this.want.mood).label; }

  ensure(ctxIn) {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!ctxIn && !AC) return false;
    const ctx = this.ctx = ctxIn || new AC();
    // Ланцюг: шина → зріз інфранизу → м'який компресор → лімітер → гучність
    this.master = ctx.createGain();
    this.master.gain.value = this.volume * this.volume * 1.6;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20;
    limiter.attack.value = 0.002; limiter.release.value = 0.12;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 2.5;
    comp.attack.value = 0.02; comp.release.value = 0.3;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 32; hp.Q.value = 0.7;
    const warm = ctx.createBiquadFilter();
    warm.type = 'highshelf'; warm.frequency.value = 7000; warm.gain.value = -3;
    hp.connect(warm); warm.connect(comp); comp.connect(limiter); limiter.connect(this.master);
    this.master.connect(ctx.destination);
    this.bus = ctx.createGain();
    this.bus.connect(hp);
    // Дві реверберації: мала кімната й великий зал, з передзатримкою
    const mkRev = (sec, pow, damp, pre) => {
      const conv = ctx.createConvolver();
      conv.buffer = makeIR(ctx, sec, pow, damp);
      const d = ctx.createDelay(0.2); d.delayTime.value = pre;
      const g = ctx.createGain(); g.gain.value = 0.9;
      d.connect(conv); conv.connect(g); g.connect(hp);
      return d;
    };
    this.room = mkRev(1.3, 2.2, 1.5, 0.012);
    this.hall = mkRev(4.2, 2.6, 2.2, 0.035);
    // Шум для ударних, дихання й довкілля
    const nlen = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, nlen, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;
    return true;
  }

  // Звук щипкової струни для висоти midi
  ksBuffer(kind, midi) {
    const key = kind + midi;
    let b = this.ks.get(key);
    if (b) return b;
    const S = KS[kind], sr = KS_SR, f = mtof(midi), P = sr / f;
    const t60 = S.t60 * Math.pow(220 / f, 0.3);
    const L = Math.floor(sr * Math.min(S.len, t60 * 1.2 + 0.1));
    const y = new Float32Array(L);
    const D = P - 0.5, Ni = Math.floor(D), fr = D - Ni;
    const ex = Math.min(L, Ni + 2), pk = Math.max(1, Math.round(P * S.pos));
    let lp = 0;
    const exc = new Float32Array(ex);
    for (let i = 0; i < ex; i++) { lp += S.bright * ((Math.random() * 2 - 1) - lp); exc[i] = lp; }
    for (let i = 0; i < ex; i++) y[i] = exc[i] - (i >= pk ? exc[i - pk] : 0); // місце щипка
    const g = Math.pow(10, -3 * P / (sr * t60));
    let zp = 0;
    for (let n = ex; n < L; n++) {
      const z = (1 - fr) * y[n - Ni] + fr * y[n - Ni - 1];
      y[n] = g * 0.5 * (z + zp);
      zp = z;
    }
    let peak = 0;
    for (let i = 0; i < L; i++) peak = Math.max(peak, Math.abs(y[i]));
    const fade = Math.floor(sr * 0.05);
    for (let i = 0; i < L; i++) {
      y[i] /= peak || 1;
      if (i > L - fade) y[i] *= (L - i) / fade;
    }
    b = this.ctx.createBuffer(1, L, sr);
    b.getChannelData(0).set(y);
    this.ks.set(key, b);
    return b;
  }

  wave(name) {
    if (this.waves[name]) return this.waves[name];
    const H = {
      reed: [0, 1, 0.05, 0.55, 0.04, 0.32, 0.03, 0.18, 0.02, 0.1, 0, 0.05],
      organ: [0, 1, 0.75, 0.45, 0.4, 0.12, 0.22, 0, 0.14, 0, 0.06],
    }[name];
    const re = new Float32Array(H.length), im = new Float32Array(H);
    return (this.waves[name] = this.ctx.createPeriodicWave(re, im));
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
    if (this.master) this.master.gain.setTargetAtTime(v * v * 1.6, this.ctx.currentTime, 0.1);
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
    this.session = new Session(this, buildPreset(this.want.flavor, this.want.mood), toCombat ? 0.6 : 3);
    if (old) old.stop(toCombat ? 1 : 3.5);
  }
}

// Перевірка без звуку: відрендерити сцену в OfflineAudioContext і повернути рівні (для тестової сторінки)
export async function renderOffline(flavor, mood, sec = 20) {
  const sr = 44100, ctx = new OfflineAudioContext(2, sr * sec, sr);
  const m = new Music();
  m.ensure(ctx);
  const s = new Session(m, buildPreset(flavor, mood), 0.05, true);
  s.scheduleUntil(sec);
  const buf = await ctx.startRendering();
  let peak = 0, sum = 0;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; }
  }
  const rms = Math.sqrt(sum / (buf.length * 2));
  return { flavor, mood, rmsDb: +(20 * Math.log10(rms || 1e-9)).toFixed(1), peakDb: +(20 * Math.log10(peak || 1e-9)).toFixed(1), bars: s.barNo };
}

class Session {
  constructor(m, P, fadeIn, offline = false) {
    this.m = m; this.P = P; this.ctx = m.ctx;
    const ctx = this.ctx, now = ctx.currentTime;
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0.0001, now);
    this.out.gain.exponentialRampToValueAtTime(Math.pow(10, (P.gainDb || 0) / 20), now + fadeIn);
    this.out.connect(m.bus);
    this.sends = [];
    for (const [node, amt] of [[m.room, P.room || 0], [m.hall, P.hall || 0]]) {
      if (!amt) continue;
      const g = ctx.createGain(); g.gain.value = amt;
      this.out.connect(g); g.connect(node);
      this.sends.push(g);
    }
    this.loops = [];
    this.unit = 30 / P.tempo; // восьма в секундах
    this.nextBar = now + 0.1;
    this.barNo = 0;
    this.queue = [];
    this.cycle = 0;
    this.prevVoicing = null;
    this.rng = Math.random;
    for (const a of P.amb || []) this.startLoop(a);
    if (P.mood === 'combat') this.sting(this.nextBar);
    if (!offline) {
      this.timer = setInterval(() => this.tick(), 50);
      this.tick();
    }
  }

  stop(fade) {
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(Math.max(this.out.gain.value, 0.0001), t);
    this.out.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    this.stopped = true;
    setTimeout(() => {
      clearInterval(this.timer);
      for (const s of this.loops) try { s.stop(); } catch { /* вже зупинено */ }
      this.out.disconnect();
      for (const g of this.sends) g.disconnect();
    }, fade * 1000 + 400);
  }

  tick() {
    if (this.stopped) return;
    const ahead = document.hidden ? 1.6 : 0.25; // фонова вкладка будить таймер рідко — плануємо далі наперед
    this.scheduleUntil(this.ctx.currentTime + ahead);
  }

  scheduleUntil(t) {
    while (this.nextBar < t) {
      const barDur = this.unit * this.P.meter;
      this.playBar(this.nextBarSpec(), this.nextBar, barDur);
      this.nextBar += barDur;
      this.barNo++;
    }
  }

  // ---- Форма: черга розділів ----
  nextBarSpec() {
    if (!this.queue.length) this.queue = this.planCycle();
    return this.queue.shift();
  }

  section(bars, voice, tf = [], extra = {}) {
    return bars.map((b, i) => ({ ...b, voice, tf, idx: i, len: bars.length, ...extra }));
  }

  planCycle() {
    const P = this.P, c = this.cycle++, pick = (a) => a[Math.floor(this.rng() * a.length)];
    const T = P.theme;
    if (P.mood === 'combat') {
      const C = P.combat;
      const q = C.Q ? this.section(C.Q, P.color ? 'color' : 'lead', ['dbl']) : this.section(C.B.slice(0, 4), 'lead');
      return [
        ...this.section(C.A, 'lead'),
        ...this.section(C.A, 'lead', c % 2 ? ['harm'] : ['dbl']),
        ...q,
        ...this.section(C.B.slice(4), 'lead', ['dbl']),
        ...this.section(C.B, P.color && c % 2 ? 'color' : 'lead', ['harm']),
      ];
    }
    if (P.mood === 'tense') {
      return [...this.section(P.tense.A, 'lead'), ...this.section(P.tense.B, 'lead2', [], { noKit: c % 2 === 0 })];
    }
    const leadB = T.leadB || 'lead';
    if (P.mood === 'calm') {
      return [
        ...this.section(T.A, 'lead2', ['sparse']),
        ...this.section(T.B, leadB === 'lead' ? 'lead2' : leadB, ['sparse']),
        ...this.interlude(T.A),
        ...this.section(T.A, 'lead', ['sparse', 'harm']),
      ];
    }
    const out = [];
    if (c > 0 && c % 2 === 1) out.push(...this.interlude(T.A));
    out.push(...this.section(T.A, 'lead', c > 0 ? [pick(['', 'orn'])] : []));
    out.push(...this.section(T.A, 'lead2', [pick(['harm', 'orn', 'harm'])]));
    out.push(...this.section(T.B, leadB, c > 0 ? [pick(['', 'harm'])] : []));
    out.push(...this.section(T.A, 'lead', [pick(['harm', 'oct', 'sparse'])], { cadence: true }));
    return out;
  }

  // Інтерлюдія: чотири такти імпровізації над гармонією теми, без ударних
  interlude(bars) {
    const S = this.P.meter;
    return bars.slice(0, 4).map((b, i) => ({ ch: b.ch, notes: this.rng() < 0.75 ? this.motif(S) : [], voice: 'lead2', tf: ['soft'], idx: i, len: 4, noKit: true }));
  }

  motif(S) {
    const R = S === 6
      ? [[0, 3], [0, 2, 3, 5], [0, 4], [0, 1, 2, 3]]
      : [[0, 4], [0, 3, 4, 6], [0, 2, 4, 6], [0, 6], [0, 2, 3, 4], [0, 4, 6, 7]];
    const on = R[Math.floor(this.rng() * R.length)];
    let d = [4, 7, 9][Math.floor(this.rng() * 3)];
    return on.map((u, i) => {
      const n = { u, len: (on[i + 1] ?? S) - u, d, acc: 0 };
      d = Math.max(2, Math.min(11, d + [-2, -1, -1, 1, 1, 2, 0][Math.floor(this.rng() * 7)]));
      return n;
    });
  }

  // ---- Музична теорія ----
  deg(d, oct = 0) {
    const sc = SCALES[this.P.mode] || SCALES.aeolian;
    const o = Math.floor(d / 7), i = ((d % 7) + 7) % 7;
    return this.P.root + oct + sc[i] + 12 * o;
  }
  chordOf(tok) {
    const m = tok.match(/^(-?\d+)([Mmp7]*)$/) || [0, '0', ''];
    const d = +m[1], f = m[2], r = this.deg(d);
    if (f.includes('p')) return { root: r, tones: [r, r + 7] };
    if (f.includes('M')) return { root: r, tones: [r, r + 4, r + 7] };
    if (f.includes('m')) return { root: r, tones: [r, r + 3, r + 7] };
    const tones = [d, d + 2, d + 4].map((x) => this.deg(x));
    if (f.includes('7')) tones.push(this.deg(d + 6));
    return { root: r, tones };
  }
  // Голосоведення: кожен звук акорду — в октаві, найближчій до центру
  voice(tones, center) {
    return tones.map((n) => n + 12 * Math.round((center - n) / 12)).sort((a, b) => a - b);
  }

  // ---- Такт ----
  playBar(bar, t, barDur) {
    const P = this.P, U = this.unit, S = P.meter;
    const segs = bar.ch.map((tok, i) => ({ ...this.chordOf(tok), t: t + (i * barDur) / bar.ch.length, dur: barDur / bar.ch.length }));
    const bn = this.barNo;
    for (const a of P.acc || []) this.accomp(a, segs, t, barDur, bn, bar);
    this.melody(bar, t);
    const kit = P.kit && !bar.noKit && KITS[P.kit];
    if (kit && bn % (kit.every || 1) === 0) {
      const fill = kit.fill && bar.idx === bar.len - 1;
      for (const [name, pat] of Object.entries(kit)) {
        if (typeof pat !== 'string') continue;
        for (let s = 0; s < pat.length; s++) {
          const ch = pat[s];
          if (ch === '.' || (fill && s >= 8 && name !== 'kick')) continue;
          const v = ch === 'X' ? 1 : ch === 'x' ? 0.75 : 0.4;
          this.drum(name, t + (s * U) / 2 + this.swing(s / 2), v * (0.9 + this.rng() * 0.1), segs[0].root);
        }
      }
      if (fill) for (let s = 8; s < 16; s += s < 12 ? 2 : 1) this.drum('tom', t + (s * U) / 2, 0.5 + (s - 8) * 0.06, 0, 1.3 - (s - 8) * 0.05);
    }
    for (let s = 0; s < S * 2; s++) for (const a of P.amb || []) this.ambEvent(a, t + (s * U) / 2);
  }

  swing(u) {
    const P = this.P;
    return P.swing && Math.floor(u) % 2 === 1 && u === Math.floor(u) ? P.swing * this.unit : 0;
  }

  voiceInst(v) {
    const P = this.P;
    if (v === 'lead2') return [P.lead2, P.lead2Oct ?? P.leadOct];
    if (v === 'color') return [P.color, P.colorOct ?? P.leadOct];
    return [P.lead, P.leadOct];
  }

  melody(bar, t) {
    const P = this.P, U = this.unit, tf = bar.tf || [];
    const [inst, oct0] = this.voiceInst(bar.voice);
    if (!inst) return;
    const oct = oct0 + (tf.includes('oct') ? 12 : 0);
    const soft = tf.includes('soft') ? 0.6 : 1;
    const last = bar.idx === bar.len - 1;
    for (const n of bar.notes) {
      if (tf.includes('sparse') && n.len === 1 && n.u % 2 === 1 && this.rng() < 0.6) continue;
      const tt = t + n.u * U + this.swing(n.u) + (this.rng() - 0.5) * 0.012;
      const dur = n.len * U;
      const accent = n.u === 0 ? 1 : n.u % (P.meter === 6 ? 3 : 4) === 0 ? 0.9 : 0.78;
      const v = (0.75 + this.rng() * 0.12) * accent * soft * (last && n === bar.notes[bar.notes.length - 1] ? 0.9 : 1);
      const midi = this.deg(n.d, oct) + n.acc;
      if (tf.includes('orn') && n.len >= 3 && this.rng() < 0.6) {
        // Мордент: нота — верхня сусідня — нота
        const g = Math.min(U * 0.35, 0.09);
        this.inst(inst, tt, midi, g, v * 0.8, 0.1);
        this.inst(inst, tt + g, this.deg(n.d + 1, oct) + n.acc, g, v * 0.7, 0.1);
        this.inst(inst, tt + 2 * g, midi, dur - 2 * g, v, 0.1);
      } else {
        this.inst(inst, tt, midi, dur, v, 0.1);
      }
      if (tf.includes('harm')) {
        const [i2, o2] = this.voiceInst(bar.voice === 'lead' ? 'lead2' : 'lead');
        if (i2) this.inst(i2, tt + 0.01, this.deg(n.d - 2, Math.min(o2, oct)) + n.acc, dur, v * 0.5, -0.3);
      }
      if (tf.includes('dbl')) {
        const [i2] = this.voiceInst('lead2');
        const ins = bar.voice === 'color' ? 'brass' : i2;
        if (ins) this.inst(ins, tt + 0.005, midi - 12, dur, v * 0.55, -0.25);
      }
    }
  }

  accomp(kind, segs, t, barDur, bn, bar) {
    const P = this.P, U = this.unit, S = P.meter;
    const center = P.root < 48 ? P.root + 14 : P.root + 9;
    switch (kind) {
      case 'pad':
        for (const s of segs) {
          const v = this.voice(s.tones, center);
          v.forEach((n, i) => this.inst(P.pad, s.t, n, s.dur * 1.02, P.padVel, (i - 1) * 0.35));
        }
        break;
      case 'drone':
        if (bn % 2 === 0) {
          this.inst('pad', t, P.root - 12, barDur * 2.05, 0.7, -0.15);
          this.inst('pad', t, P.root - 5, barDur * 2.05, 0.45, 0.15);
        }
        break;
      case 'bass':
        for (const s of segs) {
          const r = s.root - 12 * Math.ceil((s.root - 43) / 12);
          const inst = P.bassInst || 'kbass';
          if (S === 6) {
            this.inst(inst, s.t, r, U * 2.6, 0.85);
            if (s.dur > U * 4) this.inst(inst, s.t + U * 3, bn % 2 ? r + 7 : r, U * 2.6, 0.6);
          } else if (P.bassSoft) {
            this.inst(inst, s.t, r, s.dur * 0.9, 0.6);
          } else {
            this.inst(inst, s.t, r, U * 3.5, 0.85);
            if (s.dur > U * 6) this.inst(inst, s.t + U * 4, r + (bn % 2 ? 7 : 0), U * 3.5, 0.65);
          }
        }
        break;
      case 'walk': {
        const s = segs[0], next = this.chordOf((this.queue[0]?.ch || bar.ch)[0]);
        const r = s.root - 12 * Math.ceil((s.root - 43) / 12);
        const nr = next.root - 12 * Math.ceil((next.root - 43) / 12);
        const line = [r, r + (s.tones[1] - s.root), r + 7, nr + (nr > r ? -1 : 1)];
        line.forEach((n, i) => this.inst(P.bassInst || 'kbass', t + i * 2 * U, n, U * 1.8, i === 0 ? 0.85 : 0.65));
        break;
      }
      case 'oompah':
        for (let b = 0; b < 4; b++) {
          const s = segs[Math.min(segs.length - 1, Math.floor(b / (4 / segs.length)))];
          const tt = t + b * 2 * U;
          if (b % 2 === 0) {
            const r = s.root - 12 * Math.ceil((s.root - 43) / 12);
            this.inst(P.bassInst || 'kbass', tt, b === 2 ? r + 7 : r, U * 1.6, 0.8);
          } else {
            this.voice(s.tones, P.root + 7).forEach((n, i) => this.inst(P.chordInst || 'pizz', tt + i * 0.006, n, U, 0.5, (i - 1) * 0.3));
          }
        }
        break;
      case 'jig':
        // Перебір лютні: акорд на сильні долі, легкі відбиття на слабкі
        for (let k = 0; k < S; k++) {
          if (k % 3 === 0) continue;
          const s = segs[Math.min(segs.length - 1, Math.floor((k / S) * segs.length))];
          const v = this.voice(s.tones, P.root + 7);
          this.inst('lute', t + k * U, v[(k + bn) % v.length], U * 1.5, k % 3 === 1 ? 0.42 : 0.32, k % 2 ? 0.35 : -0.35);
        }
        break;
      case 'waltz':
        for (const s of segs) {
          const per = Math.round(s.dur / U);
          const r = s.root - 12 * Math.ceil((s.root - 43) / 12);
          this.inst(P.bassInst && P.bassInst !== 'cello' ? P.bassInst : 'kbass', s.t, r, U * 2, 0.75);
          const v = this.voice(s.tones, P.root + 7);
          for (let k = 2; k < per; k += 2) v.forEach((n, i) => this.inst(P.waltzInst || 'harp', s.t + k * U + i * 0.008, n, U * 1.5, 0.38, (i - 1) * 0.3));
        }
        break;
      case 'arp': {
        const every = P.arpEvery || 1;
        for (let k = 0; k < S; k += every) {
          const s = segs[Math.min(segs.length - 1, Math.floor((k / S) * segs.length))];
          const v = this.voice(s.tones, P.root + 12);
          const seq = [v[0] - 12, v[0], v[1], v[2] ?? v[0] + 12, v[0] + 12, v[2] ?? v[1], v[1], v[0]];
          const i = Math.floor(k / every) % seq.length;
          this.inst(P.arpInst || 'harp', t + k * U, seq[bn % 2 ? seq.length - 1 - i : i], U * every * 2, k === 0 ? 0.5 : 0.36, (i % 2 ? 0.4 : -0.4));
        }
        break;
      }
      case 'ostinato': {
        const pat = [0, 0, 12, 0, 7, 0, 12, 7];
        for (let k = 0; k < 8; k++) {
          const s = segs[Math.min(segs.length - 1, Math.floor((k / 8) * segs.length))];
          const r = s.root - 12 * Math.ceil((s.root - 40) / 12);
          this.inst('strings', t + k * U, r + pat[k], U * 0.85, k % 4 === 0 ? 0.95 : k % 2 === 0 ? 0.75 : 0.6, k % 2 ? 0.25 : -0.25);
        }
        break;
      }
      case 'stabs':
        if (bn % 2 === 0) for (const n of this.voice(segs[0].tones, P.root + 12)) this.inst('brass', t, n, U * 1.5, 0.5, 0.2);
        break;
      case 'timp':
        if (bar.idx % 4 === 0 || bar.idx === bar.len - 1) {
          const r = segs[0].root - 12 * Math.ceil((segs[0].root - 40) / 12);
          this.drum('timp', t, 0.9, r);
          if (bar.idx === bar.len - 1) for (let k = 0; k < 6; k++) this.drum('timp', t + barDur * 0.5 + k * U * 0.5, 0.35 + k * 0.08, r);
        }
        break;
      case 'trem':
        for (const s of segs) this.voice(s.tones, P.root + 7).forEach((n, i) => this.inst('trem', s.t, n, s.dur * 1.02, 0.5, (i - 1) * 0.4));
        break;
    }
  }

  // Вступний удар на початку бою
  sting(t) {
    this.drum('taiko', t, 1);
    this.drum('kick', t, 1);
    this.drum('timp', t, 1, this.P.root - 12);
    for (const n of this.voice(this.chordOf('0').tones, this.P.root + 12)) this.inst('brass', t, n, 1.4, 0.85);
  }

  // ---- Інструменти ----
  dest(pan) {
    if (!pan || !this.ctx.createStereoPanner) return this.out;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.out);
    return p;
  }
  osc(type, f, t, end, dest, detune = 0) {
    const o = this.ctx.createOscillator();
    if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type);
    o.frequency.value = f; o.detune.value = detune;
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
    g.gain.linearRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    g.connect(dest);
    return g;
  }
  lp(f, q, dest) {
    const b = this.ctx.createBiquadFilter();
    b.type = 'lowpass'; b.frequency.value = Math.min(f, 18000); b.Q.value = q;
    b.connect(dest);
    return b;
  }
  // Вібрато, що вступає із запізненням (як у живого музиканта)
  vibrato(param, t, end, rate, depth, delay = 0.25) {
    const ctx = this.ctx, lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = rate * (0.95 + this.rng() * 0.1);
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(depth, t + delay + 0.3);
    lfo.connect(lg); lg.connect(param);
    lfo.start(t); lfo.stop(end);
  }

  inst(name, t, midi, dur, vel = 0.7, pan = 0) {
    const ctx = this.ctx, f = mtof(midi), out = this.dest(pan);
    if (KS[name]) {
      const S = KS[name], src = ctx.createBufferSource();
      src.buffer = this.m.ksBuffer(name, midi);
      const g = ctx.createGain();
      g.gain.value = S.gain * vel;
      // Приглушення струни після кінця ноти (арфа й клавесин дзвенять довше)
      const ring = name === 'harp' ? 2.5 : name === 'harpsi' ? 0.6 : 0.25;
      const off = t + Math.max(dur, 0.08) + ring;
      if (off < t + src.buffer.duration) {
        g.gain.setValueAtTime(S.gain * vel, off - 0.001);
        g.gain.exponentialRampToValueAtTime(0.0001, off + 0.12);
      }
      let node = src;
      if (S.body) {
        const b = ctx.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = S.body; b.Q.value = 1.2; b.gain.value = 5;
        node.connect(b); node = b;
      }
      node.connect(g); g.connect(out);
      src.start(t); src.stop(Math.min(t + src.buffer.duration, off + 0.15));
      return;
    }
    switch (name) {
      case 'pad': {
        const a = Math.min(1.2, dur * 0.35), rel = 1.6, end = t + dur + rel + 0.1;
        const g = this.gainEnv(t, a, 0.028 * vel, Math.max(0, dur - a), rel, out);
        const flt = this.lp(f * 1.5, 0.6, g);
        flt.frequency.setValueAtTime(f * 1.5, t);
        flt.frequency.linearRampToValueAtTime(Math.min(2600, f * 4.5), t + a + 0.2);
        this.vibrato(flt.frequency, t, end, 0.15, f * 0.6, 0);
        for (const [dt, p] of [[-9, -0.6], [0, 0], [9, 0.6]]) {
          const pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
          if (pn) { pn.pan.value = p; pn.connect(flt); }
          this.osc('sawtooth', f, t, end, pn || flt, dt + (this.rng() - 0.5) * 4);
        }
        this.osc('sine', f / 2, t, end, g);
        break;
      }
      case 'organ': {
        const end = t + dur + 0.4;
        const g = this.gainEnv(t, 0.04, 0.05 * vel, Math.max(0, dur - 0.04), 0.35, out);
        const trem = ctx.createGain(); trem.gain.value = 1; trem.connect(g);
        this.vibrato(trem.gain, t, end, 5.8, 0.12, 0);
        this.osc(this.m.wave('organ'), f, t, end, this.lp(5000, 0.5, trem));
        break;
      }
      case 'choir': {
        const a = Math.min(0.9, dur * 0.4), end = t + dur + 1.4;
        const g = this.gainEnv(t, a, 0.07 * vel, Math.max(0, dur - a), 1.2, out);
        for (const [fr, q, k] of [[730, 6, 1], [1090, 7, 0.6], [2440, 8, 0.25]]) {
          const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fr; b.Q.value = q;
          const bg = ctx.createGain(); bg.gain.value = k * 2.4; b.connect(bg); bg.connect(g);
          for (const det of [-8, 7]) {
            const o = this.osc('sawtooth', f, t, end, b, det + (this.rng() - 0.5) * 6);
            this.vibrato(o.detune, t, end, 4.6, 9, 0.2);
          }
        }
        break;
      }
      case 'strings': {
        // Струнні маркато для остинато
        const end = t + dur + 0.25;
        const g = this.gainEnv(t, 0.012, 0.07 * vel, Math.max(0, dur * 0.5), 0.14, out);
        const flt = this.lp(f * 2, 0.8, g);
        flt.frequency.setValueAtTime(f * 6, t);
        flt.frequency.exponentialRampToValueAtTime(f * 2.5, t + 0.12);
        this.osc('sawtooth', f, t, end, flt, -6);
        this.osc('sawtooth', f, t, end, flt, 6);
        break;
      }
      case 'trem': {
        // Тремоло струнних: тиха нервова пульсація
        const end = t + dur + 0.5;
        const g = this.gainEnv(t, Math.min(1.5, dur * 0.4), 0.022 * vel, Math.max(0, dur - 1), 0.5, out);
        const am = ctx.createGain(); am.gain.value = 0.6; am.connect(g);
        this.vibrato(am.gain, t, end, 11, 0.4, 0);
        const flt = this.lp(f * 3, 0.7, am);
        this.osc('sawtooth', f, t, end, flt, -5);
        this.osc('sawtooth', f, t, end, flt, 5);
        break;
      }
      case 'cello': {
        const a = Math.min(0.18, dur * 0.3), end = t + dur + 0.35;
        const g = this.gainEnv(t, a, 0.1 * vel, Math.max(0, dur - a - 0.05), 0.3, out);
        const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 280; body.Q.value = 1; body.gain.value = 4;
        body.connect(g);
        const flt = this.lp(Math.min(f * 5, 3200), 0.9, body);
        const o = this.osc('sawtooth', f, t, end, flt);
        this.vibrato(o.frequency, t, end, 5.2, f * 0.006, 0.2);
        this.osc('triangle', f, t, end, flt, 4);
        break;
      }
      case 'flute':
      case 'ney': {
        const ney = name === 'ney', end = t + dur + 0.3;
        const g = this.gainEnv(t, ney ? 0.12 : 0.06, 0.11 * vel, Math.max(0, dur - 0.08), 0.18, out);
        const o = this.osc('sine', f, t, end, g);
        this.osc('triangle', f, t, end, this.lp(f * 2.5, 0.5, g), 3);
        if (ney) { o.frequency.setValueAtTime(f * 0.985, t); o.frequency.linearRampToValueAtTime(f, t + 0.12); }
        this.vibrato(o.frequency, t, end, ney ? 4.5 : 5.2, f * (ney ? 0.009 : 0.006), 0.22);
        // Дихання: сильніше на атаці, тихіше далі
        const n = this.noiseSrc(t, end), b = ctx.createBiquadFilter();
        b.type = 'bandpass'; b.frequency.value = f * 2; b.Q.value = ney ? 1.2 : 2;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(ney ? 0.35 : 0.25, t);
        ng.gain.exponentialRampToValueAtTime(ney ? 0.14 : 0.05, t + 0.15);
        n.connect(b); b.connect(ng); ng.connect(g);
        break;
      }
      case 'reed': {
        const end = t + dur + 0.2;
        const g = this.gainEnv(t, 0.04, 0.075 * vel, Math.max(0, dur - 0.06), 0.14, out);
        const flt = this.lp(f * 3, 0.9, g);
        flt.frequency.setValueAtTime(f * 1.5, t);
        flt.frequency.linearRampToValueAtTime(f * 4, t + 0.06);
        const o = this.osc(this.m.wave('reed'), f, t, end, flt);
        this.vibrato(o.frequency, t, end, 5, f * 0.005, 0.3);
        break;
      }
      case 'brass': {
        const end = t + dur + 0.3;
        const g = this.gainEnv(t, 0.04, 0.075 * vel, Math.max(0, dur - 0.05), 0.22, out);
        const flt = ctx.createBiquadFilter();
        flt.type = 'lowpass'; flt.Q.value = 1.5;
        flt.frequency.setValueAtTime(f, t);
        flt.frequency.exponentialRampToValueAtTime(Math.min(f * (3 + 4 * vel), 9000), t + 0.07);
        flt.frequency.exponentialRampToValueAtTime(Math.min(f * 3, 6000), t + 0.4);
        flt.connect(g);
        const o1 = this.osc('sawtooth', f, t, end, flt, -5);
        this.osc('sawtooth', f, t, end, flt, 5);
        o1.frequency.setValueAtTime(f * 0.98, t); o1.frequency.linearRampToValueAtTime(f, t + 0.05);
        this.vibrato(o1.frequency, t, end, 5, f * 0.004, 0.35);
        break;
      }
      case 'bell': {
        for (const [h, k, dec] of [[1, 1, 3.2], [2.76, 0.4, 1.6], [5.4, 0.18, 0.8], [8.9, 0.08, 0.4]]) {
          if (f * h > 16000) continue;
          const g = this.decayEnv(t, 0.06 * vel * k, dec, out);
          this.osc('sine', f * h, t, t + dec, g, (this.rng() - 0.5) * 6);
        }
        break;
      }
      case 'celesta': {
        for (const [h, k, dec] of [[1, 1, 1.8], [2, 0.25, 0.7], [4, 0.12, 0.35], [7.1, 0.05, 0.12]]) {
          if (f * h > 16000) continue;
          const g = this.decayEnv(t, 0.08 * vel * k, dec, out);
          this.osc('sine', f * h, t, t + dec, g);
        }
        break;
      }
      case 'marimba': {
        for (const [h, k, dec] of [[1, 1, 0.9], [3.93, 0.3, 0.12], [9.2, 0.1, 0.04]]) {
          if (f * h > 16000) continue;
          const g = this.decayEnv(t, 0.13 * vel * k, dec * Math.pow(330 / f, 0.25), out);
          this.osc('sine', f * h, t, t + dec + 0.05, g);
        }
        break;
      }
    }
  }

  noiseSrc(t, end) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.m.noise; n.loop = true;
    n.start(t, this.rng() * 1.5); n.stop(end);
    return n;
  }
  noiseHit(t, type, freq, q, peak, decay, dest = this.out) {
    const g = this.decayEnv(t, peak, decay, dest);
    const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = q;
    b.connect(g);
    this.noiseSrc(t, t + decay + 0.05).connect(b);
  }
  sweep(t, f0, f1, sweepT, peak, decay, type = 'sine', dest = this.out) {
    const g = this.decayEnv(t, peak, decay, dest);
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + sweepT);
    o.connect(g); o.start(t); o.stop(t + decay + 0.05);
  }

  drum(name, t, vel = 1, midi = 0, pitch = 1) {
    switch (name) {
      case 'kick': this.sweep(t, 140, 45, 0.12, 0.8 * vel, 0.38); this.noiseHit(t, 'highpass', 3000, 0.7, 0.05 * vel, 0.012); break;
      case 'taiko': this.sweep(t, 90, 50, 0.3, 0.8 * vel, 1.0, 'sine', this.dest(-0.1)); this.noiseHit(t, 'lowpass', 500, 1, 0.3 * vel, 0.15); break;
      case 'tom': this.sweep(t, 180 * pitch, 110 * pitch, 0.2, 0.45 * vel, 0.4, 'sine', this.dest(0.3 - pitch * 0.2)); break;
      case 'snare': this.noiseHit(t, 'bandpass', 2200, 0.6, 0.3 * vel, 0.17, this.dest(0.1)); this.sweep(t, 210, 170, 0.08, 0.16 * vel, 0.1, 'triangle'); break;
      case 'hat': this.noiseHit(t, 'highpass', 7500, 0.7, 0.08 * vel, 0.045, this.dest(0.3)); break;
      case 'shaker': this.noiseHit(t, 'bandpass', 6000, 1.5, 0.06 * vel, 0.06, this.dest(-0.3)); break;
      case 'dum': this.sweep(t, 115, 80, 0.2, 0.55 * vel, 0.35); this.noiseHit(t, 'lowpass', 400, 1, 0.12 * vel, 0.08); break;
      case 'tek': this.noiseHit(t, 'bandpass', 3000, 2.5, 0.25 * vel, 0.05, this.dest(0.25)); this.sweep(t, 520, 480, 0.04, 0.08 * vel, 0.05); break;
      case 'bod': this.sweep(t, 125, 82, 0.1, 0.45 * vel, 0.22); this.noiseHit(t, 'lowpass', 900, 0.8, 0.12 * vel, 0.06); break;
      case 'timp': {
        const f = mtof(midi || 38);
        this.sweep(t, f * 1.04, f, 0.06, 0.5 * vel, 1.3);
        this.sweep(t, f * 1.5 * 1.03, f * 1.5, 0.06, 0.18 * vel, 0.8);
        this.noiseHit(t, 'lowpass', 700, 0.8, 0.15 * vel, 0.08);
        break;
      }
    }
  }

  // ---- Звуки довкілля ----
  startLoop(a) {
    const ctx = this.ctx, t = ctx.currentTime;
    const mk = (freq, q, gain, lfoRate, lfoDepth, type = 'bandpass', pan = 0) => {
      const n = ctx.createBufferSource(); n.buffer = this.m.noise; n.loop = true;
      const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = q;
      const g = ctx.createGain(); g.gain.value = gain;
      n.connect(b); b.connect(g); g.connect(this.dest(pan));
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = lfoRate; lg.gain.value = lfoDepth; lfo.connect(lg); lg.connect(b.frequency);
      // Пориви: гучність теж повільно гуляє
      const lfo2 = ctx.createOscillator(), lg2 = ctx.createGain();
      lfo2.frequency.value = lfoRate * 0.7 + 0.01; lg2.gain.value = gain * 0.5; lfo2.connect(lg2); lg2.connect(g.gain);
      n.start(t, this.rng()); lfo.start(t); lfo2.start(t);
      this.loops.push(n, lfo, lfo2);
    };
    if (a === 'wind') { mk(420, 0.8, 0.04, 0.07, 260, 'bandpass', -0.4); mk(700, 1.2, 0.018, 0.05, 300, 'bandpass', 0.4); }
    if (a === 'crowd') { mk(380, 1.2, 0.028, 0.3, 120, 'bandpass', -0.3); mk(900, 2, 0.01, 0.5, 200, 'bandpass', 0.3); }
    if (a === 'insects') mk(4800, 9, 0.014, 6, 300, 'bandpass', 0.5);
    if (a === 'fire') mk(300, 0.6, 0.018, 0.2, 80, 'lowpass');
  }

  ambEvent(a, t) {
    const r = this.rng();
    if (a === 'drips' && r < 0.03) this.sweep(t, 1400 + this.rng() * 1200, 900, 0.07, 0.04, 0.25, 'sine', this.dest(this.rng() * 1.6 - 0.8));
    else if (a === 'fire' && r < 0.25) this.noiseHit(t + this.rng() * 0.05, 'highpass', 2500, 0.7, 0.015 + this.rng() * 0.04, 0.02, this.dest(this.rng() * 0.6 - 0.3));
    else if (a === 'birds' && r < 0.015) {
      const base = 2400 + this.rng() * 1500, d = this.dest(this.rng() * 1.6 - 0.8);
      for (let i = 0; i < 2 + Math.floor(this.rng() * 3); i++) this.sweep(t + i * 0.11, base, base * 1.35, 0.06, 0.03, 0.09, 'sine', d);
    } else if (a === 'crowd' && r < 0.012) this.inst('bell', t, 96 + Math.floor(this.rng() * 6), 0.2, 0.2, this.rng() - 0.5);
    else if (a === 'frogs' && r < 0.02) {
      const f = 110 + this.rng() * 50, d = this.dest(this.rng() * 1.4 - 0.7);
      for (let i = 0; i < 3; i++) this.sweep(t + i * 0.09, f, f * 0.8, 0.05, 0.1, 0.07, 'triangle', d);
    }
  }
}
