"""Tira prints de um site em várias posições de rolagem, para a análise crítica.
Uso: python prints.py <url> <pasta> <pos1,pos2,...> [largura] [altura]"""
import os, sys
from playwright.sync_api import sync_playwright

url, pasta, posicoes = sys.argv[1], sys.argv[2], [float(x) for x in sys.argv[3].split(",")]
w = int(sys.argv[4]) if len(sys.argv) > 4 else 1920
h = int(sys.argv[5]) if len(sys.argv) > 5 else 1080
os.makedirs(pasta, exist_ok=True)
with sync_playwright() as p:
    nav = p.chromium.launch(args=["--use-gl=angle", "--enable-gpu"])
    pag = nav.new_page(viewport={"width": w, "height": h})
    pag.goto(url, wait_until="networkidle")
    pag.wait_for_timeout(2500)
    for s in posicoes:
        pag.evaluate(f"window.__desenharEm({s}, 0); document.querySelectorAll('.aparece').forEach(e=>e.classList.add('visivel'))")
        pag.wait_for_timeout(1200)
        pag.screenshot(path=os.path.join(pasta, f"{w}_{s:.2f}.jpg"), type="jpeg", quality=85)
    nav.close()
print("ok")
