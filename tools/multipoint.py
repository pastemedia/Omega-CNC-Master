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
 click('Professional builder')
 p.select_option('#cwfamily','CUSTOM')
 p.fill('#cwuc2','U01')
 p.click('#pcCreate')
 p.locator('dialog').get_by_text('Close',exact=True).click()
 click('Multi-point calibration')
 for k,s in dict(asset='Press',unit='U01',report='LAB01',inspector='Rao',date='2020-04-04',due='2021-01-01',instrument='G1',reviewer='Singh',reference='QA01').items():
  p.fill('#mp'+k,s)
 key=p.evaluate('mpKey(job)')
 lines=[p.evaluate('mpHeader')]
 for i,axis in enumerate('XY'):
  travel=p.evaluate('i=>mpPlan(job,i).travel',i)
  for x in (100,300,650):
   lines.append(','.join(map(str,[key,axis,travel,200,.05,.025,.02,x]+[x*.99 if axis=='X' else x]*6)))
 p.set_input_files('#mpFile',{'name':'test.csv','mimeType':'text/csv','buffer':'\n'.join(lines).encode()})
 expect(p.locator('#mpFacts')).to_contain_text('202.02')
 p.click('#mpAxes button:nth-child(2)')
 expect(p.locator('#mpFacts')).to_contain_text('Peak error 0 mm')
 p.click('#mpAxes button:first-child')
 p.click('#mpRecord')
 if os.getenv('MP_SCREEN'):p.locator('dialog').screenshot(path=os.environ['MP_SCREEN'])
 p.fill('#mpP1_4','300')
 expect(p.locator('#mpFacts')).to_contain_text('No scale')
 expect(p.locator('#mpReview tr').last).to_contain_text('Review')
 p.click('#mpApply')
 with p.expect_download() as archive:p.click('#mpExport')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert len(z.namelist())==5
  assert json.loads(z.read('Inspection.json'))['axes'][0]['suggested'] is None
  assert b'Review required' in z.read('Acceptance.html')
 p.locator('dialog').get_by_text('Close',exact=True).click()
 with p.expect_download(timeout=60000) as archive:p.click('#uwZip')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert json.loads(z.read('Machine.ocnc'))['project']['multiPoint']['axes'][0]['points'][1][4]==300
  assert any('Multi-point/Acceptance.html' in s for s in z.namelist())
 p.evaluate("job.revision='Changed'")
 click('Multi-point calibration')
 expect(p.locator('#mpApply')).to_be_disabled()
 expect(p.locator('#mpBanner')).to_contain_text('Outdated')
 assert not errors,errors
 print('Multi-point calibration, review, stale records and acceptance exports OK')
