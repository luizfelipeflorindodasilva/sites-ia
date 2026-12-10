import bpy, numpy as np
D=r"D:\sites-ia\03-tenis\blender\real"+"\\"
for N,nome in [(2048,'m2k'),(4096,'m4k')]:
    M=np.zeros((N,N),np.uint8)
    for k in ['xp','xn','yp','yn','zp','zn']:
        uv=bpy.data.images.load(D+f'uv_{k}.exr'); W,H=uv.size
        a=np.array(uv.pixels[:],np.float32).reshape(H,W,4)[::-1]  # top-down
        pm=bpy.data.images.load(D+f'pm_{k}.png'); p=np.array(pm.pixels[:],np.float32).reshape(H,W,4)[::-1][...,0]
        sel=(p>0.5)&(a[...,3]>0.5)
        u=a[...,0][sel]; v=a[...,1][sel]
        x=np.clip((u*N).astype(int),0,N-1); y=np.clip(((1-v)*N).astype(int),0,N-1)
        M[y,x]=255
        print(k,sel.sum())
    np.save(D+nome+'.npy',M)
