#!/bin/zsh
cd "${0:A:h}/../.."; D=.tmp/lavasplash/review; rm -f $D/*.md $D/done.txt
for n in skeptic parity perceptual; do (codex exec --skip-git-repo-check -m gpt-6-luna -c model_reasoning_effort=medium -s read-only -o $D/$n.md - < $D/$n.prompt > $D/$n.log 2>&1; echo "$n $?" >> $D/done.txt) & done; wait; cat $D/done.txt
