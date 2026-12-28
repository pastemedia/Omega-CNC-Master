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
 from pathlib import Path
 import json,zipfile
 root=Path(os.environ['OMEGA_EMBED'])
 for i in range(7):
  folder=root/('avr'+str(i))
  q=json.loads((folder/'Training.ocnc').read_text(encoding='utf8'))['project']
  p.evaluate("v=>edit(v.id,'',v)",q)
  click('Firmware build')
  assert 'Within reserved budgets' in p.locator('#ebReport').inner_text(),p.locator('#ebMessage').inner_text()
  assert p.locator('#ebCompile').is_disabled()
  if i==0:
   p.locator('#ebFile').set_input_files(folder/'compare.hex')
   p.locator('#ebMatch').get_by_text('Rejected',exact=False).wait_for()
   assert p.locator('#ebHex').is_disabled()
   click('Edit sequence')
   click('Apply and build')
   assert 'Within reserved budgets' in p.locator('#ebReport').inner_text()
  if i>=3:
   assert p.locator('#ebRate').get_by_text('UART usage',exact=False).is_visible()
   p.locator('#ebBaud').select_option('9600')
   assert p.locator('#ebHex').is_disabled()
   assert '62.5%' in p.locator('#ebRate').inner_text()
   p.locator('#ebBaud').select_option('115200')
   p.locator('#ebFile').set_input_files(folder/'build.elf')
   p.locator('#ebReport').get_by_text('Within reserved budgets').wait_for()
  p.locator('#ebHex').set_input_files(folder/('compare.hex' if i<3 else 'compare.bin'))
  p.locator('#ebMatch').get_by_text('bytes match',exact=False).wait_for()
  if i==6 and os.environ.get('BUILD_SCREEN'):
   p.locator('#toast').wait_for(state='hidden')
   p.set_viewport_size({'width':1500,'height':1450})
   p.locator('.scGrid').screenshot(path=os.environ['BUILD_SCREEN'])
  p.get_by_label('I0 bit',exact=True).select_option(str(q['embedded']['pinsIn'][1]))
  assert p.get_by_label('I1 bit',exact=True).input_value()==str(q['embedded']['pinsIn'][0])
  assert p.locator('#ebHex').is_disabled()
  p.locator('#ebFile').set_input_files(folder/'build.elf')
  p.locator('#ebMatch').get_by_text('Rejected',exact=False).wait_for()
  p.get_by_label('I0 bit',exact=True).select_option(str(q['embedded']['pinsIn'][0]))
  p.locator('#ebFile').set_input_files(folder/'build.elf')
  p.locator('#ebReport').get_by_text('Within reserved budgets').wait_for()
  click('Apply build')
  click('Save project')
  with p.expect_download() as pack:click('Build ZIP')
  with zipfile.ZipFile(pack.value.path()) as files:
   assert files.read('build.elf')==(folder/'build.elf').read_bytes()
   assert files.read('build.c')==(folder/'build.c').read_bytes()
  if i<3:
   click('Firmware deployment')
   p.click('#dpElf')
   assert 'Project ELF' in p.inner_text('#dpResults'),p.inner_text('#dpStatus')
  click('Library')
 assert not errors,errors
 print('Multi-target profile, mapping, invalidation and artifact checks passed')
