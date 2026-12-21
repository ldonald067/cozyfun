#!/bin/zsh
# The rest of the gate, in three lanes that share nothing. Results in .tmp/bluecone/gate.
cd "$(git rev-parse --show-toplevel)"; source "$HOME/.cargo/env"; G=.tmp/bluecone/gate; : > $G/summary.txt
run(){ npm run -s $1 > $G/${1//:/-}.txt 2>&1; echo "$1 $?" >> $G/summary.txt; }
(run interaction:audit; run slow-world:audit) &
(node scripts/smoke-wasm.mjs > $G/smoke-wasm.txt 2>&1; echo "smoke-wasm $?" >> $G/summary.txt; run test:js-fallback; run test:parity; run test:audio-reactions; run test:field-notes; run test:weather) &
(run test:browser; run pixels:even; run audio:qa; run audio:levels; run test:subpath; run visual:qa) &
wait; cat $G/summary.txt
