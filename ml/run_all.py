#!/usr/bin/env python3
"""One entry point: data, training, export, evaluation. Every step is skipped if its output already exists, and
training resumes from its last checkpoint, so just run the same command again after an interruption.

  python run_all.py --workdir ~/whatsnake-ml --device auto --batch 64 --epochs 15

By default it uses the committed photo list (photos.csv.gz) and classes.json. --refresh-data picks new photos and may change
classes.json, so compare that with git, and with data/species.json, before shipping."""
import argparse,os,subprocess,sys,urllib.request,datetime
H=os.path.dirname(os.path.abspath(__file__))
p=argparse.ArgumentParser(formatter_class=argparse.RawDescriptionHelpFormatter,description=__doc__)
p.add_argument('--workdir',required=True,help='scratch folder, about 10 GB'); p.add_argument('--device',default='auto'); p.add_argument('--batch',type=int,default=48); p.add_argument('--epochs',type=float,default=5)
p.add_argument('--backbone',default='hieradet_d_small_dino-v2-inat21-256px'); p.add_argument('--size',type=int,default=256); p.add_argument('--lr',type=float,default=1e-4); p.add_argument('--freeze',type=int,default=0); p.add_argument('--init',help='name of a checkpoint in WORKDIR to start from, without .pt'); p.add_argument('--extra',nargs=2,metavar=('LIST.csv','PHOTOS.zip'),help='more training photos from a ZIP, see 18_add_folder.py')
p.add_argument('--refresh-data',action='store_true'); p.add_argument('--threads',type=int,default=max(1,(os.cpu_count() or 2)-1)); p.add_argument('--workers',type=int,default=4); p.add_argument('--name',default='final'); p.add_argument('--out',default=os.path.join(H,'..','public','model'),help='folder for model.onnx and labels.json. Use ml/models/YOUR-MODEL for a model you want to send in'); p.add_argument('--max-warning',default='0.05',help='highest level at which the red warning may start; the live model uses 0.05')
a=p.parse_args(); W=os.path.abspath(os.path.expanduser(a.workdir)); py=sys.executable
for d in('meta','img','dl','weights'): os.makedirs(f'{W}/{d}',exist_ok=True)
def ex(x): return os.path.exists(f'{W}/{x}')
def run(*c): print('\n>>',*c,flush=True); subprocess.run([str(x) for x in c],check=True)
def get(u,o):
    if not os.path.exists(o):
        print('download',u,flush=True); urllib.request.urlretrieve(u,o+'.part'); os.replace(o+'.part',o)
if a.refresh_data:     # new selection from the current iNaturalist tables (streams 35 GB; needs bash, curl, zcat, awk, mawk)
    if not ex('meta/photos.done'): run('bash',f'{H}/01_fetch_metadata.sh',W); open(f'{W}/meta/photos.done','w').close()   # needs bash, curl, zcat, awk and mawk
    if not ex('meta/selected.parquet'): run(py,f'{H}/02_select.py',W)
    G='https://storage.googleapis.com/openimages/'
    for n,u in {'oi_classes':'v7/oidv7-class-descriptions','oi_val':'v7/oidv7-val-annotations-human-imagelabels','oi_test':'v7/oidv7-test-annotations-human-imagelabels','oi_val_img':'2018_04/validation/validation-images-with-rotation','oi_test_img':'2018_04/test/test-images-with-rotation'}.items(): get(G+u+'.csv',f'{W}/dl/{n}.csv')
    if not ex('meta/oi.parquet'): run(py,f'{H}/02b_openimages.py',W)
    if not ex('meta/clean.parquet'): run(py,f'{H}/03_download.py',W); run(py,f'{H}/04_clean.py',W); run(py,f'{H}/14_photo_list.py',W)
elif not ex('meta/clean.parquet'):   # the exact committed photo list: same photos, same splits, comparable results
    import pandas as pd
    run(py,f'{H}/03_download.py',W,f'{H}/photos.csv.gz'); d=pd.read_csv(f'{H}/photos.csv.gz',dtype=str,keep_default_na=False)
    n=len(d); d=d[[ex(f'img/{x}.jpg') for x in d.photo]].reset_index(drop=True); print(f'{len(d)} of {n} photos available'); d.to_parquet(f'{W}/meta/clean.parquet')
if a.extra: run(py,f'{H}/18_add_folder.py',W,*map(os.path.abspath,a.extra))
b=a.backbone; repo=b.removesuffix('-256px').removesuffix('-224px'); get(f'https://huggingface.co/birder-project/{repo}/resolve/main/{b}.pt',f'{W}/weights/{b}.pt')
run(py,f'{H}/07_finetune.py',W,b,a.size,a.epochs,'ft_'+a.name,'--device',a.device,'--bs',a.batch,'--lr',a.lr,'--freeze',a.freeze,'--threads',a.threads,'--workers',a.workers,*(['--init',a.init] if a.init else []))
os.makedirs(a.out,exist_ok=True); m=os.path.join(a.out,'model.onnx')
run(py,f'{H}/08_export.py',W,b,a.size,'ft_'+a.name,m); run(py,f'{H}/09_evaluate.py',W,m,a.size,datetime.datetime.now().strftime('%Y.%m.%d-%H%M'),'ship_'+a.name,a.max_warning)
