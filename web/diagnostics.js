// External images and readbacks only. No probe transactions or flash commands.
const diagProfiles={
 STM32:['STM32F103C8','BIN','SWD · ST-LINK, J-Link or CMSIS-DAP','Confirm the C8 density, board revision and application origin at 0x08000000.'],
 ESP32:['ESP32 classic','BIN','UART · CP210x, CH34x or FTDI','Use one plaintext ESP image. Confirm the partition offset and flash size against the board records.'],
 RP2040:['RP2040 Pico','UF2','BOOTSEL or SWD','Use an RP2040 UF2 with a standard boot2 page and vector table. Check external QSPI capacity.'],
 'Pico W':['Pico W','UF2','BOOTSEL or SWD','Confirm the wireless board variant independently. RP2040 family ID is shared across boards.']
}
async function diagDigest(bytes){
 const hash=await crypto.subtle.digest('SHA-256',bytes)
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}
function diagBootCRC(bytes){
 let crc=0xffffffff
 for(const b of bytes){
  crc^=b<<24
  for(let i=0;i<8;i++)crc=crc<<1^(crc<0?0x04c11db7:0)
 }
 return crc>>>0
}
function diagArm(board,bytes){
 const t=mtChips[board],pico=board!=='STM32',at=pico?256:0
 let image=bytes
 const details=[]
 if(pico){
  const data=new Uint8Array(t.flash)
  const result=imageReview(board,bytes,(offset,part)=>data.set(part,offset))
  if(result.first||result.size!==result.last+1)throw Error('Use a contiguous UF2 starting at the first flash page. Sparse coverage cannot verify gaps.')
  image=data.slice(0,result.size)
 }
 if(image.length<at+10||image.length>t.flash)throw Error('Image does not fit the selected flash window or lacks a vector table.')
 const d=new DataView(image.buffer,image.byteOffset,image.length)
 if(pico){
  const crc=diagBootCRC(image.subarray(0,252))
  if(crc!==d.getUint32(252,true))throw Error('Boot2 CRC mismatch. Check the first UF2 page and board profile.')
  details.push(['Boot2 CRC',mcuHex(crc)])
 }
 const stack=d.getUint32(at,true),reset=d.getUint32(at+4,true),pc=reset-1
 if(stack%8||stack<=t.sram||stack>t.sram+t.ram)throw Error('Initial stack must be 8-byte aligned inside the selected SRAM or at its upper boundary.')
 if(!(reset&1)||pc<t.rom+at+8||pc+2>t.rom+image.length)throw Error('Reset vector must reference Thumb code within the supplied flash image.')
 if(d.getUint16(pc-t.rom,true)===65535)throw Error('Reset vector points to an erased instruction.')
 details.push(['Initial stack',mcuHex(stack)],['Reset handler',mcuHex(pc)])
 return {image,base:t.rom,capacity:t.flash,offset:0,details,segments:[]}
}
async function diagEsp(bytes,offset){
 if(bytes.length<48||bytes[0]!==0xe9||!bytes[1]||bytes[1]>16)throw Error('Expected a single ESP32 image with a 24-byte header and 1–16 segments.')
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const word=n=>view.getUint32(n,true)
 if(view.getUint16(12,true)!==0)throw Error('Chip ID differs. This profile only covers classic ESP32.')
 const size=bytes[3]>>4
 if(size>4||bytes[23]>1)throw Error('Unsupported flash capacity or digest flag.')
 const capacity=1048576*2**size
 if(!Number.isInteger(offset)||offset<0||offset%4096||offset+bytes.length>capacity)throw Error('Enter a 4 KiB aligned partition offset within the declared flash size.')
 const segments=[],entry=word(4)
 let pos=24,xor=0xef
 for(let i=0;i<bytes[1];i++){
  if(pos+8>bytes.length)throw Error('Truncated ESP segment header.')
  const address=word(pos),length=word(pos+4)
  pos+=8
  if(length%4||pos+length>bytes.length||address+length>4294967296)throw Error('Invalid ESP segment length or address at segment '+(i+1)+'.')
  if(address&&length&&segments.some(s=>s.address&&s.length&&s.address<address+length&&address<s.address+s.length))throw Error('Overlapping ESP load addresses.')
  segments.push({address,length,fileOffset:pos})
  for(let j=0;j<length;j++)xor^=bytes[pos+j]
  pos+=length
 }
 const end=Math.floor(pos/16)*16+16
 if(bytes.length!==end+bytes[23]*32)throw Error('Unexpected image length. Use a single image without merged, padded or signed trailers.')
 if(bytes[end-1]!==xor)throw Error('ESP segment checksum mismatch. Re-export the original binary.')
 if(bytes[23]&&await diagDigest(bytes.subarray(0,end))!==Array.from(bytes.subarray(end),n=>n.toString(16).padStart(2,'0')).join(''))throw Error('Appended SHA-256 digest differs from the image.')
 if(entry<0x40000000||entry>=0x40400000||!segments.some(s=>entry>=s.address&&entry<s.address+s.length))throw Error('ESP entry point lies outside the loaded code segments.')
 return {image:bytes,base:0,offset,capacity,segments,details:[['Entry point',mcuHex(entry)],['Segments',segments.length],['Payload XOR',mcuHex(xor)],['Appended digest',bytes[23]?'Matches':'Absent']]}
}
async function diagReview(board,bytes,readback,offset){
 if(!Object.hasOwn(diagProfiles,board)||!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>16777216)throw Error('Choose a supported target and a nonempty image up to 16 MiB.')
 const {image,base,capacity,offset:start,details,segments}=board==='ESP32'?await diagEsp(bytes,offset):diagArm(board,bytes)
 if(readback&&(!(readback instanceof Uint8Array)||readback.length!==capacity))throw Error('Use a full raw flash dump of exactly '+capacity+' bytes starting at flash offset zero.')
 const regions=[]
 let differences=0
 const page=board==='STM32'?1024:4096
 if(readback)for(let i=0;i<image.length;i+=page){
  const end=Math.min(i+page,image.length)
  let first=null,count=0
  for(let j=i;j<end;j++)if(image[j]!==readback[start+j]){count++;first??=j}
  if(count)regions.push({erased:readback.subarray(start+i,start+end).every(x=>x===255),address:base+start+i,count,first:base+start+first,expected:image[first],observed:readback[start+first]})
  differences+=count
 }
 const report={board,capacity,origin:base+start,length:image.length,uncompared:capacity-image.length,details,segments,
  sourceSHA256:await diagDigest(bytes),dumpSHA256:readback?await diagDigest(readback):null,
  differences:readback?differences:null,regions,scope:'Checks apply only to the supplied image range. File consistency cannot establish firmware origin, electrical compatibility or safe operation.'}
 return {report,image}
}
function diagInspect(root,r,image,dump){
 root.innerHTML='<div class="spread"><h3>Memory inspector</h3><div class="row"><input aria-label="Flash address" id="dgAddress"><button id="dgGo">Inspect</button><button id="dgBack">−16</button><button id="dgForward">+16</button></div></div><div id="dgBytes"></div>'
 const address=$('#dgAddress'),output=$('#dgBytes')
 let index=0
 function show(value){
  const i=value-r.origin
  if(!Number.isSafeInteger(i)||i<0||i>=r.length){
   output.textContent='Choose an address from '+mcuHex(r.origin)+' through '+mcuHex(r.origin+r.length-1)+'.'
   return
  }
  index=Math.floor(i/16)*16
  address.value=mcuHex(value)
  $('#dgBack').disabled=index===0
  $('#dgForward').disabled=index+16>=image.length
  const observed=r.board==='ESP32'?r.origin:0
  const cells=Array.from({length:Math.min(16,r.length-index)},(_,j)=>index+j)
  const hex=n=>n.toString(16).toUpperCase().padStart(2,'0')
  output.innerHTML=assistTable(['Base '+mcuHex(r.origin+index),...cells.map(n=>'+'+hex(n-index))],
   [['Image',...cells.map(n=>hex(image[n]))],...(dump?[['Dump',...cells.map(n=>hex(dump[n+observed]))]]:[])])
  cells.forEach((n,j)=>{
   if(dump&&image[n]!==dump[n+observed])output.querySelectorAll('tbody td:nth-child('+(j+2)+')').forEach(c=>c.className='dgBad')
   if(n===i)output.querySelector('th:nth-child('+(j+2)+')').className='dgSelected'
  })
 }
 $('#dgGo').onclick=()=>show(/^(?:0x[\da-f]+|\d+)$/i.test(address.value.trim())?Number(address.value):NaN)
 $('#dgBack').onclick=()=>show(r.origin+index-16)
 $('#dgForward').onclick=()=>show(r.origin+index+16)
 show(r.regions[0]?.first??r.origin)
}
function diagView(){
 return `<section class="panel" id="dgHome"><div class="spread"><h2>Firmware diagnostics</h2><button onclick="tab=43;editor()">Programmer hub</button></div>
 <p>Inspect a supplied firmware file and compare its bytes with an independent flash dump. No connection or device commands.</p>
 <div class="lkGrid"><div><h3>1 · Select the target</h3>
 <label>Controller profile<select id="dgBoard">${Object.entries(diagProfiles).map(([key,[name]])=>'<option value="'+key+'">'+name+'</option>').join('')}</select></label>
 <div id="dgGuide"></div>
 <label id="dgOffsetRow">Partition offset in hex or decimal<input id="dgOffset" placeholder="From partition table"></label>
 <h3>2 · Load bench files</h3>
 <label><span id="dgFormat"></span><input id="dgImage" type="file"></label>
 <label>Full flash dump · optional raw BIN<input id="dgDump" type="file" accept=".bin"></label>
 <small>Changing profile clears both files. Changing the image or offset clears the dump. Raw files stay out of projects and reports.</small></div>
 <div><h3>3 · Review results</h3><div role="status" id="dgStatus"></div><div id="dgDetails"></div></div></div>
 <div id="dgInspector"></div><div id="dgDiff"></div>
 <div class="row"><button class="primary" id="dgZip">Export diagnostic ZIP</button><button id="dgSave">Record firmware review</button><button onclick="tab=44;editor()">Engineering workspace</button></div>
 <p id="dgScope"></p></section>`
}
function startDiagnostics(){
 const el=k=>$('#dg'+k),root=el('Home'),bridge=window.chrome?.webview
 let generation=0,report=null,request='',timer
 const board=()=>el('Board').value
 el('Board').value=Object.hasOwn(diagProfiles,job.board)?job.board:'STM32'
 const columns=['Region start','Different bytes','First address','Expected','Observed','Dump range']
 const diffRows=r=>r.regions.map(g=>[mcuHex(g.address),g.count,mcuHex(g.first),mcuHex(g.expected),mcuHex(g.observed),g.erased?'All FF':'Data present'])
 function probeReply(e){
  if(!request||e.data?.request!==request)return
  clearTimeout(timer);request='';el('Probe').disabled=false
  try{
   const matches=usbReview(board(),e.data.devices,null,'').groups.filter(g=>g.route)
   el('Probes').textContent=matches.map(g=>g.count+' × '+g.name+' · '+g.problems.join(', ')).join(' / ')||'No listed interface. Check the data cable, USB driver and project profile.'
  }catch{el('Probes').textContent='Scan failed. Check Device Manager.'}
 }
 bridge?.addEventListener('message',probeReply)
 linkCleanup=()=>{generation++;clearTimeout(timer);bridge?.removeEventListener('message',probeReply);linkCleanup=()=>{}}
 function profile(){
  const [,format,probe,guide]=diagProfiles[board()]
  clearTimeout(timer);request=''
  el('Guide').innerHTML='<b>'+esc(probe)+'</b><p>'+esc(guide)+'</p><button id="dgProbe">Find USB interfaces</button><p id="dgProbes"></p>'
  el('Probe').disabled=!bridge
  if(!bridge)el('Probes').textContent='Live USB inventory requires Windows.'
  el('Probe').onclick=()=>{
   request='usb-list:'+crypto.randomUUID()
   el('Probe').disabled=true;el('Probes').textContent='Checking USB inventory…'
   timer=setTimeout(()=>{request='';el('Probe').disabled=false;el('Probes').textContent='Scan timed out.'},10000)
   bridge.postMessage(request)
  }
  el('Format').textContent='Firmware · '+format
  el('Image').accept='.'+format.toLowerCase()
  el('OffsetRow').hidden=board()!=='ESP32'
  el('Image').value=el('Offset').value=''
  update(true)
 }
 async function update(clear){
  const token=++generation,target=board(),file=el('Image').files[0],offset=el('Offset').value.trim()
  if(clear)el('Dump').value=''
  const dump=el('Dump').files[0],state=el('Status')
  report=null
  el('Zip').disabled=el('Save').disabled=el('Dump').disabled=true
  el('Inspector').innerHTML=el('Details').innerHTML=el('Diff').innerHTML=''
  el('Scope').textContent=target!==job.board?'File review only. Select the same controller in Electronics & firmware to record results.':'A matching USB model cannot establish controller identity.'
  state.className='';state.textContent='Choose a firmware file to inspect.'
  if(!file)return
  state.textContent='Checking file structure and memory coverage…'
  try{
   if(file.size>16777216||dump?.size>16777216)throw Error('Maximum file size is 16 MiB.')
   if(target==='ESP32'&&!/^(?:0x[0-9a-f]+|[0-9]+)$/i.test(offset))throw Error('Enter the firmware partition offset from the board documentation.')
   const bytes=new Uint8Array(await file.arrayBuffer()),capture=dump?new Uint8Array(await dump.arrayBuffer()):null
   const {report:r,image}=await diagReview(target,bytes,capture,Number(offset))
   if(token!==generation||!root.isConnected)return
   report=r
   diagInspect(el('Inspector'),r,image,capture)
   state.className=r.differences===0?'dpMatch':'dpHold'
   state.textContent=r.differences===null?'Structure checked. Compare a '+r.capacity+' byte dump.':r.differences?r.differences+(r.differences===1?' differing byte. First at ':' differing bytes. First at ')+mcuHex(r.regions[0].first)+'. Check the image version and base address.':'Image range matches · '+r.length+' bytes'
   if(r.regions[0]?.erased)state.textContent+=' First differing region reads entirely FF. Check dump coverage and protection status.'
   el('Details').innerHTML=assistTable(['Image property','Value'],[['Start address',mcuHex(r.origin)],['Image bytes',r.length],['Outside image',r.uncompared],...r.details])+
    '<details><summary>SHA-256 and segment details</summary><p>'+r.sourceSHA256+'</p>'+(r.dumpSHA256?'<p>'+r.dumpSHA256+'</p>':'')+
    (r.segments.length?assistTable(['File offset','Load address','Bytes'],r.segments.map(s=>[mcuHex(s.fileOffset),mcuHex(s.address),s.length])):'')+'</details>'
   if(r.regions.length)el('Diff').innerHTML='<h3>Differing regions · '+Math.min(12,r.regions.length)+' of '+r.regions.length+'</h3>'+assistTable(columns,diffRows(r).slice(0,12))
   el('Scope').textContent+=' '+r.scope
   el('Dump').disabled=el('Zip').disabled=false
   el('Save').disabled=target!==job.board||!dump
  }catch(e){
   if(token!==generation||!root.isConnected)return
   state.className='dpHold';state.textContent=e.message
   el('Dump').disabled=!dump
  }
 }
 el('Board').onchange=profile
 el('Offset').oninput=el('Image').onchange=()=>update(true)
 el('Dump').onchange=()=>update(false)
 el('Save').onclick=()=>safe(()=>{
  if(!report||el('Save').disabled)return
  platformRecord('flash',report.length+' B at '+mcuHex(report.origin)+' · '+report.differences+' differences · image SHA-256 '+report.sourceSHA256,report.differences!==0)
 })
 el('Zip').onclick=()=>safe(()=>{
  if(!report)return
  const files={'Diagnostics.json':JSON.stringify(report,null,2),'Differences.csv':csvTable([columns,...diffRows(report)]),
   'Review.txt':[diagProfiles[report.board][0],el('Status').textContent,diagProfiles[report.board][3],report.scope].join('\n')}
  download('Firmware-diagnostics.zip',engineeringZip(files),'application/zip')
 })
 profile()
}
