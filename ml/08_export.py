"""Export a fine-tuned checkpoint to ONNX with 8-bit stored weights.
Usage: 08_export.py WORKDIR BACKBONE SIZE CKPT OUT.onnx
Weights are stored as per-channel int8 and expanded to float32 by DequantizeLinear nodes, so the maths stays float:
small download, almost no accuracy change, and no dependence on int8 kernels in the browser."""
import sys,tempfile,importlib,numpy as np,torch,onnx
from onnx import numpy_helper,helper,TensorProto
from common import *
ft=importlib.import_module('07_finetune')
def shrink(m,minsize=2000):
    g=m.graph; nodes=[]; keep=[]
    cons={}
    for n in g.node:
        for k,i in enumerate(n.input): cons.setdefault(i,[]).append((n,k))
    for t in g.initializer:
        w=numpy_helper.to_array(t); cs=cons.get(t.name,[])
        if w.dtype!=np.float32 or w.size<minsize or w.ndim<2: keep.append(t); continue
        ax=0 if any(n.op_type=='Conv' for n,_ in cs) else w.ndim-1
        if any(n.op_type=='Gemm' for n,_ in cs): ax=0
        red=tuple(i for i in range(w.ndim) if i!=ax); s=np.abs(w).max(red)/127; s[s==0]=1e-8
        sh=[1]*w.ndim; sh[ax]=-1; q=np.clip(np.round(w/s.reshape(sh)),-127,127).astype(np.int8)
        keep+= [numpy_helper.from_array(q,t.name+'_q'),numpy_helper.from_array(s.astype(np.float32),t.name+'_s')]
        nodes.append(helper.make_node('DequantizeLinear',[t.name+'_q',t.name+'_s'],[t.name],axis=ax,name=t.name+'_dq'))
    del g.initializer[:]; g.initializer.extend(keep); old=list(g.node); del g.node[:]; g.node.extend(nodes+old); return m
def export(net,S,out):
    net.eval(); tmp=os.path.join(tempfile.mkdtemp(),'f32.onnx')
    torch.onnx.export(net,(torch.randn(1,3,S,S),),tmp,opset_version=18,dynamo=True,external_data=False,input_names=['input'],output_names=['logits'])
    m=onnx.load(tmp); m.ir_version=min(m.ir_version,10); onnx.save(m,tmp); m=shrink(m); del m.metadata_props[:]
    for n in m.graph.node: del n.metadata_props[:]; n.doc_string=''
    del m.graph.value_info[:]; onnx.checker.check_model(m); onnx.save(m,out); os.remove(tmp); print(out,os.path.getsize(out)/1e6,'MB')
if __name__=='__main__':
    W,B,S,ck,out=sys.argv[1:6]; net=ft.Net(backbone(B,W,size=int(S)),len(CLASSES))
    if ck.startswith('head_'): h=torch.load(f'{W}/{ck}'); net.head.weight.data.copy_(h['weight']); net.head.bias.data.copy_(h['bias'])
    else: net.load_state_dict(torch.load(f'{W}/{ck}.pt')['ema'])
    export(net,int(S),out)
