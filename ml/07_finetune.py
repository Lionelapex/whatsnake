"""Fine-tune a backbone. Usage: 07_finetune.py WORKDIR BACKBONE SIZE EPOCHS OUT [--freeze K] [--lr 1e-4] [--teacher logits.npz]
Checkpoints (EMA weights) to WORKDIR/OUT.pt every ~600 steps and resumes from there."""
import argparse,time,math,copy
from common import *; from metrics import basic,fit_T,nll
import torch.nn as nn,torch.nn.functional as F
a=argparse.ArgumentParser(); a.add_argument('W');a.add_argument('B');a.add_argument('S',type=int);a.add_argument('E',type=float);a.add_argument('out')
a.add_argument('--freeze',type=int,default=0);a.add_argument('--lr',type=float,default=1e-4);a.add_argument('--decay',type=float,default=.75);a.add_argument('--bs',type=int,default=48)
a.add_argument('--teacher');a.add_argument('--head');a.add_argument('--init');a.add_argument('--threads',type=int,default=3);a.add_argument('--device',default='auto',help='auto, cpu, cuda (also what ROCm builds of PyTorch use) or mps');a.add_argument('--workers',type=int,default=1);a.add_argument('--save',type=int,default=600,help='save a checkpoint every this many steps');a.add_argument('--smooth',type=float,default=.05);a.add_argument('--eval-size',type=int);a.add_argument('--smin',type=float,default=.35)
class Net(nn.Module):
    def __init__(s,b,n): super().__init__(); s.b=b; s.head=nn.Linear(b.embedding_size,n)
    def forward(s,x): return s.head(s.b.embedding(x))
def layers(b):
    """ordered list of parameter groups, input side first"""
    L=[]
    for n,m in b.named_children():
        if n in('body','stages','encoder'):
            for x in m.children():
                ch=list(x.children()); L+= [[c] for c in ch] if len(ch)>1 and isinstance(x,nn.Sequential) else [[x]]
        else: L.append([m])
    seen=set(); G=[]
    own=[p for p in b.parameters(recurse=False)]
    if own: G.append(own); seen|={id(p) for p in own}
    for ms in L:
        ps=[p for m in ms for p in m.parameters() if id(p) not in seen]; seen|={id(p) for p in ps}
        if ps: G.append(ps)
    assert len(seen)==len(list(b.parameters())); return G
AMP={'cuda':torch.float16,'cpu':torch.bfloat16}   # fp16 on GPUs: RX 6000 cards have no fast bf16
def amp(dev): return torch.autocast(dev,AMP.get(dev,torch.float16),enabled=dev in AMP)
def evaluate(net,f,S,dev,split='val'):
    net.eval(); g=f[f.split==split]; Z=[]
    with torch.inference_mode(),amp(dev):
        for x in torch.utils.data.DataLoader(Eval(g.path,S),64,num_workers=1): x=x.to(memory_format=torch.channels_last) if 'resnet' in type(net.b).__name__ else x; Z.append(net(x.to(dev)).float().cpu().numpy())
    return np.concatenate(Z),g.y.to_numpy()
if __name__=='__main__':
    a=a.parse_args(); torch.set_num_threads(a.threads); torch.manual_seed(1); random.seed(1); W=a.W; f=table(W); tr=f[f.split=='train'].reset_index(drop=True); dev=a.device if a.device!='auto' else 'cuda' if torch.cuda.is_available() else 'mps' if torch.backends.mps.is_available() else 'cpu'; print('device',dev); S2=a.eval_size or a.S
    net=Net(backbone(a.B,W,size=a.S),len(CLASSES)); 
    if a.init:   # new classes sit at the end of classes.json: keep the old answers, start the new ones from the average
        q=torch.load(f'{W}/{a.init}.pt',map_location='cpu')['ema']; k=len(q['head.bias']); h=net.head.state_dict()
        for n in('weight','bias'): h[n][:k]=q['head.'+n]; h[n][k:]=q['head.'+n].mean(0); q['head.'+n]=h[n]
        net.load_state_dict(q); print('start from',a.init,k,'classes, now',len(CLASSES))
    if a.head: h=torch.load(f'{W}/{a.head}'); net.head.weight.data.copy_(h['weight']/h['T']); net.head.bias.data.copy_(h['bias']/h['T'])
    G=layers(net.b); print('groups',len(G))
    opt=[]
    for i,ps in enumerate(G):
        if i<a.freeze: [p.requires_grad_(False) for p in ps]; continue
        s=a.decay**((len(G)-1-i)/max(1,(len(G)-1)/8))
        opt+= [{'params':[p for p in ps if p.ndim>1],'s':s,'weight_decay':.03},{'params':[p for p in ps if p.ndim<=1],'s':s,'weight_decay':0}]
    opt.append({'params':net.head.parameters(),'s':3,'weight_decay':.03}); opt=[g for g in opt if g['params']]
    if 'resnet' in a.B: net.to(memory_format=torch.channels_last)
    net.to(dev); o=torch.optim.AdamW(opt,lr=a.lr); ema=copy.deepcopy(net).eval(); [p.requires_grad_(False) for p in ema.parameters()]
    n=np.bincount(tr.y,minlength=len(CLASSES)); w=n[tr.y]**-.4
    T=None; sc=torch.amp.GradScaler(dev,enabled=dev=='cuda')
    if a.teacher: d=np.load(f'{W}/{a.teacher}'); ix={p:i for i,p in enumerate(d['photo'])}; T=torch.from_numpy(d['p'][[ix[p] for p in tr.photo]].astype('float32'))
    N=int(a.E*len(tr)//a.bs); step=0; ck=f'{W}/{a.out}.pt'
    if os.path.exists(ck): c=torch.load(ck,map_location=dev); net.load_state_dict(c['net']); ema.load_state_dict(c['ema']); o.load_state_dict(c['opt']); step=c['step']; print('resume',step)
    if step>=N>0: print('DONE, this training had already finished'); raise SystemExit
    smp=torch.utils.data.WeightedRandomSampler(torch.tensor(w),(N-step)*a.bs,replacement=True,generator=torch.Generator().manual_seed(100+step))
    dl=torch.utils.data.DataLoader(Aug(tr.path,tr.y,a.S,a.smin),a.bs,sampler=smp,num_workers=a.workers,pin_memory=dev=='cuda',drop_last=True,prefetch_factor=6 if a.workers else None)
    t=time.time(); L=[]
    def mode():
        net.train()
        for m in net.modules():
            if isinstance(m,nn.BatchNorm2d): m.eval()
    mode()
    for x,y,i in dl:
        lr=a.lr*(min(1,(step+1)/200))*(.5+.5*math.cos(math.pi*step/N)) + 1e-7
        for g in o.param_groups: g['lr']=lr*g['s']
        if net.b.__class__.__name__.lower().startswith('resnet'): x=x.to(memory_format=torch.channels_last)
        with amp(dev): z=net(x.to(dev)).float()
        y=y.to(dev); l=F.cross_entropy(z,y,label_smoothing=a.smooth)
        if T is not None: l=.4*l+.6*F.kl_div(F.log_softmax(z,1),T[i].to(dev),reduction='batchmean')
        o.zero_grad(); sc.scale(l).backward(); sc.unscale_(o); nn.utils.clip_grad_norm_(net.parameters(),2.); sc.step(o); sc.update(); step+=1; L.append(l.item())
        dk=min(.998,(1+step)/(10+step))
        with torch.no_grad():
            for p,q in zip(ema.parameters(),net.parameters()): p.lerp_(q,1-dk)
        if step%50==0: print(step,N,round(np.mean(L[-50:]),3),f'{50*a.bs/(time.time()-t):.1f} img/s',flush=True); t=time.time()
        if step%a.save==0 or step==N:
            torch.save({'net':net.state_dict(),'ema':ema.state_dict(),'opt':o.state_dict(),'step':step,'args':vars(a)},ck+'.t'); os.replace(ck+'.t',ck)
        if step%1200==0 or step==N:
            z,yy=evaluate(ema,f,S2,dev); TT=fit_T(z,yy); m=basic(z/TT,yy); print('VAL',step,'T',round(TT,2),'nll',round(nll(z,yy,TT),4),{k:round(float(v),4) for k,v in m.items()},flush=True); mode(); t=time.time()
    print('DONE')
