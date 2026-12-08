# Passo: tênis no Blender (Cycles). Monta as peças de forma.py, calcula a oclusão de ambiente por vértice,
# exporta a malha para o site (tenis.bin + tenis.json) e renderiza a imagem de referência / reserva.
# Uso: blender -b -P cena.py -- [exporta] [render SAIDA.png COR AMOSTRAS TAM GIRO]
import bpy, bmesh, sys, os, json, math, struct
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
import forma
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []

S = forma.tenis()
P, N, MAT, PARTE, MASC, TRI = forma.junta(S)
print("vértices", len(P), "triângulos", len(TRI))

# ---------- oclusão de ambiente (tênis montado) ----------
def oclusao():
    # bloqueiam: tudo menos os recortes (camada fina por cima) e as faces do furo da abertura
    ok = (PARTE[TRI] != 3).all(1) & (MAT[TRI] != 9).all(1) & (MASC[TRI] > 0).any(1)
    bvh = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(t) for t in TRI[ok]], all_triangles=True)
    rng = np.random.default_rng(3); n = 20
    u1, u2 = rng.random(n), rng.random(n)
    loc = np.stack([np.sqrt(u1) * np.cos(2 * np.pi * u2), np.sqrt(u1) * np.sin(2 * np.pi * u2), np.sqrt(1 - u1)], 1)   # cosseno
    ao = np.ones(len(P))
    for i in range(len(P)):
        if PARTE[i] == 3: continue
        nn = N[i]; a = np.cross(nn, [0, 0, 1] if abs(nn[2]) < .9 else [1, 0, 0]); a /= np.linalg.norm(a); b = np.cross(nn, a)
        o = Vector(P[i] + nn * 0.0015); vis = 0
        for d in loc:
            dd = Vector(a * d[0] + b * d[1] + nn * d[2])
            h = bvh.ray_cast(o, dd, 0.14)
            vis += 1 if h[0] is None else min(1, (h[3] / 0.14) ** 0.7)
        ao[i] = vis / n
    # recortes herdam a oclusão do cabedal embaixo deles
    ic = next(k for k, s in enumerate(S) if s['parte'][0] == 2); ini_c = sum(len(s['P']) for s in S[:ic])
    for ir, rec in enumerate(S):
        if 'fonte' not in rec: continue
        ini = sum(len(s['P']) for s in S[:ir]); ao[ini:ini + len(rec['P'])] = ao[ini_c + rec['fonte']]
    return ao

if "exporta" in args:
    import time; t0 = time.time(); AO = oclusao(); print("oclusão em", round(time.time() - t0), "s")
    sai = os.path.join(AQUI, "..")
    # posição int16 (escala 1/30000), normal int8, ao uint8, máscara int8 (x 2000, limitada), material e peça uint8 = 16 bytes
    q = np.empty(len(P), dtype=[('p', '<i2', 3), ('n', 'i1', 3), ('ao', 'u1'), ('m', 'i1'), ('mat', 'u1'), ('pt', 'u1'), ('x', 'u1', 3)])
    q['p'] = np.round(P * 30000).astype(np.int16); q['n'] = np.round(N * 127).astype(np.int8)
    q['ao'] = np.round(AO * 255); q['m'] = np.clip(np.round(MASC * 2000), -127, 127); q['mat'] = MAT; q['pt'] = PARTE; q['x'] = 0
    with open(os.path.join(sai, "tenis.bin"), "wb") as f:
        f.write(q.tobytes()); f.write(TRI.astype(np.uint32).tobytes())
    json.dump(dict(vertices=len(P), triangulos=len(TRI), escala=30000, bytes_vertice=16,
                   ancoras={str(k): v for k, v in forma.ANCORAS.items()}), open(os.path.join(sai, "tenis.json"), "w"))
    np.save(os.path.join(AQUI, "ao.npy"), AO)
    print("exportado", os.path.getsize(os.path.join(sai, "tenis.bin")) // 1024, "KB")

if "render" not in args: sys.exit(0)
i = args.index("render"); SAIDA, COR, AMOSTRAS, TAM, GIRO = args[i + 1], int(args[i + 2]), int(args[i + 3]), int(args[i + 4]), float(args[i + 5])
AO = np.load(os.path.join(AQUI, "ao.npy")) if os.path.exists(os.path.join(AQUI, "ao.npy")) else np.ones(len(P))

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
cena.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "CUDA"; prefs.get_devices()
for d in prefs.devices: d.use = d.type != "CPU"
cy = cena.cycles; cy.device = "GPU"; cy.samples = AMOSTRAS; cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"
cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.02; cy.transparent_max_bounces = 16
cena.render.film_transparent = True
cena.render.resolution_x = TAM; cena.render.resolution_y = int(TAM * 0.75)
cena.view_settings.view_transform = "AgX"; cena.view_settings.look = "AgX - Punchy"
cena.render.image_settings.file_format = "PNG"; cena.render.image_settings.color_mode = "RGBA"

# ---------- cores (iguais às do site) ----------
CORES = json.load(open(os.path.join(AQUI, "..", "cores.json"), encoding="utf-8"))[COR]
def lin(h): h = h.lstrip('#'); c = [int(h[k:k + 2], 16) / 255 for k in (0, 2, 4)]; return [(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c] + [1]

def no(nt, t, **kw):
    n = nt.nodes.new(t)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def material(nome, cor, rough, tipo):
    m = bpy.data.materials.new(nome); m.use_nodes = True; nt = m.node_tree; L = nt.links
    bsdf = nt.nodes["Principled BSDF"]; out = nt.nodes["Material Output"]
    bsdf.inputs["Base Color"].default_value = lin(cor); bsdf.inputs["Roughness"].default_value = rough
    ao = no(nt, "ShaderNodeAttribute"); ao.attribute_name = "ao"
    mix = no(nt, "ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 0.85
    L.new(ao.outputs["Fac"], mix.inputs[7]); mix.inputs[6].default_value = lin(cor); L.new(mix.outputs[2], bsdf.inputs["Base Color"])
    if tipo in ("malha", "cadarco"):   # tricô: listras finas em relevo
        tc = no(nt, "ShaderNodeTexCoord"); w = no(nt, "ShaderNodeTexWave", Scale=120 if tipo == "malha" else 900, Distortion=0.6)
        w.wave_profile = "TRI"; L.new(tc.outputs["Object"], w.inputs["Vector"])
        nz = no(nt, "ShaderNodeTexNoise", Scale=700, Detail=2)
        L.new(tc.outputs["Object"], nz.inputs["Vector"])
        sm = no(nt, "ShaderNodeMath", operation="ADD"); L.new(w.outputs["Fac"], sm.inputs[0]); L.new(nz.outputs["Fac"], sm.inputs[1])
        bump = no(nt, "ShaderNodeBump", Strength=0.7, Distance=0.003); L.new(sm.outputs[0], bump.inputs["Height"])
        L.new(bump.outputs["Normal"], bsdf.inputs["Normal"]); bsdf.inputs["Sheen Weight"].default_value = 0.2
    if tipo == "espuma":
        tc = no(nt, "ShaderNodeTexCoord"); nz = no(nt, "ShaderNodeTexNoise", Scale=900, Detail=1)
        L.new(tc.outputs["Object"], nz.inputs["Vector"])
        bump = no(nt, "ShaderNodeBump", Strength=0.08, Distance=0.001); L.new(nz.outputs["Fac"], bump.inputs["Height"]); L.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        bsdf.inputs["Subsurface Weight"].default_value = 0.15; bsdf.inputs["Subsurface Radius"].default_value = (0.01, 0.01, 0.01)
    if tipo == "couro": bsdf.inputs["Coat Weight"].default_value = 0.35; bsdf.inputs["Coat Roughness"].default_value = 0.25
    if tipo == "metal": bsdf.inputs["Metallic"].default_value = 1.0
    if tipo == "vidro": bsdf.inputs["Transmission Weight"].default_value = 1.0; bsdf.inputs["IOR"].default_value = 1.45
    # máscara: recortes e furo da abertura somem onde o atributo é negativo
    mk = no(nt, "ShaderNodeAttribute"); mk.attribute_name = "masc"
    gt = no(nt, "ShaderNodeMath", operation="GREATER_THAN"); gt.inputs[1].default_value = 0.0; L.new(mk.outputs["Fac"], gt.inputs[0])
    tr = no(nt, "ShaderNodeBsdfTransparent"); ms = no(nt, "ShaderNodeMixShader")
    L.new(gt.outputs[0], ms.inputs[0]); L.new(tr.outputs[0], ms.inputs[1]); L.new(bsdf.outputs[0], ms.inputs[2]); L.new(ms.outputs[0], out.inputs["Surface"])
    return m
MATS = [material("cabedal", CORES["cabedal"], 0.85, "malha"), material("recorte", CORES["recorte"], 0.45, "couro"),
        material("entressola", CORES["entressola"], 0.6, "espuma"), material("borracha", CORES["borracha"], 0.55, "borracha"),
        material("lingua", CORES["lingua"], 0.85, "malha"), material("cadarco", CORES["cadarco"], 0.8, "cadarco"),
        material("ilhos", CORES["ilhos"], 0.25, "metal"), material("palmilha", CORES["forro"], 0.9, "malha"),
        material("gola", CORES["gola"], 0.55, "couro"), material("ar", "#e8eef2", 0.04, "vidro")]

me = bpy.data.meshes.new("tenis")
me.from_pydata([tuple(p) for p in P], [], [tuple(t) for t in TRI])
for m in MATS: me.materials.append(m)
me.polygons.foreach_set("material_index", MAT[TRI[:, 0]].astype(int))
me.polygons.foreach_set("use_smooth", [True] * len(TRI))
me.normals_split_custom_set_from_vertices([tuple(n) for n in N])
a = me.attributes.new("ao", "FLOAT", "POINT"); a.data.foreach_set("value", AO.astype(np.float32))
a = me.attributes.new("masc", "FLOAT", "POINT"); a.data.foreach_set("value", MASC.astype(np.float32))
ob = bpy.data.objects.new("tenis", me); cena.collection.objects.link(ob)
ob.rotation_euler = (0, 0, math.radians(GIRO)); ob.location = (0, 0, -0.18)

def area(nome, pos, energia, tam):
    l = bpy.data.lights.new(nome, "AREA"); l.energy = energia; l.size = tam
    o = bpy.data.objects.new(nome, l); o.location = pos; cena.collection.objects.link(o)
    o.rotation_euler = (Vector((0, 0, 0)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
area("chave", (-3.2, -3.4, 3.6), 900, 3.0); area("faixa", (1.5, -2.6, 3.2), 260, 5.0)
area("aro1", (3.4, 2.8, 1.2), 1600, 1.6); area("aro2", (-3.6, 2.4, -1.6), 1300, 1.6)
mundo = bpy.data.worlds.new("mundo"); cena.world = mundo; mundo.use_nodes = True; wn = mundo.node_tree
env = wn.nodes.new("ShaderNodeTexEnvironment")
env.image = bpy.data.images.load(os.path.join(os.path.dirname(bpy.app.binary_path), "5.2", "datafiles", "studiolights", "world", "studio.exr"))
bg = wn.nodes["Background"]; bg.inputs["Strength"].default_value = 0.55; wn.links.new(env.outputs[0], bg.inputs[0])

cam_d = bpy.data.cameras.new("cam"); cam_d.lens = 85; cam_d.sensor_width = 36
cam = bpy.data.objects.new("cam", cam_d); cena.collection.objects.link(cam); cena.camera = cam
D = 0.62 * 85 / 18
cam.location = (0, -D, D * 0.18); cam.rotation_euler = (Vector((0, 0, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
cena.render.filepath = SAIDA
bpy.ops.render.render(write_still=True)
