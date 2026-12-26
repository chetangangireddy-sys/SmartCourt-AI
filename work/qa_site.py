from pathlib import Path
from html.parser import HTMLParser
import json
root=Path('site/.sites-checkout/public')
bad=[]
class Check(HTMLParser):
 def handle_starttag(self,tag,attrs):
  for key,value in attrs:
   if key in ['href','src'] and value and value.startswith('/') and not value.startswith('//'):
    path=root/value[1:].split('#')[0]
    if value.split('#')[0] in ['/','/app','/prototype']:continue
    if path.is_dir():path/='index.html'
    if not path.exists():bad.append(str(path))
for name in ['evidence/index.html','model-v2/index.html','presentation/index.html']:
 Check().feed((root/name).read_text())
assert not bad,bad
r=json.loads((root/'model-v2/browser-results.json').read_text())
assert r['total']==len(r['predictions'])==360
assert sum(x['actual']==x['predicted'] for x in r['predictions'])==r['correct']==243
r=json.loads((root/'model-v2/results.json').read_text())
assert r['test_v2']['correct']==265
assert not set(r['split']['train']['players'])&set(r['split']['test']['players'])
assert 240*.2*19.99*12==11514.24
print('Linked assets, benchmark records, split and finance arithmetic passed')
