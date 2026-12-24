"""Everyday objects, people, scenes (and snake look-alikes such as hoses and ropes) from Open Images V7 val/test, CC BY 2.0.
Usage: 02b_openimages.py WORKDIR. Expects the Open Images csv files in WORKDIR/dl (see README)."""
import sys, os, random, collections, pandas as pd
os.chdir(sys.argv[1]); random.seed(3)
cl=pd.read_csv('dl/oi_classes.csv'); n2i={}
for i,n in zip(cl.LabelName,cl.DisplayName): n2i.setdefault(n,i)
i2n={v:k for k,v in n2i.items()}
LOOK=['Hose','Garden hose','Rope','Belt','Cable','Electrical wiring','Wire','Shoelace','Chain','Knot','Necktie','Tire','Pipe','Branch','Twig','Root','Driftwood','Scarf']
GEN=['Person','Selfie','Hand','Human leg','Foot','Shoe','Food','Dish','Toy','Car','Furniture','Room','Floor','Wall','Building','Clothing','Leaf','Rock','Soil','Grass','Road','Sand','Lawn','Tree trunk','Laptop','Mobile phone','Screenshot','Text','Poster','Drawing','Cartoon','Textile','Carpet','Bag','Water','Sky','Bottle','Tool','Kitchen','Bathroom','Garden']
BAD=['Snake','Reptile','Serpent','Scaled reptile','Lizard','Amphibian','Animal','Frog','Spider','Insect','Bird','Mammal','Turtle','Dog','Cat','Fish','Boa','Python','Worm','Scorpion','Crocodile']
out=[]
for sp,f,g in (('validation','oi_val.csv','oi_val_img.csv'),('test','oi_test.csv','oi_test_img.csv')):
    a=pd.read_csv('dl/'+f); a=a[a.Confidence==1]; bad=set(a[a.LabelName.isin([n2i[b] for b in BAD if b in n2i])].ImageID)
    im=pd.read_csv('dl/'+g).set_index('ImageID')
    im=im[im.Rotation.fillna(0)==0]
    for k,cap in [(x,45) for x in LOOK]+[(x,14) for x in GEN]:
        if k not in n2i: print('missing',k); continue
        ids=sorted(set(a[a.LabelName==n2i[k]].ImageID)-bad); random.shuffle(ids)
        for i in [i for i in ids if i in im.index][:cap]:
            r=im.loc[i]; out.append((i,f'https://open-images-dataset.s3.amazonaws.com/{sp}/{i}.jpg',k,str(r.AuthorProfileURL),str(r.Author),r.License,r.OriginalLandingURL))
d=pd.DataFrame(out,columns=['photo','url','src','observer','author','lic','landing']).drop_duplicates('photo')
obs=sorted(d.observer.unique()); random.shuffle(obs); n=len(obs)
sp={o:('test' if i<.2*n else 'val' if i<.33*n else 'train') for i,o in enumerate(obs)}
d['split']=d.observer.map(sp); d['cls']='group:other'; d['sa']=True; d.to_parquet('meta/oi.parquet'); print(len(d),d.groupby('split').size())
