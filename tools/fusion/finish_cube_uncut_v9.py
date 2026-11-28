"""Resume only our identified, unsaved model after updating world-coordinate audit."""
import adsk.core, adsk.fusion, json, math, struct, os
ROOT = r'C:\project\solo_project\2026\Ping'
OUT = ROOT + r'\hardware\shibasai2026\enclosure\acrylic-v9'
TITLE = 'キューブ土台_無加工アクリル100角_v9'

def run(context: str):
    app=adsk.core.Application.get()
    candidates=[]
    for candidate in app.documents:
        try:design=adsk.fusion.Design.cast(candidate.products.itemByProductType('DesignProductType'))
        except RuntimeError:continue
        if design and candidate.name=='Untitled' and any(o.component.name=='02_LED_deck_UNCUT100_STEPPED_PRINT_TWO' for o in design.rootComponent.occurrences):
            candidates.append((candidate,design))
    assert len(candidates)==1,'Resume only the unique model created by cube_uncut_v9'
    doc,d=candidates[0];doc.activate();root=d.rootComponent
    deck_o=next(o for o in root.occurrences if o.component.name=='02_LED_deck_UNCUT100_STEPPED_PRINT_TWO')
    deck=deck_o.component
    base_o=next(o for o in root.occurrences if o.component.name.startswith('01_Cube'))
    panels=[next(o for o in root.occurrences if o.component.name=='REF_ACRYLIC_'+n+'_100x100x2_NO_PRINT')
            for n in ['FRONT','BACK','LEFT','RIGHT','TOP']]
    folder=next(f for p in app.data.dataProjects if p.name=='ping-pong'
                for f in p.rootFolder.dataFolders if f.name=='芝祭2026')
    assert TITLE not in [f.name for f in folder.dataFiles]
    for o in panels:
        m=adsk.core.Matrix3D.create();m.translation=adsk.core.Vector3D.create(0,0,3.2);o.transform2=m
    if d.snapshots.hasPendingSnapshot:d.snapshots.add()
    ns={}
    with open(ROOT+r'\tools\fusion\shibasai_enclosures.py',encoding='utf-8') as f:exec(f.read(),ns)
    ns['DES']=d
    with open(ROOT+r'\tools\fusion\cube_uncut_v9.py',encoding='utf-8') as f:source=f.read()
    tail=source[source.index('    d.computeAll()'):]
    env=dict(globals());env.update(locals())
    exec('def finish():\n'+tail,env);env['finish']()
