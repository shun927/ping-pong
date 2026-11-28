import adsk.core,adsk.fusion,json
OUT=r'C:\project\solo_project\2026\Ping\hardware\shibasai2026\enclosure\compact-v8'

def run(_context: str):
    app=adsk.core.Application.get()
    doc=next(d for d in app.documents if d.name.startswith('中央S3_104303_小型_USB直結_v8'))
    doc.activate()
    d=adsk.fusion.Design.cast(app.activeProduct);root=d.rootComponent
    def occurrence(prefix):return next(o for o in root.occurrences if o.component.name.startswith(prefix))
    case=occurrence('01_').bRepBodies.item(0)
    lid=occurrence('02_').bRepBodies.item(0)
    bars=[o.bRepBodies.item(0) for o in root.occurrences if o.component.name.startswith('03_PCB')]
    outside=adsk.fusion.PointContainment.PointOutsidePointContainment
    inside=adsk.fusion.PointContainment.PointInsidePointContainment
    for y in [36.73,42.73,48.73]:
        for z in [22.45,25.95,29.45]:assert case.pointContainment(adsk.core.Point3D.create(.12,y/10,z/10))==outside
    for y,z in [(33.73,25.95),(51.73,25.95),(42.73,18.95),(42.73,32.95)]:
        assert case.pointContainment(adsk.core.Point3D.create(.12,y/10,z/10))==inside
    for x,r in [(25,8.1),(55,4.1),(85,8.1)]:
        assert case.pointContainment(adsk.core.Point3D.create(x/10,9.88,2.1))==outside
        assert case.pointContainment(adsk.core.Point3D.create((x+r+1)/10,9.88,2.1))==inside
    def overlaps(a,b):
        aa,bb=a.boundingBox,b.boundingBox
        return all(min(aa.maxPoint.asArray()[i],bb.maxPoint.asArray()[i])-max(aa.minPoint.asArray()[i],bb.minPoint.asArray()[i])>1e-7 for i in range(3))
    checked=0;collisions=[]
    def check(a,b,label):
        nonlocal checked
        checked+=1
        if not overlaps(a,b):return
        entities=adsk.core.ObjectCollection.create();entities.add(a);entities.add(b)
        inp=d.createInterferenceInput(entities);inp.areCoincidentFacesIncluded=False
        results=d.analyzeInterference(inp)
        assert results is not None,label
        for result in results:
            volume=result.interferenceBody.volume*1000
            if volume>.01:collisions.append({'pair':label,'volume_mm3':volume})
    physical=[]
    for o in root.allOccurrences:
        if o.fullPathName.startswith('REF_KiCad_K3'):
            physical.extend((b,o.fullPathName+'/'+b.name) for b in o.bRepBodies)
    for o in root.occurrences:
        if any(o.component.name.startswith('REF_'+p) for p in ['R1_','R2_','C1_','F1_']):
            physical.extend((b,o.name+'/'+b.name) for b in o.bRepBodies)
    assert len(physical)>5,len(physical)
    for b,label in physical:
        for p,name in [(case,'case'),(lid,'lid')]+[(bar,'bar'+str(i)) for i,bar in enumerate(bars)]:check(p,b,name+' / '+label)
    for bar in bars:check(case,bar,'case / retainer')
    check(case,lid,'case / lid')
    plug=occurrence('REF_USB_PLUG_APPROACH').bRepBodies.item(0)
    check(case,plug,'USB approach / case')
    report={'document':doc.name,'body_mm':[110,100,37],'total_with_lid_mm':[110,100,40],
        'PCB_bounds_mm':[[4.5,19,11],[84.5,69,12.6]],'USB_center_YZ_mm':[42.73,25.95],
        'port_centres_X_mm':[25,55,85],'port_center_Z_mm':21,'USB_and_port_probes':'PASS',
        'physical_reference_body_count':len(physical),'collision_pairs_checked':checked,'collisions':collisions,
        'rear_connector_reserve':'Nominal D24 x depth20mm around each MIC, D16 x depth20mm around DC; these are clearance assumptions, not verified connector CAD',
        'physical_fit':'NOT TESTED','limitations':'Actual MIC/DC backshell, nut wrench access, cable bends and soldered wires are not dimensionally verified. Reference wires are illustrative, not a complete interference check.'}
    with open(OUT+r'\compact-fit-audit.json','w',encoding='utf-8') as f:json.dump(report,f,ensure_ascii=False,indent=2)
    assert not collisions,collisions
    for c in [root]+[o.component for o in root.allOccurrences]:
        for sk in c.sketches:sk.isLightBulbOn=False
        for axis in c.constructionAxes:axis.isLightBulbOn=False
        for plane in c.constructionPlanes:plane.isLightBulbOn=False
        c.isOriginFolderLightBulbOn=False
    def capture(name,eye,target,extent=None):
        cam=app.activeViewport.camera;cam.isSmoothTransition=False
        cam.eye=adsk.core.Point3D.create(*eye);cam.target=adsk.core.Point3D.create(*target);cam.upVector=adsk.core.Vector3D.create(0,1,0) if name=='control-top.png' else adsk.core.Vector3D.create(0,0,1)
        cam.isFitView=extent is None
        if extent is not None:cam.viewExtents=extent
        app.activeViewport.camera=cam;adsk.doEvents();app.activeViewport.refresh();adsk.doEvents()
        app.activeViewport.saveAsImageFile(OUT+'\\'+name,1500,1100)
    capture('control.png',(-16,-13,20),(5.5,5,1.8))
    capture('usb-side.png',(-16,4.273,2.595),(.4,4.273,2.595),3.3)
    capture('control-top.png',(5.5,5,22),(5.5,5,0),11)
    capture('control.png',(-16,-13,20),(5.5,5,1.8))
    if doc.isModified:doc.save('Compact geometry and component interference checked; actual connectors require fit test')
    assert d.exportManager.execute(d.exportManager.createFusionArchiveExportOptions(OUT+r'\Control_compact_v8.f3d'))
    print(json.dumps(report,ensure_ascii=True))
