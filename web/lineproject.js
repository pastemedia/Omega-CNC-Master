// The ladder grants one ready station at a time. Its Q bits are permissions,
// separate from the sequence controller's timed requests on the same channel numbers.
function lpLogic(parts){
 const rungs=[],widgets=[]
 for(let n=0;n<4;n++)rungs.push({out:'M'+n,branches:[['I'+(2*n)],['I'+(2*n+1)]],preset:1,reset:''})
 for(const s of parts){
  const terms=['I'+s.input,'!I'+(s.input^1)]
  for(let n=0;n<4;n++)if(n!==Math.floor(s.input/2))terms.push('!M'+n)
  rungs.push({out:'Q'+s.out,branches:[terms],preset:1,reset:''})
  widgets.push({tag:'I'+s.input,label:s.name+' ready',wide:false},{tag:'Q'+s.out,label:s.name+' permit',wide:false})
 }
 const logic={rungs,widgets}
 checkPLC(logic)
 return logic
}
function lpTable(logic,parts){
 const scan=newScan(),table=[]
 for(let mask=0;mask<256;mask++){
  plcInputs.forEach((k,i)=>scan.bits[k]=!!(mask&1<<i))
  scanPLC(logic,scan)
  const actual=plcCoils.reduce((n,k,i)=>n|(+scan.bits[k]<<i),0)
  const station=parts.find(s=>mask===(1<<s.input))
  if(actual!==(station?1<<station.out:0))throw Error('Unexpected PLC permission for input mask '+mask)
  table.push(actual)
 }
 return table
}
const lpFaults=[...asmFaults,'Conflicting sensors']
function lpRun(model,fault=0,target=0){
 const {parts,v,table}=model
 if(!Number.isInteger(fault)||!lpFaults[fault])throw Error('Choose a commissioning test.')
 let permit=0
 return asmRun(parts,v,fault===5?0:fault,target,(raw,i,scan,active)=>{
  const s=parts[i]
  if(fault===5&&target===i&&active)raw|=1<<((s.input+1)%8)
  // Sample the ladder every 100 ms. A raw loss or conflict inhibits immediately.
  if((scan-1)*v.period%100===0)permit=table[raw]
  const accepted=raw===(1<<s.input)&&permit===(1<<s.out)?raw:0
  return {raw,permit,accepted}
 })
}
function lpModel(p,raw){
 const parts=asmClean(raw),v=asmProgram(p.board,parts),logic=lpLogic(parts)
 const hmi=hmiTemplate(logic,'project'),issues=hmiIssues(logic,hmi)
 if(issues.length)throw Error(issues[0])
 const model={parts,v,logic,hmi,table:lpTable(logic,parts),checks:[]}
 function test(i,fault,expected){
  const r=lpRun(model,fault,i)
  model.checks.push([fault?i+1+' '+parts[i].name:'Line',lpFaults[fault],expected,r.result,r.frames.length])
 }
 test(0,0,'Complete')
 parts.forEach((s,i)=>['Timeout','Lost input','Short stroke','Stop','Lost input'].forEach((expected,j)=>test(i,j+1,expected)))
 model.pass=model.checks.every(row=>row[2]===row[3])
 const embedded={...(p.embedded?.board===p.board?p.embedded:ebDefault(p)),studio:true}
 delete embedded.elf
 model.project=validate({...p,...logic,hmi,assembly:parts,sequenceCore:v,embedded})
 model.recipe=ebRecipe(model.project,embedded)
 return model
}
function lpFiles(model,fault=0,target=0){
 if(!model.pass)throw Error('Resolve commissioning failures before exporting the machine package.')
 const {project:p,parts,table,checks,logic,hmi,recipe}=model
 const r=lpRun(model,fault,target),keys=Object.keys(r.frames[0])
 const files={},json=x=>JSON.stringify(x,null,2)
 function include(folder,entries){for(const [name,value] of Object.entries(entries))files[folder+'/'+name]=value}
 include('Assembly',asmFiles(p,parts))
 include('Firmware',ebFiles(p,p.embedded))
 include('Automation',{'Logic.st':plcST(logic),'Ladder.json':json(logic),'Panel.json':json(hmi),
  'Permissions.csv':csvTable([['Ready mask','PLC grant mask'],...table.map((q,i)=>[i,q])])})
 files['Report.html']=lpReport(model,r)
 include('Commissioning',{...lpReplay(model),'Checks.csv':csvTable([['Station','Scenario','Expected','Observed','Scans'],...checks]),
  'Trace.csv':csvTable([keys,...r.frames.map(f=>keys.map(k=>f[k]))])})
 files['Machine.ocnc']=json({version:7,project:p})
 files['Start here.txt']=[p.name+' · '+p.id,p.board+' · '+recipe.key,asmScope,
  'Open Report.html for the printable schedule. In Commissioning run cc -std=c99 -Wall -Werror Compare.c -o compare then ./compare < Inputs.txt for the integrated desktop replay.',
  'Open Machine.ocnc in Omega CNC Studio 9.0. Assembly contains the component list, logical wiring and standalone sequence tests.',
  'Automation contains the project ladder, Structured Text training model, HMI pages and all 256 input cases.',
  'Firmware contains the memory-only build profile, generated source, pin review and replay instructions.',
  'Commissioning combines the two models. Selected test: '+lpFaults[fault]+' · station '+(target+1)+' · '+r.result,
  'The PLC samples every 100 ms. Exactly one mapped ready bit grants permission. The '+model.v.period+' ms sequence requires that grant and a matching current sensor. Loss or conflict immediately removes the accepted input.',
  'Trace masks: raw = sensors, permit = PLC grants, accepted = sequence inputs, request = timed outputs, output = after model limits.',
  'The bridge between PLC grants and firmware inputs exists in simulation only. Do not wire, flash or operate machinery from this package.'].join('\n')
 return files
}
function lpWorkspace(p,raw,selected,back){
 const model=lpModel(p,raw),{parts,v,checks,table,project,recipe}=model
 const parent=document.getElementById('amHome'),panel=document.createElement('section')
 const el=k=>document.getElementById('lp'+k)
 let cursor=0,run,timer=0,mask=0
 parent.hidden=true;panel.id='lpHome';parent.after(panel)
 const changed=['assembly','rungs','widgets','hmi','sequenceCore','embedded'].filter(k=>JSON.stringify(p[k])!==JSON.stringify(project[k]))
 const labels={assembly:'assembly',rungs:'PLC',widgets:'controls',hmi:'HMI',sequenceCore:'sequence',embedded:'firmware profile'}
 panel.innerHTML=`<div class="spread"><div><strong>Machine workspace</strong><p>${esc(p.name)} · ${esc(p.board)} · ${esc(recipe.key)}</p></div>
 <div class="row"><button id="lpEdit">Edit assembly</button><button id="lpExport">Engineering ZIP</button><button id="lpApply" class="primary">Apply integrated project</button></div></div>
 <div class="lpBanner"><div class="spread"><b>Assembly canvas</b><span>${parts.length} stations · PLC 100 ms · Firmware ${v.period} ms</span></div><div id="lpCanvas"></div>
 <div id="lpLive"></div><input type="range" min="0" id="lpSeek" aria-label="Integrated scan" value="0"></div>
 <div class="spread"><div class="row"><button id="lpStart">Reset</button><button id="lpPlay" class="primary">Play</button><button id="lpStep">Step</button><button id="lpEnd">End</button></div>
 <div class="row"><label>Test station<select id="lpTarget">${parts.map((s,i)=>'<option value="'+i+'">'+(i+1)+' · '+esc(s.name)+'</option>').join('')}</select></label>
 <label>Scenario<select id="lpFault">${lpFaults.map((x,i)=>'<option value="'+i+'">'+x+'</option>').join('')}</select></label></div></div>
 <div class="lpColumns"><div><h3>Operator panel test</h3><p>Toggle ready sensors independently of playback. Only one active input permits an output.</p>
 <div id="lpSwitches"></div><p id="lpPermit" role="status"></p></div>
 <div><h3>Controller configuration</h3><div id="lpConfig"></div>
 <p>PLC permissions and timed requests use separate virtual banks. The simulator connects them. No hardware writes.</p></div></div>
 <div id="lpReview" role="status"></div>
 <details><summary>Commissioning results</summary>${assistTable(['Station','Test','Expected','Observed','Scans'],checks)}</details>
 <details><summary>PLC networks and HMI pages</summary>${assistTable(['Output','Contacts · AND within each group'],model.logic.rungs.map(r=>[r.out,r.branches.map(b=>b.join(' · ')).join(' OR ')]))}
 ${assistTable(['Screen','Controls'],model.hmi.pages.map(page=>[page.name,page.slots.filter(Boolean).map(x=>x.tag+' '+x.label).join(' / ')]))}</details>
 <p>Changes from applied project · ${changed.map(k=>labels[k]).join(', ')||'None'}. Apply replaces these settings and clears compiled results. Save the project to retain changes.</p>`
 const cards=parts.map((s,i)=>{
  const b=document.createElement('button')
  b.innerHTML='<small>0'+(i+1)+'  ·  I'+s.input+' → Q'+s.out+'</small><strong>'+esc(s.name)+'</strong><span>'+esc(asmDrives[s.drive])+'</span><progress max="'+s.limit+'" value="0"></progress><span></span>'
  b.onclick=()=>{el('Target').value=i;reset()}
  el('Canvas').append(b)
  return b
 })
 el('Config').innerHTML=assistTable(['Station','Sensor','Interface','Hold'],parts.map((s,i)=>[s.name,asmSensors[s.sensor]+' · I'+s.input,asmInterfaces[s.drive]+' · Q'+s.out,v.steps[i].hold+' ms']))
 const switches=parts.map(s=>{
  const b=document.createElement('button')
  b.innerHTML='<strong>I'+s.input+'</strong> '+esc(s.name)+' <span>Q'+s.out+'</span>'
  b.onclick=()=>{mask^=1<<s.input;test()}
  el('Switches').append(b)
  return b
 })
 function test(){
  const q=table[mask]
  switches.forEach((b,i)=>{
   b.setAttribute('aria-pressed',!!(mask&1<<parts[i].input))
   b.lastElementChild.classList.toggle('lpOn',!!(q&1<<parts[i].out))
  })
  el('Permit').textContent=mask&&!q?'Multiple sensors · all permissions off':'PLC permission · '+vlMask(q,'Q')
 }
 const passed=checks.filter(row=>row[2]===row[3]).length
 el('Review').className=model.pass?'':'bad'
 el('Review').textContent=passed+' / '+checks.length+' scenario checks matched · 256 input combinations checked · '+model.hmi.pages.length+(model.hmi.pages.length===1?' HMI screen':' HMI screens')+(model.pass?'':' · Review travel limits in Edit assembly.')
 el('Apply').disabled=el('Export').disabled=!model.pass
 function pause(){clearInterval(timer);timer=0;el('Play').textContent='Play'}
 function draw(){
  const f=run.frames[cursor]
  cards.forEach((b,i)=>{
   const mm=i+1===f.module?f.mm:i+1<f.module?v.steps[i].hold*parts[i].speed/1000:0
   b.classList.toggle('lpRunning',i+1===f.module)
   b.setAttribute('aria-pressed',i===+el('Target').value)
   b.querySelector('progress').value=mm
   b.lastElementChild.textContent=mm+' / '+parts[i].limit+' mm'
  })
  el('Seek').value=cursor
  el('Live').textContent=f.ms+' ms · '+f.state+' · Sensors '+vlMask(f.raw,'I')+' · Permit '+vlMask(f.permit,'Q')+' · Accepted '+vlMask(f.accepted,'I')+' · Output '+vlMask(f.output,'Q')
  el('End').disabled=el('Step').disabled=cursor===run.frames.length-1
  if(el('End').disabled)pause()
 }
 function reset(){
  pause();run=lpRun(model,+el('Fault').value,+el('Target').value)
  cursor=0;el('Seek').max=run.frames.length-1;draw()
 }
 el('Target').value=selected
 el('Target').onchange=el('Fault').onchange=el('Start').onclick=reset
 el('Step').onclick=()=>{pause();cursor++;draw()}
 el('End').onclick=()=>{cursor=run.frames.length-1;draw()}
 el('Seek').oninput=()=>{pause();cursor=+el('Seek').value;draw()}
 el('Play').onclick=()=>{
  if(timer)return pause()
  if(cursor===run.frames.length-1)cursor=0
  el('Play').textContent='Pause'
  timer=setInterval(()=>{cursor++;draw()},40)
 }
 modal.addEventListener('close',pause,{once:true})
 el('Edit').onclick=()=>{
  pause();modal.removeEventListener('close',pause)
  const i=+el('Target').value
  panel.remove();parent.hidden=false;back(i)
 }
 el('Export').onclick=()=>safe(()=>download('Machine-engineering.zip',engineeringZip(lpFiles(model,+el('Fault').value,+el('Target').value)),'application/zip'))
 el('Apply').onclick=()=>safe(()=>{
  pause()
  if(!confirm('Replace the assembly, PLC, HMI, sequence and firmware profile? This clears the build draft and compiled result. Review other machine studies separately.'))return
  job=validate(project);markDirty();modal.close();editor();toast('Integrated project applied. Save the project to keep changes.')
 })
 test();reset()
}

// Independently derive one-hot permissions in C and compare the sampled handoff
// and sequence state against the traces from the project ladder.
function lpReplay(model){
 const rows=[]
 function record(fault,i){
  for(const f of lpRun(model,fault,i).frames){
   rows.push([f.scan,f.raw,f.stop,f.permit,f.accepted,f.request,f.pc,f.controller].join(' '))
  }
 }
 record(0,0)
 model.parts.forEach((_,i)=>{for(let fault=1;fault<lpFaults.length;fault++)record(fault,i)})
 const inputs=model.parts.map(s=>1<<s.input).join(', ')
 const outputs=model.parts.map(s=>1<<s.out).join(', ')
 const source=`/* Desktop model check only. No device transport or PLC runtime. */
#include <stdio.h>
#include "../Assembly/Sequence.c"
static const unsigned ready[] = {${inputs}};
static const unsigned grants[] = {${outputs}};
int main(void) {
    Omega m = {0};
    unsigned n, raw, stop, grant, accepted, request, pc, state, held = 0, lines = 0;
    for (;;) {
        int count = scanf("%u%u%u%u%u%u%u%u", &n,&raw,&stop,&grant,&accepted,&request,&pc,&state);
        if (count == EOF) break;
        if (count != 8 || n == 0) return 2;
        if (n == 1) { m = (Omega){0}; held = 0; }
        if (((n-1)*OMEGA_SCAN_MS)%100 == 0) {
            held = 0;
            for (unsigned i = 0; i < OMEGA_COUNT; i++)
                if (raw == ready[i]) held = grants[i];
        }
        if (m.pc >= OMEGA_COUNT) return 3;
        unsigned input = raw == ready[m.pc] && held == grants[m.pc] ? raw : 0;
        unsigned q = omega_scan(&m,input,1,stop,OMEGA_SCAN_MS);
        ++lines;
        if (grant != held || accepted != input || request != q || pc != m.pc || state != m.state) {
            fprintf(stderr,"Mismatch at row %u\\n",lines);
            return 1;
        }
    }
    if (lines != ${rows.length}u) return 4;
    printf("PASS ${model.checks.length} scenarios / %u scans\\n",lines);
    return 0;
}
`
 return {'Compare.c':source,'Inputs.txt':rows.join('\n')+'\n'}
}
function lpReport(model,r){
 const {project:p,checks,parts,v,recipe}=model
 const html=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const table=(head,rows)=>'<table><thead><tr>'+head.map(x=>'<th>'+html(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+html(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 return ['<!doctype html><html lang="en"><meta charset="utf-8"><title>Machine engineering report</title>',
 '<style>body{font:14px system-ui;color:#143149;max-width:960px;margin:32px auto;padding:1em}h2{color:#126859}table{width:100%;border-collapse:collapse}th,td{padding:6px;text-align:left;border-bottom:1px solid #c6d6df}tr{break-inside:avoid}h2{break-after:avoid}</style>',
 '<h1>'+html(p.name)+'</h1>',html(p.id+' · '+p.board+' · '+recipe.key),
 '<p>'+html(asmScope)+'</p><h2>Station schedule</h2>',
 table(['Station','Ready','Interface','Travel / limit','Speed','Hold'],parts.map((s,i)=>[s.name,'I'+s.input+' '+asmSensors[s.sensor],'Q'+s.out+' '+asmInterfaces[s.drive],s.travel+' / '+s.limit+' mm',s.speed+' mm/s',v.steps[i].hold+' ms'])),
 '<h2>Control model</h2><p>PLC period 100 ms · Sequence period '+v.period+' ms · 256 input combinations checked. Each station requires its own permission and matching sensor. The bridge runs in the simulator only.</p>',
 '<h2>Commissioning</h2><p>Selected trace · '+html(r.result)+' · '+r.frames.at(-1).ms+' ms</p>',
 table(['Station','Scenario','Expected','Observed','Scans'],checks),
 '<p>Review physical assignments, actuator sizing, safety functions and braking independently before any hardware work.</p></html>'].join('\n')
}
