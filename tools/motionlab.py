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
 click('Controller program')
 assert 'Ready' in p.inner_text('#mlState'),p.inner_text('#mlState')
 p.locator('#mlTest').click()
 assert '29 / 29' in p.inner_text('#mlChecks')
 assert p.locator('#mlBoards tbody tr').count()==9
 p.locator('#mlTabs button').nth(2).click()
 p.get_by_label('X target',exact=True).fill('150')
 assert p.locator('#mlZip').is_disabled()
 p.get_by_label('X target',exact=True).fill('24')
 p.locator('#mlDiagram [data-contact="2,0"]').click()
 assert 'Will block' in p.inner_text('#mlState')
 p.locator('#mlJoin').select_option('OR')
 assert 'Normal finish' in p.inner_text('#mlState')
 p.locator('#mlJoin').select_option('AND')
 p.locator('#mlEdit .mlContact select').first.select_option('ON')
 p.locator('#mlAt').select_option(index=2)
 p.locator('#mlFault').select_option('Guard opened')
 p.locator('#mlTime').press('End')
 assert 'Guard open' in p.inner_text('#mlState') and 'Outputs off' in p.inner_text('#mlState')
 with p.expect_download() as archive:p.locator('#mlZip').click()
 import xml.etree.ElementTree as ET
 with zipfile.ZipFile(archive.value.path()) as f:
  assert not f.testzip()
  assert b'Guard open' in f.read('Trace.csv')
  assert all(row['pass'] for row in json.loads(f.read('Checks.json')))
  for file in ['Ladder.svg','Wiring.svg']:ET.fromstring(f.read(file))
 p.locator('#mlApply').click()
 assert p.evaluate('job.motionLab.steps[2].target[0]===24')
 p.on('dialog',lambda d:d.accept())
 p.locator('#mlCopy').click()
 assert p.evaluate('tab===12 && job.rungs.length===10')
 click('Controller program')
 assert p.locator('#mlDiagram svg').count()==1
 p.set_viewport_size({'width':850,'height':700})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
 assert not errors,errors
