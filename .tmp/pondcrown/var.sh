#!/bin/zsh
# Scratch: build a variant of the working sim, edited by a python snippet on stdin (s is the source). zsh var.sh <name> < snippet
cd "${0:A:h}/../.."; D=.tmp/pondcrown/var/$1; mkdir -p $D/src; cp sim/Cargo.toml $D/; cp sim/Cargo.lock $D/ 2>/dev/null; cp sim/src/*.rs $D/src/; (cat <<'P'
import sys
f=sys.argv[1]; s=open(f).read()
def sub(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
P
cat; echo 'open(f,"w").write(s)') > $D/edit.py; python3 $D/edit.py $D/src/lib.rs && cargo build --manifest-path $D/Cargo.toml --target-dir .tmp/pondcrown/var/target-$1 --target wasm32-unknown-unknown --release 2>&1 | grep -E "^error|warning: unused" ; cp .tmp/pondcrown/var/target-$1/wasm32-unknown-unknown/release/cozy_sandbox_sim.wasm .tmp/pondcrown/var/$1.wasm
