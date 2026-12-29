// Device-neutral software registers. AVR links use the same logic as desktop replay.
const ebTargets={
 [unoTarget]:['atmega328p',2048,5],
 'Nano Classic · ATmega328P':['atmega328p',2048,5],
 'Mega 2560':['atmega2560',8192,6],
 ...Object.fromEntries(Object.entries(mtChips).map(([board,t])=>[board,[t.cpu,t.ram,t.cpu==='esp32'?94:40]]))
}
function ebDefault(p){
 return {...(mtChips[p.board]?mtSettings(p.board):{}),board:p.board,boot:imageTargets[p.board]?.[2]||0,stack:mtChips[p.board]?2048:512,opt:'s',inputs:0,outputs:0,
  pinsIn:[0,1,2,3,4,5,6,7],pinsOut:[0,1,2,3,4,5,6,7]}
}
function ebClean(raw){
 if(typeof raw?.board!=='string'||!Object.hasOwn(ebTargets,raw.board))throw Error('Select a supported AVR, STM32, RP2040 or ESP32 profile.')
 const {board,boot,stack,opt,inputs,outputs}=raw
 const integer=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max
 if(!integer(boot,(mtChips[board]?.flash||imageTargets[board][1])-1)||!integer(stack,ebTargets[board][1]-1)||!['s','2'].includes(opt))throw Error('Check boot and stack reserves in bytes and optimization.')
 if(!integer(inputs,255)||!integer(outputs,255))throw Error('Check signal polarity')
 function bank(a){
  if(!Array.isArray(a)||a.length!==8||a.some(x=>!integer(x,7))||new Set(a).size!==8)throw Error('Assign each bank bit once')
  return a.slice()
 }
 const v={board,boot,stack,opt,inputs,outputs,pinsIn:bank(raw.pinsIn),pinsOut:bank(raw.pinsOut)}
 if(raw.studio!==undefined){
  if(raw.studio!==true)throw Error('Invalid generation mode.')
  v.studio=true
 }
 if(mtChips[board])Object.assign(v,mtSettings(board,raw))
 if(raw.elf!==undefined){
  if(typeof raw.elf!=='string'||!raw.elf.length||raw.elf.length>90000||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw.elf))throw Error('Invalid stored ELF')
  v.elf=raw.elf
 }
 return v
}
function ebCRC(data){
 let n=-1
 for(const b of data)n=n>>>8^zipCRC[(n^b)&255]
 return (~n>>>0).toString(16).padStart(8,'0')
}
function ebRecipe(p,raw){
 const config=ebClean(raw)
 delete config.elf
 if(config.board!==p.board)throw Error('Board changed. Reset the build profile.')
 if(!p.sequenceCore)throw Error('Apply a sequence in Sequence firmware first.')
 const v=scClean(p.sequenceCore),profile=scTarget(p,v)
 if(!scChecks(v).every(t=>t.pass))throw Error('Check the sequence diagnostics.')
 const [mcu,ram,arch]=ebTargets[p.board],flash=mtChips[p.board]?.flash||imageTargets[p.board][1]
 const transform=(bits,from,to)=>bits.map((n,i)=>'    if ('+from+' & '+(1<<n)+'u) '+to+' |= '+(1<<i)+'u;').join('\n')
 const inverse=config.pinsOut.map((_,i)=>config.pinsOut.indexOf(i))
 let code=(config.studio?genDefinitions(p,profile):'')+scSource(v)+`
/* Simulated hardware abstraction. Port values live in RAM only. */
typedef struct { uint8_t input, guard, stop; uint16_t elapsed; } Sample;
volatile Sample omega_sample;
volatile uint8_t omega_pending, omega_result, omega_status;
static Omega machine;
uint8_t omega_adapter(Sample sample) {
    uint8_t raw = sample.input, inputs = 0, result = 0;
${transform(config.pinsIn,'raw','inputs')}
    inputs ^= ${config.inputs}u;
    uint8_t requests = omega_scan(&machine, inputs, sample.guard, sample.stop, sample.elapsed);
    requests ^= ${config.outputs}u;
${transform(inverse,'requests','result')}
    omega_status = machine.state;
    return result;
}
#ifndef OMEGA_HOST
#include <avr/pgmspace.h>
int main(void) {
    omega_result = ${inverse.reduce((m,n,i)=>m|((config.outputs>>n&1)<<i),0)}u;
    for (;;) {
        if (omega_pending) {
            omega_result = omega_adapter(omega_sample);
            omega_pending = 0;
        }
    }
}
#endif
`
 const target=mtChips[p.board]
 if(target)code=mtProgram(code,config,v)
 const key=ebCRC(new TextEncoder().encode(JSON.stringify([code,config,profile,v,p.revision,p.firmware])))
 const stamp=(target?'OMEGA43-':'OMEGA42-')+key+'-END'
 const source=code+'#ifndef OMEGA_HOST\nconst char omega_build[] '+(target?'':'PROGMEM ')+'__attribute__((used)) = "'+stamp+'";\n#endif\n'
 return {source,key,stamp,config,mcu,ram,flash,arch,profile,v,target,timing:target?mtTiming(config,v):null}
}
function ebInspect(r,bytes){
 if(r.target)return mtInspect(r,bytes)
 const invalid=msg=>{throw Error('ELF · '+msg)}
 if(!(bytes instanceof Uint8Array)||bytes.length<52||bytes.length>65536)invalid('Use a linked Omega AVR file up to 64 KiB.')
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
 if(u32(0)!==0x464c457f||bytes[4]!==1||bytes[5]!==1||bytes[6]!==1||u16(16)!==2||u16(18)!==83||u32(24)!==0||(u32(36)&127)!==r.arch)invalid('Expected an AVR executable for '+r.mcu+' with reset at zero.')
 const start=u32(28),n=u16(44)
 if(u16(42)!==32||!n||n>32||start<52||start+32*n>bytes.length)invalid('Check the program header table.')
 const image=new Uint8Array(r.flash),used=new Uint8Array(r.flash),ramUsed=new Uint8Array(r.ram)
 const ramBase=r.arch===6?0x800200:0x800100
 let flash=0,ram=0,initialized=0,top=0,ramTop=0,entry=false
 for(let i=0;i<n;i++){
  const k=start+32*i
  if(u32(k)!==1)continue
  const offset=u32(k+4),addr=u32(k+8),load=u32(k+12),size=u32(k+16),mem=u32(k+20)
  if(size>mem||offset+size>bytes.length)invalid('Segment outside file.')
  if(!mem)continue
  if(addr>=ramBase&&addr+mem<=ramBase+r.ram){
   const base=addr-ramBase
   if(ramUsed.subarray(base,base+mem).includes(1))invalid('Overlapping SRAM segments.')
   ramUsed.fill(1,base,base+mem)
   ram+=mem;initialized+=size;ramTop=Math.max(ramTop,base+mem)
  }else if(addr!==load||mem!==size||load+mem>r.flash)invalid('Unexpected memory region.')
  else if(addr===0&&(u32(k+24)&1))entry=true
  if(!size)continue
  if(load+size>r.flash||used.subarray(load,load+size).includes(1))invalid('Invalid flash range or overlap.')
  image.set(bytes.subarray(offset,offset+size),load)
  used.fill(1,load,load+size)
  flash+=size;top=Math.max(top,load+size)
 }
 if(!entry||!ram||!flash||used.subarray(0,top).includes(0))invalid('Missing reset code, static data or contiguous image.')
 if(!new TextDecoder('latin1').decode(image.subarray(0,top)).includes(r.stamp))invalid('Build identifier differs. Rebuild for this project, target and sequence.')
 const spare=r.flash-r.config.boot-top,free=r.ram-r.config.stack-ramTop
 return {key:r.key,mcu:r.mcu,flash,ram,initialized,spare,free,crc:ebCRC(image.subarray(0,top)),fit:spare>=0&&free>=0,image:image.slice(0,top)}
}
function ebCompare(r,report,bytes){
 if(r.target){
  if(bytes.length!==report.image.length)throw Error('Binary length differs from the program segment')
  const bad=bytes.findIndex((b,i)=>b!==report.image[i])
  if(bad!==-1)throw Error('Different byte at 0x'+(r.target.rom+bad).toString(16))
  return bytes.length
 }
 let matched=0
 const info=imageReview(r.config.board,bytes,(offset,data)=>{
  for(const [i,b] of data.entries()){
   if(report.image[offset+i]!==b)throw Error('Image differs at flash offset '+(offset+i))
   matched++
  }
 })
 if(matched!==report.image.length||info.first!==0)throw Error('HEX coverage differs from ELF')
 return matched
}
function ebFiles(p,raw){
 const r=ebRecipe(p,raw),v=r.config
 const tool=mtTool(p.board),command=tool+'-gcc '+mtArguments(r).join(' ')
 const files={'build.c':r.source,'Configuration.json':JSON.stringify({key:r.key,config:v,profile:r.profile,sequence:r.v},null,2),
 'Channels.csv':csvTable([['Logical','Bank','Bit','Active'],...['I','Q'].flatMap((tag,i)=>(i?v.pinsOut:v.pinsIn).map((bit,n)=>[tag+n,i?'Output':'Input',bit,(i?v.outputs:v.inputs)&1<<n?'Low':'High']))]),
 'Instructions.txt':['Omega AVR memory-only build · '+r.key,'Use AVR-GCC with avr-libc in this directory.',command,
 'avr-size build.elf','avr-objcopy -O ihex -R .eeprom build.elf comparison.hex',
 'Import build.elf into Firmware build. Compare the HEX against the loaded ELF. Do not flash either file.',
 'The adapter reads a simulated sample from RAM on omega_pending. Guard and stop are separate active-high sample fields. No GPIO, interrupts, autonomous watchdog, clock setup or physical outputs.',
 'Reserves are assumptions. Stack and heap use are not measured. The identifier detects stale settings only. It does not authenticate files.'].join('\n')}
 if(r.target){
  files['analysis.ld']=mtLinkScript
  files['Peripherals.json']=JSON.stringify({timing:r.timing,memory:r.target},null,2)
  files['Telemetry.csv']=mtPackets(r)
  files['Instructions.txt']=[p.board+' · '+r.mcu+' · '+r.key,'Use the '+tool+' toolchain in this directory.',command,
   tool+'-size build.elf',tool+'-objcopy -O binary -j .text build.elf compare.bin',
   'Load build.elf in Firmware build and compare compare.bin. Never flash these files. No boot code, startup, real timer, UART, GPIO or safety circuitry.',
   'Memory windows in Peripherals.json are analysis budgets. The scan model assumes nominal clocks. UART packets use 8N1 with no framing overhead beyond start and stop bits.',
   'Telemetry.csv contains simulated six-byte payloads. Faults are injected at the first stage. No physical signals are sampled. The build identifier only checks for stale settings.'].join('\n')
 }
 let inspected
 if(raw.elf){
  const bytes=Uint8Array.from(atob(raw.elf),c=>c.charCodeAt(0))
  inspected=ebInspect(r,bytes)
  const {image,...report}=inspected
  files['build.elf']=bytes
  files['Memory.json']=JSON.stringify(report,null,2)
 }
 if(v.studio)Object.assign(files,genFiles(p,r,inspected))
 return files
}
function ebView(){
 const tool=mtTool(job.board)+'-gcc',target=mtChips[job.board]
 return `<div class="spread"><h2>Firmware build</h2><div class="row">
 <button onclick="tab=34;editor()">Edit sequence</button><button id="ebZip">Build ZIP</button>
 <button id="ebSave">Apply build</button><button id="ebCompile" class="primary">Compile with ${tool}</button></div></div>
 <p>Build an offline ${target?target.cpu:'AVR'} analysis program. Select a trusted local ${tool}.exe when prompted. No boot, GPIO or device flashing.</p>
 <div class="scGrid"><div><div class="panel"><div class="spread"><h3 id="ebPart"></h3><button id="ebReset">Reset build profile</button></div>
 <p id="ebTarget"></p><div class="scFields"><label>${target?'Code':'Boot'} reserve · B<input id="ebBoot" type="number"></label>
 <label>Stack reserve · B<input id="ebStack" type="number"></label><label>Optimization<select id="ebOpt"><option value="s">Size · -Os</option><option value="2">Speed · -O2</option></select></label></div>
 <div id="ebMessage" role="alert"></div></div>
 ${target?`<div class="panel"><h3>${target.timer} · Timer and serial model</h3>
 <p>${target.clock/1e6} MHz nominal timer clock · 8N1 · 6 bytes per packet</p>
 <div class="scFields"><label>Timer divisor<input id="ebDiv" type="number" ${target===mtPico?'readonly':''}></label>
 <label>Baud<select id="ebBaud">${[9600,19200,38400,57600,115200,230400].map(b=>'<option>'+b+'</option>').join('')}</select></label>
 <label>Scans / frame<input id="ebEvery" type="number"></label></div>
 <div id="ebRate" role="status"></div>
 <p>Timing uses the applied scan interval. Counters and UART are modeled in memory only.</p></div>`:''}
 <div class="panel"><h3>Hardware abstraction</h3><p>Map virtual signals to two independent 8-bit memory banks. Reassigning a bit swaps the two channels. Guard and stop use separate active-high fields.</p>
 <div id="ebBanks"></div></div></div>
 <div><div class="panel"><h3>Linked memory</h3><div id="ebReport"></div>
 <p>Bars include reserves. Memory windows are planning budgets. Static RAM excludes stack and heap. ${job.board==='ESP32'?'The ESP32 model assumes 1 MiB code and 128 KiB data windows. Check the actual partition and SDK layout.':''}</p></div>
 <div class="panel"><h3>File verification</h3><label>Load a linked build.elf<input type="file" id="ebFile" accept=".elf"></label>
 <label>Compare ${target?'raw .text binary':'Intel HEX'} to this ELF<input type="file" id="ebHex" accept="${target?'.bin':'.hex'}"></label>
 <p id="ebMatch" role="status"></p><p>The build ID flags changed settings. It cannot prove file authenticity. Compare only trusted artifacts.</p></div>
 <div class="panel"><details><summary>Compiler input · build.c</summary><pre id="ebSource"></pre></details></div></div></div>`
}
function startEmbedded(){
 const p=job,el=k=>$('#eb'+k),bridge=window.chrome?.webview
 let draft=ebClean(p.embedded||ebDefault(p)),recipe,report,revision=0,busy=false
 function message(s,bad=false){el('Message').textContent=s;el('Message').className=bad?'bad':''}
 function meter(name,used,total,reserve,free){
  return '<div class="ebMeter"><div class="spread"><b>'+name+'</b><span>'+used+' / '+total+' B</span></div><progress max="'+total+'" value="'+Math.min(total,used+reserve)+'"></progress><span class="'+(free<0?'bad':'')+'">'+reserve+' B reserved · '+free+' B remaining</span></div>'
 }
 function render(reset=false){
  revision++
  if(reset)delete draft.elf
  recipe=report=null
  if(el('Rate'))el('Rate').textContent=''
  el('Compile').disabled=el('File').disabled=el('Hex').disabled=el('Zip').disabled=el('Save').disabled=true
  el('Source').textContent=el('Match').textContent=''
  el('Target').textContent=p.board
  el('Report').textContent='Compile or import the ELF for measured sizes.'
  try{
   recipe=ebRecipe(p,draft)
   el('Target').textContent=p.board+' · '+recipe.v.steps.length+' stages · '+recipe.v.period+' ms scan · ID '+recipe.key
   el('Source').textContent=recipe.source
   if(recipe.timing){
    const a=recipe.timing
    el('Rate').innerHTML='<strong>'+a.registers+' · '+a.scanMs+' ms</strong><div class="ebMeter"><progress max="100" value="'+a.utilization+'"></progress><span>'+fmt(a.utilization)+'% UART usage · '+fmt(a.frameMs)+' ms every '+a.interval+' ms</span></div>'
    const packets=scTrace(recipe.v).filter((_,i)=>(i+1)%a.every===0)
    const details=document.createElement('details')
    details.innerHTML='<summary>Normal cycle · '+packets.length+' status packets</summary>'
    const sample=document.createElement('pre')
    sample.textContent=packets.length?packets.slice(0,8).map(f=>f.time+' ms · '+scStates[f.state]+' · '+(f.state===2?'End':recipe.v.steps[f.pc].name)).join('\n'):'The program ends before its first report. Reduce scans per frame.'
    details.append(sample)
    el('Rate').append(details)
    el('Target').textContent+=' · Code 0x'+recipe.target.rom.toString(16)+' · RAM 0x'+recipe.target.sram.toString(16)
   }
   el('File').disabled=false
   el('Compile').disabled=!bridge||busy
   message(bridge?'Select Compile or load a matching ELF.':'Use Build ZIP for command-line compilation. The Windows app also supports a local compiler.')
   if(draft.elf){
    report=ebInspect(recipe,Uint8Array.from(atob(draft.elf),c=>c.charCodeAt(0)))
    el('Report').innerHTML='<strong class="'+(report.fit?'':'bad')+'">'+(report.fit?'Within reserved budgets':'Memory budget exceeded')+'</strong>'+
     meter(recipe.target?'Code window':'Flash',report.flash,recipe.flash,draft.boot,report.spare)+meter('Static RAM',report.ram,recipe.ram,draft.stack,report.free)+
     '<p>'+report.initialized+' B initialized data · Image CRC32 '+report.crc+'</p>'
    el('Hex').disabled=false
    message('ELF matches the current target and build ID. Apply to retain this file.')
   }
   el('Zip').disabled=el('Save').disabled=false
  }catch(e){
   message(e.message,true)
   if(recipe){delete draft.elf;el('Zip').disabled=el('Save').disabled=false}
  }
 }
 function banks(){
  el('Banks').innerHTML=['Input','Output'].map((label,b)=>{
   const prefix=b?'Q':'I',pins=b?draft.pinsOut:draft.pinsIn,mask=b?draft.outputs:draft.inputs
   return '<div><b>'+label+' bank</b>'+pins.map((bit,i)=>{
    const tag=prefix+i
    return '<div><span>'+tag+'</span><select aria-label="'+tag+' bit">'+pins.map((_,j)=>'<option value="'+j+'" '+(j===bit?'selected':'')+'>Bit '+j+'</option>').join('')+'</select><select aria-label="'+tag+' polarity"><option>High</option><option '+(mask&1<<i?'selected':'')+'>Low</option></select></div>'
   }).join('')+'</div>'
  }).join('')
  el('Banks').querySelectorAll('select').forEach((x,j)=>x.onchange=()=>{
   const i=(j>>1)%8,b=j>=16,pins=b?draft.pinsOut:draft.pinsIn
   if(j%2)draft[b?'outputs':'inputs']^=1<<i
   else{pins[pins.indexOf(+x.value)]=pins[i];pins[i]=+x.value}
   banks();render(true)
  })
 }
 function init(){
  el('Part').textContent=chipProfiles[p.board][0]+' · '+mtTool(p.board)+'-gcc'
  if(mtChips[p.board]){
   for(const [id,key] of [['Div','timerDiv'],['Baud','baud'],['Every','every']]){
    el(id).value=draft[key]??''
    el(id).oninput=e=>{draft[key]=+e.target.value;render(true)}
   }
  }
  el('Boot').value=draft.boot;el('Stack').value=draft.stack;el('Opt').value=draft.opt
  banks();render()
 }
 el('Reset').onclick=()=>{draft=ebDefault(p);init()}
 for(const k of ['Boot','Stack','Opt'])el(k).oninput=e=>{
  draft[k.toLowerCase()]=k==='Opt'?e.target.value:e.target.valueAsNumber
  render(true)
 }
 el('Save').onclick=()=>safe(()=>{
  job=validate({...job,embedded:ebClean(draft)})
  markDirty();toast('Build applied. Save the project.')
 })
 el('Zip').onclick=()=>safe(()=>download('Omega-'+recipe.mcu+'.zip',engineeringZip(ebFiles(p,draft)),'application/zip'))
 for(const k of ['File','Hex'])el(k).onchange=async e=>{
  const file=e.target.files[0],token=++revision
  e.target.value='';el('Match').textContent=''
  if(!file)return
  try{
   if(file.size>(k==='File'?65536:5000000))throw Error('File too large')
   const bytes=new Uint8Array(await file.arrayBuffer())
   if(token!==revision)return
   if(k==='Hex')el('Match').textContent=ebCompare(recipe,report,bytes)+' bytes match at every program address.'
   else{
    ebInspect(recipe,bytes)
    draft.elf=btoa(Array.from(bytes,n=>String.fromCharCode(n)).join(''))
    render()
   }
  }catch(err){
   if(token!==revision)return
   if(k==='File')render(true)
   el('Match').textContent='Rejected · '+err.message
  }
 }
 el('Compile').onclick=()=>{
  const id=crypto.randomUUID(),node=el('Compile'),token=++revision
  busy=node.disabled=true
  delete draft.elf
  report=null
  el('Hex').disabled=el('Save').disabled=el('Zip').disabled=true
  el('Match').textContent=''
  el('Report').textContent='Build in progress…'
  message('Waiting for '+mtTool(p.board)+'-gcc…')
  function receive(e){
   if(e.data?.avrBuild!==id)return
   bridge.removeEventListener('message',receive)
   if(!node.isConnected)return
   busy=false
   if(revision!==token){render();message('Build discarded because the draft changed. Compile again.',true);return}
   if(e.data.error){render();message(e.data.error,true);return}
   draft.elf=e.data.elf;render()
  }
  bridge.addEventListener('message',receive)
  bridge.postMessage('avrbuild:'+JSON.stringify({id,mcu:recipe.mcu,opt:draft.opt,source:recipe.source}))
 }
 init()
}
