"""Grava o vídeo de demonstração de um site quadro a quadro (1920x1080, 60 qps), sem engasgos.

Uso: python gravar_demo.py <url> <pasta_saida> <roteiro.json>
O roteiro é uma lista de [posição_de_rolagem, segundos_para_chegar, segundos_parado].
O site precisa expor window.__desenharEm(pos, tempoMs) e window.__quadrosProntos().
"""
import json, os, sys, math
from playwright.sync_api import sync_playwright

URL, SAIDA, ROTEIRO = sys.argv[1], sys.argv[2], sys.argv[3]
QPS = 60
os.makedirs(SAIDA, exist_ok=True)
passos = json.load(open(ROTEIRO, encoding="utf-8"))

def suave(t):  # easeInOutCubic
    return 4 * t ** 3 if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2

linha = []  # posição de rolagem por quadro
pos = passos[0][0]
for alvo, ir, parar in passos:
    n = int(ir * QPS)
    for k in range(n):
        linha.append(pos + (alvo - pos) * suave((k + 1) / n))
    pos = alvo
    linha += [pos] * int(parar * QPS)

with sync_playwright() as p:
    nav = p.chromium.launch(args=["--use-gl=angle", "--enable-gpu", "--force-color-profile=srgb"])
    pag = nav.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    pag.goto(URL, wait_until="networkidle")
    pag.wait_for_function("window.__quadrosProntos && window.__quadrosProntos()", timeout=180000)
    pag.wait_for_timeout(1500)
    for i, s in enumerate(linha):
        pag.evaluate(f"window.__desenharEm({s:.5f}, {i * 1000 / QPS:.1f})")
        pag.wait_for_timeout(16)
        pag.screenshot(path=os.path.join(SAIDA, f"f_{i:05d}.jpg"), type="jpeg", quality=93)
        if i % 90 == 0:
            print(f"{i}/{len(linha)}", flush=True)
    nav.close()
print("PRONTO", len(linha), "quadros")
