"""Run through Fusion MCP. New documents only; never overwrite existing designs.
All dimensions are mm. Connector panels deliberately have ONLY a 2 mm pilot.
"""
import adsk.core
import adsk.fusion
import json
import os

OUT = r'C:\project\solo_project\2026\Ping\hardware\archive\cad\shibasai2026-v1'
OP = adsk.fusion.FeatureOperations
OR = adsk.fusion.DimensionOrientations
APP = None
DES = None
PRINT = []


def expr(value):
    return str(value) + ' mm' if isinstance(value, (int, float)) else value


def value(value):
    return adsk.core.ValueInput.createByString(expr(value))


def cm(v):
    return DES.unitsManager.evaluateExpression(expr(v), 'mm')


def point(x, y, z=0):
    return adsk.core.Point3D.create(cm(x), cm(y), cm(z))


def param(name, expression, comment):
    DES.userParameters.add(name, value(expression), 'mm', comment)


def component(name, x, y):
    mat = adsk.core.Matrix3D.create()
    mat.translation = adsk.core.Vector3D.create(x / 10, y / 10, 0)
    occ = DES.rootComponent.occurrences.addNewComponent(mat)
    comp = occ.component
    comp.name = name
    return comp


def sketch(comp, axis, offset, name):
    basis = {'XY': comp.xYConstructionPlane, 'XZ': comp.xZConstructionPlane,
             'YZ': comp.yZConstructionPlane}[axis]
    inp = comp.constructionPlanes.createInput()
    inp.setByOffset(basis, value(offset))
    plane = comp.constructionPlanes.add(inp)
    plane.name = name + '_plane'
    sk = comp.sketches.add(plane)
    sk.name = name + '_sketch'
    plane.isLightBulbOn = False
    return sk


def anchor(sk, pt, x, y):
    # Position dimensions are independent of auto-inferred rectangle constraints.
    if abs(cm(x)) > 1e-8:
        d = sk.sketchDimensions.addDistanceDimension(sk.originPoint, pt,
            OR.HorizontalDimensionOrientation, point(x, y))
        d.parameter.expression = expr(x) if cm(x) > 0 else '-('+expr(x)+')'
    if abs(cm(y)) > 1e-8:
        d = sk.sketchDimensions.addDistanceDimension(sk.originPoint, pt,
            OR.VerticalDimensionOrientation, point(x, y))
        d.parameter.expression = expr(y) if cm(y) > 0 else '-('+expr(y)+')'


def rectangle(sk, x, y, w, h):
    lines = sk.sketchCurves.sketchLines.addTwoPointRectangle(
        point(x, y), point('(' + expr(x) + ')+(' + expr(w) + ')',
                           '(' + expr(y) + ')+(' + expr(h) + ')'))
    a = lines.item(0).startSketchPoint
    b = lines.item(0).endSketchPoint
    c = lines.item(1).endSketchPoint
    anchor(sk, a, x, y)
    d = sk.sketchDimensions.addDistanceDimension(a, b,
        OR.HorizontalDimensionOrientation, point(x, y))
    d.parameter.expression = expr(w)
    d = sk.sketchDimensions.addDistanceDimension(b, c,
        OR.VerticalDimensionOrientation, point(x, y))
    d.parameter.expression = expr(h)


def circle(sk, x, y, diameter):
    circ = sk.sketchCurves.sketchCircles.addByCenterRadius(point(x, y), cm(diameter) / 2)
    anchor(sk, circ.centerSketchPoint, x, y)
    dim = sk.sketchDimensions.addDiameterDimension(circ,
        point('('+expr(x)+')+('+expr(diameter)+')', '('+expr(y)+')+('+expr(diameter)+')'))
    dim.parameter.expression = expr(diameter)


def extrude(comp, sk, depth, operation, name):
    assert sk.profiles.count == 1, (name, sk.profiles.count)
    inp = comp.features.extrudeFeatures.createInput(sk.profiles.item(0), operation)
    inp.setOneSideExtent(adsk.fusion.DistanceExtentDefinition.create(value(depth)),
                        adsk.fusion.ExtentDirections.PositiveExtentDirection)
    if operation == OP.CutFeatureOperation:
        inp.participantBodies = [comp.bRepBodies.item(0)]
    feat = comp.features.extrudeFeatures.add(inp)
    feat.name = name
    sk.isLightBulbOn = False
    return feat


def rect_feature(comp, name, x, y, w, h, z, depth, operation, axis='XY'):
    sk = sketch(comp, axis, z, name)
    if axis == 'XY':
        rectangle(sk, x, y, w, h)
    else:
        # Model coordinates: x/y arguments mean X/Z (XZ) or Y/Z (YZ).
        a = point(x, z, y) if axis == 'XZ' else point(z, x, y)
        b = point(cm(x)*10+cm(w)*10, z, cm(y)*10+cm(h)*10) if axis == 'XZ' else point(z, cm(x)*10+cm(w)*10, cm(y)*10+cm(h)*10)
        a, b = sk.modelToSketchSpace(a), sk.modelToSketchSpace(b)
        rectangle(sk, min(a.x,b.x)*10, min(a.y,b.y)*10, abs(b.x-a.x)*10, abs(b.y-a.y)*10)
    return extrude(comp, sk, depth, operation, name)


def hole(comp, name, x, y, d, offset, depth, axis='XY'):
    sk = sketch(comp, axis, offset, name)
    if axis == 'XY':
        circle(sk, x, y, d)
    else:
        p = sk.modelToSketchSpace(point(x, offset, y) if axis == 'XZ' else point(offset, x, y))
        circle(sk, p.x*10, p.y*10, d)
    return extrude(comp, sk, depth, OP.CutFeatureOperation, name)


def pilot_panel(name, x, y):
    comp = component(name, x, y)
    rect_feature(comp, 'panel', 0, 0, 48, 34, 0, 'panel_t', OP.NewBodyFeatureOperation)
    for i, (px, py) in enumerate([(4, 4), (44, 4), (4, 30), (44, 30)]):
        hole(comp, 'M3_clear_' + str(i), px, py, 'screw_clear', 0, 'panel_t')
    hole(comp, 'NOT_FINAL_connector_pilot', 24, 17, 'port_pilot', 0, 'panel_t')
    PRINT.append(comp)
    return comp


def bosses(comp, points, start, height, diameter, name):
    for i, (x, y) in enumerate(points):
        sk = sketch(comp, 'XY', start, name + str(i))
        circle(sk, x, y, diameter)
        extrude(comp, sk, height, OP.JoinFeatureOperation, name + str(i))


def common():
    param('wall', 2.4, 'Printed side wall; mm')
    param('floor_t', 3, 'Printed bottom thickness')
    param('lid_t', 3, 'Removable lid/deck thickness')
    param('panel_t', 2.4, 'Replaceable connector panel thickness')
    param('screw_clear', 3.2, 'M3 clearance; test printer fit')
    param('screw_pilot', 2.5, 'M3 plastic-tapping pilot; test on coupon')
    param('port_pilot', 2, 'PILOT ONLY: measure real connector before final panel print')


def control():
    common()
    param('box_w', 160, 'Central box external width')
    param('box_d', 140, 'Central box external depth; rear connector/wire clearance')
    param('box_h', 42, 'Body height excluding lid')
    param('pcb_w', 95, 'Assumed Akizuki B universal board width')
    param('pcb_d', 72, 'Assumed Akizuki B universal board depth')
    param('pcb_pitch_x', 89, 'Board hole pitch; verify selected board')
    param('pcb_pitch_y', 66, 'Board hole pitch; verify selected board')
    param('pcb_lift', 8, 'Solder-side clearance above bottom')
    body = component('01_Control_body', 0, 0)
    rect_feature(body, 'outer', 0, 0, 'box_w', 'box_d', 0, 'box_h', OP.NewBodyFeatureOperation)
    rect_feature(body, 'cavity', 'wall', 'wall', 'box_w-2*wall', 'box_d-2*wall',
                 'floor_t', 'box_h-floor_t', OP.CutFeatureOperation)
    lid_centres = [(8, 8), ('box_w-8 mm', 8), (8, 'box_d-8 mm'),
                   ('box_w-8 mm', 'box_d-8 mm')]
    bosses(body, lid_centres, 'floor_t', 'box_h-floor_t', 10, 'lid_post_')
    for i, (x, y) in enumerate(lid_centres):
        hole(body, 'lid_pilot_' + str(i), x, y, 'screw_pilot', 10, 'box_h-10 mm')
    board_centres = [(23, 22), ('23 mm+pcb_pitch_x', 22),
                     (23, '22 mm+pcb_pitch_y'), ('23 mm+pcb_pitch_x', '22 mm+pcb_pitch_y')]
    bosses(body, board_centres, 'floor_t', 'pcb_lift', 8, 'pcb_post_')
    for i, (x, y) in enumerate(board_centres):
        hole(body, 'pcb_pilot_' + str(i), x, y, 'screw_pilot', 'floor_t', 'pcb_lift')
    # XZ plane normal is +Y: start at rear inner wall and cut outward.
    for n, cx in [('LEFT', 30), ('POWER', 80), ('RIGHT', 130)]:
        rect_feature(body, n + '_panel_window', cx-18, 10, 36, 22, 'box_d-wall',
                     'wall', OP.CutFeatureOperation, 'XZ')
        for j, (dx, zz) in enumerate([(-20, 8), (20, 8), (-20, 34), (20, 34)]):
            hole(body, n + '_panel_pilot_' + str(j), cx+dx, zz, 'screw_pilot',
                 'box_d-wall', 'wall', 'XZ')
    # YZ sketch normal is +X: USB access at left, independent of board position.
    rect_feature(body, 'USB_panel_window', 37, 10, 36, 22, 0, 'wall', OP.CutFeatureOperation, 'YZ')
    for j, (yy, zz) in enumerate([(35, 8), (75, 8), (35, 34), (75, 34)]):
        hole(body, 'USB_panel_pilot_' + str(j), yy, zz, 'screw_pilot', 0, 'wall', 'YZ')
    PRINT.append(body)
    lid = component('02_Control_lid', 180, 0)
    rect_feature(lid, 'lid', 0, 0, 'box_w', 'box_d', 0, 'lid_t', OP.NewBodyFeatureOperation)
    for i, (x, y) in enumerate(lid_centres):
        hole(lid, 'lid_clear_' + str(i), x, y, 'screw_clear', 0, 'lid_t')
    PRINT.append(lid)
    pilot_panel('03_MIC_panel_PRINT_TWO_PILOT', 0, 125)
    pilot_panel('04_DC_panel_PILOT', 60, 125)
    pilot_panel('05_USB_panel_PILOT', 120, 125)
    # Hidden envelope, not a circuit or an exact electronics model.
    ref = component('REF_95x72_universal_board_NOT_PRINT', 0, 0)
    rect_feature(ref, 'board_envelope', 20, 19, 'pcb_w', 'pcb_d',
                 'floor_t+pcb_lift', 1.6, OP.NewBodyFeatureOperation)
    next(o for o in DES.rootComponent.occurrences if o.component == ref).isLightBulbOn = False


def cube():
    common()
    param('base_w', 116, 'Footprint, including screw margin outside acrylic cover')
    param('base_h', 32, 'Wiring compartment height, excluding deck')
    param('cover_outer', 100, 'ASSUMED cover external size: measure actual acrylic')
    param('cover_t', 2, 'ASSUMED acrylic wall thickness')
    param('fit_side', 0.3, 'Slip-fit clearance per side; validate printer and acrylic')
    param('lip_outer', 'cover_outer-2*cover_t-2*fit_side', 'Locating lip fits inside cover')
    param('lip_wall', 3, 'Locating lip width')
    param('lip_h', 4, 'Locating lip height above deck')
    param('lip_start', '(base_w-lip_outer)/2', 'Centred locating lip')
    body = component('01_Cube_base_PRINT_TWO', 0, 0)
    rect_feature(body, 'outer', 0, 0, 'base_w', 'base_w', 0, 'base_h', OP.NewBodyFeatureOperation)
    rect_feature(body, 'wiring_cavity', 'wall', 'wall', 'base_w-2*wall', 'base_w-2*wall',
                 'floor_t', 'base_h-floor_t', OP.CutFeatureOperation)
    centres = [(4.5, 4.5), ('base_w-4.5 mm', 4.5), (4.5, 'base_w-4.5 mm'),
               ('base_w-4.5 mm', 'base_w-4.5 mm')]
    bosses(body, centres, 'floor_t', 'base_h-floor_t', 8, 'deck_post_')
    for i, (x, y) in enumerate(centres):
        hole(body, 'deck_pilot_' + str(i), x, y, 'screw_pilot', 8, 'base_h-8 mm')
    rect_feature(body, 'MIC_window', 'base_w/2-18 mm', 5, 36, 22, 'base_w-wall',
                 'wall', OP.CutFeatureOperation, 'XZ')
    for j, (dx, zz) in enumerate([(-20, 3), (20, 3), (-20, 29), (20, 29)]):
        hole(body, 'MIC_panel_pilot_' + str(j), 'base_w/2+' + str(dx) + ' mm', zz,
             'screw_pilot', 'base_w-wall', 'wall', 'XZ')
    PRINT.append(body)
    deck = component('02_LED_deck_PRINT_TWO', 135, 0)
    rect_feature(deck, 'deck', 0, 0, 'base_w', 'base_w', 0, 'lid_t', OP.NewBodyFeatureOperation)
    rect_feature(deck, 'cover_locating_lip', 'lip_start', 'lip_start', 'lip_outer', 'lip_outer',
                 'lid_t', 'lip_h', OP.JoinFeatureOperation)
    rect_feature(deck, 'lip_inside', 'lip_start+lip_wall', 'lip_start+lip_wall',
                 'lip_outer-2*lip_wall', 'lip_outer-2*lip_wall', 'lid_t', 'lip_h', OP.CutFeatureOperation)
    for i, (x, y) in enumerate(centres):
        hole(deck, 'deck_clear_' + str(i), x, y, 'screw_clear', 0, 'lid_t')
    rect_feature(deck, 'ALUMINIUM_pad_recess_32mm', 'base_w/2-16 mm', 'base_w/2-16 mm',
                 32, 32, 'lid_t-0.6 mm', 0.6, OP.CutFeatureOperation)
    for i, dx in enumerate([-20, 16]):
        rect_feature(deck, 'LED_wire_pass_' + str(i), 'base_w/2+'+str(dx)+' mm',
                     'base_w/2-3 mm', 4, 6, 0, 'lid_t', OP.CutFeatureOperation)
    PRINT.append(deck)
    pilot_panel('03_Cube_MIC_panel_PRINT_TWO_PILOT', 0, 135)
    # Open-bottom acrylic reference, not a printable part.
    ref = component('REF_open_bottom_acrylic_NOT_PRINT', 135, 0)
    param('cover_start', '(base_w-cover_outer)/2', 'Acrylic reference position')
    rect_feature(ref, 'cover_outer', 'cover_start', 'cover_start', 'cover_outer', 'cover_outer',
                 'lid_t', 100, OP.NewBodyFeatureOperation)
    rect_feature(ref, 'open_bottom', 'cover_start+cover_t', 'cover_start+cover_t',
                 'cover_outer-2*cover_t', 'cover_outer-2*cover_t', 'lid_t',
                 '100 mm-cover_t', OP.CutFeatureOperation)
    next(o for o in DES.rootComponent.occurrences if o.component == ref).isLightBulbOn = False


def verify():
    bad = []
    for item in DES.timeline:
        if item.healthState != adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState:
            bad.append({'name': item.name, 'message': item.errorOrWarningMessage})
    for comp in PRINT:
        assert comp.bRepBodies.count == 1, (comp.name, comp.bRepBodies.count)
        assert comp.bRepBodies.item(0).isSolid, comp.name
    assert not bad, bad
    return [{'name': c.name, 'volume_cm3': round(c.bRepBodies.item(0).volume, 3)} for c in PRINT]


def run(_context: str):
    global APP, DES, PRINT
    APP = adsk.core.Application.get()
    project = next(p for p in APP.data.dataProjects if p.name == 'ping-pong')
    folder = next(f for f in project.rootFolder.dataFolders if f.name == '芝祭2026')
    os.makedirs(OUT, exist_ok=True)
    existing = {f.name for f in folder.dataFiles}
    report = []
    for title, build in [('中央S3_制御モジュール_v1_試作', control), ('キューブ土台_v2_100mmカバー仮寸法', cube)]:
        if title in existing:
            print('Existing design left unchanged: ' + title)
            continue
        doc = APP.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
        DES = adsk.fusion.Design.cast(APP.activeProduct)
        DES.designType = adsk.fusion.DesignTypes.ParametricDesignType
        PRINT = []
        build()
        solids = verify()
        assert doc.saveAs(title, folder, '芝祭2026: prototype; connector panels pilot only; verify actual parts before final printing.', '')
        cam = APP.activeViewport.camera
        cam.viewOrientation = adsk.core.ViewOrientations.IsoTopRightViewOrientation
        cam.isFitView = True
        APP.activeViewport.camera = cam
        APP.activeViewport.refresh()
        assert APP.activeViewport.saveAsImageFile(os.path.join(OUT, 'control.png' if build == control else 'cube.png'), 1400, 900)
        report.append({'name': title, 'folder': 'ping-pong/芝祭2026', 'solids': solids})
    print(json.dumps(report, ensure_ascii=False))
