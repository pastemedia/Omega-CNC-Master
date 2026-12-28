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
 assert 'power rating' in p.inner_text('#ibResults')
 field('resistor').fill('4700')
 click('Footprints')
 p.select_option('#ibPart','J1')
 p.fill('#ibX','1')
 p.locator('#ibX').blur()
 assert p.is_disabled('#ibUse')
 with p.expect_download() as findings:p.click('#ibZip')
 with zipfile.ZipFile(findings.value.path()) as z:
  assert 'Integrated.kicad_pcb' not in z.namelist()
 p.click('#ibPack')
 p.select_option('#ibNet','MOSI')
 assert p.locator('#ibBoard path').count()>=2
 assert not p.is_disabled('#ibUse'),p.inner_text('#ibResults')
 if os.environ.get('IB_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#ibStudio').screenshot(path=os.environ['IB_SCREEN'])
 with p.expect_download() as archive:p.click('#ibZip')
 if os.environ.get('IB_ZIP'):archive.value.save_as(os.environ['IB_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert not z.testzip()
  import xml.etree.ElementTree as ET
  ET.fromstring(z.read('Layout.svg'))
  assert b'MOSI' in z.read('Integrated.kicad_pcb')
  assert b'CAN_CS' in z.read('Integrated.kicad_sch')
  assert b'Phototransistor' in z.read('Footprints.csv')
 p.click('#ibUse')
 assert p.evaluate('JSON.stringify(job)')==original
 p.click('#mbApply')
 assert p.evaluate('job.boardStudio.integrated.network')=='CAN + Ethernet'
 p.click('#mbIntegrated')
 assert field('network').input_value()=='CAN + Ethernet'
 p.click('#ibClose')
 assert not errors,errors
 print('Integrated DIP study, pin conflicts, power checks, layout and archive passed')
