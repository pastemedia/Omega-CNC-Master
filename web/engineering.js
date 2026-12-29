// Diagram coordinates are screen units. Virtual station wires are independent of physical pins.
function sceneNodes(blocks){
 const inputs=new Set(),outputs=new Set()
 for(const b of blocks){
  const kind=labKind(b.op)
  if(kind==='sensor'||kind==='action')inputs.add(b.sensor)
  if(kind==='action')outputs.add(b.op)
 }
 const n=Math.max(3,inputs.size,outputs.size),height=n*80+64
 const column=(items,type,x)=>Array.from(items,(name,i)=>({name,type,x,y:Math.round((height-52-80*(items.size-1))/2)+i*80}))
 return {height,parts:[{name:'Cycle controller',type:'Logic',x:310,y:height/2-26},...column(inputs,'Input',30),...column(outputs,'Output',590)]}
}
function sceneLayout(blocks,raw=[]){
 if(!Array.isArray(raw)||raw.length>40)throw Error('Invalid station diagram')
 const layout=sceneNodes(blocks),seen=new Set()
 for(const part of raw){
  if(!part||typeof part.name!=='string'||seen.has(part.name)||!Number.isInteger(part.x)||!Number.isInteger(part.y)||part.x<0||part.x>620||part.y<0||part.y>1500)throw Error('Invalid station position')
  seen.add(part.name)
  const node=layout.parts.find(v=>v.name===part.name)
  if(node){node.x=part.x;node.y=Math.min(part.y,layout.height-52)}
 }
 return layout
}
function sceneConflicts(layout){
 const issues=[]
 layout.parts.forEach((a,i)=>layout.parts.slice(i+1).forEach(b=>{
  if(Math.abs(a.x-b.x)<180&&Math.abs(a.y-b.y)<52)issues.push(a.name+' overlaps '+b.name)
 }))
 return issues
}
function sceneRun(p,levels={},fault=null){
 const blocks=(p.cycleLab||labRecipe(p.id)).map(b=>Object.hasOwn(levels,b.sensor)?{...b,observed:levels[b.sensor]}:b)
 return labRun(labProgram(p.id,blocks),fault)
}
function sceneFrame(p,run,index,levels={}){
 const blocks=p.cycleLab||labRecipe(p.id),row=run.trace[index]
 if(!row)return {active:'',input:'',output:'',level:null,time:run.elapsed,count:run.count,status:'Complete'}
 const b=blocks[row.block-1],stop=index===run.trace.length-1&&run.reason
 const input=['sensor','action'].includes(labKind(b.op))?b.sensor:''
 return {active:b.op,input,output:stop?'':row.output,level:input?(levels[input]??b.observed):null,
  time:stop?row.end:row.start,count:row.count,status:stop||(row.output?'Active · '+row.duration+' ms':row.result)}
}
function sceneSVG(layout,f,selected=-1){
 const [hub,...devices]=layout.parts
 const light=n=>n.type==='Input'?n.name===f.input:n.type==='Output'?n.name===f.output:!!f.active
 const ports=devices.map(n=>n.x<hub.x)
 const wires=devices.map((n,i)=>{
  const left=ports[i],x=n.x+(left?180:0),y=n.y+26,end=hub.x+(left?0:180)
  const side=devices.filter((_,j)=>ports[j]===left).sort((a,b)=>a.y-b.y)
  const rank=(side.indexOf(n)+1)/(side.length+1),port=hub.y+4+44*rank
  const mid=x+(end-x)*(.25+.5*Math.abs(rank-.5)*2)
  const path='M'+x+' '+y+' H'+mid+' V'+port+' H'+end
  return '<g data-wire="'+(i+1)+'"><path d="'+path+'" fill="none" stroke="transparent" stroke-width="14"/><path d="'+path+'" fill="none" stroke="'+(light(n)?'#fbbc59':selected===i+1?'#fff':'#587b94')+'" stroke-width="'+(light(n)?4:2)+'"/><title>'+n.name+'</title></g>'
 })
 const wireLayer=[...wires.filter((_,i)=>!light(devices[i])&&selected!==i+1),...wires.filter((_,i)=>light(devices[i])||selected===i+1)].join('')
 const nodes=layout.parts.map((n,i)=>{
  const on=light(n),color=i===0?'#20656c':on?'#15655e':'#1c3950'
  const state=n.type==='Input'&&on?(f.level?' · ON':' · OFF'):n.type==='Output'?(on?' · ON':' · OFF'):''
  return '<g data-node="'+i+'" transform="translate('+n.x+' '+n.y+')"><rect width="180" height="52" rx="8" fill="'+color+'" stroke="'+(selected===i?'#fff':on?'#fbbc59':'#52758c')+'" stroke-width="2"/><circle cx="15" cy="17" r="4" fill="'+(on?'#fbbc59':'#83a5bb')+'"/><text x="26" y="21" fill="#bde0e8" font-size="11">'+n.type.toUpperCase()+state+'</text><text x="11" y="41" font-size="14" fill="#fff">'+n.name+'</text></g>'
 }).join('')
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 '+layout.height+'" font-family="sans-serif"><defs><pattern id="engDots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="10" cy="10" r="1" fill="#33526b"/></pattern></defs><rect width="100%" height="100%" rx="10" fill="#0e2539"/><rect width="100%" height="100%" fill="url(#engDots)"/>'+wireLayer+nodes+'</svg>'
}
// ZIP store method, UTF-8 text files, fixed DOS date for reproducible downloads.
const zipCRC=Array.from({length:256},(_,v)=>{
 for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0)
 return v>>>0
})
function engineeringZip(files){
 const chunks=[],directory=[],encode=s=>new TextEncoder().encode(s)
 const u16=n=>[n&255,n>>>8&255],u32=n=>[...u16(n),...u16(n>>>16)]
 let offset=0
 for(const [key,text] of Object.entries(files)){
  const name=encode(key),data=text instanceof Uint8Array?text:encode(text)
  let crc=-1
  for(const byte of data)crc=(crc>>>8)^zipCRC[(crc^byte)&255]
  const info=[...u16(20),...u16(2048),0,0,0,0,33,0,...u32(~crc),...u32(data.length),...u32(data.length),...u16(name.length),0,0]
  const header=Uint8Array.from([80,75,3,4,...info,...name])
  chunks.push(header,data)
  directory.push(...[80,75,1,2,20,0,...info,0,0,0,0,0,0,0,0,0,0,...u32(offset),...name])
  offset+=header.length+data.length
 }
 const count=Object.keys(files).length
 return new Blob([...chunks,Uint8Array.from(directory),Uint8Array.from([80,75,5,6,0,0,0,0,...u16(count),...u16(count),...u32(directory.length),...u32(offset),0,0])],{type:'application/zip'})
}
function engineeringFiles(project,levels={},fault=null,omitted=[]){
 const p=validate(project),blocks=p.cycleLab||labRecipe(p.id),layout=sceneLayout(blocks,p.diagram)
 const issues=sceneConflicts(layout)
 if(issues.length)throw Error(issues[0])
 const run=sceneRun(p,levels,fault),files={}
 const json=v=>JSON.stringify(v,null,2)
 function include(name,fn){
  try{const value=fn();files[name]=typeof value==='string'?value:json(value)}
  catch(e){omitted.push(name+' · '+e.message)}
 }
 files['Project.ocnc']=json({version:7,project:p})
 if(p.boardStudio)include('Board-design.json',()=>mbInspect(p))
 if(p.sequenceCore)include('Sequence-checks.json',()=>{scTarget(p,p.sequenceCore);return scChecks(p.sequenceCore)})
 if(p.motionLab)include('Controller-checks.json',()=>mlChecks(mlPlan(p,p.motionLab)))
 if(p.maintenanceBook||p.serviceLog||p.maintenance)include('Service.html',()=>mtFiles(p)['Service.html'])
 if(p.acceptance)include('Acceptance.html',()=>acFiles(acReview(p,p.acceptance))['Acceptance.html'])
 if(p.fwScript)include('Firmware/Script.json',()=>fwFiles(p,p.fwScript)['Script.json'])
 if(p.homing&&Object.hasOwn(platforms,p.board))include('Homing.json',()=>homeFiles(p)['Homing.json'])
 if(p.cell)include('Station-trace.json',()=>cellReport(p))
 include('Motion-review.json',()=>rigReport(rigPlan(p,p.rig,levels,fault)))
 files['Station.svg']=sceneSVG(layout,sceneFrame(p,run,run.trace.length))
 files['Cycle.json']=json({source:p.cycleLab?'Saved cycle':'Machine example',blocks,levels,fault,run})
 files['Trace.csv']=csvTable([['Event','Block','Operation','Start ms','End ms','Duration ms','Input','Virtual output','Count','Result'],...run.trace.map(r=>Object.values(r))])
 files['Virtual-PLC.json']=json({rungs:p.rungs,widgets:p.widgets})
 include('Project-review.html',()=>projectReport(p))
 if(platforms[p.board]){
  if(p.layoutPlan){
   include('Device-layout.svg',()=>layoutSVG(p,layoutPlan(p,p.layoutPlan)))
   include('Device-BOM.csv',()=>layoutCSV(p,layoutPlan(p,p.layoutPlan)))
  }
  if(p.expansion)include('Expansion.svg',()=>rackSheet(p,auditRack(p,p.expansion)))
  include('Machine.json',()=>machineFile(p))
  include('Controller.json',()=>configDiagnostics(p))
  include('Parameters.csv',()=>configParameters(configDiagnostics(p)))
  include('Signal-map.csv',()=>pinCSV(configPins(p)))
  include('Wiring.svg',()=>wiringSVG(p))
  include('Harness.csv',()=>connectorTable(p))
  include('Setup.html',()=>guideReport(p))
  if(p.preparation?.plan)include('Chip-plan.json',()=>planReport(p,p.preparation,null))
  if(p.carrier){
   include('Carrier.kicad_pcb',()=>carrierPCB(p))
   include('Carrier.kicad_sch',()=>carrierSchematic(p))
   include('Connectors.csv',()=>carrierBOM(checkedDesign(p)))
  }
 }else omitted.push('Controller and harness files · choose a supported microcontroller.')
 files['README.txt']=['Omega CNC Studio 11.1.0 · '+p.id+' · '+p.name,
 'Open Project.ocnc to resume. Includes saved project records and notes. Keep private.',
 'Training only. No machine control, firmware installation or fabrication authorization.',
 'Station.svg is a virtual diagram. Cycle.json includes temporary panel inputs and any stop scenario.',
 'Virtual PLC logic is independent of the station trace. Carrier drafts are unrouted.',
 'Included',...Object.keys(files),'Unavailable',...omitted].join('\r\n')
 return files
}
function engineeringView(){
 return '<div class="spread"><h2>Machine studio</h2><div class="row"><button id="eng_rig">View 3D motion</button><button id="eng_reset">Reset layout</button><button id="eng_apply">Apply layout</button><button class="primary" id="eng_zip">Project ZIP</button></div></div>'+
 '<p>Drag modules or select a wire to inspect its endpoints. Gold highlights the current event. The panel replays '+(job.cycleLab?'your applied Cycle lab blocks':'the machine example')+'. Virtual signals are separate from physical pins and PLC logic.</p>'+
 '<div id="eng_grid"><div class="panel"><div id="eng_art"></div><p id="eng_status" role="status"></p><input type="range" aria-label="Studio event" min="0" id="eng_seek"><div class="row"><button class="primary" id="eng_play">Play</button><button id="eng_step">Step event</button><button id="eng_home">Rewind</button><button id="eng_stop">Virtual stop</button><button id="eng_guard">Open guard</button></div></div>'+
 '<div class="panel"><h3>Virtual control panel</h3><div id="eng_levels"></div><p>Overrides affect every use of the sensor and rewind the run. Stops are modeled at event entry. Rewind clears an injected stop.</p><h3>Selected module</h3><select id="eng_select" aria-label="Station module"></select><div class="fields"><label>X<input type="number" id="eng_x"></label><label>Y<input type="number" id="eng_y"></label></div><p id="eng_path"></p><p id="eng_warn" class="bad"></p></div></div>'+
 '<div class="panel"><h3>Controller harness</h3><div id="eng_wires"></div></div><p>Apply layout and save before leaving. ZIP includes the current layout, project notes, cycle trace and available engineering files. Review README.txt for omissions. Offline study only.</p>'
}
function startEngineering(){
 const p=job,el=k=>$('#eng_'+k),blocks=p.cycleLab||labRecipe(p.id),levels={},art=el('art')
 let remaining=null,deadline=0
 let layout=sceneLayout(blocks,p.diagram),selected=0,run=sceneRun(p),index=0,drag=null,playing=false,fault=null
 const node=()=>layout.parts[selected]
 const limit=()=>run.trace.length-(run.reason?1:0)
 function pause(){if(playing)remaining=Math.max(0,deadline-performance.now());clearInterval(ticker);playing=false;el('play').textContent='Play'}
 function paint(){
  const frame=sceneFrame(p,run,index,levels),n=node()
  art.innerHTML=sceneSVG(layout,frame,selected)
  el('status').textContent=(frame.active?'Event '+(index+1)+' · '+frame.active:'End of cycle')+' · '+frame.time+' ms · '+frame.count+' counted · '+frame.status
  el('seek').max=limit();el('seek').value=index
  for(const key of ['step','play','stop','guard'])el(key).disabled=index>=limit()
  const related=blocks.flatMap((b,i)=>(n.type==='Input'?b.sensor===n.name&&['sensor','action'].includes(labKind(b.op)):b.op===n.name)?[(i+1)+' · '+(n.type==='Input'?b.op:b.sensor)]:[])
  el('path').textContent=selected?(n.type==='Input'?n.name+' → Cycle controller':'Cycle controller → '+n.name)+' | Blocks '+related.join(', '):layout.parts.length-1+' virtual devices'
  const conflicts=sceneConflicts(layout)
  el('warn').textContent=conflicts.join(' · ')
  el('zip').disabled=el('apply').disabled=!!conflicts.length
 }
 function select(i){
  selected=i;el('select').value=i
  el('x').value=node().x;el('y').value=node().y;paint()
 }
 function jump(i){pause();remaining=null;index=Math.min(i,limit());paint()}
 function restart(inject=null){
  pause();fault=inject;run=sceneRun(p,levels,fault);jump(inject?run.trace.length-1:0)
 }
 function play(){
  if(job!==p||!art.isConnected||index>=limit()){pause();return}
  playing=true;el('play').textContent='Pause'
  const delay=remaining??Math.max(60,run.trace[index].duration)
  deadline=performance.now()+delay
  ticker=setTimeout(()=>{
   if(!art.isConnected||p!==job)return
   remaining=null;index++;paint();play()
  },delay)
 }
 el('play').onclick=()=>playing?pause():play()
 el('step').onclick=()=>jump(index+1)
 el('home').onclick=()=>restart()
 el('seek').oninput=()=>jump(+el('seek').value)
 el('stop').onclick=()=>restart({step:index+1,fault:'Stop requested'})
 el('guard').onclick=()=>restart({step:index+1,fault:'Guard opened'})
 el('levels').innerHTML=layout.parts.filter(n=>n.type==='Input').map(n=>'<label>'+n.name+'<select data-input="'+n.name+'"><option>Block setting</option><option>On</option><option>Off</option></select></label>').join('')
 el('levels').querySelectorAll('select').forEach(s=>s.onchange=()=>safe(()=>{
  const old={...levels}
  if(!s.selectedIndex)delete levels[s.dataset.input]
  else levels[s.dataset.input]=s.selectedIndex===1
  try{restart()}catch(e){
   delete levels[s.dataset.input];Object.assign(levels,old)
   s.selectedIndex=old[s.dataset.input]===undefined?0:old[s.dataset.input]?1:2
   restart();throw e
  }
 }))
 el('select').replaceChildren(...layout.parts.map((n,i)=>new Option(n.name,i)))
 el('select').onchange=()=>select(+el('select').value)
 function move(x,y){
  node().x=Math.max(0,Math.min(620,Math.round(x)))
  node().y=Math.max(0,Math.min(layout.height-52,Math.round(y)))
  select(selected)
 }
 for(const k of ['x','y'])el(k).onchange=()=>move(+el('x').value,+el('y').value)
 const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(art.querySelector('svg').getScreenCTM().inverse())
 art.onpointerdown=e=>{
  const g=e.target.closest('[data-node],[data-wire]')
  if(!g||e.button!==0)return
  pause();select(+(g.dataset.node??g.dataset.wire))
  if(g.dataset.node===undefined)return
  const pt=point(e)
  drag={x:pt.x-node().x,y:pt.y-node().y}
  art.setPointerCapture(e.pointerId)
 }
 art.onpointermove=e=>{if(drag){const pt=point(e);move(pt.x-drag.x,pt.y-drag.y)}}
 art.onlostpointercapture=art.onpointerup=art.onpointercancel=()=>{drag=null}
 el('rig').onclick=()=>{pause();tab=25;editor({levels:{...levels},fault})}
 el('reset').onclick=()=>{layout=sceneNodes(blocks);select(0)}
 const snapshot=()=>validate({...p,diagram:layout.parts})
 el('apply').onclick=()=>safe(()=>{pause();job=snapshot();markDirty();editor();toast('Layout applied. Save the project.')})
 el('zip').onclick=()=>safe(()=>{pause();download('Omega-'+p.id+'.zip',engineeringZip(engineeringFiles(snapshot(),levels,fault)),'application/zip')})
 try{
  const d=checkedDesign(p)
  el('wires').innerHTML='<p>Choose a signal to highlight the J1 pin and every matching axis terminal. Verify all assignments against the actual board.</p><select id="eng_net" aria-label="Harness net"></select><p id="eng_term"></p><div id="eng_svg"></div>'
  const nets=d.headers[0].nets
  el('net').replaceChildren(...nets.map(n=>new Option(n,n)))
  const rows=d.headers.slice(1).flatMap(h=>h.nets.map((net,j)=>({net,pin:h.ref+'.'+(j+1)})))
  el('svg').innerHTML=wiringSVG(p)
  const lines=el('svg').querySelectorAll('path')
  lines.forEach((line,i)=>line.onclick=()=>{el('net').value=rows[i].net;highlight()})
  function highlight(){
   const name=el('net').value
   el('term').textContent='J1.'+(nets.indexOf(name)+1)+' ↔ '+rows.filter(r=>r.net===name).map(r=>r.pin).join(', ')
   lines.forEach((line,i)=>{line.style.opacity=rows[i].net===name?'1':'.22';line.style.strokeWidth=rows[i].net===name?'5':'3'})
  }
  el('net').onchange=highlight;highlight()
 }catch(e){el('wires').textContent=e.message+' Review Electronics & firmware.'}
 select(0)
}
