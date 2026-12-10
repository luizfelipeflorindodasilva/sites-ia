import numpy as np
from scipy import ndimage as nd
from PIL import Image
for nome,N in [('m2k',2048),('m4k',4096)]:
    M=np.load(nome+'.npy')>0
    r=N//512
    M=nd.binary_closing(M,iterations=2*r); M=nd.binary_fill_holes(M); M=nd.binary_dilation(M,iterations=2*r)
    np.save(nome+'f.npy',M)
a=np.asarray(Image.open('tex_Image_0.png').convert('RGB')).copy()
M=np.load('m2kf.npy'); a[M]=(a[M]*0.4+np.array([255,0,0])*0.6).astype('uint8')
Image.fromarray(a).resize((1024,1024)).save('mask_tex.jpg',quality=85)
