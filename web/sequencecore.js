// Sampled state machine. Masks refer to virtual tags, never to physical ports.
const scFaults=['Normal','Input missing','Guard open','Stop request','Scan overdue','Input lost','Contact bounce','Interlock blocked','Interlock lost','Alternate branch']
const scStates=['Waiting','Active','Complete','Timeout','Guard','Stop','Watchdog','Lost input']
function scBase(board){
 const part=chipProfiles[board][0]
 const [mhz,bits]=({ATmega328P:[16,16],ATmega2560:[16,16],RP2040:[125,32],'ESP32-WROOM-32':[80,32],STM32F103C8:[72,16],PIC16F887:[4,16],'Teensy 4.1':[24,32]})[part]
 return {board,mhz,bits,divider:bits===16?64:1,period:10,stable:2,watch:30,repeat:1}
}
function scExample(p){
 return {...scBase(p.board),steps:['Feed','Register','Process','Release'].map((name,i)=>({name,input:i,out:i,hold:200,timeout:500}))}
}
function scFromCell(p){
 if(!p.cell)throw Error('Apply a station sequence in Machine builder first.')
 cellLogic(p.cell)
 return {...scBase(p.board),steps:p.cell.flatMap(s=>s.parts.slice(1).map((part,i)=>({
  name:(s.name+(i?' transfer':' work')).slice(0,32),input:+s.parts[0].tag.slice(1),out:+part.tag.slice(1),hold:i?s.travel:s.work,timeout:500
 })))}
}
function scClean(v){
 if(typeof v?.board!=='string'||!Object.hasOwn(platforms,v.board))throw Error('Select a supported target')
 function number(x,min,max,label){
  if(!Number.isInteger(x)||x<min||x>max)throw Error(label+' requires a whole number from '+min+' to '+max)
  return x
 }
 const board=v.board,{bits}=scBase(board)
 const mhz=number(v.mhz,1,600,'Timer MHz'),divider=number(v.divider,1,65536,'Clock divisor')
 const period=number(v.period,1,100,'Scan ms'),stable=number(v.stable,1,20,'Stable samples')
 const watch=number(v.watch,period+1,5000,'Watchdog ms'),repeat=number(v.repeat,1,20,'Cycles')
 const ticks=mhz*1000*period/divider
 if(!Number.isInteger(ticks)||ticks>2**bits)throw Error('The scan requires '+ticks+' ticks. Choose an exact period that fits the '+bits+'-bit timer model.')
 if(!Array.isArray(v.steps)||!v.steps.length||v.steps.length>16)throw Error('Use 1–16 stages')
 if(chipProfiles[board][0].startsWith('ATmega')){
  if(![1,8,64,256,1024].includes(divider))throw Error('AVR Timer1 divisors are 1, 8, 64, 256 or 1024.')
  if(mhz>20)throw Error('Review AVR clock. This profile models up to 20 MHz.')
 }
 const steps=v.steps.map((s,i)=>{
  const label='Stage '+(i+1)
  if(typeof s?.name!=='string'||!s.name.trim()||s.name.length>32||/[\x00-\x1f]/.test(s.name))throw Error(label+' needs a name of 1–32 characters')
  const input=number(s.input,0,7,label+' input'),out=number(s.out,0,7,label+' output')
  const hold=number(s.hold,period,60000,label+' hold ms'),timeout=number(s.timeout,stable*period,60000,label+' timeout ms')
  if(hold%period||timeout%period)throw Error(label+' times must be multiples of '+period+' ms')
  return {name:s.name.trim(),input,out,hold,timeout,...vlClean(s,i)}
 })
 if(repeat*steps.reduce((a,s)=>a+((s.hold+s.timeout)/period+1)*(s.logic?.count||1),0)>4000)throw Error('Reduce cycles or durations to stay within 4000 scans.')
 return {board,mhz,bits,divider,period,stable,watch,repeat,steps}
}
function scTarget(p,raw){
 const v=scClean(raw)
 if(v.board!==p.board)throw Error('Board changed. Reset target timing and review the sequence.')
 const profile=fwProfile(p,v.board)
 if(p.boardStudio){
  const r=mbInspect(p)
  if(r.errors.length)throw Error(r.errors[0])
 }
 return {...profile,ticks:v.mhz*1000*v.period/v.divider,timerBits:v.bits,interface:chipProfiles[v.board][1],
  scope:'Virtual I0–I7 and Q0–Q7 have no physical assignments. Timer clock, divisor and width are illustrative. Verify the exact part, oscillator, peripheral and toolchain independently.'}
}
// Faults are injected on the first cycle. Terminal scans hold all outputs off.
function scReset(){return {iteration:0,request:0,pc:0,cycle:0,state:0,good:0,age:0}}
function scAdvance(v,m,inputs,guard,stop,dt){
  let {pc,cycle,state,good,age}=m
  const s=v.steps[pc],active=state===1,present=vlPresent(s,inputs)
  let q=0
  if(state<2){
   if(stop)state=5
   else if(!guard)state=4
   else if(dt>v.watch)state=6
   else if(active&&!present)state=7
   else if(active){
    if(++age>=s.hold/v.period){
     age=good=state=0
     m.request=0
     if(++m.iteration>=(s.logic?.count||1)){
      m.iteration=0
      if(++pc===v.steps.length){
      pc=0
      if(++cycle===v.repeat)state=2
      }
     }
    }else q=m.request
   }else{
    good=present?good+1:0
    age++
    if(good>=v.stable){state=1;age=0;q=m.request=vlOutput(s,inputs)}
    else if(age>=s.timeout/v.period)state=3
   }
  }
  Object.assign(m,{pc,cycle,state,good,age})
  return q
}
function scTrace(v,fault=0,at=0){
 const m=scReset()
 const frames=[]
 let pc=0,cycle=0,state=0,age=0,time=0
 for(let n=0;n<4010;n++){
  const s=v.steps[pc],target=pc===at&&!cycle,active=state===1
  const inject=target?fault:0
  const present=inject!==1&&!(inject===5&&active)&&!(inject===6&&!active&&age===(v.stable===1?0:1))
  const l=s.logic,gate=vlGate(l)
  let inputs=present?1<<s.input:0
  if(l?.gate>0)inputs|=gate
  if(inject===7||inject===8&&active)inputs^=gate
  if(l?.kind==='Branch'&&(inject===9?active:!active))inputs|=1<<l.selector
  const guard=!(inject===2&&active),stop=inject===3&&active
  const dt=inject===4&&active?v.watch+1:v.period
  time+=dt
  const q=scAdvance(v,m,inputs,guard,stop,dt)
  ;({pc,cycle,state,age}=m)
  frames.push({time,dt,iteration:m.iteration,age:m.age,good:m.good,inputs,guard:+guard,stop:+stop,pc,cycle,state,q})
  if(state>=2&&frames.at(-2)?.state===state)return frames
 }
 throw Error('Sequence exceeded simulation limit')
}
function scChecks(v){
 const tests=[]
 function check(fault,i,expected){
  const frames=scTrace(v,fault,i),last=frames.at(-1)
  const pass=last.state===expected&&last.q===0&&frames.at(-2).q===0&&
   frames.every(f=>!f.q||(f.state===1&&f.guard&&!f.stop&&f.dt<=v.watch&&vlPresent(v.steps[f.pc],f.inputs)&&f.q===vlOutput(v.steps[f.pc],fault===9&&i===f.pc&&!f.cycle?0:255)))&&
   (expected!==2||frames.filter(f=>f.q).length===v.repeat*v.steps.reduce((a,s)=>a+(s.logic?.kind==='Timer'?0:s.hold/v.period*(s.logic?.count||1)),0))
  tests.push({stage:i+1,scenario:scFaults[fault],expected:scStates[expected],observed:scStates[last.state],pass})
 }
 check(0,0,2)
 v.steps.forEach((s,i)=>{
  const bounce=s.timeout/v.period>=v.stable+(v.stable===1?1:2)?2:3
  for(const fault of vlScenarios(s))check(fault,i,[2,3,4,5,6,7,bounce,3,7,2][fault])
 })
 return tests
}
function scSource(v){
 const extended=v.steps.some(s=>s.logic)
 const present=extended?'((inputs & s->input) && (inputs & s->gate) == s->required)':'(inputs & s->input)'
 return `/* Omega 4.1 - logical controller only. No GPIO, scheduler or device drivers.
   Call omega_scan once per sample. Inputs are active high. Start with a zeroed
   Omega instance. Terminal states latch until the instance is reinitialized. */
#include <stdint.h>
#define OMEGA_SCAN_MS ${v.period}u
#define OMEGA_TICKS ${v.mhz*1000*v.period/v.divider}UL
#define OMEGA_WATCH_MS ${v.watch}u
#define OMEGA_STABLE ${v.stable}u
#define OMEGA_CYCLES ${v.repeat}u
#define OMEGA_COUNT ${v.steps.length}u
enum { WAITING, ACTIVE, COMPLETE, TIMEOUT, GUARD_OPEN, STOPPED, OVERDUE, LOST };
typedef struct { uint8_t input, output; uint16_t hold, timeout;${extended?' uint8_t gate, required, count, selector, alternate;':''} } Stage;
typedef struct { uint8_t pc, cycle, state, good; uint16_t age;${extended?' uint8_t iteration, request;':''} } Omega;
static const Stage stages[] = {
${v.steps.map(s=>'    {' + [1<<s.input,s.logic?.kind==='Timer'?0:1<<s.out,s.hold/v.period,s.timeout/v.period,...(extended?[vlGate(s.logic),s.logic?.gate>0?vlGate(s.logic):0,s.logic?.count||1,s.logic?.kind==='Branch'?1<<s.logic.selector:0,s.logic?.kind==='Branch'?1<<s.logic.alt:0]:[])].join(', ') + '}').join(',\n')}
};
uint8_t omega_scan(Omega *m, uint8_t inputs, uint8_t guard, uint8_t stop, uint16_t dt) {
    if (m->state >= COMPLETE || m->pc >= OMEGA_COUNT) return 0;
    const Stage *s = &stages[m->pc];
    if (stop) m->state = STOPPED;
    else if (!guard) m->state = GUARD_OPEN;
    else if (dt > OMEGA_WATCH_MS) m->state = OVERDUE;
    else if (m->state == ACTIVE) {
        if (!${present}) m->state = LOST;
        else if (++m->age < s->hold) return ${extended?'m->request':'s->output'};
        else {
            m->state = WAITING;
            m->age = m->good = 0;${extended?`
            m->request = 0;
            if (++m->iteration < s->count) return 0;
            m->iteration = 0;`:''}
            if (++m->pc == OMEGA_COUNT) {
                m->pc = 0;
                if (++m->cycle == OMEGA_CYCLES) m->state = COMPLETE;
            }
        }
    } else {
        m->age++;
        m->good = ${present} ? m->good + 1 : 0;
        if (m->good >= OMEGA_STABLE) {
            m->age = 0;
            m->state = ACTIVE;
            ${extended?'m->request = s->selector && !(inputs & s->selector) ? s->alternate : s->output;\n            return m->request;':'return s->output;'}
        }
        if (m->age >= s->timeout) m->state = TIMEOUT;
    }
    return 0;
}
`
}
const scHarness=`#include <stdio.h>
#include "controller.c"
int main(void) {
    unsigned reset, inputs, guard, stop, dt, pc, cycle, state, q, line = 0;
    Omega m = {0};
    for (;;) {
        int count = scanf("%u%u%u%u%u%u%u%u%u", &reset,&inputs,&guard,&stop,&dt,&pc,&cycle,&state,&q);
        if (count == EOF) return line ? 0 : 1;
        if (count != 9) return 2;
        if (reset) m = (Omega){0};
        ++line;
        if (omega_scan(&m,inputs,guard,stop,dt) != q || m.state != state || m.pc != pc || m.cycle != cycle) {
            fprintf(stderr,"Mismatch on scan %u\\n",line);
            return 1;
        }
    }
}
`
function scVectors(v,tests){
 const vectors=[]
 tests.forEach(t=>{
  for(const [j,f] of scTrace(v,scFaults.indexOf(t.scenario),t.stage-1).entries())
   vectors.push([+!j,f.inputs,f.guard,f.stop,f.dt,f.pc,f.cycle,f.state,f.q].join(' '))
 })
 return vectors.join('\n')+'\n'
}
function scFiles(p,raw){
 const v=scClean(raw),profile=scTarget(p,v),tests=scChecks(v)
 if(tests.some(t=>!t.pass))throw Error('Resolve simulation failures before exporting')
 const json=x=>JSON.stringify(x,null,2)
 return {'controller.c':scSource(v),'verify.c':scHarness,'vectors.txt':scVectors(v,tests),
 'Sequence.json':json(v),'Target.json':json(profile),'Diagnostics.json':json(tests),
 'Stages.csv':csvTable([['Stage','Input','Output','Hold ms','Timeout ms','Type','Interlock','Count','Alternate'],...v.steps.map(s=>[s.name,'I'+s.input,s.logic?.kind==='Timer'?'Off':'Q'+s.out,s.hold,s.timeout,...vlLabel(s)])]),
 'README.txt':['Omega logical controller · '+profile.part,profile.scope,
 'Desktop replay from this directory','cc -std=c99 -Wall -Werror verify.c -o verify','./verify < vectors.txt',
 'Columns are reset, inputs, guard closed, stop, elapsed ms, expected stage and cycle (zero based), state, output mask.',
 'States in order from zero · '+scStates.join(', '),
 'Each pass waits for a stable high trigger and any configured interlock level. Loss during hold latches a fault. Branches sample once per activation. Timers keep outputs off. Timeouts include debounce. Counts advance by scan, regardless of elapsed time. The overdue check runs only when called.',
 'No hardware watchdog, real time guarantees, emergency stop circuit or safety approval. No flash image. Keep independent protection in place.'].join('\n')}
}
function scView(){
 return `<div class="spread"><h2>Sequence firmware</h2><div class="row">
 <button id="scCell">Copy station timings</button><button id="scLoad">Import sequence</button><button id="scZip">C project ZIP</button><button class="primary" id="scApply">Apply sequence</button>${ebTargets[job.board]?'<button id="scBuild">Apply and build</button>':''}</div></div>
 <p>Virtual tags only · No device writes. Apply and save before leaving. A stage needs a sustained input before and throughout its output hold. Copying station timings creates work and transfer stages, without the station enable logic.</p>
 <div class="scGrid"><div><div class="panel"><div class="spread"><h3 id="scPart"></h3><button id="scTarget">Reset target timing</button></div>
 <div class="scFields" id="scTiming"></div><p id="scSummary"></p></div>
 <div class="panel"><div class="spread"><h3>Sequence</h3><button id="scAdd">+ Stage</button></div>
 <div id="scList"></div><div id="scEdit"></div></div></div>
 <div><div class="panel"><h3>Scan debugger</h3>
 <div class="scFields"><label>Scenario<select id="scFault"></select></label><label>Inject at stage<select id="scAt"></select></label></div>
 <p id="scError" class="bad" role="alert"></p>
 <div id="scDebug"><div class="row"><button id="scFirst">Rewind</button><button id="scStep">Step scan</button><button id="scNext">Next transition</button><button id="scLast">Run to end</button></div>
 <div id="scFrame" role="status"></div><input id="scCursor" type="range" min="0" aria-label="Scan number" style="width:100%">
 <div id="scWave"></div><p>Each column is one scan. Injections occur in cycle 1. The overdue check runs only when the next sample arrives.</p></div></div>
 <div class="panel"><h3>Validation</h3><div id="scReport"></div>
 <details><summary>C99 source preview</summary><pre id="scCode"></pre></details>
 <p>Review the clock, divisor and counter width against the datasheet. Source models logical outputs only and requires a separate hardware integration and safety review.</p></div></div></div>`
}
function startSequenceCore(){
 const el=k=>$('#sc'+k),p=job
 let draft=scClean(p.sequenceCore||scExample(p)),index=0,frames=[],cursor=0
 function options(list){return list.map((s,i)=>'<option value="'+i+'">'+esc(s)+'</option>').join('')}
 el('Fault').innerHTML=options(scFaults)
 function showFrame(){
  const f=frames[cursor],s=draft.steps[f.pc]
  const mask=n=>n?'Q'+Math.log2(n):'Off'
  el('Cursor').value=cursor
  el('Frame').textContent=(cursor+1)+' / '+frames.length+' · '+f.time+' ms · '+scStates[f.state]+' · '+(f.state===2?'End':'Cycle '+(f.cycle+1)+' · '+s.name)+' · '+vlMask(f.inputs,'I')+' → '+mask(f.q)
  const start=Math.max(0,Math.min(cursor-16,frames.length-36)),part=frames.slice(start,start+36)
  const lanes=(key,prefix,field)=>[...new Set(draft.steps.flatMap(s=>[s[key],...(key==='input'&&s.logic?.gate?[Math.abs(s.logic.gate)-1]:[]),...(s.logic?.kind==='Branch'?[key==='input'?s.logic.selector:s.logic.alt]:[])]))].sort().map(i=>[prefix+i,t=>t[field]&(1<<i)])
  const rows=[...lanes('input','I','inputs'),['Guard',t=>t.guard],['Stop',t=>t.stop],...lanes('out','Q','q'),['Fault',t=>t.state>=3]]
  const height=rows.length*22+24
  el('Wave').innerHTML='<svg role="img" aria-label="Digital scan history" viewBox="0 0 480 '+height+'">'+rows.map(([label,fn],i)=>{
   const y=18+i*22,w=390/part.length
   return '<text x="8" y="'+y+'" fill="#deedf4" font-size="12">'+label+'</text><path stroke="'+(label==='Fault'?'#ffb66f':'#5fe2cd')+'" stroke-width="2" fill="none" d="M76 '+(y-(fn(part[0])?12:0))+part.map((t,j)=>' V'+(y-(fn(t)?12:0))+' H'+(76+(j+1)*w)).join('')+'"/>'
  }).join('')+'<path stroke="#fff" stroke-dasharray="3 2" d="M'+(76+(cursor-start+.5)*390/part.length)+' 3 V'+(height-17)+'"/><text x="76" y="'+(height-4)+'" fill="#deedf4" font-size="11">Scans '+(start+1)+' – '+(start+part.length)+'</text></svg>'
  el('Step').disabled=el('Next').disabled=el('Last').disabled=cursor===frames.length-1
 }
 function check(){
  if(el('Build'))el('Build').disabled=true
  el('Zip').disabled=el('Apply').disabled=true
  el('Debug').hidden=true
  el('Summary').textContent=el('Report').textContent=el('Code').textContent=el('Error').textContent=''
  try{
   const v=scClean(draft),profile=scTarget(p,v)
   const allowed=[0,...vlScenarios(v.steps[+el("At").value])]
   for(const option of el("Fault").options)option.disabled=!allowed.includes(+option.value)
   if(!allowed.includes(+el("Fault").value))el("Fault").value=0
   const checks=scChecks(v),failed=checks.filter(t=>!t.pass)
   el('Summary').textContent=profile.board+' · '+profile.volts+' V · '+profile.timerBits+'-bit model · '+profile.ticks+' ticks per scan · '+profile.interface
   el('Report').innerHTML='<strong>'+(checks.length-failed.length)+' / '+checks.length+' virtual checks passed</strong><details><summary>Results by stage</summary><div class="scTests">'+checks.map(t=>'<p>'+t.stage+' · '+t.scenario+' → '+t.observed+(t.pass?' ✓':' · expected '+t.expected)+'</p>').join('')+'</div></details>'
   if(failed.length)throw Error('Review failed scenarios')
   frames=scTrace(v,+el('Fault').value,+el('At').value)
   cursor=0
   el('Cursor').max=frames.length-1
   el('Code').textContent=scSource(v)
   el('Debug').hidden=false
   showFrame()
   if(el('Build'))el('Build').disabled=false
   el('Zip').disabled=el('Apply').disabled=false
  }catch(e){el('Error').textContent=e.message}
 }
 function fields(box,model,defs){
  box.innerHTML=defs.map(([key,title,type])=>'<label>'+title+(type==='I'||type==='Q'?'<select>'+options(tagRange(type,8))+'</select>':'<input '+(type==='text'?'type="text" maxlength="32"':'type="number" step="1"')+'>')+'</label>').join('')
  for(const [i,[key,,type]] of defs.entries()){
   const x=box.children[i].firstElementChild
   x.value=model[key]
   x.oninput=()=>{
    model[key]=type==='text'?x.value:x.tagName==='SELECT'?+x.value:x.valueAsNumber
    labels()
    check()
   }
  }
 }
 function labels(){
  const at=el('At').selectedIndex
  el('At').innerHTML=options(draft.steps.map((s,i)=>(i+1)+' · '+s.name))
  el('At').selectedIndex=Math.max(0,Math.min(at,draft.steps.length-1))
  el('List').innerHTML=draft.steps.map((s,i)=>'<button class="'+(i===index?'primary':'')+'"><b>'+(i+1)+' · '+esc(s.name)+'</b><span>I'+s.input+' → '+(s.logic?.kind==='Timer'?'Off':'Q'+s.out)+(s.logic?' · '+vlLabel(s).join(' '):'')+' · '+(s.hold||0)+' ms</span></button>').join('')
  Array.from(el('List').children).forEach((b,i)=>b.onclick=()=>{index=i;render()})
 }
 function render(){
  el('Part').textContent=chipProfiles[draft.board][0]+' · Timer model'
  fields(el('Timing'),draft,[['mhz','Timer MHz'],['divider','Divisor'],['period','Scan ms'],['stable','Stable scans'],['watch','Watchdog ms'],['repeat','Cycles']])
  const s=draft.steps[index]
  el('Edit').innerHTML='<div class="scFields"></div><div class="row"><button id="scUp">Move up</button><button id="scDown">Move down</button><button id="scDelete">Remove</button></div>'
  fields(el('Edit').firstElementChild,s,[['name','Stage name','text'],['input','Input','I'],['out','Output','Q'],['hold','Hold ms'],['timeout','Timeout ms']])
  el('Up').disabled=!index
  el('Down').disabled=index===draft.steps.length-1
  el('Delete').disabled=draft.steps.length===1
  el('Add').disabled=draft.steps.length>=16
  function move(delta){
   draft.steps.splice(index,1)
   if(delta)draft.steps.splice(index+=delta,0,s)
   else index=Math.min(index,draft.steps.length-1)
   render()
  }
  el('Up').onclick=()=>move(-1)
  el('Down').onclick=()=>move(1)
  el('Delete').onclick=()=>move(0)
  labels()
  check()
 }
 el('Target').onclick=()=>{const cycles=draft.repeat;Object.assign(draft,scBase(p.board),{repeat:cycles});render()}
 el('Add').onclick=()=>{draft.steps.splice(index+1,0,{...draft.steps[index],name:'New stage'});index++;render()}
 el('Fault').onchange=el('At').onchange=check
 el('Cursor').oninput=()=>{cursor=+el('Cursor').value;showFrame()}
 el('First').onclick=()=>{cursor=0;showFrame()}
 el('Step').onclick=()=>{cursor++;showFrame()}
 el('Next').onclick=()=>{
  const f=frames[cursor]
  do{cursor++}while(cursor<frames.length-1&&frames[cursor].state===f.state&&frames[cursor].pc===f.pc)
  showFrame()
 }
 el('Last').onclick=()=>{cursor=frames.length-1;showFrame()}
 function replace(v){
  const next=scClean(v)
  if(!confirm('Replace this sequence draft and timing?'))return
  draft=next;index=0;render()
 }
 el('Cell').onclick=()=>safe(()=>replace(scFromCell(p)))
 el('Load').onclick=()=>pick('.json',text=>replace(JSON.parse(text)))
 function applySequence(){
  scTarget(p,draft)
  job=validate({...p,sequenceCore:scClean(draft)})
  markDirty()
 }
 el('Apply').onclick=()=>safe(()=>{applySequence();toast('Sequence applied. Save the project.')})
 if(el('Build'))el('Build').onclick=()=>safe(()=>{
  applySequence()
  if(guidedMode)buildGo(35)
  else{tab=35;editor();scrollTo(0,0)}
 })
 el('Zip').onclick=()=>safe(()=>download('Omega-controller.zip',engineeringZip(scFiles(p,draft)),'application/zip'))
 render()
}
