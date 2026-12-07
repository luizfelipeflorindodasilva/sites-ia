# Grava os clipes pré-renderizados do Nexo (PNG com transparência) a partir do próprio WebGL do site.
import asyncio, base64, math, os, sys
from playwright.async_api import async_playwright
SAIDA = r"D:\sites-ia\06-particulas\clipes\quadros"
LACO, TRANS = 240, 72
def ease(x): return 4*x**3 if x < .5 else 1 - (-2*x + 2)**3 / 2
def clipes():
    for k in range(5):
        yield f"L{k}", [dict(s=k, osc=0.22*math.sin(2*math.pi*f/LACO), osc2=0.07*math.sin(4*math.pi*f/LACO)) for f in range(LACO)]
    for k in range(4):
        yield f"T{k}", [dict(s=k + ease(f/(TRANS-1)), osc=0, osc2=0) for f in range(TRANS)]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-angle=d3d11","--enable-gpu","--ignore-gpu-blocklist"])
        pg = await (await b.new_context(viewport={"width":1920,"height":1080})).new_page()
        await pg.goto("http://localhost:5510/06-particulas/?live", wait_until="networkidle"); await pg.wait_for_function("pronto", timeout=30000)
        await pg.evaluate("window.__gravando = true; escalaForcada = 1120 / tela.clientWidth; ajustaTamanho(); [tela.width, tela.height]")
        print(await pg.evaluate("[tela.width, tela.height]"))
        for nome, qs in clipes():
            d = os.path.join(SAIDA, nome); os.makedirs(d, exist_ok=True)
            for i, q in enumerate(qs):
                url = await pg.evaluate(f"window.__fixo = {{s:{q['s']}, osc:{q['osc']}, osc2:{q['osc2']}}}; window.__tempo = {i*1000/60}; laco(); tela.toDataURL('image/png')")
                open(os.path.join(d, f"f_{i+1:04d}.png"), "wb").write(base64.b64decode(url.split(",")[1]))
            print(nome, len(qs), flush=True)
        await b.close()
asyncio.run(main())
