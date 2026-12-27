// Ordered by stable template number. Each entry describes one processing station.
const operations={
 CNC:'Cut Route Route Route Route Route Route Carve Cut Route Cut Cut Cut Cut Mill Drill Engrave Groove Engrave Cut',
 LAS:'Cut Engrave Cut Mark Engrave Mark Mark Engrave Cut Cut Cut Cut Cut Cut Perforate',
 SIG:'Plot Plot Plot Cut Cut Cut Cut Bend Bend Bend Polish Drill Cut Groove Trim Punch Weld Laminate Laminate Cut Cut Cut Cut Cut Print+Cut',
 PRT:'Print Print Print Print Print Print Expose Punch Bend Print Print Print Print Print Print Print Print Print Print Print Print Print Print Print Print Code Print Number Foil Embellish',
 PAP:'Cut Cut Position Trim Trim Cut Slit Slit Cut Slit+Rewind Jog Count Feed Stack Drill Round Cut Perforate Score Score+Cut Score Cut Punch Cut Strip',
 BND:'Fold Fold Fold Fold Score+Fold Fold Collate Gather Stitch Stitch Stitch Fold+Stitch+Trim Bind Bind Bind Sew Bind Bind Bind Punch Assemble Encase Round Press Trim Rule+Fold+Stitch Rule Bind Assemble Gather+Bind+Trim',
 PKG:'Score+Cut Cut Score+Cut Score+Cut+Fold Slot Print+Slot+Cut Fold+Glue Stitch Assemble Groove Groove Glue Wrap Patch Fold+Glue Form Fold+Glue Form Form Form Cut Corrugate Laminate Glue Pack Form Form Form Seal Wrap Erect Seal Strap Cut Score+Cut',
 LBL:'Cut Cut Kiss-cut Kiss-cut Cut Slit Rewind Inspect Apply Print+Apply Stamp Laminate Laminate Coat Coat Foil Emboss Deboss Cut Strip'
}
function station(id){
 const [g,i]=id.split('-')
 return operations[g].split(' ')[+i-1].split('+')
}
function recipe(id){
 const ops=station(id)
 return [...new Set(['Load','Register',...ops,'Eject','Count'])]
}
const programSteps=[...new Set([...Object.values(operations).join(' ').split(/[ +]/),'Load','Register','Eject','Stop','Wait for sensor','Delay','If sensor','End if','Repeat','End repeat'])]
const extra={
 registration:false,maxFeed:0,travelX:0,travelY:0,travelZ:0,diameter:0,side:'Centre',passDepth:1,cutDepth:1,
 tool:'Custom',delay:500,timeout:3000,repeat:2,sensor:'On',grain:'Free',gripper:0,
 foldType:'Accordion',shorten:0,signature:16,creep:0,duplex:'Single sided',glue:0,
 allowance:0,mediaCost:0,setupCost:0,rate:0,minutes:0,waste:0,markup:0,currency:'INR',
 stockCount:0,outline:[],roles:[],paths:[],layout:'Grid',pins:'',thickness:3
}
function checkExtras(p){
 const choices={side:['Centre','Inside','Outside'],sensor:['On','Off'],grain:['Free','Fixed'],
 layout:['Grid','Mixed rows'],foldType:['Accordion','Roll'],duplex:['Single sided','Work and turn','Work and tumble'],
 controller:['Unspecified','GRBL 1.1'],currency:['INR','USD','EUR','GBP']}
 for(const [key,list] of Object.entries(choices))if(!list.includes(p[key]))throw Error('Invalid '+key)
 for(const [key,def] of Object.entries(extra))if(typeof def==='number'&&(p[key]<0||p[key]>1e8))throw Error('Check '+key)
 if(!Array.isArray(p.outline)||p.outline.length>200||p.outline.join('').length>250000||p.outline.some(x=>typeof x!=='string'||x.length>50000))throw Error('Invalid vector data')
 checkArtwork(p)
 if(!Number.isInteger(p.repeat)||p.repeat<1||p.repeat>100||!Number.isInteger(p.delay)||p.delay>60000||!Number.isInteger(p.timeout)||p.timeout<1||p.timeout>60000)throw Error('Check repeat count and timer settings')
}
function envelope(p){
 let x=p.travelX,y=p.travelY
 if(p.limits.trim()){
  const m=p.limits.trim().match(/^(\d+(?:\.\d+)?)\s*(?:mm)?\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:mm)?$/i)
  if(!m||+m[1]<=0||+m[2]<=0)throw Error('Use X × Y mm in legacy limits or clear it after entering numeric travel.')
  x=Math.min(x||Infinity,+m[1]);y=Math.min(y||Infinity,+m[2])
 }
 if(x&&p.W>x||y&&p.H>y)throw Error('Stock exceeds machine travel. Check X and Y in Equipment record.')
 return [x,y]
}
// Build a bounded instruction list for the simulator, training firmware and PLC preview.
function compileCycle(p){
 validate(p)
 const blocks=[],pairs=new Map(),allowed=new Set([...station(p.id),'Load','Register','Feed','Eject','Count','Inspect','Stop','Wait for sensor','Delay','If sensor','End if','Repeat','End repeat'])
 p.sequence.forEach((op,i)=>{
  if(!allowed.has(op))throw Error(op+' is incompatible with '+p.id)
  if(op==='Repeat'||op==='If sensor')blocks.push(i)
  if(op==='End repeat'||op==='End if'){
   const start=blocks.pop()
   if(p.sequence[start]!== (op==='End repeat'?'Repeat':'If sensor'))throw Error('Unmatched '+op)
   pairs.set(i,start);pairs.set(start,i)
  }
 })
 if(blocks.length)throw Error('Close all loops and conditions')
 const events=[],loops=new Map()
 let count=0,elapsed=0
 for(let i=0;i<p.sequence.length;i++){
  if(events.length>=1000)throw Error('Cycle exceeds 1,000 simulated steps')
  const op=p.sequence[i],fault=op==='Wait for sensor'&&p.sensor==='Off'
  elapsed+=fault?p.timeout:op==='Delay'?p.delay:0
  if(op==='Count')count++
  events.push({index:i,op,count,elapsed,fault})
  if(op==='Stop'||fault)break
  if(op==='If sensor'&&p.sensor==='Off')i=pairs.get(i)
  if(op==='Repeat')loops.set(i,p.repeat)
  if(op==='End repeat'){
   const start=pairs.get(i),n=loops.get(start)-1
   loops.set(start,n)
   if(n>0)i=start
  }
 }
 return events
}
function motionCycle(p){
 const events=compileCycle(p)
 if(events.some(e=>e.fault||e.op==='Stop'))throw Error('Cycle stopped or timed out. No motion generated.')
 const ops=station(p.id)
 const action=ops[ops.length-1]
 const order=events.map(e=>e.op)
 if(!order.includes(action))throw Error('No active '+action+' operation in the cycle')
 if(order.includes('Register')&&order.indexOf('Register')>order.indexOf(action)||order.includes('Eject')&&order.indexOf('Eject')<order.lastIndexOf(action))throw Error('Check registration, processing and ejection order')
 return events
}
function polyArea(pts){
 if(pts.length<4||pts.at(-1)[0]!==pts[0][0]||pts.at(-1)[1]!==pts[0][1])return null
 const clip=pts.slice(0,-1).map(([x,y])=>({X:Math.round(x*1e6),Y:Math.round(y*1e6)}))
 const polygons=ClipperLib.Clipper.SimplifyPolygon(clip,ClipperLib.PolyFillType.pftEvenOdd)
 return Math.abs(polygons.reduce((s,a)=>s+ClipperLib.Clipper.Area(a),0))/1e12
}
function area(p,k){
 if(k==='path'){
  if(p.shape==='Artwork'){
   const ratio=artworkArea(p.paths)
   return ratio===null?null:ratio*p.w*p.h
  }
  if(p.shape==='Ellipse')return Math.PI*p.w*p.h/4
  if(p.shape==='Polyline'){
   const f=polyArea(p.points)
   return f===null?null:f*p.w*p.h
  }
 }
 if(k==='box')return 2*(p.w+p.depth)*(p.h+2*p.depth)+p.h*p.tab
 return p.w*p.h
}
function mixed(p,w,h,r){
 const W=p.W-2*p.m,H=p.H-2*p.m,g=p.gap
 const cols=a=>Math.floor((W+g)/(a+g))
 const max=Math.floor((H+g)/(h+g))
 if(max>5000)return r
 let best=r.n,u,v
 for(let i=1;i<=max;i++){
  const j=Math.floor((H+g-i*(h+g))/(w+g))
  const n=i*cols(w)+j*cols(h)
  if(n>best){best=n;u=i;v=j}
 }
 if(!u||best>5000)return best>5000?{n:best}:r
 const slots=[]
 for(let i=0;i<u+v;i++){
  const rot=i>=u,a=rot?h:w,b=rot?w:h
  for(let j=0;j<cols(a);j++)slots.push({x:p.m+j*(a+g),y:p.m+Math.min(u,i)*(h+g)+Math.max(0,i-u)*(w+g),a,b,rot})
 }
 return {n:best,slots}
}
function slot(p,r,i){
 if(r.slots)return r.slots[i]
 const x0=r.k==='print'&&p.duplex==='Work and turn'?(p.W-r.nx*(r.a+p.gap)+p.gap)/2:p.m
 const y0=r.k==='print'&&p.duplex==='Work and tumble'?(p.H-r.ny*(r.b+p.gap)+p.gap)/2:p.m
 return {x:x0+i%r.nx*(r.a+p.gap),y:y0+Math.floor(i/r.nx)*(r.b+p.gap),a:r.a,b:r.b,rot:r.rot}
}
function camPaths(p,r){
 const paths=contours(p,r)
 if(p.side==='Centre'||!p.diameter)return paths
 if(p.shape==='Artwork')throw Error('Grouped artwork requires centreline review. Offset each outline separately in CAD.')
 if(p.diameter>Math.min(p.w,p.h))throw Error('Tool is too large')
 const result=paths.map(pts=>{
  if(pts[0].join()!==pts.at(-1).join())throw Error('Offset needs closed contours')
  const co=new ClipperLib.ClipperOffset(2,10),out=[]
  co.AddPath(pts.slice(0,-1).map(([x,y])=>({X:Math.round(x*1000),Y:Math.round(y*1000)})),ClipperLib.JoinType.jtRound,ClipperLib.EndType.etClosedPolygon)
  co.Execute(out,(p.side==='Outside'?1:-1)*p.diameter*500)
  if(out.length!==1||out[0].length<3)throw Error('Offset collapsed or split the contour')
  return [...out[0],out[0][0]].map(({X,Y})=>[X/1000,Y/1000])
 })
 return result
}
function motion(p,r=plan(p)){
 const events=motionCycle(p),paths=camPaths(p,r)
 if(p.id==='CNC-002'&&(!p.thickness||p.cutDepth>p.thickness))throw Error('Depth exceeds stock thickness')
 const repeats=events.filter(e=>e.op===station(p.id).at(-1)).length
 const passes=p.id==='CNC-002'?Math.ceil(p.cutDepth/p.passDepth):1
 if(!Number.isFinite(passes)||passes<1||passes>100||p.id==='CNC-002'&&p.travelZ&&p.cutDepth>p.travelZ)throw Error('Check depth, pass count and Z travel')
 if(p.maxFeed&&p.feed>p.maxFeed)throw Error('Feed exceeds configured maximum')
 if(!(p.feed>=1&&p.feed<=10000))throw Error('Feed must be 1–10,000 mm/min')
 const count=paths.reduce((n,a)=>n+a.length,0)
 if(count*repeats*passes>150000)throw Error('Reduce copies, repeats or passes')
 const radius=p.diameter/2
 if(Math.min(p.q,r.n)>1&&p.gap+1e-6<(p.side==='Outside'?2:p.side==='Inside'?0:1)*p.diameter)throw Error('Increase gap for the selected tool')
 let length=0
 for(const pts of paths)pts.forEach(([x,y],i)=>{
  if(!Number.isFinite(x+y)||x<radius||y<radius||x>p.W-radius||y>p.H-radius)throw Error('Tool exceeds stock. Increase margin.')
  if(i)length+=Math.hypot(x-pts[i-1][0],y-pts[i-1][1])
 })
 return {events,paths,passes,repeats,minutes:length*passes*repeats/p.feed+events.at(-1).elapsed/60000}
}
function quote(p,r){
 const units=r.n?Math.ceil(p.q/r.n):p.q
 const stock=Math.ceil(units*(1+p.waste/100))
 const cost=p.setupCost+stock*p.mediaCost+p.minutes*p.rate/60
 return {stock,cost,total:cost*(1+p.markup/100),short:Math.max(0,stock-p.stockCount)}
}
function signatureNotes(p){
 if(![4,8,12,16,24,32].includes(p.signature))throw Error('Unsupported signature size')
 const n=Math.ceil(p.pages/p.signature)
 return [n+' signatures of '+p.signature+' pages · '+(n*p.signature-p.pages)+' blank pages · max creep '+fmt(p.creep*(p.signature/4-1))+' mm']
}
function signatureCSV(p){
 plan(p)
 const s=p.signature,rows=['Signature,Sheet,Front left,Front right,Back left,Back right,Creep mm']
 const num=v=>v<=p.pages?v:'Blank'
 for(let i=0;i<p.pages;i+=s)for(let j=0;j<s/4;j++){
  const a=i+2*j+1,b=i+s-2*j
  rows.push([1+i/s,j+1,num(b),num(a),num(a+1),num(b-1),fmt(j*p.creep)].join(','))
 }
 return rows.join('\r\n')
}
