// Coordinate and actuator studies annotate the RAM-only sequence engine.
const cyScope='Offline simulation. Q bits are virtual requests. Axis paths and cylinder estimates stay in the study. No hardware commands or safety certification.'
const cyKinds=['Move','Output','Timer','Branch','Pneumatic','Hydraulic']
const cyTemplates=[
 ['Offset printing','Register sheet','Impression','Pneumatic','Drying delay','Inspect sheet'],
 ['Sign cutting','Align vinyl','Knife down','Output','Corner dwell','Sort sign'],
 ['Paper folding','Feed signature','Fold plate','Pneumatic','Crease dwell','Inspect fold'],
 ['Carton packaging','Position blank','Press flap','Pneumatic','Glue dwell','Reject carton'],
 ['Stack cutting','Position stack','Clamp stack','Hydraulic','Clamp dwell','Inspect cut'],
 ['Book binding','Index book','Spine clamp','Hydraulic','Binding dwell','Route book']
]
function cyAction(n,kind){
 return {kind,delta:Array(n).fill(0),stroke:20,speed:80,pressure:kind==='Hydraulic'?50:6,bore:25}
}
function cySeed(p,index){
 const spec=cyTemplates[index]
 if(!spec)throw Error('Choose an industry template.')
 const program={...scBase(p.board),steps:[]},actions=[]
 function add(kind,name,input,out,hold){
  const logic={...vlDefault(),kind:kind==='Move'?'Motor':['Pneumatic','Hydraulic'].includes(kind)?'Output':kind,gate:8,selector:6,alt:5}
  program.steps.push({name,input,out,hold,timeout:500,logic})
  actions.push(cyAction(p.axes,kind))
 }
 add('Move',spec[1],0,0,500)
 add(spec[3],spec[2],1,1,400)
 add('Timer',spec[4],2,2,100)
 add('Branch',spec[5],3,3,200)
 add('Move','Return carriage',4,4,500)
 actions[0].delta[0]=3;actions[0].delta[1]=1
 actions[4].delta[0]=-3;actions[4].delta[1]=-1
 return {program,actions,axes:p.axes}
}
function cyFrom(p){
 const program=scClean(p.sequenceCore||genTemplate(p))
 if(program.board!==p.board)throw Error('Reconcile the sequence board before importing.')
 const actions=program.steps.map(s=>{
  s.logic??=vlDefault()
  return cyAction(p.axes,s.logic.kind==='Motor'?'Move':s.logic.kind)
 })
 return {program,actions,axes:p.axes}
}
function cyClean(raw){
 const program=scClean(raw?.program),axes=raw.axes
 if(!Number.isInteger(axes)||axes<2||axes>5||!Array.isArray(raw.actions)||raw.actions.length!==program.steps.length)throw Error('Match the axis count and each stage to an action.')
 const actions=raw.actions.map((a,i)=>{
  const {kind,delta,stroke,speed,pressure,bore}=a||{}
  const logic=program.steps[i].logic
  if(!cyKinds.includes(kind)||logic?.kind!==(kind==='Move'?'Motor':['Pneumatic','Hydraulic'].includes(kind)?'Output':kind))throw Error('Stage '+(i+1)+' · Check action type.')
  if(!Array.isArray(delta)||delta.length!==axes||delta.some(x=>!Number.isFinite(x)||Math.abs(x)>100000))throw Error('Stage '+(i+1)+' · Enter signed distances up to 100000 mm.')
  if(![stroke,speed,pressure,bore].every(x=>Number.isFinite(x)&&x>0&&x<=10000))throw Error('Stage '+(i+1)+' · Enter positive cylinder values up to 10000.')
  return {kind,delta:delta.slice(),stroke,speed,pressure,bore}
 })
 return {program,axes,actions}
}
function cyMove(v,from,to){
 if(![from,to].every(k=>Number.isInteger(k)&&k>=0&&k<v.actions.length))throw Error('Choose a stage in the sequence.')
 for(const list of [v.actions,v.program.steps])list.splice(to,0,list.splice(from,1)[0])
}
function cyRun(p,raw,fault=0,at=0){
 const v=cyClean(raw),s=v.program
 if(p.board!==s.board||p.axes!==v.axes)throw Error('Board or axes changed. Reload a template for this machine.')
 if(!s.steps[at]||fault!==0&&!vlScenarios(s.steps[at]).includes(fault))throw Error('Choose a valid fault for the selected stage.')
 const issues=new Set(),notes=[],axisNames='XYZAB'.slice(0,v.axes).split('')
 const sheet=p[axisMode(p)]?.rows||p.wizardSpec?.rows
 const limits=axisNames.map((name,i)=>[p.travelX,p.travelY,p.travelZ][i]||sheet?.[i]?.travel||0)
 const plan=v.actions.map((a,i)=>{
  const step=s.steps[i],t=step.hold/1000
  const warn=msg=>issues.add((i+1)+' · '+step.name+' · '+msg)
  if(a.kind==='Move'){
   if(!a.delta.some(Boolean))warn('Enter at least one axis displacement.')
   const peaks=a.delta.map((x,j)=>{
    const mm=Math.abs(x),feed=120*mm/t,accel=4*mm/t**2
    if(!mm)return {feed,accel}
    const drive=p.driveStudy?.rows[j],row=sheet?.[j]
    const cap=Math.min(...[p.maxFeed,drive?.rate,row?.rate].filter(n=>n>0))
    if(!Number.isFinite(cap)||feed>cap+1e-8)warn(axisNames[j]+' peak feed exceeds the limit or rating is missing.')
    const maxAccel=drive?.accel??row?.accel
    if(maxAccel&&accel>maxAccel+1e-8)warn(axisNames[j]+' acceleration exceeds the worksheet.')
    if(!maxAccel)notes.push(axisNames[j]+' acceleration unverified.')
    return {feed,accel}
   })
   return {peaks}
  }
  if(['Pneumatic','Hydraulic'].includes(a.kind)){
   const duration=1000*a.stroke/a.speed,area=Math.PI*(a.bore/2)**2
   if(duration>step.hold)warn('Cylinder stroke exceeds the active time.')
   if(!step.logic.gate)warn('Choose a virtual pressure or permit interlock.')
   return {duration,force:area*a.pressure/10,volume:area*a.stroke/1000}
  }
  return {}
 })
 // Start at the middle of each modeled travel. Integrate the active scan interval.
 const pos=limits.map(x=>x/2)
 const fraction=u=>u<=.5?2*u*u:1-2*(1-u)**2
 function trace(test,stage){
  const location=pos.slice()
  return scTrace(s,test,stage).map(f=>{
   const a=v.actions[f.pc],step=s.steps[f.pc]
   let extension=null
   if(f.state===1){
    const n=step.hold/s.period
    if(a.kind==='Move'){
     const part=fraction((f.age+1)/n)-fraction(f.age/n)
     a.delta.forEach((mm,i)=>{
      location[i]+=mm*part
      if(mm&&(!limits[i]||location[i]<-1e-7||location[i]>limits[i]+1e-7))issues.add((f.pc+1)+' · '+axisNames[i]+' outside known travel in cycle '+(f.cycle+1)+'.')
     })
    }else if(plan[f.pc].duration)extension=Math.min(a.stroke,a.speed*(f.age+1)*s.period/1000)
   }
   return {...f,extension,position:location.map(x=>+x.toFixed(6))}
  })
 }
 const nominal=trace(0,0),frames=fault?trace(fault,at):nominal
 const checks=scChecks(s)
 if(checks.some(c=>!c.pass))issues.add('One or more virtual sequence checks failed.')
 return {v,plan,frames,nominal,checks,limits,axisNames,issues:[...issues],notes:[...new Set(notes)],fault,at}
}
function cyProject(p,r){
 if(r.issues.length)throw Error(r.issues[0])
 const embedded=ebTargets[p.board]?{...(p.embedded?.board===p.board?p.embedded:ebDefault(p)),studio:true}:undefined
 if(embedded)delete embedded.elf
 return validate({...p,cycleStudio:r.v,sequenceCore:r.v.program,embedded})
}
function cyFiles(p,r){
 const s=r.v.program
 const files={'Automation.json':JSON.stringify(r.v,null,2),
  'Read me.txt':[cyScope,p.name,p.board,scFaults[r.fault]+' · stage '+(r.at+1),
   'Coordinates start at half travel. Each move uses symmetric acceleration and braking over its active time. Positions are sampled at scan end.',
   'Cylinder estimates assume a fresh stroke at each activation, fixed speed and ideal piston area. Return, pressure dynamics, collision and tooling behavior need separate review.',
   'The C sequence only models logical tags and timing. Do not flash.',...r.issues,...r.notes].join('\n'),
  'Tests.csv':csvTable([['Stage','Scenario','Expected','Observed','Pass'],...r.checks.map(c=>[c.stage,c.scenario,c.expected,c.observed,c.pass])]),
  'Trace.csv':csvTable([['End ms','Cycle index','Stage','Name','State','Inputs','Requests','Guard','Stop','Stroke mm',...r.axisNames],...r.frames.map(f=>[f.time,f.cycle,f.pc+1,s.steps[f.pc].name,scStates[f.state],vlMask(f.inputs,'I'),vlMask(f.q,'Q'),f.guard,f.stop,f.extension??'',...f.position])]),
  'Stages.csv':csvTable([['Name','Action','Trigger','Output','Interlock','Count','Hold ms','Timeout ms','Condition','Cylinder ms','Ideal N','Volume ml',...r.axisNames],...s.steps.map((x,i)=>{
   const a=r.v.actions[i],b=r.plan[i],l=vlLabel(x)
   return [x.name,a.kind,'I'+x.input,a.kind==='Timer'?'Off':'Q'+x.out,l[1],l[2],x.hold,x.timeout,l[3],b.duration??'',b.force??'',b.volume??'',...a.delta]
  })])}
 if(!r.issues.length){
  files['Study.ocnc']=JSON.stringify({version:7,project:cyProject(p,r)},null,2)
  files['Replay/controller.c']=scSource(s)
  files['Replay/verify.c']=scHarness
  files['Replay/vectors.txt']=scVectors(s,r.checks)
  files['Replay/Read me.txt']=['Virtual sequence checks · '+r.checks.length+' cases',cyScope,
   'From this directory run gcc -std=c99 -Wall -Werror verify.c -o verify',
   'On Linux run ./verify < vectors.txt',
   'In Windows Command Prompt run verify.exe < vectors.txt',
   'A zero exit code means virtual requests, sequence position, cycle and state matched the expected scan results.'].join('\n')
 }
 return files
}
function cyStudio(p,accept){
 const el=k=>document.getElementById('cy'+k)
 const options=xs=>xs.map((x,i)=>'<option value="'+i+'">'+esc(x)+'</option>').join('')
 const named=(k,label,xs)=>'<label>'+label+'<select id="cy'+k+'">'+options(xs)+'</select></label>'
 const num=(k,label)=>'<label>'+label+'<input id="cy'+k+'" type="number" step="any"></label>'
 const tags=k=>Array.from({length:8},(_,i)=>k+i)
 const gates=['None',...tags('I').map(x=>x+' high'),...tags('I').map(x=>x+' low')]
 const category=({PRT:0,SIG:1,LAS:1,BND:2,PKG:3,PAP:4})[byID(p.id).g]??1
 let v=p.cycleStudio?cyClean(p.cycleStudio):cySeed(p,category),index=0,run=null,drag=-1
 show('Automation studio',`<section id="cyHome"><div class="spread">
 <div class="row"><select id="cyTemplate" aria-label="Industry template">${options(cyTemplates.map(a=>a[0]))}</select>
 <button id="cyLoad">Load template</button><button id="cyImport">Use project sequence</button></div>
 <div class="row"><button id="cyZip">Study ZIP</button><button id="cyApply" class="primary">Apply program</button></div></div>
 <p>${cyScope}</p>
 <div class="cyGrid"><div><div class="spread"><h3>Cycle steps</h3><strong id="cySize"></strong></div>
 <div id="cyCards"></div><div class="row"><button id="cyUp">↑ Up</button><button id="cyDown">↓ Down</button><button id="cyCopy">Duplicate</button><button id="cyDelete">Remove</button></div>
 <h3>Add a step</h3><div id="cyPalette"></div><p>Drag a block into the cycle or click to insert after the selected step.</p></div>
 <div><h3 id="cyHeading"></h3><label>Step name<input id="cyName" maxlength="32"></label>
 <div class="bxFields">${named('Input','Sensor trigger',tags('I'))}${named('Out','Virtual request',tags('Q'))}
 ${named('Gate','Interlock',gates)}${num('Count','Step repeats')}${num('Hold','Active · ms')}${num('Timeout','Wait limit · ms')}
 ${named('Selector','Selector input',tags('I'))}${named('Alt','If low',tags('Q'))}</div>
 <div id="cySpecific"></div><div id="cyEstimate"></div><h3>Batch settings</h3>
 <div class="bxFields">${num('Repeat','Cycles')}${num('Stable','Stable scans')}</div><p id="cyPeriod"></p></div>
 <div><h3>Cycle test</h3><div id="cyResult" role="status"></div><div id="cyIssues"></div>
 <label>Scenario at selected step<select id="cyFault"></select></label>
 <div id="cyTimeline" aria-label="Cycle timeline"></div><div id="cyMonitor"></div><input id="cyTime" aria-label="Simulation scan" type="range" min="0" value="0">
 <div class="row"><button id="cyBack">← Scan</button><button id="cyNext">Scan →</button><button id="cyEnd">Final scan</button></div>
 <details><summary>Automatic checks</summary><div id="cyTests"></div></details></div></div></section>`)
 el('Template').value=category
 const step=()=>v.program.steps[index],action=()=>v.actions[index]
 const table=rows=>'<table>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(String(x))+'</td>').join('')+'</tr>').join('')
 const message=text=>el('Result').textContent=text
 function cards(){
  el('Size').textContent=v.actions.length+' / 16'
  el('Cards').replaceChildren(...v.program.steps.map((s,j)=>{
   const b=document.createElement('button')
   b.draggable=true;b.setAttribute('aria-pressed',j===index)
   b.innerHTML='<small>'+String(j+1).padStart(2,'0')+' · '+v.actions[j].kind+'</small><strong>'+esc(s.name)+'</strong><small>I'+s.input+' → '+(s.logic.kind==='Timer'?'Wait':'Q'+s.out)+' · '+s.hold+' ms × '+s.logic.count+'</small>'
   b.onclick=()=>{index=j;editStep()}
   b.ondragstart=e=>{drag=j;e.dataTransfer.setData('text/plain',String(j))}
   b.ondragend=()=>{drag=-1}
   b.ondragover=e=>e.preventDefault()
   b.ondrop=e=>{e.preventDefault();if(typeof drag==='string')add(drag,j);else if(drag>=0)move(drag,j);drag=-1}
   return b
  }))
  el('Up').disabled=index===0;el('Down').disabled=index===v.actions.length-1
  el('Copy').disabled=v.actions.length>=16;el('Delete').disabled=v.actions.length===1
 }
 function timeline(){
  const segments=[]
  run.frames.forEach((f,j)=>{
   const prev=segments.at(-1)
   if(prev&&prev.pc===f.pc&&prev.cycle===f.cycle&&prev.state===f.state&&prev.iteration===f.iteration)prev.end=j
   else segments.push({...f,start:j,end:j})
  })
  el('Timeline').replaceChildren(...segments.map(part=>{
   const b=document.createElement('button')
   const label=part.state>=2?scStates[part.state]:run.v.program.steps[part.pc].name+' · '+scStates[part.state]
   b.title=label+' · '+part.time+'–'+run.frames[part.end].time+' ms'
   b.setAttribute('aria-label',b.title)
   b.style.flexGrow=part.end-part.start+1
   b.dataset.state=part.state
   b.onclick=()=>{el('Time').value=part.start;frame()}
   return b
  }))
 }
 function frame(){
  if(!run)return
  const f=run.frames[+el('Time').value],s=run.v.program.steps[f.pc]
  el('Timeline').style.setProperty('--cursor',100*(+el('Time').value)/Math.max(1,run.frames.length-1)+'%')
  el('Monitor').innerHTML='<div class="cySignal"><strong>'+f.time+' ms · '+scStates[f.state]+'</strong><p>'+esc(f.state===2?'Batch complete':s.name+' · pass '+(f.iteration+1))+' · '+f.cycle+' cycles complete</p>'+
   'Inputs · '+vlMask(f.inputs,'I')+'<br>Requests · '+vlMask(f.q,'Q')+'<br>Guard · '+(f.guard?'Closed':'Open')+' · Stop · '+(f.stop?'Active':'Clear')+'</div>'+
   run.axisNames.map((x,i)=>'<label>'+x+' · '+f.position[i]+' mm<progress max="'+(run.limits[i]||1)+'" value="'+Math.max(0,f.position[i])+'"></progress></label>').join('')+
   (f.extension===null?'':'<p>Cylinder travel · '+fmt(f.extension)+' mm</p>')
 }
 function review(){
  cards();run=null
  for(const id of ['Monitor','Issues','Tests','Estimate','Timeline'])el(id).replaceChildren()
  for(const id of ['Apply','Zip','Time','Back','Next','End'])el(id).disabled=true
  try{
   run=cyRun(p,v,+el('Fault').value,index)
   const b=run.plan[index],end=run.frames.at(-1)
   if(b.duration)el('Estimate').textContent=fmt(b.duration)+' ms stroke · '+fmt(b.force)+' N ideal extension force · '+fmt(b.volume)+' mL swept'
   if(b.peaks)el('Estimate').innerHTML=table([['Axis','Peak mm/min','mm/s²'],...b.peaks.map((a,i)=>[run.axisNames[i],fmt(a.feed),fmt(a.accel)])])
   message(run.checks.filter(c=>c.pass).length+' / '+run.checks.length+' checks · '+scStates[end.state]+' at '+end.time+' ms')
   el('Issues').innerHTML=[...run.issues,...run.notes].map(x=>'<p>'+esc(x)+'</p>').join('')
   el('Tests').innerHTML=table(run.checks.map(c=>[c.stage,c.scenario,c.observed,c.pass?'Pass':'Fail']))
   el('Time').max=run.frames.length-1
   const cursor=run.frames.findIndex(f=>f.pc===index&&f.state===1)
   timeline()
   el('Time').value=run.fault&&end.state!==2||cursor<0?run.frames.length-1:cursor
   for(const id of ['Zip','Time','Back','Next','End'])el(id).disabled=false
   el('Apply').disabled=!!run.issues.length
   frame()
  }catch(e){message(e.message)}
 }
 function editStep(){
  const s=step(),a=action(),l=s.logic
  el('Heading').textContent='Step '+(index+1)+' · '+a.kind
  el('Period').textContent=v.program.period+' ms per scan · watchdog '+v.program.watch+' ms. Times must be whole scan multiples.'
  const faults=[0,...vlScenarios(s)]
  el('Fault').replaceChildren(...faults.map(i=>new Option(scFaults[i],i)))
  el('Out').parentElement.hidden=a.kind==='Timer'
  el('Selector').parentElement.hidden=el('Alt').parentElement.hidden=a.kind!=='Branch'
  function bind(id,obj,k){
   const field=el(id)
   field.value=Number.isNaN(obj[k])?'':obj[k]
   field.oninput=()=>{obj[k]=field.type==='number'?field.valueAsNumber:field.tagName==='SELECT'?+field.value:field.value;review()}
  }
  for(const k of ['Name','Input','Out','Hold','Timeout'])bind(k,s,k.toLowerCase())
  for(const k of ['Count','Selector','Alt'])bind(k,l,k.toLowerCase())
  for(const k of ['Repeat','Stable'])bind(k,v.program,k.toLowerCase())
  el('Gate').value=l.gate<0?8-l.gate:l.gate
  el('Gate').onchange=()=>{const n=+el('Gate').value;l.gate=n>8?8-n:n;editStep()}
  const box=el('Specific')
  if(a.kind==='Move'){
   box.innerHTML='<h3>Signed displacement · mm</h3><div class="bxFields">'+a.delta.map((_,i)=>num('Axis'+i,'XYZAB'[i])).join('')+'</div><p>Start at half travel. All moving axes finish together using triangular velocity profiles.</p>'
   a.delta.forEach((_,i)=>bind('Axis'+i,a.delta,i))
  }else if(['Pneumatic','Hydraulic'].includes(a.kind)){
   box.innerHTML='<h3>Extension estimate</h3><div class="bxFields">'+num('Stroke','Stroke · mm')+num('Speed','Speed · mm/s')+num('Bore','Bore · mm')+num('Pressure','Pressure · bar')+'</div><p>Model one extension per activation. Return and valve dynamics require separate review.</p>'
   for(const k of ['Stroke','Speed','Bore','Pressure'])bind(k,a,k.toLowerCase())
  }else box.textContent=a.kind==='Branch'?'The selector chooses the main request when high and the alternate when low. The choice is held through the step.':''
  review()
 }
 function move(from,to){cyMove(v,from,to);index=to;editStep()}
 function add(kind,to,copy=false){
  if(v.actions.length>=16)return message('The cycle already has 16 steps.')
  const a=copy?structuredClone(action()):cyAction(v.axes,kind)
  const period=v.program.period
  const s=copy?structuredClone(step()):{name:kind,input:0,out:0,hold:Math.ceil(500/period)*period,timeout:Math.max(v.program.stable,Math.ceil(500/period))*period,logic:{...vlDefault(),gate:8,selector:1,alt:1,kind:kind==='Move'?'Motor':['Pneumatic','Hydraulic'].includes(kind)?'Output':kind}}
  v.program.steps.splice(to,0,s);v.actions.splice(to,0,a);index=to;editStep()
 }
 el('Palette').replaceChildren(...cyKinds.map(kind=>{
  const b=document.createElement('button');b.textContent=kind;b.draggable=true
  b.onclick=()=>add(kind,index+1)
  b.ondragstart=e=>{drag=kind;e.dataTransfer.setData('text/plain',kind)}
  b.ondragend=()=>{drag=-1};return b
 }))
 el('Up').onclick=()=>move(index,index-1);el('Down').onclick=()=>move(index,index+1)
 el('Copy').onclick=()=>add('',index+1,true)
 el('Delete').onclick=()=>{v.actions.splice(index,1);v.program.steps.splice(index,1);index=Math.min(index,v.actions.length-1);editStep()}
 function reset(next){
  if(!confirm('Replace the current automation draft?'))return
  v=next;index=0;editStep()
 }
 el('Load').onclick=()=>safe(()=>reset(cySeed(p,+el('Template').value)))
 el('Import').onclick=()=>safe(()=>reset(cyFrom(p)))
 el('Time').oninput=frame;el('Fault').onchange=review
 for(const [k,delta] of [['Back',-1],['Next',1],['End',4010]])el(k).onclick=()=>{el('Time').value=+el('Time').value+delta;frame()}
 el('Zip').onclick=()=>safe(()=>download('Automation-study.zip',engineeringZip(cyFiles(p,run)),'application/zip'))
 el('Apply').onclick=()=>safe(()=>{
  if(!confirm('Apply this automation study and replace the project sequence and build settings? The compiled ELF will be cleared.'))return
  accept(cyProject(p,run));modal.close();toast('Automation program applied. Save the project to retain changes.')
 })
 editStep()
}
