// Offline parameter drafts. No serial transport, firmware installation or automatic restore.
const fwpFamilies=['GRBL','FluidNC','Marlin']
const fwpAxes='XYZAB'
const fwpFields={
 steps:['Steps or pulses / rev',1,1000000],micro:['Microsteps',1,1024],ratio:['Motor rev / output rev',.001,1000],
 lead:['Travel / output rev · mm',.001,10000],rate:['Feed · mm/min',1,100000],
 accel:['Acceleration · mm/s²',.001,100000],travel:['Travel · mm',.001,100000]
}
const fwpMotion=['Stepper','Pulse servo']
const fwpScope='Offline configuration draft. Verify controller version, wiring, pin polarity, travel, homing and drive limits independently. No hardware writes.'
function fwpSeed(p,family=p.axes===3?'GRBL':'FluidNC',useDrive=false){
 const setup=p[axisMode(p)],drive=useDrive?p.driveStudy:null
 if(useDrive&&drive?.rows.length!==p.axes)throw Error('Apply a drive study with the same number of axes first.')
 const rows=Array.from({length:p.axes},(_,i)=>{
  const base=wizardAxis(i),a=setup?.rows[i]||p.wizardSpec?.rows[i],d=drive?.rows[i]
  const servo=d?d.kind==='Pulse servo':(setup?.drive||p.driverType)===driveTypes[2]
  const travel=a?.travel||[p.travelX,p.travelY,p.travelZ][i]||base.travel
  return {motor:fwpMotion[+servo],steps:d?(servo?d.pulses:d.steps):a?.pulses??(servo?10000:base.pulses),
   micro:servo?1:d?.micro??a?.micro??base.micro,ratio:d?.ratio??a?.ratio??base.ratio,
   lead:d?(d.mechanism==='Belt'?d.pitch*d.teeth:d.lead):a?.lead??base.lead,
   rate:d?.rate??a?.rate??Math.max(1,Math.min(base.rate,p.maxFeed||base.rate)),accel:d?.accel??a?.accel??base.accel,
   travel,reverse:a?.reverse??false,negative:a?.negative??true}
 })
 return {family,rows,home:true,soft:true,hard:true,invert:false,seek:Math.min(500,...rows.map(a=>a.rate)),feed:Math.min(50,...rows.map(a=>a.rate)),pull:1}
}
function fwpConfig(v){
 if(!fwpFamilies.includes(v?.family)||!Array.isArray(v.rows)||v.rows.length<2||v.rows.length>5||
  !['home','soft','hard','invert'].every(k=>typeof v[k]==='boolean'))throw Error('Choose a firmware family and 2–5 linear axes.')
 const check=(n,min,max,name,integer=false)=>{
  if(!Number.isFinite(n)||n<min||n>max||integer&&!Number.isInteger(n))throw Error(name+' requires '+(integer?'an integer ':'')+'from '+min+' to '+max+'.')
  return n
 }
 const rows=v.rows.map((a,i)=>{
  if(!fwpMotion.includes(a?.motor)||typeof a.negative!=='boolean'||typeof a.reverse!=='boolean')throw Error('Check the axis motor and direction settings.')
  const row={motor:a.motor,reverse:a.reverse,negative:a.negative}
  for(const [k,[label,min,max]] of Object.entries(fwpFields))row[k]=check(a[k],min,max,fwpAxes[i]+' · '+label,['steps','micro'].includes(k))
  if(a.motor==='Pulse servo'&&a.micro!==1)throw Error('Servo pulses require a multiplier of one.')
  return row
 })
 const {family,home,soft,hard,invert}=v
 return {family,home,soft,hard,invert,rows,feed:check(v.feed,.001,100000,'Homing feed'),seek:check(v.seek,.001,100000,'Homing seek'),pull:check(v.pull,.001,1000,'Pull-off')}
}
function fwpClean(v){
 if(!Array.isArray(v?.history)||v.history.length>12||!Number.isSafeInteger(v.next)||v.next<1||v.next>1000000)throw Error('Invalid parameter archive.')
 let last=v.next
 const history=v.history.map(r=>{
  if(!Number.isInteger(r?.id)||r.id<1||r.id>=last||typeof r.label!=='string'||!r.label.trim()||r.label.length>48||/[\x00-\x1f]/.test(r.label)||
     typeof r.time!=='string'||r.time.length>30||!Number.isFinite(Date.parse(r.time)))throw Error('Invalid revision. Check its number, date and name.')
  last=r.id
  return {id:r.id,label:r.label.trim(),time:r.time,config:fwpConfig(r.config)}
 })
 return {current:fwpConfig(v.current),next:v.next,history}
}
const fwpScale=a=>fmt(a.steps*a.micro*a.ratio/a.lead)
function fwpReview(p,v){
 const errors=[],warnings=[],fluid=v.family==='FluidNC',marlin=v.family==='Marlin'
 if(v.rows.length!==p.axes)errors.push('Project axis count changed. Reload project axes.')
 if(!fluid&&v.rows.length!==3)errors.push(v.family+' template requires three XYZ axes. FluidNC supports 2–5 linear axes.')
 if(v.soft&&!v.home)errors.push('Soft limits require homing in these templates.')
 if(v.home&&v.feed>v.seek)errors.push('Homing feed exceeds seek speed.')
 if(!p[axisMode(p)])warnings.push('No matching axis worksheet. Check example mechanics and all switch settings.')
 if(!v.hard||!v.soft||!v.home)warnings.push('One or more protection options are off. Review the machine safety design.')
 if(!p.controller.toLowerCase().includes(v.family.toLowerCase()))warnings.push('Project controller is '+p.controller+'. Verify the selected target family.')
 if(fluid)warnings.push('Add motor pins, direction inversion and switch polarity in the actual board file.')
 if(marlin)warnings.push('Check machine units, endstop macros and homing options against the installed Marlin release.')
 const axes=v.rows.map((a,i)=>{
  const name=fwpAxes[i],scale=fwpScale(a),hz=scale*a.rate/60,travel=[p.travelX,p.travelY,p.travelZ][i]
  if(!scale||!fmt(a.travel)||!fmt(a.accel))errors.push(name+' · Value rounds to zero.')
  if(v.home&&v.pull>=a.travel)errors.push(name+' · Pull-off must be smaller than travel.')
  if(v.home&&v.seek>a.rate)errors.push(name+' · Homing seek exceeds feed limit.')
  if(v.family==='GRBL'&&scale*a.travel>2147483647)errors.push(name+' · Travel exceeds the signed 32-bit step count.')
  if(v.family==='GRBL'&&hz>30000)errors.push(name+' · Exceeds the 30 kHz GRBL planning ceiling.')
  if(marlin&&!Number.isInteger(a.accel))errors.push(name+' · Use whole mm/s² for Marlin M201.')
  if(travel&&a.travel>travel)warnings.push(name+' · Travel exceeds the project envelope.')
  const setup=p[axisMode(p)]?.rows[i]
  if(setup){
   const expected=fmt(setup.pulses*setup.micro*setup.ratio/setup.lead)
   if(scale!==expected)warnings.push(name+' · Controller worksheet uses '+expected+' pulses/mm.')
   if(a.reverse!==setup.reverse||a.negative!==setup.negative)warnings.push(name+' · Motor or home direction differs from worksheet.')
   if(a.rate>setup.rate||a.accel>setup.accel)warnings.push(name+' · Feed or acceleration exceeds worksheet.')
  }
  const d=p.driveStudy?.rows[i]
  if(d){
   const pitch=d.mechanism==='Belt'?d.pitch*d.teeth:d.lead
   const planned=fmt((d.kind==='Pulse servo'?d.pulses:d.steps*d.micro)*d.ratio/pitch)
   if(planned!==scale)warnings.push(name+' · Drive study uses '+planned+' pulses/mm.')
   if(hz>d.hz||a.rate*a.ratio/a.lead>d.rpm)errors.push(name+' · Exceeds the applied drive pulse or speed limit.')
  }
  return {name,scale,hz:fmt(hz)}
 })
 return {axes,errors,warnings,issues:[...errors,...warnings]}
}
function fwpValues(v){
 const mask=k=>v.rows.reduce((n,a,i)=>a[k]?n|1<<i:n,0)
 const params={}
 if(v.family==='GRBL')Object.assign(params,{$3:mask('reverse'),$5:+v.invert,$20:+v.soft,$21:+v.hard,$22:+v.home,$23:mask('negative'),$24:v.feed,$25:v.seek,$27:v.pull})
 v.rows.forEach((a,i)=>{
  const axis=fwpAxes[i],vals=[fwpScale(a),a.rate,a.accel,a.travel]
  if(v.family==='GRBL')vals.forEach((val,n)=>params['$'+(100+n*10+i)]=val)
  if(v.family==='Marlin')Object.assign(params,{['M92.'+axis]:vals[0],['M203.'+axis]:Number((a.rate/60).toFixed(6)),['M201.'+axis]:a.accel})
  if(v.family==='FluidNC')for(const [j,k] of ['steps_per_mm','max_rate_mm_per_min','acceleration_mm_per_sec2','max_travel_mm'].entries())params[axis.toLowerCase()+'.'+k]=vals[j]
 })
 return params
}
function fwpGenerate(v){
 const values=fwpValues(v),lines=[]
 if(v.family==='GRBL'){
  lines.push('; GRBL 1.1 XYZ · review only. Parameter list is not a sender script.')
  for(const [k,n] of Object.entries(values).sort((a,b)=>+a[0].slice(1)- +b[0].slice(1)))lines.push(k+'='+n)
  return {'GRBL-settings.txt':lines.join('\n')}
 }
 if(v.family==='Marlin'){
  const header=['// Marlin XYZ · merge with the matching Configuration.h after review.',
   '// Verify homing availability, endstop plugs, pin bias and hard-limit behavior separately.',
   '// Homing requested: '+v.home+' | hard limits requested: '+v.hard+' | locate feed: '+v.feed+' mm/min',
   '// Verify homing enablement and bump divisor separately.']
  if(v.home)header.push('#define HOMING_FEEDRATE_MM_M { '+v.rows.map(()=>v.seek).join(', ')+' }',
   '#define HOMING_BUMP_MM { '+v.rows.map(()=>v.pull).join(', ')+' }')
  for(const side of ['MIN','MAX'])header.push((v.soft?'#define ':'#undef ')+side+'_SOFTWARE_ENDSTOPS')
  v.rows.forEach((a,i)=>{
   const axis=fwpAxes[i]
   header.push('#define INVERT_'+axis+'_DIR '+a.reverse,'#define '+axis+'_HOME_DIR '+(a.negative?-1:1),
    '#define '+axis+'_MIN_POS 0','#define '+axis+'_MAX_POS '+a.travel,
    '#define '+axis+'_'+(a.negative?'MIN':'MAX')+'_ENDSTOP_HIT_STATE '+(v.invert?'HIGH':'LOW'))
  })
  lines.push('; Marlin XYZ review · assumes millimetres, no EEPROM save')
  for(const cmd of ['M92','M203','M201'])lines.push(cmd+' '+v.rows.map((a,i)=>fwpAxes[i]+values[cmd+'.'+fwpAxes[i]]).join(' '))
  return {'Marlin-motion.txt':lines.join('\n'),'Marlin-Configuration.h.txt':header.join('\n')}
 }
 lines.push('# FluidNC axes fragment. Merge with a verified board definition.','axes:')
 v.rows.forEach((a,i)=>{
  const axis=fwpAxes[i].toLowerCase()
  lines.push('  '+axis+':')
  for(const [key,val] of Object.entries(values))if(key.startsWith(axis+'.'))lines.push('    '+key.slice(2)+': '+val)
  lines.push('    soft_limits: '+v.soft)
  if(v.home)lines.push('    homing:','      cycle: '+(v.rows.length>=3?[2,3,1,4,5][i]:i+1),'      positive_direction: '+!a.negative,
   '      mpos_mm: '+(a.negative?0:a.travel),'      feed_mm_per_min: '+v.feed,'      seek_mm_per_min: '+v.seek)
  lines.push('    motor0:','      hard_limits: '+v.hard,'      pulloff_mm: '+v.pull,
   '      # Verify direction inversion: '+a.reverse+' and switch inversion: '+v.invert)
 })
 return {'FluidNC-axes.yaml':lines.join('\n')}
}
function fwpFlat(v){
 const entries={}
 for(const [k,n] of Object.entries(v))if(k!=='rows')entries[k]=n
 v.rows.forEach((a,i)=>{
  for(const [k,n] of Object.entries(a))entries[fwpAxes[i]+'.'+k]=n
  entries[fwpAxes[i]+'.pulses/mm']=fwpScale(a)
 })
 return entries
}
function fwpCompare(v,ref){
 const snapshot=!!ref?.values
 if(snapshot&&(ref.family!==v.family||v.family==='FluidNC'))throw Error('This snapshot has no compatible parameter mapping.')
 const before=snapshot?ref.values:fwpFlat(ref),after=snapshot?fwpValues(v):fwpFlat(v)
 return [...new Set([...Object.keys(after),...Object.keys(before)])].map(k=>{
  const a=before[k],b=after[k]
  return [k,a??'',b??'',a===undefined?'Unreported':b===undefined?'Outside draft':a===b?'Match':'Changed']
 })
}
function fwpFiles(p,archive,ref=null,title=''){
 const clean=fwpClean(archive),v=clean.current,r=fwpReview(p,v)
 const files={'Parameters.json':JSON.stringify({format:'Omega firmware parameters 1',archive:clean},null,2),
  'Review.txt':[fwpScope,p.id+' · '+p.board+' · '+v.family,r.errors.length?'Generation blocked. Resolve errors before exporting settings.':'Review target-specific fragments before use.',
   'Comparison · '+(title||'None'),...r.issues].join('\n'),
  'Motion.csv':csvTable([['Axis','Pulses/mm','Pulse Hz','Feed mm/min','Travel mm','Acceleration mm/s²'],...r.axes.map((a,i)=>[a.name,a.scale,a.hz,v.rows[i].rate,v.rows[i].travel,v.rows[i].accel])])}
 if(ref?.values){
  const note=[ref.family+' '+ref.version,ref.time,ref.example?'Training example':'Check snapshot provenance and units.',ref.key===linkKey(p)?'Same project settings at capture.':'Project settings differ from the reference.']
  files['Review.txt']+='\n'+note.join('\n')
 }
 if(ref)files['Comparison.csv']=csvTable([['Field','Reference','Draft','Status'],...fwpCompare(v,ref)])
 if(!r.errors.length)Object.assign(files,fwpGenerate(v))
 return files
}
function fwpView(){
 return `<section id="fwpHome" class="panel">
 <div class="spread"><h2>Firmware parameters</h2><div class="row">
 <button id="fwpImport">Import archive</button><button id="fwpApply" class="primary">Apply draft</button><button id="fwpZip">Export ZIP</button></div></div>
 <p>${fwpScope}</p>
 <div id="fwpToolbar"><label>Controller template<select id="fwpFamily"></select></label>
 <button id="fwpProject">Reload project axes</button><button id="fwpDrive">Use motion drives</button></div>
 <div id="fwpDesk"><div>
 <h3>Axis settings</h3><div class="row" id="fwpTabs"></div>
 <div class="fwpGrid" id="fwpAxis"></div>
 <h3>Homing and switches</h3><div class="fwpGrid" id="fwpLimits"></div>
 <p>Use linear travel per output revolution. For a belt, multiply pitch by pulley teeth. Pulse servos use command pulses per motor revolution. Verify actual switch pull-ups and contact logic.</p>
 </div><div>
 <div id="fwpMetrics"></div>
 <div id="fwpStatus" role="status"></div>
 <div class="spread"><h3>Generated preview</h3><select id="fwpOutput" aria-label="Preview file"></select></div>
 <pre id="fwpCode"></pre></div></div>
 <h3>Configuration history</h3>
 <div id="fwpHistory"><label>Revision name<input id="fwpName" maxlength="48" placeholder="Before calibration"></label>
 <button class="primary" id="fwpKeep">Save revision</button>
 <label>Compare draft with<select id="fwpRef"></select></label>
 <button id="fwpRestore">Load revision</button><button id="fwpRemove">Remove revision</button></div>
 <div class="spread"><p id="fwpInfo" role="status"></p><label><input type="checkbox" id="fwpChanges" checked> Changes only</label></div>
 <div id="fwpDiff"></div><p id="fwpNotice" role="status"></p>
 <p>Keep up to 12 named revisions. Save the project after applying a draft or changing history. Loading a revision edits the draft only. The ZIP includes the draft, history and current comparison.</p></section>`
}
function startFirmwareParams(){
 const el=k=>$('#fwp'+k),root=el('Home')
 let book=structuredClone(job.fwParams||{next:1,history:[],current:fwpSeed(job)})
 let draft=structuredClone(book.current),selected=0,generated={},review
 const axis=()=>draft.rows[selected]
 const field=k=>root.querySelector('[data-fwparam="'+k+'"]')
 const notice=msg=>el('Notice').textContent=msg
 function numeric(k,label,min,max){
  return '<label>'+label+'<input type="number" data-fwparam="'+k+'" min="'+min+'" max="'+max+'" step="any"></label>'
 }
 function choice(k,label,list){
  return '<label>'+label+'<select data-fwparam="'+k+'">'+list.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')+'</select></label>'
 }
 el('Family').replaceChildren(...fwpFamilies.map(k=>new Option(k,k)))
 el('Axis').innerHTML=choice('motor','Motor',fwpMotion)+Object.entries(fwpFields).map(([k,args])=>numeric(k,...args)).join('')+
  choice('reverse','Direction',['Normal','Reversed'])+choice('negative','Home toward',['Positive','Negative'])
 el('Limits').innerHTML=['home','soft','hard','invert'].map((k,i)=>choice(k,['Homing','Soft limits','Hard limits','Limit input'][i],i===3?['Active low','Active high']:['Off','On'])).join('')+
  numeric('seek','Seek · mm/min',.001,100000)+numeric('feed','Locate · mm/min',.001,100000)+numeric('pull','Pull-off · mm',.001,1000)
 const rowKeys=['motor',...Object.keys(fwpFields),'negative','reverse']
 const target=k=>rowKeys.includes(k)?axis():draft
 function refs(preferred=el('Ref').value){
  const opts=[new Option('Project worksheet / examples','project')]
  for(const r of book.history)opts.push(new Option('r'+r.id+' · '+r.label,'r'+r.id))
  for(const [i,b] of (job.connectionDesk?.history||[]).entries()){
   if(b.family===draft.family&&b.family!=='FluidNC')opts.push(new Option('Snapshot · '+b.name+(b.example?' · Training':''),'s'+i))
  }
  el('Ref').replaceChildren(...opts)
  if(opts.some(x=>x.value===preferred))el('Ref').value=preferred
 }
 function revision(){return book.history.find(r=>'r'+r.id===el('Ref').value)}
 function reference(){
  const id=el('Ref').value
  return revision()?.config||(id.startsWith('s')?job.connectionDesk.history[+id.slice(1)]:fwpSeed(job,draft.family))
 }
 function comparison(){
  const ref=reference(),rev=revision()
  el('Restore').disabled=el('Remove').disabled=!rev
  const rows=fwpCompare(draft,ref),diff=rows.filter(r=>r[3]!=='Match')
  const warning=ref.values?' · '+ref.family+' '+ref.version+(ref.key!==linkKey(job)?' · Different project settings':'')+(ref.example?' · Training':'')+' · Check units and omitted fields.':''
  el('Info').textContent=diff.length+' differences across '+rows.length+' fields'+warning+(rev?' · '+rev.time:'')
  el('Diff').innerHTML=assistTable(['Parameter','Reference','Draft','Status'],el('Changes').checked?diff:rows)
 }
 function render(){
  field('micro').disabled=axis().motor==='Pulse servo'
  el('Restore').disabled=el('Remove').disabled=!revision()
  const old=el('Output').value
  generated={};review=null
  try{
   const v=fwpConfig(draft);review=fwpReview(job,v)
   if(!review.errors.length)generated=fwpGenerate(v)
   el('Status').textContent=review.issues.join(' • ')||'No conflicts in the modeled checks. Hardware verification remains open.'
   el('Metrics').innerHTML=assistTable(['Axis','Pulses/mm','Pulse Hz'],review.axes.map(a=>[a.name,a.scale,a.hz]))
   comparison()
   if(book.history.length>=12)el('Status').textContent+=' History full. Export and remove a revision to save another.'
  }catch(e){
   review=null;el('Status').textContent=e.message
   for(const k of ['Metrics','Diff','Info'])el(k).replaceChildren()
  }
  el('Status').className=!review||review.errors.length?'fwpBad':review.warnings.length?'fwpWarn':''
  el('Output').replaceChildren(...Object.keys(generated).map(k=>new Option(k,k)))
  if(Object.hasOwn(generated,old))el('Output').value=old
  el('Output').disabled=el('Apply').disabled=!review||!!review.errors.length
  el('Keep').disabled=el('Apply').disabled||book.history.length>=12
  el('Zip').disabled=!review
  el('Code').textContent=generated[el('Output').value]||'Resolve the errors to generate settings.'
 }
 function select(i){
  selected=i
  for(const input of root.querySelectorAll('[data-fwparam]')){
   const k=input.dataset.fwparam,v=target(k)[k]
   input.value=k==='motor'?fwpMotion.indexOf(v):typeof v==='boolean'?+v:v
  }
  Array.from(el('Tabs').children).forEach((b,j)=>b.className=i===j?'primary':'')
  render()
 }
 function load(v){
  draft=structuredClone(v)
  el('Family').value=v.family;refs()
  el('Tabs').replaceChildren(...v.rows.map((a,i)=>{
   const b=document.createElement('button');b.textContent='Axis '+fwpAxes[i];b.onclick=()=>select(i);return b
  }))
  select(0)
 }
 function changed(){notice('Draft edited. Apply or save a revision before leaving.');render()}
 for(const input of root.querySelectorAll('[data-fwparam]'))input.oninput=()=>{
  const k=input.dataset.fwparam
  target(k)[k]=k==='motor'?fwpMotion[+input.value]:input.type==='number'?input.valueAsNumber:input.value==='1'
  if(k==='motor'&&axis().motor==='Pulse servo'){axis().micro=1;field('micro').value=1}
  changed()
 }
 el('Family').onchange=()=>{draft.family=el('Family').value;refs();changed()}
 el('Output').onchange=()=>el('Code').textContent=generated[el('Output').value]
 el('Changes').onchange=el('Ref').onchange=render
 el('Drive').disabled=!job.driveStudy
 for(const name of ['Project','Drive'])el(name).onclick=()=>safe(()=>{
  const v=fwpSeed(job,draft.family,name==='Drive')
  if(confirm('Replace the current draft including homing defaults?')){load(v);changed()}
 })
 function persist(next){
  const clean=fwpClean(next)
  job=validate({...job,fwParams:clean});book=clean;markDirty()
  notice('Project updated. Save the project to keep changes.')
 }
 el('Apply').onclick=()=>safe(()=>persist({...book,current:draft}))
 el('Keep').onclick=()=>safe(()=>{
  const label=el('Name').value.trim()
  if(!label)throw Error('Name the revision first.')
  const entry={id:book.next,label,time:new Date().toISOString(),config:draft}
  persist({next:entry.id+1,history:[entry,...book.history],current:draft})
  refs('r'+entry.id);el('Name').value='';render()
 })
 el('Restore').onclick=()=>{if(revision()&&confirm('Replace the current draft with this revision?')){load(revision().config);changed()}}
 el('Remove').onclick=()=>safe(()=>{
  const item=revision()
  if(!item||!confirm('Permanently remove revision '+item.id+' from this project?'))return
  persist({...book,history:book.history.filter(r=>r.id!==item.id)});refs('project');render()
 })
 el('Import').onclick=()=>pick('.json',text=>{
  if(!root.isConnected)return
  const file=JSON.parse(text)
  if(file.format!=='Omega firmware parameters 1')throw Error('Select Parameters.json from a firmware archive.')
  const next=fwpClean(file.archive)
  if(!confirm('Replace this draft and revision history? Export your existing history first.'))return
  book=next;load(book.current);notice('Imported draft and history. Apply or save a revision to retain them.')
 })
 el('Zip').onclick=()=>safe(()=>download('Firmware-parameters.zip',engineeringZip(fwpFiles(job,{...book,current:draft},reference(),el('Ref').selectedOptions[0].text)),'application/zip'))
 load(draft)
}
