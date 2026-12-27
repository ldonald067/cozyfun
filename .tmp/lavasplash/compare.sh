# The sample beside the real build. sh compare.sh <seed>
(for s in dab shower; do node .tmp/lavasplash/film.mjs $s 40 200 $1 5,9 & done; for s in dab shower garden small; do node .tmp/lavasplash/both.mjs $s 2 220 & done; wait)
for m in 0 1; do for s in dab shower; do python3 .tmp/lavasplash/zoom.py $s-$1 $m 20,12,130,80 4 58,62,68,74,80,88,96,106,130 3 >/dev/null; mv .tmp/lavasplash/out/zoom.png .tmp/lavasplash/out/r$m-$s.png; done; done; python3 - <<'P'
from PIL import Image
for s in ("dab","shower"):
    a,b=[Image.open(f".tmp/lavasplash/out/r{m}-{s}.png") for m in (0,1)]; o=Image.new("RGB",(a.width,a.height+b.height+10)); o.paste(a,(0,0)); o.paste(b,(0,a.height+10)); o.save(f".tmp/lavasplash/out/real-{s}.png")
P
