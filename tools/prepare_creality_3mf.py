"""Build unsliced Creality Print projects from the documented current STL set.

Uses the installed application's bundled project as a format reference, and its
Ender-3 V3 profiles as settings sources. Does not launch or contact a printer.
"""
from pathlib import Path
from collections import Counter
import copy
import hashlib
import io
import json
import struct
import uuid
import zipfile
import xml.etree.ElementTree as ET
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ENC = ROOT / 'hardware/shibasai2026/enclosure'
OUT = ROOT / 'output/shibasai2026/print/ender3-v3-pla'
RES = Path('C:/Program Files/Creality/Creality Print 7.1/resources')
PROFILES = RES / 'profiles/Creality'
TEMPLATE = RES / 'calib/tolerance_test/CrealityToleranceTest.3mf'
NS = 'http://schemas.microsoft.com/3dmanufacturing/core/2015/02'
P = 'http://schemas.microsoft.com/3dmanufacturing/production/2015/06'
ET.register_namespace('', NS)
ET.register_namespace('p', P)
FILES = [
    ('01_TRIAL_connector', 'connector-v10/08_Connector_cutout_fit_TRIAL.stl', 1, True, True),
    ('02_TRIAL_USB', 'compact-v8/05_USB_fit_coupon_TRIAL.stl', 1, True, True),
    ('03_TRIAL_LED_seat', '06_OS2020_fit_coupon_TRIAL.stl', 1, False, False),
    ('04_TRIAL_PCB_mount', 'mount-v9/07_PCB_mount_fit_coupon_TRIAL.stl', 1, False, False),
    ('05_Control_body', 'connector-v10/01_Control_body_USB_DIRECT_TRIAL.stl', 1, False, True),
    ('06_Control_lid', 'mount-v9/02_Control_lid.stl', 1, False, False),
    ('07_Cube_base_PRINT_TWICE', 'connector-v10/01_Cube_base_DIRECT_TRIAL_PRINT_TWO.stl', 2, False, True),
    ('08_LED_deck_PRINT_TWICE', 'acrylic-v9/02_LED_deck_UNCUT100_STEPPED_PRINT_TWO.stl', 2, False, False),
]

def resolve(name, kind, seen=()):
    assert name not in seen, name
    path = PROFILES / kind / (name + '.json')
    data = json.loads(path.read_text(encoding='utf-8'))
    result = resolve(data['inherits'], kind, seen + (name,)) if data.get('inherits') else {}
    result.update(data)
    return result

def typed(data, reference):
    """System presets store some vectors as CSV; projects store JSON arrays."""
    result = copy.deepcopy(reference)
    for key, value in data.items():
        if key in ('type', 'instantiation', 'setting_id', 'filament_id'):
            continue
        if isinstance(reference.get(key), list) and not isinstance(value, list):
            value = str(value).split(',') if key in ('printable_area','bed_exclude_area','machine_min_extruding_rate','machine_min_travel_rate','wiping_volumes_extruders') else [value]
        result[key] = value
    result.update({'inherits': '', 'from': 'project'})
    return result

def mesh(path, upright):
    raw = path.read_bytes()
    count = struct.unpack_from('<I', raw, 80)[0]
    assert len(raw) == 84 + 50 * count, path
    triangles = np.array([struct.unpack_from('<12fH', raw, 84 + 50*i)[3:12]
                          for i in range(count)]).reshape(-1, 3, 3)
    vertices, inv = np.unique(triangles.reshape(-1, 3), axis=0, return_inverse=True)
    faces = inv.reshape(-1, 3)
    edges = Counter(tuple(sorted((int(a), int(b)))) for f in faces
                    for a,b in zip(f, np.roll(f, -1)))
    assert all(v == 2 for v in edges.values()), path
    volume = np.einsum('ij,ij->i', triangles[:,0], np.cross(triangles[:,1], triangles[:,2])).sum()/6
    assert volume > 0, path
    original = np.ptp(vertices, axis=0)
    if upright:
        # +90 degrees around X: original XY coupon becomes an upright XZ wall.
        vertices = vertices @ np.array([[1,0,0],[0,0,1],[0,-1,0]])
    vertices -= vertices.min(axis=0)
    size = np.ptp(vertices, axis=0)
    vertices[:,0] += 110 - size[0]/2
    vertices[:,1] += 110 - size[1]/2
    assert np.all(vertices.min(axis=0) >= 0)
    assert np.all(vertices.max(axis=0) <= [220,220,250])
    assert vertices[:,0].min() > 10 and vertices[:,1].min() > 10
    return vertices, faces, original, size, volume, hashlib.sha256(raw).hexdigest()

def xml_bytes(el):
    return ET.tostring(el, encoding='utf-8', xml_declaration=True)

def model_xml(v, f, title):
    root = ET.Element('model', {'unit':'millimeter', 'xmlns':NS,
                              'xmlns:BambuStudio':'http://schemas.bambulab.com/package/2021'})
    ET.SubElement(root, 'metadata', {'name':'Application'}).text = 'Creality_Print V7.1.0'
    ET.SubElement(root, 'metadata', {'name':'BambuStudio:3mfVersion'}).text = '1'
    ET.SubElement(root, 'metadata', {'name':'Title'}).text = title
    resources = ET.SubElement(root, 'resources')
    obj = ET.SubElement(resources, 'object', {'id':'1', 'type':'model', 'name':title})
    mesh_el = ET.SubElement(obj, 'mesh')
    verts = ET.SubElement(mesh_el, 'vertices')
    for x,y,z in v:
        ET.SubElement(verts, 'vertex', dict(zip(('x','y','z'), (format(x,'.9g'),format(y,'.9g'),format(z,'.9g')))))
    tris = ET.SubElement(mesh_el, 'triangles')
    for a,b,c in f:
        ET.SubElement(tris, 'triangle', {'v1':str(a),'v2':str(b),'v3':str(c)})
    ET.SubElement(ET.SubElement(root,'build'),'item', {'objectid':'1', 'printable':'1'})
    return xml_bytes(root)

def model_settings(title):
    root = ET.Element('config')
    obj = ET.SubElement(root,'object',{'id':'1'})
    for k,v in [('name',title),('extruder','1')]:
        ET.SubElement(obj,'metadata',{'key':k,'value':v})
    part = ET.SubElement(obj,'part',{'id':'1','subtype':'normal_part'})
    ET.SubElement(part,'metadata',{'key':'name','value':title})
    plate = ET.SubElement(root,'plate')
    for k,v in [('plater_id','1'),('plater_name',title),('locked','false'),('gcode_file',''),('thumbnail_file','Metadata/plate_1.png')]:
        ET.SubElement(plate,'metadata',{'key':k,'value':v})
    instance = ET.SubElement(plate,'model_instance')
    for k,v in [('object_id','1'),('instance_id','0'),('identify_id','1')]:
        ET.SubElement(instance,'metadata',{'key':k,'value':v})
    return xml_bytes(root)

def draw(v, f, title):
    im=Image.new('RGB',(480,400),'#f4f6f8')
    pen=ImageDraw.Draw(im)
    centered=v-(v.min(axis=0)+v.max(axis=0))/2
    right=np.array([.866,.5,0])
    up=np.array([-.25,.433,.866])
    toward=np.cross(right,up)
    xy=np.column_stack((centered@right,-centered@up))
    scale=min(420/max(np.ptp(xy[:,0]),1),300/max(np.ptp(xy[:,1]),1))
    xy=xy*scale+[240,210]
    tris=centered[f]
    depth=(tris.mean(axis=1)@toward)
    normals=np.cross(tris[:,1]-tris[:,0],tris[:,2]-tris[:,0])
    norms=np.linalg.norm(normals,axis=1)
    normals/=np.maximum(norms[:,None],1e-15)
    light=np.array([-.3,-.5,.8]);light/=np.linalg.norm(light)
    for j in np.argsort(depth):
        shade=.45+.55*max(0,float(normals[j]@light))
        color=tuple(int(x*shade) for x in (155,196,221))
        pen.polygon([tuple(p) for p in xy[f[j]]],fill=color)
    pen.text((15,12),title,fill='#152b3b')
    return im

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    template = zipfile.ZipFile(TEMPLATE)
    load = lambda name: json.loads(template.read('Metadata/'+name+'.config'))
    machine = typed(resolve('Creality Ender-3 V3 0.4 nozzle','machine'), load('machine_settings_1'))
    filament = typed(resolve('Generic PLA @Creality Ender-3 V3 0.4 nozzle','filament'),load('filament_settings_1'))
    process_base = typed(resolve('0.20mm Standard @Creality Ender-3 V3 0.4 nozzle','process'),load('process_settings_1'))
    machine_name = 'Creality Ender-3 V3 0.4 nozzle'
    filament_name = 'Ping Generic PLA @Ender-3 V3'
    machine.update(name=machine_name,printer_settings_id=machine_name, print_host='', print_host_webui='', printhost_apikey='', printhost_user='', printhost_password='', default_filament_profile=[filament_name])
    # Preserve bundled Generic PLA temperatures, flow and cooling. Limit ordinary
    # PLA throughput and slow the stock high-speed process for these fit parts.
    filament.update(name=filament_name,filament_settings_id=[filament_name],filament_max_volumetric_speed=['8'],filament_colour=['#FFFFFF'], filament_ids=['00001'])
    common = dict(wall_loops='4', sparse_infill_density='25%',sparse_infill_pattern='gyroid',
                  bottom_shell_layers='5',top_shell_layers='5',bottom_shell_thickness='1',
                  initial_layer_speed='25',initial_layer_infill_speed='40',outer_wall_speed='60',inner_wall_speed='100',
                  sparse_infill_speed='100',internal_solid_infill_speed='80',top_surface_speed='50',
                  internal_bridge_speed='25',default_acceleration='3000',outer_wall_acceleration='1500',
                  inner_wall_acceleration='3000',initial_layer_acceleration='500',top_surface_acceleration='1500',
                  travel_acceleration='5000',travel_speed='250',brim_object_gap='0.1',brim_width='5',
                  support_top_z_distance='0.2',support_bottom_z_distance='0.2',support_interface_top_layers='3',
                  support_interface_spacing='0.25',support_speed='60',support_interface_speed='40',
                  enable_prime_tower='0',print_sequence='by layer')
    reports=[]
    overview=Image.new('RGB',(480*4,400*2),'white')
    for i,(stem,source,qty,upright,support) in enumerate(FILES):
        v,f,original,size,volume,sha = mesh(ENC/source,upright)
        process=copy.deepcopy(process_base)
        process.update(common)
        pname='Ping 0.20mm PLA '+('supported' if support else 'flat')+' @Ender-3 V3'
        process.update(name=pname, print_settings_id=pname,enable_support='1' if support else '0',
                       support_type='normal(auto)',support_on_build_plate_only='0',
                       brim_type='outer_only' if upright or support else 'auto_brim')
        project=load('project_settings')
        project.update(machine)
        project.update(process)
        project.update(filament)
        for k in ['type','name','from','inherits','compatible_printers','compatible_printers_condition']:
            project.pop(k,None)
        project.update(printer_settings_id=machine_name,print_settings_id=pname,
                       filament_settings_id=[filament_name],filament_colour=['#FFFFFF'],filament_ids=['00001'],
                       curr_bed_type='Textured PEI Plate',filament_is_support=['0'],
                       print_compatible_printers=[machine_name],flush_volumes_matrix=['0'],
                       flush_volumes_vector=['140','140'])
        # Remove identifiers for the calibration project's second material.
        for k in ['filament_map','filament_colour','filament_colors','filament_ids']:
            if k in project and isinstance(project[k],list):project[k]=project[k][:1]
        preview=draw(v,f,stem)
        png=io.BytesIO();preview.save(png,format='PNG')
        filename=OUT/(stem+'.3mf')
        with zipfile.ZipFile(filename,'w',zipfile.ZIP_DEFLATED) as z:
            z.writestr('[Content_Types].xml',template.read('[Content_Types].xml'))
            rel=ET.Element('Relationships',{'xmlns':'http://schemas.openxmlformats.org/package/2006/relationships'})
            ET.SubElement(rel,'Relationship',{'Target':'/3D/3dmodel.model','Id':'rel-1','Type':'http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel'})
            ET.SubElement(rel,'Relationship',{'Target':'/Metadata/plate_1.png','Id':'rel-2','Type':'http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail'})
            z.writestr('_rels/.rels',xml_bytes(rel))
            z.writestr('3D/3dmodel.model',model_xml(v,f,stem))
            z.writestr('Metadata/model_settings.config',model_settings(stem))
            z.writestr('Metadata/plate_1.png',png.getvalue())
            for name,data in [('project_settings',project),('process_settings_1',process),('machine_settings_1',machine),('filament_settings_1',filament)]:
                z.writestr('Metadata/'+name+'.config',json.dumps(data,indent=2))
            z.writestr('Metadata/creality.config',b'<?xml version="1.0"?><config><metadata key="Company" value="Creality"/><metadata key="Application" value="Creality_Print"/><metadata key="AppVersion" value="7.1.0"/><metadata key="FileVersion" value="1.0"/></config>')
        # Reopen the deliverable, parse all XML/JSON, and check mesh survives.
        with zipfile.ZipFile(filename) as z:
            assert z.testzip() is None
            for n in z.namelist():
                if n.endswith(('.xml','.rels','.model')) or n.endswith('model_settings.config') or n.endswith('creality.config'):ET.fromstring(z.read(n))
                elif n.endswith('.config'):json.loads(z.read(n))
            root=ET.fromstring(z.read('3D/3dmodel.model'))
            nv=np.array([[float(e.attrib[k]) for k in ('x','y','z')] for e in root.findall('.//{'+NS+'}vertex')])
            assert np.allclose(nv,v,atol=1e-6)
            assert len(root.findall('.//{'+NS+'}triangle'))==len(f)
            cfg=json.loads(z.read('Metadata/project_settings.config'))
            assert cfg['printer_model']=='Creality Ender-3 V3'
            assert cfg['filament_type']==['PLA'] and cfg['nozzle_diameter']==['0.4']
            assert len(cfg['filament_settings_id'])==1
        reports.append(dict(file=filename.name,source=str((ENC/source).relative_to(ROOT)),source_sha256=sha,
                            print_count=qty,source_size_mm=original.round(4).tolist(),print_size_mm=size.round(4).tolist(),
                            upright=upright,support=support,triangles=len(f),closed_edges=True,volume_mm3=round(volume,2),
                            bounds_mm=[v.min(axis=0).tolist(),v.max(axis=0).tolist()],archive_xml_json_valid=True,
                            slicer_open_verified=False,sliced=False))
        overview.paste(preview,((i%4)*480,(i//4)*400))
    overview.save(OUT/'preview.png')
    (OUT/'validation.json').write_text(json.dumps(reports,indent=2),encoding='utf-8')
    (OUT/'README.md').write_text('''# Ender-3 V3・PLA 印刷プロジェクト

現行筐体READMEを元に8種類を作成。各3MFは1部品を220×220mmベッド中央に原寸配置。
Creality Print 7.1同梱のEnder-3 V3 / Generic PLAプロファイルと3MF構造を使用。
ノズルは0.4mmを仮定。SE・KE・Plus用ではない。

## 順番と数量

1. 01〜04：試験片を各1個。01コネクターと02USBは穴軸を水平にする縦置き。
2. 現物のコネクター・USBプラグ・LED・基板ねじの適合を確認。
3. 05中央本体と06ふたを各1個。
4. 07キューブ底箱と08LED上板を各2個。同じプロジェクトを2回使用。

旧版本体、旧上板、別体PCB押さえ、アクリル、電子部品は含めていない。

## 設定

- 0.20mm積層、外周4本、上下5層、25% gyroid。
- Generic PLA同梱値：ノズル220℃、PEIベッド65℃、流量比0.98。
- 最大体積流量8mm³/s、外壁60mm/s、内壁100mm/s、初層25mm/s。
- 本体と縦置き試験片は通常自動サポートON・外周ブリム5mm。
- 上板・ふた・LED/PCB試験片はサポートOFF。
- 穴補正0、象足補正0.15mm。寸法試験後に必要なら調整。

## 検証状況と残る作業

STLの閉鎖辺・正体積、ベッド内配置、底面Z=0、生成3MFのZIP/XML/JSONと
保存後メッシュ一致を検査済み。preview.pngはモデルの配置確認図。
**Creality Print上での読込、スライス、サポートと各層プレビュー確認は未実施。**
アプリ操作が許可されなかったため、3MF互換性と印刷時間は未確認。
G-codeは含めていない。3MFを「プロジェクト」として開き、設定反映を確認してスライスする。
実ノズル径、PLA銘柄の推奨温度、使用ベッドに合わせて確認する。
本体の横穴上部とUSB開口、縦置き試験片の穴内のサポートと接地を確認する。
設計の現物嵌合が未確認のため、先に試験片を印刷してから本体へ進む。

元データ：hardware/shibasai2026/enclosure/README.md。
検査詳細と元ファイルのSHA256：validation.json。
''',encoding='utf-8')
    print(json.dumps(reports,indent=2))

if __name__=='__main__':main()
