"""Monta o vídeo de demonstração a partir dos quadros gravados, com legendas e capa.
Uso: python montar_demo.py <pasta_quadros> <legendas.json> <saida.mp4> <capa.jpg> <quadro_capa>
legendas.json: [[texto, início_s, fim_s], ...]"""
import json, subprocess, sys, shutil, os

quadros, leg_json, saida, capa, q_capa = sys.argv[1:6]
leg = json.load(open(leg_json, encoding="utf-8"))
FONTE = "fontfile='C\\:/Windows/Fonts/segoeuib.ttf'"

def legenda(txt, a, b, f=0.35):
    txt = txt.replace(":", "\\:").replace("'", "’").replace(",", "\\,")
    alfa = f"if(lt(t\\,{a}+{f})\\,(t-{a})/{f}\\,if(gt(t\\,{b}-{f})\\,({b}-t)/{f}\\,1))"
    return (f"drawtext={FONTE}:text='{txt}':fontsize=40:fontcolor=0xFFFFFF:box=1:boxcolor=0x141414@0.82:"
            f"boxborderw=22:x=(w-tw)/2:y=h-150:alpha='{alfa}':enable='between(t,{a},{b})'")

filtro = ",".join(legenda(*l) for l in leg) + ",format=yuv420p"
cmd = ["ffmpeg", "-v", "error", "-y", "-framerate", "30", "-i", os.path.join(quadros, "f_%05d.jpg"),
       "-vf", filtro, "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-threads", "12", "-profile:v", "high", "-movflags", "+faststart", saida]
subprocess.run(cmd, check=True)
shutil.copy(os.path.join(quadros, f"f_{int(q_capa):05d}.jpg"), capa)
print("PRONTO", saida)
