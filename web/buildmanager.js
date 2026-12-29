// All binaries are data. Only the locally generated analysis recipe reaches the compiler.
const bldEvidence=['Original backup reference','Recovery procedure reference','Independent readback reference']
function bldEvidenceClean(v){
 if(!Array.isArray(v)||v.length!==3||v.some(x=>typeof x!=='string'||x.length>100||/[\x00-\x1f]/.test(x)))throw Error('Use three short recovery references.')
 return v.map(x=>x.trim())
}
const bldScope='Bench simulation only. Generated programs use memory-backed signals. Do not install these artifacts on a controller.'
function bldClean(history){
 if(!Array.isArray(history)||history.length>8)throw Error('Keep up to eight build versions.')
 const names=new Set()
 return history.map(b=>{
  if(typeof b?.version!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(b.version)||names.has(b.version.toLowerCase()))throw Error('Use a unique version of 1–40 letters, numbers, dots, dashes or underscores.')
  names.add(b.version.toLowerCase())
  const config=ebClean(b.config),sequence=scClean(b.sequence)
  if(config.elf||b.board!==config.board||sequence.board!==config.board||typeof b.key!=='string'||!/^[a-f0-9]{8}$/.test(b.key)||
    typeof b.time!=='string'||b.time.length>30||!Number.isFinite(Date.parse(b.time))||typeof b.note!=='string'||b.note.length>500)throw Error('Check the version target, date and recovery note.')
  const {version,board,key,time,note}=b
  let memory=null
  if(b.memory){
   const {flash,ram,crc}=b.memory
   if(![flash,ram].every(n=>Number.isInteger(n)&&n>=0&&n<=5000000)||typeof crc!=='string'||!/^[a-f0-9]{8}$/.test(crc))throw Error('Invalid build measurements.')
   memory={flash,ram,crc}
  }
  const pins=b.pins
  if(pins!==undefined&&(!config.studio||!Array.isArray(pins)||![7,10,13,16].includes(pins.length)||new Set(pins).size!==pins.length||pins.some(n=>!platforms[board][2].includes(n))))throw Error('Invalid saved board pins.')
  return {version,board,key,time,note,config,sequence,memory,...(pins?{pins:pins.slice()}:{}),evidence:bldEvidenceClean(b.evidence??['','',''])}
 })
}
function bldIssue(p,b){
 try{
  if(p.board!==b.board)return 'Controller changed since '+b.version+'.'
  if(!p.embedded||ebRecipe(p,p.embedded).key!==b.key)return 'Applied source or profile differs from '+b.version+'.'
  if(!b.memory||!p.embedded.elf)return 'No measured ELF in the version or applied build.'
  const r=ebInspect(ebRecipe(p,p.embedded),Uint8Array.from(atob(p.embedded.elf),c=>c.charCodeAt(0)))
  if(!r.fit||r.crc!==b.memory.crc||r.flash!==b.memory.flash||r.ram!==b.memory.ram)return 'Build measurements differ or exceed the memory budget.'
  return ''
 }catch(e){return e.message}
}
function bldAnalyze(text){
 if(typeof text!=='string'||text.length>32768)throw Error('Use a build log up to 32,768 characters.')
 const rules=[
  [/no such file or directory|cannot find -l|file not found/i,'Missing dependency','Check the target headers, libraries and compiler installation.'],
  [/undefined reference|multiple definition|unresolved external/i,'Link failed','Check declarations, linked objects and the target linker script.'],
  [/overflowed by|will not fit|region .* full|out of memory/i,'Memory overflow','Compare flash and SRAM budgets with the linker report.'],
  [/unrecognized command.line option|unknown mcu|bad value|unknown cpu|unsupported target/i,'Target mismatch','Match the GCC family, CPU and target flags to the selected board.'],
  [/permission denied|access is denied/i,'Access blocked','Review access to the trusted toolchain and temporary folder.'],
  [/timed out|timeout/i,'Timeout','Check toolchain availability and local build logs.'],
  [/fatal error|error:|gcc failed/i,'Compiler error','Inspect the first error and its source location.'],
  [/warning:/i,'Warning','Review the warning. Omega compiles with warnings treated as errors.']
 ]
 const rows=[]
 text.split(/\r?\n/).forEach((line,i)=>{
  const rule=rules.find(r=>r[0].test(line))
  if(rule)rows.push([i+1,rule[1],line.slice(0,240),rule[2]])
 })
 return rows
}
function bldImage(recipe,bytes,kind,report){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>5000000)throw Error('Select a nonempty image up to 5 MB.')
 let raw=bytes
 if(kind==='HEX'){
  if(recipe.target)throw Error('This analysis target uses a flat BIN file.')
  raw=deployImage(recipe.config.board,bytes)
 }else if(kind!=='BIN')throw Error('Choose Intel HEX or raw BIN.')
 if(raw.length>recipe.flash-recipe.config.boot)throw Error('Image exceeds the available flash window.')
 if(report){
  if(kind==='HEX')ebCompare(recipe,report,bytes)
  else{
   if(report.image.length!==raw.length)throw Error('BIN and linked program lengths differ.')
   const at=raw.findIndex((b,i)=>b!==report.image[i])
   if(at>=0)throw Error('BIN mismatch at byte '+at+'.')
  }
 }
 return {kind,length:raw.length,crc:ebCRC(raw),matched:!!report}
}
function bldHistoryFiles(history){
 return {'Versions.json':JSON.stringify({format:'Omega builds 1',history:bldClean(history)},null,2),
  'Versions.csv':csvTable([['Version','Board','Source ID','UTC','Flash B','Static RAM B','Program CRC32','Recovery note'],...history.map(b=>[b.version,b.board,b.key,b.time,b.memory?.flash??'',b.memory?.ram??'',b.memory?.crc||'',b.note])])}
}
function bldBundle(p,config,report,image,diagnostics,note,evidence){
 const recipe=ebRecipe(p,config)
 const review={scope:bldScope,board:p.board,source:recipe.key,compiler:mtTool(p.board)+'-gcc',image,
  recovery:bldEvidenceClean(evidence),diagnosticCount:diagnostics.length,
  elf:report?{fit:report.fit,flash:report.flash,ram:report.ram,crc:report.crc}:null}
 const steps=[bldScope,'Analysis target · '+p.board+' / '+recipe.mcu,'Source ID · '+recipe.key,
  !report?'ELF missing. Compile the generated source and inspect its linked memory map.':report.fit?'ELF within modeled budgets.':'HOLD · memory reserve exceeded.',
  image?.matched?'Comparison image matches the loaded program bytes.':'No confirmed image comparison.',
  'CRC32 checks accidental changes only. Verify provenance independently.',
  'For real equipment retain original vendor firmware, controller settings, unit identity, recovery media and independent readback evidence. Check the vendor recovery procedure on an isolated fixture.',
  'For this simulation, recover the saved project and version profile, rebuild and compare the program measurements.',
  ...bldEvidence.map((k,i)=>k+' · '+(review.recovery[i]||'Missing')),
  'References are operator notes and have not been independently verified.',
  'Recovery note',note||'None']
 if(image?.rejected)steps.push('Rejected artifact · '+image.rejected)
 if(diagnostics.length)steps.push('Review '+diagnostics.length+' diagnostic messages in Diagnostics.csv.')
 return {...ebFiles(p,config),...bldHistoryFiles(p.buildHistory||[]),
  'Build-review.json':JSON.stringify(review,null,2),'Recovery.txt':steps.join('\n'),
  'Diagnostics.csv':csvTable([['Log line','Current source','Category','Action'],...diagnostics.map(([n,c,line,action])=>[n,genLocation(recipe,line),c,action])])}
}
function bldView(){
 return `<section class="panel" id="bldHome">
 <div class="spread"><h2>Build manager</h2><div class="row"><button id="bldWorkspace" class="primary">Machine workspace</button><button id="bldModules">Modular builder</button><button id="bldLine">Virtual commissioning</button><button id="bldStudio" class="primary">Firmware studio</button><button id="bldSequence">Sequence editor</button><button id="bldProfile">Target settings</button><button id="bldZip" class="primary">Export build ZIP</button></div></div>
 <p>${bldScope}</p>
 <div id="bldBanner"></div><p id="bldMessage" role="status"></p>
 <div class="row"><button id="bldVerify" class="primary">Verify build and hardware</button><button id="bldCycle" class="primary">Automation studio</button><button id="bldMotion">First motion</button><button id="bldWatch">Hardware monitor</button><button id="bldRecovery">Recovery studio</button><button id="bldChip">Fresh chip wizard</button><button id="bldBoard">Motherboard designer</button><button id="bldVariants" class="primary">Multi-controller studio</button><button id="bldHardware" class="primary">Controller setup</button><button id="bldReload">Reload applied build</button><button id="bldDefault">New target profile</button><button id="bldExample">Use example sequence</button></div>
 <div id="bldGrid"><div><h3>Source project</h3>
 <div class="bldFields"><label>Optimization<select id="bldOpt"><option value="s">Size · -Os</option><option value="2">Speed · -O2</option></select></label>
 <label>Boot reserve · B<input type="number" id="bldBoot" min="0"></label><label>Stack reserve · B<input type="number" id="bldStack" min="0"></label></div>
 <div class="row"><button id="bldTools">Detect tools</button><button id="bldCompile" class="primary">Compile locally</button><button id="bldApply">Apply build</button></div>
 <p id="bldToolInfo"></p>
 <label>Source file<select id="bldFile"></select></label><pre id="bldSource"></pre>
 </div><div><h3>Artifact inspection</h3>
 <label>Linked Omega ELF<input id="bldElf" type="file" accept=".elf"></label><div id="bldMemory"></div>
 <label>Comparison image · Intel HEX or flat BIN<input id="bldImage" type="file" accept=".hex,.bin"></label><p id="bldResult"></p>
 <h3>Build diagnostics</h3><textarea id="bldLog" aria-label="Build log" maxlength="32768" rows="4" placeholder="Paste GCC and linker messages here"></textarea><div id="bldErrors"></div>
 </div></div>
 <h3>Versions and recovery</h3>
 <div class="bldFields"><label>Version<input id="bldName" maxlength="40" placeholder="bench-1.0"></label><label>Saved version<select id="bldVersions"></select></label></div>
 <div class="bldFields" id="bldEvidence"></div>
 <label>Recovery note<textarea id="bldNote" rows="2" maxlength="500" placeholder="Record a backup reference and rollback checks"></textarea></label>
 <div class="row"><button id="bldKeep">Save version</button><button id="bldLoad">Load into editor</button><button id="bldRemove">Remove version</button><button id="bldImport">Import versions</button><button id="bldDeploy">Deployment review</button></div>
 <p id="bldCompare"></p><p>Versions retain the sequence, build settings and measurements. Keep the ZIP separately for source and ELF files. Applying replaces the project sequence and build profile. Save the project to keep changes. No flash operations.</p></section>`
}
function startBuildManager(){
 const el=k=>$('#bld'+k),root=el('Home'),bridge=window.chrome?.webview
 let stagedPins,config,sequence,recipe,report,image,files={},generation=0,request='',timer
 el('Evidence').innerHTML=bldEvidence.map((k,i)=>'<label>'+k+'<input id="bldRef'+i+'" maxlength="100" placeholder="Document ID or file name"></label>').join('')
 const evidence=()=>bldEvidence.map((k,i)=>el('Ref'+i).value)
 function restoreNotes(b){
  el('Note').value=b?.note||''
  bldEvidence.forEach((k,i)=>el('Ref'+i).value=b?.evidence[i]||'')
 }
 const project=()=>({...job,ioMap:stagedPins||job.ioMap,sequenceCore:sequence})
 const message=(s,bad=false)=>{el('Message').textContent=s;el('Message').className=bad?'bad':''}
 const versions=()=>job.buildHistory||[]
 const picked=()=>versions()[+el('Versions').value]
 function compare(){
  const b=picked()
  el('Load').disabled=!b||b.board!==job.board
  el('Remove').disabled=!b
  el('Compare').textContent=!b?'No saved versions yet.':b.time+' · '+(b.memory?'Measured ELF':'Source only')+' · '+b.board+' · '+(recipe?.key===b.key?'Same source ID':'Source differs')+
   (report&&b.memory?' · Flash change '+(report.flash-b.memory.flash)+' B · RAM change '+(report.ram-b.memory.ram)+' B · '+(report.crc===b.memory.crc?'Same program CRC':'Different program CRC'):' · Measurements unavailable for comparison')+' · '+b.note
 }
 function menu(){
  el('Versions').replaceChildren(...versions().map((b,i)=>new Option(b.version+' · '+b.key,i)))
  compare()
 }
 function diagnostics(){
  const rows=bldAnalyze(el('Log').value)
  el('Errors').innerHTML=rows.length?assistTable(['Log line','Current source','Category','Next check'],rows.slice(0,50).map(([n,c,line,a])=>[n,genLocation(recipe,line),c,a])):'<p>No recognized messages. Check the full build log.</p>'
  return rows
 }
 function preview(){
  const data=files[el('File').value]
  el('Source').textContent=data instanceof Uint8Array?data.length+' bytes · CRC32 '+ebCRC(data):data||''
 }
 function render(){
  generation++;recipe=null;report=null;image=null;files={}
  el('Memory').textContent='Compile or load a matching ELF to measure memory.'
  el('Result').textContent='No comparison image loaded.'
  el('Banner').textContent=job.board
  try{
   const v=ebClean(config),r=ebRecipe(project(),v)
   const bundle=ebFiles(project(),r.config)
   recipe=r;files=bundle
   el('Banner').innerHTML=[['Board',job.board],['Target',r.mcu],['Source ID',r.key],['Toolchain',mtTool(job.board)+'-gcc']].map(([k,x])=>'<div>'+k+'<strong>'+esc(x)+'</strong></div>').join('')
   message((v.studio?'Firmware studio · '+job.id+' · '+(stagedPins?'Draft pin map · ':''):'Generated analysis project · ')+r.v.steps.length+' sequence stages · '+r.v.period+' ms scan')
   if(v.elf){
    report=ebInspect(r,Uint8Array.from(atob(v.elf),c=>c.charCodeAt(0)))
    el('Memory').innerHTML=[['Flash',r.flash,report.spare],['Static RAM',r.ram,report.free]].map(([label,total,left],i)=>
     '<div><b>'+label+' · '+(i?report.ram:report.flash)+' B</b><progress max="'+total+'" value="'+Math.min(total,total-left)+'"></progress>'+left+' B after reserves</div>').join('')+
     '<p>Program CRC32 · '+esc(report.crc)+' · '+(report.fit?'Within modeled budgets':'HOLD · reserve exceeded')+'</p>'
   }
  }catch(e){message(e.message,true);if(config.elf)delete config.elf}
  el('File').replaceChildren(...Object.keys(files).map(k=>new Option(k,k)));preview()
  el('Compile').disabled=!bridge||!recipe||!!request
  el('Zip').disabled=el('Image').disabled=el('Elf').disabled=!recipe
  el('Apply').disabled=!recipe||report?.fit===false
  el('Keep').disabled=!recipe||versions().length>=8
  el('Verify').disabled=!recipe||!!request
  diagnostics();compare()
 }
 function load(c,s,pins){
  stagedPins=pins?.slice()
  config=structuredClone(c);sequence=structuredClone(s)
  el('Opt').value=c.opt;el('Boot').value=c.boot;el('Stack').value=c.stack
  el('Log').value='';diagnostics();render()
 }
 function reload(){
  load(job.embedded||ebDefault(job),job.sequenceCore)
  const b=versions().find(x=>x.key===recipe?.key&&x.board===job.board)
  restoreNotes(b)
  if(b){el('Versions').value=versions().indexOf(b);compare()}
 }
 function change(){
  delete config.elf
  config.opt=el('Opt').value;config.boot=el('Boot').valueAsNumber;config.stack=el('Stack').valueAsNumber
  render()
 }
 function accept(bytes){
  ebInspect(recipe,bytes)
  config.elf=btoa(Array.from(bytes,n=>String.fromCharCode(n)).join(''))
  render()
 }
 function finish(){
  clearTimeout(timer);request=''
  el('Verify').disabled=!recipe
  el('Compile').disabled=!recipe||!bridge;el('Tools').disabled=!bridge||!ebTargets[job.board]
  for(const k of ["Cycle","Motion","Recovery","Watch","Chip","Board","Variants","Hardware","Workspace","Modules","Line",'Studio','Opt','Boot','Stack','Default','Reload','Example','Import','Versions'])el(k).disabled=false
  el('Elf').disabled=el('Image').disabled=el('Zip').disabled=!recipe
  el('Keep').disabled=!recipe||versions().length>=8
  el('Apply').disabled=!recipe||report?.fit===false;compare()
 }
 function receive({data}){
  if(!request||!root.isConnected)return
  if(data?.buildTools===request){
   const tools=['gcc','size','objcopy'].map(t=>mtTool(job.board)+'-'+t+'.exe')
   el('ToolInfo').textContent=tools.map(t=>t+(data.tools.includes(t)?' found':' absent from PATH')).join(' · ')+'. Verify the compiler independently.'
   finish()
  }else if(data?.avrBuild===request){
   finish()
   try{
    if(data.error)throw Error(data.error)
    accept(Uint8Array.from(atob(data.elf),c=>c.charCodeAt(0)))
   }catch(e){el('Log').value=e.message.slice(0,32768);diagnostics();message('Build failed · '+e.message.slice(0,150),true)}
  }
 }
 function send(build){
  if(!bridge||request)return
  if(build){delete config.elf;el('Log').value='';diagnostics();render();if(!recipe)return}
  generation++;request=crypto.randomUUID()
  el('Verify').disabled=true
  for(const k of ["Cycle","Motion","Recovery","Watch","Chip","Board","Variants","Hardware","Workspace","Modules","Line",'Studio','Compile','Tools','Opt','Boot','Stack','Default','Reload','Example','Import','Versions','Load','Remove','Keep','Apply','Elf','Image','Zip'])el(k).disabled=true
  const payload=build?'avrbuild:'+JSON.stringify({id:request,mcu:recipe.mcu,opt:recipe.config.opt,source:recipe.source}):'build-tools:'+request
  if(build)message('Select the trusted local compiler. Waiting for build…')
  timer=setTimeout(()=>{finish();message('Tool request timed out. Check the compiler dialog.',true)},build?180000:15000)
  try{bridge.postMessage(payload)}catch(e){finish();message(e.message,true)}
 }
 el('Verify').onclick=()=>safe(()=>{
  if(!request&&recipe)vxDesk({...project(),embedded:config},el('Log').value)
 })
 el('Tools').onclick=()=>send(false)
 el('Compile').onclick=()=>send(true)
 el('Tools').disabled=!bridge||!ebTargets[job.board]
 el('ToolInfo').textContent=bridge?'Detection checks executable names on PATH without running them. Select a trusted compiler manually.':'Use the Windows app for tool detection and compilation, or export source to build externally.'
 for(const k of ['Elf','Image'])el(k).onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  if(k==='Elf'){delete config.elf;render()}
  const token=++generation
  image=null;el('Result').textContent='Reading…'
  try{
   if(file.size>(k==='Elf'?65536:5000000))throw Error('File exceeds the inspection limit.')
   const bytes=new Uint8Array(await file.arrayBuffer())
   if(token!==generation)return
   if(k==='Elf')accept(bytes)
   else{
    image=bldImage(recipe,bytes,file.name.split('.').pop().toUpperCase(),report)
    el('Result').textContent=image.kind+' · '+image.length+' bytes · CRC32 '+image.crc+' · '+(image.matched?'Exact program match':'Size check only. Load ELF first for comparison.')
   }
  }catch(err){
   if(token!==generation)return
   image={rejected:err.message,matched:false}
   el('Result').textContent='Rejected · '+err.message
  }
 }
 el('Log').oninput=diagnostics;el('File').onchange=preview
 for(const k of ['Opt','Boot','Stack'])el(k).oninput=change
 el('Studio').disabled=!Object.hasOwn(ebTargets,job.board)
 const stageProgram=v=>{const next={...config,studio:true};delete next.elf;restoreNotes();load(next,v,stagedPins)}
 el("Line").onclick=()=>safe(()=>lbStudio(project(),stageProgram))
 el("Modules").onclick=()=>safe(()=>asmStudio(project(),stageProgram))
 el("Workspace").onclick=()=>safe(()=>asmStudio(project(),stageProgram,true))
 el("Hardware").onclick=()=>safe(()=>bdStudio(job))
 el("Variants").onclick=()=>safe(()=>mvStudio(project(),config,(c,v,pins)=>{restoreNotes();load(c,v,pins)}))
 el("Cycle").onclick=()=>safe(()=>cyStudio({...project(),embedded:config},next=>{save(next);stagedPins=undefined;load(next.embedded,next.sequenceCore)}))
 el("Motion").onclick=()=>safe(()=>fmStudio(job))
 el("Watch").onclick=()=>safe(()=>hwStudio({...project(),embedded:config}))
 el("Recovery").onclick=el("Chip").onclick=e=>safe(()=>{
  if(!recipe)throw Error('Resolve build profile errors before opening the wizard.')
  cdStudio({...project(),embedded:config},next=>{save(next);stagedPins=undefined;load(next.embedded,next.sequenceCore)},e.currentTarget===el("Recovery"))
 })
 el("Board").onclick=()=>safe(()=>bxStudio({...project(),embedded:config},next=>{job=next;markDirty();editor();toast("Board and build applied. Save the project to retain changes.")}))
 el('Studio').onclick=()=>safe(()=>genStudio(project(),config,(next,seq,pins)=>{
  restoreNotes()
  load(next,seq,pins)
 }))
 el('Reload').onclick=reload
 el('Default').onclick=()=>{restoreNotes();load(ebDefault(job),sequence)}
 el('Example').disabled=!ebTargets[job.board]
 el('Example').onclick=()=>{restoreNotes();load(ebDefault(job),scExample(job))}
 function save(p){job=validate(p);markDirty();menu();el('Keep').disabled=!recipe||versions().length>=8;message('Updated. Save the project to retain changes.')}
 el('Apply').onclick=()=>safe(()=>{
  if(confirm(stagedPins?'Apply the draft board pins, sequence and build profile? Recheck dependent wiring and commissioning records.':'Replace the project sequence and embedded build settings with this draft?')){
   save({...project(),embedded:config})
   stagedPins=undefined
   message('Applied. Save the project to keep this build. Recheck wiring after pin changes.')
  }
 })
 el('Keep').onclick=()=>safe(()=>{
  const b={board:job.board,version:el('Name').value.trim(),note:el('Note').value,key:recipe.key,time:new Date().toISOString(),config:recipe.config,sequence,...(config.studio?{pins:design(project()).pins}:{}),evidence:evidence(),
   memory:report?{flash:report.flash,ram:report.ram,crc:report.crc}:null}
  save({...job,buildHistory:bldClean([b,...versions()])})
  el('Name').value=''
 })
 el('Versions').onchange=compare
 el('Load').onclick=()=>{
  const b=picked()
  load(b.config,b.sequence,b.pins);restoreNotes(b)
  if(recipe&&recipe.key!==b.key)message('Project context changed. Regenerated source differs from the saved version.',true)
 }
 el('Remove').onclick=()=>safe(()=>{
  if(confirm('Remove this saved build version?'))save({...job,buildHistory:versions().filter(b=>b!==picked())})
 })
 el('Import').onclick=()=>pick('.json',s=>{
  if(!root.isConnected||request)return
  const data=JSON.parse(s)
  if(data.format!=='Omega builds 1')throw Error('Choose Versions.json from a build archive.')
  const history=bldClean(data.history)
  if(confirm('Replace the version list? The applied build is unchanged.'))save({...job,buildHistory:history})
 })
 el('Zip').onclick=()=>safe(()=>download('Build-review.zip',engineeringZip(bldBundle(project(),config,report,image,diagnostics(),el('Note').value,evidence())),'application/zip'))
 for(const [k,n] of [['Sequence',34],['Profile',35],['Deploy',42]])el(k).onclick=()=>{guidedMode=false;tab=n;editor()}
 bridge?.addEventListener('message',receive)
 linkCleanup=()=>{generation++;request='';clearTimeout(timer);bridge?.removeEventListener('message',receive);linkCleanup=()=>{}}
 menu();reload()
}
