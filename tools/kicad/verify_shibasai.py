"""Read-only independent checks of the saved native KiCad artifacts.

Run after CLI ERC, DRC with schematic parity, and kicadxml netlist export.
Uses KiCad's bundled Python. Does NOT regenerate/overwrite edited designs.
"""
from pathlib import Path
from collections import Counter
import json, xml.etree.ElementTree as ET
import pcbnew as pcb

ROOT=Path(__file__).resolve().parents[2]
P=ROOT/'hardware/shibasai2026/kicad'
V=P/'verification'
expected={
    '+5V_IN':'F1.1 J1.1',
    '+5V_LED':'C1.1 F1.2 R1.1 R2.1 U2.2 U3.2 W1.1 W1.2 W2.1 W2.2 W3.1 W3.2 W4.1 W4.2',
    'GND':'C1.2 J1.2 U1.13 U2.1 U3.1 W5.1 W5.2 W6.1 W6.2 W7.1 W7.2',
    'LEFT_IN':'U1.2 U2.3 W8.1 W8.2',
    'RIGHT_IN':'U1.4 U3.3 W9.1 W9.2',
    'LEFT_LED+':'D1.2 J2.1 R1.2',
    'RIGHT_LED+':'D2.2 J3.1 R2.2',
    'LEFT_RETURN':'D1.1 J2.2 U2.4',
    'RIGHT_RETURN':'D2.1 J3.2 U3.4',
}
tree=ET.parse(V/'netlist.xml')
nets={n.attrib['name']: {p.attrib['ref']+'.'+p.attrib['pin'] for p in n.findall('node')} for n in tree.findall('./nets/net')}
for net,terminals in expected.items():
    assert nets['/'+net]==set(terminals.split()),(net,nets.get('/'+net))
for number in [1,3,5,6,7,8,9,10,11,12,14]:
    containing=[name for name,nodes in nets.items() if 'U1.'+str(number) in nodes]
    assert len(containing)==1 and containing[0].startswith('unconnected-'),containing

board=pcb.LoadBoard(str(P/'shibasai_104303.kicad_pcb'))
fps={f.GetReference():f for f in board.GetFootprints()}
pcb_pins={f.GetReference()+'.'+p.GetNumber():p.GetNetname() for f in fps.values() for p in f.Pads() if f.GetReference()!='H0'}
for net,terminals in expected.items():
    for terminal in terminals.split():
        if terminal.startswith(('D1.','D2.')):continue # Off-board cube LEDs.
        assert pcb_pins[terminal]=='/'+net,(terminal,pcb_pins.get(terminal))
holes=[p for f in fps.values() for p in f.Pads() if p.GetAttribute()==pcb.PAD_ATTRIB_PTH]
positions=Counter((p.GetPosition().x,p.GetPosition().y) for p in holes)
assert len(holes)==420 and len(positions)==420,'Duplicate/missing drilled grid pad'
tracks=list(board.GetTracks())
assert len(tracks)==356 and all(t.GetLayer()==pcb.B_Cu for t in tracks),'Non-factory copper added'
for i in range(1,10):
    f=fps['W'+str(i)]
    assert {p.GetNumber() for p in f.Pads()}=={'1','2'}
    assert all(p.GetAttribute()==pcb.PAD_ATTRIB_SMD for p in f.Pads())
    native=(P/'Shibasai.pretty'/('WIRE_W'+str(i)+'.kicad_mod')).read_text(encoding='utf-8')
    assert '(jumper_pad_groups ("1" "2"))' in native
erc=json.loads((V/'erc.json').read_text(encoding='utf-8'))
drc=json.loads((V/'drc.json').read_text(encoding='utf-8'))
assert all(not s['violations'] for s in erc['sheets'])
assert all(not drc[k] for k in ['violations','unconnected_items','schematic_parity'])
report={'kicad_version':erc['kicad_version'],'result':'PASS','native_netlist_expected_active_nets':len(expected),
        'USB_5V_and_3V3_isolated':True,'unique_drilled_grid_holes':len(positions),
        'factory_BCu_segments':len(tracks),'insulated_jumpers':9,'ERC_violations':0,'DRC_violations':0,
        'unconnected_items':0,'schematic_parity_issues':0,
        'scope':'Logical/native model checks only. Not measured fit, manufacturing data, thermal or physical electrical testing.'}
(V/'native-audit.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report,indent=2))
