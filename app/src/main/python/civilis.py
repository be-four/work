"""CIVILIS deterministic, bounded world engine. All quantities are simulated."""
import json, math, random, sqlite3, threading, time
from collections import Counter
from terrain import elevation, river, land
from gemini import Gemini
import agent_logic as brain
import pure_agents as pure

TECH = {
 'fire': ([], {'wood': 3}), 'stone tools': ([], {'stone': 3}),
 'shelter': (['stone tools'], {'wood': 6}), 'farming': (['stone tools'], {'food': 4}),
 'pottery': (['fire'], {'clay': 4}), 'boats': (['stone tools','shelter'], {'wood': 10}),
 'writing': (['pottery'], {'clay': 3}), 'currency': (['writing'], {'stone': 4}),
 'metallurgy': (['fire','stone tools'], {'stone': 12,'wood': 8}),
 'engineering': (['metallurgy','writing'], {'stone': 16,'wood': 10}),
 'electricity': (['engineering'], {'stone': 20,'wood': 10}),
 'computing': (['electricity'], {'stone': 30})
}
RES = ('food','wood','stone','clay','water')
ACTIONS = ('gather','drink','eat','rest','explore','socialize','research','build','farm','trade','govern','culture','travel')
N=96
def clamp(x,a=0,b=100): return max(a,min(b,x))
def empty_stock(): return {k:0.0 for k in RES}

class World:
 def __init__(self,seed=142):
  self.rng=random.Random(seed)
  self.seed=seed; self.day=0; self.next_id=50; self.weather='clear'
  self.people=[]; self.tiles={}; self.events=[]; self.groups={}; self.tech=[]
  self.history=[]; self.births=0; self.deaths=0; self.lexicon={}
  self.ai_calls=0; self.ai_status='Offline'; self.ai_cursor=0; self.pending={}; self.pending_meta={}; self.trade_count=0; self.disasters=[]
  self.buildings=[]; self.market={k:1.0 for k in RES}
  for z in range(N):
   for x in range(N):
    if land(x,z):
     h=elevation(x,z)
     self.tiles[f'{x},{z}']={'food':round(3+12*self.rng.random(),2),'wood':round(3+18*self.rng.random(),2),'stone':round(4+15*h,2),'clay':round(2+8*self.rng.random(),2),'water':100 if river(x,z) else 8.0}
  starts=[(x,z) for x in range(20,45) for z in range(24,49) if land(x,z) and not river(x,z)]
  for i in range(50):
   x,z=self.rng.choice(starts); self.people.append(self.person(i,'M' if i<25 else 'F',x,z,self.rng.randint(18,35)))
  self.log('World founded by 50 people; no institutions or technology.')
 def person(self,i,sex,x,z,age,parents=None):
  traits={k:round(self.rng.random(),3) for k in ('curiosity','empathy','ambition','caution')}
  if parents:
   traits={k:round(clamp((parents[0]['traits'][k]+parents[1]['traits'][k])/2+self.rng.uniform(-.12,.12),0,1),3) for k in traits}
  return {'id':i,'name':('Aru' if sex=='M' else 'Era')+'-'+str(i+1),'sex':sex,'age':age,'x':x,'z':z,'health':100.,'hunger':10.,'thirst':10.,'energy':90.,'traits':traits,'stock':empty_stock(),'skills':{},'knowledge':[],'memory':[],'relations':{},'group':'','wealth':0.,'goal':'Survive and learn','action':'explore','partner':-1,'children':[],'last_birth':-1000,'alive':True}
 def log(self,s):
  self.events.append({'day':self.day,'text':str(s)[:240]}); self.events=self.events[-250:]
 def remember(self,p,s):
  p['memory']=(p['memory']+[str(s)[:180]])[-24:]
 def alive(self): return [p for p in self.people if p['alive']]
 def tile(self,p): return self.tiles.get(f"{p['x']},{p['z']}",{})
 def near(self,p,q,d=5): return abs(p['x']-q['x'])+abs(p['z']-q['z'])<=d
 def move(self,p):
  x,z=p['x'],p['z']; opts=[(x+dx,z+dz) for dx,dz in [(0,1),(0,-1),(1,0),(-1,0)] if land(x+dx,z+dz)]
  if opts: p['x'],p['z']=self.rng.choice(opts)
 def decide(self,p): return brain.choose(self,p,TECH)[0]
 def discover(self,p):
  possible=[(k,cost) for k,(req,cost) in TECH.items() if k not in p['knowledge'] and all(x in p['knowledge'] for x in req) and all(p['stock'][r]>=v for r,v in cost.items())]
  if not possible: return
  k,cost=self.rng.choice(possible)
  for r,v in cost.items(): p['stock'][r]-=v
  progress=p['skills'].get(k,0)+1; p['skills'][k]=progress
  if progress>=2:
   p['knowledge'].append(k)
   if k not in self.tech: self.tech.append(k); self.log(p['name']+' discovered '+k)
 def act(self,p,a,others):
  if a not in ACTIONS: a=self.decide(p)
  if p['age']<12 and a in ('govern','research','build','travel','trade'): a='rest' if p['energy']<60 else 'gather'
  p['action']=a; s=p['stock']; t=self.tile(p)
  if a=='gather':
   resource=brain.resource_target(self,p)
   amount=min(3.,t.get(resource,0),max(0,18-s[resource]))
   if amount>.05: t[resource]-=amount; s[resource]+=amount
   else: brain.move_toward(self,p,resource); p['action']='explore'
  elif a=='drink' and s['water']>=1: s['water']-=1; p['thirst']=clamp(p['thirst']-45)
  elif a=='eat' and s['food']>=1: s['food']-=1; p['hunger']=clamp(p['hunger']-45)
  elif a=='rest': p['energy']=clamp(p['energy']+32)
  elif a=='explore': self.move(p)
  elif a=='travel':
   if 'boats' in p['knowledge'] and s['wood']>=2 and self.rng.random()<.1:
    coast=[(x,z) for x,z in [(75,25),(72,72),(22,76)] if land(x,z)]
    if coast: p['x'],p['z']=self.rng.choice(coast); s['wood']-=2
   else: self.move(p)
  elif a=='research' and p['age']>=12: self.discover(p)
  elif a=='build' and 'shelter' in p['knowledge'] and s['wood']>=6 and len(self.buildings)<500 and not any(b['owner']==p['id'] for b in self.buildings):
   s['wood']-=6; self.buildings.append({'id':len(self.buildings),'x':p['x'],'z':p['z'],'owner':p['id'],'type':'house'}); self.log(p['name']+' built shelter')
  elif a=='farm' and 'farming' in p['knowledge'] and s['food']>=1:
   s['food']-=1; t['food']=min(30,t['food']+5)
  elif a=='culture':
   word=self.rng.choice(['ka','mu','ta','ro'])+self.rng.choice(['na','li','su','ke'])
   meaning=self.rng.choice(RES); self.lexicon.setdefault(word,meaning)
   self.remember(p,'Symbol '+word+' means '+self.lexicon[word])
   if p['group']:
    g=self.groups[p['group']]; customs=g.setdefault('customs',{})
    theme=self.rng.choice(['river stewardship','ancestor remembrance','seasonal gathering','sky observation'])
    customs[theme]=customs.get(theme,0)+1
    g['belief']=max(customs,key=customs.get)
  elif a in ('socialize','trade','govern'):
   nearby=[q for q in others if q['id']!=p['id'] and q['alive'] and self.near(p,q)]
   if not nearby: self.move(p); return
   q=self.rng.choice(nearby); qid=str(q['id']); pid=str(p['id'])
   p['relations'][qid]=clamp(p['relations'].get(qid,0)+self.rng.randint(1,5),-100,100)
   q['relations'][pid]=clamp(q['relations'].get(pid,0)+2,-100,100)
   if a=='socialize':
    self.remember(p,'Spoke with '+q['name'])
    if q['knowledge'] and self.rng.random()<.5:
     k=self.rng.choice(q['knowledge'])
     if k not in p['knowledge'] and all(x in p['knowledge'] for x in TECH[k][0]): p['knowledge'].append(k)
    if p['age']>=18 and q['age']>=18 and p['sex']!=q['sex'] and p['partner']<0 and q['partner']<0 and p['relations'][qid]>20:
     p['partner']=q['id']; q['partner']=p['id']; self.log(p['name']+' and '+q['name']+' formed a family')
   elif a=='trade':
    offer=max(RES,key=lambda r:s[r]); want=max(RES,key=lambda r:q['stock'][r]-s[r])
    if offer!=want and s[offer]>=2 and q['stock'][want]>=2 and q['stock'][offer]<18 and s[want]<18:
     s[offer]-=1; q['stock'][offer]+=1; q['stock'][want]-=1; s[want]+=1
     self.trade_count=getattr(self,'trade_count',0)+1
     self.market[want]=min(10,self.market[want]+.02); self.market[offer]=max(.2,self.market[offer]-.01)
     if 'currency' in p['knowledge']: p['wealth']+=.1; q['wealth']+=.1
   elif p['age']>=18:
    if not p['group'] and q['group']: p['group']=q['group']
    elif not p['group'] and not q['group'] and p['relations'][qid]>5:
     gid='Clan '+str(p['id']); self.groups[gid]={'leader':p['id'],'law':'Share food','treasury':0,'belief':'Nature','alliances':[]}
     p['group']=q['group']=gid; self.log(gid+' founded')
    elif p['group'] and p['group']==q['group']:
     g=self.groups[p['group']]
     if self.day%30==0:
      members=[v for v in others if v['group']==p['group'] and v['alive']]
      votes=Counter()
      for voter in members:
       candidate=max(members,key=lambda v:voter['relations'].get(str(v['id']),0)+v['traits']['empathy']*3+v['traits']['ambition'])
       votes[candidate['id']]+=1
      g['leader']=votes.most_common(1)[0][0]; g['votes']=dict(votes); g['law']='Protect shared water' if self.weather=='drought' else 'Share food'
      g.setdefault('constitution',['Leadership by vote','Shared resources protected','Trade by consent'])
     if s['food']>5: s['food']-=.1; g['treasury']+=.1
    elif p['group'] and q['group'] and p['group']!=q['group']:
     g=self.groups[p['group']]
     other=self.groups[q['group']]
     if self.rng.random()<.25 and q['group'] not in g['alliances'] and q['relations'].get(pid,0)>4:
      g['alliances'].append(q['group']); other['alliances'].append(p['group']); self.log(p['group']+' agreed an alliance with '+q['group'])
     elif self.weather=='drought' and t.get('water',0)<2 and q['group'] not in g['alliances']:
      g['tension']=g.get('tension',0)+1; other['tension']=other.get('tension',0)+1
      if g['tension']%5==0:self.log('Resource dispute involving '+p['group']+' and '+q['group'])
  if a!='rest': p['energy']=clamp(p['energy']-4)
 def step(self,advice=None):
  self.day+=1; people=self.alive(); self.rng.shuffle(people)
  if self.day%15==1:
   self.weather=self.rng.choices(['clear','rain','drought','storm'],[6,3,1,1])[0]; self.log('Weather: '+self.weather)
  for t in self.tiles.values():
   t['food']=min(30,t['food']+(.025 if self.weather=='drought' else .12))
   t['wood']=min(30,t['wood']+.035); t['water']=min(100,t['water']+(.02 if self.weather=='drought' else .35))
  if self.day%90==0 and self.rng.random()<.4:
   event=self.rng.choice(['flood','wildfire','illness']); self.disasters=(getattr(self,'disasters',[])+[{'day':self.day,'type':event}])[-30:]; self.log('Natural event: '+event)
   for p in people:
    if self.rng.random()<.08:
     p['health']=clamp(p['health']-8)
     if event=='wildfire':self.tile(p)['wood']*=.5
     if event=='flood':self.tile(p)['food']*=.5
  pending=getattr(self,'pending',{}); self.pending={}
  meta=getattr(self,'pending_meta',{}); self.pending_meta={}
  for p in people:
   if not p['alive']: continue
   p['age']+=1/365; p['hunger']=clamp(p['hunger']+6); p['thirst']=clamp(p['thirst']+9)
   local,reason=brain.choose(self,p,TECH); key=str(p['id']); proposed=(advice or {}).get(p['id'],pending.get(key)); source='Python planner'; choice=local
   if proposed is not None:
    if proposed in brain.feasible(self,p,TECH) and (not brain.urgent(p) or proposed==brain.urgent(p)):
     choice=proposed; source='Gemini' if key in meta else 'External simulation advice'; reason=meta.get(key,{}).get('reason','Validated advisory action')
    else: reason='Advisory action rejected; '+reason
   before=brain.snapshot_person(p); counts=(len(self.buildings),getattr(self,'trade_count',0))
   self.act(p,choice,people)
   brain.trace(self,p,before,proposed or choice,source,reason,counts)
   stress=(p['hunger']>85)+(p['thirst']>85)+(p['energy']<5)
   p['health']=clamp(p['health']-stress*3+(.6 if not stress else 0))
   if self.weather=='storm' and self.rng.random()<.003: p['health']=clamp(p['health']-15); self.remember(p,'Injured in storm')
   if p['health']<=0 or p['age']>90:
    p['alive']=False; self.deaths+=1; self.log(p['name']+' died')
    partner=next((q for q in people if q['id']==p['partner'] and q['alive']),None)
    if partner:partner['partner']=-1
  lookup={p['id']:p for p in people}
  count=len(self.alive())
  for p in people:
   q=lookup.get(p['partner'])
   if count>=500: break
   if p['alive'] and q and q['alive'] and p['sex']=='F' and 18<=p['age']<=45 and p['health']>75 and q['health']>75 and p['last_birth']+400<self.day and p['stock']['food']>=3 and self.rng.random()<.003:
    child=self.person(self.next_id,self.rng.choice(['M','F']),p['x'],p['z'],0,[p,q]); self.next_id+=1; self.people.append(child)
    p['last_birth']=self.day; p['children'].append(child['id']); q['children'].append(child['id']); self.births+=1; count+=1; self.log('Birth: '+child['name'])
  if self.day%10==0: self.history=(self.history+[{'day':self.day,'population':count,'wealth':sum(p['wealth'] for p in people),'food':round(sum(p['stock']['food'] for p in people),1)}])[-365:]
 def snapshot(self):
  alive=self.alive()
  return {'day':self.day,'weather':self.weather,'population':len(alive),'births':self.births,'deaths':self.deaths,'citizens':alive,'groups':self.groups,'technology':self.tech,'events':self.events[-60:],'buildings':self.buildings,'history':self.history,'lexicon':self.lexicon,'market':self.market,'resources':{k:round(sum(t[k] for t in self.tiles.values()),1) for k in RES},'ai_calls':self.ai_calls,'ai_status':self.ai_status,'trade_count':getattr(self,'trade_count',0),'disasters':getattr(self,'disasters',[]),'pure_mode':getattr(self,'pure_mode',False),'round_done':len(getattr(self,'round_done',[])),'round_total':len(getattr(self,'round_ids',[])),'thinking_id':getattr(self,'thinking_id',-1)}
 def save(self,path):
  data={k:v for k,v in self.__dict__.items() if k!='rng'}
  data['random_state']=self.rng.getstate()
  with sqlite3.connect(path) as db:
   db.execute('CREATE TABLE IF NOT EXISTS saves (id INTEGER PRIMARY KEY, data TEXT NOT NULL)')
   db.execute('INSERT OR REPLACE INTO saves VALUES (1,?)',(json.dumps(data),))
 @classmethod
 def load(cls,path):
  with sqlite3.connect(path) as db:
   row=db.execute('SELECT data FROM saves WHERE id=1').fetchone()
  if not row: raise ValueError('Missing save')
  data=json.loads(row[0]); state=data.pop('random_state')
  w=cls.__new__(cls); w.__dict__.update(data); w.rng=random.Random()
  w.rng.setstate((state[0],tuple(state[1]),state[2])); return w

_lock=threading.RLock()
_world=None
_api=Gemini()
def initialize(path):
 global _world
 with _lock:
  if _world is None:
   try: _world=World.load(path)
   except (sqlite3.Error,ValueError): _world=World()
  return json.dumps(_world.snapshot())
def reset(path,seed=142):
 global _world
 with _lock:
  _world=World(int(seed)); _world.save(path); return json.dumps(_world.snapshot())
def tick(path):
 with _lock:
  _world.step()
  if _world.day%5==0: _world.save(path)
  return json.dumps(_world.snapshot())
def save(path):
 with _lock: _world.save(path)
def configure(key,model,budget):
 _api.configure(str(key),str(model),int(budget))
def list_models(key): return json.dumps(_api.models(str(key)))
def think():
 with _lock:
  people=_world.alive()
  if not people: return
  p=people[_world.ai_cursor%len(people)]; _world.ai_cursor+=1
  ident=p['id']; original=_world; observed_day=_world.day
  context={k:p[k] for k in ('name','age','traits','hunger','thirst','energy','stock','knowledge','memory','goal')}
  context['weather']=_world.weather; context['local_resources']=dict(_world.tile(p)); context['feasible_actions']=brain.feasible(_world,p,TECH)
  context=json.loads(json.dumps(context)); allowed=tuple(context['feasible_actions'])
 result,status=_api.decide(context,allowed)
 with _lock:
  if original is not _world: return
  _world.ai_status=status; _world.ai_calls=_api.calls
  if result and _world.day-observed_day<=120:
   target=next((v for v in _world.alive() if v['id']==ident),None)
   if target:
    target['goal']=str(result.get('goal','Survive'))[:120]
    _world.remember(target,'Gemini: '+str(result.get('reason',''))[:150])
    if result['action'] in ACTIONS:
     _world.pending=getattr(_world,'pending',{}); _world.pending[str(ident)]=result['action']
     _world.pending_meta=getattr(_world,'pending_meta',{}); _world.pending_meta[str(ident)]={'reason':str(result.get('reason',''))[:180],'day':observed_day}
def intervene(kind,target,value,path):
 with _lock:
  if kind=='weather' and value in ('clear','rain','drought','storm'): _world.weather=value
  elif kind=='resource' and target in RES:
   for t in _world.tiles.values(): t[target]=clamp(t[target]+float(value),0,100)
  elif kind in ('health','food','water'):
   p=next((p for p in _world.alive() if p['id']==int(target)),None)
   if p:
    if kind=='health': p['health']=clamp(float(value))
    else: p['stock'][kind]=clamp(float(value),0,18)
  else: return json.dumps(_world.snapshot())
  _world.log('Observer intervention: '+kind); _world.save(path); return json.dumps(_world.snapshot())

# Production app calls these strict experiment entrypoints only. Legacy step is retained for comparison tests.
_generation=0
_inflight=False
def new_experiment(seed=142):
 w=World(seed);w.pure_mode=True;w.round_ids=[];w.round_done=[];w.thinking_id=-1;w.ai_status='Waiting for API profile'
 for p in w.people:p['action']='waiting';p['goal']='';p['reflection']='';p['trace']=[]
 return w
def initialize_pure(path):
 global _world
 with _lock:
  if _world is None:
   try:
    _world=World.load(path)
    if not getattr(_world,'pure_mode',False):raise ValueError('Not a pure experiment')
   except (sqlite3.Error,ValueError):_world=new_experiment()
   _world.thinking_id=-1;_world.ai_status='Paused; no autonomous fallback'
   _world.save(path)
  return json.dumps(_world.snapshot())
def reset_pure(path,seed=142):
 global _world,_generation
 with _lock:
  _generation+=1;_world=new_experiment(int(seed));_world.save(path);return json.dumps(_world.snapshot())
def cancel_pure():
 global _generation
 with _lock:
  _generation+=1
  if _world:
   _world.thinking_id=-1;_world.ai_status='Paused; no autonomous fallback'
def pure_snapshot():
 with _lock:return json.dumps(_world.snapshot())
def configure_pure(key,model,budget):
 cancel_pure();configure(key,model,budget)
def reserve_request(path,budget):
 # Durable global daily cap across all five profiles and world resets, not quota rotation.
 today=int(time.time()/86400)
 with sqlite3.connect(path,timeout=10) as db:
  db.execute('CREATE TABLE IF NOT EXISTS api_usage (day INTEGER PRIMARY KEY, calls INTEGER NOT NULL)')
  db.execute('BEGIN IMMEDIATE')
  row=db.execute('SELECT calls FROM api_usage WHERE day=?',(today,)).fetchone();n=row[0] if row else 0
  if n>=budget:return False
  db.execute('INSERT OR REPLACE INTO api_usage VALUES (?,?)',(today,n+1))
  return True
def request_count(path):
 with sqlite3.connect(path) as db:
  db.execute('CREATE TABLE IF NOT EXISTS api_usage (day INTEGER PRIMARY KEY, calls INTEGER NOT NULL)')
  row=db.execute('SELECT calls FROM api_usage WHERE day=?',(int(time.time()/86400),)).fetchone()
  return row[0] if row else 0
def pure_tick(path):
 global _inflight
 with _lock:
  w=_world
  if _inflight:return json.dumps(w.snapshot())
  if not w.round_ids:
   w.round_ids=[p['id'] for p in w.alive()];w.rng.shuffle(w.round_ids);w.round_done=[]
  remaining=[i for i in w.round_ids if i not in w.round_done]
  if not remaining:
   w.ai_status='Experiment has no living agents';return json.dumps(w.snapshot())
  ident=remaining[0];p=next((p for p in w.alive() if p['id']==ident),None)
  if p is None:
   w.round_done.append(ident);return json.dumps(w.snapshot())
  context=json.loads(json.dumps(pure.describe(w,p,TECH)));gen=_generation
  w.thinking_id=ident;w.ai_status='Awaiting Gemini decision for '+p['name'];_inflight=True
 try:
  result,status,model=_api.pure_decide(context,pure.ACTIONS,lambda budget:reserve_request(path,budget))
  with _lock:
   if w is not _world or gen!=_generation:return json.dumps(_world.snapshot())
   w.thinking_id=-1;w.ai_status=status;w.ai_calls=request_count(path)
   if result is None:
    w.save(path);return json.dumps(w.snapshot())
   pure.apply(w,p,result,TECH,model);w.round_done.append(ident)
   if len(w.round_done)==len(w.round_ids):
    pure.finish_round(w);w.round_ids=[];w.round_done=[];w.log('All living round participants submitted Gemini decisions')
   w.save(path);return json.dumps(w.snapshot())
 finally:
  with _lock:_inflight=False
