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
 p.evaluate("""()=>{
  const v=setupMachineProject(wizardSeed('CNC-002')).p
  edit(v.id,'',{...v,fwParams:{current:fwpSeed(v),next:1,history:[]},modbus:mdbDefaults()})
 }""")
 click('Controller diagnostics')
 p.click('#cdxExample')
 p.fill('#cdxName','Before service')
 p.click('#cdxAdd')
 p.fill('#cdxText',p.input_value('#cdxText').replace('$100=250','$100=275'))
 p.fill('#cdxName','After service')
 p.click('#cdxAdd')
 p.click('#cdxDevice')
 assert 'Changed' in p.inner_text('#devRows') and 'Differs' in p.inner_text('#devRows')
 p.check('#devDiff')
 if os.environ.get('DEV_SCREEN'):p.locator('dialog').screenshot(path=os.environ['DEV_SCREEN'])
 with p.expect_download() as z:p.click('#devExport')
 with zipfile.ZipFile(z.value.path()) as f:
  assert not f.testzip()
  assert b'Changed' in f.read('Device comparison.csv')
  assert b'Resolve target mismatch' in f.read('Programming review.csv')
  assert json.loads(f.read('Device review.json'))['before']['values']['$100']==250
 if os.environ.get('DEV_ZIP'):z.value.save_as(os.environ['DEV_ZIP'])
 p.click('#devModbus')
 p.click('#devExample')
 text=p.input_value('#devText')
 p.fill('#devName','All channels')
 p.click('#devKeep')
 p.fill('#devText',text.splitlines()[0][:-2]+'FF')
 assert p.is_disabled('#devKeep') and 'CRC' in p.inner_text('#devMsg')
 p.click('#devExample')
 p.fill('#devText',text.splitlines()[0])
 p.fill('#devName','One channel')
 p.click('#devKeep')
 assert 'Missing' in p.inner_text('#devRows')
 with p.expect_download() as report:p.click('#devExport')
 with zipfile.ZipFile(report.value.path()) as f:
  assert f.read('Device comparison.csv').count(b'Missing')==6
 p.keyboard.press('Escape')
 click('Save project')
 with p.expect_download() as archive:p.click('#cdxZip')
 with zipfile.ZipFile(archive.value.path()) as f:
  assert len(f.read('Modbus-2.csv').splitlines())==8
  data=f.read('Diagnostics.json')
 p.click('#cdxDevice')
 p.click('#devModbus')
 p.click('#devRemove')
 assert p.is_disabled('#devExport')
 p.keyboard.press('Escape')
 with p.expect_file_chooser() as picker:p.click('#cdxImport')
 picker.value.set_files(dict(name='Diagnostics.json',mimeType='application/json',buffer=data))
 from playwright.sync_api import expect
 p.click('#cdxDevice')
 p.click('#devModbus')
 expect(p.locator('#devExport')).to_be_enabled()
 p.reload()
 assert p.evaluate('saved[0].p.connectionDesk.reads.length')==2
 assert not errors,errors
 print('Device comparison passed')
