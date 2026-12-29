// The wizard only handles local files. No programmer transport or write commands.
const cdCaptures=['before','again','after','restored']
const cdPaths={
 0:'ISP · Confirm target voltage, reset access and clock source. Keep the original fuse record.',
 1:'Serial · Requires an installed loader, compatible reset vector and verified baud rate.',
 2:'SWD · Check the exact target reference, reset wiring and debug header on the schematic.',
 3:'USB boot ROM · Assembled Pico only. Verify the external flash and board revision.',
 4:'UART ROM · Assembled ESP32 application window only. Preserve partition and boot records separately.',
 7:'JTAG · Verify the exposed debug pins, adapter voltage, chain and device ID independently. No debug access is attempted.'
}
function cdPlan(p){
 const v=p.rehearsal?.board===p.board?fdrClean(p.rehearsal):fdrDefault(p)
 return {...v,reserve:p.embedded.boot}
}
function cdReview(p,raw,records){
 const v=fdrClean(raw)
 if(v.board!==p.board||p.embedded.board!==v.board)throw Error('Use the board selected in Build manager.')
 const d=fdrLayout(v),recipe=ebRecipe(p,p.embedded),files={},trail=[],extra=[],rows=[]
 const issues=fdrIssues(p,v)
 if(v.reserve!==recipe.config.boot)issues.push('Stage the new reserve and rebuild before comparing.')
 if(v.board==='STM32'&&v.reserve)issues.push('This STM32 build links at offset zero.')
 if(p.benchDesk?.plan?.unit&&p.benchDesk.plan.unit!==v.unit)issues.push('Controller setup has a different unit ID.')
 let report=null,info=[],previous='',first=null
 if(p.embedded.elf){
  report=ebInspect(recipe,Uint8Array.from(atob(p.embedded.elf),c=>c.charCodeAt(0)))
  if(!report.fit)issues.push('ELF exceeds the flash or RAM budget.')
  else if(v.reserve===recipe.config.boot)files.linked=report.image
 }else issues.push('Compile locally or inspect a matching ELF in Build manager.')
 for(const k of ['app','loader'])if(records[k])files[k]=records[k]
 for(const k of cdCaptures){
  const capture=records[k]
  if(!capture)continue
  if(!d.avr){files[k]=capture;continue}
  const {record,flash,eeprom}=capture
  if(record.unit!==v.unit||record.board!==v.board)throw Error('Remove captures belonging to another board or unit.')
  if(record.time<=previous)issues.push('Capture times must increase from baseline through recovery.')
  previous=record.time
  files[k]=flash
  trail.push([fdrSlots[k],record.time,record.sha256,...record.config.map(mcuHex)])
  const review=mcuReview(k==='after'?{...p,deployment:undefined}:p,capture)
  for(const message of review.issues)issues.push(fdrSlots[k]+' · '+message)
  if(k==='before'){
   first=capture;info=review.info
   const actual=record.config.map(n=>mcuHex(n).slice(2)).join('')
   if(v.expectedFuses&&v.expectedFuses!==actual)issues.push('Baseline fuse and lock bytes differ from the entered configuration.')
   if(!v.expectedFuses)extra.push('No independent fuse target entered. Only capture consistency was checked.')
   if(v.reserve&&v.reserve!==review.boot)issues.push('Fuse boot size differs from the planned reserve.')
   if(v.probe===1&&!review.bootReset)issues.push('Serial profile needs boot reset selected.')
   if(v.mode==='Fresh'&&!review.empty)issues.push('Fresh-chip EEPROM contains data.')
   if(v.reserve&&!review.bootReset)extra.push('Reset enters the application. Reserving boot space does not install or select a loader.')
   if(!(record.config[0]&128))extra.push('CKDIV8 is active. Verify effective CPU timing independently.')
  }else if(first){
   for(const [name,a,b] of [['EEPROM',first.eeprom,eeprom],['Fuses and lock',first.record.config,record.config]]){
    let count=0,offset
    for(let i=0;i<a.length;i++)if(a[i]!==b[i]){count++;offset??=i}
    const label=fdrSlots[k]+' · '+name
    if(count)issues.push(label+' changed at '+mcuHex(offset)+'.')
    rows.push([label,a.length,count,count?mcuHex(offset):'—',count?'Mismatch':'Match'])
   }
  }
 }
 const r=fdrReview(p,v,files)
 if(!d.avr)extra.push('Raw windows carry no device identity or timestamp. Confirm independent reads, order and unit externally.')
 return {v,d,files,report,info,trail,extra,expected:r.expected,checks:[...r.checks,...rows],issues:[...new Set([...issues,...r.issues])],source:recipe.key}
}
function cdFiles(p,v,records){
 const r=cdReview(p,v,records),bundle=fdrFiles(p,v,r.files)
 const status=r.issues.length?'HOLD · review incomplete or inconsistent':'File comparisons matched · engineering review required'
 const b=r.report
 const listing=[status,bldScope,cdPaths[v.probe],r.source+' · '+v.unit,r.d.scope,
  'Preserve both timestamped baseline files outside this report. Keep an independent vendor recovery procedure and validate it on an isolated spare.',
  'Compare recovery against the original, including unchanged EEPROM and fuses for AVR. This report contains no firmware or memory dumps.',
  ...r.issues,...r.extra]
 return {...bundle,'Start here.txt':listing.join('\n'),
  'Build.json':JSON.stringify({board:v.board,source:r.source,status,issues:r.issues,notes:r.extra,build:b?{flash:b.flash,ram:b.ram,crc:b.crc,fit:b.fit}:null},null,2),
  'Checks.csv':csvTable([['Region','Bytes','Differences','First offset','Result'],...r.checks]),
  'Configuration.csv':csvTable([['Observation','Value'],...r.info]),
  'Captures.csv':csvTable([['Stage','UTC','SHA-256','Low','High','Extended','Lock'],...r.trail])}
}
async function cdRead(p,v,key,file){
 const d=fdrLayout(v)
 if(!file.size||file.size>5000000)throw Error('Select a file of 1 byte to 5 MB.')
 if(key==='app')return fdrCandidate(p,v,new Uint8Array(await file.arrayBuffer()),file.name.split('.').pop().toUpperCase())
 if(d.avr&&cdCaptures.includes(key)){
  if(file.size>500000)throw Error('AVR backup exceeds 500 KB.')
  return mcuSeal(v.board,v.unit,JSON.parse(await file.text()),true)
 }
 const length=key==='loader'?v.reserve:d.capacity
 if(!length||file.size!==length)throw Error('Expected exactly '+length+' bytes.')
 return new Uint8Array(await file.arrayBuffer())
}
function cdStudio(p,apply,recovery=false){
 let v=cdPlan(p),records={},epoch=0
 const d=fdrProfile(p.board),el=k=>document.getElementById('cd'+k)
 const options=items=>items.map(([id,text])=>'<option value="'+id+'">'+esc(text)+'</option>').join('')
 const field=(key,label,items)=>'<label>'+label+(items?'<select id="cd'+key+'">'+options(items)+'</select>':'<input id="cd'+key+'" autocomplete="off">')+'</label>'
 const slots=['before','again','app','loader','after','restored']
 const format=k=>k==='app'?(d.avr?'HEX / BIN':imageTargets[p.board]?.[0]==='UF2'?'UF2 / BIN':'BIN'):k==='loader'?'BIN':d.avr?'AVR JSON':'BIN'
 show('Fresh chip wizard',`<section id="cdHome"><div class="spread"><strong>${esc(p.board)} · ${d.scope}</strong>
 <div class="row"><button id="rcToggle">Recovery studio</button><button id="rcZip" class="primary" hidden>Recovery report ZIP</button><button id="cdApply">Apply plan and build</button><button id="cdZip" class="primary">Review ZIP</button></div></div>
 <p>${bldScope} Changing the plan clears selected files. Save the project after applying. Export the review before closing.</p>
 <div id="rcHome" hidden></div><div id="cdMain" class="cdColumns"><div>
 <h3>1 · Identify the target</h3><div class="bxFields">
 ${field('mode','Condition',[['Fresh','Fresh chip'],['Update','Existing board']])}
 ${field('probe','Programmer',d.paths.map(n=>[n,probeChoices[n]]))}
 ${field('unit','Unit ID')}${field('identity',(d.avr?'Signature':'Part')+' · '+d.part)}
 ${field('volts','Reference · '+d.volts+' V')}${field('clock','Clock · '+d.mhz+' MHz')}
 ${field('reserve','Boot reserve',d.reserves.map(n=>[n,n+' bytes']))}
 ${d.avr?field('expectedFuses','Expected low / high / extended / lock · optional 8 hex digits'):''}</div>
 <p id="cdPath"></p><h3>2 · Check the compiled image</h3><div id="cdMap"></div><p id="cdBuild"></p>
 <p>Use Build manager to compile or import an ELF. Changing the boot reserve clears the compiled result. Reserve space alone cannot install a loader or alter fuses.</p>
 <div id="cdInfo"></div></div><div>
 <h3>3 · Compare independent files</h3>
 <p>${d.avr?'Use timestamped MCU bring-up JSON captures. The check expects unchanged fuses, lock and EEPROM.':'Use independent '+d.capacity+' byte binary windows from the same unit. Offsets are relative to the modeled window.'}</p>
 ${slots.map(k=>'<div class="cdSlot" id="cdRow'+k+'"><label>'+fdrSlots[k]+' · '+format(k)+'<input type="file" id="cdFile'+k+'"></label><button id="cdClear'+k+'">Clear</button></div>').join('')}
 <p id="cdNotice" role="alert"></p><h3>4 · Review recovery</h3>
 <div id="cdStatus" role="status"></div><div id="cdChecks"></div></div></div></section>`)
 const keys=['mode','probe','unit','identity','volts','clock','reserve']
 if(d.avr)keys.push('expectedFuses')
 const updateRecovery=rcPanel(p,()=>({v,records}))
 const notice=text=>{el('Notice').textContent=text}
 function draw(){
  updateRecovery()
  const layout=fdrLayout(v)
  el('Path').textContent=cdPaths[v.probe]
  el('Rowloader').hidden=!(v.mode==='Fresh'&&v.reserve)
  for(const k of slots)el('Clear'+k).disabled=!records[k]
  el('Apply').disabled=el('Zip').disabled=true
  for(const k of ['Info','Map','Checks','Build'])el(k).replaceChildren()
  try{
   const r=cdReview(p,v,records),b=r.report
   const used=b?.image.length||0
   el('Build').textContent=r.source+' · '+(b?'ELF · '+used+' B image · '+b.ram+' B static RAM · CRC32 '+b.crc:'No compiled ELF')
   const size=layout.end-layout.start
   el('Map').innerHTML='<div class="cdBar"><i style="width:'+Math.min(100,100*used/d.capacity)+'%"></i><b style="width:'+100*Math.max(0,size-used)/d.capacity+'%"></b></div>'+
    'Application · '+mcuHex(layout.start)+'–'+mcuHex(layout.end-1)+' · '+size+' B'+(v.reserve?'<br>Boot · '+mcuHex(layout.boot)+'–'+mcuHex(layout.boot+v.reserve-1)+' · '+v.reserve+' B':'')
   const table=rows=>'<table>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(String(x))+'</td>').join('')+'</tr>').join('')+'</table>'
   el('Info').innerHTML=r.info.length?'<h3>Original fuse configuration</h3>'+table(r.info):''
   el('Status').textContent=r.issues.length?'Hold · '+r.issues.length+' outstanding checks':'File comparisons matched · independent review required'
   el('Checks').innerHTML=table(r.checks.map(([name,n,count,offset,status])=>[name,status,count>0?count+' from '+offset:n+' B']))+
    [...r.issues,...r.extra].map(x=>'<p>'+esc(x)+'</p>').join('')
   el('Zip').disabled=false
   const staged={...p,embedded:{...p.embedded,boot:v.reserve}}
   el('Apply').disabled=(r.report?.fit===false&&v.reserve===p.embedded.boot)||fdrIssues(staged,v).length>0||v.board==='STM32'&&v.reserve!==0
  }catch(e){el('Status').textContent=e.message}
 }
 for(const k of keys){
  el(k).value=v[k]??''
  el(k).oninput=()=>{
   epoch++;records={}
   for(const id of slots)el('File'+id).value=''
   v={...v,[k]:['probe','reserve'].includes(k)?+el(k).value:el(k).value.trim()}
   if(k==='expectedFuses'){
    if(v[k])v[k]=v[k].toUpperCase()
    else delete v[k]
   }
   notice('');draw()
  }
 }
 for(const k of slots){
  const input=el('File'+k)
  let version=0
  el('Clear'+k).onclick=()=>{version++;input.value='';delete records[k];notice('');draw()}
  input.onchange=async()=>{
   const token=epoch,revision=++version,file=input.files[0]
   delete records[k];notice('');draw()
   if(!file)return
   try{
    const value=await cdRead(p,v,k,file)
    if(!input.isConnected||!modal.open||token!==epoch||revision!==version)return
    records[k]=value;draw()
   }catch(e){
    if(!input.isConnected||!modal.open||token!==epoch||revision!==version)return
    input.value='';notice(fdrSlots[k]+' · '+e.message);draw()
   }
  }
 }
 el('Zip').onclick=()=>safe(()=>download('Chip-review.zip',engineeringZip(cdFiles(p,v,records)),'application/zip'))
 el('Apply').onclick=()=>safe(()=>{
  if(!confirm('Apply this setup plan and draft sequence, pins and build settings? Selected evidence will be discarded. This does not authorize programming.'))return
  const embedded={...p.embedded,boot:v.reserve}
  if(embedded.boot!==p.embedded.boot)delete embedded.elf
  apply(validate({...p,embedded,rehearsal:fdrClean(v)}));modal.close()
 })
 draw()
 if(recovery)el('Home').querySelector('#rcToggle').click()
}
