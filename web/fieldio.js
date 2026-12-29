// Field-side study. Rack terminals are virtual and never imply a direct GPIO connection.
const fioScope='Offline signal study only. No physical outputs. Terminals are conceptual, not installation wiring. Verify interfaces, protection, isolation and safety circuits independently.'
const fioModules={
 DI:['DI · 24 V sinking','DI · 24 V sourcing'],
 DO:['DO · 24 V sourcing','DO · 24 V sinking'],
 AI:['AI · 0–10 V','AI · 4–20 mA'],
 AO:['AO · 0–10 V','AO · 4–20 mA']
}
// Module family, required variant, illustrative 24 V supply demand in mA.
const fioDevices={
 'PNP sensor':['DI',0,20],'NPN sensor':['DI',1,20],'Pushbutton (+24 V)':['DI',0,5],
 'Relay coil (+ drive)':['DO',0,60],'Relay coil (− drive)':['DO',1,60],
 'Driver enable (+ drive)':['DO',0,15],'Driver enable (− drive)':['DO',1,15],
 'Indicator (+ drive)':['DO',0,30],'Valve (+ drive)':['DO',0,180],
 'Voltage sensor':['AI',0,35],'Loop transmitter':['AI',1,20],
 'Drive reference (V)':['AO',0,0],'Drive reference (mA)':['AO',1,20]
}
const fioAll=Object.values(fioModules).flat()
const fioInput=r=>r.module[1]==='I'
const fioAnalog=r=>r.module[0]==='A'
const fioTerminal=r=>'X'+({DI:1,DO:2,AI:3,AO:4}[r.module.slice(0,2)])+'.'+(r.channel+1)
const fioDrive=r=>r.device.startsWith('Drive')
function fioRow(device,tag,channel,label){
 const [family,index,ma]=fioDevices[device]
 return {device,tag,channel,label,axis:'',module:fioModules[family][index],ma,level:50}
}
function fioDefault(){
 return {source:'demo',capacity:1000,limit:200,rows:[
  fioRow('Pushbutton (+24 V)','I0',0,'Start request'),fioRow('PNP sensor','I1',1,'Guard feedback'),
  fioRow('NPN sensor','I2',2,'Sheet detected'),fioRow('Loop transmitter','I3',0,'Jam threshold'),
  fioRow('Driver enable (+ drive)','Q0',0,'Feed drive'),fioRow('Relay coil (+ drive)','Q1',1,'Batch lamp'),
  fioRow('Drive reference (V)','Q0',0,'Feed reference')
 ]}
}
function fioFromLadder(p){
 const tags=new Set()
 for(const rung of p.rungs){
  for(const contact of [...rung.branches.flat(),rung.reset]){
   const tag=contact.replace(/^!/,'')
   if(plcInputs.includes(tag))tags.add(tag)
  }
  if(plcCoils.includes(rung.out))tags.add(rung.out)
 }
 if(!tags.size)throw Error('Add input contacts or output coils in PLC & HMI first.')
 const rows=[...tags].sort().map(t=>{
  const label=p.widgets.find(w=>w.tag===t)?.label.replace(/[\x00-\x1f]/g,' ').trim().slice(0,30)||t
  return fioRow(t[0]==='I'?'PNP sensor':'Relay coil (+ drive)',t,+t[1],label)
 })
 return {...fioDefault(),source:'project',rows}
}
function fioClean(v){
 const int=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max
 if(!v||!['project','demo'].includes(v.source)||!int(v.capacity,1,50000)||!int(v.limit,1,5000)||
  !Array.isArray(v.rows)||v.rows.length<1||v.rows.length>24)throw Error('Use 1–24 rows, a 1–50000 mA supply and a 1–5000 mA digital output limit.')
 const rows=v.rows.map((r,i)=>{
  if(!r||typeof r.label!=='string'||!r.label.trim()||r.label.length>30||/[\x00-\x1f]/.test(r.label)||
   typeof r.device!=='string'||!Object.hasOwn(fioDevices,r.device)||!fioAll.includes(r.module)||
   !['','X','Y','Z','A','B'].includes(r.axis)||!int(r.channel,0,7)||![...plcInputs,...plcCoils].includes(r.tag)||!int(r.ma,0,5000)||!int(r.level,1,100))
   throw Error('Row '+(i+1)+' needs a label, device, channel, PLC tag, 0–5000 mA load and 1–100% level.')
  return {label:r.label.trim(),axis:fioDrive(r)?r.axis:'',device:r.device,module:r.module,channel:r.channel,tag:r.tag,ma:r.ma,level:r.level}
 })
 return {source:v.source,capacity:v.capacity,limit:v.limit,rows}
}
function fioReview(p,v){
 const logic=hmiLogic(p,v.source),issues=[],terminals=new Set(),writers=new Set(),drives=new Set()
 const load=v.rows.reduce((sum,r)=>sum+r.ma,0)
 const add=(i,msg)=>issues.push('Row '+(i+1)+' · '+msg)
 v.rows.forEach((r,i)=>{
  const [family,index]=fioDevices[r.device],required=fioModules[family][index],term=fioTerminal(r)
  if(fioDrive(r)&&r.axis){
   const assignment=family+r.axis
   if(!'XYZAB'.slice(0,p.axes).includes(r.axis))add(i,'Axis '+r.axis+' is unavailable on this machine.')
   if(drives.has(assignment))add(i,'Duplicate '+family+' assignment for axis '+r.axis+'.')
   drives.add(assignment)
  }
  if(required!==r.module)add(i,'Use '+required+' for '+r.device+'.')
  if(fioAnalog(r)&&r.channel>=4)add(i,'Analog banks have channels 0–3.')
  if(terminals.has(term))add(i,term+' is already assigned.')
  terminals.add(term)
  if(fioInput(r)){
   if(!plcInputs.includes(r.tag))add(i,'Select an I tag for this input.')
   if(writers.has(r.tag))add(i,r.tag+' already has an input device.')
   writers.add(r.tag)
  }else{
   if(!plcCoils.includes(r.tag))add(i,'Select a Q tag for this output.')
   else if(!logic.rungs.some(n=>n.out===r.tag))add(i,r.tag+' has no ladder writer.')
  }
  if(r.module.startsWith('DO')&&(!r.ma||r.ma>v.limit))add(i,'Enter a positive load within the '+v.limit+' mA channel limit.')
  if(r.module.endsWith('4–20 mA')&&r.ma<20)add(i,'Allow at least 20 mA for a full-scale loop.')
 })
 if(load>v.capacity)issues.push('24 V demand exceeds supply by '+(load-v.capacity)+' mA.')
 return {issues,load,logic}
}
function fioSignal(r,percent){
 if(!fioAnalog(r))return percent?'ON':'OFF'
 return r.module.endsWith('mA')?(4+percent*0.16).toFixed(2)+' mA':(percent/10).toFixed(1)+' V'
}
function fioStep(p,v,state,inputs,fault,ack=false){
 const {issues,logic}=fioReview(p,v)
 if(issues.length)throw Error(issues[0])
 for(const tag of plcInputs)state.bits[tag]=false
 v.rows.forEach((r,i)=>{
  if(fioInput(r))state.bits[r.tag]=fault!==i&&inputs[i]>=(fioAnalog(r)?r.level:50)
 })
 scanPLC(logic,state,ack)
 return v.rows.map((r,i)=>{
  const bit=state.bits[r.tag]
  const level=fioInput(r)?inputs[i]:bit?(fioAnalog(r)?r.level:100):0
  return {bit,signal:fault===i?'OPEN':fioSignal(r,level)}
 })
}
function fioDiagram(v,values,blocked){
 const height=94+v.rows.length*48
 const text=(x,y,s,color='#153450',size=14)=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'">'+esc(s)+'</text>'
 let body='<rect width="100%" height="100%" fill="#f1f6fa"/><rect width="100%" height="42" fill="#132e46"/>'
 for(const [x,s] of [[16,'FIELD DEVICE'],[315,'TERMINAL'],[450,'INTERFACE'],[696,'PLC'],[780,'FIELD VALUE']])body+=text(x,27,s,'white',12)
 v.rows.forEach((r,i)=>{
  const y=68+i*48,val=values?.[i],open=val?.signal==='OPEN'
  const color=blocked||open?'#b33d27':val?.bit?'#007564':'#577089'
  body+='<rect x="9" y="'+(y-20)+'" rx="6" width="900" height="42" fill="white"/>'
  const title=[...r.label]
  body+=text(17,y-2,title.length>21?title.slice(0,20).join('')+'…':r.label)+text(17,y+14,r.device+(r.axis?' · '+r.axis:''),'#536981',12)
  body+='<path stroke="'+color+'" stroke-width="2" d="M269 '+y+'h43m74 0h48m190 0h60"/>'
  const direction=fioInput(r)?1:-1
  for(const x of [298,422,670])body+='<path fill="'+color+'" d="M'+x+' '+y+'l'+(-8*direction)+' -5v10z"/>'
  body+=text(323,y+5,fioTerminal(r),color)+text(450,y+5,r.module)+text(696,y+5,r.tag+(val?val.bit?' · 1':' · 0':''),color)
  body+=text(780,y+5,blocked?'REVIEW':val?.signal||'—',color)
 })
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 '+height+'" width="920" height="'+height+'" font-family="Arial,sans-serif">'+body+text(14,height-14,'VIRTUAL SIGNAL PATHS   /   '+(blocked?'UNRESOLVED MAP   /   ':'')+'No power, return or protection wiring shown. Do not install from this study.','#86432b',12)+'</svg>'
}
function fioFiles(p,v,values,history){
 const {issues,load}=fioReview(p,v)
 const files={
  'Field-map.json':JSON.stringify({format:'Omega field IO 1',map:v},null,2),
  'Terminals.svg':fioDiagram(v,values,issues.length),
  'Channels.csv':csvTable([['Label','Device','Axis','Terminal','Module','Channel','Tag','Load mA','Threshold or high %'],...v.rows.map(r=>[r.label,r.device,r.axis,fioTerminal(r),r.module,r.channel,r.tag,r.ma,fioAnalog(r)?r.level:''])]),
  'Test.csv':csvTable([['Scan','Open terminal',...v.rows.map(r=>fioTerminal(r)+' field'),...v.rows.map(r=>r.tag+' bit')],...history]),
  'Review.txt':[fioScope,p.id,v.source==='demo'?'Feeder demo':'Project ladder','24 V demand '+load+' / '+v.capacity+' mA','Digital output limit '+v.limit+' mA',...issues,
   'Only mapped inputs are driven. Open input = false. Open outputs lose field response but keep PLC requests. Analog outputs use low scale or the selected high percentage.'].join('\n')
 }
 if(platforms[p.board]){
  const d=design(p)
  files['Axis-reference.csv']=csvTable([['Board','Driver','Axis signal','Planned MCU pin'],...d.keys.map(k=>[p.board,p.driverType,k,d.map[k]])])
  files['Review.txt']+='\nSeparate axis pin study. Field signals do not connect directly to MCU pins.\n'+d.issues.join('\n')
 }
 return files
}
function fioView(){
 return `<section class="panel" id="fioHome">
 <div class="spread"><h2>Machine I/O</h2><div class="row"><button id="fioGenerate">Map project ladder</button><button id="fioImport">Import map</button><button id="fioApply" class="primary">Apply map</button><button id="fioZip">Export study ZIP</button></div></div>
 <p>${fioScope}</p>
 <div class="fioFields">
 <label>Virtual PLC<select id="fioSource"><option value="demo">Sheet feeder demo</option><option value="project">Project ladder</option></select></label>
 <label>24 V supply · mA<input id="fioCapacity" type="number" min="1" max="50000"></label>
 <label>DO limit · mA per channel<input id="fioLimit" type="number" min="1" max="5000"></label>
 </div>
 <div id="fioSummary" role="status"></div>
 <div id="fioDesk"><div>
 <div class="spread"><h3>Signal paths</h3><div class="row"><button id="fioAdd">+ Device</button><button id="fioRemove">Remove</button></div></div>
 <div id="fioCanvas"></div>
 <p>Choose a path to edit. Each bank counts channels from 0 and terminal positions from 1.</p>
 </div>
 <div id="fioEdit"><h3 id="fioTitle"></h3>
 <label>Signal name<input id="fioLabel" maxlength="30"></label>
 <label>Field device<select id="fioDevice"></select></label>
 <label id="fioAxisBox">Drive assignment<select id="fioAxis"></select></label>
 <label>Interface<select id="fioModule"></select></label>
 <div class="fioFields">
 <label>Channel<select id="fioChannel"></select></label><label>PLC tag<select id="fioTag"></select></label>
 <label>24 V load · mA<input type="number" id="fioMa" min="0" max="5000"></label>
 <label id="fioLevelBox"><span id="fioLevelName"></span><input type="number" id="fioLevel" min="1" max="100"></label>
 </div><p id="fioRole"></p><button id="fioMatch">Use matching interface</button>
 <p>Device changes suggest an interface and example load. Check actual datasheets.</p></div></div>
 <div class="spread"><h3>Virtual wiring test</h3><div class="row"><button id="fioStep" class="primary">Step 100 ms</button><button id="fioFive">Step 500 ms</button><button id="fioAck">Acknowledge</button><button id="fioReset">Reset</button></div></div>
 <div id="fioInputs"></div><label>Open circuit<select id="fioFault"></select></label>
 <p id="fioState" role="status"></p><p>Step to sample inputs. Unmapped inputs stay off. An open input reads false. An open output keeps its PLC request and loses its field response. Acknowledging cleared alarms advances one scan and can resume virtual outputs.</p>
 <details><summary>Axis driver reference</summary><div id="fioAxes"></div></details>
 <p id="fioInfo" role="status"></p><p>Apply the map and save the project to keep it. Edits reset the test. Export before leaving or saving to retain the last 500 scans.</p></section>`
}
function startFieldIO(){
 const el=k=>$('#fio'+k),root=el('Home')
 let draft=structuredClone(job.fieldIO||fioDefault()),selected=0,state,values,history,inputs,report
 const options=(box,items)=>box.replaceChildren(...items.map(([v,s])=>new Option(s,v)))
 const list=(name,a)=>options(el(name),a.map(x=>[x,x]))
 options(el('Axis'),[['','Auxiliary drive'],...[...'XYZAB'].map(a=>[a,'Axis '+a])])
 list('Device',Object.keys(fioDevices));list('Module',fioAll);list('Channel',[0,1,2,3,4,5,6,7]);list('Tag',[...plcInputs,...plcCoils])
 const fields=['Source','Capacity','Limit','Label','Device','Module','Channel','Tag','Ma','Level','Axis']
 const row=()=>draft.rows[selected]
 const target=n=>fields.indexOf(n)<3?draft:row()
 const key=n=>n[0].toLowerCase()+n.slice(1)
 function editorFields(){
  for(const n of fields)el(n).value=target(n)[key(n)]
  const r=row()
  el('Title').textContent='Device '+(selected+1)+' · '+fioTerminal(r)
  el('AxisBox').hidden=!fioDrive(r)
  el('LevelBox').hidden=!fioAnalog(r)
  el('LevelName').textContent=fioInput(r)?'Trip point · %':'High output · %'
  el('Role').textContent='Requires '+fioModules[fioDevices[r.device][0]][fioDevices[r.device][1]]+' · '+(fioInput(r)?'Input to PLC':'Output from PLC')+(fioAnalog(r)?' · '+fioSignal(r,r.level):'')
  el('Add').disabled=draft.rows.length>=24
  el('Remove').disabled=draft.rows.length<=1
 }
 function diagram(){
  const box=el('Canvas')
  box.innerHTML=fioDiagram(draft,values,report.issues.length)
  const svg=box.querySelector('svg')
  const buttons=draft.rows.map((r,i)=>{
   const b=document.createElement('button')
   b.title=r.label
   b.setAttribute('aria-label','Edit '+(i+1)+' '+r.label)
   b.setAttribute('aria-pressed',String(i===selected))
   b.style.top=(46+i*48)/svg.height.baseVal.value*100+'%'
   b.style.height=44/svg.height.baseVal.value*100+'%'
   b.onclick=()=>{selected=i;editorFields();buttons.forEach((x,j)=>x.setAttribute('aria-pressed',String(i===j)))}
   return b
  })
  box.append(...buttons)
 }
 function reset(){
  state=newScan();history=[];values=null;inputs=draft.rows.map(()=>0)
  try{report=fioReview(job,fioClean(draft))}catch(e){report={issues:[e.message]}}
  const blocked=!!report.issues.length
  el('Summary').classList.toggle('fioProblem',blocked)
  el('Summary').textContent=blocked?report.issues.join(' • '):draft.rows.length+' channels · '+report.load+' / '+draft.capacity+' mA planned · '+(draft.capacity-report.load)+' mA spare · Virtual test available'
  el('Apply').disabled=el('Step').disabled=el('Five').disabled=blocked
  el('Ack').disabled=true
  el('State').textContent=blocked?'Resolve the map issues before testing.':'Scan 0 · Ready to sample'
  options(el('Fault'),[[-1,'No fault'],...draft.rows.map((r,i)=>[i,fioTerminal(r)+' · '+r.label])])
  const box=el('Inputs');box.replaceChildren()
  draft.rows.forEach((r,i)=>{
   if(!fioInput(r)||blocked)return
   const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span')
   input.type=fioAnalog(r)?'range':'checkbox'
   input.value=0;input.dataset.fioInput=i
   const update=()=>{
    inputs[i]=fioAnalog(r)?+input.value:input.checked?100:0
    name.textContent=r.tag+' · '+r.label+' · '+fioSignal(r,inputs[i])
   }
   update()
   input.oninput=()=>{update();pending()}
   label.append(name,input);box.append(label)
  })
  diagram()
 }
 function pending(){el('State').textContent='Inputs or fault changed. Step to update the displayed scan.'}
 el('Fault').onchange=pending
 function editMap(){
  reset();el('Info').textContent='Draft changed. Apply before saving.'
 }
 for(const n of fields)el(n).oninput=()=>{
  const input=el(n)
  target(n)[key(n)]=input.type==='number'?input.valueAsNumber:n==='Channel'?+input.value:input.value
  if(n==='Device'){
   const r=row(),[family,variant,ma]=fioDevices[r.device]
   r.module=fioModules[family][variant];r.ma=ma
   if(!fioDrive(r))r.axis=''
   r.tag=family[1]+r.tag[1]
   editorFields()
  }else if(['Channel','Module','Level'].includes(n)){
   if(n!=='Level')editorFields()
   else el('Role').textContent='Selected level · '+fioSignal(row(),row().level)
  }
  editMap()
 }
 el('Match').onclick=()=>{
  const [family,variant]=fioDevices[row().device]
  row().module=fioModules[family][variant]
  row().tag=family[1]+row().tag[1];editorFields();editMap()
 }
 el('Add').onclick=()=>{
  const i=plcInputs.findIndex(t=>!draft.rows.some(r=>r.tag===t))
  const r=i<0?fioRow('Relay coil (+ drive)','Q0',0,'New output'):fioRow('PNP sensor','I'+i,0,'New sensor')
  while(r.channel<7&&draft.rows.some(x=>fioTerminal(x)===fioTerminal(r)))r.channel++
  selected=draft.rows.length;draft.rows.push(r);editorFields();editMap()
 }
 el('Remove').onclick=()=>{draft.rows.splice(selected,1);selected=Math.min(selected,draft.rows.length-1);editorFields();editMap()}
 function step(count,ack=false){
  const fault=+el('Fault').value
  for(let j=0;j<count;j++){
   values=fioStep(job,draft,state,inputs,fault,ack)
   history.push([state.tick,fault<0?'':fioTerminal(draft.rows[fault]),...values.map(x=>x.signal),...values.map(x=>+x.bit)])
  }
  history=history.slice(-500)
  const alarms=tagRange('A',4).filter(t=>state.bits[t])
  el('Ack').disabled=!alarms.some(t=>!state.active[t])
  el('State').textContent='Scan '+state.tick+' · '+state.tick*100+' ms · '+(alarms.length?'Outputs inhibited · '+alarms.join(', '):'No latched alarms')+(fault<0?'':' · Open '+fioTerminal(draft.rows[fault]))
  diagram()
 }
 el('Step').onclick=()=>step(1)
 el('Five').onclick=()=>step(5)
 el('Ack').onclick=()=>step(1,true)
 el('Reset').onclick=reset
 el('Apply').onclick=()=>safe(()=>{
  job=validate({...job,fieldIO:fioClean(draft)});markDirty()
  el('Info').textContent='Map applied. Save the project to retain it.'
 })
 el('Zip').onclick=()=>safe(()=>download('Machine-IO.zip',engineeringZip(fioFiles(job,fioClean(draft),values,history)),'application/zip'))
 el('Generate').onclick=()=>safe(()=>{
  const next=fioFromLadder(job)
  if(!confirm('Replace the map with example PNP inputs and relay outputs from the project ladder? Verify each suggested device and load.'))return
  draft=next;selected=0;editorFields();editMap()
 })
 el('Import').onclick=()=>pick('.json',raw=>{
  if(!root.isConnected)return
  const file=JSON.parse(raw)
  if(file.format!=='Omega field IO 1')throw Error('Select Field-map.json from a machine I/O study.')
  const next=fioClean(file.map)
  if(confirm('Replace the draft and clear the test?')){draft=next;selected=0;editorFields();editMap()}
 })
 if(platforms[job.board]){
  const d=design(job)
  el('Axes').innerHTML='<p>'+esc([job.board,job.driverType,'Separate from virtual field channels',...d.issues].join(' · '))+'</p>'+assistTable(['Axis signal','Planned MCU pin'],d.keys.map(k=>[k,d.map[k]]))
 }else el('Axes').textContent='Select a supported controller to review planned axis signals.'
 editorFields();reset()
}
