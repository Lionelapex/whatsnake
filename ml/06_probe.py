"""Linear head on cached embeddings. Usage: 06_probe.py WORKDIR emb_x.npz [emb_y.npz ...]. Selects on val; the test set is never touched here."""
import sys,torch,numpy as np
from common import *; from metrics import basic,fit_T,softmax,nll
torch.set_num_threads(3); W=sys.argv[1]; f=table(W)
for fn in sys.argv[2:]:
    d=np.load(f'{W}/{fn}'); ix={p:i for i,p in enumerate(d['photo'])}; g=f[f.photo.isin(ix)]; E=torch.from_numpy(d['e'][[ix[p] for p in g.photo]]).float()
    y=torch.tensor(g.y.to_numpy()); tr=torch.tensor((g.split=='train').to_numpy()); va=torch.tensor((g.split=='val').to_numpy())
    mu,sd=E[tr].mean(0),E[tr].std(); X=(E-mu)/sd; n=torch.bincount(y[tr],minlength=len(CLASSES)).float().clamp(min=1); w=n**-.5; w=w/(w*n).sum()*n.sum()
    best=None
    for wd in (3e-4,1e-3,3e-3,1e-2,3e-2):
        torch.manual_seed(0); h=torch.nn.Linear(X.shape[1],len(CLASSES)); torch.nn.init.zeros_(h.weight); torch.nn.init.zeros_(h.bias)
        ep=25; o=torch.optim.AdamW(h.parameters(),lr=1.5e-3,weight_decay=0); idx=tr.nonzero()[:,0]; st=ep*(len(idx)//512); sch=torch.optim.lr_scheduler.CosineAnnealingLR(o,st)
        for e in range(ep):
            q=idx[torch.randperm(len(idx))]
            for k in range(len(idx)//512):
                b=q[k*512:k*512+512]; l=torch.nn.functional.cross_entropy(h(X[b]),y[b],weight=w)+wd*h.weight.pow(2).sum()*.1; o.zero_grad(); l.backward(); o.step(); sch.step()
        with torch.no_grad(): z=h(X[va]).numpy()
        yv=y[va].numpy(); T=fit_T(z,yv); m=basic(z/T,yv); m['nll']=nll(z,yv,T); print(fn,wd,{k:round(float(v),4) for k,v in m.items()},flush=True)
        if best is None or m['nll']<best[0]: best=(m['nll'],h,T)
    h=best[1]
    with torch.no_grad(): Wt=h.weight/sd; bb=h.bias-(h.weight*(mu/sd)).sum(1); torch.save({'weight':Wt.clone(),'bias':bb.clone(),'T':best[2]},f'{W}/head_{fn[4:-4]}.pt')
