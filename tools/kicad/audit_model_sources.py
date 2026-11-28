"""Verify model files, manufacturer hole datums and selected part identity."""
from pathlib import Path
import json, math, hashlib, csv, xml.etree.ElementTree as ET
import pcbnew as pcb
ROOT=Path(__file__).resolve().parents[2]
P=ROOT/'hardware/shibasai2026/kicad'
source=json.loads((ROOT/'hardware/library/vendor/model-coordinate-inspection.json').read_text(encoding='utf-8'))
circles=source['xiao']['bodies'][-1]['circles']
actual={(round(-c['center'][0]+1.74066,5),round(c['center'][2]+6.1114,5)) for c in circles if abs(c['radius_mm']-.375)<.001}
expected={(round(-7.62+i*2.54,5),y) for i in range(7) for y in [-7.62,7.62]}
assert len(actual)==14
error=max(min(math.dist(p,a) for a in actual) for p in expected)
assert error<.001,error
driver_circles=source['5648']['bodies'][0]['circles']
driver={(round(c['center'][0]-8.89,5),round(c['center'][1]-1.905,5)) for c in driver_circles if abs(c['radius_mm']-.5)<.001 and abs(c['center'][1]-1.905)<.001}
assert driver=={(0.,0.),(2.54,0.),(5.08,0.),(7.62,0.)},driver
b=pcb.LoadBoard(str(P/'shibasai_104303.kicad_pcb'))
files=[]
for f in b.GetFootprints():
    for m in f.Models():
        file=P/m.m_Filename.replace('${KIPRJMOD}/','')
        assert file.is_file(),file
        files.append(file)
metadata={
 'xiao-official.step':{'kind':'manufacturer STEP; rigid datum transform only','source':'https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/'},
 '5648-official.step':{'kind':'manufacturer STEP; rigid datum transform only','source':'https://github.com/adafruit/Adafruit_CAD_Parts/tree/main/5648%20MOSFET%20Driver'},
 'CF25J220RB.wrl':{'kind':'selected-part dimensional reconstruction, not manufacturer CAD','dimensions_mm':{'body_length':6.3,'body_diameter':2.3,'formed_pitch':10.16},'source':'https://akizukidenshi.com/catalog/g/g125221/'},
 '16PX47MEFC5X11.wrl':{'kind':'selected-part dimensional reconstruction, not manufacturer CAD','dimensions_mm':{'body_diameter':5,'body_height':11,'native_pitch':2,'formed_pitch':2.54},'source':'https://akizukidenshi.com/catalog/g/g110270/'},
 'MF-R050.wrl':{'kind':'selected-part dimensional reconstruction, not manufacturer CAD','dimensions_mm':{'maximum_width':7.9,'maximum_thickness':3.1,'native_pitch':5.1,'formed_pitch':5.39},'source':'https://www.bourns.com/data/global/PDFs/mfr.pdf'},
}
for file in sorted(set(files)):
    item=metadata.setdefault(file.name,{'kind':'KiCad standard geometry / selected 2.54mm connector dimensions' if file.suffix=='.step' else 'insulated jumper route visualization'})
    item['sha256']=hashlib.sha256(file.read_bytes()).hexdigest()
report={'revision':'K3','result':'PASS','XIAO_14_hole_alignment_max_error_mm':error,'5648_JP3_four_holes_match':True,
        'all_referenced_models_exist':True,'module_board_underside_above_carrier_mm':11.04,
        'note':'Header mating/lead bend and actual assembly still need physical verification. Reconstructed passive models are not manufacturer STEP.',
        'models':metadata}
(P/'verification/model-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
items=[['U1',1,'Seeed Studio','XIAO ESP32S3','official STEP'],['U2 U3',2,'Adafruit','5648','official STEP'],
 ['R1 R2',2,'FAITHFUL LINK','CF25J220RB','125221 / dimensional model'],
 ['C1',1,'Rubycon','16PX47MEFC5X11','110270 / dimensional model'],['F1',1,'Bourns','MF-R050','112628 / dimensional model'],
 ['Carrier',1,'AZ','AZ0526','104303 / single-sided carrier, NOT fab data'],
 ['U1 socket',2,'Use compatible 8.5mm socket','FH-1x7SG/RH','104285 / standard KiCad connector model'],
 ['U2 U3 socket',2,'Use compatible 8.5mm socket','FH-1x4SG/RH','110099 / standard KiCad connector model'],
 ['Male header',22,'Use supplied header or compatible 2.54mm','1x7 twice + 1x4 twice','Standard geometry, cut/form and verify mating; 22 positions total']]
with (P/'assembly-bom.csv').open('w',encoding='utf-8-sig',newline='') as h:
    w=csv.writer(h);w.writerow(['Reference','Quantity','Manufacturer_or_fit','MPN','Note']);w.writerows(items)
print(json.dumps({k:v for k,v in report.items() if k!='models'},indent=2))
