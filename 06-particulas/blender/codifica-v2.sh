#!/bin/bash
# Quadros PNG -> MP4 H.264 (fundo já no vídeo). v/<clipe>.mp4 (900 px) e v/m/<clipe>.mp4 (640 px). T<k> ao contrário vira R<k>.
cd "$(dirname "$0")"
Q=quadros2; V=../v; mkdir -p $V/m
cod() {  # origem lado crf reverso saida
  local rev=""; [ "$4" = 1 ] && rev="reverse,"
  ffmpeg -loglevel error -y -framerate 60 -i "$Q/$1/f_%04d.png" -vf "${rev}scale=$2:$2:flags=lanczos,format=yuv420p" \
    -c:v libx264 -preset slow -crf $3 -g 30 -bf 2 -movflags +faststart -an "$5"
}
for c in ${@:-L0 T0 L1 T1 L2 T2 L3 T3 L4}; do
  [ -f "$Q/$c/f_0001.png" ] || { echo "falta $c"; continue; }
  cod $c 900 22 0 $V/$c.mp4; cod $c 640 24 0 $V/m/$c.mp4
  if [[ $c == T* ]]; then r=R${c:1}; cod $c 900 22 1 $V/$r.mp4; cod $c 640 24 1 $V/m/$r.mp4; fi
  echo "$c ok $(du -k $V/$c.mp4 | cut -f1) KB / $(du -k $V/m/$c.mp4 | cut -f1) KB"
done
# capa instantânea (primeiro quadro do laço inicial) e a cor da borda de cada etapa para a página
if [ -f $Q/L0/f_0001.png ]; then
  ffmpeg -loglevel error -y -i $Q/L0/f_0001.png -vf scale=900:900 -c:v libwebp -quality 72 $V/capa.webp
  ffmpeg -loglevel error -y -i $Q/L0/f_0001.png -vf scale=640:640 -c:v libwebp -quality 70 $V/m/capa.webp
fi
for k in 0 1 2 3 4; do
  [ -f $V/L$k.mp4 ] && echo "fundo L$k: $(ffmpeg -loglevel error -i $V/L$k.mp4 -frames:v 1 -vf 'crop=8:8:0:446,scale=1:1' -f rawvideo -pix_fmt rgb24 - | od -An -tu1)"
done
