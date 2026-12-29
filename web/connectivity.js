// Model hints only. VID/PID values are shared by clones and USB bridges.
const usbModels={
 '16C0:05DC':['USBasp','ISP'],
 '03EB:2104':['AVRISP mkII','ISP'],
 '03EB:2141':['Atmel-ICE','ISP'],
 '2341:0043':['Uno R3 USB interface','Uno'],
 '2341:0042':['Mega 2560 USB interface','Mega'],
 '1A86:7523':['CH340 serial bridge','UART'],
 '1A86:5523':['CH341 serial bridge','UART'],
 '0403:6001':['FT232 serial bridge','UART'],
 '10C4:EA60':['CP210x serial bridge','UART'],
 '1366:0101':['SEGGER J-Link','SWD'],
 '0D28:0204':['DAPLink interface','SWD'],
 '2E8A:0004':['Picoprobe','SWD'],
 '10C4:EA70':['CP2105 dual serial bridge','UART'],
 '0403:6010':['FT2232 dual interface','UART'],
 '0483:3748':['ST-LINK/V2','STM'],
 '0483:374B':['ST-LINK/V2-1','STM'],
 '0483:374E':['STLINK-V3','STM'],
 '0483:DF11':['STM32 DFU interface','DFU'],
 '2E8A:0003':['RP2040 BOOTSEL','UF2'],
 '2E8A:000C':['Raspberry Pi Debug Probe','SWD'],
 '04D8:0033':['PICkit 2','ICSP'],
 '04D8:900A':['PICkit 3','ICSP'],
 '16C0:0478':['Teensy bootloader','Loader']
}
const usbPaths={
 [unoTarget]:['ISP','Uno','UART'],'Nano Classic · ATmega328P':['ISP','UART'],'Mega 2560':['ISP','Mega','UART'],
 STM32:['STM','SWD'],RP2040:['UF2','SWD'],'Pico W':['UF2','SWD'],ESP32:['UART'],PIC:['ICSP'],Teensy:['Loader']
}
function usbDevices(rows){
 if(!Array.isArray(rows)||rows.length>512)throw Error('Expected up to 512 USB records.')
 return rows.map(r=>{
  if(typeof r?.id!=='string'||!/^([0-9a-f]{4}):([0-9a-f]{4})$/i.test(r.id)||!Number.isInteger(r.problem)||r.problem< -1||r.problem>65535)throw Error('Expected VID:PID and a Windows problem code.')
  return {id:r.id.toUpperCase(),problem:r.problem}
 })
}
function usbFault(code){
 return ({'-1':'Status unavailable · rescan',0:'No parent device error',10:'Cannot start · check driver and power',22:'Disabled · review Device Manager',28:'Driver missing · check vendor package',31:'Driver load failure · check vendor package',43:'Device stopped · check cable and power',52:'Driver signature problem · use a signed driver'})[code]||'Review in Device Manager'
}
function usbDiagnostics(board,log){
 if(typeof log!=='string'||log.length>32768)throw Error('Use a log of up to 32,768 characters.')
 const signatures=new Set(),findings=new Set(),expected=chipProfiles[board]?.[2]
 for(const line of log.split(/[\r\n]+/)){
  const sig=line.match(/\bdevice signature\s*(?:=|:)\s*(?:0x)?([a-f0-9]{6})\b/i)
  if(sig)signatures.add(sig[1].toUpperCase())
  if(/not in sync|programmer is not responding|initialization failed|failed to connect|no serial data received|timed? out/i.test(line))findings.add('No handshake · confirm the interface, target supply and boot mode.')
  if(/access is denied|permission denied|resource busy|access denied|port is busy/i.test(line))findings.add('Access blocked · close other port monitors and check permissions.')
  if(/verification error|verify failed|verification failed|hash of data verified incorrectly|contents? mismatch/i.test(line))findings.add('Verification failed · retain the backup and compare the readback before retrying.')
  if(/cannot find usb device|could not find usb device|no st-link detected|unable to find a matching cmsis-dap|libusb_error_no_device/i.test(line))findings.add('Probe missing · compare USB scans and check the vendor driver.')
  if(/target voltage (?:too low|not detected)|target not powered|vtarget\s*[:=]\s*0(?:\.0+)?\s*v\b/i.test(line))findings.add('Power warning · stop and have the isolated fixture supply checked.')
  if(/wrong boot mode|invalid head of packet/i.test(line))findings.add('Boot communication failed · verify the documented boot mode and serial settings.')
 }
 if(signatures.size>1)findings.add('Conflicting signatures · use a single controller session.')
 for(const value of signatures){
  if(['000000','FFFFFF'].includes(value))findings.add('Invalid signature · check target power, clock and ISP connections.')
  else if(value!==expected)findings.add('AVR signature differs from the project · check the selected controller.')
 }
 return {signatures:[...signatures],findings:[...findings]}
}
function usbReview(board,devices,baseline,log){
 const current=usbDevices(devices),prior=baseline===null?null:usbDevices(baseline)
 const paths=usbPaths[board]||[],diagnostics=usbDiagnostics(board,log)
 const groups=[]
 for(const id of new Set([...current,...(prior||[])].map(x=>x.id))){
  const entries=current.filter(x=>x.id===id),before=prior?.filter(x=>x.id===id)
  const [name,...interfaces]=usbModels[id]||['Unrecognized USB model']
  const route=interfaces.find(x=>paths.includes(x))
  const status=list=>list.map(x=>x.problem).sort((a,b)=>a-b)
  const count=entries.length,delta=before?count-before.length:null
  const change=!before?'—':delta?((delta>0?'+':'')+delta):String(status(entries))!==String(status(before))?'Status changed':'Unchanged'
  const problems=[...new Set(status(entries))].map(n=>(n>0?'Code '+n+' · ':'')+usbFault(n))
  groups.push({id,name,count,change,route:route||'',problems})
 }
 groups.sort((a,b)=>Number(!!b.route)-Number(!!a.route)||a.id.localeCompare(b.id))
 const candidates=groups.filter(x=>x.route&&x.count)
 const advice=[]
 if(!paths.length)advice.push('Use the OEM engineering tool and exact controller manual.')
 else if(!candidates.length)advice.push('No listed interface for this board. Check a data cable and compare scans before and after connecting an isolated adapter.')
 if(candidates.reduce((n,x)=>n+x.count,0)>1)advice.push('Multiple possible devices. Isolate one adapter and rescan.')
 if(candidates.some(x=>x.route==='UART'))advice.push('A serial bridge alone cannot identify the chip. Confirm the bootloader separately.')
 if(candidates.some(x=>['UART','Uno','Mega'].includes(x.route))&&paths.includes('ISP'))advice.push('A blank AVR needs an ISP programmer. Serial upload requires an existing bootloader.')
 if(current.some(x=>x.problem!==0))advice.push('Review flagged devices in Device Manager. Check each interface of composite probes separately.')
 return {board,current,prior,groups,...diagnostics,advice}
}
function usbView(){
 return `<section id="usbHub" class="panel">
 <div class="spread"><h2>Programmer hub</h2><b>${esc(job.board)} · ${esc(boards[job.board])}</b></div>
 <p>Use an isolated fixture with all machine wiring disconnected. Windows scans USB parent devices without opening a port. A listed adapter cannot confirm the target or its wiring.</p>
 <div class="row"><button class="primary" id="usScan">Scan Windows USB</button><button id="usBase">Set baseline</button><button id="usExample">Try example</button><button id="usLoad">Open snapshot</button><button id="usCompare">Compare snapshot</button><button id="usRecord">Record USB review</button><button id="usExport">Export report</button></div>
 <small>Scan or open the first inventory, then compare a second snapshot. A new inventory clears the log. Exports include IDs for all listed USB models.</small><p role="status" id="usState"></p>
 <div id="usTable"></div>
 <div class="lkGrid"><div><h3>Programmer output</h3>
 <label>Paste one session · up to 32,768 characters<textarea id="usLog" rows="6" maxlength="32768" spellcheck="false" placeholder="AVRDUDE, esptool or probe messages"></textarea></label>
 <button id="usFile">Open text log</button><small> Raw logs and USB serial numbers stay out of reports.</small></div>
 <div><h3>Diagnostic review</h3><div id="usAdvice" aria-live="polite"></div></div></div>
 <div class="row"><button onclick="tab=16;editor()">Chip setup</button><button onclick="tab=38;editor()">Fresh controller</button><button onclick="tab=40;editor()">Controller link</button><button onclick="tab=42;editor()">Firmware deployment</button></div></section>`
}
function startUsb(){
 const board=job.board,bridge=window.chrome?.webview,el=k=>$('#us'+k),root=$('#usbHub')
 let devices=[],baseline=null,source='',stamp='',request='',timer,report
 function render(message=''){
  report=usbReview(board,devices,baseline,el('Log').value)
  const {groups,findings,signatures,advice}=report
  el('Scan').disabled=!bridge||!!request
  el('Compare').disabled=!source||source==='Simulated example'||!!request
  el('Base').disabled=source!=='Windows'||!!request
  el('Record').disabled=source!=='Windows'||!!request
  el('Export').disabled=!!request||(!source&&!el('Log').value.trim())
  el('State').textContent=message||(source?source+' · '+stamp+' · '+devices.length+' USB devices'+(baseline?' · compared with baseline':''):bridge?'Scan before connecting the adapter, set a baseline, then connect and scan again.':'Live scans require the Windows app. Try an example, load a report or paste a log.')
  el('Table').innerHTML=groups.length?assistTable(['USB model','VID:PID','Present','Change','Possible route','Windows status'],groups.map(g=>[g.name,g.id,g.count,g.change,g.count&&g.route||'—',g.problems.join(' / ')||'Absent'])):''
  const notes=[...findings]
  if(signatures.length)notes.push('AVR signature · '+signatures.join(', ')+' · project expects '+(chipProfiles[board]?.[2]||'a different family'))
  if(el('Log').value.trim()&&!findings.length&&!signatures.length)notes.push('No recognized messages. Check the full vendor log.')
  if(source)notes.push(...advice)
  el('Advice').className=findings.length?'dpHold':''
  el('Advice').innerHTML=notes.map(x=>'<p>'+esc(x)+'</p>').join('')||'<p>Confirm the exact board, probe interface and voltage in the vendor documentation.</p>'
 }
 function reset(){
  clearTimeout(timer);request='';devices=[];source='';stamp='';el('Log').value=''
 }
 function receive(e){
  if(!request||e.data?.request!==request)return
  clearTimeout(timer);request=''
  try{
   devices=usbDevices(e.data.devices);source='Windows';stamp=new Date().toISOString();render()
  }catch{render('USB scan unavailable. Check Device Manager and retry.')}
 }
 bridge?.addEventListener('message',receive)
 linkCleanup=()=>{clearTimeout(timer);bridge?.removeEventListener('message',receive);linkCleanup=()=>{}}
 el('Scan').onclick=()=>{
  if(source!=='Windows')baseline=null
  reset()
  request='usb-list:'+crypto.randomUUID()
  render('Reading USB inventory…')
  timer=setTimeout(()=>{request='';render('Scan timed out. Retry when the adapter is stable.')},10000)
  bridge.postMessage(request)
 }
 el('Base').onclick=()=>{baseline=devices;render('Baseline recorded. Connect the isolated adapter and scan again.')}
 el('Example').onclick=()=>{
  reset();baseline=null
  devices=[{id:'16C0:05DC',problem:28},{id:'1A86:7523',problem:0}]
  source='Simulated example'
  el('Log').value='avrdude: Device signature = 0x000000\navrdude: initialization failed'
  render()
 }
 el('Log').oninput=()=>render()
 function openSnapshot(compare){
  const previous=report
  pick('.json',text=>{
  if(compare&&previous!==report)throw Error('Inventory changed. Select the comparison again.')
  if(!root.isConnected)return
  const data=JSON.parse(text)
  if(data.format!=='omega-usb-1'||!data.source)throw Error('Choose an Omega USB inventory report.')
  const rows=usbDevices(data.current)
  reset();baseline=compare?previous.current:null;devices=rows;source='Imported inventory only';render()
  })
 }
 el('Load').onclick=()=>openSnapshot(false)
 el('Compare').onclick=()=>openSnapshot(true)
 el('File').onclick=()=>pick('.txt,.log',s=>{
  if(!root.isConnected)return
  usbDiagnostics(board,s)
  el('Log').value=s;render()
 })
 el('Record').onclick=()=>safe(()=>{
  if(source!=='Windows'||request)return
  const matches=report.groups.filter(g=>g.route&&g.count)
  const count=matches.reduce((sum,g)=>sum+g.count,0)
  const problems=report.current.filter(x=>x.problem!==0).length
  const summary=count+(count===1?' possible device · '+matches[0].name:' possible devices')+' · '+problems+' status flags · '+report.findings.length+' log findings'
  platformRecord('usb',summary,count!==1||problems>0||report.findings.length>0)
 })
 el('Export').onclick=()=>download('Omega-USB.json',JSON.stringify({format:'omega-usb-1',source,stamp,...report},null,2),'application/json')
 render()
}
