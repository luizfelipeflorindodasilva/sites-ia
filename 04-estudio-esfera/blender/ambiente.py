# Gera ambiente.png: o mundo "studio.exr" da cena do Cycles, pré-desfocado em 5 níveis de aspereza,
# num atlas RGBM (cor / (M * 32) no RGB, M no alfa). Nível 0 = 512x256 em cima; níveis 1-4 = 256x128 em grade 2x2 embaixo.
# Uso: blender -b -P ambiente.py
import bpy, numpy as np, os
AQUI = os.path.dirname(os.path.abspath(__file__))
exr = os.path.join(os.path.dirname(bpy.app.binary_path), "5.2", "datafiles", "studiolights", "world", "studio.exr")
im = bpy.data.images.load(exr)
w, h = im.size
px = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1, :, :3]   # linha 0 = topo
FORCA = 0.55   # Background Strength da cena

def reduz(a, W, H):
    hh, ww, _ = a.shape
    while ww >= W * 2 and hh >= H * 2:
        a = (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4
        hh, ww, _ = a.shape
    ys = (np.arange(H) + .5) * hh / H - .5; xs = (np.arange(W) + .5) * ww / W - .5
    y0 = np.clip(np.floor(ys).astype(int), 0, hh - 1); x0 = np.floor(xs).astype(int) % ww
    return a[y0][:, x0]

def dirs(W, H):
    th = (np.arange(H) + .5) / H * np.pi          # 0 = topo (+Z)
    ph = (np.arange(W) + .5) / W * 2 * np.pi
    T, P = np.meshgrid(th, ph, indexing="ij")
    d = np.stack([np.sin(T) * np.cos(P), np.sin(T) * np.sin(P), np.cos(T)], -1)
    return d.reshape(-1, 3).astype(np.float32), (np.sin(T).reshape(-1)).astype(np.float32)

def desfoca(src, W, H, sigma, SW, SH):
    s = reduz(src, SW, SH).reshape(-1, 3)
    ds, area = dirs(SW, SH)
    do, _ = dirs(W, H)
    out = np.zeros((W * H, 3), np.float32)
    for i in range(0, len(do), 2048):
        k = np.exp((do[i:i + 2048] @ ds.T - 1) / (sigma * sigma)) * area
        out[i:i + 2048] = (k @ s) / k.sum(1, keepdims=True)
    return out.reshape(H, W, 3)

niveis = [reduz(px, 512, 256)]
for sigma, (SW, SH) in [(0.07, (256, 128)), (0.16, (128, 64)), (0.32, (96, 48)), (0.65, (64, 32))]:
    niveis.append(desfoca(px, 256, 128, sigma, SW, SH))
atlas = np.zeros((512, 512, 3), np.float32)
atlas[:256] = niveis[0]
for k in range(4):
    y, x = 256 + (k // 2) * 128, (k % 2) * 256
    atlas[y:y + 128, x:x + 256] = niveis[k + 1]
atlas *= FORCA
M = np.clip(atlas.max(-1, keepdims=True) / 32, 1 / 255, 1)
M = np.ceil(M * 255) / 255
rgbm = np.concatenate([np.clip(atlas / (M * 32), 0, 1), M], -1)
sai = bpy.data.images.new("amb", 512, 512, alpha=True)
sai.alpha_mode = "STRAIGHT"
sai.colorspace_settings.name = "Non-Color"
sai.pixels = rgbm[::-1].reshape(-1).tolist()
sai.filepath_raw = os.path.join(AQUI, "..", "ambiente.png"); sai.file_format = "PNG"; sai.save()
print("max", float(atlas.max()), "media", float(atlas.mean()))
