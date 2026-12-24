import os, json, io, random, numpy as np, pandas as pd, torch
from PIL import Image, ImageFilter
HERE=os.path.dirname(os.path.abspath(__file__))
MEAN=(0.5191,0.5306,0.4877); STD=(0.2316,0.2304,0.2588)   # rgb stats the iNat21 backbones were trained with
CLASSES=[c['id'] for c in json.load(open(HERE+'/classes.json'))]; IDX={c:i for i,c in enumerate(CLASSES)}
def table(W):
    f=pd.read_parquet(W+'/meta/clean.parquet'); f['path']=[f'{W}/img/{p}.jpg' for p in f.photo]
    f['y']=[IDX.get(c,-1) for c in f.cls]; return f
def centre(im,s):
    m=min(im.size); l,t=(im.width-m)//2,(im.height-m)//2
    return im.resize((s,s),Image.BILINEAR,box=(l,t,l+m,t+m))
def tens(im):
    x=torch.from_numpy(np.asarray(im).copy()).permute(2,0,1).float()/255
    return (x-torch.tensor(MEAN)[:,None,None])/torch.tensor(STD)[:,None,None]
def backbone(name,W,weights=True,size=None):
    """name: a birder model name; its iNat21 checkpoint is expected in W/weights/<name>.pt"""
    import birder
    n,_=birder.load_pretrained_model(name,dst=f'{W}/weights/{name}.pt',inference=False); n.reset_classifier(0)
    if size and size!=n.size[0]: n.adjust_size((size,size))   # train or run at another picture size than the starting model
    return n
class Eval(torch.utils.data.Dataset):
    def __init__(s,paths,size): s.p=list(paths); s.s=size
    def __len__(s): return len(s.p)
    def __getitem__(s,i): return tens(centre(Image.open(s.p[i]).convert('RGB'),s.s))
class Aug(torch.utils.data.Dataset):
    """Random framing, flip, small rotation, light/colour changes, blur and JPEG damage: what phone photos look like."""
    def __init__(s,paths,ys,size,smin=0.35): s.p=list(paths); s.y=list(ys); s.s=size; s.m=smin
    def __len__(s): return len(s.p)
    def __getitem__(s,i):
        from torchvision import transforms as T
        from torchvision.transforms import functional as F
        im=Image.open(s.p[i]).convert('RGB')
        if random.random()<.25: im=im.rotate(random.uniform(-25,25),Image.BILINEAR,expand=False)
        m=min(im.size)
        if random.random()<.25: im=F.center_crop(im,m)
        t,l,h,w=T.RandomResizedCrop.get_params(im,(s.m,1.),(.8,1.25)); im=im.resize((s.s,s.s),Image.BILINEAR,box=(l,t,l+w,t+h))
        if random.random()<.5: im=im.transpose(Image.FLIP_LEFT_RIGHT)
        if random.random()<.1: im=im.transpose(random.choice([Image.ROTATE_90,Image.ROTATE_270]))
        im=T.ColorJitter(.35,.35,.3,.04)(im)
        if random.random()<.12: im=im.filter(ImageFilter.GaussianBlur(random.uniform(.5,1.6)))
        if random.random()<.12:
            b=io.BytesIO(); im.save(b,'JPEG',quality=random.randint(25,70)); im=Image.open(b).convert('RGB')
        return tens(im),s.y[i],i
