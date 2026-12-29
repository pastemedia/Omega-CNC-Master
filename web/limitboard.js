// A separate, passive two-layer study. No motor power, safety circuit or active field inputs.
const lbFilterScope='Dry contacts only. External pull-ups assume MCU pull-ups are off. Verify the package, rail, cable, protection and thresholds independently. Do not fabricate, connect or use for safety functions.'
const lbFilterFields={
 pull:['Pull-up · Ω',100,1000000,4700],series:['Series · Ω',10,100000,470],cap:['Capacitor · nF',.1,10000,100],
 leakage:['Leakage sink · µA',0,1000,5],budget:['Time limit · µs',1,1000000,1000]
}
const lbFilterCommon={
 rt:['R tolerance · ±%',0,20,5],ct:['C tolerance · ±%',0,50,10],vil:['VIL · % rail',1,99,30],vih:['VIH · % rail',1,99,70],
 current:['Contact peak · mA',.1,1000,20],power:['Resistor rating · W',.001,10,.125]
}
function lbFilterDefaults(n){
 const values=set=>Object.fromEntries(Object.entries(set).map(([key,a])=>[key,a[3]]))
 return {...values(lbFilterCommon),rows:Array.from({length:n},(_,slot)=>({slot,...values(lbFilterFields)}))}
}
function lbFilterClean(v,n){
 const read=(x,set)=>Object.fromEntries(Object.entries(set).map(([key,[label,min,max]])=>{
  const a=x?.[key]
  if(!Number.isFinite(a)||a<min||a>max)throw Error(label+' · enter '+min+' to '+max)
  return [key,a]
 }))
 const common=read(v,lbFilterCommon)
 if(common.vil>=common.vih)throw Error('VIL must be below VIH.')
 if(!Array.isArray(v.rows)||v.rows.length!==n||new Set(v.rows.map(r=>r?.slot)).size!==n)throw Error('Use one distinct slot per axis.')
 const rows=v.rows.map(r=>{
  if(!Number.isInteger(r?.slot)||r.slot<0||r.slot>=n)throw Error('Invalid filter placement.')
  return {slot:r.slot,...read(r,lbFilterFields)}
 })
 return {...common,rows}
}
function lbFilterReview(p,raw=p.boardStudio.filterBoard){
 const v=lbFilterClean(raw,p.axes),d=checkedDesign(p),volts=d.volts,contacts=bxContacts(d)
 const issues=[],lo=volts*v.vil/100,hi=volts*v.vih/100,t=v.rt/100
 if(p.boardStudio.fieldLoop)issues.push('An isolated field loop is also present. Treat these as separate alternatives.')
 if(p.boardStudio.logic!==null&&p.boardStudio.logic!==volts)issues.push('Logic rail differs from the processor profile.')
 const rows=v.rows.map((a,i)=>{
  const axis=d.axes[i],signal=contacts.find(c=>c.axis===axis&&c.role==='LIMIT'),part=p.components.rows[i]
  const warn=s=>issues.push(axis+' · '+s)
  if(part.sensor!==limitParts[0]||part.input!==inputParts[0])warn('Use a dry contact with a board pull-up. Driven sensors need a separate interface.')
  const pMin=a.pull*(1-t),pMax=a.pull*(1+t),sMin=a.series*(1-t),sMax=a.series*(1+t),c=a.cap*(1+v.ct/100)/1000
  // Bound the release from 0 V and the closure from the rail using independent worst-case RC and DC limits.
  const high=volts-pMax*a.leakage/1e6,low=volts*sMax/(pMin+sMax)
  const rise=high>hi?pMax*c*Math.log(high/(high-hi)):null
  const fall=low<lo?pMax*sMax/(pMax+sMax)*c*Math.log((volts-low)/(lo-low)):null
  const peak=1000*volts/sMin,load=1000*volts/(pMin+sMin)+a.leakage/1000
  const ceiling=rise===null||fall===null?null:a.cap*a.budget/Math.max(rise,fall)
  const watts=volts**2/pMin
  if(rise===null)warn('No guaranteed high on release.')
  if(fall===null)warn('No guaranteed low on closure.')
  if(rise>a.budget||fall>a.budget)warn('Filter delay exceeds the time limit.')
  if(peak>v.current)warn('Initial capacitor discharge exceeds the contact rating.')
  if(watts>v.power||load**2*sMax/1e6>v.power)warn('Review steady resistor dissipation.')
  return {axis,slot:a.slot,pin:signal.pin,terminal:signal.ref+'.'+signal.pad,net:signal.net,ceiling,high,low,rise,fall,peak,load,watts}
 })
 const load=rows.reduce((s,r)=>s+r.load,0)
 const c=p.carrier,required=c.logic===null?null:(c.logic+load/1000)*(1+c.margin/100)
 if(required===null||!c.logicLimit)issues.push('Enter the base logic load and supply capacity to check the added current.')
 else if(required>c.logicLimit)issues.push('Logic load plus filters and reserve exceeds capacity.')
 return {v,volts,rows,issues,load,required,incompatible:p.components.rows.some(a=>a.sensor!==limitParts[0]||a.input!==inputParts[0]),scope:lbFilterScope}
}
function lbFilterLayout(r){
 const headers=[],tracks=[],nets=['VLOGIC','GND'],width=20*r.rows.length+10
 function part(ref,value,x,y,n1,n2,sx,sy,pitch=2.54){
  const id=ref[0]==='R'?'Axial_762':ref[0]==='C'?'Radial_254':'Header_2'
  headers.push({ref,value,nets:[n1,n2],x,y,sx,sy,pitch,footprint:'Omega:'+id,labelAt:ref[0]==='R'?'2.5 3.81':'0 -2.6'})
 }
 function line(net,x,y,u,w){
  tracks.push({net,x,y,u,w,layer:net==='GND'?'B.Cu':'F.Cu'})
 }
 part('J1','Logic supply',10,12,'VLOGIC','GND',24.13,27.94)
 line('GND',10,14.54,10,26.54)
 for(let j=0;j<r.rows.length;j++){
  const i=r.v.rows.findIndex(a=>a.slot===j),a=r.v.rows[i],b=r.rows[i]
  const x=20+20*j,sx=24.13+j*50.8,n=b.net,sw=b.axis+'_SW'
  nets.push(n,sw)
  part('R'+(2*i+1),a.pull+'R',x,12,'VLOGIC',n,sx,50.8,7.62)
  part('J'+(2*i+2),b.axis+' MCU',x-6,24,n,'GND',sx,76.2)
  part('C'+(i+1),a.cap+'nF',x+6,24,n,'GND',sx,101.6)
  part('R'+(2*i+2),a.series+'R',x,24,n,sw,sx,127,7.62)
  part('J'+(2*i+3),b.axis+' contact',x,36,sw,'GND',sx,152.4)
  line('VLOGIC',j?x-20:10,12,x,12)
  line(n,x,19.62,x,24);line(n,x-6,24,x,24);line(n,x,24,x+6,24)
  line(sw,x,31.62,x,36)
  line('GND',j?x-14:10,26.54,x-6,26.54);line('GND',x-6,26.54,x+6,26.54)
  line('GND',x+6,26.54,x+6,38.54);line('GND',x+6,38.54,x,38.54)
 }
 return {headers,tracks,nets,carrier:{width,height:39,holes:[]}}
}
function lbFilterFiles(p){
 const r=lbFilterReview(p),d=lbFilterLayout(r)
 const sch=omegaSchematic(d,false).replaceAll('(project "OmegaCarrier"','(project "Limits"')
 const ids=new Map(Array.from(sch.matchAll(/\(symbol \(lib_id "Omega:(\w+)"\)[^\n]*?\(uuid ([0-9a-f-]+)\)/g),m=>[m[1],m[2]]))
 if(ids.size!==d.headers.length)throw Error('Missing schematic links.')
 const pcb=omegaPCB(d,d.nets,false).replace(/\(fp_text reference "(\w+)"/g,(token,ref)=>'(path "/'+ids.get(ref)+'") (sheetname "") (sheetfile "Limits.kicad_sch") '+token)
 const lines=d.tracks.map(t=>'(segment (start '+t.x+' '+t.y+') (end '+t.u+' '+t.w+') (width 0.3) (layer "'+t.layer+'") (net '+(1+d.nets.indexOf(t.net))+'))')
 const common={'Placement.svg':lbFilterSVG(r),'Study.json':JSON.stringify(r,null,2),'Review.txt':[lbFilterScope,'Passive two-pin symbols and generic footprints. Confirm packages and run independent ERC and DRC. Each axis needs an independent ground return review. Example values only.',...r.issues].join('\n')}
 if(r.incompatible)return {...common,'Hold.txt':'KiCad files withheld. Select dry contacts and board pull-ups for every channel.'}
 return {...common,'Limits.kicad_sch':sch,'Limits.kicad_pro':'{}','Limits.kicad_pcb':pcb.slice(0,-1)+lines.join('\n')+'\n)',
  'Omega.kicad_sym':omegaSchematic(d,true),...omegaPCB(d,d.nets,true),
  'fp-lib-table':'(fp_lib_table (version 7) (lib (name "Omega")(type "KiCad")(uri "${KIPRJMOD}/Omega.pretty")(options "")(descr "Filter study")))',
  'sym-lib-table':'(sym_lib_table (version 7) (lib (name "Omega")(type "KiCad")(uri "${KIPRJMOD}/Omega.kicad_sym")(options "")(descr "Filter study")))',
  'Parts.csv':csvTable([['Ref','Value','Footprint','X mm','Y mm','Pad 1','Pad 2'],...d.headers.map(h=>[h.ref,h.value,h.footprint,h.x,h.y,...h.nets])]),
  'Limits.csv':csvTable([['Axis','Slot','Pin','Carrier','Filter MCU header','Filter contact header','High V','Low V','Rise us','Fall us','Peak mA','Closed mA','Delay ceiling nF'],...r.rows.map((b,i)=>[b.axis,b.slot+1,b.pin,b.terminal,'J'+(2*i+2),'J'+(2*i+3),b.high,b.low,b.rise??'No crossing',b.fall??'No crossing',b.peak,b.load,b.ceiling??'No crossing'])])}
}
function lbFilterSVG(r,selected=-1){
 const d=lbFilterLayout(r),w=d.carrier.width
 const tracks=d.tracks.map(t=>'<line x1="'+t.x+'" y1="'+t.y+'" x2="'+t.u+'" y2="'+t.w+'" stroke="'+(t.layer==='F.Cu'?'#edae5e':'#6ac8ed')+'" stroke-width=".47"/>').join('')
 const parts=d.headers.map(h=>{
  const color=h.ref[0]==='C'?'#94c4f1':h.ref[0]==='R'?'#f3d196':'#f5faf6'
  return '<g transform="translate('+h.x+' '+h.y+')"><title>'+h.ref+' · '+esc(h.value)+'</title><rect x="-1.6" y="-1.5" width="3.2" height="'+(h.pitch+3)+'" rx=".7" stroke="'+color+'" stroke-width=".2" fill="#103735"/>'+
   [0,h.pitch].map(y=>'<circle cy="'+y+'" r=".8" stroke="#e8bd66" stroke-width=".4" fill="#0d2322"/>').join('')+
   '<text x="2" y="2.2" fill="'+color+'">'+h.ref+'</text></g>'
 }).join('')
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 4 '+(w+2)+' 41" font-family="sans-serif" font-size="1.4" fill="white"><rect x="5" y="5" width="'+w+'" height="39" rx="1.6" fill="#123f3b"/>'+tracks+parts+
  r.rows.map((b,i)=>'<g data-channel="'+i+'" style="cursor:pointer"><rect x="'+(11+b.slot*20)+'" y="5.6" width="19" height="37.8" rx="1" fill="transparent" stroke="'+(i===selected?'#ffdc83':'#3c7772')+'" stroke-width=".25"/><text x="'+(20+b.slot*20)+'" y="9" text-anchor="middle" font-weight="bold" font-size="2">'+b.axis+' · '+esc(b.pin)+'</text><text x="'+(20+b.slot*20)+'" y="42" text-anchor="middle">'+esc(b.terminal)+' · SLOT '+(1+b.slot)+'</text></g>').join('')+'</svg>'
}
function lbFilterEditor(get,inspect){
 const el=k=>document.getElementById('lf'+k),panel=el('Panel')
 const model=()=>get().boardStudio.filterBoard
 let axis=0,drag=null
 const supply={logic:['Base logic · A',0,10000],logicLimit:['Capacity · A',0,10000],margin:['Reserve · %',0,100]}
 function inputs(fields){
  return '<div class="bxFields">'+Object.entries(fields).map(([key,[label,min,max]])=>'<label>'+label+'<input id="lf'+key+'" type="number" min="'+min+'" max="'+max+'" step="any"></label>').join('')+'</div>'
 }
 panel.innerHTML=`<div class="spread"><h3>Passive limit board · dry contacts</h3><div class="row"><button id="lfRemove">Remove filter board</button><button id="lfZip">Filter board ZIP</button></div></div>
 <div class="lfGrid"><div><div class="bxFields"><label>Axis<select id="lfAxis"></select></label><label>Physical slot<select id="lfSlot"></select></label></div>
 <h3>Channel values</h3>${inputs(lbFilterFields)}<button id="lfCopy">Copy values to all axes</button>
 <h3>Shared limits</h3>${inputs(lbFilterCommon)}<h3>Logic supply</h3>${inputs(supply)}</div>
 <div><div id="lfArt"></div><p>Choose an axis or drag a column onto another to swap slots. Gold shows front copper and blue shows back copper. The carrier pin map stays unchanged.</p>
 <div id="lfResult" role="status"></div></div></div>
 <p>${lbFilterScope} Values start as examples. Use design and save the project to keep edits.</p>`
 function refresh(){
  if(panel.hidden)return
  el('Zip').disabled=true
  try{
   const p=get(),r=lbFilterReview(p),b=r.rows[axis],a=r.v.rows[axis]
   el('Art').innerHTML=lbFilterSVG(r,axis)
   const us=x=>x===null?'No crossing':fmt(x)
   el('Result').innerHTML='<div class="swInfo"><b>'+b.axis+' · '+esc(b.pin)+' → Carrier '+b.terminal+' → Filter J'+(axis*2+2)+'.1</b><p>'+r.volts+' V via R'+(2*axis+1)+' ('+a.pull+' Ω) to the input. C'+(axis+1)+' ('+a.cap+' nF) to ground. R'+(2*axis+2)+' ('+a.series+' Ω) to filter contact J'+(axis*2+3)+'.1.</p><p>'+(b.ceiling===null?'Review logic thresholds before choosing capacitance.':'Delay limit at '+a.budget+' µs · up to '+fmt(b.ceiling)+' nF nominal. Check switch bounce separately.')+'</p></div>'+
    assistTable(['Axis','Slot','High V','Low V','Rise µs','Fall µs','Peak mA'],r.rows.map(x=>[x.axis,x.slot+1,fmt(x.high),fmt(x.low),us(x.rise),us(x.fall),fmt(x.peak)]))+
    '<p>All contacts closed · '+fmt(r.load)+' mA added. '+(r.required===null?'Base logic demand unknown.':'Total with reserve · '+fmt(r.required*1000)+' mA.')+'</p>'+
    (r.issues.length?'<div class="bad">'+r.issues.map(esc).join('<br>')+'</div>':'No conflicts in the modeled values. Independent review required.')
   el('Zip').textContent=r.incompatible?'Review ZIP · KiCad withheld':'Filter board ZIP'
   el('Zip').disabled=false
  }catch(e){el('Art').replaceChildren();el('Result').textContent=e.message}
 }
 function load(){
  const v=model(),row=v.rows[axis]
  el('Axis').replaceChildren(...v.rows.map((a,i)=>new Option('XYZAB'[i],i)))
  el('Slot').replaceChildren(...v.rows.map((a,i)=>new Option(i+1,i)))
  el('Axis').value=axis;el('Slot').value=row.slot
  for(const k of Object.keys(supply)){
   const input=el(k),shared=document.getElementById('bx'+({logic:'LogicA',logicLimit:'LogicLimit',margin:'Margin'})[k])
   input.value=get().carrier[k]??''
   input.oninput=()=>{shared.value=input.value;shared.oninput()}
  }
  for(const fields of [lbFilterFields,lbFilterCommon])for(const k of Object.keys(fields)){
   const obj=fields===lbFilterCommon?v:row
   el(k).value=obj[k]
   el(k).oninput=()=>{obj[k]=el(k).valueAsNumber;inspect()}
  }
  inspect()
 }
 function swap(j){
  const a=model().rows[axis],b=model().rows[j]
  ;[a.slot,b.slot]=[b.slot,a.slot]
  load()
 }
 el('Axis').onchange=()=>{axis=+el('Axis').value;load()}
 el('Slot').onchange=()=>swap(model().rows.findIndex(a=>a.slot===+el('Slot').value))
 el('Art').onpointerdown=e=>{
  const g=e.target.closest('[data-channel]')
  if(!g||e.button!==0)return
  drag={id:e.pointerId,axis:+g.dataset.channel};el('Art').setPointerCapture(drag.id)
 }
 el('Art').onpointerup=e=>{
  if(drag?.id!==e.pointerId)return
  axis=drag.axis
  drag=null
  const g=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-channel]')
  if(g)swap(+g.dataset.channel);else load()
 }
 el('Art').onpointercancel=()=>{drag=null;load()}
 el('Copy').onclick=()=>{
  for(const row of model().rows)for(const k of Object.keys(lbFilterFields))row[k]=model().rows[axis][k]
  load()
 }
 function toggle(){
  panel.hidden=!panel.hidden
  document.querySelector('#bxHome .bxGrid').hidden=!panel.hidden
  document.getElementById('flToggle').disabled=!panel.hidden
  el('Toggle').textContent=panel.hidden?'Limit board':'Back to carrier'
  if(!panel.hidden){get().boardStudio.filterBoard??=lbFilterDefaults(get().axes);axis=0;load()}
  else inspect()
 }
 el('Toggle').onclick=toggle
 el('Remove').onclick=()=>{if(confirm('Remove this filter board study?')){delete get().boardStudio.filterBoard;toggle()}}
 el('Zip').onclick=()=>safe(()=>download('Limit-board.zip',engineeringZip(lbFilterFiles(get())),'application/zip'))
 return refresh
}
