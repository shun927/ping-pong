"""New native v9: two board mounting screws, not edge-retainer bars.
Mount coordinates are inferred from the undimensioned AZ0526 pattern: fit trial.
"""
import adsk.core,adsk.fusion,json,os,math,struct
ROOT=r'C:\project\solo_project\2026\Ping'
OUT=ROOT+r'\hardware\shibasai2026\enclosure\mount-v9'
TITLE='中央S3_104303_基板ねじ固定_v9'

def run(_context: str):
    app=adsk.core.Application.get()
    folder=next(f for p in app.data.dataProjects if p.name=='ping-pong' for f in p.rootFolder.dataFolders if f.name=='芝祭2026')
    assert TITLE not in [f.name for f in folder.dataFiles],'Preserve saved versions'
    os.makedirs(OUT,exist_ok=True)
    doc=app.importManager.importToNewDocument(app.importManager.createFusionArchiveImportOptions(ROOT+r'\hardware\shibasai2026\enclosure\compact-v8\Control_compact_v8.f3d'))
    assert doc
    d=adsk.fusion.Design.cast(app.activeProduct);root=d.rootComponent
    ns={}
    with open(ROOT+r'\tools\fusion\shibasai_enclosures.py',encoding='utf-8') as f:exec(f.read(),ns)
    ns['APP'],ns['DES'],ns['PRINT']=app,d,[]
    rect,hole,comp,param=ns['rect_feature'],ns['hole'],ns['component'],ns['param']
    OP=adsk.fusion.FeatureOperations
    def occ(prefix):return next(o for o in root.occurrences if o.component.name.startswith(prefix))
    body=occ('01_').component;lid=occ('02_').component
    # Remove only bar fasteners and detachable bars; four underside edge rests stay.
    for o in list(root.occurrences):
        if o.component.name.startswith('03_PCB_horizontal') or o.component.name.startswith('REF_W8_'):o.deleteMe()
    for f in reversed(list(body.features.extrudeFeatures)):
        if f.name.startswith(('retainer_pilot_','retainer_post_')):f.deleteMe()
    param('mount_left_x_TRIAL',7.7,'Board x3.2 + case x4.5. Inferred, not a manufacturer mechanical dimension')
    param('mount_pitch_TRIAL',73.66,'29 grid pitches; MUST measure real board before final case printing')
    param('mount_y_TRIAL',44,'Board midline at 69-25. MUST verify physical board')
    param('mount_boss_d',6,'Printed insulating support under board hole')
    param('mount_pilot_TRIAL',2.5,'P-type 3mm screw pilot; fit test actual filament')
    points=[(7.7,44),(81.36,44)]
    for i,(x,y) in enumerate(points):
        ns['bosses'](body,[(x,y)],3,8,'mount_boss_d','PCB_MOUNT_'+str(i)+'_')
        hole(body,'PCB_MOUNT_PILOT_'+str(i),x,y,'mount_pilot_TRIAL',4,7)
    # Nominal fastener envelopes; no thread or manufacturer-supplied CAD.
    for i,(x,y) in enumerate(points):
        washer=comp('REF_NYLON_WASHER_'+str(i)+'_NO_PRINT',0,0)
        sk=ns['sketch'](washer,'XY',12.6,'washer');ns['circle'](sk,x,y,7)
        ns['extrude'](washer,sk,.5,OP.NewBodyFeatureOperation,'EA949ZB_3_nominal')
        hole(washer,'washer_bore',x,y,3.2,12.6,.5)
        head=comp('REF_PCB_SCREW_HEAD_'+str(i)+'_NO_PRINT',0,0)
        sk=ns['sketch'](head,'XY',13.1,'head');ns['circle'](sk,x,y,5.5)
        ns['extrude'](head,sk,2,OP.NewBodyFeatureOperation,'S404_0308_head_envelope')
        shaft=comp('REF_PCB_SCREW_SHAFT_'+str(i)+'_NO_PRINT',0,0)
        sk=ns['sketch'](shaft,'XY',5.1,'shaft');ns['circle'](sk,x,y,3)
        ns['extrude'](shaft,sk,8,OP.NewBodyFeatureOperation,'thread_envelope_intentional_boss_overlap')
    # W8 must avoid the left support; connectivity and pin holes unchanged.
    wire=comp('REF_W8_mount_clearance_NO_PRINT',0,0);bf=wire.features.baseFeatures.add();bf.startEdit()
    route=[(5.74,38.97),(9,38.97),(9,25),(64.16,25),(64.16,21.19)]
    route=[(4.5+x,69-y,9.4) for x,y in route]
    mgr=adsk.fusion.TemporaryBRepManager.get()
    for a,b in zip(route,route[1:]):
        solid=mgr.createCylinderOrCone(adsk.core.Point3D.create(*[v/10 for v in a]),.035,adsk.core.Point3D.create(*[v/10 for v in b]),.035)
        wire.bRepBodies.add(solid,bf)
    bf.finishEdit()
    coupon=comp('07_PCB_mount_fit_coupon_TRIAL',130,0)
    rect(coupon,'strip',0,0,84,12,0,3,OP.NewBodyFeatureOperation)
    for i,x in enumerate([5,78.66]):
        ns['bosses'](coupon,[(x,6)],3,8,6,'boss_'+str(i))
        hole(coupon,'pilot_'+str(i),x,6,2.5,4,7)
    occ('07_').isLightBulbOn=False
    if d.snapshots.hasPendingSnapshot:d.snapshots.add()
    d.computeAll()
    bad=[(t.name,t.errorOrWarningMessage) for t in d.timeline if t.objectType!='adsk::fusion::TimelineGroup' and t.healthState!=adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState]
    assert not bad,bad
    for c in [body,lid,coupon]:
        assert c.bRepBodies.count==1 and c.bRepBodies.item(0).isSolid,c.name
        b=c.bRepBodies.item(0);calc=b.meshManager.createMeshCalculator();calc.surfaceTolerance=.003;mesh=calc.calculate();coords=mesh.nodeCoordinatesAsDouble;ids=mesh.nodeIndices
        with open(OUT+'\\'+c.name+'.stl','wb') as f:
            f.write(b'PCB screw mount v9; mm; MEASURE BOARD FIRST'.ljust(80,b' '));f.write(struct.pack('<I',mesh.triangleCount))
            for j in range(mesh.triangleCount):
                a,b0,c0=[[coords[ids[j*3+v]*3+k]*10 for k in range(3)] for v in range(3)]
                u=[b0[k]-a[k] for k in range(3)];v=[c0[k]-a[k] for k in range(3)]
                n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];length=math.sqrt(sum(q*q for q in n));assert length>0
                f.write(struct.pack('<12fH',*([q/length for q in n]+a+b0+c0),0))
    for c in [root]+[o.component for o in root.allOccurrences]:
        for sk in c.sketches:sk.isLightBulbOn=False
        c.isOriginFolderLightBulbOn=False
    assert doc.saveAs(TITLE,folder,'Two PCB mounting bosses and M3x8 P-type screws with nylon washers. Hole pitch inferred: physical measurement and coupon required. W8 rerouted.','')
    assert d.exportManager.execute(d.exportManager.createFusionArchiveExportOptions(OUT+r'\Control_mount_v9.f3d'))
    print(json.dumps({'document':TITLE,'mount_points_mm':points,'mount_pitch_TRIAL_mm':73.66,'physical_mount_dimensions_verified':False,'board_screws':2,'W8_rerouted':True,'timeline_errors':bad},ensure_ascii=True))
