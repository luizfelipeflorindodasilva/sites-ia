# Lasca v2: esfera de lascas fotorrealista (Cycles na GPU), renderizada em clipes de vídeo.
# Uso:
#   blender -b -P cena.py -- clipe <L0..L4|T0..T3> <pasta_saida> [amostras] [tamanho]
#   blender -b -P cena.py -- quadro <clipe> <indice> <arquivo.png> [amostras] [tamanho]
# L<s> = laço de 3 s do estado s (180 quadros, 60 qps, emenda perfeita)
# T<s> = transição do estado s para s+1 (100 quadros); a volta é o mesmo clipe ao contrário.
import bpy, bmesh, math, sys, os, json, random
from mathutils import Vector, Quaternion, Matrix

args = sys.argv[sys.argv.index("--") + 1:]
MODO = args[0]
CLIPE = args[1]
AQUI = os.path.dirname(os.path.abspath(__file__))
if MODO == "clipe":
    SAIDA = args[2]; AMOSTRAS = int(args[3]) if len(args) > 3 else 64; TAM = int(args[4]) if len(args) > 4 else 1200
else:
    INDICE = int(args[2]); SAIDA = args[3]
    AMOSTRAS = int(args[4]) if len(args) > 4 else 64; TAM = int(args[5]) if len(args) > 5 else 1200

N_LACO, N_TRANS = 180, 100

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

# ---------------- Render ----------------
cena.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "CUDA"  # OptiX falha na GTX 1660
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type != "CPU"
cy = cena.cycles
cy.device = "GPU"
cy.samples = AMOSTRAS
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.03
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"
cy.max_bounces = 10
cy.diffuse_bounces = 3
cy.glossy_bounces = 6
cy.transmission_bounces = 10
cy.transparent_max_bounces = 12
cy.caustics_reflective = False
cy.caustics_refractive = False
cy.film_transparent_glass = True
cy.film_transparent_roughness = 0.25
cena.render.film_transparent = True
cena.render.use_persistent_data = True
cena.render.use_overwrite = False   # pula quadros já renderizados
cena.render.use_placeholder = os.environ.get("RESERVA") == "1"   # marca o quadro antes de renderizar (render em paralelo)
cena.render.use_motion_blur = True
cena.render.motion_blur_shutter = 0.5
cena.render.threads_mode = "FIXED"
cena.render.threads = 6
cena.render.resolution_x = cena.render.resolution_y = TAM
cena.render.fps = 60
cena.view_settings.view_transform = "AgX"
cena.view_settings.look = "AgX - Punchy"
cena.render.image_settings.file_format = "PNG"
cena.render.image_settings.color_mode = "RGBA"
cena.render.image_settings.compression = 15

# ---------------- Estados ----------------
# E = abertura (0 fechada, 1 explodida), P = inclinação, H = meia-altura do enquadramento,
# nucleo = cor e força do brilho interno, aro = cor das luzes de contorno
ESTADOS = [
    dict(E=0.00, P=0.10, H=1.42, nuc=(1.0, 0.16, 0.015), forca=22.0, mio=1.5, aro=(1.0, 0.35, 0.30)),
    dict(E=0.34, P=-0.16, H=1.95, nuc=(0.05, 0.85, 1.00), forca=3.0, mio=0.5, aro=(0.30, 1.0, 0.85)),
    dict(E=1.00, P=0.22, H=2.40, nuc=(0.45, 0.10, 1.00), forca=1.6, mio=0.12, aro=(0.70, 0.45, 1.0)),
    dict(E=0.34, P=-0.10, H=1.95, nuc=(1.0, 0.40, 0.03), forca=14.0, mio=0.2, aro=(1.0, 0.70, 0.35)),
    dict(E=0.00, P=0.10, H=1.42, nuc=(1.0, 0.42, 0.10), forca=18.0, mio=1.4, aro=(0.95, 0.85, 1.0)),
]

def suave(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)

def ease(x):
    x = min(1.0, max(0.0, x))
    return 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2

def lerp(a, b, t): return a + (b - a) * t
def lerp3(a, b, t): return tuple(lerp(a[i], b[i], t) for i in range(3))

# ---------------- Lascas ----------------
celulas = json.load(open(os.path.join(AQUI, "..", "lascas.json")))
rng = random.Random(4)
R0, RI, ENCOLHE = 1.0, 0.915, 0.95

def faz_lasca(i, cel):
    c = Vector(cel["c"]).normalized()
    vs = [Vector(v).normalized() for v in cel["v"]]
    vs = [(c + (v - c) * ENCOLHE).normalized() for v in vs]  # fresta entre as lascas
    anel = []
    for k in range(len(vs)):
        a, b = vs[k], vs[(k + 1) % len(vs)]
        anel.append(a)
        anel.append(((a + b) * 0.5).normalized())
    origem = c * ((R0 + RI) / 2)
    bm = bmesh.new()
    fora = [bm.verts.new(v * R0 - origem) for v in anel]
    dentro = [bm.verts.new(v * RI - origem) for v in anel]
    cf = bm.verts.new(c * R0 - origem)
    cd = bm.verts.new(c * RI - origem)
    n = len(anel)
    faces_fora, faces_dentro = [], []
    for k in range(n):
        faces_fora.append(bm.faces.new((cf, fora[k], fora[(k + 1) % n])))
        faces_dentro.append(bm.faces.new((cd, dentro[(k + 1) % n], dentro[k])))
    lados = []
    for k in range(n):
        lados.append(bm.faces.new((fora[(k + 1) % n], fora[k], dentro[k], dentro[(k + 1) % n])))
    for f in faces_fora:
        f.smooth = True; f.material_index = 0
    for f in faces_dentro:
        f.smooth = True; f.material_index = 1
    for f in lados:
        f.smooth = False; f.material_index = 1
    bm.normal_update()
    me = bpy.data.meshes.new(f"lasca{i}")
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(f"lasca{i}", me)
    ob.location = origem
    ob.rotation_mode = "QUATERNION"
    bev = ob.modifiers.new("chanfro", "BEVEL")
    bev.width = 0.007; bev.segments = 2; bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(35); bev.harden_normals = True
    # dados por lasca
    eixo = c.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))).normalized()
    ob["rnd"] = rng.random()
    ob["rnd2"] = rng.random()
    ob["ordem"] = min(1.0, max(0.0, 0.5 - c.z * 0.5 + rng.uniform(-0.08, 0.08)))
    ob["fac"] = 0.0
    return ob, c, eixo

grupo = bpy.data.objects.new("grupo", None)
cena.collection.objects.link(grupo)
grupo.rotation_mode = "XYZ"
lascas = []
for i, cel in enumerate(celulas):
    ob, c, eixo = faz_lasca(i, cel)
    cena.collection.objects.link(ob)
    ob.parent = grupo
    lascas.append((ob, c, eixo))

# Aplica o chanfro uma vez (geometria idêntica), para o Blender não recalcular 420 modificadores a cada quadro
dg = bpy.context.evaluated_depsgraph_get()
for ob, _, _ in lascas:
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    velha = ob.data
    ob.modifiers.clear(); ob.data = me
    bpy.data.meshes.remove(velha)

# ---------------- Materiais ----------------
def no(nt, tipo, **kw):
    n = nt.nodes.new(tipo)
    for k, v in kw.items():
        setattr(n, k, v)
    return n

def principled(nt, idx, parte):
    """BSDF do estado idx. parte = 'pele' (face externa) ou 'miolo' (interna e lados)."""
    b = no(nt, "ShaderNodeBsdfPrincipled")
    I = b.inputs
    barro = parte == "miolo" and idx in (0, 4)
    if barro:  # cerâmica crua por dentro
        I["Base Color"].default_value = (0.80, 0.74, 0.66, 1)
        I["Roughness"].default_value = 0.78
        tex = no(nt, "ShaderNodeTexNoise"); tex.inputs["Scale"].default_value = 60
        bump = no(nt, "ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.35
        nt.links.new(tex.outputs["Fac"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], I["Normal"])
        return b
    if idx == 0:  # laca vermelha
        I["Base Color"].default_value = (0.42, 0.004, 0.008, 1)
        I["Roughness"].default_value = 0.30
        I["Coat Weight"].default_value = 1.0; I["Coat Roughness"].default_value = 0.04
    elif idx == 1:  # vidro fosco verde-água
        I["Base Color"].default_value = (0.35, 0.95, 0.85, 1)
        I["Transmission Weight"].default_value = 1.0
        I["Roughness"].default_value = 0.16; I["IOR"].default_value = 1.47
    elif idx == 2:  # cromo iridescente
        I["Base Color"].default_value = (0.75, 0.75, 0.80, 1)
        I["Metallic"].default_value = 1.0; I["Roughness"].default_value = 0.10
        attr = no(nt, "ShaderNodeAttribute", attribute_type="OBJECT", attribute_name="rnd")
        esp = no(nt, "ShaderNodeMapRange"); esp.inputs["To Min"].default_value = 260; esp.inputs["To Max"].default_value = 760
        nt.links.new(attr.outputs["Fac"], esp.inputs["Value"]); nt.links.new(esp.outputs["Result"], I["Thin Film Thickness"])
        I["Thin Film IOR"].default_value = 2.0
    elif idx == 3:  # ouro escovado
        I["Base Color"].default_value = (1.0, 0.64, 0.22, 1)
        I["Metallic"].default_value = 1.0; I["Roughness"].default_value = 0.26
        I["Anisotropic"].default_value = 0.6
    elif idx == 4:  # laca de 4 tons
        attr = no(nt, "ShaderNodeAttribute", attribute_type="OBJECT", attribute_name="rnd")
        rampa = no(nt, "ShaderNodeValToRGB")
        cr = rampa.color_ramp; cr.interpolation = "CONSTANT"
        cores = [(0.50, 0.005, 0.012), (0.0, 0.32, 0.26), (0.13, 0.01, 0.48), (0.80, 0.30, 0.01)]
        cr.elements[0].position = 0.0; cr.elements[0].color = (*cores[0], 1)
        cr.elements[1].position = 0.25; cr.elements[1].color = (*cores[1], 1)
        e = cr.elements.new(0.5); e.color = (*cores[2], 1)
        e = cr.elements.new(0.75); e.color = (*cores[3], 1)
        nt.links.new(attr.outputs["Fac"], rampa.inputs["Fac"])
        nt.links.new(rampa.outputs["Color"], I["Base Color"])
        I["Roughness"].default_value = 0.3
        I["Coat Weight"].default_value = 1.0; I["Coat Roughness"].default_value = 0.04
    return b

BRILHO_MIOLO = []
def liga_brilho(nt, b):
    cor = no(nt, "ShaderNodeRGB"); forca = no(nt, "ShaderNodeValue")
    nt.links.new(cor.outputs[0], b.inputs["Emission Color"]); nt.links.new(forca.outputs[0], b.inputs["Emission Strength"])
    BRILHO_MIOLO.append((cor, forca))

def material_mix(nome, parte, a, b):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    saida = no(nt, "ShaderNodeOutputMaterial")
    ba = principled(nt, a, parte)
    if parte == "miolo": liga_brilho(nt, ba)
    if a == b:
        nt.links.new(ba.outputs[0], saida.inputs["Surface"])
        return m
    bb = principled(nt, b, parte)
    if parte == "miolo": liga_brilho(nt, bb)
    mix = no(nt, "ShaderNodeMixShader")
    fac = no(nt, "ShaderNodeAttribute", attribute_type="OBJECT", attribute_name="fac")
    nt.links.new(fac.outputs["Fac"], mix.inputs["Fac"])
    nt.links.new(ba.outputs[0], mix.inputs[1]); nt.links.new(bb.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], saida.inputs["Surface"])
    return m

if CLIPE.startswith("L"):
    S0 = S1 = int(CLIPE[1:])
else:
    S0 = int(CLIPE[1:]); S1 = S0 + 1
mat_pele = material_mix("pele", "pele", S0, S1)
mat_miolo = material_mix("miolo", "miolo", S0, S1)
for ob, _, _ in lascas:
    ob.data.materials.append(mat_pele)
    ob.data.materials.append(mat_miolo)

# ---------------- Núcleo incandescente ----------------
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=0.86)
nucleo = bpy.context.active_object
nucleo.name = "nucleo"
bpy.ops.object.shade_smooth()
nucleo.parent = grupo
mn = bpy.data.materials.new("nucleo"); mn.use_nodes = True
nt = mn.node_tree; nt.nodes.clear()
saida = no(nt, "ShaderNodeOutputMaterial")
coord = no(nt, "ShaderNodeTexCoord")
# ruído "derretido" que emenda no fim do laço: mistura de dois ruídos 4D (W = fase e fase-1)
fase = no(nt, "ShaderNodeValue", name="fase")
menos1 = no(nt, "ShaderNodeMath", operation="SUBTRACT"); menos1.inputs[1].default_value = 1.0
nt.links.new(fase.outputs[0], menos1.inputs[0])
def ruido(wsrc):
    r = no(nt, "ShaderNodeTexNoise", noise_dimensions="4D")
    r.inputs["Scale"].default_value = 2.6; r.inputs["Detail"].default_value = 6
    r.inputs["Roughness"].default_value = 0.6; r.inputs["Distortion"].default_value = 0.8
    nt.links.new(coord.outputs["Object"], r.inputs["Vector"]); nt.links.new(wsrc, r.inputs["W"])
    return r
ra = ruido(fase.outputs[0]); rb = ruido(menos1.outputs[0])
mixr = no(nt, "ShaderNodeMix", data_type="FLOAT")
nt.links.new(fase.outputs[0], mixr.inputs["Factor"])
nt.links.new(ra.outputs["Fac"], mixr.inputs["A"]); nt.links.new(rb.outputs["Fac"], mixr.inputs["B"])
rampa = no(nt, "ShaderNodeValToRGB")
rampa.color_ramp.elements[0].position = 0.38; rampa.color_ramp.elements[0].color = (0.25, 0.25, 0.25, 1)
rampa.color_ramp.elements[1].position = 0.62; rampa.color_ramp.elements[1].color = (1, 1, 1, 1)
nt.links.new(mixr.outputs["Result"], rampa.inputs["Fac"])
cor_nuc = no(nt, "ShaderNodeRGB", name="cor_nuc")
mult = no(nt, "ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY"); mult.inputs["Factor"].default_value = 1.0
nt.links.new(rampa.outputs["Color"], mult.inputs["A"]); nt.links.new(cor_nuc.outputs[0], mult.inputs["B"])
emi = no(nt, "ShaderNodeEmission", name="emi")
nt.links.new(mult.outputs["Result"], emi.inputs["Color"])
nt.links.new(emi.outputs[0], saida.inputs["Surface"])
nucleo.data.materials.append(mn)
nucleo.visible_shadow = False

# ---------------- Luzes, mundo, câmera ----------------
def area(nome, pos, energia, tam, forma="SQUARE", tam_y=None):
    l = bpy.data.lights.new(nome, "AREA"); l.energy = energia; l.shape = forma; l.size = tam
    if tam_y: l.size_y = tam_y
    o = bpy.data.objects.new(nome, l); cena.collection.objects.link(o)
    o.location = pos
    o.rotation_euler = (Vector((0, 0, 0)) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    return o, l
chave, _ = area("chave", (-3.2, -3.4, 3.6), 900, 3.0)
faixa, _ = area("faixa", (1.5, -2.6, 3.2), 260, 5.0, "RECTANGLE", 0.35)
aro1, la1 = area("aro1", (3.4, 2.8, 1.2), 1600, 1.6)
aro2, la2 = area("aro2", (-3.6, 2.4, -1.6), 1300, 1.6)

mundo = bpy.data.worlds.new("mundo"); cena.world = mundo; mundo.use_nodes = True
wn = mundo.node_tree; wn.nodes.clear()
env = no(wn, "ShaderNodeTexEnvironment")
env.image = bpy.data.images.load(os.path.join(os.path.dirname(bpy.app.binary_path), "5.2", "datafiles", "studiolights", "world", "studio.exr"))
bg = no(wn, "ShaderNodeBackground"); bg.inputs["Strength"].default_value = 0.55
wo = no(wn, "ShaderNodeOutputWorld")
wn.links.new(env.outputs["Color"], bg.inputs["Color"]); wn.links.new(bg.outputs[0], wo.inputs["Surface"])

cam_d = bpy.data.cameras.new("cam"); cam_d.lens = 85; cam_d.sensor_width = 36
cam_d.dof.use_dof = True; cam_d.dof.aperture_fstop = 4.0
cam = bpy.data.objects.new("cam", cam_d); cena.collection.objects.link(cam); cena.camera = cam

def poe_camera(H, f):
    D = H * 85 / 18
    cam.location = (0, -D, D * 0.06)
    cam.rotation_euler = (Vector((0, 0, 0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam_d.dof.focus_distance = D - 0.75
    cam.keyframe_insert("location", frame=f); cam.keyframe_insert("rotation_euler", frame=f)
    cam_d.dof.keyframe_insert("focus_distance", frame=f)

# ---------------- Pose ----------------
def pose_lasca(s, t, c, eixo, ob):
    """Afastamento e ângulo da lasca no estado s, fase t do laço (0..1)."""
    E = ESTADOS[s]["E"]
    rnd, rnd2, ordem = ob["rnd"], ob["rnd2"], ob["ordem"]
    fi = ordem * 2 * math.pi
    d = E * (0.48 + 0.38 * rnd) + (0.010 + 0.05 * E) * math.sin(2 * math.pi * t + fi)
    ang = E * (rnd2 - 0.5) * 1.5 + (0.03 + 0.16 * E) * math.sin(2 * math.pi * t + fi)
    return d, ang

def grava_quadro(f, s_a, s_b, u, t):
    """Quadro f: mistura do estado s_a para s_b com progresso u (0..1); t = fase do laço."""
    e = ease(u)
    pulso = math.sin(math.pi * e)  # explosão extra no meio da transição
    for ob, c, eixo in lascas:
        da, aa = pose_lasca(s_a, t, c, eixo, ob)
        db, ab = pose_lasca(s_b, t, c, eixo, ob)
        # cada lasca anda com um pequeno atraso conforme a ordem (onda de cima para baixo)
        ui = ease(min(1.0, max(0.0, (u - ob["ordem"] * 0.28) / 0.72))) if s_a != s_b else 0.0
        d = lerp(da, db, ui) + pulso * (0.25 + 0.55 * ob["rnd"]) * 0.75
        ang = lerp(aa, ab, ui) + pulso * (ob["rnd2"] - 0.5) * 2.4
        base = c * ((R0 + RI) / 2)
        ob.location = base + c * d
        ob.rotation_quaternion = Quaternion(eixo, ang)
        ob.keyframe_insert("location", frame=f)
        ob.keyframe_insert("rotation_quaternion", frame=f)
        ob["fac"] = suave(u * 1.55 - ob["ordem"] * 0.55) if s_a != s_b else 0.0
        ob.keyframe_insert('["fac"]', frame=f)
    A, B = ESTADOS[s_a], ESTADOS[s_b]
    lp = 2 * math.pi * t
    grupo.rotation_euler = (lerp(A["P"], B["P"], e) + 0.05 * math.sin(2 * lp),
                            0.0,
                            2 * math.pi * e + 0.15 * math.sin(lp))
    grupo.keyframe_insert("rotation_euler", frame=f)
    poe_camera(lerp(A["H"], B["H"], e) + 0.25 * pulso, f)
    cor = lerp3(A["nuc"], B["nuc"], e)
    cor_nuc.outputs[0].default_value = (*cor, 1); cor_nuc.outputs[0].keyframe_insert("default_value", frame=f)
    emi.inputs["Strength"].default_value = lerp(A["forca"], B["forca"], e) * (1 + 0.9 * pulso)
    emi.inputs["Strength"].keyframe_insert("default_value", frame=f)
    for rgb, val in BRILHO_MIOLO:
        rgb.outputs[0].default_value = (*cor, 1); rgb.outputs[0].keyframe_insert("default_value", frame=f)
        val.outputs[0].default_value = lerp(A["mio"], B["mio"], e) * (1 + 1.5 * pulso)
        val.outputs[0].keyframe_insert("default_value", frame=f)
    fase.outputs[0].default_value = t; fase.outputs[0].keyframe_insert("default_value", frame=f)
    aro = lerp3(A["aro"], B["aro"], e)
    for l in (la1, la2):
        l.color = aro; l.keyframe_insert("color", frame=f)

if CLIPE.startswith("L"):
    s = int(CLIPE[1:]); N = N_LACO
    for f in range(N):
        grava_quadro(f + 1, s, s, 0.0, f / N)
else:
    s = int(CLIPE[1:]); N = N_TRANS
    for f in range(N):
        u = f / (N - 1)
        grava_quadro(f + 1, s, s + 1, u, 0.0)
cena.frame_start, cena.frame_end = 1, N

if MODO == "clipe":
    os.makedirs(SAIDA, exist_ok=True)
    cena.render.filepath = os.path.join(SAIDA, "f_")
    bpy.ops.render.render(animation=True)
else:
    cena.frame_set(INDICE + 1)
    cena.render.filepath = SAIDA
    bpy.ops.render.render(write_still=True)
print("PRONTO", CLIPE)
