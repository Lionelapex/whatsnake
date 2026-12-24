"""Download photos, keep a 352px-shorter-side JPEG copy, plus a perceptual hash. Usage: 03_download.py WORKDIR [photos.csv.gz]"""
import sys, os, io, time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
import pandas as pd, urllib.request, numpy as np
from PIL import Image, ImageOps
os.chdir(sys.argv[1]); os.makedirs('img',exist_ok=True)
def one(a):
    pid,url=a; out=f'img/{pid}.jpg'
    if os.path.exists(out): return pid,True
    for k in range(3):
        try:
            b=urllib.request.urlopen(url,timeout=30).read(); break
        except Exception as e:
            if '404' in str(e) or '403' in str(e): return pid,False
            time.sleep(1+k)
    else: return pid,False
    try:
        im=ImageOps.exif_transpose(Image.open(io.BytesIO(b))).convert('RGB')
        s=352/min(im.size)
        if s<1: im=im.resize((round(im.width*s),round(im.height*s)),Image.BICUBIC)
        if max(im.size)>3*min(im.size): return pid,False
        im.save(out+'.t','JPEG',quality=90); os.replace(out+'.t',out); return pid,True
    except Exception: return pid,False
def chunk(c):
    with ThreadPoolExecutor(24) as t: return list(t.map(one,c))
if __name__=='__main__':
    if len(sys.argv)>2: d=pd.read_csv(sys.argv[2],dtype=str); jobs=list(zip(d.photo,d.url))      # committed photo list
    else: f=pd.read_parquet('meta/selected.parquet')
    if len(sys.argv)<=2: jobs=[(str(p),f'https://inaturalist-open-data.s3.amazonaws.com/photos/{p}/medium.{e}') for p,e in zip(f.photo,f.ext)]
    if len(sys.argv)<=2 and os.path.exists('meta/oi.parquet'):
        o=pd.read_parquet('meta/oi.parquet'); jobs+=list(zip(o.photo,o.url))
    t=time.time(); ok=0; n=0
    with ProcessPoolExecutor(3) as ex:
        for r in ex.map(chunk,[jobs[i:i+300] for i in range(0,len(jobs),300)]):
            n+=len(r); ok+=sum(x[1] for x in r); print(n,ok,round(time.time()-t),flush=True)
    print('DONE',flush=True)
