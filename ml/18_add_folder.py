"""Add training photos from a ZIP, listed in a CSV with their source and photographer (extra_photos.csv).
Photos from websites lose the strips at the top and bottom, where names and logos are: with few photos of a snake the
model could learn the logo instead. Near copies of validation and test photos are left out.
Usage: 18_add_folder.py WORKDIR LIST.csv PHOTOS.zip     (run it after 17_more_photos.py, before training)"""
import sys,os,io,zipfile,importlib,json,numpy as np,pandas as pd
from PIL import Image,ImageOps
if __name__=='__main__':
    H=os.path.dirname(os.path.abspath(__file__)); L=pd.read_csv(sys.argv[2],dtype=str,keep_default_na=False); z=zipfile.ZipFile(sys.argv[3]); os.chdir(sys.argv[1])
    dh=importlib.import_module('17_more_photos').dh; names={os.path.basename(n):n for n in z.namelist()}
    f=pd.read_parquet('meta/clean.parquet'); f=f[~f.photo.astype(str).str.startswith('x_')]; ev=np.array([dh(f'img/{p}.jpg') for p in f[f.split!='train'].photo],dtype=object).astype('uint64'); rows=[]
    for r in L.itertuples():
        im=ImageOps.exif_transpose(Image.open(io.BytesIO(z.read(names[r.file])))).convert('RGB'); s=352/min(im.size); im=im.resize((round(im.width*s),round(im.height*s)),Image.BICUBIC) if s<1 else im
        p='x_'+r.file.rsplit('.',1)[0]; o=f'img/{p}.jpg'; im.save(o,'JPEG',quality=90)
        if (np.bitwise_count(np.uint64(dh(o))^ev)<=5).any(): print('copy of an evaluation photo, left out:',r.file); continue
        top,bottom=(0,1) if 'observation.org' in r.page_url else (0,.69) if 'africansnakebiteinstitute' in r.page_url else (0,.69) if 'bitis.org.za' in r.page_url else (.17,.84)   # two sites have a large logo at the bottom, the others a name at the top or bottom
        if bottom<1: im=im.crop((0,round(im.height*top),im.width,round(im.height*bottom))); im.save(o,'JPEG',quality=90)
        rows.append(dict(cls=r.cls,uuid=p,observer='x:'+(r.photographer or r.page_url.split('/')[2]),sa=True,tid=r.cls,src=r.cls,observed_on=r.date_taken,region='',split='train',ncls=0.,photo=p,ext='jpg',lic=r.licence or 'not stated',w=im.width,h=im.height,pos=0.,rk=1.))
    f=pd.concat([f,pd.DataFrame(rows)[[c for c in rows[0] if c in f]]],ignore_index=True); f.to_parquet('meta/clean.parquet'); print('added',len(rows),f[f.split=='train'].shape[0],'training photos')
