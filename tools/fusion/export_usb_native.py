import adsk.core,adsk.fusion,json
ROOT=r'C:\project\solo_project\2026\Ping'
def run(_context: str):
    app=adsk.core.Application.get();doc=next(d for d in app.documents if d.name.startswith('中央S3_104303_USB直結_v6'));doc.activate()
    d=adsk.fusion.Design.cast(app.activeProduct)
    cam=app.activeViewport.camera;cam.isSmoothTransition=False
    cam.eye=adsk.core.Point3D.create(-18,-15,24);cam.target=adsk.core.Point3D.create(7.5,7,1.8);cam.upVector=adsk.core.Vector3D.create(0,0,1);cam.isFitView=True
    app.activeViewport.camera=cam;adsk.doEvents();app.activeViewport.refresh();adsk.doEvents()
    if doc.isModified:doc.save('USB enclosure final overall view')
    path=ROOT+r'\hardware\shibasai2026\enclosure\Control_USB_direct_v6.f3d'
    assert d.exportManager.execute(d.exportManager.createFusionArchiveExportOptions(path))
    print(json.dumps({'native_Fusion_archive':path,'cloud_document':doc.name}))
