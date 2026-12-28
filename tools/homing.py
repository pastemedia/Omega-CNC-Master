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
 click('Controller wizard')
 assert 'Simulation complete' in p.inner_text('#hwResult'),p.inner_text('#hwResult')
 p.locator('#hwPins select').first.select_option('A4')
 p.locator('#hwDrive').select_option('Servo pulse/direction')
 p.locator('#hwFault').select_option('Fails to release')
 assert 'stayed active' in p.inner_text('#hwResult')
 p.locator('[data-key=budget]').fill('3')
 assert p.locator('#hwRead').is_disabled()
 p.locator('[data-key=budget]').fill('15')
 p.locator('#hwFault').select_option('Normal')
 p.locator('#hwAxes button').nth(1).click()
 p.locator('#hwFields select').select_option('Positive')
 assert '10' in p.inner_text('#hwTrace')
 assert p.locator('#hwBuild').is_disabled()
 p.locator('#hwConfirm').check()
 with p.expect_download() as z:p.locator('#hwBuild').click()
 import zipfile
 with zipfile.ZipFile(z.value.path()) as f:
  assert not f.testzip()
  data=f.read('Indicator.hex')
 p.locator('#hwFile').set_input_files({'name':'test.hex','mimeType':'text/plain','buffer':data})
 p.locator('#hwImage').filter(has_text='Identical').wait_for()
 p.locator('#hwApply').click()
 assert p.evaluate("job.ioMap[0]==='A4' && !job.homing[1].negative && job.driverType==='Servo pulse/direction'")
 assert not errors
 p.set_viewport_size({'width':850,'height':700})
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
