// Concept geometry in millimetres. Field leads stop at the plate edge.
const harnessScope='Draft signal harness only. Routes use device top centres and assumed field exits. External runs, bend radii, depth, segregation, fill and connector suitability require separate review. No physical continuity measurement. Do not fabricate or connect.'
function harnessSettings(raw={}){
 const h={side:'Right',duct:16,offset:12,slack:10,tail:25,limit:30,end:'Unspecified',...raw}
 if(!['Right','Left'].includes(h.side)||!['Unspecified','Ferrule','Bare end'].includes(h.end))throw Error('Check trunk side and terminal end.')
 for(const [key,min,max] of [['duct',5,100],['offset',3,200],['slack',0,100],['tail',0,500],['limit',1,500]])
  if(!Number.isInteger(h[key])||h[key]<min||h[key]>max)throw Error('Harness '+key+' must be a whole number from '+min+' to '+max+'.')
 const {side,duct,offset,slack,tail,limit,end}=h
 return {side,duct,offset,slack,tail,limit,end}
}
function harnessPlan(r){
 const {v,parts,terminals,wires}=r,h=v.harness,w=v.width,d=h.duct,t=h.side==='Right'?w-h.offset:h.offset
 const issues=[],byId=new Map(parts.map(a=>[a.id,a]))
 const ducts=Array.from({length:v.railCount},(_,i)=>{
  const y=Math.round(i*v.height/v.railCount)+h.offset
  return {id:'H'+(i+1),x:0,y:y-d/2,w,h:d,mid:y,leads:[]}
 })
 ducts.push({id:'V1',x:t-d/2,y:0,w:d,h:v.height,leads:[]})
 for(const b of ducts){
  if(b.x<0||b.y<0||b.x+b.w>w||b.y+b.h>v.height)issues.push(b.id+' exceeds plate bounds.')
  for(const a of parts)if(a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y)issues.push(b.id+' intersects '+a.id+'.')
 }
 if(d>Math.floor(v.height/v.railCount))issues.push('Horizontal ducts overlap.')
 const checks=terminals.map(a=>{
  const shared=terminals.some(b=>b!==a&&(a.left&&b.from===a.from||a.right&&b.to===a.to))
  const state=[a.status==='Mapped'?'':a.status,shared?'Duplicate endpoint':''].filter(Boolean).join(' + ')||'Linked'
  return [a.tag,a.role,a.from,a.left,a.right,a.to,state]
 })
 const leads=wires.map(([id,from,to,role])=>{
  const a=byId.get(from.split('.')[0]),b=byId.get(to.split('.')[0])
  const first=ducts[a.rail],last=b?ducts[b.rail]:first
  const x=a.x+a.w/2,z=b?b.x+b.w/2:h.side==='Right'?w:0
  const points=[[x,a.y],[x,first.mid]],via=[first]
  if(first!==last){
   points.push([t,first.mid],[t,last.mid])
   via.push(ducts.at(-1),last)
  }
  points.push([z,last.mid])
  if(b)points.push([z,b.y])
  via.forEach(q=>q.leads.push(id))
  let length=0
  for(let i=1;i<points.length;i++){
   const [x1,y1]=points[i-1],[x2,y2]=points[i]
   length+=Math.abs(x2-x1)+Math.abs(y2-y1)
   if(x1===x2&&y1!==y2&&(i===1||i===points.length-1))
    for(const p of parts)if(x1>p.x&&x1<p.x+p.w&&Math.min(y1,y2)<p.y+p.h&&Math.max(y1,y2)>p.y)issues.push(id+' drop crosses '+p.id+'.')
  }
  const estimate=Math.ceil(length*(100+h.slack)/100+h.tail*(b?2:1))
  const state=checks.find(row=>row[3]===id||row[4]===id)[6]
  return {id,from,to,role,state,points,via:via.map(q=>q.id).join(' → '),length,estimate,field:!b}
 })
 for(const q of ducts)if(q.leads.length>h.limit)issues.push(q.id+' exceeds the planning limit by '+(q.leads.length-h.limit)+' leads.')
 const ends=leads.flatMap(l=>[l.from,l.to].map(ref=>[l.id,ref,ref.startsWith('X')?h.end:ref.startsWith('A')?'Header contact':ref.startsWith('S')?'Field interface · external':'Drive contact']))
 const total=leads.reduce((s,l)=>s+l.estimate,0)
 return {ducts,issues,checks,leads,ends,total,linked:checks.filter(row=>row[6]==='Linked').length}
}
function harnessDrawing(r,focus=''){
 const {width:w,height:h}=r.v,{ducts,leads}=r.harness
 const paths=leads.filter(l=>!focus||l.id===focus)
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${w+8} ${h+32}" font-family="Arial,sans-serif" font-size="10" role="img" aria-label="Draft harness paths">
 <rect width="${w}" height="${h}" fill="#f5f8fb" stroke="#526579"/>
 ${ducts.map(a=>`<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" fill="${a.leads.length>r.v.harness.limit?'#fdba98':'#c8d7e6'}"/>`).join('')}
 ${r.parts.map(a=>`<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="4" fill="#203951"/><text x="${a.x+a.w/2}" y="${a.y+a.h/2+4}" fill="white" text-anchor="middle">${a.id}</text>`).join('')}
 ${paths.sort((a,b)=>Number(b.state==='Linked')-Number(a.state==='Linked')).map(l=>`<polyline points="${l.points.join(' ')}" fill="none" stroke="${l.state==='Linked'?'#00746e':'#c34211'}" stroke-width="${focus?3:1.5}"><title>${l.id} · ${l.from} → ${l.to}</title></polyline>`).join('')}
 ${ducts.map(a=>`<text x="${a.id==='V1'?a.x+a.w/2:w/2}" y="${a.mid?a.mid+3:h-8}" text-anchor="middle" fill="#12263c" stroke="#fff" stroke-width="3" paint-order="stroke">${a.id} · ${a.leads.length}</text>`).join('')}
 <text x="4" y="${h+17}" fill="#25435f">DRAFT · ${focus||'Shared paths'} · mm · No external runs</text></svg>`
}
function harnessRows(m){
 return [['Wire','From','To','Ducts','Path mm','Estimate mm','Scope','Link'],...m.leads.map(l=>[l.id,l.from,l.to,l.via,l.length,l.estimate,l.field?'To edge only':'Internal',l.state])]
}
function harnessFiles(r){
 const m=r.harness,h=r.v.harness
 const rows=harnessRows(m)
 const table=data=>'<table>'+data.map((row,i)=>'<tr>'+row.map(x=>i?'<td>'+esc(String(x))+'</td>':'<th>'+esc(x)+'</th>').join('')+'</tr>').join('')+'</table>'
 const ductRows=[['Duct','X mm','Y mm','Width mm','Height mm','Lead count','Planning limit','Wire IDs'],...m.ducts.map(q=>[q.id,q.x,q.y,q.w,q.h,q.leads.length,h.limit,q.leads.join(' ')])]
 const checks=[['Terminal','Signal','Source','A lead','B lead','Target','Virtual continuity'],...m.checks]
 const ends=[['Wire','Endpoint','Proposed termination'],...m.ends]
 return {'Routes.svg':harnessDrawing(r),'Lengths.csv':csvTable(rows),'Ducts.csv':csvTable(ductRows),'Ends.csv':csvTable(ends),'Continuity.csv':csvTable(checks),
 'Assembly.html':`<!doctype html><meta charset="utf-8"><title>Harness review</title><style>body{font:14px Arial;color:#16334c}svg{max-width:100%;max-height:150mm}table{border-collapse:collapse;width:100%;font-size:11px}td,th{padding:5px;border:1px solid #aabcca;text-align:left}tr{break-inside:avoid}h2{break-after:avoid}@media print{h2{break-before:page}}</style>
 <h1>Harness assembly review · Draft</h1>${harnessScope}
 <ol><li>Match device references with Backplate.svg and confirm the assumed duct positions.</li><li>Trace each numbered lead against the signal plan. Review both ends and record missing external lengths.</li><li>Resolve every finding and verify dimensions, termination types and continuity independently before approving any design.</li></ol>
 ${harnessDrawing(r)}<p>${r.v.width} × ${r.v.height} mm · ${h.side} trunk · ${h.duct} mm ducts · ${h.offset} mm centre offset · ${h.limit} leads per duct</p>
 ${r.issues.concat(r.notes).map(x=>'<p>'+esc(x)+'</p>').join('')}
 <h2>Lead schedule · ${m.total} mm estimated</h2>Path plus ${h.slack}% and ${h.tail} mm per internal end, rounded up per lead. Field leads stop at the edge.${table(rows)}
 <h2>Virtual continuity · ${m.linked} of ${m.checks.length} linked</h2>${table(checks)}
 <h2>End review · ${m.ends.filter(e=>e[2]==='Ferrule').length} proposed ferrules</h2>${table(ends)}`}
}
