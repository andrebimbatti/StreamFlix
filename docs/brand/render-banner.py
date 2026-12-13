"""Renderiza o banner 3D da marca StreamFlix (1280x640) e o ícone 3D (1024x1024).
Uso: blender -b --factory-startup --python banner.py -- <pasta_saida>
"""
import bpy, math, sys, os
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.getcwd()
os.makedirs(OUT, exist_ok=True)


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    f = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (*[f(v) for v in c], 1.0)


VIOLET, MINT, AMBER = '#7C5CFF', '#22D3B6', '#FFB547'
BG, MUTED = '#0B0A14', '#A69FC4'

# ---------- cena ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        scene.render.engine = eng
        break
    except TypeError:
        pass
print('engine', scene.render.engine)
try:
    scene.view_settings.view_transform = 'Standard'
except TypeError:
    pass
scene.render.film_transparent = False
try:
    scene.eevee.taa_render_samples = 64
except Exception:
    pass

world = bpy.data.worlds.new('W')
scene.world = world
world.use_nodes = True
bgnode = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bgnode.inputs[0].default_value = lin('#14112A')
bgnode.inputs[1].default_value = 0.6


def principled(name, color, rough=0.35, coat=0.0, emit=None, emit_strength=0.0, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = lin(color)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metallic
    if 'Coat Weight' in p.inputs:
        p.inputs['Coat Weight'].default_value = coat
    if emit:
        p.inputs['Emission Color'].default_value = lin(emit)
        p.inputs['Emission Strength'].default_value = emit_strength
    return m


def gradient_material():
    m = bpy.data.materials.new('IconGradient')
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    add = nt.nodes.new('ShaderNodeMath'); add.operation = 'SUBTRACT'
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = -2.0
    mr.inputs['From Max'].default_value = 2.0
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = lin(VIOLET)
    ramp.color_ramp.elements[1].color = lin(MINT)
    ramp.color_ramp.elements[0].position = 0.05
    ramp.color_ramp.elements[1].position = 0.95
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    nt.links.new(sep.outputs['X'], add.inputs[0])
    nt.links.new(sep.outputs['Y'], add.inputs[1])
    nt.links.new(add.outputs[0], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], p.inputs['Base Color'])
    nt.links.new(ramp.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 0.25
    p.inputs['Roughness'].default_value = 0.28
    if 'Coat Weight' in p.inputs:
        p.inputs['Coat Weight'].default_value = 0.8
        p.inputs['Coat Roughness'].default_value = 0.05
    return m


def bg_material():
    """Fundo escuro com dois brilhos suaves (violeta e menta), tudo em emissão."""
    m = bpy.data.materials.new('Backdrop')
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != 'OUTPUT_MATERIAL':
            nt.nodes.remove(n)
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    color = nt.nodes.new('ShaderNodeRGB'); color.outputs[0].default_value = lin(BG)
    acc = color.outputs[0]
    for center, radius, col, k in (((-5.5, 2.0, 0), 8.0, VIOLET, 0.32), ((7.5, -4.0, 0), 8.0, MINT, 0.20), ((3.0, 4.5, 0), 5.0, AMBER, 0.06)):
        d = nt.nodes.new('ShaderNodeVectorMath'); d.operation = 'DISTANCE'
        d.inputs[1].default_value = center
        nt.links.new(tc.outputs['Object'], d.inputs[0])
        mr = nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value = 0.0
        mr.inputs['From Max'].default_value = radius
        mr.inputs['To Min'].default_value = 1.0
        mr.inputs['To Max'].default_value = 0.0
        nt.links.new(d.outputs['Value'], mr.inputs['Value'])
        pw = nt.nodes.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 2.2
        nt.links.new(mr.outputs['Result'], pw.inputs[0])
        mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = k
        nt.links.new(pw.outputs[0], mul.inputs[0])
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'ADD'
        nt.links.new(mul.outputs[0], mix.inputs['Factor'])
        nt.links.new(acc, mix.inputs[6])
        mix.inputs[7].default_value = lin(col)
        acc = mix.outputs[2]
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(acc, em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return m


def mesh_obj(name, verts, faces, mat, parent=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    if parent:
        ob.parent = parent
    return ob


def rounded_box(name, sx, sy, sz, bevel, mat, loc=(0, 0, 0), parent=None, segments=10):
    bpy.ops.mesh.primitive_cube_add(size=2, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    mod = ob.modifiers.new('bevel', 'BEVEL')
    mod.width = bevel
    mod.segments = segments
    mod.limit_method = 'NONE'
    ob.data.materials.append(mat)
    for poly in ob.data.polygons:
        poly.use_smooth = True
    if parent:
        ob.parent = parent
    return ob


def build_icon(loc, scale, rot):
    root = bpy.data.objects.new('Icon', None)
    bpy.context.collection.objects.link(root)
    # corpo: retângulo com cantos arredondados (raio 18/64, igual ao SVG), extrudado e com borda suave
    R, seg = 0.5625, 16
    ring = []
    for cx, cy, a0 in ((1 - R, 1 - R, 0), (-1 + R, 1 - R, 90), (-1 + R, -1 + R, 180), (1 - R, -1 + R, 270)):
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg)
            ring.append((cx + R * math.cos(a), cy + R * math.sin(a)))
    n = len(ring)
    verts = [(x, y, -0.2) for x, y in ring] + [(x, y, 0.2) for x, y in ring]
    faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    body = mesh_obj('IconBody', verts, faces, gradient_material(), root)
    bv = body.modifiers.new('bevel', 'BEVEL'); bv.width = 0.12; bv.segments = 10
    bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(40)
    for poly in body.data.polygons:
        poly.use_smooth = True
    try:
        body.data.shade_auto_smooth()
    except Exception:
        pass

    to = lambda px, py: ((px - 32) / 32, (32 - py) / 32)
    pts = [to(26, 16.5), to(44.5, 28.5), to(26, 40.5)]
    z0, z1 = 0.18, 0.34
    verts = [(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in pts]
    faces = [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
    tri = mesh_obj('Play', verts, faces, principled('White', '#FFFFFF', rough=0.25, coat=0.5, emit='#FFFFFF', emit_strength=0.35), root)
    b = tri.modifiers.new('bevel', 'BEVEL'); b.width = 0.07; b.segments = 10; b.limit_method = 'NONE'
    for poly in tri.data.polygons:
        poly.use_smooth = True

    track_mat = principled('Track', '#E9E4FF', rough=0.4)
    track_mat.diffuse_color = (1, 1, 1, 1)
    p = next(n for n in track_mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Alpha'].default_value = 0.35
    try:
        track_mat.surface_render_method = 'BLENDED'
    except Exception:
        pass
    cy = (32 - 49.5) / 32
    rounded_box('Track', 36 / 64, 2.5 / 32, 0.05, 0.07, track_mat, loc=(0, cy, 0.22), parent=root)
    fill_w = 22 / 64
    rounded_box('Fill', fill_w, 2.5 / 32, 0.07, 0.07, principled('Amber', AMBER, rough=0.3, coat=0.5, emit=AMBER, emit_strength=0.6), loc=(-36 / 64 + fill_w, cy, 0.24), parent=root)

    root.location = loc
    root.scale = (scale, scale, scale)
    root.rotation_euler = [math.radians(a) for a in rot]
    return root


def text_obj(body, size, loc, mat, font, extrude=0.06, align='LEFT'):
    cu = bpy.data.curves.new(body[:10], 'FONT')
    cu.body = body
    cu.size = size
    cu.extrude = extrude
    cu.bevel_depth = 0.012
    cu.align_x = align
    cu.align_y = 'CENTER'
    if font:
        cu.font = font
    ob = bpy.data.objects.new(body[:10], cu)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    ob.data.materials.append(mat)
    return ob


def camera(width_units, aspect, center=(0, 0)):
    cam_data = bpy.data.cameras.new('Cam')
    cam_data.lens = 85
    cam_data.sensor_fit = 'HORIZONTAL'
    dist = width_units * cam_data.lens / cam_data.sensor_width
    cam = bpy.data.objects.new('Cam', cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = (center[0], center[1], dist)
    scene.camera = cam
    return cam


def lights():
    def area(name, loc, energy, color, size, target=(0, 0, 0)):
        L = bpy.data.lights.new(name, 'AREA')
        L.energy = energy
        L.color = lin(color)[:3]
        L.size = size
        ob = bpy.data.objects.new(name, L)
        bpy.context.collection.objects.link(ob)
        ob.location = loc
        d = Vector(target) - Vector(loc)
        ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    area('Key', (-8, 6, 12), 2200, '#FFFFFF', 8)
    area('RimMint', (10, -6, 5), 1500, MINT, 6)
    area('FillViolet', (-12, -6, 6), 1200, VIOLET, 6)


def font():
    for f in ('C:/Windows/Fonts/segoeuib.ttf', 'C:/Windows/Fonts/arialbd.ttf'):
        if os.path.exists(f):
            return bpy.data.fonts.load(f)
    return None


def font_regular():
    for f in ('C:/Windows/Fonts/segoeui.ttf', 'C:/Windows/Fonts/arial.ttf'):
        if os.path.exists(f):
            return bpy.data.fonts.load(f)
    return None


def backdrop(w, h):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, -1.5))
    pl = bpy.context.active_object
    pl.scale = (w, h, 1)
    bpy.ops.object.transform_apply(scale=True)
    pl.data.materials.append(bg_material())


def trail(x0, x1, y, n, z=0.0):
    """A trilha de pontos que vão do violeta ao menta e terminam em âmbar."""
    for i in range(n):
        t = i / (n - 1)
        x = x0 + (x1 - x0) * t
        yy = y + 0.35 * math.sin(t * math.pi * 1.6)
        col = AMBER if i >= n - 1 else ('#%02X%02X%02X' % tuple(int(a + (b - a) * t) for a, b in zip((0x7C, 0x5C, 0xFF), (0x22, 0xD3, 0xB6))))
        r = 0.07 + 0.05 * math.sin(t * math.pi)
        if i == n - 1:
            r = 0.16
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, yy, z), segments=24, ring_count=12)
        s = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        s.data.materials.append(principled(f'dot{i}', col, rough=0.3, emit=col, emit_strength=1.2))


def render(path, w, h):
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('saved', path)


# ---------- banner ----------
lights()
backdrop(40, 24)
build_icon(loc=(-5.0, 0.35, 0.6), scale=2.05, rot=(10, -16, 0))
white = principled('TextWhite', '#FFFFFF', rough=0.35, emit='#F4F1FF', emit_strength=0.55)
muted = principled('TextMuted', MUTED, rough=0.6, emit=MUTED, emit_strength=0.8)
mint = principled('TextMint', MINT, rough=0.35, emit=MINT, emit_strength=0.9)
word = text_obj('Stream', 2.3, (-2.2, 0.9, 0), white, font(), extrude=0.07)
bpy.context.view_layer.update()
text_obj('Flix', 2.3, (-2.2 + word.dimensions.x + 0.04, 0.9, 0), mint, font(), extrude=0.07)
text_obj('seus cursos, seu ritmo.', 0.72, (-2.1, -0.95, 0), muted, font_regular(), extrude=0.0)
trail(-2.0, 6.6, -2.35, 16)
camera(16.0, 0.5, center=(0, 0))
render(os.path.join(OUT, 'banner.png'), 1280, 640)

# ---------- ícone isolado ----------
for ob in list(bpy.data.objects):
    if ob.type == 'FONT' or ob.name.startswith('Sphere'):
        bpy.data.objects.remove(ob)
icon = bpy.data.objects['Icon']
icon.location = (0, 0, 0.6)
icon.rotation_euler = [math.radians(a) for a in (8, -12, 0)]
icon.scale = (2.4, 2.4, 2.4)
scene.camera.location = (0, 0, scene.camera.location.z)
scene.camera.data.sensor_fit = 'HORIZONTAL'
scene.camera.location.z = 7.2 * 85 / 36
render(os.path.join(OUT, 'icon-3d.png'), 1024, 1024)

# ---------- ícone do app (fundo transparente, para PWA/atalhos) ----------
for ob in list(bpy.data.objects):
    if ob.type == 'MESH' and ob.name.startswith('Plane'):
        bpy.data.objects.remove(ob)
scene.render.film_transparent = True
icon.rotation_euler = [math.radians(a) for a in (5, -7, 0)]
scene.camera.location.z = 5.6 * 85 / 36
render(os.path.join(OUT, 'icon-app.png'), 1024, 1024)
