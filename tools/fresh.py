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
 p.locator('.card').nth(1).click()
 import json,zipfile
 click('Fresh chip')
 assert 'DIP-28' in p.inner_text('#fcTitle'),p.inner_text('#fcAlert')
 def step(i):p.locator('#fcSteps button').nth(i).click()
 def fill(k,n):p.locator('#fc_'+k).fill(str(n))
 step(1)
 fill('cl',18)
 fill('stray',4)
 assert '28 pF' in p.inner_text('#fcStats')
 step(2)
 fill('load',100)
 fill('capacity',90)
 assert 'exceeds' in p.inner_text('#fcAlert')
 fill('capacity',250)
 step(3)
 fill('railRead',5)
 fill('freqRead',14)
 assert 'Outside tolerance' in p.inner_text('#fcAlert')
 fill('freqRead',16)
 assert 'Outside tolerance' not in p.inner_text('#fcAlert')
 p.locator('#fcRun').click()
 assert '0 open nets' in p.inner_text('#fcTrial')
 assert 'Manufacturing blocked' in p.inner_text('#fcTrial')
 p.locator('#mrNet').select_option('VCC')
 assert p.locator('#mrMap polyline').count()>0
 p.locator('#mrFace').select_option('B.Cu')
 assert 'F.Cu' not in p.locator('#mrMap').inner_text()
 p.locator('#mrNet').select_option('All')
 p.locator('#mrFace').select_option('Both')
 if os.environ.get('FRESH_SCREEN'):
  p.set_viewport_size({'width':1500,'height':3000})
  p.evaluate('scrollTo(0,0)')
  p.locator('#fcRouting').screenshot(path=os.environ['FRESH_SCREEN'])
 with p.expect_download() as z:p.locator('#fcZip').click()
 with zipfile.ZipFile(z.value.path()) as f:
  import xml.etree.ElementTree as ET
  ET.fromstring(f.read('Package.svg'))
  assert len(f.read('Pins.csv').splitlines())==29
  assert b'28 pF' in f.read('Motherboard.kicad_sch')
  ET.fromstring(f.read('Trial.svg'))
  assert json.loads(f.read('Readiness.json'))['open']==[]
  assert b'(segment ' in f.read('Trial.kicad_pcb')
  assert 'Omega.pretty/U1.kicad_mod' in f.namelist()
  assert not f.testzip()
 p.locator('#fcTransfer').click()
 assert p.evaluate('job.preparation.plan.probe==="AVR ISP" && job.preparation.done===0')
 click('Save project')
 p.reload()
 assert p.evaluate('saved[0].p.fresh.freqRead===16')
 assert not errors,errors
 print('Fresh study, diagnostics, KiCad ZIP, plan transfer and save passed')
