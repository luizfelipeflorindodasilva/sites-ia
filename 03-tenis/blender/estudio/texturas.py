# gera a textura de cor de cada cor da paleta (mesma regra de recolor do site, em espaço linear)
import numpy as np, json, sys
from PIL import Image
R = r"D:\sites-ia\03-tenis\blender\real" + "\\"; E = r"D:\sites-ia\03-tenis\blender\estudio" + "\\"
GANHO = float(sys.argv[1]) if len(sys.argv) > 1 else 1.5
def lin(s): return np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4)
def srgb(l): l = np.clip(l, 0, 1); return np.where(l <= 0.0031308, l * 12.92, 1.055 * l ** (1 / 2.4) - 0.055)
def hexlin(h): return lin(np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]))
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
t = lin(np.asarray(Image.open(R + 'cor2.png').convert('RGB'), np.float32) / 255) * np.array([1.12, 1.03, 0.86])
l = t @ np.array([0.2126, 0.7152, 0.0722]); mx = t.max(2); mn = t.min(2); sat = (mx - mn) / np.maximum(mx, 1e-4)
branco = np.maximum(ss(.16, .34, l) * (1 - ss(.35, .65, sat)), ss(.11, .24, l) * ss(0.0, .04, t[..., 2] - t[..., 0])); plast = ss(.08, .2, t[..., 2] - t[..., 0]) * (1 - ss(.06, .16, l))
rough = np.clip((0.84 * (1 - branco) + 0.55 * branco) * (1 - plast) + 0.15 * plast, 0, 1)
Image.fromarray((rough * 255).astype(np.uint8)).save(E + 'tex/rough.png')
Image.fromarray((branco * 255).astype(np.uint8)).save(E + 'tex/branco.png')
for c in json.load(open(E + 'paleta.json', encoding='utf-8')):
    base = t.copy()
    if c['tinta']:
        f = ((1 - branco) * (1 - plast))[..., None]
        base = base * (1 - f) + hexlin(c['tinta']) * (l / 0.045)[..., None] * f
    if c['sola'] and c['forcaSola']:
        f = (c['forcaSola'] * branco)[..., None]
        base = base * (1 - f) + hexlin(c['sola']) * (l / 0.55)[..., None] * f
    base = np.clip(base * GANHO, 0, 0.9)
    Image.fromarray((srgb(base) * 255 + .5).astype(np.uint8)).save(E + f"tex/cor_{c['id']}.png")
    print(c['id'], 'ok')
