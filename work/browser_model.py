import sys,json,csv
from pathlib import Path
import numpy as np
from sklearn.metrics import accuracy_score,f1_score,confusion_matrix
sys.path.insert(0,'SmartCourt_v2')
from strokes import body,standard_scores
from network import logits_numpy
root=Path('site/.sites-checkout/public/model-v2')
with np.load(root/'shot_cnn.npz') as f:old=dict(f)
with np.load(root/'phase_cnn.npz') as f:new=dict(f)
labels=json.loads((root/'labels.json').read_text())
rows=json.loads((root/'../model-v2/results.json').read_text())
records=[];truth=[];pred=[]
for row in json.loads(Path('work/manifest.json').read_text()):
 if row['split']!='test':continue
 with np.load(Path('work/features')/(Path(row['filename']).stem+'.npz')) as f:pose=f['pose']
 x,s,_,coverage=body(pose)
 scores=.5*standard_scores(logits_numpy(old,x))+.5*standard_scores(logits_numpy(new,s))
 target=labels.index(row['label']);guess=int(scores.argmax())
 truth.append(target);pred.append(guess)
 records.append(dict(file=row['filename'],player=row['player'],actual=row['label'],predicted=labels[guess],coverage=coverage))
data=dict(name='Browser pose CNN ensemble',accuracy=accuracy_score(truth,pred),macro_f1=f1_score(truth,pred,average='macro'),correct=int(np.sum(np.array(truth)==pred)),total=len(truth),confusion_matrix=confusion_matrix(truth,pred).tolist(),predictions=records,scope='Repeated THETIS benchmark. Equal blend selected from existing validation trials. Uses pose CNNs only; the full v2 benchmark includes a video-motion classifier.')
(root/'browser-results.json').write_text(json.dumps(data))
print({k:data[k] for k in ['accuracy','macro_f1','correct','total']})
sample=next(Path('work/features').glob('p2_foreflat_s1.npz'))
with np.load(sample) as f:(root/'sample-pose.json').write_text(json.dumps(f['pose'].tolist()))
