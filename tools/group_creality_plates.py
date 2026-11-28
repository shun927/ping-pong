"""Group the verified current parts into five full-size Ender-3 V3 beds."""
from pathlib import Path
import json
import zipfile
import xml.etree.ElementTree as ET
import numpy as np
from prepare_creality_3mf import OUT, NS, xml_bytes

ROOT=Path(__file__).resolve().parents[1]
TARGET=ROOT/'output/shibasai2026/print/archive/generic-pla/Ping_Ender3V3_PLA_5plates.3mf'
# (source project stem, plate index, lower left XY, rotate Z 90)
LAYOUT=[
 ('07_Cube_base_PRINT_TWICE',0,(52,52),False),
 ('01_TRIAL_connector',0,(55,10),False),
 ('02_TRIAL_USB',0,(85,30),False),
 ('03_TRIAL_LED_seat',0,(60,180),False),
 ('04_TRIAL_PCB_mount',0,(20,68),True),
 ('07_Cube_base_PRINT_TWICE',1,(52,52),False),
 ('08_LED_deck_PRINT_TWICE',2,(52,52),False),
 ('08_LED_deck_PRINT_TWICE',3,(52,52),False),
 ('05_Control_body',4,(55,6),False),
 ('06_Control_lid',4,(55,114),False),
]
NAMES=['01_Cube_A_and_fit_tests','02_Cube_B','03_LED_deck_A','04_LED_deck_B','05_Control_body_and_lid']
def main():
    native=zipfile.ZipFile(ROOT/'output/shibasai2026/print/archive/generic-pla/native-reference.3mf')
    model=ET.Element('{'+NS+'}model',{'unit':'millimeter','xmlns:BambuStudio':'http://schemas.bambulab.com/package/2021'})
    ET.SubElement(model,'{'+NS+'}metadata',{'name':'Application'}).text='Creality_Print V7.3.0.6157 Release'
    ET.SubElement(model,'{'+NS+'}metadata',{'name':'BambuStudio:3mfVersion'}).text='1'
    res=ET.SubElement(model,'{'+NS+'}resources');build=ET.SubElement(model,'{'+NS+'}build')
    config=ET.Element('config');plates=[]
    for i,name in enumerate(NAMES):
        plate=ET.Element('plate')
        for k,v in [('plater_id',str(i+1)),('plater_name',name),('locked','false')]:
            ET.SubElement(plate,'metadata',{'key':k,'value':v})
        plates.append(plate)
    bounds=[]
    for i,(stem,plate,lower,rot) in enumerate(LAYOUT,1):
        source=zipfile.ZipFile(OUT/(stem+'.3mf'))
        src=ET.fromstring(source.read('3D/3dmodel.model'))
        obj=src.find('.//{'+NS+'}object')
        obj.set('id',str(i));obj.set('name',stem)
        verts=obj.findall('.//{'+NS+'}vertex')
        v=np.array([[float(e.get(k)) for k in ('x','y','z')] for e in verts])
        if rot:v=v@np.array([[0,1,0],[-1,0,0],[0,0,1]])
        v-=v.min(axis=0);v[:,:2]+=lower
        lo=v.min(axis=0);hi=v.max(axis=0)
        assert np.all(lo>=0) and np.all(hi<=[220,220,250])
        for prev in bounds:
            if prev['plate']==plate:
                plo=np.array(prev['lo']);phi=np.array(prev['hi'])
                assert np.any(hi[:2]<=plo[:2]) or np.any(lo[:2]>=phi[:2]),(i,prev)
        bounds.append(dict(object=i,name=stem,plate=plate,lo=lo.tolist(),hi=hi.tolist()))
        # Global plate origins follow Creality's 1.2-bed spacing, three columns.
        offset=np.array([(plate%3)*264,-(plate//3)*264,0])
        v+=offset
        for el,coord in zip(verts,v):
            for k,value in zip(('x','y','z'),coord):el.set(k,format(value,'.9g'))
        res.append(obj);ET.SubElement(build,'{'+NS+'}item',{'objectid':str(i),'printable':'1'})
        ob=ET.SubElement(config,'object',{'id':str(i)})
        supported=stem.startswith(('01_','02_','05_','07_'))
        for k,val in [('name',stem),('extruder','1'),('enable_support','1' if supported else '0'),('brim_type','outer_only' if supported else 'no_brim'),('brim_width','5')]:
            ET.SubElement(ob,'metadata',{'key':k,'value':val})
        part=ET.SubElement(ob,'part',{'id':str(i),'subtype':'normal_part'})
        ET.SubElement(part,'metadata',{'key':'name','value':stem})
        inst=ET.SubElement(plates[plate],'model_instance')
        for k,val in [('object_id',str(i)),('instance_id','0'),('identify_id',str(i))]:
            ET.SubElement(inst,'metadata',{'key':k,'value':val})
    for p in plates:config.append(p)
    project=json.loads(native.read('Metadata/project_settings.config'))
    project['curr_bed_type']='High Temp Plate'
    project['enable_support']='1'
    with zipfile.ZipFile(TARGET,'w',zipfile.ZIP_DEFLATED) as out:
        out.writestr('[Content_Types].xml',native.read('[Content_Types].xml'))
        rel=ET.Element('Relationships',{'xmlns':'http://schemas.openxmlformats.org/package/2006/relationships'})
        ET.SubElement(rel,'Relationship',{'Target':'/3D/3dmodel.model','Id':'rel-1','Type':'http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel'})
        out.writestr('_rels/.rels',xml_bytes(rel))
        out.writestr('3D/3dmodel.model',xml_bytes(model))
        out.writestr('Metadata/model_settings.config',xml_bytes(config))
        out.writestr('Metadata/project_settings.config',json.dumps(project,indent=2))
        for name in ['Metadata/process_settings_1.config','Metadata/filament_settings_1.config','Metadata/creality.config']:
            out.writestr(name,native.read(name))
    TARGET.with_suffix('.layout.json').write_text(json.dumps(bounds,indent=2),encoding='utf-8')
    print(TARGET)
if __name__=='__main__':main()
