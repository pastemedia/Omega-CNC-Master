// Generic pad patterns only. Physical housings and ratings need independent review.
const carrierLibrary=[
 {name:'Pin strip',pitch:2.54,drill:.9,id:'Header'},
 {name:'Wire landing',pitch:3.5,drill:1,id:'Wire350'},
 {name:'Wire landing',pitch:3.96,drill:1.1,id:'Wire396'}
]
function carrierPattern(h){return carrierLibrary[h.pattern??0]}
function carrierFootprint(h){return 'Omega:'+carrierPattern(h).id+'_'+h.nets.length+(h.across?'_Right':'')}
function carrierBOM(d){
 return ['Ref,Function,Pattern,Pins,Pitch mm,Drill mm,Pad mm,Orientation,Footprint',...d.headers.map(h=>{
  const a=carrierPattern(h)
  return [h.ref,h.value,a.name,h.nets.length,a.pitch,a.drill,1.8,h.across?'Right':'Down',carrierFootprint(h)].join(',')
 })].join('\r\n')
}
// Two independent half-millimetre grids. A branch stays on one layer.
// Through holes connect layers. Join shared nets at existing path vertices.
function studyRoutes(p,priority=null,order="Short first"){
 const d=checkedDesign(p),c=d.carrier
 if(!c)throw Error('Place the carrier first')
 const w=Math.floor(2*c.width)+1,h=Math.floor(2*c.height)+1,size=w*h
 const index=([x,y])=>Math.round((y-5)*2)*w+Math.round((x-5)*2)
 const point=i=>[5+(i%w)/2,5+Math.floor(i/w)/2]
 const grid=[new Int16Array(size),new Int16Array(size)]
 const trunk=d.headers[0],paths=[],open=[],tasks=[]
 const queue=new Int32Array(size),parent=new Int32Array(size)
 for(let i=0;i<size;i++){
  const [x,y]=point(i)
  if(Math.min(x-5,y-5,c.width+5-x,c.height+5-y)<1||c.holes.some(([a,b])=>Math.hypot(x-a,y-b)<3.5))grid[0][i]=grid[1][i]=-1
 }
 // Reserve rectangular pad envelopes, including the square first pad.
 for(const header of d.headers)header.nets.forEach((net,j)=>{
  const a=carrierPad(header,j),id=trunk.nets.indexOf(net)+1
  for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
   const i=index(a)+dx+dy*w,[x,y]=point(i)
   if(Math.max(Math.abs(x-a[0]),Math.abs(y-a[1]))>1.35)continue
   for(const plane of grid)plane[i]=plane[i]&&plane[i]!==id?-1:id
  }
  if(header!==trunk)tasks.push({id,net,a,b:carrierPad(trunk,id-1),pin:header.ref+'.'+(j+1)})
 })
 const trees=grid.map(()=>new Map())
 function search(layer,{id,a,b}){
  const plane=grid[layer],start=index(a),end=index(b),tree=trees[layer].get(id)
  parent.fill(-1)
  queue[0]=start;parent[start]=start
  let tail=1
  for(let head=0;head<tail;head++){
   const i=queue[head]
   if(i===end||tree?.has(i)){
    const cells=[i]
    while(cells.at(-1)!==start)cells.push(parent[cells.at(-1)])
    return cells.reverse()
   }
   for(const n of [i+1,i-1,i+w,i-w]){
    if(parent[n]!==-1||plane[n]&&plane[n]!==id)continue
    parent[n]=i;queue[tail++]=n
   }
  }
 }
 // Short branches first. Choose the shortest free face for each branch.
 const length=t=>Math.abs(t.a[0]-t.b[0])+Math.abs(t.a[1]-t.b[1])
 tasks.sort((a,b)=>Number(!!priority?.has(b.pin))-Number(!!priority?.has(a.pin))||
  (order==='STEP first'?Number(b.net.endsWith('_STEP'))-Number(a.net.endsWith('_STEP')):0)||
  (order==='Long first'?-1:1)*(length(a)-length(b)))
 for(const task of tasks){
  const {id,net,a,b,pin}=task
  const front=search(0,task),back=search(1,task)
  const layer=front&&(!back||front.length<=back.length)?0:1,cells=layer?back:front
  if(!cells){open.push({pin,net,a,b});continue}
  const tree=trees[layer].get(id)||new Set()
  trees[layer].set(id,tree)
  const points=[a]
  cells.forEach((i,j)=>{
   tree.add(i)
   for(const offset of [0,1,-1,w,-w]){
    const k=i+offset,v=grid[layer][k]
    grid[layer][k]=v&&v!==id?-1:id
   }
   if(!j||j===cells.length-1||i-cells[j-1]!==cells[j+1]-i)points.push(point(i))
  })
  if(cells.at(-1)===index(b))points.push(b)
  const xy=points.filter((q,i)=>!i||q.some((v,k)=>v!==points[i-1][k]))
  paths.push({pin,net,id,layer:layer?'B.Cu':'F.Cu',xy})
 }
 if(open.length&&!priority){
  const retry=studyRoutes(p,new Set(open.map(t=>t.pin)),order)
  if(retry.open.length<open.length)return retry
 }
 const issues=carrierBudget(p,c).filter(r=>r.status!=='Within entered budget').map(r=>r.rail+' supply · '+r.status)
 const enable=enableAudit(c)
 if(enable.issue)issues.push(enable.issue)
 if(!p.components)issues.push('Complete Driver & sensor setup for voltage and timing checks.')
 else try{issues.push(...componentReview(p,p.components).issues)}catch(e){issues.push(e.message)}
 if(open.length)issues.push(open.length+' open connections. Move or rotate headers and retry.')
 const blockers=['Verify actual footprints, mating parts and enclosure fit.','Complete independent KiCad DRC, electrical review and bench validation.','No protection, isolation or power circuitry. Do not fabricate or connect.']
 return {status:'Manufacturing blocked',widthMM:.25,enable,paths,open,issues,blockers}
}
function studyPCB(p,r){
 const lines=[]
 for(const path of r.paths)for(let i=1;i<path.xy.length;i++){
  lines.push('(segment (start '+path.xy[i-1].join(' ')+') (end '+path.xy[i].join(' ')+') (width '+r.widthMM+') (layer "'+path.layer+'") (net '+path.id+'))')
 }
 return carrierPCB(p).slice(0,-1)+lines.join('\n')+'\n)'
}
function studySVG(d,r,filter='All'){
 const base=carrierDrawing(d).replace('UNROUTED','ROUTING STUDY')
 const lines=r.paths.filter(a=>filter==='All'||a.layer===filter).map(a=>'<polyline points="'+a.xy.map(q=>q.join(',')).join(' ')+'" fill="none" stroke="'+(a.layer==='F.Cu'?'#ffb64f':'#65cfff')+'" stroke-width=".32"><title>'+a.pin+' · '+a.net+' · '+a.layer+'</title></polyline>').join('')
 const air=r.open.map(a=>'<line x1="'+a.a[0]+'" y1="'+a.a[1]+'" x2="'+a.b[0]+'" y2="'+a.b[1]+'" stroke="#ff8894" stroke-width=".35" stroke-dasharray="1 .8"><title>'+a.pin+' · '+a.net+' open</title></line>').join('')
 return base.replace('</svg>',lines+air+'</svg>')
}
function enableAudit(c){
 const loads=c.parts.slice(1).map(a=>a.enableMA)
 const limit=c.parts[0].enableMA
 if(!limit||loads.some(x=>!x))return {issue:'Enter the MCU enable current limit and each drive input load in mA.'}
 const total=fmt(loads.reduce((s,x)=>s+x,0))
 return {total,limit,issue:total>limit?'Shared ENABLE load exceeds the entered pin limit.':''}
}
function routingPanel(){
 return '<div class="panel"><div class="spread"><h3>Signal routing study</h3><button class="primary" id="cb_run">Study routes</button></div><p>Try both copper layers at 0.25 mm width. Recalculate after edits. Placement files above always omit tracks.</p><div id="cb_result"></div></div>'
}
function showRoutes(p,d,el){
 const r=studyRoutes(p),box=el('result')
 box.innerHTML='<h3>'+r.paths.length+' of '+(r.paths.length+r.open.length)+' connections drawn · '+r.open.length+' open</h3><div class="row"><select aria-label="Copper layer" id="cb_layer"><option>All</option><option>F.Cu</option><option>B.Cu</option></select>Orange · front &nbsp; Blue · back &nbsp; Pink dashed · open</div><div id="cb_map"></div><h3 class="bad">'+r.status+'</h3>'+
 [...(r.enable.total?['Shared ENABLE · '+r.enable.total+' mA of '+r.enable.limit+' mA']:[]),...r.open.map(a=>a.pin+' · '+a.net+' open'),...r.issues,...r.blockers].map(s=>'<p>'+esc(s)+'</p>').join('')+
 '<div class="row"><button id="cb_tracks">KiCad track draft</button><button id="cb_layers">Layer SVG</button><button id="cb_bom">Connector BOM</button><button id="cb_review">Review JSON</button></div>'
 const draw=()=>studySVG(d,r,el('layer').value)
 el('layer').onchange=()=>el('map').innerHTML=draw()
 el('layer').onchange()
 el('tracks').onclick=()=>download('OmegaCarrier-study.kicad_pcb',studyPCB(p,r))
 el('layers').onclick=()=>download('Copper.svg',draw(),'image/svg+xml')
 el('bom').onclick=()=>download('Connectors.csv',carrierBOM(d),'text/csv')
 el('review').onclick=()=>download('Routing.json',JSON.stringify({...r,board:d.name,carrier:p.carrier,harness:connectorTable(p)},null,2),'application/json')
}
