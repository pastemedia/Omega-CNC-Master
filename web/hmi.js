// Layouts are portable. Simulation state, alarm history and button presses are session-only.
const hmiSources={demo:'Sheet feeder demo',project:'Project ladder',station:'Automation replay'}
const hmiTypes={lamp:'Status lamp',toggle:'Toggle switch',push:'Pushbutton',meter:'Progress bar',number:'Numeric display'}
function hmiChoices(type){
 if(['push','toggle'].includes(type))return plcInputs
 if(['meter','number'].includes(type))return plcTargets.filter(k=>'TC'.includes(k[0]))
 return plcTags
}
function hmiClean(raw){
 const valid=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/[\x00-\x1f]/.test(s)
 if(!raw||typeof raw.source!=='string'||!Object.hasOwn(hmiSources,raw.source)||![3,4].includes(raw.columns)||
  !Array.isArray(raw.pages)||!raw.pages.length||raw.pages.length>4)throw Error('Choose a panel source, orientation and one to four screens.')
 const pages=raw.pages.map(page=>{
  if(!valid(page?.name,28)||!Array.isArray(page.slots)||page.slots.length!==12)throw Error('Each screen needs a name and 12 positions.')
  const slots=page.slots.map(w=>{
   if(w===null)return null
   if(!valid(w?.label,36)||typeof w.type!=='string'||!Object.hasOwn(hmiTypes,w.type)||!hmiChoices(w.type).includes(w.tag))throw Error('Check control label, type and tag. Only virtual inputs accept button presses.')
   return {type:w.type,tag:w.tag,label:w.label.trim()}
  })
  return {name:page.name.trim(),slots}
 })
 return {source:raw.source,columns:raw.columns,pages}
}
function hmiLogic(p,source){
 if(source==='demo')return feedDemo()
 if(source==='station')return p.automation?autoProgram(p,p.automation):autoLogic(autoDefault())
 return {widgets:p.widgets,rungs:p.rungs}
}
function hmiTemplate(p,source){
 const logic=hmiLogic(p,source)
 const widgets=source==='station'?Object.entries(autoLabels).map(([tag,label])=>({tag,label})):logic.widgets
 const tags=widgets.length?widgets.map(w=>w.tag):[...plcInputs,...logic.rungs.map(r=>r.out)]
 const order=source==='demo'?['I0','I1','I2','I3','Q0','Q1','C0','T0','I4','I5','A0','M0']:
  source==='station'?['Q0','Q1','Q2','C0','I2','I3','I4','I5','T0','T1','T2','T3','I0','I1','I6','I7','A0','A1','A2','A3','M0']:tags
 const pages=[]
 for(let start=0;start<order.length;start+=12){
  const slots=Array.from({length:12},(_,i)=>{
   const tag=order[start+i]
   if(!tag)return null
   const type=tag[0]==='C'?'number':tag[0]==='T'?'meter':tag[0]!=='I'||source==='station'?'lamp':
    source==='demo'&&['I2','I4','I5'].includes(tag)?'push':'toggle'
   return {tag,type,label:widgets.find(w=>w.tag===tag)?.label.replace(/[\x00-\x1f]/g,' ').trim()||tag+' '+plcKinds[tag[0]]}
  })
  pages.push({name:start===0?'Overview':source==='station'?'Interlocks':'Screen '+(pages.length+1),slots})
 }
 return hmiClean({source,columns:4,pages})
}
function hmiIssues(p,v){
 const issues=[],logic=hmiLogic(p,v.source)
 if(v.source==='station'&&!p.automation)issues.push('Using a sample station. Apply a station in Automation studio to replay the project.')
 if(!logic.rungs.length)issues.push('No project ladder. Add networks in PLC & HMI.')
 const tags=new Set(logic.rungs.map(r=>r.out))
 for(const page of v.pages){
  if(!page.slots.some(Boolean))issues.push(page.name+' has no controls.')
  for(const w of page.slots)if(w){
   if(w.tag[0]!=='I'&&!tags.has(w.tag))issues.push(w.tag+' has no writer in the selected ladder.')
   if(v.source==='station'&&['toggle','push'].includes(w.type))issues.push('Station replay is read-only. Input controls display sampled values.')
  }
 }
 return [...new Set(issues)]
}
function hmiMove(layout,page,from,to){
 const next=hmiClean(layout),slots=next.pages[page]?.slots
 if(!slots||![from,to].every(i=>Number.isInteger(i)&&i>=0&&i<12)||!slots[from])throw Error('Select a populated control and a valid position.')
 ;[slots[to],slots[from]]=[slots[from],slots[to]]
 return next
}
function hmiView(){
 return `<section id="hmHome" class="panel">
 <div class="spread"><h2>HMI designer</h2><div class="row"><button id="hmImport">Import panel</button><button id="hmExport">Export panel</button><button id="hmBundle">Session ZIP</button></div></div>
 <div class="hmToolbar"><label>Signal source<select id="hmSource"></select></label><button id="hmTemplate">Use source template</button><button id="hmMode" class="primary">Run panel →</button></div>
 <p id="hmNote"></p><div id="hmLayout">
 <div class="hmConsole">
 <div class="spread"><strong id="hmTitle"></strong><span id="hmClock"></span></div>
 <div id="hmPages"></div><div id="hmGrid"></div>
 <div id="hmAlarm" role="status"></div>
 </div>
 <div id="hmDesign">
 <h3>Screen layout</h3><label>Screen name<input id="hmName" maxlength="28"></label>
 <div class="row"><button id="hmAdd">+ Screen</button><button id="hmDelete">Delete screen</button></div>
 <label>Touch layout<select id="hmColumns"><option value="4">Landscape · 4 × 3</option><option value="3">Portrait · 3 × 4</option></select></label>
 <h3 id="hmSelection"></h3>
 <label>Control<select id="hmType"></select></label><label>Virtual tag<select id="hmTag"></select></label>
 <label>Label<input id="hmLabel" maxlength="36"></label>
 <div class="row"><button id="hmPut" class="primary">Set control</button><button id="hmRemove">Remove</button></div>
 <p>Drag a control to move or swap. For keyboard placement, select a control, choose Move, then select its destination.</p>
 <button id="hmMove">Move</button></div>
 <div id="hmOperate" hidden><h3>Virtual operation</h3>
 <label id="hmCaseBox">Station scenario<select id="hmCase"></select></label>
 <div class="row"><button id="hmPlay" class="primary">Play</button><button id="hmStep">Step</button><button id="hmReset">Reset</button></div>
 <input type="range" id="hmSeek" min="0" value="0" aria-label="Replay scan">
 <p id="hmHelp"></p><h3>Alarm history</h3><div id="hmHistory"></div>
 <button id="hmAck">Acknowledge cleared alarms</button>
 </div></div>
 <p id="hmFeedback" role="status"></p><p>Virtual controls only. Save the project to retain layout edits. Export the session before leaving or saving to keep the current trace.</p></section>`
}
function startHmi(){
 const el=k=>$('#hm'+k),root=el('Home')
 let layout=hmiClean(job.hmi||hmiTemplate(job,job.automation?'station':job.rungs.length?'project':'demo'))
 let page=0,selected=0,moving=false,operating=false,logic,state,replay,cursor=0,held=null
 const station=()=>layout.source==='station'
 const current=()=>layout.pages[page]
 const fill=(box,pairs)=>box.replaceChildren(...pairs.map(([value,label])=>new Option(label,value)))
 fill(el('Source'),Object.entries(hmiSources));fill(el('Type'),Object.entries(hmiTypes))
 fill(el('Case'),autoCases.map((name,i)=>[i,name]))
 function stop(){clearInterval(ticker);ticker=null;el('Play').textContent='Play'}
 function feedback(msg){el('Feedback').textContent=msg}
 function commit(next){
  const clean=hmiClean(next)
  job=validate({...job,hmi:clean})
  layout=clean;markDirty();feedback('Panel updated. Save the project to keep changes.')
 }
 function tags(tag){
  const select=el('Tag')
  fill(select,hmiChoices(el('Type').value).map(k=>[k,k+' · '+(logic.widgets.find(w=>w.tag===k)?.label||plcKinds[k[0]])]))
  if(hmiChoices(el('Type').value).includes(tag))select.value=tag
 }
 function properties(){
  const w=current().slots[selected]
  el('Selection').textContent='Position '+(selected+1)+(w?' · '+w.tag:' · Empty')
  el('Type').value=w?.type||'lamp';tags(w?.tag)
  el('Label').value=w?.label||''
  el('Move').disabled=el('Remove').disabled=!w
  el('Move').textContent=moving?'Cancel move':'Move'
 }
 function paint(){
  const frame=replay?.frames[cursor],s=frame||state
  if(frame)el('Help').textContent='Read-only replay · '+frame.phase+' · '+frame.out+' transferred. '+(cursor===replay.frames.length-1?(replay.pass?'Expected outcome · ':'Review required · ')+replay.result:'')
  el('Clock').textContent=!operating?'DESIGN':(replay?'REPLAY':'SIMULATION')+' · '+(frame?.ms??s.tick*100)+' ms'
  if(frame)el('Seek').value=cursor
  current().slots.forEach((w,i)=>{
   if(!w)return
   const tile=el('Grid').children[i],on=!!s.bits[w.tag],n=s.values[w.tag]||0
   const writer=logic.rungs.find(r=>r.out===w.tag),max=writer?.preset
   const missing=w.tag[0]!=='I'&&!writer
   tile.classList.toggle('hmLit',on)
   tile.classList.toggle('hmTrip',on&&w.tag[0]==='A')
   const meter=['meter','number'].includes(w.type)
   tile.querySelector('strong').textContent=missing?'Unbound':meter?n+(w.tag[0]==='T'?' ms':'')+(max&&w.type==='number'?' / '+max:''):on?'ON':'OFF'
   if(w.type==='meter')tile.querySelector('progress').value=max?n/max:0
   tile.setAttribute('aria-pressed',String(operating?on:i===selected))
  })
  const alarms=tagRange('A',4).filter(k=>s.bits[k])
  el('Alarm').classList.toggle('hmTrip',!!alarms.length)
  const history=frame?replay.history.filter(r=>r[0]<=frame.scan):state.history
  const active=k=>frame?history.findLast(r=>r[1]===k)?.[2]==='Raised':state.active[k]
  const name=k=>logic.widgets.find(w=>w.tag===k)?.label||k
  el('Alarm').textContent=!operating?'Preview · controls are inactive':alarms.length?'Outputs inhibited · '+alarms.map(k=>name(k)+(active(k)?' active':' awaiting acknowledgement')).join(' / '):frame?'Station · '+frame.phase:'No latched alarms'
  el('History').innerHTML=history.length?assistTable(['Scan','Tag','Event'],history.slice(-8).reverse()):'<p>No events yet</p>'
  el('Ack').disabled=!alarms.some(k=>!state.active[k])
 }
 function scan(ack=false){
  if(replay){
   if(cursor<replay.frames.length-1)cursor++
   if(cursor===replay.frames.length-1)stop()
  }else scanPLC(logic,state,ack)
  paint()
 }
 function release(){
  if(!held)return
  state.bits[held]=false;held=null;scan()
 }
 function reset(){
  stop();held=null;state=newScan();cursor=0;replay=null
  logic=hmiLogic(job,layout.source)
  if(station()&&operating){
   replay=autoRun(logic,job.automation||autoDefault(),+el('Case').value)
   el('Seek').max=replay.frames.length-1
  }
 }
 function move(from,to){
  commit(hmiMove(layout,page,from,to));selected=to;moving=false;draw()
 }
 function designTile(tile,i,w){
  tile.onclick=()=>{
   if(moving)return move(selected,i)
   selected=i;properties();paint()
  }
  if(!w)return
  let origin=null,drag=false
  tile.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return
   origin=[e.clientX,e.clientY];tile.setPointerCapture(e.pointerId)
  }
  tile.onpointermove=e=>{
   if(!origin||!e.isPrimary)return
   const x=e.clientX-origin[0],y=e.clientY-origin[1]
   if(Math.hypot(x,y)>6)drag=true
   if(drag){tile.style.transform='translate('+x+'px,'+y+'px)';tile.style.zIndex=2}
  }
  function clear(){origin=null;drag=false;tile.style.transform='';tile.style.zIndex=''}
  tile.onpointercancel=clear
  tile.onpointerup=e=>{
   if(!origin||!e.isPrimary)return
   const dropped=drag;clear()
   if(!dropped)return
   const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-hm-slot]')
   if(target&&el('Grid').contains(target))move(i,+target.dataset.hmSlot)
  }
 }
 function operateTile(tile,w){
  if(!w||station()||!['push','toggle'].includes(w.type)){tile.disabled=true;return}
  if(w.type==='toggle'){
   tile.onclick=()=>{if(held!==w.tag){state.bits[w.tag]=!state.bits[w.tag];scan()}}
   return
  }
  tile.onclick=e=>{if(e.detail===0&&!held){press();release()}}
  const press=()=>{if(!held){held=w.tag;state.bits[w.tag]=true;scan()}}
  tile.onpointerdown=e=>{if(e.isPrimary&&e.button===0){tile.setPointerCapture(e.pointerId);press()}}
  tile.onpointerup=tile.onpointercancel=tile.onlostpointercapture=tile.onblur=()=>{if(held===w.tag)release()}
  tile.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat)press()}}
  tile.onkeyup=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();release()}}
 }
 function draw(){
  el('Source').value=layout.source;el('Source').disabled=el('Template').disabled=operating
  el('Columns').value=layout.columns;el('Name').value=current().name
  el('Title').textContent=hmiSources[layout.source]
  el('Add').disabled=layout.pages.length>=4;el('Delete').disabled=layout.pages.length===1
  el('Bundle').disabled=!operating
  el('Mode').textContent=operating?'Edit panel':'Run panel →'
  el('Design').hidden=operating;el('Operate').hidden=!operating
  el('CaseBox').hidden=el('Seek').hidden=!station();el('Ack').hidden=station()
  el('Help').textContent=station()?'Replay is read-only. Step through a recorded simulation or select another fault.':'Each input change advances a scan. Hold pushbuttons during Play for sustained input. Clear alarm causes before acknowledging. Outputs may resume.'
  el('Note').textContent=hmiIssues(job,layout).join(' ')||'Virtual PLC · 100 ms per scan · '+logic.rungs.length+' networks'
  el('Pages').replaceChildren(...layout.pages.map((s,i)=>{
   const b=document.createElement('button');b.textContent=s.name;b.className=i===page?'hmActive':''
   b.onclick=()=>{release();page=i;selected=0;moving=false;draw()}
   return b
  }))
  const grid=el('Grid');grid.className=(operating?'hmRunning':'hmEditing')+(layout.columns===3?' hmPortrait':'')
  grid.replaceChildren(...current().slots.map((w,i)=>{
   const tile=document.createElement('button')
   tile.dataset.hmSlot=i
   if(w)tile.dataset.kind=w.type
   tile.innerHTML=w?'<small>'+w.tag+' · '+hmiTypes[w.type]+'</small><span>'+esc(w.label)+'</span><strong></strong>'+(w.type==='meter'?'<progress max="1"></progress>':''):'<small>+ '+(i+1)+'</small>'
   if(operating)operateTile(tile,w);else designTile(tile,i,w)
   return tile
  }))
  properties();paint()
 }
 function replace(next){
  const clean=hmiClean(next)
  if(job.hmi&&!confirm('Replace the current HMI layout? The PLC networks will stay unchanged.')){el('Source').value=layout.source;return}
  commit(clean);selected=page=0;moving=false;operating=false;reset();draw()
 }
 function update(fn){
  safe(()=>{
   const next=structuredClone(layout)
   fn(next.pages[page],next)
   commit(next);moving=false;draw()
  })
 }
 el('Template').onclick=()=>replace(hmiTemplate(job,layout.source))
 el('Source').onchange=()=>{
  commit({...layout,source:el('Source').value});reset();draw()
  feedback('Source changed. Review the tag assignments or use its matching template.')
 }
 el('Columns').onchange=()=>update((s,v)=>v.columns=+el('Columns').value)
 el('Name').onchange=()=>safe(()=>{
  const next=structuredClone(layout)
  next.pages[page].name=el('Name').value
  el('Name').value=current().name
  commit(next)
  el('Pages').children[page].textContent=el('Name').value=current().name
 })
 el('Add').onclick=()=>update((s,v)=>{
  page=v.pages.length;selected=0
  v.pages.push({name:'Screen '+(page+1),slots:Array(12).fill(null)})
 })
 el('Delete').onclick=()=>{
  if(!confirm('Delete this screen and its controls?'))return
  update((s,v)=>{v.pages.splice(page,1);page=selected=0})
 }
 el('Type').onchange=()=>tags(el('Tag').value)
 el('Put').onclick=()=>update(s=>s.slots[selected]={type:el('Type').value,label:el('Label').value,tag:el('Tag').value})
 el('Remove').onclick=()=>update(s=>s.slots[selected]=null)
 el('Move').onclick=()=>{moving=!moving;properties();feedback(moving?'Select the target position. Occupied positions will swap.':'Move cancelled.')}
 el('Mode').onclick=()=>{
  if(!job.hmi)commit(layout)
  operating=!operating;moving=false;reset();draw()
 }
 el('Case').onchange=el('Reset').onclick=()=>{reset();paint()}
 el('Play').onclick=()=>{
  if(ticker)return stop()
  if(replay&&cursor===replay.frames.length-1){cursor=0;paint()}
  ticker=setInterval(()=>scan(),100);el('Play').textContent='Pause'
 }
 el('Step').onclick=()=>{stop();scan()}
 el('Seek').oninput=()=>{stop();cursor=+el('Seek').value;paint()}
 el('Ack').onclick=()=>{stop();scan(true)}
 const json=()=>JSON.stringify({format:'Omega operator panel',version:1,layout},null,2)
 el('Export').onclick=()=>download('Operator-panel.json',json(),'application/json')
 el('Import').onclick=()=>pick('.json',s=>{
  if(!root.isConnected)return
  const data=JSON.parse(s)
  if(data.format!=='Omega operator panel'||data.version!==1)throw Error('Choose an Omega operator panel file.')
  replace(data.layout)
 })
 el('Bundle').onclick=()=>{
  stop()
  const numeric=hmiChoices('meter')
  const trace=replay?plcCSV({trace:replay.frames.slice(0,cursor+1).map(f=>
   [f.scan,f.ms,...plcTags.map(t=>+f.bits[t]),...numeric.map(t=>f.values[t]||0)])}):plcCSV(state)
  const history=replay?replay.history.filter(r=>r[0]<=replay.frames[cursor].scan):state.history
  download('Operator-session.zip',engineeringZip({'Panel.json':json(),'Trace.csv':trace,
   'Alarms.csv':csvTable([['Scan','Alarm','Event'],...history]),'Ladder.json':JSON.stringify(logic,null,2),
   'Session.txt':['Virtual operation only',hmiSources[layout.source],current().name,replay?autoCases[+el('Case').value]:'Manual trace retains up to 500 scans.',...hmiIssues(job,layout)].join('\n')}),'application/zip')
 }
 const blur=()=>{stop();release()}
 window.addEventListener('blur',blur)
 linkCleanup=()=>{clearInterval(ticker);ticker=null;window.removeEventListener('blur',blur);linkCleanup=()=>{}}
 reset();draw()
}
