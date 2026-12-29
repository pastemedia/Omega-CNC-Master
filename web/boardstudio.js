// Editable functional schematic and a separate, unrouted connector carrier.
function mbDefaults(p){
 return {rules:pcbRules(),board:p.board,axes:p.axes,reserved:[],locks:[],logic:null,high:null,threshold:null,
  positions:Array.from({length:2*p.axes},(_,i)=>({x:i%2?672:347,y:63+Math.floor(i/2)*132}))}
}
function mbClean(s){
 if(!s||!Object.hasOwn(platforms,s.board)||typeof s.board!=='string'||!Number.isInteger(s.axes)||s.axes<2||s.axes>5)throw Error('Invalid board design')
 if(s.integrated!==undefined&&!ibSupported(s))throw Error('Integrated studies require a supported DIP target.')
 const pool=platforms[s.board][2],keys=signals(s)
 if(!Array.isArray(s.reserved)||s.reserved.some(v=>!pool.includes(v))||new Set(s.reserved).size!==s.reserved.length||
  !Array.isArray(s.locks)||s.locks.length>keys.length||s.locks.some(t=>!t||!keys.includes(t.signal)||!pool.includes(t.pin))||
  new Set(s.locks.map(t=>t.signal)).size!==s.locks.length)throw Error('Check reserved and locked pins')
 if(!Array.isArray(s.positions)||s.positions.length!==2*s.axes)throw Error('Check schematic symbols')
 const positions=s.positions.map(t=>{
  if(!t||!Number.isInteger(t.x)||!Number.isInteger(t.y)||t.x<220||t.x>690||t.y<48||t.y>78+(s.axes-1)*132)throw Error('Keep symbols inside the schematic')
  return {x:t.x,y:t.y}
 })
 for(const n of [s.logic,s.high,s.threshold])if(n!==null&&(!Number.isFinite(n)||n<=0||n>60))throw Error('Enter positive logic ratings up to 60 V')
 return {...(s.filterBoard===undefined?{}:{filterBoard:lbFilterClean(s.filterBoard,s.axes)}),...(s.fieldLoop===undefined?{}:{fieldLoop:flClean(s.fieldLoop)}),...(s.integrated===undefined?{}:{integrated:ibClean(s.integrated)}),...(s.custom===undefined?{}:{custom:cbClean(s.custom,s.axes)}),rules:pcbRules(s.rules),board:s.board,axes:s.axes,reserved:s.reserved.slice(),locks:s.locks.map(({signal,pin})=>({signal,pin})),logic:s.logic,high:s.high,threshold:s.threshold,positions}
}
function mbDraft(p,board=p.board){
 const changed=p.board!==board
 const q=structuredClone({...p,board})
 if(changed){
  q.ioMap=[]
  delete q.grblSetup
  delete q.homing
 }
 if(!q.boardStudio||q.boardStudio.board!==board||q.boardStudio.axes!==p.axes)q.boardStudio=mbDefaults(q)
 if(!q.components||q.components.rows.length!==p.axes)q.components=componentDefaults(q)
 if(!q.carrier||q.carrier.parts.length!==p.axes+1)q.carrier=defaultCarrier(q)
 if(changed){
  q.carrier.logic=null
  delete q.carrier.parts[0].enableMA
 }
 if(!q.ioMap.length)q.ioMap=platforms[board][2].slice(0,signals(q).length)
 if(fixedAxisPins(q)&&q.axes<=3&&(changed||!p.ioMap.length))q.ioMap=signals(q).map(k=>grblMap[k])
 return q
}
function mbInputOnly(board,pin){
 return board==='ESP32'&&['GPIO34','GPIO35','GPIO36','GPIO39'].includes(pin)
}
function mbAllowed(q,key,pin){
 if(fixedAxisPins(q)&&grblMap[key]!==pin)return false
 if(!mbInputOnly(q.board,pin))return true
 return key.endsWith('_LIMIT')&&q.components.rows['XYZAB'.indexOf(key[0])].input!=='Board pull-up'
}
function mbAllocate(q){
 const s=mbClean(q.boardStudio),pool=platforms[q.board][2],keys=signals(q)
 if(s.board!==q.board||s.axes!==q.axes)throw Error('Reload the board design')
 const locks=new Map(s.locks.map(t=>[t.signal,t.pin]))
 const outputs=rbPins(q)
 const choices=keys.map(k=>pool.filter(pin=>!outputs.includes(pin)&&!s.reserved.includes(pin)&&mbAllowed(q,k,pin)&&(!locks.has(k)||locks.get(k)===pin)))
 const taken=new Map()
 // Reassign earlier candidates only if no unused valid pin remains.
 function match(i,seen){
  const list=choices[i].slice().sort((a,b)=>Number(taken.has(a))-Number(taken.has(b)))
  for(const pin of list){
   if(seen.has(pin))continue
   seen.add(pin)
   if(!taken.has(pin)||match(taken.get(pin),seen)){taken.set(pin,i);return true}
  }
  return false
 }
 for(const i of keys.map((_,i)=>i).sort((a,b)=>choices[a].length-choices[b].length)){
  if(!match(i,new Set()))throw Error('No available pin for '+keys[i]+'. Review locks, reservations, input type and fixed maps.')
 }
 const result=[]
 for(const [pin,i] of taken)result[i]=pin
 return result
}
function mbArrange(p){
 const c=cleanCarrier(p.carrier)
 // Positions refer to physical slots. Connector pattern and role order follow the logical header.
 const d=design({...p,carrier:undefined})
 const slots=[0,...d.ports.map(i=>i+1)]
 for(const across of [false,true]){
  const trial=structuredClone(c)
  let fit=true
  for(const [i,h] of d.headers.entries()){
   const slot=slots[i],part=trial.parts[slot]
   const span=(h.nets.length-1)*carrierLibrary[c.parts[i].pattern??0].pitch
   part.across=across
   part.x=fmt(across?(c.width-span)/2:11+slot*(c.width-22)/p.axes)
   part.y=fmt(across?10+slot*(c.height-20)/p.axes:(c.height-span)/2+1)
   if(part.x<3||part.y<5)fit=false
  }
  if(!fit)continue
  const issues=[]
  arrangeCarrier({...p,carrier:trial},structuredClone(d.headers),d.ports,issues)
  if(!issues.length)return trial
 }
 throw Error('No fit in the two row or column layouts. Enlarge the outline or adjust connector pitch.')
}
function mbInspect(p){
 const s=mbClean(p.boardStudio)
 if(p.axes!==s.axes||p.board!==s.board||p.components?.rows.length!==p.axes||p.carrier?.parts.length!==p.axes+1)
  throw Error('Board or axis count changed. Reopen Board studio and review the design.')
 const d=design(p),errors=[...d.issues],warnings=[]
 for(const key of d.keys){
  const pin=d.map[key]
  if(!mbAllowed(p,key,pin))errors.push(key+' · '+pin+(mbInputOnly(p.board,pin)?' is input only, without internal pull-up. Verify an external interface or reassign.':' conflicts with the fixed map.'))
  if(p.board==='ESP32'&&['GPIO34','GPIO35','GPIO36','GPIO39'].includes(pin))warnings.push(pin+' requires a defined external bias. Check the input interface.')
  if(rbPins(p).includes(pin))errors.push(key+' conflicts with a relay output on '+pin+'.')
  if(s.reserved.includes(pin))errors.push(key+' uses reserved '+pin+'.')
  if(s.locks.some(l=>l.signal===key&&l.pin!==pin))errors.push(key+' differs from the locked assignment.')
 }
 s.positions.forEach((a,i)=>{
  if(s.positions.slice(0,i).some(b=>Math.abs(a.x-b.x)<198&&Math.abs(a.y-b.y)<98))errors.push('Overlapping schematic blocks near '+(i%2?'S':'D')+(1+Math.floor(i/2))+'.')
 })
 if(p.board==='ESP32'&&p.axes===5&&p.components.rows.every(r=>r.input===inputParts[0]))errors.push('Five axes need 16 signals. This ESP32 profile only offers 15 pins outside the input-only group. Review a conditioned limit input with an engineer.')
 if(s.logic!==d.volts)warnings.push('Verify the logic rail against '+d.volts+' V.')
 if(!s.high||!s.threshold)warnings.push('Enter guaranteed output high and drive input threshold.')
 else if(s.high>d.volts||s.high<=s.threshold)warnings.push('No valid output high margin. Check level translation.')
 if(s.integrated){
  const study=ibReview(p,s.integrated)
  warnings.push(...[...study.errors,...study.notes].map(x=>'Integrated · '+x))
 }
 if(s.filterBoard&&!errors.length)warnings.push(...lbFilterReview(p,s.filterBoard).issues.map(x=>'Limit board · '+x))
 warnings.push(...cbWarnings(p))
 const power=carrierBudget(p,p.carrier)
 for(const r of power)if(r.status!=='Within entered budget')warnings.push(r.rail+' · '+r.status)
 const enable=enableAudit(p.carrier)
 if(enable.issue)warnings.push(enable.issue)
 if(!errors.length){
  const review=componentReview(p,p.components)
  warnings.push(...review.issues,...review.notes)
 }
 return {errors:[...new Set(errors)],warnings:[...new Set(warnings)],power,enable,map:d.map,part:chipProfiles[p.board][0]}
}
// Route diagram lines on the clearance boundaries of the draggable blocks.
// Paths convey signal groups only. They never become copper tracks.
function mbPath(positions,startY,part,endY){
 const boxes=positions.map(({x,y})=>({l:x-4,r:x+194,t:y-3,b:y+95}))
 const sorted=values=>[...new Set(values)].sort((a,b)=>a-b)
 const xs=sorted([209,...boxes.flatMap(b=>[b.l,b.r])])
 const ys=sorted([startY,endY,...boxes.flatMap(b=>[b.t,b.b])])
 const start=ys.indexOf(startY)*xs.length,end=ys.indexOf(endY)*xs.length+xs.indexOf(part.x-4)
 const x=k=>xs[k%xs.length],y=k=>ys[Math.floor(k/xs.length)]
 const clear=(u,v)=>!boxes.some(b=>u>b.l&&u<b.r&&v>b.t&&v<b.b)
 const prev=new Map([[start,null]]),queue=[start]
 for(let i=0;i<queue.length&&!prev.has(end);i++){
  const k=queue[i],col=k%xs.length
  for(const n of [col<xs.length-1?k+1:-1,k+xs.length,k-xs.length,col?k-1:-1]){
   if(n<0||n>=xs.length*ys.length||prev.has(n)||!clear(x(n),y(n))||!clear((x(n)+x(k))/2,(y(n)+y(k))/2))continue
   prev.set(n,k);queue.push(n)
  }
 }
 if(!prev.has(end))return 'M199 '+startY+'H209V'+endY+'H'+part.x
 const points=[]
 for(let k=end;k!==null;k=prev.get(k))points.push('L'+x(k)+' '+y(k))
 return 'M199 '+startY+points.reverse().join('')+'H'+part.x
}
function mbSchematic(p,selected=-1){
 const d=design(p),s=p.boardStudio,height=96+p.axes*132
 const label=(x,y,t,size=14,color='#19364a')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}">${esc(t)}</text>`
 const box=(x,y,w,h,fill,stroke)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`
 let nets='',nodes=''
 d.axes.forEach((axis,i)=>{
  const row=p.components.rows[i],y=63+132*i
  const drive=s.positions[2*i],sensor=s.positions[2*i+1]
  const path=(b,t,z,color)=>`<path d="${mbPath(s.positions,b,t,z)}" stroke="${color}" stroke-width="2.3" fill="none"/>`
  nets+=path(y+29,drive,drive.y+29,'#167f78')+path(y+79,sensor,sensor.y+79,'#b16925')
  nodes+=label(32,y+20,axis+' · J'+(i+2),15,'#a0ead7')+
   label(32,y+42,'STEP '+d.map[axis+'_STEP']+'   DIR '+d.map[axis+'_DIR'],13,'#f4f8fc')+
   label(32,y+79,'LIMIT '+d.map[axis+'_LIMIT'],14,'#ffcd91')
  for(const [j,t] of [drive,sensor].entries()){
   const idx=2*i+j,prefix=(j?'S':'D')+(i+1)
   nodes+='<g data-symbol="'+idx+'">'+box(t.x,t.y,190,92,j?'#fff5e6':'#e4f6f1',selected===idx?'#2166bd':j?'#d6a262':'#69b3a6')+
    label(t.x+12,t.y+21,prefix+' · '+axis+(j?' limit':' drive'),14)+
    label(t.x+12,t.y+43,j?row.sensor:row.part,15)+
    label(t.x+12,t.y+63,j?row.input:'ENABLE '+d.map.ENABLE,13)+
    label(t.x+12,t.y+81,j?'Active '+row.active:'Motor rail '+(p.components.supply??'?')+' V',12)+'</g>'
  }
 })
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 ${height}" font-family="sans-serif">
 <rect width="900" height="${height}" rx="10" fill="#f3f7fa"/>
 ${label(20,28,'U1 · '+d.name+' · '+d.volts+' V logic',17)}
 ${label(480,28,'Signal groups only · external modules',15)}
 ${nets}${box(18,49,181,height-94,'#183b53','#183b53')}${nodes}
 ${label(18,height-15,'Green · drive bus     Amber · limit return     Concept only · no power or safety circuits',14)}</svg>`
}
function mbBOM(p){
 const d=checkedDesign(p),groups=new Map()
 function add(ref,name,scope){
  const key=scope+' · '+name
  if(!groups.has(key))groups.set(key,{name,scope,refs:[]})
  groups.get(key).refs.push(ref)
 }
 add('U1',d.name,'External controller')
 add('PCB1',p.carrier.width+' × '+p.carrier.height+' mm','Signal carrier')
 d.headers.forEach(h=>add(h.ref,carrierFootprint(h),'Generic connector'))
 p.components.rows.forEach((r,i)=>{
  add('D'+(i+1),r.part,'External driver')
  add('S'+(i+1),r.sensor,'External sensor')
  if(r.input!==inputParts[0])add('IF'+(i+1),r.input,'External interface')
 })
 return csvTable([['References','Description','Quantity','Scope'],...Array.from(groups.values(),g=>[g.refs.join(' '),g.name,g.refs.length,g.scope])])
}
function mbFiles(p){
 const r=mbInspect(p)
 if(r.errors.length)throw Error(r.errors[0])
 const d=checkedDesign(p)
 const filter=p.boardStudio.filterBoard?Object.fromEntries(Object.entries(lbFilterFiles(p)).map(([name,data])=>['Limit board/'+name,data])):{}
 return {...filter,...ibBundle(p),...pcbPackage(p,r),...cbSheet(p),'Architecture.svg':mbSchematic(p),'Carrier.svg':carrierDrawing(d),'System-BOM.csv':mbBOM(p),
  'Placement.csv':csvTable([['Ref','Pad 1 X mm','Pad 1 Y mm','Direction','Pitch mm','Pad count'],...d.headers.map(h=>[h.ref,fmt(h.x-5),fmt(h.y-5),h.across?'Right':'Down',carrierPattern(h).pitch,h.nets.length])]),
  'Connector-BOM.csv':carrierBOM(d),'Pinout.csv':connectorTable(p),
  'Carrier.kicad_pcb':carrierPCB(p),'Carrier.kicad_sch':carrierSchematic(p),
  'Review.json':JSON.stringify({...r,design:p.boardStudio,components:p.components,carrier:p.carrier},null,2),
  'Review.txt':['Omega · signal carrier study · '+p.board,'Placement uses pad 1 from the top-left board corner. Coordinates are not component centroids.','Carrier.kicad_pcb is unrouted. Study.kicad_pcb is a separate routing trial. Check Study.json for open branches and spacing findings. Do not fabricate or connect. External modules are shown only in the architecture and system BOM.',
   'Extract the entire archive. Open Carrier.kicad_pro for the connector schematic and blank layout. Study.kicad_pro contains the separate routed trial. Keep the local libraries with both projects. Run KiCad ERC and DRC independently.',
   'Confirm package, pad geometry, pin functions, logic thresholds, current, clearance, decoupling, returns, protection and isolation independently.',
   'Complete routing, electrical rules and design rule checks with a qualified engineer before a manufacturing review.',carrierSummary(p),...r.warnings].join('\r\n\r\n')}
}
function mbView(){
 return `<div id="ibStudio" hidden></div><div id="cbWizard" hidden></div><div id="mbWorkbench"><div class="spread"><h2>Board studio</h2><div class="row"><button id="mbLink" class="primary">Motherboard designer</button><button id="mbIntegrated">Integrated motherboard</button><button id="mbCustom">Custom controller wizard</button><button id="mbZip">Engineering ZIP</button><button id="mbApply" class="primary">Apply design</button></div></div>
 <div class="mbGrid"><div class="panel"><label>Controller module<select id="mbBoard"></select></label><small>Each profile has a separate draft. Apply before leaving.</small><div class="row" id="mbTabs"></div><div id="mbEdit"></div></div>
 <div><div class="panel"><div class="spread"><h3 id="mbTitle"></h3><button id="mbReset">Arrange blocks</button></div>
 <div id="mbCanvas"></div><p id="mbHint"></p></div><div class="panel" id="mbStatus" role="status"></div></div></div>
 <p>Apply the design and save the project. The ZIP includes the unrouted carrier and a separate KiCad routing study. Controller, drivers and sensors are external. Review power distribution, returns, isolation, decoupling and independent stop circuits separately. Do not fabricate or connect these drafts.</p></div>`
}
function startBoardStudio(){
 const el=k=>$('#mb'+k),base=job,canvas=el('Canvas')
 let draft=mbDraft(base),page=0,axis=0,selected=0,drag=null,undoShift=null
 const variants=new Map()
 const panels=['Modules','Pins','Power','PCB','Routing']
 const options=(list,v)=>list.map(x=>'<option '+(x===v?'selected':'')+'>'+esc(x)+'</option>').join('')
 el("Link").onclick=()=>safe(()=>bxStudio(draft,next=>{draft=next;axis=selected=page=0;undoShift=null;render();toast("Board draft updated. Apply design and save the project.")}))
 el('Integrated').onclick=()=>safe(()=>{
  if(!ibSupported(draft))throw Error('Choose Uno, Nano Classic or PIC under Controller module for the DIP motherboard study.')
  ibStudio(validate(draft),next=>{
   draft=next
   undoShift=null;render()
   toast('Motherboard draft updated. Choose Apply design and save the project.')
  })
 })
 el('Custom').onclick=()=>safe(()=>cbWizard(draft,next=>{
  if(next.board!==draft.board)variants.set(draft.board,draft)
  draft=next
  el('Board').value=next.board
  axis=selected=page=0;undoShift=null;render()
  toast('Draft updated. Choose Apply design to change the project.')
 },board=>variants.get(board)||mbDraft(base,board)))
 el('Board').innerHTML=options(Object.keys(platforms),draft.board)
 function review(){
  let valid=false
  if(page===4){el('Results').textContent='';el('Shift').disabled=true}
  try{
   const p=validate(draft),r=mbInspect(p)
   valid=!r.errors.length
   el('Status').innerHTML='<h3>'+esc(r.part)+' · '+Object.keys(r.map).length+' signals</h3>'+
    r.power.map(a=>'<div class="spread"><strong>'+a.rail+' rail</strong><span>'+(a.required==null?'—':fmt(a.required))+' A required · '+esc(a.status)+(a.status==='Missing rating'?'':' · '+fmt(a.limit-a.required)+' A spare · '+fmt(a.watts)+' W required')+'</span></div>').join('')+
    r.errors.map(x=>'<p class="mbError">'+esc(x)+'</p>').join('')+
    '<details><summary>'+r.warnings.length+' engineering notes</summary><ul>'+r.warnings.map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul></details>'+
    (r.warnings.length?'<p>'+esc(r.warnings[0])+'</p>':'')
   if(page===4){
    if(valid){pcbPanel(pcbCompare(p),canvas);el('Shift').disabled=false}
    else canvas.textContent='Resolve pin and placement findings before routing.'
   }else if(page===3)canvas.innerHTML=carrierDrawing(design(p),selected)
   else canvas.innerHTML=mbSchematic(p,selected)
  }catch(e){
   valid=false
   el('Status').innerHTML='<p class="mbError">'+esc(e.message)+'</p>'
   canvas.innerHTML=''
  }
  el('Apply').disabled=el('Zip').disabled=!valid
 }
 function editorPanel(){
  const p=draft,s=p.boardStudio,c=p.components,carrier=p.carrier,inputs=[]
  const field=(obj,k,label,values=null,rebuild=false)=>{
   const id='mbF'+inputs.length
   inputs.push([id,obj,k,values,rebuild])
   const attrs=' id="'+id+'" data-key="'+k+'"'
   return '<label>'+label+(values?'<select'+attrs+'>'+options(values,obj[k])+'</select>':'<input type="number" min="0" step="any"'+attrs+' value="'+(obj[k]??'')+'">')+'</label>'
  }
  const tabs=el('Tabs')
  tabs.innerHTML=panels.map((v,i)=>'<button class="'+(i===page?'primary':'')+'">'+v+'</button>').join('')
  Array.from(tabs.children).forEach((b,i)=>b.onclick=()=>{undoShift=null;page=i;selected=i===3?0:axis*2;render()})
  let html=''
  el('Title').textContent=page===3?'Connector placement':'Functional schematic'
  el('Reset').textContent=page===3?'Auto-place headers':'Arrange blocks'
  el('Hint').textContent=page===3?'Drag a header or edit its pad 1 coordinates. Keepouts and edge margins are checked.':'Drag the drive and sensor blocks to arrange the schematic. Select a block to edit its axis.'
  el('Reset').hidden=page===4
  if(page===4){
   el('Title').textContent='Two-layer signal study'
   el('Hint').textContent='Gold · front copper. Blue · back copper. Pink · open. Screening covers different-net pads and tracks only. Verify all rules in KiCad before further review.'
   html=field(s.rules,'order','Routing order',pcbOrders)+field(s.rules,'gap','Minimum copper gap · mm')+'<button id="mbShift">'+(undoShift?'Undo header shift':'Try header shifts')+'</button><p id="mbMove"></p><div id="mbResults"></div>'
  }
  if(page===0){
   const r=c.rows[axis]
   html='<div id="mbAxes" class="row">'+[...'XYZAB'.slice(0,p.axes)].map((a,i)=>'<button class="'+(i===axis?'primary':'')+'">'+a+'</button>').join('')+'</div>'+
    field(r,'part','Driver module',Object.keys(driverParts),true)+
    (driverParts[r.part]?'<p>Nominal supply · '+driverParts[r.part].low+'–'+driverParts[r.part].high+' V</p>':
     '<div class="fields">'+field(r,'min','Supply min · V')+field(r,'max','Supply max · V')+'</div>'+field(r,'timing','Min pulse · µs'))+
    field(r,'sensor','Limit sensor',limitParts)+field(r,'input','Input circuit',inputParts)+
    '<div class="fields">'+field(r,'active','Active level',levelNames)+field(r,'peak','Pin peak · V')+'</div>'+
    field(carrier.parts[axis+1],'enableMA','Enable load · mA')+'<p>Use component datasheets. Peak voltage is measured after the sensor interface.</p>'
  }
  if(page===1){
   const keys=signals(p),pool=platforms[p.board][2],fixed=fixedAxisPins(p)
   html='<button id="mbAllocate" class="primary">Allocate pins</button><p>Lock assignments to retain them. Reserve pins used by other functions. '+(fixed?'GRBL uses a fixed map.':'Unclaimed pins are assigned in profile order.')+'</p>'+
    '<div id="mbPool">'+pool.map(pin=>'<label><input type="checkbox" '+(s.reserved.includes(pin)?'checked':'')+'>'+pin+'</label>').join('')+'</div>'+
    '<div id="mbMap">'+keys.map((k,i)=>'<div><b>'+k+'</b><select aria-label="'+k+'" '+(fixed?'disabled':'')+'>'+options(pool,p.ioMap[i])+'</select><label><input type="checkbox" '+(s.locks.some(l=>l.signal===k)?'checked':'')+'>Lock</label></div>').join('')+'</div>'
  }
  if(page===2){
   html='<div class="fields">'+field(s,'logic','Logic rail · V')+field(c,'supply','Motor rail · V')+field(carrier,'logic','Logic load · A')+field(carrier,'logicLimit','Available · A')+field(carrier,'motor','Motor load · A')+field(carrier,'motorLimit','Available · A')+field(carrier,'margin','Reserve · %')+field(c,'width','STEP high · µs')+field(s,'high','MCU high min · V')+field(s,'threshold','Drive VIH min · V')+'</div>'+field(carrier.parts[0],'enableMA','Shared ENABLE limit · mA')+
    '<p>Use aggregate supply loads and the highest required input threshold. The reserve applies to both rails.</p>'
  }
  if(page===3){
   const slot=selected?(p.ports.length?p.ports[selected-1]+1:selected):0
   const part=carrier.parts[slot]
   html='<div class="fields">'+field(carrier,'width','Width · mm')+field(carrier,'height','Height · mm')+'</div>'+
    '<label>Connector<select id="mbHeader">'+carrier.parts.map((_,i)=>'<option '+(selected===i?'selected':'')+'>J'+(i+1)+' · '+(i?'XYZAB'[i-1]+' axis':'Controller')+'</option>').join('')+'</select></label>'+
    '<div class="fields">'+field(part,'x','X · mm')+field(part,'y','Y · mm')+'</div>'+
    '<label>Pitch<select id="mbPitch">'+carrierLibrary.map((t,i)=>'<option '+((carrier.parts[selected].pattern??0)===i?'selected':'')+'>'+t.name+' · '+t.pitch+' mm</option>').join('')+'</select></label>'+
    '<label>Orientation<select id="mbDir">'+options(['Down','Right'],part.across?'Right':'Down')+'</select></label><p>Coordinates are measured from the top-left board corner. Auto-placement tries columns, then rows.</p>'
  }
  el('Edit').innerHTML=html
  if(page===4)el('Shift').onclick=()=>safe(()=>{
   if(undoShift){draft.carrier=undoShift;undoShift=null;render();return}
   const move=pcbShift(validate(draft))
   if(!move){el('Move').textContent='No improvement at ±6 or ±12 mm.';return}
   undoShift=draft.carrier
   draft.carrier=move.carrier
   render()
   el('Move').textContent='Axis headers shifted '+move.dy+' mm in Y. Review before switching tabs or applying.'
  })
  inputs.forEach(([id,obj,k,values,rebuild])=>{
   const input=$('#'+id)
   input.oninput=()=>{
    obj[k]=values?input.value:input.value===''&&!input.validity.badInput?null:input.valueAsNumber
    if(rebuild)editorPanel()
    review()
   }
  })
  if(page===0)Array.from(el('Axes').children).forEach((b,i)=>b.onclick=()=>{axis=i;selected=i*2;render()})
  if(page===1){
   const keys=signals(p),pool=platforms[p.board][2]
   el('Pool').querySelectorAll('input').forEach((b,i)=>b.onchange=()=>{
    s.reserved=b.checked?s.reserved.concat(pool[i]):s.reserved.filter(v=>v!==pool[i]);review()
   })
   Array.from(el('Map').children).forEach((row,i)=>{
    const select=row.querySelector('select'),lock=row.querySelector('input')
    const sync=()=>{
     s.locks=s.locks.filter(v=>v.signal!==keys[i])
     if(lock.checked)s.locks.push({signal:keys[i],pin:p.ioMap[i]})
     review()
    }
    select.onchange=()=>{p.ioMap[i]=select.value;sync()};lock.onchange=sync
   })
   el('Allocate').onclick=()=>safe(()=>{p.ioMap=mbAllocate(p);render()})
  }
  if(page===3){
   el('Header').onchange=e=>{selected=e.target.selectedIndex;render()}
   el('Pitch').onchange=e=>{carrier.parts[selected].pattern=e.target.selectedIndex;review()}
   el('Dir').onchange=e=>{const slot=selected&&p.ports.length?p.ports[selected-1]+1:selected;carrier.parts[slot].across=e.target.selectedIndex===1;review()}
  }
 }
 function render(){editorPanel();review()}
 el('Reset').onclick=()=>safe(()=>{
  if(page===3)draft.carrier=mbArrange(draft)
  else draft.boardStudio.positions=mbDefaults(draft).positions
  render()
 })
 el('Board').onchange=e=>{
  undoShift=null
  variants.set(draft.board,draft)
  draft=variants.get(e.target.value)||mbDraft(base,e.target.value)
  render()
 }
 const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(canvas.querySelector('svg').getScreenCTM().inverse())
 canvas.onpointerdown=e=>{
  const g=e.target.closest('[data-symbol],[data-header]')
  if(page===4||!g||e.button!==0)return
  const q=point(e),board=page===3
  selected=Number(board?g.dataset.header:g.dataset.symbol)
  if(!board){axis=Math.floor(selected/2);page=0}
  const slot=board&&selected&&draft.ports.length?draft.ports[selected-1]+1:selected
  const part=board?draft.carrier.parts[slot]:draft.boardStudio.positions[selected]
  drag={part,board,dx:q.x-part.x,dy:q.y-part.y};canvas.setPointerCapture(e.pointerId);render()
 }
 canvas.onpointermove=e=>{
  if(!drag||!canvas.querySelector('svg'))return
  const q=point(e),{part,board,dx,dy}=drag
  const bound=(v,min,max)=>Math.min(max,Math.max(min,v))
  part.x=board?fmt(bound(q.x-dx,0,240)):Math.round(bound(q.x-dx,220,690))
  part.y=board?fmt(bound(q.y-dy,0,160)):Math.round(bound(q.y-dy,48,78+132*(draft.axes-1)))
  render()
 }
 canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=()=>{drag=null}
 el('Zip').onclick=()=>safe(()=>download('Board-design.zip',engineeringZip(mbFiles(validate(draft))),'application/zip'))
 el('Apply').onclick=()=>safe(()=>{
  const next=validate(draft)
  if(mbInspect(next).errors.length)throw Error('Resolve board conflicts first')
  if(base.board!==next.board&&!confirm('Change the project controller, replace pin assignments and reset the GRBL worksheet and homing exercise? Recheck previous board and chip reviews.'))return
  if(next.embedded&&(base.board!==next.board||JSON.stringify(base.ioMap)!==JSON.stringify(next.ioMap)||JSON.stringify(rbPins(base))!==JSON.stringify(rbPins(next))))delete next.embedded.elf
  job=next;markDirty();editor();toast('Design applied. Save the project.')
 })
 render()
}
