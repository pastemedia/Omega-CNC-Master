// Offline controller configuration. Keep a single source of truth in the machine worksheet.
function configPins(p){
 const d=checkedDesign(p),a=auditRack(p,p.expansion||emptyRack())
 return [...d.keys.map((signal,i)=>{
  const net=d.headers[0].nets[i]
  const connectors=d.headers.slice(1).filter(h=>h.nets.includes(net)).map(h=>h.ref+'.'+(h.nets.indexOf(net)+1))
  return {signal,type:signal.endsWith('_LIMIT')?'IN':'OUT',pin:d.map[signal],terminal:'J1.'+(i+1),destinations:connectors.join(' ')}
 }),...a.required.map(({id,type})=>({signal:id,type,pin:a.rack.nets[id]||'',terminal:'Expansion',destinations:'Concept only'}))]
}
function configPinDraft(p,signal,pin){
 const d=checkedDesign(p),i=d.keys.indexOf(signal)
 if(i<0||fixedAxisPins(p)||!d.pool.includes(pin))throw Error('Pin assignment is fixed or unavailable')
 const ioMap=d.pins.slice(),j=ioMap.indexOf(pin)
 if(j!==-1)ioMap[j]=ioMap[i]
 ioMap[i]=pin
 const next=validate({...p,ioMap})
 checkedDesign(next)
 return next
}
function configDiagnostics(p,observations={}){
 const a=auditRack(p,p.expansion||emptyRack()),pins=configPins(p)
 const issues=[...a.issues,...a.advice]
 let config=null,registers=[]
 try{
  config=axisExport(p)
  issues.push(...config.findings)
  if(p.components){
   const review=componentReview(p,p.components)
   issues.push(...review.issues)
   if(config.grbl&&review.parameters?.settings)config.grbl=review.parameters.settings
  }else issues.push('Complete Driver & sensor setup to review pulse timing and input levels.')
  if(config.grbl&&p.preparation?.plan?.settings){
   registers=compareRegisters(p.preparation.plan.settings,config.grbl)
   if(registers.some(r=>r.state!=='Match'))issues.push('Saved settings differ or are incomplete. Review Chip setup.')
  }
 }catch(e){issues.push(e.message)}
 if(p.preparation&&prepAudit(p,p.preparation).stale)issues.push('Repeat chip review for this configuration.')
 const inputs=pins.filter(v=>v.signal.endsWith('_LIMIT')).map(v=>{
  const i=a.d.axes.indexOf(v.signal[0]),active=p.components?.rows[i]?.active||(p.limitType===switchTypes[0]?'High':'Low')
  const idle=active==='High'?'Low':'High'
  const [rest,trigger]=observations[v.signal]||[]
  const state=!rest||!trigger?'Pending':rest===trigger?'No transition':rest===idle&&trigger===active?'Match':'Inverted'
  if(state!=='Match')issues.push(v.signal+' · '+state+(state==='Inverted'?' · Review polarity and interface.':state==='No transition'?' · Review contact and channel mapping.':' · Enter both recorded levels.'))
  return {...v,idle,active,rest,trigger,state}
 })
 return {format:'Omega configuration review',version:1,scope:'Offline planning only. No device write or motion authorization.',board:p.board,controller:p.controller,config,pins,inputs,registers,issues:[...new Set(issues)]}
}
function configParameters(r){
 const c=r.config
 if(c?.grbl){
  const label={'$0':'STEP high us','$3':'Direction mask','$5':'Invert limits','$23':'Homing mask'}
  for(const [n,unit] of [[100,'steps/mm'],[110,'mm/min'],[120,'mm/s^2'],[130,'mm']])
   for(let i=0;i<3;i++)label['$'+(n+i)]='XYZ'[i]+' '+unit
  return ['GRBL review only,Parameter,Planned,Observed,Comparison',...Object.entries(c.grbl).map(([id,value])=>{
   const row=r.registers.find(v=>v.id===id)
   return [id,label[id],value,row?.observed??'',row?.state||'Uncompared'].join(',')
  })].join('\r\n')
 }
 if(c?.joints)return ['LinuxCNC joint,Axis,Steps per mm,Max mm per s,Max mm per s2,Travel mm,Reverse,Home negative',...c.joints.map(j=>[j.joint,j.axis,j.scale,j.maxVelocity,j.maxAcceleration,j.travel,j.reverse,j.homeTowardNegative].join(','))].join('\r\n')
 throw Error('Complete a supported axis worksheet first')
}
function pinCSV(rows){
 return ['Signal,Direction,Channel,Terminal,Destinations',...rows.map(v=>[v.signal,v.type,v.pin,v.terminal,v.destinations].join(','))].join('\r\n')
}
// Rebuild through the normal importer so only validated machine data reaches a new project.
function backupLabel(path){
 const match=/^(worksheet|linuxSetup)\.rows\.([012])\.(\w+)$/.exec(path)
 if(match){
  const label=motorFields.find(([id])=>id===match[3])?.[1]||({negative:'Home toward negative',reverse:'Reverse direction'})[match[3]]
  if(label)return 'XYZ'[+match[2]]+' · '+label
 }
 return path.startsWith('hardware.pins.')?'Controller pin · '+path.slice(14):path
}
function restoreReview(p,data){
 const copy=newMachine(data),current=machineFile(p),backup=machineFile(copy)
 const changes=[],blocks=[]
 for(const k of ['worksheet','devices','expansion','linuxSetup','components','carrier']){
  if(Object.hasOwn(data,k)!==Object.hasOwn(backup,k))blocks.push('Inconsistent backup section · '+k)
  if(Object.hasOwn(current,k)&&!Object.hasOwn(backup,k))blocks.push('Missing backup section · '+k)
 }
 function diff(a,b,path){
  if(a===b)return
  if(a&&b&&typeof a==='object'&&typeof b==='object'){
   for(const key of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[key],b[key],path?path+'.'+key:key)
  }else changes.push({path,label:backupLabel(path),current:a??null,backup:b??null})
 }
 diff(current,backup,'')
 for(const k of ['id','board','axes','controller','machineModel','make','revision','firmware']){
  if(p[k]!==copy[k])blocks.push('Different '+k)
 }
 for(const k of ['machineModel','revision','firmware'])if(!p[k].trim()||!copy[k].trim())blocks.push('Missing '+k)
 return {copy,changes,blocks}
}
function configView(){
 const p=job,mode=axisMode(p),s=p[mode]
 const pick=(k,val)=>'<select data-key="'+k+'"><option>Positive</option><option '+(val?'selected':'')+'>Negative</option></select>'
 return '<div class="spread"><h2>Firmware builder</h2><button class="primary" id="cf_apply">Apply configuration</button></div>'+
 '<p>'+esc(p.board)+' · '+esc(p.controller)+' · Offline draft. Apply before leaving and save the project. No settings are sent to a machine.</p>'+
 '<div class="panel"><h3>Motion parameters</h3>'+(mode&&s?
 '<div class="cf_scroll"><table><thead><tr><th>Axis</th><th>Feed mm/min</th><th>Accel mm/s²</th><th>Motor sign</th><th>Home toward</th><th>Pulse rate</th></tr></thead><tbody>'+s.rows.map((r,i)=>'<tr class="cf_axis"><th>'+'XYZ'[i]+'</th>'+['rate','accel'].map(k=>'<td><input aria-label="'+'XYZ'[i]+' '+k+'" type="number" step="any" data-key="'+k+'" value="'+r[k]+'"></td>').join('')+'<td>'+pick('reverse',r.reverse)+'</td><td>'+pick('negative',r.negative)+'</td><td id="cf_hz'+i+'"></td></tr>').join('')+'</tbody></table></div><p>Applying updates the machine feed ceiling to the lowest axis rate and caps rapid speed. Check direction conventions against your controller.</p>':
 '<p>'+(mode?'Complete Axis setup to edit motion settings.':'Signal planning only. Motion worksheets require a generic XYZ router with Uno GRBL or LinuxCNC.')+'</p>')+
 '<div id="cf_status" role="status"></div><div class="row"><button id="cf_params">Parameter CSV</button><button id="cf_pins">I/O map CSV</button><button id="cf_report">Diagnostic JSON</button></div></div>'+
 '<div class="panel"><h3>Input and output mapping</h3><p>Choosing an occupied base pin swaps assignments. Standard AVR GRBL pins are locked. Expansion channels are conceptual. Edit expansion modules in Motherboard.</p><div id="cf_map" class="cf_scroll"></div></div>'+
 '<div class="panel"><h3>Limit input diagnostics</h3><p>Enter previously recorded controller levels. Readings are temporary and reset when the map changes.</p><div id="cf_levels" class="cf_scroll"></div><div id="cf_findings"></div></div>'+
 '<div class="panel"><h3>Machine parameter backup</h3><p>Back up the draft or compare an Omega machine JSON file. A restored copy starts a separate setup project with sample geometry. It excludes job artwork, custom PLC logic, chip notes and measurements. Confirm the physical machine separately.</p><div class="row"><button id="cf_backup">Back up parameters</button><button id="cf_compare">Compare backup</button></div><p id="cf_reason"></p><div id="cf_diff"></div></div>'
}
function startConfig(){
 const el=k=>$('#cf_'+k),buttons=['apply','params','pins','report','backup','compare']
 let draft=job,current=null,observations={},serial=0
 const mode=axisMode(draft)
 function maps(){
  const d=checkedDesign(draft),a=auditRack(draft,draft.expansion||emptyRack())
  const rows=configPins(draft)
  el('map').innerHTML='<table><tr><th>Function</th><th>Type</th><th>Pin or port</th><th>Terminal</th><th>Destination</th></tr>'+rows.map((v,i)=>{
   const base=i<d.keys.length,opts=base?d.pool:['',...a.ports.filter(u=>u.type===v.type).map(u=>u.pin)]
   return '<tr><td>'+v.signal+'</td><td>'+v.type+'</td><td><select aria-label="'+v.signal+'" '+(base&&fixedAxisPins(draft)?'disabled':'')+'>'+opts.map(o=>'<option value="'+o+'" '+(v.pin===o?'selected':'')+'>'+(o||'Unassigned')+'</option>').join('')+'</select></td><td>'+v.terminal+'</td><td>'+v.destinations+'</td></tr>'
  }).join('')+'</table>'
  el('map').querySelectorAll('select').forEach((field,i)=>field.onchange=()=>{
   try{
    const v=rows[i]
    if(i<d.keys.length)draft=configPinDraft(draft,v.signal,field.value)
    else{
     const rack=cleanRack(draft.expansion||emptyRack())
     if(field.value)rack.nets[v.signal]=field.value
     else delete rack.nets[v.signal]
     draft={...draft,expansion:rack}
    }
    observations={}
   }catch(e){toast(e.message)}
   maps();refresh()
  })
 }
 function refresh(){
  serial++;current=null
  buttons.forEach(k=>el(k).disabled=true)
  for(const k of ['diff','reason','findings','levels'])el(k).replaceChildren()
  document.querySelectorAll('[id^="cf_hz"]').forEach(t=>t.textContent='—')
  try{
   let next=draft
   if(mode&&draft[mode]){
    const s=cleanSetup(draft[mode])
    document.querySelectorAll('.cf_axis').forEach((row,i)=>row.querySelectorAll('[data-key]').forEach(f=>{
     s.rows[i][f.dataset.key]=f.tagName==='SELECT'?!!f.selectedIndex:f.valueAsNumber
    }))
    next=axisDraft(draft,s)
    s.rows.forEach((r,i)=>el('hz'+i).textContent=motorPlan(r,s.drive===driveTypes[2]).frequency+' Hz')
   }
   const r=configDiagnostics(next,observations)
   current=next
   el('status').className=''
   el('status').textContent=r.issues.length+' review items · '+r.pins.length+' signals · '+(r.config?.grbl?'GRBL registers':r.config?.joints?'LinuxCNC joints':'Signal map')
   el('findings').innerHTML=r.issues.map(x=>'<p class="note">'+esc(x)+'</p>').join('')
   const levels=val=>'<select><option value="">Unknown</option>'+['Low','High'].map(s=>'<option '+(val===s?'selected':'')+'>'+s+'</option>').join('')+'</select>'
   el('levels').innerHTML='<table><tr><th>Input</th><th>Expected</th><th>Idle</th><th>Triggered</th><th>Result</th></tr>'+r.inputs.map(v=>'<tr><td>'+v.signal+' · '+v.pin+'</td><td>'+v.idle+' → '+v.active+'</td><td>'+levels(v.rest)+'</td><td>'+levels(v.trigger)+'</td><td>'+v.state+'</td></tr>').join('')+'</table>'
   el('levels').querySelectorAll('select').forEach((f,i)=>f.onchange=()=>{
    const k=r.inputs[Math.floor(i/2)].signal
    ;(observations[k]||=[])[i%2]=f.value;refresh()
   })
   el('report').disabled=el('pins').disabled=false
   el('apply').disabled=auditRack(next,next.expansion||emptyRack()).issues.length>0
   el('params').disabled=!(r.config?.grbl||r.config?.joints)
   el('params').onclick=()=>download(r.config.grbl?'GRBL-review.csv':'LinuxCNC-joints.csv',configParameters(r),'text/csv')
   el('pins').onclick=()=>download('IO-map.csv',pinCSV(r.pins),'text/csv')
   el('report').onclick=()=>download('Diagnostics.json',JSON.stringify(r,null,2),'application/json')
   try{
    const file=machineFile(next)
    newMachine(file)
    el('backup').disabled=el('compare').disabled=false
    el('backup').onclick=()=>download('Parameters.json',JSON.stringify(file,null,2),'application/json')
   }catch(e){el('reason').textContent=e.message}
  }catch(e){el('status').className='bad';el('status').textContent=e.message}
 }
 el('compare').onclick=()=>{
  const ticket=++serial
  el('diff').replaceChildren()
  pick('.json',s=>{
   if(serial!==ticket||!current||job!==original)return
   const {copy,changes,blocks}=restoreReview(current,JSON.parse(s))
   const box=el('diff')
   box.innerHTML='<h3>'+changes.length+(changes.length===1?' difference':' differences')+'</h3><p>Backup · '+[copy.machineModel,copy.board,copy.revision,copy.firmware].map(esc).join(' · ')+'</p>'+blocks.map(v=>'<p class="note">'+esc(v)+'</p>').join('')+
    '<div class="cf_scroll"><table><tr><th>Field</th><th>Draft</th><th>Backup</th></tr>'+changes.map(v=>'<tr><td>'+esc(v.label)+(v.label!==v.path?'<br><small>'+esc(v.path)+'</small>':'')+'</td>'+[v.current,v.backup].map(x=>'<td>'+esc(x===null?'Absent':typeof x==='object'?JSON.stringify(x):x)+'</td>').join('')+'</tr>').join('')+'</table></div><div class="row"><button id="cf_plan">Restoration plan</button><button id="cf_copy" '+(blocks.length?'disabled':'')+'>Download restored copy</button></div>'
   el('plan').onclick=()=>download('Restore-review.json',JSON.stringify({changes,blocks,scope:'Offline comparison only'},null,2),'application/json')
   el('copy').onclick=()=>{if(!blocks.length&&ticket===serial)download('Restored-setup.ocnc',JSON.stringify({version:7,project:copy},null,2),'application/json')}
  })
 }
 const original=job
 el('apply').onclick=()=>safe(()=>{job=validate(current);markDirty();editor();toast('Configuration applied. Save the project.')})
 document.querySelectorAll('.cf_axis [data-key]').forEach(f=>f.oninput=refresh)
 try{maps();refresh()}catch(e){buttons.forEach(k=>el(k).disabled=true);el('status').textContent=e.message}
}
