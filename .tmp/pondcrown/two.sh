#!/bin/zsh
# Scratch: rebuild the samples, film the small dab and the shower, and lay both out side by side. zsh two.sh t,t,t [modes]
cd "${0:A:h}/../.."; python3 .tmp/pondcrown/patch.py || exit 1; for s in shower dab; do node .tmp/pondcrown/film.mjs $s 0 200 7 ${2:-0,1,2,3} & done; wait || exit 1
for s in shower dab; do python3 .tmp/pondcrown/sheet.py $s-7 24,0,126,82 2 $1; done; python3 .tmp/pondcrown/side.py both shower-7 dab-7
