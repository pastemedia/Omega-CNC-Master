// Projects share the existing PLC networks. Generated modules never bind physical pins.
const ipbTargets=[
 ['Uno R3','avr-gcc','-mmcu=atmega328p','__AVR_ATmega328P__'],
 ['Mega 2560','avr-gcc','-mmcu=atmega2560','__AVR_ATmega2560__'],
 ['STM32F103','arm-none-eabi-gcc','-mcpu=cortex-m3 -mthumb','__ARM_ARCH_7M__'],
 ['ESP32 Xtensa','xtensa-esp32-elf-gcc','','__XTENSA__']
]
function ipbTarget(n){
 if(!Number.isInteger(n)||!ipbTargets[n])throw Error('Select a supported PLC module target.')
 return n
}
function ipbSource(p,target){
 checkPLC(p)
 const [name,,,macro]=ipbTargets[ipbTarget(target)]
 const bit=k=>'s->bits['+plcTags.indexOf(k)+']'
 const body=[]
 for(const r of p.rungs){
  const k=r.out,x=bit(k),i=+k[1],preset=r.preset
  const expr=r.branches.map(row=>'('+row.map(t=>t.startsWith('!')?'!'+bit(t.slice(1)):bit(t)).join(' && ')+')').join(' || ')
  body.push('  /* '+k+' */','  on = '+expr+';')
  if(k[0]==='T'){
   const v='s->timer['+i+']'
   body.push('  if (!on) '+v+' = 0; else if ('+v+' < '+preset+'u) '+v+' += 100u;','  '+x+' = '+v+' >= '+preset+'u;')
  }else if(k[0]==='C'){
   const v='s->count['+i+']',edge='s->edge['+i+']'
   body.push('  if ('+(r.reset?bit(r.reset):'0')+') '+v+' = 0;',
    '  else if (on && !'+edge+' && '+v+' < '+preset+'u) ++'+v+';',
    '  '+edge+' = on;','  '+x+' = '+v+' >= '+preset+'u;')
  }else body.push('  '+x+' = on'+(k[0]==='A'?' || ('+x+' && !ack)':'')+';')
 }
 return [
  '/* Omega virtual PLC for '+name+'. Zero initialize state. One call per 100 ms. No hardware I/O. */',
  '#include <stdint.h>','#if !defined(OMEGA_HOST) && !defined('+macro+')','#error Wrong processor family','#endif',
  'typedef struct { uint8_t bits[32], edge[4]; uint16_t timer[4], count[4]; } OmegaPLC;',
  'void omega_scan(OmegaPLC *s, uint8_t inputs, uint8_t ack) {',
  '  uint8_t on = 0;','  (void)ack;',
  '  for (unsigned i=0; i<8; ++i) s->bits[i] = (inputs >> i) & 1u;',
  ...body,'  (void)on;',
  '  if (s->bits[28] || s->bits[29] || s->bits[30] || s->bits[31])',
  '    for (unsigned i=8; i<16; ++i) s->bits[i] = 0;', '}', ''
 ].join('\n')
}
function ipbMask(tags,bits){
 return tags.reduce((n,k,i)=>n+(bits[k]?2**i:0),0)
}
function ipbReplay(runs){
 const rows=[]
 for(const [i,run] of runs.entries())for(const f of run.frames){
  const values=['T','C'].flatMap(t=>tagRange(t,4).map(k=>f.values[k]||0))
  rows.push('  {'+[i,f.scan,ipbMask(plcInputs,f.bits),ipbMask(plcTags,f.bits)+'UL','{'+values.join(',')+'}'].join(',')+'},')
 }
 return `/* Host replay checks every tag and accumulator against the saved simulator run. */
#define OMEGA_HOST 1
#include "controller.c"
#include <stdio.h>
static const struct { unsigned test, scan, inputs; uint32_t bits; unsigned values[8]; } samples[] = {
${rows.join('\n')}
};
int main(void) {
  OmegaPLC s = {0};
  for (unsigned i=0; i<sizeof samples/sizeof samples[0]; ++i) {
    if (samples[i].scan == 1) s = (OmegaPLC){0};
    omega_scan(&s, samples[i].inputs, 0);
    uint32_t bits = 0;
    for (unsigned j=0; j<32; ++j) bits |= (uint32_t)s.bits[j] << j;
    int bad = bits != samples[i].bits;
    for (unsigned j=0; j<4; ++j)
      bad |= s.timer[j] != samples[i].values[j] || s.count[j] != samples[i].values[j+4];
    if (bad) {
      printf("Mismatch in case %u scan %u\\n", samples[i].test, samples[i].scan);
      return 1;
    }
  }
  puts("All PLC scans match the virtual trace.");
  return 0;
}
`
}
function ipbFiles(p,raw,target,fault=0){
 const v=autoClean({...raw,project:true}),logic=autoProgram(p,v)
 if(!autoCases[fault]||!Number.isInteger(fault))throw Error('Choose a PLC test.')
 const [name,cc,flags]=ipbTargets[ipbTarget(target)]
 const runs=autoCases.map((_,i)=>autoRun(logic,v,i))
 const files=autoFiles(logic,v,fault)
 files['controller.c']=ipbSource(logic,target)
 files['replay.c']=ipbReplay(runs)
 files['Tag indices.csv']=csvTable([['Index','Tag','User label','Station role'],...plcTags.map((k,i)=>[i,k,logic.widgets.find(w=>w.tag===k)?.label||'',autoLabels[k]||''])])
 files['Build.txt']=[name+' · Virtual PLC module · 100 ms per call',runs.filter(r=>r.pass).length+' / '+runs.length+' station checks passed.',
  'Host replay verifies agreement even for failed station checks. Inspect Fault tests.csv before relying on results.',
  'cc -std=c99 -Wall -Werror replay.c -o replay','./replay',
  'Compile module only',cc+' '+flags+' -std=c99 -Os -Wall -Werror -c controller.c -o controller.o',
  'Inputs are packed I0 through I7, least significant first. Use ack for one scan after clearing alarm conditions.',
  'Simulation only. No real-time scheduler, wiring, hardware safety functions or flash image.',...plcWarnings(logic)].join('\n')
 return files
}
function ipbEdges(frames,tag){
 return frames.flatMap((f,i)=>i&&f.bits[tag]!==frames[i-1].bits[tag]?[i]:[])
}
function ipbWave(frames,tag,edges){
 const x=i=>520*i/frames.length
 let path='M0 '+(frames[0].bits[tag]?8:36)
 for(const i of edges)path+=' H'+x(i)+' V'+(frames[i].bits[tag]?8:36)
 return `<svg viewBox="0 0 520 44" role="img" aria-label="${tag} over the full cycle, ${edges.length} transitions">
 <rect width="520" height="44" rx="5" fill="#142b42"/>
 <path d="${path} H520" stroke="#4fefd0" stroke-width="2" fill="none"/>
 <path id="ipCursor" d="M0 0V44" stroke="#ffbf6a" stroke-width="3"/></svg>`
}
function ipbView(){
 return `<section id="ipHome" class="panel">
 <div class="spread"><h2>Industrial PLC studio</h2><div class="row"><button onclick="tab=60;editor()">Controller I/O</button><button id="ipRestore">Project ladder</button><button id="ipImport">Import station</button><button id="ipApply">Apply to project</button><button class="primary" id="ipZip">Export PLC ZIP</button></div></div>
 <p>Virtual station · 100 ms per scan · no physical I/O. The export contains source and a host replay test. Verify interlocks independently.</p>
 <div class="row"><select id="ipPreset" aria-label="PLC station">${autoPresets.map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select>
 <button id="ipLoad">Load example</button><select id="ipTarget" aria-label="Controller module">${ipbTargets.map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select>
 <select id="ipFault" aria-label="PLC fault">${autoCases.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select></div>
 <details><summary>Station timing and batch size</summary><p>Times use 100 ms scans. Changing station requirements keeps the ladder presets independent.</p>
 <div class="ipSettings">${autoFields.map(([k,label,min,max])=>'<label>'+label+'<input id="ip'+k+'" type="number" min="'+min+'" max="'+max+'"></label>').join('')}</div></details>
 <div id="ipStatus" role="status"></div>
 <div id="ipGrid"><div>
 <div id="ipMachine"></div><input type="range" min="0" id="ipSeek" aria-label="PLC scan">
 <div class="row"><button id="ipPlay" class="primary">Play</button><button id="ipStep">Step</button><button id="ipReset">Reset</button><button id="ipTrip">First alarm</button><b id="ipTime"></b></div>
 <h3>Air circuit · spring return</h3><div id="ipAir"></div>
 <p id="ipBits"></p>
 <div class="row"><select aria-label="Watch tag" id="ipWatch">${plcTags.map(k=>'<option value="'+k+'">'+k+' · '+(autoLabels[k]||plcKinds[k[0]])+'</option>').join('')}</select>
 <button id="ipBack">Previous edge</button><button id="ipForward">Next edge</button></div>
 <div id="ipWave"></div><small id="ipValue"></small>
 </div><div>
 <div class="spread"><h3>Network monitor</h3><div class="row"><button id="ipMode">Function blocks</button><button id="ipEdit">Edit networks</button></div></div>
 <p>Click a contact to invert it. Teal means the test is true. Coils show the final state after alarm suppression.</p>
 <div id="ipLogic"></div>
 </div></div>
 <p id="ipWarnings"></p>
 <div class="spread"><h3>Station checks</h3><button id="ipTest">Run nine checks</button></div><div id="ipResults"></div>
 <p>Apply replaces the project ladder, HMI tiles and automation settings. Save the project to keep changes. Edit networks opens the full ladder editor after applying.</p>
 </section>`
}
function ipbCircuit(f,v){
 const b=f.bits,air=b.I7,open=b.Q1,fill=air&&open?'#20d7b0':'#91a9bc',rod=321+110*f.rod/v.stroke
 return `<svg viewBox="0 0 540 122" role="img" aria-label="Pressure ${air?'available':'lost'}, valve ${open?'energized':'venting'}, stroke ${f.rod} of ${v.stroke}">
 <rect width="540" height="122" rx="10" fill="#142b42"/>
 <g fill="#e2edf6" font-size="13">
 <text x="18" y="25">I7 · ${air?'Air available':'Pressure lost'}</text><text x="156" y="25">Q1 · ${open?'Supply':'Exhaust'}</text>
 <path d="M25 59H150" stroke="${air?'#20d7b0':'#ef967a'}" stroke-width="5"/>
 <path d="M150 38h80v42h-80z M190 38v42" stroke="#b6c8da" fill="none"/>
 <path d="M150 59h40m-8-7 8 7-8 7" fill="none" stroke="${fill}" stroke-width="3"/>
 <path d="M230 59h-20v37m-7-7 7 7 7-7" fill="none" stroke="${open?'#91a9bc':'#f4b96f'}" stroke-width="3"/>
 <path d="M230 59H300" stroke="${fill}" stroke-width="5"/>
 <rect x="300" y="39" width="151" height="40" stroke="#c0d8e7" fill="none"/>
 <rect x="301" y="40" width="${rod-301}" height="38" fill="${fill}" opacity=".4"/>
 <path d="M${rod} 40v38m0-19H${rod+90}" stroke="#dbeaf5" stroke-width="7"/>
 <text x="18" y="106">3/2 valve · single acting</text>
 <text x="287" y="25" fill="${b.I3?'#20d7b0':'#aebdce'}">I3 Home</text><text x="400" y="25" fill="${b.I4?'#20d7b0':'#aebdce'}">I4 Extended</text>
 <text x="300" y="106">Stroke ${f.rod} / ${v.stroke}</text></g></svg>`
}
function startPlcBench(){
 const el=k=>$('#ip'+k)
 let edges=[],logic,v,run,index=0,blocks=false,timer,station
 function pause(){clearInterval(timer);timer=null;el('Play').textContent='Play'}
 function networks(){
  el('Logic').innerHTML=logic.rungs.map((r,i)=>{
   const k=r.out,fn={T:'TON',C:'CTU',Q:'Coil',A:'Latch',M:'Memory'}[k[0]]
   const label=logic.widgets.find(w=>w.tag===k)?.label||autoLabels[k]||fn
   const paths=r.branches.map((row,j)=>'<div class="plcPath">'+row.map((t,l)=>{
    const neg=t.startsWith('!'),tag=neg?t.slice(1):t
    return '<button class="plcContact" data-ip="'+[i,j,l]+'" title="'+esc(autoLabels[tag]||tag)+'">'+(blocks?(neg?'NOT ':''):(neg?'─|/|─ ':'─| |─ '))+tag+'</button>'
   }).join(blocks?'<b>AND</b>':'<i></i>')+'</div>').join(blocks?'<b>OR</b>':'')
   return '<div class="plcNet"><div class="spread"><b>'+k+' · '+esc(label)+'</b>'+('TC'.includes(k[0])?'<label>'+fn+' '+(k[0]==='T'?'ms':'pieces')+' <input aria-label="Preset '+k+'" data-preset="'+i+'" type="number" min="'+(k[0]==='T'?100:1)+'" max="60000" step="'+(k[0]==='T'?100:1)+'" value="'+r.preset+'"></label>':'')+'</div><div class="plcRail '+(blocks?'blocks':'')+'"><div class="plcBranches">'+paths+'</div><i></i><span class="plcCoil" id="ipCoil'+k+'"></span></div></div>'
  }).join('')||'Load a station example or edit the project ladder.'
  for(const node of el('Logic').querySelectorAll('[data-ip]'))node.onclick=()=>{
   const [i,j,l]=node.dataset.ip.split(',').map(Number),row=logic.rungs[i].branches[j]
   row[l]=row[l].startsWith('!')?row[l].slice(1):'!'+row[l]
   networks();refresh()
  }
  for(const node of el('Logic').querySelectorAll('[data-preset]'))node.oninput=()=>{
   logic.rungs[+node.dataset.preset].preset=node.valueAsNumber
   refresh()
  }
 }
 function wave(){
  const tag=el('Watch').value
  edges=ipbEdges(run.frames,tag)
  el('Wave').innerHTML=ipbWave(run.frames,tag,edges)
 }
 function show(n){
  index=Math.min(n,run.frames.length-1)
  const f=run.frames[index]
  const tag=el('Watch').value
  el('Cursor').setAttribute('transform','translate('+520*(index+.5)/run.frames.length+' 0)')
  el('Back').disabled=!edges.length||edges[0]>=index
  el('Forward').disabled=!edges.length||edges.at(-1)<=index
  el('Value').textContent=tag+' · '+(f.bits[tag]?'High':'Low')+' · '+edges.length+' transitions · amber line marks the current scan'
  el('Machine').innerHTML=autoDiagram(v,f)
  el('Air').innerHTML=ipbCircuit(f,v)
  el('Seek').value=index
  el('Time').textContent=f.scan+' / '+run.frames.length+' · '+f.ms+' ms'
  el('Bits').textContent='Active tags · '+plcTags.filter(k=>f.bits[k]).join('  ')
  for(const node of el('Logic').querySelectorAll('[data-ip]')){
   const [i,j,l]=node.dataset.ip.split(',').map(Number)
   node.classList.toggle('ipOn',f.power[logic.rungs[i].out][j][l])
  }
  for(const {out:k,reset} of logic.rungs){
   const node=el('Coil'+k)
   node.classList.toggle('ipOn',f.bits[k])
   node.textContent=(blocks?'':'( ')+k+(blocks?'':' )')+(k in f.values?' · '+f.values[k]:'')+(reset?' R '+reset:'')
  }
  if(index===run.frames.length-1)pause()
 }
 function refresh(){
  pause();run=null
  el('Results').textContent=''
  el('Warnings').textContent=plcWarnings(logic).join(' · ')
  try{
   v=autoClean({index:station,project:true,...Object.fromEntries(autoFields.map(([k])=>[k,el(k).valueAsNumber]))})
   checkPLC(logic)
   run=autoRun(logic,v,+el('Fault').value,true)
   el('Seek').max=run.frames.length-1
   el('Status').textContent=[autoPresets[station][0],run.pass?'Expected outcome':'Review',run.result,run.frames.length+' scans'].join(' · ')
   wave();show(0)
  }catch(e){
   run=null;el('Status').textContent=e.message
   for(const k of ['Air','Machine','Time','Bits','Wave','Value'])el(k).textContent=''
   for(const item of el('Logic').querySelectorAll('.ipOn'))item.classList.remove('ipOn')
   for(const item of el('Logic').querySelectorAll('.plcCoil'))item.textContent='—'
  }
  el('Status').classList.toggle('warn',!run?.pass)
  for(const k of ['Apply','Edit','Zip','Seek','Step','Play','Reset','Test'])el(k).disabled=!run
  if(!run)el('Back').disabled=el('Forward').disabled=true
  el('Trip').disabled=!run?.frames.some(f=>f.alarm)
 }
 function load(a,p){
  station=a.index;el('Preset').value=station
  for(const [k] of autoFields)el(k).value=a[k]
  logic=structuredClone({rungs:p.rungs,widgets:p.widgets})
  el('Fault').value=0
  networks();refresh()
 }
 function apply(){
  pause()
  if(!confirm('Replace project ladder, HMI tiles and automation settings with this station?'))return false
  job=validate({...job,...logic,automation:v,plcTarget:+el('Target').value})
  logic=structuredClone(logic)
  markDirty()
  return true
 }
 el('Target').value=job.plcTarget??0
 el('Load').onclick=()=>{const a=autoDefault(+el('Preset').value);load(a,autoLogic(a))}
 el('Restore').onclick=()=>load(job.automation||autoDefault(),job)
 el('Import').onclick=()=>pick('.json',s=>{
  const d=JSON.parse(s)
  if(d?.format!=='Omega virtual station'||d.version!==1)throw Error('Select Station.json from a station archive.')
  checkPLC(d)
  load(autoClean(d.settings),d)
 })
 el('Mode').onclick=()=>{blocks=!blocks;el('Mode').textContent=blocks?'Ladder':'Function blocks';networks();if(run)show(index)}
 el('Apply').onclick=()=>safe(()=>{if(apply())toast('Station applied. Save your project.')})
 el('Edit').onclick=()=>safe(()=>{if(apply()){tab=12;guidedMode=false;editor()}})
 el('Zip').onclick=()=>safe(()=>download('Industrial-PLC.zip',engineeringZip(ipbFiles(logic,v,+el('Target').value,+el('Fault').value)),'application/zip'))
 el('Test').onclick=()=>{
  pause()
  const tests=autoSuite(logic,v)
  el('Results').innerHTML='<p>'+tests.filter(t=>t.pass).length+' / 9 expected outcomes</p>'+assistTable(['Case','Expected','Observed','Scans','Result'],tests.map(t=>[t.scenario,t.expected,t.result,t.scans,t.pass?'Expected':'Review']))
 }
 el('Play').onclick=()=>{
  if(timer)return pause()
  if(index===run.frames.length-1)show(0)
  timer=setInterval(()=>show(index+1),100)
  el('Play').textContent='Pause'
 }
 el('Step').onclick=()=>{pause();show(index+1)}
 el('Reset').onclick=()=>{pause();show(0)}
 el('Trip').onclick=()=>{pause();show(run.frames.findIndex(f=>f.alarm))}
 el('Seek').oninput=()=>{pause();show(+el('Seek').value)}
 el('Watch').value='Q1'
 el('Watch').onchange=()=>{pause();if(run){wave();show(index)}}
 el('Forward').onclick=()=>{pause();show(edges.find(i=>i>index))}
 el('Back').onclick=()=>{pause();show(edges.filter(i=>i<index).at(-1))}
 el('Fault').onchange=refresh
 for(const [k] of autoFields)el(k).oninput=refresh
 linkCleanup=()=>{pause();linkCleanup=()=>{}}
 const a=job.automation||autoDefault(({PKG:1,LBL:2,PAP:3})[byID(job.id).g]||0)
 load(a,job.plcTarget!==undefined||a.project?job:autoLogic(a))
}
