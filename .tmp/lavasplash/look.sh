#!/bin/zsh
# Scratch: rebuild the samples, film scenes side by side, lay out frames. zsh look.sh "<scenes>" "<modes>" x0,y0,x1,y1 scale t,t,t
cd "${0:A:h}/../.."; python3 .tmp/lavasplash/patch.py || exit 1
for s in ${=1}; do node .tmp/lavasplash/film.mjs $s 0 200 7 $2 & done; wait
for s in ${=1}; do python3 .tmp/lavasplash/sheet.py $s-7 $3 $4 $5; done
