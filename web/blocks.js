// Function calls expand into bounded, non-recursive stages of the C99 scan engine.
// A move occupies one logical output for its computed duration. Geometry stays in the simulator.
const fbKinds=['Relay','Actuator','Motor','Coordinated move']
function fbStep(n,axes,kind=0){
 return {name:fbKinds[kind]+' '+(n+1),kind,input:n%8,out:n%8,hold:200,timeout:500,point:Array(axes).fill(0),pause:false}
}
function fbExample(p){
 const a=fbStep(0,p.axes,2),b=fbStep(1,p.axes,3),c=fbStep(2,p.axes,1),d=fbStep(3,p.axes,3)
 a.name='Register stock';b.name='Position';c.name='Clamp';d.name='Return'
 b.point=mlDefaults(p).axes.map((v,i)=>i<2?Math.min(5,fmt(v.travel/2)):0)
 b.pause=true
 return {board:p.board,axes:p.axes,functions:[{name:'Feed',blocks:[a,b]},{name:'Process',blocks:[c,d]}],calls:[0,1],timing:scBase(p.board)}
}
function fbClean(raw){
 const name=s=>{
  if(typeof s!=='string'||!s.trim()||s.length>32||/[\x00-\x1f]/.test(s))throw Error('Use names of 1–32 characters.')
  return s.trim()
 }
 const int=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max
 if(!raw||!Object.hasOwn(platforms,raw.board)||typeof raw.board!=='string'||!int(raw.axes,5)||raw.axes<2)throw Error('Invalid block target.')
 const {board,axes}=raw
 if(!Array.isArray(raw.functions)||!raw.functions.length||raw.functions.length>8)throw Error('Use 1–8 routines.')
 const functions=raw.functions.map(f=>{
  if(!Array.isArray(f?.blocks)||!f.blocks.length||f.blocks.length>16)throw Error('Each routine needs 1–16 blocks.')
  return {name:name(f.name),blocks:f.blocks.map(b=>{
   if(!int(b?.kind,3)||!int(b.input,7)||!int(b.out,7)||!int(b.hold,60000)||!b.hold||!int(b.timeout,60000)||!b.timeout||typeof b.pause!=='boolean')throw Error('Check block type, channels and times from 1–60000 ms.')
   if(!Array.isArray(b.point)||b.point.length!==axes||b.point.some(x=>!Number.isFinite(x)||x<0||x>1e6))throw Error('Check each absolute position.')
   const {kind,input,out,hold,timeout,pause}=b
   return {name:name(b.name),kind,input,out,hold,timeout,pause,point:b.point.slice()}
  })}
 })
 if(new Set(functions.map(f=>f.name.toLowerCase())).size!==functions.length)throw Error('Give every routine a unique name.')
 if(!Array.isArray(raw.calls)||!raw.calls.length||raw.calls.length>16||raw.calls.some(n=>!int(n,functions.length-1)))throw Error('Use 1–16 calls to existing routines.')
 const {mhz,divider,period,stable,watch,repeat}=raw.timing||{}
 if(![mhz,divider,period,stable,watch,repeat].every(x=>int(x,65536)&&x>0))throw Error('Check scan timing and cycles.')
 return {board,axes,functions,calls:raw.calls.slice(),timing:{mhz,divider,period,stable,watch,repeat}}
}
function fbCompile(p,raw){
 const v=fbClean(raw),steps=[],axes=mlDefaults(p).axes
 if(v.board!==p.board||v.axes!==p.axes)throw Error('Project target changed. Load an example for this board or restore the original target.')
 const {period,repeat}=v.timing
 let pos=axes.map(()=>0)
 v.calls.forEach((id,call)=>{
  const fn=v.functions[id]
  fn.blocks.forEach((b,block)=>{
   const label=fn.name+' / '+b.name
   if(steps.length>=16)throw Error('Call '+(call+1)+' exceeds the 16-stage limit. Remove a call or shorten the routine.')
   const from=pos.slice()
   let move=null,hold=b.hold
   if(b.kind===3){
    try{move=jointMove(p,axes.map((a,i)=>({...a,from:pos[i],to:b.point[i]})))}
    catch(e){throw Error(label+' · '+e.message)}
    hold=Math.ceil(move.duration*1000/period-1e-9)*period
    pos=b.point.slice()
   }
   if(hold%period||b.timeout%period)throw Error(label+' · Use multiples of '+period+' ms for hold and timeout.')
   steps.push({label,id,call,block,from,move,pause:b.pause,kind:b.kind,
    stage:{name:b.name,input:b.input,out:b.out,hold,timeout:b.timeout}})
  })
 })
 if(repeat>1&&pos.some(x=>x!==0))throw Error('Return all axes to zero before repeating the program.')
 const sequence=scClean({board:v.board,...v.timing,steps:steps.map(s=>s.stage)})
 const profile=scTarget(p,sequence),tests=scChecks(sequence)
 if(tests.some(t=>!t.pass))throw Error('The sequence failed its virtual checks.')
 const target={...p,sequenceCore:sequence}
 const config=ebTargets[p.board]?ebClean(p.embedded?.board===p.board?p.embedded:ebDefault(p)):null
 const warnings=[]
 v.functions.forEach((f,i)=>{if(!v.calls.includes(i))warnings.push(f.name+' is unused.')})
 if(p.embedded&&p.embedded.board!==p.board)warnings.push('The saved build targets another board. Reset the build profile.')
 let recipe=null,memory=null
 if(config){
  try{recipe=ebRecipe(target,config)}catch(e){warnings.push('Build settings · '+e.message)}
  if(recipe&&config.elf)try{
   const {image,...usage}=ebInspect(recipe,Uint8Array.from(atob(config.elf),c=>c.charCodeAt(0)))
   memory=usage
   if(!usage.fit)warnings.push('Measured image exceeds the memory budget.')
  }catch(e){warnings.push('Stored image · '+e.message)}
 }
 return {v,steps,axes,sequence,profile,tests,recipe,memory,warnings}
}
function fbStale(p){
 if(!p.blockStudio||!p.sequenceCore)return true
 const v=p.blockStudio
 if(v.board!==p.board||v.axes!==p.axes)return true
 return JSON.stringify(fbCompile(p,v).sequence)!==JSON.stringify(scClean(p.sequenceCore))
}
function fbTrace(m,fault=0,at=0){
 if(!Number.isInteger(fault)||!scFaults[fault]||!Number.isInteger(at)||!m.steps[at])throw Error('Choose a valid stage and scenario.')
 let elapsed=0,pos=m.axes.map(()=>0)
 return scTrace(m.sequence,fault,at).map((f,i)=>{
  const step=f.state===2?m.steps.at(-1):m.steps[f.pc]
  if(f.q){
   elapsed+=m.sequence.period
   if(step.move)pos=step.move.at(Math.min(1,elapsed/step.stage.hold)).map(a=>fmt(a.position))
  }else elapsed=0
  return {...f,scan:i+1,stage:f.state===2?m.steps.length:f.pc+1,label:step.label,position:pos.slice(),breakpoint:step.pause&&elapsed===m.sequence.period&&!!f.q}
 })
}
function fbFiles(p,raw,fault=0,at=0){
 const m=fbCompile(p,raw),trace=fbTrace(m,fault,at),files=scFiles(p,m.sequence)
 const json=x=>JSON.stringify(x,null,2)
 files['Blocks.json']=json(m.v)
 files['Build-review.json']=json({target:p.board,scenario:scFaults[fault],stage:at+1,axes:m.axes,warnings:m.warnings,memory:m.memory})
 files['Expansion.csv']=csvTable([['Call','Routine','Block','Type','Hold ms','Breakpoint'],...m.steps.map(s=>[s.call+1,m.v.functions[s.id].name,s.stage.name,fbKinds[s.kind],s.stage.hold,s.pause])])
 files['Trace.csv']=csvTable([['Scan','Time ms','Stage','Routine / block','State','Inputs','Outputs','Guard','Stop','Break',...[...'XYZAB'.slice(0,p.axes)]],
  ...trace.map(f=>[f.scan,f.time,f.stage,f.label,scStates[f.state],f.inputs,f.q,f.guard,f.stop,f.breakpoint,...f.position])])
 files['README.txt']+='\nThe C model controls logical output timing only. Positions are simulated in Trace.csv. Input and output columns are decimal bit masks. Breakpoints pause the viewer only. Do not flash.'
 if(m.recipe){
  const config={...m.recipe.config}
  if(m.memory)config.elf=p.embedded.elf
  for(const [name,data] of Object.entries(ebFiles({...p,sequenceCore:m.sequence},config)))files['Target/'+name]=data
 }
 return files
}
function fbView(){
 return `<div class="spread"><h2>Firmware blocks</h2><div class="row"><button id="fbExample">Load example</button>
 <button id="fbImport">Copy sequence</button><button id="fbZip">Block project ZIP</button>
 <button id="fbSave" class="primary">Apply blocks</button>${ebTargets[job.board]?'<button id="fbBuild">Apply and open build</button>':''}</div></div>
 <p>Draft · Calls run in order. Each block waits for its sensor, then holds one virtual output. The sensor must stay active. Positions are simulated only. No device writes.</p>
 <div id="fbGrid"><div>
 <div class="panel"><div class="spread"><h3>Call order</h3><button id="fbCall">+ Call</button></div><div id="fbCalls"></div></div>
 <div class="panel"><div class="spread"><h3>Routines</h3><button id="fbNew">+ Routine</button></div>
 <div id="fbRoutines" class="row"></div><div class="spread"><label>Routine name<input id="fbName" maxlength="32"></label><button id="fbDelete">Delete routine</button></div>
 <div id="fbList"></div><div class="row" id="fbPalette"></div><p>Editing a routine changes every call to it.</p>
 <div id="fbEdit" class="fields"></div></div>
 <details class="panel"><summary>Scan timing and repeat</summary><div id="fbTiming" class="fields"></div></details></div>
 <div><div class="panel"><div class="spread"><h3>Virtual debugger</h3><strong id="fbState"></strong></div>
 <div class="fields"><label>Scenario<select id="fbFault"></select></label><label>Inject at stage<select id="fbAt"></select></label></div>
 <p id="fbError" role="alert" class="bad"></p><div id="fbDebug">
 <div id="fbScreen"></div><div id="fbGraph"></div><input id="fbRange" type="range" min="0" aria-label="Execution scan">
 <div class="row"><button id="fbFirst">Rewind</button><button id="fbStep">Step scan</button><button id="fbBreak">Next breakpoint</button><button id="fbEnd">Run to end</button></div>
 <p>Breakpoints stop at the first active scan. Faults are injected on the first cycle. XYZ in mm, AB in degrees.</p></div></div>
 <div class="panel"><h3>Target and build review</h3><div id="fbReport"></div><details><summary>Expanded stages</summary><div id="fbStages"></div></details><details><summary>Generated C99</summary><pre id="fbSource"></pre></details></div></div></div>`
}
function startBlocks(){
 let p=job
 const el=k=>$('#fb'+k)
 let v=structuredClone(p.blockStudio||fbExample(p)),id=0,index=0,m,frames=[],cursor=0
 const list=(a,i)=>a.map((x,j)=>'<option value="'+j+'" '+(i===j?'selected':'')+'>'+esc(x)+'</option>').join('')
 const tags=prefix=>Array.from({length:8},(_,i)=>prefix+i)
 const buttons=['Save','Build','Zip'].filter(k=>el(k))
 el('Fault').innerHTML=list(scFaults.slice(0,7),0)
 function frame(n){
  if(!frames.length)return
  cursor=Math.min(frames.length-1,Math.max(0,n))
  const f=frames[cursor],s=m.steps[f.pc]
  el('Range').value=cursor
  el('Marker').setAttribute('d','M'+(50+530*cursor/Math.max(1,frames.length-1))+' 10V'+(m.axes.length*33+32))
  el('State').textContent=scStates[f.state]
  const bank=(prefix,bits)=>'<div class="fbBank">'+tags(prefix).map((tag,j)=>'<span class="'+(bits&(1<<j)?'fbOn':'')+'">'+tag+'</span>').join('')+'</div>'
  el('Screen').innerHTML='<div class="spread"><b>'+esc(f.state===2?'Cycle complete':s.label)+'</b><span>'+f.time+' ms</span></div>'+
   '<p>Scan '+f.scan+' / '+frames.length+' · Cycle '+Math.min(f.cycle+1,v.timing.repeat)+(f.breakpoint?' · Breakpoint':'')+'</p>'+
   bank('I',f.inputs)+bank('Q',f.q)+
   f.position.map((x,i)=>'<div class="fbAxis"><b>'+'XYZAB'[i]+'</b><progress value="'+x+'" max="'+m.axes[i].travel+'"></progress><span>'+x+'</span></div>').join('')+
   '<div>Guard '+(f.guard?'closed':'open')+' · Stop '+(f.stop?'requested':'clear')+'</div>'
  el('Step').disabled=el('End').disabled=cursor===frames.length-1
  el('Break').disabled=!frames.some((t,i)=>i>cursor&&t.breakpoint)
 }
 function replay(){
  if(!m)return
  frames=fbTrace(m,+el('Fault').value,+el('At').value)
  el('Graph').innerHTML=fbGraph(m,frames)
  el('Range').max=frames.length-1;frame(0)
 }
 function check(){
  buttons.forEach(k=>el(k).disabled=true)
  m=null;frames=[]
  for(const k of ['State','Report','Stages','Source','Error','Screen'])el(k).textContent=''
  el('Debug').hidden=true
  try{
   m=fbCompile(p,v)
   const stage=Math.min(+el('At').value,m.steps.length-1)
   el('At').innerHTML=list(m.steps.map((s,i)=>(i+1)+' · '+s.label),stage)
   const r=m.recipe,u=m.memory
   el('Report').innerHTML='<b>'+esc(m.profile.part)+' · '+m.steps.length+' / 16 stages</b><p>'+m.tests.length+' virtual checks passed · '+m.sequence.period+' ms scan</p>'+
    (r?'<p>'+esc(mtTool(p.board))+'-gcc · '+r.key+'</p><p>Budget after reserves · '+(r.flash-r.config.boot)+' B flash · '+(r.ram-r.config.stack)+' B RAM</p>':'<p>Host C99 replay only for this target or configuration.</p>')+
    (u?'<p>Measured ELF · '+u.flash+' B flash · '+u.ram+' B static RAM · '+(u.fit?'Within reserves':'Over budget')+'</p>':'<p>Actual usage requires a matching compiled ELF.</p>')+
    m.warnings.map(t=>'<p class="bad">'+esc(t)+'</p>').join('')
   el('Stages').innerHTML=m.steps.map((s,i)=>'<p>'+(i+1)+' · '+esc(s.label)+' · I'+s.stage.input+' → Q'+s.stage.out+' · '+s.stage.hold+' ms</p>').join('')
   el('Source').textContent=scSource(m.sequence)
   replay()
   el('Debug').hidden=false
   buttons.forEach(k=>el(k).disabled=false)
  }catch(e){m=null;el('Error').textContent=e.message}
 }
 function fields(box,obj,defs){
  box.innerHTML=defs.map(([k,label,opts])=>'<label>'+label+(opts?'<select aria-label="'+esc(label)+'">'+list(opts,obj[k])+'</select>':'<input '+(k==='name'?'maxlength="32"':'type="number" min="0" step="any"')+'>')+'</label>').join('')
  defs.forEach(([k,,opts],i)=>{
   const input=box.children[i].firstElementChild
   if(!opts)input.value=obj[k]??''
   input.oninput=()=>{
    obj[k]=opts?+input.value:k==='name'?input.value:input.valueAsNumber
    if(k==='kind'){render();return}
    refreshNames();check()
   }
  })
 }
 function refreshNames(){
  const fn=v.functions[id]
  el('Routines').children[id].textContent=fn.name||'Unnamed'
  el('Calls').querySelectorAll('select').forEach(sel=>sel.options[id].text=fn.name)
  fn.blocks.forEach((b,i)=>el('List').children[i].firstElementChild.textContent=(b.pause?'● ':'')+(i+1)+' · '+b.name+' · I'+b.input+' → Q'+b.out)
 }
 function rows(box,items,calls){
  box.innerHTML=items.map((a,i)=>'<div class="fbRow">'+(calls?'<select aria-label="Call '+(i+1)+'">'+list(v.functions.map(t=>t.name),a)+'</select>':'<button class="'+(i===index?'primary':'')+'"></button>')+
   ['Up','Down','Remove'].map((s,j)=>'<button aria-label="'+s+' '+(calls?'call ':'block ')+(i+1)+'">'+['↑','↓','×'][j]+'</button>').join('')+'</div>').join('')
  Array.from(box.children).forEach((row,i)=>{
   const [item,up,down,del]=row.children
   if(calls)item.onchange=()=>{v.calls[i]=+item.value;check()}
   else item.onclick=()=>{index=i;render()}
   up.disabled=!i;down.disabled=i===items.length-1;del.disabled=items.length===1
   const move=j=>{
    const a=items.splice(i,1)[0]
    if(j>=0)items.splice(j,0,a)
    if(!calls)index=j>=0?j:Math.min(i,items.length-1)
    render()
   }
   up.onclick=()=>move(i-1);down.onclick=()=>move(i+1);del.onclick=()=>move(-1)
  })
 }
 function render(){
  const fn=v.functions[id],b=fn.blocks[index]
  const axes=[...'XYZAB'.slice(0,v.axes)]
  el('Routines').innerHTML=v.functions.map((f,i)=>'<button class="'+(i===id?'primary':'')+'">'+esc(f.name)+'</button>').join('')
  Array.from(el('Routines').children).forEach((x,i)=>x.onclick=()=>{id=i;index=0;render()})
  el('Name').value=fn.name
  el('New').disabled=v.functions.length>=8
  el('Delete').disabled=v.functions.length===1||v.calls.includes(id)
  el('Delete').title='Remove all calls to this routine before deleting it.'
  el('Call').disabled=v.calls.length>=16
  rows(el('Calls'),v.calls,true);rows(el('List'),fn.blocks,false)
  refreshNames()
  fields(el('Timing'),v.timing,[['period','Scan · ms'],['stable','Stable samples'],['watch','Watchdog · ms'],['repeat','Cycles'],['mhz','Timer MHz'],['divider','Divisor']])
  fields(el('Edit'),b,[['name','Block name'],['kind','Action',fbKinds],['input','Required sensor',tags('I')],['out','Logical output',tags('Q')],['timeout','Input timeout · ms'],...(b.kind===3?[]:[['hold','Hold · ms']])])
  if(b.kind===3){
   const coords=document.createElement('div')
   coords.className='fields fbWide';el('Edit').append(coords)
   fields(coords,b.point,axes.map((a,i)=>[i,a+' target · '+(i<3?'mm':'°')]))
  }
  el('Edit').insertAdjacentHTML('beforeend','<label class="row fbWide"><input type="checkbox" id="fbPause"> Break on activation</label>')
  el('Pause').checked=b.pause
  el('Pause').onchange=()=>{b.pause=el('Pause').checked;refreshNames();check()}
  el('Palette').innerHTML=fbKinds.map(t=>'<button>+ '+t+'</button>').join('')
  Array.from(el('Palette').children).forEach((x,k)=>{
   x.disabled=fn.blocks.length===16
   x.onclick=()=>{index=fn.blocks.length;fn.blocks.push(fbStep(index,v.axes,k));render()}
  })
  check()
 }
 el('Name').oninput=e=>{v.functions[id].name=e.target.value;refreshNames();check()}
 el('New').onclick=()=>{
  id=v.functions.length;index=0
  v.functions.push({name:'Routine '+(id+1),blocks:[fbStep(0,v.axes)]})
  render()
 }
 el('Delete').onclick=()=>{v.functions.splice(id,1);v.calls=v.calls.map(n=>n>id?n-1:n);id=index=0;render()}
 el('Call').onclick=()=>{v.calls.push(id);render()}
 el('First').onclick=()=>frame(0);el('Step').onclick=()=>frame(cursor+1);el('End').onclick=()=>frame(frames.length-1)
 el('Break').onclick=()=>frame(frames.findIndex((f,i)=>i>cursor&&f.breakpoint))
 el('Range').oninput=e=>frame(+e.target.value)
 el('Fault').onchange=el('At').onchange=replay
 el('Example').onclick=()=>{v=fbExample(p);id=index=0;render()}
 el('Import').disabled=!p.sequenceCore||p.sequenceCore.board!==p.board
 el('Import').onclick=()=>{
  const {steps,...timing}=scClean(p.sequenceCore)
  v={board:p.board,axes:p.axes,timing,functions:[{name:'Sequence',blocks:steps.map((s,i)=>({...fbStep(i,p.axes),...s}))}],calls:[0]}
  id=index=0;render()
 }
 el('Zip').onclick=()=>safe(()=>download('Firmware-blocks.zip',engineeringZip(fbFiles(p,v,+el('Fault').value,+el('At').value)),'application/zip'))
 function apply(build){
  const next=fbCompile(p,v)
  const changed=!!p.sequenceCore&&JSON.stringify(scClean(p.sequenceCore))!==JSON.stringify(next.sequence)
  if(changed&&!confirm('Replace the applied sequence with these stages? Any previously compiled image must be checked again.'))return
  job=validate({...p,blockStudio:next.v,sequenceCore:next.sequence})
  p=job;markDirty()
  if(build){tab=35;editor();scrollTo(0,0)}
  else{toast('Blocks and sequence applied. Save the project.')}
 }
 el('Save').onclick=()=>safe(()=>apply(false))
 if(el('Build'))el('Build').onclick=()=>safe(()=>apply(true))
 render()
}
// Keep a common scale for all samples of each axis so short moves stay legible.
function fbGraph(m,frames){
 const right=580,x=i=>50+(right-50)*i/Math.max(1,frames.length-1)
 const height=m.axes.length*33+55
 let svg='<svg viewBox="0 0 600 '+height+'" role="img" aria-label="Axis positions by scan, scaled independently" font-size="12" font-family="Arial,sans-serif"><rect width="600" height="'+height+'" fill="#eef5f8" rx="8"/>'
 for(const [i] of m.axes.entries()){
  const top=13+i*33,max=Math.max(...frames.map(f=>f.position[i]))
  const values=frames.map((f,j)=>[x(j),top+24-22*f.position[i]/(max||1)])
  const points=values.filter((v,j)=>!j||j===values.length-1||values[j-1][1]!==v[1]||values[j+1][1]!==v[1])
  svg+='<text x="8" y="'+(top+17)+'" fill="#14344b">'+'XYZAB'[i]+'</text><text x="49" y="'+(top+10)+'" fill="#486175">'+max+(i<3?' mm':'°')+'</text><path d="M50 '+(top+24)+'H580" stroke="#b5cbd6"/><polyline fill="none" stroke="#04776b" stroke-width="2" points="'+points.map(([x,y])=>fmt(x)+','+fmt(y)).join(' ')+'"/>'
 }
 for(const [j,f] of frames.entries())if(f.breakpoint)svg+='<circle cx="'+x(j)+'" cy="7" r="4" fill="#d76a1e"/>'
 return svg+'<path id="fbMarker" stroke="#c54b1d" stroke-width="2"/><text x="10" y="'+(height-10)+'" fill="#304860">Peak per axis · orange dots mark breakpoints</text><text x="580" y="'+(height-10)+'" text-anchor="end" fill="#304860">'+frames.length+' scans</text></svg>'
}
