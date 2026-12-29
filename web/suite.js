// Prepare missing study records on an isolated project copy. Never infer bench evidence.
function suiteChoices(volts,width){
 if(![volts,width].every(n=>Number.isFinite(n)&&n>0)||volts>60||width>10000)throw Error('Enter a motor supply up to 60 V and a STEP high time up to 10000 µs.')
 return Object.entries(driverParts).filter(([,d])=>d).map(([name,d])=>{
  const issues=[]
  if(volts<d.low||volts>d.high)issues.push('Supply outside '+d.low+'–'+d.high+' V')
  if(width<d.min)issues.push('STEP below '+d.min+' µs')
  return {name,issues,range:d.low+'–'+d.high+' V · ≥ '+d.min+' µs'}
 })
}
function suiteDraft(project,options){
 const base=validate(structuredClone(project))
 if(!platforms[base.board]||base.finish)throw Error('Use the OEM or finishing setup for this project.')
 const added=[],kept=[]
 const {part,volts,width,hardware,firmware,twin}=options
 if(!hardware&&!firmware&&!twin)throw Error('Select at least one study group.')
 let p=base
 function add(k,title,make){
  if(p[k]!=null){kept.push(title);return}
  p[k]=make()
  added.push(title)
 }
 if(hardware){
  add('layoutPlan','Machine layout',()=>initialLayout(p))
  add('components','Drive and sensor settings',()=>{
   const c=componentDefaults(p)
   if(part==='External pulse drive'){
    for(const row of c.rows)row.part=part
   }else{
    if(p.driverType!==driveTypes[0])throw Error('Use external pulse drive for this interface.')
    const choice=suiteChoices(volts,width).find(x=>x.name===part)
    if(!choice||choice.issues.length)throw Error(choice?.issues.join(' · ')||'Select a drive.')
    for(const row of c.rows)row.part=part
    c.supply=volts;c.width=width
   }
   return c
  })
  if(p.components.rows.length!==p.axes)throw Error('Reconcile the applied drive rows with the axis count first.')
  add('boardStudio','Board study',()=>mbDefaults(p))
  if(!p.ioMap.length){
   const pins=mbAllocate(p)
   p.ioMap=pins
   added.push('Pin assignments')
  }
  add('carrier','Carrier layout',()=>mbArrange({...p,carrier:defaultCarrier(p)}))
  const audit=mbInspect(p)
  if(audit.errors.length)throw Error(audit.errors[0])
 }
 if(firmware){
  add('fwScript','Diagnostic script',()=>fwExample(p))
  add('sequenceCore','Virtual firmware sequence',()=>scExample(p))
 }
 // Derive dependent keys only after normalisation and pin allocation.
 p=validate(p)
 if(hardware){
  add('fresh','Fresh chip worksheet',()=>freshDefault(p))
  add('cabinet','Cabinet draft',()=>cabDefault(p))
 }
 if(twin){
  add('digitalTwin','Digital twin',()=>p.cabinet?cabTwin(p,p.cabinet):dtDefault(p))
  dtModel(p,p.digitalTwin)
 }
 const result=validate(p)
 const rows=buildReview(result)
 const stale=rows.filter(t=>t.state==='Outdated')
 return {project:result,added,kept,stale,rows}
}
function suiteGroup(tab){
 if([3,0,14,17,18,19].includes(tab))return 'Machine'
 if([32,37,38,15,16,2].includes(tab))return 'Electronics'
 if([28,39,34,35,31,12,26].includes(tab))return 'Programming'
 return 'Verification'
}
function suiteFindings(p,rows){
 const findings=[]
 function add(tab,message){
  if(!findings.some(a=>a.tab===tab&&a.message===message))findings.push({tab,message})
 }
 if(p.controllerLink)inspect(40,()=>linkReview(p,p.controllerLink).issues)
 for(const row of rows.filter(r=>r.state==='Outdated'))add(row.tab,row.detail)
 function inspect(tab,fn){
  try{for(const msg of fn())add(tab,msg)}catch(e){add(tab,e.message)}
 }
 if(platforms[p.board]){
  if(p.boardStudio)inspect(32,()=>{const a=mbInspect(p);return [...a.errors,...a.warnings]})
  if(p.components)inspect(32,()=>componentReview(p,p.components).issues)
  if(p.fresh)inspect(38,()=>freshReview(p,p.fresh).issues)
  if(p.cabinet)inspect(37,()=>cabReview(p,p.cabinet).issues)
  if(p.preparation)inspect(16,()=>prepAudit(p,p.preparation).issues)
  if(p.digitalTwin)inspect(36,()=>dtModel(p,p.digitalTwin).issues)
  if(p.embedded&&p.embedded.board!==p.board&&ebTargets[p.board])add(35,'Rebuild for '+p.board+'.')
 }
 for(const row of rows)if(['External','Review'].includes(row.state)&&!findings.some(a=>a.tab===row.tab))add(row.tab,row.detail)
 return findings
}
function suiteTrial(p,index=0,event=0){
 if(!platforms[p.board]||p.finish)throw Error('Use the station or finishing simulation.')
 if(p.digitalTwin&&p.digitalTwin.key!==dtKey(p))throw Error('Reload the outdated twin before running this trial.')
 const v=p.cabinet?cabTwin(p,p.cabinet):p.digitalTwin?dtClean(p.digitalTwin):dtDefault(p)
 v.mode='Axis test'
 const m=dtModel(p,v),run=dtRun(m,index,event,0)
 return {run,issues:m.issues,source:p.cabinet?'Cabinet links':p.digitalTwin?'Twin links':'Example links',axis:m.d.axes[index]}
}
function suiteExport(p,rows){
 const findings=suiteFindings(p,rows)
 const out={'Tasks.csv':csvTable([['Area','Step','State','Detail','Action'],...rows.map(t=>[suiteGroup(t.tab),t.name,t.state,t.detail,t.hint])]),
  'Diagnostics.csv':csvTable([['Tool','Finding','Action'],...findings.map(a=>{
   const r=rows.find(t=>t.tab===a.tab)
   return [r?.name||'Review',a.message,r?.hint||'']
  })])}
 if(p.components?.supply&&p.components.width&&p.components.supply<=60)
  out['Drives.csv']=csvTable([['Drive','Nominal range','Finding'],...suiteChoices(p.components.supply,p.components.width).map(c=>[c.name,c.range,c.issues.join(' · ')||'Within two entered limits'])])
 if(platforms[p.board]&&!p.finish){
  const tests=[]
  for(let i=0;i<p.axes;i++)for(const fault of [0,1,4,5,7]){
   try{
    const {run,axis,source}=suiteTrial(p,i,fault)
    tests.push([axis,source,dtFaults[fault],run.reason||'Completed',fmt(run.peak),run.cause])
   }catch(e){tests.push(['XYZAB'[i],'Unavailable',dtFaults[fault],e.message,'',''])}
  }
  out['Virtual-trials.csv']=csvTable([['Axis','Link model','Event','Result','Peak error','Review'],...tests])
 }
 return out
}
function suiteWizard(){
 const base=job,external=base.driverType!==driveTypes[0]
 const variants=Object.keys(driverParts).filter(x=>!external||!driverParts[x])
 show('Connected setup',`<div id="suWizard">
 <div class="suSteps"><b>1 · Studies</b><b>2 · Drive</b><b>3 · Review</b></div>
 <div class="suPage"><h3>${esc(base.machineModel||base.name)}</h3>
 <p>${esc(base.board)} · ${base.axes} axes · ${esc(base.limitType)}</p>
 <p>Choose missing studies to create. Existing records stay in the project.</p>
 <label class="row"><input type="checkbox" id="suHW" checked>Hardware · layout, drivers, board, chip and cabinet</label>
 <label class="row"><input type="checkbox" id="suFW" checked>Firmware · sample diagnostic and station sequences</label>
 <label class="row"><input type="checkbox" id="suDT" checked>Simulation · digital twin using the current links</label>
 <p>These are offline examples. Measurements, commissioning records and hardware approvals stay blank.</p></div>
 <div class="suPage"><div id="suDrive"><label>Driver study<select id="suPart">${variants.map(x=>'<option>'+x+'</option>').join('')}</select></label>
 <div id="suRatings"><div class="fields"><label>Motor supply · V<input type="number" step="any" id="suV" value="24"></label><label>STEP high · µs<input type="number" step="any" id="suW" value="5"></label></div>
 <p>Example values. Replace both with your equipment ratings.</p></div></div><div id="suCompare"></div></div>
 <div class="suPage" id="suSummary"></div>
 <p class="bad" role="alert" id="suError"></p><div class="spread"><button id="suBack">Back</button><button id="suNext" class="primary">Continue</button></div></div>`)
 let page=0,draft
 const options=()=>({hardware:$('#suHW').checked,firmware:$('#suFW').checked,twin:$('#suDT').checked,part:$('#suPart').value,volts:$('#suV').valueAsNumber,width:$('#suW').valueAsNumber})
 function paint(){
  const opt=options()
  const next=$('#suNext'),err=$('#suError')
  next.textContent=['Continue','Preview changes','Create studies'][page]
  next.disabled=false;err.textContent=''
  $('#suBack').disabled=!page
  modal.querySelectorAll('.suPage').forEach((a,i)=>a.style.display=i===page?'block':'none')
  modal.querySelectorAll('.suSteps b').forEach((a,i)=>a.className=i===page?'suActive':'')
  try{
   if(!opt.hardware&&!opt.firmware&&!opt.twin)throw Error('Choose at least one group.')
   if(page===1){
    const reuse=!!base.components||!opt.hardware
    $('#suDrive').style.display=reuse?'none':'block'
    $('#suRatings').style.display=driverParts[opt.part]?'block':'none'
    const out=$('#suCompare')
    out.textContent=''
    if(reuse)out.textContent=opt.hardware?'Keeping your applied component profile. Review the individual channels in Board studio.':'Hardware records will stay unchanged.'
    else if(!driverParts[opt.part])out.textContent='External drive ratings stay blank. Enter manufacturer limits in Board studio.'
    else{
     const choices=suiteChoices(opt.volts,opt.width)
     out.innerHTML=choices.map(x=>'<div class="suChoice"><b>'+x.name+'</b> · '+x.range+'<p>'+esc(x.issues.join(' · ')||'Within both nominal limits')+'</p></div>').join('')+'<p>Check current, heat, carrier ratings and logic levels independently.</p>'
     if(choices.find(x=>x.name===opt.part).issues.length)throw Error('Choose a compatible study or review the entered ratings.')
    }
   }
   if(page===2){
    draft=suiteDraft(base,opt)
    const list=arr=>arr.length?arr.map(esc).join(' · '):'None'
    $('#suSummary').innerHTML='<h3>'+draft.added.length+' new records</h3><p>'+list(draft.added)+'</p><h3>Keeping</h3><p>'+list(draft.kept)+'</p><h3>Repeat after changes</h3><p>'+list(draft.stale.map(a=>a.name))+'</p><p>Review the draft findings on the dashboard. Save the project to retain the records.</p>'
    next.disabled=!draft.added.length
   }
  }catch(e){err.textContent=e.message;next.disabled=true}
 }
 $('#suWizard').oninput=paint
 $('#suBack').onclick=()=>{page--;paint()}
 $('#suNext').onclick=()=>{
  if(page<2){page++;paint();return}
  job=draft.project;modal.close();markDirty();editor();scrollTo(0,0)
 }
 paint()
}
function suiteSimulator(){
 const p=job
 if(p.finish){
  const rows=finishChecks(p)
  show('Finishing PLC review','<label>Virtual case<select id="suCase">'+rows.map((r,i)=>'<option value="'+i+'">'+esc(r[0])+'</option>').join('')+'</select></label><div id="suResult"></div>')
  const update=()=>{
   const [label,ready,alarm,result]=rows[$('#suCase').selectedIndex]
   $('#suResult').innerHTML='<h3>'+esc(label)+'</h3><p>Ready output · '+ready+'</p><p>Alarm · '+alarm+'</p><strong>'+result+' with expected response</strong>'
  }
  $('#suCase').onchange=update;update();return
 }
 if(!platforms[p.board]){buildGo(12);return}
 show('Virtual axis trial',`<div id="suSim"><div class="fields"><label>Axis<select id="suAxis">${[...'XYZAB'.slice(0,p.axes)].map(a=>'<option>'+a+'</option>').join('')}</select></label><label>Event at start<select id="suFault">${dtFaults.slice(0,8).map(a=>'<option>'+a+'</option>').join('')}</select></label></div>
 <p>Out-and-back test using saved cabinet assignments when available. Runs independently of the controller program. No project changes.</p>
 <div id="suResult" role="status"></div><div id="suPlot"></div><label id="suSeek">Scan<input type="range" id="suCursor" min="0"></label><p id="suScan"></p>
 <button id="suLab">Open digital twin</button></div>`)
 const cursor=$('#suCursor')
 function runTest(){
  const i=$('#suAxis').selectedIndex,out=$('#suResult')
  $('#suPlot').textContent=$('#suScan').textContent=''
  cursor.disabled=true
  try{
   const {run,source,issues}=suiteTrial(p,i,$('#suFault').selectedIndex)
   cursor.max=run.frames.length-1;cursor.value=cursor.max;cursor.disabled=false
   out.innerHTML='<h3>'+esc(run.reason||'Stroke completed')+'</h3><p>'+esc([source,...issues,run.cause].filter(Boolean).join(' · '))+'</p>'
   cursor.oninput=()=>{
    const n=+cursor.value,f=run.frames[n],c=f.channels[i]
    $('#suPlot').innerHTML=dtPlot(run,n,i)
    $('#suScan').textContent=f.ms+' ms · Command '+fmt(c.command)+' · Actual '+fmt(c.actual)+' · Encoder '+fmt(c.measured)+' '+c.unit+' · Drive '+(f.enabled?'enabled':'disabled')
   }
   cursor.oninput()
  }catch(e){out.textContent=e.message}
 }
 $('#suAxis').onchange=$('#suFault').onchange=runTest
 $('#suLab').onclick=()=>{modal.close();buildGo(36)}
 runTest()
}
function suiteIndex(p,review,files){
 const {scope,rows,unavailable,omitted,findings}=review
 const items=values=>values.length?'<ul>'+values.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>':'<p>None</p>'
 const folders=new Map()
 for(const name of Object.keys(files).sort()){
  const group=name.includes('/')?name.split('/')[0]:'Project'
  if(!folders.has(group))folders.set(group,[])
  folders.get(group).push(name)
 }
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Engineering handoff</title>
 <style>body{font:15px/1.5 system-ui;color:#183349;max-width:980px;padding:24px;margin:auto;overflow-wrap:anywhere}header{background:#123449;color:white;padding:24px;border-radius:12px}h1{margin:4px 0}h2{margin:26px 0 8px}a{color:#046d65}nav{display:flex;gap:15px;flex-wrap:wrap;padding:18px 0}table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}td,th{border-bottom:1px solid #dee8ee;padding:8px;vertical-align:top}th{background:#edf5f7}section{columns:2 300px}article,tr{break-inside:avoid}article{margin-bottom:20px}article a{display:block}blockquote{white-space:pre-wrap;margin:12px 0;padding:12px;border-left:4px solid #188474} @media print{header{background:white;color:black;padding:0}nav{display:none}}</style>
 <header>OMEGA CNC STUDIO · OFFLINE REVIEW<h1>${esc(p.machineModel||p.name)}</h1>${esc(p.id+' · '+p.board)}<p>${esc(scope)}</p></header>
 <nav><a href="#tasks">Build plan</a><a href="#issues">Diagnostics (${findings.length})</a><a href="#files">File index</a><a href="Machine.ocnc">Machine.ocnc</a></nav>
 <p>Extract the entire archive. Open Machine.ocnc in Omega and choose Guided build. Example virtual tests are independent of physical hardware.</p>
 <h2>Operator notes</h2><blockquote>${esc(p.buildPlan?.notes||'None')}</blockquote>
 <h2>Unavailable reports</h2>${items([...omitted,...unavailable])}
 <h2>Integration checks</h2>${items((review.integration||[]).map(t=>t.name+' · '+t.status+' — '+t.detail))}
 <h2 id="tasks">Build plan</h2><table><tr><th>Step</th><th>State</th><th>Review</th></tr>${rows.map(t=>'<tr><td>'+esc(t.name)+'</td><td>'+esc(t.state)+'</td><td>'+esc(t.detail)+'</td></tr>').join('')}</table>
 <h2 id="issues">Diagnostics</h2>${items(findings.map(a=>(rows.find(t=>t.tab===a.tab)?.name||'Review')+' · '+a.message))}
 <h2 id="files">File index</h2><section>${Array.from(folders,([group,names])=>'<article><strong>'+esc(group)+'</strong>'+names.map(n=>'<a href="'+n.split('/').map(encodeURIComponent).join('/')+'">'+esc(n.slice(n.indexOf('/')+1))+'</a>').join('')+'</article>').join('')}</section></html>`
}
