// Linear, rest-to-rest planning only. No hardware settings are written.
const dvtMotors=['Stepper','Closed-loop stepper','Pulse servo']
const dvtFields={
 steps:['Full steps / rev',1,100000,true],micro:['Microsteps',1,1024,true],
 pulses:['Command pulses / rev',1,1e7,true],counts:['Encoder counts / rev',1,1e8,true],
 lag:['Feedback delay · ms',0,5000],error:['Error limit · mm',.00001,1000],
 lead:['Screw lead · mm/rev',.001,10000],pitch:['Belt pitch · mm',.1,100],teeth:['Pulley teeth',1,1000,true],
 ratio:['Motor rev / output rev',.001,10000],eff:['Efficiency · %',1,100],
 mass:['Moving mass · kg',.001,1e5],force:['Opposing load · N',0,1e6],inertia:['Rotor inertia · kg cm²',0,1e5],
 torque:['Available torque · N m',.001,1e5],rpm:['Speed limit · rpm',1,1e6],hz:['Pulse limit · Hz',1,1e8],
 distance:['Test stroke · mm',0,1e5],rate:['Feed · mm/min',1,1e5],accel:['Acceleration · mm/s²',.001,1e6]
}
function dvtDefault(p){
 const setup=p[axisMode(p)]
 return {bench:benchDefault(p.axes),rows:Array.from({length:p.axes},(_,i)=>{
  const a=setup?.rows[i],kind=dvtMotors[Math.max(0,driveTypes.indexOf(setup?.drive||p.driverType))]
  const travel=[p.travelX,p.travelY,p.travelZ][i]||100
  const base={kind,mechanism:'Screw',vertical:false,steps:200,micro:8,pulses:10000,counts:10000,lag:2,error:.25,
   lead:5,pitch:5,teeth:20,ratio:1,eff:90,mass:5,force:20,inertia:.5,torque:1,rpm:1500,hz:30000,
   distance:Math.min(travel,[80,50,10,0,0][i]),rate:Math.max(1,Math.min(1200,p.maxFeed||1200)),accel:150}
  if(a){
   const next={...base,lead:a.lead,ratio:a.ratio,rate:a.rate,accel:a.accel}
   if(kind===dvtMotors[2])next.pulses=a.pulses
   else{next.steps=a.pulses;next.micro=a.micro}
   for(const [k,[,min,max]] of Object.entries(dvtFields))if(next[k]<min||next[k]>max)next[k]=base[k]
   return next
  }
  return base
 })}
}
function dvtClean(v){
 if(!Array.isArray(v?.rows)||v.rows.length<2||v.rows.length>5)throw Error('Use 2–5 linear drive rows.')
 return {bench:benchClean(v.bench,v.rows.length),rows:v.rows.map((a,i)=>{
  if(!dvtMotors.includes(a?.kind)||!['Belt','Screw'].includes(a.mechanism)||typeof a.vertical!=='boolean')throw Error('Check motor, orientation and transmission.')
  const row={kind:a.kind,mechanism:a.mechanism,vertical:a.vertical}
  for(const [k,[name,min,max,whole]] of Object.entries(dvtFields)){
   if(!Number.isFinite(a[k])||a[k]<min||a[k]>max||whole&&!Number.isInteger(a[k]))throw Error('XYZAB'[i]+' · '+name+' requires '+(whole?'an integer ':'')+'from '+min+' to '+max+'.')
   row[k]=a[k]
  }
  return row
 })}
}
function dvtRun(p,v,fault=-1){
 const {rows}=dvtClean(v),issues=[]
 if(rows.length!==p.axes)issues.push('Axis count changed. Reload project axes.')
 const active=rows.filter(a=>a.distance>0)
 if(!active.length)issues.push('Enter at least one nonzero stroke.')
 // A common path fraction keeps every moving axis synchronized, including short moves.
 const acc=active.length?Math.min(...active.map(a=>a.accel/a.distance)):1
 const speed=active.length?Math.min(Math.sqrt(acc),...active.map(a=>a.rate/60/a.distance)):1
 const ramp=speed/acc,total=active.length?1/speed+ramp:0
 function fraction(t){
  if(t<=0)return 0
  if(t>=total)return 1
  if(t<ramp)return acc*t*t/2
  if(t>total-ramp)return 1-acc*(total-t)**2/2
  return speed*(t-ramp/2)
 }
 const axes=rows.map((a,i)=>{
  const name='XYZAB'[i],travel=[p.travelX,p.travelY,p.travelZ][i]
  const pitch=(a.mechanism==='Screw'?a.lead:a.pitch*a.teeth)/a.ratio
  const scale=(a.kind===dvtMotors[2]?a.pulses:a.steps*a.micro)/pitch
  const closed=a.kind!==dvtMotors[0],resolution=closed?pitch/a.counts:null
  const hz=a.rate*scale/60,rpm=a.rate/pitch
  const force=a.force+a.mass*(a.accel/1000+(a.vertical?9.80665:0))
  const torque=force*pitch/(2000*Math.PI*a.eff/100)+a.inertia*1e-4*2*Math.PI*a.accel/pitch
  const warn=s=>issues.push(name+' · '+s)
  if(!Number.isSafeInteger(Math.round(a.distance*scale)))warn('Command count exceeds numeric precision.')
  if(travel&&a.distance>travel)warn('Stroke exceeds project travel.')
  if(hz>a.hz)warn('Pulse limit exceeded. Reduce feed or command resolution.')
  if(rpm>a.rpm)warn('Motor speed exceeds limit.')
  if(torque>a.torque)warn('Estimated torque exceeds available torque.')
  if(a.distance&&a.distance*scale<1)warn('Stroke is shorter than one command pulse.')
  if(closed&&resolution>a.error)warn('Encoder increment exceeds error limit.')
  if(!closed&&fault===i)warn('No encoder configured for the selected fault.')
  const ceiling=Math.min(a.rpm*pitch,a.hz*60/scale)
  const fixed=(a.force+(a.vertical?a.mass*9.80665:0))*pitch/(2000*Math.PI*a.eff/100)
  const perAccel=a.mass/1000*pitch/(2000*Math.PI*a.eff/100)+a.inertia*1e-4*2*Math.PI/pitch
  const maxAccel=Math.max(0,(a.torque-fixed)/perAccel)
  const quantized=t=>Math.round(a.distance*fraction(t)*scale)/scale
  const sample=t=>{
   const target=a.distance*fraction(t),command=quantized(t)
   const feedback=closed?(fault===i?0:Math.round(quantized(t-a.lag/1000)/resolution)*resolution):null
   return {target,command,feedback,error:closed?Math.abs(command-feedback):null}
  }
  const peak=Math.max(...Array.from({length:201},(_,j)=>sample(total*j/200).error||0))
  if(closed&&fault===i)warn('Encoder frozen at zero.')
  if(peak>a.error)warn('Following error exceeds limit.')
  return {name,ceiling,maxAccel,pitch,scale,rpm,hz,torque,resolution,peak,sample,feed:a.distance*speed*60,acceleration:a.distance*acc}
 })
 const bench=benchRun(p,v,axes)
 return {axes,total,ramp,bench,issues:[...issues,...bench.issues]}
}
const dvtNum=n=>n===null?'—':String(+n.toPrecision(6))
function dvtCompare(p,v,fault){
 return [100,75,50].map(percent=>{
  const trial={rows:v.rows.map(a=>({...a,rate:Math.max(1,a.rate*percent/100)}))}
  return {percent,run:dvtRun(p,trial,fault)}
 })
}
function dvtFiles(p,v,run,fault){
 const rows=[['Time s','Axis','Target mm','Command mm','Feedback mm','Error mm']]
 for(let j=0;j<=200;j++)for(const axis of run.axes){
  const t=run.total*j/200,x=axis.sample(t)
  rows.push([t,axis.name,x.target,x.command,x.feedback??'',x.error??''])
 }
 return {
  ...benchFiles(v,run),
  'Drives.json':JSON.stringify({format:'Omega drives 1',study:v},null,2),
  'Move.csv':csvTable(rows),
  'Comparison.csv':csvTable([['Feed setting %','Axis','Total s','Peak feed mm/min','Sampled peak error mm'],...dvtCompare(p,v,fault).flatMap(q=>q.run.axes.map(a=>[q.percent,a.name,q.run.total,a.feed,a.resolution?a.peak:'']))]),
  'Sizing.csv':csvTable([['Axis','mm per motor rev','Pulses/mm','Configured rpm','Configured Hz','Estimated N m','Move mm/min','Move mm/s^2','Encoder mm/count','Peak error mm'],...run.axes.map(a=>[a.name,a.pitch,a.scale,a.rpm,a.hz,a.torque,a.feed,a.acceleration,a.resolution??'',a.resolution?a.peak:''])]),
  'Review.txt':['Virtual drive study only. No device settings written.',benchScope,'Reference scaling assumes 0 to maximum Hz across the full signal range. Verify vendor parameters, motor cooling, braking and speed limits independently.',
   'Encoder freeze · '+(fault<0?'None':'XYZAB'[fault]),'Move seconds · '+run.total,...run.issues,
   'Estimates use entered limits, opposing force, positive lift and rotor inertia. Check real torque curves, braking, friction, resonance and all safety limits independently.'].join('\n')
 }
}
function dvtView(){
 return `<section class="panel" id="dvtHome">
 <div class="spread"><h2>Motion drives</h2><div class="row"><button id="dvtReload">Reload project axes</button><button id="dvtImport">Import study</button><button id="dvtApply" class="primary">Apply study</button><button id="dvtZip">Export ZIP</button></div></div>
 <p>Offline axis and spindle sizing · No controller settings change. Verify example values against the motor and driver datasheets.</p>
 <div class="spread"><div id="dvtAxes" class="row"></div><div class="row"><button id="dvtMotion" class="primary">Axis sizing</button><button id="dvtBench">Motor &amp; VFD</button></div></div>
 <div id="dvtStudy">${benchView()}</div><div id="dvtLinear">
 <div id="dvtDesk"><div>
 <h3>Motor and driver</h3><div class="dvtGrid">
 <label>Motor<select id="dvtKind"></select></label><label>Transmission<select id="dvtMechanism"><option>Screw</option><option>Belt</option></select></label>
 <label>Load direction<select id="dvtVertical"><option value="0">Horizontal</option><option value="1">Vertical lift</option></select></label></div>
 <div id="dvtFields"></div></div>
 <div><div id="dvtMetrics"></div>
 <div id="dvtStatus" role="status"></div>
 <div id="dvtTest">
 <h3>Synchronized move</h3><p id="dvtTime"></p>
 <label>Test condition<select id="dvtFault"></select></label>
 <div id="dvtPlot"></div>
 <label>Move timeline<input id="dvtSeek" type="range" min="0" max="200" value="100"></label>
 <div class="spread"><button id="dvtPlay">Play</button><span id="dvtClock"></span></div>
 <div id="dvtPositions"></div></div>
 <p id="dvtExplain"></p></div></div>
 <div id="dvtTable"></div>
 <div id="dvtCompare"><h3>Feed comparison</h3><p id="dvtLimits"></p><div id="dvtTrials"></div></div>
 </div><p id="dvtInfo" role="status"></p>
 <p>Set a stroke to zero to leave that axis stationary. Torque uses the configured acceleration, opposing load and motor inertia. Enter torque available at speed. Feedback models a fixed delay and encoder rounding. Confirm hardware limits, braking and vertical load retention independently.</p>
 </section>`
}
function startDriveTune(){
 const el=k=>$('#dvt'+k),root=el('Home')
 let draft=structuredClone(job.driveStudy||dvtDefault(job)),selected=0,run,timer
 const input=k=>root.querySelector('[data-dvt="'+k+'"]')
 const current=()=>draft.rows[selected]
 const bench=benchBind(el,()=>draft,()=>selected,changed)
 el('Motion').onclick=()=>switchView(false)
 el('Bench').onclick=()=>switchView(true)
 function switchView(active){
  el('Study').hidden=!active
  el('Linear').hidden=active
  el('Bench').className=active?'primary':''
  el('Motion').className=active?'':'primary'
  render()
 }
 el('Study').hidden=true
 el('Kind').replaceChildren(...dvtMotors.map(k=>new Option(k,k)))
 el('Fields').innerHTML=[['Drive and feedback','steps micro pulses counts lag error rpm hz'],['Transmission and load','lead pitch teeth ratio eff mass force inertia torque'],['Test move','distance rate accel']].map(([name,fields])=>'<h3>'+name+'</h3><div class="dvtGrid">'+fields.split(' ').map(k=>{
  const [label,min,max,whole]=dvtFields[k]
  return '<label>'+label+'<input data-dvt="'+k+'" min="'+min+'" max="'+max+'" type="number" step="'+(whole?1:'any')+'"></label>'
 }).join('')+'</div>').join('')
 function stop(){clearInterval(timer);timer=null;el('Play').textContent='Play'}
 function position(){
  if(!run)return
  const index=+el('Seek').value,t=run.total*index/200
  el('Clock').textContent=dvtNum(t)+' s · '+index/2+'%'
  el('Positions').innerHTML=assistTable(['Axis','Command mm','Encoder mm','Error mm'],run.axes.map(a=>{
   const x=a.sample(t)
   return [a.name,...[x.command,x.feedback,x.error].map(dvtNum)]
  }))
  el('Cursor').setAttribute('x1',index*2+10);el('Cursor').setAttribute('x2',index*2+10)
 }
 function render(){
  stop()
  const row=current(),servo=row.kind===dvtMotors[2],belt=row.mechanism==='Belt'
  for(const k of Object.keys(dvtFields)){
   input(k).parentElement.hidden=['steps','micro'].includes(k)?servo:k==='pulses'?!servo:['counts','lag','error'].includes(k)?row.kind===dvtMotors[0]:k==='lead'?belt:['pitch','teeth'].includes(k)?!belt:false
  }
  const fault=+el('Fault').value
  try{run=dvtRun(job,draft,fault)}
  catch(e){run=null;el('Status').textContent=e.message;el('Status').className='dvtAlert'}
  el('Zip').disabled=el('Apply').disabled=el('Test').hidden=el('Compare').hidden=!run
  bench.draw(run,el('Status').textContent)
  if(!run){
   for(const k of ['Metrics','Table','Explain'])el(k).textContent=''
   return
  }
  el('Apply').disabled=draft.rows.length!==job.axes
  const a=run.axes[selected],issues=run.issues
  el('Limits').textContent=a.name+' · Speed and pulse ceiling '+dvtNum(a.ceiling)+' mm/min · Torque-only acceleration ceiling '+dvtNum(a.maxAccel)+' mm/s². These estimates omit safety margins. Each trial scales all feed settings with a 1 mm/min minimum.'
  el('Trials').innerHTML=assistTable(['Feed settings','Move time · s',a.name+' peak mm/min',a.name+' peak error mm','Review'],dvtCompare(job,draft,fault).map(q=>{
   const x=q.run.axes[selected]
   return [q.percent+'%',dvtNum(q.run.total),dvtNum(x.feed),dvtNum(x.resolution?x.peak:null),q.run.issues.length===1?'1 flag':q.run.issues.length+' flags']
  }))
  el('Status').textContent=issues.join(' • ')||'Within entered limits for this model.'
  el('Status').className=issues.length?'dvtAlert':''
  el('Metrics').innerHTML=[['Pulses / mm',a.scale],['Motor rpm',a.rpm],['Pulse rate · Hz',a.hz],['Demand · N m',a.torque],['Encoder mm/count',a.resolution],['Peak error · mm',a.resolution?a.peak:null]].map(([k,n])=>'<div>'+k+'<strong>'+dvtNum(n)+'</strong></div>').join('')
  el('Time').textContent=dvtNum(run.total)+' s · '+(run.total===0?'Stationary':run.total<=2*run.ramp+1e-10?'Triangular':'Trapezoidal')+' · '+a.name+' position'
  const max=Math.max(row.distance,1e-9, a.sample(run.total).command,a.sample(run.total).feedback||0)
  function curve(key,color){
   const points=Array.from({length:201},(_,i)=>(10+i*2)+','+(120-110*a.sample(i*run.total/200)[key]/max))
   return '<polyline points="'+points.join(' ')+'" stroke="'+color+'" stroke-width="2" fill="none"/>'
  }
  el('Plot').innerHTML='<svg viewBox="0 0 420 132" role="img" aria-label="Position over time"><path d="M10 10V120H410 M10 65H410" fill="none" stroke="#46647a"/>'+curve('command','#5eeee1')+(a.resolution?curve('feedback','#ffbe60'):'')+'<line id="dvtCursor" y1="4" y2="128" stroke="white"/></svg><small>Teal · Command'+(a.resolution?'　 Amber · Encoder':'　 Open loop')+'</small>'
  el('Explain').textContent=a.name+' · '+dvtNum(a.pitch)+' mm per motor revolution · '+dvtNum(a.feed)+' mm/min peak simulated feed. Playback uses a fixed preview speed.'
  el('Table').innerHTML=assistTable(['Axis','Motor','Pulses/mm','Move mm/min','Move mm/s²','Est. N m','Available N m'],run.axes.map((x,i)=>[x.name,draft.rows[i].kind,...[x.scale,x.feed,x.acceleration,x.torque,draft.rows[i].torque].map(dvtNum)]))
  position()
 }
 function select(i){
  selected=i
  bench.sync()
  const r=current()
  el('Kind').value=r.kind;el('Mechanism').value=r.mechanism;el('Vertical').value=+r.vertical
  for(const k of Object.keys(dvtFields))input(k).value=r[k]
  Array.from(el('Axes').children).forEach((b,j)=>b.className=i===j?'primary':'')
  render()
 }
 function load(v){
  draft=v
  el('Axes').replaceChildren(...v.rows.map((r,i)=>{
   const b=document.createElement('button');b.textContent='Axis '+'XYZAB'[i];b.onclick=()=>select(i);return b
  }))
  el('Fault').replaceChildren(new Option('Normal feedback','-1'),...v.rows.map((r,i)=>new Option('Freeze encoder · '+'XYZAB'[i],i)))
  select(0)
 }
 function changed(){el('Info').textContent='Draft changed. Apply the study and save the project to keep it.';render()}
 for(const k of Object.keys(dvtFields))input(k).oninput=()=>{current()[k]=input(k).valueAsNumber;bench.clearTravel();changed()}
 for(const [k,prop] of [['Kind','kind'],['Mechanism','mechanism'],['Vertical','vertical']])el(k).onchange=()=>{
  if(Object.keys(dvtFields).some(n=>!input(n).validity.valid||!Number.isFinite(current()[n]))){
   el(k).value=k==='Vertical'?+current().vertical:current()[prop]
   el('Info').textContent='Correct the invalid axis settings before changing the drive type.'
   return
  }
  bench.clearTravel();current()[prop]=k==='Vertical'?el(k).value==='1':el(k).value;changed()
 }
 el('Seek').oninput=()=>{stop();position()}
 el('Fault').onchange=render
 el('Play').onclick=()=>{
  if(timer)return stop()
  if(+el('Seek').value===200)el('Seek').value=0
  el('Play').textContent='Pause'
  timer=setInterval(()=>{
   const n=+el('Seek').value+1
   el('Seek').value=n;position();if(n>=200)stop()
  },25)
 }
 linkCleanup=()=>{stop();linkCleanup=()=>{}}
 el('Reload').onclick=()=>{if(confirm('Replace the study with project axes and example loads?')){load(dvtDefault(job));changed()}}
 el('Apply').onclick=()=>safe(()=>{
  job=validate({...job,driveStudy:dvtClean(draft)});markDirty()
  el('Info').textContent='Study applied. Save the project to retain it. Test faults are session-only.'
 })
 el('Zip').onclick=()=>safe(()=>download('Drive-study.zip',engineeringZip(dvtFiles(job,dvtClean(draft),run,+el('Fault').value)),'application/zip'))
 el('Import').onclick=()=>pick('.json',raw=>{
  if(!root.isConnected)return
  const f=JSON.parse(raw)
  if(f.format!=='Omega drives 1')throw Error('Select Drives.json from a drive study.')
  const v=dvtClean(f.study)
  if(confirm('Replace this draft?')){load(v);changed()}
 })
 load(draft)
}
