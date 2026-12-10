# converte os PNG do Cycles em WebP para o site (com alfa onde o fundo é a página)
import sys, os, glob, json, numpy as np
from PIL import Image, ImageEnhance
E = r"D:\sites-ia\03-tenis\blender\estudio" + "\\"; S = r"D:\sites-ia\03-tenis\r" + "\\"
def salva(im, caminho, q=80):
    os.makedirs(os.path.dirname(caminho), exist_ok=True); im.save(caminho, 'WEBP', quality=q, method=4)
def fundo(w, h, c0, c1, cy=.58):
    y, x = np.mgrid[0:h, 0:w]; r = np.sqrt(((x - w / 2) / (w * .7)) ** 2 + ((y - h * cy) / (h * .8)) ** 2); t = np.clip(r, 0, 1)[..., None] ** 1.4
    a = np.array(c0, np.float32); b = np.array(c1, np.float32)
    return Image.fromarray((a * (1 - t) + b * t).astype(np.uint8), 'RGB').convert('RGBA')
def f_filme(f):
    im = Image.open(f); n = os.path.basename(f)[:-4]
    salva(im, S + f'filme/{n}.webp', 78); salva(im.resize((960, 540), Image.LANCZOS), S + f'filme-m/{n}.webp', 76)
def f_giro(f):
    c = os.path.basename(os.path.dirname(f)); salva(Image.open(f), S + f'giro/{c}/{os.path.basename(f)[:-4]}.webp', 80)
if __name__ == '__main__':
    from multiprocessing import Pool
    o = sys.argv[1:] or ['filme', 'giro', 'macro', 'barro']
    if 'filme' in o:
        with Pool(12) as P: P.map(f_filme, sorted(glob.glob(E + 'out/filme/f*.png')))
    if 'giro' in o:
        with Pool(12) as P: P.map(f_giro, sorted(glob.glob(E + 'out/giro/*/g*.png')))
    if 'macro' in o:
        for f in [g for g in glob.glob(E + 'out/macro/*.png') if not os.path.basename(g).startswith('t_')]:
            im = Image.open(f); bg = fundo(*im.size, (214, 207, 196), (122, 115, 104)); bg.alpha_composite(im)
            salva(ImageEnhance.Contrast(ImageEnhance.Brightness(bg.convert('RGB')).enhance(1.18)).enhance(1.06), S + f'macro/{os.path.basename(f)[:-4]}.webp', 84)
    if 'barro' in o:
        for f in glob.glob(E + 'out/barro/*.png'):
            im = Image.open(f); bg = Image.new('RGBA', im.size, (227, 221, 210, 255)); bg.alpha_composite(im)
            salva(bg.convert('RGB'), S + f'barro/{os.path.basename(f)[:-4]}.webp', 84)
    tot = sum(os.path.getsize(p) for p in glob.glob(S + '**/*.webp', recursive=True))
    print('pronto', o, round(tot / 1e6, 1), 'MB')
