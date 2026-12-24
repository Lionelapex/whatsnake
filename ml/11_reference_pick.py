"""Rank candidates with a trained head and draw contact sheets; then, given picks, save the final photos.
  11_reference_pick.py WORKDIR sheet BACKBONE SIZE HEAD.pt
  11_reference_pick.py WORKDIR save reference_picks.json          picks.json: {"species id": "photo id" or null}"""
import sys,json,io,urllib.request
from common import *
from PIL import ImageDraw,ImageOps
W,mode=sys.argv[1:3]; SP={s['id']:s for s in json.load(open(HERE+'/../data/species.json'))}
if mode=='sheet':
    B,S,H=sys.argv[3],int(sys.argv[4]),sys.argv[5]; f=pd.read_parquet(W+'/meta/refcand.parquet'); f['photo']=f.photo.astype(str); f['path']=[f'{W}/img/{p}.jpg' for p in f.photo]; f=f[[os.path.exists(p) for p in f.path]].reset_index(drop=True)
    torch.set_num_threads(1); net=backbone(B,W).eval(); h=torch.load(f'{W}/{H}'); P=[]
    with torch.inference_mode(),torch.autocast('cpu',torch.bfloat16):
        for x in torch.utils.data.DataLoader(Eval(f.path,S),64): P.append(torch.softmax((net.embedding(x).float()@h['weight'].T+h['bias'])/h['T'],1).numpy())
    P=np.concatenate(P); f['conf']=[P[i,IDX[s]] if s in IDX else P[i,[IDX[c] for c in CLASSES if c.isdigit() or c=='group:other-snake']].sum()*.5 for i,s in enumerate(f.sp)]
    f=f.sort_values(['sp','conf'],ascending=[True,False]); f['rank']=f.groupby('sp').cumcount(); f.to_parquet(W+'/meta/refranked.parquet')
    ids=[i for i in SP if (f.sp==i).any()]; print('no candidate:',[SP[i]['scientificName'] for i in SP if i not in ids]); os.makedirs(W+'/sheets',exist_ok=True); N=6; C=230
    for k in range(0,len(ids),8):
        sh=Image.new('RGB',(N*C+170,8*(C-40)),'white'); d=ImageDraw.Draw(sh)
        for r,i in enumerate(ids[k:k+8]):
            d.text((4,r*(C-40)+70),f"{i}\n{SP[i]['scientificName']}\n{SP[i]['commonName']}",fill='black')
            for q in f[(f.sp==i)&(f['rank']<N)].itertuples():
                im=Image.open(q.path).convert('RGB'); im.thumbnail((C-4,C-44)); sh.paste(im,(170+q.rank*C,r*(C-40))); d.text((172+q.rank*C,r*(C-40)+2),f'{q.rank} {q.conf:.2f}',fill='yellow',stroke_width=2,stroke_fill='black')
        sh.save(f'{W}/sheets/{k//8:02d}.jpg',quality=85)
else:
    f=pd.read_parquet(W+'/meta/refranked.parquet'); picks=json.load(open(sys.argv[3])); out={}; dst=HERE+'/../public/species'; os.makedirs(dst,exist_ok=True)
    for i in SP:
        if not picks.get(i): continue
        q=f[f.photo==picks[i]].iloc[0]; im=None
        for size in('large','medium'):
            try: im=ImageOps.exif_transpose(Image.open(io.BytesIO(urllib.request.urlopen(f'https://inaturalist-open-data.s3.amazonaws.com/photos/{q.photo}/{size}.{q.ext}',timeout=60).read()))).convert('RGB'); break
            except Exception as e: print(i,size,e)
        if im is None: continue
        im.thumbnail((640,640),Image.LANCZOS); im.save(f'{dst}/{i}.webp',quality=80,method=6)
        lic={'CC0':'CC0 1.0','CC-BY':'CC BY 4.0'}[q.lic]
        out[i]=dict(file=f'species/{i}.webp',credit=f'iNaturalist observer {q.observer}',license=lic,sourceUrl=f'https://www.inaturalist.org/photos/{q.photo}',changes='resized')
    json.dump(out,open(HERE+'/../data/reference-photos.json','w'),indent=1); print(len(out),'saved; missing',[SP[i]['scientificName'] for i in SP if i not in out])
