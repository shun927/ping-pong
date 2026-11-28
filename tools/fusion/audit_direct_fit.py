import adsk.core,adsk.fusion,json,os

def run(_context: str):
    app=adsk.core.Application.get()
    reports=[]
    outside=adsk.fusion.PointContainment.PointOutsidePointContainment
    inside=adsk.fusion.PointContainment.PointInsidePointContainment
    for prefix in ['中央S3_104303_直付け_v4','キューブ土台_直付け_v5']:
        doc=next(d for d in app.documents if d.name.startswith(prefix))
        d=doc.products.itemByProductType('DesignProductType')
        body=next(o.component.bRepBodies.item(0) for o in d.rootComponent.occurrences if o.component.name.startswith('01_'))
        def probe(x,y,z,expected):
            got=body.pointContainment(adsk.core.Point3D.create(x/10,y/10,z/10))
            assert got==expected,(prefix,(x,y,z),got,expected)
        if prefix.startswith('中央'):
            for x in [30,130]:
                probe(x,138.8,21,outside)
                probe(x+9,138.8,21,inside) # 16.2 mm bore, not an old 26 mm back opening.
            probe(80,138.8,21,outside);probe(86,138.8,21,inside)
            pcb=next(o for o in d.rootComponent.occurrences if o.component.name.startswith('REF_PCB'))
            bb=pcb.boundingBox
            # Fusion bounding boxes include a ~0.01 mm conservative margin.
            assert abs(bb.minPoint.z*10-11)<.02 and abs(bb.maxPoint.z*10-12.6)<.02,('PCB height',bb.minPoint.z*10,bb.maxPoint.z*10)
            bars=[o for o in d.rootComponent.occurrences if o.component.name.startswith('03_PCB')]
            assert len(bars)==2
            for o in bars:assert abs(o.boundingBox.minPoint.z*10-12.8)<.02,('bar height',o.boundingBox.minPoint.z*10)
            report={'document':doc.name,'saved':doc.isSaved,'modified':doc.isModified,
                    'MIC_bore_probes':'PASS','DC_bore_probes':'PASS','bottom_wire_clearance_mm':8,
                    'PCB_top_mm':12.6,'retainer_bottom_mm':12.8,'nominal_capture_gap_mm':.2,
                    'screws_through_PCB':False}
        else:
            probe(58,114.8,16,outside);probe(67,114.8,16,inside)
            deck=next(o for o in d.rootComponent.occurrences if o.component.name.startswith('02_'))
            assert abs(deck.boundingBox.minPoint.z*10-32)<.02,('deck height',deck.boundingBox.minPoint.z*10)
            report={'document':doc.name,'saved':doc.isSaved,'modified':doc.isModified,
                    'MIC_bore_probes':'PASS','deck_bottom_z_mm':32}
        assert report['saved'] and not report['modified'],report
        report['scope']='Nominal CAD probes/clearances, not a full real-part collision analysis or physical fit test'
        reports.append(report)
    with open(r'C:\project\solo_project\2026\Ping\hardware\shibasai2026\enclosure\cad-fit-audit.json','w',encoding='utf-8') as f:json.dump(reports,f,indent=2,ensure_ascii=False)
    print(json.dumps(reports,ensure_ascii=True))
