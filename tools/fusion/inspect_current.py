import adsk.core,adsk.fusion,json
def run(_context: str):
    app=adsk.core.Application.get()
    print(json.dumps({'documents':[{'name':d.name,'modified':d.isModified} for d in app.documents],
                     'active':app.activeDocument.name},ensure_ascii=True))
