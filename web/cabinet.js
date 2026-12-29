// Low-voltage planning. Wire numbers are assigned by terminal and side,
// independent of the placement of a device or the selected drawing layer.
const cabScope='Offline cabinet study only. No mains, protective circuits, grounding, isolation, cooling, motor phases or verified installation wiring. Do not wire from this drawing.'
const cabRoles=['STEP','DIR','ENABLE','LIMIT','GND']
const cabSources=['step','dir','limit']
function cabKey(p){
 return ebCRC(new TextEncoder().encode(JSON.stringify([p.id,rackKey(p,p.expansion||emptyRack())])))
}
function cabDefault(p){
 const c=p.components?.rows.length===p.axes?cleanComponents(p.components):componentDefaults(p)
 const rows=c.rows.map((r,i)=>({part:r.part,amps:null,step:i,dir:i,limit:i}))
 const v={dc:dcClean(),harness:harnessSettings(),key:cabKey(p),width:600,height:450,railCount:3,gap:12,start:101,
  volts:c.supply||24,capacity:p.carrier?.motorLimit||10,margin:p.carrier?.margin??20,
  pulse:c.width||5,rows,places:[]}
 v.places=cabArrange(v)
 return v
}
function cabParts(v){
 return [
  {id:'PS1',name:'DC supply',detail:v.volts+' V · '+v.capacity+' A',w:105,h:96,kind:'power'},
  {id:'A1',name:'Controller',detail:v.rows.length+' axes',w:120,h:82,kind:'logic'},
  ...v.rows.map((r,i)=>({id:'D'+(i+1),name:'XYZAB'[i]+' drive',detail:r.part==='External pulse drive'?'External':r.part,w:r.part==='External pulse drive'?82:62,h:86,kind:'drive'})),
  ...v.rows.map((r,i)=>({id:'X'+(i+1),name:'XYZAB'[i]+' I/O',detail:'5 ways',w:60,h:60,kind:'terminal'}))].map((a,i)=>{
   const b=v.places[i]
   return b?.w?{...a,w:b.w,h:b.h}:a
  })
}
function cabArrange(v){
 const next=Array(v.railCount).fill(20)
 return cabParts(v).map((part,i)=>{
  let rail=part.kind==='terminal'?v.railCount-1:part.kind==='drive'?1:0
  const order=[rail,...next.map((_,i)=>i).filter(i=>i!==rail)]
  rail=order.find(i=>next[i]+part.w<=v.width-20)??rail
  const x=next[rail]
  next[rail]+=part.w+v.gap
  return {...v.places[i],x,rail}
 })
}
function cabClean(v){
 function num(n,a,b,what,int=false){
  if(!Number.isFinite(n)||int&&!Number.isInteger(n)||n<a||n>b)throw Error('Check '+what+' · '+a+'–'+b+(int?' whole units':''))
  return n
 }
 if(typeof v?.key!=='string'||!/^[a-f0-9]{8}$/.test(v.key)||!Array.isArray(v.rows)||v.rows.length<2||v.rows.length>5||!Array.isArray(v.places)||v.places.length!==2+2*v.rows.length)throw Error('Invalid cabinet profile')
 const {key,width,height,railCount,gap,start,volts,capacity,margin,pulse}=v
 num(width,300,1600,'width',true);num(height,300,1200,'height',true);num(railCount,2,6,'rails',true)
 num(gap,0,80,'planning gap',true);num(start,1,999900,'first wire',true)
 num(volts,1,60,'DC supply');num(capacity,.01,200,'supply amps');num(margin,0,100,'reserve');num(pulse,.01,10000,'STEP time')
 const rows=v.rows.map(r=>{
  if(typeof r?.part!=='string'||!Object.hasOwn(driverParts,r.part))throw Error('Choose a drive for each channel.')
  if(r.amps!==null)num(r.amps,.001,200,'drive DC input current')
  for(const k of cabSources)num(r[k],-1,v.rows.length-1,'terminal assignment',true)
  const {step,dir,limit,amps,part}=r
  return {part,amps,step,dir,limit}
 })
 const places=v.places.map(({x,rail,w,h})=>({...((w===undefined&&h===undefined)?{}:{w:num(w,60,600,'device width',true),h:num(h,60,600,'device height',true)}),x:num(x,0,2000,'offset',true),rail:num(rail,0,railCount-1,'rail',true)}))
 return {dc:dcClean(v.dc),harness:harnessSettings(v.harness),key,width,height,railCount,gap,start,volts,capacity,margin,pulse,rows,places}
}
function cabY(v,rail){return Math.round((rail+.5)*v.height/v.railCount)}
function cabReview(p,raw){
 const v=cabClean(raw)
 if(v.key!==cabKey(p)||v.rows.length!==p.axes)throw Error('Project changed. Reload the cabinet from current equipment and pin settings.')
 const d=checkedDesign(p),issues=[],notes=[],wires=[],terminals=[]
 const parts=cabParts(v).map((part,i)=>{
  const {x,rail}=v.places[i],y=cabY(v,rail)-part.h/2
  return {...part,x,y,rail}
 })
 for(const [i,a] of parts.entries()){
  if(a.x<15||a.y<15||a.x+a.w>v.width-15||a.y+a.h>v.height-15)issues.push(a.id+' enters the 15 mm planning border.')
  for(const b of parts.slice(0,i)){
   if(a.x<b.x+b.w+v.gap&&b.x<a.x+a.w+v.gap&&a.y<b.y+b.h+v.gap&&b.y<a.y+a.h+v.gap)issues.push(a.id+' and '+b.id+' overlap or violate the planning gap.')
  }
 }
 const c=p.components?cleanComponents(p.components):componentDefaults(p)
 if(c.rows.length!==p.axes)throw Error('Update driver and sensor setup for the current axis count.')
 if(c.supply&&c.supply!==v.volts)issues.push('Motor voltage differs from Driver & sensor setup.')
 if(c.width&&c.width!==v.pulse)issues.push('STEP time differs from Driver & sensor setup.')
 if(!p.components)notes.push('No applied driver and sensor profile. Dry-contact examples require review.')
 if(p.layoutPlan?.gantry.some(g=>g!==gantryModes[0]))issues.push('Paired drives require a separate cabinet study. This drawing covers one drive per base axis.')
 if(p.layoutPlan?.head&&p.layoutPlan.head!=='No head'||p.expansion)notes.push('PS1 excludes auxiliary equipment and expansion loads. PS2 only includes applied Machine I/O rows.')
 const known=v.rows.every(r=>r.amps!==null)
 const load=known?v.rows.reduce((a,r)=>a+r.amps,0):null
 const required=known?load*(1+v.margin/100):null
 if(!known)issues.push('Enter each drive’s DC input current. Motor phase current is a different rating.')
 else{
  if(required>v.capacity+1e-9)issues.push('Drive demand plus reserve exceeds PS1 capacity.')
  if(p.carrier?.motor&&Math.abs(p.carrier.motor-load)>.001)issues.push('Total demand differs from the carrier motor load.')
 }
 if(p.carrier?.motorLimit&&p.carrier.motorLimit!==v.capacity)issues.push('PS1 capacity differs from the carrier budget.')
 if(fixedAxisPins(p)&&d.keys.some(k=>grblMap[k]!==d.map[k]))issues.push('Check fixed GRBL assignments in Board studio.')
 for(const [i,r] of v.rows.entries()){
  const a=d.axes[i]
  if(p.components&&c.rows[i].part!==r.part)issues.push(a+' drive differs from the applied component profile.')
  c.rows[i].part=r.part
  for(const k of cabSources){
   const j=r[k]
   if(j!==i)issues.push(a+' '+k.toUpperCase()+(j===-1?' is open.':' uses '+d.axes[j]+'.'))
   if(j>=0&&v.rows.slice(0,i).some(t=>t[k]===j))issues.push('Duplicate '+d.axes[j]+' '+k.toUpperCase()+' connection.')
  }
  for(const [pin,role] of cabRoles.entries()){
   const source=pin<2?r[cabSources[pin]]:i
   const h=source<0?null:d.headers[source+1],pad=h?(h.roles||carrierSignals).indexOf(role):-1
   const net=h?h.nets[pad]:'',mcu=net?d.headers[0].nets.indexOf(net)+1:0
   if(h&&(pad<0||!mcu))throw Error('Missing '+role+' on '+h.ref)
   const from=h?'A1.'+h.ref+'.'+(pad+1):'Open'
   const to=role==='LIMIT'?(r.limit<0?'Open':'S'+(r.limit+1)+'.OUT'):'D'+(i+1)+'.'+role
   const number=v.start+10*i+pin*2,tag='X'+(i+1)+'.'+(pin+1)
   const wire=n=>'W'+String(n).padStart(4,'0')
   const left=h?wire(number):'',right=to==='Open'?'':wire(number+1)
   const status=!left||!right?'Open':source!==i||role==='LIMIT'&&r.limit!==i?'Crossed':'Mapped'
   terminals.push({axis:a,role,tag,from,to,net,mcu,left,right,status})
   if(left)wires.push([left,from,tag+'.A',role,net,status])
   if(right)wires.push([right,tag+'.B',to,role,net,status])
  }
 }
 c.supply=v.volts;c.width=v.pulse
 const review=componentReview(p,c)
 issues.push(...review.issues);notes.push(...review.notes)
 if(p.digitalTwin?.key===dtKey(p)&&v.rows.some((row,i)=>cabSources.some(k=>row[k]!==p.digitalTwin.rows[i]?.[k])))issues.push('Saved twin connections differ. Test the cabinet and apply the twin to synchronize.')
 if(p.boardStudio){
  const b=mbInspect(p)
  issues.push(...b.errors);notes.push(...b.warnings)
 }
 const harness=harnessPlan({v,parts,terminals,wires})
 issues.push(...harness.issues)
 const dc=dcReview(p,v)
 issues.push(...dc.issues)
 if(!p.fieldIO)notes.push('PS2 omitted. Apply a field I/O schedule to include 24 V loads.')
 else notes.push('PS2 uses the applied '+dc.source+' field schedule. Confirm actual device currents and common returns.')
 return {dc,harness,sensors:c.rows.map(t=>t.sensor),v,d,parts,terminals,wires,issues:[...new Set(issues)],notes:[...new Set(notes)],load,required}
}
function cabTwin(p,v){
 const r=cabReview(p,v)
 const t=p.digitalTwin?.key===dtKey(p)?dtClean(p.digitalTwin):dtDefault(p)
 if(t.rows.length!==r.v.rows.length)throw Error('Reset twin settings for this axis count.')
 r.v.rows.forEach(({step,dir,limit},i)=>Object.assign(t.rows[i],{step,dir,limit}))
 return t
}
function cabPlate(r,selected=-1){
 const {v,parts}=r
 const rails=Array.from({length:v.railCount},(_,i)=>{
  const y=cabY(v,i)
  return `<rect x="12" y="${y-17}" width="${v.width-24}" height="34" fill="#c0cdd5" stroke="#8298a7"/><rect x="12" y="${y-10}" width="${v.width-24}" height="20" fill="url(#cabSlot)"/>`
 }).join('')
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${v.width} ${v.height}" font-family="Arial,sans-serif" aria-label="Cabinet backplate in millimetres">
 <defs><pattern id="cabSlot" width="25" height="20" patternUnits="userSpaceOnUse"><rect width="25" height="20" fill="#99aebb"/><rect x="4" y="6" width="16" height="8" rx="4" fill="#e1e9ee"/></pattern></defs>
 <rect x="1" y="1" width="${v.width-2}" height="${v.height-2}" rx="6" fill="#e7eef2" stroke="#96aeba" stroke-width="2"/>
 <rect x="15" y="15" width="${v.width-30}" height="${v.height-30}" fill="none" stroke="#8aa4b2" stroke-dasharray="4 4"/>
 ${rails}
 ${parts.map((a,i)=>{
  const color=({power:'#a35022',logic:'#0b6b66',drive:'#27496b',terminal:'#4a6679'})[a.kind]
  const terminal=a.kind==='terminal',w=a.w,h=a.h
  const contacts=Array.from({length:terminal?5:Math.floor((w-8)/10)},(_,j)=>{
   const x=terminal?8+j*11:9+j*10
   return `<circle cx="${x}" cy="8" r="3" fill="#b1c6cd"/><circle cx="${x}" cy="${h-8}" r="3" fill="#b1c6cd"/>`
  }).join('')
  return `<g data-device="${i}" role="button" tabindex="0" aria-label="${a.id} ${a.name}" transform="translate(${a.x} ${a.y})">
   <rect width="${w}" height="${h}" rx="4" fill="${color}" stroke="${i===selected?'#e99e31':'#143249'}" stroke-width="${i===selected?3:1}"/>
   ${contacts}
   <g text-anchor="middle" fill="white"><text x="${w/2}" y="${h/2-4}" font-size="13" font-weight="bold">${a.id}</text>
   <text x="${w/2}" y="${h/2+9}" font-size="9">${a.name}</text>
   ${terminal?'':'<text x="'+w/2+'" y="'+(h/2+21)+'" font-size="9" fill="#dbe6eb">'+esc(a.detail)+'</text>'}</g></g>`
 }).join('')}
 <text x="20" y="${v.height-4}" font-size="10" fill="#355365">${v.width} × ${v.height} mm · CONCEPT ONLY</text></svg>`
}
function cabDrawing(r,only=-1){
 const axes=r.d.axes.map((a,i)=>i).filter(i=>only<0||only===i)
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 ${axes.length*225+65}" font-family="Arial,sans-serif" font-size="13">
 <rect width="100%" height="100%" fill="#f3f7fa"/><g fill="#294862">
 <text x="20" y="24" font-weight="bold">A1 · ${esc(r.d.name)}</text><text x="342" y="24">Terminals</text><text x="580" y="24">Field interfaces</text>
 ${axes.map((i,j)=>`<g transform="translate(0 ${38+j*225})">
 <rect x="10" y="0" width="740" height="214" rx="8" fill="white" stroke="#ccdce4"/>
 <text x="24" y="22" font-weight="bold">${r.d.axes[i]} axis · ${esc(r.v.rows[i].part)}</text>
 ${r.terminals.slice(5*i,5*i+5).map((t,k)=>{
  const y=49+k*36,ink=t.status!=='Mapped'?'#b9411a':t.role==='LIMIT'?'#995e16':'#087970'
  const lead=(x,width,number)=>`<path d="M${x} ${y}h${width}" stroke="${ink}" stroke-width="2" ${number?'':'stroke-dasharray="4 5"'}/><text x="${x+width/2}" y="${y-5}" text-anchor="middle" fill="${ink}">${number||'OPEN'}</text>`
  return `<text x="24" y="${y+4}">${t.from} · ${esc(t.net||t.role)}</text>${lead(220,120,t.left)}
  <rect x="340" y="${y-13}" width="80" height="26" rx="4" fill="${ink}"/>
  <text x="380" y="${y+4}" fill="white" text-anchor="middle">${t.tag}</text>${lead(420,135,t.right)}
  <text x="568" y="${y+4}">${t.to} · ${t.status}</text>`
 }).join('')}</g>`).join('')}
 <text x="20" y="${axes.length*225+54}" font-size="12">Signal study only · Reference and isolation require separate review · No power wiring</text></g></svg>`
}
function cabBom(r){
 const items=new Map()
 function add(item,ref){
  if(!items.has(item))items.set(item,[])
  items.get(item).push(ref)
 }
 add(r.d.name+' · controller interface','A1')
 add('DC supply · '+r.v.volts+' V · '+r.v.capacity+' A','PS1')
 add('Backplate · '+r.v.width+' × '+r.v.height+' mm','BP1')
 for(let i=0;i<r.v.railCount;i++)add('Rail · '+(r.v.width-24)+' mm','R'+(i+1))
 r.v.rows.forEach((row,i)=>{
  const footprint=r.parts[i+2]
  add(row.part+' · drive assembly · '+footprint.w+' × '+footprint.h+' mm','D'+(i+1))
  add('Five-position terminal group','X'+(i+1))
  add(r.sensors[i]+' · field input','S'+(i+1))
 })
 return [...items].map(([part,refs])=>[part,refs.length,refs.join(' / ')])
}
function cabLabels(r){
 const labels=r.wires.flatMap(([id,a,b])=>[[id,a],[id,b]])
 const height=Math.ceil(labels.length/4)*46+40
 return `<svg xmlns="http://www.w3.org/2000/svg" width="200mm" height="${height/4}mm" viewBox="0 0 800 ${height}" font-family="Arial,sans-serif">
 <text x="4" y="18" font-size="12">Signal labels · review only · ${r.d.name}</text>
 ${labels.map(([id,end],i)=>`<g transform="translate(${i%4*200} ${28+46*Math.floor(i/4)})">
 <rect x="1" y="1" width="196" height="42" fill="#fff" stroke="#97a5b2" stroke-dasharray="3 2"/>
 <text x="8" y="27" font-size="16" font-weight="bold">${id}</text>
 <text x="92" y="27" font-size="14">${end}</text></g>`).join('')}</svg>`
}
function cabFiles(p,raw){
 const r=cabReview(p,raw)
 return {...dcFiles(r.dc),...harnessFiles(r),'Labels.svg':cabLabels(r),'Backplate.svg':cabPlate(r),'Signal-plan.svg':cabDrawing(r),
  'Terminals.csv':csvTable([['Terminal','Axis','Role','Source','J1 pad','Net','Wire A','Wire B','Field','Status'],...r.terminals.map(t=>[t.tag,t.axis,t.role,t.from,t.mcu||'',t.net,t.left,t.right,t.to,t.status])]),
  'Wires.csv':csvTable([['Wire','From','To','Role','Net','Status'],...r.wires]),
  'Labels.csv':csvTable([['Wire','End','Endpoint'],...r.wires.flatMap(([id,a,b])=>[[id,1,a],[id,2,b]])]),
  'Parts.csv':csvTable([['Planning item','Quantity','References'],...cabBom(r)]),
  'Placement.csv':csvTable([['Ref','Name','Rail','X mm','Y mm','Width mm','Height mm'],...r.parts.map(a=>[a.id,a.name,a.rail+1,a.x,a.y,a.w,a.h])]),
  'Review.json':JSON.stringify({scope:cabScope,project:p.name,board:p.board,config:r.v,loadA:r.load,requiredA:r.required,issues:r.issues,notes:r.notes},null,2),
  'Readme.txt':[cabScope,harnessScope,dcScope,
   'DC drop uses 2 × one-way length × 0.0175 × current / area for copper at 20 °C. No shared feeders, transients, heat or contact losses. Reserve applies to supply totals only.',
   'XM and XF are conceptual pairs in schedule order. PS2 uses field device load equivalents only. IO: references the field signal table. Recheck numbering after changes. Field blocks are excluded from backplate and harness geometry.',
   'Field source: '+r.dc.source,'PS1 is a motor DC supply estimate. Equipment footprints are illustrative. Verify actual parts, mounting, separation and access independently.',
   'Terminal sides A and B identify separate leads. Blank wire numbers indicate missing leads. S references are field interfaces. GND is a signal reference, not protective earth.',
   'Open findings',...r.issues,'Review notes',...r.notes].join('\r\n')}
}
function cabView(){
 return `<div class="spread"><h2>Electrical cabinet</h2><div class="row">
 <button id="cabReset">Reload project settings</button><button id="cabZip">Cabinet ZIP</button>
 <button id="cabApply">Apply cabinet</button><button class="primary" id="cabTwin">Apply and test in twin</button></div></div>
 <p>${cabScope}</p>
 <div class="cabGrid"><div>
 <div class="panel"><div class="spread"><h3>Backplate</h3><button id="cabAuto">Auto arrange</button></div>
 <div id="cabSize" class="fields"></div><label>Selected device<select id="cabDevice"></select></label>
 <div id="cabPlace" class="fields"></div><p>Drag devices between rails. Positions use millimetres from the left edge. Check the example footprints against device drawings.</p></div>
 <div class="panel"><h3>PS1 · Drive supply</h3><label>DC supply example<select id="cabPreset">
 <option value="">Custom ratings</option><option>12 V · 5 A</option><option>24 V · 5 A</option><option>24 V · 10 A</option><option>36 V · 10 A</option><option>48 V · 10 A</option></select></label>
 <div id="cabPower" class="fields"></div><p id="cabBudget"></p></div>
 <div class="panel"><h3>Drive and signal assignment</h3><label>Axis<select id="cabAxis"></select></label>
 <div id="cabDrive" class="fields"></div><p>Use drive DC input current from equipment records. Cabinet selections are planning alternatives. They leave Board studio unchanged.</p></div></div>
 <div><div class="panel"><div class="spread"><div class="row" id="cabLayers"><button>Layout</button><button>Signal plan</button><button>Wires</button><button>Parts</button><button>Harness</button><button>Lengths</button><button>Continuity</button><button>Ends</button><button>DC distribution</button></div>
 <span id="cabCount"></span></div>
 <div id="cabHarness" hidden><h3>Signal harness</h3><div class="fields" id="cabDucts"></div>
 <label id="cabTraceLabel">Trace wire<select id="cabTrace"></select></label>
 <p id="cabStats"></p><p>${harnessScope}</p></div>
 <div id="cabDC" hidden>
 <h3>DC distribution</h3><p>${dcScope}</p>
 <div id="cabRatings" class="fields"></div>
 <div id="cabRails"></div>
 <label>Diagram<select id="cabFocus"></select></label>
 <p id="cabField"></p>
 <details><summary>Calculation and exclusions</summary>
 <p>Each load uses a separate two-wire copper estimate at 20 °C. Drop in volts = 2 × one-way metres × 0.0175 × amps / mm². Reserve applies to supply totals only. No shared feeders, contact losses, transients, heat or conductor ampacity checks. Block positions follow row order and are excluded from backplate geometry.</p></details>
 </div>
 <div id="cabError" role="alert" class="bad"></div><div id="cabCanvas"></div><p id="cabCaption"></p></div>
 <div class="panel"><h3>Design review</h3><div id="cabReview" role="status"></div>
 <p>The twin receives only STEP, DIR and LIMIT assignments. It does not simulate supply capacity, protection or heat. Apply the twin separately to retain its settings.</p></div>
 </div></div>`
}
function startCabinet(){
 const p=job,el=k=>$('#cab'+k),axes=[...'XYZAB'.slice(0,p.axes)]
 let v=p.cabinet?cabClean(p.cabinet):cabDefault(p),index=0,axis=0,layer=0,report
 const options=items=>items.map((x,i)=>'<option value="'+i+'">'+esc(x)+'</option>').join('')
 const canvas=el('Canvas')
 function fields(id,obj,defs){
  const box=el(id)
  box.innerHTML=defs.map(([k,name,values])=>'<label>'+name+(values?'<select aria-label="'+esc(name)+'">'+options(values)+'</select>':'<input type="number" step="any" id="cab_'+k+'">')+'</label>').join('')
  defs.forEach(([k,name,values],i)=>{
   const x=box.children[i].firstElementChild
   if(values)x.selectedIndex=values.indexOf(obj[k])
   else x.value=obj[k]??''
   x.oninput=()=>{
    obj[k]=values?values[x.selectedIndex]:x.value===''&&k==='amps'?null:x.valueAsNumber
    if(k==='volts'||k==='capacity')el('Preset').selectedIndex=0
    if(k==='railCount'&&Number.isInteger(v.railCount)&&v.railCount>=2&&v.railCount<=6){
     v.places.forEach(t=>t.rail=Math.min(t.rail,v.railCount-1))
     place()
    }
    refresh()
   }
  })
 }
 function place(){
  el('Device').value=index
  const count=Number.isInteger(v.railCount)&&v.railCount>=2&&v.railCount<=6?v.railCount:3
  const box=el('Place'),part=v.places[index]
  box.innerHTML='<label>Rail<select id="cabRail">'+options(Array.from({length:count},(_,i)=>'R'+(i+1)))+'</select></label><label>Left · mm<input id="cabOffset" type="number"></label>'
  const dims=cabParts(v)[index]
  box.insertAdjacentHTML('beforeend','<label>Device W · mm<input type="number" id="cabW"></label><label>Device H · mm<input type="number" id="cabH"></label>')
  el('W').value=dims.w;el('H').value=dims.h
  el('W').oninput=el('H').oninput=()=>{
   part.w=el('W').valueAsNumber;part.h=el('H').valueAsNumber;refresh()
  }
  el('Rail').value=part.rail;el('Offset').value=part.x
  el('Rail').onchange=e=>{part.rail=+e.target.value;refresh()}
  el('Offset').oninput=e=>{part.x=e.target.valueAsNumber;refresh()}
 }
 function drive(){
  el('Axis').value=axis
  const row=v.rows[axis],choices=[-1,...v.rows.map((_,i)=>i)]
  fields('Drive',row,[['part','Driver module',Object.keys(driverParts)],['amps','DC input · A'],['step','STEP source',choices],['dir','DIR source',choices],['limit','Limit sensor',choices]])
  for(const x of Array.from(el('Drive').querySelectorAll('select')).slice(1)){
   for(const [i,opt] of Array.from(x.options).entries())opt.textContent=i?'XYZAB'[i-1]:'Open'
  }
 }
 function select(i){
  index=i
  if(index>=2){axis=(index-2)%v.rows.length;drive()}
  place();refresh()
 }
 function table(head,rows){
  return '<div class="cabTable"><table><thead><tr>'+head.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(t=>'<td>'+esc(t)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 }
 function refresh(){
  report=null
  el('Harness').hidden=layer<4||layer===8
  el('DC').hidden=layer!==8
  el('Rails').replaceChildren()
  el('TraceLabel').style.display=layer===4?'':'none'
  el('Stats').textContent='' 
  const controls=['Apply','Twin','Zip']
  controls.forEach(k=>el(k).disabled=true)
  for(const k of ['Error','Count','Caption','Review','Canvas','Budget'])el(k).textContent=''
  Array.from(el('Layers').children).forEach((b,i)=>b.className=i===layer?'primary':'')
  try{
   const r=cabReview(p,v)
   report=r
   const m=r.harness,trace=el('Trace'),prev=trace.value
   trace.innerHTML='<option value="">All wires</option>'+m.leads.map(l=>'<option value="'+l.id+'">'+esc(l.id+' · '+l.from+' → '+l.to+' · '+l.estimate+' mm · '+l.state)+'</option>').join('')
   trace.value=m.leads.some(l=>l.id===prev)?prev:''
   el('Stats').textContent=m.linked+' / '+m.checks.length+' linked · '+m.total+' mm estimated · '+m.ends.filter(e=>e[2]==='Ferrule').length+' proposed ferrules · '+m.ducts.map(q=>q.id+' × '+q.leads.length).join(' · ')
   el('Count').textContent=r.parts.length+' devices · '+r.wires.length+' wires'
   el('Budget').textContent=r.required===null?'Missing one or more drive loads.':fmt(r.load)+' A load · '+fmt(r.required)+' A with margin · '+fmt(r.required*v.volts)+' W required'
   el('Budget').className=r.required===null||r.required>v.capacity?'bad':''
   if(layer===8){
    const d=r.dc,focus=el('Focus').value
    el('Rails').innerHTML=d.rails.map(a=>'<div class="'+(a.state==='Within budget'?'':'bad')+'"><b>'+a.id+' · '+a.volts+' V · '+a.state+'</b><br>'+dcValue(a.load)+' A load · '+dcValue(a.required)+' A with reserve / '+a.capacity+' A</div>').join('')
    el('Field').textContent=d.source==='none'?'PS2 omitted. Apply a field I/O schedule for the 24 V study.':'PS2 · '+d.source+' schedule. IO references signal terminals. XF pairs represent load estimates only.'
    const rows=dcRows(d),leads=dcLeads(d)
    canvas.innerHTML='<div class="dcSheet">'+dcDiagram(d,focus)+'</div><h3>Branch schedule</h3>'+table(rows[0],rows.slice(1).filter(r=>!focus||r[0]===focus))+'<details><summary>DC lead estimates</summary>'+table(leads[0],leads.slice(1).filter(r=>!focus||r[1]===focus))+'</details><h3>All distribution parts</h3>'+table(['Group','Description','Qty','Scope'],d.parts)
   }else canvas.innerHTML=layer===0?cabPlate(r,index):layer===1?cabDrawing(r,axis):layer===2?
    table(['Wire','From','To','Role','Net','Status'],r.wires):
    layer===3?table(['Planning item','Qty','References'],cabBom(r)):
    layer===4?harnessDrawing(r,trace.value):
    layer===5?table(harnessRows(m)[0],harnessRows(m).slice(1)):
    layer===6?table(['Terminal','Signal','Source','A lead','B lead','Target','Virtual link'],m.checks):
    table(['Wire','Endpoint','Proposed termination'],m.ends)
   el('Caption').textContent=[
    'Orange outline · '+r.parts[index].id+' · '+r.parts[index].w+' × '+r.parts[index].h+' mm · 15 mm planning border',
    axes[axis]+' axis · Select an axis to inspect another terminal group. The ZIP contains the complete plan.',
    'Each terminal receives separate A and B lead numbers. Open leads keep their numbers reserved.',
    'Concept quantities only. Verify actual modules and mounting hardware.',
    'Teal paths are linked. Orange marks a finding. Paths may coincide. Select a wire to isolate it. Duct counts use whole runs.',
    'Path plus slack and one tail per internal endpoint, rounded up per lead. External sensor lengths excluded.',
    'Each virtual link follows both numbered leads through the terminal. Check duplicate endpoints before an axis trial.',
    'End choices apply to terminal blocks only. Confirm actual contact types independently. Print Assembly.html from Cabinet ZIP.',
    'Branch limits are separate from rail capacity. Review both before exporting Cabinet ZIP.'
   ][layer]
   const list=arr=>'<ul>'+arr.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>'
   el('Review').innerHTML='<strong class="'+(r.issues.length?'bad':'')+'">'+r.issues.length+' open findings</strong>'+list(r.issues)+'<details><summary>'+r.notes.length+' engineering notes</summary>'+list(r.notes)+'</details>'
   controls.forEach(k=>el(k).disabled=false)
  }catch(e){el('Error').textContent=e.message}
 }
 function init(){
  index=axis=layer=0
  el('Preset').selectedIndex=0
  el('Device').innerHTML=options(cabParts(v).map(a=>a.id+' · '+a.name))
  el('Axis').innerHTML=options([...'XYZAB'.slice(0,v.rows.length)])
  fields('Size',v,[['width','Width · mm'],['height','Height · mm'],['railCount','Rail count'],['gap','Gap · mm'],['start','First wire no.']])
  fields('Ducts',v.harness,[['side','Trunk side',['Right','Left']],['duct','Duct width · mm'],['offset','Centre offset · mm'],['limit','Lead limit per duct'],['slack','Slack · %'],['tail','Tail per end · mm'],['end','Terminal ends',['Unspecified','Ferrule','Bare end']]])
  el('Trace').onchange=refresh
  fields('Ratings',v.dc,[['style','Terminal type',['Spring clamp','Screw clamp']],['ways','Pairs per block',dcWays],['terminal','Per terminal · A'],['drop','Drop target · %'],['motorM','Drive run · m'],['motorArea','Drive copper · mm²',dcAreas],['fieldM','Field run · m'],['fieldArea','Field copper · mm²',dcAreas]])
  el('Focus').innerHTML='<option value="">All branches</option><option>PS1</option>'+(p.fieldIO?'<option>PS2</option>':'')
  el('Focus').onchange=refresh
  fields('Power',v,[['volts','Motor rail · V'],['capacity','Capacity · A'],['margin','Reserve · %'],['pulse','STEP high · µs']])
  place();drive();refresh()
 }
 el('Device').onchange=e=>select(+e.target.value)
 el('Axis').onchange=e=>select(+e.target.value+2)
 el('Preset').onchange=e=>{
  const pair=[[12,5],[24,5],[24,10],[36,10],[48,10]][e.target.selectedIndex-1]
  if(!pair)return
  v.volts=pair[0];v.capacity=pair[1]
  el('_volts').value=v.volts;el('_capacity').value=v.capacity;refresh()
 }
 el('Auto').onclick=()=>safe(()=>{cabClean(v);v.places=cabArrange(v);place();refresh()})
 el('Reset').onclick=()=>{v=cabDefault(p);init()}
 Array.from(el('Layers').children).forEach((b,i)=>b.onclick=()=>{layer=i;refresh()})
 canvas.onkeydown=e=>{
  if(e.target.hasAttribute('data-device')&&['Enter',' '].includes(e.key)){e.preventDefault();select(+e.target.dataset.device)}
 }
 canvas.onpointerdown=e=>{
  const g=e.target.closest('[data-device]')
  if(!g||!report||e.button!==0)return
  e.preventDefault()
  const i=+g.dataset.device,a=report.parts[i],svg=g.ownerSVGElement,inv=svg.getScreenCTM().inverse()
  const point=ev=>new DOMPoint(ev.clientX,ev.clientY).matrixTransform(inv)
  const start=point(e)
  let x=a.x,rail=a.rail
  canvas.setPointerCapture(e.pointerId)
  canvas.onpointermove=ev=>{
   const pos=point(ev)
   x=Math.round(Math.max(0,Math.min(v.width-a.w,a.x+pos.x-start.x)))
   rail=Math.max(0,Math.min(v.railCount-1,Math.floor(pos.y*v.railCount/v.height)))
   g.setAttribute('transform','translate('+x+' '+(cabY(v,rail)-a.h/2)+')')
  }
  canvas.onpointerup=canvas.onpointercancel=ev=>{
   canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=null
   if(ev.type==='pointerup')v.places[i]={...v.places[i],x,rail}
   select(i)
  }
 }
 el('Zip').onclick=()=>safe(()=>download('Omega-cabinet.zip',engineeringZip(cabFiles(p,v)),'application/zip'))
 function apply(test){
  cabReview(p,v)
  const trial=test?cabTwin(p,v):null
  job=validate({...p,cabinet:cabClean(v)})
  markDirty()
  if(test){tab=36;editor({cabinetTrial:trial});scrollTo(0,0)}
  else toast('Cabinet applied. Save the project.')
 }
 el('Apply').onclick=()=>safe(()=>apply(false))
 el('Twin').onclick=()=>safe(()=>apply(true))
 init()
}
