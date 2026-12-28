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
 field('network').select_option('CAN + Ethernet')
 assert p.is_disabled('#ibUse')
 p.click('#ibAllocate')
 assert p.is_enabled('#ibUse'),p.inner_text('#ibMessage')
 field('serial').select_option('USB to UART')
 click('Power')
 field('regulator').select_option('Linear regulator')
 assert 'dissipation' in p.inner_text('#ibResults') and p.is_disabled('#ibUse')
 field('regulator').select_option('Buck module')
 click('Inputs & drives')
 field('input').select_option('Optocoupler')
 field('resistor').fill('100')
 field('resistor').fill('4700')
 p.click('#ibRoute')
 p.set_default_timeout(90000)
 assert p.is_disabled('#fabPlanes')
 p.click('#fabSwap')
 assert p.is_enabled('#fabUndo')
 p.click('#fabUndo')
 p.fill('[data-rule=power]','0.8')
 p.click('#fabRun')
 p.wait_for_selector('#fabZip:enabled')
 assert p.locator('#fabArt polyline').count()>0
 assert '0'==p.locator('#fabStats b').first.inner_text()
 p.select_option('#fabNet','MOSI')
 p.select_option('#fabLayer','F.Cu')
 p.select_option('#fabLayer','All')
 p.select_option('#fabNet','All')
 if os.environ.get('FAB_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#fabStudio').screenshot(path=os.environ['FAB_SCREEN'])
 with p.expect_download() as archive:p.click('#fabZip')
 if os.environ.get('FAB_ZIP'):archive.value.save_as(os.environ['FAB_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert not z.testzip()
  assert b'(segment ' in z.read('Integrated.kicad_pcb')
  assert b'In1.Cu' in z.read('Integrated.kicad_pcb')
  assert b'Millimetres' in z.read('Layer-totals.csv')
  assert not json.loads(z.read('Copper.json'))['audit']['open']
  assert 'Preparation.html' in z.namelist()
 p.fill('[data-rule=gap]','0')
 assert p.is_disabled('#fabZip') and p.is_disabled('#fabUse')
 p.fill('[data-rule=gap]','0.25')
 p.click('#fabStop')
 assert p.is_disabled('#fabZip')
 p.select_option('#fabStack','2')
 p.click('#fabUse')
 assert p.evaluate('JSON.stringify(job)')==original
 p.click('#ibUse')
 p.click('#mbApply')
 assert p.evaluate('job.boardStudio.integrated.routing.layers')==2
 assert not errors,errors
 print('PCB routing, placement, export and rule persistence passed')
