// Abstract expansion resources only. A paired STEP/DIR resource is indivisible.
// Never infer a bus connection, physical voltage or firmware support from a slot.
const bankTypes={
 motion:['Dual motion',2,'PAIR'],input:['8 digital inputs',8,'IN'],
 output:['8 digital outputs',8,'OUT'],mixed:['4 in + 4 out',8,'MIX']
}
const boardChecks=['Board revision and firmware build','Supply, logic levels and isolation','Motor direction and gantry alignment','Home and limit response','Independent stop and guarding','Work origin and clearances']
function emptyRack(){return {slots:[],nets:{}}}
function cleanRack(r){
 if(!Array.isArray(r?.slots)||r.slots.length>12||r.slots.some(k=>typeof k!=='string'||!Object.hasOwn(bankTypes,k))||
    !r.nets||typeof r.nets!=='object'||Array.isArray(r.nets)||Object.keys(r.nets).length>150)throw Error('Invalid expansion plan')
 const nets={}
 for(const [key,val] of Object.entries(r.nets)){
  if(!/^[A-Z0-9_]{1,32}$/.test(key)||typeof val!=='string'||!/^S([1-9]|1[0-2])\.[1-8]$/.test(val))throw Error('Invalid expansion connection')
  nets[key]=val
 }
 return {slots:[...r.slots],nets}
}
function rackNeeds(p){
 const plan=layoutPlan(p,p.layoutPlan||initialLayout(p))
 const a=plan.a,needs=[]
 const add=(id,type)=>needs.push({id,type})
 for(const [name,,,,mode] of plan.routing){
  if(mode===gantryModes[1]&&name.endsWith('2'))continue
  const second=name.endsWith('2')
  if(second)add(name+'_STEP_DIR','PAIR')
  if(second&&a.sensors!=='None')add(name+'_HOME','IN')
  if(a.sensors==='Both ends')add(name+'_END','IN')
 }
 if(a.head!=='No head')add('HEAD_REQUEST','OUT')
 for(let i=1;i<=a.cylinders;i++){
  add('CYL'+i+'_EXTENDED','IN');add('CYL'+i+'_RETURNED','IN');add('CYL'+i+'_VALVE','OUT')
 }
 for(let i=1;i<=a.extra;i++)add('SENSOR_'+i,'IN')
 return needs
}
function rackPorts(slots){
 return slots.flatMap((k,i)=>{
  const [,n,type]=bankTypes[k]
  return Array.from({length:n},(_,j)=>({pin:'S'+(i+1)+'.'+(j+1),type:type==='MIX'?(j<4?'IN':'OUT'):type}))
 })
}
function auditRack(p,raw){
 const rack=cleanRack(raw),ports=rackPorts(rack.slots),required=rackNeeds(p)
 const issues=[],advice=[],used=new Map(),map=rack.nets
 const d=checkedDesign(p)
 for(const id of Object.keys(map))if(!required.some(row=>row.id===id))issues.push(id+' no longer required. Reallocate after layout changes.')
 for(const {id,type} of required){
  const pin=map[id]
  if(!pin){issues.push(id+' has no channel');continue}
  if(!ports.some(u=>u.pin===pin&&u.type===type))issues.push(id+' needs '+type+' instead of '+pin)
  if(used.has(pin))issues.push(pin+' shared by '+used.get(pin)+' and '+id)
  used.set(pin,id)
 }
 if(p.controller.startsWith('GRBL')){
  if([unoTarget,'Nano Classic · ATmega328P'].includes(p.board)&&d.keys.some(k=>d.map[k]!==grblMap[k]))issues.push('Base pins differ from the standard AVR GRBL map.')
  if(required.some(v=>v.type==='PAIR'))advice.push('Standard AVR GRBL cannot command an independent second gantry motor. An expansion diagram does not add firmware support.')
 }
 if(rack.slots.length)advice.push('Expansion is conceptual. No bus, synchronization, isolation or module drivers are implemented.')
 if(!p.firmware.trim())advice.push('Firmware revision missing from the equipment record.')
 if(!p.revision.trim())advice.push('Board revision missing from the equipment record.')
 return {rack,ports,required,issues,advice,d}
}
function fillRack(p,raw){
 const rack=cleanRack(raw),ports=rackPorts(rack.slots),free=new Set(ports.map(v=>v.pin)),nets={}
 for(const {id,type} of rackNeeds(p)){
  const port=ports.find(v=>v.type===type&&free.has(v.pin))
  if(port){nets[id]=port.pin;free.delete(port.pin)}
 }
 return {slots:rack.slots,nets}
}
function rackSheet(p,audit){
 const {rack,required,d}=audit
 const height=124+Math.max(1,required.length)*32
 const label=(x,y,str,fill='#143453')=>'<text x="'+x+'" y="'+y+'" fill="'+fill+'">'+esc(str)+'</text>'
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 '+height+'" font-family="sans-serif" font-size="14"><rect width="100%" height="100%" fill="#f2f7fa"/>'+
 label(18,26,d.name+' · '+d.volts+' V logic · '+p.axes+' base axes')+label(18,52,'Function')+label(305,52,'Channel type')+label(480,52,'Proposed terminal')+
 (required.length?required.map(({id,type},i)=>{
  const y=81+i*32,pin=rack.nets[id],slot=pin&&rack.slots[+pin.split('.')[0].slice(1)-1]
  const tone=!pin?'#ab411f':({PAIR:'#2162a0',IN:'#177366',OUT:'#78519c'})[type]
  return '<g data-net="'+id+'"><rect x="10" width="700" y="'+(y-20)+'" height="29" rx="4" fill="white"/>'+label(18,y,id)+
   '<path d="M210 '+(y-5)+'h82m98 0h72" stroke="'+tone+'" stroke-width="2"/>'+label(309,y,type,tone)+label(480,y,pin?pin+' · '+(slot?bankTypes[slot][0]:'Removed'):'Unassigned',tone)+'</g>'
 }).join(''):label(18,82,'No additional channels requested by this layout.'))+
 label(18,height-15,'Signal study only · base harness is separate · no hardware verification')+'</svg>'
}
function rackKey(p,raw){
 const a=cleanLayout(p.layoutPlan||initialLayout(p))
 const {prices,...devices}=a
 return JSON.stringify([p.board,p.axes,p.controller,p.firmware,p.revision,p.machineModel,p.driverType,p.limitType,p.ioMap,p.ports,
 p.travelX,p.travelY,p.travelZ,p.maxFeed,p.limits,p.linuxSetup||p.grblSetup,devices,cleanRack(raw),...(p.components?[cleanComponents(p.components)]:[]),...(p.carrier?[cleanCarrier(p.carrier)]:[]),...(p.boardStudio?[[p.boardStudio.logic,p.boardStudio.high,p.boardStudio.threshold]]:[])])
}
function checkedNotes(v){
 if(typeof v?.key!=='string'||v.key.length>16000||typeof v.by!=='string'||v.by.length>80||
    typeof v.note!=='string'||v.note.length>600||!Array.isArray(v.states)||v.states.length!==boardChecks.length||
    v.states.some(s=>!['Pending','Reviewed','Issue'].includes(s)))throw Error('Invalid review checklist')
 return {key:v.key,by:v.by,note:v.note,states:[...v.states]}
}
function rackReport(p,audit,record){
 const {d,required,rack,issues,advice}=audit
 const current=record&&record.key===rackKey(p,rack)
 return ['Omega CNC Studio · motherboard review',p.machineModel||p.name,p.board+' · '+p.controller+' · '+(p.revision||'Unknown revision')+' · '+(p.firmware||'Unknown build'),
 'Base map',...d.keys.map(k=>k+' · '+d.map[k]),'Virtual modules',...rack.slots.map((v,i)=>'S'+(i+1)+' · '+bankTypes[v][0]),
 'Proposed channels',...required.map(a=>a.id+' · '+a.type+' · '+(rack.nets[a.id]||'Unassigned')),
 'Findings',...issues,...advice,'Checklist · '+(current&&record.by?record.by:'No current review'),
 ...boardChecks.map((c,i)=>c+' · '+(current?record.states[i]:'Pending')),current?record.note:'',
 'This is an operator record. No hardware tests, verification or approval were performed by the software.'].join('\n')
}
function rackView(){
 if(!platforms[job.board])return '<div class="note">Select a microcontroller in Electronics &amp; firmware to plan expansion.</div>'
 try{auditRack(job,job.expansion||emptyRack())}catch(e){return '<div class="note bad">'+esc(e.message)+' Check the controller designer and apply the current machine layout.</div>'}
 return '<div class="spread"><h2>Motherboard planner</h2><div class="row"><button onclick="tab=11;editor()">Base controller</button><button onclick="tab=14;editor()">Machine layout</button><button onclick="axisStudy()">Axis simulation</button></div></div>'+
 '<p>Plan extra channels for the applied layout. The base harness stays unchanged. Slot types are virtual. Apply edits before leaving this tab.</p>'+
 '<div id="rackGrid"><div><div class="panel"><h3>Expansion modules</h3><div class="row"><select id="moduleType">'+Object.entries(bankTypes).map(([k,v])=>'<option value="'+k+'">'+v[0]+'</option>').join('')+'</select><button id="moduleAdd">Add module</button></div><div id="moduleList"></div><button id="moduleFill">Auto-assign channels</button><small>Replaces all virtual assignments. Changes reset the checklist.</small></div>'+
 '<div class="panel"><h3>Commissioning review</h3><p id="reviewAge"></p><label>Reviewer<input id="rackBy" maxlength="80"></label>'+boardChecks.map((title,i)=>'<label>'+title+'<select id="check'+i+'"><option>Pending</option><option>Reviewed</option><option>Issue</option></select></label>').join('')+'<label>Findings<textarea maxlength="600" id="rackNote"></textarea></label></div></div>'+
 '<div class="panel"><div class="spread"><h3>Signal diagram</h3><button id="moduleSVG">Diagram SVG</button></div><p id="rackSummary"></p><div id="wireScroll"></div><div class="fields"><label>Function<select id="rackNet"></select></label><label>Terminal<select id="rackPin"></select></label></div><div id="rackAlerts"></div>'+
 '<div class="row"><button class="primary" id="rackApply">Apply plan</button><button id="moduleReport">Review report</button></div><p>Review states are manual notes. No physical system is tested. Use Equipment record to log dated service activities.</p></div></div>'
}
function startRack(){
 if(!$('#rackGrid'))return
 const p=job,net=$('#rackNet'),pin=$('#rackPin')
 let r=cleanRack(p.expansion||emptyRack()),selected='',snapshot=''
 const record=()=>checkedNotes({key:rackKey(p,r),by:$('#rackBy').value.trim(),note:$('#rackNote').value,states:boardChecks.map((_,i)=>$('#check'+i).value)})
 function render(){
  const a=auditRack(p,r),key=rackKey(p,r)
  if(snapshot!==key){
   const saved=p.boardReview?.key===key?p.boardReview:null
   $('#reviewAge').textContent=saved?'Saved review for this plan.':'Review required for this configuration.'
   boardChecks.forEach((_,i)=>$('#check'+i).value=saved?.states[i]||'Pending')
   if(!snapshot){$('#rackBy').value=saved?.by||'';$('#rackNote').value=saved?.note||''}
   snapshot=key
  }
  $('#moduleList').innerHTML=r.slots.map((k,i)=>'<div class="spread"><b>S'+(i+1)+' · '+bankTypes[k][0]+'</b><button data-slot="'+i+'">Remove</button></div>').join('')
  for(const el of $('#moduleList').querySelectorAll('button'))el.onclick=()=>{
   const n=+el.dataset.slot+1
   r.slots.splice(n-1,1)
   for(const [k,v] of Object.entries(r.nets)){
    const [s,ch]=v.slice(1).split('.')
    if(+s===n)delete r.nets[k]
    else if(+s>n)r.nets[k]='S'+(+s-1)+'.'+ch
   }
   render()
  }
  $('#moduleAdd').disabled=r.slots.length>=12
  $('#rackSummary').textContent=a.required.length+' functions · '+a.ports.length+' terminals · '+a.issues.length+' allocation issues'
  const art=$('#wireScroll')
  art.innerHTML=rackSheet(p,a)
  if(!a.required.some(v=>v.id===selected))selected=a.required[0]?.id||''
  function select(id){
   selected=id;net.value=id
   const type=a.required.find(v=>v.id===id)?.type
   pin.replaceChildren(new Option('Unassigned',''),...a.ports.filter(v=>v.type===type).map(v=>new Option(v.pin,v.pin)))
   pin.value=r.nets[id]||''
   for(const g of art.querySelectorAll('[data-net]'))g.firstChild.setAttribute('fill',g.dataset.net===id?'#d4eee8':'white')
  }
  for(const g of art.querySelectorAll('[data-net]'))g.onclick=()=>select(g.dataset.net)
  net.replaceChildren(...a.required.map(v=>new Option(v.id,v.id)))
  net.disabled=pin.disabled=!selected
  net.onchange=()=>select(net.value);select(selected)
  pin.onchange=()=>{if(pin.value)r.nets[selected]=pin.value;else delete r.nets[selected];render()}
  $('#rackAlerts').innerHTML=[...a.issues,...a.advice].map(v=>'<p class="note">'+esc(v)+'</p>').join('')
  $('#rackApply').disabled=a.issues.some(msg=>!msg.endsWith(' has no channel'))
  $('#moduleSVG').disabled=$('#rackApply').disabled
  $('#moduleSVG').onclick=()=>download('Expansion.svg',rackSheet(p,a),'image/svg+xml')
  $('#moduleReport').onclick=()=>download('Board-review.txt',rackReport(p,a,record()))
 }
 $('#moduleAdd').onclick=()=>{r.slots.push($('#moduleType').value);render()}
 $('#moduleFill').onclick=()=>{r=fillRack(p,r);render()}
 $('#rackApply').onclick=()=>safe(()=>{
  const rec=record()
  if(!rec.by&&rec.states.some(v=>v!=='Pending'))throw Error('Enter a reviewer for checklist changes')
  job=validate({...job,expansion:r,boardReview:rec});markDirty();editor();toast('Expansion plan applied. Save your project.')
 })
 render()
}

// All joints share one normalized trapezoid. Units stay per joint, so linear
// and rotary distances are never combined into a fictitious Euclidean length.
function jointMove(p,rows){
 if(!Array.isArray(rows)||rows.length!==p.axes)throw Error('One row is required for each axis')
 let speed=Infinity,accel=Infinity
 const joints=rows.map((v,i)=>{
  const name='XYZAB'[i],{from,to,travel,rate,ramp}=v
  if(![from,to,travel,rate,ramp].every(n=>Number.isFinite(n)&&n>=0&&n<=1e6)||Math.min(travel,rate,ramp)<.001||Math.max(from,to)>travel)throw Error('Check '+name+' positions, travel, rate and acceleration')
  const limit=[p.travelX,p.travelY,p.travelZ][i]
  if((limit&&travel>limit)||(i<3&&p.maxFeed&&rate>p.maxFeed))throw Error(name+' exceeds the project travel or feed ceiling')
  const length=Math.abs(to-from)
  if(length>0&&length<.001)throw Error('Minimum simulated displacement is 0.001 per moving axis')
  if(length){speed=Math.min(speed,rate/60/length);accel=Math.min(accel,ramp/length)}
  return {name,from,to,travel,unit:i<3?'mm':'°'}
 })
 if(!Number.isFinite(speed))throw Error('Change at least one target position')
 speed=Math.min(speed,Math.sqrt(accel))
 const rise=speed/accel,duration=1/speed+rise
 function at(f){
  if(!Number.isFinite(f)||f<0||f>1)throw Error('Invalid time fraction')
  const t=f*duration,edge=Math.min(t,duration-t),v=Math.min(speed,edge*accel)
  const q=edge<rise?(t<=rise ? .5*accel*t*t:1-.5*accel*(duration-t)**2):speed*(t-rise/2)
  return joints.map(j=>({...j,position:j.from+(j.to-j.from)*q,velocity:(j.to-j.from)*v}))
 }
 return {duration,rise,at}
}
function axisStudy(){
 const p=job,axes=[...'XYZAB'.slice(0,p.axes)],keys=['from','to','travel','rate','ramp']
 const settings=axes.map((a,i)=>{
  const limit=[p.travelX,p.travelY,p.travelZ][i]||100
  const row=(p.linuxSetup||p.grblSetup)?.rows[i]
  return [0,fmt(limit/2),limit,i<3?Math.min(row?.rate||600,p.maxFeed||600):90,row?.accel||50]
 })
 show('Axis simulation','<section id="axisStudy"><p>Single synchronized move from rest to rest. XYZ use mm and AB use degrees. Rates are per minute and acceleration is per second squared. Unset values use illustrative defaults. This independent study does not evaluate fixtures, gantry squaring or kinematics.</p><table><thead><tr><th>Axis</th><th>Start</th><th>Target</th><th>Travel</th><th>Rate</th><th>Accel.</th></tr></thead><tbody>'+
 axes.map((a,i)=>'<tr><th>'+a+'</th>'+settings[i].map((v,k)=>'<td><input aria-label="'+a+' '+keys[k]+'" type="number" step="any" id="joint'+i+k+'" value="'+v+'"></td>').join('')+'</tr>').join('')+'</tbody></table><div class="row"><button id="solveMove" class="primary">Simulate move</button><button id="moveReport" disabled>Sample CSV</button></div><p id="moveTime"></p><div id="jointPlot"></div><input id="jointTime" aria-label="Elapsed time" type="range" min="0" max="1000" value="500" disabled></section>')
 const slider=$('#jointTime'),plot=$('#jointPlot'),info=$('#moveTime'),save=$('#moveReport')
 function clear(){slider.disabled=save.disabled=true;plot.replaceChildren();info.textContent='';save.onclick=null}
 for(const el of modal.querySelectorAll('td input'))el.oninput=clear
 $('#solveMove').onclick=()=>{
  clear()
  try{
   const rows=axes.map((_,i)=>Object.fromEntries(keys.map((k,j)=>[k,$('#joint'+i+j).valueAsNumber])))
   const move=jointMove(p,rows)
   slider.disabled=save.disabled=false
   slider.oninput=()=>{
    const f=+slider.value/1000
    info.textContent=fmt(f*move.duration)+' / '+fmt(move.duration)+' s · '+(Math.min(f,1-f)*move.duration<move.rise?'Ramp':'Cruise')
    plot.innerHTML=move.at(f).map(v=>'<div><b>'+v.name+' · '+fmt(v.position)+' '+v.unit+'</b><progress max="'+v.travel+'" value="'+Math.max(0,v.position)+'"></progress><span>'+fmt(v.velocity)+' '+v.unit+'/s</span></div>').join('')
   }
   slider.oninput()
   save.onclick=()=>download('Axis-study.csv',csvTable([['Time s',...axes.flatMap((a,i)=>[a+(i<3?' mm':' deg'),a+(i<3?' mm/s':' deg/s')])],...Array.from({length:101},(_,i)=>[fmt(i*move.duration/100),...move.at(i/100).flatMap(v=>[fmt(v.position),fmt(v.velocity)])])]),'text/csv')
  }catch(e){info.textContent=e.message}
 }
 $('#solveMove').click()
}
