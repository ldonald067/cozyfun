# Scratch (2026-12-17): labels the option rows from sheet.mjs into one PNG.
import json, sys
from PIL import Image, ImageDraw, ImageFont
d = json.load(open(".tmp/heads/rows.json"))
raw = open(".tmp/heads/rows.raw", "rb").read()
rows = Image.frombytes("RGB", (d["RW"], d["RH"] * d["rows"]), raw)
labels = ["Today", "A  Sunlit: lit from above, in shade underneath", "B  Sculpted: a dome lit from the top left"]
LH = 30
out = Image.new("RGB", (d["RW"], (d["RH"] + LH) * d["rows"]), (16, 16, 20))
draw = ImageDraw.Draw(out)
try:
    font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 20)
except Exception:
    font = ImageFont.load_default()
for i in range(d["rows"]):
    y = i * (d["RH"] + LH)
    tail = ""
    draw.text((8, y + 5), labels[i] + tail, fill=(236, 232, 220), font=font)
    out.paste(rows.crop((0, i * d["RH"], d["RW"], (i + 1) * d["RH"])), (0, y + LH))
name = sys.argv[1] if len(sys.argv) > 1 else "options.png"
out.save(".tmp/heads/" + name)
print(out.size)
