const $=s=>document.querySelector(s),main=$('main'),modal=$('dialog')
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('omega1'+key))??fallback}catch{return fallback}}
function store(key,data){try{localStorage.setItem('omega1'+key,JSON.stringify(data));return true}catch{toast('Storage unavailable. Export a project file.');return false}}
let category='',filter='',mode='grid',cap='',limit=12,stars=read('likes',[]),saved=read('jobs',[]),job,tab=0,timer,ticker,activeKey='',dirty=false
const colors=['#dc8838','#ce5851','#3884ca','#169688','#7084d6','#8162be','#c29236','#449369']
const dot=g=>'<i class="dot" style="--c:'+colors[Object.keys(groups).indexOf(g)]+'"></i>'
function toast(x){$('#toast').textContent=x;$('#toast').style.display='block';clearTimeout(timer);timer=setTimeout(()=>$('#toast').style.display='none',3700)}
function show(title,body){modal.innerHTML='<div class="spread"><h2>'+esc(title)+'</h2><button onclick="modal.close()">Close</button></div>'+body;if(!modal.open)modal.showModal()}
function guide(){show('About Omega CNC Studio','<p>Choose a machine, enter measurements in millimetres and review the plan. Save locally or download an .ocnc project for transfer. Open projects with the header button.</p><p>All 200 machine types are generic. Model references supply catalog details only. No machine is commissioned. Sequences use virtual inputs and timers. The training exports have no actuator outputs.</p><p>Designs and G-code are for review. Never send a simulation to equipment. Hardware safety systems require independent engineering and testing.</p><button onclick="catalogCSV()">Download machine catalog (CSV)</button>')}
function download(file,data,type='text/plain'){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function catalogCSV(){download('Omega-catalog.csv','\ufeffID,Machine,Industry,Planner,Model references,Commissioned\r\n'+library.map(t=>[t.id,t.name,t.category,types[kind(t)],refs.filter(r=>r[0]===t.id).map(r=>r[1]).join(' / '),'No'].map(x=>'"'+x+'"').join(',')).join('\r\n'),'text/csv')}
function nav(id,title,n,symbol){return '<button class="nav '+(category===id?'active':'')+'" onclick="browse(\''+id+'\')">'+symbol+title+'<small>'+n+'</small></button>'}
function browse(id=''){
 if(dirty&&!confirm('Discard unsaved edits?'))return
 disposeCad();if(dirty)clearDraft();dirty=false;clearInterval(ticker);job=null;category=id;filter='';cap='';limit=12
 main.innerHTML='<aside><h4>Workspace</h4>'+nav('','All machines',200,icon('grid'))+nav('fav','Favourites',stars.length,icon('heart'))+nav('jobs','My projects',saved.length,icon('folder'))+'<hr><h4>Industries</h4>'+Object.entries(groups).map(([k,[title,list]])=>nav(k,title,list.split('|').length,dot(k))).join('')+'<hr><button onclick="catalogCSV()">'+icon('down')+' Export catalog</button></aside><section><div class="spread"><div><h1>'+(groups[id]?.[0]||({fav:'Favourites',jobs:'My projects'})[id]||'Machine library')+'</h1><p id="amount"></p></div><button class="primary" onclick="newProject()">'+icon('plus')+' New project</button></div><div class="row tools"><div class="search">'+icon('search')+'<input type="search" aria-label="Search machines" placeholder="Search machines, models or template IDs" oninput="filter=this.value;limit=12;results()"></div><select aria-label="Planner" onchange="cap=this.value;limit=12;results()"><option value="">All planners</option>'+Object.entries(types).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select><div class="row switch">'+['grid','list'].map(v=>'<button aria-label="'+v+' view" id="'+v+'" onclick="mode=\''+v+'\';results()">'+icon(v)+'</button>').join('')+'</div></div><div id="cards"></div><button id="more" onclick="limit+=24;results()">Show more</button></section>'
 results();scrollTo(0,0)
}
function results(){
 let data=category==='jobs'?saved.map(({p,key})=>({...byID(p.id),name:p.name,key})):library.filter(t=>!category||t.g===category||category==='fav'&&stars.includes(t.id))
 const norm=x=>x.toLowerCase().replaceAll('₂','2').replace(/[^a-z0-9]+/g,' ')
 data=data.filter(t=>(!cap||kind(byID(t.id))===cap)&&norm(filter).trim().split(' ').every(q=>norm([t.id,t.name,t.category,types[kind(byID(t.id))],...refs.filter(r=>r[0]===t.id).map(r=>r[1])].join(' ')).includes(q)))
 $('#amount').textContent=data.length+(category==='jobs'?' saved projects':' machine templates')+(!category&&!filter&&!cap?' across 8 industries':'')
 $('#cards').className='grid '+mode
 for(let k of ['grid','list'])$('#'+k).className=k===mode?'active':''
 $('#cards').innerHTML=data.slice(0,limit).map(t=>{
 let key=t.key||'',go="edit('"+t.id+"','"+key+"')"
 return '<article class="card" tabindex="0" role="button" onclick="'+go+'" onkeydown="if(event.target===this&&event.key===\'Enter\')this.click()"><div class="art">'+machine(byID(t.id))+'<span class="tag">'+t.id+'</span></div><button class="fav '+(stars.includes(t.id)?'on':'')+'" aria-label="Favourite '+esc(t.name)+'" onclick="event.stopPropagation();toggleStar(\''+t.id+'\')">'+icon('heart')+'</button><div class="desc"><div class="category">'+dot(t.g)+t.category+'</div><h3>'+esc(t.name)+'</h3><div class="spread"><small>'+types[kind(byID(t.id))]+'</small>'+icon('arrow')+'</div></div></article>'
 }).join('')||'<div class="empty"><h2>No matches here</h2><button onclick="browse()">View all machines</button></div>'
 $('#more').style.display=data.length>limit?'flex':'none'
}
function toggleStar(id){stars=stars.includes(id)?stars.filter(i=>i!==id):[...stars,id];store('likes',stars);$('aside button:nth-of-type(2) small').textContent=stars.length;results()}
function newProject(){show('New project','<p>Choose a starting template. You can change the project name and settings.</p><select id="start">'+library.map(t=>'<option value="'+t.id+'">'+t.id+' · '+t.name+'</option>').join('')+'</select><p></p><button class="primary" onclick="modal.close();edit($(\'#start\').value)">Create project</button>')}
function pick(accept,cb){
 let i=document.createElement('input');i.type='file';i.accept=accept
 i.onchange=async()=>{try{const f=i.files[0];if(!f||f.size>2e6)throw Error('Use a file below 2 MB');cb(await f.text())}catch(e){toast('Cannot import. '+e.message)}};i.click()
}
function loadFile(){if(!dirty||confirm('Discard unsaved edits?'))pick('.ocnc,.json',s=>{let r=JSON.parse(s);if(![1,2].includes(r.version))throw Error('Expected an Omega project');edit(r.project.id,'',validate(r.project));markDirty()})}
function edit(id,key='',data){
 clearInterval(ticker);activeKey=key;job=validate(data||structuredClone(saved.find(x=>x.key===key)?.p||defaults(id)));dirty=false;tab=0;editor();scrollTo(0,0)
}
function save(copy=false){
 try{validate(job);let key=copy||!activeKey?crypto.randomUUID():activeKey,p=structuredClone(job)
 if(copy)p.name=p.name.slice(0,92)+' (copy)'
 const next=[{key,p},...saved.filter(x=>x.key!==key)]
 if(store('jobs',next)){activeKey=key;saved=next;job=p;revision('save');clearDraft();dirty=false;editor();toast('Saved in My projects')}}
 catch(e){toast(e.message)}
}
function removeJob(){if(confirm('Remove this local project and its version history?')){let next=saved.filter(x=>x.key!==activeKey);if(store('jobs',next)){revision('remove');saved=next;clearDraft();dirty=false;browse('jobs')}}}
function exportJob(){try{download(job.id+'.ocnc',JSON.stringify({version:2,project:validate(job)},null,2),'application/json')}catch(e){toast(e.message)}}
function field(k,title,options=null,full=false){
 const v=job[k],attrs=' aria-label="'+title+'" id="f_'+k+'" '
 return '<label class="'+(full?'full':'')+'">'+title+(options?'<select '+attrs+' onchange="update(\''+k+'\',this.value,true)">'+options.map(x=>'<option value="'+esc(x)+'" '+(v===x?'selected':'')+'>'+esc(x||'Generic template')+'</option>').join('')+'</select>':'<input '+attrs+' type="'+(typeof v==='number'?'number" step="any':'text')+'" value="'+esc(v)+'" oninput="update(\''+k+'\',this.value)">')+'</label>'
}
function update(k,v,rerender=false){
 dirty=true;job[k]=typeof job[k]==='number'?(v===''?NaN:Number(v)):v
 if(k==='model'){let r=refs.find(a=>a[1]===v);if(r?.[2]){job.W=Math.min(job.W,r[2]);job.H=Math.min(job.H,r[3])}job.controller='Unspecified'}
 if(k==='tool')job.diameter=({Custom:0,'3 mm end mill':3,'6 mm end mill':6,'0.2 mm kerf':.2,'0.4 mm blade':.4})[v]
 markDirty()
 if(rerender)editor();else if(tab===0)preview();else if(tab===4)showCost();else if(tab===1)clearTimeout(ticker)
}
function setup(t){
 const k=kind(t),models=refs.filter(r=>r[0]===t.id),src=models.find(r=>r[1]===job.model),nest=['guillotine','sheet','box','path','print'].includes(k)
 let fields=field('name','Project name',null,true)+field('intent','Workflow',['Existing machine','Upgrade machine','New machine'],true)+(models.length?field('model','Model reference',['',...models.map(r=>r[1])],true):'')+field('material','Material')+field('q','Quantity')+field('W',k==='book'?'Trim width':'Stock width')+field('H',k==='book'?'Trim height':'Stock height')
 if(nest)fields+=field('w','Piece width')+field('h','Piece height')+field('m','Margin')+field('gap','Gap')+'<label class="row full"><input style="width:auto" type="checkbox" '+(job.rotate?'checked':'')+' onchange="update(\'rotate\',this.checked)">Allow 90° rotation</label>'
 if(k==='path')fields+=field('shape','Geometry',['Rectangle','Ellipse','Polyline',...(job.paths.length?['Artwork']:[])],true)+'<button class="full" onclick="importPath()">Import CSV, SVG or DXF contour</button>'
 if(k==='box')fields+=field('depth','Depth')+field('tab','Glue tab')
 if(k==='print')fields+=field('bleed','Bleed per side')+'<label class="row full"><input type="checkbox" style="width:auto" '+(job.registration?'checked':'')+' onchange="update(\'registration\',this.checked)">2 mm trim marks inside bleed</label>'
 if(k==='book')fields+=field('pages','Pages')+field('caliper','Leaf caliper')
 if(k==='fold')fields+=field('panels','Panels')
 if(['CNC-002','LAS-001'].includes(t.id)&&!job.model)fields+=field('controller','Simulation',['Unspecified','GRBL 1.1'])+field('feed','Feed mm/min')
 return '<div class="work"><div class="panel"><div class="spread"><h3>Job settings</h3><span class="badge">mm</span></div><div class="fields">'+fields+settings(job,k)+field('notes','Operator notes',null,true)+'</div>'+(src?'<p>Manufacturer reference · '+(src[2]?src[2]+' × '+src[3]+' mm':'Family only')+'</p><p>'+esc(src[4])+'</p>':'')+'</div><div id="preview"></div></div>'
}
function importPath(){pick('.csv,.txt,.svg,.dxf',s=>{
 let pts=parseXY(s)
 if(pts.length<2||pts.length>2500||pts.some(x=>x.length!==2||!x.every(Number.isFinite)))throw Error('Use 2–2500 numeric x,y rows, no header')
 const axis=i=>pts.map(pt=>pt[i]),lo=[0,1].map(i=>Math.min(...axis(i))),size=lo.map((x,i)=>Math.max(...axis(i))-x)
 if(Math.min(...size)<1)throw Error('Both dimensions must be at least 1 mm')
 if(!confirm('Imported contour bounds '+fmt(size[0])+' × '+fmt(size[1])+' mm. Each coordinate unit is treated as 1 mm. Confirm scale before use.'))return;job.points=pts.map(pt=>pt.map((n,i)=>(n-lo[i])/size[i]));[job.w,job.h]=size;update('shape','Polyline',true)
})}
function drawing(p,r){
 let {W,H,m,gap,depth:d,tab:g,w,h}=p,items=''
 const line=(x,y,X,Y)=>'<path d="M'+x+' '+y+'L'+X+' '+Y+'" stroke="#d67928" stroke-dasharray="4 2"/>'
 const rect=(x,y,a,b)=>'<rect x="'+x+'" y="'+y+'" width="'+a+'" height="'+b+'" fill="#d9f1ea"/>'
 if(r.k==='reference')return machine(byID(p.id))
 if(r.k==='book'){items=rect(0,0,W,H)+rect(W+r.spine+2*p.allowance,0,W,H)+line(W,0,W,H)+line(W+r.spine+2*p.allowance,0,W+r.spine+2*p.allowance,H);W=W*2+r.spine+2*p.allowance}
 else if(r.k==='fold'){for(let i=1;i<p.panels;i++)items+=line(r.panel*i,0,r.panel*i,H)}
 else if(r.k==='path')items=layeredSVG(p,r)
 else for(let i=0;i<r.n;i++){
 const {x,y}=slot(p,r,i)
 if(r.k==='box'){
 const span=2*(w+d)+g
 let net='<path d="M0 '+d+' H'+g+' V0 H'+span+' V'+(h+2*d)+' H'+g+' V'+(d+h)+' H0 Z" fill="#d9f1ea"/>',X=g
 for(let width of [w,d,w,d]){net+=(X===g?'':'<path d="M'+X+' 0v'+d+'M'+X+' '+(d+h)+'v'+d+'"/>')+line(X,d,X,d+h)+line(X,d,X+width,d)+line(X,d+h,X+width,d+h);X+=width}
 items+='<g transform="translate('+x+' '+y+') '+(r.rot?'translate('+r.a+' 0) rotate(90)':'')+'">'+net+'</g>'
 }else{
 items+=rect(x,y,r.a,r.b)
 if(r.k==='print'&&p.registration){
 const b=p.bleed
 for(const [xx,dx] of [[x+b,-1],[x+r.a-b,1]])for(const [yy,dy] of [[y+b,-1],[y+r.b-b,1]])items+='<path stroke="#222" stroke-width=".14" d="M'+xx+' '+yy+' h'+(dx*2)+' M'+xx+' '+yy+' v'+(dy*2)+'"/>'
 }
 if(r.k==='print'&&p.duplex!=='Single sided')items+='<text x="'+(x+r.a/2)+'" y="'+(y+r.b/2)+'" font-size="'+Math.min(r.a,r.b)/6+'" text-anchor="middle" stroke="none" fill="#295969">'+((p.duplex==='Work and turn'?i%r.nx<r.nx/2:Math.floor(i/r.nx)<r.ny/2)?'F':'B')+'</text>'
 if(r.k==='print'&&p.bleed)items+='<rect fill="none" x="'+(x+p.bleed)+'" y="'+(y+p.bleed)+'" width="'+(r.a-2*p.bleed)+'" height="'+(r.b-2*p.bleed)+'"/>'
 }
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'mm" height="'+H+'mm" viewBox="0 0 '+W+' '+H+'"><rect width="100%" height="100%" fill="white"/><g stroke="#16887c" stroke-width="'+Math.max(.01,Math.min(W,H)/430)+'" fill="none">'+items+'</g></svg>'
}
function preview(){
 const p=job,t=byID(p.id)
 try{
 const r=plan(p)
 $('#preview').innerHTML='<div class="panel"><div class="spread"><h2>'+types[r.k]+'</h2><span class="badge">'+t.id+' · Planning only</span></div><p>'+esc(p.name)+' · '+esc(p.material)+' · '+p.W+' × '+p.H+' mm · Qty '+p.q+'</p><div class="drawing">'+drawing(p,r)+'</div><div class="metrics">'+r.metrics.map(([a,v])=>'<div><small>'+a+'</small><b>'+v+'</b></div>').join('')+'</div>'+r.notes.map(n=>'<p>'+n+'</p>').join('')+artworkLegend(p)+review(p,r)+'<p>'+esc(p.sequence.join(' → '))+'</p><p>'+esc(p.notes)+'</p><div class="note">'+({reference:'Reference template. Record specifications and review the workflow in Sequence.',box:'Concept net only. Orange lines show folds. Check flaps, tab and board allowances.',path:'First sheet only. Nominal paths exclude kerf, depth and tool compensation.',print:'Single-sided repeat layout. Verify bleed, gripper and registration.'}[r.k]||'Planning estimates only. Verify dimensions and machine clearances.')+'</div><div class="row"><button class="primary" onclick="window.print()">Print job ticket</button>'+(r.k==='path'?'<button onclick="playPath()">Play contour</button><button onclick="toolPreview()">Toolpath</button>':'') +jobExports(r)+(r.k==='book'?'<button onclick="download(\'pagination.csv\',signatureCSV(job))">Pagination CSV</button>':'')+(r.k==='reference'?'':'<button onclick="download(job.id+\'-review.svg\',drawing(job,plan(job)),\'image/svg+xml\')">Export SVG</button>')+(p.controller==='GRBL 1.1'&&!p.model&&['CNC-002','LAS-001'].includes(p.id)?'<button onclick="codePreview()">Review G-code</button>':'')+'</div></div>'
 }catch(e){$('#preview').innerHTML='<div class="note bad">'+esc(e.message)+'</div>'}
}
function codePreview(){try{const code=dryRun(job);show('GRBL 1.1 · XY simulation','<p>Motion commands can move a real machine. Use only in an offline simulator. XY travel checked against project inputs. No Z clearance or tool activation.</p><pre>'+esc(code.slice(0,6000))+'</pre><button onclick="download(\'simulation-only.nc.txt\',dryRun(job))">Save simulation text</button>')}catch(e){toast(e.message)}}
function sequence(){
 return '<div class="work"><div class="panel"><h2>Sequence blocks</h2><p>Select blocks to append them to the cycle.</p>'+controls()+'<div class="row">'+steps.map((s,i)=>'<button onclick="changeStep('+i+',2)">+ '+s+'</button>').join('')+'</div></div><div class="panel"><div class="spread"><h2>One cycle</h2><button class="primary" onclick="runSequence()">Play sequence</button></div><p id="playing">Order preview only · no machine connection</p>'+job.sequence.map((s,i)=>'<div class="spread block" id="step'+i+'"><b>'+(i+1)+' · '+s+'</b><div class="row" style="margin:0">'+[-1,1,0].map((v,j)=>'<button aria-label="'+['Move up','Move down','Remove'][j]+'" onclick="changeStep('+i+','+v+')">'+['↑','↓','×'][j]+'</button>').join('')+'</div></div>').join('')+'</div></div>'
}
function changeStep(i,d){
 const s=job.sequence
 if(d===2){if(s.length>=60)return toast('Maximum 60 blocks');s.push(steps[i])}
 else if(!d){if(s.length===1)return toast('Keep at least one block');s.splice(i,1)}
 else if(s[i+d])[s[i],s[i+d]]=[s[i+d],s[i]]
 markDirty();editor()
}
function hardware(){
 let avr=job.board===Object.keys(boards)[0],ok=avr&&[2,3].includes(job.axes)
 return '<div class="work"><div class="panel"><h2>Controller design</h2><div class="fields">'+field('board','Platform',Object.keys(boards),true)+field('axes','Axes',[2,3,4,5])+field('revision','Board revision')+field('inputs','Sensors and inputs',null,true)+field('outputs','Drives and outputs',null,true)+'</div><p>Programming interface · '+boards[job.board]+'</p><p>Component notes are stored in this project. They do not modify the circuit.</p></div><div><div class="panel"><h2>Motherboard draft</h2>'+(ok?'<p>ATmega328P DIP-28 · '+job.axes+' axis STEP/DIR breakout · GRBL variable-spindle pin map</p>'+boardView(job)+'<pre>'+boardParts(job).map(c=>c.ref+'  '+c.value+'\n'+c.pins.join(' · ')).join('\n\n')+'</pre><div class="note">Routed layout study · KiCad 9 default DRC checked. Check connectors, footprints, oscillator and isolation. No driver stages or safety circuits. Do not fabricate.</div><div class="row"><button onclick="download(\'Omega-draft.kicad_pcb\',pcb(job))">KiCad PCB draft</button><button onclick="download(\'parts.csv\',\'Reference,Part,Pins\\n\'+boardParts(job).map(c=>[c.ref,c.value,c.pins.join(\' / \')].join(\',\')).join(\'\\n\'))">Parts CSV</button></div>':'<p>Reference only. No board layout for this combination.</p>')+'</div><div class="panel"><h2>Fresh chip bench test</h2>'+(avr?'<p>Blank ATmega328P with factory clock settings. LED on PB5 pulses once for each sequence block ('+job.sequence.length+'), then repeats. This test does not implement the machine sequence.</p><div class="note">Isolated test fixture only. Disconnect motors, lasers and all other loads. Programming erases existing flash, including a bootloader. No fuse changes.</div><div class="row"><button onclick="download(\'omega-led.hex\',blink(job.sequence.length))">Export LED test HEX</button><button onclick="showProgrammer()">ISP instructions</button>'+(window.chrome?.webview?'<button onclick="window.chrome.webview.postMessage(\'bench:\'+job.sequence.length)">USBasp bench wizard</button>':'')+'</div>':'<p>Programming unavailable for this platform.</p>')+'</div></div></div>'
}
function showProgrammer(){show('USBasp · blank chip only','<p>With power off, have a technician verify ISP connections, target supply and PB5 LED resistor. Use a dedicated blank ATmega328P on an isolated fixture. Requires AVRDUDE and USBasp. Do not use on installed boards.</p><p>From the folder containing the downloaded file, first check the chip identity.</p><pre>avrdude -c usbasp -p m328p -B 10 -n</pre><p>Only for signature 0x1E950F and a confirmed blank target, program and verify with</p><pre>avrdude -c usbasp -p m328p -B 10 -U flash:w:omega-led.hex:i -U flash:v:omega-led.hex:i</pre><p>Stop on any mismatch. Never override the signature check. Disconnect ISP before observing the LED.</p>')}
function editor(){
 disposeCad()
 clearInterval(ticker)
 const t=byID(job.id)
 main.innerHTML='<section><div class="spread"><button onclick="browse(\''+category+'\')">'+icon('back')+' Library</button><div class="row">'+(activeKey?'<button onclick="revision(\'list\')">History</button><button onclick="removeJob()">Delete</button>':'')+'<button onclick="save(true)">Save copy</button><button onclick="exportJob()">'+icon('down')+' .ocnc</button><button class="primary" onclick="save()">Save project</button></div></div><br><h1>'+t.name+'</h1><p>'+t.category+' · '+t.id+' · '+esc(job.intent)+' · Uncommissioned</p><div class="tabs">'+['Job planner','Sequence','Electronics & firmware','Equipment record','Costing','CAD','3D review','Diagnostics'].map((v,i)=>'<button class="'+(i===tab?'active':'')+'" onclick="tab='+i+';editor()">'+v+'</button>').join('')+'</div>'+(tab===0?setup(t):tab===1?sequence():tab===2?hardware():tab===3?record():tab===4?costing():tab===5?cadView():tab===6?view3d():diagnostics())+'</section>'
 if(!tab)preview()
 if(tab===4)showCost()
 if(tab===5)startCad()
 if(tab===6)start3d()
 if(tab===7)$('#report').onclick=()=>download('diagnostics.txt',job.id+'\n'+$('main pre').textContent)
}
$('#open').innerHTML=icon('folder')+' Open project';$('#help').innerHTML=icon('help')
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}})
browse();recover()
function record(){
 return '<div class="panel"><h2>Equipment record</h2><p>Document the exact machine for this project. Travel and feed constrain the simulation. Zero means unset. Equipment notes do not certify compatibility.</p><div class="fields">'+field('make','Manufacturer')+field('machineModel','Machine model')+field('revision','Board revision')+field('firmware','Firmware version')+field('drives','Motors and drives')+field('limits','Legacy X × Y mm')+field('travelX','X travel mm')+field('travelY','Y travel mm')+field('travelZ','Z travel mm')+field('maxFeed','Max feed mm/min')+field('manual','Manual reference and revision',null,true)+field('maintenance','Maintenance and calibration notes',null,true)+'</div><div class="row"><button onclick="readController()">Inspect GRBL report</button><button onclick="calibration()">Drive calculator</button></div></div>'
}
function playPath(){
 try{const m=motion(job);if(m.passes>1||m.repeats>1||job.side!=='Centre')return toolPreview()}catch(e){toast(e.message);return}
 const svg=$('.drawing svg'),paths=[...svg.querySelectorAll('polyline')]
 if(!paths.length)return
 svg.querySelector('.marker')?.remove()
 const dot=document.createElementNS('http://www.w3.org/2000/svg','circle')
 dot.setAttribute('class','marker');dot.setAttribute('r',Math.min(job.W,job.H)/65);dot.setAttribute('fill','#ec692d');svg.append(dot)
 const t0=performance.now(),dur=Math.min(20000,paths.length*1300)
 function frame(t){
 if(!dot.isConnected)return
 const f=Math.max(0,Math.min(1,(t-t0)/dur))*paths.length,i=Math.min(paths.length-1,Math.floor(f)),path=paths[i]
 const point=path.getPointAtLength(path.getTotalLength()*(f-i))
 dot.setAttribute('cx',point.x);dot.setAttribute('cy',point.y)
 if(f<paths.length)requestAnimationFrame(frame);else dot.remove()
 }
 requestAnimationFrame(frame)
}
