// Offline AVR comparison. Keep firmware and evidence outside the project library.
function deploySizes(board){
 if(!Object.hasOwn(imageTargets,board)||imageTargets[board][0]!=='HEX')return []
 return board==='Mega 2560'?[0,1024,2048,4096,8192]:[0,512,1024,2048,4096]
}
function deployClean(d){
 if(!d||typeof d.board!=='string'||!deploySizes(d.board).includes(d.boot)||!['blank','update','restore'].includes(d.mode)||
    typeof d.unit!=='string'||!/^[A-Za-z0-9._-]{0,48}$/.test(d.unit))throw Error('Check target, boot size and unit ID (letters, digits, dot, dash or underscore).')
 return {board:d.board,boot:d.boot,unit:d.unit,mode:d.mode}
}
function deployImage(board,bytes,raw=false){
 if(!deploySizes(board).length)throw Error('Select a supported AVR board.')
 const capacity=imageTargets[board][1]
 if(raw){
  if(bytes.length!==capacity)throw Error('Expected '+capacity+' bytes of raw flash.')
  return bytes.slice()
 }
 const data=new Uint8Array(capacity)
 const info=imageReview(board,bytes,(a,b)=>data.set(b,a))
 if(info.first||info.size!==info.last+1)throw Error('Image must start at zero and contain no gaps.')
 return data.slice(0,info.size)
}
function deployReview(p,plan,signature,images){
 const d=deployClean(plan),board=d.board
 if(board!==p.board)throw Error('Controller changed. Reopen deployment.')
 const {backup,candidate,readback}=images,capacity=imageTargets[board][1],limit=capacity-d.boot
 const page=capacity===32768?128:256,issues=[],ranges=[]
 const observed=signature.trim().toUpperCase().replace(/^0X/,'').replace(/[\s:-]/g,'')
 if(!d.unit)issues.push('Enter a unique unit ID.')
 if(observed!==chipProfiles[board][2])issues.push('Check the observed device signature.')
 if(!backup)issues.push('Load a full pre-change flash dump.')
 if(!readback)issues.push('Load the full readback for comparison.')
 for(const bytes of [backup,readback])if(bytes&&bytes.length!==capacity)throw Error('Incomplete flash dump.')
 if(d.mode==='blank'&&(d.boot||backup?.some(n=>n!==255)))issues.push('Fresh silicon requires a zero reserve and an all-FF baseline.')
 if(d.mode==='update'&&d.boot&&backup?.subarray(limit).every(n=>n===255))issues.push('Reserved boot region is empty. Check the boot configuration.')
 const restore=d.mode==='restore'
 if(!restore){
  if(!candidate)issues.push('Load a contiguous application HEX file.')
  else if(candidate.length>limit||candidate.length<2||candidate.length%2||candidate[0]===255&&candidate[1]===255)
   throw Error('Check application length, reset word and reserved boot boundary.')
 }
 let differences=null,changed=0
 if(backup&&(restore||candidate)){
  const expected=backup.slice()
  if(!restore){expected.fill(255,0,limit);expected.set(candidate)}
  if(readback)differences=0
  for(let at=0;at<capacity;at+=page){
   let delta=0,count=0,first=null
   for(let i=at;i<at+page;i++){
    if(expected[i]!==backup[i])delta++
    if(readback&&expected[i]!==readback[i]){count++;first??=i}
   }
   changed+=delta
   if(readback)differences+=count
   ranges.push({at,region:at>=limit?'Boot':'Application',delta,count:readback?count:null,first})
  }
  if(differences)issues.push(differences+' bytes differ. First mismatch at 0x'+ranges.find(r=>r.count).first.toString(16).toUpperCase()+'.')
 }
 return {plan:d,observed,capacity,limit,page,changed,differences,issues,ranges}
}
function deployView(){
 const board=job.board,sizes=deploySizes(board)
 const links='<div class="row">'+[[16,'Chip setup'],[38,'Fresh controller'],[34,'Sequence project'],[35,'Embedded build'],[29,'Acceptance tests']].map(([n,label])=>'<button onclick="tab='+n+';editor()">'+label+'</button>').join('')+'</div>'
 if(!sizes.length)return '<div class="panel"><h2>Firmware deployment</h2><p>Flash comparison supports Uno R3, Nano Classic and Mega 2560. Select one in Electronics &amp; firmware or use the tools below for your controller.</p>'+links+'</div>'
 return `<section class="panel" id="dpStudio">
 <div class="spread"><h2>Firmware deployment</h2><b>${esc(board)} · Offline</b></div>
 <p>Disconnect machinery. Record the unit and signature from an independent programmer. Use Sequence project and Embedded build to compile a bench study. This review never writes to hardware.</p>
 ${links}
 <div class="dpGrid"><div><h3>1 · Identify the controller</h3>
 <label>Unit ID · changing clears dumps<input id="dpUnit" maxlength="48" placeholder="Bench-01"></label>
 <label>Observed signature · expect ${chipProfiles[board][2]}<input id="dpSig" maxlength="24"></label>
 <label>Comparison<select id="dpMode"><option value="update">Application update</option><option value="blank">Fresh chip</option><option value="restore">Recovery from backup</option></select></label>
 <label>Boot reserve in bytes<select id="dpBoot">${sizes.map(n=>'<option>'+n+'</option>').join('')}</select></label>
 <button id="dpSave">Apply plan to project</button></div>
 <div><h3>2 · Collect flash images</h3>
 <label>Original backup · full BIN or HEX<input type="file" accept=".bin,.hex" id="dpBackup"></label>
 <div id="dpApp"><label>Application · Intel HEX<input type="file" accept=".hex" id="dpCandidate"></label>
 ${job.embedded?.elf?'<button id="dpElf">Use project ELF</button>':''}
 ${board==='Mega 2560'?'':'<button id="dpDemo">Use PB5 blink study</button>'}</div>
 <label>Independent readback · full BIN or HEX<input type="file" accept=".bin,.hex" id="dpReadback"></label>
 <small>Images clear when you leave. Keep the private ZIP secure. Flash excludes EEPROM, fuses and lock bits.</small></div>
 <div><h3>3 · Review evidence</h3><div id="dpStatus" aria-live="polite"></div><button id="dpRecord">Record comparison</button><button class="primary" id="dpZip">Export private review ZIP</button></div></div>
 <p id="dpRule"></p><div id="dpResults"></div>
 <h3>Before commissioning</h3><p>Confirm board revision, supply, clock and fuse settings separately. Check the recovery copy and review reset behavior on an isolated fixture. Record safety and axis checks in Acceptance tests with a qualified technician.</p></section>`
}
function startDeploy(){
 const p=job,el=k=>$('#dp'+k),board=p.board
 if(!el('Studio'))return
 const root=el('Studio')
 const saved=p.deployment?.board===board?p.deployment:null
 el('Unit').value=saved?.unit||p.workspace?.journey?.unit||''
 el('Mode').value=saved?.mode||'update'
 el('Boot').value=saved?.boot??imageTargets[board][2]
 el('Sig').value=p.preparation?.identity||''
 const images={},errors={},tokens={}
 let source='',report
 const plan=()=>deployClean({board,unit:el('Unit').value.trim(),mode:el('Mode').value,boot:Number(el('Boot').value)})
 const address=n=>'0x'+n.toString(16).toUpperCase()
 function render(){
  if(!root.isConnected)return
  report=null
  el('Record').disabled=true
  el('Zip').disabled=true
  el('Results').innerHTML=''
  const restore=el('Mode').value==='restore'
  el('App').hidden=restore
  el('Boot').disabled=el('Mode').value==='blank'
  el('Rule').textContent=restore?'Recovery compares every flash byte with the original backup.':'Expected flash contains the application at zero, FF padding up to the boot boundary and the original reserved bytes.'
  try{
   const r=deployReview(p,plan(),el('Sig').value,images)
   if(source==='Project ELF'&&images.candidate&&p.embedded.boot!==r.plan.boot)r.issues.push('Boot reserve differs from the project build.')
   r.issues.unshift(...Object.values(errors))
   const summary=Object.entries(images).map(([key,data])=>[key==='candidate'?source:key,data.length,ebCRC(data)])
   el('Status').className=r.issues.length?'dpHold':'dpMatch'
   el('Status').innerHTML='<strong>'+ (r.issues.length?'Review required':'Full flash matches')+'</strong>'+r.issues.map(x=>'<p>'+esc(x)+'</p>').join('')+
    '<p>'+r.limit+' B application space · '+r.page+' B pages</p>'+(r.ranges.length?'<p>'+r.changed+' bytes expected to change</p>':'')
   const bad=r.ranges.filter(x=>x.count)
   el('Results').innerHTML=(summary.length?assistTable(['Image','Bytes','CRC32'],summary):'')+
    (bad.length?'<h3>Page mismatches · showing '+Math.min(12,bad.length)+' of '+bad.length+'</h3>'+assistTable(['Page start','Region','Different bytes','First difference'],bad.slice(0,12).map(x=>[address(x.at),x.region,x.count,address(x.first)])):'')
   report=r
   el('Record').disabled=r.differences===null||!r.plan.unit||!!Object.keys(errors).length
   el('Zip').disabled=!images.backup||!!Object.keys(errors).length
  }catch(e){el('Status').className='dpHold';el('Status').textContent=e.message}
 }
 function discardReadback(){
  clear('readback');el('Readback').value=''
 }
 function clear(key){
  delete images[key];delete errors[key]
  return tokens[key]=Symbol()
 }
 for(const field of ['Backup','Candidate','Readback']){
  const key=field.toLowerCase()
  el(field).onchange=async e=>{
   if(key!=='readback')discardReadback()
   const token=clear(key),file=e.target.files[0]
   if(!file)return render()
   errors[key]='Reading '+key+'…';render()
   try{
    if(file.size>2e6||!(key==='candidate'?/\.hex$/i:/\.(bin|hex)$/i).test(file.name))throw Error('Check the file extension and 2 MB limit.')
    const bytes=new Uint8Array(await file.arrayBuffer())
    if(!root.isConnected||token!==tokens[key])return
    images[key]=deployImage(board,bytes,/\.bin$/i.test(file.name))
    if(key==='candidate')source='External HEX · target unconfirmed'
    delete errors[key]
   }catch(e){if(token===tokens[key])errors[key]=field+' · '+e.message}
   render()
  }
 }
 function use(label,make){
  discardReadback()
  clear('candidate');el('Candidate').value=''
  try{images.candidate=make();source=label}catch(e){errors.candidate=e.message}
  render()
 }
 if(el('Demo'))el('Demo').onclick=()=>use('PB5 study',()=>deployImage(board,new TextEncoder().encode(blink(1))))
 if(el('Elf'))el('Elf').onclick=()=>use('Project ELF',()=>{
  const r=ebRecipe(p,p.embedded),linked=ebInspect(r,Uint8Array.from(atob(p.embedded.elf),c=>c.charCodeAt(0)))
  if(!linked.fit)throw Error('Embedded build exceeds its memory budget.')
  return linked.image
 })
 el('Mode').onchange=()=>{
  el('Boot').value=el('Mode').value==='blank'?0:imageTargets[board][2]
  if(el('Mode').value==='restore'){clear('candidate');el('Candidate').value=''}
  discardReadback()
  render()
 }
 el('Unit').oninput=()=>{
  clear('backup');el('Backup').value=''
  discardReadback();el('Sig').value=''
  render()
 }
 el('Boot').oninput=el('Sig').oninput=render
 el('Save').onclick=()=>safe(()=>{
  job=validate({...job,deployment:plan()});markDirty();toast('Plan applied. Save the project. Images and results stay outside the plan.')
 })
 el('Record').onclick=()=>safe(()=>{
  if(!report||el('Record').disabled)return
  const label=report.plan.unit+' · '+(images.candidate?source:'Recovery')+' · '+report.differences+' differences · readback CRC32 '+ebCRC(images.readback)
  platformRecord('flash',label,report.issues.length>0,report.plan)
 })
 el('Zip').onclick=async()=>{
  const button=el('Zip'),r=report,files={},hashes={}
  if(!r||el('Zip').disabled)return
  for(const [key,data] of Object.entries(images))files[key+'.bin']=data
  const detail={...r,project:p.id,source:images.candidate?source:null,created:new Date().toISOString(),rule:el('Rule').textContent,sha256:hashes}
  try{
   for(const [name,data] of Object.entries(files)){
    const hash=await crypto.subtle.digest('SHA-256',data)
    hashes[name]=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
   }
   if(report!==r||!button.isConnected)return
   files['review.json']=JSON.stringify(detail,null,2)
   files['Read me.txt']=[board+' · '+r.plan.unit,r.issues.length?'Review required':'Full flash matches',...r.issues,detail.rule,
    'Private normalized flash bytes. Verify SHA-256 against a trusted record. Recovery comparison needs backup.bin and a separate full dump.',
    'No EEPROM, fuse or lock data. A match cannot confirm device identity, firmware compatibility or safe operation. Do not flash study images.'].join('\n')
   download('Firmware-review.zip',engineeringZip(files),'application/zip')
  }catch(e){toast('Export failed. '+e.message)}
 }
 render()
}
