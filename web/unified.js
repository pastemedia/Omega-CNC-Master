// Persist navigation and operator notes only. Recompute evidence on every review.
const buildTabs=[3,14,27,32,38,37,15,16,40,28,39,34,35,17,31,36,18,29,19,26,12,30,2,0]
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
  add(38,'Fresh chip','Check package, clock, supply, programmer and first-start observations.',()=>{
   if(!p.fresh)return
   if(p.fresh.key!==freshKey(p))return ['Outdated','Reload the chip study.']
   const r=freshReview(p,p.fresh)
   return inspect(r.issues,r.part+' · '+r.pkg)
  })
  add(37,'Electrical cabinet','Place devices, review DC distribution, route the harness and check continuity.',()=>{
   if(!p.cabinet)return
   if(p.cabinet.key!==cabKey(p))return ['Outdated','Reload the cabinet and review the current harness.']
   const r=cabReview(p,p.cabinet)
   return [r.issues.length?'Review':'Recorded',r.wires.length+' signal leads · '+r.dc.branches.length+' DC branches · '+r.issues.length+' open findings']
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
  add(39,'Firmware blocks','Arrange reusable routines and inspect their scan traces.',()=>{
   if(!p.blockStudio)return
   if(fbStale(p))return ['Outdated','Review the block program and reapply it to the current sequence.']
   const m=fbCompile(p,p.blockStudio)
   return inspect(m.tests.filter(t=>!t.pass),m.v.functions.length+' routines · '+m.steps.length+' stages · '+m.tests.length+' virtual checks')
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
 if(p.controllerLink||p.controller.startsWith('GRBL'))add(40,'Controller link','Review a receive-only GRBL log and compare the reported settings.',()=>{
  if(!p.controllerLink)return
  const r=linkReview(p,p.controllerLink)
  if(r.stale)return ['Outdated','Equipment changed. Compare the captured log with the new profile.']
  return r.issues.length?inspect(r.issues):['Recorded',r.frames.length+' status frames · '+r.settings.length+' settings']
 })
 add(26,'Station sequence','Build a station sequence and apply the simulation.',()=>{
  if(!p.cell)return
  const r=cellRun(p.cell)
  const failures=buildFaults(p).filter(t=>!t.pass)
  if(failures.length)return inspect(failures.map(t=>t.station+' · unexpected output during sensor loss'))
  return r.fault?['Review','Check station transfer.']:['Simulated',p.cell.length+' stations · '+r.frames.length+' scans · sensor loss tested']
 })
 if(p.multiPoint)add(29,'Multi-point calibration','Inspect bidirectional positioning errors.',()=>mpState(p))
 if(hw)add(29,'Commissioning','Record inspection, measurements and independent checks.',()=>{
   if(!p.acceptance)return
   const r=acReview(p,p.acceptance)
   return [r.stale?'Outdated':r.issues?'Review':r.pending?'Pending':'Recorded',r.status+' · '+r.issues+' issues · '+r.pending+' pending']
  })
 if(p.healthHistory)add(30,'Machine health','Review measured drift and diagnostic evidence.',()=>mhState(p))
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
function buildFiles(project,extra={}){
 const p=validate(project),rows=buildReview(p),files={...extra},omitted=[]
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
 if(p.driveStudy)include('Motion drives',()=>dvtFiles(p,p.driveStudy,dvtRun(p,p.driveStudy),-1))
 if(p.cabinet)include('Cabinet',()=>cabFiles(p,p.cabinet))
 if(p.rehearsal)include('Rehearsal',()=>fdrFiles(p,p.rehearsal,{}))
 if(p.pinBridge)include('Controller IO',()=>pbrFiles(p,p.pinBridge))
 if(p.plcTarget!==undefined)include('PLC studio',()=>ipbFiles(p,p.automation||autoDefault(),p.plcTarget))
 if(p.feedback)include('Sensor cycles',()=>fbcFiles(p.feedback))
 if(p.twinLab)include('3D commissioning',()=>vtcFiles(p,p.twinLab))
 if(p.lineBench&&p.sequenceCore)include("Sheet commissioning",()=>lbFiles(p,p.sequenceCore,p.lineBench,0,1))
 if(p.assembly)include("Modular machine",()=>asmFiles(p,p.assembly))
 if(p.digitalTwin)include('Twin',()=>dtFiles(p,p.digitalTwin))
 if(p.embedded)include('Embedded',()=>ebFiles(p,p.embedded))
 include('Setup',()=>assistFiles(p,false))
 if(p.buildHistory)include('Build history',()=>bldHistoryFiles(p.buildHistory))
 if(p.fwParams)include('Parameters',()=>fwpFiles(p,p.fwParams))
 if(p.configVault)include("Controller profiles",()=>cvFiles(p))
 if(p.connectionDesk)include('Diagnostics',()=>cdxArchive(p.connectionDesk))
 if(p.controllerLink)include('Link',()=>linkFiles(p,p.controllerLink))
 if(p.blockStudio)include('Blocks',()=>{if(fbStale(p))throw Error('Reapply the block program before export.');return fbFiles(p,p.blockStudio)})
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
 if(p.healthHistory)include("Machine health",()=>mhFiles(p))
 include('Service',()=>mtFiles(p))
 include('Dashboard',()=>suiteExport(p,rows))
 if(p.multiPoint)include('Multi-point',()=>mpFiles(p))
 if(p.hardwareBench)include('Hardware bench',()=>hbFiles(p))
 if(p.visualProgram)include('Visual firmware',()=>vcFiles(p))
 if(p.visualProgram)include('Visual program',()=>vpFiles(p))
 if(p.proCell)include('Station',()=>pc11Files(p))
 if(p.wizardSpec)include('Template study',()=>fitBriefFiles(p))
 include('Machine dashboard',()=>journeyFiles(p,rows))
 include('Workspace',()=>uwFiles(p))
 const integration=uxAudit(p)
 include('Workspace',()=>uxFiles(p,integration))
 if(p.boardStudio&&p.carrier&&p.components)include('Wiring',()=>uxWiringFiles(p))
 if(p.boardStudio?.fieldLoop)include('Electrical',()=>flFiles(p,p.boardStudio.fieldLoop))
 if(p.firstMotion)include('First motion',()=>{
  if(p.firstMotion.key!==fmKey(p))throw Error('First motion observations are outdated.')
  return fmFiles(p,p.firstMotion)
 })
 if(p.cycleStudio)include('Automation',()=>{
  if(JSON.stringify(p.cycleStudio.program)!==JSON.stringify(p.sequenceCore))throw Error('Reconcile the cycle with the firmware sequence.')
  return cyFiles(p,cyRun(p,p.cycleStudio))
 })
 include('Job',()=>uwJobFiles(p))
 const unavailable=[]
 include('Engineering',()=>engineeringFiles(p,{},null,unavailable))
 const scope='Offline review only. No authorization to fabricate, flash, wire or operate. Only applied project data is included.'
 const review={scope,rows,integration,omitted,unavailable,findings:suiteFindings(p,rows)}
 files['Review.json']=json(review)
 files['Start here.txt']=[p.machineModel||p.name,p.id+' · '+p.board,scope,'Open Machine dashboard/Machine review.html for checkpoints. Open Handoff.html for diagnostics, unavailable reports and a clickable file index.','Open Machine.ocnc in Omega CNC Studio 12.2.0 and open the Unified workspace.','',...rows.map(r=>r.state+' · '+r.name+' — '+r.detail),'','Operator notes',p.buildPlan?.notes||'None','','Export errors',...omitted,'Unavailable reports',...unavailable].join('\r\n')
 files['Handoff.html']=suiteIndex(p,review,files)
 files['Checksums.csv']=csvTable([['File','CRC32'],...Object.entries(files).map(([name,body])=>[name,ebCRC(body instanceof Uint8Array?body:new TextEncoder().encode(body))])])
 files['Index.csv']=csvTable([['File','Bytes'],...Object.entries(files).map(([k,v])=>[k,v instanceof Uint8Array?v.length:new TextEncoder().encode(v).length])])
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
 const rows=buildReview(job),count=rows.filter(r=>r.recorded).length,issues=suiteFindings(job,rows)
 const next=rows.find(r=>r.state==='Outdated')||rows.find(r=>!r.recorded)
 const resume=rows.find(r=>r.tab===job.buildPlan?.step)
 const groups=[...new Set(rows.map(r=>suiteGroup(r.tab)))]
 const hw=!!platforms[job.board]&&!job.finish
 const action=(r,label)=>r?'<button class="primary" onclick="buildGo('+r.tab+')">'+label+' · '+esc(r.name)+'</button>':''
 const tasks=rows.map((r,i)=>`<button class="ubStep" data-build="${r.tab}" data-area="${suiteGroup(r.tab)}" onclick="buildGo(${r.tab})">
 <b>${String(i+1).padStart(2,'0')}</b><span>${esc(r.name)}<small>${esc(r.detail)}</small></span><em class="${r.recorded?'ubDone':r.state==='Pending'?'suPending':''}">${r.state}</em></button>`).join('')
 const alerts=issues.map(a=>{
  const row=rows.find(r=>r.tab===a.tab)
  return row?`<button class="suIssue" onclick="buildGo(${a.tab})"><b>${esc(row.name)} ↗</b><span>${esc(a.message)}</span><small>${esc(row.hint)}</small></button>`:''
 }).join('')
 const pct=Math.round(count/rows.length*100)
 return `<div id="suHome"><div class="suHero">
 <div><div class="suKicker">DEVELOPMENT SUITE &nbsp; / &nbsp; OFFLINE</div>
 <h2>${esc(job.machineModel||job.name)}</h2><p>${esc(job.board)} · ${hw?job.axes+' axes · '+esc(job.controller):'OEM review'}</p>
 <div class="row">${hw?'<button id="suSetup">Connected setup</button>':''}
 <button onclick="tab=41;editor()">Machine assistant</button><button onclick="tab=42;editor()">Firmware deployment</button><button onclick="tab=43;editor()">Programmer hub</button><button onclick="guidedMode=false;tab=44;editor()">Engineering workspace</button><button onclick="guidedMode=false;tab=45;editor()">Controller integration</button><button onclick="guidedMode=false;tab=46;editor()">MCU bring-up</button><button onclick="guidedMode=false;tab=47;editor()">Firmware diagnostics</button><button onclick="guidedMode=false;tab=48;editor()">Automation studio</button><button onclick="guidedMode=false;tab=49;editor()">HMI designer</button><button onclick="guidedMode=false;tab=50;editor()">Modbus studio</button><button onclick="guidedMode=false;tab=51;editor()">Machine I/O</button><button onclick="guidedMode=false;tab=53;editor()">Commissioning suite</button><button onclick="guidedMode=false;tab=55;editor()">Firmware parameters</button><button onclick="guidedMode=false;tab=56;editor()">Build manager</button><button onclick="guidedMode=false;tab=57;editor()">3D commissioning</button><button onclick="guidedMode=false;tab=58;editor()">Sensor cycles</button><button onclick="guidedMode=false;tab=59;editor()">PLC studio</button><button onclick="guidedMode=false;tab=60;editor()">Controller I/O</button><button onclick="guidedMode=false;tab=61;editor()">Deployment rehearsal</button><button onclick="guidedMode=false;tab=62;editor()">Live monitor</button><button onclick="guidedMode=false;tab=54;editor()">Controller diagnostics</button><button onclick="guidedMode=false;tab=52;editor()">Motion drives</button><button id="suTest">${hw?'Test an axis':job.finish?'Test finishing PLC':'Open PLC simulator'}</button>
 <button onclick="guidedMode=false;tab=0;editor()">All tools</button></div></div>
 <div class="suProgress"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" fill="none" stroke="#375468" stroke-width="7"/><circle cx="50" cy="50" r="42" fill="none" stroke="#63e6c2" stroke-width="7" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(-90 50 50)"/><text x="50" y="56" fill="white" text-anchor="middle" font-size="20" font-weight="600">${pct}%</text></svg>
 <div><strong>${count} of ${rows.length}</strong><p>Recorded or simulated</p><small>Uncommissioned</small></div></div></div>
 <div class="ubGrid"><div class="panel">
 <div class="spread"><h2>Build plan</h2><button id="suAlerts">Diagnostics · ${issues.length}</button></div>
 <div class="row" id="suFilters">${['All',...groups].map((g,i)=>'<button aria-pressed="'+(!i)+'">'+g+'</button>').join('')}</div>
 <input type="search" id="suSearch" placeholder="Find a tool or finding" aria-label="Filter build plan">
 <div id="suTasks">${tasks}</div><div id="suIssues" hidden>${alerts}</div><p id="suEmpty" hidden>No matching items.</p></div>
 <div class="suRail"><div class="panel"><div class="suKicker">NEXT REVIEW</div><h2>${esc(next?.name||'Review the evidence')}</h2>
 <p>${esc(next?.hint||'Verify all records independently.')}</p>
 ${action(next,'Open')}${resume&&resume!==next?action(resume,'Resume'):''}
 ${rows.some(r=>r.tab===18)&&!job.finish?'<button id="ubTest">Run virtual PLC checks</button>':''}</div>
 <div class="panel"><h2>Shift handoff</h2><label>Operator notes<textarea id="ubNotes" maxlength="3000" rows="4" placeholder="Record open questions and the next action.">${esc(job.buildPlan?.notes||'')}</textarea></label>
 <p>Save the project to keep your place. The ZIP includes applied studies, virtual checks, diagnostics and a file index.</p>
 <button class="primary" id="ubZip">Download build ZIP</button></div>
 <p>Planning only. No step authorizes machine operation, fabrication or firmware installation.</p></div></div></div>`
}
function suiteFilters(){
 const buttons=Array.from($('#suFilters').children),search=$('#suSearch')
 let area='All',alerts=false
 function update(){
  const q=search.value.trim().toLowerCase()
  $('#suTasks').hidden=alerts;$('#suIssues').hidden=!alerts
  $('#suAlerts').setAttribute('aria-pressed',String(alerts))
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(!alerts&&b.textContent===area)))
  let matches=0
  for(const b of (alerts?$('#suIssues'):$('#suTasks')).children){
   const visible=(alerts||area==='All'||b.dataset.area===area)&&b.textContent.toLowerCase().includes(q)
   b.style.display=visible?'':'none'
   if(visible)matches++
  }
  $('#suEmpty').hidden=matches>0
 }
 for(const b of buttons)b.onclick=()=>{area=b.textContent;alerts=false;update()}
 $('#suAlerts').onclick=()=>{alerts=!alerts;update()}
 search.oninput=update
 if($('#suSetup'))$('#suSetup').onclick=()=>safe(suiteWizard)
 $('#suTest').onclick=()=>safe(suiteSimulator)
 update()
}
function startBuild(){
 suiteFilters()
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
