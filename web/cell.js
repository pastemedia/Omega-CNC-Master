// One workpiece, one selected station per scan. All I/Q tags are virtual.
const cellParts=['Sensor','Actuator','Motor']
function cellDefault(id){
 const ops=station(id),names=['Load',...ops]
 if(names.length<4)names.push('Eject')
 return names.map((name,i)=>({name,work:500,travel:300,enable:'I'+(4+i),
  parts:cellParts.map((_,j)=>({x:110+i*220,y:[64,166,264][j],tag:j?'Q'+(2*i+j-1):'I'+i}))}))
}
function cleanCell(raw){
 const valid=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b
 if(!Array.isArray(raw)||!valid(raw.length,2,4))throw Error('Use two to four stations')
 return raw.map(s=>{
  if(!s||typeof s.name!=='string'||!s.name.trim()||s.name.length>20||!plcInputs.includes(s.enable)||
   ![s.work,s.travel].every(v=>valid(v,100,5000)&&v%100===0)||!Array.isArray(s.parts)||s.parts.length!==3)
   throw Error('Use a station name and 100–5000 ms in 100 ms steps')
  const parts=s.parts.map((p,j)=>{
   if(!p||!valid(p.x,60,820)||!valid(p.y,34,296)||!(j?plcCoils:plcInputs).includes(p.tag))
    throw Error('Check the component position and I/O type')
   return {x:p.x,y:p.y,tag:p.tag}
  })
  return {name:s.name.trim(),work:s.work,travel:s.travel,enable:s.enable,parts}
 })
}
function cellIssues(stages){
 const tags=new Map(),placed=[],issues=[]
 stages.forEach((s,i)=>{
  for(const tag of [s.enable,...s.parts.map(p=>p.tag)]){
   if(tags.has(tag))issues.push(tag+' assigned twice · stations '+tags.get(tag)+' and '+(i+1))
   tags.set(tag,i+1)
  }
  s.parts.forEach((p,j)=>{
   const label=(i+1)+' '+cellParts[j]
   for(const q of placed)if(Math.abs(p.x-q.x)<112&&Math.abs(p.y-q.y)<56)issues.push(label+' overlaps '+q.label)
   placed.push({...p,label})
  })
 })
 return issues
}
function cellLogic(stages){
 const rungs=[],widgets=[],issues=cellIssues(stages)
 if(issues.length)throw Error(issues[0])
 const add=(out,terms,preset=1)=>rungs.push({out,branches:[terms],preset,reset:''})
 stages.forEach(({name,parts,enable,work},i)=>{
  const [sensor,tool,motor]=parts.map(p=>p.tag),timer='T'+i
  add('A'+i,[enable,'!'+sensor])
  const gate=[enable,sensor,...stages.filter(s=>s.enable!==enable).map(s=>'!'+s.enable)]
  add(timer,gate,work+100)
  add(tool,[...gate,'!'+timer])
  add(motor,[...gate,timer])
  ;[enable,sensor,tool,motor,'A'+i].forEach((tag,k)=>widgets.push({tag,label:(i+1)+' '+name+' '+['Select',...cellParts,'Alarm'][k],wide:false}))
 })
 const result={rungs,widgets}
 checkPLC(result)
 return result
}
function cellRun(raw,missing=-1){
 const stages=cleanCell(raw),logic=cellLogic(stages),scan=newScan(),frames=[]
 function step(i,phase,progress){
  scanPLC(logic,scan)
  const active=plcTags.filter(k=>scan.bits[k])
  frames.push({ms:scan.tick*100,i,phase,progress,active})
 }
 for(const [i,s] of stages.entries()){
  const sensor=s.parts[0].tag
  scan.bits[s.enable]=true
  scan.bits[sensor]=i!==missing
  if(i===missing){
   step(i,'Stopped',0)
   return {frames,logic,fault:'A'+i+' · '+s.name+' · check stock and '+sensor+' before restarting'}
  }
  // The timer includes the current scan. Work occupies N full output
  // frames before the motor takes over on scan N+1.
  for(let t=0;t<s.work;t+=100)step(i,'Work',0)
  for(let t=100;t<=s.travel;t+=100)step(i,'Transfer',t/s.travel)
  scan.bits[s.enable]=scan.bits[sensor]=false
  step(i,'Released',1)
 }
 return {frames,logic,fault:null}
}
function cellBoard(p){
 if(!Object.hasOwn(chipProfiles,p.board))return ['Select a supported board in Electronics & firmware.']
 const notes=[]
 if(!p.expansion)notes.push('Motherboard layout pending')
 else{
  const a=auditRack(p,p.expansion),states=p.boardReview?.key===rackKey(p,a.rack)?p.boardReview.states:[]
  notes.push(...a.issues,...a.advice)
  if(!states.length||states.some(v=>['Pending','Issue'].includes(v)))notes.push('Review motherboard checklist')
 }
 const prep=prepAudit(p,p.preparation||blankPrep())
 notes.push('Chip reviews recorded · '+prep.done+' / 4',...prep.issues)
 if(!p.preparation?.plan)notes.push('Open Chip setup and choose Start plan.')
 if(prep.done<setupStages.length)notes.unshift('Next review · '+setupStages[prep.done])
 return [...new Set(notes)]
}
function cellReport(p,missing=-1){
 return {scope:'Offline simulation only. No hardware addresses or motion commands.',machine:p.id,board:p.board,
  review:cellBoard(p),stages:p.cell,missing,...cellRun(p.cell,missing)}
}
function cellView(){
 return `<div class="spread"><h2>Machine builder</h2><div class="row"><button id="ceReport">Trace JSON</button><button id="cePLC">Copy to PLC &amp; HMI</button><button class="primary" id="ceApply">Apply builder</button></div></div>
 <div class="cellGrid"><div class="panel"><div id="ceTabs" class="row"></div>
 <svg id="ceMap" viewBox="0 0 880 330" aria-label="Virtual station layout"></svg>
 <div class="row"><button id="cePlay" class="primary">Play</button><button id="ceStep">Step</button><button id="ceReset">Rewind</button><select id="ceFault" aria-label="Fault injection"></select></div>
 <input type="range" min="0" value="0" id="ceTime" aria-label="Scan position">
 <strong id="ceStatus" role="status"></strong><p>Drag each component to position it. The numbered order controls the route. Coordinates are diagram units. Transfer includes final discharge.</p></div>
 <div class="panel"><div class="spread"><h3>Station settings</h3><div class="row"><button id="ceAdd">+ Add</button><button id="ceRemove">Remove</button></div></div>
 <div id="ceEdit"></div><p>Apply before leaving, then save your project. PLC copy is a separate snapshot.</p></div></div>
 <div class="panel"><div class="spread"><h3>New board review · ${esc(job.board)}</h3><div class="row"><button onclick="tab=15;editor()">Motherboard</button><button onclick="tab=16;editor()">Chip setup</button></div></div>
 <p>${cellBoard(job).map(esc).join(' · ')}</p>Offline only. Verify power, isolation, reset and programmer compatibility independently. No physical I/O or flashing.</div>`
}
function startCell(){
 const el=k=>$('#ce'+k),map=el('Map'),slider=el('Time')
 let stages=cleanCell(job.cell||cellDefault(job.id)),index=0,run,drag,playing=false
 const current=()=>stages[index]
 function pause(){clearInterval(ticker);playing=false;el('Play').textContent='Play'}
 function draw(){
  const f=run?.frames[+slider.value-1],active=f?.active||[]
  const pos=p=>p.x+','+p.y
  const route=stages.map(s=>s.parts[1]).concat({x:871,y:165})
  let svg='<defs><pattern id="ceDots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="10" cy="10" r="1.3" fill="#36536c"/></pattern></defs><rect width="880" height="330" fill="url(#ceDots)"/><polyline points="'+route.map(p=>pos({x:p.x,y:p.y-26})).join(' ')+'" fill="none" stroke="#6994ac" stroke-width="9" stroke-dasharray="12 6"/>'
  stages.forEach((s,i)=>{
   svg+='<polyline points="'+s.parts.map(pos).join(' ')+'" stroke="#51728b" stroke-width="2" fill="none"/>'
   s.parts.forEach((p,j)=>{
    const on=active.includes(p.tag),alarm=f?.phase==='Stopped'&&i===f.i&&!j
    svg+=`<g data-part="${i*3+j}" transform="translate(${pos(p)})"><rect x="-55" y="-27" width="110" height="54" rx="9" fill="${alarm?'#a83131':on?'#087b70':'#203e58'}" stroke="${i===index?'#66e2cd':'#65859c'}" stroke-width="2"/><text text-anchor="middle" fill="white" y="-4">${i+1} · ${cellParts[j]}</text><text text-anchor="middle" fill="#bdf4ef" y="17">${p.tag} · ${on?'ON':'OFF'}</text></g>`
   })
  })
  if(f){
   const a=route[f.i],b=route[f.i+1],t=f.progress
   svg+='<circle pointer-events="none" r="7" stroke="#172a40" stroke-width="2" fill="#ffd25f" cx="'+(a.x+(b.x-a.x)*t)+'" cy="'+(a.y+(b.y-a.y)*t-26)+'"/>'
  }
  map.innerHTML=svg
  el('Status').textContent=!run?cellIssues(stages).join(' · '):!f?'Ready · '+stages.length+' stations · 100 ms scans':
   f.ms+' ms · '+(f.i+1)+' '+stages[f.i].name+' · '+(f.phase==='Stopped'?'Stopped · '+run.fault:f.phase)+' · '+(active.join('  ')||'All outputs off')
 }
 function refresh(){
  pause()
  run=cellIssues(stages).length?null:cellRun(stages,+el('Fault').value)
  slider.max=run?.frames.length||0;slider.value=0
  for(const k of ['Play','Step','PLC','Report','Apply','Time'])el(k).disabled=!run
  draw()
 }
 function options(arr,value){return arr.map(v=>'<option '+(v===value?'selected':'')+'>'+v+'</option>').join('')}
 function edit(){
  const s=current()
  el('Tabs').innerHTML=stages.map((v,i)=>'<button class="'+(index===i?'primary':'')+'">'+(i+1)+' · '+esc(v.name)+'</button>').join('')
  Array.from(el('Tabs').children).forEach((b,i)=>b.onclick=()=>{index=i;edit();draw()})
  el('Add').disabled=stages.length===4;el('Remove').disabled=stages.length===2
  const num=(v,a,b,d)=>`<input type="number" min="${a}" max="${b}" step="${d}" value="${v}">`
  el('Edit').innerHTML=`<div class="row"><label>Name<input maxlength="20" value="${esc(s.name)}"></label><label>Select<select>${options(plcInputs,s.enable)}</select></label></div>
  <div class="row"><label>Work ms${num(s.work,100,5000,100)}</label><label>Transfer ms${num(s.travel,100,5000,100)}</label></div>
  <table><thead><tr><th>Device</th><th>Tag</th><th>X</th><th>Y</th></tr></thead><tbody>${s.parts.map((p,j)=>`<tr><td>${cellParts[j]}</td><td><select>${options(j?plcCoils:plcInputs,p.tag)}</select></td><td>${num(p.x,60,820,1)}</td><td>${num(p.y,34,296,1)}</td></tr>`).join('')}</tbody></table>
  <div class="row"><button id="ceEarlier" ${index?'':'disabled'}>← Earlier</button><button id="ceLater" ${index===stages.length-1?'disabled':''}>Later →</button></div>`
  const fields=el('Edit').querySelectorAll('input,select')
  fields.forEach(field=>field.onchange=()=>safe(()=>{
   const vals=Array.from(fields,f=>f.value)
   const next={name:vals[0],enable:vals[1],work:+vals[2],travel:+vals[3],parts:s.parts.map((_,j)=>({tag:vals[4+3*j],x:+vals[5+3*j],y:+vals[6+3*j]}))}
   try{stages=cleanCell(stages.map((v,i)=>i===index?next:v))}finally{edit();refresh()}
  }))
  for(const [key,d] of [['Earlier',-1],['Later',1]])el(key).onclick=()=>{stages.splice(index,1);index+=d;stages.splice(index,0,s);reset()}
 }
 function reset(){
  el('Fault').innerHTML='<option value="-1">Normal cycle</option>'+stages.map((s,i)=>'<option value="'+i+'">Missing stock · '+(i+1)+'</option>').join('')
  edit();refresh()
 }
 el('Remove').onclick=()=>{stages.splice(index,1);index=0;reset()}
 el('Add').onclick=()=>{
  const used=stages.flatMap(s=>[s.enable,...s.parts.map(p=>p.tag)])
  const [sensor,enable]=plcInputs.filter(t=>!used.includes(t)),outputs=plcCoils.filter(t=>!used.includes(t))
  const x=[110,330,550,770].find(x=>stages.every(s=>Math.abs(s.parts[1].x-x)>=112))||440
  index=stages.length
  stages.push({name:'Process',work:500,travel:300,enable,parts:cellParts.map((_,j)=>({x,y:64+100*j,tag:j?outputs[j-1]:sensor}))})
  reset()
 }
 function step(){
  if(+slider.value>=run.frames.length)slider.value=0
  slider.value=+slider.value+1;draw()
  if(+slider.value===run.frames.length)pause()
 }
 el('Play').onclick=()=>{if(playing)return pause();playing=true;el('Play').textContent='Pause';ticker=setInterval(step,100)}
 el('Step').onclick=()=>{pause();step()}
 slider.oninput=()=>{pause();draw()}
 el('Reset').onclick=refresh;el('Fault').onchange=refresh
 const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(map.getScreenCTM().inverse())
 map.onpointerdown=e=>{
  const g=e.target.closest('[data-part]')
  if(!g||e.button!==0)return
  const n=+g.dataset.part,q=point(e)
  index=Math.floor(n/3)
  const p=current().parts[n%3]
  drag={p,dx:q.x-p.x,dy:q.y-p.y};map.setPointerCapture(e.pointerId);pause();edit();draw()
 }
 map.onpointermove=e=>{
  if(!drag)return
  const q=point(e)
  drag.p.x=Math.max(60,Math.min(820,Math.round(q.x-drag.dx)))
  drag.p.y=Math.max(34,Math.min(296,Math.round(q.y-drag.dy)))
  edit();refresh()
 }
 map.onlostpointercapture=map.onpointercancel=map.onpointerup=()=>{drag=null}
 el('Report').onclick=()=>safe(()=>download('Station-trace.json',JSON.stringify(cellReport({...job,cell:stages},+el('Fault').value),null,2),'application/json'))
 function apply(copy){
  if(copy&&(job.rungs.length||job.widgets.length)&&!confirm('Replace virtual PLC networks and HMI tiles with this station logic?'))return
  job=validate({...job,cell:stages,...(copy?run.logic:{})});markDirty()
  if(copy)tab=12
  editor();toast('Builder applied. Save the project.')
 }
 el('Apply').onclick=()=>safe(()=>apply(false))
 el('PLC').onclick=()=>safe(()=>apply(true))
 reset()
}
