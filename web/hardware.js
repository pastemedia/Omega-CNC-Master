// ATmega328P bench test. No stack, interrupts or peripherals. Only PB5 is driven.
// Delay loop uses r18:r17:r16, with a 24-bit decrement and branch.
function blink(count){
 if(!Number.isInteger(count)||count<1||count>60)throw Error('Invalid pulse count')
 const ldi=(r,n)=>0xe000|((n&240)<<4)|((r-16)<<4)|(n&15)
 const wait=n=>[ldi(16,0),ldi(17,0),ldi(18,n),0x5001,0x4010,0x4020,0xf7e1]
 const words=[0x9a25,ldi(19,count),0x9a2d,...wait(2),0x982d,...wait(2),0x953a,0xf771,...wait(10),0xc000|((-27)&4095)]
 return benchHex(words)
}
function switchTestHex(){
 // tools/switch-test.S, assembled independently in CI
 return benchHex([0x9a25,0xe106,0xb905,0xb113,0x7116,0x3116,0xf011,0x9a2d,0xcffa,0x982d,0xcff8])
}
function benchHex(words){
 let bytes=words.flatMap(x=>[x&255,x>>8]),records=[]
 for(let i=0;i<bytes.length;i+=16){
 let chunk=bytes.slice(i,i+16),line=[chunk.length,0,i,0,...chunk]
 line.push((-line.reduce((x,y)=>x+y))&255)
 records.push(':'+line.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase())
 }
 return records.join('\n')+'\n:00000001FF\n'
}
function boardParts(p){
 let nets=['RESET','RX','TX','X_STEP','Y_STEP','Z_STEP','VCC','GND','XTAL1','XTAL2','X_DIR','Y_DIR','Z_DIR','ENABLE','X_LIMIT','Y_LIMIT','PWM','PB4','PB5','AVCC','AREF','GND','A0','A1','A2','A3','A4','A5']
 nets[19]='VCC'
 if(p.axes===2){nets[5]='PD4';nets[12]='PD7';nets[16]='PB3'}
 nets[17]=p.axes===3?'Z_LIMIT':'PB4'
 const part=(ref,value,x,y,pins,cols=1)=>({ref,value,x,y,pins,cols})
 const components=[part('U1','ATmega328P-PU',117,83,nets,2),part('J1','X',91,85,['X_STEP','X_DIR','ENABLE','GND']),part('J2','Y',91,99,['Y_STEP','Y_DIR','ENABLE','GND']),...(p.axes===3?[part('J3','Z',91,113,['Z_STEP','Z_DIR','ENABLE','GND'])]:[]),part('J4','ISP breakout',151,83,['RESET',nets[16],nets[17],'PB5','VCC','GND']),part('J5','Regulated 5V',151,105,['VCC','GND']),part('R1','10k',104,80,['RESET','VCC']),part('C1','100nF',111,97,['VCC','GND']),part('C2','100nF',131,99,['VCC','GND']),part('R2','1k',137,110,['PB5','LED']),part('D1','Test LED K A',143,110,['GND','LED']),part('Y1','16 MHz option',109,106,['XTAL1','XTAL2']),part('C3','Crystal load TBD',104,104,['XTAL1','GND']),part('C4','Crystal load TBD',104,112,['XTAL2','GND']),part('J6','Serial',98,80,['RX','TX','GND']),part('J7','Limits',143,84,['X_LIMIT','Y_LIMIT',...(p.axes===3?['Z_LIMIT']:[]),'GND'])]
 return components.map(c=>({...c,x:fmt(Math.round(c.x/.635)*.635),y:fmt(Math.round(c.y/.635)*.635)}))
}
function pcb(p){
 if(p.axes>3||p.board!==Object.keys(boards)[0])throw Error('Select the 2 or 3 axis AVR draft')
 const parts=boardParts(p),nets=[...new Set(parts.flatMap(c=>c.pins))]
 const net=n=>'(net '+(nets.indexOf(n)+1)+' "'+n+'")'
 return ['(kicad_pcb (version 20240108) (generator "Omega")','(general (thickness 1.6)) (paper "A4")','(layers (0 "F.Cu" signal) (31 "B.Cu" signal) (36 "B.SilkS" user "b.silkscreen") (37 "F.SilkS" user "f.silkscreen") (44 "Edge.Cuts" user))','(setup (pad_to_mask_clearance 0))',...nets.map(net),
 ...parts.map(c=>'(footprint "'+c.ref+'" (layer "F.Cu") (at '+c.x+' '+c.y+') (attr through_hole) (fp_text reference "'+c.ref+'" (at 0 -2) (layer "F.SilkS") (effects (font (size 1 1) (thickness 0.15)))) (fp_text value "'+c.value+'" (at 0 -4) (layer "F.SilkS") hide (effects (font (size 1 1) (thickness 0.15)))) '+c.pins.map((n,i)=>'(pad "'+(i+1)+'" thru_hole '+(i?'circle':'rect')+' (at '+(c.cols===2&&i>=14?'7.62 '+fmt((27-i)*2.54):'0 '+fmt(i*2.54))+') (size 1.8 1.8) (drill 0.9) (layers "*.Cu" "*.Mask") '+net(n)+')').join('\n')+')'),
 ...tracks(p.axes,nets),
 '(gr_rect (start 85 74) (end 160 126) (stroke (width 0.05) (type default)) (fill none) (layer "Edge.Cuts"))',')'].join('\n')
}
function tracks(axes,nets){
 const point=([x,y])=>fmt(x*.635)+' '+fmt(y*.635)
 const result=[]
 for(const [net,pts] of traces[axes]){
  const id=nets.indexOf(net)+1
  if(!id)throw Error('Unknown net')
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i]
   result.push(a[2]!==b[2]?
    '(via (at '+point(b)+') (size 0.7) (drill 0.35) (layers "F.Cu" "B.Cu") (net '+id+'))':
    '(segment (start '+point(a)+') (end '+point(b)+') (width 0.25) (layer "'+(a[2]?'B':'F')+'.Cu") (net '+id+'))')
  }
 }
 return [...new Set(result)]
}
