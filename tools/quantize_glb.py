# Стискає GLB з tools/import_packs.py: позиції → int16 (KHR_mesh_quantization, масштаб у вузлі),
# кольори → uint8. Приблизно −40% розміру. js/props3d.js розпаковує позиції назад у float.
# Запуск: python tools/quantize_glb.py assets/models/kit_*.glb
import json, struct, sys, glob
import numpy as np

STEP = 1 / 2048  # крок сітки позицій у клітинках (≈0.7 мм) — непомітно


def read_glb(path):
    b = open(path, 'rb').read()
    assert b[:4] == b'glTF'
    off, j, bin_ = 12, None, b''
    while off < len(b):
        ln, typ = struct.unpack('<I4s', b[off:off + 8])
        chunk = b[off + 8:off + 8 + ln]
        if typ == b'JSON':
            j = json.loads(chunk)
        elif typ == b'BIN\x00':
            bin_ = chunk
        off += 8 + ln
    return j, bin_


def acc_array(j, bin_, i):
    a = j['accessors'][i]
    bv = j['bufferViews'][a['bufferView']]
    ct = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8, 5122: np.int16}[a['componentType']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride')
    isz = np.dtype(ct).itemsize
    if stride and stride != isz * n:
        raw = np.frombuffer(bin_, dtype=np.uint8, count=stride * a['count'], offset=start).reshape(a['count'], stride)
        arr = raw[:, :isz * n].copy().view(ct).reshape(a['count'], n)
    else:
        arr = np.frombuffer(bin_, dtype=ct, count=a['count'] * n, offset=start).reshape(a['count'], n).copy()
    if a.get('normalized') and ct == np.uint16:
        arr = arr.astype(np.float32) / 65535
    elif a.get('normalized') and ct == np.uint8:
        arr = arr.astype(np.float32) / 255
    return arr


def quantize(path):
    j, bin_ = read_glb(path)
    if 'KHR_mesh_quantization' in j.get('extensionsUsed', []):
        print('вже стиснуто', path)
        return
    out = bytearray()
    views, accs = [], []

    def add_view(data, stride=None, target=None):
        while len(out) % 4:
            out.append(0)
        v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)}
        if stride:
            v['byteStride'] = stride
        if target:
            v['target'] = target
        out.extend(data)
        views.append(v)
        return len(views) - 1

    scale = STEP
    for mesh in j['meshes']:
        for prim in mesh['primitives']:
            pos = acc_array(j, bin_, prim['attributes']['POSITION'])
            q = np.round(pos / scale)
            assert np.abs(q).max() < 32767, path
            q = q.astype(np.int16)
            padded = np.zeros((len(q), 4), dtype=np.int16)
            padded[:, :3] = q
            vi = add_view(padded.tobytes(), 8, 34962)
            accs.append({'bufferView': vi, 'componentType': 5122, 'count': len(q), 'type': 'VEC3',
                         'min': q.min(0).tolist(), 'max': q.max(0).tolist()})
            prim['attributes']['POSITION'] = len(accs) - 1
            if 'COLOR_0' in prim['attributes']:
                c = acc_array(j, bin_, prim['attributes']['COLOR_0'])
                if c.shape[1] == 3:
                    c = np.hstack([c, np.ones((len(c), 1), np.float32)])
                cb = np.clip(np.round(c * 255), 0, 255).astype(np.uint8)
                vi = add_view(cb.tobytes(), None, 34962)
                accs.append({'bufferView': vi, 'componentType': 5121, 'normalized': True, 'count': len(cb), 'type': 'VEC4'})
                prim['attributes']['COLOR_0'] = len(accs) - 1
            for k in [k for k in prim['attributes'] if k not in ('POSITION', 'COLOR_0')]:
                del prim['attributes'][k]
            if 'indices' in prim:
                idx = acc_array(j, bin_, prim['indices']).ravel()
                dt, ct = (np.uint16, 5123) if idx.max() < 65535 else (np.uint32, 5125)
                vi = add_view(idx.astype(dt).tobytes(), None, 34963)
                accs.append({'bufferView': vi, 'componentType': ct, 'count': len(idx), 'type': 'SCALAR'})
                prim['indices'] = len(accs) - 1
    # Масштаб у кожному вузлі з мешем: int16 × STEP = клітинки
    for n in j['nodes']:
        if 'mesh' in n:
            n['scale'] = [x * scale for x in n.get('scale', [1, 1, 1])]
    j['accessors'], j['bufferViews'] = accs, views
    j.pop('animations', None)  # анімації посилаються на старі accessors — нам вони не потрібні
    j['buffers'] = [{'byteLength': len(out)}]
    j.setdefault('extensionsUsed', []).append('KHR_mesh_quantization')
    j.setdefault('extensionsRequired', []).append('KHR_mesh_quantization')
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    while len(out) % 4:
        out.append(0)
    total = 12 + 8 + len(js) + 8 + len(out)
    data = struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(out), b'BIN\x00') + bytes(out)
    old = len(open(path, 'rb').read())
    open(path, 'wb').write(data)
    print(path, old, '->', len(data))


for pat in sys.argv[1:]:
    for p in glob.glob(pat):
        quantize(p)
