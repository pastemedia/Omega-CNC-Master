// Discrete-event training model. No physical I/O, PLC scan or CAM changes.
const labSensors=['Stock present','Registration mark','Clamp confirmed','Head ready','Pressure ready','Exit clear','Quality accepted','Station ready']
const labControl=['Repeat','End repeat','If sensor','End if','Wait for sensor','Delay','Count','Stop']
function labOps(id){return [...new Set(['Load','Feed','Register',...station(id),'Inspect','Eject',...labControl])]}
function labKind(op){
 if(['Wait for sensor','If sensor'].includes(op))return 'sensor'
 if(!labControl.includes(op))return 'action'
 return op==='Delay'?'timer':'logic'
}
function labBlock(op,sensor='Station ready'){
 return {op,sensor,expected:true,observed:true,ms:op==='Wait for sensor'?120:op==='Delay'?250:500,timeout:1500,times:2}
}
function labRecipe(id){
 return [labBlock('Repeat'),labBlock('Load'),labBlock('Wait for sensor','Stock present'),labBlock('Register','Stock present'),
 labBlock('Wait for sensor','Registration mark'),...station(id).filter(op=>!['Count','Inspect','Load','Register','Eject'].includes(op)).map(op=>labBlock(op,'Head ready')),
 labBlock('Delay'),labBlock('Inspect'),labBlock('Eject','Exit clear'),labBlock('Count'),labBlock('End repeat')]
}
function labFromSequence(p){
 return p.sequence.map(op=>({...labBlock(op),ms:op==='Delay'?p.delay:op==='Wait for sensor'?0:500,
  observed:labKind(op)==='sensor'?p.sensor==='On':true,times:p.repeat,timeout:p.timeout}))
}
function cleanLab(id,blocks){
 if(!Array.isArray(blocks)||!blocks.length||blocks.length>60)throw Error('Use 1–60 cycle blocks.')
 const allowed=labOps(id)
 return blocks.map((v,i)=>{
  if(!allowed.includes(v?.op)||!labSensors.includes(v.sensor)||typeof v.expected!=='boolean'||typeof v.observed!=='boolean')throw Error('Check operation or sensor at block '+(i+1))
  const {op,sensor,expected,observed,ms,timeout,times}=v
  if(!Number.isInteger(ms)||ms<0||ms>600000||!Number.isInteger(timeout)||timeout<1||timeout>600000||!Number.isInteger(times)||times<1||times>1000)
   throw Error('Block '+(i+1)+' · use whole milliseconds (0–600000), a positive timeout and 1–1000 repetitions.')
  return {op,sensor,expected,observed,ms,timeout,times}
 })
}
function labProgram(id,raw){
 const blocks=cleanLab(id,raw),stack=[],pairs=new Map()
 blocks.forEach(({op},i)=>{
  if(op==='Repeat'||op==='If sensor')stack.push(i)
  if(op==='End repeat'||op==='End if'){
   const start=stack.pop()
   if(blocks[start]?.op!==(op==='End if'?'If sensor':'Repeat'))throw Error('Unmatched '+op+' at block '+(i+1))
   pairs.set(start,i);pairs.set(i,start)
  }
 })
 if(stack.length)throw Error('Close '+blocks[stack.at(-1)].op+' at block '+(stack.at(-1)+1))
 return {blocks,pairs}
}
function labRun(program,inject=null){
 const {blocks,pairs}=program,trace=[],loops=new Map()
 let elapsed=0,count=0,reason=''
 for(let i=0;i<blocks.length;i++){
  if(trace.length>=1000)throw Error('Reduce repeats to stay within 1,000 events.')
  const step=trace.length+1,b=blocks[i],{op,sensor,expected}=b,kind=labKind(op)
  const fault=inject?.step===step?inject.fault:''
  const observed=fault==='Opposite level'?!b.observed:b.observed
  const match=expected===observed,start=elapsed
  let next=i+1,result='Complete',duration=0,output=''
  if(fault==='Guard opened'||fault==='Stop requested'||fault==='Jam')reason=fault
  else if(op==='Stop')reason='Program stop'
  else if(op==='Wait for sensor'){
   if(!match||b.ms>b.timeout){duration=b.timeout;reason=sensor+' timeout'}
   else{duration=b.ms;result='Detected'}
  }else if(op==='If sensor'){
   result=match?'Enter branch':'Skip branch'
   if(!match)next=pairs.get(i)+1
  }else if(op==='Repeat'){
   loops.set(i,b.times);result=b.times+' passes'
  }else if(op==='End repeat'){
   const from=pairs.get(i),left=loops.get(from)-1
   loops.set(from,left)
   if(left){next=from+1;result=left+' remaining'}
  }else if(op==='Count')count++
  else if(op==='Delay')duration=b.ms
  else if(kind==='action'){
   if(!match)reason=sensor+' interlock'
   else{output=op;duration=b.ms}
  }
  elapsed+=duration
  const input=kind==='action'||kind==='sensor'?sensor+' · '+(observed?'On':'Off')+' / expected '+(expected?'On':'Off'):''
  trace.push({step,block:i+1,op,start,end:elapsed,duration,input,output,count,result:reason||result})
  if(reason)break
  i=next-1
 }
 return {trace,elapsed,count,reason,finalOutput:'Off'}
}
function labAudit(program){
 const baseline=labRun(program),checks=[]
 for(const row of baseline.trace){
  const b=program.blocks[row.block-1],kind=labKind(b.op)
  if(row===baseline.trace.at(-1)&&baseline.reason)break
  if(kind!=='action'&&b.op!=='Wait for sensor')continue
  for(const fault of ['Guard opened','Stop requested','Jam','Opposite level']){
   const r=labRun(program,{step:row.step,fault}),last=r.trace.at(-1)
   const cause=fault==='Opposite level'?b.sensor+(kind==='action'?' interlock':' timeout'):fault
   checks.push({step:row.step,block:row.block,op:b.op,fault,reason:r.reason,elapsed:r.elapsed,
    stopped:last.step===row.step&&!last.output&&r.reason===cause&&r.finalOutput==='Off'})
  }
 }
 return {checks,total:checks.length,stopped:checks.filter(v=>v.stopped).length}
}
function labView(){
 return '<div class="spread"><h2>Cycle lab</h2><div class="row"><button id="cy_recipe">Machine example</button><button id="cy_import">Copy sequence</button><button class="primary" id="cy_apply">Apply cycle</button></div></div>'+
 '<p>Virtual signals only. Each block has its own simulated input. Guard, stop and jam checks run at block entry. This study stays separate from CAM and PLC logic. Apply and save before leaving.</p>'+
 '<div id="cy_grid"><div class="panel"><div class="spread"><h3>Function blocks</h3><b id="cy_size"></b></div><div class="row"><select aria-label="Add operation" id="cy_op">'+labOps(job.id).map(op=>'<option>'+op+'</option>').join('')+'</select><button id="cy_add">Insert after</button></div><div id="cy_list"></div><div class="row"><button id="cy_up">Move up</button><button id="cy_down">Move down</button><button id="cy_clone">Duplicate</button><button id="cy_delete">Remove</button></div></div>'+
 '<div><div class="panel"><h3 id="cy_title"></h3><div id="cy_fields" class="fields"></div><p id="cy_hint"></p></div>'+
 '<div class="panel"><h3>Cycle simulation</h3><div class="fields"><label>Event number<input type="number" min="1" value="1" id="cy_event"></label><label>Fault at entry<select id="cy_fault">'+['None','Guard opened','Stop requested','Jam','Opposite level'].map(v=>'<option>'+v+'</option>').join('')+'</select></label></div>'+
 '<p id="cy_status" role="status"></p><div id="cy_bar"></div><div id="cy_nav" class="row"><button id="cy_prev">Previous</button><input type="range" aria-label="Trace event" min="1" id="cy_seek"><button id="cy_next">Next event</button></div><div id="cy_detail"></div>'+
 '<div class="row"><button id="cy_sweep">Test all interlocks</button><button id="cy_json">Cycle JSON</button><button id="cy_csv">Trace CSV</button></div><div id="cy_audit"></div></div></div></div><div id="cy_table" class="panel"></div>'
}
function startLab(){
 const p=job,el=k=>$('#cy_'+k)
 let blocks=structuredClone(p.cycleLab||labRecipe(p.id)),index=0,run,program,sweep,inject
 const level=(k,label,v)=>'<label>'+label+'<select data-k="'+k+'"><option>Off</option><option '+(v?'selected':'')+'>On</option></select></label>'
 const field=(k,label,v)=>'<label>'+label+'<input type="number" data-k="'+k+'" value="'+(Number.isFinite(v)?v:'')+'"></label>'
 function locate(step){
  if(!run)return
  const row=run.trace[step-1]
  el('seek').value=step;el('prev').disabled=step===1;el('next').disabled=step===run.trace.length
  el('detail').textContent='Event '+step+' · Block '+row.block+' · '+row.op+' · '+row.start+'–'+row.end+' ms · '+(row.input||'Logic')+' · '+row.result
  for(const node of el('bar').children)node.classList.toggle('current',+node.dataset.step===step)
  for(const node of el('list').children)node.classList.toggle('traced',+node.dataset.index===row.block-1)
  const target=el('table').querySelector('tbody tr:nth-child('+step+')')
  el('table').querySelector('.current')?.classList.remove('current')
  target.classList.add('current')
  target.closest('.cy_scroll').scrollTop=Math.max(0,target.offsetTop-55)
 }
 function refresh(){
  run=program=sweep=inject=null
  for(const k of ['bar','detail','audit','table'])el(k).replaceChildren()
  for(const k of ['apply','json','csv','sweep','seek','prev','next'])el(k).disabled=true
  el('list').innerHTML=blocks.map((b,i)=>'<button data-index="'+i+'" class="'+labKind(b.op)+(i===index?' selected':'')+'"><b>'+(i+1)+'</b><strong>'+b.op+'</strong><small>'+(['action','sensor'].includes(labKind(b.op))?b.sensor:b.op==='Repeat'?b.times+' passes':b.op==='Delay'?b.ms+' ms':'')+'</small></button>').join('')
  el('size').textContent=blocks.length+' / 60'
  el('up').disabled=!index;el('down').disabled=index===blocks.length-1
  el('delete').disabled=blocks.length===1;el('clone').disabled=el('add').disabled=blocks.length>=60
  try{
   program=labProgram(p.id,blocks)
   const baseline=labRun(program)
   el('apply').disabled=false
   el('event').max=baseline.trace.length
   if(el('fault').value!=='None'){
    inject={step:el('event').valueAsNumber,fault:el('fault').value}
    const target=baseline.trace[inject.step-1]
    if(!target)throw Error('Choose an event from 1 to '+baseline.trace.length)
    if(inject.fault==='Opposite level'&&!['sensor','action'].includes(labKind(target.op)))throw Error('Choose a sensor or action event to change its level.')
   }
   run=inject?labRun(program,inject):baseline
   const last=run.trace.at(-1)
   el('status').className=run.reason?'bad':''
   el('status').textContent=(run.reason?'Stopped at block '+last.block+' · '+run.reason:'Completed')+' · '+run.elapsed+' ms · '+run.count+' counted · Outputs off'
   el('bar').innerHTML=run.trace.map(r=>'<span class="'+labKind(r.op)+'" data-step="'+r.step+'" title="'+r.step+' · '+r.op+' · '+r.duration+' ms" style="flex-grow:'+r.duration+'"></span>').join('')
   el('table').innerHTML='<h3>Event trace</h3><div class="cy_scroll"><table><thead><tr><th>Event</th><th>Block</th><th>Operation</th><th>End ms</th><th>Input</th><th>Result</th><th>Count</th></tr></thead><tbody>'+run.trace.map(r=>'<tr data-step="'+r.step+'">'+[r.step,r.block,r.op,r.end,r.input,r.result,r.count].map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
   el('seek').max=run.trace.length
   for(const k of ['json','csv','sweep','seek'])el(k).disabled=false
   locate(run.reason?last.step:1)
  }catch(e){el('status').className='bad';el('status').textContent=e.message}
 }
 function editBlock(i){
  index=i
  const b=blocks[i],kind=labKind(b.op)
  el('title').textContent='Block '+(i+1)+' · '+b.op
  el('fields').innerHTML=(kind==='action'||kind==='sensor'?'<label>Sensor<select data-k="sensor">'+labSensors.map(s=>'<option '+(b.sensor===s?'selected':'')+'>'+s+'</option>').join('')+'</select></label>'+level('expected','Required',b.expected)+level('observed','Simulated',b.observed):'')+
   (b.op==='Wait for sensor'?field('ms','Response · ms',b.ms)+field('timeout','Timeout · ms',b.timeout):kind==='action'||kind==='timer'?field('ms','Duration · ms',b.ms):b.op==='Repeat'?field('times','Passes',b.times):'')
  el('hint').textContent=kind==='action'?'The simulated output stays off if the input differs.':b.op==='If sensor'?'A mismatch skips to the matching End if.':b.op==='Wait for sensor'?'A missing or late signal stops the cycle.':'Use matching boundaries for repeats and conditions.'
  el('fields').querySelectorAll('[data-k]').forEach(f=>f.oninput=()=>{
   b[f.dataset.k]=f.tagName==='INPUT'?f.valueAsNumber:f.dataset.k==='sensor'?f.value:!!f.selectedIndex
   refresh()
  })
  refresh()
 }
 el('list').onclick=e=>{const b=e.target.closest('button');if(b)editBlock(+b.dataset.index)}
 function replace(next){
  if(!confirm('Replace the cycle draft? The original Sequence will remain unchanged.'))return
  blocks=next;el('fault').value='None';editBlock(0)
 }
 el('recipe').onclick=()=>replace(labRecipe(p.id))
 el('import').onclick=()=>safe(()=>replace(cleanLab(p.id,labFromSequence(p))))
 for(const [k,n] of [['up',-1],['down',1]])el(k).onclick=()=>{blocks.splice(index+n,0,blocks.splice(index,1)[0]);editBlock(index+n)}
 el('delete').onclick=()=>{blocks.splice(index,1);editBlock(Math.min(index,blocks.length-1))}
 for(const k of ['clone','add'])el(k).onclick=()=>{blocks.splice(index+1,0,k==='clone'?{...blocks[index]}:labBlock(el('op').value));editBlock(index+1)}
 el('event').oninput=el('fault').onchange=refresh
 el('seek').oninput=()=>locate(+el('seek').value)
 el('prev').onclick=()=>locate(+el('seek').value-1)
 el('next').onclick=()=>locate(+el('seek').value+1)
 el('table').onclick=el('bar').onclick=e=>{const node=e.target.closest('[data-step]');if(node)locate(+node.dataset.step)}
 el('sweep').onclick=()=>{
  sweep=labAudit(program)
  if(!sweep.total){el('audit').textContent='No completed actions or waits to test in the baseline.';return}
  el('audit').innerHTML='<p class="note">Baseline · '+sweep.stopped+' of '+sweep.total+' injected faults stopped as modeled. Reachable actions and waits only. No hardware checks.</p><div class="cy_scroll"><table><tr><th>Event</th><th>Operation</th><th>Fault</th><th>Stop cause</th></tr>'+sweep.checks.map(r=>'<tr><td>'+r.step+'</td><td>'+r.op+'</td><td>'+r.fault+'</td><td>'+r.reason+'</td></tr>').join('')+'</table></div>'
 }
 el('apply').onclick=()=>safe(()=>{job=validate({...p,cycleLab:blocks});markDirty();toast('Cycle applied. Save the project.')})
 el('json').onclick=()=>download('Cycle-study.json',JSON.stringify({format:'Omega virtual cycle',version:1,machine:p.id,blocks,inject,run,sweep},null,2),'application/json')
 el('csv').onclick=()=>download('Cycle-trace.csv',['Event,Block,Operation,Start ms,End ms,Duration ms,Input,Virtual output,Count,Result',...run.trace.map(r=>Object.values(r).join(','))].join('\r\n'),'text/csv')
 editBlock(0)
}
