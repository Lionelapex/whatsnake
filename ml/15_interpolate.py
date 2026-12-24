"""Blend the fine-tuned weights with the starting model (backbone + linear head) and compare on val only.
HEAD.pt can also be NAME.pt, an earlier finished result: then the blend is with that model. Classes it did not know are filled in as in 07_finetune.py.
Usage: 15_interpolate.py WORKDIR BACKBONE SIZE CKPT HEAD.pt OUT  -> saves the best blend as WORKDIR/OUT.pt"""
import sys,importlib
from common import *; from metrics import basic,fit_T,nll
ft=importlib.import_module('07_finetune'); W,B,S,ck,hd,out=sys.argv[1:7]; S=int(S); torch.set_num_threads(3)
if __name__=='__main__':
    f=table(W); net=ft.Net(backbone(B,W,size=S),len(CLASSES)); h=torch.load(f'{W}/{hd}')
    if 'ema' in h:
        q=h['ema']; k=len(q['head.bias']); e=net.head.state_dict()
        for n in('weight','bias'): e[n][:k]=q['head.'+n]; e[n][k:]=q['head.'+n].mean(0); q['head.'+n]=e[n]
        net.load_state_dict(q)
    else: net.head.weight.data.copy_(h['weight']/h['T']); net.head.bias.data.copy_(h['bias']/h['T'])
    a={k:v.clone() for k,v in net.state_dict().items()}; b=torch.load(f'{W}/{ck}.pt')['ema']; best=None
    for t in (1.,.8,.6):
        s={k:(a[k]*(1-t)+b[k]*t if a[k].is_floating_point() else b[k]) for k in b}; net.load_state_dict(s); z,y=ft.evaluate(net,f,S,'cpu'); T=fit_T(z,y); n=nll(z,y,T); m=basic(z/T,y)
        print('fine-tuned share',t,'nll',round(n,4),{k:round(float(v),4) for k,v in m.items()},flush=True)
        if best is None or n<best[0]: best=(n,t,s)
        else: break
    torch.save({'ema':best[2],'share':best[1]},f'{W}/{out}.pt'); print('best share',best[1])
