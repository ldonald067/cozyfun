# Scratch: the three mocks, written into a copy of the renderer (.tmp/crust/mock) behind CRUST.mode. 0 is today. python3 patch.py
import os,re,shutil,subprocess
R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"../..")); D=f"{R}/.tmp/crust/mock"
shutil.rmtree(D,ignore_errors=True); shutil.copytree(f"{R}/.tmp/crust/base",D); A=f"{D}/app/src/rendering/"
def sub(f,a,b,n=1):
    s=open(A+f).read(); assert s.count(a)==n,(f,a,s.count(a)); open(A+f,"w").write(s.replace(a,b))
CR=open(f"{R}/.tmp/crust/crust.ts").read()
sub("shapeLanguage.ts","function stoneColor({ variant, energy, flags, cells, width, height, x, y }: ShapeContext) {",CR+"\nfunction stoneColor(context: ShapeContext) {\n  const { variant, age, energy, flags, time, cells, width, height, x, y } = context;")
s=open(A+"shapeLanguage.ts").read(); a=s.index("function stoneColor(context"); b=s.index("  return out;\n}\n",a); s=s[:b]+"  if (freshCrust(MATERIAL.Stone, flags, age)) out = crustColor(out, variant, age, time, cells, width, height, x, y);\n"+s[b:]; open(A+"shapeLanguage.ts","w").write(s)
s=open(A+"materialColor.ts").read(); m=re.search(r"import \{([^}]*)\} from \"./shapeLanguage\";",s); s=s.replace(m[0],"import {"+m[1].rstrip().rstrip(",")+", freshCrust, crustWarmth, CRUST } from \"./shapeLanguage\";"); open(A+"materialColor.ts","w").write(s)
sub("materialColor.ts","  if (kind === MATERIAL.Moss || kind === MATERIAL.Stone) return (flags & CELL_FLAG.Cosmic) !== 0;","  if (freshCrust(kind, flags, age)) return true;\n  if (kind === MATERIAL.Moss || kind === MATERIAL.Stone) return (flags & CELL_FLAG.Cosmic) !== 0;")
sub("materialColor.ts","  if (kind === MATERIAL.Stone) return clampColor(24 + pulse * 16);","  if (kind === MATERIAL.Stone && CRUST.mode) return clampColor(190 * crustWarmth(age));\n  if (kind === MATERIAL.Stone) return clampColor(24 + pulse * 16);")
sub("materialColor.ts","  if (kind === MATERIAL.Stone) return [199, 188, 255];","  if (freshCrust(kind, flags, age)) return [255, 96, 32];\n  if (kind === MATERIAL.Stone) return [199, 188, 255];")
s=open(A+"castLight.ts").read()
s=s.replace('import { glowColorFor, hasGlow } from "./materialColor";','import { glowColorFor, hasGlow } from "./materialColor";\nimport { crustWarmth } from "./shapeLanguage";')
s=s.replace("    case MATERIAL.Ember:\n      return Math.min(0.5, energy / 320);","    case MATERIAL.Ember:\n      return Math.min(0.5, energy / 320);\n    case MATERIAL.Stone:\n      return 0.5 * crustWarmth(age);",1)
s=s.replace("[MATERIAL.Ember]: [255, 120, 56],","[MATERIAL.Ember]: [255, 120, 56],\n  [MATERIAL.Stone]: [255, 128, 58],",1); s=s.replace("    case MATERIAL.Glass:\n      return 0.55 * Math.min(1, age / GLASS_COOL);","    case MATERIAL.Glass:\n      return 0.55 * Math.min(1, age / GLASS_COOL);\n    case MATERIAL.Stone:\n      return crustWarmth(age) > 0 ? 0.3 : 1;",1); assert s.count("crustWarmth")==3; open(A+"castLight.ts","w").write(s)
print("patched")
