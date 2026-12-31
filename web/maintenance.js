// The project journal is replayed on import so totals and reminders cannot go stale.
const mtFaults=[
 ['Position drift','Does the calibration record show excessive reversal gaps?','Review mechanical play and the coupling inspection with a technician.','Compare the instrument reference, distance spread and controller scale with the last accepted record.'],
 ['Limit or homing fault','Did the input fail to return to its idle level?','Keep motion inhibited. Review the switch, harness and contact model with a qualified technician.','Compare home offsets, switch polarity and channel assignments in Commissioning.'],
 ['Drive alarm','Is a drive alarm code available?','Match the exact drive model and code to the vendor service manual. Attach the findings.','Preserve the controller log and obtain the drive diagnostic record before further review.'],
 ['Material misfeed','Does the fault recur at the same station?','Review that station’s sensor history and roller wear records.','Compare stock size, thickness and registration with the last successful job.'],
 ['Guard or emergency stop','Has the fault already been reviewed by qualified safety personnel?','Record independent verification and any outstanding actions. Do not infer authorization from this log.','Keep equipment out of service and escalate for independent safety inspection. Never bypass a protective circuit.'],
 ['Motor temperature','Is the measured temperature above the specified maximum?','Refer cooling, loading and binding checks to a technician.','Confirm gauge accuracy, location and the rated temperature.'],
 ['Driver current','Does current exceed the specified maximum?','Compare the current specification, measurement method and drive settings with a technician.','Check the meter range and whether the values use RMS or peak current.'],
 ['Sensor transition','Did the signal fail to release?','Review sensor return, obstruction and alignment with a technician.','Review sensor wiring, assignment and polarity with a technician.']
]
const mtActions=['Meter','Schedule','Service','New part','Receive','Replace','Fault','Resolve','Calibration','Retire']
function mtDay(date){
 if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Use a valid calendar date')
 return Date.parse(date)/86400000
}
function mtJournal(raw){
 if(!Array.isArray(raw)||raw.length>500)throw Error('Use up to 500 maintenance entries per project')
 const text=(s,n=80)=>{
  if(typeof s!=='string'||!s.trim()||s.length>n)throw Error('Enter a name, technician and required findings within the field limits')
  return s.trim()
 }
 function number(n,min=0,max=1e7,integer=false){
  if(!Number.isFinite(n)||n<min||n>max||integer&&!Number.isInteger(n))throw Error('Check quantities, readings and intervals')
  return n
 }
 let hours=null,lastDate=''
 const tasks=new Map(),parts=new Map(),faults=new Map(),points=[]
 const entries=raw.map((v,i)=>{
  if(!v||!mtActions.includes(v.kind))throw Error('Invalid maintenance event')
  const {date,kind}=v
  mtDay(date)
  const e={kind,date,by:text(v.by),note:v.note===''?'':text(v.note,600)}
  if(['Meter','Schedule','Service','Retire'].includes(kind)){
   if(date<lastDate)throw Error('Meter and schedule events must be in date order')
   lastDate=date
   if(kind==='Meter'||kind!=='Retire'&&v.hours!==null){
    e.hours=number(v.hours)
    if(hours!==null&&e.hours<hours)throw Error('Cumulative operating hours cannot decrease')
    hours=e.hours
   }else e.hours=null
  }
  if(['Schedule','Service','Retire','New part','Receive','Replace'].includes(kind))e.name=text(v.name)
  if(kind==='Schedule'){
   e.days=number(v.days,0,36500,true);e.interval=number(v.interval)
   if(e.interval>0&&e.interval<.001)throw Error('Use an interval of at least 0.001 h')
   if(!e.days&&!e.interval)throw Error('Set a calendar or meter interval')
   if(tasks.has(e.name))throw Error('This schedule already exists')
   if(e.interval&&e.hours===null)throw Error('Enter the meter reading at the start of the interval')
   tasks.set(e.name,{...e})
  }
  if(kind==='Service'||kind==='Retire'){
   const t=tasks.get(e.name)
   if(!t)throw Error('Select an active schedule')
   if(!e.note)throw Error('Record the completed work or reason for retirement')
   if(kind==='Retire')tasks.delete(e.name)
   else{
    if(t.interval&&e.hours===null)throw Error('Record the meter reading at service')
    t.date=date;t.hours=e.hours
   }
  }
  if(kind==='New part'){
   if(parts.has(e.name))throw Error('This part already exists')
   e.qty=number(v.qty,0,1e6,true);e.min=number(v.min,0,1e6,true)
   parts.set(e.name,{name:e.name,qty:e.qty,min:e.min,date})
  }
  if(kind==='Receive'||kind==='Replace'){
   const part=parts.get(e.name)
   if(!part||date<part.date)throw Error('Select an existing part and check its last transaction date')
   e.qty=number(v.qty,1,1e6,true)
   if(kind==='Replace'&&!e.note)throw Error('Record the replaced component and location')
   if(kind==='Replace'&&e.qty>part.qty)throw Error('Insufficient stock for this replacement')
   part.qty+=kind==='Replace'?-e.qty:e.qty;part.date=date
  }
  if(kind==='Fault'){
   e.symptom=number(v.symptom,0,mtFaults.length-1,true)
   if(!['Yes','No','Unknown'].includes(v.answer)||!e.note)throw Error('Record the fault evidence')
   e.answer=v.answer
   faults.set(i+1,{...e,id:i+1})
  }
  if(kind==='Resolve'){
   e.id=number(v.id,1,500,true)
   const fault=faults.get(e.id)
   if(!fault||date<fault.date||!e.note)throw Error('Choose an open fault, check the date and record verification')
   faults.delete(e.id)
  }
  if(kind==='Calibration'){
   e.asset=text(v.asset,100)
   if(!Array.isArray(v.samples)||!v.samples.length||v.samples.length>3)throw Error('No linear measurements to capture')
   e.samples=v.samples.map(r=>{
    if(!['X','Y','Z'].includes(r.axis)||points.some(t=>t.asset===e.asset&&t.date===date&&t.axis===r.axis))throw Error('Duplicate or invalid axis for this machine and date')
    const sample={axis:r.axis,target:number(r.target,.001),error:number(r.error,-1e7),spread:number(r.spread),tol:number(r.tol,.001),peak:number(r.peak)}
    points.push({...sample,asset:e.asset,date})
    return sample
   })
  }
  return e
 })
 return {entries,hours,lastDate,tasks:[...tasks.values()],parts:[...parts.values()],faults:[...faults.values()],points}
}
function mtCapture(p){
 if(!p.acceptance)throw Error('Apply a Commissioning record first')
 const r=acReview(p,p.acceptance),v=r.record
 if(r.stale||!v.date||!v.inspector.trim()||!v.asset.trim())throw Error('Use a current inspection with machine ID, date and inspector')
 const samples=[]
 r.runs.forEach(({axis,distance},i)=>{
  if(!distance)return
  const row=v.rows[i],target=acNumber(row.target)
  samples.push({axis,target,error:distance.error,spread:distance.spread,tol:acNumber(row.tol),peak:Math.max(...acList(row.trials).map(n=>Math.abs(n-target)))})
 })
 return {kind:'Calibration',asset:v.asset,date:v.date,by:v.inspector,note:r.status,samples}
}
function mtReport(p,today=localDay()){
 const book=mtJournal(p.maintenanceBook||[]),now=mtDay(today)
 const schedules=book.tasks.map(t=>{
  const due=t.days?mtDay(t.date)+t.days:null,at=t.interval?t.hours+t.interval:null
  const days=due===null?null:due-now,hours=at===null?null:at-book.hours
  if(due!==null&&due>mtDay('9999-12-31'))throw Error('Due date exceeds year 9999')
  const state=days!==null&&days<=0||hours!==null&&hours<=1e-8?'Due':
   days!==null&&days<=7||hours!==null&&hours<=t.interval*.1+1e-8?'Soon':'Planned'
  return {name:t.name,baseline:t.date,state,days,hours,date:due===null?'':new Date(due*86400000).toISOString().slice(0,10),at}
 })
 const low=book.parts.filter(t=>t.qty<=t.min)
 const alerts=schedules.filter(t=>t.state!=='Planned').length+low.length+book.faults.length
 return {...book,schedules,low,alerts,today,notes:p.maintenance,project:p.name,machine:p.id,legacy:cleanLog(p.serviceLog||[])}
}
function mtAdvice(symptom,answer){
 const f=mtFaults[symptom]
 return answer==='Yes'?f[2]:answer==='No'||symptom===4?f[3]:'Collect the missing evidence with a qualified technician. '+f[1]
}
function mtDescription(e){
 const detail=[]
 if(e.name)detail.push(e.name)
 if(e.hours!=null)detail.push(e.hours+' h')
 if(e.days)detail.push(e.days+' days')
 if(e.interval)detail.push('Every '+e.interval+' h')
 if(e.qty!=null)detail.push(e.qty+' units')
 if(e.min!=null)detail.push('Minimum '+e.min)
 if(e.kind==='Fault')detail.push(mtFaults[e.symptom][0],e.answer,mtAdvice(e.symptom,e.answer))
 if(e.kind==='Resolve')detail.push('Fault #'+e.id)
 if(e.asset)detail.push(e.asset,e.samples.map(s=>s.axis+' error '+fmt(s.error)+' mm').join(' · '))
 return [...detail,e.note].filter(Boolean).join(' · ')
}
function mtDue(t){
 return [t.date, t.at===null?'':fmt(t.at)+' h'].filter(Boolean).join(' or ')
}
function mtRemaining(t){
 const due=(n,unit)=>n==null?'':Math.abs(n)<1e-8?'Due now':fmt(Math.abs(n))+' '+unit+(n<0?' overdue':' left')
 return [due(t.days,'days'),due(t.hours,'h')].filter(Boolean).join(' · ')
}
function mtFiles(p){
 const r=mtReport(p)
 const rows=[['Task','Status','Next service','Remaining'],...r.schedules.map(t=>[t.name,t.state,mtDue(t),mtRemaining(t)]),
  ['Part','Available','Minimum','Status'],...r.parts.map(t=>[t.name,t.qty,t.min,t.qty<=t.min?'Reorder':'Stocked']),
  ['Open fault','Date','Technician','Evidence'],...r.faults.map(t=>['#'+t.id,t.date,t.by,mtDescription(t)]),
  ['Machine / axis','Date','Target mm','Mean error / peak absolute error / spread / tolerance in mm'],
  ...r.points.map(t=>[t.asset+' / '+t.axis,t.date,t.target,[t.error,t.peak,t.spread,t.tol].map(fmt).join(' / ')]),
  ['Entry','Date','Technician','Details'],...r.entries.map((e,i)=>['#'+(i+1)+' '+e.kind,e.date,e.by,mtDescription(e)]),
  ...(r.notes?[['Equipment notes','','',r.notes]]:[]),...r.legacy.map(e=>[e.type,e.date,e.by,e.notes+(e.due?' · Log due '+e.due:'')])]
 const summary=[r.machine,r.project,r.today,(r.hours??'Unknown')+' h · '+r.alerts+' reminders']
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;\x3b style-src &apos;unsafe-inline&apos;"><title>Machine service</title><style>body{font:14px/1.5 Arial;color:#19354b;max-width:1050px;margin:auto}table{border-collapse:collapse;table-layout:fixed;width:100%}td{overflow-wrap:anywhere;vertical-align:top;padding:7px;border-bottom:1px solid #cad9de}td:last-child{width:45%}tr{break-inside:avoid}tr.head{background:#e1f3ef;font-weight:bold}</style><h1>Machine service</h1><p>'+summary.map(esc).join(' · ')+'</p><p>Project records only. Verify service requirements and safety independently.</p><table>'+
 rows.map(row=>'<tr class="'+(['Task','Part','Open fault','Machine / axis','Entry'].includes(row[0])?'head':'')+'">'+row.map(s=>'<td>'+esc(s)+'</td>').join('')+'</tr>').join('')+'</table></html>'
 return {'Service.html':html,'Service.csv':csvTable([summary,...rows]),'Service.json':JSON.stringify(r,null,2)}
}
function mtView(){
 return `<div class="spread"><h2>Maintenance &amp; machine health</h2><div class="row"><button id="mtLegacy">Service records</button><button id="mtUndo">Undo last entry</button><button id="mtZip" class="primary">Service ZIP</button></div></div>
 <div id="mtStats"></div><div id="mtTabs" class="row"></div>
 <div class="mtGrid"><div class="panel" id="mtForm"></div><div class="panel" id="mtList"></div></div>
 <p>Records belong to this project. Save the project after adding entries. Use manufacturer intervals and actual meter readings. Reminders update when you open the project or record work. No live monitoring or safety approval.</p>`
}
function mtTrend(points){
 if(!points.length)return '<p>No captured inspections yet.</p>'
 const sorted=points.slice().sort((a,b)=>a.date.localeCompare(b.date))
 const peak=Math.max(...sorted.map(t=>Math.max(t.peak,t.tol))),x=i=>sorted.length===1?210:42+i*340/(sorted.length-1),y=v=>146-117*v/peak
 const series=(key,color)=>'<polyline fill="none" stroke="'+color+'" stroke-width="2" points="'+sorted.map((t,i)=>x(i)+','+y(t[key])).join(' ')+'"/>'
 return `<svg viewBox="0 0 420 181" role="img" aria-label="Peak absolute error by inspection, in millimetres">
 <path d="M42 20V146H385" stroke="#a5b8c4" fill="none"/><g fill="#456075" font-size="12"><text x="8" y="15">${fmt(peak)} mm</text><text x="20" y="150">0</text><text x="41" y="170">${sorted[0].date}</text><text x="382" y="170" text-anchor="end">${sorted.at(-1).date}</text></g>
 ${series('tol','#cc8338')}${series('peak','#0a8074')}
 ${sorted.map((t,i)=>'<circle cx="'+x(i)+'" cy="'+y(t.peak)+'" r="4" fill="'+(t.peak>t.tol+1e-9?'#b83a2d':'#0a8074')+'"><title>'+t.date+' · '+fmt(t.peak)+' mm</title></circle>').join('')}</svg>
 <small>Teal · peak absolute error &nbsp; / &nbsp; Amber · tolerance &nbsp; / &nbsp; One point per inspection</small>`+
 sorted.reverse().map(t=>mtCard(t.date,fmt(t.peak)+' mm','Mean error '+fmt(t.error)+' mm · spread '+fmt(t.spread)+' mm · tolerance ±'+t.tol+' mm',t.peak>t.tol+1e-9||t.spread>t.tol+1e-9)).join('')
}
function mtCard(title,value,detail,warn=false){
 return '<div class="mtCard '+(warn?'mtWarn':'')+'"><div class="spread"><strong>'+esc(title)+'</strong><b>'+esc(value)+'</b></div><small>'+esc(detail)+'</small></div>'
}
function startMaintenance(){
 const el=k=>$('#mt'+k)
 let tabIndex=0,technician='',action='Schedule',r
 const sections=['Schedule','Operating hours','Spare parts','Fault guide','Calibration','Journal']
 const captions={Schedule:'Start schedule',Meter:'Log meter',Service:'Record service',Retire:'Retire schedule','New part':'Add spare part',Receive:'Receive stock',Replace:'Record replacement',Fault:'Open fault',Resolve:'Close fault'}
 const actions=[['Schedule','Service','Retire'],['Meter'],['New part','Receive','Replace'],['Fault','Resolve']]
 const input=(name,label,type='text',value='')=>`<label>${label}<input id="mt_${name}" type="${type}" value="${esc(value)}" maxlength="80" ${type==='number'?'min="0" step="any"':''}></label>`
 const select=(name,label,items)=>'<label>'+label+'<select id="mt_'+name+'">'+items.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')+'</select></label>'
 const value=k=>el('_'+k).value.trim()
 const numeric=(k,blank=NaN)=>value(k)===''&&!el('_'+k).validity.badInput?blank:el('_'+k).valueAsNumber
 function commit(e){
  if(e.date>localDay())throw Error('Use a completed event date. Future work belongs in an interval.')
  job=validate({...job,maintenanceBook:[...r.entries,e]})
  markDirty();render();toast('Added to project. Save to retain changes.')
 }
 function submit(){
  const e={kind:action,by:value('by'),date:value('date'),note:value('note')}
  technician=e.by
  if(el('_name'))e.name=value('name')
  if(el('_hours'))e.hours=numeric('hours',null)
  if(action==='Schedule'){e.days=numeric('days',0);e.interval=numeric('interval',0)}
  if(el('_qty'))e.qty=numeric('qty')
  if(action==='New part')e.min=numeric('min')
  if(action==='Fault'){e.symptom=+value('symptom');e.answer=value('answer')}
  if(action==='Resolve')e.id=+value('id')
  commit(e)
 }
 function form(){
  const k=action
  let fields=''
  if(k==='Schedule')fields=input('name','Task')+'<div class="fields">'+input('days','Every · days','number')+input('interval','Every · hours','number')+'</div><p>Enter either interval or both. The first limit reached determines the due date. Use the last service or baseline date below.</p>'
  if(k==='Service'||k==='Retire')fields=select('name','Scheduled task',r.tasks.map(t=>[t.name,t.name]))
  if(['Schedule','Meter','Service'].includes(k))fields+=input('hours','Cumulative operating hours','number')+'<small>Last reading · '+(r.hours??'None')+' h. Required for hour-based schedules.</small>'
  if(k==='New part')fields=input('name','Part number or unique name')+input('qty','Opening stock','number')+input('min','Reorder at or below','number')
  if(k==='Receive'||k==='Replace')fields=select('name','Part',r.parts.map(t=>[t.name,t.name+' · '+t.qty+' in stock']))+input('qty','Quantity','number')
  if(k==='Fault')fields=select('symptom','Symptom',mtFaults.map(([s],i)=>[i,s]))+'<div id="mtQuestion"></div><div id="mtAdvice"></div><p>Keep affected equipment isolated pending qualified review. Do not bypass protection.</p>'
  if(k==='Resolve')fields=select('id','Open fault',r.faults.map(t=>[t.id,'#'+t.id+' · '+mtFaults[t.symptom][0]]))
  const label=k==='Replace'?'Component, location and work':k==='Resolve'?'Resolution and independent verification':k==='Fault'?'Observed symptoms and evidence':'Notes and findings'
  el('Form').innerHTML=select('action','Activity',actions[tabIndex].map(a=>[a,captions[a]]))+fields+
   '<div class="fields">'+input('date','Record date','date',localDay())+input('by','Technician','text',technician)+'</div><label>'+label+'<textarea rows="2" maxlength="600" id="mt_note"></textarea></label><button class="primary" id="mtSave">'+captions[k]+'</button><p id="mtError" role="alert"></p>'
  el('_action').value=k
  el('_action').onchange=()=>{technician=value('by');action=value('action');form()}
  if(k==='Fault'){
   const advice=()=>el('Advice').textContent=mtAdvice(+value('symptom'),value('answer'))
   const question=()=>{
    el('Question').innerHTML=select('answer',mtFaults[+value('symptom')][1],['Unknown','Yes','No'].map(s=>[s,s]))
    el('_answer').onchange=advice;advice()
   }
   el('_symptom').onchange=question;question()
  }
  el('Save').onclick=()=>{try{submit()}catch(e){el('Error').textContent=e.message}}
 }
 function calibration(){
  const groups=[]
  for(const t of r.points){
   let g=groups.find(a=>a.asset===t.asset&&a.axis===t.axis&&a.target===t.target)
   if(!g){g={asset:t.asset,axis:t.axis,target:t.target,points:[]};groups.push(g)}
   g.points.push(t)
  }
  el('Form').innerHTML='<h3>Accuracy history</h3><p>Capture applied Commissioning readings before starting a new inspection. Only axes with calculated distance results are included. One entry per machine, axis and date.</p>'+
   '<button id="mtCapture" class="primary">Capture inspection</button><p>Series group the same machine ID, linear axis and requested distance. Compare like instruments and conditions.</p>'+
   select('series','Measurement series',groups.map((g,i)=>[i,g.asset+' · '+g.axis+' · '+g.target+' mm']))
  el('Capture').onclick=()=>safe(()=>commit(mtCapture(job)))
  const plot=()=>el('List').innerHTML='<h3>Peak absolute error</h3>'+mtTrend(groups[+value('series')]?.points||[])
  el('_series').onchange=plot;plot()
 }
 function render(){
  r=mtReport(job)
  el('Undo').disabled=!r.entries.length
  const due=r.schedules.filter(t=>t.state==='Due').length,soon=r.schedules.filter(t=>t.state==='Soon').length
  el('Stats').innerHTML=[['Operating hours',r.hours??'—'],['Due now',due],['Due soon',soon],['Reorder',r.low.length],['Open faults',r.faults.length]].map(([label,n],i)=>'<div class="'+(i&&n?'mtAlert':'')+'"><b>'+n+'</b>'+label+'</div>').join('')
  const nav=el('Tabs')
  nav.innerHTML=sections.map((s,i)=>'<button class="'+(tabIndex===i?'primary':'')+'">'+s+'</button>').join('')
  Array.from(nav.children).forEach((button,i)=>button.onclick=()=>{tabIndex=i;action=actions[i]?.[0];render()})
  if(tabIndex===4)return calibration()
  if(tabIndex===5){
   el('Form').innerHTML='<h3>Service records</h3><p>Earlier equipment log entries are included in exports. Use Schedule to track recurring work. Log due dates are reference only.</p>'+(r.notes?mtCard('Equipment notes','',r.notes):'')+r.legacy.map(t=>mtCard(t.type,t.date,t.by+' · '+t.notes+(t.due?' · Due '+t.due:''))).join('')
   el('List').innerHTML='<h3>Maintenance journal</h3>'+r.entries.map((t,i)=>mtCard('#'+(i+1)+' · '+t.kind,t.date,t.by+' · '+mtDescription(t))).reverse().join('')
   return
  }
  form()
  const names=['Next service','Meter history','Inventory','Open faults']
  let items
  if(tabIndex===0){
   const priority=['Due','Soon','Planned']
   items=r.schedules.sort((a,b)=>priority.indexOf(a.state)-priority.indexOf(b.state)).map((t,i)=>mtCard(t.name,t.state,'Next · '+mtDue(t)+' · '+mtRemaining(t),t.state!=='Planned')+'<button class="mtComplete" data-task="'+i+'">Record service</button>')
  }
  if(tabIndex===1)items=r.entries.filter(t=>t.hours!=null).reverse().map(t=>mtCard(t.date,t.hours+' h',t.by+' · '+(t.name||t.note||'Meter reading')))
  if(tabIndex===2)items=r.parts.map(t=>mtCard(t.name,t.qty+' units','Minimum '+t.min+(t.qty<=t.min?' · Reorder':' · In stock'),t.qty<=t.min))
  if(tabIndex===3)items=r.faults.map(t=>mtCard('#'+t.id+' · '+mtFaults[t.symptom][0],t.date,t.note+' · '+mtAdvice(t.symptom,t.answer),true))
  el('List').innerHTML='<h3>'+names[tabIndex]+'</h3>'+(items.join('')||'<p>No entries yet.</p>')+(tabIndex===0?'<p>Due soon means within seven days or the final 10% of the hour interval. Hours reflect recorded readings only.</p>':'')
  el('List').querySelectorAll('[data-task]').forEach(btn=>btn.onclick=()=>{
   action='Service';form();el('_name').value=r.schedules[+btn.dataset.task].name;el('_hours').focus()
  })
 }
 el('Undo').onclick=()=>safe(()=>{
  if(!confirm('Undo the last maintenance entry and recalculate stock, schedules and history?'))return
  job=validate({...job,maintenanceBook:r.entries.slice(0,-1)});markDirty();render()
 })
 el('Legacy').onclick=()=>{serviceLog();modal.addEventListener('close',render,{once:true})}
 el('Zip').onclick=()=>safe(()=>download('Service-'+job.id+'.zip',engineeringZip(mtFiles(job)),'application/zip'))
 render()
}
