// Catalog IDs select a teaching mechanism, never a vendor's machine geometry.
const stationNames={
 router:'CNC router',laser:'Laser gantry',cut:'Paper guillotine',press:'Offset press',
 folder:'Paper folder',gluer:'Folder-gluer',binder:'Book binder',generic:'Shared training rig'
}
function stationFamily(id){
 if(/^CNC-0(0[2-7]|10)$/.test(id))return 'router'
 if(id.startsWith('LAS-'))return 'laser'
 if(/^PAP-00[12]$/.test(id))return 'cut'
 if(/^PRT-00[1-5]$/.test(id))return 'press'
 if(/^BND-00[1-6]$/.test(id))return 'folder'
 if(id==='PKG-007')return 'gluer'
 if(/^BND-01[3-5]$/.test(id))return 'binder'
 return 'generic'
}
function hasBridge(model){return ['generic','router','laser'].includes(model)}
function stationLength(model){return model==='press'?180:380}
function stationScope(model){
 return hasBridge(model)?'Stock against rails, fixture, tool and clamp, plus tool against fixture.':
 'Incoming flat stock against side rails and the feed-height gauge only. Working contact, folded stock and tooling clearances are excluded.'
}
function stationFields(model){
 return rigFields.filter(([key])=>hasBridge(model)||!['travel','fixture','stroke'].includes(key)).map(f=>{
  const [k,label,...rest]=f
  return [k,k==='gap'&&!hasBridge(model)?'Feed opening':label,...rest]
 })
}
function stationProcess(c,op,move){
 if(c.model==='cut'&&op==='Cut'){
  move(.2,{hold:1});move(.54,{blade:1});move(.62,{split:1});move(.84,{blade:0});move(1,{hold:0})
 }else if(c.model==='press'&&op==='Print'){
  move(1,{stock:c.mount+260,ink:1})
 }else if(op==='Fold'){
  move(.14,{hold:1});move(.84,{fold:1});move(1,{hold:0})
 }else if(op==='Glue'){
  move(.2,{nozzle:1});move(.8,{glue:1});move(1,{nozzle:0,hold:1})
 }else if(op==='Bind'){
  move(.25,{hold:1});move(.65,{glue:1});move(.85,{cover:1});move(1,{hold:0})
 }else move(1,{})
}
function drawStation({box,cylinder,point,face,navy,steel,silver,cyan,orange,black},s,c,frame){
 const x=c.mount,y=c.lane,w=c.width,h=c.thick,t=s.stock,m=c.model
 const paper=frame.pair?0xee725f:0xffedc1,blue=0x2167aa,plum=0x843f77
 const colors=[0x00a6c6,0xd73383,0xf7c531,0x273648]
 function crossbar(at,z,thick,color){
  for(const side of [-1,1]){
   box(at,side*211,z/2,thick,38,z,navy)
   box(at,side*233,z*.58,thick*.56,6,z*.62,color)
  }
  box(at,0,z,thick,466,30,color)
 }
 function roller(at,z,r,color){
  cylinder(at,0,z,r,376,'y',color,s.belt/r)
  for(const side of [-1,1])cylinder(at,side*218,z,r*.6,70,'y',steel,s.belt/r,true)
 }
 // A solid panel rotating about a crease parallel to the roller axes.
 function flap(hinge,z,length,angle,depth,color){
  const a=Math.cos(angle),b=Math.sin(angle)
  const pt=(u,v,d)=>point(hinge+u*a-d*b,y+v,z+u*b+d*a)
  const ring=d=>[pt(0,-w/2,d),pt(length,-w/2,d),pt(length,w/2,d),pt(0,w/2,d)]
  const top=ring(0),bottom=ring(-depth)
  face(top,color,.8+.2*a);face(bottom,color,.8-.2*a)
  for(let i=0;i<4;i++){const j=(i+1)%4;face([top[i],bottom[i],bottom[j],top[j]],color,.66)}
 }
 const feed=x-(m==='press'?260:126)
 for(const side of [-1,1]){
  box(feed,side*195,35,18,16,70,steel)
  box(feed,side*195,c.gap+4,25,20,8,frame.pair?0xe44239:orange)
 }
 if(m==='cut'){
  // The right stack separates only after blade retraction and discharge.
  const shift=Math.max(0,Math.min(32,t-x))*s.split
  for(const side of [-1,1]){
   const u=t+side*95+(side>0?shift:0)
   box(u,y,h/2,190,w,h,paper)
   for(let j=1;j<5;j++)box(u,y+w/2+.15,h*j/5,188,.4,.5,steel)
  }
  crossbar(x,218,96,cyan)
  const pad=98-s.hold*(95-h)
  box(x-27,0,(pad+185)/2,34,350,185-pad,steel)
  box(x-27,0,pad,40,364,6,orange)
  box(x,0,125-65*s.blade,8,368,120,silver)
  box(x,0,68-65*s.blade,10,368,6,black)
  for(const side of [-1,1])cylinder(x-24,side*120,186,14,100,'z',navy)
  box(x,236,214,78,10,22,navy)
  for(let i=0;i<7;i++)box(x-30+10*i,242,214,5,5,14,orange)
  for(let i=0;i<18;i++)box(x+22+i*10,181,3,1,i%5?8:15,4,orange)
 }else if(m==='press'){
  box(t,y,h/2,180,w,h,paper)
  for(let i=0;i<c.units;i++){
   const at=x+(i-(c.units-1)/2)*108,ink=colors[c.units===1?3:i]
   crossbar(at,204,80,ink)
   roller(at,h+32,32,steel);roller(at,h+92,28,ink)
   roller(at-17,h+137,20,navy);roller(at+19,h+136,19,ink)
   const passed=Math.max(0,Math.min(156,t+78-at))
   if(passed)box(t+78-passed/2,y+w*((i+.5)/c.units-.5),h+.5,passed,w*.62/c.units,1,ink)
  }
 }else if(m==='folder'||m==='gluer'){
  const gluer=m==='gluer',length=gluer?96:190,edge=t+190-length
  box(t-length/2,y,h/2,380-length,w,h,paper)
  flap(edge,h,length,Math.PI*s.fold,h,gluer?0xe5ac61:0x87cee1)
  for(const sign of [-1,1]){
   const u=x+190-length+sign*23
   box(u,sign*208,56,46,40,90,blue)
   cylinder(u,sign*210,91,21,45,'y',steel,sign*Math.PI*s.fold,true)
  }
  // Keep the return path of the 190 mm panel clear of feed rollers.
  roller(x-243,2*h+32,30,blue)
  roller(x-307,h+30,26,steel)
  for(const sign of [-1,1]){
   box(x-275,sign*208,52,112,34,82,blue)
   const hinge=x+190-length
   cylinder(hinge,sign*207,h+24,19,55,'y',navy,sign*Math.PI*s.fold,true)
  }
  if(gluer){
   crossbar(x+58,212,42,plum)
   const gx=x+58,gy=y+w*(s.glue-.5)*.8
   const tip=145-(145-2*h-3)*s.nozzle
   box(gx,gy,212,59,48,48,orange)
   cylinder(gx,gy,(212+tip)/2,10,212-tip,'z',silver)
   cylinder(gx,gy,tip+8,15,16,'z',plum)
   roller(x+238,2*h+29,28,plum)
   for(const sign of [-1,1])box(x+238,sign*208,42,70,33,63,plum)
   if(s.glue)box(t+58,y+w*.4*(s.glue-1),2*h+1,12,w*.8*s.glue,2,plum)
  }else{
   roller(x+250,h+30,27,cyan)
   for(const side of [-1,1]){
    box(x+250,side*210,45,75,36,80,cyan)
    box(x+118,side*180,18,255,15,20,steel)
   }
  }
 }else if(m==='binder'){
  const edge=t-190
  box(t,y,h/2,380,w,h,paper)
  for(let j=1;j<8;j++)box(t,y+w/2+.2,h*j/8,378,.5,.45,steel)
  crossbar(x+26,195,95,plum)
  const bottom=h+45*(1-s.hold)+3
  box(x+26,0,(bottom+177)/2,120,340,177-bottom,steel)
  box(x+26,0,bottom,130,356,6,plum)
  const gy=y+w*(s.glue-.5)*.9
  box(x-222,0,94,34,436,26,navy)
  for(const side of [-1,1])box(x-222,side*210,50,32,27,96,plum)
  cylinder(x-206,gy,54,15,94,'z',orange)
  if(s.glue)box(edge-1,y+w*.45*(s.glue-1),h/2,2,w*.9*s.glue,h,orange)
  if(s.cover){
   box(edge-3,y,h/2,5,w,h+2,blue)
   box(edge+190*s.cover,y,h+1,380*s.cover,w,2,blue)
  }
 }
}
