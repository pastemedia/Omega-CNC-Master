function safe(fn){try{return fn()}catch(e){toast(e.message)}}
function settings(p,k){
 let h=''
 if(['path','print','box','sheet','guillotine'].includes(k))h+=field('grain','Orientation',['Free','Fixed'])
 if(k==='path'){
  h+=field('layout','Nesting',['Grid','Mixed rows'])+field('tool','Tool preset',Object.keys(toolBank))+field('side','Compensation',['Centre','Inside','Outside'])+field('diameter','Diameter / kerf')+field('thickness','Stock thickness')
  if(mill(p))h+=field('cutDepth','Depth')+field('passDepth','Depth per pass')
  if(posts(p).length===1)h+=field('feed','Feed mm/min')
 }
 if(k==='fold')h+=field('foldType','Pattern',['Accordion','Roll'])+field('shorten','Tuck reduction')
 if(k==='book')h+=field('glue','Glue buildup')+field('allowance','Hinge per side')+field('signature','Signature pages',[4,8,12,16,24,32])+field('creep','Creep per sheet')
 if(k==='print')h+=field('gripper','Gripper margin')+field('duplex','Sheet layout',['Single sided','Work and turn','Work and tumble'])
 if(k==='path')h+=field('travelX','X travel · 0 unset')+field('travelY','Y travel · 0 unset')
 return h
}
function costing(){
 const controls=field('currency','Currency',['INR','USD','EUR','GBP'])+field('stockCount','Stock on hand')+field('mediaCost','Cost per sheet / unit')+field('waste','Extra stock %')+field('minutes','Run minutes')+field('rate','Hourly rate')+field('setupCost','Setup cost')+field('markup','Markup %')
 return '<div class="work"><div class="panel"><h2>Production costs</h2><div class="fields">'+controls+'</div></div><div id="quote"></div></div>'
}
function showCost(){
 try{
  const r=plan(job),q=quote(job,r),money=x=>job.currency+' '+x.toFixed(2)
  $('#quote').innerHTML='<div class="panel"><h2>'+esc(job.name)+'</h2><p>'+job.q+' units · '+esc(job.material)+'</p><div class="metrics"><div>Stock required<b>'+q.stock+'</b></div><div>Shortfall<b>'+q.short+'</b></div></div><p>Materials · '+money(q.stock*job.mediaCost)+'</p><p>Time and setup · '+money(q.cost-q.stock*job.mediaCost)+'</p><p>Cost · '+money(q.cost)+'</p><hr><h2>Estimate · '+money(q.total)+'</h2><p>'+money(q.total/job.q)+' per unit, excluding tax.</p><div class="row"><button onclick="window.print()">Print estimate</button><button onclick="saveEstimate()">Cost CSV</button></div></div>'
 }catch(e){$('#quote').textContent=e.message}
}
function saveEstimate(){
 const q=quote(job,plan(job))
 download('estimate.csv','Currency,Quantity,Stock,Shortfall,Cost,Quote\n'+[job.currency,job.q,q.stock,q.short,q.cost.toFixed(2),q.total.toFixed(2)].join(','))
}
function review(p,r){
 try{
  const ev=compileCycle(p)
  if(ev.some(e=>e.fault||e.op==='Stop'))throw Error('Cycle halted. Motion is blocked.')
  if(r.k!=='path')return ''
  const m=motion(p,r)
  return '<p>'+p.strategy+' · sheet '+p.sheetIndex+' · '+m.paths.length+' paths · '+m.passes+' passes · '+m.repeats+' operations · '+fmt(m.minutes)+' min including travel, excluding acceleration and setup.</p>'
 }catch(e){return '<div class="note bad">'+esc(e.message)+'</div>'}
}
function controls(){
 return '<div class="fields">'+field('repeat','Loop count')+field('delay','Delay ms')+field('sensor','Virtual sensor',['On','Off'])+field('timeout','Timeout ms')+'</div><div class="row"><button onclick="resetSequence()">Restore template</button><button onclick="traceCycle()">Cycle trace</button><button onclick="trainingCode(false)">Arduino sketch</button><button onclick="trainingCode(true)">PLC Structured Text</button></div><p>Training exports simulate states without actuator outputs. Sensor samples and timers use the settings above.</p>'
}
function resetSequence(){update('sequence',recipe(job.id),true)}
function traceCycle(){safe(()=>show('Cycle trace','<pre>'+esc(compileCycle(job).map((e,i)=>[i+1,e.op,e.elapsed+' ms','count '+e.count,e.fault?'TIMEOUT':''].join('  ')).join('\n'))+'</pre>'))}
function trainingCode(plc){
 safe(()=>{
  const events=compileCycle(job)
  const lines=plc?['(* Offline sequence trace. Advance one scan at a time. No physical I/O. *)','PROGRAM OmegaTrace','VAR StepIndex : INT := 0; Count : DINT := 0; Fault : BOOL := FALSE; ElapsedMs : DINT := 0; END_VAR','CASE StepIndex OF']:['// Isolated serial training sketch. No actuator pins.','void setup(){',' Serial.begin(115200);']
  events.forEach((e,i)=>{
   const wait=e.elapsed-(events[i-1]?.elapsed||0)
   if(plc)lines.push(i+': (* '+e.op+' *) Count := '+e.count+'; ElapsedMs := '+e.elapsed+'; Fault := '+String(e.fault).toUpperCase()+'; StepIndex := '+(i+1)+';')
   else lines.push(' Serial.println(F("'+e.op+' · count '+e.count+'"));',...(wait?[' delay('+wait+'UL);']:[]),...(e.fault?[' Serial.println(F("Timeout"));']:[]))
  })
  download(plc?'OmegaTrace.st':'OmegaTrace.ino',[...lines,...(plc?['END_CASE;','END_PROGRAM']:['}','void loop(){}'])].join('\n'))
 })
}
function runSequence(){
 clearTimeout(ticker)
 safe(()=>{
  const ev=compileCycle(job);let i=0
  const advance=()=>{
   document.querySelectorAll('.current').forEach(x=>x.classList.remove('current'))
   const e=ev[i++]
   if(!e){$('#playing').textContent='Complete · count '+ev.at(-1).count;return}
   $('#step'+e.index).classList.add('current')
   $('#playing').textContent=e.op+' · count '+e.count+' · '+e.elapsed+' ms programmed waits'
   const delay=e.elapsed-(ev[i-2]?.elapsed||0)
   if(e.fault)ticker=setTimeout(()=>$('#playing').textContent='Sensor timeout · halted',delay)
   else if(e.op!=='Stop')ticker=setTimeout(advance,delay||420)
  }
  advance()
 })
}
function boardView(p){
 const lines=traces[p.axes].flatMap(([net,pts])=>pts.slice(1).map(([x,y,z],i)=>'<line x1="'+pts[i][0]+'" y1="'+pts[i][1]+'" x2="'+x+'" y2="'+y+'" stroke="'+(z?'#7ebdff':'#ffae72')+'" stroke-width=".45"><title>'+net+'</title></line>')).join('')
 const pads=boardParts(p).map(c=>'<g transform="translate('+c.x/.635+' '+c.y/.635+')"><text y="-3" fill="white" font-size="2.8">'+c.ref+'</text>'+c.pins.map((n,i)=>'<circle cx="'+(i>=14?12:0)+'" cy="'+4*(i>=14?27-i:i)+'" r="1.25" fill="#eed397" stroke="#204438" stroke-width=".25"><title>'+c.ref+'.'+(i+1)+' '+n+'</title></circle>').join('')+'</g>').join('')
 return '<svg viewBox="134 116 118 83" style="width:100%;background:#17594f;border-radius:6px;margin-top:12px">'+lines+pads+'</svg>'
}
function diagnostics(){
 const checks=['Omega CNC Studio 10.4.0',job.name,job.id,...reviewProject(job).rows.map(r=>r.status+' · '+r.name+' — '+r.detail),'Offline planning only. Verify settings independently.']
 if(draftProblem)checks.push(draftProblem)
 return '<div class="panel"><h2>Diagnostics</h2><pre>'+esc(checks.join('\n'))+'</pre><p>No live machine connected. Checks are limited to the configured model.</p><button id="report">Save report</button></div>'
}
let draftProblem=''
function markDirty(){
 dirty=true
 draftProblem=''
 if(job)try{
  const data=JSON.stringify({p:validate(job),key:activeKey})
  try{localStorage.setItem('omega1draft',data)}catch{draftProblem='Draft storage unavailable · export .ocnc'}
 }catch{draftProblem='Invalid settings · draft not updated'}
 saveStatus()
}
function clearDraft(){draftProblem='';try{localStorage.removeItem('omega1draft')}catch{}}
function recover(){
 const d=read('draft',null)
 if(!d)return
 try{
  const p=validate(d.p)
  show('Recover unsaved work','<p>'+esc(p.name)+'</p><div class="row"><button id="restore">Restore</button><button onclick="clearDraft();modal.close()">Discard</button></div>')
  $('#restore').onclick=()=>{modal.close();edit(p.id,saved.some(v=>v.key===d.key)?d.key:'',p);markDirty()}
 }catch{toast('Draft could not be restored')}
}
function revision(op){
 if(!activeKey)return
 if(window.chrome?.webview){
  window.chrome.webview.postMessage('history:'+JSON.stringify({op,key:activeKey,p:op==='save'?job:undefined}))
 }else{
  const k='history-'+activeKey
  if(op==='save')store(k,[{stamp:new Date().toISOString(),json:JSON.stringify(job)},...read(k,[])].slice(0,5))
  else if(op==='remove')store(k,[])
  else showHistory({history:read(k,[]),key:activeKey})
 }
}
function showHistory(data){
 if(data.historyError)return toast('SQLite history unavailable. Export a project backup.')
 if(data.key!==activeKey||!data.history)return
 show('Saved versions','<p>Restore a version as an unsaved copy. Your current saved project will remain available.</p><div id="versions"></div>')
 if(!data.history.length)$('#versions').textContent='No versions yet. Save once to start version history.'
 for(const item of data.history){
  const b=document.createElement('button');b.textContent=new Date(item.stamp).toLocaleString()
  b.onclick=()=>safe(()=>{
   if(dirty&&!confirm('Replace unsaved changes?'))return
   const old=validate(JSON.parse(item.json));modal.close();edit(old.id,'',old);markDirty()
  })
  const details=document.createElement('details')
  details.innerHTML='<summary>Compare changes</summary><pre></pre>'
  details.ontoggle=()=>safe(()=>{
   if(details.open)details.lastChild.textContent=uxCompare(validate(JSON.parse(item.json)),job).map(row=>row.join(' · ')).join('\n')||'No differences.'
  })
  $('#versions').append(b,details)
 }
}
if(typeof window!=='undefined'&&window.chrome?.webview)window.chrome.webview.addEventListener('message',e=>showHistory(e.data))
function controllerReport(input,count=3){
 const fields=new Map(),axes=[]
 for(const line of input.trim().split(/\r?\n/)){
  const match=line.trim().match(/^\$(\d+)=(\d+(?:\.\d+)?)(?:\s+.*)?$/)
  if(match){
   if(fields.has(+match[1]))throw Error('Duplicate GRBL setting. Use one report.')
   fields.set(+match[1],Number(match[2]))
  }
 }
 for(let i=0;i<count;i++){
  const travel=fields.get(130+i),steps=fields.get(100+i),feed=fields.get(110+i)
  if(!Number.isFinite(travel)||travel<=0||travel>100000)throw Error('Missing or invalid GRBL $'+(130+i)+' travel')
  axes.push({travel,steps,feed})
 }
 return axes
}
function readController(){
 show('Inspect GRBL 1.1 settings','<p>Paste an existing $$ report to review axis travel, steps/mm and maximum feed. This does not connect to hardware.</p><textarea rows="9" id="grbl"></textarea><pre id="review"></pre><div class="row"><button id="inspect">Inspect</button><button id="accept" disabled>Copy measured travel</button></div>')
 $('#inspect').onclick=()=>{
  try{
   const a=controllerReport($('#grbl').value)
   $('#review').textContent=a.map((v,i)=>'XYZ'[i]+' · '+v.travel+' mm · '+(v.steps||'?')+' steps/mm · '+(v.feed||'?')+' mm/min').join('\n')
   $('#accept').disabled=false
   $('#accept').onclick=()=>{
    ;[job.travelX,job.travelY,job.travelZ]=a.map(v=>v.travel)
    if(a[0].feed&&a[1].feed)job.maxFeed=Math.min(a[0].feed,a[1].feed)
    modal.close();markDirty();editor()
   }
  }catch(e){$('#review').textContent=e.message;$('#accept').disabled=true}
 }
 $('#grbl').oninput=()=>$('#accept').disabled=true
}
function calibration(){
 show('Drive calculator','<p>One motor revolution at the drive input. Specify linear movement per output revolution, including belt pitch × teeth or screw lead.</p><div class="fields">'+[['Full steps',200],['Microsteps',16],['Motor / output ratio',1],['Travel mm',8]].map(([title,n],i)=>'<label>'+title+'<input type="number" id="drive'+i+'" min="0" value="'+n+'"></label>').join('')+'</div><pre id="driveResult"></pre>')
 function calc(){
  const v=[0,1,2,3].map(i=>Number($('#drive'+i).value))
  $('#driveResult').textContent=v.every(x=>x>0&&x<=1e6)?fmt(v[0]*v[1]*v[2]/v[3])+' steps / mm':'All values must be positive.'
 }
 modal.oninput=calc;modal.onclose=()=>{modal.oninput=null};calc()
}
function productionCSV(){
 safe(()=>{
  const p=job,r=plan(p),rows=['Position,X mm,Y mm,Width mm,Height mm,Rotation']
  for(let i=0;i<Math.min(p.q,r.n);i++){
   const {x,y,a,b,rot}=slot(p,r,i)
   rows.push([i+1,fmt(x),fmt(y),fmt(a),fmt(b),rot?90:0].join(','))
  }
  download(p.id+'-first-sheet.csv',rows.join('\r\n'))
 })
}
function dxf(){
 safe(()=>{
  const p=job,{paths,items}=motion(p)
  const lines=[0,'SECTION',2,'HEADER',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
  for(const [index,path] of paths.entries()){
   if(p.strategy==='Drill'){
    lines.push(0,'CIRCLE',100,'AcDbEntity',8,'DRILL_REVIEW',100,'AcDbCircle',10,path[0][0],20,fmt(p.H-path[0][1]),40,p.diameter/2)
    continue
   }
   const closed=path[0].join()===path.at(-1).join(),a=closed?path.slice(0,-1):path
   lines.push(0,'LWPOLYLINE',100,'AcDbEntity',8,items[index].layer.toUpperCase()+'_REVIEW',100,'AcDbPolyline',90,a.length,70,closed?1:0)
   for(const [x,y] of a)lines.push(10,x,20,fmt(p.H-y))
  }
  download(p.id+'-sheet-'+p.sheetIndex+'-review.dxf',[...lines,0,'ENDSEC',0,'EOF'].join('\r\n'))
 })
}
function contactSheet(){
 safe(()=>{
  const p=job,r=plan(p)
  const layouts=[]
  if(r.k==='guillotine'){
   const positions=(count,d)=>[...new Set(Array.from({length:count},(_,i)=>[fmt(p.m+i*(d+p.gap)),fmt(p.m+i*(d+p.gap)+d)]).flat())]
   for(const [axis,edges] of [['Y',positions(r.ny,r.b)],['X',positions(r.nx,r.a)]]){
    for(const v of edges)layouts.push([axis,v,axis==='Y'?'Strip from original top':'Trim strips from original left'])
   }
  }else if(r.k==='fold'){
   for(let i=1;i<p.panels;i++)layouts.push(['X',fmt(i*r.panel),p.foldType==='Roll'?'Inward':i%2?'Valley':'Mountain'])
  }
  download(p.id+'-reference-edges.csv',['Axis,Reference mm,Operation',...layouts.map(a=>a.join(','))].join('\r\n'))
 })
}
function jobExports(r){
 let buttons=''
 if(r.n)buttons+='<button onclick="productionCSV()">First sheet CSV</button>'
 if(['guillotine','fold'].includes(r.k))buttons+='<button onclick="contactSheet()">Reference edges CSV</button>'
 if(r.k==='path')buttons+='<button onclick="dxf()">Review DXF</button>'
 return buttons
}

function statusReport(text){
 const frames=[...text.matchAll(/<([^<>\r\n]{1,512})>/g)]
 if(!frames.length)throw Error('No complete GRBL 1.1 status frame. Paste a captured status log.')
 const states=[],seen=new Set()
 for(const [,body] of frames){
  const [state,...fields]=body.split('|')
  if(!/^(Idle|Run|Hold|Jog|Alarm|Door|Check|Home|Sleep)(:[0-9]+)?$/.test(state))throw Error('Unrecognized controller state')
  const coords=fields.filter(v=>/^[MW]Pos:/.test(v))
  if(coords.length!==1||!/^([MW]Pos):[-+]?\d+(?:\.\d+)?(?:,[-+]?\d+(?:\.\d+)?){2}$/.test(coords[0]))throw Error('Expected one XYZ position per status frame')
  seen.add(state)
  states.push([state,coords[0]])
 }
 const [state,position]=states.at(-1)
 return ['Frames · '+states.length,'States observed · '+[...seen].join(', '),'Last sample · '+state,
  (position.startsWith('M')?'Machine':'Work')+' XYZ · '+position.slice(5)+' (controller units)',
  /ALARM:|error:/i.test(text)||states.some(([s])=>s!=='Idle')?'Review non-idle states or errors before continuing.':'Idle samples only. This does not establish safe operation.'].join('\n')
}
function inspectStatus(){
 const desktop=window.chrome?.webview
 show('GRBL status review','<p>Paste a GRBL 1.1 log or capture existing output from an isolated test fixture. No commands are sent. Most GRBL devices need an external status request and may remain silent.</p>'+
 (desktop?'<p>Opening a port can reset a board. Disconnect all motors, tools and machine wiring first.</p><div class="row"><select aria-label="Bench port" id="port"></select><button id="listen" disabled>Listen 5 s · 115200</button></div>':'')+
 '<textarea id="statusLog" maxlength="32768" rows="6" placeholder="&lt;Idle|MPos:0,0,0|FS:0,0&gt;"></textarea><button id="parseLog">Review log</button><pre id="statusResult"></pre><p>Verify model and firmware, report units, work offsets, axis direction and limits against the machine manual. Never infer clearance from a status frame.</p>')
 const log=$('#statusLog'),result=$('#statusResult')
 const parse=()=>{try{result.textContent=statusReport(log.value)}catch(e){result.textContent=e.message}}
 $('#parseLog').onclick=parse
 log.oninput=()=>result.textContent=''
 if(!desktop)return
 const listen=$('#listen'),port=$('#port')
 function receive({data}){
  if(data.token)return
  if(data.serialPorts){
   for(const name of data.serialPorts)port.add(new Option(name,name))
   listen.disabled=!port.length
   if(!port.length)result.textContent='No serial ports found.'
  }else if(data.serialError||typeof data.serialText==='string'){
   listen.disabled=!port.length
   if(data.serialError)result.textContent=data.serialError
   else{log.value=data.serialText;parse()}
  }
 }
 desktop.addEventListener('message',receive)
 modal.addEventListener('close',()=>desktop.removeEventListener('message',receive),{once:true})
 listen.onclick=()=>{listen.disabled=true;result.textContent='Waiting for samples…';desktop.postMessage('listen:'+port.value)}
 desktop.postMessage('listen:')
}
