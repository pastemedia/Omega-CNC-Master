// All levels describe the conditioned, logic-side connector. No GPIO access.
const pbrScope='Offline review only. Use isolated interfaces between field devices and the controller. Never connect 24 V to GPIO. Recorded levels cannot verify protection, real timing or safety functions.'
const pbrProfiles={[unoTarget]:0,'Mega 2560':1,STM32:2,ESP32:3}
const pbrInterfaces=['Unspecified','Isolated 3.3 V','Isolated 5 V','Direct 24 V']
function pbrExample(){
 const logic=feedDemo()
 logic.rungs.find(r=>r.out==='C0').reset=''
 logic.rungs.find(r=>r.out==='Q1').branches=[['C0']]
 logic.widgets=logic.widgets.filter(w=>!['I4','I5'].includes(w.tag))
 return logic
}
function pbrContext(p,source){
 const d=design(p),used=new Map(d.pins.map((pin,i)=>[pin,d.keys[i]]))
 const reserve=(pins,reason)=>{for(const pin of pins)if(pin&&!used.has(pin))used.set(pin,reason)}
 reserve(p.boardStudio?.reserved||[],'Board reservation')
 reserve((p.boardStudio?.locks||[]).map(r=>r.pin),'Board lock')
 reserve(rbPins(p),'Relay output')
 if(p.boardStudio?.integrated)for(const port of ibPorts(p,p.boardStudio.integrated))reserve(port.pins,'Integrated port')
 reserve(p.ioStudy?.board===p.board?p.ioStudy.pins:[],'Sequence I/O')
 reserve(({[unoTarget]:['D11','D12'],'Nano Classic · ATmega328P':['D11','D12'],'Mega 2560':['D50','D51','D52','D53']})[p.board]||[],'Programming bus')
 const demo=source==='Example',logic=demo?pbrExample():{rungs:p.rungs,widgets:p.widgets}
 checkPLC(logic)
 const required=fioFromLadder(logic)
 const field=source==='Rack'?p.fieldIO:required
 if(!field||field.source!=='project')throw Error('Apply a project rack in Machine I/O or choose Ladder.')
 const issues=[...d.issues,...fioReview(logic,field).issues]
 for(const row of required.rows)if(!field.rows.some(r=>r.tag===row.tag))issues.push(row.tag+' is missing from the rack.')
 if(p.boardStudio){
  const s=p.boardStudio
  if(s.board!==p.board||s.axes!==p.axes)issues.push('Board studio settings are outdated.')
  if(s.logic!=null&&s.logic!==d.volts)issues.push('Board logic rail differs from the controller profile.')
  if(s.high!=null&&s.threshold!=null&&(s.high>d.volts||s.high<=s.threshold))issues.push('Review board logic high margin.')
  for(const pin of s.reserved)if(d.pins.includes(pin))issues.push(pin+' is reserved and assigned to motion.')
  for(const lock of s.locks)if(d.map[lock.signal]!==lock.pin)issues.push('Check locked pin for '+lock.signal+'.')
  if(s.integrated)issues.push(...ibReview(p,s.integrated).errors)
 }
 if(!demo&&field.rows.some(r=>r.ma===0&&!fioAnalog(r)))issues.push('Review zero current on digital field devices.')
 const target=pbrProfiles[p.board]
 if(!demo&&p.plcTarget!==undefined&&p.plcTarget!==target)issues.push('PLC module target differs from the machine board.')
 const key=platformHash([p.id,p.machineModel,p.revision,p.board,p.axes,p.controller,p.firmware,p.boardStudio,d.pins,[...used],source,field,logic.rungs,logic.widgets,p.plcTarget])
 return {d,used,field,logic,issues,key,target}
}
function pbrClean(v){
 if(!v||typeof v.board!=="string"||!Object.hasOwn(platforms,v.board)||!['Ladder','Rack','Example'].includes(v.source)||typeof v.key!=='string'||!/^[a-f0-9]{8}$/.test(v.key)||
  !Array.isArray(v.rows)||!v.rows.length||v.rows.length>24)throw Error('Invalid controller I/O plan.')
 const rows=v.rows.map(r=>{
  if(!r||!['',...platforms[v.board][2]].includes(r.pin)||!Number.isInteger(r.adapter)||!pbrInterfaces[r.adapter]||typeof r.low!=='boolean'||
    ![r.idle,r.active].every(x=>x===null||Number.isFinite(x)&&x>=0&&x<=100))throw Error('Check the pin, interface and readings from 0 to 100 V.')
  return {pin:r.pin,adapter:r.adapter,low:r.low,idle:r.idle,active:r.active}
 })
 return {board:v.board,key:v.key,source:v.source,rows}
}
function pbrDefault(p,source){
 const {d,key,field,used}=pbrContext(p,source)
 const free=d.pool.filter(pin=>!used.has(pin))
 const rows=field.rows.map(r=>({pin:'',adapter:d.volts===5?2:1,low:false,idle:null,active:null}))
 // Allocate outputs first, preserving input-only pins for sensors.
 for(const input of [false,true])field.rows.forEach((r,i)=>{
  if(fioInput(r)!==input||fioAnalog(r))return
  const j=free.findIndex(pin=>input||!mbInputOnly(p.board,pin))
  if(j>=0)rows[i].pin=free.splice(j,1)[0]
 })
 return {board:p.board,key,source,rows}
}
function pbrReview(p,raw){
 const v=pbrClean(raw),ctx=pbrContext(p,v.source)
 const {d,field,used,issues}=ctx
 if(v.board!==p.board||ctx.key!==v.key||field.rows.length!==v.rows.length)throw Error('Machine, ladder or rack changed. Load a new schedule and repeat the checks.')
 let pending=0
 const results=v.rows.map((r,i)=>{
  const device=field.rows[i],problems=[]
  if(fioAnalog(device))problems.push('Analog module needs a separate converter study')
  if(!r.pin)problems.push('Select a free pin')
  else{
   if(used.has(r.pin))problems.push('Reserved by '+used.get(r.pin))
   if(v.rows.some((o,j)=>j!==i&&o.pin===r.pin))problems.push('Duplicate pin')
   if(!fioInput(device)&&mbInputOnly(p.board,r.pin))problems.push('Input-only pin')
  }
  if(r.adapter!==(d.volts===5?2:1))problems.push('Require isolated '+d.volts+' V logic')
  const missing=r.idle===null||r.active===null
  if(missing)pending++
  for(const [name,high] of [['idle',r.low],['active',!r.low]]){
   const x=r[name]
   if(x===null)continue
   if(x>d.volts)problems.push(name+' overvoltage')
   else if(high?x+1e-9<d.volts*.9:x>d.volts*.1+1e-9)problems.push(name+' expected '+(high?'high':'low'))
  }
  if(problems.length)issues.push(device.tag+' · '+problems.join(', '))
  return problems.join(' · ')||(missing?'Awaiting readings':'Within band')
 })
 const id=platformHash([v.key,v.rows.map(r=>[r.pin,r.adapter,r.low])])
 return {...ctx,v,results,pending,id}
}
const pbrHead='schedule,terminal,tag,pin,idle_V,active_V'
function pbrCSV(b){
 return [pbrHead,...b.v.rows.map((r,i)=>[b.id,fioTerminal(b.field.rows[i]),b.field.rows[i].tag,r.pin,r.idle,r.active].join(','))].join('\r\n')
}
function pbrImport(p,v,text){
 const b=pbrReview(p,v),lines=text.trim().split(/\r?\n/)
 if(lines.shift()!==pbrHead||lines.length!==b.v.rows.length)throw Error('Use the complete readings template.')
 const num=x=>{
  if(x==='')return null
  if(!/^\d+(?:\.\d+)?(?:e-\d+)?$/.test(x))throw Error('Use nonnegative decimal volts.')
  return Number(x)
 }
 const expected=pbrCSV(b).split('\r\n')
 lines.forEach((line,i)=>{
  const a=line.split(',')
  if(a.length!==6||a.slice(0,4).join(',')!==expected[i+1].split(',').slice(0,4).join(','))throw Error('Wrong schedule or row order on line '+(i+2)+'.')
  b.v.rows[i].idle=num(a[4]);b.v.rows[i].active=num(a[5])
 })
 return pbrClean(b.v)
}
function pbrHeader(b){
 if(b.issues.length)throw Error('Resolve mapping and reading conflicts before generating configuration.')
 const lines=['/* Offline logic adapter. No GPIO access or device addresses. */','#ifndef OMEGA_PIN_PLAN_H','#define OMEGA_PIN_PLAN_H','#include <stdint.h>','#define OMEGA_CHANNELS '+b.v.rows.length]
 const inputs=[],outputs=[]
 b.v.rows.forEach((r,i)=>{
  const device=b.field.rows[i],bit=+device.tag[1],neg=r.low?1:0
  lines.push('#define OMEGA_PIN_'+i+' "'+r.pin+'" /* '+device.tag+' */')
  if(fioInput(device))inputs.push('  bank |= ((levels['+i+'] & 1u) ^ '+neg+'u) << '+bit+';')
  else outputs.push('  levels['+i+'] = ((bank >> '+bit+') & 1u) ^ '+neg+'u;')
 })
 return [...lines,'static inline uint8_t omega_inputs(const uint8_t *levels) {','  (void)levels;','  uint8_t bank = 0;',...inputs,'  return bank;','}',
  'static inline void omega_outputs(uint8_t bank, uint8_t *levels) {','  (void)levels; (void)bank;',...outputs,'}','#endif',''].join('\n')
}
function pbrTest(b){
 const lines=[]
 let mask=0
 b.v.rows.forEach((r,i)=>{
  const row=b.field.rows[i],bit=+row.tag[1],low=+r.low
  if(fioInput(row)){
   mask|=1<<bit
   lines.push('    levels['+i+'] = ((n >> '+bit+') & 1u) ^ '+low+'u;')
  }
 })
 lines.push('    if (omega_inputs(levels) != (n & '+mask+'u)) return 1;',
  '    omega_outputs((uint8_t)n, levels);')
 b.v.rows.forEach((r,i)=>{
  const row=b.field.rows[i]
  if(!fioInput(row))lines.push('    if (levels['+i+'] != (((n >> '+row.tag[1]+') & 1u) ^ '+Number(r.low)+'u)) return 2;')
 })
 return ['/* Host only. Check all 256 virtual byte patterns. */','#include "pin_plan.h"','int main(void) {',
  '  uint8_t levels[OMEGA_CHANNELS] = {0};','  for (unsigned n = 0; n < 256; ++n) {',...lines,
  '    if (omega_inputs(levels) != (n & '+mask+'u)) return 3;','  }','  return 0;','}',''].join('\n')
}
function pbrFiles(p,v){
 const b=pbrReview(p,v),files={
  'Schedule.json':JSON.stringify({format:'Omega pin schedule 1',plan:b.v},null,2),
  'Readings.csv':pbrCSV(b),
  'Channels.csv':csvTable([['Index','Terminal','Device','Module','mA','Tag','Label','Pin','Interface','Active','Result'],...b.field.rows.map((r,i)=>{
   const m=b.v.rows[i]
   return [i,fioTerminal(r),r.device,r.module,r.ma,r.tag,r.label,m.pin,pbrInterfaces[m.adapter],m.low?'Low':'High',b.results[i]]
  })]),
  'Review.txt':[pbrScope,b.v.source+' · '+b.d.name+' · '+b.id,b.pending+' incomplete reading pairs',
   'Logic-side screening only. Low at most 10% of nominal. High 90–100% of nominal. Confirm device-specific thresholds separately.',
   b.v.source==='Example'?'Example only. All example readings are simulated.':'Project schedule. Independently confirm recorded values.',
   'Readings are user supplied. The schedule ID checks for changed settings and does not authenticate measurements.',
   'When included, run the host check using cc -std=c99 check.c -o check and then ./check. Exit zero means all 256 logic patterns matched.',
   'Use zero-based channel indices in levels[]. Call omega_inputs before the PLC scan and omega_outputs afterward. The header only transforms memory buffers.',
   b.issues.length?'Source withheld due to conflicts.':b.target===undefined?'Header and virtual Structured Text only.':'Virtual C99 module · '+ipbTargets[b.target][0],
   ...b.issues].join('\n')}
 if(!b.issues.length){
  files['pin_plan.h']=pbrHeader(b)
  files['check.c']=pbrTest(b)
  files['Virtual.st']=plcST(b.logic)
  if(b.target!==undefined)files['controller.c']=ipbSource(b.logic,b.target)
 }
 return files
}
function pbrView(){
 return `<section class="panel" id="pbHome">
 <div class="spread"><h2>Controller I/O</h2><div class="row"><button id="pbPLC">PLC studio</button><button id="pbRack">Machine I/O</button><button id="pbBoard">Board studio</button></div></div>
 <p>${pbrScope}</p>
 <div class="spread"><div class="row"><select id="pbSource" aria-label="Channel source"><option value="Example">Six-channel example</option><option value="Ladder">Project ladder</option><option value="Rack">Applied field rack</option></select>
 <button id="pbLoad">New schedule</button><button id="pbImport">Import schedule</button></div>
 <div class="row"><button id="pbApply">Apply schedule</button><button class="primary" id="pbZip">Export review ZIP</button></div></div>
 <p id="pbError" role="alert"></p>
 <div id="pbInfo"></div>
 <div id="pbStatus" role="status"></div>
 <div id="pbMap"></div>
 <div class="spread"><h3>Commissioning readings</h3><div class="row"><button id="pbTemplate">Download readings CSV</button><button id="pbRead">Import readings</button><button id="pbClear">Clear readings</button></div></div>
 <p>Enter previously recorded logic-side volts. Blank cells are pending. Low is 0–10% and high is 90–100% of nominal for this screening model. Verify actual device thresholds separately.</p>
 <div id="pbRows"></div>
 <div id="pbIssues"></div>
 <p>Changing a channel assignment clears its readings. A new schedule resets all channels. Apply and save to retain the study. The ZIP includes a memory-only adapter when no conflicts remain. Pending readings are listed in the report.</p>
 </section>`
}
function startPinBridge(){
 const el=k=>$('#pb'+k)
 let plan,report
 function fail(e){
  report=null
  el('Error').textContent=e.message
  for(const k of ['Apply','Zip','Template','Read','Clear'])el(k).disabled=true
  for(const k of ['Status','Map','Info','Rows','Issues'])el(k).textContent=''
 }
 function update(){
  try{
   const b=pbrReview(job,plan)
   report=b
   const {d,used,field}=b
   el('Error').textContent=''
   for(const k of ['Apply','Zip','Template','Read','Clear'])el(k).disabled=false
   el('Info').textContent=[d.name,d.volts+' V logic',(plan.source==='Example'?'Simulated example':plan.source)+' · '+plan.rows.length+' channels',field.rows.reduce((n,r)=>n+r.ma,0)+' / '+field.capacity+' mA field load','Schedule '+b.id].join('   /   ')
   el('Status').textContent=[b.issues.length?'Source withheld · '+b.issues.length+' findings':'No mapping conflicts',b.pending+' reading pairs pending',b.target===undefined?'Header and ST profile':'C99 · '+ipbTargets[b.target][0]].join('   /   ')
   el('Status').classList.toggle('warn',b.issues.length>0)
   el('Map').innerHTML=d.pool.map(pin=>{
    const tags=field.rows.flatMap((r,i)=>plan.rows[i].pin===pin?[r.tag]:[])
    const label=used.get(pin)||tags.join(' + ')||(mbInputOnly(job.board,pin)?'Input only':'Free')
    return '<div class="'+(tags.length>1||tags.length&&used.has(pin)?'badPin':used.has(pin)?'reserved':tags.length?'assigned':'')+'"><b>'+pin+'</b><small>'+esc(label)+'</small></div>'
   }).join('')
   el('Issues').innerHTML=b.issues.map(msg=>'<p>'+esc(msg)+'</p>').join('')
   b.results.forEach((msg,i)=>{
    el('Result'+i).textContent=msg
    el('Result'+i).className=msg==='Within band'?'goodPin':msg==='Awaiting readings'?'':'badPin'
   })
  }catch(e){fail(e)}
 }
 function load(raw){
  const next=pbrClean(raw),b=pbrReview(job,next)
  plan=next
  el('Source').value=plan.source
  function options(values,current){
   return values.map(([v,name])=>'<option value="'+v+'" '+(current===v?'selected':'')+'>'+esc(name)+'</option>').join('')
  }
  el('Rows').innerHTML=b.field.rows.map((device,i)=>{
   const r=plan.rows[i],tag=device.tag
   const pins=[['','Unassigned'],...b.d.pool.map(pin=>[pin,pin+(b.used.has(pin)?' · '+b.used.get(pin):mbInputOnly(job.board,pin)?' · IN':'')])]
   const reading=k=>'<label>'+k+' V<input type="number" min="0" max="100" step="any" data-pb="'+i+'-'+k+'" value="'+(r[k]??'')+'"></label>'
   return `<div class="pbRow"><div><b>${tag} · ${fioTerminal(device)}</b> ${esc(device.label)}<small>${esc(device.device)} · ${device.ma} mA</small></div>
    <label>Board pin<select data-pb="${i}-pin">${options(pins,r.pin)}</select></label>
    <label>Interface<select data-pb="${i}-adapter">${options(pbrInterfaces.map((x,j)=>[j,x]),r.adapter)}</select></label>
    <label>Active<select data-pb="${i}-low">${options([[0,'High'],[1,'Low']],+r.low)}</select></label>
    ${reading('idle')}${reading('active')}<span id="pbResult${i}"></span></div>`
  }).join('')
  for(const node of el('Rows').querySelectorAll('[data-pb]')){
   const [i,k]=node.dataset.pb.split('-'),r=plan.rows[i]
   node.oninput=()=>{
    if(k==='idle'||k==='active'){
     r[k]=node.value===''?null:node.valueAsNumber
     if(!node.validity.valid){
      r[k]=null
      node.value=''
      toast('Reading cleared. Use 0 to 100 volts.')
     }
    }else{
     r[k]=k==='pin'?node.value:k==='low'?node.value==='1':+node.value
     r.idle=r.active=null
     for(const key of ['idle','active'])el('Rows').querySelector('[data-pb="'+i+'-'+key+'"]').value=''
    }
    update()
   }
  }
  update()
 }
 el('Load').onclick=()=>{
  try{load(pbrDefault(job,el('Source').value))}catch(e){el('Error').textContent=e.message+' Existing schedule unchanged.'}
 }
 el('Import').onclick=()=>pick('.json',s=>{
  const data=JSON.parse(s)
  if(data?.format!=='Omega pin schedule 1')throw Error('Choose Schedule.json from a controller I/O archive.')
  load(data.plan)
 })
 el('Template').onclick=()=>download('Readings.csv',pbrCSV(report),'text/csv')
 el('Read').onclick=()=>pick('.csv',s=>load(pbrImport(job,plan,s)))
 el('Clear').onclick=()=>{if(confirm('Clear all readings in this draft?'))load({...plan,rows:plan.rows.map(r=>({...r,idle:null,active:null}))})}
 el('Apply').onclick=()=>safe(()=>{
  job=validate({...job,pinBridge:plan});markDirty();toast('Schedule applied. Save the project to keep it.')
 })
 el('Zip').onclick=()=>safe(()=>download('Controller-IO.zip',engineeringZip(pbrFiles(job,plan)),'application/zip'))
 for(const [k,n] of [['PLC',59],['Rack',51],['Board',32]])el(k).onclick=()=>{tab=n;guidedMode=false;editor()}
 el('Source').value=job.pinBridge?.source||(job.fieldIO?.source==='project'?'Rack':job.rungs.length?'Ladder':'Example')
 try{load(job.pinBridge||pbrDefault(job,el('Source').value))}catch(e){fail(e)}
}
