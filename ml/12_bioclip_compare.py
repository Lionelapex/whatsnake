"""Comparison only: BioCLIP 2 zero-shot vs our model on the same fixed random subset of test photos (snakes on our list). Nothing is tuned on it.
Usage: 12_bioclip_compare.py WORKDIR PRED_NAME [N]   (weights in WORKDIR/weights/bioclip2, pip install open_clip_torch)"""
import sys,json,open_clip
from common import *; from metrics import *
W,NAME=sys.argv[1:3]; N=int(sys.argv[3]) if len(sys.argv)>3 else 800; torch.set_num_threads(3)
f=table(W); g=f[(f.split=='test')&f.cls.str.isdigit()].sort_values('photo').sample(N,random_state=11).reset_index(drop=True); y=g.y.to_numpy(); cache=f'{W}/bioclip_{N}.npz'
SP={s['id']:s for s in json.load(open(HERE+'/../data/species.json'))}; ids=[i for i,c in enumerate(CLASSES) if c.isdigit()]
if not os.path.exists(cache):
    m,_,pre=open_clip.create_model_and_transforms('local-dir:'+W+'/weights/bioclip2'); tok=open_clip.get_tokenizer('local-dir:'+W+'/weights/bioclip2'); m.eval()
    with torch.inference_mode():
        T=0
        for t in ('a photo of Animalia Chordata Squamata {f} {s} with common name {c}.','a photo of {s}.','a photo of {c}.','{s}'):
            z=m.encode_text(tok([t.format(f=SP[CLASSES[i]]['family'],s=SP[CLASSES[i]]['scientificName'],c=SP[CLASSES[i]]['commonName']) for i in ids])); T=T+z/z.norm(dim=-1,keepdim=True)
        T=T/T.norm(dim=-1,keepdim=True); Z=[]
        class D(torch.utils.data.Dataset):
            def __len__(s): return len(g)
            def __getitem__(s,i): return pre(Image.open(g.path[i]).convert('RGB'))
        for x in torch.utils.data.DataLoader(D(),16):
            with torch.autocast('cpu',torch.bfloat16): v=m.encode_image(x).float()
            Z.append((v/v.norm(dim=-1,keepdim=True)@T.T*float(m.logit_scale.exp())).numpy()); print(len(Z)*16,flush=True)
    np.savez(cache,z=np.concatenate(Z),photo=g.photo.to_numpy(dtype='U20'))
d=np.load(cache); assert (d['photo']==g.photo.to_numpy()).all(); ids=ids[:d['z'].shape[1]]   # snakes added to the list later sit at the end
zb=np.full((N,len(CLASSES)),-1e9); zb[:,ids]=d['z']
q=np.load(f'{W}/pred_{NAME}.npz'); ix={p:i for i,p in enumerate(q['photo'])}; zo=q['z'][[ix[p] for p in g.photo]]; zr=np.full_like(zo,-1e9); zr[:,ids]=zo[:,ids]
R={}
for n,z in (('BioCLIP 2 zero-shot (snake names only)',zb),('ours, all classes',zo),('ours, limited to the same snakes',zr)):
    b=basic(z,y); R[n]={k:round(float(b[k]),3) for k in('top1','top3','macro','danger_top_not_dangerous')}
R['photos']=N; R['dangerous photos']=int(DANGER[y].sum()); print(json.dumps(R,indent=1)); json.dump(R,open(f'{W}/bioclip_result_{NAME}.json','w'),indent=1)
