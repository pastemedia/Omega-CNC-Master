"""Offline two-layer breakout layout study. Run from the repo root, then check in KiCad."""
import json,subprocess,heapq,math
from pathlib import Path
src='function fmt(x){return +x.toFixed(3)};'+Path('web/hardware.js').read_text()
def route(axes):
    parts=json.loads(subprocess.check_output(['node','-e',src+f'\nconsole.log(JSON.stringify(boardParts({{axes:{axes}}})))']))
    nets={}
    blocked={}
    noVia=set()
    def halo(x,y,r):
        for dx in range(-r,r+1):
            for dy in range(-r,r+1):
                if dx*dx+dy*dy<=r*r:yield x+dx,y+dy
    for part in parts:
        for i,n in enumerate(part['pins']):
            x=round(part['x']/.635);y=round(part['y']/.635)
            if i>=14:x+=12;i=27-i
            y+=4*i
            nets.setdefault(n,[]).append((x,y))
            for a,b in halo(x,y,1):
                for z in (0,1):blocked[a,b,z]=n
            for a in (-1,1):
                for b in (-1,1):
                    for z in (0,1):blocked[x+a,y+b,z]=n
            noVia.update(halo(x,y,3))
    traces=[]
    for net,pads in sorted(nets.items(),key=lambda item:0 if item[0]=='PB5' else len(item[1])):
        tree=[pads[0]]
        remaining=pads[1:]
        while remaining:
            (x,y),(X,Y)=min(((p,t) for p in remaining for t in tree),key=lambda pair:math.dist(*pair))
            remaining.remove((x,y))
            tree.append((x,y))
            start=[(x,y,z) for z in (0,1)]
            best={s:0 for s in start}
            prev={s:None for s in start}
            q=[(0,0,s) for s in start]
            while q:
                _,cost,u=heapq.heappop(q)
                if cost>best[u]:continue
                a,b,z=u
                if (a,b)==(X,Y):break
                for dx,dy in [(1,0),(0,1),(-1,0),(0,-1),(0,0)]:
                    via=not(dx or dy)
                    if via and (a,b) in noVia:continue
                    v=(a+dx,b+dy,z^via)
                    if not(136<=v[0]<=249 and 119<=v[1]<=196):continue
                    if blocked.get(v,net)!=net:continue
                    c=cost+(35 if via else 1+(0.25 if prev[u] and prev[u]!=(a-dx,b-dy,z) else 0))
                    if best.get(v,1e6)<=c:continue
                    best[v]=c;prev[v]=u
                    heapq.heappush(q,(c+abs(v[0]-X)+abs(v[1]-Y),c,v))
            else:raise ValueError((net,x,y,X,Y))
            points=[]
            while u:
                a,b,z=u
                blocked[u]=net
                noVia.update(halo(a,b,1))
                if points and points[-1][2]!=z:
                    noVia.update(halo(a,b,2))
                    for i,j in halo(a,b,1):
                        for k in (0,1):blocked[i,j,k]=net
                if len(points)>1 and any(all(pt[k]==u[k] and pt[2]==z for pt in points[-2:]) for k in (0,1)) and points[-1][2]==z:points.pop()
                points.append(u);u=prev[u]
            traces.append([net,points])
    return traces
Path('web/traces.js').write_text('const traces='+json.dumps({a:route(a) for a in (2,3)},separators=(',',':'))+'\n')
