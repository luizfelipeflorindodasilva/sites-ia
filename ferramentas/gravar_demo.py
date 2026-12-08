"""Grava o vídeo de demonstração de um site quadro a quadro (1920x1080 ou "tamanho"/"escala" do roteiro, 60 qps), sem engasgos.
O roteiro também aceita "acoes": [[segundo, "código js"], ...] (ex.: clicar num botão de cor).

Uso: python gravar_demo.py <url> <pasta_saida> <roteiro.json>
O roteiro é uma lista de [posição_de_rolagem, segundos_para_chegar, segundos_parado],
ou um objeto {"rolagem": [...], "cursor": [[segundo, x, y], ...]} quando o site reage ao mouse.
O site precisa expor window.__desenharEm(pos, tempoMs) e window.__quadrosProntos().
"""
import json, os, sys, math
from playwright.sync_api import sync_playwright

URL, SAIDA, ROTEIRO = sys.argv[1], sys.argv[2], sys.argv[3]
QPS = 60
os.makedirs(SAIDA, exist_ok=True)
roteiro = json.load(open(ROTEIRO, encoding="utf-8"))
passos = roteiro["rolagem"] if isinstance(roteiro, dict) else roteiro
chaves = roteiro.get("cursor") if isinstance(roteiro, dict) else None
TAM = roteiro.get("tamanho", [1920, 1080]) if isinstance(roteiro, dict) else [1920, 1080]   # viewport em px CSS
ESCALA = roteiro.get("escala", 1) if isinstance(roteiro, dict) else 1
ACOES = sorted(roteiro.get("acoes", []) if isinstance(roteiro, dict) else [])   # [[segundo, "js"], ...]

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

def cursor_em(t):  # interpolação suave entre os pontos-chave do cursor
    if t <= chaves[0][0]: return chaves[0][1:]
    for (t0, x0, y0), (t1, x1, y1) in zip(chaves, chaves[1:]):
        if t <= t1:
            k = suave((t - t0) / (t1 - t0)) if t1 > t0 else 1
            return x0 + (x1 - x0) * k, y0 + (y1 - y0) * k
    return chaves[-1][1:]

with sync_playwright() as p:
    nav = p.chromium.launch(args=["--use-gl=angle", "--enable-gpu", "--force-color-profile=srgb"])
    pag = nav.new_page(viewport={"width": TAM[0], "height": TAM[1]}, device_scale_factor=ESCALA)
    pag.goto(URL, wait_until="networkidle")
    pag.wait_for_function("window.__quadrosProntos && window.__quadrosProntos()", timeout=180000)
    pag.wait_for_timeout(1500)
    feitas = 0
    for i, s in enumerate(linha):
        while feitas < len(ACOES) and ACOES[feitas][0] <= i / QPS:
            pag.evaluate(ACOES[feitas][1]); feitas += 1
        if chaves:
            cx, cy = cursor_em(i / QPS)
            pag.evaluate(f"window.__desenharEm({s:.5f}, {i * 1000 / QPS:.1f}, {cx:.1f}, {cy:.1f})")
        else:
            pag.evaluate(f"window.__desenharEm({s:.5f}, {i * 1000 / QPS:.1f})")
        pag.wait_for_timeout(16)
        pag.screenshot(path=os.path.join(SAIDA, f"f_{i:05d}.jpg"), type="jpeg", quality=93)
        if i % 90 == 0:
            print(f"{i}/{len(linha)}", flush=True)
    nav.close()
print("PRONTO", len(linha), "quadros")
