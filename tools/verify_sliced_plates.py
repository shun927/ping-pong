"""Preserve and bound-check the unmodified G-code produced in Creality Print."""
from pathlib import Path
import json
import re
import shutil
import sys
import zipfile
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parents[1]
# Creality Print の一時フォルダー（…/crealityprint_model/<日付>/<ID>/Metadata）を第1引数で渡す
SRC=None
DEST=ROOT/'output/shibasai2026/print/archive/generic-pla/ready-gcode'
NAMES=['01_Cube_A_and_fit_tests','02_Cube_B','03_LED_deck_A','04_LED_deck_B','05_Control_body_and_lid']
NUMBER=r'[-+]?(?:\d+(?:\.\d*)?|\.\d+)'
def main():
    global SRC, DEST
    if len(sys.argv)>1:SRC=Path(sys.argv[1])
    if SRC is None:sys.exit("usage: verify_sliced_plates.py <CrealityPrint Metadata dir> [dest]")
    if len(sys.argv)>2:DEST=Path(sys.argv[2])
    DEST.mkdir(exist_ok=True)
    results=[]
    sources=sorted(SRC.glob('*.gcode'),key=lambda p:int(p.name.split('.')[-2]))
    assert len(sources)==5, sources
    for i,name in enumerate(NAMES):
        source=sources[i]
        text=source.read_text(encoding='utf-8')
        positions={k:0.0 for k in 'XYZ'}
        coords={k:[] for k in 'XYZ'}
        absolute=True
        for line in text.splitlines():
            cmd=line.split(';')[0].strip()
            if cmd=='G90':absolute=True
            elif cmd=='G91':absolute=False
            elif re.match(r'^G(?:0|1|2|3)\s',cmd):
                for k,s in re.findall(r'([XYZ])('+NUMBER+')',cmd):
                    positions[k]=float(s) if absolute else positions[k]+float(s)
                    coords[k].append(positions[k])
        limits={'X':220,'Y':220,'Z':250}
        bounds={k:[min(v),max(v)] for k,v in coords.items()}
        assert all(lo>=-0.01 and hi<=limits[k]+0.01 for k,(lo,hi) in bounds.items()),bounds
        assert abs(bounds['Z'][0]-.2)<.01,bounds
        out=DEST/(name+'.gcode')
        shutil.copyfile(source,out)
        assert out.read_bytes()==source.read_bytes()
        duration=re.search(r'; estimated printing time \(normal mode\) = (.+)',text).group(1)
        grams=float(re.search(r'; total filament used \[g\] = ([\d.]+)',text).group(1))
        results.append(dict(plate=i+1,name=name,time=duration,filament_g=grams,motion_bounds_mm=bounds,first_layer_z=.2,gcode_unmodified=True))
    project=Path(sys.argv[3]) if len(sys.argv)>3 else ROOT/'output/shibasai2026/print/archive/generic-pla/Ping_Ender3V3_PLA_READY.3mf'
    with zipfile.ZipFile(project) as z:
        assert z.testzip() is None
        config=ET.fromstring(z.read('Metadata/model_settings.config'))
        assert len(config.findall('plate'))==5 and len(config.findall('object'))==10
        for name in z.namelist():
            if name.endswith(('.model','.xml','.rels')):ET.fromstring(z.read(name))
    (DEST/'verification.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
    print(json.dumps(results,indent=2))
if __name__=='__main__':main()
