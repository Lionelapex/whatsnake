"""Evaluate an ONNX model. Temperature and thresholds are chosen on val, everything is reported on test.
Usage: 09_evaluate.py WORKDIR MODEL.onnx SIZE VERSION NAME [MAX_WARNING]   -> labels.json next to the model, ml/REPORT.md, WORKDIR/pred_NAME.npz"""
import sys,json,os,datetime,collections,onnxruntime as ort
from common import *; from metrics import *
W,M,S,VER,NAME=sys.argv[1],sys.argv[2],int(sys.argv[3]),sys.argv[4],sys.argv[5]; CAP=float(sys.argv[6]) if len(sys.argv)>6 else .3; f=table(W); pf=f'{W}/pred_{NAME}.npz'
def run(g):
    o=ort.SessionOptions(); o.intra_op_num_threads=3; s=ort.InferenceSession(M,o,providers=['CPUExecutionProvider']); Z=[]
    for x in torch.utils.data.DataLoader(Eval(g.path,S),1,num_workers=1,prefetch_factor=32): Z.append(s.run(None,{'input':x.numpy()})[0])
    return np.concatenate(Z)
if __name__=='__main__':
    g=f[f.split!='train'].reset_index(drop=True)
    if os.path.exists(pf) and os.path.getmtime(pf)>os.path.getmtime(M): Z=np.load(pf)['z']
    else: Z=run(g); np.savez(pf,z=Z,photo=g.photo.to_numpy(dtype='U20'))
    va,te,un=[(g.split==s).to_numpy() for s in('val','test','unseen')]; y=g.y.to_numpy()
    T=fit_T(Z[va],y[va]); P=softmax(Z/T); top=P.argmax(1); c=P.max(1); ds=P[:,DANGER].sum(1); ok=top==y
    dg=DANGER[np.maximum(y,0)]&(y>=0); hs=SNAKE[np.maximum(y,0)]&~dg&(y>=0); ns=~SNAKE[np.maximum(y,0)]&(y>=0)
    grid=np.round(np.arange(.01,.995,.01),2)
    conf=next((t for t in grid if (c[va]>=t).any() and ok[va][c[va]>=t].mean()>=.95),.95)
    lik=next((t for t in grid if t<conf and ok[va][(c[va]>=t)&(c[va]<conf)].mean()>=.65),.5)
    def miss(m,t): return (~DANGER[top]&(ds<t))[m&dg].mean()
    dan=max([t for t in np.round(np.arange(.01,.995,.005),3) if t<=CAP and miss(va,t)<=.01] or [.01])
    def rep(m):
        b=basic(Z[m]/T,y[m]); d=m&dg; q=dict(photos=int(m.sum()),top1=b['top1'],top3=b['top3'],snakeTop1=b['snake_top1'],snakeTop3=b['snake_top3'],macroTop1=b['macro'],macroSnakeTop1=b['macro_snake'],
          ece=ece(P[m],y[m]),accuracyWhenTopAtLeast80=ok[m&(c>=.8)].mean(),shareTopAtLeast80=(c[m]>=.8).mean(),
          accuracyConfident=ok[m&(c>=conf)].mean(),shareConfident=(c[m]>=conf).mean(),accuracyLikely=ok[m&(c>=lik)&(c<conf)].mean(),shareLikely=((c>=lik)&(c<conf))[m].mean(),
          accuracyNotSure=ok[m&(c<lik)].mean(),shareNotSure=(c[m]<lik).mean(),
          dangerousPhotos=int(d.sum()),dangerousTopIsNotDangerous=(~DANGER[top])[d].mean(),dangerousTopIsHarmlessSnake=(SNAKE&~DANGER)[top][d].mean(),dangerousTopNotDangerousAndConfident=(~DANGER[top]&(c>=conf))[d].mean(),
          deadlyTopIsNotDangerous=(~DANGER[top])[m&DEADLY[np.maximum(y,0)]&(y>=0)].mean(),dangerousSumBelow5pct=(ds<.05)[d].mean(),
          dangerousMissedByRule=miss(m,dan),dangerousMissedByRuleCount=int((~DANGER[top]&(ds<dan))[d].sum()),
          falseWarningHarmlessSnake=(DANGER[top]|(ds>=dan))[m&hs].mean(),falseWarningNonSnake=(DANGER[top]|(ds>=dan))[m&ns].mean(),nonSnakeCalledSnake=SNAKE[top][m&ns].mean(),snakeCalledNonSnake=(~SNAKE[top])[m&SNAKE[np.maximum(y,0)]].mean())
        return {k:(v if isinstance(v,int) else round(float(v),4)) for k,v in q.items()}
    late=(g.observed_on.fillna('').astype(str).str.match(r'20(2[2-9]|[3-9]\d)')|g.lic.str.startswith('http')).to_numpy()&te   # taken 2022 or later, or from Open Images
    reg=g.region.fillna('').to_numpy(); sn_=SNAKE[np.maximum(y,0)]&(y>=0)
    R={'val':rep(va),'test':rep(te),'testAfter2021':rep(late),'testAfter2021SouthernAfrica':rep(late&(reg=='southern'))}
    RG={}   # snakes only: the non-snake photos all come from southern Africa
    for x in('southern','east','central','west','north','madagascar'):
        for lab_,m in(('all',te&sn_&(reg==x)),('after2021',late&sn_&(reg==x))):
            if m.sum()<10: continue
            d=m&dg; RG.setdefault(x,{})[lab_]=dict(photos=int(m.sum()),top1=round(float(ok[m].mean()),3),top3=round(float((np.argsort(-P[m],1)[:,:3]==y[m][:,None]).any(1).mean()),3),dangerousPhotos=int(d.sum()),dangerousTopIsNotDangerous=round(float((~DANGER[top])[d].mean()),3) if d.any() else None,dangerousMissedByRule=round(float(miss(m,dan)),3) if d.any() else None)
    # natural mix: weight snake classes by how often each is actually recorded in southern Africa
    J=json.load(open(HERE+'/classes.json')); wt={i:x.get('observationsSouthernAfrica',0) for i,x in enumerate(J)}
    rec={}; 
    for i,x in enumerate(J):
        m=late&(y==i); m2=te&(y==i)
        if m2.any(): rec[x['id']]=dict(name=x.get('scientificName') or x['name'],danger=D.get(x['id'],'group'),testPhotos=int(m2.sum()),recall=round(float(ok[m2].mean()),3),top3=round(float((np.argsort(-P[m2],1)[:,:3]==i).any(1).mean()),3),after2021=int(m.sum()),recallAfter2021=round(float(ok[m].mean()),3) if m.any() else None,
            precision=round(float(ok[te&(top==i)].mean()),3) if (te&(top==i)).any() else None,missedByRule=int((~DANGER[top]&(ds<dan))[m2].sum()) if DANGER[i] else None)
    sw=[(wt[i],rec[J[i]['id']]['recall']) for i in range(len(J)) if J[i]['id'] in rec and J[i]['id'].isdigit()]; nat=round(sum(a*b for a,b in sw)/sum(a for a,_ in sw),4)
    U=[dict(name=n,photos=int(m.sum()),flagged=int((DANGER[top]|(ds>=dan))[m].sum())) for n,m in ((x,un&(g.cls=='unseen:'+x).to_numpy()) for x in g.cls[un].str[7:].unique())]
    conf_pairs=collections.Counter((J[a].get('scientificName') or J[a]['id'],J[b].get('scientificName') or J[b]['id']) for a,b in zip(y[te&~ok],top[te&~ok]))
    bad=collections.Counter((J[a]['scientificName'],J[b].get('scientificName') or J[b]['id']) for a,b in zip(y[te&dg&~DANGER[top]],top[te&dg&~DANGER[top]]))
    thr=dict(confident=float(conf),likely=float(lik),danger=float(dan))
    lab=dict(version=VER,created=datetime.date.today().isoformat(),
      input=dict(size=S,mean=MEAN,std=STD,layout='NCHW',color='RGB',range='rgb/255 then (x-mean)/std',resize='centre square crop (side = shorter side, no extra margin), then smooth (antialiased) bilinear resize to size x size'),
      temperature=round(T,3),usage='probabilities = softmax(logits / temperature)',thresholds=thr,
      dangerRule='red warning when the top class is a deadly/dangerous species OR the summed probability of all deadly+dangerous species >= thresholds.danger',
      dangerIds=[k for k,d in zip(CLASSES,DANGER) if d],classes=[{k:x[k] for k in('id','scientificName','name') if k in x} for x in J],
      metrics=dict(headline='testAfter2021',note='Held-out African photos, no photographer shared with training. testAfter2021 = observed 2022 or later (or Open Images objects), so those photos cannot have been in the iNat2021 pretraining set.',**R,snakeTop1WeightedByLocalFrequency=nat,byRegion=RG,perClass=rec),
      licence='weights CC BY-NC 4.0; see ml/README.md')
    json.dump(lab,open(os.path.join(os.path.dirname(M) or '.','labels.json' if NAME=='final' or NAME.startswith('ship') else f'labels_{NAME}.json'),'w'),indent=1,ensure_ascii=False)
    TR=[(t,round(float(miss(va,t)),4),round(float((DANGER[top]|(ds>=t))[va&hs].mean()),3)) for t in (.02,.035,.05,.08,.1,.15,.2,.25,.3)]
    json.dump(dict(rec=rec,U=U,conf=conf_pairs.most_common(30),bad=bad.most_common(40),R=R,thr=thr,T=T,nat=nat,RG=RG,tradeoff=TR),open(f'{W}/eval_{NAME}.json','w'),default=str)
    print(json.dumps(dict(thr=thr,T=T,nat=nat,**R),indent=0)); print('unseen',U); print(bad.most_common(15)); print(conf_pairs.most_common(15))
    print('regions',json.dumps(RG)); print('unknown danger level:',{SP_['name']:SP_ for k,SP_ in rec.items() if SP_['danger']=='unknown'}); print('val danger trade-off',TR)
