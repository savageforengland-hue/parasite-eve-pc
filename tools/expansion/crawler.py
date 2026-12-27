from math import *
import json,struct,zipfile
P=struct.pack
bones=[(-1,0,-114,0)];V=[];F=[]
def shell(b,x,y,z,w,h,d,c,lean=0):
 k=len(V)
 for i in range(7):
  a=pi*i/6
  for j in range(10):
   t=pi*j/5;u=w*sin(a)*cos(t);v=h*cos(a)
   V.append((round(x+u*cos(lean)-v*sin(lean)),round(y+v*cos(lean)+u*sin(lean)),round(z+d*sin(a)*sin(t)),b,255))
   if i:
    m=k+i*10+j;n=k+i*10+(j+1)%10
    if i>1:F.append((m-10,n-10,m,c))
    if i<6:F.append((m,n-10,n,c))
shell(0,0,-107,0,112,72,157,1)
for i in range(4):shell(0,0,-146,-99+i*61,108-i*5,54,49,2 if i!=1 else 4)
shell(0,0,-119,-134,85,61,58,3)
for s in (-1,1):
 shell(0,s*40,-135,-181,25,21,19,5)
 shell(0,s*51,-81,-185,14,44,43,4,-s*.35)
 for j in range(3):
  z=(j-1)*94;b=len(bones);bones.extend([(0,s*71,9,z),(b,s*95,-38,0)])
  shell(b,s*119,-124,z,67,22,25,2,-s*.38)
  shell(b+1,s*166,-143,z,29,29,28,4)
  shell(b+1,s*191,-76,z,17,81,21,3,-s*.36)
  shell(b+1,s*217,-10,z,20,10,27,1)
model=P('<4s8H',b'PEEM',1,len(bones),len(V),len(F),128,128,1,0)+b''.join(P('<4h',*b) for b in bones)+b''.join(P('<3hBB',*v) for v in V)
for a,b,c,i in F:model+=P('<6H4B',a,b,c,i*16,i*16+9,i*16,5,5,14,0)
palette=[1,0x1064,0x11df,0x210b,0x47bf,0x001f]
tex=P('<4s4H',b'PEET',1,128,128,1)+P('<256H',*(palette+[0]*250))+bytes(min(5,x//16) for x in range(128))*128
name='Rail Crawler'
info=dict(format=1,name=name,hp=4,exp=12,defense=1,fps=24,yaw=0,anims={k:'anims/'+k+'.bin' for k in ('idle','walk','strike')},attacks=[dict(anim='strike',range=700,power=2,hit=15)])
with zipfile.ZipFile('Crawler.zip','w',8) as z:
 z.writestr('enemy.json',json.dumps(info));z.writestr('model.bin',model);z.writestr('texture.bin',tex);z.writestr('credits.txt','Original Rail Crawler model and motion for Expansion Studio.')
 for k,path in info['anims'].items():
  clip=P('<4s4H',b'PEEA',1,13,36,0)
  for f in range(36):
   a=2*pi*f/36;strike=exp(-((f-15)/5)**2) if k=='strike' else 0
   row=[0,-114-round(4*sin(a)),round(-85*strike),round(170*strike),0,0]
   for j in range(6):
    m=sin(a*2+j*pi)*(1 if k=='walk' else .16)
    row.extend([0,round(135*m),round(95*m),0,0,round(-68*m)])
   clip+=P('<42h',*row)
  z.writestr(path,clip)
