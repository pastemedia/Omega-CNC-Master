// Compare deterministic, via-free studies of the external signal carrier.
const pcbOrders=['Automatic','Short first','Long first','STEP first']
function pcbRules(raw={}){
 const {order='Automatic',gap=.2}=raw
 if(!pcbOrders.includes(order)||!Number.isFinite(gap)||gap<.05||gap>3)throw Error('Choose a routing order and a gap from 0.05 to 3 mm.')
 return {order,gap}
}
function pcbDistance(p,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1]
 const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)))
 return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)
}
function pcbSeparation(a,b,c,d){
 const side=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])
 if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)return 0
 return Math.min(pcbDistance(a,c,d),pcbDistance(b,c,d),pcbDistance(c,a,b),pcbDistance(d,a,b))
}
function pcbAudit(d,r,gap){
 const shapes=[],conflicts=new Map()
 let nearest=Infinity
 // Model first pads as square outlines and other pads as circles.
 for(const h of d.headers)h.nets.forEach((net,i)=>{
  const a=carrierPad(h,i),ref=h.ref+'.'+(i+1)
  if(i)shapes.push({net,ref,a,b:a,radius:.9})
  else{
   const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>[a[0]+.9*x,a[1]+.9*y])
   corners.forEach((p,j)=>shapes.push({net,ref,a:p,b:corners[(j+1)%4],radius:0,centre:a}))
  }
 })
 let length=0
 for(const l of r.paths){
  l.mm=0
  for(let i=1;i<l.xy.length;i++){
   const a=l.xy[i-1],b=l.xy[i]
   l.mm+=Math.hypot(a[0]-b[0],a[1]-b[1])
   shapes.push({net:l.net,layer:l.layer,ref:l.pin+' track',a,b,radius:r.widthMM/2})
  }
  length+=l.mm
 }
 for(let i=0;i<shapes.length;i++){
  const a=shapes[i]
  for(let j=0;j<i;j++){
   const b=shapes[j]
   if(a.net===b.net||a.layer&&b.layer&&a.layer!==b.layer)continue
   const inside=(p,q)=>p.centre&&Math.max(Math.abs(p.centre[0]-q.a[0]),Math.abs(p.centre[1]-q.a[1]))<=.9
   const space=inside(a,b)||inside(b,a)?0:Math.max(0,pcbSeparation(a.a,a.b,b.a,b.b)-a.radius-b.radius)
   nearest=Math.min(nearest,space)
   if(space+1e-8>=gap)continue
   const key=a.ref+' / '+b.ref
   if(!conflicts.has(key)||space<conflicts.get(key).space)conflicts.set(key,{pair:key,nets:[a.net,b.net],layer:a.layer||b.layer||'Through',space})
  }
 }
 return {length,nearest,conflicts:[...conflicts.values()].sort((a,b)=>a.space-b.space)}
}
function pcbCompare(p){
 const d=checkedDesign(p),rules=pcbRules(p.boardStudio.rules)
 const trials=pcbOrders.slice(1).map(order=>{
  const route=studyRoutes(p,null,order)
  return {order,route,...pcbAudit(d,route,rules.gap)}
 })
 const rank=(a,b)=>a.conflicts.length-b.conflicts.length||a.route.open.length-b.route.open.length||a.length-b.length
 const best=trials.slice().sort(rank)[0]
 const pick=trials.find(t=>t.order===rules.order)||best
 return {trials,pick,best,d,rules}
}
function pcbSummary(t){
 return [t.order,t.route.paths.length,t.route.open.length,t.conflicts.length,fmt(t.nearest),fmt(t.length)]
}
function pcbBranches(m){
 const {route}=m.pick
 return [...route.paths,...route.open].map(l=>[l.net,'J1.'+(1+m.d.headers[0].nets.indexOf(l.net)),l.pin,l.layer||'Open',l.mm==null?'':fmt(l.mm)])
}
function pcbRails(r){
 return r.power.map(a=>[a.rail,a.volts??'',a.load??'',a.limit??'',a.required==null?'':fmt(a.required),a.status==='Missing rating'?'':fmt(a.limit-a.required),a.watts==null?'':fmt(a.watts),a.status])
}
function pcbPackage(p,r){
 const m=pcbCompare(p),t=m.pick
 return {'Carrier.kicad_pro':'{}','Study.kicad_pro':'{}',...carrierPCB(p,true),'Omega.kicad_sym':carrierSchematic(p,true),
 'fp-lib-table':'(fp_lib_table (version 7) (lib (name "Omega")(type "KiCad")(uri "${KIPRJMOD}/Omega.pretty")(options "")(descr "Signal carrier study")))',
 'sym-lib-table':'(sym_lib_table (version 7) (lib (name "Omega")(type "KiCad")(uri "${KIPRJMOD}/Omega.kicad_sym")(options "")(descr "Signal carrier study")))',
 'Study.kicad_pcb':studyPCB(p,t.route),'Study.svg':studySVG(m.d,t.route),
 'Strategies.csv':csvTable([['Order','Drawn','Open','Gap findings','Closest mm','Branch total mm'],...m.trials.map(pcbSummary)]),
 'Branches.csv':csvTable([['Net','Root','Branch','Layer','Added mm'],...pcbBranches(m)]),
 'Spacing.csv':csvTable([['Pair','Net A','Net B','Layer','Gap mm','Target mm'],...t.conflicts.map(x=>[x.pair,...x.nets,x.layer,fmt(x.space),m.rules.gap])]),
 'Rails.csv':csvTable([['Rail','V','Load A','Available A','Required A','Spare A','Required W','Status'],...pcbRails(r)]),
 'Study.json':JSON.stringify({rules:m.rules,selected:t.order,recommended:m.best.order,...t},null,2)}
}
function pcbPanel(m,canvas){
 const box=$('#mbResults'),t=m.pick
 const table=(head,rows)=>'<div class="cabTable"><table><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 box.innerHTML='<h3>'+esc(t.order)+' · '+t.route.open.length+' open · '+t.conflicts.length+' gap findings</h3>'+
 table(['Order','Done','Open','Gaps','Min mm','Sum mm'],m.trials.map(pcbSummary))+
 '<p>Automatic selects '+m.best.order+' by gap findings, then open branches, then total length. Changing the gap checks the drafts again. It does not widen tracks.</p>'+
 '<label>Trace net<select id="mbNet">'+['All',...m.d.headers[0].nets].map(n=>'<option>'+esc(n)+'</option>').join('')+'</select></label>'+
 '<label>Visible copper<select id="mbFace"><option>All</option><option>F.Cu</option><option>B.Cu</option></select></label>'+
 '<div id="mbBranches"></div><p>Added length stops at the first shared junction. Open branches appear dashed on both views.</p>'+
 (t.conflicts.length?'<h3>Closest pairs</h3>'+table(['Pair','Layer','Gap mm'],t.conflicts.slice(0,12).map(c=>[c.pair,c.layer,fmt(c.space)]))+'See Spacing.csv for all pairs.':'')
 const draw=()=>{
  const net=$('#mbNet').value,layer=$('#mbFace').value
  const show=l=>net==='All'||net===l.net
  canvas.innerHTML=studySVG(m.d,{paths:t.route.paths.filter(show),open:t.route.open.filter(show)},layer)
  $('#mbBranches').innerHTML=table(['Root','Branch','Layer','Added mm'],pcbBranches(m).filter(([n,,,face])=>(net==='All'||n===net)&&(face==='Open'||layer==='All'||face===layer)).map(row=>row.slice(1)))
 }
 $('#mbNet').onchange=$('#mbFace').onchange=draw
 draw()
}
// Move axis headers together, preserving their pad order and the MCU location.
function pcbShift(p){
 const baseline=pcbCompare(p)
 let best=baseline.pick,choice=null
 for(const dy of [-6,6,-12,12]){
  const q=structuredClone(p)
  for(const part of q.carrier.parts.slice(1))part.y=fmt(part.y+dy)
  if(q.carrier.parts.some(a=>a.y<0||a.y>160)||design(q).issues.length)continue
  const t=pcbCompare(q).pick
  if(t.conflicts.length>best.conflicts.length||t.route.open.length>best.route.open.length)continue
  if(t.conflicts.length===best.conflicts.length&&t.route.open.length===best.route.open.length&&t.length>=best.length)continue
  best=t
  choice={dy,carrier:q.carrier}
 }
 return choice
}
