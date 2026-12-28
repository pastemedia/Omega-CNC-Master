// Computed from applied project evidence. Never store a derived readiness flag.
const assistScope='Offline assessment only. Verify hardware and protective functions independently. No motion, device writes or authorization to operate.'
const assistSteps={
 3:['Equipment','Compare the nameplate, controller, revision and travel with the machine manual.'],
 2:['Controller','Check the selected board and signal assignments against the manufacturer’s pinout.'],
 18:['Finishing setup','Review the virtual station inputs and OEM process limits.'],
 32:['Board & pins','Review pin conflicts, logic levels and driver ratings in the board study.'],
 38:['Fresh chip','Reconcile package, supply and clock with the exact part record.'],
 37:['Cabinet','Compare harness labels and isolation ratings with the electrical drawings.'],
 15:['Wiring','Reconcile expansion channels and document the continuity review.'],
 16:['Chip preparation','Confirm the target and the independent verification record.'],
 17:['Motor settings','Reconcile mechanics, axis travel and drive settings with the worksheet.'],
 40:['Controller link','Compare a single saved report with the current project and baseline.'],
 29:['Commissioning','Complete the independent inspection and record repeat measurements.'],
 30:['Maintenance','Review service intervals, parts and open faults with a qualified technician.']
}
function assistAdvice(name){
 const rules=[
  [/limit|homing/i,'Compare idle, trip and release levels with contact polarity and the assigned input.'],
  [/direction/i,'Compare the drive orientation and recorded direction with the worksheet.'],
  [/backlash/i,'Review mechanical play and coupling condition before considering compensation.'],
  [/distance|scale/i,'Check units, steps per revolution and measurement spread. Recheck backlash before reviewing scale.'],
  [/home return/i,'Compare repeated return offsets with the reference and switch repeatability.'],
  [/travel/i,'Reconcile usable travel with measured clearances and the controller record.'],
  [/alignment|squareness/i,'Review reference surfaces, side offsets and diagonals before scale adjustments.'],
  [/emergency|guard/i,'Keep equipment isolated pending independent safety review.']
 ]
 return rules.find(([re])=>re.test(name))?.[1]||assistSteps[29][1]
}
function assistReport(p,today=localDay()){
 const service=mtReport(p,today),actions=[],pins=[],axes=[]
 const hardware=!!platforms[p.board]&&!p.finish
 const steps=[3,...(p.finish?[18]:hardware?[2,32,38,37,15,16,17]:[2]),...(p.controllerLink||p.controller.startsWith('GRBL')?[40]:[]),...(hardware||p.acceptance?[29]:[]),30]
 const rows=buildReview(p).filter(row=>steps.includes(row.tab))
 const add=(tab,level,title,detail,advice=assistSteps[tab][1])=>{
  if(!actions.some(a=>a.tab===tab&&a.title===title&&a.detail===detail))actions.push({tab,level,title,detail,advice})
 }
 const inspect=(tab,fn)=>{try{fn()}catch(e){add(tab,'Review',assistSteps[tab][0],e.message)}}
 if(!p.machineModel.trim()||!p.revision.trim())add(3,'Missing','Machine identity','Record the machine name and board revision.')
 if(p.controller==='Unspecified')add(3,'Missing','Controller profile','Select the controller listed in the equipment documentation.')
 if(hardware)inspect(2,()=>{
  const d=design(p)
  for(const issue of d.issues)add(2,'Review','Pin conflict',issue)
  if(p.controller.startsWith('GRBL')&&!fixedAxisPins(p))add(2,'Review','Custom GRBL target','Standard AVR pin compatibility is unverified for '+p.board+'.')
  for(const signal of d.keys){
   const assigned=d.map[signal],expected=fixedAxisPins(p)?grblMap[signal]:null
   const mismatch=fixedAxisPins(p)&&(!expected||assigned!==expected)
   const shared=d.pins.filter(pin=>pin===assigned).length>1
   if(mismatch)add(2,'Review',signal,assigned+' differs from '+(expected||'the supported AVR signal set')+'.')
   pins.push([signal,assigned,expected||'—',shared?'Shared':mismatch?'Mismatch':expected?'Matches map':'Verify externally'])
  }
  if(p.axes>3)add(29,'Review','Auxiliary axes','Linear XYZ calibration does not cover the auxiliary axes.')
 })
 if(hardware&&p.boardStudio)inspect(32,()=>{
  const board=mbInspect(p)
  for(const msg of [...board.errors,...board.warnings])add(32,'Review','Board study',msg)
 })
 if(hardware&&p.components)inspect(32,()=>{
  for(const msg of componentReview(p,p.components).issues)add(32,'Review','Drive & sensor interface',msg)
 })
 if(p.controllerLink)inspect(40,()=>{
  const r=linkReview(p,p.controllerLink)
  for(const issue of r.issues)add(40,'Review','Log review',issue)
  for(const e of r.events.filter(e=>e.type==='Fault').slice(0,20))
   add(40,'Review','Recorded fault · line '+e.line,e.message,'Check the exact firmware manual and compare the event with the service journal.')
  for(const [id,label,value,old,delta,target,status] of r.settings){
   if(status==='Changed'||delta==='Changed')add(40,'Review',id+' · '+label,'Reported '+value+(delta==='Changed'?' · baseline '+old:'')+(status==='Changed'?' · worksheet '+target:''))
  }
  if(r.frames.at(-1)?.pins)add(40,'Review','Last recorded inputs',[...r.frames.at(-1).pins].map(k=>linkPins[k]).join(', '),'Review sensor history. A saved frame cannot establish current input levels.')
 })
 let inspection=null
 if(p.acceptance)inspect(29,()=>{
  inspection=acReview(p,p.acceptance)
  if(inspection.record.checks[1]==='Issue')add(29,'Hold',acChecks[1],'Outstanding issue in the inspection record.',assistAdvice(acChecks[1]))
  if(inspection.stale){
   add(29,'Review','Outdated inspection','Configuration changed. Retain the old record and start a new inspection.')
   return
  }
  for(const t of inspection.results.filter(t=>t.status==='Review'&&t.name!==acChecks[1]))add(29,'Review',t.name,t.detail,assistAdvice(t.name))
  for(const row of inspection.record.rows){
   const checks=inspection.results.filter(t=>t.name.startsWith(row.axis+' '))
   axes.push([row.axis,...['direction','limit','home return','backlash','distance'].map(k=>checks.find(t=>t.name===row.axis+' '+k)?.status||'Pending')])
  }
  if(inspection.pending)add(29,'Missing','Incomplete inspection',inspection.pending+' checks pending. Next record needed · '+inspection.results.find(t=>t.status==='Pending').name)
 })
 for(const f of service.faults)add(30,f.symptom===4?'Hold':'Review','Open #'+f.id+' · '+mtFaults[f.symptom][0],f.date+' · '+f.note,mtAdvice(f.symptom,f.answer))
 for(const t of service.schedules.filter(t=>t.state!=='Planned'))add(30,'Review',t.state+' · '+t.name,mtDue(t))
 for(const t of service.low)add(30,'Review','Low stock · '+t.name,t.qty+' available · minimum '+t.min)
 for(const row of rows){
  if(row.tab===32&&row.state==='Review'&&actions.some(a=>a.tab===32))continue
  if(row.recorded||row.tab===30||row.tab===29&&p.acceptance)continue
  if(row.tab===40&&p.controllerLink)continue
  add(row.tab,row.state==='Pending'?'Missing':'Review',row.name,row.detail)
 }
 if(!service.schedules.length)add(30,'Missing','Service plan','Record the manufacturer’s service interval.')
 const rank={Hold:0,Review:1,Missing:2}
 actions.sort((a,b)=>rank[a.level]-rank[b.level]||steps.indexOf(a.tab)-steps.indexOf(b.tab))
 return {today,scope:assistScope,asset:p.machineModel||p.name,revision:p.revision,board:p.board,controller:p.controller,steps,actions,pins,axes,inspection,service}
}
const assistHeaders=['Priority','Tool','Finding','Evidence','Follow-up']
const assistPins=['Signal','Assigned','AVR GRBL','Map check']
const assistAxes=['Axis','Direction','Limit','Home return','Backlash','Distance']
function assistFiles(p,full=true){
 const r=assistReport(p)
 const rows=r.actions.map(a=>[a.level,assistSteps[a.tab][0],a.title,a.detail,a.advice])
 const table=(headers,data)=>'<table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+data.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><title>Setup review</title><style>body{font:14px/1.5 system-ui;max-width:1100px;margin:3em auto;color:#15314a}table{border-collapse:collapse;width:100%}td,th{text-align:left;vertical-align:top;padding:8px;border-bottom:1px solid #ccd9df;overflow-wrap:anywhere}th{background:#edf6f7}tr{break-inside:avoid}</style><h1>'+esc(r.asset)+'</h1><p>'+[r.revision,r.board,r.controller,r.today].map(esc).join(' · ')+'</p><p>'+assistScope+'</p><h2>Follow-up · '+rows.length+'</h2>'+table(assistHeaders,rows)+(r.axes.length?'<h2>Inspection</h2>'+table(assistAxes,r.axes):'')+(r.pins.length?'<h2>Signal map</h2>'+table(assistPins,r.pins):'')+'</html>'
 const files={'Setup.html':html,'Actions.csv':csvTable([assistHeaders,...rows])}
 if(r.pins.length)files['Pins.csv']=csvTable([assistPins,...r.pins])
 if(full)Object.assign(files,mtFiles(p),r.inspection?acFiles(r.inspection):{})
 return files
}

function assistTable(columns,rows){
 return '<div class="asScroll"><table><thead><tr>'+columns.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function assistView(){
 return `<div id="asStudio">
 <div class="asBanner"><div><small>MACHINE ASSISTANT &nbsp; / &nbsp; OFFLINE REVIEW</small>
 <h2>${esc(job.machineModel||job.name)}</h2><span>${esc(job.board)} · ${esc(job.controller)} · ${esc(job.revision||'Revision missing')}</span></div>
 <div class="row"><button onclick="buildGo()">Guided build</button><button id="asExport">Export setup ZIP</button></div></div>
 <div class="asGrid"><div>
 <div class="panel"><h3>1 · Setup path</h3><div id="asPath"></div></div>
 <div class="panel"><h3>2 · Follow-up</h3><div id="asFilters" class="row"></div><div id="asActions"></div></div>
 </div><div>
 <div class="panel" id="asLab"><h3>Virtual motor &amp; sensor test</h3><div class="row"><label>Axis<select id="asAxis"></select></label><label>Simulated condition<select id="asFault"></select></label></div><div id="asTrace" aria-live="polite"></div></div>
 <div class="panel"><h3>Record a service fault</h3>
 <label>Observed symptom<select id="asSymptom"></select></label>
 <label><span id="asQuestion"></span><select id="asAnswer"><option>Unknown</option><option>Yes</option><option>No</option></select></label>
 <p id="asAdvice" aria-live="polite"></p>
 <div class="row"><label>Technician<input id="asBy" maxlength="80"></label><label>Date<input type="date" id="asDate" value="${localDay()}"></label></div>
 <label>Evidence from the machine record<textarea id="asNote" rows="2" maxlength="600"></textarea></label>
 <button class="primary" id="asAdd">Add to maintenance</button><p id="asResult" role="status"></p></div>
 </div></div>
 <div id="asEvidence"></div>
 <p>${assistScope} Save the project to retain journal entries. The ZIP includes technician notes and applied inspection data.</p></div>`
}
function startAssist(){
 const el=id=>$('#as'+id)
 const fill=(id,options)=>el(id).replaceChildren(...options.map((label,i)=>new Option(label,i)))
 let r,filter='All'
 function showActions(){
  const matching=r.actions.filter(a=>filter==='All'||a.level===filter)
  el('Filters').innerHTML=['All','Hold','Review','Missing'].map(f=>'<button aria-pressed="'+(f===filter)+'" data-filter="'+f+'">'+f+' · '+r.actions.filter(a=>f==='All'||a.level===f).length+'</button>').join('')
  el('Actions').innerHTML=matching.map(a=>`<article class="asItem"><div class="spread"><strong><span class="as${a.level}">${a.level}</span>${esc(a.title)}</strong><button data-tool="${a.tab}">${assistSteps[a.tab][0]} →</button></div><p>${esc(a.detail)}</p><div>${esc(a.advice)}</div></article>`).join('')||'<p>No findings in this filter.</p>'
  el('Actions').scrollTop=0
 }
 function refresh(){
  r=assistReport(job)
  el('Path').innerHTML=r.steps.map((tab,i)=>'<button data-tool="'+tab+'">'+(i+1)+' · '+assistSteps[tab][0]+'</button>').join('')
  showActions()
  const history=r.service.entries.map((e,i)=>['#'+(i+1),e.date,e.kind,e.by,mtDescription(e)]).reverse()
  el('Evidence').innerHTML=(r.axes.length?'<div class="panel"><h3>Commissioning measurements</h3>'+assistTable(assistAxes,r.axes)+'</div>':'')+
   (r.pins.length?'<details class="panel"><summary>Pin assignments · '+r.pins.length+' signals</summary>'+assistTable(assistPins,r.pins)+'</details>':'')+
   '<div class="panel"><div class="spread"><h3>Service history · '+history.length+'</h3><button data-tool="30">Manage service &amp; resolutions →</button></div>'+(history.length?assistTable(['Entry','Date','Type','Technician','Evidence'],history):'No journal entries yet.')+'</div>'
 }
 el('Studio').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.filter){filter=b.dataset.filter;showActions()}
  if(b.dataset.tool){
   if(el('Note').value.trim()&&!confirm('Leave without adding the service note?'))return
   tab=Number(b.dataset.tool);guidedMode=false;editor();scrollTo(0,0)
  }
 }
 el('Export').onclick=()=>safe(()=>download('Machine-setup.zip',engineeringZip(assistFiles(job)),'application/zip'))
 fill('Symptom',mtFaults.map(f=>f[0]))
 function advice(){
  const i=+el('Symptom').value
  el('Question').textContent=mtFaults[i][1]
  el('Advice').textContent=mtAdvice(i,el('Answer').value)
 }
 el('Symptom').onchange=()=>{el('Answer').value='Unknown';advice()}
 el('Answer').onchange=advice
 el('Add').onclick=()=>{
  try{
   const entry={kind:'Fault',by:el('By').value,date:el('Date').value,note:el('Note').value,symptom:+el('Symptom').value,answer:el('Answer').value}
   if(entry.date>localDay())throw Error('Choose an observation date no later than today.')
   job=validate({...job,maintenanceBook:[...(job.maintenanceBook||[]),entry]})
   markDirty();filter='All';refresh()
   el('Note').value=''
   el('Result').textContent='Fault #'+r.service.entries.length+' added. Save your project.'
  }catch(e){el('Result').textContent=e.message}
 }
 advice();refresh()
 if(!r.pins.length){
  el('Lab').textContent='Axis simulation unavailable. Use the manufacturer’s service procedure for this equipment.'
  return
 }
 fill('Axis',[...'XYZAB'.slice(0,job.axes)])
 fill('Fault',axisFaults)
 function trial(){
  try{
   const t=axisTrace(job,+el('Axis').value,axisFaults[+el('Fault').value],job.limitType)
   el('Trace').innerHTML='<p><strong>'+t.axis+' · '+t.motor+'</strong> · '+esc(job.limitType)+'</p>'+assistTable(['Phase','Inputs','Expected','Simulated'],t.rows.map(row=>[row.phase,row.levels,row.expected,row.observed]))+'<p class="'+(t.mismatch?'asWarn':'')+'">'+esc(t.advice)+'</p>'
  }catch(e){el('Trace').textContent=e.message}
 }
 el('Axis').onchange=el('Fault').onchange=trial
 trial()
}
