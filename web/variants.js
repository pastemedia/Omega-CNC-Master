// Each alternate controller gets a new study with its own pin and clock defaults.
const mvBoards=Object.keys(ebTargets)
const mvNames=['Build draft','Machine template','Modular assembly']
function mvDefaults(p,c,board){
 const d=fdrProfile(board),base=board===p.board&&c?.board===board?c:ebDefault({board})
 return {mode:'Update',probe:d.paths[0],boot:base.boot,stack:base.stack,opt:base.opt}
}
function mvProject(p,board){
 if(!mvBoards.includes(board))throw Error('Choose a supported build target.')
 if(p.board===board)return {...p}
 if(p.axes>wizardAxisLimit(board))throw Error('Insufficient pin capacity for '+p.axes+' axes.')
 const seed=wizardSeed(p.id)
 const rows=Array.from({length:p.axes},(_,i)=>p.wizardSpec?.rows[i]||wizardAxis(i))
 return setupMachineProject({...seed,board,axes:p.axes,rows}).p
}
function mvMake(p,c,board,source,settings){
 const q=mvProject(p,board),same=p.board===board,d=fdrProfile(board)
 const {mode,probe,boot,stack,opt}=settings
 if(!['Fresh','Update'].includes(mode)||!d.paths.includes(probe))throw Error('Select a compatible programming interface.')
 if(!d.reserves.includes(boot))throw Error('Choose a boot reserve supported by this board.')
 if(probe===1&&(!boot||mode==='Fresh'))throw Error('Serial upload requires a reserved, installed AVR bootloader. Choose ISP for blank chips.')
 if(mode==='Fresh'&&(probe===3||board==='ESP32'))throw Error(board==='ESP32'?'This profile covers an assembled ESP32 module application window.':'Use an SWD study for a bare RP2040.')
 if(board==='STM32'&&boot)throw Error('STM32 analysis links at the flash base. A nonzero boot offset requires a separate linker layout.')
 if(source===0){
  const v=scClean(p.sequenceCore)
  if(v.board!==p.board)throw Error('Build draft uses a different board.')
  q.sequenceCore=scClean(same?v:{...v,...scBase(board),period:v.period,stable:v.stable,watch:v.watch,repeat:v.repeat})
 }else if(source===1)q.sequenceCore=genTemplate(q)
 else if(source===2&&p.assembly){q.assembly=asmClean(p.assembly);q.sequenceCore=asmProgram(board,p.assembly)}
 else throw Error('Apply an assembly or choose a different program.')
 const base=same&&c?.board===board?c:ebDefault(q)
 const profile={...base,boot,stack,opt,studio:true}
 if(!same&&c){
  // Retain logical bank wiring, never copy controller-specific pins or timers.
  for(const k of ['inputs','outputs','pinsIn','pinsOut'])profile[k]=c[k]
 }
 delete profile.elf
 q.embedded=ebClean(profile)
 const plan={...fdrDefault(q),mode,probe,reserve:boot}
 q.rehearsal=fdrClean(plan)
 const project=validate(q),recipe=ebRecipe(project,project.embedded)
 const notices=[]
 if(!same)notices.push('New study · verify example wiring, axis data and board revision.')
 if(mode==='Fresh'&&boot)notices.push('Blank chip · boot space reserved only. Supply a compatible loader separately.')
 if(probe===1)notices.push('Confirm the installed bootloader, fuses and baud rate independently.')
 if(same&&p.deployment&&(p.deployment.boot!==boot||p.deployment.board!==board||(p.deployment.mode==='blank')!==(mode==='Fresh')))notices.push('Existing deployment plan differs. Reconcile before bench work.')
 if(p.benchDesk?.plan.board===board&&p.benchDesk.plan.reserve!==boot)notices.push('Controller setup records a different boot reserve.')
 return {project,recipe,settings:{mode,probe,boot,stack,opt},notices,same,source,tool:mtTool(board)+'-gcc',report:null}
}
function mvAttach(item,bytes){
 const report=ebInspect(item.recipe,bytes)
 const encoded=btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''))
 return {...item,report,project:{...item.project,embedded:{...item.recipe.config,elf:encoded}}}
}
function mvBootReview(item,capture){
 const {project:p,settings:s}=item
 const r=mcuReview(p,capture)
 const errors=r.issues.slice()
 if(s.mode==='Fresh'&&(!r.blank||!r.empty))errors.push('Fresh targets require erased flash and EEPROM.')
 if(s.probe===1&&!r.bootReset)errors.push('Serial upload requires reset into the boot section.')
 if(r.bootReset&&s.boot!==r.boot)errors.push('Fuse boot size differs from the reserve.')
 if(p.benchDesk?.plan.unit&&p.benchDesk.plan.unit!==r.unit)errors.push('Unit differs from Controller setup.')
 return {unit:r.unit,time:capture.record.time,sha256:capture.record.sha256,boot:r.boot,reset:r.bootReset?'Boot':'Application',
  crc:r.rows[1][2],errors:[...new Set(errors)]}
}
function mvCheckpoint(item,version){
 if(item.bootReview?.errors.length)throw Error('Resolve boot review issues before exporting.')
 const {project:p,recipe:r,report}=item
 if(report&&!report.fit)throw Error('Resolve memory overflow before exporting.')
 return bldClean([{version,board:p.board,key:r.key,time:new Date().toISOString(),note:mvNames[item.source],
  sequence:r.v,config:r.config,pins:design(p).pins,evidence:['','',''],
  memory:report?{flash:report.flash,ram:report.ram,crc:report.crc}:null}])[0]
}
function mvRestore(p,data){
 if(data?.format!=='Omega firmware checkpoint 1'||data.id!==p.id||data.axes!==p.axes)throw Error('Checkpoint machine or axis count differs.')
 const [b]=bldClean([data.build])
 if(b.board!==p.board||!b.pins||!b.config.studio)throw Error('Select the original board and pin profile.')
 const project=validate({...p,ioMap:b.pins,sequenceCore:b.sequence,embedded:b.config})
 const recipe=ebRecipe(project,b.config)
 if(recipe.key!==b.key)throw Error('Source ID changed. Open the archived project separately to review its board context.')
 const restored={...b,config:{...b.config}}
 if(data.elf!==undefined){
  const config=ebClean({...b.config,elf:data.elf})
  const report=ebInspect(recipe,Uint8Array.from(atob(config.elf),x=>x.charCodeAt(0)))
  if(!report.fit||!b.memory||['flash','ram','crc'].some(k=>report[k]!==b.memory[k]))throw Error('ELF measurements differ from the checkpoint.')
  restored.config=config
 }else if(b.memory)throw Error('The measured build is missing its ELF.')
 return restored
}
function mvBundle(items,version){
 if(!items.length)throw Error('Select at least one compatible controller.')
 const files={},rows=[],json=x=>JSON.stringify(x,null,2)
 for(const item of items){
  const {project:p,recipe:r,settings:s,tool,notices,report}=item
  const build=mvCheckpoint(item,version)
  const folder=String(mvBoards.indexOf(p.board)+1).padStart(2,'0')+'-'+p.board.split(' ')[0]+'/'
  if(files[folder+'Project.ocnc'])throw Error('Duplicate board selection.')
  const history=(p.buildHistory||[]).filter(b=>b.version.toLowerCase()!==version.toLowerCase())
  const snapshot={...p,buildHistory:[build,...history].slice(0,8)}
  if(item.bootReview)files[folder+'Boot-review.json']=json(item.bootReview)
  files[folder+'Project.ocnc']=json({version:7,project:validate(snapshot)})
  files[folder+'Checkpoint.json']=json({format:'Omega firmware checkpoint 1',id:p.id,axes:p.axes,build,elf:p.embedded.elf})
  files[folder+'Programmer.txt']=[bldScope,p.board,probeChoices[s.probe]+' · '+s.mode,'Boot reserve '+s.boot+' B · '+fdrProfile(p.board).scope,...notices,'No bootloader is included. Do not flash analysis artifacts.'].join('\n')
  for(const [name,value] of Object.entries(ebFiles(p,p.embedded)))files[folder+name]=value
  rows.push([version,p.board,r.mcu,r.key,probeChoices[s.probe],s.mode,s.boot,tool,report?.flash??'',report?.ram??'',report?.spare??'',report?.free??'',report?'Measured':'Source only'])
 }
 files['Targets.csv']=csvTable([['Version','Board','MCU','Source ID','Interface','Mode','Boot B','Compiler','Flash B','Static RAM B','Free flash B','Free RAM B','Status'],...rows])
 files['Start here.txt']=[bldScope,'Each directory is an independent study. Build commands and host replay instructions are inside each folder.',
 'Keep the original project and backup separately. Open Project.ocnc to review a snapshot, or import Checkpoint.json on the same machine and board to stage a previous build. Rollback does not restore a device.',
 'Alternate studies use example mechanics and pin assignments. Compiler and programmer choices are planning aids. CRCs detect stale files only.'].join('\n')
 return files
}
function mvStudio(p,c,stage){
 const bridge=window.chrome?.webview
 const el=k=>document.getElementById('mv'+k)
 const options=rows=>rows.map(([value,name])=>'<option value="'+value+'">'+esc(name)+'</option>').join('')
 const states=mvBoards.map(board=>({board,settings:mvDefaults(p,c,board),include:true}))
 let index=Math.max(0,mvBoards.indexOf(p.board)),source=p.sequenceCore?0:1,tools=null,pending=null,timeout,closed=false
 const current=()=>states[index]
 show('Multi-controller firmware studio',`<div id="mvHome">
 <div class="spread"><strong>${esc(p.id)} · ${esc(p.board)} · ${p.axes} axes</strong>
 <div class="row"><button id="mvDetect">Detect compilers</button><button id="mvRestore">Restore checkpoint</button>
 <input id="mvCheckpoint" hidden type="file" accept=".json"><button id="mvZip" class="primary">Export selected</button></div></div>
 <p>${bldScope} Alternate boards use new example wiring. Exporting leaves the open project unchanged.</p>
 <div class="mvLayout"><div><div class="mvFields"><label>Program<select id="mvSource">${options(mvNames.map((x,i)=>[i,x]))}</select></label>
 <label>Archive version<input id="mvVersion" value="pilot-1" maxlength="40"></label></div>
 <div class="spread"><h3>Controller comparison</h3><button id="mvSelect">Select compatible</button></div>
 <div id="mvList"></div><p id="mvSummary"></p></div>
 <div><div class="spread"><h3 id="mvTitle"></h3><button id="mvReset">Defaults</button></div>
 <div class="mvFields">
 <label>Chip state<select id="mvMode"><option>Update</option><option>Fresh</option></select></label>
 <label>Programmer<select id="mvProbe"></select></label>
 <label>Boot reserve · bytes<select id="mvBoot"></select></label>
 <label>Stack reserve · bytes<input id="mvStack" type="number" min="0"></label>
 <label>Optimization<select id="mvOpt"><option value="s">Size · -Os</option><option value="2">Speed · -O2</option></select></label></div>
 <div id="mvBootBox"><div class="row"><button id="mvCheck">Check AVR backup</button><button id="mvClear">Clear check</button><input type="file" id="mvBackup" accept=".json" hidden></div><p id="mvBootInfo"></p></div>
 <div id="mvSummaryBoard"></div>
 <div class="row"><button id="mvCompile" class="primary">Compile locally</button><button id="mvOpen">Inspect ELF</button><input id="mvElf" type="file" hidden accept=".elf"><button id="mvStage">Stage current board</button></div>
 <p id="mvInfo"></p><details><summary>Compiler settings</summary><pre id="mvCommand"></pre></details>
 <p>Stage transfers the sequence, pins and build profile to Build manager. Programmer choices stay in the exported study. Restore stages a matching build for review before applying.</p></div></div>
 <p id="mvStatus" role="status"></p></div>`)
 const status=text=>el('Status').textContent=text
 el('Source').value=source
 el('Source').options[0].disabled=!p.sequenceCore
 el('Source').options[2].disabled=!p.assembly
 function generate(st){
  st.item=null;st.error=''
  try{
   st.item=mvMake(p,c,st.board,source,st.settings)
   if(st.capture)st.item.bootReview=mvBootReview(st.item,st.capture)
   if(st.board===p.board&&c?.elf&&source===0){
    try{st.item=mvAttach(st.item,Uint8Array.from(atob(c.elf),x=>x.charCodeAt(0)))}
    catch{st.item.notices.push('Draft ELF does not match this profile. Recompile to measure usage.')}
   }
  }catch(e){st.error=e.message}
 }
 const valid=st=>!!st.item&&!st.item.bootReview?.errors.length&&st.item.report?.fit!==false
 const selected=()=>states.filter(st=>st.include)
 function refresh(){
  const st=current(),m=st.item,r=m?.recipe,report=m?.report
  el('List').replaceChildren(...states.map((row,i)=>{
   const wrap=document.createElement('div'),check=document.createElement('input'),b=document.createElement('button')
   check.type='checkbox';check.checked=row.include;check.setAttribute('aria-label','Export '+row.board)
   check.onchange=()=>{row.include=check.checked;refresh()}
   b.setAttribute('aria-pressed',index===i)
   const data=row.item?.report
   const note=!row.item?'Review settings':row.item.bootReview?.errors.length?'Boot conflict':data?data.fit?'Fits · '+data.flash+' B':'Over budget':'Source only'
   b.innerHTML='<span><strong>'+esc(row.board)+'</strong><small>'+mtTool(row.board)+'-gcc · '+(row.item?.recipe.key||'Blocked')+'</small></span><b class="'+(valid(row)?'':'bad')+'">'+note+'</b>'
   b.onclick=()=>{index=i;load()}
   wrap.append(check,b);return wrap
  }))
  const list=selected(),blocked=list.filter(x=>!valid(x)).length
  el('Summary').textContent=list.length+' selected · '+blocked+' blocked · '+list.filter(x=>x.item?.report).length+' measured'
  el('Title').textContent=st.board
  const boot=m?.bootReview
  el('BootBox').hidden=!deploySizes(st.board).length
  el('Clear').hidden=!st.capture
  el('BootInfo').textContent=boot?boot.unit+' · '+boot.reset+' reset · '+boot.boot+' B · CRC32 '+boot.crc+' · '+(boot.errors.join(' ')||'Layout checks matched. Loader behavior unverified.'):'Optional sealed AVR JSON from Controller setup. Only review metadata is exported.'
  el('SummaryBoard').className=valid(st)?'':'bad'
  el('SummaryBoard').innerHTML=!m?esc(st.error):'<strong>'+esc(r.mcu)+' · '+r.v.period+' ms · '+r.v.steps.length+' stages</strong>'+
   [['Flash',r.flash,r.config.boot,report?.flash,report?.spare],['RAM',r.ram,r.config.stack,report?.ram,report?.free]].map(([label,total,reserve,used,left])=>
   '<p>'+label+' · '+(total-reserve)+' B available'+(report?' · '+used+' B used · '+left+' B free':'')+'</p>'+(report?'<progress max="'+total+'" value="'+Math.min(total,total-left)+'"></progress>':'')).join('')+
   (report?'CRC32 · '+report.crc:'Compile or import ELF to measure usage.')+m.notices.map(n=>'<p>'+esc(n)+'</p>').join('')
  const tool=mtTool(st.board)+'-gcc.exe'
  el('Info').textContent=tool+' · '+(!bridge?'Windows required for local compilation':!tools?'Select a trusted compiler':tools.includes(tool)?'Found on PATH · verify independently':'Absent from PATH · select manually')
  el('Command').textContent=r?[tool,...mtArguments(r)].join(' '):'Resolve target settings first.'
  for(const x of el('Home').querySelectorAll('button,input,select'))x.disabled=!!pending
  el('Zip').disabled=!!pending||!!blocked||!list.length
  el('Detect').disabled=!!pending||!bridge
  el('Check').disabled=!!pending||!m
  el('Compile').disabled=!!pending||!bridge||!m||!!boot?.errors.length
  el('Open').disabled=!!pending||!m
  el('Stage').disabled=!!pending||!m?.same||!valid(st)
 }
 function load(){
  const st=current(),d=fdrProfile(st.board)
  el('Probe').innerHTML=options(d.paths.map(n=>[n,probeChoices[n]]))
  el('Boot').innerHTML=options(d.reserves.map(n=>[n,n]))
  for(const k of ['Mode','Probe','Boot','Stack','Opt']){
   const key=k.toLowerCase(),field=el(k)
   field.value=st.settings[key]
   field.oninput=()=>{
    st.settings[key]=k==='Stack'?field.valueAsNumber:['Probe','Boot'].includes(k)?+field.value:field.value
    generate(st);refresh();status('Profile changed. Check the source ID and compiled measurements.')
   }
  }
  refresh()
 }
 function finish(text){
  clearTimeout(timeout);pending=null
  if(!closed){refresh();status(text)}
 }
 function attach(bytes){
  try{
   current().item=mvAttach(current().item,bytes)
   finish('ELF inspected. Review flash and static RAM after reserves.')
  }catch(e){finish('Rejected · '+e.message)}
 }
 function receive({data}){
  if(!pending||closed||!data)return
  if(pending.kind==='detect'&&data.buildTools===pending.id){
   tools=Array.isArray(data.tools)?data.tools:[]
   finish('Available tools · '+(tools.join(', ')||'None found on PATH'))
  }else if(pending.kind==='build'&&data.avrBuild===pending.id){
   if(data.error){
    const reason=bldAnalyze(String(data.error).slice(0,32768))[0]
    return finish('Build failed · '+(reason?reason[3]+' · ':'')+data.error)
   }
   try{attach(Uint8Array.from(atob(data.elf),x=>x.charCodeAt(0)))}catch(e){finish(e.message)}
  }
 }
 function send(kind){
  if(pending||!bridge)return
  const id=crypto.randomUUID(),r=current().item?.recipe
  pending={kind,id};refresh();status(kind==='build'?'Waiting for the trusted compiler…':'Scanning tool names…')
  timeout=setTimeout(()=>finish('Request timed out. Check Windows dialogs.'),kind==='build'?180000:15000)
  try{bridge.postMessage(kind==='build'?'avrbuild:'+JSON.stringify({id,mcu:r.mcu,opt:r.config.opt,source:r.source}):'build-tools:'+id)}
  catch(e){finish(e.message)}
 }
 bridge?.addEventListener('message',receive)
 modal.addEventListener('close',()=>{closed=true;states.forEach(st=>delete st.capture);clearTimeout(timeout);bridge?.removeEventListener('message',receive)},{once:true})
 el('Detect').onclick=()=>send('detect')
 el('Compile').onclick=()=>send('build')
 el('Open').onclick=()=>el('Elf').click()
 el('Check').onclick=()=>el('Backup').click()
 el('Clear').onclick=()=>{
  const st=current()
  delete st.capture
  if(st.item)delete st.item.bootReview
  finish('Backup check cleared. No boot compatibility evidence attached.')
 }
 el('Backup').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file||pending)return
  const st=current()
  pending={kind:'backup'};refresh()
  try{
   if(file.size>500000)throw Error('Select an Omega AVR backup under 500 KB.')
   const raw=JSON.parse(await file.text())
   const capture=await mcuSeal(st.board,raw.unit,raw,true)
   if(closed)return
   const result=mvBootReview(st.item,capture)
   st.capture=capture;st.item.bootReview=result
   finish(result.errors.length?'Boot check needs review.':'Backup checksum and layout checked.')
  }catch(e){finish('Backup rejected · previous selection retained · '+e.message)}
 }
 el('Restore').onclick=()=>el('Checkpoint').click()
 for(const key of ['Elf','Checkpoint'])el(key).onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file||pending)return
  if(key==='Elf'){
   const m=current().item
   m.report=null;delete m.project.embedded.elf
  }
  pending={kind:'file'};refresh()
  try{
   if(file.size>(key==='Elf'?65536:150000))throw Error('File exceeds the inspection limit.')
   const bytes=new Uint8Array(await file.arrayBuffer())
   if(closed)return
   if(key==='Elf')return attach(bytes)
   const b=mvRestore(p,JSON.parse(new TextDecoder().decode(bytes)))
   finish('Checkpoint verified · '+b.version)
   if(confirm('Replace the Build manager draft with '+b.version+' · '+b.board+' · '+b.key+'? The applied project stays unchanged.')){
    stage(b.config,b.sequence,b.pins);modal.close()
   }
  }catch(e){finish('Rejected · '+e.message)}
 }
 el('Stage').onclick=()=>safe(()=>{
  const {project:q}=current().item
  stage(q.embedded,q.sequenceCore,design(q).pins);modal.close()
 })
 el('Select').onclick=()=>{for(const st of states)st.include=valid(st);refresh()}
 el('Reset').onclick=()=>{const st=current();st.settings=mvDefaults(p,null,st.board);generate(st);load();status('Board settings reset to defaults.')}
 el('Source').onchange=()=>{source=+el('Source').value;states.forEach(generate);load()}
 el('Zip').onclick=()=>safe(()=>{
  const version=el('Version').value.trim()
  const files=mvBundle(selected().map(x=>x.item),version)
  download('Controller-studies-'+version+'.zip',engineeringZip(files),'application/zip')
 })
 states.forEach(generate);load()
}
