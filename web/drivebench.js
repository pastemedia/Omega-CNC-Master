// Separate analytical step response and linear spindle reference. No device writes.
const benchAxisFields={
 natural:['Natural frequency · Hz',1,500],damping:['Damping ratio',.1,2],
 reserve:['Torque reserve · %',0,200],actual:['Observed travel · mm',-1e6,1e6,true],tolerance:['Travel tolerance · mm',.00001,100]
}
const benchVfdFields={
 poles:['Motor poles',2,24],ratedHz:['Rated frequency · Hz',1,2000],ratedRPM:['Rated motor rpm',1,120000],
 ratio:['Motor / spindle ratio',.01,100],minHz:['Minimum · Hz',0,2000],maxHz:['Maximum · Hz',1,2000],
 limit:['Spindle limit · rpm',1,200000],target:['Target spindle rpm',1,200000],
 up:['0 to max · s',.01,3600],down:['Max to 0 · s',.01,3600],
 measured:['Tachometer · rpm',0,200000,true],rpmTolerance:['RPM tolerance · %',0,100]
}
const benchRefs=['0–10 V','4–20 mA','Digital Hz']
function benchDefault(n){
 return {axes:Array.from({length:n},()=>({natural:30,damping:.7,reserve:0,actual:null,tolerance:.05})),
  spindle:{enabled:false,reference:benchRefs[0],poles:2,ratedHz:400,ratedRPM:24000,ratio:1,minHz:100,maxHz:400,limit:24000,target:12000,up:10,down:15,measured:null,rpmTolerance:2}}
}
function benchClean(v,n){
 if(v===undefined)return benchDefault(n)
 if(!Array.isArray(v?.axes)||v.axes.length!==n||typeof v.spindle?.enabled!=='boolean'||!benchRefs.includes(v.spindle.reference))throw Error('Check drive bench axes and spindle settings.')
 function clean(fields,data,label){
  return Object.fromEntries(Object.entries(fields).map(([key,[title,min,max,optional]])=>{
   const value=data?.[key]
   if(!(optional&&value===null)&&(!Number.isFinite(value)||value<min||value>max))throw Error(label+' · '+title+' must be '+min+'–'+max+'.')
   return [key,value]
  }))
 }
 const {enabled,reference}=v.spindle
 const spindle={enabled,reference,...clean(benchVfdFields,v.spindle,'Spindle')}
 if(spindle.poles%2||spindle.minHz>=spindle.maxHz)throw Error('Use an even pole count and a minimum below maximum frequency.')
 return {axes:v.axes.map((a,i)=>clean(benchAxisFields,a,'XYZAB'[i])),spindle}
}
function benchResponse(a){
 const z=a.damping,w=2*Math.PI*a.natural,b=Math.sqrt(Math.abs(1-z*z))
 const duration=9*(z>1?z+b:1/z)/w
 const samples=Array.from({length:241},(_,i)=>{
  const t=duration*i/240,x=t*w
  const residual=z===1?(1+x)*Math.exp(-x):z<1?
   Math.exp(-z*x)*(Math.cos(b*x)+z/b*Math.sin(b*x)):
   ((z+b)*Math.exp((-z+b)*x)-(z-b)*Math.exp((-z-b)*x))/(2*b)
  return [t*1000,100*(1-residual)]
 })
 const last=samples.findLastIndex(([,y])=>Math.abs(y-100)>2)
 return {samples,settle:samples[last+1]?.[0]??null,overshoot:z>=1?0:100*Math.exp(-Math.PI*z/b)}
}
function benchRun(p,study,axes){
 const v=benchClean(study.bench,study.rows.length),issues=[],records=[]
 const motors=axes.map((a,i)=>{
  const row=study.rows[i],config=v.axes[i],need=a.torque*(1+config.reserve/100)
  if(config.reserve&&need>row.torque)issues.push(a.name+' · Torque demand with reserve exceeds available torque.')
  const delta=config.actual===null?null:config.actual-row.distance
  if(delta!==null&&Math.abs(delta)>config.tolerance+1e-10)issues.push(a.name+' · Observed travel outside tolerance.')
  records.push([a.name,'mm',row.distance,config.actual,delta,config.tolerance])
  const comparison=dvtMotors.map((kind,j)=>{
   const pulses=j===2?row.pulses:row.steps*row.micro,hz=pulses*a.rpm/60
   return [kind,dvtNum(hz),hz>row.hz?'Above pulse limit':'Within pulse limit',j?dvtNum(a.pitch/row.counts):'—',j?dvtNum(row.counts/pulses):'—']
  })
  return {need,comparison,response:row.kind===dvtMotors[2]?benchResponse(config):null}
 })
 const s=v.spindle
 let spindle=null
 if(s.enabled){
  const hz=s.target*s.ratio*s.ratedHz/s.ratedRPM,share=hz/s.maxHz,sync=120*s.ratedHz/s.poles
  const flags=[]
  if(s.ratedRPM>sync+1e-8)flags.push('Rated speed exceeds synchronous speed for the entered poles.')
  if(hz<s.minHz||hz>s.maxHz)flags.push('Target outside frequency range.')
  if(s.maxHz>s.ratedHz)flags.push('Maximum frequency exceeds the motor rating.')
  if(s.ratedRPM*s.maxHz/s.ratedHz/s.ratio>s.limit+1e-8||s.target>s.limit)flags.push('Speed exceeds the spindle limit.')
  if(p.layoutPlan?.head?.startsWith('Spindle')&&p.layoutPlan.rpm&&s.limit>p.layoutPlan.rpm)flags.push('Spindle limit exceeds the applied layout rating.')
  const ref=s.reference===benchRefs[0]?dvtNum(10*share)+' V':s.reference===benchRefs[1]?dvtNum(4+16*share)+' mA':dvtNum(hz)+' Hz'
  const delta=s.measured===null?null:s.measured-s.target,band=s.target*s.rpmTolerance/100
  if(delta!==null&&Math.abs(delta)>band+1e-10)flags.push('Tachometer outside tolerance.')
  issues.push(...flags.map(x=>'Spindle · '+x))
  records.push(['Spindle','rpm',s.target,s.measured,delta,band])
  spindle={hz,ref:flags.length?'Withheld':ref,sync,up:share*s.up,down:share*s.down,flags}
 }
 return {motors,spindle,issues,records:records.map(([name,unit,target,actual,delta,band])=>[name,unit,target,actual??'',dvtNum(delta),dvtNum(band),actual===null?'Unrecorded':Math.abs(delta)>band+1e-10?'Review':'Within tolerance'])}
}
const benchHeaders=['Axis','Unit','Target','Observed','Difference','Tolerance ±','Reading']
const benchCompareHeaders=['Motor option','Hz','Pulse rate','mm/count','Counts/pulse']
function benchFiles(v,run){
 const b=run.bench,s=v.bench.spindle
 const files={'Observations.csv':csvTable([benchHeaders,...b.records]),
  'Motor options.csv':csvTable([['Axis',...benchCompareHeaders],...b.motors.flatMap((m,i)=>m.comparison.map(row=>['XYZAB'[i],...row]))]),
  'Torque reserve.csv':csvTable([['Axis','Reserve %','Required N m','Available N m'],...b.motors.map((m,i)=>['XYZAB'[i],v.bench.axes[i].reserve,m.need,v.rows[i].torque])])}
 const points=b.motors.flatMap((m,i)=>m.response?m.response.samples.map(([t,y])=>['XYZAB'[i],t,y]):[])
 if(points.length)files['Servo response.csv']=csvTable([['Axis','Model time ms','Unit step %'],...points])
 if(b.spindle)files['VFD worksheet.csv']=csvTable([['Offline estimate only','Value'],['Reference type',s.reference],...Object.entries(benchVfdFields).map(([k,[label]])=>[label,s[k]??'']),['Estimated Hz',b.spindle.hz],['Reference estimate',b.spindle.ref],['Ramp up s',b.spindle.up],['Ramp down s',b.spindle.down],...b.spindle.flags.map(x=>['Review',x])])
 return files
}
const benchScope='Offline estimates only. No drive writes. The ideal second-order model omits delay, saturation and mechanical resonance. It does not calculate controller gains.'
function benchView(){
 const fields=defs=>Object.entries(defs).map(([k,[label,min,max,optional]])=>'<label>'+label+'<input id="dvtB_'+k+'" min="'+min+'" max="'+max+'" type="number" step="any" placeholder="'+(optional?'Unrecorded':'')+'"></label>').join('')
 return `<p>${benchScope}</p><div id="dvtBenchStatus" role="status"></div>
 <div class="benchGrid"><div><h3 id="dvtBenchName"></h3>
 <div class="dvtGrid">${fields(benchAxisFields)}</div>
 <div id="dvtResponse"></div><div id="dvtOptions"></div>
 <p>Compare pulse formats using the same mechanics and feed. Axis sizing contains the motor selection, pulses and decoded encoder counts. Torque uses the entered value at speed.</p></div>
 <div><div class="spread"><h3>Spindle &amp; VFD</h3><label class="row"><input type="checkbox" id="dvtEnabled">Include spindle</label></div>
 <p>Example nameplate and linear reference only. Verify motor ratings, cooling, braking and vendor settings independently.</p>
 <div id="dvtVfd"><div class="dvtGrid"><label>Reference<select id="dvtReference"></select></label>${fields(benchVfdFields)}</div>
 <div id="dvtOutput"></div><p>Full signal range maps to zero through maximum Hz. Speed scales linearly with rated frequency. Ramp times assume a linear ramp from rest.</p></div></div></div>
 <div id="dvtReadings"></div><p>Enter independently obtained readings. Changes to motion inputs clear that axis reading. Changes to spindle settings clear the tachometer reading. A reading within tolerance does not certify commissioning.</p>`
}
function benchBind(el,get,index,changed){
 const axis=()=>get().bench.axes[index()],spindle=()=>get().bench.spindle
 const field=k=>el('B_'+k)
 function clearTravel(){axis().actual=null;field('actual').value=''}
 function clearRPM(){spindle().measured=null;field('measured').value=''}
 el('Reference').replaceChildren(...benchRefs.map(x=>new Option(x,x)))
 el('Enabled').onchange=()=>{spindle().enabled=el('Enabled').checked;clearRPM();changed()}
 el('Reference').onchange=()=>{spindle().reference=el('Reference').value;clearRPM();changed()}
 for(const [defs,getter] of [[benchAxisFields,axis],[benchVfdFields,spindle]]){
  for(const [k,def] of Object.entries(defs))field(k).oninput=()=>{
   getter()[k]=def[3]&&field(k).value===''&&!field(k).validity.badInput?null:field(k).valueAsNumber
   if(!def[3])getter===axis?clearTravel():clearRPM()
   changed()
  }
 }
 function sync(){
  for(const [defs,data] of [[benchAxisFields,axis()],[benchVfdFields,spindle()]])for(const k of Object.keys(defs))field(k).value=data[k]??''
  el('Enabled').checked=spindle().enabled;el('Reference').value=spindle().reference
 }
 function draw(run,error){
  const i=index(),row=get().rows[i],servo=row.kind===dvtMotors[2]
  el('BenchName').textContent='XYZAB'[i]+' · '+row.kind
  for(const k of ['natural','damping'])field(k).parentElement.hidden=!servo
  el('Vfd').hidden=!spindle().enabled&&!!run
  const status=el('BenchStatus')
  status.textContent=run?run.issues.join(' • ')||'No calculated limits exceeded. Review unrecorded readings below.':error
  status.className=!run||run.issues.length?'dvtAlert':''
  for(const k of ['Response','Options','Output','Readings'])el(k).textContent=''
  if(!run)return
  const b=run.bench,m=b.motors[i],r=m.response,s=b.spindle
  if(r){
   const pts=r.samples.map(([,y],j)=>(10+2*j)+','+(140-y*.7)).join(' ')
   el('Response').innerHTML=`<div class="benchChart"><strong>Servo step response</strong><svg viewBox="0 0 500 158" role="img" aria-label="Ideal servo response in percent over milliseconds"><path d="M10 10V140H490" stroke="#7793ac" fill="none"/><path d="M10 70H490" stroke="#ffc46a" stroke-dasharray="6 4"/><polyline points="${pts}" stroke="#5eecdf" stroke-width="2" fill="none"/><g fill="white" font-size="12"><text x="12" y="61">100%</text><text x="10" y="154">0 ms</text><text x="488" y="154" text-anchor="end">${dvtNum(r.samples.at(-1)[0])} ms</text></g></svg>Overshoot ${dvtNum(r.overshoot)}% · ±2% settling ≈ ${dvtNum(r.settle)} ms</div>`
  }
  el('Options').innerHTML='<h3>Demand with reserve · '+dvtNum(m.need)+' N m</h3>'+assistTable(benchCompareHeaders,m.comparison)
  if(s)el('Output').innerHTML=assistTable(['Estimated Hz','Reference','Up · s','Down · s'],[[dvtNum(s.hz),s.ref,dvtNum(s.up),dvtNum(s.down)]])
  el('Readings').innerHTML='<h3>Commissioning readings</h3>'+assistTable(benchHeaders,b.records)
 }
 return {sync,draw,clearTravel}
}
