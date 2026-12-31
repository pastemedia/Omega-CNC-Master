import gzip, base64, json
from pathlib import Path
root=Path(__file__).parent
def read(p):return (root/p).read_text(encoding='utf8')
version=read('VERSION').strip()
for file,marker in [('Omega.csproj','<Version>{}</Version>'),('Omega.iss','AppVersion={}\n'),
                    ('Program.cs','Studio {}"'),('web/frame.html','{}</small>'),
                    ('web/workflow.js','manual · {}'),('web/studio.js','Studio {}'),
                    ('.github/workflows/windows.yml','[release {}]')]:
    if marker.format(version) not in read(file):
        raise ValueError(f'Expected version {version} in {file}')
modules=['catalog','artwork','cam','process','plc','nest','engine','art','hardware','controller','traces','studio','camview','cad','workflow','stable','commission','program','verify','builder','layout','backplane','preflight','axis','guide','finishing','line','components','carrier','routing','bringup','configurator','cyclelab','engineering','stations','assembly','cell','homing','firmware','acceptance','maintenance','motionlab','pcbcheck','boardstudio','customboard','integrated','fabrication','production','deployment','connectivity','platform','iointegration','mcustudio','diagnostics','setupwizard','automation','hmi','modbus','fieldio','drivebench','drivetune','commissionhub','devicecheck','connectiondesk','fwparams','visuallogic','linebench','modular','lineproject','benchdesk','generator','buildmanager','twinlab','feedback','plcbench','pinbridge','rehearsal','monitor','telemetry','vault','journey','compatibility','workspace','profiles','sequencecore','targets','embedded','variants','boardlink','fieldloop','chipdesk','hardwarewatch','recoverylab','firstmotion','cycleflow','platformdesk','controllerwizard','verificationdesk','limitboard','relayboard','procell','families','custommachine','visualprogram','sequencing','visualcompiler','hardwarebench','multipoint','health','twin','harness','distribution','cabinet','motherroute','firststart','fresh','blocks','comms','assistant','suite','unified','app']
libs=['opentype.js/dist/opentype.min.js','clipper-lib/clipper.js','paper/dist/paper-core.min.js']
code='\n;\n'.join([read('node_modules/'+p) for p in libs]+[read('web/'+p+'.js') for p in modules])
code=code.replace("/*OMEGA_LD*/''",json.dumps(read('web/analysis.ld')))
examples=[json.loads(read(f))['project'] for f in sorted((root/'examples').glob('*.ocnc'))]
code=code.replace('/*EXAMPLES*/[]',json.dumps(examples,separators=(',',':')))
for key,file in [('MODULE','pdf'),('WORKER','pdf.worker')]:
    data=read('node_modules/pdfjs-dist/build/'+file+'.min.mjs').encode()
    code=code.replace('__PDF_'+key+'__',base64.b64encode(gzip.compress(data,mtime=0)).decode())
page=read('web/frame.html').replace('/*STYLE*/',read('web/style.css')).replace('/*APP*/',code.replace('</script','<\\/script'))
(root/'Omega.html').write_bytes(page.encode())
