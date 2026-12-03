// 🧙 Фігурки на столі: анімовані 3D-моделі (CC0: KayKit Adventurers/Skeletons, Quaternius Ultimate Monsters)
// і плоскі дерев'яні фігурки з малюнком з обох боків (плитки Dungeon Crawl Stone Soup — CC0, або наш малюнок/портрет).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { makeCanvas, outlineCanvas } from './maprender.js';

const Q = new URL(import.meta.url).search;
const figUrl = (k) => new URL(`../assets/figures/fig_${k}.glb${Q}`, import.meta.url).href;
const ATLAS_PNG = new URL(`../assets/figures/tiles.png${Q}`, import.meta.url).href;
const ATLAS_JSON = new URL(`../assets/figures/tiles.json${Q}`, import.meta.url).href;
export const artUrl = (k) => new URL(`../assets/figures/art/${k}.webp${Q}`, import.meta.url).href;

export const FIG_CREDIT = '3D-фігурки — KayKit (Kay Lousberg) і Quaternius, плоскі — плитки Dungeon Crawl Stone Soup; усе CC0. Мальовані монстри — згенеровано FLUX.1 [schnell] (Apache 2.0).';

// Моделі: назва для меню й висота відносно клітинки (1 = 5 футів)
export const MODELS = {
  knight: ['Лицар', 1.15], barbarian: ['Варвар', 1.15], mage: ['Маг', 1.15], rogue: ['Розбійник', 1.15], ranger: ['Слідопит', 1.15],
  skeleton: ['Скелет-воїн', 1.15], skeleton_minion: ['Скелет у плащі', 1.1], skeleton_mage: ['Скелет-маг', 1.15], skeleton_rogue: ['Скелет-розбійник', 1.1],
  orc: ['Орк', 1.2], orc_enemy: ['Гоблін', 0.8], ninja: ['Ніндзя', 1.1], wizard: ['Чарівник (малий)', 0.8],
  demon: ['Демон', 1.3], blue_demon: ['Синій демон', 1.3], demon_fly: ['Біс', 0.8], yeti: ['Єті', 1.3], dino: ['Ящір', 1.2],
  dragon: ['Дракончик', 0.9], dragon_evolved: ['Дракон', 1.2], ghost: ['Привид', 1.0], ghost_skull: ['Примарний череп', 0.9],
  goleling: ['Кам\'яний голем', 1.0], goleling_evolved: ['Горгулья', 1.1], mushroom_king: ['Грибний король', 1.2], mushnub: ['Грибок', 0.7],
  green_blob: ['Зелений слиз', 0.7], pink_slime: ['Рожевий слиз', 0.7], spiky_blob: ['Колючий слиз', 0.8],
  frog: ['Жаба', 0.8], cat: ['Кіт', 0.6], armabee: ['Оса', 0.8], squidle: ['Восьминіг', 0.9],
};

// Quaternius Ultimate Monsters — мультяшні, тож ставимо їх лише на «Мультяшну» карту; у суворому D&D — плитки Dungeon Crawl
const KAYKIT = new Set(['knight', 'barbarian', 'mage', 'rogue', 'ranger', 'skeleton', 'skeleton_minion', 'skeleton_mage', 'skeleton_rogue']);
export const isCartoonModel = (k) => !!MODELS[k] && !KAYKIT.has(k);

// Монстри з бестіарію (англійська назва SRD) → 3D-модель
const BEST_MODEL = [
  [/Half-Red Dragon Veteran/, 'knight'],
  [/^(Lich)$/, 'skeleton_mage'], [/Skeleton/, 'skeleton'], [/Zombie|Mummy/, 'skeleton_minion'],
  [/^(Ghost|Specter|Banshee)$/, 'ghost'],
  [/Wyrmling|Pseudodragon/, 'dragon'], [/^(Adult|Ancient|Young) .*Dragon$/, 'dragon_evolved'],
  [/^(Orc|Half-Orc|Bugbear|Ogre|Oni)$/, 'orc'], [/^(Goblin|Hobgoblin|Kobold|Grimlock)$/, 'orc_enemy'],
  [/^(Imp|Quasit|Homunculus|Dretch|Lemure)$/, 'demon_fly'],
  [/^(Balor|Pit Fiend|Horned Devil|Barbed Devil|Bearded Devil|Chain Devil|Bone Devil|Erinyes)$/, 'demon'],
  [/^(Glabrezu|Hezrou|Nalfeshnee|Vrock|Marilith)$/, 'blue_demon'],
  [/Tyrannosaurus|Allosaurus|Triceratops|Plesiosaurus|Ankylosaurus/, 'dino'],
  [/^(Shrieker|Violet Fungus)$/, 'mushnub'],
  [/^Black Pudding$/, 'spiky_blob'], [/^Ochre Jelly$/, 'pink_slime'], [/^(Gray Ooze|Gelatinous Cube)$/, 'green_blob'],
  [/^Gargoyle$/, 'goleling_evolved'], [/^(Stone Golem|Clay Golem)$/, 'goleling'],
  [/Frog|Toad/, 'frog'], [/^Cat$/, 'cat'], [/^(Swarm of Insects|Swarm of Wasps)$/, 'armabee'], [/Octopus/, 'squidle'],
  [/^(Knight|Guard|Veteran|Gladiator|Noble)$/, 'knight'], [/^(Berserker|Tribal Warrior)$/, 'barbarian'],
  [/^(Mage|Archmage|Cult Fanatic|Cultist|Priest|Acolyte|Druid)$/, 'mage'],
  [/^(Bandit|Bandit Captain|Thug|Spy)$/, 'rogue'], [/^Scout$/, 'ranger'], [/^Assassin$/, 'ninja'],
];

// Монстри → плитка Dungeon Crawl (якщо 3D-моделі нема)
const BEST_TILE = [
  // запасні плитки для тих, у кого мультяшна 3D-модель
  [/^Orc$|Half-Orc/, 'orc'], [/^Goblin$/, 'goblin'], [/^Hobgoblin$|Bugbear/, 'hobgoblin'], [/^Kobold$|Grimlock/, 'kobold'], [/^Ogre$|^Oni$/, 'ogre'],
  [/^Imp$|Homunculus/, 'crimson_imp'], [/Quasit/, 'quasit'], [/Dretch|Lemure/, 'shadow_imp'],
  [/Pit Fiend|Balor/, 'brimstone_fiend'], [/Horned Devil|Barbed Devil|Bearded Devil|Chain Devil|Erinyes/, 'red_devil'], [/Bone Devil/, 'blue_devil'],
  [/Glabrezu|Hezrou|Nalfeshnee|Vrock|Marilith/, 'executioner'],
  [/Black.*Dragon|Black Dragon Wyrmling/, 'shadow_dragon'], [/Blue.*Dragon/, 'storm_dragon'], [/Green.*Dragon/, 'swamp_dragon'], [/White.*Dragon/, 'ice_dragon'],
  [/Silver.*Dragon/, 'quicksilver_dragon'], [/(Gold|Brass|Bronze|Copper).*Dragon/, 'golden_dragon'], [/Pseudodragon|Red.*Dragon/, 'golden_dragon'],
  [/^(Ghost|Banshee)$/, 'ghost'], [/Specter/, 'silent_spectre'],
  [/Black Pudding/, 'death_ooze'], [/Ochre Jelly|Gelatinous Cube/, 'jelly'], [/Gray Ooze/, 'ooze'],
  [/Shrieker|Violet Fungus/, 'wandering_mushroom'], [/Frog|Toad/, 'giant_frog'], [/Swarm of Insects|Swarm of Wasps/, 'killer_bee'], [/Octopus/, 'kraken_head'],
  [/Tyrannosaurus|Allosaurus|Triceratops|Plesiosaurus/, 'basilisk'], [/Stone Golem|Clay Golem|Gargoyle/, 'earth_elemental'],
  [/Assassin/, 'human'],
  [/^Air Elemental$/, 'air_elemental'], [/^Earth Elemental$/, 'earth_elemental'], [/^Fire Elemental$/, 'fire_elemental'], [/^Water Elemental$/, 'water_elemental'],
  [/Basilisk/, 'basilisk'], [/Bat|Vampire, Bat Form/, 'bat'], [/Brown Bear|Black Bear|Werebear, Bear Form/, 'black_bear'], [/Polar Bear/, 'polar_bear'],
  [/Dryad/, 'dryad'], [/Mammoth/, 'elephant_dire'], [/Elephant/, 'elephant'], [/Ettin/, 'ettin'], [/Fire Giant/, 'fire_giant'], [/Frost Giant/, 'frost_giant'],
  [/Hill Giant/, 'hill_giant'], [/Stone Giant|Cloud Giant/, 'stone_giant'], [/Storm Giant/, 'titan'],
  [/Flesh Golem/, 'flesh_golem'], [/Iron Golem/, 'iron_golem'], [/Shield Guardian/, 'guardian_golem'],
  [/^Ghast$|^Ghoul$/, 'ghoul'], [/Wight/, 'wight'], [/Wraith/, 'shadow_wraith'], [/^Shadow$/, 'shadow'], [/Vampire/, 'vampire'],
  [/Scorpion/, 'scorpion'], [/Shark|Killer Whale/, 'shark'], [/Wolf Spider/, 'wolf_spider'], [/Spider/, 'spider'],
  [/Gnoll/, 'gnoll'], [/Griffon/, 'griffon'], [/Harpy/, 'harpy'], [/Hell Hound/, 'hell_hound'], [/Hippogriff/, 'hippogriff'],
  [/Hydra/, 'hydra1'], [/Ice Devil/, 'ice_devil'], [/Jackal|Hyena/, 'jackal'], [/Lamia/, 'lamia'], [/Manticore|Chimera/, 'manticore'],
  [/Merrow/, 'merfolk_impaler'], [/Merfolk|Sahuagin/, 'merfolk'], [/Rakshasa/, 'rakshasa'], [/Salamander/, 'salamander'], [/Satyr/, 'satyr'],
  [/Treant|Awakened Tree/, 'treant'], [/Awakened Shrub/, 'bush2'], [/Shambling Mound/, 'briar_patch'], [/Wyvern/, 'wyvern'],
  [/Wolf|Worg/, 'wolf'], [/Death Dog|Mastiff|Blink Dog/, 'hound'], [/Boar/, 'hog'],
  [/Fire Beetle|Swarm of Beetles/, 'boulder_beetle'], [/Crab/, 'fire_crab'], [/Lizard$/, 'giant_newt'],
  [/Giant Poisonous Snake/, 'black_mamba'], [/Constrictor/, 'anaconda'], [/Snake/, 'adder'], [/Giant Wasp/, 'yellow_wasp'], [/Stirge/, 'vampire_mosquito'],
  [/Purple Worm/, 'worm'], [/Kraken/, 'kraken_head'], [/Sphinx/, 'sphinx'], [/Guardian Naga/, 'naga'], [/Spirit Naga/, 'naga_mage'],
  [/^Deva$/, 'daeva'], [/Planetar/, 'angel'], [/^Solar$/, 'seraph'], [/Efreeti/, 'efreet'],
  [/Ice Mephit/, 'white_imp'], [/Magma Mephit|Magmin/, 'crimson_imp'], [/Dust Mephit/, 'shadow_imp'], [/Steam Mephit/, 'iron_imp'],
  [/Invisible Stalker|Will-o'-Wisp/, 'insubstantial_wisp'], [/Animated Armor/, 'phantasmal_warrior'], [/Flying Sword/, 'spectral_lbl'],
  [/Gibbering Mouther/, 'starcursed_mass'], [/Drow/, 'deep_elf_fighter'], [/Duergar|Deep Gnome/, 'deep_dwarf'], [/Troll/, 'deep_troll'],
  [/Commoner|Werewolf, Human|Wererat, Human|Wereboar, Human|Weretiger, Human|Werebear, Human/, 'human'],
];

// Монстри → мальована ШІ фігурка (FLUX.1 schnell) — для суворих карт це перший вибір
const ART = new Set(['bandit', 'brown_bear', 'bugbear', 'cultist', 'dragon_red', 'gargoyle', 'gelatinous_cube', 'ghoul', 'giant_rat', 'giant_spider', 'gnoll', 'goblin', 'harpy', 'hill_giant', 'hobgoblin', 'horned_devil', 'kobold', 'lich', 'minotaur', 'mummy', 'ogre', 'orc', 'owlbear', 'skeleton', 'troll', 'vampire', 'vrock', 'werewolf', 'wight', 'wolf', 'wraith', 'zombie']);
const BEST_ART = [
  [/^Orc|Half-Orc|^Orog/, 'orc'], [/^Goblin/, 'goblin'], [/Hobgoblin/, 'hobgoblin'], [/Bugbear/, 'bugbear'], [/Kobold/, 'kobold'], [/Gnoll/, 'gnoll'],
  [/Skeleton/, 'skeleton'], [/Zombie/, 'zombie'], [/^(Ghoul|Ghast)$/, 'ghoul'], [/^Wight$/, 'wight'], [/^(Wraith|Specter)$/, 'wraith'], [/Mummy/, 'mummy'],
  [/^Vampire(?!, Bat)/, 'vampire'], [/^Lich$/, 'lich'], [/^Ogre/, 'ogre'], [/^Troll/, 'troll'], [/Hill Giant/, 'hill_giant'],
  [/^(Wolf|Dire Wolf|Worg|Winter Wolf)$/, 'wolf'], [/Giant Spider|Phase Spider|Giant Wolf Spider/, 'giant_spider'], [/Owlbear/, 'owlbear'], [/Minotaur/, 'minotaur'],
  [/Red Dragon/, 'dragon_red'], [/Horned Devil|Barbed Devil|Bearded Devil|Chain Devil|Pit Fiend|Erinyes/, 'horned_devil'], [/Vrock|Glabrezu|Hezrou|Nalfeshnee|Balor|Marilith/, 'vrock'],
  [/Werewolf/, 'werewolf'], [/Harpy/, 'harpy'], [/Gargoyle/, 'gargoyle'], [/^(Cultist|Cult Fanatic)$/, 'cultist'], [/^(Bandit|Bandit Captain|Thug)$/, 'bandit'],
  [/^(Giant Rat|Rat|Swarm of Rats)$/, 'giant_rat'], [/^(Brown Bear|Black Bear|Werebear, Bear Form)$/, 'brown_bear'], [/Gelatinous Cube/, 'gelatinous_cube'],
];
const ICON_ART = { skeleton: 'skeleton', goblin: 'goblin', ogre: 'ogre', troll: 'troll', ghost: 'wraith', dragon: 'dragon_red', zombie: 'zombie', vampire: 'vampire', wolf: 'wolf', spider: 'giant_spider', bear: 'brown_bear' };
const bestArt = (en) => { const k = (BEST_ART.find(([re]) => re.test(en)) || [])[1]; return ART.has(k) ? k : null; };

// Звичайні «вигляди» (іконки форми) → модель або плитка
const ICON_FIG = {
  warrior: 'knight', wizard: 'mage', elf: 'ranger', rogue: 'rogue', cleric: 'knight', bard: 'rogue', noble: 'knight',
  skeleton: 'skeleton', goblin: 'orc_enemy', ogre: 'orc', troll: 'yeti', ghost: 'ghost', dragon: 'dragon_evolved', zombie: 'skeleton_minion',
};
const ICON_TILE = { vampire: 'vampire', wolf: 'wolf', spider: 'spider', bear: 'black_bear', peasant: 'human', elder: 'human', goblin: 'goblin', ogre: 'ogre', troll: 'deep_troll', ghost: 'ghost', dragon: 'golden_dragon' };
// Клас героя → модель
const CLASS_FIG = {
  barbarian: 'barbarian', fighter: 'knight', paladin: 'knight', cleric: 'knight', runecarver: 'knight', ranger: 'ranger', rogue: 'rogue',
  monk: 'rogue', alchemist: 'rogue', bard: 'rogue', druid: 'mage', sorcerer: 'mage', warlock: 'mage', wizard: 'mage', stargazer: 'mage',
};
export const classFig = (classId) => CLASS_FIG[classId] || null;
export const bestFig = (en) => (BEST_MODEL.find(([re]) => re.test(en)) || [])[1] || null;
const bestTile = (en) => (BEST_TILE.find(([re]) => re.test(en)) || [])[1] || null;

// Що ставити на стіл: { model } або { tile } або { flat } (свій малюнок / емодзі). cartoon — карта в мультяшному стилі
// 3D-моделі поки вимкнено (користувач попросив прибрати їх із сайту) — усі фігурки плоскі
export const USE_3D = false;
export function figureSpec(t, cartoon = false) {
  if (t.fig === 'flat') return { flat: true };
  if (USE_3D && t.fig && MODELS[t.fig]) return { model: t.fig };
  let model = !USE_3D ? null : t.en ? bestFig(t.en) : t.cls ? classFig(t.cls) : ICON_FIG[t.icon];
  if (model && isCartoonModel(model) && !cartoon) model = null;
  if (t.img && !(t.kind === 'hero' && model)) return { flat: true };
  // Монстрам на суворій карті — мальована фігурка замість іграшкової 3D-моделі; героям лишаємо модель
  const art = t.cls ? null : t.en ? bestArt(t.en) : ART.has(ICON_ART[t.icon]) ? ICON_ART[t.icon] : null;
  if (art && !(cartoon && model)) return { art };
  if (model) return { model };
  const tile = t.en ? bestTile(t.en) : ICON_TILE[t.icon];
  return tile ? { tile } : { flat: true };
}

/* ---------- 3D-моделі ---------- */
const loader = new GLTFLoader();
const BASE_H = 0.07;
const BASE_MAT = new THREE.MeshStandardMaterial({ color: 0x24222a, roughness: 0.55, metalness: 0.1 });
const BASE_TOP = new THREE.MeshStandardMaterial({ color: 0x4a5a34, roughness: 0.9 }); // «трава» зверху, як фарбують мініатюри
const cache = new Map();
function loadModel(key) {
  if (!cache.has(key)) {
    cache.set(key, loader.loadAsync(figUrl(key)).then((g) => {
      g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      // Розмір міряємо в позі «стоїть» і по вершинах із кістками — звичайний bbox скелетних мешів бреше (поза прив'язки, масштаб ×100 у Quaternius)
      const idle = g.animations.find((c) => c.name === 'idle');
      if (idle) { const mx = new THREE.AnimationMixer(g.scene); mx.clipAction(idle).play(); mx.update(0); }
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.update(); });
      const box = new THREE.Box3().setFromObject(g.scene, true);
      return { scene: g.scene, clips: g.animations, h: Math.max(0.01, box.max.y - box.min.y), minY: box.min.y };
    }).catch((e) => { cache.delete(key); throw e; }));
  }
  return cache.get(key);
}

// Жива 3D-фігурка: { obj, update(dt), play(name) }
export async function makeModelFigure(key, scale = 1, ghost = false) {
  const m = await loadModel(key);
  const obj = cloneSkinned(m.scene);
  const k = (MODELS[key]?.[1] || 1.1) * scale / m.h;
  obj.scale.setScalar(k);
  obj.position.y = -m.minY * k;
  if (ghost) obj.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.45; } });
  const holder = new THREE.Group();
  // Як справжня мініатюра: стоїть на круглій підставці з фаскою
  const r = 0.34 * Math.max(0.75, Math.min(scale, 3.4));
  const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r, BASE_H, 32), BASE_MAT);
  base.position.y = BASE_H / 2;
  base.castShadow = base.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.004, 32), BASE_TOP);
  top.position.y = BASE_H + 0.002;
  obj.position.y += BASE_H;
  holder.add(base, top, obj);
  const mixer = new THREE.AnimationMixer(obj);
  const acts = Object.fromEntries(m.clips.map((c) => [c.name, mixer.clipAction(c)]));
  let cur = null;
  const play = (name, once = false) => {
    const a = acts[name] || (name === 'cast' && acts.attack) || acts.idle;
    if (!a) return;
    if (once) { a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = name === 'death'; } else a.setLoop(THREE.LoopRepeat, Infinity);
    if (cur && cur !== a) cur.crossFadeTo(a.reset().play(), 0.2, false); else a.play();
    cur = a;
  };
  mixer.addEventListener('finished', (e) => { if (e.action !== acts.death) play('idle'); });
  if (acts.idle) acts.idle.time = Math.random() * acts.idle.getClip().duration; // щоб не дихали в унісон
  play('idle');
  return { obj: holder, height: (MODELS[key]?.[1] || 1.1) * scale + BASE_H, update: (dt) => mixer.update(dt), play, dispose: () => mixer.stopAllAction() };
}

/* ---------- Плитки Dungeon Crawl ---------- */
let atlas = null;
function loadAtlas() {
  atlas ||= Promise.all([
    fetch(ATLAS_JSON).then((r) => r.json()),
    new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = ATLAS_PNG; }),
  ]).then(([map, img]) => ({ map, img })).catch((e) => { atlas = null; throw e; });
  return atlas;
}
// Піксельна плитка → велике полотно з білим контуром (як вирізана фігурка)
export async function drawTile(name) {
  const { map, img } = await loadAtlas();
  const r = map[name];
  if (!r) throw new Error('no tile ' + name);
  const [x, y, w, h] = r;
  const FW = 256, FH = 384, k = Math.floor(Math.min((FW - 24) / w, (FH - 24) / h));
  const c = makeCanvas(FW, FH), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(img, x, y, w, h, (FW - w * k) / 2, FH - 12 - h * k, w * k, h * k);
  return outlineCanvas(c, 7, '#ffffff');
}

/* ---------- Плоска дерев'яна фігурка ---------- */
// Текстура дерева для обводки мальованих фігурок: теплі волокна з легкими хвилями
let woodRim = null;
export function woodTexture() {
  if (woodRim) return woodRim;
  const c = makeCanvas(96, 96), g = c.getContext('2d');
  g.fillStyle = '#a0703f'; g.fillRect(0, 0, 96, 96);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const x0 = rnd() * 96, amp = 1 + rnd() * 3, ph = rnd() * 6.28, l = rnd();
    g.strokeStyle = l < 0.55 ? `rgba(92,58,28,${0.25 + rnd() * 0.35})` : `rgba(214,166,110,${0.2 + rnd() * 0.3})`;
    g.lineWidth = 0.6 + rnd() * 1.6;
    for (const dx of [-96, 0, 96]) {
      g.beginPath();
      for (let y = -4; y <= 100; y += 4) { const x = x0 + dx + Math.sin((y / 96) * 6.283 * 2 + ph) * amp; y === -4 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke();
    }
  }
  return (woodRim = c);
}
const WOOD = new THREE.MeshLambertMaterial({ color: 0x9a6b3f });
const WOOD_DARK = new THREE.MeshLambertMaterial({ color: 0x6e4a2a });
// Силует картинки → маска для торця (той самий контур, залитий деревом)
function edgeTexture(canvas) {
  const c = makeCanvas(canvas.width, canvas.height), g = c.getContext('2d');
  g.drawImage(canvas, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#8a5d34';
  g.fillRect(0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// Повертає { obj, height, pick } — фігурка стоїть на дерев'яній підставці, малюнок наклеєно з обох боків
export function makeWoodenFigure(canvas, hgt, s = 1, ghost = false, pixel = false) {
  const w = (hgt * canvas.width) / canvas.height;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (pixel) { tex.magFilter = THREE.NearestFilter; }
  tex.anisotropy = 8;
  const face = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.FrontSide, transparent: ghost, opacity: ghost ? 0.45 : 1 });
  const back = face.clone();
  back.side = THREE.BackSide; // ззаду той самий силует, малюнок — дзеркально (як крізь дощечку), тож торець не вилазить
  const edgeMat = new THREE.MeshLambertMaterial({ map: edgeTexture(canvas), alphaTest: 0.5, side: THREE.DoubleSide, transparent: ghost, opacity: ghost ? 0.45 : 1 });
  const geo = new THREE.PlaneGeometry(w, hgt);
  geo.translate(0, hgt / 2 + 0.05, 0);
  const g = new THREE.Group();
  const T = 0.045; // товщина дощечки
  const front = new THREE.Mesh(geo, face); front.position.z = T / 2;
  const rear = new THREE.Mesh(geo, back); rear.position.z = -T / 2;
  front.castShadow = true;
  g.add(front, rear);
  for (let i = 1; i < 6; i++) { const e = new THREE.Mesh(geo, edgeMat); e.position.z = -T / 2 + (T * i) / 6; g.add(e); }
  // Підставка: дерев'яний диск із прорізом
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * s, 0.33 * s, 0.07, 28), WOOD);
  stand.position.y = 0.035;
  stand.castShadow = stand.receiveShadow = true;
  const slot = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * 0.7, 0.5 * s), 0.03, 0.09), WOOD_DARK);
  slot.position.y = 0.075;
  g.add(stand, slot);
  return { obj: g, height: hgt + 0.05, pick: front, fixed: true };
}
