import os
from playwright.sync_api import sync_playwright, expect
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
 p.on('dialog',lambda d:d.accept())
 import subprocess,tempfile,pathlib
 click('Professional builder')
 p.select_option('#cwfamily','CUSTOM')
 p.fill('#cwuc0','Index test')
 p.fill('#cwuc2','LAB-12')
 p.fill('#cwuc3','2')
 def tab(n):p.locator('#ucNav button').nth(n).click()
 tab(1)
 click('Add axis')
 expect(p.locator('#ucSummary')).to_contain_text('3 axes')
 tab(2)
 click('Add sensor')
 p.locator('#ucPage section').last.locator('input').first.fill('Exit clear')
 tab(3)
 click('Add actuator')
 p.locator('#ucPage section').last.locator('select').select_option('Vacuum')
 tab(4)
 row=p.locator('#ucPage section').first
 row.locator('input').last.fill('9999')
 expect(p.locator('#pcCreate')).to_be_disabled()
 row.locator('input').last.fill('25')
 p.locator('#ucPage section').last.locator('input').last.fill('-25')
 click('Add operation')
 last=p.locator('#ucPage section').last
 last.locator('select').nth(2).select_option('D2')
 last.locator('select').first.select_option('2')
 last.locator('input').first.fill('Vacuum test')
 last.get_by_text('Up',exact=True).click()
 expect(p.locator('#ucPreview')).to_contain_text('Vacuum test')
 if os.getenv('UC_SCREEN'):p.locator('dialog').screenshot(path=os.environ['UC_SCREEN'])
 p.click('#pcCreate')
 print(p.locator('dialog').inner_text()[:270])
 expect(p.locator('#pcStages')).to_contain_text('Return Stamp')
 expect(p.locator('dialog')).to_contain_text('7/7 design scenarios')
 p.select_option('#pcCase','6')
 expect(p.locator('#pcStatus')).to_contain_text('Interlock')
 with p.expect_download(timeout=60000) as archive:p.click('#pcExport')
 with zipfile.ZipFile(archive.value.path()) as z:
  data=json.loads(z.read('Machine.ocnc'))['project']
  assert data['axes']==3 and data['embedded']['inputs']==2
  assert 'Vacuum test' in z.read('Station/Cycle.csv').decode()
  assert '3/2 NC' in z.read('Station/Pneumatics.svg').decode()
  assert 'Stamp' in z.read('Station/Actuators.csv').decode()
  assert 'Exit clear' in z.read('Station/Sensors.csv').decode()
  assert p.evaluate('data=>pc11Run(validate(data)).ok',data)
  with tempfile.TemporaryDirectory() as folder:
   source=z.extract('Station/StationReplay.c',folder)
   exe=str(pathlib.Path(folder)/'replay')
   subprocess.run(['cc','-std=c99','-Wall','-Werror',source,'-o',exe],check=True)
   subprocess.run([exe],check=True)
 click('Station review')
 click('Revise as new')
 expect(p.locator('#ucPreview')).to_contain_text('Vacuum test')
 expect(p.locator('#cwuc2')).to_have_value('')
 assert not errors
 print('Custom station design, motion, replay, handoff and revision passed')
