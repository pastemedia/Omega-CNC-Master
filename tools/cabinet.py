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
 click('Electrical cabinet')
 assert p.locator('[data-device]').count()==8,p.locator('#cabError').inner_text()
 p.locator('#cabW').fill('110')
 click('Auto arrange')
 assert p.locator('#cabW').input_value()=='110'
 p.locator('#cab_pulse').fill('5')
 for i in range(3):
  p.locator('#cabAxis').select_option(str(i))
  p.locator('#cab_amps').fill('1.5')
 assert '5.4 A' in p.locator('#cabBudget').inner_text()
 p.locator('#cabPreset').select_option(index=5)
 assert 'Supply outside' in p.locator('#cabReview').inner_text()
 p.locator('#cabPreset').select_option(index=3)
 p.locator('#cabAxis').select_option('0')
 if os.environ.get('CAB_SCREEN'):
  p.set_viewport_size({'width':1560,'height':1600})
  p.locator('.cabGrid').screenshot(path=os.environ['CAB_SCREEN'])
 p.locator('[data-device="2"]').scroll_into_view_if_needed()
 box=p.locator('[data-device="2"]').bounding_box()
 x,y=box['x']+16,box['y']+20
 p.mouse.move(x,y)
 p.mouse.down()
 p.mouse.move(x+105,y,steps=6)
 p.mouse.up()
 assert 'overlap' in p.locator('#cabReview').inner_text()
 click('Auto arrange')
 assert 'overlap' not in p.locator('#cabReview').inner_text()
 click('Harness')
 assert '15 / 15 linked' in p.locator('#cabStats').inner_text()
 p.locator('#cabTrace').select_option('W0101')
 assert p.locator('#cabCanvas polyline').count()==1
 p.locator('#cab_limit').fill('1')
 assert 'exceeds the planning limit' in p.locator('#cabReview').inner_text()
 p.locator('#cab_limit').fill('30')
 p.locator('#cab_tail').fill('35')
 p.get_by_label('Terminal ends',exact=True).select_option(label='Ferrule')
 assert '30 proposed ferrules' in p.locator('#cabStats').inner_text()
 if os.environ.get('ROUTE_SCREEN'):
  p.set_viewport_size({'width':1500,'height':1800})
  p.evaluate('scrollTo(0,0)')
  p.locator('#cabHarness').locator('..').screenshot(path=os.environ['ROUTE_SCREEN'])
 click('Lengths')
 assert p.locator('#cabCanvas tbody tr').count()==30
 click('Signal plan')
 assert 'X1.1' in p.locator('#cabCanvas').inner_text()
 p.get_by_label('STEP source',exact=True).select_option(label='Open')
 assert 'Open' in p.locator('#cabCanvas').inner_text()
 click('Continuity')
 assert '14 / 15 linked' in p.locator('#cabStats').inner_text()
 assert 'Open' in p.locator('#cabCanvas').inner_text()
 click('Ends')
 assert p.locator('#cabCanvas tbody tr').count()==58
 click('Wires')
 assert p.locator('#cabCanvas tbody tr').count()==29
 click('Parts')
 assert 'A4988' in p.locator('#cabCanvas').inner_text()
 click('Apply cabinet')
 click('Save project')
 with p.expect_download() as z:click('Cabinet ZIP')
 with zipfile.ZipFile(z.value.path()) as files:
  import xml.etree.ElementTree as ET
  assert not files.testzip()
  assert b'14 of 15 linked' in files.read('Assembly.html')
  assert len(files.read('Lengths.csv').splitlines())==30
  assert files.read('Ends.csv').count(b'Ferrule')==29
  if os.environ.get('ROUTE_ZIP'):
   import shutil
   shutil.copy(z.value.path(),os.environ['ROUTE_ZIP'])
  for name in ['Signal-plan.svg','Backplate.svg','Labels.svg','Routes.svg']:ET.fromstring(files.read(name))
  assert b'W0102' in files.read('Wires.csv')
  assert b'W0101' not in files.read('Wires.csv')
  assert len(files.read('Labels.csv').splitlines())==59
 click('Apply and test in twin')
 assert p.locator('#dt_step').input_value()=='-1'
 click('End')
 assert 'following error' in p.locator('#dtNotice').inner_text()
 assert p.evaluate('!job.digitalTwin && job.cabinet.rows[0].step===-1')
 p.reload()
 assert p.evaluate('saved[0].p.cabinet.rows[0].step===-1')
 assert p.evaluate('saved[0].p.cabinet.harness.tail===35')
 assert not errors,errors
 print('Cabinet layout, signal mapping, ZIP and twin passed')
