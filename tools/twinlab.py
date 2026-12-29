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
 click('3D commissioning')
 def status():return p.inner_text('#vtcStatus')
 print(status())
 assert 'Complete' in status()
 p.click('#vtcStep')
 assert p.input_value('#vtcSeek')=='1'
 p.click('#vtcPlay')
 p.wait_for_timeout(240)
 p.click('#vtcPlay')
 assert int(p.input_value('#vtcSeek'))>1
 p.click('#vtcReset')
 p.locator('#vtcSeek').evaluate("(e)=>{e.value=Math.floor(+e.max*.35);e.dispatchEvent(new Event('input'))}")
 if os.environ.get('TWIN_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#vtcHome').screenshot(path=os.environ['TWIN_SCREEN'])
 index=int(p.input_value('#vtcSeek'))
 p.click('#vtcStop')
 assert 'Stop request' in status() and int(p.input_value('#vtcSeek'))==index+1,status()
 p.click('#vtcPlace')
 assert 'contact' in status() and 'Outputs · None' in p.inner_text('#vtcSignals'),status()
 p.fill('#vtcw','0')
 assert p.is_disabled('#vtcZip')
 p.click('#vtcClear')
 p.select_option('#vtcFault','1')
 assert 'Guard open' in status()
 p.click('#vtcAll')
 assert p.locator('#vtcTests tbody tr').count()==11
 with p.expect_download() as archive:p.click('#vtcZip')
 if os.environ.get('TWIN_ZIP'):archive.value.save_as(os.environ['TWIN_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert b'Guard open' in z.read('Trace.csv')
  assert json.loads(z.read('Firmware-tests.json'))
  scene=z.read('Scene.json')
 p.click('#vtcClear')
 with p.expect_file_chooser() as picker:p.click('#vtcImport')
 picker.value.set_files(dict(name='Scene.json',mimeType='application/json',buffer=scene))
 p.get_by_text('Guard open',exact=False).last.wait_for()
 assert 'Guard open' in status()
 p.click('#vtcApply')
 assert p.evaluate('job.twinLab.fault')==1
 click('Save project')
 assert not errors,errors
 print('3D commissioning passed')
