// One step request per 100 ms virtual PLC scan. Nothing is sent to a device.
const mlKinds=['Motor','Actuator','Coordinated move']
const mlModes=['Ignore','ON','OFF']
const mlFaults=['Normal','Guard opened','Stop requested','Stock signal lost','Mark signal lost','Conflicting requests']
function mlDefaults(p){
 const axes=Array.from({length:p.axes},(_,i)=>{
  const row=(p.grblSetup||p.linuxSetup)?.rows[i]
  const travel=[p.travelX,p.travelY,p.travelZ][i]||100
  return {travel,rate:i<3?Math.min(row?.rate||600,p.maxFeed||600):360,ramp:row?.accel||50}
 })
 const steps=['Feed','Register','Position','Return'].map((name,i)=>({
  name,kind:mlKinds[Math.min(i,2)],out:plcCoils[i],ms:500,join:'AND',
  contacts:[1,i===0?0:1],inputs:[true,i!==0],
  target:axes.map(({travel},j)=>i===2&&j<2?Math.min(20,fmt(travel/2)):0)
 }))
 return {axes,steps}
}
function mlClean(raw){
 if(!Array.isArray(raw?.axes)||raw.axes.length<2||raw.axes.length>5||
  !Array.isArray(raw.steps)||!raw.steps.length||raw.steps.length>4)throw Error('Use 2–5 axes and 1–4 stages')
 const valid=n=>Number.isFinite(n)&&n>=0&&n<=1e6
 const axes=raw.axes.map(a=>{
  if(!a||![a.travel,a.rate,a.ramp].every(v=>valid(v)&&v>=.001))throw Error('Set positive travel, rate and acceleration for every axis')
  return {travel:a.travel,rate:a.rate,ramp:a.ramp}
 })
 const steps=raw.steps.map(s=>{
  if(!s||typeof s.name!=='string'||!s.name.trim()||s.name.length>24||/[\x00-\x1f]/.test(s.name)||!mlKinds.includes(s.kind)||
   !plcCoils.includes(s.out)||!['AND','OR'].includes(s.join)||!Number.isInteger(s.ms)||s.ms<100||s.ms>10000||s.ms%100||
   !Array.isArray(s.contacts)||s.contacts.length!==2||s.contacts.some(v=>![0,1,2].includes(v))||
   !Array.isArray(s.inputs)||s.inputs.length!==2||s.inputs.some(v=>typeof v!=='boolean')||
   !Array.isArray(s.target)||s.target.length!==axes.length||!s.target.every(valid))
   throw Error('Check stage name, contacts, targets and time (100–10000 ms in 100 ms steps)')
  return {name:s.name.trim(),kind:s.kind,out:s.out,ms:s.ms,join:s.join,contacts:s.contacts.slice(),inputs:s.inputs.slice(),target:s.target.slice()}
 })
 if(new Set(steps.map(s=>s.out)).size!==steps.length)throw Error('Choose a separate output for each stage')
 return {axes,steps}
}
function mlLogic(program){
 const rungs=[],widgets=[]
 const add=(out,branches)=>rungs.push({out,branches,preset:1,reset:''})
 const tile=(tag,label)=>widgets.push({tag,label,wide:false})
 add('A0',[['!I6']]);add('A1',[['I7']])
 ;['Stock present','Mark detected','Guard closed','Stop request'].forEach((name,i)=>tile('I'+(i+4),name))
 program.steps.forEach((s,i)=>{
  const select='I'+i
  add('M'+i,[[select,...plcInputs.slice(0,4).filter(t=>t!==select).map(t=>'!'+t),'!A0','!A1']])
  const terms=s.contacts.map((v,j)=>v?(v===2?'!':'')+'I'+(4+j):'').filter(Boolean)
  const gate='M'+i
  add(s.out,s.join==='OR'&&terms.length===2?terms.map(t=>[gate,t]):[[gate,...terms]])
  tile(select,'Request '+s.name);tile(s.out,s.name)
 })
 const logic={rungs,widgets}
 checkPLC(logic)
 return logic
}
function mlPlan(p,raw){
 const program=mlClean(raw),logic=mlLogic(program)
 if(program.axes.length!==p.axes)throw Error('Axis count changed. Load the machine example to rebuild the sequence.')
 const sheet=p[axisMode(p)]
 program.axes.forEach((a,i)=>{
  const row=sheet?.rows[i],limit=[p.travelX,p.travelY,p.travelZ][i]
  if((limit&&a.travel>limit)||(i<3&&p.maxFeed&&a.rate>p.maxFeed)||row&&(a.rate>row.rate||a.ramp>row.accel||a.travel>row.travel))
   throw Error('XYZAB'[i]+' exceeds the equipment or axis worksheet limits')
 })
 let position=program.axes.map(()=>0),total=0
 const stages=program.steps.map((s,i)=>{
  const from=position.slice()
  const move=s.kind===mlKinds[2]?jointMove(p,program.axes.map((a,j)=>({...a,from:from[j],to:s.target[j]}))):null
  if(move)position=s.target.slice()
  const scans=move?Math.max(1,Math.ceil(move.duration*10-1e-10)):s.ms/100
  total+=scans+1
  if(total>3000)throw Error('Keep this exercise within 3000 scans')
  return {from,move,scans}
 })
 return {program,logic,stages,total}
}
function mlRun(plan,scenario=0,stage=0){
 const {program,logic,stages}=plan,state=newScan(),frames=[]
 if(!Number.isInteger(stage)||!stages[stage]||!Number.isInteger(scenario)||!mlFaults[scenario])throw Error('Select a valid fault and stage')
 let positions=program.axes.map(()=>0)
 for(const [i,s] of program.steps.entries()){
  const {move,scans}=stages[i]
  for(let n=0;n<=scans;n++){
   const release=n===scans
   const fault=i===stage&&n>=Math.floor(scans/2)&&!release?scenario:0
   const b=state.bits
   for(const k of plcInputs)b[k]=false
   b.I6=fault!==1;b.I7=fault===2
   b.I4=s.inputs[0]&&fault!==3;b.I5=s.inputs[1]&&fault!==4
   if(!release)b['I'+i]=true
   if(fault===5)b['I'+((i+1)%4)]=true
   scanPLC(logic,state)
   const on=plcCoils.filter(k=>b[k])
   const blocked=!release&&!b[s.out]
   const reason=!blocked?'':b.A0?'Guard open':b.A1?'Stop requested':fault===5?'Multiple requests':'Sensor condition false'
   if(!blocked&&!release&&move){
    const f=Math.min(1,(n+1)/scans)
    positions=move.at(f).map((a,j)=>f===1?s.target[j]:a.position)
   }
   frames.push({ms:state.tick*100,stage:i,phase:blocked?'Blocked':release?'Release':s.kind,
    inputs:plcInputs.filter(k=>b[k]),outputs:on,alarms:['A0','A1'].filter(k=>b[k]),reason,positions:positions.slice()})
   if(blocked)return {frames,reason,complete:false}
  }
 }
 return {frames,reason:'',complete:true}
}
function mlChecks(plan){
 const checks=[]
 function test(name,run,expected){
  const last=run.frames.at(-1)
  const pass=expected==='Complete'?run.complete&&!last.outputs.length:!run.complete&&last.reason===expected&&!last.outputs.length
  checks.push({name,expected,observed:run.complete?'Complete':run.reason,ms:last.ms,pass})
 }
 const normal=mlRun(plan)
 test('Program',normal,'Complete')
 for(const [i,s] of plan.program.steps.entries()){
  // Independently evaluate every input combination against the generated PLC gates.
  for(const stock of [false,true])for(const mark of [false,true]){
   const sim=newScan()
   Object.assign(sim.bits,{['I'+i]:true,I4:stock,I5:mark,I6:true})
   scanPLC(plan.logic,sim)
   const contacts=s.contacts.flatMap((m,j)=>m?[([stock,mark][j]===(m===1))]:[])
   const allowed=!contacts.length||(s.join==='AND'?contacts.every(Boolean):contacts.some(Boolean))
   const expected=allowed?s.out:'Off',observed=plcCoils.filter(k=>sim.bits[k]).join(' ')||'Off'
   checks.push({name:s.name+' · I4 '+Number(stock)+' / I5 '+Number(mark),expected,observed,ms:100,pass:expected===observed})
  }
  for(const [fault,expected] of [[1,'Guard open'],[2,'Stop requested'],[5,'Multiple requests']]){
   const run=mlRun(plan,fault,i)
   test(s.name+' · '+mlFaults[fault],run,expected)
   const last=run.frames.at(-1),previous=run.frames.at(-2)
   if(last.stage!==i||last.positions.some((v,j)=>v!==(previous?.positions[j]??0)))checks.at(-1).pass=false
  }
 }
 return checks
}
function mlBoards(p,program){
 return Object.keys(platforms).map(board=>{
  const source=board===p.board?'Project':'Example'
  try{
   const profile=fwProfile(p,board)
   const used=Object.values(profile.pins)
   const free=platforms[board][2].filter(pin=>!used.includes(pin))
   const outputs=free.filter(pin=>board!=='ESP32'||!['GPIO34','GPIO35','GPIO36','GPIO39'].includes(pin))
   const count=program.steps.length,short=Math.max(0,count+4-free.length,count-outputs.length)
   return {board,source,volts:profile.volts,free:free.length,outputs:outputs.length,
    finding:short?'Short by '+short+' pin(s)':'Count fits · verify functions'}
  }catch(e){return {board,source,finding:e.message}}
 })
}
function mlCompatibility(p,program){
 const d=checkedDesign(p),warnings=[]
 if(fixedAxisPins(p)&&d.keys.some(k=>grblMap[k]!==d.map[k]))throw Error('Fixed GRBL pin map conflict. Review Controller wizard.')
 if(p.expansion)warnings.push(...auditRack(p,p.expansion).issues)
 if(p.components)warnings.push(...componentReview(p,p.components).issues)
 else warnings.push('Driver and input ratings are unverified.')
 if(!p[axisMode(p)])warnings.push('No matched axis worksheet. Verify rates and travel independently.')
 if(!p.travelX||!p.travelY||p.axes>=3&&!p.travelZ)warnings.push('Some travel values are illustrative.')
 if(p.axes>3)warnings.push('A and B use degrees. Mechanical coupling is unverified.')
 const free=d.pool.filter(pin=>!d.pins.includes(pin))
 const capable=free.filter(pin=>p.board!=='ESP32'||!['GPIO34','GPIO35','GPIO36','GPIO39'].includes(pin))
 const required=program.steps.length
 if(free.length<4+required||capable.length<required)warnings.push('Insufficient spare base pins for four sensor inputs and '+required+' outputs. Review expansion requirements.')
 return {profiles:mlBoards(p,program),board:p.board,controller:p.controller,logicV:d.volts,map:d.map,unused:free.length,outputsRequired:required,
  scope:'Virtual requests I0–I3. I4–I7 and Q tags are unassigned. Spare pin counts are estimates only. No hardware approval.',warnings}
}
function mlWiring(p,program){
 const base=wiringSVG(p),h=106+114*p.axes
 const row=(name,i,output)=>{
  const y=h+65+30*i
  const x=output?435:20
  return `<path d="M${output?405:223} ${y-5}h52" stroke="#098475" stroke-width="2"/><text x="${output?468:x}" y="${y}" font-size="13" fill="#19354b">${esc(name)}</text>`
 }
 return base.replace('0 0 700 '+h,'0 0 700 '+(h+210)).replace('</svg>',
  `<text x="18" y="${h+20}" font-size="15" fill="#173549">Virtual I/O only · no physical PLC pin assignments</text>
  <rect x="275" y="${h+40}" width="130" height="130" rx="8" fill="#183b53"/>
  <text x="340" y="${h+96}" font-size="15" text-anchor="middle" fill="white">Virtual PLC</text>
  <text x="340" y="${h+118}" font-size="12" text-anchor="middle" fill="white">100 ms scan</text>
  ${['I4 Stock present','I5 Mark detected','I6 Guard closed','I7 Stop request'].map((v,i)=>row(v,i,false)).join('')}
  ${program.steps.map((s,i)=>row(s.out+' '+s.name,i,true)).join('')}</svg>`)
}
function mlFiles(p,raw,scenario=0,stage=0){
 const plan=mlPlan(p,raw),run=mlRun(plan,scenario,stage)
 const json=v=>JSON.stringify(v,null,2)
 return {'Sequence.json':json({program:plan.program,logic:plan.logic,scenario:mlFaults[scenario],stage:stage+1}),
  'Compatibility.json':json(mlCompatibility(p,plan.program)),'Wiring.svg':mlWiring(p,plan.program),
  'Checks.json':json(mlChecks(plan)),'Ladder.svg':mlLadder(plan.program),
  'Trace.csv':csvTable([['Time ms','Stage','Name','Phase','Inputs','Outputs','Alarms','Reason',...plan.program.axes.map((_,i)=>'XYZAB'[i]+(i<3?' mm':' deg'))],
   ...run.frames.map(f=>[f.ms,f.stage+1,plan.program.steps[f.stage].name,f.phase,f.inputs.join(' '),f.outputs.join(' '),f.alarms.join(' '),f.reason,...f.positions])])}
}
function mlLadder(program,frame){
 const height=program.steps.length*92+82
 const tag=(x,y,k,mode,active,attrs='')=>`<g ${attrs} transform="translate(${x},${y})"><rect x="-39" y="-17" width="78" height="34" rx="5" fill="${active?'#0c7467':'#203d56'}" stroke="${active?'#91ede0':'#6e8fa8'}"/><text text-anchor="middle" y="5" fill="white">${mode===0?'─ ─':mode===2?'!'+k:k}</text></g>`
 const line=d=>'<path d="'+d+'" fill="none" stroke="#8eabbf" stroke-width="2"/>'
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 610 ${height}" font-size="15" font-family="sans-serif"><rect width="610" height="${height}" rx="9" fill="#10283d"/>
 ${line('M14 18V'+(height-18)+'M596 18V'+(height-18))}
 <g font-size="14"><text x="29" y="32" fill="${frame?.alarms.includes('A0')?'#ffab8b':'#c4dce8'}">I6 Guard · ${frame?frame.inputs.includes('I6')?'closed':'OPEN · A0':'required'}</text>
 <text x="340" y="32" fill="${frame?.alarms.includes('A1')?'#ffab8b':'#c4dce8'}">I7 Stop · ${frame?frame.inputs.includes('I7')?'ACTIVE · A1':'clear':'must be clear'}</text></g>
 ${program.steps.map((s,i)=>{
  const y=96+92*i,or=s.join==='OR'&&s.contacts.every(Boolean)
  const on=frame?.outputs.includes(s.out)
  const permit=frame?.inputs.includes('I'+i)&&frame.inputs.filter(k=>['I0','I1','I2','I3'].includes(k)).length===1&&!frame.alarms.length
  return `<text x="28" y="${y-28}" fill="${frame?.stage===i?(frame.reason?'#ffad87':'#83f4d1'):'#daeaf6'}">${i+1} · ${esc(s.name)} · ${s.kind}</text>`+
   line(or?'M14 '+y+'H190v-21H410v21H596M190 '+y+'v21H410v-21':'M14 '+y+'H596')+
   tag(93,y,'M'+i,1,permit)+s.contacts.map((v,j)=>{
    const key='I'+(j+4),ok=permit&&v!==0&&frame.inputs.includes(key)===(v===1)
    return tag(or?300:242+j*120,or?y-21+j*42:y,key,v,ok,'data-contact="'+i+','+j+'"')
   }).join('')+tag(518,y,'('+s.out+')',1,on)
 }).join('')}</svg>`
}
function mlView(){
 return `<div class="spread"><h2>Controller program</h2><div class="row"><button id="mlExample">Load example</button><button id="mlCopy">Copy gates to PLC</button><button id="mlZip">Test ZIP</button><button class="primary" id="mlApply">Apply program</button></div></div>
 <div class="mlGrid"><div><div class="panel"><div class="spread"><h3>Sequence</h3><div class="row"><button id="mlAdd">+ Stage</button><button id="mlDelete">Remove</button></div></div><div class="row" id="mlTabs"></div><div id="mlEdit"></div></div>
 <div class="panel"><h3>Axis limits and destinations</h3><div id="mlAxes"></div><p>Absolute positions from zero. XYZ in mm, AB in degrees. Rate per minute and acceleration per second squared. A move starts and ends at rest.</p></div></div>
 <div><div class="panel"><div class="spread"><h3>Live ladder</h3><div class="row"><button id="mlBack">Rewind</button><button id="mlStep">Step</button><button id="mlPlay" class="primary">Play</button></div></div>
 <div id="mlDiagram"></div><p>Click an I4 or I5 contact to change its condition. M requires one stage request, guard closed and no stop alarm. ! means OFF. A dash ignores the contact.</p>
 <div class="row"><select id="mlFault" aria-label="Test scenario"></select><select id="mlAt" aria-label="Fault stage"></select></div>
 <input id="mlTime" type="range" min="0" max="1" value="0" aria-label="Simulation scan"><div id="mlState" role="status"></div><div id="mlBars"></div></div></div></div>
 <div class="panel"><div class="spread"><h3>Virtual commissioning</h3><button id="mlTest">Run fault tests</button></div><div id="mlChecks"></div><div id="mlInfo"></div><details><summary>Compare controller pin capacity</summary><p>Reserves four input channels and one output per stage after the base axis harness. Alternative boards use example maps. This count excludes special functions and peripheral conflicts.</p><div id="mlBoards"></div></details><details><summary>View automatic wiring diagram</summary><div id="mlWire"></div></details></div>
 <p>Apply and save before leaving. Playback is a separate simulation. PLC copy transfers only the gates and alarm rungs. No motion firmware, electrical validation or device commands.</p>`
}
function startMotionLab(){
 const el=k=>$('#ml'+k),p=job,slider=el('Time')
 let draft=mlClean(p.motionLab||mlDefaults(p)),index=0,plan,run,playing=false
 const opts=(arr,v)=>arr.map(t=>'<option '+(t===v?'selected':'')+'>'+esc(t)+'</option>').join('')
 const num=(n,key)=>'<input type="number" step="any" min="0" aria-label="'+key+'" value="'+(Number.isFinite(n)?n:'')+'">'
 const pause=()=>{playing=false;clearInterval(ticker);el('Play').textContent='Play'}
 function paint(){
  const f=run?.frames[+slider.value-1]
  el('Diagram').innerHTML=mlLadder(draft,f)
  if(!run)return
  el('State').textContent=f?f.ms+' ms · '+(f.stage+1)+' '+draft.steps[f.stage].name+' · '+(f.reason||f.phase)+' · '+(f.outputs.join(' ')||'Outputs off')+(f.alarms.length?' · '+f.alarms.join(' '):''):
   'Ready · '+run.frames.length+' scans · '+(run.complete?'Normal finish':'Will block · '+run.reason)
  el('State').className=f?.reason?'mlBad':''
  el('Bars').innerHTML=draft.axes.map((a,i)=>{
   const value=f?.positions[i]||0
   return `<div><strong>${'XYZAB'[i]}</strong><progress max="${a.travel}" value="${value}"></progress><span>${fmt(value)} ${i<3?'mm':'°'}</span></div>`
  }).join('')
 }
 function refresh(){
  pause();plan=run=null;slider.value=0
  for(const k of ['Bars','Checks','Info','Wire','Boards'])el(k).innerHTML=''
  try{
   const candidate=mlPlan(p,draft)
   const info=mlCompatibility(p,candidate.program)
   el('Info').textContent=[info.board,info.logicV+' V logic',info.unused+' unused base pins',...info.warnings,info.scope].join(' · ')
   el('Boards').innerHTML='<table><thead><tr><th>Profile</th><th>Map</th><th>Free pins</th><th>Output capable</th><th>Estimate</th></tr></thead><tbody>'+
    info.profiles.map(r=>'<tr>'+[r.board,r.source,r.free??'—',r.outputs??'—',r.finding].map(t=>'<td>'+esc(t)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
   el('Wire').innerHTML=mlWiring(p,candidate.program)
   run=mlRun(candidate,el('Fault').selectedIndex,el('At').selectedIndex)
   slider.max=run.frames.length
   plan=candidate
  }catch(e){el('State').textContent=e.message;el('State').className='mlBad'}
  for(const k of ['Apply','Zip','Copy','Step','Play','Time','Test'])el(k).disabled=!plan
  paint()
 }
 function edit(){
  const s=draft.steps[index]
  el('Tabs').innerHTML=draft.steps.map((v,i)=>'<button class="'+(i===index?'primary':'')+'">'+(i+1)+' · '+esc(v.name)+'</button>').join('')
  Array.from(el('Tabs').children).forEach((b,i)=>b.onclick=()=>{index=i;edit()})
  el('Delete').disabled=draft.steps.length===1;el('Add').disabled=draft.steps.length>=4
  el('Edit').innerHTML=`<div class="fields"><label>Name<input id="mlName" maxlength="24" value="${esc(s.name)}"></label>
  <label>Action<select id="mlKind">${opts(mlKinds,s.kind)}</select></label>
  <label>Output<select id="mlOut">${opts(plcCoils,s.out)}</select></label>
  ${s.kind===mlKinds[2]?'<p>Move time follows the slowest axis.</p>':'<label>Duration · ms'+num(s.ms,'Duration ms')+'</label>'}</div>
  <div class="spread"><h3>Sensor conditions</h3><select id="mlJoin" aria-label="Branch">${opts(['AND','OR'],s.join)}</select></div>
  ${['I4 · Stock present','I5 · Mark detected'].map((label,j)=>`<div class="mlContact"><b>${label}</b><select aria-label="${label} condition">${opts(mlModes,mlModes[s.contacts[j]])}</select><label class="row"><input type="checkbox" ${s.inputs[j]?'checked':''}>Signal ON</label></div>`).join('')}
  <p>AND requires every enabled contact. OR accepts either. An unmet condition stops the sequence.</p>
  <div class="row"><button id="mlEarlier" ${index?'':'disabled'}>← Earlier</button><button id="mlLater" ${index<draft.steps.length-1?'':'disabled'}>Later →</button></div>`
  el('Name').oninput=e=>{s.name=e.target.value;el('Tabs').children[index].textContent=(index+1)+' · '+s.name;refresh()}
  el('Kind').onchange=e=>{s.kind=e.target.value;s.ms=Number.isInteger(s.ms)&&s.ms>=100&&s.ms<=10000&&s.ms%100===0?s.ms:500;edit();refresh()}
  el('Out').onchange=e=>{s.out=e.target.value;refresh()}
  el('Join').onchange=e=>{s.join=e.target.value;refresh()}
  const time=el('Edit').querySelector('input[type=number]')
  if(time)time.oninput=()=>{s.ms=time.valueAsNumber;refresh()}
  el('Edit').querySelectorAll('.mlContact').forEach((row,j)=>{
   row.querySelector('select').onchange=e=>{s.contacts[j]=e.target.selectedIndex;refresh()}
   row.querySelector('input').onchange=e=>{s.inputs[j]=e.target.checked;refresh()}
  })
  for(const [key,d] of [['Earlier',-1],['Later',1]])el(key).onclick=()=>{
   draft.steps.splice(index,1);index+=d;draft.steps.splice(index,0,s);reset()
  }
  el('Axes').innerHTML='<table><thead><tr><th>Axis</th><th>Travel</th><th>Rate</th><th>Accel.</th><th>Target</th></tr></thead><tbody>'+
   draft.axes.map((a,i)=>'<tr><th>'+'XYZAB'[i]+'</th>'+['travel','rate','ramp','target'].map(k=>'<td>'+(k==='target'&&s.kind!==mlKinds[2]?'—':num(k==='target'?s.target[i]:a[k],'XYZAB'[i]+' '+k))+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
  el('Axes').querySelectorAll('tbody tr').forEach((tr,i)=>tr.querySelectorAll('input').forEach((input,j)=>input.oninput=()=>{
   if(j===3)s.target[i]=input.valueAsNumber
   else draft.axes[i][['travel','rate','ramp'][j]]=input.valueAsNumber
   refresh()
  }))
 }
 function reset(){
  el('Fault').innerHTML=opts(mlFaults,'Normal')
  el('At').innerHTML=draft.steps.map((s,i)=>'<option>Stage '+(i+1)+'</option>').join('')
  edit();refresh()
 }
 el('Fault').onchange=el('At').onchange=refresh
 el('Diagram').onclick=e=>{
  const g=e.target.closest('[data-contact]')
  if(!g)return
  const [i,j]=g.dataset.contact.split(',').map(Number)
  index=i;const c=draft.steps[i].contacts;c[j]=(c[j]+1)%3
  edit();refresh()
 }
 el('Add').onclick=()=>{
  index=draft.steps.length
  draft.steps.push({...mlDefaults(p).steps[0],name:'Stage '+(index+1),out:plcCoils.find(k=>!draft.steps.some(s=>s.out===k))})
  reset()
 }
 el('Delete').onclick=()=>{draft.steps.splice(index,1);index=Math.min(index,draft.steps.length-1);reset()}
 el('Example').onclick=()=>{if(confirm('Replace this sequence draft with the example for the current project?')){draft=mlDefaults(p);index=0;reset()}}
 function step(){
  if(+slider.value===run.frames.length)slider.value=0
  slider.value=+slider.value+1;paint()
  if(+slider.value===run.frames.length)pause()
 }
 slider.oninput=()=>{pause();paint()}
 el('Step').onclick=()=>{pause();step()}
 el('Back').onclick=()=>{pause();slider.value=0;paint()}
 el('Play').onclick=()=>{if(playing)return pause();playing=true;el('Play').textContent='Pause';ticker=setInterval(step,100)}
 el('Test').onclick=()=>safe(()=>{
  pause()
  const checks=mlChecks(plan)
  el('Checks').innerHTML='<b>'+checks.filter(c=>c.pass).length+' / '+checks.length+' tests passed</b><details open><summary>Results · expected and observed</summary>'+checks.map(c=>'<div class="spread"><span>'+esc(c.name)+'</span><strong>'+ (c.pass?'Pass':'Review')+' · '+esc(c.expected)+' → '+esc(c.observed)+' · '+c.ms+' ms</strong></div>').join('')+'</details>'
 })
 el('Zip').onclick=()=>safe(()=>download('Controller-tests.zip',engineeringZip(mlFiles(p,draft,el('Fault').selectedIndex,el('At').selectedIndex)),'application/zip'))
 function apply(copy){
  pause()
  if(copy&&(p.rungs.length||p.widgets.length)&&!confirm('Replace the saved PLC networks and HMI tiles with these virtual gates?'))return
  job=validate({...p,motionLab:plan.program,...(copy?plan.logic:{})})
  markDirty()
  if(copy){tab=12;editor()}
  toast('Program applied. Save the project.')
 }
 el('Apply').onclick=()=>safe(()=>apply(false))
 el('Copy').onclick=()=>safe(()=>apply(true))
 reset()
}
