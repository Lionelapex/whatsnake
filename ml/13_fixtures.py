"""Five openly licensed test photos with the expected answer, for the frontend parity test. Photos are ones the model gets right at 0.5-0.95, so small
resizing differences show up without flipping the answer. Usage: 13_fixtures.py WORKDIR MODEL.onnx PRED_NAME"""
import sys,io,json,urllib.request,onnxruntime as ort
from common import *; from metrics import softmax
from PIL import ImageOps
W,M,N=sys.argv[1:4]; L=json.load(open(os.path.dirname(M)+'/labels.json')); S=L['input']['size']; F=HERE+'/fixtures'; os.makedirs(F,exist_ok=True); f=table(W)
want=['30851','30358','30487','26717','group:lizard']; pr=np.load(f'{W}/pred_{N}.npz'); pp=softmax(pr['z']/L['temperature']); conf=dict(zip(pr['photo'],zip(pp.argmax(1),pp.max(1)))); s=ort.InferenceSession(M,providers=['CPUExecutionProvider']); out=[]
for c in want:
    g=f[(f.split=='test')&(f.cls==c)&f.lic.isin(['CC0','CC-BY'])].sort_values('photo'); g=g[[conf[x][0]==IDX[c] and .5<=conf[x][1]<=.95 for x in g.photo]]
    q=g.sample(1,random_state=5).iloc[0]; b=urllib.request.urlopen(f'https://inaturalist-open-data.s3.amazonaws.com/photos/{q.photo}/medium.{q.ext}').read(); n=f"{c.replace(':','_')}.{q.ext}"; open(f'{F}/{n}','wb').write(b)
    x=tens(centre(ImageOps.exif_transpose(Image.open(io.BytesIO(b))).convert('RGB'),S))[None].numpy(); z=s.run(None,{'input':x})[0]; p=softmax(z/L['temperature'])[0]; t=np.argsort(-p)[:5]
    out.append(dict(file=n,trueId=c,credit=f'iNaturalist observer {q.observer}',license={'CC0':'CC0 1.0','CC-BY':'CC BY 4.0'}[q.lic],sourceUrl=f'https://www.inaturalist.org/photos/{q.photo}',top5=[dict(id=CLASSES[i],p=round(float(p[i]),4)) for i in t]))
json.dump(dict(modelVersion=L['version'],note='Expected values use PIL antialiased bilinear resize. Canvas resizing differs slightly: accept the same top 1 and |dp| <= 0.05 on these photos.',images=out),open(F+'/expected.json','w'),indent=1)
for o in out: print(o['file'],o['trueId'],o['license'],o['top5'][:3])
