# Well-formedness the canvas fails on silently: balanced tags, script that parses, preview size equal to the root's.
import glob,re,subprocess
from html.parser import HTMLParser
void={'meta','link','img','br','input'}
for f in sorted(glob.glob('SCRATCHPAD/canvas/project/*.dc.html')):
    s=open(f).read(); st=[]; bad=[]
    class P(HTMLParser):
        def handle_starttag(self,t,a):
            if t not in void: st.append(t)
        def handle_endtag(self,t):
            if not st or st.pop()!=t: bad.append(t)
    P().feed(s); js=re.search(r'data-dc-script[^>]*>(.*?)</script>',s,re.S).group(1)
    r=subprocess.run(['node','-e','class DCLogic{constructor(){this.props={}}}\n'+js+';const v=new Component().renderVals();console.log(Object.keys(v).join(","))'],capture_output=True,text=True)
    w=re.search(r'"\$preview":\{"width":(\d+),"height":(\d+)',s).groups(); root=re.search(r'width: (\d+)px; height: (\d+)px; box-sizing',s).groups()
    print(f.split('/')[-1],'open',st,'bad',bad,'keys',r.stdout.strip() or r.stderr[-200:],'preview==root',w==root,'stale words:',re.findall(r'.{0,30}(?:\bProposed\b|\bToday\b|\bproposal\b).{0,30}',s))
