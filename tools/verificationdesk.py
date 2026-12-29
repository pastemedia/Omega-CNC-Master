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
 from pathlib import Path
 folder=Path(os.environ['OMEGA_EMBED'])/'avr0'
 q=json.loads((folder/'Training.ocnc').read_text(encoding='utf8'))['project']
 p.evaluate("v=>edit(v.id,'',v)",q)
 click('Build manager')
 p.click('#bldVerify')
 expect(p.locator('#vxBuilds')).to_contain_text('Within budget')
 if (folder/'alternate.elf').exists():
  p.set_input_files('#vxalternate',folder/'alternate.elf')
  expect(p.locator('#vxBuilds')).not_to_contain_text('Missing')
  expect(p.locator('#vxBuilds')).not_to_contain_text('Rejected')
 p.locator('#vxTabs').get_by_text('Controller',exact=True).click()
 for key,value in dict(unit='Bench-102',identity='1E950F',volts='5',clock='16',rail='5',frequency='16').items():
  p.fill('#vx'+key,value)
 p.select_option('#vxmode','Fresh')
 for key in ['isolated','reset','heartbeat']:p.select_option('#vx'+key,'1')
 p.locator('#vxTabs').get_by_text('Memory',exact=True).click()
 before=bytes([255])*32768
 loader=bytes([90])*512
 app=bytes(p.evaluate("""()=>Array.from(ebInspect(vxRecipe(job),Uint8Array.from(atob(job.embedded.elf),c=>c.charCodeAt(0))).image)"""))
 after=app+before[len(app):-512]+loader
 def load(key,data):
  p.set_input_files('#vx'+key,dict(name=key+'.bin',mimeType='application/octet-stream',buffer=data))
  expect(p.locator('#vxExport')).to_be_enabled()
 load('before',before)
 load('again',bytes([0])+before[1:])
 expect(p.locator('#vxPrivate')).to_be_disabled()
 expect(p.locator('#vxChecks')).to_contain_text('Mismatch')
 load('again',before)
 for k,data in dict(loader=loader,after=after,restored=before).items():load(k,data)
 expect(p.locator('#vxStatus')).to_contain_text('Recorded comparisons agree')
 with p.expect_download() as pair:p.click('#vxPrivate')
 with zipfile.ZipFile(pair.value.path()) as z:
  assert z.read('Original.bin')==z.read('Repeat.bin')==before
 load('after',after[:27]+bytes([after[27]^1])+after[28:])
 expect(p.locator('#vxPages')).to_contain_text('Application')
 if os.environ.get('VX_SCREEN'):p.locator('#vxHome').screenshot(path=os.environ['VX_SCREEN'])
 with p.expect_download() as archive:p.click('#vxExport')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert z.testzip() is None
  assert not any(n.endswith(('.bin','.elf')) for n in z.namelist())
  r=json.loads(z.read('Review.json'))
  assert r['checks'][1][4]=='Mismatch' and r['pages'][0][2]==1
 if os.environ.get('VX_ZIP'):archive.value.save_as(os.environ['VX_ZIP'])
 p.locator('#vxTabs').get_by_text('Controller',exact=True).click()
 p.fill('#vxunit','Bench-Next')
 assert p.input_value('#vxrail')==p.input_value('#vxidentity')==''
 assert p.input_value('#vxreset')=='0'
 p.locator('#vxTabs').get_by_text('Memory',exact=True).click()
 expect(p.locator('#vxChecks')).not_to_contain_text('Match')
 p.click('#vxClear')
 expect(p.locator('#vxPrivate')).to_be_disabled()
 assert not errors,errors
 print('Verification and private backup checks passed')
