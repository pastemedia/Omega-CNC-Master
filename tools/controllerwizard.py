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
 click('Program controller')
 for _ in range(3):p.click('#swNext')
 p.fill('#cwreference','3.3')
 p.click('#swNext')
 expect(p.locator('#swError')).to_contain_text('logic')
 p.fill('#cwreference','5')
 p.fill('#cwunit','LINE-12')
 p.fill('#cwidentity','1E 95 0F')
 p.click('#swNext')
 p.select_option('#cwtemplate','3')
 p.click('#cwLoad')
 p.fill('#cwaxis0','500')
 p.click('#swNext')
 expect(p.locator('#swError')).to_contain_text('feed')
 p.fill('#cwaxis0','2')
 p.fill('#cwname','Position sheet')
 p.click('#cwAdd')
 p.select_option('#cwkind','Timer')
 p.click('#cwUp')
 p.click('#cwDown')
 p.click('#cwRemove')
 p.click('#swPrev')
 assert p.input_value('#cwunit')=='LINE-12'
 p.click('#swNext')
 assert p.input_value('#cwname')=='Position sheet'
 assert p.input_value('#cwtemplate')=='3'
 p.select_option('#cwfault','3')
 expect(p.locator('#cwResult')).to_contain_text('Stop at')
 expect(p.locator('#cwResult')).to_contain_text('Requests Off')
 p.select_option('#cwfault','0')
 if os.environ.get('CW_SCREEN'):p.locator('#swHome').screenshot(path=os.environ['CW_SCREEN'])
 p.click('#swNext')
 expect(p.locator('#swPage')).to_contain_text('LINE-12')
 with p.expect_download() as archive:p.click('#swZip')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert z.testzip() is None
  project=json.loads(z.read('Machine.ocnc'))['project']
  assert project['fresh']['start']['identity']=='1E 95 0F'
  assert project['cycleStudio']['actions'][0]['delta'][0]==2
  assert 'Position sheet' in z.read('Sequence.csv').decode()
  assert 'Fresh/Startup review.csv' in z.namelist()
 if os.environ.get('CW_ZIP'):archive.value.save_as(os.environ['CW_ZIP'])
 p.click('#swNext')
 expect(p.locator('#uxList')).to_contain_text('Automation cycle')
 assert p.evaluate('job.preparation.build===ebRecipe(job,job.embedded).key')
 assert not errors,errors
 print('Advanced controller setup passed')
