import adsk.core,adsk.fusion,json
def run(_context: str):
    app=adsk.core.Application.get();doc=next(x for x in app.documents if x.name.startswith('中央S3_104303_小型_USB直結_v8'));doc.activate()
    d=adsk.fusion.Design.cast(app.activeProduct);root=d.rootComponent
    mgr=adsk.fusion.TemporaryBRepManager.get();items=[]
    for o in root.allOccurrences:
        if o.fullPathName.startswith('REF_KiCad_K3'):
            for b in o.bRepBodies:
                bb=b.boundingBox
                if bb.minPoint.z*10>12.65:
                    items.append({'name':o.fullPathName+'/'+b.name,'bounds':[[v*10 for v in p.asArray()] for p in [bb.minPoint,bb.maxPoint]]})
    print(json.dumps(items,ensure_ascii=True))
