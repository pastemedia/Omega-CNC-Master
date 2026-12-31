// Studio IDs are the editor routes. A review records context, never machine approval.
const uwAreas=[
 ['Machine','Identify the equipment and confirm travel, axes and controller.',[3,14,25,24,41,33],[]],
 ['Design & CAM','Prepare the job, artwork, stock and simulated toolpaths.',[0,5,6,8,9,10,4,7],[0]],
 ['Board & wiring','Plan the motherboard, drivers, sensors and cabinet.',[2,11,32,38,15,21,20,37,51,60],[0]],
 ['Firmware','Prepare the chip, define the sequence and inspect the build.',[16,27,22,28,39,34,35,56,55,45],[0,2]],
 ['PLC & automation','Model the operating cycle, interlocks and operator controls.',[1,23,12,59,48,58,49,50,26,19],[0,2]],
 ['Connections','Review programmers, saved captures and deployment evidence.',[43,46,47,42,61,40,54,62],[0,2,3]],
 ['Motion & twin','Calibrate axes and simulate motion, sensors and faults.',[17,18,52,31,36,57],[0,2,3,4]],
 ['Commissioning','Resolve findings and prepare a handoff for independent review.',[53,29,30,13,44],[0,1,2,3,4,5,6]]
]
const uwNames=['Job planner','Sequence','Electronics & firmware','Equipment record','Costing','CAD','3D review','Diagnostics','CAM','Operations','Nesting','Controller design','PLC & HMI','Project review','Machine layout','Motherboard','Chip setup','Axis setup','Setup guide','Production line','Driver & sensor setup','Carrier layout','Firmware builder','Cycle lab','Machine studio','3D assembly','Machine builder','Controller wizard','Firmware studio','Commissioning','Maintenance','Controller program','Board studio','Build overview','Sequence firmware','Firmware build','Digital twin','Electrical cabinet','Fresh chip','Firmware blocks','Controller link','Machine assistant','Firmware deployment','Programmer hub','Engineering workspace','Controller integration','MCU bring-up','Firmware diagnostics','Automation studio','HMI designer','Modbus studio','Machine I/O','Motion drives','Commissioning suite','Controller diagnostics','Firmware parameters','Build manager','3D commissioning','Sensor cycles','PLC studio','Controller I/O','Deployment rehearsal','Live monitor']
const uwRoutes=[
 ['Full platform',[0,1,2,3,4,5,6,7]],['Plan a job',[0,1,7]],['Build a controller',[0,2,3,4,5,6,7]],['Commission a machine',[0,5,6,7]]
]
const uwScope='Offline engineering review. Notes and simulations cannot certify wiring, machine safety or production readiness.'
function uwDefault(){return {route:0,area:0,marks:Array(8).fill(null)}}
function uwClean(raw){
 if(!Number.isInteger(raw?.route)||!uwRoutes[raw.route]||!uwRoutes[raw.route][1].includes(raw.area)||!Array.isArray(raw.marks)||raw.marks.length!==8)throw Error('Invalid workspace route or stage.')
 const marks=raw.marks.map((m,i)=>{
  if(m===null)return null
  if(typeof m?.note!=='string'||!m.note.trim()||m.note.length>500||typeof m.time!=='string'||!Number.isFinite(Date.parse(m.time))||new Date(m.time).toISOString()!==m.time||
    !Array.isArray(m.keys)||m.keys.length!==uwAreas[i][3].length+1||m.keys.some(k=>typeof k!=='string'||!/^[0-9a-f]{8}$/.test(k)))throw Error('Invalid workspace review record.')
  return {note:m.note.trim(),time:m.time,keys:m.keys.slice()}
 })
 if(raw.mode!==undefined&&!['Guided','Advanced'].includes(raw.mode))throw Error('Invalid workspace mode.')
 return {route:raw.route,area:raw.area,marks,...(raw.journey!==undefined?{journey:journeyClean(raw.journey)}:{}),...(raw.mode?{mode:raw.mode}:{})}
}
function uwTools(p,i){
 const hw=!!platforms[p.board],path=kind(byID(p.id))==='path'
 return uwAreas[i][2].filter(n=>{
  if([5,8,9,10].includes(n))return path
  if(n===18)return !!p.finish||Object.hasOwn(cncFamilies,p.id)
  if(n===19)return !!p.finish
  if([35,56,61].includes(n))return !!ebTargets[p.board]
  if([42,46].includes(n))return !!deploySizes(p.board).length
  if(n===47)return Object.hasOwn(diagProfiles,p.board)
  if([15,20,21,22,27,28,29,31,32,34,36,37,38,39,45,52,57,60].includes(n))return hw
  return true
 })
}
// Partition the whole validated project. Unknown future fields conservatively affect Machine.
const uwFields=[
 [],
 'W H w h m gap q rotate shape material thickness feed outline paths points roles sheetIndex strategy camLayer order direction stepOver clearance plunge rapid tabCount tabWidth tabHeight keepX keepY keepW keepH operations batch stockSizes registration diameter side passDepth cutDepth tool stockCount grain gripper foldType shorten signature creep duplex glue allowance mediaCost setupCost rate minutes waste markup currency hatchPitch hatchAxis panels pages caliper depth tab bleed',
 'boardStudio fresh cabinet components expansion carrier ioMap ports partCosts driverType limitType fieldIO pinBridge inputs outputs pins drives limits',
 'visualProgram sequenceCore embedded fwParams buildHistory blockStudio fwScript ioStudy preparation',
 'cycleStudio sequence sensor repeat delay timeout rungs widgets plcTarget automation feedback hmi modbus cell line finish',
 'controllerLink configVault connectionDesk hardwareBench benchDesk deployment rehearsal engineering',
 'firstMotion grblSetup linuxSetup motionLab digitalTwin twinLab lineBench assembly driveStudy guide rig homing',
 'healthHistory multiPoint proCell maintenanceBook serviceLog acceptance hubNotes maintenance'
].map(s=>typeof s==='string'?s.split(' '):s)
function uwHashes(p){
 const buckets=uwAreas.map(()=>[])
 for(const k of Object.keys(p).sort()){
  if(k==='workspace'||k==='buildPlan')continue
  const i=uwFields.findIndex(fields=>fields.includes(k))
  buckets[Math.max(i,0)].push([k,p[k]])
 }
 if(p.cycleStudio)buckets[4].push(['appliedSequence',p.sequenceCore])
 if(p.firstMotion)buckets[6].push(['motionInputs',fmKey(p)])
 return buckets.map(platformHash)
}
function uwReview(project){
 const p=validate(project),w=p.workspace||uwDefault(),hashes=uwHashes(p)
 const engineering=platformReview(p),review=reviewProject(p)
 const records=engineering.phases.flatMap(phase=>phase.tasks)
 for(const row of review.rows)if(['Checked','Fix','Review'].includes(row.status))records.push({tab:row.tab,name:row.name,state:row.status==='Fix'?'Hold':row.status,detail:row.detail})
 const rank=['Hold','Outdated','Review','Pending','External','Simulated','Recorded','Checked']
 const areas=uwAreas.map(([name,hint,,deps],i)=>{
  const ids=[i,...deps],keys=ids.map(n=>hashes[n]),mark=w.marks[i]
  const changed=mark?ids.filter((n,j)=>keys[j]!==mark.keys[j]).map(n=>uwAreas[n][0]):[]
  const tools=uwTools(p,i).map(n=>{
   const rows=records.filter(r=>r.tab===n)
   const state=rank.find(s=>rows.some(r=>r.state===s))||'Open'
   return {tab:n,name:uwNames[n],state,rows}
  })
  const issues=tools.flatMap(tool=>tool.rows.filter(r=>rank.slice(0,3).includes(r.state)))
  return {i,name,hint,keys,mark,changed,tools,issues,status:!mark?'Unreviewed':changed.length?'Changed':'Reviewed'}
 })
 const route=uwRoutes[w.route][1].map(i=>areas[i]),tools=route.flatMap(s=>s.tools)
 const current=route.find(a=>a.i===w.area)
 const next=rank.slice(0,3).map(state=>current.tools.find(t=>t.state===state)||tools.find(t=>t.state===state)).find(Boolean)
 const stage=next?route.find(s=>s.tools.includes(next)):route.find(s=>s.changed.length)||route.find(s=>!s.mark)||route.at(-1)
 return {areas,route,w,next:next||stage.tools.find(t=>t.state==='Pending')||stage.tools[0],stage:stage.i,
  count:route.filter(s=>s.status==='Reviewed').length,issues:route.reduce((n,s)=>n+s.issues.length,0)}
}
// A review drawing of the selected sheet. Keep simulation data separate from controller inputs.
function uwJobFiles(p){
 const r=plan(p),files={'Job metrics.csv':csvTable([['Metric','Value'],...r.metrics])}
 if(kind(byID(p.id))!=='path')return files
 const m=motion(p,r)
 const paths=m.paths.map(points=>'M'+points.map(([x,y])=>fmt(x)+' '+fmt(y)).join(' L')).join(' ')
 files['Sheet preview.svg']=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${p.W} ${p.H}">
 <title>Simulation geometry · sheet ${p.sheetIndex}</title>
 <rect width="100%" height="100%" fill="#112c43"/>
 <path d="${paths}" stroke="#71e2c9" stroke-width="${Math.max(p.W,p.H)/900}" fill="none"/></svg>`
 files['CAM review.json']=JSON.stringify({scope:'Simulation geometry only. Preview omits travel, depth and repeated passes.',sheet:p.sheetIndex,
  paths:m.paths.length,minutes:m.minutes,passes:m.passes,repeats:m.repeats,distances:m.stats,tool:p.tool,diameter:p.diameter,feed:p.feed},null,2)
 if(p.operations.length)files['Operations.json']=JSON.stringify(operationPlan(p),null,2)
 return files
}
function uwFiles(p){
 const r=uwReview(p)
 return {'Route.txt':[uwScope,p.id+' · '+p.name,uwRoutes[r.w.route][0]+' · '+r.count+' / '+r.route.length+' current reviews',
  'Suggested tool · '+r.next.name,'All areas are included below regardless of the selected route.',...r.areas.map(s=>s.name+' · '+s.status+' · '+s.issues.length+(s.issues.length===1?' finding':' findings'))].join('\n'),
  'Project checks.csv':csvTable([['Tab','Tool','Result','Detail'],...uwTrials(p)]),
  'Reviews.csv':csvTable([['Area','On route','Status','Changed areas','Review time','Note'],...r.areas.map(s=>[s.name,r.route.includes(s)?'Yes':'No',s.status,s.changed.join(', '),s.mark?.time||'',s.mark?.note||''])]),
  'Tools.csv':csvTable([['Area','Tool','Status','Check','Detail'],...r.areas.flatMap(s=>s.tools.flatMap(t=>t.rows.length?t.rows.map(x=>[s.name,t.name,x.state,x.name,x.detail]):[[s.name,t.name,t.state,'','']]))])}
}
function uwTrials(p){
 const rows=[]
 function check(tab,run){
  try{
   const results=run(),passed=results.filter(Boolean).length
   rows.push([tab,uwNames[tab],passed===results.length&&passed?'Expected':'Review',passed+' / '+results.length+(results.length===1?' check':' checks')])
  }catch(e){rows.push([tab,uwNames[tab],'Review',e.message])}
 }
 check(0,()=>[!!plan(p)])
 if(kind(byID(p.id))==='path')check(8,()=>[motion(p,plan(p)).paths.length>0])
 check(1,()=>[!compileCycle(p).some(x=>x.fault||x.op==='Stop')])
 if(p.sequenceCore)check(34,()=>{
  if(p.sequenceCore.board!==p.board)throw Error('Reapply the sequence for the current board.')
  return scChecks(p.sequenceCore).map(x=>x.pass)
 })
 if(p.operations.length&&kind(byID(p.id))==='path')check(9,()=>[operationPlan(p).moves>0])
 if(p.batch.length&&kind(byID(p.id))==='path')check(10,()=>[nestPlan(p).sheets.length>0])
 if(p.automation)check(48,()=>autoSuite(p,p.automation).map(x=>x.pass))
 if(p.feedback)check(58,()=>fbcTests(p.feedback).map(x=>x.pass))
 if(p.pinBridge)check(60,()=>{
  const r=pbrReview(p,p.pinBridge)
  if(r.issues.length)throw Error(r.issues[0])
  return [true]
 })
 if(p.motionLab)check(31,()=>[mlRun(mlPlan(p,p.motionLab)).complete])
 if(p.twinLab)check(57,()=>vtcChecks(p,p.twinLab).map(t=>t[3]==='Expected'))
 return rows
}
let uwActive=false,uwArea=0
function uwOpen(area){
 try{validate(job)}catch(e){toast('Correct the current project first. '+e.message);return}
 uwActive=true;guidedMode=false
 const w=job.workspace||uwDefault()
 uwArea=uwRoutes[w.route][1].includes(area)?area:w.area
 tab=63;editor();scrollTo(0,0)
}
function uwBar(){
 if(tab===63)return ''
 const tools=uwTools(job,uwArea),at=tools.indexOf(tab),next=at>=0?tools[at+1]:null
 return `<div class="uwBar spread"><button onclick="uwOpen(uwArea)">← Workspace</button><b>${uwAreas[uwArea][0]} / ${esc(uwNames[tab]||'Tool')}</b>
 <div class="row"><button onclick="uwActive=false;guidedMode=false;editor()">All tools</button>
 ${next!==undefined&&next!==null?'<button onclick="tab='+next+';editor()">Next · '+esc(uwNames[next])+' →</button>':'<button onclick="uwOpen(uwArea)">Review stage</button>'}</div></div>`
}
function uwView(){
 return `<div id="uwHome">
 <div class="uwHero"><div><small>OMEGA &nbsp; / &nbsp; UNIFIED WORKSPACE</small>
 <h2>${esc(job.machineModel||job.name)}</h2>
 <p>${esc(job.board)} &nbsp; · &nbsp; ${job.axes} axes &nbsp; · &nbsp; ${esc(job.controller)} &nbsp; · &nbsp; ${esc(job.revision||'Draft')}</p>
 <div class="row"><button id="uwNext"></button><button id="uwRun">Run project checks</button><button onclick="indLibrary(job.wizardSpec||wizardSeed(job.id))">Machine profiles</button><button onclick="setupWizard(job.wizardSpec||wizardSeed(job.id),true,true)">New controller project</button>${job.proCell?'<button onclick="pc11Desk()">Station review</button>':''}${job.proCell?.spec.custom?'<button onclick="vpOpen()">Visual programming</button>':''}${job.embedded&&job.sequenceCore&&Object.hasOwn(ebTargets,job.board)?'<button onclick="safe(hbStudio)">Hardware bench</button>':''}<button onclick="safe(cvStudio)">Controller profiles</button><button onclick="safe(mhStudio)">Machine health</button><button onclick="safe(mpStudio)">Multi-point calibration</button><button id="uwZip">Export handoff ZIP</button></div></div>
 <div class="uwIllustration">${machine(byID(job.id))}</div></div>
 <section id="jrHome" class="panel"></section>
 <div id="uxDesk" class="panel"></div>
 <div class="spread uwToolbar"><div class="row"><label>Workflow<select id="uwRoute">${uwRoutes.map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select></label>
 <label>Find a tool<input id="uwSearch" type="search" placeholder="Try ladder, CAM or chip"></label></div>
 <div class="row"><button id="uwFindings">Review findings</button><button id="uwClassic">All tools</button></div></div>
 <div id="uwTrials" hidden></div>
 <div class="uwGrid"><div class="panel"><h3 id="uwProgress"></h3><div id="uwMeter"></div><div id="uwStages"></div></div>
 <div class="panel"><div id="uwDetail"></div><div id="uwTools"></div>
 <div id="uwRecord"><div class="spread"><h3>Stage review</h3><small id="uwTime"></small></div>
 <label>Review note<textarea maxlength="500" rows="2" id="uwNote" placeholder="What did you check? What remains open?"></textarea></label>
 <div class="spread"><small>Recording a review keeps findings open.</small><button class="primary" id="uwMark">Record review</button></div></div>
 </div></div>
 <p>${uwScope} Save the project to keep your route and reviews. Apply changes inside each studio before returning.</p></div>`
}
function startWorkspace(){
 const el=k=>$('#uw'+k)
 let report
 try{report=uwReview(job)}catch(e){
  el('Home').innerHTML='<div class="panel"><h2>Project review unavailable</h2><p>'+esc(e.message)+'</p><button onclick="uwActive=false;tab=0;editor()">Return to job planner</button></div>'
  return
 }
 let w=report.w,findings=false
 const notes=new Map()
 const canLeave=()=>![...notes].some(([i,n])=>n!==(w.marks[i]?.note||''))||confirm('Leave without recording your edited review note?')
 function persist(next){
  job=validate({...job,workspace:next});w=job.workspace;markDirty()
 }
 function stage(i){
  uwArea=i;findings=false;el('Search').value=''
  if(w.area!==i){persist({...w,area:i});report=uwReview(job)}
  render()
 }
 function open(n){
  const area=report.areas.find(s=>s.tools.some(t=>t.tab===n))
  if(!area)return toast('Tool unavailable for this machine profile.')
  if(!canLeave())return
  if(!uwRoutes[w.route][1].includes(area.i)){
   if(!confirm('This tool is outside your current route. Switch to Full platform?'))return
   persist({...w,route:0,area:area.i})
  }else persist({...w,area:area.i})
  uwArea=area.i;tab=n;editor();scrollTo(0,0)
 }
 function buttons(box,items){
  box.replaceChildren()
  for(const {name,label,detail,action,current} of items){
   const b=document.createElement('button')
   b.type='button'
   b.className='uwItem'+(current?' uwCurrent':'')
   b.innerHTML='<span><b>'+esc(name)+'</b>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</span><em class="'+(['Review','Outdated','Hold','Changed'].includes(label)?'uwFlag':'')+'">'+esc(label)+'</em>'
   b.onclick=action;box.append(b)
  }
  if(!items.length)box.textContent='No matching items.'
 }
 function render(){
  const s=report.areas[uwArea],query=el('Search').value.trim().toLowerCase()
  el('Next').textContent='Next · '+report.next.name+' →'
  el('Route').value=w.route
  el('Progress').textContent=report.count+' / '+report.route.length+' stages reviewed'
  el('Meter').innerHTML='<span style="width:'+100*report.count/report.route.length+'%"></span>'
  el('Findings').textContent=findings?'Back to stage':'Review findings ('+report.issues+')'
  buttons(el('Stages'),report.route.map((a,i)=>({name:String(i+1).padStart(2,'0')+'  '+a.name,label:a.status,detail:a.issues.length?a.issues.length+' to review':a.tools.length+' tools',current:!query&&!findings&&s===a,action:()=>stage(a.i)})))
  el('Record').hidden=!!query||findings
  let items=[]
  if(query||findings){
   el('Detail').innerHTML=query?'<h2>Search all available tools</h2>':'<h2>Findings on this route</h2><p>Choose a finding to open its studio.</p>'
   for(const a of query?report.areas:report.route){
    if(findings)for(const r of a.issues)items.push({name:r.name,label:r.state,detail:r.detail,action:()=>open(r.tab)})
    else for(const t of a.tools){
     const aliases={12:'ladder logic',59:'ladder function blocks timers',34:'microcontroller',60:'pin mapping gpio',62:'serial usb monitoring',56:'compile',61:'flash backup recovery',57:'digital twin',8:'toolpath g-code'}
     if((a.name+' '+t.name+' '+(aliases[t.tab]||'')).toLowerCase().includes(query))items.push({name:t.name,label:t.state,detail:a.name,action:()=>open(t.tab)})
    }
   }
  }else{
   el('Detail').innerHTML='<h2>'+s.name+'</h2><p>'+s.hint+'</p>'+(s.changed.length?'<p class="uwNotice">Recheck this stage after changes in '+esc(s.changed.join(', '))+'.</p>':'')
   items=s.tools.map(t=>({name:t.name,label:t.state,detail:t.rows.find(x=>x.state===t.state)?.detail||'',action:()=>open(t.tab)}))
   el('Note').value=notes.get(s.i)??s.mark?.note??''
   el('Time').textContent=s.mark?new Date(s.mark.time).toLocaleString():'No review recorded'
  }
  buttons(el('Tools'),items)
 }
 el('Note').oninput=()=>notes.set(uwArea,el('Note').value)
 el('Search').oninput=()=>{findings=false;render()}
 el('Findings').onclick=()=>{findings=!findings;el('Search').value='';render()}
 el('Route').onchange=()=>{
  const route=+el('Route').value,area=uwRoutes[route][1].includes(uwArea)?uwArea:0
  persist({...w,route,area});report=uwReview(job);stage(area)
 }
 el('Mark').onclick=()=>safe(()=>{
  const note=el('Note').value.trim()
  if(!note)throw Error('Add a review note first.')
  const marks=w.marks.slice()
  marks[uwArea]={time:new Date().toISOString(),keys:report.areas[uwArea].keys,note}
  persist({...w,marks});notes.delete(uwArea);report=uwReview(job);render()
  toast('Review recorded. Save your project to keep it.')
 })
 el('Next').onclick=()=>open(report.next.tab)
 el('Classic').onclick=()=>{uwActive=false;guidedMode=false;tab=0;editor()}
 el('Run').onclick=()=>safe(()=>{
  const results=uwTrials(job),box=el('Trials')
  box.hidden=false
  box.innerHTML='<div class="spread"><b>Applied project checks · '+results.filter(t=>t[2]==='Expected').length+' / '+results.length+' expected outcomes</b><button>Close checks</button></div><div class="row"></div>'
  box.querySelector('button').onclick=()=>box.hidden=true
  for(const [n,name,state,detail] of results){
   const btn=document.createElement('button')
   btn.textContent=name+' · '+state+' · '+detail;btn.onclick=()=>open(n);box.lastElementChild.append(btn)
  }
 })
 el('Zip').onclick=()=>safe(()=>{
  const files=buildFiles(job)
  const review=JSON.parse(files['Review.json'])
  download(job.id+'-handoff.zip',engineeringZip(files),'application/zip')
  toast(review.omitted.length||review.unavailable.length?'Check Handoff.html for unavailable reports.':'Handoff prepared for review.')
 })
 function modeChange(mode){
  persist({...w,mode});report=uwReview(job);uxDesk(open,canLeave,modeChange);journeyStart(open,persist,modeChange,canLeave);render()
 }
 uxDesk(open,canLeave,modeChange)
 journeyStart(open,persist,modeChange,canLeave)
 render()
}
