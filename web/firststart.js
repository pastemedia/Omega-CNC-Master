// A bench record is a set of observations, never a permission to power or program a board.
const firstScope='Offline review only. Verify the exact hardware, boot configuration and original files independently. No programming, fuse changes or live machine tests.'
const firstStates=['Unrecorded','Observed','Failed']
function firstDefault(p,v){
 const supported=Object.hasOwn(ebTargets,p.board)
 return {board:p.board,unit:p.workspace?.journey?.unit||'',identity:'',build:'',mode:v.plan.form==='Fresh chip'?'Fresh':'Update',
  reserve:supported?(p.embedded?.board===p.board&&fdrProfile(p.board).reserves.includes(p.embedded.boot)?p.embedded.boot:fdrDefault(p).reserve):0,
  peak:null,reset:0,heartbeat:0,isolated:0,notes:''}
}
function firstClean(x){
 const field=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\x00-\x1f]/.test(s)
 if(!x||typeof x.board!=='string'||!Object.hasOwn(chipProfiles,x.board)||typeof x.unit!=='string'||!/^([A-Za-z0-9][A-Za-z0-9._-]{0,47})?$/.test(x.unit)||
  !field(x.identity,64)||!field(x.build,80)||!field(x.notes,300)||!['Fresh','Update'].includes(x.mode)||
  ![x.reset,x.heartbeat,x.isolated].every(n=>Number.isInteger(n)&&n>=0&&n<firstStates.length)||
  x.peak!==null&&(!Number.isFinite(x.peak)||x.peak<0||x.peak>10000))throw Error('Check unit ID, part, build, observations and peak current (0–10000 mA).')
 const {board,unit,identity,build,mode,reserve,peak,reset,heartbeat,isolated,notes}=x
 if(!(Object.hasOwn(ebTargets,board)?fdrProfile(board).reserves:[0]).includes(reserve))throw Error('Invalid boot section size.')
 return {board,unit,identity:identity.trim(),build:build.trim(),mode,reserve,peak,reset,heartbeat,isolated,notes:notes.trim()}
}
function firstIdentify(value){
 const id=value.trim().toUpperCase(),sig=id.replace(/^0X/,'').replace(/[\s:-]/g,'')
 return Object.keys(chipProfiles).filter(b=>chipProfiles[b][2]?sig===chipProfiles[b][2]:id===chipProfiles[b][0].toUpperCase())
}
function firstAudit(p,v,raw){
 const x=firstClean(raw),q=v.plan,issues=[],candidates=firstIdentify(x.identity)
 if(x.board!==p.board)throw Error('Controller changed. Reload the chip study.')
 if(!x.unit)issues.push('Record the board unit ID.')
 if(!candidates.includes(p.board))issues.push('Observed signature or part does not match '+p.board+'.')
 if(!x.build)issues.push('Record the intended firmware build reference.')
 if(p.preparation?.build&&x.build!==p.preparation.build.trim())issues.push('Build reference differs from Chip setup.')
 if(x.mode==='Fresh'&&q.form==='Existing bootloader')issues.push('Existing bootloader conflicts with an erased baseline.')
 if(x.mode==='Update'&&q.form==='Fresh chip')issues.push('Fresh chip requires a fresh baseline. Review the target condition.')
 if(x.peak===null||!x.peak)issues.push('Record nonzero observed peak logic current.')
 else{
  if(v.load&&x.peak>v.load)issues.push('Measured peak exceeds the planned logic load.')
  if(v.capacity&&v.reserve!==null&&x.peak*(1+v.reserve/100)>v.capacity+1e-8)issues.push('Measured peak plus reserve exceeds supply capacity.')
 }
 for(const [k,name] of [['isolated','Output isolation'],['reset','Reset recovery'],['heartbeat','Startup heartbeat']]){
  if(x[k]!==1)issues.push(name+' · '+firstStates[x[k]])
 }
 let plan=null,layout=null
 if(Object.hasOwn(ebTargets,p.board)){
  const probe=probeChoices.indexOf(q.probe)
  if(probe<0||![q.reference,q.clock].every(s=>/^\d+(\.\d+)?$/.test(s)&&s.length<16))issues.push('Check programming interface, reference voltage and clock on the target worksheet.')
  else{
   plan=fdrClean({board:p.board,unit:x.unit,identity:x.identity,probe,reserve:x.reserve,mode:x.mode,volts:q.reference,clock:q.clock})
   layout=fdrLayout(plan)
   issues.push(...fdrIssues(p,plan))
   if(p.rehearsal&&JSON.stringify(fdrClean(p.rehearsal))!==JSON.stringify(plan))issues.push('Applied deployment rehearsal differs. Review unit, probe and memory layout.')
  }
 }else issues.push('File comparison unavailable for this target. Review memory with the vendor tools.')
 return {x,candidates,plan,layout,issues:[...new Set(issues)]}
}
const firstHead=['Review stage','Evidence','Next check']
function firstSummary(p,r,files){
 const {x,plan,candidates}=r.start
 const memory=plan?fdrReview(p,plan,files):null
 const checks=memory?.checks||[],mismatch=checks.filter(row=>row[4].includes('ismatch'))
 const steps=[
  ['Target',candidates.includes(p.board)?'Profile matches':'Unconfirmed','Confirm the unit, package and board revision.'],
  ['Isolation',firstStates[x.isolated],'Review shared programmer signals and output isolation.'],
  ...r.readings.map(row=>[row[0],row[4],'Compare the recorded reading with the intended reference.']),
  ['Logic peak',x.peak===null?'Unrecorded':x.peak+' mA','Compare startup current plus reserve with the supply budget.'],
  ['Flash',!memory?'External review':mismatch.length?'Mismatch':checks.some(row=>row[4]!=='Match')?'Pending':'Compared',
   mismatch.length?mismatch.map(row=>row[0]+' · '+row[3]).join(' / '):'Verify the exact boot boundary and retain separate source files.'],
  ['Reset',firstStates[x.reset],'Review the reset network and recorded reset cause.'],
  ['Heartbeat',firstStates[x.heartbeat],'Check the boot source, build clock and independent startup log.']
 ]
 const findings=[...new Set([...(memory?.issues||[]),...r.issues])]
 const urgent=mismatch[0]
 const message=urgent?urgent[0]+' mismatch · first offset '+urgent[3]:steps.find(row=>row[1]==='Failed')?.[2]||r.start.issues[0]||findings[0]
 return {steps,checks,findings,message}
}
function firstFiles(p,r,files={}){
 const a=r.start,plan=a.plan,summary=firstSummary(p,r,files)
 const out={'Startup review.csv':csvTable([firstHead,...summary.steps]),'First start.json':JSON.stringify({scope:firstScope,board:p.board,revision:p.revision,part:r.part,plan,observations:a.x,...summary},null,2),
  'First start.csv':csvTable([['Observation','Value'],['Unit',a.x.unit],['Build',a.x.build],['Part or signature',a.x.identity],['Programmer',r.v.plan.probe],
   ['Logic peak mA',a.x.peak??''],['Isolation',firstStates[a.x.isolated]],['Reset',firstStates[a.x.reset]],['Heartbeat',firstStates[a.x.heartbeat]],['Notes',a.x.notes]])}
 if(plan)for(const [key,data] of Object.entries(fdrFiles(p,plan,files)))out['Memory/'+key]=data
 return out
}
function firstPanel(p,draft,commit){
 const v=freshClean(draft),x=v.start||firstDefault(p,v),board=p.board
 const supported=Object.hasOwn(ebTargets,board),d=supported?fdrProfile(board):null
 const el=k=>document.getElementById('fs'+k)
 const probes=boardPaths[board][0].map(i=>[probeChoices[i],probeChoices[i]])
 if(!probes.some(([name])=>name===v.plan.probe))probes.unshift([v.plan.probe,'Select compatible interface'])
 const field=(k,label,options)=>'<label>'+label+(options?'<select id="fs'+k+'">'+options.map(([id,name])=>'<option value="'+esc(id)+'">'+esc(name)+'</option>').join('')+'</select>':'<input id="fs'+k+'" '+(k==='peak'?'type="number" min="0" step="any"':'maxlength="'+({unit:48,identity:64,build:80,notes:300}[k])+'"')+'>')+'</label>'
 const states=firstStates.map((name,i)=>[i,name])
 show('First start · '+board,`<section id="fsHome"><p>${firstScope}</p>
 <div class="fsGrid"><div><h3>Unit and firmware</h3><div class="fsFields">
 ${field('unit','Unit ID')}${field('identity',chipProfiles[board][2]?'Observed AVR signature':'Observed part name')}
 ${field('build','Firmware build reference')}${field('probe','Programmer',probes)}
 ${field('mode','Flash baseline',[['Fresh','Fresh · erased'],['Update','Update · preserve boot']])}
 ${field('reserve','Boot reserve · bytes',(d?.reserves||[0]).map(n=>[n,n]))}</div>
 <h3>Independent bench records</h3><div class="fsFields">
 ${field('peak','Peak logic current · mA')}${field('isolated','Output isolation',states)}
 ${field('reset','Reset recovery',states)}${field('heartbeat','Startup heartbeat',states)}</div>${field('notes','Observation notes')}
 <p>Use recorded observations only. A signature may match multiple boards. Confirm package, board revision and programmer levels from manufacturer records.</p><details><summary>Startup checklist</summary><div id="fsSteps"></div></details></div>
 <div><div id="fsIdentity"></div><div id="fsMap"></div>
 <div id="fsFiles" ${supported?'':'hidden'}><h3>Memory evidence</h3><p>Application accepts compatible BIN, HEX, UF2 or ELF. Other files require exact-size raw BIN. Keep original backups separately.</p>
 ${Object.entries(fdrSlots).map(([k,label])=>'<label id="fsRow'+k+'">'+label+'<input type="file" id="fsFile'+k+'" accept="'+(k==='app'?'.bin,.hex,.uf2,.elf':'.bin')+'"></label>').join('')}
 <div id="fsChecks"></div></div></div></div>
 <div id="fsStatus" role="status"></div><details><summary id="fsSummary"></summary><ul id="fsList"></ul></details>
 <p>Export before closing. Files and byte comparisons are session-only. Apply saves the chip study and observations to the project draft.</p>
 <div class="row"><button id="fsExport">First start ZIP</button><button id="fsApply" class="primary">Apply study and observations</button></div></section>`)
 let files={},report,loading=0
 const inputs=Object.keys(x).filter(k=>k!=='board').concat('probe')
 function clearFiles(){
  files={}
  for(const k of Object.keys(fdrSlots))el('File'+k).value=''
 }
 function refresh(){
  report=null
  el('Export').disabled=el('Apply').disabled=true
  for(const k of ['Status','Identity','Map','Checks','Summary','List','Steps'])el(k).replaceChildren()
  el('Rowloader').hidden=x.mode!=='Fresh'||!x.reserve
  try{
   const r=freshReview(p,{...v,start:x}),a=r.start,m=a.layout
   el('Identity').innerHTML='<strong>'+esc(r.part+' · '+r.pkg)+'</strong><br>'+esc('Matching profiles · '+(a.candidates.join(' / ')||'None'))+'<br>'+esc('Logic '+v.plan.reference+' V · Clock '+v.plan.clock+' MHz')
   const summary=firstSummary(p,r,files)
   el('Steps').innerHTML=assistTable(firstHead,summary.steps)
   if(m){
    el('Map').innerHTML='<p>'+esc(m.scope)+' · '+m.page+' B comparison blocks</p><div class="fsBar">'+[[m.start,'Boot'],[m.end-m.start,'Application'],[m.capacity-m.end,'Boot']].filter(([n])=>n).map(([n,name])=>'<span class="fs'+name+'" style="flex:'+n+'"></span>').join('')+'</div><p>Application · '+mcuHex(m.start)+' – '+mcuHex(m.end-1)+' · '+(m.end-m.start)+' B<br>Boot · '+x.reserve+' B · '+(x.reserve?x.mode==='Fresh'?'Separate image required':'Original bytes preserved':'No reserved section')+'</p>'
    el('Checks').innerHTML=assistTable(['Region','Bytes','Differences','First offset','Result'],summary.checks)
    for(const cell of el('Checks').querySelectorAll('tbody td:last-child'))if(cell.textContent==='Mismatch')cell.className='fsMismatch'
   }
   const issues=summary.findings
   el('Summary').textContent=issues.length+' findings · show details'
   el('List').replaceChildren(...issues.map(s=>{const li=document.createElement('li');li.textContent=s;return li}))
   el('Status').textContent=loading?'Reading local files…':summary.message||'Recorded checks agree. Hardware operation remains unverified.'
   report=r
   el('Export').disabled=el('Apply').disabled=!!loading
   for(const k of inputs)el(k).disabled=!!loading
  }catch(e){el('Status').textContent=e.message}
 }
 for(const k of inputs){
  const input=el(k)
  input.value=k==='probe'?v.plan.probe:x[k]??''
  input.oninput=()=>{
   if(k==='probe')v.plan.probe=input.value
   else x[k]=k==='peak'?input.value===''&&!input.validity.badInput?null:input.valueAsNumber:['reserve','isolated','reset','heartbeat'].includes(k)?Number(input.value):input.value
   if(['unit','identity','build','probe','mode','reserve'].includes(k)){
    clearFiles()
    for(const key of ['isolated','reset','heartbeat','peak']){x[key]=key==='peak'?null:0;el(key).value=x[key]??''}
   }
   refresh()
  }
 }
 for(const k of Object.keys(fdrSlots)){
  const input=el('File'+k)
  input.onchange=async()=>{
   const file=input.files[0]
   delete files[k]
   if(!file){refresh();return}
   loading++;refresh()
   try{
    if(file.size>5000000)throw Error('Choose a file up to 5 MB.')
    const bytes=new Uint8Array(await file.arrayBuffer())
    if(input.files[0]!==file||!input.isConnected)return
    const plan=firstAudit(p,v,x).plan
    if(!plan)throw Error('Complete the programmer profile first.')
    if(k!=='app'&&bytes.length!==(k==='loader'?plan.reserve:d.capacity))throw Error(fdrSlots[k]+' · expected '+(k==='loader'?plan.reserve:d.capacity)+' bytes.')
    files[k]=k==='app'?fdrCandidate(p,plan,bytes,file.name.split('.').pop().toUpperCase()):bytes
   }catch(e){if(input.isConnected&&input.files[0]===file){input.value='';input.dataset.error=e.message}}
   finally{
    loading--
    if(input.isConnected){
     if(!loading)for(const key of inputs)el(key).disabled=false
     refresh()
     if(input.dataset.error){el('Status').textContent=input.dataset.error;delete input.dataset.error}
    }
   }
  }
 }
 el('Export').onclick=()=>safe(()=>download('First-start.zip',engineeringZip(freshFiles(p,report.v,files)),'application/zip'))
 el('Apply').onclick=()=>{if(report&&!loading){modal.close();commit(report.v)}}
 refresh()
}
