import adsk.core,adsk.fusion
def run(_context: str):
    app=adsk.core.Application.get();doc=next(x for x in app.documents if x.name.startswith('中央S3_104303_基板ねじ固定_v9'));doc.activate()
    d=adsk.fusion.Design.cast(app.activeProduct);root=d.rootComponent
    out=r'C:\project\solo_project\2026\Ping\hardware\shibasai2026\enclosure\mount-v9'
    hidden=[]
    for o in root.allOccurrences:
        if o.component.name in ['xiao-official','5648-official']:
            hidden.append((o,o.isLightBulbOn));o.isLightBulbOn=False
    def capture(name):
        cam=app.activeViewport.camera;cam.isSmoothTransition=False
        cam.eye=adsk.core.Point3D.create(5.5,5,22) if name=='board-screws.png' else adsk.core.Point3D.create(-16,-13,20)
        cam.target=adsk.core.Point3D.create(5.5,5,1.8);cam.upVector=adsk.core.Vector3D.create(0,1,0) if name=='board-screws.png' else adsk.core.Vector3D.create(0,0,1);cam.isFitView=True
        app.activeViewport.camera=cam;adsk.doEvents();app.activeViewport.refresh();adsk.doEvents();app.activeViewport.saveAsImageFile(out+'\\'+name,1500,1100)
    capture('board-screws.png')
    for o,visible in hidden:o.isLightBulbOn=visible
    capture('control.png')
    if doc.isModified:doc.save('Two mounting screws shown with removable modules hidden in preview')
    assert d.exportManager.execute(d.exportManager.createFusionArchiveExportOptions(out+r'\Control_mount_v9.f3d'))
    print('Mount screw preview saved')
