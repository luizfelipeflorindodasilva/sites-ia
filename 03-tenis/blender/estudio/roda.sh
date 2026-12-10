#!/bin/bash
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
cd /d/sites-ia/03-tenis/blender/estudio
for m in filme giro macro; do
  echo "== $m $(date +%T)"
  "$B" -b --python estudio.py -- $m 2>&1 | grep -E "QUADRO|Error|Traceback" | awk '{print $2, $3}' | tail -n +1 > log_$m.txt
  echo "== fim $m $(date +%T) $(wc -l < log_$m.txt) quadros"
done
