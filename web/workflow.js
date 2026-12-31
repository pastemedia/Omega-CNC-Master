// Bundled examples are injected into the offline page at build time.
const wizardExamples=/*EXAMPLES*/[]
function wizardBase(key,examples=wizardExamples){
 if(key.startsWith('sample-')){
  const sample=examples[Number(key.slice(7))]
  if(!sample)throw Error('Choose an example')
  return validate(structuredClone(sample))
 }
 if(!byID(key))throw Error('Choose a machine')
 const p=defaults(key)
 if(/^CNC-00[1-4]$/.test(key))p.axes=Number(key.slice(-1))+1
 return p
}
function wizardFields(p){
 const k=kind(byID(p.id))
 const fields=[['name','Project name'],['intent','Workflow',['Existing machine','Upgrade machine','New machine']],['material','Material'],['q','Quantity']]
 if(k!=='reference')fields.push(['W',k==='book'?'Trim width':'Stock width'],['H',k==='book'?'Trim height':'Stock height'])
 if(['guillotine','sheet','box','path','print'].includes(k)){
  fields.push(['w','Piece width'],['h','Piece height'],['m','Margin'],['gap','Gap'])
 }
 if(k==='box')fields.push(['depth','Carton depth'],['tab','Glue tab'])
 if(k==='print')fields.push(['bleed','Bleed'],['gripper','Gripper allowance'],['duplex','Sheet layout',['Single sided','Work and turn','Work and tumble']])
 if(['sheet','path','print','guillotine','box'].includes(k))fields.push(['grain','Orientation',['Free','Fixed']])
 if(k==='fold')fields.push(['panels','Panels'],['foldType','Pattern',['Accordion','Roll']])
 if(k==='book')fields.push(['pages','Pages'],['caliper','Leaf thickness'])
 if(k==='path'){
  fields.push(['travelX','X travel'],['travelY','Y travel'],['feed','Feed mm/min'],['maxFeed','Maximum feed mm/min'])
  if(mill(p))fields.push(['travelZ','Z travel'],['thickness','Thickness'],['cutDepth','Cut depth'],['passDepth','Stepdown'])
 }
 fields.push(['board','Controller platform',Object.keys(boards)],['axes','Controller axes',[2,3,4,5]])
 return fields
}
function wizardProject(base,values){
 const p={...base}
 for(const [key,label] of wizardFields(base)){
  if(!Object.hasOwn(values,key))continue
  const v=String(values[key]).trim()
  if(!v)throw Error('Enter '+label.toLowerCase())
  p[key]=typeof base[key]==='number'?Number(v):v
 }
 if(p.axes!==base.axes||p.board!==base.board){p.ioMap=[];p.ports=[]}
 if(p.material!==base.material||p.thickness!==base.thickness){
  if(p.batch.length)throw Error('Keep the example material and thickness or start with a blank machine template')
 }
 const next=validate(p)
 plan(next)
 return next
}
function reviewProject(p){
 const rows=[],t=byID(p.id),k=kind(t)
 const add=(name,tab,detail,status='Review')=>rows.push({name,tab,detail,status})
 function test(name,tab,fn){
  try{add(name,tab,fn(),'Checked')}catch(e){add(name,tab,e.message,'Fix')}
 }
 let r
 test(types[k],0,()=>{
  r=plan(p)
  return r.metrics.map(([label,value])=>label+' '+value).join(' · ')
 })
 if(k==='reference')add('Equipment record',3,'Job ticket only. Add machine and controller documentation.')
 if(k==='path'){
  add('Equipment record',3,[p.make,p.machineModel,p.firmware].filter(Boolean).join(' · ')||'Apply a machine preset or enter measured settings.')
  add('CAD',5,p.outline.length?p.outline.length+' objects · Reapply changes to update planner geometry.':'Planner uses '+p.shape+'. Draw or import artwork here.')
  if(!p.travelX||!p.travelY||mill(p)&&!p.travelZ)add('Machine travel',3,'Enter measured travel. Zero means unset.')
  if(!p.diameter)add('Tool width',8,'Point preview only. Set a measured diameter or kerf.')
  let previewMotion
  test('CAM simulation',8,()=>{
   const m=previewMotion=motion(p,r)
   return 'Sheet '+p.sheetIndex+' · '+p.strategy+' · '+m.paths.length+' paths · '+fmt(m.minutes)+' min'
  })
  if(p.controller!=='Unspecified')test('Simulation post',8,()=>{if(!previewMotion)throw Error('Resolve CAM simulation errors first');formatSimulation(p,previewMotion,true);return p.controller+' · format checked'})
  if(p.operations.length)test('Operations',9,()=>{
   const v=operationPlan(p);return v.rows.length+' operation'+(v.rows.length===1?'':'s')+' · '+v.changes+' tool change'+(v.changes===1?'':'s')+' · '+fmt(v.minutes)+' min'
  })
  else add('Operations',9,'Save multiple CAM steps for this drawing.','Optional')
  if(p.batch.length||p.stockSizes.length)test('Nesting',10,()=>{
   const n=nestPlan(p);return n.count+' pieces · '+n.sheets.length+' sheets · '+fmt(100*n.used/n.area)+'% used'
  })
  else add('Nesting',10,'Combine parts and stock sizes in a separate batch.','Optional')
 }
 test('Sequence',1,()=>{
  const events=compileCycle(p)
  if(events.some(x=>x.fault||x.op==='Stop'))throw Error('Stop or timeout in the virtual sequence')
  return events.length+' simulated events · '+events.at(-1).elapsed+' ms programmed waits'
 })
 if(p.boardStudio&&Object.hasOwn(platforms,p.board)){
  try{
   const audit=mbInspect(p)
   add('Board studio',32,audit.errors.length?audit.errors.join(' · '):audit.warnings.length+' engineering notes · signal carrier only',audit.errors.length?'Fix':'Review')
  }catch(e){add('Board studio',32,e.message,'Fix')}
 }
 if(p.motionLab&&Object.hasOwn(platforms,p.board))test('Controller program',31,()=>{
  const model=mlPlan(p,p.motionLab),check=mlRun(model)
  if(!check.complete)throw Error(check.reason+' · stage '+(check.frames.at(-1).stage+1))
  const info=mlCompatibility(p,p.motionLab)
  return model.program.steps.length+' virtual stages · '+model.total+' scans · '+info.warnings.length+' hardware advisories'
 })
 if(p.maintenanceBook){
  const r=mtReport(p)
  add('Maintenance',30,r.alerts+' reminders · '+r.faults.length+' open faults · '+r.low.length+' parts to reorder',r.faults.length?'Fix':'Review')
 }
 if(p.acceptance&&Object.hasOwn(platforms,p.board)){
  const r=acReview(p,p.acceptance)
  add('Commissioning',29,r.status+' · '+r.issues+' to review · '+r.pending+' pending',r.issues?'Fix':'Review')
 }
 if(p.fwScript&&Object.hasOwn(platforms,p.board))test('Firmware studio',28,()=>{
  fwFiles(p,p.fwScript)
  return p.fwScript.blocks.length+' diagnostic blocks · '+p.fwScript.targets.length+' simulation profiles'
 })
 if(p.homing&&Object.hasOwn(platforms,p.board))test('Controller wizard',27,()=>{
  const a=homeReview(p)
  if(a.issues.length)throw Error(a.issues.join(' · '))
  return p.axes+' virtual searches · five fault scenarios per axis'
 })
 if(p.cell)test('Machine builder',26,()=>{
  const r=cellRun(p.cell)
  return p.cell.length+' stations · '+r.frames.length+' scans · generated logic independent of PLC edits'
 })
 if(p.rig)test('3D assembly',25,()=>{
  const r=rigPlan(p,p.rig)
  if(r.contact)throw Error(r.contact.pair+' at event '+r.contact.step)
  if(r.run.reason)throw Error(r.run.reason)
  return stationNames[r.settings.model]+' · '+stationScope(r.settings.model)
 })
 if(p.diagram)test('Machine studio',24,()=>{
  const a=sceneLayout(p.cycleLab||labRecipe(p.id),p.diagram),issues=sceneConflicts(a)
  if(issues.length)throw Error(issues.join(' · '))
  return a.parts.length+' virtual modules · diagram positions only'
 })
 if(p.cycleLab)test('Cycle lab',23,()=>{
  const r=labRun(labProgram(p.id,p.cycleLab))
  if(r.reason)throw Error('Virtual stop at block '+r.trace.at(-1).block+' · '+r.reason)
  return r.trace.length+' events · '+r.elapsed+' ms · '+r.count+' counted in simulation'
 })
 if(p.line)test('Production line',19,()=>lineSummary(linePlan(p.line)))
 if(p.finish){
  test('Finishing setup',18,()=>{
   const r=finishPlan(p),failed=finishChecks(p).filter(row=>row[3]==='Mismatch')
   if(failed.length)throw Error(failed.length+' virtual PLC mismatches')
   return r.units+' '+finishProfiles[p.id][3]+' · virtual lamp and alarm checks matched'
  })
 }
 if(p.linuxSetup||p.grblSetup){
  try{
   const a=axisExport(p)
   add('Axis setup',17,a.findings.join(' ')||'Confirm controller timing and directions before use.')
  }catch(e){add('Axis setup',17,e.message,'Fix')}
 }
 if(p.carrier){
  const ratings=platforms[p.board]?carrierBudget(p,p.carrier):[]
  add('External supplies',21,ratings.map(r=>r.rail+' · '+r.status).join(' / ')||'Select a controller.',ratings.some(r=>r.status==='Over budget')?'Fix':'Review')
 }
 if(p.components){
  try{
   const r=componentReview(p,p.components)
   add('Controller components',20,r.issues.join(' ')||'Review carrier and signal ratings independently.',r.issues.length?'Fix':'Review')
  }catch(e){add('Controller components',20,e.message,'Fix')}
 }
 if(p.preparation){
  if(Object.hasOwn(chipProfiles,p.board)){
   const a=prepAudit(p,p.preparation)
   add('Chip setup',16,a.done+' of 4 reviews recorded · '+a.issues.join(' · '),a.issues.length?'Fix':'Review')
  }else add('Chip setup',16,'Select a supported controller.','Fix')
 }
 if(p.expansion){
  try{
   const a=auditRack(p,p.expansion)
   const states=p.boardReview?.key===rackKey(p,a.rack)?p.boardReview.states:[]
   const review=states.includes('Issue')?'Checklist issue recorded':states.length&&!states.includes('Pending')?'Checklist reviewed':'Review pending'
   add('Motherboard',15,[review,...a.issues,...a.advice].join(' · '),a.issues.length||states.includes('Issue')?'Fix':'Review')
  }catch(e){add('Motherboard',15,e.message,'Fix')}
 }
 if(p.layoutPlan){
  try{
   const parts=layoutPlan(p,p.layoutPlan)
   add('Machine layout',14,parts.motors+' motors · '+parts.unknown+' unpriced lines · '+parts.issues.join(' '),parts.issues.length?'Review':'Checked')
  }catch(e){add('Machine layout',14,e.message,'Fix')}
 }
 if(p.rungs.length||p.widgets.length){
  const warnings=plcWarnings(p)
  const used=new Set(p.rungs.flatMap(r=>[r.reset,...r.branches.flat()]).map(k=>k.replace(/^!/,'')).filter(k=>k[0]==='I'))
  for(const tag of used)if(!p.widgets.some(w=>w.tag===tag))warnings.push('Add an HMI switch for '+tag)
  if(!p.rungs.length)warnings.push('No PLC logic networks')
  add('PLC & HMI',12,p.rungs.length+' networks · '+p.widgets.length+' tiles'+(warnings.length?' · '+warnings.join(' · '):' · Test inputs and alarms in the simulator.'),warnings.length?'Review':'Configured')
 }else add('PLC & HMI',12,'Build virtual logic and operator controls.','Optional')
 if(platforms[p.board])test('Controller pin map',11,()=>{
  const d=checkedDesign(p)
  return d.name+' · '+p.axes+' axes · '+d.keys.length+' unique pins · electrical design unverified'
 })
 else add('Controller',2,'OEM interface reference only.')
 if(r){
  const q=quote(p,r)
  const priced=p.mediaCost||p.setupCost||p.minutes*p.rate
  add('Costing',4,priced?p.currency+' '+q.total.toFixed(2)+' estimated quote · '+q.short+' additional stock units':'Enter stock prices, setup and run costs.',priced?'Estimate':'Optional')
 }
 return {rows,notes:r?.notes||[]}
}
function summaryRows(review,links){
 return review.rows.map(v=>'<div class="reviewRow"><span data-state="'+v.status+'" class="badge '+(v.status==='Fix'?'bad':'')+'">'+v.status+'</span><div><b>'+esc(v.name)+'</b><p>'+esc(v.detail)+'</p></div>'+(links?'<button aria-label="Open '+esc(v.name)+'" onclick="tab='+v.tab+';editor()">Open</button>':'')+'</div>').join('')
}
function projectReport(p){
 p=validate(p)
 const t=byID(p.id),r=reviewProject(p)
 const section=(title,lines)=>lines.length?'<h2>'+esc(title)+'</h2><ul>'+lines.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''
 const meta=[t.id+' · '+t.name+' · '+p.intent,p.material+' · quantity '+p.q]
 if(kind(t)!=='reference')meta.push((kind(t)==='book'?'Trim ':'Stock ')+p.W+' × '+p.H+' mm')
 if(kind(t)==='path')meta.push(p.shape+' · '+p.w+' × '+p.h+' mm · '+p.tool+' · feed '+p.feed+' mm/min')
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;\x3b style-src &apos;unsafe-inline&apos;"><title>'+esc(p.name)+'</title><style>body{font:15px/1.45 Arial;color:#183146;max-width:900px;margin:3em auto;padding:0 2em}h2{font-size:18px;color:#08695e}h1,h2{break-after:avoid}p{margin:3px 0}body{overflow-wrap:anywhere}.reviewRow{display:grid;grid-template-columns:100px 1fr;padding:8px 0;border-top:1px solid #ccd7dd;break-inside:avoid}.bad{color:#b73116}li{white-space:pre-wrap}@media print{body{font-size:10pt;margin:0}}</style><body><b>OMEGA CNC STUDIO · PLANNING REPORT · '+new Date().toISOString().slice(0,10)+'</b><h1>'+esc(p.name)+'</h1><p>Offline engineering review only. No machine is commissioned. Verify all settings independently.</p>'+
 section('Job specifications',meta)+section('Planner notes',r.notes)+'<h2>Project checks</h2>'+summaryRows(r,false)+
 section('CAM operations',p.operations.map((o,i)=>(i+1)+'. '+operationLabel(o)+' · '+o.feed+' mm/min'+(mill(p)?' · depth '+o.cutDepth+' mm':'')))+
 section('Sequence',[p.sequence.join(' → ')])+section('PLC networks',p.rungs.map(a=>a.out+' ← '+a.branches.map(b=>b.join(' AND ')).join(' OR ')+('TC'.includes(a.out[0])?' · preset '+a.preset+(a.out[0]==='T'?' ms':''):'')+(a.reset?' · reset '+a.reset:'')))+
 section('Equipment and operator notes',[p.make,p.machineModel,p.revision,p.notes].filter(Boolean))+'</body></html>'
}
function workflowView(){
 const r=reviewProject(job),failures=r.rows.filter(a=>a.status==='Fix').length
 return '<div class="panel"><div class="spread"><h2>'+esc(job.name)+'</h2><button class="primary" onclick="safe(()=>download(job.id+\'-report.html\',projectReport(job),\'text/html\'))">Download planning report</button></div><p>'+esc(job.material)+' · Qty '+job.q+' · '+failures+' failed · '+r.rows.filter(a=>a.status==='Review').length+' to review · Offline only</p><p>Open a section to make changes and return to Project review to check again. Checks cover the configured simulation. Physical machine compatibility and safety are unverified.</p>'+summaryRows(r,true)+'</div>'
}

function newProject(){
 let family='',key=library[0].id,p
 function choose(){
  show('New project · 1 of 3','<p>Start with a machine or a worked example. Example settings are fictional.</p><label>Industry<select id="family"><option value="">All machines</option>'+Object.entries(groups).map(([id,[title]])=>'<option value="'+id+'">'+esc(title)+'</option>').join('')+'<option value="samples">Worked examples</option></select></label><br><label>Machine or example<select id="start"></select></label><div id="machineGuide" class="block"></div><button class="primary" id="wizNext">Set up project</button>')
  const list=$('#start')
  function describe(){
   key=list.value
   const base=wizardBase(key),t=byID(base.id)
   $('#machineGuide').innerHTML='<b>'+esc(t.name)+'</b><p>'+t.id+' · '+esc(types[kind(t)])+' · '+(kind(t)==='path'?'CAD and CAM review':'Planning and virtual controls')+'</p>'
  }
  function populate(){
   const options=family==='samples'?wizardExamples.map((e,i)=>['sample-'+i,e.name]):library.filter(t=>!family||t.g===family).map(t=>[t.id,t.id+' · '+t.name])
   list.innerHTML=options.map(([id,text])=>'<option value="'+id+'">'+esc(text)+'</option>').join('')
   if(options.some(([id])=>id===key))list.value=key
   describe()
  }
  $('#family').value=family
  $('#family').onchange=e=>{family=e.target.value;populate()}
  list.onchange=describe;populate()
  $('#wizNext').onclick=()=>{p=wizardBase(key);configure()}
 }
 function configure(){
  const fields=wizardFields(p)
  show('Job setup · 2 of 3','<p>'+esc(byID(p.id).name)+' · Dimensions in mm. Zero travel means unset. Controller axes affect the wiring plan.</p><div class="fields">'+fields.map(([k,title,options])=>{
   const attr=' id="wiz_'+k+'"'
   return '<label class="'+(['name','intent','board'].includes(k)?'full':'')+'">'+title+(options?'<select'+attr+'>'+options.map(v=>'<option '+(p[k]===v?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select>':'<input'+attr+' type="'+(typeof p[k]==='number'?'number':'text')+'" step="any" value="'+esc(p[k])+'">')+'</label>'
  }).join('')+'</div><p id="wizError" class="bad" role="alert"></p><div class="spread"><button id="wizBack">Change template</button><button id="wizReview" class="primary">Review setup</button></div>')
  $('#wizBack').onclick=choose
  $('#wizReview').onclick=()=>{
   try{
    p=wizardProject(p,Object.fromEntries(fields.map(([k])=>[k,$('#wiz_'+k).value])))
    review()
   }catch(e){$('#wizError').textContent=e.message}
  }
 }
 function review(){
  const report=reviewProject(p)
  show('Review setup · 3 of 3','<h3>'+esc(p.name)+'</h3><p>Flagged items can be corrected in the project. No machine is connected.</p>'+summaryRows(report,false)+'<div class="spread"><button id="wizEdit">Edit settings</button><button id="createJob" class="primary">Create project</button></div>')
  $('#wizEdit').onclick=configure
  $('#createJob').onclick=()=>{modal.close();edit(p.id,'',p);markDirty();tab=13;editor()}
 }
 choose()
}

// Restore as new project IDs. A single localStorage write commits the complete set.
function projectArchive(entries){
 if(!entries.length)throw Error('Save a project before making a backup')
 const data=JSON.stringify({format:'Omega project library',version:1,created:new Date().toISOString(),projects:entries.map(e=>validate(e.p))})
 if(new Blob([data]).size>16e6)throw Error('Library exceeds 16 MB. Export projects individually.')
 return data
}
function archiveProjects(data){
 const a=JSON.parse(data)
 if(a?.format!=='Omega project library'||a.version!==1||!Array.isArray(a.projects)||!a.projects.length)throw Error('Expected an Omega project library backup')
 return a.projects.map((item,i)=>{
  try{return validate(item)}catch(e){throw Error('Project '+(i+1)+' — '+e.message)}
 })
}
function restoreCopies(entries,projects){
 const used=new Set(entries.map(e=>e.p.name))
 const restored=projects.map(project=>{
  const p=validate(project)
  let n=1
  while(used.has(p.name)){
   const suffix=" (restored "+(n++)+")"
   p.name=project.name.slice(0,100-suffix.length)+suffix
  }
  used.add(p.name)
  return {p,key:crypto.randomUUID()}
 })
 return [...restored,...entries]
}
function backupLibrary(){
 show('Project backups','<p>Back up the latest saved copy of each project on this device. Unsaved drafts, version history, favourites and tool and equipment presets are excluded.</p><div class="row"><button id="backupJobs">Download backup ('+saved.length+')</button><button id="loadJobs">Choose backup</button></div><p id="backupInfo" role="status"></p><div id="backupReview"></div>')
 const info=$('#backupInfo'),review=$('#backupReview')
 $('#backupJobs').disabled=!saved.length
 $('#backupJobs').onclick=()=>{
  try{download('Omega-projects-'+new Date().toISOString().slice(0,10)+'.omega-backup',projectArchive(saved),'application/json')}catch(e){info.textContent=e.message}
 }
 $('#loadJobs').onclick=()=>{
  const input=document.createElement('input');input.type='file';input.accept='.omega-backup,.json'
  input.onchange=async()=>{
   const f=input.files[0]
   if(!f)return
   review.replaceChildren()
   try{
    if(f.size>16e6)throw Error('Backup exceeds 16 MB')
    const projects=archiveProjects(await f.text())
    info.textContent=projects.length+' projects verified. Restore creates new copies and keeps every existing project.'
    review.innerHTML='<ul>'+projects.slice(0,15).map(p=>'<li>'+esc(p.name)+' · '+p.id+'</li>').join('')+'</ul>'+(projects.length>15?'<p>Plus '+(projects.length-15)+' more</p>':'')+'<button class="primary" id="restoreJobs">Restore copies</button>'
    $('#restoreJobs').onclick=()=>{
     try{
      const next=restoreCopies(saved,projects)
      if(!store('jobs',next))throw Error('Storage unavailable or full. No projects were restored.')
      saved=next;modal.close();browse('jobs');toast('Restored '+projects.length+' copies')
     }catch(e){info.textContent=e.message}
    }
   }catch(e){info.textContent=e.message}
  }
  input.click()
 }
}

// Equipment presets never change stock, artwork, CAM posts or control logic.
const equipmentKeys=['make','machineModel','revision','firmware','drives','limits','travelX','travelY','travelZ','maxFeed','manual']
function equipmentPreset(p,name){
 const label=name.trim()
 if(!label||label.length>60)throw Error('Use a preset name of 1–60 characters')
 const valid=validate(p)
 return {id:p.id,label,values:Object.fromEntries(equipmentKeys.map(k=>[k,valid[k]]))}
}
function applyEquipment(p,preset){
 if(preset?.id!==p.id)throw Error('This preset belongs to another machine template')
 const next={...p}
 for(const key of equipmentKeys){
  if(!Object.hasOwn(preset.values,key))throw Error('Incomplete machine settings')
  next[key]=preset.values[key]
 }
 const valid=validate(next)
 envelope(valid)
 if(valid.maxFeed&&kind(byID(valid.id))==='path'&&valid.feed>valid.maxFeed)throw Error('Reduce the job feed before applying this preset')
 return valid
}
function equipmentShelf(){
 const list=read('machines',[])
 show('Equipment presets','<p>'+job.id+' · Reuse identity, revision, firmware, drives, travel, maximum feed and manual reference on this device. Settings stay in the project after applying. Verify each value independently.</p><label>Preset name<input id="equipLabel" maxlength="60" value="'+esc(job.machineModel)+'"></label><div class="row"><button class="primary" id="saveEquipment">Save settings</button></div><p id="equipError" class="bad" role="alert"></p><div id="presetRows"></div>')
 const run=fn=>{try{fn()}catch(e){$('#equipError').textContent=e.message}}
 $('#saveEquipment').onclick=()=>run(()=>{
  const item=equipmentPreset(job,$('#equipLabel').value)
  if(list.length>=100||list.some(v=>v.id===item.id&&v.label===item.label))throw Error('Use a unique name. Limit 100 presets.')
  if(!store('machines',[...list,item]))throw Error('Storage full')
  equipmentShelf()
 })
 list.forEach((item,i)=>{
  if(item.id!==job.id)return
  const el=document.createElement('div'),v=item.values
  el.className='block'
  el.innerHTML='<strong>'+esc(item.label)+'</strong><p>Travel · '+[v.travelX,v.travelY,v.travelZ].map(x=>esc(x||'unset')).join(' × ')+' mm</p><div class="row"><button>Apply settings</button><button>Remove</button></div>'
  el.querySelector('button').onclick=()=>run(()=>{
   const next=applyEquipment(job,item)
   if(!confirm('Replace equipment settings in this project with '+item.label+'?'))return
   job=next;markDirty();modal.close();editor()
  })
  el.querySelectorAll('button')[1].onclick=()=>{if(confirm('Remove this preset?')&&store('machines',list.filter((_,j)=>i!==j)))equipmentShelf()}
  $('#presetRows').append(el)
 })
}
const lessons=[
 ['Machine sequencing','Open Professional builder and select Custom machine. Load an industry starter, create a project and open Visual programming studio. Drag operations and groups into a lane. Run fault tests and inspect the preceding scan. Reset starts a new virtual run. Apply the flow and save the project. Export a lane to reuse it on the same design. All requests remain virtual.'],
 ['Template compatibility','Open Machine profiles. Search by model, machine or industry and choose a template. Set travel, supply and sensor counts. Expand Motor, driver and sensor requirements for current, voltage and pin reserve checks. Review all warnings, then save and export your preset. The suggested board is a planning candidate only.'],
 ['Machine dashboard','Start engineering or open the Unified workspace. Select Fresh controller or Existing controller. Set the unit ID and inspect each stage. Use Professional view to see all checks. Record the reviewer and evidence reference per stage. Save your project and export the engineering package. Compare the previous Machine review.json after a revision. No controller writes.'],
 ['Controller profiles','Save a numeric snapshot under Controller diagnostics, then open Controller profiles. Add a unit ID and evidence reference, choose the target and source, and optionally select a board-specific manufacturer reference. Confirm units and select XYZ changes. Save the project and export the review ZIP. Keep a separate complete vendor backup. No settings are written.'],
 ['Machine health','Archive applied multi-point inspections before replacing them. Keep the gauge, targets and limits consistent. Review a component reading against the manufacturer specification before recording it. Exceptions open faults. Add service intervals and use Maintenance to record work and verification. Export Service ZIP and save your project.'],
 ['Multi-point calibration','Open Multi-point calibration in the workspace. Enter the gauge and inspection details, readback and limits per linear axis. Use Worksheet CSV for 3–20 positions with three readings in each direction. Review errors and link an independent inspection. Apply study, save the project and export Acceptance ZIP. Estimates require independent testing. No settings are changed.'],
 ['Controller hardware bench','In a controller workspace open Hardware bench. Enter the unit ID and confirm an isolated fixture before using the Windows signature reader or serial listener. Enter the approved external firmware ID, report ID and date. Use Fixture format for an independent CSV capture. Add three forward and return measurements per axis. Apply the record and save the project. Never flash analysis images.'],
 ['Visual firmware compiler','Open Visual programming on a custom machine and choose Firmware compiler. Inspect all-path limits. Compile on Windows with a trusted target GCC or export the build ZIP. Use Inspect ELF to measure linked memory. Export before returning to the flow. Run Replay.c with desktop C99 to compare sensor cases. This memory-only test image must never be flashed.'],
 ['Visual programming studio','Create a Custom machine in Professional builder. Open Visual programming in the workspace. Drag operations into lanes or select a lane and click a block. Add branches, timers, sensor waits, parallel groups and bounded repeats. Run or step, change sensors while paused, then replay. Apply and save the project. This visual study leaves serial firmware unchanged.'],
 ['Custom machine','Select Professional builder and Custom machine. Choose a controller, configure motor travel and name the sensor inputs. Add timed outputs or spring cylinders. On Operations use signed millimetres for moves and milliseconds for dwell and devices. Check the full cycle for travel and review the synthetic fault traces before saving.'],
 ['Professional builder','Select a creaser, guillotine, folder, binder, router, laser or packaging cutter. Enter a controller unit ID and adjust dimensions, rates and process settings. Each family starts a new project. Open Station review to scrub seven simulations. Compare isolated fixture CSV files using the Station folder in the handoff ZIP. Add independent test reports and save the project. Configuration changes require fresh evidence.'],
 ['Harness routing','Open Electrical cabinet and select Harness. Set duct width, trunk side, slack and tails. Trace individual leads. Use Continuity to review links and Cabinet ZIP for Assembly.html. External field runs are excluded.'],
 ['DC distribution','In Electrical cabinet enter the DC input current of each drive. Apply Machine I/O to include PS2. Open DC distribution and review the two supply budgets, terminal pairs, estimated leads and voltage drop. Apply the cabinet and save. Cabinet ZIP contains the branch study. Verify actual ratings, protection and safety independently.'],
 ['Electrical cabinet','Set device sizes and place devices on rails. Enter each drive DC input load. Check the supply and terminal assignments. Cabinet ZIP includes numbered labels and review findings. Apply and test in twin previews signal connections only. The drawings are not installation instructions.'],
 ['Digital twin','Start with Axis test or apply a Controller program. Choose an axis and select virtual connections on the diagram. Compare commanded position, motor travel and encoder counts. Inject a fault, review the first trip and export Trace ZIP. Apply the twin and save. This model cannot verify actual machine safety.'],
 ['ARM and ESP32 firmware builds','Select STM32, RP2040, Pico W or ESP32. Apply a sequence, review the timer and UART load and select the matching local ARM or Xtensa compiler. Use the program binary for ELF comparison. Exported analysis files have no device startup or pin drivers. Never flash them.'],
 ['Firmware build','Apply a sequence on Uno R3, Nano Classic or Mega 2560. Review memory bank bits and polarity. Set reserve bytes, then choose a trusted avr-gcc.exe or use Build ZIP instructions. Compare linked memory and Intel HEX before saving. No device programming.'],
 ['Sequence firmware','Choose controller timing and add stages with an input, output, hold and timeout. Stable scans filter the input. Step through a sensor failure, guard opening or late scan. Apply the draft before saving. The C project includes a desktop verifier and has no hardware drivers.'],
 ['Guided machine build','Start in the library or open Guided build on an existing project. Apply changes inside each tool, return to Build overview, then save. Resume opens the last selected stage. The build ZIP contains applied data and review findings. Check external steps separately. No progress count certifies a machine.'],
 ['Choose a machine assembly','Select a router, laser, paper cutter, offset press, folder, folder-gluer or binder template. Open 3D assembly to see the assigned training mechanism. Other templates retain the shared rig.'],
 ['Position the station','Change Station X offset to shift the process unit along the bed. Stock Y offset moves the material lane across the belt. Confirm the placement in Top view, apply dimensions and save.'],
 ['Review material flow','Use Event inspection to find a processing action, then scrub the time slider. The sheet and mechanism follow Cycle lab timing. Finishing profiles check flat stock against the side rails and feed opening only.'],
 ['Machine profiles','Search by name, industry or ID. Starred examples include suggested travel and timing. Select a board to inspect warnings, then open the setup wizard to create a new project. Save a named preset locally and export JSON for transfer. The workspace starts from the original setup brief or template defaults. Review actual machine limits independently.'],
 ['Unified workspace','Choose Start engineering in the library or Unified workspace in a project. Select a workflow and use the suggested action or tool search. Apply changes before returning. Run project checks, record stage reviews and save. Changed settings flag affected reviews. Export a handoff and open Handoff.html to see unavailable reports. Review notes never clear safety findings.'],
 ['Timed session playback','Open Live monitor and choose Example or load Session.json. Use Play session or step between receive batches. Follow latest restores the full session. Input cards show reported assertions only. Search the settings by number or name. No commands are sent. Export includes the complete session, even when paused.'],
 ['Live monitor','On an isolated disconnected bench, refresh ports and verify the COM port and baud rate before listening. Opening a port can reset a device. The monitor sends no queries. Watch received position, feed, spindle and fault reports. Follow latest returns to the current sample. Export the ZIP before leaving and reopen Session.json for timed review.'],
 ['Deployment rehearsal','Confirm unit, part, clock, interface and reserve. Compare independent raw backups. Use Build manager for bench compilation, then compare a candidate, deployment readback and recovery readback. Export reports before leaving. The separate backup archive contains the original flash window only. No device operations are performed.'],
 ['Controller I/O','Choose a ladder or an applied project rack and create a schedule. Check pin assignments, isolation and active levels. Enter recorded idle and active volts or import the completed readings CSV. Resolve conflicts, export the review, apply and save. Example readings remain simulated. The adapter handles memory buffers only.'],
 ['PLC studio','Load a station or the project ladder. Compare ladder and block views, invert contacts, tune timer and counter presets, and follow tag transitions. Test nine cases. Apply replaces networks, automation settings and HMI tiles. Save the project. Export the C99 module and replay test for offline review only.'],
 ['Sensor cycles','Choose a station and load its preset. Adjust the feed speed and mark width so enough consecutive scans can see the mark. Add work steps and set durations in 50 ms scans. Play the batch, test all cases and select a fault to inspect its last scan. Export the checks ZIP. Apply the recipe and save the project. The model uses virtual inputs and ideal stops only.'],
 ['3D commissioning','Play the normal cycle and step through drive and PLC signals. Drag to orbit. Simulate E-stop requests a stop on the next scan. Use Place on path to demonstrate contact, then Defaults to restore the scene. Run all scenarios and inspect Review rows. Export the report or apply the scene and save. The single fixture check assumes straight segments and instantaneous stops. Verify actual machine safety independently.'],
 ['Integrated relay outputs','Open Board studio and Integrated motherboard. Add external 5 V coil channels under Relay outputs. Check GPIO availability, switch ratings and the 5 V budget. Under PCB routing compare routing orders and review field spacing. Export the trial ZIP and inspect the separate relay drawings. Apply and save the draft to retain settings.'],
 ['Limit board','In Build manager open Motherboard designer and choose Limit board. Select dry contacts with board pull-ups. Edit each filter, swap physical slots, and check logic levels, timing and power. Export the separate KiCad study for independent review. Use design and save to retain it. Never connect a driven field signal to this passive study.'],
 ['Verify build and hardware','Open Build manager and compile or import the primary ELF. Select Verify build and hardware to compare optimization profiles, controller observations and full memory captures. Choose the unit before importing evidence. Export the report before closing. Private backup pairs are unencrypted. This tool never reads or programs a device.'],
 ['Program controller','Create a new controller project from a machine brief. Check the board and motor settings, enter the target condition and programming interface, then build virtual stages. Test a missing input or stop at a selected stage. Download the setup ZIP and save the new project. The simulated requests do not control pins.'],
 ['Unified engineering workspace','Start engineering and select Guided for the next review or Advanced for all checks. Wiring previews axis pin changes and clears the compiled image on apply. Digital twin replays a scenario without changing the saved scene. Versions compares project fields and pin assignments. Save the project, export the handoff ZIP and check Handoff.html for omitted or outdated studies.'],
 ['Automation studio','Open Build manager or Commissioning suite. Load an industry template or use the project sequence. Click or drag blocks to create a cycle. Edit sensor conditions, repeated steps, movement and cylinder estimates. Select a fault and use the timeline to inspect virtual requests. Export the ZIP and save the project after applying. Physical actuation is outside this model.'],
 ['First motion and calibration','At the end of Machine setup wizard choose Create and test motion. For an existing project open First motion in Commissioning suite. Configure each linear axis and review virtual homing and first stroke. Enter observed direction, switch levels and positive forward and return distances. Check virtual tool assignments. Keep study and save the project. No controller settings change.'],
 ['Recovery studio','Save a measured version in Build manager. In Recovery studio open Target and files. Load two independent backups, the application and readbacks. Compare the reserved loader with a trusted reference. Export the private backups separately. Simulate interrupted writes and page recovery. Review replacement pins and recompile the new study independently. No controller writes occur.'],
 ['Hardware monitor','Open Build manager and choose Hardware monitor. Enter a unit and select the programmer. Review USB candidates and driver status. Follow a local CSV log or load a snapshot. Enter documented voltage and hardware clock limits. Confirm all fixture checks before reading an isolated AVR. ISP resets the chip. Save each private capture separately and export the report before disconnecting.'],
 ['Fresh chip wizard','In Build manager compile an analysis ELF or load a matching one. Open Fresh chip wizard, identify the target and compare two backups, the application, deployment and recovery records. AVR uses MCU bring-up JSON files. Use full binary windows for other controllers. Export Review ZIP before changing settings. Apply the plan and save. Recompile after reserve changes. No programming or erase is performed.'],
 ['Electrical study','In Motherboard designer open Electrical study. Select an example and replace its ratings with guaranteed values. Review each limit contact, current margins, collector release plot and fault table. The study proposes separate field and logic returns on external hardware. Download the electrical ZIP for a SPICE check. Use design and save to keep the settings. All studies require independent engineering review.'],
 ['Motherboard designer','Open Build manager or Board studio. Select a controller, lock required pins and assign the remaining signals. Choose an axis and signal to follow its connector path. Drag headers to position them. Enter driver and sensor ratings and expand Power and logic margins. Review warnings before exporting the KiCad and firmware study. Save the project after applying changes. External electronics are required. Do not fabricate, wire or flash the study.'],
 ['Multi-controller studio','In Build manager choose Multi-controller studio. Select a program and review each target row. Choose a programmer and reserves. Check an AVR backup if available, compile or import an ELF, then export selected controllers. Restore checkpoint stages the previous matching profile for review. Save each archive separately. No device writes.'],
 ['Controller setup','Open Build manager → Controller setup. Record unit, identity and interface. Check isolated connections and scan Windows. Save independent AVR reads separately or compare external BIN files. The only write is a fixed PB5 diagnostic on a separate blank factory ATmega328P. Export the report before leaving. Apply record and save the project to retain observations.'],
 ['Machine workspace','In Build manager open Machine workspace. Edit assembly, then return to review generated PLC permissions, HMI pages and the timed sequence. Select a station and try Conflicting sensors. Export Engineering ZIP before applying. Confirming replaces the ladder, panel, assembly, sequence and build profile and clears the compiled result. Save the project separately.'],
 ['Modular builder','In Build manager choose Modular builder. Load a preset or insert components by dragging them onto a station. Choose a sensor, actuator, speed and travel. Auto map assigns virtual channels in order. Test each station and export the package. Apply assembly stores the design. Stage sequence replaces the build draft. Apply the build and save the project.'],
 ['Virtual commissioning','In Build manager open Virtual commissioning. Play the sheet line example or select your build sequence. Map stock, alignment and eject readiness to distinct inputs. Set belt speed and press travel. Pause and choose a fault to inject at the current scan. Export the report ZIP and apply the model before saving. A blocked collision requires review even when expected.'],
 ['Visual logic','Open Build manager → Firmware studio → Visual logic. Drag blocks into sequence. Choose Branch to sample a selector at activation, Timer to dwell with outputs off or Motor for a timed virtual request. Repetitions can reuse a held trigger. Test Interlock lost with Next activation and Step. Choose Use program, apply the build settings and save the project.'],
 ['Firmware studio','In Build manager choose Firmware studio. Load a machine template or station program, edit timing and review the board pins and simulated faults. Generate C, compile locally with a trusted target GCC or import a matching ELF. Export the ZIP and run Replay.c separately on a desktop. Apply the build and save to retain changes. Do not flash simulation files.'],
 ['Build manager','Apply a sequence or use the example. Choose optimization and memory reserves. Detect tools in Windows and select a trusted compiler, or export the generated source. Load a matching ELF and compare program bytes with HEX or BIN. Save a version and export the build ZIP. Keep recovery references separately. Simulation artifacts must never be flashed.'],
 ['Firmware parameters','Select GRBL, FluidNC or Marlin. Review the motor, gearing, feed limits, homing and switch settings for each axis. Use Save revision before changing a draft. Compare with a saved revision or a compatible diagnostics snapshot. Export the ZIP and review the generated fragments. Apply the draft and save the project to retain changes. The editor never sends settings to a controller.'],
 ['Device comparison','In Controller diagnostics keep two named snapshots. Compare the readback against the baseline and applied GRBL or Marlin parameters. For Modbus use an applied map and paste paired hexadecimal request > reply lines. Keep and save records. Verify identity independently. Export comparison ZIP before service review.'],
 ['Controller diagnostics','Open a single device log or load a training example. Name the reported settings and choose Keep snapshot. Compare a later log or inspect another saved snapshot. Save the project and export a report. USB identifiers are hints. Opening a port may reset a board. Listen only on isolated fixtures with machinery disconnected.'],
 ['Commissioning suite','Review each phase and open a task to correct its settings. Add missing studies to prepare a virtual test. For the feeder demo, switch I0 and I1 on, step 500 ms, open X2.1 and step again. Compare field response with the PLC, panel and bus. Export the machine ZIP before saving. Record notes separately. No physical operation is authorized.'],
 ['Motor and VFD','Open Motion drives. Select the motor and encoder in Axis sizing. Choose Motor & VFD to compare pulse formats and torque reserve. Pulse servo adds a step response model. Include spindle to compare nameplate limits and reference scaling. Enter independent readings, apply the study and save the project. No hardware settings change.'],
 ['Motion drives','Select an axis and set its motor, transmission, load and feed limits. Use decoded counts per motor revolution for encoder feedback. Scrub the move or freeze an encoder to inspect following error. Compare lower feeds, then export the study ZIP. Apply and save to keep the study. The simulation does not write to a drive.'],
 ['Machine I/O','Use Map project ladder to suggest a field map, or try the sheet feeder. Select a signal path to edit the interface, tag, load or drive assignment. Enable I0 and I1 and step 500 ms. Open X2.1 and step again. Compare the PLC request with the field response. Export the study before editing. Apply the map and save the project. Virtual signals only.'],
 ['Modbus studio','Select RTU or TCP and check the planned endpoint. Use zero-based register offsets. In the feeder demo enable I0 and I1, then poll five times to see Q0 turn on. Choose a simulated fault and poll again. Inspect a request and reply. Export the session before changing the map. Apply the map and save the project to retain settings. All exchanges are offline.'],
 ['HMI designer','Select Sheet feeder demo and Use source template. Drag to swap tiles or use Move. Choose Run panel, enable Start request and Guard closed, then step four times. Press Sheet detected three times to finish a batch. Toggle Jam on and off, then acknowledge. Outputs can resume. Automation replay is read-only. Export Session ZIP before saving the layout or leaving. All signals are virtual.'],
 ['Automation studio','Choose a station, set scan timings and inspect the virtual batch. Select a fault in the results table and scrub through the sensor changes. Copy to PLC & HMI to edit the networks. Test the project ladder against the station, then save and export the trace. Use simulation files for training only.'],
 ['Machine setup wizard','Open the wizard in the library. Select a machine and controller, enter linear motion settings and review simulated firmware timing. Check pin assignments, export a setup ZIP and create the project. Confirm all example values independently before hardware work.'],
 ['Firmware diagnostics','Select the exact target. Load STM32 BIN, classic ESP32 BIN with a documented offset, or Pico UF2. Compare with a complete raw flash dump. Inspect individual addresses, then export the diagnostic report. Only bytes in the image are compared. A matching USB adapter does not identify the chip.'],
 ['MCU bring-up','On a disconnected AVR fixture, check USBasp and confirm the unit ID. Reading resets the target. Save the original private JSON. Inspect fuse and lock information. Compare a later capture for recovery, or load application HEX before comparing an update. Export the ZIP before saving. The project stores only a summary.'],
 ['Controller integration','Apply a sequence or create the training example. Review suggested pins against the schematic. Load one raw bank sample per scan from reset. Inspect the first differing output and the final state. Apply and save to retain the data. Export the desktop replay ZIP to compare the generated C logic. Never flash the study.'],
 ['Engineering workspace','Select Review next or choose a phase. Apply changes in the source tool, then return to Engineering workspace. Record USB reviews and flash comparisons separately. Set a checkpoint and save the project before a revision. Export the engineering review before replacing the checkpoint. Resolve holds independently.'],
 ['Programmer hub','Scan Windows USB on an isolated bench. Set a baseline, connect the adapter and rescan. Compare model counts and Windows problem codes. Paste one programmer log to check signatures and common faults. Export before leaving. To compare reports offline, open the first snapshot and compare the second.'],
 ['AVR deployment','Open Firmware deployment on Uno R3, Nano Classic or Mega 2560. Identify the unit first. Choose Fresh chip for erased flash, Application update for a replacement or Recovery to check a restored backup. Import the full backup, then the application if needed, then a separate readback. Inspect address differences and export a private ZIP before leaving. Never flash training builds.'],
 ['Production studio','Run Route board in PCB routing. Open Production studio to compare panel layouts and enter supplier quotes. Set the batch and revision before logging inspections. Export the ZIP for production review. Single-board plots require closed routes and no unfilled planes. Keep the plan and routing settings, then use the motherboard draft, apply design and save. Review plots and journal entries do not certify a board.'],
 ['PCB routing','From Integrated motherboard open PCB routing. Choose a stack and widths, review placement swaps, and route the board. Compare open nets and spacing before length. Rule edits recalculate active results. Export the routing ZIP for the separate KiCad trial and preparation reports. Keep settings and placement, then apply the motherboard draft and save. Review generic footprints and run independent checks before any manufacturing decision.'],
 ['Integrated motherboard','Open Board studio with Uno, Nano Classic or PIC selected. Review the onboard DIP processor and serial or SPI headers. Check voltage, regulator headroom, drive and input assumptions. Drag bodies under Footprints and highlight a net. Study ZIP includes an unrouted KiCad concept. Conflicts restrict export to findings. Choose Use motherboard draft, Apply design and save. Verify all assumptions independently.'],
 ['Custom controller wizard','Open Board studio. Choose a module and auto-assign pins. Set each drive and sensor interface. Enter supply draw per axis and choose Use calculated loads. Compare header layouts and trace individual connections. Enter unit prices, then choose Use this draft. Apply design and save. Extract Engineering ZIP and open Controller-review.html. Complete independent electrical and fabrication review before any hardware work.'],
 ['Design a controller board','Open Board studio and choose a controller. Each profile starts a separate draft. Select a drive or sensor block and drag to arrange the functional schematic. Enter driver, limit and enable ratings from your datasheets.','In Pins reserve lines used elsewhere and lock assignments to retain. Allocate pins assigns remaining functions within profile limits. Verify multiplexing, boot straps and debugger pins independently.'],
 ['Machine assistant','Follow the equipment path, filter Hold, Review or Missing and open the named tool. Apply changes before returning. Simulated axis faults do not change the journal. Record observed faults with technician and date, then save the project. Use Maintenance to document resolution. The ZIP contains inspection and service records. Independent safety verification is required.'],
 ['Controller link','Load the example and play recorded XYZ frames. Use as baseline, then paste one GRBL settings report. Compare changed and missing values. Import Snapshot.json from a review ZIP for later comparison. Apply the review before leaving and save the project. Logs are included in exports. Windows Listen is receive-only. Opening a port can reset a board. Use a disconnected, isolated fixture. Verify USB hints, units and firmware independently.'],
 ['Firmware blocks','Create a routine, add sensor-gated outputs and insert calls. Editing a routine updates all calls. For a coordinated move enter absolute targets. Return to zero before repeating the program.','Break on activation pauses the viewer on the first active scan. Use a fault scenario to inspect logical shutdown. Apply blocks updates Sequence firmware. The generated C models virtual outputs only. Review memory in Firmware build. Never flash these files.'],
 ['Development dashboard','Choose Guided machine build in the library or Guided build in a project. Connected setup previews new draft records before you create them. Enter supply and STEP values from your equipment. Existing profiles are retained. Save after reviewing.','Select Diagnostics to open issues in their tools. Test an axis replays virtual events using cabinet links first. The finishing PLC review uses saved finishing logic. Extract Download build ZIP and open Handoff.html to find diagnostics, unavailable reports and an index.'],
 ['First start','In Fresh chip enter target, clock, power and bench details. Open First start to record the unit ID, part or signature, firmware build and independent startup results. Compare local backups, application and readback files on supported targets. Export First start ZIP before closing. Apply observations and save the project separately. No hardware writes.'],
 ['Fresh chip study','Apply the controller in Board studio. In Fresh chip review Target, Clock, Power and Bench. Enter independently observed values. Check shared programming pins and save the applied study.','Chip ZIP includes tables. On eligible DIP studies choose Route motherboard to inspect proposed copper, rail groups and programming links. Chip ZIP contains the unrouted source and a separate Trial project. Read Readiness.txt before reviewing in KiCad. Apply and open chip setup copies the plan and resets its review stages. Never fabricate or connect these drafts.'],
 ['Compare routing trials','Open Board studio and choose Routing. Trace individual nets and inspect open branches and spacing findings. Try header shifts moves axis connectors as a group. Undo before switching tabs. Apply and save the preferred draft.','Extract the entire Engineering ZIP. Carrier is the blank signal layout and schematic. Study is a separate track draft. Run independent KiCad checks. Neither project is approved for manufacturing.'],
 ['Check supply and PCB layout','In Board studio open Power. Record both external rails, total loads, available currents and margin. Compare guaranteed high output with the highest driver input requirement. In PCB choose a header, pitch and pad 1 location or use Auto-place headers.','Resolve geometric and assignment conflicts. Engineering ZIP includes diagrams, BOM, pinout, placement, electrical notes and an unrouted KiCad signal carrier. External components and power stages require separate engineering. Apply design and save before leaving.'],
 ['Build a controller program','Open Controller program and choose a stage. Set a unique output. A motor or actuator runs for its entered duration. Coordinated moves use absolute targets. Positions start at zero. Confirm travel, rate and acceleration for every axis.','Click a sensor contact in the ladder to cycle between Ignore, ON and OFF. Choose AND or OR and set the stock and mark signals for each stage. Reorder with Earlier and Later. Apply program and save.'],
 ['Test controller interlocks','Step or play the sequence. Change Test scenario and Fault stage to interrupt the selected stage halfway through. Scrub the scan slider to review positions. Guard, stop and conflicting requests block all outputs. A lost sensor only blocks when the configured condition fails.','Run fault tests checks the base run, each gate against four input combinations and three interlocks per stage. Test ZIP includes the current scenario trace and separate automatic test results.'],
 ['Check the virtual harness','Compare controller pin capacity and view the automatic diagram. Only the current board uses project pins. The other profiles are examples. Review spare functions, power, isolation and independent safety circuits separately.','Copy gates to PLC transfers an independent snapshot of the permissives, output coils and alarms. Turn on I6 and one of I0 through I3, supply I4 and I5 as needed and leave I7 off. The external stage scheduler and motion timing stay in Controller program.'],
 ['Schedule preventive maintenance','In Maintenance choose Schedule. Enter the task, the last service date and a day or meter interval from the equipment manual. An hour interval requires the starting reading. Record cumulative hours under Operating hours. The first threshold reached makes the task due.','Record service against the matching task to restart its intervals. Retire a schedule to stop future reminders. The badge counts due and upcoming work, reorder reminders and open faults. Save the project.'],
 ['Track spare parts and faults','Enter a part, opening quantity and reorder level in Spare parts. Receive stock to increase the balance. Record a replacement and its location to deduct stock. Open Fault guide, select the symptom and answer the evidence question. Record findings and close the fault only after independent review.','Journal shows transactions. Undo last entry reverses the most recent journal event. Service ZIP provides HTML, CSV and JSON reports. Previous service records stay separate from recurring schedules.'],
 ['Compare inspection trends','Apply a dated Commissioning inspection with machine ID and inspector, then capture it in Maintenance under Calibration. Capture before starting another inspection. Keep the same machine ID, axis and distance for the same series.','Peak error is the maximum absolute difference from target. The amber line is the recorded tolerance. Intervals on the chart represent successive inspections. These are manual observations.'],
 ['Check linear axes','Open Commissioning. Choose each linear axis. Compare planned direction, travel and steps/mm with controller records. Enter three to twenty existing measurements per series separated by spaces. Use one direction for distance, nonnegative reversal gaps and signed home offsets. The green band shows tolerance.','Review switch levels at rest, actuated and released. A failed check can withhold a correction. The scale calculation uses current steps/mm times requested distance divided by mean travel. Investigate lost motion mechanically before considering compensation.'],
 ['Review gantry and acceptance','Use Gantry to compare rectangular reference diagonals with the nominal length and with each other. Check left and right offsets against a common datum. Use Acceptance to record identity, checklist and notes. A configured GRBL XYZ worksheet also requires a saved settings report.','Apply record, then save. Report ZIP includes printable HTML, CSV and JSON. Export before starting a new inspection. Repeat measurements independently after adjustments. No automatic machine approval.'],
 ['Program a diagnostic sequence','In Firmware studio drag the numbered blocks or use the arrows. Trip a limit, request a pulse, clear the limit and request again. Reset the latch before requesting the next pulse. Step or Run all to inspect the state. Wait uses milliseconds.','Choose controller profiles. Capture names a version of the blocks and targets. Apply script and save to retain versions. Simulation ZIP contains Script.json for import and portable C++ console projects. Only the active board uses your pin map.'],
 ['Preserve a firmware image','Select an original HEX or UF2 file in Firmware studio. Verify the assumed boot area against the exact device documentation. Archive original ZIP preserves the supplied bytes even if the boot area overlaps.','Select an independent read-back to compare payloads. Stop on a mismatch. No image is flashed or read from hardware. Keep the archive separate from the project.'],
 ['Review controller pins and homing','Select a supported board in Electronics & firmware. Open Controller wizard. Choose a drive, contact type and axis, then check its highlighted STEP, DIR and LIMIT pins. Selecting a used pin swaps assignments. Standard AVR GRBL uses a fixed map.','Set the assumed switch distance and search budget. Try each fault and inspect the last phase. These traces assume instantaneous switches and constant speed. Apply and save, then review Driver ratings, Motherboard and Chip setup.'],
 ['Test an isolated indicator','Uno and Nano Classic profiles can compile an ATmega328P test indicator for a dedicated blank fixture with external input bias and a PB5 LED. Keep the machine disconnected. The application never flashes a chip.','Review the assembly listing and input labels. Compare an external HEX read-back with the current image. On mismatch stop and check device identity, target, power and the vendor recovery procedure. Exact matching covers only supplied image bytes.'],
 ['Build a transfer sequence','In Machine builder select a station, drag the sensor, actuator and motor or enter diagram coordinates. Set unique virtual tags and use Earlier or Later to change routing. Work and transfer use 100 ms increments. Each release adds one idle scan.','Play a normal cycle, then select missing stock and step to the alarm. Rewind resets the virtual controller. Export Trace JSON for this scenario. Apply builder and save before opening Motherboard or Chip setup.'],
 ['Copy station logic','Copy to PLC & HMI creates an independent snapshot. The builder supplies automatic inputs only during builder playback. In PLC & HMI switch on the sensor and select for one station, then step. The timer switches from actuator to motor on the scan after the work interval. Clear select and sensor together to finish transfer. Multiple selects inhibit all drives.','Missing stock on a selected station latches its alarm. Clear selection before acknowledging. Never use virtual tags as physical pin assignments.'],
 ['Orbit the 3D assembly','Open 3D assembly and drag to rotate or scroll to zoom. The selected station replays your applied Cycle lab blocks or the machine example. Use View 3D motion from Machine studio to carry temporary panel settings into the replay.'],
 ['Review a contact','Enter dimensions in millimetres. Try a 25 mm thick sheet with an 18 mm tool height. Inspect the first contact with the slider. Check the named pair and event in Motion report. The study is independent from CAM and physical hardware.'],
 ['Save rig dimensions','Apply dimensions and save the project. The Motion-review.json file inside Project ZIP uses the applied dimensions and the current Machine studio scenario. It describes five bounding-box checks only.'],
 ['Arrange the machine diagram','In Machine studio drag a module or select it and enter X and Y screen coordinates. Resolve overlaps. Apply layout and save. The diagram follows the applied Cycle lab operations and sensors. It is not a scaled mechanical layout.'],
 ['Replay a virtual machine','Play or step through events in Machine studio. Gold marks the sampled sensor and active virtual output. A sensor override affects all blocks using that sensor and rewinds playback. Use Rewind after a virtual stop. PLC logic and physical pins remain independent.'],
 ['Package a controller project','Select a harness signal or click its line to highlight related terminals. Project ZIP includes Project.ocnc, the virtual diagram, panel scenario, PLC data and available controller files. Read README.txt for omissions. The package includes private notes. Extract it locally and open Project.ocnc.'],
 ['Build a virtual cycle','Open Cycle lab. Choose the machine example or copy Sequence. Select a block and insert another after it. Pair Repeat with End repeat and If sensor with End if. Each block has independent simulated readings. Apply cycle and save the project.'],
 ['Trace a sensor timeout','Choose Wait for sensor. Enter response time and timeout in milliseconds. A response at the deadline counts. Change the simulated level or delay the response past the deadline to stop. Use the trace slider to review the last successful event.'],
 ['Inject a cycle fault','Choose an event number and guard, stop, jam or opposite level. Test all interlocks checks reachable baseline actions and waits at entry. Export Cycle JSON to keep the selected run and sweep. Trace CSV contains only the selected run. No safety functions are tested on hardware.'],
 ['Build controller settings','In Firmware builder adjust the axis rates, acceleration and direction after completing Axis setup. Review pulse rates and download the parameter CSV. Apply configuration and save the project. No firmware is installed.'],
 ['Compare a parameter backup','Use Back up parameters to capture a machine definition. Compare backup lists differences against your draft. Review the identity fields and download a restored setup copy separately. Job geometry, calibration and PLC logic stay outside the backup.'],
 ['Diagnose recorded limits','Check the I/O map and record the idle and triggered logic levels for each limit from prior observations. Compare the state with the expected active level. Export Diagnostic JSON before leaving or editing the map.'],
 ['Plan a fresh chip','In Chip setup choose Start plan and select the physical target and programmer interface. Confirm board logic levels and clock reference against the build manifest. Record the supply and reset circuit. Apply setup and save.'],
 ['Compare firmware files','In Chip setup choose a local HEX or UF2 build on a supported target. Select an independent readback in the same format. The review compares every addressed byte and counts missing, different and extra bytes. File equality cannot verify authenticity or which device was read.'],
 ['Review GRBL readback','Use the Uno GRBL XYZ worksheet and Driver & sensor setup. In Chip setup paste a single saved GRBL settings report. Expand the comparison and resolve differences against your records. Export Programming review JSON before leaving. No controller commands are issued.'],
 ['Select connector patterns','In Carrier layout select J1 or an axis header and choose the pad pattern. Confirm the pitch, drill, pin order and orientation against your drawing. Apply and save before changing tabs.'],
 ['Study signal routing','Choose Study routes to try both copper faces. Inspect orange front and blue back tracks. Pink dashed lines are open connections. Move connectors, change pin order or rotate them and retry. Export the track draft separately from the placement PCB.'],
 ['Review a routing draft','Export Review JSON and Connector BOM. Review missing ratings and driver findings. The generic patterns omit component bodies. Check actual footprints, track clearances, return paths, protection and mechanical fit in a dedicated CAD workflow. Do not fabricate or connect.'],
 ['Place carrier headers','Open Carrier layout. Drag a header on the signal board or enter the position of pad 1 in millimetres from the upper left. Select Down or Right. Resolve overlaps and mounting hole or edge conflicts before export. Apply carrier and save the project.'],
 ['Assign harness pins','Choose an axis connector in Carrier layout. Select the required function at a pin to swap two assignments. Check the square pin 1 mark. Download the harness CSV, schematic and PCB together. The PCB and CSV use a 5 mm drawing offset.'],
 ['Budget external power','Use simultaneous supply-side DC loads, continuous ratings and reserve percentage. Check motor voltage under Driver & sensor setup. Budgets exclude transients and wiring losses. The carrier contains no power distribution or protective circuits.'],
 ['Choose motor drivers','Open Driver & sensor setup. Enter motor supply and firmware STEP high time. Select A4988, DRV8825 or an external pulse drive for each base axis. Use manufacturer data for the actual carrier. Apply components, then save the project.'],
 ['Review pulse timing','The maximum axis feed and steps/mm determine the pulse period. The designer subtracts STEP high time to estimate remaining low time. It checks nominal minimum times and supported microsteps. Confirm pulse jitter, direction timing and current limits separately.'],
 ['Review a limit interface','Select the sensor and interface, then enter the actuated level and peak voltage at the MCU pin. The board pull-up model assumes a dry contact returns the nominal logic voltage. Check the commissioning report for discrepancies with the common contact model.'],
 ['Plan shifts and repairs','Set the shared working minutes per shift and the off time between shifts. In Station limits set a breakdown start and repair time in staffed minutes. Setup, cycles and repairs pause between shifts. Zero repair minutes disables the breakdown.'],
 ['Check buffer limits','Set the waiting capacity after a station in output units. Zero allows unlimited storage. A station holds a completed batch until the whole batch fits. If a cutter and binder cannot exchange a batch, increase capacity. The blocked column covers the entire run.'],
 ['Estimate line costs','Enter the source sheet price, line cost per staffed hour and fixed job cost in one currency. Reject percentages accumulate each cycle and discard a complete batch at 100 percent. Each station stops after its last required good batch. Elapsed time includes off hours. Billed hours exclude them. Apply line to retain the estimate.'],
 ['Connect finishing stations','Create a finishing project, then open Production line. The first station uses the current setup. Add station inserts an illustrative rate. Add setup JSON copies the rate and cutter yield from a saved finishing setup. Use arrows to rearrange the line. Check dimensions and handoff compatibility separately.'],
 ['Estimate output','Enter the finished quantity and the hourly rate of each station. Set cutter pieces per sheet and incoming units per book at the binder. The slowest equivalent output rate is highlighted in amber. Setup delays and partly used sheets also affect total time.'],
 ['Play a production line','Drag the timeline or choose Play. Input waiting counts unprocessed material. Each station starts when setup and required inputs are complete. Apply line and save the project to retain the sequence. Download Schedule CSV to compare timings.'],
 ['Set up finishing equipment','Choose New CNC machine. Select a paper cutter, folder, perfect binder, creaser, sheet conveyor or automatic feeder. Enter verified job dimensions. Setup guide shows run estimates and simulated faults.'],
 ['Plan sheet transport','Enter sheet width across the belt and length along it. The interval uses sheet length plus the gap at the entered speed. Rate estimates assume steady motion and exclude downtime, separation delays and downstream equipment.'],
 ['Review finishing logic','Use PLC & HMI to inspect the virtual networks. Setup guide compares ready lamp Q0 and latched alarm A0 under eleven scenarios. A match cannot verify physical safeguards. Save .ocnc for all settings. Setup JSON recreates a separate project with the original training logic.'],
 ['Follow the setup guide','Choose New CNC machine, select a router, laser or vinyl plotter, and enter measured limits. Review wiring and create a setup project. Choose each section in Setup guide and apply changes before returning. Save project to resume later.'],
 ['Record calibration measurements','Open Axis calibration in Setup guide. Enter a target and tolerance in mm and three to twenty measurements separated by spaces. Record each linear axis separately. A scale suggestion is for review only. Changed machine settings can invalidate readings.'],
 ['Document a virtual review','Choose Virtual commissioning to exercise the built-in training PLC. Inspect undetected faults. Download Printable setup report and print to PDF if needed. It includes private notes and service history. Save the .ocnc file separately for editing.'],
 ['Assign base axes','Open Axis setup. Selecting another motor swaps STEP and DIR as a pair. Selecting another limit swaps sensor assignments separately. The standard AVR GRBL assignments are fixed. Expansion channels remain in Motherboard.'],
 ['Review motion parameters','Choose a generic XYZ router with Uno GRBL or LinuxCNC XYZ. Enter the mechanical values for each axis. Review steps per millimetre, pulse frequency and travel before applying. Axis review JSON is a planning document. LinuxCNC joint rates use mm/s and GRBL rates use mm/min.'],
 ['Trace a virtual fault','Compare configured contacts with simulated contacts in Axis setup. Select an open lead, short, crossed limits or motor fault. Check rest, actuation and release separately. The motor scenario is independent of the limit test. Faults are temporary and have no hardware connection.'],
 ['Prepare a fresh chip','Enter revision and firmware in Equipment record. In Chip setup, compare the documented build target with the observed part or AVR signature. A signature identifies a device family only. It cannot establish blank memory, clock options or board compatibility.'],
 ['Check interface levels','Use datasheet ratings at the actual pins. Compare guaranteed output high with the drive threshold and maximum return level with the input rating. The screen uses nominal logic voltage as a conservative ceiling. Check low levels, timing, isolation and transients separately.'],
 ['Record a setup review','Optionally inspect a local image on a supported platform. Download Setup report to retain its SHA-256 fingerprint and inspection result. Record manual reviews in order. Apply setup, then Save project. Recheck the file after switching tabs. No chip is written.'],
 ['Plan expansion','Apply a Machine layout first. Open Motherboard and add virtual motion or digital modules. Auto-assign channels replaces manual choices. Click a signal and select a compatible terminal to change it. Each independent motor needs one STEP/DIR pair. Physical pin assignments remain in Base controller.'],
 ['Review a motherboard','Check allocation issues and firmware warnings separately. Enter a reviewer, record checklist findings and download Review report. Apply plan and save the project. A changed configuration requires a fresh review. Machine JSON carries a complete channel map without review notes.'],
 ['Simulate a move','Open Motherboard, then Axis simulation. Set start and target positions within each travel range. Enter rates per minute and acceleration per second squared. Simulate move and drag the time slider or download Sample CSV. This study assumes independent joints and excludes collisions, gantry dynamics and controller timing.'],
 ['Plan a gantry','Open Machine layout. Choose single or paired motors for X and Y. Independent motors require extra motion channels and homing logic. Review the layout warnings and have the electrical design checked independently. Apply layout, then save the project.'],
 ['Estimate components','Choose the head, sensing arrangement and cylinder count. Each station assumes a cylinder, a single-solenoid valve and two position sensors. Enter unit prices and download BOM CSV. The subtotal covers priced lines only. Confirm all prices after changing components or currency.'],
 ['Simulate a timed cycle','Choose preparation, processing and return times in Machine layout. Load virtual cycle replaces project PLC logic after confirmation. In PLC & HMI toggle Test request, then Step or Run. Clear the request to reset. Lamps have no physical outputs.'],
 ['Keep service records','Open Service records in Machine layout or Equipment record. Add the activity, date, technician, findings and optional due date. Export Service CSV and save the project. Records stay with the project and its backup. They are excluded from Machine JSON.'],

 ['Build a machine','Choose New CNC machine in the library. Enter your equipment, measured travel and feed ceiling. Review the wiring and virtual fault tests. Create setup project and save it. Replace the sample geometry and enter real tool data before any CAM review.','Machine JSON saves equipment and wiring separately. Import creates a new project with a fresh training PLC. Custom networks and jobs remain in the original project.'],
 ['Trace wiring and faults','In Controller designer choose Wiring and tests. Select a coloured connection and a controller pin. Occupied pins swap assignments. Standard AVR GRBL profiles require the fixed map. Reset edits before applying to undo changes.','Fault tests assume pull-ups. Open circuits read high. Shorts to ground read low. Undetected means a fault mimics the resting contact. This software cannot check physical safety systems.'],
 ['Test virtual CNC logic','The CNC training PLC treats axis inputs as active faults. Toggle Test request and advance three 100 ms scans for the virtual indicator. Activate a limit or guard fault and step once. Clear the fault and request before acknowledging. The test in the wiring view always uses the original training networks.'],
 ['Review GRBL faults','In Equipment record, choose GRBL fault review and paste a saved log. Verify each interpretation against your controller build. This tool does not issue unlock, reset or motion commands.'],

 ['Visual programming','Choose a generic GRBL router, LinuxCNC XYZ router or GRBL laser job. Enter stock, measured travel, feed ceiling and tool width. In CAM choose Visual program. Add blocks, place their starts or centres by clicking the stock and move the slider to inspect the code.','Keep in project updates the unsaved project. Save the project to retain the blocks. This is a separate one-sheet simulation. CAM layout operations and costs do not include these blocks.'],
 ['Inspect a firmware file','In Electronics & firmware choose the board, then Inspect firmware file. Supported profiles check Intel HEX records or RP2040 UF2 blocks and flash address ranges. Bootloader sizes are assumptions. Only the separate isolated ATmega328P diagnostic wizard can write its built-in tests.'],
 ['Repeatability and calibration','In Equipment record open Axis calibration. Compare 3–20 measurements from the same direction. Excess spread suppresses the proposed scale correction. Check mechanics and repeat independently before changing settings.'],

 ['Program a drill array','Open Set up CNC, select Router and enter usable XYZ limits. Choose Drill array. Set the measured drill diameter, columns, rows and centre pitches. Review the hole coordinates in CAM. The margin starts at the top left of the hole outlines. Each plunge uses the selected depth per pass.'],
 ['Prepare a GRBL motherboard','For an XYZ router with the Uno R3 profile, choose Electronics & firmware → GRBL motherboard setup. Enter the drive data and verify motor and home direction on each axis. Paste a saved GRBL report to compare. Apply updates the project only. Save the project to retain the worksheet.','The profile assumes standard Grbl 1.1 variable spindle and a 16 MHz build. It does not change clock fuses, install GRBL or configure hardware. Check the independent emergency stop and guards with a qualified technician.'],
 ['Inspect a fresh ATmega328P','Under Electronics & firmware choose Inspect or test fresh chip. Use a separate regulated test fixture and a trusted AVRDUDE installation on Windows. Inspect first. The LED and switch indicator tests are alternative images for a blank chip. Disconnect machine wiring and switches during ISP. Power off before changing connections. These tests do not verify a safety circuit.'],

 ['Set up CNC','From the library select Set up CNC. Choose a machine and simulation format. Enter usable travel and feed limits from your equipment record or import a saved GRBL settings report. Verify every value. The smallest axis limit caps the program feed.','To review calibration, enter the current steps/mm, requested distance and measured distance per axis. Verify the calculated scale independently. The app never writes these values to the controller.','Preview the first program, download the review text and open CAM. Save the project. Under Equipment record use Equipment presets to reuse the measured limits. Select the simulation post again on each new job.'],
 ['Check G-code','In generic router or laser CAM, use Check G-code. Open a text file or use the current simulation. This checks a restricted set of linear moves in absolute millimetres with explicit feed per minute. Use a separate Z block for a router.','Inspect the first reported error. Unsupported commands stop the review. The check assumes a lower-left origin and stock surface Z zero. It cannot verify the physical machine, tool, fixtures, homing or controller state.'],
 ['Make a carton and export a batch','In CAD, select Flap carton or Box sleeve. Enter dimensions between scores. Check the glue tab and allowance on a physical proof. The drawing is centred on the sheet.','For single closed outlines use Batch nesting. Optimize the batch, download All sheets backup and restore it through Backups to review each sheet separately.'],
 ['Review a bench controller','Use Controller designer to exchange a Logic profile. Pin labels .h contains string labels for review. Connector CSV maps the MCU harness to each header. Do not fabricate unrouted board drafts.','In Equipment record, open GRBL status. Paste a captured log or listen on an isolated Windows bench port. Port opening can reset a device. Disconnect motors, tools and machine wiring. No serial commands are transmitted.'],

 ['Compare stock and recover work','Open Examples and select an editable project. In Job settings open Setup assistant. Select a stock size, then check cost, grain and travel.','Restore an unsaved draft on startup or close the prompt and use Recovery in the library. Download damaged data before repair. Repair keeps readable records and stores the original locally. If storage is full, export individual projects.'],
 ['Create a project','Choose New project and filter by industry. For a walkthrough, use Worked examples. Enter dimensions in millimetres and rates in mm/min. Zero travel means unset.','Check Project review and open each flagged section. Some templates supply a job ticket only. Save explicitly to include the project in a backup.'],
 ['Cut and score a packaging tray','Choose Worked examples → Open tray with registration guides. Open CAD and inspect the Cut, Score and Guide layers. Use Tray dieline on a blank drawing to create a custom size.','Choose Select all and Use selected artwork. Guides stay in CAD. In CAM choose Score and Engrave, then Add to operations. Add a Cut profile last. Verify slits, folds and glue ears on a physical mockup.'],
 ['Import artwork and check scale','Use CAD for plain SVG shapes, PDF tracing and planar DXF. Flatten transforms, styles and text to paths before SVG import. Rectangles with rounded corners must be converted to paths. Verify a known dimension in the selection panel.','DXF uses declared mm, cm, metres or inches. Unitless drawings assume mm. Export DXF flattens visible layers including guides to polylines. The drawing is rebased on import. CSV and TSV accept two columns with an optional X,Y header in the job planner.'],
 ['Review a layered sign','Open the layered sign example and choose Operations. Load a step in CAM. Press Play, inspect the timeline and check the tool footprint at several depths.','Return to Operations and use Replace with current for changes. Inspect tool changes and export the setup sheet. Independent steps restart from the origin. Never concatenate or run simulations on equipment.'],
 ['Nest a mixed batch','Open Mixed sign batch. Select Nesting → Optimize batch. Check each sheet, spacing, inventory and orientation. Use a locked orientation for grain-sensitive parts.','Export Batch CSV and Sheet SVG. Opening a nested sheet in CAM saves the batch and creates a separate draft. Recheck travel, kerf, part spacing, clamps and depth.'],
 ['Equipment and controller setup','Open Equipment record and enter your machine identity and measured limits. Save an Equipment preset to reuse those fields for the same template. Revisiting a preset does not change the controller or post.','Open Electronics & firmware → Open controller designer. Review pin conflicts and toggle virtual limits. KiCad carrier files are unrouted studies. Do not fabricate or connect them. The separate LED wizard erases a blank AVR chip and requires an isolated fixture.'],
 ['Test the paper feeder PLC','Open Sheet feeder and choose PLC & HMI. Toggle Start request and Guard closed. Step five times. Toggle Sheet detected on and off, advancing after each change. Repeat for three sheets.','Turn Jam on and step. Turn it off and step, then acknowledge. Outputs can resume automatically. Export logs before saving or leaving. This is an independent simulator without live I/O.'],
 ['Back up and restore','Save all projects, then open Library → Backups → Download backup. Keep the JSON archive private and outside the install folder. Drafts, history, favourites, tool presets and equipment presets are excluded.','Choose backup and review the list before Restore copies. New project IDs protect existing entries. The browser and desktop have separate storage. Use .ocnc for individual transfers.'],
 ['Readiness and limitations','Checked means a software calculation passed. Project review and Diagnostics identify issues to investigate. Export a planning report for independent review.','No machine has been commissioned. Posts, virtual PLC models, electrical drafts and illustrative 3D views do not certify operation. Independent hardware protection, machine-specific validation and supervised commissioning remain necessary.']
]
function guide(){
 show('Offline manual · 12.2.0','<label>Find a tutorial<input type="search" id="manualSearch" placeholder="Try DXF, feeder or backups"></label><div id="lessons"></div><div class="row"><button id="manualFile">Download manual</button><button onclick="catalogCSV()">Machine catalog CSV</button></div>')
 function render(){
  const query=$('#manualSearch').value.trim().toLowerCase()
  $('#lessons').innerHTML=lessons.filter(a=>a.join(' ').toLowerCase().includes(query)).map(([title,...steps],i)=>'<details '+(!i?'open':'')+'><summary>'+esc(title)+'</summary>'+steps.map(s=>'<p>'+esc(s)+'</p>').join('')+'</details>').join('')||'<p>No matching topic. Try one keyword.</p>'
 }
 $('#manualSearch').oninput=render;render()
 $('#manualFile').onclick=()=>download('Omega-Manual.txt',['Omega CNC Studio 12.2.0',...lessons.map(row=>row.join('\r\n'))].join('\r\n\r\n'))
}
function saveStatus(){
 const maintenanceTab=$('#mtTab')
 if(maintenanceTab&&job){
  const n=job.maintenanceBook?mtReport(job).alerts:0
  maintenanceTab.dataset.alerts=n?String(n):''
  maintenanceTab.title=n?n+' maintenance reminders':'Maintenance and machine health'
 }
 const el=$('#saveState')
 if(el){
  el.textContent=dirty?(draftProblem||'Unsaved changes'):activeKey?'Saved locally':'New project'
  el.classList.toggle('pending',dirty)
 }
}
