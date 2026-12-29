"""Run KiCad 9 checks on an extracted passive limit board study."""
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
import csv
import subprocess
import sys

with TemporaryDirectory() as work:
    for directory in sys.argv[1:]:
        folder = Path(directory)
        def check(*args):
            subprocess.run(['kicad-cli', *args], cwd=folder, check=True)
        check('sch', 'erc', '--exit-code-violations', 'Limits.kicad_sch', '-o', work+'/erc')
        check('pcb', 'drc', '--schematic-parity', '--exit-code-violations', 'Limits.kicad_pcb', '-o', work+'/drc')
        check('sch', 'export', 'netlist', '--format', 'kicadxml', 'Limits.kicad_sch', '-o', work+'/nets.xml')
        root = ElementTree.parse(work+'/nets.xml')
        pins = {(node.get('ref'),node.get('pin')):net.get('name')
                for net in root.findall('.//net') for node in net.findall('node')}
        with (folder/'Parts.csv').open(encoding='utf-8-sig') as stream:
            expected = {(row['Ref'],str(i)):'/'+row['Pad '+str(i)]
                        for row in csv.DictReader(stream) for i in (1,2)}
        assert pins == expected, folder
        print(folder, len(pins), 'matching pads')
