// Receive-only evidence. A USB model or firmware banner cannot verify a physical controller.
const cdxDemo=`Grbl 1.1h ['$' for help]
[VER:1.1h.20190825:]
$3=0
$13=0
$20=1
$22=0
$100=250.000
$101=250.000
$102=400.000
$110=1200
$111=1200
$112=600
ALARM:1
<Alarm|MPos:0,0,0|FS:0,0|Pn:X>`
const cdxMarlin=`FIRMWARE_NAME:Marlin 2.1.2 SOURCE_CODE_URL:example
echo: M92 X80.00 Y80.00 Z400.00 E93.00
echo: M203 X200 Y200 Z5 E25
echo: M201 X1000 Y1000 Z100 E500
echo: M204 P500 R1000 T600`
const cdxFamilies=['GRBL','grblHAL','FluidNC','Marlin']
const cdxDefaults=()=>({port:'',hint:'',baud:115200,seconds:5,history:[],reads:[]})
function cdxClean(v){
 const safe=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\x00-\x1f]/.test(s)
 if(!v||!safe(v.port,7)||v.port&&!/^COM[1-9]\d{0,3}$/.test(v.port)||!safe(v.hint,60)||
 !linkRates.includes(v.baud)||![2,5,10].includes(v.seconds)||!Array.isArray(v.history)||v.history.length>8)throw Error('Check the connection profile and backup count.')
 const history=v.history.map(b=>{
  if(!safe(b?.name,48)||!b.name.trim()||!safe(b.key,8)||!/^[a-f0-9]{8}$/.test(b.key)||!safe(b.board,100)||
   !safe(b.time,30)||!Number.isFinite(Date.parse(b.time))||!cdxFamilies.includes(b.family)||!safe(b.version,32)||!b.version||
   typeof b.example!=='boolean'||!b.values||typeof b.values!=='object'||Array.isArray(b.values))throw Error('Invalid diagnostics snapshot.')
  const pairs=Object.entries(b.values)
  const pattern=b.family==='Marlin'?/^M(?:92|201|203|204|205)\.[A-Z]$/:/^\$(?:0|[1-9]\d{0,3})$/
  if(!pairs.length||pairs.length>512||pairs.some(([k,n])=>!pattern.test(k)||!Number.isFinite(n)||Math.abs(n)>1e9))throw Error('Invalid snapshot values.')
  const {name,key,board,time,family,version,example}=b
  const record={name:name.trim(),key,board,time,family,version,example,values:Object.fromEntries(pairs)}
  if(b.serial!==undefined){
   const s=b.serial
   if(!safe(s?.port,7)||!/^COM[1-9]\d{0,3}$/.test(s.port)||!linkRates.includes(s.baud)||!safe(s.hint,60))throw Error('Invalid serial origin.')
   record.serial={port:s.port,baud:s.baud,hint:s.hint}
  }
  return record
 })
 return {port:v.port,hint:v.hint,baud:v.baud,seconds:v.seconds,history,reads:devBank(v.reads)}
}
function cdxParse(p,text){
 const log=linkParse(text),issues=new Set(usbDiagnostics(p.board,text).findings)
 const families=new Set(),versions=new Set(),values={},duplicates=new Set()
 const add=(name,v)=>{families.add(name);if(v)versions.add(v)}
 const marlin={},marlinSeen=new Set()
 let bad=0,resends=0,errors=0
 for(const raw of text.split(/\r\n?|\n/)){
  const line=raw.trim().replace(/^echo:\s*/i,'')
  const banner=/^(?:FIRMWARE_NAME:\s*|start\s+)?Marlin\s+(\d[\w.-]{0,30})/i.exec(line)
  if(banner)add('Marlin',banner[1])
  const fluid=/^(?:\[MSG:(?:INFO:\s*)?)?FluidNC\s+v?(\d[\w.-]{0,30})/i.exec(line)
  if(fluid)add('FluidNC',fluid[1])
  const hal=/^grblHAL\s+(\d[\w.-]{0,30})/i.exec(line)
  if(hal||/^\[FIRMWARE:grblHAL\]/i.test(line))add('grblHAL',hal?.[1])
  if(/^(?:Resend:|rs\s+\d)|checksum mismatch/i.test(line))resends++
  if(/^(?:error:|ALARM:|!!)/i.test(line))errors++
  const cmd=/^(M(?:92|201|203|204|205))\b(.*)$/i.exec(line)
  if(cmd){
   const parts=cmd[2].split(';')[0].trim().split(/\s+/)
   for(const part of parts){
    const m=/^([A-Z])([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/i.exec(part)
    if(!m||Math.abs(+m[2])>1e9){bad++;continue}
    const key=cmd[1].toUpperCase()+'.'+m[1].toUpperCase()
    if(marlinSeen.has(key))duplicates.add(key)
    marlinSeen.add(key);marlin[key]=+m[2]
   }
  }
 }
 if(log.versions.length){
  if(!families.has('FluidNC')&&!families.has('grblHAL'))families.add('GRBL')
  if(!families.has('FluidNC'))log.versions.forEach(v=>versions.add(v))
 }
 const family=families.size===1?[...families][0]:'Unknown'
 const version=versions.size===1?[...versions][0]:''
 if(families.size!==1||!version)issues.add('Use a single firmware banner and version from one device session.')
 if(family==='Marlin')Object.assign(values,marlin)
 else if(family!=='Unknown')Object.assign(values,Object.fromEntries(log.registers))
 log.duplicates.forEach(k=>duplicates.add(k))
 for(const k of duplicates)delete values[k]
 const mixed=!!(marlinSeen.size&&family!=='Marlin'||log.registers.size&&family==='Marlin')
 if(mixed)issues.add('Parameter syntax and firmware family disagree. Separate device sessions.')
 if(duplicates.size)issues.add('Repeated parameters excluded · '+[...duplicates].join(', '))
 if(bad+log.malformed)issues.add((bad+log.malformed)+' invalid records. Check baud rate, boundaries and log format.')
 if(resends)issues.add(resends+' resend or checksum reports. Check cable quality and baud rate.')
 if(errors)issues.add(errors+' error or alarm records. Inspect the fault list before continuing.')
 if(text.length>=32768)issues.add('Log reached the capture limit. Check the last record.')
 if(log.frames.some(f=>f.state!=='Idle'))issues.add('Non-idle status received. Review the capture in Controller link.')
 if(family==='GRBL'&&!/^1\.1[a-z]?$/i.test(version))issues.add('GRBL version is outside the 1.1 worksheet profile.')
 if(family!=='Unknown'&&!p.controller.toLowerCase().includes(family.toLowerCase()))issues.add('Firmware family differs from or is unspecified in the project controller profile.')
 if(version&&/\d+\.\d+/.test(p.firmware)&&!p.firmware.toLowerCase().includes(version.toLowerCase()))issues.add('Reported firmware differs from the equipment record.')
 if(values.$20===1&&values.$22===0)issues.add('Soft limits are reported on while homing is off. Verify the homing plan.')
 if(family==='GRBL'){
  const missing=[...Object.keys(linkNames),...Array.from({length:12},(_,i)=>100+10*Math.floor(i/3)+i%3)].filter(k=>values['$'+k]===undefined)
  if(missing.length)issues.add('Partial GRBL report · '+missing.length+' standard settings absent. Only listed values can be backed up.')
  const setup=p[axisMode(p)]
  if(setup&&axisMode(p)==='grblSetup')setup.rows.forEach((a,i)=>{
   for(const [base,expected] of [[100,a.pulses*a.micro*a.ratio/a.lead],[110,a.rate],[120,a.accel],[130,a.travel]]){
    const id='$'+(base+i)
    if(values[id]!==undefined&&Math.abs(expected-values[id])>.00051)issues.add(id+' · '+linkLabel(id)+' differs from worksheet '+Number(expected.toFixed(3))+'.')
   }
  })
 }
 if(family==='Marlin')issues.add('Selected motion fields only. Check reporting units, tool index and firmware build before comparing.')
 const size=Object.keys(values).length
 if(!size)issues.add('No supported numeric settings. A banner alone is insufficient for a backup.')
 if(size>512)issues.add('Use at most 512 parameters per backup.')
 const valid=family!=='Unknown'&&!!version&&!mixed&&!duplicates.size&&!bad&&!log.malformed&&text.length<32768&&size>0&&size<=512
 return {family,version,values,valid,issues:[...issues],frames:log.frames.length,errors,resends,
  faults:log.events.filter(e=>e.type==='Fault').map(e=>[e.line,e.message])}
}
function cdxDiff(report,baseline){
 const prior=baseline?.values||{}
 const keys=[...new Set([...Object.keys(prior),...Object.keys(report.values)])].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
 return keys.map(k=>{
  const a=prior[k],b=report.values[k]
  return [k,k.startsWith('$')?linkLabel(k):({M92:'Steps per unit',M201:'Acceleration',M203:'Maximum feed',M204:'Acceleration mode',M205:'Advanced motion'})[k.split('.')[0]],
   a??'',b??'',!baseline?'Reported':a===undefined?'Added':b===undefined?'Missing':a===b?'Match':'Changed']
 })
}
function cdxPorts(ports,hints,devices){
 const usb=usbDevices(devices)
 return ports.map(port=>{
  const hint=hints[port]||'',m=/^VID ([0-9A-F]{4}) · PID ([0-9A-F]{4})$/i.exec(hint)
  const id=m?(m[1]+':'+m[2]).toUpperCase():''
  const rows=usb.filter(d=>d.id===id)
  return [port,id||'—',usbModels[id]?.[0]||'Unidentified',!id?'No unique adapter hint':!rows.length?'No present USB match':rows.length>1?'Multiple matching devices':usbFault(rows[0].problem)]
 })
}
function cdxArchive(v){
 v=cdxClean(v)
 const files={'Diagnostics.json':JSON.stringify({format:'Omega diagnostics 1',profile:cdxClean(v)},null,2)}
 v.reads.forEach((b,i)=>files['Modbus-'+(i+1)+'.csv']=csvTable([['Table','Offset','Tag','Value','Request','Reply'],...devPairs(b.map,b.text).map(x=>{const r=b.map.rows[x.index];return [mdbTables[r.fc],r.offset,r.tag,x.value,x.tx,x.rx]})]))
 v.history.forEach((b,i)=>files['Backup-'+(i+1)+'.csv']=csvTable([['Parameter','Value'],...Object.entries(b.values)]))
 return files
}
function cdxView(){
 return `<section class="panel" id="cdxHome">
 <div class="spread"><h2>Controller diagnostics</h2><button onclick="safe(cvStudio)">Controller profiles</button><button id="cdxDevice">Device comparison</button><button onclick="tab=62;editor()">Live monitor</button><div class="row"><button id="cdxImport">Import archive</button><button id="cdxZip" class="primary">Export report ZIP</button></div></div>
 <p>Receive only · Opening a port can reset the board. Use an isolated test fixture with motors, tools and machine wiring disconnected. USB identifiers are model hints only.</p>
 <div id="cdxTools"><label>COM port<select id="cdxPort"><option value="">Refresh to select</option></select></label>
 <label>Baud<select id="cdxRate"></select></label><label>Duration<select id="cdxTime"></select></label>
 <button id="cdxScan">Refresh USB and ports</button><button id="cdxListen">Listen</button><button id="cdxSave">Remember profile</button></div>
 <p id="cdxState" role="status"></p><div id="cdxPorts"></div>
 <div id="cdxGrid"><div>
 <div class="spread"><h3>Controller session</h3><div class="row"><button id="cdxFile">Open log</button><button id="cdxApplied">Applied log</button></div></div>
 <textarea id="cdxText" aria-label="Controller session text" rows="10" spellcheck="false" placeholder="Paste one device log with a firmware banner and settings."></textarea>
 <div class="row"><button id="cdxExample">GRBL example</button><button id="cdxMarlin">Marlin example</button><span id="cdxSource"></span></div>
 <p>Numeric $ settings or Marlin M92, M201, M203, M204 and M205 fields. Only reported values are retained. Protect private device logs.</p>
 </div><div>
 <div id="cdxSummary"></div><div id="cdxIssues"></div><div id="cdxFaults"></div></div></div>
 <div class="spread"><h3>Parameter backups</h3><label><input type="checkbox" id="cdxChanges"> Differences only</label></div>
 <div id="cdxManage"><label>Backup name<input id="cdxName" maxlength="48" placeholder="Before service"></label><button id="cdxAdd" class="primary">Keep snapshot</button>
 <label>Compare session with<select id="cdxBase"></select></label><button id="cdxLoad">Inspect saved values</button><button id="cdxDelete">Remove</button></div>
 <p id="cdxInfo" role="status"></p><p id="cdxCompare"></p><div id="cdxRows"></div>
 <p>Keep up to eight snapshots per project. Save the project to retain changes. The ZIP includes the connection profile, saved parameters and session analysis. Serial log text stays out of this report. Saved Modbus pairs include their bytes and endpoint. Backups cannot restore a controller.</p>
 </section>`
}
function startConnectionDesk(){
 const el=k=>$('#cdx'+k),root=el('Home'),bridge=window.chrome?.webview
 let profile=cdxClean(job.connectionDesk||cdxDefaults()),report,rows=[],source='',example=false,viewing=null
 let serial,ports=[],hints={},devices=[],pending=null,timeout
 const info=s=>el('Info').textContent=s
 const baseline=()=>profile.history[+el('Base').value]
 function save(next){
  profile=cdxClean(next);job=validate({...job,connectionDesk:profile});markDirty()
  info('Updated. Save the project to retain changes.')
 }
 function options(box,items,value){
  box.replaceChildren(...items.map(([key,label])=>new Option(label,key)));box.value=value
 }
 function menu(i=0){
  options(el('Base'),profile.history.length?profile.history.map((b,j)=>[j,b.name+' · '+b.family+' '+b.version+(b.example?' · Example':'')]):[[-1,'No snapshots']],profile.history.length?i:-1)
  el('Delete').disabled=el('Load').disabled=!profile.history.length
 }
 function draw(){
  const text=el('Text').value
  report=null;rows=[]
  if(viewing)report={...viewing,issues:['Saved parameter values only. Live fault evidence is unavailable.'],faults:[],frames:0,valid:false}
  else if(text.trim())try{report=cdxParse(job,text)}catch(e){info(e.message)}
  const b=baseline(),issues=[...(report?.issues||[])]
  el('Source').textContent=source+(example?' · Training data':'')
  el('Summary').innerHTML=[['Firmware',report?report.family+' '+report.version:'—'],['Settings',report?Object.keys(report.values).length:0],['XYZ frames',report?.frames||0]].map(([k,v])=>'<div>'+k+'<strong>'+esc(v)+'</strong></div>').join('')
  el('Add').disabled=!report?.valid||profile.history.length>=8
  if(profile.history.length>=8)issues.push('Archive full. Export before removing a snapshot.')
  if(b&&(b.board!==job.board||b.key!==linkKey(job)))issues.push('Baseline belongs to different project settings.')
  if(report&&b&&b.example!==example)issues.push('Training and non-training data selected. Treat comparison as illustrative.')
  if(viewing&&viewing.key!==linkKey(job))issues.push('Inspected snapshot belongs to different project settings.')
  if(report&&b&&b.family!==report.family)issues.push('Firmware families differ. Comparison unavailable.')
  else if(report){
   if(b&&b.version!==report.version)issues.push('Firmware version changed since the baseline.')
   rows=cdxDiff(report,b)
  }
  el('Issues').replaceChildren(...issues.map(msg=>{const p=document.createElement('p');p.textContent=msg;return p}))
  el('Faults').innerHTML=report?.faults.length?assistTable(['Line','Controller event'],report.faults.slice(0,30)):''
  const diffs=rows.filter(x=>x[4]!=='Match')
  el('Compare').textContent=(b?b.name+' · '+b.time+' · '+(rows.length?diffs.length+(diffs.length===1?' difference':' differences'):'No comparison'):'Choose a log and keep a named snapshot to begin.')
  const show=b&&el('Changes').checked?diffs:rows
  el('Rows').innerHTML=show.length?assistTable(['Parameter','Function','Baseline','Session','Result'],show):''
 }
 function load(text,origin,training=false){
  serial=undefined;viewing=null;source=origin;example=training||[cdxDemo,cdxMarlin,linkSample].includes(text.trim())
  el('Text').value=text;info('');draw()
 }
 function status(msg){
  const busy=!!pending,port=el('Port').value
  for(const k of ['Device','Rate','Time','Port','Save','File','Text','Example','Marlin','Import','Load','Applied','Add','Delete','Zip'])el(k).disabled=busy
  if(!busy){menu(+el('Base').value);draw()}
  el('Applied').disabled=busy||!job.controllerLink
  el('Scan').disabled=busy||!bridge
  el('Listen').disabled=busy||!bridge||!port||!ports.includes(port)
  el('Save').disabled=busy||!port
  el('State').textContent=msg
 }
 function configure(){
  options(el('Rate'),linkRates.map(n=>[n,n]),profile.baud)
  options(el('Time'),[2,5,10].map(n=>[n,n+' s']),profile.seconds)
  ports=[];hints={};devices=[];el('Ports').replaceChildren()
  options(el('Port'),[['',profile.port?profile.port+' · Saved':'Refresh to select']],'')
  status(bridge?'Refresh before listening.':'Windows app required for USB and serial access. Offline log review is available.')
 }
 function finish(msg){clearTimeout(timeout);pending=null;status(msg)}
 function receive({data}){
  if(!pending||!data)return
  const q=pending
  if(q.usb&&data.request===q.usb){
   try{devices=usbDevices(data.devices)}catch{devices=[];q.usbError=true}
   q.usb=null
  }else if(q.token&&data.token===q.token){
   if(data.serialError)return finish(data.serialError)
   if(q.port){
    if(data.port!==q.port||data.baud!==q.baud||data.seconds!==q.seconds)return finish('Unexpected capture details. Previous log retained.')
    if(!data.serialText?.trim())return finish('No data received. Check the baud rate and whether the device sends unsolicited reports. Previous log retained.')
    load(data.serialText,'Serial · '+q.port+' · '+q.baud+' baud · '+q.seconds+' s · '+new Date().toISOString())
    serial={port:q.port,baud:q.baud,hint:hints[q.port]||''}
    return finish('Received '+data.serialText.length+' characters.')
   }
   if(!Array.isArray(data.serialPorts))return finish('Port inventory unavailable.')
   q.ports=data.serialPorts.filter(x=>/^COM[1-9]\d{0,3}$/.test(x));q.hints=data.hints||{};q.token=null
  }else return
  if(q.usb||q.token)return
  ports=q.ports;hints=q.hints
  const inventory=cdxPorts(ports,hints,devices)
  const matched=ports.includes(profile.port)&&profile.hint===hints[profile.port]&&inventory.some(a=>a[0]===profile.port&&a[3]===usbFault(0))
  options(el('Port'),[['','Select a port'],...ports.map(x=>[x,x])],matched?profile.port:'')
  el('Ports').innerHTML=ports.length?assistTable(['Port','VID / PID','Adapter hint','Windows status'],inventory):'<p>No COM ports enumerated. Check Device Manager and the adapter driver.</p>'
  const other=devices.filter(d=>usbModels[d.id]&&!inventory.some(a=>a[1]===d.id))
  if(other.length)el('Ports').innerHTML+=assistTable(['Other known interface','VID / PID','Windows status'],other.map(d=>[usbModels[d.id][0],d.id,usbFault(d.problem)]))
  finish(ports.length+' ports · '+(q.usbError?'USB inventory unavailable':devices.length+' USB devices')+(profile.port&&!matched?' · Saved port absent, ambiguous or adapter changed. Verify before selecting.':''))
 }
 function request(port){
  if(!bridge||pending||port&&!ports.includes(port))return
  const q={token:crypto.randomUUID(),port,baud:+el('Rate').value,seconds:+el('Time').value,usb:port?null:'usb-list:'+crypto.randomUUID()}
  if(!port){ports=[];devices=[];el('Ports').replaceChildren();el('Port').replaceChildren()}
  pending=q;status(port?'Waiting for receive-only capture…':'Reading Windows inventory…')
  timeout=setTimeout(()=>finish('Request timed out. Check Windows device availability.'),60000)
  try{
   if(q.usb)bridge.postMessage(q.usb)
   bridge.postMessage(['listen',port,q.baud,q.seconds,q.token].join(':'))
  }catch{finish('Windows bridge unavailable.')}
 }
 el('Device').onclick=()=>deviceCheck(job,()=>profile,save)
 el('Scan').onclick=()=>request('')
 el('Listen').onclick=()=>request(el('Port').value)
 el('Port').onchange=()=>status('Verify the selected port and independent device identity before listening.')
 el('Save').onclick=()=>safe(()=>{
  const port=el('Port').value
  save({...profile,port,hint:hints[port]||'',baud:+el('Rate').value,seconds:+el('Time').value})
  el('State').textContent='Remembered '+port+' · '+profile.baud+' baud · '+profile.seconds+' s'
 })
 el('Text').oninput=()=>{
  const t=el('Text').value
  serial=undefined;viewing=null;source='Pasted';example=!!t&&(example||[cdxDemo,cdxMarlin,linkSample].includes(t.trim()))
  info('');draw()
 }
 el('Example').onclick=()=>load(cdxDemo,'GRBL',true)
 el('Marlin').onclick=()=>load(cdxMarlin,'Marlin',true)
 el('Applied').onclick=()=>load(job.controllerLink.text,'Controller link',job.controllerLink.source==='Example')
 el('File').onclick=()=>pick('.txt,.log',s=>{if(root.isConnected&&!pending)load(s,'File')})
 el('Add').onclick=()=>safe(()=>{
  if(!report?.valid||!el('Name').value.trim())throw Error('Enter a name for an unambiguous parameter report.')
  const entry={name:el('Name').value,key:linkKey(job),board:job.board,time:new Date().toISOString(),family:report.family,version:report.version,values:report.values,example,serial}
  save({...profile,history:[entry,...profile.history]});menu();el('Name').value='';draw()
 })
 el('Load').onclick=()=>{
  viewing=baseline();source='Saved · '+viewing.name;example=viewing.example;el('Text').value='';draw()
 }
 el('Delete').onclick=()=>{
  if(!confirm('Remove the selected parameter snapshot from the project?'))return
  if(viewing===baseline())load('','')
  save({...profile,history:profile.history.filter((b,i)=>i!==+el('Base').value)});menu();draw()
 }
 el('Changes').onchange=el('Base').onchange=draw
 el('Import').onclick=()=>pick('.json',s=>{
  if(!root.isConnected||pending)return
  const file=JSON.parse(s)
  if(file.format!=='Omega diagnostics 1')throw Error('Select Diagnostics.json from a diagnostics report.')
  const next=cdxClean(file.profile)
  if(!confirm('Replace the saved profile and all snapshots?'))return
  save(next);menu();load('','');configure()
 })
 el('Zip').onclick=()=>safe(()=>{
  const files=cdxArchive(profile)
  files['Comparison.csv']=csvTable([['Parameter','Function','Baseline','Session','Result'],...rows])
  files['Adapters.csv']=csvTable([['Port','USB ID','Adapter','Status'],...cdxPorts(ports,hints,devices)])
  files['Readme.txt']=['Controller diagnostics · '+job.id,'Receive-only assessment. USB hints and firmware banners cannot establish device identity.',
   'Only reported numeric fields are included. Missing values are unknown. No restoration or hardware approval.',
   'Source · '+(source||'None'),example?'Training example':'Verify provenance independently.',
   'USB status reflects parent device nodes. No live electrical measurements.'].join('\n')
  files['Analysis.json']=JSON.stringify({project:job.id,board:job.board,controller:job.controller,source,example,baseline:baseline()?.name,report,findings:Array.from(el('Issues').children,x=>x.textContent)},null,2)
  download('Controller-diagnostics.zip',engineeringZip(files),'application/zip')
 })
 bridge?.addEventListener('message',receive)
 linkCleanup=()=>{pending=null;clearTimeout(timeout);bridge?.removeEventListener('message',receive);linkCleanup=()=>{}}
 menu();configure()
}
