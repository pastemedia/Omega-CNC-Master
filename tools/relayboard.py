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
 for i in range(3):
  p.locator('#mbAxes button').nth(i).click()
  p.locator('[data-key=input]').select_option('Isolated input')
  p.locator('[data-key=peak]').fill('5')
 p.locator('#mbTabs button').nth(2).click()
 for key,value in [('logic','5'),('supply','24'),('motor','3'),('width','5')]:
  p.locator('[data-key='+key+']').first.fill(value)
 original=p.evaluate('JSON.stringify(job)')
 p.click('#mbIntegrated')
 assert p.locator('#ibBoard [data-ib]').count()>20
 def field(k):return p.locator('[data-ibfield="'+k+'"]')
 click('Inputs & drives')
 field('input').select_option('Optocoupler')
 click('Relay outputs')
 p.click('#rbAdd')
 p.click('#rbAdd')
 assert p.locator('[data-pin]').count()==2
 assert 'JK2' in p.inner_text('#ibRelayTable')
 pin=p.input_value('[data-pin="0"]')
 p.select_option('[data-pin="0"]',p.input_value('[data-pin="1"]'))
 assert p.is_disabled('#ibUse') and 'conflicts' in p.inner_text('#ibResults')
 p.select_option('[data-pin="0"]',pin)
 p.fill('[data-rb=bank]','1')
 assert p.is_disabled('#ibRoute')
 p.fill('[data-rb=bank]','30')
 assert p.is_enabled('#ibRoute'),p.inner_text('#ibResults')
 p.click('#rbTraces button:nth-child(2)')
 assert p.input_value('#ibNet')=='COIL_2'
 assert 'JK2' in p.text_content('#ibRelayTable svg')
 p.select_option('#ibNet','COIL_1')
 p.add_style_tag(content='header{position:static!important}')
 if os.environ.get('RB_SCREEN'):p.locator('#ibStudio').screenshot(path=os.environ['RB_SCREEN'])
 p.click('#ibRoute')
 p.fill('[data-rule=fieldGap]','0.1')
 assert p.is_disabled('#fabRun')
 p.fill('[data-rule=fieldGap]','1')
 p.click('#fabRun')
 p.wait_for_selector('#fabZip:enabled',timeout=150000)
 assert 'Outputs first' in p.inner_text('#fabReport')
 with p.expect_download() as archive:p.click('#fabZip')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert z.testzip() is None
  r=json.loads(z.read('Copper.json'))
  assert not r['audit']['open'] and not r['gaps'],r['trials']
  assert r['audit']['fieldMin']>=1
  assert 'Relay 2.svg' in z.namelist()
  assert 'Field separation.csv' in z.namelist()
  assert pin in z.read('Relay outputs.csv').decode()
  assert b'(segment ' in z.read('Integrated.kicad_pcb')
 if os.environ.get('RB_ZIP'):archive.value.save_as(os.environ['RB_ZIP'])
 p.click('#fabUse')
 p.click('#ibUse')
 p.click('#mbApply')
 assert p.evaluate('job.boardStudio.integrated.relays.rows.length')==2
 assert not errors,errors
 print('Relay integration and field routing passed')
