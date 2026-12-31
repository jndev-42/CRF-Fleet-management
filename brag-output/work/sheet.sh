#!/bin/bash
# sheet.sh t1 t2 ... : planche de 3 colonnes a partir de st/<t>.png
cd "$(dirname "$0")"; in=(); f=""; v=""; l=""; i=0
for t in "$@"; do in+=(-i "st/$t.png"); f+="[$i]scale=640:-1,pad=644:364:2:2:gray[v$i];"; v+="[v$i]"; l+="$((i%3*644))_$((i/3*364))|"; i=$((i+1)); done
ffmpeg -loglevel error -y "${in[@]}" -filter_complex "$f${v}xstack=inputs=$i:layout=${l%|}" sheet.png
