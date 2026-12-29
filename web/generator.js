// Only controlled numeric constants enter C. Operator text stays in JSON and CSV.
function genTemplate(p){
 const seed=wizardSeed(p.id)
 return wizardSequence({...seed,board:p.board})
}
function genDefinitions(p,profile){
 const pool=platforms[p.board][2]
 const lines=['/* Board pin pool indices for review only. No GPIO writes. */',
  '#define OMEGA_MACHINE_ID 0x'+ebCRC(new TextEncoder().encode(p.id))+'UL',
  '#define OMEGA_AXES '+p.axes+'u']
 for(const key of signals(p)){
  const i=pool.indexOf(profile.pins[key])
  if(i<0)throw Error('Unassigned board signal '+key)
  lines.push('#define OMEGA_PIN_'+key+' '+i+'u')
 }
 return lines.join('\n')+'\n'
}
function genChecks(v){
 return scChecks(v).map(({stage,scenario,expected,observed,pass})=>[stage,scenario,expected,observed,pass?'Pass':'Failed'])
}
// Compress adjacent identical sample/expectation rows. Test the C bank mapping as well as the logical state machine.
function genReplay(r){
 const cfg=r.config,bank=(map,n)=>map.reduce((a,b,i)=>a|((n>>i&1)<<b),0)
 const vectors=[]
 for(let stage=0;stage<r.v.steps.length;stage++){
  for(const fault of [...(stage?[]:[0]),...vlScenarios(r.v.steps[stage])]){
   let prev
   for(const f of scTrace(r.v,fault,stage)){
    const row=[stage+1,fault,bank(cfg.pinsIn,f.inputs^cfg.inputs),f.guard,f.stop,f.dt,bank(cfg.pinsOut,f.q^cfg.outputs),f.state,f.pc,f.cycle]
    const key=row.join(',')
    if(key===prev)vectors.at(-1).count++
    else vectors.push({key,count:1})
    prev=key
   }
  }
 }
 return `/* Desktop regression test. Compile this file alone with a host C99 compiler. */
#define OMEGA_HOST
#include "build.c"
#include <stdio.h>
typedef struct { unsigned count, stage, fault, input, guard, stop, dt, output, state, pc, cycle; } Vector;
static const Vector cases[] = {
${vectors.map(t=>'    {' + t.count+','+t.key+'},').join('\n')}
};
int main(void) {
    unsigned scans=0, tests=0;
    for (unsigned i=0; i<sizeof cases/sizeof cases[0]; ++i) {
        Vector t=cases[i];
        if (!i || cases[i-1].stage!=t.stage || cases[i-1].fault!=t.fault) {
            machine=(Omega){0};
            ++tests;
        }
        for (unsigned j=0; j<t.count; ++j) {
            Sample s={t.input,t.guard,t.stop,t.dt};
            unsigned result=omega_adapter(s);
            ++scans;
            if (result!=t.output || omega_status!=t.state || machine.pc!=t.pc || machine.cycle!=t.cycle) {
                fprintf(stderr,"Mismatch: stage %u fault %u scan %u\\n",t.stage,t.fault,scans);
                return 1;
            }
        }
    }
    printf("PASS %u scenarios, %u scans\\n",tests,scans);
    return 0;
}
`
}
function genHex(bytes){
 function record(offset,type,data){
  const a=[data.length,offset>>>8,offset&255,type,...data]
  a.push(-a.reduce((s,b)=>s+b,0)&255)
  return ':'+a.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()
 }
 const lines=[]
 for(let i=0;i<bytes.length;i+=16){
  if(i&&!(i&65535))lines.push(record(0,4,[i>>>24,(i>>>16)&255]))
  lines.push(record(i&65535,0,bytes.subarray(i,i+16)))
 }
 return lines.join('\n')+'\n:00000001FF\n'
}
function genFiles(p,r,report){
 const files={'Replay.c':genReplay(r),
  'Scenario checks.csv':csvTable([['Stage','Condition','Expected state','Simulated state','Simulation'],...genChecks(r.v)]),
  'Board pins.csv':csvTable([['Machine','Board','Signal','Pin','Pool index'],...signals(p).map(key=>[p.id,p.board,key,r.profile.pins[key],platforms[p.board][2].indexOf(r.profile.pins[key])])]),
  'Stages.csv':csvTable([['Stage','Name','Input','Output','Hold ms','Timeout ms','Type','Interlock','Count','Alternate'],...r.v.steps.map((s,i)=>[i+1,s.name,'I'+s.input,s.logic?.kind==='Timer'?'Off':'Q'+s.out,s.hold,s.timeout,...vlLabel(s)])])}
 let artifact=''
 if(report?.fit){
  artifact=r.target?'Analysis.bin':'Analysis.hex'
  const data=r.target?report.image:new TextEncoder().encode(genHex(report.image))
  ebCompare(r,report,data)
  files[artifact]=data
 }
 const details={scope:bldScope,machine:p.id,board:p.board,key:r.key,artifact,linked:!!report,fit:report?.fit??null,
  status:!report?'Source only':report.fit?'Derived from inspected ELF':'Image withheld · memory budget exceeded'}
 files['Studio.json']=JSON.stringify(details,null,2)
 files['Test instructions.txt']=[bldScope,details.status,
  'Use a host compiler in this folder: gcc -std=c99 -Wall -Werror Replay.c -o replay',
  'Run the resulting desktop replay to compare the compiled adapter against simulation vectors. A mismatch returns exit code 1.',
  'Scenario checks.csv describes the JavaScript simulation. Run Replay.c separately to test compiled code.',
  'Board pin constants index the selected profile pool. The stage tags use simulated RAM banks, independent of physical outputs.',
  'An Analysis file is extracted from the same ELF. This checks conversion only. Compare an independently generated image separately.'].join('\n')
 return files
}
function genStudio(p,raw,generate){
 const d=design(p),pins=d.pins.slice(),current=p.sequenceCore?.board===p.board?p.sequenceCore:null
 const config={...(raw.board===p.board?raw:ebDefault(p)),studio:true}
 delete config.elf
 let seq=structuredClone(current||genTemplate(p)),valid
 const el=k=>document.getElementById('gen'+k)
 show('Firmware studio',`<section id="genHome"><div class="genHeader"><div><small>${esc(p.id)} · ${esc(p.board)}</small><h3>${esc(byID(p.id).name)}</h3></div><div id="genStats"></div></div>
 <p>${bldScope}</p>
 <div class="spread"><h3>Station program</h3><div class="row"><button id="genLogic" class="primary">Visual logic</button><button id="genPreset">Machine template</button><button id="genCell">Use stations</button><button id="genReset">Current sequence</button></div></div>
 <div class="genLayout"><div>
 <div class="bldFields"><label>Scan · ms<input id="genperiod" type="number"></label><label>Stable scans<input id="genstable" type="number"></label><label>Watchdog · ms<input id="genwatch" type="number"></label><label>Cycles<input id="genrepeat" type="number"></label></div>
 <div id="genRows"></div><button id="genAdd">Add stage</button>
 <p>Hold and timeout must be whole scan multiples. The input and output tags reference simulated banks. Change bit order and polarity in Target settings.</p>
 </div><div><div class="spread"><h3>Board assignments</h3><button id="genUndo">Reset pins</button></div>
 <div id="genPins"></div><p>These pins describe the controller harness. Generated C uses profile indices as metadata. Stage tags do not drive pins.</p></div></div>
 <div id="genStatus" role="status"></div>
 <details><summary>Simulation and fault checks</summary><div id="genTests"></div></details>
 <div class="spread"><p>Generate a draft, then compile locally or export the build ZIP. Apply build saves the draft to the project.</p><button class="primary" id="genGo">Generate C project</button></div></section>`)
 function check(){
  valid=null;el('Go').disabled=true;el('Stats').textContent='Review required';el('Tests').replaceChildren()
  try{
   const q={...p,ioMap:pins,sequenceCore:seq}
   const r=ebRecipe(q,config),tests=genChecks(r.v)
   el('Stats').textContent=tests.length+' scenarios · '+r.key
   el('Status').className=''
   el('Status').textContent='Simulation checks passed · '+mtTool(p.board)+'-gcc · '+r.mcu+' · '+r.source.length+' source characters'
   el('Tests').innerHTML=assistTable(['Stage','Condition','Expected','Observed','Result'],tests)
   valid=r;el('Go').disabled=false
  }catch(e){el('Status').className='bad';el('Status').textContent=e.message}
 }
 function drawPins(){
  el('Pins').replaceChildren(...d.keys.map((name,i)=>{
   const label=document.createElement('label'),select=document.createElement('select')
   label.textContent=name;label.append(select)
   select.replaceChildren(...d.pool.map(pin=>new Option(pin,pin)))
   select.value=pins[i]
   select.disabled=!!fixedAxisPins(p)||!!p.boardStudio?.locks.some(x=>x.signal===name)
   select.onchange=()=>{pins[i]=select.value;check()}
   return label
  }))
 }
 function draw(){
  for(const k of ['period','stable','watch','repeat']){
   const field=el(k)
   field.value=seq[k];field.oninput=()=>{seq[k]=field.valueAsNumber;check()}
  }
  el('Rows').innerHTML='<div class="genStep"><b>Stage</b><b>Input</b><b>Output</b><b>Hold ms</b><b>Timeout ms</b></div>'
  seq.steps.forEach((s,i)=>{
   const row=document.createElement('div')
   row.className='genStep'
   for(const k of ['name','input','out','hold','timeout']){
    const tag=k==='input'||k==='out'
    const field=document.createElement(tag?'select':'input')
    if(tag)field.replaceChildren(...Array.from({length:8},(_,n)=>new Option((k==='input'?'I':'Q')+n,n)))
    else if(k!=='name')field.type='number'
    else field.maxLength=32
    field.setAttribute('aria-label','Stage '+(i+1)+' '+k)
    field.value=s[k]
    if(k==="out"&&s.logic?.kind==="Timer"){field.replaceChildren(new Option("Off"));field.disabled=true}
    field.oninput=()=>{s[k]=tag?+field.value:k==='name'?field.value:field.valueAsNumber;check()}
    row.append(field)
   }
   const del=document.createElement('button')
   del.textContent='×';del.setAttribute('aria-label','Remove stage '+(i+1));del.disabled=seq.steps.length===1
   del.onclick=()=>{seq.steps.splice(i,1);draw()}
   row.append(del);el('Rows').append(row)
   if(s.logic){const note=document.createElement("small");const [kind,gate,count,alt]=vlLabel(s);note.textContent=[kind+" × "+count,"Interlock "+gate,alt].filter(Boolean).join(" · ");el("Rows").append(note)}
  })
  el('Add').disabled=seq.steps.length>=16
  check()
 }
 el('Add').onclick=()=>{seq.steps.push({name:'Stage '+(seq.steps.length+1),input:0,out:0,hold:200,timeout:500});draw()}
 el('Cell').disabled=!p.cell;el('Reset').disabled=!current
 el("Logic").onclick=()=>vlEditor(el("Home"),seq,next=>{seq=next;draw()})
 el('Preset').onclick=()=>{seq=genTemplate(p);draw()}
 el('Reset').onclick=()=>{seq=structuredClone(current);draw()}
 el('Cell').onclick=()=>{try{seq=scFromCell(p);draw()}catch(e){el('Status').textContent=e.message}}
 el('Undo').onclick=()=>{pins.splice(0,pins.length,...d.pins);drawPins();check()}
 el('Go').onclick=()=>{if(valid){modal.close();generate(valid.config,valid.v,pins)}}
 drawPins();draw()
}
function genLocation(recipe,line){
 const match=/(?:^|[\s/\\])build\.c:(\d+)(?::(\d+))?:/i.exec(line)
 if(!match||!recipe)return ''
 const lines=recipe.source.split('\n'),n=Number(match[1])
 if(!n||n>lines.length)return 'Outside current source'
 const start=lines.indexOf('static const Stage stages[] = {')
 const step=start<0?null:recipe.v.steps[n-start-2]
 const pin=/^#define OMEGA_PIN_(\w+) /.exec(lines[n-1])
 const detail=step?' · Stage '+(n-start-1)+' · '+step.name:pin?' · '+pin[1]:''
 return 'build.c:'+n+(match[2]?':'+match[2]:'')+detail
}
