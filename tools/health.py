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
 p.locator('dialog').get_by_text('Close',exact=True).click()
 click('Machine health')
 p.click('#mhArchive')
 expect(p.locator('#mhNotice')).to_contain_text('archived')
 p.click('#mhArchive')
 expect(p.locator('#mhNotice')).to_contain_text('already archived')
 p.select_option('#mhKind','3')
 for k,s in dict(Part='X switch',Ref='Observation 22',By='Rao').items():
  p.fill('#mh'+k,s)
 for k,s in dict(Expected='High',Idle='Low',Active='High',Released='High').items():
  p.select_option('#mh'+k,s)
 p.click('#mhPreview')
 expect(p.locator('#mhAdvice')).to_contain_text('Failed to release')
 p.click('#mhSave')
 expect(p.locator('#mhBanner')).to_contain_text('1 open fault')
 click('Schedule preventive service')
 for k,s in dict(Task='Guide inspection',Owner='Rao',Days='30',Start='2020-04-05').items():
  p.fill('#mh'+k,s)
 p.click('#mhSchedule')
 expect(p.locator('#mhBanner')).to_contain_text('1 due task')
 if os.getenv('MH_SCREEN'):p.locator('dialog').screenshot(path=os.environ['MH_SCREEN'])
 with p.expect_download() as archive:p.click('#mhExport')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert len(z.namelist())==7
  data=json.loads(z.read('Health.json'))
  assert data['tests'][0]['fault'] and data['book']['schedules'][0]['date']=='2020-05-05'
  assert b'Observation 22' in z.read('Service.html')
 p.locator('dialog').get_by_text('Close',exact=True).click()
 with p.expect_download(timeout=60000) as archive:p.click('#uwZip')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert len(json.loads(z.read('Machine.ocnc'))['project']['healthHistory']['studies'])==1
  assert any('Machine health/Health.html' in s for s in z.namelist())
 assert not errors,errors
 print('Machine health, sensor diagnostics, service scheduling and reports OK')
