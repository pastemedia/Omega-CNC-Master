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
 click('Commissioning')
 def fill(key,value):
  control=p.locator('#acEdit [data-field="'+key+'"]')
  if control.evaluate('e=>e.tagName')=='SELECT':control.select_option(value)
  else:control.fill(value)
 for key,value in dict(planned='Normal',reported='Normal',motion='Correct',travel='600',actual='600',scale='200',readback='200',target='100',tol='0.05',trials='99.80 99.81 99.79',losses='0.02 0.01 0.02',gap='0.04',returns='0.01 -0.01 0',home='0.02',idle='Low',trip='High',released='Low').items():fill(key,value)
 assert '200.401' in p.inner_text('#acResults'),p.inner_text('#acResults')
 fill('released','High')
 assert 'failed to release' in p.inner_text('#acResults') and '200.401' not in p.inner_text('#acResults')
 fill('released','Low')
 click('Gantry')
 for key,value in dict(width='300',height='400',first='500',second='500.2',left='0',right='0.01',square='0.05',skew='0.03').items():fill(key,value)
 assert 'diagonal difference 0.2' in p.inner_text('#acResults')
 click('Acceptance')
 fill('asset','Test 36');fill('inspector','Test inspector');fill('date','2026-01-16')
 p.locator('#acApply').click()
 assert p.evaluate('job.acceptance.asset==="Test 36"')
 with p.expect_download() as z:p.locator('#acZip').click()
 with zipfile.ZipFile(z.value.path()) as f:
  assert not f.testzip()
  assert 'Test 36' in f.read('Acceptance.html').decode()
  assert json.loads(f.read('Inspection.json'))['runs'][0]['distance']['suggested']==200.401
  assert b'Gantry alignment' in f.read('Measurements.csv')
 click('Firmware studio')
 p.locator('#fwRun').click()
 assert 'PULSE' in p.inner_text('#fwState')
 click('Commissioning')
 assert p.locator('[data-field=target]').input_value()=='100'
 p.evaluate("job.revision='New revision';editor()")
 assert 'Outdated' in p.inner_text('#acStatus')
 assert p.locator('#acApply').is_disabled()
 assert not errors,errors
 p.set_viewport_size({'width':850,'height':700})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
