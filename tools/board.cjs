const fs=require('fs')
eval(['catalog','cam','process','nest','engine','hardware','traces'].map(n=>fs.readFileSync('web/'+n+'.js','utf8')).join('\n')+`
for (let axes of [2,3]) fs.writeFileSync(process.argv[2]+'/avr'+axes+'.kicad_pcb',pcb({...defaults('CNC-002'),axes}))
`)
