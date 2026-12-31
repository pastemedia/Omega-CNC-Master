// Structured 10 ms simulation. Only virtual demands, no device adapters.
const vpTypes={op:'Operation',timer:'Timer',wait:'Wait for sensor',if:'If / else',loop:'Repeat',parallel:'Parallel'}
const vpScope='Visual simulation and memory-only C analysis. Parallel demands are separate from the serial PLC and station evidence. No machine commands.'
function vpSeed(c){
 const body=c.steps.map((_,index)=>({kind:'op',index}))
 return {design:platformHash(c),initial:(1<<c.inputs.length)-1,changes:[],blocks:c.repeat===1?body:[{kind:'loop',count:c.repeat,a:body}]}
}
function vpClean(c,v){
 if(!c?.custom||v?.design!==platformHash(c))throw Error('This flow belongs to a different custom design.')
 let count=0
 function int(x,min,max,label){
  if(!Number.isInteger(x)||x<min||x>max)throw Error(label+' must be an integer from '+min+' to '+max+'.')
  return x
 }
 function scanTime(x){
  int(x,10,30000,'Time in ms')
  if(x%10)throw Error('Use 10 ms increments.')
  return x
 }
 function list(items,depth){
  if(depth>5||!Array.isArray(items)||items.length>64)throw Error('Use up to five nested groups and 64 blocks.')
  return items.map(b=>{
   if(++count>64||!Object.hasOwn(vpTypes,b?.kind))throw Error('Use up to 64 recognized blocks.')
   const t={kind:b.kind}
   if(b.kind==='op')t.index=int(b.index,0,c.steps.length-1,'Operation')
   if(['if','wait'].includes(b.kind)){
    t.sensor=int(b.sensor,0,c.inputs.length-1,'Sensor')
    if(typeof b.on!=='boolean')throw Error('Select asserted or clear.')
    t.on=b.on
   }
   if(['wait','timer'].includes(b.kind))t.ms=scanTime(b.ms)
   if(b.kind==='loop')t.count=int(b.count,1,20,'Passes')
   if(['loop','parallel','if'].includes(b.kind))t.a=list(b.a,depth+1)
   if(['parallel','if'].includes(b.kind))t.b=list(b.b,depth+1)
   return t
  })
 }
 const blocks=list(v.blocks,0),mask=x=>int(x,0,(1<<c.inputs.length)-1,'Sensor byte')
 if(!Array.isArray(v.changes)||v.changes.length>256)throw Error('Use up to 256 sensor changes.')
 let prev=0
 const changes=v.changes.map(e=>{
  prev=int(e.scan,prev+1,4000,'Change scan')
  return {scan:prev,inputs:mask(e.inputs)}
 })
 return {design:v.design,initial:mask(v.initial),changes,blocks}
}
function vpCompile(c,raw){
 const v=vpClean(c,raw),d=ucCheck(c),actions=[]
 let cursor=0
 for(const a of c.steps){
  const start=cursor++
  if(d.motion[cursor]?.returning!==undefined)cursor++
  actions.push(d.sequence.steps.slice(start,cursor).map((s,i)=>({s,m:d.motion[start+i]})))
 }
 function check(items,path){
  let visits=0,resources=0
  items.forEach((b,i)=>{
   const k=path+(i+1)
   visits++
   if(b.kind==='op'){
    const s=actions[b.index][0].s
    if(s.logic.kind!=='Timer')resources|=1<<s.out
   }
   if(!b.a)return
   if(b.kind==='parallel'&&(!b.a.length||!b.b.length)||b.kind==='loop'&&!b.a.length||b.kind==='if'&&!b.a.length&&!b.b.length)throw Error('Add operations to group '+k+'.')
   const a=check(b.a,k+'A.'),z=check(b.b||[],k+'B.')
   if(b.kind==='parallel'&&(a.resources&z.resources)){
    const q=Math.floor(Math.log2(a.resources&z.resources))
    throw Error('Parallel group '+k+' shares Q'+q+'. Assign separate axes or actuators.')
   }
   resources|=a.resources|z.resources
   visits+=b.kind==='loop'?a.visits*b.count:b.kind==='if'?Math.max(a.visits,z.visits):a.visits+z.visits
  })
  if(visits>4096)throw Error('Reduce nested repeats to at most 4096 block visits.')
  return {visits,resources}
 }
 if(!v.blocks.length)throw Error('Add a block to start.')
 check(v.blocks,'')
 return {v,d,actions}
}
function vpMachine(c,raw){
 const {v,d,actions}=vpCompile(c,raw)
 let scan=0,inputs=v.initial,status='Running',pos=c.axes.map(a=>a.start),sample
 const frames=[],events=[]
 const test=b=>!!(inputs&(1<<b.sensor))===b.on
 const log=(path,event)=>events.push([scan,path,event])
 function* walk(items,path){
  for(let i=0;i<items.length;i++){
   const b=items[i],id=path+(i+1)
   if(b.kind==='if'){
    const yes=test(b)
    log(id,yes?'Then':'Else')
    yield* walk(yes?b.a:b.b,id+(yes?'A.':'B.'))
   }else if(b.kind==='loop'){
    for(let j=1;j<=b.count;j++){log(id,'Pass '+j);yield* walk(b.a,id+'A.')}
   }else if(b.kind==='parallel'){
    log(id,'Fork')
    const left=walk(b.a,id+'A.'),right=walk(b.b,id+'B.')
    for(;;){
     const a=left.next(),z=right.next()
     if(a.done&&z.done)break
     yield
    }
    log(id,'Join')
   }else if(b.kind==='timer'){
    log(id,'Delay '+b.ms+' ms')
    for(let t=0;t<b.ms;t+=10){sample.active.push(id);yield}
   }else if(b.kind==='wait'){
    log(id,'Wait S'+b.sensor)
    for(let t=0;!test(b);t+=10){
     if(t>=b.ms)throw Error('Sensor timeout at '+id)
     sample.active.push(id);yield
    }
    log(id,'Ready')
   }else{
    for(const {s,m} of actions[b.index]){
     let good=0
     for(let t=0;;t+=10){
      if(t>=s.timeout)throw Error('Trigger timeout at '+id)
      if(vlPresent(s,inputs)){if(++good>=d.sequence.stable)break}else good=0
      sample.active.push(id);yield
     }
     log(id,s.name)
     const start=pos[m.axis]
     for(let t=10;t<=s.hold;t+=10){
      if(!vlPresent(s,inputs))throw Error('Input lost at '+id)
      if(s.logic.kind!=='Timer')sample.outputs|=1<<s.out
      if(m.distance){
       const x=start+ucProgress(m,t)
       if(x< -1e-8||x>c.axes[m.axis].travel+1e-8)throw Error(ucAxis[m.axis]+' travel exceeded at '+id)
       sample.pos[m.axis]=x
      }
      sample.active.push(id);yield
     }
     sample.active.push(id);yield // output-off transition
    }
   }
  }
 }
 const main=walk(v.blocks,'')
 function tick(stop=false,guard=false){
  if(status!=='Running')return frames.at(-1)
  scan++
  sample={active:[],outputs:0,pos:pos.slice()}
  try{
   if(guard)throw Error('Guard open')
   if(stop)throw Error('Stopped')
   if(main.next().done)status='Complete'
   else if(scan>=4000)throw Error('Scan limit')
   pos=sample.pos
  }catch(e){status=e.message;sample.outputs=0}
  const row={scan,inputs,outputs:sample.outputs,pos:pos.map(fmt),active:sample.active,status}
  frames.push(row)
  return row
 }
 return {frames,events,tick,get status(){return status},get inputs(){return inputs},set inputs(x){inputs=x}}
}
function vpReplay(c,v){
 const sim=vpMachine(c,v)
 let i=0
 while(sim.status==='Running'){
  if(v.changes[i]?.scan===sim.frames.length+1)sim.inputs=v.changes[i++].inputs
  sim.tick()
 }
 return sim
}
function vpFiles(p){
 const c=p.proCell.spec,v=p.visualProgram,r=vpReplay(c,v)
 return {...seqFiles(c,v),'Flow.json':JSON.stringify(v,null,2),'Operations.json':JSON.stringify(c,null,2),
  'Read me.txt':[vpScope,r.status+' · '+r.frames.length+' scans · 10 ms per scan','S bits are normalized. A and B identify child lanes or conditional paths. A loop uses A. Test both branch outcomes and validate travel independently.'].join('\n'),
  'Events.csv':csvTable([['Scan','Block','Event'],...r.events]),
  'Trace.csv':csvTable([['Scan','Inputs','Demand','Active blocks','Status',...c.axes.map((_,i)=>ucAxis[i]+' mm')],...r.frames.map(f=>[f.scan,f.inputs,f.outputs,f.active.join(' + '),f.status,...f.pos])])}
}

function vpOpen(){
 const c=job.proCell.spec
 let v=structuredClone(job.visualProgram||vpSeed(c)),sim=null,timer=null,drag=null,undo=[],redo=[],lane=v.blocks
 const el=id=>$('#vp'+id)
 show('Visual programming studio',`<style>
 dialog:has(#vpGrid){width:min(1500px,97vw);max-height:96vh}
 #vpGrid{display:grid;grid-template-columns:190px minmax(380px,1fr) minmax(280px,355px);gap:14px;align-items:start}
 #vpGrid section{min-width:0}
 #vpGrid button,#vpGrid input,#vpGrid select{font-size:13px;padding:7px;max-width:100%}
 #vpGrid button:hover,.vpDrop{background:#d2f2e9!important;color:#073e35!important}
 #vpGrid button:disabled{opacity:.45}
 #vpPalette button{display:block;width:100%;text-align:left;cursor:grab;margin-bottom:6px;border-left:4px solid #388378;overflow-wrap:anywhere}
 #vpPalette .vpLogic{border-left-color:#7961bb}
 #vpCanvas{overflow:auto;max-height:57vh;margin-top:10px;padding-bottom:8px}
 .vpLane{padding:7px;border:1px dashed #9eafc3;border-radius:10px;min-width:215px;background:#f7fafc;color:#1d3348}
 .vpLane.vpTarget{border:2px solid #15977f}
 .vpNode{background:white;border-left:4px solid #388378;border-radius:7px;margin:7px 0;padding:8px;box-shadow:0 1px 4px #142c4826}
 .vpNode.vpGroup{border-color:#7961bb}
 .vpNode.vpLive{background:#d4f6e7;outline:2px solid #1d957c}
 .vpNode .row{margin-top:5px}
 .vpNode input{width:100px}
 .vpHandle{cursor:grab;overflow-wrap:anywhere}
 #vpGrid .vpSmall{padding:3px 7px}
 .vpLanes{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}
 .vpLanes>.vpLane{flex:1}
 #vpMonitor{background:#10283c;color:#e5f0f9;border-radius:12px;padding:14px;line-height:1.55;font-variant-numeric:tabular-nums}
 #vpActions{display:flex;flex-wrap:wrap;align-items:center;gap:7px;position:sticky;bottom:0;background:#fff;padding:10px 0;border-top:1px solid #ccd7e1;z-index:2}
 #vpActions button{display:inline-block;margin:0;width:auto}
 #vpActions #vpSave{background:#11685f;color:white}
 #vpGrid .vpNode .spread>div{display:flex;align-items:center;gap:3px;flex-wrap:wrap}
 #vpGrid .vpNode .spread button{margin:0}
 #vpMonitor progress{height:7px;accent-color:#67d8c4;width:100%;display:block;margin:2px 0 6px}
 #vpMonitor h3,#vpMonitor strong{color:#82efd6}
 #vpSensors label{display:flex;flex-direction:row;gap:8px;align-items:center;margin:5px 0}
 #vpSensors input{width:auto;accent-color:#178b76}
 #vpSeek{width:100%}
 #vpWarn{color:#ad3d1d;font-weight:bold}
 #vpEvents{font-size:13px;overflow-wrap:anywhere}
 @media(max-width:1000px){#vpGrid{grid-template-columns:160px minmax(300px,1fr)}#vpGrid section:last-child{grid-column:1/-1}}
 @media(max-width:610px){#vpGrid{display:block}#vpPalette{max-height:160px;overflow:auto}}
 </style>
 <style>
 #seqPanel{padding:10px;background:#edf5f7;border-radius:8px;margin:10px 0;font-size:13px}
 #seqPanel summary,#seqGroups summary{font-weight:bold;cursor:pointer;color:#12635f}
 #seqResults{max-height:290px;overflow:auto;margin-top:8px}
 #seqResults button{display:flex;align-items:center;justify-content:space-between;text-align:left;gap:10px;width:100%;margin:4px 0;background:white}
 #seqResults button[aria-pressed=true]{border-color:#077568;background:#d8f1e9}
 #seqResults small{display:block;font-weight:normal;margin-top:4px}
 #seqGroups button{width:100%;margin:4px 0}
 #seqGroups input{width:100%}
 #vpMonitor small{color:#dfefef}
 </style>
 <p>${vpScope} Cylinder position is a linear timing estimate, not sensor feedback.</p><div id="vpGrid">
 <section><h3>Blocks</h3><p>Drag a block or select a lane and click a block.</p><div id="vpPalette"></div>
 <details id="seqGroups"><summary>Reusable groups</summary><p>Export the selected lane. Import on the same station design to add a draggable group.</p>
 <label>Group name<input id="seqName" maxlength="60"></label><button id="seqSave">Export lane</button><button id="seqImport">Import group</button></details></section>
 <section><div class="spread"><b>Program · 10 ms scans</b><div class="row"><button id="vpUndo">Undo</button><button id="vpRedo">Redo</button><button id="vpClear">Clear</button></div></div>
 <div id="vpCanvas"></div><p id="vpWarn" role="alert"></p></section>
 <section><div id="vpMonitor"></div><h3>Sensor inputs</h3><div id="vpSensors"></div>
 <div class="row"><button id="vpRun">Run</button><button id="vpStep">Step</button><button id="vpStop">Stop</button><button id="vpReset">Reset</button></div>
 <p id="vpCount"></p><input id="vpSeek" type="range" min="0" max="0" value="0" aria-label="Inspect scan">
 <div class="row"><button id="vpReplay">Replay trace</button><button id="vpErase">Clear changes</button></div>
 <div class="row"><button id="seqPrev">Previous scan</button><button id="seqNext">Next scan</button></div>
 <p id="vpEvents"></p>${seqPanel()}</section>
 </div><div id="vpActions"><button id="vpBack">Station review</button> <button id="vpSave">Apply to project</button> <button id="vpFirmware">Firmware compiler</button><button id="vpZip">Export simulation</button><small id="vpState"></small></div><div id="vcPanel" hidden></div>`)
 const palette=el('Palette'),canvas=el('Canvas'),warn=el('Warn'),seek=el('Seek')
 let applied=JSON.stringify(v)
 const demands=[...c.axes.map((_,i)=>ucAxis[i]),...c.devices.map(a=>a.name)]
 function discard(){
  pause()
  return applied===JSON.stringify(v)||confirm('Discard changes that have not been applied to the project?')
 }
 const close=modal.querySelector('button')
 close.onclick=()=>{if(discard())modal.close()}
 const cancel=e=>{if(!discard())e.preventDefault()}
 modal.addEventListener('cancel',cancel)
 function dispose(){
  pause()
  modal.removeEventListener('cancel',cancel)
  modal.removeEventListener('close',dispose)
 }
 const state=msg=>el('State').textContent=msg
 function pause(){clearInterval(timer);timer=null;if(el('Run'))el('Run').textContent='Run'}
 modal.addEventListener('close',dispose)
 const seqEl=k=>$('#seq'+k)
 let trial='',analysis=null
 function clearTests(){
  analysis=null;trial='';seqEl('Results').replaceChildren()
 }
 function reset(){
  clearTests()
  pause();sim=null;seek.value=seek.max=0;warn.textContent=''
  try{vcTravel(vpCompile(c,v))}catch(e){warn.textContent=e.message}
  inspect()
 }
 function inspect(){
  const f=sim?.frames[+seek.value-1],inputs=f?.inputs??v.initial
  el('Monitor').innerHTML=`<strong>${esc(f&&+seek.value<sim.frames.length?'Inspecting':f?.status||'Ready')}</strong> · ${(f?.scan||0)*10} ms<br>Virtual demand · ${f?.outputs?Array.from({length:6},(_,i)=>f.outputs&1<<i?'Q'+i+' '+esc(demands[i]):'').filter(Boolean).join(' + '):'Off'}<hr>${c.axes.map((a,i)=>`<div>${ucAxis[i]} &nbsp; ${f?.pos[i]??a.start} / ${a.travel} mm<progress value="${f?.pos[i]??a.start}" max="${a.travel}"></progress></div>`).join('')}`
  el('Monitor').insertAdjacentHTML('beforeend',seqCylinder(c,sim,f))
  if(trial)el('Monitor').insertAdjacentHTML('beforeend','<small>Test · '+esc(trial)+'</small>')
  const locked=!!sim&&sim.status!=='Running'
  for(const name of ['Run','Step','Stop'])el(name).disabled=locked
  seqEl('Guard').disabled=!sim||locked
  seqEl('Prev').disabled=!f||f.scan<=1
  seqEl('Next').disabled=!sim||+seek.value>=sim.frames.length
  if(locked)el('Monitor').insertAdjacentHTML('beforeend','<small>Reset for a new run · '+esc(sim.status)+'</small>')
  el('Count').textContent='Scan '+seek.value+' / '+seek.max+' · '+v.changes.length+' input changes'
  canvas.querySelectorAll('.vpNode').forEach(n=>n.classList.toggle('vpLive',!!f?.active.includes(n.dataset.path)))
  el('Sensors').querySelectorAll('input').forEach((x,i)=>{x.checked=!!(inputs&1<<i);x.disabled=!!sim&&(sim.status!=='Running'||seek.value!==seek.max)})
  el('Events').textContent=sim?.events.filter(e=>e[0]<=+seek.value).slice(-4).map(e=>e[1]+' '+e[2]).join(' · ')||'Set initial sensors before running. Pause to record changes for the next scan.'
 }
 function step(){
  if(!el('Grid')||!modal.open){pause();return}
  try{
   if(sim?.status==='Running'&&+seek.value<sim.frames.length){
    seek.value=+seek.value+1;inspect();return
   }
   if(!sim||sim.status!=='Running')sim=vpMachine(c,v)
   const event=v.changes.find(e=>e.scan===sim.frames.length+1)
   if(event)sim.inputs=event.inputs
   sim.tick()
   if(sim.status!=='Running')pause()
   seek.max=sim.frames.length
   seek.value=seek.max;inspect()
  }catch(e){pause();warn.textContent=e.message}
 }
 function browseScan(delta){
  pause();seek.value=Math.max(1,+seek.value+delta);inspect()
 }
 seqEl('Prev').onclick=()=>browseScan(-1)
 seqEl('Next').onclick=()=>browseScan(1)
 seqEl('Check').onclick=()=>{
  reset()
  try{
   analysis=seqAudit(c,v)
   seqEl('Results').innerHTML=seqResults(analysis)
  }catch(e){warn.textContent=e.message;seqEl('Results').textContent=e.message}
 }
 seqEl('Results').onclick=e=>{
  const b=e.target.closest('[data-trial]')
  if(!b||!analysis)return
  pause()
  const t=analysis.tests[+b.dataset.trial]
  sim=seqTrial(c,v,t);trial=t.label
  el('Monitor').scrollIntoView({block:'nearest'})
  for(const x of seqEl('Results').querySelectorAll('button'))x.setAttribute('aria-pressed',String(x===b))
  seek.max=sim.frames.length;seek.value=seek.max;inspect()
 }
 seqEl('Guard').onclick=()=>{
  pause()
  if(sim?.status==='Running'){sim.tick(false,true);seek.max=sim.frames.length;seek.value=seek.max;inspect()}
 }
 seek.oninput=()=>{pause();inspect()}
 el('Run').onclick=()=>{
  if(timer){pause();return}
  el('Run').textContent='Pause'
  timer=setInterval(step,10)
  step()
 }
 el('Step').onclick=()=>{pause();step()}
 el('Stop').onclick=()=>{
  pause()
  if(!sim)return
  if(sim.status==='Running'){sim.tick(true);seek.max=sim.frames.length;seek.value=seek.max;inspect()}
 }
 el('Reset').onclick=reset
 el('Replay').onclick=()=>{
  reset()
  try{sim=vpReplay(c,v);seek.max=sim.frames.length;seek.value=seek.max;inspect()}catch(e){warn.textContent=e.message}
 }
 el('Sensors').innerHTML=c.inputs.map((a,i)=>`<label><input type="checkbox">S${i} · ${esc(a.name)}</label>`).join('')
 el('Sensors').querySelectorAll('input').forEach((x,i)=>x.onchange=()=>{
  pause()
  clearTests()
  if(!sim){v.initial^=1<<i;v.changes=v.changes.filter(e=>e.scan!==1);inspect()}
  else{
   const scan=sim.frames.length+1
   v.changes=v.changes.filter(e=>e.scan!==scan)
   if(v.changes.length>=256){warn.textContent='Maximum 256 changes.';inspect();return}
   const inputs=Array.from(el('Sensors').querySelectorAll('input')).reduce((n,s,j)=>n|(s.checked?1<<j:0),0)
   v.changes.push({scan,inputs});v.changes.sort((a,b)=>a.scan-b.scan);el('Count').textContent='Next scan '+scan+' · '+v.changes.length+' input changes'
  }
  state('Input changes pending')
 })
 el('Erase').onclick=()=>{v.changes=[];reset();state('Input changes cleared')}
 function edit(fn){
  const before=structuredClone(v)
  try{
   fn()
   vpClean(c,v)
   undo.push(before);if(undo.length>40)undo.shift()
   redo=[];state('Draft · apply changes to keep them')
  }catch(e){v=before;lane=v.blocks;state(e.message)}
  render()
 }
 function transfer(from,to){
  if(!from.length)return
  to.push(v);v=from.pop();lane=v.blocks;render();state('Draft restored')
 }
 el('Undo').onclick=()=>transfer(undo,redo)
 el('Redo').onclick=()=>transfer(redo,undo)
 el('Clear').onclick=()=>edit(()=>{v.blocks=[];lane=v.blocks})
 function button(label,fn){
  const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b
 }
 function source(node,data){
  node.draggable=true
  node.ondragstart=e=>{drag=data;e.dataTransfer.setData('text/plain','Omega block');e.stopPropagation()}
  node.ondragend=()=>{drag=null;canvas.querySelectorAll('.vpDrop').forEach(n=>n.classList.remove('vpDrop'))}
 }
 function destination(node,items,index){
  node.ondragover=e=>{if(drag){e.preventDefault();e.stopPropagation();node.classList.add('vpDrop')}}
  node.ondragleave=()=>node.classList.remove('vpDrop')
  node.ondrop=e=>{
   e.stopPropagation();e.preventDefault();node.classList.remove('vpDrop')
   if(!drag)return
   const {block,from,card}=drag;drag=null
   if(card?.contains(node)){state('A group cannot move inside itself.');return}
   edit(()=>{
    let to=index
    if(from){const i=from.indexOf(block);from.splice(i,1);if(from===items&&i<to)to--}
    items.splice(to,0,from?block:structuredClone(block));lane=items
   })
  }
 }
 function add(label,block){
  const b=button(label,()=>edit(()=>lane.push(structuredClone(block))))
  if(block.kind!=='op')b.className='vpLogic'
  source(b,{block});palette.append(b)
 }
 c.steps.forEach((s,index)=>add(s.name,{kind:'op',index}))
 add('Timer',{kind:'timer',ms:200})
 add('Wait for sensor',{kind:'wait',sensor:0,on:true,ms:500})
 add('If / else',{kind:'if',sensor:0,on:true,a:[],b:[]})
 add('Repeat',{kind:'loop',count:2,a:[]})
 add('Parallel',{kind:'parallel',a:[],b:[]})
 for(const [name,block] of seqPatterns(c))add(name,block)
 seqEl('Save').onclick=()=>safe(()=>{
  pause()
  const group=seqBundle(c,lane,seqEl('Name').value)
  download('Sequence-group.json',JSON.stringify(group,null,2),'application/json')
 })
 seqEl('Import').onclick=()=>{
  pause()
  pick('.json',text=>{
   if(!palette.isConnected)return
   try{
    const group=seqRead(c,text)
    add('Group · '+group.name,{kind:'loop',count:1,a:group.blocks})
    state('Group added to palette for this session. Insert it and apply the flow to keep it.')
   }catch(e){warn.textContent=e.message}
  })
 }
 function draw(items,path,title){
  const group=document.createElement('div')
  group.className='vpLane'+(items===lane?' vpTarget':'')
  group.append(button(title+' +',()=>{lane=items;paint()}))
  destination(group,items,items.length)
  items.forEach((b,i)=>{
   const id=path+(i+1),card=document.createElement('div'),top=document.createElement('div'),handle=document.createElement('strong')
   card.dataset.path=id;card.className='vpNode'+(b.a?' vpGroup':'')
   top.className='spread';handle.className='vpHandle'
   handle.textContent='⠿ '+id+' · '+(b.kind==='op'?c.steps[b.index].name:vpTypes[b.kind])
   source(handle,{block:b,from:items,card});destination(card,items,i);top.append(handle)
   const controls=document.createElement('div')
   function control(label,fn){const x=button(label,()=>edit(fn));x.className='vpSmall';controls.append(x)}
   if(i)control('↑',()=>items.splice(i-1,0,items.splice(i,1)[0]))
   if(i+1<items.length)control('↓',()=>items.splice(i+1,0,items.splice(i,1)[0]))
   control('Copy',()=>items.splice(i+1,0,structuredClone(b)))
   control('×',()=>{items.splice(i,1);lane=items})
   top.append(controls);card.append(top)
   const fields=document.createElement('div');fields.className='row'
   function input(k,name,options){
    const label=document.createElement('label'),x=document.createElement(options?'select':'input')
    label.textContent=name
    if(options)options.forEach(([value,text])=>x.add(new Option(text,value)))
    else{x.type='number';x.step=k==='ms'?10:1}
    x.value=b[k];x.onchange=()=>edit(()=>{b[k]=k==='on'?x.value==='true':+x.value})
    label.append(x);fields.append(label)
   }
   if('sensor' in b){input('sensor','Sensor',c.inputs.map((s,j)=>[j,'S'+j+' '+s.name]));input('on','State',[[true,'Asserted'],[false,'Clear']])}
   if('ms' in b)input('ms',b.kind==='timer'?'Delay ms':'Timeout ms')
   if('count' in b)input('count','Passes')
   if(b.kind==='op'){
    const s=c.steps[b.index]
    fields.textContent='S'+s.input+' · '+s.target+' '+s.amount+(ucAxis.includes(s.target)?' mm':' ms')+(s.gate?' · '+ucCondition(s.gate):'')
   }
   card.append(fields)
   if(b.a){
    const lanes=document.createElement('div');lanes.className='vpLanes'
    lanes.append(draw(b.a,id+'A.',b.kind==='loop'?'Body':b.kind==='if'?'Then':'Lane A'))
    if(b.b)lanes.append(draw(b.b,id+'B.',b.kind==='if'?'Else':'Lane B'))
    card.append(lanes)
   }
   group.append(card)
  })
  return group
 }
 function paint(){
  canvas.replaceChildren(draw(v.blocks,'','Main'))
  el('Undo').disabled=!undo.length;el('Redo').disabled=!redo.length
  inspect()
 }
 function render(){reset();paint()}
 el('Back').onclick=()=>{if(discard()){dispose();pc11Desk()}}
 el('Save').onclick=()=>{
  pause()
  try{
   const flow=vpClean(c,v);vcTravel(vpCompile(c,flow))
   job.visualProgram=flow;applied=JSON.stringify(v);markDirty();warn.textContent=''
   state('Applied to project · save the project to keep this simulation.')
  }catch(e){warn.textContent=e.message}
 }
 el('Firmware').onclick=()=>{
  pause()
  const panel=$('#vcPanel')
  function toggle(open){
   panel.hidden=!open
   el('Grid').style.display=el('Actions').style.display=open?'none':''
   modal.scrollTop=0
  }
  toggle(true)
  vcPanel(job,v,panel,()=>{panel.replaceChildren();toggle(false)})
 }
 el('Zip').onclick=()=>safe(()=>download('Visual-program.zip',engineeringZip(vpFiles({...job,visualProgram:vpClean(c,v)})),'application/zip'))
 render()
}
