"""Deterministic, bounded local planning for CIVILIS. No model can bypass world rules."""
from terrain import land
RES=('food','wood','stone','clay','water')
def urgent(p):
 s=p['stock']
 if p['thirst']>=48:return 'drink' if s['water']>=1 else 'gather'
 if p['hunger']>=48:return 'eat' if s['food']>=1 else 'gather'
 if p['energy']<27:return 'rest'
 return None
def resource_target(w,p):
 s=p['stock'];t=w.tile(p)
 if s['water']<2 or p['thirst']>=48:return 'water'
 if s['food']<2 or p['hunger']>=48:return 'food'
 if 'stone tools' not in p['knowledge'] and s['stone']<6:return 'stone'
 if 'fire' not in p['knowledge'] and s['wood']<6:return 'wood'
 if 'shelter' not in p['knowledge'] and s['wood']<12:return 'wood'
 if 'farming' not in p['knowledge'] and s['food']<8:return 'food'
 if 'pottery' not in p['knowledge'] and s['clay']<8:return 'clay'
 return min(RES,key=lambda r:s[r]/(8 if r in ('food','water') else 12))
def feasible(w,p,tech):
 s=p['stock'];k=p['knowledge'];others=[q for q in w.alive() if q['id']!=p['id'] and w.near(p,q)]
 actions=['gather','explore','rest','culture']
 if s['food']>=1:actions.append('eat')
 if s['water']>=1:actions.append('drink')
 if p['age']>=12:
  if any(t not in k and all(x in k for x in req) and all(s[r]>=v for r,v in cost.items()) for t,(req,cost) in tech.items()):actions.append('research')
  if 'shelter' in k and s['wood']>=6 and len(w.buildings)<500 and not any(b['owner']==p['id'] for b in w.buildings):actions.append('build')
  if 'farming' in k and s['food']>=1 and w.tile(p).get('food',0)<26:actions.append('farm')
  if 'boats' in k and s['wood']>=2:actions.append('travel')
 if others:
  actions.append('socialize')
  if p['age']>=18:actions.extend(['trade','govern'])
 return actions
def choose(w,p,tech):
 need=urgent(p)
 if need:return need,'Immediate physical need'
 s=p['stock'];traits=p['traits'];k=p['knowledge']
 if s['food']<2 or s['water']<2:return 'gather','Maintain survival reserves'
 actions=feasible(w,p,tech)
 scores={'gather':2.3,'explore':1.0,'rest':.3,'culture':.6+traits['curiosity'],'research':3.0+traits['curiosity']*2,'build':4.2,'farm':2.0,'trade':1.1,'socialize':1.8+traits['empathy']*2,'govern':1.0+traits['ambition']*2,'travel':.8}
 if p['energy']<55:scores['rest']=2.8
 if p['hunger']>24:scores['eat']=2.6
 if p['thirst']>24:scores['drink']=3.0
 if p['partner']<0:scores['socialize']=scores.get('socialize',1)+.7
 if p['group']:scores['govern']+=.35
 if p['stock'].get(resource_target(w,p),0)<5:scores['gather']+=1.0
 weights=[max(.03,scores.get(a,.04))**2 for a in actions]
 a=w.rng.choices(actions,weights=weights)[0]
 return a,{'research':'Test a feasible discovery','build':'Construct a shelter with existing materials','socialize':'Build trust and exchange knowledge','gather':'Acquire '+resource_target(w,p),'govern':'Coordinate nearby community','trade':'Exchange available resources','farm':'Replenish local food','explore':'Explore neighboring terrain','culture':'Share symbols and traditions','travel':'Explore by available boat','rest':'Recover energy','eat':'Reduce hunger','drink':'Reduce thirst'}.get(a,a)
def move_toward(w,p,resource):
 x,z=p['x'],p['z'];opts=[(x+dx,z+dz) for dx,dz in ((0,1),(0,-1),(1,0),(-1,0)) if land(x+dx,z+dz)]
 if not opts:return False
 def score(v):
  a,b=v;stock=w.tiles.get(f'{a},{b}',{}).get(resource,0)
  nearby=max((w.tiles.get(f'{a+dx},{b+dz}',{}).get(resource,0) for dx,dz in ((0,0),(0,1),(0,-1),(1,0),(-1,0))),default=0)
  return stock+nearby*.35+w.rng.random()*.2
 p['x'],p['z']=max(opts,key=score);return True
def snapshot_person(p):
 return {'x':p['x'],'z':p['z'],'stock':dict(p['stock']),'health':p['health'],'hunger':p['hunger'],'thirst':p['thirst'],'energy':p['energy'],'knowledge':len(p['knowledge']),'relations':sum(p['relations'].values()),'group':p['group'],'partner':p['partner'],'wealth':p['wealth']}
def trace(w,p,before,requested,source,reason,counts):
 after=snapshot_person(p);moves=[before['x'],before['z']]!=[after['x'],after['z']]
 delta={k:round(after['stock'][k]-before['stock'][k],2) for k in RES if abs(after['stock'][k]-before['stock'][k])>.005}
 changes=[]
 if moves:changes.append(f"Moved ({before['x']},{before['z']}) → ({after['x']},{after['z']})")
 if delta:changes.append(', '.join(f'{k} {v:+g}' for k,v in delta.items()))
 for k in ('health','hunger','thirst','energy'):
  d=round(after[k]-before[k],1)
  if d and (k!='energy' or p['action']=='rest'):changes.append(f'{k} {d:+g}')
 if after['knowledge']>before['knowledge']:changes.append('Learned '+p['knowledge'][-1])
 if after['relations']!=before['relations']:changes.append('Relationship updated')
 if after['group']!=before['group']:changes.append('Joined '+after['group'])
 if after['partner']!=before['partner']:changes.append('Family formed')
 if len(w.buildings)>counts[0]:changes.append('Shelter constructed')
 if getattr(w,'trade_count',0)>counts[1]:changes.append('Exchange completed')
 if p['action']=='research' and not changes:changes.append('Experiment attempted')
 if p['action']=='culture' and not changes:changes.append('Shared a cultural symbol')
 if p['action']=='farm' and delta:changes.append('Cultivated local food')
 result={'day':w.day,'requested':requested,'action':p['action'],'source':source,'reason':str(reason)[:180],'status':'; '.join(changes) if changes else 'No feasible effect','from':[before['x'],before['z']],'to':[after['x'],after['z']],'resource_delta':delta}
 p['activity']=result;p['trace']=(p.get('trace',[])+[result])[-60:]
 return result
