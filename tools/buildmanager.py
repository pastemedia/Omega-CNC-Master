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
 from pathlib import Path
 import json,zipfile
 root=Path(os.environ['OMEGA_EMBED'])
 for i in range(7):
  folder=root/('avr'+str(i))
  q=json.loads((folder/'Training.ocnc').read_text(encoding='utf8'))['project']
  p.evaluate("v=>edit(v.id,'',v)",q)
  click('Build manager')
  assert 'Within modeled' in p.inner_text('#bldMemory'),p.inner_text('#bldMessage')
  image=folder/('compare.hex' if i<3 else 'compare.bin')
  p.set_input_files('#bldImage',image)
  p.get_by_text('Exact program match',exact=False).wait_for()
  if i:continue
  p.on('dialog',lambda d:d.accept())
  p.fill('#bldName','bench-1.0')
  p.fill('#bldRef1','Training procedure 01')
  p.fill('#bldNote','Retain the original fixture configuration and compare the next build.')
  p.click('#bldKeep')
  assert 'Exact program match' in p.inner_text('#bldResult')
  assert 'Same program CRC' in p.inner_text('#bldCompare')
  p.set_input_files('#bldImage',image)
  p.get_by_text('Exact program match',exact=False).wait_for()
  if os.environ.get('BUILD_SCREEN'):
   p.add_style_tag(content='header{position:static!important}')
   p.locator('#bldHome').screenshot(path=os.environ['BUILD_SCREEN'])
  with p.expect_download() as archive:p.click('#bldZip')
  if os.environ.get('BUILD_ZIP'):archive.value.save_as(os.environ['BUILD_ZIP'])
  with zipfile.ZipFile(archive.value.path()) as z:
   assert z.testzip() is None
   assert z.read('build.elf')==(folder/'build.elf').read_bytes()
   assert json.loads(z.read('Build-review.json'))['image']['matched']
   assert json.loads(z.read('Versions.json'))['history'][0]['version']=='bench-1.0'
  p.fill('#bldLog','build.c:20: error: undefined reference to omega_scan')
  assert 'Link failed' in p.inner_text('#bldErrors')
  p.select_option('#bldOpt','2' if p.input_value('#bldOpt')=='s' else 's')
  assert 'Source differs' in p.inner_text('#bldCompare')
  p.set_input_files('#bldElf',folder/'build.elf')
  p.get_by_text('Rejected',exact=False).first.wait_for()
  with p.expect_download() as failed:p.click('#bldZip')
  with zipfile.ZipFile(failed.value.path()) as z:
   assert b'Rejected artifact' in z.read('Recovery.txt')
   assert 'build.elf' not in z.namelist()
  p.click('#bldLoad')
  assert p.input_value('#bldRef1')=='Training procedure 01'
  p.set_input_files('#bldElf',folder/'build.elf')
  p.get_by_text('Within modeled',exact=False).first.wait_for()
  p.click('#bldApply')
  click('Save project')
  assert 'Same program CRC' in p.inner_text('#bldCompare')
  p.evaluate("""()=>{
   window.chrome??={}
   const b=new EventTarget()
   b.postMessage=s=>{
    const data=s.startsWith('build-tools:')?{buildTools:s.slice(12),tools:['avr-gcc.exe']}:
     {avrBuild:JSON.parse(s.slice(9)).id,elf:job.embedded.elf}
    setTimeout(()=>b.dispatchEvent(new MessageEvent('message',{data})),5)
   }
   window.chrome.webview=b
   editor()
  }""")
  p.click('#bldTools')
  p.get_by_text('avr-gcc.exe found',exact=False).wait_for()
  p.click('#bldCompile')
  p.get_by_text('Within modeled',exact=False).first.wait_for()
 assert not errors,errors
 print('Build manager passed for all seven targets')
