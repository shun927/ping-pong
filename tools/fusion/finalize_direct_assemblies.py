"""Commit final poses on this task's two saved new designs only."""
import adsk.core,adsk.fusion,json,os

def run(_context: str):
    app=adsk.core.Application.get()
    out=r'C:\project\solo_project\2026\Ping\hardware\shibasai2026\enclosure'
    report=[]
    for prefix in ['中央S3_104303_直付け_v4','キューブ土台_直付け_v5']:
        doc=next(d for d in app.documents if d.name.startswith(prefix));doc.activate()
        d=adsk.fusion.Design.cast(app.activeProduct)
        def get(n):return next(o for o in d.rootComponent.occurrences if o.component.name.startswith(n))
        def pose(o,xyz,rev=False):
            m=adsk.core.Matrix3D.create()
            if rev:
                m.setWithCoordinateSystem(adsk.core.Point3D.create(*[v/10 for v in xyz]),adsk.core.Vector3D.create(-1,0,0),adsk.core.Vector3D.create(0,-1,0),adsk.core.Vector3D.create(0,0,1))
            else:m.translation=adsk.core.Vector3D.create(*[v/10 for v in xyz])
            o.transform2=m
        if prefix.startswith('中央'):
            pose(get('02_'),(0,0,42));get('02_').isLightBulbOn=False
            bars=[o for o in d.rootComponent.occurrences if o.component.name.startswith('03_PCB')]
            assert len(bars)==2
            pose(bars[0],(21,34.4,12.8));pose(bars[1],(119,85.6,12.8),True)
            for o in d.rootComponent.occurrences:
                if o.component.name.startswith('04_Fit'):o.isLightBulbOn=False
        else:
            pose(get('02_'),(0,0,32));get('02_').isLightBulbOn=True
            pose(get('REF_open'),(0,0,32));get('REF_open').isLightBulbOn=False
        if d.snapshots.hasPendingSnapshot:d.snapshots.add()
        d.computeAll()
        transforms=[{'component':o.component.name,'translation_mm':[round(v*10,4) for v in o.transform2.translation.asArray()]} for o in d.rootComponent.occurrences]
        if prefix.startswith('中央'):
            assert bars[0].transform2.translation.isEqualTo(adsk.core.Vector3D.create(2.1,3.44,1.28))
            assert bars[1].transform2.translation.isEqualTo(adsk.core.Vector3D.create(11.9,8.56,1.28))
        else:assert abs(get('02_').transform2.translation.z-3.2)<1e-6
        bad=[(t.name,t.errorOrWarningMessage) for t in d.timeline if t.healthState!=adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState]
        assert not bad,bad
        cam=app.activeViewport.camera;cam.eye=adsk.core.Point3D.create(25,28,32);cam.target=adsk.core.Point3D.create(8,7,1);cam.upVector=adsk.core.Vector3D.create(0,0,1);cam.isFitView=True
        app.activeViewport.camera=cam;app.activeViewport.refresh()
        app.activeViewport.saveAsImageFile(os.path.join(out,'control.png' if prefix.startswith('中央') else 'cube.png'),1400,1000)
        if not prefix.startswith('中央'):
            get('02_').isLightBulbOn=False;app.activeViewport.refresh()
            app.activeViewport.saveAsImageFile(os.path.join(out,'cube-open.png'),1400,1000)
            get('02_').isLightBulbOn=True
        doc.save('Final assembled poses committed after geometry creation')
        report.append({'document':doc.name,'transforms':transforms,'timeline_errors':bad})
    with open(os.path.join(out,'assembly-pose-check.json'),'w',encoding='utf-8') as f:json.dump(report,f,indent=2,ensure_ascii=False)
    print(json.dumps(report,ensure_ascii=True))
