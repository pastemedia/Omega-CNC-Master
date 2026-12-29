// A proposed pin schedule and a host-side replay. No GPIO driver or live inputs.
const ioHeader='dt_ms,input,guard,stop,output'
function ioSamples(text){
 if(typeof text!=='string'||text.length>125000)throw Error('Use a CSV up to 125,000 characters.')
 const [head,...lines]=text.trim().split(/\r?\n/)
 if(head!==ioHeader||!lines.length||lines.length>4010)throw Error('Use '+ioHeader+' followed by 1–4010 samples.')
 return lines.map((line,i)=>{
  const values=line.split(',')
  if(values.length!==5||values.some((x,j)=>!/^\d{1,5}$/.test(x.trim())||Number(x)>[65535,255,1,1,255][j])||!Number(values[0]))throw Error('Check CSV line '+(i+2)+' for elapsed ms, byte banks and binary flags.')
  return values.map(Number)
 })
}
function ioKey(p){
 return platformHash([p.id,p.machineModel,p.revision,p.board,p.controller,p.axes,p.ioMap,p.boardStudio,p.expansion,p.sequenceCore&&scClean(p.sequenceCore),p.embedded&&ebClean(p.embedded),p.firmware,p.preparation?.identity])
}
function ioClean(raw){
 if(!raw||typeof raw.board!=='string'||!Object.hasOwn(ebTargets,raw.board)||typeof raw.key!=='string'||!/^([a-f0-9]{8})$/.test(raw.key)||
    typeof raw.example!=='boolean'||!Array.isArray(raw.pins)||raw.pins.length!==16||raw.pins.some(x=>x!==''&&!platforms[raw.board][2].includes(x)))throw Error('Invalid controller integration plan.')
 ioSamples(raw.csv)
 return {board:raw.board,key:raw.key,example:raw.example,pins:raw.pins.slice(),csv:raw.csv}
}
function ioPack(bits,value){return bits.reduce((bank,bit,i)=>bank|((value>>i&1)<<bit),0)}
function ioExample(recipe,fault=0){
 const c=recipe.config
 return [ioHeader,...scTrace(recipe.v,fault).map(f=>[f.dt,ioPack(c.pinsIn,f.inputs^c.inputs),f.guard,f.stop,ioPack(c.pinsOut,f.q^c.outputs)].join(','))].join('\n')
}
function ioReplay(recipe,csv){
 const c=recipe.config,m=scReset()
 let time=0
 return ioSamples(csv).map(([dt,input,guard,stop,output],i)=>{
  const logical=c.pinsIn.reduce((mask,b,n)=>mask|((input>>b&1)<<n),0)^c.inputs
  const requested=scAdvance(recipe.v,m,logical,guard,stop,dt)
  const expected=ioPack(c.pinsOut,requested^c.outputs)
  const differences=c.pinsOut.flatMap((bit,n)=>(expected^output)&(1<<bit)?['Q'+n]:[])
  time+=dt
  return {scan:i+1,time,dt,input,guard,stop,output,expected,differences,state:m.state,pc:m.pc,cycle:m.cycle}
 })
}
function ioChannels(p,recipe,pins){
 const d=design(p),used=new Set([...d.pins,...(p.boardStudio?.reserved||[])])
 for(const pin of rbPins(p))used.add(pin)
 if(p.boardStudio?.integrated)for(const port of ibPorts(p,p.boardStudio.integrated))for(const pin of port.pins)used.add(pin)
 const avoid={
  [unoTarget]:['D11','D12'],'Nano Classic · ATmega328P':['D11','D12'],'Mega 2560':['D50','D51','D52','D53'],
  ESP32:['GPIO12'],STM32:['PB2']
 }
 for(const pin of avoid[p.board]||[])used.add(pin)
 const c=recipe.config
 return Array.from({length:16},(_,index)=>{
  const out=index>=8,n=index%8,tag=(out?'Q':'I')+n
  const stages=recipe.v.steps.filter(s=>(out?s.out:s.input)===n).map(s=>s.name)
  const options=d.pool.filter(pin=>!used.has(pin)&&(!out||!mbInputOnly(p.board,pin)))
  return {index,tag,stages,options,pin:pins[index],bit:(out?c.pinsOut:c.pinsIn)[n],active:(out?c.outputs:c.inputs)&1<<n?'Low':'High'}
 }).filter(x=>x.stages.length)
}
function ioSuggest(p,recipe){
 const pins=Array(16).fill(''),channels=ioChannels(p,recipe,pins)
 for(const ch of channels.sort((a,b)=>a.options.length-b.options.length))pins[ch.index]=ch.options.find(pin=>!pins.includes(pin))||''
 return pins
}
function ioReview(p,raw){
 const plan=ioClean(raw)
 if(plan.board!==p.board||plan.key!==ioKey(p))throw Error('Outdated controller study. Start a new comparison.')
 const recipe=ebRecipe(p,p.embedded||ebDefault(p)),issues=[]
 const channels=ioChannels(p,recipe,plan.pins),frames=ioReplay(recipe,plan.csv)
 const wrong=frames.filter(f=>f.differences.length),last=frames.at(-1)
 if(wrong.length){
  const first=wrong[0]
  const detail=first.differences.map(tag=>{
   const pin=channels.find(ch=>ch.tag===tag)?.pin
   const bit=recipe.config.pinsOut[Number(tag[1])]
   return tag+' (bit '+bit+(pin?', '+pin:'')+') expected '+(first.expected>>bit&1)+' observed '+(first.output>>bit&1)
  })
  issues.push('First at scan '+first.scan+' · '+detail.join(' · ')+'.')
 }
 if(last.state!==2)issues.push('Trace ends in '+scStates[last.state]+'. Check coverage and fault conditions.')
 const jitter=frames.filter(f=>f.dt!==recipe.v.period).length
 if(jitter)issues.push(jitter+' scan intervals differ from the configured '+recipe.v.period+' ms.')
 for(const ch of channels){
  if(!ch.pin)issues.push(ch.tag+' needs a free pin. Review the board or reduce the signal count.')
  else if(!ch.options.includes(ch.pin)||channels.some(x=>x.index!==ch.index&&x.pin===ch.pin))issues.push(ch.tag+' · '+ch.pin+' is reserved, shared or unsuitable.')
 }
 const observed=p.preparation?.identity?.trim().toUpperCase()
 if(observed){
  const [part,,sig]=chipProfiles[p.board]
  if(sig?observed.replace(/^0X/,'').replace(/[\s:-]/g,'')!==sig:observed!==part.toUpperCase())issues.push('Chip setup identity differs from the controller target.')
 }
 if(p.embedded?.elf){
  const linked=ebInspect(recipe,Uint8Array.from(atob(p.embedded.elf),c=>c.charCodeAt(0)))
  if(!linked.fit)issues.push('Linked firmware exceeds the selected memory budget.')
 }
 return {plan,recipe,channels,frames,issues,wrong,example:plan.example}
}
function ioFiles(p,raw){
 const r=ioReview(p,raw)
 const vectors=r.frames.map(f=>'    {'+[f.input,f.guard,f.stop,f.dt,f.expected,f.state,f.pc,f.cycle,f.output].join(',')+'}').join(',\n')
 const test=`/* Desktop model parity and captured bank check. No hardware transport. */
#define OMEGA_HOST
#include "build.c"
#include <stdio.h>
static const unsigned rows[][9] = {
${vectors}
};
int main(void) {
    int mismatches=0;
    for (unsigned i=0; i<sizeof(rows)/sizeof(rows[0]); ++i) {
        const unsigned *r=rows[i];
        unsigned result=omega_adapter((Sample){r[0],r[1],r[2],r[3]});
        if(result!=r[4] || machine.state!=r[5] || machine.pc!=r[6] || machine.cycle!=r[7]) {
            printf("Model disagreement at scan %u\\n",i+1);
            return 2;
        }
        if(result!=r[8]) {
            printf("Output mismatch at scan %u expected %u observed %u\\n",i+1,result,r[8]);
            ++mismatches;
        }
    }
    return mismatches ? 1 : 0;
}
`
 return {'build.c':r.recipe.source,'replay.c':test,'Samples.csv':r.plan.csv,
  'Pin study.csv':csvTable([['Tag','Bank bit','Active','Proposed pin','Stages'],...r.channels.map(ch=>[ch.tag,ch.bit,ch.active,ch.pin||'Unassigned',ch.stages.join(' / ')])]),
  'Results.csv':csvTable([['Scan','Elapsed ms','State','Expected bank','Observed bank','Different tags'],...r.frames.map(f=>[f.scan,f.time,scStates[f.state],f.expected,f.output,f.differences.join(' ')])]),
  'Review.json':JSON.stringify({target:p.board,part:r.recipe.profile.part,build:r.recipe.key,config:r.recipe.config,sequence:r.recipe.v,example:r.example,issues:r.issues},null,2),
  'Read me.txt':['Desktop replay only · '+p.board,r.example?'Generated samples':'Operator-supplied samples',...r.issues,
   'Compile replay.c alone with a desktop C99 compiler. Example command follows.','gcc -std=c99 -Wall -Werror replay.c -o replay',
   'Exit 0 means bank and model agreement, 1 means observed mismatch, 2 means model disagreement. Read Review.json for timing and mapping findings.',
   'Pins are proposals only. Verify board routing, boot straps, electrical isolation and independent safety circuits. Do not flash these files.'].join('\n')}
}
function ioView(){
 const links='<div class="row"><button onclick="tab=34;editor()">Sequence firmware</button><button onclick="tab=35;editor()">Firmware build</button><button onclick="tab=32;editor()">Board studio</button><button onclick="tab=44;editor()">Engineering workspace</button></div>'
 const head='<div class="spread"><h2>Controller integration</h2><strong>'+esc(job.board)+'</strong></div>'
 if(!Object.hasOwn(ebTargets,job.board))return '<div class="panel">'+head+'<p>Choose Uno R3, Nano Classic, Mega 2560, STM32, RP2040, Pico W or ESP32 in Electronics &amp; firmware to use bank replay.</p></div>'
 if(!job.sequenceCore)return '<div class="panel">'+head+'<p>Apply a sequence or create a two-stage training sequence to map inputs and outputs.</p><button class="primary" id="ioStarter">Create training sequence</button>'+links+'</div>'
 return `<section id="ioHome" class="panel">${head}${links}
 <p>Offline signal study. Confirm all routing, voltage levels, isolation and start-up behavior independently. Pin suggestions never change the machine wiring or drive GPIO.</p>
 <div id="ioTarget"></div><div id="ioBody">
 <div class="lkGrid"><div><div class="spread"><h3>1 · Assign proposed pins</h3><button id="ioSuggest">Suggest free pins</button></div>
 <div id="ioPins"></div><p>Only tags used by this sequence are listed. Check shared peripherals and boot pins against the board schematic.</p>
 <h3>2 · Select sample data</h3>
 <div class="row"><select id="ioScenario" aria-label="Training scenario">${scFaults.slice(0,7).map((s,i)=>'<option value="'+i+'">'+esc(s)+'</option>').join('')}</select><button id="ioGenerate">Generate example</button><button id="ioImport">Open sample CSV</button></div>
 <p>One row per scan from reset. Use elapsed milliseconds, decimal input bank, guard closed (0/1), stop requested (0/1) and observed output bank.</p>
 <textarea id="ioCsv" aria-label="Scan samples" maxlength="125000" rows="7" spellcheck="false"></textarea></div>
 <div><h3>3 · Compare controller response</h3><div id="ioStatus" aria-live="polite"></div>
 <div id="ioResults"></div></div></div>
 <div class="row"><button id="ioApply" class="primary">Apply integration study</button><button id="ioZip">Export C replay ZIP</button><small>Applied studies include all sample rows. Save the project before leaving.</small></div></div></section>`
}
function startIO(){
 const el=k=>$('#io'+k)
 if(el('Starter')){
  el('Starter').onclick=()=>safe(()=>{
   const v=scExample(job);v.steps=v.steps.slice(0,2)
   job=validate({...job,sequenceCore:scClean(v)});markDirty();editor()
  })
  return
 }
 if(!el('Home'))return
 const p=job,root=el('Home')
 let recipe
 try{
  recipe=ebRecipe(p,p.embedded||ebDefault(p))
 }catch(e){el('Body').hidden=true;el('Target').textContent=e.message;return}
 const key=ioKey(p),saved=p.ioStudy,stale=saved&&(saved.key!==key||saved.board!==p.board)
 const draft=saved&&!stale?ioClean(saved):{key,board:p.board,pins:ioSuggest(p,recipe),example:true,csv:ioExample(recipe)}
 el('Target').textContent=[recipe.profile.part,recipe.profile.volts+' V',recipe.v.period+' ms scan',recipe.v.watch+' ms watchdog',p.embedded?.elf?'Project ELF':p.embedded?'Applied configuration':'Default configuration','Build '+recipe.key].join(' · ')+(stale?' · Previous study outdated. Showing a new example.':'')
 if(stale&&saved.board===p.board){
  const reuse=document.createElement('button')
  reuse.textContent='Replay previous samples'
  reuse.onclick=()=>{draft.csv=saved.csv;draft.example=saved.example;el('Csv').value=draft.csv;render()}
  el('Target').append(' ',reuse)
 }
 el('Csv').value=draft.csv
 function pins(){
  el('Pins').innerHTML=ioChannels(p,recipe,draft.pins).map(ch=>'<label><b>'+ch.tag+' · bit '+ch.bit+' · '+ch.active+'</b><span>'+esc(ch.stages.join(', '))+'</span><select data-channel="'+ch.index+'" aria-label="'+ch.tag+' pin"><option value="">Unassigned</option>'+ch.options.map(pin=>'<option>'+esc(pin)+'</option>').join('')+'</select></label>').join('')
  for(const box of el('Pins').querySelectorAll('select')){
   const i=+box.dataset.channel
   box.value=draft.pins[i]
   box.onchange=()=>{draft.pins[i]=box.value;render()}
  }
 }
 function render(){
  el('Zip').disabled=el('Apply').disabled=true
  el('Results').innerHTML=''
  el('Status').className='dpHold'
  try{
   const r=ioReview(p,draft)
   el('Status').className=r.issues.length?'dpHold':'dpMatch'
   el('Status').innerHTML='<strong>'+(r.example?'Generated example':'Supplied trace')+' · '+r.frames.length+' scans · '+r.wrong.length+(r.wrong.length===1?' mismatch':' mismatches')+'</strong><p>Final state · '+esc(scStates[r.frames.at(-1).state])+'</p>'+r.issues.map(x=>'<p>'+esc(x)+'</p>').join('')
   const focus=r.wrong[0]||r.frames.find(f=>f.state>=3)
   const offset=focus?Math.max(0,focus.scan-4):0
   function page(start){
    const list=r.frames.slice(start,start+10)
    el('Results').innerHTML=assistTable(['Scan','ms','State','Expected','Observed','Tags'],list.map(f=>[f.scan,f.time,scStates[f.state],f.expected,f.output,f.differences.join(', ')||'—']))+
     '<div class="row"><button id="ioPrev">Previous</button><small>'+list[0].scan+'–'+list.at(-1).scan+' of '+r.frames.length+'</small><button id="ioNext">Next</button></div>'
    el('Results').querySelectorAll('tbody tr').forEach((row,i)=>row.classList.toggle('ioDiff',!!list[i].differences.length))
   el('Prev').disabled=!start;el('Next').disabled=start+10>=r.frames.length
    el('Prev').onclick=()=>page(Math.max(0,start-10));el('Next').onclick=()=>page(start+10)
   }
   page(offset)
   el('Zip').disabled=el('Apply').disabled=false
  }catch(e){el('Status').textContent=e.message}
 }
 el('Suggest').onclick=()=>{draft.pins=ioSuggest(p,recipe);pins();render()}
 el('Generate').onclick=()=>{draft.example=true;el('Csv').value=draft.csv=ioExample(recipe,+el('Scenario').value);render()}
 el('Csv').oninput=()=>{draft.example=false;draft.csv=el('Csv').value;render()}
 el('Import').onclick=()=>pick('.csv,.txt',s=>{
  if(!root.isConnected)return
  el('Csv').value=s;el('Csv').oninput()
 })
 el('Apply').onclick=()=>safe(()=>{
  job=validate({...job,ioStudy:ioClean(draft)});markDirty();toast('Study applied. Save the project.')
 })
 el('Zip').onclick=()=>safe(()=>download('Controller-replay.zip',engineeringZip(ioFiles(p,draft)),'application/zip'))
 pins();render()
}
