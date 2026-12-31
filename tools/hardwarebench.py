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
 p.evaluate("""()=>{
  window.chrome=window.chrome||{}
  const bus=window.chrome.webview=new EventTarget()
  window.requests=[]
  bus.postMessage=request=>{
   window.requests.push(request)
   const token=request.split(':').at(-1)
   const data=request.startsWith('usb-list:')?{request,devices:[{id:'16C0:05DC',problem:0}]}:
    request.startsWith('identify:')?{request,snapshot:{signature:'1E9801'}}:
    request.startsWith('listen::')?{token,serialPorts:['COM3']}:
    {token,port:'COM3',baud:115200,seconds:5,serialText:window.fixture}
   setTimeout(()=>bus.dispatchEvent(new MessageEvent('message',{data})),5)
  }
 }""")
 click('Hardware bench')
 expect(p.locator('#hbIdentify')).to_be_disabled()
 p.click('#hbScan')
 expect(p.locator('#hbDevices')).to_contain_text('USBasp')
 p.check('#hbSafe')
 p.click('#hbIdentify')
 expect(p.locator('#cwhbidentity')).to_have_value('1E9801')
 assert not p.is_checked('#hbSafe')
 for k,v in dict(operator='Test lab',reference='LAB01',instrument='G1',firmware='Vendor01',date='2020-04-04',due='2021-01-01').items():p.fill('#cwhb'+k,v)
 for i in range(2):
  for j in range(8):p.fill('#hbM'+str(i)+str(j),'0.1' if j==1 else '10')
 def sample(x=0,q=0,g=1,s=0):
  n=len(rows)+1
  rows.append(','.join(map(str,[n,n*10,x,x^2,q,q if g and not s else 0,g,s])))
 rows=[]
 sample();sample(1);sample(2)
 for q in [1,2,4]:
  sample(0,q);sample(0,q,0);sample(0,q,1,1)
 sample()
 text=p.locator('#hbSpec').text_content()+'\n'+'\n'.join(rows)
 def upload(t):p.set_input_files('#hbFile',{'name':'fixture.csv','mimeType':'text/csv','buffer':t.encode()})
 upload(text.replace('Vendor01','Vendor02'))
 expect(p.locator('#hbMessage')).to_contain_text('firmware differs')
 upload(text.replace('5,50,0,2,1,0','5,50,0,2,1,1'))
 expect(p.locator('#hbMessage')).to_contain_text('Output XOR')
 p.evaluate('text=>window.fixture=text',text)
 p.click('#hbPorts')
 expect(p.locator('#hbPort')).to_have_value('COM3')
 p.check('#hbSafe')
 p.click('#hbListen')
 expect(p.locator('#hbBanner')).to_contain_text('Evidence recorded')
 assert p.evaluate("requests.every(r=>/^(usb-list|identify:2560|listen):/.test(r))")
 if os.getenv('HB_SCREEN'):p.locator('dialog').screenshot(path=os.environ['HB_SCREEN'])
 p.fill('#hbM05','10.3')
 expect(p.locator('#hbMetrics')).to_contain_text('Outside tolerance')
 p.fill('#hbM05','10')
 import tempfile,subprocess,pathlib
 p.get_by_text('Check analysis firmware',exact=True).click()
 with tempfile.TemporaryDirectory() as folder:
  path=pathlib.Path(folder)
  (path/'build.c').write_text(p.evaluate('ebRecipe(job,job.embedded).source'))
  subprocess.run(['avr-gcc','-mmcu=atmega2560','-std=c99','-Os','build.c','-o','build.elf'],cwd=folder,check=True)
  p.set_input_files('#hbImage',path/'build.elf')
  expect(p.locator('#hbFit')).to_contain_text('Fits analysis')
 p.click('#hbSave')
 expect(p.locator('#hbMessage')).to_contain_text('Applied')
 with p.expect_download() as archive:p.click('#hbZip')
 with zipfile.ZipFile(archive.value.path()) as z:
  assert 'Samples.csv' in z.namelist() and json.loads(z.read('Analysis memory.json'))['fit']
  assert json.loads(z.read('Record.json'))['source']=='USBasp'
 p.locator('dialog').get_by_text('Close',exact=True).click()
 with p.expect_download(timeout=60000) as archive:p.click('#uwZip')
 with zipfile.ZipFile(archive.value.path()) as z:
  data=json.loads(z.read('Machine.ocnc'))['project']
  assert 'Hardware bench/Coverage.csv' in z.namelist()
  assert p.evaluate('d=>hbReview(validate(d),d.hardwareBench).issues.length',data)==0
 click('Hardware bench')
 p.fill('#cwhbunit','U02')
 expect(p.locator('#hbM02')).to_have_value('')
 expect(p.locator('#cwhbidentity')).to_have_value('')
 p.locator('dialog').get_by_text('Close',exact=True).click()
 p.evaluate("job.revision='Changed'")
 click('Hardware bench')
 expect(p.locator('#hbBanner')).to_contain_text('Stale')
 expect(p.locator('#hbSave')).to_be_disabled()
 assert not errors
 print('Hardware bench bridge simulation, calibration and handoff passed')
