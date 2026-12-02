# Каталог моделей зі сторонніх CC0-паків (Kenney, KayKit, Quaternius): розміри, трикутники, текстури.
# Запуск: blender -b --factory-startup --python tools/pack_catalog.py -- <корінь паків> <вихід.json>
import bpy, sys, os, json, glob
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
root, out = argv[0], argv[1]
PATTERNS = {
    'kaykit': 'KayKit*/**/Assets/gltf/*.gltf',
    'quat': 'Fantasy_Props*/Exports/glTF/*.gltf',
    'k_castle': 'kenney_castle-kit/Models/GLB format/*.glb',
    'k_town': 'kenney_fantasy-town-kit*/Models/GLB format/*.glb',
    'k_grave': 'kenney_graveyard-kit*/Models/GLB format/*.glb',
    'k_holiday': 'kenney_holiday-kit/Models/GLB format/*.glb',
    'k_mini': 'kenney_mini-dungeon/Models/GLB format/*.glb',
    'k_nature': 'kenney_nature-kit/Models/GLTF format/*.glb',
    'k_survival': 'kenney_survival-kit/Models/GLB format/*.glb',
}
res = {}
for pack, pat in PATTERNS.items():
    files = sorted(glob.glob(os.path.join(root, pat), recursive=True))
    for f in files:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        try:
            bpy.ops.import_scene.gltf(filepath=f)
        except Exception as e:
            print('FAIL', f, e)
            continue
        lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3); tris = 0; imgs = set(); mats = set()
        for o in bpy.context.scene.objects:
            if o.type != 'MESH':
                continue
            for v in o.data.vertices:
                w = o.matrix_world @ v.co
                lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
            tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
            for m in o.data.materials:
                if not m:
                    continue
                mats.add(m.name)
                if m.use_nodes:
                    for n in m.node_tree.nodes:
                        if n.type == 'TEX_IMAGE' and n.image:
                            imgs.add(os.path.basename(n.image.filepath or n.image.name))
        name = os.path.splitext(os.path.basename(f))[0]
        d = hi - lo
        # Blender Z — висота; X/Y — площа
        res[f'{pack}/{name}'] = {'file': os.path.relpath(f, root), 'size': [round(d.x, 3), round(d.y, 3), round(d.z, 3)],
                                 'min': [round(lo.x, 3), round(lo.y, 3), round(lo.z, 3)], 'tris': tris, 'mats': sorted(mats), 'imgs': sorted(imgs)}
    print(pack, len(files))
json.dump(res, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print('done', len(res))
