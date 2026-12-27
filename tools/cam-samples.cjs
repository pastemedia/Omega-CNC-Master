// Generate deterministic preview jobs. No external measurements or real fixture data.
const fs=require('node:fs'),ClipperLib=require('clipper-lib')
const src=['catalog','artwork','cam','process','plc','nest','controller','engine'].map(f=>fs.readFileSync('web/'+f+'.js','utf8')).join('\n')
eval(src+`
const rect=(x,y,w,h)=>({layer:'Cut',points:[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]})
const detail=bundle([rect(0,0,92,62),rect(32,21,28,20)])
const base={...defaults('CNC-002'),W:260,H:180,travelX:260,travelY:180,travelZ:40,m:12,gap:12,rotate:false,q:4,thickness:6,tool:'3 mm end mill',diameter:3,feed:480,plunge:110,rapid:2000,controller:'LinuxCNC XYZ',cutDepth:6,passDepth:2,notes:'Fictional dimensions and rates for simulation only. Never send to equipment.'}
const sign={...base,...bundle([rect(0,0,92,62),{...rect(20,18,52,26),layer:'Engrave'},{layer:'Score',points:[[10,52],[82,52]]}]),name:'Layered sign · mark before cut',camLayer:'Cut',side:'Outside',tabCount:4}
const mark={...sign,tool:'0.5 mm engraving tip',diameter:.5,side:'Centre',tabCount:0,cutDepth:.3,feed:250}
sign.operations=[takeOperation({...mark,camLayer:'Engrave',strategy:'Hatch',hatchPitch:2}),takeOperation({...mark,camLayer:'Score',strategy:'Engrave'}),takeOperation(sign)]
const corner={...base,...bundle([{layer:'Cut',points:[[0,0],[100,0],[100,30],[30,30],[30,100],[0,100],[0,0]]}]),name:'Corner bracket',q:2,m:5,gap:3,W:110,H:110}
const batch={...corner,name:'Mixed sign batch',batch:[nestPart(corner),nestPart({...base,name:'Square plaque',w:65,h:65,q:3})],stockSizes:[{w:110,h:110,qty:2,cost:30},{w:75,h:75,qty:1,cost:12}]}
if(nestPlan(batch).sheets.length!==3)throw Error('Unexpected sheet count')
const tray=trayNet(100,65,20,10)
const drawing=[...tray.map(a=>({...a,points:a.points.map(([x,y])=>[x+20,y+20])})),...registrationGuides(180,145,10,6).map(points=>({points,layer:'Guide'}))]
const packageJob={...defaults('LAS-001'),...bundle(tray),W:180,H:145,m:20,rotate:false,travelX:180,travelY:145,controller:'GRBL 1.1',q:1,name:'Open tray with registration guides',camLayer:'Cut',outline:drawing.map(a=>'M'+a.points.join('L')),roles:drawing.map(a=>a.layer)}
const carrier={...defaults('CNC-003'),...detail,q:1,board:'RP2040',axes:4,ports:[1,0,3,2],partCosts:[480,320,75,95,260],name:'Four-axis Pico carrier · example prices',intent:'New machine'}
carrier.ioMap=checkedDesign(carrier).pins
const printJob=(id,name,material,q,settings)=>({...defaults(id),name,material,q,...settings})
const press={W:640,H:450,m:8,gripper:12,bleed:3,registration:true,gap:3}
const examples={
 '11-Offset-cards':printJob('PRT-003','Business cards · work and turn','350 gsm silk',1000,{...press,w:90,h:50,duplex:'Work and turn',waste:5}),
 '12-A5-flyers':printJob('PRT-003','A5 flyers · single sided','130 gsm gloss',2500,{...press,w:148,h:210}),
 '13-Postcards':printJob('PRT-002','Postcards · work and tumble','300 gsm board',1200,{...press,w:148,h:105,duplex:'Work and tumble'}),
 '14-Guillotine':printJob('PAP-001','A4 letterheads · trim plan','100 gsm uncoated',500,{W:640,H:900,m:5,gap:0,w:210,h:297}),
 '15-Roll-fold':printJob('BND-001','DL leaflet · roll fold','150 gsm silk',750,{W:297,H:210,panels:3,foldType:'Roll',shorten:3}),
 '16-Signatures':printJob('BND-013','A5 catalogue · perfect binding','90 gsm book paper',300,{W:148,H:210,pages:120,caliper:.105,signature:16,glue:.6,allowance:6,creep:.08}),
 '17-Carton':printJob('PKG-003','Tea carton · concept net','Folding boxboard',1000,{W:720,H:510,w:70,h:110,depth:40,tab:14,gap:6,m:10,grain:'Fixed'}),
 '18-Shipping-box':printJob('PKG-004','Mailer carton · concept net','E-flute board',120,{W:1400,H:1000,w:260,h:160,depth:90,tab:30,gap:10,m:20,grain:'Fixed'}),
 '19-Labels':printJob('LBL-002','Round labels · sheet cut','Adhesive paper',96,{W:320,H:450,w:55,h:55,shape:'Ellipse',m:12,gap:6,travelX:320,travelY:450}),
 '20-Sleeve':printJob('PKG-002','Product sleeve · cut and crease','Scored board',20,{W:700,H:500,m:10,gap:6,travelX:700,travelY:500,...bundle([rect(0,0,300,100),...[80,140,220,280].map(x=>({layer:'Score',points:[[x,0],[x,100]]}))]),camLayer:'Cut'}),

 '10-Feeder-PLC':{...defaults('PAP-013'),...feedDemo(),name:'Sheet feeder · PLC training'},
 '09-Pico-controller':carrier,
 '08-Tray-and-guides':packageJob,
 '07-Mixed-sign-batch':batch,
 '06-Layered-sign':sign,
 '01-Profile-and-tabs':{...base,...detail,name:'Window frames · inside first',tabCount:4,tabHeight:1.5,tabWidth:6,side:'Outside',order:'Nearest eligible'},
 '02-Pocket-and-island':{...base,...detail,name:'Recess with island',strategy:'Pocket',cutDepth:2.5,passDepth:1.5,stepOver:48,q:1},
 '03-Drill-pattern':{...base,name:'Drill grid · partial last peck',strategy:'Drill',tool:'5 mm drill',w:5,h:5,shape:'Ellipse',diameter:5,q:24,passDepth:2.5,gap:32,controller:'GRBL 1.1 XYZ',order:'Nearest eligible'},
 '04-Hatch-sign':{...base,...detail,name:'Hatch fill with a central opening',strategy:'Hatch',tool:'0.5 mm engraving tip',diameter:.5,hatchPitch:1.2,cutDepth:.3,q:2,controller:'GRBL 1.1 XYZ'},
 '05-Vinyl-labels':{...defaults('SIG-001'),name:'Oval labels · plotter review',W:420,H:297,travelX:420,travelY:297,q:28,shape:'Ellipse',w:80,h:45,tool:'0.4 mm blade',diameter:.4,order:'Nearest eligible',controller:'HP-GL review'}
}
fs.mkdirSync('examples',{recursive:true})
for(const [file,p] of Object.entries(examples)){
 const content=JSON.stringify({version:7,project:p},null,2)+'\\n'
 const loaded=validate(JSON.parse(content).project)
 if(loaded.operations.length&&operationPlan(loaded,true).changes!==1)throw Error('Check sign operation plan')
 const layout=plan(loaded)
 if(loaded.rungs.length)scanPLC(loaded,newScan())
 if(file==='09-Pico-controller')checkedDesign(loaded)
 if(layout.k==='path'){
  if(loaded.controller!=='Unspecified'&&!dryRun(loaded))throw Error('Missing simulation')
  motion(loaded)
 }
 const path='examples/'+file+'.ocnc'
 if(process.argv.includes('--check')){
  if(fs.readFileSync(path,'utf8').replaceAll(String.fromCharCode(13),'')!==content)throw Error('Regenerate '+file)
 }else fs.writeFileSync(path,content)
 console.log(file,layout.k)
}
`)
