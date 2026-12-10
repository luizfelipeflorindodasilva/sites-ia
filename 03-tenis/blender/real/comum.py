import bpy, mathutils
def carrega(src=r"D:\sites-ia\03-tenis\fonte\am90.glb"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    ms=[o for o in bpy.data.objects if o.type=='MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active=ms[0]
    if len(ms)>1: bpy.ops.object.join()
    ob=bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    return ob
def caixa(ob):
    bb=[ob.matrix_world@mathutils.Vector(c) for c in ob.bound_box]
    mn=mathutils.Vector([min(v[i] for v in bb) for i in range(3)]); mx=mathutils.Vector([max(v[i] for v in bb) for i in range(3)])
    return mn,mx
DIRS={'xp':(1,0,0),'xn':(-1,0,0),'yp':(0,1,0),'yn':(0,-1,0),'zp':(0,0,1),'zn':(0,0,-1)}
def camera(sc,c,L,d,W=1800,H=1200):
    cam=sc.camera
    if cam is None:
        cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam
    cam.data.type='ORTHO'; cam.data.ortho_scale=L*1.1
    d=mathutils.Vector(d); cam.location=c+d*L*2
    cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
    sc.render.resolution_x=W; sc.render.resolution_y=H
