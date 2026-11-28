"""Independent copper/jumper audit against expected terminals and OEM 5648 nets."""
from pathlib import Path
import csv,json,xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'hardware/shibasai2026/assembly'

def main():
    parent={}
    def find(a):
        parent.setdefault(a,a)
        if parent[a]!=a:parent[a]=find(parent[a])
        return parent[a]
    def union(a,b):parent[find(a)]=find(b)
    for c in range(1,31):
        for rows in ['ABCDE','FGHIJ']:
            for r in rows:union(rows[0]+str(c),r+str(c))
    for rail in ['NT','PT','NB','PB']:
        for c in range(1,31):union(rail+'1',rail+str(c))
    with (OUT/'jumper-list.csv').open(encoding='utf-8-sig') as f:
        jumpers=list(csv.reader(f))[1:]
    for _,a,b in jumpers:union(a,b)
    # Independently specified circuit terminals, not generated pad-list labels.
    expected={
        'RAW':['I12','J12'],
        'P':['PT12','PT14','J15','E15','G24','A24'],
        'G':['NT2','NT14','G2','G23','A23'],
        'LS':['C2','G25'], 'RS':['C4','A25'],
        'LP':['J19','F19'],'RP':['E19','B19'],
        'LR':['G26','F26'],'RR':['A26','B26'],
        'USB5V_ISOLATED':['G1'],'3V3_ISOLATED':['G3'],
        'BOTTOM_MINUS_UNUSED':['NB1'],'BOTTOM_PLUS_UNUSED':['PB1']}
    roots={}
    for net,pads in expected.items():
        r={find(p) for p in pads}
        assert len(r)==1,('missing copper/jumper connection',net,pads)
        roots[net]=next(iter(r))
    assert len(set(roots.values()))==len(roots),('unexpected net short',roots)
    brd=ET.parse(ROOT/'hardware/library/vendor/adafruit/5648.brd').getroot()
    nets={n.attrib['name']:{(r.attrib['element'],r.attrib['pad']) for r in n.findall('contactref')}
          for n in brd.findall('./drawing/board/signals/signal')}
    for net,pad in [('GND','1'),('VIN','2'),('SIGNAL','3'),('OUT','4')]:assert ('JP3',pad) in nets[net]
    assert {('Q1','1'),('R2','2')}<=nets['SIGNAL']
    assert {('Q1','2'),('R2','1')}<=nets['GND']
    assert ('Q1','3') in nets['OUT']
    assert ('D3','C') in nets['VIN'] and ('D3','A') in nets['OUT']
    assert not nets['VIN']&nets['SIGNAL']
    resistor=220
    current=(5-2.9)/resistor
    power=current**2*resistor
    # Conservative resistor bound: hypothetical LED short, +5% supply/-5% R.
    short_current=5.25/(resistor*.95)
    short_power=5.25**2/(resistor*.95)
    assert short_power<.25
    report={'independent_copper_and_csv_check':'PASS','distinct_terminal_nets':len(expected),
            'OEM_5648_terminal_and_low_side_switch_check':'PASS',
            'nominal_LED_current_mA':round(current*1000,3),'nominal_resistor_power_W':round(power,4),
            'assumed_supply_upper_V':5.25,'assumed_resistance_lower_ohm':209,
            'hypothetical_shorted_LED_current_mA':round(short_current*1000,3),
            'hypothetical_shorted_LED_resistor_power_W':round(short_power,4),
            'scope':'DC topology + OEM net references + static bounds, not SPICE, ERC certification, measured fit or operation',
            'remaining':['DC jack contact identification and polarity','No reverse supply protection',
                         'Physical header orientation and solder bridges','Measured LED brightness/current',
                         'Boot/reset/disconnect firmware fail-safe','Thermal and 8-hour exhibition test']}
    (OUT/'electrical-audit.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(json.dumps(report))

if __name__=='__main__':main()
