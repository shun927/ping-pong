import adsk.core,adsk.fusion,json
ROOT=r'C:\project\solo_project\2026\Ping'
def run(_context: str):
    app=adsk.core.Application.get();previous=app.activeDocument
    doc=app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
    d=adsk.fusion.Design.cast(app.activeProduct)
    app.importManager.importToTarget(app.importManager.createSTEPImportOptions(ROOT+r'\hardware\shibasai2026\kicad\verification\board-for-fusion.step'),d.rootComponent)
    def bounds(b):return [[v*10 for v in b.minPoint.asArray()],[v*10 for v in b.maxPoint.asArray()]]
    rows=[]
    for o in d.rootComponent.allOccurrences:
        rows.append({'name':o.name,'bounds_mm':bounds(o.boundingBox),'bodies':o.bRepBodies.count})
    with open(ROOT+r'\hardware\shibasai2026\kicad\verification\step-coordinate-check.json','w') as f:json.dump(rows,f,indent=2)
    print(json.dumps(rows[:12]))
    doc.close(False);previous.activate()
