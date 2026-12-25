import numpy as np, json, math
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Rot
from ptz import decompose, project, W, H
img=np.array([[359,174.5],[389.2,677],[364,267.8],[371.2,379.6],[849.5,189.7],[1156.2,408.8],[980,142.6]],float)
def pitchpts(L,Wd):
    return np.array([[L/2,0,0],[L/2,Wd,0],[L/2,Wd/2-9.15,0],[L/2,Wd/2+9.15,0],[L-16.5,Wd/2-20.16,0],[L-16.5,Wd/2+20.16,0],[L,0,0]])
d=json.load(open('/tmp/cl/cal/cal26.json'))
f0,R0,C0=decompose(d['H'])
def unpack(p):
    f=math.exp(p[0]); R=Rot.from_rotvec(p[1:4]).as_matrix(); C=p[4:7]; return f,R,C
def res(p,L,Wd):
    f,R,C=unpack(p[:7]); 
    if len(p)>7: L,Wd=p[7],p[8]
    uv,z=project(f,R,C,pitchpts(L,Wd)); return (uv-img).ravel()
p0=np.r_[math.log(f0),Rot.from_matrix(R0).as_rotvec(),C0]
for L,Wd,free in [(105,68,False),(103,67,False),(105,68,True)]:
    pp=p0 if not free else np.r_[p0,105,68]
    r=least_squares(res,pp,args=(L,Wd))
    f,R,C=unpack(r.x[:7])
    print('L,W',(L,Wd) if not free else r.x[7:9].round(2),'f %.0f'%f,'C',C.round(2),'rms px %.2f'%np.sqrt(np.mean(r.fun**2)),'max',np.abs(r.fun).max().round(2))
    if not free and L==105: best=r.x
f,R,C=unpack(best)
json.dump({'f':f,'R':R.tolist(),'C':C.tolist(),'L':105,'W':68,'t':26.0},open('/tmp/cl/work/anchor26.json','w'))
print(Rot.from_matrix(R).as_euler('xyz',degrees=True))
