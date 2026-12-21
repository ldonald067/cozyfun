# Scratch: frames.raw -> lapse.gif and close.gif (panels side by side, labelled), plus 2x crops of chosen frames.
# python3 .tmp/living/sheet.py [frame ...]   (frame indices into SHOTS for crops; default: a few through the lapse)
import json, os, sys
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.abspath(__file__))
meta = json.load(open(os.path.join(here, "frames.json")))
PW, PH, F, P, L = meta["PW"], meta["PH"], meta["FRAMES"], meta["PANELS"], meta["LAPSE"]
raw = open(os.path.join(here, "frames.raw"), "rb").read()
GAP, TOP = 8, 22
def panel(f, p):
    o = ((f * P + p) * PH * PW) * 3
    return Image.frombytes("RGB", (PW, PH), raw[o:o + PW * PH * 3])
def frame(f, label=True):
    img = Image.new("RGB", (P * PW + (P - 1) * GAP, PH + TOP), (24, 24, 30))
    d = ImageDraw.Draw(img)
    for p in range(P):
        img.paste(panel(f, p), (p * (PW + GAP), TOP))
        d.text((p * (PW + GAP) + 4, 5), f'{meta["labels"][p]}  t={meta["SHOTS"][f]} ({meta["SHOTS"][f] / 20:.0f}s)', fill=(230, 230, 236))
    return img
dur = int(1000 / meta["fps"])
lapse = [frame(f) for f in range(L)]
lapse[0].save(os.path.join(here, "lapse.gif"), save_all=True, append_images=lapse[1:], duration=dur, loop=0)
close = [frame(f) for f in range(L, F)]
if close: close[0].save(os.path.join(here, "close.gif"), save_all=True, append_images=close[1:], duration=50, loop=0)
picks = [int(a) for a in sys.argv[1:]] or [10, 30, 50, L - 1]
for f in picks:
    for p in range(P):
        panel(f, p).resize((PW * 2, PH * 2), Image.NEAREST).save(os.path.join(here, f"f{f}-{meta['labels'][p].lower()}.png"))
print("lapse", L, "close", F - L, "crops", picks)
