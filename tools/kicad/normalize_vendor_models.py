"""Normalize manufacturer STEP coordinates; leave original models unchanged."""
import adsk.core,adsk.fusion,json,os
ROOT=r'C:\project\solo_project\2026\Ping'
V=ROOT+r'\hardware\library\vendor'
def run(_context: str):
    app=adsk.core.Application.get();previous=app.activeDocument;report={}
    specs=[('xiao',V+r'\seeed\xiao-esp32s3-official\XIAO-ESP32S3 v2.step',
            [-1,0,0,0.174066, 0,0,1,0.61114, 0,1,0,0.025, 0,0,0,1]),
           ('5648',V+r'\adafruit\5648-official.step',
            [1,0,0,-.889, 0,1,0,-.1905, 0,0,1,0, 0,0,0,1])]
    outdir=V+r'\normalized';os.makedirs(outdir,exist_ok=True)
    for name,path,values in specs:
        doc=app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
        d=adsk.fusion.Design.cast(app.activeProduct);d.designType=adsk.fusion.DesignTypes.DirectDesignType
        im=app.importManager;im.importToTarget(im.createSTEPImportOptions(path),d.rootComponent)
        original=list(d.rootComponent.allOccurrences)
        dst=d.rootComponent.occurrences.addNewComponent(adsk.core.Matrix3D.create())
        dst.component.name=name+'_normalized'
        bodies=[]
        for occurrence in original:
            for body in occurrence.bRepBodies:
                copied=body.copyToComponent(dst)
                bodies.append(copied)
        matrix=adsk.core.Matrix3D.create();matrix.setWithArray(values)
        collection=adsk.core.ObjectCollection.create()
        for b in bodies:collection.add(b)
        moves=dst.component.features.moveFeatures
        moves.add(moves.createInput(collection,matrix))
        target=outdir+'\\'+name+'.step'
        d.exportManager.execute(d.exportManager.createSTEPExportOptions(target,dst.component))
        b=dst.component.boundingBox
        report[name]={'source':path,'output':target,'transform_cm':values,'bodies':len(bodies),
                     'bounds_mm':[[v*10 for v in [b.minPoint.x,b.minPoint.y,b.minPoint.z]],[v*10 for v in [b.maxPoint.x,b.maxPoint.y,b.maxPoint.z]]]}
        doc.close(False)
    previous.activate()
    with open(outdir+'\\normalization.json','w',encoding='utf-8') as f:json.dump(report,f,indent=2)
    print(json.dumps(report))
