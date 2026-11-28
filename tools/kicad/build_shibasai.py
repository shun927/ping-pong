"""Editable KiCad 10 assembly project for an existing AZ0526, NOT fab data.
Run with KiCad's bundled Python (pcbnew). Inputs remain the reviewed 104303 map.
"""
from pathlib import Path
import sys, json, uuid, math, importlib.util, shutil, hashlib
import pcbnew as pcb

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'hardware/shibasai2026/kicad'
NAME='shibasai_104303'
SPEC=importlib.util.spec_from_file_location('reviewed',ROOT/'tools/fusion/board_layout_104303.py')
MAP=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(MAP)
MAP.validate()
NS=uuid.UUID('5c6c0210-b73a-4345-888c-39ef0614d16a')
def uid(s):return str(uuid.uuid5(NS,s))
def q(s):return json.dumps(str(s),ensure_ascii=False)
def eff(n=1.27,extra=''):return f'(effects (font (size {n} {n})) {extra})'
NET={'P':'+5V_LED','G':'GND','RAW':'+5V_IN','LS':'LEFT_IN','RS':'RIGHT_IN','LP':'LEFT_LED+','RP':'RIGHT_LED+','LR':'LEFT_RETURN','RR':'RIGHT_RETURN'}
ROOT_UUID=uid('sheet')
SYMS={};INST=[];FPDATA={}
PARTS={
    'U1':('Seeed Studio','XIAO ESP32S3','https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/'),
    'U2':('Adafruit','5648','https://www.adafruit.com/product/5648'),
    'U3':('Adafruit','5648','https://www.adafruit.com/product/5648'),
    'R1':('FAITHFUL LINK','CF25J220RB','https://akizukidenshi.com/catalog/g/g125221/'),
    'R2':('FAITHFUL LINK','CF25J220RB','https://akizukidenshi.com/catalog/g/g125221/'),
    'C1':('Rubycon','16PX47MEFC5X11','https://akizukidenshi.com/catalog/g/g110270/'),
    'F1':('Bourns','MF-R050','https://akizukidenshi.com/catalog/g/g112628/'),
}

def symbol_def(name,pins,box=None,kind='box',jumper=False):
    # Pin coordinates use native symbol Y-up coordinates.
    head=f'(symbol {q(name)} (pin_names (offset 1.016)'+(' (hide yes)' if kind in ['c','led','wire'] else '')+') (in_bom yes) (on_board yes)'
    if jumper:head+=' (duplicate_pin_numbers_are_jumpers no) (jumper_pin_groups ("1" "2"))'
    head+=f'(property "Reference" "U" (at 0 20 0) {eff()}) (property "Value" {q(name)} (at 0 -20 0) {eff()})'
    if box:
        x1,y1,x2,y2=box
        shape=f'(rectangle (start {x1} {y1}) (end {x2} {y2}) (stroke (width .254) (type default)) (fill (type background)))'
    elif kind=='r':
        shape='(rectangle (start -2.54 1.016) (end 2.54 -1.016) (stroke (width .254) (type default)) (fill (type none)))'
    elif kind=='c':
        shape='(polyline (pts (xy -2.54 1.016) (xy 2.54 1.016)) (stroke (width .3) (type default)) (fill (type none))) (polyline (pts (xy -2.54 -1.016) (xy 2.54 -1.016)) (stroke (width .3) (type default)) (fill (type none))) (text "+" (at -3.81 2.54 0) (effects (font (size 1.27 1.27))))'
    elif kind=='led':
        shape='(polyline (pts (xy -2.54 2.54) (xy 2.54 2.54) (xy 0 -2.54) (xy -2.54 2.54)) (stroke (width .254) (type default)) (fill (type none))) (polyline (pts (xy -2.54 -2.54) (xy 2.54 -2.54)) (stroke (width .254) (type default)) (fill (type none)))'
    elif kind=='wire':shape='(polyline (pts (xy -2.54 0) (xy 2.54 0)) (stroke (width .4) (type default)) (fill (type none)))'
    else:shape='(polyline (pts (xy -1.27 0) (xy 1.27 0)) (stroke (width .254) (type default)) (fill (type none)))'
    body=f'(symbol {q(name+"_0_1")} {shape})'
    pp=[]
    for number,label,x,y,angle,ptype,length in pins:
        pp.append(f'(pin {ptype} line (at {x} {y} {angle}) (length {length}) (name {q(label)} {eff(1.016)}) (number {q(number)} {eff(1.016)}))')
    result=head+body+f'(symbol {q(name+"_1_1")} '+''.join(pp)+'))'
    SYMS[name]=(result,pins)

def definitions():
    unused=[('14','5V_USB'),('12','3V3'),('1','D0'),('3','D2'),('5','D4'),('6','D5'),('7','D6'),('8','D7'),('9','D8'),('10','D9'),('11','D10')]
    pins=[(n,l,-17.78,12.7-i*2.54,0,'passive',5.08) for i,(n,l) in enumerate(unused)]
    pins += [('2','D1_GPIO2',17.78,7.62,180,'output',5.08),('4','D3_GPIO4',17.78,-7.62,180,'output',5.08),('13','GND',0,-22.86,90,'power_in',5.08)]
    symbol_def('XIAO_ESP32S3_USB',pins,(-12.7,17.78,12.7,-17.78))
    symbol_def('Adafruit_5648_JP3',[('1','GND',-15.24,-5.08,0,'power_in',5.08),('2','V+',-15.24,5.08,0,'power_in',5.08),('3','In',-15.24,0,0,'input',5.08),('4','Out_SWITCHED',15.24,0,180,'passive',5.08)],(-10.16,10.16,10.16,-10.16))
    passive=[('1','~',-5.08,0,0,'passive',2.54),('2','~',5.08,0,180,'passive',2.54)]
    symbol_def('R',passive,kind='r');symbol_def('PTC',passive,kind='r')
    symbol_def('C_Polarized',[('1','+',0,5.08,270,'passive',4.064),('2','-',0,-5.08,90,'passive',4.064)],kind='c')
    symbol_def('WirePair',[('1','+',-5.08,1.27,0,'passive',3.81),('2','-',-5.08,-1.27,0,'passive',3.81)],(-1.27,3.81,1.27,-3.81))
    symbol_def('LED_External',[('1','K',0,-5.08,90,'passive',2.54),('2','A',0,5.08,270,'passive',2.54)],kind='led')
    symbol_def('Power_Source',[('1','~',0,0,90,'power_out',0)],kind='wire')
    symbol_def('Insulated_Wire',[('1','~',-5.08,0,0,'passive',2.54),('2','~',5.08,0,180,'passive',2.54)],kind='wire',jumper=True)

def add(ref,kind,value,x,y,nets,foot='',on=True):
    inst={'ref':ref,'kind':kind,'value':value,'x':x,'y':y,'nets':nets,'foot':foot,'uuid':uid('symbol/'+ref),'on':on}
    INST.append(inst);return inst

def schematic():
    definitions()
    a=add('U1','XIAO_ESP32S3_USB','XIAO ESP32S3 / USB power',60.96,93.98,{'13':'GND','2':'LEFT_IN','4':'RIGHT_IN'},'XIAO_ESP32S3')
    add('U2','Adafruit_5648_JP3','5648 LEFT',139.7,81.28,{'1':'GND','2':'+5V_LED','3':'LEFT_IN','4':'LEFT_RETURN'},'5648_LEFT')
    add('U3','Adafruit_5648_JP3','5648 RIGHT',139.7,119.38,{'1':'GND','2':'+5V_LED','3':'RIGHT_IN','4':'RIGHT_RETURN'},'5648_RIGHT')
    add('J1','WirePair','DC 5V / center +',27.94,29.21,{'1':'+5V_IN','2':'GND'},'DC_FLYING_LEADS')
    add('F1','PTC','MF-R050',66.04,27.94,{'1':'+5V_IN','2':'+5V_LED'},'PTC_MF_R050')
    add('C1','C_Polarized','16PX47MEFC5X11 / 47uF 16V',104.14,30.48,{'1':'+5V_LED','2':'GND'},'Cbulk')
    add('#FLG01','Power_Source','5V from adapter',132.08,27.94,{'1':'+5V_LED'},on=False)
    add('#FLG02','Power_Source','COMMON GND',132.08,40.64,{'1':'GND'},on=False)
    for n,y in [(1,66.04),(2,104.14)]:add('R'+str(n),'R','CF25J220RB / 220R',177.8,y,{'1':'+5V_LED','2':'LEFT_LED+' if n==1 else 'RIGHT_LED+'},'R'+str(n)+'_220R')
    for n,y,side in [(2,80.01,'LEFT'),(3,118.11,'RIGHT')]:
        add('J'+str(n),'WirePair','TO '+side+' LED',215.9,y,{'1':side+'_LED+','2':side+'_RETURN'},side+'_FLYING_LEADS')
        add('D'+str(n-1),'LED_External',side+' LED 114742',254,y,{'1':side+'_RETURN','2':side+'_LED+'},on=False)
    for i,(name,start,end,_) in enumerate(MAP.WIRES):
        net=NET['LS' if name=='W8' else 'RS' if name=='W9' else 'P' if name in ['W1','W2','W3','W4'] else 'G']
        add(name,'Insulated_Wire',start+' -> '+end,25.4+i*27.94,154.94,{'1':net,'2':net},'WIRE_'+name)
    lib=''.join(v[0].replace('(symbol '+q(k),'(symbol '+q('Shibasai:'+k),1) for k,v in SYMS.items())
    items=[];pinpos={}
    for inst in INST:
        ref=inst['ref'];k=inst['kind'];x=inst['x'];y=inst['y'];u=inst['uuid']
        by=17.78 if k.startswith('XIAO') else 10.16 if k.startswith('Adafruit') else 0
        ry=y-by-3.81 if by else y-4.0
        vy=y+by+3.81 if by else y+5.08
        if k.startswith('XIAO'):ry=y-27.94;vy=y-24.13
        # Connector labels to right keep text away from its two left leads.
        rx=x;vx=x;justify=''
        if k=='WirePair':rx=x+5.08;vx=x+5.08;ry=y-1.27;vy=y+1.27;justify='(justify left)'
        if k in ['C_Polarized','LED_External']:
            rx=vx=x+7.62;ry=y-1.27;vy=y+1.27;justify='(justify left)'
        flags='(in_bom no) (on_board no)' if not inst['on'] else '(in_bom yes) (on_board yes)'
        s=f'(symbol (lib_id {q("Shibasai:"+k)}) (at {x} {y} 0) (unit 1) {flags} (dnp no) (uuid {u})'
        hide=' hide' if k=='Power_Source' else ''
        s+=f'(property "Reference" {q(ref)} (at {rx} {ry} 0) {eff(1.27,justify+hide)})'
        s+=f'(property "Value" {q(inst["value"])} (at {vx} {vy} 0) {eff(1.016,justify+hide)})'
        s+=f'(property "Footprint" {q("Shibasai:"+inst["foot"] if inst["foot"] else "")} (at {x} {y} 0) (effects (font (size 1.27 1.27)) hide))'
        if ref in PARTS:
            for key,value in zip(['Manufacturer','MPN','Datasheet'],PARTS[ref]):
                s+=f'(property {q(key)} {q(value)} (at {x} {y} 0) (effects (font (size 1.27 1.27)) hide))'
        done=set()
        for n,label,px,py,ang,typ,length in SYMS[k][1]:
            if n not in done:s+=f'(pin {q(n)} (uuid {uid(ref+"/pin/"+n)}))';done.add(n)
            pinpos[(ref,n,px)]=(round(x+px,4),round(y-py,4),ang)
        s+=f'(instances (project {q(NAME)} (path "/{ROOT_UUID}" (reference {q(ref)}) (unit 1)))))'
        items.append(s)
    def wire(a,b):items.append(f'(wire (pts (xy {a[0]} {a[1]}) (xy {b[0]} {b[1]})) (stroke (width 0) (type default)) (uuid {uid("wire/"+str(a)+str(b))}))')
    def label(net,p):items.append(f'(label {q(net)} (at {p[0]} {p[1]} 0) {eff(1.016,"(justify left bottom)")} (uuid {uid("label/"+net+str(p))}))')
    for inst in INST:
        k=inst['kind'];ref=inst['ref'];seen=set()
        for n,_,px,py,ang,_,_ in SYMS[k][1]:
            x,y,_=pinpos[(ref,n,px)]
            if n not in inst['nets']:
                items.append(f'(no_connect (at {x} {y}) (uuid {uid("NC/"+ref+n)}))');continue
            if k=='Insulated_Wire' and n=='2':continue
            seen.add(n)
            net=inst['nets'][n]
            # Most connections are short named stubs. Same labels are real nets.
            end=(round(x-7.62,4),y) if ang==0 else (round(x+7.62,4),y) if ang==180 else (x,round(y+7.62,4)) if ang==90 else (x,round(y-7.62,4))
            if k=='Power_Source':end=(x+7.62,y)
            wire((x,y),end);label(net,end)
    def note(t,x,y,size=1.27):items.append(f'(text {q(t)} (at {x} {y} 0) {eff(size,"(justify left)")} (uuid {uid("text/"+t)}))')
    note('SHIBASAI 2026 / CENTRAL S3 + TWO LIGHTS',15.24,15.24,2.0)
    note('104303 / AZ0526 assembly. NOT a new manufactured PCB.',15.24,20.32)
    note('USB powers U1 only. External 5V and USB 5V MUST NOT be joined.',15.24,50.8)
    note('U2/U3: 10k pulldown + 2.2uF already fitted. OUT is NOT permanent GND.',15.24,55.88)
    note('OFF-BOARD LEDs',238.76,60.96,1.27)
    note('W1-W9 = insulated soldered jumpers (KiCad 10 internal jumper connectivity)',15.24,144.78)
    note('Pin 1/2 of J1-J3 are logical wire assignments, NOT a verified panel connector pinout.',15.24,185.42,1.016)
    note('Official XIAO / 5648 STEP; passives rebuilt from selected part dimensions. Verify actual fit.',15.24,190.5,1.016)
    text=f'(kicad_sch (version 20251024) (generator "shibasai_builder") (uuid {ROOT_UUID}) (paper "A4") (title_block (title "Shibasai 2026 - AZ0526 assembly") (date "2026-10-15") (rev "K3") (comment 1 "Existing universal board; no Gerber order")) (lib_symbols {lib}) '+''.join(items)+')'
    (OUT/(NAME+'.kicad_sch')).write_text(text,encoding='utf-8')
    libplain=''.join(v[0] for v in SYMS.values())
    (OUT/'Shibasai.kicad_sym').write_text('(kicad_symbol_lib (version 20251024) (generator "shibasai_builder") '+libplain+')',encoding='utf-8')

def vector(x,y):return pcb.VECTOR2I(pcb.FromMM(x),pcb.FromMM(y))

def vrml_model(name,boxes,wires=None):
    # KiCad VRML units are 0.1 inch = 2.54 mm. Y is flipped from PCB view.
    txt=['#VRML V2.0 utf8']
    for x,y,z,w,h,d,color in boxes:
        txt.append(f'Transform {{ translation {x/2.54} {-y/2.54} {z/2.54} children [ Shape {{ appearance Appearance {{ material Material {{ diffuseColor {color} }} }} geometry Box {{ size {w/2.54} {h/2.54} {d/2.54} }} }} ] }}')
    (OUT/'models'/f'{name}.wrl').write_text('\n'.join(txt),encoding='utf-8')

def selected_part_models():
    """Official modules plus dimensional models for the actual selected passives."""
    for name in ['xiao','5648']:
        shutil.copy2(ROOT/'hardware/library/vendor/normalized'/f'{name}.step',OUT/'models'/f'{name}-official.step')
    base=Path(r'C:/Program Files/KiCad/10.0/share/kicad/3dmodels')
    for n in [4,7]:
        for series,part in [('Connector_PinSocket_2.54mm','PinSocket'),('Connector_PinHeader_2.54mm','PinHeader')]:
            src=base/(series+'.3dshapes')/f'{part}_1x{n:02}_P2.54mm_Vertical.step'
            shutil.copy2(src,OUT/'models'/src.name)
    # VRML dimensions are mm / 2.54, matching KiCad's legacy WRL convention.
    def mesh_cylinder(r,h,color):
        # KiCad's importer reliably supports IndexedFaceSet, not all VRML primitives.
        pts=[];faces=[];segments=40
        for y in [-h/2,h/2]:
            for i in range(segments):
                t=2*math.pi*i/segments;pts.append((r*math.cos(t)/2.54,y/2.54,r*math.sin(t)/2.54))
        for i in range(segments):
            j=(i+1)%segments;faces.extend([f'{i} {j} {j+segments} -1',f'{i} {j+segments} {i+segments} -1'])
        faces.extend([' '.join(str(i) for i in range(segments-1,-1,-1))+' -1',' '.join(str(i) for i in range(segments,2*segments))+' -1'])
        coords=', '.join(' '.join(str(v) for v in p) for p in pts)
        return f'Shape {{ appearance Appearance {{ material Material {{ diffuseColor {color} }} }} geometry IndexedFaceSet {{ solid FALSE coord Coordinate {{ point [ {coords} ] }} coordIndex [ '+', '.join(faces)+' ] } }'
    def cyl(pos,r,h,color,axis='z'):
        rotation={'x':'0 0 1 1.570796327','y':'0 0 1 0','z':'1 0 0 1.570796327'}[axis]
        x,y,z=[v/2.54 for v in pos]
        return f'Transform {{ translation {x} {y} {z} rotation {rotation} children [ '+mesh_cylinder(r,h,color)+' ] }'
    def lead(a,b,r=.255):
        mid=[(x+y)/2 for x,y in zip(a,b)];d=[y-x for x,y in zip(a,b)];length=math.sqrt(sum(x*x for x in d))
        axis=[d[2],0,-d[0]];norm=math.sqrt(sum(x*x for x in axis));angle=math.acos(max(-1,min(1,d[1]/length)))
        if norm<1e-8:axis=[1,0,0]
        else:axis=[x/norm for x in axis]
        x,y,z=[v/2.54 for v in mid]
        return f'Transform {{ translation {x} {y} {z} rotation {axis[0]} {axis[1]} {axis[2]} {angle} children [ '+mesh_cylinder(r,length,'.75 .75 .78')+' ] }'
    def write(name,parts):(OUT/'models'/f'{name}.wrl').write_text('#VRML V2.0 utf8\n'+'\n'.join(parts),encoding='utf-8')
    # CF25J220RB: 6.3 x 2.3 body, mounting pitch 10.16 after forming leads.
    parts=[cyl((0,0,1.7),1.15,6.3,'.72 .58 .34','x')]
    for x,color in [(-2.1,'.85 .05 .03'),(-1.15,'.85 .05 .03'),(-.2,'.4 .16 .04'),(2.1,'.7 .55 .15')]:parts.append(cyl((x,0,1.7),1.17,.4,color,'x'))
    for side in [-1,1]:
        parts.extend([lead((side*3.15,0,1.7),(side*5.08,0,1.7)),lead((side*5.08,0,1.7),(side*5.08,0,-2.8))])
    write('CF25J220RB',parts)
    # Rubycon 16PX47MEFC5X11: D5 x H11, natural lead pitch 2.0.
    # Lead forming to the 2.54 rail spacing is explicitly shown below the can.
    parts=[cyl((0,0,6.1),2.5,11,'.07 .10 .16'),cyl((0,0,11.62),2.22,.05,'.65 .67 .69')]
    # Negative stripe is on the +Y side: NT14, the upper GND rail.
    parts.append(cyl((0,2.25,6.1),.32,10.9,'.7 .7 .7'))
    for sign in [-1,1]:parts.extend([lead((0,sign*1.0,.6),(0,sign*1.27,.1),.25),lead((0,sign*1.27,.1),(0,sign*1.27,-2.8),.25)])
    write('16PX47MEFC5X11',parts)
    # MF-R050 maximum outline 7.9 x 3.1, 5.1 lead pitch, bent to 5.39.
    parts=[cyl((0,0,8),3.95,3.1,'.65 .42 .08','x')]
    for sign in [-1,1]:parts.extend([lead((0,sign*2.55,5),(0,sign*2.695,1)),lead((0,sign*2.695,1),(0,sign*2.695,-2.8))])
    write('MF-R050',parts)

def pcb_board():
    board=pcb.BOARD();board.GetDesignSettings().SetBoardThickness(pcb.FromMM(1.6))
    # Determine the final net for every factory strip from the reviewed mapping.
    groupnet={}
    for pad,(net,_) in MAP.PINS.items():
        if net in NET:groupnet[MAP.group(pad)]=NET[net]
    for ident,a,b,_ in MAP.WIRES:
        net=NET['LS' if ident=='W8' else 'RS' if ident=='W9' else 'P' if ident in ['W1','W2','W3','W4'] else 'G']
        for p in [a,b]:groupnet[MAP.group(p)]=net
    for r,nums in [('G',[14,13,12,11,10,9,8]),('C',list(range(1,8)))]:
        for c,num in zip(range(1,8),nums):
            code=r+str(c)
            if MAP.PINS[code][0].startswith('NC_'):
                label=next(p[1] for p in SYMS['XIAO_ESP32S3_USB'][1] if p[0]==str(num))
                groupnet[MAP.group(code)]='unconnected-(U1-'+label+'-Pad'+str(num)+')'
    for code in MAP.PADS:groupnet.setdefault(MAP.group(code),'FACTORY_UNUSED_'+MAP.group(code))
    # Local schematic labels have a leading '/' in KiCad's root sheet netlist.
    groupnet={k:('/'+v if v in NET.values() else v) for k,v in groupnet.items()}
    netcodes={n:pcb.NETINFO_ITEM(board,n) for n in sorted(set(groupnet.values()))}
    for n in netcodes.values():board.Add(n)
    occupied={};fps={};fp_orig={}
    board_offset=(100,80)
    def abspos(x,y):return vector(x+100,y+80)
    def line(a,b,layer,width=.15):
        s=pcb.PCB_SHAPE();s.SetShape(pcb.SHAPE_T_SEGMENT);s.SetStart(abspos(*a));s.SetEnd(abspos(*b));s.SetLayer(layer);s.SetWidth(pcb.FromMM(width));board.Add(s)
    def txt(text,x,y,layer=pcb.Dwgs_User,size=1,angle=0):
        t=pcb.PCB_TEXT(board);t.SetText(text);t.SetPosition(abspos(x,y));t.SetLayer(layer);t.SetTextSize(vector(size,size));t.SetTextThickness(pcb.FromMM(.15));t.SetTextAngle(pcb.EDA_ANGLE(angle,pcb.DEGREES_T));board.Add(t)
    def newfp(ref,name,origin,body=None,model=None,board_only=False):
        f=pcb.FOOTPRINT(board);f.SetReference(ref);f.SetValue(name);f.SetFPID(pcb.LIB_ID('Shibasai',name));f.SetPosition(abspos(*origin))
        f.Reference().SetVisible(False);f.Value().SetVisible(False)
        if board_only:f.SetAttributes(pcb.FP_BOARD_ONLY|pcb.FP_EXCLUDE_FROM_BOM|pcb.FP_EXCLUDE_FROM_POS_FILES)
        else:f.SetAttributes(pcb.FP_THROUGH_HOLE)
        inst=next((i for i in INST if i['ref']==ref),None)
        if inst:
            f.SetValue(inst['value'])
            path=pcb.KIID_PATH();path.push_back(pcb.KIID(ROOT_UUID));path.push_back(pcb.KIID(inst['uuid']));f.SetPath(path)
        if ref in PARTS:
            for key,value in zip(['Manufacturer','MPN','Datasheet'],PARTS[ref]):
                field=pcb.PCB_FIELD(f,pcb.FIELD_T_USER,key);field.SetText(value);field.SetVisible(False);f.Add(field)
        board.Add(f);fps[ref]=f;fp_orig[ref]=origin
        if body:
            x,y,w,h=body
            for a,b in [((x,y),(x+w,y)),((x+w,y),(x+w,y+h)),((x+w,y+h),(x,y+h)),((x,y+h),(x,y))]:line(a,b,pcb.User_2,.18)
            # Raised modules intentionally cover existing carrier holes; their
            # outlines live on User.2, NOT a new-PCB placement courtyard.
            txt(ref+' '+name,x+w/2,y+h/2,pcb.User_2,.95)
        if model:
            m=pcb.FP_3DMODEL();m.m_Filename='${KIPRJMOD}/models/'+model+'.wrl';f.Models().push_back(m)
        return f
    def model_on(f,name,offset=(0,0,0),rotation=(0,0,0)):
        m=pcb.FP_3DMODEL();m.m_Filename='${KIPRJMOD}/models/'+name
        m.m_Offset.x,m.m_Offset.y,m.m_Offset.z=offset
        m.m_Rotation.x,m.m_Rotation.y,m.m_Rotation.z=rotation
        f.Models().push_back(m)
    def sockets(f,n,starts,origin):
        for x,y in starts:
            offset=(x-origin[0],-(y-origin[1]),0)
            model_on(f,f'PinSocket_1x{n:02}_P2.54mm_Vertical.step',offset,(0,0,-90))
            model_on(f,f'PinHeader_1x{n:02}_P2.54mm_Vertical.step',(offset[0],offset[1],11.04),(180,0,90))
    def pad(f,num,code,virtual=False):
        x,y=MAP.xy(code);p=pcb.PAD(f);p.SetNumber(str(num));p.SetShape(pcb.PAD_SHAPE_CIRCLE)
        p.SetAttribute(pcb.PAD_ATTRIB_SMD if virtual else pcb.PAD_ATTRIB_PTH)
        layers=pcb.LSET();layers.AddLayer(pcb.B_Cu)
        # KiCad normalizes through-hole pads to both outer copper layers.
        # Front annuli are a native pad-model artifact, not actual AZ0526 copper.
        if not virtual:layers.AddLayer(pcb.B_Mask);layers.AddLayer(pcb.F_Cu)
        p.SetLayerSet(layers);p.SetSize(vector(.5,.5) if virtual else vector(1.6,1.6))
        if not virtual:p.SetDrillSize(vector(.9,.9))
        p.SetPosition(abspos(x,y));f.Add(p);p.SetPosition(abspos(x,y))
        net=groupnet.get(MAP.group(code))
        if net:p.SetNet(netcodes[net])
        if not virtual:
            assert code not in occupied,(code,f.GetReference());occupied[code]=(f.GetReference(),str(num))
        return p
    # Native footprints at the actual board holes. No duplicate drilled pads.
    boxmap=dict(MAP.boxes())
    sx,sy=MAP.xy('G1');origin=(sx+7.62,sy+7.62)
    f=newfp('U1','XIAO_ESP32S3',origin,boxmap['S3'])
    model_on(f,'xiao-official.step',(0,0,11.04))
    sockets(f,7,[MAP.xy('G1'),MAP.xy('C1')],origin)
    for c,n in zip(range(1,8),[14,13,12,11,10,9,8]):pad(f,n,'G'+str(c))
    for c,n in zip(range(1,8),range(1,8)):pad(f,n,'C'+str(c))
    for ref,row,name in [('U2','G','5648_LEFT'),('U3','A','5648_RIGHT')]:
        x,y=MAP.xy(row+'23')
        f=newfp(ref,name,(x,y),boxmap[ref])
        model_on(f,'5648-official.step',(0,0,11.04))
        sockets(f,4,[(x,y)],(x,y))
        for c,n in zip(range(23,27),range(1,5)):pad(f,n,row+str(c))
    for ref,row in [('R1','J'),('R2','E')]:
        a,b=MAP.xy(row+'15'),MAP.xy(row+'19');origin=((a[0]+b[0])/2,a[1])
        f=newfp(ref,ref+'_220R',origin,boxmap[ref],'CF25J220RB');pad(f,1,row+'15');pad(f,2,row+'19')
    for ref,name,codes,body,model in [
        ('C1','Cbulk',['PT14','NT14'],boxmap['C1'],'capacitor'),
        ('F1','PTC_MF_R050',['J12','PT12'],boxmap['F1'],'ptc'),
        ('J1','DC_FLYING_LEADS',['I12','NT2'],None,None),
        ('J2','LEFT_FLYING_LEADS',['F19','F26'],None,None),
        ('J3','RIGHT_FLYING_LEADS',['B19','B26'],None,None)]:
        pts=[MAP.xy(p) for p in codes];origin=(sum(p[0] for p in pts)/2,sum(p[1] for p in pts)/2)
        if model=='capacitor':model='16PX47MEFC5X11'
        if model=='ptc':model='MF-R050'
        f=newfp(ref,name,origin,body,model)
        for n,code in enumerate(codes,1):pad(f,n,code)
    carrier=newfp('H0','AZ0526_UNUSED_HOLES',(0,0),board_only=True)
    for code in sorted(MAP.PADS):
        if code not in occupied:pad(carrier,code,code)
    # Existing copper is all on B.Cu. Never route jumpers as copper tracks.
    for col in range(1,31):
        for rows in ['ABCDE','FGHIJ']:
            for a,b in zip(rows,rows[1:]):
                track=pcb.PCB_TRACK(board);track.SetStart(abspos(*MAP.xy(a+str(col))));track.SetEnd(abspos(*MAP.xy(b+str(col))));track.SetWidth(pcb.FromMM(.8));track.SetLayer(pcb.B_Cu)
                net=groupnet.get(MAP.group(a+str(col)))
                if net:track.SetNet(netcodes[net])
                board.Add(track)
    for r in ['NT','PT','NB','PB']:
        for col in range(1,30):
            track=pcb.PCB_TRACK(board);track.SetStart(abspos(*MAP.xy(r+str(col))));track.SetEnd(abspos(*MAP.xy(r+str(col+1))));track.SetWidth(pcb.FromMM(.8));track.SetLayer(pcb.B_Cu)
            if r in groupnet:track.SetNet(netcodes[groupnet[r]])
            board.Add(track)
    # KiCad 10 genuine internal-jumper support models the wire, not a PCB short.
    for ident,a,b,route in MAP.WIRES:
        origin=MAP.xy(a);model='wire_'+ident
        pts=[origin,*route,MAP.xy(b)];boxes=[]
        for p0,p1 in zip(pts,pts[1:]):
            x=(p0[0]+p1[0])/2-origin[0];y=(p0[1]+p1[1])/2-origin[1]
            boxes.append((x,y,-3.2,max(abs(p1[0]-p0[0]),.7),max(abs(p1[1]-p0[1]),.7),.7,'0.7 0.12 0.08' if ident in ['W1','W2','W3','W4'] else '0.05 0.05 0.05' if ident in ['W5','W6','W7'] else '0.08 0.3 0.8'))
        vrml_model(model,boxes)
        f=newfp(ident,'WIRE_'+ident,origin,model=model)
        f.SetDuplicatePadNumbersAreJumpers(True)
        pad(f,1,a,True);pad(f,2,b,True)
        for aa,bb in zip(pts,pts[1:]):line(aa,bb,pcb.User_1,.3)
        p0=pts[1] if len(pts)>2 else ((pts[0][0]+pts[-1][0])/2,(pts[0][1]+pts[-1][1])/2)
        txt(ident,p0[0]+1,p0[1]+1,pcb.User_1,.9)
    for a,b in [((0,0),(80,0)),((80,0),(80,50)),((80,50),(0,50)),((0,50),(0,0))]:line(a,b,pcb.Edge_Cuts,.05)
    for x in [3.2,76.86]:
        p=pcb.PAD(carrier);p.SetAttribute(pcb.PAD_ATTRIB_NPTH);p.SetShape(pcb.PAD_SHAPE_CIRCLE);p.SetSize(vector(3.2,3.2));p.SetDrillSize(vector(3.2,3.2));p.SetLayerSet(pcb.LSET.AllCuMask());p.SetPosition(abspos(x,25));carrier.Add(p);p.SetPosition(abspos(x,25))
    for r in 'JIHGFEDCBA':txt(r,-2,MAP.YS[r],size=.9);txt(r,82,MAP.YS[r],size=.9)
    for c in range(1,31):txt(str(c),MAP.xy('J'+str(c))[0],9.0,size=.65)
    txt('104303 / AZ0526 - ASSEMBLY ONLY',40,-5,size=1.5)
    txt('B.Cu = factory copper  |  User.1 = 9 insulated wires',40,-2,size=1)
    txt('NO GERBER ORDER / hole offsets and 3D bodies are reference',40,54,size=1)
    for p,t in [('NT2','DC-'),('I12','DC+'),('F19','L+'),('F26','L-'),('B19','R+'),('B26','R-')]:
        x,y=MAP.xy(p);txt(t,x+1.3,y+1.2,size=.8)
    for ref,f in fps.items():
        # Export local footprints for editing without global library dependencies.
        pcb.PCB_IO_MGR.FindPlugin(pcb.PCB_IO_MGR.KICAD_SEXP).FootprintSave(str(OUT/'Shibasai.pretty'),f)
    pcb.SaveBoard(str(OUT/(NAME+'.kicad_pcb')),board)
    # The SWIG API does not wrap the jumper-group vector setter in KiCad 10.
    # Write the documented native field, then let KiCad parse/validate it.
    for path in [OUT/(NAME+'.kicad_pcb'),*(OUT/'Shibasai.pretty').glob('WIRE_*.kicad_mod')]:
        data=path.read_text(encoding='utf-8')
        data=data.replace('(duplicate_pad_numbers_are_jumpers yes)', '(duplicate_pad_numbers_are_jumpers no)\n(jumper_pad_groups ("1" "2"))')
        path.write_text(data,encoding='utf-8')
    (OUT/'assembly-map.json').write_text(json.dumps({'components':{ref:{'origin_board_mm':fp_orig[ref]} for ref in fps},'hole_owners':occupied,'factory_copper_layer':'B.Cu','jumpers_layer':'User.1','jumper_connectivity':'KiCad 10 explicit internal jumper group: pads 1 and 2','native_drilled_grid_holes':len(occupied),'scope':'Existing AZ0526 assembly, not fab data'},indent=2),encoding='utf-8')

def main():
    OUT.mkdir(parents=True,exist_ok=True);(OUT/'models').mkdir(exist_ok=True);(OUT/'Shibasai.pretty').mkdir(exist_ok=True);(OUT/'verification').mkdir(exist_ok=True)
    selected_part_models();schematic();pcb_board()
    (OUT/(NAME+'.kicad_pro')).write_text(json.dumps({'meta':{'filename':NAME+'.kicad_pro','version':3},'text_variables':{'ASSEMBLY_ONLY':'NOT FOR FABRICATION'}} ,indent=2),encoding='utf-8')
    (OUT/'sym-lib-table').write_text('(sym_lib_table (version 7) (lib (name "Shibasai") (type "KiCad") (uri "${KIPRJMOD}/Shibasai.kicad_sym") (options "") (descr "Project-local symbols")))',encoding='utf-8')
    (OUT/'fp-lib-table').write_text('(fp_lib_table (version 7) (lib (name "Shibasai") (type "KiCad") (uri "${KIPRJMOD}/Shibasai.pretty") (options "") (descr "Existing AZ0526 assembly footprints")))',encoding='utf-8')
    print(OUT)

if __name__=='__main__':main()
