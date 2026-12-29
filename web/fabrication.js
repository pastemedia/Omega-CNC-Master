// Integrated DIP routing studies. Millimetres, board-local coordinates.
const fabDefaults={layers:4,signal:.25,power:.5,gap:.2,amps:1,foil:35,rise:10,planes:false}
const fabLimits={signal:[.15,.6],power:[.2,1.5],gap:[.15,.65],amps:[.01,30],foil:[12,140],rise:[1,60]}
function fabClean(raw){
 if(![2,4].includes(raw?.layers)||typeof raw.planes!=='boolean')throw Error('Choose two or four layers.')
 const out={layers:raw.layers,planes:raw.planes}
 for(const [k,[lo,hi]] of Object.entries(fabLimits)){
  if(!Number.isFinite(raw[k])||raw[k]<lo||raw[k]>hi||fmt(raw[k])!==raw[k])throw Error(k+' must be '+lo+'–'+hi+' with up to three decimals.')
  out[k]=raw[k]
 }
 if(raw.fieldGap!==undefined){
  const n=raw.fieldGap
  if(!Number.isFinite(n)||n<out.gap||n>4||fmt(n)!==n)throw Error('Field gap must be at least the copper clearance and at most 4 mm.')
  out.fieldGap=n
 }
 if(out.power<out.signal)throw Error('Power width must be at least the signal width.')
 return out
}
function fabWidth(c,inner=false){
 // Historical IPC-2221 empirical estimate, area in square mils.
 const area=(c.amps/((inner?.024:.048)*c.rise**.44))**(1/.725)
 return Math.ceil(area*.0254*25.4/c.foil*1000)/1000
}
function fabPads(r){
 return r.parts.flatMap(t=>t.pads.map((a,i)=>({net:a.name,ref:a.ref,x:a.x,y:a.y,square:i===0})))
}
function fabLayers(c){return c.layers===4?['F.Cu','In1.Cu','In2.Cu','B.Cu']:['F.Cu','B.Cu']}
function fabRail(net){return /^(GND|VCC|VMOT|COIL_[1-4]|[XYZAB]_[12][AB])$/.test(net)}
function fabJobs(pads){
 const groups=new Map()
 for(const p of pads){
  if(!groups.has(p.net))groups.set(p.net,[])
  groups.get(p.net).push(p)
 }
 const jobs=[]
 for(const [net,group] of groups){
  if(group.length<2)continue
  const pool=group.slice(1),tree=[group[0]],tasks=[]
  while(pool.length){
   let pick
   for(const a of pool)for(const b of tree){
    const len=Math.abs(a.x-b.x)+Math.abs(a.y-b.y)
    if(!pick||len<pick.len)pick={a,b,len}
   }
   tasks.push(pick);tree.push(pick.a);pool.splice(pool.indexOf(pick.a),1)
  }
  jobs.push({net,tasks,rail:fabRail(net),span:tasks.reduce((n,t)=>n+t.len,0)})
 }
 return jobs
}
// Search a 0.5 mm grid. Each width gets its own obstruction mask.
// Pads and through vias occupy every layer. Through-hole pads permit layer changes.
function fabRoute(pads,width,height,c,order='Local first',priority=[]){
 const layers=fabLayers(c),L=layers.length,w=Math.floor(width*2)+1,h=Math.floor(height*2)+1,N=w*h,size=N*L
 const mask=[new Int16Array(size),new Int16Array(size)],noVia=new Uint8Array(N)
 const cost=new Int32Array(size),parent=new Int32Array(size),stamp=new Int32Array(size)
 const cell=(x,y)=>Math.round(x*2)+w*Math.round(y*2)
 const xy=i=>[i%w/2,Math.floor(i%N/w)/2]
 const jobs=fabJobs(pads),paths=[],vias=[],opens=[]
 const ids=new Map(jobs.map((j,i)=>[j.net,i+1]))
 const guard=c.gap+.035
 // Project the field boundary through the entire stack. Opposite domains cannot cross on other layers.
 const fieldNet=net=>/^[XYZAB]_(FIELD|LED|RETURN)$/.test(net)
 const fieldGap=c.fieldGap&&pads.some(a=>fieldNet(a.net))?c.fieldGap:0
 const exclude=fieldGap?[new Uint8Array(N),new Uint8Array(N)]:null
 function block(a,i,id){a[i]=a[i]&&a[i]!==id?-1:id}
 function reserve(x,y,radius,id,layer=-1,square=false,drill=false,net=''){
  const center=cell(x,y),range=Math.ceil((radius+Math.max(guard,fieldGap)+Math.max(c.power/2,.45))*2)+1
  const opposite=exclude?.[fieldNet(net)?0:1]
  for(let dy=-range;dy<=range;dy++)for(let dx=-range;dx<=range;dx++){
   const j=center+dy*w+dx
   if(j<0||j>=N)continue
   const ax=Math.abs(j%w/2-x),ay=Math.abs(Math.floor(j/w)/2-y)
   const gap=square?Math.hypot(Math.max(0,ax-radius),Math.max(0,ay-radius)):Math.hypot(ax,ay)-radius
   if(opposite&&gap<fieldGap+Math.max(.4,c.power/2)+.08)opposite[j]=1
   if(gap<guard+.4||drill&&gap<.65)noVia[j]=1
   for(let l=layer<0?0:layer;l<(layer<0?L:layer+1);l++){
    if(gap<guard+c.signal/2)block(mask[0],j+l*N,id)
    if(gap<guard+c.power/2)block(mask[1],j+l*N,id)
   }
  }
 }
 for(let j=0;j<N;j++){
  const [x,y]=xy(j)
  if(Math.min(x,y,width-x,height-y)<2){
   noVia[j]=1
   for(let l=0;l<L;l++)mask[0][j+l*N]=mask[1][j+l*N]=-1
  }
 }
 for(const a of pads)reserve(a.x,a.y,.9,ids.get(a.net)||-1,-1,a.square,true,a.net)
 jobs.sort((a,b)=>Number(priority.includes(b.net))-Number(priority.includes(a.net))||
  (order==='Power first'?Number(b.rail)-Number(a.rail):0)||a.span-b.span)
 let pass=0
 for(const {net,rail,tasks} of jobs){
  const forbidden=exclude?.[Number(fieldNet(net))]
  const id=ids.get(net),blocked=mask[+rail],width=rail?c.power:c.signal
  for(const {a,b} of tasks){
   pass++
   const source=cell(a.x,a.y),goal=cell(b.x,b.y),gx=goal%w,gy=Math.floor(goal/w)
   const queue=[]
   let end=-1
   function visit(i,from,g){
    if(forbidden?.[i%N]||(blocked[i]&&blocked[i]!==id)||(stamp[i]===pass&&cost[i]<=g))return
    cost[i]=g;parent[i]=from;stamp[i]=pass
    const f=g+10*(Math.abs(i%w-gx)+Math.abs(Math.floor(i%N/w)-gy))
    ;(queue[f]??=[]).push(i)
   }
   for(let l=0;l<L;l++)visit(source+l*N,-1,0)
   search:for(let f=0;f<queue.length;f++){
    const q=queue[f]
    if(!q)continue
    while(q.length){
     const i=q.pop(),j=i%N,l=Math.floor(i/N),g=cost[i]
     if(g+10*(Math.abs(j%w-gx)+Math.abs(Math.floor(j/w)-gy))!==f)continue
     if(j===goal){end=i;break search}
     const dir=parent[i]===-1?0:i-parent[i]
     for(const step of [1,-1,w,-w]){
      const bend=dir&&dir!==step?5:0
      const wrongAxis=(Math.abs(step)===1)===(l%2===1)
      visit(i+step,i,g+10+bend+(wrongAxis?2:0))
     }
     if(!noVia[j])for(let k=0;k<L;k++)if(k!==l)visit(j+k*N,i,g+110)
    }
   }
   if(end<0){opens.push({net,from:a.ref,to:b.ref});continue}
   const line=[]
   for(let i=end;i!==-1;i=parent[i])line.push(i)
   let points=[]
   for(const [k,i] of line.entries()){
    const layer=Math.floor(i/N),[x,y]=xy(i),jump=Math.abs(i-line[k+1])>=N
    reserve(x,y,width/2,id,layer,false,false,net)
    if(!k||k===line.length-1||i-line[k-1]!==line[k+1]-i)points.push([x,y])
    if(jump||k===line.length-1){
     if(points.length>1)paths.push({net,width,layer:layers[layer],xy:points})
     points=[]
    }
    if(jump){
     reserve(x,y,.4,id,-1,false,true,net)
     vias.push({net,at:[x,y]})
    }
   }
  }
 }
 return {paths,vias,opens,order}
}
function fabTrial(pads,width,height,c,order,priority=[]){
 const route=fabRoute(pads,width,height,c,order,priority)
 const names=fabJobs(pads).map(j=>j.net)
 const audit=copperAudit(pads,names,route,c.gap,c.fieldGap)
 const gaps=audit.issues.length-audit.open.length
 return {route,audit,gaps,score:[gaps,audit.open.length,route.opens.length,audit.length+route.vias.length*5]}
}
function fabCompare(pads,width,height,c,compare){
 const trials=[fabTrial(pads,width,height,c,'Local first')]
 if(compare){
  const failed=trials[0].audit.open
  const interfaces=fabJobs(pads).map(j=>j.net).filter(n=>/^(RELAY_|COIL_|GATE_)/.test(n))
  if(interfaces.length)trials.push(fabTrial(pads,width,height,c,'Outputs first',interfaces))
  trials.push(fabTrial(pads,width,height,c,'Power first'))
  if(failed.length)trials.push(fabTrial(pads,width,height,c,'Retry opens',failed))
 }
 const best=trials.slice().sort((a,b)=>{
  for(let i=0;i<a.score.length;i++)if(a.score[i]!==b.score[i])return a.score[i]-b.score[i]
  return 0
 })[0]
 return {...best,trials:trials.map(t=>[t.route.order,t.gaps,t.audit.open.length,t.route.vias.length,fmt(t.audit.length)])}
}

// Reduce half-perimeter wire length with equal-envelope swaps. Manual edits are locked.
function fabPlace(r){
 const parts=structuredClone(r.parts),locked=new Set(r.v.placements.map(a=>a.ref))
 const score=()=>{
  const boxes=new Map()
  for(const t of parts)for(const a of t.pads){
   const b=boxes.get(a.name)||[a.x,a.x,a.y,a.y]
   b[0]=Math.min(a.x,b[0]);b[1]=Math.max(a.x,b[1]);b[2]=Math.min(a.y,b[2]);b[3]=Math.max(a.y,b[3])
   boxes.set(a.name,b)
  }
  return fmt([...boxes.values()].reduce((s,[x,u,y,v])=>s+u-x+v-y,0))
 }
 function move(t,x,y){
  for(const a of t.pads){a.x=fmt(a.x+x-t.x);a.y=fmt(a.y+y-t.y)}
  t.x=x;t.y=y
 }
 function swap(a,b){
  const {x,y}=a
  move(a,b.x,b.y);move(b,x,y)
 }
 const before=score()
 let after=before
 for(let pass=0;pass<3;pass++){
  const last=after
  for(const [i,a] of parts.entries())for(const b of parts.slice(i+1)){
   if(locked.has(a.ref)||locked.has(b.ref)||a.width!==b.width||a.height!==b.height||a.group!==b.group)continue
   swap(a,b)
   const trial=score()
   if(trial<after)after=trial
   else swap(a,b)
  }
  if(last===after)break
 }
 const changes=parts.filter((t,i)=>t.x!==r.parts[i].x||t.y!==r.parts[i].y).map(({ref,x,y})=>({ref,x,y}))
 return {before,after,changes}
}
function fabZones(r,c){
 if(!c.planes||r.power.isolated)return []
 return [['GND',c.layers===4?'In1.Cu':'B.Cu'],['VCC',c.layers===4?'In2.Cu':'F.Cu']]
}
function fabBoard(r,c,route,base){
 const offset=point=>point.map(v=>fmt(v+10)).join(' ')
 const id=name=>{
  const i=[...r.nets.keys()].indexOf(name)
  if(i<0||!base.includes('(net '+(i+1)+' "/'+name+'")'))throw Error('Review the CAD net list for '+name)
  return i+1
 }
 const lines=[]
 for(const p of route.paths)for(let i=1;i<p.xy.length;i++){
  lines.push('(segment (start '+offset(p.xy[i-1])+') (end '+offset(p.xy[i])+') (width '+p.width+') (layer "'+p.layer+'") (net '+id(p.net)+'))')
 }
 for(const via of route.vias)lines.push('(via (at '+offset(via.at)+') (size 0.8) (drill 0.4) (layers "F.Cu" "B.Cu") (net '+id(via.net)+'))')
 const right=fmt(r.v.width+8),bottom=fmt(r.v.height+8)
 for(const [net,layer] of fabZones(r,c)){
  lines.push('(zone (net '+id(net)+') (net_name "/'+net+'") (layer "'+layer+'") (hatch edge 0.5) (connect_pads (clearance '+c.gap+')) (min_thickness 0.25) (fill yes (thermal_gap '+Math.max(.3,c.gap)+') (thermal_bridge_width 0.5)) (polygon (pts (xy 12 12) (xy '+right+' 12) (xy '+right+' '+bottom+') (xy 12 '+bottom+'))))')
 }
 if(c.layers===4)base=base.replace('(31 "B.Cu" signal)','(1 "In1.Cu" signal) (2 "In2.Cu" signal) (31 "B.Cu" signal)')
 return base.slice(0,-1)+'\n'+lines.join('\n')+')'
}
function fabArt(r,c,m,layer='All',focus='All'){
 const colors={'F.Cu':'#fc8a6d','B.Cu':'#64c0ff','In1.Cu':'#b59afb','In2.Cu':'#5de3b6'}
 const {width,height}=r.v,opacity=net=>focus==='All'||focus===net?1:.13
 let art='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'"><rect width="100%" height="100%" fill="#0e2334"/>'
 for(const p of m.route.paths){
  if(layer!=='All'&&p.layer!==layer)continue
  art+='<polyline points="'+p.xy.map(a=>a.join(',')).join(' ')+'" fill="none" stroke="'+colors[p.layer]+'" stroke-width="'+p.width+'" opacity="'+opacity(p.net)+'" stroke-linecap="round" stroke-linejoin="round"><title>'+esc(p.net+' · '+p.layer)+'</title></polyline>'
 }
 for(const v of m.route.vias)art+='<circle cx="'+v.at[0]+'" cy="'+v.at[1]+'" r=".3" fill="#122c41" stroke="#e3eee9" stroke-width=".2" opacity="'+opacity(v.net)+'"/>'
 for(const p of fabPads(r))art+='<g opacity="'+opacity(p.net)+'"><title>'+esc(p.ref+' · '+p.net)+'</title><rect x="'+(p.x-.9)+'" y="'+(p.y-.9)+'" width="1.8" height="1.8" rx="'+(p.square?0:.9)+'" fill="'+(p.net===focus?'#fff':'#ffcf70')+'"/><circle cx="'+p.x+'" cy="'+p.y+'" r=".45" fill="#102637"/></g>'
 return art+'</svg>'
}
function fabNotes(r,c,m){
 const issues=[...m.audit.issues,...r.errors,...r.notes]
 if(m.route.opens.length)issues.push(m.route.opens.length+' search branches failed. Review the independent connectivity results.')
 if(r.power.isolated)issues.push(m.audit.fieldMin==null?'Projected field separation not assessed.':'Minimum projected field separation '+fmt(m.audit.fieldMin)+' mm. Verify insulation, slots and creepage independently.')
 const inner=m.route.paths.some(p=>p.layer.startsWith('In')&&fabRail(p.net))
 if(c.power<fabWidth(c,inner))issues.push('Power width below the estimated '+(inner?'inner':'outer')+' layer requirement at the entered current.')
 if(r.power.total!=null&&c.amps<r.power.total)issues.push('Entered current is below combined DC demand. Check the shared supply path separately.')
 if(c.planes)issues.push(r.power.isolated?'Zones omitted for isolated inputs. Define isolation boundaries and return paths independently.':'Zone outlines are unfilled. Refill and recheck plane connectivity in KiCad.')
 issues.push('Verify exact footprints, stack-up, drilled holes, pin orientation, bypass placement, isolation, rail drops and thermal margins. Run independent ERC and DRC before fabrication review.')
 return issues
}
function fabFiles(r,c,m){
 const files={...ibCad(r),...rbFiles(r)},a=m.audit,base=files['Integrated.kicad_pcb']
 const rows=m.trials
 const notes=fabNotes(r,c,m)
 const totals=new Map(fabLayers(c).map(layer=>[layer,[0,0]]))
 const byNet=new Map()
 for(const path of m.route.paths){
  const key=path.layer+' / '+path.net
  let len=0
  for(let i=1;i<path.xy.length;i++){
   const [x,y]=path.xy[i-1],[u,v]=path.xy[i]
   len+=Math.hypot(x-u,y-v)
  }
  totals.get(path.layer)[Number(fabRail(path.net))]+=len
  const row=byNet.get(key)||[path.layer,path.net,path.width,0]
  row[3]+=len
  byNet.set(key,row)
 }
 const copper=[...totals].map(([l,[s,p]])=>[l,fmt(s),fmt(p),fmt(s+p)])
 const columns=['Layer','Signal mm','Power mm','Millimetres total']
 const summary=[c.layers+' layers',m.route.order,a.open.length+' open nets',m.gaps+' spacing findings',m.route.vias.length+' vias',fmt(a.length)+' mm of track',fmt(a.minGap)+' mm minimum gap']
 const headers=['Order','Spacing findings','Open nets','Vias','Track mm']
 const nets=['Net','Pads','Islands','Vias','Connectivity']
 const scope='Manufacturing blocked. Routing study only. Clearance and connectivity cover modelled pads, segments and through vias before zone fills. No fabrication approval.'
 if(!m.gaps)files['Integrated.kicad_pcb']=fabBoard(r,c,m.route,base)
 const rules='Signal '+c.signal+' mm · power '+c.power+' mm · gap '+c.gap+' mm · '+c.foil+' µm copper · '+c.amps+' A · '+c.rise+' °C rise. Estimated widths '+fabWidth(c)+' mm outer and '+fabWidth(c,true)+' mm inner.'
 files['Readme.txt']=[scope,...summary,rules,'Coordinates in the CSV files are relative to the board top left. KiCad uses a 10 mm offset on both axes. Placement positions are body corners. Drill data is a review table only.',m.gaps?'Spacing conflicts. Only the unrouted board is included.':'Open Integrated.kicad_pro. All track and via dimensions are provisional.',...notes].join('\r\n')
 files['Copper.svg']=fabArt(r,c,m)
 files['Preparation.html']='<!doctype html><html lang="en"><meta charset="utf-8"><title>Manufacturing preparation</title><style>body{font:14px/1.5 system-ui;color:#12324a;margin:3em auto;max-width:1000px}img,table{width:100%}th,td{padding:6px;text-align:left;border-bottom:1px solid #cedbe2}tr{break-inside:avoid}</style><h1>Manufacturing preparation</h1><strong>'+scope+'</strong><p>'+summary.join(' · ')+'</p><p>'+rules+'</p><img alt="Copper preview" src="Copper.svg"><h2>Routing trials</h2>'+assistTable(headers,rows)+'<h2>Layer lengths</h2>'+assistTable(columns,copper)+'<h2>Review items</h2><ul>'+notes.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul><h2>Net check</h2>'+assistTable(nets,a.rows)+'</html>'
 files['Layer-totals.csv']=csvTable([columns,...copper])
 files['Net-lengths.csv']=csvTable([['Layer','Net','Width mm','Drawn mm'],...[...byNet.values()]])
 if(a.fieldMin!=null)files['Field separation.csv']=csvTable([['Target mm','Minimum projected mm'],[c.fieldGap,fmt(a.fieldMin)],[],['Field net','Logic net','Gap mm','Field object','Logic object'],...a.fieldRows.map(([f,l,n,x,y])=>[f,l,fmt(n),x,y])])
 files['Trials.csv']=csvTable([headers,...rows])
 files['Connectivity.csv']=csvTable([nets,...a.rows])
 files['Drills.csv']=csvTable([['Type','Net','X mm','Y mm','Drill mm'],...fabPads(r).map(t=>[t.ref,t.net,t.x,t.y,.9]),...m.route.vias.map(t=>['Via',t.net,...t.at,.4])])
 files['Placement.csv']=csvTable([['Ref','Study part','Body left mm','Top mm','Width mm','Height mm'],...r.parts.map(t=>[t.ref,t.value,t.x,t.y,t.width,t.height])])
 files['Copper.json']=JSON.stringify({scope,settings:c,outerWidth:fabWidth(c),innerWidth:fabWidth(c,true),zones:fabZones(r,c),notes,...m},null,2)
 return files
}

// Start a fresh background calculation from one immutable snapshot per run.
function fabWorker(){
 const api=[fmt,pcbDistance,pcbSeparation,copperAudit,fabLayers,fabRail,fabJobs,fabRoute,fabTrial,fabCompare]
 const src=api.map(f=>f.toString()).join('\n')+'\nonmessage=e=>postMessage(fabCompare(...e.data))'
 const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}))
 try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
}
function fabStudio(project,initial,accept){
 const origin=$('#ibStudio'),box=document.createElement('div')
 box.id='fabStudio'
 const el=k=>$('#fab'+k)
 let production=initial.v.production
 let r=initial,c={...fabDefaults,...r.v.routing},result=null,worker=null,timer=null,auto=false
 if(r.power.isolated){c.planes=false;c.fieldGap??=1}
 const field=(k,label)=>'<label>'+label+'<input type="number" step="any" data-rule="'+k+'" value="'+c[k]+'"></label>'
 box.innerHTML=`<div class="cbTop"><div><small>MANUFACTURING PREPARATION &nbsp; / &nbsp; DIP STUDY</small><h2>PCB routing</h2></div>
 <div class="row"><button id="fabProduction" disabled>Production studio</button><button id="fabCancel">Discard</button><button id="fabUse">Keep settings &amp; placement</button><button id="fabZip" disabled>Export routing ZIP</button></div></div>
 <div class="fabGrid"><div class="panel"><h3>Stack &amp; trace rules</h3>
 <label>Copper layers<select id="fabStack"><option value="2">2 · Outer faces</option><option value="4">4 · Outer + inner</option></select></label>
 <div class="cbFields">${field('signal','Signal · mm')+field('power','Power · mm')+field('gap','Clearance · mm')+field('amps','Design current · A')+field('foil','Copper · µm')+field('rise','Temp. rise · °C')}</div>
 ${r.power.isolated?field('fieldGap','Field to logic · projected mm')+'<p>Across all layers. Illustrative gap only. Verify insulation independently.</p>':''}
 <p id="fabSizing"></p><label class="row"><input type="checkbox" id="fabPlanes">Propose GND and VCC zones</label><p id="fabZones"></p>
 <h3>Placement</h3><p id="fabScore"></p><div class="row"><button id="fabSwap">Optimize placement</button><button id="fabUndo" disabled>Undo</button></div>
 <hr><label class="row"><input type="checkbox" id="fabCompare" checked>Compare routing orders</label>
 <div class="row"><button id="fabRun" class="primary">Route board</button><button id="fabStop" disabled>Stop</button></div><p id="fabState" role="status"></p></div>
 <div><div class="panel"><div class="spread"><strong id="fabSize"></strong><div class="row"><label>Layer<select id="fabLayer"></select></label><label>Net<select id="fabNet"></select></label></div></div>
 <div id="fabArt"></div><div class="row" id="fabKey"></div><div id="fabStats"></div></div>
 <div id="fabReport" class="panel"></div></div></div>
 <p>Study only. The ZIP contains a separate routing trial and preparation report. Save the motherboard draft and apply the design to retain rules and placement. Copper is recalculated on demand.</p>`
 origin.after(box);origin.hidden=true
 el('Stack').value=c.layers;el('Planes').checked=c.planes;el('Planes').disabled=r.power.isolated
 el('Net').replaceChildren(...['All',...[...r.nets].filter(([,pads])=>pads.length>1).map(([n])=>n)].map(x=>new Option(x,x)))
 function stop(){
  clearTimeout(timer);worker?.terminate();worker=null;el('Stop').disabled=true
 }
 const observer=new MutationObserver(()=>{if(!box.isConnected){stop();observer.disconnect()}})
 observer.observe($('main'),{childList:true,subtree:true})
 function close(){stop();observer.disconnect();box.remove();origin.hidden=false}
 function paint(){
  el('Art').innerHTML=result?fabArt(r,c,result,el('Layer').value,el('Net').value):ibArt(r,'',el('Net').value==='All'?'':el('Net').value)
 }
 function finish(m){
  stop();result=m
  const a=m.audit
  el('State').textContent=m.route.order+' selected. Edits rerun the checks.'
  el('Production').disabled=el('Zip').disabled=false
  const metric=(k,n)=>'<div>'+k+'<b>'+n+'</b></div>'
  el('Stats').innerHTML=metric('Open nets',a.open.length)+metric('Spacing findings',m.gaps)+metric('Minimum gap',fmt(a.minGap)+' mm')+metric('Through vias',m.route.vias.length)
  el('Report').innerHTML=(a.fieldMin===null?'':'<h3>Field boundary</h3><p>'+fmt(a.fieldMin)+' mm minimum projected gap · '+c.fieldGap+' mm requested · '+a.fieldRows.length+' conflicts. Verify isolation independently.</p>')+'<h3>Routing trials</h3>'+assistTable(['Order','Spacing','Open nets','Vias','Track mm'],m.trials)+'<p>Ranked by spacing, open nets, search failures and length with a 5 mm penalty per via.</p><details><summary>Net connectivity · '+a.rows.length+' nets</summary>'+assistTable(['Net','Pads','Islands','Vias','Status'],a.rows)+'</details><h3>Manufacturing blocked</h3><ul>'+fabNotes(r,c,m).map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>'
  paint()
 }
 function run(){
  stop();auto=true
  el('State').textContent='Searching paths and checking geometry…'
  el('Stop').disabled=false
  try{
   const w=worker=fabWorker()
   w.onmessage=e=>{if(w===worker)finish(e.data)}
   w.onerror=e=>{if(w===worker){stop();el('State').textContent='Search failed. '+e.message}}
   w.postMessage([fabPads(r),r.v.width,r.v.height,c,el('Compare').checked])
  }catch(e){stop();el('State').textContent=e.message}
 }
 function update(){
  stop();result=null;el('Production').disabled=el('Zip').disabled=true
  el('Stats').innerHTML=''
  el('Report').innerHTML='<h3>Unrouted preview</h3><p>Run the router to check copper spacing, trace lengths and connected pad groups.</p>'
  const layers=fabLayers(c)
  el('Layer').replaceChildren(...['All',...layers].map(x=>new Option(x,x)))
  el('Key').innerHTML=layers.map(l=>'<span>'+l+'</span>').join('')
  el('Size').textContent=r.v.width+' × '+r.v.height+' mm · '+r.parts.length+' bodies'
  el('Zones').textContent=r.power.isolated?'Zone outlines disabled for isolated inputs. Define return boundaries in KiCad.':c.planes?fabZones(r,c).map(z=>z.join(' on ')).join(' · ')+' · unfilled, excluded from checks.':'No zones proposed.'
  paint()
  try{
   c=fabClean(c)
   const outer=fabWidth(c),inner=fabWidth(c,true)
   el('Sizing').textContent='IPC-2221 estimate · '+outer+' mm outer'+(c.layers===4?' · '+inner+' mm inner':'')+'. '+(c.power<(c.layers===4?inner:outer)?'Review power width. ':'')+'Check all currents independently.'
   el('State').textContent=auto?'Recalculating…':'Ready for a routing trial.'
   el('Use').disabled=el('Run').disabled=false
   if(auto){el('Stop').disabled=false;timer=setTimeout(run,400)}
  }catch(e){
   el('Sizing').textContent='';el('State').textContent=e.message;el('Use').disabled=el('Run').disabled=true
  }
 }
 const plan=fabPlace(initial)
 el('Score').textContent='Estimated net span '+plan.before+' → '+plan.after+' mm. '+plan.changes.length+' bodies can move. Manual placements stay fixed.'
 el('Swap').disabled=!plan.changes.length
 el('Swap').onclick=()=>safe(()=>{
  const candidate=ibReview(project,{...initial.v,placements:[...initial.v.placements,...plan.changes]})
  if(candidate.errors.length)throw Error(candidate.errors[0])
  r=candidate;el('Swap').disabled=true;el('Undo').disabled=false;update()
 })
 el('Undo').onclick=()=>{r=initial;el('Swap').disabled=false;el('Undo').disabled=true;update()}
 box.querySelectorAll('[data-rule]').forEach(a=>a.oninput=()=>{c[a.dataset.rule]=a.valueAsNumber;update()})
 el('Planes').onchange=e=>{c.planes=e.target.checked;update()}
 el('Stack').onchange=e=>{c.layers=+e.target.value;update()}
 el('Compare').onchange=update
 el('Net').onchange=el('Layer').onchange=paint
 el('Run').onclick=()=>{stop();auto=false;update();if(!el('Run').disabled)run()}
 el('Stop').onclick=()=>{auto=false;stop();el('State').textContent='Stopped. Run a new trial to export.'}
 el('Cancel').onclick=close
 el('Use').onclick=()=>safe(()=>{const next=ibClean({...r.v,production,routing:fabClean(c)});close();accept(next)})
 el('Production').onclick=()=>safe(()=>prodStudio(project,r,c,result,production,v=>{production=v}))
 el('Zip').onclick=()=>safe(()=>download('PCB-preparation.zip',engineeringZip(fabFiles(r,c,result)),'application/zip'))
 update()
}
