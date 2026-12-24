"""Merge tables, drop failed downloads and near-duplicates across splits. Usage: 04_clean.py WORKDIR"""
import sys,os,pandas as pd,numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
os.chdir(sys.argv[1])
def dh(p):
    fn=f'img/{p}.jpg'
    if not os.path.exists(fn): return -1
    a=np.asarray(Image.open(fn).convert('L').resize((9,8),Image.BILINEAR)).astype(int); return int(''.join('1' if x else '0' for x in (a[:,1:]>a[:,:-1]).ravel()),2)
if __name__=='__main__':
    f=pd.read_parquet('meta/selected.parquet'); f['photo']=f.photo.astype(str); o=pd.read_parquet('meta/oi.parquet'); f=pd.concat([f,o[[c for c in o if c in set(f)|{'landing','author'}]]],ignore_index=True)
    with ProcessPoolExecutor(3) as ex: f['dh']=list(ex.map(dh,f.photo,chunksize=500))
    n=len(f); f=f[f.dh!=-1]; print('missing',n-len(f))
    # train only on licences that allow adaptations without share-alike terms; ND and SA photos are used for evaluation only
    bad=(f.split=='train')&f.lic.str.contains('ND|SA'); print('ND/SA removed from train',bad.sum()); f=f[~bad]
    H=f.dh.to_numpy().astype('uint64'); tr=(f.split=='train').to_numpy(); ev=f.split.isin(['val','test','unseen']).to_numpy()
    # near duplicates (hamming<=3 on 64 bits) of an evaluation photo are removed from train; val copies of test too
    def near(a,b):
        hit=np.zeros(len(a),bool)
        for i in range(0,len(a),2000): hit[i:i+2000]=(np.bitwise_count(a[i:i+2000,None]^b[None])<=3).any(1)
        return hit
    drop=np.zeros(len(f),bool); drop[tr]=near(H[tr],H[ev]); v=(f.split=='val').to_numpy(); drop[v]|=near(H[v],H[f.split.isin(['test','unseen']).to_numpy()])
    print('near-duplicates dropped',drop.sum()); f=f[~drop].drop(columns='dh').reset_index(drop=True); f.to_parquet('meta/clean.parquet'); print(f.groupby('split').size())

    f.groupby(['split','lic']).size().rename('photos').reset_index().to_csv(os.path.join(os.path.dirname(os.path.abspath(__file__)),'photo_licences.csv'),index=False)
