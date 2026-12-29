// Virtual tags only. Each scan evaluates the networks in display order.
const tagRange=(prefix,n)=>Array.from({length:n},(_,i)=>prefix+i)
const plcInputs=tagRange('I',8),plcCoils=tagRange('Q',8)
const plcTargets=[...plcCoils,...['M','T','C','A'].flatMap(k=>tagRange(k,4))]
const plcTags=[...plcInputs,...plcTargets]
const plcKinds={I:'Switch',Q:'Lamp',M:'Memory',T:'On delay',C:'Counter',A:'Alarm'}
function feedDemo(){
 const rung=(out,terms,preset=1,reset='')=>({out,branches:terms.map(a=>a.split(' ')),preset,reset})
 return {rungs:[
  rung('A0',['I3']),
  rung('M0',['I0 I1 !I3 !A0']),
  rung('T0',['M0'],500),
  rung('C0',['T0 I2'],3,'I4'),
  rung('Q0',['T0 !C0']),
  rung('Q1',['C0','I5 !I3'])
 ],widgets:Object.entries({I0:'Start request',I1:'Guard closed',I2:'Sheet detected',I3:'Jam',I4:'Reset count',I5:'Lamp test',Q0:'Feeder',Q1:'Batch lamp',T0:'Start delay',C0:'Sheets',A0:'Feed jam',M0:'Permissive'}).map(([tag,label])=>({tag,label,wide:false}))}
}
function checkPLC(p){
 const {rungs,widgets}=p
 if(!Array.isArray(rungs)||rungs.length>24||!Array.isArray(widgets)||widgets.length>32)throw Error('Use up to 24 networks and 32 HMI tiles')
 const seen=new Set()
 for(const r of rungs){
  if(!r||!plcTargets.includes(r.out)||seen.has(r.out))throw Error('Choose a unique output for each network')
  seen.add(r.out)
  if(!Array.isArray(r.branches)||!r.branches.length||r.branches.length>4||r.branches.some(b=>!Array.isArray(b)||!b.length||b.length>6||b.some(t=>typeof t!=='string'||!plcTags.includes(t.replace(/^!/,'')))))throw Error('Use 1–4 branches with 1–6 contacts each')
  if(!Number.isInteger(r.preset)||r.preset<1||r.preset>60000||r.out[0]==='T'&&r.preset%100)throw Error('Use a whole preset from 1 to 60000. Timers use 100 ms increments.')
  if(r.reset!==''&&(!plcInputs.includes(r.reset)||r.out[0]!=='C'))throw Error('Choose a virtual counter reset input')
 }
 seen.clear()
 for(const w of widgets){
  if(!w||!plcTags.includes(w.tag)||typeof w.label!=='string'||!w.label.trim()||w.label.length>36||typeof w.wide!=='boolean'||seen.has(w.tag))throw Error('Use unique HMI tags and labels of 1–36 characters')
  seen.add(w.tag)
 }
}
function plcWarnings(p){
 const driven=new Set(),all=p.rungs.map(r=>r.out),warnings=new Set()
 for(const r of p.rungs){
  for(const branch of r.branches)for(const term of branch){
   const k=term.replace(/^!/,'')
   if(k[0]==='I'||driven.has(k))continue
   warnings.add(r.out+' reads '+k+(all.includes(k)?' from the previous scan':' with no writer'))
  }
  driven.add(r.out)
 }
 return [...warnings]
}
function newScan(){
 return {tick:0,bits:Object.fromEntries(plcTags.map(k=>[k,false])),values:{},edges:{},power:{},active:{},history:[],trace:[]}
}
function scanPLC(p,s,ack=false){
 checkPLC(p)
 const b=s.bits
 s.tick++
 for(const r of p.rungs){
  const k=r.out
  const paths=r.branches.map(row=>row.map(t=>t.startsWith('!')?!b[t.slice(1)]:b[t]))
  const on=paths.some(row=>row.every(Boolean))
  s.power[k]=paths
  if(k[0]==='T'){
   s.values[k]=on?Math.min(r.preset,(s.values[k]||0)+100):0
   b[k]=s.values[k]>=r.preset
  }else if(k[0]==='C'){
   const inc=on&&!s.edges[k]?1:0
   s.values[k]=b[r.reset]?0:Math.min(r.preset,(s.values[k]||0)+inc)
   s.edges[k]=on;b[k]=s.values[k]>=r.preset
  }else if(k[0]==='A'){
   if(on!==!!s.active[k])s.history.push([s.tick,k,on?'Raised':'Condition cleared'])
   s.active[k]=on
   if(!on&&ack&&b[k])s.history.push([s.tick,k,'Acknowledged'])
   b[k]=on||(b[k]&&!ack)
  }else b[k]=on
 }
 if(plcTargets.some(k=>k[0]==='A'&&b[k]))for(const k of plcCoils)b[k]=false
 s.history=s.history.slice(-100)
 s.trace.push([s.tick,s.tick*100,...plcTags.map(k=>+b[k]),...['T','C'].flatMap(t=>tagRange(t,4).map(k=>s.values[k]||0))])
 if(s.trace.length>500)s.trace.shift()
 return s
}
function plcCSV(s){
 return [['Scan','Time ms',...plcTags,...['T','C'].flatMap(t=>tagRange(t,4).map(k=>k+(t==='T'?' ms':' count')))],...s.trace].map(row=>row.join(',')).join('\r\n')
}
function plcST(p){
 checkPLC(p)
 const decl=[...plcTags,'Ack'].map(k=>'  Sim'+k+' : BOOL := FALSE;'),body=[]
 for(const r of p.rungs){
  const k=r.out,x='Sim'+k
  const expr=r.branches.map(row=>'('+row.map(t=>t[0]==='!'?'NOT Sim'+t.slice(1):'Sim'+t).join(' AND ')+')').join(' OR ')
  body.push('  InState := '+expr+';')
  if('TC'.includes(k[0])){
   decl.push('  Value'+k+' : DINT := 0;')
   const v='Value'+k
   if(k[0]==='T')body.push('  IF InState THEN '+v+' := MIN('+v+' + 100, '+r.preset+'); ELSE '+v+' := 0; END_IF;')
   else{
    decl.push('  Prev'+k+' : BOOL := FALSE;')
    body.push('  IF '+(r.reset?'Sim'+r.reset:'FALSE')+' THEN '+v+' := 0; ELSIF InState AND NOT Prev'+k+' THEN '+v+' := MIN('+v+' + 1, '+r.preset+'); END_IF;','  Prev'+k+' := InState;')
   }
   body.push('  '+x+' := '+v+' >= '+r.preset+';')
  }else body.push('  '+x+' := InState'+(k[0]==='A'?' OR ('+x+' AND NOT SimAck)':'')+';')
 }
 return ['(* Virtual training model. One call = 100 ms. No mapped I/O. *)','PROGRAM OmegaVirtualPLC','VAR',...decl,'  InState : BOOL;','END_VAR',...body,'IF SimA0 OR SimA1 OR SimA2 OR SimA3 THEN',...plcCoils.map(k=>'  Sim'+k+' := FALSE;'),'END_IF;','SimAck := FALSE;','END_PROGRAM',''].join('\n')
}

let plcRun,plcBlock=false,plcEdit,plcDrag
function plcView(){
 return '<div class="panel plcTop"><div class="spread"><h2>Virtual PLC</h2><div class="row"><button onclick="tab=59;editor()">PLC studio</button><button id="machinePLC">Load CNC example</button><button id="demoPLC">Load feeder example</button><button id="exportST">Training ST</button><button id="tracePLC">Scan CSV</button></div></div><p>Offline training · 100 ms per scan · independent of Sequence, CAM and physical inputs. Saving, editing or leaving this view resets simulation state. Save the project to keep networks and tiles.</p></div>'+
 '<div class="plcGrid"><div class="panel"><div class="spread"><h2>Logic networks</h2><div class="row"><button id="ladderPLC">Ladder</button><button id="blockPLC">Function blocks</button><button class="primary" id="addPLC">Add network</button></div></div><p>Drag networks to change scan order. Parallel branches use OR. Contacts in series use AND.</p><div id="plcLogic"></div></div>'+
 '<div><div class="panel"><div class="spread"><h2>HMI simulator</h2><span class="badge" id="scanClock"></span></div><div class="row"><button id="playPLC" class="primary">Run</button><button id="stepPLC">Step</button><button id="resetPLC">Reset</button><button id="tilePLC">Design HMI</button></div><p>Toggle switches, then Step or Run. Drag tiles to rearrange.</p><div id="plcScreen"></div></div><div class="panel"><div class="spread"><h2>Alarm history</h2><button id="ackPLC">Acknowledge</button></div><div id="plcAlarm"></div><button id="alarmCSV">Alarm CSV</button></div></div></div>'
}
function plcName(tag){return job.widgets.find(w=>w.tag===tag)?.label||plcKinds[tag[0]]}
function plcAction(text,code){return '<button onclick="'+code+'">'+text+'</button>'}
function plcSelect(id,list,value,labels=false){
 return '<select id="'+id+'">'+list.map(k=>'<option value="'+k+'" '+(k===value?'selected':'')+'>'+k+(labels&&k?' · '+esc(plcName(k)):'')+'</option>').join('')+'</select>'
}
function plcMove(key,i,j){
 if(i===j||j<0||j>=job[key].length)return
 const a=job[key].slice()
 a.splice(j,0,...a.splice(i,1));plcSave({[key]:a})
}
function plcDrop(el,key,i){
 el.draggable=true
 el.ondragstart=e=>{plcDrag={key,i};e.dataTransfer.setData('text/plain',key+i)}
 el.ondragend=()=>plcDrag=null
 el.ondragover=e=>{if(plcDrag?.key===key)e.preventDefault()}
 el.ondrop=e=>{
  e.preventDefault()
  if(plcDrag?.key===key)plcMove(key,plcDrag.i,i)
  plcDrag=null
 }
}
function plcPause(){
 clearInterval(ticker);ticker=null
 $('#playPLC').textContent='Run'
}
function plcMessage(msg){
 const box=$('#plcFeedback')
 if(modal.open&&box)box.textContent=msg
 else toast(msg)
}
function plcSave(change){
 try{
  const next=validate({...job,...change})
  plcPause();job=next;markDirty();modal.close();startPLC()
 }catch(e){plcMessage(e.message)}
}
function plcLogic(){
 const target=$('#plcLogic')
 target.innerHTML=plcWarnings(job).map(msg=>'<p class="note">'+msg+'</p>').join('')
 if(!job.rungs.length)target.innerHTML='<p>Add a network or load the sheet feeder example to start.</p>'
 for(const [i,r] of job.rungs.entries()){
  const k=r.out,card=document.createElement('div')
  card.className='plcNet';plcDrop(card,'rungs',i)
  const paths=r.branches.map((b,j)=>{
   const terms=b.map((t,l)=>{
    const neg=t[0]==='!',tag=neg?t.slice(1):t
    return '<span class="plcContact" data-test="'+k+','+j+','+l+'" title="'+esc(plcName(tag))+'">'+(plcBlock?(neg?'NOT ':''):(neg?'─|/|─ ':'─| |─ '))+tag+'</span>'
   }).join(plcBlock?'':'<i></i>')
   return '<div class="plcPath">'+terms+(plcBlock&&b.length>1?'<i></i><b>AND</b>':'')+'</div>'
  }).join('')
  const fn=({T:'TON '+r.preset+' ms',C:'CTU '+r.preset+(r.reset?' · R '+r.reset:''),A:'Alarm',M:'Memory',Q:'Coil'})[k[0]]
  card.innerHTML='<div class="spread"><b>'+String(i+1).padStart(2,'0')+' &nbsp; '+esc(plcName(k))+'</b><div class="row">'+
   (i?plcAction('↑',"plcMove('rungs',"+i+','+(i-1)+')'):'')+(i+1<job.rungs.length?plcAction('↓',"plcMove('rungs',"+i+','+(i+1)+')'):'')+
   plcAction('Edit','plcNetwork('+i+')')+'</div></div><div class="plcRail '+(plcBlock?'blocks':'')+'"><div class="plcBranches">'+paths+'</div>'+
   (plcBlock&&r.branches.length>1?'<i></i><b>OR</b>':'')+'<i></i><span class="plcCoil" data-coil="'+k+'">'+fn+'<br>'+(plcBlock?k:'( '+k+' )')+' <small id="val'+k+'"></small></span></div>'
  target.append(card)
 }
 $('#ladderPLC').classList.toggle('active',!plcBlock);$('#blockPLC').classList.toggle('active',plcBlock)
}
function plcPaint(){
 const s=plcRun
 $('#scanClock').textContent='Scan '+s.tick+' · '+fmt(s.tick/10)+' s'
 document.querySelectorAll('[data-test]').forEach(el=>{
  const [k,j,l]=el.dataset.test.split(',')
  el.classList.toggle('lit',!!s.power[k]?.[j][l])
 })
 document.querySelectorAll('[data-coil]').forEach(el=>{
  const k=el.dataset.coil
  el.classList.toggle('lit',s.bits[k])
  $('#val'+k).textContent=s.values[k]??''
 })
 for(const w of job.widgets){
  const el=$('#tile'+w.tag),k=w.tag
  el.classList.toggle('lit',s.bits[k]);el.classList.toggle('fault',k[0]==='A'&&s.bits[k])
  el.querySelector('b').textContent='TC'.includes(k[0])?(s.values[k]||0)+(k[0]==='T'?' ms':''):s.bits[k]?'ON':'OFF'
  if(k[0]==='I')el.setAttribute('aria-pressed',String(s.bits[k]))
 }
 const alarms=job.rungs.filter(r=>r.out[0]==='A'&&s.bits[r.out])
 $('#plcAlarm').innerHTML=(alarms.length?'<p class="bad">Outputs inhibited · '+alarms.map(({out:k})=>esc(plcName(k))+(s.active[k]?' active':' awaiting acknowledgement')).join(', ')+'</p>':'<p>No latched alarms</p>')+
 '<small>Clear the cause before acknowledging. Acknowledgement advances one scan. Outputs may resume.</small><pre>'+s.history.slice(-8).reverse().map(([t,k,m])=>fmt(t/10)+' s · '+k+' · '+m).join('\n')+'</pre>'
}
function startPLC(){
 plcPause();plcRun=newScan()
 plcLogic()
 const screen=$('#plcScreen');screen.replaceChildren()
 for(const [i,w] of job.widgets.entries()){
  const k=w.tag,el=document.createElement(k[0]==='I'?'button':'div')
  el.className='plcTile'+(w.wide?' wide':'');el.id='tile'+k
  el.innerHTML='<small>'+k+' · '+plcKinds[k[0]]+'</small><span>'+esc(w.label)+'</span><b></b>'
  if(k[0]==='I')el.onclick=()=>{plcRun.bits[k]=!plcRun.bits[k];plcPaint()}
  plcDrop(el,'widgets',i);screen.append(el)
 }
 if(!job.widgets.length)screen.textContent='Design HMI to add switches and displays.'
 $('#machinePLC').onclick=()=>safe(()=>{
  const sample=machinePLC(job)
  if((job.rungs.length||job.widgets.length)&&!confirm('Replace virtual PLC networks and HMI tiles with the CNC training example?'))return
  plcSave(sample)
 })
 const step=ack=>{scanPLC(job,plcRun,ack);plcPaint()}
 $('#playPLC').onclick=()=>{
  if(ticker){plcPause();return}
  $('#playPLC').textContent='Pause'
  ticker=setInterval(()=>step(false),100)
 }
 $('#stepPLC').onclick=()=>{plcPause();step(false)}
 $('#ackPLC').onclick=()=>{plcPause();step(true)}
 $('#alarmCSV').onclick=()=>download('OmegaAlarms.csv',['Scan,Alarm,Event',...plcRun.history.map(row=>row.join(','))].join('\r\n'),'text/csv')
 $('#resetPLC').onclick=startPLC
 $('#demoPLC').onclick=()=>{if(!(job.rungs.length||job.widgets.length)||confirm('Replace the current PLC networks and HMI tiles?'))plcSave(feedDemo())}
 $('#blockPLC').onclick=()=>{plcBlock=true;plcLogic();plcPaint()}
 $('#ladderPLC').onclick=()=>{plcBlock=false;plcLogic();plcPaint()}
 $('#addPLC').onclick=()=>plcNetwork(job.rungs.length)
 $('#tilePLC').onclick=plcTiles
 $('#exportST').onclick=()=>download('OmegaVirtualPLC.st',plcST(job))
 $('#tracePLC').onclick=()=>download('OmegaScans.csv',plcCSV(plcRun),'text/csv')
 plcPaint()
}
function plcNetwork(index){
 plcPause()
 const free=plcTargets.filter(k=>!job.rungs.some((r,i)=>i!==index&&r.out===k))
 if(!free.length){toast('All 24 networks are assigned');return}
 plcEdit=structuredClone(job.rungs[index]||{out:free[0],preset:free[0][0]==='T'?500:1,branches:[['I0']],reset:''})
 const r=plcEdit
 show('Network '+(index+1),'<label>Output tag'+plcSelect('plcOut',free,r.out,true)+'</label><div id="plcParams"></div><p>Add contacts in series or a parallel branch. Drag contacts between rows, or click a contact to invert it.</p><div id="plcRows"></div><p class="bad" id="plcFeedback" role="alert"></p><div class="row"><button id="parallelPLC">Parallel branch</button><button id="removePLC">Delete network</button><button class="primary" id="keepPLC">Apply network</button></div>')
 function params(){
  const timer=r.out[0]==='T',counter=r.out[0]==='C'
  $('#plcParams').innerHTML=timer||counter?'<div class="fields"><label>'+(timer?'Delay ms':'Count target')+'<input type="number" id="presetPLC" value="'+r.preset+'"></label>'+(counter?'<label>Reset input'+plcSelect('plcReset',['',...plcInputs],r.reset,true)+'</label>':'')+'</div>':''
 }
 $('#plcOut').onchange=e=>{r.out=e.target.value;r.reset='';r.preset=r.out[0]==='T'?500:1;params()}
 params()
 let drag
 function rows(){
  const el=$('#plcRows');el.replaceChildren()
  r.branches.forEach((branch,j)=>{
   const line=document.createElement('div');line.className='block'
   line.innerHTML='<small>'+(j?'OR · ':'')+'Branch '+(j+1)+'</small><div class="row"></div><div class="row">'+plcSelect('source'+j,plcTags,'I0',true)+'<button>Add contact</button></div>'
   line.querySelector('button').onclick=()=>{if(branch.length<6){branch.push($('#source'+j).value);rows()}else plcMessage('Maximum six contacts per branch')}
   line.ondragover=e=>{if(drag)e.preventDefault()}
   line.ondrop=e=>{
    e.preventDefault();if(!drag)return
    const [from,n]=drag;drag=null
    if(from!==j&&branch.length>=6)return
    const [t]=r.branches[from].splice(n,1)
    branch.splice(Number(e.target.dataset.pos??branch.length),0,t)
    r.branches=r.branches.filter(b=>b.length);rows()
   }
   branch.forEach((t,n)=>{
    const btn=document.createElement('button')
    btn.textContent=t[0]==='!'?'NOT '+t.slice(1):t;btn.draggable=true;btn.dataset.pos=n
    btn.ondragstart=e=>{drag=[j,n];e.dataTransfer.setData('text/plain',t)}
    btn.ondragend=()=>drag=null
    btn.onclick=()=>{branch[n]=t[0]==='!'?t.slice(1):'!'+t;rows()}
    const del=document.createElement('button');del.textContent='×';del.title='Remove contact'
    del.onclick=()=>{branch.splice(n,1);if(!branch.length&&r.branches.length>1)r.branches.splice(j,1);rows()}
    line.querySelector('.row').append(btn,del)
   })
   el.append(line)
  })
 }
 $('#parallelPLC').onclick=()=>{if(r.branches.length<4){r.branches.push(['I0']);rows()}else plcMessage('Maximum four branches')}
 $('#removePLC').hidden=!job.rungs[index]
 $('#removePLC').onclick=()=>plcSave({rungs:job.rungs.filter((_,i)=>i!==index)})
 $('#keepPLC').onclick=()=>{
  r.preset=$('#presetPLC')?.valueAsNumber??1;r.reset=$('#plcReset')?.value||''
  const rungs=job.rungs.slice();rungs[index]=r;plcSave({rungs})
 }
 rows()
}
function plcTiles(){
 plcPause()
 const list=structuredClone(job.widgets)
 show('Design HMI','<p>Input tiles are switches. Other tags display simulated values. Drag tiles on the panel to rearrange them.</p><div class="row">'+plcSelect('tileTag',plcTags,'I0')+'<button id="addTile">Add tile</button></div><div id="tileList"></div><p class="bad" id="plcFeedback" role="alert"></p><button class="primary" id="saveTiles">Apply HMI</button>')
 function draw(){
  $('#tileList').replaceChildren()
  list.forEach((w,i)=>{
   const el=document.createElement('div');el.className='row'
   el.innerHTML='<b>'+w.tag+'</b><input style="width:45%" aria-label="Label '+w.tag+'" maxlength="36" value="'+esc(w.label)+'"><label class="row"><input type="checkbox" style="width:auto" '+(w.wide?'checked':'')+'>Wide</label><button>Remove</button>'
   el.querySelector('input').oninput=e=>w.label=e.target.value
   el.querySelector('input[type=checkbox]').onchange=e=>w.wide=e.target.checked
   el.querySelector('button').onclick=()=>{list.splice(i,1);draw()}
   $('#tileList').append(el)
  })
 }
 $('#addTile').onclick=()=>{
  const tag=$('#tileTag').value
  if(list.some(v=>v.tag===tag)){plcMessage('That tag already has a tile');return}
  list.push({tag,label:plcKinds[tag[0]]+' '+tag,wide:false});draw()
 }
 $('#saveTiles').onclick=()=>plcSave({widgets:list})
 draw()
}
