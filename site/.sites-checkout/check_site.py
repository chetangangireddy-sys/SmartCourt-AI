from pathlib import Path
from html.parser import HTMLParser
import json
root=Path('public');bad=[]
class Links(HTMLParser):
 def handle_starttag(self,tag,attrs):
  for key,val in attrs:
   if key in ('src','href') and val and val.startswith('/'):
    if val.rstrip('/') in ['','/app','/prototype']:continue
    p=root/val.lstrip('/')
    if p.is_dir():p=p/'index.html'
    if not p.exists():bad.append(str(p))
for p in root.rglob('*.html'):Links().feed(p.read_text())
assert not bad,bad
r=json.loads((root/'downloads/thetis-results.json').read_text())
m=json.loads((root/'downloads/thetis-manifest.json').read_text())
pred=json.loads((root/'downloads/thetis-predictions.json').read_text())
train={x['participant'] for x in m if x['split']=='train'}
test={x['participant'] for x in m if x['split']=='test'}
assert train.isdisjoint(test)
assert len(pred)==r['test_clips']==48
assert sum(x['actual']==x['predicted'] for x in pred)/len(pred)==r['accuracy']
assert r['accuracy']==.1875
assert len(r['classes'])==12
assert len(m)==168
print('All local page assets resolve. Participant split and published model metrics match the prediction records.')
