// Closed-loop scan order: sample plant, execute logical controller, integrate motion.
const lbScope='Virtual sheet line only. Ideal velocities, spring return and instant stops. No physical I/O, braking model or safety approval.'
const lbFields={station:'Press X · mm',exit:'Exit X · mm',limit:'X limit · mm',stroke:'Press depth · mm',zLimit:'Z limit · mm',speed:'Belt · mm/s',rate:'Press · mm/s',tol:'Registration ± mm'}
const lbTags=['Stock','Aligned','Ready to eject','Feed','Press','Eject']
const lbFaults=['Normal','Guard open','Stop request','Feeder jam','Registration sensor off','Press stuck down','Jam + false registration']
function lbDefault(){
 return {station:100,exit:250,limit:275,stroke:20,zLimit:24,speed:500,rate:200,tol:2,pins:[0,1,2,0,1,2]}
}
function lbClean(raw){
 const c={}
 for(const [k,name] of Object.entries(lbFields)){
  const n=raw?.[k]
  if(!Number.isFinite(n)||n<.01||n>10000)throw Error(name+' must be between 0.01 and 10000.')
  c[k]=n
 }
 if(c.station<=c.tol||c.station+c.tol>=c.exit)throw Error('Place the registration window between the feeder and exit.')
 const pins=raw.pins
 if(!Array.isArray(pins)||pins.length!==6||!pins.every(n=>Number.isInteger(n)&&n>=0&&n<8)||
  new Set(pins.slice(0,3)).size!==3||new Set(pins.slice(3)).size!==3)throw Error('Choose three distinct inputs and three distinct outputs.')
 return {...c,pins:pins.slice()}
}
function lbExample(board){
 return {...scBase(board),steps:['Feed sheet','Press sheet','Eject sheet'].map((name,i)=>({
  name,input:i,out:i,hold:[200,100,300][i],timeout:500,logic:{...vlDefault(),kind:'Motor'}
 }))}
}
function lbRun(program,raw,fault=0,at=1,interlock=null){
 const v=scClean(program),c=lbClean(raw),m=scReset(),frames=[]
 if(!Number.isInteger(fault)||!lbFaults[fault]||!Number.isInteger(at)||at<1||at>4000)throw Error('Select a scenario and injection scan from 1 to 4000.')
 const [stock,mark,ready,feed,press,eject]=c.pins.map(n=>1<<n)
 const dx=c.speed*v.period/1000,dz=c.rate*v.period/1000,eps=1e-8
 let x=0,z=0,pressed=false,ejected=false,count=0,peakX=0,peakZ=0,reason='',injected=false
 for(let scan=1;scan<=4000;scan++){
  if(m.cycle>count){count++;x=z=0;pressed=ejected=false}
  const f=scan>=at?fault:0
  const aligned=Math.abs(x-c.station)<=c.tol+eps
  const inputs=stock|(f===6||aligned&&f!==4?mark:0)|(pressed&&!z?ready:0)
  const stage=m.pc,cycle=m.cycle+1
  const request=scAdvance(v,m,inputs,f!==1,f===2,v.period)
  if(f===1||f===2||f===3&&request===feed||f===4&&aligned||
   f===5&&z>0&&request!==press||f===6&&(!aligned||request===feed))injected=true
  const plc=interlock?.({inputs,request,aligned,permit:f!==1&&f!==2&&m.state<3})
  const belt=request===feed||request===eject
  if(m.state>=3)reason=scStates[m.state]
  else if(plc&&(plc.mask&7)!==request)reason="Interlock"
  else if(request&&!(request&(feed|press|eject)))reason='Unmapped output'
  else if(belt&&z>0)reason='Collision · belt under lowered press'
  else if(request===press&&!aligned)reason='Collision · sheet out of register'
  else if(request===eject&&!pressed)reason='Unpressed sheet'
  else if(request===feed&&pressed)reason='Repeated feed'
  else{
   if(belt&&!(request===feed&&(f===3||f===6)))x+=dx
   if(request===eject)ejected=true
   if(request===press)z+=dz
   else if(f!==5)z=Math.max(0,z-dz)
   if(z<eps)z=0
   if(z>=c.stroke-eps)pressed=true
   if(x>c.limit+eps)reason='X travel exceeded'
   else if(z>c.zLimit+eps)reason='Z travel exceeded'
   else if(m.cycle>count&&(!pressed||z||x<c.exit-eps||!ejected))reason='Incomplete transfer'
  }
  peakX=Math.max(peakX,x);peakZ=Math.max(peakZ,z)
  frames.push({scan,time:scan*v.period,cycle,stage,state:m.state,inputs,request,q:reason?0:request,x:fmt(x),z:fmt(z),pressed,fault:f,...(plc?{plcInputs:plc.inputs,outputs:reason?0:plc.mask}:{})})
  if(reason||m.state===2)break
 }
 if(!reason&&m.state!==2)reason='Scan budget exceeded'
 return {frames,reason:reason||'Complete',injected,completed:m.cycle-(reason&&m.cycle>count?1:0),peakX:fmt(peakX),peakZ:fmt(peakZ)}
}
function lbChecks(v,c){
 const expected=['Complete','Guard','Stop','Timeout','Timeout','Timeout','Collision · sheet out of register']
 const normal=lbRun(v,c)
 const firstMotion=normal.frames.find(f=>f.q)?.scan
 const scenarios=lbFaults.map((name,i)=>({name,i,scan:1}))
 for(const i of [1,2])scenarios.push({name:lbFaults[i]+' after motion starts',i,scan:(firstMotion||0)+1})
 return scenarios.map(({name,i,scan})=>{
  const r=i?lbRun(v,c,i,scan):normal
  const last=r.frames.at(-1)
  const waitingFor=[3,4].includes(i)?c.pins[1]:c.pins[2]
  const relevant=r.reason!=='Timeout'||v.steps[last.stage].input===waitingFor
  const ok=normal.reason==='Complete'&&(!i||r.injected)&&r.reason===expected[i]&&relevant&&!last.q
  return [name,expected[i],r.reason,r.frames.length,ok?'Expected':'Review',scan]
 })
}
function lbFiles(p,v,c,fault,at){
 if(v.board!==p.board)throw Error('Select a matching controller profile.')
 const r=lbRun(v,c,fault,at),checks=lbChecks(v,c)
 const keys=Object.keys(r.frames[0])
 return {'Study.json':JSON.stringify({machine:p.id,board:p.board,program:v,model:c,fault,at},null,2),
 'Checks.csv':csvTable([['Scenario','Expected','Observed','Scans','Result','Inject at'],...checks]),
 'Trace.csv':csvTable([keys,...r.frames.map(row=>keys.map(k=>row[k]))]),
 'Report.txt':[p.id+' · '+p.board,lbScope,lbFaults[fault]+' from scan '+at+' · '+r.reason,
 'Final stage: '+v.steps[r.frames.at(-1).stage].name,'Fault applied: '+r.injected,'Completed sheets: '+r.completed,'Peak X / Z (mm): '+r.peakX+' / '+r.peakZ,
 'Standard checks requiring review: '+checks.filter(a=>a[4]==='Review').length,
 'An expected collision means the model blocked a controller request. Review the program before any bench work.',
 'Stage is zero based. Inputs sampled before motion. Request is controller intent, q is the simulated output after protection. Positions are end-of-scan mm. Codes: '+scStates.join(', ')].join('\n')}
}
function lbScene(c,f){
 const span=Math.max(c.exit,c.limit,f.x),sx=x=>60+590*x/span
 const x=sx(f.x),head=sx(c.station),end=sx(c.exit),limit=sx(c.limit)
 const ram=44*f.z/Math.max(c.stroke,f.z),on=n=>!!((n<3?f.inputs:f.q)&1<<c.pins[n])
 const lamp=n=>on(n)?'#6be9c8':'#526c81'
 return `<svg viewBox="0 0 720 260" role="img" aria-label="Sheet at ${f.x} mm, press depth ${f.z} mm">
 <defs><pattern id="lbGrid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" stroke="#23465d" fill="none"/></pattern></defs>
 <rect width="720" height="260" fill="url(#lbGrid)"/>
 <path d="M${end} 47V211" stroke="#77dfca" stroke-dasharray="4 4"/>
 <path d="M${limit} 47V211" stroke="#ff9468" stroke-width="2"/>
 <g fill="#daebf6" font-size="13"><text x="22" y="28">FEEDER</text><text x="${head}" y="28" text-anchor="middle">PRESS</text><text x="${end}" y="28" text-anchor="middle">EXIT</text></g>
 <rect x="21" y="152" width="678" height="46" rx="23" stroke="#86afc6" stroke-width="4" fill="#183147"/>
 ${Array.from({length:15},(_,i)=>`<g transform="translate(${45+45*i} 175) rotate(${f.x*4})"><circle r="15" fill="#355871"/><path d="M-10 0H10" stroke="#91b9c9" stroke-width="3"/></g>`).join('')}
 <path d="M28 144V92H92V144" fill="none" stroke="#769ab2" stroke-width="6"/>
 ${[0,1,2,3].map(i=>`<rect x="34" y="${108+i*8}" width="52" height="5" fill="#d3b681"/>`).join('')}
 <rect x="${x-31}" y="140" width="62" height="10" rx="2" fill="${f.pressed?'#68e2c6':'#ffd387'}"/>
 <path d="M${x} 140v10" stroke="#17344a" stroke-width="3"/>
 <g transform="translate(${head} 0)">
 <rect x="-43" y="43" width="86" height="25" rx="5" fill="#427192"/>
 <rect x="-11" y="68" width="22" height="${16+ram}" fill="#aecadd"/>
 <rect x="-36" y="${84+ram}" width="72" height="12" rx="3" fill="${on(4)?'#ffaa65':'#7faabe'}"/>
 <path d="M0 97V139" stroke="${lamp(1)}" stroke-dasharray="3 4"/></g>
 ${lbTags.map((label,i)=>`<circle cx="${23+117*i}" cy="231" r="6" fill="${lamp(i)}"/><text x="${35+117*i}" y="235" font-size="12" fill="#e2f0fc">${i<3?'I':'Q'}${c.pins[i]} ${label}</text>`).join('')}
 </svg>`
}
function lbStudio(p,stage){
 const current=p.sequenceCore?.board===p.board?p.sequenceCore:null
 const supported=Object.hasOwn(ebTargets,p.board)
 if(!supported)throw Error('Choose a firmware build target before opening the sheet line.')
 const el=k=>document.getElementById('lb'+k)
 const options=list=>list.map((s,i)=>'<option value="'+i+'">'+esc(s)+'</option>').join('')
 show('Virtual commissioning · Sheet line',`<div id="lbHome">
 <div class="spread"><div><strong>${esc(p.id)} · ${esc(p.board)}</strong><p>${lbScope}</p></div><div class="row">
 <button id="lbSave">Apply model</button><button id="lbUse">Stage example</button><button id="lbZip" class="primary">Export report ZIP</button></div></div>
 <div class="lbLayout"><div>
 <div class="lbInputs"><label>Controller<select id="lbSource"><option value="demo">Sheet line example</option><option value="draft" ${current?'':'disabled'}>Build manager sequence</option></select></label>
 <label>Scenario<select id="lbFault">${options(lbFaults)}</select></label>
 <label>From scan<input id="lbAt" type="number" min="1" max="4000" value="1"></label></div>
 <div id="lbView"></div><div id="lbLive"></div>
 <input type="range" aria-label="Commissioning scan" id="lbSeek" min="1" value="1">
 <div class="row"><button id="lbStart">Reset</button><button id="lbPlay" class="primary">Play</button><button id="lbStep">Step</button><button id="lbEnd">End</button><select id="lbSpeed" aria-label="Playback speed"><option value=".1">0.1×</option><option value=".25" selected>0.25×</option><option value="1">1×</option></select><button id="lbInject">Inject here</button></div>
 <p id="lbResult" role="status"></p>
 <details open><summary>Automatic checks · expected collisions are blocked by the model</summary><div id="lbTests"></div></details></div>
 <div><div class="spread"><h3>Line settings</h3><button id="lbReset">Defaults</button></div>
 <div id="lbFields">${Object.entries(lbFields).map(([k,name])=>'<label>'+name+'<input type="number" step="any" id="lb'+k+'"></label>').join('')}</div>
 <h3>Virtual wiring</h3><div id="lbPins">${lbTags.map((tag,i)=>'<label>'+tag+'<select id="lbPin'+i+'">'+options(Array.from({length:8},(_,j)=>(i<3?'I':'Q')+j))+'</select></label>').join('')}</div>
 <p>Other inputs stay low. Stock stays high for one sheet per cycle. The press returns when released. Ready requires a full stroke and return.</p>
 <p>Choose a fault and use Inject here at the desired scan. Apply model saves geometry and wiring with the project. Stage example replaces the build draft and clears its compiled result.</p>
 </div></div></div>`)
 let v,c,r,index=0,timer=0,fault,at
 const pause=()=>{clearInterval(timer);timer=0;if(el('Play'))el('Play').textContent='Play'}
 modal.addEventListener('close',pause,{once:true})
 function draw(){
  const f=r.frames[index]
  el('View').innerHTML=lbScene(c,f)
  el('Live').textContent='Scan '+f.scan+' / '+r.frames.length+' · '+f.time+' ms · Sheet '+f.cycle+' · '+v.steps[f.stage].name+' · '+scStates[f.state]+' · X '+f.x+' mm · Z '+f.z+' mm'
  el('Seek').value=index+1
  el('Step').disabled=el('End').disabled=index===r.frames.length-1
  if(el('End').disabled)pause()
 }
 function run(position=0){
  pause()
  try{
   v=scClean(el('Source').value==='demo'?lbExample(p.board):current)
   const raw=Object.fromEntries(Object.keys(lbFields).map(k=>[k,el(k).valueAsNumber]))
   raw.pins=lbTags.map((_,i)=>+el('Pin'+i).value)
   c=lbClean(raw);fault=+el('Fault').value;at=el('At').valueAsNumber
   r=lbRun(v,c,fault,at)
   el('Seek').max=r.frames.length
   index=Math.min(position,r.frames.length-1)
   draw()
   el('Result').textContent='Run result · '+r.reason+' · '+r.completed+' completed · Peak X '+r.peakX+' mm / Z '+r.peakZ+' mm'+(fault&&!r.injected?' · Fault never reached':'')
   el('Result').className=r.reason==='Complete'&&!fault?'':'bad'
   el('Tests').innerHTML=assistTable(['Scenario','Expected','Observed','Scans','Check','Inject at'],lbChecks(v,c))
  }catch(e){
   r=null
   for(const k of ['Tests','Live','View'])el(k).textContent=''
   el('Result').className='bad';el('Result').textContent=e.message
  }
  for(const k of ['Play','Start','Seek','Save','Zip'])el(k).disabled=!r
  if(!r)el('Step').disabled=el('End').disabled=true
  el('Use').disabled=!r||el('Source').value!=='demo'
  el('Inject').disabled=!r||!fault
 }
 function load(raw){
  for(const k of Object.keys(lbFields))el(k).value=raw[k]
  raw.pins.forEach((n,i)=>el('Pin'+i).value=n)
  run()
 }
 for(const control of el('Home').querySelectorAll('input,select'))control.oninput=()=>run()
 el("Fault").oninput=()=>{el("At").value=+el("Fault").value?index+1:1;run(index)}
 el('Speed').oninput=pause
 el('Seek').oninput=()=>{pause();index=+el('Seek').value-1;draw()}
 el('Start').onclick=()=>{pause();index=0;draw()}
 el('Step').onclick=()=>{pause();index++;draw()}
 el('End').onclick=()=>{index=r.frames.length-1;draw()}
 el('Play').onclick=()=>{
  if(timer)return pause()
  if(index===r.frames.length-1)index=0
  const start=performance.now(),base=index
  el('Play').textContent='Pause'
  timer=setInterval(()=>{
   index=Math.min(r.frames.length-1,base+Math.floor((performance.now()-start)*+el('Speed').value/v.period))
   draw()
  },25)
 }
 el('Inject').onclick=()=>{el('At').value=index+1;run(index)}
 el('Reset').onclick=()=>load(lbDefault())
 el('Save').onclick=()=>safe(()=>{job=validate({...job,lineBench:c});markDirty();toast('Model applied. Save the project to retain it.')})
 el('Use').onclick=()=>safe(()=>{stage(v);modal.close()})
 el('Zip').onclick=()=>safe(()=>download('Sheet-line.zip',engineeringZip(lbFiles(p,v,c,fault,at)),'application/zip'))
 load(p.lineBench||lbDefault())
}
