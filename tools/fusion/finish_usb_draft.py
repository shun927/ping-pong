"""Finish only the task-created unsaved USB enclosure, after imported group audit."""
import adsk.core,adsk.fusion,json,os,math,struct,textwrap
ROOT=r'C:\project\solo_project\2026\Ping'
def run(_context: str):
    app=adsk.core.Application.get();d=adsk.fusion.Design.cast(app.activeProduct);doc=app.activeDocument
    assert not doc.isSaved,'Never edit a saved/user design here'
    def component(prefix):return next(o.component for o in d.rootComponent.occurrences if o.component.name.startswith(prefix))
    assert component('01_Control_body_USB_DIRECT_TRIAL')
    path=ROOT+r'\tools\fusion\enclosure_usb_direct.py'
    with open(path,encoding='utf-8') as f:source=f.read()
    ns={'ROOT':ROOT,'OUT':ROOT+r'\hardware\shibasai2026\enclosure','TITLE':'中央S3_104303_USB直結_v6',
        'app':app,'d':d,'doc':doc,'adsk':adsk,'json':json,'os':os,'math':math,'struct':struct}
    ns['folder']=next(f for p in app.data.dataProjects if p.name=='ping-pong' for f in p.rootFolder.dataFolders if f.name=='芝祭2026')
    for o in list(d.rootComponent.occurrences):
        n=o.component.name
        if n.startswith('REF_W') or '_internal_wire_' in n:o.deleteMe()
    ns['body']=component('01_Control');ns['lid']=component('02_Control');ns['bar']=component('03_PCB_horizontal');ns['coupon']=component('05_USB')
    ns['assembly']=next(o for o in d.rootComponent.occurrences if o.component.name.startswith('REF_KiCad_K3'))
    bars=[o for o in d.rootComponent.occurrences if o.component==ns['bar']];ns['bar2']=bars[1]
    ns['layout']={'__file__':ROOT+r'\tools\fusion\board_layout_104303.py'}
    with open(ns['layout']['__file__'],encoding='utf-8') as f:exec(f.read(),ns['layout'])
    def bp(code,z=12.6):
        x,y=ns['layout']['xy'](code);return(4.5+x,85-y,z)
    ns['bp']=bp
    def comp(name,x,y):
        m=adsk.core.Matrix3D.create();m.translation=adsk.core.Vector3D.create(x/10,y/10,0)
        o=d.rootComponent.occurrences.addNewComponent(m);o.component.name=name;return o.component
    ns['comp']=comp
    def pose(o,xyz,reverse=False):
        m=adsk.core.Matrix3D.create()
        if reverse:m.setWithCoordinateSystem(adsk.core.Point3D.create(*[v/10 for v in xyz]),adsk.core.Vector3D.create(-1,0,0),adsk.core.Vector3D.create(0,-1,0),adsk.core.Vector3D.create(0,0,1))
        else:m.translation=adsk.core.Vector3D.create(*[v/10 for v in xyz])
        o.transform2=m
    ns['pose']=pose;ns['occ']=lambda c:next(o for o in d.rootComponent.occurrences if o.component==c)
    # Same wire definitions as the creation script; no duplicated geometry source.
    block=source[source.index('    manager='):source.index('    # STEP cannot')]
    exec(textwrap.dedent(block),ns)
    block=source[source.index('    # Nine underside'):source.index('    # A removable')]
    exec(textwrap.dedent(block),ns)
    tail=source[source.index('    # Final poses'):]
    exec(textwrap.dedent(tail),ns)
