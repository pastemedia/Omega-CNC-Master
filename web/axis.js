// Offline base-axis configuration. No firmware transport, HAL or GPIO.
function axisMode(p){
 if(p.axes!==3||!mill(p)||p.model)return ''
 if(p.controller==='LinuxCNC XYZ')return 'linuxSetup'
 return p.controller==='GRBL 1.1 XYZ'&&p.board===unoTarget?'grblSetup':''
}
function fixedAxisPins(p){
 return p.controller.startsWith('GRBL')&&[unoTarget,'Nano Classic · ATmega328P'].includes(p.board)
}
function swapSignals(p,i,j,motor){
 const d=checkedDesign(p)
 if(fixedAxisPins(p))throw Error('Standard AVR GRBL pin assignments are fixed')
 if(!d.axes[i]||!d.axes[j])throw Error('Unknown channel')
 const map={...d.map}
 for(const suffix of motor?['_STEP','_DIR']:['_LIMIT']){
  const a=d.axes[i]+suffix,b=d.axes[j]+suffix
  ;[map[a],map[b]]=[map[b],map[a]]
 }
 const next=validate({...p,ioMap:d.keys.map(k=>map[k])})
 checkedDesign(next)
 return next
}
function axisDraft(p,raw){
 const mode=axisMode(p)
 if(!mode)throw Error('Select a supported XYZ controller')
 const setup=cleanSetup(raw)
 if(mode==='grblSetup'){
  const d=checkedDesign(p)
  if(d.keys.some(k=>d.map[k]!==grblMap[k]))throw Error('Restore the standard map in GRBL motherboard setup first')
  return grblProject(p,setup)
 }
 const rate=Math.min(...setup.rows.map(r=>r.rate))
 const q=validate({...p,linuxSetup:setup,grblSetup:undefined,driverType:setup.drive,limitType:setup.contact,
  travelX:setup.rows[0].travel,travelY:setup.rows[1].travel,travelZ:setup.rows[2].travel,maxFeed:rate,
  rapid:Math.min(p.rapid,rate),partCosts:p.driverType===setup.drive&&p.limitType===setup.contact?p.partCosts:[0,0,0,0,0]})
 checkedDesign(q)
 checkStock(q)
 if([q,...q.operations].some(op=>op.feed>rate||op.plunge>rate||op.rapid>rate||op.clearance+op.cutDepth>q.travelZ))
  throw Error('Reduce job or operation rates, depth or clearance to fit the new limits')
 return q
}
function axisExport(p){
 const d=checkedDesign(p),mode=axisMode(p),s=mode&&p[mode]
 if(fixedAxisPins(p)&&d.keys.some(k=>d.map[k]!==grblMap[k]))throw Error('Restore the standard AVR GRBL map')
 const out={format:'Omega axis review',version:1,controller:p.controller,hardware:firmwareProfile(p),
  scope:'Base channels only. Offline planning. No firmware, HAL or physical verification.',findings:[]}
 if(p.layoutPlan)out.findings.push(...layoutPlan(p,p.layoutPlan).issues)
 if(p.expansion){
  const a=auditRack(p,p.expansion)
  out.findings.push(...a.issues,...a.advice)
 }
 if(!mode){
  out.findings.push('Signal map only. No motion parameters for this controller.')
  return out
 }
 if(!s)throw Error('Complete the axis worksheet')
 if(s.drive!==p.driverType||s.contact!==p.limitType||s.rows.some((a,i)=>a.travel!==p['travel'+'XYZ'[i]])||Math.min(...s.rows.map(a=>a.rate))!==p.maxFeed)
  throw Error('Reconcile the worksheet and equipment limits')
 const rows=s.rows.map((r,i)=>({...r,axis:d.axes[i],...motorPlan(r,s.drive===driveTypes[2])}))
 if(mode==='grblSetup'){
  const mask=k=>rows.reduce((m,r,i)=>m|(Number(r[k])<<i),0)
  out.grbl={'$3':mask('reverse'),'$23':mask('negative')}
  rows.forEach((r,i)=>{
   for(const [base,key] of [[100,'scale'],[110,'rate'],[120,'accel'],[130,'travel']])out.grbl['$'+(base+i)]=r[key]
  })
  out.units='steps/mm, mm/min, mm/s², mm'
 }else{
  out.units='linear XYZ, steps/mm, mm/s, mm/s², mm'
  out.joints=rows.map((r,i)=>({joint:i,axis:r.axis,scale:r.scale,maxVelocity:r.rate/60,maxAcceleration:r.accel,travel:r.travel,reverse:r.reverse,homeTowardNegative:r.negative}))
  out.findings.push('Review joint order, step generator timing, HAL mapping and signed scale separately.')
 }
 return out
}
const axisFaults=['Normal','Open sensor lead','Short to ground','Crossed limit inputs','Missing STEP signal','Reversed motor']
function axisTrace(p,index,fault,contact){
 const d=checkedDesign(p),axis=d.axes[index],other=d.axes[(index+1)%d.axes.length]
 if(!axis||!axisFaults.includes(fault)||!switchTypes.includes(contact))throw Error('Invalid test selection')
 const nc=contact===switchTypes[0]
 const rows=[false,true,false].map((pressed,t)=>{
  const levels=d.axes.map((_,i)=>i===index?pressed===nc:!nc)
  if(fault===axisFaults[1])levels[index]=true
  if(fault===axisFaults[2])levels[index]=false
  if(fault===axisFaults[3]){const j=(index+1)%levels.length;[levels[index],levels[j]]=[levels[j],levels[index]]}
  const observed=virtualCycle(p,levels,false).state
  const expected=pressed?'LIMIT '+axis:'READY'
  return {phase:['Rest','Actuate '+axis,'Release'][t],levels:levels.map(v=>v?'H':'L').join(' '),expected,observed,match:expected===observed}
 })
 const advice=['Compare the configured contact with the simulated contact.',
  'A pull-up holds an open lead high. Inspect continuity and connector seating.',
  'A grounded input stays low. Review insulation and the return path.',
  'Compare '+axis+' and '+other+' limit labels with the harness.',
  'The drive receives no STEP transitions. Review the pulse path and drive interface.',
  'Simulated travel opposes the request. Review the direction setting and mechanical orientation.']
 return {axis,rows,advice:advice[axisFaults.indexOf(fault)],motor:fault===axisFaults[4]?'No pulses':fault===axisFaults[5]?'Opposite direction':'Expected direction',
  mismatch:rows.some(r=>!r.match)||axisFaults.indexOf(fault)>=4}
}
function axisView(){
 let d
 try{d=checkedDesign(job)}catch(e){return '<p class="note">'+esc(e.message)+' · Check Electronics &amp; firmware.</p>'}
 const mode=axisMode(job),s=job[mode],axes=d.axes
 const pick=(id,label,list,val)=>'<label>'+label+'<select id="'+id+'">'+list.map(v=>'<option '+(val===v?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>'
 return '<div class="spread"><h2>Axis configuration</h2><b>'+esc(job.board)+' · '+esc(job.controller)+'</b></div>'+
 '<p>Base controller only. Apply changes before leaving this tab, then save the project. Virtual tests do not drive hardware.</p>'+
 '<div class="panel"><div class="fields">'+pick('axDrive','Drive',driveTypes,job.driverType)+pick('axContact','Configured limit contacts',switchTypes,job.limitType)+'</div>'+
 '<div id="axCards">'+axes.map((a,i)=>{
  const r=s?.rows[i]||{micro:1,ratio:1,travel:job['travel'+a],rate:job.maxFeed}
  return '<section><h3>'+a+' · J'+(i+2)+'</h3><div id="axRoute'+i+'"></div>'+(mode?motorFields.map(([k,title])=>'<label>'+title+'<input id="ax'+i+k+'" type="number" step="any" value="'+(r[k]||'')+'"></label>').join('')+
  pick('axDir'+i,'Motor direction',['Normal','Reverse'],r.reverse?'Reverse':'Normal')+pick('axHome'+i,'Home toward',['Positive','Negative'],r.negative?'Negative':'Positive')+'<p id="axScale'+i+'"></p>':'')+'</section>'
 }).join('')+'</div><p>'+(mode?'Applying updates travel and feed limits. The worksheet uses a 30 kHz planning ceiling.':'Signal mapping only. For motion settings select a generic XYZ router with LinuxCNC or Uno GRBL.')+'</p>'+
 '<div id="axError" class="bad"></div><div class="row"><button id="axApply" class="primary">Apply axes</button><button id="axSave">Axis review JSON</button></div></div>'+
 '<div class="panel"><h3>Virtual fault test</h3><p>Assumes pull-ups. Actuates one virtual limit and checks a separate motor direction scenario. H means high and L means low in '+axes.join(', ')+' order.</p><div class="fields">'+pick('axTest','Test axis',axes,axes[0])+pick('axActual','Simulated contact',switchTypes,job.limitType)+pick('axFault','Simulated fault',axisFaults,axisFaults[0])+'</div><div id="axTrace"></div></div>'
}
function startAxes(){
 if(!$('#axCards'))return
 let p=job,next,report
 const mode=axisMode(p),fixed=fixedAxisPins(p),apply=$('#axApply'),save=$('#axSave')
 function route(){
  const d=checkedDesign(p)
  d.axes.forEach((a,i)=>{
   const el=$('#axRoute'+i)
   el.innerHTML=['Motor','Limit'].map((title,k)=>{
    const label=b=>k?d.map[b+'_LIMIT']:d.map[b+'_STEP']+' / '+d.map[b+'_DIR']
    return '<label>'+title+' · '+(k?'sensor':'STEP / DIR')+'<select '+(fixed?'disabled':'')+'>'+d.axes.map((b,j)=>'<option value="'+j+'" '+(i===j?'selected':'')+'>'+esc(label(b))+'</option>').join('')+'</select></label>'
   }).join('')
   el.querySelectorAll('select').forEach((select,k)=>select.onchange=()=>{p=swapSignals(p,i,+select.value,k===0);route();refresh()})
  })
 }
 function refresh(){
  const drive=$('#axDrive').value,contact=$('#axContact').value
  apply.disabled=save.disabled=true
  const trace=axisTrace({...p,limitType:contact},$('#axTest').selectedIndex,$('#axFault').value,$('#axActual').value)
  $('#axTrace').innerHTML='<table><tr><th>Phase</th><th>Levels</th><th>Expected</th><th>Observed</th></tr>'+trace.rows.map(r=>'<tr class="'+(r.match?'':'bad')+'"><td>'+r.phase+'</td><td>'+r.levels+'</td><td>'+r.expected+'</td><td>'+r.observed+'</td></tr>').join('')+'</table><p class="note">'+(trace.mismatch?'Mismatch':'Matched')+' · Motor test on '+trace.axis+' · '+trace.motor+'<br>'+trace.advice+'</p>'
  try{
   if(mode){
    const rows=[0,1,2].map(i=>{
     const r=Object.fromEntries(motorFields.map(([k])=>[k,$('#ax'+i+k).valueAsNumber]))
     const scale=$('#axScale'+i)
     try{const v=motorPlan(r,drive===driveTypes[2]);scale.textContent=v.scale+' steps/mm · '+v.frequency+' Hz'}catch(e){scale.textContent=e.message}
     return {...r,reverse:!!$('#axDir'+i).selectedIndex,negative:!!$('#axHome'+i).selectedIndex}
    })
    next=axisDraft(p,{drive,contact,rows})
   }else next=validate({...p,driverType:drive,limitType:contact,partCosts:drive===p.driverType&&contact===p.limitType?p.partCosts:[0,0,0,0,0]})
   report=axisExport(next)
   $('#axError').className='note';$('#axError').textContent=report.findings.join('\n')
   apply.disabled=save.disabled=false
  }catch(e){$('#axError').className='bad';$('#axError').textContent=e.message}
 }
 for(const el of document.querySelectorAll('#axCards input,#axCards select,#axDrive,#axContact,#axTest,#axActual,#axFault'))el.oninput=refresh
 route();refresh()
 save.onclick=()=>download('Axis-review.json',JSON.stringify(report,null,2),'application/json')
 apply.onclick=()=>{job=next;markDirty();editor();toast('Axes applied. Save the project.')}
}
