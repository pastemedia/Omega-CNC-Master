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
 click('Controller link')
 assert p.is_disabled('#lkScan')
 click('Load example')
 assert p.inner_text('#lkCount')=='1 / 5'
 click('Use as baseline')
 sample=p.input_value('#lkText')
 p.fill('#lkText',sample.replace('$100=250','$100=275'))
 assert 'Changed' in p.inner_text('#lkSettings')
 p.click('#lkNext')
 assert '350' in p.inner_text('#lkScreen')
 click('Play')
 p.get_by_text('5 / 5',exact=True).wait_for()
 assert 'X limit' in p.inner_text('.lkOn')
 click('Apply review')
 assert p.evaluate('job.controllerLink.baseline.values["$100"]')==250
 assert 'Hard limit triggered' in p.inner_text('#lkEvents')
 assert p.inner_text('#lkCount')=='5 / 5'
 if os.environ.get('LINK_SCREEN'):
  p.wait_for_selector('#toast',state='hidden')
  p.add_style_tag(content='header{position:static!important}')
  p.locator('#lkStudio').screenshot(path=os.environ['LINK_SCREEN'])
 with p.expect_download() as result:
  click('Export review ZIP')
 if os.environ.get('LINK_ZIP'):
  result.value.save_as(os.environ['LINK_ZIP'])
 with zipfile.ZipFile(result.value.path()) as z:
  assert json.loads(z.read('Snapshot.json'))['values']['$100']==275
  assert json.loads(z.read('Baseline.json'))['values']['$100']==250
  assert b'Changed' in z.read('Settings.csv')
 p.fill('#lkText',sample+'\n$100=450')
 assert p.is_disabled('#lkFreeze')
 p.evaluate("""()=>{
  window.chrome??={}
  const b=new EventTarget()
  b.postMessage=s=>{
   const [verb,port,baud,seconds,token]=s.split(':')
   if(verb!=='listen')throw Error('unexpected command')
   const data=port?{serialText:'<Idle|MPos:1,2,3>',token,port,baud:+baud,seconds:+seconds}:{serialPorts:['COM7'],token,hints:{COM7:'VID 1234 · PID 5678'}}
   setTimeout(()=>b.dispatchEvent(new MessageEvent('message',{data})),5)
  }
  window.chrome.webview=b
  editor()
 }""")
 assert p.inner_text('#lkCount')=='1 / 5'
 click('Refresh ports')
 p.wait_for_selector('#lkListen:enabled')
 p.select_option('#lkBaud','57600')
 click('Listen')
 p.get_by_text('1 / 1',exact=True).wait_for()
 assert '57600' in p.inner_text('#lkInfo') and 'VID 1234' in p.inner_text('#lkInfo')
 click('Remove applied review')
 assert not p.evaluate('!!job.controllerLink')
 assert not errors,errors
 print('Controller replay, snapshot, archive and simulated COM passed')
