// Serial, deterministic, single-server stations with unlimited intermediate storage.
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
 const stages=raw.stages.map(({id,rate,setup,factor},i)=>{
  if(typeof id!=='string'||!Object.hasOwn(finishProfiles,id))throw Error('Unknown production station')
  if(id===lineBind&&i!==raw.stages.length-1)throw Error('Place the binder last')
  if(id===lineCut&&cut)throw Error('Use one sheet cutting stage per line')
  if(id===lineCut)cut=true
  if(!Number.isFinite(rate)||rate<.001||rate>1e7||!Number.isFinite(setup)||setup<0||setup>1440)throw Error('Station '+(i+1)+' needs a positive hourly rate and 0–1440 setup minutes')
  if(!Number.isInteger(factor)||factor<1||factor>5000||(![lineCut,lineBind].includes(id)&&factor!==1))throw Error('Check whole pieces per sheet or units per book (1–5000)')
  return {id,rate,setup,factor}
 })
 return {target,stages}
}
function linePlan(raw){
 const line=cleanLine(raw),rows=line.stages.map(s=>({...s,name:finishProfiles[s.id][0],take:s.id===lineBind?s.factor:1,give:s.id===lineCut?s.factor:1}))
 let need=line.target,ratio=1,total=0
 for(let i=rows.length-1;i>=0;i--){
  const r=rows[i]
  r.count=Math.ceil(need/r.give)
  total+=r.count
  if(total>500000)throw Error('Reduce the job to 500000 station cycles or fewer')
  r.extra=r.count*r.give-need
  r.capacity=r.rate*r.give*ratio
  ratio*=r.give/r.take
  need=r.count*r.take
 }
 const capacity=Math.min(...rows.map(r=>r.capacity))
 for(const [i,r] of rows.entries()){
  const prev=rows[i-1],cycle=3600/r.rate
  r.slowest=Math.abs(r.capacity-capacity)<=capacity*1e-10
  r.starts=new Float64Array(r.count)
  r.ends=new Float64Array(r.count)
  for(let j=0;j<r.count;j++){
   const arrival=prev?prev.ends[Math.ceil((j+1)*r.take/prev.give)-1]:0
   r.starts[j]=Math.max(arrival,j?r.ends[j-1]:r.setup*60)
   r.ends[j]=r.starts[j]+cycle
  }
 }
 return {line,rows,capacity,need,duration:rows.at(-1).ends.at(-1),unit:rows.at(-1).id===lineBind?'books':rows.some(r=>r.id===lineCut)?'pieces':'sheets'}
}
function lineAt(plan,seconds){
 if(!Number.isFinite(seconds)||seconds<0||seconds>plan.duration)throw Error('Time outside production run')
 function count(times){
  let lo=0,hi=times.length
  while(lo<hi){
   const mid=(lo+hi)>>1
   if(times[mid]<=seconds)lo=mid+1
   else hi=mid
  }
  return lo
 }
 return plan.rows.map((r,i)=>{
  const started=count(r.starts),done=count(r.ends)
  const queue=i?count(plan.rows[i-1].ends)*plan.rows[i-1].give-started*r.take:plan.need-started*r.take
  const state=done===r.count?'Complete':seconds<r.setup*60?'Setup':started>done?'Working':'Waiting'
  return {done,queue,state,output:done*r.give}
 })
}
function lineNumber(v){return v>0&&v<.001?v.toPrecision(3):fmt(v)}
function lineTable(plan){
 const n=lineNumber
 return [['Station','Type','Cycles/h','Setup min','Input/cycle','Output/cycle','Cycles','Surplus','Capacity '+plan.unit+'/h','Bottleneck','First start s','Last finish s'],
 ...plan.rows.map((r,i)=>[i+1,r.name,r.rate,r.setup,r.take,r.give,r.count,r.extra,n(r.capacity),r.slowest?'Yes':'No',n(r.starts[0]),n(r.ends.at(-1))]),
 [],['Target '+plan.unit,plan.line.target],['Source sheets',plan.need],['Elapsed min',n(plan.duration/60)],['Steady '+plan.unit+'/h',n(plan.capacity)],
 ['Ideal sequence only. Parallel setup, unlimited queues, no changeovers, waste, faults or transport delays beyond station cycles.']]
}
function lineSummary(plan){
 return plan.line.target+' '+plan.unit+' · '+plan.need+' source sheets · '+lineNumber(plan.duration/60)+' min · bottleneck '+plan.rows.flatMap((r,i)=>r.slowest?[(i+1)+' '+r.name]:[]).join(', ')
}
function lineView(){
 return '<div class="spread"><h2>Production line</h2><div class="row"><button id="lineCsv">Schedule CSV</button><button class="primary" id="lineApply">Apply line</button></div></div>'+
 '<p>Arrange stations from left to right. New stations start at an illustrative 600 cycles/hour. Imported rates are snapshots. Check each handoff for size, orientation and stock compatibility.</p>'+
 '<div class="panel"><div class="row"><label>Finished quantity<input type="number" id="lineQty" min="1"></label><label>Station type<select id="lineType">'+Object.entries(finishProfiles).map(([id,[name]])=>'<option value="'+id+'">'+name+'</option>').join('')+'</select></label>'+
 '<button id="lineAdd">Add station</button><button id="lineCurrent">Add current setup</button><button id="lineImport">Add setup JSON</button></div>'+
 '<p>Enter rates in incoming units/hour except for the binder, which uses books/hour. Use a single cutter. Place the binder last and specify how many incoming units make one book.</p>'+
 '<div id="lineFlow"></div><p id="lineError" role="alert" class="bad"></p></div>'+
 '<div class="panel" id="lineRun"><div class="finMetrics" id="lineStats"></div><div class="spread"><h3>Virtual run</h3><button id="linePlay">Play</button></div>'+
 '<input id="lineTime" type="range" min="0" max="10000" value="0" aria-label="Production timeline"><p id="lineClock"></p>'+
 '<table id="lineLive"><thead><tr><th>Station</th><th>State</th><th>Input waiting</th><th>Cycles</th><th>Output</th><th>Final capacity/h</th></tr></thead><tbody></tbody></table>'+
 '<p>Playback compresses the run into 30 seconds. Setup starts together. The model assumes unlimited queues and excludes waste, downtime and transport outside the entered cycles. Amber marks the lowest sustained capacity. This simulation sends no machine commands.</p></div>'+
 '<p>Apply line and save the project to keep changes. Setup JSON contains a single machine. Use .ocnc for the complete line.</p>'
}
function startLine(){
 const el=k=>$('#line'+k),flow=el('Flow'),time=el('Time'),play=el('Play')
 const draft=job.line?cleanLine(job.line):{target:job.q,stages:[]}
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
   return '<tr><td>'+(i+1)+' · '+r.name+'</td><td>'+s.state+'</td><td>'+s.queue+'</td><td><progress max="'+r.count+'" value="'+s.done+'"></progress> '+s.done+' / '+r.count+'</td><td>'+s.output+'</td><td>'+lineNumber(r.capacity)+(r.slowest?' · bottleneck':'')+'</td></tr>'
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
   const stats=[['Target',line.target+' '+unit],['Source sheets',need],['First output',lineNumber(rows.at(-1).ends[0]/60)+' min'],['Total time',lineNumber(duration/60)+' min'],['Steady rate',lineNumber(capacity)+' '+unit+'/h'],['Surplus pieces',extra?.extra||0]]
   el('Stats').innerHTML=stats.map(([label,value])=>'<div>'+label+'<b>'+value+'</b></div>').join('')
   el('Error').textContent='';el('Run').hidden=false;frame()
   el('Apply').disabled=el('Csv').disabled=false
  }catch(e){el('Error').textContent=e.message}
 }
 function render(){
  flow.innerHTML=stages.map((s,i)=>{
   const input=(k,label)=>'<label>'+label+'<input type="number" step="any" data-field="'+k+'" value="'+(Number.isFinite(s[k])?s[k]:'')+'"></label>'
   return '<section><h3>'+(i+1)+' · '+finishProfiles[s.id][0]+'</h3>'+input('rate',s.id===lineBind?'Books/hour':'Input units/hour')+input('setup','Setup minutes')+
    (s.id===lineBind?input('factor','Units per book'):s.id===lineCut?input('factor','Pieces per sheet'):'')+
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
