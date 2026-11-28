"""Actual-source connector cutouts; preserve old designs. All coordinates mm.
DC double-D shape follows 4UCON 22234 mounting drawing.
MIC drawing gives M16x1 but no explicit recommended panel cutout/thickness.
Reference connectors are dimensional reconstructions, not manufacturer CAD.
"""
import adsk.core,adsk.fusion,math,struct,json,os
ROOT=r'C:\project\solo_project\2026\Ping'
OUT=ROOT+r'\hardware\shibasai2026\enclosure\connector-v10'

def run(_context: str):
    app=adsk.core.Application.get();os.makedirs(OUT,exist_ok=True)
    folder=next(f for p in app.data.dataProjects if p.name=='ping-pong' for f in p.rootFolder.dataFolders if f.name=='芝祭2026')
    jobs=[('中央S3_104303_コネクター適合_v10',r'\hardware\shibasai2026\enclosure\mount-v9\Control_mount_v9.f3d','Control_connectors_v10.f3d',100,[(25,21),(85,21)]),
          ('キューブ土台_OS2020_コネクター適合_v8',r'\hardware\archive\20261022-cube-v7\Cube_OS2020_v7.f3d','Cube_connectors_v8.f3d',116,[(58,16)])]
    saved={f.name for f in folder.dataFiles};assert not saved.intersection(j[0] for j in jobs)
    reports=[]
    for job,(title,source,archive,back,mics) in enumerate(jobs):
        doc=app.importManager.importToNewDocument(app.importManager.createFusionArchiveImportOptions(ROOT+source));assert doc
        d=adsk.fusion.Design.cast(app.activeProduct);root=d.rootComponent
        ns={}
        with open(ROOT+r'\tools\fusion\shibasai_enclosures.py',encoding='utf-8') as f:exec(f.read(),ns)
        ns['APP'],ns['DES'],ns['PRINT']=app,d,[]
        OP=adsk.fusion.FeatureOperations;rect,hole,comp=ns['rect_feature'],ns['hole'],ns['component']
        body=next(o.component for o in root.occurrences if o.component.name.startswith('01_'))
        for f in reversed(list(body.features.extrudeFeatures)):
            if f.name in ['LEFT_DIRECT','RIGHT_DIRECT','POWER_DIRECT','MIC_DIRECT_MOUNT']:f.deleteMe()
        for name,val,note in [('mic_bore_print_TRIAL',16.4,'M16x1 nominal; +0.4 printing allowance; fit actual part'),
            ('dc_hole_d_print_TRIAL',8.4,'22234 specified mounting diameter8.2 +0.2 print allowance'),
            ('dc_flats_print_TRIAL',7.2,'22234 specified across flats7.0 +0.2 print allowance')]:ns['param'](name,val,note)
        def double_d(c,name,x,z,diam,flats,y,length,op):
            sk=ns['sketch'](c,'XZ',y,name);a=flats/2;r=diam/2;b=math.sqrt(r*r-a*a)
            def p(dx,dz):return sk.modelToSketchSpace(ns['point'](x+dx,y,z+dz))
            curves=sk.sketchCurves
            curves.sketchArcs.addByThreePoints(p(a,b),p(0,r),p(-a,b))
            curves.sketchLines.addByTwoPoints(p(-a,b),p(-a,-b))
            curves.sketchArcs.addByThreePoints(p(-a,-b),p(0,-r),p(a,-b))
            curves.sketchLines.addByTwoPoints(p(a,-b),p(a,b))
            return ns['extrude'](c,sk,length,op,name)
        def cylinder(c,name,x,z,diam,y,length):
            sk=ns['sketch'](c,'XZ',y,name);pt=sk.modelToSketchSpace(ns['point'](x,y,z));ns['circle'](sk,pt.x*10,pt.y*10,diam)
            return ns['extrude'](c,sk,length,OP.NewBodyFeatureOperation,name)
        def bore_one(c,target,name,x,z,diam,y,length):
            sk=ns['sketch'](c,'XZ',y,name);pt=sk.modelToSketchSpace(ns['point'](x,y,z));ns['circle'](sk,pt.x*10,pt.y*10,diam)
            inp=c.features.extrudeFeatures.createInput(sk.profiles.item(0),OP.CutFeatureOperation)
            inp.setOneSideExtent(adsk.fusion.DistanceExtentDefinition.create(ns['value'](length)),adsk.fusion.ExtentDirections.PositiveExtentDirection)
            inp.participantBodies=[target];c.features.extrudeFeatures.add(inp);sk.isLightBulbOn=False
        def nut(c,name,x,z,af,bore,y,length):
            sk=ns['sketch'](c,'XZ',y,name);r=af/math.sqrt(3);pts=[]
            for i in range(6):
                angle=math.radians(30+i*60);pts.append(sk.modelToSketchSpace(ns['point'](x+r*math.cos(angle),y,z+r*math.sin(angle))))
            for a,b in zip(pts,pts[1:]+pts[:1]):sk.sketchCurves.sketchLines.addByTwoPoints(a,b)
            ns['extrude'](c,sk,length,OP.NewBodyFeatureOperation,name);hole(c,name+'_bore',x,z,bore,y,length,'XZ')
        for i,(x,z) in enumerate(mics):
            hole(body,'MIC16_MOUNT_'+str(i),x,z,'mic_bore_print_TRIAL',back-2.4,2.4,'XZ')
            ref=comp('REF_MIC16_'+str(i)+'_DIMENSIONAL_NOT_VENDOR_CAD',0,0)
            # Axial assignment behind the seating face is reconstructed; verify nut/washer stack physically.
            cylinder(ref,'rear_M16_envelope',x,z,16,back-8.1,8.1)
            cylinder(ref,'front_flange_D18p3',x,z,18.3,back,2.1)
            front=cylinder(ref,'front_M16_length5p7',x,z,16,back+2.1,5.7)
            bore_one(ref,front.bodies.item(0),'front_socket_reference',x,z,14.6,back+2.1,5.7)
            for dx in [-3,3]:cylinder(ref,'front_pin_reference_'+str(dx),x+dx,z,2,back+2.1,4.5)
            for dx in [-3,3]:cylinder(ref,'solder_pin_reference_'+str(dx),x+dx,z,2,back-12.6,4.5)
            n=comp('REF_MIC_NUT_'+str(i)+'_AF19_THICKNESS_ASSUMED',0,0);nut(n,'MIC_hex_AF19',x,z,19,16,back-4.8,2.4)
        if job==0:
            double_d(body,'DC22234_DOUBLE_D',55,21,8.4,7.2,back-2.4,2.4,OP.CutFeatureOperation)
            dc=comp('REF_DC22234_DIMENSIONAL_NOT_VENDOR_CAD',0,0)
            double_d(dc,'mount_envelope_D8p2_AF7',55,21,8.2,7.0,back-8,8,OP.NewBodyFeatureOperation)
            front=cylinder(dc,'front_flange_D10_L4',55,21,10,back,4)
            bore_one(dc,front.bodies.item(0),'DC_front_socket_D5p6',55,21,5.6,back,4)
            cylinder(dc,'DC_center_pin_D2',55,21,2,back,3.5)
            for dx in [-2.5,2.5]:rect(dc,'terminal_reference_'+str(dx),55+dx-.3,20, .6,2,back-13.8,5.8,OP.NewBodyFeatureOperation,'XZ')
            n=comp('REF_DC_NUT_AF9p5_T2',0,0);nut(n,'DC_hex_AF9p5',55,21,9.5,8.2,back-4.4,2)
            coupon=comp('08_Connector_cutout_fit_TRIAL',130,0)
            rect(coupon,'plate',0,0,110,72,0,2.4,OP.NewBodyFeatureOperation)
            # Actual print orientation can be set vertically like the enclosure rear wall.
            for i,diam in enumerate([16.2,16.4,16.6]):hole(coupon,'MIC_'+str(diam),20+35*i,50,diam,0,2.4)
            for i,(diam,af) in enumerate([(8.2,7.0),(8.4,7.2),(8.6,7.4)]):
                # XY version for the flat test plate, same cross-section.
                sk=ns['sketch'](coupon,'XY',0,'DC_'+str(i));a=af/2;r=diam/2;b=math.sqrt(r*r-a*a);x=20+35*i;z=18
                def p(dx,dz):return ns['point'](x+dx,z+dz)
                cv=sk.sketchCurves;cv.sketchArcs.addByThreePoints(p(a,b),p(0,r),p(-a,b));cv.sketchLines.addByTwoPoints(p(-a,b),p(-a,-b));cv.sketchArcs.addByThreePoints(p(-a,-b),p(0,-r),p(a,-b));cv.sketchLines.addByTwoPoints(p(a,-b),p(a,b))
                ns['extrude'](coupon,sk,2.4,OP.CutFeatureOperation,'DC_double_D_'+str(i))
            next(o for o in root.occurrences if o.component==coupon).isLightBulbOn=False
        for c in [root]+[o.component for o in root.allOccurrences]:
            for sk in c.sketches:sk.isLightBulbOn=False
            for pl in c.constructionPlanes:pl.isLightBulbOn=False
            c.isOriginFolderLightBulbOn=False
        if d.snapshots.hasPendingSnapshot:d.snapshots.add()
        d.computeAll()
        bad=[(t.name,t.errorOrWarningMessage) for t in d.timeline if t.objectType!='adsk::fusion::TimelineGroup' and t.healthState!=adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState]
        assert not bad,bad
        parts=[body]+([coupon] if job==0 else [])
        for c in parts:
            assert c.bRepBodies.count==1 and c.bRepBodies.item(0).isSolid,c.name
            b=c.bRepBodies.item(0);calc=b.meshManager.createMeshCalculator();calc.surfaceTolerance=.003;mesh=calc.calculate();coords=mesh.nodeCoordinatesAsDouble;ids=mesh.nodeIndices
            with open(OUT+'\\'+c.name+'.stl','wb') as f:
                f.write(b'Connector fit v10; mm; PRINT COUPON FIRST'.ljust(80,b' '));f.write(struct.pack('<I',mesh.triangleCount))
                for j in range(mesh.triangleCount):
                    a,b0,c0=[[coords[ids[j*3+v]*3+k]*10 for k in range(3)] for v in range(3)]
                    u=[b0[k]-a[k] for k in range(3)];v=[c0[k]-a[k] for k in range(3)];n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];length=math.sqrt(sum(q*q for q in n));assert length>0
                    f.write(struct.pack('<12fH',*([q/length for q in n]+a+b0+c0),0))
        assert doc.saveAs(title,folder,'Drawing-based double-D DC cutout and M16 MIC ports; nominal reconstructed connectors, actual panel fit still to test','')
        assert d.exportManager.execute(d.exportManager.createFusionArchiveExportOptions(OUT+'\\'+archive))
        reports.append({'document':title,'rear_wall_mm':2.4,'MIC_bore_print_mm':16.4,'MIC_thread_source':'M16x1','DC_hole_print_diameter_flats_mm':[8.4,7.2] if job==0 else None,
            'DC_source_nominal_diameter_flats_mm':[8.2,7.0],'connector_models':'Dimensional reference, NOT manufacturer CAD. MIC nut thickness and axial assignment approximate; DC lug placements approximate',
            'physical_fit':'NOT TESTED','timeline_errors':bad})
    with open(OUT+r'\connector-report.json','w',encoding='utf-8') as f:json.dump(reports,f,ensure_ascii=False,indent=2)
    print(json.dumps(reports,ensure_ascii=True))
