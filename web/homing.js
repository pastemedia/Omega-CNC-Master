// Offline limit harness. No transport or drive commands.
const homeFaults=['Normal','Active at start','No contact','Fails to release','Missed latch','Stop during seek']
function homeDefaults(p){
 const sheet=p[axisMode(p)]
 return design(p).axes.map((axis,i)=>({
  negative:sheet?.rows[i]?.negative??true,seek:300,latch:60,clearance:2,distance:10,budget:15
 }))
}
function cleanHome(p,rows){
 if(!Array.isArray(rows)||rows.length!==p.axes)throw Error('Review the homing axis count')
 return rows.map((r,i)=>{
  const bad=()=>Error('XYZAB'[i]+' · Use positive rates and distances from 0.01 to 100000. Latch must be slower than seek.')
  if(!r||typeof r.negative!=='boolean')throw bad()
  const {negative,seek,latch,clearance,distance,budget}=r
  if(![seek,latch,clearance,distance,budget].every(v=>Number.isFinite(v)&&v>=.01&&v<=100000)||latch>=seek)throw bad()
  return {negative,seek,latch,clearance,distance,budget}
 })
}
function homeTrial(p,axisIndex,fault=0){
 const d=checkedDesign(p),axis=d.axes[axisIndex],pin=d.map[axis+'_LIMIT']
 const {negative,seek,latch,clearance,distance,budget}=cleanHome(p,p.homing)[axisIndex]
 const direction=negative?-1:1,active=p.limitType===switchTypes[0]?'High':'Low',idle=active==='High'?'Low':'High'
 const trace=[]
 let ms=0,position=0
 function phase(name,travel,rate,level){
  position+=travel*direction
  ms+=Math.abs(travel)*60000/rate
  trace.push({name,ms:Math.round(ms),position:fmt(position),level})
 }
 const finish=error=>({axis,pin,active,scenario:homeFaults[fault],trace,error,complete:!error})
 phase('Check',0,seek,fault===1?active:idle)
 if(fault===1)return finish('Input already active. Check polarity and contact state.')
 const hit=fault!==2&&distance<=budget
 const path=hit?distance:budget
 if(fault===5){
  phase('Stop',path/2,seek,idle)
  return finish('Virtual stop latched. Review the stop circuit independently.')
 }
 phase('Seek',path,seek,hit?active:idle)
 if(!hit)return finish('Search budget exhausted. Check the input and direction.')
 phase('Release',-clearance,seek,fault===3?active:idle)
 if(fault===3)return finish('Input stayed active. Check release clearance and wiring.')
 if(clearance>budget||fault===4){
  phase('Latch timeout',budget,latch,idle)
  return finish('No second contact within budget. Review switch repeatability.')
 }
 phase('Latch',clearance,latch,active)
 phase('Park',-clearance,latch,idle)
 return finish(null)
}
function homeReview(p){
 const d=checkedDesign(p),sheet=p[axisMode(p)],issues=[]
 if(fixedAxisPins(p)&&p.axes>3)issues.push('The standard GRBL map supports at most three axes here.')
 const tests=d.axes.map((axis,i)=>{
  const r=p.homing[i],s=sheet?.rows[i]
  if(s&&(r.negative!==s.negative||r.seek>s.rate||Math.max(r.distance,r.clearance,r.budget)>s.travel))
   issues.push(axis+' · Check direction, rate and travel against Axis setup.')
  const runs=homeFaults.map((_,j)=>homeTrial(p,i,j))
  if(!runs[0].complete)issues.push(axis+' · '+runs[0].error)
  return runs
 })
 if(fixedAxisPins(p)&&d.keys.some(k=>grblMap[k]!==d.map[k]))issues.push('Restore the fixed GRBL map.')
 if(p.components){
  if(p.components.rows.length!==p.axes||p.components.rows.some(row=>row.active!==tests[0][0].active))
   issues.push('Reconcile limit levels and axis count in Driver & sensor setup.')
 }
 return {tests,issues}
}
// ATmega328P, external bias required. Only the dedicated PB5 LED is driven.
// SBIC/SBIS skips the branch for an inactive sample. Both exits restart polling.
function limitBuild(p){
 if(![unoTarget,'Nano Classic · ATmega328P'].includes(p.board))throw Error('Indicator compilation requires an ATmega328P profile')
 const d=checkedDesign(p),high=p.limitType===switchTypes[0]
 const review=homeReview(p)
 if(review.issues.length)throw Error(review.issues[0])
 const words=[0x9a25],source=['; Isolated ATmega328P fixture only. Externally bias all inputs. PB5 LED only.','.text','    sbi 4,5','sample:']
 const jump=target=>0xc000|((target-words.length-1)&4095)
 const lit=1+2*p.axes+2
 for(const a of d.axes){
  const pin=d.map[a+'_LIMIT'],n=Number(pin.slice(1))
  const addr=pin.startsWith('A')?6:n<8?9:3,bit=n%8
  words.push((high?0x9900:0x9b00)|(addr<<3)|bit)
  words.push(jump(lit))
  source.push('    '+(high?'sbic':'sbis')+' '+addr+','+bit+' ; '+a+' '+pin,'    rjmp lit')
 }
 words.push(0x982d);words.push(jump(1))
 words.push(0x9a2d);words.push(jump(1))
 source.push('    cbi 5,5','    rjmp sample','lit:','    sbi 5,5','    rjmp sample','')
 const hex=benchHex(words),image=imageReview(p.board,new TextEncoder().encode(hex))
 return {asm:source.join('\n'),hex,image}
}
function homeFiles(p,includeImage=false){
 const review=homeReview(p)
 const notes=cellBoard(p)
 if(p.components)try{notes.push(...componentReview(p,p.components).issues)}catch(e){notes.push(e.message)}
 else notes.push('Driver ratings not reviewed.')
 const files={
  'Harness.csv':pinCSV(configPins(p)),
  'OmegaVirtual.ino':virtualSketch(p),
  'Homing.json':JSON.stringify({scope:'Virtual axes only. No motion commands.',board:p.board,drive:p.driverType,contact:p.limitType,rows:p.homing,...review},null,2),
  'Review.txt':[p.board+' · '+chipProfiles[p.board].slice(0,2).join(' · '),
   'Review the exact variant, supply, reset, clock, programmer and recovery procedure against manufacturer documentation.',
   'Keep machine loads disconnected. Preserve any existing memory and settings before external programming.',
   'The sketch uses serial simulation only. Distances are illustrative. No controller motion or commissioning approval.',
   'If included, the HEX is for an isolated blank ATmega328P, reset at address zero, externally biased inputs and a current-limited PB5 LED. No internal pull-ups.',
   'If identity, voltage or read-back differs, stop. Preserve the log and original backup. Verify target selection and wiring before vendor-guided recovery. Never guess fuse settings.',
   ...review.issues,...notes].join('\r\n')
 }
 if(includeImage){
  const build=limitBuild(p)
  files['Indicator.S']=build.asm
  files['Indicator.hex']=build.hex
 }
 return files
}
function homeView(){
 return `<div class="spread"><h2>Controller wizard · ${esc(job.board)}</h2><div class="row">
 <button id="hwZip">Review ZIP</button><button class="primary" id="hwApply">Apply setup</button></div></div>
 <div class="hwGrid"><div class="panel"><h3>1 &nbsp; Drive and switch</h3>
 <div class="fields"><label>Drive interface<select id="hwDrive"></select></label><label>Contact with pull-up<select id="hwContact"></select></label></div>
 <h3>2 &nbsp; Harness · J1</h3><div id="hwPins"></div>
 <p id="hwHint"></p><button id="hwDefault">Restore profile pins</button>
 <p>Apply changes and save before switching tabs. Review drive ratings and sensor conditioning after changes.</p></div>
 <div class="panel"><div class="spread"><h3>3 &nbsp; Virtual homing</h3><div id="hwAxes" class="row"></div></div>
 <div id="hwFields" class="fields"></div>
 <label>Test scenario<select id="hwFault"></select></label>
 <div id="hwTrace"></div><p id="hwResult" role="status"></p>
 <p>One axis at constant speed. Time excludes acceleration and debounce. Each search has its own budget. No movement commands.</p></div></div>
 <div class="panel"><div class="spread"><h3>4 &nbsp; Fresh chip and recovery</h3><div class="row">
 <button onclick="tab=20;editor()">Driver ratings</button><button onclick="tab=15;editor()">Motherboard</button><button onclick="tab=16;editor()">Chip setup</button></div></div>
 <p id="hwNotes"></p>
 <div id="hwBench"><p>Optional ATmega328P switch indicator. Dedicated blank fixture only, no bootloader, reset at zero. Externally bias every limit input. The indicator lights for any active limit. Only PB5 drives a current-limited LED. Disconnect all machine loads.</p>
 <label class="row"><input id="hwConfirm" type="checkbox"> I understand this image is only for an isolated blank test fixture.</label>
 <div class="row"><button id="hwBuild">Compile indicator ZIP</button><button id="hwRead">Compare external HEX read-back</button><input id="hwFile" hidden type="file" accept=".hex"></div>
 <p id="hwImage" role="status"></p></div>
 <p>Check identity and supplies first. Preserve original memory and settings. If comparison fails, stop and review the programmer log and vendor recovery procedure. No automatic flashing or fuse changes.</p></div>`
}
function startHome(){
 const el=k=>$('#hw'+k),base=job
 let index=0,pins=base.ioMap.slice(),rows=cleanHome(base,base.homing||homeDefaults(base)),draft=null
 const opts=(list,value)=>list.map(v=>'<option '+(v===value?'selected':'')+'>'+esc(v)+'</option>').join('')
 el('Drive').innerHTML=opts(driveTypes,base.driverType)
 el('Contact').innerHTML=opts(switchTypes,base.limitType)
 el('Fault').innerHTML=opts(homeFaults,homeFaults[0])
 const avr=[unoTarget,'Nano Classic · ATmega328P'].includes(base.board)
 el('Bench').hidden=!avr
 const sheet=base[axisMode(base)]
 el('Drive').disabled=el('Contact').disabled=!!sheet
 el('Hint').textContent=(fixedAxisPins(base)?'Fixed GRBL pinout.':'Choose a pin to swap assignments.')+(sheet?' Change drive and contact in Axis setup.':'')
 function harness(){
  const d=design({...base,ioMap:pins})
  el('Pins').innerHTML=d.keys.map((key,i)=>`<label><span>J1.${i+1} · ${key}</span><select aria-label="${key}" ${fixedAxisPins(base)?'disabled':''}>${opts(d.pool,d.pins[i])}</select></label>`).join('')
  el('Pins').querySelectorAll('select').forEach((input,i)=>input.onchange=()=>{
   pins=d.pins.slice()
   const j=pins.indexOf(input.value)
   if(j>=0)pins[j]=pins[i]
   pins[i]=input.value
   harness();render()
  })
 }
 el('Default').onclick=()=>{
  if(fixedAxisPins(base)&&base.axes>3)return toast('Choose a two or three axis profile for standard GRBL.')
  pins=fixedAxisPins(base)?signals(base).map(k=>grblMap[k]):[]
  harness();render()
 }
 function fields(){
  const r=rows[index]
  el('Axes').innerHTML=design(base).axes.map((a,i)=>'<button class="'+(i===index?'primary':'')+'">'+a+'</button>').join('')
  Array.from(el('Axes').children).forEach((b,i)=>b.onclick=()=>{index=i;fields();render()})
  el('Fields').innerHTML='<label>Seek direction<select>'+opts(['Negative','Positive'],r.negative?'Negative':'Positive')+'</select></label>'+
   Object.entries({seek:'Seek · mm/min',latch:'Latch · mm/min',clearance:'Pull-off · mm',distance:'Switch distance · mm',budget:'Search budget · mm'}).map(([k,name])=>`<label>${name}<input type="number" min="0.01" step="any" data-key="${k}" value="${Number.isFinite(r[k])?r[k]:''}"></label>`).join('')
  el('Fields').querySelector('select').onchange=e=>{r.negative=e.target.selectedIndex===0;render()}
  el('Fields').querySelectorAll('input').forEach(f=>f.oninput=()=>{r[f.dataset.key]=f.valueAsNumber;render()})
 }
 function render(){
  draft=null
  el('Pins').querySelectorAll('label').forEach((label,i)=>label.classList.toggle('hwSelected',signals(base)[i].startsWith('XYZAB'[index]+'_')))
  el('Confirm').checked=false
  el('Trace').innerHTML=''
  el('Image').textContent=''
  el('Notes').textContent=''
  el('Build').disabled=el('Read').disabled=true
  try{
   const driverType=el('Drive').value,limitType=el('Contact').value
   const changed=driverType!==base.driverType||limitType!==base.limitType
   const p=validate({...base,ioMap:pins,driverType,limitType,homing:rows,partCosts:changed?[0,0,0,0,0]:base.partCosts})
   const report=homeReview(p),run=report.tests[index][el('Fault').selectedIndex]
   el('Trace').innerHTML='<table><thead><tr><th>Phase</th><th>Elapsed ms</th><th>'+run.axis+' · mm</th><th>'+esc(run.pin)+'</th></tr></thead><tbody>'+
    run.trace.map(t=>'<tr><td>'+t.name+'</td><td>'+t.ms+'</td><td>'+t.position+'</td><td>'+t.level+'</td></tr>').join('')+'</tbody></table>'
   el('Result').textContent=[run.error||'Simulation complete · '+run.axis+' active '+run.active,...report.issues].join(' · ')
   el('Result').className=run.error||report.issues.length?'hwWarn':''
   const driveNotes=p.components?.rows.length===p.axes?componentReview(p,p.components).issues:['Open Driver ratings to review supply voltage and pulse timing.']
   el('Notes').textContent=[...driveNotes,chipProfiles[p.board][0],chipProfiles[p.board][1],...cellBoard(p),changed?'Changing the interface resets component prices.':''].filter(Boolean).join(' · ')
   if(avr&&!report.issues.length){
    const build=limitBuild(p)
    el('Read').disabled=false
    el('Image').textContent=build.image.size+' bytes · Intel HEX checksum and address range verified. Compare against a read-back from an external programmer.'
   }else if(avr)el('Image').textContent='Resolve the setup issues before compiling.'
   draft=p
  }catch(e){el('Result').textContent=e.message;el('Result').className='hwWarn'}
  el('Apply').disabled=el('Zip').disabled=!draft
 }
 el('Confirm').onchange=()=>{el('Build').disabled=!el('Confirm').checked||el('Read').disabled}
 el('Drive').onchange=el('Contact').onchange=el('Fault').onchange=render
 el('Read').onclick=()=>el('File').click()
 el('File').onchange=async()=>{
  const file=el('File').files[0],p=draft
  if(!file)return
  el('File').value=''
  try{
   if(file.size>5000000)throw Error('Choose a HEX file under 5 MB')
   const bytes=new Uint8Array(await file.arrayBuffer())
   if(draft!==p)return
   const diff=compareImages(p.board,new TextEncoder().encode(limitBuild(p).hex),bytes)
   el('Image').textContent=diff.match?'Identical image bytes. This does not verify the physical target.':'Stop · missing '+diff.missing+' · different '+diff.different+' · extra '+diff.extra+' · first address '+diff.first
  }catch(e){if(draft===p)el('Image').textContent=e.message}
 }
 for(const k of ['Build','Zip'])el(k).onclick=()=>safe(()=>{
  const binary=k==='Build'
  if(binary&&!el('Confirm').checked)return
  download(binary?'Isolated-Indicator.zip':'Controller-review.zip',engineeringZip(homeFiles(draft,binary)),'application/zip')
 })
 el('Apply').onclick=()=>{job=draft;markDirty();editor();toast('Controller setup applied. Save the project.')}
 harness();fields();render()
}
