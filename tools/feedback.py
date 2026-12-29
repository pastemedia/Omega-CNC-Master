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
 click('Sensor cycles')
 def result():return p.inner_text('#fbResult')
 assert 'Complete' in result(),result()
 p.select_option('#fbPreset','1')
 p.click('#fbLoad')
 p.click('#fbAdd')
 p.get_by_label('Operation 4',exact=True).select_option('5')
 p.get_by_label('Move step 4 up',exact=True).click()
 p.get_by_label('Remove step 4',exact=True).click()
 p.fill('#fbwidth','5')
 assert 'Exit before ejection' in result(),result()
 p.fill('#fbwidth','15')
 p.fill('#fbfilter','0')
 assert p.is_disabled('#fbApply')
 p.fill('#fbfilter','2')
 p.click('#fbPlay')
 p.wait_for_timeout(250)
 p.click('#fbPlay')
 assert int(p.input_value('#fbSeek'))>1
 p.click('#fbCheck')
 assert '13 / 13' in p.inner_text('#fbTable')
 p.locator('#fbSeek').evaluate("(e)=>{e.value=40;e.dispatchEvent(new Event('input'))}")
 if os.environ.get('FB_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#fbHome').screenshot(path=os.environ['FB_SCREEN'])
 p.select_option('#fbFault','6')
 p.click('#fbEnd')
 assert 'Pressure interlock' in result() and 'All off' in p.inner_text('#fbBits')
 with p.expect_download() as archive:p.click('#fbExport')
 if os.environ.get('FB_ZIP'):archive.value.save_as(os.environ['FB_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert b'Pressure interlock' in z.read('Scans.csv')
  recipe=z.read('Recipe.json')
 p.fill('#fbbatch','7')
 with p.expect_file_chooser() as picker:p.click('#fbImport')
 picker.value.set_files(dict(name='Recipe.json',mimeType='application/json',buffer=recipe))
 p.get_by_text('3 / 3 pieces',exact=False).first.wait_for()
 p.click('#fbApply')
 assert p.evaluate('job.feedback')==json.loads(recipe)['recipe']
 click('Save project')
 assert not errors,errors
 print('Sensor cycle tests passed')
