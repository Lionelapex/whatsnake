"""Choose classes and photos for the whole of Africa, split by observer. Usage: 02_select.py WORKDIR
Observers listed in observer_splits.csv.gz (committed) keep their split, so test results stay comparable between versions."""
import sys, json, os, random, collections
import duckdb, numpy as np
from region import region
W = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(W)
SEED = 7; FLOOR = 25; FLOOR_MEDICAL = 12      # research-grade observations with photos, worldwide
CAP_SNAKE, CAP_GROUP = 420, 620               # observations per class
random.seed(SEED)
from danger import MEDICAL_GENERA
NOT_AFRICAN = []   # checked meta/snake_counts.csv by eye: no European or Arabian spill passed the filters
GROUPS = [ # slug, name, ancestors; first match wins
 ('crocodile','Crocodile',[26039]), ('tortoise-or-turtle','Tortoise, terrapin or turtle',[39532]),
 ('monitor-lizard','Monitor lizard (leguaan)',[39392]), ('chameleon','Chameleon',[32805]), ('gecko','Gecko',[371057]),
 ('legless-lizard','Legless lizard or burrowing skink',[363791,37675,34719,33070,85550]),
 ('lizard','Lizard or skink',[26172]), ('worm','Worm (earthworm, caecilian or flatworm)',[63089,27880,52319]),
 ('frog','Frog or toad',[20979]), ('scorpion','Scorpion',[48894]), ('spider','Spider or sun spider',[47118,47824]),
 ('centipede-or-millipede','Centipede or millipede',[144128]), ('insect','Insect',[47158]), ('bird','Bird',[3]),
 ('mammal','Mammal',[40151]), ('fish','Fish or eel',[47178]), ('other','Something else (plant, object, person, other)',[47126,47170,47115])]
c = duckdb.connect(); c.execute("set threads=3; set memory_limit='7GB'")
R = "delim='\t',header=false,quote='',all_varchar=true,ignore_errors=true"
c.execute(f"create table t as select column0 id,column1 anc,column3 rank,column4 name from read_csv('meta/taxa.csv.gz',{R},skip=1)")
taxa = {}
for i,a,r,n in c.execute(f"select id,anc,rank,name from t where id in (select distinct column5 from read_csv('meta/obs.tsv',{R}))").fetchall(): taxa[i]=(a or '',r,n)
allname = dict(c.execute("select id,name from t where rank='species' and '/'||anc||'/' like '%/85553/%'").fetchall())
m = []
for i,(a,r,n) in taxa.items():
    p = a.split('/')+[i]
    if '85553' in p:
        sp = next((x for x in p if x in allname), None)
        if sp and r!='hybrid': m.append((i, sp))
    else:
        for s,_,ids in GROUPS:
            if any(str(x) in p for x in ids): m.append((i,'group:'+s)); break
import pandas as pd
taxa_cls=dict(m); md = pd.DataFrame(m, columns=['tid','cls']); c.register('md',md)
c.execute(f"""create table o as select column0 uuid,column1 observer,column2::double lat,column3::double lon,md.cls,column6 q,column5 tid,column7 observed_on,
  (column2::double between -35 and -15 and column3::double between 11 and 41) sa,''::varchar region
  from read_csv('meta/obs.tsv',{R}) join md on md.tid=column5
  where column6='research' or md.cls in ('group:worm','group:centipede-or-millipede')""")
c.execute(f"create table p as select column1 photo,column2 uuid,column4 ext,column5 lic,column6::int w,column7::int h,column8::int pos from read_csv('meta/photos.tsv',{R}) where column2 in (select uuid from o)")
c.execute("create table op0 as select o.* exclude region,n from o join (select uuid,count(*) n from p group by 1) using(uuid)")
z=c.execute("select uuid,lat,lon from op0").df(); z['region']=region(z.lat,z.lon); c.register('z',z); c.execute("create table op as select op0.*,z.region,z.region<>'' africa from op0 join z using(uuid)")
st = c.execute("select cls,count(*) filter (africa) africa,count(*) filter (sa) sa,count(*) world,sum(n) photos from op group by 1").df().set_index('cls')
st['name']=[allname.get(k,k) for k in st.index]
regs=collections.defaultdict(dict)
for k,g,n in c.execute("select cls,region,count(*) from op where africa group by 1,2").fetchall(): regs[k][g]=n
sn = st[~st.index.str.startswith('group:')]
sn = sn[sn.africa>0].sort_values('africa',ascending=False)
med = sn.name.str.split().str[0].isin(MEDICAL_GENERA)
# spill and escaped pets: a species needs 3 African records, and they must not be a stray handful of a large non-African population
native = (sn.africa>=3)&(sn.africa/sn.world>=.002)&~sn.name.isin(NOT_AFRICAN)
keep = sn[native & ((sn.world>=FLOOR) | (med & (sn.world>=FLOOR_MEDICAL)))]
rare = sn[~sn.index.isin(keep.index)&((sn.africa/sn.world>=.02))&~sn.name.isin(NOT_AFRICAN)]
rare_med = rare[rare.name.str.split().str[0].isin(MEDICAL_GENERA)]; rare_ok = rare[~rare.index.isin(rare_med.index)]
PETS = ['Pantherophis guttatus','Lampropeltis californiae','Python regius','Boa constrictor','Python bivittatus','Lampropeltis triangulum','Morelia spilota']
classes = [{'id':k,'scientificName':r['name'],'photosAvailable':int(r.photos),'observationsSouthernAfrica':int(r.sa),'observationsAfrica':int(r.africa),'observationsWorld':int(r.world),'africaRegions':sorted((g for g,n in regs[k].items() if n>=2 or n/r.africa>=.2),key=lambda g:-regs[k][g])} for k,r in keep.iterrows()]
classes.append({'id':'group:other-snake','name':'A snake not on our list (rare local species or escaped pet)','photosAvailable':0,'note':'rare local: '+', '.join(rare_ok.name)+'; pets: '+', '.join(PETS)})
for s,n,_ in GROUPS: classes.append({'id':'group:'+s,'name':n,'photosAvailable':int(st.photos.get('group:'+s,0))})
json.dump(classes,open(HERE+'/classes.json','w'),indent=1,ensure_ascii=False)
json.dump({'rareMedicalNotCovered':[{'id':k,'scientificName':r['name'],'observationsWorld':int(r.world)} for k,r in rare_med.iterrows()],
  'rareOtherPooled':[{'id':k,'scientificName':r['name'],'observationsWorld':int(r.world)} for k,r in rare_ok.iterrows()]},open(HERE+'/not_covered.json','w'),indent=1,ensure_ascii=False)
sn.assign(kept=sn.index.isin(keep.index)).to_csv('meta/snake_counts.csv'); print(len(keep),'snake species;',len(classes),'classes; rare medical',list(rare_med.name))
if '--classes-only' in sys.argv: sys.exit()
# ---- sampling
name2id={v:k for k,v in allname.items()}; keepset=set(keep.index); okset=set(rare_ok.index)
sel=[]  # (cls, uuid, observer, southern Africa, taxon, source species, date, region)
def sample(where, cap, cls, per_observer=25, order="sa"):
    d=c.execute(f"select uuid,observer,sa,tid,observed_on,region,africa from op where {where}").fetchall(); d.sort(); random.shuffle(d)
    # southern Africa first, then the rest of Africa, then elsewhere; "mix" takes the African regions in turn
    k=collections.Counter(); key={}
    for r in d: k[r[5]]+=1; key[r[0]]=(not r[6],k[r[5]]) if order=='mix' else (not r[2],not r[6],0)
    d.sort(key=lambda r: key[r[0]]); n=collections.Counter(); out=[]
    for u,ob,sa,tid,od,rg,af in d:
        if n[ob]>=per_observer: continue
        n[ob]+=1; out.append((cls,u,ob,bool(sa),tid,cls,od,rg))
        if len(out)>=cap: break
    return out
for k in keep.index: sel+=sample(f"cls='{k}'",CAP_SNAKE,k,order='mix')
for k in rare_ok.index: sel+=sample(f"cls='{k}'",25,'group:other-snake',order='mix')
sel=[(a,)+r[1:5]+(taxa_cls.get(r[4],r[5]),)+r[6:] for r in sel for a in [r[0]]]
for pn in PETS:
    if pn in name2id: sel+=[r[:5]+(name2id[pn],r[6],r[7] or 'pet') for r in sample(f"cls='{name2id[pn]}'",45,'group:other-snake')]
for g,_,_ in GROUPS: sel+=sample(f"cls='group:{g}'",CAP_GROUP,'group:'+g,8)
old=None
if '--keep' in sys.argv:   # carry over an earlier selection, so its photos (and above all its test photos) stay
    old=pd.read_parquet(sys.argv[sys.argv.index('--keep')+1]); rg=dict(c.execute("select uuid,region from op").fetchall()); have={r[1] for r in sel}
    grp={r.uuid for r in old.itertuples() if r.cls.startswith('group:') and r.cls!='group:other-snake'}; sel=[r for r in sel if not(r[0].startswith('group:') and r[0]!='group:other-snake')]; have={r[1] for r in sel}
    for r in old.drop_duplicates('uuid').itertuples():
        if r.uuid in have or (r.split=='train' and r.cls.isdigit()): continue     # snakes: new sample decides the training photos
        cl=r.src if r.src in keepset else r.cls if not r.cls.startswith('unseen') else ''
        if cl: sel.append((cl,r.uuid,r.observer,bool(r.sa),r.tid,r.src,r.observed_on,rg.get(r.uuid,'')))
rm=[r for k in rare_med.index for r in sample(f"cls='{k}'",40,k)]
by=collections.defaultdict(list)
for r in sel: by[r[0]].append(r)
tot=collections.Counter(r[2] for r in sel); split={}; SF=HERE+'/observer_splits.csv.gz'
if old is not None: split=dict(old[old.split!='unseen'].drop_duplicates('observer')[['observer','split']].itertuples(index=False,name=None))
elif os.path.exists(SF): split=dict(pd.read_csv(SF,dtype=str).itertuples(index=False,name=None))
for ob,n in tot.items():
    if n>120 and ob not in split: split[ob]='train'
for cls in sorted(by,key=lambda k:len(by[k])):   # rarest class first
    af=[r for r in by[cls] if r[7]]; per=sorted({r[2] for r in by[cls]}); pa=collections.Counter(r[2] for r in af); N=max(len(af),1)
    have={s_:sum(pa[o_] for o_ in per if split.get(o_)==s_) for s_ in('test','val')}; obs=[o_ for o_ in per if o_ not in split]; random.shuffle(obs)
    for ob in obs:
        if pa[ob] and have['test']<0.20*N and pa[ob]<=max(3,0.1*N): split[ob]='test'; have['test']+=pa[ob]
        elif pa[ob] and have['val']<0.13*N and pa[ob]<=max(3,0.1*N): split[ob]='val'; have['val']+=pa[ob]
        else: split[ob]='train'
rows=[r[:8]+(split[r[2]],len(by[r[0]])) for r in sel if split[r[2]]=='train' or r[7]]   # val and test: African photos only
rows+=[('unseen:'+r[0],)+r[1:]+('unseen',99) for r in rm]
pd.DataFrame(sorted(split.items()),columns=['observer','split']).to_csv(SF,index=False)
d=pd.DataFrame(rows,columns=['cls','uuid','observer','sa','tid','src','observed_on','region','split','ncls']).drop_duplicates('uuid'); c.register('d',d)
f=c.execute("""select d.*,photo,ext,lic,w,h,pos,rk from d join (select *,row_number() over(partition by uuid order by pos,photo) rk from p) using(uuid)
  where rk<=case when split<>'train' then 1 when ncls<100 then 4 when ncls<220 then 2 else 1 end order by photo""").df()
f=f.drop_duplicates('photo'); f.to_parquet('meta/selected.parquet')
print(f.groupby('split').size()); print(f[f.split=='test'].groupby('region').size()); print(f[f.split=='test'].groupby('cls').size().describe())
x=f[f.split!='unseen'].groupby('observer').split.nunique(); assert (x==1).all()
if old is not None: o_=set(old[old.split=='test'].photo); print('old test photos',len(o_),'still in test',len(o_&set(f[f.split=='test'].photo)),'in train',len(o_&set(f[f.split=='train'].photo)))
