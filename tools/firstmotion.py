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
 click('Machine setup wizard')
 for step in range(4):p.click('#swNext')
 p.click('#swMotion')
 assert p.is_enabled('#fmZip')
 p.select_option('#fmScenario','No contact')
 assert 'exhausted' in p.inner_text('#fmTrace')
 assert p.is_disabled('#fmPlay')
 p.select_option('#fmScenario','Normal')
 p.click('#fmPlay')
 p.locator('#fmPlay').filter(has_text='Stop preview').wait_for()
 p.locator('#fmPlay').filter(has_text='Play stroke').wait_for()
 p.select_option('#fmkind','Pulse servo')
 p.select_option('#fmmechanism','Belt')
 p.fill('#fmpulses','8000')
 assert '80' in p.inner_text('#fmStats')
 p.fill('#fmFrame','0')
 assert '2 mm' in p.inner_text('#fmResult')
 p.fill('#fmFrame','40')
 assert '12 mm' in p.inner_text('#fmResult')
 p.fill('#fmforward','10')
 p.select_option('#fmreverse','Yes')
 assert p.input_value('#fmforward')==''
 for i in range(3):
  p.locator('#fmTabs button').nth(i).click()
  for k,x in dict(direction='As expected',idle='Low',hit='High',released='Low').items():
   p.select_option('#fm'+k,x)
  p.fill('#fmforward','10.01')
  p.fill('#fmback','10')
  assert 'Proposed scale' in p.inner_text('#fmCal')
 p.locator('#fmTabs button').first.click()
 assert 'Worksheet matched' in p.inner_text('#fmStatus'),p.inner_text('#fmIssues')
 p.select_option('#fmhead','Spindle')
 p.select_option('#fmtool','Q2')
 p.fill('#fmlimit','24000')
 p.fill('#fmtarget','12000')
 p.select_option('#fmaux','Vacuum')
 p.select_option('#fmchannel','Q2')
 assert 'share' in p.inner_text('#fmIssues')
 p.select_option('#fmhead','No head')
 p.select_option('#fmchannel','Q3')
 assert 'Worksheet matched' in p.inner_text('#fmStatus')
 if os.environ.get('MOTION_SCREEN'):
  p.set_viewport_size({'width':1490,'height':1350})
  p.locator('dialog').screenshot(path=os.environ['MOTION_SCREEN'])
 with p.expect_download() as bundle:p.click('#fmZip')
 with zipfile.ZipFile(bundle.value.path()) as z:
  assert not z.testzip()
  assert len(z.read('Scenarios.csv').splitlines())==19
  assert len(z.read('Stroke.csv').splitlines())==124
  assert json.loads(z.read('Study.ocnc'))['project']['firstMotion']['observations'][0]['reverse']
 if os.environ.get('MOTION_ZIP'):bundle.value.save_as(os.environ['MOTION_ZIP'])
 p.click('#fmKeep')
 click('Save project')
 p.reload()
 p.evaluate("()=>edit(saved[0].p.id,'',saved[0].p)")
 click('Commissioning suite')
 p.click('#hubMotion')
 assert p.input_value('#fmforward')=='10.01'
 assert 'Worksheet matched' in p.inner_text('#fmStatus'),p.inner_text('#fmStatus')
 assert not errors,errors
 print('First motion, sensor diagnostics and calibration passed')
