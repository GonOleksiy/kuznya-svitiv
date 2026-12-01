# Генерує 3D-моделі предметів для «Кузні Світів» у Blender і зберігає їх в один GLB.
# Запуск (з кореня проєкту):
#   & "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" -b --python tools\make_models.py -- assets\models\props.glb preview
# Другий аргумент (необов'язковий) — префікс шляху для картинок-превʼю (preview_trees.png, preview_props.png).
# Масштаб: 1 одиниця = 1 клітинка (5 футів), основа моделі на z = 0. Кольори — у кольорах вершин (без текстур).
import bpy, bmesh, math, random, sys
from mathutils import Matrix, Vector, noise

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT_GLB = argv[0] if argv else 'props.glb'
OUT_PREVIEW = argv[1] if len(argv) > 1 else None

bpy.ops.wm.read_factory_settings(use_empty=True)

T = Matrix.Translation
def RX(a): return Matrix.Rotation(a, 4, 'X')
def RY(a): return Matrix.Rotation(a, 4, 'Y')
def RZ(a): return Matrix.Rotation(a, 4, 'Z')
def S(x, y=None, z=None): return Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1))

def srgb(h):
    h = h.lstrip('#')
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]

def mul(c, k): return [min(1.0, max(0.0, x * k)) for x in c]
def mix(a, b, t): return [a[i] + (b[i] - a[i]) * t for i in range(3)]

SNOW = '#eef5fb'


class Model:
    def __init__(self, name, seed=1):
        self.name = name
        self.bm = bmesh.new()
        self.cid = self.bm.faces.layers.int.new('cid')
        self.cols = []
        self.rng = random.Random(seed)
        self.seed = seed

    def _new(self, fn):
        before = set(self.bm.faces)
        fn()
        return [f for f in self.bm.faces if f not in before]

    # Фарбування граней: легкий розкид відтінку, світліший верх, сніг/мох на верхніх гранях
    def paint(self, faces, col, jit=0.06, light=0.0, snow=None, patch=0.0, hook=None):
        base = srgb(col) if isinstance(col, str) else col
        self.bm.normal_update()
        for f in faces:
            nz = f.normal.z
            if snow is not None and nz > snow and self.rng.random() >= patch:
                c = mul(srgb(SNOW), 1 + self.rng.uniform(-0.05, 0.02))
            else:
                c = mul(base, 1 + self.rng.uniform(-jit, jit) + light * nz)
            if hook:
                c = hook(f, c)
            self.cols.append(c)
            f[self.cid] = len(self.cols) - 1
        return faces

    def cone(self, r1, r2, h, seg=8, M=Matrix()):
        return self._new(lambda: bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=seg,
                                                       radius1=r1, radius2=r2, depth=h, matrix=M @ T((0, 0, h / 2))))

    def ico(self, r, sub=1, M=Matrix()):
        return self._new(lambda: bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=r, matrix=M))

    def box(self, sx, sy, sz, M=Matrix()):
        return self._new(lambda: bmesh.ops.create_cube(self.bm, size=1, matrix=M @ S(sx, sy, sz)))

    def lathe(self, prof, seg=12, M=Matrix(), rfun=None, cap_bot=True, cap_top=True):
        def op():
            bm = self.bm
            rings = []
            for j, (r, z) in enumerate(prof):
                if r <= 1e-6:
                    v = bm.verts.new(M @ Vector((0, 0, z)))
                    rings.append([v] * seg)
                    continue
                ring = []
                for i in range(seg):
                    a = 2 * math.pi * i / seg
                    rr = r * (rfun(a, z, i, j) if rfun else 1)
                    ring.append(bm.verts.new(M @ Vector((math.cos(a) * rr, math.sin(a) * rr, z))))
                rings.append(ring)
            for j in range(len(rings) - 1):
                for i in range(seg):
                    q = [rings[j][i], rings[j][(i + 1) % seg], rings[j + 1][(i + 1) % seg], rings[j + 1][i]]
                    u = []
                    for v in q:
                        if v not in u:
                            u.append(v)
                    if len(u) >= 3:
                        bm.faces.new(u)
            if cap_bot and prof[0][0] > 1e-6:
                bm.faces.new(list(reversed(rings[0])))
            if cap_top and prof[-1][0] > 1e-6:
                bm.faces.new(rings[-1])
        faces = self._new(op)
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        return faces

    # Профіль (y, z) витягнутий уздовж осі X
    def prism(self, pts, length, M=Matrix()):
        def op():
            bm = self.bm
            back = [bm.verts.new(M @ Vector((-length / 2, y, z))) for y, z in pts]
            front = [bm.verts.new(M @ Vector((length / 2, y, z))) for y, z in pts]
            bm.faces.new(front)
            bm.faces.new(list(reversed(back)))
            n = len(pts)
            for i in range(n):
                bm.faces.new((back[i], back[(i + 1) % n], front[(i + 1) % n], front[i]))
        faces = self._new(op)
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        return faces

    # Стрічка-листок: від точки p0 у напрямку d, з прогином униз
    def frond(self, p0, d, length, width, droop, steps=6):
        def op():
            bm = self.bm
            side = Vector((-d.y, d.x, 0)).normalized()
            prev = None
            for i in range(steps + 1):
                t = i / steps
                c = p0 + d * (t * length) + Vector((0, 0, math.sin(t * math.pi * 0.5) * 0.18 - t * t * droop))
                w = width * math.sin(math.pi * min(t * 1.1, 1.0)) + 0.01
                row = [bm.verts.new(c + side * w + Vector((0, 0, -w * 0.35))), bm.verts.new(c),
                       bm.verts.new(c - side * w + Vector((0, 0, -w * 0.35)))]
                if prev:
                    bm.faces.new((prev[0], prev[1], row[1], row[0]))
                    bm.faces.new((prev[1], prev[2], row[2], row[1]))
                prev = row
        return self._new(op)

    def jiggle(self, faces, amt, freq=2.0, axis=(1, 1, 1)):
        verts = {v for f in faces for v in f.verts}
        off = Vector((self.seed * 7.13, self.seed * 3.31, self.seed * 1.77))
        for v in verts:
            n = noise.noise_vector(v.co * freq + off)
            v.co += Vector((n.x * amt * axis[0], n.y * amt * axis[1], n.z * amt * axis[2]))

    # Циліндр-гілка від точки a до точки b
    def limb(self, a, b, r1, r2, seg=6):
        d = (b - a)
        M = T(a) @ d.normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
        return self.cone(r1, r2, d.length, seg, M)

    def finish(self, loc=(0, 0, 0)):
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        cid = me.attributes['cid'].data
        for poly in me.polygons:
            c = self.cols[cid[poly.index].value]
            for li in poly.loop_indices:
                attr.data[li].color_srgb = (c[0], c[1], c[2], 1.0)
        me.attributes.remove(me.attributes['cid'])
        me.color_attributes.active_color = attr
        try:
            me.color_attributes.render_color_index = me.color_attributes.active_color_index
        except Exception:
            pass
        me.materials.append(VCOL)
        ob = bpy.data.objects.new(self.name, me)
        ob.location = loc
        bpy.context.scene.collection.objects.link(ob)
        return ob


def make_vcol_material():
    m = bpy.data.materials.new('vcol')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Col'
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.9
    return m

VCOL = make_vcol_material()

MODELS = []  # (функція, група для превʼю)
def model(group):
    def deco(fn):
        MODELS.append((fn, group))
        return fn
    return deco


BARK = '#5b3a22'

# ---------------- Дерева (висота ~2.4) ----------------
def oak(name, seed, leaves=('#4a8a3a', '#3d7a31', '#5a9a44'), bark=BARK, snow=None, birch=False):
    m = Model(name, seed)
    r = m.rng
    trunk = m.lathe([(0.17, 0), (0.12, 0.22), (0.1, 0.7), (0.085, 1.15), (0.06, 1.5)], 8,
                    rfun=lambda a, z, i, j: 1 + 0.13 * math.sin(a * 3 + z * 5))
    m.jiggle(trunk, 0.035, 2.5, (1, 1, 0.2))
    if birch:
        m.paint(trunk, '#e8e4da', 0.04, hook=lambda f, c: mul(srgb('#2b2622'), 1.0) if r.random() < 0.22 else c)
    else:
        m.paint(trunk, bark, 0.09, snow=snow and 0.7)
    for i in range(4):
        a = i * math.pi / 2 + r.uniform(-0.4, 0.4)
        f = m.cone(0.06, 0.015, 0.32, 5, T((math.cos(a) * 0.1, math.sin(a) * 0.1, 0.14)) @ RZ(a) @ RY(1.95))
        m.paint(f, '#e0dcd2' if birch else bark, 0.08)
    tips = []
    for i in range(3):
        a = i * 2.1 + r.uniform(-0.4, 0.4)
        z0 = 0.85 + i * 0.18
        tip = Vector((math.cos(a) * 0.55, math.sin(a) * 0.55, z0 + 0.45))
        f = m.limb(Vector((0, 0, z0)), tip, 0.06, 0.025, 5)
        m.paint(f, '#e0dcd2' if birch else bark, 0.08, snow=snow and 0.6)
        tips.append(tip)
    blobs = [(Vector((0, 0, 1.78)), 0.62)] + [(t + Vector((0, 0, 0.12)), 0.42 + r.uniform(0, 0.1)) for t in tips]
    for i in range(3):
        a = i * 2.1 + 1.05 + r.uniform(-0.3, 0.3)
        blobs.append((Vector((math.cos(a) * 0.42, math.sin(a) * 0.42, 1.95 + r.uniform(-0.1, 0.15))), 0.4 + r.uniform(0, 0.08)))
    for k, (c, rad) in enumerate(blobs):
        sz = 0.8 if birch else 0.88
        f = m.ico(rad, 2, T(c) @ S(1, 1, sz * (1.25 if birch else 1)))
        m.jiggle(f, rad * 0.3, 2.2)
        m.paint(f, leaves[k % len(leaves)], 0.08, light=0.35, snow=snow, patch=0.1)
    return m


@model('trees')
def tree_oak():
    return oak('tree_oak', 11)

@model('trees')
def tree_oak2():
    return oak('tree_oak2', 23, leaves=('#5a9a44', '#4c8b3b', '#6aa84c'))

@model('trees')
def tree_birch():
    return oak('tree_birch', 31, leaves=('#7fae45', '#93bd4f', '#6c9c3c'), birch=True)

@model('trees')
def tree_elven():
    return oak('tree_elven', 37, leaves=('#5fb87a', '#4fa86c', '#8fd49a'), bark='#7a6a58')


def pine(name, seed, snow=False, color='#2f6238'):
    m = Model(name, seed)
    r = m.rng
    trunk = m.lathe([(0.12, 0), (0.08, 0.6), (0.03, 2.3)], 7)
    m.paint(trunk, BARK, 0.08)
    tiers = 5
    for k in range(tiers):
        R = 0.78 - k * 0.13
        z0 = 0.45 + k * 0.36
        th = 0.75 - k * 0.06
        seg = 11
        jag = lambda a, z, i, j: (1 + (0.17 if i % 2 else -0.08)) if j == 1 else 1
        f = m.lathe([(R * 0.35, z0 + 0.12), (R, z0), (0.0, z0 + th)], seg, M=RZ(r.uniform(0, 3)), rfun=jag)
        m.jiggle(f, 0.03, 4.0)
        tone = mix(srgb(color), srgb('#4a8a4c'), k / (tiers * 1.6))
        if snow:
            m.paint(f, tone, 0.07, light=0.25, snow=0.45, patch=0.28)
        else:
            m.paint(f, tone, 0.08, light=0.35)
    return m


@model('trees')
def tree_pine():
    return pine('tree_pine', 41)

@model('trees')
def tree_pine_snow():
    return pine('tree_pine_snow', 43, snow=True, color='#264f33')


def dead(name, seed, bark='#5d4c40', snow=None, depth=3):
    m = Model(name, seed)
    r = m.rng

    def branch(base, d, length, rad, lvl):
        tip = base + d * length
        f = m.limb(base, tip, rad, rad * 0.68, 6 if lvl > 1 else 5)
        m.paint(f, bark, 0.1, light=0.1, snow=snow, patch=0.15)
        if lvl <= 0:
            return
        n = 2 if lvl < depth else 3
        for k in range(n):
            a = r.uniform(0, 2 * math.pi)
            nd = (d * 1.0 + Vector((math.cos(a), math.sin(a), 0)) * r.uniform(0.6, 1.1) + Vector((0, 0, 0.25))).normalized()
            branch(tip, nd, length * r.uniform(0.55, 0.75), rad * 0.62, lvl - 1)

    base = m.lathe([(0.2, 0), (0.15, 0.12), (0.14, 0.3)], 7)
    m.jiggle(base, 0.04, 3)
    m.paint(base, bark, 0.1)
    branch(Vector((0, 0, 0.25)), Vector((0.08, 0.04, 1)).normalized(), 1.1, 0.15, depth)
    return m


@model('trees')
def tree_dead():
    return dead('tree_dead', 51)

@model('trees')
def tree_dead_snow():
    return dead('tree_dead_snow', 53, bark='#4e4540', snow=0.35)

@model('trees')
def tree_burnt():
    return dead('tree_burnt', 57, bark='#2a201c')

@model('trees')
def tree_swamp():
    m = dead('tree_swamp', 59, bark='#4a4a34', depth=3)
    r = m.rng
    # звисаючий мох
    for i in range(7):
        a = r.uniform(0, 2 * math.pi)
        rr = r.uniform(0.3, 0.7)
        z = r.uniform(1.4, 2.0)
        f = m.cone(0.08, 0.01, 0.5, 4, T((math.cos(a) * rr, math.sin(a) * rr, z)) @ RX(math.pi))
        m.paint(f, '#6a7a3a', 0.12)
    return m


@model('trees')
def tree_palm():
    m = Model('tree_palm', 61)
    r = m.rng
    seg_n, top = 9, Vector((0, 0, 0))
    pts = []
    for i in range(seg_n + 1):
        t = i / seg_n
        pts.append(Vector((0.35 * t * t, 0.05 * t, 2.2 * t)))
    for i in range(seg_n):
        f = m.limb(pts[i], pts[i + 1] + Vector((0, 0, 0.03)), 0.12 - i * 0.006, 0.1 - i * 0.006, 7)
        m.paint(f, '#8a6a44' if i % 2 else '#7a5a38', 0.06)
    top = pts[-1]
    for k in range(8):
        a = k * 2 * math.pi / 8 + r.uniform(-0.2, 0.2)
        d = Vector((math.cos(a), math.sin(a), 0.1))
        f = m.frond(top, d, r.uniform(1.0, 1.25), 0.2, 0.75)
        m.paint(f, '#4f9a3a' if k % 2 else '#3f8a32', 0.1, light=0.3)
    for k in range(3):
        a = k * 2.1
        f = m.ico(0.08, 1, T(top + Vector((math.cos(a) * 0.1, math.sin(a) * 0.1, -0.1))))
        m.paint(f, '#5a3a1e', 0.08)
    return m


# ---------------- Каміння, кущі ----------------
def rock(name, seed, sx=1.0, sz=0.6, snow=None, moss=False, col='#8b8781'):
    m = Model(name, seed)
    f = m.ico(0.34, 2, T((0, 0, 0.17)) @ S(sx, 0.85, sz))
    m.jiggle(f, 0.09, 3.2)
    for v in {v for x in f for v in x.verts}:
        v.co.z = max(v.co.z, 0.0)
    hook = None
    if moss:
        hook = lambda fc, c: mix(c, srgb('#557a33'), 0.75) if fc.normal.z > 0.55 and m.rng.random() < 0.7 else c
    m.paint(f, col, 0.1, light=0.25, snow=snow, patch=0.08, hook=hook)
    return m

@model('props')
def rock_a():
    return rock('rock_a', 71)

@model('props')
def rock_b():
    return rock('rock_b', 73, sx=0.8, sz=0.95, col='#7f7b76')

@model('props')
def rock_moss():
    return rock('rock_moss', 75, moss=True)

@model('props')
def rock_snow():
    return rock('rock_snow', 77, snow=0.45, col='#7c8590')

@model('props')
def rock_sand():
    return rock('rock_sand', 79, sz=0.7, col='#b08a5a')

@model('props')
def rubble():
    m = Model('rubble', 81)
    r = m.rng
    for i in range(6):
        s = r.uniform(0.07, 0.16)
        x, y = r.uniform(-0.3, 0.3), r.uniform(-0.3, 0.3)
        f = m.ico(s, 1, T((x, y, s * 0.5)) @ RZ(r.uniform(0, 3)) @ S(1, 0.8, 0.7))
        m.jiggle(f, s * 0.3, 6)
        m.paint(f, '#8b8781' if i % 2 else '#5e5a55', 0.1, light=0.2)
    return m

def bush(name, seed, snow=None, berries=True, col=('#3f6e2c', '#4f8a36')):
    m = Model(name, seed)
    r = m.rng
    for i in range(6):
        s = r.uniform(0.17, 0.27)
        a = i * 1.1
        c = Vector((math.cos(a) * 0.17, math.sin(a) * 0.17, s * 0.85 + (0.1 if i == 5 else 0)))
        if i == 5:
            c.x = c.y = 0
        f = m.ico(s, 1, T(c))
        m.jiggle(f, s * 0.25, 5)
        m.paint(f, col[i % 2], 0.09, light=0.35, snow=snow, patch=0.15)
    if berries:
        for i in range(5):
            a = r.uniform(0, 6.3)
            f = m.ico(0.035, 0, T((math.cos(a) * 0.27, math.sin(a) * 0.27, r.uniform(0.18, 0.35))))
            m.paint(f, '#c2283a', 0.1)
    return m

@model('props')
def bush_a():
    return bush('bush', 91)

@model('props')
def bush_snow():
    return bush('bush_snow', 93, snow=0.35, berries=False, col=('#335a30', '#3c6634'))


# ---------------- Речі ----------------
@model('props')
def barrel():
    m = Model('barrel', 101)
    prof = [(0.23 + math.sin(t / 8 * math.pi) * 0.06, t / 8 * 0.58) for t in range(9)]
    f = m.lathe(prof, 14)
    def stave(fc, c):
        ce = fc.calc_center_median()
        if fc.normal.z > 0.9:
            return mul(srgb('#a8743f'), 1 + m.rng.uniform(-0.06, 0.06))
        idx = int((math.atan2(ce.y, ce.x) + math.pi) / (2 * math.pi) * 14)
        return mul(c, 1.07 if idx % 2 else 0.9)
    m.paint(f, '#8a5a2e', 0.04, hook=stave)
    for z in (0.09, 0.47):
        t = z / 0.58
        rr = 0.23 + math.sin(t * math.pi) * 0.06 + 0.012
        f = m.lathe([(rr, z - 0.025), (rr, z + 0.025)], 14)
        m.paint(f, '#3a3836', 0.05, light=0.2)
    return m

@model('props')
def crate():
    m = Model('crate', 103)
    f = m.box(0.56, 0.56, 0.56, T((0, 0, 0.29)))
    m.paint(f, '#a37a48', 0.08)
    D = '#5c3a1c'
    for x in (-0.28, 0.28):
        for y in (-0.28, 0.28):
            m.paint(m.box(0.07, 0.07, 0.6, T((x, y, 0.3))), D, 0.06)
    for z in (0.035, 0.565):
        for y in (-0.28, 0.28):
            m.paint(m.box(0.56, 0.07, 0.07, T((0, y, z))), D, 0.06)
        for x in (-0.28, 0.28):
            m.paint(m.box(0.07, 0.56, 0.07, T((x, 0, z))), D, 0.06)
    for y in (-0.29, 0.29):
        m.paint(m.box(0.7, 0.04, 0.06, T((0, y, 0.3)) @ RY(math.pi / 4)), D, 0.06)
    for x in (-0.29, 0.29):
        m.paint(m.box(0.04, 0.7, 0.06, T((x, 0, 0.3)) @ RX(math.pi / 4)), D, 0.06)
    return m

@model('props')
def chest():
    m = Model('chest', 105)
    m.paint(m.box(0.66, 0.44, 0.3, T((0, 0, 0.15))), '#6b3f1f', 0.08)
    arc = [(0.22 * math.cos(t / 8 * math.pi), 0.3 + 0.2 * math.sin(t / 8 * math.pi)) for t in range(9)]
    m.paint(m.prism(arc, 0.66), '#7a4924', 0.08, light=0.15)
    gold = '#c9a13a'
    for x in (-0.22, 0.22):
        m.paint(m.box(0.06, 0.46, 0.31, T((x, 0, 0.155))), gold, 0.05, light=0.2)
        arc2 = [(0.232 * math.cos(t / 8 * math.pi), 0.3 + 0.212 * math.sin(t / 8 * math.pi)) for t in range(9)]
        m.paint(m.prism(arc2, 0.06, T((x, 0, 0))), gold, 0.05, light=0.2)
    m.paint(m.box(0.12, 0.05, 0.13, T((0, -0.235, 0.3))), '#f2d06b', 0.04)
    m.paint(m.box(0.03, 0.02, 0.04, T((0, -0.262, 0.29))), '#2a2018', 0.02)
    return m

@model('props')
def sack():
    m = Model('sack', 107)
    prof = [(0.17, 0), (0.25, 0.07), (0.27, 0.19), (0.22, 0.32), (0.1, 0.41), (0.06, 0.45), (0.1, 0.52), (0.04, 0.56)]
    f = m.lathe(prof, 11)
    m.jiggle(f, 0.03, 5)
    m.paint(f, '#c9b38a', 0.08, light=0.15)
    m.paint(m.lathe([(0.075, 0.43), (0.075, 0.47)], 10), '#6a4a2a', 0.05)
    return m

@model('props')
def pillar():
    m = Model('pillar', 109)
    st = '#a39e96'
    m.paint(m.box(0.82, 0.82, 0.1, T((0, 0, 0.05))), '#6e6a64', 0.06, light=0.15)
    m.paint(m.box(0.7, 0.7, 0.08, T((0, 0, 0.14))), '#7f7a73', 0.06, light=0.15)
    m.paint(m.lathe([(0.32, 0.18), (0.29, 0.24)], 24), st, 0.05)
    flute = lambda a, z, i, j: 0.93 if i % 2 else 1.0
    shaft = m.lathe([(0.27, 0.24), (0.275, 0.7), (0.265, 1.2), (0.245, 1.58)], 24, rfun=flute, cap_bot=False, cap_top=False)
    def wear(fc, c):
        ce = fc.calc_center_median()
        if ce.z < 0.45 and m.rng.random() < 0.35:
            return mix(c, srgb('#5a7a3a'), 0.6)
        if m.rng.random() < 0.07:
            return mul(c, 0.72)
        return c
    m.paint(shaft, st, 0.05, hook=wear)
    m.paint(m.lathe([(0.25, 1.58), (0.33, 1.66), (0.33, 1.7)], 24), st, 0.05, light=0.15)
    m.paint(m.box(0.76, 0.76, 0.13, T((0, 0, 1.765))), '#7f7a73', 0.06, light=0.15)
    return m

@model('props')
def statue():
    m = Model('statue', 111)
    st = '#b0adb3'
    m.paint(m.box(0.72, 0.72, 0.26, T((0, 0, 0.13))), '#6e6a70', 0.06, light=0.15)
    m.paint(m.box(0.6, 0.6, 0.06, T((0, 0, 0.29))), '#7e7a80', 0.06, light=0.15)
    robe = m.lathe([(0.25, 0.32), (0.22, 0.5), (0.16, 0.92), (0.17, 1.08), (0.12, 1.2)], 12,
                   rfun=lambda a, z, i, j: 1 + (0.06 * math.sin(a * 7) if z < 0.6 else 0))
    moss = lambda fc, c: mix(c, srgb('#5a7a3a'), 0.55) if fc.calc_center_median().z < 0.55 and m.rng.random() < 0.3 else c
    m.paint(robe, st, 0.05, light=0.2, hook=moss)
    m.paint(m.ico(1, 1, T((0, 0, 1.18)) @ S(0.24, 0.15, 0.12)), st, 0.05, light=0.2)
    hood = m.lathe([(0.14, 1.24), (0.135, 1.36), (0.09, 1.48), (0.0, 1.53)], 10)
    m.paint(hood, '#a4a1a8', 0.05, light=0.2)
    m.paint(m.ico(0.09, 1, T((0, -0.04, 1.34))), '#4a474e', 0.03)
    for sx in (-1, 1):
        sh = Vector((sx * 0.19, 0, 1.18))
        el = Vector((sx * 0.17, -0.12, 0.98))
        hd = Vector((sx * 0.035, -0.18, 1.05))
        m.paint(m.limb(sh, el, 0.065, 0.055), st, 0.05, light=0.2)
        m.paint(m.limb(el, hd, 0.055, 0.045), st, 0.05, light=0.2)
    m.paint(m.box(0.045, 0.02, 0.62, T((0, -0.2, 0.74))), '#c4c2c8', 0.03, light=0.2)
    m.paint(m.box(0.22, 0.04, 0.035, T((0, -0.2, 1.06))), '#8f8c94', 0.03)
    m.paint(m.box(0.035, 0.035, 0.12, T((0, -0.2, 1.13))), '#8f8c94', 0.03)
    m.paint(m.ico(0.035, 0, T((0, -0.2, 1.2))), '#8f8c94', 0.03)
    return m

@model('props')
def well():
    m = Model('well', 113)
    r = m.rng
    n = 12
    for row in range(3):
        for i in range(n):
            a = (i + (0.5 if row % 2 else 0)) * 2 * math.pi / n
            f = m.box(0.23, 0.14, 0.13, T((math.cos(a) * 0.42, math.sin(a) * 0.42, 0.07 + row * 0.135)) @ RZ(a + math.pi / 2))
            m.paint(f, '#8b8781' if r.random() < 0.6 else '#76726c', 0.08, light=0.2)
    m.paint(m.cone(0.37, 0.37, 0.02, 16, T((0, 0, 0.3))), '#2e6a8e', 0.05, light=0.3)
    D = '#5c3a1c'
    for x in (-0.46, 0.46):
        m.paint(m.box(0.07, 0.07, 1.1, T((x, 0, 0.55))), D, 0.06)
    m.paint(m.cone(0.04, 0.04, 1.06, 8, T((-0.53, 0, 0.95)) @ RY(math.pi / 2)), '#7a5530', 0.06)
    m.paint(m.cone(0.008, 0.008, 0.32, 4, T((0, 0, 0.62))), '#c9b38a', 0.03)
    m.paint(m.lathe([(0.06, 0.5), (0.075, 0.62)], 8), '#7a5530', 0.06)
    for sgn in (-1, 1):
        f = m.box(1.15, 0.42, 0.04, T((0, sgn * 0.17, 1.2)) @ RX(-sgn * 0.62))
        m.paint(f, '#7a3a2a', 0.14, light=0.15)
    return m

@model('props')
def campfire():
    m = Model('campfire', 115)
    r = m.rng
    m.paint(m.cone(0.24, 0.24, 0.015, 12), '#2a2522', 0.1)
    for i in range(9):
        a = i / 9 * 2 * math.pi
        f = m.ico(0.075, 1, T((math.cos(a) * 0.31, math.sin(a) * 0.31, 0.045)) @ S(1, 0.85, 0.7))
        m.jiggle(f, 0.02, 8)
        m.paint(f, '#8b8781' if i % 2 else '#6e6a64', 0.08, light=0.25)
    for i in range(3):
        a = i * math.pi / 3
        f = m.cone(0.035, 0.035, 0.46, 6, T((math.cos(a) * -0.23, math.sin(a) * -0.23, 0.06 + i * 0.03)) @ RZ(a) @ RY(math.pi / 2))
        m.paint(f, '#4a3222', 0.08, hook=lambda fc, c: srgb('#b58a58') if len(fc.verts) > 4 else c)
    return m

@model('props')
def log():
    m = Model('log', 117)
    f = m.cone(0.13, 0.12, 0.9, 9, T((-0.45, 0, 0.13)) @ RY(math.pi / 2))
    m.jiggle(f, 0.015, 6)
    def bark(fc, c):
        if len(fc.verts) > 4:
            return srgb('#c49a62')
        if fc.normal.z > 0.6 and m.rng.random() < 0.45:
            return mix(c, srgb('#557a33'), 0.8)
        return c
    m.paint(f, '#6b4423', 0.1, hook=bark)
    m.paint(m.limb(Vector((0.1, 0.05, 0.22)), Vector((0.2, 0.2, 0.36)), 0.035, 0.02, 5), '#6b4423', 0.08)
    for i in range(3):
        x = -0.2 + i * 0.08
        m.paint(m.cone(0.012, 0.012, 0.05, 5, T((x, -0.12, 0.1))), '#efe6d2', 0.03)
        m.paint(m.cone(0.04, 0.005, 0.03, 7, T((x, -0.12, 0.15))), '#b5652e', 0.05)
    return m


# ---------------- Збирання ----------------
groups = {}
for fn, g in MODELS:
    groups.setdefault(g, []).append(fn)

placed = {}
for g, fns in groups.items():
    step = 3.0 if g == 'trees' else 1.4
    per_row = 7
    oy = 0 if g == 'trees' else 20
    for i, fn in enumerate(fns):
        ob = fn().finish(((i % per_row) * step, oy + (i // per_row) * step * 1.2, 0))
        placed.setdefault(g, []).append(ob)
print('models:', sum(len(v) for v in placed.values()))

bpy.ops.object.select_all(action='DESELECT')
kw = dict(filepath=OUT_GLB, export_format='GLB', export_apply=True, export_yup=True, export_normals=False,
          export_texcoords=False, export_materials='EXPORT', export_extras=False)
try:
    bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE')
except TypeError:
    bpy.ops.export_scene.gltf(**kw, export_colors=True)
print('saved', OUT_GLB)

# ---------------- Превʼю ----------------
if OUT_PREVIEW:
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'
    sc.display.shading.color_type = 'VERTEX'
    sc.display.shading.show_shadows = True
    sc.display.shading.show_cavity = True
    w = bpy.data.worlds.new('w')
    w.color = (0.08, 0.08, 0.1)
    sc.world = w
    sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    for g, obs in placed.items():
        for o in bpy.data.objects:
            if o.type == 'MESH':
                o.hide_render = o not in obs
        xs = [o.location.x for o in obs]; ys = [o.location.y for o in obs]
        c = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, 0.6 if g == 'trees' else 0.3))
        span = max(max(xs) - min(xs), (max(ys) - min(ys)) * 1.6) + (3 if g == 'trees' else 1.5)
        eye = c + Vector((0, -span * 0.95, span * 0.6))
        cam.location = eye
        cam.rotation_euler = (c - eye).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = 40
        sc.render.filepath = f'{OUT_PREVIEW}_{g}.png'
        bpy.ops.render.render(write_still=True)
        print('preview', sc.render.filepath)
