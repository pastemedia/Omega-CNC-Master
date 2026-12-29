// Independent two-conductor copper equivalents. Never infer an installation circuit from a PLC tag.
const dcScope='Offline DC study only. Verify device ratings, returns, protection, isolation and conductor sizing independently. Do not wire from this diagram.'
const dcAreas=[0.25,0.5,0.75,1,1.5,2.5,4,6]
const dcWays=[4,8,12,16]
function dcClean(raw){
 const v=raw===undefined?{drop:3,ways:8,terminal:5,motorM:2,motorArea:1.5,fieldM:5,fieldArea:0.5,style:'Spring clamp'}:raw
 const range=(n,max)=>Number.isFinite(n)&&n>0&&n<=max
 if(!v||!range(v.drop,20)||!dcWays.includes(v.ways)||!range(v.terminal,200)||
  !range(v.motorM,1000)||!range(v.fieldM,1000)||!dcAreas.includes(v.motorArea)||!dcAreas.includes(v.fieldArea)||
  !['Spring clamp','Screw clamp'].includes(v.style))throw Error('Check terminal style, ways, rating (up to 200 A), drop target (up to 20%), copper area and positive run lengths (up to 1000 m).')
 const {drop,ways,terminal,motorM,motorArea,fieldM,fieldArea,style}=v
 return {drop,ways,terminal,motorM,motorArea,fieldM,fieldArea,style}
}
function dcReview(p,v){
 const config=dcClean(v.dc),issues=[],rails=[],branches=[],parts=[]
 function rail(id,volts,capacity,loads,m,area){
  const load=loads.some(x=>x.amps===null)?null:loads.reduce((n,x)=>n+x.amps,0)
  const required=load===null?null:load*(1+v.margin/100)
  const state=required===null?'Missing load':required>capacity+1e-9?'Over budget':'Within budget'
  if(id==='PS2'&&state==='Over budget')issues.push('PS2 field demand plus reserve exceeds the applied 24 V capacity.')
  rails.push({id,volts,capacity,load,required,state})
  const prefix=id==='PS1'?'XM':'XF'
  const count=Math.ceil(loads.length/config.ways)
  parts.push([id,volts+' V supply · '+capacity+' A',1,id==='PS1'?'Already listed in cabinet':'Field budget only'],
   [prefix,config.style+' · '+config.ways+' pairs · '+config.terminal+' A per way',count,'Concept blocks'],
   [prefix,area+' mm² copper',dcValue(2*m*loads.length),'m · leads only, no allowance'])
  for(const [i,x] of loads.entries()){
   const block=prefix+(1+Math.floor(i/config.ways)),pair=block+'.'+(1+i%config.ways)
   const drop=x.amps===null?null:2*0.0175*m*x.amps/area
   const percent=drop===null?null:100*drop/volts
   const flags=[]
   if(x.amps===null)flags.push('Missing load')
   else{
    if(x.amps>config.terminal)flags.push('Terminal rating exceeded')
    if(percent>config.drop+1e-9)flags.push('Drop above target')
    if(!x.amps)flags.push('Confirm zero load')
   }
   if(flags.length)issues.push(pair+' · '+flags.join(' · '))
   branches.push({...x,id,pair,m,area,drop,percent,status:flags.join(' · ')||'Within targets'})
  }
 }
 rail('PS1',v.volts,v.capacity,v.rows.map((r,i)=>({to:'D'+(i+1),label:'XYZAB'[i]+' · '+r.part,amps:r.amps,signal:''})),config.motorM,config.motorArea)
 if(p.fieldIO){
  const field=fioClean(p.fieldIO)
  issues.push(...fioReview(p,field).issues.map(s=>'Field · '+s))
  rail('PS2',24,field.capacity/1000,field.rows.map(r=>({to:r.tag,label:r.label,amps:r.ma/1000,signal:'IO:'+fioTerminal(r),module:r.module,device:r.device})),config.fieldM,config.fieldArea)
 }
 return {config,rails,branches,parts,issues,source:p.fieldIO?.source||'none'}
}
const dcValue=n=>n===null?'—':String(+n.toFixed(5))
function dcRows(d){
 return [['Rail','Pair','Drive / PLC','Label','Field signal','Interface','Device','A','One way m','mm²','Drop V','Drop %','Branch review'],
  ...d.branches.map(b=>[b.id,b.pair,b.to,b.label,b.signal,b.module||'',b.device||'',b.amps??'',b.m,b.area,dcValue(b.drop),dcValue(b.percent),b.status])]
}
function dcDiagram(d,focus=''){
 const rows=d.branches.filter(b=>!focus||b.id===focus)
 const height=136+rows.length*51
 let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 '+height+'" width="840" height="'+height+'" role="img" aria-label="DC branch study" font-family="Segoe UI,Arial,sans-serif" font-size="13"><rect width="100%" height="100%" fill="#f5f8fa"/>'
 const text=(x,y,s,c='#20344b',weight=500)=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" font-weight="'+weight+'">'+esc(s)+'</text>'
 svg+=text(18,24,'DC DISTRIBUTION   /   LOAD EQUIVALENTS', '#225673',700)+text(505,24,'Drop target '+d.config.drop+'%   ·   '+d.config.terminal+' A per terminal')
 svg+=text(18,47,d.rails.filter(r=>!focus||focus===r.id).map(r=>r.id+' · '+r.volts+' V · '+dcValue(r.required)+' / '+r.capacity+' A incl. reserve · '+r.state).join('        |        '))
 for(const [i,b] of rows.entries()){
  const y=80+i*51,c=b.id==='PS1'?'#126e68':'#3958a1',warn=b.status!=='Within targets'
  svg+='<g transform="translate(0 '+y+')"><rect x="12" y="-20" width="816" height="45" rx="6" fill="white"/><path d="M70 -4H242 M70 8H242" stroke="'+c+'" stroke-width="2"/><rect x="110" y="-14" width="87" height="33" rx="4" fill="'+c+'"/>'
  svg+=text(24,7,b.id,c,700)+text(126,7,b.pair,'white',700)+text(252,0,b.to+'   '+b.signal,c,700)+text(252,17,b.label.length>25?b.label.slice(0,24)+'…':b.label)
  svg+=text(525,0,dcValue(b.amps)+' A')+text(525,17,(b.percent===null?'—':dcValue(b.percent)+' %'))+text(629,6,warn?'Review branch':'Within targets',warn?'#a24613':c,700)+'</g>'
 }
 return svg+text(18,height-28,'Two-wire DC estimates only · No protection or safety circuits · Do not wire from this diagram.', '#944107')+text(18,height-10,'XM = drives   /   XF = field load equivalents   /   IO = separate signal schedule   /   See review for rail totals.')+'</svg>'
}
function dcLeads(d){
 return [['Lead','Supply','Terminal','Load equivalent','Label','One way m','Copper mm²'],
  ...d.branches.flatMap(b=>['+','−'].map((pole,i)=>['DC-'+b.pair+(i?'-R':'-P'),b.id,b.pair+pole,b.to,b.label,b.m,b.area]))]
}
function dcFiles(d){
 return {'Distribution.svg':dcDiagram(d),'Branches.csv':csvTable(dcRows(d)),'DC leads.csv':csvTable(dcLeads(d)),
  'Distribution parts.csv':csvTable([['Group','Description','Quantity','Scope'],...d.parts]),
  'DC budgets.csv':csvTable([['Rail','V','Capacity A','Load A','With reserve A','Status'],...d.rails.map(r=>[r.id,r.volts,r.capacity,dcValue(r.load),dcValue(r.required),r.state])]),
  'Distribution.json':JSON.stringify({scope:dcScope,...d},null,2)}
}
