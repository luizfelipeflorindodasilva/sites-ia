#!/bin/bash
# Nexo pré-renderizado: imagem de cada etapa (WebP com transparência) + transições em WebM VP9 com transparência.
cd "$(dirname "$0")"
for k in 0 1 2 3 4; do
  python -c "
import sys; from PIL import Image
im=Image.open(sys.argv[1])
im.resize((1120,640),Image.LANCZOS).save(sys.argv[2],quality=86,method=6)
im.resize((640,366),Image.LANCZOS).save(sys.argv[3],quality=84,method=6)" quadros/L$k/f_0001.png ../v/e$k.webp ../v/m/e$k.webp
done
cod() { ffmpeg -loglevel error -y -framerate 60 -i "quadros/$1/f_%04d.png" -vf "scale=$3:-2:flags=lanczos,format=yuva420p" \
  -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf $4 -row-mt 1 -deadline good -cpu-used 2 -g 120 -auto-alt-ref 0 -an "$2"; }
for k in 0 1 2 3; do cod T$k ../v/T$k.webm 960 44; cod T$k ../v/m/T$k.webm 560 44; done
ls -la ../v ../v/m | awk '{print $5, $9}'
