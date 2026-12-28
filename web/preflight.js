// Offline observations only. No programmer transport or device commands.
const chipProfiles={
 [unoTarget]:['ATmega328P','AVR ISP','1E950F'],
 'Nano Classic · ATmega328P':['ATmega328P','AVR ISP','1E950F'],
 'Mega 2560':['ATmega2560','AVR ISP','1E9801'],
 RP2040:['RP2040','SWD or USB boot ROM on assembled Pico'],
 'Pico W':['RP2040','SWD or USB boot ROM on assembled Pico W'],
 ESP32:['ESP32-WROOM-32','Module boot ROM · verify module variant'],
 STM32:['STM32F103C8','SWD · verify device density'],
 PIC:['PIC16F887','ICSP · verify programming voltage requirements'],
 Teensy:['Teensy 4.1','Vendor bootloader · assembled board only']
}
const setupStages=[
 'Compare the exact part, board revision and programming interface with manufacturer documents.',
 'Review power, isolation, signal directions and independent stop circuits with a qualified technician.',
 'Check the build target, clock source, pin map, recovery plan and firmware source.',
 'Document isolated bench findings and unresolved faults before requesting a machine review.'
]
const voltageFields=[
 ['high','Controller guaranteed output high minimum'],
 ['threshold','Drive input high threshold'],
 ['peak','Maximum return signal at MCU input'],
 ['rating','MCU input operating maximum']
]
function blankPrep(){
 return {target:'',identity:'',build:'',revision:'',high:'',threshold:'',peak:'',rating:'',key:'',done:0,notes:''}
}
function cleanPrep(raw){
 const c=blankPrep()
 for(const k of Object.keys(c)){
  const v=raw?.[k]
  if(k==='done'){
   if(!Number.isInteger(v)||v<0||v>setupStages.length)throw Error('Invalid setup stage')
  }else if(typeof v!=='string'||v.length>(k==='key'?24000:k==='notes'?800:100))throw Error('Invalid chip setup field')
  c[k]=v
 }
 if(raw.plan!==undefined)c.plan=cleanPlan(raw.plan)
 if(c.target&&!Object.hasOwn(chipProfiles,c.target))throw Error('Unknown build target')
 return c
}
function prepKey(p,c){
 const {key,done,notes,...values}=cleanPrep(c)
 return JSON.stringify([p.id,p.make,p.manual,p.drives,rackKey(p,p.expansion||emptyRack()),values])
}
function prepAudit(p,raw){
 const c=cleanPrep(raw),[part,link,signature]=chipProfiles[p.board],issues=[]
 const logic=platforms[p.board][1]
 if(c.target!==p.board)issues.push('Select a firmware build targeting '+p.board+'.')
 const id=c.identity.trim().toUpperCase()
 if(signature?id.replace(/^0X/,'').replace(/[\s:-]/g,'')!==signature:id!==part.toUpperCase())
  issues.push('Check the observed '+(signature?'device signature':'part or module marking')+' against '+(signature||part)+'.')
 for(const [k,field,label] of [['build','firmware','Firmware build'],['revision','revision','Board revision']]){
  if(!p[field].trim())issues.push(label+' missing in Equipment record.')
  else if(c[k].trim()!==p[field].trim())issues.push(label+' differs from Equipment record.')
 }
 const values=voltageFields.map(([k])=>Number(c[k]))
 if(!values.every((v,i)=>/^(?:\d+\.?\d*|\.\d+)$/.test(c[voltageFields[i][0]].trim())&&v>0&&v<=60))
  issues.push('Enter four positive signal ratings up to 60 V from the datasheets.')
 else{
  const [high,threshold,peak,rating]=values
  if(high>logic)issues.push('Output high exceeds the board logic supply.')
  if(high<=threshold)issues.push('No positive drive input high margin. Review the interface.')
  if(peak>Math.min(rating,logic))issues.push('Return signal exceeds the entered operating limit or nominal logic rail. Review isolation and level conversion.')
 }
 let pins=[]
 try{
  const a=auditRack(p,p.expansion||emptyRack())
  pins=a.d.keys.map(k=>k+' · '+a.d.map[k])
  issues.push(...a.issues,...a.advice.filter(s=>!s.includes('missing from the equipment record')))
  if(p.layoutPlan)issues.push(...layoutPlan(p,p.layoutPlan).issues)
 }catch(e){issues.push(e.message)}
 if(p.controller.startsWith('GRBL')&&signature!=='1E950F')issues.push('The standard AVR GRBL pin profile here targets ATmega328P only.')
 if(c.plan)issues.push(...programmingPlan(p,c.plan).issues)
 const stale=c.key!==prepKey(p,c)
 return {issues:[...new Set(issues)],pins,part,link,signature,logic,stale,done:stale?0:c.done}
}
function prepText(p,c,image){
 const a=prepAudit(p,c)
 return ['Omega CNC Studio · chip preparation',p.machineModel||p.name,p.board+' · '+a.logic+' V logic',a.link,
 'Observed ID · '+c.identity,'Declared target · '+c.target,'Board revision · '+(c.revision||'unknown')+' / recorded '+(p.revision||'unknown'),
 'Build · '+(c.build||'unknown')+' / recorded '+(p.firmware||'unknown'),'Controller · '+p.controller,
 ...voltageFields.map(([k,title])=>title+' · '+(c[k]?c[k]+' V':'unknown')),
 ...(c.plan?['Programming plan',...Object.entries(planLabels).map(([k,v])=>v+' · '+(c.plan[k]||'unknown')),...programmingPlan(p,c.plan).registers.map(r=>r.id+' · '+r.planned+' · '+(r.observed??'unknown')+' · '+r.state)]:[]),
 'Base signals',...a.pins,'File inspection',image||'No image attached',
 'Open findings · '+a.issues.length,...a.issues,'Manual review',
 ...setupStages.map((s,i)=>(i<a.done?'Recorded':'Pending')+' · '+s),c.notes,
 'Offline observations only. No hardware verification, programming or motion authorization.',
 ...(p.grblSetup?['Saved GRBL worksheet · reconcile with current equipment before use',setupReport(p.grblSetup)]:[])].join('\n')
}
function prepView(){
 if(!Object.hasOwn(chipProfiles,job.board))return '<p>Select a controller in Electronics &amp; firmware first.</p>'
 const [part,link,signature]=chipProfiles[job.board],spec=imageTargets[job.board]
 const field=(k,title)=>'<label>'+title+'<input id="prep_'+k+'" maxlength="100"></label>'
 return '<div class="spread"><h2>Chip setup</h2><button id="prepExport">Setup report</button></div>'+
 '<p>Offline review for '+esc(job.board)+' · '+part+' · '+link+'. Use a separate, isolated fixture. No power, flash or motion commands are sent.</p>'+
 planPanel(job)+
 '<div id="prepGrid"><div class="panel"><h3>1 · Identify the target</h3><label>Firmware target from build documentation<select id="prep_target"><option value="">Choose target</option>'+Object.keys(chipProfiles).map(k=>'<option>'+esc(k)+'</option>').join('')+'</select></label>'+
 field('identity',signature?'Observed AVR signature · expected '+signature:'Observed part or module marking')+field('revision','Physical board revision')+field('build','Firmware build ID')+
 '<h3>2 · Check signal levels</h3><p>Volts at the controller and drive pins. Check low levels, current, timing and transients separately.</p>'+
 voltageFields.map(([k,title])=>field(k,title+' · V')).join('')+'</div>'+
 '<div class="panel"><h3>3 · Inspect a local build</h3>'+
 (spec?'<label>Optional '+spec[0]+' file · report only<input type="file" id="prepImage" accept=".'+spec[0].toLowerCase()+'"></label><label>Optional independent readback · same format<input type="file" id="prepCopy" accept=".'+spec[0].toLowerCase()+'"></label><p>Compares addressed bytes only. Extra data is reported. Files remain local and are excluded from saved projects.</p>':'<p>External vendor inspection required for this platform.</p>')+
 '<p id="prepResult"></p><h3>4 · Review findings</h3><div id="prepFindings"></div><p>Record manual reviews in order. Findings remain open until resolved. Changing setup inputs resets progress. Reviews apply to the declared configuration only. Inspect each file separately.</p><div id="prepSteps"></div><div id="bp_checks"></div>'+
 '<label>Bench notes<textarea id="prep_notes" maxlength="800"></textarea></label><button class="primary" id="prepApply">Apply setup</button><p>Apply before leaving, then save the project. File inspection stays in the current report only.</p></div></div>'
}
function startPrep(){
 if(!$('#prepGrid'))return
 const p=job,c=cleanPrep(p.preparation||blankPrep()),file=$('#prepImage'),out=$('#prepResult'),save=$('#prepExport')
 const copy=$('#prepCopy'),report=$('#bp_export')
 let image='',generation=0,evidence=null
 bindPlan(p,c,render)
 report.onclick=()=>safe(()=>download('Programming-review.json',JSON.stringify(planReport(p,c,evidence),null,2),'application/json'))
 function render(){
  const a=prepAudit(p,c)
  renderPlan(p,c,a,evidence)
  c.done=a.done;c.key=prepKey(p,c)
  $('#prepFindings').innerHTML='<b>'+a.issues.length+' open findings · '+a.done+' of 4 reviews recorded</b>'+a.issues.map(s=>'<p class="note">'+esc(s)+'</p>').join('')
  const steps=$('#prepSteps')
  steps.innerHTML=setupStages.map((s,i)=>'<label><input type="checkbox" '+(i<c.done?'checked':i>c.done?'disabled':'')+'> '+s+'</label>').join('')
  steps.querySelectorAll('input').forEach((el,i)=>el.onchange=()=>{c.done=i+Number(el.checked);render()})
 }
 for(const k of Object.keys(c)){
  const el=$('#prep_'+k)
  if(el){
   el.value=c[k]
   el.oninput=()=>{
    c[k]=el.value
    if(file&&['target','build','identity','revision'].includes(k)){
     generation++;image=out.textContent=file.value=copy.value='';evidence=null;save.disabled=report.disabled=false
    }
    render()
   }
  }
 }
 if(file)file.onchange=copy.onchange=async()=>{
  const ticket=++generation,f=file.files[0]
  evidence=null
  image=out.textContent='';save.disabled=report.disabled=!!f
  render()
  if(!f)return
  try{
   if(f.size>5e6)throw Error('File exceeds 5 MB')
   const bytes=new Uint8Array(await f.arrayBuffer()),r=imageReview(p.board,bytes)
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
   const g=copy.files[0]
   if(g&&g.size>5e6)throw Error('Readback exceeds 5 MB')
   const other=g?new Uint8Array(await g.arrayBuffer()):null
   if(ticket!==generation)return
   evidence={sha256:hash,match:false,warnings:r.warnings}
   if(other)Object.assign(evidence,compareImages(p.board,bytes,other))
   image=f.name+' · '+r.format+' · '+r.size+' data bytes · SHA-256 '+hash+' · '+(r.warnings.length?r.warnings.join(' ')+' ':'')+'Target and authenticity unverified.'
   if(other)image+=' · '+(evidence.match?'Addressed bytes match':'Readback differs')+' · '+evidence.missing+' missing · '+evidence.different+' different · '+evidence.extra+' extra'+(evidence.first===null?'':' · first offset '+evidence.first)
  }catch(e){if(ticket===generation){evidence=null;image='Inspection failed · '+e.message}}
  if(ticket===generation){out.textContent=image;save.disabled=report.disabled=false;render()}
 }
 save.onclick=()=>safe(()=>download('Chip-setup.txt',prepText(p,c,image)))
 $('#prepApply').onclick=()=>safe(()=>{
  job=validate({...p,preparation:c});markDirty();toast('Setup applied. Save your project.')
 })
 render()
}
