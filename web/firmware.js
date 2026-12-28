// Diagnostic scripts model discrete events. Generated projects never access GPIO.
const fwActions=['Request pulse','Trip limit','Clear limit','Press stop','Release stop','Reset latch','Wait']
function fwBlock(op,axis=0){
 return {op,value:op===6?250:op<3?axis:0}
}
function fwExample(p){
 return {targets:[p.board],blocks:[0,1,0,2,6,5,0].map(op=>fwBlock(op)),history:[]}
}
function fwClean(raw){
 function program(v){
  if(!v||!Array.isArray(v.targets)||!v.targets.length||v.targets.length>9||
   new Set(v.targets).size!==v.targets.length||v.targets.some(k=>typeof k!=='string'||!Object.hasOwn(platforms,k)))throw Error('Choose distinct controller profiles')
  if(!Array.isArray(v.blocks)||!v.blocks.length||v.blocks.length>64)throw Error('Use 1–64 blocks')
  const blocks=v.blocks.map(b=>{
   if(!b||!Number.isInteger(b.op)||b.op<0||b.op>=fwActions.length||!Number.isInteger(b.value)||
    (b.op===6?b.value<1||b.value>60000:b.value<0||b.value>(b.op<3?4:0)))throw Error('Invalid block. Wait uses 1–60000 whole milliseconds.')
   return {op:b.op,value:b.value}
  })
  return {targets:v.targets.slice(),blocks}
 }
 const current=program(raw)
 if(!Array.isArray(raw.history)||raw.history.length>12)throw Error('Keep up to 12 versions')
 const names=new Set()
 const history=raw.history.map(v=>{
  if(typeof v?.name!=='string'||!v.name.trim()||v.name.length>40||names.has(v.name.trim()))throw Error('Choose a unique version name of 1–40 characters')
  names.add(v.name.trim())
  return {name:v.name.trim(),...program(v)}
 })
 return {...current,history}
}
function fwProfile(p,board){
 const same=board===p.board
 const q=same?p:{...p,board,ioMap:[],ports:[],carrier:undefined,controller:'Unspecified'}
 const d=checkedDesign(q)
 if(fixedAxisPins(q)&&d.keys.some(k=>grblMap[k]!==d.map[k]))throw Error('Restore the fixed GRBL pins in Controller wizard')
 if(same&&p.expansion){
  const audit=auditRack(p,p.expansion)
  if(audit.issues.length)throw Error(audit.issues.join(' · '))
 }
 return {board,part:chipProfiles[board][0],volts:d.volts,pins:d.map,source:same?'Project harness':'Example pins',axes:p.axes,contact:p.limitType}
}
function fwRun(axes,blocks){
 let mask=0,stop=false,latched=false,ms=0
 return blocks.map(({op,value},i)=>{
  if(op<3&&value>=axes)throw Error('Block '+(i+1)+' needs axis '+'XYZAB'[value]+'. Change the axis or block.')
  let pulse=0
  if(op===1)mask|=1<<value
  if(op===2)mask&=~(1<<value)
  if(op===3)stop=true
  if(op===4)stop=false
  if(op===5&&!mask&&!stop)latched=false
  if(op===6)ms+=value
  if(stop||mask)latched=true
  if(op===0&&!latched)pulse=1<<value
  const result=stop?'STOP':mask?'LIMIT':latched?'LATCHED':pulse?'PULSE':'READY'
  return {block:i+1,ms,mask,stop,latched,pulse,result}
 })
}
function fwCpp(profile,blocks){
 return `// Omega diagnostic emulator. Host C++11 only. No hardware I/O.
// ${profile.board} | ${profile.part} | ${profile.volts} V | ${profile.contact}
${Object.entries(profile.pins).map(([key,pin])=>'// '+key+' = '+pin).join('\n')}
#include <cstdio>
struct Block { unsigned op, value; };
const char *stepPins[] = { ${[...'XYZAB'.slice(0,profile.axes)].map(a=>JSON.stringify(profile.pins[a+'_STEP'])).join(', ')} };
const char *limitPins[] = { ${[...'XYZAB'.slice(0,profile.axes)].map(a=>JSON.stringify(profile.pins[a+'_LIMIT'])).join(', ')} };
const bool activeHigh = ${profile.contact===switchTypes[0]};
const Block program[] = {
${blocks.map(b=>'  {'+b.op+', '+b.value+'}, // '+fwActions[b.op]).join('\n')}
};
int main() {
  unsigned mask = 0, index = 0;
  unsigned long ms = 0;
  bool stop = false, latched = false;
  for (Block b : program) {
    unsigned pulse = 0;
    switch (b.op) {
      case 1: mask |= 1u << b.value; break;
      case 2: mask &= ~(1u << b.value); break;
      case 3: stop = true; break;
      case 4: stop = false; break;
      case 5: if (!mask && !stop) latched = false; break;
      case 6: ms += b.value; break;
    }
    if (mask || stop) latched = true;
    if (b.op == 0 && !latched) pulse = 1u << b.value;
    const char *pin = b.op == 0 ? stepPins[b.value] : b.op <= 2 ? limitPins[b.value] : "-";
    const char *signal = b.op == 0 ? (pulse ? "PULSE" : "BLOCKED") :
      b.op <= 2 ? ((b.op == 1) == activeHigh ? "HIGH" : "LOW") : "-";
    std::printf("%u,%lu,%u,%d,%d,%u,%s,%s\\n", ++index, ms, mask, stop, latched, pulse, pin, signal);
  }
}
`
}
function fwSignal(profile,b,t){
 const axis='XYZAB'[b.value]
 if(b.op===0)return [profile.pins[axis+'_STEP'],t.pulse?'PULSE':'BLOCKED']
 if(b.op<3)return [profile.pins[axis+'_LIMIT'],(b.op===1)===(profile.contact===switchTypes[0])?'HIGH':'LOW']
 return ['-','-']
}
function fwCsv(trace,profile,blocks){
 return trace.map((t,i)=>[t.block,t.ms,t.mask,+t.stop,+t.latched,t.pulse,...fwSignal(profile,blocks[i],t)].join(',')).join('\n')+'\n'
}
function fwFiles(p,raw){
 const script=fwClean(raw),trace=fwRun(p.axes,script.blocks)
 const files={'Script.json':JSON.stringify({format:'Omega simulation 1',axes:p.axes,script},null,2),
 'Readme.txt':'Offline diagnostic simulation. Each folder contains a C++11 console project and a logical map. No GPIO or device firmware. Only the selected machine board uses project pins. Other maps are illustrative.\nCompile main.cpp on a computer. Compare stdout with Expected.csv. Columns are block, elapsed ms, limit mask, stop, latch, pulse mask, mapped pin and virtual signal. X Y Z A B use bits 0 through 4. Only waits advance time.\nScript.json stores blocks and target choices including named versions. Hardware settings remain in the machine project.'}
 for(const [i,board] of script.targets.entries()){
  const profile=fwProfile(p,board),path='Target-'+(i+1)+'/'
  files[path+'Profile.json']=JSON.stringify(profile,null,2)
  files[path+'main.cpp']=fwCpp(profile,script.blocks)
  files[path+'Expected.csv']=fwCsv(trace,profile,script.blocks)
 }
 return files
}
function fwRestore(p,raw){
 if(raw?.format!=='Omega simulation 1'||raw.axes!==p.axes)throw Error('Choose an Omega script for the current axis count')
 const script=fwClean(raw.script)
 fwRun(p.axes,script.blocks)
 return script
}
function fwImage(board,bytes,reserved){
 const image=imageReview(board,bytes),format=imageTargets[board][0]
 if(!Number.isInteger(reserved)||reserved<0||reserved>=image.capacity||format==='UF2'&&reserved!==0)throw Error('Check the reserved boot area in bytes')
 const warnings=image.warnings.filter(w=>!w.startsWith('Overlaps the assumed'))
 const overlap=image.last>=image.capacity-reserved
 if(overlap)warnings.push('Image enters the reserved boot area. Stop and verify the memory layout.')
 return {...image,board,reserved,overlap,warnings}
}
function fwBackup(p,bytes,reserved){
 const report=fwImage(p.board,bytes,reserved)
 return {['Original.'+report.format.toLowerCase()]:bytes,
  'Inspection.json':JSON.stringify({...report,revision:p.revision,firmware:p.firmware},null,2),
  'Recovery.txt':'Original user-supplied bytes. This archive does not read device memory. Preserve the original and compare against an independent read-back. Verify board revision, flash layout, bootloader, power and programmer documentation. Stop on mismatch. No automatic device restore.'}
}
function fwView(){
 return `<div class="spread"><h2>Firmware studio</h2><div class="row"><button onclick="tab=34;editor()">Open sequence editor</button><button id="fwImport">Import script</button><input type="file" hidden id="fwFile" accept=".json"><button id="fwZip">Simulation ZIP</button><button class="primary" id="fwApply">Apply script</button></div></div>
 <div class="fwGrid"><div class="panel"><div class="spread"><h3>Diagnostic blocks</h3><button id="fwAdd">+ Block</button></div>
 <div id="fwBlocks"></div><p>Drag the number to reorder blocks. Only Wait advances simulated time. Apply and save before leaving.</p>
 <h3>Script versions</h3><div class="row"><input id="fwName" placeholder="Version name" maxlength="40" aria-label="Version name"><button id="fwKeep">Capture</button></div>
 <div class="row"><select id="fwHistory" aria-label="Captured scripts"></select><button id="fwRestore">Restore</button><button id="fwRemove">Delete</button></div>
 <p>Versions preserve blocks and target choices. Pin assignments follow the current project.</p></div>
 <div><div class="panel"><div class="spread"><h3>Virtual controller</h3><div class="row"><button id="fwReset">Rewind</button><button id="fwStep">Step</button><button id="fwRun" class="primary">Run all</button></div></div>
 <label>Preview pins<select id="fwPreview" aria-label="Preview pins"></select></label><div id="fwState" role="status"></div><div id="fwTrace"></div>
 <p>A limit or stop latches the fault. Clear all inputs and reset the latch to allow a virtual pulse.</p></div>
 <div class="panel"><h3>C++ simulation projects</h3><div id="fwTargets"></div><p id="fwReview"></p>
 <p>Only ${esc(job.board)} uses this project’s pins. Other profiles use example assignments. Desktop simulation only. No physical outputs.</p></div></div></div>
 <div class="panel"><h3>Firmware backup · ${esc(job.board)}</h3><div id="fwImages"></div></div>`
}
function startFirmware(){
 const el=k=>$('#fw'+k),p=job
 let script=fwClean(p.fwScript||fwExample(p)),trace=[],cursor=0,profile=null
 const boards=Object.keys(platforms)
 const options=(arr,idx)=>arr.map((s,i)=>'<option '+(i===idx?'selected':'')+'>'+esc(s)+'</option>').join('')
 function state(){
  const f=trace[cursor-1]
  const names=mask=>[...'XYZAB'].filter((a,i)=>mask&(1<<i)).join(' + ')||'—'
  el('State').textContent=f?f.result+'   /   '+f.ms+' ms   /   Limits '+names(f.mask)+'   /   Pulse '+names(f.pulse):'IDLE   /   '+trace.length+' blocks'
  el('State').className=f?.latched?'blocked':''
  el('Trace').innerHTML='<table><thead><tr><th>#</th><th>ms</th><th>Action</th><th>State</th><th>Pin</th></tr></thead><tbody>'+
   trace.slice(0,cursor).map((t,i)=>'<tr><td>'+t.block+'</td><td>'+t.ms+'</td><td>'+fwActions[script.blocks[i].op]+(script.blocks[i].op<3?' · '+'XYZAB'[script.blocks[i].value]:'')+'</td><td>'+t.result+'</td><td>'+(profile?fwSignal(profile,script.blocks[i],t).join(' '):'—')+'</td></tr>').join('')+'</tbody></table>'
  el('Trace').scrollTop=el('Trace').scrollHeight
  Array.from(el('Blocks').children).forEach((r,i)=>r.classList.toggle('current',i===cursor-1))
  el('Step').disabled=el('Run').disabled=cursor>=trace.length
 }
 function check(){
  cursor=0;trace=[];profile=null
  const last=el('Preview').value
  el('Preview').innerHTML=options(script.targets,Math.max(0,script.targets.indexOf(last)))
  const issues=[]
  try{const s=fwClean(script);trace=fwRun(p.axes,s.blocks)}catch(e){issues.push(e.message)}
  for(const b of script.targets)try{const selected=fwProfile(p,b);if(b===el('Preview').value)profile=selected}catch(e){issues.push(b+' · '+e.message)}
  el('Review').textContent=issues.join(' · ')||script.targets.length+' profiles · no mapped pin conflicts detected'
  el('Review').className=issues.length?'hwWarn':''
  el('Apply').disabled=el('Zip').disabled=el('Keep').disabled=!!issues.length
  state()
 }
 function move(i,j){
  if(i<0||j<0||i>=script.blocks.length||j>=script.blocks.length)return
  script.blocks.splice(j,0,script.blocks.splice(i,1)[0]);render()
 }
 function render(){
  const {blocks,history}=script
  el('Add').disabled=blocks.length>=64
  el('Blocks').innerHTML=blocks.map(({op,value},i)=>`<div class="fwLine"><b draggable="true">${i+1}</b>
  <select aria-label="Action ${i+1}">${options(fwActions,op)}</select>
  ${op<3?'<select aria-label="Axis '+(i+1)+'">'+options([...'XYZAB'.slice(0,Math.max(p.axes,value+1))],value)+'</select>':op===6?'<input type="number" min="1" max="60000" aria-label="Wait ms" title="Wait ms" value="'+value+'">':'<span></span>'}
  <button title="Move up" ${i?'':'disabled'}>↑</button><button title="Move down" ${i+1<blocks.length?'':'disabled'}>↓</button><button title="Remove block" ${blocks.length===1?'disabled':''}>×</button></div>`).join('')
  let drag=-1
  Array.from(el('Blocks').children).forEach((row,i)=>{
   const [handle,action,param,up,down,del]=row.children
   action.onchange=()=>{blocks[i]=fwBlock(action.selectedIndex);render()}
   if(blocks[i].op<3)param.onchange=()=>{blocks[i].value=param.selectedIndex;check()}
   if(blocks[i].op===6)param.oninput=()=>{blocks[i].value=param.valueAsNumber;check()}
   up.onclick=()=>move(i,i-1);down.onclick=()=>move(i,i+1)
   del.onclick=()=>{blocks.splice(i,1);render()}
   handle.ondragstart=e=>{drag=i;e.dataTransfer.setData('text/plain',String(i+1))}
   handle.ondragend=()=>{drag=-1}
   row.ondragover=e=>e.preventDefault()
   row.ondrop=e=>{e.preventDefault();if(drag>=0)move(drag,i)}
  })
  el('Targets').innerHTML=boards.map(b=>'<label class="row"><input type="checkbox" '+(script.targets.includes(b)?'checked':'')+'>'+esc(b)+'</label>').join('')
  el('Targets').querySelectorAll('input').forEach((c,i)=>c.onchange=()=>{
   script.targets=boards.filter((_,n)=>el('Targets').children[n].firstChild.checked);check()
  })
  el('History').innerHTML=options(history.length?history.map(h=>h.name):['No versions yet'],history.length-1)
  el('Restore').disabled=el('Remove').disabled=!history.length
  check()
 }
 el('Add').onclick=()=>{script.blocks.push(fwBlock(0));render();el('Blocks').scrollTop=el('Blocks').scrollHeight}
 el('Preview').onchange=check
 el('Reset').onclick=()=>{cursor=0;state()}
 el('Step').onclick=()=>{cursor++;state()}
 el('Run').onclick=()=>{cursor=trace.length;state()}
 el('Keep').onclick=()=>safe(()=>{
  const {blocks,targets,history}=script
  script=fwClean({...script,history:[...history,{name:el('Name').value,blocks,targets}]})
  el('Name').value='';render()
 })
 el('Restore').onclick=()=>{
  const v=script.history[el('History').selectedIndex]
  if(confirm('Replace the working blocks and target choices with this version?')){
   script=fwClean({...v,history:script.history});render()
  }
 }
 el('Remove').onclick=()=>{if(confirm('Delete selected script version?')){script.history.splice(el('History').selectedIndex,1);render()}}
 el('Apply').onclick=()=>safe(()=>{job=validate({...p,fwScript:script});markDirty();editor();toast('Script applied. Save the project.')})
 el('Zip').onclick=()=>safe(()=>download('Omega-simulations.zip',engineeringZip(fwFiles(p,script)),'application/zip'))
 el('Import').onclick=()=>el('File').click()
 el('File').onchange=async e=>{
  const f=e.target.files[0];e.target.value=''
  if(!f)return
  try{
   if(f.size>100000)throw Error('Select Script.json under 100 KB')
   const next=fwRestore(p,JSON.parse(await f.text()))
   if(e.target.isConnected&&confirm('Replace the script and its version history? Hardware settings stay unchanged.')){script=next;render()}
  }catch(err){toast(err.message)}
 }
 render();fwImagePanel(p,el('Images'))
}
function fwImagePanel(p,box){
 const spec=imageTargets[p.board]
 if(!spec){box.textContent='No image layout for this board. Keep the original file and use the vendor recovery tools.';return}
 const [format,capacity,reserved]=spec
 box.innerHTML=`<div class="fields"><label>Original ${format}<input type="file" accept=".${format.toLowerCase()}"></label>
 <label>Reserved boot area · bytes<input type="number" min="0" value="${reserved}" ${format==='UF2'?'disabled':''}></label>
 <label>Read-back · optional<input type="file" accept=".${format.toLowerCase()}"></label></div>
 <p>Assumed capacity ${capacity} bytes. Verify the exact variant and boot settings independently. A layout check cannot identify installed firmware or guarantee compatibility.</p>
 <p role="status"></p><button disabled>Archive original ZIP</button> <small>Supplied files only. No device read or write.</small>`
 const [input,area,copy]=box.querySelectorAll('input'),out=box.querySelector('[role=status]'),button=box.querySelector('button')
 let generation=0
 async function review(){
  const id=++generation,file=input.files[0],other=copy.files[0]
  button.disabled=true;out.textContent=''
  if(!file)return
  try{
   if(file.size>5e6||other?.size>5e6)throw Error('Use images up to 5 MB each')
   const bytes=new Uint8Array(await file.arrayBuffer())
   const read=other?new Uint8Array(await other.arrayBuffer()):null
   if(generation!==id)return
   const r=fwImage(p.board,bytes,area.valueAsNumber)
   out.textContent=[r.size+' payload bytes',r.overlap?'Boot region conflict':'Within assumed application region',...r.warnings].join(' · ')
   button.onclick=()=>safe(()=>download('Omega-backup.zip',engineeringZip(fwBackup(p,bytes,r.reserved)),'application/zip'))
   button.disabled=false
   if(read){
    const diff=compareImages(p.board,bytes,read)
    out.textContent+=diff.match?' · Identical payload':' · Stop · missing '+diff.missing+' · changed '+diff.different+' · extra '+diff.extra
   }
  }catch(e){if(generation===id)out.textContent+=' '+e.message}
 }
 input.onchange=copy.onchange=area.oninput=review
}
