# Nexo v2: nuvem de nanopartículas fotorrealista (Cycles na GPU), renderizada em clipes de vídeo.
# Fundo já vem no vídeo (cor sólida nas bordas, brilho no centro) -> MP4 comum, toca em qualquer aparelho.
# Uso:
#   blender -b -P nexo2.py -- clipe <L0..L4|T0..T3> <pasta> [amostras] [tamanho]
#   blender -b -P nexo2.py -- quadro <clipe> <indice> <arquivo.png> [amostras] [tamanho]
# L<s> = laço de 2 s da etapa s (120 quadros, emenda perfeita); T<s> = etapa s -> s+1 (90 quadros).
import bpy, math, sys, os
import numpy as np

args = sys.argv[sys.argv.index("--") + 1:]
MODO, CLIPE = args[0], args[1]
if MODO == "clipe":
    SAIDA = args[2]; AMOSTRAS = int(args[3]) if len(args) > 3 else 40; TAM = int(args[4]) if len(args) > 4 else 1080
else:
    INDICE = int(args[2]); SAIDA = args[3]
    AMOSTRAS = int(args[4]) if len(args) > 4 else 40; TAM = int(args[5]) if len(args) > 5 else 1080
N_LACO, N_TRANS = 120, 90
N = int(os.environ.get("NEXO_N", "22000"))

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
cena.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "CUDA"   # OptiX falha na GTX 1660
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
cy.max_bounces = 6
cy.diffuse_bounces = 2
cy.glossy_bounces = 3
cy.transmission_bounces = 4
cy.caustics_reflective = False
cy.caustics_refractive = False
cena.render.film_transparent = False
cena.render.use_persistent_data = True
cena.render.use_overwrite = False
cena.render.use_motion_blur = os.environ.get("MB", "1") == "1"
cena.render.motion_blur_shutter = 0.5
cena.render.threads_mode = "FIXED"
cena.render.threads = 6
cena.render.resolution_x = cena.render.resolution_y = TAM
cena.render.fps = 60
cena.view_settings.view_transform = "AgX"
cena.view_settings.look = "AgX - Punchy"
cena.render.image_settings.file_format = "PNG"
cena.render.image_settings.color_mode = "RGB"

def lin(h):  # hex sRGB -> linear
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

# ---------------- Etapas ----------------
# fundo = cor das bordas do vídeo (a página usa a mesma), brilho = cor do clarão atrás da forma
ETAPAS = [
    dict(pal=["#10b5a6", "#46e3cf", "#087080", "#c4fff4"], fundo="#06302d", brilho="#1aa596", aro="#5fffe6"),
    dict(pal=["#ff5a4a", "#ff9a70", "#e02e6a", "#ffd2b8"], fundo="#3a0d16", brilho="#c4383a", aro="#ff8a6a"),
    dict(pal=["#7a5cff", "#b49dff", "#3a2bd8", "#4fd2ff"], fundo="#15104a", brilho="#5a44d8", aro="#8fb0ff"),
    dict(pal=["#ffae1a", "#ffd166", "#f06a2a", "#fff0c2"], fundo="#3a2005", brilho="#c47a12", aro="#ffc860"),
    dict(pal=["#10b5a6", "#ff5a4a", "#7a5cff", "#ffae1a"], fundo="#0b2226", brilho="#2f7f88", aro="#ffffff"),
]
for e in ETAPAS:
    e["palL"] = np.array([lin(h) for h in e["pal"]])
    for k in ("fundo", "brilho", "aro"):
        e[k + "L"] = lin(e[k])

# ---------------- Formas ----------------
rng = np.random.default_rng(6)
def norm(v): return v / np.linalg.norm(v, axis=1, keepdims=True)

def capsula(n, L=1.0, r=0.82):
    a_cil = 2 * math.pi * r * 2 * L; a_tam = 4 * math.pi * r * r
    k = rng.random(n) < a_cil / (a_cil + a_tam)
    p = np.zeros((n, 3)); ang = rng.random(n) * 2 * math.pi
    p[k, 0] = rng.uniform(-L, L, k.sum()); p[k, 1] = np.cos(ang[k]) * r; p[k, 2] = np.sin(ang[k]) * r
    d = norm(rng.normal(size=((~k).sum(), 3))); d[:, 0] = np.abs(d[:, 0]) * np.where(rng.random((~k).sum()) < .5, -1, 1)
    p[~k] = d * r; p[~k, 0] += np.sign(d[:, 0]) * L
    c = p.copy(); c[:, 0] = np.clip(p[:, 0], -L, L); c[:, 1:] = 0
    return c + (p - c) * rng.uniform(0.86, 1.0, (n, 1)) ** 0.5

def celula(n, R=1.45):
    d = norm(rng.normal(size=(n, 3)))
    # membrana com relevo (receptores) + núcleo denso
    mem = rng.random(n) < 0.80
    rug = 1 + 0.05 * np.sin(7 * d[:, 0] + 3) * np.sin(6 * d[:, 1] + 1) * np.sin(5 * d[:, 2])
    rr = np.where(mem, R * rng.uniform(0.94, 1.0, n) * rug, R * 0.42 * np.cbrt(rng.random(n)))
    return d * rr[:, None]

def dna(n, comp=3.9, raio=0.62, voltas=2.0):
    p = np.zeros((n, 3)); fita = rng.random(n) < 0.70
    x = rng.uniform(-comp / 2, comp / 2, n); lado = rng.integers(0, 2, n)
    a = x / comp * voltas * 2 * math.pi + lado * math.pi
    p[:, 0] = x; p[:, 1] = np.cos(a) * raio; p[:, 2] = np.sin(a) * raio
    nb = (~fita).sum(); xb = np.round(rng.uniform(-comp / 2, comp / 2, nb) / 0.2) * 0.2
    ab = xb / comp * voltas * 2 * math.pi; t = rng.uniform(-1, 1, nb)
    p[~fita, 0] = xb; p[~fita, 1] = np.cos(ab) * raio * t; p[~fita, 2] = np.sin(ab) * raio * t
    p += rng.normal(scale=0.055, size=(n, 3)) * np.where(fita, 1.0, 0.45)[:, None]
    c, s = math.cos(math.radians(-28)), math.sin(math.radians(-28))   # na diagonal para caber no quadrado
    x, z = p[:, 0].copy(), p[:, 2].copy(); p[:, 0] = x * c - z * s; p[:, 2] = x * s + z * c
    return p

def anel(n, R=1.25, r=0.40):
    u = rng.random(n) * 2 * math.pi; v = rng.random(n) * 2 * math.pi
    rr = r * rng.uniform(0.82, 1.0, n) ** 0.5
    p = np.zeros((n, 3))
    p[:, 0] = (R + rr * np.cos(v)) * np.cos(u); p[:, 1] = (R + rr * np.cos(v)) * np.sin(u); p[:, 2] = rr * np.sin(v)
    a = math.radians(64); y, z = p[:, 1].copy(), p[:, 2].copy()
    p[:, 1] = y * math.cos(a) - z * math.sin(a); p[:, 2] = y * math.sin(a) + z * math.cos(a)
    return p

def ordena(p):
    return p[np.argsort(p[:, 0] + rng.normal(scale=0.18, size=len(p)))]

caps = ordena(capsula(N))
FORMAS = [caps, ordena(celula(N)), ordena(dna(N)), ordena(anel(N)), caps]
atraso = np.linspace(0, 0.4, N) + rng.uniform(-0.04, 0.04, N)   # onda da esquerda para a direita
atraso = np.clip(atraso, 0, 0.4)
curva = rng.normal(size=(N, 3)) * 0.35
fase = rng.random(N) * 2 * math.pi
tom = np.minimum((rng.random(N) * 4).astype(int), 3)
tam = rng.uniform(0.6, 1.25, N) ** 1.4
faisca = rng.random(N) < 0.045       # partículas "ativas" que brilham
freq = rng.integers(1, 3, N)

def suave(t): return t * t * (3 - 2 * t)
def ease(u): return 0.5 - 0.5 * math.cos(math.pi * u)
def lerp(a, b, t): return a + (b - a) * t

# ---------------- Nuvem (Geometry Nodes instancia uma esfera em cada ponto) ----------------
me = bpy.data.meshes.new("pontos"); me.vertices.add(N)
nuvem = bpy.data.objects.new("nuvem", me); cena.collection.objects.link(nuvem)
me.attributes.new("tam", "FLOAT", "POINT").data.foreach_set("value", tam.astype(np.float32))
me.attributes.new("cor", "FLOAT_VECTOR", "POINT")
me.attributes.new("brilho", "FLOAT", "POINT")

ng = bpy.data.node_groups.new("contas", "GeometryNodeTree")
ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
nn, ll = ng.nodes, ng.links
gi = nn.new("NodeGroupInput"); go = nn.new("NodeGroupOutput")
pts = nn.new("GeometryNodeMeshToPoints")
esf = nn.new("GeometryNodeMeshIcoSphere"); esf.inputs["Radius"].default_value = 0.036; esf.inputs["Subdivisions"].default_value = 2
lis = nn.new("GeometryNodeSetShadeSmooth"); ll.new(esf.outputs["Mesh"], lis.inputs["Geometry"])
inst = nn.new("GeometryNodeInstanceOnPoints")
le = nn.new("GeometryNodeInputNamedAttribute"); le.data_type = "FLOAT"; le.inputs["Name"].default_value = "tam"
ll.new(gi.outputs[0], pts.inputs["Mesh"])
ll.new(pts.outputs["Points"], inst.inputs["Points"])
ll.new(lis.outputs["Geometry"], inst.inputs["Instance"])
ll.new(le.outputs["Attribute"], inst.inputs["Scale"])
setm = nn.new("GeometryNodeSetMaterial")
ll.new(inst.outputs["Instances"], setm.inputs["Geometry"]); ll.new(setm.outputs["Geometry"], go.inputs[0])
nuvem.modifiers.new("contas", "NODES").node_group = ng

m = bpy.data.materials.new("conta"); m.use_nodes = True
mn, ml = m.node_tree.nodes, m.node_tree.links
pb = mn["Principled BSDF"]
acor = mn.new("ShaderNodeAttribute"); acor.attribute_type = "INSTANCER"; acor.attribute_name = "cor"
abri = mn.new("ShaderNodeAttribute"); abri.attribute_type = "INSTANCER"; abri.attribute_name = "brilho"
ml.new(acor.outputs["Vector"], pb.inputs["Base Color"])
ml.new(acor.outputs["Vector"], pb.inputs["Emission Color"])
ml.new(abri.outputs["Fac"], pb.inputs["Emission Strength"])
ml.new(acor.outputs["Vector"], pb.inputs["Subsurface Radius"])
pb.inputs["Roughness"].default_value = 0.16
pb.inputs["Coat Weight"].default_value = 1.0
pb.inputs["Coat Roughness"].default_value = 0.03
pb.inputs["Subsurface Weight"].default_value = float(os.environ.get("SSS", "0"))
pb.inputs["Subsurface Scale"].default_value = 0.03
pb.inputs["Thin Film Thickness"].default_value = 0
pb.inputs["Thin Film IOR"].default_value = 1.45
setm.inputs["Material"].default_value = m

# ---------------- Mundo: reflexos de estúdio + fundo que a câmera vê ----------------
mundo = bpy.data.worlds.new("estudio"); cena.world = mundo; mundo.use_nodes = True
wt = mundo.node_tree; wn, wl = wt.nodes, wt.links
saida_w = wn["World Output"]; bg_env = wn["Background"]
coord = wn.new("ShaderNodeTexCoord")
sep = wn.new("ShaderNodeSeparateXYZ"); wl.new(coord.outputs["Generated"], sep.inputs[0])
env_rampa = wn.new("ShaderNodeValToRGB")
env_rampa.color_ramp.elements[0].color = (0.01, 0.01, 0.012, 1); env_rampa.color_ramp.elements[1].color = (0.55, 0.58, 0.6, 1)
wl.new(sep.outputs["Z"], env_rampa.inputs["Fac"]); wl.new(env_rampa.outputs["Color"], bg_env.inputs["Color"])
bg_env.inputs["Strength"].default_value = 0.6
# fundo da câmera: brilho radial no centro que vira cor sólida a partir de 72% do raio
jan = coord.outputs["Window"]
centro = wn.new("ShaderNodeVectorMath"); centro.operation = "DISTANCE"; centro.inputs[1].default_value = (0.5, 0.5, 0)
wl.new(jan, centro.inputs[0])
escala = wn.new("ShaderNodeMath"); escala.operation = "DIVIDE"; escala.inputs[1].default_value = 0.36
wl.new(centro.outputs["Value"], escala.inputs[0])
curva_b = wn.new("ShaderNodeMath"); curva_b.operation = "POWER"; curva_b.inputs[1].default_value = 0.8
lim_b = wn.new("ShaderNodeClamp")
wl.new(escala.outputs[0], lim_b.inputs["Value"]); wl.new(lim_b.outputs[0], curva_b.inputs[0])
cor_fundo = wn.new("ShaderNodeRGB"); cor_brilho = wn.new("ShaderNodeRGB")
mix_cam = wn.new("ShaderNodeMix"); mix_cam.data_type = "RGBA"
wl.new(curva_b.outputs[0], mix_cam.inputs["Factor"])
wl.new(cor_brilho.outputs[0], mix_cam.inputs["A"]); wl.new(cor_fundo.outputs[0], mix_cam.inputs["B"])
bg_cam = wn.new("ShaderNodeBackground"); wl.new(mix_cam.outputs["Result"], bg_cam.inputs["Color"])
lp = wn.new("ShaderNodeLightPath")
mix_sh = wn.new("ShaderNodeMixShader")
wl.new(lp.outputs["Is Camera Ray"], mix_sh.inputs[0])
wl.new(bg_env.outputs[0], mix_sh.inputs[1]); wl.new(bg_cam.outputs[0], mix_sh.inputs[2])
wl.new(mix_sh.outputs[0], saida_w.inputs["Surface"])

# ---------------- Luzes ----------------
def luz(nome, loc, energia, tam_l, cor=(1, 1, 1)):
    d = bpy.data.lights.new(nome, "AREA"); d.energy = energia; d.color = cor; d.shape = "DISK"; d.size = tam_l
    o = bpy.data.objects.new(nome, d); o.location = loc; cena.collection.objects.link(o)
    tr = o.constraints.new("TRACK_TO"); tr.target = nuvem; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"
    return d
chave = luz("chave", (-5, -6, 6), 2600, 4)
aro1 = luz("aro1", (6, 5, 3), 3200, 3)
aro2 = luz("aro2", (-6, 5, -2), 1800, 3)
baixo = luz("baixo", (0, -5, -6), 350, 6)

# ---------------- Câmera ----------------
cam_d = bpy.data.cameras.new("cam"); cam_d.lens = 85; cam_d.sensor_width = 36
cam_d.dof.use_dof = True; cam_d.dof.aperture_fstop = 2.2
cam = bpy.data.objects.new("cam", cam_d); cena.collection.objects.link(cam); cena.camera = cam
DIST = 13.5
cam.location = (0, -DIST, 0.8)
cam.rotation_euler = (math.atan2(DIST, 0.8), 0, 0)
cam_d.dof.focus_distance = DIST - 0.6

# ---------------- Compositor: brilho (bloom) nas partículas ativas ----------------
ct = bpy.data.node_groups.new("comp", "CompositorNodeTree")
ct.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
rl = ct.nodes.new("CompositorNodeRLayers"); gl_ = ct.nodes.new("CompositorNodeGlare"); out_c = ct.nodes.new("NodeGroupOutput")
gl_.inputs["Type"].default_value = "Bloom"; gl_.inputs["Quality"].default_value = "High"
gl_.inputs["Threshold"].default_value = 1.2; gl_.inputs["Strength"].default_value = 0.55; gl_.inputs["Size"].default_value = 0.55
ct.links.new(rl.outputs["Image"], gl_.inputs["Image"]); ct.links.new(gl_.outputs["Image"], out_c.inputs[0])
cena.compositing_node_group = ct
cena.render.use_compositing = True

# ---------------- Pose ----------------
GIRO_BASE = [0.0, 0.0, 0.0, 0.0, 0.0]
def estado(fq):
    """Devolve (etapa_a, etapa_b, u, t) para o quadro fracionário fq (1 = primeiro quadro)."""
    if CLIPE.startswith("L"):
        s = int(CLIPE[1:]); return s, s, 0.0, ((fq - 1) / N_LACO) % 1.0
    s = int(CLIPE[1:]); u = min(1.0, max(0.0, (fq - 1) / (N_TRANS - 1)))
    return s, s + 1, u, 0.0

def aplica(fq):
    a, b, u, t = estado(fq)
    A, B = ETAPAS[a], ETAPAS[b]
    e = ease(u); meio_g = math.sin(math.pi * e)
    lp_ = 2 * math.pi * t
    if a != b:
        ti = suave(np.clip((u - atraso) / 0.6, 0, 1))
    else:
        ti = np.zeros(N)
    meio = np.sin(math.pi * ti)[:, None]
    FA, FB = FORMAS[a], FORMAS[b]
    p = FA + (FB - FA) * ti[:, None]
    # redemoinho no meio da troca: cada partícula sai em curva e gira em volta do eixo vertical
    p = p + curva * 0.8 * meio + norm(FA + FB + 1e-6) * meio * 0.38
    ang = meio[:, 0] * (1.2 + 1.6 * (fase / (2 * math.pi)))
    c, s_ = np.cos(ang), np.sin(ang)
    x, y = p[:, 0].copy(), p[:, 1].copy(); p[:, 0] = x * c - y * s_; p[:, 1] = x * s_ + y * c
    # respiração (periódica no laço)
    p = p + 0.018 * np.stack([np.sin(lp_ * freq + fase), np.cos(lp_ * freq + fase * 1.3), np.sin(lp_ + fase * 0.7)], 1)
    me.vertices.foreach_set("co", p.astype(np.float32).ravel())
    # cor: cada partícula troca de tom junto com o próprio movimento
    cor = A["palL"][tom] + (B["palL"][tom] - A["palL"][tom]) * ti[:, None]
    me.attributes["cor"].data.foreach_set("vector", cor.astype(np.float32).ravel())
    pisca = (0.5 + 0.5 * np.sin(lp_ * freq + fase)) ** 6
    bri = np.where(faisca, 0.6 + 9.0 * pisca + 5.0 * meio[:, 0], 0.0) + 0.6 * meio[:, 0] ** 3
    me.attributes["brilho"].data.foreach_set("value", bri.astype(np.float32))
    me.update()
    # grupo: giro completo na troca + balanço periódico no laço
    nuvem.rotation_euler = (0.10 * math.sin(lp_), 0.06 * math.sin(lp_) , 2 * math.pi * e * (1 if b % 2 else -1) * 0.5 + 0.22 * math.sin(lp_))
    nuvem.scale = (1 + 0.04 * meio_g,) * 3
    cor_fundo.outputs[0].default_value = (*lerp(A["fundoL"], B["fundoL"], e), 1)
    cor_brilho.outputs[0].default_value = (*(lerp(A["brilhoL"], B["brilhoL"], e) * (1 + 0.8 * meio_g)), 1)
    aro = lerp(A["aroL"], B["aroL"], e)
    aro1.color = tuple(aro); aro2.color = tuple(aro); baixo.color = tuple(aro)

def manipulador(sc, *_):
    aplica(sc.frame_current + sc.frame_subframe)
bpy.app.handlers.frame_change_pre.append(manipulador)

NQ = N_LACO if CLIPE.startswith("L") else N_TRANS
cena.frame_start, cena.frame_end = 1, NQ
if os.environ.get("QUADROS"): cena.frame_start, cena.frame_end = map(int, os.environ["QUADROS"].split("-"))
if MODO == "clipe":
    os.makedirs(SAIDA, exist_ok=True)
    cena.render.filepath = os.path.join(SAIDA, "f_")
    bpy.ops.render.render(animation=True)
else:
    cena.frame_set(INDICE + 1)
    cena.render.filepath = SAIDA
    bpy.ops.render.render(write_still=True)
print("PRONTO", CLIPE)
