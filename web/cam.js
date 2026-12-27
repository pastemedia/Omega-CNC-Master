// Geometry is in sheet mm, top left. Post-processors convert to bottom left.
const camDefaults={
 hatchPitch:1,hatchAxis:'Horizontal',strategy:'Profile',camLayer:'All',order:'Inside first',direction:'As drawn',
 stepOver:45,clearance:3,plunge:100,rapid:1800,tabCount:0,tabWidth:5,tabHeight:1,
 keepX:0,keepY:0,keepW:0,keepH:0,sheetIndex:1
}
const toolBank={
 'Custom':{diameter:0},
 '1 mm end mill':{diameter:1},'3 mm end mill':{diameter:3},'6 mm end mill':{diameter:6},
 '3 mm drill':{diameter:3},'5 mm drill':{diameter:5},'0.5 mm engraving tip':{diameter:.5},
 '0.2 mm kerf':{diameter:.2},'0.4 mm blade':{diameter:.4}
}
const postNames=['Unspecified','GRBL 1.1','GRBL 1.1 XYZ','LinuxCNC XYZ','HP-GL review']
const mill=p=>['CNC-002','CNC-015','CNC-016'].includes(p.id)
function posts(p){
 if(p.model)return ['Unspecified']
 if(mill(p))return postNames.slice(0,4)
 if(p.id==='LAS-001')return postNames.slice(0,2)
 if(p.id==='SIG-001')return [postNames[0],postNames[4]]
 return [postNames[0]]
}
function camControls(p){
 return {strategy:mill(p)?['Profile','Pocket','Drill','Engrave','Hatch']:['Profile','Engrave','Hatch'],hatchAxis:['Horizontal','Vertical'],
 camLayer:['All','Cut','Score','Engrave'],order:['Inside first','Nearest eligible','Drawing order'],direction:['As drawn','Clockwise','Counterclockwise']}
}
function validateCam(p){
 if(!Object.hasOwn(toolBank,p.tool))throw Error('Unknown tool preset')
 for(const [key,options] of Object.entries(camControls(p)))if(!options.includes(p[key]))throw Error('Unsupported '+key+' for this machine')
 if(!Number.isInteger(p.sheetIndex)||p.sheetIndex<1)throw Error('Use a positive whole sheet number')
 if(!Number.isInteger(p.tabCount)||p.tabCount>24)throw Error('Use 0–24 holding tabs')
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const closed=a=>a.length>=4&&dist(a[0],a.at(-1))<.0001
const asInt=([x,y])=>({X:Math.round(x*1000),Y:Math.round(y*1000)})
function offsetRings(paths,delta){
 const offset=new ClipperLib.ClipperOffset(2,10),out=[]
 offset.AddPaths(paths,ClipperLib.JoinType.jtRound,ClipperLib.EndType.etClosedPolygon)
 offset.Execute(out,Math.round(delta*1000))
 return out
}
function realRing(pts){return [...pts,pts[0]].map(v=>[v.X/1000,v.Y/1000])}
function sheetJob(p,r){
 const n=Math.ceil(p.q/r.n)
 if(p.sheetIndex>n)throw Error('Choose sheet 1–'+n)
 return {...p,q:Math.min(r.n,p.q-(p.sheetIndex-1)*r.n)}
}
function pocketRings(p,items){
 if(p.diameter<.01||p.stepOver<5||p.stepOver>70)throw Error('Pocket needs a cutter and 5–70% stepover')
 if(items.some(e=>!closed(e.line)||e.layer!=='Cut'))throw Error('Pocket requires closed Cut paths. Select the Cut layer.')
 const polygons=items.map(e=>e.line.slice(0,-1).map(asInt))
 const region=ClipperLib.Clipper.SimplifyPolygons(polygons,ClipperLib.PolyFillType.pftEvenOdd)
 if(!region.length||region.length!==polygons.length)throw Error('Use separate, simple pocket boundaries')
 const result=[]
 let nodes=0
 for(let i=0;i<500;i++){
  const rings=offsetRings(region,-p.diameter*(.5+i*p.stepOver/100))
  if(i===0&&rings.length<region.length)throw Error('Cutter too large for a pocket or island clearance')
  if(!rings.length){
   if(!result.length)throw Error('No pocket fits this cutter')
   return result.reverse()
  }
  for(const ring of rings){
   nodes+=ring.length
   if(nodes>120000||result.length>=4000)throw Error('Pocket too dense. Increase cutter diameter or stepover.')
   result.push({line:realRing(ring),layer:'Cut',rank:i,copy:items[0].copy})
  }
 }
 throw Error('Pocket exceeds 500 rings. Increase stepover.')
}
function centreDrill(p,item){
 const line=item.line
 if(!closed(line)||item.layer!=='Cut'||line.length<9||p.diameter<.01)throw Error('Drill requires circular Cut contours and a drill diameter')
 const x=line.map(pt=>pt[0]),y=line.map(pt=>pt[1])
 const centre=[fmt((Math.min(...x)+Math.max(...x))/2),fmt((Math.min(...y)+Math.max(...y))/2)]
 const radius=dist(centre,line[0])
 if(line.some(pt=>Math.abs(dist(pt,centre)-radius)>Math.max(.05,radius*.005))||Math.abs(2*radius-p.diameter)>.1)throw Error('Use circles matching the drill diameter within 0.1 mm')
 return {...item,line:[centre,centre]}
}
function bounds(line){
 let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity
 for(const [a,b] of line){x=Math.min(x,a);X=Math.max(X,a);y=Math.min(y,b);Y=Math.max(Y,b)}
 return {x,y,X,Y}
}
function rankPaths(items){
 // Only compare contours belonging to the same nested part.
 const rings=items.filter(a=>a.layer==='Cut'&&closed(a.line))
 for(const a of rings){
  a.bounds=bounds(a.line);a.polygon=a.line.slice(0,-1).map(asInt)
 }
 for(const a of items){
  if(!rings.includes(a)){a.rank=1000;continue}
  const u=a.bounds
  for(const b of rings){
   const v=b.bounds
   if(a===b||u.x<v.x||u.y<v.y||u.X>v.X||u.Y>v.Y)continue
   if(ClipperLib.Clipper.PointInPolygon(a.polygon[0],b.polygon)===1)a.rank++
  }
 }
}
function preparePart(p,items){
 if(p.strategy==='Hatch')return hatchLines(p,items)
 if(p.strategy==='Pocket')return pocketRings(p,items)
 if(p.strategy==='Drill')return items.map(a=>centreDrill(p,a))
 rankPaths(items)
 for(const item of items){
  if(p.strategy==='Profile'&&p.side!=='Centre'&&p.diameter>0&&item.layer==='Cut'){
   if(!item.polygon)throw Error('Offsets require closed Cut contours')
   // Opposite sides for nested cutouts and the outside contour.
   const sign=(p.side==='Outside'?1:-1)*(item.rank%2?-1:1)
   const expanded=offsetRings([item.polygon],sign*p.diameter/2)
   if(expanded.length!==1||expanded[0].length<3)throw Error('Offset collapsed or split an outline. Select a smaller tool.')
   item.line=realRing(expanded[0])
  }
  delete item.polygon
 }
 return items
}
function arrange(p,items){
 for(const item of items){
  if(closed(item.line)&&p.direction!=='As drawn'){
   const clockwise=ClipperLib.Clipper.Area(item.line.slice(0,-1).map(asInt))>0
   if(clockwise!==(p.direction==='Clockwise'))item.line.reverse()
  }
 }
 if(p.order==='Drawing order'||p.strategy==='Pocket'||p.strategy==='Hatch')return items
 items.sort((a,b)=>b.rank-a.rank)
 if(p.order==='Inside first')return items
 if(items.length>2000)throw Error('Nearest ordering supports up to 2,000 paths. Select Inside first.')
 let prev=[0,p.H]
 // Keep deeper contours ahead of enclosing ones, then choose the closest entry.
 for(let i=0;i<items.length;i++){
  let pick=i,best=Infinity
  for(let j=i;j<items.length&&items[j].rank===items[i].rank;j++){
   const d=dist(prev,items[j].line[0])
   if(d<best){pick=j;best=d}
  }
  ;[items[i],items[pick]]=[items[pick],items[i]]
  prev=items[i].line.at(-1)
 }
 return items
}
function camGeometry(p,r){
 const sub=sheetJob(p,r),raw=contours(sub,r)
 const stride=p.shape==='Artwork'?p.paths.length:1
 const all=[]
 let nodes=0
 for(let i=0;i<raw.length;i+=stride){
  const items=raw.slice(i,i+stride).map((line,j)=>({line,layer:layerAt(p,j),rank:0,copy:i/stride+1})).filter(a=>p.camLayer==='All'||p.camLayer===a.layer)
  if(!items.length)throw Error('No contours on this layer')
  for(const item of preparePart(p,items)){
   nodes+=item.line.length
   if(nodes>120000||all.length>=6000)throw Error('Reduce the number of paths or parts per sheet')
   all.push(item)
  }
 }
 return arrange(p,all)
}
function guardCam(p,r){
 if(r.k!=='path')throw Error('Select a contour machine for CAM')
 if(p.feed<1||p.feed>10000||p.rapid<1||p.rapid>100000)throw Error('Check feed and rapid rates')
 if(p.maxFeed&&p.feed>p.maxFeed)throw Error('Feed exceeds configured maximum')
 if(p.diameter>1000||p.diameter>0&&p.diameter<.001)throw Error('Check tool diameter')
 if(p.strategy!=='Profile'&&p.side!=='Centre')throw Error('Choose Centre for this strategy')
 if(p.strategy==='Profile'&&p.side!=='Centre'&&!p.diameter)throw Error('Set a diameter or kerf for compensation')
 if(mill(p)){
  if(p.axes<3||p.plunge<1||p.plunge>10000||p.maxFeed&&p.plunge>p.maxFeed)throw Error('Check Z axis and plunge rate')
  if(p.clearance<.001||p.clearance>1000||p.cutDepth<.001||p.cutDepth>p.thickness||p.passDepth<.001||Math.ceil(p.cutDepth/p.passDepth)>100)throw Error('Check stock, depth, clearance and stepdown (100 passes maximum)')
  if(p.travelZ&&p.clearance+p.cutDepth>p.travelZ)throw Error('Z travel must cover clearance plus cut depth')
 }
 if(p.tabCount&&(!mill(p)||p.strategy!=='Profile'||p.tabHeight<=0||p.tabHeight>=p.thickness||p.tabWidth<.01||p.cutDepth<=p.thickness-p.tabHeight))throw Error('Tabs need a router profile deep enough to reach the tab height')
 if((p.keepW||p.keepH)&&(!p.keepW||!p.keepH||p.keepX+p.keepW>p.W||p.keepY+p.keepH>p.H))throw Error('Place the rectangular exclusion zone inside the sheet')
 const parts=sheetJob(p,r).q
 if(parts>1&&p.gap+1e-6<(p.side==='Outside'?2:p.side==='Inside'||p.strategy==='Pocket'?0:1)*p.diameter)throw Error('Increase gap for the selected tool')
}
// Slab intersection catches segments crossing the zone even when both endpoints are outside.
function crossesZone(p,a,b){
 if(!p.keepW)return false
 const rad=p.diameter/2
 let lo=0,hi=1
 for(const [k,min,max] of [[0,p.keepX-rad,p.keepX+p.keepW+rad],[1,p.keepY-rad,p.keepY+p.keepH+rad]]){
  const d=b[k]-a[k]
  if(!d){if(a[k]<min||a[k]>max)return false;continue}
  const x=(min-a[k])/d,y=(max-a[k])/d
  lo=Math.max(lo,Math.min(x,y));hi=Math.min(hi,Math.max(x,y))
  if(lo>hi)return false
 }
 return true
}
function withTabs(p,item){
 const a=item.line
 if(!p.tabCount||item.layer!=='Cut'||item.rank!==0)return a.map(point=>({point}))
 const lengths=a.map((b,i)=>i?dist(b,a[i-1]):0),total=lengths.reduce((s,d)=>s+d,0)
 const pitch=total/p.tabCount,width=p.tabWidth+p.diameter
 if(width>=pitch)throw Error('Reduce tab width or count')
 const edges=Array.from({length:p.tabCount},(_,i)=>[(i+.5)*pitch-width/2,(i+.5)*pitch+width/2]).flat()
 const run=[{point:a[0]}]
 let at=0,on=false
 for(let i=1;i<a.length;i++){
  const n=lengths[i]
  if(!n)continue
  while(edges.length&&edges[0]<=at+n){
   const t=(edges.shift()-at)/n
   const point=a[i].map((v,j)=>fmt(a[i-1][j]+(v-a[i-1][j])*t))
   run.push({point,on});on=!on;run.push({point,on})
  }
  run.push({point:a[i],on});at+=n
 }
 return run
}
function motion(p,r=plan(p)){
 const events=motionCycle(p)
 guardCam(p,r)
 const items=camGeometry(p,r),paths=items.map(a=>a.line)
 const repeats=events.filter(e=>e.op===station(p.id).at(-1)).length
 const passes=mill(p)?Math.ceil(p.cutDepth/p.passDepth):1
 if(p.tabCount&&!items.some(a=>a.layer==='Cut'&&a.rank===0))throw Error('Tabs require a closed outer Cut contour')
 if(items.reduce((n,a)=>n+a.line.length+4+4*p.tabCount,0)*repeats*passes>150000)throw Error('Reduce copies, repeats, tabs or passes')
 const radius=p.diameter/2
 const rapidZ=mill(p)?fmt(p.clearance):0
 const moves=[],stats={cut:0,rapid:0,vertical:0}
 let here=[0,p.H],height=rapidZ,minutes=0
 function move(kind,point,z,feed,index,pass){
  const [x,y]=point
  if(!Number.isFinite(x+y+z)||x<radius-1e-6||y<radius-1e-6||x>p.W-radius+1e-6||y>p.H-radius+1e-6)throw Error('Tool exceeds stock. Increase margin or reduce diameter.')
  if(crossesZone(p,here,point))throw Error('Path '+(index+1)+' crosses the exclusion zone during '+kind)
  const len=dist(here,point),rise=Math.abs(z-height),duration=(len+rise)/feed
  stats.vertical+=rise
  stats[kind==='rapid'?'rapid':'cut']+=len
  minutes+=duration
  moves.push({kind,x,y,z,feed,index,pass,minutes})
  here=point;height=z
 }
 const patterns=items.map(item=>withTabs(p,item))
 for(const event of events){
  if(event.op==='Delay'){minutes+=p.delay/60000;moves.push({kind:'delay',ms:p.delay,minutes});continue}
  if(event.op!==station(p.id).at(-1))continue
  for(const [index,run] of patterns.entries()){
   for(let pass=1;pass<=passes;pass++){
    const z=mill(p)?-fmt(Math.min(p.cutDepth,p.passDepth*pass)):0
    move('rapid',run[0].point,rapidZ,p.rapid,index,pass)
    if(mill(p))move('plunge',run[0].point,z,p.plunge,index,pass)
    if(p.strategy!=='Drill')for(let j=1;j<run.length;j++){
     const {point,on}=run[j]
     const depth=on?Math.max(z,-fmt(p.thickness-p.tabHeight)):z
     if(depth!==height)move('tab',here,depth,p.plunge,index,pass)
     if(dist(here,point))move(on&&depth>z?'bridge':'cut',point,depth,p.feed,index,pass)
    }
    if(mill(p))move('retract',here,rapidZ,p.rapid,index,pass)
   }
  }
 }
 return {events,items,paths,passes,repeats,minutes,stats,moves}
}
function dryRun(p){return formatSimulation(p,motion(p))}
function formatSimulation(p,m,checkOnly=false){
 if(!posts(p).includes(p.controller)||p.controller==='Unspecified')throw Error('Select a supported generic simulation post')
 if(!envelope(p).every(Boolean))throw Error('Enter measured X and Y travel')
 const xyz=p.controller.endsWith('XYZ'),linux=p.controller==='LinuxCNC XYZ'
 if(xyz&&!p.travelZ)throw Error('Enter measured Z travel for XYZ simulation')
 if(new Set(m.items.map(a=>a.layer)).size>1)throw Error('Mixed operations are for SVG and DXF review only. Select one layer.')
 if(m.items[0].layer!=='Cut'&&!['Engrave','Hatch'].includes(p.strategy))throw Error('Use Engrave or Hatch for non-cut layers.')
 if(!xyz&&(p.tabCount||['Drill','Pocket'].includes(p.strategy)||mill(p)&&p.strategy==='Hatch'))throw Error('Select an XYZ post for tabs, mill hatching, pockets or drilling')
 if(p.controller==='HP-GL review'){
  if(m.moves.some(v=>v.kind==='delay'))throw Error('HP-GL cannot represent a delay')
  if(Math.max(p.W,p.H)*40>32767)throw Error('Sheet exceeds this HP-GL review range')
  if(checkOnly)return
  return ['IN;PA;',...m.moves.map(v=>(v.kind==='rapid'?'PU':'PD')+Math.round(v.x*40)+','+Math.round((p.H-v.y)*40)+';'),'PU;'].join('\n')
 }
 if(checkOnly)return
 const lines=['(SIMULATION ONLY - tool off - millimetres - lower left origin)','G21 G90 G17 G94','M5 M9']
 if(linux)lines.push('G40 G49 G80','G61')
 if(xyz)lines.push('G0 Z'+fmt(p.clearance))
 for(const v of m.moves){
  if(v.kind==='delay'){lines.push('G4 P'+v.ms/1000);continue}
  if(v.kind==='rapid')lines.push('(Path '+(v.index+1)+' pass '+v.pass+')','G0 X'+v.x+' Y'+fmt(p.H-v.y))
  else if(v.kind==='cut'||v.kind==='bridge')lines.push('G1 X'+v.x+' Y'+fmt(p.H-v.y)+' F'+fmt(v.feed))
  else if(xyz)lines.push(v.kind==='retract'?'G0 Z'+v.z:'G1 Z'+v.z+' F'+fmt(v.feed))
 }
 return [...lines,'M5',linux?'M30':'M2'].join('\n')
}
// Common time cursor for the CAM timeline and projected tool head in the 3D view.
function sampleMove(p,m,f){
 const t=m.minutes*Math.max(0,Math.min(1,f))
 let lo=0,hi=m.moves.length-1
 while(lo<hi){const mid=(lo+hi)>>1;if(m.moves[mid].minutes>=t)hi=mid;else lo=mid+1}
 const move=m.moves[lo],start=lo?m.moves[lo-1].minutes:0
 let prior=lo-1
 while(prior>=0&&m.moves[prior].kind==='delay')prior--
 const a=m.moves[prior]||{x:0,y:p.H,z:mill(p)?p.clearance:0}
 const b=move.kind==='delay'?a:move
 const step=move.minutes===start?1:Math.max(0,Math.min(1,(t-start)/(move.minutes-start)))
 const [x,y,z]=['x','y','z'].map(k=>fmt(a[k]+(b[k]-a[k])*step))
 return {move,x,y,z,index:lo}
}
// Strip fill on an inward offset region. Each gap becomes a rapid, never a cut link.
function hatchLines(p,items){
 if(items.some(a=>!closed(a.line)))throw Error('Hatch fill requires closed outlines')
 if(p.hatchPitch<.01||p.hatchPitch>1000)throw Error('Use a hatch pitch from 0.01 to 1,000 mm')
 if(new Set(items.map(a=>a.layer)).size>1)throw Error('Choose one layer for hatch fill')
 const polygons=items.map(a=>a.line.slice(0,-1).map(asInt))
 const region=ClipperLib.Clipper.SimplifyPolygons(polygons,ClipperLib.PolyFillType.pftEvenOdd)
 const inset=p.diameter?offsetRings(region,-p.diameter/2):region
 if(!inset.length||inset.length<region.length)throw Error('Tool too wide for one or more fill regions')
 const vertical=p.hatchAxis==='Vertical'
 const rings=inset.map(poly=>poly.map(({X,Y})=>vertical?[Y,X]:[X,Y]))
 const ys=rings.flat().map(pt=>pt[1])
 const low=Math.min(...ys),high=Math.max(...ys),pitch=Math.round(p.hatchPitch*1000)
 const count=Math.max(1,Math.ceil((high-low)/pitch))
 if(count>6000||count*ys.length>5000000)throw Error('Increase hatch pitch or simplify geometry')
 const paths=[]
 for(let i=0;i<count;i++){
  const y=(low+high+(2*i-count+1)*pitch)/2
  const xs=[]
  for(const ring of rings){
   for(let j=0;j<ring.length;j++){
    const [x1,y1]=ring[j],[x2,y2]=ring[(j+1)%ring.length]
    if((y1>y)!==(y2>y))xs.push(x1+(x2-x1)*(y-y1)/(y2-y1))
   }
  }
  xs.sort((a,b)=>i%2?b-a:a-b)
  if(xs.length%2)throw Error('Unpaired hatch intersections')
  for(let j=0;j<xs.length;j+=2){
   const line=xs.slice(j,j+2).map(x=>(vertical?[y,x]:[x,y]).map(n=>Math.round(n)/1000))
   if(dist(...line)>.001)paths.push({line,layer:items[0].layer,rank:0,copy:items[0].copy})
   if(paths.length>6000)throw Error('Increase hatch pitch')
  }
 }
 if(!paths.length)throw Error('No fill strokes. Reduce hatch pitch.')
 return paths
}

// An operation owns only its cutting parameters. Stock, fixtures, sheet,
// sequence and machine limits are read from the current job every time.
const opFields=['strategy','camLayer','tool','diameter','feed','plunge','rapid','side','order','direction','cutDepth','passDepth','clearance','stepOver','hatchPitch','hatchAxis','tabCount','tabWidth','tabHeight']
function takeOperation(p){
 return Object.fromEntries(opFields.map(k=>[k,p[k]]))
}
function checkOperations(p){
 if(!Array.isArray(p.operations)||p.operations.length>12)throw Error('Use at most 12 operations')
 for(const op of p.operations){
  if(!op||typeof op!=='object'||Object.keys(op).length!==opFields.length||
   opFields.some(k=>!Object.hasOwn(op,k)||typeof op[k]!==typeof p[k]||
   typeof op[k]==='number'&&(!Number.isFinite(op[k])||op[k]<0||op[k]>1e8))||
   !Object.hasOwn(toolBank,op.tool)||!['Inside','Outside','Centre'].includes(op.side))throw Error('Invalid CAM operation')
  validateCam({...p,...op})
 }
}
function operationJob(p,op){
 const next=validate({...p,...takeOperation(op),operations:[]})
 if(next.camLayer==='All'){
  const layers=new Set(next.shape==='Artwork'?next.paths.map(v=>v.layer):['Cut'])
  if(layers.size!==1)throw Error('Choose one CAM layer for each operation')
  next.camLayer=[...layers][0]
 }
 if(next.camLayer!=='Cut'&&!['Engrave','Hatch'].includes(next.strategy))throw Error('Use Engrave or Hatch on this layer')
 return next
}
function operationPlan(p,includePosts=false){
 checkOperations(p)
 if(!p.operations.length)throw Error('Add a CAM operation first')
 let minutes=0,moves=0,changes=0,previous
 const rows=p.operations.map((op,i)=>{
  try{
   const q=operationJob(p,op)
   const m=motion(q)
   moves+=m.moves.length
   if(moves>250000)throw Error('Reduce total moves to 250,000 or fewer')
   const change=!!previous&&(previous.tool!==q.tool||previous.diameter!==q.diameter)
   if(change)changes++
   previous=q
   const start=minutes
   minutes+=m.minutes
   return {number:i+1,settings:takeOperation(q),change,start,minutes:m.minutes,paths:m.paths.length,passes:m.passes,stats:m.stats,
    ...(includePosts?{simulation:formatSimulation(q,m)}:{})}
  }catch(e){throw Error('Operation '+(i+1)+' — '+e.message)}
 })
 return {sheet:p.sheetIndex,minutes,moves,changes,rows}
}
