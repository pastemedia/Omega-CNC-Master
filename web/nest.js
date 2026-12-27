// Work in integer micrometres. All candidate placements are checked against
// the original polygons, including containment and edge-to-edge clearance.
const nestUnits=v=>Math.round(v*1000)
function nestPart(p,q=p.q){
 if(kind(byID(p.id))!=='path'||![p.w,p.h].every(n=>n>=1&&n<=100000))throw Error('Choose a contour job with valid piece dimensions')
 const lines=contours({...p,m:0,q:1},{n:1,nx:1,a:p.w,b:p.h,rot:false})
 if(lines.length!==1||layerAt(p,0)!=='Cut'||!closed(lines[0]))throw Error('Use one closed Cut outline without holes or marks')
 const points=lines[0].slice(0,-1).map(pt=>pt.map(nestUnits))
 const x=Math.min(...points.map(v=>v[0])),y=Math.min(...points.map(v=>v[1]))
 return {name:p.name,q,free:p.rotate&&p.grain==='Free',material:p.material,thickness:p.thickness,points:points.map(([a,b])=>[a-x,b-y])}
}
function nestCross([x,y],[a,b],[c,d]){return (a-x)*(d-y)-(b-y)*(c-x)}
function nestDistance([x,y],[a,b],[c,d]){
 const u=c-a,v=d-b,t=Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/(u*u+v*v)))
 return (x-a-t*u)**2+(y-b-t*v)**2
}
function nestNear(a,b,c,d,g){
 if(nestCross(a,b,c)*nestCross(a,b,d)<0&&nestCross(c,d,a)*nestCross(c,d,b)<0)return true
 return Math.min(nestDistance(a,c,d),nestDistance(b,c,d),nestDistance(c,a,b),nestDistance(d,a,b))<g*g
}
function nestArea(pts){
 return Math.abs(pts.reduce((n,[x,y],i)=>n+x*pts[(i+1)%pts.length][1]-y*pts[(i+1)%pts.length][0],0))/2e6
}
function checkNest(p){
 const {batch,stockSizes}=p
 if(!Array.isArray(batch)||batch.length>16||!Array.isArray(stockSizes)||stockSizes.length>8)throw Error('Use up to 16 part types and 8 stock sizes')
 for(const s of stockSizes){
  if(!s||![s.w,s.h].every(n=>Number.isFinite(n)&&n>=1&&n<=100000)||!Number.isInteger(s.qty)||s.qty<1||s.qty>500||!Number.isFinite(s.cost)||s.cost<0||s.cost>1e8)throw Error('Check sheet dimensions, count and cost')
 }
 for(const part of batch){
  const a=part?.points
  if(!Array.isArray(a)||a.length<3||a.length>128||a.some(pt=>!Array.isArray(pt)||pt.length!==2||pt.some(n=>!Number.isInteger(n)||n<0||n>1e8))||
   typeof part.name!=='string'||part.name.length>100||typeof part.free!=='boolean'||typeof part.material!=='string'||!Number.isFinite(part.thickness)||!Number.isInteger(part.q)||part.q<1||part.q>500)throw Error('Use 1–500 copies and 3–128 vertices per part')
  if(nestArea(a)<.001||[0,1].some(k=>Math.min(...a.map(v=>v[k]))!==0))throw Error('Invalid part area or origin')
  for(let i=0;i<a.length;i++){
   const b=a[(i+1)%a.length],c=a[(i+2)%a.length]
   if(!dist(a[i],b)||!nestCross(a[i],b,c)&&((a[i][0]-b[0])*(c[0]-b[0])+(a[i][1]-b[1])*(c[1]-b[1]))>0)throw Error('Remove duplicate or reversing edges')
   for(let j=i+2;j<a.length;j++)if((i||j!==a.length-1)&&nestNear(a[i],b,a[j],a[(j+1)%a.length],.1))throw Error('Remove self-intersections from the part')
  }
 }
}
function nestInside([x,y],pts){
 let inside=false
 for(let i=0,j=pts.length-1;i<pts.length;j=i++){
  const [a,b]=pts[i],[c,d]=pts[j]
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside
 }
 return inside
}
function nestOverlap(a,b,g){
 if(a.x+a.w+g<=b.x||b.x+b.w+g<=a.x||a.y+a.h+g<=b.y||b.y+b.h+g<=a.y)return false
 const P=a.pts,Q=b.pts
 return nestInside(P[0],Q)||nestInside(Q[0],P)||P.some((v,i)=>Q.some((u,j)=>nestNear(v,P[(i+1)%P.length],u,Q[(j+1)%Q.length],g)))
}
function nestVariants(part,fixed){
 let pts=part.points
 const list=[]
 for(let i=0;i<(fixed||!part.free?1:4);i++){
  const w=Math.max(...pts.map(v=>v[0])),h=Math.max(...pts.map(v=>v[1]))
  list.push({pts,w,h,angle:i*90})
  pts=pts.map(([x,y])=>[h-y,x])
 }
 return list
}
function nestFit(sheet,variants,m,g,budget){
 let best
 for(const v of variants){
  const X=nestUnits(sheet.w)-m-v.w,Y=nestUnits(sheet.h)-m-v.h
  if(X<m||Y<m)continue
  const seen=new Set()
  function tryAt(x,y){
   if(--budget.left<0)throw Error('Nesting search limit reached. Split the batch or simplify outlines.')
   if(x<m||y<m||x>X||y>Y||best&&(y>best.y||y===best.y&&x>=best.x))return
   const key=x+','+y
   if(seen.has(key))return
   seen.add(key)
   const candidate={...v,x,y,pts:v.pts.map(([a,b])=>[a+x,b+y])}
   if(!sheet.items.some(b=>{
    if(candidate.x+candidate.w+g<=b.x||b.x+b.w+g<=candidate.x||candidate.y+candidate.h+g<=b.y||b.y+b.h+g<=candidate.y)return false
    budget.left-=Math.ceil(candidate.pts.length*b.pts.length/8)
    return nestOverlap(candidate,b,g)
   }))best=candidate
  }
  tryAt(m,m)
  if(best?.x===m&&best.y===m)break
  for(const b of sheet.items){
   tryAt(b.x+b.w+g,b.y);tryAt(b.x,b.y+b.h+g)
   tryAt(m,b.y+b.h+g);tryAt(b.x+b.w+g,m)
   // Align outline vertices to find placements in concave recesses.
   if((v.pts.length!==4||b.pts.length!==4||nestArea(v.pts)!==v.w*v.h/1e6||nestArea(b.pts)!==b.w*b.h/1e6)&&v.pts.length*b.pts.length<=256)for(const [x,y] of b.pts)for(const [a,c] of v.pts){
    for(const d of [-g,g]){
     tryAt(x-a+d,y-c);tryAt(x-a,y-c+d);tryAt(x-a+d,y-c+g);tryAt(x-a+d,y-c-g)
    }
   }
  }
 }
 return best
}
function nestPlan(p){
 checkNest(p)
 if(!p.batch.length||!p.stockSizes.length)throw Error('Add a part and an available sheet size first')
 if(!Number.isFinite(p.gap)||p.gap<.01||p.gap>100000||!Number.isFinite(p.m)||p.m<0||p.m>100000)throw Error('Use a nonnegative margin and a gap of at least 0.01 mm')
 if(p.batch.some(v=>v.material!==p.material||v.thickness!==p.thickness))throw Error('Use matching material and thickness for the whole batch')
 const count=p.batch.reduce((n,b)=>n+b.q,0)
 if(count>500)throw Error('Split batches above 500 pieces')
 const m=Math.ceil(p.m*1000),g=Math.ceil(p.gap*1000),budget={left:5000000}
 const parts=p.batch.map((b,id)=>({id,area:nestArea(b.points),variants:nestVariants(b,p.grain==='Fixed'),q:b.q}))
 const stock=p.stockSizes.filter(s=>{
  try{checkStock({...p,W:s.w,H:s.h});return true}catch{return false}
 }).map((s,id)=>({...s,id,area:s.w*s.h}))
 if(!stock.length)throw Error('No stock within machine limits. Check model, travel and equipment record.')
 const priced=stock.every(s=>s.cost>0)
 const runs=[]
 for(const mode of ['Small sheets','Large sheets','Best rate']){
  const order=stock.slice().sort((a,b)=>mode==='Small sheets'?a.area-b.area:mode==='Large sheets'?b.area-a.area:a.cost/a.area-b.cost/b.area)
  const sheets=[],left=stock.map(s=>s.qty)
  let failed=false
  for(const part of parts.slice().sort((a,b)=>mode==='Best rate'?Math.max(b.variants[0].w,b.variants[0].h)-Math.max(a.variants[0].w,a.variants[0].h):b.area-a.area)){
   for(let n=0;n<part.q;n++){
    let fit,sheet
    for(const s of sheets){
     fit=nestFit(s,part.variants,m,g,budget)
     if(fit){sheet=s;break}
    }
    if(!fit)for(const s of order){
     if(!left[s.id])continue
     const fresh={...s,items:[],used:0}
     fit=nestFit(fresh,part.variants,m,g,budget)
     if(fit){sheet=fresh;left[s.id]--;sheets.push(sheet);break}
    }
    if(!fit){failed=true;break}
    sheet.items.push({...fit,id:part.id});sheet.used+=part.area
   }
   if(failed)break
  }
  if(!failed){
   const sum=k=>sheets.reduce((n,s)=>n+s[k],0)
   runs.push({mode,excluded:p.stockSizes.length-stock.length,sheets,count,priced,cost:sum('cost'),used:sum('used'),area:sum('area')})
  }
 }
 if(!runs.length)throw Error('No layout found. Check sheet counts, part size, grain, gap and margins.')
 return runs.sort((a,b)=>(priced?a.cost-b.cost:0)||a.area-b.area||a.sheets.length-b.sheets)[0]
}

function changeBatch(key,list){
 safe(()=>{
  const next=validate({...job,[key]:list})
  job=next;markDirty();editor()
 })
}
function addNestPart(p){
 if(p.material!==job.material||p.thickness!==job.thickness)throw Error('Match the job material and thickness first')
 const part=nestPart(p,$('#nestCount').valueAsNumber)
 changeBatch('batch',[...job.batch,part])
}
function importNestPart(){
 pick('.ocnc',s=>{
  const file=JSON.parse(s)
  if(![1,2,3,4,5,6,7].includes(file.version))throw Error('Choose an Omega project')
  addNestPart(validate(file.project))
 })
}
function addNestStock(){
 const s=Object.fromEntries(['w','h','qty','cost'].map(k=>[k,$('#stock_'+k).valueAsNumber]))
 changeBatch('stockSizes',[...job.stockSizes,s])
}
function nestView(){
 const input=(id,title,value)=>'<label>'+title+'<input type="number" step="any" id="'+id+'" value="'+esc(value)+'"></label>'
 const remove=(key,i)=>'<button onclick="changeBatch(&quot;'+key+'&quot;,job.'+key+'.filter((_,i)=>i!=='+i+'))">Remove</button>'
 const parts=job.batch.map((b,i)=>'<div class="spread block"><b style="color:'+colors[i%colors.length]+'">'+(i+1)+' · '+esc(b.name)+' × '+b.q+'</b><div class="row"><button onclick="changeBatch(&quot;batch&quot;,job.batch.map((b,j)=>j==='+i+'?{...b,free:!b.free}:b))">'+(b.free?'Allow turns':'Locked 0°')+'</button>'+remove('batch',i)+'</div></div>').join('')
 const sizes=job.stockSizes.map((s,i)=>'<div class="spread block"><b>'+s.w+' × '+s.h+' mm · '+s.qty+' available · '+s.cost+' each</b>'+remove('stockSizes',i)+'</div>').join('')
 return '<div class="work"><div class="panel"><h2>Batch parts</h2><p>'+esc(job.material)+' · '+job.thickness+' mm · One closed Cut outline per part. Copies are frozen when added.</p>'+parts+
 '<div class="fields">'+input('nestCount','Copies to add',Math.min(500,job.q))+'<button onclick="tab=0;editor()">Edit current part</button></div><div class="row"><button onclick="safe(()=>addNestPart(job))">Add current part</button><button onclick="importNestPart()">Import part .ocnc</button></div>'+
 '<br><h2>Stock inventory</h2>'+sizes+'<div class="fields">'+input('stock_w','Width mm',job.W)+input('stock_h','Height mm',job.H)+input('stock_qty','Sheets available',job.stockCount||1)+input('stock_cost','Cost each · '+job.currency,job.mediaCost)+'</div><button onclick="addNestStock()">Add sheet size</button></div>'+
 '<div><div class="panel"><div class="spread"><h2>Sheet nesting</h2><button class="primary" onclick="safe(runNest)">Optimize batch</button></div><div class="fields">'+field('m','Edge margin mm')+field('gap','Part gap mm')+field('grain','Grain direction',['Free','Fixed'])+'</div><p>Fixed locks every part at 0°. Free permits quarter turns for unlocked parts. Changes to grain, margin and gap also apply to the job planner.</p><p>Lowest material cost wins when all sizes have prices. Otherwise the smallest total sheet area wins. Planning only. Check machine travel, tooling and fixtures separately.</p></div><div id="nestResult" class="panel">Add parts and available stock, then optimize to compare layouts.</div></div></div>'
}
function nestSVG(s){
 const shapes=s.items.map(a=>'<polygon fill="'+colors[a.id%colors.length]+'" fill-opacity=".78" stroke="#23384b" stroke-width=".15" points="'+a.pts.map(([x,y])=>x/1000+','+y/1000).join(' ')+'"><title>Part '+(a.id+1)+' · '+a.angle+'°</title></polygon>').join('')
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+s.w+'mm" height="'+s.h+'mm" viewBox="0 0 '+s.w+' '+s.h+'"><rect width="100%" height="100%" fill="white"/>'+shapes+'</svg>'
}
function nestCSV(p,r){
 const csv=v=>'"'+String(v).replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"'
 const rows=[['Sheet','Stock width mm','Height mm','Sheet cost '+p.currency,'Used mm2','Unused mm2','Utilization %','Copies']]
 r.sheets.forEach((s,i)=>rows.push([i+1,s.w,s.h,r.priced?s.cost:'',fmt(s.used),fmt(s.area-s.used),fmt(100*s.used/s.area),s.items.length]))
 rows.push(['Batch','','',r.priced?fmt(r.cost):'',fmt(r.used),fmt(r.area-r.used),fmt(100*r.used/r.area),r.count],[],['Sheet','Part ID','Name','Left mm','Top mm','Clockwise degrees','Material','Thickness mm'])
 r.sheets.forEach((s,i)=>s.items.forEach(a=>rows.push([i+1,a.id+1,p.batch[a.id].name,a.x/1000,a.y/1000,a.angle,p.material,p.thickness])))
 return '\ufeff'+rows.map(row=>row.map(csv).join(',')).join('\r\n')
}
function runNest(){
 const result=$('#nestResult')
 result.textContent='Checking the batch…'
 let r
 try{r=nestPlan(validate(job))}catch(e){result.textContent=e.message;throw e}
 const metrics=[['Pieces',r.count],['Sheets',r.sheets.length],['Utilization',fmt(r.used/r.area*100)+'%'],['Unused',fmt((r.area-r.used)/1e6)+' m²'],['Material',r.priced?job.currency+' '+fmt(r.cost):'Unpriced']]
 result.innerHTML='<div class="spread"><h2>Batch report</h2><button id="allSheets">All sheets backup</button><button id="nestReport">Batch CSV</button></div><div class="metrics">'+metrics.map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div><p>'+r.mode+' · '+r.excluded+' stock sizes excluded by machine limits · Estimated material only. No labor, tax or setup.</p><div class="spread"><select aria-label="Preview sheet" id="nestPage">'+r.sheets.map((s,i)=>'<option value="'+i+'">Sheet '+(i+1)+' · '+s.w+' × '+s.h+' mm</option>').join('')+'</select><button id="nestCAM">Save batch and open sheet in CAM</button><button id="nestExport">Sheet SVG</button></div><div id="nestPreview"></div>'
 const page=$('#nestPage')
 function draw(){
  const s=r.sheets[page.value]
  $('#nestPreview').innerHTML='<div class="drawing">'+nestSVG(s)+'</div><p>'+s.items.length+' pieces · '+fmt(s.used/s.area*100)+'% used · '+fmt(s.area-s.used)+' mm² unused</p>'+job.batch.map((b,i)=>{
   const n=s.items.filter(a=>a.id===i).length
   return n?'<p><span class="dot" style="--c:'+colors[i%colors.length]+'"></span> '+esc(b.name)+' × '+n+'</p>':''
  }).join('')
  $('#nestCAM').onclick=()=>safe(()=>{
   const next=sheetCAM(job,s,+page.value+1)
   save()
   if(dirty||!activeKey)throw Error('Save the batch before opening a separate sheet')
   edit(next.id,'',next);markDirty();tab=8;editor()
  })
  $('#nestExport').onclick=()=>download('nest-sheet-'+(+page.value+1)+'.svg',nestSVG(s),'image/svg+xml')
 }
 page.onchange=draw;draw()
 $('#allSheets').onclick=()=>safe(()=>download('Batch-sheets.omega-backup',batchArchive(job,r),'application/json'))
 $('#nestReport').onclick=()=>download('batch.csv',nestCSV(job,r),'text/csv')
}

// One sheet is one full-size part so that grid fitting cannot move its origin.
function sheetCAM(p,s,index){
 const W=s.w,H=s.h
 const paths=s.items.map(a=>({layer:'Cut',points:[...a.pts,a.pts[0]].map(([x,y])=>[x/(1000*W),y/(1000*H)])}))
 const next=validate({...p,name:p.name.slice(0,80)+' · Sheet '+index,W,H,w:W,h:H,m:0,q:1,sheetIndex:1,shape:'Artwork',paths,points:[],rotate:false,layout:'Grid',outline:[],roles:[],operations:[],batch:[],stockSizes:[],camLayer:'Cut',strategy:'Profile',side:'Centre',tabCount:0,controller:'Unspecified'})
 plan(next)
 return next
}

function batchArchive(p,r){
 const entries=r.sheets.map((s,i)=>{
  try{return {p:sheetCAM(p,s,i+1)}}catch(e){throw Error('Sheet '+(i+1)+' — '+e.message)}
 })
 return projectArchive(entries)
}
