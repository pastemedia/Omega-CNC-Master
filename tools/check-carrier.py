"""Compare the generated KiCad schematic netlists with unrouted PCB pads."""
import csv, re, subprocess, sys
from pathlib import Path
from xml.etree import ElementTree

base = Path(sys.argv[1])
for axes in range(2, 6):
    stem = base / f'carrier{axes}'
    xml = stem.with_suffix('.xml')
    subprocess.run(['kicad-cli','sch','export','netlist','--format','kicadxml','-o',xml,stem.with_suffix('.kicad_sch')],check=True)
    nets = ElementTree.parse(xml).findall('.//net')
    schematic = {(node.get('ref'), node.get('pin')): net.get('name') for net in nets for node in net.findall('node')}
    pcb = {}
    for chunk in stem.with_suffix('.kicad_pcb').read_text().split('(footprint "')[1:]:
        if chunk.startswith("Omega:Mount_3.2mm"): continue
        ref = re.search(r'fp_text reference "(J\d+)"',chunk)[1]
        for number, name in re.findall(r'\(pad "(\d+)".*?\(net \d+ "([^"]+)"',chunk):
            pcb[ref,number] = name
    assert len(nets)==3*axes+2 and len(pcb)==8*axes+2 and schematic==pcb, (axes,schematic,pcb)
    with stem.with_suffix('.csv').open() as stream:
        rows = list(csv.DictReader(stream))
    assert len(rows) == 5*axes
    assert {(r['Axis connector'], r['Pin']):'/' + r['Net'] for r in rows} == {k:v for k,v in pcb.items() if k[0]!='J1'}, (rows[0],pcb)
    for r in rows:
        assert pcb['J1',r['MCU pin']] == '/' + r['Net']
    print(axes, 'axes, matching pins', len(pcb))
    subprocess.run(['kicad-cli','pcb','drc','-o',stem.with_suffix('.rpt'),stem.with_suffix('.kicad_pcb')],check=True)
