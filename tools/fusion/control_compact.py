"""Build a separate compact revision, preserving v6 and its exports."""
from pathlib import Path

def run(context: str):
    root = Path(r'C:\project\solo_project\2026\Ping')
    source = (root/'tools/fusion/enclosure_usb_direct.py').read_text(encoding='utf-8')
    replacements = [
        ("OUT=ROOT+r'\\hardware\\shibasai2026\\enclosure'", "OUT=ROOT+r'\\hardware\\shibasai2026\\enclosure\\compact-v8'"),
        ("TITLE='中央S3_104303_USB直結_v6'", "TITLE='中央S3_104303_小型_USB直結_v8'"),
        ("('box_w',160", "('box_w',110"), ("('box_d',140", "('box_d',100"), ("('box_h',42", "('box_h',37"),
        ("('pcb_y',35", "('pcb_y',19"), ("('usb_center_y',58.73", "('usb_center_y',42.73"),
        ("centres=[(8,8),(152,8),(8,132),(152,132)]", "centres=[(7,6),(103,6),(7,94),(103,94)]"),
        ("centres,3,39,10", "centres,3,34,7"),
        ("x,y,2.5,10,32", "x,y,2.5,10,27"),
        ("[(4.5,35),(76.5,35),(4.5,83.8),(76.5,83.8)]", "[(4.5,19),(76.5,19),(4.5,67.8),(76.5,67.8)]"),
        ("x,34.7,1.5,50.6", "x,18.7,1.5,50.6"),
        ("[(18,33.2),(60,33.2),(18,85.3),(60,85.3)]", "[(18,17.2),(60,17.2),(18,69.3),(60,69.3)]"),
        ("[(12.1,30.8),(76.9,30.8),(12.1,89.2),(76.9,89.2)]", "[(12.1,14.8),(76.9,14.8),(12.1,73.2),(76.9,73.2)]"),
        ("[('LEFT',30,'mic_mount_TRIAL'),('POWER',80,'dc_mount'),('RIGHT',130,'mic_mount_TRIAL')]", "[('LEFT',25,'mic_mount_TRIAL'),('POWER',55,'dc_mount'),('RIGHT',85,'mic_mount_TRIAL')]"),
        ("diam,137.6,2.4", "diam,97.6,2.4"),
        ("[(24,105),(110,108)]", "[(89,31),(89,55)]"),
        ("0,0,160,140,0,3", "0,0,110,100,0,3"),
        ("pose(assembly,(4.5,85,11))", "pose(assembly,(4.5,69,11))"),
        ("return (4.5+x,85-y,z)", "return (4.5+x,69-y,z)"),
        ("(4.5+x,85-y,3.8+.8*index)", "(4.5+x,69-y,3.8+.8*index)"),
        ("'F19',30,-.8", "'F19',25,-.8"), ("'F26',30,.8", "'F26',25,.8"),
        ("'B19',130,-.8", "'B19',85,-.8"), ("'B26',130,.8", "'B26',85,.8"),
        ("'I12',80,-.8", "'I12',55,-.8"), ("'NT2',80,.8", "'NT2',55,.8"),
        ("(route_x,96,9),(route_x,100,height),(portx+dx,120,height),(portx+dx,131,21)", "(route_x,78,9),(route_x,80,height),(portx+dx,82,height),(portx+dx,83,21)"),
        ("-15,52.73,18.23", "-15,36.73,18.23"),
        ("pose(occ(lid),(0,0,42))", "pose(occ(lid),(0,0,37))"),
        ("pose(occ(bar),(4.1,27.2,12.8));pose(bar2,(84.9,92.8,12.8),True)", "pose(occ(bar),(4.1,11.2,12.8));pose(bar2,(84.9,76.8,12.8),True)"),
        ("[[4.5,35,11],[84.5,85,12.6]]", "[[4.5,19,11],[84.5,69,12.6]]"),
        ("[58.73,25.95]", "[42.73,25.95]"),
    ]
    for old,new in replacements:
        assert old in source, old
        source=source.replace(old,new)
    # Hide sketches before capture, including any imported construction items.
    source=source.replace("    cam=app.activeViewport.camera;cam.eye=", "    for c in [d.rootComponent]+[o.component for o in d.rootComponent.allOccurrences]:\n        for sk in c.sketches:sk.isLightBulbOn=False\n        c.isOriginFolderLightBulbOn=False\n    cam=app.activeViewport.camera;cam.isSmoothTransition=False;cam.eye=",1)
    out=root/'hardware/shibasai2026/enclosure/compact-v8'
    out.mkdir(exist_ok=True)
    ns={}
    exec(compile(source,'compact_v8_generated','exec'),ns)
    ns['run'](context)
