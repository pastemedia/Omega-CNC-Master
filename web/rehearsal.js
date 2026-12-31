// Reconstruct a proposed flash window in RAM. Imports stay outside saved projects.
const fdrScope='Offline comparison only. No device access, erase, fuse changes or programming. Matching bytes cannot establish image authenticity, correct startup or safe machine operation.'
const fdrSlots={before:'Original backup',again:'Second baseline',app:'Application',loader:'Boot section',after:'Deployment readback',restored:'Recovery readback'}
const fdrCases=['Matching files','Unstable backup','Application mismatch','Recovery mismatch','Protected region changed']
function fdrProfile(board){
 if(!Object.hasOwn(ebTargets,board))throw Error('Select a supported AVR, STM32, RP2040 or ESP32 controller.')
 const avr=deploySizes(board).length>0
 const [paths,mhz]=boardPaths[board],part=chipProfiles[board][2]||chipProfiles[board][0]
 return {avr,paths,mhz,part,volts:platforms[board][1],capacity:avr?imageTargets[board][1]:mtChips[board].flash,
  reserves:avr?deploySizes(board):board==='STM32'?[0,8192,16384]:[0],
  page:avr?board==='Mega 2560'?256:128:board==='STM32'?1024:4096,
  scope:board==='ESP32'?'1 MiB application window only':board==='STM32'?'64 KiB flash · boot at start':avr?'AVR flash · boot at end':'2 MiB external flash'}
}
function fdrDefault(p){
 const board=p.board,d=fdrProfile(board),plan=p.deployment?.board===board?p.deployment:null
 return {board,unit:plan?.unit||p.workspace?.journey?.unit||'',mode:plan?.mode==='blank'||!plan&&p.workspace?.journey?.path===0?'Fresh':'Update',probe:d.paths[0],
  reserve:plan?.boot??(d.avr?imageTargets[board][2]:0),identity:'',volts:'',clock:''}
}
function fdrClean(raw){
 if(typeof raw?.board!=='string')throw Error('Select a controller.')
 const {board,unit,mode,probe,reserve,identity,volts,clock}=raw,d=fdrProfile(board)
 if(!['Fresh','Update'].includes(mode)||!Number.isInteger(probe)||!probeChoices[probe]||!d.reserves.includes(reserve)||
    typeof unit!=='string'||!/^[A-Za-z0-9._-]{0,48}$/.test(unit)||typeof identity!=='string'||identity.length>64||/[\x00-\x1f]/.test(identity)||
    ![volts,clock].every(n=>typeof n==='string'&&n.length<16&&(!n||/^\d+(\.\d+)?$/.test(n))))throw Error('Check unit ID, interface, reserve, part, voltage and clock.')
 const expected=raw.expectedFuses
 if(expected!==undefined&&(!d.avr||typeof expected!=='string'||!/^[0-9A-F]{8}$/.test(expected)))throw Error('Expected four fuse and lock bytes as eight hex digits.')
 return {board,unit,mode,probe,reserve,identity:identity.trim(),volts,clock,...(expected===undefined?{}:{expectedFuses:expected})}
}
function fdrIssues(p,v){
 const d=fdrProfile(v.board),issues=[]
 if(p.board!==v.board)issues.push('Controller changed. Reset the plan.')
 if(!/^[A-Za-z0-9]/.test(v.unit))issues.push('Enter a unit ID starting with a letter or digit.')
 if(!d.paths.includes(v.probe))issues.push('Compatible interface · '+d.paths.map(i=>probeChoices[i]).join(' or '))
 if(v.probe===1&&(v.mode==='Fresh'||!v.reserve))issues.push('Serial upload requires an existing AVR bootloader.')
 if(v.mode==='Fresh'&&v.probe===3)issues.push('The USB profile requires an assembled Pico. Review SWD for bare parts.')
 if(v.mode==='Fresh'&&v.board==='ESP32')issues.push('This ESP32 profile models an assembled module application window only.')
 const id=v.identity.toUpperCase()
 if((d.avr?id.replace(/^0X/,'').replace(/[ :\-]/g,''):id)!==d.part.toUpperCase())issues.push('Confirm '+(d.avr?'signature ':'part ')+d.part+'.')
 if(+v.volts!==d.volts)issues.push('Programmer logic reference must match '+d.volts+' V.')
 if(+v.clock!==d.mhz)issues.push('Check the hardware clock reference against '+d.mhz+' MHz.')
 if(p.deployment&&(p.deployment.board!==v.board||p.deployment.unit!==v.unit||p.deployment.boot!==v.reserve||
   (p.deployment.mode==='blank')!==(v.mode==='Fresh')))issues.push('Reconcile the AVR deployment plan, unit and boot boundary.')
 if(p.embedded&&(p.embedded.board!==v.board||d.avr&&p.embedded.boot!==v.reserve))issues.push('Applied build profile and deployment layout differ.')
 return issues
}
function fdrLayout(v){
 const d=fdrProfile(v.board),start=d.avr?0:v.reserve,end=d.avr?d.capacity-v.reserve:d.capacity
 return {...d,start,end,boot:d.avr?end:0}
}
function fdrCandidate(p,v,bytes,kind){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>5000000)throw Error('Choose a nonempty file up to 5 MB.')
 const d=fdrLayout(v)
 let image=bytes
 if(kind==='HEX'&&d.avr)image=deployImage(v.board,bytes)
 else if(kind==='UF2'&&imageTargets[v.board]?.[0]==='UF2'){
  const memory=new Uint8Array(d.capacity)
  const r=imageReview(v.board,bytes,(at,chunk)=>memory.set(chunk,at))
  if(r.first!==0||r.last+1!==r.size)throw Error('Use a contiguous UF2 from offset zero.')
  image=memory.slice(0,r.size)
 }else if(kind==='ELF'){
  if(!p.embedded||p.board!==v.board||d.start)throw Error('Apply a matching build profile with a zero application offset.')
  const report=ebInspect(ebRecipe(p,p.embedded),bytes)
  if(!report.fit)throw Error('Build exceeds the memory budget.')
  image=report.image
 }else if(kind!=='BIN')throw Error('Image format is incompatible with this profile.')
 if(image.length>d.end-d.start||image.length<2||d.avr&&image.length%2||image[0]===255&&image[1]===255)
  throw Error('Check application size, entry bytes and boot boundary.')
 return image
}
function fdrReview(p,raw,files){
 const v=fdrClean(raw),d=fdrLayout(v),issues=fdrIssues(p,v)
 const {before,again,app,loader,after,restored,linked}=files
 const fresh=v.mode==='Fresh'
 for(const [key,label] of Object.entries(fdrSlots)){
  const bytes=files[key]
  if(key==='loader'&&!(fresh&&v.reserve)){
   if(bytes)throw Error('Remove the boot image for this layout.')
   continue
  }
  if(!bytes){issues.push('Missing · '+label);continue}
  if(!(bytes instanceof Uint8Array))throw Error('Expected binary data.')
  if(key==='app')fdrCandidate(p,v,bytes,'BIN')
  else if(bytes.length!==(key==='loader'?v.reserve:d.capacity))throw Error(label+' · expected '+(key==='loader'?v.reserve:d.capacity)+' bytes.')
 }
 if(linked){
  fdrCandidate(p,v,linked,'BIN')
  if(!app)issues.push('Select an application to compare with the applied build.')
 }
 if(fresh&&before?.some(n=>n!==255))issues.push('Fresh-chip baseline contains programmed bytes.')
 if(v.reserve){
  const entry=fresh?loader:before?.subarray(d.boot,d.boot+2)
  if(entry&&entry[0]===255&&entry[1]===255)issues.push('Boot entry is erased.')
 }
 let expected=null
 if(before&&app&&(!fresh||!v.reserve||loader)){
  expected=before.slice()
  expected.fill(255,d.start,d.end)
  expected.set(app,d.start)
  if(loader)expected.set(loader,d.boot)
 }
 const pages=[],checks=[]
 function compare(label,a,b,start=0,end=d.capacity){
  let first=null,count=null
  if(a&&b){
   count=0
   for(let base=start;base<end;base+=d.page){
    let n=0,at
    for(let i=base;i<Math.min(end,base+d.page);i++)if(a[i]!==b[i]){n++;at??=i}
    if(n){first??=at;count+=n;pages.push([label,mcuHex(base),n,mcuHex(at),mcuHex(a[at]),mcuHex(b[at])])}
   }
   if(count)issues.push(label+' · '+count+(count===1?' different byte at ':' different bytes from ')+mcuHex(first))
  }
  checks.push([label,end-start,count??'—',first===null?'—':mcuHex(first),count===null?'Pending':count?'Mismatch':'Match'])
 }
 if(linked&&app){
  const size=Math.max(linked.length,app.length)
  if(linked.length!==app.length){
   checks.push(['Linked build',size,'—',mcuHex(Math.min(linked.length,app.length)),'Length mismatch'])
   issues.push('Application length differs from the linked build.')
  }else compare('Linked build',linked,app,0,size)
 }
 compare('Backup repeatability',before,again)
 compare('Application',expected,after,d.start,d.end)
 if(v.reserve)compare(fresh?'Boot image':'Preserved boot',expected,after,d.boot,d.boot+v.reserve)
 compare('Recovery',before,restored)
 return {v,d,issues,checks,pages,expected,spare:d.end-d.start-(app?.length||0)}
}
function fdrExample(p,fault){
 const d=fdrProfile(p.board),v={...fdrDefault(p),unit:'DEMO-01',mode:d.avr?'Fresh':'Update',identity:d.part,volts:String(d.volts),clock:String(d.mhz),reserve:d.avr?imageTargets[p.board][2]:0}
 const before=new Uint8Array(d.capacity).fill(255),app=Uint8Array.from({length:1536},(_,i)=>i%251)
 if(v.mode==='Update')before.fill(85,0,800)
 const files={before,again:before.slice(),app,restored:before.slice()}
 if(v.reserve)files.loader=new Uint8Array(v.reserve).fill(90)
 files.after=fdrReview(p,v,files).expected
 if(fault===1)files.again[27]^=1
 if(fault===2)files.after[550]^=1
 if(fault===3)files.restored[40]^=1
 if(fault===4&&v.reserve)files.after[d.capacity-1]^=1
 return {v,files}
}
function fdrFiles(p,v,files,demo=false){
 const r=fdrReview(p,v,files)
 const memory=Object.entries({...fdrSlots,linked:'Comparison ELF payload'}).map(([k,label])=>[label,files[k]?.length??'—',files[k]?ebCRC(files[k]):'—'])
 return {'Plan.json':JSON.stringify({format:'Omega deployment rehearsal 1',example:demo,plan:r.v},null,2),
  'Checks.csv':csvTable([['Region','Bytes','Differences','First offset','Result'],...r.checks]),
  'Differences.csv':csvTable([['Comparison','Block offset','Different bytes','First offset','Expected','Observed'],...r.pages]),
  'Memory.csv':csvTable([['File','Bytes','CRC32'],...memory]),
  'Review.txt':[fdrScope,demo?'SYNTHETIC EXAMPLE':'Local file review',v.board+' · '+v.unit+' · '+probeChoices[v.probe],
   r.d.scope,'Application window '+mcuHex(r.d.start)+' through '+mcuHex(r.d.end-1),
   'The application window is assumed erased before placing the image. CRC32 identifies accidental changes only. Keep trusted independent copies.',
   'Flash window only. EEPROM, fuses, option bytes and external storage require separate records.',
   'Retain the original and second backup separately. Compare a later recovery readback to the original before relying on a recovery process.',
   ...r.issues].join('\n')}
}
function fdrView(){
 const intro='<section class="panel" id="frHome"><div class="spread"><h2>Deployment rehearsal</h2><div class="row"><button onclick="tab=16;editor()">Chip setup</button><button onclick="tab=56;editor()">Build manager</button><button onclick="tab=43;editor()">Programmer hub</button></div></div><p>'+fdrScope+'</p>'
 if(!Object.hasOwn(ebTargets,job.board))return intro+'<p>Choose Uno, Nano Classic, Mega 2560, STM32, ESP32, RP2040 or Pico W to compare memory windows.</p></section>'
 const d=fdrProfile(job.board)
 return intro+`<div class="spread"><b>${esc(job.board)} · ${d.scope}</b><div class="row">
 <select id="frCase" aria-label="Example scenario">${fdrCases.slice(0,d.avr?5:4).map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select>
 <button id="frDemo">Run example</button><button id="frReset">Reset files</button></div></div>
 <div id="frStatus" role="status"></div>
 <div id="frGrid"><div>
 <h3>Unit and programmer</h3><div class="frFields">
 <label>Unit ID<input id="frunit" maxlength="48" placeholder="Unit serial"></label>
 <label>${d.avr?'Signature':'Part marking'}<input id="fridentity" maxlength="64" placeholder="${d.part}"></label>
 <label>Target state<select id="frmode"><option value="Fresh">Fresh chip</option><option value="Update">Existing module</option></select></label>
 <label>Interface<select id="frprobe">${probeChoices.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')}</select></label>
 <label>Logic reference · V<input id="frvolts" placeholder="${d.volts}" inputmode="decimal"></label>
 <label>Clock ref · MHz<input id="frclock" placeholder="${d.mhz}" inputmode="decimal"></label></div>
 <label>Boot reserve · bytes<select id="frreserve">${d.reserves.map(n=>'<option>'+n+'</option>').join('')}</select></label>
 <p>Only reserve a boot section supported by the exact board configuration. Updates preserve that region. Fresh plans with a reserve need a full boot section BIN.</p>
 <div class="row"><button id="frSave">Apply plan</button><button id="frImport">Import plan</button></div>
 </div><div><h3>Flash window</h3><div id="frMap"></div>
 <p id="frHint"></p>
 <div id="frFiles">${Object.entries(fdrSlots).map(([k,label])=>'<div class="frSlot" id="frRow'+k+'"><button id="frPick'+k+'">'+label+'</button><span id="frName'+k+'"></span><button id="frDrop'+k+'" aria-label="Remove '+label+'">×</button></div>').join('')}</div>
 <div class="row"><button id="frBuild">Use applied ELF for analysis</button><button id="frCompare">Compare applied ELF</button></div>
 <p>Changing unit ID clears all files. Changing the target state or reserve clears the application, boot section and readbacks.</p>
 <p>Use raw BIN for flash captures. The application accepts BIN, a matching Omega ELF, AVR HEX or RP2040 UF2 as applicable. Comparison assumes erased padding after the application.</p></div></div>
 <div class="spread"><h3>Verification and recovery</h3><div class="row"><button id="frBackup">Export original backup</button><button class="primary" id="frReport">Export report ZIP</button></div></div>
 <div id="frChecks"></div><div id="frIssues"></div><div id="frDiff"></div>
 <p>Only plan settings are saved in the project. Reports exclude binaries. The separate backup ZIP contains the original flash window and a SHA-256 checksum. Preserve EEPROM, configuration and other memory separately.</p></section>`
}
function startRehearsal(){
 const el=k=>$('#fr'+k)
 if(!el('Save'))return
 let files={},names={},demo=false,report,generation=0
 const fields=Object.keys(fdrDefault(job)).filter(k=>k!=='board')
 function read(){
  return fdrClean({board:job.board,...Object.fromEntries(fields.map(k=>[k,['reserve','probe'].includes(k)?Number(el(k).value):el(k).value.trim()]))})
 }
 function render(){
  generation++;report=null
  const boot=el('mode').value==='Fresh'&&+el('reserve').value>0
  el('Rowloader').hidden=!boot
  el('Build').disabled=demo||!job.embedded?.elf
  el('Compare').disabled=el('Build').disabled||!files.app||!!files.linked||names.app==='Omega bench build'
  for(const k of Object.keys(fdrSlots)){
   el('Name'+k).textContent=files[k]?(names[k]||'Synthetic')+' · '+files[k].length.toLocaleString()+' B':'No file'
   el('Drop'+k).disabled=demo||!files[k]
   el('Pick'+k).disabled=demo
  }
  for(const k of fields)el(k).disabled=demo
  for(const k of ['Checks','Issues','Diff','Map','Hint'])el(k).textContent=''
  try{
   const r=fdrReview(job,read(),files),{v,d,issues}=r
   const segments=[['Boot',d.start],['Application',files.app?.length||0],['Unused',r.spare],['Boot',d.capacity-d.end]].filter(([,n])=>n)
   el('Map').innerHTML='<div class="frBar">'+segments.map(([label,n])=>'<span class="fr'+label+'" style="flex:'+n+'"></span>').join('')+'</div>'
   el('Hint').textContent=segments.map(([label,n])=>label+' '+n.toLocaleString()+' B').join(' · ')+' / Window '+d.capacity.toLocaleString()+' B'
   el('Status').textContent=(demo?'Simulated example · Reset files to use local data':'Local files')+' / '+(issues.length?issues.length+(issues.length===1?' item to review':' items to review'):'All compared regions match')
   el('Checks').innerHTML=assistTable(['Comparison','Bytes','Differences','First offset','Result'],r.checks)
   el('Issues').textContent=issues.join('  ·  ')
   if(r.pages.length)el('Diff').innerHTML='<h4>Changed blocks · showing up to 12</h4>'+assistTable(['Comparison','Block','Bytes','First offset','Expected','Observed'],r.pages.slice(0,12))
   report=r
  }catch(e){el('Status').textContent=e.message}
  el('Status').classList.toggle('warn',!report||!!report.issues.length)
  el('Save').disabled=demo||!report
  el('Report').disabled=!report
  el('Backup').disabled=demo||!report||report.checks.find(row=>row[0]==='Backup repeatability')?.[4]!=='Match'||!!fdrIssues(job,report.v).length
 }
 function load(v,data={},sim=false){
  if(v.board!==job.board)throw Error('Select a plan for the current controller.')
  for(const k of fields)el(k).value=v[k]
  files=data;names={};demo=sim;render()
 }
 function clear(){load(job.rehearsal?.board===job.board?job.rehearsal:fdrDefault(job))}
 function drop(k){if(k==='app')delete files.linked;delete files[k];delete names[k]}
 function attach(k,bytes,label,kind){
  const v=read(),d=fdrLayout(v)
  if(k==='app')bytes=fdrCandidate(job,v,bytes,kind)
  else if(bytes.length!==(k==='loader'?v.reserve:d.capacity))throw Error('Expected '+(k==='loader'?v.reserve:d.capacity)+' bytes.')
  drop(k);files[k]=bytes;names[k]=label;render()
 }
 for(const k of fields)el(k).oninput=()=>{
  if(k==='unit'){files={};names={}}
  if(k==='mode'||k==='reserve'){drop('loader');drop('app');drop('after');drop('restored')}
  render()
 }
 for(const k of Object.keys(fdrSlots)){
  el('Drop'+k).onclick=()=>{drop(k);render()}
  el('Pick'+k).onclick=()=>{
   const input=document.createElement('input')
   input.type='file';input.accept=k==='app'?'.bin,.hex,.uf2,.elf':'.bin'
   const token=generation
   input.onchange=async()=>{
    try{
     const file=input.files[0]
     if(!file||file.size>5000000)throw Error('Select a file up to 5 MB.')
     const bytes=new Uint8Array(await file.arrayBuffer())
     if(token!==generation||!el('Home'))return
     attach(k,bytes,file.name,file.name.split('.').pop().toUpperCase())
    }catch(e){if(token===generation){drop(k);render();toast(e.message)}}
   }
   input.click()
  }
 }
 el('Build').onclick=()=>safe(()=>attach('app',Uint8Array.from(atob(job.embedded.elf),c=>c.charCodeAt(0)),'Omega bench build','ELF'))
 el('Compare').onclick=()=>safe(()=>{
  files.linked=fdrCandidate(job,read(),Uint8Array.from(atob(job.embedded.elf),c=>c.charCodeAt(0)),'ELF')
  render()
 })
 el('Reset').onclick=clear
 el('Demo').onclick=()=>safe(()=>{
  if(!demo&&Object.keys(files).length&&!confirm('Clear local file selections to load simulated data?'))return
  const e=fdrExample(job,+el('Case').value)
  load(e.v,e.files,true)
 })
 el('Save').onclick=()=>safe(()=>{job=validate({...job,rehearsal:read()});markDirty();toast('Plan applied. Save the project to keep it.')})
 el('Import').onclick=()=>pick('.json',s=>{
  const data=JSON.parse(s)
  if(data?.format!=='Omega deployment rehearsal 1'||data.example!==false)throw Error('Select a local Plan.json from a rehearsal report.')
  load(fdrClean(data.plan))
 })
 el('Report').onclick=()=>safe(()=>download('Deployment-review.zip',engineeringZip(fdrFiles(job,read(),files,demo)),'application/zip'))
 el('Backup').onclick=async()=>{
  if(el('Backup').disabled)return
  const token=generation,before=files.before,v=read()
  try{
   const hash=await diagDigest(before)
   if(token!==generation)return
   download('Backup-'+v.unit+'.zip',engineeringZip({'Original.bin':before,'SHA256SUMS.txt':hash+'  Original.bin\n','Window.txt':[fdrScope,v.unit,v.board,report.d.scope,before.length+' bytes · excludes EEPROM and configuration'].join('\n')}),'application/zip')
  }catch(e){toast(e.message)}
 }
 linkCleanup=()=>{generation++;files={};report=null;linkCleanup=()=>{}}
 clear()
}
