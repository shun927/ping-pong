"""Read-only extraction of primary seller specs for a parts-selection review."""
import urllib.request, re, html, json, sys
from html.parser import HTMLParser

class Links(HTMLParser):
    def __init__(self):
        super().__init__();self.pdf=[]
    def handle_starttag(self,tag,attrs):
        for key,val in attrs:
            if key=='href' and val and '.pdf' in val.lower(): self.pdf.append(val)

for code in (sys.argv[1:] or ['105054','106910','107964','103946','108888','113835']):
    url=f'https://akizukidenshi.com/catalog/g/g{code}/'
    raw=urllib.request.urlopen(url,timeout=20).read().decode('utf-8')
    parser=Links();parser.feed(raw)
    plain=re.sub(r'\s+',' ',re.sub('<[^>]+>',' ',html.unescape(raw)))
    start=plain.find('販売コード');spec=plain.find('■主な仕様')
    print(json.dumps({'code':code,'info':plain[start:start+330],
                      'spec':plain[spec:spec+330] if spec>=0 else '',
                      'pdf_links':parser.pdf},ensure_ascii=False))
