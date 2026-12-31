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
 click('Controller diagnostics')
 settings=p.evaluate("""()=>({...Object.fromEntries(Object.keys(linkNames).map(k=>['$'+k,0])),...fwpValues(fwpSeed(job,'GRBL')),$110:500,$111:500,$112:500})""")
 for name,x in [('Factory',300),('Previous',255),('Target',200)]:
  settings['$100']=x
  p.fill('#cdxText','Grbl 1.1h\n'+'\n'.join(k+'='+str(n) for k,n in settings.items()))
  p.fill('#cdxName',name)
  p.click('#cdxAdd')
 click('Controller profiles')
 p.fill('#cvUnit','LAB-01')
 for i in range(3):
  p.select_option('#cvSnapshot',str(i))
  p.fill('#cvRef','Service '+str(i))
  if i==2:p.select_option('#cvType',index=1)
  p.click('#cvStore')
  assert 'Profile saved' in p.inner_text('#cvNotice'),p.inner_text('#cvNotice')
 p.click('#cvAddPanel summary')
 p.select_option('#cvTarget','0')
 p.select_option('#cvSource','1')
 p.select_option('#cvFactory','2')
 p.check('#cvMetric')
 p.check('#cvOnly')
 assert 'Different' in p.inner_text('#cvTable')
 p.get_by_label('Include $100',exact=True).check()
 assert 'Draft' in p.inner_text('#cvBanner'),p.inner_text('#cvIssues')
 if os.getenv('CV_SCREEN'):p.locator('dialog').screenshot(path=os.environ['CV_SCREEN'])
 with p.expect_download() as archive:p.click('#cvExport')
 with zipfile.ZipFile(archive.value.path()) as z:
  rollback=z.read('Target-before.json')
  assert json.loads(rollback)['profile']['snap']['values']['$100']==200
  assert b'255' in z.read('Rollback worksheet.csv')
  assert json.loads(z.read('Review.json'))['after']['$100']==255
 p.select_option('#cvMode','2')
 assert '0 selected' in p.inner_text('#cvBanner')
 p.click('#cvAddPanel summary')
 with p.expect_file_chooser() as picker:p.click('#cvImport')
 picker.value.set_files(dict(name='profile.json',mimeType='application/json',buffer=rollback))
 p.locator('#cvNotice').filter(has_text='already stored').wait_for()
 p.locator('dialog').get_by_text('Close',exact=True).click()
 click('Controller profiles')
 assert p.input_value('#cvMode')=='2'
 assert p.evaluate('validate(JSON.parse(JSON.stringify(job))).configVault.profiles.length')==3
 assert not errors,errors
 print('Controller profiles, references, draft selection and rollback passed')
