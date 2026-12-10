import bpy, math, sys, mathutils
argv=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
src=argv[0] if argv else r"D:\sites-ia\03-tenis\fonte\am90.glb"
out=argv[1] if len(argv)>1 else r"D:\sites-ia\03-tenis\blender\real\v"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ms=[o for o in bpy.data.objects if o.type=='MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in ms: o.select_set(True)
bpy.context.view_layer.objects.active=ms[0]
if len(ms)>1: bpy.ops.object.join()
ob=bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bb=[ob.matrix_world@mathutils.Vector(c) for c in ob.bound_box]
mn=mathutils.Vector([min(v[i] for v in bb) for i in range(3)]); mx=mathutils.Vector([max(v[i] for v in bb) for i in range(3)])
print("BB",tuple(round(x,2) for x in mn),tuple(round(x,2) for x in mx))
c=(mn+mx)/2; L=max(mx-mn)
# emission material to show raw texture
m=ob.data.materials[0]; nt=m.node_tree
img=[n for n in nt.nodes if n.type=='TEX_IMAGE' and n.image.name=='Image_0'][0]
em=nt.nodes.new('ShaderNodeEmission'); nt.links.new(img.outputs['Color'],em.inputs['Color'])
outn=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0]; nt.links.new(em.outputs[0],outn.inputs['Surface'])
sc=bpy.context.scene; sc.render.engine='BLENDER_EEVEE'; sc.render.resolution_x=1200; sc.render.resolution_y=800
sc.view_settings.view_transform='Standard'
w=bpy.data.worlds.new('w'); sc.world=w
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam
cam.data.type='ORTHO'; cam.data.ortho_scale=L*1.1
dirs={'x+':(1,0,0),'x-':(-1,0,0),'y+':(0,1,0),'y-':(0,-1,0),'z+':(0,0,1),'z-':(0,0,-1)}
for k,d in dirs.items():
    d=mathutils.Vector(d); cam.location=c+d*L*2
    up=mathutils.Vector((0,0,1)) if abs(d.z)<0.5 else mathutils.Vector((0,1,0))
    cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler() if abs(d.z)<0.5 else (-d).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=out+k+'.png'; bpy.ops.render.render(write_still=True)
