// Family-specific process studies. All dimensions in mm. No physical driver or IO assignments.
const pfFamilies={
 'PAP-001':{
  title:'Paper cutter',axes:2,head:'No head',cylinders:2,aux:'Clamp hold',parallel:[1,2],
  defaults:{W:450,H:320,w:210,h:148,stack:25,dwell:300},
  actions:['Set back gauge','Clamp stack','Knife down','Knife return'],sensors:['Stack present','Gauge settled','Clamp confirmed','Bottom reached'],
  review:'Check gauge references, two-hand control, clamp force and blade restraint. One representative strip cut per cycle.'
 },
 'BND-001':{
  title:'Paper folder',axes:2,head:'No head',cylinders:0,aux:'Rollers',parallel:[0,1,2],
  defaults:{W:297,H:210,panels:3,shorten:2},
  actions:['Feed sheet','Set buckle','Fold panels','Deliver sheet'],sensors:['Sheet present','Lead edge','Plate ready','Fold sensed'],
  review:'Verify buckle stops, fold direction, roller nip and double-sheet detection. Roll fold with a shortened final panel.'
 },
 'BND-013':{
  title:'Perfect binder',axes:2,head:'No head',cylinders:2,aux:'Block clamp',parallel:[0,1,2],
  defaults:{W:148,H:210,pages:128,caliper:.1,glue:.5,allowance:5,dwell:500},
  actions:['Clamp book','Coat spine','Nip cover','Release book'],sensors:['Block ready','Glue ready','Cover present','Nip complete'],
  review:'Verify clamp clearance, adhesive conditions, nip dwell and cover alignment. No thermal model.'
 },
 'CNC-002':{
  title:'CNC router',axes:3,head:'Spindle',cylinders:0,aux:'Extraction',parallel:[1,2,3],
  defaults:{W:400,H:300,w:80,h:50,diameter:6,cutDepth:3,passDepth:1,rpm:12000},
  actions:['Locate origin','Spindle wait','Route profile','Retract Z'],sensors:['Stock fixed','Origin reached','Speed confirmed','Path complete'],
  review:'Verify tool reach, workholding, spindle speed and safe Z. Rectangular centreline passes at ideal speed, no cutter compensation.'
 },
 'LAS-001':{
  title:'Laser cutter',axes:2,head:'Laser module',cylinders:0,aux:'Extraction',parallel:[0,1,2,3],
  defaults:{W:400,H:300,w:120,h:80,kerf:.2,dwell:500},
  actions:['Locate origin','Purge air','Trace outline','Post purge'],sensors:['Bed clear','Air ready','Enclosure ready','Path complete'],
  review:'Verify enclosure, cooling, extraction and independent beam isolation. Outside kerf offset only. No beam or power model.'
 },
 'PKG-001':{
  title:'Packaging cutter',axes:2,head:'Knife',cylinders:0,aux:'Vacuum bed',parallel:[0,1,2],
  defaults:{W:500,H:350,w:80,h:120,depth:40,tab:12},
  actions:['Register sheet','Score panels','Cut blank','Release sheet'],sensors:['Sheet present','Mark found','Scores complete','Knife parked'],
  review:'Check registration marks, tool offsets and hold-down. One carton with 1 mm corner relief. Tool changes and repositioning time excluded.'
 }
}
const pfLabels={W:'Stock X · mm',H:'Stock Y · mm',w:'Part width · mm',h:'Part height · mm',stack:'Stack height · mm',dwell:'Dwell · ms',panels:'Panel count',shorten:'Tuck reduction · mm',pages:'Page count',caliper:'Leaf caliper · mm',glue:'Glue · mm',allowance:'Hinge · mm',diameter:'Tool diameter · mm',cutDepth:'Depth · mm',passDepth:'Depth per pass · mm',rpm:'Spindle · RPM',kerf:'Kerf · mm',depth:'Carton depth · mm',tab:'Glue tab · mm',speed:'Process rate · mm/s',repeat:'Cycles · 1–5'}
function pfDefaults(id){
 const f=pfFamilies[id]
 return {family:id,...f.defaults,speed:id==='CNC-002'?50:100,repeat:1}
}
function pfDesign(s){
 if(!Object.hasOwn(pfFamilies,s.family))throw Error('Unknown station family.')
 const id=s.family,f=pfFamilies[id],c=pfDefaults(id)
 for(const k of Object.keys(c).slice(1)){
  const [lo,hi]=({W:[20,2000],H:[20,2000],repeat:[1,5],speed:[1,200],caliper:[.01,5],glue:[0,5],allowance:[0,50],shorten:[0,50],kerf:[0,2],rpm:[100,60000],dwell:[50,5000],stack:[1,100],panels:[2,12],pages:[2,10000],diameter:[.1,50],cutDepth:[.1,40],passDepth:[.1,40]})[k]||[1,2000]
  if(!Number.isFinite(s[k])||s[k]<lo||s[k]>hi||['panels','pages','repeat','rpm','dwell'].includes(k)&&!Number.isInteger(s[k]))throw Error(pfLabels[k]+' · check range '+lo+'–'+hi)
  c[k]=s[k]
 }
 const {W,H,w,h}=c,jobFields={W,H,q:c.repeat,rotate:false,m:5,gap:0}
 for(const k of ['w','h','depth','tab','panels','shorten','pages','caliper','glue','allowance','diameter','cutDepth','passDepth'])if(k in c)jobFields[k]=c[k]
 if(c.panels)jobFields.foldType='Roll'
 if(c.diameter||'kerf' in c)jobFields.m=(c.diameter||c.kerf)/2+5
 const layout=plan({...defaults(id),...jobFields})
 const stages=f.actions.map((name,i)=>({name,sensor:f.sensors[i],paths:[],distance:0,wait:0}))
 function path(i,...points){
  stages[i].paths.push(points)
  for(let j=1;j<points.length;j++)stages[i].distance+=Math.hypot(...points[j].map((v,n)=>v-points[j-1][n]))
 }
 const wait=(i,ms)=>stages[i].wait=ms
 const line=(i,length)=>path(i,[0,0],[length,0])
 const stats=[]
 if(id==='PAP-001'){
  line(0,h+5);wait(1,c.dwell);line(2,c.stack);line(3,c.stack)
  stats.push('First gauge '+(h+5)+' mm',layout.n+' pieces per sheet')
 }else if(id==='BND-001'){
  line(0,W);line(1,layout.panel)
  for(let n=1;n<c.panels;n++)line(2,n*layout.panel)
  line(3,layout.panel-c.shorten)
  stats.push('Fold stops '+stages[2].paths.map(a=>fmt(a[1][0])).join(' / ')+' mm','Tuck '+fmt(layout.panel-c.shorten)+' mm')
 }else if(id==='BND-013'){
  const span=2*W+layout.spine+2*c.allowance
  if(layout.spine>80||span>1000)throw Error('Study limit is an 80 mm spine and 1000 mm cover.')
  line(0,layout.spine);line(1,H);wait(2,c.dwell);line(3,layout.spine)
  stats.push('Spine '+fmt(layout.spine)+' mm','Cover '+fmt(span)+' mm')
 }else if(id==='PKG-001'){
  const blank=cartonBlank(w,h,c.depth,c.tab,c.depth,1)
  wait(0,250);wait(3,200)
  for(const a of blank.lines)path(a.layer==='Score'?1:2,...a.points.map(([x,y])=>[x+5,y+5]))
  stats.push('Blank '+blank.width+' × '+blank.height+' mm',fmt(stages[1].distance)+' mm score')
 }else{
  const router=id==='CNC-002',n=router?Math.ceil(c.cutDepth/c.passDepth):1
  if(n>12||router&&(c.passDepth>c.cutDepth||c.diameter>=Math.min(w,h)))throw Error('Check tool diameter and pass depth. Use 1–12 passes.')
  const a=jobFields.m-(c.kerf||0)/2,b=a+w+(c.kerf||0),d=a+h+(c.kerf||0)
  path(0,[0,0],[a,a]);wait(1,c.dwell||500)
  let z=0
  for(let j=1;j<=n;j++){
   const depth=router?Math.min(c.cutDepth,c.passDepth*j):0
   path(2,[a,a,z],[a,a,-depth],[b,a,-depth],[b,d,-depth],[a,d,-depth],[a,a,-depth]);z=-depth
  }
  if(router)path(3,[a,a,z],[a,a,0]);else wait(3,c.dwell)
  stats.push(router?n+' passes at '+c.rpm+' RPM':'Offset '+fmt(c.kerf/2)+' mm',fmt(stages[2].distance)+' mm path')
 }
 for(const a of stages)a.hold=Math.max(30,Math.ceil((a.wait+1000*a.distance/c.speed)/10)*10)
 const scans=stages.reduce((sum,a)=>sum+a.hold/10+2,0)*c.repeat
 if(scans>4000)throw Error('Cycle exceeds 4000 scans. Reduce size, passes or cycles.')
 stats.push(fmt(scans/100)+' s per batch')
 return {f,c,stages,jobFields,stats:stats.join(' · '),layout}
}

function pfProgram(board,d){
 return scClean({...scBase(board),repeat:d.c.repeat,steps:d.stages.map(({name,hold},i)=>({name,input:i,out:i,hold,timeout:500,logic:{...vlDefault(),kind:'Motor'}}))})
}
function pfLogic(f){
 const rung=(out,...branches)=>({out,branches,preset:1,reset:''})
 // I6 is the auxiliary window, held across controller changeover scans.
 const rungs=[rung('M0',['I4','I5','I7']),...f.actions.map((_,i)=>rung('Q'+i,['M0',f.parallel.includes(i)?'I6':'!I6',...f.actions.map((_,j)=>(i===j?'':'!')+'I'+j)])),rung('M1',['!I0','!I1','!I2','!I3'],['Q0'],['Q1'],['Q2']),rung('Q4',['M0','I6','M1'],['Q3','I6'])]
 const labels=[...f.actions.map(n=>n+' request'),'Stage feedback','Independent proof','Auxiliary window','Run permit',...f.actions,f.aux]
 return {rungs,widgets:labels.map((label,i)=>({label,tag:i<8?'I'+i:'Q'+(i-8),wide:false}))}
}
function pfBuild(w,d,unit){
 const {c,f}=d
 const rows=Array.from({length:f.axes},(_,i)=>({...wizardAxis(i),travel:[c.W,c.H,60][i],rate:60*c.speed}))
 const {p}=setupMachineProject({...w,id:c.family,axes:f.axes,rows,cylinders:f.cylinders,head:f.head,rpm:c.rpm||0})
 Object.assign(p,d.jobFields,{feed:60*c.speed,sequenceCore:pfProgram(p.board,d)})
 return pc11Finish(p,c,unit)
}
const pfExpected=['Complete','Guard','Stop','Timeout','Timeout','Lost input','Interlock']
function pfSim(v,d,table,id){
 const {f,stages}=d,m=scReset(),frames=[],at=[1,4,4,1,1,1,1][id]
 const names=['Normal','Guard open','Stop request',f.actions[0]+' stalled',f.sensors[2]+' missing',f.sensors[2]+' lost','False '+f.sensors[2].toLowerCase()]
 let reason='',injected=false,done=0,progress=0
 for(let scan=1;scan<=4000;scan++){
  const stage=m.pc,a=stages[stage],cycle=m.cycle+1,fault=scan>=at?id:0
  if(!a){reason='Unknown stage';break}
  const missing=stage===2&&(id===4||id===5&&m.state===1)
  const proof=stage===0||done>=stage
  const feedback=proof&&!missing
  const guard=fault!==1,stop=fault===2
  const inputs=feedback?1<<stage:0
  const request=scAdvance(v,m,inputs,guard,stop,v.period)
  const independent=proof&&!(stage===2&&id===6)
  const windowOpen=f.parallel.includes(stage)&&m.state<2
  const plcInputs=(request&15)|(feedback?16:0)|(independent?32:0)|(windowOpen?64:0)|(guard&&!stop&&m.state<2?128:0)
  const outputs=table[plcInputs]
  const stalled=id===3&&stage===0
  if(!guard||stop||missing||stalled&&request||id===6&&stage===2&&request)injected=true
  if(m.state>=2)reason=scStates[m.state]
  else if((outputs&15)!==request||request&&request!==1<<stage)reason='Interlock'
  else if(request&&!stalled)progress+=v.period
  if(progress>=a.hold)done=stage+1
  frames.push({scan,time:scan*v.period,cycle,stage,state:m.state,inputs,request,plcInputs,outputs,fault,progress:Math.min(1,progress/a.hold)})
  if(reason)break
  if(m.pc!==stage){progress=0;if(!m.pc)done=0}
 }
 const pass=reason===pfExpected[id]&&!frames.at(-1)?.outputs&&(id?injected:m.cycle===d.c.repeat&&done===4)
 return {name:names[id],frames,reason:reason||'Scan budget exceeded',pass,at}
}
function pfRun(p){
 const d=pfDesign(p.proCell.spec),{f,c,jobFields}=d,issues=[]
 const current=Object.keys(jobFields).map(k=>p[k])
 if(p.shape!=='Rectangle'||p.maxFeed!==c.speed*60||p.id!==c.family||p.axes!==f.axes||p.travelX!==c.W||p.travelY!==c.H||p.travelZ!==(f.axes===3?60:0)||p.feed!==60*c.speed||p.layoutPlan?.head!==f.head||p.layoutPlan?.rpm!==(c.rpm||0)||Object.keys(jobFields).some(k=>jobFields[k]!==p[k]))issues.push('Machine or workpiece differs from station design.')
 const table=pc11Table(p),logic=pfLogic(f)
 if(JSON.stringify(p.rungs)!==JSON.stringify(logic.rungs)||JSON.stringify(p.widgets)!==JSON.stringify(logic.widgets))issues.push('PLC or HMI tags changed.')
 if(JSON.stringify(p.sequenceCore)!==JSON.stringify(pfProgram(p.board,d)))issues.push('Sequence changed.')
 const runs=pfExpected.map((_,i)=>pfSim(p.sequenceCore,d,table,i))
 for(const a of runs)if(!a.pass)issues.push(a.name+' · '+a.reason)
 const key=platformHash([pc11Key(p),current,p.feed,p.maxFeed,p.shape,p.axes,p.outline,p.paths,p.operations])
 const summary=runs.filter(a=>a.pass).length+'/7 scenarios · '+(issues.join(' · ')||'virtual checks only')
 return {runs,issues,summary,table,key,ok:!issues.length}
}

function pfFiles(c){
 const {stages,layout,stats,f}=pfDesign(c)
 return {
  'Process.txt':[f.title,stats,f.review,...layout.notes,'Ideal stage lengths and waits only. No acceleration, force or braking model. Paths are local study coordinates. Never run as toolpaths.'].join('\n'),
  'Cycle.csv':csvTable([['Stage','Trigger','Request','Parallel output','Length mm','Dwell ms','Hold ms'],...stages.map((a,i)=>[a.name,a.sensor,'Q'+i,f.parallel.includes(i)?f.aux:'',fmt(a.distance),a.wait,a.hold])]),
  'Geometry.csv':csvTable([['Stage','Path','Vertex','X mm','Y mm','Z mm'],...stages.flatMap(a=>a.paths.flatMap((path,i)=>path.map(([x,y,z=0],j)=>[a.name,i+1,j+1,fmt(x),fmt(y),fmt(z)])))]),
  'Study.svg':pfScene(c,null)
 }
}
function pfScene(c,frame){
 const {f,stages}=pfDesign(c),{W,H,w,h}=c
 const scale=Math.min(410/W,200/H),a=frame?.stage??-1,part=frame?.progress||0
 const label=(x,y,t,color='#c3d9e8')=>`<text x="${x}" y="${y}" font-size="14" fill="${color}">${esc(t)}</text>`
 const line=(x,y,b,d,color='#5de4c7')=>`<line x1="${x}" y1="${y}" x2="${b}" y2="${d}" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/>`
 let drawing=`<rect width="${W}" height="${H}" fill="#193950" stroke="#7095ad" vector-effect="non-scaling-stroke"/>`
 if(c.stack){
  for(let x=5;x+w<=W-5;x+=w)for(let y=5;y+h<=H-5;y+=h)drawing+=`<rect x="${x}" y="${y}" width="${w}" height="${h}" stroke="#6390ac" vector-effect="non-scaling-stroke" fill="none"/>`
  const y=(h+5)*(a===0?part:1)
  drawing+=line(0,y,W,y,a===2?'#ff9d63':'#5de4c7')
 }else if(c.panels){
  stages[2].paths.forEach((path,i)=>{const x=path[1][0];drawing+=line(x,0,x,H,i%2?'#ffba78':'#5de4c7')})
 }else if(c.pages){
  const width=stages[0].distance
  drawing+=line(width,0,width,H)+line(0,0,0,H*(a===1?part:1),'#ffba78')
 }else{
  stages.forEach((stage,i)=>{
   let left=stage.distance*part
   for(const path of stage.paths){
    const points=path.map(([x,y])=>x+','+y).join(' ')
    drawing+=`<polyline points="${points}" fill="none" stroke="${i===1?'#ffba78':'#5de4c7'}" stroke-width="2" vector-effect="non-scaling-stroke"/>`
    if(i!==a)continue
    for(let j=1;j<path.length;j++){
     const u=path[j-1],v=path[j],dist=Math.hypot(...v.map((n,k)=>n-u[k]))
     if(left>=0&&left<=dist&&dist){
      const at=k=>u[k]+(v[k]-u[k])*left/dist
      drawing+=`<circle cx="${at(0)}" cy="${at(1)}" r="${6/scale}" fill="#fff"/>`
      left=-1
     }else left-=dist
    }
   }
  })
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 690 260" role="img" aria-label="${f.title} process study"><rect width="690" height="260" fill="#0c1e2d"/><g transform="translate(22 24) scale(${scale})">${drawing}</g>
 ${label(22,245,W+' × '+H+' mm · '+(c.pages?'book block':'stock'))}${label(462,40,f.title,'#6ff4d1')}
 ${stages.map((t,i)=>label(462,80+32*i,(a===i?'▶ ':'0'+(i+1)+'  ')+t.name,a===i?'#ffba78':'#c3d9e8')).join('')}
 ${label(462,232,a<0?'Process study':'Stage '+Math.round(part*100)+'% · Cycle '+frame.cycle)}</svg>`
}
function pfFlow(c,stage){
 const {f,stages}=pfDesign(c)
 return '<div class="pcFlow" style="grid-template-columns:repeat(2,minmax(0,1fr))">'+stages.map((s,i)=>`<div class="${i===stage?'active':''}">0${i+1} · ${s.sensor}<strong>${s.name} · ${s.hold} ms</strong>Q${i}${f.parallel.includes(i)?' + Q4 '+f.aux:''}</div>`).join('')+'</div>'
}
