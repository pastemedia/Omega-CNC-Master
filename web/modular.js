// Each entry specifies an independent stroke, its request device and a ready sensor.
const asmDrives=['Geared motor','Servo motor','Stepper motor','Pneumatic cylinder']
const asmInterfaces=['Motor starter','Servo drive','Step drive','Solenoid valve']
const asmSensors=['Photoeye','Mark reader','Proximity switch','Pressure switch','Limit switch']
const asmCatalog={
 feeder:['Sheet feeder',100,500,0,0],
 belt:['Conveyor',150,500,0,0],
 print:['Print carriage',120,300,1,1],
 nip:['Impression roller',40,200,1,2],
 press:['Creasing press',20,200,3,3],
 clamp:['Sheet clamp',15,75,3,4],
 index:['Index table slide',50,250,2,2],
 fold:['Folding blade',30,150,3,0],
 cut:['Knife carriage',100,250,1,1],
 stack:['Stacker lift',60,200,2,4]
}
const asmPresets={'Carton finishing':['feeder','press','belt'],'Print and stack':['feeder','print','nip','belt','stack'],'Sign cutting':['feeder','index','cut','belt'],'Fold and crease':['feeder','clamp','fold','press','stack']}
const asmScope='One virtual workpiece · Independent strokes at constant speed. No return motion, physical wiring, safety circuits or hardware commands.'
function asmPart(type,n){
 const [name,travel,speed,drive,sensor]=asmCatalog[type]
 return {type,name,travel,speed,drive,sensor,limit:Math.ceil(travel*1.15),input:n,out:n}
}
function asmClean(raw){
 if(!Array.isArray(raw)||raw.length<1||raw.length>8)throw Error('Use one to eight modules.')
 const used={input:new Set(),out:new Set()}
 return raw.map((part,i)=>{
  const prefix='Module '+(i+1)+' · '
  if(!part||typeof part.type!=='string'||!Object.hasOwn(asmCatalog,part.type))throw Error(prefix+'Choose a library module.')
  const {type,name,travel,speed,limit,drive,sensor,input,out}=part
  if(typeof name!=='string'||!name.trim()||name.length>24||/[\x00-\x1f]/.test(name))throw Error(prefix+'Enter a name of 1–24 characters.')
  if(![travel,speed,limit].every(n=>Number.isInteger(n)&&n>=1&&n<=10000))throw Error(prefix+'Use whole millimeters and mm/s from 1 to 10000.')
  if(!Number.isInteger(drive)||!asmDrives[drive]||!Number.isInteger(sensor)||!asmSensors[sensor])throw Error(prefix+'Choose a sensor and actuator.')
  for(const key of Object.keys(used)){
   const n=part[key]
   if(!Number.isInteger(n)||n<0||n>7||used[key].has(n))throw Error(prefix+'Assign a unique '+(key==='input'?'input':'output')+' or use Auto map.')
   used[key].add(n)
  }
  return {type,name:name.trim(),travel,speed,limit,drive,sensor,input,out}
 })
}
function asmDuration(s,period){return Math.ceil(s.travel*1000/(s.speed*period))*period}
function asmProgram(board,parts){
 if(!Object.hasOwn(ebTargets,board))throw Error('Select a supported firmware board in Build manager.')
 const base=scBase(board)
 return scClean({...base,steps:asmClean(parts).map(s=>({
  name:s.name,input:s.input,out:s.out,timeout:500,
  hold:asmDuration(s,base.period),
  logic:{...vlDefault(),kind:s.drive===3?'Output':'Motor'}
 }))})
}
const asmFaults=['Normal','Sensor absent','Sensor drops','Actuator jam','Stop request']
function asmRun(parts,v,fault=0,target=0,interfaceScan=null){
 if(!Number.isInteger(target)||!parts[target]||!Number.isInteger(fault)||!asmFaults[fault])throw Error('Choose a module and a test.')
 const m=scReset(),frames=[],positions=parts.map(()=>0)
 let result='Scan limit',completed=0
 for(let scan=1;scan<=4000;scan++){
  const i=m.pc,s=parts[i],inject=i===target?fault:0,active=m.state===1
  const ready=i===0||positions[i-1]>=parts[i-1].travel*1000
  const raw=ready&&inject!==1&&!(active&&inject===2)?1<<s.input:0
  const bridge=interfaceScan?.(raw,i,scan,active)
  const inputs=bridge?bridge.accepted:raw
  const stop=active&&inject===4
  const q=scAdvance(v,m,inputs,true,stop,v.period)
  // Integer micrometers avoid drift at scan boundaries.
  if(q&&inject!==3)positions[i]+=v.period*s.speed
  let end=''
  if(m.state>=3)end=scStates[m.state]
  else if(positions[i]>s.limit*1000)end='Overtravel'
  else if(active&&!q){
   if(positions[i]<s.travel*1000)end='Short stroke'
   else{completed++;if(m.state===2)end='Complete'}
  }
  frames.push({scan,ms:scan*v.period,module:i+1,...bridge,inputs,stop:+stop,pc:m.pc,cycle:m.cycle,controller:m.state,request:q,output:end?0:q,mm:positions[i]/1000,state:end||scStates[m.state]})
  if(end){result=end;break}
 }
 return {result,completed,frames}
}
function asmReview(board,raw,vectors=null){
 const parts=asmClean(raw),v=asmProgram(board,parts)
 const baseline=asmRun(parts,v)
 function capture(r){
  if(!vectors)return
  for(const f of r.frames)vectors.push([+(f.scan===1),f.inputs,1,f.stop,v.period,f.pc,f.cycle,f.controller,f.request].join(' '))
 }
 capture(baseline)
 const checks=[['Line','Normal','Complete',baseline.result,baseline.frames.length]]
 parts.forEach((s,i)=>{
  for(let fault=1;fault<asmFaults.length;fault++){
   const r=asmRun(parts,v,fault,i)
   capture(r)
   checks.push([i+1+' '+s.name,asmFaults[fault],['','Timeout','Lost input','Short stroke','Stop'][fault],r.result,r.frames.length])
  }
 })
 return {parts,v,baseline,checks,pass:checks.every(a=>a[2]===a[3])}
}
function asmDiagram(parts,live=-1){
 const h=parts.length*60+76
 const label=(x,y,s)=>'<text x="'+x+'" y="'+y+'" fill="#e4f5ff" font-family="sans-serif" font-size="13">'+s+'</text>'
 let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 650 '+h+'" role="img" aria-label="Virtual signal wiring"><rect width="650" height="'+h+'" fill="#132f45" rx="10"/>'
 svg+=label(20,26,'READY SENSOR')+label(226,26,'CONTROLLER')+label(402,26,'INTERFACE')+label(518,26,'ACTUATOR')
 parts.forEach((s,i)=>{
  const y=57+i*60
  if(i===live)svg+='<rect x="6" y="'+(y-19)+'" width="638" height="52" fill="#20556a" rx="7"/>'
  svg+=label(20,y+4,asmSensors[s.sensor])+label(226,y+4,'I'+s.input)+label(300,y+4,'Q'+s.out)+label(402,y+4,asmInterfaces[s.drive])+label(518,y+4,asmDrives[s.drive])
  for(const x of [148,327])svg+='<path d="M'+x+' '+y+'h64l-6 -5m6 5l-6 5" stroke="#62dfca" fill="none" stroke-width="2"/>'
  svg+=label(20,y+24,String(i+1).padStart(2,'0')+'  '+s.name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+' · '+s.travel+' mm at '+s.speed+' mm/s')
 })
 return svg+label(20,h-10,'Logical signals only · No electrical connections or terminal assignments')+'</svg>'
}
function asmFiles(p,raw,fault=0,target=0){
 const vectors=[]
 const {parts,v,checks,pass}=asmReview(p.board,raw,vectors)
 const r=asmRun(parts,v,fault,target),bom=new Map()
 for(const s of parts){
  for(const item of [asmCatalog[s.type][0],asmDrives[s.drive],asmInterfaces[s.drive],asmSensors[s.sensor]])bom.set(item,(bom.get(item)||0)+1)
 }
 const keys=Object.keys(r.frames[0])
 const files={
  'Assembly.json':JSON.stringify({machine:p.id,board:p.board,parts,fault,target,program:v},null,2),
  'Virtual wiring.svg':asmDiagram(parts),
  'Signals.csv':csvTable([['Station','Name','Sensor','Input','Output','Interface','Actuator','Duration ms'],...parts.map((s,i)=>[i+1,s.name,asmSensors[s.sensor],'I'+s.input,'Q'+s.out,asmInterfaces[s.drive],asmDrives[s.drive],v.steps[i].hold])]),
  'Components.csv':csvTable([['Component','Quantity'],...bom]),
  'Checks.csv':csvTable([['Station','Test','Expected','Observed','Scans'],...checks]),
  'Trace.csv':csvTable([keys,...r.frames.map(f=>keys.map(k=>f[k]))]),
  'Readme.txt':[asmScope,'Standard checks: '+(pass?'Expected results':'Review required'),asmFaults[fault]+' at module '+(target+1)+' · '+r.result,
  'The model checks displacement and limits independently. The logical C sequence only reads ready inputs and issues timed requests. Model checks do not protect equipment.'].join('\n')
 }
 if(pass){
  files['Sequence.c']=scSource(v)
  files['Verify.c']=scHarness.replace('controller.c','Sequence.c')
  files['Vectors.txt']=vectors.join('\n')+'\n'
  files['Readme.txt']+='\nDesktop verification with a C99 compiler (exit code 0 means all controller requests and transitions matched):\ncc -std=c99 -Wall -Werror Verify.c -o verify\n./verify < Vectors.txt\nA jam is detected by the model only. The replay compares controller state and request, not physical displacement.'
 }
 return files
}
function asmStudio(p,stage,workspace=false){
 if(!Object.hasOwn(ebTargets,p.board))throw Error('Choose a supported firmware target before assembling modules.')
 const keys=Object.keys(asmPresets)
 let parts=structuredClone(p.assembly||asmPresets[keys[0]].map(asmPart))
 let selected=0,drag=null,review,trace,index=0,timer=0
 const el=k=>document.getElementById('am'+k)
 const options=list=>list.map((x,i)=>'<option value="'+i+'">'+esc(x)+'</option>').join('')
 const choices={sensor:asmSensors,drive:asmDrives,input:plcInputs.slice(0,8),out:plcCoils.slice(0,8)}
 const labels={name:'Station name',drive:'Actuator',sensor:'Ready sensor',input:'Input',out:'Request',travel:'Stroke · mm',speed:'Speed · mm/s',limit:'Limit · mm'}
 show('Modular machine builder',`<div id="amHome">
 <div class="spread"><strong>${esc(p.id)} · ${esc(p.board)}</strong><div class="row">
 <button id="amWorkspace" class="primary">Machine workspace</button><button id="amSave">Apply assembly</button><button id="amZip">Export package</button><button id="amStage" class="primary">Stage sequence</button></div></div>
 <p>${asmScope}</p>
 <div class="amLayout"><div><h3>Component library</h3>
 <div class="row"><select id="amPreset" aria-label="Assembly preset">${options(keys)}</select><button id="amLoad">Load</button></div>
 <p>Click to append or drag onto a station to insert before it.</p>
 <div id="amLibrary"></div></div>
 <div><div class="spread"><h3>Assembly · <span id="amTotal"></span></h3><button id="amMap">Auto map</button></div>
 <div id="amList"></div><div class="row"><button id="amUp" aria-label="Move earlier">↑</button><button id="amDown" aria-label="Move later">↓</button><button id="amRemove">Remove</button></div>
 <h3>Selected station</h3>
 <div id="amFields">${Object.keys(labels).map(k=>'<label>'+labels[k]+(choices[k]?'<select id="am'+k+'">'+options(choices[k])+'</select>':'<input id="am'+k+'" '+(k==='name'?'maxlength="24"':'type="number" min="1" max="10000"')+'>')+'</label>').join('')}</div></div>
 <div><div class="spread"><h3>Virtual commissioning</h3><select id="amFault" aria-label="Selected station fault">${options(asmFaults)}</select></div>
 <div id="amDiagram"></div><p id="amLive"></p><input id="amSeek" aria-label="Scan" type="range" min="0" value="0">
 <div class="row"><button id="amPlay">Play</button><button id="amStep">Step</button><button id="amEnd">End</button></div>
 <p id="amStatus" role="status"></p>
 <details><summary>Commissioning checks</summary><div id="amChecks"></div></details>
 <p>Faults target the selected station. Apply assembly stores the design in the project. Stage sequence replaces the build draft and clears its compiled result. Apply the build separately.</p></div></div></div>`)
 const pause=()=>{clearInterval(timer);timer=0;if(el('Play'))el('Play').textContent='Play'}
 modal.addEventListener('close',pause,{once:true})
 function showFrame(){
  const f=trace.frames[index]
  el('Diagram').innerHTML=asmDiagram(parts,f.module-1)
  el('Live').textContent=f.ms+' ms · '+parts[f.module-1].name+' · '+f.mm+' mm · '+f.state+' · '+vlMask(f.output,'Q')
  el('Seek').value=index
  el('End').disabled=el('Step').disabled=index===trace.frames.length-1
  if(el('End').disabled)pause()
 }
 function commission(){
  pause();index=0;review=trace=null
  try{
   review=asmReview(p.board,parts)
   trace=asmRun(parts,review.v,+el('Fault').value,selected)
   el('Seek').max=trace.frames.length-1
   showFrame()
   const n=review.checks.filter(a=>a[2]===a[3]).length
   el('Status').textContent=n+' / '+review.checks.length+' checks match · '+(+el('Fault').value?parts[selected].name+' · ':'')+trace.result+(review.pass?'':' · Review stroke limits before staging.')
   el('Status').className=review.pass?'':'bad'
   el('Checks').innerHTML=assistTable(['Station','Test','Expected','Observed','Scans'],review.checks)
  }catch(e){
   el('Status').className='bad';el('Status').textContent=e.message
   for(const k of ['Diagram','Live','Checks'])el(k).textContent=''
   el('End').disabled=el('Step').disabled=true
  }
  for(const k of ["Workspace","Play","Seek","Zip","Save"])el(k).disabled=!trace
  el('Stage').disabled=!review?.pass
 }
 function add(type,at){
  if(parts.length>=8)return
  const free=k=>Array.from({length:8},(_,i)=>i).find(i=>!parts.some(s=>s[k]===i))
  const s=asmPart(type,free('input'));s.out=free('out')
  parts.splice(at,0,s);selected=at;edit()
 }
 function move(from,to){
  parts.splice(to,0,parts.splice(from,1)[0]);selected=to;edit()
 }
 function source(b,value){
  b.draggable=true
  b.ondragstart=e=>{drag=value;e.dataTransfer.setData('text/plain',String(value))}
  b.ondragend=()=>{drag=null}
 }
 for(const [key,[name]] of Object.entries(asmCatalog)){
  const b=document.createElement('button')
  b.textContent='+  '+name;b.dataset.type=key;b.onclick=()=>add(key,parts.length)
  source(b,key);el('Library').append(b)
 }
 function cards(){
  el('List').replaceChildren(...parts.map((s,i)=>{
   const b=document.createElement('button')
   b.setAttribute('aria-pressed',i===selected)
   b.innerHTML='<b>'+String(i+1).padStart(2,'0')+'</b><span>'+esc(s.name)+'<small>I'+s.input+' → Q'+s.out+' · '+asmDrives[s.drive]+' · '+s.travel+' mm · '+(s.speed>0?asmDuration(s,scBase(p.board).period):'—')+' ms</small></span>'
   b.onclick=()=>{selected=i;edit()}
   source(b,i)
   b.ondragover=e=>{if(drag!==null)e.preventDefault()}
   b.ondrop=e=>{
    e.preventDefault()
    if(typeof drag==='number')move(drag,i)
    else if(typeof drag==='string')add(drag,i)
    drag=null
   }
   return b
  }))
  el('Up').disabled=selected===0;el('Down').disabled=selected===parts.length-1
  el('Remove').disabled=parts.length===1
  el('Total').textContent=parts.length+' / 8'
  for(const b of el('Library').children)b.disabled=parts.length===8
  commission()
 }
 function edit(){
  const s=parts[selected]
  for(const k of Object.keys(labels)){
   const field=el(k)
   field.value=s[k]
   field.oninput=()=>{s[k]=k==='name'?field.value:choices[k]?+field.value:field.valueAsNumber;cards()}
  }
  cards()
  el('List').children[selected].scrollIntoView({block:'nearest'})
 }
 el('Up').onclick=()=>move(selected,selected-1)
 el('Down').onclick=()=>move(selected,selected+1)
 el('Remove').onclick=()=>{parts.splice(selected,1);selected=Math.min(selected,parts.length-1);edit()}
 el('Map').onclick=()=>{parts.forEach((s,i)=>{s.input=s.out=i});edit()}
 el('Load').onclick=()=>{parts=asmPresets[keys[+el('Preset').value]].map(asmPart);selected=0;edit()}
 el('Fault').onchange=commission
 el('Seek').oninput=()=>{pause();index=+el('Seek').value;showFrame()}
 el('End').onclick=()=>{index=trace.frames.length-1;showFrame()}
 el('Step').onclick=()=>{pause();index++;showFrame()}
 el('Play').onclick=()=>{
  if(timer)return pause()
  if(index===trace.frames.length-1)index=0
  el('Play').textContent='Pause'
  timer=setInterval(()=>{index=Math.min(index+1,trace.frames.length-1);showFrame()},40)
 }
 el("Workspace").onclick=()=>safe(()=>{pause();lpWorkspace(job,parts,selected,i=>{selected=i;edit()})})
 el('Save').onclick=()=>safe(()=>{job=validate({...job,assembly:parts});markDirty();toast('Assembly applied. Save the project to retain it.')})
 el('Stage').onclick=()=>safe(()=>{stage(review.v);modal.close()})
 el('Zip').onclick=()=>safe(()=>download('Modular-machine.zip',engineeringZip(asmFiles(p,parts,+el('Fault').value,selected)),'application/zip'))
 edit()
 if(workspace)el("Workspace").click()
}
