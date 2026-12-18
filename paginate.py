import json, re, subprocess, sys, os
here=os.path.dirname(os.path.abspath(__file__))
pdf=os.path.join(here,'out.pdf')
n=int(re.search(r'Pages:\s+(\d+)',subprocess.run(['pdfinfo',pdf],capture_output=True,text=True).stdout).group(1))
pages=[]
for i in range(1,n+1):
    t=subprocess.run(['pdftotext','-f',str(i),'-l',str(i),'-layout',pdf,'-'],capture_output=True,text=True).stdout
    m=re.findall(r'Page (\d+)\s*$',t.strip())
    pages.append((i,t,int(m[-1]) if m else None))
body=[(i,t,pn) for i,t,pn in pages if pn is not None and re.search(r'Page \d+\s*$',t.strip())]
# front matter pages are roman -> regex above only matches digits, so body only
idx=json.load(open(os.path.join(here,'index.json')))
norm=lambda s:re.sub(r'\s+',' ',s).strip()
out={}
cur=0
for h in idx['heads']:
    key=norm(h)[:38]; found=None
    for j in range(cur,len(body)):
        txt=norm(body[j][1])
        if key in txt: found=j;break
    if found is None: print('NOT FOUND head',h); continue
    cur=found; out['H:'+h]=body[found][2]
for kind,k in (('tables','T'),('figures','F')):
    cur=0
    for e in idx[kind]:
        lab=e['label']+'. '
        found=None
        for j in range(cur,len(body)):
            if lab in norm(body[j][1]): found=j;break
        if found is None: print('NOT FOUND',lab); continue
        cur=found; out[f"{k}:{e['n']}"]=body[found][2]
json.dump(out,open(os.path.join(here,'pages.json'),'w'),indent=1)
print(len(out),'entries; body pages',len(body),'of',n)
