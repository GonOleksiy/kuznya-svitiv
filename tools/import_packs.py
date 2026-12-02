# Імпорт відібраних моделей зі сторонніх CC0-паків у набори для сайту.
#   Kenney (kenney.nl), KayKit Dungeon Pack (Kay Lousberg), Fantasy Props MegaKit (Quaternius) — усі CC0 1.0.
# Текстури запікаються в кольори вершин (як у tools/make_models.py), масштаб — 1 одиниця = 1 клітинка (5 футів, ~1.5 м).
# Запуск:
#   blender -b --factory-startup --python tools/import_packs.py -- <корінь розпакованих паків> <тека виходу> [тека превʼю]
# Вихід: <тека>/kit_<набір>.glb + <тека>/kits.json (каталог для js/props3d.js і редактора).
import bpy, bmesh, sys, os, json, glob, math, colorsys
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
ROOT, OUT = argv[0], argv[1]
PREVIEW = argv[2] if len(argv) > 2 else None

PACKS = {  # префікс: (шаблон шляху, масштаб у клітинки)
    'kk': ('KayKit*/**/Assets/gltf/{}.gltf', 0.5),
    'q': ('Fantasy_Props*/Exports/glTF/{}.gltf', 0.62),
    'km': ('kenney_mini-dungeon/Models/GLB format/{}.glb', 1.5),
    'kg': ('kenney_graveyard-kit*/Models/GLB format/{}.glb', 1.0),
    'kh': ('kenney_holiday-kit/Models/GLB format/{}.glb', 1.0),
    'ks': ('kenney_survival-kit/Models/GLB format/{}.glb', 2.2),
    'kt': ('kenney_fantasy-town-kit*/Models/GLB format/{}.glb', 1.4),
    'kc': ('kenney_castle-kit/Models/GLB format/{}.glb', 1.0),
    'kn': ('kenney_nature-kit/Models/GLTF format/{}.glb', 2.0),
}
# Категорія → набір (окремий .glb, вантажиться лише коли потрібен)
KIT_OF = {'furn': 'interior', 'store': 'interior', 'table': 'interior', 'light': 'interior', 'deco': 'interior',
          'dungeon': 'dungeon', 'grave': 'grave', 'nature': 'nature', 'winter': 'winter', 'camp': 'town', 'town': 'town'}

# пак:назва | українська назва | категорія | прапорці (L — світиться, s=1.2 — свій масштаб)
LIST = """
kk:chair|Стілець|furn
kk:stool|Табурет|furn
q:Chair_1|Стілець зі спинкою|furn
q:Stool|Дерев'яний табурет|furn
q:Bench|Лава|furn
kk:table_small|Столик|furn
kk:table_small_decorated_A|Столик із посудом|furn
kk:table_small_decorated_B|Столик зі свічкою|furn
kk:table_medium|Стіл квадратний|furn
kk:table_medium_decorated_A|Стіл квадратний з їжею|furn
kk:table_medium_tablecloth|Стіл зі скатертиною|furn
kk:table_medium_tablecloth_decorated_B|Стіл зі скатертиною й посудом|furn
kk:table_long|Довгий стіл|furn
kk:table_long_decorated_A|Довгий стіл із посудом|furn
kk:table_long_decorated_C|Довгий стіл із бенкетом|furn
kk:table_long_tablecloth|Довгий стіл зі скатертиною|furn
kk:table_long_tablecloth_decorated_A|Святковий стіл|furn
kk:table_long_broken|Зламаний довгий стіл|furn
kk:table_medium_broken|Зламаний стіл|furn
q:Table_Large|Великий дерев'яний стіл|furn
q:Workbench|Верстак|furn
q:Workbench_Drawers|Верстак із шухлядами|furn
kk:bed_decorated|Ліжко з балдахіном|furn
kk:bed_frame|Каркас ліжка|furn
kk:bed_floor|Постіль на підлозі|furn
q:Bed_Twin1|Ліжко|furn
q:Bed_Twin2|Ліжко з ковдрою|furn
q:Nightstand_Shelf|Приліжкова тумба|furn
q:Cabinet|Шафа|furn
q:Bookcase_2|Книжкова шафа|furn
q:Shelf_Arch|Арочна полиця|furn
q:Shelf_Simple|Проста полиця|furn
q:Shelf_Small_Bottles|Полиця з пляшками|furn
kk:shelf_large|Великий стелаж|furn
kk:shelf_small|Полиця|furn
kk:shelf_small_candles|Полиця зі свічками|furn
kk:shelves|Стелажі|furn
q:BookStand|Підставка для книги|furn
q:WeaponStand|Стійка для зброї|furn
q:Peg_Rack|Вішалка|furn
q:Dummy|Тренувальне опудало|furn
q:Anvil|Ковадло|furn
q:Anvil_Log|Ковадло на колоді|furn
q:Cauldron|Казан|furn
kk:barrel_large|Велика бочка|store
kk:barrel_large_decorated|Бочка з краном|store
kk:barrel_small|Мала бочка|store
kk:barrel_small_stack|Бочки стосом|store
kk:keg|Барило|store
kk:keg_decorated|Барило на підставці|store
q:Barrel|Бочка|store
q:Barrel_Apples|Бочка з яблуками|store
q:Barrel_Holder|Бочка на підставці|store
kk:box_large|Великий ящик|store
kk:box_small|Ящик|store
kk:box_small_decorated|Ящик із кришкою|store
kk:box_stacked|Ящики стосом|store
kk:crates_stacked|Гора ящиків|store
q:Crate_Wooden|Дерев'яний ящик|store
q:Crate_Metal|Окутий ящик|store
q:FarmCrate_Apple|Ящик яблук|store
q:FarmCrate_Carrot|Ящик моркви|store
q:FarmCrate_Empty|Порожній ящик|store
q:Bag|Мішок|store
q:Pouch_Large|Торба|store
q:Bucket_Wooden_1|Дерев'яне відро|store
q:Bucket_Metal|Металеве відро|store
q:Pot_1|Горщик|store
q:Vase_2|Глечик|store
q:Vase_4|Ваза|store
q:Vase_Rubble_Medium|Розбита ваза|store
kk:chest|Скриня|store
kk:chest_gold|Скриня із золотом|store
q:Chest_Wood|Дерев'яна скриня|store
kk:trunk_large_A|Великий сундук|store
kk:trunk_large_B|Сундук окутий|store
kk:trunk_large_C|Сундук темний|store
kk:trunk_medium_A|Сундук|store
kk:trunk_small_A|Малий сундук|store
q:Coin_Pile|Купа монет|store
q:Coin_Pile_2|Гора монет|store
kk:coin_stack_large|Стос монет|store|s=0.25
kk:plate|Тарілка|table|s=0.25
kk:plate_food_A|Тарілка з м'ясом|table|s=0.25
kk:plate_food_B|Тарілка з хлібом|table|s=0.25
kk:plate_stack|Стос тарілок|table|s=0.25
q:Mug|Кухоль|table
q:Chalice|Келих|table
kk:bottle_A_brown|Пляшка|table|s=0.25
kk:bottle_A_labeled_green|Пляшка вина|table|s=0.25
kk:bottle_B_green|Зелена пляшка|table|s=0.25
kk:bottle_C_brown|Пляшечка|table|s=0.25
q:Potion_1|Зілля|table
q:Potion_2|Зілля в колбі|table
q:SmallBottles_1|Флакончики|table
q:Book_Stack_1|Стос книг|table
q:BookGroup_Medium_1|Книги|table
q:Scroll_1|Сувій|table
q:Scroll_2|Сувої|table
kk:keyring|В'язка ключів|table|s=0.25
q:Key_Gold|Золотий ключ|table
q:Rope_1|Моток мотузки|table
q:Chain_Coil|Ланцюг|table
q:Whetstone|Точильний камінь|table
kk:candle_lit|Свічка|light|L,s=0.25
kk:candle_triple|Три свічки|light|L,s=0.25
kk:candle_thin_lit|Тонка свічка|light|L,s=0.25
kk:candle_melted|Оплавлена свічка|light|s=0.25
q:CandleStick_Stand|Свічник на ніжці|light|L
q:CandleStick_Triple|Потрійний свічник|light|L
q:Chandelier|Люстра|light|L
q:Lantern_Wall|Настінний ліхтар|light|L
q:Torch_Metal|Смолоскип у тримачі|light|L
kk:torch_lit|Смолоскип|light|L
kk:torch_mounted|Настінний смолоскип|light|L
kk:banner_red|Червоний стяг|deco
kk:banner_blue|Синій стяг|deco
kk:banner_green|Зелений стяг|deco
kk:banner_patternA_red|Стяг із візерунком|deco
kk:banner_patternB_blue|Синій стяг із візерунком|deco
kk:banner_patternC_yellow|Жовтий стяг|deco
kk:banner_shield_red|Стяг із щитом|deco
kk:banner_triple_yellow|Потрійний стяг|deco
kk:banner_thin_white|Вузький стяг|deco
q:Banner_1|Прапор на древку|deco
q:Banner_2|Хоругва|deco
kk:sword_shield|Меч і щит|deco
kk:sword_shield_gold|Золотий меч і щит|deco
kk:sword_shield_broken|Зламана зброя|deco
q:Shield_Wooden|Дерев'яний щит|deco
q:Sword_Bronze|Бронзовий меч|deco
q:Axe_Bronze|Сокира|deco
q:Pickaxe_Bronze|Кайло|deco
q:Stall_Empty|Ятка|town
q:Stall_Cart_Empty|Торговий візок|town
kk:pillar|Колона|dungeon
kk:pillar_decorated|Різьблена колона|dungeon
kk:column|Масивна колона|dungeon
kk:rubble_half|Уламки|dungeon
kk:rubble_large|Завал|dungeon
kk:barrier|Загорожа|dungeon
kk:barrier_column|Стовпчик загорожі|dungeon
kk:floor_tile_big_spikes|Пастка з шипами|dungeon
kk:floor_tile_grate|Решітка в підлозі|dungeon
kk:keyring_hanging|Ключі на гачку|dungeon
q:Cage_Small|Клітка|dungeon
km:banner|Стяг (мульт.)|dungeon
km:barrel|Бочка (мульт.)|dungeon
km:chair|Стілець (мульт.)|dungeon
km:chest|Скриня (мульт.)|dungeon
km:column|Колона (мульт.)|dungeon
km:pot|Горщик (мульт.)|dungeon
km:rocks|Каміння (мульт.)|dungeon
km:stones|Камінці (мульт.)|dungeon
km:table|Стіл (мульт.)|dungeon
km:trap|Пастка (мульт.)|dungeon
km:wood-structure|Дерев'яне кріплення|dungeon
km:wood-support|Підпора шахти|dungeon
km:shield-round|Круглий щит|dungeon
kg:altar-stone|Кам'яний вівтар|grave
kg:altar-wood|Дерев'яний вівтар|grave
kg:bench|Цвинтарна лава|grave
kg:bench-damaged|Стара лава|grave
kg:border-pillar|Стовп огорожі|grave
kg:candle|Свічка на могилі|grave|L
kg:candle-multiple|Свічки|grave|L
kg:coffin|Труна|grave
kg:coffin-old|Стара труна|grave
kg:column-large|Велика колона|grave
kg:cross|Хрест|grave
kg:cross-column|Хрест на колоні|grave
kg:cross-wood|Дерев'яний хрест|grave
kg:crypt-small|Малий склеп|grave
kg:crypt|Склеп|grave
kg:debris|Кам'яні уламки|grave
kg:debris-wood|Трухляві дошки|grave
kg:fire-basket|Жаровня|grave|L
kg:grave|Свіжа могила|grave
kg:grave-border|Могила з бордюром|grave
kg:gravestone-bevel|Надгробок|grave
kg:gravestone-broken|Розбитий надгробок|grave
kg:gravestone-cross|Надгробок-хрест|grave
kg:gravestone-cross-large|Великий хрест|grave
kg:gravestone-debris|Уламки надгробка|grave
kg:gravestone-decorative|Різьблений надгробок|grave
kg:gravestone-roof|Надгробок із дашком|grave
kg:gravestone-round|Круглий надгробок|grave
kg:gravestone-wide|Широкий надгробок|grave
kg:hay-bale|Тюк сіна|grave
kg:iron-fence|Ковані ґрати|grave
kg:iron-fence-damaged|Погнуті ґрати|grave
kg:fence|Дерев'яний паркан|grave
kg:fence-damaged|Поламаний паркан|grave
kg:lantern-candle|Ліхтар зі свічкою|grave|L
kg:lantern-glass|Скляний ліхтар|grave|L
kg:lightpost-single|Ліхтарний стовп|grave|L
kg:lightpost-double|Подвійний ліхтар|grave|L
kg:pillar-large|Кам'яний стовп|grave
kg:pillar-obelisk|Обеліск|grave
kg:pillar-small|Стовпчик|grave
kg:pine|Темна ялина|grave
kg:pine-crooked|Крива ялина|grave
kg:pine-fall|Повалена ялина|grave
kg:pumpkin|Гарбуз|grave
kg:pumpkin-carved|Гарбуз-ліхтар|grave|L
kg:pumpkin-tall-carved|Високий гарбуз-ліхтар|grave|L
kg:rocks|Валуни|grave
kg:rocks-tall|Скеля|grave
kg:shovel-dirt|Лопата в землі|grave
kg:stone-wall|Кам'яна стінка|grave
kg:stone-wall-damaged|Зруйнована стінка|grave
kg:trunk|Пень|grave
kg:trunk-long|Колода|grave
kg:urn-round|Кругла урна|grave
kg:urn-square|Квадратна урна|grave
kh:bench|Засніжена лава|winter
kh:lantern|Ліхтар|winter|L
kh:present-a-cube|Подарунок|winter
kh:present-b-round|Круглий подарунок|winter
kh:rocks-large|Засніжені валуни|winter
kh:rocks-medium|Засніжене каміння|winter
kh:rocks-small|Камінці в снігу|winter
kh:sled|Санчата|winter
kh:sled-long|Сани|winter
kh:snow-bunker|Снігова стінка|winter
kh:snow-pile|Замет|winter
kh:snowman|Сніговик|winter
kh:snowman-hat|Сніговик у капелюсі|winter
kh:tree-snow-a|Засніжена ялина|winter
kh:tree-snow-b|Засніжена ялинка|winter
kh:tree-snow-c|Висока засніжена ялина|winter
kh:tree-decorated-snow|Прикрашена ялина|winter|L
kh:tree|Ялина|winter
kh:reindeer|Північний олень|winter
kh:candy-cane-red|Льодяник|winter
kh:wreath-decorated|Вінок|winter
kh:cabin-fence|Паркан хатинки|winter
ks:barrel-open|Відкрита бочка|camp
ks:bedroll|Спальник|camp
ks:bedroll-frame|Похідне ліжко|camp
ks:bedroll-packed|Скручений спальник|camp
ks:bucket|Відро|camp
ks:campfire-pit|Вогнище|camp|L
ks:campfire-stand|Вогнище з рожном|camp|L
ks:campfire-fishing-stand|Сушарка для риби|camp
ks:resource-planks|Дошки|camp
ks:resource-stone|Камінь для будівлі|camp
ks:resource-wood|Дрова|camp
ks:signpost|Дороговказ|camp
ks:signpost-single|Вказівник|camp
ks:tent|Намет|camp
ks:tent-canvas|Навіс|camp
ks:workbench|Похідний верстак|camp
ks:workbench-anvil|Ковадло табору|camp
ks:workbench-grind|Точило|camp
ks:box-large-open|Відкритий ящик|camp
ks:fence-fortified|Частокіл|camp
kt:cart|Віз|town
kt:cart-high|Високий віз|town
kt:fountain-round|Фонтан|town
kt:fountain-square-detail|Квадратний фонтан|town
kt:lantern|Вуличний ліхтар|town|L
kt:stall|Ринкова ятка|town
kt:stall-green|Зелена ятка|town
kt:stall-red|Червона ятка|town
kt:stall-bench|Прилавок|town
kt:stall-stool|Ринковий стільчик|town
kt:banner-green|Зелений прапор|town
kt:banner-red|Червоний прапор|town
kt:fence|Паркан|town
kt:fence-broken|Зламаний паркан|town
kt:fence-gate|Хвіртка|town
kt:hedge|Живопліт|town
kt:hedge-large|Високий живопліт|town
kt:pillar-stone|Кам'яний стовп|town
kt:pillar-wood|Дерев'яний стовп|town
kt:wheel|Колесо|town
kt:rock-large|Брила|town
kt:tree|Дерево|town
kt:tree-crooked|Криве дерево|town
kt:tree-high-round|Високе дерево|town
kc:flag|Прапор замку|town
kc:flag-banner-long|Довгий прапор|town
kc:flag-pennant|Вимпел|town
kc:siege-ballista|Баліста|town
kc:siege-catapult|Катапульта|town
kc:siege-ram|Таран|town
kc:siege-trebuchet|Требушет|town
kc:siege-tower|Облогова вежа|town
kc:siege-catapult-demolished|Зруйнована катапульта|town
kn:tree_default|Листяне дерево|nature
kn:tree_oak|Дуб|nature
kn:tree_fat|Розлоге дерево|nature
kn:tree_detailed|Густе дерево|nature
kn:tree_cone|Кипарис|nature
kn:tree_tall|Високе дерево|nature
kn:tree_thin|Тонке дерево|nature
kn:tree_default_fall|Осіннє дерево|nature
kn:tree_oak_fall|Осінній дуб|nature
kn:tree_fat_fall|Осіннє розлоге дерево|nature
kn:tree_default_dark|Темне дерево|nature
kn:tree_cone_dark|Темний кипарис|nature
kn:tree_plateau|Акація|nature
kn:tree_pineDefaultA|Сосна|nature
kn:tree_pineRoundA|Кругла ялина|nature
kn:tree_pineTallA_detailed|Висока ялина|nature
kn:tree_pineSmallA|Ялинка|nature
kn:tree_palmTall|Висока пальма|nature
kn:tree_palmBend|Похила пальма|nature
kn:tree_palmDetailedShort|Пальма|nature
kn:cactus_short|Кактус|nature
kn:cactus_tall|Високий кактус|nature
kn:rock_largeA|Велика скеля|nature
kn:rock_largeC|Брила|nature
kn:rock_tallA|Скелястий виступ|nature
kn:rock_tallE|Гостра скеля|nature
kn:rock_smallA|Камінь|nature
kn:stone_largeA|Сірий валун|nature
kn:stone_tallA|Сіра скеля|nature
kn:stone_smallC|Сірий камінь|nature
kn:plant_bush|Кущ|nature
kn:plant_bushDetailed|Густий кущ|nature
kn:plant_bushLarge|Великий кущ|nature
kn:plant_bushTriangle|Кущ-конус|nature
kn:grass_large|Висока трава|nature
kn:grass_leafsLarge|Папороть|nature
kn:flower_redA|Червоні квіти|nature
kn:flower_purpleA|Фіолетові квіти|nature
kn:flower_yellowA|Жовті квіти|nature
kn:mushroom_red|Мухомор|nature
kn:mushroom_redGroup|Мухомори|nature
kn:mushroom_tanGroup|Опеньки|nature
kn:mushroom_redTall|Високий мухомор|nature
kn:lily_large|Латаття|nature
kn:log|Колода|nature
kn:log_large|Велика колода|nature
kn:log_stack|Дрова стосом|nature
kn:log_stackLarge|Гора колод|nature
kn:stump_old|Старий пень|nature
kn:stump_round|Пень|nature
kn:stump_roundDetailed|Пень із корінням|nature
kn:campfire_stones|Багаття в камінні|nature|L
kn:campfire_logs|Багаття|nature|L
kn:tent_detailedOpen|Відкритий намет|nature
kn:tent_smallClosed|Малий намет|nature
kn:statue_head|Кам'яна голова|nature
kn:statue_obelisk|Стародавній обеліск|nature
kn:statue_column|Стародавня колона|nature
kn:statue_columnDamaged|Зруйнована колона|nature
kn:statue_ring|Кам'яне кільце|nature
kn:statue_block|Кам'яний блок|nature
kn:crop_pumpkin|Гарбуз на грядці|nature
kn:crop_melon|Диня|nature
kn:crops_cornStageD|Кукурудза|nature
kn:crops_wheatStageB|Пшениця|nature
kn:pot_large|Великий горщик|nature
kn:canoe|Каное|nature
kn:sign|Табличка|nature
kn:fence_simple|Тин|nature
kn:fence_planks|Дощаний паркан|nature
kn:fence_gate|Ворітця|nature
kn:bed|Ліжко з соломи|nature
"""

MAX_TRIS = {'q': 800}  # Quaternius детальніший — спрощуємо сильніше
MAX_TRIS_DEFAULT = 1500


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def lin_to_srgb(c):
    c = max(0.0, min(1.0, c))
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


IMG_CACHE = {}


def teal_to_green(c):
    # У Kenney Nature Kit листя бірюзове — на нашій траві виглядає чужим; зсуваємо до зеленого
    r, g, b = (lin_to_srgb(x) for x in c)
    h, sat, v = colorsys.rgb_to_hsv(r, g, b)
    if 0.38 < h < 0.56 and sat > 0.2:
        h = 0.29 + (h - 0.38) * 0.25
        sat *= 0.85
        v *= 0.82
    r, g, b = colorsys.hsv_to_rgb(h, sat, v)
    return tuple(srgb_to_lin(x) for x in (r, g, b))


RECOLOR = {'kn': teal_to_green}


def image_array(img):
    key = img.name
    if key not in IMG_CACHE:
        w, h = img.size
        a = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(a)
        a = a.reshape(h, w, 4)
        lin = img.colorspace_settings.name.lower() not in ('srgb',)
        IMG_CACHE[key] = (a, lin)
    return IMG_CACHE[key]


def mat_source(m):
    """(масив текстури, лінійна?) або базовий колір (лінійний)."""
    if not m or not m.use_nodes:
        return None, (0.6, 0.6, 0.6)
    bsdf = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf:
        return None, (0.6, 0.6, 0.6)
    inp = bsdf.inputs['Base Color']
    col = tuple(inp.default_value[:3])
    # Шукаємо зображення вгору по ланцюжку від Base Color
    stack = [l.from_node for l in inp.links]
    seen = set()
    while stack:
        n = stack.pop()
        if n in seen:
            continue
        seen.add(n)
        if n.type == 'TEX_IMAGE' and n.image and n.image.size[0] > 0:
            return image_array(n.image), col
        for i in n.inputs:
            stack += [l.from_node for l in i.links]
    return None, col


def sample(arr, u, v):
    a, lin = arr
    h, w = a.shape[:2]
    x = int((u % 1.0) * w) % w
    y = int((v % 1.0) * h) % h
    r, g, b = a[y, x, :3]
    if not lin:
        r, g, b = srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b)
    return r, g, b


def bake_colors(ob, prefix=''):
    me = ob.data
    srcs = [mat_source(m) for m in me.materials] or [(None, (0.6, 0.6, 0.6))]
    uv = me.uv_layers.active.data if me.uv_layers.active else None
    old = next((a for a in me.color_attributes), None)
    oldv = None
    if old is not None and not any(s[0] for s in srcs):
        oldv = old  # вершинні кольори з паку, якщо немає текстури
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for p in me.polygons:
        arr, base = srcs[min(p.material_index, len(srcs) - 1)]
        if arr is not None and uv is not None:
            us = [uv[li].uv for li in p.loop_indices]
            cu = sum(u.x for u in us) / len(us); cv = sum(u.y for u in us) / len(us)
            pts = [(cu, cv)] + [(cu + (u.x - cu) * 0.5, cv + (u.y - cv) * 0.5) for u in us[:4]]
            cs = [sample(arr, a, b) for a, b in pts]
            c = tuple(sum(x[i] for x in cs) / len(cs) * base[i] for i in range(3))
        else:
            c = base
        if prefix in RECOLOR:
            c = RECOLOR[prefix](c)
        c = tuple(srgb_to_lin(round(lin_to_srgb(x) * 31) / 31) for x in c)
        for li in p.loop_indices:
            attr.data[li].color = (c[0], c[1], c[2], 1.0)
    for a in list(me.color_attributes):
        if a.name != 'Col':
            me.color_attributes.remove(a)
    me.color_attributes.active_color = me.color_attributes['Col']
    try:
        me.color_attributes.render_color_index = me.color_attributes.active_color_index
    except Exception:
        pass


def vcol_material():
    m = bpy.data.materials.get('vcol')
    if m:
        return m
    m = bpy.data.materials.new('vcol')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    a = nt.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'Col'
    nt.links.new(a.outputs['Color'], bsdf.inputs['Base Color'])
    return m


def find_file(prefix, name):
    pat, _ = PACKS[prefix]
    fs = glob.glob(os.path.join(ROOT, pat.format(name)), recursive=True)
    return fs[0] if fs else None


def import_one(prefix, name, mid, scale):
    f = find_file(prefix, name)
    if not f:
        print('MISSING', prefix, name)
        return None
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    if not meshes:
        for o in new:
            bpy.data.objects.remove(o)
        print('EMPTY', f)
        return None
    # Окремі копії даних, застосування трансформацій, запікання кольорів
    for o in meshes:
        o.data = o.data.copy()
        bake_colors(o, prefix)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    # Відв'язуємо від батьків зі збереженням положення
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    names = [o.name for o in new]
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    for n in names:
        o = bpy.data.objects.get(n)
        if o is not None and o != ob:
            bpy.data.objects.remove(o)
    me = ob.data
    # Без UV і матеріалів пака — лише кольори вершин
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.materials.clear()
    me.materials.append(vcol_material())
    # Спрощення важких моделей
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    lim = MAX_TRIS.get(prefix, MAX_TRIS_DEFAULT)
    if tris > lim:
        mod = ob.modifiers.new('dec', 'DECIMATE')
        mod.ratio = lim / tris
        bpy.ops.object.modifier_apply(modifier=mod.name)
    # Масштаб і центр: низ на 0, центр площі в нулі
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    xs = [v.co.x for v in bm.verts]; ys = [v.co.y for v in bm.verts]; zs = [v.co.z for v in bm.verts]
    c = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs)))
    for v in bm.verts:
        v.co = (v.co - c) * scale
    d = [max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3)]
    bm.to_mesh(me)
    bm.free()
    me.name = mid
    ob.name = mid
    ob.location = (0, 0, 0)
    return ob, tuple(round(x, 3) for x in d), sum(len(p.vertices) - 2 for p in me.polygons)


bpy.ops.wm.read_factory_settings(use_empty=True)
os.makedirs(OUT, exist_ok=True)
catalog = {}
by_kit = {}
for line in LIST.strip().splitlines():
    parts = line.split('|')
    src, label, cat = parts[0], parts[1], parts[2]
    flags = parts[3].split(',') if len(parts) > 3 else []
    prefix, name = src.split(':')
    scale = PACKS[prefix][1]
    for fl in flags:
        if fl.startswith('s='):
            scale = float(fl[2:])
    mid = f"{prefix}_{name.lower().replace('-', '_')}"
    r = import_one(prefix, name, mid, scale)
    if not r:
        continue
    ob, (sx, sy, sz), tris = r
    kit = KIT_OF[cat]
    by_kit.setdefault(kit, []).append(ob)
    # Blender X → three X, Blender Y → three -Z: ширина й глибина
    catalog[mid] = {'kit': kit, 'cat': cat, 'label': label, 'size': [sx, sy, sz], 'tris': tris,
                    **({'light': 1} if 'L' in flags else {})}
print('imported', len(catalog))

# Експорт кожного набору окремо
kw = dict(export_format='GLB', export_apply=True, export_yup=True, export_normals=False,
          export_texcoords=False, export_materials='EXPORT', export_extras=False, use_selection=True)
for kit, obs in by_kit.items():
    bpy.ops.object.select_all(action='DESELECT')
    for i, o in enumerate(obs):
        o.select_set(True)
    path = os.path.join(OUT, f'kit_{kit}.glb')
    try:
        bpy.ops.export_scene.gltf(filepath=path, **kw, export_vertex_color='ACTIVE')
    except TypeError:
        bpy.ops.export_scene.gltf(filepath=path, **kw, export_colors=True)
    print('saved', path, len(obs), os.path.getsize(path))
json.dump({'credits': 'Kenney (kenney.nl), KayKit Dungeon Pack (Kay Lousberg, kaylousberg.com), Fantasy Props MegaKit (Quaternius, quaternius.com) — CC0 1.0',
           'models': catalog}, open(os.path.join(OUT, 'kits.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# ---------------- Превʼю (контактні аркуші по наборах) ----------------
if PREVIEW:
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'
    sc.display.shading.color_type = 'VERTEX'
    sc.display.shading.show_shadows = False
    w = bpy.data.worlds.new('w'); w.color = (0.12, 0.12, 0.14); sc.world = w
    sc.render.resolution_x, sc.render.resolution_y = 1800, 1100
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'
    for kit, obs in by_kit.items():
        for o in bpy.data.objects:
            if o.type == 'MESH':
                o.hide_render = o not in obs
        per = math.ceil(math.sqrt(len(obs) * 1.6))
        step = max(max(o.dimensions.x, o.dimensions.y) for o in obs) * 0.55 + 1.2
        step = min(step, 3.5)
        for i, o in enumerate(obs):
            o.location = ((i % per) * step, -(i // per) * step, 0)
        rows = math.ceil(len(obs) / per)
        c = Vector(((per - 1) * step / 2, -(rows - 1) * step / 2, 0.5))
        eye = c + Vector((0, -20, 20))
        cam.location = eye
        cam.rotation_euler = (c - eye).to_track_quat('-Z', 'Y').to_euler()
        cam.data.ortho_scale = max(per * step, rows * step * 1.64 * 0.75) * 1.05
        sc.render.filepath = f'{PREVIEW}_{kit}.png'
        bpy.ops.render.render(write_still=True)
        print('preview', sc.render.filepath)
