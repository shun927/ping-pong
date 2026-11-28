import adsk.core,adsk.fusion,json
def run(_context: str):
    app=adsk.core.Application.get();d=adsk.fusion.Design.cast(app.activeProduct)
    print(json.dumps({'document':app.activeDocument.name,'components':[o.component.name for o in d.rootComponent.occurrences],
     'timeline':[(t.name,str(t.healthState),t.errorOrWarningMessage,t.objectType) for t in d.timeline if t.healthState!=adsk.fusion.FeatureHealthStates.HealthyFeatureHealthState]},ensure_ascii=True))
