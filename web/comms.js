// GRBL 1.1 log review. Nothing in this module transmits to a serial device.
const linkRates=[9600,19200,38400,57600,115200,230400]
const linkScope='Receive-only review. Controller-reported positions are not encoder measurements. Verify units, wiring, identity and firmware independently. No motion or configuration writes.'
const linkSample=`Grbl 1.1h ['$' for help]
[VER:1.1h.20190825:]
$3=0
$5=0
$13=0
$100=250.000
$101=250.000
$102=400.000
ok
<Idle|MPos:0,0,0|FS:0,0|WCO:0,0,0>
<Run|MPos:2.5,1,0|FS:350,8000|A:S>
<Run|MPos:5,2,0|FS:350,8000|A:S>
<Hold:0|MPos:6,2,0|FS:0,0|Pn:XH>
ALARM:1
<Alarm|MPos:6,2,0|FS:0,0|Pn:X>`
const linkPins={X:'X limit',Y:'Y limit',Z:'Z limit',P:'Probe',D:'Door',H:'Hold',R:'Reset',S:'Start'}
const linkNames={0:'STEP pulse µs',1:'Idle delay',2:'Step invert',3:'Direction mask',4:'Enable invert',5:'Limit invert',6:'Probe invert',10:'Report mask',11:'Junction deviation',12:'Arc tolerance',13:'Report inches',20:'Soft limits',21:'Hard limits',22:'Homing',23:'Homing mask',24:'Homing feed',25:'Homing seek',26:'Debounce',27:'Pull-off',30:'Max spindle',31:'Min spindle',32:'Laser mode'}
function linkLabel(key){
 const n=Number(key.slice(1))
 for(const [i,unit] of ['steps/mm','mm/min','mm/s²','travel mm'].entries()){
  const j=n-100-i*10
  if(j>=0&&j<3)return 'XYZ'[j]+' '+unit
 }
 return linkNames[n]||'Other'
}
function linkKey(p){
 return ebCRC(new TextEncoder().encode(JSON.stringify([p.id,p.machineModel,p.serial,p.board,p.firmware,p.controller,p.axes,p.revision,p.ioMap,p.components,p.grblSetup,p.travelX,p.travelY,p.travelZ,p.maxFeed])))
}
function linkFrame(body){
 const [state,...parts]=body.split('|')
 if(!/^(Idle|Run|Hold|Jog|Alarm|Door|Check|Home|Sleep)(:[0-9]+)?$/.test(state))throw Error('Unknown status')
 const fields=new Map()
 for(const item of parts){
  const pair=/^([A-Za-z]+):([^|]*)$/.exec(item)
  if(!pair||fields.has(pair[1]))throw Error('Malformed or repeated status field')
  fields.set(pair[1],pair[2])
 }
 const numbers=(s,count,signed=false)=>{
  const a=s.split(',')
  if(a.length!==count||a.some(x=>!/^[-+]?\d{1,9}(?:\.\d{1,9})?$/.test(x)||!signed&&Number(x)<0))throw Error('Invalid numeric status field')
  return a.map(Number)
 }
 if(fields.has('MPos')===fields.has('WPos'))throw Error('Expected one XYZ position')
 const space=fields.has('MPos')?'MPos':'WPos'
 const xyz=numbers(fields.get(space),3,true)
 const offset=fields.has('WCO')?numbers(fields.get('WCO'),3,true):null
 if(fields.has('FS')&&fields.has('F'))throw Error('Repeated feed field')
 const [feed=null,rpm=null]=fields.has('FS')?numbers(fields.get('FS'),2):fields.has('F')?numbers(fields.get('F'),1):[]
 const pins=fields.get('Pn')??'',accessories=fields.get('A')??''
 if(!/^[XYZPDHRS]*$/.test(pins)||!/^[SCFM]*$/.test(accessories))throw Error('Unknown input or accessory')
 const overrides=fields.has('Ov')?numbers(fields.get('Ov'),3):null
 return {state,space,xyz,feed,rpm,pins,accessories,offset,overrides}
}
function linkParse(text){
 if(typeof text!=='string'||text.length>32768)throw Error('Use a log up to 32,768 characters.')
 const frames=[],events=[],versions=new Set(),registers=new Map(),duplicates=new Set()
 let ok=0,unknown=0,malformed=0
 const add=(line,type,message)=>events.push({line,type,message})
 const lines=text.split(/\r\n?|\n/)
 if(lines.length>4096)throw Error('Keep the log within 4,096 lines.')
 lines.forEach((raw,i)=>{
  const line=i+1
  for(const chunk of raw.split(/(?=<)|(?<=>)/)){
   const s=chunk.trim()
   if(!s)continue
   if(s.length>514||/[\x00-\x08\x0b-\x1f\x7f]/.test(s)){
    malformed++;add(line,'Invalid','Binary data or oversized line');continue
   }
   if(s.startsWith('<')){
    try{
     if(!s.endsWith('>'))throw Error('Incomplete frame')
     frames.push({...linkFrame(s.slice(1,-1)),line})
    }catch(e){malformed++;add(line,'Invalid',e.message)}
    continue
   }
   const ver=/^(?:Grbl |\[VER:)(\d+\.\d+[a-z]?)(?=[. :\]]|$)/i.exec(s)
   if(ver){versions.add(ver[1]);add(line,'Firmware',s);continue}
   if(s==='ok'){ok++;continue}
   if(s==='$$'||s==='$I'||s==='?')continue
   if(s.startsWith('$')){
    const pair=/^(\$(?:0|[1-9]\d{0,3}))=(\d{1,9}(?:\.\d{1,9})?)$/.exec(s)
    if(!pair){malformed++;add(line,'Invalid','Unrecognized setting');continue}
    if(registers.has(pair[1])){duplicates.add(pair[1]);add(line,'Repeated',pair[1]);continue}
    registers.set(pair[1],Number(pair[2]));continue
   }
   const fault=/^(ALARM|error):\s*(\d+)$/i.exec(s)
   if(fault){add(line,'Fault',s+' · '+faultMeaning(fault[1].toUpperCase(),Number(fault[2])));continue}
   if(/^\[.*\]$/.test(s)){add(line,'Message',s);continue}
   unknown++
  }
 })
 for(const id of duplicates)registers.delete(id)
 return {frames,events,versions:[...versions],registers,duplicates:[...duplicates],ok,unknown,malformed}
}
function linkSnapshot(p,log){
 if(!log.registers.size||log.duplicates.length||log.malformed||log.versions.length>1)throw Error('Use a single, unambiguous settings report for the baseline.')
 return {format:'Omega GRBL snapshot',version:1,key:linkKey(p),board:p.board,firmware:log.versions[0]||'',values:Object.fromEntries(log.registers)}
}
function linkBaseline(b){
 if(b===null)return null
 if(b?.format!=='Omega GRBL snapshot'||b.version!==1||typeof b.key!=='string'||!/^[0-9a-f]{8}$/.test(b.key)||typeof b.board!=='string'||b.board.length>100||typeof b.firmware!=='string'||b.firmware.length>32||!b.values||typeof b.values!=='object'||Array.isArray(b.values))throw Error('Expected a controller snapshot JSON.')
 const pairs=Object.entries(b.values)
 if(!pairs.length||pairs.length>4096||pairs.some(([k,v])=>!/^\$(0|[1-9]\d{0,3})$/.test(k)||!Number.isFinite(v)||v<0||v>1e9))throw Error('Invalid baseline values.')
 return {format:b.format,version:1,key:b.key,board:b.board,firmware:b.firmware,values:Object.fromEntries(pairs)}
}
function linkClean(v){
 if(typeof v?.key!=='string'||!/^[a-f0-9]{8}$/.test(v.key)||typeof v.text!=='string'||!v.text.trim()||v.text.length>32768||!['Example','Pasted','File','Serial'].includes(v.source))throw Error('Load or paste a controller log first.')
 const {key,text,source}=v
 let capture=null
 if(source==='Serial'){
  const c=v.capture
  if(typeof c?.port!=='string'||!/^COM[1-9]\d{0,3}$/.test(c.port)||!linkRates.includes(c.baud)||![2,5,10].includes(c.seconds)||typeof c.time!=='string'||c.time.length>40||typeof c.hint!=='string'||c.hint.length>60)throw Error('Invalid capture details.')
  const {port,baud,seconds,time,hint}=c
  capture={port,baud,seconds,time,hint}
 }
 return {key,text,source,capture,baseline:linkBaseline(v.baseline)}
}
function linkReview(p,raw){
 const v=linkClean(raw),r=linkParse(v.text),issues=[],key=linkKey(p)
 const stale=v.key!==key,b=v.baseline
 if(stale)issues.push('Project settings changed since this review.')
 if(v.source==='Example'||v.text===linkSample)issues.push('Training data only.')
 if(v.source==='Serial'&&v.text.length>=32768)issues.push('Capture reached the size limit. Last line may be incomplete.')
 if(!r.frames.length)issues.push('No valid XYZ frames. Replay unavailable.')
 if(!r.registers.size)issues.push('No settings to compare.')
 if(r.malformed||r.unknown)issues.push(r.malformed+' invalid and '+r.unknown+' unrecognized records. Check format, baud and capture boundaries.')
 if(r.duplicates.length)issues.push('Repeated settings excluded · '+r.duplicates.join(', '))
 if(r.versions.length!==1||!/^1\.1[a-z]?$/i.test(r.versions[0]))issues.push('A single GRBL 1.1 version was not confirmed.')
 else if(p.firmware&&/\d+\.\d+/.test(p.firmware)&&!p.firmware.toLowerCase().includes(r.versions[0].toLowerCase()))issues.push('Reported version differs from the equipment record.')
 if(!p.controller.startsWith('GRBL'))issues.push('Project lacks a matching GRBL simulation profile.')
 if(p.axes!==3)issues.push('XYZ reports require separate axis mapping review for this project.')
 if(r.events.some(e=>e.type==='Fault')||r.frames.some(f=>f.state!=='Idle'))issues.push('Fault or non-idle samples recorded. Check the event list and replay.')
 if(b&&(b.key!==key||b.board!==p.board))issues.push('Baseline was saved under different project settings.')
 if(b?.firmware&&r.versions.length===1&&b.firmware!==r.versions[0])issues.push('Firmware differs from baseline.')
 let plan={}
 if(axisMode(p)==='grblSetup'){
  try{
   plan=axisExport(p).grbl||{}
   if(p.components)plan=componentReview(p,p.components).parameters?.settings||plan
  }catch(e){issues.push(e.message)}
 }else issues.push('Project parameter comparison requires an Uno GRBL XYZ worksheet.')
 if(p.boardStudio)try{issues.push(...mbInspect(p).errors)}catch(e){issues.push(e.message)}
 if(p.preparation?.target&&p.preparation.target!==p.board)issues.push('Chip setup uses a different board.')
 const keys=new Set([...r.registers.keys(),...r.duplicates,...Object.keys(b?.values||{}),...Object.keys(plan)])
 const planned=Object.keys(plan).length
 const settings=[...keys].sort((a,b)=>+a.slice(1)- +b.slice(1)).map(id=>{
  const actual=r.registers.get(id),old=b?.values[id],target=plan[id]
  const compare=n=>r.duplicates.includes(id)?'Repeated':n==null?actual==null?'—':'Extra':actual==null?'Missing':actual===n?'Match':'Changed'
  return [id,linkLabel(id),actual??'',old??'',b?compare(old):'—',target??'',planned?compare(target):'—']
 })
 for(const [index,title] of [[4,'Baseline'],[6,'Worksheet']]){
  const n=settings.filter(row=>['Changed','Missing'].includes(row[index])).length
  if(n)issues.push(title+' · '+n+' changed or missing settings.')
 }
 return {...r,v,stale,settings,issues}
}

const linkColumns=['Setting','Function','Reported','Baseline','Difference','Worksheet','Comparison']
function linkFiles(p,v){
 const r=linkReview(p,v),json=x=>JSON.stringify(x,null,2)
 const files={
  'Controller.log':v.text,'Session.json':json(r.v),
  'Review.json':json({scope:linkScope,board:p.board,versions:r.versions,issues:r.issues,ok:r.ok,unknown:r.unknown,malformed:r.malformed}),
  'Settings.csv':csvTable([linkColumns,...r.settings]),
  'Events.csv':csvTable([['Line','Type','Detail'],...r.events.map(e=>[e.line,e.type,e.message])]),
  'Frames.csv':csvTable([['Line','State','Coordinates','X','Y','Z','Feed','RPM','Pins','Accessories','WCO','Overrides'],...r.frames.map(f=>[f.line,f.state,f.space,...f.xyz,f.feed??'',f.rpm??'',f.pins,f.accessories,f.offset??'',f.overrides??''])])
 }
 if(v.baseline)files['Baseline.json']=json(v.baseline)
 if(!r.stale&&r.registers.size&&!r.duplicates.length&&!r.malformed&&r.versions.length<=1)files['Snapshot.json']=json(linkSnapshot(p,r))
 return files
}
let linkCleanup=()=>{}
function linkView(){
 return `<div class="panel" id="lkStudio">
 <div class="spread"><h2>Controller link</h2><div class="row"><button id="lkExample">Load example</button><button id="lkFile">Open log / session</button><button id="lkZip">Export review ZIP</button><button class="primary" id="lkSave">Apply review</button></div></div>
 <div class="lkGrid"><div>
 <h3>01 · Receive only</h3>
 <div class="row"><select aria-label="Port" id="lkPort"><option value="">No port</option></select><select aria-label="Baud" id="lkBaud">${linkRates.map(n=>'<option value="'+n+'" '+(n===115200?'selected':'')+'>'+n+' baud</option>').join('')}</select><select aria-label="Duration" id="lkTime"><option value="2">2 s</option><option value="5" selected>5 s</option><option value="10">10 s</option></select></div>
 <div class="row"><button id="lkScan">Refresh ports</button><button id="lkListen">Listen</button><span id="lkState" role="status"></span></div>
 <p>Opening a port can reset the board. Use an isolated fixture with machine wiring disconnected. A silent controller may need polling by a separate diagnostic tool.</p>
 <label>GRBL 1.1 log · paste or import up to 32,768 characters<textarea id="lkText" spellcheck="false" rows="7"></textarea></label>
 <div id="lkInfo"></div>
 </div><div>
 <div class="spread"><h3>02 · Status replay</h3><small>One frame per second · recorded order</small></div>
 <div id="lkScreen"></div>
 <div class="row"><button id="lkPrev" aria-label="Previous frame">◀</button><button id="lkPlay">Play</button><button id="lkNext" aria-label="Next frame">▶</button><input id="lkSeek" aria-label="Frame" type="range" min="0" value="0"><span id="lkCount"></span></div>
 <div id="lkNotes" role="status"></div></div></div>
 <div class="spread"><h3>03 · Settings comparison</h3><div class="row"><button id="lkFreeze">Use as baseline</button><button id="lkImport">Import baseline</button><button id="lkClear">Clear baseline</button></div></div>
 <div id="lkBase"></div><div id="lkSettings" class="lkTable"></div>
 <h3>04 · Events</h3><div id="lkEvents" class="lkTable"></div>
 <p>${linkScope} Applied reviews include raw logs in project storage and exports. Remove sensitive details before sharing.</p>
 <button id="lkRemove">Remove applied review</button></div>`
}
function startLink(){
 const p=job,el=k=>$('#lk'+k),bridge=window.chrome?.webview
 let v=structuredClone(p.controllerLink||{text:'',source:'Pasted',key:linkKey(p),capture:null,baseline:null})
 let r,index=0,pending='',timeout,closed=false
 function stop(){clearInterval(ticker);el('Play').textContent='Play'}
 function show(n){
  const frames=r?.frames||[],f=frames[n]
  index=n
  el('Seek').max=Math.max(0,frames.length-1)
  el('Seek').value=n
  el('Count').textContent=f?(n+1)+' / '+frames.length:'0 / 0'
  el('Prev').disabled=!n
  el('Next').disabled=n>=frames.length-1
  el('Play').disabled=el('Seek').disabled=frames.length<2
  el('Screen').innerHTML=f?`<div class="spread"><strong>${f.state}</strong><span>Line ${f.line} · ${f.space==='MPos'?'Machine':'Work'} coordinates</span></div>
  <div class="lkAxes">${f.xyz.map((x,i)=>'<div>'+'XYZ'[i]+'<b>'+x+'</b></div>').join('')}</div>
  Feed ${f.feed??'—'} · RPM ${f.rpm??'—'} · Accessories ${f.accessories||'—'}<br>
  Overrides ${f.overrides?.join(' / ')||'—'} · WCO ${f.offset?.join(' / ')||'—'}
  <div class="row">${Object.entries(linkPins).map(([k,name])=>'<span class="'+(f.pins.includes(k)?'lkOn':'lkOff')+'">'+(f.pins.includes(k)?'● ':'')+name+'</span>').join('')}</div>
  Reported values · verify units · highlighted inputs reported active`:'No XYZ frames yet. Load the example or paste a GRBL status log.'
 }
 function table(id,headers,rows){
  el(id).innerHTML=rows.length?'<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(0,500).map(row=>'<tr>'+row.map(x=>'<td'+(['Changed','Missing','Repeated'].includes(x)?' class="lkOn"':'')+'>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(rows.length>500?'First 500 shown. Export for all records.':''):'No records'
 }
 function render(){
  stop();r=null
  let note='Load a log to begin.'
  if(v.text.trim())try{r=linkReview(p,v)}catch(e){note=e.message}
  show(0)
  const c=v.capture,b=v.baseline
  el('Info').textContent=r?[v.source,c&&[c.port,c.hint,c.baud+' baud',c.seconds+' s',c.time].join(' '),r.versions.length?'GRBL '+r.versions.join(', '):'Version unknown',r.ok+' ok',r.frames.length+' frames'].filter(Boolean).join(' · '):''
  el('Notes').textContent=r?r.issues.join(' '):note
  el('Base').textContent=b?'Baseline · '+b.board+' · '+(b.firmware||'Version unknown')+' · '+Object.keys(b.values).length+' settings':'No baseline selected. A snapshot contains only the settings present in one report.'
  table('Settings',linkColumns,r?.settings||[])
  table('Events',['Line','Type','Detail'],(r?.events||[]).map(e=>[e.line,e.type,e.message]))
  el('Clear').disabled=!b
  el('Save').disabled=el('Zip').disabled=!r
  el('Freeze').disabled=!r||r.stale||!r.registers.size||!!r.duplicates.length||!!r.malformed||r.versions.length>1
  el('Remove').disabled=!job.controllerLink
 }
 function load(text,source,capture=null){
  v={...v,text,source,capture,key:linkKey(p)}
  if(source!=='Pasted')el('Text').value=text
  render()
 }
 el('Text').value=v.text
 el('Text').oninput=e=>load(e.target.value,'Pasted')
 el('Example').onclick=()=>load(linkSample,'Example')
 el('File').onclick=()=>pick('.txt,.log,.json',s=>{
  if(closed)return
  if(s.trimStart().startsWith('{')){
   const session=linkClean(JSON.parse(s))
   linkParse(session.text)
   v=session;el('Text').value=v.text;render()
  }else{linkParse(s);load(s,'File')}
 })
 el('Import').onclick=()=>pick('.json',s=>{
  if(closed)return
  v.baseline=linkBaseline(JSON.parse(s));render()
 })
 el('Freeze').onclick=()=>safe(()=>{v.baseline=linkSnapshot(p,r);render()})
 el('Clear').onclick=()=>{v.baseline=null;render()}
 el('Zip').onclick=()=>safe(()=>download('Controller-review.zip',engineeringZip(linkFiles(p,v)),'application/zip'))
 function apply(remove){
  const next={...job}
  if(remove)delete next.controllerLink
  else next.controllerLink=linkClean(v)
  job=validate(next);markDirty();el('Remove').disabled=remove;toast('Save the project to keep this change.')
 }
 el('Save').onclick=()=>safe(()=>apply(false))
 el('Remove').onclick=()=>safe(()=>apply(true))
 el('Seek').oninput=e=>{stop();show(+e.target.value)}
 el('Prev').onclick=()=>{stop();show(index-1)}
 el('Next').onclick=()=>{stop();show(index+1)}
 el('Play').onclick=()=>{
  if(el('Play').textContent==='Pause')return stop()
  if(index===r.frames.length-1)show(0)
  el('Play').textContent='Pause'
  ticker=setInterval(()=>{show(index+1);if(index===r.frames.length-1)stop()},1000)
 }
 function status(message){
  for(const key of ['Port','Baud','Time','Text','File','Example'])el(key).disabled=!!pending
  el('State').textContent=message
  el('Scan').disabled=!bridge||!!pending
  el('Listen').disabled=!bridge||!!pending||!el('Port').value
 }
 function finish(message){
  clearTimeout(timeout);pending='';status(message)
 }
 function receive({data}){
  if(!pending||data?.token!==pending)return
  if(data.serialError)return finish(data.serialError)
  if(data.serialPorts){
   const options=data.serialPorts.map(port=>new Option(port+' '+(data.hints?.[port]||''),port))
   el('Port').replaceChildren(...(options.length?options:[new Option('No port','')]))
   finish(options.length+' ports · adapter IDs are hints only')
  }else if(data.serialText?.trim()){
   const {port,baud,seconds}=data
   load(data.serialText,'Serial',{port,baud,seconds,hint:el('Port').selectedOptions[0].text.slice(port.length).trim(),time:new Date().toISOString()})
   finish('Received '+data.serialText.length+' characters')
  }else finish('No data received. Previous log retained.')
 }
 function request(port){
  pending=crypto.randomUUID()
  status(port?'Waiting for capture…':'Checking ports…')
  timeout=setTimeout(()=>finish('Request timed out.'),60000)
  try{bridge.postMessage(['listen',port,el('Baud').value,el('Time').value,pending].join(':'))}
  catch(e){finish('Windows bridge unavailable.')}
 }
 el('Scan').onclick=()=>request('')
 el('Listen').onclick=()=>request(el('Port').value)
 bridge?.addEventListener('message',receive)
 linkCleanup=()=>{closed=true;clearTimeout(timeout);bridge?.removeEventListener('message',receive);linkCleanup=()=>{}}
 status(bridge?'Refresh to list COM ports':'Serial capture requires the Windows app.')
 render()
}
