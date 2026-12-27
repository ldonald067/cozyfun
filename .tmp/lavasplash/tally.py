# Scratch: tallies gardens*.txt. python3 tally.py <file,...> <mode,...>
import json,sys
import os; D=os.path.join(os.path.dirname(os.path.abspath(__file__)),"out/"); R=[json.loads(l) for f in sys.argv[1].split(",") for l in open(D+f+".txt")]
for m in sys.argv[2].split(","):
    r=[x for x in R if str(x["m"])==m]; d=lambda x,k:x["end"][k]-x["was"][k]
    print(m,len(r),"| moss out >100",sum(d(x,"deep")>100 for x in r),"| wood lost",sum(-d(x,"wood")>10 for x in r),"| soil lost >300",sum(-d(x,"soil")>300 for x in r),"mean",round(-sum(d(x,"soil") for x in r)/max(1,len(r))),"| any",sum(d(x,"deep")>100 or -d(x,"wood")>10 or -d(x,"soil")>300 for x in r))
