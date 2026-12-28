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
 import json,zipfile
 click('Guided machine build')
 p.locator('#mb_machineModel').fill('Workshop router')
 for key,n in [('travelX',600),('travelY',400),('travelZ',60),('maxFeed',1200)]:
  p.locator('#mb_'+key).fill(str(n))
 click('Review wiring')
 p.locator('#wireApply').click()
 click('Run virtual PLC checks')
 assert 'UNDETECTED' in p.locator('dialog pre').inner_text()
 click('Close')
 p.locator('#ubNotes').fill('Review switch wiring with technician')
 assert p.locator('[data-build="32"]').count()==1
 p.locator('[data-build="32"]').click()
 assert p.locator('#mbBoard').is_visible()
 click('← Build overview')
 click('Save project')
 p.reload()
 p.locator('aside button').filter(has_text='My projects').click()
 p.locator('.card').first.click()
 click('Guided build')
 assert p.locator('#ubNotes').input_value()=='Review switch wiring with technician'
 assert 'Resume · Controller board' in p.locator('.ubGrid').inner_text()
 if os.environ.get('BUILD_SCREEN'):
  p.set_viewport_size({'width':1450,'height':1600})
  p.wait_for_timeout(3900)
  p.locator('.ubGrid').screenshot(path=os.environ['BUILD_SCREEN'])
 with p.expect_download() as pack:p.locator('#ubZip').click()
 with zipfile.ZipFile(pack.value.path()) as z:
  assert not z.testzip()
  assert json.loads(z.read('Machine.ocnc'))['project']['buildPlan']['step']==32
  assert not json.loads(z.read('Review.json'))['omitted']
  assert 'Calibration/Virtual-PLC.txt' in z.namelist()
  assert 'Service/Service.csv' in z.namelist()
 click('All tools')
 click('Library')
 click('Guided machine build')
 p.locator('#mb_id').select_option('BND-001')
 values21=dict(machineModel='Finishing station',make='Example',revision='A',firmware='Study',W=600,H=400,q=120,w=200,h=100,m=0,panels=3,pages=128,caliper=0.1,glue=1,allowance=2,marks='100 310',belt=650,speed=9,spacing=50,capacity=600)
 for el in p.locator('dialog input[id^="fin_"]').all():
  el.fill(str(values21[el.get_attribute('id')[4:]]))
 click('Create finishing project')
 assert p.locator('[data-build="19"]').count()==1
 assert p.locator('[data-build="31"]').count()==0
 assert not errors,errors
 print('Guided CNC and finishing routes passed')
