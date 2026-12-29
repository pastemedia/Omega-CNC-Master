// Half-millimetre grid on two copper faces. Through-hole pads join both faces.
// Grow each net from its first pad. A via costs fourteen horizontal steps.
function motherPads(headers){
 const pads=[]
 for(const h of headers)h.nets.forEach((net,i)=>{
  const right=h.ref==='U1'&&i>=h.nets.length/2
  const dx=right?(h.nets.length===28?7.62:15.24):0
  const dy=fmt((right?h.nets.length-1-i:i)*2.54)
  pads.push({ref:h.ref+'.'+(i+1),net,x:fmt(h.x+dx),y:fmt(h.y+dy),dx,dy,square:i===0})
 })
 return pads
}
function motherRoute(pads,nets,priority=[]){
 const w=191,h=141,size=w*h
 const cell=(x,y)=>Math.round((x-10)*2)+w*Math.round((y-20)*2)
 const xy=i=>[10+i%w/2,20+Math.floor(i%size/w)/2]
 const blocked=new Int16Array(2*size),viaBlock=new Uint8Array(size)
 const trace=new Int16Array(2*size),dist=new Int32Array(2*size),prev=new Int32Array(2*size)
 const paths=[],vias=[],opens=[]
 function mark(i,id){blocked[i]=blocked[i]&&blocked[i]!==id?-1:id}
 for(let i=0;i<size;i++){
  const [x,y]=xy(i)
  if(Math.min(x-10,105-x,y-20,90-y)<1.5)blocked[i]=blocked[i+size]=-1
 }
 for(const a of pads){
  const id=nets.indexOf(a.net)+1||-1
  for(let dx=-5;dx<=5;dx++)for(let dy=-5;dy<=5;dy++){
   const j=cell(a.x,a.y)+dx+w*dy,[x,y]=xy(j)
   const radius=a.square?Math.max(Math.abs(x-a.x),Math.abs(y-a.y)):Math.hypot(x-a.x,y-a.y)
   if(radius<1.34){mark(j,id);mark(j+size,id)}
   if(radius<1.65)viaBlock[j]=1
  }
 }
 const jobs=nets.map((net,k)=>{
  const pool=pads.filter(a=>a.net===net),tree=[pool.shift()],tasks=[]
  while(pool.length){
   let pick,len=Infinity
   for(const a of pool)for(const b of tree){
    const l=Math.abs(a.x-b.x)+Math.abs(a.y-b.y)
    if(l<len){pick={a,b,len};len=l}
   }
   tasks.push(pick);tree.push(pick.a);pool.splice(pool.indexOf(pick.a),1)
  }
  return {net,id:k+1,tasks}
 })
 jobs.sort((a,b)=>Number(priority.includes(b.net))-Number(priority.includes(a.net))||a.tasks[0].len-b.tasks[0].len)
 for(const {net,id,tasks} of jobs){
  for(const {a,b} of tasks){
   const start=cell(a.x,a.y),goal=cell(b.x,b.y)
   dist.fill(1e8)
   const queue=[]
   function visit(i,parent,cost){
    if(cost>=dist[i]||blocked[i]&&blocked[i]!==id)return
    dist[i]=cost;prev[i]=parent
    ;(queue[cost]??=[]).push(i)
   }
   visit(start,-1,0);visit(start+size,-1,0)
   let end=-1
   search:for(let cost=0;cost<queue.length;cost++){
    if(!queue[cost])continue
    for(const i of queue[cost]){
     if(dist[i]!==cost)continue
     if(i%size===goal||trace[i]===id){end=i;break search}
     visit(i-1,i,cost+1);visit(i+1,i,cost+1)
     visit(i-w,i,cost+1);visit(i+w,i,cost+1)
     if(!viaBlock[i%size])visit(i<size?i+size:i-size,i,cost+14)
    }
   }
   if(end<0){opens.push({net,from:a.ref,to:b.ref});continue}
   const line=[]
   for(let i=end;i!==-1;i=prev[i])line.push(i)
   line.reverse()
   let points=[[a.x,a.y]]
   const flush=i=>{
    const xy=points.filter((p,j)=>!j||p[0]!==points[j-1][0]||p[1]!==points[j-1][1])
    if(xy.length>1)paths.push({net,id,layer:i<size?'F.Cu':'B.Cu',xy})
   }
   for(const [j,i] of line.entries()){
    trace[i]=id
    for(const off of [0,1,-1,w,-w]){
     mark(i+off,id)
     viaBlock[i%size+off]=1
    }
    for(const off of [w+1,w-1,-w+1,-w-1])viaBlock[i%size+off]=1
    if(!j||j===line.length-1||i-line[j-1]!==line[j+1]-i)points.push(xy(i))
    if(Math.abs(line[j+1]-i)===size){
     flush(i)
     vias.push({net,id,at:xy(i)})
     for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++){
      const k=i%size+x+y*w
      if(Math.hypot(x,y)<2){mark(k,id);mark(k+size,id)}
      if(Math.hypot(x,y)<=2)viaBlock[k]=1
     }
     points=[]
    }
   }
   if(end%size===goal)points.push([b.x,b.y])
   flush(end)
  }
 }
 if(opens.length&&!priority.length){
  const retry=motherRoute(pads,nets,opens.map(o=>o.net))
  if(retry.opens.length<opens.length)return retry
 }
 return {paths,vias,opens}
}
function motherCopper(r){
 const lines=[]
 for(const path of r.paths)for(let i=1;i<path.xy.length;i++)
  lines.push('(segment (start '+path.xy[i-1].join(' ')+') (end '+path.xy[i].join(' ')+') (width 0.25) (layer "'+path.layer+'") (net '+path.id+'))')
 for(const v of r.vias)lines.push('(via (at '+v.at.join(' ')+') (size 0.8) (drill 0.4) (layers "F.Cu" "B.Cu") (net '+v.id+'))')
 return lines.join('\n')
}
// Rebuild electrical islands from exported geometry independently of search success.
function copperAudit(pads,nets,route,minimum=.2,fieldGap=0){
 const fieldNet=net=>/^[XYZAB]_(FIELD|LED|RETURN)$/.test(net)
 let fieldMin=null
 const fieldFindings=new Map()
 const objects=[],issues=[],rows=[],power=[]
 const add=(ref,net,a,b,radius,layer='',square=false)=>{
  const obj={ref,net,a,b,radius,layer,square,field:fieldGap>0&&fieldNet(net)}
  obj.left=Math.min(a[0],b[0])-radius;obj.right=Math.max(a[0],b[0])+radius
  obj.top=Math.min(a[1],b[1])-radius;obj.bottom=Math.max(a[1],b[1])+radius
  obj.parent=obj
  objects.push(obj)
 }
 for(const a of pads)add(a.ref,a.net,[a.x,a.y],[a.x,a.y],.9,'',a.square)
 for(const v of route.vias)add('via',v.net,v.at,v.at,.4)
 let length=0
 for(const path of route.paths)for(let i=1;i<path.xy.length;i++){
  const a=path.xy[i-1],b=path.xy[i]
  add('track',path.net,a,b,(path.width??.25)/2,path.layer)
  length+=Math.hypot(a[0]-b[0],a[1]-b[1])
 }
 function root(a){while(a.parent!==a)a=a.parent;return a}
 function clearance(a,b){
  if(!a.square&&!b.square)return pcbSeparation(a.a,a.b,b.a,b.b)-a.radius-b.radius
  if(!a.square)return clearance(b,a)
  const [x,y]=a.a,r=a.radius+(b.square?b.radius:0)
  if(Math.abs(b.a[0]-x)<=r&&Math.abs(b.a[1]-y)<=r)return 0
  const q=[[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]]
  return Math.min(...q.map((c,i)=>pcbSeparation(c,q[(i+1)%4],b.a,b.b)))-(b.square?0:b.radius)
 }
 let minGap=Infinity
 for(const [i,a] of objects.entries())for(let j=0;j<i;j++){
  const b=objects[j]
  const separate=a.field!==b.field
  if(!separate&&a.layer&&b.layer&&a.layer!==b.layer)continue
  // Skip distant pairs only when they cannot change connectivity, minima or findings.
  const bound=Math.max(1e-8,minimum,minGap,separate?Math.max(fieldGap,fieldMin??Infinity):0)
  if(a.left-b.right>bound||b.left-a.right>bound||a.top-b.bottom>bound||b.top-a.bottom>bound)continue
  const gap=clearance(a,b)
  if(separate){
   fieldMin=Math.min(fieldMin??Infinity,gap)
   if(gap<fieldGap-1e-8){
    const [f,l]=a.field?[a,b]:[b,a],key=f.net+' / '+l.net
    if(!fieldFindings.has(key)||fieldFindings.get(key)[2]>gap)fieldFindings.set(key,[f.net,l.net,gap,f.ref,l.ref])
   }
   if(a.layer&&b.layer&&a.layer!==b.layer)continue
  }
  if(a.net===b.net){
   if(gap<=1e-8)root(a).parent=root(b)
  }else{
   minGap=Math.min(minGap,gap)
   if(gap<minimum-1e-8)issues.push(a.net+' and '+b.net+' violate the '+minimum+' mm copper screen.')
  }
 }
 const open=[]
 for(const net of nets){
  const group=objects.filter(a=>a.net===net),contacts=group.filter(a=>a.ref.includes('.'))
  const count=new Set(contacts.map(root)).size
  const row=[net,contacts.length,count,group.filter(a=>a.ref==='via').length,count===1?'Linked':'Open']
  rows.push(row)
  if(count!==1){open.push(net);issues.push(net+' has '+count+' separate pad groups.')}
  if(net==='VCC'||net==='GND')power.push(row)
 }
 const fieldRows=[...fieldFindings.values()]
 for(const [field,logic] of fieldRows)issues.push(field+' and '+logic+' violate the '+fieldGap+' mm projected field gap.')
 return {issues:[...new Set(issues)],rows,open,power,minGap,length,fieldMin,fieldRows}
}
function motherAudit(pads,nets,route,r){
 const {issues,rows,open,power,minGap,length}=copperAudit(pads,nets,route)
 const bypass=[],probe=[]
 const lookup=ref=>pads.find(a=>a.ref===ref)
 const avr=r.pins.length===28
 for(const [i,pin] of (avr?[7,20]:[11,32]).entries()){
  const a=lookup('U1.'+pin),b=lookup('C'+(i+1)+'.1')
  const distance=Math.hypot(a.x-b.x,a.y-b.y)
  bypass.push([a.ref,b.ref,fmt(distance)])
  if(distance>6)issues.push(b.ref+' exceeds the 6 mm placement screen.')
 }
 const expected=avr?[['RESET',1],['MOSI',17],['MISO',18],['SCK',19],['VCC',7],['GND',8]]:
  [['MCLR',1],['VCC',11],['GND',12],['PGD',40],['PGC',39]]
 expected.forEach(([role,pin],i)=>{
  const a=lookup('J2.'+(i+1)),b=lookup('U1.'+pin)
  const ok=a.net===b.net&&!open.includes(a.net)
  if(!ok)issues.push(a.ref+' does not reach '+b.ref+' for '+role+'.')
  probe.push([a.ref,role,b.ref,a.net,ok?'Linked':'Check'])
 })
 if(r.v.plan.probe!==(avr?'AVR ISP':'PIC ICSP'))issues.push('J2 differs from the chosen programmer interface.')
 if(route.opens.length)issues.push('Search left '+route.opens.length+' unresolved branches. Check all nets.')
 return {status:'Manufacturing blocked',rows,open,power,bypass,probe,minGap:fmt(minGap),length:fmt(length),vias:route.vias.length,
  issues:[...new Set([...issues,...r.issues])],limits:['Generic footprints and custom J2 order. Verify actual parts, programming isolation and mechanical fit.',
  'Track widths are illustrative. Verify rail current, voltage drop, return paths, bypass loops, thermal performance and safety circuits.',
  'Run independent schematic, layout and physical checks. Do not fabricate or connect.']}
}
function motherArt(m,net='All',face='Both'){
 const {pads,route}=m
 const show=a=>net==='All'||a.net===net
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="9 19 97 72" role="img" aria-label="Motherboard routing study" font-family="Arial,sans-serif" font-size="1.65">
 <rect x="10" y="20" width="95" height="70" rx="1" fill="#0a3b3d"/>
 ${route.paths.filter(a=>show(a)&&(face==='Both'||face===a.layer)).map(a=>`<polyline fill="none" points="${a.xy.join(' ')}" stroke="${a.layer==='F.Cu'?'#ffbf53':'#63cfff'}" stroke-width=".25"><title>${a.net} · ${a.layer}</title></polyline>`).join('')}
 ${route.vias.filter(show).map(a=>`<circle cx="${a.at[0]}" cy="${a.at[1]}" r=".3" stroke="white" stroke-width=".2"/>`).join('')}
 ${pads.map(a=>`<g opacity="${show(a)?1:.22}"><title>${a.ref} · ${a.net}</title><rect x="${a.x-.9}" y="${a.y-.9}" width="1.8" height="1.8" rx="${a.square?0:.9}" fill="#f8e1aa"/><circle cx="${a.x}" cy="${a.y}" r=".45" fill="#13344a"/></g>${a.square?'<text x="'+a.x+'" y="'+(a.y+(['Y1.1','C5.1'].includes(a.ref)?5.6:-1.7))+'" text-anchor="middle" fill="white">'+a.ref.split('.')[0]+'</text>':''}`).join('')}
 <text x="13" y="88" fill="white">TRIAL · 95 × 70 mm · DO NOT FABRICATE</text></svg>`
}
function motherReports(m){
 const a=m.audit
 return {'Trial.svg':motherArt(m),'Readiness.json':JSON.stringify(a,null,2),
 'Readiness.txt':[a.status,a.open.length+' open nets · '+a.vias+' vias · '+a.minGap+' mm minimum copper gap',...a.issues,...a.limits].join('\r\n'),
 'Connectivity.csv':csvTable([['Net','Pads','Islands','Vias','Status'],...a.rows]),
 'Bypass.csv':csvTable([['Supply','Capacitor','Pad centre distance mm'],...a.bypass]),
 'Programming.csv':csvTable([['Header','Role','MCU','Net','Status'],...a.probe])}
}
function motherPanel(m,box,table){
 const a=m.audit
 box.innerHTML='<h3>'+a.open.length+' open nets · '+a.vias+' vias · '+a.minGap+' mm minimum copper gap</h3>'+
 '<div class="fields"><label>Trace net<select id="mrNet">'+['All',...m.nets].map(n=>'<option>'+esc(n)+'</option>').join('')+'</select></label>'+
 '<label>Visible copper<select id="mrFace"><option>Both</option><option>F.Cu</option><option>B.Cu</option></select></label></div>'+
 '<div id="mrMap"></div><p>Gold · front. Blue · back. Both layers contribute to the checks below.</p>'+
 '<h3>Power and ground</h3>'+table(['Net','Pads','Islands','Vias','Status'],a.power)+
 '<h3>Bypass placement</h3>'+table(['Supply','Capacitor','Distance · mm'],a.bypass)+
 '<h3>Programming connector</h3>'+table(['Header','Role','MCU','Net','Link'],a.probe)+
 '<h3>'+a.status+'</h3>'+a.issues.concat(a.limits).map(t=>'<p>'+esc(t)+'</p>').join('')+
 '<details><summary>All connections</summary>'+table(['Net','Pads','Islands','Vias','Status'],a.rows)+'</details>'
 const draw=()=>$('#mrMap').innerHTML=motherArt(m,$('#mrNet').value,$('#mrFace').value)
 $('#mrNet').onchange=$('#mrFace').onchange=draw
 draw()
}
function motherQuad(r){
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-290 -290 580 580" style="width:100%;max-height:540px" role="img" aria-label="LQFP-48 top view" font-family="Arial,sans-serif" font-size="12">
 <rect x="-150" y="-150" width="300" height="300" rx="8" fill="#13324a"/>
 <circle cx="-133" cy="-133" r="6" fill="#ffcf7b"/>
 <text text-anchor="middle" fill="white" font-size="20">${r.part}</text><text text-anchor="middle" y="24" fill="white">LQFP-48 · Top</text>
 ${r.pins.map((a,i)=>{
  const side=Math.floor(i/12),y=(i%12-5.5)*22
  const color=a.probe?'#a64a0b':a.signal?'#006f67':'#415771'
  return `<g transform="rotate(${-90*side}) translate(-164 ${y})"><rect x="-14" y="-9" width="28" height="18" fill="${color}"/><g transform="rotate(${side>=2?180:0})"><text text-anchor="middle" y="4" fill="white">${i+1}</text><text fill="${color}" x="${side>=2?20:-20}" text-anchor="${side>=2?'start':'end'}" y="4">${[a.pin,a.signal,a.probe].filter(Boolean).join(' · ')}</text></g></g>`
 }).join('')}</svg>`
}
