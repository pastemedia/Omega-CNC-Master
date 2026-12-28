// Persist navigation and operator notes only. Recompute evidence on every review.
const buildTabs=[3,14,27,32,38,37,15,16,28,34,35,17,31,36,18,29,19,26,12,30,2,0]
function cleanBuild(v){
 if(!v||!buildTabs.includes(v.step)||typeof v.notes!=='string'||v.notes.length>3000)throw Error('Invalid guided build')
 return {step:v.step,notes:v.notes}
}
function buildReview(p){
 const rows=[],cnc=Object.hasOwn(cncFamilies,p.id)&&!p.finish,hw=!!platforms[p.board]
 function add(tab,name,hint,test){
  let state='Pending',detail=hint
  try{
   const result=test()
   if(result)[state,detail]=result
  }catch(e){state='Review';detail=e.message}
  rows.push({tab,name,hint,state,detail,recorded:['Recorded','Simulated'].includes(state)})
 }
 const inspect=(notes,detail)=>notes.length?['Review',notes.length+' findings · '+notes[0]]:['Recorded',detail]
 add(3,'Equipment','Enter the asset name and verify travel and feed limits.',()=>{
  if(cnc)checkMachine(p)
  if(p.finish)finishPlan(p)
  if(!p.machineModel.trim())return
  return ['Recorded',p.machineModel+' · '+p.board+(cnc?' · '+guideAxes(p).map(a=>p['travel'+a]).join(' × ')+' mm':'')]
 })
 if(p.finish){
  add(18,'Finishing setup','Review stock, throughput and virtual PLC responses.',()=>{
   const r=finishPlan(p),tests=finishChecks(p)
   return tests.some(t=>t[3]!=='Match')?['Review','Check the virtual PLC truth table.']:['Simulated',r.units+' '+finishProfiles[p.id][3]+' · '+tests.length+' PLC cases']
  })
  add(19,'Production line','Set the order of stations and apply the line.',()=>p.line&&['Recorded',lineSummary(linePlan(p.line))])
 }else if(!cnc)add(0,'Job dimensions','Review the template and job dimensions.',()=>['Review',plan(p).notes[0]||'Verify template values against the equipment manual.'])
 if(hw){
  add(14,'Machine layout','Select the machine head, gantry and auxiliary equipment.',()=>{
   if(!p.layoutPlan)return
   const a=layoutPlan(p,p.layoutPlan)
   return inspect(a.issues,a.motors+' motors · '+a.inputs+' inputs')
  })
  add(32,'Controller board','Assign pins and verify drive and sensor ratings. Apply the design.',()=>{
   if(!p.boardStudio)return
   const a=mbInspect(p)
   return inspect([...a.errors,...a.warnings],a.part+' · '+Object.keys(a.map).length+' signals')
  })
  add(38,'Fresh chip','Check package, clock, supply and programmer assumptions.',()=>{
   if(!p.fresh)return
   if(p.fresh.key!==freshKey(p))return ['Outdated','Reload the chip study.']
   const r=freshReview(p,p.fresh)
   return inspect(r.issues,r.part+' · '+r.pkg)
  })
  add(37,'Electrical cabinet','Place devices, route the harness and check drive ratings and continuity.',()=>{
   if(!p.cabinet)return
   if(p.cabinet.key!==cabKey(p))return ['Outdated','Reload the cabinet and review the current harness.']
   const r=cabReview(p,p.cabinet)
   return [r.issues.length?'Review':'Recorded',r.wires.length+' signal leads · '+r.issues.length+' open findings']
  })
  add(15,'Expansion & wiring','Check additional I/O and record the motherboard review.',()=>{
   const a=auditRack(p,p.expansion||emptyRack())
   if(a.issues.length)return inspect(a.issues)
   if(!p.boardReview)return
   if(p.boardReview.key!==rackKey(p,a.rack))return ['Outdated','Wiring changed. Repeat the checklist.']
   const s=p.boardReview.states
   return inspect(s.filter(x=>['Pending','Issue'].includes(x)),s.length+' checklist entries')
  })
  add(16,'Chip preparation','Choose a chip plan and record each verification stage.',()=>{
   if(!p.preparation)return
   const a=prepAudit(p,p.preparation)
   return [a.stale&&p.preparation.done?'Outdated':a.issues.length?'Review':a.done===setupStages.length?'Recorded':'Pending',a.done+' / '+setupStages.length+' stages · '+(a.issues[0]||a.part)]
  })
  add(28,'Firmware simulation','Build a diagnostic sequence and include the project board.',()=>{
   if(!p.fwScript)return
   if(!p.fwScript.targets.includes(p.board))return ['Outdated','Add '+p.board+' to the simulation targets.']
   fwFiles(p,p.fwScript)
   return ['Simulated',p.fwScript.blocks.length+' diagnostic blocks · no device writes']
  })
  add(34,'Sequence firmware','Set the scan timing, program stages and test virtual faults.',()=>{
   if(!p.sequenceCore)return
   if(p.sequenceCore.board!==p.board)return ['Outdated','Reset target timing and review the target.']
   const target=scTarget(p,p.sequenceCore),tests=scChecks(p.sequenceCore)
   return tests.every(t=>t.pass)?['Simulated',target.part+' · '+tests.length+' checks passed']:['Review','Check failed simulations.']
  })
  if(ebTargets[p.board])add(35,'Firmware build','Compile the applied sequence or import a matching controller ELF.',()=>{
   if(!p.embedded?.elf)return
   if(p.embedded.board!==p.board)return ['Outdated','Reset the target profile and rebuild.']
   const r=ebInspect(ebRecipe(p,p.embedded),Uint8Array.from(atob(p.embedded.elf),c=>c.charCodeAt(0)))
   return [r.fit?'Recorded':'Review',r.flash+' B flash · '+r.ram+' B static RAM · '+(r.fit?'within reserves':'budget exceeded')]
  })
  add(17,'Motor settings','Check drive interface, axis scaling and limits.',()=>{
   if(axisMode(p)&&!p[axisMode(p)])return
   const a=axisExport(p)
   return inspect(a.findings,p.axes+' axes · '+p.controller)
  })
  add(27,'Homing & limits','Check each direction, clearance and simulated switch fault.',()=>{
   if(!p.homing)return
   const r=homeReview(p)
   return r.issues.length?inspect(r.issues):['Simulated',r.tests.flat().length+' virtual homing trials']
  })
  add(31,'Controller program','Create a motion sequence, simulate faults and apply the program.',()=>{
   if(!p.motionLab)return
   const plan=mlPlan(p,p.motionLab),tests=mlChecks(plan),issues=tests.filter(t=>!t.pass).map(t=>t.name)
   issues.push(...mlCompatibility(p,plan.program).warnings)
   return issues.length?inspect(issues):['Simulated',tests.length+' virtual checks passed']
  })
  add(36,'Digital twin','Test the virtual harness, motor tracking and fault detection.',()=>{
   if(!p.digitalTwin)return
   if(p.digitalTwin.key!==dtKey(p))return ['Outdated','Reload project settings and repeat the virtual tests.']
   const suite=dtSuite(dtModel(p,p.digitalTwin))
   return [suite.ok?'Simulated':'Review',suite.passed+' / '+suite.checks.length+' virtual tests · '+suite.issues.length+' setup findings']
  })
  if(cnc)add(18,'Axis calibration','Enter measured distances and repeat the virtual commissioning test.',()=>{
   if(!p.guide)return
   const r=calibrationRows(p),g=guideRecord(p)
   const stale=g.test&&g.test!==guideKey(p)||r.some(x=>x.status==='Outdated')
   return [stale?'Outdated':g.test&&r.every(x=>x.status==='Within tolerance')?'Recorded':'Review',r.map(x=>x.axis+' · '+x.status).join(' / ')+(g.test===guideKey(p)?' · '+faultRows(p).filter(t=>!t.blocked).length+' undetected virtual faults':' · Run PLC test')]
  })
 }else{
  add(2,'OEM controller','Review the OEM interface or select a supported board study.',()=>['External','Use manufacturer documentation for wiring, programming and commissioning.'])
  add(12,'PLC & HMI','Test virtual inputs and check output logic.',()=>['External','Validate interlocks and timing with the equipment manufacturer.'])
 }
 add(26,'Station sequence','Build a station sequence and apply the simulation.',()=>{
  if(!p.cell)return
  const r=cellRun(p.cell)
  const failures=buildFaults(p).filter(t=>!t.pass)
  if(failures.length)return inspect(failures.map(t=>t.station+' · unexpected output during sensor loss'))
  return r.fault?['Review','Check station transfer.']:['Simulated',p.cell.length+' stations · '+r.frames.length+' scans · sensor loss tested']
 })
 if(hw)add(29,'Commissioning','Record inspection, measurements and independent checks.',()=>{
   if(!p.acceptance)return
   const r=acReview(p,p.acceptance)
   return [r.stale?'Outdated':r.issues?'Review':r.pending?'Pending':'Recorded',r.status+' · '+r.issues+' issues · '+r.pending+' pending']
  })
 add(30,'Maintenance','Schedule service and record any unresolved faults.',()=>{
  const m=mtReport(p)
  if(!m.schedules.length&&!m.alerts)return
  return [m.alerts?'Review':m.schedules.length?'Recorded':'Pending',m.schedules.length+' tasks · '+m.alerts+' alerts']
 })
 return rows
}
function buildFaults(p){
 return p.cell.map((s,i)=>{
  const last=cellRun(p.cell,i).frames.at(-1)
  return {station:s.name,active:last.active,pass:last.active.includes('A'+i)&&!last.active.some(tag=>tag.startsWith('Q'))}
 })
}
function buildFiles(project){
 const p=validate(project),rows=buildReview(p),files={},omitted=[]
 const json=v=>JSON.stringify(v,null,2)
 function include(folder,fn){
  try{
   for(const [key,data] of Object.entries(fn()))files[folder+'/'+key]=data
  }catch(e){omitted.push(folder+' · '+e.message)}
 }
 files['Machine.ocnc']=json({version:7,project:p})
 if(p.boardStudio)include('Board',()=>mbFiles(p))
 if(p.fwScript&&p.fwScript.targets.includes(p.board))include('Simulation',()=>fwFiles(p,p.fwScript))
 if(p.fresh)include('Fresh',()=>freshFiles(p,p.fresh))
 if(p.cabinet)include('Cabinet',()=>cabFiles(p,p.cabinet))
 if(p.digitalTwin)include('Twin',()=>dtFiles(p,p.digitalTwin))
 if(p.embedded)include('Embedded',()=>ebFiles(p,p.embedded))
 if(p.sequenceCore)include('Controller',()=>scFiles(p,p.sequenceCore))
 if(p.motionLab)include('Motion',()=>mlFiles(p,p.motionLab))
 if(p.acceptance)include('Commissioning',()=>acFiles(acReview(p,p.acceptance)))
 if(p.finish)include('Finishing',()=>({'Plan.json':json(finishPlan(p)),'PLC.json':json(finishChecks(p))}))
 if(p.line)include('Line',()=>({'Production.csv':csvTable(lineTable(linePlan(p.line)))}))
 if(p.cell)include('Stations',()=>({'Trace.json':json(cellReport(p)),'Faults.json':json(buildFaults(p))}))
 if(platforms[p.board]){
  include('Setup',()=>({'Chip.txt':prepText(p,p.preparation||blankPrep())}))
  if(p.homing)include('Homing',()=>({'Trials.json':json(homeReview(p))}))
  if(axisMode(p)&&p[axisMode(p)])include('Axes',()=>({'Settings.json':json(axisExport(p))}))
  if(Object.hasOwn(cncFamilies,p.id))include('Calibration',()=>({'Readings.json':json(calibrationRows(p)),...(p.guide?.test===guideKey(p)?{'Virtual-PLC.txt':benchReport(p)}:{})}))
 }
 include('Service',()=>mtFiles(p))
 const scope='Offline review only. No authorization to fabricate, flash, wire or operate. Only applied project data is included.'
 files['Review.json']=json({scope,rows,omitted})
 files['Start here.txt']=[p.machineModel||p.name,p.id+' · '+p.board,scope,'Open Machine.ocnc in Omega CNC Studio 4.8.0 and choose Guided build.','',...rows.map(r=>r.state+' · '+r.name+' — '+r.detail),'','Operator notes',p.buildPlan?.notes||'None','','Export errors',...omitted].join('\r\n')
 return files
}
let guidedMode=false
function buildGo(step=33){
 guidedMode=true
 if(step!==33){
  job.buildPlan={step,notes:job.buildPlan?.notes||''}
  markDirty()
 }
 tab=step
 editor()
 scrollTo(0,0)
}
function buildBar(){
 const rows=buildReview(job),i=rows.findIndex(r=>r.tab===tab),r=rows[i]
 return '<div class="panel ubBar"><div class="spread"><button onclick="buildGo()">← Build overview</button><strong>'+(!r?'Supporting tool':(i+1)+' / '+rows.length+' · '+r.name)+'</strong>'+
 (r&&rows[i+1]?'<button class="primary" onclick="buildGo('+rows[i+1].tab+')">Next · '+rows[i+1].name+' →</button>':'<button onclick="buildGo()">Review build</button>')+'</div><p>'+esc(r?.hint||'Return to the overview when finished.')+' Apply changes in this tool before leaving.</p></div>'
}
function buildView(){
 const rows=buildReview(job),count=rows.filter(r=>r.recorded).length
 const next=rows.find(r=>!r.recorded),resume=rows.find(r=>r.tab===job.buildPlan?.step)
 const action=(r,label)=>r?'<button class="primary" onclick="buildGo('+r.tab+')">'+label+' · '+esc(r.name)+'</button>':''
 return '<div class="ubGrid"><div class="panel"><div class="spread"><h2>Guided machine build</h2><button onclick="guidedMode=false;tab=0;editor()">All tools</button></div>'+
 '<p>'+esc(job.machineModel||job.name)+' · '+esc(job.board)+' · '+(platforms[job.board]?job.axes+' axes':'OEM review')+'</p>'+
 rows.map((r,i)=>'<button class="ubStep" data-build="'+r.tab+'" onclick="buildGo('+r.tab+')"><b>'+(i+1)+'</b><span>'+r.name+'<small>'+esc(r.detail)+'</small></span><em class="'+(r.recorded?'ubDone':'')+'">'+r.state+'</em></button>').join('')+
 '</div><div><div class="panel"><h2>'+count+' of '+rows.length+' recorded or simulated</h2><progress aria-label="Build progress" value="'+count+'" max="'+rows.length+'"></progress><p>'+esc(next?.hint||'Review all evidence independently.')+'</p>'+
 action(next,'Open')+(resume&&resume!==next?action(resume,'Resume'):'')+
 (rows.some(r=>r.tab===18)&&!job.finish?'<button id="ubTest">Run virtual PLC checks</button>':'')+
 '<p>Offline planning only. External reviews remain open. No step authorizes machine operation.</p></div>'+
 '<div class="panel"><h2>Shift handoff</h2><label>Operator notes<textarea id="ubNotes" maxlength="3000" rows="5" placeholder="Record open questions and the next action.">'+esc(job.buildPlan?.notes||'')+'</textarea></label>'+
 '<p>Save the project to keep your place. The ZIP includes applied settings, notes and available reports.</p><button id="ubZip">Download build ZIP</button></div></div></div>'
}
function startBuild(){
 if($('#ubTest'))$('#ubTest').onclick=()=>safe(()=>{
  const report=benchReport(job)
  job=validate({...job,guide:{...guideRecord(job),test:guideKey(job)}})
  markDirty()
  editor()
  show('Virtual PLC checks','<pre>'+esc(report)+'</pre>')
 })
 $('#ubNotes').oninput=e=>{
  job.buildPlan={step:job.buildPlan?.step||3,notes:e.target.value}
  markDirty()
 }
 $('#ubZip').onclick=()=>safe(()=>{
  const files=buildFiles(job),errors=JSON.parse(files['Review.json']).omitted
  download('Omega-build.zip',engineeringZip(files),'application/zip')
  if(errors.length)show('Incomplete export','<pre>'+esc(errors.join('\n'))+'</pre>')
 })
}
