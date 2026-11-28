"""New cloud versions only. Direct connector mounts + PCB edge retention.
No mounting-hole pitch is invented for AZ0526. MIC bore remains fit-test only.
"""
import adsk.core,adsk.fusion,json,os,struct,math

ROOT=r'C:\project\solo_project\2026\Ping'
OUT=ROOT+r'\hardware\shibasai2026\enclosure'

def run(_context: str):
    app=adsk.core.Application.get()
    ns={}
    with open(ROOT+r'\tools\fusion\shibasai_enclosures.py',encoding='utf-8') as f:exec(f.read(),ns)
    folder=next(f for p in app.data.dataProjects if p.name=='ping-pong' for f in p.rootFolder.dataFolders if f.name=='芝祭2026')
    titles=['中央S3_104303_直付け_v4','キューブ土台_直付け_v5']
    assert not set(titles)&{f.name for f in folder.dataFiles},'Leave saved versions unchanged'
    os.makedirs(OUT,exist_ok=True)
    OP=adsk.fusion.FeatureOperations
    rect=ns['rect_feature'];hole=ns['hole'];comp=ns['component'];param=ns['param']
    def pose(o,xyz,reverse=False):
        m=adsk.core.Matrix3D.create()
        if reverse:
            m.setWithCoordinateSystem(adsk.core.Point3D.create(*[v/10 for v in xyz]),
                adsk.core.Vector3D.create(-1,0,0),adsk.core.Vector3D.create(0,-1,0),adsk.core.Vector3D.create(0,0,1))
        else:m.translation=adsk.core.Vector3D.create(*[v/10 for v in xyz])
        o.transform2=m
    def get(d,name):return next(o for o in d.rootComponent.occurrences if o.component.name.startswith(name))
    def ref(name,x,y,w,h,z,t):
        c=comp('REF_'+name,0,0);rect(c,name,x,y,w,h,z,t,OP.NewBodyFeatureOperation);return c
    report=[]
    for index,title in enumerate(titles):
        doc=app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
        d=adsk.fusion.Design.cast(app.activeProduct)
        d.designType=adsk.fusion.DesignTypes.ParametricDesignType
        ns['APP'],ns['DES'],ns['PRINT']=app,d,[]
        if index==0:
            ns['common']()
            for n,v,c in [('box_w',160,'Unchanged box width'),('box_d',140,'Unchanged box depth'),('box_h',42,'Body height'),
                ('pcb_w',80,'AZ0526 outer width'),('pcb_d',50,'AZ0526 outer depth'),('pcb_lift',8,'Clearance under solder side'),
                ('pcb_edge_gap',.3,'Pocket allowance per edge; print-fit'),('pcb_t',1.6,'Nominal PCB thickness'),
                ('pcb_retention_gap',.2,'Vertical capture allowance; not high-force clamping'),
                ('mic_mount_TRIAL',16.2,'UNVERIFIED MIC bore: test actual connector before body print'),
                ('dc_mount',8.2,'22234 documented mounting bore'),('usb_pass_w_TRIAL',14,'Cable pass only, not a USB panel connector'),
                ('usb_pass_h_TRIAL',10,'Verify actual USB moulding and cable strain relief')]:param(n,v,c)
            body=comp('01_Control_body_104303_DIRECT_TRIAL',0,0)
            rect(body,'outer',0,0,'box_w','box_d',0,'box_h',OP.NewBodyFeatureOperation)
            rect(body,'cavity','wall','wall','box_w-2*wall','box_d-2*wall','floor_t','box_h-floor_t',OP.CutFeatureOperation)
            centres=[(8,8),(152,8),(8,132),(152,132)]
            ns['bosses'](body,centres,'floor_t','box_h-floor_t',10,'lid_post_')
            for i,(x,y) in enumerate(centres):hole(body,'lid_pilot_'+str(i),x,y,2.5,10,32)
            # Edge supports touch only the outside 1.2 mm of the unplated PCB edge.
            for i,(x,y) in enumerate([(30,35),(30,77),(108.8,35),(108.8,77)]):
                rect(body,'pcb_edge_support_'+str(i),x,y,1.2,8,3,8,OP.JoinFeatureOperation)
            for i,x in enumerate([28.2,110.3]):
                rect(body,'pcb_side_guide_'+str(i),x,34.7,1.5,50.6,3,9.6,OP.JoinFeatureOperation)
            for i,(x,y) in enumerate([(34,33.2),(100,33.2),(34,85.3),(100,85.3)]):
                rect(body,'pcb_end_stop_'+str(i),x,y,6,1.5,3,9.6,OP.JoinFeatureOperation)
            # Screw bosses are outside the PCB; screws never pass through copper.
            for i,(x,y) in enumerate([(25,40),(25,80),(115,40),(115,80)]):
                ns['bosses'](body,[(x,y)],3,9.8,8,'retainer_post_'+str(i)+'_')
                hole(body,'retainer_pilot_'+str(i),x,y,2.5,5.3,7.5)
            for tag,x,diam in [('LEFT',30,'mic_mount_TRIAL'),('POWER',80,'dc_mount'),('RIGHT',130,'mic_mount_TRIAL')]:
                hole(body,tag+'_DIRECT_MOUNT',x,21,diam,'box_d-wall','wall','XZ')
            rect(body,'USB_DIRECT_CABLE_PASS_TRIAL',54,14,'usb_pass_w_TRIAL','usb_pass_h_TRIAL',0,'wall',OP.CutFeatureOperation,'YZ')
            for i,(x,y) in enumerate([(12,85),(80,110)]):
                rect(body,'tie_anchor_'+str(i),x,y,10,10,3,4,OP.JoinFeatureOperation)
                rect(body,'tie_slot_'+str(i),x+2.5,4,5,2,y,10,OP.CutFeatureOperation,'XZ')
            ns['PRINT'].append(body)
            lid=comp('02_Control_lid',0,0)
            rect(lid,'lid',0,0,160,140,0,3,OP.NewBodyFeatureOperation)
            for i,(x,y) in enumerate(centres):hole(lid,'lid_clear_'+str(i),x,y,3.2,0,3)
            ns['PRINT'].append(lid);pose(get(d,'02_'),(0,0,42));get(d,'02_').isLightBulbOn=False
            bar=comp('03_PCB_edge_retainer_PRINT_TWO',0,0)
            rect(bar,'retainer',0,0,10.2,51.2,0,2.4,OP.NewBodyFeatureOperation)
            for i,y in enumerate([5.6,45.6]):hole(bar,'screw_clear_'+str(i),4,y,3.2,0,2.4)
            ns['PRINT'].append(bar)
            pose(get(d,'03_'),(21,34.4,12.8))
            other=d.rootComponent.occurrences.addExistingComponent(bar,adsk.core.Matrix3D.create())
            pose(other,(119,85.6,12.8),True)
            ref('PCB_104303_NO_HOLE_ASSUMPTION',30,35,80,50,11,1.6)
            layout={'__file__':ROOT+r'\tools\fusion\board_layout_104303.py'}
            with open(ROOT+r'\tools\fusion\board_layout_104303.py',encoding='utf-8') as f:exec(f.read(),layout)
            for name,(x,y,w,h) in layout['boxes']():
                if name=='S3':z,t=16.1,3.8
                elif name in ['U2','U3']:z,t=18.6,7.2
                elif name=='C1':z,t=12.6,12
                elif name=='F1':z,t=12.6,8
                else:z,t=12.6,2.3
                ref(name+'_ENVELOPE',30+x,35+y,w,h,z,t)
            coupon=comp('04_Fit_coupon_NOT_FINAL',180,0)
            rect(coupon,'plate',0,0,100,50,0,2.4,OP.NewBodyFeatureOperation)
            for i,diam in enumerate([15.5,16,16.2,16.5,17]):hole(coupon,'MIC_'+str(i),10+20*i,32,diam,0,2.4)
            for n,x,diam in [('DC82',15,8.2),('DC84',35,8.4),('pilot',60,2.5),('clear',80,3.2)]:hole(coupon,n,x,10,diam,0,2.4)
            ns['PRINT'].append(coupon)
        else:
            ns['cube']()
            body=get(d,'01_').component
            # Delete only newly generated obsolete panel features, not old files.
            for f in list(body.features.extrudeFeatures):
                if f.name=='MIC_window' or f.name.startswith('MIC_panel_pilot_'):f.deleteMe()
            obsolete=get(d,'03_Cube_MIC')
            ns['PRINT']=[c for c in ns['PRINT'] if c!=obsolete.component]
            obsolete.deleteMe()
            body.name='01_Cube_base_DIRECT_TRIAL_PRINT_TWO'
            param('mic_mount_TRIAL',16.2,'UNVERIFIED: fit actual GB-MIC2PRSET before printing body')
            hole(body,'MIC_DIRECT_MOUNT','base_w/2',16,'mic_mount_TRIAL','base_w-wall','wall','XZ')
            rect(body,'tie_anchor',53,88,10,10,3,4,OP.JoinFeatureOperation)
            rect(body,'tie_slot',55.5,4,5,2,88,10,OP.CutFeatureOperation,'XZ')
            pose(get(d,'02_'),(0,0,32))
            pose(get(d,'REF_open'),(0,0,32));get(d,'REF_open').isLightBulbOn=False
            ref('LED_114742_ENVELOPE',48,48,20,20,35.4,1.6)
        # Apply assembly poses AFTER all geometry creation; feature recompute can
        # otherwise restore the earlier component occurrence transforms.
        if index==0:
            pose(get(d,'02_'),(0,0,42))
            bars=[o for o in d.rootComponent.occurrences if o.component.name.startswith('03_PCB')]
            pose(bars[0],(21,34.4,12.8));pose(bars[1],(119,85.6,12.8),True)
        else:
            pose(get(d,'02_'),(0,0,32));pose(get(d,'REF_open'),(0,0,32))
        if d.snapshots.hasPendingSnapshot:d.snapshots.add()
        d.computeAll()
        solids=ns['verify']()
        assert doc.saveAs(title,folder,'104303 edge retention; direct connector mounts. MIC16.2mm and USB cable aperture require physical fit test.','')
        # Export each native component once in millimetres.
        parts=[]
        for c in ns['PRINT']:
            body=c.bRepBodies.item(0)
            calc=body.meshManager.createMeshCalculator();calc.surfaceTolerance=.003
            mesh=calc.calculate();coords=mesh.nodeCoordinatesAsDouble;indices=mesh.nodeIndices
            path=os.path.join(OUT,c.name+'.stl')
            with open(path,'wb') as f:
                f.write(b'Fusion MCP direct enclosure; millimetres; FIT TEST REQUIRED'.ljust(80,b' '))
                f.write(struct.pack('<I',mesh.triangleCount))
                for j in range(mesh.triangleCount):
                    a,b,c0=[[coords[indices[j*3+v]*3+k]*10 for k in range(3)] for v in range(3)]
                    u=[b[k]-a[k] for k in range(3)];v=[c0[k]-a[k] for k in range(3)]
                    n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
                    length=math.sqrt(sum(q*q for q in n));assert length>0
                    f.write(struct.pack('<12fH',*([q/length for q in n]+a+b+c0),0))
            bb=body.boundingBox
            parts.append({'name':c.name,'size_mm':[round((bb.maxPoint.asArray()[i]-bb.minPoint.asArray()[i])*10,3) for i in range(3)],'triangles':mesh.triangleCount})
        coupon_occ=[o for o in d.rootComponent.occurrences if o.component.name.startswith('04_Fit')]
        for o in coupon_occ:o.isLightBulbOn=False
        cam=app.activeViewport.camera
        cam.eye=adsk.core.Point3D.create(25,28,32)
        cam.target=adsk.core.Point3D.create(8,7,1)
        cam.upVector=adsk.core.Vector3D.create(0,0,1);cam.isFitView=True
        app.activeViewport.camera=cam;app.activeViewport.refresh()
        assert app.activeViewport.saveAsImageFile(os.path.join(OUT,'control.png' if index==0 else 'cube.png'),1400,1000)
        if doc.isModified:doc.save('Assembly display and printable component meshes verified')
        report.append({'document':title,'folder':'ping-pong/芝祭2026','parts':parts,'solids':solids,'MIC_mount':'16.2 mm provisional, not final fit'})
    with open(os.path.join(OUT,'fusion-export-report.json'),'w',encoding='utf-8') as f:json.dump(report,f,indent=2,ensure_ascii=False)
    print(json.dumps(report,ensure_ascii=True))
