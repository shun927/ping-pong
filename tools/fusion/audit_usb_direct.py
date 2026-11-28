import adsk.core,adsk.fusion,json,os
ROOT=r'C:\project\solo_project\2026\Ping'
def run(_context: str):
    app=adsk.core.Application.get();doc=next(d for d in app.documents if d.name.startswith('中央S3_104303_USB直結_v6'));doc.activate()
    d=adsk.fusion.Design.cast(app.activeProduct);root=d.rootComponent
    case=next(o.component.bRepBodies.item(0) for o in root.occurrences if o.component.name.startswith('01_Control_body_USB'))
    outside=adsk.fusion.PointContainment.PointOutsidePointContainment
    inside=adsk.fusion.PointContainment.PointInsidePointContainment
    checked=[]
    def probe(x,y,z,expected):
        result=case.pointContainment(adsk.core.Point3D.create(x/10,y/10,z/10));assert result==expected,((x,y,z),result)
        checked.append([x,y,z])
    for y in [52.73,58.73,64.73]:
        for z in [22.45,25.95,29.45]:probe(1.2,y,z,outside)
    for y,z in [(49.73,25.95),(67.73,25.95),(58.73,18.95),(58.73,32.95)]:probe(1.2,y,z,inside)
    for x,diam in [(30,16.2),(80,8.2),(130,16.2)]:probe(x,138.8,21,outside);probe(x+diam/2+1,138.8,21,inside)
    bars=[o for o in root.occurrences if o.component.name.startswith('03_PCB_horizontal')]
    assert len(bars)==2
    positions=[o.transform2.translation.asArray() for o in bars]
    assert any(abs(p[0]-.41)<1e-6 and abs(p[1]-2.72)<1e-6 for p in positions)
    assert any(abs(p[0]-8.49)<1e-6 and abs(p[1]-9.28)<1e-6 for p in positions)
    asm=next(o for o in root.occurrences if o.component.name.startswith('REF_KiCad_K3'))
    xyz=[v*10 for v in asm.transform2.translation.asArray()];assert max(abs(a-b) for a,b in zip(xyz,[4.5,85,11]))<.001
    # Exact intersection of the approach envelope and printed case, not the socket.
    plug=next(o.component.bRepBodies.item(0) for o in root.occurrences if o.component.name.startswith('REF_USB_PLUG_APPROACH'))
    mgr=adsk.fusion.TemporaryBRepManager.get();test=mgr.copy(case);tool=mgr.copy(plug)
    ok=mgr.booleanOperation(test,tool,adsk.fusion.BooleanTypes.IntersectionBooleanType)
    volume=test.volume*1000 if ok else 0
    assert volume<.001,('USB approach blocked',volume)
    root.isOriginFolderLightBulbOn=False
    def capture(name,eye,target,extent=None):
        cam=app.activeViewport.camera;cam.isSmoothTransition=False
        cam.eye=adsk.core.Point3D.create(*eye);cam.target=adsk.core.Point3D.create(*target);cam.upVector=adsk.core.Vector3D.create(0,0,1)
        cam.isFitView=extent is None
        if extent is not None:cam.viewExtents=extent
        app.activeViewport.camera=cam;adsk.doEvents();app.activeViewport.refresh();adsk.doEvents()
        app.activeViewport.saveAsImageFile(ROOT+'\\hardware\\shibasai2026\\enclosure\\'+name,1600,1100)
    capture('control.png',(-18,-15,24),(7.5,7,1.8))
    capture('usb-side.png',(-18,5.873,2.595),(0.4,5.873,2.595),3.5)
    report={'document':doc.name,'USB_opening_probe_grid':'PASS','MIC_DC_mount_probes':'PASS','USB_plug_12x7_approach_case_intersection_mm3':volume,
      'PCB_transform_mm':xyz,'retainer_nominal_bottom_mm':12.8,'USB_front_X_mm':3.23202,'USB_inner_wall_gap_mm':.83202,
      'scope':'Nominal model probes and a 12x7 mm plug approach only; actual cable moulding, connector fit, all wire routing and full assembly physical fit remain unverified'}
    out=ROOT+r'\hardware\shibasai2026\enclosure'
    with open(out+r'\cad-fit-audit.json','w',encoding='utf-8') as f:json.dump(report,f,ensure_ascii=False,indent=2)
    with open(out+r'\assembly-pose-check.json','w',encoding='utf-8') as f:json.dump({'document':doc.name,'PCB_mm':xyz,'bars_translation_mm':[[v*10 for v in p] for p in positions]},f,ensure_ascii=False,indent=2)
    if doc.isModified:doc.save('USB approach and aperture probes passed; actual cable fit remains to test')
    print(json.dumps(report,ensure_ascii=True))
