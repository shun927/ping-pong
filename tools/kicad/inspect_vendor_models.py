"""Inspect imported official STEP models in task-owned temporary Fusion docs."""
import adsk.core, adsk.fusion, json, os
ROOT=r'C:\project\solo_project\2026\Ping'
FILES={
    'xiao':ROOT+r'\hardware\library\vendor\seeed\xiao-esp32s3-official\XIAO-ESP32S3 v2.step',
    '5648':ROOT+r'\hardware\library\vendor\adafruit\5648-official.step',
}
def xyz(p):return [round(v*10,5) for v in [p.x,p.y,p.z]]
def box(b):return [xyz(b.minPoint),xyz(b.maxPoint)]
def run(_context: str):
    app=adsk.core.Application.get();previous=app.activeDocument;report={}
    for name,path in FILES.items():
        doc=app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
        design=adsk.fusion.Design.cast(app.activeProduct)
        im=app.importManager
        im.importToTarget(im.createSTEPImportOptions(path),design.rootComponent)
        result=[]
        for body in design.rootComponent.bRepBodies:
            result.append({'name':body.name,'bounds_mm':box(body.boundingBox),'faces':body.faces.count})
        for occurrence in design.rootComponent.allOccurrences:
            for body in occurrence.bRepBodies:
                circles=[]
                for edge in body.edges:
                    g=edge.geometry
                    if isinstance(g,adsk.core.Circle3D) and .2<g.radius*10<2:
                        circles.append({'center':xyz(g.center),'radius_mm':round(g.radius*10,4)})
                result.append({'occurrence':occurrence.name,'name':body.name,'bounds_mm':box(body.boundingBox),'circles':circles[:120]})
        report[name]={'bounds_mm':box(design.rootComponent.boundingBox),'bodies':result}
        doc.close(False)
    previous.activate()
    out=ROOT+r'\hardware\library\vendor\model-coordinate-inspection.json'
    with open(out,'w',encoding='utf-8') as f:json.dump(report,f,indent=2)
    print(json.dumps({'report':out,'bounds':{k:v['bounds_mm'] for k,v in report.items()}}))
