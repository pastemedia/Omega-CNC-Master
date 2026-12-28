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
 click('Machine assistant')
 assert p.locator('#asPath button').count()>=8
 assert p.locator('.asBanner button').evaluate_all(r'''buttons=>buttons.every(b=>{
  const luminance=rgb=>rgb.match(/\d+/g).slice(0,3).reduce((total,v,i)=>{
   const n=v/255
   return total+[.2126,.7152,.0722][i]*(n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
  },0)
  const s=getComputedStyle(b)
  return (luminance(s.backgroundColor)+.05)/(luminance(s.color)+.05)>=4.5
 })''')
 original=p.evaluate('JSON.stringify(job)')
 p.select_option('#asFault','3')
 assert 'Compare X and Y' in p.inner_text('#asTrace')
 p.select_option('#asAxis','1')
 p.select_option('#asFault','5')
 assert 'Opposite direction' in p.inner_text('#asTrace')
 assert p.evaluate('JSON.stringify(job)')==original
 p.click('#asAdd')
 assert not p.evaluate('job.maintenanceBook?.length')
 p.select_option('#asSymptom','4')
 p.select_option('#asAnswer',label='No')
 p.fill('#asBy','Training technician')
 p.fill('#asNote','Guard inspection outstanding')
 p.click('#asAdd')
 assert p.locator('.asItem').first.inner_text().startswith('Hold')
 p.click('[data-filter=Hold]')
 assert p.locator('.asItem').count()==1
 p.click('[data-filter=All]')
 if os.environ.get('ASSIST_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#asStudio').screenshot(path=os.environ['ASSIST_SCREEN'])
 with p.expect_download() as result:
  p.click('#asExport')
 if os.environ.get('ASSIST_ZIP'):
  result.value.save_as(os.environ['ASSIST_ZIP'])
 with zipfile.ZipFile(result.value.path()) as z:
  assert b'Guard inspection outstanding' in z.read('Setup.html')
  assert 'Pins.csv' in z.namelist()
  assert len(json.loads(z.read('Service.json'))['faults'])==1
 p.locator('.asItem button').first.click()
 assert p.evaluate('tab')==30
 click('Machine assistant')
 assert 'Guard inspection outstanding' in p.inner_text('#asEvidence')
 assert not errors,errors
 print('Assistant routing, fault guidance, virtual trials, maintenance and export passed')
