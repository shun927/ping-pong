from pathlib import Path
import adsk.core,adsk.fusion,json
ROOT=Path(r'C:\project\solo_project\2026\Ping')
OUT=ROOT/'hardware/shibasai2026/enclosure/connector-v10'

def run(context: str):
    source=(ROOT/'tools/fusion/audit_compact.py').read_text(encoding='utf-8')
    source=source.replace('enclosure\\compact-v8','enclosure\\connector-v10').replace('中央S3_104303_小型_USB直結_v8','中央S3_104303_コネクター適合_v10').replace('Control_compact_v8.f3d','Control_connectors_v10.f3d')
    source=source.replace("    assert len(physical)>5,len(physical)","""    connector_count=0
    for o in root.occurrences:
        if o.component.name.startswith(('REF_MIC16_','REF_MIC_NUT_','REF_DC22234_','REF_DC_NUT_')):
            for b in o.bRepBodies:physical.append((b,o.name+'/'+b.name));connector_count+=1
    # DC double-D flats must remain material while centre/arc interior is empty.
    for x,z,state in [(55,21,outside),(58.4,21,outside),(51.6,21,outside),(55,24.9,outside),(58.8,21,inside),(51.2,21,inside),(55,25.5,inside)]:
        assert case.pointContainment(adsk.core.Point3D.create(x/10,9.88,z/10))==state,(x,z)
    assert connector_count>10
    assert len(physical)>5,len(physical)""")
    source=source.replace("    with open(OUT+r'\\compact-fit-audit.json'", """    report.update({'connector_reference_bodies':connector_count,'DC_double_D_probe_grid':'PASS','DC_design_cutout_mm':[8.4,7.2],
      'MIC_M16_print_cutout_mm':16.4,'wall_thickness_mm':2.4,'actual_connector_fit':'NOT TESTED',
      'connector_model_scope':'Source-dimensional reconstruction; MIC nut thickness and axial stack approximate, DC terminal positions approximate. Not mating CAD.'})
    with open(OUT+r'\\compact-fit-audit.json'""")
    ns={};exec(compile(source,'connector_audit_generated','exec'),ns);ns['run'](context)
    app=adsk.core.Application.get()
    def capture(name,eye,target,fit=True):
        cam=app.activeViewport.camera;cam.isSmoothTransition=False;cam.eye=adsk.core.Point3D.create(*eye);cam.target=adsk.core.Point3D.create(*target);cam.upVector=adsk.core.Vector3D.create(0,0,1);cam.isFitView=fit
        app.activeViewport.camera=cam;adsk.doEvents();app.activeViewport.refresh();adsk.doEvents();app.activeViewport.saveAsImageFile(str(OUT/name),1500,1100)
    doc=app.activeDocument;d=adsk.fusion.Design.cast(app.activeProduct)
    capture('control-rear.png',(18,24,16),(5.5,8,2))
    # Coupon isolation does not alter the final assembled model's visibility.
    states=[(o,o.isLightBulbOn) for o in d.rootComponent.occurrences]
    for o,_ in states:o.isLightBulbOn=o.component.name.startswith('08_Connector')
    capture('connector-coupon.png',(17,-6,12),(18.5,3.6,0))
    for o,visible in states:o.isLightBulbOn=visible
    capture('control.png',(-16,-13,20),(5.5,5,1.8))
    if doc.isModified:doc.save('Drawing-based port fit checked; actual printed fit not yet tested')
    assert d.exportManager.execute(d.exportManager.createFusionArchiveExportOptions(str(OUT/'Control_connectors_v10.f3d')))
    cube=next(x for x in app.documents if x.name.startswith('キューブ土台_OS2020_コネクター適合_v8'));cube.activate()
    d=adsk.fusion.Design.cast(app.activeProduct);root=d.rootComponent
    case=next(o.bRepBodies.item(0) for o in root.occurrences if o.component.name.startswith('01_'))
    deck=next(o.bRepBodies.item(0) for o in root.occurrences if o.component.name.startswith('02_'))
    inside=adsk.fusion.PointContainment.PointInsidePointContainment;outside=adsk.fusion.PointContainment.PointOutsidePointContainment
    assert case.pointContainment(adsk.core.Point3D.create(5.8,11.48,1.6))==outside
    assert case.pointContainment(adsk.core.Point3D.create(6.72,11.48,1.6))==inside
    checked=0;collisions=[]
    for o in root.occurrences:
        if not o.component.name.startswith(('REF_MIC16_','REF_MIC_NUT_')):continue
        for b in o.bRepBodies:
            for target in [case,deck]:
                checked+=1;entities=adsk.core.ObjectCollection.create();entities.add(target);entities.add(b)
                inp=d.createInterferenceInput(entities);inp.areCoincidentFacesIncluded=False;results=d.analyzeInterference(inp);assert results is not None
                for result in results:
                    if result.interferenceBody.volume*1000>.01:collisions.append(result.interferenceBody.volume*1000)
    assert not collisions,collisions
    with open(OUT/'cube-connector-fit-audit.json','w',encoding='utf-8') as f:json.dump({'MIC_hole_probe':'PASS','reference_body_pairs_checked':checked,'intersections_mm3':collisions,'MIC_bore_mm':16.4,'wall_mm':2.4,'physical_fit':'NOT TESTED'},f,indent=2)
    for c in [root]+[o.component for o in root.allOccurrences]:
        for sk in c.sketches:sk.isLightBulbOn=False
        for p in c.constructionPlanes:p.isLightBulbOn=False
        c.isOriginFolderLightBulbOn=False
    capture('cube-rear.png',(-16,24,20),(5.8,5.8,2))
    if cube.isModified:cube.save('MIC mounting bore and connector clearance checked; physical fit required')
    assert d.exportManager.execute(d.exportManager.createFusionArchiveExportOptions(str(OUT/'Cube_connectors_v8.f3d')))
    print('Central and cube connector audits and native exports completed')
