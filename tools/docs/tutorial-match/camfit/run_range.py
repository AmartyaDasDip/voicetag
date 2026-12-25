import sys, os, json, math, numpy as np, cv2
from fit import fit_frame, draw, homography
t0,t1=float(sys.argv[1]),float(sys.argv[2]); out=sys.argv[3]
start=json.loads(sys.argv[4]) if len(sys.argv)>4 else [0,0,0]
step=0.2 if t1>t0 else -0.2
n=int(round(abs(t1-t0)/0.2))+1
p=np.array(start,float); v=np.zeros(3); res=[]
for k in range(n):
    t=round(t0+k*step,2); i=int(round(t/0.2))+1
    img=cv2.imread(os.path.join(os.environ.get('CAMFIT_FRAMES', '/tmp/cl/fr5'), f'f_{i:05d}.jpg'))
    if img is None: break
    guess=p+v
    q,inl,nv=fit_frame(img,guess,prior=guess,wprior=(0.02,0.02,0.02))
    if inl<0.25:   # lost: try again from the last good estimate without velocity
        q2,inl2,nv2=fit_frame(img,p,prior=p,wprior=(0.02,0.02,0.02))
        if inl2>inl: q,inl,nv=q2,inl2,nv2
    v=0.6*(q-p) if k else np.zeros(3); p=q
    res.append({'t':t,'p':p.tolist(),'inl':round(inl,3),'n':nv})
    if k%25==0: print(t, np.round(p,4), inl, nv, flush=True)
json.dump(res,open(out,'w'))
