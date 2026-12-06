# Render realista das nanopartículas "Nexo" no Blender (Cycles na GPU).
# Uso: blender -b -P particulas.py -- <saida> <inicio> <passo> [teste]
# Renderiza os quadros inicio, inicio+passo, ... (para dividir entre processos paralelos).
# Formas: cápsula (0) -> célula (60) -> DNA (120) -> anel (180) -> cápsula (240)
import bpy, math, sys, os
import numpy as np

args = sys.argv[sys.argv.index("--") + 1:]
SAIDA, INICIO, PASSO = args[0], int(args[1]), int(args[2])
TESTE = len(args) > 3 and args[3] == "teste"
N = 9000 if TESTE else 16000
TOTAL = 240
SEG = 60  # quadros entre formas

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
cena.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "CUDA"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type != "CPU"
cena.cycles.device = "GPU"
cena.cycles.samples = 24 if TESTE else 32
cena.cycles.use_denoising = True
cena.cycles.max_bounces = 8
cena.cycles.glossy_bounces = 4
cena.cycles.transmission_bounces = 4
cena.cycles.caustics_reflective = False
cena.cycles.caustics_refractive = False
cena.render.film_transparent = True
cena.render.threads_mode = "FIXED"
cena.render.threads = 4
cena.render.resolution_x = 1400 if not TESTE else 700
cena.render.resolution_y = 800 if not TESTE else 400
cena.view_settings.view_transform = "AgX"
cena.view_settings.look = "AgX - Medium High Contrast"
cena.render.image_settings.file_format = "WEBP"
cena.render.image_settings.color_mode = "RGBA"
cena.render.image_settings.quality = 80

# ---------- Mundo: estúdio claro esverdeado (reflexos nas contas) ----------
mundo = bpy.data.worlds.new("estudio"); cena.world = mundo
mundo.use_nodes = True
nt = mundo.node_tree; bg = nt.nodes["Background"]
coord = nt.nodes.new("ShaderNodeTexCoord")
grad = nt.nodes.new("ShaderNodeTexGradient")
mapa = nt.nodes.new("ShaderNodeMapping"); mapa.inputs["Rotation"].default_value = (0, math.radians(90), 0)
rampa = nt.nodes.new("ShaderNodeValToRGB")
rampa.color_ramp.elements[0].color = (0.02, 0.05, 0.05, 1)
rampa.color_ramp.elements[1].color = (0.92, 0.96, 0.95, 1)
nt.links.new(coord.outputs["Generated"], mapa.inputs["Vector"])
nt.links.new(mapa.outputs["Vector"], grad.inputs["Vector"])
nt.links.new(grad.outputs["Fac"], rampa.inputs["Fac"])
nt.links.new(rampa.outputs["Color"], bg.inputs["Color"])
bg.inputs["Strength"].default_value = 0.7

# ---------- Formas (amostradas com numpy) ----------
rng = np.random.default_rng(6)
def norm(v): return v / np.linalg.norm(v, axis=1, keepdims=True)

def capsula(n, L=1.75, r=0.78):
    area_cil = 2 * math.pi * r * 2 * L; area_tampa = 4 * math.pi * r * r
    k = rng.random(n) < area_cil / (area_cil + area_tampa)
    p = np.zeros((n, 3))
    ang = rng.random(n) * 2 * math.pi
    p[k, 0] = rng.uniform(-L, L, k.sum())
    p[k, 1] = np.cos(ang[k]) * r; p[k, 2] = np.sin(ang[k]) * r
    d = norm(rng.normal(size=((~k).sum(), 3)))
    d[:, 0] = np.abs(d[:, 0]) * np.where(rng.random((~k).sum()) < 0.5, -1, 1)
    p[~k] = d * r; p[~k, 0] += np.sign(d[:, 0]) * L
    # leve espessura para dentro (parece cheia, não oca)
    centro = p.copy(); centro[:, 0] = np.clip(p[:, 0], -L, L); centro[:, 1:] = 0
    return centro + (p - centro) * rng.uniform(0.80, 1.0, (n, 1)) ** 0.5

def celula(n, R=1.35):
    d = norm(rng.normal(size=(n, 3)))
    rr = R * np.where(rng.random(n) < 0.82, rng.uniform(0.92, 1.0, n), rng.uniform(0.0, 0.45, n))  # membrana + núcleo
    return d * rr[:, None]

def dna(n, comp=4.2, raio=0.62, voltas=2.2):
    p = np.zeros((n, 3))
    deg = rng.random(n) < 0.72  # fitas; o resto são as "pontes"
    x = rng.uniform(-comp / 2, comp / 2, n)
    fita = rng.integers(0, 2, n)
    a = x / comp * voltas * 2 * math.pi + fita * math.pi
    j = rng.normal(scale=0.07, size=(n, 3))
    p[:, 0] = x
    p[:, 1] = np.cos(a) * raio; p[:, 2] = np.sin(a) * raio
    # pontes: posições discretas ligando as duas fitas
    nb = (~deg).sum()
    xb = (np.round(rng.uniform(-comp / 2, comp / 2, nb) / 0.22) * 0.22)
    ab = xb / comp * voltas * 2 * math.pi
    t = rng.uniform(-1, 1, nb)
    p[~deg, 0] = xb
    p[~deg, 1] = np.cos(ab) * raio * t; p[~deg, 2] = np.sin(ab) * raio * t
    return p + j * np.where(deg, 1.0, 0.5)[:, None]

def anel(n, R=1.12, r=0.36):
    u = rng.random(n) * 2 * math.pi; v = rng.random(n) * 2 * math.pi
    rr = r * rng.uniform(0.85, 1.0, n) ** 0.5
    p = np.zeros((n, 3))
    p[:, 0] = (R + rr * np.cos(v)) * np.cos(u)
    p[:, 2] = (R + rr * np.cos(v)) * np.sin(u)
    p[:, 1] = rr * np.sin(v)
    # anel inclinado para a câmera
    a = math.radians(62)
    y, z = p[:, 1].copy(), p[:, 2].copy()
    p[:, 1] = y * math.cos(a) - z * math.sin(a); p[:, 2] = y * math.sin(a) + z * math.cos(a)
    return p

def ordena(p):  # partículas fluem da esquerda para a direita entre as formas
    return p[np.argsort(p[:, 0] + rng.normal(scale=0.15, size=len(p)))]

FORMAS = [ordena(capsula(N)), ordena(celula(N)), ordena(dna(N)), ordena(anel(N)), None]
FORMAS[4] = FORMAS[0]
atraso = rng.uniform(0, 0.38, N)
curva = rng.normal(size=(N, 3)) * 0.28
fase = rng.random(N) * 2 * math.pi
tam = rng.uniform(0.55, 1.25, N)

def suave(t): return t * t * (3 - 2 * t)

def posicoes(f):
    k = min(f // SEG, 3); t = (f - k * SEG) / SEG
    A, B = FORMAS[k], FORMAS[k + 1]
    # segura a forma no começo e no fim do trecho
    tt = np.clip((t - 0.15) / 0.70, 0, 1)
    ti = suave(np.clip((tt - atraso) / (1 - 0.38), 0, 1))[:, None]
    meio = np.sin(math.pi * ti)
    p = A + (B - A) * ti + curva * meio + norm(A + B + 1e-6) * meio * 0.18
    # respiração: cada conta oscila um pouco, a nuvem parece viva
    osc = 0.012 * np.stack([np.sin(f * 0.11 + fase), np.cos(f * 0.09 + fase * 1.3), np.sin(f * 0.07 + fase * 0.7)], 1)
    return p + osc

# ---------- Nuvem de pontos + Geometry Nodes (instancia uma conta em cada ponto) ----------
me = bpy.data.meshes.new("pontos")
me.vertices.add(N)
nuvem = bpy.data.objects.new("nuvem", me); cena.collection.objects.link(nuvem)
attr = me.attributes.new("tam", "FLOAT", "POINT"); attr.data.foreach_set("value", tam)

ng = bpy.data.node_groups.new("contas", "GeometryNodeTree")
ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
nn = ng.nodes; ll = ng.links
gi = nn.new("NodeGroupInput"); go = nn.new("NodeGroupOutput")
esf = nn.new("GeometryNodeMeshUVSphere"); esf.inputs["Segments"].default_value = 16; esf.inputs["Rings"].default_value = 10
esf.inputs["Radius"].default_value = 0.040
suav = nn.new("GeometryNodeSetShadeSmooth")
ll.new(esf.outputs["Mesh"], suav.inputs["Geometry"])
inst = nn.new("GeometryNodeInstanceOnPoints")
le = nn.new("GeometryNodeInputNamedAttribute"); le.data_type = "FLOAT"; le.inputs["Name"].default_value = "tam"
ll.new(gi.outputs[0], inst.inputs["Points"])
ll.new(suav.outputs["Geometry"], inst.inputs["Instance"])
ll.new(le.outputs["Attribute"], inst.inputs["Scale"])
mat_no = nn.new("GeometryNodeSetMaterial")
ll.new(inst.outputs["Instances"], mat_no.inputs["Geometry"])
ll.new(mat_no.outputs["Geometry"], go.inputs[0])
mod = nuvem.modifiers.new("contas", "NODES"); mod.node_group = ng

# Material: contas verde-água vítreas, com variação de tom por conta
m = bpy.data.materials.new("conta"); m.use_nodes = True
mn = m.node_tree.nodes; ml = m.node_tree.links
pb = mn["Principled BSDF"]
info = mn.new("ShaderNodeObjectInfo")
cr = mn.new("ShaderNodeValToRGB")
e = cr.color_ramp.elements
e[0].position = 0.0; e[0].color = (0.005, 0.11, 0.11, 1)
e[1].position = 1.0; e[1].color = (0.80, 0.98, 0.96, 1)
e.new(0.45).color = (0.03, 0.55, 0.52, 1)
e.new(0.80).color = (0.20, 0.85, 0.80, 1)
ml.new(info.outputs["Random"], cr.inputs["Fac"])
ml.new(cr.outputs["Color"], pb.inputs["Base Color"])
pb.inputs["Roughness"].default_value = 0.06
pb.inputs["Coat Weight"].default_value = 1.0
pb.inputs["Coat Roughness"].default_value = 0.02
pb.inputs["Subsurface Weight"].default_value = 0.15
pb.inputs["Subsurface Radius"].default_value = (0.2, 0.8, 0.7)
pb.inputs["Subsurface Scale"].default_value = 0.02
mat_no.inputs["Material"].default_value = m

# ---------- Luz de estúdio ----------
def luz(nome, loc, energia, tam_l, cor=(1, 1, 1)):
    d = bpy.data.lights.new(nome, "AREA"); d.energy = energia; d.color = cor; d.shape = "DISK"; d.size = tam_l
    o = bpy.data.objects.new(nome, d); o.location = loc; cena.collection.objects.link(o)
    tr = o.constraints.new("TRACK_TO"); tr.target = nuvem; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"
luz("chave", (-4, -6, 5), 1800, 4)
luz("recorte", (5, 3, 3), 900, 3, (0.75, 1.0, 0.95))
luz("baixo", (0, -4, -5), 300, 6, (0.6, 0.95, 0.9))

# ---------- Câmera com profundidade de campo leve ----------
cam_d = bpy.data.cameras.new("cam"); cam_d.lens = 70
cam_d.dof.use_dof = True; cam_d.dof.aperture_fstop = 3.2; cam_d.dof.focus_distance = 11.0
cam = bpy.data.objects.new("cam", cam_d); cena.collection.objects.link(cam)
cam.location = (0, -11, 0.9); cam.rotation_euler = (math.radians(85.3), 0, 0)
cena.camera = cam

# ---------- Render ----------
os.makedirs(SAIDA, exist_ok=True)
quadros = range(INICIO, TOTAL + 1, PASSO)
if TESTE:
    quadros = [0, 30, 60, 120, 150, 180]
for f in quadros:
    p = posicoes(f)
    me.vertices.foreach_set("co", p.astype(np.float32).ravel())
    me.update()
    nuvem.rotation_euler = (math.radians(f * 1.5), 0, math.radians(10 * math.sin(f / 38)))  # gira no eixo longo
    cena.render.filepath = os.path.join(SAIDA, f"q_{f:04d}.webp")
    bpy.ops.render.render(write_still=True)
    print("feito", f, flush=True)
