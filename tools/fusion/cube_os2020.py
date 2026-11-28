"""OS2020 star LED seat. New cloud design; original cube remains unchanged."""
import adsk.core,adsk.fusion,json,os,math,struct
ROOT=r'C:\project\solo_project\2026\Ping'
OUT=ROOT+r'\hardware\archive\20261022-cube-v7'
TITLE='キューブ土台_OS2020_LED対応_v7'
def run(_context: str):
    app=adsk.core.Application.get()
    folder=next(f for p in app.data.dataProjects if p.name=='ping-pong' for f in p.rootFolder.dataFolders if f.name=='芝祭2026')
    assert TITLE not in [f.name for f in folder.dataFiles],'Preserve existing design'
    ns={}
    with open(ROOT+r'\tools\fusion\shibasai_enclosures.py',encoding='utf-8') as f:exec(f.read(),ns)
    doc=app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
    d=adsk.fusion.Design.cast(app.activeProduct);d.designType=adsk.fusion.DesignTypes.ParametricDesignType
    ns['APP'],ns['DES'],ns['PRINT']=app,d,[]
    ns['cube']()
    rect,hole,comp,param=ns['rect_feature'],ns['hole'],ns['component'],ns['param']
    OP=adsk.fusion.FeatureOperations
    def find(prefix):return next(o for o in d.rootComponent.occurrences if o.component.name.startswith(prefix))
    def pose(o,xyz):
        m=adsk.core.Matrix3D.create();m.translation=adsk.core.Vector3D.create(*[v/10 for v in xyz]);o.transform2=m
    body=find('01_').component;deck=find('02_').component;acrylic=find('REF_open')
    for f in list(body.features.extrudeFeatures):
        if f.name=='MIC_window' or f.name.startswith('MIC_panel_pilot_'):f.deleteMe()
    panel=find('03_Cube_MIC');ns['PRINT']=[c for c in ns['PRINT'] if c!=panel.component];panel.deleteMe()
    body.name='01_Cube_base_DIRECT_TRIAL_PRINT_TWO'
    param('mic_mount_TRIAL',16.2,'Still provisional: test actual MIC connector')
    hole(body,'MIC_DIRECT_MOUNT',58,16,'mic_mount_TRIAL',113.6,2.4,'XZ')
    rect(body,'tie_anchor',53,88,10,10,3,4,OP.JoinFeatureOperation)
    rect(body,'tie_slot',55.5,4,5,2,88,10,OP.CutFeatureOperation,'XZ')
    # Only the newly generated old square seat and wire holes are replaced.
    for f in reversed(list(deck.features.extrudeFeatures)):
        if f.name.startswith('LED_wire_pass_') or f.name=='ALUMINIUM_pad_recess_32mm':f.deleteMe()
    deck.name='02_LED_deck_OS2020_PRINT_TWO'
    for name,v,note in [('led_board_d',20,'OS2020 nominal envelope diameter'),('led_board_t',1.6,'OS2020 aluminium thickness'),
        ('led_pocket_d_TRIAL',21.2,'Clearance for board +/-0.3 and printer; test coupon'),
        ('led_recess_depth',.6,'Shallow seat, does not clamp copper pads'),('led_wire_d',3,'One insulated LED lead per hole')]:param(name,v,note)
    hole(deck,'OS2020_CIRCULAR_CLEARANCE_SEAT',58,58,'led_pocket_d_TRIAL','lid_t-led_recess_depth','led_recess_depth')
    rect(deck,'LED_WIRE_RELIEF',56,45,4,26,'lid_t-led_recess_depth','led_recess_depth',OP.CutFeatureOperation)
    for label,y in [('PLUS',45),('MINUS',71)]:hole(deck,'WIRE_'+label,58,y,'led_wire_d',0,'lid_t')
    # Mechanical polarity marks outside the copper-board pocket.
    rect(deck,'MARK_PLUS_h',64,44.1,3,.8,2.7,.3,OP.CutFeatureOperation)
    rect(deck,'MARK_PLUS_v',65.1,43,0.8,3,2.7,.3,OP.CutFeatureOperation)
    rect(deck,'MARK_MINUS',64,70.6,3,.8,2.7,.3,OP.CutFeatureOperation)
    # Dimension-based OS2020 reference, not a manufacturer exact perimeter CAD.
    # Circular envelope / six R1.6 notches; un-dimensioned straight edges omitted.
    led=comp('REF_OS2020_STAR_LED_NO_PRINT',0,0)
    sk=ns['sketch'](led,'XY',0,'nominal_D20_aluminium');ns['circle'](sk,0,0,20)
    ns['extrude'](led,sk,1.6,OP.NewBodyFeatureOperation,'OS2020_nominal_board')
    for i in range(6):
        angle=i*math.pi/3;hole(led,'notch_R1p6_'+str(i),10*math.cos(angle),10*math.sin(angle),3.2,0,1.6)
    for i in range(6):
        angle=math.pi/6+i*math.pi/3;x,y=7*math.cos(angle),7*math.sin(angle)
        rect(led,'PAD_'+str(i),x-1.1,y-1.3,2.2,2.6,1.6,.05,OP.NewBodyFeatureOperation)
    rect(led,'LED_3535_PACKAGE_REFERENCE',-1.75,-1.75,3.5,3.5,1.65,.8,OP.NewBodyFeatureOperation)
    sk=ns['sketch'](led,'XY',2.45,'phosphor_reference');ns['circle'](sk,0,0,2.4)
    ns['extrude'](led,sk,.15,OP.NewBodyFeatureOperation,'emitter_reference')
    led_occ=next(o for o in d.rootComponent.occurrences if o.component==led)
    # Local top of 3mm deck at world Z35, board bottom seated at Z34.4.
    pose(led_occ,(58,58,34.4))
    coupon=comp('06_OS2020_fit_coupon_TRIAL',150,0)
    rect(coupon,'plate',0,0,100,36,0,3,OP.NewBodyFeatureOperation)
    for i,(x,diam) in enumerate([(17,20.6),(50,21.0),(83,21.2)]):
        hole(coupon,'SEAT_D_'+str(diam).replace('.','p'),x,18,diam,2.4,.6)
        rect(coupon,'RELIEF_'+str(i),x-2,5,4,26,2.4,.6,OP.CutFeatureOperation)
        for y in [5,31]:hole(coupon,'WIRE_'+str(i)+'_'+str(y),x,y,3,0,3)
    def occ(c):return next(o for o in d.rootComponent.occurrences if o.component==c)
    # Final pose assignment follows geometry creation.
    pose(occ(deck),(0,0,32));pose(acrylic,(0,0,32));acrylic.isLightBulbOn=False
    pose(led_occ,(58,58,34.4));occ(coupon).isLightBulbOn=False
    if d.snapshots.hasPendingSnapshot:d.snapshots.add()
    d.computeAll()
    bad=[(t.name,t.errorOrWarningMessage) for t in d.timeline if t.objectType!='adsk::fusion::TimelineGroup' and t.healthState!=adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState]
    assert not bad,bad
    for c in [body,deck,coupon]:assert c.bRepBodies.count==1 and c.bRepBodies.item(0).isSolid,c.name
    # Probes verify a shallow solid-bottom seat and two actual through-holes.
    top=deck.bRepBodies.item(0);outside=adsk.fusion.PointContainment.PointOutsidePointContainment;inside=adsk.fusion.PointContainment.PointInsidePointContainment
    def probe(x,y,z,state):assert top.pointContainment(adsk.core.Point3D.create(x/10,y/10,z/10))==state,(x,y,z)
    probe(58,58,2.7,outside);probe(58,58,2.2,inside)
    for y in [45,71]:probe(58,y,1.5,outside)
    probe(70,58,2.7,inside)
    assert doc.saveAs(TITLE,folder,'OS2020 D20 x1.6 star LED clearance seat D21.2, wire ports and polarity marks; actual fit/thermal test required.','')
    parts=[]
    for c in [body,deck,coupon]:
        b=c.bRepBodies.item(0);calc=b.meshManager.createMeshCalculator();calc.surfaceTolerance=.003
        mesh=calc.calculate();coords=mesh.nodeCoordinatesAsDouble;ids=mesh.nodeIndices
        path=OUT+'\\'+c.name+'.stl'
        with open(path,'wb') as f:
            f.write(b'Fusion MCP OS2020 cube; mm; FIT/THERMAL TEST REQUIRED'.ljust(80,b' '));f.write(struct.pack('<I',mesh.triangleCount))
            for j in range(mesh.triangleCount):
                a,b0,c0=[[coords[ids[j*3+v]*3+k]*10 for k in range(3)] for v in range(3)]
                u=[b0[k]-a[k] for k in range(3)];v=[c0[k]-a[k] for k in range(3)]
                normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];length=math.sqrt(sum(q*q for q in normal));assert length>0
                f.write(struct.pack('<12fH',*([q/length for q in normal]+a+b0+c0),0))
        box=c.bRepBodies.item(0).boundingBox
        parts.append({'name':c.name,'size_mm':[(box.maxPoint.asArray()[i]-box.minPoint.asArray()[i])*10 for i in range(3)],'triangles':mesh.triangleCount})
    def capture(name,eye,target,extent=None):
        cam=app.activeViewport.camera;cam.isSmoothTransition=False
        cam.eye=adsk.core.Point3D.create(*eye);cam.target=adsk.core.Point3D.create(*target);cam.upVector=adsk.core.Vector3D.create(0,0,1)
        cam.isFitView=extent is None
        if extent is not None:cam.viewExtents=extent
        app.activeViewport.camera=cam;adsk.doEvents();app.activeViewport.refresh();adsk.doEvents();app.activeViewport.saveAsImageFile(OUT+'\\'+name,1400,1000)
    root=d.rootComponent;root.isOriginFolderLightBulbOn=False
    capture('cube.png',(20,-18,22),(5.8,5.8,2))
    capture('led-seat.png',(10,-4,12),(5.8,5.8,3.4),3.2)
    occ(deck).isLightBulbOn=False;led_occ.isLightBulbOn=False
    capture('cube-open.png',(20,-18,22),(5.8,5.8,1.6))
    occ(deck).isLightBulbOn=True;led_occ.isLightBulbOn=True
    capture('cube.png',(20,-18,22),(5.8,5.8,2))
    if doc.isModified:doc.save('Star LED seat, port probes and assembled view verified')
    archive=OUT+r'\Cube_OS2020_v7.f3d';assert d.exportManager.execute(d.exportManager.createFusionArchiveExportOptions(archive))
    report={'document':TITLE,'folder':'ping-pong/芝祭2026','parts':parts,'LED_source':'https://akizukidenshi.com/goodsaffix/OS2020_Spec_a.pdf',
        'LED_nominal_mm':{'diameter':20,'thickness':1.6,'notch_radius':1.6,'drawing_tolerance':.3},
        'pocket_diameter_mm':21.2,'seat_depth_mm':.6,'board_top_world_Z_mm':36.0,'wire_holes_mm':[[58,45,3],[58,71,3]],
        'maximum_20p3_board_radial_clearance_mm':.45,'mount_method':'Shallow locating seat, thin insulating temporary adhesive; not a force/snap fit',
        'probes':'PASS','timeline_errors':bad,'LED_reference':'Dimension based circular envelope and six R1.6 notches; un-dimensioned perimeter and chip height approximate',
        'physical_fit':'NOT TESTED','thermal':'220 ohm / about 10mA prototype only; not validated for 150mA or 0.5W operation'}
    with open(OUT+r'\cube-os2020-report.json','w',encoding='utf-8') as f:json.dump(report,f,ensure_ascii=False,indent=2)
    print(json.dumps(report,ensure_ascii=True))
