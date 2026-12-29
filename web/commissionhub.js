// The review compares applied studies only. Operator notes never clear findings.
const hubGuide=[
 'Identify the machine, controller and usable travel. Confirm the axis count before assigning hardware.',
 'Review motherboard and cabinet assignments. Compare field devices with the virtual PLC inputs and outputs.',
 'Match the sequence and build targets to the board. Resolve stale firmware and timing studies.',
 'Compare the communication source with field I/O and the operator panel. Review captured evidence separately.',
 'Compare drive settings with the controller. Check limits, then exercise the virtual inputs below.',
 'Collect acceptance and maintenance evidence. Export the project and outstanding findings for independent review.'
]
function hubClean(v){
 if(!Array.isArray(v)||v.length!==hubGuide.length)throw Error('Expected six commissioning notes.')
 return v.map(n=>{
  if(n===null)return null
  if(typeof n?.note!=='string'||!n.note.trim()||n.note.length>500||typeof n.key!=='string'||!/^[a-f0-9]{8}$/.test(n.key))throw Error('Invalid commissioning note.')
  return {note:n.note.trim(),key:n.key}
 })
}
function hubSeed(project){
 const p=validate(project),source=p.fieldIO?.source||p.modbus?.source||(p.hmi?.source==='demo'?'demo':p.hmi?.source==='project'||p.rungs.length?'project':'demo')
 if(!p.fieldIO){
  p.fieldIO=source==='demo'?fioDefault():fioFromLadder(p)
  if(source==='demo')p.fieldIO.rows.push(fioRow('Pushbutton (+24 V)','I4',3,'Reset count'),fioRow('Pushbutton (+24 V)','I5',4,'Lamp test'))
 }
 if(!p.driveStudy)p.driveStudy=dvtDefault(p)
 if(!p.hmi)p.hmi=hmiTemplate(p,source)
 if(!p.modbus){
  const tags=[...new Set(p.fieldIO.rows.map(r=>r.tag))]
  p.modbus={...mdbDefaults(),source,rows:tags.map(tag=>({tag,fc:tag[0]==='I'?2:1,offset:+tag[1]}))}
 }
 return validate(p)
}
function hubReview(project){
 const p=validate(project),report=platformReview(p),checks=[]
 function add(phase,tab,name,state,detail){checks.push({phase,tab,name,state,detail})}
 const issue=(phase,tab,name,detail)=>add(phase,tab,name,'Review',detail)
 const missing=(phase,tab,name,detail)=>add(phase,tab,name,'Pending',detail)
 const rowNames=['Machine I/O','Motion drives','Operator panel','Modbus']
 for(const [i,[key,phase,tab]] of [['fieldIO',1,51],['driveStudy',4,52],['hmi',4,49],['modbus',3,50]].entries()){
  if(!p[key])missing(phase,tab,rowNames[i],'No applied study. Add a starting map or open the editor.')
 }
 if(p.boardStudio&&(p.boardStudio.board!==p.board||p.boardStudio.axes!==p.axes))issue(1,32,'Motherboard','Board or axis count differs from the project.')
 for(const [name,tab,v] of [['Firmware build',35,p.embedded],['Sequence',34,p.sequenceCore],['Pin study',45,p.ioStudy]]){
  if(v&&v.board!==p.board)issue(2,tab,name,v.board+' differs from '+p.board+'.')
 }
 if(p.fwScript&&!p.fwScript.targets.includes(p.board))issue(2,28,'Firmware simulation','The board is absent from the target list.')
 if(p.fwParams){
  const review=fwpReview(p,p.fwParams.current)
  for(const message of review.issues)issue(2,55,'Firmware parameters',message)
 }
 if(p.driveStudy){
  const run=dvtRun(p,p.driveStudy),setup=p[axisMode(p)]
  for(const msg of run.issues)issue(4,52,'Motion drives',msg)
  run.axes.forEach((a,i)=>{
   const r=p.driveStudy.rows[i],row=setup?.rows[i]
   if(r.kind!==dvtMotors[driveTypes.indexOf(setup?.drive||p.driverType)])issue(4,52,a.name+' drive',r.kind+' differs from the selected controller drive type.')
   if(row){
    const scale=row.pulses*row.micro*row.ratio/row.lead
    if(Math.abs(scale-a.scale)>1e-6*Math.max(1,scale))issue(4,52,a.name+' scaling',dvtNum(a.scale)+' pulses/mm in drive study vs '+dvtNum(scale)+' in controller setup.')
    if(r.rate>row.rate||r.accel>row.accel||r.distance>row.travel)issue(4,17,a.name+' limits','Drive study exceeds configured feed, acceleration or travel.')
   }
  })
 }
 const v=p.fieldIO
 const problems=v?fioReview(p,v).issues:[]
 for(const msg of problems)issue(1,51,'Field map',msg)
 if(p.modbus)for(const msg of mdbIssues(p,p.modbus))issue(3,50,'Modbus',msg)
 if(p.hmi)for(const msg of hmiIssues(p,p.hmi))issue(4,49,'HMI',msg)
 if(v){
  const tags=new Set(v.rows.map(r=>r.tag)),logic=hmiLogic(p,v.source)
  const contacts=new Set(logic.rungs.flatMap(r=>[...r.branches.flat(),r.reset].map(t=>t.replace(/^!/,''))).filter(t=>plcInputs.includes(t)))
  for(const tag of contacts)if(!tags.has(tag))issue(1,51,'PLC input',tag+' is unmapped and will stay off.')
  for(const r of logic.rungs)if(plcCoils.includes(r.out)&&!tags.has(r.out))issue(1,51,'PLC output',r.out+' has no mapped field response.')
  if(!logic.rungs.length)issue(2,12,'Project ladder','No ladder networks are applied.')
  for(const [name,phase,tab,map] of [['Modbus',3,50,p.modbus],['HMI',4,49,p.hmi]]){
   if(!map)continue
   if(map.source!==v.source){issue(phase,tab,name,'Source differs from Machine I/O. Excluded from shared scans.');continue}
   const mapped=name==='HMI'?map.pages.flatMap(page=>page.slots.filter(Boolean)):map.rows
   for(const t of new Set(mapped.map(r=>r.tag)))if('IQ'.includes(t[0])&&!tags.has(t))issue(phase,tab,name,t+' has no field channel.')
  }
 }
 const phases=report.phases.map((s,i)=>{
  const tasks=[...checks.filter(c=>c.phase===i),...s.tasks]
  const key=platformHash([report.phases.slice(0,i+1).map(a=>a.key),tasks.map(t=>[t.name,t.state,t.detail]),i>0?[p.rungs,p.fieldIO]:null,i>=3?[p.hmi,p.modbus]:null])
  const saved=p.hubNotes?.[i]
  return {name:s.name,tasks,key,note:saved?.note||'',stale:!!saved&&saved.key!==key,
   open:tasks.filter(t=>!t.recorded&&t.state!=='Simulated').length}
 })
 return {phases,checks,canScan:!!v&&!problems.length&&!!hmiLogic(p,v.source).rungs.length}
}
function hubScan(p,s,inputs,fault,ack){
 const v=p.fieldIO,values=fioStep(p,v,s,inputs,fault,ack)
 const bus=p.modbus?.source===v.source?p.modbus.rows.map((r,i)=>mdbExchange(p.modbus,r,((s.tick-1)*p.modbus.rows.length+i+1)&65535,s,0)):[]
 const panel=p.hmi?.source===v.source?p.hmi.pages.flatMap(page=>page.slots.filter(Boolean).map(w=>
  [page.name,w.label,w.tag,['meter','number'].includes(w.type)?s.values[w.tag]||0:+s.bits[w.tag]])):[]
 return {scan:s.tick,open:fault<0?'':fioTerminal(v.rows[fault]),inputs:inputs.slice(),ack,values,bus,panel,
  alarms:tagRange('A',4).filter(k=>s.bits[k])}
}
function hubFiles(p,r,frames){
 const files={}
 const put=(folder,bundle)=>{for(const [name,data] of Object.entries(bundle))files[folder+'/'+name]=data}
 put('Checkpoint',platformFiles(p))
 const lines=[['Phase','Item','Status','Detail']]
 for(const phase of r.phases){
  for(const t of phase.tasks)lines.push([phase.name,t.name,t.state,t.detail])
  if(phase.note)lines.push([phase.name,'Note',phase.stale?'Outdated':'Saved',phase.note])
 }
 files['Suite/Review.csv']=csvTable(lines)
 files['Suite/Readme.txt']=['Virtual tests only. No device connection or authorization to operate.',
  frames.length+' shared scans retained. Channel inputs are percentages. Unmapped inputs stay off.',
  'HMI and Modbus are sampled only for a matching field map source. Motion and station simulations are independent.',
  'Review.csv includes open tasks, configuration conflicts and notes. Inspect unavailable exports in Handoff.html.'].join('\n')
 if(p.driveStudy)put('Drives',dvtFiles(p,p.driveStudy,dvtRun(p,p.driveStudy),-1))
 if(p.fieldIO){
  put('Field',fioFiles(p,p.fieldIO,frames.at(-1)?.values,frames.map(f=>[f.scan,f.open,...f.values.map(v=>v.signal),...f.values.map(v=>+v.bit)])))
  files['Suite/Inputs.csv']=csvTable([['Scan','Open','Acknowledge','Latched alarms',...p.fieldIO.rows.map(fioTerminal)],...frames.map(f=>[f.scan,f.open,+f.ack,f.alarms.join(' '),...f.inputs])])
 }
 if(p.modbus){
  files['Bus/Map.json']=JSON.stringify({format:'Omega Modbus 1',map:p.modbus},null,2)
  files['Bus/Reads.csv']=csvTable([['Scan','Tag','Value','Result','Request','Response'],...frames.flatMap(f=>f.bus.map(b=>[f.scan,b.tag,b.value??'',b.result,b.tx,b.rx]))])
 }
 if(p.hmi){
  files['Panel/Panel.json']=JSON.stringify({format:'Omega operator panel',version:1,layout:p.hmi},null,2)
  files['Panel/Display.csv']=csvTable([['Scan','Screen','Label','Tag','Value'],...frames.flatMap(f=>f.panel.map(row=>[f.scan,...row]))])
 }
 if(p.automation)files['Suite/Station.json']=JSON.stringify(autoSuite(p,p.automation),null,2)
 return buildFiles(p,files)
}
let hubResume=null
function hubView(){
 return `<section class="panel" id="hubHome">
 <div class="spread"><h2>Commissioning suite</h2><div class="row"><button id="hubCycle">Automation studio</button><button id="hubMotion">First motion</button><button id="hubWizard">New machine wizard</button><button id="hubSeed">Add missing studies</button><button id="hubZip" class="primary">Export machine ZIP</button></div></div>
 <p>Offline engineering review · No physical control or safety approval. Exports contain the full project, applied studies and notes. Review before sharing.</p>
 <div id="hubAsset"></div>
 <div id="hubNav"></div>
 <div id="hubPanel">
 <div><div class="spread"><h3 id="hubTitle"></h3><div class="row"><button id="hubBack">Previous</button><button id="hubNext">Next phase →</button></div></div>
 <p id="hubGuide"></p><div id="hubTasks"></div>
 <label id="hubNoteLabel" for="hubNote">Phase note</label><textarea id="hubNote" rows="2" maxlength="500" placeholder="Record observations or outstanding measurements"></textarea>
 <button id="hubRecord">Record note</button></div>
 <div id="hubLinks"><h3>Configuration checks</h3><div id="hubFindings"></div>
 <h3>Applied studies</h3><div id="hubStudies"></div></div></div>
 <div id="hubTests"></div>
 <div class="spread"><h3>Shared virtual test</h3><div class="row"><button id="hubStep">Step 100 ms</button><button id="hubFive" class="primary">Step 500 ms</button><button id="hubAck">Acknowledge</button><button id="hubReset">Reset</button></div></div>
 <p id="hubSource"></p><div id="hubInputs"></div><label>Open field circuit<select id="hubFault"></select></label>
 <p id="hubState" role="status"></p><div id="hubReadings"></div>
 <p id="hubInfo" role="status"></p>
 <p>Each scan samples field inputs, evaluates the ladder and reads matching HMI and Modbus tags. Open inputs read false. Open outputs lose their field response. Acknowledging cleared alarms can resume virtual outputs. Motion and station simulations are separate.</p>
 <p>Export before saving or leaving to retain the last 500 scans. Save the project to keep studies and recorded notes. Configuration changes can mark notes outdated.</p></section>`
}
function startCommissionHub(){
 const el=k=>$('#hub'+k)
 let r=hubReview(job),index=hubResume??0,state,frames=[],inputs=[]
 hubResume=null
 const drafts=r.phases.map(s=>s.note)
 function go(n){
  hubResume=index;guidedMode=false;tab=n;editor();scrollTo(0,0)
 }
 function button(label,fn){
  const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b
 }
 function phase(i){
  index=i
  const s=r.phases[i]
  el('Nav').replaceChildren(...r.phases.map((a,j)=>{
   const b=button('',()=>phase(j))
   b.innerHTML='<b>0'+(j+1)+'　'+esc(a.name)+'</b><small>'+a.open+' open'+(a.stale?' · Note outdated':a.note?' · Note saved':'')+'</small>'
   b.setAttribute('aria-pressed',String(i===j))
   return b
  }))
  el('Title').textContent=s.name
  el('Guide').textContent=hubGuide[i]
  el('Back').disabled=i===0;el('Next').disabled=i===r.phases.length-1
  el('Note').value=drafts[i]
  el('NoteLabel').textContent=s.stale?'Outdated note · Check settings before recording again':'Phase note · Does not clear open items'
  el('Tasks').replaceChildren(...s.tasks.map(t=>{
   const b=button('',()=>go(t.tab))
   b.innerHTML='<span><b>'+esc(t.name)+'</b><small>'+esc(t.detail)+'</small></span><strong>'+esc(t.state)+' →</strong>'
   return b
  }))
  if(!s.tasks.length)el('Tasks').textContent='No applicable tasks in this phase.'
 }
 function dashboard(){
  const open=r.phases.reduce((n,s)=>n+s.open,0)
  el('Asset').innerHTML='<div><small>'+esc(job.id)+' · '+esc(job.revision||'Draft')+'</small><h2>'+esc(job.machineModel||job.name)+'</h2></div><div>'+esc(job.board)+'<small>'+esc(job.controller)+' · '+job.axes+' axes</small></div><div>'+open+' open items<small>'+r.checks.length+' configuration findings</small></div>'
  el('Findings').replaceChildren(...r.checks.map(c=>button(c.name+' · '+c.detail,()=>go(c.tab))))
  if(!r.checks.length)el('Findings').textContent='No conflicts detected by the listed checks. Review the phase tasks separately.'
  const studies=[['Board',32,job.boardStudio],['Sequence',34,job.sequenceCore],['Firmware',35,job.embedded],['Machine I/O',51,job.fieldIO],['Drives',52,job.driveStudy],['HMI',49,job.hmi],['Modbus',50,job.modbus],['Automation',48,job.automation],['Diagnostics',54,job.connectionDesk],['Parameters',55,job.fwParams],['Build history',56,job.buildHistory?.length],['3D commissioning',57,job.twinLab],['Sensor cycles',58,job.feedback],['PLC studio',59,job.plcTarget!==undefined],['Controller I/O',60,job.pinBridge],['Deployment rehearsal',61,job.rehearsal]]
  el('Studies').replaceChildren(...studies.map(([name,n,v])=>button(name+' · '+(v?'Applied':'Open'),()=>go(n))))
  const tests=[]
  if(job.sequenceCore){
   const cases=scChecks(job.sequenceCore)
   tests.push(['Firmware sequence',cases.filter(x=>x.pass).length+' / '+cases.length+' virtual checks passed'])
  }
  if(job.driveStudy){
   const drive=dvtRun(job,job.driveStudy)
   tests.push(['Synchronized move',dvtNum(drive.total)+' s · '+drive.axes.length+' axes · '+drive.issues.length+' drive findings'])
  }
  if(job.automation){
   const cases=autoSuite(job,job.automation)
   tests.push(['Station scenarios',cases.filter(x=>x.pass).length+' / '+cases.length+' expected outcomes'])
  }
  el('Tests').innerHTML=tests.map(([name,result])=>'<div><b>'+esc(name)+'</b><small>'+esc(result)+'</small></div>').join('')
  el('Seed').disabled=!!(job.fieldIO&&job.driveStudy&&job.hmi&&job.modbus)
  phase(index)
 }
 el('Back').onclick=()=>phase(index-1)
 el('Next').onclick=()=>phase(index+1)
 el('Note').oninput=()=>{drafts[index]=el('Note').value;el('NoteLabel').textContent='Unrecorded draft · Record the note before leaving'}
 el('Record').onclick=()=>safe(()=>{
  const notes=job.hubNotes?.slice()||Array(6).fill(null),note=drafts[index].trim()
  notes[index]=note?{note,key:r.phases[index].key}:null
  job=validate({...job,hubNotes:notes});markDirty();drafts[index]=note
  r=hubReview(job);phase(index);el('Info').textContent=note?'Note recorded. Save the project.':'Note cleared.'
 })
 el("Cycle").onclick=()=>safe(()=>cyStudio(job,next=>{job=next;markDirty();editor()}))
 el("Motion").onclick=()=>safe(()=>fmStudio(job))
 el('Wizard').onclick=()=>setupWizard(job.wizardSpec)
 el('Seed').onclick=()=>safe(()=>{
  const next=hubSeed(job)
  if(!confirm('Add missing Machine I/O, motion, HMI and Modbus studies with example settings? Existing studies stay unchanged. This resets the test.'))return
  job=next;markDirty();r=hubReview(job);dashboard();reset()
  el('Info').textContent='Examples added. Check device assignments and ratings, then save the project.'
 })
 function reset(){
  state=newScan();frames=[];inputs=[]
  const v=job.fieldIO
  el('Inputs').replaceChildren();el('Readings').replaceChildren()
  el('Ack').disabled=true
  for(const k of ['Step','Five','Fault','Reset'])el(k).disabled=!r.canScan
  el('State').textContent=r.canScan?'Scan 0 · Set inputs and step to read signals.':'Add a valid field map and ladder to run the shared test.'
  el('Source').textContent=v?hmiSources[v.source]+' · Unmapped inputs stay off.':'Add missing studies to start with the project ladder or feeder demo.'
  el('Fault').replaceChildren(new Option('No fault','-1'))
  if(!r.canScan)return
  v.rows.forEach((row,i)=>{
   inputs.push(0);el('Fault').append(new Option(fioTerminal(row)+' · '+row.label,i))
   if(!fioInput(row))return
   const label=document.createElement('label'),input=document.createElement('input'),title=document.createElement('span')
   input.type=fioAnalog(row)?'range':'checkbox';input.value=0;input.dataset.hub=row.tag
   function refresh(){
    inputs[i]=fioAnalog(row)?+input.value:input.checked?100:0
    title.textContent=row.tag+' · '+row.label+' · '+fioSignal(row,inputs[i])
   }
   input.oninput=()=>{refresh();pending()};refresh()
   label.append(title,input);el('Inputs').append(label)
  })
 }
 function pending(){el('State').textContent='Inputs changed. Step to refresh the last sampled values.'}
 el('Fault').onchange=pending
 function step(n,ack=false){
  for(let j=0;j<n;j++)frames.push(hubScan(job,state,inputs,+el('Fault').value,ack))
  frames=frames.slice(-500)
  const f=frames.at(-1)
  el('State').textContent='Scan '+f.scan+' · '+f.scan*100+' ms · '+(f.alarms.length?'Outputs inhibited · '+f.alarms.join(', '):'No latched alarms')+' · '+f.bus.length+' Modbus reads · '+f.panel.length+' panel tags'
  el('Ack').disabled=!f.alarms.some(t=>!state.active[t])
  el('Readings').innerHTML=assistTable(['Terminal','Device','Field','PLC','HMI','Modbus'],job.fieldIO.rows.map((row,i)=>{
   const val=f.values[i],tag=row.tag
   return [fioTerminal(row),row.label,val.signal,tag+' · '+Number(val.bit),f.panel.filter(x=>x[2]===tag).map(x=>x[1]+' '+x[3]).join(', ')||'—',f.bus.filter(b=>b.tag===tag).map(b=>'FC0'+b.fc+' / '+b.offset+' · '+(b.value??b.result)).join(', ')||'—']
  }))
 }
 el('Step').onclick=()=>step(1);el('Five').onclick=()=>step(5)
 el('Ack').onclick=()=>step(1,true);el('Reset').onclick=reset
 el('Zip').onclick=()=>safe(()=>{
  if(drafts.some((draft,i)=>draft.trim()!==r.phases[i].note)&&!confirm('Export without unrecorded note edits?'))return
  const files=hubFiles(job,r,frames),review=JSON.parse(files['Review.json'])
  el('Info').textContent=Object.keys(files).length+' files · '+(review.omitted.length+review.unavailable.length)+' unavailable reports. See Handoff.html.'
  download('Commissioning-suite.zip',engineeringZip(files),'application/zip')
 })
 dashboard();reset()
}
