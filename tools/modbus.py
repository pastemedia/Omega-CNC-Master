import os
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('OMEGA_CHROME','/usr/bin/chromium'))
 p=b.new_page(has_touch=True,viewport={'width':1400,'height':920})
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
 p.evaluate("edit('CNC-002')")
 click('Modbus studio')
 assert not p.is_visible('#mdbHost')
 p.click('#mdbBits button:nth-child(1)')
 p.click('#mdbBits button:nth-child(2)')
 for _ in range(5):p.click('#mdbPoll')
 assert p.inner_text('#mdbRows tr:nth-child(3) td:nth-child(4)')=='1'
 p.select_option('#mdbSelect','5')
 frame=p.inner_text('#mdbFrame').splitlines()[1][4:]
 p.fill('#mdbRaw',frame)
 p.click('#mdbCheck')
 assert 'T0 = 500' in p.inner_text('#mdbResult')
 if os.environ.get('MB_SCREEN'):
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#mdbHome').screenshot(path=os.environ['MB_SCREEN'])
 p.fill('#mdbRaw',frame[:-2]+'00' if frame[-2:]!='00' else frame[:-2]+'01')
 p.click('#mdbCheck')
 assert 'CRC mismatch' in p.inner_text('#mdbResult')
 for fault,reason in enumerate(['Timeout','Illegal address','Unit mismatch','CRC mismatch'],1):
  p.select_option('#mdbFault',str(fault))
  p.click('#mdbPoll')
  assert reason in p.inner_text('#mdbFrame')
 with p.expect_download() as archive:p.click('#mdbZip')
 if os.environ.get('MB_ZIP'):archive.value.save_as(os.environ['MB_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  assert b'CRC mismatch' in z.read('Exchanges.csv')
  assert len(z.read('Exchanges.csv').splitlines())==64
  data=z.read('Map.json')
 p.click('#mdbAdd')
 p.fill('#mdbRows tr:last-child input','0')
 p.click('#mdbPoll')
 assert 'Duplicate' in p.inner_text('#mdbStatus')
 p.click('#mdbRows tr:last-child button')
 p.fill('#mdbSerial','')
 p.select_option('#mdbMode','TCP')
 assert p.is_visible('#mdbHost') and not p.is_visible('#mdbSerial')
 p.click('#mdbPoll')
 assert 'TCP header' in p.inner_text('#mdbFrame')
 p.select_option('#mdbFault','0')
 p.click('#mdbPoll')
 assert 'OK' in p.inner_text('#mdbFrame')
 assert 'OK' in p.inner_text('#mdbRecent')
 p.click('#mdbSave')
 click('Save project')
 assert p.input_value('#mdbMode')=='TCP'
 with p.expect_file_chooser() as picker:p.click('#mdbImport')
 picker.value.set_files(dict(name='Map.json',mimeType='application/json',buffer=data))
 p.get_by_text('Imported draft. Apply the map before saving.',exact=True).wait_for()
 assert p.input_value('#mdbMode')=='RTU'
 assert not errors,errors
 print('Modbus studio passed')
