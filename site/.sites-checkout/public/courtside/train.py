"""Fit a portable RBF stroke classifier. Tune only on validation players."""
import json
from pathlib import Path
import numpy as np
from scipy.spatial.distance import cdist
from scipy.linalg import solve
from sklearn.metrics import f1_score
root=Path('site/.sites-checkout/public/courtside')
root.mkdir(exist_ok=True)
rows=json.loads(Path('work/manifest.json').read_text())
labels=json.loads(Path('SmartCourt_v2/model/labels.json').read_text())
joints=[1,2,3,4,5,6,13,14,15,16,17,18]
def desc(p):
    p=p.astype(float)
    # Hip-centered world estimates plus image-plane motion relative to the hips.
    p=p[:,:,:5]-p[:,[13,14],:5].mean(1,keepdims=True)
    p=p[:,joints]
    s=p.reshape(8,3,12,5).mean(1)
    return np.r_[s.ravel(),np.diff(s,axis=0).ravel()]
def data(sub):
    return np.stack([desc(np.load(Path('work/features')/(Path(r['filename']).stem+'.npz'))['pose']) for r in sub]),np.array([labels.index(r['label']) for r in sub])
train,val,test=([r for r in rows if r['split']==k] for k in ['train','validation','test'])
x,y=data(train);v,z=data(val)
mean=x.mean(0);scale=x.std(0).clip(.045);x=(x-mean)/scale;v=(v-mean)/scale
# Retain the leading train-only singular vectors for inexpensive tablet inference.
u,sv,vt=np.linalg.svd(x,full_matrices=False);proj=vt[:80].T;ref=x@proj
d=cdist(ref,ref,'sqeuclidean');den=float(np.median(d)); dv=cdist(v@proj,ref,'sqeuclidean')/den
best=-1
for g in [.5,1.5,3]:
    k=np.exp(-g*d/den)
    for reg in [.025,.15]:
        a=solve(k+reg*np.eye(len(k)),np.eye(12)[y],assume_a='pos')
        score=f1_score(z,(np.exp(-g*dv)@a).argmax(1),average='macro')
        if score>best: best,gamma,coef=score,g,a.copy()
t,yt=data(test);scores=np.exp(-gamma*cdist(((t-mean)/scale)@proj,ref,'sqeuclidean')/den)@coef
pred=scores.argmax(1)
weights=dict(mean=mean,scale=scale,projection=proj,refs=ref,coef=coef)
with open(root/'weights.bin','wb') as f:
    for arr in weights.values(): f.write(arr.astype('<f4').tobytes())
info=dict(labels=labels,joints=joints,shapes={k:list(a.shape) for k,a in weights.items()},gamma=gamma,den=den,correct=int((pred==yt).sum()),n=len(yt),macro_f1=float(f1_score(yt,pred,average='macro')),validation_f1=best)
(root/'model.json').write_text(json.dumps(info))
print(info,flush=True)
samples=[]
for slug,stem in [('flat','p2_foreflat_s1'),('kick','p2_serkick_s1')]:
    matches=[i for i,r in enumerate(test) if Path(r['filename']).stem==stem]
    if not matches: continue
    i=matches[0];pose=np.load(Path('work/features')/(stem+'.npz'))['pose']
    samples.append(dict(id=slug,stem=stem,label=labels[yt[i]],expected=labels[pred[i]],pose=pose.round(5).tolist()))
(root/'samples.json').write_text(json.dumps(samples,separators=(',',':')))
i=int(np.flatnonzero(pred!=yt)[0]);stem=Path(test[i]['filename']).stem
pose=np.load(Path('work/features')/(stem+'.npz'))['pose']
samples.append(dict(id='review',stem=stem,label=labels[yt[i]],expected=labels[pred[i]],pose=pose.round(5).tolist()))
(root/'samples.json').write_text(json.dumps(samples,separators=(',',':')))
