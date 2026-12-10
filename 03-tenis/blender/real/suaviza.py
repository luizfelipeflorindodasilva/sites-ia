import bpy, sys, numpy as np
sys.path.insert(0, r"D:\sites-ia\03-tenis\blender\real")
from comum import *
D=r"D:\sites-ia\03-tenis\blender\real"+"\\"
def suaviza(ob, iters=40):
    M=np.load(D+'m4ks.npy')
    me=ob.data; N=M.shape[0]
    uv=np.zeros(len(me.loops)*2,np.float32); me.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2)
    lv=np.zeros(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',lv)
    x=np.clip((uv[:,0]*N).astype(int),0,N-1); y=np.clip(((1-uv[:,1])*N).astype(int),0,N-1)
    w=np.zeros(len(me.vertices),np.float32); np.maximum.at(w,lv,M[y,x])
    g=ob.vertex_groups.new(name='logo')
    for i in np.nonzero(w>0.01)[0]: g.add([int(i)],float(min(1,w[i])),'REPLACE')
    md=ob.modifiers.new('s','SMOOTH'); md.vertex_group='logo'; md.factor=1.0; md.iterations=iters
    bpy.context.view_layer.objects.active=ob; bpy.ops.object.modifier_apply(modifier='s')
    print('vertices suavizados',(w>0.01).sum())
if __name__=='__main__':
    ob=carrega()
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0005); bpy.ops.object.mode_set(mode='OBJECT')
    print('verts apos merge',len(ob.data.vertices))
    suaviza(ob)
    bpy.ops.wm.save_as_mainfile(filepath=D+'alto.blend')
