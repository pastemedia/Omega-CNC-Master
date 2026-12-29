// All channels are logical RAM bits. A branch samples its selector on entry to Active.
const vlKinds=['Output','Motor','Timer','Branch']
const vlDefault=()=>({kind:'Output',gate:0,count:1,selector:0,alt:0})
function vlClean(s,i){
 if(s.logic===undefined)return {}
 const l=s.logic,valid=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
 if(!l||!vlKinds.includes(l.kind)||!valid(l.gate,-8,8)||!valid(l.count,1,20)||!valid(l.selector,0,7)||!valid(l.alt,0,7))throw Error('Stage '+(i+1)+' · Check block type, channels and repeat count (1–20).')
 const {kind,gate,count,selector,alt}=l
 if(gate&&Math.abs(gate)===s.input+1)throw Error('Stage '+(i+1)+' · Choose an interlock separate from the trigger.')
 if(kind==='Branch'&&(selector===s.input||Math.abs(gate)===selector+1||alt===s.out))throw Error('Stage '+(i+1)+' · Use separate trigger, selector and interlock inputs and two distinct outputs.')
 return {logic:{kind,gate,count,selector,alt}}
}
function vlGate(l){return l?.gate?1<<(Math.abs(l.gate)-1):0}
function vlPresent(s,inputs){
 const gate=vlGate(s.logic)
 return !!(inputs&1<<s.input)&&(!gate||!!(inputs&gate)===(s.logic.gate>0))
}
function vlOutput(s,inputs){
 const l=s.logic
 if(l?.kind==='Timer')return 0
 return 1<<(l?.kind==='Branch'&&!(inputs&1<<l.selector)?l.alt:s.out)
}
function vlLabel(s){
 const l=s.logic||vlDefault()
 return [l.kind,l.gate?'I'+(Math.abs(l.gate)-1)+(l.gate>0?' high':' low'):'None',l.count,l.kind==='Branch'?'I'+l.selector+' low → Q'+l.alt:'']
}
function vlMask(n,tag){return Array.from({length:8},(_,i)=>n&1<<i?tag+i:'').filter(Boolean).join(' + ')||'Off'}
function vlScenarios(s){
 const tests=[1,2,3,4,5,6]
 if(s.logic?.gate)tests.push(7,8)
 if(s.logic?.kind==='Branch')tests.push(9)
 return tests
}
function vlEditor(root,initial,accept){
 const v=structuredClone(initial)
 let selected=0,frames=[],cursor=0,drag=-1
 const el=k=>document.getElementById('vl'+k)
 const select=(label,id)=>'<label>'+label+'<select id="vl'+id+'"></select></label>'
 const num=(label,id)=>'<label>'+label+'<input type="number" id="vl'+id+'"></label>'
 root.classList.add('vlActive')
 const panel=document.createElement('div')
 panel.id='vlPanel'
 root.append(panel)
 panel.innerHTML=`<div class="spread"><h3>Visual logic</h3><div class="row"><button id="vlCancel">Discard edits</button><button id="vlAccept" class="primary">Use program</button></div></div>
 <div class="vlGrid"><div><div class="spread"><strong>Sequence</strong><span id="vlSize"></span></div>
 <p>Drag to reorder or use the arrows.</p><div id="vlCards"></div>
 <div class="row"><button id="vlUp" aria-label="Move earlier">↑</button><button id="vlDown" aria-label="Move later">↓</button><button id="vlAdd">Add</button><button id="vlRemove">Remove</button></div></div>
 <div><strong>Block settings</strong><div id="vlFields">
 <label>Name<input id="vlName" maxlength="32"></label>${select('Block','Kind')}${select('Trigger high','Trigger')}${select('Interlock','Gate')}
 ${select('Output','Output')}${num('Repetitions','Count')}${select('Selector','Selector')}${select('If low','Alt')}${num('Hold · ms','Hold')}${num('Timeout · ms','Timeout')}</div>
 <p id="vlHelp"></p><p>Each repetition waits for stable inputs again. A lost trigger or interlock during a hold latches a fault.</p></div>
 <div><strong>Scan debugger</strong><p>Choose a block to inject a scenario on the first cycle.</p>${select('Scenario','Fault')}
 <div id="vlScreen"><div id="vlLive"></div><div id="vlLights"></div><div id="vlWave"></div>
 <input type="range" min="0" value="0" aria-label="Scan position" id="vlSeek"><div id="vlTime"></div></div>
 <div class="row"><button id="vlBack">Back</button><button id="vlNext">Step</button><button id="vlBreak">Next activation</button></div>
 <p id="vlResult" role="status"></p><button id="vlCsv">Export trace CSV</button></div></div>
 <div id="vlStatus" role="status"></div>`
 const options=(id,list)=>el(id).replaceChildren(...list.map(([k,label])=>new Option(label,k)))
 const tags=prefix=>Array.from({length:8},(_,i)=>[i,prefix+i])
 options('Kind',vlKinds.map(x=>[x,x]))
 for(const k of ['Trigger','Selector'])options(k,tags('I'))
 for(const k of ['Output','Alt'])options(k,tags('Q'))
 options('Gate',[[0,'None'],...tags('I').flatMap(([i,name])=>[[i+1,name+' high'],[-i-1,name+' low']])])
 const current=()=>v.steps[selected]
 const fields={Name:'name',Trigger:'input',Output:'out',Hold:'hold',Timeout:'timeout',Kind:'kind',Gate:'gate',Count:'count',Selector:'selector',Alt:'alt'}
 const logicKeys=['Kind','Gate','Count','Selector','Alt']
 function cards(){
  el('Cards').replaceChildren(...v.steps.map((s,i)=>{
   const b=document.createElement('button'),l=s.logic||vlDefault()
   b.draggable=true;b.dataset.kind=l.kind;b.setAttribute('aria-pressed',i===selected)
   const target=l.kind==='Timer'?'Off':l.kind==='Branch'?'Q'+s.out+' / Q'+l.alt:'Q'+s.out
   b.innerHTML='<b>'+String(i+1).padStart(2,'0')+'</b><span><strong>'+esc(s.name)+'</strong><small>'+l.kind+' · I'+s.input+' → '+target+' · '+s.hold+' ms × '+l.count+'</small></span>'
   b.onclick=()=>{selected=i;edit()}
   b.ondragstart=e=>{drag=i;e.dataTransfer.setData('text/plain',String(i))}
   b.ondragover=e=>{if(drag>=0)e.preventDefault()}
   b.ondrop=e=>{e.preventDefault();if(drag>=0)move(drag,i);drag=-1}
   b.ondragend=()=>{drag=-1}
   return b
  }))
  el('Size').textContent=v.steps.length+' / 16'
  el('Up').disabled=!selected;el('Down').disabled=selected===v.steps.length-1
  el('Remove').disabled=v.steps.length===1;el('Add').disabled=v.steps.length>=16
 }
 function move(from,to){
  v.steps.splice(to,0,v.steps.splice(from,1)[0]);selected=to;edit()
 }
 function display(){
  const f=frames[cursor]
  if(!f)return
  const s=v.steps[f.pc],l=s.logic||vlDefault()
  Array.from(el('Cards').children).forEach((b,i)=>b.classList.toggle('vlRunning',f.state<2&&i===f.pc))
  el('Live').textContent=scStates[f.state]+' · '+(f.state===2?'All cycles complete':s.name)
  el('Lights').innerHTML=['I','Q'].map((name,k)=>'<div>'+tags(name).map(([i,tag])=>'<span class="'+((k?f.q:f.inputs)&1<<i?'vlOn':'')+'">'+tag+'</span>').join('')+'</div>').join('')
  const start=Math.max(0,Math.min(cursor-24,frames.length-48)),part=frames.slice(start,start+48),w=260/part.length
  const chosen=current(),logic=chosen.logic||vlDefault()
  const lines=[['I'+chosen.input,a=>a.inputs&1<<chosen.input]]
  if(logic.gate)lines.push(['I'+(Math.abs(logic.gate)-1),a=>a.inputs&vlGate(logic)])
  if(logic.kind==='Branch')lines.push(['I'+logic.selector,a=>a.inputs&1<<logic.selector])
  if(logic.kind!=='Timer')lines.push(['Q'+chosen.out,a=>a.q&1<<chosen.out])
  if(logic.kind==='Branch')lines.push(['Q'+logic.alt,a=>a.q&1<<logic.alt])
  lines.push(['Guard',a=>a.guard],['Stop',a=>a.stop])
  const height=lines.length*20+4
  el('Wave').innerHTML='<svg viewBox="0 0 330 '+height+'" role="img" aria-label="Selected block signals around current scan">'+
   lines.map(([label,signal],i)=>{
    const y=17+20*i,color=label==='Stop'?'#ffb889':label.startsWith('Q')?'#57ded3':'#9accff'
    const path=part.map((a,j)=>(j?'V':'M60 ')+(y-(signal(a)?11:0))+'h'+w).join('')
    return '<text x="0" y="'+y+'" fill="#cce1ee" font-size="11">'+label+'</text><path stroke="'+color+'" stroke-width="2" fill="none" d="'+path+'"/>'
   }).join('')+'<path stroke="white" d="M'+(60+(cursor-start+.5)*w)+' 2v'+height+'"/></svg>'
  el('Seek').value=cursor
  el('Time').textContent='Scan '+(cursor+1)+' / '+frames.length+' · '+f.time+' ms'
  el('Result').textContent=f.state===2?f.cycle+' cycles completed. All outputs off.':'Cycle '+(f.cycle+1)+' / '+v.repeat+' · Pass '+(f.iteration+1)+' / '+l.count+' · '+f.age*v.period+' ms · '+vlMask(f.q,'Q')
  el('Back').disabled=!cursor;el('Next').disabled=cursor===frames.length-1
 }
 function simulate(){
  frames=[];cursor=0
  try{
   const program=scClean(v),tests=scChecks(program)
   if(!tests.every(t=>t.pass))throw Error('Resolve the simulation failures before using this program.')
   frames=scTrace(program,+el('Fault').value,selected)
   el('Seek').max=frames.length-1
   el('Status').textContent=tests.length+' scenario checks passed · '+v.period+' ms scan · Virtual requests only. No motor pulses or device writes.'
   el('Status').className='';display()
  }catch(e){
   el('Status').textContent=e.message;el('Status').className='bad'
   for(const key of ['Live','Lights','Wave','Time','Result'])el(key).textContent=''
  }
  for(const key of ['Seek','Break','Csv','Accept'])el(key).disabled=!frames.length
  if(!frames.length)el('Next').disabled=el('Back').disabled=true
 }
 function refresh(){
  cards()
  const s=current(),kind=s.logic?.kind||'Output',old=+el('Fault').value
  const faults=[0,...vlScenarios(s)]
  options('Fault',faults.map(n=>[n,scFaults[n]]))
  el('Fault').value=faults.includes(old)?old:0
  for(const k of ['Selector','Alt'])el(k).parentElement.hidden=kind!=='Branch'
  el('Output').parentElement.hidden=kind==='Timer'
  el('Output').parentElement.firstChild.textContent=kind==='Branch'?'If high':'Output'
  el('Help').textContent={Timer:'Waits through the hold with all outputs off.',Motor:'Requests a motor channel for the hold duration. Motion and speed are not modeled.',Branch:'Samples the selector when the hold begins. The chosen output stays selected until the hold ends or a fault occurs.',Output:'Requests one output for the hold duration.'}[kind]
  simulate()
 }
 function edit(){
  const s=current(),l=s.logic||vlDefault()
  for(const [id,key] of Object.entries(fields)){
   const field=el(id)
   field.value=(logicKeys.includes(id)?l:s)[key]
   field.oninput=()=>{
    const obj=logicKeys.includes(id)?(s.logic??=vlDefault()):s
    obj[key]=id==='Name'||id==='Kind'?field.value:field.type==='number'?field.valueAsNumber:+field.value
    if(id==="Kind"&&obj.kind==="Branch"){
     if(obj.selector===s.input||obj.selector+1===Math.abs(obj.gate))obj.selector=tags("I").find(([n])=>n!==s.input&&n+1!==Math.abs(obj.gate))[0]
     if(obj.alt===s.out)obj.alt=(s.out+1)%8
     el("Selector").value=obj.selector;el("Alt").value=obj.alt
    }
    refresh()
   }
  }
  refresh()
 }
 el('Fault').onchange=simulate
 el('Seek').oninput=()=>{cursor=+el('Seek').value;display()}
 el('Back').onclick=()=>{cursor--;display()}
 el('Next').onclick=()=>{cursor++;display()}
 el('Break').onclick=()=>{
  const n=frames.findIndex((f,i)=>i>cursor&&f.pc===selected&&f.state===1&&frames[i-1].state!==1)
  cursor=n<0?frames.length-1:n;display()
 }
 el('Up').onclick=()=>move(selected,selected-1)
 el('Down').onclick=()=>move(selected,selected+1)
 el('Add').onclick=()=>{v.steps.push({name:'New stage',input:0,out:0,hold:20*v.period,timeout:50*v.period});selected=v.steps.length-1;edit()}
 el('Remove').onclick=()=>{v.steps.splice(selected,1);selected=Math.min(selected,v.steps.length-1);edit()}
 el('Csv').onclick=()=>download('Logic-trace.csv',csvTable([['Scan','Time ms','Stage','State','Completed cycles','Completed passes in stage','Input mask','Output mask','Guard','Stop','Scenario','Injected stage'],...frames.map((f,i)=>[i+1,f.time,f.pc+1,scStates[f.state],f.cycle,f.iteration,f.inputs,f.q,f.guard,f.stop,scFaults[+el('Fault').value],selected+1])]),'text/csv')
 function close(){panel.remove();root.classList.remove('vlActive')}
 el('Cancel').onclick=close
 el('Accept').onclick=()=>{const next=scClean(v);close();accept(next)}
 edit()
}
