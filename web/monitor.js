// Timestamps are host receive batches. They are not controller clock measurements.
const lcmScope='Receive only · Opening a port can reset the controller. Use an isolated bench fixture with machinery disconnected. Positions and speeds are controller reports. Verify units separately.'
const lcmLimit=32768
function lcmExample(){
 const rows=["Grbl 1.1h ['$' for help]",'$13=0','$100=250']
 for(let i=0;i<40;i++){
  const x=Math.min(30,Math.max(0,i-4)),state=i<4?'Idle':i<34?'Run':'Alarm'
  const feed=state==='Run'?Math.min(1200,x*180,(31-x)*200):0
  rows.push('<'+state+'|MPos:'+x+','+fmt(x*.55)+',0|FS:'+feed+','+(feed?8000:0)+(state==='Alarm'?'|Pn:X':'')+'>')
  if(i===34)rows.push('ALARM:1')
 }
 return rows.map((s,i)=>[i*250,s+'\n'])
}
function lcmClean(chunks){
 if(!Array.isArray(chunks)||chunks.length>512)throw Error('Use up to 512 receive batches.')
 let elapsed=0,total=0
 return chunks.map(row=>{
  if(!Array.isArray(row)||row.length!==2||!Number.isInteger(row[0])||row[0]<elapsed||row[0]>120000||typeof row[1]!=='string'||(total+=row[1].length)>lcmLimit)throw Error('Invalid receive times or capture over 32 KiB.')
  elapsed=row[0]
  return [elapsed,row[1]]
 })
}
function lcmReview(p,raw,running=false){
 const chunks=lcmClean(raw),text=chunks.map(c=>c[1]).join('')
 const elapsed=chunks.at(-1)?.[0]||0
 let last=0,gap=0
 for(const [ms,s] of chunks)if(s){gap=Math.max(gap,ms-last);last=ms}
 const end=running?1+Math.max(text.lastIndexOf('>'),text.lastIndexOf('\n'),text.lastIndexOf('\r')):text.length
 const body=text.slice(0,end),frames=[],events=[]
 let batch=0,limit=chunks[0]?.[1].length||0,pos=0
 const report=cdxParse(p,body),log=linkParse(body)
 const stamp=offset=>{
  while(batch+1<chunks.length&&offset>limit)limit+=chunks[++batch][1].length
  return chunks[batch]?.[0]||0
 }
 let previous=null
 for(const [index,part] of body.split(/(\r\n?|\n)/).entries()){
  const line=1+Math.floor(index/2)
  if(index%2){pos+=part.length;continue}
  for(const token of part.split(/(?=<)|(?<=>)/)){
   pos+=token.length
   const s=token.trim(),ms=stamp(pos)
   if(!s)continue
   let frame
   if(s.startsWith('<')&&s.endsWith('>')){
    try{frame=linkFrame(s.slice(1,-1))}catch{continue}
   }else if(report.family==='Marlin'){
    const match=/^(?:ok\s+)?X:([+-]?\d{1,9}(?:\.\d+)?)\s+Y:([+-]?\d{1,9}(?:\.\d+)?)\s+Z:([+-]?\d{1,9}(?:\.\d+)?)(?:\s|$)/.exec(s)
    if(match)frame={state:'Position only',space:'XYZ',xyz:match.slice(1).map(Number),feed:null,rpm:null,pins:'',accessories:''}
   }
   if(frame){
    if(frame.state!==previous?.state)events.push([ms,line,'State',frame.state])
    if(frame.pins!==(previous?.pins||''))events.push([ms,line,'Inputs',frame.pins||'Cleared'])
    if(frame.accessories!==(previous?.accessories||''))events.push([ms,line,'Accessories',frame.accessories||'Cleared'])
    frames.push({...frame,ms,line});previous=frame
   }else if(/^(?:!!|Resend:|rs\s+\d|error:(?!\s*\d+\s*$)|ALARM:(?!\s*\d+\s*$))/i.test(s))events.push([ms,line,'Fault',s.slice(0,200)])
  }
 }
 const lineTimes=[]
 let i=0
 for(const row of chunks){
  for(const c of row[1]){if(c==='\n'||c==='\r'&&text[i+1]!=='\n')lineTimes.push(row[0]);i++}
 }
 for(const e of log.events)if(['Fault','Invalid','Firmware'].includes(e.type))events.push([lineTimes[e.line-1]??last,e.line,e.type,e.message])
 events.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 const issues=report.issues.filter(s=>!s.startsWith('Partial GRBL')&&!s.startsWith('No supported numeric settings'))
 if(!text)issues.unshift('No traffic received. Confirm the port, baud and whether the device emits unsolicited reports.')
 const age=frames.length?elapsed-frames.at(-1).ms:null
 if(!frames.length)issues.push('No supported position reports.')
 else if(age>=2000)issues.unshift('Stale XYZ · last position report '+age+' ms ago.')
 if(end<text.length)issues.push('Incomplete record buffered.')
 if(log.unknown)issues.push(log.unknown+' unclassified lines. Verify the selected protocol and baud rate.')
 if(log.malformed)issues.push('Malformed records · '+log.malformed)
 if(elapsed-last>=2000)issues.unshift('No bytes received for '+(elapsed-last)+' ms. Last readings may be stale.')
 if(body.includes('\u0000'))issues.push('Binary data detected. Check the port and baud rate.')
 const baseline=p.connectionDesk?.history.find(b=>!b.example&&b.key===linkKey(p)&&b.family===report.family)
 const comparison=cdxDiff(report,baseline),changes=comparison.filter(r=>r[4]==='Changed')
 if(baseline&&baseline.version!==report.version)issues.push('Firmware differs from saved snapshot '+baseline.name+'.')
 if(changes.length)issues.push(changes.length+' shared settings differ from '+baseline.name+'.')
 return {chunks,text,elapsed,age,gap:Math.max(gap,elapsed-last),silent:elapsed-last,frames,events,report,issues,changes,comparison,baseline:baseline?.name||'',pending:text.length-end}
}
function lcmFiles(p,chunks,source){
 const r=lcmReview(p,chunks)
 return {...tmFiles(r),'Session.json':JSON.stringify({format:'Omega serial monitor 1',source,chunks:r.chunks}),
  'Traffic.txt':r.text,
  'Positions.csv':csvTable([['Received ms','Line','State','Space','X','Y','Z','Feed','Spindle','Inputs','Accessories'],...r.frames.map(f=>[f.ms,f.line,f.state,f.space,...f.xyz,f.feed??'',f.rpm??'',f.pins,f.accessories])]),
  'Events.csv':csvTable([['Received ms','Line','Event','Detail'],...r.events]),
  'Changes.csv':csvTable([['Parameter','Function','Baseline','Received','Result'],...r.changes]),
  'Review.txt':[lcmScope,source,p.id+' · '+p.board+' · '+p.controller,'Firmware · '+r.report.family+' '+r.report.version,
   r.frames.length+' position reports · '+r.elapsed+' ms · longest receive gap '+r.gap+' ms',
   'Times represent receive batches. Plain text imports have no timing. Only shared parameters are compared.',
   'Baseline · '+(r.baseline||'No matching saved snapshot'),...r.issues].join('\n')}
}
function lcmChart(frames,idx){
 const traces=[['feed','#39d7bc','Feed'],['rpm','#f7bf69','Spindle']]
 const x=i=>24+752*i/Math.max(1,frames.length-1)
 const series=traces.map(([key,color,label],j)=>{
  const max=Math.max(0,...frames.map(f=>f[key]||0))
  const y=85+j*84
  let path='',active=false
  for(const [i,f] of frames.entries()){
   if(f[key]===null){active=false;continue}
   path+=(active?'L':'M')+x(i)+' '+(y-49*f[key]/(max||1))+' '
   active=true
  }
  return '<text x="22" y="'+(y-59)+'" fill="'+color+'">'+label+' · peak '+(path?max:'—')+'</text><path stroke="#476076" d="M24 '+y+'H776"/><path d="'+path+'" stroke="'+color+'" fill="none" stroke-width="3"/>'
 }).join('')
 return `<svg viewBox="0 0 800 192" role="img" aria-label="Feed and spindle by position report number">
 <rect width="800" height="192" fill="#112b40" rx="11"/>${series}
 <path d="M${x(idx)} 12V176" stroke="#dceaf8" stroke-dasharray="4 4" stroke-width="2"/></svg>`
}
function lcmView(){
 return `<section id="lmHome" class="panel">
 <div class="spread"><h2>Live controller monitor</h2><div class="row"><button id="lmDemo">Example</button><button id="lmImport">Open log</button><button id="lmExport" class="primary">Export diagnostics ZIP</button></div></div>
 <p>${lcmScope}</p>
 <div class="row"><button id="lmScan">Refresh ports</button><select id="lmPort" aria-label="Live port"><option value="">Select COM port</option></select>
 <select id="lmRate" aria-label="Live baud">${linkRates.map(n=>'<option value="'+n+'">'+n+' baud</option>').join('')}</select>
 <select id="lmSeconds" aria-label="Monitor duration"><option value="10">10 s</option><option value="30">30 s</option><option value="60">60 s</option></select>
 <button id="lmStart" class="primary">Start listening</button><button id="lmStop">Stop listening</button></div>
 <p id="lmAdapter"></p><div id="lmState" role="status"></div>
 <div id="lmSummary"></div>${tmView()}
 <div id="lmDesk"><div>
 <div class="spread"><h3>Reported position</h3><button id="lmLatest">Follow latest</button></div>
 <div id="lmPosition"></div><div id="lmChart"></div>
 <input type="range" min="0" value="0" id="lmSeek" aria-label="Position report number">
 <p id="lmPoint"></p><div id="lmPins"></div>
 <small>Horizontal axis · report number. Host timestamps reflect receive batches. Plain text imports have no timing.</small>
 </div><div>
 <div class="spread"><h3>Events</h3><label><input id="lmFilter" type="checkbox"> Faults only</label></div>
 <div id="lmEvents"></div>
 <h3>Diagnostics</h3><div id="lmIssues"></div></div></div>
 ${tmPanel()}<div id="lmChanges"></div>
 <details><summary>Received ASCII · latest 4,000 characters</summary><pre id="lmRaw"></pre></details>
 <p>The session stays in memory until you leave. Exports include received text and may contain identifying information. Open Session.json to inspect an exported session.</p>
 </section>`
}
function startMonitor(){
 const el=k=>$('#lm'+k),bridge=window.chrome?.webview
 let q=null,timer,rows=[],chunks=[],source='',report,index=0,follow=true,closed=false
 const state=s=>el('State').textContent=s
 const selected=()=>rows.find(row=>row[0]===el('Port').value)
 let playTimer,playing=false,cursor=-1,info,deadline=0,remaining=null,rate=1
 function pause(){
  if(playing)remaining=Math.max(0,deadline-performance.now())*rate
  clearTimeout(playTimer);playing=false
  el('Play').textContent='Play session'
 }
 function rewind(){
  pause();cursor=-1;remaining=null
 }
 function stepTo(i){
  remaining=null
  cursor=Math.max(0,Math.min(chunks.length-1,i))
  follow=true
  render()
  state('Playback · '+source+' · '+(cursor+1)+' / '+chunks.length+' batches')
 }
 function advance(){
  if(cursor>=chunks.length-1){pause();controls();return}
  deadline+=(remaining??(chunks[cursor+1][0]-chunks[cursor][0]))/rate
  const delay=Math.max(0,deadline-performance.now())
  playTimer=setTimeout(()=>{
   if(closed||q||!playing)return
   stepTo(cursor+1);advance()
  },delay)
 }
 function registers(){
  const term=el('Find').value.trim().toLowerCase()
  const settings=(info?.settings||[]).filter(row=>row.slice(0,2).join(' ').toLowerCase().includes(term))
  el('Count').textContent=settings.length+' / '+(info?.settings.length||0)
  el('Regs').innerHTML=settings.length?assistTable(tmRegHeader,settings):'No matching settings received.'
 }
 function controls(){
  const end=chunks.length-1,at=cursor<0?end:cursor
  el('Time').textContent=chunks.length?(at+1)+' / '+chunks.length+' batches · '+chunks[at][0]+' ms':'No batches'
  el('Play').disabled=!!q||!report||end<1||chunks[end][0]===chunks[0][0]
  el('Play').textContent=playing?'Pause':'Play session'
  el('Back').disabled=!!q||!report||at<=0
  el('Next').disabled=!!q||!report||at>=end
  el('Speed').disabled=!!q||playing
  for(const k of ['Port','Rate','Seconds','Demo','Import'])el(k).disabled=!!q
  el('Scan').disabled=!!q||!bridge
  el('Start').disabled=!!q||!bridge||!selected()
  el('Stop').disabled=!q?.port||q.stopping
  el('Export').disabled=!!q||!report||!chunks.some(row=>row[1])
  el('Adapter').textContent=selected()?.join(' · ')||'Windows USB adapter IDs are hints only. Confirm your device independently.'
 }
 function seek(n){
  const frames=report?.frames||[]
  index=Math.max(0,Math.min(n,frames.length-1))
  const f=frames[index]
  el('Seek').disabled=!f;el('Latest').disabled=!f&&cursor<0
  el('Seek').max=Math.max(0,frames.length-1)
  el('Seek').value=index
  el('Position').classList.toggle('lmStale',!!f&&follow&&report.age>=2000)
  el('Position').innerHTML=f?['X','Y','Z'].map((a,i)=>'<span>'+a+'<strong>'+f.xyz[i]+'</strong></span>').join(''):'Waiting for XYZ reports'
  el('Pins').innerHTML=tmPoint(f)
  el('Chart').innerHTML=f?lcmChart(frames,index):''
  el('Point').textContent=f?[follow?(report.age>=2000?'Stale':'Latest'):'Inspecting',index+1+' / '+frames.length,f.ms+' ms',f.state,f.space,'Feed '+(f.feed??'—'),'Spindle '+(f.rpm??'—'),'Pins '+(f.pins||'—')].join(' · '):''
 }
 function events(){
  const rows=(report?.events||[]).filter(r=>!el('Filter').checked||['Fault','Invalid'].includes(r[2]))
  el('Events').innerHTML=rows.length?assistTable(['ms','Event','Detail'],rows.slice(-50).reverse().map(([time,,kind,detail])=>[time,kind,detail])):'No matching events'
 }
 function render(){
  report=lcmReview(job,cursor<0?chunks:tmPrefix(chunks,cursor),!!q?.port||cursor>=0&&cursor<chunks.length-1)
  info=tmInspect(report)
  el('Identity').textContent=info.evidence
  el('Guide').innerHTML=assistTable(['Finding','Next check'],info.guide)
  el('Edges').innerHTML=info.inputs.length?assistTable(tmPinHeader,info.inputs.slice(-80).reverse()):'No supported input history.'
  registers()
  const r=report
  el('Summary').innerHTML=[['Firmware',r.report.family+' '+r.report.version],['ASCII bytes',r.text.length],['XYZ reports',r.frames.length],['Faults',r.events.filter(e=>e[2]==='Fault').length],['Longest gap',r.gap+' ms']].map(([name,value])=>'<div>'+name+'<strong>'+esc(value)+'</strong></div>').join('')
  el('Summary').classList.toggle('lmAlert',r.silent>=2000||r.events.some(e=>e[2]==='Fault'))
  el('Issues').textContent=r.issues.join(' · ')||'No additional findings in received records.'
  el('Changes').innerHTML=r.changes.length?assistTable(['Setting','Function','Baseline','Session','Result'],r.changes):''
  el('Raw').textContent=r.text.slice(-4000)
  events();seek(follow?r.frames.length-1:index);controls()
 }
 function finish(message){
  rewind();clearTimeout(timer);q=null
  try{render()}catch(e){
   report=null;info=null;chunks=[];source='';message=e.message;registers()
   for(const k of ['Summary','Changes','Issues','Raw','Guide','Edges','Identity'])el(k).textContent=''
   seek(0);events()
  }
  state(message);controls()
 }
 function abort(message){
  if(q?.port)bridge.postMessage('watch-stop:'+q.token)
  finish(message)
 }
 function request(port){
  if(q||!bridge||port&&!selected())return
  rewind();follow=true;if(report)render()
  const token=crypto.randomUUID(),baud=+el('Rate').value,seconds=port?+el('Seconds').value:5
  q={token,port,baud,seconds,usb:port?null:'usb-list:'+token,offset:0,elapsed:0}
  if(!port){rows=[];el('Port').replaceChildren(new Option('Select COM port',''))}
  state(port?'Awaiting Windows confirmation and first receive batch…':'Checking COM ports and USB inventory…')
  controls()
  timer=setTimeout(()=>abort('Windows response timed out. Check the port before retrying.'),port?90000:15000)
  try{
   if(q.usb)bridge.postMessage(q.usb)
   bridge.postMessage([port?'watch':'listen',port,baud,seconds,token].join(':'))
  }catch{finish('Windows serial bridge unavailable.')}
 }
 function receive({data:d}){
  if(!q||!d)return
  try{
   if(q.usb&&d.request===q.usb)q.devices=usbDevices(d.devices||[])
   else if(d.token!==q.token)return
   else if(d.serialError){finish(d.serialError);return}
   else if(!q.port){
    if(!Array.isArray(d.serialPorts))throw Error('Invalid port list.')
    q.ports=d.serialPorts.filter(p=>/^COM[1-9][0-9]{0,3}$/.test(p));q.hints=d.hints||{}
   }else{
    if(d.port!==q.port||d.baud!==q.baud||d.seconds!==q.seconds)throw Error('Unexpected monitor details.')
    if(d.complete){
     if(d.total!==q.offset)throw Error('Incomplete stream. Check the capture.')
     finish((q.started?source:q.port)+' · '+d.reason+' · '+q.offset+' bytes'+(!q.started&&source?' · Previous session retained':''));return
    }
    if(d.offset!==q.offset||typeof d.chunk!=='string'||!Number.isInteger(d.elapsed)||d.elapsed<q.elapsed||d.elapsed>120000||q.offset+d.chunk.length>lcmLimit)throw Error('Missing or invalid receive batch.')
    if(!q.started){
     q.started=true;chunks=[];follow=true
     source=q.port+' · '+q.baud+' baud · '+(selected()?.[1]||'Unknown adapter')+' · '+new Date().toISOString()
     clearTimeout(timer);timer=setTimeout(()=>abort('Receive timeout. Session interrupted.'),(q.seconds+5)*1000)
    }
    q.elapsed=d.elapsed;q.offset+=d.chunk.length
    chunks.push([d.elapsed,d.chunk])
    render()
    state(source+' · '+d.elapsed+' ms · '+(q.stopping?'Stopping':report.silent>=2000?'No recent data':report.pending?'Waiting for complete record':'Listening'))
    return
   }
   if(q.devices&&q.ports){
    rows=cdxPorts(q.ports,q.hints,q.devices)
    el('Port').replaceChildren(new Option('Select COM port',''),...rows.map(r=>new Option(r[0]+' · '+r[2],r[0])))
    finish(rows.length+(rows.length===1?' port detected.':' ports detected.')+' Choose the verified port.'+(source?' Displaying '+source:''))
   }
  }catch(e){abort(e.message)}
 }
 tmHelp()
 el('Scan').onclick=()=>request('')
 el('Port').onchange=controls
 el('Rate').value=job.connectionDesk?.baud||115200
 el('Start').onclick=()=>request(el('Port').value)
 el('Stop').onclick=()=>{if(q?.port){q.stopping=true;controls();state('Stopping capture…');bridge.postMessage('watch-stop:'+q.token)}}
 el('Find').oninput=registers
 el('Play').onclick=()=>{
  if(playing){pause();controls();return}
  if(cursor<0||cursor===chunks.length-1)stepTo(0)
  rate=Number(el('Speed').value);deadline=performance.now();playing=true;controls();advance()
 }
 el('Back').onclick=()=>{pause();stepTo((cursor<0?chunks.length-1:cursor)-1)}
 el('Next').onclick=()=>{pause();stepTo(cursor+1)}
 el('Seek').oninput=()=>{pause();controls();follow=false;seek(+el('Seek').value)}
 el('Latest').onclick=()=>{rewind();follow=true;render();if(!q)state(source+' · End of session')}
 el('Filter').onchange=events
 el('Demo').onclick=()=>{source='Simulated controller';chunks=lcmExample();follow=true;finish(source)}
 el('Import').onclick=()=>pick('.json,.txt,.log',text=>{
  if(closed||q)return
  let next=[[0,text]],label='Imported text'
  if(text.trimStart().startsWith('{')){
   const data=JSON.parse(text)
   if(data?.format!=='Omega serial monitor 1'||typeof data.source!=='string'||data.source.length>256)throw Error('Choose Session.json from a monitor export.')
   next=data.chunks;label='Imported · '+data.source.slice(0,220)
  }
  lcmReview(job,next)
  chunks=next;source=label;follow=true;finish(source)
 })
 el('Export').onclick=()=>safe(()=>download('Controller-monitor.zip',engineeringZip(lcmFiles(job,chunks,source)),'application/zip'))
 bridge?.addEventListener('message',receive)
 linkCleanup=()=>{
  closed=true;pause();clearTimeout(timer);bridge?.removeEventListener('message',receive)
  if(q?.port)bridge.postMessage('watch-stop:'+q.token)
  q=null;linkCleanup=()=>{}
 }
 finish(bridge?'Refresh ports to begin.':'Live capture requires the Windows app. Open a log or try the example.')
}
