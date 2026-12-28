// Guide records are project-local. Derive status from the current configuration.
function guideKey(p){
 return JSON.stringify([p.id,p.make,rackKey(p,p.expansion||emptyRack()),...(p.preparation?.plan?[cleanPlan(p.preparation.plan)]:[])])
}
function cleanGuide(raw){
 if(!raw||typeof raw.test!=='string'||raw.test.length>40000||!Array.isArray(raw.samples)||raw.samples.length>3)throw Error('Invalid setup guide')
 const seen=new Set()
 const samples=raw.samples.map(v=>{
  if(!v||!['X','Y','Z'].includes(v.axis)||seen.has(v.axis)||typeof v.key!=='string'||v.key.length>40000)throw Error('Invalid calibration record')
  seen.add(v.axis)
  const {axis,key,target,scale,tolerance,readings}=v
  measurementReview(scale,target,readings,tolerance)
  if([scale,target,tolerance,...readings].some(n=>n<.001||n>1e7))throw Error('Check calibration units and precision')
  return {axis,key,target,scale,tolerance,readings:[...readings]}
 })
 return {test:raw.test,samples}
}
function guideRecord(p){return cleanGuide(p.guide||{test:'',samples:[]})}
function guideAxes(p){return [...'XYZ'.slice(0,Math.min(3,p.axes))]}
function guideScale(p,axis){
 const s=p[axisMode(p)],r=s?.rows['XYZ'.indexOf(axis)]
 return r?motorPlan(r,s.drive===driveTypes[2]).scale:null
}
function addSample(p,axis,data){
 if(!guideAxes(p).includes(axis))throw Error('Choose a linear axis')
 const travel=p['travel'+axis]
 const scale=guideScale(p,axis)??data.scale
 const g=guideRecord(p)
 const row={...data,scale,axis,key:guideKey(p)}
 const result=cleanGuide({...g,samples:[...g.samples.filter(v=>v.axis!==axis),row]})
 if(!travel||row.target>travel||row.readings.some(n=>n>travel))throw Error('Target and readings must fit recorded travel')
 return result
}
function calibrationRows(p){
 const g=guideRecord(p),key=guideKey(p)
 return guideAxes(p).map(axis=>{
  const row=g.samples.find(v=>v.axis===axis)
  if(!row)return {axis,status:'Missing',detail:'Enter measured distances'}
  const r=measurementReview(row.scale,row.target,row.readings,row.tolerance)
  const stale=row.key!==key||row.target>p['travel'+axis]||row.readings.some(n=>n>p['travel'+axis])||(guideScale(p,axis)??row.scale)!==row.scale
  const status=stale?'Outdated':r.unstable?'Repeat readings':r.within?'Within tolerance':'Review scale'
  const detail='Mean '+fmt(r.mean)+' mm · spread '+fmt(r.spread)+' mm · error '+fmt(r.error)+' mm'+(!stale&&r.suggested?' · suggested '+r.suggested+' steps/mm':'')
  return {axis,status,detail,row}
 })
}
function guideSteps(p){
 const list=[],add=(name,action,state,detail)=>list.push({name,action,state,detail})
 function item(name,action,fn){
  try{const [state,detail]=fn();add(name,action,state,detail)}
  catch(e){add(name,action,'Review',e.message)}
 }
 item('Machine and travel',3,()=>{
  checkMachine(p)
  return ['Recorded',p.machineModel+' · '+guideAxes(p).map(a=>p['travel'+a]).join(' × ')+' mm · '+p.maxFeed+' mm/min']
 })
 item('Base wiring','wire',()=>{
  const d=checkedDesign(p)
  return ['Mapped',d.name+' · '+d.volts+' V · '+d.keys.length+' signals']
 })
 item('Motors and sensors',17,()=>{
  if(!axisMode(p))return ['Manual','Signal map only. Review motion parameters externally.']
  axisExport(p)
  return ['Recorded',p.controller+' · '+p.limitType]
 })
 item('Machine layout',14,()=>{
  if(!p.layoutPlan)return ['Pending','Choose the head, gantry and auxiliary equipment.']
  const l=layoutPlan(p,p.layoutPlan)
  return [l.issues.length?'Review':'Recorded',l.motors+' motors · '+l.inputs+' inputs · '+l.outputs+' outputs. '+(l.issues.length?l.issues.length+' layout findings. '+l.issues[0]:'')]
 })
 item('Motherboard and expansion',15,()=>{
  const a=auditRack(p,p.expansion||emptyRack())
  const current=p.boardReview?.key===rackKey(p,a.rack)
  const states=current?p.boardReview.states:[]
  return [a.issues.length||states.includes('Issue')?'Review':!current||states.includes('Pending')?'Pending':'Recorded',
   a.required.length+' additional functions · '+a.issues.length+' allocation issues · '+a.advice.length+' advisories']
 })
 item('Chip and firmware',16,()=>{
  const a=prepAudit(p,p.preparation||blankPrep())
  return [a.issues.length?'Review':a.done===setupStages.length?'Recorded':'Pending',a.done+' of '+setupStages.length+' reviews recorded · '+a.issues.length+' findings. '+(a.issues[0]||'')]
 })
 item('Axis calibration','calibrate',()=>{
  const rows=calibrationRows(p)
  return [rows.every(v=>v.status==='Within tolerance')?'Recorded':'Review',rows.map(v=>v.axis+' · '+v.status).join(' / ')]
 })
 item('Virtual commissioning','test',()=>{
  const g=guideRecord(p)
  if(g.test!==guideKey(p))return [g.test?'Outdated':'Pending','Run the training PLC against simulated limits, guard and stop inputs.']
  const rows=faultRows(p)
  return ['Simulated',rows.length+' cases · '+rows.filter(v=>!v.blocked).length+' undetected by the pull-up model. Review independent protection.']
 })
 item('Drivers and sensors',20,()=>{
  if(!p.components)return ['Pending','Select driver and sensor interfaces and check STEP timing.']
  const r=componentReview(p,p.components)
  return [r.issues.length?'Review':'Recorded',r.rows.length+' base channels · '+r.issues.length+' open findings']
 })
 item('Carrier layout',21,()=>{
  if(!p.carrier)return ['Optional','Customize header placement and estimate external power requirements.']
  const d=checkedDesign(p),ratings=carrierBudget(p,p.carrier)
  return [ratings.some(r=>r.status!=='Within entered budget')?'Review':'Recorded',d.headers.length+' connectors · '+ratings.map(r=>r.rail+' '+r.status).join(' · ')]
 })
 return list
}
function guideReport(p){
 p=validate(p)
 const section=(name,txt)=>'<h2>'+esc(name)+'</h2><pre>'+esc(txt)+'</pre>'
 const lines=guideSteps(p).map((s,i)=>(i+1)+'. '+s.name+' · '+s.state+'\n'+s.detail).join('\n\n')
 const block=(name,fn)=>{try{return section(name,fn())}catch(e){return section(name,'Review · '+e.message)}}
 const drawing=(name,fn)=>{try{return '<h2>'+esc(name)+'</h2>'+fn()}catch(e){return section(name,e.message)}}
 const layout=()=>layoutPlan(p,p.layoutPlan)
 const report=projectReport(p)
 const appendix=section('Setup guide · offline planning only',lines)+
 (p.carrier?drawing('Carrier placement',()=>carrierDrawing(checkedDesign(p)))+block('Harness and external power',()=>carrierSummary(p)):'')+
 drawing('Base wiring',()=>wiringSVG(p))+
 (p.layoutPlan?drawing('Device layout',()=>layoutSVG(p,layout()))+block('Components · '+p.currency,()=>layout().rows.map(r=>r.name+' × '+r.qty+' · '+(r.unit?r.total:'Unpriced')).join('\n')):'')+
 drawing('Expansion study',()=>rackSheet(p,auditRack(p,p.expansion||emptyRack())))+
 block('Board review',()=>rackReport(p,auditRack(p,p.expansion||emptyRack()),p.boardReview))+
 (p.components?block('Controller components',()=>componentText(componentReview(p,p.components))):'')+
 block('Firmware preparation',()=>prepText(p,p.preparation||blankPrep(),''))+
 block('Controller settings · review only',()=>JSON.stringify(axisExport(p),null,2))+
 section('Linear calibration',calibrationRows(p).map(({axis,status,detail,row})=>axis+' · '+status+'\n'+detail+(row?'\n'+row.scale+' steps/mm · target '+row.target+' ± '+row.tolerance+' mm · readings '+row.readings.join(', '):'')).join('\n\n'))+
 block('Virtual commissioning',()=>guideRecord(p).test===guideKey(p)?benchReport(p):'No current simulation recorded.')+
 section('Service log',(p.serviceLog||[]).map(v=>[v.date,v.type,v.by,v.notes,v.due].join(' · ')).join('\n')||'No entries')
 return report.replace('</body>',()=>'<style>svg{max-width:100%;max-height:90vh}pre{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5}h2{break-after:avoid}svg{break-inside:avoid}</style>'+appendix+'</body>')
}
function guideView(){
 const steps=guideSteps(job)
 return '<div class="spread"><h2>New CNC Machine Wizard</h2><div class="row"><button id="guideMachine">Machine JSON</button><button class="primary" id="guideReport">Printable setup report</button></div></div>'+
 '<p>Work through the sections in order. Apply edits in each section, return here and save the project. Recorded values and simulations cannot establish physical readiness.</p>'+
 '<div id="guideFlow">'+steps.map((s,i)=>'<button data-guide="'+s.action+'"><span>'+(i+1)+'</span><div><b>'+esc(s.name)+'</b><small>'+esc(s.detail)+'</small></div><strong class="'+(['Review','Outdated','Pending','Manual'].includes(s.state)?'attention':'')+'">'+s.state+'</strong></button>').join('')+'</div>'+
 '<p>The printable report includes private review notes and service records. Machine JSON omits these and requires a consistent machine definition. Use .ocnc to transfer the whole project.</p>'
}
function startGuide(){
 const p=job
 $('#guideReport').onclick=()=>safe(()=>download('Machine-setup.html',guideReport(p),'text/html'))
 $('#guideMachine').onclick=()=>safe(()=>download('Omega-machine.json',JSON.stringify(machineFile(p),null,2),'application/json'))
 for(const button of document.querySelectorAll('[data-guide]'))button.onclick=()=>safe(()=>{
  const k=button.dataset.guide
  if(k==='wire'){wiringLab();return}
  if(k==='calibrate'){guideMeasure();return}
  if(k==='test'){
   const result=benchReport(p)
   job=validate({...p,guide:{...guideRecord(p),test:guideKey(p)}})
   markDirty();editor()
   show('Virtual commissioning','<pre>'+esc(result)+'</pre><button id="guideLog">Download results</button>')
   $('#guideLog').onclick=()=>download('Virtual-commissioning.txt',result)
   return
  }
  tab=Number(k);editor();scrollTo(0,0)
 })
}
function guideMeasure(){
 show('Linear calibration','<p>Enter 3–20 existing measurements in mm. The worksheet supplies steps/mm when available. Recording replaces this axis record and never changes motor settings.</p>'+
 '<div class="fields"><label>Axis<select id="gcAxis">'+guideAxes(job).map(a=>'<option>'+a+'</option>').join('')+'</select></label>'+
 ['Scale · steps/mm','Target · mm','Tolerance · mm'].map((v,i)=>'<label>'+v+'<input type="number" step="any" id="gc'+i+'"></label>').join('')+'</div><label>Measurements · spaces or new lines<textarea id="gcValues" maxlength="600"></textarea></label><p id="gcResult"></p><button id="gcRecord">Record measurements</button>')
 const axis=$('#gcAxis'),values=$('#gcValues'),out=$('#gcResult')
 axis.onchange=()=>{
  const r=calibrationRows(job).find(v=>v.axis===axis.value),scale=guideScale(job,axis.value)
  const row=r.status==='Outdated'?null:r.row
  $('#gc0').disabled=scale!==null
  $('#gc0').value=scale??row?.scale??''
  $('#gc1').value=row?.target??'';$('#gc2').value=row?.tolerance??''
  values.value=row?.readings.join(' ')||''
  out.textContent=r.status+' · '+r.detail
 }
 $('#gcRecord').onclick=()=>{
  try{
   const [scale,target,tolerance]=[0,1,2].map(i=>$('#gc'+i).valueAsNumber)
   const guide=addSample(job,axis.value,{scale,target,tolerance,readings:values.value.trim().split(/\s+/).map(Number)})
   job=validate({...job,guide});markDirty();editor();axis.onchange()
  }catch(e){out.textContent=e.message}
 }
 axis.onchange()
}
