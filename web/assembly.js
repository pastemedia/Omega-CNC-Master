// Shared training rig in mm. Replaying station operations does not execute CAM.
const rigFields=[
 ['width','Stock width',80,420,240],['thick','Stock thickness',1,90,10],
 ['travel','Head half-travel',20,150,95],['gap','Tool height above belt',1,80,18],
 ['fixture','Fixture offset from centre',0,185,168],['stroke','Clamp stroke',0,75,50]
]
function rigSettings(raw){
 return Object.fromEntries(rigFields.map(([k,label,min,max,start])=>{
  const n=raw===undefined?start:raw?.[k]
  if(!Number.isInteger(n)||n<min||n>max)throw Error(label+' must be '+min+'–'+max+' mm.')
  return [k,n]
 }))
}
// Slab intersection of relative linear motion against summed bounding box extents.
function rigSweep(a,b,half){
 let enter=0,exit=1
 for(let i=0;i<3;i++){
  const delta=b[i]-a[i]
  if(!delta){if(Math.abs(a[i])>half[i])return null;continue}
  const near=(-half[i]-a[i])/delta,far=(half[i]-a[i])/delta
  enter=Math.max(enter,Math.min(near,far))
  exit=Math.min(exit,Math.max(near,far))
  if(enter>exit)return null
 }
 return enter
}
function rigEase(t){return t*t*(3-2*t)}
function rigTime(t){
 if(!t||t===1)return t
 let lo=0,hi=1
 for(let i=0;i<32;i++){
  const m=(lo+hi)/2
  if(rigEase(m)<t)lo=m
  else hi=m
 }
 return hi
}
function rigMix(a,b,t){
 return Object.fromEntries(Object.keys(a).map(k=>[k,a[k]+(b[k]-a[k])*t]))
}
function rigContacts(a,b,c){
 const pairs=[
  ['Stock / side rails',s=>[0,210,0],[300,c.width/2+20,100]],
  ['Stock / fixture',s=>[s.stock-85,c.fixture,0],[210,c.width/2+20,200]],
  ['Tool / stock',s=>[s.x-s.stock,s.y,s.z+30-c.thick/2],[205,c.width/2+15,30+c.thick/2]],
  ['Tool / fixture',s=>[s.x-85,s.y-c.fixture,s.z+30-45],[35,35,75]],
  ['Clamp / stock',s=>[-195-s.stock,0,85-s.clamp+5-c.thick/2],[215,c.width/2+30,5+c.thick/2]]
 ]
 return pairs.flatMap(([pair,position,size])=>{
  const hit=rigSweep(position(a),position(b),size)
  return hit===null?[]:[{pair,fraction:rigTime(hit)}]
 }).sort((x,y)=>x.fraction-y.fraction)
}
function rigPlan(p,settings,levels={},fault=null){
 const c=rigSettings(settings),run=sceneRun(p,levels,fault),phases=[]
 let state={stock:-430,belt:0,x:-105,y:-c.travel,z:85,clamp:0,motor:0},contact=null
 for(const row of run.trace){
  let start=0
  function move(end,patch){
   const to={...state,...patch}
   if(patch.stock!==undefined)to.belt+=to.stock-state.stock
   const fromMs=row.start+row.duration*start,toMs=row.start+row.duration*end
   const phase={from:state,to,fromMs,toMs,step:row.step,op:row.op,block:row.block}
   phases.push(phase)
   const hit=rigContacts(state,to,c)[0]
   if(hit&&!contact)contact={pair:hit.pair,step:row.step,op:row.op,block:row.block,ms:fromMs+hit.fraction*(toMs-fromMs),pose:rigMix(state,to,rigEase(hit.fraction))}
   state=to;start=end
  }
  if(row.output==='Load'){
   if(state.stock>=400)state={...state,stock:-430}
   move(1,{stock:-150})
  }else if(row.output==='Register'||row.output==='Feed')move(1,{stock:0})
  else if(row.output==='Eject')move(1,{stock:430})
  else if(row.output&&row.output!=='Inspect'){
   const sign=state.x<0?1:-1
   move(.15,{clamp:c.stroke})
   move(.3,{z:c.gap})
   move(.7,{x:105*sign,y:c.travel*sign,motor:state.motor+4})
   move(.85,{z:85})
   move(1,{clamp:0})
  }else move(1,{})
 }
 return {settings:c,run,phases,contact,end:contact?.ms??run.elapsed}
}
function rigFrame(plan,time){
 const ms=Math.max(0,Math.min(plan.end,time))
 if(plan.contact&&ms>=plan.end)return {...plan.contact,stopped:true}
 const a=plan.phases.find(v=>ms<v.toMs)||plan.phases.at(-1)
 const t=a.toMs===a.fromMs?1:(ms-a.fromMs)/(a.toMs-a.fromMs)
 return {ms,step:a.step,op:a.op,block:a.block,pose:rigMix(a.from,a.to,rigEase(t)),stopped:ms===plan.end}
}
function rigReport(plan){
 const {settings,contact,end,run}=plan
 return {scope:'Illustrative rig only. No CAM or machine certification.',settings,units:'mm and ms',contact,end,stop:contact?contact.pair:run.reason||'Complete',
  samples:plan.phases.filter(a=>a.fromMs<=end).map(a=>({step:a.step,block:a.block,op:a.op,ms:Math.min(end,a.toMs),pose:contact&&a.toMs>=end?contact.pose:a.to}))}
}
// Orthographic software renderer. Depth test every scanline so the offline editor
// works without WebGL or graphics drivers in the Windows WebView.
function rigRenderer(canvas){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height
 const img=ctx.createImageData(w,h),pixels=new Uint32Array(img.data.buffer),depth=new Float32Array(w*h)
 function color(rgb,f=1){
  const ch=n=>Math.min(255,Math.round((rgb>>n&255)*f))
  return 0xff000000|ch(16)|ch(8)<<8|ch(0)<<16
 }
 function tri(a,b,c,fill){
  if(a[1]>b[1])[a,b]=[b,a]
  if(b[1]>c[1])[b,c]=[c,b]
  if(a[1]>b[1])[a,b]=[b,a]
  for(let y=Math.max(0,Math.ceil(a[1]));y<Math.min(h,c[1]);y++){
   const u=y<b[1]?a:b,v=y<b[1]?b:c,t=(y-u[1])/(v[1]-u[1]),s=(y-a[1])/(c[1]-a[1])
   let x=u[0]+(v[0]-u[0])*t,z=u[2]+(v[2]-u[2])*t
   let x2=a[0]+(c[0]-a[0])*s,z2=a[2]+(c[2]-a[2])*s
   if(x>x2){[x,x2]=[x2,x];[z,z2]=[z2,z]}
   const k=(z2-z)/(x2-x||1),left=Math.max(0,Math.ceil(x))
   z+=k*(left-x)
   for(let j=left;j<Math.min(w,x2);j++,z+=k){
    const n=y*w+j
    if(z>depth[n]){pixels[n]=fill;depth[n]=z}
   }
  }
 }
 return function draw(frame,c,cam){
  const s=frame.pose,ca=Math.cos(cam.yaw),sa=Math.sin(cam.yaw),cb=Math.cos(cam.pitch),sb=Math.sin(cam.pitch)
  const scale=Math.min(w/1220,h/(1130*sb+480*cb+45))*cam.zoom
  function point(x,y,z){
   const d=x*sa+y*ca
   return [w/2+scale*(x*ca-y*sa),h/2+scale*(d*sb-(z-55)*cb),d*cb+(z-55)*sb]
  }
  function face(q,rgb,f){
   const fill=color(rgb,f)
   for(let i=2;i<q.length;i++)tri(q[0],q[i-1],q[i],fill)
  }
  function box(x,y,z,dx,dy,dz,rgb){
   const a=dx/2,b=dy/2,d=dz/2
   const ring=t=>[point(x-a,y-b,t),point(x+a,y-b,t),point(x+a,y+b,t),point(x-a,y+b,t)]
   const top=ring(z+d),low=ring(z-d)
   face(top,rgb,1.1)
   for(let i=0;i<4;i++){
    const j=(i+1)%4
    face([low[i],low[j],top[j],top[i]],rgb,[.66,.72,.88,.58][i])
   }
  }
  function cylinder(x,y,z,r,len,axis,rgb,angle=0,mark=false){
   const ring=t=>Array.from({length:24},(_,i)=>{
    const theta=i*Math.PI/12+angle,u=r*Math.cos(theta),v=r*Math.sin(theta)
    return axis==='z'?point(x+u,y+v,z+t):point(x+u,y+t,z+v)
   })
   const a=ring(-len/2),b=ring(len/2)
   face(a,rgb,.76);face(b,rgb,1)
   for(let i=0;i<24;i++){
    const j=(i+1)%24
    face([a[i],a[j],b[j],b[i]],rgb,.71+.39*Math.cos((i+.5)*Math.PI/12+angle-1.26))
   }
   if(mark){
    const centre=axis==='z'?point(x,y,z+len/2+.2):point(x,y+len/2+.2,z)
    face([centre,b[0],b[1],b[2]],0xffb33a,1)
   }
  }
  const navy=0x243d51,steel=0x98b1bf,silver=0xc4d7df,cyan=0x089b96,orange=0xf29937,black=0x152536
  depth.fill(-Infinity);pixels.fill(color(0xe5edf2))
  box(0,0,-145,2600,2300,2,0xd8e4eb)
  for(let i=-12;i<=12;i++){
   box(i*100,0,-143,1.4,2500,1,0xb6c9d3);box(0,i*100,-143,2500,1.4,1,0xb6c9d3)
  }
  box(5,4,-142,950,500,2,0x9aafbc)
  for(const x of [-385,385])for(const y of [-185,185]){
   box(x,y,-96,52,52,80,navy);box(x,y,-136,75,75,12,black)
  }
  box(0,0,-50,900,445,52,navy)
  for(const x of [-450,450]){
   cylinder(x,0,-29,29,380,'y',steel,-s.belt/29)
   cylinder(x,0,-29,12,470,'y',silver,-s.belt/29,true)
  }
  box(0,0,-12,900,380,24,0x34586a)
  for(let i=0;i<30;i++)box((i*30+s.belt)%900-450,0,.15,2,378,.3,0x688997)
  for(const y of [-210,210]){
   box(0,y,-10,955,40,55,frame.pair?.includes('rails')?0xe33a3a:steel);box(0,y,21,924,17,8,silver)
   box(0,y,26,900,8,3,black)
   for(let x=-420;x<=420;x+=60)cylinder(x,y+Math.sign(y)*14,18,3,3,'z',navy)
  }
  box(450,247,-29,82,42,82,cyan)
  cylinder(450,272,-29,35,15,'y',navy)
  cylinder(450,285,-29,27,12,'y',steel,-s.belt/29,true)
  const accent=part=>frame.pair?.toLowerCase().includes(part)?0xe33a3a:orange
  box(s.stock,0,c.thick/2,380,c.width,c.thick,frame.pair?.toLowerCase().includes('stock')?0xf68067:0xe3b879)
  for(const k of [-1,1]){
   box(s.stock+177*k,0,c.thick+.4,1.6,c.width-24,.7,navy)
   box(s.stock,k*(c.width/2-12),c.thick+.4,355,1.6,.7,navy)
  }
  for(let i=0;i<4;i++)box(s.stock-72+i*16,0,c.thick+.4,8,c.width*.43,.7,cyan)
  box(85,c.fixture,45,40,40,90,accent('fixture'))
  cylinder(85,c.fixture,94,9,8,'z',navy)
  // Pneumatic clamp and guided rod on an independent support.
  box(-195,-213,75,50,46,150,navy);box(-195,-103,145,48,266,27,steel)
  cylinder(-195,0,164,23,86,'z',cyan)
  for(const z of [122,206])cylinder(-195,0,z,26,12,'z',navy)
  cylinder(-195,0,(215-s.clamp)/2,9,25+s.clamp,'z',silver)
  box(-195,0,90-s.clamp,50,60,10,accent('clamp'))
  for(const y of [-210,210]){
   box(s.x,y,42,108,50,29,cyan);box(s.x,y,133,64,44,158,navy)
   box(s.x,y+Math.sign(y)*23,133,39,4,118,steel)
  }
  box(s.x,0,220,75,475,55,cyan)
  for(const side of [-1,1])box(s.x+side*38,0,222,5,458,15,silver)
  box(s.x,s.y,253,92,74,22,navy)
  cylinder(s.x,s.y,281,29,36,'z',steel,s.motor*Math.PI*2,true)
  cylinder(s.x,s.y,300,23,4,'z',navy,s.motor*Math.PI*2,true)
  cylinder(s.x,s.y,(195+s.z+60)/2,11,135-s.z,'z',silver)
  cylinder(s.x,s.y,s.z+46,15,28,'z',accent('tool'))
  cylinder(s.x,s.y,s.z+21,10,22,'z',navy)
  cylinder(s.x,s.y,s.z+5,4,10,'z',silver)
  ctx.putImageData(img,0,0)
 }
}
function assemblyView(){
 return '<div class="spread"><h2>3D assembly</h2><div class="row"><button id="rg_report">Motion report</button><button class="primary" id="rg_apply">Apply dimensions</button></div></div>'+
 '<p>Shared training rig · '+(job.cycleLab?'Applied Cycle lab':'Machine example')+' · Station actions use an illustrative gantry pass. No CAM, controller or safety verification.</p>'+
 '<div id="rg_grid"><div class="panel"><div class="spread"><b id="rg_state" role="status"></b><div class="row"><button id="rg_iso">Isometric</button><button id="rg_top">Top view</button><button id="rg_front">Front view</button></div></div>'+
 '<canvas id="rg_canvas" width="1350" height="770" aria-label="Virtual conveyor and gantry"></canvas><small>Drag to orbit · Scroll to zoom · Orange marks the fixture, tool and clamp · Red indicates contact</small>'+
 '<div id="rg_read"></div><input type="range" id="rg_time" min="0" step="any" aria-label="Simulation time">'+
 '<div class="row"><button id="rg_play" class="primary">Play motion</button><button id="rg_back">Previous event</button><button id="rg_next">Next event</button><button id="rg_reset">Restart</button><select id="rg_speed" aria-label="Playback speed"><option value=".25">¼ speed</option><option value=".5">½ speed</option><option value="1" selected>1× speed</option><option value="2">2× speed</option></select></div><p id="rg_result"></p></div>'+
 '<div class="panel"><h3>Rig dimensions · mm</h3><p>900 × 380 mm belt · 380 mm stock length</p><div class="fields">'+rigFields.map(([k,label,min,max])=>'<label>'+label+'<input id="rg_'+k+'" type="number" min="'+min+'" max="'+max+'"></label>').join('')+'</div>'+
 '<button id="rg_defaults">Reset dimensions</button><h3>Event inspection</h3><select id="rg_event" aria-label="Cycle event"></select><p id="rg_note"></p><p>Apply dimensions and save before leaving. Temporary panel overrides are included when opened from Machine studio.</p></div></div>'+
 '<p>Contact screening uses bounding boxes for stock against side rails, fixture, tool and clamp, plus tool against fixture. Playback ends at first contact. Other collisions, acceleration limits, cutting forces and stopping distance are outside this study.</p>'
}
function startAssembly(scenario={}){
 let p=job;const el=k=>$('#rg_'+k),canvas=el('canvas'),draw=rigRenderer(canvas)
 const cam={yaw:.57,pitch:.58,zoom:1}
 let plan,ms=0,running=false,last=0,drag=null
 function pause(){
  running=false;clearInterval(ticker);el('play').textContent='Play motion'
 }
 function display(){
  if(!plan)return
  const frame=rigFrame(plan,ms),s=frame.pose
  draw(frame,plan.settings,cam)
  el('time').value=ms===plan.end?Math.ceil(ms):ms
  el('event').value=frame.step
  el('state').textContent='Event '+frame.step+' · '+frame.op+' · '+Math.round(ms)+' / '+Math.round(plan.end)+' ms'
  el('read').textContent='X '+s.x.toFixed(1)+'   Y '+s.y.toFixed(1)+'   Z '+s.z.toFixed(1)+'   |   Sheet '+s.stock.toFixed(1)+'   |   Clamp '+s.clamp.toFixed(1)+' mm'
  el('note').textContent='Block '+frame.block+' · '+(frame.stopped?(frame.pair||plan.run.reason||'Cycle complete'):'Virtual motion study')
  el('back').disabled=ms<=0
  el('next').disabled=ms>=plan.end
  el('play').disabled=plan.end===0
 }
 function seek(t){pause();ms=Math.max(0,Math.min(plan.end,t));display()}
 function refresh(){
  pause();plan=null
  for(const k of ['apply','report','time','play','back','next','reset','event'])el(k).disabled=true
  try{
   const c=Object.fromEntries(rigFields.map(([k])=>[k,el(k).valueAsNumber]))
   plan=rigPlan(p,c,scenario.levels,scenario.fault)
   el('time').max=Math.ceil(plan.end)
   el('event').replaceChildren(...plan.run.trace.filter(r=>(r.duration||r===plan.run.trace.at(-1)||r.step===plan.contact?.step)&&r.start<=plan.end&&(!plan.contact||r.step<=plan.contact.step)).map(r=>new Option(r.step+' · '+r.op+' · '+r.start+' ms',r.step)))
   for(const k of ['apply','report','time','reset','event'])el(k).disabled=false
   el('result').className=plan.contact||plan.run.reason?'bad':'note'
   el('result').textContent=plan.contact?'Contact · '+plan.contact.pair+' · Event '+plan.contact.step+' at '+Math.round(plan.end)+' ms':plan.run.reason?'Cycle stopped · '+plan.run.reason:'No contact found in the five modeled pairs.'
   seek(0)
  }catch(e){
   canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height)
   for(const k of ['state','note','read'])el(k).textContent=''
   el('result').className='bad';el('result').textContent=e.message
  }
 }
 function load(c){for(const [k] of rigFields)el(k).value=c[k];refresh()}
 function tick(){
  if(!running||!canvas.isConnected||job!==p){pause();return}
  const now=performance.now()
  ms=Math.min(plan.end,ms+(now-last)*Number(el('speed').value));last=now
  display()
  if(ms>=plan.end)pause()
 }
 el('play').onclick=()=>{
  if(running)return pause()
  if(ms>=plan.end)seek(0)
  last=performance.now();running=true;el('play').textContent='Pause motion'
  ticker=setInterval(tick,33)
 }
 el('time').oninput=()=>seek(+el('time').value)
 el('event').onchange=()=>seek(plan.run.trace[+el('event').value-1].start)
 el('back').onclick=()=>seek(plan.run.trace.slice().reverse().find(r=>r.start<ms)?.start??0)
 el('next').onclick=()=>seek(plan.run.trace.find(r=>r.start>ms)?.start??plan.end)
 el('reset').onclick=()=>seek(0)
 for(const [k,yaw,pitch] of [['iso',.57,.58],['top',0,Math.PI/2],['front',0,.03]])
  el(k).onclick=()=>{Object.assign(cam,{yaw,pitch,zoom:1});display()}
 canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,...cam};canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{
  if(!drag)return
  cam.yaw=drag.yaw+(e.clientX-drag.x)/140
  cam.pitch=Math.max(.03,Math.min(Math.PI/2,drag.pitch+(e.clientY-drag.y)/160))
  display()
 }
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null}
 canvas.onwheel=e=>{e.preventDefault();cam.zoom=Math.max(.6,Math.min(2.5,cam.zoom*Math.exp(-e.deltaY*.001)));display()}
 for(const [k] of rigFields)el(k).oninput=refresh
 el('defaults').onclick=()=>load(rigSettings())
 el('apply').onclick=()=>safe(()=>{pause();p=job=validate({...job,rig:plan.settings});markDirty();toast('Dimensions applied. Save the project.')})
 el('report').onclick=()=>download('Motion-review.json',JSON.stringify({machine:p.id,scenario,...rigReport(plan)},null,2),'application/json')
 load(rigSettings(p.rig))
}
