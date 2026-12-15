"""Generate original glTF geometry on device. No asset downloads."""
import math,random,json,struct
from terrain import N,height,elevation,river,river_x,land
class Mesh:
 def __init__(self): self.p=[]; self.n=[]
 def tri(self,a,b,c):
  u=[b[i]-a[i] for i in range(3)]; v=[c[i]-a[i] for i in range(3)]
  n=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]); l=math.sqrt(sum(x*x for x in n)) or 1
  self.p.extend(a+b+c); self.n.extend(tuple(x/l for x in n)*3)
 def quad(self,a,b,c,d): self.tri(a,b,c); self.tri(a,c,d)
 def box(self,x,y,z,w,h,d):
  a=(x-w/2,y,z-d/2); b=(x+w/2,y,z-d/2); c=(x+w/2,y,z+d/2); e=(x-w/2,y,z+d/2)
  A=(a[0],y+h,a[2]); B=(b[0],y+h,b[2]); C=(c[0],y+h,c[2]); E=(e[0],y+h,e[2])
  for q in [(a,b,c,e),(A,E,C,B),(a,A,B,b),(b,B,C,c),(c,C,E,e),(e,E,A,a)]: self.quad(*q)
 def cone(self,x,y,z,r,h,sides=9):
  for i in range(sides):
   a=2*math.pi*i/sides;b=2*math.pi*(i+1)/sides
   self.tri((x+r*math.cos(a),y,z+r*math.sin(a)),(x,y+h,z),(x+r*math.cos(b),y,z+r*math.sin(b)))
 def sphere(self,x,y,z,r):
  def pt(a,b): return (x+r*math.sin(a)*math.cos(b),y+r*math.cos(a),z+r*math.sin(a)*math.sin(b))
  for i in range(8):
   for j in range(12):
    a=i*math.pi/8;b=j*math.pi/6;c=(i+1)*math.pi/8;d=(j+1)*math.pi/6
    self.quad(pt(a,b),pt(c,b),pt(c,d),pt(a,d))
def generate(path):
 rng=random.Random(142); blob=bytearray()
 gl={'asset':{'version':'2.0','generator':'Civilis procedural art'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':[],'accessors':[],'bufferViews':[]}
 def add_data(vals,position=False):
  offset=len(blob); blob.extend(struct.pack('<'+'f'*len(vals),*vals)); view=len(gl['bufferViews']);gl['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':len(vals)*4,'target':34962})
  acc={'bufferView':view,'componentType':5126,'count':len(vals)//3,'type':'VEC3'}
  if position: acc.update(min=[min(vals[i::3]) for i in range(3)],max=[max(vals[i::3]) for i in range(3)])
  gl['accessors'].append(acc); return len(gl['accessors'])-1
 def mesh(parts):
  primitives=[]
  for m,color,rough in parts:
   if not m.p: continue
   material=len(gl['materials']);gl['materials'].append({'doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':list(color)+[1],'metallicFactor':0,'roughnessFactor':rough}})
   primitives.append({'attributes':{'POSITION':add_data(m.p,True),'NORMAL':add_data(m.n)},'material':material})
  gl['meshes'].append({'primitives':primitives});return len(gl['meshes'])-1
 def node(name,m,translation=None,scale=None):
  d={'name':name,'mesh':m}
  if translation is not None:d['translation']=translation
  if scale is not None:d['scale']=scale
  gl['scenes'][0]['nodes'].append(len(gl['nodes']));gl['nodes'].append(d)
 colors=[(.18,.30,.095),(.09,.20,.065),(.29,.36,.12),(.40,.34,.22),(.29,.29,.27),(.68,.55,.31)]
 terrain=[Mesh() for _ in colors]; water=Mesh(); trunks=Mesh(); foliage=Mesh(); stones=Mesh()
 for z in range(N-1):
  for x in range(N-1):
   h=elevation(x+.5,z+.5)
   if h<-.03:continue
   i=5 if h<.10 else 4 if h>.76 else rng.choices([0,1,2,3],[5,3,3,1])[0]
   a=(x-48,height(x,z),z-48);b=(x-48,height(x,z+1),z+1-48);c=(x+1-48,height(x+1,z+1),z+1-48);d=(x+1-48,height(x+1,z),z-48)
   terrain[i].quad(a,b,c,d)
   if h>.17 and h<.74 and not river(x,z) and rng.random()<.16:
    X=x-48; Z=z-48;Y=height(x,z); H=rng.uniform(.9,2.6)
    trunks.box(X,Y,Z,.12,H*.6,.12); foliage.cone(X,Y+H*.25,Z,H*.32,H*.85);foliage.cone(X,Y+H*.55,Z,H*.24,H*.65)
   elif h>.2 and rng.random()<.025: stones.sphere(x-48,height(x,z),z-48,.25)
 water.quad((-85,-.12,-85),(-85,-.12,85),(85,-.12,85),(85,-.12,-85))
 stream=Mesh()
 for z in range(9,71):
  a=river_x(z)-48;b=river_x(z+1)-48
  stream.quad((a-1.2,.28,z-48),(b-1.2,.28,z+1-48),(b+1.2,.28,z+1-48),(a+1.2,.28,z-48))
 node('terrain',mesh([(m,c,.95) for m,c in zip(terrain,colors)]+[(trunks,(.19,.10,.045),.95),(foliage,(.075,.22,.085),.9),(stones,(.37,.38,.37),.95)]))
 node('water',mesh([(water,(.025,.19,.28),.2),(stream,(.045,.32,.37),.3)]))
 body=Mesh();skin=Mesh();hair=Mesh()
 body.box(0,.45,0,.32,.54,.22);body.box(-.10,0,0,.12,.48,.13);body.box(.10,0,0,.12,.48,.13)
 skin.box(-.23,.45,0,.10,.48,.12);skin.box(.23,.45,0,.10,.48,.12);skin.sphere(0,1.08,0,.17);hair.sphere(0,1.16,0,.15)
 citizen=mesh([(body,(.60,.27,.095),.9),(skin,(.72,.43,.25),.8),(hair,(.055,.035,.02),.95)])
 hut=Mesh();roof=Mesh();hut.box(0,0,0,1.3,.85,1.3);roof.cone(0,.85,0,1.05,.65,8)
 house=mesh([(hut,(.33,.16,.07),.95),(roof,(.51,.38,.14),.95)])
 for i in range(500):
  node('citizen_'+str(i),citizen,[0,-30,0],[.001]*3);node('house_'+str(i),house,[0,-30,0],[.001]*3)
 gl['buffers']=[{'byteLength':len(blob)}]
 js=json.dumps(gl,separators=(',',':')).encode();js+=b' '*((-len(js))%4);blob.extend(b'\0'*((-len(blob))%4))
 with open(path,'wb') as f:
  f.write(struct.pack('<4sII',b'glTF',2,12+8+len(js)+8+len(blob)));f.write(struct.pack('<I4s',len(js),b'JSON'));f.write(js);f.write(struct.pack('<I4s',len(blob),b'BIN\0'));f.write(blob)
 return path
