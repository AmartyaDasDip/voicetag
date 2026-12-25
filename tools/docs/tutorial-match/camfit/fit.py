import cv2, numpy as np, json, math, sys, os
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Rot
from lines import line_mask, EXCL
W,H=1280,720; L,WD=105.0,68.0
A=json.load(open(os.environ.get('CAMFIT_ANCHOR', '/tmp/cl/work/anchor26.json')))
R0=np.array(A['R']); C=np.array(A['C']); F0=A['f']
def model_points(step=0.5):
    P=[]
    def seg(a,b):
        n=max(2,int(math.hypot(b[0]-a[0],b[1]-a[1])/step)+1)
        for k in range(n): P.append((a[0]+(b[0]-a[0])*k/(n-1),a[1]+(b[1]-a[1])*k/(n-1)))
    seg((0,0),(L,0)); seg((0,WD),(L,WD)); seg((0,0),(0,WD)); seg((L,0),(L,WD)); seg((L/2,0),(L/2,WD))
    for x0,s in [(0,1),(L,-1)]:
        for d,w in [(16.5,20.16),(5.5,9.16)]:
            x1=x0+s*d; seg((x0,WD/2-w),(x1,WD/2-w)); seg((x1,WD/2-w),(x1,WD/2+w)); seg((x1,WD/2+w),(x0,WD/2+w))
    for a in np.arange(0,2*math.pi,step/9.15): P.append((L/2+9.15*math.cos(a),WD/2+9.15*math.sin(a)))
    for cx,s in [(11,1),(L-11,-1)]:
        for a in np.arange(-math.pi,math.pi,step/9.15):
            x=cx+9.15*math.cos(a)
            if (x-(16.5 if s==1 else L-16.5))*s>0.05: P.append((x,WD/2+9.15*math.sin(a)))
    P=np.array(P); return np.c_[P,np.zeros(len(P))]
MP=model_points()
def rot(p): return Rot.from_rotvec([p[0],0,0]).as_matrix()@R0@Rot.from_rotvec([0,0,p[1]]).as_matrix()
def proj(p,X=MP):
    R=rot(p); f=F0*math.exp(p[2])
    Xc=(R@(X-C).T).T; z=Xc[:,2]
    return np.stack([f*Xc[:,0]/z+W/2,f*Xc[:,1]/z+H/2],1),z
def inside(uv,z,m=2):
    ok=(z>0)&(uv[:,0]>m)&(uv[:,0]<W-1-m)&(uv[:,1]>m)&(uv[:,1]<H-1-m)
    for x0,y0,x1,y1 in EXCL: ok&=~((uv[:,0]>=x0)&(uv[:,0]<x1)&(uv[:,1]>=y0)&(uv[:,1]<y1))
    return ok
def homography(p):
    """normalized picture (0-1) -> pitch metres"""
    R=rot(p); f=F0*math.exp(p[2]); K=np.array([[f,0,W/2],[0,f,H/2],[0,0,1]])
    P=K@np.c_[R[:,0],R[:,1],-R@C]
    Pn=np.diag([1/W,1/H,1])@P; Hn=np.linalg.inv(Pn); return Hn/Hn[2,2]
def fit_frame(img,p0,prior=None,wprior=(0.0,0.0,0.0)):
    m,_=line_mask(img)
    dt=cv2.distanceTransform(255-m,cv2.DIST_L2,5).astype(np.float32)
    p=np.array(p0,float)
    for cap in (40.0,16.0,6.0):
        uv,z=proj(p); sel=inside(uv,z)
        if sel.sum()<20: return p,0.0,0
        X=MP[sel]
        def r(q):
            uv,z=proj(q,X)
            mx=np.clip(uv[:,0],0,W-1).astype(np.float32).reshape(1,-1); my=np.clip(uv[:,1],0,H-1).astype(np.float32).reshape(1,-1)
            d=cv2.remap(dt,mx,my,cv2.INTER_LINEAR).ravel()
            res=np.minimum(d,cap)/cap
            if prior is not None: res=np.r_[res,np.array(wprior)*(q-prior)*math.sqrt(len(X))]
            return res
        p=least_squares(r,p,diff_step=1e-4,x_scale=[0.01,0.01,0.02],max_nfev=60).x
    uv,z=proj(p); sel=inside(uv,z)
    mx=np.clip(uv[sel,0],0,W-1).astype(np.float32).reshape(1,-1); my=np.clip(uv[sel,1],0,H-1).astype(np.float32).reshape(1,-1)
    d=cv2.remap(dt,mx,my,cv2.INTER_LINEAR).ravel()
    return p,float((d<3).mean()) if len(d) else 0.0,int(sel.sum())
def draw(img,p,col=(255,0,255)):
    uv,z=proj(p); ok=(z>0)
    out=img.copy()
    for (u,v),o in zip(uv,ok):
        if o and 0<=u<W and 0<=v<H: cv2.circle(out,(int(u),int(v)),1,col,-1)
    return out
