import os
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('OMEGA_CHROME','/usr/bin/chromium'))
 p=b.new_page(viewport={'width':1400,'height':920})
 errors=[]
 def error(e):
  errors.append(str(e));print('ERR',e)
 p.on('pageerror',error)
 p.on('console',lambda x:print(x.text[:160]) if x.type=='error' else None)
 p.set_default_timeout(20000)
 p.route('http://localhost/**',lambda r:r.fulfill(path='Omega.html',content_type='text/html'))
 p.goto('http://localhost/',timeout=90000)
 print(p.locator('body').inner_text()[:100])
 def click(label):
  button=p.get_by_text(label,exact=True).first
  button.evaluate("b=>b.scrollIntoView({block:'center'})")
  button.click()
 from pathlib import Path
 import json,zipfile
 p.on('dialog',lambda d:d.accept())
 p.evaluate("""()=>{
  const q=setupMachineProject(wizardSeed('PKG-036')).p
  q.sequenceCore.steps[0].logic={...vlDefault(),kind:'Motor',count:2}
  edit(q.id,'',q)
 }""")
 click('Build manager')
 p.click('#bldVariants')
 assert p.locator('#mvList button').count()==7
 assert p.is_enabled('#mvZip')
 root=Path(os.environ['OMEGA_EMBED'])
 p.locator('#mvList button').first.click()
 assert p.is_disabled('#mvStage')
 p.select_option('#mvMode','Fresh')
 p.select_option('#mvProbe','1')
 assert p.is_disabled('#mvZip')
 p.click('#mvSelect')
 assert '6 selected' in p.inner_text('#mvSummary')
 p.click('#mvReset')
 p.click('#mvSelect')
 for i in range(3):
  p.locator('#mvList button').nth(i).click()
  p.set_input_files('#mvElf',root/('variant'+str(i))/'build.elf')
  p.locator('#mvSummaryBoard').filter(has_text='CRC32').wait_for()
 assert p.is_enabled('#mvStage')
 import base64,hashlib
 enc=lambda n:base64.b64encode(n).decode()
 def boot(high):
  cap=dict(format='omega-avr-1',board='Mega 2560',unit='DEMO-92',time='2025-01-01T00:00:00.000Z',signature='1E9801',config=[255,high,255,255],flash=enc(b'Z'*262144),eeprom=enc(b'\xff'*4096))
  cap['sha256']=hashlib.sha256(json.dumps(cap,separators=(',',':')).encode()).hexdigest()
  p.set_input_files('#mvBackup',dict(name='backup.json',mimeType='application/json',buffer=json.dumps(cap).encode()))
 boot(218)
 p.locator('#mvBootInfo').filter(has_text='differs').wait_for()
 assert p.is_disabled('#mvZip')
 boot(216)
 p.locator('#mvBootInfo').filter(has_text='Layout checks matched').wait_for()
 assert p.is_enabled('#mvZip')
 p.click('#mvClear')
 p.fill('#mvVersion','carton-r1')
 if os.environ.get('VARIANT_SCREEN'):
  p.set_viewport_size({'width':1450,'height':1060})
  p.locator('dialog').screenshot(path=os.environ['VARIANT_SCREEN'])
 with p.expect_download() as download:p.click('#mvZip')
 with zipfile.ZipFile(download.value.path()) as z:
  assert not z.testzip()
  assert len([x for x in z.namelist() if x.endswith('/Project.ocnc')])==7
  assert z.read('Targets.csv').count(b'Measured')==3
  checkpoint=z.read('03-Mega/Checkpoint.json')
  assert z.read('03-Mega/build.elf')==(root/'variant2'/'build.elf').read_bytes()
 if os.environ.get('VARIANT_ZIP'):download.value.save_as(os.environ['VARIANT_ZIP'])
 p.select_option('#mvOpt','2')
 assert 'CRC32' not in p.inner_text('#mvSummaryBoard')
 p.click('#mvStage')
 assert p.input_value('#bldOpt')=='2'
 p.click('#bldVariants')
 def restore(data):
  p.set_input_files('#mvCheckpoint',dict(name='Checkpoint.json',mimeType='application/json',buffer=data))
 bad=json.loads(checkpoint)
 bad['build']['memory']['flash']+=1
 restore(json.dumps(bad).encode())
 p.locator('#mvStatus').filter(has_text='Rejected').wait_for()
 restore(checkpoint)
 p.locator('#bldMemory').filter(has_text='Within modeled').wait_for()
 assert p.input_value('#bldOpt')=='s'
 p.click('#bldApply')
 click('Save project')
 p.reload()
 assert p.evaluate("saved[0].p.sequenceCore.steps[0].logic.count===2 && !!saved[0].p.embedded.elf")
 assert not errors,errors
 print('Multi-controller builds and checkpoint rollback passed')
 p.evaluate("()=>edit(saved[0].p.id,'',saved[0].p)")
 click('Build manager')
 p.fill('#bldName','bench-97')
 p.click('#bldKeep')
 p.click('#bldRecovery')
 assert p.is_visible('#rcHome')
 p.click('#rcToggle')
 p.fill('#cdunit','DEMO-95')
 p.fill('#cdidentity','1E9801')
 p.fill('#cdvolts','5')
 p.fill('#cdclock','16')
 p.select_option('#cdmode','Fresh')
 p.select_option('#cdprobe','1')
 assert p.is_disabled('#cdApply')
 p.select_option('#cdprobe','0')
 assert p.is_enabled('#cdApply')
 p.fill('#cdexpectedFuses','abcd')
 assert p.is_disabled('#cdApply')
 p.fill('#cdexpectedFuses','ffd9ffff')
 application=base64.b64decode(p.evaluate("""()=>{
  const q=saved[0].p
  const r=ebRecipe(q,q.embedded)
  return btoa(String.fromCharCode(...ebInspect(r,Uint8Array.from(atob(q.embedded.elf),c=>c.charCodeAt(0))).image))
 }"""))
 def upload(k,name,data):
  p.set_input_files('#cdFile'+k,dict(name=name,mimeType='application/octet-stream',buffer=data))
 def readback(k,i,changed=False,invalid=False):
  flash=b'\xff'*262144
  if k=='after':flash=application+flash[len(application):-8192]+b'B'*8192
  cap=dict(format='omega-avr-1',board='Mega 2560',unit='DEMO-95',time=f'2025-01-01T00:00:0{i}.000Z',signature='1E9801',config=[255,217,255,255],flash=enc(flash),eeprom=enc((b'0' if changed else b'\xff')+b'\xff'*4095))
  cap['sha256']='invalid' if invalid else hashlib.sha256(json.dumps(cap,separators=(',',':')).encode()).hexdigest()
  upload(k,k+'.json',json.dumps(cap).encode())
 upload('app','application.bin',application)
 upload('loader','loader.bin',b'B'*8192)
 for i,k in enumerate(['before','again','after','restored']):readback(k,i)
 p.locator('#cdStatus').filter(has_text='comparisons matched').wait_for()
 readback('restored',3,True)
 p.locator('#cdChecks').filter(has_text='EEPROM changed').wait_for()
 readback('restored',3,False,True)
 p.locator('#cdNotice').filter(has_text='checksum').wait_for()
 assert 'Hold' in p.inner_text('#cdStatus')
 readback('restored',3)
 p.locator('#cdStatus').filter(has_text='comparisons matched').wait_for()
 if os.environ.get('CHIP_SCREEN'):
  p.set_viewport_size({'width':1490,'height':1480})
  p.locator('dialog').screenshot(path=os.environ['CHIP_SCREEN'])
 with p.expect_download() as review:p.click('#cdZip')
 with zipfile.ZipFile(review.value.path()) as z:
  assert str(len(application)).encode() in z.read('Checks.csv').splitlines()[1]
  assert json.loads(z.read('Build.json'))['issues']==[]
  assert z.read('Captures.csv').count(b'2025-01-01')==4
  assert not any(enc(b'B'*512).rstrip('=').encode() in z.read(n) for n in z.namelist())
 if os.environ.get('CHIP_ZIP'):review.value.save_as(os.environ['CHIP_ZIP'])
 p.click('#rcToggle')
 assert p.is_enabled('#rcBackup')
 assert p.input_value('#rcVersion')=='bench-97'
 def reference(value):
  p.set_input_files('#rcReference',dict(name='reference.bin',mimeType='application/octet-stream',buffer=value*8192))
 reference(b'X')
 p.locator('#rcEvidence').filter(has_text='Loader differs').wait_for()
 reference(b'B')
 p.locator('#rcLoader').filter(has_text='Reference matched').wait_for()
 assert 'evidence matched' in p.inner_text('#rcStatus')
 p.fill('#rcCut',str(len(application)))
 assert 'Boot' in p.inner_text('#rcAt')
 p.fill('#rcRestore','1')
 p.select_option('#rcBoard','STM32')
 p.fill('#rcUnit','DEMO-95')
 assert p.is_disabled('#rcExport')
 p.fill('#rcUnit','REPLACEMENT-97')
 assert p.is_enabled('#rcExport')
 if os.environ.get('RECOVERY_SCREEN'):
  p.set_viewport_size({'width':1430,'height':1340})
  p.locator('dialog').screenshot(path=os.environ['RECOVERY_SCREEN'])
 with p.expect_download() as pair:p.click('#rcBackup')
 with zipfile.ZipFile(pair.value.path()) as z:
  for line in z.read('SHA256SUMS.txt').decode().splitlines():
   digest,name=line.split()
   assert hashlib.sha256(z.read(name)).hexdigest()==digest
   assert json.loads(z.read(name))['unit']=='DEMO-95'
 with p.expect_download() as report:p.click('#rcZip')
 with zipfile.ZipFile(report.value.path()) as z:
  r=json.loads(z.read('Recovery.json'))
  assert r['simulation']['remaining']['bytes']>0 and r['simulation']['region']=='Boot'
  assert not r['issues'] and r['version']=='bench-97'
  assert not any(b'/'*128 in z.read(n) for n in z.namelist())
 if os.environ.get('RECOVERY_REPORT'):report.value.save_as(os.environ['RECOVERY_REPORT'])
 with p.expect_download() as draft:p.click('#rcExport')
 with zipfile.ZipFile(draft.value.path()) as z:
  target=json.loads(z.read('Replacement.ocnc'))['project']
  assert target['board']=='STM32' and target['rehearsal']['unit']=='REPLACEMENT-97'
  assert not target['embedded'].get('elf') and not target.get('buildHistory')
  assert p.evaluate("q=>validate(q).board",target)=='STM32'
 p.click('#rcToggle')
 readback('again',1,True)
 p.locator('#cdChecks').filter(has_text='EEPROM changed').wait_for()
 p.click('#rcToggle')
 assert p.is_disabled('#rcBackup')
 p.click('#rcToggle')
 p.select_option('#cdreserve','4096')
 assert 'Hold' in p.inner_text('#cdStatus')
 p.click('#cdApply')
 assert p.input_value('#bldBoot')=='4096'
 assert 'Compile or load' in p.inner_text('#bldMemory')
 click('Save project')
 p.reload()
 assert p.evaluate("saved[0].p.rehearsal.unit==='DEMO-95' && saved[0].p.rehearsal.expectedFuses==='FFD9FFFF' && !saved[0].p.embedded.elf")
 assert not errors,errors
 print('Chip wizard and recovery checks passed')
