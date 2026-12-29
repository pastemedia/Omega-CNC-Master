// Controller setup records observations only. Memory captures never enter the project.
const bdSignals=['Machine wiring removed','Ground continuity checked','Reset network reviewed','Programmer pinout checked']
const bdScope='USB IDs identify adapters only. Use isolated fixtures with all machinery disconnected. ISP resets the target. Only the fixed LED test can write from this window.'
function bdDefault(p){
 const plan=p.rehearsal?.board===p.board?p.rehearsal:fdrDefault(p)
 return {plan,fixture:false,checks:bdSignals.map(()=>false),notes:''}
}
function bdClean(raw){
 const plan=fdrClean(raw?.plan)
 const {fixture,checks,notes}=raw
 if(typeof fixture!=='boolean'||fixture&&chipProfiles[plan.board][0]!=='ATmega328P'||
  !Array.isArray(checks)||checks.length!==bdSignals.length||!checks.every(x=>typeof x==='boolean')||
  typeof notes!=='string'||notes.length>500)throw Error('Check the controller setup record.')
 return {plan,fixture,checks:checks.slice(),notes}
}
function bdFactory(a){
 if(!a)return false
 const [low,high,ext,lock]=a.record.config
 return a.record.signature==='1E950F'&&low===98&&high===217&&(ext&7)===7&&(lock&63)===63&&
  a.flash.length===32768&&a.eeprom.length===1024&&a.flash.every(x=>x===255)&&a.eeprom.every(x=>x===255)
}
function bdAudit(p,raw,session={}){
 const v=bdClean(raw),plan=v.plan,board=plan.board,d=fdrProfile(board)
 if(p.board!==board)throw Error('Controller changed. Start a new setup.')
 const {a,b,post,inventory,log='',candidate}=session
 const usb=usbReview(board,inventory?.devices||[],null,log)
 const ports=inventory?cdxPorts(inventory.ports,inventory.hints,inventory.devices):[]
 const issues=v.fixture?[]:fdrIssues(p,plan)
 if(v.fixture){
  if(!/^[A-Za-z0-9]/.test(plan.unit))issues.push('Enter the isolated fixture unit ID.')
  if(plan.mode!=='Fresh'||plan.probe!==0||plan.reserve!==0)issues.push('The fixture requires Fresh, AVR ISP and no boot reserve.')
  if(plan.identity.toUpperCase()!=='1E950F'||+plan.volts!==5||+plan.clock!==1)issues.push('Check the fixture signature, 5 V reference and factory 1 MHz CPU clock.')
 }
 bdSignals.forEach((label,i)=>{if(!v.checks[i])issues.push('Confirm · '+label)})
 issues.push(...usb.findings)
 if(!inventory)issues.push('Windows USB and COM inventory pending.')
 else{
  const type=[['ISP'],['UART','Mega','Uno'],['SWD','STM'],['UF2'],['UART']][plan.probe]||[]
  const matches=usb.groups.filter(g=>type.includes(g.route))
  if(matches.length!==1||matches[0].count!==1||inventory.devices.some(x=>x.id===matches[0].id&&x.problem!==0))
   issues.push('Check interface selection, adapter count and Windows driver status.')
 }
 const probes=usb.current.filter(x=>x.id==='16C0:05DC')
 const isp=probes.length===1&&probes[0].problem===0
 const reports=[]
 for(const cap of [a,b,post])if(cap&&(cap.record.board!==board||cap.record.unit!==plan.unit))throw Error('Capture belongs to another target.')
 if(d.avr){
  if(candidate&&candidate.length>fdrLayout(plan).end)issues.push('Application crosses the planned boot boundary.')
  if(candidate&&!a)issues.push('Read a baseline before checking the application against fuse settings.')
  if(!a||!b)issues.push('Collect two independent AVR snapshots.')
  if(a){
   const target=v.fixture?{board}:p
   const base=mcuReview(target,a,b)
   reports.push(['Baseline',base])
   issues.push(...base.issues)
   if(!v.fixture&&plan.mode==='Fresh'&&(!base.blank||!base.empty))issues.push('Fresh plan requires erased flash and EEPROM.')
   if(!v.fixture&&plan.probe===1&&(!base.bootReset||plan.reserve!==base.boot))issues.push('Serial boot entry or reserve disagrees with the captured fuses.')
   if(!v.fixture&&base.bootReset&&plan.reserve!==base.boot)issues.push('Boot reserve differs from the reset configuration.')
   if(candidate){
    if(candidate.length>base.start){
     issues.push('Application crosses the fuse-defined boot boundary.')
    }else{
     const test=mcuReview(target,a,post,candidate)
     reports.push(['Application readback',test])
     issues.push(...test.issues)
    }
   }else if(post){
    const test=mcuReview(target,a,post)
    reports.push(['Recovery',test]);issues.push(...test.issues)
   }
   if(post&&b&&post.record.time<=b.record.time)issues.push('Readback must follow both baselines.')
  }
  if(v.fixture){
   if(!isp)issues.push('Connect exactly one working USBasp.')
   if(!bdFactory(a)||!bdFactory(b))issues.push('Two erased factory ATmega328P captures required.')
  }
 }else if(session.external){
  const review=fdrReview(p,plan,session.external)
  issues.push(...review.issues)
  reports.push(['External flash',review])
 }else issues.push('Supply the backup and readback files from an external programmer.')
 if(p.fwParams)issues.push(...fwpReview(p,p.fwParams.current).errors)
 const write=v.fixture&&!issues.length&&session.liveA===true&&session.liveB===true&&!post&&!candidate
 return {v,d,usb,ports,isp,reports,issues:[...new Set(issues)],write}
}
function bdFiles(p,raw,session){
 const r=bdAudit(p,raw,session)
 const files={'Setup.json':JSON.stringify(r.v,null,2),
  'Review.txt':[p.id,p.board,bdScope,r.v.fixture?'Isolated 328P test fixture':'Board plan',...r.issues,...r.usb.advice,
   'Raw memory is excluded. Keep the original sealed backup files separately. A matching comparison is not hardware approval.'].join('\n'),
  'Serial.csv':csvTable([['Port','USB ID','Adapter hint','Windows status'],...r.ports]),
  'USB.csv':csvTable([['ID','Adapter','Count','Status'],...r.usb.groups.map(g=>[g.id,g.name,g.count,g.problems.join(' / ')])]),
  'Regions.csv':csvTable([['Test','Region','Bytes','Expected CRC32','Differences','First offset','Values'],...r.reports.flatMap(([label,report])=>(report.rows||[]).map(row=>[label,...row]))]),
  'Captures.csv':csvTable([['Slot','Origin','Time','Signature','SHA-256'],...['a','b','post'].filter(k=>session[k]).map(k=>{
   const data=session[k].record
   return [k,session['live'+k.toUpperCase()]?'USBasp':'Imported',data.time,data.signature,data.sha256]
  })])}
 if(session.candidate)files['Candidate.txt']='Bytes '+session.candidate.length+' · CRC32 '+ebCRC(session.candidate)
 if(session.external)for(const [k,data] of Object.entries(fdrFiles(p,r.v.plan,session.external)))files['Memory/'+k]=data
 if(r.d.avr&&r.reports.length)files['Chip.csv']=csvTable([['Property','Reading'],...r.reports[0][1].info])
 if(p.fwParams)for(const [k,value] of Object.entries(fwpFiles(p,p.fwParams)))files['Parameters/'+k]=value
 return files
}
function bdStudio(p){
 const bridge=window.chrome?.webview,board=p.board,d=fdrProfile(board)
 let v=structuredClone(p.benchDesk?.plan.board===board?p.benchDesk:bdDefault(p))
 // Saved observations cannot attest to the current physical connection.
 v.checks.fill(false)
 const plan=v.plan,el=k=>document.getElementById('bd'+k)
 let s={},pending=null,timer,closed=false,report
 const fixture=chipProfiles[board][0]==='ATmega328P'
 const slots={a:'First baseline',b:'Repeat baseline',post:'Readback'}
 const opts=items=>items.map(([k,x])=>'<option value="'+k+'">'+esc(x)+'</option>').join('')
 show('Controller setup and commissioning',`<section id="bdHome">
 <div class="spread"><strong>${esc(board)} · ${esc(d.part)}</strong><div class="row"><button id="bdSave">Apply record</button><button id="bdZip" class="primary">Report ZIP</button></div></div>
 <p>${bdScope}</p>
 <div class="bdGrid"><div><h3>1 · Identify the target</h3>
 <label>Setup path<select id="bdPath"><option value="board">Controller board</option>${fixture?'<option value="fixture">Isolated blank 328P · LED test</option>':''}</select></label>
 <div id="bdFields">
 <label>Unit ID<input id="bdunit" maxlength="48"></label><label>Observed ${d.avr?'signature':'part'}<input id="bdidentity" maxlength="64"></label>
 <label>Mode<select id="bdmode"><option>Fresh</option><option>Update</option></select></label>
 <label>Programmer<select id="bdprobe">${opts(d.paths.map(n=>[n,probeChoices[n]]))}</select></label>
 <label>Logic reference · V<input id="bdvolts" inputmode="decimal" maxlength="15"></label>
 <label>Clock · MHz<input id="bdclock" inputmode="decimal" maxlength="15"></label>
 <label>Boot reserve · B<select id="bdreserve">${opts(d.reserves.map(n=>[n,n]))}</select></label>
 </div><p id="bdExpected"></p>
 <h3>2 · Inspect connections</h3>
 ${bdSignals.map((label,i)=>'<label class="bdCheck"><input type="checkbox" id="bdCheck'+i+'">'+label+'</label>').join('')}
 <label>Bench notes<textarea id="bdNotes" maxlength="500"></textarea></label></div>
 <div><div class="spread"><h3>3 · USB and serial</h3><button id="bdScan">Scan Windows</button></div>
 <div id="bdPorts"></div>
 <label>Programmer log · session only<textarea id="bdLog" placeholder="Paste a single session to check signature and connection errors" maxlength="32768"></textarea></label>
 <div id="bdMemory" ${d.avr?'':'hidden'}><h3>4 · Memory comparison</h3>
 ${Object.entries(slots).map(([k,name])=>'<div class="bdSlot"><strong>'+name+'</strong><button id="bdRead'+k+'">Read</button><button id="bdOpen'+k+'">Import</button><button id="bdKeep'+k+'">Backup</button><input hidden type="file" accept=".json" id="bdFile'+k+'"></div>').join('')}
 <p>Read with USBasp or import sealed Omega AVR JSON. Backups include private memory. Save each separately before leaving.</p>
 <label id="bdAppLabel">Application HEX for comparison only<input id="bdApp" type="file" accept=".hex"></label>
 <button id="bdLED" hidden>Program and verify PB5 test</button><div id="bdRegions"></div></div>
 <div ${d.avr?'hidden':''}><h3>4 · External programmer files</h3>
 <p>Raw BIN only. Supply full ${d.capacity} byte windows, a separate application and any required boot section. Confirm the source unit independently.</p>
 ${Object.entries(fdrSlots).map(([k,label])=>'<label>'+label+'<input id="bdRaw'+k+'" type="file" accept=".bin"></label>').join('')}
 <button id="bdCompare">Compare memory</button><div id="bdExternal"></div></div>
 <div id="bdStatus" role="status"></div></div>
 <div><h3>Review and next steps</h3><div id="bdIssues"></div>
 <h3>Controller parameters</h3><div id="bdParams"></div>
 <div id="bdLinks">${[[55,'Firmware parameters'],[38,'Fresh chip study'],[54,'Controller diagnostics'],[61,'Deployment rehearsal']].map(([n,label])=>'<button data-tab="'+n+'">'+label+' →</button>').join('')}</div>
 <p>Apply record saves observations and the board plan. Logs, scans and memory remain session only. Opening another tool closes this session.</p></div></div></section>`)
 const fields=['unit','identity','mode','probe','volts','clock','reserve']
 function populate(){
  for(const k of fields)el(k).value=plan[k]
  el('Path').value=v.fixture?'fixture':'board'
  bdSignals.forEach((_,i)=>el('Check'+i).checked=v.checks[i])
  el('Notes').value=v.notes
 }
 const status=msg=>el('Status').textContent=msg
 function invalidate(){
  if(!d.avr)for(const k of Object.keys(fdrSlots))el('Raw'+k).value=''
  s={};el('Log').value=el('App').value=''
  v.checks.fill(false)
  bdSignals.forEach((_,i)=>el('Check'+i).checked=false)
  status('Target changed. Repeat the connection checks and captures.')
 }
 function render(){
  if(closed)return
  report=null
  for(const x of el('Home').querySelectorAll('button,input,textarea,select'))x.disabled=!!pending
  for(const k of ['probe','mode','reserve'])el(k).disabled=!!pending||v.fixture
  el('Expected').textContent=v.fixture?'Separate factory chip only · PB5 LED with resistor · 5 V reference · 1 MHz CPU. No machine connections.':d.scope+' · '+d.volts+' V · '+d.mhz+' MHz reference'
  el('Scan').disabled=!!pending||!bridge
  el('AppLabel').hidden=v.fixture
  el('LED').hidden=!v.fixture
  el('LED').disabled=true
  el('LED').textContent=s.post?'Readback received · review results':s.candidate?'Repeat setup before programming':'Program and verify PB5 test'
  for(const k of Object.keys(slots)){
   const blocked=!!pending||!d.avr||!plan.unit||k!=='a'&&!s.a||k==='post'&&!s.b
   el('Open'+k).disabled=blocked
   el('Read'+k).disabled=true
   el('Keep'+k).disabled=!!pending||!s[k]
   el('Keep'+k).textContent=s[k]?'Save '+k.toUpperCase():'Backup'
  }
  el('Regions').replaceChildren()
  el('External').replaceChildren()
  el('Rawloader').parentElement.hidden=plan.mode!=='Fresh'||!plan.reserve
  el('Ports').textContent=bridge?'Scan without opening serial ports.':'Windows desktop required for live inventory and USBasp. File review is available offline.'
  try{
   report=bdAudit(p,v,s)
   const {issues,usb,ports,reports}=report
   if(s.inventory)el('Ports').innerHTML=assistTable(['Interface','ID','Status'],[
    ...ports.map(row=>[row[0],row[1],row[3]]),...usb.groups.filter(g=>g.route||g.id==='16C0:05DC').map(g=>[g.name+' × '+g.count,g.id,g.problems.join(', ')])
   ])+'<p>'+esc(usb.advice.join(' '))+'</p>'
   el('Issues').innerHTML=issues.length?'<ul>'+issues.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':esc(s.post?'Comparisons match. Review the physical fixture independently.':'Recorded checks match. Confirm actual hardware independently.')
   if(!d.avr&&reports.length)el('External').innerHTML=assistTable(['Region','Bytes','Changed','First','Status'],reports[0][1].checks)
   if(d.avr)for(const [label,r] of reports)el('Regions').innerHTML+='<h4>'+label+'</h4>'+assistTable(['Region','Bytes','Changed','First'],r.rows.map(a=>[a[0],a[1],a[3],a[4]]))
   if(d.avr&&reports.length)el('Regions').innerHTML+='<details><summary>Chip and boot diagnostics</summary>'+assistTable(['Property','Reading'],reports[0][1].info)+'</details>'
   for(const k of Object.keys(slots))el('Read'+k).disabled=el('Open'+k).disabled||!bridge||!report.isp||!v.checks.every(Boolean)||plan.probe!==0
   el('LED').disabled=!!pending||!bridge||!report.write
  }catch(e){el('Issues').textContent=e.message}
  el('Zip').disabled=el('Save').disabled=!!pending||!report
 }
 function finish(msg){
  clearTimeout(timer);pending=null;status(msg);render()
 }
 function start(q,msg){
  pending=q;status(msg);render()
  timer=setTimeout(()=>{
   if(pending!==q)return
   if(q.key)s.liveA=s.liveB=false
   finish('No response. Wait for any native operation to finish. Recheck the target before retrying.')
  },q.key?660000:60000)
 }
 function send(q,...commands){
  start(q,'Waiting for Windows. Keep the isolated fixture connected.')
  try{for(const cmd of commands)bridge.postMessage(cmd)}catch(e){finish(e.message)}
 }
 function clearFrom(k){
  if(k==='a'){delete s.a;s.liveA=false;if(v.fixture)delete s.candidate}
  if(k!=='post'){delete s.b;s.liveB=false}
  delete s.post;s.livePOST=false
 }
 async function accept(q,data,live){
  try{
   const capture=await mcuSeal(board,plan.unit,live?{...data,format:mcuFormat,board,unit:plan.unit,time:new Date().toISOString()}:data,!live)
   if(closed||pending!==q)return
   s[q.key]=capture;s['live'+q.key.toUpperCase()]=live
   finish(slots[q.key]+' · '+(live?'USBasp':'Verified file checksum')+' · '+capture.record.signature)
  }catch(e){if(pending===q)finish(e.message)}
 }
 function receive({data}){
  const q=pending
  if(!q||!data||closed)return
  try{
   if(q.id&&data.request===q.id){
    q.id=null
    if(!data.snapshot)return finish(data.error||'No snapshot returned.')
    return accept(q,data.snapshot,true)
   }
   if(!q.scan)return
   if(q.usb&&data.request===q.usb){q.devices=usbDevices(data.devices);q.usb=null}
   else if(q.token&&data.token===q.token){
    if(!Array.isArray(data.serialPorts))throw Error(data.serialError||'Serial inventory unavailable.')
    q.ports=data.serialPorts.filter(x=>/^COM[1-9]\d{0,3}$/.test(x));q.hints=data.hints||{};q.token=null
   }else return
   if(!q.usb&&!q.token){s.inventory={ports:q.ports,hints:q.hints,devices:q.devices};finish('Windows inventory updated. Verify the exact target separately.')}
  }catch(e){finish(e.message)}
 }
 bridge?.addEventListener('message',receive)
 modal.addEventListener('close',()=>{closed=true;clearTimeout(timer);pending=null;s={};report=null;bridge?.removeEventListener('message',receive)
  for(const file of modal.querySelectorAll('#bdHome input[type=file]'))file.value=''},{once:true})
 el('Scan').onclick=()=>{
  delete s.inventory;s.liveA=s.liveB=false
  const q={scan:true,usb:'usb-list:'+crypto.randomUUID(),token:crypto.randomUUID()}
  send(q,q.usb,'listen::115200:5:'+q.token)
 }
 for(const k of Object.keys(slots)){
  el('Read'+k).onclick=()=>safe(()=>{
   mcuUnit(plan.unit);clearFrom(k)
   const id='mcu:'+(board==='Mega 2560'?'2560':'328p')+':'+crypto.randomUUID()
   send({id,key:k},id)
  })
  el('Keep'+k).onclick=()=>download(plan.unit+'-'+k+'.json',JSON.stringify(s[k].record),'application/json')
  el('Open'+k).onclick=()=>el('File'+k).click()
  el('File'+k).onchange=async e=>{
   const file=e.target.files[0];e.target.value=''
   if(!file)return
   clearFrom(k)
   const q={key:k};start(q,'Checking backup…')
   try{
    if(file.size>500000)throw Error('Expected a sealed AVR backup under 500 KB.')
    await accept(q,JSON.parse(await file.text()),false)
   }catch(e){if(pending===q)finish(e.message)}
  }
 }
 el('App').onchange=async e=>{
  const file=e.target.files[0];delete s.candidate
  if(!file){status('Application removed. Comparing recovery against the original.');return render()}
  const q={};start(q,'Checking application layout…')
  try{
   if(file.size>5000000)throw Error('Maximum HEX size is 5 MB.')
   const bytes=new Uint8Array(await file.arrayBuffer())
   if(q!==pending)return
   s.candidate=deployImage(board,bytes)
   finish('Application loaded for comparison only.')
  }catch(e){if(q===pending)finish(e.message)}
 }
 for(const k of Object.keys(fdrSlots))el('Raw'+k).onchange=()=>{delete s.external;status('Files changed. Compare again.');render()}
 el('Compare').onclick=async()=>{
  const q={}
  delete s.external
  start(q,'Reading external programmer files…')
  try{
   const files={}
   for(const k of Object.keys(fdrSlots)){
    const file=el('Raw'+k).files[0]
    if(!file)continue
    if(file.size>d.capacity)throw Error('File exceeds this flash window.')
    files[k]=new Uint8Array(await file.arrayBuffer())
   }
   if(q!==pending)return
   const review=fdrReview(p,plan,files)
   s.external=files
   finish(review.issues.length?'Review file and plan issues.':'Flash comparisons match. Verify provenance separately.')
  }catch(e){if(pending===q)finish(e.message)}
 }
 el('LED').onclick=()=>safe(()=>{
  if(!bdAudit(p,v,s).write||pending||!bridge)return
  s.candidate=deployImage(board,new TextEncoder().encode(blink(3)))
  const id='fixture-led:'+crypto.randomUUID()
  send({id,key:'post'},id)
 })
 for(const k of fields)el(k).oninput=()=>{
  s.liveA=s.liveB=false
  plan[k]=['reserve','probe'].includes(k)?+el(k).value:el(k).value
  if(['unit','probe','mode','reserve','identity'].includes(k))invalidate()
  render()
 }
 el('Path').onchange=()=>{
  v.fixture=el('Path').value==='fixture'
  Object.assign(plan,v.fixture?{mode:'Fresh',reserve:0,probe:0}:fdrDefault(p),{identity:'',clock:'',volts:'',unit:''})
  invalidate();populate();render()
 }
 bdSignals.forEach((_,i)=>el('Check'+i).onchange=()=>{v.checks[i]=el('Check'+i).checked;if(!v.checks[i])s.liveA=s.liveB=false;render()})
 el('Notes').oninput=()=>{v.notes=el('Notes').value}
 el('Log').oninput=()=>{s.log=el('Log').value;render()}
 el('Zip').onclick=()=>safe(()=>download('Controller-review.zip',engineeringZip(bdFiles(p,v,s)),'application/zip'))
 el('Save').onclick=()=>safe(()=>{
  if(!v.fixture&&job.rehearsal&&JSON.stringify(job.rehearsal)!==JSON.stringify(plan)&&!confirm('Replace the applied deployment rehearsal plan with these observations?'))return
  job=validate({...job,benchDesk:v,...(!v.fixture?{rehearsal:plan}:{})})
  markDirty();status('Record applied. Save the project to keep observations.')
 })
 for(const b of el('Links').children)b.onclick=()=>{modal.close();tab=+b.dataset.tab;editor()}
 el('Params').textContent=p.fwParams?p.fwParams.current.family+' · '+p.fwParams.current.rows.length+' axes · '+fwpReview(p,p.fwParams.current).errors.length+' parameter errors. Applied drafts included in report.':'No applied parameters. Configure GRBL, Marlin or FluidNC in Firmware parameters.'
 populate();render()
}
