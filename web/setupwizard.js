// New projects only. The original wizard values are kept as a reusable design brief.
const setupScope='Planning example only. Verify nameplate ratings, actual pin functions, guarding and motion independently. No hardware writes.'
function wizardSeed(id){
 const t=byID(id),axes=({'CNC-002':3,'CNC-003':4,'CNC-004':5})[id]||2
 return indSeed({id,timing:recipe(id).map(()=>({hold:200,timeout:500})),asset:t.name,revision:'Study A',board:axes>3?'Mega 2560':unoTarget,axes,
  part:'DRV8825',supply:24,width:5,contact:switchTypes[0],extra:0,cylinders:0,sensors:sensorCounts[1],
  head:t.g==='LAS'?'Laser module':id==='SIG-001'?'Knife':'No head',rpm:0,
  rows:Array.from({length:axes},(_,i)=>wizardAxis(i))})
}
function wizardAxisLimit(board){
 return [unoTarget,'Nano Classic · ATmega328P','ESP32'].includes(board)?4:5
}
function wizardAxis(i){
 return {pulses:200,micro:8,lead:i===2?5:8,ratio:1,travel:[1000,700,100,100,100][i],rate:i===2?1200:2400,accel:100,reverse:false,negative:true}
}
function wizardSequence(v){
 const names=recipe(v.id)
 if(!Array.isArray(v.timing)||v.timing.length!==names.length)throw Error('Check the station program.')
 return scClean({...scBase(v.board),steps:names.map((name,i)=>({name,input:i,out:i,hold:v.timing[i]?.hold,timeout:v.timing[i]?.timeout}))})
}
function wizardClean(v){
 if(!v||!byID(v.id)||typeof v.board!=='string'||!Object.hasOwn(ebTargets,v.board))throw Error('Choose a machine and embedded controller.')
 if(![2,3,4,5].includes(v.axes)||!Array.isArray(v.rows)||v.rows.length!==v.axes)throw Error('Select 2–5 linear axes.')
 if((v.id==='CNC-002'&&v.axes!==3)||(['LAS-001','SIG-001'].includes(v.id)&&v.axes!==2))throw Error('Use the original axis count for this fixed machine profile.')
 if(v.axes>wizardAxisLimit(v.board))throw Error('Not enough usable pins for five axes with these reservations and input requirements. Choose Mega 2560, STM32, RP2040 or Pico W, or reduce the channel count.')
 if([v.asset,v.revision].some(x=>typeof x!=='string'||!x.trim()||x.length>80))throw Error('Enter a machine name and board revision of up to 80 characters.')
 const part=driverParts[v.part]
 if(!['A4988','DRV8825'].includes(v.part)||!switchTypes.includes(v.contact))throw Error('Select a driver and contact type.')
 if(!Number.isFinite(v.supply)||v.supply<part.low||v.supply>part.high)throw Error(v.part+' nominal motor supply range is '+part.low+'–'+part.high+' V.')
 if(!Number.isInteger(v.width)||v.width<3||v.width>255)throw Error('Choose a whole STEP pulse width of 3–255 µs.')
 const rows=v.rows.map((row,i)=>{
  const axis='XYZAB'[i]
  try{
   const {scale}=motorPlan(row,false)
   const frequency=scale*row.rate/60
   if(!part.modes.includes(row.micro))throw Error('Unsupported microstep division for '+v.part)
   if(1e6/frequency-v.width<part.min)throw Error('Insufficient STEP low time. Reduce feed or pulse width.')
   if(typeof row.negative!=='boolean'||typeof row.reverse!=='boolean')throw Error('Check direction flags.')
   return {...Object.fromEntries(motorFields.map(([k])=>[k,row[k]])),negative:row.negative,reverse:row.reverse}
  }catch(e){throw Error(axis+' · '+e.message)}
 })
 const {id,board,axes,supply,width,contact,head,rpm,sensors,cylinders,extra}=v
 cleanLayout({...initialLayout({axes}),head,rpm,sensors,cylinders,extra})
 const timing=wizardSequence(v).steps.map(({hold,timeout})=>({hold,timeout}))
 return {...(v.fit!==undefined?{fit:fitClean(v.fit)}:{}),id,timing,asset:v.asset.trim(),revision:v.revision.trim(),board,axes,part:v.part,supply,width,contact,head,rpm,sensors,cylinders,extra,rows}
}
function setupMachineProject(raw){
 const v=wizardClean(raw),{id,board,axes,asset,revision,rows}=v
 const fit=fitReview(v)
 if(fit.errors.length)throw Error(fit.errors.join(" "))
 const avr=[unoTarget,'Nano Classic · ATmega328P'].includes(board)
 const controller=id==='CNC-002'?(board===unoTarget?'GRBL 1.1 XYZ':'LinuxCNC XYZ'):id==='SIG-001'?'HP-GL review':id==='LAS-001'?'GRBL 1.1':'Unspecified'
 const rate=Math.min(...rows.map(r=>r.rate)),W=Math.min(900,rows[0].travel),H=Math.min(640,rows[1].travel)
 if(Math.min(W,H)<20||axes>2&&rows[2].travel<10)throw Error('The example layout needs at least 20 mm XY and 10 mm Z travel.')
 let p=mbDraft({...defaults(id),wizardSpec:v,intent:'New machine',name:asset+' · Setup',machineModel:asset,revision,board,axes,controller,
  travelX:rows[0].travel,travelY:rows[1].travel,travelZ:rows[2]?.travel||0,maxFeed:rate,rapid:Math.min(1800,rate),feed:Math.min(300,rate),plunge:Math.min(80,rate),
  W,H,w:Math.min(210,W/2),h:Math.min(297,H/2),m:1,q:1,limitType:v.contact,drives:v.part,firmware:'Training sequence · unverified',notes:setupScope})
 p.components.supply=v.supply;p.components.width=v.width
 for(const r of p.components.rows){
  r.part=v.part
  if(v.fit&&v.sensors!=='None'){
   const {sensor,input,peak}=v.fit
   Object.assign(r,{sensor,input,peak})
  }
 }
 const fixed=fixedAxisPins(p)
 p.boardStudio.reserved=fixed?[]:({
  [unoTarget]:['D11','D12'],'Nano Classic · ATmega328P':['D11','D12'],'Mega 2560':['D50','D51','D52','D53'],
  ESP32:['GPIO4']
 })[board]||[]
 p.ioMap=mbAllocate(p)
 p.carrier=mbArrange(p)
 p.layoutPlan={...initialLayout(p),head:v.head,rpm:v.rpm,extra:v.extra,sensors:v.sensors,cylinders:v.cylinders}
 const need=rackNeeds(p),slots=[]
 for(const [type,kind] of [['IN','input'],['OUT','output']]){
  const count=need.filter(n=>n.type===type).length
  slots.push(...Array(Math.ceil(count/8)).fill(kind))
 }
 if(slots.length>12)throw Error('Expansion exceeds 12 slots. Reduce sensor or cylinder count.')
 p.expansion=fillRack(p,{slots,nets:{}})
 const mode=axisMode(p)
 if(mode)p[mode]={drive:p.driverType,contact:p.limitType,rows:v.rows}
 p.sequenceCore=wizardSequence(v)
 p.embedded=ebDefault(p)
 p.fwScript=fwExample(p)
 p=validate(p)
 const rack=auditRack(p,p.expansion)
 if(rack.issues.length)throw Error(rack.issues[0])
 const recipeData=ebRecipe(p,p.embedded),review=mbInspect(p)
 if(review.errors.length)throw Error(review.errors[0])
 const used=new Set([...Object.values(review.map),...p.boardStudio.reserved])
 const free=platforms[board][2].filter(pin=>!used.has(pin)).length
 if(free<(v.fit?.reserve||0))throw Error('Only '+free+' spare base pins. Reduce the reserve or choose another board.')
 const checks=[...review.warnings,...fit.notes]
 if(!mode)checks.unshift('Motor settings remain a planning worksheet. Confirm the controller and OEM interface separately.')
 if(board!==unoTarget&&mode)checks.unshift('LinuxCNC host worksheet only. This embedded target is a separate sequence study.')
 if(id==='LAS-001'&&!avr)checks.unshift('GRBL simulation only. Verify the actual laser controller and its firmware independently.')
 if(fixed)checks.unshift('Check shared AVR programming pins before connecting the isolated fixture.')
 if(axes>3)checks.unshift('A and B are linear study channels. Independent measurement records cover XYZ only.')
 return {p,review,rack,recipeData,checks}
}
function setupMachineFiles(result){
 const {p,review,rack,recipeData,checks}=result,v=p.wizardSpec
 const axes=v.rows.map((row,i)=>({axis:'XYZAB'[i],...row,...motorPlan(row,false)}))
 const channels=[...Object.entries(review.map).map(([key,pin])=>[key,'Base',pin]),...rack.required.map(r=>[r.id,r.type,rack.rack.nets[r.id]])]
 const profile={scope:setupScope,board:p.board,controller:p.controller,asset:p.machineModel,revision:p.revision,axes,
  pulseUs:v.width,driver:v.part,supplyV:v.supply,contact:v.contact,channels,sequence:p.sequenceCore,buildKey:recipeData.key,
  motion:componentReview(p,p.components).parameters}
 return {...fitFiles(result),'Machine.ocnc':JSON.stringify({version:7,project:p},null,2),'Controller.json':JSON.stringify(profile,null,2),
  'Pins.csv':csvTable([['Function','Group','Proposed terminal'],...channels]),
  'Motors.csv':csvTable([['Axis','Travel mm','Steps per mm','Peak Hz','Feed mm per min','Acceleration mm per s2'],...axes.map(r=>[r.axis,r.travel,r.scale,r.frequency,r.rate,r.accel])]),
  'Sequence.csv':csvTable([['Stage','Virtual input','Virtual request','Hold ms','Timeout ms'],...p.sequenceCore.steps.map(r=>[r.name,'I'+r.input,'Q'+r.out,r.hold,r.timeout])]),
  'Commissioning.csv':csvTable([['Check','Status','Technician','Evidence'],...[...new Set([...boardChecks,...acChecks,...checks])].map(s=>[s,'Pending','',''])]),
  'Read me.txt':[p.name,setupScope,'Open Machine.ocnc in Omega. Check all study values against the actual machine.',
   'The generated C program works on simulated registers. Virtual sequence tags are independent of proposed pins. Do not flash it.',
   'The expansion schedule is conceptual. No bus or physical tool control is implemented.',...checks].join('\n'),
  ...Object.fromEntries(Object.entries(ebFiles(p,p.embedded)).map(([name,data])=>['Firmware/'+name,data]))}
}
function setupWizard(seed,unified=false,advanced=false){
 let target,cycle
 const last=advanced?5:4
 let draft=seed?wizardClean(seed):wizardSeed('CNC-002'),step=0
 const titles=advanced?['Machine','Controller','Motors','Chip setup','Program','Review']:['Machine','Controller','Motors','Firmware','Review']
 const el=k=>$('#sw'+k)
 show(advanced?'Program a new controller':'Machine setup wizard','<section id="swHome"></section>')
 function field(k,label,values){
  const value=draft[k],type=typeof value==='number'?'number':'text'
  const opts=values?.map(entry=>{
   const [x,name]=Array.isArray(entry)?entry:[entry,entry]
   return '<option value="'+esc(x)+'" '+(x===value?'selected':'')+'>'+esc(name)+'</option>'
  }).join('')
  return '<label>'+label+(values?'<select id="sw'+k+'">'+opts+'</select>':'<input id="sw'+k+'" type="'+type+'" '+(type==='number'?'step="any"':'maxlength="80"')+' value="'+esc(value)+'">')+'</label>'
 }
 function bind(keys){
  for(const k of keys)el(k).oninput=()=>{draft[k]=typeof draft[k]==='number'?el(k).valueAsNumber:el(k).value}
 }
 function draw(){
  const t=byID(draft.id)
  el('Home').innerHTML='<div id="swSteps" class="'+(advanced?'cwSteps':'')+'">'+titles.map((name,i)=>'<span class="'+(step===i?'current':'')+'">'+(i+1)+' · '+name+'</span>').join('')+'</div>'+
   '<div id="swPage"></div><p id="swError" role="alert"></p><div class="spread"><button id="swPrev" '+(!step?'disabled':'')+'>Back</button><div class="row">'+
   (step===last?'<button id="swMotion">Create and test motion</button><button id="swZip">Download setup ZIP</button>':'')+'<button id="swNext" class="primary">'+(step===last?'Create project':'Continue →')+'</button></div></div>'
  const page=el('Page')
  let result
  if(step===0){
   page.innerHTML='<p>Choose a starting template. Changing the template resets this wizard to illustrative settings.</p><div class="swFields"><label>Industry<select id="swGroup">'+Object.entries(groups).map(([id,g])=>'<option value="'+id+'" '+(id===t.g?'selected':'')+'>'+esc(g[0])+'</option>').join('')+'</select></label>'+
    field('id','Machine template',library.filter(x=>x.g===t.g).map(x=>[x.id,x.id+' · '+x.name]))+field('asset','Machine name')+field('revision','Controller revision')+'</div>'+
    '<div class="swInfo"><b>Station sequence</b><p>'+recipe(t.id).map(esc).join(' → ')+'</p></div><p>Use linear channels for this study. Confirm actual kinematics, process timing and OEM controls independently. Starting from a previous wizard uses its original settings only.</p>'
   bind(['asset','revision'])
   el('Group').onchange=()=>{draft=wizardSeed(library.find(x=>x.g===el('Group').value).id);draw()}
   el('id').onchange=()=>{draft=wizardSeed(el('id').value);draw()}
  }else if(step===1){
   const options=['CNC-002','LAS-001','SIG-001'].includes(t.id)?[draft.axes]:[2,3,4,5]
   page.innerHTML='<div class="swFields">'+field('board','Controller board',Object.keys(ebTargets))+field('axes','Linear channels',options)+field('part','Stepper driver IC',['A4988','DRV8825'])+field('contact','Limit contact',switchTypes)+field('supply','Motor supply · V')+field('width','STEP high · µs')+field('head','Tool head',toolHeads)+(draft.head.startsWith('Spindle')?field('rpm','Spindle nameplate · RPM'):'')+field('sensors','Axis sensors',sensorCounts)+field('extra','Extra digital inputs')+field('cylinders','Cylinders')+'</div>'+
    '<div class="swInfo"><b>'+esc(chipProfiles[draft.board][0])+' · '+platforms[draft.board][1]+' V logic · up to '+wizardAxisLimit(draft.board)+' linear channels</b><p>'+esc(boards[draft.board])+' · '+draft.part+' nominal range '+driverParts[draft.part].low+'–'+driverParts[draft.part].high+' V</p></div>'
   page.insertAdjacentHTML('beforeend',fitFields())
   fitBind(draft,()=>{el('Error').textContent=''})
   bind(['supply','width','contact','sensors','extra','cylinders',...(el('rpm')?['rpm']:[])])
   for(const k of ['board','part','axes','head'])el(k).onchange=()=>{
    if(k==='part')fitResetDrive(draft)
    draft[k]=k==='axes'?Number(el(k).value):el(k).value
    if(k==='axes')draft.rows=Array.from({length:draft.axes},(_,i)=>draft.rows[i]||wizardAxis(i))
    if(k==='head'&&!draft.head.startsWith('Spindle'))draft.rpm=0
    draw()
   }
  }else if(step===2){
   const fields=[['pulses','Steps/rev'],['micro','Microsteps'],['lead','mm/rev'],['ratio','Ratio'],['travel','Travel mm'],['rate','mm/min'],['accel','mm/s²'],['reverse','Reverse'],['negative','Home −']]
   page.innerHTML='<div class="spread"><p>Ratio = motor revolutions per output revolution. Check travel per output revolution.</p><button id="swCopy">Copy X mechanics</button></div><div class="asScroll"><table id="swMotors"><thead><tr><th>Axis</th>'+fields.map(f=>'<th>'+f[1]+'</th>').join('')+'</tr></thead><tbody>'+
    draft.rows.map((r,i)=>'<tr><th>'+'XYZAB'[i]+'</th>'+fields.map(([k,label])=>'<td><input data-axis="'+i+'" data-key="'+k+'" aria-label="'+'XYZAB'[i]+' '+label+'" '+(typeof r[k]==='boolean'?'type="checkbox" '+(r[k]?'checked':''):'type="number" step="any" value="'+r[k]+'"')+'></td>').join('')+'</tr>').join('')+'</tbody></table></div><div id="swRates"></div><p>Planning ceiling per axis · 30 kHz. Copying X keeps individual travel and direction settings.</p>'
   function rates(){
    try{
     const v=wizardClean({...draft,timing:wizardSeed(t.id).timing})
     el('Rates').innerHTML=assistTable(['Axis','Steps/mm','Peak Hz','STEP low µs'],v.rows.map((row,i)=>{
      const m=motorPlan(row,false)
      return ['XYZAB'[i],m.scale,m.frequency,fmt(6e7/(m.scale*row.rate)-v.width)]
     }))
     el('Error').textContent=''
    }catch(e){el('Rates').innerHTML='';el('Error').textContent=e.message}
   }
   for(const box of el('Motors').querySelectorAll('input'))box.oninput=()=>{
    draft.rows[+box.dataset.axis][box.dataset.key]=box.type==='checkbox'?box.checked:box.valueAsNumber
    rates()
   }
   el('Copy').onclick=()=>{
    for(const row of draft.rows.slice(1))for(const k of ['pulses','micro','ratio','lead','rate','accel'])row[k]=draft.rows[0][k]
    draw()
   }
   rates()
  }else if(advanced&&step===3){
   const {p}=setupMachineProject(draft)
   target??={...cwSeed(p),id:p.id,axes:p.axes}
   cwTarget(page,p,target)
  }else if(advanced&&step===4){
   const {p}=setupMachineProject(draft)
   cycle??=cyFrom(p)
   cwProgram(page,p,cycle)
  }else if(step===3){
   page.innerHTML='<p>These virtual requests run in a simulation. Set timing in multiples of 10 ms. Timeout covers the wait for a stable input.</p><div class="asScroll"><table id="swFirmware"><thead><tr><th>Stage</th><th>Input</th><th>Request</th><th>Hold ms</th><th>Timeout ms</th></tr></thead><tbody>'+
    recipe(t.id).map((name,i)=>'<tr><th>'+esc(name)+'</th><td>I'+i+'</td><td>Q'+i+'</td>'+['hold','timeout'].map(k=>'<td><input type="number" step="10" data-stage="'+i+'" data-key="'+k+'" aria-label="'+esc(name)+' '+k+'" value="'+draft.timing[i][k]+'"></td>').join('')+'</tr>').join('')+'</tbody></table></div><div id="swTest" class="swInfo"></div>'
   function simulate(){
    try{
     const v=wizardSequence(draft),checks=scChecks(v),passed=checks.filter(c=>c.pass).length
     const last=scTrace(v).find(f=>f.state===2)
     el('Test').textContent=passed+' / '+checks.length+' virtual checks passed · '+last.time+' ms example cycle · '+v.period+' ms scan · '+v.watch+' ms watchdog'
     el('Error').textContent=''
    }catch(e){el('Error').textContent=e.message;el('Test').textContent='Review timing to run checks.'}
   }
   for(const box of el('Firmware').querySelectorAll('input'))box.oninput=()=>{
    draft.timing[+box.dataset.stage][box.dataset.key]=box.valueAsNumber
    simulate()
   }
   simulate()
  }else{
   result=advanced?cwCreate(draft,target,cycle):setupMachineProject(draft)
   const {p,review,rack,checks,recipeData}=result
   page.innerHTML='<div class="swInfo"><b>'+esc(p.machineModel)+' · '+esc(p.board)+'</b><p>'+p.axes+' axes · '+p.driverType+' · '+draft.part+' · '+(p.controller==='Unspecified'?'OEM review required':p.controller+' simulation')+'</p><p>Firmware study '+recipeData.key+' · '+p.sequenceCore.steps.length+' stages · '+p.sequenceCore.period+' ms scans</p></div>'+
    '<div class="swFields"><div><h3>Base signal proposals</h3>'+assistTable(['Axis','STEP','DIR','LIMIT'],design(p).axes.map(a=>[a,...['STEP','DIR','LIMIT'].map(k=>review.map[a+'_'+k])]))+'<p>Shared enable · '+review.map.ENABLE+'</p></div>'+
    '<div><h3>Expansion · '+rack.rack.slots.length+' slots</h3>'+(rack.required.length?assistTable(['Function','Terminal'],rack.required.map(r=>[r.id,rack.rack.nets[r.id]])):'No additional channels requested.')+'</div></div>'+
    '<details><summary>'+checks.length+' engineering notes and pending checks</summary><ul>'+checks.map(a=>'<li>'+esc(a)+'</li>').join('')+'</ul></details>'+
    '<p>'+setupScope+' The ZIP includes the project, motor and pin tables, simulated C firmware and a commissioning checklist.</p>'
   if(advanced){
    const {chip,run}=result
    page.insertAdjacentHTML('afterbegin','<div class="swInfo"><b>'+esc(chip.part)+' · '+esc(chip.v.plan.form)+' · '+esc(chip.v.plan.probe)+'</b><p>'+esc(chip.v.start.unit||'Unit ID pending')+' · '+p.embedded.boot+' bytes reserved · '+run.checks.length+' virtual checks passed · '+run.frames.at(-1).time+' ms batch</p><p>Review the pending observations in Fresh chip. No hardware has been programmed.</p></div>')
    el('Next').textContent='Create and review setup'
   }
   el("Motion").onclick=()=>{el("Next").click();if(!modal.open&&job?.id===p.id)safe(()=>fmStudio(job))}
   el('Zip').onclick=()=>safe(()=>download(p.id+'-setup.zip',engineeringZip(advanced?cwFiles(result):setupMachineFiles(result)),'application/zip'))
  }
  el('Prev').onclick=()=>{if(step){step--;draw()}}
  el('Next').onclick=()=>{
   try{
    if(step===0&&(!draft.asset.trim()||!draft.revision.trim()))throw Error('Enter a machine name and board revision.')
    if(advanced&&target&&(step===0&&draft.id!==target.id||step===1&&(draft.board!==target.board||draft.axes!==target.axes))){
     if(!confirm('Change machine, board or axis count and reset the chip plan and program?'))return
     target=cycle=undefined
    }
    if(step===1){
     const test=wizardClean({...draft,timing:wizardSeed(t.id).timing,rows:draft.rows.map((r,i)=>wizardAxis(i))})
     setupMachineProject(test)
    }
    if(step===2)setupMachineProject({...draft,timing:wizardSeed(t.id).timing})
    if(step===3){
     const {p}=setupMachineProject(draft)
     if(advanced)cwCheck(p,target)
    }
    if(advanced&&step===4)cwCreate(draft,target,cycle)
    if(step<last){step++;draw();return}
    if(dirty&&!confirm('Discard unsaved edits and open this new setup?'))return
    if(dirty)clearDraft()
    modal.close();edit(result.p.id,'',result.p);if(unified)job.workspace=uwDefault();markDirty();if(unified)uwOpen();else{tab=44;editor();scrollTo(0,0)}
   }catch(e){el('Error').textContent=e.message}
  }
  modal.scrollTop=0
 }
 draw()
}
