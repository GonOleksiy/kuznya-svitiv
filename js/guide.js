// 📖 Книжечка-гайд: як користуватися Кузнею Світів і основи D&D для новачків.
// Тексти одразу трьома мовами (переклад на льоту тут не потрібен — блок позначено data-no-tr).
import { lang } from './i18n.js';

const L = (uk, ru, en) => (lang === 'ru' ? ru : lang === 'en' ? en : uk);

const CH = () => [
  ['start', '⚒', L('З чого почати', 'С чего начать', 'Getting started'), L(`
    <p><b>Кузня Світів</b> — віртуальний стіл для настільних рольових ігор: 3D-карта, фігурки, кубики, бій, магія й музика. Усе працює просто в браузері, без встановлення.</p>
    <h5>Майстру (ДМ)</h5>
    <ol><li>Вкладка <b>🗺️ Карта</b> → «Нова локація»: обери розмір і стиль, натисни генератор — підземелля, ліс, таверна чи печера з'являться одразу.</li>
    <li>Підправ карту інструментами редактора (пензель, двері, предмети, туман).</li>
    <li>Вкладка <b>🌐 Гра</b> → «Створити кімнату», надішли гравцям посилання.</li>
    <li>Постав монстрів із <b>📚 Бібліотеки</b>, героїв — із <b>📜 Героїв</b>, кинь ініціативу у <b>⚔️ Бою</b>.</li></ol>
    <h5>Гравцю</h5>
    <ol><li>Відкрий посилання від майстра й впиши своє ім'я.</li>
    <li>Вкладка <b>📜 Герої</b> → «Новий герой»: збери персонажа крок за кроком.</li>
    <li>Натисни <b>📨 Надіслати майстру</b> — фігурка з'явиться на карті.</li></ol>
    <p class="gd-tip">💡 Усе зберігається в цьому браузері автоматично. Щоб перенести на інший комп'ютер — «Експорт» у вкладці «Гра».</p>`, `
    <p><b>Кузница Миров</b> — виртуальный стол для настольных ролевых игр: 3D-карта, фигурки, кубики, бой, магия и музыка. Всё работает прямо в браузере, без установки.</p>
    <h5>Мастеру (ДМ)</h5>
    <ol><li>Вкладка <b>🗺️ Карта</b> → «Новая локация»: выбери размер и стиль, нажми генератор — подземелье, лес, таверна или пещера появятся сразу.</li>
    <li>Подправь карту инструментами редактора (кисть, двери, предметы, туман).</li>
    <li>Вкладка <b>🌐 Игра</b> → «Создать комнату», отправь игрокам ссылку.</li>
    <li>Поставь монстров из <b>📚 Библиотеки</b>, героев — из <b>📜 Героев</b>, брось инициативу в <b>⚔️ Бою</b>.</li></ol>
    <h5>Игроку</h5>
    <ol><li>Открой ссылку от мастера и впиши своё имя.</li>
    <li>Вкладка <b>📜 Герои</b> → «Новый герой»: собери персонажа шаг за шагом.</li>
    <li>Нажми <b>📨 Отправить мастеру</b> — фигурка появится на карте.</li></ol>
    <p class="gd-tip">💡 Всё сохраняется в этом браузере автоматически. Чтобы перенести на другой компьютер — «Экспорт» во вкладке «Игра».</p>`, `
    <p><b>World Forge</b> is a virtual table for tabletop role-playing games: a 3D map, tokens, dice, combat, magic and music. Everything runs right in your browser, with nothing to install.</p>
    <h5>For the GM (DM)</h5>
    <ol><li><b>🗺️ Map</b> tab → “New location”: pick a size and style, press a generator — a dungeon, forest, tavern or cave appears at once.</li>
    <li>Touch up the map with the editor tools (brush, doors, objects, fog).</li>
    <li><b>🌐 Game</b> tab → “Create room”, send your players the link.</li>
    <li>Place monsters from the <b>📚 Library</b> and heroes from <b>📜 Heroes</b>, then roll initiative in <b>⚔️ Combat</b>.</li></ol>
    <h5>For players</h5>
    <ol><li>Open the GM's link and enter your name.</li>
    <li><b>📜 Heroes</b> tab → “New hero”: build your character step by step.</li>
    <li>Press <b>📨 Send to GM</b> — your token appears on the map.</li></ol>
    <p class="gd-tip">💡 Everything is saved in this browser automatically. To move it to another computer, use “Export” on the “Game” tab.</p>`)],

  ['map', '🗺', L('Карта й редактор', 'Карта и редактор', 'Map and editor'), L(`
    <p>Карту можна <b>згенерувати</b> (🎲), описати словами для <b>ШІ</b> (✨) або завантажити свою <b>картинку</b> (🖼️).</p>
    <h5>Інструменти редактора</h5>
    <ul><li><b>Пензель і гумка</b> — малюй підлогу, стіни, воду, траву. Галочка «Обнести стенами» сама будує кімнату.</li>
    <li><b>Двері й вікна</b> — клік по стіні. Двері відкриваються кліком, бувають замкнені на ключ (4 кольори).</li>
    <li><b>Земля</b> — пагорби, низини, тераси.</li>
    <li><b>Предмет</b> — меблі, декор, дерева (понад 360 моделей). <b>Позиція</b> — пересунути, повернути, змінити розмір (G / R / S).</li>
    <li><b>Сходи</b> — перехід на інший поверх; поверхи перемикаються збоку від карти.</li>
    <li><b>Копіювати / Вставити</b> — перенести ділянку з будівлями (з поворотом і віддзеркаленням).</li>
    <li><b>ШІ-пензель</b> — виділи область і опиши, що там має бути.</li>
    <li><b>Туман війни</b> — відкривай і ховай частини карти. Герої бачать лише те, що в лінії погляду.</li></ul>
    <h5>Камера</h5>
    <p>T — зверху, I — ізометрія, S — збоку, Q / E — поворот, F — уся карта. Ctrl+Z / Ctrl+Y — скасувати й повернути правку.</p>
    <h5>Місто й подорож</h5>
    <p>Вкладка <b>🏰 Місто</b> одним кліком будує село, місто чи столицю. Кнопка <b>🧭 Подорож</b> відкриває мапу світу з днями, погодою, голодом і спрагою; «Увійти» — потрапити в місце.</p>
    <p>🌦️ <b>Погода й час доби</b> (кнопка над картою або клавіша <b>W</b>): коло з погодою — хмари, туман, дощ, гроза, сніг; тягни ручку — сила у відсотках. 🕒 перемикає на час: тягни ручку по колу — ранок, день, вечір, ніч, і світло на карті змінюється. Гравці бачать те саме.</p>
    <p>🏠 <b>Дахи</b>: над будинками міста — дахи, вони ховаються, коли всередині стоїть фігурка. Кнопка 🪜 біля фігурки — вилізти на дах (стань впритул до будинку) чи злізти; зійдеш з краю — падіння 1к6 за кожні 10 фт. <b>🏚️ Поверхи й підвали домів</b> (унизу карти) додають другий поверх і підвал під кожним будинком зі сходами.</p>
    <p>🌳 <b>Дерева</b>: у лісі — гаї, у містах — алеї вздовж головних вулиць і сквери. У редакторі дерево на виділену ділянку садить природний гай, а не стіну дерев. 🔥 біля фігурки — факел, що світить уночі.</p>
    <p>🏘️ <b>Дахи різні</b>: черепиця й сланець у містах, ґонт і солома в селах, пласкі з парапетом у пустелі, засніжені в морозному стилі; чотирисхилі на квадратних будинках, фронтони з фахверком, комини й слухові віконця. За хатами в селі — 🏡 огороджені подвір'я з городом, сіном і дровами; на полях росте городина, на перехресті — дороговказ, у сквері — лави.</p>
    <p>🎯 <b>Призначення поселення</b>: перед будівництвом місто чи село саме обирає, з чого живе, — за місцевістю (річка, пагорби, перехрестя доріг) і розміром. Торгове — великий ринок і табір караванників; пристань — причали й склади біля води; ремісниче — майстерні біля брами; гірниче — копальня в пагорбі; хліборобське — поля й тік; лісорубне — лісопилка й гаї; прикордонна фортеця — мури, плац і стріломети; паломницьке — храм на площі й старий цвинтар. Як у давнину: храм стоїть на ринковій площі, маєток — на найвищому місці, кузні й склади — біля брам і річки. Можна обрати й самому (вкладка «Місто»).</p>
    <p>🪵 <b>Мури як колись</b>: села й містечка обносять частоколом із загострених колод і дерев'яними вежами під шатровими дахами, міста — кам'яними мурами з круглими вежами; біля кожної брами — по дві вежі.</p>
    <p>🍺 <b>Дрібниці</b>: на полицях і шафах стоять речі за родом закладу — у таверні кухлі, пляшки, кубки-трофеї й роги, в алхіміка зілля, черепи й пісочні годинники, у бібліотеці книги й сувої, в лавці монети й глечики; на столах і шинквасі — їжа, кухлі, кості. Біля дверей таверн, заїздів, кузень, лавок, алхіміків, варти й храмів висять вивіски з малюнком ремесла, а біля входів — квіти в горщиках, відра, бочки.</p>
    <p>🏘️ <b>Різні будинки</b>: хати низькі, а в місті — дво- й триповерхові кам'яниці з поясами між поверхами й вікнами нагорі; храми й маєтки найвищі. Частина будинків Г-подібна, з подвір'ячком у куті й дахом хрестом. Дахи — двосхилі, вальмові, ламані, несиметричні, односхилі й пласкі; з черепиці, сланцю, ґонту, соломи, дерну з травою, південної жолобчастої черепиці, а великі будівлі міста — під мідним дахом із зеленою патиною. Дахи старі й живі: трохи прогнулися, у плямах бруду, потьоках, моху й лишайнику; стіни внизу брудні й порослі мохом, по них в'ється плющ, під вікнами — ящики з квітами, під стінами — трава. На вулицях — колії від возів, багнюка й витоптана трава обабіч, а в западинах калюжі: у дощ темні й блискучі, у сніг — лід.</p>
    <p>🪜 <b>Башти всередині</b>: круглі башти порожнисті — у сторожовій і вежі мага вздовж стіни йдуть вмуровані гвинтові сходи з поручнем до галереї з люком на дах, а башточки на кутах храмів і маєтків — це кругла кімната, що відкривається просто з дому, з гвинтовою драбиною довкола стовпа. Вікна — рівними стовпчиками й лише назовні. Коли дахи сховано, високі будинки показано «в розрізі» — до першого поверху, щоб було видно кімнати.</p>
    <p>🔮 <b>Круглі вежі</b>: мури міста мають круглі вежі з зубцями, у містах стоять 🔮 вежі магів і 🗼 сторожові вежі з конічними дахами, а маєтки й храми — з круглими башточками на кутах. Їх можна поставити й редактором («Генерація» → будівля).</p>
    <p>📍 <b>Позначки на столі</b> (панель ліворуч): 📍 пінг або Alt+клік — усі бачать, куди ти показуєш; 📏 лінійка (R) міряє від клітинки до клітинки у футах; ✏️ маркер (D) малює на карті для всіх; 📌 нотатка-шпилька лишає напис (майстер може зробити її таємною); 🧽 стирає твої малюнки. Колір маркера — під кнопками.</p>
    <p>🌫️ <b>Туман війни</b> тепер — живі клуби диму, що повільно пливуть: рвані краї з легким сяйвом, розвідані місця під тонкою імлою, а нове відкривається плавно. Майстер бачить крізь нього синювату пелену.</p>
    <p>⚡ <b>Швидкість</b>: однакові предмети (дерева, бочки, дошки дверей) малюються разом, а меблі під закритим дахом не малюються зовсім — велике місто йде в кілька разів плавніше.</p>`, `
    <p>Карту можно <b>сгенерировать</b> (🎲), описать словами для <b>ИИ</b> (✨) или загрузить свою <b>картинку</b> (🖼️).</p>
    <h5>Инструменты редактора</h5>
    <ul><li><b>Кисть и ластик</b> — рисуй пол, стены, воду, траву. Галочка «Обнести стенами» сама строит комнату.</li>
    <li><b>Двери и окна</b> — клик по стене. Двери открываются кликом, бывают заперты на ключ (4 цвета).</li>
    <li><b>Земля</b> — холмы, низины, террасы.</li>
    <li><b>Предмет</b> — мебель, декор, деревья (более 360 моделей). <b>Позиция</b> — передвинуть, повернуть, изменить размер (G / R / S).</li>
    <li><b>Лестница</b> — переход на другой этаж; этажи переключаются сбоку от карты.</li>
    <li><b>Копировать / Вставить</b> — перенести участок со зданиями (с поворотом и отражением).</li>
    <li><b>ИИ-кисть</b> — выдели область и опиши, что там должно быть.</li>
    <li><b>Туман войны</b> — открывай и прячь части карты. Герои видят только то, что в линии взгляда.</li></ul>
    <h5>Камера</h5>
    <p>T — сверху, I — изометрия, S — сбоку, Q / E — поворот, F — вся карта. Ctrl+Z / Ctrl+Y — отменить и вернуть правку.</p>
    <h5>Город и путешествие</h5>
    <p>Вкладка <b>🏰 Город</b> одним кликом строит деревню, город или столицу. Кнопка <b>🧭 Путешествие</b> открывает карту мира с днями, погодой, голодом и жаждой; «Войти» — попасть в место.</p>
    <p>🌦️ <b>Погода и время суток</b> (кнопка над картой или клавиша <b>W</b>): круг с погодой — тучи, туман, дождь, гроза, снег; тяни ручку — сила в процентах. 🕒 переключает на время: тяни ручку по кругу — утро, день, вечер, ночь, и свет на карте меняется. Игроки видят то же самое.</p>
    <p>🏠 <b>Крыши</b>: над домами города — крыши, они прячутся, когда внутри стоит фигурка. Кнопка 🪜 у фигурки — залезть на крышу (встань вплотную к дому) или слезть; шагнёшь с края — падение 1к6 за каждые 10 фт. <b>🏚️ Этажи и подвалы домов</b> (внизу карты) добавляют второй этаж и подвал под каждым домом с лестницами.</p>
    <p>🌳 <b>Деревья</b>: в лесу — рощи, в городах — аллеи вдоль главных улиц и скверы. В редакторе дерево на выделенный участок сажает естественную рощу, а не стену деревьев. 🔥 у фигурки — факел, который светит ночью.</p>
    <p>🏘️ <b>Крыши разные</b>: черепица и сланец в городах, дранка и солома в сёлах, плоские с парапетом в пустыне, заснеженные в морозном стиле; четырёхскатные на квадратных домах, фронтоны с фахверком, трубы и слуховые окна. За домами в селе — 🏡 огороженные дворы с огородом, сеном и дровами; на полях растёт урожай, на перекрёстке — указатель, в сквере — скамейки.</p>
    <p>🎯 <b>Назначение поселения</b>: перед стройкой город или село само выбирает, чем живёт, — по местности (река, холмы, перекрёсток дорог) и размеру. Торговое — большой рынок и лагерь караванщиков; пристань — причалы и склады у воды; ремесленное — мастерские у ворот; горняцкое — шахта в холме; хлеборобное — поля и ток; лесорубное — лесопилка и рощи; пограничная крепость — стены, плац и баллисты; паломническое — храм на площади и старое кладбище. Как в старину: храм стоит на рыночной площади, усадьба — на самом высоком месте, кузницы и склады — у ворот и реки. Можно выбрать и самому (вкладка «Город»).</p>
    <p>🪵 <b>Стены как раньше</b>: сёла и городки обносят частоколом из заострённых брёвен и деревянными башнями под шатровыми крышами, города — каменными стенами с круглыми башнями; у каждых ворот — по две башни.</p>
    <p>🍺 <b>Мелочи</b>: на полках и в шкафах стоят вещи по роду заведения — в таверне кружки, бутылки, кубки-трофеи и рога, у алхимика зелья, черепа и песочные часы, в библиотеке книги и свитки, в лавке монеты и кувшины; на столах и стойке — еда, кружки, кости. У дверей таверн, постоялых дворов, кузниц, лавок, алхимиков, стражи и храмов висят вывески с рисунком ремесла, а у входов — цветы в горшках, вёдра, бочки.</p>
    <p>🏘️ <b>Разные дома</b>: хаты низкие, а в городе — двух- и трёхэтажные каменные дома с поясами между этажами и окнами наверху; храмы и усадьбы выше всех. Часть домов Г-образная, с двориком в углу и крышей крестом. Крыши — двускатные, вальмовые, ломаные, несимметричные, односкатные и плоские; из черепицы, сланца, гонта, соломы, дёрна с травой, южной желобчатой черепицы, а большие здания города — под медной крышей с зелёной патиной. Крыши старые и живые: немного просели, в пятнах грязи, потёках, мха и лишайника; стены внизу грязные и в мху, по ним вьётся плющ, под окнами — ящики с цветами, у стен — трава. На улицах — колеи от телег, грязь и вытоптанная трава по краям, а в низинках лужи: в дождь тёмные и блестящие, в снег — лёд.</p>
    <p>🪜 <b>Башни внутри</b>: круглые башни полые — в сторожевой и башне мага вдоль стены идёт вмурованная винтовая лестница с перилами до галереи с люком на крышу, а башенки на углах храмов и усадеб — это круглая комната, открытая прямо из дома, с винтовой лестницей вокруг столба. Окна — ровными столбиками и только наружу. Когда крыши скрыты, высокие дома показаны «в разрезе» — до первого этажа, чтобы были видны комнаты.</p>
    <p>🔮 <b>Круглые башни</b>: стены города с круглыми башнями и зубцами, в городах стоят 🔮 башни магов и 🗼 сторожевые башни с коническими крышами, а у поместий и храмов — круглые башенки по углам. Их можно поставить и редактором («Генерация» → здание).</p>
    <p>📍 <b>Отметки на столе</b> (панель слева): 📍 пинг или Alt+клик — все видят, куда ты показываешь; 📏 линейка (R) меряет от клетки до клетки в футах; ✏️ маркер (D) рисует на карте для всех; 📌 заметка-булавка оставляет надпись (мастер может сделать её тайной); 🧽 стирает твои рисунки. Цвет маркера — под кнопками.</p>
    <p>🌫️ <b>Туман войны</b> теперь — живые клубы дыма, которые медленно плывут: рваные края с лёгким свечением, разведанные места под тонкой дымкой, а новое открывается плавно. Мастер видит сквозь него голубоватую пелену.</p>
    <p>⚡ <b>Скорость</b>: одинаковые предметы (деревья, бочки, доски дверей) рисуются вместе, а мебель под закрытой крышей не рисуется вовсе — большой город идёт в несколько раз плавнее.</p>`, `
    <p>You can <b>generate</b> a map (🎲), describe it in words to the <b>AI</b> (✨) or upload your own <b>picture</b> (🖼️).</p>
    <h5>Editor tools</h5>
    <ul><li><b>Brush and eraser</b> — paint floor, walls, water, grass. The “Surround with walls” checkbox builds a room for you.</li>
    <li><b>Doors and windows</b> — click a wall. Doors open with a click and can be locked with a key (4 colors).</li>
    <li><b>Ground</b> — hills, hollows, terraces.</li>
    <li><b>Object</b> — furniture, decor, trees (over 360 models). <b>Position</b> — move, rotate, resize (G / R / S).</li>
    <li><b>Stairs</b> — a way to another floor; switch floors beside the map.</li>
    <li><b>Copy / Paste</b> — move an area with its buildings (with rotation and mirroring).</li>
    <li><b>AI brush</b> — select an area and describe what should be there.</li>
    <li><b>Fog of war</b> — reveal and hide parts of the map. Heroes see only what is in their line of sight.</li></ul>
    <h5>Camera</h5>
    <p>T — top, I — isometric, S — side, Q / E — rotate, F — whole map. Ctrl+Z / Ctrl+Y — undo and redo an edit.</p>
    <h5>City and journey</h5>
    <p>The <b>🏰 City</b> tab builds a village, city or capital in one click. The <b>🧭 Journey</b> button opens a world map with days, weather, hunger and thirst; use “Enter” to step into a place.</p>
    <p>🌦️ <b>Weather and time of day</b> (the button above the map or the <b>W</b> key): the weather wheel has clouds, fog, rain, thunderstorm and snow; drag the handle to set the strength in percent. 🕒 switches to time: drag the handle around the circle — morning, day, evening, night — and the light on the map changes. Players see the same thing.</p>
    <p>🏠 <b>Roofs</b>: city buildings have roofs, which hide when a token stands inside. The 🪜 button by a token lets you climb onto a roof (stand right next to the building) or get down; step off the edge and you take 1d6 falling damage for every 10 ft. <b>🏚️ Upper floors and cellars</b> (bottom of the map) add a second floor and a cellar under every house with stairs.</p>
    <p>🌳 <b>Trees</b>: groves in the forest, avenues along main streets and small parks in cities. In the editor, placing a tree on a selected area plants a natural grove instead of a wall of trees. 🔥 by a token is a torch that shines at night.</p>
    <p>🏘️ <b>Varied roofs</b>: tile and slate in cities, shingle and thatch in villages, flat with a parapet in the desert, snow-covered in the frost style; hip roofs on square houses, timber-framed gables, chimneys and dormer windows. Behind village houses are 🏡 fenced yards with vegetable beds, hay and firewood; crops grow in the fields, a signpost stands at the crossroads and benches in the park.</p>
    <p>🎯 <b>Purpose of a settlement</b>: before building, a city or village chooses what it lives on, based on the terrain (river, hills, crossroads) and its size. Trade — a big market and a caravan camp; harbor — piers and warehouses by the water; crafts — workshops by the gate; mining — a mine in a hill; farming — fields and a threshing floor; logging — a sawmill and groves; border fortress — walls, a drill yard and ballistae; pilgrimage — a temple on the square and an old graveyard. As in olden times: the temple stands on the market square, the manor on the highest ground, smithies and warehouses by the gates and the river. You can also choose yourself (“City” tab).</p>
    <p>🪵 <b>Walls of old</b>: villages and small towns are ringed by a palisade of sharpened logs with wooden towers under pyramid roofs, cities by stone walls with round towers; every gate has two towers.</p>
    <p>🍺 <b>Little things</b>: shelves and cupboards hold items that suit the place — mugs, bottles, trophy cups and drinking horns in a tavern, potions, skulls and hourglasses at the alchemist's, books and scrolls in a library, coins and jugs in a shop; tables and counters carry food, mugs and dice. Taverns, inns, smithies, shops, alchemists, guardhouses and temples hang signs with a picture of their trade by the door, and entrances have flower pots, buckets and barrels.</p>
    <p>🏘️ <b>Varied buildings</b>: cottages are low, while cities have two- and three-story stone houses with bands between floors and windows up top; temples and manors are the tallest. Some buildings are L-shaped, with a little yard in the corner and a cross-shaped roof. Roofs can be gabled, hipped, gambrel, asymmetrical, lean-to or flat; made of tile, slate, wood shingle, thatch, grassy turf or southern barrel tile, and large city buildings have copper roofs with a green patina. The roofs are old and alive: slightly sagging, with patches of dirt, streaks, moss and lichen; the bottoms of walls are grimy and mossy, ivy climbs them, flower boxes hang under windows and grass grows along the foot. Streets have cart ruts, mud and trampled grass along the edges, and puddles in the dips: dark and glossy in rain, icy in snow.</p>
    <p>🪜 <b>Inside the towers</b>: round towers are hollow — in watchtowers and mage towers a spiral stair built into the wall, with a handrail, leads to a gallery with a roof hatch, while the turrets on the corners of temples and manors are round rooms that open straight from the house, with a spiral stair around a central post. Windows line up in neat columns and face only outward. When roofs are hidden, tall buildings are shown “cut away” down to the ground floor, so you can see the rooms.</p>
    <p>🔮 <b>Round towers</b>: city walls have round towers with battlements, cities have 🔮 mage towers and 🗼 watchtowers with conical roofs, and manors and temples have round turrets at the corners. You can also place them with the editor (“Generation” → building).</p>
    <p>📍 <b>Table marks</b> (left panel): 📍 ping or Alt+click — everyone sees where you are pointing; 📏 ruler (R) measures from square to square in feet; ✏️ marker (D) draws on the map for everyone; 📌 pinned note leaves a message (the GM can make it secret); 🧽 erases your drawings. The marker color is under the buttons.</p>
    <p>🌫️ <b>Fog of war</b> is now living, slowly drifting clouds of smoke: ragged edges with a soft glow, explored places under a thin haze, and newly revealed areas open up smoothly. The GM sees through it as a bluish veil.</p>
    <p>⚡ <b>Speed</b>: identical objects (trees, barrels, door planks) are drawn together, and furniture under a closed roof isn't drawn at all — a big city runs several times more smoothly.</p>`)],

  ['heroes', '📜', L('Герої', 'Герои', 'Heroes'), L(`
    <p>У вкладці <b>📜 Герої</b> — конструктор персонажа за правилами SRD 5.2: клас, вид, передісторія, характеристики, навички, спорядження, заклинання й рівні 1–20.</p>
    <ul><li>Праворуч — <b>живий аркуш</b>: усе перераховується одразу. Червоні зауваження показують, що ще не вибрано, — клік веде до потрібного поля.</li>
    <li>Можна зробити <b>свій варіант</b> класу, виду чи передісторії, а також свою зброю й обладунок.</li>
    <li>Крім 12 класів SRD є <b>44 власних</b> (позначка «нове»): Рунотес, Алхімік, Оммьодзі, Мечник вітру, Кровомант, Хрономант, Мандрівний ся, Мантрик, Ґріот, Ходак червоної землі, Кригостраж, Хранитель Дуату, Воїн-ягуар, Ворожбит сейду, Піфія, Характерник, Богатир, Волхв, Шаман Тенгрі, Пахлеван, Мудан, Заклинач джинів та інші. Власні раси — з міфів Японії, Китаю, Кореї, Індії, Персії, Месопотамії, Африки, Австралії, Полінезії, Філіппін, Єгипту, Греції, Скандинавії, Ірландії, Мезоамерики й України; під вибраною расою написано, що означає ім’я.</li>
    <li>Власного вмісту стало більше: <b>44 передісторії</b> (прочанин, кобзар, чумак, сокольник, учень відьми…), <b>понад 100 нових речей</b> зі світових культур (кобза, кантеле, жива вода, шапка-невидимка, перо Жар-птиці), <b>22 види зброї</b> (хопеш, макуауітль, шашка, чакрам…), <b>10 обладунків</b> і <b>60 нових заклинань</b> — від «Перунової стріли» до «Ножиць Мойр». У кожного класу є мальована фігурка.</li>
    <li><b>Портрет</b>: «Згенерувати за описом» малює героя з усього аркуша й нотаток; або завантаж свою картинку.</li>
    <li><b>Нотатки</b> мають кнопки форматування: жирний, курсив, списки, заголовки.</li>
    <li><b>📄 PDF</b> — зберегти аркуш (у вікні друку обери «Зберегти як PDF» і ввімкни фонову графіку).</li>
    <li>Інші гравці можуть відкрити аркуш твого героя кнопкою 📜 у списку або подвійним кліком по фігурці.</li></ul>
    <p class="gd-tip">💡 У режимі «Реверс» конструктор свій — анкета замість класів (див. розділ «Реверс»).</p>`, `
    <p>Во вкладке <b>📜 Герои</b> — конструктор персонажа по правилам SRD 5.2: класс, раса, предыстория, характеристики, навыки, снаряжение, заклинания и уровни 1–20.</p>
    <ul><li>Справа — <b>живой лист</b>: всё пересчитывается сразу. Красные замечания показывают, что ещё не выбрано, — клик ведёт к нужному полю.</li>
    <li>Можно сделать <b>свой вариант</b> класса, расы или предыстории, а также своё оружие и доспех.</li>
    <li>Кроме 12 классов SRD есть <b>44 собственных</b> (пометка «новое»): Рунорез, Алхимик, Оммёдзи, Мечник ветра, Кровомант, Хрономант, Странствующий ся, Мантрик, Гриот, Ходок красной земли, Ледостраж, Хранитель Дуата, Воин-ягуар, Ворожей сейда, Пифия, Характерник, Богатырь, Волхв, Шаман Тенгри, Пахлеван, Мудан, Заклинатель джиннов и другие. Собственные расы — из мифов Японии, Китая, Кореи, Индии, Персии, Месопотамии, Африки, Австралии, Полинезии, Филиппин, Египта, Греции, Скандинавии, Ирландии, Мезоамерики и Украины; под выбранной расой написано, что значит имя.</li>
    <li>Собственного контента стало больше: <b>44 предыстории</b> (паломник, кобзарь, чумак, сокольничий, ученик ведьмы…), <b>больше 100 новых вещей</b> из мировых культур (кобза, кантеле, живая вода, шапка-невидимка, перо Жар-птицы), <b>22 вида оружия</b> (хопеш, макуауитль, шашка, чакрам…), <b>10 доспехов</b> и <b>60 новых заклинаний</b> — от «Перуновой стрелы» до «Ножниц Мойр». У каждого класса есть рисованная фигурка.</li>
    <li><b>Портрет</b>: «Сгенерировать по описанию» рисует героя по всему листу и заметкам; или загрузи свою картинку.</li>
    <li><b>Заметки</b> имеют кнопки форматирования: жирный, курсив, списки, заголовки.</li>
    <li><b>📄 PDF</b> — сохранить лист (в окне печати выбери «Сохранить как PDF» и включи фоновую графику).</li>
    <li>Другие игроки могут открыть лист твоего героя кнопкой 📜 в списке или двойным кликом по фигурке.</li></ul>
    <p class="gd-tip">💡 В режиме «Реверс» конструктор свой — анкета вместо классов (см. раздел «Реверс»).</p>`, `
    <p>The <b>📜 Heroes</b> tab is a character builder based on the SRD 5.2 rules: class, species, background, ability scores, skills, equipment, spells and levels 1–20.</p>
    <ul><li>On the right is a <b>live sheet</b>: everything is recalculated instantly. Red notes show what you haven't chosen yet — click one to jump to that field.</li>
    <li>You can make your <b>own version</b> of a class, species or background, as well as your own weapons and armor.</li>
    <li>Besides the 12 SRD classes there are <b>44 original ones</b> (marked “new”): Runecarver, Alchemist, Onmyoji, Kazeblade, Bloodmage, Chronomancer, Wandering Xia, Mantrik, Griot, Red Earth Walker, Frostwarden, Duat Keeper, Jaguar Warrior, Seidr Seer, Pythia, Kharakternyk, Bogatyr, Volkhv, Tengri Shaman, Pahlavan, Mudang, Djinnbinder and others. The original species come from the myths of Japan, China, Korea, India, Persia, Mesopotamia, Africa, Australia, Polynesia, the Philippines, Egypt, Greece, Scandinavia, Ireland, Mesoamerica and Ukraine; under the selected species you can read what its name means.</li>
    <li>There is even more original content: <b>44 backgrounds</b> (Pilgrim, Kobzar, Chumak, falconer, witch's apprentice…), <b>over 100 new items</b> from world cultures (kobza, kantele, water of life, cap of invisibility, Firebird feather), <b>22 kinds of weapons</b> (khopesh, macuahuitl, shashka, chakram…), <b>10 sets of armor</b> and <b>60 new spells</b> — from “Perun's Arrow” to “Shears of the Moirai”. Every class has a drawn figure.</li>
    <li><b>Portrait</b>: “Generate from description” draws your hero from the whole sheet and notes; or upload your own picture.</li>
    <li><b>Notes</b> have formatting buttons: bold, italic, lists, headings.</li>
    <li><b>📄 PDF</b> — save the sheet (in the print window choose “Save as PDF” and turn on background graphics).</li>
    <li>Other players can open your hero's sheet with the 📜 button in the list or by double-clicking the token.</li></ul>
    <p class="gd-tip">💡 In “Reverse” mode the builder is different — a questionnaire instead of classes (see the “Reverse” section).</p>`)],

  ['fight', '⚔', L('Бій і магія', 'Бой и магия', 'Combat and magic'), L(`
    <ul><li><b>Фігурки</b> рухаються як у шахах: підняв, переніс, поставив. При 0 хітів фігурка падає — далі рятівні кидки від смерті.</li>
    <li>Вкладка <b>⚔️ Бій</b>: «Кинути ініціативу» — порядок ходів складеться сам. Наступний хід — кнопкою.</li>
    <li><b>Кубики</b>: панель кубиків або клік по будь-якому числу з 🎲 на аркуші — кидок піде в журнал.</li>
    <li><b>Заклинання</b>: кнопка ✨ біля героя відкриває панель — обери ціль, і ефект з'явиться на карті (зони, ілюзії, невидимість, телепорт, призиви).</li>
    <li><b>🔮 Ефекти поля</b> (вкладка «Бій», для майстра): лід, вогонь, туман, павутина, магічні кола й свої ефекти. «📍 Поставити зону» — діє на кожного, хто заходить або починає там хід (сам кидає рятівний кидок і рахує шкоду), можна задати тривалість у раундах. «💥 Разовий ефект» — один спалах із шкодою чи лікуванням для всіх у ділянці.</li>
    <li>У списку зон: <b>✥</b> — перенести зону в інше місце, <b>⌛</b> — продовжити на раунд. Ефект із рятівним кидком може сам ставити <b>стан</b> (збитий з ніг, обплутаний, отруєний).</li>
    <li><b>🩸 Стани</b> (класичні правила): кнопка 🩸 у картці фігурки — засліплений, зачарований, наляканий, схоплений, паралізований, збитий з ніг, виснаження та інші. Можна задати кількість раундів — стан мине сам на початку ходу. Значки станів видно над фігуркою, клік по стану в картці знімає його. Довгий відпочинок знімає 1 рівень виснаження.</li>
    <li><b>🤖 ШІ-гравець</b> може сам керувати героєм чи монстром: ходить, відчиняє двері, атакує, говорить.</li>
    <li><b>🎵 Автомузика</b> підлаштовується під локацію й сама вмикає бойову тему.</li></ul>`, `
    <ul><li><b>Фигурки</b> двигаются как в шахматах: поднял, перенёс, поставил. При 0 хитов фигурка падает — дальше спасброски от смерти.</li>
    <li>Вкладка <b>⚔️ Бой</b>: «Бросить инициативу» — порядок ходов сложится сам. Следующий ход — кнопкой.</li>
    <li><b>Кубики</b>: панель кубиков или клик по любому числу с 🎲 на листе — бросок уйдёт в журнал.</li>
    <li><b>Заклинания</b>: кнопка ✨ у героя открывает панель — выбери цель, и эффект появится на карте (зоны, иллюзии, невидимость, телепорт, призывы).</li>
    <li><b>🔮 Эффекты поля</b> (вкладка «Бой», для мастера): лёд, огонь, туман, паутина, магические круги и свои эффекты. «📍 Поставить зону» — действует на каждого, кто входит или начинает там ход (сам бросает спасбросок и считает урон), можно задать длительность в раундах. «💥 Разовый эффект» — одна вспышка с уроном или лечением для всех в области.</li>
    <li>В списке зон: <b>✥</b> — перенести зону в другое место, <b>⌛</b> — продлить на раунд. Эффект со спасброском может сам ставить <b>состояние</b> (сбит с ног, опутан, отравлен).</li>
    <li><b>🩸 Состояния</b> (классические правила): кнопка 🩸 в карточке фигурки — ослеплён, очарован, испуган, схвачен, парализован, сбит с ног, истощение и другие. Можно задать число раундов — состояние пройдёт само в начале хода. Значки состояний видны над фигуркой, клик по состоянию в карточке снимает его. Долгий отдых снимает 1 уровень истощения.</li>
    <li><b>🤖 ИИ-игрок</b> может сам управлять героем или монстром: ходит, открывает двери, атакует, говорит.</li>
    <li><b>🎵 Автомузыка</b> подстраивается под локацию и сама включает боевую тему.</li></ul>`, `
    <ul><li><b>Tokens</b> move like chess pieces: pick up, carry, put down. At 0 hit points a token falls — then come death saving throws.</li>
    <li><b>⚔️ Combat</b> tab: “Roll initiative” — the turn order sorts itself out. Press the button for the next turn.</li>
    <li><b>Dice</b>: use the dice panel or click any number with 🎲 on the sheet — the roll goes to the log.</li>
    <li><b>Spells</b>: the ✨ button by a hero opens a panel — pick a target, and the effect appears on the map (areas, illusions, invisibility, teleport, summons).</li>
    <li><b>🔮 Field effects</b> (“Combat” tab, for the GM): ice, fire, fog, webs, magic circles and your own effects. “📍 Place zone” affects everyone who enters it or starts their turn there (it rolls the saving throw and counts the damage itself), and you can set a duration in rounds. “💥 One-off effect” is a single burst of damage or healing for everyone in the area.</li>
    <li>In the zone list: <b>✥</b> moves a zone elsewhere, <b>⌛</b> extends it by a round. An effect with a saving throw can apply a <b>condition</b> on its own (Prone, Restrained, Poisoned).</li>
    <li><b>🩸 Conditions</b> (classic rules): the 🩸 button on a token's card — Blinded, Charmed, Frightened, Grappled, Paralyzed, Prone, Exhaustion and others. You can set a number of rounds — the condition ends by itself at the start of a turn. Condition icons show above the token, and clicking a condition on the card removes it. A Long Rest removes 1 Exhaustion level.</li>
    <li><b>🤖 AI player</b> can run a hero or monster on its own: it moves, opens doors, attacks and talks.</li>
    <li><b>🎵 Auto music</b> adapts to the location and switches to the battle theme by itself.</li></ul>`)],

  ['net', '🌐', L('Гра з друзями', 'Игра с друзьями', 'Playing with friends'), L(`
    <ol><li>Майстер: вкладка <b>🌐 Гра</b> → впиши ім'я → «Створити кімнату». З'явиться посилання 🔗 — надішли його гравцям.</li>
    <li>Гравці відкривають посилання й заходять зі своїм ім'ям. З'єднання пряме між браузерами, сервер не потрібен.</li>
    <li>Щоб гравець керував своїм героєм, у вкладці «Персонажі» вибери його в полі «Гравець» біля фігурки.</li></ol>
    <p>📲 <b>На телефон і ПК</b>: у вкладці «Гра» кнопка «Встановити» ставить стіл як застосунок зі своєю іконкою на весь екран; після першого відкриття він працює й без інтернету. На iPhone: Safari → «Поділитися» → «На екран „Додому“». Затисни іконку — швидкі пункти: кубики, новий герой, бій, гра з друзями. На ПК — у Chrome чи Edge: «Встановити» або значок установки в адресному рядку; вийде окрема програма з іконкою на робочому столі, швидкі пункти — правою кнопкою на іконці в панелі завдань.</p>
    <p class="gd-tip">🔑 Ключі ШІ потрібні лише майстру. Не викладай файл із ключами у відкритий доступ.</p>`, `
    <ol><li>Мастер: вкладка <b>🌐 Игра</b> → впиши имя → «Создать комнату». Появится ссылка 🔗 — отправь её игрокам.</li>
    <li>Игроки открывают ссылку и заходят со своим именем. Соединение прямое между браузерами, сервер не нужен.</li>
    <li>Чтобы игрок управлял своим героем, во вкладке «Персонажи» выбери его в поле «Игрок» возле фигурки.</li></ol>
    <p>📲 <b>На телефон и ПК</b>: во вкладке «Игра» кнопка «Установить» ставит стол как приложение со своей иконкой на весь экран; после первого открытия он работает и без интернета. На iPhone: Safari → «Поделиться» → «На экран „Домой“». Зажми иконку — быстрые пункты: кубики, новый герой, бой, игра с друзьями. На ПК — в Chrome или Edge: «Установить» или значок установки в адресной строке; получится отдельная программа с иконкой на рабочем столе, быстрые пункты — правой кнопкой на иконке в панели задач.</p>
    <p class="gd-tip">🔑 Ключи ИИ нужны только мастеру. Не выкладывай файл с ключами в открытый доступ.</p>`, `
    <ol><li>GM: <b>🌐 Game</b> tab → enter your name → “Create room”. A link 🔗 appears — send it to your players.</li>
    <li>Players open the link and join under their own names. The connection goes directly between browsers, no server needed.</li>
    <li>To let a player control their hero, go to the “Characters” tab and choose them in the “Player” field next to the token.</li></ol>
    <p>📲 <b>On phone and PC</b>: on the “Game” tab, the “Install” button adds the table as a full-screen app with its own icon; after you open it once, it also works offline. On iPhone: Safari → “Share” → “Add to Home Screen”. Press and hold the icon for shortcuts: dice, new hero, combat, play with friends. On PC, in Chrome or Edge: use “Install” or the install icon in the address bar; you get a separate program with a desktop icon, and right-clicking its taskbar icon shows the shortcuts.</p>
    <p class="gd-tip">🔑 Only the GM needs AI keys. Never share the file with your keys publicly.</p>`)],

  ['rev', '🔄', L('Реверс', 'Реверс', 'Reverse'), L(`
    <p><b>Реверс</b> — альтернативні правила нашої кампанії. Вмикаються кнопкою ⚔️ над картою (оформлення стає фіолетовим).</p>
    <ul><li>Немає класів і рівнів: герой росте <b>тренуваннями й боями</b>.</li>
    <li>Характеристики: <b>Статура, Спритність, Інтелект, Мудрість</b> (Харизми немає).</li>
    <li>Замість дії й реакції — <b>ОД</b> (12 + 2×СПР + ІНТ) і <b>ОР</b>; замість комірок — <b>мана</b> (120 + 10×ІНТ), що відновлюється щораунду.</li>
    <li>Магія — одна з чотирьох стихій (💧 Вода, 🪨 Земля, 🌪️ Повітря, 🔥 Вогонь), рідко дві, або свій тип, погоджений із ДМ.</li>
    <li>Конструктор Реверсу — це <b>анкета</b>: хто він, магія, минуле, мотивація, бій і страхи. Без усіх відповідей героя не можна поставити на карту. Свої питання кампанії від майстра можна додати окремою вкладкою.</li>
    <li>Прийоми, які герой ще <b>старанно тренує</b>, мають умову («10 годин тренувань») — у грі прогрес росте, і прийом відкривається.</li>
    <li>У грі в кожного героя є <b>книга</b>: прийоми, стани, предмети, вага, псування їжі.</li>
    <li><b>📚 Шаблони</b>: у формі нового прийому чи предмета обери готовий (удар, парирування, вогняна куля, зілля лікування, щит…) — поля заповняться самі, далі можна змінити.</li>
    <li><b>🎲 Кидок прийому</b>: впиши формулу на кшталт <code>1к20+СТА</code> чи <code>2к6+СПР</code> — скорочення стають модифікаторами, і кубики кидаються при ▶ або кнопкою 🎲.</li>
    <li><b>⚡ Швидкі прийоми</b>: бойові прийоми видно кнопками просто в панелі бою й у картці фігурки — один клік списує ОД/ОР і ману та кидає кубики. Бліда кнопка — не вистачає очок.</li>
    <li><b>🧰 Готові набори</b>: у книзі одним кліком додай набір прийомів — воїн, стрілець, розбійник, маг води, землі, повітря чи вогню, цілитель. Стихійні заклинання є й серед шаблонів, а серед станів — горіння, замороження, сліпота, лють та інші.</li>
    <li><b>📤 / 📥 Книга у файл</b> (вкладка «🧍 Характеристики»): збережи книгу героя або завантаж готову — зручно ділитися збірками.</li>
    <li><b>⌨️ Клавіші 1–9</b> застосовують швидкі прийоми обраного героя (номер видно на кнопці). Помилився — <b>↶ Скасувати</b> в панелі бою поверне ОД, ОР і ману.</li>
    <li>У книзі: <b>🔎 пошук</b>, <b>⧉ копія</b> рядка, <b>− / ＋</b> кількість предмета, <b>🧹 прибрати</b> минулі стани.</li>
    <li>Зілля можуть <b>давати стан</b> (еліксир поспіху) або <b>знімати</b> його (протиотрута, бинти).</li>
    <li>Нові набори: паладин, монах, бард, жрець світла, тіньовик, друїд, берсерк і звір (для монстрів); магія світла ☀️, тіні 🌑, природи 🌿 і звуку 🎶; 14 нових станів і 23 предмети.</li>
    <li><b>🌦️ Погода й час доби змінюють ціну стихій</b> (мана): у дощ 💧 дешевша, 🔥 дорожча; у бурю дешевший 🌪️; удень дешевший ☀️, уночі — 🌑. Стрілка ↓ / ↑ біля ціни показує, що діє зараз.</li></ul>`, `
    <p><b>Реверс</b> — альтернативные правила нашей кампании. Включаются кнопкой ⚔️ над картой (оформление становится фиолетовым).</p>
    <ul><li>Нет классов и уровней: герой растёт <b>тренировками и боями</b>.</li>
    <li>Характеристики: <b>Статура, Ловкость, Интеллект, Мудрость</b> (Харизмы нет).</li>
    <li>Вместо действия и реакции — <b>ОД</b> (12 + 2×ЛОВ + ИНТ) и <b>ОР</b>; вместо ячеек — <b>мана</b> (120 + 10×ИНТ), которая восстанавливается каждый раунд.</li>
    <li>Магия — одна из четырёх стихий (💧 Вода, 🪨 Земля, 🌪️ Воздух, 🔥 Огонь), редко две, или свой тип, согласованный с ДМ.</li>
    <li>Конструктор Реверса — это <b>анкета</b>: кто он, магия, прошлое, мотивация, бой и страхи. Без всех ответов героя нельзя поставить на карту. Свои вопросы кампании от мастера можно добавить отдельной вкладкой.</li>
    <li>Приёмы, которые герой ещё <b>усердно тренирует</b>, имеют условие («10 часов тренировок») — в игре прогресс растёт, и приём открывается.</li>
    <li>В игре у каждого героя есть <b>книга</b>: приёмы, состояния, предметы, вес, порча еды.</li>
    <li><b>📚 Шаблоны</b>: в форме нового приёма или предмета выбери готовый (удар, парирование, огненный шар, зелье лечения, щит…) — поля заполнятся сами, дальше можно изменить.</li>
    <li><b>🎲 Бросок приёма</b>: впиши формулу вроде <code>1к20+ТЕЛ</code> или <code>2к6+ЛОВ</code> — сокращения становятся модификаторами, и кубики бросаются при ▶ или кнопкой 🎲.</li>
    <li><b>⚡ Быстрые приёмы</b>: боевые приёмы видны кнопками прямо в панели боя и в карточке фигурки — один клик списывает ОД/ОР и ману и бросает кубики. Бледная кнопка — не хватает очков.</li>
    <li><b>🧰 Готовые наборы</b>: в книге одним кликом добавь набор приёмов — воин, стрелок, разбойник, маг воды, земли, воздуха или огня, целитель. Стихийные заклинания есть и среди шаблонов, а среди состояний — горение, заморозка, слепота, ярость и другие.</li>
    <li><b>📤 / 📥 Книга в файл</b> (вкладка «🧍 Характеристики»): сохрани книгу героя или загрузи готовую — удобно делиться сборками.</li>
    <li><b>⌨️ Клавиши 1–9</b> применяют быстрые приёмы выбранного героя (номер виден на кнопке). Ошибся — <b>↶ Отменить</b> в панели боя вернёт ОД, ОР и ману.</li>
    <li>В книге: <b>🔎 поиск</b>, <b>⧉ копия</b> строки, <b>− / ＋</b> количество предмета, <b>🧹 убрать</b> прошедшие состояния.</li>
    <li>Зелья могут <b>давать состояние</b> (эликсир спешки) или <b>снимать</b> его (противоядие, бинты).</li>
    <li>Новые наборы: паладин, монах, бард, жрец света, теневик, друид, берсерк и зверь (для монстров); магия света ☀️, тени 🌑, природы 🌿 и звука 🎶; 14 новых состояний и 23 предмета.</li>
    <li><b>🌦️ Погода и время суток меняют цену стихий</b> (мана): в дождь 💧 дешевле, 🔥 дороже; в бурю дешевле 🌪️; днём дешевле ☀️, ночью — 🌑. Стрелка ↓ / ↑ у цены показывает, что действует сейчас.</li></ul>`, `
    <p><b>Reverse</b> is the alternative rule set of our campaign. Turn it on with the ⚔️ button above the map (the interface turns purple).</p>
    <ul><li>No classes or levels: a hero grows through <b>training and battles</b>.</li>
    <li>Stats: <b>Body, Dexterity, Intelligence, Wisdom</b> (there is no Charisma).</li>
    <li>Instead of actions and reactions there are <b>AP</b> (12 + 2×DEX + INT) and <b>RP</b>; instead of spell slots, <b>mana</b> (120 + 10×INT), which is restored every round.</li>
    <li>Magic is one of four elements (💧 Water, 🪨 Earth, 🌪️ Air, 🔥 Fire), rarely two, or a type of your own agreed with the DM.</li>
    <li>The Reverse builder is a <b>questionnaire</b>: who the hero is, their magic, past, motivation, fighting and fears. Without all the answers the hero can't be placed on the map. The GM can add campaign questions of their own on a separate tab.</li>
    <li>Moves the hero is still <b>training hard</b> have a requirement (“10 hours of training”) — progress grows during the game, and the move unlocks.</li>
    <li>In the game every hero has a <b>book</b>: moves, conditions, items, weight, food spoilage.</li>
    <li><b>📚 Templates</b>: in the form for a new move or item, pick a ready-made one (strike, parry, fireball, healing potion, shield…) — the fields fill themselves in, and you can change them afterwards.</li>
    <li><b>🎲 Move roll</b>: enter a formula like <code>1d20+BOD</code> or <code>2d6+DEX</code> — the abbreviations become modifiers, and the dice roll on ▶ or with the 🎲 button.</li>
    <li><b>⚡ Quick moves</b>: combat moves appear as buttons right in the combat panel and on the token's card — one click spends AP/RP and mana and rolls the dice. A faded button means you don't have enough points.</li>
    <li><b>🧰 Ready-made sets</b>: in the book, add a set of moves in one click — warrior, archer, brigand, mage of water, earth, air or fire, healer. The templates include elemental spells too, and the conditions include burning, freezing, blindness, rage and others.</li>
    <li><b>📤 / 📥 Book to file</b> (“🧍 Stats” tab): save your hero's book or load a ready one — handy for sharing builds.</li>
    <li><b>⌨️ Keys 1–9</b> use the selected hero's quick moves (the number is shown on the button). Made a mistake? <b>↶ Undo</b> in the combat panel gives back AP, RP and mana.</li>
    <li>In the book: <b>🔎 search</b>, <b>⧉ copy</b> a row, <b>− / ＋</b> item quantity, <b>🧹 clear</b> expired conditions.</li>
    <li>Potions can <b>apply a condition</b> (elixir of haste) or <b>remove</b> one (antidote, bandages).</li>
    <li>New sets: paladin, monk, bard, priest of light, shadow wielder, druid, berserker and beast (for monsters); magic of light ☀️, shadow 🌑, nature 🌿 and sound 🎶; 14 new conditions and 23 items.</li>
    <li><b>🌦️ Weather and time of day change the cost of elements</b> (mana): in rain 💧 is cheaper and 🔥 costs more; in a storm 🌪️ is cheaper; by day ☀️ is cheaper, by night — 🌑. An ↓ / ↑ arrow by the price shows what is in effect right now.</li></ul>`)],

  ['dnd', '🎲', L('Що таке D&D', 'Что такое D&D', 'What is D&D'), L(`
    <p><b>Dungeons & Dragons</b> — настільна рольова гра. Ви разом розповідаєте історію: <b>майстер (ДМ)</b> описує світ і грає за всіх інших персонажів і монстрів, а кожен <b>гравець</b> — за одного героя.</p>
    <p>Гра — це розмова: майстер описує, що ви бачите, гравці кажуть, що роблять їхні герої. Коли результат не очевидний, кидають <b>кубики</b>.</p>
    <h5>Кубики</h5>
    <p>к4, к6, к8, к10, к12 і головний — <b>к20</b>. «2к6+3» означає: кинь два шестигранники й додай 3.</p>
    <h5>Головне правило</h5>
    <p>Кинь к20, додай модифікатор. Якщо вийшло не менше за <b>Складність (СЛ)</b> — успіх. Легко — 10, середньо — 15, важко — 20.</p>
    <p><b>Перевага</b>: кидаєш к20 двічі й береш більше. <b>Завада</b> — менше.</p>`, `
    <p><b>Dungeons & Dragons</b> — настольная ролевая игра. Вы вместе рассказываете историю: <b>мастер (ДМ)</b> описывает мир и играет за всех остальных персонажей и монстров, а каждый <b>игрок</b> — за одного героя.</p>
    <p>Игра — это разговор: мастер описывает, что вы видите, игроки говорят, что делают их герои. Когда результат не очевиден, бросают <b>кубики</b>.</p>
    <h5>Кубики</h5>
    <p>к4, к6, к8, к10, к12 и главный — <b>к20</b>. «2к6+3» значит: брось два шестигранника и прибавь 3.</p>
    <h5>Главное правило</h5>
    <p>Брось к20, прибавь модификатор. Если вышло не меньше <b>Сложности (СЛ)</b> — успех. Легко — 10, средне — 15, трудно — 20.</p>
    <p><b>Преимущество</b>: бросаешь к20 дважды и берёшь больше. <b>Помеха</b> — меньше.</p>`, `
    <p><b>Dungeons & Dragons</b> is a tabletop role-playing game. You tell a story together: the <b>GM (DM)</b> describes the world and plays all the other characters and monsters, and each <b>player</b> plays one hero.</p>
    <p>The game is a conversation: the GM describes what you see, and the players say what their heroes do. When the outcome isn't obvious, you roll <b>dice</b>.</p>
    <h5>Dice</h5>
    <p>d4, d6, d8, d10, d12 and the main one — the <b>d20</b>. “2d6+3” means: roll two six-sided dice and add 3.</p>
    <h5>The main rule</h5>
    <p>Roll a d20 and add your modifier. If you get at least the <b>Difficulty Class (DC)</b>, you succeed. Easy is 10, medium 15, hard 20.</p>
    <p><b>Advantage</b>: roll the d20 twice and take the higher. <b>Disadvantage</b> — take the lower.</p>`)],

  ['hero', '💪', L('Герой у D&D', 'Герой в D&D', 'Heroes in D&D'), L(`
    <h5>Шість характеристик</h5>
    <ul><li><b>Сила</b> — бити, тягти, лізти. <b>Спритність</b> — влучність, ухилення, скритність.</li>
    <li><b>Статура</b> — здоров'я й витривалість. <b>Інтелект</b> — знання, логіка.</li>
    <li><b>Мудрість</b> — уважність, інтуїція. <b>Харизма</b> — переконання, сила особистості.</li></ul>
    <p>Модифікатор = (значення − 10) / 2, вниз. 10 → +0, 14 → +2, 8 → −1.</p>
    <h5>Що ще на аркуші</h5>
    <ul><li><b>Клас</b> — ким герой є в бою (воїн, чарівник, плут…). <b>Вид</b> і <b>передісторія</b> — звідки він.</li>
    <li><b>Бонус майстерності</b> (+2 на 1 рівні) додається до всього, чим герой володіє.</li>
    <li><b>Навички</b> — як Атлетика чи Скритність; <b>рятівні кидки</b> — опір отруті, магії, падінню.</li>
    <li><b>КЗ</b> (клас захисту) — у скільки треба влучити. <b>Хіти</b> — здоров'я.</li></ul>`, `
    <h5>Шесть характеристик</h5>
    <ul><li><b>Сила</b> — бить, тащить, лезть. <b>Ловкость</b> — меткость, уклонение, скрытность.</li>
    <li><b>Телосложение</b> — здоровье и выносливость. <b>Интеллект</b> — знания, логика.</li>
    <li><b>Мудрость</b> — внимательность, интуиция. <b>Харизма</b> — убеждение, сила личности.</li></ul>
    <p>Модификатор = (значение − 10) / 2, вниз. 10 → +0, 14 → +2, 8 → −1.</p>
    <h5>Что ещё на листе</h5>
    <ul><li><b>Класс</b> — кем герой является в бою (воин, волшебник, плут…). <b>Раса</b> и <b>предыстория</b> — откуда он.</li>
    <li><b>Бонус мастерства</b> (+2 на 1 уровне) прибавляется ко всему, чем герой владеет.</li>
    <li><b>Навыки</b> — как Атлетика или Скрытность; <b>спасброски</b> — сопротивление яду, магии, падению.</li>
    <li><b>КД</b> (класс доспеха) — во сколько нужно попасть. <b>Хиты</b> — здоровье.</li></ul>`, `
    <h5>The six abilities</h5>
    <ul><li><b>Strength</b> — hitting, hauling, climbing. <b>Dexterity</b> — accuracy, dodging, stealth.</li>
    <li><b>Constitution</b> — health and stamina. <b>Intelligence</b> — knowledge, logic.</li>
    <li><b>Wisdom</b> — awareness, intuition. <b>Charisma</b> — persuasion, force of personality.</li></ul>
    <p>Modifier = (score − 10) / 2, rounded down. 10 → +0, 14 → +2, 8 → −1.</p>
    <h5>What else is on the sheet</h5>
    <ul><li><b>Class</b> — what your hero is in a fight (fighter, wizard, rogue…). <b>Species</b> and <b>background</b> — where they come from.</li>
    <li><b>Proficiency bonus</b> (+2 at level 1) is added to everything your hero is proficient in.</li>
    <li><b>Skills</b> are things like Athletics or Stealth; <b>saving throws</b> are how you resist poison, magic or a fall.</li>
    <li><b>AC</b> (Armor Class) — the number needed to hit you. <b>Hit points</b> — your health.</li></ul>`)],

  ['combat', '🗡', L('Бій у D&D', 'Бой в D&D', 'Combat in D&D'), L(`
    <ol><li>Усі кидають <b>ініціативу</b> (к20 + Спритність) — так складається черга ходів.</li>
    <li>У свій хід герой має: <b>рух</b> (зазвичай 30 футів = 6 клітинок), одну <b>дію</b> (атака, заклинання, ривок, допомога…) і, якщо є, <b>бонусну дію</b>. Ще одна <b>реакція</b> — у чужий хід.</li>
    <li><b>Атака</b>: к20 + бонус атаки проти КЗ цілі. Влучив — кидаєш шкоду. Натуральна 20 — <b>критичне влучання</b> (кубики шкоди подвоюються), натуральна 1 — промах.</li>
    <li>При 0 хітів герой падає й робить <b>рятівні кидки від смерті</b>: 10+ — успіх. Три успіхи — стабілізувався, три провали — загинув.</li></ol>
    <h5>Відпочинок</h5>
    <p><b>Короткий</b> (1 година) — можна витратити кубики хітів на лікування. <b>Довгий</b> (8 годин) — повертає всі хіти й комірки заклинань.</p>
    <h5>Заклинання</h5>
    <p>Замовляння — без обмежень. Сильніші заклинання витрачають <b>комірки</b>. Деякі вимагають <b>концентрації</b>: дві одночасно не втримаєш, а при отриманні шкоди треба пройти рятівний кидок Статури.</p>`, `
    <ol><li>Все бросают <b>инициативу</b> (к20 + Ловкость) — так складывается очередь ходов.</li>
    <li>В свой ход герой имеет: <b>движение</b> (обычно 30 футов = 6 клеток), одно <b>действие</b> (атака, заклинание, рывок, помощь…) и, если есть, <b>бонусное действие</b>. Ещё одна <b>реакция</b> — в чужой ход.</li>
    <li><b>Атака</b>: к20 + бонус атаки против КД цели. Попал — бросаешь урон. Натуральная 20 — <b>критическое попадание</b> (кубы урона удваиваются), натуральная 1 — промах.</li>
    <li>При 0 хитов герой падает и делает <b>спасброски от смерти</b>: 10+ — успех. Три успеха — стабилизировался, три провала — погиб.</li></ol>
    <h5>Отдых</h5>
    <p><b>Короткий</b> (1 час) — можно потратить кости хитов на лечение. <b>Долгий</b> (8 часов) — возвращает все хиты и ячейки заклинаний.</p>
    <h5>Заклинания</h5>
    <p>Заговоры — без ограничений. Более сильные заклинания тратят <b>ячейки</b>. Некоторые требуют <b>концентрации</b>: два одновременно не удержишь, а при получении урона нужно пройти спасбросок Телосложения.</p>`, `
    <ol><li>Everyone rolls <b>initiative</b> (d20 + Dexterity) — this sets the turn order.</li>
    <li>On its turn a hero has: <b>movement</b> (usually 30 feet = 6 squares), one <b>action</b> (Attack, a spell, Dash, Help…) and, if available, a <b>bonus action</b>. There is also one <b>reaction</b>, used on someone else's turn.</li>
    <li><b>Attack</b>: d20 + attack bonus against the target's AC. If you hit, roll damage. A natural 20 is a <b>Critical Hit</b> (damage dice are doubled), a natural 1 is a miss.</li>
    <li>At 0 hit points a hero falls and makes <b>death saving throws</b>: 10+ is a success. Three successes — stable, three failures — dead.</li></ol>
    <h5>Rest</h5>
    <p>A <b>Short Rest</b> (1 hour) lets you spend Hit Dice to heal. A <b>Long Rest</b> (8 hours) restores all hit points and spell slots.</p>
    <h5>Spells</h5>
    <p>Cantrips are unlimited. Stronger spells use up <b>spell slots</b>. Some require <b>Concentration</b>: you can't hold two at once, and when you take damage you must make a Constitution saving throw.</p>`)],

  ['tips', '⭐', L('Поради новачкам', 'Советы новичкам', 'Tips for beginners'), L(`
    <ul><li>Не бійся питати майстра: «Що я бачу?», «Чи можу я…?» — це нормальна частина гри.</li>
    <li>Описуй дії героя, а не лише кидки: «Перекочуюсь під стіл і стріляю з арбалета» цікавіше, ніж «атакую».</li>
    <li>Бій — не єдиний шлях. Переговори, хитрість і втеча теж працюють.</li>
    <li>Грайте разом: дай іншим гравцям теж побути в центрі історії.</li>
    <li>Правила — інструмент. Останнє слово за майстром, головне — щоб усім було цікаво.</li>
    <li>Для першої гри обери простий клас: <b>Воїн</b>, <b>Варвар</b> або <b>Плут</b>.</li></ul>
    <p class="gd-credit">Правила D&D — за SRD 5.2 від Wizards of the Coast (CC BY 4.0).</p>`, `
    <ul><li>Не бойся спрашивать мастера: «Что я вижу?», «Могу ли я…?» — это нормальная часть игры.</li>
    <li>Описывай действия героя, а не только броски: «Перекатываюсь под стол и стреляю из арбалета» интереснее, чем «атакую».</li>
    <li>Бой — не единственный путь. Переговоры, хитрость и бегство тоже работают.</li>
    <li>Играйте вместе: дай другим игрокам тоже побыть в центре истории.</li>
    <li>Правила — инструмент. Последнее слово за мастером, главное — чтобы всем было интересно.</li>
    <li>Для первой игры выбери простой класс: <b>Воин</b>, <b>Варвар</b> или <b>Плут</b>.</li></ul>
    <p class="gd-credit">Правила D&D — по SRD 5.2 от Wizards of the Coast (CC BY 4.0).</p>`, `
    <ul><li>Don't be afraid to ask the GM: “What do I see?”, “Can I…?” — that's a normal part of the game.</li>
    <li>Describe what your hero does, not just the rolls: “I roll under the table and fire my crossbow” is more fun than “I attack”.</li>
    <li>Fighting isn't the only way. Talking, trickery and running away work too.</li>
    <li>Play together: let other players be the center of the story too.</li>
    <li>Rules are a tool. The GM has the last word, and what matters most is that everyone has fun.</li>
    <li>For your first game, pick a simple class: <b>Fighter</b>, <b>Barbarian</b> or <b>Rogue</b>.</li></ul>
    <p class="gd-credit">D&D rules are based on SRD 5.2 by Wizards of the Coast (CC BY 4.0).</p>`)],
];

let cur = 'start';
export function openGuide(id) {
  document.querySelector('.gd-wrap')?.remove();
  const ch = CH();
  if (id) cur = id;
  const w = document.createElement('div');
  w.className = 'gd-wrap';
  w.innerHTML = `<div class="gd-book">
    <div class="gd-top"><b>📖 ${L('Книга порад', 'Книга советов', 'Book of tips')}</b><button class="gd-x" title="${L('Закрити', 'Закрыть', 'Close')}">✖</button></div>
    <div class="gd-main"><nav class="gd-nav" data-no-tr>${ch.map(([k, ic, t]) => `<button data-ch="${k}">${ic} ${t}</button>`).join('')}</nav>
      <article class="gd-page" data-no-tr></article></div>
    <div class="gd-foot"><button data-go="-1">◀ ${L('Назад', 'Назад', 'Back')}</button><span class="gd-pn"></span><button data-go="1">${L('Далі', 'Далее', 'Next')} ▶</button></div></div>`;
  const page = w.querySelector('.gd-page');
  const show = (k) => {
    cur = k;
    const i = ch.findIndex((c) => c[0] === k), c = ch[i];
    page.innerHTML = `<h3>${c[1]} ${c[2]}</h3>${c[3]}`;
    page.scrollTop = 0;
    w.querySelectorAll('.gd-nav button').forEach((b) => b.classList.toggle('on', b.dataset.ch === k));
    w.querySelector('.gd-pn').textContent = `${i + 1} / ${ch.length}`;
  };
  const close = () => { w.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    const i = ch.findIndex((c) => c[0] === cur);
    if (e.key === 'ArrowRight' && i < ch.length - 1) show(ch[i + 1][0]);
    if (e.key === 'ArrowLeft' && i > 0) show(ch[i - 1][0]);
  };
  w.addEventListener('click', (e) => {
    if (e.target === w || e.target.closest('.gd-x')) return close();
    const b = e.target.closest('[data-ch]');
    if (b) return show(b.dataset.ch);
    const g = e.target.closest('[data-go]');
    if (g) { const i = ch.findIndex((c) => c[0] === cur) + +g.dataset.go; if (ch[i]) show(ch[i][0]); }
  });
  document.addEventListener('keydown', onKey);
  document.body.append(w);
  show(ch.some((c) => c[0] === cur) ? cur : 'start');
}
