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
