// Custom linear stations. The catalog ID determines the job planner only.
const ucAxis='XYZAB',ucTypes=['Relay','Vacuum','Spring cylinder']
const ucScope='Ideal motion and timed spring return. Sensor signals are synthesized. Confirm the physical circuit, feedback, stopping distance and load independently. No actuator drivers or machine control.'
const ucExpected=['Complete','Guard','Stop','Timeout','Lost input','Interlock','Interlock']
function ucDevice(i){
 return {name:'Device '+(i+1),type:'Relay',bore:25,bar:5,stroke:20,extend:200,back:300}
}
function ucDefaults(){
 return {custom:true,base:'PKG-007',board:'Mega 2560',part:'DRV8825',supply:24,sensors:'Home only',repeat:1,
  axes:[0,1].map(i=>({...wizardAxis(i),start:10})),
  inputs:[{name:'Stock present',low:false},{name:'Position ready',low:true}],
  devices:[{...ucDevice(0),name:'Stamp',type:'Spring cylinder'}],
  steps:[{name:'Index sheet',input:0,gate:0,target:'X',amount:40},{name:'Stamp sheet',input:1,gate:1,target:'D1',amount:400},{name:'Return carriage',input:0,gate:0,target:'X',amount:-40}]}
}
function ucCheck(v){
 function number(n,min,max,label,whole=false){
  if(!Number.isFinite(n)||n<min||n>max||whole&&!Number.isInteger(n))throw Error(label+' · enter '+min+'–'+max+(whole?' (whole numbers)':''))
  return n
 }
 function name(s){
  if(typeof s!=='string'||!/^[\p{L}\p{N}][\p{L}\p{N} _./()+-]{0,23}$/u.test(s.trim()))throw Error('Give each item a name starting with a letter or digit, up to 24 characters.')
  return s.trim()
 }
 function list(k,min,max,fn){
  if(!Array.isArray(v[k])||v[k].length<min||v[k].length>max)throw Error('Use '+min+'–'+max+' '+k+'.')
  return v[k].map(fn)
 }
 const {base,board,part,supply,sensors}=v
 if(!byID(base)||!Object.hasOwn(ebTargets,board)||!['A4988','DRV8825'].includes(part)||!sensorCounts.includes(sensors))throw Error('Select a job template, board, driver and limit arrangement.')
 const repeat=number(v.repeat,1,10,'Cycles',true)
 const axes=list('axes',2,wizardAxisLimit(board),(a,i)=>{
  motorPlan(a,false)
  const row=Object.fromEntries(motorFields.map(([k])=>[k,a[k]]))
  if(typeof a.reverse!=='boolean'||typeof a.negative!=='boolean')throw Error('Check axis direction and home settings.')
  return {...row,reverse:a.reverse,negative:a.negative,start:number(a.start,0,a.travel,ucAxis[i]+' start')}
 })
 const inputs=list('inputs',1,8,a=>{
  if(typeof a.low!=='boolean')throw Error('Select sensor polarity.')
  return {name:name(a.name),low:a.low}
 })
 const devices=list('devices',0,6-axes.length,a=>{
  if(!ucTypes.includes(a.type))throw Error('Select an actuator type.')
  return {name:name(a.name),type:a.type,bore:number(a.bore,5,200,'Bore'),bar:number(a.bar,.1,10,'Pressure'),stroke:number(a.stroke,1,500,'Stroke'),extend:number(a.extend,30,10000,'Extension ms',true),back:number(a.back,30,10000,'Return ms',true)}
 })
 for(const rows of [devices,inputs])if(new Set(rows.map(a=>a.name.toLowerCase())).size!==rows.length)throw Error('Use unique sensor and actuator names.')
 const steps=list('steps',1,16,a=>{
  const {input,gate,target,amount}=a
  number(input,0,inputs.length-1,'Trigger',true)
  number(gate,-inputs.length,inputs.length,'Condition',true)
  if(Math.abs(gate)===input+1)throw Error('Choose a condition separate from the trigger.')
  if(![...ucAxis.slice(0,axes.length),...devices.map((_,i)=>'D'+(i+1)),'Wait'].includes(target))throw Error('Reassign operations for removed channels.')
  number(amount,-100000,100000,'Operation amount')
  return {name:name(a.name),input,gate,target,amount}
 })
 const c={custom:true,base,board,part,supply,sensors,repeat,axes,inputs,devices,steps}
 const draft=wizardClean({...wizardSeed(base),board,part,supply,sensors,axes:axes.length,rows:axes,extra:inputs.length,head:'No head',rpm:0,cylinders:devices.filter(d=>d.type===ucTypes[2]).length})
 const program=[],motion=[]
 function append(a,ms,out,kind,details){
  const hold=Math.max(30,Math.ceil(ms/10-1e-9)*10)
  program.push({name:a.name,input:a.input,out,hold,timeout:500,logic:{...vlDefault(),kind,gate:a.gate}})
  motion.push({...details,ms:hold})
 }
 for(const a of steps){
  const i=ucAxis.indexOf(a.target)
  if(i>=0){
   const row=axes[i],{scale}=motorPlan(row,false),pulses=Math.round(a.amount*scale)
   if(!pulses)throw Error(a.name+' · choose at least one motor pulse.')
   const distance=pulses/scale,acc=row.accel,speed=Math.min(row.rate/60,Math.sqrt(Math.abs(distance)*acc))
   const ramp=speed/acc,seconds=Math.abs(distance)/speed+ramp
   append(a,1000*seconds,i,'Motor',{axis:i,distance,pulses,acc,speed,ramp,seconds})
  }else{
   number(a.amount,30,30000,a.name+' duration ms',true)
   if(a.target==='Wait')append(a,a.amount,0,'Timer',{})
   else{
    const j=Number(a.target.slice(1))-1,d=devices[j],air=d.type===ucTypes[2]
    if(air&&a.amount<d.extend)throw Error(a.name+' · allow at least '+d.extend+' ms to extend.')
    append(a,a.amount,axes.length+j,'Output',{device:j})
    if(air)append({...a,name:'Return '+d.name},d.back,0,'Timer',{returning:j})
   }
  }
 }
 if(!program.some(s=>s.logic.kind!=='Timer'))throw Error('Add a move or actuator operation.')
 if(program.length>16)throw Error('Use at most 16 stages including cylinder returns.')
 const sequence=scClean({...scBase(board),repeat,steps:program})
 const pos=axes.map(a=>a.start),moves=[]
 for(let cycle=1;cycle<=repeat;cycle++)motion.forEach((m,i)=>{
  if(m.axis===undefined)return
  const j=m.axis,from=pos[j]
  pos[j]+=m.distance
  if(pos[j]<-1e-8||pos[j]>axes[j].travel+1e-8)throw Error('Cycle '+cycle+' · '+program[i].name+' exceeds '+ucAxis[j]+' travel at '+fmt(pos[j])+' mm.')
  moves.push([cycle,i+1,ucAxis[j],fmt(from),fmt(pos[j]),m.pulses,axes[j].reverse?-m.pulses:m.pulses,m.ms])
 })
 const mask=inputs.reduce((bits,a,i)=>bits|(a.low?1<<i:0),0)
 const stats=axes.length+' axes · '+inputs.length+' sensors · '+devices.length+' actuators · '+program.length+' stages · '+fmt(repeat*motion.reduce((n,m)=>n+m.ms+20,0)/1000)+' s ideal batch'
 return {c,draft,sequence,motion,moves,mask,stats}
}
function ucLogic(c){
 const labels=[...c.axes.map((_,i)=>ucAxis[i]+' motion'),...c.devices.map(a=>a.name)]
 const rung=(out,terms)=>({out,branches:[terms],preset:1,reset:''})
 // M0 and M1 indicate idle request groups. One asserted request is allowed.
 const rungs=[rung('M0',['!I0','!I1','!I2']),rung('M1',['!I3','!I4','!I5'])]
 labels.forEach((_,i)=>{
  const group=i<3?[0,1,2]:[3,4,5]
  rungs.push(rung('Q'+i,['I6','I7',i<3?'M1':'M0',...group.map(j=>(i===j?'':'!')+'I'+j)]))
 })
 const widgets=[...Array.from({length:6},(_,i)=>labels[i]?'Req '+labels[i]:'Reserved '+i),'Independent proof','Process permit',...labels].map((label,i)=>({label,tag:i<8?'I'+i:'Q'+(i-8),wide:false}))
 return {rungs,widgets}
}
function ucBuild(spec,asset,revision,unit){
 const d=ucCheck(spec)
 const {p}=setupMachineProject({...d.draft,asset,revision})
 p.sequenceCore=d.sequence
 return pc11Finish(p,d.c,unit)
}

function ucProgress(m,t){
 if(!m.distance)return 0
 const x=Math.min(m.seconds,t/1000)
 const start=x<m.ramp,end=x>m.seconds-m.ramp
 const length=start ? 0.5*m.acc*x*x : end ? Math.abs(m.distance)-.5*m.acc*(m.seconds-x)**2:m.speed*(x-.5*m.ramp)
 return Math.sign(m.distance)*length
}
function ucSim(d,table,id){
 const {sequence:v,c,motion}=d,m=scReset(),frames=[],pos=c.axes.map(a=>a.start)
 const names=['Normal','Guard open','Stop request','Trigger absent','Trigger lost','Proof missing','Permit lost']
 let reason='',injected=false,at=1,elapsed=0
 const first=v.steps.findIndex(s=>s.logic.kind!=='Timer')
 for(let scan=1;scan<=4000;scan++){
  const stage=m.pc,a=v.steps[stage],b=motion[stage],cycle=m.cycle+1
  const trip=id===1||id===2?scan>=4:id===3||id===4?stage===0&&(id===3||m.state===1):stage===first&&(id===5||id===6&&m.state===1)
  const fault=trip?id:0
  if(fault&&!injected){injected=true;at=scan}
  const inputs=(fault===3||fault===4?0:1<<a.input)|(a.logic.gate>0?vlGate(a.logic):0)
  const request=scAdvance(v,m,inputs,fault!==1,fault===2,v.period)
  const plcInputs=request|(fault===5?0:64)|(fault!==6&&m.state<2?128:0),outputs=table[plcInputs]
  if(m.state>=2)reason=scStates[m.state]
  else if(outputs!==request)reason='Interlock'
  if(!reason&&m.state===1){
   if(b.distance&&outputs)pos[b.axis]+=ucProgress(b,elapsed+v.period)-ucProgress(b,elapsed)
   elapsed+=v.period
  }
  frames.push({scan,time:scan*v.period,cycle,stage,state:m.state,inputs,request,plcInputs,outputs,fault,pos:pos.map(fmt),elapsed})
  if(reason)break
  if(m.state===0)elapsed=0
 }
 const pass=reason===ucExpected[id]&&!frames.at(-1).outputs&&(id?injected:m.cycle===v.repeat)
 return {name:names[id],reason:reason||'Scan budget exceeded',at,frames,pass}
}
function ucRun(p){
 const d=ucCheck(p.proCell.spec),logic=ucLogic(d.c),issues=[],table=pc11Table(p)
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const {c,draft}=d
 if(p.maxFeed!==Math.min(...c.axes.map(a=>a.rate))||p.layoutPlan?.head!=='No head'||p.layoutPlan?.cylinders!==draft.cylinders||p.layoutPlan?.extra!==draft.extra||p.layoutPlan?.sensors!==c.sensors||p.id!==c.base||p.board!==c.board||p.axes!==c.axes.length||!same(p.wizardSpec,{...draft,asset:p.machineModel,revision:p.revision})||[p.travelX,p.travelY,p.travelZ].some((x,i)=>x!==(c.axes[i]?.travel||0)))issues.push('Axis or machine setup changed.')
 if(!same(p.sequenceCore,d.sequence)||p.embedded?.inputs!==d.mask||p.embedded?.outputs!==0)issues.push('Sequence or polarity changed.')
 if(!same(p.rungs,logic.rungs)||!same(p.widgets,logic.widgets))issues.push('Station ladder or tags changed.')
 const runs=ucExpected.map((_,id)=>ucSim(d,table,id))
 for(const a of runs)if(!a.pass)issues.push(a.name+' · '+a.reason)
 const key=platformHash([pc11Key(p),p.axes,p.maxFeed,p[axisMode(p)],p.homing,p.driveStudy])
 const summary=runs.filter(a=>a.pass).length+'/7 design scenarios · '+(issues.join(' · ')||'virtual checks only')
 return {runs,issues,key,table,summary,ok:!issues.length}
}
function ucAir(a){
 const area=Math.PI*(a.bore/2)**2
 return [fmt(area*a.bar/10),fmt(area*a.stroke/1000)]
}
function ucFiles(c){
 const d=ucCheck(c)
 return {
  ...(ucCircuit(c)?{'Pneumatics.svg':ucCircuit(c)}:{}),
  'Design.json':JSON.stringify(c,null,2),
  'Process.txt':[d.stats,ucScope,'S0–S7 are normalized sequencer sensors. Apply the input inversion mask '+d.mask+' to raw samples. PLC I0–I5 carry request bits, I6 independent proof and I7 permit. Motor Q tags indicate a move request only. See Travel.csv for signed pulses. Hold triggers and conditions through automatic spring return.','Cylinder estimates exclude losses, spring force and line volume.'].join('\n'),
  'Travel.csv':csvTable([['Cycle','Stage','Axis','Start mm','End mm','Signed pulses','After direction inversion','Duration ms'],...d.moves]),
  'Sensors.csv':csvTable([['Sensor','Label','Asserted level'],...c.inputs.map((a,i)=>['S'+i,a.name,a.low?'Low':'High'])]),
  'Actuators.csv':csvTable([['Output','Label','Type','Bore mm','Pressure bar','Stroke mm','Extension ms','Spring return ms','Ideal N','Swept mL'],...c.devices.map((a,i)=>['Q'+(c.axes.length+i),a.name,a.type,...(a.type===ucTypes[2]?[a.bore,a.bar,a.stroke,a.extend,a.back,...ucAir(a)]:Array(7).fill(''))])]),
  'Cycle.csv':csvTable([['Stage','Name','Trigger','Additional condition','Request','Duration ms','Timeout ms'],...d.sequence.steps.map((s,i)=>[i+1,s.name,'S'+s.input,ucCondition(s.logic.gate),s.logic.kind==='Timer'?'Off':'Q'+s.out,s.hold,s.timeout])])
 }
}
function ucCondition(gate){return gate?'S'+(Math.abs(gate)-1)+(gate>0?' asserted':' clear'):'None'}
function ucScene(c,f){
 const rows=c.axes.map((a,i)=>{
  const y=62+i*38
  return `<text x="20" y="${y}">${ucAxis[i]}</text><rect x="54" y="${y-12}" width="408" height="12" rx="5" fill="#27455d"/><circle cx="${54+408*f.pos[i]/a.travel}" cy="${y-6}" r="8" fill="#6de5ce"/><text x="483" y="${y}">${f.pos[i]} / ${a.travel} mm</text>`
 })
 return `<svg viewBox="0 0 700 ${80+rows.length*38}" role="img" aria-label="Axis position study" fill="#dbebf6" font-size="15"><text x="20" y="25">Cycle ${f.cycle} · Stage ${f.stage+1} · ${f.elapsed} ms · raw input byte ${f.inputs^ucCheck(c).mask}</text>${rows.join('')}</svg>`
}
function ucFlow(c,stage){
 const d=ucCheck(c)
 return '<div class="pcFlow" style="grid-template-columns:repeat(auto-fit,minmax(175px,1fr));max-height:260px;overflow:auto">'+d.sequence.steps.map((s,i)=>`<div class="${stage===i?'active':''}">${i+1} · S${s.input} ${esc(c.inputs[s.input].name)}${s.logic.gate?' + '+ucCondition(s.logic.gate):''}<strong>${esc(s.name)}</strong>${s.logic.kind==='Timer'?'Off':'Q'+s.out} · ${s.hold} ms</div>`).join('')+'</div>'
}

function ucEditor(previous){
 const c=structuredClone(previous?.proCell.spec||ucDefaults())
 const meta={asset:previous?.machineModel||'Custom indexing station',revision:previous?.revision||'Rev A',unit:''}
 const tabs=['Machine','Axes & motors','Sensors','Actuators','Operations']
 const families=[['CUSTOM','Custom machine'],['PAP-019','Automatic sheet creaser'],...Object.entries(pfFamilies).map(([k,v])=>[k,v.title])]
 show('Universal custom machine builder',pc11Style+`<style>
 dialog:has(#ucPage){width:min(1220px,96vw);max-height:96vh}
 #ucPreview svg{width:min(100%,700px);display:block;border-radius:10px}
 #ucPage section .spread{margin-bottom:7px}
 #ucPage section button{padding:5px 10px}
 #ucNav button[aria-selected=true]{background:#15443f;color:white}
 #ucPage section{padding:12px;border:1px solid #cadbe4;border-radius:10px;margin:10px 0}
 #ucPage select,#ucPage input{width:100%;min-width:0}
 #ucPage .pcGrid{grid-template-columns:repeat(auto-fit,minmax(136px,1fr));gap:10px}
 #ucPage label{min-width:0}
 #ucProblem{color:#aa3722;font-weight:bold}
 </style><div class="spread">${cwField('family','Machine family','CUSTOM',families)}<div id="ucNav" class="row"></div></div>
 <div class="row"><label>Industry starter<select id="seqStarter">${seqExamples.map(([name],i)=>'<option value="'+i+'">'+esc(name)+'</option>').join('')}</select></label><button id="seqLoad">Load starter</button></div>
 <div id="ucPage"></div><div class="spread"><b id="ucSummary"></b><div class="row"><button id="ucNext"></button><button id="pcCreate">Create engineering project</button></div></div>
 <p id="ucProblem" role="alert"></p><div id="ucPreview"></div>`)
 const page=$('#ucPage'),create=$('#pcCreate'),problem=$('#ucProblem')
 let area=0,fields=[],actions=[]
 $('#seqLoad').onclick=()=>safe(()=>{
  if(!confirm('Replace the current builder draft with a virtual example?'))return
  const example=seqExample(+$('#seqStarter').value)
  Object.assign(c,example.c)
  Object.assign(meta,{asset:example.name,revision:'Rev A',unit:''})
  area=0;render()
 })
 $('#cwfamily').onchange=e=>pc11New(null,e.target.value)
 function field(obj,k,title,options,update=false){
  const id='uc'+fields.length,raw=obj[k]
  fields.push(()=>{
   const input=$('#cw'+id)
   input.oninput=()=>{
    obj[k]=typeof raw==='number'?input.value===''?NaN:Number(input.value):typeof raw==='boolean'?input.value==='true':input.value
    preview()
   }
   if(update)input.onchange=render
  })
  return cwField(id,title,raw,options)
 }
 function control(title,fn){
  const i=actions.push(fn)-1
  return `<button type="button" data-uc="${i}">${title}</button>`
 }
 function card(title,body,btns=''){
  return `<section><div class="spread"><b>${title}</b><div class="row">${btns}</div></div><div class="pcGrid">${body}</div></section>`
 }
 function adjust(list,min,max,fn,label){
  return '<div class="row">'+(list.length<max?control('Add '+label,()=>list.push(fn(list.length))):'')+(list.length>min?control('Remove last '+label,()=>list.pop()):'')+'</div>'
 }
 function preview(){
  try{
   const d=ucCheck(c)
   if(!meta.asset.trim()||!meta.revision.trim())throw Error('Enter a machine name and revision.')
   $('#ucSummary').textContent=d.stats
   $('#ucPreview').innerHTML='<p>'+ucMotionSummary(d)+'</p>'+ucFlow(d.c)+ucCircuit(d.c)
   problem.textContent='';create.disabled=false
  }catch(e){
   $('#ucSummary').textContent='Review design';$('#ucPreview').innerHTML=''
   problem.textContent=e.message;create.disabled=true
  }
 }
 function render(){
  fields=[];actions=[]
  $('#ucNav').innerHTML=tabs.map((label,i)=>`<button aria-selected="${i===area}">${i+1} · ${label}</button>`).join('')
  Array.from($('#ucNav').children).forEach((b,i)=>b.onclick=()=>{area=i;render()})
  $('#ucNext').textContent=area===4?'Back to machine':'Next · '+tabs[area+1]
  $('#ucNext').onclick=()=>{area=(area+1)%5;render()}
  const bool=[[false,'No'],[true,'Yes']]
  let html=''
  if(area===0){
   html='<p>Load an industry starter or customize the current station. Choose the catalog entry for job planning. Configure the actual process on the next four tabs. A new project has no inspection records.</p>'+
    card('Project',field(meta,'asset','Machine name')+field(meta,'revision','Revision')+field(meta,'unit','Unit ID · optional')+field(c,'repeat','Cycles · 1–10'))+
    card('Planning and controller',field(c,'base','Job template',library.map(t=>[t.id,t.id+' · '+t.name]))+field(c,'board','Controller',Object.keys(ebTargets))+field(c,'part','Stepper driver',['DRV8825','A4988'])+field(c,'supply','Motor supply · V')+field(c,'sensors','Limit sensors',sensorCounts))+
    '<p>Each linear axis and actuator uses one of six virtual requests. Up to eight process inputs are separate from axis limits. Recheck catalog-specific axis restrictions and controller resources.</p>'
  }else if(area===1){
   html='<p>Linear axes use relative moves from the starting positions. Motor pulse counts round to the nearest whole step. The travel check carries each final position into the next cycle.</p>'+
   c.axes.map((a,i)=>card(ucAxis[i]+' axis · Q'+i,field(a,'start','Start · mm')+motorFields.map(([k,label])=>field(a,k,label,k==='micro'?driverParts[c.part].modes:null)).join('')+field(a,'reverse','Invert direction',bool)+field(a,'negative','Home negative',bool))).join('')+
   adjust(c.axes,2,Math.min(wizardAxisLimit(c.board),6-c.devices.length),i=>({...wizardAxis(i),start:0}),'axis')
  }else if(area===2){
   html='<p>Use S0–S7 for logical sequencer inputs. Low-active sensors are inverted in the controller adapter. The PLC has its own request and proof inputs.</p>'+
    c.inputs.map((a,i)=>card('S'+i,field(a,'name','Sensor name')+field(a,'low','Asserted level',[[false,'High'],[true,'Low']]))).join('')+
    adjust(c.inputs,1,8,i=>({name:'Sensor '+(i+1),low:false}),'sensor')
  }else if(area===3){
   html='<p>Outputs are timed requests. The single-acting cylinder model adds a separate off stage for spring return. Trigger and condition must remain valid through return.</p>'+
   c.devices.map((a,i)=>card('D'+(i+1)+' · Q'+(c.axes.length+i),field(a,'name','Actuator name')+field(a,'type','Type',ucTypes,true)+(a.type===ucTypes[2]?[['bore','Bore · mm'],['stroke','Stroke · mm'],['bar','Pressure · bar'],['extend','Extend · ms'],['back','Return · ms']].map(([k,label])=>field(a,k,label)).join(''):''))).join('')+
   adjust(c.devices,0,6-c.axes.length,ucDevice,'actuator')
  }else{
   const triggers=c.inputs.map((a,i)=>[i,'S'+i+' · '+a.name])
   const gates=[[0,'None'],...c.inputs.flatMap((a,i)=>[[i+1,'S'+i+' asserted'],[-i-1,'S'+i+' clear']])]
   const targets=[...c.axes.map((_,i)=>[ucAxis[i],'Move '+ucAxis[i]]),...c.devices.map((a,i)=>['D'+(i+1),a.name]),['Wait','Wait']]
   html='<p>Run stages in order. Enter signed millimetres for motion and milliseconds for other operations. Changing a target requires reviewing its amount. Up to 16 stages including spring returns.</p>'+
   c.steps.map((a,i)=>{
    const swap=j=>{[c.steps[i],c.steps[j]]=[c.steps[j],c.steps[i]]}
    const btns=(i?control('Up',()=>swap(i-1)):'')+(i<c.steps.length-1?control('Down',()=>swap(i+1)):'')+
     (c.steps.length<16?control('Duplicate',()=>c.steps.splice(i+1,0,{...a})): '')+(c.steps.length>1?control('Delete',()=>c.steps.splice(i,1)):'')
    const choice=(rows,value)=>rows.some(([v])=>v===value)?rows:[[value,'Missing · reassign'],...rows]
    return card('Operation '+(i+1),field(a,'name','Stage name')+field(a,'input','Trigger',choice(triggers,a.input))+field(a,'gate','Condition',choice(gates,a.gate))+field(a,'target','Action',choice(targets,a.target),true)+field(a,'amount',ucAxis.includes(a.target)?'Relative mm':'Duration ms'),btns)
   }).join('')+(c.steps.length<16?control('Add operation',()=>c.steps.push({name:'Dwell',input:0,gate:0,target:'Wait',amount:200})):'')
  }
  page.innerHTML=html
  fields.forEach(fn=>fn())
  page.querySelectorAll('[data-uc]').forEach(b=>b.onclick=()=>{actions[+b.dataset.uc]();render()})
  preview()
 }
 create.onclick=()=>{
  try{
   const p=ucBuild(c,meta.asset,meta.revision,meta.unit.trim())
   if(dirty&&!confirm('Discard unsaved edits and open this custom machine?'))return
   if(dirty)clearDraft()
   modal.close();edit(p.id,'',p);markDirty();uwOpen();pc11Desk()
  }catch(e){problem.textContent=e.message}
 }
 render()
}

function ucCircuit(c){
 const devices=c.devices.map((a,i)=>({...a,q:c.axes.length+i})).filter(a=>a.type===ucTypes[2])
 if(!devices.length)return ''
 const rows=devices.map((a,i)=>{
  const [force,volume]=ucAir(a)
  return `<g transform="translate(0 ${i*104})">
  <text x="16" y="25">Q${a.q} · ${esc(a.name)} · ${a.bar} bar</text>
  <text x="16" y="50">${force} N ideal · ${volume} mL</text>
  <text x="16" y="75">${a.extend} ms extend · ${a.back} ms return</text>
  <g stroke="#67dcc4" stroke-width="2" fill="none">
   <path d="M265 50h55m100 0h50m-100 20v20m-8-8 8 8 8-8"/>
   <rect x="320" y="30" width="100" height="40" rx="5"/>
   <rect x="470" y="30" width="140" height="40"/>
   <path d="M518 30v40m0-20h130m-126 0 7-12 12 24 12-24 12 24 12-24 12 24 8-12"/>
  </g>
  <text x="266" y="41">Air</text><text x="336" y="55">3/2 NC</text><text x="393" y="93">Exhaust</text>
  <text x="470" y="21">Bore ${a.bore} · stroke ${a.stroke} mm</text></g>`
 }).join('')
 return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Pneumatic function diagram" viewBox="0 0 700 ${devices.length*104+28}" fill="#dbebf6" font-family="sans-serif" font-size="14"><rect width="100%" height="100%" fill="#10293d"/>${rows}<text x="16" y="${devices.length*104+14}">Spring return · ideal estimates only · verify valve sizing, load and exhaust separately</text></svg>`
}
function ucMotionSummary(d){
 return d.c.axes.map((a,i)=>{
  const rows=d.moves.filter(m=>m[2]===ucAxis[i]),end=[a.start,...rows.map(m=>m[4])]
  return ucAxis[i]+' '+fmt(Math.min(...end))+'–'+fmt(Math.max(...end))+' mm · '+motorPlan(a,false).frequency+' Hz max'
 }).join('  /  ')
}
