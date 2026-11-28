from pathlib import Path
def run(context: str):
    root=Path(r'C:\project\solo_project\2026\Ping')
    source=(root/'tools/fusion/audit_compact.py').read_text(encoding='utf-8')
    source=source.replace('enclosure\\compact-v8','enclosure\\mount-v9').replace('中央S3_104303_小型_USB直結_v8','中央S3_104303_基板ねじ固定_v9').replace('Control_compact_v8.f3d','Control_mount_v9.f3d')
    source=source.replace("    checked=0;collisions=[]", """    # Bind mount-coordinate dimensions to explicit TRIAL parameters.
    for o in root.occurrences:
        c=o.component
        if c.name.startswith('01_'):
            sketches=[s for s in c.sketches if s.name.startswith(('PCB_MOUNT_0_','PCB_MOUNT_1_','PCB_MOUNT_PILOT_'))]
        elif c.name.startswith(('REF_NYLON_WASHER_','REF_PCB_SCREW_HEAD_','REF_PCB_SCREW_SHAFT_')):
            sketches=list(c.sketches)
        else:continue
        for sk in sketches:
            for dim in sk.sketchDimensions:
                value=dim.parameter.value*10
                if abs(value-7.7)<1e-5:dim.parameter.expression='mount_left_x_TRIAL'
                elif abs(value-81.36)<1e-5:dim.parameter.expression='mount_left_x_TRIAL+mount_pitch_TRIAL'
                elif abs(value-44)<1e-5:dim.parameter.expression='mount_y_TRIAL'
    d.computeAll()
    checked=0;collisions=[]""")
    source=source.replace("    report={'document'", """    fasteners=[]
    for o in root.occurrences:
        if o.component.name.startswith(('REF_PCB_SCREW_HEAD_','REF_NYLON_WASHER_')):
            fasteners.extend(o.bRepBodies)
    for b,label in physical:
        for f in fasteners:check(f,b,'fastener / '+label)
    for o in root.occurrences:
        if o.component.name.startswith('REF_W8_mount_'):
            for b in o.bRepBodies:check(case,b,'new W8 / case and bosses')
    report={'document'""")
    source=source.replace("    with open(OUT+r'\\compact-fit-audit.json'", """    report.update({'mount_centres_TRIAL_mm':[[7.7,44],[81.36,44]],'hole_pitch_inferred_not_measured_mm':73.66,
        'mounting_method':'Two P-type 3x8 screws through PCB with nylon 3.2x7x0.5 washers into integral printed bosses',
        'W8_route_changed':True,'mount_dimensions_verified':False,'screw_thread_boss_interference':'Intentional self-tapping thread envelope, excluded from clash test'})
    with open(OUT+r'\\compact-fit-audit.json'""")
    ns={};exec(compile(source,'audit_mount_generated','exec'),ns);ns['run'](context)
