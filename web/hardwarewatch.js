// USB enumeration is passive. Only a user-initiated AVR read can reset a target.
const hwScope='Isolated fixtures only. Disconnect all machinery and motor power. USB IDs identify possible adapters. Verify target identity, wiring and instrument calibration independently. No programming or motion.'
const hwHeader='utc,unit,volts,clock_MHz'
function hwSamples(text,unit){
 mcuUnit(unit)
 if(typeof text!=='string'||text.length>1048576)throw Error('Use a log up to 1 MiB.')
 const lines=text.trim().split(/\r?\n/)
 if(lines.shift()!==hwHeader||!lines.length||lines.length>10000)throw Error('Use '+hwHeader+' and 1–10,000 readings.')
 let previous=0
 return lines.map((line,i)=>{
  const fields=line.split(','),[utc,id,v,c]=fields,t=Date.parse(utc)
  if(fields.length!==4||unit!==id)throw Error('Check unit and columns on line '+(i+2)+'.')
  if(!Number.isFinite(t)||new Date(t).toISOString()!==utc||t<=previous)throw Error('Use increasing UTC timestamps with milliseconds on line '+(i+2)+'.')
  if(![v,c].every(x=>/^\d{1,4}(\.\d{1,9})?$/.test(x))||+v>100||+c>1000)throw Error('Check V and MHz on line '+(i+2)+'.')
  previous=t
  return {utc,t,volts:+v,clock:+c}
 })
}
function hwMerge(previous,incoming){
 const seen=new Map(previous.map(row=>[row.t,row]))
 if(previous.length&&incoming.at(-1).t<previous.at(-1).t)throw Error('Logger time moved backwards. Review the log before starting a new session.')
 for(const row of incoming){
  const old=seen.get(row.t)
  if(old&&(old.volts!==row.volts||old.clock!==row.clock))throw Error('Previously recorded values changed. Review the source log.')
  seen.set(row.t,row)
 }
 if(seen.size>10000)throw Error('Session reached 10,000 samples. Export the report and start a new log.')
 return Array.from(seen.values()).sort((a,b)=>a.t-b.t)
}
function hwCompatible(board,probe,id){
 if(!boardPaths[board]?.[0].includes(probe))return false
 if(probe===7)return ['1366:0101','0403:6010'].includes(id)||board==='STM32'&&id==='0483:3748'
 const route=usbModels[id]?.[1]
 return usbPaths[board].includes(route)&&[['ISP'],['Uno','Mega','UART'],['SWD','STM'],['UF2'],['UART']][probe]?.includes(route)
}
function hwReview(p,s,now=Date.now()){
 const d=fdrProfile(p.board),issues=[],checks=[],devices=usbDevices(s.devices||[])
 const adapters=devices.filter(a=>hwCompatible(p.board,s.probe,a.id))
 const fresh=s.scanned>0&&now>=s.scanned&&now-s.scanned<=10000
 if(!fresh)issues.push('USB inventory missing or stale. Check the Windows bridge and rescan.')
 if(!adapters.length)issues.push('No matching adapter. Check the interface, data cable and driver.')
 if(adapters.length>1)issues.push('Multiple matching adapters. Isolate one before identifying the target.')
 for(const a of adapters)if(a.problem)issues.push(a.id+' · '+usbFault(a.problem))
 let unitOK=true
 try{mcuUnit(s.unit)}catch(e){unitOK=false;issues.push(e.message)}
 const conflict=s.plan&&(s.plan.board!==p.board||s.plan.unit&&s.plan.unit!==s.unit||s.plan.probe!==s.probe)
 if(conflict)issues.push('Unit or programmer differs from the saved plan.')
 if(s.plan?.mode==='Fresh'&&[1,3].includes(s.probe))issues.push('This path requires an existing loader or assembled board.')
 const ready=fresh&&adapters.length===1&&adapters[0].id==='16C0:05DC'&&adapters[0].problem===0&&s.probe===0&&d.avr&&unitOK&&!conflict
 const samples=s.samples||[],last=samples.at(-1)
 if(!last)issues.push('No instrument readings. Check the target reference and hardware clock.')
 else{
  if(!s.watching)issues.push('Imported snapshot only. Confirm current readings independently.')
  if(last.t>now||now-last.t>15000)issues.push('Instrument timestamp stale or in the future. Check UTC and the logger.')
  for(const [key,label,ref] of [['volts','V',d.volts],['clock','MHz',d.mhz]]){
   const low=s[key+'Min'],high=s[key+'Max']
   const values=samples.map(x=>x[key]),lo=Math.min(...values),hi=Math.max(...values)
   const valid=Number.isFinite(low)&&Number.isFinite(high)&&low>0&&low<=ref&&ref<=high
   const count=valid?values.filter(n=>n<low||n>high).length:null
   if(!valid)issues.push('Enter documented '+label+' limits enclosing the '+ref+' '+label+' profile.')
   else if(count)issues.push(count+' readings outside the '+label+' limits. Investigate the full log.')
   checks.push([label,ref,last[key],lo,hi,count??'Unknown'])
  }
 }
 if(s.plan?.identity&&s.plan.identity.toUpperCase().replace(/^0X/,'').replace(/[ :\-]/g,'')!==d.part.toUpperCase().replace(/[ :\-]/g,''))issues.push('Saved chip identity differs from the controller profile.')
 const fixture=bdSignals.every((_,i)=>s.checks[i]===true)
 if(s.logError)issues.push('Instrument log rejected. Resolve the input error before reading.')
 if(!fixture)issues.push('Confirm all four fixture checks.')
 const verified=[]
 for(const [i,cap] of s.caps.entries()){
  if(cap.record.board!==p.board||cap.record.unit!==s.unit)throw Error('Capture identity changed.')
  const report=mcuReview(p,cap)
  issues.push(...report.issues)
  if(s.plan?.mode==='Fresh'&&(!report.blank||!report.empty))issues.push('Fresh plan differs from captured memory.')
  if(report.bootReset&&s.plan&&report.boot!==s.plan.reserve)issues.push('Reset boot boundary conflicts with the saved plan.')
  if(s.plan?.expectedFuses&&cap.record.config.map(n=>mcuHex(n).slice(2)).join('')!==s.plan.expectedFuses)issues.push('Capture differs from expected fuse configuration.')
  verified.push([i+1,cap.record.signature,cap.record.time,cap.record.sha256,ebCRC(cap.flash),ebCRC(cap.eeprom)])
 }
 let rows=[]
 if(d.avr&&s.probe===0){
  if(s.caps.length!==2)issues.push('Two independent USBasp reads are pending.')
  else{
   const r=mcuReview(p,...s.caps)
   rows=r.rows;issues.push(...r.issues)
  }
 }else issues.push('Confirm chip identity with the vendor tool. This adapter profile supports discovery only.')
 return {issues:[...new Set(issues)],checks,adapters,verified,rows,canRead:!!(ready&&fixture&&!s.logError&&(!last||checks.every(a=>a[5]===0)&&last.t<=now&&now-last.t<=15000))}
}
function hwFiles(p,s){
 const r=hwReview(p,s)
 return {'Read me.txt':[hwScope,p.board+' · '+s.unit+' · '+probeChoices[s.probe],s.watching?'Instrument log selected':'No live instrument stream',...r.issues,'Retain original captures privately. Repeat checks after any configuration or connection change.'].join('\n'),
 'Fixture.csv':csvTable([['Check','Confirmed'],...bdSignals.map((x,i)=>[x,s.checks[i]?'Yes':'No'])]),
 'Inventory.csv':csvTable([['VID:PID','Adapter','Windows status','Candidate'],...s.devices.filter(a=>usbModels[a.id]).map(a=>[a.id,usbModels[a.id][0],usbFault(a.problem),hwCompatible(p.board,s.probe,a.id)?'Yes':'No'])]),
 'Adapters.csv':csvTable([['UTC','Event'],...s.events]),
 'Instrument.csv':csvTable([['Unit','Nominal','Latest','Minimum','Maximum','Excursions'],...r.checks]),
 'Limits.json':JSON.stringify({unit:s.unit,board:p.board,volts:[s.voltsMin,s.voltsMax],clockMHz:[s.clockMin,s.clockMax]},null,2),
 'Readings.csv':[hwHeader,...s.samples.map(x=>[x.utc,s.unit,x.volts,x.clock].join(','))].join('\n'),
 'Captures.csv':csvTable([['Read','Signature','UTC','SHA-256','Flash CRC32','EEPROM CRC32'],...r.verified]),
 'Comparison.csv':csvTable([['Region','Bytes','CRC32','Differences','First offset','Change'],...r.rows])}
}
function hwStudio(p){
 const bridge=window.chrome?.webview,d=fdrProfile(p.board),el=k=>document.getElementById('hw'+k)
 const plan=p.rehearsal?.board===p.board?p.rehearsal:p.benchDesk?.plan
 const s={plan,probe:plan?.probe??d.paths[0],unit:plan?.unit||'',devices:[],scanned:0,samples:[],events:[],checks:bdSignals.map(()=>false),caps:[]}
 const table=rows=>'<table>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(String(x))+'</td>').join('')+'</tr>').join('')+'</table>'
 show('Hardware monitor',`<section id="hwHome">
 <div class="spread"><strong>${esc(p.board)} · ${d.part} · ${d.volts} V · ${d.mhz} MHz</strong><button id="hwZip" class="primary">Session report ZIP</button></div>
 <p>${hwScope}</p>
 <div class="hwGrid"><div><h3>1 · Programmer discovery</h3>
 <div class="bxFields"><label>Unit ID<input id="hwUnit" maxlength="48"></label>
 <label>Programmer<select id="hwProbe">${d.paths.map(i=>'<option value="'+i+'">'+probeChoices[i]+'</option>').join('')}</select></label></div>
 <div class="spread"><p id="hwScanState"></p><button id="hwScan">Rescan</button></div>
 <div id="hwDevices"></div><p id="hwPath"></p>
 <h3>2 · Isolated fixture</h3>
 ${bdSignals.map((label,i)=>'<label class="hwCheck"><input type="checkbox" id="hwCheck'+i+'">'+label+'</label>').join('')}
 <p>ISP resets the chip. A supported AVR read requires one USBasp and a trusted AVRDUDE executable. Changing the adapter or unit clears the reads.</p>
 <div class="row"><button id="hwRead">Read AVR</button><button id="hwSave">Save private capture</button></div>
 <p id="hwResult" role="status"></p><div id="hwCompare"></div>
 <div id="hwMemory" hidden><div class="bxFields"><label>Latest read<select id="hwBank"><option value="flash">Flash</option><option value="eeprom">EEPROM</option></select></label>
 <label>Byte offset<input id="hwOffset" type="number" min="0" step="1" value="0"></label></div><pre id="hwHex"></pre></div>
 </div><div><h3>3 · Instrument readings</h3>
 <p>Follow a local instrument CSV in a compatible desktop browser or import a snapshot. Use UTC with milliseconds. Enter the documented operating limits.</p>
 <div class="row"><button id="hwWatch">Follow CSV</button><button id="hwImport">Snapshot</button><input id="hwFile" hidden type="file" accept=".csv"><button id="hwStop">Clear log</button><button id="hwTemplate">CSV template</button></div>
 <p id="hwSource" role="status"></p><div class="bxFields">${['volts','clock'].map((k,i)=>['Min','Max'].map(t=>'<label>'+t+' · '+(i?'MHz':'V')+'<input id="hw'+k+t+'" type="number" min="0" step="any"></label>').join('')).join('')}</div>
 <div id="hwStats"></div><h3>4 · Commissioning review</h3><div id="hwStatus"></div><div id="hwIssues"></div>
 <details><summary>Adapter history</summary><div id="hwHistory"></div></details>
 </div></div></section>`)
 let closed=false,scan=null,read=null,handle=null,loading=false,version=0,lastKey=null
 const log=text=>{s.events.push([new Date().toISOString(),text]);if(s.events.length>100)s.events.shift()}
 function clearReads(reason){
  read=null;s.caps=[];el('Result').textContent=reason
  el('Hex').textContent='';el('Offset').value=0
 }
 function memory(){
  const cap=s.caps.at(-1)
  el('Memory').hidden=!cap
  if(!cap)return
  const bytes=cap[el('Bank').value],start=el('Offset').valueAsNumber
  el('Offset').max=bytes.length-1
  const lines=[]
  if(!Number.isInteger(start)||start<0||start>=bytes.length)lines.push('Enter 0–'+(bytes.length-1))
  else for(let i=start;i<Math.min(bytes.length,start+64);i+=8)lines.push(mcuHex(i).padEnd(9)+' '+Array.from(bytes.slice(i,i+8),n=>mcuHex(n).slice(2)).join(' '))
  el('Hex').textContent=lines.join('\n')
 }
 function render(){
  if(closed)return
  const r=hwReview(p,s)
  el('ScanState').textContent=!bridge?'Windows desktop required':s.scanned?'Automatic · '+new Date(s.scanned).toLocaleTimeString():scan?'Scanning USB…':'Inventory unavailable'
  el('Scan').disabled=!bridge||!!scan||!!read
  el('Read').disabled=!bridge||!!scan||!!read||!r.canRead
  el('Read').textContent=read?'Reading…':s.caps.length===1?'Repeat AVR read':s.caps.length?'Start new pair':'Read AVR'
  el('Save').disabled=!s.caps.length||!!read
  el('Probe').disabled=el('Unit').disabled=!!read
  el('Zip').disabled=!!read||!!scan||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,47}$/.test(s.unit)
  el('Path').textContent=cdPaths[s.probe]
  const known=s.devices.filter(x=>usbModels[x.id])
  el('Devices').innerHTML=known.length?table(known.map(a=>[usbModels[a.id][0],a.id,hwCompatible(p.board,s.probe,a.id)?'Candidate':'Other',usbFault(a.problem)])):'No recognized programmers'
  el('Stats').innerHTML=r.checks.length?table([['Unit','Profile','Latest','Min','Max','Outside'],...r.checks])+'<p>'+s.samples.length+' samples · '+s.samples.at(-1).utc+'</p>':''
  el('Status').textContent=r.issues.length?'Hold · '+r.issues.length+' observations':'Checks matched · independent approval required'
  el('Issues').innerHTML=r.issues.map(x=>'<p>'+esc(x)+'</p>').join('')
  el('History').innerHTML=table(s.events.slice().reverse())
  el('Compare').innerHTML=(s.caps.length?'<strong>Signature '+s.caps[0].record.signature+' · '+s.caps.length+' of 2 reads</strong>':'')+(r.rows.length?table([['Bank','Bytes','CRC32','Changed','First','Values'],...r.rows]):'')
  memory()
 }
 function inventory(devices){
  const active=devices.filter(a=>hwCompatible(p.board,s.probe,a.id))
  const key=active.map(a=>a.id+' / '+a.problem).sort().join(', ')
  if(key!==lastKey){
   if(lastKey!==null){clearReads('Adapter status changed. Repeat fixture checks.');resetChecks()}
   lastKey=key;log(probeChoices[s.probe]+' · '+(key||'No candidate'))
  }
  s.devices=devices;s.scanned=Date.now()
 }
 function resetChecks(){
  s.checks.fill(false);bdSignals.forEach((_,i)=>el('Check'+i).checked=false)
 }
 function failed(){
  scan=null;s.scanned=0;s.devices=[];lastKey=null;log('Inventory unavailable')
  clearReads('USB scan failed. Check the adapter and rescan.');resetChecks();render()
 }
 function poll(){
  if(closed||!bridge||read||scan)return
  scan={id:'usb-list:'+crypto.randomUUID(),at:Date.now()}
  try{bridge.postMessage(scan.id)}catch{failed()}
  render()
 }
 async function receive({data}){
  if(closed||!data?.request)return
  if(scan&&data.request===scan.id){
   scan=null
   try{inventory(usbDevices(data.devices));render()}catch{failed()}
  }else if(read&&read.id===data.request){
   const token=read
   try{
    if(!data.snapshot)throw Error(data.error||'No AVR capture returned.')
    const cap=await mcuSeal(p.board,s.unit,{...data.snapshot,board:p.board,unit:s.unit,format:mcuFormat,time:new Date().toISOString()},false)
    if(closed||read!==token)return
    s.caps.push(cap)
    el('Result').textContent='USBasp · '+cap.record.signature+' · '+cap.record.time
   }catch(e){if(!closed&&read===token)clearReads(e.message)}
   if(!closed&&(read===token||!read)){read=null;poll();render()}
  }
 }
 function stop(){
  version++;handle=null;loading=false;s.samples=[];s.logError=false;s.watching=false;el('Source').textContent=''
 }
 async function load(file){
  if(loading||closed)return
  const token=version
  loading=true
  try{
   const src=file||await handle.getFile()
   if(src.size>1048576)throw Error('Rotate the log at 1 MiB.')
   const text=await src.text()
   if(closed||token!==version)return
   s.samples=hwMerge(s.samples,hwSamples(text,s.unit));s.watching=!!handle
   el('Source').textContent=(handle?'Following every 3 seconds · ':'Snapshot · ')+src.name
  }catch(e){
   if(closed||token!==version)return
   s.logError=true;s.watching=false;handle=null;el('Source').textContent=e.message
  }finally{if(!closed&&token===version){loading=false;render()}}
 }
 el('Watch').disabled=typeof window.showOpenFilePicker!=='function'
 el('Watch').onclick=async()=>{
  const token=version
  try{
   const [selected]=await window.showOpenFilePicker({multiple:false,types:[{description:'Instrument CSV',accept:{'text/csv':['.csv']}}]})
   if(closed||token!==version)return
   stop();handle=selected;render();load()
  }catch(e){if(!closed&&e.name!=='AbortError')el('Source').textContent=e.message}
 }
 el('Import').onclick=()=>el('File').click()
 el('File').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file){stop();render();load(file)}}
 el('Stop').onclick=()=>{stop();render()}
 el('Template').onclick=()=>download('Instrument.csv',hwHeader+'\n','text/csv')
 el('Unit').value=s.unit;el('Probe').value=s.probe
 for(const key of ['Probe','Unit'])el(key).oninput=()=>{
  s.unit=el('Unit').value.trim();s.probe=+el('Probe').value
  stop();clearReads('');resetChecks();lastKey=null;inventoryIfCurrent();render()
 }
 function inventoryIfCurrent(){
  if(!s.scanned)return
  lastKey=s.devices.filter(a=>hwCompatible(p.board,s.probe,a.id)).map(a=>a.id+' / '+a.problem).sort().join(', ')
  log(probeChoices[s.probe]+' · '+(lastKey||'No candidate'))
 }
 for(const k of ['voltsMin','voltsMax','clockMin','clockMax'])el(k).oninput=()=>{s[k]=el(k).valueAsNumber;render()}
 bdSignals.forEach((_,i)=>el('Check'+i).onchange=()=>{s.checks[i]=el('Check'+i).checked;if(!s.checks[i])clearReads('Repeat checks after reconnecting.');render()})
 el('Bank').onchange=()=>{el('Offset').value=0;memory()}
 el('Offset').oninput=memory
 el('Scan').onclick=poll
 el('Read').onclick=()=>{
  if(read||scan||!bridge||!hwReview(p,s).canRead)return
  if(s.caps.length===2)clearReads('')
  read={at:Date.now(),id:'mcu:'+(p.board==='Mega 2560'?'2560':'328p')+':'+crypto.randomUUID()}
  try{bridge.postMessage(read.id)}catch(e){clearReads(e.message)}
  render()
 }
 el('Save').onclick=()=>download(s.unit+'-capture-'+s.caps.length+'.json',JSON.stringify(s.caps.at(-1).record),'application/json')
 el('Zip').onclick=()=>safe(()=>download('Hardware-review.zip',engineeringZip(hwFiles(p,s)),'application/zip'))
 bridge?.addEventListener('message',receive)
 const tick=setInterval(()=>{
  if(closed)return
  if(scan&&Date.now()-scan.at>9000)failed()
  if(read&&Date.now()-read.at>180000)clearReads('Read timed out. Verify the fixture before retrying.')
  if(handle)load()
  poll();render()
 },3000)
 modal.addEventListener('close',()=>{
  closed=true;clearInterval(tick);bridge?.removeEventListener('message',receive)
  s.caps=[];handle=null;read=scan=null
 },{once:true})
 poll();render()
}
