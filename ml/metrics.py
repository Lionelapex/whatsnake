import json,os,numpy as np
from common import CLASSES,HERE
D={s['id']:s['danger'] for s in json.load(open(HERE+'/../data/species.json'))}
_missing=[c for c in CLASSES if c.isdigit() and c not in D]
if _missing: raise SystemExit(f'data/species.json has no entry (danger level) for these class ids: {_missing}')
SNAKE=np.array([c.isdigit() or c=='group:other-snake' for c in CLASSES])
DANGER=np.array([D.get(c) in('deadly','dangerous') for c in CLASSES]); DEADLY=np.array([D.get(c)=='deadly' for c in CLASSES])
def softmax(z): z=z-z.max(1,keepdims=True); e=np.exp(z); return e/e.sum(1,keepdims=True)
def nll(z,y,T): p=softmax(z/T); return -np.log(p[np.arange(len(y)),y]+1e-12).mean()
def fit_T(z,y): g=np.linspace(.3,3,136); return float(g[np.argmin([nll(z,y,t) for t in g])])
def ece(p,y,n=15):
    c=p.max(1); ok=p.argmax(1)==y; b=np.minimum((c*n).astype(int),n-1)
    return float(sum((b==i).mean()*abs(c[b==i].mean()-ok[b==i].mean()) for i in range(n) if (b==i).any()))
def basic(z,y):
    o=np.argsort(-z,1); t1=o[:,0]==y; t3=(o[:,:3]==y[:,None]).any(1)
    sn=SNAKE[y]; mac=np.mean([t1[y==k].mean() for k in np.unique(y)]); macs=np.mean([t1[y==k].mean() for k in np.unique(y) if SNAKE[k]])
    dg=DANGER[y]; p=softmax(z)
    return dict(n=len(y),top1=t1.mean(),top3=t3.mean(),snake_top1=t1[sn].mean(),snake_top3=t3[sn].mean(),macro=mac,macro_snake=macs,
      danger_top_not_dangerous=(~DANGER[o[:,0]])[dg].mean(),danger_sum_lt5=(p[:,DANGER].sum(1)<.05)[dg].mean())
