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
 original=p.evaluate('JSON.stringify(job.ioMap)')
 click('Digital twin')
 assert p.locator('#dtBoard svg').count()==1,p.locator('#dtError').inner_text()
 click('Step scan')
 assert 'Scan 2 ' in p.locator('#dtState').inner_text()
 click('Play')
 p.wait_for_timeout(250)
 click('Pause')
 p.locator('#dtFault').select_option(label='Guard open')
 assert 'Guard open' in p.locator('#dtNotice').inner_text()
 click('Clear event')
 p.locator('[data-wire="0:step"]').click()
 assert p.locator('#dt_step').input_value()=='-1'
 click('End')
 assert 'following error' in p.locator('#dtNotice').inner_text()
 p.locator('[data-wire="0:step"]').click()
 click('Run checks')
 assert 'checks matched' in p.locator('#dtResults').inner_text()
 click('Apply twin')
 click('Save project')
 assert p.evaluate('!!saved[0].p.digitalTwin')
 assert p.evaluate('JSON.stringify(saved[0].p.ioMap)')==original
 p.evaluate("""()=>{
  let v=defaults('CNC-002')
  v.motionLab=mlDefaults(v)
  edit(v.id,'',v)
 }""")
 click('Digital twin')
 assert p.locator('#dtMode').input_value()=='Program'
 p.locator('#dtTime').fill('21')
 if os.environ.get('TWIN_SCREEN'):
  p.set_viewport_size({'width':1550,'height':1700})
  p.locator('#toast').wait_for(state='hidden')
  p.locator('.dtGrid').screenshot(path=os.environ['TWIN_SCREEN'])
 p.locator('#dtFault').select_option(label='Encoder frozen')
 click('End')
 assert 'following error' in p.locator('#dtNotice').inner_text()
 with p.expect_download() as z:click('Trace ZIP')
 with zipfile.ZipFile(z.value.path()) as files:
  assert not files.testzip()
  assert json.loads(files.read('Run.json'))['event']=='Encoder frozen'
  assert 'Trace.csv' in files.namelist()
 click('Clear event')
 p.locator('#dt_loss').fill('120')
 assert p.locator('#dtSave').is_disabled()
 click('Reload project settings')
 assert p.locator('#dtSave').is_enabled()
 assert not errors,errors
 print('Virtual hardware and diagnostics passed')
