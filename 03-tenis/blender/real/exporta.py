import bpy, sys, numpy as np, json, mathutils
D=r"D:\sites-ia\03-tenis\blender\real"+"\\"; S=r"D:\sites-ia\03-tenis"+"\\"
ratio=float(sys.argv[sys.argv.index('--')+1])
bpy.ops.wm.open_mainfile(filepath=D+'alto.blend')
ob=[o for o in bpy.data.objects if o.type=='MESH'][0]
bpy.context.view_layer.objects.active=ob
md=ob.modifiers.new('d','DECIMATE'); md.ratio=ratio; md.use_collapse_triangulate=True
bpy.ops.object.modifier_apply(modifier='d')
me=ob.data; me.calc_loop_triangles()
# orientation: original length along Y (-26..21), up Z. site: x=length (toe +x?), y up, z width
V=np.zeros(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',V); V=V.reshape(-1,3)
MW=np.array(ob.matrix_world); V=V@MW[:3,:3].T+MW[:3,3]; RN=np.array(ob.matrix_world.to_3x3().inverted().transposed())
mn=V.min(0); mx=V.max(0); c=(mn+mx)/2; L=(mx-mn)[1]
T=len(me.loop_triangles)
lt=np.zeros(T*3,np.int32); me.loop_triangles.foreach_get('loops',lt)
lv=np.zeros(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',lv)
uv=np.zeros(len(me.loops)*2,np.float32); me.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2)
# smooth vertex normals
vn=np.zeros(len(me.vertices)*3,np.float32); me.vertices.foreach_get('normal',vn); vn=vn.reshape(-1,3)@RN.T; vn/=np.linalg.norm(vn,axis=1,keepdims=True)+1e-9
key=np.stack([lv, np.round(uv[:,0]*65535).astype(np.int64), np.round(uv[:,1]*65535).astype(np.int64)],1)
uk,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel()
first=np.zeros(len(uk),np.int64); first[inv[::-1]]=np.arange(len(inv))[::-1]
base=np.array([c[0],c[1],mn[2]]); vi=lv[first]; P=(V[vi]-base)/L   # comprimento 1, sola em z=0
# map axes: site x = -Y? keep: x = Y(length), y = Z(up), z = X
P2=np.stack([-P[:,1],P[:,0],P[:,2]],1); N2=np.stack([-vn[vi,1],vn[vi,0],vn[vi,2]],1)   # x = bico (+), y = largura, z = cima
UV=uv[first]
idx=inv[lt].astype(np.uint32)
nv=len(uk)
dt=np.dtype([('p','<i2',3),('n','i1',3),('pad','u1'),('uv','<u2',2),('x','u1',2)])
a=np.zeros(nv,dt)
a['p']=np.round(P2*30000).astype(np.int16)
a['n']=np.round(np.clip(N2,-1,1)*127).astype(np.int8)
a['uv']=np.round(np.clip(UV,0,1)*65535).astype(np.uint16)
assert dt.itemsize==16
open(S+'tenis.bin','wb').write(a.tobytes()+idx.tobytes())
meta={'vertices':int(nv),'indices':int(len(idx)),'escala':1/30000,'min':(P2.min(0)).round(4).tolist(),'max':(P2.max(0)).round(4).tolist()}
json.dump(meta,open(S+'tenis.json','w'))
print('EXPORT',meta, 'bytes',a.nbytes+idx.nbytes)
