import json, sys, io
# usage: python -I tools/make_icons.py <icons.json з @iconify-json/game-icons> js/icons-data.js
# usage: python -I make_icons.py <icons.json> <out js>
MAP = {
    '🤝': 'shaking-hands',
    '💡': 'light-bulb',
    '🪟': 'window', '🪵': 'wood-pile', '🩹': 'bandage-roll', '📋': 'files', '📌': 'pin', '🧊': 'ice-cube', '🌟': 'star-formation', '♟': 'chess-pawn', '🏪': 'shop', '🛋': 'sofa',
    '🐦': 'raven', '💎': 'cut-diamond', '🐍': 'snake',
    '🔮': 'crystal-ball', '⚖': 'scales', '⛏': 'war-pick', '⚰': 'coffin', '🐫': 'camel', '🗼': 'watchtower', '📏': 'measure-tape', '🐌': 'snail', '❌': 'cross-mark', '✥': 'move',
    '📄': 'scroll-quill', '🌪': 'tornado', '🧠': 'brain', '🌑': 'eclipse', '📝': 'quill-ink', '✅': 'check-mark', '★': 'round-star',
    '🏚': 'broken-wall', '☁': 'sun-cloud', '⛈': 'lightning-storm', '🌨': 'snowing', '🌬': 'windy-stripes', '🛤': 'road', '📅': 'calendar', '🌦': 'sun-cloud', '⚓': 'anchor', '⛩': 'pagoda', '❓': 'help', '🪣': 'full-wood-bucket', '🍖': 'ham-shank', '🍞': 'bread', '🐢': 'turtle', '🐎': 'horse-head', '🚶': 'walking-boot', '🌇': 'sunset', '🌆': 'sunset', '🌅': 'sunrise', '🙈': 'blindfold', '☀': 'sun', '📍': 'position-marker', '⭕': 'circle', '💧': 'water-drop', '🌧': 'raining',
    '🎒': 'knapsack', '🎓': 'graduate-cap', '⚡': 'lightning-helix', '⭐': 'round-star', '✨': 'sparkles', '✖': 'cross-mark', '✕': 'cross-mark', '🏰': 'castle', '🎨': 'palette', '🗺': 'treasure-map',
    '📚': 'bookshelf', '📜': 'scroll-unfurled', '🤖': 'crystal-ball', '🪄': 'fairy-wand', '✋': 'open-palm', '🖐': 'open-palm', '🐇': 'rabbit', '🧍': 'person', '🏋': 'weight-lifting-up', '🧲': 'magnet', '🎭': 'drama-masks', '🪽': 'feathered-wing', '💨': 'dust-cloud', '🫥': 'invisible', '🤢': 'vomiting', '🧪': 'test-tubes', '🔧': 'spanner', '🐻': 'bear-head', '⏬': 'plain-arrow', '✔': 'check-mark', '✓': 'check-mark',
    '🔀': 'perspective-dice-six-faces-random', '🗝': 'key', '🌐': 'globe', '🎲': 'perspective-dice-six-faces-random',
    '🔁': 'cycle', '🌀': 'magic-portal', '🔄': 'cycle', '⚔': 'crossed-swords', '🚪': 'door', '🌫': 'fog', '⬆': 'arrow-up', '⬇': 'plain-arrow',
    '✂': 'scissors', '🧝': 'woman-elf-face', '⚙': 'cog', '🖼': 'portrait', '✏': 'quill-ink', '⛰': 'mountains',
    '⚠': 'hazard-sign', '🪑': 'wooden-chair', '🎵': 'musical-notes', '🧙': 'wizard-face', '🎯': 'archery-target',
    '🛡': 'shield', '🧽': 'soap', '🪜': 'stairs', '👁': 'eye-target', '➕': 'health-normal', '▶': 'play-button',
    '🎉': 'party-popper', '🍺': 'beer-stein', '❤': 'heart-beats', '🎮': 'tabletop-players', '💀': 'skull-crossed-bones',
    '🔒': 'padlock', '🔓': 'padlock-open', '⚒': 'anvil-impact', '🕳': 'hole', '💾': 'save', '🔑': 'key',
    '🕯': 'candle-light', '📦': 'wooden-crate', '🏠': 'house', '⏳': 'hourglass', '🏃': 'run', '🌿': 'oak-leaf',
    '🌲': 'pine-tree', '❄': 'snowflake-1', '📨': 'envelope', '🔥': 'fire', '🗡': 'broadsword', '🧑': 'person',
    '🖌': 'paint-brush', '🧹': 'broom', '📤': 'cloud-upload', '📥': 'cloud-download', '🔗': 'linked-rings',
    '📁': 'open-folder', '💳': 'coins', '💪': 'biceps', '📿': 'prayer-beads', '🛏': 'bed', '⛪': 'church',
    '🛍': 'shopping-bag', '⚗': 'round-bottom-flask', '🏛': 'greek-temple', '☠': 'skull-crossed-bones',
    '🏁': 'checkered-flag', '↩': 'return-arrow', '👤': 'cowled', '🗑': 'trash-can', '🧱': 'brick-wall',
    '🌊': 'waves', '🪦': 'tombstone', '⛺': 'camping-tent', '🏘': 'village', '🏆': 'trophy-cup', '🌙': 'moon',
    '💥': 'spiky-explosion', '💚': 'heart-plus', '📱': 'smartphone', '⏸': 'pause-button', '🐸': 'frog',
    '🏜': 'desert', '🦇': 'bat', '🎈': 'party-flags', '🧭': 'compass', '😨': 'terror', '🧔': 'dwarf-face',
    '🏹': 'bow-arrow', '🥷': 'hood', '😇': 'angel-wings', '✝': 'holy-symbol', '🎤': 'lyre', '🤴': 'crown',
    '👑': 'crown', '🌾': 'wheat', '👴': 'wizard-staff', '🧛': 'vampire-dracula', '🩸': 'blood',
    '🧟': 'shambling-zombie', '🦴': 'crossed-bones', '👺': 'goblin-head', '👹': 'orc-head', '🧌': 'troll',
    '👻': 'ghost', '🐺': 'wolf-head', '🕷': 'hanging-spider', '🐉': 'dragon-head', '🎨x': 'palette',
    '🆓': 'present', '🟫': 'stone-block', '🟨': 'sand-castle', '⬛': 'stone-block', '↶': 'anticlockwise-rotation',
    '↷': 'clockwise-rotation', '📖': 'open-book', '🟠': 'padlock', '⚪': 'padlock', '🟡': 'padlock', '⚫': 'padlock', '▲': 'arrow-up', '▼': 'plain-arrow', '↕': 'resize', '🎻': 'violin', '🐲': 'dragon-head', '🗿': 'stone-bust', '🍄': 'spotted-mushroom', '🪨': 'rock-golem', '🦊': 'fox-head', '🦉': 'barn-owl', '🕸': 'spider-web', '🐾': 'paw', '🔔': 'ringing-bell', '🃏': 'card-random', '🚩': 'knight-banner', '🧰': 'toolbox', '💍': 'diamond-ring', '🎖': 'medal', '🦉x': 'barn-owl',
    '💤': 'night-sleep', '📲': 'smartphone', '🎶': 'harp', '🕊': 'dove', '🌞': 'sun-priest', '🪘': 'tambourine', '🐚': 'spiral-shell', '🌋': 'volcano', '🛶': 'canoe', '🤼': 'grapple', '🧿': 'brass-eye', '🪭': 'handheld-fan', '🪔': 'magic-lamp', '🐐': 'goat', '🐂': 'minotaur', '🦭': 'walrus-head', '🍀': 'clover', '🏡': 'family-house', '🌩': 'lightning-arc', '🍃': 'falling-leaf', '🏔': 'mountaintop', '🦅': 'eagle-head', '💃': 'lotus-flower', '🧞': 'magic-lamp', '🐜': 'ant', '🔨': 'hammer-nails', '🌗': 'moon-claws', '🧚': 'fairy', '🐃': 'griffin-symbol', '🐴': 'horse-head', '🦄': 'unicorn', '🌳': 'oak', '🐊': 'croc-jaws', '🌌': 'galaxy', '🏺': 'amphora', '🪶': 'feather', '🪷': 'lotus', '🥁': 'drum', '🪃': 'boomerang', '☥': 'ankh', '🐆': 'saber-toothed-cat-head', '🦝': 'raccoon-head', '🐈': 'cat', '🏮': 'paper-lantern', '😈': 'imp-laugh', '🥋': 'black-belt', '🧒': 'bad-gnome', '🪓': 'battle-axe', '➡': 'arrow-right', '🔍': 'magnifying-glass', '🔎': 'magnifying-glass', '🕒': 'sundial', '🪧': 'direction-signs', '👊': 'fist',
}
d = json.load(io.open(sys.argv[1], encoding='utf-8'))
icons = d['icons']
aliases = d.get('aliases', {})
missing, used, emo = [], {}, {}
rot = lambda b, a: f'<g transform="rotate({a} 256 256)">{b}</g>'
icons['arrow-up'] = {'body': rot(icons['plain-arrow']['body'], 180)}
icons['arrow-right'] = {'body': rot(icons['plain-arrow']['body'], -90)}
# Значки без емодзі (стани на фігурках тощо) — беруться за назвою
EXTRA = ['blindfold', 'heart-inside', 'hearing-disabled', 'tired-eye', 'terror', 'grab', 'swirl-ring', 'electric', 'stone-bust',
         'poison-bottle', 'falling', 'manacles', 'knockout', 'night-sleep']
for n in EXTRA:
    if n in icons:
        used[n] = icons[n]['body']
    else:
        missing.append(f'(extra) {n}')
for e, n in MAP.items():
    if e.endswith('x'):
        continue
    nn = n if n in icons else aliases.get(n, {}).get('parent')
    if not nn or nn not in icons:
        missing.append(f'{e} {n}')
        continue
    used[n] = icons[nn]['body']
    emo[e] = n
io.open(sys.argv[2] + '.missing.txt', 'w', encoding='utf-8').write('\n'.join(missing))
if missing:
    print('MISSING', len(missing))
    sys.exit(1)
head = """// 🛡 Золоті іконки замість емодзі в інтерфейсі.
// Малюнки — game-icons.net (автори: Lorc, Delapouite та інші), ліцензія CC BY 3.0:
// https://creativecommons.org/licenses/by/3.0/ — у шляхах змінено лише формат (iconify-json).
// Згенеровано tools-скриптом з @iconify-json/game-icons; повторна генерація перепише файл.
"""
out = head + 'export const GI = ' + json.dumps(used, ensure_ascii=False, separators=(',', ':')) + ';\n'
out += 'export const EMOJI = ' + json.dumps(emo, ensure_ascii=False, separators=(',', ':')) + ';\n'
io.open(sys.argv[2], 'w', encoding='utf-8', newline='\n').write(out)
print('ok', len(used), len(emo), len(out))
