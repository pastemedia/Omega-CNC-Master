// Offline signal and motion model. Each sample spans 100 ms, like Controller program.
const dtAdvice=['Check scale settings, channel assignments and mechanical travel.','Review virtual guard logic before restarting the scenario.','Review the stop request and the output trace.','Compare the asserted limit with the receiving input.','Check the contact type. An open circuit can look idle with a normally open switch.','Compare issued pulses with the stationary carriage and feedback.','Compare carriage position with frozen encoder counts.','Check the shared enable line and received pulse count.','Review the stock condition in the active PLC stage.','Review the registration condition in the active PLC stage.']
const dtFaults=['Normal','Guard open','Stop request','Limit active','Limit wire open','Motor jam','Encoder frozen','Drive disabled','Stock lost','Mark lost']
function dtKey(p){
 return ebCRC(new TextEncoder().encode(JSON.stringify([p.id,rackKey(p,p.expansion||emptyRack()),p.motionLab||null])))
}
function dtDefault(p){
 return {key:dtKey(p),mode:p.motionLab?'Program':'Axis test',rows:Array.from({length:p.axes},(_,i)=>({
  step:i,dir:i,limit:i,reverse:false,scale:guideScale(p,'XYZAB'[i])||100,drive:guideScale(p,'XYZAB'[i])||100,encoder:200,tolerance:.1,loss:0
 }))}
}
function dtClean(v){
 if(!v||!['Program','Axis test'].includes(v.mode)||typeof v.key!=='string'||!/^[0-9a-f]{8}$/.test(v.key)||!Array.isArray(v.rows)||v.rows.length<2||v.rows.length>5)throw Error('Invalid twin configuration')
 const rows=v.rows.map(r=>{
  if(!r||typeof r.reverse!=='boolean'||![r.step,r.dir,r.limit].every(n=>Number.isInteger(n)&&n>=-1&&n<v.rows.length))throw Error('Check virtual connections')
  const {step,dir,limit,reverse,scale,drive,encoder,tolerance,loss}=r
  if(![scale,drive,encoder,tolerance,loss].every(Number.isFinite)||Math.min(scale,drive,encoder,tolerance)<.001||Math.max(scale,drive,encoder)>1e7||tolerance>1e5||loss<0||loss>100)throw Error('Use positive scales up to 10 million, tolerance 0.001–100000 and loss 0–100%.')
  return {step,dir,limit,reverse,scale,drive,encoder,tolerance,loss}
 })
 return {key:v.key,mode:v.mode,rows}
}
function dtModel(p,raw){
 const v=dtClean(raw)
 if(v.rows.length!==p.axes||v.key!==dtKey(p))throw Error('Machine or program changed. Reload project settings before testing.')
 const d=checkedDesign(p)
 if(fixedAxisPins(p)&&d.keys.some(k=>d.map[k]!==grblMap[k]))throw Error('Review the GRBL pin map in Board studio.')
 if(v.mode==='Program'&&!p.motionLab)throw Error('Apply a controller program first or choose Axis test.')
 const plan=v.mode==='Program'?mlPlan(p,p.motionLab):null
 const axes=plan?.program.axes||mlDefaults(p).axes,issues=[]
 for(const [i,r] of v.rows.entries()){
  const a=d.axes[i]
  for(const k of ['step','dir','limit'])if(r[k]!==i)issues.push(a+' '+k.toUpperCase()+(r[k]<0?' disconnected':' connected to '+d.axes[r[k]]))
  if(r.reverse)issues.push(a+' direction inverted')
  const expected=guideScale(p,a)
  if(expected&&r.scale!==expected)issues.push(a+' scale differs from worksheet')
  if(r.drive!==r.scale)issues.push(a+' controller and drive scales differ')
  if(r.loss)issues.push(a+' simulated pulse loss '+r.loss+'%')
 }
 return {p,v,d,axes,plan,issues}
}
function dtStroke(m,index){
 const axes=m.axes,dist=Math.min(10,axes[index].travel*.5,axes[index].rate/12)
 if(dist<.001)throw Error('Increase virtual travel or rate for the axis test.')
 const move=jointMove(m.p,axes.map((a,j)=>({...a,from:0,to:j===index?dist:0})))
 const count=Math.max(1,Math.ceil(move.duration*10))
 if(count>1500)throw Error('Axis test exceeds 300 seconds. Check acceleration.')
 const frames=[]
 for(const returning of [false,true]){
  for(let i=1;i<=count;i++){
   const t=returning?1-i/count:i/count
   frames.push({positions:move.at(t).map(a=>a.position),phase:returning?'Return':'Advance',inputs:[],outputs:[],reason:''})
  }
 }
 return frames
}
function dtRun(m,index=0,fault=0,at=0){
 const {p,v,d,axes,plan}=m
 if(!Number.isInteger(index)||!v.rows[index]||!Number.isInteger(fault)||!dtFaults[fault]||!Number.isInteger(at)||at<0)throw Error('Choose an axis, event and scan')
 if(!plan&&fault>=8)throw Error('Stock and mark require a controller program.')
 const source=plan?mlRun(plan).frames:dtStroke(m,index)
 if(at>=(plan?.total??source.length))throw Error('Select an earlier event scan.')
 // Replay the applied ladder with a dropped contact from the selected scan.
 const plc=plan?newScan():null,frames=[]
 const state=v.rows.map(()=>({steps:0,rotor:0,count:0,residual:0,dir:1}))
 const nc=p.limitType===switchTypes[0]
 let reason='',cause='',peak=0
 for(const [n,f] of source.entries()){
  const event=n>=at?fault:0
  const before=state.map(s=>s.steps)
  const demand=f.positions.map((x,j)=>Math.round(x*v.rows[j].scale))
  const pulses=demand.map((x,j)=>x-before[j])
  let outputs=f.outputs,inputs=f.inputs
  if(plc){
   inputs=f.inputs.filter(k=>!(event===8&&k==='I4'||event===9&&k==='I5'||event===1&&k==='I6'))
   if(event===2&&!inputs.includes('I7'))inputs.push('I7')
   for(const k of plcInputs)plc.bits[k]=inputs.includes(k)
   scanPLC(plan.logic,plc)
   outputs=plcCoils.filter(k=>plc.bits[k])
   if(f.reason||f.outputs.some(k=>!outputs.includes(k)))reason=f.reason||'PLC gate blocked'
  }
  if(event===1||event===2)reason=dtFaults[event]
  const levels=v.rows.map((r,j)=>r.limit<0||event===4&&index===r.limit?true:(event===3&&index===r.limit)===nc)
  const trips=d.axes.filter((a,j)=>levels[j]===nc)
  if(!reason&&trips.length)reason='Limit '+trips.join(' + ')
  const inhibited=!!reason
  const enabled=!inhibited&&event!==7
  const channels=v.rows.map((r,j)=>{
   const s=state[j],axis=d.axes[j],unit=j<3?'mm':'°'
   if(!inhibited){
    s.steps=demand[j]
    if(pulses[j])s.dir=Math.sign(pulses[j])
   }
   const dir=(r.dir<0?1:pulses[r.dir]?Math.sign(pulses[r.dir]):state[r.dir].dir)*(r.reverse?-1:1)
   const received=enabled&&r.step>=0?Math.abs(pulses[r.step]):0
   const lost=received*r.loss/100+s.residual,missed=Math.floor(lost+1e-10)
   s.residual=lost-missed
   const jam=event===5&&j===index,freeze=event===6&&j===index
   if(!jam)s.rotor+=dir*(received-missed)
   const actual=s.rotor/r.drive
   if(!freeze)s.count=Math.round(actual*r.encoder)
   const measured=s.count/r.encoder,command=s.steps/r.scale,error=command-measured
   peak=Math.max(peak,Math.abs(error))
   if(!reason&&(actual< -1e-8||actual>axes[j].travel+1e-8))reason=axis+' travel exceeded'
   if(!reason&&Math.abs(error)>r.tolerance+1e-9)reason=axis+' following error'
   return {axis,unit,command,actual,measured,error,count:s.count,delta:inhibited?0:pulses[j],received,dir,level:levels[j],trip:levels[j]===nc}
  })
  const stage=plan?plan.program.steps[f.stage].name:f.phase
  const frame={ms:(n+1)*100,stage,inputs,outputs:reason?[]:outputs,channels,enabled:enabled&&!reason,event,reason}
  frames.push(frame)
  if(reason){
   cause=(event?dtFaults[event]:m.issues[0]||f.reason||'Tracking check')+' · '+dtAdvice[event]
   break
  }
 }
 return {frames,reason,cause,peak,complete:!reason,total:source.length,index,fault,at}
}
function dtSuite(m){
 const axisModel={...m,plan:null},checks=[]
 const add=(name,r,expected)=>{
  const observed=r.reason||'Complete'
  checks.push({name,expected,observed,pass:observed===expected,ms:r.frames.at(-1).ms,peak:r.peak})
 }
 for(const [i,a] of m.d.axes.entries()){
  for(const [fault,expect] of [[0,'Complete'],[3,'Limit '+a],[4,'Limit '+a],[5,a+' following error'],[6,a+' following error'],[7,a+' following error']]){
   const name=a+' · '+(fault?dtFaults[fault]:'Out and back')
   const run=dtRun(axisModel,i,fault)
   add(name,run,expect)
   if(!fault&&run.complete&&(!run.frames.some(f=>f.channels[i].count!==0)||run.frames.at(-1).channels[i].count!==0)){
    checks.at(-1).pass=false
    checks.at(-1).observed='Missing movement or return feedback'
   }
  }
 }
 for(const fault of [1,2])add(dtFaults[fault],dtRun(axisModel,0,fault),dtFaults[fault])
 if(m.plan){
  const normal=dtRun(m)
  add('Controller program',normal,'Complete')
  if(normal.complete){
   for(const [i,stage] of m.plan.program.steps.entries()){
    const at=m.plan.stages.slice(0,i).reduce((n,s)=>n+s.scans+1,0)
    for(const [fault,scenario] of [[8,3],[9,4]]){
     const expected=mlRun(m.plan,scenario,i).complete?'Complete':'PLC gate blocked'
     // For required contacts, verify the first blocked scan against Controller program.
     const start=at+Math.floor(m.plan.stages[i].scans/2)
     if(expected!=='Complete'){
      const result=dtRun(m,0,fault,start)
      add(stage.name+' · '+dtFaults[fault],result,expected)
      if(result.frames.length!==start+1)checks.at(-1).pass=false
     }
    }
   }
  }
 }
 return {issues:m.issues,checks,passed:checks.filter(c=>c.pass).length,ok:!m.issues.length&&checks.every(c=>c.pass)}
}
function dtFiles(p,raw,index=0,fault=0,at=0){
 const m=dtModel(p,raw),r=dtRun(m,index,fault,at),suite=dtSuite(m)
 const rows=[['Time ms','Stage','Event','Enabled','PLC outputs','Alarm','Axis','Unit','Command','Actual','Encoder','Error','Counts','STEP delta','Received','DIR','Limit high']]
 for(const f of r.frames)for(const a of f.channels)rows.push([f.ms,f.stage,dtFaults[f.event],+f.enabled,f.outputs.join(' '),f.reason,a.axis,a.unit,a.command,a.actual,a.measured,a.error,a.count,a.delta,a.received,a.dir,+a.level])
 return {'Trace.csv':csvTable(rows),'Commissioning.json':JSON.stringify({scope:'Virtual tests only. No physical validation. A stopped scan assumes instant inhibition.',board:p.board,profile:m.v,pins:m.d.map,...suite},null,2),
 'Run.json':JSON.stringify({mode:m.v.mode,axis:m.d.axes[index],event:dtFaults[fault],atScan:at+1,result:r.reason||'Complete',cause:r.cause,peak:r.peak,scans:r.frames.length},null,2)}
}
function dtBoard(m,frame,selected){
 const h=60+78*m.v.rows.length
 return `<svg viewBox="0 0 820 ${h}" role="group" aria-label="Virtual controller and axis connections">
 <rect width="820" height="${h}" fill="#10283c" rx="12"/>
 <rect x="16" y="16" width="200" height="${h-32}" rx="8" fill="#124e56" stroke="#369a9a"/>
 <text x="30" y="40" fill="#eefffa" font-weight="700">${esc(m.d.name)}</text>
 <text x="260" y="33" fill="#9ebbd2">DRIVE</text><text x="345" y="33" fill="#9ebbd2">TRAVEL</text>
 <text x="575" y="33" fill="#9ebbd2">FEEDBACK</text><text x="724" y="33" fill="#9ebbd2">LIMIT</text>
 ${frame.channels.map((c,i)=>{
  const y=81+78*i,r=m.v.rows[i],color=c.trip||Math.abs(c.error)>r.tolerance?'#ffa472':i===selected?'#63e4cb':'#a3bfd7'
  const rail=value=>345+200*Math.max(0,Math.min(1,value/m.axes[i].travel))
  const unit=i<3?'mm':'°'
  const connection=(key,tag,label,dy)=>{
   const n=r[key],pin=n<0?'Open':m.d.map[m.d.axes[n]+'_'+tag],ink=n===i?'#b1e0dc':'#ffb589'
   return `<g role="button" tabindex="0" data-wire="${i}:${key}" aria-label="${c.axis} ${tag} connection"><rect x="57" y="${y+dy-13}" width="150" height="18" rx="3" fill="#103f49"/><text x="64" y="${y+dy}" fill="${ink}" font-size="12">${label} · ${esc(pin)}</text><path d="M211 ${y+dy-4}H260" stroke="${ink}" stroke-width="2" ${n<0?'stroke-dasharray="4 6"':''}/></g>`
  }
  return `<g data-motor="${i}" role="button" tabindex="0" aria-label="Select ${c.axis} motor">
   <rect x="225" y="${y-34}" width="580" height="68" rx="8" fill="${i===selected?'#22465b':'#183449'}"/>
   <text x="29" y="${y+6}" font-size="20" fill="${color}">${c.axis}</text>
   <circle cx="284" cy="${y}" r="23" fill="#0d2235" stroke="${color}" stroke-width="2"/>
   <path transform="rotate(${(c.actual*r.drive%200)*1.8} 284 ${y})" d="M284 ${y}v-18" stroke="${color}" stroke-width="4"/>
   <path d="M309 ${y}H545" stroke="#7796ad" stroke-width="4"/>
   <rect x="${rail(c.actual)-8}" y="${y-12}" width="16" height="24" rx="3" fill="${color}"/>
   <path d="M${rail(c.command)} ${y-12}v24" stroke="white" stroke-dasharray="3 3"/>
   <text x="440" text-anchor="middle" y="${y-16}" fill="white">${fmt(c.actual)} ${unit}</text>
   <text x="365" y="${y+22}" fill="#b5cadb" font-size="12">of ${m.axes[i].travel} ${unit}</text>
   <text x="575" y="${y-4}" fill="${color}">${c.count} ct</text>
   <text x="575" y="${y+17}" fill="#bad1e3" font-size="12">Δ ${fmt(c.error)} ${unit}</text>
   <circle cx="730" cy="${y-2}" r="6" fill="${c.trip?'#ff9262':'#6ae0bf'}"/>
   <text x="744" y="${y+3}" fill="#eff7fc" font-size="12">${c.level?'High':'Low'}</text></g>
   ${connection('step','STEP','STEP',-17)}${connection('dir','DIR','DIR',4)}${connection('limit','LIMIT','LIMIT',25)}`
 }).join('')}</svg>`
}
function dtPlot(run,cursor,index){
 const start=Math.max(0,Math.min(cursor-60,run.frames.length-90))
 const samples=run.frames.slice(start,start+90),channels=samples.map(f=>f.channels[index])
 const x=i=>107+i*690/Math.max(1,samples.length-1)
 const values=channels.flatMap(c=>[c.command,c.actual,c.measured])
 const low=Math.min(0,...values),range=Math.max(.001,Math.max(...values)-low)
 const path=(name,color,dash)=>'<polyline fill="none" stroke="'+color+'" stroke-width="2.5" stroke-dasharray="'+dash+'" points="'+channels.map((c,i)=>x(i)+','+(77-61*(c[name]-low)/range)).join(' ')+'"/>'
 const rows=[['STEP activity',f=>f.channels[index].delta!==0],['DIR positive',f=>f.channels[index].dir>0],['Encoder Δ',(f,i)=>f.channels[index].count!==(run.frames[start+i-1]?.channels[index].count||0)],['Limit high',f=>f.channels[index].level],['Enable',f=>f.enabled]]
 return `<svg viewBox="0 0 820 254" aria-label="Position and signal history by scan" role="img"><rect width="820" height="254" rx="10" fill="#10283c"/>
 <text x="12" y="28" fill="white">Position</text>
 ${path('command','#ffffff','5 5')}${path('actual','#5bdbbd','none')}${path('measured','#ffbf74','2 5')}
 ${rows.map(([label,fn],j)=>{
  const y=110+j*27
  return '<text x="12" y="'+y+'" fill="#d0e4ee">'+label+'</text><path stroke="#5adfc7" stroke-width="2" fill="none" d="M107 '+(y-(fn(samples[0],0)?13:0))+samples.map((f,i)=>' V'+(y-(fn(f,i)?13:0))+' H'+(i===samples.length-1?800:x(i+1))).join('')+'"/>'
 }).join('')}
 <path stroke="#ffbf74" stroke-dasharray="4 3" d="M${x(cursor-start)} 6V226"/>
 <text x="107" y="244" fill="#b2cbdc">${samples[0].ms} ms</text><text x="796" y="244" text-anchor="end" fill="#b2cbdc">${samples.at(-1).ms} ms</text></svg>`
}
function dtView(){
 return `<div class="spread"><h2>Controller digital twin</h2><div class="row"><button id="dtReset">Reload project settings</button><button id="dtZip">Trace ZIP</button><button id="dtSave" class="primary">Apply twin</button></div></div>
 <p>Offline simulation · 100 ms per scan. Motion stops instantly on a modeled trip. No electrical, inertia or stopping-distance validation.</p>
 <div class="dtGrid"><div><div class="panel"><h3>Virtual hardware</h3>
 <div class="fields"><label>Motion source<select id="dtMode"><option>Axis test</option><option ${job.motionLab?'':'disabled'}>Program</option></select></label><label>Axis<select id="dtAxis"></select></label></div>
 <p id="dtHint"></p><div id="dtConfig"></div>
 <p>Select a pin on the diagram to open or restore its virtual connection. Machine wiring stays unchanged.</p><div id="dtIssues" class="bad"></div></div>
 <div class="panel"><h3>Fault injection</h3><label>Event<select id="dtFault"></select></label>
 <label>Start at scan<input type="number" id="dtAt" min="1" value="1"></label>
 <div class="row"><button id="dtInject">Inject here</button><button id="dtClear">Clear event</button></div>
 <p>Faults persist from the chosen scan. A normally open limit may hide a wire break.</p></div></div>
 <div><div class="panel"><div class="spread"><h3 id="dtStage">Controller</h3><div class="row"><button id="dtStart">Rewind</button><button id="dtStep">Step scan</button><button id="dtPlay" class="primary">Play</button><button id="dtEnd">End</button></div></div>
 <div id="dtError" class="bad" role="alert"></div><div id="dtVisual"><div id="dtBoard"></div><input id="dtTime" aria-label="Twin scan" type="range" min="0" value="0">
 <div id="dtState" role="status"></div><p id="dtNotice"></p>
 <div class="spread"><h3 id="dtScope">Signal history</h3><span>White command · Green motor · Amber encoder</span></div><div id="dtChart"></div>
 <p>The motor symbol uses 200 pulses per turn. STEP activity means one or more pulses per scan. The plot cannot resolve individual pulse widths.</p></div></div>
 <div class="panel"><div class="spread"><h3>Virtual commissioning</h3><button id="dtTest">Run checks</button></div><div id="dtResults">Test each axis, motor, limit and feedback channel with separate fault cases.</div></div>
 </div></div>`
}
function startTwin(trial){
 const p=job,el=k=>$('#dt'+k),axes=[...'XYZAB'.slice(0,p.axes)]
 let draft=trial?dtClean(trial):p.digitalTwin?dtClean(p.digitalTwin):dtDefault(p),selected=0,model,run,cursor=0,playing=false
 const options=(arr,offset=0)=>arr.map((s,i)=>'<option value="'+(i+offset)+'">'+esc(s)+'</option>').join('')
 el('Axis').innerHTML=options(axes)
 function pause(){
  clearInterval(ticker);playing=false;el('Play').textContent='Play'
 }
 function frame(){
  const f=run.frames[cursor],c=f.channels[selected],unit=c.unit
  el('Stage').textContent=f.stage+' · '+f.ms+' ms'
  el('Time').value=cursor
  el('Step').disabled=cursor===run.frames.length-1
  el('Board').innerHTML=dtBoard(model,f,selected)
  el('Chart').innerHTML=dtPlot(run,cursor,selected)
  el('Scope').textContent=c.axis+' signal history'
  el('State').textContent='Scan '+(cursor+1)+' / '+run.total+' · '+c.axis+' target '+fmt(c.command)+' '+unit+' · Encoder '+fmt(c.measured)+' '+unit+' · Sent '+c.delta+' · Received '+c.received+' · '+(f.enabled?'Enabled':'Disabled')
  const status=el('Notice')
  status.className=f.reason?'bad':''
  status.textContent=(f.reason?'Latched · '+f.reason+' · '+run.cause:f.event?dtFaults[f.event]+' · No trip at this scan':cursor===run.frames.length-1?'Simulation complete':'Monitoring')+(model.plan?' · PLC outputs '+(f.outputs.join(', ')||'off'):'')
  if(cursor===run.frames.length-1)pause()
 }
 function simulate(keep=0){
  pause()
  el('Results').textContent='Run checks to review this configuration.'
  el('Error').textContent=el('Issues').textContent=''
  el('Visual').hidden=true
  const controls=['Save','Zip','Test','Play','Step','Start','End','Inject']
  controls.forEach(k=>el(k).disabled=true)
  try{
   model=dtModel(p,draft)
   el('Issues').textContent=model.issues.join(' · ')
   run=dtRun(model,selected,+el('Fault').value,el('At').valueAsNumber-1)
   cursor=Math.min(keep,run.frames.length-1)
   el('At').max=run.total;el('Time').max=run.frames.length-1
   controls.forEach(k=>el(k).disabled=false)
   el('Visual').hidden=false
   frame()
  }catch(e){el('Error').textContent=e.message}
 }
 function config(){
  const r=draft.rows[selected],unit=selected<3?'mm':'degree'
  el('Mode').value=draft.mode;el('Axis').value=selected
  el('Hint').textContent=draft.mode==='Program'?'Replays the applied Controller program. The chosen axis receives the injected event.':'Out-and-back move on one axis. Apply a Controller program for coordinated motion.'
  if(!r){el('Config').innerHTML='';return}
  const defs=[['step','STEP source'],['dir','DIR source'],['limit','Limit sensor'],['reverse','Motor direction'],['scale','Command steps / '+unit],['drive','Drive steps / '+unit],['encoder','Counts / '+unit],['tolerance','Max error · '+unit],['loss','Pulse loss · %']]
  el('Config').innerHTML='<div class="fields">'+defs.map(([k,title],i)=>'<label>'+title+(i<4?'<select id="dt_'+k+'">'+(i===3?options(['Normal','Reverse']):options(['Open',...axes],-1))+'</select>':'<input type="number" step="any" id="dt_'+k+'">')+'</label>').join('')+'</div>'
  for(const [i,[key]] of defs.entries()){
   const x=el('_'+key)
   x.value=key==='reverse'?+r[key]:r[key]
   x.oninput=()=>{
    r[key]=i<3?+x.value:i===3?x.value==='1':x.valueAsNumber
    simulate(cursor)
   }
  }
 }
 function resetEvent(){
  el('Fault').innerHTML=options(draft.mode==='Program'?dtFaults:dtFaults.slice(0,8))
  el('At').value=1
  config();simulate()
 }
 function select(i){
  selected=i;config()
  if(!model||!model.plan){el('At').value=1;simulate()}
  else simulate(cursor)
 }
 el('Axis').onchange=e=>select(+e.target.value)
 el('Mode').onchange=e=>{draft.mode=e.target.value;resetEvent()}
 el('Reset').onclick=()=>{draft=dtDefault(p);selected=0;resetEvent()}
 el('Board').onclick=e=>{
  const wire=e.target.closest('[data-wire]'),motor=e.target.closest('[data-motor]')
  if(wire){
   const [i,k]=wire.dataset.wire.split(':'),row=draft.rows[i]
   row[k]=row[k]===-1?+i:-1
   config();simulate(cursor)
  }else if(motor)select(+motor.dataset.motor)
 }
 el('Board').onkeydown=e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();el('Board').onclick(e)}
 }
 el('Fault').onchange=()=>{el('At').value=cursor+1;simulate(cursor)}
 el('At').onchange=()=>simulate(cursor)
 el('Inject').onclick=()=>{
  if(!+el('Fault').value){toast('Choose an event first.');return}
  el('At').value=cursor+1;simulate(cursor)
 }
 el('Clear').onclick=()=>{el('Fault').value=0;el('At').value=1;simulate(cursor)}
 el('Time').oninput=e=>{pause();cursor=+e.target.value;frame()}
 el('Start').onclick=()=>{pause();cursor=0;frame()}
 el('End').onclick=()=>{pause();cursor=run.frames.length-1;frame()}
 el('Step').onclick=()=>{pause();cursor=Math.min(run.frames.length-1,cursor+1);frame()}
 el('Play').onclick=()=>{
  if(playing){pause();return}
  if(cursor===run.frames.length-1){cursor=0;frame()}
  if(run.frames.length===1)return
  playing=true;el('Play').textContent='Pause'
  ticker=setInterval(()=>{cursor++;frame()},100)
 }
 el('Test').onclick=()=>safe(()=>{
  pause()
  const s=dtSuite(model)
  el('Results').innerHTML='<p class="'+(s.ok?'':'bad')+'">'+s.passed+' / '+s.checks.length+' checks matched · '+(s.ok?'Simulation only':'Review required')+'</p>'+
   '<div class="dtChecks">'+s.checks.map(t=>'<div class="spread '+(t.pass?'':'bad')+'"><b>'+esc(t.name)+'</b><span>'+esc(t.observed)+(t.pass?' ✓':' · expected '+esc(t.expected))+'</span></div>').join('')+'</div>'
 })
 el('Save').onclick=()=>safe(()=>{
  pause();job=validate({...job,digitalTwin:dtClean(draft)});markDirty();toast('Twin applied. Save the project.')
 })
 el('Zip').onclick=()=>safe(()=>{
  pause();download('Omega-twin.zip',engineeringZip(dtFiles(p,draft,selected,run.fault,run.at)),'application/zip')
 })
 resetEvent()
 if(trial)toast('Cabinet signal trial. Apply twin to keep these assignments.')
}
