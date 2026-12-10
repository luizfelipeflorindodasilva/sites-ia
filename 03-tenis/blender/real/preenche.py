import numpy as np, sys
from scipy import ndimage as nd
from PIL import Image
rng=np.random.default_rng(7)
def pushpull(img,known):
    # img HxWxC float, known HxW bool -> filled
    if min(known.shape)<=2: 
        m=img[known].mean(0) if known.any() else np.zeros(img.shape[-1]); out=img.copy(); out[~known]=m; return out
    H,W=known.shape; h,w=(H+1)//2,(W+1)//2
    kp=np.zeros((h*2,w*2)); kp[:H,:W]=known
    ip=np.zeros((h*2,w*2,img.shape[2])); ip[:H,:W]=img*known[...,None]
    ks=kp.reshape(h,2,w,2).sum((1,3)); is_=ip.reshape(h,2,w,2,-1).sum((1,3))
    k2=ks>0; i2=np.where(k2[...,None],is_/np.maximum(ks,1)[...,None],0)
    c=pushpull(i2,k2)
    up=np.repeat(np.repeat(c,2,0),2,1)[:H,:W]
    up=nd.uniform_filter(up,size=(3,3,1))
    out=np.where(known[...,None],img,up); return out
def preenche(path_in,path_out,M,grao=True,normal=False):
    im=Image.open(path_in); modo=im.mode; a=np.asarray(im.convert('RGB')).astype(np.float32)
    if M.shape!=a.shape[:2]: M=np.asarray(Image.fromarray(M.astype(np.uint8)*255).resize(a.shape[1::-1],Image.NEAREST))>0
    f=pushpull(a,~M)
    if grao:
        s=a.shape[0]/2048
        lo=nd.gaussian_filter(a,(3*s,3*s,0)); hf=a-lo
        lab,n=nd.label(M)
        ring=nd.binary_dilation(M,iterations=int(12*s))&~M
        lr,_=nd.label(nd.binary_dilation(M,iterations=int(12*s)))
        for i in range(1,n+1):
            comp=lab==i
            sel=ring&(lr==lr[comp][0])
            sd=hf[sel].std(0) if sel.sum()>20 else np.array([4,4,4])
            nz=nd.gaussian_filter(rng.standard_normal(a.shape[:2]),0.8*s)
            nz/=nz.std()+1e-6
            ys,xs=np.where(comp)
            lum=nz[ys,xs][:,None]*sd.mean()*np.array([1,1,1]) if not normal else nz[ys,xs][:,None]*sd
            f[ys,xs]+=lum
    if normal:
        v=f/127.5-1; v/=np.linalg.norm(v,axis=-1,keepdims=True)+1e-6; f=(v+1)*127.5
    # feather
    soft=nd.gaussian_filter(M.astype(np.float32),2*a.shape[0]/2048)
    soft=np.maximum(soft,M)[...,None]
    o=a*(1-soft)+f*soft
    Image.fromarray(np.clip(o,0,255).astype(np.uint8)).save(path_out)
M2=np.load('m2kf.npy'); M4=np.load('m4kf.npy')
preenche('tex_Image_0.png','cor.png',M2)
preenche('tex_Image_2.png','normal.png',M4,grao=True,normal=True)
preenche('tex_Image_3.png','ao.png',M4,grao=False)
print('ok')
