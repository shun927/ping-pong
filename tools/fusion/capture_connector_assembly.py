import adsk.core,adsk.fusion

def run(_context: str):
    app=adsk.core.Application.get()
    for doc in app.documents:
        if not doc.name.startswith(('中央S3_コネクター穴_v3','キューブ土台_v4_コネクター穴')):
            continue
        doc.activate()
        d=adsk.fusion.Design.cast(app.activeProduct)
        def pose(o,origin,axes):
            m=adsk.core.Matrix3D.create()
            m.setWithCoordinateSystem(adsk.core.Point3D.create(*[q/10 for q in origin]),
                *[adsk.core.Vector3D.create(*a) for a in axes])
            o.transform2=m
        identity=[(1,0,0),(0,1,0),(0,0,1)]
        rear=[(1,0,0),(0,0,1),(0,-1,0)]
        left=[(0,1,0),(0,0,1),(1,0,0)]
        mic_count=0
        for o in d.rootComponent.occurrences:
            n=o.component.name
            if doc.name.startswith('中央'):
                if n.startswith('03_MIC'):
                    pose(o,(6 if mic_count==0 else 106,142.4,4),rear)
                    mic_count+=1
                elif n.startswith('04_DC'):
                    pose(o,(56,142.4,4),rear)
                elif n.startswith('05_USB'):
                    pose(o,(-2.4,31,4),left)
                elif n.startswith('02_Control_lid'):
                    pose(o,(0,0,42),identity)
                    o.isLightBulbOn=False
            else:
                if n.startswith('03_Cube_MIC'):
                    pose(o,(34,118.4,1),rear)
                elif n.startswith('02_LED_deck'):
                    pose(o,(0,0,32),identity)
                elif n.startswith('REF_open_bottom'):
                    pose(o,(0,0,32),identity)
                    o.isLightBulbOn=False
        if d.snapshots.hasPendingSnapshot:
            d.snapshots.add()
        d.computeAll()
        assert doc.save('Connector and deck assembly positions captured')
        print(doc.name+' assembly position saved')
