import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { generateMap, layoutToMap, castleLayout, makeRng, T, WALKABLE, THEMES, KEY_COLORS } from './mapgen.js';
import { CITY_KINDS, CITY_SIZE, RELIEFS, PURPOSES, genHouse, HOUSE_TYPES, buildingLabel } from './citygen.js';
import { PROVIDERS, FREE_AIS, getEnabled, setEnabled, generateLayout, getApiKey, setApiKey, buildChatPrompt, parseLayoutText, askFreeText } from './ai.js';
import { Board } from './board.js';
import { loadPropModels, onKitLoaded, getCatalog, kitsReady, footprint, KEY_HEX } from './props3d.js';
import { Music, MOODS, FLAVORS } from './music.js';
import { createTravel } from './travel.js';
import { MAP_STYLES, STYLE_LIGHT } from './maprender.js';
import { ICONS, SIZES, KINDS, drawFigure, drawFromImage, drawLabel, labelFontReady } from './tokens.js';
import { MODELS, FIG_CREDIT, isCartoonModel, figureSpec, USE_3D, makeModelFigure, makeWoodenFigure, drawTile, artUrl } from './figures.js';
import { rollFormula, describeRoll } from './dice.js';
import * as store from './storage.js';
import { ART_AIS, ART_STYLES, getArtStyle, setArtStyle, paintCharacter, smartCutout, recutDataURL } from './art.js';
import { libAll, libPut, libDelete, mapsList, mapGet, mapPut, mapDelete, sheetsAll, sheetPut, sheetDelete } from './library.js';
import { openBuilder, builderPortrait, sheetSummary, sheetToToken, computeSheet, cleanSheet, openSheetView, sheetSnapshot } from './charbuild.js';
import { SRD_CREDIT, AB } from './srd.js';
import { SPELLS, SPELL, DMG_TYPES } from './spells.js';
import { SpellFX, inShape } from './spellfx.js';
import { FIELD_PRESETS, FIELD_SAVES, cleanField } from './fields.js';
import { CONDITIONS, COND, condSvg, cleanConds } from './conditions.js';
import { randomName } from './names.js';
import { sideOf, gap, bestAttack, critFormula, canSee, planMove, botPlan, aiPrompt, parsePlan } from './aiplayer.js';
import { aiLangWord, tr } from './i18n.js';
import { Backdrop } from './backdrop.js';
import { demoMap, demoTokens, startCoach, guestPill, DEMO_VIEW, DEMO_AIM } from './demo.js';
import { openGuide } from './guide.js';
import { RULES, COST, revMax, revEnsure, revStartTurn, revRegen, revRest, spellCost, revBadge, rvOf, rvPanelHtml, rvSaveForm, useSkill, skillCost, sanitizeRv, STATE_PRESETS, rid, STATS, revMods, revInitStats, revAC, revTrain, revPassDays, grantTemp, learning, revRollFormula, SKILL_TPL, ITEM_TPL, revQuickHtml, SKILL_KITS, revQuickList, REV_ENV } from './reverse.js';
import { Net, hashStr } from './net.js';
import { Marks, nameColor } from './marks.js';
import { FogLayer, computeVisible, emptyExplored, mergeExplored, setExploredRect } from './fog.js';
import { Weather, mountWeatherDial, weatherOf, weatherHint, WEATHERS, sunElev, fmtHour } from './weather.js';
import { buildRoofs, roofAt, houseLevels } from './roofs.js';
import { Puddles } from './puddles.js';
import { Smoke } from './smoke.js';
import { HIDDEN_LAYER } from './batch.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Math.random().toString(36).slice(2, 10);
const randomSeed = () => Math.random().toString(36).slice(2, 8);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtMod = (n) => (n ? (n > 0 ? `+${n}` : `${n}`) : '');

/* ================= Сцена і камера ================= */
const stage = $('#stage');
// Якщо браузер вимкнув 3D (після збою відеокарти Chrome блокує WebGL для сайту) — пояснюємо, що робити
function noWebGL(e) {
  console.error(e);
  const gl = document.documentElement.lang, ru = gl === 'ru';
  const d = document.createElement('div');
  d.className = 'gl-fail';
  d.innerHTML = gl === 'en' ? '<h2>3D graphics unavailable</h2><p>The browser has turned off 3D for this site, usually after a graphics card crash.</p><ol><li>Type <b>chrome://restart</b> in the address bar (<b>edge://restart</b> in Edge) and press Enter. The browser restarts completely and your tabs come back. This is usually enough.</li><li>If that did not help, restart your computer.</li><li>Still not working? Turn on <b>“Use graphics acceleration when available”</b> in the browser settings and restart it.</li><li>Update your graphics card driver.</li></ol><p>Your maps, heroes and scene are saved. Nothing is lost.</p><button onclick="location.reload()">Try again</button>'
    : ru ? '<h2>3D-графика недоступна</h2><p>Браузер отключил 3D для этого сайта — обычно после сбоя видеокарты.</p><ol><li>Введите в адресной строке <b>chrome://restart</b> (в Edge — <b>edge://restart</b>) и нажмите Enter — браузер перезапустится полностью, вкладки вернутся. Обычно этого достаточно.</li><li>Не помогло — перезагрузите компьютер.</li><li>Если не помогло — в настройках браузера включите <b>«Использовать аппаратное ускорение»</b> и перезапустите его.</li><li>Обновите драйвер видеокарты.</li></ol><p>Ваши карты, герои и сцена сохранены — ничего не потеряно.</p><button onclick="location.reload()">Попробовать снова</button>'
    : '<h2>3D-графіка недоступна</h2><p>Браузер вимкнув 3D для цього сайту — зазвичай після збою відеокарти.</p><ol><li>Введіть в адресному рядку <b>chrome://restart</b> (в Edge — <b>edge://restart</b>) і натисніть Enter — браузер перезапуститься повністю, вкладки повернуться. Зазвичай цього досить.</li><li>Не допомогло — перезавантажте комп’ютер.</li><li>Якщо не допомогло — у налаштуваннях браузера ввімкніть <b>«Використовувати апаратне прискорення»</b> і перезапустіть його.</li><li>Оновіть драйвер відеокарти.</li></ol><p>Ваші карти, герої й сцена збережені — нічого не втрачено.</p><button onclick="location.reload()">Спробувати знову</button>';
  d.dataset.noTr = '';
  document.getElementById('stage')?.append(d);
  window.kzWelcome?.close(); // пояснення має бути видно, а не вітрину
  throw e;
}
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch (e) { noWebGL(e); }
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.prepend(renderer.domElement);
// Браузер може «скинути» 3D (збій відеодрайвера, забагато вкладок з 3D) — тоді карта стає порожньою.
// Сцена зберігається постійно, тож просто перезавантажуємо сторінку, щойно 3D повернеться (або за 4 с).
renderer.domElement.addEventListener('webglcontextlost', () => {
  try { toast('Відеокарта скинула 3D — відновлюю карту…', true); } catch { /* toast ще не готовий */ }
  // Не частіше разу на хвилину — щоб не зациклитися, якщо 3D не повертається
  let last = 0;
  try { last = +sessionStorage.getItem('kuznya-gl-reload') || 0; } catch { /* нема сховища */ }
  if (Date.now() - last < 60000) return;
  try { sessionStorage.setItem('kuznya-gl-reload', String(Date.now())); } catch { /* нема сховища */ }
  setTimeout(() => location.reload(), 4000);
});
renderer.domElement.addEventListener('webglcontextrestored', () => location.reload());

const scene = new THREE.Scene();
scene.matrixAutoUpdate = false; // сцена не рухається: інакше щокадру перераховуються матриці всіх тисяч предметів
scene.background = new THREE.Color(0x0d0906);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 600);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.09;
controls.maxPolarAngle = Math.PI / 2 - 0.06;
controls.minDistance = 2;
controls.maxDistance = 200;
controls.screenSpacePanning = false;
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

const hemi = new THREE.HemisphereLight(0xfff4e0, 0x302840, 1.2);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(8, 20, 6);
sun.castShadow = true;
scene.add(sun, sun.target);

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  // Під вітриною текст ліворуч (на телефоні — знизу), тож сцену зсуваємо у вільне місце
  if (window.kzWelcome?.active) { const wide = w > 760; camera.setViewOffset(w, h, wide ? -w * 0.2 : 0, wide ? 0 : h * 0.2, w, h); } else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
resize();

const board = new Board(scene, renderer);
// Місто під другими поверхами (лише показ) і висота другого поверху
let bgBoard = null;
const STOREY = 1.38;
// Висота землі під точкою з урахуванням того, що поверх над містом піднято
const boardH = (x, z) => board.heightAt(x, z) + (board.yOff || 0);
board.sun = sun;
// 🌦️ Погода й час доби (state.weather) — діє на світло, опади, туман
const weather = new Weather({ scene, hemi, sun, board, camera, target: () => controls.target, mobile: matchMedia('(max-width: 760px)').matches });
const backdrop = new Backdrop(scene); // стіл під картою й тло
let map = null;

/* ---------- Плавні рухи камери ---------- */
let camAnim = null;
function animateCamera(target, phi, theta, radius, ms = 450) {
  const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  let dTheta = theta - from.theta;
  dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
  camAnim = {
    t0: performance.now(), ms: Math.max(1, ms),
    fromTarget: controls.target.clone(), toTarget: target.clone(),
    from, to: { phi, theta: from.theta + dTheta, radius },
  };
}
function stepCamera() {
  if (!camAnim) return;
  const k = clamp((performance.now() - camAnim.t0) / camAnim.ms, 0, 1);
  const e = 1 - Math.pow(1 - k, 3);
  const { from, to } = camAnim;
  controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, e);
  const sph = new THREE.Spherical(
    from.radius + (to.radius - from.radius) * e,
    from.phi + (to.phi - from.phi) * e,
    from.theta + (to.theta - from.theta) * e,
  );
  camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
  if (k >= 1) camAnim = null;
}
function currentSpherical() {
  return new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
}
function fitDistance() { return Math.max(map.width, map.height) * 1.05 + 4; }

function setView(name, instant = false) {
  const cur = currentSpherical();
  const deg = THREE.MathUtils.degToRad;
  const origin = new THREE.Vector3();
  switch (name) {
    case 'top': animateCamera(controls.target, 0.0001, cur.theta, cur.radius); break;
    case 'iso': animateCamera(controls.target, deg(52), cur.theta, cur.radius); break;
    case 'side': animateCamera(controls.target, deg(76), cur.theta, cur.radius); break;
    case 'fit': animateCamera(origin, cur.phi, cur.theta, fitDistance()); break;
    case 'reset': animateCamera(origin, deg(50), deg(20), fitDistance(), instant ? 1 : 450); break;
  }
}
function rotateView(degAmount) {
  const cur = currentSpherical();
  animateCamera(controls.target, cur.phi, cur.theta + THREE.MathUtils.degToRad(degAmount), cur.radius, 350);
}
camera.position.set(0, 20, 20);

/* ================= Стан ================= */
function defaultState() {
  return {
    map: { theme: 'dungeon', width: 30, height: 20, seed: randomSeed(), image: null },
    wallHeight: 0.8,
    props3d: true,
    grid: true,
    tokens: [],
    init: { order: [], turn: 0, round: 0 },
    rules: 'srd', // 'reverse' — ОД, ОР і мана
    fog: { on: false, auto: true, radius: 12 },
    zones: [],
    musicMood: 'auto',
  };
}
const savedScene = await store.load();
const bootDemo = !!window.kzWelcome?.active || document.documentElement.classList.contains('kz-demo');
let guest = bootDemo; // пробна сцена ще не збережена: свій стіл людини (якщо є) лишається як був
let coach = null;
let state = bootDemo ? { ...defaultState(), map: demoMap() } : savedScene || defaultState();
state = { ...defaultState(), ...state };
let selectedId = null;

// Поверхи: старі сцени без поверхів отримують один «Поверх 1»
let viewLevel = 0;
function ensureLevels(s) {
  if (!Array.isArray(s.levels) || !s.levels.length) s.levels = [{ id: uid(), name: 'Поверх 1', map: s.map }];
  s.level = clamp(s.level | 0, 0, s.levels.length - 1);
  for (const t of s.tokens) t.level = clamp(t.level ?? s.level, 0, s.levels.length - 1);
}
ensureLevels(state);
viewLevel = state.level;
state.map = state.levels[viewLevel].map;

// Мультиплеєр (обробники описані нижче, у розділі «Мультиплеєр»)
const net = new Net({
  onClientJoin: (...a) => onClientJoin(...a),
  onClientLeave: (...a) => onClientLeave(...a),
  onClientMessage: (...a) => onClientMessage(...a),
  onHostMessage: (msg) => onHostMessage(msg),
  onClosed: (reason) => onNetClosed(reason),
  onReconnecting: () => { netStatus('Зв\'язок із майстром обірвався — перепідключаюсь…', 'busy'); toast('Зв\'язок обірвався — перепідключаюсь…', true); },
  onReconnected: () => { netStatus(''); toast('Знову в грі'); },
});

let saveTimer = null, saveFailed = false;
// Збереження не вдалося — не тост на 2 секунди, а значок, що висить, доки наступне збереження не пройде
async function flushSave() {
  clearTimeout(saveTimer); saveTimer = null;
  const ok = await store.save(state);
  if (ok === saveFailed) return;
  saveFailed = !ok;
  let b = document.getElementById('save-fail');
  if (!ok && !b) {
    b = document.createElement('div');
    b.id = 'save-fail';
    b.textContent = 'Сцену не збережено — зроби «Експорт» у вкладці «Гра», щоб не втратити';
    document.body.appendChild(b);
  }
  if (b) b.hidden = ok;
}
// Закривають вкладку чи ховають застосунок — дописуємо відкладене збереження одразу
addEventListener('pagehide', () => { if (saveTimer) flushSave(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && saveTimer) flushSave(); });
function save() {
  if (net.role === 'client') return; // гравець бачить сцену майстра, у себе її не зберігає
  if (guest) { if (net.role === 'host') scheduleBroadcast(); return; }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 300);
  if (net.role === 'host') scheduleBroadcast();
}

/* ================= Карта ================= */
const imgCache = new Map();
function loadImage(src) {
  if (!imgCache.has(src)) {
    imgCache.set(src, new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = src;
    }));
  }
  return imgCache.get(src);
}

// Готові дані карти (клітинки + предмети) з її опису: намальована, від ШІ або за зерном генератора
function computeMap(m) {
  const noTaken = (props) => (m.taken?.length ? props.filter((p) => !(p.type === 'key' && m.taken.includes(`${p.x},${p.y}`))) : props);
  if (m.cells) {
    return {
      width: m.width, height: m.height, theme: m.base || 'dungeon', style: m.style, seed: m.seed || 'custom',
      cells: m.cells, props: noTaken(m.props || []), heights: m.heights || null, elev: m.elev || null, tone: m.tone || null, win: m.win || null, spawn: m.spawn || { x: m.width >> 1, y: m.height >> 1 },
      locks: m.locks || {}, round: m.round || null, crenel: m.crenel || null, gates: m.gates || null, wtowers: m.wtowers || null,
    };
  }
  if (m.theme === 'ai' && m.layout) { const a = layoutToMap(m.layout, m.width, m.height); return { ...a, props: noTaken(a.props), style: m.style }; }
  if (m.theme === 'image' || m.theme === 'ai') m.theme = 'dungeon';
  const g = generateMap(m);
  m.width = g.width; m.height = g.height;
  return { ...g, props: noTaken(g.props), style: m.style };
}

async function buildMap(resetCamera) {
  if (typeof selectPropObj === 'function') selectPropObj(null, true);
  state.levels[viewLevel].map = state.map;
  const m = state.map;
  board.props3d = state.props3d !== false;
  applyStyleLight(m.style);
  if (m.theme === 'image' && m.image) {
    const img = await loadImage(m.image);
    const cells = new Array(m.width * m.height).fill(T.FLOOR);
    map = { width: m.width, height: m.height, theme: 'image', seed: 'img', cells, props: [], spawn: { x: m.width >> 1, y: m.height >> 1 } };
    board.build(map, img);
  } else {
    map = computeMap(m);
    board.doorState = m.doors || {};
    // Другі поверхи будинків — над містом: унизу видно місто (стіни першого поверху до перекриття),
    // а поверх стоїть на висоті другого поверху кожного будинку
    const lv = state.levels[viewLevel];
    let gi = -1;
    if (lv?.houses && !lv.basement) for (let i = viewLevel - 1; i >= 0; i--) if (!state.levels[i].houses && !state.levels[i].basement) { gi = i; break; }
    if (gi >= 0) {
      const g = computeMap(state.levels[gi].map);
      bgBoard ||= new Board(scene, renderer);
      bgBoard.props3d = state.props3d !== false;
      bgBoard.cutH = STOREY;
      bgBoard.build(g);
      bgBoard.setWallHeight(state.wallHeight);
      const cut = new Set();
      for (let i = 0; i < g.width * g.height; i++) if (bgBoard.levelH?.[i] > 0) cut.add(i);
      bgBoard.setCut(cut);
      const el = new Float32Array(map.width * map.height);
      for (let i = 0; i < el.length; i++) {
        const b0 = bgBoard.levelBase?.[i];
        el[i] = map.cells[i] !== T.VOID && b0 !== undefined && !Number.isNaN(b0) ? b0 : g.elev?.[i] || 0;
      }
      map = { ...map, elev: Array.from(el) };
      board.overlay = true; board.yOff = STOREY;
    } else {
      bgBoard?.clear();
      board.overlay = false; board.yOff = 0;
    }
    board.build(map);
    board.group.position.y = board.yOff;
    board.group.updateMatrix();
    board.group.updateMatrixWorld(true);
  }
  board.setWallHeight(state.wallHeight);
  board.setGridVisible(state.grid);
  // 🏠 Дахи над будинками вуличної карти
  board.roofs = map.cells && !board.overlay ? buildRoofs({ ...map, roofs: state.map.roofs, city: state.map.city, style: map.style || state.map.style }, board) : null;
  if (board.roofs?.userData.list.length) board.group.add(board.roofs); else board.roofs = null;
  // 💧 Калюжі (зникають разом з group при перебудові)
  const pdl = map.cells ? puddles.build({ ...map, roofs: state.map.roofs }, board) : null;
  if (pdl) board.group.add(pdl);
  // Дим із коминів
  smoke.build(board.roofs, board.group);
  // Які предмети стоять у якій будівлі: під дахом їх не малюємо (менше роботи відеокарті)
  if (board.roofs) for (const o of board.propObjects || []) {
    const c = o.userData.cell;
    o.userData.roofOf = c && map.cells?.[c.y * map.width + c.x] === T.FLOOR ? roofAt(board.roofs, c.x, c.y) : null;
  }
  roofSig = '';
  weather.fit(map.width, map.height);
  { const b = board.overlay && bgBoard?.map ? bgBoard : board; backdrop.fit(b.map.width, b.map.height, b.slabBottom ?? -0.53); }
  board.group.updateMatrixWorld(true);
  if (typeof ghostIllusionProps === 'function') ghostIllusionProps();
  syncLevelTokens();
  renderLevels();
  for (const t of state.tokens.filter((o) => (o.level ?? 0) === viewLevel)) {
    t.x = clamp(t.x, 0, map.width - occ(t));
    t.y = clamp(t.y, 0, map.height - occ(t));
    const v = views.get(t.id);
    if (v) v.target.copy(tokenWorld(t));
  }
  // мультяшні 3D-монстри є лише на «Мультяшній» карті — після зміни стилю переставляємо фігурки
  const cartoon = state.map?.style === 'cartoon';
  if (cartoon !== figCartoon) { figCartoon = cartoon; for (const t of state.tokens) if ((t.level ?? 0) === viewLevel) upsertTokenView(t); }
  controls.maxDistance = fitDistance() * 2.5;
  if (resetCamera) setView('reset', true);
  renderLore();
  renderCityInfo();
  fogRev++;
  renderZones();
  renderMarks();
}

// Після зміни карти переносимо всіх персонажів на вільні прохідні клітинки
function relocateTokens() {
  const all = state.tokens;
  const placed = all.filter((t) => (t.level ?? 0) !== viewLevel);
  for (const t of all.filter((o) => (o.level ?? 0) === viewLevel)) {
    state.tokens = placed;
    const p = findFreeCell(occ(t));
    t.x = p.x; t.y = p.y;
    placed.push(t);
  }
  state.tokens = all;
  for (const t of all) views.get(t.id)?.target.copy(tokenWorld(t));
}

/* ---------- Опис локації від ШІ ---------- */
function renderLore() {
  const layout = state.map.layout || null;
  $('#lore-panel').classList.toggle('hidden', !layout);
  if (!layout) return;
  $('#lore-name').textContent = layout.name || 'Локація';
  $('#lore-intro').textContent = layout.intro || '';
  const rooms = (layout.areas || []).map((a, i) => ({ a, i })).filter(({ a }) => a.label || a.notes);
  $('#lore-rooms').innerHTML = rooms.map(({ a, i }) =>
    `<li data-i="${i}"><b>${esc(a.label || 'Без назви')}</b>${a.notes ? `<div class="notes">${esc(a.notes)}</div>` : ''}</li>`).join('');
}
$('#lore-rooms').addEventListener('click', (e) => {
  const li = e.target.closest('li');
  focusArea(li && state.map.layout?.areas?.[+li.dataset.i]);
});
function focusArea(a) {
  if (!a || !a.w) return;
  const cur = currentSpherical();
  const target = new THREE.Vector3(a.x + a.w / 2 - map.width / 2, 0, a.y + a.h / 2 - map.height / 2);
  target.y = boardH(target.x, target.z);
  animateCamera(target, cur.phi, cur.theta, Math.min(cur.radius, Math.max(a.w, a.h) * 1.4 + 6));
}

/* ---------- 🏰 Місто й село ---------- */
fillSelect($('#city-kind'), Object.entries(CITY_KINDS).map(([k, v]) => [k, `${v} (${CITY_SIZE[k].join('×')})`]));
fillSelect($('#city-relief'), Object.entries(RELIEFS));
fillSelect($('#city-purpose'), [['auto', '🎯 Обере місцевість'], ...Object.entries(PURPOSES).map(([k, v]) => [k, `${v.icon} ${v.label}`])]);
fillSelect($('#city-style'), Object.entries(MAP_STYLES));
$('#city-kind').value = 'town';
$('#city-relief').value = 'hills';
const syncCityWalls = () => { $('#city-walls').checked = ['city', 'capital'].includes($('#city-kind').value); };
syncCityWalls();
$('#city-kind').addEventListener('change', syncCityWalls);
$('#city-seed-rand').addEventListener('click', () => { $('#city-seed').value = randomSeed(); });
// Після генерації міста: назва, вступ і список будівель (для вкладки й панелі опису)
function cityLayout() {
  const kind = state.map.city?.kind || 'town';
  const special = (map.areas || []).filter((a) => a.type !== 'house').length;
  const name = map.cityName || 'Поселення';
  const k = CITY_KINDS[kind] || 'Поселення';
  state.map.layout = {
    name: `${k} ${name}`,
    intro: `${k} ${name}${state.map.city?.walls ? ', оточене мурами з вежами' : ''}${state.map.city?.river ? ', стоїть над річкою' : ''}. ${map.cityIntro || ''} Помітних місць: ${special}.`.replace(/\s+/g, ' '),
    areas: map.areas || [],
  };
}
function renderCityInfo() {
  const m = state.map, lay = m.layout;
  const on = (m.theme === 'city' || !!m.city) && !!lay;
  $('#city-info').classList.toggle('hidden', !on);
  if (!on) return;
  $('#city-name').textContent = lay.name;
  $('#city-intro').textContent = lay.intro || '';
  $('#city-list').innerHTML = lay.areas.map((a, i) => `<li data-i="${i}"><b>${esc(a.label)}</b>${a.notes ? `<div class="notes">${esc(a.notes)}</div>` : ''}</li>`).join('');
}
$('#city-list').addEventListener('click', (e) => {
  const li = e.target.closest('li');
  focusArea(li && state.map.layout?.areas?.[+li.dataset.i]);
});
$('#city-build').addEventListener('click', async () => {
  await newLocation();
  const kind = $('#city-kind').value;
  const [w, h] = CITY_SIZE[kind];
  const seed = $('#city-seed').value.trim() || randomSeed();
  state.map = {
    theme: 'city', width: w, height: h, seed, image: null, style: $('#city-style').value,
    city: { kind, walls: $('#city-walls').checked, river: $('#city-river').checked, relief: $('#city-relief').value,
      purpose: $('#city-purpose').value === 'auto' ? undefined : $('#city-purpose').value, wallType: $('#city-wall-type').value },
  };
  resetFog();
  toast('🏰 Будую…');
  await new Promise((r) => setTimeout(r, 30));
  await buildMap(true);
  cityLayout();
  // Поверхи й підвали домів — одразу: у кожному домі сходи нагору й униз
  if (board.roofs) { await addHouseLevels(true); state.roofMode = 'on'; roofSig = ''; }
  renderLore();
  renderCityInfo();
  relocateTokens();
  syncMapForm();
  renderLevels();
  log(`🏰 ${esc(state.map.layout.name)}: ${map.width}×${map.height}, зерно «${esc(seed)}»`, 'info');
  save();
});

/* ---------- Генерація з ШІ ---------- */
const CLAUDE_HELP = 'Платно: console.anthropic.com → API Keys (потрібен поповнений баланс). Одна локація — кілька центів. Ключ зберігається лише в цьому браузері й іде тільки в Anthropic.';
const AI_PROVIDER_KEY = 'kuznya-svitiv.ai-provider';
fillSelect($('#ai-provider'), Object.entries(PROVIDERS).map(([k, v]) => [k, v.label]));
try { $('#ai-provider').value = localStorage.getItem(AI_PROVIDER_KEY) || 'free'; } catch { /* нема сховища */ }
if (!$('#ai-provider').value) $('#ai-provider').value = 'free';

// Список безкоштовних ШІ з ключами і перемикачами
function renderFreeAis() {
  const enabled = getEnabled();
  $('#free-ais').innerHTML = FREE_AIS.map((ai, i) => {
    const has = !!getApiKey(ai.id);
    const ready = enabled[ai.id] && (has || !ai.needsKey);
    const state = !enabled[ai.id] ? 'вимкнено' : ready ? '✔ готова' : 'потрібен ключ';
    return `<li data-id="${ai.id}">
      <div class="fa-head"><span class="num">${i + 1}.</span>
        <label class="check" style="margin:0"><input type="checkbox" class="fa-on" ${enabled[ai.id] ? 'checked' : ''}> ${esc(ai.name)}</label>
        <span class="fa-state ${ready ? 'ready' : ''}">${state}</span></div>
      <div class="fa-key">
        <input type="password" class="fa-input" autocomplete="off" placeholder="${esc(has ? '•••••••• (збережено)' : ai.keyPh)}">
        <button class="fa-save">Зберегти</button>${has ? '<button class="fa-clear" title="Стерти ключ">✖</button>' : ''}
      </div>
      <p class="note">${esc(ai.keyHelp)}</p>
    </li>`;
  }).join('');
}
$('#free-ais').addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (!li) return;
  const id = li.dataset.id;
  if (e.target.closest('.fa-save')) {
    const v = li.querySelector('.fa-input').value.trim();
    if (!v) return toast('Встав ключ у поле');
    setApiKey(id, v);
    toast('Ключ збережено в цьому браузері');
    renderFreeAis();
  } else if (e.target.closest('.fa-clear')) {
    setApiKey(id, '');
    renderFreeAis();
  }
});
$('#free-ais').addEventListener('change', (e) => {
  if (!e.target.classList.contains('fa-on')) return;
  setEnabled(e.target.closest('li').dataset.id, e.target.checked);
  renderFreeAis();
});

function syncAiMode() {
  const mode = PROVIDERS[$('#ai-provider').value].mode;
  $('#ai-chat-mode').classList.toggle('hidden', mode !== 'chat');
  $('#ai-key-mode').classList.toggle('hidden', mode === 'chat');
  $('#ai-free-settings').classList.toggle('hidden', mode !== 'free');
  $('#ai-settings').classList.toggle('hidden', mode !== 'paid');
  if (mode === 'free') {
    renderFreeAis();
    // Якщо ще немає жодного ключа — одразу показуємо, куди їх вставити
    $('#ai-free-settings').open = !FREE_AIS.some((a) => getApiKey(a.id));
  }
  if (mode === 'paid') {
    $('#ai-key-label').textContent = 'Ключ Anthropic API';
    $('#ai-key').placeholder = 'sk-ant-...';
    $('#ai-key-help').textContent = CLAUDE_HELP;
    $('#ai-key').value = getApiKey('claude') ? '••••••••' : '';
    $('#ai-settings').open = !getApiKey('claude');
  }
  aiStatus('');
}
$('#ai-provider').addEventListener('change', () => {
  try { localStorage.setItem(AI_PROVIDER_KEY, $('#ai-provider').value); } catch { /* нема сховища */ }
  syncAiMode();
});
syncAiMode();
$('#ai-key-save').addEventListener('click', () => {
  const v = $('#ai-key').value.trim();
  if (!v || v.startsWith('•')) return toast('Встав ключ у поле');
  setApiKey('claude', v);
  $('#ai-key').value = '••••••••';
  $('#ai-settings').open = false;
  toast('Ключ збережено в цьому браузері');
});
$('#ai-key-clear').addEventListener('click', () => {
  setApiKey('claude', '');
  $('#ai-key').value = '';
  toast('Ключ стерто');
});

function aiOptions() {
  return {
    description: $('#ai-prompt').value.trim(),
    width: clamp(parseInt($('#map-w').value, 10) || 30, 8, 80),
    height: clamp(parseInt($('#map-h').value, 10) || 20, 8, 80),
    withCreatures: $('#ai-creatures').checked,
  };
}

// Режим «будь-який чат»: копіюємо запит, користувач вставляє відповідь
let chatRequest = null;
$('#ai-copy').addEventListener('click', async () => {
  chatRequest = aiOptions();
  const text = buildChatPrompt(chatRequest);
  try {
    await navigator.clipboard.writeText(text);
    aiStatus('Запит скопійовано ✔ Встав його в чат ШІ (Ctrl+V), дочекайся відповіді й скопіюй її сюди.');
  } catch {
    $('#ai-answer').value = text;
    $('#ai-answer').select();
    aiStatus('Не вдалося скопіювати автоматично: запит у полі нижче — скопіюй його вручну (Ctrl+C), а потім заміни відповіддю ШІ.', 'err');
  }
});
$('#ai-build').addEventListener('click', async () => {
  const opts = chatRequest || aiOptions();
  try {
    const layout = parseLayoutText($('#ai-answer').value);
    if (!opts.withCreatures) layout.creatures = [];
    await applyLayout(layout, opts, 'з чату');
    $('#ai-answer').value = '';
  } catch (err) {
    aiStatus(err.message || String(err), 'err');
  }
});

function aiStatus(text, cls = '') {
  const el = $('#ai-status');
  el.className = `ai-status ${cls}`;
  el.textContent = text;
  el.classList.toggle('hidden', !text);
  updateBusy();
}

$('#ai-generate').addEventListener('click', async () => {
  const btn = $('#ai-generate');
  const opts = aiOptions();
  btn.disabled = true;
  const t0 = performance.now();
  try {
    const { layout, info } = await generateLayout($('#ai-provider').value, opts, (s) => aiStatus(s, 'busy'));
    const secs = Math.round((performance.now() - t0) / 1000);
    await applyLayout(layout, opts, `за ${secs} с · ${info}`);
  } catch (err) {
    aiStatus(err.message || String(err), 'err');
  } finally {
    btn.disabled = false;
  }
});

async function applyLayout(layout, { description, width, height }, info) {
  {
    // Істоти з попередньої ШІ-локації прибираємо; героїв і додані вручну фігурки лишаємо
    const aiHere = (o) => o.fromAi && (o.level ?? 0) === viewLevel;
    for (const t of state.tokens.filter(aiHere)) {
      removeTokenView(t.id);
      const idx = state.init.order.indexOf(t.id);
      if (idx >= 0) state.init.order.splice(idx, 1);
    }
    state.tokens = state.tokens.filter((o) => !aiHere(o));
    if (state.init.turn >= state.init.order.length) state.init.turn = 0;
    if (!state.init.order.length) state.init.round = 0;
    await newLocation();
    state.map = { theme: 'ai', width, height, seed: '', image: null, layout, prompt: description, style: $('#map-style').value };
    resetFog();
    await buildMap(true);
    relocateTokens();
    let added = 0;
    for (const c of layout.creatures || []) {
      const t = {
        id: uid(),
        name: c.name || 'Істота',
        kind: c.kind === 'npc' ? 'npc' : 'monster',
        icon: ICONS.some((i) => i.id === c.icon) ? c.icon : 'goblin',
        color: KINDS[c.kind === 'npc' ? 'npc' : 'monster'].color,
        size: SIZES[c.size] ? c.size : 'medium',
        hp: Math.max(0, c.hp | 0),
        maxHp: Math.max(0, c.hp | 0),
        initBonus: 0,
        img: null,
        fromAi: true,
        level: viewLevel,
        x: c.x | 0,
        y: c.y | 0,
      };
      // Є в бібліотеці істота з таким ім'ям (без номера: «Гоблін 2» → «Гоблін»)? Беремо її вигляд.
      const bare = (n) => n.toLowerCase().replace(/\s*\d+$/, '').trim();
      const lib = library.find((e) => bare(e.name) === bare(t.name));
      if (lib) Object.assign(t, { icon: lib.icon, color: lib.color, img: lib.img || null, desc: lib.desc || '', initBonus: lib.initBonus || 0 });
      const s = occ(t);
      let ok = t.x >= 0 && t.y >= 0 && t.x + s <= map.width && t.y + s <= map.height && !occupied(t.x, t.y, s);
      // Істоти від ШІ можуть стояти й у воді (акули, водяники), але не в стінах
      for (let j = 0; ok && j < s; j++) for (let i = 0; ok && i < s; i++) {
        ok = isWalkable(t.x + i, t.y + j) || map.cells[(t.y + j) * map.width + t.x + i] === T.WATER;
      }
      if (!ok) { const p = findFreeCell(s); t.x = p.x; t.y = p.y; }
      state.tokens.push(t);
      upsertTokenView(t);
      added++;
    }
    syncMapForm();
    aiStatus(`Готово ✔ «${layout.name}» ${info}`);
    log(`✨ ШІ створив локацію «${esc(layout.name)}» ${width}×${height}${added ? `, істот: ${added}` : ''}`, 'info');
    renderInit();
    save();
  }
}

/* ================= Фігурки ================= */
const tokenGroup = new THREE.Group();
scene.add(tokenGroup);
const views = new Map();
let figCartoon = false; // чи стоять зараз мультяшні фігурки
const buildSeq = new Map();

const occ = (t) => SIZES[t.size]?.occ ?? 1;
const getToken = (id) => state.tokens.find((t) => t.id === id);
function tokenWorld(t) {
  const s = occ(t);
  const x = t.x + s / 2 - map.width / 2, z = t.y + s / 2 - map.height / 2;
  const y = surfaceY(x, z, !!t.roof || (state.roofMode === 'on' && !!board.roofs && !!roofAt(board.roofs, t.x, t.y)), t.id);
  return new THREE.Vector3(x, y + altOf(t), z);
}
// Де фігурка стоїть зараз (для сходів у баштах: на сходинку можна ступити лише з сусідньої, не стрибнути нагору)
var standY = new Map();
function altOf(t) { return clamp(+t.alt || 0, 0, 500) / 5; } // 1 клітинка = 5 фт
// На що можна вилізти: стіни (і дахи будинків по стінах), столи, ящики, бочки, вози…; дерева, вогні й стяги — ні
var NO_CLIMB = new Set(['tree', 'bush', 'torch', 'banner', 'candles', 'lantern', 'flowers', 'mushroom', 'key', 'stairs', 'campfire', 'rug', 'cage']);
var NO_CLIMB_RE = /tree|bush|torch|lantern|candle|banner|flag|fire|grass|flower|plant|chandelier|lamp|light|rug|carpet|key/;
function climbable(o) {
  const p = o.userData.prop;
  if (!p || NO_CLIMB.has(p.type)) return false;
  return !(p.type === 'obj' && NO_CLIMB_RE.test(p.m || ''));
}
var downRay = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0), rayFrom = new THREE.Vector3();
function surfaceY(x, z, onRoof = false, id = null) {
  const y = surfaceY0(x, z, onRoof);
  // Сходи й галерея башт: промінь іде не згори, а з висоти «на крок вище», ніж фігурка стоїть зараз
  if (!board.stairMesh) return y;
  const prev = id != null && standY.has(id) ? standY.get(id) : boardH(x, z);
  board.group.updateMatrixWorld();
  downRay.set(rayFrom.set(x, prev + 0.65, z), DOWN);
  const hs = downRay.intersectObject(board.stairMesh, true)[0];
  const r = hs ? Math.max(y, hs.point.y) : y;
  if (id != null) standY.set(id, r);
  return r;
}
function surfaceY0(x, z, onRoof = false) {
  downRay.layers.enable(HIDDEN_LAYER);
  const ground = boardH(x, z);
  const objs = [];
  if (onRoof && board.roofs) objs.push(board.roofs);
  if (board.wallMesh) objs.push(board.wallMesh);
  if (board.roundMesh) objs.push(board.roundMesh);
  for (const o of board.propObjects || []) if (o.visible !== false && climbable(o)) objs.push(o);
  if (!objs.length) return ground;
  board.group.updateMatrixWorld();
  downRay.set(rayFrom.set(x, 80, z), DOWN);
  const h = downRay.intersectObjects(objs, true)[0];
  return h ? Math.max(ground, h.point.y) : ground;
}

function labelTexture(t) {
  // 🎭 Маскування: гравці бачать вигадане ім'я, майстер — обидва; ✨ ілюзію майстер бачить позначеною
  const host = net.role !== 'client';
  const shownName = t.disguise ? (host ? `${t.name} 🎭 ${t.disguise}` : t.disguise) : t.illusion && host ? `✨ ${t.name}` : t.name;
  const tex = new THREE.CanvasTexture(drawLabel({ ...t, shownName, dmgOnly: hideHp(t) }));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

async function upsertTokenView(t) {
  const seq = (buildSeq.get(t.id) || 0) + 1;
  buildSeq.set(t.id, seq);
  // 🧙 Фігурка: 3D-модель, плитка Dungeon Crawl або свій малюнок — на дерев'яній плоскій підставці
  const spec = figureSpec(t, state.map?.style === 'cartoon');
  const scale0 = SIZES[t.size]?.scale ?? 1;
  const ghost0 = net.role !== 'client' ? (t.illusion || t.invis) : t.invis && canMove(t);
  let canvas, fig = null, pixel = false;
  try {
    if (t.img && spec.flat) canvas = drawFromImage(await loadImage(t.img), t.color);
    else if (spec.art) canvas = drawFromImage(await loadImage(artUrl(spec.art)), t.color);
    else if (spec.tile) { canvas = await drawTile(spec.tile, t.color); pixel = true; }
    else canvas = drawFigure(t);
  } catch {
    canvas = drawFigure(t);
  }
  if (spec.model) {
    try { fig = await makeModelFigure(spec.model, scale0, !!ghost0); } catch (e) { console.warn('figure', spec.model, e); }
  }
  if (buildSeq.get(t.id) !== seq || !getToken(t.id)) { fig?.dispose(); return; }
  removeTokenView(t.id);
  if ((t.level ?? 0) !== viewLevel) { renderTokenList(); return; } // фігурка на іншому поверсі

  const s = occ(t);
  const scale = SIZES[t.size]?.scale ?? 1;
  const group = new THREE.Group();

  const ghost = ghost0;
  // body — те, що рухається й нахиляється; pick — невидима «колба» для кліків мишкою
  let hgt = ((t.img && spec.flat) || spec.art ? 1.8 : 1.45) * scale; // намальовані ШІ фігурки вищі й тонші — робимо їх більшими
  if (!fig) fig = makeWoodenFigure(canvas, hgt, s, !!ghost, pixel, t.color);
  hgt = fig.height;
  const body = new THREE.Group();
  body.add(fig.obj);
  const sprite = new THREE.Mesh(new THREE.CylinderGeometry(0.36 * s, 0.36 * s, hgt, 12), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
  sprite.position.y = hgt / 2;
  sprite.userData.tokenId = t.id;
  body.add(sprite);

  const base = new THREE.Mesh(
    new THREE.CircleGeometry(0.42 * s, 40),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }), // невидима ціль для кліку: колір сторони тепер на дерев'яній підставці
  );
  base.rotation.x = -Math.PI / 2;
  base.position.y = 0.012;
  base.userData.tokenId = t.id;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42 * s, 0.5 * s, 40),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.014;

  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(t), depthTest: false, transparent: true }));
  label.center.set(0.5, 0);
  label.scale.set(1.7, 0.68, 1); // 320×128: верхня смуга — значки станів
  label.position.y = hgt + 0.12;
  label.renderOrder = 10;

  // Політ: тінь на землі й тонка лінія до неї
  const fly = new THREE.Group();
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.4 * s, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(t.color), transparent: true, opacity: 0.6 }));
  fly.add(shadow, stem);
  const a = altOf(t);
  fly.visible = a > 0.01;
  shadow.position.y = -a + 0.02;
  stem.scale.y = Math.max(0.01, a);
  stem.position.y = -a / 2;
  group.add(base, ring, body, label, fly);
  if (net.role === 'client' && t.invis && !canMove(t)) group.visible = false; // невидимого гравці не бачать
  const target = tokenWorld(t);
  group.position.copy(target);
  tokenGroup.add(group);
  views.set(t.id, { group, sprite, body, fig, base, ring, label, target, thumb: canvas.toDataURL(), hp: t.hp, yaw: null, labelY: hgt + 0.12, standR: 0.33 * s });
  syncFall(t, views.get(t.id), true);
  if (fig.play && t.maxHp && t.hp <= 0) fig.play('death', true);
  fogRev++;
  renderTokenList();
}

function removeTokenView(id) {
  const v = views.get(id);
  if (!v) return;
  v.group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    // спільні матеріали (дерев'яні підставки, кеш за кольором) не чіпаємо
    for (const m of [o.material].flat()) if (m && !m.userData.shared) { m.map?.dispose(); m.dispose(); }
  });
  v.fig?.dispose?.();
  tokenGroup.remove(v.group);
  if (v.shadow) { v.shadow.material.dispose(); tokenGroup.remove(v.shadow); }
  views.delete(id);
}

// Шрифт табличок (Alegreya) довантажився — перемалювати підписи, намальовані запасним шрифтом
labelFontReady.then(() => views.forEach((v, id) => { const t = getToken(id); if (t) refreshLabel(t); }));
function refreshLabel(t) {
  const v = views.get(t.id);
  if (v && v.hp != null && t.hp !== v.hp) deathTrack(t, v.hp);
  if (!v) return;
  v.label.material.map.dispose();
  v.label.material.map = labelTexture(t);
  // 3D-фігурка здригається від удару й падає, коли хіти скінчились
  if (v.fig?.play && t.hp != null && v.hp != null && t.hp !== v.hp) {
    if (t.hp <= 0 && t.maxHp) v.fig.play('death', true);
    else if (t.hp < v.hp) v.fig.play('hit', true);
    else if (v.hp <= 0) v.fig.play('idle');
  }
  v.hp = t.hp;
  syncFall(t, v);
}

/* ----- 🪦 Фігурка падає, коли хіти скінчились (без тями чи загинула), і встає, коли її підлікують -----
   Дерев'яна фігурка разом із підставкою перекидається навзнак на вільну сусідню клітинку
   (де нема стіни й інших фігурок; якщо можна — подалі від камери, щоб нікого не закривала). */
const isDown = (t) => t.maxHp > 0 && t.hp <= 0;
function syncFall(t, v, instant = false) {
  if (!v?.fig?.fixed) return;
  const down = isDown(t);
  if (down && !v.down) {
    v.fallYaw = fallDirection(t);
    if (instant) v.fall = 1; // уже лежала, коли фігурку перемалювали
  }
  v.down = down;
}
function fallDirection(t) {
  const s = occ(t), cam = camera.position, w = tokenWorld(t);
  const away = new THREE.Vector2(w.x - cam.x, w.z - cam.z).normalize();
  let best = null;
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
    // клітинки вздовж боку, куди падає: мають бути прохідні й вільні
    let free = 0;
    for (let k = 0; k < s; k++) {
      const x = dx ? (dx > 0 ? t.x + s : t.x - 1) : t.x + k, y = dy ? (dy > 0 ? t.y + s : t.y - 1) : t.y + k;
      if (isWalkable(x, y) && !occupied(x, y, 1, t.id)) free++;
    }
    const score = (free === s ? 10 : free) + (dx * away.x + dy * away.y) * 2 + Math.random() * 0.5;
    if (!best || score > best.score) best = { score, dx, dy };
  }
  return Math.atan2(-best.dx, -best.dy); // лицем у протилежний бік — тоді впаде навзнак у бік (dx, dy)
}
const bounceOut = (u) => {
  const n = 7.5625, d = 2.75;
  if (u < 1 / d) return n * u * u;
  if (u < 2 / d) return n * (u -= 1.5 / d) * u + 0.75;
  if (u < 2.5 / d) return n * (u -= 2.25 / d) * u + 0.9375;
  return n * (u -= 2.625 / d) * u + 0.984375;
};
const _fallQ = new THREE.Quaternion(), _fallE = new THREE.Euler(0, 0, 0, 'YXZ'), _fallP = new THREE.Vector3(), _fallR = new THREE.Vector3();
// Повертає true, якщо фігурка зараз падає / лежить / встає (тоді звичайний поворот до камери не працює)
function stepFall(v, f, dt) {
  const goal = v.down ? 1 : 0;
  v.fall ??= 0;
  if (v.fall === goal && !goal) return false;
  v.fall = goal > v.fall ? Math.min(1, v.fall + dt / 0.75) : Math.max(0, v.fall - dt / 0.55);
  const e = v.down ? bounceOut(v.fall) : v.fall * v.fall * (3 - 2 * v.fall);
  const th = e * 1.49; // ~85°: дошка лягає на край підставки
  const R = v.standR || 0.33;
  _fallE.set(-th, v.fallYaw || 0, 0, 'YXZ');
  f.quaternion.setFromEuler(_fallE);
  // обертаємо навколо нижнього краю підставки з того боку, куди падає
  _fallP.set(0, 0, -R);
  _fallR.copy(_fallP).applyQuaternion(_fallQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, v.fallYaw || 0));
  _fallP.applyQuaternion(f.quaternion);
  f.position.set(_fallR.x - _fallP.x, _fallR.y - _fallP.y, _fallR.z - _fallP.z);
  if (v.label && v.labelY) v.label.position.y = v.labelY + (0.55 - v.labelY) * e;
  if (!v.fall && !goal) { f.rotation.set(0, v.yaw || 0, 0); f.position.set(0, 0, 0); if (v.label) v.label.position.y = v.labelY; }
  return v.fall > 0;
}

function pickToken(raycaster) {
  const objs = [];
  views.forEach((v) => { if (v.group.visible) objs.push(v.sprite, v.base); });
  const hit = raycaster.intersectObjects(objs, false)[0];
  return hit ? hit.object.userData.tokenId : null;
}

function isWalkable(x, y) {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
  return WALKABLE.has(map.cells[y * map.width + x]);
}
function occupied(x, y, s, ignoreId) {
  return state.tokens.some((o) => o.id !== ignoreId && (o.level ?? 0) === viewLevel && x < o.x + occ(o) && x + s > o.x && y < o.y + occ(o) && y + s > o.y);
}
function findFreeCell(s, from) {
  const start = from && from.x >= 0 && from.y >= 0 && from.x < map.width && from.y < map.height ? { x: from.x, y: from.y } : map.spawn || { x: map.width >> 1, y: map.height >> 1 };
  const seen = new Set([start.y * map.width + start.x]);
  const queue = [start];
  while (queue.length) {
    const { x, y } = queue.shift();
    let ok = x + s <= map.width && y + s <= map.height && !occupied(x, y, s);
    for (let j = 0; ok && j < s; j++) for (let i = 0; ok && i < s; i++) ok = isWalkable(x + i, y + j);
    if (ok) return { x, y };
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
      const k = ny * map.width + nx;
      if (!seen.has(k)) { seen.add(k); queue.push({ x: nx, y: ny }); }
    }
  }
  return { x: 0, y: 0 };
}

function selectToken(id) {
  selectedId = id;
  renderTokenList();
  const t = id && getToken(id);
  $('#dice-who').textContent = t ? `кидає: ${t.name}` : '';
  renderRev();
}

function focusToken(id) {
  const t = getToken(id);
  if (!t) return;
  const cur = currentSpherical();
  animateCamera(tokenWorld(t), cur.phi, cur.theta, Math.min(cur.radius, 14));
}

function removeToken(id) {
  const t = getToken(id);
  if (!t) return;
  state.tokens = state.tokens.filter((o) => o.id !== id);
  const order = state.init.order;
  const idx = order.indexOf(id);
  if (idx >= 0) {
    order.splice(idx, 1);
    if (idx < state.init.turn) state.init.turn--;
    if (state.init.turn >= order.length) state.init.turn = 0;
  }
  removeTokenView(id);
  if (selectedId === id) selectToken(null);
  renderTokenList();
  renderInit();
  log(`✖ ${esc(t.name)} прибрано з карти`, 'info');
  save();
  // Випадковий Delete посеред бою не має коштувати боса: кілька секунд фігурку можна повернути на місце
  const snap = structuredClone(t);
  toast(`${t.name} прибрано`, false, { label: 'Повернути', run: () => {
    if (getToken(snap.id)) return;
    state.tokens.push(snap);
    if (idx >= 0 && !state.init.order.includes(snap.id)) {
      const at = Math.min(idx, state.init.order.length);
      state.init.order.splice(at, 0, snap.id);
      if (at <= state.init.turn && state.init.order.length > 1) state.init.turn++;
    }
    upsertTokenView(snap);
    selectToken(snap.id);
    renderTokenList();
    renderInit();
    log(`↩ ${esc(snap.name)} повернуто на карту`, 'info');
    save();
  } });
}

/* ---------- Мишка: перетягування фігурок ---------- */
const raycaster = new THREE.Raycaster();
raycaster.layers.enable(HIDDEN_LAYER); // справжні меші предметів, що малюються пачками (batch.js)
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
// Точка на землі під курсором (з урахуванням рельєфу)
function rayGround(p) {
  groundPlane.constant = -(board.yOff || 0);
  if (board.hasElev && board.ground) {
    const hit = raycaster.intersectObject(board.ground, false)[0];
    if (hit) { p.copy(hit.point); return p; }
  }
  return raycaster.ray.intersectPlane(groundPlane, p);
}
let drag = null;
let downPos = null;

function setRay(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
}

// Подвійний клік по герою на карті — відкрити його аркуш (будь-хто в кімнаті може почитати)
stage.addEventListener('dblclick', (e) => {
  if (e.target !== renderer.domElement || casting || fieldPlacing || editTool) return;
  setRay(e);
  const t = getToken(pickToken(raycaster));
  if (t && tokenSheet(t)) openSheetView(tokenSheet(t), { img: t.img, owner: t.owner });
});

// capture на батьківському елементі → спрацьовує раніше за OrbitControls
stage.addEventListener('pointerdown', (e) => {
  if (e.target !== renderer.domElement) return;
  downPos = { x: e.clientX, y: e.clientY };
  if (fieldPlacing) {
    if (e.button === 0) { e.stopPropagation(); clickField(e); }
    else if (e.button === 2) cancelFieldPlacing();
    return;
  }
  if (casting) {
    if (e.button === 0) { e.stopPropagation(); clickCasting(e); }
    return;
  }
  if (e.button !== 0) return;
  if (editTool === 'move' && net.role !== 'client') {
    if (gizmoSel && gizmo.axis) return; // тягнемо стрілку гізмо
    const o = pickPropObj(e);
    if (o) { e.stopPropagation(); selectPropObj(o); }
    else selectPropObj(null);
    return;
  }
  if (editTool === 'prop' && net.role !== 'client') propAim = aimProp(e);
  if (editTool && net.role !== 'client') {
    const c = cellAt(e);
    if (!c) return;
    e.stopPropagation();
    editDrag = { a: c, b: c };
    showEditPreview();
    return;
  }
  setRay(e);
  const id = pickToken(raycaster);
  if (!id) {
    const d = pickDoor(raycaster);
    if (d != null) { e.stopPropagation(); clickDoor(d, e); }
    return;
  }
  e.stopPropagation();
  selectToken(id);
  if (!canMove(getToken(id))) { toast('Це не твоя фігурка — рухати її може майстер'); return; }
  drag = { id, moved: false };
  renderer.domElement.style.cursor = 'grabbing';
}, true);

window.addEventListener('pointermove', (e) => {
  if (fieldPlacing) { if (e.target === renderer.domElement) { const sh = fieldShape(e); if (sh) spellFx.showPreview(sh, true); } return; }
  if (casting) { if (e.target === renderer.domElement) previewCasting(e); return; }
  if (editDrag) {
    const c = cellAt(e);
    if (c && (c.x !== editDrag.b.x || c.y !== editDrag.b.y)) { editDrag.b = c; showEditPreview(); }
    return;
  }
  if (!drag) {
    if ((editTool === 'prop' || editTool === 'unprop' || editTool === 'paste') && e.target === renderer.domElement && e.buttons === 0) {
      const c = cellAt(e);
      if (c) { editDrag = { a: c, b: c }; showEditPreview(); editDrag = null; }
      return;
    }
    if (e.target === renderer.domElement && e.buttons === 0) {
      setRay(e);
      renderer.domElement.style.cursor = pickToken(raycaster) ? 'grab' : pickDoor(raycaster) != null ? 'pointer' : '';
    }
    return;
  }
  setRay(e);
  const p = new THREE.Vector3();
  const t = getToken(drag.id);
  if (!t) return;
  // Фігурку можна поставити просто на дах: курсор над видимим дахом — вона там і стає
  let up = false;
  if (board.roofs) {
    const rh = raycaster.intersectObject(board.roofs, true).find((h) => h.object.visible && h.object.userData.kind !== 'facade');
    if (rh) { p.copy(rh.point); up = true; }
  }
  if (!up && !rayGround(p)) return;
  const s = occ(t);
  const nx = clamp(Math.round(p.x + map.width / 2 - s / 2), 0, map.width - s);
  const ny = clamp(Math.round(p.z + map.height / 2 - s / 2), 0, map.height - s);
  if (up && !roofAt(board.roofs, nx, ny)) up = false;
  if (net.role === 'client' && (nx !== t.x || ny !== t.y)) {
    const was = t.roof; t.roof = up;
    const why = moveCheck(t, nx, ny, false);
    t.roof = was;
    if (why) { if (drag.warned !== why) { drag.warned = why; toast(why, true); } return; }
  }
  if (nx !== t.x || ny !== t.y || !!t.roof !== up) {
    t.x = nx; t.y = ny; t.roof = up;
    views.get(t.id)?.target.copy(tokenWorld(t));
    drag.moved = true;
    if (net.role === 'client') net.send({ t: 'move', id: t.id, x: nx, y: ny, roof: up });
    else if (net.role === 'host') netMove({ t: 'move', id: t.id, x: nx, y: ny, roof: up });
  }
});

window.addEventListener('pointerup', (e) => {
  if (editDrag) {
    const r = editRect();
    editDrag = null;
    editPreview.visible = false;
    editWithUndo(editTool, r);
    return;
  }
  if (drag) {
    if (drag.moved) {
      const t = getToken(drag.id);
      if (t && net.role !== 'client') { checkKeys(t); checkStairs(t); checkFields(t); checkRoof(t); }
      save();
      coach?.on('move', t);
    }
    drag = null;
    renderer.domElement.style.cursor = '';
    return;
  }
  // Клік по порожньому місцю (без перетягування камери) знімає вибір
  if (downPos && e.target === renderer.domElement && e.button === 0 && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 4) {
    selectToken(null);
  }
  downPos = null;
});

/* ================= Інтерфейс: персонажі ================= */
function fillSelect(sel, entries) {
  sel.innerHTML = entries.map(([v, label]) => `<option value="${v}">${esc(label)}</option>`).join('');
}
// Іконки місцевостей у списках вибору
const THEME_IC = { dungeon: '🗝️', cave: '🕳️', tavern: '🍺', forest: '🌲', city: '🏘️' };
const themeOpts = () => Object.entries(THEMES).map(([k, l]) => [k, `${THEME_IC[k] || ''} ${l}`.trim()]);
fillSelect($('#map-theme'), themeOpts());
fillSelect($('#tok-kind'), Object.entries(KINDS).map(([k, v]) => [k, v.label]));
fillSelect($('#tok-icon'), ICONS.map((i) => [i.id, `${i.emoji} ${i.label}`]));
fillSelect($('#tok-size'), Object.entries(SIZES).map(([k, v]) => [k, v.label]));
fillSelect($('#tok-fig'), [['', '✨ Авто'], ['flat', '🪵 Плоска з малюнком'], ...Object.entries(USE_3D ? MODELS : {}).map(([k, v]) => [k, `🧊 ${v[0]}${isCartoonModel(k) ? ' (мульт.)' : ''}`])]);
$('#tok-size').value = 'medium';

$('#tok-kind').addEventListener('change', () => {
  $('#tok-color').value = KINDS[$('#tok-kind').value].color;
  if ($('#tok-kind').value === 'monster') $('#tok-icon').value = 'goblin';
});

let pendingImg = null;
let editingLibId = null;

async function fileToDataURL(file, maxSide, type, quality) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { dataURL: c.toDataURL(type, quality), w: img.naturalWidth, h: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Будь-яка картинка → фігурка: фон вирізається, якщо він однотонний (як у ШІ-артів)
async function imageFileToFigure(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const probe = document.createElement('canvas');
    probe.width = probe.height = 8;
    const pc = probe.getContext('2d', { willReadFrequently: true });
    pc.drawImage(img, 0, 0, 8, 8);
    const alreadyTransparent = pc.getImageData(0, 0, 1, 1).data[3] < 16;
    if (alreadyTransparent) return (await fileToDataURL(file, 512, 'image/webp', 0.9)).dataURL;
    const cv = await smartCutout(img, (s) => artStatus(`✂️ ${s}`, 'busy'));
    artStatus('');
    return cv.toDataURL('image/webp', 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function setPendingImg(dataURL) {
  pendingImg = dataURL;
  $('#tok-preview img').src = dataURL || '';
  $('#tok-preview').classList.toggle('hidden', !dataURL);
}

$('#tok-image').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try { setPendingImg(await imageFileToFigure(f)); } catch { toast('Не вдалося прочитати картинку', true); }
});
$('#tok-image-clear').addEventListener('click', () => setPendingImg(null));

// Ctrl+V картинки з будь-якого чату ШІ
window.addEventListener('paste', async (e) => {
  const file = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'))?.getAsFile();
  if (!file) return;
  e.preventDefault();
  try {
    setPendingImg(await imageFileToFigure(file));
    toast('Картинку вставлено у форму персонажа ✔');
  } catch {
    toast('Не вдалося вставити картинку', true);
  }
});

// Дані з форми персонажа
// «Реверс»: підсумок характеристик у формі персонажа
function tokRevSum() {
  const t = { rv: { stats: Object.fromEntries(['body', 'dex', 'int', 'wis'].map((k) => [k, parseInt($(`#tok-${k}`).value, 10) || 10])) } };
  const m = revMax(t);
  $('#tok-rev-sum').textContent = `КЗ ${revAC(t)} · ОД ${m.od} · ОР ${m.or} · мана ${m.mana} (+${m.regen})`;
}
['body', 'dex', 'int', 'wis'].forEach((k) => $(`#tok-${k}`).addEventListener('input', tokRevSum));
setTimeout(tokRevSum);
function readForm() {
  const icon = $('#tok-icon').value;
  const maxHp = Math.max(0, parseInt($('#tok-hp').value, 10) || 0);
  return {
    name: $('#tok-name').value.trim() || ICONS.find((i) => i.id === icon)?.label || 'Персонаж',
    kind: $('#tok-kind').value,
    icon,
    color: $('#tok-color').value,
    size: $('#tok-size').value,
    maxHp,
    initBonus: isRev() ? Math.floor(((parseInt($('#tok-dex').value, 10) || 10) - 10) / 2) : parseInt($('#tok-init').value, 10) || 0,
    ...(isRev() ? { rv: { stats: Object.fromEntries(['body', 'dex', 'int', 'wis'].map((k) => [k, clamp(parseInt($(`#tok-${k}`).value, 10) || 10, 1, 40)]).concat([['cha', 10]])), armor: 0, load: { bonus: 0, mult: 1 }, trains: 0, skills: [], states: [], items: [] } } : {}),
    desc: $('#art-desc').value.trim(),
    img: pendingImg,
    fig: $('#tok-fig').value || null,
  };
}
function fillForm(e) {
  $('#tok-name').value = e.name || '';
  $('#tok-kind').value = e.kind || 'hero';
  $('#tok-icon').value = e.icon || 'warrior';
  $('#tok-color').value = e.color || KINDS[e.kind || 'hero'].color;
  $('#tok-size').value = e.size || 'medium';
  $('#tok-hp').value = e.maxHp ?? 10;
  $('#tok-init').value = e.initBonus || 0;
  for (const k of ['body', 'dex', 'int', 'wis']) $(`#tok-${k}`).value = e.rv?.stats?.[k] ?? 10;
  tokRevSum();
  $('#art-desc').value = e.desc || '';
  setPendingImg(e.img || null);
  $('#tok-fig').value = e.fig || '';
}
function resetForm() {
  editingLibId = null;
  $('#tok-name').value = '';
  $('#art-desc').value = '';
  setPendingImg(null);
  $('#lib-save-label').textContent = 'В бібліотеку';
  $('#form-reset').classList.add('hidden');
  renderLibrary();
}
$('#form-reset').addEventListener('click', resetForm);

// Поставити фігурку на карту (з форми чи з бібліотеки)
// Клітинка, на яку зараз дивиться камера (центр огляду)
function viewCell() {
  const p = controls.target;
  return { x: Math.floor(p.x + map.width / 2), y: Math.floor(p.z + map.height / 2) };
}
// at: клітинка, куди перетягнули; 'spawn' — точка входу карти; без нього — центр огляду камери
function placeToken(src, at) {
  const t = {
    id: uid(),
    name: src.name, kind: src.kind, icon: src.icon, color: src.color, size: src.size,
    hp: src.maxHp, maxHp: src.maxHp, initBonus: src.initBonus || 0,
    desc: src.desc || '', img: src.img || null,
    ...(src.sheetId ? { sheetId: src.sheetId } : {}),
    ...(src.owner ? { owner: src.owner } : {}),
    level: viewLevel,
    x: 0, y: 0,
  };
  for (const k of ['fig', 'en', 'cls', 'spells', 'spellDC', 'spellAtk', 'castMod', 'charLevel', 'slotsMax', 'pact', 'spellSrc', 'dexMod', 'intMod', 'rv', 'ac', 'speed', 'atk', 'dv', 'hd', 'conMod', 'conSave']) if (src[k] != null) t[k] = structuredClone(src[k]);
  const p = findFreeCell(occ(t), at === 'spawn' ? null : at || viewCell());
  t.x = p.x; t.y = p.y;
  state.tokens.push(t);
  upsertTokenView(t);
  selectToken(t.id);
  log(`➕ ${esc(t.name)} з'являється на карті`, 'info');
  save();
  return t;
}

$('#tok-rname')?.addEventListener('click', () => { $('#tok-name').value = randomName($('#tok-icon').value); });
$('#tok-add').addEventListener('click', () => {
  placeToken(readForm());
  if (!editingLibId) { $('#tok-name').value = ''; setPendingImg(null); }
});

/* ---------- ШІ-художник ---------- */
function renderArtAis() {
  $('#art-ais').innerHTML = ART_AIS.map((ai) => {
    const has = !!getApiKey(ai.id);
    const ready = has || !ai.needsKey;
    return `<li data-id="${ai.id}">
      <div class="fa-head">${esc(ai.name)}<span class="fa-state ${ready ? 'ready' : ''}">${ready ? (has ? '✔ ключ є' : '✔ готовий') : 'потрібен ключ'}</span></div>
      <div class="fa-key">
        <input type="password" class="fa-input" autocomplete="off" placeholder="${esc(has ? '•••••••• (збережено)' : ai.keyPh)}">
        <button class="fa-save">Зберегти</button>${has ? '<button class="fa-clear" title="Стерти ключ">✖</button>' : ''}
      </div>
      <p class="note">${esc(ai.keyHelp)}</p>
    </li>`;
  }).join('');
}
$('#art-ais').addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (!li) return;
  if (e.target.closest('.fa-save')) {
    const v = li.querySelector('.fa-input').value.trim();
    if (!v) return toast('Встав ключ у поле');
    setApiKey(li.dataset.id, v);
    toast('Ключ збережено в цьому браузері');
  } else if (e.target.closest('.fa-clear')) {
    setApiKey(li.dataset.id, '');
  } else return;
  renderArtAis();
});
renderArtAis();

function artStatus(text, cls = '') {
  const el = $('#art-status');
  el.className = `ai-status ${cls}`;
  el.textContent = text;
  el.classList.toggle('hidden', !text);
  updateBusy();
}

// Плашка з колом над картою, поки йде довга операція (ШІ, малювання, вирізання фону)
function updateBusy() {
  const src = ['#art-status', '#ai-status'].map((s) => $(s)).find((el) => el.classList.contains('busy') && !el.classList.contains('hidden'));
  const box = $('#busy');
  box.classList.toggle('hidden', !src);
  if (!src) return;
  const text = src.textContent;
  box.querySelector('.busy-text').textContent = text;
  box.querySelector('.busy-text').title = text;
  const pct = text.match(/(\d{1,3})%/);
  box.querySelector('.busy-bar').classList.toggle('hidden', !pct);
  if (pct) box.querySelector('.busy-bar i').style.width = `${Math.min(100, +pct[1])}%`;
}

// Черга малювання: кілька картинок малюються одночасно, решта чекає своєї черги
const PAINT_MAX = 3;
const paintQueue = [];
const painting = new Map(); // id задачі → { job, ctrl, text }
let paintSeq = 0;
function queuePaint(job) {
  job.id = ++paintSeq;
  paintQueue.push(job);
  if (painting.size >= PAINT_MAX) toast(`${job.label} — у черзі на малювання (${paintQueue.length})`);
  runPaintQueue();
}
// Спільний рядок стану для всіх задач
function paintStatus() {
  const parts = [...painting.values()].map((p) => p.text);
  if (paintQueue.length) parts.push(`⏳ ще в черзі: ${paintQueue.length}`);
  artStatus(parts.join(' · '), 'busy');
}
function runPaintQueue() {
  while (painting.size < PAINT_MAX && paintQueue.length) runPaintJob(paintQueue.shift());
  $('#art-cancel').classList.toggle('hidden', !painting.size);
  renderLibrary();
}
async function runPaintJob(job) {
  const me = { job, ctrl: new AbortController(), text: `${job.icon || '🎨'} ${job.label}…` };
  painting.set(job.id, me);
  paintStatus();
  let msg = '', cls = '';
  try {
    const onStatus = (st) => { me.text = `${job.icon || '🎨'} ${job.label}: ${st}`; paintStatus(); job.status?.(`${job.icon || '🎨'} ${st}`); };
    if (job.run) {
      await job.done(await job.run(onStatus));
      msg = `✔ ${job.label} — фон вирізано`;
    } else {
      const res = await paintCharacter(job.info, onStatus, me.ctrl.signal);
      await job.done(res.dataURL);
      msg = `✔ ${job.label} — намальовано (${res.by})`;
    }
  } catch (e) {
    if (me.ctrl.signal.aborted) msg = 'Малювання скасовано';
    else { msg = `${job.label}: ${e.message}`; cls = 'err'; }
  } finally {
    painting.delete(job.id);
    if (painting.size || paintQueue.length) {
      paintStatus();
      if (cls === 'err') toast(msg, true);
      else if (msg && !me.ctrl.signal.aborted) toast(msg);
    } else artStatus(msg, cls);
    runPaintQueue();
  }
}
$('#art-cancel').addEventListener('click', () => {
  paintQueue.length = 0;
  for (const p of painting.values()) p.ctrl.abort();
});

// Хто зараз у формі: якщо поки малювали, форму змінили — картинка йде в бібліотеку, а не губиться
const formKey = (f) => `${f.name}|${f.desc}|${f.kind}`;
$('#art-paint').addEventListener('click', () => {
  const f = readForm();
  if (!f.desc && !$('#tok-name').value.trim()) return toast('Опиши, як виглядає персонаж, або дай йому ім\'я');
  const key = formKey(f);
  const libId = editingLibId;
  queuePaint({
    label: f.name, info: f, libId,
    done: async (url) => {
      if (formKey(readForm()) === key) return setPendingImg(url);
      const id = libId || uid();
      const old = libId && library.find((e) => e.id === libId);
      await libPut({ ...(old || f), id, img: url });
      toast(`${f.name} — картинку збережено в бібліотеку 📚`);
      await reloadLibrary();
    },
  });
});

function paintToken(t) {
  queuePaint({
    label: t.name, info: t,
    done: (url) => {
      const cur = getToken(t.id);
      if (!cur) return;
      cur.img = url;
      upsertTokenView(cur);
      save();
    },
  });
}
function recutToken(t) {
  if (!t.img) return toast('У цієї фігурки ще немає картинки — спершу 🎨');
  queuePaint({
    label: t.name, icon: '✂️',
    run: (onStatus) => recutDataURL(t.img, onStatus),
    done: (url) => {
      const cur = getToken(t.id);
      if (!cur) return;
      cur.img = url;
      upsertTokenView(cur);
      save();
    },
  });
}
$('#art-all').addEventListener('click', () => {
  const todo = state.tokens.filter((t) => !t.img);
  if (!todo.length) return toast('Усі фігурки вже мають картинки');
  todo.forEach(paintToken);
});

/* ---------- Список фігурок на карті ---------- */
// 💀 Рядок кидків від смерті: зелені кружечки — успіхи, червоні — провали
function dsRow(t) {
  const ds = t.ds;
  if (ds.dead) return '<div class="ti-ds dead">☠️ Загинув</div>';
  if (ds.stable) return '<div class="ti-ds stable">🩹 Стабілізований — лежить без тями</div>';
  const dots = (n, cls) => `<i class="${cls}"></i>`.repeat(n) + '<i></i>'.repeat(3 - n);
  const mine = net.role !== 'client' || t.owner === net.name;
  return `<div class="ti-ds">💀 <span class="ds-s" title="Успіхи">${dots(ds.s, 'ok')}</span><span class="ds-f" title="Провали">${dots(ds.f, 'bad')}</span>
    ${mine ? '<button class="ds-roll" title="Кидок від смерті: d20, 10+ — успіх, 1 — два провали, 20 — встає з 1 хітом">🎲 Кидок</button>' : ''}<button class="ds-stab host-only" title="Стабілізувати: Медицина СК 10 або «Щадити вмираючого»">🩹</button></div>`;
}
// Аркуш фігурки: знімок у самій фігурці або (у власника) — з бази героїв
function tokenSheet(t) {
  return t.sheet || (t.sheetId && (heroes || []).find((h) => h.id === t.sheetId)) || null;
}
// 🩸 Стани (класичні правила): додати / зняти / відлік раундів
let condPopFor = null;
function addCond(t, id, r = 0, quiet = false) {
  const c = COND[id];
  if (!c) return;
  t.conds = cleanConds(t.conds);
  const had = t.conds.find((o) => o.id === id);
  if (had && c.lvl) had.lvl = Math.min(6, (had.lvl || 1) + 1);
  else if (had) { if (r) had.r = r; else delete had.r; }
  else t.conds.push({ id, ...(r ? { r } : {}), ...(c.lvl ? { lvl: 1 } : {}) });
  const now = t.conds.find((o) => o.id === id);
  if (!quiet) log(`${condSvg(id)} ${esc(t.name)}: <b>${esc(tr(c.name))}</b>${now.lvl ? ` ${now.lvl}` : ''}${now.r ? ` (${now.r} ${tr('р.')})` : ''}`, 'info');
  if (id === 'exhaustion' && now.lvl >= 6) log(`☠ ${esc(t.name)}: ${tr('виснаження 6 рівня — смерть')}`, 'fail');
  refreshLabel(t);
  renderTokenList();
  renderInit();
  save();
}
function removeCond(t, id, quiet = false) {
  const c = (t.conds || []).find((o) => o.id === id);
  if (!c) return;
  if (c.lvl > 1) c.lvl--;
  else t.conds = t.conds.filter((o) => o.id !== id);
  if (!quiet) log(`${condSvg(id)} ${esc(t.name)}: ${tr('більше не')} «${esc(tr(COND[id]?.name || id))}»${c.lvl > 0 && t.conds.includes(c) ? ` (${c.lvl})` : ''}`, 'info');
  refreshLabel(t);
  renderTokenList();
  renderInit();
  save();
}
// Початок ходу: стани з тривалістю тануть
function condsStartTurn(t) {
  if (!t?.conds?.length || net.role === 'client') return;
  const gone = [];
  for (const c of t.conds) if (c.r > 0 && --c.r <= 0) gone.push(c.id);
  if (gone.length) {
    t.conds = t.conds.filter((c) => !gone.includes(c.id));
    log(`⌛ ${esc(t.name)}: ${tr('минуло')} — ${gone.map((id) => esc(tr(COND[id]?.name || id))).join(', ')}`, 'info');
  }
  refreshLabel(t);
  renderTokenList();
}
function renderTokenList() {
  renderMassHp();
  const active = state.init.order[state.init.turn];
  const others = state.tokens.filter((t) => (t.level ?? 0) !== viewLevel).length;
  $('#token-list').innerHTML = state.tokens.filter((t) => (t.level ?? 0) === viewLevel && (net.role !== 'client' || tokenSeen(t))).map((t) => `
    <li class="token-item ${t.id === selectedId ? 'selected' : ''} ${t.id === active && state.init.round ? 'active' : ''}" data-id="${t.id}">
      <img class="thumb" src="${views.get(t.id)?.thumb || ''}" alt="">
      <div class="ti-main">
        <div class="ti-name"><span class="ti-nm" title="${net.role === 'client' ? '' : tr('Двічі клікни, щоб перейменувати')}">${esc(t.name)}</span>${t.conc ? ' <span title="Концентрація">🔁</span>' : ''}${(t.keys || []).map((c) => ` <span class="ti-key" style="color:${KEY_HEX[c] || '#d9783a'}" title="${esc(KEY_COLORS[c] || '')} ключ">🗝</span>`).join('')}<span class="kind">${esc(KINDS[t.kind]?.label || '')}${isRev() ? ` · КЗ ${revAC(t)}` : ''}${t.initBonus ? ` · ініц. ${fmtMod(t.initBonus)}` : ''}</span></div>
        <div class="ti-hp">${hideHp(t) ? `<span class="ti-dmg" title="Завдано шкоди">💥 ${Math.max(0, (+t.maxHp || 0) - (+t.hp || 0))}</span><span class="hidden">` : ''}❤
          <input class="hp" type="text" inputmode="text" size="4" value="${t.hp}" title="${esc(tr('Поточні HP. Введи «-12» чи «-2d6+3» — шкода, «+7» — лікування'))}" ${net.role === 'client' ? 'disabled' : ''}>/
          <input class="maxhp" type="number" min="0" value="${t.maxHp}" title="Макс. HP" ${net.role === 'client' ? 'disabled' : ''}>
          <span class="host-only"><button class="hp-btn" data-d="-1" title="−1 HP">−</button><button class="hp-btn" data-d="1" title="+1 HP">+</button></span>${hideHp(t) ? '</span>' : ''}
          ${state.fog?.on && (state.fog.light || 'day') !== 'day' ? `<label class="ti-vis" title="${esc(tr('Темнозір'))}">👁<select class="ti-dv" ${net.role === 'client' ? 'disabled' : ''}>${[0, 60, 120].map((v) => `<option value="${v}" ${(+t.dv || 0) === v ? 'selected' : ''}>${v ? `${v} ${tr('фт')}` : '—'}</option>`).join('')}</select></label><label class="ti-vis" title="${esc(tr('Світло в руках'))}">🔥<select class="ti-light" ${net.role === 'client' ? 'disabled' : ''}>${[[0, '—'], [10, 'Свічка'], [40, 'Факел'], [60, 'Ліхтар']].map(([v, n]) => `<option value="${v}" ${(+t.light || 0) === v ? 'selected' : ''}>${esc(tr(n))}</option>`).join('')}</select></label>` : ''}
          <label class="ti-alt" title="Висота над поверхнею, фт — політ, левітація (PageUp / PageDown для вибраної фігурки)">🪽<input class="alt" type="number" step="5" min="0" max="500" value="${+t.alt || 0}" ${net.role === 'client' && !canMove(t) ? 'disabled' : ''}></label>
        </div>
        ${t.ds ? dsRow(t) : ''}
        ${t.conds?.length ? `<div class="ti-conds">${t.conds.map((c) => `<button class="cond-chip" data-cond="${c.id}" title="${esc(tr(COND[c.id]?.text || ''))}${net.role !== 'client' ? `\n${tr('Клік — зняти')}` : ''}">${condSvg(c.id)}<span>${esc(tr(COND[c.id]?.name || c.id))}${c.lvl ? ` ${c.lvl}` : ''}${c.r ? ` · ${c.r} ${tr('р.')}` : ''}</span></button>`).join('')}</div>` : ''}
        ${isRev() ? `<div class="ti-rev">${revBadge(t)}</div>${net.role !== 'client' || canMove(t) ? revQuickHtml(t) : ''}` : ''}
        ${t.ai && net.role !== 'client' && !t.sheetId ? `<div class="ti-ai" title="Бойові дані для ШІ (у героя з аркуша беруться з аркуша)">
          КЗ <input class="ai-ac" type="number" value="${t.ac ?? 12}">
          <input class="ai-atk" value="${esc(t.atk?.name || tr(t.kind === 'monster' ? 'Атака' : 'Зброя'))}" title="Назва атаки">
          +<input class="ai-hit" type="number" value="${t.atk?.hit ?? 4}" title="Бонус атаки">
          <input class="ai-dmg" value="${esc(t.atk?.dmg || (t.kind === 'monster' ? '1d8+2' : '1d6+2'))}" title="Шкода, напр. 1d8+2">
          <select class="ai-rng" title="Ближня чи дальня атака"><option value="">ближня</option><option value="1" ${t.atk?.ranged ? 'selected' : ''}>дальня</option></select>
          🏃<input class="ai-spd" type="number" step="5" min="5" value="${t.speed ?? 30}" title="Швидкість, фт">
        </div>` : ''}
        ${net.role === 'host' && net.players.length ? `<select class="ti-owner" title="Хто з гравців керує фігуркою">
          <option value="">Гравець: —</option>${net.players.map((p) => `<option ${t.owner === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
        </select>` : t.owner ? `<div class="kind">🎮 ${esc(t.owner)}</div>` : ''}
      </div>
      <div class="ti-actions">
        <button class="focus" title="Показати на карті">🎯</button>
        ${tokenSheet(t) ? '<button class="sheet-open" title="Аркуш героя — відкрити й почитати">📜</button>' : ''}
        ${(net.role !== 'client' || canMove(t)) && !isRev() ? `<button class="cast" title="Заклинання">✨</button>` : ''}
        ${isRev() ? `<button class="rv-open" title="Книга: уміння, стани, предмети (Реверс)">📖</button>` : `<button class="conds-btn host-only" title="Стани: збитий з ніг, отруєний, схоплений…">🩸</button>`}
        ${net.role !== 'client' || canMove(t) ? `<button class="light-btn ${t.light ? 'on' : ''}" title="${t.light ? 'Загасити факел' : 'Факел: світло довкола фігурки (вночі, у підземеллі)'}">🔥</button>` : ''}
        ${board.roofs && (net.role !== 'client' || canMove(t)) && (t.level ?? 0) === viewLevel ? `<button class="roof-btn ${t.roof ? 'on' : ''}" title="${t.roof ? 'Злізти з даху' : 'Вилізти на дах (стань біля будинку)'}">🪜</button>` : ''}
        <button class="ai-tog host-only ${t.ai ? 'on' : ''}" title="${t.ai ? 'Грає ШІ — натисни, щоб забрати' : 'Віддати персонажа ШІ: сам ходить і б\'ється у свою чергу'}">🤖</button>
        <button class="paint host-only" title="Намалювати ШІ">🎨</button>
        <button class="recut host-only" title="Довирізати фон нейромережею">✂️</button>
        <button class="to-lib host-only" title="Зберегти в бібліотеку">📚</button>
        <button class="del host-only" title="Прибрати з карти">✖</button>
      </div>
      ${condPopFor === t.id && net.role !== 'client' && !isRev() ? `<div class="cond-pop">
        <div class="cond-grid">${CONDITIONS.map((c) => { const on = (t.conds || []).find((o) => o.id === c.id); return `<button data-addcond="${c.id}" class="${on ? 'on' : ''}" title="${esc(tr(c.text))}">${condSvg(c.id)}<span>${esc(tr(c.name))}${on?.lvl ? ` ${on.lvl}` : ''}</span></button>`; }).join('')}</div>
        <label class="cond-rl">${tr('Раундів')} <input class="cond-r" type="number" min="0" max="100" value="0" title="${esc(tr('0 — поки не знімеш'))}"> <small>${tr('0 — поки не знімеш')}</small></label>
      </div>` : ''}
    </li>`).join('') + (others ? `<li class="note">На інших поверхах: ${others} — перемикай поверхи внизу карти 🏰</li>` : '');
  $('#art-all').classList.toggle('hidden', !state.tokens.some((t) => !t.img));
}

// ✏️ Перейменування на місці: подвійний клік по імені, Enter — зберегти, Esc — скасувати
function inlineRename(el, cur, onSave) {
  if (el.isContentEditable) return;
  el.contentEditable = 'plaintext-only';
  el.classList.add('renaming');
  el.textContent = cur;
  el.focus();
  getSelection().selectAllChildren(el);
  let done = false;
  const finish = (ok) => {
    if (done) return;
    done = true;
    el.contentEditable = 'false';
    el.classList.remove('renaming');
    const v = el.textContent.replace(/\s+/g, ' ').trim().slice(0, 40);
    el.textContent = ok && v ? v : cur;
    if (ok && v && v !== cur) onSave(v);
  };
  el.addEventListener('keydown', (k) => {
    k.stopPropagation();
    if (k.key === 'Enter') { k.preventDefault(); finish(true); }
    if (k.key === 'Escape') { k.preventDefault(); finish(false); }
  });
  el.addEventListener('blur', () => finish(true), { once: true });
}
$('#token-list').addEventListener('dblclick', (e) => {
  const nm = e.target.closest('.ti-nm');
  const t = nm && getToken(nm.closest('li').dataset.id);
  if (!t || net.role === 'client') return;
  inlineRename(nm, t.name, (v) => { t.name = v; refreshLabel(t); save(); renderTokenList(); renderInit?.(); });
});
$('#lib-grid').addEventListener('dblclick', (ev) => {
  const nm = ev.target.closest('.lc-name');
  const e = nm && library.find((x) => x.id === nm.closest('.lib-card').dataset.id);
  if (!e) return;
  const card = nm.closest('.lib-card');
  card.draggable = false;
  nm.addEventListener('blur', () => { card.draggable = true; }, { once: true });
  inlineRename(nm, e.name, async (v) => { await libPut({ ...e, name: v }); await reloadLibrary(); toast(`✏️ ${v}`); });
});
$('#token-list').addEventListener('click', async (e) => {
  const li = e.target.closest('li');
  if (!li) return;
  const id = li.dataset.id;
  const t = getToken(id);
  if (!t) return;
  if (e.target.closest('.sheet-open')) return openSheetView(tokenSheet(t), { img: t.img, owner: t.owner });
  if (e.target.closest('.cast')) return openSpellPanel(id);
  if (e.target.closest('.ds-roll')) return net.role === 'client' ? net.send({ t: 'tpatch', id, patch: { deathSave: 1 } }) : deathSave(t);
  if (e.target.closest('.ds-stab')) return net.role !== 'client' && stabilize(t);
  if (e.target.closest('.rv-open')) return openRvPanel(id);
  if (e.target.closest('.roof-btn')) return toggleRoof(t);
  if (e.target.closest('.light-btn')) return requestTokenPatch(t, { light: t.light ? 0 : 1 });
  const rq = e.target.closest('[data-rq]');
  if (rq) {
    if (!(net.role !== 'client' || canMove(t)) || !isRev()) return;
    const sk = (t.rv?.skills || []).find((x) => x.id === rq.dataset.rq);
    return sk && rvUse(t, sk);
  }
  const chip = e.target.closest('.cond-chip');
  if (chip) { if (net.role !== 'client') removeCond(t, chip.dataset.cond); return; }
  if (e.target.closest('.cond-pop')) {
    const b = e.target.closest('[data-addcond]');
    if (b && net.role !== 'client') {
      const r = parseInt(li.querySelector('.cond-r')?.value, 10) || 0;
      const has = (t.conds || []).some((c) => c.id === b.dataset.addcond);
      if (has && !COND[b.dataset.addcond].lvl) removeCond(t, b.dataset.addcond, true); else addCond(t, b.dataset.addcond, r);
      condPopFor = id;
      renderTokenList();
    }
    return;
  }
  if (e.target.closest('.conds-btn')) { condPopFor = condPopFor === id ? null : id; return renderTokenList(); }
  if (net.role === 'client' && !e.target.closest('.focus')) { if (!e.target.closest('input, select')) selectToken(id); return; }
  if (e.target.closest('.del')) return removeToken(id);
  if (e.target.closest('.ai-tog')) {
    if (t.ai) delete t.ai; else t.ai = true;
    toast(t.ai ? `🤖 ${t.name}: тепер грає ШІ` : `${t.name}: знову керує людина`);
    renderTokenList();
    save();
    return;
  }
  if (e.target.closest('.focus')) { selectToken(id); return focusToken(id); }
  if (e.target.closest('.paint')) return paintToken(t);
  if (e.target.closest('.recut')) return recutToken(t);
  if (e.target.closest('.to-lib')) {
    await libPut({ id: uid(), name: t.name, kind: t.kind, icon: t.icon, fig: t.fig || null, en: t.en || null, color: t.color, size: t.size, maxHp: t.maxHp, initBonus: t.initBonus || 0, desc: t.desc || '', img: t.img || null, ...(t.rv ? { rv: structuredClone(t.rv), dexMod: t.dexMod, intMod: t.intMod } : {}) });
    toast(`${t.name} — збережено в бібліотеку 📚`);
    return reloadLibrary();
  }
  const hb = e.target.closest('.hp-btn');
  if (hb) {
    t.hp += +hb.dataset.d;
    li.querySelector('.hp').value = t.hp;
    refreshLabel(t);
    save();
    return;
  }
  if (!e.target.closest('input') && selectedId !== id) selectToken(id);
});
$('#token-list').addEventListener('change', (e) => {
  const li = e.target.closest('li');
  const t = li && getToken(li.dataset.id);
  if (t && e.target.classList.contains('alt')) return setAlt(t, +e.target.value || 0);
  if (!t || net.role === 'client') return;
  if (e.target.classList.contains('ti-owner')) { t.owner = e.target.value || null; save(); return; }
  if (e.target.classList.contains('ti-dv') || e.target.classList.contains('ti-light')) {
    t[e.target.classList.contains('ti-dv') ? 'dv' : 'light'] = +e.target.value || 0;
    fogRev++;
    save();
    return;
  }
  const aiRow = e.target.closest('.ti-ai');
  if (aiRow) {
    const v = (c) => aiRow.querySelector(c).value;
    t.ac = clamp(parseInt(v('.ai-ac'), 10) || 12, 1, 30);
    t.speed = clamp(parseInt(v('.ai-spd'), 10) || 30, 5, 120);
    t.atk = { name: v('.ai-atk').trim().slice(0, 30) || 'Атака', hit: clamp(parseInt(v('.ai-hit'), 10) || 0, -5, 20), dmg: v('.ai-dmg').trim().slice(0, 20) || '1d6', ranged: !!v('.ai-rng') };
    try { rollFormula(t.atk.dmg); } catch { t.atk.dmg = '1d6'; toast('Шкоду пиши як 1d8+2', true); }
    save();
    return;
  }
  if (e.target.classList.contains('hp')) { hpInput(t, e.target.value); renderTokenList(); save(); return; }
  if (e.target.classList.contains('maxhp')) t.maxHp = Math.max(0, parseInt(e.target.value, 10) || 0);
  refreshLabel(t);
  save();
});

/* ---------- 🐉 Бестіарій (SRD 5.1) ---------- */
// Дані великі, тож вантажимо їх, лише коли відкривають бестіарій
let BEST = null, bestOpen = '';
const bestMod = (v) => Math.floor((v - 10) / 2);
const BEST_ICON = [
  [/dragon|wyrmling|дракон/i, 'dragon'], [/skeleton/i, 'skeleton'], [/zombie|mummy|ghoul|ghast/i, 'zombie'],
  [/ghost|specter|wraith|shadow|banshee|will-o/i, 'ghost'], [/vampire|lich|wight/i, 'vampire'], [/goblin|hobgoblin|bugbear|kobold|gnoll/i, 'goblin'],
  [/troll/i, 'troll'], [/ogre|giant|ettin|oni|minotaur|orc/i, 'ogre'], [/wolf|worg|dog|hound|jackal|hyena|mastiff/i, 'wolf'],
  [/spider|ettercap|drider|scorpion|centipede|beetle|wasp|insect/i, 'spider'], [/mage|archmage|druid|hag|cult|lamia|naga|rakshasa/i, 'wizard'],
  [/priest|acolyte|deva|planetar|solar/i, 'cleric'], [/noble/i, 'noble'], [/commoner/i, 'peasant'], [/bandit|assassin|spy|thug|scout|drow/i, 'rogue'],
  [/guard|knight|veteran|gladiator|berserker|warrior|captain/i, 'warrior'], [/golem|armor|guardian|sword|rug/i, 'guardian'],
  [/fire|magma|salamander|azer|efreeti|hell hound|mephit/i, 'flame'],
];
const BEST_TYPE_ICON = { dragon: 'dragon', undead: 'skeleton', beast: 'bear', fiend: 'ogre', giant: 'ogre', elemental: 'wisp', construct: 'guardian', ooze: 'wisp', plant: 'bear', fey: 'elf', celestial: 'cleric', aberration: 'spider', monstrosity: 'bear', swarm: 'spider', humanoid: 'warrior' };
const bestIcon = (m) => (BEST_ICON.find(([re]) => re.test(m.en)) || [])[1] || BEST_TYPE_ICON[m.t] || 'bear';
async function loadBestiary() {
  if (BEST) return BEST;
  BEST = await import('./bestiary.js');
  if (document.documentElement.lang === 'en') for (const m of BEST.MONSTERS) m.n = m.en || m.n; // офіційні назви SRD
  $('#best-type').innerHTML = '<option value="">Усі типи</option>' + Object.entries(BEST.TYPES).sort((a, b) => tr(a[1]).localeCompare(tr(b[1]))).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  $('#best-credit').textContent = `${BEST.BESTIARY_CREDIT} ${FIG_CREDIT}`;
  return BEST;
}
function monsterToken(m) {
  const a = (m.at || []).find((x) => x.hit != null);
  return {
    name: m.n, en: m.en, kind: 'monster', icon: bestIcon(m), color: KINDS.monster.color, size: m.s, maxHp: m.hp, initBonus: bestMod(m.ab[1]),
    desc: `${BEST.TYPES[m.t] || ''}, НС ${BEST.crText(m.cr)}. ${(m.tr || []).map((k) => BEST.TRAITS[k]?.[0] || k).join(', ')}`.trim(),
    ac: m.ac, speed: parseInt(m.sp[0], 10) || 30,
    // Для «Реверсу»: характеристики з бестіарію, броня — щоб КЗ лишився як у статблоці
    rv: (() => {
      const [str, dex, con, int, wis, cha] = m.ab, body = Math.max(str, con), md = (v) => Math.floor((v - 10) / 2);
      return { stats: { body, dex, int, wis, cha }, armor: m.ac - (8 + Math.floor(1.5 * md(body) + 0.5 * md(dex))), load: { bonus: 0, mult: 1 }, trains: 0, skills: [], states: [], items: [] };
    })(),
    ...(a ? { atk: { name: a.n.slice(0, 30), hit: a.hit, dmg: (a.dmg || '1').replace(/\+(\d+d)/g, '+$1'), ranged: !!a.r } } : {}),
  };
}
function bestBlock(m) {
  const AB6 = ['СИЛ', 'СПР', 'СТА', 'ІНТ', 'МДР', 'ХАР'];
  const sg = (n) => (n >= 0 ? `+${n}` : `${n}`);
  const roll = (f, l) => `class="rollable" data-roll="${esc(f)}" data-label="${esc(l)}"`;
  const atk = (x) => `<div class="bb-atk"><b>${esc(x.n)}</b>${x.rc ? ` <small>(перезарядка ${x.rc})</small>` : x.day ? ` <small>(${esc(x.day)})</small>` : ''}
    ${x.hit != null ? `<span ${roll(`1d20${sg(x.hit)}`, x.n)}>${sg(x.hit)} влучання</span>` : ''}
    ${x.dc ? `<span>РК ${esc(x.dc)}${x.half ? ', успіх — половина' : ''}</span>` : ''}
    ${x.dmg ? `<span ${roll(x.dmg, `шкода ${x.n}`)}>${esc(x.dmg.replace(/d/g, 'к'))} ${esc(x.ty || '')}</span>` : ''}
    <small>${x.r ? `дальня${x.rng ? `, ${esc(x.rng)} фт` : ''}` : x.reach ? `досяжність ${x.reach} фт` : x.rng ? `${esc(x.rng)} фт` : ''}</small></div>`;
  const line = (k, v) => (v && v.length ? `<div><small>${k}</small> ${esc(Array.isArray(v) ? v.join(', ') : v)}</div>` : '');
  return `<div class="bb">
    <div class="bb-top"><span>КЗ <b>${m.ac}</b></span><span>Хіти <b>${m.hp}</b> <small>(${esc(m.hd.replace(/d/g, 'к'))})</small></span><span>Швидкість <b>${esc(m.sp.join(', '))} фт</b></span><span>НС <b>${BEST.crText(m.cr)}</b> <small>(${m.xp} досв.)</small></span></div>
    <div class="bb-ab">${m.ab.map((v, i) => `<div ${roll(`1d20${sg(bestMod(v))}`, AB6[i])}><small>${AB6[i]}</small><b>${v}</b><span>${sg(bestMod(v))}</span></div>`).join('')}</div>
    <div class="bb-lines">${line('Рятівні кидки', m.sv)}${line('Навички', m.sk)}${line('Вразливість', m.vul)}${line('Опір', m.res)}${line('Імунітет', m.imm)}${line('Імунітет до станів', m.ci)}${line('Чуття', [...(m.sen || []), `пасивна уважність ${m.pp}`])}</div>
    ${m.tr ? `<h5>Особливості</h5>${m.tr.map((k) => { const t = BEST.TRAITS[k]; return `<div class="bb-tr"><b>${esc(t?.[0] || k)}.</b> ${esc(t?.[1] || '')}</div>`; }).join('')}` : ''}
    <h5>Дії</h5>${m.ma ? `<div class="bb-tr"><b>Мультиатака.</b> ${esc(m.ma)}</div>` : ''}${(m.at || []).map(atk).join('')}
    ${m.ot ? `<div class="bb-tr"><small>Ще:</small> ${esc(m.ot.join(', '))}</div>` : ''}
    ${m.re ? `<h5>Реакції</h5><div class="bb-tr">${esc(m.re.join(', '))}</div>` : ''}
    ${m.la ? `<h5>Легендарні дії</h5><div class="bb-tr">${esc(m.la.join(', '))}</div>` : ''}
  </div>`;
}
async function renderBestiary() {
  if (!BEST) { try { await loadBestiary(); } catch { $('#best-list').innerHTML = '<p class="note">Бестіарій не завантажився</p>'; return; } }
  const q = $('#best-search').value.trim().toLowerCase(), ty = $('#best-type').value, cr = $('#best-cr').value;
  const [lo, hi] = cr ? cr.split('-').map(Number) : [0, 99];
  const list = BEST.MONSTERS.filter((m) => (!ty || m.t === ty) && m.cr >= lo && m.cr <= hi && (!q || m.n.toLowerCase().includes(q) || m.en.toLowerCase().includes(q) || tr(m.n).toLowerCase().includes(q)));
  list.sort((a, b) => a.cr - b.cr || tr(a.n).localeCompare(tr(b.n)));
  const MAX = 80;
  $('#best-count').textContent = `(${list.length})`;
  $('#best-list').innerHTML = list.slice(0, MAX).map((m) => `
    <div class="best-row ${m.id === bestOpen ? 'open' : ''}" data-id="${m.id}">
      <div class="best-head"><span class="best-cr" title="Небезпека (НС)">${BEST.crText(m.cr)}</span>
        <div class="best-name"><b>${esc(m.n)}</b><small>${esc(BEST.TYPES[m.t] || '')} · КЗ ${m.ac} · ❤ ${m.hp}</small></div>
        <button class="best-place shrink icon" title="Поставити на карту">➕</button>
        <button class="best-lib shrink icon" title="Зберегти в бібліотеку">📚</button></div>
      ${m.id === bestOpen ? bestBlock(m) : ''}
    </div>`).join('') + (list.length > MAX ? `<p class="note">Ще ${list.length - MAX} — уточни пошук чи фільтр</p>` : '') + (list.length ? '' : '<p class="note">Нікого не знайдено</p>');
}
$('#best-search').addEventListener('input', renderBestiary);
$('#best-type').addEventListener('change', renderBestiary);
$('#best-cr').addEventListener('change', renderBestiary);
$('#best-list').addEventListener('click', async (ev) => {
  const row = ev.target.closest('.best-row');
  const m = row && BEST?.MONSTERS.find((x) => x.id === row.dataset.id);
  if (!m) return;
  const r = ev.target.closest('[data-roll]');
  if (r) return doRoll(r.dataset.roll, m.n, r.dataset.label);
  if (ev.target.closest('.best-place')) return placeToken(monsterToken(m));
  if (ev.target.closest('.best-lib')) {
    await libPut({ id: uid(), ...monsterToken(m) });
    toast(`${m.n} — додано в бібліотеку 📚`);
    return reloadLibrary();
  }
  if (ev.target.closest('.best-head')) { bestOpen = bestOpen === m.id ? '' : m.id; renderBestiary(); }
});
$('#best-open').addEventListener('click', () => { showTab('lib'); renderBestiary(); $('#best-panel').scrollIntoView({ block: 'start' }); $('#best-search').focus(); });
document.querySelector('#tabs button[data-tab="lib"]')?.addEventListener('click', () => { if (!BEST) renderBestiary(); });
// Якщо сайт відкрився одразу на «Бібліотеці» — підвантажити бестіарій
setTimeout(() => { if (document.body.dataset.tab === 'lib' && !BEST) renderBestiary(); }, 0);

/* ---------- 📚 Бібліотека ---------- */
let library = [];
const libThumbs = new Map();
function libThumb(e) {
  if (e.img) return e.img;
  const key = `${e.icon}|${e.color}`;
  if (!libThumbs.has(key)) libThumbs.set(key, drawFigure(e).toDataURL());
  return libThumbs.get(key);
}
async function reloadLibrary() {
  try { library = await libAll(); } catch { library = []; toast('Бібліотека недоступна в цьому браузері', true); }
  renderLibrary();
}
function renderLibrary() {
  const q = $('#lib-search').value.trim().toLowerCase();
  const kind = $('#lib-filter').value;
  const paintingIds = new Set([...painting.values()].map((p) => p.job.libId).filter(Boolean));
  const queued = new Set(paintQueue.map((j) => j.libId).filter(Boolean));
  const list = library.filter((e) => (!kind || e.kind === kind) && (!q || e.name.toLowerCase().includes(q) || (e.desc || '').toLowerCase().includes(q)));
  $('#lib-count').textContent = library.length ? `(${library.length})` : '';
  $('#lib-empty').classList.toggle('hidden', library.length > 0);
  $('#lib-grid').innerHTML = list.map((e) => `
    <div draggable="true" class="lib-card ${paintingIds.has(e.id) || queued.has(e.id) ? 'painting' : ''} ${e.id === editingLibId ? 'editing' : ''}" data-id="${e.id}" title="${esc(e.desc || e.name)}">
      <img src="${libThumb(e)}" alt="" class="lc-place-img">
      <div class="lc-name" title="${tr('Двічі клікни, щоб перейменувати')}">${esc(e.name)}</div>
      <div class="lc-meta">${esc(KINDS[e.kind]?.label || '')}${e.maxHp ? ` · ❤${e.maxHp}` : ''}${paintingIds.has(e.id) ? ' · 🎨…' : queued.has(e.id) ? ' · ⏳' : ''}</div>
      <div class="lc-actions">
        <button class="lc-place" title="Поставити на карту">➕</button>
        <button class="lc-edit" title="Редагувати у формі">✏️</button>
        <button class="lc-paint" title="Намалювати ШІ">🎨</button>
        <button class="lc-recut" title="Довирізати фон">✂️</button>
        <button class="lc-del" title="Видалити з бібліотеки">✖</button>
      </div>
    </div>`).join('');
}
$('#lib-search').addEventListener('input', renderLibrary);
$('#lib-filter').addEventListener('change', renderLibrary);

$('#lib-save').addEventListener('click', async () => {
  const f = readForm();
  const id = editingLibId || uid();
  await libPut({ id, ...f });
  toast(editingLibId ? `${f.name} — оновлено в бібліотеці 📚` : `${f.name} — додано в бібліотеку 📚`);
  resetForm();
  await reloadLibrary();
});

$('#lib-grid').addEventListener('click', async (ev) => {
  const card = ev.target.closest('.lib-card');
  const e = card && library.find((x) => x.id === card.dataset.id);
  if (!e) return;
  if (ev.target.closest('.lc-place') || ev.target.closest('.lc-place-img')) return placeToken(e);
  if (ev.target.closest('.lc-edit')) {
    editingLibId = e.id;
    fillForm(e);
    $('#lib-save-label').textContent = 'Оновити';
    $('#form-reset').classList.remove('hidden');
    $('#tok-name').scrollIntoView({ behavior: 'smooth', block: 'center' });
    return renderLibrary();
  }
  if (ev.target.closest('.lc-paint')) {
    return queuePaint({
      label: e.name, libId: e.id, info: e,
      done: async (url) => {
        await libPut({ ...e, img: url });
        if (editingLibId === e.id) setPendingImg(url);
        await reloadLibrary();
      },
    });
  }
  if (ev.target.closest('.lc-recut')) {
    if (!e.img) return toast('Спершу намалюй картинку 🎨');
    return queuePaint({
      label: e.name, libId: e.id, icon: '✂️',
      run: (onStatus) => recutDataURL(e.img, onStatus),
      done: async (url) => {
        await libPut({ ...e, img: url });
        if (editingLibId === e.id) setPendingImg(url);
        await reloadLibrary();
      },
    });
  }
  if (ev.target.closest('.lc-del')) {
    if (!confirm(`Видалити «${e.name}» з бібліотеки?`)) return;
    await libDelete(e.id);
    if (editingLibId === e.id) resetForm();
    await reloadLibrary();
  }
});

$('#lib-export').addEventListener('click', () => {
  if (!library.length) return toast('Бібліотека порожня');
  store.exportFile({ kind: 'kuznya-library', version: 1, entries: library }, 'biblioteka.json');
});
$('#lib-import').addEventListener('change', async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  try {
    const data = await store.importFile(f);
    const entries = Array.isArray(data) ? data : data.entries;
    if (!Array.isArray(entries)) throw new Error();
    let n = 0;
    for (const e of entries) {
      if (!e || !e.name) continue;
      await libPut({ ...e, id: e.id || uid() });
      n++;
    }
    toast(`Імпортовано в бібліотеку: ${n}`);
    await reloadLibrary();
  } catch {
    toast('Це не схоже на файл бібліотеки', true);
  }
});
reloadLibrary();

/* ================= 🤖 ШІ-гравець ================= */
let aiBusy = false;
const AI_AUTO_KEY = 'kuznya-svitiv.aiAuto';
try { $('#ai-auto').checked = localStorage.getItem(AI_AUTO_KEY) !== '0'; } catch { /* нема сховища */ }
$('#ai-auto').addEventListener('change', (e) => { try { localStorage.setItem(AI_AUTO_KEY, e.target.checked ? '1' : '0'); } catch { /* нема сховища */ } });
function maybeAiTurn() {
  if (net.role === 'client' || !state.init.round || !$('#ai-auto').checked || state.init.round > 50) return; // запобіжник від нескінченного бою
  const t = getToken(state.init.order[state.init.turn]);
  if (t?.ai) setTimeout(() => aiTurn(t, true), 700);
}
$('#ai-turn').addEventListener('click', () => {
  const t = getToken(state.init.round ? state.init.order[state.init.turn] : selectedId);
  if (!t) return toast('Кинь ініціативу або обери персонажа', true);
  aiTurn(t, false);
});
const hasFreeAI = () => { const en = getEnabled(); return FREE_AIS.some((a) => en[a.id] && (!a.needsKey || getApiKey(a.id))); };
// Бойові дані: з аркуша героя або з полів 🤖 у списку персонажів
async function aiProfile(t) {
  const spells = (t.spells || []).map((id) => SPELL[id]?.name).filter(Boolean);
  // Заговори з атакою (вогняний снаряд, промінь холоду…): шкода росте на 5, 11 і 17 рівнях
  const tier = 1 + [5, 11, 17].filter((l) => (t.charLevel || 1) >= l).length;
  const cantrips = (t.spells || []).map((id) => SPELL[id]).filter((sp) => sp && sp.level === 0 && sp.fx?.atk && sp.fx.dmg)
    .map((sp) => ({ name: sp.name, hit: t.spellSrc?.[sp.id]?.[1] ?? t.spellAtk ?? 5, dmg: sp.fx.dmg.replace(/^(\d*)d/, (_, n) => `${(+n || 1) * tier}d`), ranged: sp.fx.atk === 'r', fx: sp.fx }));
  if (t.sheetId) {
    try {
      const s = (await sheetsAll()).find((x) => x.id === t.sheetId);
      if (s && s.mode !== 'reverse') {
        const d = computeSheet(s);
        return { ac: d.ac, speed: d.speed, spells, attacks: [...d.attacks.map((a) => ({ name: a.name, hit: a.hit, dmg: a.dmgFormula, ranged: !!a.ranged })), ...cantrips] };
      }
    } catch { /* аркуш недоступний — беремо прості дані */ }
  }
  const def = t.kind === 'monster' ? { name: 'Атака', hit: 4, dmg: '1d8+2' } : { name: 'Зброя', hit: 4, dmg: '1d6+2' };
  return { ac: t.ac ?? 12, speed: t.speed ?? 30, spells, attacks: [t.atk?.name ? t.atk : def, ...cantrips] };
}
// Карта для пошуку шляху: стіни й скелі; зачинені двері ШІ відчиняє, замкнені — ні
function aiWorld() {
  const W = map.width, doors = state.map.doors || {}, locks = map.locks || {};
  const closed = (i) => map.cells[i] === T.DOOR && !doors[i]?.o;
  const locked = (i) => closed(i) && locks[i] && !doors[i]?.u;
  return {
    w: W, h: map.height,
    passable: (x, y) => isWalkable(x, y) && !locked(y * W + x),
    blocksSight: (x, y) => { const i = y * W + x, c = map.cells[i]; return c === T.WALL || c === T.VOID || closed(i); },
    occupied: (x, y, s, id) => occupied(x, y, s, id),
    size: (o) => occ(o),
  };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function walkToken(t, path) {
  // Фігурку переставляють, як у шахах: підняли — перенесли — поставили
  const place = async () => {
    const v = views.get(t.id);
    if (!v || v.target.equals(tokenWorld(t))) return;
    const d = Math.hypot(v.target.x - tokenWorld(t).x, v.target.z - tokenWorld(t).z);
    v.target.copy(tokenWorld(t));
    if (net.role === 'host') netMove({ t: 'move', id: t.id, x: t.x, y: t.y });
    await sleep(Math.min(950, 420 + d * 60) + 80);
  };
  for (const c of path) {
    // Зачинені двері на шляху — донести до них фігурку й відчинити
    let door = false;
    for (let j = 0; j < occ(t); j++) for (let i = 0; i < occ(t); i++) {
      const k = (c.y + j) * map.width + c.x + i;
      if (map.cells[k] === T.DOOR && !state.map.doors?.[k]?.o) {
        if (!door) await place();
        door = true;
        useDoor(viewLevel, k); log(`🚪 ${esc(t.name)} відчиняє двері`, 'info'); await sleep(250);
      }
    }
    t.x = c.x; t.y = c.y;
  }
  await place();
  if (path.length) { checkKeys(t); checkFields(t); }
}
// 3D-фігурка розвертається до цілі й б'є (або чаклує)
function figAct(t, anim, target) {
  const v = t && views.get(t.id);
  if (!v?.fig?.play) return;
  if (target && target.id !== t.id) { const a = tokenWorld(t), b = tokenWorld(target); if (Math.hypot(b.x - a.x, b.z - a.z) > 0.05) v.yaw = Math.atan2(b.x - a.x, b.z - a.z); }
  v.fig.play(anim, true);
}
async function aiAttack(t, a, o) {
  figAct(t, 'attack', o);
  const r = rollFormula(`1d20${fmtMod(a.hit)}`);
  const ac = (await aiProfile(o)).ac;
  const crit = r.nat === 20;
  if (a.fx) {
    const ow = tokenWorld(t), tw = tokenWorld(o);
    const fx = { shape: a.fx.shape, size: a.fx.size || 5, type: a.fx.type, ox: ow.x, oz: ow.z, x: tw.x, z: tw.z, dir: Math.atan2(tw.z - ow.z, tw.x - ow.x), level: t.level ?? 0, n: 1, targets: [{ x: tw.x, z: tw.z }] };
    playFx(fx);
    sendFx(fx, t.id);
  }
  const head = `🎯 <b>${esc(t.name)}</b> → ${esc(o.name)}: ${esc(a.name)} — ${describeRoll(r)} = <b>${r.total}</b> проти КЗ ${ac}`;
  if (r.nat === 1 || (!crit && r.total < ac)) return log(`${head}: промах`, '');
  const d = rollFormula(crit ? critFormula(a.dmg) : a.dmg);
  const dmg = Math.max(1, d.total);
  hurt(o, dmg);
  refreshLabel(o);
  renderTokenList();
  log(`${head}: ${crit ? '<b>критичне влучання!</b>' : 'влучає'} ${describeRoll(d)} = <b>${dmg}</b> шкоди (${o.hp}/${o.maxHp})${o.hp === 0 ? ' — падає!' : ''}`, o.hp === 0 ? 'fail' : 'info');
}
async function aiTurn(t, auto) {
  if (aiBusy || net.role === 'client') return;
  if ((t.level ?? 0) !== viewLevel) return toast(`${t.name} на іншому поверсі — перемкнись туди`, true);
  aiBusy = true;
  $('#ai-turn').disabled = true;
  let goOn = true;
  try {
    if (t.hp <= 0) { log(t.kind === 'monster' ? `☠️ ${esc(t.name)} переможений — хід пропущено` : `🤖 ${esc(t.name)} лежить без тями — хід пропущено (кидки від смерті — за майстром)`, 'info'); return; }
    const P = await aiProfile(t);
    if (isRev()) revEnsure(t);
    const world = aiWorld();
    const s = occ(t);
    const others = state.tokens.filter((o) => o.id !== t.id && (o.level ?? 0) === (t.level ?? 0) && o.hp > 0);
    const foes = others.filter((o) => sideOf(o) !== sideOf(t));
    let plan = null;
    if (!coach && hasFreeAI()) {
      toast(`🤖 ${t.name} обмірковує хід…`);
      const { system, user } = aiPrompt(world, t, s, P, others, { round: state.init.round || 1, lang: aiLangWord(), rev: isRev() ? { od: t.od, mana: t.mana, skills: (t.rv?.skills || []).filter((x) => x.cat !== 'ps' && (!x.prog || x.learned)).map((x) => { const c = skillCost(x); return `${c.name} (${c.pts} ${c.type === 'or' ? 'ОР' : 'ОД'}${c.mana ? `, ${c.mana} мани` : ''}${c.desc ? `: ${c.desc.slice(0, 80)}` : ''})`; }).slice(0, 12) } : null });
      const text = await Promise.race([askFreeText(system, user).catch(() => null), sleep(25000).then(() => null)]);
      plan = parsePlan(text, t, P, others);
    }
    const needsTarget = (p) => p && !['retreat', 'hold'].includes(p.tactic) && !p.target;
    if (!plan || needsTarget(plan)) plan = { ...botPlan(world, t, s, P, foes), say: plan?.say || '' };
    if (!foes.length) {
      goOn = false; // ворогів не лишилось — не крутимо ходи далі
      coach?.on('over');
      log(`🏁 ${esc(t.name)}: ворогів більше немає. Заверши бій ✖ у вкладці «Бій»`, 'info');
      return;
    }
    if (plan.say) log(`🤖 <b>${esc(t.name)}</b>: «${esc(plan.say)}»`, 'info');
    if (isRev() && plan.skill) {
      const sk = (t.rv?.skills || []).find((x) => skillCost(x).name.toLowerCase() === plan.skill.toLowerCase());
      const r = sk && useSkill(t, sk);
      if (r?.ok) log(`🔄 <b>${esc(t.name)}</b> застосовує «${esc(r.cost.name)}» (${r.msg})${r.cost.desc ? `: ${esc(r.cost.desc)}` : ''} — майстре, розіграй ефект`, 'info');
    }
    const mv = planMove(world, t, s, P, plan, foes);
    await walkToken(t, mv.path);
    if (plan.tactic === 'retreat') log(`↩️ ${esc(t.name)} відступає`, 'info');
    else if (mv.dash) {
      if (isRev()) t.od = Math.max(0, t.od - COST.action);
      log(`🏃 ${esc(t.name)} біжить до ${esc(plan.target?.name || 'ворога')} (ривок — без атаки${isRev() ? `, −${COST.action} ОД` : ''})`, 'info');
    }
    else if (plan.tactic === 'hold') log(`🛡️ ${esc(t.name)} ${foes.length ? 'ухиляється й чекає' : 'не бачить ворогів'}`, 'info');
    else if (plan.tactic === 'spell' && plan.spell) {
      const sp = isRev() && SPELLS.find((x) => x.name === plan.spell);
      const c = sp && spellCost(sp, sp.level);
      if (c) { t.mana = Math.max(0, t.mana - c.mana); t.od = Math.max(0, t.od - c.od); t.or = Math.max(0, t.or - c.or); }
      log(`✨ <b>${esc(t.name)}</b> читає «${esc(plan.spell)}»${plan.target ? ` на ${esc(plan.target.name)}` : ''}${c ? ` (−${c.mana} мани)` : ''} — майстре, розіграй ефект (✨ біля персонажа)`, 'info');
    } else if (mv.act) {
      // Обрана ціль, а якщо до неї не дістати — будь-який ворог у досяжності
      const reachable = (o, a) => (a.ranged ? gap(t, s, o, occ(o)) <= 16 && canSee(world, t, s, o, occ(o)) : gap(t, s, o, occ(o)) <= 1);
      const pick = (o) => [plan.attack, bestAttack(P, plan.tactic === 'ranged'), bestAttack(P, false), bestAttack(P, true)].filter(Boolean).find((a) => reachable(o, a));
      let target = plan.target, a = target && pick(target);
      if (!a) for (const o of [...foes].sort((x, y) => x.hp - y.hp)) { a = pick(o); if (a) { target = o; break; } }
      if (a) {
        await aiAttack(t, a, target);
        if (isRev()) {
          // Реверс: кожна атака — 8 ОД; поки вистачає — б'є ще (ту саму ціль або іншу в досяжності)
          t.od = Math.max(0, t.od - COST.action);
          while (t.od >= COST.action) {
            let tg = target.hp > 0 ? target : null, aa = tg && pick(tg);
            if (!aa) for (const o of foes.filter((x) => x.hp > 0).sort((x, y) => x.hp - y.hp)) { aa = pick(o); if (aa) { tg = o; break; } }
            if (!aa) break;
            t.od -= COST.action;
            await sleep(600);
            log(`⚡ ${esc(t.name)}: ОД ще є — атакує знову (лишилось ${t.od} ОД)`, 'info');
            await aiAttack(t, aa, tg);
          }
          renderInit();
        }
      } else log(`${esc(t.name)} не дістає до ворогів`, 'info');
    }
  } finally {
    aiBusy = false;
    $('#ai-turn').disabled = false;
    save();
    // Хід ШІ закінчено — передати чергу далі (наступний ШІ піде сам, людина — ходить сама)
    if (goOn && auto && $('#ai-auto').checked && state.init.round && state.init.order[state.init.turn] === t.id) setTimeout(nextTurn, 1300);
  }
}

/* ================= 🔄 Правила бою: класика або «Реверс» (ОД · ОР · мана) ================= */
function isRev() { return state.rules === 'reverse'; }
var heroesMode = null; // для якого режиму зараз показано список героїв
// Шкода: спершу знімає тимчасові хіти (стани Реверсу), потім звичайні
function hurt(t, dmg) {
  const temp = Math.min(+t.thp || 0, dmg);
  if (temp) { t.thp -= temp; if (!t.thp) delete t.thp; }
  const prev = t.hp, real = dmg - temp;
  t.hp = Math.max(0, t.hp - real);
  if (!dying(t) || net.role === 'client' || real <= 0) return;
  // ☠️ Миттєва смерть: шкода понад нуль не менша за найбільші хіти. Удар по тому, хто вже лежить, — провал кидка від смерті
  if (prev > 0) {
    if (real - prev >= t.maxHp) killHero(t, 'шкода така сильна, що смерть настає миттєво');
    else fallDown(t);
  } else if (t.ds && !t.ds.dead) {
    if (real >= t.maxHp) killHero(t, 'удар добиває лежачого');
    else deathMark(t, 1, 'отримує удар, лежачи без тями');
  }
}

/* ================= 💀 Кидки від смерті (як у D&D 5e) =================
   Герой на 0 хітів падає без тями. На початку свого ходу кидає d20: 10+ — успіх, менше — провал, 1 — два провали,
   20 — приходить до тями з 1 хітом. Три успіхи — стабілізований (лежить, але не вмирає), три провали — смерть.
   Будь-яке лікування піднімає героя, а шкода лежачому — ще один провал. Монстри на 0 хітів просто гинуть. */
const dying = (t) => isHero(t) && t.maxHp > 0 && t.hp <= 0;
const dsMarks = (ds) => `<span class="ds-marks"><span class="ds-ok">${'●'.repeat(ds.s)}${'○'.repeat(3 - ds.s)}</span> <span class="ds-bad">${'●'.repeat(ds.f)}${'○'.repeat(3 - ds.f)}</span></span>`;
function fallDown(t) {
  t.ds = { s: 0, f: 0 };
  log(`💀 ${esc(t.name)} падає без тями! З наступного ходу — кидки від смерті`, 'fail');
}
function killHero(t, why) {
  t.ds = { s: 0, f: 3, dead: true };
  log(`☠️ ${esc(t.name)} гине: ${why}`, 'fail');
}
function deathMark(t, n, why) {
  const ds = (t.ds ||= { s: 0, f: 0 });
  delete ds.stable;
  ds.f = Math.min(3, ds.f + n);
  if (ds.f >= 3) return killHero(t, `${why} — третій провал`);
  log(`💀 ${esc(t.name)}: ${why} — провал ${dsMarks(ds)}`, 'fail');
}
// Сам кидок робить майстер; гравець просить через мережу — кубик чесний, на боці майстра
function deathSave(t) {
  if (!dying(t) || t.ds?.dead || t.ds?.stable) return;
  const ds = (t.ds ||= { s: 0, f: 0 });
  const res = rollFormula('1d20');
  showRoll(res);
  const d = res.total;
  if (d === 20) {
    t.hp = 1;
    delete t.ds;
    log(`🌟 ${esc(t.name)}: кидок від смерті — <b>20</b>! Приходить до тями з 1 хітом`, 'crit');
  } else {
    if (d === 1) ds.f += 2; else if (d >= 10) ds.s++; else ds.f++;
    ds.f = Math.min(3, ds.f);
    if (ds.f >= 3) killHero(t, `кидок від смерті — <b>${d}</b>, третій провал`);
    else if (ds.s >= 3) { ds.stable = true; log(`🩹 ${esc(t.name)}: кидок від смерті — <b>${d}</b>, третій успіх. Стабілізований: лежить без тями, але вже не вмирає`, 'crit'); }
    else log(`💀 ${esc(t.name)}: кидок від смерті — <b>${d}</b>${d === 1 ? ' (1 — два провали!)' : d >= 10 ? ' — успіх' : ' — провал'} ${dsMarks(ds)}`, d >= 10 ? 'info' : 'fail');
  }
  afterDs(t);
}
// 🩹 Стабілізувати (Медицина СК 10, «Щадити вмираючого», набір цілителя)
function stabilize(t) {
  if (!dying(t) || t.ds?.dead) return;
  t.ds = { s: 3, f: t.ds?.f || 0, stable: true };
  log(`🩹 ${esc(t.name)} стабілізований: лежить без тями, але більше не кидає від смерті`, 'info');
  afterDs(t);
}
function afterDs(t) {
  refreshLabel(t);
  renderTokenList();
  renderInit();
  save();
}
// Хіти змінились іншим шляхом (лікування, правка числа, відпочинок): підняти героя чи покласти
function deathTrack(t, prev) {
  if (net.role === 'client' || !isHero(t) || !t.maxHp) return;
  if (t.hp > 0 && t.ds) {
    const wasDead = t.ds.dead;
    delete t.ds;
    log(wasDead ? `✨ ${esc(t.name)} повертається до життя` : `💚 ${esc(t.name)} приходить до тями (${t.hp}/${t.maxHp})`, 'crit');
    renderTokenList();
  } else if (t.hp <= 0 && prev > 0 && !t.ds) { fallDown(t); renderTokenList(); }
}
// Герої, поставлені на карту раніше, ще не мають СПР/ІНТ — беремо з їхніх аркушів
async function fillSheetMods() {
  const need = (t) => t.sheetId && (t.dexMod == null || !t.sheet || (isRev() && !t.rv?.stats));
  if (net.role === 'client' || !state.tokens.some(need)) return;
  try {
    const all = await sheetsAll();
    for (const t of state.tokens.filter(need)) {
      const s = all.find((x) => x.id === t.sheetId);
      if (!s) continue;
      if (s.mode === 'reverse') { if (!t.sheet) t.sheet = sheetSnapshot(s); continue; }
      const d = computeSheet(s);
      t.dexMod = d.m.dex; t.intMod = d.m.int;
      if (!t.sheet) t.sheet = sheetSnapshot(s);
      if (isRev()) { if (!t.rv?.stats) revInitStats(t, d.ab); revRest(t); }
    }
    renderInit();
    save();
  } catch { /* аркуші недоступні */ }
}
if (isRev()) setTimeout(fillSheetMods, 500);
$('#rules-select').innerHTML = Object.entries(RULES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
function setRules(v) {
  if (net.role === 'client') return renderRev();
  state.rules = v === 'reverse' ? 'reverse' : 'srd';
  if (isRev()) { state.tokens.forEach(revEnsure); fillSheetMods(); }
  log(`🔄 Правила бою: <b>${esc(RULES[state.rules])}</b>`, 'info');
  renderInit();
  renderSpellPanel();
  save();
}
$('#rules-select').addEventListener('change', (e) => setRules(e.target.value));
$('#rules-btn').addEventListener('click', () => {
  if (net.role === 'client') return toast(tr('Правила бою обирає майстер'));
  const to = isRev() ? 'srd' : 'reverse';
  if (!confirm(tr(to === 'reverse'
    ? 'Увімкнути «Реверс»? Замість звичайних дій — очки дій (ОД), очки реакцій (ОР) і мана. Панель «Реверсу» й 📖 книга з\'являться на вкладці «⚔️ Бій».'
    : 'Повернутися до класичних правил 5e?'))) return;
  setRules(to);
  if (to === 'reverse') document.querySelector('nav [data-tab="fight"], [data-tab="fight"]:not(section)')?.click();
});

// ❤ ХП, ОД, ОР, мана у вкладці «Бій»: поточні значення можна змінити. Монстрам і NPC майстер ставить завдану шкоду,
// а гравці бачать лише її (без хітів)
const isFoe = (t) => t.kind === 'monster' || t.kind === 'npc';
function hideHp(t) { return isRev() && net.role === 'client' && isFoe(t) && !canMove(t); }
function revVitals(t, m, host, mine) {
  const dmg = Math.max(0, (+t.maxHp || 0) - (+t.hp || 0));
  if (hideHp(t)) return `<div class="rv-vit"><span class="rv-dmg">💥 Завдано шкоди: <b>${dmg}</b></span></div>`;
  const ro = mine ? '' : 'disabled';
  const f = (k, v, lbl, max) => `<label class="rv-v"><span>${lbl}</span><input type="number" min="0" data-rc="${k}" value="${v ?? 0}" ${ro}>${max != null ? `<small>/ ${max}</small>` : ''}</label>`;
  return `<div class="rv-vit">
    <label class="rv-v hp"><span>❤ ХП</span><input type="number" data-rc="hp" value="${+t.hp || 0}" ${ro}><small>/</small><input type="number" min="0" data-rc="maxHp" value="${+t.maxHp || 0}" title="Найбільше" ${ro}></label>
    ${isFoe(t) && host ? `<label class="rv-v dmg" title="Скільки шкоди вже завдали. Гравці бачать лише це число"><span>💥 Завдана шкода</span><input type="number" min="0" data-rc="dmg" value="${dmg}"></label>` : ''}
    ${f('od', t.od, 'ОД', m.od)}${f('or', t.or, 'ОР', m.or)}${f('mana', t.mana, 'Мана', m.mana)}
  </div>`;
}

function renderRev() {
  const box = $('#rev-box'), on = isRev(), sel = $('#rules-select');
  if (heroesMode !== on) { heroesMode = on; renderHeroes(); }
  if (sel.value !== (state.rules || 'srd')) sel.value = state.rules || 'srd';
  sel.disabled = net.role === 'client';
  const rb = $('#rules-btn');
  if (rb) {
    rb.classList.toggle('on', on);
    rb.innerHTML = on ? '🌀' : '⚔️';
    document.body.classList.toggle('rev-mode', on);
    rb.title = tr(on ? 'Правила бою: «Реверс» (ОД · ОР · мана). Клік — класика 5e' : 'Правила бою: класика 5e. Клік — «Реверс» (ОД · ОР · мана)');
    rb.classList.toggle('ro', net.role === 'client');
  }
  box.classList.toggle('hidden', !on);
  if (!on) return;
  const cur = state.init.round ? getToken(state.init.order[state.init.turn]) : null;
  const t = getToken(selectedId) || cur;
  if (!t) { box.innerHTML = '<p class="note">Обери персонажа, щоб витрачати його ОД, ОР і ману. ОД і ОР відновлюються на початку його ходу, мана — щораунду.</p>'; return; }
  const m = revEnsure(t), host = net.role !== 'client', mine = host || canMove(t);
  const num = (k, v, lbl, attr = 'rb') => `<label>${lbl}<input type="number" data-${attr}="${k}" value="${v || 0}"></label>`;
  box.innerHTML = `
    <div class="rv-head"><b>${esc(t.name)}</b>${t === cur ? ' <small>— його хід</small>' : ''}${revBadge(t)}</div>
    <button class="rv-book" data-rv="book" title="Уміння, прийоми, стани й предмети персонажа">📖 Книга: уміння, стани, предмети${(t.rv?.skills?.length || 0) + (t.rv?.states?.filter((s) => s.active).length || 0) ? ` <small>(${t.rv.skills.length} · ${t.rv.states.filter((s) => s.active).length})</small>` : ''}</button>
    ${mine ? revQuickHtml(t) : ''}
    ${mine && rvUndo[t.id] ? `<button class="rv-undo" data-rv="undo" title="Повернути ОД, ОР, ману й книгу як до прийому">↶ Скасувати «${esc(rvUndo[t.id].name)}»</button>` : ''}
    ${revVitals(t, m, host, mine)}
    ${host ? `<div class="rv-pen"><span>Ефект на наступний хід:</span><input type="number" class="rv-n" min="1" max="30" value="4">
      <button data-rv="penod" title="Наступного ходу в нього буде менше ОД">−ОД</button><button data-rv="penor" title="Наступного ходу в нього буде менше ОР">−ОР</button>
      ${t.odPen || t.orPen ? `<small>чекає: ${t.odPen ? `−${t.odPen} ОД ` : ''}${t.orPen ? `−${t.orPen} ОР` : ''}</small>` : ''}</div>
    <details class="rv-more" ${revMoreOpen ? 'open' : ''}><summary>⚙️ Бонуси спорядження й ефектів</summary>
      <div class="rv-grid">${num('od', t.rb?.od, 'ОД ±')}${num('or', t.rb?.or, 'ОР ±')}${num('mana', t.rb?.mana, 'Мана ±')}${num('regen', t.rb?.regen, 'Відн. ±')}</div>
      <p class="note">Характеристики (Статура, Спритність, Інтелект…) — у 📖 Книзі, вкладка «🧍 Характеристики». Разом: ОД ${m.od}, ОР ${m.or}, мана ${m.mana} (+${m.regen} за раунд), КЗ ${revAC(t)}.</p>
      <button data-rv="rest">🌙 Відпочинок: усе повне</button>
    </details>` : ''}`;
}
var revMoreOpen = false;
$('#rev-box').addEventListener('toggle', (e) => { if (e.target.matches('.rv-more')) revMoreOpen = e.target.open; }, true);
const revSpend = {};
$('#rev-box').addEventListener('click', (e) => {
  const b = e.target.closest('[data-rv]');
  const t = getToken(selectedId) || (state.init.round ? getToken(state.init.order[state.init.turn]) : null);
  // ⚡ Швидкий прийом: одним кліком, без відкриття книги
  const rq = e.target.closest('[data-rq]');
  if (rq && t && (net.role !== 'client' || canMove(t))) {
    const sk = (t.rv?.skills || []).find((x) => x.id === rq.dataset.rq);
    return sk && rvUse(t, sk);
  }
  if (!b || !t) return;
  const k = b.dataset.rv, host = net.role !== 'client';
  if (k === 'book') return openRvPanel(t.id);
  if (k === 'undo') {
    const u = rvUndo[t.id];
    if (!u || !(host || canMove(t))) return;
    delete rvUndo[t.id];
    Object.assign(t, { od: u.od, or: u.or, mana: u.mana });
    t.rv = u.rv;
    commitRv(t, { od: t.od, or: t.or, mana: t.mana, rvLog: `↶ скасовує «${u.name}»` });
    return renderTokenList();
  }
  revEnsure(t);
  if (revSpend[k]) {
    const [f, n, what] = revSpend[k];
    if (n > 0 && t[f] < n) return toast(`${t.name}: не вистачає ${f === 'od' ? 'ОД' : 'ОР'} (${t[f]})`, true);
    const v = clamp(t[f] - n, 0, revMax(t)[f]);
    if (what) log(`${f === 'or' ? '🛡️' : '⚔️'} ${esc(t.name)}: ${what} (−${n} ${f === 'od' ? 'ОД' : 'ОР'}, лишилось ${v})`, 'info');
    return requestTokenPatch(t, { [f]: v });
  }
  if (!host) return;
  if (k === 'penod' || k === 'penor') {
    const n = clamp(parseInt($('#rev-box .rv-n').value, 10) || 1, 1, 30), f = k === 'penod' ? 'odPen' : 'orPen';
    t[f] = (t[f] || 0) + n;
    log(`⏬ ${esc(t.name)}: −${n} ${f === 'odPen' ? 'ОД' : 'ОР'} на наступний хід`, 'info');
  }
  if (k === 'rest') { revRest(t); log(`🌙 ${esc(t.name)} відпочиває: ОД, ОР і мана повні`, 'info'); }
  renderInit();
  save();
});
$('#rev-box').addEventListener('change', (e) => {
  const t = getToken(selectedId) || (state.init.round ? getToken(state.init.order[state.init.turn]) : null);
  if (!t) return;
  if (e.target.dataset.rc) return setVital(t, e.target.dataset.rc, e.target.value);
  if (net.role === 'client') return;
  const el = e.target, v = clamp(parseInt(el.value, 10) || 0, -50, 200);
  if (el.dataset.rf) t[el.dataset.rf] = clamp(v, -5, 10);
  else if (el.dataset.rb) t.rb = { ...(t.rb || {}), [el.dataset.rb]: v };
  else return;
  const m = revMax(t);
  t.od = Math.min(t.od, m.od); t.or = Math.min(t.or, m.or); t.mana = Math.min(t.mana, m.mana);
  renderInit();
  save();
});

// Змінити поточне / найбільше значення (ХП, ОД, ОР, мана) або завдану шкоду монстру
function setVital(t, k, raw) {
  if (!(net.role !== 'client' || canMove(t))) return;
  const v = Math.round(+raw || 0);
  if (k === 'dmg') {
    if (net.role === 'client') return;
    return requestTokenPatch(t, { hp: Math.max(0, (+t.maxHp || 0) - Math.max(0, v)) });
  }
  requestTokenPatch(t, { [k]: v });
}

/* ----- 📖 Книга персонажа (Реверс): уміння, стани, предмети ----- */
const rvPanel = document.createElement('div');
rvPanel.id = 'rv-panel';
rvPanel.className = 'hidden';
stage.appendChild(rvPanel);
let rvp = { id: null, view: 'skills', edit: null, q: '' };
// ↶ Останнє застосування прийому — щоб скасувати помилковий клік
const rvUndo = {};
function openRvPanel(id) {
  const t = getToken(id);
  if (!t) return;
  rvp = { id, view: rvp.id === id ? rvp.view : 'skills', edit: null, q: rvp.id === id ? rvp.q : '' };
  selectToken(id);
  renderRvPanel();
}
function renderRvPanel() {
  const t = rvp.id && getToken(rvp.id);
  if (!t || !isRev()) { rvPanel.classList.add('hidden'); return; }
  // Не перемальовувати під час заповнення форми (інакше зітреться введене)
  if (rvp.edit && rvPanel.contains(document.activeElement) && document.activeElement.matches('input, textarea, select')) return;
  rvPanel.innerHTML = rvPanelHtml(t, rvp.view, rvp.edit, net.role !== 'client' || canMove(t), rvp.q);
  rvPanel.classList.remove('hidden');
}
// Книга героя з аркуша зберігається і в аркуші — наступного разу він прийде з нею
async function saveRvToSheet(t) {
  if (!t.sheetId || net.role === 'client') return;
  try {
    const s = (await sheetsAll()).find((x) => x.id === t.sheetId);
    if (s) { s.rev = sanitizeRv(t.rv); await sheetPut(s); }
  } catch { /* аркуш недоступний */ }
}
// Зміна книги: у майстра — одразу, у гравця — через майстра
function commitRv(t, extra = {}) {
  if (net.role === 'client') { net.send({ t: 'tpatch', id: t.id, patch: { rv: t.rv, ...extra } }); renderRvPanel(); return; }
  if (extra.rvLog) log(`🔄 ${esc(t.name)}: ${esc(extra.rvLog)}`, 'info');
  if (t.rv?.stats) t.ac = revAC(t); // броня, щит, Статура й Спритність → КЗ (для атак ШІ)
  saveRvToSheet(t);
  renderInit();
  renderRvPanel();
  save();
}
// 🎲 Кидок формули прийому: «1к20+СТА» → к20 + модифікатор Статури
// Перевірка характеристики «Реверсу» й кидок формули прийому — кидає майстер (і за гравців теж)
function rvCheck(t, key) {
  if (!(key in STATS)) return null;
  const md = revMods(t)[key];
  const r = rollFormula(`1d20${fmtMod(md)}`);
  log(`🎲 ${esc(t.name)}: перевірка ${esc(tr(STATS[key]))} — ${describeRoll(r)} = <b>${r.total}</b>`, r.nat === 20 ? 'crit' : r.nat === 1 ? 'fail' : '');
  return r;
}
function rvSkillRoll(t, sk) {
  const c = skillCost(sk), r = rvRoll(t, c.roll);
  if (r) log(`🎲 ${esc(t.name)}: «${esc(c.name)}» — ${esc(r.text)}`, r.nat === 20 ? 'crit' : r.nat === 1 ? 'fail' : '');
  return r;
}
function rvRoll(t, formula) {
  if (!formula) return null;
  try {
    const r = rollFormula(revRollFormula(t, formula));
    showRoll(r);
    const plain = r.parts.map((p, i) => (p.flat !== undefined ? `${p.flat < 0 ? '−' : '+'}${Math.abs(p.flat)}` : `${p.sign < 0 ? '−' : i ? '+' : ''}[${p.kept.map((j) => p.rolls[j]).join(', ')}]`)).join(' ');
    return { ...r, text: `${formula}: ${plain} = ${r.total}${r.nat === 20 ? ' (20!)' : r.nat === 1 ? ' (1!)' : ''}` };
  } catch (err) { toast(`🎲 ${err.message}`, true); return null; }
}
// ▶ Застосувати прийом: списати ОД/ОР і ману, кинути формулу, записати в журнал
function rvUse(t, sk) {
  const snap = { od: t.od, or: t.or, mana: t.mana, rv: structuredClone(t.rv) };
  const r = useSkill(t, sk);
  if (!r.ok) return toast(r.msg, true);
  rvUndo[t.id] = { ...snap, name: r.cost.name };
  const roll = rvRoll(t, r.cost.roll);
  const text = `застосовує «${r.cost.name}» (${r.msg})${roll ? ` · 🎲 ${roll.text}` : ''}${r.cost.desc ? ` — ${r.cost.desc}` : ''}${r.learned ? ` · 🎓 вивчено «${r.learned}»!` : ''}`;
  if (r.learned) toast(`🎓 ${t.name} опанував «${r.learned}»`);
  commitRv(t, { od: t.od, or: t.or, mana: t.mana, rvLog: text });
  renderTokenList();
}
rvPanel.addEventListener('click', (e) => {
  const t = getToken(rvp.id);
  const b = e.target.closest('[data-rk]');
  if (e.target.closest('.rk-close')) { rvp.id = null; return renderRvPanel(); }
  if (!t || !b) return;
  const rv = rvOf(t), k = b.dataset.rk, card = b.closest('[data-id]'), cid = card?.dataset.id, upEl = b.closest('[data-up]');
  const sk = rvp.view === 'skills' && cid ? rv.skills.find((s) => s.id === cid) : null;
  if (k === 'tab') { rvp.view = b.dataset.v; rvp.edit = null; return renderRvPanel(); }
  if (!(net.role !== 'client' || canMove(t))) return;
  if (k === 'new') { rvp.edit = b.dataset.cat ? { cat: b.dataset.cat } : {}; return renderRvPanel(); }
  // Версії прийому (Ⅰ Ⅱ Ⅲ): перемикач; повтор у цей хід рахується спільно
  if (k === 'ver' && sk) {
    const up = b.dataset.up ? sk.ups.find((u) => u.id === b.dataset.up) : null;
    if (up && !up.learned) return toast(`«${up.name}» ще вивчається${up.prog ? ` (${up.prog.cur}/${up.prog.target} ${up.prog.unit})` : ''}`, true);
    sk.upId = up ? up.id : null;
    return commitRv(t);
  }
  // Порядок у розділі
  if ((k === 'mvup' || k === 'mvdn') && sk) {
    const same = rv.skills.filter((s) => s.cat === sk.cat);
    const j = same.indexOf(sk) + (k === 'mvup' ? -1 : 1);
    if (j < 0 || j >= same.length) return;
    moveSkill(rv, sk, same[j], k === 'mvdn');
    return commitRv(t);
  }
  if (k === 'prog1' && sk) {
    const x = learning(sk);
    if (!x) return;
    x.prog.cur = clamp((x.prog.cur || 0) + 1, 0, x.prog.target);
    let extra = {};
    if (x.prog.cur >= x.prog.target) { x.learned = true; extra = { rvLog: `🎓 вивчено «${x.name}»` }; toast(`🎓 ${t.name} опанував «${x.name}»`); }
    return commitRv(t, extra);
  }
  if (k === 'vedit' && rvp.edit?.id) { rvp.edit = { parent: rvp.edit.id, id: b.dataset.up }; return renderRvPanel(); }
  if (k === 'vdel' && rvp.edit?.id) {
    const p = rv.skills.find((s) => s.id === rvp.edit.id), u = p?.ups.find((x) => x.id === b.dataset.up);
    if (!u || !confirm(`Видалити версію «${u.name}»?`)) return;
    p.ups = p.ups.filter((x) => x !== u);
    if (p.upId === u.id) p.upId = null;
    return commitRv(t);
  }
  // 🎲 Перевірка характеристики: к20 + модифікатор
  if (k === 'check') {
    if (net.role === 'client') return net.send({ t: 'roll', kind: 'check', tok: t.id, stat: b.dataset.s });
    showRoll(rvCheck(t, b.dataset.s));
    return;
  }
  if (k === 'train') {
    if (net.role === 'client') { net.send({ t: 'tpatch', id: t.id, patch: { train: 1 } }); return; }
    const g = revTrain(t);
    refreshLabel(t);
    return commitRv(t, { rvLog: `🏋️ тренується: +${g} до найбільших хітів (${t.maxHp})` });
  }
  if (k === 'cancel') { rvp.edit = null; return renderRvPanel(); }
  if (k === 'save') {
    const err = rvSaveForm(t, rvp.view, rvp.edit, rvPanel);
    if (err) return toast(err, true);
    rvp.edit = null;
    return commitRv(t);
  }
  if (k === 'edit') { rvp.edit = { id: cid }; document.activeElement?.blur(); return renderRvPanel(); }
  if (k === 'up') { rvp.edit = { parent: cid }; return renderRvPanel(); }
  if (k === 'upedit') { rvp.edit = { parent: cid, id: upEl.dataset.up }; return renderRvPanel(); }
  if (k === 'del') {
    const list = { skills: rv.skills, states: rv.states, items: rv.items }[rvp.view];
    const i = list.findIndex((x) => x.id === cid);
    if (i >= 0 && confirm(`Видалити «${list[i].name}»?`)) list.splice(i, 1);
    return commitRv(t);
  }
  if (k === 'updel' && sk) { sk.ups = sk.ups.filter((u) => u.id !== upEl.dataset.up); if (sk.upId === upEl.dataset.up) sk.upId = null; return commitRv(t); }
  if (k === 'upact' && sk) { sk.upId = sk.upId === upEl.dataset.up ? null : upEl.dataset.up; return commitRv(t); }
  if (k === 'use' && sk) return rvUse(t, sk);
  // ⧉ Копія прийому, стану чи предмета — відразу під оригіналом
  if (k === 'dup') {
    const list = { skills: rv.skills, states: rv.states, items: rv.items }[rvp.view];
    const i = list.findIndex((x) => x.id === cid);
    if (i < 0) return;
    const c = structuredClone(list[i]);
    c.id = rid();
    if (c.ups) c.ups = c.ups.map((u) => ({ ...u, id: rid() })), c.upId = null;
    list.splice(i + 1, 0, c);
    return commitRv(t);
  }
  // ± Кількість предмета
  if (k === 'qm' || k === 'qp') {
    const it = rv.items.find((x) => x.id === cid);
    if (!it) return;
    it.qty = Math.max(0, (+it.qty || 1) + (k === 'qp' ? 1 : -1));
    if (it.qty <= 0) { if (!confirm(`«${it.name}» закінчився. Прибрати з книги?`)) { it.qty = 1; return; } rv.items = rv.items.filter((x) => x !== it); }
    return commitRv(t);
  }
  if (k === 'sclean') { rv.states = rv.states.filter((x) => x.active); return commitRv(t, { rvLog: 'прибирає минулі стани' }); }
  if (k === 'soff') { rv.states.forEach((x) => { x.active = false; }); return commitRv(t, { rvLog: 'знімає всі стани' }); }
  // 🎲 Кинути формулу прийому без витрат (перевірка, підрахунок шкоди)
  if (k === 'roll' && sk) {
    if (net.role === 'client') return net.send({ t: 'roll', kind: 'skill', tok: t.id, skill: sk.id });
    rvSkillRoll(t, sk);
    return;
  }
  // 📤 / 📥 Книга у файл і з файлу
  if (k === 'export') return store.exportFile({ kind: 'kuznya-rv-book', version: 1, name: t.name, rv: sanitizeRv(t.rv) }, `kniga-${(t.name || 'geroj').replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.json`);
  if (k === 'import') {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
    inp.addEventListener('change', async () => {
      const f = inp.files[0];
      if (!f) return;
      try {
        const data = await store.importFile(f);
        if (data?.kind !== 'kuznya-rv-book' || !data.rv) throw new Error();
        if (!confirm(`Замінити книгу «${t.name}» книгою з файлу${data.name ? ` («${data.name}»)` : ''}?`)) return;
        t.rv = sanitizeRv(data.rv);
        if (t.rv.stats) { const m = revMax(t); Object.assign(t, { od: Math.min(t.od ?? m.od, m.od), or: Math.min(t.or ?? m.or, m.or), mana: Math.min(t.mana ?? m.mana, m.mana) }); }
        commitRv(t, { rvLog: `📥 книга завантажена з файлу` });
        renderTokenList();
      } catch { toast('Це не схоже на файл книги «Реверсу»', true); }
    });
    inp.click();
    return;
  }
  if (k === 'prog' || k === 'learn') {
    const uid2 = b.dataset.u;
    const x = rv.skills.find((s) => s.id === uid2) || rv.skills.flatMap((s) => s.ups || []).find((u) => u.id === uid2);
    if (!x?.prog) return;
    if (k === 'learn') x.prog.cur = x.prog.target; else x.prog.cur = clamp((x.prog.cur || 0) + +b.dataset.d, 0, x.prog.target);
    let extra = {};
    if (x.prog.cur >= x.prog.target) { x.learned = true; extra = { rvLog: `🎓 вивчено «${x.name}»` }; }
    return commitRv(t, extra);
  }
  // 🧰 Набір прийомів: додає відсутні з шаблонів (назви — мовою інтерфейсу)
  if (k === 'kit') {
    const kit = SKILL_KITS[+b.dataset.i];
    if (!kit) return;
    const have = new Set(rv.skills.map((x) => x.name));
    let added = 0;
    for (const nm of kit.skills) {
      const p = SKILL_TPL.find((x) => x.name === nm);
      if (!p || have.has(tr(p.name)) || have.has(p.name)) continue;
      rv.skills.push({ id: rid(), used: 0, ups: [], upId: null, cat: p.cat, name: tr(p.name), desc: tr(p.desc || ''), roll: tr(p.roll || ''), cost: p.cost || 0, type: p.type || 'od', mana: p.mana || 0, prog: null, learned: true });
      added++;
    }
    if (!added) return toast('Усі прийоми цього набору вже є в книзі');
    return commitRv(t, { rvLog: `додає набір «${kit.name}» (${added})` });
  }
  if (k === 'preset') {
    const p = STATE_PRESETS[+b.dataset.i];
    rv.states.push({ id: rid(), active: true, od: 0, or: 0, hp: 0, mana: 0, thp: 0, ...structuredClone(p) });
    if (p.thp) grantTemp(t, p.thp);
    return commitRv(t, { rvLog: `отримує стан «${p.name}»` });
  }
  if (k === 'stog') {
    const s = rv.states.find((x) => x.id === cid);
    if (s) { s.active = !s.active; if (s.active && s.rounds === 0) s.rounds = 1; if (s.active && s.thp) grantTemp(t, s.thp); }
    return commitRv(t);
  }
  if (k === 'itog') {
    const it = rv.items.find((x) => x.id === cid);
    if (it) it.active = !it.active;
    const m = revMax(t);
    t.od = Math.min(t.od, m.od); t.or = Math.min(t.or, m.or); t.mana = Math.min(t.mana, m.mana);
    return commitRv(t, { rvLog: `${it.active ? 'активує' : 'знімає'} «${it.name}»` });
  }
  if (k === 'iuse') {
    const it = rv.items.find((x) => x.id === cid);
    if (!it) return;
    if (it.max && !it.charges) return toast(`«${it.name}»: зарядів немає`, true);
    if (it.cls === 'food' && it.spoiled && !confirm(`«${it.name}» зіпсувалося. Все одно з'їсти?`)) return;
    if (it.max) it.charges -= 1;
    const m = revEnsure(t), before = t.mana;
    if (it.restore) t.mana = Math.min(m.mana, Math.round((t.mana + it.restore) * 10) / 10);
    let healTxt = '';
    if (it.heal) {
      const hr = rvRoll(t, it.heal);
      if (hr) {
        const hp0 = +t.hp || 0;
        t.hp = Math.min(+t.maxHp || hp0 + hr.total, hp0 + Math.max(0, hr.total));
        healTxt = ` (❤️ +${t.hp - hp0}: ${hr.text})`;
        refreshLabel(t);
      }
    }
    // ➕ Знімає стани (протиотрута, бинти) і ⏳ дає стан (еліксир)
    let stTxt = '';
    if (it.cure) {
      const names = it.cure.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
      const gone = rv.states.filter((x) => x.active && names.some((nm) => nm === x.name.toLowerCase() || nm === tr(x.name).toLowerCase() || tr(nm) === tr(x.name).toLowerCase()));
      gone.forEach((x) => { x.active = false; });
      if (gone.length) stTxt += ` · знято: ${gone.map((x) => x.name).join(', ')}`;
    }
    if (it.state) {
      const p = STATE_PRESETS.find((x) => x.name === it.state || tr(x.name) === it.state);
      const st = { id: rid(), active: true, od: 0, or: 0, hp: 0, mana: 0, thp: 0, ...(p ? structuredClone(p) : { name: it.state, desc: '', rounds: 3 }) };
      rv.states.push(st);
      if (st.thp) grantTemp(t, st.thp);
      stTxt += ` · стан «${st.name}»`;
    }
    // Їжа й зілля без зарядів — витрачаються поштучно
    const eat = !it.max && (it.cls === 'food' || it.cls === 'potion');
    if (eat) { it.qty = (it.qty || 1) - 1; if (it.qty <= 0) rv.items = rv.items.filter((x) => x !== it); }
    const verb = it.cls === 'food' ? 'їсть' : it.cls === 'potion' ? "п'є" : 'використовує';
    return commitRv(t, { mana: t.mana, ...(healTxt ? { hp: t.hp } : {}), rvLog: `${verb} «${it.name}»${healTxt}${stTxt}${it.spoiled ? ' (зіпсоване!)' : ''}${it.restore ? ` (+${Math.round((t.mana - before) * 10) / 10} мани)` : ''}${it.max ? ` · зарядів ${it.charges}/${it.max}` : ''}${eat && it.qty > 0 ? ` · лишилось ${it.qty}` : ''}` });
  }
});
// Переставити вміння: before=false — поставити перед target, true — після
function moveSkill(rv, sk, target, after) {
  rv.skills.splice(rv.skills.indexOf(sk), 1);
  rv.skills.splice(rv.skills.indexOf(target) + (after ? 1 : 0), 0, sk);
}
// Характеристики, броня, вантаж — зміна в полях вкладки «🧍»
rvPanel.addEventListener('change', (e) => {
  const t = getToken(rvp.id), el = e.target;
  if (!t) return;
  // 📚 Шаблон: заповнює поля форми (далі можна змінити)
  if (el.matches('[data-f="tpl"]')) {
    const p = (rvp.view === 'items' ? ITEM_TPL : SKILL_TPL)[+el.value];
    if (!p) return;
    const set = (k, v) => { const x = rvPanel.querySelector(`[data-f="${k}"]`); if (x) x.value = v ?? ''; };
    for (const k of ['name', 'desc', 'roll', 'heal']) set(k, p[k] ? tr(p[k]) : '');
    if (rvp.view === 'items') {
      set('cls', p.cls); set('kg', p.kg || 0); set('qty', p.qty || 1); set('spoil', p.spoil ?? '');
      for (const k of ['b_ac', 'drain', 'restore', 'max', 'b_od', 'b_or', 'b_mana', 'b_regen']) set(k, p[k] || 0);
      set('state', p.state || ''); set('cure', p.cure || '');
    } else {
      set('cat', p.cat); set('cost', p.cost || 0); set('type', p.type || 'od'); set('mana', p.mana || '');
      rvPanel.querySelector('.rk-fight')?.classList.toggle('hidden', !['mv', 'sp'].includes(p.cat));
    }
    return;
  }
  if (el.matches('[data-f="cat"]')) { rvPanel.querySelector('.rk-fight')?.classList.toggle('hidden', !['mv', 'sp'].includes(el.value)); rvPanel.querySelector('.rk-sp')?.classList.toggle('hidden', el.value !== 'sp'); return; }
  if (el.dataset.vx) return setVital(t, el.dataset.vx, el.value);
  if (!el.dataset.st && !el.dataset.sx) return;
  if (!(net.role !== 'client' || canMove(t))) return;
  const rv = rvOf(t);
  revInitStats(t);
  const v = parseFloat(el.value) || 0;
  if (el.dataset.st) rv.stats[el.dataset.st] = clamp(Math.round(v), 1, 40);
  else if (el.dataset.sx === 'armor') rv.armor = clamp(Math.round(v), -10, 30);
  else if (el.dataset.sx === 'lbonus') rv.load = { ...(rv.load || { mult: 1 }), bonus: clamp(Math.round(v), -500, 2000) };
  else if (el.dataset.sx === 'lmult') rv.load = { ...(rv.load || { bonus: 0 }), mult: clamp(v, 0, 10) || 1 };
  t.ac = revAC(t);
  const m = revMax(t);
  t.od = Math.min(t.od, m.od); t.or = Math.min(t.or, m.or); t.mana = Math.min(t.mana, m.mana);
  commitRv(t);
});
// Перетягування рядків книги в межах розділу
let rkDrag = null;
rvPanel.addEventListener('dragstart', (e) => { const row = e.target.closest?.('.rk-row'); if (!row) return; rkDrag = row.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', rkDrag); row.classList.add('drag'); });
rvPanel.addEventListener('dragend', () => { rkDrag = null; rvPanel.querySelectorAll('.rk-row.drag, .rk-row.over').forEach((r) => r.classList.remove('drag', 'over')); });
rvPanel.addEventListener('dragover', (e) => {
  const row = e.target.closest?.('.rk-row');
  if (!rkDrag || !row || row.dataset.id === rkDrag) return;
  if (row.closest('.rk-cat') !== rvPanel.querySelector(`.rk-row[data-id="${rkDrag}"]`)?.closest('.rk-cat')) return;
  e.preventDefault();
  rvPanel.querySelectorAll('.rk-row.over').forEach((r) => r.classList.remove('over'));
  row.classList.add('over');
});
rvPanel.addEventListener('drop', (e) => {
  const row = e.target.closest?.('.rk-row'), t = getToken(rvp.id);
  if (!rkDrag || !row || !t) return;
  e.preventDefault();
  const rv = rvOf(t), sk = rv.skills.find((s) => s.id === rkDrag), tg = rv.skills.find((s) => s.id === row.dataset.id);
  if (!sk || !tg || sk === tg || sk.cat !== tg.cat) return;
  const r = row.getBoundingClientRect();
  moveSkill(rv, sk, tg, e.clientY > r.top + r.height / 2);
  rkDrag = null;
  commitRv(t);
});
// Підказка з описом при наведенні
rvPanel.addEventListener('mouseover', (e) => {
  const tip = rvPanel.querySelector('.rk-tip'), row = e.target.closest?.('[data-tip]');
  if (!tip) return;
  if (!row || !row.classList.contains('rk-name')) { tip.classList.add('hidden'); return; }
  tip.innerHTML = tr(row.dataset.tip);
  tip.classList.remove('hidden');
  const pr = rvPanel.getBoundingClientRect(), rr = row.getBoundingClientRect();
  const below = rr.bottom - pr.top + 4, h = tip.offsetHeight;
  tip.style.top = `${below + h > pr.height - 6 ? Math.max(4, rr.top - pr.top - h - 4) : below}px`;
  tip.style.left = `${Math.max(6, Math.min(rr.left - pr.left, pr.width - tip.offsetWidth - 6))}px`;
});
rvPanel.addEventListener('mouseleave', () => rvPanel.querySelector('.rk-tip')?.classList.add('hidden'));
rvPanel.addEventListener('input', (e) => {
  if (!e.target.matches('.rk-q')) return;
  rvp.q = e.target.value;
  const pos = e.target.selectionStart;
  renderRvPanel();
  const q = rvPanel.querySelector('.rk-q');
  if (q) { q.focus(); q.setSelectionRange(pos, pos); }
});
rvPanel.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { rvp.edit ? (rvp.edit = null) : (rvp.id = null); renderRvPanel(); } });
rvPanel.addEventListener('pointerdown', (e) => e.stopPropagation());

/* ================= Ініціатива ================= */
function renderInit() {
  const { order, turn, round } = state.init;
  $('#init-round').textContent = round ? `раунд ${round}` : '';
  $('#init-list').innerHTML = order.map((id, i) => {
    const t = getToken(id);
    if (!t) return '';
    const mvi = i === turn && round && !isRev() ? moveUsed(t) : null;
    return `<li data-id="${id}" class="${i === turn && round ? 'active' : ''}"><span class="score">${t.initRoll ?? '–'}</span> ${esc(t.name)}${isRev() ? revBadge(t) : ''}${mvi ? ` <small class="mv-ft" title="${esc(tr('Пройдено за хід / швидкість'))}">${mvi.used}/${mvi.max} ${tr('фт')}</small>${net.role !== 'client' ? `<button class="mv-dash ${mvi.dash ? 'on' : ''}" title="${esc(tr('Ривок: подвоїти швидкість на цей хід'))}">🏃</button>` : ''}` : ''}${net.role !== 'client' ? `<span class="init-mv"><button data-im="-1" title="Раніше">▲</button><button data-im="1" title="Пізніше">▼</button></span>` : ''}</li>`;
  }).join('');
  $('#init-manual').classList.toggle('hidden', !isRev() || net.role === 'client');
  renderTokenList();
  renderRev();
  renderRvPanel();
}
$('#init-list').addEventListener('click', (e) => {
  if (!e.target.closest('.mv-dash')) return;
  const t = getToken(state.init.order[state.init.turn]);
  if (!t) return;
  const mv = turnMv(t, true);
  mv.dash = !mv.dash;
  if (mv.dash) log(`🏃 ${esc(t.name)}: ${tr('ривок — подвійна швидкість на цей хід')}`, 'info');
  renderInit();
  save();
}, true);
$('#init-roll').addEventListener('click', () => {
  if (!state.tokens.length) return toast('Спершу додай персонажів на карту');
  // Посеред бою повторний кидок скидає все на 1-й раунд — лише за згодою
  if (state.init.round && state.init.order.length && !confirm(tr(`Бій уже йде (раунд ${state.init.round}). Перекинути ініціативу всім і почати з 1-го раунду?`))) return;
  const lines = [];
  for (const t of state.tokens) {
    const r = rollFormula(`1d20${fmtMod(t.initBonus)}`);
    t.initRoll = r.total;
    lines.push(`${esc(t.name)} <b>${r.total}</b>`);
  }
  const sorted = [...state.tokens].sort((a, b) => b.initRoll - a.initRoll || (b.initBonus || 0) - (a.initBonus || 0));
  state.init = { order: sorted.map((t) => t.id), turn: 0, round: 1 };
  if (isRev()) state.tokens.forEach(revRest);
  log(`⚔️ Ініціатива: ${lines.join(', ')}`);
  renderInit();
  const first = getToken(state.init.order[0]);
  if (first) { condsStartTurn(first); fieldsStartTurn(first); selectToken(first.id); toast(`Перший хід: ${first.name}`); }
  save();
  maybeAiTurn();
});
$('#init-next').addEventListener('click', () => nextTurn());
function nextTurn() {
  const init = state.init;
  if (!init.order.length) return toast('Спершу кинь ініціативу');
  init.turn++;
  if (init.turn >= init.order.length) {
    init.turn = 0;
    init.round++;
    log(`— Раунд ${init.round} —`, 'info');
    fieldsTick();
    if (isRev()) {
      const got = state.tokens.map((o) => [o, revRegen(o)]).filter(([, g]) => g > 0);
      if (got.length) log(`💧 Мана відновлюється: ${got.map(([o, g]) => `${esc(o.name)} +${g}`).join(', ')}`, 'info');
    }
  }
  const t = getToken(init.order[init.turn]);
  if (t && isRev()) {
    const notes = revStartTurn(t);
    delete rvUndo[t.id];
    const hp = travel?.penalty(t.id) || 0;
    if (hp) { t.od = Math.max(0, t.od - hp); notes.push(`голод і спрага −${hp} ОД`); }
    if (notes.length) { log(`⏳ ${esc(t.name)}: ${notes.join(' · ')}`, 'info'); refreshLabel(t); }
    renderRvPanel();
  }
  renderInit();
  if (t) { condsStartTurn(t); fieldsStartTurn(t); }
  if (t) { selectToken(t.id); if (!coach) focusToken(t.id); toast(`Хід: ${t.name}`); }
  if (t && dying(t) && !t.ds?.dead && !t.ds?.stable) {
    t.ds ||= { s: 0, f: 0 };
    if (t.ai) deathSave(t); // ШІ-герой кидає сам
    else { log(`💀 Хід ${esc(t.name)}: кидок від смерті — кнопка 🎲 у списку фігурок`, 'info'); renderTokenList(); }
  }
  save();
  coach?.on('turn', t);
  maybeAiTurn();
}
$('#init-clear').addEventListener('click', () => {
  state.init = { order: [], turn: 0, round: 0 };
  state.tokens.forEach((t) => delete t.initRoll);
  renderInit();
  save();
});
// ✋ Порядок ходів без кидка (Реверс: черговість визначає майстер)
$('#init-manual').addEventListener('click', () => {
  if (!state.tokens.length) return toast('Спершу додай персонажів на карту');
  const list = [...state.tokens].sort((a, b) => (isHero(b) - isHero(a)));
  state.tokens.forEach((t) => delete t.initRoll);
  state.init = { order: list.map((t) => t.id), turn: 0, round: 1 };
  if (isRev()) state.tokens.forEach(revRest);
  log('⚔️ Бій почався — черговість визначає майстер (▲▼ у списку)', 'info');
  renderInit();
  save();
});
$('#init-list').addEventListener('click', (e) => {
  const mv = e.target.closest('[data-im]');
  if (mv && net.role !== 'client') {
    const id = mv.closest('li').dataset.id, o = state.init.order, i = o.indexOf(id), j = i + +mv.dataset.im;
    if (i < 0 || j < 0 || j >= o.length) return;
    const cur = o[state.init.turn];
    [o[i], o[j]] = [o[j], o[i]];
    state.init.turn = Math.max(0, o.indexOf(cur));
    renderInit();
    save();
    return;
  }
  const li = e.target.closest('li');
  if (li) { selectToken(li.dataset.id); focusToken(li.dataset.id); }
});

/* ================= Кубики ================= */
let rollAnim = null;
function showRoll(res) {
  const el = $('#roll-toast');
  const num = el.querySelector('.num');
  el.querySelector('.sub').textContent = res.formula;
  el.className = 'show';
  clearInterval(rollAnim);
  const t0 = performance.now();
  rollAnim = setInterval(() => {
    if (performance.now() - t0 > 450) {
      clearInterval(rollAnim);
      num.textContent = res.total;
      el.className = `show ${res.nat === 20 ? 'crit' : res.nat === 1 ? 'fail' : ''}`;
      clearTimeout(el._hide);
      el._hide = setTimeout(() => { el.className = ''; }, 1400);
      return;
    }
    num.textContent = res.min + Math.floor(Math.random() * (res.max - res.min + 1));
  }, 40);
}
// Кидок у журнал. Гравець кубики не кидає сам: шле майстрові формулу, кидає браузер майстра — результат не підробиш
function rollToLog(formula, mode, who, label = '', secret = false) {
  const res = rollFormula(formula, mode);
  const tag = mode === 'adv' && /d20/i.test(formula) ? ' (перевага)' : mode === 'dis' && /d20/i.test(formula) ? ' (перешкода)' : '';
  const extra = res.nat === 20 ? ' 🎉 Крит!' : res.nat === 1 ? ' 💀 Провал!' : '';
  const html = `${esc(who + (label ? ` · ${label}` : ''))}: ${esc(res.formula)}${tag} → <b>${res.total}</b>${extra} <span class="det">${describeRoll(res)}</span>`;
  const cls = res.nat === 20 ? 'crit' : res.nat === 1 ? 'fail' : '';
  if (secret) logLocal(`🙈 ${tr('Таємно')} · ${html}`, `${cls} secret`);
  else log(html, cls);
  return res;
}
const rollShape = (r) => ({ total: r.total, nat: r.nat, min: r.min, max: r.max, formula: r.formula });
function doRoll(formula, whoName = '', label = '') {
  const mode = document.querySelector('input[name=adv]:checked').value;
  if (net.role === 'client') {
    try { rollFormula(formula, mode); } catch (err) { return toast(err.message, true); } // помилку у формулі видно одразу
    const tok = whoName ? state.tokens.find((t) => t.name === whoName && canMove(t)) : getToken(selectedId);
    return net.send({ t: 'roll', f: formula, mode, tok: tok && canMove(tok) ? tok.id : null, label });
  }
  let res;
  try {
    res = rollToLog(formula, mode, whoName || getToken(selectedId)?.name || (net.role === 'host' ? net.name || 'Майстер' : 'Майстер'), label, net.role === 'host' && $('#dice-secret').checked);
  } catch (err) {
    return toast(err.message, true);
  }
  showRoll(res);
}
document.querySelectorAll('.dice-buttons button').forEach((b) => b.addEventListener('click', () => doRoll(b.dataset.f)));
$('#dice-roll').addEventListener('click', () => doRoll($('#dice-formula').value));
$('#dice-formula').addEventListener('keydown', (e) => { if (e.key === 'Enter') doRoll(e.target.value); });

function log(html, cls = '', fromPeer = null) {
  if (net.role === 'host') {
    if (cls === 'chat' || cls === 'whisper' || !state.fog?.on) net.broadcast({ t: 'log', html, cls }, fromPeer);
    else for (const [id, cl] of net.clients) if (id !== fromPeer && cl.conn.open) cl.conn.send({ t: 'log', html: maskHidden(html, cl.seen), cls });
  }
  logLocal(html, cls);
}
// Імена фігурок, яких гравець зараз не бачить, у журналі стають «Хтось» (якщо такого ж імені серед видимих немає)
function maskHidden(html, seen) {
  if (!seen) return html;
  const shown = new Set(state.tokens.filter((t) => seen.has(t.id)).map((t) => t.name));
  const names = [...new Set(state.tokens.filter((t) => !seen.has(t.id) && t.name && !shown.has(t.name)).map((t) => esc(t.name)))].sort((a, b) => b.length - a.length);
  if (!names.length) return html;
  const rx = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  return html.split(/(<[^>]*>)/).map((part) => (part.startsWith('<') ? part : part.replace(rx, tr('Хтось')))).join('');
}
// Лише у своєму журналі: таємні кидки майстра, шепіт
function logLocal(html, cls = '') {
  const li = document.createElement('li');
  li.className = cls;
  li.innerHTML = html;
  const ul = $('#dice-log');
  ul.prepend(li);
  while (ul.children.length > 60) ul.lastChild.remove();
}

let toastTimer = null;
// Тост висить стільки, скільки треба, щоб дочитати (≈ 60 мс на літеру); з дією — кнопка в ньому й довше
function toast(text, isErr = false, action = null) {
  const el = $('#toast');
  el.textContent = text;
  if (action) {
    const b = document.createElement('button');
    b.className = 'toast-act';
    b.textContent = action.label;
    b.addEventListener('click', () => { clearTimeout(toastTimer); el.className = ''; action.run(); });
    el.append(' ', b);
  }
  el.className = `show ${isErr ? 'err' : ''} ${action ? 'act' : ''}`;
  clearTimeout(toastTimer);
  const ms = Math.min(9000, Math.max(2200, text.length * 60)) + (action ? 4000 : 0) + (isErr ? 1500 : 0);
  toastTimer = setTimeout(() => { el.className = ''; }, ms);
}

/* ================= 🏰 Поверхи ================= */
// state.levels = [{ id, name, map }] — від нижнього поверху до верхнього; viewLevel — поверх, який бачимо зараз
function addLevel(where) {
  const b = computeMap(state.map);
  const blank = {
    theme: 'custom', base: b.theme === 'forest' ? 'dungeon' : b.theme, style: state.map.style,
    width: b.width, height: b.height, seed: randomSeed(),
    cells: new Array(b.width * b.height).fill(T.VOID), props: [], heights: null,
    spawn: { x: b.width >> 1, y: b.height >> 1 },
  };
  if (where === 'below') {
    const n = state.levels.filter((l) => /^Підвал/.test(l.name)).length;
    state.levels.unshift({ id: uid(), name: n ? `Підвал ${n + 1}` : 'Підвал', map: blank, basement: true });
    state.tokens.forEach((t) => { t.level = (t.level ?? 0) + 1; });
    viewLevel++;
    state.level = viewLevel;
    return 0;
  }
  state.levels.push({ id: uid(), name: `Поверх ${state.levels.length + 1}`, map: blank });
  return state.levels.length - 1;
}

function renderLevels() {
  const bar = $('#levels-bar');
  if (!bar) return;
  if (typeof renderLocBar === 'function' && $('#loc-name')) renderLocBar();
  const host = net.role !== 'client';
  const counts = state.levels.map((_, i) => state.tokens.filter((t) => (t.level ?? 0) === i).length);
  // Зверху вниз: верхній поверх угорі, підвал унизу — як у будівлі
  bar.innerHTML = `<span class="lv-title">🏰 Поверхи</span>
    ${host ? '<button class="lv-add" data-where="above" title="Додати поверх над усіма">＋ поверх вище</button>' : ''}
    ${levelEntries().map(({ i, name, roof }) => {
    const on = i === viewLevel && (roof == null || (roof ? state.roofMode !== 'off' : state.roofMode === 'off'));
    const n = roof ? state.tokens.filter((t) => (t.level ?? 0) === i && t.roof).length : roof === false ? counts[i] - state.tokens.filter((t) => (t.level ?? 0) === i && t.roof).length : counts[i];
    return `
    <button class="lv ${on ? 'on' : ''}" data-i="${i}" ${roof != null ? `data-roof="${roof ? 1 : 0}"` : ''} title="${roof ? 'Усе місто з дахами — фігурки стають просто на дахи' : roof === false ? 'Усе місто без дахів — перші поверхи домів' : host ? 'Подвійний клік — перейменувати' : ''}">${esc(name)}${n ? ` <small>👤${n}</small>` : ''}</button>`;
  }).reverse().join('')}
    ${host && board.roofs && !state.levels[viewLevel]?.housesDone && !state.levels[viewLevel]?.houses ? '<button class="lv-houses" title="Другий поверх і підвал під кожним будинком, зі сходами">🏚️ Поверхи й підвали домів</button>' : ''}
    ${host ? `<button class="lv-add" data-where="below" title="Додати підвал під усіма">＋ підвал</button>
    ${state.levels.length > 1 ? '<button class="lv-del" title="Видалити поточний поверх">🗑 видалити</button>' : ''}` : ''}`;
  bar.classList.toggle('single', state.levels.length < 2 && !host);
}
// Кнопки поверхів знизу догори. У місті з поверхами домів: «Підвали», «Поверх 1» (без дахів), «Поверх 2»…, «Дахи»
function levelEntries() {
  const out = state.levels.map((l, i) => ({ i, name: l.name, roof: l.housesDone ? false : null }));
  const g = state.levels.findIndex((l) => l.housesDone);
  if (g >= 0) out.push({ i: g, name: 'Дахи', roof: true });
  return out;
}
$('#levels-bar').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.classList.contains('lv')) {
    if (b.dataset.roof != null) { state.roofMode = b.dataset.roof === '1' ? 'on' : 'off'; roofSig = ''; if ($('#roofs-toggle')) $('#roofs-toggle').checked = state.roofMode !== 'off'; }
    if (+b.dataset.i !== viewLevel) return setViewLevel(+b.dataset.i);
    renderLevels(); save(); return;
  }
  if (net.role === 'client') return;
  if (b.classList.contains('lv-houses')) return addHouseLevels();
  if (b.classList.contains('lv-add')) {
    const i = addLevel(b.dataset.where);
    await setViewLevel(i);
    toast(`Додано «${state.levels[i].name}». Намалюй кімнати інструментами редактора й постав сходи 🪜`);
    showTab('map');
    return;
  }
  if (b.classList.contains('lv-del')) {
    const lv = state.levels[viewLevel];
    if (!confirm(`Видалити «${lv.name}»? Фігурки з нього перейдуть на сусідній поверх.`)) return;
    const to = viewLevel > 0 ? viewLevel - 1 : 0;
    state.levels.splice(viewLevel, 1);
    state.tokens.forEach((t) => {
      if ((t.level ?? 0) === viewLevel) t.level = to;
      else if ((t.level ?? 0) > viewLevel) t.level--;
    });
    viewLevel = Math.min(to, state.levels.length - 1);
    state.level = viewLevel;
    state.map = state.levels[viewLevel].map;
    await buildMap(false);
    save();
  }
});
$('#levels-bar').addEventListener('dblclick', (e) => {
  const b = e.target.closest('.lv');
  if (!b || net.role === 'client') return;
  const lv = state.levels[+b.dataset.i];
  const name = prompt('Назва поверху:', lv.name);
  if (name?.trim()) { lv.name = name.trim().slice(0, 30); renderLevels(); save(); }
});

async function setViewLevel(i) {
  i = clamp(i, 0, state.levels.length - 1);
  state.levels[viewLevel].map = state.map;
  viewLevel = i;
  if (net.role !== 'client') state.level = i;
  state.map = state.levels[i].map;
  await buildMap(false);
  syncMapForm();
  save();
}

// Фігурки бачимо лише на поточному поверсі
function syncLevelTokens() {
  for (const t of state.tokens) {
    const here = (t.level ?? 0) === viewLevel;
    if (here && !views.has(t.id)) upsertTokenView(t);
    else if (!here && views.has(t.id)) removeTokenView(t.id);
  }
  renderTokenList();
}

// Фігурка стала на сходи → переходить на поверх вище/нижче
/* ================= 🚪 Двері й ключі ================= */
// Стан дверей лежить у описі поверху: m.doors = { індекс: { o: відчинені, u: відімкнені } }, m.taken = ['x,y' підібраних ключів].
// Замки (m.locks / map.locks) — від генератора, ШІ або редактора: { індекс: колір ключа }.
const keyName = (c) => (KEY_COLORS[c] || 'Мідний').toLowerCase();
// Карта, крізь відчинені двері якої видно (для туману війни)
function seeThrough(g, lm) {
  const ds = lm?.doors;
  if (!ds || !g?.cells) return g;
  let cells = null;
  for (const [i, d] of Object.entries(ds)) {
    if (!d.o || g.cells[i] !== T.DOOR) continue;
    if (!cells) cells = Array.from(g.cells);
    cells[i] = T.FLOOR;
  }
  return cells ? { ...g, cells } : g;
}
function doorLevel(lvl) {
  const lm = state.levels[lvl]?.map;
  const g = lvl === viewLevel ? map : levelGrid(lvl);
  return { lm, g };
}
// Герой поруч із дверима, у якого є потрібний ключ (гравець — лише зі своїх фігурок)
function heroWithKey(lvl, idx, color, who) {
  const { g } = doorLevel(lvl);
  const x = idx % g.width, y = Math.floor(idx / g.width);
  return state.tokens.find((t) => (t.level ?? 0) === lvl && (t.keys || []).includes(color)
    && (!who || state.netFreeMove || t.owner === who)
    && x >= t.x - 1 && x <= t.x + occ(t) && y >= t.y - 1 && y <= t.y + occ(t));
}
// Майстер (who = null) або гравець (who = ім'я) клікнув по дверях
function useDoor(lvl, idx, who = null, force = false) {
  const { lm, g } = doorLevel(lvl);
  if (!lm || !g || g.cells[idx] !== T.DOOR) return;
  const ds = (lm.doors ||= {});
  const st = { ...(ds[idx] || {}) };
  const color = g.locks?.[idx];
  if (color && !st.u) {
    const t = heroWithKey(lvl, idx, color, who);
    if (t) {
      st.u = 1;
      log(`🗝️ ${esc(t.name)} відмикає двері ${esc(keyName(color))} ключем`, 'info');
    } else if (!who && force) {
      st.u = 1;
      log('🔓 Майстер відмикає замкнені двері', 'info');
    } else {
      const msg = `🔒 Двері замкнені — потрібен ${keyName(color)} ключ. Підійди до них героєм, який його має`;
      if (who) log(`🔒 ${esc(who)}: двері замкнені — потрібен ${esc(keyName(color))} ключ`, 'info');
      else toast(`${msg}. Shift+клік — відімкнути як майстер`);
      return;
    }
  }
  st.o = st.o ? 0 : 1;
  ds[idx] = st;
  if (lvl === viewLevel) board.setDoorState(lm.doors, map.locks || {});
  fogRev++;
  refreshFog();
  save();
}
// Герой став на ключ — підбирає його
function checkKeys(t) {
  if (!(isHero(t) || t.owner)) return false;
  const lvl = t.level ?? 0;
  const { lm, g } = doorLevel(lvl);
  const k = g?.props?.find((p) => p.type === 'key' && p.x >= t.x && p.x < t.x + occ(t) && p.y >= t.y && p.y < t.y + occ(t));
  if (!k) return false;
  (lm.taken ||= []).push(`${k.x},${k.y}`);
  if (lm.cells) lm.props = (lm.props || []).filter((p) => p !== k && !(p.type === 'key' && p.x === k.x && p.y === k.y));
  gridCache.delete(lm);
  t.keys = [...(t.keys || []), k.c || 'copper'];
  log(`🗝️ ${esc(t.name)} підбирає ${esc(keyName(k.c))} ключ`, 'info');
  if (lvl === viewLevel) buildMap(false);
  renderTokenList();
  save();
  return true;
}
function pickDoor(raycaster) {
  const hit = raycaster.intersectObjects(board.doorPick || [], false).find((h) => h.object.parent?.parent?.visible !== false);
  return hit ? hit.object.userData.door : null;
}
function clickDoor(idx, e) {
  if (net.role === 'client') return net.send({ t: 'door', level: viewLevel, idx });
  useDoor(viewLevel, idx, null, e.shiftKey);
}

/* ---------- 🏠 Дахи: залізти, злізти, впасти ---------- */
var roofSig = '';
function nearRoof(t) {
  if (!board.roofs) return null;
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const m = roofAt(board.roofs, t.x + dx, t.y + dy);
    if (m) return { m, x: clamp(t.x + dx, m.userData.box.x, m.userData.box.x + m.userData.box.w - occ(t)), y: clamp(t.y + dy, m.userData.box.y, m.userData.box.y + m.userData.box.h - occ(t)) };
  }
  return null;
}
function toggleRoof(t) {
  if (!(net.role !== 'client' || canMove(t))) return;
  if (!t.roof && !nearRoof(t)) return toast('Підійди впритул до будинку, щоб вилізти на дах', true);
  requestTokenPatch(t, { roof: t.roof ? 0 : 1 });
}
// Зійшов з краю даху — падіння: 1к6 дробильної шкоди за кожні 10 фт
function checkRoof(t) {
  if (!t.roof || roofAt(board.roofs, t.x, t.y)) return;
  const m = [...(board.roofs?.userData.list || [])].sort((a, b) => Math.hypot(a.userData.box.x - t.x, a.userData.box.y - t.y) - Math.hypot(b.userData.box.x - t.x, b.userData.box.y - t.y))[0];
  const ft = Math.max(5, Math.round(m?.userData.box.top || 1) * 5);
  t.roof = false;
  const n = Math.floor(ft / 10);
  if (n) {
    const r = rollFormula(`${n}d6`);
    showRoll(r);
    log(`💥 ${esc(t.name)} падає з даху (${ft} фт): ${describeRoll(r)} = <b>${r.total}</b> дробильної шкоди`, 'fail');
  } else log(`🪜 ${esc(t.name)} зістрибує з даху (${ft} фт) — без шкоди`, 'info');
  upsertTokenView(t);
  save();
}
function updateRoofs() {
  const R = board.roofs;
  if (!R) return;
  const mode = state.roofMode || 'auto';
  const here = state.tokens.filter((t) => (t.level ?? 0) === viewLevel && !t.roof && !(net.role === 'client' && t.invis && !canMove(t)));
  const sig = `${mode}|${editTool || ''}|${here.map((t) => `${t.x},${t.y}`).join(';')}`;
  if (sig === roofSig) return;
  roofSig = sig;
  for (const m of R.userData.list) {
    const b = m.userData.box;
    const inside = here.some((t) => t.x >= b.x && t.x < b.x + b.w && t.y >= b.y && t.y < b.y + b.h);
    m.visible = mode !== 'off' && !editTool && (mode === 'on' || !inside);
  }
  R.userData.apply();
  // Високі будинки без даху — «в розрізі» до першого поверху, щоб не стирчали порожні верхні поверхи
  const cut = new Set();
  for (const m of R.userData.list) if (!m.visible && m.cut) for (const i of m.cut) cut.add(i);
  const cutSig = [...cut].join(',');
  if (cutSig !== board.cutSig) { board.cutSig = cutSig; board.setCut(cut.size ? cut : null); }
  // Меблі під закритим дахом не видно — і не малюємо
  const ps = [];
  for (const o of board.propObjects || []) {
    if (o.userData.roofOf === undefined) continue;
    const hid = !!o.userData.roofOf?.visible;
    if (o.userData.roofHid !== hid) { o.userData.roofHid = hid; ps.push(o); }
  }
  if (ps.length) board.propBatch?.sync(ps);
}
// 🔥 Факели фігурок: світять сильніше вночі й у підземеллі
function updateTokenLights(time) {
  const e = sunElev(weatherOf(state).hour), outdoor = !!board.roofs || map?.theme === 'forest' || map?.theme === 'city';
  const dark = outdoor ? clamp((0.35 - e) / 0.7, 0.15, 1) : 1;
  views.forEach((v, id) => {
    const t = getToken(id), on = !!t?.light && v.group.visible;
    if (on && !v.light) { v.light = new THREE.PointLight(0xffa850, 2, 9, 1.4); v.light.position.y = 1.3; v.group.add(v.light); }
    if (!v.light) return;
    v.light.visible = on;
    v.light.intensity = (1 + 3.5 * dark) * (0.92 + 0.08 * Math.sin(time * 9 + id.length));
  });
}
/* ---------- 🌦️ Погода: круглий вибір майстра ---------- */
const wxEl = document.createElement('div');
stage.appendChild(wxEl);
let wxLogT = null;
const wxDial = mountWeatherDial(wxEl, () => weatherOf(state), (patch) => {
  if (net.role === 'client') return;
  const prev = weatherOf(state);
  state.weather = { ...prev, ...patch };
  const w = state.weather;
  clearTimeout(wxLogT);
  wxLogT = setTimeout(() => {
    const ww = weatherOf(state);
    const hint = weatherHint(ww);
    log(`${WEATHERS[ww.type].icon} ${esc(tr(WEATHERS[ww.type].name))}${ww.type === 'clear' ? '' : ` ${Math.round(ww.power)}%`} · 🕒 ${fmtHour(ww.hour)}${hint ? ` — ${esc(hint)}` : ''}${isRev() ? revEnvNote(ww) : ''}`, 'info');
  }, 900);
  if (w.type !== prev.type) syncMusic?.();
  save();
});
$('#wx-btn')?.addEventListener('click', () => wxDial.toggle());
// Підказка для «Реверсу»: які стихії зараз сильніші
function revEnvNote(w) {
  const e = sunElev(w.hour), p = w.power;
  const up = [], down = [];
  if ((w.type === 'rain' || w.type === 'storm') && p >= 30) { up.push('💧'); down.push('🔥'); }
  if (w.type === 'storm' && p >= 30) up.push('🌪️');
  if (w.type === 'snow' && p >= 30) { up.push('💧'); down.push('🔥'); }
  if (w.type === 'mist' && p >= 30) up.push('🌑');
  if (e > 0.2 && !['rain', 'storm'].includes(w.type)) up.push('☀️');
  if (e < -0.05) { up.push('🌑'); down.push('☀️'); }
  return up.length || down.length ? ` · 🔄 магія: ${up.length ? `дешевша ${up.join(' ')}` : ''}${up.length && down.length ? ', ' : ''}${down.length ? `дорожча ${down.join(' ')}` : ''}` : '';
}
/* ---------- 🏚️ Другі поверхи й підвали для всіх будинків ---------- */
function insertLevel(i, lv) {
  state.levels.splice(i, 0, lv);
  state.tokens.forEach((t) => { if ((t.level ?? 0) >= i) t.level = (t.level ?? 0) + 1; });
  if (viewLevel >= i) viewLevel++;
}
async function addHouseLevels(silent = false) {
  const m = materializeLevel(viewLevel);
  if (!m) return;
  const hl = houseLevels({ ...computeMap(m), seed: m.seed, style: m.style, roofs: m.roofs });
  if (!hl) { if (!silent) toast('Не знайшов будинків, де можна поставити сходи', true); return; }
  if (!silent && !confirm(`Додати другий поверх і підвал до ${hl.count} будинків? З'являться два нові рівні й сходи 🪜 у кожному домі.`)) return;
  for (const { up, down } of hl.links) m.props.push({ type: 'stairs', x: up.x, y: up.y, dir: 'up' }, { type: 'stairs', x: down.x, y: down.y, dir: 'down' });
  const g = viewLevel;
  insertLevel(g + 1, { id: uid(), name: 'Поверх 2', map: hl.upper, houses: true });
  insertLevel(g, { id: uid(), name: 'Підвали', map: hl.cellar, basement: true, houses: true });
  state.level = viewLevel;
  state.map = state.levels[viewLevel].map;
  state.levels[viewLevel].housesDone = true;
  await buildMap(false);
  save();
  if (!silent) log(`🏚️ Будинків: ${hl.count} — додано «Поверх 2» й «Підвали»; у кожному домі сходи 🪜 нагору й униз`, 'info');
}

function checkStairs(t) {
  const lm = state.levels[t.level ?? 0]?.map;
  const st = lm?.props?.find((p) => p.type === 'stairs' && p.x >= t.x && p.x < t.x + occ(t) && p.y >= t.y && p.y < t.y + occ(t));
  if (!st) return false;
  const target = (t.level ?? 0) + (st.dir === 'down' ? -1 : 1);
  if (target < 0 || target >= state.levels.length) {
    toast('Ці сходи поки нікуди не ведуть — додай поверх 🏰', true);
    return false;
  }
  t.level = target;
  // Стаємо поруч зі сходами, а не на них — щоб вихід назад було видно й на нього можна було ступити
  const g = levelGrid(target), tp = state.levels[target].map?.props || [];
  if (g?.cells) {
    const s0 = occ(t), isSt = (x, y) => tp.some((p) => p.type === 'stairs' && p.x >= x && p.x < x + s0 && p.y >= y && p.y < y + s0);
    const fits = (x, y) => { for (let j = 0; j < s0; j++) for (let i = 0; i < s0; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= g.width || yy >= g.height || !WALKABLE.has(g.cells[yy * g.width + xx]) || g.cells[yy * g.width + xx] === T.DOOR) return false; } return true; };
    const busy = (x, y) => state.tokens.some((o) => o !== t && (o.level ?? 0) === target && x < o.x + occ(o) && x + s0 > o.x && y < o.y + occ(o) && y + s0 > o.y);
    let best = null;
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = t.x + dx, y = t.y + dy;
      if (fits(x, y) && !isSt(x, y)) { if (!busy(x, y)) { best = { x, y }; break; } best ||= { x, y }; }
    }
    if (best) { t.x = best.x; t.y = best.y; }
  }
  log(`🪜 ${esc(t.name)} ${st.dir === 'down' ? 'спускається на' : 'піднімається на'} «${esc(state.levels[target].name)}»`, 'info');
  if (t.id === selectedId && net.role !== 'client') setViewLevel(target).then(() => selectToken(t.id));
  else syncLevelTokens();
  renderLevels();
  save();
  return true;
}

/* ================= ✏️ Редактор карти ================= */
// Масив, а не об'єкт: у об'єкта з числовими ключами першою стала б «порожнеча» (0) — і пензель за замовчуванням стирав би
const MATERIALS = [[T.FLOOR, '🟫 Підлога'], [T.WALL, '🧱 Стіна'], [T.WATER, '🌊 Вода / лава / лід'], [T.GRASS, '🌿 Трава / сніг / пісок'], [T.PATH, '🟨 Стежка'], [T.DOOR, '🚪 Двері'], [T.VOID, '⬛ Скеля (порожнеча)']];
fillSelect($('#edit-material'), MATERIALS);
// Галочка «Обнести стінами» має сенс лише для підлоги
function syncWallsOpt() {
  $('#edit-walls').closest('label').classList.toggle('hidden', editTool !== 'paint' || +$('#edit-material').value !== T.FLOOR);
}
$('#edit-material').addEventListener('change', syncWallsOpt);
fillSelect($('#edit-gen-theme'), [...themeOpts(), ['castle', '🏰 Замок (мури, вежі, донжон)'], ...HOUSE_TYPES.map((k) => ['b:' + k, `${buildingLabel(k)} — одна будівля`])]);
const TOOL_HINTS = {
  paint: 'Пензель: обери матеріал і тягни прямокутник. Підлога з галочкою «Обнести стінами» — це кімната: стіни по краю, накладені кімнати з\'єднуються. Щоб стерти — 🧽 Гумка.',
  erase: 'Гумка: тягни прямокутник — усе в ньому зникне.',
  door: 'Двері: клікни по стіні (або протягни вздовж стіни). Клік по наявних дверях змінює їхній замок. Ключ до замка постав інструментом 🪑 «Предмет».',
  ground: 'Земля: тягни прямокутник — «Пагорб» і «Низина» роблять плавний схил до країв, «Підняти» й «Опустити» — рівну терасу, «Вирівняти» — рівний майданчик. Стіни, предмети й фігурки стають на нову висоту.',
  height: 'Висота: клікни всередині кімнати — її стіни отримають задану висоту. Або протягни по стінах.',
  gen: 'Згенерувати тут: тягни прямокутник від 8×8 — у ньому з\'явиться нова локація обраного типу. Обери «🏠 … — одна будівля» і тягни від 5×5 — з\'явиться один будинок з меблями, вхід — до стежки поруч.',
  aigen: 'ШІ-пензель: опиши, що має бути (напр. «цвинтар з каплицею»), і тягни прямокутник від 8×8 — ШІ перебудує цю ділянку. Обери вище «🏠 … — одна будівля» — і ШІ збудує один будинок за описом (від 5×5). Потрібен ключ ШІ (блок «Нова локація» → 🤖 ШІ).',
  stairs: 'Сходи: клікни по клітинці — з\'являться сходи, а на сусідньому поверсі — вихід з них.',
  unprop: 'Прибрати предмети: клікни по предмету або протягни прямокутник — усі предмети в ньому зникнуть, а підлога й стіни лишаться. (Сходи прибирає 🧽 Гумка.)',
  prop: 'Предмет: клікни — став точно туди, куди клікнув: на підлогу, на стіл чи полицю, а стяг, щит чи смолоскип — на стіну. Протягни — заповнити область (паркан, ряд надгробків). Потім ✥ «Позиція» — підсунути, покрутити, змінити розмір.',
  move: 'Позиція: клікни по предмету — з\'являться стрілки, як у Blender. G — рухати, R — крутити (по всіх осях), S — розмір, Delete — видалити, Ctrl+D — копія, Esc — зняти вибір.',
  window: 'Вікно: клікни по стіні або протягни вздовж неї — у стіні з\'явиться вікно (нижня частина — підвіконня, вище — скло). Клік по вікну — знову суцільна стіна.',
  copy: 'Копіювати: виділи прямокутник із будівлями — запам\'ятаються підлога, стіни, вікна, двері й усі предмети. Далі — інструмент «📌 Вставити».',
  paste: 'Вставити: наведи — рамка покаже розмір, клікни — скопійована ділянка з\'явиться тут (лівий верхній кут — під курсором). Можна повернути чи віддзеркалити. Працює й на іншій карті чи поверсі.',
  resize: 'Розмір карти: тягни прямокутник нових меж (можна й за межі столу) — карта розшириться або обріжеться.',
  reveal: 'Відкрити туман: тягни прямокутник — гравці побачать цю частину карти.',
  hide: 'Сховати в туман: тягни прямокутник — ця частина знову стане нерозвіданою.',
};
let editTool = null;
let editDrag = null;
function setEditTool(tool) {
  editTool = editTool === tool ? null : tool;
  document.querySelectorAll('#edit-tools button').forEach((b) => b.classList.toggle('on', b.dataset.tool === editTool));
  $('#edit-hint').textContent = editTool ? TOOL_HINTS[editTool] : 'Обери інструмент. Права кнопка миші — рухати камеру, колесо — зум.';
  document.querySelectorAll('.edit-opt').forEach((el) => el.classList.toggle('hidden', !el.dataset.for.split(' ').includes(editTool)));
  syncWallsOpt();
  if (editTool === 'paste') clipInfo();
  renderer.domElement.style.cursor = editTool === 'move' ? 'pointer' : editTool ? 'crosshair' : '';
  $('#stage').classList.toggle('editing', !!editTool);
  if (!editTool) editPreview.visible = false;
  if (editTool !== 'move' && typeof selectPropObj === 'function') selectPropObj(null, true);
  if (editTool === 'move') showMoveInfo();
  if (editTool === 'aigen') setTimeout(() => $('#edit-gen-ai').focus(), 0);
}
$('#edit-tools').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tool]');
  if (b) setEditTool(b.dataset.tool);
});

// Прямокутник-підказка під мишкою
const editPreview = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.3, depthTest: false }));
editPreview.rotation.x = -Math.PI / 2;
editPreview.renderOrder = 20;
editPreview.visible = false;
scene.add(editPreview);
const TOOL_COLORS = { move: 0x5fd0ff, room: 0xffd54a, paint: 0x5fd0ff, erase: 0xff5a4a, door: 0xc98b2e, height: 0xb48cff, gen: 0x4cc45a, aigen: 0xb06cff, stairs: 0xffffff, resize: 0xff9a2e, reveal: 0x9fe3ff, hide: 0x223366, prop: 0xff7ad9, unprop: 0xff9f43, window: 0x8fd3ff, copy: 0xffe066, paste: 0x7dff9a };

function cellAt(e) {
  setRay(e);
  const p = new THREE.Vector3();
  if (!rayGround(p)) return null;
  return { x: Math.floor(p.x + map.width / 2), y: Math.floor(p.z + map.height / 2) };
}
function editRect() {
  const { a, b } = editDrag;
  return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) };
}
function showEditPreview() {
  const r = editRect();
  let w = r.x1 - r.x0 + 1, h = r.y1 - r.y0 + 1;
  if (editTool === 'prop' && w === 1 && h === 1) ({ w, h } = propChoice());
  if (editTool === 'paste' && clip) ({ w, h } = clipSize());
  editPreview.scale.set(w, h, 1);
  editPreview.position.set(r.x0 + w / 2 - map.width / 2, 0.06 + (map.heights ? 0 : 0), r.y0 + h / 2 - map.height / 2);
  editPreview.material.color.setHex(TOOL_COLORS[editTool] || 0xffffff);
  editPreview.visible = true;
}

/* ----- 📋 Копіювати / 📌 вставити ділянку: клітинки, висоти стін, кольори, вікна, замки на дверях і предмети -----
   Буфер живе в пам'яті й у localStorage — тож можна перенести будинок на іншу карту чи поверх. */
let clip = (() => { try { return JSON.parse(localStorage.getItem('kuznya.clip') || 'null'); } catch { return null; } })();
const clipRot = () => (+$('#edit-paste-rot')?.value || 0) & 3;
const clipFlip = () => !!$('#edit-paste-flip')?.checked;
function clipSize() {
  return clipRot() % 2 ? { w: clip.h, h: clip.w } : { w: clip.w, h: clip.h };
}
function clipInfo() {
  const el = $('#edit-clip-info');
  if (el) el.textContent = clip ? `У буфері: ділянка ${clip.w}×${clip.h}, предметів — ${clip.props.length}. Наведи й клікни, куди вставити.` : 'Спершу скопіюй ділянку інструментом «📋 Копіювати».';
}
function copyArea(m, c) {
  const W = m.width, w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1;
  const pick = (arr) => (arr ? Array.from({ length: w * h }, (_, k) => arr[(c.y0 + ((k / w) | 0)) * W + c.x0 + (k % w)] || 0) : null);
  const locks = {};
  for (const [i, v] of Object.entries(m.locks || {})) {
    const x = i % W, y = (i / W) | 0;
    if (x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1) locks[(y - c.y0) * w + (x - c.x0)] = v;
  }
  const props = m.props.filter((p) => inRect(p, c) && p.type !== 'stairs').map((p) => {
    const q = structuredClone(p);
    q.x -= c.x0; q.y -= c.y0;
    if (q.fx != null) q.fx -= c.x0;
    if (q.fz != null) q.fz -= c.y0;
    delete q.sd;
    return q;
  });
  clip = { w, h, cells: pick(m.cells), heights: pick(m.heights), tone: pick(m.tone), win: pick(m.win), locks, props };
  try { localStorage.setItem('kuznya.clip', JSON.stringify(clip)); } catch { /* завеликий — лишається в пам'яті */ }
  clipInfo();
  toast(`📋 Скопійовано ділянку ${w}×${h} (предметів: ${props.length}). Тепер — «📌 Вставити»`);
}
function pasteArea(m, ox, oy) {
  const W = m.width, H = m.height, k = clipRot(), flip = clipFlip();
  const { w: cw, h: ch } = clipSize();
  const cellT = (x, y) => { // клітинка буфера → клітинка на карті (відносно кута вставки)
    let a = flip ? clip.w - 1 - x : x, b = y, ww = clip.w, hh = clip.h;
    for (let i = 0; i < k; i++) { [a, b] = [hh - 1 - b, a]; [ww, hh] = [hh, ww]; }
    return [a, b];
  };
  const ptT = (fx, fz) => { // дробова точка (fx, fz у клітинках від кута буфера)
    let a = flip ? clip.w - fx : fx, b = fz, ww = clip.w, hh = clip.h;
    for (let i = 0; i < k; i++) { [a, b] = [hh - b, a]; [ww, hh] = [hh, ww]; }
    return [a, b];
  };
  const area = { x0: ox, y0: oy, x1: Math.min(W - 1, ox + cw - 1), y1: Math.min(H - 1, oy + ch - 1) };
  m.props = m.props.filter((p) => !inRect(p, area) || p.type === 'stairs');
  for (const key of ['heights', 'tone', 'win']) if (clip[key]?.some(Boolean)) m[key] ||= new Array(W * H).fill(0);
  m.locks ||= {};
  for (let y = 0; y < clip.h; y++) for (let x = 0; x < clip.w; x++) {
    const [a, b] = cellT(x, y), tx = ox + a, ty = oy + b;
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
    const i = ty * W + tx, j = y * clip.w + x;
    m.cells[i] = clip.cells[j];
    for (const key of ['heights', 'tone', 'win']) if (m[key]) m[key][i] = clip[key]?.[j] || 0;
    if (clip.locks[j]) m.locks[i] = clip.locks[j]; else delete m.locks[i];
    if (m.doors?.[i]) delete m.doors[i];
  }
  const turn = (-k * Math.PI) / 2; // поворот предмета навколо вертикалі (за годинниковою на карті)
  for (const p0 of clip.props) {
    const p = structuredClone(p0);
    const pw = p.w || 1, ph = p.h || 1;
    // кут предмета: беремо протилежні кути його прямокутника й знаходимо новий лівий верхній
    const c1 = cellT(p.x, p.y), c2 = cellT(p.x + pw - 1, p.y + ph - 1);
    p.x = ox + Math.min(c1[0], c2[0]); p.y = oy + Math.min(c1[1], c2[1]);
    if (k % 2 && (p.w || p.h)) [p.w, p.h] = [p.h, p.w];
    if (p.fx != null && p.fz != null) { const [a, b] = ptT(p.fx, p.fz); p.fx = +(ox + a).toFixed(3); p.fz = +(oy + b).toFixed(3); }
    if (k || flip) {
      if (p.type === 'obj') p.rot = ((p.rot || 0) + k) & 3;
      else if (p.type === 'log' || typeof p.rot === 'number') p.rot = (p.rot || 0) + turn;
      if (p.r) { let ry = p.r[1]; if (flip) ry = -ry; p.r = [p.r[0], ry + turn, p.r[2]]; }
      if (p.dir) p.dir = rotDir(p.dir, k, flip);
    }
    if (p.x < 0 || p.y < 0 || p.x >= W || p.y >= H) continue;
    p.sd = [p.x, p.y];
    m.props.push(p);
  }
  autoWalls(m);
  if (m.win && !m.win.some(Boolean)) m.win = null;
  toast(`📌 Вставлено ділянку ${cw}×${ch}`);
}
function rotDir(d, k, flip) {
  const order = ['n', 'e', 's', 'w'];
  let i = order.indexOf(d);
  if (i < 0) return d;
  if (flip && (d === 'e' || d === 'w')) i = (i + 2) % 4;
  return order[(i + k) % 4];
}

// Карта, згенерована за зерном/планом ШІ, перетворюється на "намальовану" — тепер її можна змінювати по клітинці
function materializeLevel(i) {
  const lv = state.levels[i];
  const m = i === viewLevel ? state.map : lv.map;
  if (m.cells) return m;
  if (m.theme === 'image') return null;
  const b = computeMap(m);
  const mm = {
    theme: 'custom', base: b.theme, style: m.style, width: b.width, height: b.height, seed: b.seed,
    cells: Array.from(b.cells), props: structuredClone(b.props), spawn: { ...b.spawn }, heights: b.heights ? [...b.heights] : null, elev: b.elev ? [...b.elev] : null,
    tone: b.tone ? [...b.tone] : null, win: b.win ? [...b.win] : null, city: m.city, round: b.round ? structuredClone(b.round) : null, crenel: b.crenel || null, gates: b.gates || null, wtowers: b.wtowers || null,
    layout: m.layout, prompt: m.prompt, locks: { ...(b.locks || {}) }, doors: m.doors, taken: m.taken, marks: m.marks,
  };
  for (const p of mm.props) p.sd ||= [p.x, p.y]; // «зерно» вигляду: предмет лишається тим самим після правок
  lv.map = mm;
  if (i === viewLevel) state.map = mm;
  return mm;
}
const outsideOf = (m) => (m.base === 'forest' || m.base === 'tavern' ? T.GRASS : T.VOID);
const pW = (p) => (p.w || 1) * (p.k || 1), pH = (p) => (p.h || 1) * (p.k || 1); // місце предмета з урахуванням збільшення
const inRect = (p, r) => p.x + pW(p) - 1 >= r.x0 && p.x <= r.x1 && p.y + pH(p) - 1 >= r.y0 && p.y <= r.y1;
// Покліткові масиви карти, крім самих клітинок (обрізаються разом із картою)
const CELL_ARRAYS = ['heights', 'elev', 'tone', 'win'];
// 🏠 Куди дивитиметься вхід будинку: на бік, де за межами ділянки стежка чи прохідна земля
function houseFront(m, c) {
  const W = m.width, score = { n: 0, s: 0, w: 0, e: 0 };
  const val = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= m.height) return 0;
    const t = m.cells[y * W + x];
    return t === T.PATH ? 3 : t === T.FLOOR || t === T.GRASS || t === T.DOOR ? 1 : 0;
  };
  for (let x = c.x0; x <= c.x1; x++) { score.n += val(x, c.y0 - 1); score.s += val(x, c.y1 + 1); }
  for (let y = c.y0; y <= c.y1; y++) { score.w += val(c.x0 - 1, y); score.e += val(c.x1 + 1, y); }
  return ['s', 'e', 'w', 'n'].reduce((a, b) => (score[b] > score[a] ? b : a), 's');
}
// Подвір'я будинку: земля лишається, але скеля чи стіна стають травою
const keepGround = (t) => (t === T.VOID || t === T.WALL || t === T.DOOR ? T.GRASS : t);
// Підписи з плану (назва будівлі, нотатки майстру) — у зведення локації
function addAreas(m, areas, c) {
  if (!areas?.length) return;
  m.layout ||= state.map.layout || { name: state.map.layout?.name || '', areas: [] };
  m.layout.areas ||= [];
  for (const a of areas) if (a.label || a.notes) m.layout.areas.push({ ...a, x: (a.x | 0) + c.x0, y: (a.y | 0) + c.y0 });
}
function setH(m, i, v, keepWin = false) {
  if (keepWin && m.win?.[i]) return; // інструмент «Висота»: вікно лишається (підвіконня те саме, скло й перемичка — за сусідніми стінами)
  if (m.win) m.win[i] = 0;
  if (!v && !m.heights) return;
  if (!m.heights) m.heights = new Array(m.width * m.height).fill(0);
  m.heights[i] = v;
}
// Порожнеча поруч із підлогою стає стіною; самотні стіни без підлоги поруч — знову порожнечею
function autoWalls(m, keep = null) {
  if (outsideOf(m) !== T.VOID) return;
  const { width: w, height: h, cells } = m;
  const open = (t) => t === T.FLOOR || t === T.DOOR || t === T.WATER || t === T.PATH || t === T.GRASS;
  const near = (x, y) => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const xx = x + i, yy = y + j;
      if ((i || j) && xx >= 0 && yy >= 0 && xx < w && yy < h && open(cells[yy * w + xx])) return true;
    }
    return false;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (cells[i] === T.VOID && near(x, y)) cells[i] = T.WALL;
    else if (cells[i] === T.WALL && !near(x, y) && !(keep && inRect({ x, y }, keep))) { cells[i] = T.VOID; setH(m, i, 0); }
  }
}

/* ---------- ↶ Скасування правок редактора (Ctrl+Z / Ctrl+Y) ---------- */
const undoStack = [];
const redoStack = [];
// Знімок поверхів і місць фігурок. Великі картинки-карти не копіюємо — беремо посилання
function editSnap() {
  const imgs = [];
  const json = JSON.stringify({ levels: state.levels, tok: state.tokens.map((t) => [t.id, t.x, t.y, t.level ?? 0]) },
    (k, v) => (k === 'image' && typeof v === 'string' && v.length > 2000 ? (imgs.push(v), `\u0000img${imgs.length - 1}`) : v));
  return { json, imgs };
}
async function editWithUndo(tool, r) {
  state.levels[viewLevel].map = state.map;
  const before = editSnap();
  await applyEdit(tool, r);
  if (editSnap().json === before.json) return; // нічого не змінилось
  undoStack.push(before);
  if (undoStack.length > 40) undoStack.shift();
  redoStack.length = 0;
  updateUndoBtns();
}
async function restoreSnap(snap) {
  const o = JSON.parse(snap.json, (k, v) => (typeof v === 'string' && v.startsWith('\u0000img') ? snap.imgs[+v.slice(4)] : v));
  state.levels = o.levels;
  viewLevel = clamp(viewLevel, 0, state.levels.length - 1);
  if (net.role !== 'client') state.level = viewLevel;
  state.map = state.levels[viewLevel].map;
  for (const [id, x, y, l] of o.tok) {
    const t = getToken(id);
    if (t) Object.assign(t, { x, y, level: l });
  }
  await buildMap(false);
  for (const t of state.tokens) if ((t.level ?? 0) === viewLevel) upsertTokenView(t);
  syncMapForm();
  fogRev++;
  refreshFog();
  save();
}
async function undoEdit(redo = false) {
  const from = redo ? redoStack : undoStack, to = redo ? undoStack : redoStack;
  if (!from.length) return toast(redo ? 'Нема чого повертати' : 'Нема чого скасовувати');
  state.levels[viewLevel].map = state.map;
  to.push(editSnap());
  await restoreSnap(from.pop());
  updateUndoBtns();
  toast(redo ? '↷ Повернуто' : '↶ Скасовано');
}
function updateUndoBtns() {
  $('#edit-undo').disabled = !undoStack.length;
  $('#edit-redo').disabled = !redoStack.length;
}
$('#edit-undo').addEventListener('click', () => undoEdit(false));
$('#edit-redo').addEventListener('click', () => undoEdit(true));
updateUndoBtns();

async function applyEdit(tool, r) {
  if (tool === 'resize') return resizeAll(r);
  if (tool === 'reveal' || tool === 'hide') return fogRect(r, tool === 'reveal');
  const m = materializeLevel(viewLevel);
  if (!m) return toast('Карту-картинку редагувати не можна — згенеруй або намалюй свою', true);
  const W = m.width, H = m.height;
  const c = { x0: clamp(r.x0, 0, W - 1), y0: clamp(r.y0, 0, H - 1), x1: clamp(r.x1, 0, W - 1), y1: clamp(r.y1, 0, H - 1) };
  const each = (fn) => { for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) fn(x, y, y * W + x); };
  const roomH = clamp(parseFloat($('#edit-height').value) || 1, 0.2, 4);
  const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;

  const mat = +$('#edit-material').value;
  // Пензель із підлогою й галочкою «обнести стінами» — це кімната: підлога всередині, стіни по краю
  const asRoom = tool === 'paint' && mat === T.FLOOR && $('#edit-walls').checked && cw >= 3 && ch >= 3;
  if (asRoom) {
    each((x, y, i) => {
      const border = x === c.x0 || x === c.x1 || y === c.y0 || y === c.y1;
      if (!border) { m.cells[i] = T.FLOOR; setH(m, i, 0); return; }
      if (m.cells[i] === T.FLOOR || m.cells[i] === T.DOOR) return; // накладена кімната — лишаємо прохід
      m.cells[i] = T.WALL;
      setH(m, i, roomH);
    });
    m.props = m.props.filter((p) => !(inRect(p, c) && m.cells[p.y * W + p.x] === T.WALL));
    autoWalls(m);
  } else if (tool === 'paint') {
    each((x, y, i) => { m.cells[i] = mat; setH(m, i, mat === T.WALL ? roomH : 0); });
    if (mat === T.WALL || mat === T.VOID) m.props = m.props.filter((p) => !inRect(p, c));
    autoWalls(m, mat === T.WALL ? c : null);
  } else if (tool === 'erase') {
    const base = outsideOf(m);
    each((x, y, i) => { m.cells[i] = base; setH(m, i, 0); });
    m.props = m.props.filter((p) => !inRect(p, c));
    autoWalls(m);
  } else if (tool === 'window') {
    // 🪟 Вікно: стіна стає низьким підвіконням, над ним — скло до висоти сусідніх стін (малює board.js)
    const walls = [];
    each((x, y, i) => { if (m.cells[i] === T.WALL) walls.push(i); });
    if (!walls.length) return toast('Вікно ставиться на стіну', true);
    m.win ||= new Array(W * H).fill(0);
    m.heights ||= new Array(W * H).fill(0);
    const off = walls.every((i) => m.win[i]); // усі вже вікна — прибрати
    const sill = clamp(parseFloat($('#edit-sill').value) || 0.45, 0.1, 1.5);
    for (const i of walls) {
      if (off) {
        m.win[i] = 0;
        // висота — як у сусідніх стін
        const x = i % W, y = (i / W) | 0;
        const nb = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < W && b < H && m.cells[b * W + a] === T.WALL && !m.win[b * W + a]);
        m.heights[i] = nb.length ? Math.max(...nb.map(([a, b]) => m.heights[b * W + a] || 1)) : 1;
      } else { m.win[i] = 1; m.heights[i] = sill; }
    }
    if (!m.win.some(Boolean)) m.win = null;
  } else if (tool === 'copy') {
    copyArea(m, c);
    return;
  } else if (tool === 'paste') {
    if (!clip) return toast('Спершу скопіюй ділянку інструментом «📋 Копіювати»', true);
    pasteArea(m, c.x0, c.y0);
  } else if (tool === 'door') {
    let n = 0;
    const lock = $('#edit-door-lock').value;
    m.locks ||= {};
    each((x, y, i) => {
      if (m.cells[i] !== T.WALL && m.cells[i] !== T.DOOR) return;
      m.cells[i] = T.DOOR; setH(m, i, 0); n++;
      if (lock) m.locks[i] = lock; else delete m.locks[i];
      if (m.doors?.[i]) delete m.doors[i].u;
    });
    if (!n) return toast('Двері ставляться на стіну', true);
  } else if (tool === 'height') {
    const start = m.cells[c.y0 * W + c.x0];
    if (cw === 1 && ch === 1 && WALKABLE.has(start)) {
      // Заливка кімнати від точки кліку й підняття стін навколо неї
      const seen = new Uint8Array(W * H), stack = [c.y0 * W + c.x0];
      seen[stack[0]] = 1;
      let count = 0;
      while (stack.length && count < 5000) {
        const p = stack.pop(); count++;
        const x = p % W, y = (p / W) | 0;
        for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
          const xx = x + k, yy = y + j;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const q = yy * W + xx;
          if (seen[q]) continue;
          seen[q] = 1;
          if (m.cells[q] === T.WALL) setH(m, q, roomH, true);
          else if (m.cells[q] === T.FLOOR && Math.abs(j) + Math.abs(k) === 1) stack.push(q);
          else seen[q] = 0;
        }
      }
    } else {
      each((x, y, i) => { if (m.cells[i] === T.WALL) setH(m, i, roomH, true); });
    }
  } else if (tool === 'ground') {
    const mode = $('#edit-ground-mode').value;
    const step = clamp(parseFloat($('#edit-ground-step').value) || 0.5, 0.1, 4);
    m.elev ||= new Array(W * H).fill(0);
    const e = m.elev;
    let avg = 0;
    each((x, y, i) => { avg += e[i]; });
    avg /= cw * ch;
    const mx = (c.x0 + c.x1) / 2, my = (c.y0 + c.y1) / 2, rx = cw / 2, ry = ch / 2;
    each((x, y, i) => {
      // Плавна форма: 1 у центрі, 0 на краю області
      const d = Math.min(1, Math.hypot((x - mx) / rx, (y - my) / ry));
      const t = 1 - d, soft = cw * ch === 1 ? 1 : t * t * (3 - 2 * t);
      let v = e[i];
      if (mode === 'hill') v += step * soft;
      else if (mode === 'pit') v -= step * soft;
      else if (mode === 'raise') v += step;
      else if (mode === 'lower') v -= step;
      else if (mode === 'flat') v = avg;
      else v = 0;
      e[i] = Math.round(clamp(v, -4, 8) * 20) / 20;
    });
    if (!e.some((v) => v !== 0)) m.elev = null;
  } else if ((tool === 'gen' || tool === 'aigen') && $('#edit-gen-theme').value.startsWith('b:')) {
    // 🏠 Одна будівля у виділеній ділянці: генератор міста або ШІ-пензель
    if (cw < 5 || ch < 5) return toast('Для будинку потрібна область щонайменше 5×5', true);
    const type = $('#edit-gen-theme').value.slice(2), wish = tool === 'aigen' ? $('#edit-gen-ai').value.trim() : '';
    if (tool === 'aigen' && !wish) { $('#edit-gen-ai').focus(); return toast('Опиши словами, який це будинок', true); }
    const front = houseFront(m, c);
    const label = buildingLabel(type);
    if (wish) {
      toast('🤖 ШІ малює будинок…');
      let layout;
      try {
        ({ layout } = await generateLayout($('#ai-provider').value, {
          description: `Одна будівля (${label.replace(/^\S+\s/, '')}): ${wish}. Ділянка ${cw}×${ch} клітинок — будівля займає її майже всю (по краю можна лишити 1 клітинку подвір'я), зовнішні стіни по периметру, вхідні двері на ${{ n: 'верхній', s: 'нижній', w: 'лівій', e: 'правій' }[front]} стіні. Усередині — кімнати з дверима між ними й меблі за призначенням.`,
          width: cw, height: ch, withCreatures: false,
        }, (s) => aiStatus(s, 'busy')));
        aiStatus('');
      } catch (err) { aiStatus(err.message || String(err), 'err'); return toast(`ШІ не впорався: ${err.message || err}`, true); }
      const sub = layoutToMap(layout, cw, ch);
      each((x, y, i) => {
        const v = sub.cells[(y - c.y0) * sub.width + (x - c.x0)];
        m.cells[i] = v === T.VOID ? keepGround(m.cells[i]) : v; // порожнеча з плану ШІ — це подвір'я: лишаємо землю як була
        setH(m, i, v === T.WALL ? 1.3 : 0); if (m.tone) m.tone[i] = 0;
      });
      m.props = m.props.filter((p) => !inRect(p, c));
      for (const p of sub.props) if (p.x < cw && p.y < ch) m.props.push({ ...p, x: p.x + c.x0, y: p.y + c.y0 });
      addAreas(m, layout.areas, c);
    } else {
      const hs = genHouse(cw, ch, makeRng(`house|${randomSeed()}`), { type, front });
      const b = hs.building;
      m.tone ||= new Array(W * m.height).fill(0);
      m.win ||= new Array(W * m.height).fill(0);
      each((x, y, i) => {
        const lx = x - c.x0, ly = y - c.y0, j = ly * cw + lx;
        const inB = lx >= b.x && ly >= b.y && lx < b.x + b.w && ly < b.y + b.h;
        m.cells[i] = inB ? hs.grid.c[j] : keepGround(m.cells[i]);
        setH(m, i, inB ? hs.heights[j] : 0);
        m.tone[i] = inB ? hs.tone[j] : 0;
        m.win[i] = inB ? hs.win[j] : 0;
      });
      m.props = m.props.filter((p) => !inRect(p, c));
      for (const p of hs.props) m.props.push({ ...p, x: p.x + c.x0, y: p.y + c.y0 });
      // Круглі вежі й башточки — разом із будинком
      m.round = (m.round || []).filter((o) => !(o.x >= c.x0 && o.y >= c.y0 && o.x <= c.x1 + 1 && o.y <= c.y1 + 1));
      for (const o of hs.round || []) m.round.push({ ...o, x: o.x + c.x0, y: o.y + c.y0, door: o.door && [o.door[0] + c.x0, o.door[1] + c.y0] });
      addAreas(m, hs.areas, c);
    }
    autoWalls(m);
    log(`🏠 Збудовано: ${esc(wish || label)} (${cw}×${ch})`, 'info');
  } else if (tool === 'gen' || tool === 'aigen') {
    if (cw < 8 || ch < 8) return toast('Для генерації потрібна область щонайменше 8×8', true);
    const wish = tool === 'aigen' ? $('#edit-gen-ai').value.trim() : '', kind = $('#edit-gen-theme').value;
    if (tool === 'aigen' && !wish) { $('#edit-gen-ai').focus(); return toast('Спершу опиши словами, що намалювати', true); }
    let sub, layout = null;
    if (wish) {
      // 🤖 ШІ-пензель: план лише для виділеної ділянки
      const around = state.map.theme === 'city' || m.city ? 'місто' : THEMES[m.base || state.map.theme] || 'локація';
      toast('🤖 ШІ малює ділянку…');
      try {
        ({ layout } = await generateLayout($('#ai-provider').value, {
          description: `${wish}. Це ділянка ${cw}×${ch} клітинок усередині більшої карти (${around}) — заповни її всю, залиш прохід до країв ділянки, щоб туди можна було зайти.`,
          width: cw, height: ch, withCreatures: false,
        }, (s) => aiStatus(s, 'busy')));
        aiStatus('');
      } catch (err) { aiStatus(err.message || String(err), 'err'); return toast(`ШІ не впорався: ${err.message || err}`, true); }
      sub = layoutToMap(layout, cw, ch);
    } else if (kind === 'castle') {
      if (cw < 14 || ch < 12) return toast('Для замку потрібна область щонайменше 14×12', true);
      layout = castleLayout(cw, ch, randomSeed());
      sub = layoutToMap(layout, cw, ch);
    } else sub = generateMap({ width: cw, height: ch, theme: kind, seed: randomSeed() });
    each((x, y, i) => { m.cells[i] = sub.cells[(y - c.y0) * sub.width + (x - c.x0)]; setH(m, i, 0); if (m.tone) m.tone[i] = 0; });
    // Висоти мурів і веж із плану (wallH)
    for (const a of layout?.areas || []) {
      if (!a.wallH || a.type !== 'building') continue;
      for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
        if (x < 0 || y < 0 || x >= cw || y >= ch) continue;
        const edge = x === a.x || y === a.y || x === a.x + a.w - 1 || y === a.y + a.h - 1;
        const i = (y + c.y0) * W + (x + c.x0);
        if (edge && m.cells[i] === T.WALL) {
          setH(m, i, Math.max(m.heights?.[i] || 0, a.wallH));
          if (!wish && kind === 'castle') { m.tone ||= new Array(W * m.height).fill(0); m.tone[i] = a.wallH >= 2 ? 0x9a978f : 0xb0a58e; } // сірий камінь мурів
        }
      }
    }
    m.props = m.props.filter((p) => !inRect(p, c));
    for (const p of sub.props) if (p.x < cw && p.y < ch) m.props.push({ ...p, x: p.x + c.x0, y: p.y + c.y0 });
    if (layout?.areas?.length) {
      m.layout ||= state.map.layout || { name: state.map.layout?.name || '', areas: [] };
      m.layout.areas ||= [];
      for (const a of layout.areas) if (a.label || a.notes) m.layout.areas.push({ ...a, x: (a.x | 0) + c.x0, y: (a.y | 0) + c.y0 });
    }
    autoWalls(m);
    log(`✨ Ділянка ${cw}×${ch} перебудована: ${esc(wish || (kind === 'castle' ? 'замок' : THEMES[kind] || kind))}`, 'info');
  } else if (tool === 'stairs') {
    const dir = $('#edit-stairs-dir').value;
    placeStairs(m, c.x0, c.y0, dir);
  } else if (tool === 'prop') {
    if (!placeProps(m, c)) return;
  } else if (tool === 'unprop') {
    const before = m.props.length;
    m.props = m.props.filter((p) => p.type === 'stairs' || !inRect(p, c));
    const n = before - m.props.length;
    if (!n) return toast('Тут немає предметів', true);
    toast(`Прибрано предметів: ${n}`);
  }
  await buildMap(false);
  save();
}

/* ---------- 🪑 Предмети: меблі й декор із наборів моделей ---------- */
const PROP_CATS = {
  basic: '✨ Під стиль карти',
  furn: '🪑 Меблі',
  store: '📦 Бочки, ящики, скрині',
  table: '🍺 Посуд і дрібниці',
  light: '🕯️ Свічки й світильники',
  deco: '🛡️ Стяги та зброя',
  dungeon: '🗝️ Підземелля',
  grave: '🪦 Цвинтар і готика',
  nature: '🌲 Природа',
  winter: '❄️ Зима',
  camp: '⛺ Табір',
  town: '🏘️ Місто й облога',
};
// Прості типи: модель підбирається під стиль карти (у таверні — свої столи, у «кризі» — засніжені дерева…)
const BASIC_PROPS = {
  table: 'Стіл', chair: 'Стілець', bed: 'Ліжко', counter: 'Прилавок', fireplace: 'Камін', stove: 'Піч', barrel: 'Бочка',
  crate: 'Ящик', chest: 'Скриня', sack: 'Мішок', altar: 'Вівтар', statue: 'Статуя', pillar: 'Колона', well: 'Колодязь',
  campfire: 'Багаття', tree: 'Дерево', bush: 'Кущ', rock: 'Камінь', log: 'Колода', mushroom: 'Гриби', crystal: 'Кристали',
  rubble: 'Уламки', bones: 'Кістки', rug: 'Килим', flowers: 'Квіти',
  torch: 'Смолоскип (на стіні, якщо поруч стіна)', banner: 'Стяг на стіні', shelf: 'Полиця / шафа біля стіни', candles: 'Свічник',
  lantern: 'Ліхтар', weapons: 'Стійка зі зброєю', cage: 'Клітка', coffin: 'Труна', grave: 'Надгробок', tent: 'Намет',
  cart: 'Віз', anvil: 'Ковадло', cauldron: 'Казан', stump: 'Пень',
  key_copper: '🗝️ Мідний ключ', key_silver: '🗝️ Срібний ключ', key_gold: '🗝️ Золотий ключ', key_iron: '🗝️ Залізний ключ',
};
fillSelect($('#edit-prop-cat'), Object.entries(PROP_CATS));
function fillPropModels() {
  const cat = $('#edit-prop-cat').value;
  const q = $('#edit-prop-q').value.trim().toLowerCase();
  const all = getCatalog();
  let items;
  if (q) {
    items = [
      ...Object.entries(BASIC_PROPS).filter(([, l]) => l.toLowerCase().includes(q) || tr(l).toLowerCase().includes(q)).map(([k, l]) => [`t:${k}`, `✨ ${l}`]),
      ...Object.entries(all).filter(([, c]) => c.label.toLowerCase().includes(q) || tr(c.label).toLowerCase().includes(q)).map(([id, c]) => [`m:${id}`, c.label]),
    ];
  } else if (cat === 'basic') items = Object.entries(BASIC_PROPS).map(([k, l]) => [`t:${k}`, l]);
  else items = Object.entries(all).filter(([, c]) => c.cat === cat).map(([id, c]) => [`m:${id}`, c.label]);
  const prev = $('#edit-prop-model').value;
  fillSelect($('#edit-prop-model'), items.length ? [['', '— обери предмет —'], ...items] : [['', kitsReady() ? 'Нічого не знайдено' : 'Моделі ще вантажаться…']]);
  if (items.some(([v]) => v === prev)) $('#edit-prop-model').value = prev;
}
$('#edit-prop-cat').addEventListener('change', () => { $('#edit-prop-q').value = ''; fillPropModels(); });
$('#edit-prop-q').addEventListener('input', fillPropModels);
$('#edit-prop-rot').addEventListener('change', () => { if (editPreview.visible) showEditPreview(); });
// Що зараз обрано: тип, модель і розмір у клітинках з урахуванням повороту
function propChoice() {
  const v = $('#edit-prop-model').value || '';
  const rot = +$('#edit-prop-rot').value || 0;
  if (v.startsWith('m:')) {
    const id = v.slice(2);
    return { kind: 'obj', id, rot, ...footprint(id, rot) };
  }
  const type = v.startsWith('t:') ? v.slice(2) : '';
  let w = 1, h = 1;
  if (type === 'bed') h = 2;
  if (type === 'rug') { w = 2; h = 3; }
  if (type === 'tent') { w = 2; h = 2; }
  if (type === 'cart') h = 2;
  if (rot % 2) [w, h] = [h, w];
  return { kind: 'type', type, rot, w, h };
}
function makeProp(ch, x, y) {
  if (ch.kind === 'obj') return { type: 'obj', m: ch.id, x, y, w: ch.w, h: ch.h, rot: ch.rot };
  if (ch.type.startsWith('key_')) return { type: 'key', c: ch.type.slice(4), x, y };
  const p = { type: ch.type, x, y };
  if (ch.w > 1 || ch.h > 1) { p.w = ch.w; p.h = ch.h; }
  const rnd = Math.random();
  if (ch.type === 'tree') { p.v = Math.floor(rnd * 4); p.s = 2 + rnd * 0.8; }
  if (ch.type === 'log') p.rot = (ch.rot * Math.PI) / 2;
  return p;
}
function placeProps(m, c) {
  const ch = propChoice();
  if (ch.kind === 'type' && !ch.type) { propAim = null; toast('Обери предмет у списку «Предмет»', true); return false; }
  const W = m.width, H = m.height;
  const solid = (x, y) => x < 0 || y < 0 || x >= W || y >= H || m.cells[y * W + x] === T.WALL || m.cells[y * W + x] === T.VOID;
  const single = c.x0 === c.x1 && c.y0 === c.y1;
  const aim = propAim;
  propAim = null;
  if (single && aim) return placeFree(m, ch, aim);
  // 🌳 Дерева на ділянку — природний гай: не стіною, а купками з галявинками й кущами
  if (ch.kind === 'type' && ch.type === 'tree' && !single) {
    const free = [];
    for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) if (!solid(x, y) && !m.props.some((p) => inRect(p, { x0: x, y0: y, x1: x, y1: y }))) free.push([x, y]);
    free.sort(() => Math.random() - 0.5);
    const placed = [];
    for (const [x, y] of free) {
      if (Math.random() < 0.2 || placed.some(([a, b]) => (a - x) ** 2 + (b - y) ** 2 < 2)) continue;
      const p = makeProp(ch, x, y);
      p.s = 1.7 + Math.random() * 1.4;
      m.props.push(p);
      placed.push([x, y]);
    }
    for (const [x, y] of free) if (!placed.some(([a, b]) => a === x && b === y) && Math.random() < 0.14) m.props.push({ type: Math.random() < 0.65 ? 'bush' : 'flowers', x, y });
    if (!placed.length) { toast('Тут немає місця для дерев', true); return false; }
    toast(`🌳 Гай: дерев ${placed.length}`);
    return true;
  }
  let n = 0;
  const fits = (x, y) => {
    for (let j = 0; j < ch.h; j++) for (let i = 0; i < ch.w; i++) if (solid(x + i, y + j)) return false;
    return true;
  };
  for (let y = c.y0; y + ch.h - 1 <= Math.max(c.y1, c.y0 + ch.h - 1); y += ch.h) {
    for (let x = c.x0; x + ch.w - 1 <= Math.max(c.x1, c.x0 + ch.w - 1); x += ch.w) {
      if (!fits(x, y)) continue;
      const r = { x0: x, y0: y, x1: x + ch.w - 1, y1: y + ch.h - 1 };
      if (!single && m.props.some((p) => inRect(p, r))) continue; // при заповненні області не чіпаємо наявне
      m.props = m.props.filter((p) => p.type === 'stairs' || !inRect(p, r));
      if (m.props.some((p) => inRect(p, r))) continue;
      m.props.push(makeProp(ch, x, y));
      n++;
      if (single) break;
    }
    if (single) break;
  }
  if (!n) { toast('Тут немає місця — предмети ставляться на підлогу, траву чи стежку', true); return false; }
  return true;
}

/* ---------- Вільне розміщення: точно в точку кліку, на стіл, на стіну ---------- */
var propAim = null;
const WALL_ITEM = /banner|shield|wreath|keyring|torch|sign|flag|trophy|painting|mirror|wall|plaque|hanging/;
const isWallItem = (ch) => (ch.kind === 'obj' ? WALL_ITEM.test(ch.id) : ['torch', 'banner', 'shelf', 'weapons'].includes(ch.type));
const topOf = (o) => { let x = o; while (x && !(board.propObjects || []).includes(x)) x = x.parent; return x || null; };
// Куди цілиться мишка: на верх предмета, на бік стіни чи на підлогу
function aimProp(e) {
  setRay(e);
  const objs = [];
  if (board.wallMesh) objs.push(board.wallMesh);
  if (board.roundMesh) objs.push(board.roundMesh);
  for (const o of board.propObjects || []) if (o.visible !== false) objs.push(o);
  board.group.updateMatrixWorld();
  const h = raycaster.intersectObjects(objs, true)[0];
  const ground = new THREE.Vector3();
  if (h) {
    const n = h.face ? h.face.normal.clone() : new THREE.Vector3(0, 1, 0);
    if (h.object !== board.wallMesh) n.transformDirection(h.object.matrixWorld);
    if (n.y > 0.6) return { kind: 'top', p: h.point.clone() };
    if (h.object === board.wallMesh && Math.abs(n.y) < 0.4) {
      n.y = 0; n.normalize();
      // нормаль стіни — по осі, до кімнати
      if (Math.abs(n.x) > Math.abs(n.z)) n.set(Math.sign(n.x), 0, 0); else n.set(0, 0, Math.sign(n.z));
      return { kind: 'wall', p: h.point.clone(), n };
    }
    // бік предмета — ставимо на підлогу під кліком
  }
  if (!rayGround(ground)) return null;
  return { kind: 'floor', p: ground };
}
function placeFree(m, ch, aim) {
  const W = m.width, H = m.height;
  const size = ch.kind === 'obj' ? (getCatalog()[ch.id]?.size || [1, 1, 1]) : [0.8, 0.8, 1];
  const depth = Math.min(size[0], size[1]) * 0.5;
  const pt = aim.p.clone();
  let fy = 0, r = null;
  if (aim.kind === 'wall') {
    if (isWallItem(ch)) {
      pt.addScaledVector(aim.n, Math.max(0.04, depth * 0.6));
      fy = Math.max(0, pt.y - boardH(pt.x, pt.z) - size[2] * 0.5);
    } else {
      pt.addScaledVector(aim.n, Math.max(0.3, depth + 0.05)); // біля стіни, на підлозі
      fy = 0;
    }
    r = [0, Math.atan2(aim.n.x, aim.n.z), 0];
  } else if (aim.kind === 'top') {
    fy = Math.max(0, pt.y - boardH(pt.x, pt.z));
  }
  const fx = pt.x + W / 2, fz = pt.z + H / 2;
  if (fx < 0 || fz < 0 || fx > W || fz > H) { toast('Це за межами карти', true); return false; }
  const p = makeProp({ ...ch, w: 1, h: 1 }, clamp(Math.floor(fx), 0, W - 1), clamp(Math.floor(fz), 0, H - 1));
  delete p.w; delete p.h;
  p.fx = +fx.toFixed(3); p.fz = +fz.toFixed(3);
  if (fy > 0.01) p.fy = +fy.toFixed(3);
  if (r) p.r = r.map((v) => +v.toFixed(4));
  else if (ch.rot) p.r = [0, -(ch.rot * Math.PI) / 2, 0];
  if (p.type === 'obj') p.rot = 0;
  m.props.push(p);
  return true;
}

/* ---------- ✋ Рухати: гізмо як у Blender (рух / поворот / розмір) ---------- */
var gizmo = new TransformControls(camera, renderer.domElement);
gizmo.setSize(0.85);
scene.add(gizmo);
var gizmoSel = null; // { obj, ref, before }
gizmo.addEventListener('dragging-changed', (e) => {
  controls.enabled = !e.value;
  if (!gizmoSel) return;
  if (e.value) { state.levels[viewLevel].map = state.map; gizmoSel.before = editSnap(); }
  else commitGizmo();
});
gizmo.addEventListener('objectChange', () => {
  if (gizmoSel?.obj && gizmo.mode === 'translate') gizmoSel.obj.position.y = Math.max(board.heightAt(gizmoSel.obj.position.x, gizmoSel.obj.position.z) - 0.5, gizmoSel.obj.position.y);
  showMoveInfo();
});
function pickPropObj(e) {
  setRay(e);
  board.group.updateMatrixWorld();
  const hits = raycaster.intersectObjects((board.propObjects || []).filter((o) => o.visible !== false), true);
  for (const h of hits) { const o = topOf(h.object); if (o?.userData.prop && o.userData.prop.type !== 'stairs') return o; }
  return null;
}
function selectPropObj(o, silent) {
  if (!gizmo) return;
  if (gizmoSel?.obj && gizmoSel.obj !== o) board.propBatch?.setLive(gizmoSel.obj, false);
  if (!o) { gizmo.detach(); gizmoSel = null; if (!silent) showMoveInfo(); return; }
  board.propBatch?.setLive(o, true); // поки предмет рухають — він «наживо», не в пачці
  gizmoSel = { obj: o, ref: o.userData.prop };
  gizmo.attach(o);
  showCellSize();
  setGizmoMode(gizmo.mode || 'translate');
  showMoveInfo();
}
function setGizmoMode(mode) {
  gizmo.setMode(mode);
  const snap = $('#mv-snap')?.checked;
  gizmo.setTranslationSnap(snap ? 0.5 : null);
  gizmo.setRotationSnap(snap ? Math.PI / 12 : null);
  gizmo.setScaleSnap(snap ? 0.1 : null);
  gizmo.setSpace(mode === 'translate' ? 'world' : 'local');
  document.querySelectorAll('[data-mv]').forEach((b) => b.classList.toggle('on', b.dataset.mv === mode));
}
function showMoveInfo() {
  const el = $('#mv-info');
  if (!el) return;
  if (!gizmoSel) { el.textContent = tr('Клікни по предмету на карті.'); return; }
  const o = gizmoSel.obj, p = o.userData.prop, deg = (v) => Math.round((v * 180) / Math.PI);
  const name = p.type === 'obj' ? (getCatalog()[p.m]?.label || p.m) : (BASIC_PROPS[p.type] || p.type);
  el.textContent = `${tr(name)} · ${tr('висота')} ${(o.position.y - board.heightAt(o.position.x, o.position.z)).toFixed(2)} · ${tr('поворот')} ${deg(o.rotation.x)}° / ${deg(o.rotation.y)}° / ${deg(o.rotation.z)}° · ×${(o.scale.x / (o.userData.baseScale?.x || 1)).toFixed(2)}`;
}
// Знайти той самий предмет у даних карти (після перетворення згенерованої карти на свою об'єкти нові)
function findProp(m, ref) {
  const p = findPropRaw(m, ref);
  if (p && !p.sd && ref.sd) p.sd = [...ref.sd];
  return p;
}
function findPropRaw(m, ref) {
  return m.props.find((p) => p === ref) || m.props.find((p) => p.type === ref.type && p.x === ref.x && p.y === ref.y && (p.m || '') === (ref.m || '') && (p.fx ?? null) === (ref.fx ?? null) && (p.fz ?? null) === (ref.fz ?? null));
}
function pushUndo(before) {
  if (!before || editSnap().json === before.json) return;
  undoStack.push(before);
  if (undoStack.length > 40) undoStack.shift();
  redoStack.length = 0;
  updateUndoBtns();
}
function writeObjToProp(o, p, m) {
  const r3 = (v) => +v.toFixed(3);
  p.fx = r3(o.position.x + m.width / 2);
  p.fz = r3(o.position.z + m.height / 2);
  const fy = o.position.y - board.heightAt(o.position.x, o.position.z);
  if (Math.abs(fy) > 0.005) p.fy = r3(fy); else delete p.fy;
  const r = [o.rotation.x, o.rotation.y, o.rotation.z].map((v) => +v.toFixed(4));
  p.r = r;
  const b = o.userData.baseScale || new THREE.Vector3(1, 1, 1);
  const sc = [o.scale.x / b.x, o.scale.y / b.y, o.scale.z / b.z].map((v) => +clamp(v, 0.05, 20).toFixed(3));
  if (sc.some((v) => Math.abs(v - 1) > 0.001)) p.sc = sc; else delete p.sc;
  const w = pW(p), h = pH(p);
  p.x = clamp(Math.round(p.fx - w / 2), 0, m.width - w);
  p.y = clamp(Math.round(p.fz - h / 2), 0, m.height - h);
  o.userData.cell = { x: Math.floor(p.fx), y: Math.floor(p.fz), w: 1, h: 1 };
}
function commitGizmo() {
  if (!gizmoSel) return;
  const m = materializeLevel(viewLevel);
  if (!m) return;
  const p = findProp(m, gizmoSel.ref);
  if (!p) { toast('Не знайшов предмет у карті — спробуй ще раз', true); return; }
  writeObjToProp(gizmoSel.obj, p, m);
  gizmoSel.ref = p;
  gizmoSel.obj.userData.prop = p;
  pushUndo(gizmoSel.before);
  gizmoSel.before = null;
  fogRev++;
  save();
}
async function moveAction(k) {
  if (!gizmoSel) return toast('Спершу клікни по предмету', true);
  const o = gizmoSel.obj;
  if (['translate', 'rotate', 'scale'].includes(k)) return setGizmoMode(k);
  state.levels[viewLevel].map = state.map;
  const before = editSnap();
  const m = materializeLevel(viewLevel);
  if (!m) return;
  const p = findProp(m, gizmoSel.ref);
  if (!p) return;
  if (k === 'flat') { o.rotation.set(0, o.rotation.y, 0); o.position.y = board.heightAt(o.position.x, o.position.z); writeObjToProp(o, p, m); }
  else if (k === 'reset') { o.rotation.set(0, 0, 0); o.scale.copy(o.userData.baseScale || o.scale); writeObjToProp(o, p, m); delete p.r; }
  else if (k === 'del' || k === 'dup') {
    let np = null;
    if (k === 'del') m.props = m.props.filter((x) => x !== p);
    else {
      writeObjToProp(o, p, m);
      np = structuredClone(p);
      np.fx = clamp(np.fx + 1, 0.2, m.width - 0.2);
      np.x = clamp(np.x + 1, 0, m.width - pW(np));
      m.props.push(np);
    }
    pushUndo(before);
    await buildMap(false);
    if (np) { const no = (board.propObjects || []).find((x) => x.userData.prop === np); if (no) selectPropObj(no); }
    save();
    return;
  }
  pushUndo(before);
  showMoveInfo();
  fogRev++;
  save();
}
function moveKey(e, k) {
  const map1 = { g: 'translate', 'п': 'translate', r: 'rotate', 'к': 'rotate', s: 'scale', 'і': 'scale', 'ы': 'scale' };
  if ((e.ctrlKey || e.metaKey) && (k === 'd' || k === 'в')) { e.preventDefault(); moveAction('dup'); return true; }
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (map1[k]) { moveAction(map1[k]); return true; }
  if (e.key === 'Delete' || e.key === 'Backspace') { moveAction('del'); return true; }
  if (e.key === 'Escape') { selectPropObj(null); return true; }
  return false;
}
document.querySelector('.mv-tools')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mv]');
  if (b) moveAction(b.dataset.mv);
  const k = e.target.closest('[data-mk]');
  if (k) setPropCells(+k.dataset.mk);
});
// Підсвітити поточне збільшення вибраного предмета
function showCellSize() {
  const k = gizmoSel ? Math.max(1, Math.round(+gizmoSel.ref?.k || 1)) : 0;
  document.querySelectorAll('[data-mk]').forEach((b) => b.classList.toggle('on', +b.dataset.mk === k));
}
// ⤢ Збільшити предмет по клітинках: 1×1 → 2×2, 3×3, 4×4 (центр лишається на місці, поворот і власний розмір — теж)
async function setPropCells(k) {
  if (!gizmoSel) return toast('Спершу клікни по предмету', true);
  state.levels[viewLevel].map = state.map;
  const before = editSnap();
  const m = materializeLevel(viewLevel);
  if (!m) return;
  const p = findProp(m, gizmoSel.ref);
  if (!p) return;
  const old = Math.max(1, Math.round(+p.k || 1));
  if (old === k) return;
  const bw = p.w || 1, bh = p.h || 1;
  if (bw * k > m.width || bh * k > m.height) return toast('Карта замала для такого розміру', true);
  const cx = p.fx ?? p.x + (bw * old) / 2, cz = p.fz ?? p.y + (bh * old) / 2; // центр предмета
  if (k === 1) delete p.k; else p.k = k;
  // Найближче до центру місце, де предмет не залазить у стіни
  const W = bw * k, H = bh * k;
  const solid = (x, y) => m.cells[y * m.width + x] === T.WALL || m.cells[y * m.width + x] === T.VOID;
  const clear = (x0, y0) => { for (let y = y0; y < y0 + H; y++) for (let x = x0; x < x0 + W; x++) if (solid(x, y)) return false; return true; };
  let best = null;
  for (let y0 = Math.max(0, Math.floor(cz) - H); y0 <= Math.min(m.height - H, Math.ceil(cz)); y0++) {
    for (let x0 = Math.max(0, Math.floor(cx) - W); x0 <= Math.min(m.width - W, Math.ceil(cx)); x0++) {
      const dd = Math.hypot(x0 + W / 2 - cx, y0 + H / 2 - cz);
      if (clear(x0, y0) && (!best || dd < best.dd)) best = { x0, y0, dd };
    }
  }
  p.x = best ? best.x0 : clamp(Math.round(cx - W / 2), 0, m.width - W);
  p.y = best ? best.y0 : clamp(Math.round(cz - H / 2), 0, m.height - H);
  if (p.fx != null) { p.fx = +(p.x + W / 2).toFixed(3); p.fz = +(p.y + H / 2).toFixed(3); }
  pushUndo(before);
  await buildMap(false);
  const no = (board.propObjects || []).find((x) => x.userData.prop === p);
  if (no) selectPropObj(no); else selectPropObj(null);
  fogRev++;
  save();
}
$('#mv-snap')?.addEventListener('change', () => setGizmoMode(gizmo.mode));

function placeStairs(m, x, y, dir) {
  const W = m.width;
  const putStairs = (mm, d) => {
    const i = y * mm.width + x;
    if (mm.cells[i] !== T.FLOOR && mm.cells[i] !== T.PATH && mm.cells[i] !== T.GRASS) mm.cells[i] = T.FLOOR;
    setH(mm, i, 0);
    mm.props = mm.props.filter((p) => !inRect(p, { x0: x, y0: y, x1: x, y1: y }));
    mm.props.push({ type: 'stairs', x, y, dir: d });
  };
  putStairs(m, dir);
  autoWalls(m);
  // Сусідній поверх: створюємо, якщо його немає, і робимо там вихід зі сходів
  let target = viewLevel + (dir === 'down' ? -1 : 1);
  if (target < 0 || target >= state.levels.length) {
    target = addLevel(dir === 'down' ? 'below' : 'above');
    toast(`Створено «${state.levels[target].name}» — сходи ведуть туди`);
  }
  const tm = materializeLevel(target);
  if (!tm || x >= tm.width || y >= tm.height) return toast('На сусідньому поверсі немає місця для виходу', true);
  // Невеликий майданчик навколо виходу, якщо там суцільна скеля
  for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const xx = x + k, yy = y + j;
    if (xx < 0 || yy < 0 || xx >= tm.width || yy >= tm.height) continue;
    const q = yy * tm.width + xx;
    if (tm.cells[q] === T.VOID || tm.cells[q] === T.WALL) tm.cells[q] = T.FLOOR;
  }
  putStairs(tm, dir === 'down' ? 'up' : 'down');
  autoWalls(tm);
  renderLevels();
  void W;
}

// Зміна розміру карти — однаково для всіх поверхів, щоб сходи лишались один над одним
async function resizeAll(r) {
  const nw = clamp(r.x1 - r.x0 + 1, 6, 120), nh = clamp(r.y1 - r.y0 + 1, 6, 120);
  if (r.x1 - r.x0 + 1 < 6 || r.y1 - r.y0 + 1 < 6) return toast('Карта має бути щонайменше 6×6', true);
  const maps = state.levels.map((_, i) => materializeLevel(i));
  if (maps.some((m) => !m)) return toast('Карту-картинку не можна змінювати за розміром', true);
  state.levels.forEach((lv, li) => {
    const m = maps[li], ex = lv.explored;
    if (typeof ex !== 'string' || ex.length !== m.width * m.height) { delete lv.explored; return; }
    const a = emptyExplored(nw, nh).split('');
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const ox = x + r.x0, oy = y + r.y0;
      if (ox >= 0 && oy >= 0 && ox < m.width && oy < m.height) a[y * nw + x] = ex[oy * m.width + ox];
    }
    lv.explored = a.join('');
  });
  for (const m of maps) {
    const base = outsideOf(m);
    const cells = new Array(nw * nh).fill(base);
    const extra = {};
    for (const k of CELL_ARRAYS) extra[k] = m[k] ? new Array(nw * nh).fill(0) : null;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const ox = x + r.x0, oy = y + r.y0;
      if (ox < 0 || oy < 0 || ox >= m.width || oy >= m.height) continue;
      cells[y * nw + x] = m.cells[oy * m.width + ox];
      for (const k of CELL_ARRAYS) if (extra[k]) extra[k][y * nw + x] = m[k][oy * m.width + ox];
    }
    const { heights, elev } = extra;
    m.tone = extra.tone; m.win = extra.win;
    m.props = m.props.map((p) => ({ ...p, x: p.x - r.x0, y: p.y - r.y0 })).filter((p) => p.x >= 0 && p.y >= 0 && p.x + (p.w || 1) <= nw && p.y + (p.h || 1) <= nh);
    m.spawn = { x: clamp((m.spawn?.x ?? 0) - r.x0, 0, nw - 1), y: clamp((m.spawn?.y ?? 0) - r.y0, 0, nh - 1) };
    if (m.round) m.round = m.round.map((o) => ({ ...o, x: o.x - r.x0, y: o.y - r.y0, door: o.door && [o.door[0] - r.x0, o.door[1] - r.y0] }));
    if (m.wtowers) m.wtowers = m.wtowers.map((t) => ({ ...t, x: t.x - r.x0, y: t.y - r.y0 }));
    if (m.gates) m.gates = m.gates.map((G) => ({ ...G, x: G.x - r.x0, y: G.y - r.y0 })).filter((G) => G.x >= 0 && G.y >= 0 && G.x + G.w <= nw && G.y + G.h <= nh);
    if (m.crenel) m.crenel = m.crenel.map(([i, k]) => [(Math.floor(i / m.width) - r.y0) * nw + (i % m.width) - r.x0, k, i % m.width - r.x0, Math.floor(i / m.width) - r.y0]).filter((c) => c[2] >= 0 && c[3] >= 0 && c[2] < nw && c[3] < nh).map(([i, k]) => [i, k]);
    if (m.layout?.areas) m.layout = { ...m.layout, areas: m.layout.areas.map((a) => ({ ...a, x: a.x - r.x0, y: a.y - r.y0 })) };
    Object.assign(m, { width: nw, height: nh, cells, heights, elev });
    autoWalls(m);
  }
  for (const t of state.tokens) {
    t.x = clamp(t.x - r.x0, 0, nw - occ(t));
    t.y = clamp(t.y - r.y0, 0, nh - occ(t));
  }
  await buildMap(false);
  syncMapForm();
  toast(`Новий розмір карти: ${nw}×${nh}`);
  save();
}

/* ================= 🌫️ Туман війни ================= */
// state.fog = { on, auto, radius }; розвідане — у state.levels[i].explored ('0'/'1' на клітинку)
const puddles = new Puddles();
const smoke = new Smoke();
const marks = new Marks(scene); // 📍 пінги, лінійки, малюнки, шпильки
const fog = new FogLayer(scene, { slices: 2 });
let fogRev = 0;          // лічильник змін, після яких туман треба перемалювати
let lastFogSig = '';
let fogPreview = false;  // майстер дивиться на карту очима гравців
let fogVis = null;       // що герої бачать просто зараз на поточному поверсі
const isHero = (t) => t.kind === 'hero' || !!t.owner;
const fogOn = () => !!state.fog?.on && !!map;
const fogSrc = (t) => ({ x: t.x, y: t.y, s: occ(t) });
// Освітлення: «день» — усі бачать на дальність зору; «сутінки» — без темнозору лише на 30 фт; «темрява» — лише темнозір
// і світло: власне (факел, ліхтар) чи будь-яке джерело на карті, яке герой бачить зі звичайної дальності
const LIGHT_PROPS = { torch: 40, lantern: 30, candles: 10, fireplace: 30, campfire: 40, stove: 10 };
function sightR(t, radius, mode) {
  const base = mode === 'dim' ? Math.min(radius, 6) : 0.6;
  return Math.min(radius, Math.max(base, (+t.dv || 0) / 5, (+t.light || 0) / 5));
}
function partyVis(g, lm, i) {
  const f = state.fog, radius = clamp(f.radius || 12, 1, 60), mode = f.light || 'day';
  const hs = state.tokens.filter((t) => isHero(t) && (t.level ?? 0) === i), st = seeThrough(g, lm);
  if (mode === 'day') return computeVisible(st, hs.map(fogSrc), radius);
  const near = computeVisible(st, hs.map((t) => ({ ...fogSrc(t), r: sightR(t, radius, mode) })), radius);
  const lights = state.tokens.filter((t) => (t.level ?? 0) === i && +t.light > 0).map((t) => ({ ...fogSrc(t), r: t.light / 5 }));
  for (const p of g.props || []) if (LIGHT_PROPS[p.type]) lights.push({ x: p.x, y: p.y, s: 1, r: LIGHT_PROPS[p.type] / 5 });
  if (!lights.length) return near;
  const lit = computeVisible(st, lights, radius), far = computeVisible(st, hs.map(fogSrc), radius);
  for (let k = 0; k < near.length; k++) if (lit[k] && far[k]) near[k] = 1;
  return near;
}

// Клітинки будь-якого поверху (для поверху, якого зараз не видно на екрані, рахуємо окремо)
const gridCache = new WeakMap();
function levelGrid(i) {
  if (i === viewLevel) return map;
  const m = state.levels[i].map;
  if (m.cells) return computeMap(m);
  if (!gridCache.has(m)) {
    gridCache.set(m, m.theme === 'image'
      ? { width: m.width, height: m.height, cells: new Array(m.width * m.height).fill(T.FLOOR) }
      : computeMap({ ...m }));
  }
  return gridCache.get(m);
}
function ensureExplored(lv, g) {
  if (typeof lv.explored !== 'string' || lv.explored.length !== g.width * g.height) lv.explored = emptyExplored(g.width, g.height);
  return lv.explored;
}
function resetFog(i = viewLevel) { delete state.levels[i].explored; fogRev++; }
function fogHeight() {
  let h = Math.max(state.wallHeight || 0, ...(map.heights || [0])) + 0.06;
  if (map.props.some((p) => p.type === 'tree')) h = Math.max(h, 2.6);
  // Дахи теж ховаються під туманом
  for (const r of board.roofs?.userData.list || []) h = Math.max(h, r.userData.box.top + r.userData.box.rise + 0.7);
  return Math.max(h, 1.25);
}
function tokenSeen(t) {
  if (!fogOn() || isHero(t) || !fogVis || (t.level ?? 0) !== viewLevel) return true;
  const s = occ(t);
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (fogVis[(t.y + j) * map.width + t.x + i]) return true;
  return false;
}
function fogSignature() {
  if (!state.fog?.on) return 'off';
  const f = state.fog;
  return `${fogRev}|${viewLevel}|${fogPreview}|${net.role}|${f.auto}|${f.radius}|${f.light}|` + state.tokens.map((t) => `${t.x},${t.y},${t.level},${isHero(t) ? 1 : 0},${t.dv || 0},${t.light || 0}`).join(';');
}

let fogHiddenSig = '';
function refreshFog() {
  if (!fogOn()) {
    fog.hide();
    fogVis = null;
    for (const o of board.propObjects || []) o.visible = true;
    board.syncProps();
    views.forEach((v) => { v.group.visible = true; });
    if (fogHiddenSig) { fogHiddenSig = ''; renderTokenList(); }
    return;
  }
  const f = state.fog, radius = clamp(f.radius || 12, 1, 60);
  const host = net.role !== 'client';
  const heroesOn = (i) => state.tokens.filter((t) => isHero(t) && (t.level ?? 0) === i);
  // Майстер записує все, що герої побачили, на всіх поверхах — це зберігається й іде гравцям
  let changed = false;
  if (host && f.auto !== false) {
    state.levels.forEach((lv, i) => {
      const hs = heroesOn(i);
      if (!hs.length) return;
      const g = levelGrid(i);
      const ex = ensureExplored(lv, g);
      const nx = mergeExplored(ex, partyVis(g, lv.map, i));
      if (nx !== ex) { lv.explored = nx; changed = true; }
    });
  }
  let shown = ensureExplored(state.levels[viewLevel], map);
  if (f.auto !== false) {
    fogVis = partyVis(map, state.map, viewLevel);
    if (!host) shown = mergeExplored(shown, fogVis); // у гравця відкривається одразу, не чекаючи майстра
  } else {
    // Лише ручний режим: усе, що відкрив майстер, видно повністю
    fogVis = Uint8Array.from(shown, (c) => (c === '1' ? 1 : 0));
  }
  fog.update(map, shown, fogVis, { dm: host && !fogPreview, height: fogHeight(), elev: board.hasElev ? (x, y) => board.cellElev(x, y) : null });
  fog.group.position.y = board.yOff || 0;
  const reveal = host && !fogPreview;
  // Предмети в нерозвіданих клітинках гравцям не показуємо (вони вищі за завісу туману)
  for (const o of board.propObjects || []) {
    const c = o.userData.cell;
    let seen = reveal;
    for (let j = 0; !seen && j < c.h; j++) for (let i = 0; !seen && i < c.w; i++) {
      const k = (c.y + j) * map.width + c.x + i;
      seen = shown[k] === '1' || !!fogVis[k];
    }
    o.visible = seen;
  }
  board.syncProps();
  const hidden = [];
  views.forEach((v, id) => {
    const t = getToken(id);
    v.group.visible = reveal || !t || tokenSeen(t);
    if (!v.group.visible) hidden.push(id);
  });
  const hs = hidden.join(',');
  if (hs !== fogHiddenSig) { fogHiddenSig = hs; if (!host) renderTokenList(); }
  if (changed) save();
}

function fogRect(r, reveal) {
  const W = map.width, H = map.height;
  const c = { x0: clamp(r.x0, 0, W - 1), y0: clamp(r.y0, 0, H - 1), x1: clamp(r.x1, 0, W - 1), y1: clamp(r.y1, 0, H - 1) };
  const lv = state.levels[viewLevel];
  lv.explored = setExploredRect(ensureExplored(lv, map), W, c, reveal);
  if (!state.fog?.on) toast('Туман війни вимкнено — увімкни його в панелі «🌫️ Туман війни»');
  fogRev++;
  save();
}

function syncFogForm() {
  const f = state.fog || {};
  const r = f.radius || 12;
  $('#fog-on').checked = !!f.on;
  $('#fog-auto').checked = f.auto !== false;
  $('#fog-radius').value = r;
  $('#fog-radius-val').textContent = `${r} кл. (${r * 5} фт)`;
  $('#fog-light').value = f.light || 'day';
  $('#fog-preview').checked = fogPreview;
  $('#fog-opts').classList.toggle('hidden', !f.on);
}
function setFog(patch) {
  state.fog = { on: false, auto: true, radius: 12, ...state.fog, ...patch };
  syncFogForm();
  renderTokenList();
  fogRev++;
  save();
}
$('#fog-on').addEventListener('change', (e) => {
  setFog({ on: e.target.checked });
  if (e.target.checked && !state.tokens.some(isHero)) toast('Туман увімкнено. Карту відкривають фігурки типу «Герой» або ті, що мають гравця 🧝');
});
$('#fog-auto').addEventListener('change', (e) => setFog({ auto: e.target.checked }));
$('#fog-radius').addEventListener('input', (e) => setFog({ radius: parseInt(e.target.value, 10) || 12 }));
$('#fog-light').addEventListener('change', (e) => { setFog({ light: e.target.value }); renderTokenList(); });
$('#fog-preview').addEventListener('change', (e) => { fogPreview = e.target.checked; fogRev++; });
$('#fog-reveal-all').addEventListener('click', () => {
  const lv = state.levels[viewLevel];
  lv.explored = '1'.repeat(map.width * map.height);
  fogRev++;
  save();
  toast(`«${lv.name}» повністю відкрито`);
});
$('#fog-reset').addEventListener('click', () => {
  if (!confirm('Знову сховати весь поточний поверх у туман?')) return;
  resetFog();
  save();
});

/* ================= 🎨 Стилі оформлення ================= */
fillSelect($('#art-style'), Object.entries(ART_STYLES).map(([k, v]) => [k, v.label]));
$('#art-style').value = getArtStyle();
$('#art-style').addEventListener('change', (e) => setArtStyle(e.target.value));
fillSelect($('#map-style'), Object.entries(MAP_STYLES));
$('#map-style').addEventListener('change', async (e) => {
  state.style = e.target.value;
  state.map.style = e.target.value;
  await buildMap(false);
  save();
});
function applyStyleLight(style) {
  const L = STYLE_LIGHT[style] || STYLE_LIGHT.classic;
  scene.background.setHex(L.bg);
  hemi.color.setHex(L.sky);
  hemi.groundColor.setHex(L.ground);
  hemi.intensity = L.hemi;
  sun.color.setHex(L.sun);
  sun.intensity = L.sunInt;
  weather.setBase(L);
}

/* ================= Інтерфейс: карта ================= */
function syncMapForm() {
  const m = state.map;
  if (m.theme in THEMES) $('#map-theme').value = m.theme;
  $('#map-w').value = m.width;
  $('#map-h').value = m.height;
  $('#map-seed').value = m.theme in THEMES ? m.seed : '';
  if (m.theme === 'ai' && m.prompt != null) $('#ai-prompt').value = m.prompt;
  $('#wall-h').value = state.wallHeight;
  $('#grid-toggle').checked = state.grid;
  $('#props3d-toggle').checked = state.props3d !== false;
  if ($('#roofs-toggle')) $('#roofs-toggle').checked = state.roofMode !== 'off';
  $('#map-style').value = m.style || 'classic';
  syncFogForm();
}

$('#map-seed-rand').addEventListener('click', () => { $('#map-seed').value = randomSeed(); });
$('#map-generate').addEventListener('click', async () => {
  await newLocation();
  const seed = $('#map-seed').value.trim() || randomSeed();
  state.map = {
    theme: $('#map-theme').value,
    width: parseInt($('#map-w').value, 10) || 30,
    height: parseInt($('#map-h').value, 10) || 20,
    seed,
    image: null,
    style: $('#map-style').value,
  };
  resetFog();
  await buildMap(true);
  relocateTokens();
  syncMapForm();
  if (state.map.theme === 'city') { cityLayout(); renderLore(); renderCityInfo(); }
  log(`🗺️ Нова локація: ${THEMES[state.map.theme]} ${map.width}×${map.height} (зерно «${esc(seed)}»)`, 'info');
  save();
});
$('#wall-h').addEventListener('input', (e) => {
  state.wallHeight = parseFloat(e.target.value);
  board.setWallHeight(state.wallHeight);
  save();
});
$('#roofs-toggle')?.addEventListener('change', (e) => {
  state.roofMode = e.target.checked ? 'on' : 'off';
  roofSig = '';
  renderLevels();
  save();
});
$('#props3d-toggle').addEventListener('change', async (e) => {
  state.props3d = e.target.checked;
  await buildMap(false);
  save();
});
$('#grid-toggle').addEventListener('change', (e) => {
  state.grid = e.target.checked;
  board.setGridVisible(state.grid);
  save();
});
$('#map-image').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const { dataURL, w, h } = await fileToDataURL(f, 4096, 'image/jpeg', 0.88);
    const width = clamp(parseInt($('#map-w').value, 10) || 30, 8, 80);
    const height = clamp(Math.round((width * h) / w), 4, 80);
    state.map = { theme: 'image', width, height, seed: '', image: dataURL, style: $('#map-style').value };
    resetFog();
    await buildMap(true);
    syncMapForm();
    log(`🖼️ Завантажено карту-картинку ${width}×${height}`, 'info');
    save();
  } catch {
    toast('Не вдалося завантажити карту', true);
  }
});

/* ================= Камера: кнопки й клавіші ================= */
document.querySelectorAll('#cam-bar button').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.view) setView(b.dataset.view);
  if (b.dataset.rot) rotateView(+b.dataset.rot);
}));
window.addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea, [contenteditable]')) return;
  const k = e.key.toLowerCase();
  // Ctrl+Z / Ctrl+Y (і Ctrl+Shift+Z) — скасувати / повернути правку карти (працює й на кирилиці: я / н)
  if ((e.ctrlKey || e.metaKey) && net.role !== 'client' && ['z', 'я', 'y', 'н'].includes(k)) {
    e.preventDefault();
    undoEdit(k === 'y' || k === 'н' || e.shiftKey);
    return;
  }
  if (editTool === 'move' && gizmoSel && moveKey(e, k)) return;
  if ((e.key === 'PageUp' || e.key === 'PageDown') && selectedId) {
    e.preventDefault();
    const t = getToken(selectedId);
    if (t) setAlt(t, (+t.alt || 0) + (e.key === 'PageUp' ? 5 : -5));
    return;
  }
  // 1–9: швидкі прийоми «Реверсу» обраного персонажа (або того, чий хід)
  if (isRev() && /^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const t = getToken(selectedId) || (state.init.round ? getToken(state.init.order[state.init.turn]) : null);
    const sk = t && (net.role !== 'client' || canMove(t)) ? revQuickList(t)[+e.key - 1] : null;
    if (sk) { e.preventDefault(); rvUse(t, sk); }
    return;
  }
  if (e.key === 'Escape' && fieldPlacing) { cancelFieldPlacing(); return; }
  if (e.key === 'Escape' && casting) { cancelCasting(); return; }
  if (e.key === 'Escape' && spellTokenId) { closeSpellPanel(); return; }
  if (e.key === 'Escape' && editTool) { setEditTool(editTool); return; }
  if (e.key === 'Escape' && !$('#music-pop').classList.contains('hidden')) { toggleMusicPop(false); return; }
  if (k === 'm' || k === 'ь') toggleMusicPop();
  else if ((k === 'w' || k === 'ц') && net.role !== 'client') wxDial.toggle();
  else if (k === 'q' || k === 'й') rotateView(-45);
  else if (k === 'e' || k === 'у') rotateView(45);
  else if (k === 't' || k === 'е') setView('top');
  else if (k === 'i' || k === 'ш') setView('iso');
  else if (k === 's' || k === 'і' || k === 'ы') setView('side');
  else if (k === 'f' || k === 'а') setView('fit');
  else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId && net.role !== 'client') removeToken(selectedId);
});

/* ================= Сцена: збереження ================= */
$('#scene-export').addEventListener('click', () => store.exportFile(state));
$('#scene-import').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const data = await store.importFile(f);
    if (!data.map || !Array.isArray(data.tokens)) throw new Error();
    await loadScene({ ...defaultState(), ...data });
    toast('Сцену завантажено');
  } catch {
    toast('Це не схоже на файл сцени', true);
  }
});
$('#scene-restore').addEventListener('click', async () => {
  const b = await store.backupInfo();
  if (!b) return toast('Резервної копії ще немає — вона з\'явиться після першого збереження', true);
  const when = new Date(b.t).toLocaleString();
  if (!confirm(tr(`Повернути сцену, якою вона була ${when}? Поточну буде замінено (її теж можна спершу зберегти «Експортом»).`))) return;
  const s = await store.loadBackup();
  if (!s) return toast('Резервну копію не вдалося прочитати', true);
  await loadScene({ ...defaultState(), ...s });
  toast(`Повернуто сцену від ${when}`);
});
$('#scene-demo').addEventListener('click', () => { location.href = `${location.pathname}?demo`; });
$('#scene-new').addEventListener('click', async () => {
  if (!confirm('Почати нову сцену? Поточна карта й персонажі зникнуть (якщо не зробиш експорт).')) return;
  await loadScene(defaultState());
});

/* ================= Пробна сцена для новачка (js/demo.js) ================= */
let demoPill = null;
function setupDemo() {
  const foes = [];
  for (const d of demoTokens()) {
    const { x, y, ...src } = d;
    const t = { ...src, id: uid(), desc: '', img: null, level: viewLevel, x: 0, y: 0 };
    Object.assign(t, findFreeCell(occ(t), { x, y }));
    t.initRoll = 20 - foes.length;
    foes.push(t);
    state.tokens.push(t);
    upsertTokenView(t);
  }
  state.init = { order: state.tokens.map((t) => t.id), turn: 0, round: 1 };
  renderInit();
  demoCamera(1);
  controls.autoRotate = bootDemo && !!window.kzWelcome?.active && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotateSpeed = 0.35;
}
function demoCamera(ms) {
  const v = DEMO_VIEW, deg = THREE.MathUtils.degToRad, x = v.x - map.width / 2, z = v.y - map.height / 2;
  animateCamera(new THREE.Vector3(x, boardH(x, z), z), deg(v.phi), deg(v.theta), v.radius * (camera.aspect < 1 ? 1.35 : 1), ms);
}
// Шкода від заклинання, поки йдуть підказки: рятівні кидки й хіти рахуємо самі, щоб новачок не шукав кнопок у журналі
function coachDamage(targets, amount, f, dc) {
  const hits = targets.map((o) => {
    const ok = f.save && rollFormula(`1d20${fmtMod(o.initBonus)}`).total >= dc;
    return [o, ok ? (f.half ? Math.floor(amount / 2) : 0) : amount];
  });
  setTimeout(() => { for (const [o, d] of hits) if (d) changeHp(o, -d); renderTokenList(); save(); }, 900);
}
async function startDemo(kind) {
  controls.autoRotate = false;
  resize();
  if (kind !== 'demo') {
    if (savedScene) await backToOwnScene(); else await loadScene(defaultState());
    showTab({ hero: 'heroes', code: 'scene' }[kind] || 'map');
    if (isPhone()) setSideMin(false);
    if (kind === 'hero') $('#hero-new').click();
    if (kind === 'code') $('#net-code').focus();
    return;
  }
  demoCamera(900);
  if (savedScene) demoPill = guestPill(stage, () => backToOwnScene());
  else { guest = false; save(); }
  selectToken(null);
  const at = (x, y) => ({ x: x - map.width / 2, z: y - map.height / 2 });
  coach = startCoach(stage, {
    aim: DEMO_AIM,
    mark: (x, y) => showMark({ t: 'ping', ...at(x, y), lv: viewLevel, c: 0xffd23f }),
    cast() { const t = getToken(state.init.order[0]); if (t) startCasting(t, SPELL.fireball, 3); },
    view: () => demoCamera(700),
    endTurn() { state.init.turn = 1; nextTurn(); },
    done() { coach = null; document.documentElement.classList.remove('kz-demo'); showTab('fight'); if (isPhone()) setSideMin(true); },
    async open(tab) {
      if (tab !== 'fight' && savedScene && guest) await backToOwnScene();
      showTab(tab);
      if (isPhone() && tab !== 'fight') setSideMin(false);
    },
  });
}
function leaveDemo() {
  guest = false;
  demoPill?.remove(); demoPill = null;
  coach?.stop();
}

async function loadScene(s) {
  leaveDemo();
  [...views.keys()].forEach(removeTokenView);
  state = s;
  ensureLevels(state);
  viewLevel = state.level;
  state.map = state.levels[viewLevel].map;
  selectedId = null;
  syncMapForm();
  await buildMap(true);
  state.tokens.forEach(upsertTokenView);
  renderInit();
  save();
}

/* ================= Цикл рендеру ================= */
const clock = new THREE.Clock();
const GOLD = new THREE.Color(0xffd54a), CYAN = new THREE.Color(0x5fd0ff), WHITE = new THREE.Color(0xffffff);
/* ---------- ♟ Хід фігурки як у шахах: підняти, перенести, поставити ---------- */
const smooth = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const easeIO = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const _camRight = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
let hopShadowGeo = null;
function hopShadow(v) {
  if (v.shadow) return v.shadow;
  hopShadowGeo ||= new THREE.CircleGeometry(0.42, 32);
  const m = new THREE.Mesh(hopShadowGeo, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.scale.setScalar(v.base.geometry.parameters.radius / 0.42);
  m.visible = false;
  tokenGroup.add(m);
  return (v.shadow = m);
}
function stepHop(v, dt, k, held) {
  v.pos ||= v.group.position.clone();
  const T = v.target;
  // Нова ціль: починаємо (або перезапускаємо) переставляння
  if (!v.hop ? v.pos.distanceToSquared(T) > 1e-4 : !v.hop.to.equals(T)) {
    const flat = Math.hypot(T.x - v.pos.x, T.z - v.pos.z);
    if (flat < 0.05) { v.pos.lerp(T, k); v.hop = null; }
    else if (held) v.hop = { from: v.pos.clone(), to: T.clone(), t: 0, dur: 0.12, h: 0, glide: true };
    else {
      const prev = v.hop ? v.hop.y || 0 : 0;
      v.hop = { from: v.pos.clone(), to: T.clone(), t: 0, dur: Math.min(0.95, 0.42 + flat * 0.06), h: Math.min(1.5, 0.55 + flat * 0.07), y0: prev };
    }
  }
  let y = 0, tilt = 0;
  const hp = v.hop;
  if (hp) {
    hp.t += dt;
    const u = Math.min(1, hp.t / hp.dur);
    if (hp.glide) v.pos.lerpVectors(hp.from, hp.to, easeIO(u));
    else {
      // спершу підйом, далі перенесення, наприкінці — опускання на клітинку
      v.pos.lerpVectors(hp.from, hp.to, easeIO(smooth(0.18, 0.82, u)));
      const up = Math.max(smooth(0, 0.28, u), hp.y0 ? 1 : 0);
      y = hp.h * up * (1 - smooth(0.74, 1, u));
      _camRight.setFromMatrixColumn(camera.matrixWorld, 0);
      const dir = Math.sign((hp.to.x - hp.from.x) * _camRight.x + (hp.to.z - hp.from.z) * _camRight.z);
      tilt = -dir * 0.16 * Math.sin(Math.PI * smooth(0.1, 0.9, u)); // фігурку трохи нахиляє в бік руху
    }
    hp.y = y;
    if (u >= 1) { v.pos.copy(hp.to); v.hop = null; if (!hp.glide) v.land = 0; }
  }
  // Поки фігурку тягнуть мишкою — вона висить над столом
  v.lift = Math.max(0, Math.min(1, (v.lift || 0) + (held ? dt : -dt) * 7));
  const liftY = 0.6 * v.lift * v.lift * (3 - 2 * v.lift);
  // Легкий «стук» при постановці
  let bump = 0;
  if (v.land != null) {
    v.land += dt;
    const w = v.land / 0.22;
    if (w >= 1) v.land = null; else bump = Math.sin(Math.PI * w) * 0.05 * (1 - w);
  }
  const air = Math.max(y, liftY);
  v.group.position.set(v.pos.x, v.pos.y + air + bump, v.pos.z);
  // нахил у бік руху — навколо осі погляду камери
  _camFwd.setFromMatrixColumn(camera.matrixWorld, 2).setY(0).normalize();
  v.body.quaternion.setFromAxisAngle(_camFwd, -tilt);
  // напрям: плоска фігурка дивиться на камеру, 3D — туди, куди йде (а стоячи — теж до камери)
  // напрям: плоска дерев'яна фігурка стоїть нерухомо (лицем на південь), 3D-модель повертається туди, куди йде
  const f = v.fig?.obj;
  if (f && !v.fig.fixed) {
    v.yaw ??= 0;
    if (hp && !hp.glide && Math.abs(hp.to.x - hp.from.x) + Math.abs(hp.to.z - hp.from.z) > 0.05) {
      let d = Math.atan2(hp.to.x - hp.from.x, hp.to.z - hp.from.z) - v.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      v.yaw += d * Math.min(1, dt * 9);
    }
    f.rotation.y = v.yaw;
  } else if (f && stepFall(v, f, dt)) {
    // лежить без тями чи загинула — див. stepFall
  } else if (f) {
    // плоска фігурка: стоїть нерухомо, але коли камера зайшла збоку (> ~52°) — її переставляють на чверть оберту.
    // Перед і зад однакові (ззаду — дзеркально), тож розвертати на 180° ніколи не треба
    v.yaw ??= 0; v.yawTo ??= 0;
    let d = Math.atan2(camera.position.x - v.group.position.x, camera.position.z - v.group.position.z) - v.yawTo;
    d -= Math.PI * Math.round(d / Math.PI); // кут до площини фігурки, в межах ±90°
    if (Math.abs(d) > Math.PI / 4 + 0.12) v.yawTo += Math.sign(d) * Math.PI / 2;
    const left = v.yawTo - v.yaw;
    v.yaw = Math.abs(left) < 0.01 ? v.yawTo : v.yaw + left * Math.min(1, dt * 12);
    f.rotation.y = v.yaw;
    f.position.y = Math.min(0.08, Math.abs(left) * 0.08); // трохи піднімають, поки повертають
  }
  const sh = air > 0.01 || v.shadow?.visible ? hopShadow(v) : null;
  if (sh) {
    sh.visible = air > 0.01 && v.group.visible;
    sh.position.set(v.pos.x, v.pos.y + 0.02, v.pos.z);
    sh.material.opacity = Math.min(0.45, air * 0.5);
    sh.scale.setScalar((v.base.geometry.parameters.radius / 0.42) * (1 - Math.min(0.4, air * 0.25)));
  }
}

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  const time = clock.elapsedTime;
  stepCamera();
  const activeId = state.init.round ? state.init.order[state.init.turn] : null;
  const k = 1 - Math.pow(0.0005, dt);
  views.forEach((v, id) => {
    stepHop(v, dt, k, drag?.id === id && drag.moved);
    const sel = id === selectedId, act = id === activeId;
    v.ring.material.color.copy(sel ? GOLD : act ? CYAN : WHITE);
    v.ring.visible = sel || act; // кільце — лише підсвітка вибраної фігурки чи тієї, що ходить
    v.ring.material.opacity = 1;
    const pulse = act ? 1 + Math.sin(time * 5) * 0.08 : 1;
    v.ring.scale.setScalar(pulse);
    // Вибрана фігурка злегка "підстрибує"
    if (!v.hop && !v.lift) v.body.position.y = sel ? Math.abs(Math.sin(time * 4)) * 0.08 : 0;
    v.fig?.update?.(dt);
  });
  spellFx.update(dt);
  fog.tick(dt);
  marks.update(dt);
  const wx = weatherOf(state);
  weather.set(wx);
  weather.update(dt);
  if (weather.base) backdrop.update(performance.now() / 1000, camera, weather.base, weather.tint, weather.elev, weather.mult);
  puddles.setWeather(wx);
  smoke.update(dt, wx, renderer.domElement.height);
  Object.assign(REV_ENV, wx);
  updateRoofs();
  updateTokenLights(time);
  if (zonesFrameSig() !== zonesSig) renderZones();
  const fs = fogSignature();
  if (fs !== lastFogSig) { lastFogSig = fs; refreshFog(); }
  controls.update();
  renderer.render(scene, camera);
});

/* ================= 📜 Герої (конструктор персонажа) ================= */
var heroes = []; // var: список може малюватися ще до цього рядка (renderRev на старті)
async function reloadHeroes() {
  try { heroes = await sheetsAll(); } catch { heroes = []; }
  renderHeroes();
}
// У «Реверсі» видно лише героїв Реверсу, у класиці — лише звичайних
function renderHeroes() {
  const list = (heroes || []).filter((h) => (h.mode === 'reverse') === isRev());
  $('#hero-empty').classList.toggle('hidden', list.length > 0);
  const client = net.role === 'client';
  $('#hero-list').innerHTML = list.map((h) => {
    let d = null;
    try { d = h.mode === 'reverse' ? null : computeSheet(h); } catch { /* пошкоджений аркуш */ }
    const onMap = !client && state.tokens.some((t) => t.sheetId === h.id);
    return `<li class="hero-card" draggable="true" data-id="${h.id}" title="Перетягни на карту або натисни 🗺️">
      ${h.portrait ? `<img src="${h.portrait}" alt="">` : `<div class="hc-ic">${h.mode === 'reverse' ? '🔄' : d?.C.icon || '🧙'}</div>`}
      <div class="hc-main"><b>${esc(h.name || 'Безіменний герой')}</b><small>${esc(sheetSummary(h))}</small>
        ${d ? `<small>КЗ ${d.ac} · ❤ ${d.hp} · ініц. ${fmtMod(d.init) || '0'}</small>` : ''}</div>
      <div class="hc-actions">
        <button class="hc-open" title="Відкрити аркуш">✏️</button>
        ${h.mode === 'reverse' ? '' : '<button class="hc-up" title="Підвищити рівень">⬆️</button>'}
        <button class="hc-place" title="${client ? 'Надіслати майстру' : onMap ? 'Уже на карті — оновити' : 'Поставити на карту'}">${client ? '📨' : onMap ? '🔄' : '🗺️'}</button>
        <button class="hc-del" title="Видалити">✖</button>
      </div></li>`;
  }).join('');
}

function builderOpts() {
  return {
    save: async (s) => {
      try { await sheetPut(s); } catch { toast('Не вдалося зберегти героя', true); return; }
      syncSheetTokens(s);
      toast(`«${s.name || 'Герой'}» збережено 📜`);
      reloadHeroes();
    },
    place: (s) => placeHero(s),
    // Копія героя в бібліотеку персонажів (без зв'язку з аркушем — окремий запис)
    toLib: async (s) => {
      const { sheetId, sheet, owner, ...t } = sheetToToken(s);
      try { await libPut({ id: uid(), ...structuredClone(t) }); } catch { return toast('Не вдалося зберегти в бібліотеку', true); }
      toast(`«${t.name}» — збережено в бібліотеку 📚`);
      reloadLibrary();
    },
    placeLabel: net.role === 'client' ? '📨 Надіслати майстру' : '🗺️ На карту',
    // Портрет героя малюється в загальній черзі (плашка над картою) і зберігається в аркуш навіть після закриття вікна
    paint: (id, info) => queuePaint({
      label: info.label || 'Портрет', info, icon: '🖼️',
      status: (st) => builderPortrait(id, null, st),
      done: async (url) => {
        const open = builderPortrait(id, url);
        let s = null;
        try { s = (await sheetsAll()).find((x) => x.id === id); } catch { /* немає бази */ }
        if (s) {
          s.portrait = url;
          await sheetPut(s);
          syncSheetTokens(s);
          reloadHeroes();
          if (!open) toast(`🖼️ Портрет «${s.name || 'Герой'}» готовий і збережений`);
        } else if (!open) toast('Портрет готовий, але героя так і не зберегли — він загубився', true);
      },
    }),
    imageFile: imageFileToFigure,
    roll: (f, label, name) => doRoll(f, name || 'Герой', label),
  };
}

// Герой з аркуша → фігурка на карті (у гравця — запит майстру)
function placeHero(s, at) {
  const src = sheetToToken(s);
  if (net.role === 'client') {
    net.send({ t: 'hero', token: src });
    toast('Героя надіслано майстру — він з’явиться на карті 🗺️');
    return;
  }
  if (state.tokens.some((t) => t.sheetId === s.id)) {
    syncSheetTokens(s);
    focusToken(state.tokens.find((t) => t.sheetId === s.id).id);
    toast('Герой уже на карті — дані оновлено');
    return;
  }
  placeToken(src, at);
  showTab('chars');
  renderHeroes();
}

// Перетягування з бібліотеки та зі списку героїв прямо на карту
document.addEventListener('dragstart', (e) => {
  const lib = e.target.closest?.('.lib-card'), hero = e.target.closest?.('.hero-card');
  if (!lib && !hero) return;
  e.dataTransfer.setData('text/kz-drop', JSON.stringify(lib ? { lib: lib.dataset.id } : { hero: hero.dataset.id }));
  e.dataTransfer.effectAllowed = 'copy';
});
stage.addEventListener('dragover', (e) => {
  if (!e.dataTransfer.types.includes('text/kz-drop')) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
});
stage.addEventListener('drop', async (e) => {
  const raw = e.dataTransfer.getData('text/kz-drop');
  if (!raw) return;
  e.preventDefault();
  let d; try { d = JSON.parse(raw); } catch { return; }
  const c = cellAt(e);
  if (d.lib) {
    if (net.role === 'client') return toast('Ставити фігурки з бібліотеки може майстер');
    const it = library.find((x) => x.id === d.lib);
    if (it) placeToken(it, c);
  } else if (d.hero) {
    const h = heroes.find((x) => x.id === d.hero);
    if (h) placeHero(h, c);
  }
});

// Зміни в аркуші (рівень, хіти, ім'я, портрет) переносимо на його фігурки
function syncSheetTokens(s) {
  if (net.role === 'client') return;
  const src = sheetToToken(s);
  let n = 0;
  for (const t of state.tokens.filter((o) => o.sheetId === s.id)) {
    const full = t.hp >= t.maxHp;
    Object.assign(t, { name: src.name, color: src.color, size: src.size, initBonus: src.initBonus, maxHp: src.maxHp, img: src.img, desc: src.desc, sheet: src.sheet });
    for (const k of ['spells', 'spellDC', 'spellAtk', 'castMod', 'charLevel', 'slotsMax', 'pact', 'spellSrc', 'dexMod', 'intMod']) t[k] = src[k] ?? null;
    t.hp = full ? src.maxHp : Math.min(t.hp, src.maxHp);
    upsertTokenView(t);
    n++;
  }
  if (n) { renderInit(); save(); }
}

// Майстер отримує героя від гравця
function receiveHero(peerId, name, tok) {
  if (!tok || typeof tok !== 'object') return;
  const src = {
    name: String(tok.name || name).slice(0, 40), kind: 'hero',
    icon: ICONS.some((i) => i.id === tok.icon) ? tok.icon : 'warrior',
    color: /^#[0-9a-f]{6}$/i.test(tok.color) ? tok.color : '#3d7bd9',
    size: tok.size === 'small' ? 'small' : 'medium',
    maxHp: clamp(parseInt(tok.maxHp, 10) || 1, 1, 999), initBonus: clamp(parseInt(tok.initBonus, 10) || 0, -10, 30),
    desc: String(tok.desc || '').slice(0, 400),
    img: typeof tok.img === 'string' && tok.img.startsWith('data:image/') && tok.img.length < 2_000_000 ? tok.img : null,
    sheetId: String(tok.sheetId || '').slice(0, 20) || null, owner: name, sheet: cleanSheet(tok.sheet),
    spells: Array.isArray(tok.spells) ? tok.spells.filter((id) => SPELL[id]).slice(0, 60) : null,
    spellDC: tok.spellDC != null ? clamp(tok.spellDC | 0, 1, 40) : null, spellAtk: tok.spellAtk != null ? clamp(tok.spellAtk | 0, -5, 25) : null,
    castMod: tok.castMod != null ? clamp(tok.castMod | 0, -5, 15) : null, charLevel: clamp(tok.charLevel | 0, 1, 20),
    dexMod: clamp(tok.dexMod | 0, -5, 10), intMod: clamp(tok.intMod | 0, -5, 10), rv: tok.rv ? sanitizeRv(tok.rv) : null,
    speed: clamp(parseInt(tok.speed, 10) || 30, 0, 120), dv: [0, 60, 90, 120].includes(+tok.dv) ? +tok.dv : 0, conMod: clamp(tok.conMod | 0, -5, 10), conSave: clamp(tok.conSave | 0, -5, 20),
    hd: Array.isArray(tok.hd) ? tok.hd.slice(0, 4).filter((x) => Array.isArray(x)).map(([n, d]) => [clamp(n | 0, 1, 20), [6, 8, 10, 12].includes(+d) ? +d : 8]) : null,
    slotsMax: Array.isArray(tok.slotsMax) ? tok.slotsMax.slice(0, 9).map((v) => clamp(v | 0, 0, 9)) : null,
    pact: tok.pact ? { count: clamp(tok.pact.count | 0, 0, 4), level: clamp(tok.pact.level | 0, 1, 5) } : null,
    spellSrc: tok.spellSrc && typeof tok.spellSrc === 'object' ? Object.fromEntries(Object.entries(tok.spellSrc).filter(([id, v]) => SPELL[id] && Array.isArray(v)).slice(0, 60)
      .map(([id, v]) => [id, [clamp(v[0] | 0, 1, 40), clamp(v[1] | 0, -5, 25), clamp(v[2] | 0, -5, 15)]])) : null,
  };
  const old = src.sheetId && state.tokens.find((t) => t.sheetId === src.sheetId && t.owner === name);
  if (old) {
    const full = old.hp >= old.maxHp;
    Object.assign(old, { ...src, hp: full ? src.maxHp : Math.min(old.hp, src.maxHp) });
    upsertTokenView(old);
    log(`📜 ${esc(name)} оновив героя «${esc(src.name)}»`, 'info');
  } else {
    placeToken(src, 'spawn');
    toast(`${name} додав героя «${src.name}»`);
  }
  renderTokenList();
  save();
}

$('#guide-btn').addEventListener('click', () => openGuide());
$('#hero-new').addEventListener('click', () => openBuilder(null, { ...builderOpts(), reverse: isRev() }));
$('#hero-list').addEventListener('click', async (e) => {
  const li = e.target.closest('.hero-card');
  if (!li) return;
  const h = heroes.find((x) => x.id === li.dataset.id);
  if (!h) return;
  if (e.target.closest('.hc-del')) {
    if (!confirm(`Видалити героя «${h.name || 'Безіменний'}»? Це не можна скасувати (якщо не зробиш експорт).`)) return;
    await sheetDelete(h.id);
    return reloadHeroes();
  }
  if (e.target.closest('.hc-place')) return placeHero(h);
  if (e.target.closest('.hc-up')) {
    if (h.level >= 20) return toast('Це вже 20 рівень — вершина 🏆');
    openBuilder(h, builderOpts());
    document.querySelector('#cb-modal [data-act="levelup"]')?.click();
    return;
  }
  openBuilder(h, builderOpts());
});
$('#hero-export').addEventListener('click', () => {
  if (!heroes.length) return toast('Ще немає героїв для експорту');
  store.exportFile({ kind: 'kuznya-heroes', version: 1, heroes }, 'kuznya-geroi.json');
});
$('#hero-import').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const data = await store.importFile(f);
    const list = data?.kind === 'kuznya-heroes' ? data.heroes : data?.classId ? [data] : null;
    if (!Array.isArray(list)) throw new Error();
    for (const h of list) if (h?.id && h.classId) await sheetPut(h);
    toast(`Імпортовано героїв: ${list.length}`);
    reloadHeroes();
  } catch {
    toast('Це не схоже на файл героїв «Кузні Світів»', true);
  }
});
$('#hero-credit').textContent = SRD_CREDIT;
reloadHeroes();

/* ================= ✨ Магія на карті ================= */
// t.spells — підготовлені заклинання героя (з аркуша), t.slotsMax/t.pact — комірки, t.slotsUsed — витрачені.
// state.zones — тривалі ділянки заклинань (туман, павутина, духи-охоронці…), видимі всім.
const spellFx = new SpellFX(scene);
spellFx.groundY = (x, z) => boardH(x, z);
const spellPanel = document.createElement('div');
spellPanel.id = 'spell-panel';
spellPanel.className = 'hidden';
stage.appendChild(spellPanel);
let spellTokenId = null;
let spellQuery = '';
let spellShowAll = false;
let spellOpenId = null;
let casting = null; // { tokenId, spell, slot }
const FTU = 1 / 5;

const rangeFt = (r) => (/на себе/.test(r) ? 0 : /дотик/.test(r) ? 5 : /миля/.test(r) ? 5280 : parseInt(r, 10) || 60);
const slotState = (t) => {
  const out = (t.slotsMax || []).map((max, i) => ({ level: i + 1, max, used: t.slotsUsed?.[i] || 0 }));
  if (t.pact) { const i = out.length; out.push({ level: t.pact.level, max: t.pact.count, used: t.slotsUsed?.[i] || 0, pact: true }); }
  return out;
};
// Чаклунські показники для конкретного заклинання (у мультикласу кожен клас має свою характеристику)
const spellStats = (t, id) => {
  const o = t.spellSrc?.[id];
  return { dc: o?.[0] ?? t.spellDC ?? 13, atk: o?.[1] ?? t.spellAtk ?? 5, mod: o?.[2] ?? t.castMod ?? 3 };
};
const hasSlots = (t) => !!(t.pact || t.slotsMax?.length);

function openSpellPanel(id) {
  const t = getToken(id);
  if (!t) return;
  if (!canMove(t)) return toast('Чаклувати може лише власник фігурки або майстер');
  spellTokenId = id;
  spellOpenId = null;
  spellShowAll = !t.spells?.length;
  selectToken(id);
  renderSpellPanel();
}
function closeSpellPanel() {
  spellTokenId = null;
  cancelCasting();
  spellPanel.classList.add('hidden');
}

function renderSpellPanel() {
  const t = spellTokenId && getToken(spellTokenId);
  if (!t) { spellPanel.classList.add('hidden'); return; }
  const host = net.role !== 'client';
  const q = spellQuery.toLowerCase();
  const pool = (spellShowAll ? SPELLS : (t.spells || []).map((sid) => SPELL[sid]).filter(Boolean)).filter((x) => !q || x.name.toLowerCase().includes(q) || tr(x.name).toLowerCase().includes(q));
  const byLv = {};
  for (const x of pool) (byLv[x.level] ||= []).push(x);
  const slots = slotState(t);
  const myZones = (state.zones || []).filter((z) => z.casterId === t.id);
  const keepScroll = [spellPanel.scrollTop, spellPanel.querySelector('.sp-list')?.scrollTop || 0];
  spellPanel.innerHTML = `
    <div class="sp-head"><b>✨ ${esc(t.name)}</b><button class="sp-close" title="Закрити (Esc)">✖</button></div>
    <div class="sp-stats">
      ${host && !t.sheetId ? `<label>СЛ <input type="number" class="sp-dc" value="${t.spellDC ?? 13}"></label><label>Атака <input type="number" class="sp-atk" value="${t.spellAtk ?? 5}"></label>`
        : `<span>СЛ <b>${t.spellDC ?? 13}</b></span><span>Атака <b>${fmtMod(t.spellAtk ?? 5) || '+0'}</b></span>`}
      ${t.conc ? `<span class="sp-conc" title="Концентрація">🔁 ${esc(t.conc)} <button class="sp-drop" title="Перервати концентрацію">✖</button></span>` : ''}
    </div>
    ${isRev() ? `<div class="sp-slots sp-rev">${revBadge(t)}<button class="sp-rest" title="Відпочинок: усе повне">🌙</button></div>` : hasSlots(t) ? `<div class="sp-slots">${slots.map((s, i) => `<span title="${s.pact ? 'Комірки договору' : `Комірки ${s.level} рівня`}"><small>${s.level}</small>${Array.from({ length: s.max }, (_, j) => `<i class="${j < s.used ? 'used' : ''}" data-slot="${i}" data-j="${j}"></i>`).join('')}</span>`).join('')}
      <button class="sp-rest" title="Довгий відпочинок: відновити всі комірки">🌙</button></div>` : ''}
    <div class="sp-tools"><input class="sp-q" placeholder="Пошук заклинання" value="${esc(spellQuery)}">
      ${host || !t.spells?.length ? `<label class="check"><input type="checkbox" class="sp-all" ${spellShowAll ? 'checked' : ''}> усі</label>` : ''}</div>
    <div class="sp-list">${Object.keys(byLv).sort((a, b) => a - b).map((lv) => `<div class="sp-lv">${+lv ? `${lv} рівень` : 'Замовляння'}</div>${byLv[lv].map((x) => {
      const f = x.fx || {};
      const open = spellOpenId === x.id;
      const avail = slots.filter((s) => s.level >= x.level && (s.pact || true));
      const tag = f.dmg ? `<em style="color:#${(DMG_TYPES[f.type]?.color ?? 0xffffff).toString(16).padStart(6, '0')}">${f.dmg.replace(/d/g, 'к')}</em>` : f.heal ? '<em style="color:#5dff8a">лікує</em>' : '';
      return `<div class="sp-row ${open ? 'open' : ''}" data-id="${x.id}"><div class="sp-name">${esc(x.name)}${x.conc ? ' 🔁' : ''} ${tag}</div>
        ${open ? `<div class="sp-desc">${esc(x.desc)}<br><small>${esc(x.time)} · ${esc(x.range)} · ${esc(x.duration)}${t.spellSrc?.[x.id] ? ` · СЛ ${t.spellSrc[x.id][0]} · атака ${fmtMod(t.spellSrc[x.id][1]) || '+0'}` : ''}</small></div>
          <div class="sp-cast">${isRev() ? (() => { const c0 = spellCost(x, x.level); const lv = x.level ? Array.from({ length: 10 - x.level }, (_, k) => x.level + k) : [0];
            return `${x.level ? `<select class="sp-slot">${lv.map((l) => `<option value="${l}">${l} рів. — ${spellCost(x, l).mana} мани</option>`).join('')}</select>` : '<small>без мани</small>'}<small class="sp-odc">${c0.or ? `${c0.or} ОР` : `${c0.od} ОД`}</small>`; })()
            : x.level && avail.length > 0 ? `<select class="sp-slot">${avail.map((s) => `<option value="${s.pact ? 'p' : ''}${s.level}">${s.pact ? 'договір' : 'комірка'} ${s.level} рів.</option>`).join('')}</select>` : ''}
          <button class="primary sp-go">🎯 ${f.shape === 'self' ? 'Створити' : 'Навести на карті'}</button></div>` : ''}</div>`;
    }).join('')}`).join('') || '<p class="note">Немає заклинань. Обери їх в аркуші героя (вкладка 📜 Герої) або постав галочку «усі».</p>'}</div>
    ${myZones.length ? `<div class="sp-zones">${myZones.map((z) => `<span>${esc(z.name)} <button data-zone="${z.id}" title="Прибрати ефект">✖</button></span>`).join('')}</div>` : ''}`;
  spellPanel.classList.remove('hidden');
  spellPanel.scrollTop = keepScroll[0];
  const spl = spellPanel.querySelector('.sp-list');
  if (spl) spl.scrollTop = keepScroll[1];
}

spellPanel.addEventListener('click', (e) => {
  const t = getToken(spellTokenId);
  if (!t) return;
  if (e.target.closest('.sp-close')) return closeSpellPanel();
  const slot = e.target.closest('[data-slot]');
  if (slot) {
    const i = +slot.dataset.slot, j = +slot.dataset.j;
    const used = [...(t.slotsUsed || [])];
    used[i] = (used[i] || 0) > j ? j : j + 1;
    return requestTokenPatch(t, { slotsUsed: used });
  }
  if (e.target.closest('.sp-rest')) return requestTokenPatch(t, isRev() ? { rest: 1, conc: null } : { slotsUsed: [], conc: null }, true);
  if (e.target.closest('.sp-drop')) return requestTokenPatch(t, { conc: null }, true);
  const zb = e.target.closest('[data-zone]');
  if (zb) return removeZone(zb.dataset.zone);
  if (e.target.closest('.sp-go')) {
    const row = e.target.closest('.sp-row');
    const sp = SPELL[row.dataset.id];
    const v = row.querySelector('.sp-slot')?.value || String(sp.level);
    return startCasting(t, sp, parseInt(v.replace('p', ''), 10) || sp.level, v.startsWith('p'));
  }
  const row = e.target.closest('.sp-row');
  if (row && !e.target.closest('select')) { spellOpenId = spellOpenId === row.dataset.id ? null : row.dataset.id; renderSpellPanel(); }
});
spellPanel.addEventListener('input', (e) => {
  if (e.target.classList.contains('sp-q')) {
    spellQuery = e.target.value;
    const pos = e.target.selectionStart;
    renderSpellPanel();
    const el = spellPanel.querySelector('.sp-q');
    el.focus(); el.setSelectionRange(pos, pos);
  }
});
spellPanel.addEventListener('change', (e) => {
  const t = getToken(spellTokenId);
  if (!t) return;
  if (e.target.classList.contains('sp-all')) { spellShowAll = e.target.checked; renderSpellPanel(); }
  if (e.target.classList.contains('sp-dc')) { t.spellDC = parseInt(e.target.value, 10) || 13; save(); }
  if (e.target.classList.contains('sp-atk')) { t.spellAtk = parseInt(e.target.value, 10) || 0; save(); }
});
spellPanel.addEventListener('keydown', (e) => e.stopPropagation());
spellPanel.addEventListener('pointerdown', (e) => e.stopPropagation());

// Зміни фігурки від гравця йдуть через майстра
// Висота польоту фігурки (фт)
function setAlt(t, ft) {
  if (net.role === 'client' && !canMove(t)) return;
  ft = clamp(Math.round(ft / 5) * 5, 0, 500);
  if (net.role === 'client') return net.send({ t: 'tpatch', id: t.id, patch: { alt: ft } });
  applyTokenPatch(t, { alt: ft });
}
function requestTokenPatch(t, patch, dropZones = false) {
  if (net.role === 'client') { net.send({ t: 'tpatch', id: t.id, patch, dropZones }); return; }
  applyTokenPatch(t, patch, dropZones);
}
function applyTokenPatch(t, patch, dropZones) {
  if ('slotsUsed' in patch) t.slotsUsed = Array.isArray(patch.slotsUsed) ? patch.slotsUsed.map((v) => clamp(v | 0, 0, 9)) : [];
  if ('conc' in patch) t.conc = patch.conc ? String(patch.conc).slice(0, 60) : null;
  if ('alt' in patch) {
    const before = +t.alt || 0;
    t.alt = clamp(Math.round((+patch.alt || 0) / 5) * 5, 0, 500);
    if (t.alt !== before) { log(`🪽 ${esc(t.name)} ${t.alt ? `${t.alt > before ? 'злітає' : 'знижується'} на висоту ${t.alt} фт` : 'приземляється'}`, 'info'); upsertTokenView(t); }
  }
  if ('light' in patch) {
    t.light = !!patch.light;
    log(`${t.light ? '🔥' : '💨'} ${esc(t.name)} ${t.light ? 'запалює факел (яскраве світло 20 фт і тьмяне ще 20 фт)' : 'гасить факел'}`, 'info');
  }
  if ('roof' in patch) {
    if (patch.roof && !t.roof) {
      const r = nearRoof(t);
      if (r) {
        t.x = r.x; t.y = r.y; t.roof = true;
        const ft = Math.max(5, Math.round(r.m.userData.box.top) * 5);
        log(`🪜 ${esc(t.name)} вилазить на дах (≈${ft} фт)${isRev() ? '' : ' — гладка стіна: перевірка Сили (Атлетика)'}`, 'info');
        upsertTokenView(t);
      }
    } else if (!patch.roof && t.roof) {
      t.roof = false;
      log(`🪜 ${esc(t.name)} обережно злазить з даху`, 'info');
      upsertTokenView(t);
    }
  }
  if ('rv' in patch) {
    const states0 = new Set((t.rv?.states || []).filter((s) => s.active).map((s) => s.id));
    t.rv = sanitizeRv(patch.rv);
    // Новий чи знову ввімкнений стан гравця з тимчасовими хітами
    for (const s of t.rv.states) if (s.active && s.thp && !states0.has(s.id)) grantTemp(t, s.thp);
    if (t.rv.stats) t.ac = revAC(t);
    saveRvToSheet(t);
  }
  if (patch.deathSave) deathSave(t);
  if (patch.train && isRev()) { const g = revTrain(t); refreshLabel(t); log(`🏋️ ${esc(t.name)} тренується: +${g} до найбільших хітів (${t.maxHp})`, 'info'); }
  if ('manaMax' in patch && isRev()) {
    const base = revMax({ ...t, rb: { ...(t.rb || {}), mana: 0 } }).mana;
    t.rb = { ...(t.rb || {}), mana: clamp(Math.round(+patch.manaMax || 0), 0, 99999) - base };
    t.mana = Math.min(+t.mana || 0, revMax(t).mana);
  }
  if ('maxHp' in patch || 'hp' in patch) {
    if ('maxHp' in patch) t.maxHp = clamp(Math.round(+patch.maxHp || 0), 0, 99999);
    if ('hp' in patch) t.hp = clamp(Math.round(+patch.hp || 0), -999, 99999);
    refreshLabel(t);
  }
  for (const k of ['od', 'or', 'mana']) if (k in patch) t[k] = Math.round(clamp(+patch[k] || 0, 0, revMax(t)[k]) * 10) / 10;
  if (patch.rvLog) log(`🔄 ${esc(t.name)}: ${esc(String(patch.rvLog).slice(0, 200))}`, 'info');
  renderRvPanel();
  if ('rest' in patch && isRev()) revRest(t);
  renderInit();
  if (dropZones) state.zones = (state.zones || []).filter((z) => z.casterId !== t.id || !z.conc);
  renderSpellPanel();
  renderZones();
  renderTokenList();
  save();
}

/* ----- Наведення ----- */
function startCasting(t, spell, slot, pact = false) {
  const f = spell.fx || { shape: 'target' };
  if (f.shape === 'self') return sendCast({ tokenId: t.id, spellId: spell.id, slot, pact, targetId: t.id });
  casting = { tokenId: t.id, spell, slot, pact };
  renderer.domElement.style.cursor = 'crosshair';
  $('#hint').dataset.old ??= $('#hint').textContent;
  $('#hint').textContent = `✨ ${spell.name}: ${['ray', 'touch', 'target'].includes(f.shape) ? 'клікни по цілі' : 'наведи й клікни'} · Esc — скасувати`;
}
function cancelCasting() {
  if (casting) setTimeout(() => coach?.on('cancel'));
  casting = null;
  spellFx.hidePreview();
  renderer.domElement.style.cursor = '';
  if ($('#hint').dataset.old != null) { $('#hint').textContent = $('#hint').dataset.old; delete $('#hint').dataset.old; }
}

// Фігура заклинання з поточного положення миші
function castShape(e) {
  const t = getToken(casting.tokenId);
  const f = casting.spell.fx || { shape: 'target' };
  setRay(e);
  const p = new THREE.Vector3();
  if (!rayGround(p)) return null;
  const o = tokenWorld(t);
  const targetId = ['ray', 'touch', 'target'].includes(f.shape) ? pickToken(raycaster) : null;
  const tg = targetId ? tokenWorld(getToken(targetId)) : p;
  const snap = (v) => Math.round(v * 2) / 2;
  const sh = { shape: f.shape, size: f.size || 5, w: f.w, self: f.self, type: f.type, ox: o.x, oz: o.z, dir: Math.atan2(tg.z - o.z, tg.x - o.x), x: snap(tg.x), z: snap(tg.z), targetId };
  if (f.shape === 'aura') { sh.x = o.x; sh.z = o.z; }
  if (['ray', 'touch', 'target', 'point'].includes(f.shape)) { sh.x = tg.x; sh.z = tg.z; }
  // Вільна стіна (вогняна стіна, бар'єр лез): лінія починається там, де клікнули вперше — спрощено: від заклинателя
  const reach = ['cone', 'line', 'aura'].includes(f.shape) || (f.shape === 'cube' && f.self) ? 0 : Math.hypot(sh.x - o.x, sh.z - o.z) / FTU;
  sh.ok = reach <= rangeFt(casting.spell.range) + occ(t) * 2.5 + 2.5;
  return sh;
}

function previewCasting(e) {
  const sh = castShape(e);
  if (!sh) return;
  const f = casting.spell.fx || {};
  if (['ray', 'touch', 'target', 'point'].includes(f.shape)) spellFx.showPreview({ ...sh, shape: 'sphere', size: 3 }, sh.ok);
  else spellFx.showPreview(sh, sh.ok);
}

function clickCasting(e) {
  const sh = castShape(e);
  if (!sh) return;
  if (!sh.ok && net.role === 'client') return toast(`Задалеко: дальність ${casting.spell.range}`, true);
  if (!sh.ok) toast(`Поза дальністю (${casting.spell.range}) — майстрові можна`, false);
  const req = { tokenId: casting.tokenId, spellId: casting.spell.id, slot: casting.slot, pact: casting.pact, x: sh.x, z: sh.z, ox: sh.ox, oz: sh.oz, dir: sh.dir, targetId: sh.targetId };
  const ask = MANIFEST[casting.spell.id]?.ask;
  if (ask) {
    const what = prompt(tr(ask), '');
    if (what == null) return cancelCasting();
    req.what = what.trim().slice(0, 60);
  }
  cancelCasting();
  sendCast(req);
}

function sendCast(req) {
  if (net.role === 'client') net.send({ t: 'cast', req });
  else performCast(req, null);
}

/* ----- Виконання (у майстра) ----- */
const applyPending = new Map();
function addDice(base, extra) {
  if (!extra) return base;
  return base ? `${base}+${extra}` : extra;
}
function scaleUp(up, times) {
  if (!up || times <= 0) return '';
  const m = /^(\d+)d(\d+)$/.exec(up);
  return m ? `${m[1] * times}d${m[2]}` : String((parseInt(up, 10) || 0) * times);
}
function tokensInShape(sh, level, excludeId) {
  return state.tokens.filter((o) => (o.level ?? 0) === level && o.id !== excludeId && (() => {
    const s = occ(o);
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (inShape(sh, o.x + i + 0.5 - map.width / 2, o.y + j + 0.5 - map.height / 2)) return true;
    return false;
  })());
}

function performCast(req, fromName) {
  const t = getToken(req.tokenId);
  const sp = SPELL[req.spellId];
  if (!t || !sp) return;
  if (fromName != null && !(state.netFreeMove || t.owner === fromName)) return;
  const f = sp.fx || { shape: 'target', type: 'arcane' };
  const level = t.level ?? 0;
  const slot = Math.max(sp.level, Math.min(9, req.slot | 0 || sp.level));
  const up = slot - sp.level;
  const L = t.charLevel || 1;

  // Комірка заклинання
  let slotNote = '';
  if (isRev()) {
    // Реверс: мана за рівень і ОД (або ОР для реакції)
    const c = spellCost(sp, slot);
    revEnsure(t);
    const short = [c.mana > t.mana && 'мани', c.od > t.od && 'ОД', c.or > t.or && 'ОР'].filter(Boolean);
    if (short.length) slotNote = ` ⚠️ не вистачає ${short.join(', ')}`;
    t.mana = Math.max(0, t.mana - c.mana); t.od = Math.max(0, t.od - c.od); t.or = Math.max(0, t.or - c.or);
    slotNote += ` <small>(−${c.mana ? `${c.mana} мани, ` : ''}${c.or ? `${c.or} ОР` : `${c.od} ОД`})</small>`;
  } else if (sp.level > 0 && hasSlots(t)) {
    const st = slotState(t);
    const usePact = t.pact && (req.pact || !t.slotsMax?.length);
    const idx = usePact ? (t.slotsMax?.length || 0) : slot - 1;
    const s = st[idx];
    if (!s || s.used >= s.max) slotNote = ' ⚠️ без вільної комірки';
    else { const used = [...(t.slotsUsed || [])]; used[idx] = (used[idx] || 0) + 1; t.slotsUsed = used; }
  }
  // Концентрація: нове заклинання з концентрацією скасовує попереднє
  if (sp.conc) {
    if (t.conc && t.conc !== sp.name) log(`🔁 ${esc(t.name)} втрачає концентрацію на «${esc(t.conc)}»`, 'info');
    state.zones = (state.zones || []).filter((z) => !(z.casterId === t.id && z.conc));
    endConcSummons(t.id);
    t.conc = sp.name;
  }

  // Фігура й цілі
  const sh = { shape: f.shape, size: f.size || 5, w: f.w, self: f.self, type: f.type, x: +req.x || 0, z: +req.z || 0, ox: +req.ox || 0, oz: +req.oz || 0, dir: +req.dir || 0 };
  const area = ['sphere', 'cyl', 'cube', 'cone', 'line', 'aura'].includes(f.shape);
  let targets;
  if (area) targets = tokensInShape(sh, level, ['cone', 'line'].includes(f.shape) || (f.shape === 'cube' && f.self) || (f.shape === 'aura' && f.dmg) ? t.id : null);
  else if (f.shape === 'self') targets = [t];
  else targets = [getToken(req.targetId)].filter(Boolean);
  figAct(t, 'cast', targets.find((o) => o.id !== t.id));

  // Кидки
  const ss = spellStats(t, sp.id);
  const mod = ss.mod;
  const mul = sp.level === 0 && f.dmg && !f.beams ? 1 + [5, 11, 17].filter((l) => L >= l).length : 1;
  const nShots = Math.max(1, (f.n || 1) + (f.upN || 0) * up + (f.beams ? [5, 11, 17].filter((l) => L >= l).length : 0));
  const scaleBase = (b) => b.replace(/(\d+)d(\d+)/, (m0, n, sd) => `${n * mul}d${sd}`).replace('mod', String(mod)).replace('+-', '-');
  const parts = [];
  let amount = 0, heal = 0;
  const atkRolls = [];
  if (f.dmg) {
    const formula = addDice(scaleBase(f.dmg), scaleUp(f.up, up));
    for (let i = 0; i < nShots; i++) {
      let hitTxt = '';
      if (f.atk) {
        const a = rollFormula(`1d20${ss.atk >= 0 ? '+' : ''}${ss.atk}`);
        hitTxt = `атака <b>${a.total}</b>${a.nat === 20 ? ' 🎉крит' : a.nat === 1 ? ' 💀' : ''} → `;
        atkRolls.push(a);
      }
      const crit = f.atk && atkRolls.at(-1)?.nat === 20;
      const d = rollFormula(crit ? formula.replace(/(\d+)d(\d+)/g, (m0, n, sd) => `${n * 2}d${sd}`) : formula);
      amount += d.total;
      parts.push(`${hitTxt}<b>${d.total}</b> <span class="det">${esc(d.formula)}: ${describeRoll(d)}</span>`);
    }
  }
  if (f.heal) {
    const formula = addDice(scaleBase(f.heal), scaleUp(f.up, up));
    const d = rollFormula(formula);
    heal = d.total;
    parts.push(`лікує <b>${heal}</b> <span class="det">${esc(formula)}: ${describeRoll(d)}</span>`);
  }
  const typeName = DMG_TYPES[f.type]?.name || '';
  const saveTxt = f.save ? ` · РК ${AB[f.save].name} СЛ ${ss.dc}${f.half ? ' (успіх — половина)' : ''}` : '';
  const who = targets.length ? ` · цілі: ${targets.map((o) => esc(o.name)).join(', ')}` : area ? ' · нікого не зачепило' : '';
  log(`✨ ${esc(t.name)}: <b>${esc(sp.name)}</b>${sp.level ? ` (${slot} рів.)` : ''}${slotNote}${parts.length ? ` → ${parts.join(' · ')}${f.dmg && typeName ? ` ${typeName}` : ''}` : ''}${saveTxt}${who}`, '');

  // Кнопки для майстра: застосувати шкоду / лікування (з підказками для новачка — застосовуємо самі)
  if (coach && f.dmg && targets.length) coachDamage(targets, amount, f, ss.dc);
  else if ((f.dmg || f.heal) && targets.length) {
    const key = uid();
    applyPending.set(key, { ids: targets.map((o) => o.id), amount, heal, half: !!f.half });
    const li = document.createElement('li');
    li.className = 'apply-row';
    li.innerHTML = `${targets.map((o) => `<div data-key="${key}" data-id="${o.id}"><span>${esc(o.name)}</span>
      ${f.dmg ? `<button data-amt="${-amount}">−${amount}</button>${f.half ? `<button data-amt="${-Math.floor(amount / 2)}">−${Math.floor(amount / 2)}</button>` : ''}<button data-amt="0">0</button>` : ''}
      ${f.heal ? `<button data-amt="${heal}">+${heal}</button>` : ''}</div>`).join('')}`;
    $('#dice-log').prepend(li);
  }

  // Тривала ділянка
  if (f.zone) {
    const z = { id: uid(), spellId: sp.id, name: sp.name, type: f.type, shape: f.shape, size: f.size || 5, w: f.w, self: f.self, x: sh.x, z: sh.z, ox: sh.ox, oz: sh.oz, dir: sh.dir, level, casterId: t.id, conc: sp.conc };
    if (f.shape === 'aura') { z.x = sh.ox; z.z = sh.oz; }
    (state.zones ||= []).push(z);
  }

  manifest(sp, t, req, sh, targets, slot);

  // Ефект для всіх
  const fx = { ...sh, level, n: nShots, targets: (f.shape === 'self' ? [t] : targets.length ? targets : []).map((o) => { const w = tokenWorld(o); return { x: w.x, z: w.z }; }) };
  if (!fx.targets.length && !area) fx.targets = [{ x: sh.x, z: sh.z }];
  playFx(fx);
  sendFx(fx, t.id);
  renderZones();
  renderSpellPanel();
  renderTokenList();
  save();
  coach?.on('cast');
}

// Зміна хітів зі столу: шкода (з урахуванням тимчасових хітів і падіння) чи лікування — з рядком у журналі.
// Шкода тому, хто тримає концентрацію, — одразу рятівний кидок Статури (СК 10 або половина шкоди, до 30)
function changeHp(t, delta, note = '') {
  delta = Math.round(delta);
  if (!delta) return;
  if (delta < 0) hurt(t, -delta);
  else t.hp = Math.min(+t.maxHp || t.hp + delta, (+t.hp || 0) + delta);
  log(`${delta < 0 ? '💥' : '💚'} ${esc(t.name)}: ${delta < 0 ? `−${-delta}` : `+${delta}`} ${tr('хітів')}${note ? ` ${esc(note)}` : ''} (${t.hp}/${t.maxHp})${t.hp === 0 ? ` — ${tr('падає!')}` : ''}`, delta < 0 && t.hp === 0 ? 'fail' : 'info');
  if (delta < 0 && t.conc) {
    const dc = Math.min(30, Math.max(10, Math.floor(-delta / 2)));
    if (t.hp <= 0) applyTokenPatch(t, { conc: null }, true);
    else if (t.conSave != null) {
      const r = rollFormula(`1d20${fmtMod(t.conSave)}`), ok = r.total >= dc;
      log(`🔁 ${esc(t.name)}: ${tr('концентрація')} «${esc(t.conc)}» — ${tr('Статура')} ${describeRoll(r)} = <b>${r.total}</b> ${tr('проти СК')} ${dc}: ${ok ? tr('утримує') : tr('втрачає')}`, ok ? 'info' : 'fail');
      if (!ok) applyTokenPatch(t, { conc: null }, true);
    } else log(`🔁 ${esc(t.name)}: ${tr('кидок Статури на концентрацію')} «${esc(t.conc)}», ${tr('СК')} ${dc}`, 'info');
  }
  refreshLabel(t);
}
// Поле хітів: «23» — стільки й буде; «-23», «+7», «-2d6+3», «+1d8» — шкода чи лікування (формулу кидає майстер)
function hpInput(t, raw) {
  const v = String(raw).trim().replace(/[−–]/g, '-').replace(/\s+/g, '').replace(/к/gi, 'd');
  const m = v.match(/^([+-])(.+)$/);
  if (!m) { const n = parseInt(v, 10); if (Number.isFinite(n)) t.hp = clamp(n, -999, 99999); refreshLabel(t); return; }
  let amt;
  if (/^\d+$/.test(m[2])) amt = +m[2];
  else { try { const r = rollFormula(m[2]); amt = r.total; } catch (e) { return toast(e.message, true); } }
  changeHp(t, m[1] === '-' ? -amt : amt, /d/i.test(m[2]) ? `(${m[2]})` : '');
}

// ⏳ / ⛺ Відпочинок героїв (правила 2024): короткий — кубики хітів і комірки договору, довгий — усе
const hdTotal = (t) => (t.hd || []).reduce((a, [n]) => a + n, 0);
const hdLeft = (t) => Math.max(0, hdTotal(t) - (t.hdUsed || 0));
const hdDie = (t) => Math.max(...(t.hd || [[1, 8]]).map(([, d]) => d));
function hdRow(t) {
  return `<span class="hd-row" data-id="${t.id}"><b>${esc(t.name)}</b> ${t.hp}/${t.maxHp} · ${tr('кубиків хітів')}: ${hdLeft(t)}/${hdTotal(t)} ${hdLeft(t) && t.hp < t.maxHp ? `<button data-hd="1">🎲 ${tr('Кинути')} 1d${hdDie(t)}${fmtMod(t.conMod || 0)}</button>` : ''}</span>`;
}
$('#rest-short').addEventListener('click', () => {
  const hs = state.tokens.filter(isHero);
  if (!hs.length) return toast(tr('На карті немає героїв'), true);
  log(`⏳ ${tr('Короткий відпочинок (1 година)')}`, 'info');
  for (const t of hs) {
    if (t.pact) { const used = [...(t.slotsUsed || [])]; used[(t.slotsMax || []).length] = 0; t.slotsUsed = used; }
    if (t.hd?.length) logLocal(hdRow(t), 'info');
    else logLocal(`<b>${esc(t.name)}</b>: ${tr('кубиків хітів немає в даних — додай героя з аркуша персонажа')}`, 'info');
  }
  renderSpellPanel();
  save();
});
$('#dice-log').addEventListener('click', (e) => {
  const b = e.target.closest('.hd-row button[data-hd]');
  if (!b) return;
  const row = b.closest('.hd-row'), t = getToken(row.dataset.id);
  if (!t || !hdLeft(t)) return;
  const r = rollFormula(`1d${hdDie(t)}${fmtMod(t.conMod || 0)}`);
  t.hdUsed = (t.hdUsed || 0) + 1;
  changeHp(t, Math.max(0, r.total), `(${tr('кубик хітів')} ${describeRoll(r)})`);
  row.outerHTML = hdRow(t);
  renderTokenList();
  save();
});
$('#rest-long').addEventListener('click', () => {
  const hs = state.tokens.filter(isHero);
  if (!hs.length) return toast(tr('На карті немає героїв'), true);
  if (!confirm(tr('Довгий відпочинок (8 годин): герої відновлять усі хіти, комірки заклинань і кубики хітів. Продовжити?'))) return;
  for (const t of hs) {
    if (isRev()) applyTokenPatch(t, { rest: 1 });
    if (t.conc) applyTokenPatch(t, { conc: null }, true);
    t.hp = t.maxHp;
    delete t.thp;
    t.slotsUsed = [];
    t.hdUsed = 0;
    delete t.ds;
    const ex = (t.conds || []).find((c) => c.id === 'exhaustion');
    if (ex) { ex.lvl = (ex.lvl || 1) - 1; if (ex.lvl <= 0) t.conds = t.conds.filter((c) => c !== ex); }
    refreshLabel(t);
  }
  log(`⛺ ${tr('Довгий відпочинок: герої повністю відновились')} (${hs.map((t) => esc(t.name)).join(', ')})`, 'info');
  renderTokenList();
  renderSpellPanel();
  save();
});

// Шкода кільком: список фігурок поверху з галочками «зачепило» й «½»
function renderMassHp() {
  const box = $('#mass-list');
  if (!box || !$('#mass-hp').open) return;
  const keep = new Map([...box.querySelectorAll('li')].map((li) => [li.dataset.id, [li.querySelector('.m-on').checked, li.querySelector('.m-half').checked]]));
  box.innerHTML = state.tokens.filter((t) => (t.level ?? 0) === viewLevel).map((t) => {
    const [on, half] = keep.get(t.id) || [t.id === selectedId, false];
    return `<li data-id="${t.id}"><label><input type="checkbox" class="m-on" ${on ? 'checked' : ''}> ${esc(t.name)} <small>${t.hp}/${t.maxHp}</small></label><label class="m-h" title="${esc(tr('Пройшов рятівний кидок — половина'))}"><input type="checkbox" class="m-half" ${half ? 'checked' : ''}> ½</label></li>`;
  }).join('') || `<li class="muted">${tr('На цьому поверсі нікого немає')}</li>`;
}
$('#mass-hp').addEventListener('toggle', renderMassHp);
$('#mass-go').addEventListener('click', () => {
  const v = $('#mass-amt').value.trim().replace(/[−–]/g, '-').replace(/\s+/g, '').replace(/к/gi, 'd');
  const m = v.match(/^([+-]?)(.+)$/);
  const picked = [...$('#mass-list').querySelectorAll('li[data-id]')].filter((li) => li.querySelector('.m-on').checked);
  if (!m || !picked.length) return toast(tr('Введи шкоду (напр. -8d6) і познач цілі'), true);
  let amt, r = null;
  if (/^\d+$/.test(m[2])) amt = +m[2];
  else { try { r = rollFormula(m[2]); amt = r.total; } catch (e) { return toast(e.message, true); } }
  const heal = m[1] === '+';
  log(`${heal ? '💚' : '💥'} ${tr(heal ? 'Лікування групи' : 'Шкода по групі')} ${r ? `${esc(m[2])} ${describeRoll(r)} = ` : ''}<b>${amt}</b> → ${picked.length} ${tr('цілям')}`, 'info');
  for (const li of picked) {
    const t = getToken(li.dataset.id);
    if (!t) continue;
    const half = li.querySelector('.m-half').checked;
    const a = half ? Math.floor(amt / 2) : amt;
    changeHp(t, heal ? a : -a, half ? tr('(половина)') : '');
  }
  renderTokenList();
  renderMassHp();
  save();
});

// Чи бачать гравці точку світу (x, z) на поверсі lv; без туману — так
function seePoint(vis, lv) {
  const v = vis?.[lv], m = state.levels[lv]?.map;
  if (!v || !m?.width) return () => true;
  return (x, z) => { const cx = Math.floor(x + m.width / 2), cy = Math.floor(z + m.height / 2); return cx >= 0 && cy >= 0 && cx < m.width && cy < m.height && !!v[cy * m.width + cx]; };
}
// Тривалі ділянки заклинань: від схованого заклинача — без його позиції; ділянки, прив'язані до нього, і ті, що цілком у темряві, — не показуємо
function playerZones(seen, vis) {
  if (!vis) return state.zones;
  return (state.zones || []).flatMap((z) => {
    const c = z.casterId && getToken(z.casterId);
    if (!c || !seen || seen.has(c.id)) return [z];
    if (['cone', 'line', 'aura'].includes(z.shape) || (z.shape === 'cube' && z.self)) return [];
    if (!seePoint(vis, z.level ?? 0)(z.x, z.z)) return [];
    return [{ ...z, ox: z.x, oz: z.z, casterId: null }];
  });
}
// Ефект заклинання гравцям: у тумані не видаємо, звідки б'є схований монстр і в кого (чого гравці не бачать)
function sendFx(fx, casterId) {
  if (net.role !== 'host') return;
  const vis = hostFogVis(), lv = fx.level ?? 0, v = vis?.[lv], m = state.levels[lv]?.map;
  for (const [id, cl] of net.clients) {
    if (!cl.conn.open) continue;
    if (!v || !m?.width) { cl.conn.send({ t: 'fx', fx }); continue; }
    const see = (x, z) => { const cx = Math.floor(x + m.width / 2), cy = Math.floor(z + m.height / 2); return cx >= 0 && cy >= 0 && cx < m.width && cy < m.height && !!v[cy * m.width + cx]; };
    const c = casterId && getToken(casterId);
    const from = (!c || !cl.seen || cl.seen.has(c.id)) && (fx.ox == null || see(fx.ox, fx.oz));
    const targets = (fx.targets || []).filter((p) => see(p.x, p.z));
    let out;
    if (from) out = { ...fx, targets };
    else if (['cone', 'line', 'aura'].includes(fx.shape) || (fx.shape === 'cube' && fx.self)) out = null; // ділянка прив'язана до заклинача
    else if (fx.shape === 'ray' || fx.shape === 'touch') out = targets.length ? { ...fx, ox: targets[0].x, oz: targets[0].z, targets } : null;
    else out = see(fx.x, fx.z) || targets.length ? { ...fx, ox: fx.x, oz: fx.z, targets } : null;
    if (out && (fx.shape === 'ray' || fx.shape === 'touch' || fx.shape === 'self') && !out.targets.length) out = null;
    if (out) cl.conn.send({ t: 'fx', fx: out });
  }
}
function playFx(fx) {
  if ((fx.level ?? 0) !== viewLevel) return;
  spellFx.play(fx);
}

// Майстер застосовує шкоду/лікування до цілі
$('#dice-log').addEventListener('click', (e) => {
  const b = e.target.closest('.apply-row button');
  if (!b) return;
  const row = b.closest('[data-key]');
  const t = getToken(row.dataset.id);
  if (!t) return;
  const amt = +b.dataset.amt;
  changeHp(t, amt);
  renderTokenList();
  row.innerHTML = `<span>${esc(t.name)}</span> <small>✓ ${amt ? (amt < 0 ? `−${-amt}` : `+${amt}`) : 'без змін'}</small>`;
  save();
});

/* ----- ✨ Заклинання, що створюють справжнє на карті -----
   ілюзії (предмет чи істота: гравці бачать як справжнє, майстер — напівпрозорим із ✨), викликані істоти
   (зникають, коли заклинач втрачає концентрацію), невидимість, маскування, телепорт, політ. */
const MANIFEST = {
  minorIllusion: { ask: 'Що зобразити? Предмет (напр. «ящик», «бочка», «стіна») або істоту (напр. «стражник»). Ілюзія нерухома, гравці вважають її справжньою.', illusion: true },
  silentImage: { ask: 'Яку ілюзію створити? (предмет чи істоту — вона може рухатися)', illusion: true, conc: true },
  majorImage: { ask: 'Яку ілюзію створити? (зі звуком і запахом)', illusion: true, conc: true },
  disguiseSelf: { ask: 'Ким ти стаєш на вигляд? (напр. «старий жебрак», «стражник міста»)', disguise: true },
  polymorph: { ask: 'На кого перетворити ціль? (напр. «ведмідь», «жаба»)', polymorph: true },
  invisibility: { invis: true },
  greaterInvisibility: { invis: true },
  mistyStep: { teleport: 30 },
  dimensionDoor: { teleport: 500 },
  fly: { fly: 30 },
  mageHand: { summon: { name: 'Рука мага', icon: 'hand', color: '#9fe3ff', size: 'tiny', hp: 1 } },
  dancingLights: { summon: { name: 'Танцюючі вогники', icon: 'wisp', color: '#ffe27a', size: 'tiny', hp: 1 } },
  spiritualWeapon: { summon: { name: 'Духовна зброя', icon: 'blade', color: '#ffd54a', size: 'small', hp: 1 } },
  flamingSphere: { summon: { name: 'Палаюча сфера', icon: 'flame', color: '#ff7a2a', size: 'medium', hp: 1 } },
  guardianOfFaith: { summon: { name: 'Вартовий віри', icon: 'guardian', color: '#ffe9a8', size: 'large', hp: 60 } },
  conjureAnimals: { summon: { name: 'Дух-звір', icon: 'bear', color: '#86c25e', size: 'large', hp: 30 } },
  animateObjects: { summon: { name: 'Ожилий предмет', icon: 'object', color: '#c8a27a', size: 'small', hp: 10, n: 4 } },
};
// Свої назви з опису: «стіна», «ящик» → предмет зі списку моделей; інакше — істота
function illusionProp(what) {
  const q = what.toLowerCase();
  if (!q) return null;
  const basic = Object.entries(BASIC_PROPS).find(([, l]) => q.includes(l.toLowerCase().split(' ')[0]) || l.toLowerCase().startsWith(q));
  if (basic) return { kind: 'type', type: basic[0], rot: 0, w: 1, h: 1 };
  const cat = Object.entries(getCatalog()).find(([, c]) => c.label.toLowerCase().includes(q) || q.includes(c.label.toLowerCase()));
  if (cat) return { kind: 'obj', id: cat[0], rot: 0, ...footprint(cat[0], 0) };
  if (/стін|стен|wall/.test(q)) return { kind: 'wall' };
  return null;
}
function iconFor(what) {
  const q = what.toLowerCase();
  const pairs = [[/вовк|волк|wolf/, 'wolf'], [/ведмед|медв|bear|звір|звер/, 'bear'], [/павук|паук/, 'spider'], [/дракон/, 'dragon'], [/скелет/, 'skeleton'], [/зомбі|зомби/, 'zombie'],
    [/привид|призрак|дух/, 'ghost'], [/гоблін|гоблин/, 'goblin'], [/огр/, 'ogre'], [/троль|тролль/, 'troll'], [/вампір|вампир/, 'vampire'], [/маг|чарів|волшеб/, 'wizard'],
    [/жрец|жрець|монах/, 'cleric'], [/шляхт|корол|князь|дворян/, 'noble'], [/селян|жебрак|нищ|крестьян/, 'peasant'], [/стар/, 'elder'], [/ельф|эльф/, 'elf']];
  return pairs.find(([re]) => re.test(q))?.[1] || 'warrior';
}
function cellOf(x, z) { return { x: clamp(Math.floor(x + map.width / 2), 0, map.width - 1), y: clamp(Math.floor(z + map.height / 2), 0, map.height - 1) }; }
function spawnSummon(base, at, caster, sp, extra = {}) {
  const t = {
    id: uid(), name: base.name, kind: 'npc', icon: base.icon, color: base.color, size: base.size || 'medium',
    hp: base.hp, maxHp: base.hp, initBonus: 0, desc: '', img: null, level: caster.level ?? 0, x: 0, y: 0,
    summon: { by: caster.id, spell: sp.id, conc: !!sp.conc }, ...(caster.owner ? { owner: caster.owner } : {}), ...extra,
  };
  const p = findFreeCell(occ(t), at);
  t.x = p.x; t.y = p.y;
  state.tokens.push(t);
  upsertTokenView(t);
  return t;
}
function endConcSummons(casterId) {
  const gone = state.tokens.filter((o) => o.summon?.by === casterId && o.summon.conc);
  for (const o of gone) removeTokenView(o.id);
  if (gone.length) {
    state.tokens = state.tokens.filter((o) => !gone.includes(o));
    log(`💨 Зникає: ${gone.map((o) => esc(o.name)).join(', ')}`, 'info');
  }
  // ілюзорні предмети з концентрацією теж зникають
  for (const lv of state.levels) {
    const m = lv.map;
    if (m.props?.some((p) => p.ill?.by === casterId && p.ill.conc)) { m.props = m.props.filter((p) => !(p.ill?.by === casterId && p.ill.conc)); if (lv.map === state.map) buildMap(false); }
  }
  for (const c of state.tokens) if (c.disguiseBy === casterId && c.disguiseConc) { delete c.disguise; delete c.disguiseBy; upsertTokenView(c); }
  for (const c of state.tokens) if (c.invisBy === casterId) { delete c.invis; delete c.invisBy; upsertTokenView(c); }
}
function manifest(sp, t, req, sh, targets, slot) {
  const M = MANIFEST[sp.id];
  if (!M) return;
  const at = cellOf(sh.x, sh.z);
  const what = String(req.what || '').trim();
  if (M.illusion) {
    if (!what) return;
    const ch = illusionProp(what);
    if (ch && ch.kind !== 'wall') {
      const m = materializeLevel(t.level ?? 0);
      if (!m) return;
      const p = makeProp({ ...ch, w: 1, h: 1 }, at.x, at.y);
      delete p.w; delete p.h;
      p.fx = +(sh.x + map.width / 2).toFixed(3); p.fz = +(sh.z + map.height / 2).toFixed(3);
      p.ill = { by: t.id, spell: sp.id, conc: !!sp.conc, what };
      m.props.push(p);
      if ((t.level ?? 0) === viewLevel) buildMap(false);
      log(`✨ Ілюзія: <b>${esc(what)}</b> — гравці бачать це як справжнє (майстер — напівпрозорим). Прибрати — ✥ «Позиція» → 🗑 або 🧹.`, 'info');
    } else if (ch?.kind === 'wall') {
      const m = materializeLevel(t.level ?? 0);
      if (!m) return;
      const dx = Math.abs(sh.dir || 0) % Math.PI < Math.PI / 4 ? 1 : 0;
      for (let k = -1; k <= 1; k++) {
        const p = makeProp({ kind: 'type', type: 'rubble', rot: 0, w: 1, h: 1 }, clamp(at.x + k * dx, 0, m.width - 1), clamp(at.y + k * (1 - dx), 0, m.height - 1));
        p.ill = { by: t.id, spell: sp.id, conc: !!sp.conc, what };
        m.props.push(p);
      }
      if ((t.level ?? 0) === viewLevel) buildMap(false);
      log(`✨ Ілюзорна стіна: <b>${esc(what)}</b>`, 'info');
    } else {
      const s = spawnSummon({ name: what, icon: iconFor(what), color: '#b48cff', size: 'medium', hp: 1 }, at, t, { ...sp, conc: !!sp.conc }, { illusion: true, kind: 'npc' });
      log(`✨ Ілюзія істоти: <b>${esc(s.name)}</b> — гравці бачать її як справжню`, 'info');
    }
    return;
  }
  if (M.disguise || M.polymorph) {
    const who = M.disguise ? t : targets[0];
    if (!who || !what) return;
    who.disguise = what; who.disguiseBy = t.id; who.disguiseConc = !!sp.conc;
    if (M.polymorph) who.icon = iconFor(what);
    upsertTokenView(who);
    log(`🎭 ${esc(who.name)} тепер виглядає як «${esc(what)}»${M.polymorph ? ' (перевтілення)' : ''}`, 'info');
    return;
  }
  if (M.invis) {
    for (const o of targets) { o.invis = true; o.invisBy = t.id; upsertTokenView(o); }
    if (targets.length) log(`🫥 Невидимі: ${targets.map((o) => esc(o.name)).join(', ')} — гравці їх не бачать (майстер — напівпрозорими)`, 'info');
    return;
  }
  if (M.teleport) {
    const p = findFreeCell(occ(t), at);
    t.x = p.x; t.y = p.y;
    const v = views.get(t.id);
    if (v) { v.target.copy(tokenWorld(t)); v.group.position.copy(v.target); }
    if (net.role === 'host') netMove({ t: 'move', id: t.id, x: t.x, y: t.y });
    log(`🌀 ${esc(t.name)} переноситься`, 'info');
    return;
  }
  if (M.fly) {
    for (const o of targets.length ? targets : [t]) applyTokenPatch(o, { alt: Math.max(+o.alt || 0, M.fly) });
    return;
  }
  if (M.summon) {
    const n = (M.summon.n || 1) + (sp.id === 'animateObjects' ? Math.max(0, slot - sp.level) * 2 : 0);
    const made = [];
    for (let i = 0; i < n; i++) made.push(spawnSummon(M.summon, at, t, sp));
    log(`🪄 ${esc(t.name)} викликає: <b>${esc(M.summon.name)}</b>${n > 1 ? ` ×${n}` : ''} — фігурку можна рухати${sp.conc ? '; зникне, коли концентрація спаде' : ''}`, 'info');
  }
}
// Ілюзорні предмети майстер бачить напівпрозорими
function ghostIllusionProps() {
  if (net.role === 'client') return;
  for (const o of board.propObjects || []) {
    if (!o.userData.prop?.ill) continue;
    o.traverse((x) => { if (x.isMesh) { x.material = x.material.clone(); x.material.userData = {}; x.material.transparent = true; x.material.opacity = 0.45; x.material.depthWrite = false; } });
  }
}

/* ----- Тривалі ділянки ----- */
function removeZone(id) {
  if (net.role === 'client') return net.send({ t: 'zone-del', id });
  const z = (state.zones || []).find((o) => o.id === id);
  state.zones = (state.zones || []).filter((o) => o.id !== id);
  if (z?.conc) { const c = getToken(z.casterId); if (c && !state.zones.some((o) => o.casterId === c.id && o.conc)) { c.conc = null; endConcSummons(c.id); } }
  renderZones();
  renderSpellPanel();
  save();
}
let zonesSig = '';
function renderZones() {
  // Ділянки навколо заклинателя (духи-охоронці) рухаються разом з ним
  const zs = (state.zones || []).filter((z) => (z.level ?? 0) === viewLevel).map((z) => {
    if (z.shape !== 'aura') return z;
    const c = getToken(z.casterId);
    if (!c || (c.level ?? 0) !== z.level) return z;
    const w = tokenWorld(c);
    return { ...z, x: w.x, z: w.z, ox: w.x, oz: w.z };
  });
  zonesSig = JSON.stringify(zs.map((z) => [z.id, z.x, z.z]));
  spellFx.setZones(zs);
  const list = $('#zones-list');
  if (list) {
    const all = state.zones || [];
    $('#zones-panel').classList.toggle('hidden', !all.length);
    list.innerHTML = all.map((z) => z.kind === 'field' ? `<li title="${esc(z.text || '')}"><span>${z.ic || '🔮'} ${esc(z.name)}</span><small>${[z.dmg && `${esc(z.dmg)}`, z.heal && `+${esc(z.heal)}`, z.save && `${esc(AB[z.save]?.name || '')} ${z.dc}`, z.left > 0 && `⌛ ${z.left}`].filter(Boolean).join(' · ')}</small>${net.role !== 'client' ? `<button data-zmove="${z.id}" title="Перенести зону: клікни нове місце на карті">✥</button><button data-zplus="${z.id}" title="Ще 1 раунд дії">⌛</button><button data-zone="${z.id}" title="Прибрати">✖</button>` : ''}</li>` : `<li><span>✨ ${esc(z.name)}</span><small>${esc(getToken(z.casterId)?.name || '')}${z.conc ? ' · 🔁' : ''}</small>${net.role !== 'client' ? `<button data-zone="${z.id}" title="Прибрати">✖</button>` : ''}</li>`).join('');
  }
}
$('#zones-list').addEventListener('click', (e) => {
  if (net.role === 'client') return;
  const b = e.target.closest('[data-zone]');
  if (b) return removeZone(b.dataset.zone);
  const z = (state.zones || []).find((o) => o.id === e.target.closest('[data-zmove],[data-zplus]')?.dataset[e.target.closest('[data-zmove]') ? 'zmove' : 'zplus']);
  if (!z) return;
  if (e.target.closest('[data-zplus]')) {
    z.left = (z.left || 0) + 1;
    z.rounds = Math.max(z.rounds || 0, z.left);
    renderZones();
    return save();
  }
  startFieldMove(z);
});
function zonesFrameSig() {
  return JSON.stringify((state.zones || []).filter((z) => (z.level ?? 0) === viewLevel).map((z) => {
    if (z.shape !== 'aura') return [z.id, z.x, z.z];
    const c = getToken(z.casterId);
    const w = c ? tokenWorld(c) : { x: z.x, z: z.z };
    return [z.id, w.x, w.z];
  }));
}

/* ================= 🔮 Ефекти поля: зони на клітинках і разові ефекти ================= */
// Зона (state.zones, kind: 'field') діє на того, хто в неї заходить, і/або на початку його ходу.
// Разовий ефект спрацьовує одразу: спалах на карті + рятівні кидки й шкода/лікування для всіх у ділянці.
const fieldFromPreset = (p) => cleanField({ ...p, preset: p.id, name: tr(p.name), text: tr(p.text), fail: tr(p.fail || '') });
let fieldDraft = fieldFromPreset(FIELD_PRESETS[0]);
let fieldPlacing = null; // { once }
const fieldIn = new Map(); // id фігурки → Set id зон, у яких вона стоїть (щоб спрацьовувало лише на вході)

function renderFieldPanel() {
  const box = $('#fx-presets');
  if (!box) return;
  box.innerHTML = FIELD_PRESETS.map((p) => `<button data-fp="${p.id}" class="${fieldDraft.preset === p.id ? 'on' : ''}" title="${esc(tr(p.text || p.name))}">${p.ic}<span>${esc(tr(p.name))}</span></button>`).join('');
  const f = fieldDraft;
  const types = Object.entries(DMG_TYPES).filter(([, v]) => v.name && !['heal'].includes(v.name)).map(([k, v]) => `<option value="${k}" ${f.dtype === k ? 'selected' : ''}>${esc(tr(v.name))}</option>`).join('');
  $('#fx-form').innerHTML = `
    <div class="row"><label>Назва<input data-ff="name" value="${esc(f.name)}" maxlength="40"></label>
      <label class="fx-col">Колір<input type="color" data-ff="color" value="${f.color}"></label></div>
    <div class="row"><label>Форма<select data-ff="shape"><option value="cyl" ${f.shape === 'cyl' ? 'selected' : ''}>⭕ коло</option><option value="cube" ${f.shape === 'cube' ? 'selected' : ''}>⬛ квадрат</option></select></label>
      <label>${f.shape === 'cube' ? 'Сторона, фт' : 'Радіус, фт'}<input type="number" min="5" max="120" step="5" data-ff="size" value="${f.size}"></label></div>
    <div class="row"><label>Рятівний кидок<select data-ff="save">${FIELD_SAVES.map(([k, n]) => `<option value="${k}" ${f.save === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>СЛ<input type="number" min="1" max="30" data-ff="dc" value="${f.dc}" ${f.save ? '' : 'disabled'}></label></div>
    <div class="row"><label>Шкода<input data-ff="dmg" value="${esc(f.dmg)}" placeholder="2d6"></label>
      <label>Тип<select data-ff="dtype"><option value="">—</option>${types}</select></label>
      <label>Лікування<input data-ff="heal" value="${esc(f.heal)}" placeholder="1d8"></label></div>
    ${f.save && f.dmg ? `<label class="check"><input type="checkbox" data-ff="half" ${f.half ? 'checked' : ''}> Успіх — половина шкоди</label>` : ''}
    ${f.save ? `<label>При провалі<input data-ff="fail" value="${esc(f.fail)}" placeholder="Напр. падає, збитий з ніг"></label>
      <label title="У класичних правилах стан ставиться на фігурку сам">Стан при провалі<select data-ff="cond"><option value="">—</option>${CONDITIONS.map((c) => `<option value="${c.id}" ${f.cond === c.id ? 'selected' : ''}>${esc(tr(c.name))}</option>`).join('')}</select></label>` : ''}
    <label>Опис<textarea rows="2" data-ff="text" placeholder="Що відбувається в зоні">${esc(f.text)}</textarea></label>
    <div class="row fx-when"><label class="check"><input type="checkbox" data-ff="enter" ${f.enter ? 'checked' : ''}> Коли заходить</label>
      <label class="check"><input type="checkbox" data-ff="turn" ${f.turn ? 'checked' : ''}> На початку ходу</label></div>
    <label title="Зона зникне сама, коли мине стільки раундів ініціативи. 0 — стоїть, поки не приберете">Тривалість, раундів (0 — без обмеження)<input type="number" min="0" max="100" data-ff="rounds" value="${f.rounds}"></label>`;
}
$('#fx-presets')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-fp]');
  if (!b) return;
  const p = FIELD_PRESETS.find((x) => x.id === b.dataset.fp);
  fieldDraft = fieldFromPreset(p);
  renderFieldPanel();
});
$('#fx-form')?.addEventListener('change', (e) => {
  const k = e.target.dataset.ff;
  if (!k) return;
  fieldDraft = cleanField({ ...fieldDraft, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  if (['shape', 'save', 'dmg'].includes(k)) renderFieldPanel();
});
$('#fx-form')?.addEventListener('input', (e) => {
  const k = e.target.dataset.ff;
  if (k && ['name', 'text', 'fail'].includes(k)) fieldDraft[k] = e.target.value.replace(/[<>]/g, '').slice(0, k === 'text' ? 300 : k === 'fail' ? 120 : 40);
});
$('#fx-zone')?.addEventListener('click', () => startFieldPlacing(false));
$('#fx-once')?.addEventListener('click', () => startFieldPlacing(true));

function startFieldPlacing(once) {
  if (casting) cancelCasting();
  if (fieldPlacing) cancelFieldPlacing();
  fieldPlacing = { once };
  renderer.domElement.style.cursor = 'crosshair';
  $('#hint').dataset.old ??= $('#hint').textContent;
  $('#hint').textContent = `${fieldDraft.ic} ${fieldDraft.name}: ${tr(once ? 'клікни, де спрацює ефект' : 'клікни, де поставити зону')} · ${tr('Esc — скасувати')}`;
  toast(`${fieldDraft.ic} ${tr(once ? 'Клікни на карті, де спрацює ефект' : 'Клікни на карті, де поставити зону')}`);
}
// ✥ Перенести наявну зону: прев’ю тієї ж форми під мишею, клік — нове місце
function startFieldMove(z) {
  if (casting) cancelCasting();
  if (fieldPlacing) cancelFieldPlacing();
  fieldPlacing = { move: z.id, draft: fieldDraft };
  fieldDraft = cleanField(z);
  renderer.domElement.style.cursor = 'crosshair';
  $('#hint').dataset.old ??= $('#hint').textContent;
  $('#hint').textContent = `${z.ic} ${z.name}: ${tr('клікни нове місце зони')} · ${tr('Esc — скасувати')}`;
  toast(`${z.ic} ${tr('Клікни нове місце зони')}`);
}
function cancelFieldPlacing() {
  if (fieldPlacing?.draft) fieldDraft = fieldPlacing.draft;
  fieldPlacing = null;
  spellFx.hidePreview();
  renderer.domElement.style.cursor = '';
  if ($('#hint').dataset.old != null) { $('#hint').textContent = $('#hint').dataset.old; delete $('#hint').dataset.old; }
}
// Фігура ефекту під мишею: центр — на клітинці (коло) або кут — по сітці (квадрат)
function fieldShape(e) {
  setRay(e);
  const p = new THREE.Vector3();
  if (!rayGround(p)) return null;
  const f = fieldDraft, cells = f.size / 5;
  // У координатах клітинок: непарна кількість клітинок — центр у середині клітинки, парна — на її краю
  const snap = (v, n) => (cells % 2 || f.shape !== 'cube' ? Math.floor(v + n / 2) + 0.5 : Math.round(v + n / 2)) - n / 2;
  const x = snap(p.x, map.width), z = snap(p.z, map.height);
  return { ...f, x, z, ox: x, oz: z, dir: 0 };
}
function clickField(e) {
  const sh = fieldShape(e);
  if (!sh) return;
  const { once, move } = fieldPlacing;
  cancelFieldPlacing();
  if (move) {
    const z = (state.zones || []).find((o) => o.id === move);
    if (!z) return;
    Object.assign(z, { x: sh.x, z: sh.z, ox: sh.x, oz: sh.z, level: viewLevel });
    // Хто опинився в зоні після перенесення — не «заходить», але на початку ходу вона діє
    for (const set of fieldIn.values()) set.delete(z.id);
    for (const t of tokensInShape(z, z.level)) { if (!fieldIn.has(t.id)) fieldIn.set(t.id, new Set()); fieldIn.get(t.id).add(z.id); }
    log(`${z.ic} ${tr('Зону перенесено')}: <b>${esc(z.name)}</b>`, 'info');
    renderZones();
    return save();
  }
  if (once) return fieldOnce(sh);
  const z = { id: uid(), kind: 'field', ...cleanField(sh), x: sh.x, z: sh.z, ox: sh.x, oz: sh.z, dir: 0, level: viewLevel };
  if (z.rounds) z.left = z.rounds;
  (state.zones ||= []).push(z);
  // Хто вже стоїть у зоні — не «заходить» у неї, але на початку ходу вона діє
  for (const t of tokensInShape(z, z.level)) { if (!fieldIn.has(t.id)) fieldIn.set(t.id, new Set()); fieldIn.get(t.id).add(z.id); }
  log(`${z.ic} ${tr('Зона')} <b>${esc(z.name)}</b>${z.text ? ` — ${esc(z.text)}` : ''}`, 'info');
  renderZones();
  save();
}

// Модифікатор рятівного кидка фігурки: з аркуша D&D, з характеристик Реверсу/бестіарію, інакше 0
function fieldSaveMod(t, ab) {
  try {
    if (t.sheet && t.sheet.mode !== 'reverse') {
      const v = computeSheet(t.sheet).saves.find((x) => x.id === ab)?.value;
      if (v != null) return v;
    }
  } catch { /* аркуш не прочитався — далі */ }
  if (t.rv?.stats) {
    const m = revMods(t), k = { str: 'body', con: 'body', dex: 'dex', int: 'int', wis: 'wis' }[ab];
    return k ? m[k] ?? 0 : 0;
  }
  if (ab === 'dex') return t.dexMod ?? t.initBonus ?? 0;
  return 0;
}

// Застосувати ефект до фігурок: кидки, текст у журнал, кнопки «зняти / додати хіти» для майстра
function fieldHit(f, targets, why) {
  if (!targets.length) return;
  const dmgRoll = f.dmg ? (() => { try { return rollFormula(f.dmg); } catch { return null; } })() : null;
  const healRoll = f.heal ? (() => { try { return rollFormula(f.heal); } catch { return null; } })() : null;
  const rows = [], lines = [];
  for (const t of targets) {
    let ok = null, saveTxt = '';
    if (f.save) {
      const mod = fieldSaveMod(t, f.save), d = 1 + Math.floor(Math.random() * 20), tot = d + mod;
      ok = d === 20 || (d !== 1 && tot >= f.dc);
      saveTxt = ` ${AB[f.save]?.name || f.save} 🎲 ${d}${mod ? (mod > 0 ? `+${mod}` : mod) : ''} = <b>${tot}</b> ${tr('проти СЛ')} ${f.dc} → ${ok ? `✅ ${tr('успіх')}` : `❌ ${tr('провал')}`}`;
    }
    const dmg = dmgRoll ? (ok ? (f.half ? Math.floor(dmgRoll.total / 2) : 0) : dmgRoll.total) : 0;
    const what = [];
    if (dmgRoll) what.push(dmg ? `${tr('шкода')} <b>${dmg}</b>${f.dtype && DMG_TYPES[f.dtype]?.name ? ` ${esc(tr(DMG_TYPES[f.dtype].name))}` : ''}` : tr('без шкоди'));
    if (healRoll) what.push(`${tr('лікує')} <b>${healRoll.total}</b>`);
    if (ok === false && f.fail) what.push(esc(f.fail));
    if (ok === false && f.cond && COND[f.cond] && !isRev() && net.role !== 'client') { addCond(t, f.cond, 0, true); what.push(`${condSvg(f.cond)} ${esc(tr(COND[f.cond].name))}`); }
    lines.push(`<b>${esc(t.name)}</b>${saveTxt}${what.length ? ` · ${what.join(' · ')}` : ''}`);
    if (dmg || healRoll) rows.push({ t, amt: dmg ? -dmg : healRoll.total });
  }
  const dets = [dmgRoll && `${esc(f.dmg)}: ${describeRoll(dmgRoll)}`, healRoll && `${esc(f.heal)}: ${describeRoll(healRoll)}`].filter(Boolean).join(' · ');
  log(`${f.ic} <b>${esc(f.name)}</b> ${why}${f.text && !f.save && !f.dmg && !f.heal ? ` — ${esc(f.text)}` : ''}<br>${lines.join('<br>')}${dets ? ` <span class="det">${dets}</span>` : ''}`, '');
  if (rows.length && net.role !== 'client') {
    const key = uid();
    const li = document.createElement('li');
    li.className = 'apply-row';
    li.innerHTML = rows.map(({ t, amt }) => `<div data-key="${key}" data-id="${t.id}"><span>${esc(t.name)}</span>
      ${amt < 0 ? `<button data-amt="${amt}">−${-amt}</button>${f.half ? `<button data-amt="${-Math.floor(-amt / 2)}">−${Math.floor(-amt / 2)}</button>` : ''}<button data-amt="0">0</button>` : `<button data-amt="${amt}">+${amt}</button><button data-amt="0">0</button>`}</div>`).join('');
    $('#dice-log').prepend(li);
  }
}

// Разовий ефект: спалах для всіх + дія на фігурки в ділянці
function fieldOnce(sh) {
  const f = cleanField(sh);
  const fx = { shape: f.shape === 'cube' ? 'cube' : 'sphere', type: f.type, color: f.color, size: f.size, x: sh.x, z: sh.z, ox: sh.x, oz: sh.z, dir: 0, level: viewLevel, targets: [] };
  playFx(fx);
  sendFx(fx);
  const targets = tokensInShape({ ...f, x: sh.x, z: sh.z, ox: sh.x, oz: sh.z, dir: 0 }, viewLevel);
  if (targets.length) fieldHit(f, targets, tr('спрацьовує'));
  else log(`${f.ic} <b>${esc(f.name)}</b> ${tr('спрацьовує — нікого не зачепило')}`, 'info');
  save();
}

// Перевірка після кожного переміщення: у які зони фігурка щойно зайшла
function checkFields(t) {
  if (net.role === 'client' || !t) return;
  const lvl = t.level ?? 0;
  const now = new Set((state.zones || []).filter((z) => z.kind === 'field' && (z.level ?? 0) === lvl && tokensInShape(z, lvl).includes(t)).map((z) => z.id));
  const was = fieldIn.get(t.id) || new Set();
  fieldIn.set(t.id, now);
  for (const id of now) {
    if (was.has(id)) continue;
    const z = state.zones.find((o) => o.id === id);
    if (z?.enter) fieldHit(z, [t], tr('— заходить'));
  }
}
// На початку ходу — зони з «На початку ходу»
function fieldsStartTurn(t) {
  if (net.role === 'client' || !t) return;
  const lvl = t.level ?? 0;
  for (const z of (state.zones || []).filter((o) => o.kind === 'field' && o.turn && (o.level ?? 0) === lvl)) {
    if (tokensInShape(z, lvl).includes(t)) fieldHit(z, [t], tr('— початок ходу'));
  }
}
// Новий раунд: зони з тривалістю тануть, а закінчені зникають
function fieldsTick() {
  const gone = [];
  for (const z of state.zones || []) if (z.kind === 'field' && z.left > 0 && --z.left <= 0) gone.push(z);
  if (!gone.length) return renderZones();
  state.zones = state.zones.filter((z) => !gone.includes(z));
  log(`⌛ ${tr('Закінчилось')}: ${gone.map((z) => `${z.ic || '🔮'} ${esc(z.name)}`).join(', ')}`, 'info');
  renderZones();
}
renderFieldPanel();

/* ================= 🗺️ Мої карти ================= */
function captureThumb() {
  renderer.render(scene, camera);
  const src = renderer.domElement;
  const w = 320, h = Math.round((320 * src.height) / Math.max(1, src.width));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(src, 0, 0, w, h);
  return c.toDataURL('image/webp', 0.8);
}
const mapInfo = () => `${state.map.width}×${state.map.height} · фігурок: ${state.tokens.length}`;
const fmtDate = (ts) => new Date(ts).toLocaleString({ en: 'en-GB', ru: 'ru-RU' }[document.documentElement.lang] || 'uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

async function renderMaps() {
  let list = [];
  try { list = await mapsList(); } catch { /* немає IndexedDB */ }
  $('#maps-count').textContent = list.length ? `(${list.length})` : '';
  $('#maps-empty').classList.toggle('hidden', list.length > 0);
  $('#maps-grid').innerHTML = list.map((m) => `
    <div class="map-card" data-id="${m.id}">
      <img src="${m.thumb || ''}" alt="" class="mc-open-img" title="Відкрити">
      <div class="mc-body">
        <div class="mc-name" title="${esc(m.name)}">${esc(m.name)}</div>
        <div class="mc-meta">${esc(m.info || '')} · ${fmtDate(m.updated)}</div>
        <div class="mc-actions">
          <button class="mc-open">Відкрити</button>
          <button class="mc-overwrite" title="Перезаписати поточною сценою">⟳</button>
          <button class="mc-del" title="Видалити">✖</button>
        </div>
      </div>
    </div>`).join('');
}

$('#map-save').addEventListener('click', async () => {
  const name = $('#map-save-name').value.trim() || state.map.layout?.name || `${THEMES[state.map.theme] || 'Карта'} ${state.map.width}×${state.map.height}`;
  try {
    const id = uid();
    state.scene = { id, name };
    await mapPut({ id, name, thumb: captureThumb(), info: mapInfo(), state: structuredClone(state) });
    renderLocBar();
    $('#map-save-name').value = '';
    toast(`Карту «${name}» збережено 🗺️`);
  } catch {
    toast('Не вдалося зберегти карту', true);
  }
  renderMaps();
});

$('#maps-grid').addEventListener('click', async (e) => {
  const card = e.target.closest('.map-card');
  if (!card) return;
  const id = card.dataset.id;
  const entry = await mapGet(id);
  if (!entry) return renderMaps();
  if (e.target.closest('.mc-open') || e.target.closest('.mc-open-img')) {
    await openLocation(id);
  } else if (e.target.closest('.mc-overwrite')) {
    if (!confirm(`Перезаписати «${entry.name}» поточною сценою?`)) return;
    await mapPut({ ...entry, thumb: captureThumb(), info: mapInfo(), state: structuredClone(state) });
    toast(`«${entry.name}» оновлено`);
  } else if (e.target.closest('.mc-del')) {
    if (!confirm(`Видалити карту «${entry.name}»? Це не можна скасувати.`)) return;
    await mapDelete(id);
  }
  renderMaps();
});
renderMaps();

/* ================= 📍 Локації: швидкий перехід між збереженими сценами =================
   state.scene = { id, name } — з якою збереженою локацією пов'язана поточна сцена.
   Перехід зберігає поточну, а герої (і правила, мапа подорожі, музика) переходять разом із загоном. */
const isBasement = (l) => l.basement || /^(Підвал|Подвал)/.test(l.name || '');
async function saveCurrentLoc() {
  if (net.role === 'client' || !state.scene?.id) return false;
  try {
    const entry = await mapGet(state.scene.id);
    if (!entry) { state.scene = null; return false; }
    state.levels[viewLevel].map = state.map;
    await mapPut({ ...entry, thumb: captureThumb(), info: mapInfo(), state: structuredClone(state) });
    return true;
  } catch { return false; }
}
// Нова карта на основному поверсі = нове місце: стара локація зберігається, а її інші поверхи й підвали не переходять у нову
async function newLocation() {
  if (net.role === 'client') return;
  const base = state.levels.filter(isBasement).length;
  if (viewLevel !== base && state.levels.length > 1) return; // перебудовуємо лише цей поверх
  await saveCurrentLoc();
  state.scene = null;
  if (state.levels.length > 1) {
    const keep = state.levels[viewLevel];
    for (const t of state.tokens) {
      if ((t.level ?? 0) === viewLevel) continue;
      if (isHero(t)) t.level = viewLevel; else removeTokenView(t.id);
    }
    state.tokens = state.tokens.filter((t) => (t.level ?? 0) === viewLevel);
    state.tokens.forEach((t) => { t.level = 0; });
    const ids = new Set(state.tokens.map((t) => t.id));
    state.init.order = state.init.order.filter((id) => ids.has(id));
    if (state.init.turn >= state.init.order.length) state.init.turn = 0;
    if (!state.init.order.length) state.init.round = 0;
    state.levels = [keep];
    viewLevel = 0; state.level = 0;
    renderLevels();
  }
  renderLocBar();
}
async function openLocation(id) {
  const entry = await mapGet(id);
  if (!entry) { toast('Локацію не знайдено', true); return renderLocBar(); }
  await saveCurrentLoc();
  const party = state.tokens.filter(isHero).map((t) => structuredClone(t));
  const s = { ...defaultState(), ...structuredClone(entry.state), rules: state.rules, travel: state.travel, musicMood: state.musicMood };
  s.scene = { id: entry.id, name: entry.name };
  if (party.length) { // загін приходить сюди: старі копії героїв з цієї локації прибираємо
    const pids = new Set(party.map((t) => t.id)), sids = new Set(party.map((t) => t.sheetId).filter(Boolean));
    s.tokens = (s.tokens || []).filter((t) => !isHero(t) && !pids.has(t.id) && !(t.sheetId && sids.has(t.sheetId)));
    s.init = { order: [], turn: 0, round: 0 };
  }
  await loadScene(s);
  if (party.length) {
    const lvl = viewLevel;
    for (const t of party) {
      t.level = lvl;
      const p = findFreeCell(occ(t));
      t.x = p.x; t.y = p.y;
      state.tokens.push(t);
      upsertTokenView(t);
    }
    renderInit();
  }
  renderLore();
  if (state.map.theme === 'city') renderCityInfo();
  syncMusic();
  log(`📍 Загін переходить: <b>${esc(entry.name)}</b>`, 'info');
  toast(`📍 ${entry.name}`);
  renderLocBar();
  renderMaps();
  save();
}
function locTitle() {
  return state.scene?.name || state.map.layout?.name || map?.cityName || `${THEMES[state.map.theme] || 'Карта'} ${state.map.width}×${state.map.height}`;
}
function renderLocBar() {
  const n = $('#loc-name');
  if (n) n.textContent = locTitle() + (state.scene ? '' : ' *');
  $('#loc-btn').title = state.scene ? tr('Локації: швидкий перехід і збереження') : tr('Ця локація ще не збережена — відкрий список і натисни «💾 Зберегти»');
}
async function renderLocPop() {
  let list = [];
  try { list = await mapsList(); } catch { /* немає IndexedDB */ }
  const cur = state.scene?.id;
  $('#loc-pop').innerHTML = `
    <div class="lp-head">📍 Локації</div>
    <div class="lp-list">${list.map((m) => `<button class="lp-item ${m.id === cur ? 'on' : ''}" data-id="${m.id}" title="${m.id === cur ? 'Ти тут' : 'Перейти сюди (поточну буде збережено)'}">
      <img src="${m.thumb || ''}" alt=""><span>${esc(m.name)}<small>${esc(m.info || '')}</small></span></button>`).join('') || '<p class="note">Ще немає збережених локацій</p>'}</div>
    <div class="lp-acts">
      ${cur ? '<button data-lp="save" title="Записати зміни в цю локацію">💾 Зберегти</button>' : '<button data-lp="savenew" class="primary" title="Зберегти поточну сцену як локацію">💾 Зберегти</button>'}
      ${cur ? '<button data-lp="savenew" title="Зберегти копію під новою назвою">＋ Як нову</button>' : ''}
      <button data-lp="world" title="Усі карти й налаштування — вкладка «Світ»">⚙️</button>
    </div>`;
}
$('#loc-btn').addEventListener('click', async () => {
  const pop = $('#loc-pop');
  if (!pop.classList.contains('hidden')) return pop.classList.add('hidden');
  await renderLocPop();
  pop.classList.remove('hidden');
});
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#loc-bar')) $('#loc-pop').classList.add('hidden');
});
$('#loc-pop').addEventListener('click', async (e) => {
  const it = e.target.closest('.lp-item'), b = e.target.closest('[data-lp]');
  if (it) {
    if (it.dataset.id === state.scene?.id) return;
    if (!state.scene && !confirm(tr('Поточну локацію ще не збережено — вона зникне. Перейти все одно? (Скасувати — щоб спершу натиснути «💾 Зберегти»)'))) return;
    $('#loc-pop').classList.add('hidden');
    return openLocation(it.dataset.id);
  }
  if (!b) return;
  const k = b.dataset.lp;
  if (k === 'world') { $('#loc-pop').classList.add('hidden'); return showTab('scene'); }
  if (k === 'save') { if (await saveCurrentLoc()) toast(`💾 «${state.scene.name}» збережено`); renderMaps(); return renderLocPop(); }
  if (k === 'savenew') {
    const name = prompt(tr('Назва локації:'), locTitle().replace(/ \*$/, ''));
    if (!name?.trim()) return;
    const id = uid();
    state.scene = { id, name: name.trim().slice(0, 60) };
    try { await mapPut({ id, name: state.scene.name, thumb: captureThumb(), info: mapInfo(), state: structuredClone(state) }); }
    catch { toast('Не вдалося зберегти карту', true); return; }
    toast(`💾 «${state.scene.name}» збережено`);
    save(); renderLocBar(); renderMaps(); renderLocPop();
  }
});
renderLocBar();

/* ================= 🔑 Експорт / імпорт ключів ШІ ================= */
const KEY_PREFIX = 'kuznya-svitiv.key.';
function storedKeys() {
  const out = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(KEY_PREFIX) && localStorage.getItem(k)) out[k.slice(KEY_PREFIX.length)] = localStorage.getItem(k);
    }
  } catch { /* нема сховища */ }
  return out;
}
function renderKeysCount() {
  const n = Object.keys(storedKeys()).length;
  $('#keys-count').textContent = n ? `(збережено: ${n})` : '';
}
$('#keys-export').addEventListener('click', () => {
  const keys = storedKeys();
  if (!Object.keys(keys).length) return toast('У цьому браузері ще немає збережених ключів');
  store.exportFile({ kind: 'kuznya-keys', version: 1, keys }, 'kuznya-kluchi.json');
  toast('Файл з ключами збережено — не публікуй його 🔒');
});
$('#keys-import').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const data = await store.importFile(f);
    if (data?.kind !== 'kuznya-keys' || typeof data.keys !== 'object') throw new Error();
    const known = new Set([...FREE_AIS.map((a) => a.id), ...ART_AIS.map((a) => a.id), 'claude']);
    let n = 0;
    for (const [id, val] of Object.entries(data.keys)) {
      if (known.has(id) && typeof val === 'string' && val.length < 500) { setApiKey(id, val); n++; }
    }
    toast(`Імпортовано ключів: ${n}`);
    renderKeysCount();
    renderArtAis();
    syncAiMode();
  } catch {
    toast('Це не схоже на файл ключів «Кузні Світів»', true);
  }
});
renderKeysCount();

/* ================= 🌐 Мультиплеєр ================= */
const NAME_KEY = 'kuznya-svitiv.net-name';
try { $('#net-name').value = localStorage.getItem(NAME_KEY) || ''; } catch { /* нема сховища */ }

function netStatus(text, cls = '') {
  const el = $('#net-status');
  el.className = `ai-status ${cls}`;
  el.textContent = text;
  el.classList.toggle('hidden', !text);
}
function myNetName() {
  const n = $('#net-name').value.trim();
  try { if (n) localStorage.setItem(NAME_KEY, n); } catch { /* нема сховища */ }
  return n;
}
function roomLink() {
  return `${location.origin}${location.pathname}?room=${net.code}`;
}

function renderNet() {
  const on = !!net.role;
  $('#chat-row').classList.toggle('hidden', !on);
  $('#dice-secret-l').classList.toggle('hidden', net.role !== 'host');
  $('#net-off').classList.toggle('hidden', on);
  $('#net-on').classList.toggle('hidden', !on);
  document.body.classList.toggle('net-client', net.role === 'client');
  let badge = $('#net-badge');
  if (!on) { badge?.remove(); renderHeroes(); return; }
  $('#net-role').textContent = net.role === 'host' ? 'Ти майстер. Код кімнати:' : `Ти в грі як «${net.name}». Кімната:`;
  $('#net-room-code').textContent = net.code;
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  $('#net-link').innerHTML = net.role === 'host'
    ? `${esc(roomLink())}${local ? '<br>⚠️ Програма зараз відкрита лише на цьому комп\'ютері, тож друзі не зможуть відкрити посилання, доки її не опубліковано в інтернеті. Для перевірки відкрий посилання в іншій вкладці.' : ''}`
    : '';
  $('#net-copy').classList.toggle('hidden', net.role !== 'host');
  const players = net.role === 'host' ? net.players : remotePlayers;
  const kickBtn = (p) => { const id = net.role === 'host' && net.idByName(p); return id ? ` <button class="icon net-kick" data-kick="${esc(id)}" title="${esc(tr('Прибрати з гри'))}">✖</button>` : ''; };
  $('#net-players').innerHTML = [`<li><span class="dot"></span>${esc(net.role === 'host' ? `${net.name} (майстер, ти)` : remoteHostName ? `${remoteHostName} (майстер)` : 'Майстер')}</li>`,
    ...players.map((p) => `<li><span class="dot"></span>${esc(p)}${p === net.name && net.role === 'client' ? ' (ти)' : ''}${kickBtn(p)}</li>`)].join('');
  $('#net-free-move').checked = !!state.netFreeMove;
  if (!badge) {
    badge = document.createElement('div');
    badge.id = 'net-badge';
    stage.appendChild(badge);
  }
  badge.textContent = `🌐 ${net.code} · ${net.role === 'host' ? 'майстер' : net.name} · гравців: ${players.length}`;
  renderHeroes();
}

/* ----- Майстер ----- */
let bcTimer = null;
function scheduleBroadcast() {
  clearTimeout(bcTimer);
  bcTimer = setTimeout(broadcastState, 150);
}
// Що бачать гравці: туман рахує майстер (на кожному поверсі — від героїв), невидиме й сховане в тумані гравцям не шлемо зовсім
function hostFogVis() {
  if (!state.fog?.on) return null;
  const f = state.fog, radius = clamp(f.radius || 12, 1, 60);
  return state.levels.map((lv, i) => {
    const g = levelGrid(i);
    if (!g) return null;
    if (f.auto !== false) return partyVis(g, lv.map, i);
    return Uint8Array.from(ensureExplored(lv, g), (c) => (c === '1' ? 1 : 0));
  });
}
function seenBy(t, name, vis) {
  const mine = !!t.owner && t.owner === name;
  if (t.invis && !mine && !state.netFreeMove) return false;
  if (!vis || isHero(t) || mine) return true;
  const lv = t.level ?? 0, v = vis[lv], W = state.levels[lv]?.map?.width;
  if (!v || !W) return true;
  const s = occ(t);
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (v[(t.y + j) * W + t.x + i]) return true;
  return false;
}
// Нотатки майстра про кімнати (пастки, скарби) гравцям не потрібні
const playerMap = (m) => (m?.layout?.areas ? { ...m, layout: { ...m.layout, areas: m.layout.areas.map(({ notes, ...a }) => a) } } : m);
let fogVisCache = null;
// Картинки (фігурки, карта) пересилаємо кожному гравцю лише один раз
function packState(peerId, vis = hostFogVis()) {
  const sent = net.clientAssets(peerId) || new Set();
  const cl = net.clients.get(peerId), name = cl?.name;
  const tokens = state.tokens.filter((t) => seenBy(t, name, vis));
  if (cl) cl.seen = new Set(tokens.map((t) => t.id));
  const assets = [];
  const pack = (data) => {
    if (!data) return null;
    const key = hashStr(data);
    if (!sent.has(key)) { sent.add(key); assets.push({ key, data }); }
    return `#${key}`;
  };
  return {
    assets,
    state: {
      ...state,
      map: { ...playerMap(state.map), image: pack(state.map.image), marks: undefined },
      levels: state.levels.map((l) => ({ ...l, map: { ...playerMap(l.map), image: pack(l.map.image), marks: l.map.marks && { ...l.map.marks, pins: (l.map.marks.pins || []).filter((p) => !p.secret) } } })),
      tokens: tokens.map((t) => ({ ...t, img: pack(t.img) })),
      zones: playerZones(cl?.seen, vis),
      travel: travel ? travel.pack(pack) : state.travel,
      players: net.players,
      hostName: net.name,
    },
  };
}
function sendStateTo(id, vis) {
  const { assets, state: s } = packState(id, vis);
  for (const a of assets) net.sendTo(id, { t: 'asset', ...a });
  net.sendTo(id, { t: 'state', state: s });
}
function broadcastState() {
  const vis = hostFogVis();
  for (const id of net.clients.keys()) sendStateTo(id, vis);
}
// Рух фігурки — лише тим гравцям, які її бачать (решта дізнається, щойно вона вийде з туману, з наступним станом)
function netMove(msg, except = null) {
  for (const [id, c] of net.clients) if (id !== except && c.conn.open && (!c.seen || c.seen.has(msg.id))) c.conn.send(msg);
  scheduleBroadcast();
}
// Гравці не можуть підсунути у журнал довільний HTML — лишаємо тільки наше форматування
const cleanLogHtml = (html) => String(html).slice(0, 600).replace(/<(?!\/?(b|s|span)( class="det")?>)[^>]*>/g, '');

function onClientJoin(id, name) {
  toast(`🎮 ${name} приєднався до гри`);
  log(`🎮 ${esc(name)} приєднався до гри`, 'info');
  renderNet();
  renderTokenList();
  sendStateTo(id);
  scheduleBroadcast(); // інші гравці теж побачать оновлений список
}
function onClientLeave(id, name) {
  toast(`${name} вийшов із гри`);
  log(`🚪 ${esc(name)} вийшов із гри`, 'info');
  renderNet();
  renderTokenList();
  scheduleBroadcast();
}
function onClientMessage(id, name, msg) {
  if (msg.t === 'move') {
    const t = getToken(msg.id);
    if (!t || !(state.netFreeMove || t.owner === name)) return sendStateTo(id); // повертаємо як було
    const nx = clamp(msg.x | 0, 0, map.width - occ(t)), ny = clamp(msg.y | 0, 0, map.height - occ(t));
    const was = t.roof;
    if ('roof' in msg) t.roof = !!msg.roof && !!roofAt(board.roofs, nx, ny);
    const why = moveCheck(t, nx, ny, true);
    if (why) { t.roof = was; net.clients.get(id)?.conn.send({ t: 'deny', text: why }); return sendStateTo(id); }
    t.x = nx;
    t.y = ny;
    views.get(t.id)?.target.copy(tokenWorld(t));
    if (state.init.round) renderInit();
    netMove({ t: 'move', id: t.id, x: t.x, y: t.y, roof: !!t.roof }, id);
    checkKeys(t);
    checkStairs(t);
    checkFields(t);
    checkRoof(t);
    refreshFog(); // розвідане записуємо одразу, навіть якщо вкладка майстра у фоні
    save();
  } else if (msg.t === 'door') {
    const lvl = clamp(msg.level | 0, 0, state.levels.length - 1);
    useDoor(lvl, msg.idx | 0, name);
  } else if (msg.t === 'cast') {
    performCast(msg.req || {}, name);
  } else if (msg.t === 'tpatch') {
    const t = getToken(msg.id);
    if (t && (state.netFreeMove || t.owner === name)) applyTokenPatch(t, msg.patch || {}, !!msg.dropZones);
  } else if (msg.t === 'ping' || msg.t === 'ruler' || msg.t === 'draw' || msg.t === 'pin' || msg.t === 'pin-del' || msg.t === 'marks-clear') {
    onMarkMsg({ ...msg, by: name }, id);
  } else if (msg.t === 'zone-del') {
    const z = (state.zones || []).find((o) => o.id === msg.id);
    const c = z && getToken(z.casterId);
    if (c && (state.netFreeMove || c.owner === name)) removeZone(z.id);
  } else if (msg.t === 'hero') {
    receiveHero(id, name, msg.token);
  } else if (msg.t === 'roll') {
    // Кидає майстер. Від імені фігурки — лише своєї (або будь-якої, якщо майстер дозволив)
    const t = msg.tok ? getToken(msg.tok) : null, own = t && (state.netFreeMove || t.owner === name);
    let r = null;
    try {
      if (msg.kind === 'check' && own) r = rvCheck(t, String(msg.stat));
      else if (msg.kind === 'skill' && own) { const sk = (t.rv?.skills || []).find((x) => x.id === msg.skill); if (sk) r = rvSkillRoll(t, sk); }
      else if (!msg.kind && typeof msg.f === 'string' && msg.f.length <= 60) {
        const mode = ['adv', 'dis'].includes(msg.mode) ? msg.mode : 'normal';
        r = rollToLog(msg.f, mode, own ? t.name : name, String(msg.label || '').slice(0, 40));
      }
    } catch (e) { net.sendTo(id, { t: 'log', html: esc(e.message), cls: 'fail' }); }
    if (r && r.total != null) net.sendTo(id, { t: 'rolled', res: rollShape(r) });
  } else if (msg.t === 'chat') {
    deliverChat(name, id, String(msg.text || ''));
  }
}

// Чат: усім або пошепки (/ш Ім'я текст). Розсилає майстер; шепіт між гравцями майстер теж бачить
function parseChat(text, names) {
  const m = text.match(/^\/(ш|w|п|whisper)\s+(.+)$/i);
  if (!m) return { to: null, text };
  const rest = m[2], low = rest.toLowerCase();
  const to = [...names].sort((a, b) => b.length - a.length).find((n) => low.startsWith(`${n.toLowerCase()} `));
  return to ? { to, text: rest.slice(to.length + 1).trim() } : { to: '?', text: rest };
}
function deliverChat(from, fromId, raw) {
  const names = [net.name, ...net.players].filter((n) => n && n !== from);
  const { to, text } = parseChat(raw.trim().slice(0, 300), names);
  if (!text) return;
  const tell = (html) => (fromId ? net.sendTo(fromId, { t: 'log', html, cls: 'whisper' }) : logLocal(html, 'whisper'));
  if (!to) return log(`<b>${esc(from)}</b>: ${esc(text)}`, 'chat');
  if (to === '?') return tell(esc(tr('Кому шепнути? Напиши так: /ш Ім\'я текст')));
  const w = tr('пошепки');
  tell(`<b>${esc(from)}</b> → <b>${esc(to)}</b> (${w}): ${esc(text)}`);
  const line = `<b>${esc(from)}</b> → <b>${esc(to)}</b> (${w}): ${esc(text)}`;
  if (to === net.name) { if (fromId) logLocal(line, 'whisper'); return; }
  const toId = net.idByName(to);
  if (toId) net.sendTo(toId, { t: 'log', html: line, cls: 'whisper' });
  if (fromId) logLocal(line, 'whisper'); // майстер бачить і шепіт гравців між собою
}
function sendChat() {
  const inp = $('#chat-in'), text = inp.value.trim();
  if (!text || !net.role) return;
  inp.value = '';
  if (net.role === 'client') net.send({ t: 'chat', text: text.slice(0, 300) });
  else deliverChat(net.name || 'Майстер', null, text);
}
$('#chat-send').addEventListener('click', sendChat);
$('#chat-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });

// Код кімнати майстра пам'ятаємо: перезавантажив сторінку — кімната та сама, гравці повертаються самі
const HOST_KEY = 'kuznya-svitiv.net-host';
const savedHost = () => { try { const h = JSON.parse(localStorage.getItem(HOST_KEY) || 'null'); return h && Date.now() - h.t < 12 * 3600e3 ? h : null; } catch { return null; } };
async function hostRoom(auto = false) {
  const name = myNetName() || 'Майстер';
  netStatus(auto ? 'Відновлюю кімнату…' : 'Створюю кімнату…', 'busy');
  try {
    await net.host(name, savedHost()?.code);
    try { localStorage.setItem(HOST_KEY, JSON.stringify({ code: net.code, t: Date.now() })); } catch { /* нема сховища */ }
    state.netFreeMove = !!state.netFreeMove;
    netStatus('');
    renderNet();
    renderTokenList();
    log(auto ? `🌐 Відновлено кімнату ${net.code} — гравці під'єднаються самі` : `🌐 Кімнату ${net.code} створено. Надішли гравцям посилання.`, 'info');
  } catch (e) {
    netStatus(e.message, 'err');
  }
}
$('#net-host').addEventListener('click', () => hostRoom());
$('#net-players').addEventListener('click', (e) => {
  const b = e.target.closest('[data-kick]');
  if (!b || net.role !== 'host') return;
  const c = net.clients.get(b.dataset.kick);
  if (!c || !confirm(tr(`Прибрати «${c.name}» з гри? Повернутися з цього браузера вже не зможе.`))) return;
  net.kick(b.dataset.kick);
  log(`🚪 ${esc(c.name)} — ${tr('прибрано з гри')}`, 'info');
});
$('#net-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(roomLink()); toast('Посилання скопійовано — надішли його гравцям'); } catch { toast(roomLink()); }
});
$('#net-free-move').addEventListener('change', (e) => {
  state.netFreeMove = e.target.checked;
  save();
});

/* ----- Гравець ----- */
const assetCache = new Map();
let remoteSig = null;
let remotePlayers = [];
let remoteHostName = '';
const tokenSigs = new Map();
let applyChain = Promise.resolve();
let localProps3d = true;

function onHostMessage(msg) {
  if (msg.t === 'asset') assetCache.set(`#${msg.key}`, msg.data);
  else if (msg.t === 'state') applyChain = applyChain.then(() => applyRemoteState(msg.state)).catch((e) => console.error(e));
  else if (msg.t === 'move') {
    const t = getToken(msg.id);
    if (t && !(drag && drag.id === t.id)) {
      t.x = msg.x; t.y = msg.y;
      if ('roof' in msg) t.roof = !!msg.roof;
      views.get(t.id)?.target.copy(tokenWorld(t));
    }
  } else if (msg.t === 'log') log(cleanLogHtml(msg.html), ['crit', 'fail', 'chat', 'whisper', 'info', ''].includes(msg.cls) ? msg.cls : '');
  else if (msg.t === 'rolled' && msg.res) showRoll(msg.res);
  else if (msg.t === 'deny') toast(String(msg.text || '').slice(0, 120), true);
  else if (msg.t === 'fx') playFx(msg.fx || {});
  else if (msg.t === 'ping' || msg.t === 'ruler') showMark(msg);
}

const tokenSig = (t) => JSON.stringify([t.name, t.kind, t.icon, t.color, t.size, t.hp, t.maxHp, t.owner, t.img ? t.img.length : 0]);

async function applyRemoteState(s) {
  const unpack = (v) => (typeof v === 'string' && v.startsWith('#') ? assetCache.get(v) || null : v);
  remotePlayers = s.players || [];
  remoteHostName = s.hostName || '';
  s.tokens.forEach((t) => { t.img = unpack(t.img); });
  if (s.travel) s.travel.img = unpack(s.travel.img);
  s.props3d = localProps3d;
  delete s.players;
  delete s.hostName;
  if (Array.isArray(s.levels)) s.levels.forEach((l) => { l.map.image = unpack(l.map.image); });
  else s.map.image = unpack(s.map.image);
  ensureLevels(s);
  // Гравець бачить поверх, де стоїть його герой; інакше — той, що обрав сам
  const mine = s.tokens.find((t) => t.owner && t.owner === net.name);
  viewLevel = clamp(mine ? mine.level : viewLevel, 0, s.levels.length - 1);
  s.map = s.levels[viewLevel].map;
  const m = s.map;
  const sig = JSON.stringify([viewLevel, m.theme, m.width, m.height, m.seed, m.style, m.layout?.name, m.layout?.areas?.length,
    m.image ? hashStr(m.image) : '', m.cells ? hashStr(JSON.stringify([m.cells, m.props, m.heights, m.locks])) : '', m.taken?.length || 0]);
  state = { ...defaultState(), ...s };
  if (sig !== remoteSig) {
    const first = !remoteSig;
    remoteSig = sig;
    await buildMap(first);
  } else {
    board.setWallHeight(state.wallHeight);
    board.setGridVisible(state.grid);
    board.setDoorState(m.doors || {}, map.locks || {});
  }
  const ids = new Set(state.tokens.map((t) => t.id));
  for (const id of [...views.keys()]) if (!ids.has(id)) { removeTokenView(id); tokenSigs.delete(id); }
  for (const t of state.tokens) {
    const sigT = tokenSig(t);
    if (!views.has(t.id) || tokenSigs.get(t.id) !== sigT) {
      tokenSigs.set(t.id, sigT);
      upsertTokenView(t);
    } else if (!(drag && drag.id === t.id)) {
      views.get(t.id).target.copy(tokenWorld(t));
    }
  }
  syncLevelTokens();
  renderLevels();
  if (selectedId && !getToken(selectedId)) selectedId = null;
  renderInit();
  renderNet();
  fogRev++;
  renderZones();
  renderMarks();
  renderSpellPanel();
  travel?.sync();
}

async function joinRoom(code) {
  const name = myNetName();
  if (!name) { netStatus('Спершу введи своє ім\'я в грі', 'err'); $('#net-name').focus(); return; }
  if (!code) { netStatus('Введи код кімнати від майстра', 'err'); return; }
  netStatus('Під\'єднуюсь до майстра…', 'busy');
  localProps3d = state.props3d !== false;
  try {
    await net.join(code, name);
    netStatus('');
    remoteSig = null;
    tokenSigs.clear();
    [...views.keys()].forEach(removeTokenView);
    renderNet();
    showTab('scene');
    toast(`Ти в грі! Кімната ${net.code}`);
  } catch (e) {
    net.leave();
    netStatus(e.message, 'err');
  }
}
$('#net-join').addEventListener('click', () => joinRoom($('#net-code').value.trim()));
$('#net-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(e.target.value.trim()); });

async function backToOwnScene() {
  remoteSig = null;
  tokenSigs.clear();
  await loadScene({ ...defaultState(), ...((await store.load()) || {}) });
}
function onNetClosed(reason) {
  toast(reason, true);
  netStatus(reason, 'err');
  renderNet();
  backToOwnScene();
}
$('#net-leave').addEventListener('click', async () => {
  const wasClient = net.role === 'client';
  if (net.role === 'host' && !confirm('Завершити гру? Усі гравці від\'єднаються.')) return;
  if (net.role === 'host') try { localStorage.removeItem(HOST_KEY); } catch { /* нема сховища */ }
  net.leave();
  renderNet();
  renderTokenList();
  if (wasClient) await backToOwnScene();
  netStatus('');
});

// Хто може рухати фігурку: майстер — будь-яку, гравець — свою (або всі, якщо майстер дозволив)
function canMove(t) {
  if (net.role !== 'client') return true;
  return !!t && (state.netFreeMove || t.owner === net.name);
}

/* ----- Хід гравця: крізь стіни й зачинені двері не пройти, у бою — лише у свій хід і на свою швидкість ----- */
// Відстань у клітинках найкоротшим шляхом (діагональ — теж 5 фт, як у правилах 2024); Infinity — не дійти
function walkCells(t, from, to, cap = 60) {
  const lv = t.level ?? 0, g = levelGrid(lv);
  if (!g?.cells || t.roof) return Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
  const W = g.width, H = g.height, s = occ(t), doors = (state.levels[lv]?.map || state.map)?.doors || {};
  const open1 = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    const i = y * W + x, c = g.cells[i];
    return WALKABLE.has(c) && !(c === T.DOOR && !doors[i]?.o);
  };
  const ok = (x, y) => { for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (!open1(x + i, y + j)) return false; return true; };
  if (from.x === to.x && from.y === to.y) return 0;
  if (!ok(to.x, to.y)) return Infinity;
  const dist = new Map([[from.y * W + from.x, 0]]), q = [from];
  for (let h = 0; h < q.length; h++) {
    const c = q[h], d = dist.get(c.y * W + c.x);
    if (d >= cap) break;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = c.x + dx, y = c.y + dy, k = y * W + x;
      if (dist.has(k) || !ok(x, y)) continue;
      if (dx && dy && (!ok(c.x + dx, c.y) || !ok(c.x, c.y + dy))) continue; // не протиснутись крізь ріг стіни
      if (x === to.x && y === to.y) return d + 1;
      dist.set(k, d + 1);
      q.push({ x, y });
    }
  }
  return Infinity;
}
const SPEED0 = ['grappled', 'restrained', 'paralyzed', 'stunned', 'unconscious', 'petrified'];
function speedFt(t) {
  if ((t.conds || []).some((c) => SPEED0.includes(c.id))) return 0;
  const ex = (t.conds || []).find((c) => c.id === 'exhaustion')?.lvl || 0;
  return Math.max(0, (+t.speed || 30) - 5 * ex);
}
// Звідки фігурка почала свій хід (запам'ятовуємо при першому русі в цьому ході)
function turnMv(t, keep) {
  const init = state.init, key = `${init.round}:${init.turn}`;
  if (init.mv?.id === t.id && init.mv.key === key) return init.mv;
  const mv = { id: t.id, key, x: t.x, y: t.y, dash: false };
  if (keep) init.mv = mv;
  return mv;
}
// null — можна; інакше пояснення, чому ні
function moveCheck(t, nx, ny, keep) {
  const init = state.init, inFight = init.round > 0 && init.order.includes(t.id);
  if (inFight) {
    const cur = init.order[init.turn];
    if (cur !== t.id) return `${tr('Зараз хід')}: ${getToken(cur)?.name || '—'}`;
    if (!isRev()) {
      const mv = turnMv(t, keep), max = speedFt(t) * (mv.dash ? 2 : 1);
      const d = walkCells(t, mv, { x: nx, y: ny }, Math.ceil(max / 5) + 1) * 5;
      if (d === Infinity && walkCells(t, { x: t.x, y: t.y }, { x: nx, y: ny }) === Infinity) return tr('Туди не пройти: стіна чи зачинені двері');
      if (d > max) return max ? `${tr('Не вистачає швидкості')}: ${max} ${tr('фт за хід')}${mv.dash ? '' : ` (${tr('ривок — попроси майстра')})`}` : tr('Швидкість 0 — фігурка не може рухатись');
      return null;
    }
  }
  return walkCells(t, { x: t.x, y: t.y }, { x: nx, y: ny }) === Infinity ? tr('Туди не пройти: стіна чи зачинені двері') : null;
}
// Скільки футів пройдено в цьому ході (для списку ініціативи)
function moveUsed(t) {
  const mv = turnMv(t, false);
  const d = walkCells(t, mv, { x: t.x, y: t.y });
  return { used: d === Infinity ? '?' : d * 5, max: speedFt(t) * (mv.dash ? 2 : 1), dash: mv.dash };
}

/* ================= 🗺️ Нова локація: перемикач Генератор / ШІ / Картинка ================= */
const LM_KEY = 'kuznya-svitiv.locmode';
function setLocMode(m) {
  if (!['gen', 'ai', 'img'].includes(m)) m = 'gen';
  document.querySelectorAll('#loc-mode [data-lm]').forEach((b) => b.classList.toggle('on', b.dataset.lm === m));
  document.querySelectorAll('.loc-new .lm').forEach((el) => el.classList.toggle('hidden', el.dataset.lm !== m));
  try { localStorage.setItem(LM_KEY, m); } catch { /* нема сховища */ }
}
$('#loc-mode').addEventListener('click', (e) => { const b = e.target.closest('[data-lm]'); if (b) setLocMode(b.dataset.lm); });
try { setLocMode(localStorage.getItem(LM_KEY)); } catch { setLocMode('gen'); }

/* ================= Вкладки меню ================= */
const TAB_KEY = 'kuznya-svitiv.tab';
function showTab(name) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  document.body.dataset.tab = name; // колір-емаль розділу «книги» (theme.css)
  document.querySelectorAll('#sidebar section[data-tab]').forEach((s) => s.classList.toggle('tab-on', s.dataset.tab === name));
  $('#sidebar').scrollTop = 0;
  // Інструмент редактора (пензель, предмет, ✥ «Позиція»…) вимикається, коли йдемо з його вкладки
  if (editTool && !$('#edit-tools').closest('section[data-tab]')?.classList.contains('tab-on')) setEditTool(editTool);
  try { localStorage.setItem(TAB_KEY, name); } catch { /* нема сховища */ }
}
// 📱 На телефоні меню — нижня шторка: повторний дотик до вкладки або ▾ згортає її, лишаючи більше місця карті
const isPhone = () => matchMedia('(max-width: 760px)').matches;
function setSideMin(on) {
  document.body.classList.toggle('side-min', on);
  $('#side-toggle').firstChild.textContent = on ? '▴' : '▾';
  $('#side-toggle span').textContent = on ? 'Меню' : 'Карта';
}
$('#side-toggle').addEventListener('click', (e) => { e.stopPropagation(); setSideMin(!document.body.classList.contains('side-min')); });
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !b.dataset.tab) return;
  if (isPhone()) {
    if (b.classList.contains('on') && !document.body.classList.contains('side-min')) return setSideMin(true);
    setSideMin(false);
  }
  showTab(b.dataset.tab);
});
// Шторку можна потягти: угору за вкладки — відкрити, вниз — сховати
{
  let y0 = null;
  const bar = $('#tabs');
  bar.addEventListener('touchstart', (e) => { y0 = isPhone() ? e.touches[0].clientY : null; }, { passive: true });
  bar.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    const dy = e.touches[0].clientY - y0;
    if (Math.abs(dy) > 28) { setSideMin(dy > 0); y0 = null; }
  }, { passive: true });
}
let startTab = 'map';
try { startTab = localStorage.getItem(TAB_KEY) || 'map'; } catch { /* нема сховища */ }
// Швидкі пункти з іконки застосунку: ?tab=fight&dice=1, ?tab=heroes&new=1
const appQ = new URLSearchParams(location.search);
if (appQ.get('tab') && document.querySelector(`#tabs button[data-tab="${CSS.escape(appQ.get('tab'))}"]`)) startTab = appQ.get('tab');
showTab(startTab);
if (appQ.get('dice')) setTimeout(() => { $('#dice-panel')?.classList.remove('collapsed'); $('#dice-formula')?.focus(); }, 300);
if (appQ.get('new') && startTab === 'heroes') setTimeout(() => $('#hero-new')?.click(), 600);
if (appQ.get('tab')) history.replaceState(null, '', location.pathname + (appQ.get('room') ? `?room=${encodeURIComponent(appQ.get('room'))}` : ''));

// 📲 Застосунок: офлайн-кеш (sw.js) і кнопка встановлення
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => { /* без офлайну */ });
}
{
  let installEv = null;
  const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (standalone) $('#app-done')?.classList.remove('hidden');
  else if (ios) $('#app-ios')?.classList.remove('hidden');
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEv = e; $('#app-install')?.classList.remove('hidden'); });
  window.addEventListener('appinstalled', () => { $('#app-install')?.classList.add('hidden'); $('#app-done')?.classList.remove('hidden'); });
  $('#app-install')?.addEventListener('click', async () => {
    if (!installEv) return;
    installEv.prompt();
    await installEv.userChoice.catch(() => null);
    installEv = null; $('#app-install')?.classList.add('hidden');
  });
}
// Під час бою зручно одразу бачити ініціативу
$('#init-roll').addEventListener('click', () => showTab('fight'));

// Згортання панелі кубиків
const DICE_KEY = 'kuznya-svitiv.dice-collapsed';
function setDiceCollapsed(on) {
  $('#dice-panel').classList.toggle('collapsed', on);
  $('#dice-toggle').textContent = on ? '▴' : '▾';
  try { localStorage.setItem(DICE_KEY, on ? '1' : ''); } catch { /* нема сховища */ }
}
$('#dice-toggle').addEventListener('click', () => setDiceCollapsed(!$('#dice-panel').classList.contains('collapsed')));
try {
  const v = localStorage.getItem(DICE_KEY);
  setDiceCollapsed(v === '1' || matchMedia('(max-width: 760px)').matches); // на телефоні кубики спершу згорнуті
} catch { /* нема сховища */ }

/* ================= 🎵 Автомузика ================= */
const music = new Music();
const MUSIC_KEY = 'kuznya-svitiv.music';
let musicPrefs = { on: false, volume: 0.5 };
try { musicPrefs = { ...musicPrefs, ...JSON.parse(localStorage.getItem(MUSIC_KEY) || '{}') }; } catch { /* нема сховища */ }
music.setVolume(musicPrefs.volume);
const saveMusicPrefs = () => { try { localStorage.setItem(MUSIC_KEY, JSON.stringify(musicPrefs)); } catch { /* нема сховища */ } };

// Характер музики: стиль карти (якщо особливий), інакше тема локації
function musicFlavor() {
  if (travel?.on) return travel.flavor();
  const st = state.map.style;
  if (st && st !== 'classic' && FLAVORS[st]) return st;
  const th = map?.theme || state.map.theme;
  return FLAVORS[th] ? th : 'dungeon';
}
function musicMood() {
  const m = state.musicMood || 'auto';
  if (m !== 'auto') return m;
  return state.init?.round ? 'combat' : 'explore';
}
function syncMusic() {
  music.setScene(musicFlavor(), musicMood());
  $('#music-now').textContent = music.on ? `Грає: ${music.label}` : `Буде: ${music.label}`;
  $('#music-btn').classList.toggle('on', music.on);
}
function setMusicOn(on) {
  if (!music.setEnabled(on)) return toast('Браузер не підтримує Web Audio', true);
  musicPrefs.on = on;
  saveMusicPrefs();
  $('#music-toggle').textContent = on ? '⏸ Вимкнути' : '▶ Увімкнути';
  syncMusic();
}
function toggleMusicPop(show = $('#music-pop').classList.contains('hidden')) {
  $('#music-pop').classList.toggle('hidden', !show);
  if (show) renderMusicPop();
}
function renderMusicPop() {
  const sel = $('#music-mood');
  if (!sel.options.length) sel.innerHTML = Object.entries(MOODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  sel.value = state.musicMood || 'auto';
  sel.disabled = net.role === 'client';
  sel.title = sel.disabled ? 'Настрій обирає майстер' : '';
  $('#music-vol').value = musicPrefs.volume;
  syncMusic();
}
$('#music-btn').addEventListener('click', () => toggleMusicPop());
$('#music-close').addEventListener('click', () => toggleMusicPop(false));
$('#music-toggle').addEventListener('click', () => setMusicOn(!music.on));
$('#music-vol').addEventListener('input', (e) => {
  musicPrefs.volume = +e.target.value;
  music.setVolume(musicPrefs.volume);
  saveMusicPrefs();
});
$('#music-mood').addEventListener('change', (e) => {
  if (net.role === 'client') return;
  state.musicMood = MOODS[e.target.value] ? e.target.value : 'auto';
  syncMusic();
  save();
});
// Браузер дозволяє звук лише після дії користувача: якщо музика була увімкнена — вмикаємо з першим кліком
if (musicPrefs.on) {
  const resume = () => { window.removeEventListener('pointerdown', resume, true); if (musicPrefs.on && !music.on) setMusicOn(true); };
  window.addEventListener('pointerdown', resume, true);
}
setInterval(() => {
  syncMusic();
  if (!$('#music-pop').classList.contains('hidden')) $('#music-mood').value = state.musicMood || 'auto';
}, 1000);

/* ================= Старт ================= */
syncMapForm();
// Моделі з Blender вантажаться у фоні; щойно готові — перебудовуємо карту з ними
loadPropModels().then((ok) => { fillPropModels(); if (ok && board.props3d) buildMap(false); });
onKitLoaded(() => { if (board.props3d && state.map.theme !== 'image') buildMap(false); });
await buildMap(true);
state.tokens.forEach(upsertTokenView);
renderInit();
if (bootDemo) setupDemo();
else if (!state.tokens.length) log('Ласкаво просимо! Згенеруй локацію зліва й додай персонажів 🎲', 'info');

/* ================= 🧭 Режим подорожі ================= */
var travel = null;
travel = createTravel({
  stage,
  getState: () => state,
  isHost: () => net.role !== 'client',
  isRev: () => isRev(),
  save,
  log,
  toast,
  heroes: () => state.tokens.filter(isHero),
  roll: (n) => 1 + Math.floor(Math.random() * n),
  // Довгий відпочинок у дорозі: хіти й сили повертаються, якщо герой не виснажений голодом чи спрагою
  onRest(hs, weak, quiet) {
    const bad = new Set(weak.map((h) => h.id));
    for (const h of hs) {
      if (bad.has(h.id)) continue;
      h.hp = h.maxHp;
      if (isRev()) revRest(h); else h.slotsUsed = [];
      const ex = (h.conds || []).find((c) => c.id === 'exhaustion');
      if (ex) { if (ex.lvl > 1) ex.lvl--; else h.conds = h.conds.filter((c) => c !== ex); }
      refreshLabel(h);
    }
    if (!quiet) log(`🌙 Довгий відпочинок: сили відновлено${weak.length ? ` — крім ${weak.map((h) => esc(h.name)).join(', ')} (голод чи спрага)` : ''}`, 'info');
    renderInit();
  },
  onMode() { syncMusic(); },
  // Минає час (дорога, ночівля): у Реверсі їжа в книгах героїв псується
  onHours(h) {
    if (!isRev()) return;
    for (const t of state.tokens.filter(isHero)) {
      const bad = revPassDays(t, h / 24);
      if (bad.length) log(`🤢 ${esc(t.name)}: зіпсувалось — ${bad.map(esc).join(', ')}`, 'info');
    }
    renderRvPanel();
  },
  // 🚪 Увійти в місце з мапи світу: генеруємо його на сцені (те саме місце — те саме зерно)
  async enterPlace(m, bk) {
    if (!confirm(tr(`Згенерувати «${m.name}» на сцені? Поточна карта цього поверху зміниться (збережи її в бібліотеку, якщо потрібна).`))) return;
    const style = { snow: 'frozen', desert: 'desert', swamp: 'swamp', wood: 'elven' }[bk] || 'classic';
    const seed = `${m.name}-${m.id}`;
    const cityKind = ['capital', 'city', 'town', 'village'].includes(m.kind) ? m.kind : { '🏰': 'city', '🏘️': 'village' }[m.icon];
    travel.setMode(false);
    await newLocation();
    if (cityKind) {
      const [w, h] = CITY_SIZE[cityKind];
      state.map = { theme: 'city', width: w, height: h, seed, image: null, style, city: { kind: cityKind, walls: ['city', 'capital'].includes(cityKind), river: !!m.river, relief: bk === 'hills' ? 'hills' : 'flat' } };
    } else {
      const theme = { '🍺': 'tavern', '🕳️': 'cave', '🐉': 'cave', '🏚️': 'dungeon', '⛩️': 'dungeon', '🗿': 'forest', '⛺': 'forest', '🌲': 'forest', '⛰️': 'cave' }[m.icon]
        || (m.kind === 'cave' ? 'cave' : m.kind === 'ruins' ? 'dungeon' : ['mount', 'hills'].includes(bk) ? 'cave' : 'forest');
      const [w, h] = { tavern: [24, 18], forest: [40, 28], cave: [36, 26], dungeon: [36, 24] }[theme];
      state.map = { theme, width: w, height: h, seed, image: null, style };
    }
    resetFog();
    toast(`🚪 ${m.name}…`);
    await new Promise((r) => setTimeout(r, 30));
    await buildMap(true);
    if (state.map.theme === 'city') { map.cityName = m.name; cityLayout(); renderLore(); renderCityInfo(); }
    relocateTokens();
    syncMapForm();
    log(`🚪 Загін прибуває: <b>${esc(m.name)}</b>${state.map.theme === 'city' ? '' : ` (${esc(THEMES[state.map.theme] || '')})`}`, 'info');
    save();
  },
});
travel.sync();
if (net.role !== 'client' && state.travel?.mode) travel.setMode(true);
document.addEventListener('keydown', (e) => {
  if ((e.key === 'j' || e.key === 'J' || e.key === 'о' || e.key === 'О') && !e.ctrlKey && !e.metaKey && !e.target.closest('input, textarea, select, [contenteditable]')) travel.setMode(!travel.on);
});

// Вхід за посиланням від майстра: ...?room=KZ-XXXX
const roomParam = new URLSearchParams(location.search).get('room');
if (!roomParam && !bootDemo && savedHost()) hostRoom(true);
if (roomParam) {
  showTab('scene');
  $('#net-code').value = roomParam;
  if ($('#net-name').value.trim()) joinRoom(roomParam);
  else { netStatus('Введи своє ім’я в грі й натисни «Увійти»'); $('#net-name').focus(); }
}

/* ---------------- 📍 Позначки на столі (як у Roll20 / Foundry / Owlbear): пінг, лінійка, маркер, шпильки ---------------- */
let markTool = null, markDrag = null, rulerSent = 0;
const markBar = $('#mark-bar');
const myMarkName = () => (net.role === 'none' || !net.role ? '' : myNetName() || (net.role === 'host' ? 'Майстер' : ''));
const markColor = () => parseInt(($('#mark-color').value || '#ffd23f').slice(1), 16);
const lvMarks = (lv = viewLevel) => (state.levels[lv].map.marks ||= { draw: [], pins: [] }); // позначки живуть разом із картою: нова карта — чисто
function markH(x, z) { return (board.hasElev ? board.cellElev(Math.floor(x + map.width / 2), Math.floor(z + map.height / 2)) : 0) + (board.yOff || 0); }
function markPoint(e) {
  setRay(e);
  const p = new THREE.Vector3();
  return rayGround(p) ? p : null;
}
// Центр клітинки під точкою — лінійка міряє від клітинки до клітинки
const snapCell = (p) => new THREE.Vector3(Math.floor(p.x + map.width / 2) - map.width / 2 + 0.5, 0, Math.floor(p.z + map.height / 2) - map.height / 2 + 0.5);
function rulerText(a, b) {
  const dx = Math.abs(Math.round(b.x - a.x)), dy = Math.abs(Math.round(b.z - a.z));
  const cells = Math.max(dx, dy); // правила 5e: діагональ теж 5 футів
  return `${cells * 5} ${tr('фт')} · ${cells} ${tr('кл.')}`;
}
function setMarkTool(t) {
  markTool = markTool === t ? null : t;
  for (const b of markBar.querySelectorAll('[data-mark]')) b.classList.toggle('on', b.dataset.mark === markTool);
  stage.classList.toggle('marking', !!markTool);
  if (markTool) {
    const tip = { ping: 'Клікни на карту — усі побачать позначку', ruler: 'Тягни від клітинки до клітинки', draw: 'Малюй мишкою або пальцем', pin: 'Клікни на карту, щоб залишити нотатку' }[markTool];
    if (tip) toast(tr(tip));
  }
}
markBar.addEventListener('pointerdown', (e) => e.stopPropagation());
markBar.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mark]');
  if (!b) return;
  if (b.dataset.mark === 'clear') return clearMarks();
  setMarkTool(b.dataset.mark);
});

// Показати пінг / лінійку (і свої, і чужі)
function showMark(m) {
  if ((m.lv ?? 0) !== viewLevel) return;
  if (m.t === 'ping') {
    const p = new THREE.Vector3(m.x, markH(m.x, m.z), m.z);
    marks.ping(p, m.c ?? 0xffd23f, m.name || '');
  } else if (m.t === 'ruler') {
    const id = m.name || 'me';
    if (m.end) return marks.fadeRuler(id, 2.5);
    const a = new THREE.Vector3(m.a[0], markH(m.a[0], m.a[1]), m.a[1]), b = new THREE.Vector3(m.b[0], markH(m.b[0], m.b[1]), m.b[1]);
    marks.ruler(id, a, b, m.c ?? 0xffd23f, (m.name ? m.name + ': ' : '') + rulerText(a, b));
  }
}
// Надіслати свою позначку: гравець — майстрові, майстер — усім
function sendMark(m) {
  m.lv = viewLevel;
  if (net.role === 'client') net.send(m);
  else if (net.role === 'host') onMarkMsg({ ...m, by: myMarkName() }, null);
  else onMarkMsg({ ...m, by: '' }, null);
}
// Майстер приймає позначку (свою чи гравця), зберігає малюнки й шпильки, роздає пінги й лінійки
function onMarkMsg(m, fromId) {
  const lv = clamp(m.lv | 0, 0, state.levels.length - 1), dm = !m.by || m.by === myMarkName();
  if (m.t === 'ping' || m.t === 'ruler') {
    const out = { t: m.t, lv, x: +m.x, z: +m.z, a: m.a, b: m.b, end: m.end, name: m.by, c: m.by ? nameColor(m.by) : m.c };
    if (net.role === 'host') net.broadcast(out, fromId);
    if (fromId != null || m.t === 'ping' || (m.t === 'ruler' && fromId == null)) showMark({ ...out, name: fromId == null ? (m.t === 'ruler' ? '' : m.by) : m.by });
    return;
  }
  const mk = lvMarks(lv);
  if (m.t === 'draw' && Array.isArray(m.d?.pts) && m.d.pts.length >= 4) {
    mk.draw.push({ pts: m.d.pts.slice(0, 2000).map((v) => Math.round(+v * 100) / 100), c: (+m.d.c >>> 0) & 0xffffff, w: clamp(+m.d.w || 0.1, 0.04, 0.4), by: m.by || '' });
    if (mk.draw.length > 300) mk.draw.shift();
  } else if (m.t === 'pin' && m.p) {
    mk.pins.push({ id: uid(), x: +m.p.x, z: +m.p.z, text: String(m.p.text || '').slice(0, 120), secret: dm && !!m.p.secret, by: m.by || '' });
  } else if (m.t === 'pin-del') {
    const i = mk.pins.findIndex((p) => p.id === m.id && (dm || p.by === m.by));
    if (i >= 0) mk.pins.splice(i, 1);
  } else if (m.t === 'marks-clear') {
    mk.draw = dm ? [] : mk.draw.filter((d) => d.by !== m.by);
  } else return;
  if (lv === viewLevel) renderMarks();
  save();
}
function renderMarks() {
  const mk = state.levels?.[viewLevel]?.map?.marks || { draw: [], pins: [] };
  marks.render(mk.draw || [], mk.pins || [], { dm: net.role !== 'client', heightAt: markH });
}
function clearMarks() {
  const mine = (lvMarks().draw || []).filter((d) => net.role !== 'client' || d.by === myMarkName()).length;
  if (!mine) return toast(tr('Немає малюнків, які можна стерти'));
  sendMark({ t: 'marks-clear' });
  toast(tr(net.role === 'client' ? 'Твої малюнки стерто' : 'Малюнки на цьому поверсі стерто'));
}
async function addPin(p) {
  const text = prompt(tr('Текст нотатки на карті:'), '');
  if (!text?.trim()) return;
  const secret = net.role !== 'client' && confirm(tr('Сховати від гравців? (OK — бачить лише майстер)'));
  sendMark({ t: 'pin', p: { x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, text: text.trim(), secret } });
}
function pinUnder(e) {
  setRay(e);
  const h = raycaster.intersectObjects(marks.pinObjs || [], true)[0];
  let o = h?.object;
  while (o && !o.userData.pin) o = o.parent;
  return o?.userData.pin || null;
}

stage.addEventListener('pointerdown', (e) => {
  if (e.target !== renderer.domElement || e.button !== 0) return;
  const tool = e.altKey ? 'ping' : markTool;
  if (!tool || casting || fieldPlacing) return;
  e.stopPropagation(); e.preventDefault();
  const p = markPoint(e);
  if (!p) return;
  if (tool === 'ping') {
    sendMark({ t: 'ping', x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, c: markColor() });
  } else if (tool === 'ruler') {
    const a = snapCell(p);
    markDrag = { tool, a, b: a.clone() };
  } else if (tool === 'draw') {
    markDrag = { tool, pts: [p.x, p.z] };
  } else if (tool === 'pin') {
    const pin = pinUnder(e);
    if (pin) {
      if (net.role === 'client' && pin.by !== myMarkName()) return toast(tr('Цю нотатку може прибрати лише її автор або майстер'), true);
      if (confirm(tr('Прибрати нотатку?') + `\n«${pin.text}»`)) sendMark({ t: 'pin-del', id: pin.id });
      return;
    }
    addPin(p);
  }
}, true);
window.addEventListener('pointermove', (e) => {
  if (!markDrag) return;
  const p = markPoint(e);
  if (!p) return;
  if (markDrag.tool === 'ruler') {
    const b = snapCell(p);
    if (b.distanceTo(markDrag.b) < 0.01) return;
    markDrag.b = b;
    const m = { t: 'ruler', a: [markDrag.a.x, markDrag.a.z], b: [b.x, b.z], c: markColor(), lv: viewLevel };
    showMark({ ...m, name: '' });
    // Іншим — не частіше ніж 10 разів на секунду
    const now = performance.now();
    if (net.role !== 'none' && net.role && now - rulerSent > 100) { rulerSent = now; if (net.role === 'client') net.send(m); else net.broadcast({ ...m, name: myMarkName(), c: nameColor(myMarkName()) }); }
  } else {
    const pts = markDrag.pts, lx = pts[pts.length - 2], lz = pts[pts.length - 1];
    if (Math.hypot(p.x - lx, p.z - lz) < 0.12) return;
    pts.push(p.x, p.z);
    marks.ruler('draw-preview', new THREE.Vector3(lx, markH(lx, lz), lz), new THREE.Vector3(p.x, markH(p.x, p.z), p.z), markColor(), '…');
    // Живий попередній малюнок — просто перемальовуємо все з тимчасовою лінією
    const mk = state.levels[viewLevel].map.marks || { draw: [], pins: [] };
    marks.render([...(mk.draw || []), { pts, c: markColor(), w: 0.1 }], mk.pins || [], { dm: net.role !== 'client', heightAt: markH });
    marks.clearRuler('draw-preview');
  }
}, true);
window.addEventListener('pointerup', () => {
  if (!markDrag) return;
  const d = markDrag;
  markDrag = null;
  if (d.tool === 'ruler') {
    marks.fadeRuler('me', 2.5);
    const m = { t: 'ruler', end: true, lv: viewLevel };
    if (net.role === 'client') net.send(m); else if (net.role === 'host') net.broadcast({ ...m, name: myMarkName() });
  } else if (d.pts.length >= 4) sendMark({ t: 'draw', d: { pts: d.pts, c: markColor(), w: 0.1 } });
  else renderMarks();
}, true);
window.addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea, [contenteditable]') || e.ctrlKey || e.metaKey || e.altKey || (editTool === 'move' && gizmoSel)) return;
  const k = e.key.toLowerCase();
  if (k === 'r' || k === 'к') setMarkTool('ruler');
  else if (k === 'd' || k === 'в') setMarkTool('draw');
  else if (k === 'escape' && markTool) setMarkTool(markTool);
});

// Стіл готовий: вітрина може його відкрити (або одразу, якщо прийшли за ?demo)
if (window.kzWelcome?.active) window.kzWelcome.ready(startDemo, !!savedScene);
else if (bootDemo) startDemo('demo');
if (/[?&](demo|welcome)\b/.test(location.search)) history.replaceState(null, '', location.pathname);
