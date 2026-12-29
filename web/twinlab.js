// The 3D viewport and exported evidence consume the same controller and drive traces.
const vtcScope='Offline gantry model only. The collision check covers the tool envelope and one fixture. Stops are idealized. Verify actual guarding, braking and machine geometry independently.'
const vtcCases=['Normal cycle','Guard opened','Emergency stop','Limit switch','Open limit wire','Motor jam','Frozen encoder','Drive disabled','Stock missing','Mark missing','Reversed travel']
const vtcFields={x:'Fixture X · mm',y:'Fixture Y · mm',w:'Width · mm',d:'Depth · mm',h:'Height · mm',radius:'Tool half-width · mm'}
function vtcDefault(p){
 const [x,y]=mlDefaults(p).axes.map(a=>a.travel)
 const scale=Math.min(x,y)
 return {source:p.motionLab?'Program':'Exercise',axis:0,fault:0,point:35,fixture:true,
  x:fmt(x*.62),y:fmt(y*.14),w:fmt(x*.16),d:fmt(y*.15),h:fmt(Math.max(1,scale*.09)),radius:fmt(Math.max(.01,scale*.015))}
}
function vtcClean(v){
 if(!v||!['Program','Exercise'].includes(v.source)||!Number.isInteger(v.axis)||v.axis<0||v.axis>4||
  !Number.isFinite(v.point)||v.point<0||v.point>100||!Number.isInteger(v.fault)||!vtcCases[v.fault]||typeof v.fixture!=='boolean')throw Error('Check cycle, axis and injection point.')
 const {source,axis,fault,point,fixture}=v,out={source,axis,fault,point,fixture}
 for(const [k,label] of Object.entries(vtcFields)){
  if(!Number.isFinite(v[k])||v[k]>1e6||v[k]<(['x','y'].includes(k)?0:.001))throw Error('Check '+label+'.')
  out[k]=v[k]
 }
 return out
}
// Slab intersection against the fixture enlarged by the square tool footprint.
// Z is the tool tip above the table. The shaft extends upward from the tip.
function vtcContact(a,b,v){
 if(!v.fixture)return null
 let entry=0,exit=1
 const lo=[v.x-v.radius,v.y-v.radius,-Infinity],hi=[v.x+v.w+v.radius,v.y+v.d+v.radius,v.h]
 for(let i=0;i<3;i++){
  const delta=b[i]-a[i]
  if(!delta){if(a[i]<lo[i]||a[i]>hi[i])return null;continue}
  const t=(lo[i]-a[i])/delta,u=(hi[i]-a[i])/delta
  entry=Math.max(entry,Math.min(t,u));exit=Math.min(exit,Math.max(t,u))
  if(entry>exit)return null
 }
 return entry
}
function vtcModel(p,v){
 if(v.axis>=p.axes)throw Error('Select an axis in the current machine.')
 if(v.source==='Program'&&!p.motionLab)throw Error('Apply a controller program or select the built-in exercise.')
 const m=dtModel(p,{...(p.digitalTwin||dtDefault(p)),mode:v.source==='Program'?'Program':'Axis test'})
 if(!m.plan){
  const a=mlDefaults(p)
  a.steps[2].target=a.axes.map((axis,i)=>fmt(axis.travel*[.76,.68,.32,0,0][i]))
  a.steps[3].target=a.axes.map(()=>0)
  a.steps[3].kind=mlKinds[2]
  m.plan=mlPlan(p,a)
 }
 const travel=m.axes.map(a=>a.travel)
 if(v.fixture&&(v.x+v.w>travel[0]+1e-8||v.y+v.d>travel[1]+1e-8))throw Error('Keep the fixture inside the XY travel envelope.')
 if(v.fault===10)m.v.rows[v.axis].reverse=!m.v.rows[v.axis].reverse
 return m
}
function vtcRun(p,raw){
 const v=vtcClean(raw),m=vtcModel(p,v)
 const at=!v.fault||v.fault===10?0:Math.floor((m.plan.total-1)*v.point/100+1e-8)
 const run=dtRun(m,v.axis,v.fault===10?0:v.fault,at)
 let prev=[0,0,0],contact=null,peak=0
 const frames=[]
 for(const [i,f] of run.frames.entries()){
  const pos=[0,1,2].map(j=>f.channels[j]?.actual??0)
  const t=vtcContact(prev,pos,v)
  const reason=t===null?f.reason:'Tool / fixture contact'
  const xyz=t===null?pos:prev.map((n,j)=>n+t*(pos[j]-n))
  if(t!==null)contact={scan:i+1,ms:fmt((i+t)*100),xyz}
  peak=Math.max(peak,...f.channels.map(c=>Math.abs(c.error)))
  frames.push({...f,xyz,reason,enabled:!reason&&f.enabled,outputs:reason?[]:f.outputs})
  if(reason)break
  prev=pos
 }
 const reason=frames.at(-1).reason,issues=m.issues.slice()
 if(v.fault&&v.fault!==10&&frames.length<=at)issues.push('Run ended before the selected fault.')
 if(v.fault&&!reason)issues.push('No stop observed for this injected fault.')
 const travel=m.axes.map(a=>a.travel)
 return {frames,reason,contact,issues,peak,travel,at:v.fault===10?0:at,source:v.source,settings:v}
}
function vtcChecks(p,v){
 const a='XYZAB'[v.axis]
 const baseline=vtcRun(p,{...v,fault:0})
 const expected=['Complete','Guard open','Stop request','Limit '+a,'Limit '+a,a+' following error',a+' following error',a+' following error','PLC gate blocked','PLC gate blocked',a+' travel exceeded']
 return vtcCases.map((name,fault)=>{
  const r=fault?vtcRun(p,{...v,fault}):baseline,last=r.frames.at(-1)
  const result=r.reason||'Complete'
  return [name,expected[fault],result,!baseline.reason&&!baseline.issues.length&&result===expected[fault]&&(!fault||!last.enabled&&!last.outputs.length&&r.frames.length>r.at)?'Expected':'Review',last.ms,fmt(r.peak)]
 })
}
function vtcFirmware(p){
 if(!p.sequenceCore)return []
 if(p.sequenceCore.board!==p.board)throw Error('Firmware target changed. Reapply the sequence.')
 return scChecks(p.sequenceCore)
}
function vtcFiles(p,v,r=vtcRun(p,v),checks=vtcChecks(p,v)){
 const firmware=vtcFirmware(p)
 const files={'Scene.json':JSON.stringify({format:'Omega 3D study 1',settings:v},null,2),
  'Scenarios.csv':csvTable([['Scenario','Expected','Observed','Result','End ms','Peak error'],...checks]),
  'Trace.csv':csvTable([['Scan end ms','Stage','Inputs','Outputs','Drive enabled','Displayed X','Displayed Y','Displayed Z','Stop',...r.frames[0].channels.flatMap(c=>['Command','Actual endpoint','Feedback','Encoder count','Limit'].map(k=>c.axis+' '+k))],
   ...r.frames.map(f=>[f.ms,f.stage,f.inputs.join(' '),f.outputs.join(' '),+f.enabled,...f.xyz,f.reason,...f.channels.flatMap(c=>[c.command,c.actual,c.measured,c.count,+c.trip])])]),
  'Review.txt':[vtcScope,p.id+' · '+p.board,v.source+' · '+vtcCases[v.fault],r.reason||'Completed virtual cycle',
   r.contact?'First contact at '+r.contact.ms+' ms · '+r.contact.xyz.map(fmt).join(', ')+' mm':'No modeled contact.',
   'The scene stops at contact. Channel endpoints are sampled before the collision check. A and B channels use degrees and are shown in telemetry only.',
   'Firmware cases run independently of the motor model. '+firmware.filter(t=>t.pass).length+' / '+firmware.length+' expected outcomes.',...r.issues].join('\n')}
 if(firmware.length)files['Firmware-tests.json']=JSON.stringify(firmware,null,2)
 return files
}
// Orthographic projection in machine units. The bed, rails and gantry are illustrative.
function vtcDraw(canvas,r,index,yaw,tilt,zoom){
 const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height
 const v=r.settings,f=r.frames[index],[x,y,z]=f.xyz,[w,d]=r.travel,u=Math.max(w,d)/100
 const top=(r.travel[2]||0)+14*u
 const c=Math.cos(yaw),s=Math.sin(yaw),e=Math.sin(tilt),h=Math.cos(tilt)
 const scale=zoom*Math.min((W-74)/(Math.abs(c)*w+Math.abs(s)*d+19*u),(H-80)/((Math.abs(s)*w+Math.abs(c)*d+17*u)*e+(Math.max(top,v.fixture?v.h:0)+12*u)*h))
 function project(a,b,l){
  a-=w/2;b-=d/2
  return [W/2+scale*(a*c-b*s),H/2+scale*((a*s+b*c)*e-(l-Math.max(top,v.fixture?v.h:0)/2)*h)]
 }
 function poly(points,fill,stroke,width=1){
  ctx.beginPath()
  for(const [i,p] of points.entries()){
   const [a,b]=project(...p)
   if(!i)ctx.moveTo(a,b);else ctx.lineTo(a,b)
  }
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
  if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()}
 }
 const steel=['#7c9db4','#466a86','#bed3df'],dark=['#304c64','#1c354e','#53718a'],blue=['#08778a','#065766','#29c9ce'],gold=['#c47931','#92511e','#ffbc61'],red=['#cc4a40','#922536','#ff8871']
 function box(a,b,l,P,Q,R,color){
  const X=a+P,Y=b+Q,Z=l+R,i=s>0?X:a,j=c>0?Y:b
  const edge='#10243988'
  poly([[i,b,l],[i,Y,l],[i,Y,Z],[i,b,Z]],color[0],edge)
  poly([[a,j,l],[X,j,l],[X,j,Z],[a,j,Z]],color[1],edge)
  poly([[a,b,Z],[X,b,Z],[X,Y,Z],[a,Y,Z]],color[2],edge)
 }
 const bg=ctx.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#10253a');bg.addColorStop(1,'#071828')
 ctx.fillStyle=bg;ctx.fillRect(0,0,W,H)
 ctx.lineJoin='round'
 for(let i=-15;i<=15;i++){
  const g=i*10*u
  poly([[-150*u,g,-6*u],[200*u,g,-6*u]],null,'#214055',.8)
  poly([[g,-150*u,-6*u],[g,200*u,-6*u]],null,'#214055',.8)
 }
 box(-4*u,-4*u,-5*u,w+8*u,d+8*u,4*u,dark)
 box(0,0,-u,w,d,u,steel)
 for(let i=1;i<16;i++)poly([[w*i/16,0,0],[w*i/16,d,0]],null,'#617f94',2)
 for(const a of [-3*u,w+u]){
  box(a,-2*u,0,2*u,d+4*u,1.4*u,steel)
  for(let i=0;i<=10;i++)box(a+.65*u,d*i/10,1.4*u,.7*u,.5*u,.15*u,dark)
 }
 const track=[[0,0,0],...r.frames.slice(0,index+1).map(q=>q.xyz)]
 poly(track.map(([a,b])=>[a,b,.1*u]),null,'#066572',3)
 if(v.fixture)box(v.x,v.y,0,v.w,v.d,v.h,f.reason==='Tool / fixture contact'?red:gold)
 poly(track,null,'#00ffce',3)
 const sides=s>0?[-3*u,w+u]:[w+u,-3*u]
 function post(a){
  box(a-u,y-4*u,1.4*u,4*u,8*u,2*u,blue)
  box(a,y-2*u,3.4*u,2*u,4*u,top-3.4*u,dark)
  box(a-.5*u,y-2.5*u,top,3*u,5*u,1.4*u,blue)
 }
 post(sides[0])
 function cross(){
  box(-3*u,y-1.5*u,top-4*u,w+6*u,3*u,4*u,steel)
  box(-2*u,y-.4*u,top,w+4*u,.8*u,.6*u,dark)
  box(-6*u,y-2*u,top-4*u,4*u,4*u,4*u,dark)
 }
 if(c>0)cross()
 const tool=f.reason?red:blue
 box(x-v.radius,y-v.radius,z,2*v.radius,2*v.radius,Math.max(u,top-z-5*u),tool)
 box(x-2*u,y-2*u,z+3*u,4*u,4*u,6*u,steel)
 box(x-3*u,y-2.5*u,top-5*u,6*u,5*u,7*u,tool)
 box(x-2*u,y-2*u,top+2*u,4*u,4*u,3*u,dark)
 if(c<=0)cross()
 post(sides[1])
 for(const a of [0,w]){
  box(a-u,-2*u,0,2*u,2*u,u,f.channels.some(q=>q.trip)?red:blue)
 }
 const [px,py]=project(x,y,z)
 ctx.strokeStyle=f.reason?'#ff8669':'#0affe2';ctx.lineWidth=2;ctx.beginPath();ctx.arc(px,py,9,0,2*Math.PI);ctx.stroke()
 ctx.fillStyle='#dcf7ff';ctx.font='bold 17px monospace';ctx.fillText('XYZ   '+f.xyz.map(n=>fmt(n)).join(' / ')+' mm',20,28)
 ctx.fillStyle=f.reason?'#ff967c':'#59e4cf';ctx.fillText(f.reason||f.stage,20,H-21)
 ctx.font='14px monospace'
 for(const [key,a,b,l,color] of [['X',c,s*e,0,'#ff907a'],['Y',-s,c*e,0,'#5ce1c3'],['Z',0,0,-h,'#8ecfff']]){
  ctx.strokeStyle=ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(W-75,H-62);ctx.lineTo(W-75+39*a,H-62+39*(b+l));ctx.stroke();ctx.fillText(key,W-79+49*a,H-58+49*(b+l))
 }
}
function vtcView(){
 return `<section class="panel" id="vtcHome">
 <div class="spread"><h2>3D commissioning</h2><div class="row"><button id="vtcTwin">Twin wiring</button><button id="vtcImport">Import scene</button><button id="vtcApply">Apply scene</button><button id="vtcZip" class="primary">Export report ZIP</button></div></div>
 <p>${vtcScope}</p>
 <div id="vtcDesk"><div>
 <div class="spread"><div class="row"><button id="vtcIso">Isometric</button><button id="vtcTop">Top</button><button id="vtcFront">Front</button></div><label>Zoom<input id="vtcZoom" type="range" min="60" max="200" value="100"></label></div>
 <canvas width="1080" height="610" id="vtcScene" aria-label="Drag to orbit the virtual machine"></canvas>
 <div class="spread"><small>Drag to orbit · Teal path · Amber fixture · Ring at tool tip</small><b id="vtcClock"></b></div>
 <input type="range" id="vtcSeek" aria-label="Virtual scan" min="0" value="0">
 <div class="row"><button id="vtcPlay" class="primary">Play</button><button id="vtcStep">Step</button><button id="vtcReset">Reset</button><select id="vtcSpeed" aria-label="Playback speed"><option value="1">1×</option><option value="4">4×</option><option value="10" selected>10×</option></select><button id="vtcStop">Simulate E-stop</button></div>
 <p id="vtcState" role="status"></p>
 </div><div id="vtcSide">
 <h3>Motion and faults</h3>
 <label>Cycle<select id="vtcSource"><option value="Exercise">Gantry exercise</option><option value="Program">Applied controller program</option></select></label>
 <label>Scenario<select id="vtcFault"></select></label>
 <div class="vtcFields"><label>Fault axis<select id="vtcAxis"></select></label><label>Inject at %<input type="number" step="any" id="vtcPoint" min="0" max="100"></label></div>
 <label class="row"><input id="vtcFixture" type="checkbox"> Include fixture</label>
 <div class="vtcFields" id="vtcDims"></div>
 <div class="row"><button id="vtcPlace">Place on path</button><button id="vtcClear">Defaults</button></div>
 <p>Fixture X and Y locate its lower corner. Tool tip Z is height above the bed. Reversed travel starts at scan one.</p></div></div>
 <div id="vtcStatus" role="status"></div>
 <div id="vtcData"></div><p id="vtcSignals"></p>
 <div class="spread"><h3>Scenario results</h3><button id="vtcAll">Run all scenarios</button></div>
 <div id="vtcTests"></div><p id="vtcFirmware"></p>
 <p>Simulate E-stop interrupts the normal cycle on the next scan. Only XYZ is drawn. A and B show rotary telemetry. Firmware scenarios exercise the applied sequence independently. Save the project after applying the scene.</p>
 </section>`
}
function startTwinLab(){
 const el=k=>$('#vtc'+k),canvas=el('Scene')
 let r,idx=0,timer,yaw=.63,tilt=.63,drag
 vtcCases.forEach((name,i)=>el('Fault').add(new Option(name,i)))
 for(let i=0;i<job.axes;i++)el('Axis').add(new Option('XYZAB'[i],i))
 for(const [k,label] of Object.entries(vtcFields)){
  el('Dims').insertAdjacentHTML('beforeend','<label>'+label+'<input type="number" step="any" id="vtc'+k+'"></label>')
 }
 function read(){
  const v={source:el('Source').value,axis:el('Axis').selectedIndex,fault:el('Fault').selectedIndex,point:el('Point').valueAsNumber,fixture:el('Fixture').checked}
  for(const k in vtcFields)v[k]=el(k).valueAsNumber
  return vtcClean(v)
 }
 function loadScene(v){
  el('Source').value=v.source
  el('Axis').value=v.axis
  el('Fault').value=v.fault
  el('Point').value=v.point
  el('Fixture').checked=v.fixture
  for(const k in vtcFields)el(k).value=v[k]
  refresh()
 }
 function pause(){
  clearInterval(timer);timer=null;el('Play').textContent='Play'
 }
 function draw(){
  if(r)vtcDraw(canvas,r,idx,yaw,tilt,+el('Zoom').value/100)
 }
 function seek(i){
  if(!r)return
  idx=Math.min(i,r.frames.length-1)
  const f=r.frames[idx]
  el('Seek').value=idx
  el('Clock').textContent=f.ms+' / '+r.frames.at(-1).ms+' ms'
  el('State').textContent=[f.stage,f.reason||'Drives '+(f.enabled?'enabled':'off'),'XYZ '+f.xyz.map(fmt).join(' · ')+' mm'].join('  /  ')
  el('Data').innerHTML=assistTable(['Axis','Travel','Command','Endpoint','Feedback','Error','Count','Limit'],f.channels.map((c,j)=>[c.axis+' · '+c.unit,r.travel[j],fmt(c.command),fmt(c.actual),fmt(c.measured),fmt(c.error),c.count,c.trip?'Tripped':'Clear']))
  el('Signals').textContent='Inputs · '+(f.inputs.join(', ')||'None')+'   /   Outputs · '+(f.outputs.join(', ')||'None')
  el('Stop').disabled=idx===r.frames.length-1||r.settings.fault!==0
  el('Stop').title='Select Normal cycle and stop before the last scan.'
  if(idx===r.frames.length-1)pause()
  draw()
 }
 function refresh(){
  pause()
  r=null
  for(const k of ['Tests','Firmware','State','Data','Signals','Clock'])el(k).textContent=''
  canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height)
  try{
   r=vtcRun(job,read())
   el('Seek').max=r.frames.length-1
   el('Status').textContent=['Cycle result',r.reason||'Complete',r.contact?'Contact at '+r.contact.ms+' ms · endpoints show the full scan':'Peak deviation '+fmt(r.peak),...r.issues].join(' · ')
   el('Status').classList.toggle('vtcWarn',!!r.reason||!!r.issues.length)
  }catch(e){
   el('Status').textContent=e.message
   el('Status').classList.add('vtcWarn')
  }
  for(const k of ['Play','Stop','Seek','Reset','Step','All','Apply','Zip'])el(k).disabled=!r
  seek(0)
 }
 function play(){
  if(idx===r.frames.length-1)seek(0)
  timer=setInterval(()=>seek(idx+1),100/+el('Speed').value)
  el('Play').textContent='Pause'
 }
 el('Side').oninput=refresh
 el('Speed').onchange=()=>{if(timer){pause();play()}}
 el('Play').onclick=()=>timer?pause():play()
 el('Seek').oninput=()=>{pause();seek(+el('Seek').value)}
 el('Step').onclick=()=>{pause();seek(idx+1)}
 el('Reset').onclick=()=>{pause();seek(0)}
 el('Stop').onclick=()=>safe(()=>{
  pause()
  const v=read(),total=vtcModel(job,v).plan.total
  loadScene({...v,fault:2,point:100*(idx+1)/(total-1)})
  if(r)seek(r.frames.length-1)
 })
 el('Place').onclick=()=>safe(()=>{
  const v={...read(),fault:0,fixture:false},cycle=vtcRun(job,v)
  const [x,y,z]=cycle.frames[Math.floor(cycle.frames.length*.35)].xyz
  loadScene({...v,fixture:true,x:Math.max(0,Math.min(cycle.travel[0]-v.w,x-v.w/2)),y:Math.max(0,Math.min(cycle.travel[1]-v.d,y-v.d/2)),h:Math.max(v.h,z+1)})
  if(r)seek(r.frames.length-1)
 })
 el('Clear').onclick=()=>loadScene(vtcDefault(job))
 el('Zoom').oninput=draw
 for(const [k,a,b] of [['Iso',.63,.63],['Top',Math.PI,Math.PI/2],['Front',Math.PI,.02]])el(k).onclick=()=>{yaw=a;tilt=b;draw()}
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,tilt]}
 canvas.onlostpointercapture=()=>drag=null
 canvas.onpointermove=e=>{
  if(!drag)return
  yaw=drag[2]+(e.clientX-drag[0])*.01
  tilt=Math.max(.02,Math.min(Math.PI/2,drag[3]+(e.clientY-drag[1])*.01))
  draw()
 }
 function scenarios(){
  pause()
  const checks=vtcChecks(job,read())
  const count=checks.filter(t=>t[3]==="Expected").length
  el('Tests').innerHTML='<p>'+count+' / '+checks.length+' expected outcomes · Resolve any normal cycle issues first.</p>'+assistTable(['Scenario','Expected','Observed','Result','End ms','Peak error'],checks)
  const fw=vtcFirmware(job)
  el('Firmware').textContent=fw.length?'Firmware sequence · '+fw.filter(t=>t.pass).length+' / '+fw.length+' expected outcomes':'Apply a firmware sequence to include firmware tests.'
  return checks
 }
 el('All').onclick=()=>safe(scenarios)
 el('Zip').onclick=()=>safe(()=>download('Twin-commissioning.zip',engineeringZip(vtcFiles(job,read(),r,scenarios())),'application/zip'))
 el('Import').onclick=()=>pick('.json',s=>{
  const data=JSON.parse(s)
  if(data.format!=='Omega 3D study 1')throw Error('Choose Scene.json from a 3D commissioning report.')
  const v=vtcClean(data.settings)
  vtcModel(job,v)
  loadScene(v)
 })
 el('Apply').onclick=()=>safe(()=>{job=validate({...job,twinLab:read()});markDirty();toast('Scene applied. Save the project to keep it.')})
 el('Twin').onclick=()=>{guidedMode=false;tab=36;editor()}
 linkCleanup=()=>{pause();linkCleanup=()=>{}}
 loadScene(job.twinLab||vtcDefault(job))
}
