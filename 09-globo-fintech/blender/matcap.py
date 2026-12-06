# Renderiza o "matcap" do globo do site 9: esfera vista de frente com a luz de estúdio do Cycles.
# No site, a normal de cada pixel do globo consulta esta imagem (luz realista em tempo real).
# Gera dois passes: difuso (cor) e especular (brilho), combinados depois em um PNG RGBA:
#   R = luz difusa (multiplicada pela cor da partícula), G = brilho especular, A = máscara.
# Uso: blender -b -P conta.py -- <pasta_saida>
import bpy, math, sys, os
saida = sys.argv[sys.argv.index("--") + 1]
os.makedirs(saida, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
cena = bpy.context.scene
cena.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "CUDA"; prefs.get_devices()
for d in prefs.devices: d.use = d.type != "CPU"
cena.cycles.device = "GPU"
cena.cycles.samples = 256
cena.cycles.use_denoising = True
cena.render.film_transparent = True
cena.render.resolution_x = cena.render.resolution_y = 512
cena.view_settings.view_transform = "Standard"
cena.render.image_settings.file_format = "PNG"
cena.render.image_settings.color_mode = "RGBA"
cena.render.image_settings.color_depth = "16"

mundo = bpy.data.worlds.new("w"); cena.world = mundo; mundo.use_nodes = True
mundo.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.0

bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=1.0)
esf = bpy.context.object
for f in esf.data.polygons: f.use_smooth = True
mat = bpy.data.materials.new("m"); mat.use_nodes = True; esf.data.materials.append(mat)
pb = mat.node_tree.nodes["Principled BSDF"]

# Estúdio: luz principal em cima à esquerda, recorte à direita, rebatida embaixo
def luz(nome, loc, e, tam, brilho=True):
    d = bpy.data.lights.new(nome, "AREA"); d.energy = e; d.shape = "DISK"; d.size = tam
    o = bpy.data.objects.new(nome, d); o.location = loc; cena.collection.objects.link(o)
    o.visible_glossy = brilho
    t = o.constraints.new("TRACK_TO"); t.target = esf; t.track_axis = "TRACK_NEGATIVE_Z"; t.up_axis = "UP_Y"
luz("chave", (-3.5, -5, 4), 260, 3.0)
luz("recorte", (4.5, 3.5, 2.5), 220, 2.0)
luz("rebate", (1, -5, -4), 40, 5, brilho=False)

cam_d = bpy.data.cameras.new("c"); cam_d.type = "ORTHO"; cam_d.ortho_scale = 2.08
cam = bpy.data.objects.new("c", cam_d); cena.collection.objects.link(cam)
cam.location = (0, -10, 0); cam.rotation_euler = (math.pi / 2, 0, 0); cena.camera = cam

def render(nome):
    cena.render.filepath = os.path.join(saida, nome)
    bpy.ops.render.render(write_still=True)

# Passe difuso: branco fosco com leve subsuperfície (vidro leitoso)
for k, v in {"Base Color": (1, 1, 1, 1), "Roughness": 1.0, "Specular IOR Level": 0.0, "Coat Weight": 0.0,
             "Subsurface Weight": 0.25, "Subsurface Radius": (1, 1, 1), "Subsurface Scale": 0.15}.items():
    pb.inputs[k].default_value = v
render("difuso.png")
# Passe especular: preto com verniz polido (só os reflexos)
for k, v in {"Base Color": (0, 0, 0, 1), "Roughness": 0.05, "Specular IOR Level": 0.5, "Coat Weight": 1.0,
             "Coat Roughness": 0.02, "Subsurface Weight": 0.0}.items():
    pb.inputs[k].default_value = v
render("especular.png")
print("PRONTO")
