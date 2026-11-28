import adsk.core,adsk.fusion,os
ROOT=r'C:\project\solo_project\2026\Ping'
OUT=ROOT+r'\hardware\shibasai2026\enclosure\acrylic-v9'
def run(context: str):
    app=adsk.core.Application.get()
    doc=next(d for d in app.documents if d.name.startswith('キューブ土台_無加工アクリル100角_v9'))
    doc.activate();d=adsk.fusion.Design.cast(app.activeProduct);root=d.rootComponent
    panels=[o for o in root.occurrences if o.component.name.startswith('REF_ACRYLIC_')]
    deck=next(o for o in root.occurrences if o.component.name.startswith('02_LED_deck_UNCUT'))
    states=[(o,o.isLightBulbOn) for o in root.occurrences]
    try:app.activeViewport.visualStyle=adsk.core.VisualStyles.ShadedWithVisibleEdgesOnlyVisualStyle
    except (AttributeError,RuntimeError):pass
    def capture(filename,target):
        cam=app.activeViewport.camera;cam.isSmoothTransition=False
        cam.cameraType=adsk.core.CameraTypes.OrthographicCameraType
        cam.eye=adsk.core.Point3D.create(23,-23,24);cam.target=adsk.core.Point3D.create(*target)
        cam.upVector=adsk.core.Vector3D.create(0,0,1);cam.isFitView=True
        app.activeViewport.camera=cam;adsk.doEvents();app.activeViewport.fit();app.activeViewport.refresh();adsk.doEvents()
        assert app.activeViewport.saveAsImageFile(OUT+'\\'+filename,1500,1100)
    for p in panels:p.isLightBulbOn=True
    capture('assembled.png',(5.8,5.8,8))
    next(p for p in panels if 'ACRYLIC_TOP_' in p.component.name).isLightBulbOn=False
    capture('open-top.png',(5.8,5.8,8))
    for o,_ in states:o.isLightBulbOn=(o==deck)
    capture('stepped-deck.png',(5.8,5.8,3.6))
    for o,visible in states:o.isLightBulbOn=visible
    for p in panels:p.isLightBulbOn=True
    capture('assembled.png',(5.8,5.8,8))
    if doc.isModified:doc.save('Uncut acrylic assembly; fitted view and validated123 body pairs')
    assert d.exportManager.execute(d.exportManager.createFusionArchiveExportOptions(OUT+'\\Cube_uncut100_v9.f3d'))
    print('Three fitted native captures and Fusion archive refreshed')
