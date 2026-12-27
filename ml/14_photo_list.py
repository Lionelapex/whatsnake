"""Write photos.csv.gz: every photo used, with class, split, licence and observer. It is the licence record, and lets
run_all.py rebuild the exact data set without streaming the 35 GB of iNaturalist tables. Usage: 14_photo_list.py WORKDIR"""
import sys
from common import *
f=table(sys.argv[1]); f=f[~f.photo.astype(str).str.startswith('x_')].copy()   # photos from other sources (x_...) are not on the public list
nm=f.observer.astype(str).str.startswith('x:'); f['observer']=f.observer.astype(str)   # photographer known only by name: give a code instead of the name
f.loc[nm,'observer']=['gbif-%03d'%(i+1) for i in pd.factorize(f.observer[nm],sort=True)[0]]
oi=pd.read_parquet(sys.argv[1]+'/meta/oi.parquet').set_index('photo')
f['url']=[oi.url[p] if p in oi.index else f'https://inaturalist-open-data.s3.amazonaws.com/photos/{p}/medium.{e}' for p,e in zip(f.photo,f.ext)]
f['source']=[oi.landing[p] if p in oi.index else f'https://www.inaturalist.org/photos/{p}' for p in f.photo]
f['region']=f.region.fillna(''); f['split']=pd.Categorical(f.split)
f[['photo','cls','split','region','observed_on','observer','lic','url','source']].to_csv(HERE+'/photos.csv.gz',index=False); print(len(f),os.path.getsize(HERE+'/photos.csv.gz')/1e6,'MB')
