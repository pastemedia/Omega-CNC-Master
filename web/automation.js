// Closed-loop training model. The existing virtual PLC runs one 100 ms scan per sample.
const autoPresets=[
 ['Print registration','Sheet','Impression',6,4,3],
 ['Carton folding','Carton','Fold',8,6,5],
 ['Label application','Label','Press',4,3,2],
 ['Sheet stacking','Sheet','Push',5,5,4]
]
const autoCases=['Normal batch','Guard opened','Pressure lost','Jam input','Cylinder stalled out','Cylinder stalled back','Conveyor stalled','Extended sensor lost','Conflicting end sensors']
const autoExpected=['Complete','A0','A0','A1','A2','A2','A3','A2','A2']
const autoFields=[
 ['batch','Batch quantity',1,10],['feed','Feed to register',2,20],['exit','Register to exit',2,20],
 ['stroke','Cylinder stroke',1,10],['dwell','Extended dwell',1,20],['limit','Stroke timeout',2,30],['belt','Transport timeout',3,50]
]
function autoDefault(index=0){
 const [,,,feed,exit,dwell]=autoPresets[index]
 return {index,feed,exit,dwell,batch:3,stroke:3,limit:8,belt:feed+exit+4,project:false}
}
function autoClean(raw){
 if(!Number.isInteger(raw?.index)||!autoPresets[raw.index]||typeof raw.project!=='boolean')throw Error('Choose a station preset and logic source.')
 const v={index:raw.index,project:raw.project}
 for(const [k,label,min,max] of autoFields){
  const n=raw[k]
  if(!Number.isInteger(n)||n<min||n>max)throw Error(label+' requires '+min+'–'+max+' whole '+(k==='batch'?'pieces':'scans')+'.')
  v[k]=n
 }
 return v
}
const autoLabels={I0:'Run',I1:'Guard closed',I2:'Registered',I3:'Home',I4:'Extended',I5:'Exit detected',I6:'Path clear',I7:'Air available',
 Q0:'Conveyor',Q1:'Extend valve',Q2:'Batch complete',T0:'Dwell',T1:'Extension timeout',T2:'Return timeout',T3:'Transport timeout',M0:'Work finished',C0:'Pieces out',
 A0:'Guard or pressure',A1:'Jam',A2:'Stroke fault',A3:'Transport fault'}
function autoLogic(v){
 const rungs=[]
 function add(out,paths,preset=1){
  rungs.push({out,branches:paths.map(s=>s.split(' ')),preset,reset:''})
 }
 add('A0',['!I1','!I7'])
 add('A1',['!I6'])
 add('C0',['I5'],v.batch)
 add('T0',['I2 I4'],100*v.dwell)
 add('M0',['I2 T0','I2 M0'])
 add('T1',['I2 !M0 !I4'],100*v.limit)
 add('T2',['M0 !I3'],100*v.limit)
 add('T3',['Q0 !I2 !I5'],100*v.belt)
 add('A2',['T1','T2','I3 I4'])
 add('A3',['T3'])
 add('Q0',['I0 !C0 I3 !I2','I0 !C0 I3 M0'])
 add('Q1',['I0 !C0 I2 !M0'])
 add('Q2',['C0'])
 const widgets=Object.entries(autoLabels).map(([tag,label])=>({tag,label,wide:false}))
 const logic={rungs,widgets}
 checkPLC(logic)
 return logic
}
function autoProgram(p,v){
 if(!v.project)return autoLogic(v)
 const logic={rungs:p.rungs,widgets:p.widgets}
 checkPLC(logic)
 return logic
}
function autoRun(logic,v,fault=0,debug=false){
 const s=newScan(),frames=[]
 const end=v.feed+v.exit
 let pos=0,rod=0,out=0,held=0,started=false,injected=false,alarm='',failure='',settle=0
 const driven=new Set(logic.rungs.map(r=>r.out))
 if(!['Q0','Q1','Q2','C0'].every(k=>driven.has(k)))failure='Assign Q0, Q1, Q2 and C0 in the project ladder.'
 for(let tick=0;tick<1200;tick++){
  const at=pos===v.feed,home=rod===0,extended=rod===v.stroke,leaving=pos===end
  if(!alarm&&!injected&&fault){
   if(fault<=2&&rod>0||fault===3&&pos===1||fault===4&&at||fault===5&&extended||fault===6&&pos===1||fault===7&&extended||fault===8&&at)injected=true
  }
  if(extended&&at)held++
  // Release transient inputs after the alarm to check the alarm latch without an acknowledgement.
  const b=s.bits,trip=injected&&!alarm
  Object.assign(b,{I0:true,I1:!(trip&&fault===1),I2:at,I3:home,I4:trip&&fault===8||extended&&!(trip&&fault===7),I5:leaving,I6:!(trip&&fault===3),I7:!(trip&&fault===2)})
  scanPLC(logic,s)
  const alarms=['A0','A1','A2','A3'].filter(k=>b[k])
  const unsafe=!b.I1||!b.I6||!b.I7
  if(!failure){
   if(alarm&&!b[alarm])failure='Alarm cleared without acknowledgement.'
   else if(unsafe&&!alarms.length)failure='Missing interlock alarm.'
   else if(b.I3&&b.I4&&!b.A2)failure='Conflicting cylinder sensors went undetected.'
   else if(unsafe&&(b.Q0||b.Q1))failure='Motion requested with a missing interlock.'
   else if(b.Q0&&(!home||b.Q1))failure='Conveyor and cylinder requests conflict.'
   else if(b.Q1&&!at)failure='Extension requested away from registration.'
   else if(started&&at&&!b.Q1&&held<v.dwell&&!alarms.length)failure='Cylinder released before dwell.'
   else if(at&&b.Q0&&held<v.dwell)failure='Workpiece transferred before dwell.'
   else if((s.values.C0||0)!==out)failure='Exit count differs from physical transfer count.'
   else if(b.Q2&&(out!==v.batch||b.Q0||b.Q1))failure='Invalid batch completion request.'
   else if(alarms.length>1)failure='Multiple alarms · '+alarms.join(', ')
   else if(plcCoils.slice(3).some(k=>b[k]))failure='Unexpected output outside the station model.'
  }
  if(alarms.length&&!alarm)alarm=alarms[0]
  const phase=alarm?'Alarm':b.Q2?'Complete':leaving?'Exit':!at?'Transfer':b.Q1?(extended?'Dwell':'Extend'):home?'Release':'Return'
  frames.push({scan:s.tick,ms:s.tick*100,pos,rod,out,phase,alarm,bits:{...b},values:{...s.values}})
  if(debug)frames.at(-1).power={...s.power}
  if(failure)break
  if(alarm||b.Q2){
   if(++settle===3)break
   if(alarm)continue
  }else if(settle){failure='Completion did not remain latched.';break}
  if(b.Q1)started=true
  if(b.Q1&&!(injected&&fault===4))rod=Math.min(v.stroke,rod+1)
  if(!b.Q1&&!(injected&&fault===5))rod=Math.max(0,rod-1)
  if(b.Q0&&!(injected&&fault===6)){
   if(leaving){pos=0;held=0;started=false}
   pos++
   if(pos===end)out++
  }
 }
 const last=frames.at(-1),result=failure||alarm||(last.bits.Q2?'Complete':'Scan limit')
 const pass=!failure&&result===autoExpected[fault]&&(!fault||injected)&&settle===3
 return {scenario:autoCases[fault],pass,result,frames,history:s.history}
}
function autoSuite(p,raw){
 const v=autoClean(raw),logic=autoProgram(p,v)
 return autoCases.map((scenario,i)=>{
  const {pass,result,frames}=autoRun(logic,v,i)
  return {scenario,pass,result,expected:autoExpected[i],scans:frames.length}
 })
}
function autoFiles(p,v,fault){
 const logic=autoProgram(p,v),run=autoRun(logic,v,fault),suite=autoSuite(p,v)
 return {'Station.json':JSON.stringify({format:'Omega virtual station',version:1,settings:v,...logic},null,2),
  'Alarm history.csv':csvTable([['Scan','Alarm','Event'],...run.history]),'Virtual.st':plcST(logic),'Tag map.csv':csvTable([['Tag','Station role'],...Object.entries(autoLabels)]),
  'Fault tests.csv':csvTable([['Scenario','Expected','Observed','Scans','Pass'],...suite.map(t=>[t.scenario,t.expected,t.result,t.scans,t.pass])]),
  'Scan trace.csv':csvTable([['Scan','Time ms','Phase','Belt position','Rod position','Exited',...plcTags,'Count','Dwell ms'],...run.frames.map(f=>[f.scan,f.ms,f.phase,f.pos,f.rod,f.out,...plcTags.map(k=>+f.bits[k]),f.values.C0||0,f.values.T0||0])]),
  'Read me.txt':[autoPresets[v.index][0],run.scenario,run.result,'Virtual simulation only. No device addresses or physical safety functions. Never deploy the ST study to machinery.',
   'One scan is 100 ms. Each row shows sampled positions and resulting logic before the next movement. Distances are normalized to scan increments. Each test starts from reset.'].join('\n')}
}
function autoDiagram(v,f){
 const [,product,action]=autoPresets[v.index]
 const x=75+510*f.pos/(v.feed+v.exit),station=75+510*v.feed/(v.feed+v.exit),rod=78+52*f.rod/v.stroke
 const led=k=>f.bits[k]?'#28dfb5':'#72859b'
 const item=['#99d6ff','#e9ac63','#e7cafb','#c6daef'][v.index]
 return `<svg viewBox="0 0 660 234" role="img" aria-label="${product} position ${f.pos}, stroke ${f.rod}, ${f.phase}">
 <rect width="660" height="234" rx="12" fill="#142b42"/>
 <g fill="#d2e3f1" font-size="13"><text x="22" y="28">${product} · ${f.phase}</text><text x="638" y="28" text-anchor="end">Exited ${f.out} / ${v.batch}</text>
 <text x="75" y="216" text-anchor="middle">Infeed</text><text x="${station}" y="216" text-anchor="middle">I2 · Register</text><text x="585" y="216" text-anchor="middle">I5 · Exit</text></g>
 <rect x="35" y="151" width="590" height="35" rx="17" fill="#081c2c" stroke="${led('Q0')}" stroke-width="3"/>
 ${Array.from({length:16},(_,i)=>'<circle cx="'+(59+i*36)+'" cy="168" r="10" fill="#3a556c"/><path d="M-7 0H7" stroke="#89a6bc" stroke-width="2" transform="translate('+(59+i*36)+' 168) rotate('+f.pos*35+')"/>').join('')}
 <rect x="${x-38}" y="141" width="76" height="9" rx="2" fill="${item}"/>
 <g transform="translate(${station} 0)"><rect x="-7" y="67" width="14" height="${rod-67}" fill="#b8ccdf"/>
 <rect x="-32" y="${rod}" width="64" height="10" rx="2" fill="${led('Q1')}"/>
 <rect x="-39" y="27" width="78" height="49" rx="5" fill="#385b74" stroke="#a7c1d3"/>
 <text y="56" text-anchor="middle" fill="white" font-size="13">${action}</text>
 <circle cx="51" cy="37" r="5" fill="${led('I3')}"/><circle cx="51" cy="65" r="5" fill="${led('I4')}"/></g>
 <circle cx="${station}" cy="194" r="5" fill="${led('I2')}"/><circle cx="585" cy="194" r="5" fill="${led('I5')}"/>
 </svg>`
}
function autoView(){
 return `<section class="panel" id="auHome"><div class="spread"><h2>Automation studio</h2><div class="row"><button id="auEdit">Edit project ladder</button><button id="auZip">Export station ZIP</button></div></div>
 <p>Virtual station · One scan is 100 ms. Inputs reflect the mechanism at the start of the scan. Outputs affect the following position. No machine connection.</p>
 <div class="auGrid"><div><h3>Station program</h3>
 <label>Preset<select id="auPreset">${autoPresets.map(([name],i)=>'<option value="'+i+'">'+name+'</option>').join('')}</select></label>
 <label>Logic source<select id="auSource"><option value="generated">Generate from settings</option><option value="project">Test project ladder</option></select></label>
 <p id="auHelp"></p><div class="auFields">${autoFields.map(([k,label,min,max])=>'<label>'+label+'<input id="au'+k+'" type="number" min="'+min+'" max="'+max+'" step="1"></label>').join('')}</div>
 <p>Times in scans. All tests start from reset. Stroke time applies in each direction.</p>
 <div class="row"><button id="auApply" class="primary">Apply station</button><button id="auCopy">Copy to PLC &amp; HMI</button></div></div>
 <div><div class="spread"><h3>Virtual test bench</h3><select aria-label="Station scenario" id="auCase">${autoCases.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')}</select></div>
 <div id="auDiagram"></div><div class="row"><button id="auPlay">Play</button><button aria-label="Previous scan" id="auPrev">−</button><input type="range" id="auSeek" aria-label="Station scan" min="0" value="0"><button aria-label="Next scan" id="auNext">+</button><b id="auTime"></b></div>
 <div id="auStatus" role="status"></div><div id="auBits"></div></div></div>
 <div id="auReports"><h3>Scenario results</h3><div id="auTests"></div>
 <details><summary>Logic networks and station tag assignments</summary><div class="lkGrid"><div id="auRungs"></div><div id="auTags"></div></div></details></div>
 <p>Apply saves the station settings to this project. Copy also replaces the project ladder and HMI. Save the project before leaving. The test bench uses fixed tag roles and models one workpiece at a time.</p></section>`
}
function startAutomation(){
 const p=job,el=k=>$('#au'+k)
 let v,logic,run,index=0,tests
 function stop(){
  clearInterval(ticker);ticker=null;el('Play').textContent='Play'
 }
 function paint(i){
  index=Math.max(0,Math.min(i,run.frames.length-1))
  const f=run.frames[index]
  el('Diagram').innerHTML=autoDiagram(v,f)
  el('Time').textContent='Scan '+f.scan+' / '+run.frames.length+' · '+fmt(f.ms/1000)+' s'
  el('Seek').value=index
  el('Prev').disabled=!index
  el('Next').disabled=index===run.frames.length-1
  el('Bits').innerHTML=['I0','I1','I2','I3','I4','I5','I6','I7','Q0','Q1','Q2','C0','T0','T1','T2','T3'].map(tag=>'<span class="'+(f.bits[tag]?'lit':'')+'">'+tag+' · '+autoLabels[tag]+('TC'.includes(tag[0])?' '+(f.values[tag]||0)+(tag[0]==='T'?' ms':''):'')+'</span>').join('')
  for(const row of el('Rungs').querySelectorAll('tbody tr'))row.classList.toggle('auOn',!!f.bits[row.cells[0].textContent])
  if(f.alarm)el('Bits').innerHTML+='<span class="trip">'+f.alarm+' · '+autoLabels[f.alarm]+'</span>'
 }
 function preview(){
  stop()
  const n=+el('Case').value
  run=autoRun(logic,v,n)
  el('Seek').max=run.frames.length-1
  const status=el('Status'),pass=tests.filter(t=>t.pass).length
  status.className=pass===tests.length?'dpMatch':'dpHold'
  status.textContent=pass+' / '+tests.length+' tests passed · '+(run.pass?'Test outcome':'Review required')+' · '+run.result+(autoLabels[run.result]?' · '+autoLabels[run.result]:'')
  if(!run.pass)status.textContent+=' · Check '+(['C0 count, dwell and coil sequence','guard contact I1 and A0','air contact I7 and A0','path input I6 and A1','extension timeout T1','return timeout T2','transport timeout T3','I4 feedback and extension timeout','I3 and I4 conflict detection'][n])+'.'
  paint(n||!run.pass?run.frames.length-1:Math.min(run.frames.length-1,v.feed+v.stroke))
 }
 function render(){
  stop()
  run=null
  const project=el('Source').value==='project'
  el('Help').textContent=project?'The ladder supplies its own timer and counter presets. Batch and dwell here are expectations.':'The generated ladder contains 13 networks. Changing the preset resets the timing values.'
  for(const k of ['limit','belt'])el(k).disabled=project
  el('Copy').hidden=project
  try{
   v=autoClean({index:+el('Preset').value,project,...Object.fromEntries(autoFields.map(([k])=>[k,el(k).valueAsNumber]))})
   logic=autoProgram(p,v)
   tests=autoSuite(p,v)
   el('Tests').innerHTML=assistTable(['Test','Expected','Observed','Scans','Check'],tests.map(t=>[t.scenario,t.expected,t.result,t.scans,t.pass?'Pass':'Review']))
   el('Rungs').innerHTML=assistTable(['Network','Contacts','Preset'],logic.rungs.map(r=>[r.out,r.branches.map(b=>b.join(' AND ')).join(' OR '),'TC'.includes(r.out[0])?r.preset:'—']))
   for(const [i,row] of [...el('Tests').querySelectorAll('tbody tr')].entries()){
    const button=document.createElement('button')
    button.textContent=tests[i].scenario
    button.onclick=()=>{el('Case').value=i;preview();el('Diagram').scrollIntoView({block:'center'})}
    row.cells[0].replaceChildren(button)
    if(!tests[i].pass)row.className='auFail'
   }
   el('Tags').innerHTML=assistTable(['Tag','Station role'],Object.entries(autoLabels))
   for(const k of ['Zip','Copy','Apply','Play','Seek','Case','Edit'])el(k).disabled=false
   el('Reports').hidden=false
   preview()
  }catch(e){
   for(const k of ['Zip','Copy','Apply','Play','Seek','Case','Prev','Next','Edit'])el(k).disabled=true
   el('Diagram').innerHTML=el('Bits').innerHTML=el('Time').textContent=''
   el('Reports').hidden=true;el('Status').className='dpHold';el('Status').textContent=e.message
  }
 }
 function load(raw){
  el('Source').value=raw.project?'project':'generated'
  el('Preset').value=raw.index
  for(const [k] of autoFields)el(k).value=raw[k]
  render()
 }
 el('Preset').onchange=()=>load({...autoDefault(+el('Preset').value),project:el('Source').value==='project'})
 el('Source').onchange=render
 for(const [k] of autoFields)el(k).oninput=render
 el('Case').onchange=preview
 el('Prev').onclick=()=>{stop();paint(index-1)}
 el('Next').onclick=()=>{stop();paint(index+1)}
 el('Seek').oninput=()=>{stop();paint(+el('Seek').value)}
 el('Play').onclick=()=>{
  if(ticker)return stop()
  if(index===run.frames.length-1)paint(0)
  el('Play').textContent='Pause'
  ticker=setInterval(()=>{paint(index+1);if(index===run.frames.length-1)stop()},100)
 }
 function apply(copy){
  stop()
  if(copy&&(job.rungs.length||job.widgets.length)&&!confirm('Replace the current virtual PLC networks and HMI tiles with the generated station?'))return
  job=validate({...job,...(copy?logic:{}),automation:{...v,project:copy||v.project}})
  markDirty();editor();toast('Station applied. Save the project.')
 }
 el('Apply').onclick=()=>safe(()=>apply(false))
 el('Copy').onclick=()=>safe(()=>apply(true))
 el('Edit').onclick=()=>{stop();tab=12;editor()}
 el('Zip').onclick=()=>safe(()=>download('Station-review.zip',engineeringZip(autoFiles(job,v,+el('Case').value)),'application/zip'))
 load(p.automation||autoDefault(({PKG:1,LBL:2,PAP:3})[byID(p.id).g]||0))
}
