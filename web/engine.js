const baseURL='https://www.summa.com/en-int/cutters/'
const refs=[
...['60','120','140','160'].map((n,i)=>['SIG-001','Summa S1D'+n,[590,1235,1385,1580][i],50000,baseURL+'vinyl-cutters/s1d-drag-cutters/s1d60']),
...['1612','1625','1625 CF','1832','3220','3232'].flatMap((n,i)=>['SIG-004','PKG-001'].map(id=>[id,'Summa F'+n,[1600,1600,1600,1840,3270,3270][i],[1200,2500,2500,3200,2100,3200][i],baseURL+'flatbed-cutters/f-series/f1612'])),
['CNC-002','Carbide 3D Shapeoko 5.1 Pro',0,0,'https://www.shapeoko.com'],
['LAS-001','Epilog Fusion Maker 17000 series',0,0,'https://www.epiloglaser.com/laser-machines/fusion-maker/']]
const byID=id=>library.find(t=>t.id===id)
const types={guillotine:'Cut plan',fold:'Fold plan',book:'Book block',print:'Imposition',path:'Contour',box:'Carton net',sheet:'Sheet layout',reference:'Job ticket'}
function kind({id,g,name}){
 if(/^PAP-00[123]$/.test(id))return 'guillotine'
 if(/^BND-00[1-6]$/.test(id))return 'fold'
 if(/^BND-01[345]$/.test(id))return 'book'
 if(/^PKG-00[134]$/.test(id))return 'box'
 if(g==='PRT'&&!/plate|numbering|coding|stamping|embellishment/i.test(name))return 'print'
 if(g==='CNC'||g==='LAS'||/plotter|cutter|print-and-cut/.test(name))return 'path'
 if(/slitter|trimmer|sheet cutting/.test(name))return 'sheet'
 return 'reference'
}
const boards={'Uno R3 · ATmega328P':'AVR ISP / USBasp or serial bootloader','Mega 2560':'AVR ISP','ESP32':'UART / esptool','STM32':'SWD / ST-LINK','RP2040':'USB UF2 / SWD','PIC':'ICSP / PICkit','Teensy':'Teensy Loader','PLC / OEM':'Manufacturer engineering software'}
const steps=programSteps
function defaults(id){
 const t=byID(id),k=kind(t)
 
 return {...extra,id,name:t.name,model:'',material:({SIG:'Vinyl',PAP:'Paper',PRT:'Coated stock',CNC:'Plywood',LAS:'Card',BND:'Paper',PKG:'Paperboard',LBL:'Label stock'})[t.g],W:900,H:640,w:210,h:297,m:5,gap:k==='guillotine'?0:4,q:100,rotate:true,shape:'Rectangle',panels:3,pages:128,caliper:0.1,depth:50,tab:15,bleed:0,feed:300,notes:'',intent:'Existing machine',board:Object.keys(boards)[0],axes:3,sequence:recipe(id),points:[],controller:'Unspecified',revision:'',inputs:'',outputs:'',make:'',machineModel:'',manual:'',firmware:'',drives:'',limits:'',maintenance:''}
}
function validate(p){
 if(!p||!byID(p.id))throw Error('Unknown machine type')
 const r=defaults(p.id)
 for(const [key,val] of Object.entries(r)){
 let v=p[key]===undefined&&Object.hasOwn(extra,key)?extra[key]:p[key]
 if(typeof v!==typeof val||typeof v==='string'&&v.length>2000||typeof v==='number'&&!Number.isFinite(v))throw Error('Invalid '+key)
 r[key]=v
 }
 if(!['Existing machine','Upgrade machine','New machine'].includes(r.intent))throw Error('Invalid workflow')
 if(!r.name.trim()||r.name.length>100||!Object.hasOwn(boards,r.board)||!['Rectangle','Ellipse','Polyline'].includes(r.shape)||!Array.isArray(r.sequence)||!r.sequence.length||r.sequence.length>60||r.sequence.some(x=>!steps.includes(x))||!Array.isArray(r.points)||r.points.length>2500||r.points.some(pt=>!Array.isArray(pt)||pt.length!==2||!pt.every(v=>Number.isFinite(v)&&v>=0&&v<=1)))throw Error('Check project fields')
 checkExtras(r)
 if(r.model&&!refs.some(([id,n])=>id===r.id&&n===r.model))throw Error('Unknown model')
 return r
}
function plan(p){
 p=validate(p)
 envelope(p)
 let {W,H,w,h,m,q,gap,panels,pages,caliper,depth,tab,bleed}=p,k=kind(byID(p.id))
 const source=refs.find(([id,n])=>p.id===id&&p.model===n)
 if(source?.[2]&&(W>source[2]||H>source[3]))throw Error('Stock exceeds the published working area')
 if(!Number.isInteger(q)||q<1||q>1e7||![W,H].every(v=>v>=1&&v<=100000)||![2,3,4,5].includes(p.axes))throw Error('Check dimensions, axes and whole quantity')
 if(k==='reference')return {k,metrics:[['Quantity',q],['Steps',p.sequence.length]],notes:['Station operations · '+station(p.id).join(' → ')]}
 if(k==='fold'){
 if(!Number.isInteger(panels)||panels<2||panels>12)throw Error('Select 2–12 panels')
 const shorten=p.foldType==='Roll'?p.shorten:0
 const panel=(W+shorten)/panels
 if(shorten>=panel)throw Error('Tuck allowance exceeds panel width')
 return {k,panel,metrics:[['Panel width',fmt(panel)+' mm'],['Last panel',fmt(panel-shorten)+' mm'],['Folds',panels-1]],notes:[p.foldType+' · fold positions from left (mm) — '+Array.from({length:panels-1},(_,i)=>fmt(panel*(i+1))).join(', '),'Check fold direction and stock thickness.']}
 }
 if(k==='book'){
 if(!Number.isInteger(pages)||pages<2||pages>10000||pages%2||caliper<=0||caliper>5)throw Error('Enter an even page count and valid leaf caliper')
 let spine=pages/2*caliper+p.glue
 return {k,metrics:[['Spine',fmt(spine)+' mm'],['Cover width',fmt(2*W+spine+2*p.allowance)+' mm']],notes:['Includes glue and hinge allowances, excludes bleed.',...signatureNotes(p)],spine}
 }
 if(![w,h].every(n=>n>=1&&n<=100000)||m<0||gap<0||m*2>=Math.min(W,H))throw Error('Check piece size, gap and margins')
 if(k==='box'){
 if(depth<1||tab<1||tab>=w)throw Error('Check carton depth and glue tab')
 w=2*(w+depth)+tab; h+=2*depth
 }
 if(k==='print'){
 if(p.registration&&bleed<2)throw Error('Trim marks need at least 2 mm bleed')
 if(bleed<0||bleed>Math.min(w,h)/2)throw Error('Check bleed')
 w+=2*bleed;h+=2*bleed;H-=p.gripper*(p.duplex==='Work and tumble'?2:1);if(H<=0)throw Error('Check gripper allowance')
 }
 if(k==='path'&&p.shape==='Polyline'&&p.points.length<2)throw Error('Import a polyline first')
 const fit=(a,b)=>{
  let nx=Math.floor((W-2*m+gap)/(a+gap)),ny=Math.floor((H-2*m+gap)/(b+gap))
  if(k==='print'&&p.duplex==='Work and turn')nx-=nx%2
  if(k==='print'&&p.duplex==='Work and tumble')ny-=ny%2
  return {nx,ny,a,b,n:nx*ny}
 }
 let r=fit(w,h),alt=fit(h,w)
 if(p.rotate&&p.grain==='Free'){
  if(alt.n>r.n)r={...alt,rot:true}
  if(p.layout==='Mixed rows'&&k==='path')r=mixed(p,w,h,r)
 }
 if(r.n<=0)throw Error('Piece does not fit inside the stock margins')
 if(r.n>5000)throw Error('Use a smaller sheet for layouts above 5,000 pieces')
 const notes=[r.slots?'Mixed row orientations':r.rot?'Rotate pieces 90°':'Original orientation']
 if(k==='print'){
  notes.push(p.duplex+' · '+p.gripper+' mm reserved along '+(p.duplex==='Work and tumble'?'both gripper edges':'bottom edge'))
  if(p.duplex!=='Single sided'){
   const split=p.duplex==='Work and turn'?r.nx:r.ny
   if(split%2)throw Error('Duplex split requires an even '+(p.duplex==='Work and turn'?'column':'row')+' count')
   notes.push('Opposing positions share fronts and backs. Check press-specific registration.')
  }
 }
 if(k==='guillotine'){
 let lines=(n,d)=>Array.from({length:n},(_,i)=>[m+i*(d+gap),m+i*(d+gap)+d]).flat().filter((v,i,l)=>v!==l[i-1]).map(fmt).join(', ')
 notes.push('1. Strip boundaries from top (mm) — '+lines(r.ny,r.b),'2. Rotate strips 90° and trim at boundaries measured from original left (mm) — '+lines(r.nx,r.a),'Reference edges only. Confirm clamp clearances and actual back-gauge settings.')
 }
 const piece=area(p,k),sheets=Math.ceil(q/r.n)
 notes.push('Last sheet · '+(q-(sheets-1)*r.n)+' pieces')
 return {...r,k,notes,metrics:[['Per sheet',r.n],['Sheets',sheets],['Area used',piece===null?'Open path':fmt(100*Math.min(r.n,q)*piece/(W*p.H))+'%']]}
}
function fmt(v){return Number(v.toFixed(3))}
function contours(p,r){
 let shape=p.shape==='Polyline'?p.points:p.shape==='Ellipse'?Array.from({length:65},(_,i)=>[(1+Math.cos(i*Math.PI/32))/2,(1+Math.sin(i*Math.PI/32))/2]):[[0,0],[1,0],[1,1],[0,1],[0,0]]
 if(shape.length*Math.min(r.n,p.q)>120000)throw Error('Reduce the number of points or copies')
 return Array.from({length:Math.min(p.q,r.n)},(_,i)=>{
  const t=slot(p,r,i)
  return shape.map(([x,y])=>[fmt(t.x+t.a*(t.rot?1-y:x)),fmt(t.y+t.b*(t.rot?x:y))])
 })
}
function dryRun(p){
 const r=plan(p)
 if(!['CNC-002','LAS-001'].includes(p.id)||p.model||p.controller!=='GRBL 1.1')throw Error('Select a generic GRBL profile')
 if(!envelope(p).every(Boolean))throw Error('Enter measured X and Y travel')
 const {events,paths,passes}=motion(p,r)
 const lines=['(SIMULATION ONLY - XY motion - no tool - lower left origin)','G21 G90 G17 G94','M5 M9']
 for(const e of events){
  lines.push('('+e.op+')')
  if(e.op==='Delay')lines.push('G4 P'+p.delay/1000)
  if(e.op!==station(p.id).at(-1))continue
  for(const path of paths)for(let n=1;n<=passes;n++){
   lines.push('(Pass '+n+' of '+passes+')')
   path.forEach(([x,y],i)=>lines.push((i?'G1':'G0')+' X'+x+' Y'+fmt(p.H-y)+(i===1?' F'+fmt(p.feed):'')))
  }
 }
 return [...lines,'M5','M2'].join('\n')
}
function parseXY(s){
 if(s.trimStart().startsWith('<')){
 if(!/^\s*(?:<\?xml[^>]*>\s*)?<svg\b[^>]*>\s*<(polyline|polygon)\b[^>]*\/?>\s*(?:<\/\1>\s*)?<\/svg>\s*$/i.test(s)||/transform\s*=|style\s*=/i.test(s))throw Error('Use one untransformed SVG polygon or polyline')
 const ns=s.match(/\bpoints\s*=\s*["']([^"']+)["']/i)?.[1].trim().split(/[\s,]+/).map(Number)
 if(!ns||ns.length%2||ns.length>4998)throw Error('Invalid polygon')
 const a=Array.from({length:ns.length/2},(_,i)=>ns.slice(i*2,i*2+2))
 if(/<polygon\b/i.test(s))a.push(a[0])
 return a
 }
 if(/LWPOLYLINE/i.test(s)){
 const arr=s.trim().split(/\r?\n/).map(x=>x.trim()),pairs=[]
 for(let i=0;i<arr.length;i+=2)pairs.push([arr[i],arr[i+1]])
 const start=pairs.findIndex(([k,v])=>k==='0'&&v==='ENTITIES')
 const sub=pairs.slice(pairs.findIndex(([k,v])=>k==='2'&&v==='ENTITIES')+1)
 const end=sub.findIndex(([k,v])=>k==='0'&&v==='ENDSEC')
 const rows=sub.slice(0,end)
 if(start>=0||end<0||rows.filter(([k])=>k==='0').length!==1||rows[0][1]!=='LWPOLYLINE'||rows.some(([k,v])=>['42','38','210','220'].includes(k)&&+v!==0||k==='230'&&+v!==1))throw Error('Use one flat, straight-segment DXF LWPOLYLINE')
 const x=rows.filter(([k])=>k==='10'),y=rows.filter(([k])=>k==='20')
 if(x.length!==y.length||x.length<2)throw Error('Missing coordinates')
 const pts=x.map(([,v],i)=>[Number(v),-Number(y[i][1])])
 if(Number(rows.find(([k])=>k==='70')?.[1])&1)pts.push(pts[0])
 return pts
 }
 return s.trim().split(/\r?\n/).map(l=>l.split(',').map(x=>x.trim()?Number(x):NaN))
}
