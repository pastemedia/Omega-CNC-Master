// Nominal IC operating ranges only. A carrier may impose narrower limits.
// Allegro A4988: operating conditions, step timing and Table 1.
// TI DRV8825: recommended operating conditions, timing and microstepping indexer.
const driverParts={
 A4988:{low:8,high:35,min:1,modes:[1,2,4,8,16]},
 DRV8825:{low:8.2,high:45,min:1.9,modes:[1,2,4,8,16,32]},
 'External pulse drive':null
}
const limitParts=['Dry contact','NPN sensor','PNP sensor','Push-pull sensor']
const inputParts=['Board pull-up','Level converter','Isolated input']
const levelNames=['Low','High']
function componentDefaults(p){
 const active=p.limitType===switchTypes[0]?'High':'Low'
 return {supply:null,width:null,rows:[...'XYZAB'.slice(0,p.axes)].map(()=>({
  part:p.driverType===driveTypes[0]?'A4988':'External pulse drive',sensor:limitParts[0],input:inputParts[0],
  active,peak:null,min:null,max:null,timing:null
 }))}
}
function cleanComponents(v){
 const number=x=>{
  if(x===null)return x
  if(!Number.isFinite(x)||x<0||x>10000)throw Error('Component ratings must be between 0 and 10000')
  return x
 }
 if(!Array.isArray(v?.rows)||v.rows.length<2||v.rows.length>5)throw Error('Expected 2–5 controller channels')
 const rows=v.rows.map(({part,sensor,input,active,peak,min,max,timing})=>{
  if(typeof part!=='string'||!Object.hasOwn(driverParts,part)||!limitParts.includes(sensor)||!inputParts.includes(input)||!levelNames.includes(active))throw Error('Unknown driver or sensor option')
  return {part,sensor,input,active,peak:number(peak),min:number(min),max:number(max),timing:number(timing)}
 })
 return {supply:number(v.supply),width:number(v.width),rows}
}
function componentReview(p,raw){
 const c=cleanComponents(raw),d=checkedDesign(p),mode=axisMode(p),worksheet=p[mode]
 const issues=[],notes=[]
 if(c.rows.length!==p.axes)throw Error('Axis count changed. Review the component rows and apply again.')
 if(!c.supply)issues.push('Enter the motor supply voltage.')
 if(!c.width)issues.push('Enter the firmware STEP high time.')
 const grbl=p.controller.startsWith('GRBL')
 if(grbl&&(!Number.isInteger(c.width)||c.width<3||c.width>255))issues.push('GRBL 1.1 STEP time requires 3–255 whole microseconds. Check the exact build.')
 if(!worksheet)issues.push('No supported motion worksheet. Frequency and microstep checks are incomplete.')
 let parameters=null
 if(worksheet)try{
  const axis=axisExport(p)
  parameters=axis.grbl?{settings:axis.grbl,units:axis.units}:{joints:axis.joints,units:axis.units}
 }catch(e){issues.push(e.message)}
 if(grbl&&!fixedAxisPins(p))issues.push('Standard AVR GRBL pin compatibility is unverified on this platform.')
 const active=p.limitType===switchTypes[0]?'High':'Low'
 const rows=c.rows.map((row,i)=>{
  const axis=d.axes[i],part=driverParts[row.part],motor=worksheet?.rows[i]
  const {low,high,min}=part||{low:row.min,high:row.max,min:row.timing}
  const findings=[],warn=s=>findings.push(s)
  if(part&&p.driverType!==driveTypes[0])warn('Selected IC is an open-loop stepper driver. Review the drive interface.')
  if(!low||!high||low>=high)warn('Provide the drive operating voltage range.')
  else if(c.supply&&(c.supply<low||c.supply>high))warn('Supply outside '+low+'–'+high+' V range.')
  if(!min)warn('Provide a positive minimum pulse time.')
  else if(c.width&&c.width<min)warn('STEP high time is below '+min+' µs.')
  let frequency=null,lowTime=null
  if(motor){
   if(part&&!part.modes.includes(motor.micro))warn('Unsupported microstep division '+motor.micro+'.')
   const {scale}=motorPlan(motor,worksheet.drive===driveTypes[2])
   frequency=scale*motor.rate/60
   if(c.width){
    lowTime=1e6/frequency-c.width
    if(lowTime<=0||lowTime<min)warn('Insufficient STEP low time at maximum feed.')
   }
  }
  if(row.input===inputParts[0]&&[limitParts[2],limitParts[3]].includes(row.sensor))warn('Review an appropriate input interface for this driven output.')
  const peak=row.input===inputParts[0]&&row.sensor===limitParts[0]?d.volts:row.peak
  if(!peak)warn('Enter the peak signal at the MCU input after conditioning.')
  else if(peak>d.volts)warn('Return voltage exceeds the nominal '+d.volts+' V logic rail.')
  if(row.active!==active)warn('Active level differs from the project contact model ('+active+').')
  if(row.sensor!==limitParts[0]||row.input!==inputParts[0])notes.push(axis+' · Verify output topology, inversion, thresholds and leakage against the interface datasheet.')
  issues.push(...findings.map(s=>axis+' · '+s))
  return {axis,step:d.map[axis+'_STEP'],direction:d.map[axis+'_DIR'],limit:d.map[axis+'_LIMIT'],
   driver:row.part,supplyRange:[low,high],minPulseUs:min,microsteps:motor?.micro??null,frequencyHz:frequency===null?null:fmt(frequency),
   lowUs:lowTime===null?null:fmt(lowTime),sensor:row.sensor,input:row.input,peakV:peak,active:row.active,findings}
 })
 if(parameters?.settings){
  if(Number.isInteger(c.width)&&c.width>=3&&c.width<=255)parameters.settings.$0=c.width
  if(rows.every(r=>r.active===active))parameters.settings.$5=Number(active==='High')
 }
 if(grbl&&new Set(rows.map(r=>r.active)).size>1)issues.push('Standard GRBL uses one limit inversion setting across all axes.')
 const rack=auditRack(p,p.expansion||emptyRack())
 issues.push(...rack.issues,...rack.advice)
 if(p.layoutPlan)issues.push(...layoutPlan(p,p.layoutPlan).issues)
 if(p.preparation)issues.push(...prepAudit({...p,components:c},p.preparation).issues)
 else issues.push('Chip setup observations are missing.')
 return {format:'Omega controller review',version:1,machine:p.machineModel||p.name,board:p.board,revision:p.revision,firmware:p.firmware,
  controller:p.controller,logicV:d.volts,enable:d.map.ENABLE,supplyV:c.supply,stepHighUs:c.width,expectedLimit:active,parameters,rows,
  issues:[...new Set(issues)],notes:[...notes,'Base channels only. Verify carrier ratings, current limits, heat, signal timing, power transients and independent protection separately.',
  'Offline planning record only. No firmware installation, electrical test or authorization for motion.']}
}
function componentText(r){
 return ['Controller commissioning review',r.machine,r.board+' · '+(r.revision||'Unknown revision')+' · '+r.controller+' · '+(r.firmware||'Unknown build'),
 'Logic '+r.logicV+' V · shared enable '+r.enable+' · supply '+(r.supplyV||'?')+' V · STEP high '+(r.stepHighUs||'?')+' µs · expected limit '+r.expectedLimit,
 ...r.rows.flatMap(a=>['',a.axis+' · '+a.driver+' · STEP '+a.step+' · DIR '+a.direction,
 'Supply range '+a.supplyRange.map(v=>v||'?').join('–')+' V · minimum pulse '+(a.minPulseUs||'?')+' µs',
 'Microsteps '+(a.microsteps??'?')+' · '+(a.frequencyHz??'?')+' Hz · STEP low '+(a.lowUs??'?')+' µs',
 a.limit+' · '+a.sensor+' · '+a.input+' · '+(a.peakV||'?')+' V · active '+a.active]),
 '','Firmware parameters · review only',r.parameters?JSON.stringify(r.parameters,null,2):'No consistent motion worksheet',
 '',r.issues.length+' open findings',...r.issues,...r.notes].join('\n')
}
function componentView(){
 if(!platforms[job.board])return '<p>Select a microcontroller first.</p>'
 return '<div class="spread"><h2>Controller configuration</h2><div class="row"><button id="partJson">Review JSON</button><button id="partReport">Commissioning report</button><button class="primary" id="partApply">Apply components</button></div></div>'+
 '<p>'+esc(job.board)+' · '+esc(job.controller)+' · '+esc(job.driverType)+' · '+esc(job.limitType)+'. Edit mechanics and direction in Axis setup. Apply changes before leaving, then save the project.</p>'+
 '<div class="panel"><div class="fields"><label>Motor supply · V<input type="number" step="any" id="partSupply"></label><label>Firmware STEP high time · µs<input type="number" step="any" id="partWidth"></label></div>'+
 '<p>IC limits are nominal. For an external drive enter its documented supply range and the larger of the minimum STEP high and low times. Enter the actuated level and peak voltage at the controller pin after any input interface.</p>'+
 '<div id="partCards"></div></div><div id="partReview" class="panel"></div>'
}
function startComponents(){
 if(!$('#partCards'))return
 const p=job,c=componentDefaults(p),old=p.components
 if(old){c.supply=old.supply;c.width=old.width;c.rows=c.rows.map((r,i)=>({...old.rows[i]||r}))}
 const cards=$('#partCards'),summary=$('#partReview')
 const number=(k,title,v)=>'<label>'+title+'<input type="number" step="any" data-key="'+k+'" value="'+(v??'')+'"></label>'
 const select=(k,title,list,v)=>'<label>'+title+'<select data-key="'+k+'">'+list.map(s=>'<option '+(s===v?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label>'
 cards.innerHTML=c.rows.map((r,i)=>'<section><h3>'+'XYZAB'[i]+' axis</h3>'+
  select('part','Driver',Object.keys(driverParts),r.part)+'<p class="partSpec"></p><div class="external">'+number('min','Supply minimum · V',r.min)+number('max','Supply maximum · V',r.max)+number('timing','Minimum STEP time · µs',r.timing)+'</div>'+
  select('sensor','Limit sensor',limitParts,r.sensor)+select('input','Signal interface',inputParts,r.input)+select('active','Actuated level',levelNames,r.active)+
  number('peak','MCU peak · V',r.peak)+'<p class="partPath"></p></section>').join('')
 let report
 function refresh(){
  const buttons=[$('#partApply'),$('#partJson'),$('#partReport')]
  buttons.forEach(b=>b.disabled=true)
  try{
   const sections=[...cards.children]
   sections.forEach((el,i)=>{
    const r=c.rows[i],spec=driverParts[r.part]
    el.querySelector('.external').hidden=!!spec
    el.querySelector('.partSpec').textContent=spec?spec.low+'–'+spec.high+' V · min '+spec.min+' µs high/low':'Use exact module ratings'
    el.querySelector('[data-key=peak]').parentElement.hidden=r.sensor===limitParts[0]&&r.input===inputParts[0]
    el.querySelector('.partPath').textContent=''
   })
   report=componentReview(p,c)
   report.rows.forEach((a,i)=>{
    const path=sections[i].querySelector('.partPath')
    path.classList.toggle('bad',!!a.findings.length)
    path.textContent='STEP '+a.step+' · DIR '+a.direction+' · LIMIT '+a.limit+' · '+(a.frequencyHz??'?')+' Hz · '+(a.lowUs??'?')+' µs low'
   })
   summary.innerHTML=(report.parameters?.settings?'<p>GRBL review · $0 pulse width '+(report.parameters.settings.$0??'unresolved')+' µs · $5 limit inversion '+(report.parameters.settings.$5??'unresolved')+'</p>':'')+'<h3>'+report.issues.length+' open findings</h3>'+report.issues.map(s=>'<p class="note">'+esc(s)+'</p>').join('')+report.notes.map(s=>'<p>'+esc(s)+'</p>').join('')
   buttons.forEach(b=>b.disabled=false)
  }catch(e){summary.textContent=e.message}
 }
 function bind(el,obj,k){
  el.value=obj[k]??''
  el.oninput=()=>{obj[k]=el.type==='number'?(el.value===''?null:el.valueAsNumber):el.value;refresh()}
 }
 bind($('#partSupply'),c,'supply');bind($('#partWidth'),c,'width')
 Array.from(cards.children).forEach((el,i)=>el.querySelectorAll('[data-key]').forEach(f=>bind(f,c.rows[i],f.dataset.key)))
 $('#partApply').onclick=()=>safe(()=>{job=validate({...p,components:c});markDirty();toast('Component study applied. Save your project.')})
 $('#partReport').onclick=()=>download('Controller-review.txt',componentText(report))
 $('#partJson').onclick=()=>download('Controller-review.json',JSON.stringify(report,null,2),'application/json')
 refresh()
}
