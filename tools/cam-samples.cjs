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
const examples={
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
 if(file==='10-Feeder-PLC'){scanPLC(loaded,newScan());console.log(file,'virtual scan');continue}
 if(file==='09-Pico-controller')checkedDesign(loaded)
 else if(!dryRun(loaded))throw Error('Missing simulation')
 console.log(file,motion(loaded).moves.length,'moves')
 fs.writeFileSync('examples/'+file+'.ocnc',content)
}
`)
