// Optional supplier and load data travels with a Board studio draft.
function cbDefaults(p){
 return {currency:p.currency,lot:1,spares:0,quotes:[],base:null,loads:Array.from({length:p.axes},()=>({logic:null,motor:null}))}
}
function cbClean(v,axes){
 const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max
 const amps=x=>{
  if(x!==null&&(!Number.isFinite(x)||x<0||x>1000||x!==fmt(x)))throw Error('Use supply current in A with up to three decimal places.')
  return x
 }
 if(!v||!['USD','GBP','EUR','INR'].includes(v.currency)||!integer(v.lot,1,10000)||!integer(v.spares,0,100))throw Error('Use 1–10,000 sets and 0–100% spare parts.')
 if(!Array.isArray(v.loads)||v.loads.length!==axes)throw Error('Check axis load count.')
 const loads=v.loads.map(t=>({logic:amps(t?.logic),motor:amps(t?.motor)}))
 if(!Array.isArray(v.quotes)||v.quotes.length>48)throw Error('Invalid quote list.')
 const seen=new Set()
 const quotes=v.quotes.map(q=>{
  if(typeof q?.id!=='string'||!q.id||q.id.length>180||seen.has(q.id)||typeof q.code!=='string'||q.code.length>80||/[\x00-\x1f]/.test(q.code)||
    q.price!==null&&(!Number.isFinite(q.price)||q.price<0||q.price>1e6||Number(q.price.toFixed(2))!==q.price))throw Error('Check part codes and unit prices. Use up to two decimal places.')
  seen.add(q.id)
  return {id:q.id,code:q.code,price:q.price}
 })
 return {lot:v.lot,spares:v.spares,currency:v.currency,quotes,base:amps(v.base),loads}
}
function cbLoads(v){
 const total=(list)=>list.some(n=>n==null)?null:fmt(list.reduce((s,n)=>s+n,0))
 return {logic:total([v.base,...v.loads.map(t=>t.logic)]),motor:total(v.loads.map(t=>t.motor))}
}
function cbWarnings(p){
 const v=p.boardStudio.custom
 if(!v)return []
 const warnings=[],load=cbLoads(v)
 for(const k of ['logic','motor']){
  if(load[k]===null)warnings.push('Incomplete '+k+' load breakdown. Check aggregate current separately.')
  else if(load[k]!==p.carrier[k])warnings.push('Reconcile '+k+' breakdown ('+load[k]+' A) with the Power panel.')
 }
 if(p.currency!==v.currency)warnings.push('Quotes retained in '+v.currency+' while project uses '+p.currency+'. No conversion applied.')
 return warnings
}
// Compare short rectilinear branches, counting each J1-to-header connection
// independently. This is a placement estimate, not a copper length calculation.
function cbBranches(d){
 const [root,...axes]=d.headers
 return axes.flatMap(h=>h.nets.map((net,i)=>{
  const j=root.nets.indexOf(net)
  if(j<0)throw Error('Missing controller pad for '+net)
  const [x,y]=carrierPad(root,j),[u,v]=carrierPad(h,i)
  return [net,root.ref+'.'+(j+1),h.ref+'.'+(i+1),h.roles[i],fmt(x-5),fmt(y-5),fmt(u-5),fmt(v-5),fmt(Math.abs(x-u)+Math.abs(y-v))]
 }))
}
function cbLayouts(p){
 const c=cleanCarrier(p.carrier),layouts=[]
 function add(label,carrier){
  const d=design({...p,carrier})
  if(d.issues.length)return
  const branches=cbBranches(d),length=fmt(branches.reduce((s,b)=>s+b[8],0))
  layouts.push({label,carrier,length,longest:Math.max(...branches.map(b=>b[8]))})
 }
 add('Current',c)
 const d=design({...p,carrier:undefined})
 for(const across of [false,true])for(const center of [false,true])for(const reverse of [false,true]){
  const trial=structuredClone(c),slots=[...d.ports.map(i=>i+1)]
  if(reverse)slots.reverse()
  slots.splice(center?Math.floor(slots.length/2):0,0,0)
  let fits=true
  d.headers.forEach((h,i)=>{
   const slot=i?d.ports[i-1]+1:0,part=trial.parts[slot]
   const span=(h.nets.length-1)*carrierLibrary[c.parts[i].pattern??0].pitch
   const lane=slots.indexOf(slot)/p.axes
   part.across=across
   part.x=fmt(across?(c.width-span)/2:11+lane*(c.width-22))
   part.y=fmt(across?10+lane*(c.height-20):(c.height-span)/2+1)
   if(part.x<3||part.y<5)fits=false
  })
  if(fits)add((across?'Rows':'Columns')+' · '+(center?'center':'edge')+(reverse?' · reverse':''),trial)
 }
 return layouts.sort((a,b)=>a.length-b.length||a.longest-b.longest)
}
function cbOverlay(d,filter='All'){
 const colors={STEP:'#61efcb',DIR:'#82bbff',LIMIT:'#ffcf65',ENABLE:'#f598eb',GND:'#c3d4d8'}
 const paths=cbBranches(d).filter(b=>filter==='All'||b[2].startsWith(filter+'.')||b[3]===filter).map(b=>{
  const [net,from,to,role,x,y,u,v]=b
  return '<path data-role="'+role+'" d="M'+(x+5)+' '+(y+5)+' L'+(u+5)+' '+(v+5)+'" fill="none" stroke="'+colors[role]+'" stroke-width=".45" stroke-dasharray="1.1 .6"><title>'+esc(from+' → '+to+' · '+net)+'</title></path>'
 }).join('')
 return carrierDrawing(d).replace('</svg>',paths+'</svg>').replace('UNROUTED','CONNECTIONS ONLY · UNROUTED')
}
function cbCost(p){
 const v=cbClean(p.boardStudio.custom||cbDefaults(p),p.axes),d=design(p),items=new Map()
 function add(ref,group,name){
  const id=group+' / '+name
  if(!items.has(id))items.set(id,{id,group,name,refs:[]})
  items.get(id).refs.push(ref)
 }
 add('U1','Controller',p.board)
 add('PCB1','Signal carrier',p.carrier.width+' × '+p.carrier.height+' mm')
 d.headers.forEach(h=>add(h.ref,'Connector',carrierPattern(h).name+' '+carrierPattern(h).pitch+' mm · '+h.nets.length+' pins'))
 p.components.rows.forEach((r,i)=>{
  add('D'+(i+1),'Drive',r.part)
  add('S'+(i+1),'Sensor',r.sensor)
  if(r.input!==inputParts[0])add('IF'+(i+1),'Interface',r.input)
 })
 let cents=0,missing=0
 const rows=[...items.values()].map(t=>{
  const q=v.quotes.find(q=>q.id===t.id),price=q?.price??null
  const qty=Math.ceil(t.refs.length*v.lot*(100+v.spares)/100)
  const subtotal=price===null?null:Math.round(price*100)*qty
  if(subtotal===null)missing++
  else cents+=subtotal
  return {...t,code:q?.code||'',qty,price,amount:subtotal===null?null:subtotal/100}
 })
 return {rows,currency:v.currency,lot:v.lot,spares:v.spares,total:cents/100,missing}
}
function cbSheet(p){
 const d=checkedDesign(p),r=mbInspect(p),cost=cbCost(p),branches=cbBranches(d)
 const rows=cost.rows.map(t=>[t.refs.join(' '),t.group,t.name,t.code,t.refs.length,t.qty,t.price??'',t.amount??''])
 const headers=['Refs','Type','Part','Supplier code','Per set','Order qty','Unit '+cost.currency,'Amount '+cost.currency]
 const layouts=cbLayouts(p).map(t=>[t.label,t.length,t.longest])
 const hw=componentReview(p,p.components)
 const circuits=hw.rows.map(t=>[t.axis,t.driver,t.step,t.direction,t.sensor,t.input,t.limit,t.active,t.peakV??'',t.frequencyHz??'',t.lowUs??'',t.findings.join(' · ')])
 const checks=['Verify supplier part numbers, component ratings and footprints.','Verify connectors, pin 1, mounting holes, enclosure and keepouts.','Resolve open nets and spacing findings in the separate routing study.','Complete power distribution, protection, isolation and thermal design externally.','Independently check schematic, ERC, DRC and fabrication drawings.']
 const summary=[p.board,chipProfiles[p.board][0],cost.lot+' sets',cost.spares+'% spares',cost.currency+' '+cost.total.toFixed(2)+' priced subtotal',cost.missing+' unpriced lines']
 const files={
  'Connections.svg':cbOverlay(d),
  'Purchasing.csv':csvTable([headers,...rows]),
  'Connections.csv':csvTable([['Net','From','To','Role','Start X mm','Start Y mm','End X mm','End Y mm','Rectilinear mm'],...branches]),
  'Layout-options.csv':csvTable([['Placement','Branch sum mm','Longest mm'],...layouts]),
  'Interfaces.csv':csvTable([['Axis','Drive','Step','Direction','Sensor','Interface','Limit','Active','Peak V','Frequency Hz','Low µs','Findings'],...circuits]),
  'Controller-review.html':'<!doctype html><html lang="en"><meta charset="utf-8"><title>Controller design review</title><style>body{max-width:1100px;margin:2em auto;color:#18334b;font:14px/1.5 system-ui}img{width:48%;vertical-align:top}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px;border-bottom:1px solid #bed2d9;overflow-wrap:anywhere}tr{break-inside:avoid}h2{break-after:avoid}</style><h1>'+esc(p.machineModel||p.name)+'</h1><p>'+summary.map(esc).join(' · ')+'</p><strong>Design study only. Do not fabricate or connect.</strong><p>Only the connectors are on the signal carrier. Controller, drives and sensors are external. Prices exclude labor, shipping and tax.</p><img alt="Architecture" src="Architecture.svg"><img alt="Carrier" src="Carrier.svg"><h2>Procurement</h2>'+assistTable(headers,rows)+'<h2>Power budgets</h2>'+assistTable(['Rail','V','Load A','Available A','Required A','Spare A','Required W','Review'],pcbRails(r))+'<h2>Engineering review</h2><ul>'+[...checks,...r.errors,...r.warnings].map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul><p>See Study.json for routing results. Layout distances sum separate connector branches and exclude detours.</p></html>'
 }
 const v=p.boardStudio.custom
 if(v)files['Load-breakdown.csv']=csvTable([['Device','Logic A','Motor supply A'],['Controller and auxiliaries',v.base??'',''],...v.loads.map((l,i)=>[d.axes[i],l.logic??'',l.motor??''])])
 return files
}

function cbWizard(start,accept,getBoard){
 const box=$('#cbWizard'),work=$('#mbWorkbench'),drafts=new Map()
 let page=0,p=structuredClone(start),filter='All'
 const steps=['Controller','Interfaces','Power','Placement','Purchasing']
 function prepare(){
  p.boardStudio.custom??=cbDefaults(p)
  drafts.set(p.board,p)
 }
 prepare()
 function close(){
  work.hidden=false;box.hidden=true;box.innerHTML=''
 }
 const el=k=>$('#cb'+k)
 function draw(){
  const c=p.components,s=p.boardStudio,v=s.custom,b=p.carrier
  const fields=[]
  function field(obj,k,label,list=null){
   const i=fields.push({obj,k,list})-1
   const attr=' data-edit="'+i+'" data-field="'+k+'" aria-label="'+esc(label)+'"'
   return '<label>'+esc(label)+(list?'<select'+attr+'>'+list.map(x=>'<option '+(x===obj[k]?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select>':
    '<input'+attr+(k==='code'?' maxlength="80"':' type="number" min="0" step="any"')+' value="'+esc(obj[k]??'')+'">')+'</label>'
  }
  let html=''
  if(page===0){
   html='<label>Controller module<select id="cbBoard">'+Object.keys(platforms).map(x=>'<option '+(x===p.board?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label>'+
    '<h3>'+esc(chipProfiles[p.board][0])+'</h3><p>'+platforms[p.board][1]+' V logic · '+p.axes+' axes · '+signals(p).length+' signals · '+platforms[p.board][2].length+' candidate pins</p>'+
    '<p>'+esc(p.controller)+' · '+esc(p.driverType)+'</p><button id="cbAllocate">Auto-assign pins</button> <small id="cbAssigned"></small><p>Honors locks, reservations and fixed AVR maps. Set individual constraints under Pins in Board studio. Each module has its own draft.</p>'
  }
  if(page===1){
   html='<div class="cbFields">'+field(c,'supply','Motor supply · V')+field(c,'width','STEP high · µs')+field(s,'high','Output high min · V')+field(s,'threshold','Drive threshold · V')+'</div>'+
    c.rows.map((row,i)=>'<fieldset><legend>Axis '+'XYZAB'[i]+'</legend><div class="cbFields">'+field(row,'part','Driver',Object.keys(driverParts))+field(row,'sensor','Sensor',limitParts)+field(row,'input','Conditioning',inputParts)+field(row,'active','Active input',levelNames)+
     (row.input===inputParts[0]&&row.sensor===limitParts[0]?'':field(row,'peak','MCU input peak · V'))+
     (row.part==='External pulse drive'?field(row,'min','Min · V')+field(row,'max','Max · V')+field(row,'timing','Min pulse · µs'):'')+'</div></fieldset>').join('')
  }
  if(page===2){
   html='<p>Enter simultaneous DC supply draws in amperes, excluding reserve. Use the driver supply current, not winding current. Include other logic loads in the base value.</p><div class="cbFields">'+field(v,'base','Base logic · A')+field(b,'margin','Reserve · %')+field(s,'logic','Logic rail · V')+field(c,'supply','Motor rail · V')+field(b,'logicLimit','Logic available · A')+field(b,'motorLimit','Motor available · A')+
   v.loads.map((t,i)=>field(t,'logic','XYZAB'[i]+' logic · A')+field(t,'motor','XYZAB'[i]+' supply · A')).join('')+'</div><p id="cbLoad"></p><button id="cbSum">Use calculated loads</button><p>Only this button replaces aggregate loads in the Power panel. Enter shared ENABLE ratings there.</p>'
  }
  if(page===3){
   html='<div class="cbFields">'+field(b,'width','Width · mm')+field(b,'height','Height · mm')+'</div><p>Choose a placement by estimated pad distance. Independent branches count shared nets repeatedly. Verify copper paths in Routing.</p><div id="cbOptions"></div>'
  }
  if(page===4){
   const cost=cbCost(p)
   v.quotes=v.quotes.filter(q=>cost.rows.some(t=>t.id===q.id)||q.code||q.price!==null)
   html='<div class="cbFields">'+field(v,'lot','Sets')+field(v,'spares','Spare parts · %')+'</div><p>'+v.currency+' per unit. Spare quantities round up per line. Blank prices remain unpriced. Parts only.</p>'+
    cost.rows.map(t=>{
     let q=v.quotes.find(x=>x.id===t.id)
     if(!q){q={id:t.id,code:'',price:null};v.quotes.push(q)}
     return '<fieldset><legend>'+esc(t.refs.join(' '))+'</legend><b>'+esc(t.name)+'</b><div class="cbFields">'+field(q,'code','Supplier code')+field(q,'price','Unit price')+'</div></fieldset>'
    }).join('')
  }
  box.innerHTML='<div class="cbTop"><div><small>CUSTOM CONTROLLER &nbsp; / &nbsp; BOARD STUDIO</small><h2>'+esc(p.board)+'</h2></div><button id="cbCancel">Cancel wizard</button></div>'+
   '<div class="row" id="cbSteps">'+steps.map((x,i)=>'<button data-page="'+i+'" class="'+(page===i?'primary':'')+'">'+(i+1)+' · '+x+'</button>').join('')+'</div>'+
   '<div class="cbGrid"><div class="panel" id="cbFields">'+html+'</div><div class="panel"><div id="cbPreview"></div><div id="cbAudit" role="status"></div></div></div>'+
   '<div class="spread"><button id="cbBack" '+(!page?'disabled':'')+'>Back</button><span>Only the selected module returns to the board draft.</span><button class="primary" id="cbNext">'+(page===4?'Use this draft':'Next · '+steps[page+1])+'</button></div>'
  function refresh(){
   const preview=el('Preview'),audit=el('Audit')
   preview.innerHTML='';audit.innerHTML=''
   el('Next').disabled=true
   if(page===3)el('Options').innerHTML=''
   if(page===2){el('Sum').disabled=true;el('Load').textContent=''}
   try{
    const q=validate(p),r=mbInspect(q),cost=cbCost(q)
    const d=design(q)
    if(page===0)preview.innerHTML=mbSchematic(q)+assistTable(['Signal','Pin'],d.keys.map(k=>[k,d.map[k]]))
    if(page===1)preview.innerHTML=mbSchematic(q)
    if(page===2){
     const load=cbLoads(v)
     el('Load').textContent='Calculated · logic '+(load.logic??'—')+' A · motor '+(load.motor??'—')+' A'
     el('Sum').disabled=load.logic===null||load.motor===null
     preview.innerHTML='<h3>Supply check · applied aggregates</h3>'+assistTable(['Rail','V','Load A','Limit A','Required A','Spare A','W','Status'],pcbRails(r))
    }
    if(page===3){
     const layouts=cbLayouts(q)
     const filters=['All',...d.headers.slice(1).map(h=>h.ref),...carrierSignals]
     preview.innerHTML='<label>Trace connections<select id="cbTrace">'+filters.map((k,i)=>'<option value="'+k+'" '+(filter===k?'selected':'')+'>'+k+(i>0&&i<=q.axes?' · '+d.axes[i-1]+' axis':'')+'</option>').join('')+'</select></label><div id="cbArt"></div><small>Dashed lines show connectivity only. Hover for pad references.</small>'
     el('Art').innerHTML=d.issues.length?carrierDrawing(d):cbOverlay(d,filter)
     el('Trace').disabled=!!d.issues.length
     el('Trace').onchange=e=>{filter=e.target.value;el('Art').innerHTML=cbOverlay(d,filter)}
     el('Options').innerHTML=layouts.map((t,i)=>'<button class="cbOption" data-layout="'+i+'"><b>'+t.label+'</b><span>'+t.length+' mm total · '+t.longest+' mm max</span></button>').join('')||'No fitting layouts. Review dimensions, pins and connector pitches.'
     el('Options').querySelectorAll('button').forEach((button,i)=>button.onclick=()=>{
      Object.assign(b,layouts[i].carrier);refresh()
     })
    }
    if(page===4)preview.innerHTML='<h3>'+cost.currency+' '+cost.total.toFixed(2)+' priced subtotal · '+cost.missing+' unpriced</h3>'+assistTable(['Refs','Description','Order','Unit','Amount'],cost.rows.map(t=>[t.refs.join(' '),t.name,t.qty,t.price?.toFixed(2)??'—',t.amount?.toFixed(2)??'—']))
    audit.innerHTML='<h3>'+r.errors.length+' conflicts · '+r.warnings.length+' review notes</h3>'+r.errors.map(x=>'<p class="mbError">'+esc(x)+'</p>').join('')+'<ul>'+r.warnings.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'
    el('Next').disabled=page===4&&!!r.errors.length
   }catch(e){audit.textContent=e.message}
  }
  box.querySelectorAll('[data-edit]').forEach(input=>{
   const {obj,k,list}=fields[+input.dataset.edit]
   input.oninput=()=>{
    obj[k]=list||k==='code'?input.value:input.value===''&&!input.validity.badInput?null:input.valueAsNumber
    if(list){const y=el('Fields').scrollTop;draw();el('Fields').scrollTop=y}
    else refresh()
   }
  })
  function go(i){
   if(i===4)try{cbCost(p)}catch(e){el('Audit').textContent=e.message;return}
   page=i;draw()
  }
  el('Steps').querySelectorAll('button').forEach((button,i)=>button.onclick=()=>go(i))
  el('Cancel').onclick=close
  el('Back').onclick=()=>go(page-1)
  el('Next').onclick=()=>safe(()=>{
   if(page<4)return go(page+1)
   const next=validate(p)
   if(mbInspect(next).errors.length)throw Error('Resolve board conflicts first.')
   const current=new Set(cbCost(next).rows.map(t=>t.id))
   next.boardStudio.custom.quotes=v.quotes.filter(q=>current.has(q.id)&&(q.price!==null||q.code))
   accept(next);close()
  })
  if(page===0){
   el('Board').onchange=e=>safe(()=>{
    const name=e.target.value
    p=drafts.get(name)||structuredClone(getBoard(name))
    prepare();draw()
   })
   el('Allocate').onclick=()=>{
    try{p.ioMap=mbAllocate(p);refresh();el('Assigned').textContent=p.ioMap.length+' assigned'}
    catch(e){el('Assigned').textContent=e.message}
   }
  }
  if(page===2)el('Sum').onclick=()=>{Object.assign(b,cbLoads(v));refresh()}
  refresh()
 }
 draw();box.hidden=false;work.hidden=true
}
