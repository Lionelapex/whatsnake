"""Add more training photos to an existing data set, without touching its validation and test photos.
Takes unused photos from the filtered iNaturalist tables (01_fetch_metadata.sh), by photographers who are in neither
validation nor test, with licences that allow adaptations. African photos come first, and the first photo of a sighting
before its other photos. Usage: 17_more_photos.py WORKDIR   -> WORKDIR/meta/more.parquet, then downloads the photos."""
import sys,os,json,subprocess,duckdb,pandas as pd
from region import region
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
def dh(p):
    if not os.path.exists(p): return -1
    a=np.asarray(Image.open(p).convert('L').resize((9,8),Image.BILINEAR)).astype(int); return int(''.join('1' if x else '0' for x in (a[:,1:]>a[:,:-1]).ravel()),2)
if __name__=='__main__':
    W=sys.argv[1]; H=os.path.dirname(os.path.abspath(__file__)); os.chdir(W)
    CAP={'deadly':1200,'dangerous':1200}; CAP_OTHER=800; PER_OBSERVER=30      # training photos per class
    R="delim='\t',header=false,quote='',all_varchar=true,ignore_errors=true"
    sp={x['id']:x for x in json.load(open(H+'/../data/species.json'))}; ids={c['id'] for c in json.load(open(H+'/classes.json'))}&set(sp)
    old=pd.read_parquet('meta/clean.parquet'); sel=pd.read_parquet('meta/selected.parquet'); sel['photo']=sel.photo.astype(str)
    c=duckdb.connect(); c.execute("set threads=3; set memory_limit='6GB'")
    m=sel[sel.cls.isin(ids)][['tid','cls']].drop_duplicates('tid').astype(str); c.register('m',m)
    c.register('sl',pd.read_csv(H+'/observer_splits.csv.gz',dtype=str)); c.register('u',pd.DataFrame({'photo':pd.concat([sel.photo,old.photo.astype(str)]).unique()}))
    c.execute(f"create table o as select column0 uuid,column1 observer,column2::double lat,column3::double lon,m.cls,column5 tid,column7 observed_on from read_csv('meta/obs.tsv',{R}) join m on m.tid=column5 where column6='research' and column1 not in (select observer from sl where split<>'train')")
    d=c.execute(f"select o.*,column1 photo,column4 ext,column5 lic,column6::int w,column7::int h,column8::int pos from read_csv('meta/photos.tsv',{R}) join o on uuid=column2 where column5 in ('CC0','PD','CC-BY','CC-BY-NC') and column8::int<4 and column1 not in (select photo from u)").df()
    d['region']=region(d.lat,d.lon); d['far']=d.region==''
    ev=set(old[old.split!='train'].observer.dropna().astype(str)); n0=len(d); d=d[~d.observer.astype(str).isin(ev)]; print('left out, photographer of an evaluation photo:',n0-len(d))
    d=d.sample(frac=1,random_state=7).sort_values(['far','pos'],kind='stable').drop_duplicates('photo')
    d=d[d.groupby(['cls','observer']).cumcount()<PER_OBSERVER]
    have=old[old.split=='train'].groupby('cls').size(); room={k:max(0,CAP.get(sp[k]['danger'],CAP_OTHER)-int(have.get(k,0))) for k in ids}
    d=d[d.groupby('cls').cumcount()<d.cls.map(room)]
    d=d.assign(split='train',src=d.cls,sa=d.lat.between(-35,-15)&d.lon.between(11,41),ncls=0.,rk=d.pos+1.)[[x for x in old if x not in('author','landing')]]
    d.to_parquet('meta/more.parquet'); print(len(d),'more photos,',d.uuid.nunique(),'sightings, African',round((d.region!='').mean(),2))
    d.assign(url=[f'https://inaturalist-open-data.s3.amazonaws.com/photos/{p}/medium.{e}' for p,e in zip(d.photo,d.ext)])[['photo','url']].to_csv('meta/more_urls.csv',index=False)
    subprocess.run([sys.executable,H+'/03_download.py',W,W+'/meta/more_urls.csv'],check=True)
    # drop failed downloads, near copies of any validation or test photo, and exact copies inside training
    d['photo']=d.photo.astype(str); old['photo']=old.photo.astype(str)
    with ProcessPoolExecutor(3) as ex: hd=np.array(list(ex.map(dh,['img/'+p+'.jpg' for p in d.photo],chunksize=500)),dtype=object); ho=np.array(list(ex.map(dh,['img/'+p+'.jpg' for p in old.photo],chunksize=500)),dtype=object)   # object: floats would round 64-bit hashes
    assert (ho!=-1).all(); ok=(hd!=-1).astype(bool); d=d[ok]; hd=hd[ok].astype('uint64'); ho=ho.astype('uint64'); ev=ho[(old.split!='train').to_numpy()]
    near=np.concatenate([(np.bitwise_count(hd[i:i+2000,None]^ev[None])<=3).any(1) for i in range(0,len(hd),2000)]); same=np.isin(hd,ho)|pd.Series(hd).duplicated().to_numpy()
    print('failed',(~ok).sum(),'near test copies',near.sum(),'exact copies',(same&~near).sum()); d=d[~(near|same)]
    if not os.path.exists('meta/clean_before.parquet'): old.to_parquet('meta/clean_before.parquet')
    f=pd.concat([old,d],ignore_index=True); n=f[f.split=='train'].groupby('cls').size(); ev=set(f[f.split!='train'].observer.dropna().astype(str)); assert not (set(d.observer.astype(str))&ev); assert not d.lic.str.contains('ND|SA').any()
    f.to_parquet('meta/clean.parquet'); print(f.groupby('split').size().to_dict())
    s=pd.read_csv(H+'/observer_splits.csv.gz',dtype=str); new=sorted(set(d.observer.astype(str))-set(s.observer)); pd.concat([s,pd.DataFrame({'observer':new,'split':'train'})]).sort_values('observer').to_csv(H+'/observer_splits.csv.gz',index=False)
    f.groupby(['split','lic']).size().rename('photos').reset_index().to_csv(H+'/photo_licences.csv',index=False)
