// Offline condition monitoring. Keep source measurements and recompute trends on load.
const mhKinds=['Motor temperature · °C','Driver current · A','Driver alarm','Sensor transition']
const mhScope='Offline records only. Follow manufacturer limits and isolation procedures. Refer faults to qualified personnel. No automatic control or safety clearance.'
function mhText(s){
 if(typeof s!=='string'||!s.trim()||s.length>80||/[\x00-\x1f]/.test(s))throw Error('Enter the technician, component and evidence reference (1–80 characters).')
 return s.trim()
}
function mhInspect(raw){
 const {kind,date,key}=raw
 mtDay(date)
 if(!Number.isInteger(kind)||!mhKinds[kind]||typeof key!=='string'||!/^[a-f0-9]{8}$/.test(key))throw Error('Invalid diagnostic record.')
 const v={kind,date,key,by:mhText(raw.by),part:mhText(raw.part),ref:mhText(raw.ref)}
 let fault,detail,advice
 if(kind<2){
  const {reading,limit}=raw
  if(![reading,limit].every(Number.isFinite)||reading<(kind?0:-273.15)||reading>1e6||limit<=0||limit>1e6)throw Error('Enter the measured value and a positive manufacturer limit in matching units.')
  Object.assign(v,{reading,limit})
  fault=reading>limit
  detail=reading+' / maximum '+limit
  advice=kind?'Check the motor rating and RMS versus peak current specification.':'Review cooling, ambient conditions, load and binding.'
 }else if(kind===2){
  v.code=mhText(raw.code)
  fault=v.code.toUpperCase()!=='NONE'
  detail=v.code
  advice='Preserve the alarm history and check the exact code in the driver manual.'
 }else{
  const {idle,active,released,expected}=raw
  if(![idle,active,released,expected].every(x=>['Low','High'].includes(x)))throw Error('Select the expected level and all three observed levels.')
  Object.assign(v,{idle,active,released,expected})
  fault=idle===expected||active!==expected||released!==idle
  detail=[idle,active,released].join(' → ')+' · expected active '+expected
  advice=idle===active?'No transition. Review supply and channel assignment.':released!==idle?'Failed to release. Review obstruction and switch return.':'Review sensor polarity and input configuration.'
 }
 return {v,fault,detail,advice:fault?advice:'No exception in this check. Retain the evidence.'}
}
function mhClean(raw){
 if(!Array.isArray(raw?.studies)||!Array.isArray(raw.tests)||raw.studies.length>30||raw.tests.length>200)throw Error('Use up to 30 inspections and 200 diagnostic checks per project.')
 const seen=new Set()
 const studies=raw.studies.map(s=>{
  const v=mpClean(s)
  if(!Object.keys(mpMeta).every(k=>v[k])||v.due<v.date||v.axes.some(a=>!mpAxis(a,{},false).points.length))throw Error('Complete inspection details and valid measurements for all axes.')
  const id=JSON.stringify([v.asset,v.unit,v.report])
  if(seen.has(id))throw Error('That inspection ID is already archived for this machine.')
  seen.add(id)
  return v
 })
 return {studies,tests:raw.tests.map(t=>mhInspect(t).v)}
}
function mhCapture(p){
 if(!p.multiPoint)throw Error('Apply a multi-point inspection first.')
 const r=mpReview(p,p.multiPoint)
 if(r.stale||r.checks.find(c=>c.label==='Traceability')?.status!=='Recorded'||r.axes.some(a=>!a.points.length))throw Error('Check the machine, dates, axis plans and measurement completeness.')
 return mhClean({studies:[...p.healthHistory?.studies||[],r.v],tests:p.healthHistory?.tests||[]})
}
function mhAddTest(p,raw,today=localDay()){
 const check=mhInspect({...raw,key:mpKey(p)}),v=check.v
 if(v.date>today)throw Error('Use an observation date through today.')
 const healthHistory=mhClean({studies:p.healthHistory?.studies||[],tests:[...p.healthHistory?.tests||[],v]})
 const entries=[...p.maintenanceBook||[]]
 if(check.fault)entries.push({kind:'Fault',by:v.by,date:v.date,symptom:[5,6,2,7][v.kind],answer:v.kind===3?(v.released!==v.idle?'Yes':'No'):'Yes',
  note:[v.part,mhKinds[v.kind],check.detail,v.ref,check.advice].join(' · ')})
 return {healthHistory,maintenanceBook:mtJournal(entries).entries}
}
function mhSeries(v,i){
 const a=v.axes[i]
 return JSON.stringify([v.key,v.asset,v.unit,v.instrument,v.axes.length,a.travel,a.scale,a.tol,a.gap,a.spread,a.points.map(row=>row[0])])
}
function mhTrend(rows,limit,today){
 const last=rows.at(-1),first=rows[0]
 const out={value:last.value,delta:rows.length>1?last.value-first.value:null,rate:null,due:'',state:last.value>limit+1e-10?'Exceeded':'Observed'}
 if(rows.length<3||!rows.every((r,i)=>!i||r.date>rows[i-1].date&&r.value>rows[i-1].value+1e-10))return out
 const days=mtDay(last.date)-mtDay(first.date)
 out.rate=out.delta/days
 if(out.state==='Exceeded')return out
 const ahead=Math.ceil((limit-last.value)/out.rate-1e-8)
 out.state='Rising'
 if(ahead>=0&&ahead<=days&&mtDay(last.date)+ahead<=mtDay('9999-12-31')){
  out.due=new Date((mtDay(last.date)+ahead)*86400000).toISOString().slice(0,10)
  if(out.due<=today)out.state='Recheck'
 }
 return out
}
function mhReport(p,today=localDay()){
 const history=mhClean(p.healthHistory||{studies:[],tests:[]}),book=mtReport(p,today),key=mpKey(p)
 const studies=history.studies.slice().sort((a,b)=>a.date.localeCompare(b.date))
 const current=p.multiPoint&&mpReview(p,p.multiPoint)
 const valid=current&&current.v.date<=today&&!current.stale&&current.checks.some(c=>c.label==='Traceability'&&c.status==='Recorded')
 const trends=[]
 if(valid)current.v.axes.forEach((a,i)=>{
  if(!current.axes[i].points.length)return
  const match=mhSeries(current.v,i)
  const points=studies.filter(v=>v.date<=today&&v.date<=current.v.date&&v.report!==current.v.report&&v.axes[i]&&mhSeries(v,i)===match)
  points.push(current.v)
  const data=points.map(v=>({date:v.date,report:v.report,r:mpAxis(v.axes[i],{},false)}))
  for(const [metric,k,limit] of [['Peak error','error',a.tol],['Reversal','reversal',a.gap],['Repeat range','repeat',a.spread]]){
   const rows=data.map(t=>({date:t.date,report:t.report,value:t.r[k]}))
   trends.push({axis:ucAxis[i],metric,limit,rows,...mhTrend(rows,limit,today)})
  }
 })
 const tests=history.tests.map(t=>({...mhInspect(t),stale:t.key!==key||t.date>today}))
 const warnings=trends.filter(t=>t.state!=='Observed').length
 const status=book.faults.length||book.schedules.some(t=>t.state==='Due')||warnings||current&&['Review required','Outdated'].includes(current.status)?'Review':
  book.alerts||!valid||!tests.length||!book.schedules.length||current.status!=='Recorded criteria met'||trends.some(t=>t.rows.length<3)||tests.some(t=>t.stale)?'Pending':'Recorded'
 return {key,today,status,book,studies,tests,trends,warnings,inspection:current?.status||'Missing',scope:mhScope}
}
function mhCount(n,label){
 return n+' '+label+(n===1?'':'s')
}
function mhState(p){
 const r=mhReport(p)
 return [r.status,mhCount(r.book.faults.length,'open fault')+' · '+mhCount(r.warnings,'trend alert')+' · '+r.inspection]
}
const mhColumns=['Axis','Metric · mm','Samples','Latest','Limit','Change','mm/day','Projected limit','Status']
const mhMethod='Change is latest minus first. Three or more strictly rising readings on distinct dates enable a linear estimate using the full span. Projections stop one observed span beyond the latest study. Recheck means the projected date has arrived. Estimates are planning prompts only.'
function mhRows(r){
 return r.trends.map(t=>[t.axis,t.metric,t.rows.length,mpNum(t.value),t.limit,mpNum(t.delta),mpNum(t.rate),t.due||'—',t.state])
}
function mhBanner(r){
 const b=r.book
 return `<div class="mhHead"><b>${esc(r.status)} · ${r.today}</b> &nbsp; ${mhCount(b.faults.length,'open fault')} · ${mhCount(r.warnings,'trend alert')} · ${mhCount(b.schedules.filter(t=>t.state==='Due').length,'due task')} · ${b.low.length} parts at minimum or below<br>Current inspection · ${esc(r.inspection)} · ${r.key}</div>`
}
function mhChart(t){
 const first=mtDay(t.rows[0].date),span=mtDay(t.rows.at(-1).date)-first
 if(!span)return ''
 const peak=Math.max(t.limit,...t.rows.map(x=>x.value),1e-10)
 const x=r=>12+296*(mtDay(r.date)-first)/span,y=n=>72-60*n/peak
 return `<figure style="margin:0"><figcaption>${t.axis} · ${t.metric} (mm) · ${mpNum(t.value)} / ${t.limit}</figcaption>
 <svg role="img" aria-label="${t.axis} ${t.metric} over time" viewBox="0 0 320 100" width="100%">
 <rect width="320" height="100" rx="7" fill="#f1f6f8"/><path d="M12 ${y(t.limit)}h296" stroke="#ab451c" stroke-dasharray="5 4"/>
 <polyline fill="none" stroke="#03766a" stroke-width="2" points="${t.rows.map(r=>x(r)+','+y(r.value)).join(' ')}"/>
 ${t.rows.map(r=>`<circle cx="${x(r)}" cy="${y(r.value)}" r="3.4" fill="#164462"><title>${r.date} · ${mpNum(r.value)} mm</title></circle>`).join('')}
 <g font-size="11" fill="#164462"><text x="12" y="93">${t.rows[0].date}</text><text x="308" y="93" text-anchor="end">${t.rows.at(-1).date}</text></g></svg></figure>`
}
function mhSummary(r){
 const b=r.book
 return `<h3>Calibration drift</h3>
 ${r.trends.length?mpTable(mhColumns,mhRows(r)):'<p>Apply a current, identified multi-point inspection to see trends.</p>'}
 <p>${mhMethod}</p>
 ${r.trends.some(t=>t.rows.length>1)?'<p>Measured trend in green · dashed line marks the limit. Each chart uses its own scale.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(235px,1fr));gap:12px">'+r.trends.map(mhChart).join('')+'</div>':''}
 <h3>Service schedule</h3>
 ${b.schedules.length?mpTable(['Task','State','Next service','Remaining'],b.schedules.map(t=>[t.name,t.state,mtDue(t),mtRemaining(t)])):'No scheduled tasks.'}
 ${b.faults.length?'<h3>Open faults</h3>'+mpTable(['ID','Date','Evidence and guidance'],b.faults.map(f=>[f.id,f.date,mtDescription(f)])):''}
 <h3>Diagnostic history</h3>
 ${r.tests.length?mpTable(['Date','Component','Check','Result','Finding','Evidence'],r.tests.slice().reverse().map(t=>[t.v.date,t.v.part,mhKinds[t.v.kind],t.detail,(t.stale?'Outdated · ':'')+t.advice,t.v.by+' · '+t.v.ref])):'No recorded checks.'}
 <h3>Archived inspections</h3>
 ${r.studies.length?mpTable(['Date','Asset','Unit','Inspection','Gauge','Setup'],r.studies.map(v=>[v.date,v.asset,v.unit,v.report,v.instrument,v.key])):'Archive each applied study before starting the next one.'}`
}
function mhFiles(p){
 const r=mhReport(p)
 const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Machine health</title>
 <style>body{color:#183747;font:14px/1.5 Arial;max-width:1080px;margin:2em auto}table{border-collapse:collapse;width:100%}th,td{padding:6px;text-align:left;overflow-wrap:anywhere;border-bottom:1px solid #b9d2d5}th,.mhHead{background:#e1f3ee;padding:9px}tr{break-inside:avoid}h3{break-after:avoid}@media print{body{font-size:9pt}}</style>
 <h1>Machine health · ${esc(p.name)}</h1><p>${mhScope}</p>${mhBanner(r)}${mhSummary(r)}</html>`
 return {'Health.html':html,'Health.json':JSON.stringify(r,null,2),'Trends.csv':csvTable([mhColumns,...mhRows(r)]),
 'Observations.csv':csvTable([['Axis','Metric','Date','Report','Value mm'],...r.trends.flatMap(t=>t.rows.map(row=>[t.axis,t.metric,row.date,row.report,row.value]))])}
}
function mhStudio(){
 const el=k=>$('#mh'+k)
 const input=(k,label,type='text',value='')=>`<label>${label}<input id="mh${k}" type="${type}" maxlength="80" step="any" value="${value}"></label>`
 const level=(k,label)=>`<label>${label}<select id="mh${k}"><option value="">Choose</option><option>Low</option><option>High</option></select></label>`
 show('Machine health & maintenance',`<style>
 dialog:has(#mhHome){width:min(1200px,96vw);max-height:95vh}
 #mhHome{font-size:14px;color:#19374c;line-height:1.5}
 #mhHome .mhHead{background:#15374e;color:white;border-radius:10px;padding:14px}
 #mhHome table{width:100%;border-collapse:collapse;font-size:13px}
 #mhHome td,#mhHome th{text-align:left;padding:7px;border-bottom:1px solid #d6e2e9;overflow-wrap:anywhere}
 #mhHome th{background:#e3f3f0}
 #mhHome details{margin:10px 0;padding:12px;background:#f0f6f8;border-radius:10px}
 #mhHome summary{font-weight:bold;cursor:pointer}
 #mhHome .mhFields{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:10px;margin:10px 0}
 #mhHome input,#mhHome select{margin:0;min-width:0;width:100%}
 #mhHome button{width:auto;padding:9px 12px}
 #mhHome #mhNotice{position:sticky;top:0;background:white;color:#93411a;font-weight:bold}
 #mhHome #mhReport{overflow:auto}
 </style><div id="mhHome"><div id="mhBanner"></div><p>${mhScope}</p>
 <div class="row"><button id="mhArchive">Archive applied inspection</button><button id="mhExport">Service ZIP</button><button id="mhJournal">Maintenance journal</button></div>
 <div id="mhNotice" role="status"></div>
 <details open><summary>Diagnose a component</summary>
 <div class="mhFields"><label>Check<select id="mhKind">${mhKinds.map((k,i)=>'<option value="'+i+'">'+k+'</option>').join('')}</select></label>
 ${input('Part','Component or channel')}${input('Ref','Evidence reference')}${input('By','Technician')}${input('Date','Observation date','date',localDay())}</div>
 <div class="mhFields" id="mhValues"></div>
 <div class="row"><button id="mhPreview">Review finding</button><button id="mhSave" disabled>Record check</button></div><div id="mhAdvice" role="status"></div>
 </details>
 <details><summary>Schedule preventive service</summary>
 <p>Use the approved service interval. Enter days, operating hours or both. The first limit reached makes the task due.</p>
 <div class="mhFields">${input('Task','Task name')}${input('Owner','Technician')}${input('Start','Last service date','date',localDay())}${input('Days','Every N days','number')}${input('Interval','Every N hours','number')}${input('Hours','Meter at service','number')}</div>
 <button id="mhSchedule">Add schedule</button></details>
 <div id="mhReport"></div>
 <p>Compare the applied study with earlier records for the same setup, asset, unit, gauge, targets and limits. Use a new report ID each time. Record meter updates, repairs and fault verification in the maintenance journal.</p></div>`)
 const val=k=>el(k).value.trim(),num=k=>val(k)===''?null:Number(val(k))
 const note=s=>el('Notice').textContent=s
 function refresh(){
  const r=mhReport(validate(job))
  el('Banner').innerHTML=mhBanner(r)
  el('Report').innerHTML=mhSummary(r)
 }
 const run=fn=>()=>{try{note('');fn()}catch(e){note(e.message)}}
 function commit(change,message){
  const next=validate({...job,...change})
  mhReport(next)
  Object.assign(job,change);markDirty();refresh();note(message+' Save the project to keep changes.')
 }
 function invalidate(){el('Save').disabled=true;el('Advice').textContent=''}
 function fields(){
  const kind=Number(val('Kind'))
  el('Values').innerHTML=kind<2?input('Reading','Observed '+(kind?'A':'°C'),'number')+input('Limit','Manufacturer maximum','number'):
   kind===2?input('Code','Exact alarm code or NONE'):level('Expected','Expected active')+level('Idle','Idle')+level('Active','Active')+level('Released','Released')
  invalidate()
 }
 function check(){
  const kind=Number(val('Kind'))
  return mhInspect({key:mpKey(job),kind,part:val('Part'),by:val('By'),ref:val('Ref'),date:val('Date'),
   ...kind<2?{reading:num('Reading'),limit:num('Limit')}:kind===2?{code:val('Code')}:{expected:val('Expected'),idle:val('Idle'),active:val('Active'),released:val('Released')}})
 }
 el('Home').querySelector('details').oninput=invalidate
 el('Kind').onchange=fields
 el('Preview').onclick=run(()=>{
  const r=check()
  if(r.v.date>localDay())throw Error('Use a date through today.')
  el('Advice').textContent=(r.fault?'Recording opens a fault. ':'')+r.advice
  el('Save').disabled=false
 })
 el('Save').onclick=run(()=>{
  const r=check()
  commit(mhAddTest(job,r.v),r.fault?'Check recorded and fault opened.':'Check recorded.')
  fields();el('Ref').value=''
 })
 el('Archive').onclick=run(()=>commit({healthHistory:mhCapture(job)},'Inspection archived.'))
 el('Schedule').onclick=run(()=>{
  const date=val('Start')
  if(date>localDay())throw Error('Use a baseline date through today.')
  const entry={kind:'Schedule',date,name:val('Task'),by:val('Owner'),note:'',days:num('Days')??0,interval:num('Interval')??0,hours:num('Hours')}
  commit({maintenanceBook:mtJournal([...job.maintenanceBook||[],entry]).entries},'Schedule added.')
 })
 el('Export').onclick=run(()=>download('Machine-health.zip',engineeringZip({...mhFiles(job),...mtFiles(job)}),'application/zip'))
 el('Journal').onclick=()=>{modal.close();tab=30;editor()}
 fields();refresh()
}
