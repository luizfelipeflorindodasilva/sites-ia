import bpy, sys
sys.path.insert(0, r"D:\sites-ia\03-tenis\blender\real")
from comum import *
ob=carrega(); mn,mx=caixa(ob); c=(mn+mx)/2; L=max(mx-mn)
sc=bpy.context.scene; sc.render.engine='BLENDER_EEVEE'
sc.view_settings.view_transform='Standard'; sc.world=bpy.data.worlds.new('w')
m=ob.data.materials[0]; nt=m.node_tree; outn=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0]
img=[n for n in nt.nodes if n.type=='TEX_IMAGE' and n.image.name=='Image_0'][0]
em=nt.nodes.new('ShaderNodeEmission'); nt.links.new(img.outputs['Color'],em.inputs['Color'])
uv=nt.nodes.new('ShaderNodeUVMap'); emu=nt.nodes.new('ShaderNodeEmission'); nt.links.new(uv.outputs[0],emu.inputs['Color'])
sc.render.filter_size=0.0
try: sc.eevee.taa_render_samples=1
except: pass
for k,d in DIRS.items():
    camera(sc,c,L,d)
    nt.links.new(em.outputs[0],outn.inputs['Surface'])
    sc.render.image_settings.file_format='PNG'; sc.render.filepath=fr"D:\sites-ia\03-tenis\blender\real\b_{k}.png"; bpy.ops.render.render(write_still=True)
    nt.links.new(emu.outputs[0],outn.inputs['Surface'])
    sc.view_settings.view_transform='Standard'
    sc.render.image_settings.file_format='OPEN_EXR'; sc.render.image_settings.color_depth='32'
    sc.render.filepath=fr"D:\sites-ia\03-tenis\blender\real\uv_{k}.exr"; bpy.ops.render.render(write_still=True)
