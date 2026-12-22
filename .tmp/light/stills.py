import json,os,sys
from PIL import Image
D=os.path.dirname(os.path.abspath(__file__)); n=sys.argv[1]; F=[int(v) for v in sys.argv[2].split(",")]; m=json.load(open(f"{D}/out/{n}.json")); W,H,N=m["W"],m["H"],m["n"]; raw=open(f"{D}/out/{n}.raw","rb").read(); Z=int(sys.argv[3]) if len(sys.argv)>3 else 4
o=Image.new("RGB",(len(F)*(W*Z+4),N*(H*Z+4)),(90,90,96))
for i,f in enumerate(F):
    for p in range(N): k=(f*N+p)*W*H*3; o.paste(Image.frombytes("RGB",(W,H),raw[k:k+W*H*3]).resize((W*Z,H*Z),0),(i*(W*Z+4),p*(H*Z+4)))
o.save(f"{D}/out/{n}-stills.png")
