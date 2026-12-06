# Render realista do olho de IA "Íris" no Blender (Cycles na GPU).
# Uso: blender -b -P olho.py -- <modo: visivel|infra|ultra> <saida> [teste|um]
# Gera uma grade de olhares (COLS x LINS) para o site trocar conforme o mouse.
import bpy, bmesh, math, sys, os, random

args = sys.argv[sys.argv.index("--") + 1:]
MODO = args[0]
SAIDA = args[1]
EXTRA = args[2] if len(args) > 2 else ""
TESTE = EXTRA == "teste"
COLS, LINS = 17, 13          # olhar horizontal x vertical
YAW, PITCH = 26.0, 18.0    # graus máximos

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene

# ---------- Render ----------
cena.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "CUDA"  # OptiX falha na GTX 1660
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type != "CPU"
cena.cycles.device = "GPU"
cena.cycles.samples = 40 if TESTE else 48
cena.cycles.use_denoising = True
cena.cycles.max_bounces = 12
cena.cycles.transmission_bounces = 12
cena.cycles.glossy_bounces = 6
cena.cycles.transparent_max_bounces = 16
cena.cycles.caustics_reflective = False
cena.cycles.caustics_refractive = False
cena.render.film_transparent = True
cena.render.threads_mode = "FIXED"
cena.render.threads = 4
tam = 640 if TESTE else 900
cena.render.resolution_x = tam
cena.render.resolution_y = tam
cena.view_settings.view_transform = "AgX"
cena.view_settings.look = "AgX - Medium High Contrast"
cena.render.image_settings.file_format = "WEBP"
cena.render.image_settings.color_mode = "RGBA"
cena.render.image_settings.quality = 78
# Só o recorte central (400 px) muda entre os olhares: renderiza apenas ele
if not TESTE:
    cena.render.use_border = True
    cena.render.use_crop_to_border = True
    cena.render.border_min_x = cena.render.border_min_y = 250 / 900
    cena.render.border_max_x = cena.render.border_max_y = 650 / 900

# ---------- Paletas por modo de visão ----------
PAL = {
    "visivel": dict(fundo=(0.80, 0.86, 1.0), iris_esc=(0.002, 0.01, 0.15), iris=(0.01, 0.12, 1.0),
                    iris_cla=(0.35, 0.75, 1.0), pelo_raiz=(0.01, 0.04, 0.35), pelo_ponta=(0.42, 0.60, 1.0)),
    "infra":   dict(fundo=(1.0, 0.86, 0.80), iris_esc=(0.20, 0.01, 0.004), iris=(0.95, 0.20, 0.03),
                    iris_cla=(1.0, 0.78, 0.45), pelo_raiz=(0.30, 0.02, 0.01), pelo_ponta=(1.0, 0.62, 0.42)),
    "ultra":   dict(fundo=(0.90, 0.84, 1.0), iris_esc=(0.06, 0.005, 0.20), iris=(0.40, 0.06, 0.95),
                    iris_cla=(0.85, 0.65, 1.0), pelo_raiz=(0.10, 0.01, 0.30), pelo_ponta=(0.72, 0.55, 1.0)),
}[MODO]
def rgba(c): return (c[0], c[1], c[2], 1)

# ---------- Mundo: estúdio claro, tingido pela paleta ----------
mundo = bpy.data.worlds.new("estudio"); cena.world = mundo
mundo.use_nodes = True
nt = mundo.node_tree; bg = nt.nodes["Background"]
coord = nt.nodes.new("ShaderNodeTexCoord")
grad = nt.nodes.new("ShaderNodeTexGradient")
mapa = nt.nodes.new("ShaderNodeMapping"); mapa.inputs["Rotation"].default_value = (0, math.radians(90), 0)
rampa = nt.nodes.new("ShaderNodeValToRGB")
rampa.color_ramp.elements[0].color = (0.05, 0.05, 0.07, 1)
rampa.color_ramp.elements[1].color = rgba(PAL["fundo"])
nt.links.new(coord.outputs["Generated"], mapa.inputs["Vector"])
nt.links.new(mapa.outputs["Vector"], grad.inputs["Vector"])
nt.links.new(grad.outputs["Fac"], rampa.inputs["Fac"])
nt.links.new(rampa.outputs["Color"], bg.inputs["Color"])
bg.inputs["Strength"].default_value = 0.6

def principled(nome, **kw):
    m = bpy.data.materials.new(nome); m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    for k, v in kw.items():
        p.inputs[k].default_value = v
    return m, p

def liga(obj, mat):
    obj.data.materials.append(mat)

def suaviza(obj):
    for f in obj.data.polygons:
        f.use_smooth = True

# ---------- Olho (tudo dentro de um "pivô" que gira para olhar) ----------
pivo = bpy.data.objects.new("pivo", None); cena.collection.objects.link(pivo)

# Esclera: branco azulado, levemente translúcido
bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=96, radius=1.0, rotation=(math.pi / 2, 0, 0))
bpy.ops.object.transform_apply(rotation=True)
esclera = bpy.context.object; esclera.name = "esclera"; suaviza(esclera)
m_escl, p = principled("esclera", **{"Base Color": (0.86, 0.90, 0.98, 1), "Roughness": 0.32,
    "Subsurface Weight": 0.25, "Subsurface Radius": (0.4, 0.25, 0.2), "Subsurface Scale": 0.05,
    "Coat Weight": 1.0, "Coat Roughness": 0.04})
liga(esclera, m_escl); esclera.parent = pivo
bm0 = bmesh.new(); bm0.from_mesh(esclera.data)
bmesh.ops.delete(bm0, geom=[v for v in bm0.verts if v.co.y < -0.79], context="VERTS")
bm0.to_mesh(esclera.data); bm0.free()

# Íris: disco côncavo com fibras radiais procedurais (frente = -Y)
R_IRIS, R_PUP, Y_IRIS = 0.58, 0.20, -0.80
bm = bmesh.new()
aneis, segs = 40, 256
verts = []
for a in range(aneis + 1):
    r = R_PUP + (R_IRIS - R_PUP) * a / aneis
    t = a / aneis
    y = Y_IRIS + 0.05 * math.sin(t * math.pi) - 0.03 * t  # leve relevo do colarete
    linha = []
    for s in range(segs):
        ang = 2 * math.pi * s / segs
        linha.append(bm.verts.new((r * math.cos(ang), y, r * math.sin(ang))))
    verts.append(linha)
for a in range(aneis):
    for s in range(segs):
        bm.faces.new((verts[a][s], verts[a][(s + 1) % segs], verts[a + 1][(s + 1) % segs], verts[a + 1][s]))
me = bpy.data.meshes.new("iris"); bm.to_mesh(me); bm.free()
iris = bpy.data.objects.new("iris", me); cena.collection.objects.link(iris); suaviza(iris)
iris.parent = pivo

m_iris = bpy.data.materials.new("iris"); m_iris.use_nodes = True
n = m_iris.node_tree.nodes; L = m_iris.node_tree.links
pb = n["Principled BSDF"]
tc = n.new("ShaderNodeTexCoord")
sep = n.new("ShaderNodeSeparateXYZ"); L.new(tc.outputs["Object"], sep.inputs[0])
ang = n.new("ShaderNodeMath"); ang.operation = "ARCTAN2"
L.new(sep.outputs["X"], ang.inputs[0]); L.new(sep.outputs["Z"], ang.inputs[1])
x2 = n.new("ShaderNodeVectorMath"); x2.operation = "LENGTH"
comb0 = n.new("ShaderNodeCombineXYZ"); L.new(sep.outputs["X"], comb0.inputs["X"]); L.new(sep.outputs["Z"], comb0.inputs["Y"])
L.new(comb0.outputs[0], x2.inputs[0])
ka = n.new("ShaderNodeMath"); ka.operation = "MULTIPLY"; ka.inputs[1].default_value = 90.0
L.new(ang.outputs[0], ka.inputs[0])
kr = n.new("ShaderNodeMath"); kr.operation = "MULTIPLY"; kr.inputs[1].default_value = 4.0
L.new(x2.outputs["Value"], kr.inputs[0])
comb = n.new("ShaderNodeCombineXYZ"); L.new(ka.outputs[0], comb.inputs["X"]); L.new(kr.outputs[0], comb.inputs["Y"])
ruido = n.new("ShaderNodeTexNoise"); ruido.inputs["Scale"].default_value = 1.0
ruido.inputs["Detail"].default_value = 10.0; ruido.inputs["Roughness"].default_value = 0.65
L.new(comb.outputs[0], ruido.inputs["Vector"])
# gradiente radial: escuro na borda (anel límbico), claro no colarete
rr = n.new("ShaderNodeMapRange"); rr.inputs["From Min"].default_value = R_PUP; rr.inputs["From Max"].default_value = R_IRIS
L.new(x2.outputs["Value"], rr.inputs["Value"])
anel = n.new("ShaderNodeValToRGB")
e = anel.color_ramp.elements
e[0].position = 0.0; e[0].color = (1, 1, 1, 1)
e[1].position = 1.0; e[1].color = (0, 0, 0, 1)
e.new(0.25).color = (0.85, 0.85, 0.85, 1)
e.new(0.82).color = (0.45, 0.45, 0.45, 1)
L.new(rr.outputs["Result"], anel.inputs["Fac"])
mix = n.new("ShaderNodeMath"); mix.operation = "MULTIPLY"
L.new(ruido.outputs["Fac"], mix.inputs[0]); L.new(anel.outputs["Color"], mix.inputs[1])
cor = n.new("ShaderNodeValToRGB")
c = cor.color_ramp.elements
c[0].position = 0.05; c[0].color = rgba(PAL["iris_esc"])
c[1].position = 0.75; c[1].color = rgba(PAL["iris_cla"])
c.new(0.32).color = rgba(PAL["iris"])
L.new(mix.outputs[0], cor.inputs["Fac"])
L.new(cor.outputs["Color"], pb.inputs["Base Color"])
L.new(cor.outputs["Color"], pb.inputs["Emission Color"])
pb.inputs["Emission Strength"].default_value = 0.35
pb.inputs["Roughness"].default_value = 0.45
bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.6
L.new(ruido.outputs["Fac"], bump.inputs["Height"]); L.new(bump.outputs["Normal"], pb.inputs["Normal"])
liga(iris, m_iris)

# Pupila: lente de câmera (anéis metálicos + vidro com tratamento antirreflexo)
m_preto, _ = principled("preto", **{"Base Color": (0.003, 0.003, 0.004, 1), "Roughness": 0.4})
m_cromo, _ = principled("cromo", **{"Base Color": (0.55, 0.57, 0.62, 1), "Metallic": 1.0, "Roughness": 0.12})
m_anod, _ = principled("anodizado", **{"Base Color": (0.02, 0.02, 0.03, 1), "Metallic": 1.0, "Roughness": 0.22})
m_vidro, _ = principled("lente", **{"Base Color": (0.02, 0.02, 0.03, 1), "Roughness": 0.0, "Metallic": 0.0,
    "Coat Weight": 1.0, "Coat Roughness": 0.0, "Thin Film Thickness": 420.0, "Thin Film IOR": 1.45,
    "Specular IOR Level": 0.9})
bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=R_PUP + 0.004, depth=0.35, end_fill_type="NOTHING", location=(0, Y_IRIS + 0.18, 0), rotation=(math.pi / 2, 0, 0))
poco = bpy.context.object; poco.name = "poco"; liga(poco, m_preto); poco.parent = pivo
for i, (r, esp, mat) in enumerate([(0.195, 0.012, m_cromo), (0.165, 0.010, m_anod), (0.140, 0.008, m_cromo), (0.112, 0.006, m_anod)]):
    bpy.ops.mesh.primitive_torus_add(major_segments=128, minor_segments=16, major_radius=r, minor_radius=esp,
        location=(0, Y_IRIS - 0.005 + i * 0.03, 0), rotation=(math.pi / 2, 0, 0))
    t = bpy.context.object; suaviza(t); liga(t, mat); t.parent = pivo
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=0.11, location=(0, Y_IRIS + 0.07, 0))
lente = bpy.context.object; lente.location.y = Y_IRIS + 0.02; lente.scale = (1, 0.45, 1); suaviza(lente); liga(lente, m_vidro); lente.parent = pivo

# Córnea: cúpula de vidro sobre a íris, que dá o brilho molhado
bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=96, radius=0.78, location=(0, -0.38, 0), rotation=(math.pi / 2, 0, 0))
bpy.ops.object.transform_apply(rotation=True)
cornea = bpy.context.object; cornea.name = "cornea"
bm = bmesh.new(); bm.from_mesh(cornea.data)
apagar = [v for v in bm.verts if (v.co.y + cornea.location.y) > -0.86]
bmesh.ops.delete(bm, geom=apagar, context="VERTS"); bm.to_mesh(cornea.data); bm.free()
suaviza(cornea)
# superfície única: evita o segundo reflexo invertido
m_cornea, _ = principled("cornea", **{"Base Color": (1, 1, 1, 1), "Roughness": 0.0, "Transmission Weight": 1.0, "IOR": 1.376})
liga(cornea, m_cornea); cornea.parent = pivo

# ---------- Pelo/fibras ao redor (curvas de cabelo, renderizadas pelo Cycles) ----------
random.seed(7)
def pelo(nome, n, gera, raio_raiz, raio_ponta, mat):
    hc = bpy.data.hair_curves.new(nome)
    PTS = 6
    hc.add_curves([PTS] * n)
    pos = []
    for i in range(n):
        pos.extend(gera(i, PTS))
    flat = [c for p3 in pos for c in p3]
    hc.position_data.foreach_set("vector", flat)
    rad = hc.attributes.get("radius") or hc.attributes.new("radius", "FLOAT", "POINT")
    rv = []
    for i in range(n):
        for k in range(PTS):
            t = k / (PTS - 1)
            rv.append(raio_raiz * (1 - t) + raio_ponta * t)
    rad.data.foreach_set("value", rv)
    ob = bpy.data.objects.new(nome, hc); cena.collection.objects.link(ob)
    ob.data.materials.append(mat)
    return ob

def mat_pelo(nome, raiz, ponta, brilho=0.0):
    m = bpy.data.materials.new(nome); m.use_nodes = True
    n = m.node_tree.nodes; L = m.node_tree.links
    pb = n["Principled BSDF"]
    hi = n.new("ShaderNodeHairInfo")
    cr = n.new("ShaderNodeValToRGB")
    cr.color_ramp.elements[0].color = rgba(raiz)
    cr.color_ramp.elements[1].color = rgba(ponta)
    cr.color_ramp.elements[0].position = 0.1
    L.new(hi.outputs["Intercept"], cr.inputs["Fac"])
    L.new(cr.outputs["Color"], pb.inputs["Base Color"])
    pb.inputs["Roughness"].default_value = 0.35
    pb.inputs["Coat Weight"].default_value = 0.5
    if brilho:
        L.new(cr.outputs["Color"], pb.inputs["Emission Color"])
        pb.inputs["Emission Strength"].default_value = brilho
    return m

# Fibras da íris: arcos finos do colarete até a borda, presos ao olho
def fibra_iris(i, P):
    a = random.uniform(0, 2 * math.pi)
    r0 = R_PUP + random.uniform(0.01, 0.06)
    r1 = R_IRIS * random.uniform(0.78, 0.99)
    torc = random.uniform(-0.25, 0.25)
    alt = random.uniform(0.015, 0.05)
    pts = []
    for k in range(P):
        t = k / (P - 1)
        r = r0 + (r1 - r0) * t
        aa = a + torc * t
        y = Y_IRIS - 0.01 - alt * math.sin(t * math.pi)
        pts.append((r * math.cos(aa), y, r * math.sin(aa)))
    return pts
fib = pelo("fibras_iris", 9000 if not TESTE else 4000, fibra_iris, 0.0022, 0.0008,
           mat_pelo("m_fibras", PAL["iris_esc"], PAL["iris_cla"], 0.25))
fib.parent = pivo

# Pelagem ao redor do olho (fixa): fios que saem da órbita para fora
def fio_orbita(i, P):
    a = random.uniform(0, 2 * math.pi)
    rr = random.uniform(0.96, 1.18)
    y0 = random.uniform(-0.55, 0.15)
    comp = random.uniform(0.35, 1.25) * (0.6 + 0.4 * random.random())
    dirx, dirz = math.cos(a), math.sin(a)
    frente = random.uniform(-0.35, 0.05)
    curva = random.uniform(-0.3, 0.3)
    pts = []
    for k in range(P):
        t = k / (P - 1)
        aa = a + curva * t * t
        r = rr + comp * t
        y = y0 + frente * comp * t
        pts.append((r * math.cos(aa), y, r * math.sin(aa) - 0.08 * comp * t * t))
    return pts
pelo("pelagem", 70000 if not TESTE else 25000, fio_orbita, 0.006, 0.0012,
     mat_pelo("m_pelo", PAL["pelo_raiz"], PAL["pelo_ponta"]))

# Pálpebra suave: anel escuro que esconde a junção olho/pelo
bpy.ops.mesh.primitive_torus_add(major_segments=128, minor_segments=32, major_radius=1.0, minor_radius=0.12,
    location=(0, -0.22, 0), rotation=(math.pi / 2, 0, 0))
palp = bpy.context.object; suaviza(palp)
liga(palp, principled("palp", **{"Base Color": rgba(PAL["pelo_raiz"]), "Roughness": 0.5,
    "Subsurface Weight": 0.2})[0])

# ---------- Luz de estúdio ----------
def luz(nome, tipo, loc, energia, tam, cor=(1, 1, 1)):
    d = bpy.data.lights.new(nome, tipo); d.energy = energia; d.color = cor
    if tipo == "AREA":
        d.shape = "DISK"; d.size = tam
    o = bpy.data.objects.new(nome, d); o.location = loc; cena.collection.objects.link(o)
    tr = o.constraints.new("TRACK_TO"); tr.target = pivo; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"
    o.visible_glossy = False  # o reflexo na córnea vem só da softbox
    return o
luz("chave", "AREA", (-3.5, -6, 4.5), 900, 3.5)
luz("recorte", "AREA", (4.5, 2.5, 3.0), 700, 2.5, (0.85, 0.9, 1.0))
luz("baixo", "AREA", (1.5, -5, -4), 250, 4, PAL["fundo"])
# Softbox redonda só para o reflexo na córnea (invisível para a câmera)
bpy.ops.mesh.primitive_circle_add(vertices=64, radius=1.0, fill_type="NGON", location=(-2.6, -5.4, 3.0))
sb = bpy.context.object; sb.visible_camera = False
tr = sb.constraints.new("TRACK_TO"); tr.target = pivo; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"
m_sb = bpy.data.materials.new("softbox"); m_sb.use_nodes = True
nn = m_sb.node_tree.nodes; em = nn.new("ShaderNodeEmission"); em.inputs["Strength"].default_value = 30.0
m_sb.node_tree.links.new(em.outputs[0], nn["Material Output"].inputs["Surface"]); liga(sb, m_sb)

# ---------- Câmera ----------
cam_d = bpy.data.cameras.new("cam"); cam_d.lens = 85
cam = bpy.data.objects.new("cam", cam_d); cena.collection.objects.link(cam)
cam.location = (0, -14.5, 0.0); cam.rotation_euler = (math.pi / 2, 0, 0)
cena.camera = cam

# ---------- Grade de olhares ----------
os.makedirs(SAIDA, exist_ok=True)
lista = [(c, l) for l in range(LINS) for c in range(COLS)]
if EXTRA == "um":
    lista = [(COLS // 2, LINS // 2)]
elif TESTE:
    lista = [(0, LINS // 2), (COLS // 2, LINS // 2), (COLS - 1, 0)]
for c, l in lista:
    gx = c / (COLS - 1) * 2 - 1   # -1 esquerda ... 1 direita (da tela)
    gy = l / (LINS - 1) * 2 - 1   # -1 cima ... 1 baixo
    pivo.rotation_euler = (math.radians(gy * PITCH), 0, math.radians(gx * YAW))
    cena.render.filepath = os.path.join(SAIDA, f"c_{l}_{c}.webp")
    bpy.ops.render.render(write_still=True)
    print("feito", l, c, flush=True)
