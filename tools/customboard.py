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
 click('Board studio')
 original=p.evaluate('JSON.stringify(job)')
 p.click('#mbCustom')
 p.select_option('#cbBoard','ESP32')
 p.click('#cbAllocate')
 assert 'assigned' in p.inner_text('#cbAssigned')
 p.click('#cbCancel')
 assert p.evaluate('JSON.stringify(job)')==original
 p.click('#mbCustom')
 p.click('#cbAllocate')
 p.click('#cbNext')
 def field(key,n=0):return p.locator('[data-field="'+key+'"]').nth(n)
 field('part').select_option('DRV8825')
 field('supply').fill('48')
 field('width').fill('5')
 assert 'Supply outside' in p.inner_text('#cbAudit')
 field('supply').fill('24')
 field('high').fill('4')
 field('threshold').fill('3')
 p.click('#cbNext')
 assert p.is_disabled('#cbSum')
 field('logic').fill('5')
 field('base').fill('0.25')
 field('logicLimit').fill('2')
 field('motorLimit').fill('2')
 for i in range(3):
  field('logic',i+1).fill('0.05')
  field('motor',i).fill('1')
 p.click('#cbSum')
 assert 'Over budget' in p.inner_text('#cbPreview')
 field('motorLimit').fill('5')
 assert 'Over budget' not in p.inner_text('#cbPreview')
 p.click('#cbNext')
 assert p.locator('.cbOption').count()>1
 p.locator('.cbOption').first.click()
 p.select_option('#cbTrace','J2')
 assert p.locator('#cbArt [data-role]').count()==5
 p.select_option('#cbTrace','STEP')
 assert p.locator('#cbArt [data-role]').count()==3
 p.select_option('#cbTrace','All')
 assert p.locator('#cbArt [data-role]').count()==15
 if os.environ.get('CB_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#cbWizard').screenshot(path=os.environ['CB_SCREEN'])
 p.click('#cbNext')
 field('lot').fill('10')
 field('spares').fill('5')
 field('price').fill('250')
 field('code').fill('LAB-001')
 assert '2750.00' in p.inner_text('#cbPreview')
 p.click('#cbNext')
 assert p.evaluate('JSON.stringify(job)')==original
 with p.expect_download() as archive:p.click('#mbZip')
 if os.environ.get('CB_ZIP'):archive.value.save_as(os.environ['CB_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as f:
  assert not f.testzip()
  import xml.etree.ElementTree as ET
  ET.fromstring(f.read('Connections.svg'))
  assert b'LAB-001' in f.read('Purchasing.csv')
  assert b'2750.00' in f.read('Controller-review.html')
  assert len(f.read('Connections.csv').splitlines())==16
  assert b'DRV8825' in f.read('Interfaces.csv')
  assert json.loads(f.read('Review.json'))['carrier']['motor']==3
 p.click('#mbApply')
 assert p.evaluate('job.boardStudio.custom.lot')==10
 p.click('#mbCustom')
 p.click('[data-page="4"]')
 assert field('code').input_value()=='LAB-001'
 p.set_viewport_size({'width':850,'height':700})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
 assert not errors,errors
 print('Custom controller design and engineering ZIP passed')
