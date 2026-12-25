import cv2, numpy as np, json, sys
W,H=1280,720
img=np.array([[359,174.5],[389.2,677],[364,267.8],[371.2,379.6],[849.5,189.7],[1156.2,408.8],[980,142.6]],float)
pit=np.array([[52.5,0],[52.5,68],[52.5,24.85],[52.5,43.15],[88.5,13.84],[88.5,54.16],[105,0]],float)
n=img/[W,H]
Hm,_=cv2.findHomography(n,pit,0)
Hm=Hm/Hm[2,2]
pr=cv2.perspectiveTransform(n.reshape(-1,1,2),Hm).reshape(-1,2)
print('pitch err m', np.round(np.linalg.norm(pr-pit,axis=1),2))
Hi=np.linalg.inv(Hm); back=cv2.perspectiveTransform(pit.reshape(-1,1,2),Hi).reshape(-1,2)*[W,H]
print('img err px', np.round(np.linalg.norm(back-img,axis=1),2))
json.dump({'H':Hm.flatten().tolist(),'t':26.0},open('/tmp/cl/cal/cal26.json','w'))
# overlay the pitch model
im=cv2.imread('/tmp/new/f26.png')
def seg(a,b,n=60):
    return [(a[0]+(b[0]-a[0])*k/n, a[1]+(b[1]-a[1])*k/n) for k in range(n+1)]
L=105;Wd=68
lines=[seg((0,0),(L,0)),seg((0,Wd),(L,Wd)),seg((0,0),(0,Wd)),seg((L,0),(L,Wd)),seg((L/2,0),(L/2,Wd))]
for s in [1,-1]:
    x0=0 if s==1 else L
    for d,w in [(16.5,20.16),(5.5,9.16)]:
        x1=x0+s*d
        lines+= [seg((x0,34-w),(x1,34-w)),seg((x1,34-w),(x1,34+w)),seg((x1,34+w),(x0,34+w))]
import math
lines.append([(L/2+9.15*math.cos(a),34+9.15*math.sin(a)) for a in np.linspace(0,2*math.pi,100)])
for s,x0 in [(1,11),(-1,L-11)]:
    pts=[(x0+s*9.15*math.cos(a),34+9.15*math.sin(a)) for a in np.linspace(-math.pi,math.pi,200)]
    pts=[p for p in pts if (p[0]-(16.5 if s==1 else L-16.5))*s>0]
    lines.append(pts)
for ln in lines:
    p=cv2.perspectiveTransform(np.array(ln,float).reshape(-1,1,2),Hi).reshape(-1,2)*[W,H]
    for a,b in zip(p[:-1],p[1:]):
        if max(abs(a).max(),abs(b).max())<5000: cv2.line(im,tuple(np.int32(a)),tuple(np.int32(b)),(255,0,255),1,cv2.LINE_AA)
cv2.imwrite('/tmp/cl/cal/check26.png',im)
