// Compare applied studies only. A checkpoint never acts as an approval.
const platformPhases=[
 ['Machine',[3,0,14],['id','model','make','machineModel','revision','intent','board','controller','travelX','travelY','travelZ','maxFeed','axes','layoutPlan']],
 ['Electronics',[2,32,38,37,15,16,51,60],['pins','ioMap','inputs','outputs','drives','limits','driverType','limitType','boardStudio','components','carrier','fresh','cabinet','expansion','boardReview','preparation']],
 ['Firmware',[28,39,34,35,45,55,56],['firmware','sequence','fwScript','blockStudio','sequenceCore','embedded','ioStudy']],
 ['Connection',[43,46,42,61,47,40,50,54],['deployment','controllerLink','usb','flash']],
 ['Setup & calibration',[17,31,36,18,19,12,26,48,58,59,49,52],['homing','rig','grblSetup','linuxSetup','guide','motionLab','digitalTwin','finish','line','cell','rungs','widgets']],
 ['Commissioning',[29,30,57],['acceptance','maintenanceBook','serviceLog']]
]
function platformClean(v){
 const result={},valid=s=>typeof s==='string'&&/^[a-f0-9]{8}$/.test(s)
 const date=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid engineering record.')
 for(const k of ['usb','flash','mcu'])if(v[k]!==undefined){
  const r=v[k]
  if(!r||!date(r.time)||!valid(r.key)||typeof r.issue!=='boolean'||typeof r.detail!=='string'||!r.detail.trim()||r.detail.length>250)throw Error('Invalid bench summary.')
  result[k]={key:r.key,time:r.time,issue:r.issue,detail:r.detail}
 }
 if(v.base!==undefined){
  const b=v.base
  if(!b||!date(b.time)||typeof b.note!=='string'||b.note.length>300||!Array.isArray(b.keys)||b.keys.length!==platformPhases.length||!b.keys.every((k,i)=>typeof k==='string'&&k.length===8*platformPhases[i][2].length&&/^[0-9a-f]+$/.test(k)))throw Error('Invalid engineering checkpoint.')
  result.base={time:b.time,note:b.note,keys:b.keys.slice()}
 }
 return result
}
function platformHash(data){
 return ebCRC(new TextEncoder().encode(JSON.stringify(data)))
}
function platformKey(p,kind){
 return platformHash([p.id,p.machineModel,p.revision,p.board,p.controller,p.axes,p.ioMap,p.firmware,p.boardStudio,p.fresh,p.preparation,
  ...(kind!=='usb'?[p.deployment,p.sequence,p.embedded,p.sequenceCore,p.blockStudio]:[])])
}
function platformRecord(kind,detail,issue,plan){
 const p=validate(plan?{...job,deployment:plan}:job)
 const record={time:new Date().toISOString(),key:platformKey(p,kind),detail,issue}
 job=validate({...p,engineering:{...p.engineering,[kind]:record}})
 markDirty()
 toast('Review added to Engineering workspace. Save the project to retain it.')
}
function platformReview(project){
 const p=validate(project),rows=buildReview(p),saved=p.engineering||{},assistant=assistReport(p)
 const hw=!!platforms[p.board]&&!p.finish
 if(p.finish){
  for(let i=rows.length-1;i>=0;i--)if(![3,18,19,26,30,29,12,2].includes(rows[i].tab))rows.splice(i,1)
 }
 function add(tab,name,state,detail){
  rows.push({tab,name,state,detail,recorded:state==='Recorded'})
 }
 if(p.driveStudy){
  const run=dvtRun(p,p.driveStudy)
  add(52,'Motion drives',run.issues.length?'Review':'Recorded',run.issues[0]||run.axes.length+' axes · simulated move')
 }
 if(p.rehearsal){
  const issues=fdrIssues(p,p.rehearsal)
  add(61,'Deployment rehearsal',issues.length?'Review':'Pending',issues[0]||'Reload local files for verification')
 }
 if(p.pinBridge){
  try{
   const b=pbrReview(p,p.pinBridge)
   add(60,'Controller I/O',b.issues.length?'Review':b.v.source==='Example'?'Simulated':b.pending?'Pending':'Recorded',b.issues[0]||(b.v.source==='Example'?'Virtual example':b.pending+' channels awaiting readings'))
  }catch(e){add(60,'Controller I/O','Review',e.message)}
 }
 if(p.fieldIO){
  const report=fioReview(p,p.fieldIO)
  add(51,'Machine I/O',report.issues.length?'Review':'Recorded',report.issues[0]||p.fieldIO.rows.length+' virtual channels · '+report.load+' mA')
 }
 if(p.twinLab){
  try{
   const r=vtcRun(p,p.twinLab)
   add(57,'3D commissioning',r.reason||r.issues.length?'Review':'Simulated',r.reason||r.issues[0]||r.frames.length+' virtual scans')
  }catch(e){add(57,'3D commissioning','Review',e.message)}
 }
 if(p.buildHistory?.length){
  const b=p.buildHistory[0],issue=bldIssue(p,b)
  add(56,'Build manager',issue?'Review':'Recorded',issue||b.version+' · '+b.board+' · '+b.key+' · analysis only')
 }
 if(p.fwParams){
  const r=fwpReview(p,p.fwParams.current)
  add(55,'Firmware parameters',r.issues.length?'Review':'Recorded',r.issues[0]||p.fwParams.current.family+' · '+p.fwParams.history.length+' saved revisions')
 }
 if(p.connectionDesk){
  const v=p.connectionDesk,b=v.history[0]
  add(54,'Controller diagnostics',!b?'Pending':b.key!==linkKey(p)?'Outdated':b.example?'Simulated':'Recorded',b?b.name+' · '+b.family+' · '+Object.keys(b.values).length+' reported values':'No parameter backup recorded.')
 }
 if(p.modbus){
  const issues=mdbIssues(p,p.modbus)
  add(50,'Modbus studio',issues.length?'Review':'Recorded',issues[0]||p.modbus.mode+' · '+p.modbus.rows.length+' mapped signals · offline')
 }
 if(p.hmi){
  const issues=hmiIssues(p,p.hmi)
  add(49,'Operator panel',issues.length?'Review':'Recorded',issues[0]||p.hmi.pages.length+' virtual screens · '+hmiSources[p.hmi.source])
 }
 if(p.feedback){
  const tests=fbcTests(p.feedback),failed=tests.find(t=>!t.pass)
  add(58,'Sensor cycles',failed?'Review':'Simulated',failed?failed.result:tests.length+' virtual cycle checks passed')
 }
 if(p.automation){
  const tests=autoSuite(p,p.automation)
  const failed=tests.filter(t=>!t.pass)
  add(48,'Automation studio',failed.length?'Review':'Simulated',failed.length?failed[0].scenario+' · '+failed[0].result:tests.length+' virtual station tests passed')
 }
 if(hw){
  if(ebTargets[p.board]||p.ioStudy){
   try{
    if(!p.ioStudy)add(45,'Controller integration','Pending','Map sequence tags and compare sampled input and output banks.')
    else if(!ebTargets[p.board]||p.ioStudy.board!==p.board||p.ioStudy.key!==ioKey(p))add(45,'Controller integration','Outdated','Controller configuration changed. Review the pin plan and repeat the comparison.')
    else{
     const r=ioReview(p,p.ioStudy)
     add(45,'Controller integration',r.issues.length?'Review':r.example?'Simulated':'Recorded',r.issues[0]||r.frames.length+' samples · '+r.channels.length+' mapped channels')
    }
   }catch(e){add(45,'Controller integration','Review',e.message)}
  }
  if(p.boardStudio?.integrated){
   try{
    const b=ibReview(p,p.boardStudio.integrated)
    add(32,'Integrated motherboard',b.errors.length?'Review':'Recorded',b.errors[0]||b.parts.length+' parts · '+b.nets.length+' nets · study only')
   }catch(e){add(32,'Integrated motherboard','Review',e.message)}
  }
  for(const [kind,tab,name,hint] of [
   ['usb',43,'Programmer inventory','Scan Windows USB and record the review on an isolated fixture.'],
   ['mcu',46,'MCU bring-up','Capture the isolated controller and inspect the boot configuration.'],
   ['flash',mtChips[p.board]?47:42,'Flash comparison','Compare full flash dumps and record the result.']
  ]){
   if(kind!=='usb'&&!deploySizes(p.board).length&&!(kind==='flash'&&mtChips[p.board]))continue
   const r=saved[kind]
   if(!r)add(tab,name,'Pending',tab===47?'Check the target firmware image against a full flash dump.':hint)
   else if(r.key!==platformKey(p,kind))add(tab,name,'Outdated','Configuration changed. Repeat the review. '+r.detail)
   else add(tab,name,r.issue?'Review':'Recorded',r.time.slice(0,10)+' · '+r.detail)
  }
 }
 const alerts=assistant.actions.filter(a=>a.level==='Hold'||a.level==='Review')
 for(const alert of alerts){
  if(!rows.some(r=>r.tab===alert.tab&&r.detail===alert.detail))
   add(alert.tab,alert.title,alert.level,alert.detail)
 }
 for(const a of assistant.actions.filter(a=>a.tab===3&&a.level==='Missing'&&a.title!=='Equipment')){
  const equipment=rows.find(r=>r.tab===3)
  if(a.title==='Machine identity'){
   if(equipment.recorded){equipment.state='Pending';equipment.recorded=false}
   equipment.detail=equipment.detail.replace(/[.]?$/,' · ')+a.detail
  }else add(3,a.title,'Pending',a.detail)
 }
 const phases=[]
 for(const [index,[name,tabs,fields]] of platformPhases.entries()){
  const tasks=rows.filter(r=>tabs.includes(r.tab)).sort((a,b)=>tabs.indexOf(a.tab)-tabs.indexOf(b.tab))
  const codes=fields.map(k=>platformHash([k,k==='deployment'&&p.rehearsal?[p.deployment,p.rehearsal]:k==='acceptance'&&p.twinLab?[p.acceptance,p.twinLab]:k==='embedded'&&p.buildHistory?[p.embedded,p.buildHistory]:k==='firmware'&&p.fwParams?[p.firmware,p.fwParams]:k==='motionLab'&&p.driveStudy?[p.motionLab,p.driveStudy]:k==='ioMap'&&p.pinBridge?[p.ioMap,p.fieldIO,p.pinBridge]:k==='ioMap'&&p.fieldIO?[p.ioMap,p.fieldIO]:k==='controllerLink'&&p.connectionDesk?[p.controllerLink,p.modbus,p.connectionDesk]:k==='controllerLink'&&p.modbus?[p.controllerLink,p.modbus]:k==='widgets'&&p.hmi?[p.widgets,p.hmi]:k==='rungs'&&p.plcTarget!==undefined?[p.rungs,p.automation,p.feedback,p.plcTarget]:k==='rungs'&&p.feedback?[p.rungs,p.automation,p.feedback]:k==='rungs'&&p.automation?[p.rungs,p.automation]:k==='flash'&&saved.mcu?[saved.flash,saved.mcu]:index===3&&['usb','flash'].includes(k)?saved[k]:p[k]]))
  const key=codes.join('')
  const labels={motionLab:p.driveStudy?'Motion and drives':'Motion lab',controllerLink:p.modbus?'Controller link and Modbus':'Controller link',widgets:p.hmi?'HMI screens':'Widgets',rungs:'PLC networks and automation',ioStudy:'Controller integration',usb:'USB review',flash:saved.mcu?'Flash comparison and MCU review':'Flash comparison',ioMap:p.fieldIO?'Controller and field I/O':'I/O map',fwScript:'Firmware script',embedded:'Embedded build',guide:'Axis calibration',acceptance:'Inspection record',revision:'Board revision'}
  const changes=saved.base?fields.filter((k,i)=>codes[i]!==saved.base.keys[index].slice(i*8,i*8+8)).map(k=>labels[k]||k[0].toUpperCase()+k.slice(1).replace(/[A-Z]/g,c=>' '+c.toLowerCase())):[]
  const changed=!!saved.base&&saved.base.keys[index]!==key
  const open=tasks.filter(r=>!r.recorded)
  const status=['Hold','Outdated','Review','Pending','External'].find(s=>open.some(r=>r.state===s))||(tasks.length?'Documented':'Outside scope')
  phases.push({name,index,key,changed,changes,status,tasks,open:open.length})
 }
 const active=phases.filter(s=>s.tasks.length)
 const ordered=active.flatMap(s=>s.tasks.map(r=>({...r,phase:s.index})))
 const next=['Hold','Outdated','Review','Pending','External'].map(state=>ordered.find(r=>r.state===state)).find(Boolean)
 return {asset:p.machineModel||p.name,board:p.board,revision:p.revision,phases,next,base:saved.base,
  open:ordered.filter(t=>!t.recorded).length,holds:ordered.filter(t=>t.state==='Hold').length,
  scope:assistScope}
}
function platformFiles(p){
 const r=platformReview(p),table=[['Phase','Settings changed since checkpoint','Task','State','Evidence or request']]
 for(const s of r.phases)for(const t of s.tasks)table.push([s.name,r.base?s.changed?s.changes.join(', '):'No':'No checkpoint',t.name,t.state,t.detail])
 return {'Engineering review.json':JSON.stringify(r,null,2),'Work list.csv':csvTable(table),
  'Start here.txt':[r.asset,r.board,r.scope,r.next?'Next review · '+r.next.name+' — '+r.next.detail:'Review the records independently.',
   'Simulations and supplied files do not prove physical performance. Checkpoint comparisons cover selected engineering fields only. Keep the project and private backup separately.'].join('\n')}
}
let platformFocus=null
function platformView(){
 return `<section id="pfHome" class="panel">
 <div class="spread"><h2>Engineering workspace</h2><div class="row"><button onclick="setupWizard(job.wizardSpec)">New setup from wizard</button><button onclick="tab=53;editor()">Open commissioning suite</button><button id="pfZip">Export engineering review</button></div></div>
 <div id="pfSummary"></div>
 <div class="pfLayout"><div id="pfNav"></div><div id="pfTasks"></div></div>
 <div id="pfHistory"></div>
 <div class="row"><input id="pfNote" maxlength="300" aria-label="Checkpoint note" placeholder="Checkpoint note, e.g. Rev B wiring review"><button id="pfSave">Set checkpoint</button></div>
 <p>Compare applied engineering settings with one saved checkpoint. A change calls for review of dependent studies. No checkpoint authorizes machine operation.</p></section>`
}
function startPlatform(){
 const r=platformReview(job),el=k=>$('#pf'+k)
 const phases=r.phases.filter(s=>s.tasks.length)
 const changed=r.phases.filter(s=>s.changed)
 const next=r.next
 el('Summary').innerHTML='<div class="spread"><div><b>'+esc(r.asset)+' · '+esc(r.board)+'</b><p>'+r.open+' open items · '+r.holds+(r.holds===1?' hold':' holds')+' · '+(r.base?changed.length+(changed.length===1?' changed phase':' changed phases'):'No checkpoint')+'</p></div>'+
  (next?'<button id="pfNext" class="primary">'+(r.holds?'Hold · ':'Review next · ')+esc(next.name)+' →</button>':'')+'</div>'
 if(next)el('Next').onclick=()=>go(next.tab)
 function go(n){platformFocus={id:job.id,phase:r.phases.find(s=>s.tasks.some(t=>t.tab===n))?.index};guidedMode=false;tab=n;editor();scrollTo(0,0)}
 function select(index){
  const s=r.phases[index]
  el('Nav').innerHTML=phases.map((a,i)=>'<button data-phase="'+a.index+'" aria-pressed="'+(a.index===index)+'"><b>0'+(i+1)+'　'+a.name+'</b><small>'+a.status+' · '+a.open+' open'+(a.changed?' · Changed':'')+'</small></button>').join('')
  for(const b of el('Nav').querySelectorAll('button'))b.onclick=()=>select(+b.dataset.phase)
  el('Tasks').innerHTML='<div class="spread"><h3>'+s.name+'</h3><label><input type="checkbox" id="pfFilter"> Open only</label></div><div id="pfList"></div>'
  function list(){
   el('List').innerHTML=s.tasks.filter(t=>!el('Filter').checked||!t.recorded).map(t=>
    '<div class="pfItem"><div><b>'+esc(t.name)+'</b> <small class="'+(t.recorded?'dpMatch':'dpHold')+'">'+esc(t.state)+'</small><p>'+esc(t.detail)+'</p></div><button data-tool="'+t.tab+'">Open →</button></div>').join('')||'<p>No open items in this phase.</p>'
   for(const b of el('List').querySelectorAll('button'))b.onclick=()=>go(+b.dataset.tool)
  }
  el('Filter').onchange=list;list()
 }
 const resume=platformFocus?.id===job.id&&phases.find(s=>s.index===platformFocus.phase)
 platformFocus=null
 select(resume?.index??next?.phase??phases[0].index)
 el('History').innerHTML=r.base?'<p><b>Checkpoint · '+esc(r.base.time.slice(0,16).replace('T',' '))+' UTC</b> '+esc(r.base.note)+'</p><p>Changed phases · '+(changed.map(s=>s.name+' ('+s.changes.join(', ')+')').join(' · ')||'None')+'</p>':''
 el('Save').onclick=()=>safe(()=>{
  if(r.base&&!confirm('Replace this checkpoint? Export the current review first if you need its comparison.'))return
  const base={time:new Date().toISOString(),note:el('Note').value.trim(),keys:r.phases.map(s=>s.key)}
  job=validate({...job,engineering:{...job.engineering,base}})
  markDirty();editor();toast('Checkpoint set. Save the project to retain it.')
 })
 el('Zip').onclick=()=>safe(()=>download('Engineering-review.zip',engineeringZip(platformFiles(job)),'application/zip'))
}
