// Compose a new project from the machine brief. Never infer bench observations from defaults.
function cwSeed(p){
 const plan=freshDefault(p).plan
 if(p.board==='Pico W')Object.assign(plan,{form:'Assembled board',source:'Board or module clock',reset:'Onboard reset circuit'})
 return {board:p.board,plan,unit:'',identity:'',reserve:p.embedded.boot}
}
function cwCheck(p,c){
 if(c.board!==p.board)throw Error('Select the controller again.')
 const q=cleanPlan(c.plan),d=fdrProfile(p.board),mode=q.form==='Fresh chip'?'Fresh':'Update'
 const probe=probeChoices.indexOf(q.probe)
 if(!q.form||!q.source||!q.reset||!q.rail)throw Error('Complete the controller plan.')
 if(mode==='Fresh'&&['Pico W','ESP32'].includes(p.board))throw Error('Choose an assembled module or select a bare MCU profile.')
 if(!d.paths.includes(probe)||probe===1&&(q.form!=='Existing bootloader'||!c.reserve)||mode==='Fresh'&&probe===3)throw Error('Choose a programming interface compatible with this target and boot reserve.')
 if(mode==='Fresh'&&(q.source==='Board or module clock'||q.reset!=='External reset network')||d.avr&&q.source==='Internal oscillator')throw Error('Review clock and reset arrangements for this device.')
 for(const [k,n] of [['voltage',d.volts],['reference',d.volts],['clock',d.mhz],['expected',d.mhz]]){
  if(!/^\d+(\.\d+)?$/.test(q[k])||Number(q[k])!==n)throw Error(planLabels[k]+' must match the profile · '+n)
 }
 if(c.identity.trim()&&!firstIdentify(c.identity).includes(p.board))throw Error('Observed part or signature differs from the selected controller.')
 if(c.unit&&!/^[A-Za-z0-9][A-Za-z0-9._-]{0,47}$/.test(c.unit))throw Error('Use a unit ID starting with a letter or digit, up to 48 characters.')
 return fdrClean({board:p.board,mode,probe,unit:c.unit,identity:c.identity,reserve:c.reserve,volts:q.reference,clock:q.clock})
}
function cwCreate(draft,c,cycle){
 const result=setupMachineProject(draft),base=result.p,plan=cwCheck(base,c)
 const run=cyRun(base,cycle)
 const p=cyProject(base,run)
 p.embedded.boot=plan.reserve
 const recipeData=ebRecipe(p,p.embedded)
 p.preparation=cleanPrep({...blankPrep(),target:p.board,identity:plan.identity,revision:p.revision,build:recipeData.key,plan:c.plan})
 p.fresh=freshDefault(p)
 p.fresh.start={...firstDefault(p,p.fresh),unit:plan.unit,identity:plan.identity,build:recipeData.key}
 p.rehearsal=plan
 p.firstMotion=fmSeed(p)
 p.workspace=uwDefault()
 const next=validate(p),chip=freshReview(next,next.fresh)
 const checks=[...new Set([...result.checks,...chip.issues,...run.notes,...fmRun(next,next.firstMotion).issues])]
 return {...result,p:next,recipeData,checks,run,chip}
}
function cwFiles(result){
 const files=setupMachineFiles(result),p=result.p
 for(const [folder,group] of [['Fresh',freshFiles(p,p.fresh)],['Automation',cyFiles(p,result.run)],['First motion',fmFiles(p,p.firstMotion)],['Wiring',uxWiringFiles(p)],['Workspace',uxFiles(p)]]){
  for(const [name,data] of Object.entries(group))files[folder+'/'+name]=data
 }
 files['Read me.txt']+='\nReview Fresh/Startup review.csv, Automation/ and First motion/ before commissioning. Blank measurements are pending. The machine brief retains its original example timings. The applied program is in Controller.json.'
 files['Sequence.csv']=csvTable([['Stage','Action','Trigger','Permit','Virtual request','Hold ms','Timeout ms','Repeats','Alternate'],...p.sequenceCore.steps.map((s,i)=>[s.name,p.cycleStudio.actions[i].kind,'I'+s.input,vlLabel(s)[1],s.logic.kind==='Timer'?'None':'Q'+s.out,s.hold,s.timeout,s.logic.count,vlLabel(s)[3]])])
 return files
}
function cwField(k,label,value,choices){
 const attrs=' id="cw'+k+'"'
 const options=choices?.map(item=>{
  const [v,text]=Array.isArray(item)?item:[item,item]
  return '<option value="'+esc(String(v))+'" '+(v===value?'selected':'')+'>'+esc(String(text))+'</option>'
 }).join('')
 return '<label>'+label+(choices?'<select'+attrs+'>'+options+'</select>':'<input'+attrs+' type="'+(typeof value==='number'?'number" step="any':'text')+'" value="'+esc(String(value))+'">')+'</label>'
}
function cwTarget(page,p,c){
 const d=fdrProfile(p.board),q=c.plan
 const choices={...planOptions,probe:d.paths.map(i=>probeChoices[i])}
 if(['ESP32','Pico W'].includes(p.board))choices.form=['Assembled board']
 const keys=Object.keys(planLabels)
 page.innerHTML='<div class="swInfo"><b>'+esc(chipProfiles[p.board][0])+' · '+d.volts+' V · '+d.mhz+' MHz reference</b><p>'+esc(d.scope)+' · '+d.capacity+' bytes. Check the actual controller documentation. Leave unknown observations empty.</p></div><div class="swFields">'+
 keys.map(k=>cwField(k,planLabels[k],q[k],choices[k])).join('')+cwField('reserve','Boot reserve · bytes',c.reserve,d.reserves)+cwField('unit','Unit ID · optional',c.unit)+cwField('identity','Observed '+(d.avr?'signature':'part')+' · optional',c.identity)+'</div><p id="cwStatus" role="status"></p>'
 function update(){
  for(const k of keys)q[k]=$('#cw'+k).value
  c.reserve=+$('#cwreserve').value;c.unit=$('#cwunit').value.trim();c.identity=$('#cwidentity').value.trim()
  try{
   cwCheck(p,c)
   $('#cwStatus').textContent=(d.capacity-c.reserve)+' bytes available in the modeled application window. '+(c.identity?'Part matches the profile.':'Device identity pending.')+' No device connection.'
  }catch(e){$('#cwStatus').textContent=e.message}
 }
 page.querySelectorAll('input,select').forEach(x=>x.oninput=update)
 update()
}
function cwProgram(page,p,v){
 let i=0
 const el=k=>$('#cw'+k),bank=prefix=>Array.from({length:8},(_,n)=>[n,prefix+n])
 const permits=[[0,'None'],...bank('I').flatMap(([n,name])=>[[n+1,name+' high'],[-n-1,name+' low']])]
 const templates=[[-1,'Machine recipe'],...cyTemplates.map(([name],n)=>[n,name])]
 page.innerHTML='<div class="row">'+cwField('template','Load example',v.example??-1,templates)+'<button id="cwLoad">Replace stages</button></div><p>Virtual inputs and requests only. Timing uses 10 ms scans. Moves start from mid-travel. Axis distances and cylinder estimates stay in the simulation.</p><div class="cwGrid"><div><div id="cwStages"></div><div class="row"><button id="cwAdd">Add stage</button><button id="cwRemove">Remove</button></div></div><div id="cwEdit"></div></div><div class="swInfo" id="cwTest" role="status"></div>'
 function draw(){
  const {program:s,actions}=v,a=actions[i],step=s.steps[i],l=step.logic
  const stages=el('Stages')
  stages.replaceChildren(...s.steps.map((x,n)=>{
   const b=document.createElement('button')
   b.textContent=(n+1)+' · '+x.name
   b.setAttribute('aria-pressed',i===n)
   b.onclick=()=>{i=n;draw()}
   return b
  }))
  el('Remove').disabled=s.steps.length===1
  el('Add').disabled=s.steps.length>=16
  const bindings=[]
  function field(obj,k,title,options,id=k){
   bindings.push([obj,k,id])
   return cwField(id,title,obj[k],options)
  }
  let fields=field(step,'name','Stage name')+field(a,'kind','Action',cyKinds)+field(step,'input','Trigger',bank('I'))+field(l,'gate','Permit',permits)
  if(a.kind!=='Timer')fields+=field(step,'out','Request',bank('Q'))
  fields+=field(step,'hold','Active · ms')+field(step,'timeout','Input timeout · ms')+field(l,'count','Stage repeats')+field(s,'repeat','Batch cycles')
  if(a.kind==='Move')fields+=a.delta.map((_,n)=>field(a.delta,n,'XYZAB'[n]+' change · mm',null,'axis'+n)).join('')
  if(a.kind==='Branch')fields+=field(l,'selector','Selector',bank('I'))+field(l,'alt','If low',bank('Q'))
  if(['Pneumatic','Hydraulic'].includes(a.kind))fields+=field(a,'stroke','Stroke · mm')+field(a,'speed','Speed · mm/s')+field(a,'pressure','Pressure · bar')+field(a,'bore','Bore · mm')
  el('Edit').innerHTML='<div class="row"><button id="cwUp">Move earlier</button><button id="cwDown">Move later</button></div><div class="swFields">'+fields+'</div>'
  function preview(){
   const options=[0,...vlScenarios(step)]
   const choice=+el('fault')?.value||0
   el('Test').innerHTML='<div class="row">'+cwField('fault','Preview at stage '+(i+1),options.includes(choice)?choice:0,options.map(n=>[n,scFaults[n]]))+'<div id="cwResult"></div></div>'
   el('fault').onchange=test
  }
  preview()
  function test(){
   $('#swError').textContent=''
   try{
    const r=cyRun(p,v,+el('fault').value,i),last=r.frames.at(-1)
    const position=last.position.map((n,j)=>'XYZAB'[j]+' '+fmt(n)).join(' / ')
    el('Result').textContent=r.issues.length?r.issues.join(' · '):r.checks.length+' virtual checks passed · '+scStates[last.state]+' at '+last.time+' ms · Requests '+vlMask(last.q,'Q')+' · '+position+' mm'
   }catch(e){el('Result').textContent=e.message}
  }
  for(const [obj,k,id] of bindings){
   const input=el(id)
   input.oninput=()=>{
    obj[k]=input.type==='number'?input.valueAsNumber:typeof obj[k]==='number'?+input.value:input.value
    if(k==='kind'){
     actions[i]=cyAction(p.axes,a.kind)
     l.kind=a.kind==='Move'?'Motor':['Hydraulic','Pneumatic'].includes(a.kind)?'Output':a.kind
     draw();return
    }
    if(k==='gate')preview()
    if(k==='name')stages.children[i].textContent=(i+1)+' · '+step.name
    test()
   }
  }
  for(const [key,j] of [['Up',i-1],['Down',i+1]]){
   el(key).disabled=!s.steps[j]
   el(key).onclick=()=>{cyMove(v,i,j);i=j;draw()}
  }
  el('Add').onclick=()=>{
   const n=s.steps.length%8
   s.steps.push({name:'New stage',input:n,out:n,hold:200,timeout:500,logic:vlDefault()})
   actions.push(cyAction(p.axes,'Output'));i=s.steps.length-1;draw()
  }
  el('Remove').onclick=()=>{s.steps.splice(i,1);actions.splice(i,1);i=Math.min(i,s.steps.length-1);draw()}
  test()
 }
 el('Load').onclick=()=>{
  if(!confirm('Replace the current stages and timing with the selected example?'))return
  const n=+el('template').value
  Object.assign(v,n===-1?cyFrom(p):cySeed(p,n),{example:n});i=0;draw()
 }
 draw()
}
