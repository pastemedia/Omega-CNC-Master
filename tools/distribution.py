import os
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('OMEGA_CHROME','/usr/bin/chromium'))
 p=b.new_page(has_touch=True,viewport={'width':1400,'height':920})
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
 import json,zipfile
 p.on('dialog',lambda d:d.accept())
 p.evaluate("edit('CNC-002')")
 click('Machine I/O')
 p.click('#fioApply')
 click('Electrical cabinet')
 for i in range(3):
  p.select_option('#cabAxis',str(i))
  p.fill('#cab_amps','2')
 click('DC distribution')
 assert p.locator('#cabCanvas svg g').count()==10,p.inner_text('#cabError')
 p.select_option('#cabFocus','PS2')
 assert p.locator('#cabCanvas svg g').count()==7
 p.fill('#cab_motorM','0')
 assert p.is_disabled('#cabZip')
 p.fill('#cab_motorM','10')
 p.select_option('#cabFocus','PS1')
 p.fill('#cab_terminal','1')
 assert 'Terminal rating exceeded' in p.inner_text('#cabReview')
 p.fill('#cab_terminal','5')
 p.select_option('#cabFocus','')
 p.select_option('[aria-label="Pairs per block"]',label='4')
 if os.environ.get('DC_SCREEN'):
  p.set_viewport_size({'width':1560,'height':2800})
  p.mouse.move(0,0)
  p.locator('#cabDC').evaluate("el=>el.parentElement.scrollIntoView({block:'center'})")
  p.locator('#cabDC').locator('..').screenshot(path=os.environ['DC_SCREEN'])
 with p.expect_download() as z:click('Cabinet ZIP')
 with zipfile.ZipFile(z.value.path()) as files:
  import xml.etree.ElementTree as ET
  assert not files.testzip()
  ET.fromstring(files.read('Distribution.svg'))
  assert len(files.read('DC leads.csv').splitlines())==21
  assert b'7.2' in files.read('DC budgets.csv')
  assert b'XF2.1' in files.read('Branches.csv')
  assert json.loads(files.read('Distribution.json'))['rails'][1]['volts']==24
 if os.environ.get('DC_ZIP'):z.value.save_as(os.environ['DC_ZIP'])
 click('Apply cabinet')
 click('Save project')
 p.reload()
 assert p.evaluate("saved[0].p.cabinet.dc.motorM===10 && saved[0].p.cabinet.dc.ways===4")
 assert not errors,errors
 print('Distribution passed')
