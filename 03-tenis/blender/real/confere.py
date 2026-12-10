import bpy, sys
sys.path.insert(0, r"D:\sites-ia\03-tenis\blender\real")
from comum import *
D=r"D:\sites-ia\03-tenis\blender\real"+"\\"
bpy.ops.wm.open_mainfile(filepath=D+'alto.blend'); ob=[o for o in bpy.data.objects if o.type=='MESH'][0]; mn,mx=caixa(ob); c=(mn+mx)/2; L=max(mx-mn)
nt=ob.data.materials[0].node_tree
for n in nt.nodes:
    if n.type=='TEX_IMAGE':
        nm=n.image.name
        if nm=='Image_0': n.image=bpy.data.images.load(D+'cor.png')
        if nm=='Image_2': n.image=bpy.data.images.load(D+'normal.png'); n.image.colorspace_settings.name='Non-Color'
bs=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]
for l in list(nt.links):
    if l.to_node==bs and l.to_socket.name in ('Roughness','Specular Tint'): nt.links.remove(l)
bs.inputs['Roughness'].default_value=0.65
sc=bpy.context.scene; sc.render.engine='BLENDER_EEVEE'


sc.view_settings.view_transform='AgX'
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=0.6
L1=bpy.data.objects.new('l',bpy.data.lights.new('l','SUN')); L1.data.energy=4; sc.collection.objects.link(L1)
sc.camera=None
for k in sys.argv[sys.argv.index('--')+1:]:
    d=DIRS[k]; camera(sc,c,L,d,1200,800)
    L1.rotation_euler=(-(mathutils.Vector(d)+mathutils.Vector((0.3,0.2,1.0)))).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=D+f'c_{k}.png'; bpy.ops.render.render(write_still=True)
