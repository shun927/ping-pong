"""New Fusion design: actual KiCad STEP assembly, USB direct access, wired ports.
Old cloud files are never edited. Millimetres except explicit Fusion cm matrices.
"""
import adsk.core,adsk.fusion,json,os,math,struct
ROOT=r'C:\project\solo_project\2026\Ping'
OUT=ROOT+r'\hardware\shibasai2026\enclosure'
TITLE='中央S3_104303_USB直結_v6'
def run(_context: str):
    app=adsk.core.Application.get()
    folder=next(f for p in app.data.dataProjects if p.name=='ping-pong' for f in p.rootFolder.dataFolders if f.name=='芝祭2026')
    assert TITLE not in [f.name for f in folder.dataFiles],'Preserve already saved design'
    ns={}
    with open(ROOT+r'\tools\fusion\shibasai_enclosures.py',encoding='utf-8') as f:exec(f.read(),ns)
    doc=app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
    d=adsk.fusion.Design.cast(app.activeProduct);d.designType=adsk.fusion.DesignTypes.ParametricDesignType
    ns['APP'],ns['DES'],ns['PRINT']=app,d,[]
    rect,hole,comp,param=ns['rect_feature'],ns['hole'],ns['component'],ns['param']
    OP=adsk.fusion.FeatureOperations
    def pose(o,xyz,reverse=False):
        m=adsk.core.Matrix3D.create()
        if reverse:m.setWithCoordinateSystem(adsk.core.Point3D.create(*[v/10 for v in xyz]),adsk.core.Vector3D.create(-1,0,0),adsk.core.Vector3D.create(0,-1,0),adsk.core.Vector3D.create(0,0,1))
        else:m.translation=adsk.core.Vector3D.create(*[v/10 for v in xyz])
        o.transform2=m
    def occ(c):return next(o for o in d.rootComponent.occurrences if o.component==c)
    ns['common']()
    for n,v,c in [('box_w',160,'Case width'),('box_d',140,'Case depth'),('box_h',42,'Case body height'),
          ('pcb_x',4.5,'PCB left edge near USB wall'),('pcb_y',35,'PCB lower world Y edge'),
          ('pcb_w',80,'AZ0526 nominal'),('pcb_d',50,'AZ0526 nominal'),('pcb_bottom',11,'8mm under board above 3mm floor'),
          ('pcb_t',1.6,'Nominal physical board thickness'),('pcb_edge_gap',.3,'Printed lateral allowance'),
          ('pcb_retention_gap',.2,'Nominal vertical retaining allowance'),('mic_mount_TRIAL',16.2,'Unverified; fit actual MIC'),
          ('dc_mount',8.2,'22234 nominal mount'),('usb_center_y',58.73,'K3 KiCad STEP USB datum'),
          ('usb_center_z',25.95,'STEP USB shell centre'),('usb_open_w_TRIAL',16,'Verify actual cable overmould'),
          ('usb_open_h_TRIAL',12,'Verify insertion, no USB extension')]:param(n,v,c)
    body=comp('01_Control_body_USB_DIRECT_TRIAL',0,0)
    rect(body,'outer',0,0,'box_w','box_d',0,'box_h',OP.NewBodyFeatureOperation)
    rect(body,'cavity','wall','wall','box_w-2*wall','box_d-2*wall','floor_t','box_h-floor_t',OP.CutFeatureOperation)
    centres=[(8,8),(152,8),(8,132),(152,132)]
    ns['bosses'](body,centres,3,39,10,'lid_post_')
    for i,(x,y) in enumerate(centres):hole(body,'lid_pilot_'+str(i),x,y,2.5,10,32)
    # Two horizontal retainers keep the USB-facing edge clear.
    for i,(x,y) in enumerate([(4.5,35),(76.5,35),(4.5,83.8),(76.5,83.8)]):
        rect(body,'edge_support_'+str(i),x,y,8,1.2,3,8,OP.JoinFeatureOperation)
    for i,x in enumerate([2.7,84.8]):rect(body,'side_guide_'+str(i),x,34.7,1.5,50.6,3,9.6,OP.JoinFeatureOperation)
    for i,(x,y) in enumerate([(18,33.2),(60,33.2),(18,85.3),(60,85.3)]):rect(body,'end_stop_'+str(i),x,y,6,1.5,3,9.6,OP.JoinFeatureOperation)
    retain_posts=[(12.1,30.8),(76.9,30.8),(12.1,89.2),(76.9,89.2)]
    for i,(x,y) in enumerate(retain_posts):
        ns['bosses'](body,[(x,y)],3,9.8,7,'retainer_post_'+str(i)+'_')
        hole(body,'retainer_pilot_'+str(i),x,y,2.5,5.3,7.5)
    for name,x,diam in [('LEFT',30,'mic_mount_TRIAL'),('POWER',80,'dc_mount'),('RIGHT',130,'mic_mount_TRIAL')]:hole(body,name+'_DIRECT',x,21,diam,137.6,2.4,'XZ')
    rect(body,'USB_DIRECT_ACCESS_TRIAL','usb_center_y-usb_open_w_TRIAL/2','usb_center_z-usb_open_h_TRIAL/2','usb_open_w_TRIAL','usb_open_h_TRIAL',0,2.4,OP.CutFeatureOperation,'YZ')
    for i,(x,y) in enumerate([(24,105),(110,108)]):
        rect(body,'tie_anchor_'+str(i),x,y,10,10,3,4,OP.JoinFeatureOperation)
        rect(body,'tie_slot_'+str(i),x+2.5,4,5,2,y,10,OP.CutFeatureOperation,'XZ')
    lid=comp('02_Control_lid',0,0);rect(lid,'lid',0,0,160,140,0,3,OP.NewBodyFeatureOperation)
    for i,(x,y) in enumerate(centres):hole(lid,'lid_clear_'+str(i),x,y,3.2,0,3)
    bar=comp('03_PCB_horizontal_retainer_PRINT_TWO',0,0)
    rect(bar,'bar',0,0,80.8,9.2,0,2.4,OP.NewBodyFeatureOperation)
    for i,x in enumerate([8,72.8]):hole(bar,'screw_clear_'+str(i),x,3.6,3.2,0,2.4)
    bar2=d.rootComponent.occurrences.addExistingComponent(bar,adsk.core.Matrix3D.create())
    coupon=comp('05_USB_fit_coupon_TRIAL',180,0)
    rect(coupon,'plate',0,0,50,36,0,2.4,OP.NewBodyFeatureOperation)
    rect(coupon,'USB_16x12',17,12,16,12,0,2.4,OP.CutFeatureOperation)
    # Import the actual KiCad module/socket assembly, keeping hierarchy editable.
    assembly=d.rootComponent.occurrences.addNewComponent(adsk.core.Matrix3D.create())
    assembly.component.name='REF_KiCad_K3_actual_modules_NO_PRINT'
    step=ROOT+r'\hardware\shibasai2026\kicad\verification\board-for-fusion.step'
    assert app.importManager.importToTarget(app.importManager.createSTEPImportOptions(step),assembly.component)
    # KiCad STEP world Y is -board row Y. Place its board edges at Y35..85.
    pose(assembly,(4.5,85,11))
    layout={'__file__':ROOT+r'\tools\fusion\board_layout_104303.py'}
    with open(layout['__file__'],encoding='utf-8') as f:exec(f.read(),layout)
    def bp(code,z=12.6):
        x,y=layout['xy'](code);return (4.5+x,85-y,z)
    manager=adsk.fusion.TemporaryBRepManager.get()
    def cylinders(name,segments):
        c=comp('REF_'+name+'_NO_PRINT',0,0);bf=c.features.baseFeatures.add();bf.startEdit()
        for i,(a,b,r) in enumerate(segments):
            solid=manager.createCylinderOrCone(adsk.core.Point3D.create(*[v/10 for v in a]),r/10,adsk.core.Point3D.create(*[v/10 for v in b]),r/10)
            added=c.bRepBodies.add(solid,bf);added.name=name+'_'+str(i)
        bf.finishEdit();return c
    # STEP cannot contain WRL. Rebuild only the same selected passive dimensions.
    for name,row in [('R1_CF25J220RB','J'),('R2_CF25J220RB','E')]:
        a,b=bp(row+'15'),bp(row+'19');cx=(a[0]+b[0])/2;y=a[1];z=14.3
        parts=[((cx-3.15,y,z),(cx+3.15,y,z),1.15)]
        for endpoint,sign in [(a,-1),(b,1)]:parts.extend([((cx+sign*3.15,y,z),(endpoint[0],y,z),.255),((endpoint[0],y,z),(endpoint[0],y,8.2),.255)])
        cylinders(name,parts)
    a,b=bp('PT14'),bp('NT14');cx=a[0];cy=(a[1]+b[1])/2
    cylinders('C1_16PX47MEFC5X11',[((cx,cy,13.2),(cx,cy,24.2),2.5),((cx,cy-.9,13.2),(a[0],a[1],8.2),.25),((cx,cy+.9,13.2),(b[0],b[1],8.2),.25)])
    a,b=bp('J12'),bp('PT12');cx=a[0];cy=(a[1]+b[1])/2
    cylinders('F1_MF_R050',[((cx-1.55,cy,20.6),(cx+1.55,cy,20.6),3.95),((cx,cy-2.55,17.6),(a[0],a[1],8.2),.255),((cx,cy+2.55,17.6),(b[0],b[1],8.2),.255)])
    # Nine underside insulated jumpers; straight segment paths are approximate.
    for index,(ident,a,b,route) in enumerate(layout['WIRES']):
        points=[layout['xy'](a),*route,layout['xy'](b)]
        points=[(4.5+x,85-y,3.8+.8*index) for x,y in points]
        cylinders(ident+'_insulated_jumper',[(p,q,.35) for p,q in zip(points,points[1:])])
    internal=[]
    for ident,pad,portx,dx in [('LED_L_PLUS','F19',30,-.8),('LED_L_RETURN','F26',30,.8),('LED_R_PLUS','B19',130,-.8),('LED_R_RETURN','B26',130,.8),('DC_PLUS','I12',80,-.8),('DC_GND','NT2',80,.8)]:
        start=bp(pad,9)
        # Exit via free mid-section of the Y85 edge, not through a side guide.
        if ident=='DC_GND':route_x=37.2
        elif ident.startswith('LED_R'):route_x=start[0]+1.4
        else:route_x=start[0]
        height=19 if ident.startswith('DC') else 15.5 if ident.startswith('LED_R') else 10
        points=[start,(route_x,start[1],9),(route_x,96,9),(route_x,100,height),(portx+dx,120,height),(portx+dx,131,21)]
        points=[p for i,p in enumerate(points) if not i or p!=points[i-1]]
        c=cylinders(ident+'_internal_wire',[(p,q,.5) for p,q in zip(points,points[1:])]);internal.append(c)
    # A removable reference showing the intended external plug approach.
    plug=comp('REF_USB_PLUG_APPROACH_12x7_NOT_ACTUAL',0,0)
    rect(plug,'plug_clearance',-15,52.73,18.23,12,22.45,7,OP.NewBodyFeatureOperation)
    occ(plug).isLightBulbOn=False
    # Final poses after all features to avoid timeline recompute resetting them.
    pose(assembly,(4.5,85,11));pose(occ(lid),(0,0,42));occ(lid).isLightBulbOn=False
    pose(occ(bar),(4.1,27.2,12.8));pose(bar2,(84.9,92.8,12.8),True)
    occ(coupon).isLightBulbOn=False
    if d.snapshots.hasPendingSnapshot:d.snapshots.add()
    d.computeAll()
    bad=[(t.name,t.errorOrWarningMessage) for t in d.timeline if t.objectType!='adsk::fusion::TimelineGroup' and t.healthState!=adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState]
    assert not bad,bad
    assert doc.saveAs(TITLE,folder,'KiCad K3 actual modules; USB direct at X3.232/Y58.73/Z25.95; wired LED panel ports. Fit tests required.','')
    parts=[]
    for c in [body,lid,bar,coupon]:
        solid=c.bRepBodies.item(0);assert c.bRepBodies.count==1
        calc=solid.meshManager.createMeshCalculator();calc.surfaceTolerance=.003
        mesh=calc.calculate();coords=mesh.nodeCoordinatesAsDouble;indices=mesh.nodeIndices
        path=os.path.join(OUT,c.name+'.stl')
        with open(path,'wb') as f:
            f.write(b'Fusion MCP USB direct enclosure; mm; FIT TEST REQUIRED'.ljust(80,b' '));f.write(struct.pack('<I',mesh.triangleCount))
            for j in range(mesh.triangleCount):
                a,b,c0=[[coords[indices[j*3+v]*3+k]*10 for k in range(3)] for v in range(3)]
                u=[b[k]-a[k] for k in range(3)];v=[c0[k]-a[k] for k in range(3)]
                n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];length=math.sqrt(sum(q*q for q in n));assert length>0
                f.write(struct.pack('<12fH',*([q/length for q in n]+a+b+c0),0))
        bb=solid.boundingBox
        parts.append({'name':c.name,'size_mm':[(bb.maxPoint.asArray()[i]-bb.minPoint.asArray()[i])*10 for i in range(3)],'triangles':mesh.triangleCount})
    cam=app.activeViewport.camera;cam.eye=adsk.core.Point3D.create(-18,-15,24);cam.target=adsk.core.Point3D.create(7.5,7,1.8);cam.upVector=adsk.core.Vector3D.create(0,0,1);cam.isFitView=True
    app.activeViewport.camera=cam;app.activeViewport.refresh();app.activeViewport.saveAsImageFile(OUT+r'\control.png',1600,1100)
    cam=app.activeViewport.camera;cam.eye=adsk.core.Point3D.create(-18,5.873,4.5);cam.target=adsk.core.Point3D.create(1,5.873,2.595);cam.upVector=adsk.core.Vector3D.create(0,0,1);cam.isFitView=True
    app.activeViewport.camera=cam;app.activeViewport.refresh();app.activeViewport.saveAsImageFile(OUT+r'\usb-side.png',1500,1000)
    if doc.isModified:doc.save('Actual component assembly and USB approach view')
    report={'document':TITLE,'folder':'ping-pong/芝祭2026','parts':parts,'KiCad_revision':'K3','pcb_bounds_box_mm':[[4.5,35,11],[84.5,85,12.6]],
            'USB_front_box_X_mm':3.23202,'USB_wall_inner_gap_mm':.83202,'USB_opening_center_YZ_mm':[58.73,25.95],
            'USB_opening_WH_mm':[16,12],'USB_extension':False,'LED_ports':'panel mounted, six internal leads including DC',
            'timeline_errors':bad,'physical_fit_test':'NOT DONE'}
    with open(OUT+r'\usb-direct-report.json','w',encoding='utf-8') as f:json.dump(report,f,ensure_ascii=False,indent=2)
    print(json.dumps(report,ensure_ascii=True))
