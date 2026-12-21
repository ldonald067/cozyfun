import json, sys, os
from PIL import Image, ImageDraw
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), "strips")
for n in sys.argv[1:]:
    m = json.load(open(f"{d}/{n}.json")); raw = open(f"{d}/{n}.raw", "rb").read(); W, H, S = m["W"], m["H"], m["S"]; F = len(m["shots"])
    sheet = Image.new("RGB", (F * (W * S + 6), H * S + 18), (40, 40, 46)); dr = ImageDraw.Draw(sheet)
    for f, t in enumerate(m["shots"]):
        im = Image.frombytes("RGB", (W, H), raw[f * W * H * 3:(f + 1) * W * H * 3]).resize((W * S, H * S), Image.NEAREST)
        sheet.paste(im, (f * (W * S + 6), 18)); dr.text((f * (W * S + 6) + 4, 3), f"{n} tick {t} ({t/20:.1f}s)", fill=(230, 230, 236))
    sheet.save(f"{d}/{n}.png")
