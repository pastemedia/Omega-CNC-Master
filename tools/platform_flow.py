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
 p.evaluate("edit('CNC-002')")
 click('Engineering workspace')
 assert p.locator('#pfNav button').count()==6
 p.fill('#pfNote','Rev A <test>')
 p.click('#pfSave')
 click('Save project')
 assert 'Rev A <test>' in p.inner_text('#pfHistory')
 p.click('[data-phase="3"]')
 p.click('[data-tool="43"]')
 p.click('#usExample')
 assert p.is_disabled('#usRecord')
 p.evaluate("""()=>{
 const events=new EventTarget()
 events.postMessage=request=>events.dispatchEvent(new MessageEvent('message',{data:{request,devices:[{id:'16C0:05DC',problem:0}]}}))
 window.chrome.webview=events
 editor()
 }""")
 p.click('#usScan')
 p.click('#usRecord')
 click('Engineering workspace')
 assert '1 possible device' in p.inner_text('#pfList')
 assert 'USB review' in p.inner_text('#pfHistory')
 p.click('#pfFilter')
 assert not p.locator('[data-tool="43"]').count()
 p.click('[data-tool="42"]')
 p.fill('#dpUnit','Bench-14')
 p.fill('#dpSig','1E950F')
 p.select_option('#dpMode','blank')
 p.click('#dpDemo')
 for field in ('Backup','Readback'):
  p.set_input_files('#dp'+field,dict(name='flash.bin',mimeType='application/octet-stream',buffer=b'\xff'*32768))
  p.get_by_role('cell',name=field.lower(),exact=True).wait_for()
 p.click('#dpRecord')
 click('Engineering workspace')
 assert '56 differences' in p.inner_text('#pfTasks')
 if os.environ.get('FLOW_SCREEN'):
  p.locator('#toast').wait_for(state='hidden')
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#pfHome').screenshot(path=os.environ['FLOW_SCREEN'])
 with p.expect_download() as archive:p.click('#pfZip')
 if os.environ.get('FLOW_ZIP'):archive.value.save_as(os.environ['FLOW_ZIP'])
 with zipfile.ZipFile(archive.value.path()) as z:
  r=json.loads(z.read('Engineering review.json'))
  assert 'Flash comparison' in r['phases'][3]['changes']
  assert b'Bench-14' in z.read('Work list.csv')
 p.evaluate("job.revision='B';editor()")
 p.click('[data-phase="3"]')
 assert p.inner_text('#pfList').count('Outdated')>=2
 p.evaluate("job.acceptance=acBlank(job);job.acceptance.checks[1]='Issue';editor()")
 assert 'emergency' in p.inner_text('#pfNext')
 p.click('#pfNext')
 assert p.evaluate('tab')==29
 assert not errors,errors
 print('Engineering flow passed')
