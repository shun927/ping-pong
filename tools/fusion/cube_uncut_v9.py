"""Five uncut 100mm acrylic sheets; stepped supports. Preserve previous design."""
import adsk.core, adsk.fusion, json, math, struct, os
ROOT = r'C:\project\solo_project\2026\Ping'
OUT = ROOT + r'\hardware\shibasai2026\enclosure\acrylic-v9'
TITLE = 'キューブ土台_無加工アクリル100角_v9'

def run(_context: str):
    app = adsk.core.Application.get()
    folder = next(f for p in app.data.dataProjects if p.name == 'ping-pong'
                  for f in p.rootFolder.dataFolders if f.name == '芝祭2026')
    assert TITLE not in [f.name for f in folder.dataFiles], 'Do not overwrite existing design'
    os.makedirs(OUT, exist_ok=True)
    src = ROOT + r'\hardware\shibasai2026\enclosure\connector-v10\Cube_connectors_v8.f3d'
    doc = app.importManager.importToNewDocument(app.importManager.createFusionArchiveImportOptions(src))
    assert doc
    d = adsk.fusion.Design.cast(app.activeProduct); root = d.rootComponent
    ns = {}
    with open(ROOT + r'\tools\fusion\shibasai_enclosures.py', encoding='utf-8') as f:
        exec(f.read(), ns)
    ns['APP'], ns['DES'], ns['PRINT'] = app, d, []
    rect, param, comp = ns['rect_feature'], ns['param'], ns['component']
    OP = adsk.fusion.FeatureOperations
    deck_o = next(o for o in root.occurrences if o.component.name.startswith('02_LED_deck'))
    deck = deck_o.component
    base_o = next(o for o in root.occurrences if o.component.name.startswith('01_Cube'))
    # Remove only old square locating ring; preserve LED pocket, holes and screw holes.
    for f in reversed(list(deck.features.extrudeFeatures)):
        if f.name in ('lip_inside', 'cover_locating_lip'):
            f.deleteMe()
    for o in root.occurrences:
        if o.component.name.startswith(('REF_open_bottom', '06_OS2020')):
            o.isLightBulbOn = False
    for name, expr, note in [
        ('acrylic_sheet', 100, 'Uncut square sheet nominal side; verify actual'),
        ('acrylic_t', 2, 'Nominal acrylic thickness; verify actual'),
        ('cover_width_uncut', 'acrylic_sheet+2*acrylic_t', 'Outer width:104'),
        ('cover_depth_uncut', 'acrylic_sheet', 'Outer depth:100'),
        ('cover_height_uncut', 'acrylic_sheet+acrylic_t', 'Outer height:102'),
        ('lip_x_uncut', 'acrylic_sheet-2*fit_side', 'Inside width100 minus clearance'),
        ('lip_y_uncut', 'acrylic_sheet-2*acrylic_t-2*fit_side', 'Inside depth96 minus clearance'),
        ('lip_x_start_uncut', '(base_w-lip_x_uncut)/2', 'Centred rectangular lip'),
        ('lip_y_start_uncut', '(base_w-lip_y_uncut)/2', 'Centred rectangular lip'),
        ('cover_x_uncut', '(base_w-cover_width_uncut)/2', 'Cover left edge6'),
        ('cover_y_uncut', '(base_w-cover_depth_uncut)/2', 'Cover front edge8')]:
        param(name, expr, note)
    rect(deck, 'UNCUT_RECTANGULAR_LOCATING_LIP', 'lip_x_start_uncut', 'lip_y_start_uncut',
         'lip_x_uncut', 'lip_y_uncut', 'lid_t', 'lip_h', OP.JoinFeatureOperation)
    rect(deck, 'UNCUT_LIP_INTERIOR', 'lip_x_start_uncut+lip_wall', 'lip_y_start_uncut+lip_wall',
         'lip_x_uncut-2*lip_wall', 'lip_y_uncut-2*lip_wall', 'lid_t', 'lip_h', OP.CutFeatureOperation)
    # Side sheets start 2mm higher. Rails avoid front/back sheets by0.3mm in Y.
    for side, x in [('LEFT', 'cover_x_uncut-fit_side'),
                    ('RIGHT', 'cover_x_uncut+acrylic_t+acrylic_sheet-fit_side')]:
        rect(deck, 'SIDE_SHEET_SUPPORT_'+side, x, 'lip_y_start_uncut',
             'acrylic_t+2*fit_side', 'lip_y_uncut', 'lid_t', 'acrylic_t', OP.JoinFeatureOperation)
    deck.name = '02_LED_deck_UNCUT100_STEPPED_PRINT_TWO'

    def pose(o, z):
        m = adsk.core.Matrix3D.create(); m.translation = adsk.core.Vector3D.create(0,0,z/10)
        o.transform2 = m
    panels = []
    # Every panel is a separate editable100x100x2 solid, not a fused envelope.
    specs = [
        ('FRONT', 'cover_x_uncut+acrylic_t', 'cover_y_uncut', 'acrylic_sheet', 'acrylic_t', 'lid_t', 'acrylic_sheet'),
        ('BACK', 'cover_x_uncut+acrylic_t', 'cover_y_uncut+acrylic_sheet-acrylic_t', 'acrylic_sheet', 'acrylic_t', 'lid_t', 'acrylic_sheet'),
        ('LEFT', 'cover_x_uncut', 'cover_y_uncut', 'acrylic_t', 'acrylic_sheet', 'lid_t+acrylic_t', 'acrylic_sheet'),
        ('RIGHT', 'cover_x_uncut+acrylic_t+acrylic_sheet', 'cover_y_uncut', 'acrylic_t', 'acrylic_sheet', 'lid_t+acrylic_t', 'acrylic_sheet'),
        ('TOP', 'cover_x_uncut+acrylic_t', 'cover_y_uncut', 'acrylic_sheet', 'acrylic_sheet', 'lid_t+acrylic_sheet', 'acrylic_t')]
    for name, x,y,w,h,z,t in specs:
        c = comp('REF_ACRYLIC_'+name+'_100x100x2_NO_PRINT',0,0)
        rect(c, 'UNCUT_SHEET_'+name,x,y,w,h,z,t,OP.NewBodyFeatureOperation)
        o = next(o for o in root.occurrences if o.component == c); pose(o,32); panels.append(o)
    # Feature creation can reset earlier pending moves; assign all final poses after geometry.
    for o in panels: pose(o,32)
    if d.snapshots.hasPendingSnapshot: d.snapshots.add()
    for c in [root]+[o.component for o in root.allOccurrences]:
        for sk in c.sketches: sk.isLightBulbOn = False
        for p in c.constructionPlanes: p.isLightBulbOn = False
        c.isOriginFolderLightBulbOn = False
    d.computeAll()
    bad = [(t.name,t.errorOrWarningMessage) for t in d.timeline
           if t.objectType != 'adsk::fusion::TimelineGroup'
           and t.healthState != adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState]
    assert not bad, bad
    assert deck.bRepBodies.count == 1 and deck.bRepBodies.item(0).isSolid
    # Probes in local deck coordinates verify two2mm-high rests, unobstructed low sheets and rectangular lip.
    inside = adsk.fusion.PointContainment.PointInsidePointContainment
    outside = adsk.fusion.PointContainment.PointOutsidePointContainment
    probes = [(7,58,4,inside),(109,58,4,inside),(7,58,5.5,outside),
              (8.15,9,4,outside),(107.85,107,4,outside),
              (9,58,6,inside),(58,11,6,inside),(58,58,2.7,outside),(58,58,2.2,inside)]
    for x,y,z,state in probes:
        assert deck.bRepBodies.item(0).pointContainment(ns['point'](x,y,z)) == state,(x,y,z)
    # All five panels against each other, deck, base, LED and connector references.
    tm = adsk.fusion.TemporaryBRepManager.get()
    def world_body(o, b):
        result = tm.copy(b)
        assert tm.transform(result, o.transform2)
        return result
    physical = [world_body(deck_o,deck.bRepBodies.item(0)),
                world_body(base_o,base_o.component.bRepBodies.item(0))]
    for o in root.occurrences:
        if o.component.name.startswith(('REF_OS2020','REF_MIC16','REF_MIC_NUT')):
            physical.extend(world_body(o,b) for b in o.component.bRepBodies)
    collisions = []; checked = 0
    def check(a,b):
        nonlocal checked
        checked += 1
        intersection = tm.copy(a)
        assert tm.booleanOperation(intersection,b,adsk.fusion.BooleanTypes.IntersectionBooleanType)
        v = intersection.volume*1000
        if v > .01: collisions.append({'pair':checked,'mm3':v})
    for i,o in enumerate(panels):
        b = world_body(o,o.component.bRepBodies.item(0))
        assert abs(b.volume*1000-20000) < .01
        for p in physical: check(b,p)
        for other in panels[i+1:]: check(b,world_body(other,other.component.bRepBodies.item(0)))
    for p in physical[1:]: check(physical[0],p)
    assert not collisions,collisions

    def stl(c):
        b=c.bRepBodies.item(0); calc=b.meshManager.createMeshCalculator();calc.surfaceTolerance=.003
        mesh=calc.calculate();coords=mesh.nodeCoordinatesAsDouble;ids=mesh.nodeIndices
        with open(OUT+'\\'+c.name+'.stl','wb') as f:
            f.write(b'Uncut100 acrylic deck; mm; ACTUAL FIT REQUIRED'.ljust(80,b' '));f.write(struct.pack('<I',mesh.triangleCount))
            for j in range(mesh.triangleCount):
                a,b0,c0=[[coords[ids[j*3+v]*3+k]*10 for k in range(3)] for v in range(3)]
                u=[b0[k]-a[k] for k in range(3)];v=[c0[k]-a[k] for k in range(3)]
                n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
                length=math.sqrt(sum(q*q for q in n));assert length>0
                f.write(struct.pack('<12fH',*([q/length for q in n]+a+b0+c0),0))
    stl(deck)
    def capture(filename, eye, target,extent):
        cam=app.activeViewport.camera;cam.isSmoothTransition=False
        cam.eye=adsk.core.Point3D.create(*eye);cam.target=adsk.core.Point3D.create(*target)
        cam.upVector=adsk.core.Vector3D.create(0,0,1);cam.isFitView=False;cam.viewExtents=extent
        app.activeViewport.camera=cam;adsk.doEvents();app.activeViewport.refresh();adsk.doEvents()
        assert app.activeViewport.saveAsImageFile(OUT+'\\'+filename,1500,1100)
    # Save assembled, open-top and deck-only views; final document shows five-sheet assembly.
    capture('assembled.png',(23,-23,24),(5.8,5.8,8),15)
    panels[-1].isLightBulbOn=False
    capture('open-top.png',(22,-22,28),(5.8,5.8,8),15)
    states=[(o,o.isLightBulbOn) for o in root.occurrences]
    for o,_ in states:o.isLightBulbOn=(o==deck_o)
    capture('stepped-deck.png',(20,-20,22),(5.8,5.8,3.6),9)
    for o,vis in states:o.isLightBulbOn=vis
    panels[-1].isLightBulbOn=True
    capture('assembled.png',(23,-23,24),(5.8,5.8,8),15)
    assert doc.saveAs(TITLE,folder,'Five uncut100x100x2 acrylic panels; outer104x100x102; side rests2mm; physical assembly required','')
    assert d.exportManager.execute(d.exportManager.createFusionArchiveExportOptions(OUT+'\\Cube_uncut100_v9.f3d'))
    report={'document':TITLE,'cloud_folder':'ping-pong/芝祭2026','sheet_count_per_cube':5,
            'sheet_nominal_mm':[100,100,2],'cover_outer_mm':[104,100,102],
            'cover_inner_xy_mm':[100,96],'side_bottom_step_mm':2,'lip_outer_xy_mm':[99.4,95.4],
            'nominal_clearance_per_side_mm':.3,'unchanged_base': 'connector-v10/01_Cube_base_DIRECT_TRIAL_PRINT_TWO.stl',
            'deck_size_mm':[116,116,7],'interference_pairs':checked,'collisions':collisions,
            'probes':'PASS','timeline_errors':bad,'physical_fit':'NOT TESTED','bond_strength':'NOT TESTED',
            'panel_geometry':'Five separate exact nominal sheets; 98mm vertical corner overlap; 2mm top edge bonding',
            'joint_note':'Zero glue-line nominal reference. Real edge gaps, thickness and square must be checked before bonding.'}
    with open(OUT+'\\assembly-audit.json','w',encoding='utf-8') as f:json.dump(report,f,ensure_ascii=False,indent=2)
    print(json.dumps(report,ensure_ascii=True))
