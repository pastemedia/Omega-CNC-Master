// Offline flash-window model. No device I/O. Preserve source records separately.
const rcScope='Simulation only. Independent readbacks are required. A matching file cannot establish loader authenticity, electrical compatibility or safe recovery.'
function rcDelta(a,b,page){
 if(a.length!==b.length)throw Error('Window lengths differ.')
 let bytes=0,pages=0,first=null,prior=-1
 for(let i=0;i<a.length;i++)if(a[i]!==b[i]){
  const n=Math.floor(i/page)
  if(n!==prior){pages++;prior=n}
  bytes++;first??=i
 }
 return {bytes,pages,first:first===null?'—':mcuHex(first)}
}
function rcInterrupt(r,cut,restore){
 const {d,files,expected}=r,{before,again,app,loader}=files
 if(!before||!again||!expected||!app)return null
 const length=app.length+(loader?.length||0),pages=d.capacity/d.page
 if(!Number.isInteger(cut)||cut<0||cut>length||!Number.isInteger(restore)||restore<0||restore>pages)throw Error('Check the interruption offset and recovery page count.')
 const memory=before.slice()
 memory.fill(255,d.start,d.end)
 memory.set(app.subarray(0,cut),d.start)
 if(loader&&cut>app.length)memory.set(loader.subarray(0,cut-app.length),d.boot)
 const region=cut===length?'Complete':cut<app.length?'Application':'Boot'
 const address=region==='Complete'?'—':mcuHex(region==='Boot'?d.boot+cut-app.length:d.start+cut)
 const interrupted=rcDelta(expected,memory,d.page)
 const changed=rcDelta(before,memory,d.page)
 // Replay a separate backup so a changed copy cannot pass by construction.
 memory.set(again.subarray(0,restore*d.page))
 const remaining=rcDelta(before,memory,d.page)
 const outcome=remaining.bytes?remaining.bytes+' bytes still differ from the original':restore===pages?'Full simulated restore matches the original':'Restored bytes match so far. Page replay incomplete.'
 return {length,cut,region,address,pages,restore,interrupted,changed,remaining,outcome}
}
function rcBoot(r,reference){
 const {d,files,v}=r
 if(!v.reserve)return {label:'No reserved loader window'}
 const fresh=v.mode==='Fresh'
 const bytes=fresh?files.loader:files.before?.subarray(d.boot,d.boot+v.reserve)
 const label=(fresh?'Proposed':'Installed')+' loader · '+v.reserve+' B at '+mcuHex(d.boot)
 const result={label,crc:bytes?ebCRC(bytes):null}
 if(!bytes)return {...result,problem:'Supply the '+(fresh?'boot section.':'original backup.')}
 if(!reference)return {...result,problem:'Compare a trusted reference covering the entire boot window.'}
 if(!(reference instanceof Uint8Array)||reference.length!==v.reserve)return {...result,problem:'Reference size differs from the boot window.'}
 const delta=rcDelta(reference,bytes,d.page)
 return {...result,referenceCRC:ebCRC(reference),delta,problem:delta.bytes?'Loader differs from the reference at relative offset '+delta.first+'.':''}
}
function rcStudy(p,v,records,version=''){
 const r=cdReview(p,v,records),{d,files}=r
 const history=bldClean(p.buildHistory||[]),selected=history.find(b=>b.version===version)
 const versions=history.map(b=>[b.version,b.board,b.key,b.memory?.crc||'Unmeasured',bldIssue(p,b)||'Matches current build'])
 const blockers=[],backup=[]
 if(!selected)blockers.push('Select a saved build version. Save a measured version in Build manager if needed.')
 else{
  const mismatch=bldIssue(p,selected)
  if(mismatch)blockers.push(mismatch)
 }
 if(!/^[a-zA-Z0-9]/.test(v.unit))backup.push('Identify the original unit.')
 if(!files.before||!files.again)backup.push('Supply two full baseline captures.')
 else if(r.checks.find(row=>row[0]==='Backup repeatability')?.[4]!=='Match')backup.push('Baseline flash differs.')
 if(d.avr&&records.before&&records.again){
  const a=records.before,b=records.again
  if(b.record.time<=a.record.time)backup.push('Use a later independent baseline.')
  if(a.record.config.some((n,i)=>n!==b.record.config[i])||a.eeprom.some((n,i)=>n!==b.eeprom[i]))backup.push('Baseline EEPROM or configuration differs.')
  if((a.record.config[3]&3)!==3)backup.push('General memory protection is indicated. Preserve the originals and consult the vendor.')
  if((a.record.config[3]&60)!==60)blockers.push('Boot lock bits restrict access. Review the device protection table.')
  if(v.probe===1&&(!v.reserve||a.record.config[1]&1))blockers.push('Serial path requires a compatible installed loader and boot reset.')
 }
 if(!d.avr)blockers.push('Confirm protection settings, identity and boot configuration in the vendor tool.')
 if(!d.avr&&v.reserve)blockers.push('Verify loader location with the target linker layout.')
 const boot=rcBoot(r,records.reference)
 if(boot.problem)blockers.push(boot.problem)
 const issues=[...new Set([...backup,...blockers,...r.issues])]
 return {r,boot,version,versions,issues,backup,length:(files.app?.length||0)+(files.loader?.length||0),pages:d.capacity/d.page}
}
async function rcBackup(p,v,records){
 const {r,backup}=rcStudy(p,v,records)
 if(backup.length)throw Error(backup.join(' '))
 const files={},manifest=[]
 for(const key of ['before','again']){
  const path=key+(r.d.avr?'.json':'.bin')
  const data=r.d.avr?new TextEncoder().encode(JSON.stringify(records[key].record)):r.files[key]
  const hash=await crypto.subtle.digest('SHA-256',data)
  files[path]=data
  manifest.push(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')+'  '+path)
 }
 files['SHA256SUMS.txt']=manifest.join('\n')+'\n'
 files['Inventory.json']=JSON.stringify({unit:v.unit,board:v.board,scope:r.d.scope,bytes:r.d.capacity,format:r.d.avr?'AVR JSON':'Raw window',reserve:v.reserve},null,2)
 files['Keep private.txt']=[rcScope,'Unencrypted backup. Keep independent copies in approved storage. Check the SHA-256 manifest before reuse.',
 'Use before and again in the Fresh chip wizard for the same original unit. Raw windows omit identity, calibration, option bytes and other storage.'].join('\n')
 return files
}
function rcReplace(p,v,board,unit){
 mcuUnit(v.unit);mcuUnit(unit)
 if(unit.toLowerCase()===v.unit.toLowerCase())throw Error('Use a different replacement unit ID.')
 if(!mvBoards.includes(board)||p.axes>wizardAxisLimit(board))throw Error('Choose a controller with sufficient axis capacity.')
 const rows=Array.from({length:p.axes},(_,i)=>p.wizardSpec?.rows[i]||wizardAxis(i))
 const seed=setupMachineProject({...wizardSeed(p.id),board,axes:p.axes,rows}).p
 const seq=p.sequenceCore
 seed.sequenceCore=scClean({...seq,...scBase(board),period:seq.period,repeat:seq.repeat,stable:seq.stable,watch:seq.watch})
 seed.embedded={...ebDefault(seed),studio:true}
 seed.rehearsal={...fdrDefault(seed),unit,mode:board==='ESP32'?'Update':'Fresh',reserve:seed.embedded.boot}
 seed.name='Replacement '+unit
 const q=validate(seed),src=design(p),dest=design(q),recipe=ebRecipe(q,q.embedded)
 const pins=src.keys.map(key=>[key,src.map[key],dest.map[key],src.map[key]===dest.map[key]?'Verify function':'Rewire review'])
 const notes=[rcScope,'Replacement study · '+v.unit+' → '+unit,p.board+' → '+board,
  'Carries the logical sequence and available wizard axis rows into a new template. All other machine settings are examples.',
  'Verify every pin, driver, sensor, axis calibration, signal polarity, clock, protection and loader. Rebuild and repeat independent commissioning.',
  'No old binary, backup, measurement or commissioning record is transferred.']
 if(src.volts!==dest.volts)notes.push('Logic voltage changes from '+src.volts+' V to '+dest.volts+' V. Review interface ratings.')
 return {q,pins,notes,source:recipe.key}
}
function rcReport(p,v,records,version,cut,restore){
 const study=rcStudy(p,v,records,version),model=rcInterrupt(study.r,cut,restore)
 const review=cdFiles(p,v,records)
 const status=study.issues.length?'HOLD · unresolved deployment checks':'File evidence matched · independent review required'
 return {...review,'Start here.txt':[status,rcScope,'Version · '+(version||'Unselected'),study.boot.label,model?.outcome||'Simulation pending',...study.issues,
  'Simulation assumes full application erase, ascending application bytes, then any separate loader. Recovery copies whole pages from the second baseline. Real flash behavior varies.',
  'Simulation outcomes are separate from the actual deployment and recovery comparisons in Checks.csv.',review['Start here.txt']].join('\n'),
  'Versions.csv':csvTable([['Version','Target','Source','CRC32','Comparison'],...study.versions]),
  'Recovery.json':JSON.stringify({status,version,boot:study.boot,issues:study.issues,simulation:model},null,2)}
}
function rcPanel(p,get){
 const el=k=>document.getElementById('rc'+k),root=el('Home')
 const history=bldClean(p.buildHistory||[])
 root.innerHTML=`<p>${rcScope} Open Target and files to change the plan or load captures. Changing the plan clears those files.</p>
 <div class="cdColumns"><div><h3>1 · Verify version and backups</h3>
 <label>Saved firmware version<select id="rcVersion"></select></label>
 <div id="rcVersionInfo"></div><div id="rcBoot"><p id="rcLoader"></p><label>Trusted loader reference · full BIN window<input id="rcReference" type="file" accept=".bin"></label></div><p id="rcCopies"></p>
 <button id="rcBackup">Save private backup pair</button>
 <p>Includes both original files, an inventory and SHA-256 checksums. The archive is unencrypted. Keep it separate from the review report.</p>
 <h3>2 · Interrupt and recover</h3>
 <div id="rcEmpty">Load two baselines and an application. Fresh targets with reserved boot space also need a loader.</div>
 <div id="rcSim" hidden><p>Model an erased application window, then sequential application and loader writes. Recover whole pages from the second baseline.</p>
 <label>Power loss after <strong id="rcAt"></strong><input id="rcCut" type="range" min="0" step="1"></label>
 <label>Recovery progress <strong id="rcProgress"></strong><input id="rcRestore" type="range" min="0" step="1"></label>
 <div id="rcDelta"></div><p id="rcOutcome"></p></div></div>
 <div><h3>3 · Deployment and recovery evidence</h3>
 <div id="rcStatus" role="status"></div><div id="rcEvidence"></div>
 <h3>4 · Prepare a replacement</h3>
 <div class="bxFields"><label>New controller<select id="rcBoard"></select></label>
 <label>New unit ID<input id="rcUnit" maxlength="48"></label></div>
 <p id="rcNotes"></p><button id="rcExport">Replacement project ZIP</button>
 <details><summary>Review signal assignments</summary><div id="rcPins"></div></details></div></div>
 <p id="rcMessage" role="alert"></p>`
 const table=rows=>'<table>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(String(x))+'</td>').join('')+'</tr>').join('')+'</table>'
 el('Board').replaceChildren(...mvBoards.map(x=>new Option(x,x)))
 el('Board').value=p.board
 el('Version').replaceChildren(new Option('Choose a saved version',''),...history.map(b=>new Option(b.version+' · '+b.board,b.version)))
 el('Version').value=history.find(b=>!bldIssue(p,b))?.version||''
 let study=null,replacement=null,revision=0
 const msg=text=>el('Message').textContent=text
 function simulate(){
  const model=rcInterrupt(study.r,+el('Cut').value,+el('Restore').value)
  el('Empty').hidden=!!model;el('Sim').hidden=!model
  if(!model)return
  const m=model
  el('Outcome').textContent=m.outcome
  el('At').textContent=m.cut+' of '+m.length+' bytes · '+m.region+' '+m.address
  el('Progress').textContent=m.restore+' of '+m.pages+' pages'
  const row=(title,x)=>[title,x.bytes,x.pages,x.first]
  el('Delta').innerHTML=table([['Simulation','Bytes different','Pages','First'],row('From planned image',m.interrupted),row('From original',m.changed),row('After recovery vs original',m.remaining)])
 }
 function replace(){
  const {v}=get()
  replacement=null
  el('Pins').replaceChildren()
  try{
   replacement=rcReplace(p,v,el('Board').value,el('Unit').value.trim())
   el('Notes').textContent=replacement.notes.slice(3).join(' ')
   el('Pins').innerHTML=table([['Signal','Original','Proposed','Review'],...replacement.pins])
  }catch(e){el('Notes').textContent=e.message}
  el('Export').disabled=!replacement
 }
 function review(loading=false){
  const {v,records}=get()
  revision++;study=null;msg('')
  el('Backup').disabled=el('Zip').disabled=true
  el('Sim').hidden=true;el('Empty').hidden=false
  for(const k of ['VersionInfo','Copies','Evidence'])el(k).replaceChildren()
  el('Boot').hidden=!v.reserve;el('Loader').textContent=''
  if(!records.reference&&loading!==true)el('Reference').value=''
  replace()
  try{

   study=rcStudy(p,v,records,el('Version').value)
   const a=study,r=a.r
   el('VersionInfo').textContent=p.board+' · '+(v.unit||'Unit required')+' · source '+r.source+' · '+(r.report?.crc||'No compiled build')
   el('Loader').textContent=a.boot.label+(a.boot.crc?' · CRC32 '+a.boot.crc:'')+(a.boot.delta?.bytes===0?' · Reference matched':'')
   el('Copies').textContent=a.backup.length?a.backup.join(' '):'Baseline pair matched · '+r.d.capacity+' flash bytes each'
   el('Backup').disabled=!!a.backup.length
   el('Status').textContent=a.issues.length?'Hold · '+a.issues.length+' review items':'File evidence matched · engineering review required'
   el('Evidence').innerHTML=table(r.checks.map(([name,n,count,offset,status])=>[name,status,count>0?count+' from '+offset:n+' B']))+
    [...a.issues,...r.extra].map(x=>'<p>'+esc(x)+'</p>').join('')
   el('Cut').max=a.length;el('Cut').value=Math.floor(a.length/2)
   el('Restore').max=a.pages;el('Restore').value=a.pages
   simulate();el('Zip').disabled=false
  }catch(e){el('Status').textContent=e.message}
 }
 el('Reference').onchange=async()=>{
  const {records,v}=get(),file=el('Reference').files[0]
  delete records.reference
  review(true)
  if(!file)return
  const token=revision
  try{
   if(file.size!==v.reserve)throw Error('Expected a full '+v.reserve+' byte loader reference.')
   const bytes=new Uint8Array(await file.arrayBuffer())
   if(token!==revision||!root.isConnected||!modal.open)return
   records.reference=bytes;review()
  }catch(e){if(token===revision)msg(e.message)}
 }
 el('Cut').oninput=el('Restore').oninput=simulate
 el('Version').onchange=review
 el('Board').onchange=el('Unit').oninput=replace
 el('Backup').onclick=async()=>{
  const token=revision,{v,records}=get()
  if(!confirm('Save two unencrypted memory captures? Keep them private and in approved storage.'))return
  try{
   const files=await rcBackup(p,v,records)
   if(token===revision&&root.isConnected&&modal.open)download('Private-backups.zip',engineeringZip(files),'application/zip')
  }catch(e){if(token===revision&&root.isConnected)msg(e.message)}
 }
 el('Export').onclick=()=>safe(()=>{
  const {q,pins,notes,source}=replacement
  download('Replacement-study.zip',engineeringZip({'Replacement.ocnc':JSON.stringify({version:7,project:q},null,2),
   'Read me.txt':[...notes,'New source · '+source].join('\n'),'Assignments.csv':csvTable([['Signal','Original','Proposed','Review'],...pins])}),'application/zip')
 })
 el('Zip').onclick=()=>safe(()=>{
  const {v,records}=get()
  download('Recovery-review.zip',engineeringZip(rcReport(p,v,records,el('Version').value,+el('Cut').value,+el('Restore').value)),'application/zip')
 })
 el('Toggle').onclick=()=>{
  revision++
  root.hidden=!root.hidden
  document.getElementById('cdMain').hidden=!root.hidden
  for(const k of ['cdApply','cdZip'])document.getElementById(k).hidden=!root.hidden
  el('Zip').hidden=root.hidden
  modal.querySelector('h2').textContent=root.hidden?'Fresh chip wizard':'Recovery studio'
  el('Toggle').textContent=root.hidden?'Recovery studio':'Target and files'
  if(!root.hidden)review()
 }
 return ()=>{revision++;if(!root.hidden)review()}
}
