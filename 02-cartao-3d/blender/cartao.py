# Render realista do cartão Órbita no Blender (Cycles na GPU).
# Uso: blender -b -P cartao.py -- <variante: ambar|metal|gelo> <quadros> <saida> [teste]
import bpy, math, sys, os

args = sys.argv[sys.argv.index("--") + 1:]
VARIANTE = args[0]
QUADROS = int(args[1])
SAIDA = args[2]
TESTE = len(args) > 3 and args[3] == "teste"

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

# ---------- Render ----------
cena.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
for tipo in ("CUDA",):  # OptiX falha na GTX 1660 (sem RT cores)
    try:
        prefs.compute_device_type = tipo
        prefs.get_devices()
        if any(d.type == tipo for d in prefs.devices):
            break
    except Exception:
        pass
for d in prefs.devices:
    d.use = d.type != "CPU"
cena.cycles.device = "GPU"
cena.cycles.samples = 48 if TESTE else 64
cena.cycles.use_denoising = True
cena.cycles.max_bounces = 16
cena.cycles.transmission_bounces = 16
cena.cycles.glossy_bounces = 8
cena.cycles.caustics_reflective = False
cena.cycles.caustics_refractive = False
cena.render.film_transparent = True
cena.cycles.film_transparent_glass = False
cena.render.threads_mode = "FIXED"
cena.render.threads = 4  # 3 renders em paralelo = 12 de 16 threads (~80%)
cena.render.resolution_x = 1280
cena.render.resolution_y = 800
cena.render.resolution_percentage = 100
cena.view_settings.view_transform = "AgX"
cena.view_settings.look = "AgX - Medium High Contrast"
cena.render.image_settings.file_format = "WEBP"
cena.render.image_settings.color_mode = "RGBA"
cena.render.image_settings.quality = 88

# ---------- Mundo: estúdio cinza suave, só para reflexos ----------
mundo = bpy.data.worlds.new("estudio"); cena.world = mundo
mundo.use_nodes = True
nt = mundo.node_tree; bg = nt.nodes["Background"]
grad = nt.nodes.new("ShaderNodeTexGradient")
coord = nt.nodes.new("ShaderNodeTexCoord")
mapa = nt.nodes.new("ShaderNodeMapping"); mapa.inputs["Rotation"].default_value = (0, math.radians(90), 0)
rampa = nt.nodes.new("ShaderNodeValToRGB")
rampa.color_ramp.elements[0].color = (0.02, 0.02, 0.025, 1)
rampa.color_ramp.elements[1].color = (0.9, 0.86, 0.82, 1)
nt.links.new(coord.outputs["Generated"], mapa.inputs["Vector"])
nt.links.new(mapa.outputs["Vector"], grad.inputs["Vector"])
nt.links.new(grad.outputs["Fac"], rampa.inputs["Fac"])
nt.links.new(rampa.outputs["Color"], bg.inputs["Color"])
bg.inputs["Strength"].default_value = 0.55

# ---------- Materiais ----------
def principled(nome, **kw):
    m = bpy.data.materials.new(nome); m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    for k, v in kw.items():
        p.inputs[k].default_value = v
    return m, p

# Todos metálicos de verdade: o brilho vem do reflexo das faixas de luz do estúdio
if VARIANTE == "ambar":  # cobre anodizado polido
    corpo, _ = principled("ambar", **{"Base Color": (0.98, 0.42, 0.12, 1), "Metallic": 1.0,
        "Roughness": 0.14, "Coat Weight": 1.0, "Coat Roughness": 0.03, "Coat Tint": (1.0, 0.75, 0.55, 1),
        "Thin Film Thickness": 300.0, "Thin Film IOR": 1.4})
    tinta = (0.99, 0.96, 0.92, 1)
elif VARIANTE == "metal":  # cromo negro espelhado
    corpo, p = principled("metal", **{"Base Color": (0.06, 0.06, 0.07, 1), "Metallic": 1.0,
        "Roughness": 0.12, "Coat Weight": 1.0, "Coat Roughness": 0.02})
    tinta = (0.9, 0.9, 0.92, 1)
else:  # titânio prata acetinado
    corpo, _ = principled("gelo", **{"Base Color": (0.86, 0.89, 0.94, 1), "Metallic": 1.0,
        "Roughness": 0.22, "Coat Weight": 0.6, "Coat Roughness": 0.05})
    tinta = (0.1, 0.11, 0.13, 1)

ouro, _ = principled("ouro", **{"Base Color": (1.0, 0.74, 0.36, 1), "Metallic": 1.0, "Roughness": 0.22})
tinta_m, _ = principled("tinta", **{"Base Color": tinta, "Roughness": 0.45})

# ---------- Cartão (proporção ISO 85,6 × 54 mm, escala ×0,1) ----------
import bmesh
# Retângulo com cantos arredondados, depois espessura (solidify) e borda suave
malha = bpy.data.meshes.new("cartao")
bm = bmesh.new()
R, W, H, SEG = 0.34, 4.28, 2.7, 14
pontos = []
for (cx, cy, a0) in [(W - R, H - R, 0), (-W + R, H - R, 90), (-W + R, -H + R, 180), (W - R, -H + R, 270)]:
    for s in range(SEG + 1):
        a = math.radians(a0 + 90 * s / SEG)
        pontos.append((cx + R * math.cos(a), cy + R * math.sin(a), -0.04))
vs = [bm.verts.new(p) for p in pontos]
bm.faces.new(vs)
bm.to_mesh(malha); bm.free()
cartao = bpy.data.objects.new("cartao", malha); cena.collection.objects.link(cartao)
sol = cartao.modifiers.new("espessura", "SOLIDIFY"); sol.thickness = 0.08; sol.offset = 1
bev2 = cartao.modifiers.new("borda", "BEVEL"); bev2.width = 0.02; bev2.segments = 4
bev2.limit_method = "ANGLE"; bev2.harden_normals = True
cartao.data.materials.append(corpo)

# Chip
bpy.ops.mesh.primitive_cube_add(size=1, location=(-2.75, 0.35, 0.046))
chip = bpy.context.object; chip.scale = (1.15, 0.86, 0.012)
bpy.ops.object.transform_apply(scale=True)
b = chip.modifiers.new("b", "BEVEL"); b.width = 0.08; b.segments = 4
chip.data.materials.append(ouro)
# Linhas do chip
for (x, y, sx, sy) in [(-2.75, 0.35, 1.15, 0.025), (-2.75, 0.62, 1.15, 0.025), (-2.75, 0.08, 1.15, 0.025), (-2.75, 0.35, 0.025, 0.86)]:
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, 0.053)); l = bpy.context.object
    l.scale = (sx, sy, 0.004); l.data.materials.append(tinta_m if VARIANTE != "gelo" else ouro)
    if VARIANTE != "gelo":
        mat_linha, _ = principled("linha", **{"Base Color": (0.45, 0.3, 0.1, 1), "Metallic": 1.0, "Roughness": 0.4})
        l.data.materials[0] = mat_linha

# Textos em relevo
fonte = bpy.data.fonts.load("C:/Windows/Fonts/segoeuil.ttf")
def texto(corpo_txt, x, y, tam, espaco=1.0, alinh="LEFT"):
    bpy.ops.object.text_add(location=(x, y, 0.041))
    t = bpy.context.object; t.data.body = corpo_txt; t.data.font = fonte
    t.data.size = tam; t.data.extrude = 0.004; t.data.space_character = espaco; t.data.align_x = alinh
    t.data.materials.append(tinta_m)
    return t

texto("ÓRBITA", -3.75, 1.75, 0.55, 1.6)
texto("INFINITE", 3.75, -2.25, 0.3, 1.5, "RIGHT")
bpy.ops.mesh.primitive_cylinder_add(radius=0.16, depth=0.008, location=(3.5, 1.95, 0.042))
bpy.context.object.data.materials.append(tinta_m)

# Agrupa tudo no cartão
for o in list(cena.objects):
    if o is not cartao and o.type in ("MESH", "FONT"):
        o.parent = cartao
        o.matrix_parent_inverse = cartao.matrix_world.inverted()
# Versos: espelha o texto? Mantém só na frente, como cartão real.

# ---------- Luzes de estúdio ----------
def luz(nome, loc, rot, tam, forca, cor=(1, 1, 1), forma="RECTANGLE", tam_y=None):
    d = bpy.data.lights.new(nome, "AREA"); d.energy = forca; d.color = cor; d.shape = forma
    d.size = tam; d.size_y = tam_y or tam
    o = bpy.data.objects.new(nome, d); cena.collection.objects.link(o)
    o.location = loc; o.rotation_euler = [math.radians(a) for a in rot]
    return o

# Luz principal grande e redonda: reflexo em degradê suave, sem o "quadrado branco"
principal = luz("principal", (-5, 11, 7), (0, 0, 0), 9, 2200, forma="DISK")
mira = principal.constraints.new("TRACK_TO"); mira.target = cartao
mira.track_axis = "TRACK_NEGATIVE_Z"; mira.up_axis = "UP_Y"
luz("faixa_dir", (8, 0, 4), (0, 62, 0), 0.6, 900, (1, 0.93, 0.85), "RECTANGLE", 12)
luz("faixa_esq", (-8, -1, 3), (0, -65, 0), 0.5, 500, (0.85, 0.92, 1.0), "RECTANGLE", 12)
luz("contra", (0, -6, -4), (120, 0, 0), 8, 700, (1, 0.6, 0.3) if VARIANTE == "ambar" else (0.8, 0.85, 1))

# Softboxes de estúdio que só aparecem nos reflexos (invisíveis para a câmera).
# Ao girar, o cartão "varre" essas faixas e o brilho corre pela superfície, como em comercial.
def softbox(nome, loc, escala, forca, cor=(1, 1, 1)):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    o = bpy.context.object; o.name = nome; o.scale = escala
    m = bpy.data.materials.new(nome); m.use_nodes = True
    n = m.node_tree.nodes; n.clear()
    em = n.new("ShaderNodeEmission"); em.inputs["Color"].default_value = (*cor, 1); em.inputs["Strength"].default_value = forca
    out = n.new("ShaderNodeOutputMaterial"); m.node_tree.links.new(em.outputs[0], out.inputs[0])
    o.data.materials.append(m)
    o.visible_camera = False; o.visible_shadow = False
    alvo = o.constraints.new("TRACK_TO"); alvo.target = cartao; alvo.track_axis = "TRACK_Z"; alvo.up_axis = "UP_Y"
    return o

# Anel completo de 14 faixas em volta do cartão: em qualquer ângulo da volta há reflexo.
for k in range(14):
    r = math.radians(k * 360 / 14 + 8)
    larga = k % 3 == 0
    softbox(f"faixa{k}", (math.sin(r) * 15, 1.0 + (k % 2) * 1.5, math.cos(r) * 15), (2.4 if larga else 0.7, 26, 1),
            3.5 if larga else 8, (1, 0.96, 0.9) if k % 2 else (0.92, 0.95, 1))
softbox("teto", (0, 15, 2), (26, 26, 1), 1.6)
softbox("chao", (0, -15, 2), (26, 26, 1), 0.35, (1, 0.88, 0.75))
bg.inputs["Strength"].default_value = 0.35  # meio-termo: contraste de metal sem ficar preto

# ---------- Câmera ----------
cam_d = bpy.data.cameras.new("cam"); cam_d.lens = 85
cam = bpy.data.objects.new("cam", cam_d); cena.collection.objects.link(cam); cena.camera = cam
cam.location = (0, -0.6, 29.5); cam.rotation_euler = (math.radians(1.2), 0, 0)
cam_d.dof.use_dof = True; cam_d.dof.focus_object = cartao; cam_d.dof.aperture_fstop = 5.6

# ---------- Animação: uma volta inteira em Y com leve balanço ----------
cena.frame_start = 1; cena.frame_end = QUADROS
for f in range(1, QUADROS + 1):
    t = (f - 1) / QUADROS
    cartao.rotation_euler = (math.radians(-14 + 10 * math.sin(t * 2 * math.pi)),
                             t * 2 * math.pi + math.radians(-28),
                             math.radians(7 * math.cos(t * 2 * math.pi)))
    cartao.keyframe_insert("rotation_euler", frame=f)
for fc in cartao.animation_data.action.fcurves if hasattr(cartao.animation_data.action, "fcurves") else []:
    for k in fc.keyframe_points:
        k.interpolation = "LINEAR"

os.makedirs(SAIDA, exist_ok=True)
cena.render.filepath = os.path.join(SAIDA, "q_")
if TESTE:
    for f in (1, QUADROS // 4, QUADROS // 2):
        cena.frame_set(f)
        cena.render.filepath = os.path.join(SAIDA, f"teste_{f:03d}")
        bpy.ops.render.render(write_still=True)
else:
    bpy.ops.render.render(animation=True)
print("PRONTO", VARIANTE)
