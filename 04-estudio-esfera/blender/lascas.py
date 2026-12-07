# Gera as "lascas" da esfera do site 4: divide a esfera em ~420 células (Voronoi esférico)
# a partir de pontos de Fibonacci com ruído, e salva o contorno de cada célula em JSON.
# O site monta as peças 3D (face de fora, laterais e face de dentro) a partir desses contornos.
# Uso: python lascas.py <saida.json> [n]
import json, sys
import numpy as np
from scipy.spatial import SphericalVoronoi

n = int(sys.argv[2]) if len(sys.argv) > 2 else 420
rng = np.random.default_rng(4)
i = np.arange(n) + 0.5
phi = np.arccos(1 - 2 * i / n); theta = np.pi * (1 + 5 ** 0.5) * i
p = np.stack([np.cos(theta) * np.sin(phi), np.cos(phi), np.sin(theta) * np.sin(phi)], 1)
p += rng.normal(0, 0.35 / np.sqrt(n), p.shape)          # ruído: células irregulares, como cacos
p /= np.linalg.norm(p, axis=1, keepdims=True)
sv = SphericalVoronoi(p, 1.0, (0, 0, 0)); sv.sort_vertices_of_regions()
cel = []
for k, reg in enumerate(sv.regions):
    v = sv.vertices[reg]
    cel.append({"c": np.round(p[k], 4).tolist(), "v": np.round(v, 4).tolist()})
json.dump(cel, open(sys.argv[1], "w"), separators=(",", ":"))
print("PRONTO", len(cel), "células, média de", round(np.mean([len(c["v"]) for c in cel]), 1), "lados")
