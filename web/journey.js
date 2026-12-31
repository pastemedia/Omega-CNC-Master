// A project review is a record of engineering work, never a release to operate.
const journeyScope='Offline engineering review. No machine commands or chip writes. Simulation and recorded evidence cannot authorize operation.'
const journeyPaths=['Fresh controller','Existing controller']
const journeyStages=[
 ['Machine identity','Confirm the asset, controller unit, travel and revision.',[0]],
 ['Board and signals','Check the controller, field wiring and signal assignments.',[0,2]],
 ['Controller setup','Prepare the chip or preserve the existing controller settings.',[0,2,5]],
 ['Programming','Review parameters, sequence logic and firmware preparation.',[0,2,3,4,5]],
 ['Virtual tests','Check the machine response and virtual faults.',[0,2,3,4,5,6]],
 ['Commissioning','Review observations, calibration and independent checks.',[0,2,3,4,5,6,7]],
 ['Handoff','Resolve conflicts and collect engineering evidence.',[0,1,2,3,4,5,6,7]]
]
function journeyBlank(){
 return {path:0,unit:'',stage:0,records:journeyStages.map(()=>null)}
}
function journeyClean(v){
 if(!Number.isInteger(v?.path)||!journeyPaths[v.path]||!Number.isInteger(v.stage)||!journeyStages[v.stage]||!Array.isArray(v.records)||v.records.length!==journeyStages.length)throw Error('Invalid machine dashboard route.')
 const unit=v.unit===''?'':mcuUnit(v.unit)
 const records=v.records.map(record=>{
  if(record===null)return null
  const {key,by,ref,time}=record
  if(typeof key!=='string'||!/^[0-9a-f]{8}$/.test(key)||[by,ref].some(s=>typeof s!=='string'||!s.trim()||s.length>96||/[\x00-\x1f]/.test(s))||typeof time!=='string'||!Number.isFinite(Date.parse(time))||new Date(time).toISOString()!==time)throw Error('Enter a reviewer and evidence reference for this checkpoint.')
  return {key,by:by.trim(),ref:ref.trim(),time}
 })
 return {path:v.path,stage:v.stage,unit,records}
}
function journeyReview(p,base=buildReview(p)){
 const v=journeyClean(p.workspace?.journey||journeyBlank()),fresh=!v.path
 const hashes=uwHashes(p),tools=new Set(uwAreas.flatMap((_,i)=>uwTools(p,i)))
 const groups=journeyStages.map(()=>[]),target=p.configVault?.profiles[p.configVault.target]
 const units=[['Fresh chip',p.fresh?.start?.unit,38],['Deployment',p.deployment?.unit,42],['Rehearsal',p.rehearsal?.unit,61],['Target profile',target?.unit,'profiles'],['Hardware bench',p.hardwareBench?.unit,'bench'],['Calibration',p.multiPoint?.unit,'calibration']].filter(row=>row[1])
 const conflicts=units.filter(row=>v.unit&&row[1]!==v.unit)
 function add(i,tool,name,help,inspect){
  let state='Pending',detail=help
  try{
   const result=inspect?.()
   if(result)[state,detail]=result
  }catch(e){state='Review';detail=e.message}
  if(typeof tool==='number'&&!tools.has(tool)||tool==='bench'&&!(p.embedded&&p.sequenceCore&&Object.hasOwn(ebTargets,p.board))||tool==='motion'&&!platforms[p.board]){
   tool=null
   if(!['Hold','Outdated','Review'].includes(state)){state='External';detail='Requires a supported controller or separate evidence. '+help}
  }
  groups[i].push({tool,name,state,detail,help})
 }
 function study(i,tab,name,help){
  const r=base.find(t=>t.name===name)
  add(i,tab,name,help,()=>r&&[r.state,r.detail])
 }
 function issues(list,detail,state='Recorded'){return list.length?['Review',list[0]]:[state,detail]}
 study(0,3,'Equipment','Enter equipment identity and travel.')
 add(0,'identity','Controller unit','Enter the physical controller unit ID.',()=>!v.unit?null:conflicts.length?['Hold','Different unit IDs in '+conflicts.map(row=>row[0]+' ('+row[1]+')').join(', ')]:['Recorded',v.unit+' · '+(units.length?units.length+' linked unit records':'declared ID only, no linked records')])
 for(const [name,unit,tool] of conflicts)add(0,tool,name+' identity','Check the original record.',()=>['Hold',unit+' does not match '+v.unit+'. Reconcile evidence before handoff.'])
 if(p.finish)study(0,18,'Finishing setup','Review stock, throughput and the virtual PLC.')
 if(p.proCell)add(0,'station','Machine station','Check the station design.',()=>{const r=pc11Run(p);return [r.ok?'Simulated':'Review',r.summary]})
 study(1,32,'Controller board','Apply a motherboard and check its signal map.')
 add(1,51,'Field wiring','Define power, contacts and field channels.',()=>p.fieldIO&&issues(fioReview(p,p.fieldIO).issues,p.fieldIO.rows.length+' virtual field channels'))
 add(1,60,'Controller I/O','Match channels to controller pins and check evidence.',()=>{
  if(!p.pinBridge)return
  const r=pbrReview(p,p.pinBridge)
  return issues(r.issues,r.pending+' outstanding channels',r.v.source==='Example'?'Simulated':r.pending?'Pending':'Recorded')
 })
 if(p.cabinet)study(1,37,'Electrical cabinet','Review cable and cabinet layout.')
 if(fresh){
  study(2,38,'Fresh chip','Check package, power, clock and programmer compatibility.')
  study(2,16,'Chip preparation','Record preparation steps on the isolated fixture.')
  add(2,43,'Programmer inventory','Record the USB programmer review.',()=>{
   const u=p.engineering?.usb
   return u&&[u.key!==platformKey(p,'usb')?'Outdated':u.issue?'Review':'Recorded',u.detail]
  })
  if(tools.has(46))add(2,46,'MCU bring-up','Compare controller identity and boot evidence on the isolated fixture.',()=>{
   const m=p.engineering?.mcu
   return m&&[m.key!==platformKey(p,'mcu')?'Outdated':m.issue?'Review':'Recorded',m.detail]
  })
 }else{
  add(2,54,'Parameter capture','Save a controller diagnostics snapshot before planning changes.',()=>{
   const b=p.connectionDesk?.history[0]
   return b&&[b.key!==linkKey(p)?'Outdated':b.example?'Review':'Recorded',b.name+' · '+b.family+' '+b.version+(b.example?' · example only':'')]
  })
 }
 if(!fresh||p.configVault)add(2,'profiles','Controller profiles','Compare the target backup, source and rollback plan.',()=>{
  if(!p.configVault)return
  const r=cvReview(p)
  return issues(r.issues,r.status+' · '+r.v.selected.length+' parameters selected')
 })
 if(p.rehearsal||fresh)add(2,61,'Deployment rehearsal','Verify the intended unit, image region and recovery files offline.',()=>{
  if(!p.rehearsal)return
  const list=fdrIssues(p,p.rehearsal)
  if(p.rehearsal.mode!==(fresh?'Fresh':'Update'))list.push('Rehearsal mode differs from this controller path.')
  return issues(list,'Recheck local images in rehearsal. Files are not stored in the project.','External')
 })
 add(3,55,'Firmware parameters','Review the motion draft and compare with the installed controller.',()=>p.fwParams&&issues(fwpReview(p,p.fwParams.current).issues,p.fwParams.current.family+' · motion draft'))
 if(fresh||p.sequenceCore)study(3,34,'Sequence firmware','Build the sequence and simulate faults.')
 if(fresh||p.embedded)study(3,56,'Firmware build','Compile for analysis and inspect the matching ELF.')
 if(p.rungs?.length||p.finish)add(3,59,'PLC networks','Check the PLC program.',()=>{if(p.rungs?.length){checkPLC(p);return ['Checked',p.rungs.length+' networks · structure only']}})
 if(p.proCell?.spec.custom)add(3,'visual','Visual sequence','Build and test a virtual flow.',()=>{
  if(!p.visualProgram)return
  const r=seqAudit(p.proCell.spec,p.visualProgram)
  return [r.status,r.summary]
 })
 if(p.motionLab)study(3,31,'Controller program','Test the motion program.')
 if(p.finish)study(4,18,'Finishing setup','Test the virtual finishing cycle.')
 else study(4,36,'Digital twin','Test the virtual harness and motor tracking.')
 add(4,57,'3D commissioning','Apply a scene and check virtual responses.',()=>{
  if(!p.twinLab)return
  const r=vtcRun(p,p.twinLab)
  return issues([r.reason,...r.issues].filter(Boolean),r.frames.length+' virtual scans','Simulated')
 })
 if(fresh||p.hardwareBench)add(5,'bench','Hardware bench','Record isolated fixture evidence and check the unit.',()=>{
  if(!p.hardwareBench)return
  const r=hbReview(p,p.hardwareBench)
  return r.stale?['Outdated','Board or sequence changed.']:issues(r.issues,'Bench evidence recorded.')
 })
 add(5,'motion','First motion','Inspect homing, limits and measured travel.',()=>{
  if(!p.firstMotion)return
  if(p.firstMotion.key!==fmKey(p))return ['Outdated','Motion inputs changed. Repeat observations.']
  const r=fmRun(p,p.firstMotion)
  return issues(r.issues,r.pending.length+' outstanding observations',r.pending.length?'Pending':'Simulated')
 })
 study(5,29,'Commissioning','Complete machine inspection and independent verification.')
 add(5,'calibration','Multi-point calibration','Review bidirectional measurements and repeatability.',()=>p.multiPoint&&mpState(p))
 study(6,30,'Maintenance','Record a service schedule and review open faults.')
 if(p.healthHistory)add(6,'health','Machine health','Inspect drift and service history.',()=>mhState(p))
 const rank=['Hold','Outdated','Review','Pending','External']
 const stages=[]
 journeyStages.forEach(([name,help,areas],i)=>{
  if(i===6){
   const unresolved=stages.filter(s=>s.state!=='Reviewed')
   if(unresolved.length)add(i,'upstream','Earlier stages','Review the first outstanding stage.',()=>[
    unresolved.some(s=>['Review','Hold','Outdated'].includes(s.state))?'Hold':'Pending',
    unresolved.length+' stages outstanding · '+unresolved.map(s=>s.name).join(', ')
   ])
  }
  const tasks=groups[i],record=v.records[i]
  const key=platformHash([v.path,v.unit,i===6?v.records.slice(0,6):null,areas.map(j=>hashes[j]),tasks.map(t=>[t.name,t.state,t.detail])])
  const changed=!!record&&record.key!==key
  const open=tasks.filter(t=>rank.includes(t.state))
  const first=rank.map(state=>open.find(t=>t.state===state)).find(Boolean)
  const state=first?.state|| (changed?'Outdated':record?'Reviewed':'Unreviewed')
  stages.push({name,help,tasks,key,record,changed,state,open:open.filter(t=>t.tool!=='upstream').length})
 })
 const next=stages.findIndex(s=>s.state!=='Reviewed')
 return {format:'Omega machine review 1',machine:p.id,asset:p.machineModel||p.name,revision:p.revision,board:p.board,unit:v.unit,path:journeyPaths[v.path],units,stages,next:next<0?6:next,scope:journeyScope}
}
function journeyDiff(current,text){
 if(typeof text!=='string'||text.length>1000000)throw Error('Use Machine review.json from a handoff ZIP.')
 const {review,checksum}=JSON.parse(text)
 if(review?.format!==current.format||!Array.isArray(review.stages)||review.stages.length!==journeyStages.length||platformHash(review)!==checksum)throw Error('Invalid review or checksum. Use the original machine review file.')
 if(['machine','asset','unit'].some(k=>current[k]!==review[k])||!current.unit)throw Error('Compare the same machine, asset and nonempty unit ID.')
 return current.stages.map((s,i)=>{
  const old=review.stages[i]
  if(old?.name!==s.name||typeof old.state!=='string'||typeof old.key!=='string')throw Error('Unexpected review stage.')
  return [s.name,old.state,s.state,old.key!==s.key?'Evidence changed':JSON.stringify(old.record)!==JSON.stringify(s.record)?'Checkpoint changed':'Unchanged']
 })
}
function journeyFiles(p,base){
 const review=journeyReview(p,base)
 const rows=review.stages.flatMap(s=>s.tasks.map(t=>[s.name,t.name,t.state,t.detail,t.help]))
 const titles=['Stage','Record','Result','Finding','Next check']
 const checks=review.stages.map(s=>[s.name,s.state,s.open,s.changed?'Outdated':s.record?'Current':'Missing',s.record?.by||'',s.record?.ref||'',s.record?.time||''])
 const headings=['Stage','Result','Open','Checkpoint','Reviewer','Evidence','Recorded UTC']
 const title=[review.asset,review.revision,review.board,review.unit||'Unit missing',review.path].join(' · ')
 return {'Machine review.json':JSON.stringify({review,checksum:platformHash(review)},null,2),
 'Checkpoints.csv':csvTable([headings,...checks]),'Engineering tasks.csv':csvTable([titles,...rows]),
 'Machine review.html':`<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Machine engineering review</title>
 <style>body{font:14px/1.5 Arial;color:#19364c;max-width:1150px;margin:25px auto}h1,h2{color:#09675f}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:7px;overflow-wrap:anywhere;border-bottom:1px solid #d6e5ed}th{background:#e2f2ef}tr{break-inside:avoid}@media print{body{font-size:9pt}}</style>
 <h1>Machine engineering review</h1><p>${esc(title)}</p><p>${journeyScope}</p>
 <p>Checkpoints document reviews. Open items remain outstanding. See Handoff.html for missing reports.</p>
 ${mpTable(headings,checks)}<h2>Controller identity</h2>${mpTable(['Source','Unit'],review.units.map(([name,id])=>[name,id]))}
 <h2>Engineering tasks</h2>${mpTable(titles,rows)}</html>`}
}
function journeyStart(open,persist,setMode,canLeave){
 const root=$('#jrHome'),el=k=>$('#jr'+k)
 if(!root)return
 root.innerHTML=`<div class="spread"><div><small>ENGINEERING / 12.0</small><h2>Machine dashboard</h2></div>
 <div class="row"><label>Controller path<select id="jrPath"><option>Fresh controller</option><option>Existing controller</option></select></label>
 <label>Dashboard view<select id="jrMode"><option>Beginner</option><option>Professional</option></select></label></div></div>
 <div class="jrGrid"><nav id="jrStages" aria-label="Machine review stages"></nav><div class="jrBody">
 <div id="jrOverview"></div>
 <div id="jrUnitBox" class="row"><label>Controller unit ID<input id="jrUnit" maxlength="48" placeholder="e.g. CTRL-023"></label><button id="jrApply">Set unit ID</button><button id="jrNew">New machine wizard</button></div>
 <div id="jrTasks"></div><div class="spread"><button id="jrPrev">Previous stage</button><button id="jrForward">Next stage</button></div>
 <details id="jrDetails"><summary>Review checkpoint</summary>
 <p id="jrPrevious"></p>
 <div class="row"><label>Reviewed by<input id="jrBy" maxlength="96"></label><label>Evidence reference<input id="jrRef" maxlength="96"></label>
 <button id="jrSave">Record checkpoint</button></div>
 <small>Recording a review leaves all findings open. Save the project to retain it.</small></details>
 </div></div>
 <div class="spread"><span id="jrProgress"></span><div class="row"><button id="jrNext">First open stage</button><button id="jrCompare">Compare handoff</button><button id="jrZip" class="primary">Engineering package</button></div></div>
 <div id="jrResult" role="status"></div><small>${journeyScope}</small>`
 let v,r
 const note=s=>el('Result').textContent=s
 const run=fn=>()=>{try{fn()}catch(e){note(e.message)}}
 function update(data,message=''){
  const journey=journeyClean({...v,...data})
  persist({...job.workspace||uwDefault(),journey})
  paint();note(message)
 }
 function action(tool){
  if(tool==='upstream'){update({stage:r.next});return}
  if(tool==='identity'){el('Unit').focus();return}
  if(typeof tool==='number'){open(tool);return}
  if(!canLeave())return
  const launch={visual:vpOpen,station:pc11Desk,bench:hbStudio,motion:()=>fmStudio(job),calibration:mpStudio,health:mhStudio,profiles:cvStudio}
  safe(launch[tool])
  modal.addEventListener('close',()=>{if(root.isConnected)paint()},{once:true})
 }
 function paint(){
  v=job.workspace?.journey||journeyBlank()
  r=journeyReview(job)
  const pro=job.workspace?.mode==='Advanced',s=r.stages[v.stage]
  el('Path').selectedIndex=v.path;el('Mode').selectedIndex=+pro
  el('Stages').innerHTML=r.stages.map((item,i)=>`<button data-stage="${i}" aria-pressed="${i===v.stage}"><span>0${i+1}</span><b>${esc(item.name)}</b><small>${item.state}${item.open?' · '+item.open:''}</small></button>`).join('')
  el('Overview').innerHTML=`<div class="spread"><h3>${esc(s.name)}</h3><b>${esc(v.unit||'Unit ID missing')}</b></div><p>${esc(s.help)}</p>${s.changed?'<p class="jrFlag">Evidence changed since the checkpoint. Review this stage again.</p>':''}`
  el('Prev').disabled=v.stage===0
  el('Forward').disabled=v.stage===journeyStages.length-1
  el('UnitBox').hidden=v.stage!==0
  el('Unit').value=v.unit
  el('Tasks').style.position='relative'
  const group=pro?r.stages:[s]
  el('Tasks').innerHTML=group.map(stage=>`${pro?'<h4>'+esc(stage.name)+'</h4>':''}${stage.tasks.map((t,i)=>`<button data-group="${r.stages.indexOf(stage)}" data-task="${i}" ${t.tool===null?'disabled':''}>
  <span><b>${esc(t.name)}</b><small>${esc(t.detail)}</small>${pro&&t.help!==t.detail?'<small>'+esc(t.help)+'</small>':''}</span>
  <strong class="${['Hold','Review','Outdated'].includes(t.state)?'jrFlag':''}">${esc(t.state)} ${t.tool===null?'':'→'}</strong></button>`).join('')}`).join('')
  el('Details').open=false
  el('Details').querySelector('summary').textContent='Review checkpoint · '+s.name
  el('Previous').textContent=s.record?[s.record.by,s.record.ref,s.record.time.slice(0,10)].join(' · '):'No checkpoint recorded.'
  el('By').value='';el('Ref').value=''
  el('Progress').textContent=r.stages.filter(x=>x.state==='Reviewed').length+' / 7 stages reviewed · '+r.stages.reduce((n,x)=>n+x.open,0)+' open items'
  const heading=el('Tasks').querySelector('[data-group="'+v.stage+'"]')?.previousElementSibling
  el('Tasks').scrollTop=pro&&heading?heading.offsetTop-el('Tasks').offsetTop:0
 }
 el('Stages').onclick=e=>{const b=e.target.closest('[data-stage]');if(b)run(()=>update({stage:+b.dataset.stage}))()}
 el('Tasks').onclick=e=>{const b=e.target.closest('[data-task]');if(b)run(()=>action(r.stages[+b.dataset.group].tasks[+b.dataset.task].tool))()}
 el('Path').onchange=run(()=>update({path:el('Path').selectedIndex,stage:0},'Route updated. Original evidence retained.'))
 el('Mode').onchange=run(()=>setMode(el('Mode').selectedIndex?'Advanced':'Guided'))
 el('New').onclick=()=>{if(canLeave())setupWizard(job.wizardSpec||wizardSeed(job.id),true,true)}
 el('Apply').onclick=run(()=>update({unit:mcuUnit(el('Unit').value.trim())},'Dashboard ID saved. Existing unit records are unchanged.'))
 el('Save').onclick=run(()=>{
  if(!v.unit)throw Error('Set the controller unit ID in Machine identity first.')
  if(el('Unit').value.trim()!==v.unit)throw Error('Apply the edited unit ID before recording a checkpoint.')
  const key=journeyReview(job).stages[v.stage].key
  if(key!==r.stages[v.stage].key){paint();throw Error('Evidence changed. Review the refreshed stage.')}
  const records=v.records.slice()
  records[v.stage]={key,ref:el('Ref').value,by:el('By').value,time:new Date().toISOString()}
  update({records},'Checkpoint recorded. Save the project to retain changes.')
 })
 el('Prev').onclick=run(()=>update({stage:v.stage-1}))
 el('Forward').onclick=run(()=>update({stage:v.stage+1}))
 el('Next').onclick=run(()=>update({stage:r.next}))
 el('Zip').onclick=()=>$('#uwZip').click()
 el('Compare').onclick=()=>pick('.json',text=>{if(root.isConnected)run(()=>{
  const rows=journeyDiff(journeyReview(job),text)
  el('Result').innerHTML=mpTable(['Stage','Previous','Current','Comparison'],rows)
 })()})
 paint()
}
