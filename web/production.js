// Production planning for the selected routed DIP study. No automatic release.
const prodChecks=['Assembly and polarity','Continuity and isolation','Supply measurements','Motion and limit channels','Independent final inspection']
const prodResults=['Pending','Pass','Fail']
const prodFields={
 lot:['Boards requested',1,10000],spares:['Spare parts · %',0,100],
 width:['Panel width · mm',50,1500],height:['Panel height · mm',50,1500],
 rail:['Edge rails · mm',0,100],street:['Board gap · mm',0,50],
 setup:['Setup per lot',0,1e6],panel:['Per panel',0,1e6],assembly:['Assembly per board',0,1e6],test:['Test per board',0,1e6]
}
const prodMoney=['setup','panel','assembly','test']
function prodBlank(p){
 return {currency:p.currency,lot:10,spares:5,width:450,height:300,rail:10,street:3,setup:null,panel:null,assembly:null,test:null,
  revision:'A',batch:'',quotes:[],history:[]}
}
function prodClean(raw){
 if(!raw||!['USD','INR','EUR','GBP'].includes(raw.currency))throw Error('Invalid production currency.')
 const str=(s,n,required=false)=>{
  if(typeof s!=='string'||s.length>n||/[\x00-\x1f]/.test(s)||required&&!s.trim())throw Error('Check production record text and required identifiers.')
  return s.trim()
 }
 function number(n,key,min,max,places=0){
  if(!Number.isFinite(n)||n<min||n>max||+n.toFixed(places)!==n)throw Error('Check '+key+' · '+min+'–'+max+(places?' with up to '+places+' decimals':' whole numbers'))
  return n
 }
 const out={currency:raw.currency,revision:str(raw.revision,32,true),batch:str(raw.batch,48)}
 for(const [k,[label,min,max]] of Object.entries(prodFields)){
  const money=prodMoney.includes(k)
  out[k]=money&&raw[k]===null?null:number(raw[k],label,min,max,['lot','spares'].includes(k)?0:2)
 }
 if(!Array.isArray(raw.quotes)||raw.quotes.length>150||!Array.isArray(raw.history)||raw.history.length>250)throw Error('Use up to 150 quotes and 250 production records.')
 const ids=new Set()
 out.quotes=raw.quotes.map(q=>{
  const id=str(q.id,180,true)
  if(ids.has(id))throw Error('Duplicate part quote.')
  ids.add(id)
  return {id,supplier:str(q.supplier,80),code:str(q.code,60),price:q.price===null?null:number(q.price,'unit cost',0,100000,4),
   pack:number(q.pack,'pack size',1,10000),minimum:number(q.minimum,'minimum quantity',1,100000),days:q.days===null?null:number(q.days,'lead time',0,3650)}
 })
 out.history=raw.history.map(e=>{
  mtDay(e.date)
  if(!/^[0-9a-f]{8}$/.test(e.key)||typeof e.key!=='string'||!Array.isArray(e.results)||e.results.length!==prodChecks.length||e.results.some(x=>!prodResults.includes(x)))throw Error('Invalid QC record.')
  return {key:e.key,date:e.date,batch:str(e.batch,48,true),revision:str(e.revision,32,true),by:str(e.by,80,true),unit:str(e.unit,48),note:str(e.note,400,true),results:e.results.slice(),
   lot:number(e.lot,'recorded quantity',1,10000),amount:number(e.amount,'recorded subtotal',0,1e13,2),missing:number(e.missing,'unpriced lines',0,200)}
 })
 return out
}
function prodKey(r,c,m){
 const data=[r.v.width,r.v.height,r.parts.map(t=>[t.ref,t.value,t.pads]),c,m.route.paths,m.route.vias]
 if(r.v.relays?.rows.length)data.push(r.v.relays)
 return ebCRC(new TextEncoder().encode(JSON.stringify(data)))
}
function prodPanel(r,v){
 const choices=[false,true].map(rotated=>{
  const w=rotated?r.v.height:r.v.width,h=rotated?r.v.width:r.v.height
  const fit=(span,size)=>Math.max(0,Math.floor((span-2*v.rail+v.street+1e-8)/(size+v.street)))
  const cols=fit(v.width,w),rows=fit(v.height,h),count=cols*rows
  return {rotated,w,h,cols,rows,count}
 })
 const best=choices[1].count>choices[0].count?choices[1]:choices[0]
 if(!best.count)throw Error('No board fits. Increase panel dimensions or review the edge rails.')
 const panels=Math.ceil(v.lot/best.count)
 return {...best,choices,panels,extra:panels*best.count-v.lot,utilization:fmt(100*best.count*best.w*best.h/(v.width*v.height))}
}
function prodParts(r){
 const groups=new Map()
 for(const t of r.parts){
  const id=[t.value,t.nets.length,t.pitch,t.span].join(' | ')
  if(!groups.has(id))groups.set(id,{id,name:t.value,pattern:t.nets.length+' pads · '+t.pitch+' mm'+(t.span?' × '+t.span+' mm':''),refs:[]})
  groups.get(id).refs.push(t.ref)
 }
 return [...groups.values()]
}
function prodPlan(r,raw){
 const v=prodClean(raw),panel=prodPanel(r,v)
 let missing=0,cents=0,lead=0,unknown=0
 const lines=prodParts(r).map(t=>{
  const q=v.quotes.find(x=>x.id===t.id)||{supplier:'',code:'',price:null,minimum:1,pack:1,days:null}
  const need=t.refs.length*v.lot,spared=Math.ceil(need*(100+v.spares)/100)
  const buy=Math.ceil(Math.max(spared,q.minimum)/q.pack)*q.pack
  const amount=q.price===null?null:Math.round(Math.round(q.price*10000)*buy/100)
  if(amount===null)missing++
  else cents+=amount
  if(q.days===null)unknown++
  else lead=Math.max(lead,q.days)
  return {...t,...q,need,buy,total:amount===null?null:amount/100}
 })
 const parts=cents/100
 const costs=prodMoney.map((k,i)=>{
  const qty=[1,panel.panels,v.lot,v.lot][i],amount=v[k]===null?null:Math.round(v[k]*100)*qty
  if(amount===null)missing++
  else cents+=amount
  return [prodFields[k][0],qty,v[k]??'',amount===null?'':amount/100]
 })
 return {v,panel,lines,costs,parts,missing,total:cents/100,unit:Math.round(cents/v.lot)/100,lead,unknown}
}
function prodPanelArt(plan){
 const {v,panel:t}=plan
 let slots=''
 for(let i=0;i<t.count;i++){
  const x=v.rail+i%t.cols*(t.w+v.street),y=v.rail+Math.floor(i/t.cols)*(t.h+v.street)
  slots+='<rect x="'+x+'" y="'+y+'" width="'+t.w+'" height="'+t.h+'" fill="#17675f" stroke="#a7e9d0" stroke-width=".6"/><text x="'+(x+t.w/2)+'" y="'+(y+t.h/2)+'" text-anchor="middle" font-size="'+Math.min(18,t.w/5,t.h/5)+'" fill="white">'+(i+1)+'</text>'
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+v.width+' '+v.height+'" font-family="sans-serif"><rect width="100%" height="100%" fill="#122e44"/>'+slots+'</svg>'
}
function prodQc(e){return e.results.includes('Fail')?'Fail':e.results.includes('Pending')?'Pending':'Pass'}
function prodHistory(plan,key){
 const latest=new Map(),holds=new Set()
 const {v}=plan
 for(const e of v.history.filter(e=>e.unit&&e.key===key&&e.revision===v.revision&&e.batch===v.batch).sort((a,b)=>a.date.localeCompare(b.date))){
  latest.set(e.unit,e)
  if(prodQc(e)==='Fail')holds.add(e.unit)
  if(prodQc(e)==='Pass')holds.delete(e.unit)
 }
 const values=[...latest.values()]
 return {hold:holds.size,tested:values.length,fail:values.filter(e=>prodQc(e)==='Fail').length,pass:values.filter(e=>prodQc(e)==='Pass').length}
}
function prodNotice(qc){
 return qc.hold?'Quality hold · '+qc.hold+' unit(s) with unresolved failures. Review the evidence before proceeding.':''
}
function prodBlocks(r,c,m){
 const reasons=[]
 if(r.errors.length)reasons.push('Resolve board conflicts.')
 if(m.audit.open.length||m.route.opens.length)reasons.push('The trial has open connections.')
 if(m.gaps)reasons.push('Resolve copper spacing conflicts.')
 if(fabZones(r,c).length)reasons.push('Fill the proposed planes and verify them in KiCad. Omega cannot plot unfilled zones.')
 return reasons
}
// RS-274X 4.6 metric coordinates. Drill and artwork share the bottom-left datum.
function prodPlots(r,c,m){
 if(prodBlocks(r,c,m).length)return {}
 const files={},pads=fabPads(r),vias=m.route.vias
 const xy=([x,y])=>'X'+Math.round(x*1e6)+'Y'+Math.round((r.v.height-y)*1e6)
 function plot(name,draw){
  const defs=new Map(),body=[]
  let selected=''
  function tool(shape){
   if(!defs.has(shape))defs.set(shape,10+defs.size)
   if(selected!==shape)body.push('D'+defs.get(shape)+'*')
   selected=shape
  }
  draw(tool,body)
  files['Plots/'+name+'.gbr']=['G04 Omega review only - '+name+'*','%FSLAX46Y46*%','%MOMM*%','%LPD*%',
   ...[...defs].map(([shape,n])=>'%ADD'+n+shape+'*%'),'G01*',...body,'M02*',''].join('\r\n')
 }
 for(const layer of fabLayers(c))plot(layer,(tool,body)=>{
  for(const p of pads){tool(p.square?'R,1.8X1.8':'C,1.8');body.push(xy([p.x,p.y])+'D03*')}
  for(const t of vias){tool('C,0.8');body.push(xy(t.at)+'D03*')}
  for(const path of m.route.paths)if(path.layer===layer){
   tool('C,'+path.width)
   path.xy.forEach((a,i)=>body.push(xy(a)+(i?'D01*':'D02*')))
  }
 })
 for(const side of ['F','B'])plot(side+'.Mask',(tool,body)=>{
  for(const p of pads){tool(p.square?'R,1.9X1.9':'C,1.9');body.push(xy([p.x,p.y])+'D03*')}
 })
 plot('Edge.Cuts',(tool,body)=>{
  const {width:w,height:h}=r.v
  tool('C,0.05')
  ;[[0,0],[w,0],[w,h],[0,h],[0,0]].forEach((a,i)=>body.push(xy(a)+(i?'D01*':'D02*')))
 })
 const drill=([x,y])=>'X'+x.toFixed(3)+'Y'+(r.v.height-y).toFixed(3)
 files['Plots/Plated.drl']=['M48','; Omega review only','METRIC','G90','T01C0.900','T02C0.400','%','T01',...pads.map(a=>drill([a.x,a.y])),'T02',...vias.map(t=>drill(t.at)),'M30',''].join('\r\n')
 return files
}
const prodColumns=['Refs','Part','Pattern','Supplier','Code','Needed','Order','Pack','Minimum','Days','Unit cost','Cost']
const prodJournal=['Date','Revision','Batch','Design ID','Record','Unit','Inspector','Notes',...prodChecks,'Result','Boards','Subtotal','Missing costs']
function prodRecords(v){
 return v.history.map(e=>[e.date,e.revision,e.batch,e.key,e.unit?'Inspection':'Revision',e.unit,e.by,e.note,...e.results,e.unit?prodQc(e):'Recorded',e.lot,e.amount,e.missing])
}
function prodAdd(r,v,key,raw){
 const plan=prodPlan(r,v)
 const {date,by,note,unit,results}=raw
 if(date>localDay())throw Error('Use a date no later than today.')
 if(raw.inspect&&v.history.some(e=>e.key===key&&e.revision===plan.v.revision&&e.batch===plan.v.batch&&e.unit===unit.trim()&&e.date>date))throw Error('Use a date on or after the last inspection of this unit.')
 if(raw.inspect&&!unit.trim())throw Error('Enter a board serial or unit identifier.')
 const row={key,date,by,note,unit:raw.inspect?unit:'',results:raw.inspect?results:prodChecks.map(()=>'Pending'),revision:v.revision,batch:v.batch,lot:v.lot,amount:plan.total,missing:plan.missing}
 return prodClean({...v,history:[...v.history,row]})
}
function prodFiles(r,c,m,raw){
 const plan=prodPlan(r,raw),{v,panel:t}=plan,key=prodKey(r,c,m)
 const qc=prodHistory(plan,key),blocks=prodBlocks(r,c,m),notes=fabNotes(r,c,m)
 const purchase=plan.lines.map(a=>[a.refs.join(' '),a.name,a.pattern,a.supplier,a.code,a.need,a.buy,a.pack,a.minimum,a.days??'',a.price??'',a.total??''])
 const history=prodRecords(v),costs=[['Parts',1,plan.parts,plan.parts],...plan.costs]
 const summary=['Revision '+v.revision,'Batch '+(v.batch||'unspecified'),key,v.lot+' boards',v.currency+' '+plan.total.toFixed(2)+' priced subtotal',plan.missing+' unpriced lines']
 const scope='Engineering review only. No approval for fabrication or use. Generic footprints, current capacity, stack-up, isolation, supplier choices and all recorded tests require independent verification.'
 const plotNote=blocks.length?'Plots withheld. '+blocks.join(' '):'Single-board review plots. Metric RS-274X copper, mask openings and outline with metric Excellon plated drills. Origin at bottom left, Y upward, top view. Mask openings assume 0.05 mm expansion per side and tented vias. No paste, silkscreen, panel tooling, breakaway tabs or assembly machine instructions.'
 const placement=r.parts.map(t=>[t.ref,t.value,t.footprint,t.x,t.y,fmt(t.x+t.width/2),fmt(t.y+t.height/2),t.pads[0].x,t.pads[0].y,t.pads.length])
 const locations=Array.from({length:t.count},(_,i)=>[i+1,fmt(v.rail+i%t.cols*(t.w+v.street)),fmt(v.rail+Math.floor(i/t.cols)*(t.h+v.street)),t.w,t.h,t.rotated?90:0])
 const title=summary.map(esc).join(' · ')
 if(qc.hold)notes.unshift(prodNotice(qc))
 const costHead=['Item','Count','Unit '+v.currency,'Amount '+v.currency]
 const panelText=t.cols+' × '+t.rows+' · '+t.count+' per panel · '+t.panels+' panels · '+t.extra+' extra blanks · '+t.utilization+'% area used'
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><title>Production review</title><style>body{font:14px/1.5 system-ui;color:#14344c;max-width:1220px;margin:2em auto;padding:0 18px}img{width:48%;vertical-align:top}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #c2d6df;text-align:left;vertical-align:top;padding:6px;overflow-wrap:anywhere}th{background:#ebf3f5}tr{break-inside:avoid}div{overflow:auto}@media print{@page{size:landscape}table{font-size:9px}div{overflow:visible}}</style><h1>Motherboard production review</h1><p>'+title+'</p><strong>'+prodNotice(qc)+' '+scope+'</strong><p>'+plotNote+'</p><img src="Panel.svg" alt="Panel layout"><img src="Assembly.svg" alt="Top assembly"><p>'+panelText+'</p><h2>Order estimate</h2>'+assistTable(costHead,costs)+'<h2>Procurement</h2>'+assistTable(prodColumns,purchase)+'<h2>Inspection history</h2><p>Latest recorded results for this revision and batch · '+qc.pass+' pass · '+qc.fail+' fail · '+qc.tested+' units logged</p>'+assistTable(prodJournal,history)+'<h2>Engineering findings</h2><ul>'+notes.map(a=>'<li>'+esc(a)+'</li>').join('')+'</ul></html>'
 const files={'Production.html':html,'Panel.svg':prodPanelArt(plan),'Assembly.svg':ibArt(r),
  'Assembly.csv':csvTable([['Reference','Part','Study footprint','Left mm','Top mm','Body center X','Body center Y','Pad 1 X','Pad 1 Y','Pads'],...placement]),
  'Panel.csv':csvTable([['Slot','Left mm','Top mm','Width mm','Height mm','Rotation deg'],...locations]),
  'Procurement.csv':csvTable([prodColumns,...purchase]),'Costs.csv':csvTable([costHead,...costs,[],summary]),
  'History.csv':csvTable([prodJournal,...history]),'Lot.json':JSON.stringify({key,plan,qc,blocks,notes},null,2),
  'Readme.txt':[scope,prodNotice(qc),plotNote,...summary,panelText,'Panel and assembly CSV coordinates use top-left body positions in mm, Y downward. Body centers are estimates. Square pads indicate pin 1. Check the KiCad library against real components. Panel planning compares uniform orientations. Only requested boards incur assembly and test costs. Extra blanks are unpopulated. Freight and tax are excluded.',...notes].join('\r\n\r\n'),
  ...prodPlots(r,c,m)}
 for(const [name,data] of Object.entries(fabFiles(r,c,m)))files['Routing/'+name]=data
 return files
}

function prodStudio(project,r,c,m,raw,keep){
 const parent=$('#fabStudio'),box=document.createElement('div')
 box.id='prodStudio'
 const v=structuredClone(raw||prodBlank(project)),key=prodKey(r,c,m),blocks=prodBlocks(r,c,m)
 const el=k=>$('#prod'+k)
 const parts=prodParts(r)
 const active=parts.map(t=>{
  const found=v.quotes.find(x=>x.id===t.id)
  if(found)return found
  const quote={id:t.id,supplier:'',code:'',price:null,pack:1,minimum:1,days:null}
  v.quotes.push(quote);return quote
 })
 const keys=new Set(parts.map(t=>t.id))
 v.quotes=v.quotes.filter(q=>keys.has(q.id)||q.supplier||q.code||q.price!==null||q.days!==null||q.minimum!==1||q.pack!==1)
 const fields=list=>'<div class="cbFields">'+list.map(k=>'<label>'+prodFields[k][0]+'<input type="number" step="any" data-plan="'+k+'" value="'+(v[k]??'')+'"></label>').join('')+'</div>'
 const tabs=['Lot & panel','Parts & suppliers','Assembly','Quality & history']
 const quoteFields=[['supplier','Supplier'],['code','Part code'],['minimum','Min. order'],['pack','Pack'],['days','Days'],['price','Unit price']]
 box.innerHTML=`<div class="cbTop"><div><small>PRODUCTION STUDIO &nbsp; / &nbsp; ${key}</small><h2>${esc(r.parts[0].value)} · ${c.layers} layers</h2></div>
 <div class="row"><button id="prodCancel">Discard</button><button id="prodKeep">Keep production plan</button><button id="prodZip">Export production ZIP</button></div></div>
 <div id="prodNav" class="row">${tabs.map((t,i)=>'<button data-tab="'+i+'">'+t+'</button>').join('')}</div>
 <div id="prodTotals"></div><div id="prodHold" role="alert"></div><p role="status" id="prodError"></p>
 <section data-page="0"><div class="prodGrid"><div class="panel"><h3>Order details</h3><div class="cbFields"><label>Revision<input id="prodRev" value="${esc(v.revision)}" maxlength="32"></label><label>Batch ID<input id="prodBatch" value="${esc(v.batch)}" maxlength="48"></label></div>
 ${fields(['lot','spares','width','height','rail','street'])}<h3>Cost inputs · ${v.currency}</h3>${fields(prodMoney)}<small>Blank costs are excluded. Extra panel slots stay unpopulated.</small></div>
 <div class="panel"><div class="spread"><h3>Panel layout</h3><b id="prodLayout"></b></div><div id="prodDrawing"></div><p id="prodFill"></p><div id="prodOptions"></div></div></div></section>
 <section data-page="1" hidden><div class="panel"><h3>Supplier quotes · ${v.currency}</h3><p id="prodLead"></p><div class="prodScroll"><table><thead><tr><th>Grouped parts</th>${quoteFields.map(a=>'<th>'+a[1]+'</th>').join('')}<th>Order</th><th>Amount</th></tr></thead><tbody>
 ${parts.map((t,i)=>'<tr><td><b>'+esc(t.name)+'</b><small>'+esc(t.refs.join(' · ')+' / '+t.pattern)+'</small></td>'+quoteFields.map(([k,label],j)=>'<td><input aria-label="'+esc(t.name+' '+label)+'" data-line="'+i+'" data-quote="'+k+'" '+(j<2?'maxlength="'+(j?60:80)+'"':'type="number" min="0" step="any"')+' value="'+esc(active[i][k]??'')+'"></td>').join('')+'<td id="prodBuy'+i+'"></td><td id="prodExt'+i+'"></td></tr>').join('')}
 </tbody></table></div></div></section>
 <section data-page="2" hidden><div class="panel"><h3>Top assembly · square pad marks pin 1</h3><label>Locate component<select id="prodRef">${r.parts.map(t=>'<option value="'+t.ref+'">'+esc(t.ref+' · '+t.value)+'</option>').join('')}</select></label><div id="prodArt"></div><p id="prodPart"></p></div></section>
 <section data-page="3" hidden><div class="panel"><h3>Revision and inspection records</h3><p id="prodCount"></p><div class="prodEntry"><label>Inspector<input id="prodBy" maxlength="80"></label><label>Record date<input type="date" id="prodDate" value="${localDay()}"></label><label>Unit or serial<input id="prodUnit" maxlength="48"></label></div>
 <div class="prodEntry">${prodChecks.map((t,i)=>'<label>'+t+'<select id="prodTest'+i+'">'+prodResults.map(s=>'<option>'+s+'</option>').join('')+'</select></label>').join('')}</div>
 <label>Evidence or revision notes<input id="prodNote" maxlength="400"></label><div class="row"><button id="prodRecord">Record revision</button><button id="prodInspect" class="primary">Log unit inspection</button></div><p role="status" id="prodStatus"></p><div id="prodHistory"></div></div></section>
 <div class="panel" id="prodScope"><b>${blocks.length?'Plots withheld':'Single-board review plots'}</b> · ${esc(blocks.join(' ')||'Gerber and plated drills use a bottom-left origin. Panel drawing is for estimating only.')}<p>Manufacturing approval remains blocked. Review the routing report and verify all hardware independently. The ZIP includes supplier and inspection records.</p></div>`
 parent.after(box);parent.hidden=true
 function close(){box.remove();parent.hidden=false}
 function tab(i){
  box.querySelectorAll('[data-page]').forEach(node=>node.hidden=+node.dataset.page!==i)
  el('Nav').querySelectorAll('button').forEach(b=>b.classList.toggle('primary',+b.dataset.tab===i))
 }
 el('Nav').querySelectorAll('button').forEach(b=>b.onclick=()=>tab(+b.dataset.tab))
 function locate(){
  const t=r.parts.find(t=>t.ref===el('Ref').value)
  el('Art').innerHTML=ibArt(r,t.ref)
  el('Part').textContent=t.ref+' · '+t.width+' × '+t.height+' mm · upper left '+t.x+', '+t.y+' mm · '+t.pads.length+' pads · '+t.pads[0].name+' on pin 1'
 }
 el('Ref').onchange=locate
 function render(){
  const money=n=>v.currency+' '+n.toFixed(2)
  const tile=(label,value)=>'<div>'+label+'<b>'+esc(value)+'</b></div>'
  const disable=flag=>{for(const k of ['Keep','Zip','Record','Inspect'])el(k).disabled=flag}
  try{
   const plan=prodPlan(r,v),t=plan.panel,qc=prodHistory(plan,key)
   el('Error').textContent=''
   el('Hold').textContent=prodNotice(qc)
   el('Totals').innerHTML=tile('Panels',t.panels)+tile('Priced subtotal',money(plan.total))+tile('Per requested board',money(plan.unit))+tile('Missing costs',plan.missing)+tile('Unit records',qc.tested+' / '+v.lot)
   el('Layout').textContent=t.cols+' × '+t.rows+' · '+(t.rotated?90:0)+'°'
   el('Drawing').innerHTML=prodPanelArt(plan)
   el('Fill').textContent=t.count+' boards per panel · '+t.extra+' extra blanks · '+t.utilization+'% panel area used'
   el('Options').innerHTML=assistTable(['Orientation','Columns','Rows','Capacity'],t.choices.map(t=>[t.rotated?'90°':'0°',t.cols,t.rows,t.count]))
   el('Lead').textContent=money(plan.parts)+' parts subtotal · longest entered lead time '+plan.lead+' days · '+plan.unknown+' unknown. Orders include spares and round up to pack sizes.'
   plan.lines.forEach((a,i)=>{el('Buy'+i).textContent=a.buy;el('Ext'+i).textContent=a.total===null?'—':a.total.toFixed(2)})
   el('Count').textContent='Latest unit results for this revision, batch and board · '+qc.pass+' pass · '+qc.fail+' fail · '+(qc.tested-qc.pass-qc.fail)+' pending. Retests retain earlier records.'
   el('History').innerHTML=assistTable(prodJournal,prodRecords(v).reverse())
   disable(false)
  }catch(e){
   disable(true);el('Error').textContent=e.message
   for(const k of ['Totals','Layout','Drawing','Fill','Options','Count','Lead','Hold'])el(k).textContent=''
   for(const i of parts.keys())el('Buy'+i).textContent=el('Ext'+i).textContent='—'
  }
 }
 const value=a=>a.type!=='number'?a.value:a.value===''&&!a.validity.badInput?null:a.valueAsNumber
 box.querySelectorAll('[data-plan]').forEach(a=>a.oninput=()=>{v[a.dataset.plan]=value(a);render()})
 box.querySelectorAll('[data-quote]').forEach(a=>a.oninput=()=>{active[+a.dataset.line][a.dataset.quote]=value(a);render()})
 el('Rev').oninput=e=>{v.revision=e.target.value;render()}
 el('Batch').oninput=e=>{v.batch=e.target.value;render()}
 function record(inspect){
  try{
   v.history=prodAdd(r,v,key,{inspect,date:el('Date').value,by:el('By').value,note:el('Note').value,unit:el('Unit').value,results:prodChecks.map((_,i)=>el('Test'+i).value)}).history
   el('Note').value=el('Unit').value=''
   prodChecks.forEach((_,i)=>el('Test'+i).selectedIndex=0)
   el('Status').textContent='Entry added to the draft. Keep the production plan and save your project.'
   render()
  }catch(e){el('Status').textContent=e.message}
 }
 el('Record').onclick=()=>record(false);el('Inspect').onclick=()=>record(true)
 el('Cancel').onclick=close
 el('Keep').onclick=()=>safe(()=>{keep(prodClean(v));close();toast('Keep settings & placement, then apply the motherboard draft and save.')})
 el('Zip').onclick=()=>safe(()=>download('Motherboard-production.zip',engineeringZip(prodFiles(r,c,m,v)),'application/zip'))
 tab(0);locate();render()
}
