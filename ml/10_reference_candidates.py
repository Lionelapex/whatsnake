"""List and download CC0/CC-BY candidate reference photos for every species in data/species.json. Usage: 10_reference_candidates.py WORKDIR"""
import sys,os,json,duckdb,random,importlib
from concurrent.futures import ThreadPoolExecutor
HERE=os.path.dirname(os.path.abspath(__file__)); W=sys.argv[1]; os.chdir(W); sys.path.insert(0,HERE); dl=importlib.import_module('03_download')
ids=[s['id'] for s in json.load(open(HERE+'/../data/species.json'))]
c=duckdb.connect(); c.execute("set threads=1; set memory_limit='3GB'"); R="delim='\t',header=false,quote='',all_varchar=true,ignore_errors=true"
c.execute(f"create table t as select column0 id,column1 anc from read_csv('meta/taxa.csv.gz',{R},skip=1) where '/'||column1||'/' like '%/85553/%'")
import pandas as pd; d=pd.DataFrame({'sp':ids}); c.register('d',d)
c.execute("create table m as select t.id tid,min(sp) sp from t join d on t.id=sp or list_contains(string_split(anc,'/'),sp) group by 1")
f=c.execute(f"""with o as (select column0 uuid,column1 observer,sp,column2::double between -35 and -15 and column3::double between 11 and 41 sa from read_csv('meta/obs.tsv',{R}) join m on tid=column5 where column6='research'),
 q as (select sp,sa,observer,column1 photo,column4 ext,column5 lic,column6::int w,column7::int h,column8::int pos,row_number() over(partition by sp,observer order by hash(column1)) k from read_csv('meta/photos.tsv',{R}) join o on uuid=column2 where column5 in('CC0','CC-BY') and column6::int>=640 and column7::int>=480)
 select * from (select *,row_number() over(partition by sp order by (not sa)::int, pos>0, k, hash(photo)) r from q where k<=6) where r<=24""").df()
f.to_parquet('meta/refcand.parquet'); n=f.groupby('sp').size(); print(len(f),'candidates for',len(n),'of',len(ids),'species; <5:',(n<5).sum())
with ThreadPoolExecutor(16) as ex: print(sum(x[1] for x in ex.map(dl.one,[(str(p),f'https://inaturalist-open-data.s3.amazonaws.com/photos/{p}/medium.{e}') for p,e in zip(f.photo,f.ext)])))
