// Evidence from a technician's existing records. No controller transport.
const acChecks=[
 'Machine identity, drawing revision and backup recorded',
 'Independent emergency stop and guards reviewed by a qualified technician',
 'Drive ratings, isolation and wiring reviewed',
 'Homing, limits and clearances reviewed',
 'Mechanical alignment and fasteners reviewed',
 'Independent verification after any adjustment recorded'
]
const acStates=['Pending','Recorded','Issue']
const acInputs=['Unknown','Low','High']
const acDirection=['Unknown','Normal','Inverted']
const acFields={
 travel:'Planned travel · mm',actual:'Reported travel · mm',scale:'Planned steps/mm',readback:'Reported steps/mm',
 target:'Requested distance · mm',tol:'Distance tolerance ± mm',trials:'Measured distances · mm',
 losses:'Reversal gaps · mm',gap:'Max backlash · mm',returns:'Home offsets · mm',home:'Home tolerance ± mm'
}
const acFrame={width:'X side · mm',height:'Y side · mm',first:'Diagonal AC · mm',second:'Diagonal BD · mm',left:'Left offset · mm',right:'Right offset · mm',square:'Max diagonal error · mm',skew:'Max side difference · mm'}
function acIdentity(p){
 return {machine:p.id,name:p.name,board:p.board,controller:p.controller,firmware:p.firmware,revision:p.revision}
}
function acKey(p){
 return JSON.stringify([guideKey(p),p.model,p.homing||null,p.serial,p.machineModel,p.limitType,p.controller])
}
function acBlank(p){
 const sheet=p[axisMode(p)]
 const rows=guideAxes(p).map((axis,i)=>{
  const record=guideRecord(p).samples.find(s=>s.axis===axis&&s.key===guideKey(p))
  const planned=sheet?.rows[i]
  return {...Object.fromEntries(Object.keys(acFields).map(k=>[k,''])),axis,
   travel:String(p['travel'+axis]||''),scale:String(guideScale(p,axis)??record?.scale??''),
   target:String(record?.target??''),tol:String(record?.tolerance??''),trials:record?.readings.join(' ')||'',
   planned:planned?(planned.reverse?'Inverted':'Normal'):'Unknown',reported:'Unknown',motion:'Unknown',
   idle:'Unknown',trip:'Unknown',released:'Unknown'}
 })
 return {key:acKey(p),origin:acIdentity(p),asset:'',inspector:'',date:'',notes:'',
  registers:axisMode(p)==='grblSetup'&&p.preparation?.plan?.settings?.length<=8000?p.preparation.plan.settings:'',rows,
  frame:Object.fromEntries(Object.keys(acFrame).map(k=>[k,''])),checks:acChecks.map(()=>acStates[0])}
}
function acClean(v){
 const str=(x,n=500)=>{
  if(typeof x!=='string'||x.length>n)throw Error('Invalid commissioning field or length')
  return x
 }
 const choice=(x,arr)=>{if(!arr.includes(x))throw Error('Invalid inspection selection');return x}
 const group=(obj,fields)=>Object.fromEntries(Object.keys(fields).map(k=>[k,str(obj?.[k])]))
 if(!Array.isArray(v?.rows)||![2,3].includes(v.rows.length)||!Array.isArray(v.checks)||v.checks.length!==acChecks.length)
  throw Error('Invalid commissioning worksheet')
 const rows=v.rows.map((r,i)=>({...group(r,acFields),axis:choice(r.axis,['XYZ'[i]]),
  planned:choice(r.planned,acDirection),reported:choice(r.reported,acDirection),motion:choice(r.motion,['Unknown','Correct','Reversed']),
  idle:choice(r.idle,acInputs),trip:choice(r.trip,acInputs),released:choice(r.released,acInputs)}))
 const origin=Object.fromEntries(['machine','name','board','controller','firmware','revision'].map(k=>[k,str(v.origin?.[k],2000)]))
 return {origin,key:str(v.key,90000),asset:str(v.asset,100),inspector:str(v.inspector,100),date:str(v.date,10),notes:str(v.notes,2000),registers:str(v.registers,8000),
  rows,frame:group(v.frame,acFrame),checks:v.checks.map(x=>choice(x,acStates))}
}
function acNumber(text,signed=false){
 if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text.trim()))throw Error('Use decimal numbers')
 const n=Number(text)
 if(Math.abs(n)>1e7||!signed&&n<.001)throw Error(signed?'Check units':'Enter at least 0.001')
 return n
}
function acList(text,signed=false){
 const a=text.trim().split(/[\s;]+/)
 if(a.length<3||a.length>20)throw Error('Enter 3–20 readings separated by spaces')
 return a.map(v=>acNumber(v,signed))
}
function acReview(p,raw){
 const v=acClean(raw),stale=v.key!==acKey(p)||v.rows.length!==guideAxes(p).length,results=[]
 const add=(name,status,detail)=>results.push({name,status,detail})
 function test(name,values,fn){
  if(values.some(s=>!s.trim()||s==='Unknown')){add(name,'Pending','Complete the readings');return false}
  try{
   const [ok,detail]=fn()
   add(name,ok?'Within criteria':'Review',detail)
   return ok
  }catch(e){add(name,'Review',e.message);return false}
 }
 if(stale)add('Configuration','Outdated','The machine setup changed. Archive this record and start a new inspection.')
 if(p.axes>3)add('Extra axes','Review','Only linear XYZ covered. Review auxiliary axes separately.')
 let registers=[],matched=true,registerResult
 if(axisMode(p)==='grblSetup'||v.registers.trim()){
  matched=test('GRBL settings',[v.registers],()=>{
   const params=axisExport(p).grbl
   if(!params)throw Error('A supported GRBL XYZ worksheet is required')
   registers=compareRegisters(v.registers,params)
   const issues=registers.filter(r=>r.state!=='Match')
   return [!issues.length,issues.length?issues.map(r=>r.id+' '+r.state).join(' · '):registers.length+' parameters matched']
  })
  registerResult=results.pop()
 }
 const eligible=!stale&&matched&&!v.checks.includes('Issue')
 const runs=[]
 for(const [i,r] of v.rows.entries()){
  const a=r.axis,sheet=p[axisMode(p)]?.rows[i],log={axis:a}
  runs.push(log)
  const direction=test(a+' direction',[r.planned,r.reported,r.motion],()=>{
   const expected=sheet?(sheet.reverse?'Inverted':'Normal'):r.planned
   return [expected===r.planned&&r.planned===r.reported&&r.motion==='Correct',r.planned+' planned · '+r.reported+' reported · movement '+r.motion.toLowerCase()+(expected!==r.planned?' · conflicts with axis worksheet':'')]
  })
  const travel=test(a+' travel',[r.travel,r.actual],()=>{
   const plan=acNumber(r.travel),actual=acNumber(r.actual),limit=p['travel'+a]
   return [plan===actual&&(!limit||limit===plan),plan+' planned · '+actual+' reported'+(limit?' · '+limit+' project':'')+' mm']
  })
  const scale=test(a+' scale',[r.scale,r.readback],()=>{
   const plan=acNumber(r.scale),actual=acNumber(r.readback),expected=guideScale(p,a)
   return [plan===actual&&(!expected||expected===plan),plan+' planned · '+actual+' reported'+(expected?' · '+expected+' worksheet':'')+' steps/mm']
  })
  const active=p.components?.rows[i]?.active||(p.limitType===switchTypes[0]?'High':'Low')
  const levels=test(a+' limit',[r.idle,r.trip,r.released],()=>{
   const detail=[r.idle,r.trip,r.released].join(' → ')
   if(r.idle===r.trip)return [false,detail+' · no transition']
   if(r.released!==r.idle)return [false,detail+' · failed to release']
   if(r.trip!==active)return [false,detail+' · expected active '+active]
   if(active!==(p.limitType===switchTypes[0]?'High':'Low'))return [false,detail+' · check contact and input inversion']
   return [true,detail]
  })
  const home=test(a+' home return',[r.returns,r.home],()=>{
   const offsets=acList(r.returns,true),worst=Math.max(...offsets.map(Math.abs)),range=Math.max(...offsets)-Math.min(...offsets)
   log.home={worst,range}
   return [worst<=acNumber(r.home),'Max absolute offset '+fmt(worst)+' mm · range '+fmt(range)+' mm']
  })
  const backlash=test(a+' backlash',[r.losses,r.gap],()=>{
   const gaps=acList(r.losses,true),tol=acNumber(r.gap)
   if(gaps.some(x=>x<0))throw Error('Use nonnegative reversal gaps')
   const mean=gaps.reduce((n,x)=>n+x,0)/gaps.length,peak=Math.max(...gaps),spread=peak-Math.min(...gaps)
   log.backlash={mean,peak,spread}
   if(peak<=tol)return [true,'Peak '+fmt(peak)+' mm · compensation not indicated']
   const stable=spread<=tol+1e-9
   if(stable&&eligible&&direction&&travel&&scale&&home&&levels)log.backlash.reviewAllowance=fmt(mean)
   return [false,'Peak '+fmt(peak)+' mm · spread '+fmt(spread)+' mm · '+(log.backlash.reviewAllowance?'review mean lost motion '+fmt(mean)+' mm after mechanical inspection':'inspect play and repeat before considering compensation')]
  })
  test(a+' distance',[r.target,r.trials,r.tol,r.scale,r.travel],()=>{
   const target=acNumber(r.target),readings=acList(r.trials),limit=acNumber(r.travel)
   if(Math.max(target,...readings)>limit)throw Error('Readings exceed planned travel')
   const m=measurementReview(acNumber(r.scale),target,readings,acNumber(r.tol))
   const suggested=eligible&&direction&&travel&&scale&&home&&levels&&backlash?m.suggested:null
   log.distance={...m,suggested}
   return [m.within&&!m.unstable,'Mean '+fmt(m.mean)+' mm · error '+fmt(m.error)+' mm · spread '+fmt(m.spread)+' mm'+
    (m.unstable?' · repeat inconsistent measurements':suggested?' · review '+suggested+' steps/mm':!m.within?' · resolve other checks before scale review':'')]
  })
 }
 const f=v.frame
 test('Gantry alignment',[f.left,f.right,f.skew],()=>{
  const delta=acNumber(f.right,true)-acNumber(f.left,true)
  return [Math.abs(delta)<=acNumber(f.skew)+1e-9,'Right minus left '+fmt(delta)+' mm']
 })
 test('XY squareness',[f.width,f.height,f.first,f.second,f.square],()=>{
  const [x,y,a,b,t]=[f.width,f.height,f.first,f.second,f.square].map(v=>acNumber(v))
  if([a,b].some(d=>d>=x+y||d<=Math.abs(x-y)))throw Error('Impossible diagonals for the side lengths')
  const ideal=Math.hypot(x,y),delta=Math.abs(a-b)
  return [Math.max(delta,Math.abs(a-ideal),Math.abs(b-ideal))<=t+1e-9,'Nominal '+fmt(ideal)+' mm · diagonal difference '+fmt(delta)+' mm']
 })
 if(registerResult)results.push(registerResult)
 test('Inspection record',[v.asset,v.inspector,v.date],()=>{
  const date=new Date(v.date)
  if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==v.date)throw Error('Check inspection date')
  return [true,v.asset+' · '+v.inspector+' · '+v.date]
 })
 v.checks.forEach((s,i)=>add(acChecks[i],s==='Issue'?'Review':s,s))
 const pending=results.filter(r=>r.status==='Pending').length,issues=results.filter(r=>['Review','Outdated'].includes(r.status)).length
 return {...v.origin,current:acIdentity(p),
  scope:'Offline measurement review only. No settings changed. This record does not certify safety or authorize operation.',
  stale,status:stale?'Outdated':issues?'Review required':pending?'Incomplete':'Recorded criteria met',issues,pending,results,runs,registers,record:v}
}
function acFiles(report){
 const {record:v,results,registers}=report
 const entries=[['Inspection machine',report.machine,report.name],...(report.stale?[['Current project',report.current.controller,report.current.board+' · '+report.current.revision]]:[]),['Controller',report.controller,report.board],['Firmware',report.firmware,report.revision],
  ['Record',v.asset,v.inspector+' · '+v.date],...results.map(r=>[r.name,r.status,r.detail]),
  ...registers.map(r=>[r.id,r.state,r.planned+' planned · '+(r.observed??'missing')+' reported']),
  ...v.rows.flatMap(r=>Object.entries(acFields).map(([k,label])=>[r.axis,label,r[k]])),
  ...Object.entries(acFrame).map(([k,label])=>['XY',label,v.frame[k]]),['Notes','',v.notes]]
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;\x3b style-src &apos;unsafe-inline&apos;"><title>Commissioning review</title><style>body{font:14px/1.45 Arial;color:#183146;max-width:980px;margin:2em auto}h1{color:#10695f}table{width:100%;border-collapse:collapse;table-layout:fixed}tr{break-inside:avoid}td,th{text-align:left;vertical-align:top;border-bottom:1px solid #c7d5db;overflow-wrap:anywhere;white-space:pre-wrap;padding:6px}th{background:#e5f3ef}th:last-child{width:48%}@media print{body{margin:0;font-size:10pt}}</style><h1>Commissioning · '+esc(report.status)+'</h1><p>'+esc(report.scope)+'</p><table><thead><tr><th>Inspection</th><th>Result / field</th><th>Evidence</th></tr></thead><tbody>'+
 entries.map(row=>'<tr>'+row.map(s=>'<td>'+esc(s)+'</td>').join('')+'</tr>').join('')+'</tbody></table></html>'
 return {'Acceptance.html':html,'Measurements.csv':csvTable([['Commissioning',report.status,report.scope],...entries]),'Inspection.json':JSON.stringify(report,null,2)}
}
function acPlot(row){
 const target=acNumber(row.target),tol=acNumber(row.tol)
 const errors=acList(row.trials).map(v=>v-target)
 const range=Math.max(tol,...errors.map(Math.abs))*1.2
 const y=error=>68-48*error/range,x=i=>78+282*i/(errors.length-1)
 return `<svg viewBox="0 0 380 148" role="img" aria-label="Signed measurement errors in millimetres. Green band indicates tolerance.">
 <rect x="66" width="306" y="${y(tol)}" height="${y(-tol)-y(tol)}" fill="#c9eee2"/>
 <path d="M66 68H372" stroke="#458676" stroke-dasharray="4 3"/>
 <g font-size="12" fill="#526676"><text x="4" y="15">Error mm</text><text x="4" y="24">+${fmt(range)}</text><text x="4" y="72">0</text><text x="4" y="120">−${fmt(range)}</text>
 <text x="70" y="143">Sample 1</text><text x="204" y="143" text-anchor="middle">±${tol} mm</text><text x="370" y="143" text-anchor="end">Sample ${errors.length}</text></g>
 <polyline points="${errors.map((e,i)=>x(i)+','+y(e)).join(' ')}" fill="none" stroke="#537199" stroke-width="2"/>
 ${errors.map((e,i)=>'<circle cx="'+x(i)+'" cy="'+y(e)+'" r="4" fill="'+(Math.abs(e)>tol+1e-9?'#ba501d':'#087b70')+'"><title>Reading '+(i+1)+' · '+fmt(e)+' mm</title></circle>').join('')}</svg>`
}
function acView(){
 return `<div class="spread"><h2>Commissioning &amp; calibration</h2><div class="row">
 <button id="mpLaunch" onclick="safe(mpStudio)">Multi-point calibration</button><button id="acReset">New inspection</button><button id="acZip">Report ZIP</button><button class="primary" id="acApply">Apply record</button></div></div>
 <div id="acStatus" role="status"></div>
 <div class="acGrid"><div class="panel"><div id="acTabs" class="row"></div><div id="acEdit"></div></div>
 <div class="panel"><h3>Measurement review</h3><div id="acResults"></div></div></div>
 <p>Use existing measurements and limits from your machine specification. Apply the record and save the project before leaving. Review all proposed changes independently. No controller settings or physical outputs are changed.</p>`
}
function startAcceptance(){
 const el=k=>$('#ac'+k),p=job
 let v=p.acceptance?acClean(p.acceptance):acBlank(p),page=0
 function review(){
  const report=acReview(p,v)
  el('Status').className=report.issues?'acBad':''
  el('Status').textContent=report.status+'   /   '+report.issues+' to review   /   '+report.pending+' pending'+(report.stale?' · Archive this record and start a new inspection.':'')
  el('Apply').disabled=report.stale
  const start=Number(report.stale)+Number(p.axes>3)
  const section=page<v.rows.length?report.results.slice(start+page*7,start+page*7+7):
    page===v.rows.length?report.results.slice(start+v.rows.length*7,start+v.rows.length*7+2):
    report.results.slice(start+v.rows.length*7+2)
  const items=page===v.rows.length+1?report.results:section
  const row=v.rows[page]
  const chart=row&&report.runs[page].distance?acPlot(row):''
  el('Results').innerHTML=chart+items.map(r=>`<div class="acItem ${r.status==='Pending'?'acTodo':['Review','Outdated'].includes(r.status)?'acFail':''}"><div class="spread"><strong>${esc(r.name)}</strong><b>${esc(r.status)}</b></div><small>${esc(r.detail)}</small></div>`).join('')
 }
 function render(){
  const fields=[]
  const field=(obj,k,label,options=null,type='text',max=500)=>{
   const id='acField'+fields.length
   fields.push([obj,k,id])
   const attrs=' id="'+id+'" data-field="'+k+'"'
   return '<label>'+esc(label)+(options?'<select'+attrs+'>'+options.map(o=>'<option '+(o===obj[k]?'selected':'')+'>'+esc(o)+'</option>').join('')+'</select>':
    type==='textarea'?'<textarea'+attrs+' rows="3" maxlength="'+max+'">'+esc(obj[k])+'</textarea>':
    '<input'+attrs+' type="'+type+'" maxlength="'+max+'" value="'+esc(obj[k])+'">')+'</label>'
  }
  const names=[...v.rows.map(r=>r.axis),'Gantry','Acceptance']
  el('Tabs').innerHTML=names.map((s,i)=>'<button class="'+(i===page?'primary':'')+'">'+s+'</button>').join('')
  Array.from(el('Tabs').children).forEach((b,i)=>b.onclick=()=>{page=i;render()})
  let html=''
  if(page<v.rows.length){
   const row=v.rows[page]
   const group=keys=>'<div class="fields">'+keys.map(k=>field(row,k,acFields[k])).join('')+'</div>'
   html='<h3>Direction and controller comparison</h3><div class="acThree">'+field(row,'planned','Planned direction',acDirection)+field(row,'reported','Reported direction',acDirection)+field(row,'motion','Observed motion',['Unknown','Correct','Reversed'])+'</div>'+
    group(['travel','actual','scale','readback'])+'<h3>Linear calibration</h3>'+group(['target','tol'])+field(row,'trials',acFields.trials)+
    '<p>Enter 3–20 readings per series, separated by spaces. Measure travel in one direction. Use nonnegative lost motion on reversal and signed home offsets from the reference.</p>'+
    group(['losses','gap','returns','home'])+'<h3>Limit input levels</h3><div class="acThree">'+['idle','trip','released'].map((k,i)=>field(row,k,['At rest','Actuated','Released'][i],acInputs)).join('')+'</div>'
  }else if(page===v.rows.length){
   html='<h3>XY squareness and gantry alignment</h3><svg viewBox="0 0 400 172" role="img" aria-label="Rectangle ABCD with both diagonals"><rect x="75" y="23" width="250" height="126" fill="#edf7f6" stroke="#29746c" stroke-width="2"/><path d="M75 23L325 149M325 23L75 149" stroke="#28628d" stroke-width="2" stroke-dasharray="7 4"/><g fill="#19354b" font-weight="bold"><text x="53" y="24">A</text><text x="337" y="24">B</text><text x="337" y="155">C</text><text x="53" y="155">D</text><text x="197" y="16">X</text><text x="45" y="94">Y</text></g></svg>'+
    '<p>Use a rectangular reference. Compare both diagonals with the nominal length and with each other. Record left and right offsets from the same datum with the same sign convention.</p><div class="fields">'+Object.entries(acFrame).map(([k,label])=>field(v.frame,k,label)).join('')+'</div>'
  }else{
   html='<h3>Inspection details</h3><div class="fields">'+field(v,'asset','Machine ID',null,'text',100)+field(v,'inspector','Inspector',null,'text',100)+field(v,'date','Inspection date',null,'date',10)+'</div>'+
    '<h3>Acceptance checklist</h3>'+acChecks.map((s,i)=>'<div class="acCheck">'+field(v.checks,i,s,acStates)+'</div>').join('')+
    (axisMode(p)==='grblSetup'||v.registers?field(v,'registers','Saved GRBL settings · one $number=value per line',null,'textarea',8000):'')+
    field(v,'notes','Instrument, reference, observations and unresolved issues',null,'textarea',2000)+
    '<p>Report ZIP includes a printable HTML record, CSV table and JSON inspection. Recording criteria does not certify safety or authorize machine operation.</p>'
  }
  el('Edit').innerHTML=html
  const locked=v.key!==acKey(p)||v.rows.length!==guideAxes(p).length
  for(const [obj,k,id] of fields){
   const input=$('#'+id)
   input.disabled=locked
   input.oninput=()=>{obj[k]=input.value;review()}
  }
  review()
 }
 el('Reset').onclick=()=>safe(()=>{
  if(!confirm('Start a new inspection using current project settings and matching Setup guide readings? Export the old record first to keep it.'))return
  v=acBlank(p);page=0;render()
 })
 el('Apply').onclick=()=>safe(()=>{job=validate({...p,acceptance:v});markDirty();toast('Inspection applied. Save the project.')})
 el('Zip').onclick=()=>safe(()=>download('Commissioning-'+p.id+'.zip',engineeringZip(acFiles(acReview(p,v))),'application/zip'))
 render()
}
