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
 click('Maintenance')
 def post(**kwargs):
  for k,v in kwargs.items():
   field=p.locator('#mt_'+k)
   if field.evaluate('e=>e.tagName')=='SELECT':field.select_option(v)
   else:field.fill(v)
  p.locator('#mtSave').click()
 post(name='Inspect guide rails',days='90',hours='100',interval='250',by='Test technician')
 post(name='Check vacuum filter',days='30',hours='100',interval='230')
 post(name='Review switch alignment',days='7',hours='100')
 click('Operating hours')
 post(hours='330')
 click('Spare parts')
 post(name='Vacuum filter',qty='3',min='2')
 post(action='Replace',qty='4',note='Infeed filter')
 assert 'Insufficient' in p.inner_text('#mtError')
 post(qty='1')
 assert 'Reorder' in p.inner_text('#mtList')
 click('Fault guide')
 post(symptom='3',answer='Yes',note='Intermittent stock detection')
 assert 'Material misfeed' in p.inner_text('#mtList')
 click('Schedule')
 assert 'Due' in p.inner_text('#mtList')
 assert p.locator('#mtTab').get_attribute('data-alerts')=='5'
 p.locator('.mtComplete').first.click()
 assert p.locator('#mt_name').input_value()=='Check vacuum filter'
 post(hours='330',note='Filter replaced')
 assert '560 h' in p.inner_text('#mtList')
 p.on('dialog',lambda d:d.accept())
 p.locator('#mtUndo').click()
 assert '560 h' not in p.inner_text('#mtList')
 with p.expect_download() as z:p.locator('#mtZip').click()
 with zipfile.ZipFile(z.value.path()) as f:
  assert not f.testzip()
  data=json.loads(f.read('Service.json'))
  assert data['hours']==330 and data['parts'][0]['qty']==2 and len(data['faults'])==1
  assert b'Vacuum filter' in f.read('Service.csv')
  assert b'Inspect guide rails' in f.read('Service.html')
 click('Fault guide')
 post(action='Resolve',note='Independent inspection documented')
 assert p.evaluate('mtReport(job).faults.length===0')
 click('Journal')
 assert 'Independent inspection' in p.inner_text('#mtList')
 click('Project review')
 click('Maintenance')
 assert 'Inspect guide rails' in p.inner_text('#mtList')
 assert not errors,errors
 p.set_viewport_size({'width':850,'height':700})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
