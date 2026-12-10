import sys
from PIL import Image,ImageDraw,ImageEnhance
def z(k,box,name,step=20,s=2,br=1.9):
  im=Image.open(f'b_{k}.png').convert('RGB'); im=ImageEnhance.Brightness(im).enhance(br)
  im=im.crop(box); im=im.resize((int(im.width*s),int(im.height*s))); d=ImageDraw.Draw(im)
  x0,y0=box[0],box[1]
  for x in range((x0//step+1)*step,box[2],step):
    d.line([(int((x-x0)*s),0),(int((x-x0)*s),im.height)],fill=(255,0,0) if x%100==0 else (90,0,0))
    if x%100==0: d.text((int((x-x0)*s)+2,2),str(x),fill=(255,255,0))
  for y in range((y0//step+1)*step,box[3],step):
    d.line([(0,int((y-y0)*s)),(im.width,int((y-y0)*s))],fill=(255,0,0) if y%100==0 else (90,0,0))
    if y%100==0: d.text((2,(y-y0)*s+2),str(y),fill=(255,255,0))
  im.save(name,quality=88)
a=sys.argv; z(a[1],tuple(map(int,a[2].split(','))),a[3],s=float(a[4]) if len(a)>4 else 2)
