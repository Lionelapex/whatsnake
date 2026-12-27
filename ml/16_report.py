"""Write REPORT.md from the evaluation files. Usage: 16_report.py WORKDIR FINAL_NAME BASE_NAME LABELS.json"""
import sys,json,os
from common import HERE; from metrics import D
W,N,B,LP=sys.argv[1:5]; e=json.load(open(f'{W}/eval_{N}.json')); b=json.load(open(f'{W}/eval_{B}.json')); L=json.load(open(LP)); R=e['R']; BR=b['R']; t=e['thr']
A,T,S,V=R['testAfter2021'],R['test'],R['testAfter2021SouthernAfrica'],R['val']; pc=lambda x:'n/a' if x is None or x!=x else f'{100*x:.1f}%'
J={x['id']:x for x in L['classes']}; common={s['id']:s['commonName'] for s in json.load(open(HERE+'/../data/species.json'))}; o=[]; w=o.append
w(f"# Test report\n\nModel `{L['version']}`. All numbers come from `09_evaluate.py` on photos the model never trained on, by photographers who appear nowhere\nin training. Test snake photos were taken in Africa. Non-snake photos are from southern Africa only. Thresholds and temperature were\nchosen on validation photos.\n")
w("**The main column is \"2022 or later\"**: those photos cannot have been in the iNaturalist 2021 data set the starting model was trained\non. It also contains the Open Images objects, which are not from iNaturalist.\n")
w("## Overall\n\n| | 2022 or later | All test photos | 2022 or later, southern Africa |\n|---|---|---|---|")
for n,k in (('Photos','photos'),('Right class first','top1'),('Right class in top 3','top3'),('Snakes only: right species first','snakeTop1'),('Snakes only: right species in top 3','snakeTop3'),('Snakes only: average over species, right first','macroSnakeTop1'),('Calibration error (ECE)','ece'),('Accuracy when top probability is 0.8 or more','accuracyWhenTopAtLeast80'),('Share of photos that reach 0.8','shareTopAtLeast80')):
    f=(lambda v:str(v)) if k=='photos' else (lambda v:f'{v:.3f}') if k=='ece' else pc; w(f"| {n} | {f(A[k])} | {f(T[k])} | {f(S[k])} |")
w(f"\n## Dangerous snakes\n\nDangerous means \"deadly\" or \"dangerous\" in `data/species.json`. The app rule: red warning when the top answer is a dangerous species, or when\nthe probabilities of all dangerous species add up to {t['danger']} or more.\n\n| | 2022 or later | All test photos | 2022 or later, southern Africa |\n|---|---|---|---|")
for n,k in (('Photos of dangerous snakes','dangerousPhotos'),('Top answer is not a dangerous species','dangerousTopIsNotDangerous'),('Top answer is a snake species not marked dangerous','dangerousTopIsHarmlessSnake'),('Deadly snakes only: top answer is not a dangerous species','deadlyTopIsNotDangerous'),('Summed danger probability below 5%','dangerousSumBelow5pct'),('**Missed by the rule: no dangerous top answer and no warning**','dangerousMissedByRule'),('Missed, number of photos','dangerousMissedByRuleCount'),('Top answer not dangerous and shown as "very likely"','dangerousTopNotDangerousAndConfident'),('Snake not marked dangerous, warning shown anyway','falseWarningHarmlessSnake'),('Not a snake, warning shown anyway','falseWarningNonSnake'),('Snake called something other than a snake','snakeCalledNonSnake'),('Non-snake called a snake','nonSnakeCalledSnake')):
    f=str if k in('dangerousPhotos','dangerousMissedByRuleCount') else pc; w(f"| {n} | {f(A[k])} | {f(T[k])} | {f(S[k])} |")
w("\nTrade-off for the warning threshold, on validation photos:\n\n| Threshold | Dangerous snakes missed | Warnings on other snakes |\n|---|---|---|"); [w(f"| {x} | {pc(m)} | {pc(f)} |") for x,m,f in e['tradeoff']]
w(f"\n## Thresholds\n\n| Shown as | Top probability | Correct (2022 or later) | Share of photos |\n|---|---|---|---|\n| Very likely | {t['confident']} or more | {pc(A['accuracyConfident'])} | {pc(A['shareConfident'])} |\n| Likely | {t['likely']} to {t['confident']} | {pc(A['accuracyLikely'])} | {pc(A['shareLikely'])} |\n| Not sure | below {t['likely']} | {pc(A['accuracyNotSure'])} | {pc(A['shareNotSure'])} |")
w("\nChosen on validation: \"very likely\" is the lowest value with at least 95% correct above it, \"likely\" the lowest with at least 65% correct\nbetween the two, and the warning the highest (up to 0.3, 0.05 in round 3 and 0.035 in round 4) that misses at most 1% of dangerous snakes.")
w("\n## By region (snakes only)\n\n| Region | Photos (all / 2022 or later) | Right species first | In top 3 | Dangerous photos | Top not dangerous | Missed by the rule |\n|---|---|---|---|---|---|---|")
for r,x in e['RG'].items():
    a=x['all']; c=x.get('after2021',{}); g=lambda k:f"{pc(a[k])} / {pc(c.get(k))}"; w(f"| {r} | {a['photos']} / {c.get('photos',0)} | {g('top1')} | {g('top3')} | {a['dangerousPhotos']} / {c.get('dangerousPhotos',0)} | {g('dangerousTopIsNotDangerous')} | {g('dangerousMissedByRule')} |")
w("\n## Dangerous species one by one\n\nAll test photos. Rows with fewer than 20 photos say very little.\n\n| Species | Level | Photos | Right first | In top 3 | When it answers this, it is right | Missed by the rule |\n|---|---|---|---|---|---|---|")
for i,x in sorted(e['rec'].items(),key=lambda q:(q[1]['danger']!='deadly',-q[1]['testPhotos'])):
    if x['danger'] in('deadly','dangerous'): w(f"| {common.get(i,'')} (*{x['name']}*) | {x['danger']} | {x['testPhotos']} | {pc(x['recall'])} | {pc(x['top3'])} | {pc(x['precision'])} | {x['missedByRule']} |")
no=[J[i]['scientificName'] for i in L['dangerIds'] if i not in e['rec']]
if no: w('\nDangerous species with no test photo at all: '+', '.join(no)+'.')
ad=e['rec'].get('1250150'); 
if ad: w(f"\n*Toxicodryas adamantea* has danger level \"unknown\", so it is not counted as dangerous above: {ad['testPhotos']} test photos, {pc(ad['recall'])} right first.")
NEW=[u for u in e['U'] if u['name'] in J]; OLD=[u for u in e['U'] if u['name'] not in J]; tot=lambda q,k:sum(u.get(k,0) for u in q)
if NEW:
    from common import CLASSES,IDX; import numpy as np
    from common import table
    q=np.load(f'{W}/pred_{N}.npz'); f=table(W).set_index('photo'); z=dict(zip(q['photo'],q['z'])); w('\n## Snakes added after the first round\n\nThey have very few photos, so none could be set aside for the main test. These photos were not used in training and are not counted in the\ntables above.\n\n| Species | Training photos | Photos to check with | Right first | In top 3 | Warning shown |\n|---|---|---|---|---|---|')
    for u in NEW:
        k=IDX[u['name']]; ph=f.index[f.cls=='unseen:'+u['name']]; o_=[np.argsort(-z[p])[:3] for p in ph]; w(f"| {common.get(u['name'],'')} (*{J[u['name']]['scientificName']}*) | {int(((f.cls==u['name'])&(f.split=='train')).sum())} | {u['photos']} | {sum(t[0]==k for t in o_)} | {sum(k in t for t in o_)} | {u['flagged']} |")
w('\n## Dangerous species the model was not trained on\n\nToo few photos to train on ('+str(tot(OLD,'photos'))+' photos in all). The model cannot name them. The question is only whether the warning shows: it did for '+f"{tot(OLD,'flagged')} of {tot(OLD,'photos')}.")
w('\n## Most common mistakes\n\nDangerous snake, top answer not dangerous: '+'; '.join(f"{a} as {c} ({n})" for (a,c),n in e['bad'][:14])+'.\n\nAll classes: '+'; '.join(f"{a} as {c} ({n})" for (a,c),n in e['conf'][:14])+'.')
wk=sorted([(x['recall'],x['testPhotos'],x['name']) for i,x in e['rec'].items() if i.isdigit() and x['testPhotos']>=20])[:12]; w('\nWeakest species with at least 20 test photos: '+', '.join(f"{n} ({pc(r)})" for r,_,n in wk)+'.')
BA=BR['testAfter2021']; w(f"\n## What the fine-tuning added\n\n| 2022 or later | Starting model + new last layer | This model |\n|---|---|---|\n| Snakes: right species first | {pc(BA['snakeTop1'])} | {pc(A['snakeTop1'])} |\n| Snakes: in top 3 | {pc(BA['snakeTop3'])} | {pc(A['snakeTop3'])} |\n| Dangerous snake, top answer not dangerous | {pc(BA['dangerousTopIsNotDangerous'])} | {pc(A['dangerousTopIsNotDangerous'])} |")
import glob
p=f'{W}/bioclip_result_{N}.json'
if os.path.exists(p):
    q=json.load(open(p)); w(f"\n## Would a free ready-made model do?\n\n[BioCLIP 2](https://huggingface.co/imageomics/bioclip-2) (MIT licence), given only the snake names, on the same {q['photos']} randomly chosen test photos of snakes\n({q['dangerous photos']} of dangerous species). Nothing was tuned on this comparison. BioCLIP 2's training data includes iNaturalist photos, so it may have\nseen some of these.\n\n| | Right first | In top 3 | Dangerous snake, top answer not dangerous |\n|---|---|---|---|")
    for k,x in q.items():
        if isinstance(x,dict): w(f"| {k} | {pc(x['top1'])} | {pc(x['top3'])} | {pc(x['danger_top_not_dangerous'])} |")
x=f'{W}/report_extra.md'
if os.path.exists(x): w('\n'+open(x).read().strip())
open(HERE+'/REPORT.md','w').write('\n'.join(o)+'\n'); print(len(o),'lines')
