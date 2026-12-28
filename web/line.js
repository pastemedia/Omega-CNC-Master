// Serial, deterministic, single-server stations with optional finite buffers.
// Times are seconds from shift start. All station setups can run in parallel.
const lineCut='PAP-001',lineBind='BND-013'
function lineStage(id,p){
 if(typeof id!=='string'||!Object.hasOwn(finishProfiles,id))throw Error('Unknown production station')
 if(p&&p.id!==id)throw Error('Station type differs from project')
 const rate=p?finishPlan(p).rate:600
 return {id,rate,setup:0,factor:id===lineCut&&p?plan(p).n:1}
}
function cleanLine(raw){
 if(!Array.isArray(raw?.stages)||!raw.stages.length||raw.stages.length>12)throw Error('Use 1–12 stations')
 const target=raw.target
 if(!Number.isInteger(target)||target<1||target>100000)throw Error('Enter 1–100000 finished units')
 let cut=false
 const stages=raw.stages.map((stage,i)=>{
  const {id,rate,setup,factor}=stage
  if(typeof id!=='string'||!Object.hasOwn(finishProfiles,id))throw Error('Unknown production station')
  if(id===lineBind&&i!==raw.stages.length-1)throw Error('Place the binder last')
  if(id===lineCut&&cut)throw Error('Use one sheet cutting stage per line')
  if(id===lineCut)cut=true
  if(!Number.isFinite(rate)||rate<.001||rate>1e7||!Number.isFinite(setup)||setup<0||setup>1440)throw Error('Station '+(i+1)+' needs a positive hourly rate and 0–1440 setup minutes')
  if(!Number.isInteger(factor)||factor<1||factor>5000||(![lineCut,lineBind].includes(id)&&factor!==1))throw Error('Check whole pieces per sheet or units per book (1–5000)')
  return {id,rate,setup,factor,...stationSettings(stage)}
 })
 return {target,stages,...shiftSettings(raw)}
}
// Use staffed seconds for dependencies. Convert to elapsed time only at display
// boundaries. A completion exactly at shift end precedes the off-duty interval.
const lineDefaults={shift:480,rest:0,paper:0,hourly:0,fixed:0}
const stationDefaults={buffer:0,loss:0,failure:0,repair:0}
function shiftSettings(raw){
 const {shift=480,rest=0,paper=0,hourly=0,fixed=0,currency='INR'}=raw
 if(![shift,rest].every(Number.isInteger)||shift<1||shift>1440||rest<0||rest>10080)throw Error('Use whole minutes for shifts (1–1440) and off time (0–10080)')
 if(![paper,hourly,fixed].every(n=>Number.isFinite(n)&&n>=0&&n<=1e8)||!['INR','USD','GBP','EUR'].includes(currency))throw Error('Check currency and nonnegative line costs')
 return {shift,rest,paper,hourly,fixed,currency}
}
function stationSettings({buffer=0,loss=0,failure=0,repair=0}){
 if(!Number.isInteger(buffer)||buffer<0||buffer>1e7)throw Error('Buffer must be a whole number of units. Zero means unlimited.')
 if(!Number.isInteger(loss)||loss<0||loss>90)throw Error('Use a whole reject percentage from 0 to 90')
 if(![failure,repair].every(n=>Number.isFinite(n)&&n>=0&&n<=1e7))throw Error('Breakdown and repair times must be nonnegative minutes')
 return {buffer,loss,failure,repair}
}
function elapsedAt(line,t,start=false){
 const shift=line.shift*60
 const breaks=start?Math.floor(t/shift):Math.max(0,Math.ceil(t/shift)-1)
 return t+breaks*line.rest*60
}
function workAt(line,seconds){
 const span=(line.shift+line.rest)*60,shift=line.shift*60
 return {off:seconds%span>=shift,work:Math.floor(seconds/span)*shift+Math.min(seconds%span,shift)}
}
// Reject a full cycle whenever accumulated losses reach one. Stop on the
// last required good cycle. Inverse gives the cycle that supplies good batch n.
function goodCycles(r,n){return n-Math.floor(n*r.loss/100)}
function requiredCycles(r,n){return n>0?Math.floor((n-1)*100/(100-r.loss))+1:0}
function afterRepair(r,t){return t>=r.failure*60&&t<(r.failure+r.repair)*60?(r.failure+r.repair)*60:t}
function completeWork(r,start,seconds){
 const end=start+seconds
 return start<r.failure*60&&end>r.failure*60?end+r.repair*60:end
}
function linePlan(raw){
 const line=cleanLine(raw),rows=line.stages.map(s=>({...s,name:finishProfiles[s.id][0],take:s.id===lineBind?s.factor:1,give:s.id===lineCut?s.factor:1}))
 let need=line.target,ratio=1,total=0
 for(let i=rows.length-1;i>=0;i--){
  const r=rows[i]
  const batches=Math.ceil(need/r.give)
  r.count=requiredCycles(r,batches)
  total+=r.count
  if(total>500000)throw Error('Reduce the job to 500000 station cycles or fewer')
  r.extra=batches*r.give-need
  r.rejects=r.count-batches
  r.capacity=r.rate*r.give*ratio*(1-r.loss/100)
  ratio*=r.give/r.take*(1-r.loss/100)
  need=r.count*r.take
 }
 const capacity=Math.min(...rows.map(r=>r.capacity))
 for(const r of rows){
  r.slowest=Math.abs(r.capacity-capacity)<=capacity*1e-10
  r.starts=new Float64Array(r.count)
  r.ends=new Float64Array(r.count)
  r.finished=new Float64Array(r.count)
  r.waitForStart=new Uint8Array(r.count)
  r.setupEnd=r.setup?completeWork(r,afterRepair(r,0),r.setup*60):0
  r.blocked=0;r.cursor=0
 }
 // Schedule cycles as soon as both dependencies are known: arrival from
 // upstream and, for a finite buffer, withdrawal of earlier lots downstream.
 while(total){
  const before=total
  let advanced=false
  for(const [i,r] of rows.entries()){
   const prev=rows[i-1],next=rows[i+1]
   while(r.cursor<r.count){
    const j=r.cursor
    const source=prev?requiredCycles(prev,Math.ceil((j+1)*r.take/prev.give)):0
    if(source&&source>prev.cursor)break
    const drain=next&&r.buffer?Math.ceil((goodCycles(r,j+1)*r.give-r.buffer)/next.take):0
    const arrival=source?prev.ends[source-1]:0
    const start=afterRepair(r,Math.max(arrival,j?r.ends[j-1]:r.setupEnd))
    r.starts[j]=start
    if(r.started!==j+1)advanced=true
    r.started=j+1
    if(drain>0&&(!next.started||drain>next.started))break
    const end=completeWork(r,start,3600/r.rate)
    r.finished[j]=end
    const release=drain>0?Math.max(end,next.starts[drain-1]):end
    // Withdrawal at a shift boundary happens after the break, even if
    // the producer finished its cycle exactly at the preceding shift end.
    r.waitForStart[j]=Number(drain>0&&next.starts[drain-1]>=end)
    r.ends[j]=r.waitForStart[j]?afterRepair(r,release):end
    r.blocked+=r.ends[j]-end
    r.cursor++;total--
   }
  }
  if(before===total&&!advanced)throw Error('Buffer cannot hold a complete transfer batch. Increase the output buffer or use 0 for unlimited.')
 }
 const work=rows.at(-1).ends.at(-1),duration=elapsedAt(line,work)
 const material=need*line.paper,labor=work/3600*line.hourly,cost=material+labor+line.fixed
 return {line,rows,capacity,need,duration,work,shifts:Math.ceil(work/(line.shift*60)),material,labor,cost,unit:rows.at(-1).id===lineBind?'books':rows.some(r=>r.id===lineCut)?'pieces':'sheets'}
}
function lineAt(plan,seconds){
 if(!Number.isFinite(seconds)||seconds<0||seconds>plan.duration)throw Error('Time outside production run')
 const {line}=plan,{off,work}=workAt(line,seconds)
 function count(times,start=false,station=null){
  let lo=0,hi=times.length
  while(lo<hi){
   const mid=(lo+hi)>>1
   if(elapsedAt(line,times[mid],start||!!(station&&station.waitForStart[mid]))<=seconds)lo=mid+1
   else hi=mid
  }
  return lo
 }
 return plan.rows.map((r,i)=>{
  const started=count(r.starts,true),done=count(r.ends,false,r),prev=plan.rows[i-1]
  const queue=(prev?goodCycles(prev,count(prev.ends,false,prev))*prev.give:plan.need)-started*r.take
  const state=done===r.count?'Complete':off?'Off shift':afterRepair(r,work)>work?'Repair':work<r.setupEnd?'Setup':started>done?(work>=r.finished[done]?'Blocked':'Working'):'Waiting'
  const good=goodCycles(r,done)
  return {done,queue,state,output:good*r.give,rejects:done-good}
 })
}
function lineNumber(v){return v>0&&v<.001?v.toPrecision(3):fmt(v)}
function lineTable(plan){
 const n=lineNumber
 return [['Station','Type','Cycles/h','Setup min','Input/cycle','Output/cycle','Cycles','Surplus','Capacity '+plan.unit+'/h','Bottleneck','First start s','Last release s','Buffer out (0 unlimited)','Reject %','Rejected cycles','Breakdown at min','Repair min','Blocked min'],
 ...plan.rows.map((r,i)=>[i+1,r.name,r.rate,r.setup,r.take,r.give,r.count,r.extra,n(r.capacity),r.slowest?'Yes':'No',n(elapsedAt(plan.line,r.starts[0],true)),n(elapsedAt(plan.line,r.ends.at(-1),r.waitForStart.at(-1))),i===plan.rows.length-1?'N/A':r.buffer,r.loss,r.rejects,r.failure,r.repair,n(r.blocked/60)]),
 [],['Target '+plan.unit,plan.line.target],['Source sheets',plan.need],['Elapsed min',n(plan.duration/60)],['Steady '+plan.unit+'/h',n(plan.capacity)],
 ['Shift min',plan.line.shift],['Off min',plan.line.rest],['Shifts',plan.shifts],['Staffed min',n(plan.work/60)],
 ['Currency',plan.line.currency],['Per sheet',plan.line.paper],['Per staffed hour',plan.line.hourly],['Fixed',plan.line.fixed],['Material',n(plan.material)],['Staffed time cost',n(plan.labor)],['Total',n(plan.cost)],['Per finished unit',n(plan.cost/plan.line.target)],
 ['Parallel setup. Rejects accumulate per cycle. Off time is unpaid. Excludes unentered costs and delays.']]
}
function lineSummary(plan){
 return plan.line.target+' '+plan.unit+' · '+plan.need+' source sheets · '+lineNumber(plan.duration/60)+' min · bottleneck '+plan.rows.flatMap((r,i)=>r.slowest?[(i+1)+' '+r.name]:[]).join(', ')
}
function shiftControls(){
 const fields=[['shift','Shift minutes'],['rest','Off minutes between shifts'],['paper','Material per source sheet'],['hourly','Line cost per staffed hour'],['fixed','Fixed job cost']]
 return '<div class="panel"><h3>Shifts and costs</h3><div class="shiftFields">'+fields.map(([k,title])=>'<label>'+title+'<input type="number" step="any" id="shift_'+k+'"></label>').join('')+'<label>Currency<select id="shift_currency"><option>INR</option><option>USD</option><option>EUR</option><option>GBP</option></select></label></div><p>All stations share repeating shifts. Off time pauses work and repairs. Hourly cost includes setup, waiting and downtime. Enter all prices in one currency. No exchange rates are applied.</p></div>'
}
function lineView(){
 return '<div class="spread"><h2>Production line</h2><div class="row"><button id="lineCsv">Schedule CSV</button><button class="primary" id="lineApply">Apply line</button></div></div>'+
 '<p>Arrange stations from left to right. New stations start at an illustrative 600 cycles/hour. Imported rates are snapshots. Check each handoff for size, orientation and stock compatibility.</p>'+
 '<div class="panel"><div class="row"><label>Finished quantity<input type="number" id="lineQty" min="1"></label><label>Station type<select id="lineType">'+Object.entries(finishProfiles).map(([id,[name]])=>'<option value="'+id+'">'+name+'</option>').join('')+'</select></label>'+
 '<button id="lineAdd">Add station</button><button id="lineCurrent">Add current setup</button><button id="lineImport">Add setup JSON</button></div>'+
 '<p>Enter rates in incoming units/hour except for the binder, which uses books/hour. Use a single cutter. Place the binder last and specify how many incoming units make one book.</p>'+
 '<p>Open Station limits to set an output buffer in units (0 means unlimited), rejected cycles and one breakdown measured from the start in staffed minutes. Zero repair time disables the breakdown.</p><div id="lineFlow"></div><p id="lineError" role="alert" class="bad"></p></div>'+
 shiftControls()+'<div class="panel" id="lineRun"><div class="finMetrics" id="lineStats"></div><div class="spread"><h3>Virtual run</h3><button id="linePlay">Play</button></div>'+
 '<input id="lineTime" type="range" min="0" max="10000" value="0" aria-label="Production timeline"><p id="lineClock"></p>'+
 '<table id="lineLive"><thead><tr><th>Station</th><th>State</th><th>Input waiting</th><th>Cycles</th><th>Output</th><th>Rejects</th><th>Blocked min¹</th><th>Final capacity/h</th></tr></thead><tbody></tbody></table>'+
 '<p>Playback compresses the run into 30 seconds. ¹ Blocked minutes cover the whole run. Rejections accumulate by cycle, dropping one complete batch at 100%. Amber marks the lowest long-run capacity after rejects, before downtime. This simulation sends no machine commands.</p></div>'+
 '<p>Apply line and save the project to keep changes. Setup JSON contains a single machine. Use .ocnc for the complete line.</p>'
}
function startLine(){
 const el=k=>$('#line'+k),flow=el('Flow'),time=el('Time'),play=el('Play')
 const draft=job.line?cleanLine(job.line):{target:job.q,stages:[],...lineDefaults,currency:job.currency}
 const stages=draft.stages
 if(!stages.length){
  try{stages.push(lineStage(job.id,job))}catch{}
 }
 el('Qty').value=draft.target
 let model,playing=false
 function stop(){clearInterval(ticker);playing=false;play.textContent='Play'}
 function frame(){
  const seconds=model.duration*(+time.value/10000),states=lineAt(model,seconds)
  el('Clock').textContent=lineNumber(seconds/60)+' / '+lineNumber(model.duration/60)+' min · '+states.at(-1).output+' '+model.unit+' produced'
  $('#lineLive tbody').innerHTML=model.rows.map((r,i)=>{
   const s=states[i]
   return '<tr><td>'+(i+1)+' · '+r.name+'</td><td>'+s.state+'</td><td>'+s.queue+'</td><td><progress max="'+r.count+'" value="'+s.done+'"></progress> '+s.done+' / '+r.count+'</td><td>'+s.output+'</td><td>'+s.rejects+'</td><td>'+lineNumber(r.blocked/60)+'</td><td>'+lineNumber(r.capacity)+(r.slowest?' · bottleneck':'')+'</td></tr>'
  }).join('')
 }
 function refresh(){
  stop();time.value=0;model=null
  el('Apply').disabled=el('Csv').disabled=true;el('Run').hidden=true
  flow.querySelectorAll('section').forEach(s=>s.classList.remove('lineSlow'))
  try{
   model=linePlan(draft)
   const {rows,line,unit,duration,capacity,need}=model
   rows.forEach((r,i)=>flow.children[i].classList.toggle('lineSlow',r.slowest))
   const extra=rows.find(r=>r.extra)
   const stats=[['Target',line.target+' '+unit],['Source sheets',need],['First output',lineNumber(elapsedAt(line,rows.at(-1).ends[0])/60)+' min'],['Total time',lineNumber(duration/60)+' min'],['Steady rate',lineNumber(capacity)+' '+unit+'/h'],['Surplus pieces',extra?.extra||0]]
   const money=v=>line.currency+' '+v.toFixed(2)
   stats.push(['Shifts',model.shifts],['Staffed time',lineNumber(model.work/60)+' min'],['Material',money(model.material)],['Staffed time cost',money(model.labor)],['Total incl. fixed',money(model.cost)],['Per target unit',money(model.cost/line.target)])
   el('Stats').innerHTML=stats.map(([label,value])=>'<div>'+label+'<b>'+value+'</b></div>').join('')
   el('Error').textContent='';el('Run').hidden=false;frame()
   el('Apply').disabled=el('Csv').disabled=false
  }catch(e){el('Error').textContent=e.message}
 }
 function render(){
  flow.innerHTML=stages.map((s,i)=>{
   for(const [k,v] of Object.entries(stationDefaults))if(s[k]===undefined)s[k]=v
   const input=(k,label)=>'<label>'+label+'<input type="number" step="any" data-field="'+k+'" value="'+(Number.isFinite(s[k])?s[k]:'')+'"></label>'
   return '<section><h3>'+(i+1)+' · '+finishProfiles[s.id][0]+'</h3>'+input('rate',s.id===lineBind?'Books/hour':'Input units/hour')+input('setup','Setup minutes')+
    (s.id===lineBind?input('factor','Units per book'):s.id===lineCut?input('factor','Pieces per sheet'):'')+
    '<details '+(s.loss||s.repair||s.buffer?'open':'')+'><summary>Station limits</summary>'+(i===stages.length-1?'':input('buffer','Output buffer · units'))+input('loss','Rejects · whole %')+input('failure','Breakdown at min')+input('repair','Repair minutes')+'</details>'+
    '<div class="row"><button aria-label="Move station '+(i+1)+' left" '+(!i?'disabled':'')+'>←</button><button aria-label="Move station '+(i+1)+' right" '+(i===stages.length-1?'disabled':'')+'>→</button><button>Remove</button></div></section>'
  }).join('')
  Array.from(flow.children).forEach((section,i)=>{
   section.querySelectorAll('input').forEach(input=>input.oninput=()=>{stages[i][input.dataset.field]=input.valueAsNumber;refresh()})
   section.querySelectorAll('button').forEach((b,k)=>b.onclick=()=>{
    const [s]=stages.splice(i,1)
    if(k!==2)stages.splice(i+(k?1:-1),0,s)
    render()
   })
  })
  for(const k of ['Add','Import','Current'])el(k).disabled=stages.length>=12
  refresh()
 }
 function append(s){if(stages.length<12){stages.push(s);render();flow.scrollLeft=flow.scrollWidth}}
 for(const k of [...Object.keys(lineDefaults),'currency']){
  const field=$('#shift_'+k)
  field.value=draft[k]
  field.oninput=()=>{draft[k]=k==='currency'?field.value:field.valueAsNumber;refresh()}
 }
 el('Qty').oninput=()=>{draft.target=el('Qty').valueAsNumber;refresh()}
 el('Add').onclick=()=>append(lineStage(el('Type').value))
 el('Current').onclick=()=>safe(()=>append(lineStage(job.id,job)))
 el('Import').onclick=()=>pick('.json',text=>{const p=readFinishFile(JSON.parse(text));append(lineStage(p.id,p))})
 time.oninput=()=>{stop();frame()}
 play.onclick=()=>{
  if(playing){stop();return}
  if(+time.value===10000)time.value=0
  const start=performance.now()-3*(+time.value)
  playing=true;play.textContent='Pause'
  ticker=setInterval(()=>{
   time.value=Math.min(10000,Math.floor((performance.now()-start)/3))
   frame();if(+time.value===10000)stop()
  },100)
 }
 el('Apply').onclick=()=>safe(()=>{job=validate({...job,line:model.line});markDirty();toast('Line applied. Save the project.')})
 el('Csv').onclick=()=>download('Production-schedule.csv',csvTable(lineTable(model)),'text/csv')
 render()
}
