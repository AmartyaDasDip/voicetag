import numpy as np, json, cv2, math
W,H=1280,720
def decompose(Hn):
    """Hn: normalized image -> pitch. returns f, R, C (world: pitch x, y, z=r1 x r2 direction)"""
    G=np.linalg.inv(np.array(Hn).reshape(3,3))
    P=np.diag([W,H,1.0])@G
    K0i=np.array([[1,0,-W/2],[0,1,-H/2],[0,0,1.0]])
    M=K0i@P
    m1,m2,m3=M[:,0],M[:,1],M[:,2]
    fa=-(m1[0]*m2[0]+m1[1]*m2[1])/(m1[2]*m2[2])
    fb=((m1[0]**2+m1[1]**2)-(m2[0]**2+m2[1]**2))/(m2[2]**2-m1[2]**2)
    print('f^2 estimates', fa, fb)
    f=math.sqrt(fa if fa>0 else fb)
    Di=np.diag([1/f,1/f,1.0])
    a,b,c=Di@m1,Di@m2,Di@m3
    lam=(np.linalg.norm(a)+np.linalg.norm(b))/2
    r1,r2,t=a/lam,b/lam,c/lam
    if t[2]<0: r1,r2,t=-r1,-r2,-t   # points in front of the camera
    r3=np.cross(r1,r2)
    R=np.stack([r1,r2,r3],1)
    U,S,Vt=np.linalg.svd(R); R=U@Vt
    C=-R.T@t
    return f,R,C
def project(f,R,C,X):
    """X: (n,3) world points -> (n,2) pixels, z_cam"""
    Xc=(R@(X-C).T).T
    z=Xc[:,2]
    u=f*Xc[:,0]/z+W/2; v=f*Xc[:,1]/z+H/2
    return np.stack([u,v],1),z
if __name__=='__main__':
    d=json.load(open('/tmp/cl/cal/cal26.json'))
    f,R,C=decompose(d['H'])
    print('f',f,'C',C)
    pts=np.array([[52.5,0,0],[52.5,68,0],[52.5,24.85,0],[52.5,43.15,0],[88.5,13.84,0],[88.5,54.16,0],[105,0,0]])
    uv,z=project(f,R,C,pts); print(np.round(uv,1), z)
    json.dump({'f':f,'R':R.tolist(),'C':C.tolist()},open('/tmp/cl/work/anchor26.json','w'))
