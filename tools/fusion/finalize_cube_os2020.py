import adsk.core, adsk.fusion

def run(_context: str):
    app = adsk.core.Application.get()
    doc = next(d for d in app.documents if d.name.startswith('キューブ土台_OS2020_LED対応_v7'))
    doc.activate()
    design = adsk.fusion.Design.cast(app.activeProduct)
    root = design.rootComponent
    components = [root] + [o.component for o in root.allOccurrences]
    for component in components:
        for sketch in component.sketches:
            sketch.isLightBulbOn = False
        for plane in component.constructionPlanes:
            plane.isLightBulbOn = False
        component.isOriginFolderLightBulbOn = False
    out = r'C:\project\solo_project\2026\Ping\hardware\archive\20261022-cube-v7'
    deck = next(o for o in root.occurrences if o.component.name.startswith('02_LED_deck'))
    led = next(o for o in root.occurrences if o.component.name.startswith('REF_OS2020'))
    def capture(name, eye, target, extent=None):
        camera = app.activeViewport.camera
        camera.isSmoothTransition = False
        camera.eye = adsk.core.Point3D.create(*eye)
        camera.target = adsk.core.Point3D.create(*target)
        camera.upVector = adsk.core.Vector3D.create(0,0,1)
        camera.isFitView = extent is None
        if extent is not None:
            camera.viewExtents = extent
        app.activeViewport.camera = camera
        adsk.doEvents()
        app.activeViewport.refresh()
        adsk.doEvents()
        assert app.activeViewport.saveAsImageFile(out+'\\'+name,1400,1000)
    deck.isLightBulbOn = True
    led.isLightBulbOn = True
    capture('led-seat.png',(10,-4,12),(5.8,5.8,3.4),3.2)
    deck.isLightBulbOn = False
    led.isLightBulbOn = False
    capture('cube-open.png',(20,-18,22),(5.8,5.8,1.6))
    deck.isLightBulbOn = True
    led.isLightBulbOn = True
    capture('cube.png',(20,-18,22),(5.8,5.8,2))
    if doc.isModified:
        doc.save('Hide construction sketches; final OS2020 preview')
    assert design.exportManager.execute(design.exportManager.createFusionArchiveExportOptions(out+r'\Cube_OS2020_v7.f3d'))
    print('OS2020 preview and native archive updated')
