import adsk.core,adsk.fusion,json
def run(context: str):
    app=adsk.core.Application.get();d=adsk.fusion.Design.cast(app.activeProduct)
    out=[]
    for o in d.rootComponent.occurrences:
        if not o.component.name.startswith(('01_Cube','02_LED','REF_ACRYLIC','REF_OS2020')):continue
        out.append({'name':o.component.name,'translation':[v*10 for v in o.transform2.translation.asArray()],
                    'bodies':[{'min':[v*10 for v in b.boundingBox.minPoint.asArray()],
                               'max':[v*10 for v in b.boundingBox.maxPoint.asArray()]} for b in o.component.bRepBodies]})
    print(json.dumps(out))
