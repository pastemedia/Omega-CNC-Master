// Structured flow -> fixed instruction table. No user text is interpolated into C.
const vcScope='Memory-only analysis. Requests are logical bits, never GPIO or motion pulses. No boot code for hardware, real-time scheduling or safety functions. Do not flash.'
const vcStates=['Running','Complete','Stopped','Trigger timeout','Input lost','Sensor timeout','Scan limit','Guard open']
function vcTravel(compiled){
 const {v,d,actions}=compiled
 // Each axis has at most one writer in a fork. Track all reachable extrema
 // conservatively, including zero-time conditional paths not taken during replay.
 return d.c.axes.map((axis,i)=>{
  const zero=[0,0,0,0]
  function then([lo,hi,x,y],[a,b,u,w]){
   return [Math.min(lo,x+a),Math.max(hi,y+b),x+u,y+w]
  }
  function group(items){
   let result=zero
   for(const b of items){
    let part=zero
    if(b.kind==='op'){
     for(const {m} of actions[b.index])if(m.axis===i)part=then(part,[Math.min(0,m.pulses),Math.max(0,m.pulses),m.pulses,m.pulses])
    }else if(b.kind==='loop'){
     const body=group(b.a)
     for(let n=0;n<b.count;n++)part=then(part,body)
    }else if(b.kind==='parallel')part=then(group(b.a),group(b.b))
    else if(b.kind==='if'){
     const left=group(b.a),right=group(b.b)
     part=left.map((x,j)=>(j%2?Math.max:Math.min)(x,right[j]))
    }
    result=then(result,part)
   }
   return result
  }
  const [lo,hi]=group(v.blocks),scale=motorPlan(axis,false).scale
  const min=axis.start+lo/scale,max=axis.start+hi/scale
  if(min< -1e-8||max>axis.travel+1e-8)throw Error(ucAxis[i]+' travel could reach '+fmt(min)+' to '+fmt(max)+' mm against a 0–'+axis.travel+' mm limit. Review both branches and repeats.')
  return [ucAxis[i],fmt(min),fmt(max),axis.travel]
 })
}
function vcLower(compiled){
 const rows=[],map=[]
 let lanes=1
 function emit(path,op,next,a=0,b=0,ms=0,mask=0,value=0,out=0){
  const id=rows.push([op,next,a,b,ms,mask,value,out])
  map.push([id,path,['','Operation','Timer','Wait','If','Repeat','Fork'][op],next,a,b,ms,mask,value,out])
  return id
 }
 function list(items,path,next){
  for(let i=items.length-1;i>=0;i--){
   const b=items[i],id=path+(i+1),mask=1<<b.sensor,value=b.on?mask:0
   if(b.kind==='op'){
    for(const {s} of compiled.actions[b.index].slice().reverse()){
     const trigger=1<<s.input,gate=vlGate(s.logic)
     next=emit(id,1,next,s.timeout/10,compiled.d.sequence.stable,s.hold/10,trigger|gate,trigger|(s.logic.gate>0?gate:0),s.logic.kind==='Timer'?0:1<<s.out)
    }
   }else if(b.kind==='timer')next=emit(id,2,next,0,0,b.ms/10)
   else if(b.kind==='wait')next=emit(id,3,next,0,0,b.ms/10,mask,value)
   else if(b.kind==='if')next=emit(id,4,next,list(b.a,id+'A.',next),list(b.b,id+'B.',next),0,mask,value)
   else if(b.kind==='loop'){
    const loop=emit(id,5,next,0,b.count)
    const body=list(b.a,id+'A.',loop)
    rows[loop-1][2]=map[loop-1][4]=body
    next=loop
   }else{
    const slot=lanes;lanes+=2
    next=emit(id,6,next,list(b.a,id+'A.',0),list(b.b,id+'B.',0),slot)
   }
  }
  return next
 }
 const entry=list(compiled.v.blocks,'',0)
 return {rows,entry,lanes,map}
}
function vcRecipe(p,flow=p.visualProgram){
 const c=p.proCell?.spec
 if(!c?.custom||!flow)throw Error('Select a custom machine and a visual flow.')
 const compiled=vpCompile(c,flow),travel=vcTravel(compiled)
 const config=ebClean(p.embedded)
 delete config.elf
 if(config.board!==c.board||p.board!==c.board||config.inputs!==compiled.d.mask||config.outputs!==0)throw Error('Restore matching controller and signal polarity settings.')
 if(!ucRun(p).ok)throw Error('Resolve custom station changes in Station review before building.')
 const [mcu,ram,arch]=ebTargets[c.board],target=mtChips[c.board],flash=target?.flash||imageTargets[c.board][1]
 const {rows,entry,lanes,map}=vcLower(compiled)
 const code=`/* Omega visual flow. Logical RAM samples only. One call per 10 ms scan. */
#include <stdint.h>
typedef struct { uint8_t op,next,a,b; uint16_t ticks; uint8_t mask,value,demand; } Block;
static const Block program[] = {
${rows.map(r=>'    {' + r.join(',')+'}').join(',\n')}
};
static uint16_t age[${rows.length}], scans;
static uint8_t phase[${rows.length}], pc[${lanes}], status, demand;

/* A lane consumes control transfers until it yields or finishes. */
static void advance(uint8_t lane, uint8_t input) {
    while (pc[lane] && !status) {
        if (pc[lane]==255) { pc[lane]=0; return; }
        uint8_t i = pc[lane]-1;
        const Block *s = &program[i];
        uint8_t ready = (input & s->mask) == s->value;
        if (s->op == 1) {
            if (phase[i] < s->b) {
                if (age[i] >= s->a) { status=3; return; }
                phase[i] = ready ? phase[i]+1 : 0;
                if (phase[i] < s->b) { ++age[i]; return; }
                age[i]=0;
            }
            if (age[i] < s->ticks) {
                if (!ready) { status=4; return; }
                demand |= s->demand;
                ++age[i];
                return;
            }
            phase[i]=0;
            age[i]=0;
            pc[lane]=s->next?s->next:255; /* final idle scan */
            return;
        }
        if (s->op == 2 && age[i] < s->ticks) { ++age[i]; return; }
        if (s->op == 3 && !ready) {
            if (age[i] >= s->ticks) status=5;
            else ++age[i];
            return;
        }
        if (s->op == 4) { pc[lane]=ready?s->a:s->b; continue; }
        if (s->op == 5 && age[i] < s->b) { ++age[i]; pc[lane]=s->a; continue; }
        if (s->op == 6) {
            uint8_t child=(uint8_t)s->ticks;
            if (!age[i]) {
                pc[child]=s->a;
                pc[child+1]=s->b;
                age[i]=1;
            }
            advance(child,input);
            advance(child+1,input);
            if (pc[child] || pc[child+1]) return;
        }
        age[i]=0;
        pc[lane]=s->next;
    }
}
void visual_reset(void) {
    for (unsigned i=0;i<${rows.length};++i) { age[i]=0; phase[i]=0; }
    for (unsigned i=0;i<${lanes};++i) pc[i]=0;
    pc[0]=${entry};
    scans=0;
    status=0;
    demand=0;
}
uint8_t visual_scan(uint8_t raw,uint8_t guard_closed,uint8_t stop) {
    if (status) return 0;
    if (stop || !guard_closed) { status=stop?2:7; return 0; }
    uint8_t logical=0;
${config.pinsIn.map((bit,i)=>'    if (raw & '+(1<<bit)+'u) logical |= '+(1<<i)+'u;').join('\n')}
    demand=0;
    ++scans;
    advance(0,logical ^ ${config.inputs}u);
    if (!status && !pc[0] && !demand) {
        status=1;
    }
    if (!status && scans>=4000) status=6;
    uint8_t result=0;
${config.pinsOut.map((bit,i)=>'    if (demand & '+(1<<i)+'u) result |= '+(1<<bit)+'u;').join('\n')}
    return status ? 0 : result;
}
#ifndef OMEGA_HOST
${target?'':'#include <avr/pgmspace.h>'}
volatile uint8_t visual_raw, visual_guard, visual_stop, visual_pending, visual_output, visual_state;
int main(void) {
    visual_reset();
    visual_output=0;
    visual_pending=0;
    for (;;) {
        if (visual_pending) {
            visual_output=visual_scan(visual_raw,visual_guard,visual_stop);
            visual_state=status;
            visual_pending=0;
        }
    }
}
#endif
`
 const key=platformHash([code,config,c,p.revision]),stamp='OMEGA114-'+key+'-END'
 const source=code+'#ifndef OMEGA_HOST\nconst char visual_build[] '+(target?'':'PROGMEM ')+'__attribute__((used)) = "'+stamp+'";\n#endif\n'
 if(source.length>24000)throw Error('Source exceeds the Windows compiler limit.')
 return {source,key,stamp,config,mcu,ram,arch,flash,target,map,travel,lanes,flow:compiled.v}
}

function vcVectors(c,r){
 const config=r.config,bank=(bits,map)=>map.reduce((n,bit,i)=>n|((bits>>i&1)<<bit),0)
 const high=(1<<c.inputs.length)-1
 const cases=[['Recorded',r.flow],['All asserted',{...r.flow,initial:high,changes:[]}],['All clear',{...r.flow,initial:0,changes:[]}],['Signal loss',{...r.flow,initial:high,changes:[{scan:4,inputs:0}]}]]
 const rows=[],results=[]
 const injected=seqAudit(c,r.flow).tests.slice(1)
 for(const t of injected)cases.push([t.label+' @ scan '+t.scan,r.flow,t])
 for(const [name,flow,test] of cases){
  const run=test?seqTrial(c,flow,test):vpReplay(c,flow)
  results.push([name,run.frames.length,run.status])
  for(const f of run.frames){
   const state=vcStates.findIndex(s=>f.status.startsWith(s))
   if(state<0)throw Error('Unexpected model result · '+f.status)
   const values=[f.scan===1?1:0,bank(f.inputs^config.inputs,config.pinsIn),bank(f.outputs,config.pinsOut),state,+(test?.kind==='guard'&&f.scan===test.scan),+(test?.kind==='stop'&&f.scan===test.scan)]
   const last=rows.at(-1)
   if(!values[0]&&last&&last.slice(1).every((x,i)=>x===values[i]))last[0]++
   else rows.push([1,...values])
  }
 }
 const source=`/* Compile this file alone with a desktop C99 compiler. */
#define OMEGA_HOST
#include "build.c"
#include <stdio.h>
static const unsigned cases[][7]={
${rows.map(row=>'    {' + row.join(',')+'}').join(',\n')}
};
int main(void){
    unsigned scenario=0,total=0;
    for(unsigned i=0;i<sizeof cases/sizeof cases[0];++i){
        const unsigned *row=cases[i];
        if(row[1]) { visual_reset(); ++scenario; }
        for(unsigned j=0;j<row[0];++j){
            unsigned actual=visual_scan(row[2],!row[5],row[6]);
            ++total;
            if ((row[5] || row[6]) && (visual_scan(row[2],1,0) || status!=row[4])) return 4;
            if(actual!=row[3] || status!=row[4]){
                fprintf(stderr,"Mismatch case %u scan %u: expected %u/%u got %u/%u\\n",scenario,scans,row[3],row[4],actual,(unsigned)status);
                return 1;
            }
        }
    }
    visual_reset();
    if(visual_scan(255,0,0)||status!=7||visual_scan(255,1,0)||status!=7)return 2;
    visual_reset();
    if(visual_scan(255,1,1)||status!=2||visual_scan(255,1,0)||status!=2)return 3;
    printf("PASS %u cases, %u samples, guard and stop latches\\n",scenario,total);
    return 0;
}
`
 return {source,results}
}
function vcFiles(p,r=vcRecipe(p),bytes=null){
 const tests=vcVectors(p.proCell.spec,r)
 const files={'build.c':r.source,'Replay.c':tests.source,
  'Expected.csv':csvTable([['Scenario','Samples','Model outcome'],...tests.results]),
  'Instructions.csv':csvTable([['ID','Block','Type','Next','A','B','Ticks or lane','Mask','Value','Demand'],...r.map]),
  'Signal map.csv':csvTable([['Bank','Logical bit','RAM bit','Meaning','Asserted level'],...r.config.pinsIn.map((bit,i)=>['Inputs',i,bit,p.proCell.spec.inputs[i]?.name||'Unused',r.config.inputs&1<<i?'Low':'High']),...r.config.pinsOut.map((bit,i)=>['Requests',i,bit,i<p.axes?ucAxis[i]+' motion':p.proCell.spec.devices[i-p.axes]?.name||'Unused','High'])]),
  'Travel.csv':csvTable([['Axis','Minimum mm','Maximum mm','Travel mm'],...r.travel]),
  'Configuration.json':JSON.stringify({board:p.board,key:r.key,config:r.config,flow:r.flow,station:p.proCell.spec},null,2),
  'Read me.txt':[vcScope,'Signal map.csv describes logical RAM bits only. Demand and position are separate. An axis bit does not contain move direction, step rate or distance.','Target '+p.board+' · '+r.mcu+' · '+r.key,
  'Desktop parity test (from this directory)','cc -std=c99 -Wall -Werror Replay.c -o replay','Run replay. It compares virtual demand and terminal states for four histories. Expected.csv contains model outcomes, including expected faults.',
  'Target analysis build',mtTool(p.board)+'-gcc '+mtArguments(r).join(' '),
  'Import build.elf in the visual compiler. A matching marker is a consistency check only. Static memory plus configured reserves excludes measured stack usage and execution time.',
  'The harness assumes initialized RAM. Supply a raw sample, guard closed and stop flags, then set visual_pending once per 10 ms. Read visual_output and visual_state after it clears. State codes '+vcStates.map((x,i)=>i+' '+x).join(', ')+'.',
  'Travel bounds include all branches and loop iterations. Branch combinations are conservative. The C program implements timed requests. It does not track measured position or generate step pulses.'].join('\n')}
 if(r.target)files['analysis.ld']=mtLinkScript
 if(bytes){
  const {image,...report}=ebInspect(r,bytes)
  files['Memory.json']=JSON.stringify(report,null,2)
  if(report.fit)files['build.elf']=bytes
 }
 return files
}

function vcPanel(p,flow,root,back){
 const bridge=window.chrome?.webview
 let recipe,bytes,busy=false
 root.innerHTML=`<style>
 #vcPanel{max-width:1100px;margin:auto;color:#19344a}
 #vcPanel .vcCards{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:16px 0}
 .vcCards section{border:1px solid #cbdce5;border-radius:12px;padding:16px;background:#f4f9fb}
 .vcCards strong{display:block;font-size:18px;margin:6px 0}
 #vcPanel pre{max-height:220px;overflow:auto;background:#10283c;color:#e5f6ff;border-radius:10px;padding:15px}
 #vcPanel meter{display:block;width:100%;height:20px}
 #vcPanel td,#vcPanel th{padding:6px 14px;text-align:left}
 #vcPanel button{display:inline-block;width:auto}
 </style><div class="spread"><h3>Visual firmware compiler</h3><button id="vcBack">← Return to flow</button></div>
 <p>${vcScope}</p><p id="vcError" role="alert" style="color:#a43720"></p><div id="vcBody" hidden>
 <div class="vcCards" id="vcStats"></div>
 <div class="row"><button id="vcBuild">Compile on Windows</button><button id="vcImport">Inspect ELF</button><input id="vcFile" type="file" accept=".elf" hidden><button id="vcZip">Export build ZIP</button></div>
 <p id="vcInfo" role="status"></p><div class="vcCards" id="vcMemory"></div>
 <p>Export now to keep the inspection. Returning to the flow clears the linked image. The engineering handoff includes source and replay for the applied flow.</p>
 <h3>Expected replay outcomes</h3>
 <p>These results come from the visual model. Compile Replay.c on a desktop to compare the C implementation scan by scan. A matching fault is an expected test outcome.</p>
 <table><thead><tr><th>Inputs</th><th>Scans</th><th>Model outcome</th></tr></thead><tbody id="vcCases"></tbody></table>
 <details><summary>Generated C99 source</summary><pre id="vcCode"></pre></details></div>`
 const el=k=>root.querySelector('#vc'+k)
 function error(e){el('Error').textContent=e?.message||''}
 el('Back').onclick=()=>{if(!busy)back()}
 try{
  recipe=vcRecipe(p,flow)
  const {config,key,source,map,travel,mcu}=recipe
  el('Stats').innerHTML=`<section>Controller<strong>${esc(config.board)}</strong>${mcu} · ${key}</section>
  <section>Virtual program<strong>${map.length} instructions</strong>10 ms scans · ${source.length} source bytes</section>
  <section>All-path travel bounds<strong>${travel.map(([axis,lo,hi,limit])=>axis+' '+lo+'–'+hi+' / '+limit).join(' · ')}</strong>Millimetres · conservative</section>`
  el('Cases').innerHTML=vcVectors(p.proCell.spec,recipe).results.map(row=>'<tr>'+row.map(value=>'<td>'+esc(value)+'</td>').join('')+'</tr>').join('')
  el('Code').textContent=source
  el('Build').disabled=!bridge
  el('Info').textContent=bridge?'Select a trusted local '+mtTool(p.board)+'-gcc.exe when prompted.':'Use the Windows app for local compilation, or export and follow Read me.txt with '+mtTool(p.board)+'-gcc.'
  el('Body').hidden=false
 }catch(e){error(e);return}
 function lock(on){
  busy=on
  for(const k of ['Back','Build','Import','Zip'])el(k).disabled=on||k==='Build'&&!bridge
  if(on){bytes=null;el('Memory').innerHTML='';error(null)}
 }
 function inspect(data){
  const report=ebInspect(recipe,data)
  function card(name,used,total,reserve,remaining){
   const gap=total-reserve-remaining-used
   const balance=remaining<0?Math.abs(remaining)+' B over budget':remaining+' B free'
   return `<section>${name} · ${total} B<strong>${used} B linked</strong><meter min="0" max="${total}" value="${total-remaining}"></meter>${reserve} B ${name==='Flash'?'boot':'stack'} reserve${gap?' · '+gap+' B gaps':''} · ${balance}</section>`
  }
  bytes=data
  el('Memory').innerHTML=card('Flash',report.flash,recipe.flash,recipe.config.boot,report.spare)+card('Static RAM',report.ram,recipe.ram,recipe.config.stack,report.free)
  el('Info').textContent=report.fit?'Fits configured memory budgets · CRC '+report.crc+'. Stack usage and timing remain unmeasured.':'Budget exceeded. Only the source and inspection report will be exported.'
 }
 el('Import').onclick=()=>el('File').click()
 el('File').onchange=async()=>{
  const file=el('File').files[0]
  if(!file||busy)return
  lock(true);el('Info').textContent=''
  try{
   if(file.size>65536)throw Error('Select an ELF up to 64 KiB.')
   inspect(new Uint8Array(await file.arrayBuffer()))
  }catch(e){error(e)}finally{el('File').value='';lock(false)}
 }
 el('Build').onclick=()=>{
  if(busy||!bridge)return
  const id=crypto.randomUUID()
  lock(true);el('Info').textContent='Waiting for compiler…'
  function receive(e){
   if(e.data?.avrBuild!==id)return
   bridge.removeEventListener('message',receive)
   if(!root.isConnected)return
   el('Info').textContent=''
   try{
    if(e.data.error)throw Error(e.data.error)
    inspect(Uint8Array.from(atob(e.data.elf),ch=>ch.charCodeAt(0)))
   }catch(err){error(err)}finally{lock(false)}
  }
  bridge.addEventListener('message',receive)
  try{bridge.postMessage('avrbuild:'+JSON.stringify({id,mcu:recipe.mcu,opt:recipe.config.opt,source:recipe.source}))}
  catch(e){bridge.removeEventListener('message',receive);lock(false);el('Info').textContent='';error(e)}
 }
 el('Zip').onclick=()=>safe(()=>download('Visual-'+recipe.key+'.zip',engineeringZip(vcFiles(p,recipe,bytes)),'application/zip'))
}

