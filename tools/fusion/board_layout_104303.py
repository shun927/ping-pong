"""AZ0526 assembly proposal. Grid connectivity follows Akizuki p4303.pdf.

Drawing millimetres approximate hole offsets; NOT a drilling/mounting template.
"""
from pathlib import Path
import json, csv, math
from collections import defaultdict
from xml.sax.saxutils import escape

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'hardware/shibasai2026/assembly'
YS={r:11.03+i*2.54 for i,r in enumerate('JIHGF')}
YS.update({r:28.81+i*2.54 for i,r in enumerate('EDCBA')})
YS.update(NT=3.10,PT=5.64,NB=44.18,PB=46.72)
COLOR={'P':'#ce4535','G':'#263544','LS':'#1479b7','RS':'#8053aa','LP':'#dd8a14','RP':'#dd8a14','LR':'#148975','RR':'#148975','RAW':'#9d5e32'}

def split(p):
    return ''.join(c for c in p if c.isalpha()),int(''.join(c for c in p if c.isdigit()))
def xy(p):
    r,c=split(p);return 3.20+(c-1)*2.54,YS[r]
def group(p):
    r,c=split(p)
    return r if len(r)==2 else ('U' if r in 'FGHIJ' else 'L')+str(c)
PADS={f'{r}{c}' for r in YS for c in range(1,31)}
PINS={}
def pin(p,net,label):
    assert p in PADS and p not in PINS
    PINS[p]=(net,label)

for r,labels in [('G',['5V NC','GND','3V3 NC','D10 NC','D9 NC','D8 NC','D7 NC']),('C',['D0 NC','D1 GPIO2','D2 NC','D3 GPIO4','D4 NC','D5 NC','D6 NC'])]:
    for c,label in zip(range(1,8),labels):
        net={'G2':'G','C2':'LS','C4':'RS'}.get(r+str(c),'NC_'+r+str(c))
        pin(r+str(c),net,label)
for row,name,sig,ret in [('G','U2','LS','LR'),('A','U3','RS','RR')]:
    for c,net,label in zip(range(23,27),['G','P',sig,ret],['GND','V+','In','Out']):
        pin(row+str(c),net,name+' '+label)
for p,n,l in [('I12','RAW','DC+'),('J12','RAW','F1 input'),('PT12','P','F1 output'),('NT2','G','DC-'),
               ('PT14','P','C1 +'),('NT14','G','C1 -'),('J15','P','R1 input'),('J19','LP','R1 output'),
               ('E15','P','R2 input'),('E19','RP','R2 output'),('F19','LP','Left LED+'),('F26','LR','Left return'),
               ('B19','RP','Right LED+'),('B26','RR','Right return')]:pin(p,n,l)

# Only these nine jumpers are added; all other connections are factory copper.
WIRES=[
 ('W1','PT15','J15',[]),
 ('W2','PT16','E15',[(xy('PT16')[0],24.9),(xy('E15')[0],24.9)]),
 ('W3','PT24','J24',[]),
 ('W4','PT27','E24',[(xy('PT27')[0],24.9),(xy('E24')[0],24.9)]),
 ('W5','NT3','J2',[(xy('NT3')[0],8.0),(xy('J2')[0],8.0)]),
 ('W6','NT23','J23',[]),
 ('W7','NT28','E23',[(xy('NT28')[0],26.2),(xy('E23')[0],26.2)]),
 ('W8','A2','F25',[(9.0,YS['A']),(9.0,25.0),(xy('F25')[0],25.0)]),
 ('W9','A4','E25',[(xy('A4')[0],42.8),(xy('E27')[0],42.8),(xy('E27')[0],26.3),(xy('E25')[0],26.3)])]

def boxes():
    x,y=xy('G1')
    result=[('S3',(x-2.88,y-1.28,21,17.8))]
    for row,name in [('G','U2'),('A','U3')]:
        x,y=xy(row+'23');result.append((name,(x-8.89,y-15.875,25.4,17.78)))
    for row,name in [('J','R1'),('E','R2')]:
        x,y=xy(row+'15');result.append((name,(x-.6,y-1.1,11.36,2.2)))
    result.extend([('C1',(xy('PT14')[0]-2.5,1.87,5,5)),('F1',(xy('PT12')[0]-1.55,4.38,3.1,7.9))])
    return result

def on(p,a,b):
    return min(a[0],b[0])-1e-6<=p[0]<=max(a[0],b[0])+1e-6 and min(a[1],b[1])-1e-6<=p[1]<=max(a[1],b[1])+1e-6 and abs((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))<1e-6

def validate():
    adj=defaultdict(set)
    bygroup=defaultdict(list)
    for p in PADS:bygroup[group(p)].append(p)
    for members in bygroup.values():
        for p in members[1:]:adj[p].add(members[0]);adj[members[0]].add(p)
    for name,a,b,route in WIRES:
        adj[a].add(b);adj[b].add(a)
        pts=[xy(a),*route,xy(b)]
        for s,t in zip(pts,pts[1:]):
            assert s[0]==t[0] or s[1]==t[1],(name,'nonorthogonal')
            for p in set(PINS)-{a,b}:
                assert not on(xy(p),s,t),(name,'passes solder joint',p)
    todo=set(PADS); nets=defaultdict(list)
    while todo:
        q=[next(iter(todo))];seen=set()
        while q:
            p=q.pop()
            if p in seen:continue
            seen.add(p);q.extend(adj[p]-seen)
        todo-=seen
        labels={PINS[p][0] for p in seen if p in PINS}
        assert len(labels)<=1,('Factory copper or jumper shorts nets',labels,seen)
        if labels:nets[next(iter(labels))].append(seen)
    for n,components in nets.items():assert len(components)==1,('Disconnected',n)
    env=boxes()
    for i,(n,(x,y,w,h)) in enumerate(env):
        assert x>=0 and y>=0 and x+w<=80 and y+h<=50,(n,'outside')
        for m,(a,b,c,d) in env[i+1:]:
            assert not(x<a+c and a<x+w and y<b+d and b<y+h),(n,m,'overlap')
    for name,box in env:
        if name not in ['U2','U3']:continue
        for p,(n,label) in PINS.items():
            if label.startswith(('R1','R2')):
                x,y=xy(p);a,b,w,h=box
                assert not(a<=x<=a+w and b<=y<=b+h),(name,p,'resistor lead under module')
    return {'board':'104303 AZ0526','revision':2,'factory_groups':len(bygroup),'holes_in_connectivity_model':len(PADS),
            'added_insulated_jumpers':len(WIRES),'net_connectivity':'PASS','2D_component_lead_overlap':'NONE',
            'route_through_other_solder_joint':'NONE','bottom_power_rails':'UNUSED',
            'scope':'Logical factory copper + nine jumpers, approximate 2D envelopes. Not physical fit, drilling template or electrical test.'}

def draw(back=False):
    s=['<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1100" viewBox="0 0 1440 1100">',
       '<rect width="1440" height="1100" fill="#fff"/><g font-family="Yu Gothic,Meiryo,sans-serif">']
    def text(x,y,t,size=20,color='#233544',anchor='start'):
        s.append(f'<text x="{x:.2f}" y="{y:.2f}" font-size="{size}" text-anchor="{anchor}" fill="{color}">{escape(t)}</text>')
    def pos(x,y):return 140+14*(80-x if back else x),180+14*y
    def line(points,color,width=3,halo=False,dash=False):
        pp=' '.join(f'{pos(x,y)[0]:.2f},{pos(x,y)[1]:.2f}' for x,y in points)
        if halo:s.append(f'<polyline points="{pp}" fill="none" stroke="white" stroke-width="{width+6}"/>')
        s.append(f'<polyline points="{pp}" fill="none" stroke="{color}" stroke-width="{width}"'+(' stroke-dasharray="6 5"' if dash else '')+'/>')
    def rect(x,y,w,h,fill,stroke='#83949b',dash=False):
        a,b=pos(x+w if back else x,y)
        s.append(f'<rect x="{a}" y="{b}" width="{w*14}" height="{h*14}" rx="5" fill="{fill}" stroke="{stroke}"'+(' stroke-dasharray="5 4"' if dash else '')+'/>')
    text(50,48,'104303 配置案：裏面の追加配線 9本' if back else '104303 配置案：部品面',30)
    text(50,86,'80×50mm / 2.54mmピッチ / 各列A〜EとF〜Jは別々の5穴グループ',21)
    text(50,119,'左右に裏返した裏面。上下は同じ。色線は被覆線、交差は接続しない。' if back else 'S3は中央の溝をまたぐ。5648は右に上下2枚。抵抗の脚はモジュール外へ。',20)
    text(50,150,'灰色＝工場配線。色点＝はんだ接点（部品下の点は裏側で接続）。電源レール下2本は未使用。',18)
    rect(0,0,80,50,'#faf7ec')
    for c in range(1,31):
        for rows in ['ABCDE','FGHIJ']:
            line([xy(rows[0]+str(c)),xy(rows[-1]+str(c))],'#d4d6cd',5)
    for r in ['NT','PT','NB','PB']:line([xy(r+'1'),xy(r+'30')],'#d4d6cd',5)
    for p in PADS:
        x,y=pos(*xy(p));s.append(f'<circle cx="{x}" cy="{y}" r="3" fill="#a4ab9e"/>')
    for c in range(1,31):
        x,y=pos(*xy('J'+str(c)));text(x,y-18,str(c),15,anchor='middle')
    for r in 'JIHGFEDCBA':
        _,y=pos(0,YS[r]);text(116,y+5,r,18);text(1280,y+5,r,18)
    for r,t in [('NT','GND'),('PT','+5V'),('NB','未使用 −'),('PB','未使用 ＋')]:
        _,y=pos(0,YS[r]);text(38,y+5,t,16)
    line([xy('NT1'),xy('NT30')],COLOR['G'],5)
    line([xy('PT1'),xy('PT30')],COLOR['P'],5)
    for name,(x,y,w,h) in boxes():
        if name in ['R1','R2','F1','C1']:continue
        rect(x,y,w,h,'none' if back else ('#e1ebf2' if name=='S3' else '#deeadf'),dash=back)
        if not back:
            a,b=pos(x+w/2,y+h/2-1);text(a,b,name+' XIAO S3' if name=='S3' else name+' / 5648',22,anchor='middle')
            text(a,b+30,'USB ←' if name=='S3' else 'JP3：下の4穴を使用',17,anchor='middle')
    if not back:
        for row,name in [('J','R1 220Ω'),('E','R2 220Ω')]:
            a,b=xy(row+'15');c,_=xy(row+'19')
            line([(a,b),(c,b)],'#7d7157',3);rect(a+2.54,b-1.1,5.08,2.2,'#ebd8b4')
            x,y=pos((a+c)/2,b-2);text(x,y,name,16,anchor='middle')
        line([xy('J12'),xy('PT12')],'#8a795d',3)
        x,y=xy('PT12');rect(x-1.3,8,2.6,2,'#e7d4b6');a,b=pos(x+2,9);text(a,b,'F1',16)
        x,y=xy('PT14');rect(x-3.15,.95,6.3,6.3,'#d8e0e5');a,b=pos(x,4);text(a,b,'C1',16,anchor='middle')
        a,b=pos(x+4,4);text(a,b,'−上 / ＋下',14)
    else:
        for name,a,b,route in WIRES:
            net=PINS[a][0] if a in PINS else ('P' if a.startswith('PT') else 'G' if a.startswith('NT') else PINS['C2' if name=='W8' else 'C4'][0])
            line([xy(a),*route,xy(b)],COLOR[net],3,halo=True)
            mid=route[0] if route else ((xy(a)[0]+xy(b)[0])/2,(xy(a)[1]+xy(b)[1])/2)
            x,y=pos(*mid);text(x+6,y-7,name,15,COLOR[net])
    # Added jumper ends may share a factory strip, not an identical drilled hole.
    endpoints=dict(PINS)
    for name,a,b,route in WIRES:
        net='LS' if name=='W8' else 'RS' if name=='W9' else 'P' if name in ['W1','W2','W3','W4'] else 'G'
        endpoints.setdefault(a,(net,name));endpoints.setdefault(b,(net,name))
    for p,(net,label) in endpoints.items():
        x,y=pos(*xy(p));color=COLOR.get(net,'white')
        s.append(f'<circle cx="{x}" cy="{y}" r="6" fill="{color}" stroke="#fff"/>')
        if net.startswith('NC_'):text(x,y+4,'×',14,'#ad3e32',anchor='middle')
    for row in ['G','A']:
        for c,t in zip(range(23,27),['GND','V+','In','Out']):
            x,y=pos(*xy(row+str(c)));text(x,y-10,t,12,anchor='middle')
    if not back:
        for p,t in [('I12','DC＋'),('NT2','DC−'),('F19','左LED＋'),('F26','左戻り'),('B19','右LED＋'),('B26','右戻り')]:
            x,y=pos(*xy(p));text(x+10,y+19,t,15)
    text(50,936,'接続：外部5V → 220Ω → LED＋ ／ LED− → Out。白い「−」端子はOutと同じ。',21)
    text(50,975,'S3はUSB給電。5V・3V3の端子グループへ外部電源をつながない。下の2本の電源レールは未使用。',19,'#ad3e32')
    text(50,1013,'はんだ面は裏側だけ。モジュールはソケットで浮かせ、下の配線・部品裏面を接触させない。',19)
    text(50,1050,'穴の接続・2D外形は検査済み。実機未検証。図の外周余白・取付穴は寸法取りに使わない。',18)
    text(50,1080,'出典：秋月104303 / p4303.pdf・Adafruit 5648公式CAD・Seeed XIAO　2026-10-15',16)
    s.append('</g></svg>');return '\n'.join(s)

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    report=validate()
    for name,back in [('component-side',False),('solder-side',True)]:
        (OUT/(name+'.svg')).write_text(draw(back),encoding='utf-8')
    (OUT/'validation.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    with (OUT/'jumper-list.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f);w.writerow(['Wire','From (component view)','To (component view)'])
        w.writerows((name,a,b) for name,a,b,_ in WIRES)
    with (OUT/'pad-list.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f);w.writerow(['Pad (component view)','Factory copper group','Net','Role'])
        w.writerows((p,group(p),n,l) for p,(n,l) in PINS.items())
    print(json.dumps(report))

if __name__=='__main__':main()
