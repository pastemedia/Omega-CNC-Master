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
 assert p.locator('#mbCanvas [data-symbol]').count()==6
 box=p.locator('#mbCanvas [data-symbol]').first.bounding_box()
 x,y=box['x']+20,box['y']+10
 p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+20,y+3);p.mouse.up()
 p.locator('[data-key=part]').select_option('DRV8825')
 click('Pins')
 p.locator('#mbMap input').nth(1).check()
 p.locator('#mbPool input').first.check()
 assert p.locator('#mbApply').is_disabled()
 p.locator('#mbAllocate').click()
 assert p.locator('#mbMap select').nth(1).input_value()=='D3'
 assert p.locator('#mbMap select').first.input_value()!='D2'
 p.locator('#mbBoard').select_option('ESP32')
 assert p.locator('#mbMap select').first.input_value().startswith('GPIO')
 p.locator('#mbBoard').select_option('Uno R3 · ATmega328P')
 assert p.locator('#mbPool input').first.is_checked()
 click('Power')
 def fill(k,v):p.locator('[data-key='+k+']').fill(str(v))
 for k,v in dict(logicLimit=1,motor=3,motorLimit=3,supply=24,width=5,high=4.2,threshold=3).items():fill(k,v)
 p.locator('[data-key=logic]').first.fill('5')
 p.locator('[data-key=logic]').last.fill('0.2')
 assert 'Over budget' in p.inner_text('#mbStatus')
 fill('motorLimit',5)
 click('PCB')
 fill('x',1)
 assert p.locator('#mbZip').is_disabled()
 p.locator('#mbReset').click()
 assert p.locator('#mbZip').is_enabled()
 with p.expect_download() as archive:p.locator('#mbZip').click()
 import xml.etree.ElementTree as ET
 with zipfile.ZipFile(archive.value.path()) as f:
  assert not f.testzip()
  assert 'Carrier.kicad_pcb' in f.namelist()
  assert b'DRV8825' in f.read('System-BOM.csv')
  assert not json.loads(f.read('Review.json'))['errors']
  for name in ['Architecture.svg','Carrier.svg']:ET.fromstring(f.read(name))
 p.locator('#mbApply').click()
 assert p.evaluate("job.boardStudio.positions[0].x>347 && job.boardStudio.reserved[0]==='D2' && job.components.rows[0].part==='DRV8825'")
 click('Controller program')
 click('Board studio')
 assert p.locator('[data-key=part]').input_value()=='DRV8825'
 p.set_viewport_size({'width':850,'height':700})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
 assert not errors,errors
