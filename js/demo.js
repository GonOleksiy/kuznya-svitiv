// Готова сцена «Бій на мосту» і короткі підказки до неї: три дії — і новачок уже грав.
// Тексти одразу трьома мовами, тож у словники їх додавати не треба.
import { lang } from './langpick.js';
import { generateMap } from './mapgen.js';

const L = (en, ru, uk) => ({ en, ru, uk }[lang]);

// Ліс зі струмком і мостом; дерева перед камерою прибираємо, щоб не затуляли бій
export function demoMap() {
  const base = { theme: 'forest', width: 28, height: 20, seed: 'demo2', style: 'classic', image: null };
  const g = generateMap(base);
  const props = g.props.filter((p) => !(p.y >= 11 && p.y <= 15 && p.x >= 4 && p.x <= 20 && !/mushroom|flower|grass/.test(p.type)));
  return { ...base, base: 'forest', cells: [...g.cells], props, heights: g.heights || null, elev: g.elev ? [...g.elev] : null, spawn: g.spawn };
}
// Куди дивиться камера: міст і табір за ним
export const DEMO_VIEW = { x: 12.5, y: 9.5, phi: 54, theta: 24, radius: 19 };
export const DEMO_AIM = { x: 16.5, y: 10 }; // сюди радимо кинути вогняну кулю
const BRIDGE = { x: 12.5, y: 9.5 };

const hero = (name, icon, cls, x, y, hp, ac, init, atk, extra = {}) => ({ name, icon, cls, kind: 'hero', size: 'medium', x, y, hp, maxHp: hp, ac, initBonus: init, speed: 30, atk, charLevel: 5, ...extra });
const foe = (name, en, icon, x, y, hp, ac, init, atk, extra = {}) => ({ name, en, icon, kind: 'monster', size: 'medium', x, y, hp, maxHp: hp, ac, initBonus: init, speed: 30, atk, ai: true, ...extra });

export function demoTokens() {
  const gob = L('Goblin', 'Гоблин', 'Гоблін');
  const cut = { name: L('Scimitar', 'Скимитар', 'Скімітар'), hit: 4, dmg: '1d6+2' };
  // Порядок у списку — це й черга ходів
  return [
    hero(L('Mira', 'Мира', 'Міра'), 'wizard', 'wizard', 7, 8, 27, 12, 2, { name: L('Staff', 'Посох', 'Посох'), hit: 2, dmg: '1d6' },
      { color: '#6f7cff', spells: ['fireBolt', 'magicMissile', 'web', 'fireball'], spellDC: 15, spellAtk: 7, castMod: 4, slotsMax: [4, 3, 2] }),
    hero(L('Borin', 'Борин', 'Борін'), 'warrior', 'fighter', 9, 9, 49, 18, 1, { name: L('Longsword', 'Длинный меч', 'Довгий меч'), hit: 7, dmg: '1d8+4' }, { color: '#d9a441' }),
    foe(L('Ogre', 'Огр', 'Огр'), 'Ogre', 'ogre', 16, 10, 59, 11, -1, { name: L('Greatclub', 'Дубина', 'Дубина'), hit: 6, dmg: '2d8+4' }, { size: 'large', speed: 40 }),
    foe(L('Bugbear', 'Багбир', 'Багбер'), 'Bugbear', 'goblin', 16, 8, 27, 16, 2, { name: L('Morningstar', 'Моргенштерн', 'Моргенштерн'), hit: 4, dmg: '2d8+2' }),
    hero(L('Father Osric', 'Отец Осрик', 'Отець Осрік'), 'cleric', 'cleric', 6, 9, 38, 18, 0, { name: L('Mace', 'Булава', 'Булава'), hit: 4, dmg: '1d6+1' },
      { color: '#e8e2c8', spells: ['sacredFlame', 'cureWounds', 'healingWord'], spellDC: 15, spellAtk: 7, castMod: 4, slotsMax: [4, 3, 2] }),
    hero(L('Shade', 'Тень', 'Тінь'), 'rogue', 'rogue', 8, 8, 38, 15, 4, { name: L('Shortbow', 'Короткий лук', 'Короткий лук'), hit: 7, dmg: '1d6+4', ranged: true }, { color: '#4fae7a' }),
    ...[[14, 8], [14, 9], [15, 8], [15, 9]].map(([x, y], i) => foe(`${gob} ${i + 1}`, 'Goblin', 'goblin', x, y, 7, 15, 2, cut)),
  ];
}

const TXT = {
  step: (n) => L(`Step ${n} of 3`, `Шаг ${n} из 3`, `Крок ${n} з 3`),
  skip: L('Skip the tips', 'Без подсказок', 'Без підказок'),
  s1: [L('Goblins hold the bridge', 'Гоблины заняли мост', 'Гобліни зайняли міст'), L('It is Mira’s turn, and she knows Fireball.', 'Ход Миры, и она знает «Огненный шар».', 'Хід Міри, і вона знає «Вогняну кулю».'), L('Cast Fireball', 'Огненный шар', 'Вогняна куля')],
  s1b: [L('Now click the goblins', 'Теперь нажми на гоблинов', 'Тепер натисни на гоблінів'), L('Aim at the glowing mark across the bridge.', 'Целься в светящуюся метку за мостом.', 'Цілься в сяйливу мітку за мостом.')],
  s2: [L('Move Borin to the bridge', 'Поставь Борина на мост', 'Постав Боріна на міст'), L('Drag the fighter with the shield onto the mark. Drag empty ground to turn the view.', 'Перетащи бойца со щитом на метку. Потяни за пустое место, чтобы повернуть вид.', 'Перетягни бійця зі щитом на мітку. Потягни порожнє місце, щоб повернути вид.')],
  s3: [L('Let the enemies answer', 'Пусть враги ответят', 'Хай вороги дадуть відповідь'), L('The site moves the monsters and rolls their dice.', 'Сайт сам ходит за монстров и бросает за них кубики.', 'Сайт сам ходить за монстрів і кидає за них кубики.'), L('End turn', 'Закончить ход', 'Завершити хід')],
  s3b: [L('The enemies are moving', 'Враги ходят', 'Вороги ходять'), L('Watch the table and the dice log.', 'Смотри на стол и на журнал бросков.', 'Дивись на стіл і на журнал кидків.')],
  end: [L('That was your first battle', 'Это был твой первый бой', 'Це був твій перший бій'), L('Play it to the end, or make something of your own:', 'Доиграй его или сделай что-то своё:', 'Дограй його або зроби щось своє:')],
  hero: L('Create a hero', 'Создать героя', 'Створити героя'), map: L('Make a map', 'Сделать карту', 'Зробити карту'), friends: L('Invite friends', 'Позвать друзей', 'Покликати друзів'), stay: L('Play on', 'Играть дальше', 'Грати далі'),
  guest: L('Demo table. Your own scene is safe.', 'Пробный стол. Твоя сцена цела.', 'Пробний стіл. Твоя сцена ціла.'), back: L('Back to my table', 'К моему столу', 'До мого столу'),
};

// Плашка для тих, у кого вже є свій стіл: пробна сцена його не зачіпає
export function guestPill(host, onBack) {
  const p = document.createElement('div');
  p.id = 'demo-pill';
  p.dataset.noTr = '';
  p.innerHTML = `<span>${TXT.guest}</span><button>${TXT.back}</button>`;
  p.querySelector('button').addEventListener('click', onBack);
  host.append(p);
  return p;
}

// api: { cast(), endTurn(), view(), mark(x, y), foesLeft(), open(tab), done() }
export function startCoach(host, api) {
  const box = document.createElement('div');
  box.id = 'coach';
  box.dataset.noTr = '';
  box.setAttribute('aria-live', 'polite');
  host.append(box);
  document.body.classList.add('kz-coach');
  let step = '', markT = 0, waitT = 0;
  const point = (p) => { clearInterval(markT); if (!p) return; api.mark(p.x, p.y); markT = setInterval(() => api.mark(p.x, p.y), 1600); };
  const show = (s, n, [h, p, btn], onBtn) => {
    step = s;
    box.innerHTML = `<div class="co-n">${TXT.step(n)}</div><h3>${h}</h3><p>${p}</p><div class="co-b">${btn ? `<button class="primary co-go">${btn}</button>` : ''}<button class="co-skip">${TXT.skip}</button></div>`;
    box.querySelector('.co-go')?.addEventListener('click', onBtn);
    box.querySelector('.co-skip').addEventListener('click', stop);
  };
  function stop() {
    clearInterval(markT); clearTimeout(waitT);
    box.remove();
    step = 'off';
    document.body.classList.remove('kz-coach');
    api.done();
  }
  const one = () => { point(null); show('s1', 1, TXT.s1, () => { show('s1b', 1, TXT.s1b); point(api.aim); api.cast(); }); };
  const two = () => { show('s2', 2, TXT.s2); point(BRIDGE); };
  const three = () => { point(null); show('s3', 3, TXT.s3, () => { show('s3b', 3, TXT.s3b); waitT = setTimeout(end, 30000); api.endTurn(); }); };
  function end() {
    if (step === 'end' || step === 'off') return;
    clearTimeout(waitT); point(null);
    step = 'end';
    api.view();
    box.innerHTML = `<h3>${TXT.end[0]}</h3><p>${TXT.end[1]}</p><div class="co-b"><button class="primary" data-o="heroes">${TXT.hero}</button><button data-o="map">${TXT.map}</button><button data-o="scene">${TXT.friends}</button><button data-o="fight">${TXT.stay}</button></div>`;
    box.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => { stop(); api.open(b.dataset.o); }));
  }
  one();
  return {
    stop,
    // Події столу: cast — заклинання спрацювало; cancel — прицілювання скасували; move — фігурку поставили; turn — хід перейшов
    on(ev, t) {
      if (ev === 'cast' && step.startsWith('s1')) { point(null); waitT = setTimeout(two, 1900); step = 'pause'; } else if (ev === 'cancel' && step === 's1b') one();
      else if (ev === 'move' && step === 's2') three();
      else if (step === 's3b' && ((ev === 'turn' && t && !t.ai) || ev === 'over')) { clearTimeout(waitT); waitT = setTimeout(end, 500); }
    },
  };
}
