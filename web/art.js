function machine(t){
 const colors={CNC:'#eb8539',SIG:'#2878bb',PRT:'#218a96',LAS:'#cc564b',PAP:'#168f87',BND:'#5268af',PKG:'#db9536',LBL:'#398a70'}
 const a=colors[t.g],b='#34465a',d='#192938',w='#f6f9fb',s='#afbfcd',m='#788fa3'
 let out=''
 const pt=(x,y,z)=>[135+x*.94-y*.68,91+x*.19+y*.33-z*.93]
 const tint=(c,v)=>'rgb('+[1,3,5].map(i=>Math.round(parseInt(c.slice(i,i+2),16)*v)).join(',')+')'
 function poly(p,c){out+='<polygon points="'+p.join(' ')+'" fill="'+c+'" stroke="#193048" stroke-opacity=".21" stroke-width=".55" stroke-linejoin="round"/>'}
 function box(x,y,z,l,h,r,c){
 let A=pt(x,y,z+r),B=pt(x+l,y,z+r),C=pt(x+l,y+h,z+r),D=pt(x,y+h,z+r)
 poly([B,C,pt(x+l,y+h,z),pt(x+l,y,z)],tint(c,.68))
 poly([C,D,pt(x,y+h,z),pt(x+l,y+h,z)],tint(c,.88))
 poly([A,B,C,D],c)
 }
 function panel(x,y,z){
 box(x,y,z,22,4,15,b);box(x+2,y+4,z+3,13,1,10,'#75cfe6')
 for(let i=0;i<3;i++)box(x+17,y+4,z+3*i+3,3,1,2,i===2?'#ff8267':w)
 }
 function vents(x,y,z,n){for(let i=0;i<n;i++)box(x+i*3,y,z,1,1,7,m)}
 function feet(L,H){
 for(let x of [-L,L-10])for(let y of [-H,H-9]){box(x,y,-16,10,9,23,b);box(x-1,y-1,-18,12,11,3,d)}
 }
 const g=t.g
 if(g==='PAP'||kind(t)==='book'){
 feet(55,22);box(-56,-24,-13,112,48,28,w);box(-18,23,-13,34,2,29,b)
 box(-58,-27,15,116,52,4,b);box(-75,-29,19,150,78,4,s)
 for(let i=-6;i<=6;i++)box(i*10,2,23,.6,44,.4,m)
 box(-37,-12,23,74,45,5,w);box(-54,-26,23,108,21,34,d)
 for(let x of [-56,42])box(x,-19,23,14,25,45,w)
 box(-42,-6,37,84,7,7,s);box(-42,-5,43,84,8,4,a)
 box(-56,-22,47,112,30,23,w);box(-56,8,47,112,1,4,a);panel(16,8,52);vents(-48,8,55,8)
 for(let x of [-56,50])box(x,47,20,6,3,4,a)
 }else if(g==='CNC'||g==='PKG'||t.id==='SIG-004'){
 feet(71,45);box(-75,-48,-4,150,96,15,b);box(-76,-49,9,152,98,5,s)
 for(let i=0;i<13;i++)box(-70+i*11,-47,14,10,94,2,m)
 box(-46,-28,16,92,61,2,g==='CNC'?'#e2bd87':w)
 for(let x of [-77,67]){box(x,-50,14,10,100,4,d);box(x,-11,17,10,19,35,a)}
 box(-77,-11,43,154,16,14,w);box(-77,4,45,154,2,4,b)
 box(-14,2,33,25,16,31,b);box(-10,17,30,17,7,29,a);box(-6,18,23,9,5,9,s);box(-3,19,18,3,3,5,d)
 box(-76,48,0,152,2,10,a);panel(47,51,1)
 }else if(g==='SIG'||g==='LBL'){
 feet(60,13);box(-58,1,-13,116,3,5,b)
 for(let x of [-59,51]){box(x,-22,-18,8,48,4,b);box(x,1,-16,8,6,52,b)}
 box(-78,-17,29,156,34,11,d);box(-78,-17,42,156,28,16,w)
 box(-77,10,47,154,3,4,a);box(-52,4,39,104,25,1,w)
 poly([pt(-52,29,40),pt(52,29,40),pt(52,43,5),pt(-52,43,5)],'#ecf1f6')
 for(let i=0;i<5;i++)poly([-45+i*19,-30+i*19].flatMap((x,j)=>[pt(x,j?38:31,j?16:35),pt(x,j?31:38,j?35:16)]),[a,b,'#efac3f','#e27766',a][i])
 for(let x of [-79,57])box(x,-17,29,22,38,30,b)
 box(-17,10,41,16,9,15,a);panel(56,21,40)
 }else if(g==='LAS'){
 feet(65,31);box(-68,-35,-13,136,70,44,w);box(-68,34,-10,136,2,7,b);vents(-58,35,2,14)
 box(-70,-36,29,140,73,24,b);box(-69,-35,53,138,72,5,a);box(-61,-30,58,100,60,2,d)
 box(-58,-27,60,94,54,1,'#48697a');box(-22,29,60,26,4,2,s);panel(42,36,35)
 }else{
 feet(79,31);box(-82,-30,-14,164,65,10,d)
 let count=g==='PRT'?4:2
 for(let i=0;i<count;i++){
 let x=-78+i*32
 box(x,-30,-4,31,61,49,w);box(x,-27,45,30,53,14,b);box(x,30,30,31,2,6,a)
 box(x+4,31,4,23,1,21,s);vents(x+4,32,10,7)
 box(x+2,-27,59,26,9,3,['#38a4c8','#cf567b','#ebc650',b][i])
 }
 let x=-78+count*32;box(x,-25,-4,79-x,54,30,m);box(x,-22,26,77-x,48,5,w);panel(53,29,12)
 }
 return '<svg viewBox="0 0 270 158" aria-hidden="true"><ellipse cx="135" cy="117" rx="90" ry="15" fill="#243c54" opacity=".14" style="filter:blur(6px)"/>'+out+'</svg>'
}
const paths={grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',heart:'M12 21 3 12C-3 4 7 0 12 7 17 0 27 4 21 12Z',folder:'M2 5h8l2 3h10v12H2z',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',plus:'M5 12h14M12 5v14',back:'M21 12H3l7-7M3 12l7 7',list:'M4 5h16M4 12h16M4 19h16',down:'M12 3v12l5-5m-5 5-5-5M4 16v5h16v-5',arrow:'M3 12h18l-7-7m7 7-7 7',upload:'M12 16V3l5 5m-5-5-5 5M4 16v5h16v-5',chip:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3h.01'}
function icon(k){return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>'}
