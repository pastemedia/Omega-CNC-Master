// Offline Modbus client and virtual responder. No socket or serial access.
const mdbTables=['','Coil','Discrete input','Holding register','Input register']
const mdbFaults=['Normal reply','Timeout','Illegal address','Wrong unit','Damaged frame']
function mdbDefaults(){
 return {mode:'RTU',source:'demo',unit:1,serial:'COM3',baud:19200,format:'8E1',host:'192.0.2.10',port:502,
  rows:['I0','I1','Q0','Q1','C0','T0','A0'].map((tag,i)=>({tag,fc:[2,2,1,1,3,4,2][i],offset:[0,1,0,1,0,0,2][i]}))}
}
function mdbClean(v){
 const int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b
 if(!v||!['RTU','TCP'].includes(v.mode)||!['demo','project'].includes(v.source)||!int(v.unit,1,247))throw Error('Choose RTU or TCP and a unit from 1 to 247.')
 if(typeof v.serial!=='string'||!/^COM[1-9][0-9]{0,2}$/.test(v.serial)||![9600,19200,38400,57600,115200].includes(v.baud)||!['8E1','8O1','8N2','8N1'].includes(v.format))throw Error('Check the COM port, baud rate and framing.')
 if(typeof v.host!=='string'||v.host.split('.').length!==4||!v.host.split('.').every(s=>/^(0|[1-9][0-9]{0,2})$/.test(s)&&+s<=255)||!int(v.port,1,65535))throw Error('Enter an IPv4 address and TCP port from 1 to 65535.')
 if(!Array.isArray(v.rows)||!v.rows.length||v.rows.length>32)throw Error('Map 1 to 32 signals.')
 const seen=new Set()
 const rows=v.rows.map(r=>{
  if(!plcTags.includes(r?.tag)||!int(r.fc,1,4)||!int(r.offset,0,65535))throw Error('Choose a signal, table and zero-based offset from 0 to 65535.')
  const key=r.fc+'-'+r.offset
  if(seen.has(key))throw Error('Duplicate address in '+mdbTables[r.fc]+' at offset '+r.offset+'.')
  seen.add(key)
  return {tag:r.tag,fc:r.fc,offset:r.offset}
 })
 const {mode,source,unit,serial,baud,format,host,port}=v
 return {mode,source,unit,serial,baud,format,host,port,rows}
}
function mdbIssues(p,v){
 const writers=hmiLogic(p,v.source).rungs.map(r=>r.out)
 return [...new Set(v.rows.filter(r=>r.tag[0]!=='I'&&!writers.includes(r.tag)).map(r=>r.tag+' has no ladder writer.'))]
}
function mdbCRC(bytes){
 let crc=65535
 for(const b of bytes){
  crc^=b
  for(let i=0;i<8;i++)crc=(crc&1)?(crc>>>1)^0xa001:crc>>>1
 }
 return [crc&255,crc>>>8]
}
const mdbWord=n=>[n>>>8,n&255],mdbHex=a=>a.map(n=>n.toString(16).padStart(2,'0')).join(' ').toUpperCase()
function mdbFrame(v,id,pdu){
 const body=[v.unit,...pdu]
 return v.mode==='RTU'?[...body,...mdbCRC(body)]:[...mdbWord(id),0,0,...mdbWord(body.length),...body]
}
function mdbRequest(v,id,r){return mdbFrame(v,id,[r.fc,...mdbWord(r.offset),0,1])}
function mdbDecode(v,id,r,bytes){
 if(!bytes.length)throw Error('Timeout')
 if(bytes.some(b=>!Number.isInteger(b)||b<0||b>255))throw Error('Invalid byte')
 let body
 if(v.mode==='RTU'){
  if(bytes.length<5)throw Error('Short RTU reply')
  body=bytes.slice(0,-2)
  if(mdbCRC(body).some((n,i)=>n!==bytes.at(i-2)))throw Error('CRC mismatch')
 }else{
  if(bytes.length<9||bytes[2]||bytes[3]||bytes[4]*256+bytes[5]!==bytes.length-6)throw Error('Invalid TCP header or length')
  if(bytes[0]*256+bytes[1]!==id)throw Error('Transaction mismatch')
  body=bytes.slice(6)
 }
 const [unit,fc,n,hi,lo]=body
 if(unit!==v.unit)throw Error('Unit mismatch')
 if(fc===(r.fc|128)&&body.length===3)throw Error('Exception '+n+' · '+({1:'Illegal function',2:'Illegal address',3:'Illegal value',4:'Device failure'}[n]||'Check device manual'))
 if(fc!==r.fc)throw Error('Function mismatch')
 if(n!==(fc<3?1:2)||body.length!==3+n||fc<3&&hi>1)throw Error('Invalid reply data')
 return fc<3?hi:hi*256+lo
}
function mdbExchange(v,r,id,s,fault){
 const tx=mdbRequest(v,id,r)
 const value=r.fc>2&&'CT'.includes(r.tag[0])?s.values[r.tag]||0:+s.bits[r.tag]
 const pdu=fault===2?[128|r.fc,2]:r.fc<3?[r.fc,1,value]:[r.fc,2,...mdbWord(value)]
 const rx=fault===1?[]:mdbFrame(fault===3?{...v,unit:v.unit===247?1:v.unit+1}:v,id,pdu)
 if(fault===4)rx[v.mode==='RTU'?rx.length-1:5]^=1
 const row={id,tag:r.tag,fc:r.fc,offset:r.offset,tx:mdbHex(tx),rx:mdbHex(rx)}
 try{return {...row,value:mdbDecode(v,id,r,rx),result:'OK'}}
 catch(e){return {...row,value:null,result:e.message}}
}
function mdbView(){
 return `<section class="panel" id="mdbHome">
 <div class="spread"><h2>Modbus studio</h2><div class="row"><button id="mdbImport">Import map</button><button id="mdbSave">Apply map</button><button id="mdbZip">Export session ZIP</button></div></div>
 <p>Offline simulation only · No ports opened. Each poll advances the virtual PLC by one 100 ms scan, then reads each address separately.</p>
 <div class="mdbFields">
 <label>Virtual PLC<select id="mdbSource"><option value="demo">Sheet feeder demo</option><option value="project">Project ladder</option></select></label>
 <label>Transport<select id="mdbMode"><option value="RTU">RTU · RS-485</option><option value="TCP">TCP · IPv4</option></select></label>
 <label>Unit ID<input type="number" min="1" max="247" id="mdbUnit"></label>
 <label data-rtu>Serial port<input id="mdbSerial" maxlength="6"></label>
 <label data-rtu>Baud<select id="mdbBaud"></select></label>
 <label data-rtu>Framing<select id="mdbFormat"></select></label>
 <label data-tcp>Device IPv4<input id="mdbHost" maxlength="15"></label>
 <label data-tcp>Port<input type="number" id="mdbPort"></label></div>
 <p id="mdbGuide"></p>
 <div id="mdbDesk"><div>
 <div class="spread"><h3>Signal map</h3><button id="mdbAdd">+ Signal</button></div>
 <p>Use zero-based offsets. Holding register 40001 usually means FC03 offset 0. Verify the device manual.</p>
 <div style="overflow:auto"><table><thead><tr><th>PLC tag</th><th>Read function</th><th>Offset</th><th>Value</th><th></th></tr></thead><tbody id="mdbRows"></tbody></table></div>
 <h3>Recent exchanges</h3><div id="mdbRecent"></div><p id="mdbTip"></p>
 </div><div id="mdbBench"><h3>Virtual device</h3>
 <div id="mdbBits"></div><label>Response<select id="mdbFault"></select></label>
 <div class="row"><button class="primary" id="mdbPoll">Poll once</button><button id="mdbAck">Acknowledge</button><button id="mdbReset">Reset</button></div>
 <p id="mdbStatus" role="status"></p>
 <label>Inspect last poll<select id="mdbSelect"></select></label>
 <pre id="mdbFrame"></pre>
 <label>Check a reply in hex<input id="mdbRaw" maxlength="800" placeholder="Paste one full response frame"></label>
 <button id="mdbCheck">Decode reply</button><p id="mdbResult" role="status"></p>
 </div></div>
 <p id="mdbInfo" role="status"></p>
 <p>Apply the map and save the project to keep it. Map edits reset the virtual session. Export before leaving to keep the last 500 exchanges.</p></section>`
}
function startModbus(){
 const el=k=>$('#mdb'+k),root=el('Home')
 const options=(sel,items,val)=>{sel.replaceChildren(...items.map(([key,label])=>new Option(label,key)));sel.value=val}
 const names=['Source','Mode','Unit','Serial','Baud','Format','Host','Port']
 const key=n=>n[0].toLowerCase()+n.slice(1)
 const rowNodes=()=>[...el('Rows').rows]
 const field=(node,name)=>node.querySelector('[data-mb="'+name+'"]')
 let s,logic,id,log,last,scanCount,applied
 function read(){
  const v={}
  for(const n of names){
   const x=el(n).value.trim()
   v[key(n)]=['Unit','Baud','Port'].includes(n)?Number(x):n==='Serial'?x.toUpperCase():x
  }
  v.rows=rowNodes().map(node=>({tag:field(node,'tag').value,fc:+field(node,'fc').value,offset:field(node,'offset').valueAsNumber}))
  // A partially edited hidden endpoint cannot invalidate the selected transport.
  for(const k of v.mode==='RTU'?['host','port']:['serial','baud','format'])v[k]=applied[k]
  return mdbClean(v)
 }
 function attempt(fn){
  try{fn(read())}catch(e){el('Info').textContent=e.message;el('Status').textContent=e.message}
 }
 function inspect(){
  const row=last[+el('Select').value]
  el('Frame').textContent=row?'TX  '+row.tx+'\nRX  '+(row.rx||'—')+'\n'+row.result+(row.value===null?'':' · '+row.value):'Poll to inspect the request and reply.'
  el('Result').textContent=el('Raw').value=''
  el('Check').disabled=!row
 }
 function display(){
  const alarms=tagRange('A',4).filter(k=>s.bits[k])
  el('Ack').disabled=!alarms.some(k=>!s.active[k])
  const errors=last.filter(r=>r.result!=='OK')
  el('Status').textContent='Scan '+s.tick+' · '+last.length+' reads · '+errors.length+' errors'+(alarms.length?' · Outputs inhibited by '+alarms.join(', '):'')
  el('Status').classList.toggle('mdbProblem',!!(errors.length||alarms.length))
  rowNodes().forEach((node,i)=>{
   const r=last[i],out=node.cells[3]
   out.textContent=r?r.value===null?'Error':r.value+(r.fc>2&&r.tag[0]==='T'?' ms':''):'—'
   out.classList.toggle('mdbProblem',r?.value===null)
  })
  el('Recent').innerHTML=log.length?assistTable(['Scan','Tag','FC','Offset','Value','Result'],log.slice(-7).reverse().map(a=>[a[0],a[2],a[3],a[4],a[5],a[6]])):'<p>Poll to record the first exchange.</p>'
  const tips=['','Check the unit, baud rate, framing or TCP endpoint.','Compare the function and zero-based offset against the device register list.','Verify the unit ID and check for duplicate addresses.',el('Mode').value==='RTU'?'Check framing, termination and serial noise.':'Check the TCP length field and frame boundaries.']
  el('Tip').textContent=errors.length?tips[+el('Fault').value]:'Bit tables report on or off as 1 or 0. Word tables report unsigned counts, timer milliseconds or 0 and 1.'
  const previous=el('Select').value
  options(el('Select'),last.map((r,i)=>[i,r.tag+' · FC0'+r.fc+' / '+r.offset]),previous||0)
  inspect()
 }
 function reset(){
  s=newScan();id=0;log=[];last=[];scanCount=0
  logic=hmiLogic(job,el('Source').value)
  el('Bits').replaceChildren(...plcInputs.map(tag=>{
   const b=document.createElement('button')
   b.textContent=tag+' · '+(logic.widgets.find(w=>w.tag===tag)?.label||'Input')
   b.setAttribute('aria-pressed','false')
   b.onclick=()=>{s.bits[tag]=!s.bits[tag];b.setAttribute('aria-pressed',String(s.bits[tag]));el('Status').textContent='Input changed · Poll to refresh readings.'}
   return b
  }))
  const rtu=el('Mode').value==='RTU'
  root.querySelectorAll('[data-rtu]').forEach(l=>l.hidden=!rtu)
  root.querySelectorAll('[data-tcp]').forEach(l=>l.hidden=rtu)
  el('Guide').textContent=rtu?'Check polarity, common reference, unique unit IDs and termination at both ends of the RS-485 trunk. Match baud and framing across devices.':'The endpoint is recorded for planning. TCP checks transaction ID, protocol ID and length instead of an RTU checksum.'
  if(rtu){
   const baud=+el('Baud').value,bits=el('Format').value==='8N1'?10:11
   const gap=baud>19200?1750:Math.ceil(3500000*bits/baud)
   el('Guide').textContent+=' Suggested inter-frame silence ≥ '+gap+' µs.'+(bits===10?' Confirm vendor support for 8N1. Standard no-parity framing uses two stop bits.':'')
  }
  el('Add').disabled=rowNodes().length>=32
  rowNodes().forEach(node=>node.cells[4].firstChild.disabled=rowNodes().length===1)
  display()
 }
 function changed(){reset();el('Info').textContent='Draft changed. Apply the map before saving.'}
 function add(r){
  const node=el('Rows').insertRow()
  node.innerHTML='<td><select aria-label="PLC tag" data-mb="tag"></select></td><td><select aria-label="Read function" data-mb="fc"></select></td><td><input aria-label="Offset" data-mb="offset" type="number" min="0" max="65535"></td><td></td><td><button aria-label="Remove signal">×</button></td>'
  options(field(node,'tag'),plcTags.map(t=>[t,t]),r.tag)
  options(field(node,'fc'),mdbTables.slice(1).map((name,i)=>[i+1,'0'+(i+1)+' · '+name]),r.fc)
  field(node,'offset').value=r.offset
  node.querySelector('button').onclick=()=>{node.remove();changed()}
 }
 function load(v){
  applied=v
  for(const n of names)el(n).value=v[key(n)]
  el('Rows').replaceChildren();v.rows.forEach(add);reset()
 }
 function poll(ack){
  attempt(v=>{
   const issues=mdbIssues(job,v)
   if(issues.length)throw Error(issues.join(' '))
   scanPLC(logic,s,ack)
   last=v.rows.map(r=>mdbExchange(v,r,id=(id+1)&65535,s,+el('Fault').value))
   log.push(...last.map(r=>[s.tick,r.id,r.tag,r.fc,r.offset,r.value??'',r.result,r.tx,r.rx]))
   log=log.slice(-500);scanCount++
   display()
   el('Info').textContent=scanCount+' polls · '+log.length+' exchanges retained · Readings show the last poll.'
  })
 }
 options(el('Baud'),[9600,19200,38400,57600,115200].map(n=>[n,n]),19200)
 options(el('Format'),['8E1','8O1','8N2','8N1'].map(n=>[n,n]),'8E1')
 options(el('Fault'),mdbFaults.map((f,i)=>[i,f]),0)
 for(const n of names)el(n).oninput=changed
 el('Rows').oninput=changed
 el('Add').onclick=()=>{
  const used=rowNodes().filter(n=>field(n,'fc').value==='3').map(n=>+field(n,'offset').value)
  let offset=0
  while(used.includes(offset))offset++
  add({tag:'I0',fc:3,offset});changed()
 }
 el('Reset').onclick=()=>{reset();el('Info').textContent='Session cleared.'}
 el('Poll').onclick=()=>poll(false)
 el('Ack').onclick=()=>poll(true)
 el('Select').onchange=inspect
 el('Check').onclick=()=>{
  try{
   const hex=el('Raw').value.replace(/\s/g,''),r=last[+el('Select').value]
   if(!/^(?:[0-9a-f]{2})+$/i.test(hex))throw Error('Use complete hexadecimal byte pairs.')
   const value=mdbDecode(read(),r.id,r,hex.match(/../g).map(x=>parseInt(x,16)))
   el('Result').textContent='Decoded '+r.tag+' = '+value+' · Frame checks passed. Verify the address against the original request.'
  }catch(e){el('Result').textContent=e.message}
 }
 el('Save').onclick=()=>attempt(v=>{
  job=validate({...job,modbus:v});applied=v;markDirty()
  el('Info').textContent='Map applied. Save the project. '+mdbIssues(job,v).join(' ')
 })
 el('Import').onclick=()=>pick('.json',raw=>{
  if(!root.isConnected)return
  const file=JSON.parse(raw)
  if(file.format!=='Omega Modbus 1')throw Error('Select Map.json from a Modbus session.')
  const v=mdbClean(file.map)
  if(confirm('Replace this draft and clear its session?')){load(v);el('Info').textContent='Imported draft. Apply the map before saving.'}
 })
 el('Zip').onclick=()=>attempt(v=>{
  download('Modbus-session.zip',engineeringZip({
   'Map.json':JSON.stringify({format:'Omega Modbus 1',map:v},null,2),
   'Addresses.csv':csvTable([['Tag','Function','Table','Zero-based offset'],...v.rows.map(r=>[r.tag,r.fc,mdbTables[r.fc],r.offset])]),
   'Exchanges.csv':csvTable([['Scan','Sequence','Tag','Function','Offset','Value','Result','TX hex','RX hex'],...log]),
   'PLC.csv':plcCSV(s),
   'Readme.txt':['Offline simulation only. No device was contacted.',v.mode+' unit '+v.unit,scanCount+' virtual scans. Last 500 exchanges and up to 500 PLC scans retained.',...mdbIssues(job,v)].join('\n')
  }),'application/zip')
 })
 load(job.modbus||mdbDefaults())
}
