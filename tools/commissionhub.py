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
 p.evaluate("edit('CNC-002','',setupMachineProject(wizardSeed('CNC-002')).p)")
 click('Commissioning suite')
 assert p.is_disabled('#hubFive')
 p.click('#hubSeed')
 assert p.is_enabled('#hubFive')
 p.click('#hubNext')
 p.fill('#hubNote','Check driver ratings against the datasheet')
 p.click('#hubRecord')
 p.click('#hubBack')
 assert 'Note saved' in p.inner_text('#hubNav')
 p.locator('[data-hub="I0"]').check()
 p.locator('[data-hub="I1"]').check()
 p.click('#hubFive')
 assert 'Scan 5' in p.inner_text('#hubState')
 assert 'Q0 · 1' in p.inner_text('#hubReadings')
 p.select_option('#hubFault','4')
 p.click('#hubStep')
 assert 'OPEN' in p.inner_text('#hubReadings')
 if os.environ.get('HUB_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#hubHome').screenshot(path=os.environ['HUB_SCREEN'])
 p.locator('[data-hub="I3"]').press('End')
 p.click('#hubStep')
 assert 'inhibited' in p.inner_text('#hubState')
 p.locator('[data-hub="I3"]').press('Home')
 p.click('#hubStep')
 p.click('#hubAck')
 assert 'No latched' in p.inner_text('#hubState')
 with p.expect_download() as archive:p.click('#hubZip')
 if os.environ.get('HUB_ZIP'):archive.value.save_as(os.environ['HUB_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert z.testzip() is None
  review=json.loads(z.read('Review.json'))
  assert not review['omitted'] and not review['unavailable']
  assert all(any(k.startswith(folder+'/') for k in z.namelist()) for folder in ['Board','Controller','Embedded','Axes'])
  assert b'Check driver' in z.read('Suite/Review.csv')
  assert b'OPEN' in z.read('Field/Test.csv')
  assert b'Q0' in z.read('Bus/Reads.csv') and b'Q0' in z.read('Panel/Display.csv')
  assert b'Drives/Move.csv' in z.read('Handoff.html')
  assert len(z.read('Suite/Inputs.csv').splitlines())==10
 click('Save project')
 assert p.is_disabled('#hubSeed')
 p.click('#hubNext')
 assert 'Check driver' in p.input_value('#hubNote')
 p.get_by_text('Drives · Applied',exact=True).click()
 assert p.is_visible('#dvtMetrics')
 click('Commissioning suite')
 assert p.inner_text('#hubTitle')=='Electronics'
 assert not errors,errors
 print('Commissioning suite passed')
