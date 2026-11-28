"""Connector-size apertures; MIC dimension is explicitly provisional."""
import adsk.core,adsk.fusion,json,os

def fix_cube_panel(design):
    occ=next(o for o in design.rootComponent.occurrences if o.component.name.startswith('03_Cube_MIC'))
    comp=occ.component
    for sk in comp.sketches:
        if sk.name.startswith('M3_clear_'):
            ydim=sk.sketchDimensions.item(1)
            ydim.parameter.expression='2 mm' if '0_sketch' in sk.name or '1_sketch' in sk.name else '28 mm'
        elif sk.name=='NOT_FINAL_connector_pilot_sketch':
            sk.sketchDimensions.item(1).parameter.expression='15 mm'
    outline=next(s for s in comp.sketches if s.name=='panel_sketch')
    outline.sketchDimensions.item(outline.sketchDimensions.count-1).parameter.expression='30 mm'
    m=occ.transform2
    t=m.translation
    t.z=0.1
    m.translation=t
    occ.transform2=m

def run(_context: str):
    app=adsk.core.Application.get()
    ns={}
    with open(r'C:\project\solo_project\2026\Ping\tools\fusion\shibasai_enclosures.py',encoding='utf-8') as f:
        exec(f.read(),ns)
    folder=next(f for p in app.data.dataProjects if p.name=='ping-pong' for f in p.rootFolder.dataFolders if f.name=='芝祭2026')
    existing={f.name for f in folder.dataFiles}
    report=[]
    sources=[('中央S3_基板配置_v2','中央S3_コネクター穴_v3'),('キューブ土台_v3_ねじ対応','キューブ土台_v4_コネクター穴')]
    for source,title in sources:
        assert title not in existing,'Do not overwrite existing file'
        doc=next(d for d in app.documents if d.name.startswith(source))
        doc.activate()
        d=adsk.fusion.Design.cast(app.activeProduct)
        ns['DES'],ns['APP']=d,app
        ns['param']('mic_mount_hole_TRIAL',16.2,'UNVERIFIED: provisional 16 mm-class mount +0.2; fit-test actual GB-MIC2PRSET')
        ns['param']('dc_mount_hole',8.2,'22234 published mounting aperture. Print-fit test required.')
        ns['param']('mic_back_clearance',26,'Internal nut/access clearance; not the mounting aperture')
        ns['param']('dc_back_clearance',16,'Internal DC nut/access clearance; not the mounting aperture')
        occurrences=list(d.rootComponent.occurrences)
        seen=set()
        for occ in occurrences:
            comp=occ.component
            if comp.name in seen:
                continue
            seen.add(comp.name)
            if comp.name.startswith('03_MIC') or comp.name.startswith('03_Cube_MIC') or comp.name.startswith('04_DC'):
                sk=next(s for s in comp.sketches if s.name=='NOT_FINAL_connector_pilot_sketch')
                sk.sketchDimensions.item(sk.sketchDimensions.count-1).parameter.expression=(
                    'dc_mount_hole' if comp.name.startswith('04_DC') else 'mic_mount_hole_TRIAL')
                comp.name=comp.name.replace('PILOT','MOUNT_TRIAL') if not comp.name.startswith('04_DC') else '04_DC_panel_MOUNT_8p2'
        body=next(o.component for o in occurrences if o.component.name.startswith('01_'))
        if title.startswith('中央'):
            for tag in ['LEFT','POWER','RIGHT']:
                feature=next(f for f in body.features.extrudeFeatures if f.name==tag+'_panel_window')
                feature.deleteMe()
            for tag,cx,diam in [('LEFT',30,'mic_back_clearance'),('POWER',80,'dc_back_clearance'),('RIGHT',130,'mic_back_clearance')]:
                ns['hole'](body,tag+'_round_back_clearance',cx,21,diam,'box_d-wall','wall','XZ')
            coupon=ns['component']('06_Connector_fit_coupon',180,0)
            ns['rect_feature'](coupon,'coupon',0,0,100,50,0,2.4,adsk.fusion.FeatureOperations.NewBodyFeatureOperation)
            for i,diam in enumerate([15.5,16,16.2,16.5,17]):
                ns['hole'](coupon,'MIC_trial_'+str(diam),10+20*i,32,diam,0,2.4)
            for tag,x,diam in [('DC_8p2',15,8.2),('DC_8p4',35,8.4),('screw_pilot',60,2.5),('screw_clear',80,3.2)]:
                ns['hole'](coupon,tag,x,10,diam,0,2.4)
        else:
            fix_cube_panel(d)
            feature=next(f for f in body.features.extrudeFeatures if f.name=='MIC_window')
            feature.deleteMe()
            ns['hole'](body,'MIC_round_back_clearance','base_w/2',16,'mic_back_clearance','base_w-wall','wall','XZ')
            for occ in occurrences:
                if occ.component.name=='REF_LED_114743_ENVELOPE':
                    occ.component.name='REF_LED_114742_ENVELOPE'
        if d.snapshots.hasPendingSnapshot:
            d.snapshots.add()
        d.computeAll()
        bad=[(t.name,t.errorOrWarningMessage) for t in d.timeline if t.healthState!=adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState]
        assert not bad,bad
        assert doc.saveAs(title,folder,'DC8.2mm documented; MIC16.2mm provisional pending actual mount/thread measurement. Connector back clearances round.','')
        report.append({'saved':title,'MIC_trial_mm':16.2,'DC_documented_mm':8.2,'healthy':True})
    print(json.dumps(report,ensure_ascii=True))
