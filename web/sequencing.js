// All sensor changes and stop tests are simulated on the 10 ms visual interpreter.
const seqExamples=[
 ['Printing · sheet register','PRT-003','Sheet detected','Register ready','Side lay','Spring cylinder','Align sheet',30,350],
 ['Signage · vacuum fixture','SIG-004','Panel detected','Fixture ready','Vacuum pad','Vacuum','Hold panel',60,600],
 ['Packaging · carton fold','PKG-003','Blank detected','Fold ready','Fold paddle','Spring cylinder','Fold flap',50,450],
 ['Binding · cover press','BND-014','Cover detected','Book ready','Nip cylinder','Spring cylinder','Press cover',25,650],
 ['Labels · web index','LBL-009','Label detected','Product ready','Applicator','Spring cylinder','Apply label',20,300]
]
function seqExample(index){
 const [name,base,stock,ready,device,type,action,travel,ms]=seqExamples[index]
 const c=ucDefaults()
 c.base=base
 c.inputs[0].name=stock;c.inputs[1].name=ready
 c.devices[0].name=device;c.devices[0].type=type
 c.steps[0].name='Index material';c.steps[0].amount=travel
 c.steps[1].name=action;c.steps[1].amount=ms
 c.steps[2].amount=-travel
 return {name,c:ucCheck(c).c}
}
function seqPatterns(c){
 const operations=c.steps.map((_,index)=>({kind:'op',index}))
 const wait={kind:'wait',sensor:c.steps[0].input,on:true,ms:1000}
 return [['Start on material',{kind:'loop',count:1,a:[wait,{kind:'timer',ms:50}]}],
  ['Conditional cycle',{kind:'if',sensor:wait.sensor,on:true,a:operations,b:[{kind:'timer',ms:100}]}],
  ['Repeat station twice',{kind:'loop',count:2,a:[wait,...operations]}]]
}
function seqBundle(c,blocks,name){
 if(typeof name!=='string'||!name.trim()||name.length>60||/[\x00-\x1f]/.test(name))throw Error('Enter a block name of 1–60 characters.')
 const clean=vpCompile(c,{...vpSeed(c),blocks}).v
 return {format:'Omega sequence group 1',name:name.trim(),design:clean.design,blocks:clean.blocks}
}
function seqRead(c,text){
 if(typeof text!=='string'||text.length>65536)throw Error('Select a sequence group up to 64 KiB.')
 const x=JSON.parse(text)
 if(x?.format!=='Omega sequence group 1'||x.design!==platformHash(c))throw Error('Use a group from the same station design, including sensor and operation order.')
 return seqBundle(c,x.blocks,x.name)
}
function seqPaths(items,root='',map=new Map()){
 items.forEach((b,i)=>{
  const id=root+(i+1)
  map.set(id,b)
  if(b.a)seqPaths(b.a,id+'A.',map)
  if(b.b)seqPaths(b.b,id+'B.',map)
 })
 return map
}
function seqTrial(c,flow,test){
 const sim=vpMachine(c,flow)
 let i=0
 while(sim.status==='Running'){
  const scan=sim.frames.length+1
  if(flow.changes[i]?.scan===scan)sim.inputs=flow.changes[i++].inputs
  const inject=scan===test.scan
  if(inject&&test.kind==='input')sim.inputs^=1<<test.sensor
  sim.tick(inject&&test.kind==='stop',inject&&test.kind==='guard')
 }
 return sim
}
function seqAudit(c,flow){
 const compiled=vpCompile(c,flow),v=compiled.v,paths=seqPaths(v.blocks)
 const travel=vcTravel(compiled)
 const normal=vpReplay(c,v),tests=[],notes=[],branches=[],seen=new Set()
 const add=(label,kind,scan,expected,sensor)=>{
  const test={label,kind,scan,expected,sensor}
  const run=kind==='baseline'?normal:seqTrial(c,v,test)
  const last=run.frames.at(-1)
  const pass=last.outputs===0&&run.status.startsWith(expected)&&(kind==='baseline'||last.scan===scan)
  tests.push({...test,pass,actual:run.status,end:last.scan,demand:last.outputs})
 }
 add('Recorded cycle','baseline',0,'Complete')
 const start=normal.frames.find((f,i)=>i>0&&f.outputs&&normal.frames[i-1].outputs)?.scan||1
 add('Stop request','stop',start,'Stopped')
 add('Guard opens','guard',start,'Guard open')
 for(const [id,b] of paths){
  if(b.kind==='if'){
   const taken=normal.events.filter(row=>row[1]===id).map(row=>row[2])
   const then=taken.includes('Then'),other=taken.includes('Else')
   branches.push([id,c.inputs[b.sensor].name,then,other])
   if(!then||!other)notes.push('Block '+id+' · untested '+(!then&&!other?'both paths':then?'Else':'Then')+'.')
  }
 }
 for(const frame of normal.frames){
  for(const id of frame.active){
   const b=paths.get(id)
   if(b?.kind!=='op')continue
   const s=compiled.actions[b.index][0].s
   if(s.logic.kind==='Timer'||!(frame.outputs&1<<s.out))continue
   const next=normal.frames[frame.scan]
   if(!next?.active.includes(id)||!(next.outputs&1<<s.out))continue
   for(const sensor of [s.input,...(s.logic.gate?[Math.abs(s.logic.gate)-1]:[])]){
    const key=b.index+'-'+sensor
    if(seen.has(key))continue
    seen.add(key)
    add(s.name+' · S'+sensor+' '+c.inputs[sensor].name,'input',next.scan,'Input lost',sensor)
   }
  }
 }
 const executed=new Set(normal.events.filter(([,id,event])=>{
  const b=paths.get(id)
  return b?.kind==='op'&&event===c.steps[b.index].name
 }).map(row=>row[1]))
 for(const [id,b] of paths)if(b.kind==='op'&&!executed.has(id))notes.push('Block '+id+' · '+c.steps[b.index].name+' did not run.')
 if(!seen.size)notes.push('No active motor or actuator interval was available for a sensor-loss test.')
 if(v.changes.some(e=>e.scan>normal.frames.length))notes.push('Recorded changes remain after the last scan.')
 const passed=tests.filter(t=>t.pass).length
 return {tests,notes,travel,branches,passed,status:passed===tests.length&&!notes.length?'Simulated':'Review',
  summary:passed+' / '+tests.length+' expected results · '+notes.length+' coverage notes'}
}
const seqHead=['Test','Injection scan','Expected','Observed','Final scan','Final demand','Result']
const seqRows=r=>r.tests.map(t=>[t.label,t.scan||'—',t.expected,t.actual,t.end,t.demand,t.pass?'Expected':'Review'])
function seqFiles(c,v){
 let r
 try{r=seqAudit(c,v)}catch(e){return {'Sequence review.txt':'Review required · '+e.message}}
 return {'Sequence review.txt':[vpScope,r.status,r.summary,'One trigger and condition change per exercised operation and sensor. Stop and guard tests interrupt an active interval when available. No physical response times are inferred.',...r.notes].join('\n'),
  'Fault tests.csv':csvTable([seqHead,...seqRows(r)]),
  'Branch coverage.csv':csvTable([['Block','Sensor','Then observed','Else observed'],...r.branches]),
  'Travel envelope.csv':csvTable([['Axis','Minimum mm','Maximum mm','Travel mm'],...r.travel]),
  'Sequence tests.json':JSON.stringify(r,null,2)}
}
function seqCylinder(c,sim,f){
 if(!f)return ''
 return c.devices.map((d,i)=>{
  if(d.type!=='Spring cylinder')return ''
  const mask=1<<(c.axes.length+i)
  let fraction=0
  for(let j=0;j<f.scan;j++){
   const on=sim.frames[j].outputs&mask
   fraction=Math.min(1,Math.max(0,fraction+(on?10/d.extend:-10/d.back)))
  }
  const phase=f.outputs&mask?fraction>=.999999?'Extended':'Extending':fraction<.000001?'Returned':'Returning'
  return `<div>${esc(d.name)} · ${phase} · ${fmt(d.stroke*fraction)} mm<progress value="${fraction}" max="1"></progress></div>`
 }).join('')
}
function seqPanel(){
 return `<details id="seqPanel"><summary>Stop, guard and sensor tests</summary>
 <p>Run the recorded cycle, then interrupt virtual demands. Select a result to inspect its final scan. Tests leave the recorded inputs unchanged.</p>
 <div class="row"><button id="seqCheck">Run fault tests</button><button id="seqGuard">Open virtual guard</button></div>
 <div id="seqResults"></div></details>`
}
function seqResults(r){
 return `<b>${esc(r.status+' · '+r.summary)}</b>
 <div>${r.tests.map((t,i)=>`<button data-trial="${i}"><span>${esc(t.label)}<small>${esc(t.actual)} · scan ${t.end} · Q ${t.demand}</small></span><b>${t.pass?'Expected':'Review'}</b></button>`).join('')}</div>
 <p>${esc(r.notes.join(' '))}</p>
 <small>Travel across branches and repeats</small>${r.travel.map(([axis,min,max,limit])=>`<div>${axis} · ${min} to ${max} mm / ${limit} mm</div>`).join('')}`
}
