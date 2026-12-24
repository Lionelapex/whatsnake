"""Cache frozen-backbone embeddings. Usage: 05_embed.py WORKDIR BACKBONE SIZE [flip]"""
import sys,torch,numpy as np,time
from common import *
W,B,S=sys.argv[1],sys.argv[2],int(sys.argv[3]); torch.set_num_threads(3)
if __name__=='__main__':
    f=table(W); f=f.drop_duplicates('photo'); old=None; fn=f'{W}/emb_{B}_{S}.npz'
    if os.path.exists(fn): old=np.load(fn); f=f[~f.photo.isin(old['photo'])]   # only embed photos not cached yet
    net=backbone(B,W).eval(); cl='resnet' in B; net=net.to(memory_format=torch.channels_last) if cl else net; out=[]; t=time.time()
    dl=torch.utils.data.DataLoader(Eval(f.path,S),64,num_workers=1)
    with torch.inference_mode(),torch.autocast('cpu',torch.bfloat16):
        for i,x in enumerate(dl):
            x=x.to(memory_format=torch.channels_last) if cl else x; out.append(net.embedding(x).float().numpy().astype('float16'))
            if i%40==0: print(i*64,len(f),round(time.time()-t),flush=True)
    e=np.concatenate(out); ph=f.photo.astype(str).to_numpy(dtype='U20')
    if old is not None: e=np.concatenate([old['e'],e]); ph=np.concatenate([old['photo'],ph])
    np.savez(fn,e=e,photo=ph); print('DONE')
