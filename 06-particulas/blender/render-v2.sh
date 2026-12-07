#!/bin/bash
# Renderiza todos os clipes do Nexo v2 (900 px, 24 amostras). Retoma de onde parou (pula quadros prontos).
cd "$(dirname "$0")"
BL="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
OUT=/d/sites-ia/06-particulas/blender/quadros2
for c in ${@:-L0 T0 L1 T1 L2 T2 L3 T3 L4}; do
  n=120; [[ $c == T* ]] && n=90
  if [ "$(ls $OUT/$c 2>/dev/null | wc -l)" -ge $n ]; then echo "$c já pronto"; continue; fi
  s=$(date +%s)
  "$BL" -b -P nexo2.py -- clipe $c "$(cygpath -w $OUT/$c)" 24 900 > log2_$c.txt 2>&1
  echo "$c $(ls $OUT/$c | wc -l) quadros em $(( $(date +%s)-s ))s"
done
echo FIM
