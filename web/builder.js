// Reusable machine definitions contain equipment and connector assignments only.
// A new project gets fresh geometry and a separate, editable virtual PLC.
const machineValues=['machineModel','make','revision','firmware','controller','travelX','travelY','travelZ','maxFeed','limits','manual','drives']
function checkMachine(p){
 if(!Object.hasOwn(cncFamilies,p.id)||p.model||p.axes!==(mill(p)?3:2))throw Error('Use a generic XYZ router, XY laser or XY plotter with matching axes')
 if(!p.machineModel.trim()||p.machineModel.length>80)throw Error('Enter a machine name of at most 80 characters')
 if(!cncFamilies[p.id][1].includes(p.controller))throw Error('Choose a simulation for this machine type')
 if(![p.travelX,p.travelY,...(p.axes===3?[p.travelZ]:[]),p.maxFeed].every(v=>Number.isFinite(v)&&v>=1&&v<=100000))throw Error('Enter travel and feed limits between 1 and 100000')
 const usable=envelope({...p,W:1,H:1})
 if(usable.some(v=>v<2))throw Error('At least 2 mm of usable XY travel is needed for the sample layout')
 checkedDesign(p)
 if(p.controller.startsWith('GRBL')&&[unoTarget,'Nano Classic · ATmega328P'].includes(p.board)){
  const d=design(p)
  if(d.keys.some(k=>d.map[k]!==grblMap[k]))throw Error('AVR GRBL simulation requires the standard variable-spindle pin assignment. Restore the standard map or choose a different profile.')
 }
 return p
}
function machineFile(project){
 const p=checkMachine(validate(project))
 const data={format:'Omega machine',version:1,id:p.id,hardware:firmwareProfile(p),equipment:Object.fromEntries(machineValues.map(k=>[k,p[k]]))}
 if(p.grblSetup){
  const s=cleanSetup(p.grblSetup)
  if(p.controller!=='GRBL 1.1 XYZ'||s.drive!==p.driverType||s.contact!==p.limitType||s.rows.some((a,i)=>a.travel!==p['travel'+'XYZ'[i]])||Math.min(...s.rows.map(a=>a.rate))!==p.maxFeed)throw Error('Reconcile the GRBL worksheet and machine values before exporting.')
  data.worksheet=s
 }
 if(p.layoutPlan){
  data.version=2
  data.devices=layoutPlan(p,p.layoutPlan).a
  data.currency=p.currency
 }
 if(p.expansion){
  const a=auditRack(p,p.expansion)
  if(a.issues.length)throw Error('Resolve motherboard assignments before machine export. '+a.issues[0])
  data.version=3
  data.expansion=a.rack
 }
 if(p.linuxSetup){
  axisExport(p)
  data.version=4
  data.linuxSetup=cleanSetup(p.linuxSetup)
 }
 if(p.components){
  if(p.components.rows.length!==p.axes)throw Error('Reconcile controller components with axis count')
  data.version=5
  data.components=cleanComponents(p.components)
 }
 if(p.carrier){
  data.version=p.carrier.parts.some(a=>a.pattern||a.enableMA!==undefined)?7:6
  data.carrier=cleanCarrier(p.carrier)
 }
 return data
}
function newMachine(data){
 if(data?.format!=='Omega machine'||![1,2,3,4,5,6,7].includes(data.version)||!Object.hasOwn(cncFamilies,data.id)||!data.equipment)throw Error('Expected an Omega machine definition')
 if(machineValues.some(k=>!Object.hasOwn(data.equipment,k)))throw Error('Incomplete machine record')
 const eq=Object.fromEntries(machineValues.map(k=>[k,data.equipment[k]]))
 const logic=applyLogic(defaults(data.id),data.hardware)
 if(machineValues.some(k=>typeof eq[k]!==typeof logic[k]))throw Error('Invalid equipment values')
 const p=checkMachine(validate({...logic,...eq}))
 const [x,y]=envelope({...p,W:1,H:1})
 const W=Math.min(x,300),H=Math.min(y,200)
 const next={...p,intent:'New machine',name:p.machineModel+' · Setup',W,H,m:0,w:fmt(W/2),h:fmt(H/2),q:1,rotate:false,
  feed:Math.min(200,p.maxFeed),plunge:Math.min(80,p.maxFeed),rapid:Math.min(1800,p.maxFeed),
  notes:'Machine setup study only. Replace illustrative stock, tool and cutting parameters before CAM review.',...machinePLC(p)}
 if(data.worksheet!==undefined){
  if(p.board!==unoTarget||p.axes!==3)throw Error('Worksheet requires a three-axis Uno')
  next.grblSetup=cleanSetup(data.worksheet)
 }
 if(data.version===2||(data.version>=3&&data.devices!==undefined)){
  if(typeof data.currency!=='string')throw Error('Missing BOM currency')
  next.layoutPlan=layoutPlan(p,data.devices).a
  next.currency=data.currency
 }
 if(data.version===3||(data.version>=4&&data.expansion!==undefined))next.expansion=cleanRack(data.expansion)
 if(data.version===4||(data.version>=5&&data.linuxSetup!==undefined)){
  if(axisMode(p)!=='linuxSetup'||data.worksheet!==undefined)throw Error('Expected a LinuxCNC XYZ machine')
  next.linuxSetup=cleanSetup(data.linuxSetup)
 }
 if(data.version>=6)next.carrier=cleanCarrier(data.carrier)
 if(data.version===5||(data.version>=6&&data.components!==undefined))next.components=cleanComponents(data.components)
 const project=validate(next)
 machineFile(project)
 plan(project)
 return project
}
function machinePLC(p){
 const axes=checkedDesign(p).axes
 const net=(out,branches,preset=1)=>({out,branches,preset,reset:''})
 const rungs=[net('A0',axes.map((a,i)=>['I'+i])),net('A1',[['I5'],['I6']]),
  net('T0',[['I7','!A0','!A1']],300),net('Q0',[['T0','!A0','!A1']])]
 const widgets=[...axes.map((a,i)=>['I'+i,a+' limit active']),['I5','Guard open'],['I6','Stop requested'],['I7','Test request'],['A0','Limit alarm'],['A1','Guard or stop alarm'],['T0','Request delay'],['Q0','Virtual indicator']].map(([tag,label])=>({tag,label,wide:false}))
 return {rungs,widgets}
}
// Pull-up model. An open circuit reads high and a short to ground reads low.
function faultRows(p){
 const d=checkedDesign(p),nc=p.limitType===switchTypes[0],model=machinePLC(p)
 const results=[]
 function probe(label,input,active,detail){
  const s=newScan()
  s.bits.I7=true
  for(let i=0;i<3;i++)scanPLC(model,s)
  if(!s.bits.Q0)throw Error('Virtual indicator baseline failed')
  s.bits[input]=active
  scanPLC(model,s)
  const blocked=!s.bits.Q0
  s.bits[input]=false;s.bits.I7=false
  scanPLC(model,s)
  const latched=s.bits.A0||s.bits.A1
  scanPLC(model,s,true)
  if(s.bits.A0||s.bits.A1||s.bits.Q0)throw Error('Virtual acknowledgement failed')
  results.push({label,input,blocked,latched,detail})
 }
 for(const [i,a] of d.axes.entries()){
  const pin=d.map[a+'_LIMIT']
  for(const [label,level] of [['Actuated',nc],['Open circuit',true],['Short to ground',false]]){
   const levels=d.axes.map((_,j)=>j===i?level:!nc)
   const trip=virtualCycle(p,levels,false).state!=='READY'
   probe(a+' · '+label,'I'+i,trip,pin+' · '+(level?'HIGH':'LOW'))
  }
 }
 probe('Guard open','I5',true,'Virtual switch')
 probe('Stop request','I6',true,'Virtual switch')
 return results
}
function benchReport(p){
 const d=checkedDesign(p),rows=faultRows(p)
 return [p.machineModel||p.name,d.name+' · '+p.driverType+' · '+p.limitType,
  'Simulation only · assumed pull-ups · fixed training PLC',
  ...rows.map(r=>[r.label,r.input,r.detail,r.blocked?'Indicator off':'UNDETECTED',r.latched?'Latched':'No alarm'].join(' | ')),
  'An undetected fault looks like a resting contact. Check wiring and independent protection with a qualified technician.',
  'No physical inputs, interlocks, stop circuits or firmware were tested.'].join('\n')
}
function machineBuilder(previous=null,guided=false){
 const select=(id,label,values)=>'<label>'+label+'<select id="mb_'+id+'">'+values.map(([v,title])=>'<option value="'+esc(v)+'">'+esc(title)+'</option>').join('')+'</select></label>'
 const options=list=>list.map(v=>[v,v])
 const field=(key,label,type='text')=>'<label>'+label+'<input id="mb_'+key+'" type="'+type+'" maxlength="80" step="any"></label>'
 show(guided?'Guided machine build · Select equipment':'New CNC Machine Wizard','<div id="builder"><p>Choose a machine type first. Finishing machines open a separate job form. Use measured travel and the lowest verified axis feed limit. Simulation formats do not establish firmware compatibility.</p>'+
 '<div class="row"><button id="mb_load">Import machine file</button></div><h3>1 · Equipment</h3><div class="fields">'+
 field('machineModel','Machine name')+field('make','Manufacturer')+select('id','Machine type',Object.entries({...cncFamilies,...finishProfiles}).map(([v,[title]])=>[v,title]))+select('controller','Simulation format',[])+
 select('board','Controller study',options(Object.keys(platforms)))+field('revision','Board revision')+field('firmware','Firmware version')+select('drive','Drive interface',options(driveTypes))+select('limit','Limit contacts',options(switchTypes))+'</div>'+
 '<h3>2 · Motion limits</h3><div class="fields">'+['X','Y','Z'].map(a=>field('travel'+a,a+' travel · mm','number')).join('')+field('maxFeed','Feed ceiling · mm/min','number')+'</div><p id="mb_error" class="bad" role="alert"></p><button class="primary" id="mb_build">Review wiring</button></div>')
 const el=k=>$('#mb_'+k)
 function typeChanged(){
  const id=el('id').value
  if(Object.hasOwn(finishProfiles,id)){finishForm(id,null,guided);return}
  el('controller').replaceChildren(...cncFamilies[id][1].map(v=>new Option(v,v)))
  el('travelZ').parentNode.hidden=id!=='CNC-002'
  el('board').value=unoTarget
 }
 el('id').onchange=typeChanged;typeChanged()
 if(previous){
  el('id').value=previous.id;typeChanged()
  for(const k of [...machineValues,'board'])if(el(k))el(k).value=previous[k]
  el('drive').value=previous.driverType;el('limit').value=previous.limitType
 }
 el('load').onclick=()=>pick('.json',s=>{const data=JSON.parse(s);if(data?.format==='Omega finishing setup')openFinish(readFinishFile(data),guided);else wiringLab(newMachine(data),true,guided)})
 el('build').onclick=()=>{
  try{
   const id=el('id').value,axes=id==='CNC-002'?3:2
   const p={...defaults(id),axes,board:el('board').value,driverType:el('drive').value,limitType:el('limit').value}
   for(const key of machineValues)if(el(key))p[key]=typeof p[key]==='number'?el(key).valueAsNumber:el(key).value.trim()
   if(axes===2)p.travelZ=0
   if(p.controller.startsWith('GRBL')&&[unoTarget,'Nano Classic · ATmega328P'].includes(p.board))p.ioMap=signals(p).map(k=>grblMap[k])
   checkMachine(p)
   if(previous&&previous.board===p.board&&previous.id===p.id&&previous.controller===p.controller){
    p.ioMap=previous.ioMap;p.ports=previous.ports
    if(previous.carrier)p.carrier=previous.carrier
    if(previous.components)p.components=previous.components
    if(previous.expansion)p.expansion=previous.expansion
    if(previous.linuxSetup)p.linuxSetup=previous.linuxSetup
    if(previous.grblSetup)p.grblSetup=previous.grblSetup
    if(previous.layoutPlan){p.layoutPlan=previous.layoutPlan;p.currency=previous.currency}
    for(const k of ['manual','drives','limits'])p[k]=previous[k]
   }
   wiringLab(newMachine(machineFile(p)),true,guided)
  }catch(e){el('error').textContent=e.message}
 }
}
function wiringLab(project=job,creating=false,guided=false){
 let draft=validate(project)
 const original=structuredClone(draft)
 let key='X_LIMIT'
 show('Wiring and fault tests','<div id="wireLab"><div class="spread"><strong id="wireTitle"></strong><button id="wireReset">Reset edits</button></div>'+
 '<p>Choose a signal in the drawing or list. An occupied pin swaps assignments. Changes stay here until applied. The drawing represents logic connections only. Firmware and hardware compatibility are unverified.</p>'+
 '<div class="wireGrid"><div><div class="fields"><label>Signal<select id="wireSignal"></select></label><label>Controller pin<select id="wirePin"></select></label></div><div id="wireMap"></div></div>'+
 '<div><h3>Virtual fault tests</h3><p>Pull-up model · 100 ms scans. A fixed training PLC latches alarms and turns off a simulated lamp. This test does not run custom PLC networks or verify physical safety.</p><div id="faults"></div></div></div>'+
 '<p id="wireError" class="bad" role="alert"></p><div class="row"><button class="primary" id="wireApply">'+(creating?'Create setup project':'Apply wiring')+'</button><button id="wireFile">Machine JSON</button><button id="wireSvg">Wiring diagram</button><button id="wireTests">Fault report</button></div><p>Machine files contain equipment, pins and applicable GRBL worksheet values. Layouts include component prices. Service entries, artwork, job programs and custom PLC logic are excluded.</p></div>')
 const signal=$('#wireSignal'),pin=$('#wirePin'),error=$('#wireError')
 function refresh(){
  const d=design(draft)
  $('#wireTitle').textContent=(draft.machineModel||draft.name)+' · '+d.name+' · '+draft.axes+' axes · '+d.volts+' V'
  signal.replaceChildren(...d.keys.map(k=>new Option(k,k)));signal.value=key
  pin.replaceChildren(...d.pool.map(v=>new Option(v+(d.pins.includes(v)?' · '+d.keys[d.pins.indexOf(v)]:''),v)));pin.value=d.map[key]
  const disabled=d.issues.length>0
  $('#wireApply').disabled=$('#wireSvg').disabled=$('#wireTests').disabled=disabled
  $('#wireMap').replaceChildren();$('#faults').replaceChildren()
  error.textContent=d.issues.join(' · ')
  $('#wireFile').disabled=true
  if(disabled)return
  try{machineFile(draft);$('#wireFile').disabled=false}
  catch(e){error.textContent='Machine file unavailable · '+e.message;if(creating)$('#wireApply').disabled=true}
  $('#wireMap').innerHTML=wiringSVG(draft)
  if(draft.layoutPlan){
   const note=document.createElement('p')
   note.className='note'
   note.textContent='Base controller channels only. See Machine layout for device requirements and Motherboard for virtual assignments.'
   $('#wireMap').append(note)
  }
  const paths=$('#wireMap').querySelectorAll('path')
  d.axes.forEach((a,i)=>{
   ;(d.headers[i+1].roles||['STEP','DIR','ENABLE','LIMIT','GND']).forEach((role,j)=>{
    if(role==='GND')return
    const k=role==='ENABLE'?role:a+'_'+role
    const line=paths[5*i+j]
    line.setAttribute('stroke-width',k===key?7:3)
    const box=line.getBBox(),target=document.createElementNS('http://www.w3.org/2000/svg','rect')
    target.dataset.wire=k
    for(const [name,value] of Object.entries({x:box.x,y:box.y-7,width:box.width,height:14,fill:'transparent'}))target.setAttribute(name,value)
    target.onmouseenter=()=>line.setAttribute('stroke-width',8)
    target.onmouseleave=()=>line.setAttribute('stroke-width',k===key?7:3)
    target.onclick=()=>{key=k;refresh()}
    line.parentNode.appendChild(target)
   })
  })
  const rows=faultRows(draft)
  $('#faults').innerHTML=rows.map(r=>'<div class="faultRow"><div><b>'+r.label+'</b><small>'+r.input+' · '+r.detail+'</small></div><span class="'+(r.blocked?'badge':'bad')+'">'+(r.blocked?'Latched':'Undetected')+'</span></div>').join('')+'<p>Undetected means the electrical level mimics a resting switch. Verify independent protection and contact monitoring.</p>'
 }
 signal.onchange=()=>{key=signal.value;refresh()}
 pin.onchange=()=>{
  const d=design(draft),i=d.keys.indexOf(key),j=d.pins.indexOf(pin.value)
  if(j>=0)d.pins[j]=d.pins[i]
  d.pins[i]=pin.value
  draft=validate({...draft,ioMap:d.pins});refresh()
 }
 if(creating){
  const back=document.createElement('button')
  back.textContent='Edit equipment'
  back.onclick=()=>machineBuilder(draft,guided)
  $('#wireReset').before(back)
 }
 $('#wireReset').onclick=()=>{draft=structuredClone(original);refresh()}
 $('#wireFile').onclick=()=>safe(()=>download('Omega-machine.json',JSON.stringify(machineFile(draft),null,2),'application/json'))
 $('#wireTests').onclick=()=>download('Omega-faults.txt',benchReport(draft))
 $('#wireSvg').onclick=()=>download('Omega-wiring.svg',wiringSVG(draft),'image/svg+xml')
 $('#wireApply').onclick=()=>safe(()=>{
  checkedDesign(draft)
  if(creating){
   const p=newMachine(machineFile(draft))
   modal.close();edit(p.id,'',p);guidedMode=guided;tab=guided?33:18
  }else{
   if((draft.grblSetup||draft.controller.startsWith('GRBL')&&[unoTarget,'Nano Classic · ATmega328P'].includes(draft.board))&&design(draft).keys.some(k=>design(draft).map[k]!==grblMap[k]))throw Error('Restore standard pins before applying to a GRBL project')
   modal.close();job=draft
  }
  markDirty();editor()
 })
 refresh()
}

// Inspect line-oriented GRBL 1.1 logs without serial access or control commands.
function faultMeaning(type,n){
 const alarms=['','Hard limit triggered. Inspect switch state, travel and electrical noise. Position may be lost.',
 'Soft limit exceeded. Compare programmed bounds, homing and travel settings.',
 'Reset during motion. Position may be lost. Review power and reset events.',
 'Probe already in the unexpected state. Check the probe signal and polarity.',
 'Probe contact missing within programmed travel. Check contact and geometry.',
 'Homing interrupted by reset. Review power and reset events.',
 'Safety door opened during homing. Check the door circuit.',
 'Homing pull-off did not clear a switch. Check switch release and mechanical travel.',
 'Homing switch not found. Check the switch, search direction and travel.']
 const errors={9:'Commands locked during alarm or jog.',15:'Jog target outside travel.',20:'Unsupported command.',21:'Conflicting modal commands.',22:'Feed rate is missing.',33:'Invalid motion target.'}
 return (type==='ALARM'?alarms:errors)[n]||'Check the exact firmware manual for this code.'
}
function faultLog(text){
 const entries=[]
 for(const [i,line] of text.split(/\r?\n/).entries()){
  const m=line.trim().match(/^(ALARM|error):\s*(\d+)$/i)
  if(!m)continue
  const type=m[1].toUpperCase(),n=Number(m[2])
  entries.push('Line '+(i+1)+' · '+type+' '+n+' · '+faultMeaning(type,n))
 }
 if(!entries.length)throw Error('No GRBL ALARM or error code lines were found')
 return ['GRBL 1.1 · '+entries.length+' events · review stored logs only',...entries,'Verify the exact controller build. No reset or unlock commands were sent.'].join('\n')
}
function logDialog(){
 show('GRBL fault review','<p>Paste a saved GRBL 1.1 log. Only complete ALARM and error code lines are interpreted. Check the actual machine manual.</p><textarea rows="8" maxlength="200000" id="faultText"></textarea><button id="logCheck">Review faults</button><pre id="faultDetail"></pre><button disabled id="logSave">Download findings</button>')
 const src=$('#faultText'),out=$('#faultDetail'),save=$('#logSave')
 src.oninput=()=>{out.textContent='';save.disabled=true}
 $('#logCheck').onclick=()=>{
  try{out.textContent=faultLog(src.value);save.disabled=false}
  catch(e){out.textContent=e.message;save.disabled=true}
 }
 save.onclick=()=>download('GRBL-findings.txt',out.textContent)
}
