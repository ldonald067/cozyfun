#!/bin/zsh
# The whole gate, every stage of npm run check: build and the quick stages, then four lanes that share nothing.
cd "${0:A:h}/../.."; source "$HOME/.cargo/env"; G=.tmp/lavasplash/gate; rm -rf $G; mkdir -p $G; date > $G/started.log; : > $G/summary.txt
run(){ npm run -s $1 > $G/${1//:/-}.txt 2>&1; echo "$1 $?" >> $G/summary.txt; }
(run build; run test:sim) & (run material:audit; run material:contrast; run icons:check) & (run renderer:probe) & wait
(run interaction:audit; run slow-world:audit) &
(run test:parity) &
(node scripts/smoke-wasm.mjs > $G/smoke-wasm.txt 2>&1; echo "smoke-wasm $?" >> $G/summary.txt; run test:js-fallback; run test:audio-reactions; run test:field-notes; run test:weather) &
(run test:browser; run pixels:even; run audio:qa; run audio:levels; run test:subpath; run visual:qa) &
wait; echo "stages: $(wc -l < $G/summary.txt)"; cat $G/summary.txt
