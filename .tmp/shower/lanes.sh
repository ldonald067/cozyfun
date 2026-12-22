#!/bin/zsh
# The rest of the gate, in four lanes that share nothing. Results in .tmp/shower/gate.
cd "${0:A:h}/../.."; source "$HOME/.cargo/env"; G=.tmp/shower/gate; : > $G/summary.txt
run(){ npm run -s $1 > $G/${1//:/-}.txt 2>&1; echo "$1 $?" >> $G/summary.txt; }
(run interaction:audit; run slow-world:audit) &
(run test:parity) &
(node scripts/smoke-wasm.mjs > $G/smoke-wasm.txt 2>&1; echo "smoke-wasm $?" >> $G/summary.txt; run test:js-fallback; run test:audio-reactions; run test:field-notes; run test:weather) &
(run test:browser; run pixels:even; run audio:qa; run audio:levels; run test:subpath; run visual:qa) &
wait; cat $G/summary.txt
