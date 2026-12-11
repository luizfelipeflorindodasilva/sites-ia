# sombra de contato real do tênis (Cycles), vista de cima, nas coordenadas do site (x = bico, y = largura, z = cima, comprimento 1)
# saída: sombra.png (alfa = quanto escurece o chão), cobre x em [-0.8, 0.8] e y em [-0.4, 0.4]
import bpy, math, mathutils, numpy as np
D = r"D:\sites-ia\03-tenis\blender\real" + "\\"; S = r"D:\sites-ia\03-tenis" + "\\"
bpy.ops.wm.open_mainfile(filepath=D + 'alto.blend')
sc = bpy.context.scene
ob = [o for o in bpy.data.objects if o.type == 'MESH'][0]
for o in list(bpy.data.objects):
    if o is not ob: bpy.data.objects.remove(o, do_unlink=True)
# mesma normalização do exporta.py
V = np.array([ob.matrix_world @ v.co for v in ob.data.vertices])
mn, mx = V.min(0), V.max(0); c = (mn + mx) / 2; L = (mx - mn)[1]
base = mathutils.Vector((c[0], c[1], mn[2]))
ob.matrix_world = mathutils.Matrix.Rotation(math.pi / 2, 4, 'Z') @ mathutils.Matrix.Scale(1 / L, 4) @ mathutils.Matrix.Translation(-base) @ ob.matrix_world
ob.visible_camera = False                       # só projeta sombra
# chão que captura a sombra
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0)); pl = bpy.context.active_object
pl.scale = (1.6, 0.8, 1); pl.is_shadow_catcher = True
# luz: caixa de luz grande em cima (sombra suave) + céu uniforme (oclusão no contato)
bpy.ops.object.light_add(type='AREA', location=(0.08, 0.1, 1.3)); lz = bpy.context.active_object
lz.data.shape = 'RECTANGLE'; lz.data.size = 1.1; lz.data.size_y = 0.7; lz.data.energy = 60
w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0.6; sc.world = w
bpy.ops.object.camera_add(location=(0, 0, 3)); cam = bpy.context.active_object
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.6; sc.camera = cam
sc.render.engine = 'CYCLES'; sc.cycles.device = 'GPU'
prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'CUDA'; prefs.get_devices()
for d in prefs.devices: d.use = d.type == 'CUDA'
sc.cycles.samples = 512; sc.cycles.use_denoising = True
sc.render.film_transparent = True; sc.render.resolution_x = 1024; sc.render.resolution_y = 512
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = S + 'sombra_bruta.png'
bpy.ops.render.render(write_still=True)
print('SOMBRA ok', L)
