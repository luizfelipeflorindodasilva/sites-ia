# Geometria do tênis, toda paramétrica (só numpy). Usada pelo Blender (cena.py) e exportada para o site.
# Eixos: X = comprimento (calcanhar -0.5, bico +0.5), Y = largura (lado de fora em -Y, virado para a câmera), Z = para cima.
# Escala: 1 unidade = 29 cm (um tênis 41).
import numpy as np
PI = np.pi

def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---------- pegada e alturas ----------
def largura(x):     # meia-largura da pegada
    e = np.clip(1 - (x / 0.5) ** 2, 0, 1)
    return (0.150 + 0.042 * ss(-0.35, 0.20, x) - 0.05 * ss(0.26, 0.5, x)) * e ** 0.46
def centro(x): return 0.022 * ss(0.05, 0.5, x) - 0.006 * ss(-0.1, -0.5, x)        # dedão para dentro (+Y)
def arco(x): return 1 - 0.10 * np.exp(-((x + 0.02) / 0.14) ** 2)                    # lado de dentro afina no meio do pé
def chao(x): return 0.06 * np.clip((x - 0.12) / 0.38, 0, 1) ** 2 + 0.02 * np.clip((-x - 0.36) / 0.14, 0, 1) ** 2
ALT_BORRACHA = 0.016
def topo_meia(x): return chao(x) + 0.068 + 0.058 * ss(0.28, -0.30, x)
def ztopo(x): return 0.20 + 0.18 * ss(0.30, -0.10, x) + 0.018 * ss(-0.30, -0.42, x)   # linha do alto do cabedal

# abertura do pé (gola + garganta dos cadarços), vista de cima
XO, AO_ = -0.155, 0.265
def meia_garganta(x): return 0.052 + 0.034 * ss(0.11, -0.2, x)
def campo_furo(x, y):   # > 0 fora da abertura (distância aproximada)
    q = ((x - XO) / AO_) ** 2 + ((y - centro(x)) / meia_garganta(x)) ** 2
    return (np.sqrt(q) - 1) * meia_garganta(x)

def laco(K):
    s = np.linspace(0, 1, K); x = -0.5 * np.cos(PI * s); w = largura(x); c = centro(x)
    lat = np.stack([x, c - w], 1); med = np.stack([x, c + w * arco(x)], 1)
    return np.concatenate([lat, med[-2:0:-1]], 0)
def normais2(L):
    t = np.roll(L, -1, 0) - np.roll(L, 1, 0); n = np.stack([t[:, 1], -t[:, 0]], 1)
    return n / np.linalg.norm(n, axis=1, keepdims=True)

# ---------- utilidades de malha ----------
def grade(I, J, fi=False, fj=False):
    idx = np.arange(I * J).reshape(I, J)
    i0 = np.arange(I if fi else I - 1); j0 = np.arange(J if fj else J - 1)
    i1 = (i0 + 1) % I; j1 = (j0 + 1) % J
    A = idx[np.ix_(i0, j0)]; B = idx[np.ix_(i1, j0)]; C = idx[np.ix_(i1, j1)]; D = idx[np.ix_(i0, j1)]
    return np.concatenate([np.stack([A, B, C], -1).reshape(-1, 3), np.stack([A, C, D], -1).reshape(-1, 3)])
def orienta(P, tri, R):
    a, b, c = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]
    fn = np.cross(b - a, c - a); r = R[tri].mean(1)
    f = (fn * r).sum(1) < 0
    tri[f] = tri[f][:, [0, 2, 1]]
    return tri
def normais(P, tri):
    key = np.round(P * 2e4).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    a, b, c = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]
    fn = np.cross(b - a, c - a)
    acc = np.zeros((inv.max() + 1, 3))
    for k in range(3): np.add.at(acc, inv[tri[:, k]], fn)
    N = acc[inv]
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
def superficie(P, tri, R, mat, parte, masc=None):
    P = P.reshape(-1, 3); R = R.reshape(-1, 3)
    tri = orienta(P, tri.copy(), R)
    n = len(P)
    return dict(P=P, N=normais(P, tri), tri=tri, mat=np.full(n, mat, float) if np.isscalar(mat) else mat.reshape(-1).astype(float),
                parte=np.full(n, parte, float), masc=np.ones(n) if masc is None else masc.reshape(-1))

# ---------- solas: parede com cantos arredondados + tampas em escada ----------
def sola(zbot, ztop, fb, ft, rb, rt, bojo, mat_lado, mat_topo, mat_fundo, parte, K=161, nb=7, ns=6, nt=7, ncap=12, labio=None, janela=None):
    L0 = laco(K); n2 = normais2(L0); N = len(L0); x0 = L0[:, 0]
    prof = []   # (fração vertical, dn, dz relativo: 0 embaixo / 1 em cima, desvio de altura)
    for a in np.linspace(-PI / 2, 0, nb): prof.append(('b', fb - rb + rb * np.cos(a), rb + rb * np.sin(a)))
    for s in np.linspace(0, 1, ns + 2)[1:-1]: prof.append(('s', s, 0))
    for a in np.linspace(0, PI / 2, nt): prof.append(('t', ft - rt + rt * np.cos(a), -rt + rt * np.sin(a)))
    zb, zt = zbot(x0), ztop(x0) + (labio(x0) if labio else 0)
    P = np.zeros((N, len(prof), 3)); R = np.zeros_like(P)
    for j, (k, a, b) in enumerate(prof):
        if k == 'b': dn, z = np.full(N, a), zb + b
        elif k == 't': dn, z = np.full(N, a), zt + b
        else: dn = np.full(N, fb + (ft - fb) * a + bojo * np.sin(PI * a)); z = zb + rb + (zt - rt - zb - rb) * a
        P[:, j, :2] = L0 + n2 * dn[:, None]; P[:, j, 2] = z
        R[:, j, :2] = n2; R[:, j, 2] = (-1 if k == 'b' else 1 if k == 't' else 0) * (1 if k != 's' else 0)
    sup = [superficie(P, grade(N, len(prof), fi=True), R, mat_lado, parte, janela(P.reshape(-1, 3)) if janela else None)]
    for anel, zf, sinal, mat in ((0, zbot, -1, mat_fundo), (len(prof) - 1, ztop, 1, mat_topo)):
        A = P[:K, anel, :2]; idx_m = (N - np.arange(K)) % N; B = P[idx_m, anel, :2]
        m = np.linspace(0, 1, ncap + 1)[None, :, None]
        Q = np.zeros((K, ncap + 1, 3)); Q[..., :2] = A[:, None] + (B - A)[:, None] * m; Q[..., 2] = zf(Q[..., 0]) + (prof[anel][2] if anel else 0) * 0
        Rc = np.zeros_like(Q); Rc[..., 2] = sinal
        sup.append(superficie(Q, grade(K, ncap + 1), Rc, mat, parte))
    return sup

# ---------- cabedal (cúpula sobre a pegada) ----------
def cabedal(K=161, M=66):
    L0 = laco(K); L = L0 + normais2(L0) * (-0.002); x = L[:, 0]
    zb = topo_meia(x) - 0.016
    Sx = np.clip(x, -0.40, 0.22); Sy = centro(Sx); zt = ztopo(Sx)
    u = np.linspace(0, 1, M); phi = PI / 2 * (1 - (1 - u) ** 1.35)
    cf = np.cos(phi) ** (2 / 2.15); sf = np.sin(phi) ** (2 / 2.3)
    X = Sx[:, None] + (x - Sx)[:, None] * cf; Y = Sy[:, None] + (L[:, 1] - Sy)[:, None] * cf
    Z = zb[:, None] + (zt - zb)[:, None] * sf
    lado = np.clip(np.abs(Y - centro(X)) / 0.09, 0, 1)
    Z -= 0.045 * np.exp(-((X + 0.22) / 0.10) ** 2) * lado * sf ** 3      # recorte do tornozelo na gola
    P = np.stack([X, Y, Z], -1)
    R = P - np.array([0, 0, 0.12]); R[..., 0] *= 0.4
    furo = campo_furo(X, Y)
    furo = np.where(Z > zb[:, None] + 0.05, furo, 1.0)
    return superficie(P, grade(len(L), M, fi=True), R, 0, 2, furo)

def altura_em(sup, x, y):   # z e normal da cúpula no ponto (x, y) da vista de cima (vértice mais próximo virado para cima)
    P, N = sup['P'], sup['N']; ok = N[:, 2] > 0.25
    Pk, Nk = P[ok], N[ok]
    d = (Pk[None, :, 0] - np.asarray(x)[:, None]) ** 2 + (Pk[None, :, 1] - np.asarray(y)[:, None]) ** 2
    i = d.argmin(1)
    return Pk[i, 2], Nk[i]

# ---------- tubos (gola, língua, cadarço) ----------
def tubo(C, rx, ry, nv=16, fecha=False, ref=(0, 0, 1), arqueia=0.0, mat=0, parte=0):
    C = np.asarray(C, float); n = len(C)
    T = np.gradient(C, axis=0) if not fecha else (np.roll(C, -1, 0) - np.roll(C, 1, 0))
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    lado = np.cross(np.array(ref, float)[None], T); lado /= np.linalg.norm(lado, axis=1, keepdims=True) + 1e-12
    cima = np.cross(T, lado)
    v = np.linspace(0, 2 * PI, nv, endpoint=False)
    rx = np.broadcast_to(np.asarray(rx, float), (n,)); ry = np.broadcast_to(np.asarray(ry, float), (n,))
    cx, sy = np.cos(v)[None, :, None], np.sin(v)[None, :, None]
    off = lado[:, None] * (rx[:, None, None] * cx) + cima[:, None] * (ry[:, None, None] * sy)
    off += cima[:, None] * (-arqueia * (rx[:, None, None] * cx) ** 2)
    P = C[:, None] + off
    return superficie(P, grade(n, nv, fi=fecha, fj=True), off, mat, parte)

def bezier(A, B, C, D, n=24):
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 3 * A + 3 * (1 - t) ** 2 * t * B + 3 * (1 - t) * t * t * C + t ** 3 * D

def toro(c, eixo, R=0.009, r=0.0028, nu=20, nv=10, mat=6, parte=5):
    eixo = eixo / np.linalg.norm(eixo)
    a = np.cross(eixo, [1, 0, 0]); a = a / np.linalg.norm(a) if np.linalg.norm(a) > 1e-3 else np.array([0, 1, 0.])
    b = np.cross(eixo, a)
    u = np.linspace(0, 2 * PI, nu, endpoint=False)[:, None, None]; v = np.linspace(0, 2 * PI, nv, endpoint=False)[None, :, None]
    radial = a * np.cos(u) + b * np.sin(u)
    P = c + radial * (R + r * np.cos(v)) + eixo * r * np.sin(v)
    Rr = radial * np.cos(v) + eixo * np.sin(v)
    return superficie(P, grade(nu, nv, True, True), Rr, mat, parte)

# ---------- janela de ar no calcanhar (estilo runner clássico) ----------
XJ, HJ, ZJ, VJ, RJ = -0.30, 0.115, 0.061, 0.027, 0.016
def campo_janela(P):   # < 0 dentro da janela (retângulo arredondado na lateral do calcanhar)
    x, zr = P[:, 0], P[:, 2] - chao(P[:, 0])
    qx, qz = np.abs(x - XJ) - (HJ - RJ), np.abs(zr - ZJ) - (VJ - RJ)
    return np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) - RJ
def bolha(K=161):   # bolsa de ar: anel transparente que acompanha o calcanhar por dentro da espuma
    L0 = laco(K); n2 = normais2(L0); N = len(L0)
    ids = [k for k in list(range(N - 1, N // 2, -1))[::-1] + list(range(0, N // 2)) if L0[k, 0] < XJ + HJ + 0.03]
    C = L0[ids] + n2[ids] * 0.0005
    a, b = C[-1], C[0]
    ponte = [a + (b - a) * t for t in np.linspace(0, 1, 10)[1:-1]]
    C = np.concatenate([C, ponte])
    C3 = np.concatenate([C, (chao(C[:, 0]) + ZJ)[:, None]], 1)
    return tubo(C3, 0.010, VJ + 0.004, 20, fecha=True, mat=9, parte=1)
def miolo_janela():   # parede interna de espuma no meio do calcanhar: o que se vê pela janela, atrás da bolha
    x = np.linspace(-0.47, XJ + HJ + 0.02, 40); zr = np.linspace(ALT_BORRACHA, ZJ + VJ + 0.02, 10)
    X, Zr = np.meshgrid(x, zr, indexing='ij')
    P = np.stack([X, centro(X), chao(X) + Zr], -1); R = np.zeros_like(P); R[..., 1] = -1
    return superficie(P, grade(40, 10), R, 2, 1)

# ---------- recortes sobre o cabedal (máscara suave por vértice) ----------
def campo_recortes(P, N):   # camurça: biqueira, proteção baixa em volta da base, calcanhar e painel traseiro
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    zb = topo_meia(x)
    lado = (np.abs(N[:, 1]) - 0.3) * 0.1
    d1 = (-0.31 - 0.10 * (z - 0.10) / 0.25) - x                                    # contraforte do calcanhar
    d2 = x - (0.315 + 0.32 * (z - zb - 0.04))                                      # biqueira
    dm = (zb + 0.024 + 0.010 * ss(0.05, 0.40, x)) - z                               # proteção baixa (mudguard)
    zw = zb + 0.035 + 0.20 * ss(0.16, -0.24, x) ** 1.2                               # painel traseiro em onda
    d4 = np.minimum.reduce([zw - z, 0.16 - x, lado])
    return np.maximum.reduce([d1, d2, dm, d4])

def campo_realces(P, N):    # cor forte: ilhoses, faixa paralela ao painel e aba do calcanhar
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    zb = topo_meia(x)
    lado = (np.abs(N[:, 1]) - 0.3) * 0.1
    q = campo_furo(x, y)
    d3 = np.minimum.reduce([0.036 - q, x + 0.24, 0.085 - x])
    zw = zb + 0.035 + 0.20 * ss(0.16, -0.24, x) ** 1.2
    d5 = np.minimum.reduce([0.0085 - np.abs(z - zw - 0.026), 0.10 - x, x + 0.30, lado])
    d6 = np.minimum(-0.445 - x, z - (ztopo(-0.40) - 0.075))                         # aba do calcanhar
    return np.maximum.reduce([d3, d5, d6])

def recortes(cab, campo=campo_recortes, mat=1, desloc=0.0035):
    P, N = cab['P'], cab['N']
    m = campo(P, N)
    m = np.where(cab['masc'] > 0, m, np.minimum(m, cab['masc']))
    tri = cab['tri']; usa = (m[tri] > -0.03).any(1)
    tri = tri[usa]; vs = np.unique(tri); mapa = -np.ones(len(P), int); mapa[vs] = np.arange(len(vs))
    Q = P[vs] + N[vs] * desloc
    return dict(P=Q, N=N[vs], tri=mapa[tri], mat=np.full(len(vs), float(mat)), parte=np.full(len(vs), 3.0), masc=m[vs], fonte=vs)

# ---------- o tênis inteiro ----------
def tenis():
    S = []
    # borracha (solado) e entressola
    S += sola(chao, lambda x: chao(x) + ALT_BORRACHA, 0.010, 0.011, 0.006, 0.002, 0.0, 3, 3, 3, 0)
    labio = lambda x: 0.034 * ss(-0.12, -0.42, x) + 0.016 * np.exp(-((x - 0.02) / 0.07) ** 2) + 0.01 * ss(0.30, 0.45, x)
    S += sola(lambda x: chao(x) + ALT_BORRACHA, topo_meia, 0.012 + 0.0, 0.010, 0.004, 0.010, 0.006, 2, 7, 2, 1, labio=labio, janela=campo_janela, ns=14)
    S.append(bolha()); S.append(miolo_janela())
    cab = cabedal(); S.append(cab)
    S.append(recortes(cab)); S.append(recortes(cab, campo_realces, 8, 0.0062))
    # gola acolchoada em volta da abertura
    t = np.linspace(0, 2 * PI, 200, endpoint=False)
    gx = XO + AO_ * np.cos(t); gy = centro(gx) + meia_garganta(gx) * np.sin(t)
    gz, _ = altura_em(cab, gx, gy)
    gz = np.convolve(np.r_[gz[-4:], gz, gz[:4]], np.ones(9) / 9, 'valid')
    S.append(tubo(np.stack([gx, gy, gz - 0.004], 1), 0.016, 0.012, 18, fecha=True, mat=8, parte=2))
    # língua
    xs = np.linspace(0.15, -0.265, 50); u = np.linspace(0, 1, 50)
    zl = ztopo(np.clip(xs, -0.4, 0.22)) - 0.004 + 0.022 * ss(-0.12, -0.265, xs) ** 1.4
    larg = (0.043 + 0.008 * np.sin(np.pi * u * 0.8)) * np.sqrt(np.clip(1 - ((u - 0.72) / 0.28).clip(0) ** 2, 0.02, 1))
    esp = (0.013 + 0.007 * ss(0.4, 0.9, u)) * np.sqrt(np.clip(1 - ((u - 0.80) / 0.20).clip(0) ** 2, 0.04, 1))
    S.append(tubo(np.stack([xs, centro(xs), zl], 1), larg, esp, 20, arqueia=1.6, mat=4, parte=4))
    # ilhoses e cadarço
    xe = np.linspace(0.075, -0.205, 6)
    yl, yr = centro(xe) - meia_garganta(xe) - 0.022, centro(xe) + meia_garganta(xe) + 0.022
    zle, nle = altura_em(cab, xe, yl); zre, nre = altura_em(cab, xe, yr)
    El = np.stack([xe, yl, zle + 0.006], 1); Er = np.stack([xe, yr, zre + 0.006], 1)
    for k in range(6):
        S.append(toro(El[k], nle[k])); S.append(toro(Er[k], nre[k]))
    lingua_z = lambda x: ztopo(np.clip(x, -0.4, 0.22)) - 0.004 + 0.022 * ss(-0.12, -0.265, x) ** 1.4 + 0.012
    def cord(A, B, alto=0.0):
        m = (A + B) / 2; zt = lingua_z(m[0]) + 0.004 + alto
        P1 = A + (B - A) * 0.28; P1[2] = zt; P2 = A + (B - A) * 0.72; P2[2] = zt
        return tubo(bezier(A, P1, P2, B, 20), 0.010, 0.0035, 8, arqueia=0.0, mat=5, parte=5)
    S.append(cord(El[0], Er[0]))
    for k in range(5):
        S.append(cord(El[k], Er[k + 1], 0.0045 * (k % 2)))
        S.append(cord(Er[k], El[k + 1], 0.0045 * (1 - k % 2)))
    return S

# âncoras das etiquetas no modo "desmontado" (ponto de cada peça)
ANCORAS = {0: (0.30, -0.12, 0.01), 1: (-0.30, -0.16, 0.06), 2: (0.05, -0.17, 0.20), 3: (-0.40, -0.12, 0.20), 4: (-0.30, 0.0, 0.40), 5: (0.0, -0.06, 0.33)}

def junta(S):
    off = 0; P, N, M, A, Q, T = [], [], [], [], [], []
    for s in S:
        P.append(s['P']); N.append(s['N']); M.append(s['mat']); A.append(s['parte']); Q.append(s['masc']); T.append(s['tri'] + off); off += len(s['P'])
    return np.concatenate(P), np.concatenate(N), np.concatenate(M), np.concatenate(A), np.concatenate(Q), np.concatenate(T)
