#!/bin/zsh
# Scratch: water lost over 32 seeds, four at a time. zsh many.sh <today|built> <scene> [strikes]
cd "${0:A:h}/../.."; for k in 1 9 17 25; do node .tmp/pondcrown/wlong.mjs $1 $2 8 ${3:-1} $k & done | python3 -c "
import sys,json; a=[json.loads(l) for l in sys.stdin]; at=[5,20,50,125]
print('$2'.ljust(8),'$1'.ljust(6),'x${3:-1}',' '.join(f'{at[i]}s {sum(v)/len(v):.0f} (mid {sorted(v)[len(v)//2]}, worst {max(v)})' for i in range(4) for v in [[q for r in a for q in r[i]]]))"
