import cv2, numpy as np
W,H=1280,720
EXCL=[(0,0,340,110),(1080,620,1280,720)]   # score bug, watermark
def line_mask(bgr):
    hsv=cv2.cvtColor(bgr,cv2.COLOR_BGR2HSV)
    h,s,v=cv2.split(hsv)
    grass=((h>=28)&(h<=95)&(s>=50)&(v>=40)).astype(np.uint8)*255
    # the pitch region: grass with lines and players filled in
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(31,31))
    pitch=cv2.morphologyEx(grass,cv2.MORPH_CLOSE,k)
    pitch=cv2.erode(pitch,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))
    # thin bright structures
    g=cv2.cvtColor(bgr,cv2.COLOR_BGR2GRAY)
    th=cv2.morphologyEx(g,cv2.MORPH_TOPHAT,cv2.getStructuringElement(cv2.MORPH_RECT,(13,13)))
    m=((th>22)&(s<110)&(v>120)).astype(np.uint8)*255
    m&=pitch
    for x0,y0,x1,y1 in EXCL: m[y0:y1,x0:x1]=0
    # drop small blobs (players' white kit parts, the ball)
    n,lab,st,_=cv2.connectedComponentsWithStats(m,8)
    keep=np.zeros(n,bool)
    for i in range(1,n):
        x,y,w,hh,a=st[i]
        if a>=30 and max(w,hh)>=14: keep[i]=True
    m=(keep[lab]).astype(np.uint8)*255
    return m,pitch
if __name__=='__main__':
    outs=[]
    for t in [26,120,200,330,420]:
        im=cv2.imread(f'fr_{t}.png'); m,p=line_mask(im)
        vis=im.copy(); vis[m>0]=(255,0,255)
        outs.append(cv2.resize(vis,(640,360)))
    outs.append(np.zeros_like(outs[0]))
    cv2.imwrite('masks.jpg',np.vstack([np.hstack(outs[i:i+2]) for i in range(0,6,2)]),[cv2.IMWRITE_JPEG_QUALITY,85])
