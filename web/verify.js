const imageTargets={
 'Uno R3 · ATmega328P':['HEX',32768,512],
 'Nano Classic · ATmega328P':['HEX',32768,2048],
 'Mega 2560':['HEX',262144,8192],
 RP2040:['UF2',2097152,0],
 'Pico W':['UF2',2097152,0]
}
function imageReview(board,bytes,record){
 const spec=imageTargets[board]
 if(!spec||!Object.hasOwn(imageTargets,board))throw Error('No image check for this platform')
 if(!bytes.length||bytes.length>5e6)throw Error('Use a nonempty file under 5 MB')
 const [format,capacity,reserved]=spec,seen=new Uint8Array(capacity)
 let first=capacity,last=-1,size=0
 function region(at,length){
  if(!length||at<0||at+length>capacity)throw Error('Payload outside target flash')
  for(let j=at;j<at+length;j++){
   if(seen[j])throw Error('Overlapping image addresses')
   seen[j]=1
  }
  first=Math.min(first,at);last=Math.max(last,at+length-1);size+=length
 }
 if(format==='HEX'){
  let base=0,eof=false
  for(const [i,s] of new TextDecoder().decode(bytes).split(/\r?\n/).entries()){
   if(!s)continue
   const bad=()=>{throw Error('Invalid HEX record or checksum at line '+(i+1))}
   if(eof||s.length>521||!/^:(?:[a-fA-F0-9]{2}){5,}$/.test(s))bad()
   const a=s.slice(1).match(/../g).map(v=>parseInt(v,16)),[n,h,l,type]=a,offset=h*256+l
   if(n+5!==a.length||a.reduce((x,y)=>x+y,0)%256)bad()
   if(type===0){region(base+offset,n);record?.(base+offset,a.slice(4,4+n))}
   else if(type===1&&!n&&!offset)eof=true
   else if((type===2||type===4)&&n===2&&!offset)base=(a[4]*256+a[5])*(type===2?16:65536)
   else bad()
  }
  if(!eof||!size)throw Error('Missing HEX data or end record')
 }else{
  if(bytes.length%512)throw Error('Incomplete UF2 blocks')
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),count=bytes.length/512,numbers=new Set()
  for(let i=0;i<count;i++){
   const word=n=>view.getUint32(i*512+n,true)
   if(word(0)!==0x0a324655||word(4)!==0x9e5d5157||word(508)!==0x0ab16f30||
    word(8)!==0x2000||word(28)!==0xe48bff56||word(16)!==256||word(12)%256||
    word(24)!==count||word(20)>=count||numbers.has(word(20)))throw Error('Invalid RP2040 UF2 block '+(i+1)+' or unsupported format')
   numbers.add(word(20));region(word(12)-0x10000000,256)
   record?.(word(12)-0x10000000,bytes.subarray(i*512+32,i*512+288))
  }
 }
 const warnings=[]
 if(first!==0)warnings.push('No data at flash offset zero.')
 if(last-first+1!==size)warnings.push('Address range contains gaps.')
 if(reserved&&last>=capacity-reserved)warnings.push('Overlaps the assumed '+reserved+' byte bootloader region. Verify the exact bootloader and fuse configuration.')
 return {format,size,capacity,first,last,warnings}
}
function firmwareCheck(){
 const board=job.board
 show('Firmware file inspection','<p>'+esc(board)+' · '+imageTargets[board][0]+' · Read the file locally without connecting a device. Structural checks cannot confirm the exact board, clock, pin mapping, firmware behaviour or authenticity.</p><input id="imageFile" type="file" accept=".'+imageTargets[board][0].toLowerCase()+'"><pre id="imageReport"></pre><button id="imageSave" disabled>Download inspection</button>')
 const file=$('#imageFile'),out=$('#imageReport'),save=$('#imageSave')
 file.onchange=async()=>{
  const f=file.files[0];save.disabled=true;out.textContent=''
  if(!f)return
  try{
   if(f.size>5e6)throw Error('File exceeds 5 MB')
   const bytes=new Uint8Array(await f.arrayBuffer())
   if(f!==file.files[0])return
   const r=imageReview(board,bytes)
   out.textContent=[f.name,board,r.format+' structure checked · '+r.size+' bytes of '+r.capacity,'Flash offsets '+r.first+' to '+r.last,...r.warnings,'Target compatibility unverified. Nothing was written.'].join('\n')
   save.disabled=false
  }catch(e){if(f===file.files[0])out.textContent=e.message}
 }
 save.onclick=()=>download('Image-inspection.txt',out.textContent)
}
function measurementReview(scale,target,readings,tolerance){
 if(!Number.isFinite(tolerance)||tolerance<=0||!Array.isArray(readings)||readings.length<3||readings.length>20)throw Error('Enter 3–20 readings and a positive tolerance')
 for(const n of readings)axisScale(scale,target,n)
 const mean=readings.reduce((a,b)=>a+b,0)/readings.length
 const spread=Math.max(...readings)-Math.min(...readings)
 const unstable=spread>tolerance+1e-9
 const within=readings.every(n=>Math.abs(n-target)<=tolerance+1e-9)
 return {mean,spread,error:mean-target,unstable,within,suggested:unstable||within?null:axisScale(scale,target,mean)}
}
function repeatability(){
 show('Axis calibration','<p>Use repeated measurements of the same requested distance, taken in the same direction. Enter lengths in mm. This worksheet sends no motion or configuration commands.</p><div class="fields"><label>Axis<select id="measureAxis"><option>X</option><option>Y</option><option>Z</option></select></label><label>Current steps/mm<input id="measureScale" type="number" step="any"></label><label>Requested distance<input id="measureTarget" type="number" step="any"></label><label>Tolerance ± mm<input id="measureTolerance" type="number" step="any"></label></div><label>Measured distances · separate with spaces or new lines<textarea id="measureData" rows="3"></textarea></label><button id="measureRun">Compare readings</button><pre id="measureResult"></pre><button disabled id="measureSave">Save measurement report</button>')
 const out=$('#measureResult'),save=$('#measureSave')
 for(const el of modal.querySelectorAll('input,textarea,select'))el.oninput=()=>{out.textContent='';save.disabled=true}
 $('#measureRun').onclick=()=>{
  save.disabled=true
  try{
   const [scale,target,tol]=['Scale','Target','Tolerance'].map(k=>$('#measure'+k).valueAsNumber)
   const data=$('#measureData').value.trim().split(/\s+/).map(Number),r=measurementReview(scale,target,data,tol)
   out.textContent=[job.name+' · '+$('#measureAxis').value+' axis',scale+' steps/mm · target '+target+' ± '+tol+' mm','Readings · '+data.join(', '),'Mean '+r.mean.toFixed(5)+' · error '+r.error.toFixed(5)+' · spread '+r.spread.toFixed(5)+' mm',
    r.unstable?'Spread exceeds tolerance. Check mechanical play, missed steps and measurement consistency before recalibrating.':r.within?'All readings within tolerance. No change suggested.':'Review '+r.suggested+' steps/mm. Verify units and drive mechanics independently.','No settings applied.'].join('\n')
   save.disabled=false
  }catch(e){out.textContent=e.message}
 }
 save.onclick=()=>download('Axis-measurements.txt',out.textContent)
}
