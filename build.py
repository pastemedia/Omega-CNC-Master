from pathlib import Path
root=Path(__file__).parent
web=root/'web'
read=lambda n:(web/n).read_text(encoding='utf8')
(root/'Omega.html').write_text(read('frame.html').replace('/*STYLE*/',read('style.css')).replace('/*APP*/','\n'.join(read(s+'.js') for s in ['catalog','engine','art','hardware','app'])),encoding='utf8')
