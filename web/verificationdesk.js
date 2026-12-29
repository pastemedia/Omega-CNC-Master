// Local comparisons only. Keep firmware and backup bytes out of the review report.
const vxScope='Offline evidence review only. Simulated builds have no physical outputs. Never install them on a machine. CRC32 identifies accidental changes only.'
const vxSlots={before:'Original backup',again:'Repeat backup',loader:'Boot region',after:'Readback',restored:'Recovery readback'}
const vxBuildHead=['Profile','Source ID','Flash B','Static RAM B','Free flash B','Free RAM B','Program CRC32','Budget']
const vxMemoryHead=['Comparison','Bytes','Differences','First offset','Result']
function vxSeed(p){
 const d=fdrProfile(p.board)
 const plan=p.rehearsal?.board===p.board?p.rehearsal:fdrDefault(p)
 const v={...plan,reserve:d.reserves.includes(p.embedded.boot)?p.embedded.boot:plan.reserve}
 return {v,isolated:0,reset:0,heartbeat:0,rail:'',frequency:''}
}
function vxRecipe(p,alternate=false){
 const config=ebClean(p.embedded)
 delete config.elf
 if(alternate)config.opt=config.opt==='s'?'2':'s'
 return ebRecipe(p,config)
}
function vxReview(p,entry,files,log='',errors=[]){
 const v=fdrClean(entry.v),d=fdrLayout(v)
 if(v.board!==p.board)throw Error('Controller changed. Reload the draft.')
 const findings=[...errors],builds=[],diagnostics=[],readings=[],inventory=[]
 let linked
 for(const key of ['primary','alternate']){
  const r=vxRecipe(p,key==='alternate'),bytes=files[key],name='-O'+r.config.opt
  let b
  if(bytes){
   try{
    b=ebInspect(r,bytes)
    if(!b.fit)findings.push(name+' exceeds a memory reserve.')
    if(key==='primary'&&b.fit&&!d.start)linked=b.image
   }catch(e){findings.push(name+' · '+e.message)}
  }else if(key==='primary')findings.push('Compile or load the primary ELF in Build manager.')
  builds.push([name,r.key,b?.flash??'',b?.ram??'',b?.spare??'',b?.free??'',b?.crc??'',b?b.fit?'Within budget':'Exceeded':bytes?'Rejected':'Missing'])
  const text=key==='primary'?log:files.altLog||''
  for(const [line,category,message,fix] of bldAnalyze(text))diagnostics.push([name,line,genLocation(r,message),category,fix])
 }
 if(diagnostics.length)findings.push('Review compiler messages for the selected source.')
 if(d.start)findings.push('The linked analysis image starts at zero. An offset application cannot be compared.')
 if(p.embedded.boot!==v.reserve)findings.push('Reconcile the build and programmer boot reserves.')
 if(p.preparation?.build&&p.preparation.build!==builds[0][1])findings.push('Chip setup references another build.')
 if(p.cycleStudio&&JSON.stringify(p.cycleStudio.program)!==JSON.stringify(p.sequenceCore))findings.push('Automation cycle differs from this draft.')
 if(p.preparation?.target&&p.preparation.target!==p.board)findings.push('Chip setup targets another board.')
 if(p.fresh?.start?.build&&p.fresh.start.build!==builds[0][1])findings.push('First start references another build.')
 if(p.rehearsal){
  const fields=['board','unit','mode','probe','reserve']
  if(fields.some(k=>p.rehearsal[k]!==v[k]))findings.push('Controller or programming details differ from the saved rehearsal.')
 }
 if(p.fresh){
  if(p.fresh.key!==freshKey(p))findings.push('Refresh the outdated chip study.')
  if(p.fresh.plan.probe!==probeChoices[v.probe])findings.push('Interface differs from Fresh chip.')
  if(p.fresh.start?.unit&&p.fresh.start.unit!==v.unit)findings.push('Unit differs from First start.')
 }
 for(const [key,label,nominal] of [['rail','Logic rail · V',d.volts],['frequency','Clock · MHz',d.mhz]]){
  const x=entry[key],value=Number(x),valid=typeof x==='string'&&/^\d+(\.\d+)?$/.test(x)&&value>0&&value<=1000
  const delta=valid?(value/nominal-1)*100:null
  const state=!x?'Pending':!valid?'Invalid':Math.abs(delta)>2+1e-9?'Review':'Within 2%'
  readings.push([label,nominal,valid?value:'',valid?fmt(delta):'',state])
  if(state!=='Within 2%')findings.push(label+' · '+state)
 }
 for(const [key,label] of [['isolated','Output isolation'],['reset','Reset recovery'],['heartbeat','Heartbeat']]){
  const state=firstStates[entry[key]]
  if(!Number.isInteger(entry[key])||!state)throw Error('Invalid observation.')
  readings.push([label,'Observed',state,'',state])
  if(entry[key]!==1)findings.push(label+' · '+state)
 }
 const data={}
 for(const [key,label] of Object.entries(vxSlots)){
  const bytes=files[key]
  if(!bytes)continue
  const expected=key==='loader'?(v.mode==='Fresh'?v.reserve:0):d.capacity
  if(!(bytes instanceof Uint8Array)||!expected||bytes.length!==expected){
   findings.push(label+' · '+(expected?'expected '+expected+' bytes.':'remove for this layout.'));continue
  }
  data[key]=bytes
  inventory.push([label,bytes.length,ebCRC(bytes)])
 }
 if(linked){
  try{data.app=fdrCandidate(p,v,linked,'BIN')}catch(e){findings.push(e.message)}
 }
 const m=fdrReview(p,v,data)
 findings.push(...m.issues)
 const pair=m.checks.find(row=>row[0]==='Backup repeatability')?.[4]==='Match'
 return {scope:vxScope,board:p.board,revision:p.revision,unit:v.unit,plan:v,programmer:probeChoices[v.probe],builds,diagnostics,readings,inventory,pair,
  checks:m.checks,pages:m.pages,findings:[...new Set(findings)]}
}
function vxFiles(r){
 const table=(head,rows)=>csvTable([head,...rows])
 return {'Review.json':JSON.stringify(r,null,2),'Builds.csv':table(vxBuildHead,r.builds),
  'Compiler.csv':table(['Profile','Line','Source','Category','Next check'],r.diagnostics),
  'Observations.csv':table(['Check','Expected','Observed','Difference %','Review'],r.readings),
  'Inventory.csv':table(['Record','Bytes','CRC32'],r.inventory),
  'Memory.csv':table(vxMemoryHead,r.checks),
  'Differences.csv':table(['Comparison','Page','Count','First offset','Expected','Observed'],r.pages),
  'Read me.txt':[vxScope,r.board+' · '+r.unit+' · '+r.programmer,'Memory offsets are relative to the modeled flash window. The comparison assumes erased padding after the linked program. The 2% observation screen is illustrative. Check vendor tolerances independently.','Binary files and raw compiler logs are excluded.',...r.findings].join('\n')}
}
function vxDesk(project,log){
 const p=structuredClone(project),entry=vxSeed(p),d=fdrProfile(p.board),v=entry.v
 const alt=vxRecipe(p,true),bridge=window.chrome?.webview,el=k=>$('#vx'+k)
 const files={},errors={},pending=new Set(),tokens={}
 if(p.embedded.elf)files.primary=Uint8Array.from(atob(p.embedded.elf),x=>x.charCodeAt(0))
 const field=(k,label,value,options)=>cwField(k,label,value,options).replace('id="cw','id="vx')
 const states=firstStates.map((s,i)=>[i,s])
 show('Firmware and hardware verification',`<section id="vxHome">
 <div class="swInfo"><b>${esc(p.board)} · ${esc(d.scope)} · ${d.capacity} bytes</b><p>${vxScope} This session uses the current build draft. Closing discards imported files and observations.</p></div>
 <div class="spread"><div class="row" id="vxTabs"></div><button id="vxExport">Export report ZIP</button></div>
 <p id="vxStatus" role="status"></p>
 <section id="vxPanel0"><div id="vxBuilds"></div><strong id="vxDelta"></strong>
 <p>Compile the primary profile in Build manager. Compare the same source settings with -O${alt.config.opt}. Size and speed are compiler preferences. Timing is unmeasured.</p>
 <div class="row"><button id="vxCompile">Compile -O${alt.config.opt} locally</button><button id="vxSource">Export -O${alt.config.opt} source</button><label>Alternate ELF<input type="file" id="vxalternate" accept=".elf"></label></div>
 <p id="vxCompiler"></p><div id="vxMessages"></div></section>
 <section id="vxPanel1"><p>Changing the unit clears memory files, identity and bench observations. Enter evidence from an isolated fixture. Unit and interface fields start with the saved rehearsal where available. The 2% screen is illustrative. Verify manufacturer limits separately.</p>
 <div class="swFields">${field('unit','Unit ID',v.unit)}${field('identity',d.avr?'Observed signature':'Observed part',v.identity)}
 ${field('probe','Programmer',v.probe,probeChoices.map((s,i)=>[i,s]))}${field('mode','Baseline',v.mode,['Fresh','Update'])}
 ${field('volts','Programmer I/O · V',v.volts)}${field('clock','Reference clock · MHz',v.clock)}
 ${field('rail','Measured rail · V','')}${field('frequency','Measured clock · MHz','')}
 ${field('isolated','Output isolation',0,states)}${field('reset','Reset recovery',0,states)}${field('heartbeat','Heartbeat',0,states)}</div>
 <div id="vxReadings"></div></section>
 <section id="vxPanel2"><p>Load independently captured raw BIN files of ${d.capacity} bytes. For a fresh layout with a reserve, supply the separate boot region of ${v.reserve} bytes. The model assumes erased application padding.</p>
 <div class="swFields">${Object.entries(vxSlots).map(([k,name])=>'<label>'+name+'<input type="file" id="vx'+k+'" accept=".bin"></label>').join('')}</div>
 <div class="row"><button id="vxClear">Clear memory files</button><button id="vxPrivate">Save private backup pair</button></div>
 <div id="vxChecks"></div><div id="vxPages"></div></section>
 <section id="vxPanel3"><h3>Review findings</h3><div id="vxIssues"></div></section></section>`)
 const root=el('Home')
 function tab(i){
  Array.from(el('Tabs').children).forEach((b,j)=>{el('Panel'+j).hidden=i!==j;b.setAttribute('aria-pressed',i===j)})
 }
 ;['Builds','Controller','Memory','Findings'].forEach((title,i)=>{
  const b=document.createElement('button');b.textContent=title;b.onclick=()=>tab(i);el('Tabs').append(b)
 })
 let result,request='',timer
 function refresh(){
  result=null;el('Export').disabled=el('Private').disabled=true
  for(const k of ['Builds','Delta','Messages','Readings','Checks','Pages','Issues'])el(k).replaceChildren()
  try{
   if(pending.size){el('Status').textContent='Waiting for '+[...pending].join(', ')+'…';return}
   const r=vxReview(p,entry,files,log,Object.values(errors))
   el('Builds').innerHTML=assistTable(vxBuildHead,r.builds)
   el('Messages').innerHTML=r.diagnostics.length?assistTable(['Profile','Line','Source','Category','Next check'],r.diagnostics.slice(0,30)):''
   el('Readings').innerHTML=assistTable(['Observation','Expected','Recorded','Delta %','State'],r.readings)
   el('Checks').innerHTML=assistTable(vxMemoryHead,r.checks)
   if(r.pages.length)el('Pages').innerHTML='<p>'+r.pages.length+(r.pages.length===1?' differing page':' differing pages')+(r.pages.length>20?' · first 20 shown':'')+'</p>'+assistTable(['Region','Page','Count','Offset','Expected','Observed'],r.pages.slice(0,20))
   el('Issues').innerHTML='<ul>'+r.findings.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'
   el('Status').classList.toggle('vxMismatch',r.checks.some(row=>row[4]==='Mismatch'))
   const first=r.findings.find(x=>x.includes('different byte'))||r.findings[0]
   el('Status').textContent=r.findings.length?r.findings.length+(r.findings.length===1?' finding · ':' findings · ')+first:'Recorded comparisons agree. Independent review required.'
   el('Private').disabled=!r.pair||!v.unit||!r.plan.unit.match(/^[A-Za-z0-9]/)
   el('Export').disabled=false;result=r
   el('Delta').textContent=r.builds.every(row=>row[7]==='Within budget')?
    'Alternate minus primary · flash '+(r.builds[1][2]-r.builds[0][2])+' B · static RAM '+(r.builds[1][3]-r.builds[0][3])+' B':''
  }catch(e){el('Status').textContent=e.message}
 }
 for(const key of ['unit','identity','mode','probe','volts','clock','isolated','reset','heartbeat','rail','frequency']){
  const obj=key in v?v:entry
  el(key).oninput=()=>{
   const next=typeof obj[key]==='number'?+el(key).value:el(key).value.trim()
   if(key==='unit'&&v.unit!==next){
    clearMemory()
    v.identity=el('identity').value=''
    for(const k of ['rail','frequency','reset','isolated','heartbeat']){
     entry[k]=typeof entry[k]==='number'?0:''
     el(k).value=entry[k]
    }
   }
   obj[key]=next;refresh()
  }
 }
 for(const key of ['alternate',...Object.keys(vxSlots)])el(key).onchange=async e=>{
  const file=e.target.files[0],token=tokens[key]=Symbol()
  delete files[key];delete errors[key]
  if(key==='alternate'){files.altLog='';el('Compiler').textContent=''}
  pending.delete(key)
  if(!file){refresh();return}
  pending.add(key);refresh()
  try{
   if(!file.size||file.size>(key==='alternate'?65536:d.capacity))throw Error('Check file size.')
   const bytes=new Uint8Array(await file.arrayBuffer())
   if(tokens[key]===token)files[key]=bytes
  }catch(err){if(tokens[key]===token)errors[key]=(vxSlots[key]||'Alternate ELF')+' · '+err.message}
  finally{if(tokens[key]===token&&modal.open&&root.isConnected){pending.delete(key);refresh()}}
 }
 function clearMemory(){
  for(const key of Object.keys(vxSlots)){
   tokens[key]=null;delete files[key];delete errors[key];pending.delete(key);el(key).value=''
  }
 }
 el('Clear').onclick=()=>{clearMemory();refresh()}
 el('Export').onclick=()=>safe(()=>download('Verification-'+result.builds[0][1]+'.zip',engineeringZip(vxFiles(result)),'application/zip'))
 el('Private').onclick=()=>safe(()=>{
  if(!result?.pair||!confirm('Include both private raw backups and the unit ID in an unencrypted archive? Keep it secure.'))return
  download('Private-backups.zip',engineeringZip({'Original.bin':files.before,'Repeat.bin':files.again,'Record.json':JSON.stringify({board:p.board,unit:v.unit,crc32:ebCRC(files.before),scope:'Matching bytes only. Source, independence and restorability are unverified.'})}),'application/zip')
 })
 el('Source').onclick=()=>safe(()=>download('Source-'+alt.key+'.zip',engineeringZip(ebFiles(p,alt.config)),'application/zip'))
 function finish(data){
  clearTimeout(timer);request='';pending.delete('compiler')
  el('Compile').disabled=el('alternate').disabled=false
  try{
   if(data.error)throw Error(data.error)
   const bytes=Uint8Array.from(atob(data.elf),x=>x.charCodeAt(0))
   ebInspect(alt,bytes);files.alternate=bytes
   el('Compiler').textContent='Alternate ELF inspected.'
  }catch(e){
   files.altLog=e.message.slice(0,32768);errors.alternate='Alternate build failed.'
   el('Compiler').textContent=files.altLog.slice(0,240)
  }
  refresh()
 }
 function receive({data}){if(request&&data?.avrBuild===request&&root.isConnected&&modal.open)finish(data)}
 el('Compile').disabled=!bridge
 if(!bridge)el('Compiler').textContent='Use the Windows app to compile locally or import the alternate ELF.'
 el('Compile').onclick=()=>{
  if(!bridge||request||pending.has('alternate'))return
  request=crypto.randomUUID();pending.add('compiler')
  delete files.alternate;delete errors.alternate;files.altLog=''
  el('alternate').value='';el('Compiler').textContent=''
  el('Compile').disabled=el('alternate').disabled=true;refresh()
  timer=setTimeout(()=>finish({error:'Compiler request timed out.'}),180000)
  try{bridge.postMessage('avrbuild:'+JSON.stringify({id:request,mcu:alt.mcu,opt:alt.config.opt,source:alt.source}))}catch(e){finish({error:e.message})}
 }
 bridge?.addEventListener('message',receive)
 modal.addEventListener('close',()=>{clearTimeout(timer);request='';bridge?.removeEventListener('message',receive)},{once:true})
 tab(0);refresh()
}
