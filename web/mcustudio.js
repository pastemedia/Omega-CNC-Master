// Read-only ISP observations. Keep memory outside the project library.
const mcuFormat='omega-avr-1'
function mcuUnit(unit){
 if(typeof unit!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/.test(unit))throw Error('Enter a unit ID starting with a letter or digit.')
 return unit
}
function mcuDecode(board,unit,data){
 if(!deploySizes(board).length||data?.format!==mcuFormat||data.board!==board||data.unit!==mcuUnit(unit))throw Error('Backup format, board or unit ID differs.')
 if(data.signature!==chipProfiles[board][2])throw Error('Device signature differs from the project.')
 if(!Array.isArray(data.config)||data.config.length!==4||data.config.some(x=>!Number.isInteger(x)||x<0||x>255))throw Error('Expected low, high, extended and lock bytes.')
 if(typeof data.time!=='string'||!Number.isFinite(Date.parse(data.time))||new Date(data.time).toISOString()!==data.time)throw Error('Invalid capture time.')
 function bank(name,size){
  const s=data[name]
  if(typeof s!=='string'||s.length!==Math.ceil(size/3)*4)throw Error('Expected complete '+name+' memory.')
  const binary=atob(s)
  if(binary.length!==size||btoa(binary)!==s)throw Error('Invalid '+name+' encoding.')
  return Uint8Array.from(binary,c=>c.charCodeAt(0))
 }
 const flash=bank('flash',imageTargets[board][1]),eeprom=bank('eeprom',board==='Mega 2560'?4096:1024)
 const record={format:mcuFormat,board,unit,time:data.time,signature:data.signature,config:data.config.slice(),flash:data.flash,eeprom:data.eeprom}
 return {record,flash,eeprom}
}
async function mcuSeal(board,unit,data,imported){
 const capture=mcuDecode(board,unit,data)
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(capture.record)))
 const sha256=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
 if(imported&&sha256!==data.sha256)throw Error('Backup checksum differs. Use a trusted copy.')
 capture.record.sha256=sha256
 return capture
}
function mcuHex(n){return '0x'+n.toString(16).toUpperCase().padStart(2,'0')}
function mcuReview(p,first,second,candidate){
 const board=p.board,{unit,signature,config}=first.record
 const [low,high,ext,lock]=config,mega=board==='Mega 2560'
 const size=first.flash.length,boot=(mega?8192:4096)>>((high>>1)&3),start=size-boot
 const bootReset=!(high&1),issues=[],rows=[],erased=a=>a.every(x=>x===255)
 const blank=erased(first.flash),empty=erased(first.eeprom)
 if((lock&3)!==3)issues.push('Memory protection indicated. Do not rely on this dump for recovery.')
 if(high&32)issues.push('Serial programming appears disabled. Recheck the fuse reading.')
 if(!mega&&!(high&128))issues.push('External reset appears disabled. Check the target documentation.')
 if(bootReset&&erased(first.flash.subarray(start,start+2)))issues.push('Reset points to an erased boot entry.')
 if(!bootReset&&!blank&&erased(first.flash.subarray(0,2)))issues.push('Application reset word is erased.')
 if(blank&&!empty)issues.push('Flash is erased but EEPROM contains data. Preserve it separately.')
 if(p.preparation?.identity&&p.preparation.identity.toUpperCase().replace(/^0X/,'').replace(/[\s:-]/g,'')!==signature)issues.push('Chip setup identity differs from the capture.')
 if(p.deployment){
  const d=p.deployment
  if(d.board!==board||d.unit!==unit)issues.push('Deployment plan targets a different board or unit.')
  if(d.boot!==boot&&(d.boot||bootReset))issues.push('Deployment reserve differs from the fuse-defined boot section.')
  if(d.mode==='blank'&&(!blank||!empty))issues.push('Fresh-chip plan requires erased flash and EEPROM.')
 }
 if(p.embedded&&(p.embedded.board!==board||p.embedded.boot!==boot&&bootReset))issues.push('Embedded target or boot reserve differs from this capture.')
 if(second){
  if(second.record.unit!==unit||second.record.board!==board||second.record.signature!==signature)throw Error('Capture identities differ.')
  if(second.record.time<=first.record.time)issues.push('Use a later independent capture for verification.')
 }
 let expected=first.flash
 if(candidate){
  if(candidate.length>start||candidate.length<2||candidate.length%2||erased(candidate.slice(0,2)))throw Error('Application must have a reset word, even length and fit below the boot section.')
  expected=first.flash.slice();expected.fill(255,0,start);expected.set(candidate)
  if(!second)issues.push('Candidate fits the application window. Load a later capture for comparison.')
 }
 function region(label,a,b,from=0,end=a.length){
  let count=0,at=null
  if(b)for(let i=from;i<end;i++)if(a[i]!==b[i]){count++;at??=i}
  if(count)issues.push(label+' differs at '+mcuHex(at)+' · '+count+(count===1?' changed byte.':' changed bytes.'))
  rows.push([label,end-from,ebCRC(Uint8Array.from(a.slice(from,end))),b?count:'—',at===null?'—':mcuHex(at),at===null?'—':mcuHex(a[at])+' → '+mcuHex(b[at])])
 }
 region('Application',expected,second?.flash,0,start)
 region('Boot section',expected,second?.flash,start)
 region('EEPROM',first.eeprom,second?.eeprom)
 region('Fuses and lock',config,second?.record.config)
 const info=[
  ['ISP access',(lock&3)===3?'No general lock reported':'Protection indicated'],
  ['Boot lock bits','BLB1 '+((lock>>4)&3).toString(2).padStart(2,'0')+' · BLB0 '+((lock>>2)&3).toString(2).padStart(2,'0')],
  ['Device',chipProfiles[board][0]+' · '+signature],
  ['Flash / EEPROM',(blank?'Erased':'Data present')+' / '+(empty?'Erased':'Data present')],
  ['Low / high / extended / lock',config.map(mcuHex).join(' / ')],
  ['Reset destination',bootReset?'Boot at '+mcuHex(start):'Application at 0x0000'],
  ['Boot section',boot+' B · '+(erased(first.flash.subarray(start))?'erased':'contains data')],
  ['Clock selection','CKSEL '+(low&15).toString(2).padStart(4,'0')+' · startup divider '+(low&128?'1':'8')],
  ['EEPROM on chip erase',high&8?'Erase':'Preserve'],
  ['Brownout selection','BODLEVEL '+(ext&7).toString(2).padStart(3,'0')]
 ]
 return {board,unit,boot,start,blank,empty,bootReset,info,issues,rows,mode:candidate?'Application update':'Recovery comparison'}
}
function mcuView(){
 const links='<div class="row">'+[[43,'Programmer hub'],[38,'Fresh controller'],[16,'Chip setup'],[42,'Firmware deployment'],[29,'Acceptance tests']].map(([n,label])=>'<button onclick="tab='+n+';editor()">'+label+'</button>').join('')+'</div>'
 if(!deploySizes(job.board).length)return '<div class="panel"><h2>MCU bring-up</h2><p>USBasp capture supports ATmega328P and ATmega2560. Use the controller tools below for other targets.</p>'+links+'</div>'
 const slot=(k,label)=>`<h3>${label}</h3><div class="row"><button id="muRead${k}">Read USBasp</button><button id="muOpen${k}">Open backup</button><button id="muSave${k}">Save private JSON</button></div><p id="muInfo${k}"></p>`
 return `<section class="panel" id="muHome"><div class="spread"><h2>MCU bring-up</h2><b>${esc(job.board)} · USBasp</b></div>
 ${links}
 <p>ISP resets the chip. Disconnect machinery and tools. Confirm power, isolation and pin orientation on a separate fixture. Only inspect hardware you are authorized to read.</p>
 <div class="row"><button id="muProbe">Check USBasp connection</button><span id="muProbeInfo"></span></div>
 <div class="lkGrid"><div>
 <label>Unit ID · changing clears captures<input id="muUnit" maxlength="48" placeholder="Fixture-01"></label>
 ${slot('A','1 · Capture original memory')}
 <h3>2 · Choose verification</h3>
 <select id="muMode" aria-label="Verification mode"><option value="restore">Recovery · compare all memory</option><option value="update">Application update · compare HEX</option></select>
 <label id="muHexRow">Application HEX from address zero<input id="muFile" type="file" accept=".hex"></label>
 ${slot('B','3 · Capture later memory')}
 <small>Windows reads require trusted AVRDUDE and a USBasp. The browser can compare saved JSON files. Memory clears when you leave. Save private backups first.</small>
 </div><div><h3>Original chip configuration</h3><div id="muConfig"></div></div></div>
 <div id="muStatus" role="status"></div><div id="muResults"></div>
 <div class="row"><button id="muRecord">Record MCU review</button><button id="muZip" class="primary">Export private recovery ZIP</button></div>
 <p>Saving the project or leaving this view clears captures. Export the private ZIP first. Keep an independent trusted backup. A checksum detects accidental changes. Verify the actual oscillator, reset behavior, board revision and protection settings separately. No restore or write commands are issued here.</p></section>`
}
function startMcu(){
 const el=k=>$('#mu'+k),root=el('Home'),bridge=window.chrome?.webview
 if(!root)return
 const p=job,board=p.board,slots={A:null,B:null}
 let request='',generation=0,report,candidate=null,originalHex=null,busy=false,timeout
 const unit=()=>el('Unit').value.trim()
 if(p.deployment?.board===board)el('Unit').value=p.deployment.unit
 else if(p.workspace?.journey?.unit)el('Unit').value=p.workspace.journey.unit
 function render(note=''){
  report=null
  el('Zip').disabled=el('Record').disabled=true
  el('Config').innerHTML=el('Results').innerHTML=''
  const update=el('Mode').value==='update'
  el('HexRow').hidden=!update
  el('File').disabled=!slots.A||busy
  el('Mode').disabled=busy
  el('Unit').disabled=busy
  for(const k of ['A','B']){
   const s=slots[k],disabled=busy||k==='B'&&(!slots.A||update&&!candidate)
   el('Read'+k).disabled=!bridge||disabled
   el('Open'+k).disabled=disabled
   el('Save'+k).disabled=!s
   el('Info'+k).textContent=s?s.record.time+' · SHA-256 '+s.record.sha256.slice(0,16)+'…':'No capture'
  }
  const state=el('Status')
  state.className='dpHold'
  state.textContent=note||'Enter the unit ID from the fixture and read or open the original backup.'
  if(!slots.A)return
  try{
   const r=mcuReview(p,slots.A,slots.B,candidate)
   el('Config').innerHTML=assistTable(['Observation','Original'],r.info)
   el('Results').innerHTML=assistTable(['Region','Bytes','Expected CRC32','Different bytes','First offset','Expected → observed'],r.rows)
   if(busy||note)return
   if(update&&!candidate){state.textContent='Load a contiguous application HEX. Bytes after the application up to the boot section are expected to be FF.';return}
   const status=slots.B?(r.issues.length?'Review required':'All compared regions match'):'Original captured · save a private backup'
   state.className=r.issues.length?'dpHold':'dpMatch'
   state.textContent=[status,...r.issues].join(' · ')
   report=r
   el('Record').disabled=el('Zip').disabled=false
  }catch(e){state.textContent=e.message}
 }
 function reset(all){
  generation++;clearTimeout(timeout);busy=false;request='';slots.B=null
  if(all){slots.A=null;candidate=null;originalHex=null;el('File').value=''}
 }
 function begin(k){
  reset(k==='A')
  try{mcuUnit(unit())}catch(e){render(e.message);return false}
  busy=true;render('Checking capture…');return true
 }
 async function receive(k,raw,imported,token){
  try{
   const data=imported?JSON.parse(raw):{...raw,unit:unit(),board,format:mcuFormat,time:new Date().toISOString()}
   const result=await mcuSeal(board,unit(),data,imported)
   if(!root.isConnected||token!==generation)return
   slots[k]=result;busy=false;render()
  }catch(e){if(root.isConnected&&token===generation){busy=false;render(e.message)}}
 }
 let probe='',probeTimer
 el('Probe').disabled=!bridge
 el('Probe').onclick=()=>{
  probe='usb-list:'+crypto.randomUUID()
  el('Probe').disabled=true;el('ProbeInfo').textContent='Checking Windows USB inventory…'
  probeTimer=setTimeout(()=>{probe='';el('Probe').disabled=false;el('ProbeInfo').textContent='Scan timed out. Check Device Manager.'},10000)
  bridge.postMessage(probe)
 }
 function reply(e){
  if(probe&&e.data?.request===probe){
   clearTimeout(probeTimer);probe='';el('Probe').disabled=false
   try{
    const adapters=usbDevices(e.data.devices).filter(d=>d.id==='16C0:05DC')
    el('ProbeInfo').textContent=!adapters.length?'No standard USBasp ID detected. Check the adapter in Programmer hub.':adapters.length>1?'Multiple USBasp IDs. Isolate one adapter before reading.':'USBasp ID detected · '+usbFault(adapters[0].problem)+' · confirm driver and target separately.'
   }catch{el('ProbeInfo').textContent='USB inventory unavailable.'}
   return
  }
  if(!request||request!==e.data?.request)return
  const k=slots.A?'B':'A'
  request='';clearTimeout(timeout)
  if(!e.data.snapshot){busy=false;render(e.data.error||'USBasp read failed.');return}
  receive(k,e.data.snapshot,false,generation)
 }
 bridge?.addEventListener('message',reply)
 linkCleanup=()=>{clearTimeout(probeTimer);reset(true);bridge?.removeEventListener('message',reply);linkCleanup=()=>{}}
 el('Unit').oninput=()=>{reset(true);render()}
 el('Mode').onchange=()=>{reset(false);candidate=null;originalHex=null;el('File').value='';render()}
 for(const k of ['A','B']){
  el('Open'+k).onclick=()=>{
   const token=generation
   pick('.json',text=>{
    if(token!==generation||!root.isConnected||!begin(k))return
    receive(k,text,true,generation)
   })
  }
  el('Read'+k).onclick=()=>{
   if(!begin(k))return
   el('Status').textContent='Confirm the Windows prompt. Keep the fixture connected until the read finishes.'
   request='mcu:'+(board==='Mega 2560'?'2560':'328p')+':'+crypto.randomUUID()
   timeout=setTimeout(()=>{reset(false);render('Read timed out. Wait for the programmer to finish before retrying.')},240000)
   bridge.postMessage(request)
  }
  el('Save'+k).onclick=()=>download(unit()+'-'+k+'.json',JSON.stringify(slots[k].record),'application/json')
 }
 el('File').onchange=async e=>{
  reset(false);candidate=null;originalHex=null
  const token=generation,file=e.target.files[0]
  busy=true;render('Checking application…')
  try{
   if(!file||file.size>2e6)throw Error('Choose a HEX file below 2 MB.')
   const bytes=new Uint8Array(await file.arrayBuffer())
   if(token!==generation)return
   const data=deployImage(board,bytes)
   mcuReview(p,slots.A,null,data)
   candidate=data;originalHex=bytes;busy=false;render()
  }catch(e){if(token===generation){busy=false;render(e.message)}}
 }
 el('Record').onclick=()=>safe(()=>{
  const detail=unit()+' · '+slots.A.record.signature+' · '+report.boot+' B boot section · '+(slots.B?report.mode:'Original only')+' · '+report.issues.length+' findings · '+slots.A.record.sha256.slice(0,16)
  platformRecord('mcu',detail,!!report.issues.length||!slots.B)
 })
 el('Zip').onclick=()=>safe(()=>{
  const files={'Review.json':JSON.stringify(report,null,2),'Bring-up.txt':[unit(),board,report.mode,...report.issues,
   'Private controller memory. Protect all copies. Check the device serial and board revision separately.',
   'Open A.json and B.json in MCU bring-up for recovery comparison. For application comparisons, open A.json, select update, choose Application.hex and then open B.json.',
   'Regions are file evidence only. Restore and commissioning require separate qualified review.'].join('\n')}
  for(const [k,s] of Object.entries(slots))if(s){
   files[k+'.json']=JSON.stringify(s.record)
   files[k+'-flash.bin']=s.flash;files[k+'-eeprom.bin']=s.eeprom
  }
  if(candidate){files['Application.bin']=candidate;files['Application.hex']=originalHex}
  download(unit()+'-private.zip',engineeringZip(files),'application/zip')
 })
 render()
}
