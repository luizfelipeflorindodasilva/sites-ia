# limpa de novo a lateral xp: separa couro, camurça e janela do "AIR MAX", e preenche cada um só com o próprio material
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
D = r"D:\sites-ia\03-tenis\blender\real" + "\\"
C = np.asarray(Image.open(D + 'cor.png').convert('RGB'), np.float32); N = C.shape[0]
a = np.load(D + 'uvv_xp.npy'); ok = a[..., 3] > 0.5
tx = np.clip((a[..., 0] * N).astype(int), 0, N - 1); ty = np.clip(((1 - a[..., 1]) * N).astype(int), 0, N - 1)
V = C[ty, tx] * ok[..., None]
H, W = ok.shape; Y, X = np.mgrid[0:H, 0:W]
def poli(pts):
    m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).polygon(pts, fill=255); return np.asarray(m) > 0
P1 = [(926,503),(925,520),(928,545),(945,568),(975,578),(1040,576),(1100,565),(1150,552),(1150,600),(1100,614),(1000,643),(880,677),(855,655),(842,615),(848,580),(870,545),(900,515),(915,505)]
P2 = [(1148,614),(1352,608),(1354,670),(1148,674)]
Md = (nd.binary_dilation(poli(P1), iterations=12) | nd.binary_dilation(poli(P2), iterations=3)) & ok
linha = 672 - (X - 900) * 0.31                           # borda de cima da camurça
janela = poli([(1100,612),(1250,600),(1372,618),(1385,645),(1350,662),(1200,700),(1140,700),(1098,672)])
couroZ = (Y < linha - 2) & ~janela
camZ = (Y >= linha - 2) & ~janela
def preenche(V, alvo, fonte):
    # convolução normalizada com raio crescente: só usa pixels válidos do mesmo material
    out = V.copy(); falta = alvo.copy(); w = fonte.astype(np.float32)
    for s in (3, 6, 12, 24, 48):
        num = np.stack([nd.gaussian_filter(V[..., i] * w, s) for i in range(3)], 2); den = nd.gaussian_filter(w, s)
        pode = falta & (den > 0.02)
        out[pode] = num[pode] / den[pode][:, None]; falta &= ~pode
    return out
fc = ~Md & ok & (Y < linha - 18) & (Y > 440) & (X > 800) & (X < 1200) & ~((X > 1040) & (Y < 556)) & ~janela
fs = ~Md & ok & (Y > linha + 8) & ~nd.binary_dilation(janela, iterations=6)
fj = janela & ~Md & ok
baixo = V.copy()
for alvo, fonte in ((Md & couroZ, fc), (Md & camZ, fs), (Md & janela, fj)):
    baixo = np.where(alvo[..., None], preenche(V, alvo, fonte), baixo)
baixo = np.stack([nd.gaussian_filter(baixo[..., i], 2.5) for i in range(3)], 2) * Md[..., None] + V * ~Md[..., None]
hp = lambda Z: Z - np.stack([nd.gaussian_filter(Z[..., i], 4) for i in range(3)], 2)
# grão do couro: retalho limpo repetido em espelho
ret = hp(V)[445:500, 905:1035]; rh, rw = ret.shape[:2]
ti = np.tile(np.concatenate([np.concatenate([ret, ret[:, ::-1]], 1), np.concatenate([ret[::-1], ret[::-1, ::-1]], 1)], 0), (H // (2 * rh) + 1, W // (2 * rw) + 1, 1))[:H, :W]
grao = np.zeros_like(V)
grao[Md & couroZ] = ti[Md & couroZ] * 0.9
sh = np.roll(hp(V), -70, 0)                                 # camurça: detalhe de 70 px abaixo
grao[Md & camZ] = sh[Md & camZ]
grao[Md & janela] = 0
# janela: repete as nervuras de baixo da placa para cima (período de 28 px)
jm = Md & janela; yy, xx = np.nonzero(jm)
for k in range(1, 5):
    sy = yy + 28 * k; v = (sy < H) & ok[np.clip(sy, 0, H - 1), xx] & ~Md[np.clip(sy, 0, H - 1), xx] & janela[np.clip(sy, 0, H - 1), xx]
    baixo[yy[v], xx[v]] = V[sy[v], xx[v]]; jm[yy[v], xx[v]] = False; yy, xx = yy[~v], xx[~v]
nova = baixo + grao
al = nd.gaussian_filter(Md.astype(np.float32), 3) * ok
R = V * (1 - al[..., None]) + nova * al[..., None]
Image.fromarray(np.clip(np.concatenate([V[420:760, 700:1420], R[420:760, 700:1420]], 0), 0, 255).astype(np.uint8)).save(D + 'clona_prev.jpg')
sel = al > 0.02
acc = np.zeros((N, N, 3)); cnt = np.zeros((N, N))
np.add.at(acc, (ty[sel], tx[sel]), R[sel]); np.add.at(cnt, (ty[sel], tx[sel]), 1)
tex = C.copy(); h = cnt > 0; tex[h] = acc[h] / cnt[h][:, None]
Image.fromarray(np.clip(tex + .5, 0, 255).astype(np.uint8)).save(D + 'cor2.png'); print('texels', h.sum())
