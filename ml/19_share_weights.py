"""Make a trained checkpoint small enough to share: only the averaged weights, in half precision. Both 07_finetune.py --init and
08_export.py can read the result. Usage: 19_share_weights.py WORKDIR/NAME.pt OUT.pt"""
import sys,torch
d=torch.load(sys.argv[1],map_location='cpu',weights_only=True)['ema']
e={k:(v.half() if v.is_floating_point() else v).clone() for k,v in d.items()}
assert all(torch.isfinite(v).all() for v in e.values() if v.is_floating_point()),'a weight does not fit in half precision'
torch.save({'ema':e},sys.argv[2]); print('saved',len(e),'tensors to',sys.argv[2])
