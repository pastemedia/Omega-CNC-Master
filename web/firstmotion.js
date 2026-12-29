// First-motion studies are separate from applied machine settings and hardware.
const fmScope='Virtual linear axes only. All physical outputs remain off. Bench observations are entered manually. Verify guarding, stop circuits, ratings, travel and calibration independently.'
const fmDirections=['Unrecorded','As expected','Reversed']
const fmInputs=['Unrecorded','Low','High']
const fmAux=['None','Vacuum','Air assist','Coolant','Clamp']
const fmChannels=['Off',...Array.from({length:8},(_,i)=>'Q'+i)]
function fmKey(p){
 return platformHash([p.id,p.machineModel,p.revision,p.board,p.controller,p.axes,p.ioMap,p.ports,p.limitType,p.driverType,p.travelX,p.travelY,p.travelZ,p.maxFeed,p.wizardSpec,p[axisMode(p)],p.driveStudy,p.homing,p.layoutPlan,p.components])
}
function fmSeed(p){
 const sheet=p[axisMode(p)]?.rows||p.wizardSpec?.rows
 const drive=p.driveStudy?.rows.length===p.axes?dvtClean(p.driveStudy):dvtDefault(p)
 const home=structuredClone(p.homing||homeDefaults(p))
 const observations=drive.rows.map((a,i)=>{
  const r=sheet?.[i]
  const travel=[p.travelX,p.travelY,p.travelZ][i]||r?.travel||100
  if(!p.driveStudy&&r){
   Object.assign(a,{lead:r.lead,ratio:r.ratio,accel:r.accel,rate:r.rate})
   if(a.kind===dvtMotors[2])a.pulses=r.pulses
   else{a.steps=r.pulses;a.micro=r.micro}
  }
  if(!p.homing&&r)home[i].negative=r.negative
  if(!p.driveStudy&&p.maxFeed>0)a.rate=Math.min(a.rate,p.maxFeed)
  if(!p.driveStudy||!a.distance)a.distance=Math.min(10,travel/4)
  drive.bench.axes[i].actual=null
  return {travel,reverse:r?.reverse??false,direction:fmDirections[0],idle:fmInputs[0],hit:fmInputs[0],released:fmInputs[0],forward:null,back:null,tolerance:drive.bench.axes[i].tolerance}
 })
 const head=p.layoutPlan?.head||'No head',limit=p.layoutPlan?.rpm||0
 return {key:fmKey(p),drive,home,observations,head,limit,target:head.startsWith('Spindle')?limit/2:0,tool:'Off',aux:'None',channel:'Off'}
}
function fmClean(raw){
 const drive=dvtClean(raw?.drive),n=drive.rows.length
 const home=cleanHome({axes:n},raw.home)
 const {key,head,limit,target,tool,aux,channel}=raw
 if(typeof key!=='string'||!/^[0-9a-f]{8}$/.test(key)||!toolHeads.includes(head)||!fmAux.includes(aux)||![tool,channel].every(c=>fmChannels.includes(c)))throw Error('Check study, head and output selection.')
 const number=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max
 if(![limit,target].every(x=>number(x,0,200000)))throw Error('Enter a nonnegative tool rating and request up to 200000.')
 if(!Array.isArray(raw.observations)||raw.observations.length!==n)throw Error('Check measurement rows.')
 const observations=raw.observations.map(({travel,reverse,direction,idle,hit,released,forward,back,tolerance},i)=>{
  if(!number(travel,.01,100000)||!number(tolerance,.00001,100)||typeof reverse!=='boolean'||!fmDirections.includes(direction)||![idle,hit,released].every(x=>fmInputs.includes(x))||
    ![forward,back].every(x=>x===null||number(x,0,100000)))throw Error('XYZAB'[i]+' · Check travel, measurements and tolerance.')
  return {travel,reverse,direction,idle,hit,released,forward,back,tolerance}
 })
 return {key,drive,home,observations,head,limit,target,tool,aux,channel}
}
function fmRun(p,raw){
 const v=fmClean(raw)
 if(v.key!==fmKey(p)||p.axes!==v.drive.rows.length)throw Error('Machine settings changed. Reload project values and repeat the observations.')
 const map=checkedDesign(p).map,q={...p,homing:v.home},issues=[],pending=[],traces=[],cases=[]
 const axes=v.drive.rows.map((a,i)=>{
  const name='XYZAB'[i],o=v.observations[i],h=v.home[i]
  const warn=text=>issues.push(name+' · '+text)
  const one={...v.drive,rows:v.drive.rows.map((x,j)=>j===i?x:{...x,distance:0})}
  const run=dvtRun(p,one),axis=run.axes[i]
  issues.push(...run.issues.filter(x=>x.startsWith(name+' · ')))
  if(!a.distance)warn('Enter a positive first stroke.')
  if(!Number.isSafeInteger(Math.round(axis.scale*a.distance)))throw Error('Command count exceeds numeric precision.')
  if(h.seek>a.rate)warn('Homing seek exceeds configured feed.')
  if(h.budget>o.travel||h.distance>o.travel||h.clearance+a.distance>o.travel)warn('Homing or test stroke exceeds travel.')
  if(i<3&&o.travel>[p.travelX,p.travelY,p.travelZ][i])warn('Worksheet travel exceeds the project envelope.')
  if(p.maxFeed>0&&a.rate>p.maxFeed)warn('Configured feed exceeds the project limit.')
  if(p.components?.width&&axis.hz*p.components.width>=1e6)warn('STEP high time leaves no low interval.')
  const tests=homeFaults.map((label,k)=>{
   const trial=homeTrial(q,i,k)
   cases.push([name,label,trial.complete?'Completed':'Stopped',trial.error||''])
   for(const t of trial.trace)traces.push([name,label,t.name,t.ms,t.position,t.level])
   return trial
  })
  const normal=tests[0]
  if(!normal.complete)warn(normal.error)
  const active=normal.active,idle=active==='High'?'Low':'High'
  if(p.components?.rows[i]&&p.components.rows[i].active!==active)warn('Limit input polarity conflicts with the component worksheet.')
  if(p.layoutPlan?.sensors==='None')warn('The layout has no homing sensor.')
  if(o.direction===fmDirections[2])warn('Observed motion is reversed. Review direction and mechanics.')
  const levels=[o.idle,o.hit,o.released]
  if(levels.some((x,j)=>x!==fmInputs[0]&&x!==[idle,active,idle][j]))warn('Limit sequence differs from '+[idle,active,idle].join(' → ')+'.')
  if(levels.includes(fmInputs[0])||o.direction===fmDirections[0])pending.push(name+' direction and sensor observations')
  const pulses=Math.round(a.distance*axis.scale),stroke=pulses/axis.scale
  if(stroke+h.clearance>o.travel)warn('Rounded pulse count exceeds available travel.')
  const both=o.forward!==null&&o.back!==null
  const spread=both?Math.abs(o.forward-o.back):null
  if(!both)pending.push(name+' two travel readings')
  if([o.forward,o.back].some(x=>x!==null&&(x<=0||x>o.travel||Math.abs(x-a.distance)>o.tolerance+1e-10)))warn('Travel observation outside tolerance or range.')
  if(spread!==null&&spread>o.tolerance+1e-10)warn('Forward and return readings disagree. Check backlash before rescaling.')
  const proposal=normal.complete&&both&&o.forward>0&&o.back>0&&Math.max(o.forward,o.back)<=o.travel&&spread<=o.tolerance+1e-10&&o.direction===fmDirections[1]&&pulses>0?2*pulses/(o.forward+o.back):null
  const sign=h.negative?1:-1,park=h.negative?h.clearance:o.travel-h.clearance
  const frames=Array.from({length:41},(_,j)=>{
   const t=run.total*j/40,m=axis.sample(t)
   return {t,position:park+sign*m.command,feedback:m.feedback===null?null:park+sign*m.feedback}
  })
  return {name,scale:axis.scale,hz:axis.hz,rpm:axis.rpm,torque:axis.torque,peak:axis.peak,pulses,stroke,park,sign,frames,seconds:run.total,spread,proposal,active,normal,
   dirLevel:(sign>0)!==o.reverse?'High':'Low',step:map[name+'_STEP'],dir:map[name+'_DIR'],limit:map[name+'_LIMIT']}
 })
 const spindle=v.head.startsWith('Spindle'),laser=v.head==='Laser module'
 if(v.head!=='No head'&&v.tool==='Off'||v.aux!=='None'&&v.channel==='Off')issues.push('Assign each requested function a virtual output.')
 if(v.head!=='No head'&&v.aux!=='None'&&v.tool!=='Off'&&v.tool===v.channel)issues.push('Tool and auxiliary share a virtual channel.')
 if(spindle&&(!v.target||v.target>v.limit||p.layoutPlan?.rpm&&v.limit>p.layoutPlan.rpm))issues.push('Review requested spindle RPM and nameplate limits.')
 if(laser&&(v.target>100||v.limit>100||v.target>v.limit))issues.push('Check laser request and limit percentages.')
 if(p.layoutPlan&&p.layoutPlan.head!==v.head)issues.push('Selected head differs from machine layout.')
 return {v,axes,issues:[...new Set(issues)],pending,traces,cases}
}
function fmFiles(p,study){
 const r=fmRun(p,study),v=r.v
 return {'Study.ocnc':JSON.stringify({version:7,project:validate({...p,firstMotion:v})},null,2),
 'Review.txt':[fmScope,p.name,p.board+' · '+v.key,'Commands are modeled one axis at a time after parking. DIR assumes positive is high before inversion. All positions are in mm.',
 'Calibration uses commanded pulses divided by mean observed travel. Investigate mechanical faults before changing settings. No correction has been applied.',
 ...r.issues,...r.pending.map(x=>'Pending · '+x)].join('\n'),
 'Calibration.csv':csvTable([['Axis','Pulses/mm','Pulse Hz','Motor RPM','Torque Nm','Pulses','Stroke mm','Forward mm','Return mm','Spread mm','Tolerance mm','Proposed pulses/mm','Direction','Idle','Contact','Release'],...r.axes.map((a,i)=>{
  const o=v.observations[i]
  return [a.name,dvtNum(a.scale),dvtNum(a.hz),dvtNum(a.rpm),dvtNum(a.torque),a.pulses,dvtNum(a.stroke),o.forward??'',o.back??'',dvtNum(a.spread),o.tolerance,dvtNum(a.proposal),o.direction,o.idle,o.hit,o.released]
 })]),
 'Homing.csv':csvTable([['Axis','Scenario','Phase','ms','Relative mm','Input'],...r.traces]),
 'Scenarios.csv':csvTable([['Axis','Scenario','Result','Diagnostic'],...r.cases]),
 'Stroke.csv':csvTable([['Axis','STEP','DIR','LIMIT','DIR level','Seconds','Position mm','Feedback mm'],...r.axes.flatMap(a=>a.frames.map(f=>[a.name,a.step,a.dir,a.limit,a.dirLevel,f.t,f.position,f.feedback??'']))]),
 'Outputs.csv':csvTable([['Function','Virtual channel','Request','Limit','Physical state'],[v.head,v.tool,v.target,v.limit,'Off'],[v.aux,v.channel,'','','Off']])}
}
function fmStudio(p){
 let v=p.firstMotion?fmClean(p.firstMotion):fmSeed(p),i=0,r=null
 const el=k=>document.getElementById('fm'+k)
 const opts=arr=>arr.map(x=>'<option>'+esc(x)+'</option>').join('')
 const field=(k,title,choices)=>'<label>'+title+(choices?'<select id="fm'+k+'">'+opts(choices)+'</select>':'<input id="fm'+k+'" type="number" min="0" step="any">')+'</label>'
 const fields=(labels,pre='')=>Object.entries(labels).map(([k,t])=>field(pre+k,t)).join('')
 const motorKeys=['steps','micro','pulses','counts','lead','pitch','teeth','ratio','rate','accel','distance','hz','rpm','torque','mass','lag','error']
 const motorFields=keys=>fields(Object.fromEntries(keys.map(k=>[k,dvtFields[k][0]])))
 const homeLabels={distance:'Switch distance · mm',budget:'Seek budget · mm',clearance:'Pull-off · mm',seek:'Seek · mm/min',latch:'Latch · mm/min'}
 show('First motion and calibration',`<section id="fmHome">
 <div class="spread"><strong>${esc(p.name)} · ${esc(p.board)}</strong><div class="row"><button id="fmReset">Reload project values</button><button id="fmKeep">Keep study</button><button id="fmZip" class="primary">Commissioning ZIP</button></div></div>
 <p>${fmScope} Keep study saves a separate worksheet in the project. Changes to axis settings clear that axis’s observations.</p>
 <div class="row" id="fmTabs"></div>
 <div class="fmGrid"><div><h3>1 · Motor and transmission</h3><div class="bxFields">
 ${field('kind','Motor',dvtMotors)}${field('mechanism','Transmission',['Screw','Belt'])}
 ${motorFields(motorKeys.slice(0,11))}
 ${field('reverse','Invert DIR',['No','Yes'])}${field('vertical','Vertical load',['No','Yes'])}</div>
 <details><summary>Ratings and feedback</summary><div class="bxFields">${motorFields(motorKeys.slice(11))}</div></details>
 <h3>2 · Home and limits</h3><div class="bxFields">${field('negative','Home end',['Minimum','Maximum'])}${field('travel','Travel · mm')}${fields(homeLabels,'H')}</div></div>
 <div><h3>3 · Virtual first stroke</h3><div id="fmResult"></div>
 <div class="spread"><button id="fmPlay">Play stroke</button><small>Scaled playback · model time shown</small></div><label>Stroke playback<input id="fmFrame" type="range" min="0" max="40" value="40"></label>
 <div id="fmStats"></div>
 ${field('Scenario','Homing scenario',homeFaults)}<div id="fmTrace"></div>
 <h3>4 · Direction and sensor readings</h3><div class="bxFields">
 ${field('direction','Direction',fmDirections)}${field('idle','Idle',fmInputs)}${field('hit','At contact',fmInputs)}${field('released','Released',fmInputs)}</div></div>
 <div><h3>5 · Measured travel</h3><div class="bxFields">${fields({forward:'Forward · mm',back:'Return · mm',tolerance:'Tolerance ± mm'})}</div>
 <p id="fmCal"></p><h3>6 · Virtual outputs</h3><div class="bxFields">
 ${field('head','Tool',toolHeads)}${field('tool','Tool channel',fmChannels)}
 ${fields({limit:'Limit',target:'Request'})}${field('aux','Auxiliary',fmAux)}${field('channel','Aux channel',fmChannels)}</div>
 <p>Q channels are planning labels only. Physical outputs stay off during every test.</p>
 <div id="fmStatus" role="status"></div><div id="fmIssues"></div></div></div></section>`)
 const table=rows=>'<table>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(String(x))+'</td>').join('')+'</tr>').join('')+'</table>'
 let animation=0
 function stop(){
  cancelAnimationFrame(animation);animation=0
  el('Play').textContent='Play stroke'
 }
 function frame(){
  if(!r)return
  const a=r.axes[i],f=a.frames[+el('Frame').value],travel=r.v.observations[i].travel
  const span=Math.min(travel,Math.max(.01,a.stroke*1.5))
  const start=Math.max(0,Math.min(travel-span,a.park+a.sign*a.stroke/2-span/2))
  const x=n=>20+360*Math.min(1,Math.max(0,(n-start)/span))
  const label=n=>dvtNum(n)
  el('Result').innerHTML=`<svg viewBox="0 0 400 136" role="img" aria-label="Simulated position, magnified stroke and full travel">
   <rect width="400" height="136" fill="#123d4a" rx="10"/>
   <path d="M20 51H380 M20 40V62 M380 40V62" stroke="#94c7c1" stroke-width="3"/>
   <path d="M${x(a.park)} 51H${x(a.park+a.sign*a.stroke)}" stroke="#37ccb2" stroke-width="6"/>
   <rect x="${x(f.position)-7}" y="36" width="14" height="30" rx="3" fill="#ffc266"/>
   <path d="M20 116H380" stroke="#94c7c1" stroke-width="3"/>
   <circle cx="${20+360*f.position/travel}" cy="116" r="5" fill="#ffc266"/>
   <g font-size="14" fill="white"><text x="16" y="22">${a.name} · ${label(f.position)} mm · ${label(f.t)} s</text><text x="16" y="82">${label(start)} mm</text><text x="380" y="82" text-anchor="end">${label(start+span)} mm</text><text x="16" y="106" font-size="12">Full travel · ${travel} mm</text></g></svg>`
 }
 function trace(){
  stop()
  if(!r)return
  const a=r.axes[i],test=homeTrial({...p,homing:r.v.home},i,el('Scenario').selectedIndex)
  const reason=test.error||r.issues.find(x=>x.startsWith(a.name+' · ')&&!x.includes('Travel observation')&&!x.includes('Forward and return'))
  el('Play').disabled=el('Frame').disabled=!!reason
  if(reason)el('Result').textContent='Virtual stroke stopped · '+reason
  else frame()
  el('Trace').innerHTML=table(test.trace.map(t=>[t.name,t.ms+' ms',t.position+' mm',t.level]))+'<p>'+esc(test.error||'Virtual park reached')+'</p>'
 }
 el('Play').onclick=()=>{
  if(animation){stop();return}
  const start=performance.now(),duration=Math.max(1500,Math.min(8000,r.axes[i].seconds*1000))
  el('Play').textContent='Stop preview'
  function tick(t){
   if(!modal.open||!el('Home'))return
   const index=Math.max(0,Math.min(40,Math.floor(40*(t-start)/duration)))
   el('Frame').value=index;frame()
   if(index===40)stop()
   else animation=requestAnimationFrame(tick)
  }
  animation=requestAnimationFrame(tick)
 }
 modal.addEventListener('close',()=>cancelAnimationFrame(animation),{once:true})
 function run(){
  stop();r=null;el('Play').disabled=el('Frame').disabled=true
  for(const k of ['Stats','Trace','Cal','Issues','Result'])el(k).replaceChildren()
  el('Keep').disabled=el('Zip').disabled=true
  try{
   r=fmRun(p,v)
   const a=r.axes[i],n=dvtNum
   trace()
   el('Stats').innerHTML=table([['STEP / DIR / LIMIT',[a.step,a.dir,a.limit].join(' / ')],['Pulses / mm',n(a.scale)],['Pulse rate',n(a.hz)+' Hz'],['Motor speed',n(a.rpm)+' rpm'],['Torque estimate',n(a.torque)+' N m'],['First stroke',a.pulses+' pulses · DIR '+a.dirLevel],['Peak following error',a.resolution===null?'Open loop':n(a.peak)+' mm']])
   el('Cal').textContent='Spread · '+n(a.spread)+' mm. '+(a.proposal===null?'Confirm direction and both distances for a scale estimate.':'Proposed scale · '+n(a.proposal)+' pulses/mm. Review before any adjustment.')
   el('Status').textContent=r.issues.length?'Hold · '+r.issues.length+' findings':r.pending.length?'Pending · '+r.pending.length+' observations':'Worksheet matched · independent review required'
   el('Issues').innerHTML=[...r.issues,...r.pending.map(x=>'Pending · '+x)].map(x=>'<p>'+esc(x)+'</p>').join('')
   el('Keep').disabled=el('Zip').disabled=false
  }catch(e){el('Status').textContent=e.message}
 }
 function load(){
  const a=v.drive.rows[i],o=v.observations[i],h=v.home[i]
  el('Tabs').replaceChildren(...v.drive.rows.map((_,j)=>{
   const b=document.createElement('button');b.textContent='XYZAB'[j]+' axis';b.setAttribute('aria-pressed',i===j)
   b.onclick=()=>{i=j;load()};return b
  }))
  function bind(obj,k,id=k,reset=false){
   const input=el(id),bool=['negative','vertical','reverse'].includes(k)
   if(bool)input.selectedIndex=Number(k==='negative'?!obj[k]:obj[k])
   else input.value=obj[k]??''
   input.oninput=()=>{
    obj[k]=bool?(k==='negative'?input.selectedIndex===0:input.selectedIndex===1):input.tagName==='SELECT'?input.value:input.value===''&&['forward','back'].includes(k)?null:input.valueAsNumber
    if(reset)Object.assign(o,{forward:null,back:null,direction:fmDirections[0],idle:fmInputs[0],hit:fmInputs[0],released:fmInputs[0]})
    if(k==='head'){v.target=0;v.limit=0;v.tool='Off'}
    if(k==='aux')v.channel='Off'
    if(input.tagName==='SELECT')load()
    else{
     if(reset)for(const f of ['forward','back','direction','idle','hit','released'])el(f).value=o[f]??''
     run()
    }
   }
  }
  for(const k of ['kind','mechanism','vertical',...motorKeys])bind(a,k,k,true)
  for(const k of Object.keys(o))bind(o,k,k,['travel','reverse'].includes(k))
  for(const k of Object.keys(homeLabels))bind(h,k,'H'+k,true)
  bind(h,'negative','negative',true)
  for(const k of ['head','tool','limit','target','aux','channel'])bind(v,k)
  const servo=a.kind===dvtMotors[2],belt=a.mechanism==='Belt',open=a.kind===dvtMotors[0]
  for(const [k,hide] of Object.entries({steps:servo,micro:servo,pulses:!servo,counts:open,lag:open,error:open,lead:belt,pitch:!belt,teeth:!belt,tool:v.head==='No head',channel:v.aux==='None'}))el(k).parentElement.hidden=hide
  for(const k of ['target','limit']){
   const label=el(k).parentElement
   label.hidden=!v.head.startsWith('Spindle')&&v.head!=='Laser module'
   label.firstChild.textContent=(k==='target'?'Request':'Limit')+(v.head==='Laser module'?' · %':' · rpm')
  }
  run()
 }
 el('Frame').oninput=()=>{stop();frame()};el('Scenario').onchange=trace
 el('Reset').onclick=()=>safe(()=>{if(confirm('Replace this worksheet with current project values and clear measurements?')){v=fmSeed(p);i=0;load()}})
 el('Zip').onclick=()=>safe(()=>download('First-motion.zip',engineeringZip(fmFiles(p,v)),'application/zip'))
 el('Keep').onclick=()=>safe(()=>{
  fmRun(p,v);job=validate({...p,firstMotion:v});markDirty();modal.close();editor();toast('Study retained. Save the project to keep it.')
 })
 load()
}
