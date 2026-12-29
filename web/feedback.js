// 50 ms virtual scans. Sample the plant, check interlocks, then command one interval.
const fbcOps=['Impression','Crease','Fold','Apply label','Press','Inspect','Dwell','Push']
const fbcRecipes=[['Sheet printing',0,5],['Carton finishing',1,2,4],['Label application',3,4,5],['Binding',4,6,5],['Sheet stacking',7]]
const fbcFields=[
 ['batch','Pieces',1,10],['speed','Feed · mm/s',1,500],['mark','Mark starts · mm',1,1000],
 ['width','Mark width · mm',1,100],['filter','Stable scans',1,10],['stroke','Stroke · scans',1,40],
 ['timeout','Wait limit · scans',1,300],['out','Exit past mark · mm',1,500]
]
const fbcCases=[
 ['Normal batch','Complete'],['Empty feeder','Stock timeout'],['Missing mark','Registration timeout'],
 ['Mark stuck on','Mark high at home'],['Clamp jammed','Clamp timeout'],['Guard opened','Guard interlock'],
 ['Air pressure lost','Pressure interlock'],['Clamp feedback lost','Clamp interlock'],['Return jammed','Return timeout'],
 ['Exit sensor lost','Exit timeout'],['Exit stuck on','Exit high at home'],['Emergency stop','Stop request'],
 ['Conflicting switches','End switch conflict']
]
const fbcScope='Offline sheet model · 50 ms per scan · ideal stops. Verify real sensors, valves and guarding independently. No hardware commands.'
function fbcDefault(index=0,a=null){
 const recipe=fbcRecipes[index]
 return {batch:a?.batch??3,speed:100,mark:a?a.feed*10:120,width:15,filter:2,stroke:a?a.stroke*2:6,timeout:80,out:a?a.exit*10:80,
  steps:recipe.slice(1).map(op=>({op,ticks:a?a.dwell*2:8}))}
}
function fbcClean(raw){
 const v={}
 for(const [k,label,lo,hi] of fbcFields){
  const n=raw?.[k]
  if(!Number.isInteger(n)||n<lo||n>hi)throw Error(label+' requires a whole number from '+lo+' to '+hi+'.')
  v[k]=n
 }
 if(!Array.isArray(raw.steps)||!raw.steps.length||raw.steps.length>8)throw Error('Use one to eight work steps.')
 v.steps=raw.steps.map(s=>{
  if(!Number.isInteger(s?.op)||!fbcOps[s.op]||!Number.isInteger(s.ticks)||s.ticks<1||s.ticks>100)throw Error('Choose an operation and 1–100 scans per step.')
  return {op:s.op,ticks:s.ticks}
 })
 return v
}
function fbcRun(raw,fault=0){
 const v=fbcClean(raw)
 if(!Number.isInteger(fault)||!fbcCases[fault])throw Error('Select a virtual test.')
 const frames=[]
 const interruptAt=Math.floor(v.steps.reduce((n,s)=>n+s.ticks,0)/2)
 let count=0
 function finish(result){return {result,count,frames,ms:frames.length*50}}
 while(count<v.batch){
  let phase='Load',age=0,pos=0,stroke=0,stable=0,step=0,elapsed=0
  // Transport is in twentieths of a millimetre, avoiding accumulated roundoff.
  for(;;){
   const work=phase==='Work',release=phase==='Release'
   const trip=work&&elapsed===interruptAt
   const inputs={
    Stock:fault!==1&&(phase!=='Load'||age>=2),Mark:fault===3||fault!==2&&pos>=20*v.mark&&pos<20*(v.mark+v.width),
    Home:stroke===0||fault===12,Clamped:stroke===v.stroke&&!(trip&&fault===7),
    Guard:!(trip&&fault===5),Air:!(trip&&fault===6),Stop:trip&&fault===11,
    Exit:fault===10||fault!==9&&pos>=20*(v.mark+v.out)
   }
   const f={ms:frames.length*50,piece:count+1,phase,mm:pos/20,stroke,inputs,outputs:[],step:work?step+1:0,stable:0}
   frames.push(f)
   function stop(reason){f.outputs=[];f.alarm=reason;return finish(reason)}
   if(inputs.Stop)return stop('Stop request')
   if(!inputs.Guard)return stop('Guard interlock')
   if(!inputs.Air)return stop('Pressure interlock')
   if(inputs.Home&&inputs.Clamped)return stop('End switch conflict')
   if(work&&!inputs.Clamped)return stop('Clamp interlock')
   if(phase==='Load'&&inputs.Mark)return stop('Mark high at home')
   if(phase!=='Eject'&&inputs.Exit)return stop(phase==='Load'?'Exit high at home':'Exit before ejection')
   if((phase==='Feed'||phase==='Eject')&&!inputs.Home)return stop('Transport interlock')
   const ready={Load:inputs.Stock,Feed:inputs.Mark,Clamp:inputs.Clamped,Release:inputs.Home,Eject:inputs.Exit}
   stable=ready[phase]?stable+1:0
   f.stable=stable
   if(!work&&stable>=v.filter){
    if(phase==='Eject'){count++;f.accepted=true;break}
    phase={Load:'Feed',Feed:'Clamp',Clamp:'Work',Release:'Eject'}[phase]
    age=0;stable=0
    if(phase==='Work')f.outputs.push('Clamp')
    continue
   }
   if(!work&&age>=v.timeout)return stop(({Load:'Stock',Feed:'Registration',Clamp:'Clamp',Release:'Return',Eject:'Exit'})[phase]+' timeout')
   age++
   if(phase==='Feed'||phase==='Eject'){
    if(phase==='Eject'&&inputs.Exit)continue
    f.outputs.push('Conveyor');pos+=v.speed
   }else if(phase==='Clamp'){
    f.outputs.push('Clamp')
    if(fault!==4)stroke=Math.min(v.stroke,stroke+1)
   }else if(work){
    elapsed++
    const s=v.steps[step]
    f.outputs.push('Clamp')
    if(fbcOps[s.op]!=='Dwell')f.outputs.push(fbcOps[s.op])
    if(age===s.ticks){
     age=0
     if(++step===v.steps.length)phase='Release'
    }
   }else if(release&&fault!==8)stroke=Math.max(0,stroke-1)
   else if(phase==='Load')f.outputs.push('Feeder')
  }
 }
 return finish('Complete')
}
function fbcTests(v){
 const tests=[]
 for(const [i,[name,expected]] of fbcCases.entries()){
  const r=fbcRun(v,i)
  const target=i===2&&Math.ceil(20*(v.mark+v.out)/v.speed)<=v.timeout?'Exit before ejection':expected
  tests.push({name,expected:target,result:r.result,ms:r.ms,count:r.count,
   pass:(!i||tests[0].pass)&&r.result===target&&!r.frames.at(-1).outputs.length&&r.count===(i?0:v.batch)})
 }
 return tests
}
function fbcActive(f){return Object.keys(f.inputs).filter(k=>f.inputs[k])}
function fbcRows(tests){return tests.map(t=>[t.name,t.expected,t.result,t.count,t.ms,t.pass?'Expected':'Review'])}
const fbcHeaders=['Case','Expected','Observed','Pieces','Time · ms','Result']
function fbcFiles(v,fault=0){
 const r=fbcRun(v,fault)
 return {'Recipe.json':JSON.stringify({format:'Omega sensor cycle 1',recipe:fbcClean(v)},null,2),
  'Checks.csv':csvTable([fbcHeaders,...fbcRows(fbcTests(v))]),
  'Scans.csv':csvTable([['Start ms','Piece','Phase','Step','mm','Stroke scans','Stable scans','Inputs','Outputs','Accepted','Alarm'],...r.frames.map(f=>[f.ms,f.piece,f.phase,f.step,f.mm,f.stroke,f.stable,fbcActive(f).join(' | '),f.outputs.join(' | '),+!!f.accepted,f.alarm||''])]),
  'Readme.txt':[fbcScope,fbcCases[fault][0],r.result,r.count+' pieces in '+r.ms+' ms','Samples precede output changes. Only the normal recipe is applied to the project.'].join('\n')}
}
function fbcView(){
 return `<section class="panel" id="fbHome">
 <div class="spread"><h2>Sensor cycles</h2><div class="row"><button id="fbImport">Import recipe</button><button id="fbApply">Apply recipe</button><button class="primary" id="fbExport">Export checks ZIP</button></div></div>
 <p>${fbcScope}</p>
 <div id="fbGrid"><div>
 <h3>Station setup</h3>
 <div class="row"><select id="fbPreset" aria-label="Station preset">${fbcRecipes.map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select><button id="fbLoad">Load preset</button></div>
 <div class="vtcFields">${fbcFields.map(([k,label,min,max])=>'<label>'+label+'<input id="fb'+k+'" type="number" min="'+min+'" max="'+max+'"></label>').join('')}</div>
 <p id="fbHint"></p>
 <div class="spread"><h3>Work under clamp</h3><button id="fbAdd">+ Step</button></div>
 <small>Choose the operation and duration in scans.</small><div id="fbSteps"></div>
 </div><div>
 <div class="spread"><h3>Virtual station</h3><select aria-label="Sensor scenario" id="fbFault">${fbcCases.map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select></div>
 <div id="fbResult" role="status"></div>
 <div id="fbTrack"></div>
 <input type="range" min="0" id="fbSeek" aria-label="Scan position">
 <div class="row"><button id="fbPlay" class="primary">Play</button><button id="fbNext">Step</button><button id="fbEnd">Last scan</button><button id="fbReset">Reset</button><b id="fbClock"></b></div>
 <div id="fbBits"></div>
 <p>Guard, pressure, clamp feedback and stop faults occur halfway through work on the first piece. Feed stops after consecutive mark samples. The clamp must extend before work and return home before ejection. The counter advances only on a confirmed exit.</p>
 </div></div>
 <div class="spread"><h3>Interlock checks</h3><button id="fbCheck">Test all cases</button></div>
 <div id="fbTable"></div><p>Apply saves the recipe in your draft. Save the project to keep it. Faults affect the preview and exported trace only.</p></section>`
}
function startFeedback(){
 const el=k=>$('#fb'+k)
 let steps,v,run,index=0,timer
 function pause(){clearInterval(timer);timer=null;el('Play').textContent='Play'}
 function show(i){
  index=Math.min(i,run.frames.length-1)
  const f=run.frames[index],end=v.mark+v.out
  const at=x=>40+510*x/Math.max(end,f.mm)
  const x=at(f.mm),mark=at(v.mark)
  el('Seek').value=index
  el('Clock').textContent=f.ms+' ms · Piece '+f.piece+' · '+f.phase+(f.step?' '+f.step:'')
  el('Track').innerHTML=`<svg viewBox="0 0 600 188" role="img" aria-label="Sheet travel and clamp position">
   <rect width="600" height="188" fill="#10283d" rx="10"/>
   <g font-family="system-ui" font-size="13" fill="#dbeafa">
   <text x="22" y="26">FEED</text><text x="300" y="26" text-anchor="middle">MARK · ${v.mark} mm</text><text x="575" y="26" text-anchor="end">EXIT · ${end} mm</text>
   <rect x="20" y="118" width="560" height="21" rx="9" fill="#45627a"/>
   ${Array.from({length:18},(_,j)=>'<circle cx="'+(35+j*31)+'" cy="128" r="7" fill="#112d42"/>').join('')}
   <rect x="${mark}" y="47" width="${Math.max(2,at(Math.min(end,v.mark+v.width))-mark)}" height="72" fill="#f7b857" opacity=".25"/>
   <path d="M${mark} 45v74 M550 45v74" stroke="#ffcb72" stroke-width="2" stroke-dasharray="5 3"/>
   ${f.inputs.Stock?'<rect x="'+(x-36)+'" y="105" width="36" height="12" rx="2" fill="#51e6ca"/>':''}
   <g transform="translate(${mark} ${f.stroke/v.stroke*38})"><rect x="-6" y="39" width="12" height="25" fill="#a1bacc"/><rect x="-21" y="59" width="42" height="8" fill="#f7b857"/></g>
   <text x="22" y="167">${f.mm} mm · ${f.step?'Step '+f.step+' of '+v.steps.length:f.stable+' / '+v.filter+' stable samples'}</text>
   <text x="576" y="167" text-anchor="end" fill="${f.alarm?'#ffa2a2':'#51e6ca'}">${f.alarm||f.outputs.join(' + ')||(f.accepted?'Accepted':'Outputs off')}</text></g></svg>`
  el('Bits').innerHTML='<h4>Sensor inputs</h4>'+Object.entries(f.inputs).map(([name,on])=>'<span class="'+(on?'on':'')+'">'+name+' '+(on?'1':'0')+'</span>').join('')+'<h4>Actuator outputs</h4>'+f.outputs.map(name=>'<span class="on">'+name+'</span>').join('')+(!f.outputs.length?'All off':'')
  if(index===run.frames.length-1)pause()
 }
 function refresh(){
  pause()
  el('Table').textContent=''
  run=null
  try{
   v=fbcClean({...Object.fromEntries(fbcFields.map(([k])=>[k,el(k).valueAsNumber])),steps})
   run=fbcRun(v,+el('Fault').value)
   el('Seek').max=run.frames.length-1
   const samples=Math.ceil(20*(v.mark+v.width)/v.speed)-Math.ceil(20*v.mark/v.speed)
   el('Hint').textContent=samples+' possible mark samples at this speed. '+(samples<v.filter?'Slow the feed or widen the mark.':'One scan lasts 50 ms.')
   el('Result').textContent=['Batch preview',run.result,run.count+' / '+v.batch+' pieces',run.ms/1000+' s'].join(' · ')
   show(0)
  }catch(e){
   for(const k of ['Track','Clock','Hint','Bits'])el(k).textContent=''
   el('Result').textContent=e.message
  }
  el('Result').classList.toggle('warn',run?.result!=='Complete')
  for(const k of ['Play','Next','End','Reset','Apply','Check','Export','Seek'])el(k).disabled=!run
 }
 function drawSteps(){
  el('Steps').innerHTML=steps.map((s,i)=>`<div class="fbStep"><select aria-label="Operation ${i+1}">${fbcOps.map((op,j)=>'<option value="'+j+'" '+(s.op===j?'selected':'')+'>'+op+'</option>').join('')}</select>
   <input aria-label="Scans ${i+1}" type="number" min="1" max="100" value="${Number.isFinite(s.ticks)?s.ticks:''}">
   <button aria-label="Move step ${i+1} up" ${i?'':'disabled'}>↑</button><button aria-label="Remove step ${i+1}" ${steps.length===1?'disabled':''}>×</button></div>`).join('')
  Array.from(el('Steps').children).forEach((row,i)=>{
   const [op,n,up,remove]=row.children
   op.onchange=()=>{steps[i].op=+op.value;refresh()}
   n.oninput=()=>{steps[i].ticks=n.valueAsNumber;refresh()}
   up.onclick=()=>{[steps[i-1],steps[i]]=[steps[i],steps[i-1]];drawSteps()}
   remove.onclick=()=>{steps.splice(i,1);drawSteps()}
  })
  el('Add').disabled=steps.length>=8
  refresh()
 }
 function load(raw){
  const recipe=fbcClean(raw)
  for(const [k] of fbcFields)el(k).value=recipe[k]
  steps=recipe.steps
  el('Fault').value=0
  drawSteps()
 }
 el('Load').onclick=()=>load(fbcDefault(+el('Preset').value))
 el('Add').onclick=()=>{steps.push({op:6,ticks:5});drawSteps()}
 for(const [k] of fbcFields)el(k).oninput=refresh
 el('Fault').onchange=refresh
 el('Seek').oninput=()=>{pause();show(+el('Seek').value)}
 el('Play').onclick=()=>{
  if(timer)return pause()
  if(index===run.frames.length-1)show(0)
  timer=setInterval(()=>show(index+1),50)
  el('Play').textContent='Pause'
 }
 el('Next').onclick=()=>{pause();show(index+1)}
 el('End').onclick=()=>{pause();show(run.frames.length-1)}
 el('Reset').onclick=()=>{pause();show(0)}
 el('Check').onclick=()=>{
  pause()
  const tests=fbcTests(v)
  el('Table').innerHTML='<p>'+tests.filter(t=>t.pass).length+' / '+tests.length+' expected outcomes. Resolve normal batch issues first.</p>'+assistTable(fbcHeaders,fbcRows(tests))
 }
 el('Apply').onclick=()=>safe(()=>{job=validate({...job,feedback:v});markDirty();toast('Recipe applied. Save your project.')})
 el('Export').onclick=()=>safe(()=>download('Sensor-cycles.zip',engineeringZip(fbcFiles(v,+el('Fault').value)),'application/zip'))
 el('Import').onclick=()=>pick('.json',s=>{
  const d=JSON.parse(s)
  if(d.format!=='Omega sensor cycle 1')throw Error('Choose Recipe.json from a sensor report.')
  load(d.recipe)
 })
 linkCleanup=()=>{pause();linkCleanup=()=>{}}
 const preset=job.automation?.index===3?4:job.automation?.index??({PKG:1,LBL:2,BND:3}[byID(job.id).g]||0)
 el('Preset').value=preset
 load(job.feedback||fbcDefault(preset,job.automation))
}
