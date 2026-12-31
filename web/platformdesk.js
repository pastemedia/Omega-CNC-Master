// The platform checks the applied project only. A simulation is never a release approval.
const uxScope='Offline planning only. Independent electrical, firmware and machine reviews remain required.'
function uxCompare(previous,current){
 const a=validate(previous),b=validate(current)
 const keys=[...new Set([...Object.keys(a),...Object.keys(b)])].sort()
 const rows=[]
 for(const key of keys){
  if(JSON.stringify(a[key])===JSON.stringify(b[key]))continue
  if(key==='ioMap'&&a.board===b.board&&a.axes===b.axes&&platforms[a.board]&&a.ioMap.length&&b.ioMap.length){
   const from=design(a),to=design(b)
   if(from.keys.join()===to.keys.join()){
    for(const k of from.keys)if(from.map[k]!==to.map[k])rows.push(['Board & wiring','ioMap · '+k,from.map[k]+' → '+to.map[k]])
    continue
   }
  }
  const i=uwFields.findIndex(fields=>fields.includes(key))
  rows.push([key==='workspace'?'Workspace':uwAreas[Math.max(0,i)][0],key,!(key in b)?'Removed':!(key in a)?'Added':'Changed'])
 }
 return rows
}
function uxWires(p){
 if(!p.boardStudio||!p.carrier||!p.components)throw Error('Apply a motherboard design to trace its connectors.')
 const d=checkedDesign(p)
 if(p.boardStudio.board!==p.board||p.boardStudio.axes!==p.axes)throw Error('Reconcile the controller and axis count in Board studio.')
 return bxContacts(d)
}
function uxSwap(p,signal,pin){
 uxWires(p)
 if(!p.ioMap.length)throw Error('Apply an explicit pin map in Board studio.')
 const map=bxSwap(p,signal,pin)
 const q=structuredClone({...p,ioMap:map})
 if(q.embedded)delete q.embedded.elf
 const result=validate(q),review=mbInspect(result)
 if(review.errors.length)throw Error(review.errors[0])
 uxWires(result)
 return result
}
function uxWireSVG(p,axis,signal){
 const rows=uxWires(p).filter(c=>c.axis===axis)
 if(rows.length!==5)throw Error('Select an available axis.')
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 288" role="img" aria-label="Signal connections for ${axis} axis">
 <rect width="680" height="288" fill="#123446" rx="12"/>
 <g font-family="sans-serif" font-size="15" fill="#d8f4f2"><text x="22" y="30">MCU pins</text><text x="245" y="30">J1 harness</text><text x="505" y="30">${axis} axis header</text>
 ${rows.map((c,i)=>{
  const y=62+i*43,colour=c.signal===signal?'#ffc862':'#6cd2c3'
  return '<g data-wire="'+c.signal+'" style="cursor:pointer"><rect x="12" y="'+(y-20)+'" width="656" height="39" rx="6" fill="'+(c.signal===signal?'#26566a':'#193f50')+'"/><path d="M125 '+y+'H235 M340 '+y+'H485" stroke="'+colour+'" stroke-width="3"/>'+
   [125,235,340,485].map(x=>'<circle cx="'+x+'" cy="'+y+'" r="5" fill="'+colour+'"/>').join('')+
   '<text x="24" y="'+(y+5)+'">'+esc(c.pin)+'</text><text x="255" y="'+(y+5)+'">J1.'+c.root+'</text><text fill="'+colour+'" x="504" y="'+(y+5)+'">'+c.ref+'.'+c.pad+' · '+c.role+'</text></g>'
 }).join('')}<text x="22" y="275" font-size="13">Control signals only · ENABLE and GND shared · Verify external interfaces</text></g></svg>`
}
function uxAudit(p){
 const rows=[]
 function check(area,tool,name,run){
  try{
   const [status,detail]=run()
   rows.push({area,tool,name,status,detail})
  }catch(e){rows.push({area,tool,name,status:'Review',detail:e.message})}
 }
 const missing=text=>['Pending',text]
 check(2,32,'Motherboard',()=>{
  if(!p.boardStudio)return missing('Apply a board and review the proposed wiring.')
  const review=mbInspect(p),wires=uxWires(p)
  if(review.errors.length)throw Error(review.errors[0])
  return [review.warnings.length?'Review':'Checked',wires.length+' contacts · '+review.warnings.length+' notes'+(review.warnings.length?' · '+review.warnings[0]:'')]
 })
 if(p.boardStudio?.filterBoard)check(2,32,'Limit board',()=>{
  const r=lbFilterReview(p)
  return r.issues.length?['Review',r.issues.join(' · ')]:['Simulated',r.rows.length+' channels · '+fmt(r.load)+' mA closed']
 })
 if(p.proCell)check(7,44,'Machine station',()=>{
  const r=pc11Run(p)
  return [r.ok?'Simulated':'Review',r.summary]
 })
 if(p.boardStudio?.fieldLoop)check(2,32,'Electrical study',()=>{
  const r=flReview(p,p.boardStudio.fieldLoop)
  return r.issues.length?['Review',r.issues.join(' · ')]:['Simulated','External optocoupler model · independent review required']
 })
 check(3,56,'Firmware build',()=>{
  if(!p.embedded||!p.sequenceCore)return missing('Apply a sequence and build profile.')
  const recipe=ebRecipe(p,p.embedded)
  if(!p.embedded.elf)return missing('Source '+recipe.key+' · compile or load a matching ELF.')
  const b=ebInspect(recipe,Uint8Array.from(atob(p.embedded.elf),x=>x.charCodeAt(0)))
  return [b.fit?'Checked':'Review',recipe.key+' · '+b.flash+' B flash · '+b.ram+' B RAM'+(b.fit?'':' · memory budget exceeded')]
 })
 check(4,59,'PLC ladder',()=>{
  if(!p.rungs.length)return missing('No project networks applied.')
  checkPLC(p)
  return ['Checked',p.rungs.length+' networks · structure only']
 })
 check(4,56,'Automation cycle',()=>{
  if(!p.cycleStudio)return missing('Create a virtual cycle or import a project sequence.')
  if(!p.sequenceCore||JSON.stringify(p.cycleStudio.program)!==JSON.stringify(p.sequenceCore))return ['Outdated','Cycle and firmware sequence differ. Reconcile before export.']
  const r=cyRun(p,p.cycleStudio)
  return r.issues.length?['Review',r.issues.join(' · ')]:['Simulated',r.checks.length+' virtual checks · '+r.frames.at(-1).time+' ms batch']
 })
 if(p.configVault)check(5,44,"Controller profiles",()=>cvState(p))
 if(p.hardwareBench)check(5,44,'Hardware bench',()=>{
  const r=hbReview(p,p.hardwareBench)
  return [r.stale?'Outdated':r.issues.length?'Review':'Checked',r.issues[0]||'Operator evidence only · independent review required']
 })
 check(6,53,'First motion',()=>{
  if(!p.firstMotion)return missing('Review axis settings and record measured travel.')
  if(p.firstMotion.key!==fmKey(p))return ['Outdated','Project settings changed. Repeat the observations.']
  const r=fmRun(p,p.firstMotion)
  return r.issues.length?['Review',r.issues.join(' · ')]:r.pending.length?missing(r.pending.length+' observations outstanding'):['Simulated',r.cases.length+' virtual homing cases']
 })
 check(6,57,'Digital twin',()=>{
  if(!p.twinLab)return missing('Apply a 3D commissioning scene to include its trace.')
  const cases=vtcChecks(p,p.twinLab),passed=cases.filter(t=>t[3]==='Expected').length
  return [passed===cases.length?'Simulated':'Review',passed+' / '+cases.length+' expected responses · '+p.twinLab.source]
 })
 if(p.healthHistory)check(7,30,"Machine health",()=>mhState(p))
 if(p.multiPoint)check(7,29,'Multi-point calibration',()=>mpState(p))
 check(7,53,'Commissioning',()=>{
  const phases=hubReview(p).phases
  const stale=phases.filter(x=>x.stale).length,open=phases.reduce((n,a)=>n+a.open,0)
  return [stale?'Outdated':open?'Pending':'Recorded',open+' open tasks · '+stale+' outdated notes']
 })
 return rows
}
function uxFiles(p,checks=uxAudit(p)){
 const files={'Integration.csv':csvTable([['Area','Check','State','Detail'],...checks.map(r=>[uwAreas[r.area][0],r.name,r.status,r.detail])]),
 'Configuration.json':JSON.stringify({machine:p.id,revision:p.revision,controller:p.controller,board:p.board,areas:Object.fromEntries(uwHashes(p).map((x,i)=>[uwAreas[i][0],x])),scope:uxScope},null,2)}
 const phases=hubReview(p).phases
 files['Commissioning.csv']=csvTable([['Phase','Item','State','Detail','Phase note','Note status'],...phases.flatMap(a=>a.tasks.map(t=>[a.name,t.name,t.state,t.detail,a.note,a.stale?'Outdated':a.note?'Recorded':'Pending']))])
 return files
}
function uxWiringFiles(p){
 const contacts=uxWires(p)
 return {'Contacts.csv':csvTable([['Signal','Pin','Harness','Terminal'],...contacts.map(c=>[c.signal,c.pin,'J1.'+c.root,c.ref+'.'+c.pad])]),
 ...Object.fromEntries(design(p).axes.map(a=>[a+'.svg',uxWireSVG(p,a,'')]))}
}
function uxDesk(open,canLeave,setMode){
 const el=k=>document.getElementById('ux'+k),root=el('Desk')
 const data=uxAudit(job)
 const table=rows=>'<table>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>').join('')+'</table>'
 const advanced=job.workspace?.mode==='Advanced'
 root.innerHTML=`<div class="spread"><div class="row" id="uxTabs"></div><label>Workspace mode<select id="uxMode"><option>Guided</option><option>Advanced</option></select></label></div><div id="uxPanel"></div>`
 el('Mode').value=advanced?'Advanced':'Guided'
 el('Mode').onchange=()=>setMode(el('Mode').value)
 const panel=el('Panel')
 const button=(name,fn,id)=>{
  const b=document.createElement('button');b.textContent=name;b.onclick=()=>safe(fn)
  if(id)b.id='ux'+id
  return b
 }
 const apply=next=>{job=validate(next);markDirty();editor();toast('Updated project. Save to retain changes.')}
 function launch(k){
  if((k===0&&mvBoards.includes(job.board)||[3,4].includes(k)&&platforms[job.board])&&!canLeave())return
  if(k===0&&mvBoards.includes(job.board))bxStudio(job,apply)
  else if(k===3&&platforms[job.board])cyStudio(job,apply)
  else if(k===4&&platforms[job.board])fmStudio(job)
  else open([32,56,59,56,53,57,53][k])
 }
 function overview(){
  const priority=['Outdated','Review','Pending']
  const action=priority.map(status=>data.find(c=>c.status===status)).find(Boolean)
  panel.innerHTML=`<div class="uxSummary"><div><h3>${advanced?'Integration checks':'Next review'}</h3><p>${esc(action?action.name+' · '+action.detail:'Open commissioning for an independent review.')}</p><small>${uxScope}</small></div><div class="row" id="uxActions"></div></div><div id="uxList"></div>`
  const labels=['Motherboard','Build manager','PLC studio','Automation','First motion','3D twin','Commissioning']
  const list=el('List')
  data.forEach(row=>{
   const index=['Motherboard','Firmware build','PLC ladder','Automation cycle','First motion','Digital twin','Commissioning'].indexOf(row.name)
   const b=button('',()=>row.name==='Controller profiles'?safe(cvStudio):row.name==='Machine health'?safe(mhStudio):row.name==='Multi-point calibration'?safe(mpStudio):row.name==='Hardware bench'?safe(hbStudio):row.name==='Machine station'?pc11Desk():launch(Math.max(index,0)))
   b.className='uxCheck';b.dataset.state=row.status
   b.innerHTML='<strong>'+esc(row.name)+'</strong><span>'+esc(row.status)+'</span>'+(advanced?'<small>'+esc(row.detail)+'</small>':'')
   b.title=row.detail;list.append(b)
  })
  if(advanced){
   labels.forEach((name,i)=>el('Actions').append(button(name,()=>launch(i))))
  }else{
   el('Actions').append(button(action?'Review '+action.name:'Commissioning',()=>action?list.children[data.indexOf(action)].click():launch(6),'Guide'))
  }
 }
 function wiring(){
  panel.innerHTML='<div class="uxSplit"><div><div class="row"><label>Channel<select id="uxAxis"></select></label><label>Signal<select id="uxSignal"></select></label></div><div id="uxDiagram"></div></div><div><h3>Signal assignment</h3><p id="uxPath"></p><label>Controller pin<select id="uxPin"></select></label><p id="uxDelta" role="status"></p><div class="row" id="uxButtons"></div><p>Signal carrier only. Recheck physical wiring and commissioning after any change.</p></div></div>'
  el('Buttons').append(button('Motherboard designer',()=>launch(0)))
  const p=job,contacts=uxWires(p),d=design(p)
  let candidate=null
  el('Buttons').prepend(button('Apply pin map',()=>{
   if(candidate&&canLeave()&&confirm('Apply this pin map and clear the compiled image? Verify the wiring before further review.'))apply(candidate)
  },'Apply'))
  el('Axis').replaceChildren(...d.axes.map(a=>new Option(a+' axis',a)))
  el('Signal').replaceChildren(...carrierSignals.map(a=>new Option(a,a)))
  function draw(){
   const axis=el('Axis').value,role=el('Signal').value
   const row=contacts.find(c=>c.axis===axis&&c.role===role)
   const fixed=role==='GND'||fixedAxisPins(p)
   el('Diagram').innerHTML=uxWireSVG(p,axis,row.signal)
   el('Diagram').querySelectorAll('[data-wire]').forEach(g=>g.onclick=()=>{
    el('Signal').value=contacts.find(c=>c.signal===g.dataset.wire).role;draw()
   })
   el('Path').textContent=row.pin+' → J1.'+row.root+' → '+row.ref+'.'+row.pad+' · '+row.signal
   el('Pin').replaceChildren(...(fixed?[row.pin]:d.pool).map(x=>new Option(x,x)))
   el('Pin').value=row.pin;el('Pin').disabled=!!fixed
   el('Pin').onchange=()=>{
    candidate=null;el('Apply').disabled=true
    el('Delta').textContent=fixed?'Fixed assignment.':'Select a new pin to preview changes.'
    if(fixed||el('Pin').value===row.pin)return
    try{
     candidate=uxSwap(p,row.signal,el('Pin').value)
     const next=design(candidate)
     el('Delta').textContent=d.keys.filter(k=>d.map[k]!==next.map[k]).map(k=>k+' · '+d.map[k]+' → '+next.map[k]).join(' / ')
     el('Apply').disabled=false
    }catch(e){el('Delta').textContent=e.message}
   }
   el('Pin').onchange()
  }
  el('Axis').onchange=el('Signal').onchange=draw;draw()
 }
 function twin(){
  panel.innerHTML='<div class="uxSplit"><div><canvas id="uxScene" width="850" height="460" aria-label="Simulated gantry"></canvas><input type="range" id="uxSeek" min="0" value="0" aria-label="Twin scan"></div><div><h3>Virtual commissioning</h3><label>Scenario<select id="uxFault"></select></label><p id="uxScenario"></p><div id="uxReadings"></div><div id="uxLaunch"></div><p>Preview only. Apply the scene in 3D commissioning to retain its settings.</p></div></div>'
  el('Launch').append(button('Open 3D commissioning',()=>open(57)))
  const v=job.twinLab||vtcDefault(job)
  el('Fault').replaceChildren(...vtcCases.map((name,i)=>new Option(name,i)))
  el('Fault').value=v.fault
  function simulate(){
   const r=vtcRun(job,{...v,fault:+el('Fault').value})
   el('Seek').max=r.frames.length-1;el('Seek').value=r.frames.length-1
   el('Scenario').textContent=(job.twinLab?'Applied scene':'Example scene')+' · '+r.source+' · '+(r.reason||'Cycle complete')+' '+r.issues.join(' ')
   el('Seek').oninput=()=>{
    const i=+el('Seek').value,f=r.frames[i]
    vtcDraw(el('Scene'),r,i,.63,.63,1)
    el('Readings').innerHTML=table([['Scan',(i+1)+' / '+r.frames.length],['XYZ · mm',f.xyz.map(fmt).join(' / ')],['Virtual drive',f.enabled?'Enabled':'Off'],['Stop',f.reason||'—']])
   }
   el('Seek').oninput()
  }
  function refresh(){
   try{simulate()}catch(e){
    el('Scene').getContext('2d').clearRect(0,0,850,460)
    el('Scenario').textContent=e.message+'. Review the travel and apply a shorter program if needed.'
    el('Readings').replaceChildren(button('Controller program',()=>open(31)))
    el('Seek').disabled=true;el('Seek').oninput=null
    return
   }
   el('Seek').disabled=false
  }
  el('Fault').onchange=refresh;refresh()
 }
 function versions(){
  const old=saved.find(x=>x.key===activeKey)?.p
  panel.innerHTML='<div class="uxSplit"><div><h3>Changes since last save</h3><div id="uxChanges"></div><div class="row" id="uxSave"></div></div><div><h3>Firmware history</h3><div id="uxBuilds"></div></div></div>'
  const rows=old?uxCompare(old,job):[]
  el('Changes').innerHTML=rows.length?table(rows):old?'No unsaved differences.':'Save this project to start its history.'
  el('Save').append(button('Save project version',()=>{if(canLeave())save(false)}))
  if(old)el('Save').append(button('Compare or restore',()=>{if(canLeave())revision('list')}))
  const builds=job.buildHistory||[]
  el('Builds').innerHTML=builds.length?table(builds.map(b=>[b.version,b.board,b.key,bldIssue(job,b)||'Current build'])):'No saved firmware versions.'
  el('Builds').append(button('Manage builds',()=>open(56)))
 }
 const sections=[overview,wiring,twin,versions]
 function select(i){
  Array.from(el('Tabs').children).forEach((b,n)=>b.setAttribute('aria-pressed',i===n))
  try{sections[i]()}catch(e){
   panel.replaceChildren(document.createTextNode(e.message+' '),button('Review machine setup',()=>open(3)))
   if(i===1&&platforms[job.board])panel.append(button('Board studio',()=>open(32)))
  }
 }
 ;['Dashboard','Wiring','Digital twin','Versions'].forEach((name,i)=>el('Tabs').append(button(name,()=>select(i),'Tab'+i)))
 select(0)
}
