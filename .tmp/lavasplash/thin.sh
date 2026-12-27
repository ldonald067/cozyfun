#!/bin/zsh
# Scratch: thin.mjs over every depth, a lane each. zsh thin.sh
cd "${0:A:h}/../.."; O=.tmp/lavasplash/out/thin; mkdir -p $O; for r in 1 4; do for d in 1,2 3,4 5,6,10; do (node .tmp/lavasplash/thin.mjs $r $d $1 $2 > $O/$r-$d.txt 2>&1) & done; done; wait; cat $O/1-1,2.txt $O/1-3,4.txt $O/1-5,6,10.txt $O/4-1,2.txt $O/4-3,4.txt $O/4-5,6,10.txt
