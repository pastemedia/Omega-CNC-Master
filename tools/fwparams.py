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
 p.on('dialog',lambda d:d.accept())
 p.evaluate("edit('CNC-002','',setupMachineProject(wizardSeed('CNC-002')).p)")
 click('Firmware parameters')
 def field(k):return p.locator('[data-fwparam="'+k+'"]')
 def package():
  with p.expect_download() as archive:p.click('#fwpZip')
  return zipfile.ZipFile(archive.value.path())
 assert '$100=200' in p.inner_text('#fwpCode')
 p.fill('#fwpName','Router baseline')
 p.click('#fwpKeep')
 field('home').select_option('0')
 assert p.is_disabled('#fwpApply') and 'require homing' in p.inner_text('#fwpStatus')
 with package() as z:assert 'GRBL-settings.txt' not in z.namelist()
 field('home').select_option('1')
 field('micro').fill('16')
 field('reverse').select_option('1')
 assert '$100=400' in p.inner_text('#fwpCode') and '$3=1' in p.inner_text('#fwpCode')
 assert 'Changed' in p.inner_text('#fwpDiff')
 assert 'worksheet uses 200' in p.inner_text('#fwpStatus')
 if os.environ.get('PARAM_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#fwpHome').screenshot(path=os.environ['PARAM_SCREEN'])
 with p.expect_download() as archive:p.click('#fwpZip')
 if os.environ.get('PARAM_ZIP'):archive.value.save_as(os.environ['PARAM_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  data=z.read('Parameters.json')
  assert b'Changed' in z.read('Comparison.csv')
  assert b'$100=400' in z.read('GRBL-settings.txt')
 p.select_option('#fwpFamily','FluidNC')
 with package() as z:
  import yaml
  axes=yaml.safe_load(z.read('FluidNC-axes.yaml'))['axes']
  assert axes['x']['steps_per_mm']==400 and axes['z']['homing']['cycle']==1
 p.select_option('#fwpFamily','Marlin')
 with package() as z:
  assert b'M203 X40' in z.read('Marlin-motion.txt')
  assert b'INVERT_X_DIR true' in z.read('Marlin-Configuration.h.txt')
 p.fill('#fwpName','Marlin conversion')
 p.click('#fwpKeep')
 click('Save project')
 assert p.input_value('#fwpFamily')=='Marlin'
 p.select_option('#fwpRef','r1')
 p.click('#fwpRestore')
 assert field('micro').input_value()=='8'
 p.click('#fwpRemove')
 assert p.evaluate('job.fwParams.history.length')==1
 with p.expect_file_chooser() as picker:p.click('#fwpImport')
 picker.value.set_files(dict(name='Parameters.json',mimeType='application/json',buffer=data))
 p.get_by_text('Imported draft and history. Apply or save a revision to retain them.',exact=True).wait_for()
 p.click('#fwpApply')
 assert p.evaluate('job.fwParams.current.rows[0].micro')==16
 assert p.evaluate('job.grblSetup.rows[0].micro')==8
 click('Commissioning suite')
 assert 'worksheet uses 200' in p.inner_text('#hubFindings')
 click('Controller diagnostics')
 p.click('#cdxExample')
 p.fill('#cdxName','GRBL reading')
 p.click('#cdxAdd')
 click('Firmware parameters')
 p.select_option('#fwpRef','s0')
 assert 'Training' in p.inner_text('#fwpInfo') and '$100' in p.inner_text('#fwpDiff')
 assert not errors,errors
 print('Firmware parameters passed')
