"""Strict LLM-only experiment. Python exposes physics, never chooses a citizen action."""
import json, math
from terrain import land,river
from agent_logic import snapshot_person,trace
ACTIONS=('wait','move','gather','eat','drink','rest','speak','research','build','farm','trade','propose_family','accept_family','found_clan','join_clan','vote','propose_alliance','accept_alliance','culture','travel','start_family')
RES=('food','wood','stone','clay','water')
def cap(v,a=0,b=100):return max(a,min(b,v))
def integer(v):return type(v) is int
def near(p,q,d=3):return abs(p['x']-q['x'])+abs(p['z']-q['z'])<=d
def describe(w,p,tech):
 x,z=p['x'],p['z']
 tiles=[]
 for a in range(max(0,x-3),min(96,x+4)):
  for b in range(max(0,z-3),min(96,z+4)):
   t=w.tiles.get(f'{a},{b}')
   if t is not None:tiles.append({'x':a,'z':b,'resources':{r:round(v,1) for r,v in t.items()},'river':river(a,b)})
 others=[{'id':q['id'],'name':q['name'],'x':q['x'],'z':q['z'],'action':q['action'],'group':q['group'],'trust':p['relations'].get(str(q['id']),0)} for q in w.alive() if q['id']!=p['id'] and near(p,q,5)]
 return {'id':p['id'],'name':p['name'],'age':round(p['age'],2),'sex':p['sex'],'day':w.day,'weather':w.weather,'x':x,'z':z,'health':p['health'],'hunger':p['hunger'],'thirst':p['thirst'],'energy':p['energy'],'inventory':p['stock'],'traits':p['traits'],'knowledge':p['knowledge'],'research_progress':p['skills'],'goal':p['goal'],'group':p['group'],'partner':p['partner'],'offers':p.get('offers',[])[-10:],'messages':p.get('messages',[])[-15:],'reflection':p.get('reflection',''),'memories':p['memory'][-18:],'recent_results':p.get('trace',[])[-6:],'nearby_citizens':others[:25],'visible_tiles':tiles,'known_technology_rules':{k:{'requires':req,'cost':cost} for k,(req,cost) in tech.items() if all(x in p['knowledge'] for x in req)},'clan':w.groups.get(p['group'],{}),'own_shelter':any(b['owner']==p['id'] for b in w.buildings)}
def resolve(w,p,d,tech):
 a=d['action'];s=p['stock'];t=w.tile(p);p['action']=a
 def fail(msg):return False,msg
 def done(msg):return True,msg
 def target():
  return next((q for q in w.alive() if q['id']==d.get('target_id') and q['id']!=p['id'] and near(p,q)),None)
 if a=='wait':return done('Chose to wait')
 if a=='move':
  x,z=d.get('x'),d.get('z')
  if not integer(x) or not integer(z) or abs(x-p['x'])+abs(z-p['z'])!=1 or not land(x,z):return fail('Destination must be an adjacent land tile')
  p['x'],p['z']=x,z
 elif a=='gather':
  r=d.get('resource')
  if r not in RES:return fail('Unknown resource')
  amount=min(3.,t.get(r,0),max(0,18-s[r]))
  if amount<=.01:return fail('No available resource or inventory full')
  t[r]-=amount;s[r]+=amount
 elif a in ('eat','drink'):
  r='food' if a=='eat' else 'water';need='hunger' if a=='eat' else 'thirst'
  if s[r]<1:return fail('Missing '+r)
  s[r]-=1;p[need]=cap(p[need]-45)
 elif a=='rest':p['energy']=cap(p['energy']+32)
 elif a=='speak':
  q=target();msg=d.get('message','').strip()
  if not q or not msg:return fail('Select nearby citizen and message')
  q['messages']=(q.get('messages',[])+[{'from':p['id'],'day':w.day,'message':msg[:250]}])[-40:]
  w.remember(p,'Said to '+q['name']+': '+msg[:120]);w.remember(q,p['name']+' said: '+msg[:120])
  p['relations'][str(q['id'])]=cap(p['relations'].get(str(q['id']),0)+1,-100,100)
 elif a=='research':
  k=d.get('technology')
  if k not in tech or k in p['knowledge']:return fail('Unknown or already learned technology')
  req,cost=tech[k]
  if not all(x in p['knowledge'] for x in req) or not all(s[r]>=v for r,v in cost.items()):return fail('Missing research prerequisites or resources')
  for r,v in cost.items():s[r]-=v
  p['skills'][k]=p['skills'].get(k,0)+1
  if p['skills'][k]>=2:
   p['knowledge'].append(k)
   if k not in w.tech:w.tech.append(k);w.log(p['name']+' discovered '+k)
 elif a=='build':
  if 'shelter' not in p['knowledge'] or s['wood']<6 or len(w.buildings)>=500 or any(b['owner']==p['id'] for b in w.buildings) or river(p['x'],p['z']):return fail('Cannot build shelter here or missing materials/knowledge')
  s['wood']-=6;w.buildings.append({'id':len(w.buildings),'x':p['x'],'z':p['z'],'owner':p['id'],'type':'house'});w.log(p['name']+' built a shelter')
 elif a=='farm':
  if 'farming' not in p['knowledge'] or s['food']<1 or t['food']>=29:return fail('Farming prerequisites unmet')
  s['food']-=1;t['food']=min(30,t['food']+5)
 elif a=='trade':
  q=target();give=d.get('resource');take=d.get('receive')
  if not q or give not in RES or take not in RES or give==take:return fail('Invalid trade')
  if s[give]<1 or q['stock'][take]<1 or s[take]>=17 or q['stock'][give]>=17:return fail('Trade inventory insufficient')
  # Matching explicit proposals only; never invent another agent's consent.
  offer={'kind':'trade','from':p['id'],'give':give,'take':take}
  reverse=next((o for o in p.get('offers',[]) if o=={'kind':'trade','from':q['id'],'give':take,'take':give}),None)
  if reverse:
   p['offers'].remove(reverse);s[give]-=1;s[take]+=1;q['stock'][give]+=1;q['stock'][take]-=1;w.trade_count=getattr(w,'trade_count',0)+1
  else:q['offers']=(q.get('offers',[])+[offer])[-20:];return done('Trade proposed; awaiting reciprocal consent')
 elif a in ('propose_family','accept_family'):
  q=target()
  if not q or min(p['age'],q['age'])<18 or p['partner']>=0 or q['partner']>=0:return fail('Family proposal ineligible')
  offer={'kind':'family','from':q['id']}
  if a=='propose_family':q['offers']=(q.get('offers',[])+[{'kind':'family','from':p['id']}])[-20:];return done('Family proposal sent')
  if offer not in p.get('offers',[]):return fail('No matching proposal')
  p['offers'].remove(offer);p['partner']=q['id'];q['partner']=p['id'];w.log(p['name']+' and '+q['name']+' agreed to form a family')
 elif a=='start_family':
  q=target()
  if not q or p['partner']!=q['id'] or q['partner']!=p['id'] or p['sex']==q['sex'] or min(p['age'],q['age'])<18:return fail('No eligible partner nearby')
  mother=p if p['sex']=='F' else q
  if not (18<=mother['age']<=45) or w.day-mother['last_birth']<400 or min(p['health'],q['health'])<75 or len(w.alive())>=500:return fail('Birth conditions not met')
  offer={'kind':'birth','from':q['id']}
  if offer not in p.get('offers',[]):q['offers']=(q.get('offers',[])+[{'kind':'birth','from':p['id']}])[-20:];return done('Family growth proposed')
  p['offers'].remove(offer);child=w.person(w.next_id,w.rng.choice(['M','F']),mother['x'],mother['z'],0,[p,q]);w.next_id+=1;w.people.append(child);w.births+=1;mother['last_birth']=w.day;p['children'].append(child['id']);q['children'].append(child['id']);w.log('Birth: '+child['name'])
 elif a=='found_clan':
  if p['group'] or p['age']<18:return fail('Already in clan or under age')
  name='Clan '+str(p['id']);w.groups[name]={'leader':p['id'],'law':d.get('message','')[:160],'treasury':0,'belief':'','alliances':[],'votes':{}};p['group']=name;w.log(name+' founded by '+p['name'])
 elif a=='join_clan':
  q=target()
  if not q or not q['group'] or p['group']:return fail('No nearby clan member or already in clan')
  p['group']=q['group']
 elif a=='vote':
  q=target()
  if not q or not p['group'] or q['group']!=p['group'] or p['age']<18:return fail('Vote requires adult clan member')
  g=w.groups[p['group']];votes=g.setdefault('votes',{});votes[str(p['id'])]=q['id'];counts={v:list(votes.values()).count(v) for v in votes.values()};g['leader']=max(counts,key=lambda v:(counts[v],-v))
 elif a in ('propose_alliance','accept_alliance'):
  q=target()
  if not q or not p['group'] or not q['group'] or p['group']==q['group']:return fail('Requires two nearby clan members')
  g=w.groups[p['group']];h=w.groups[q['group']]
  if g['leader']!=p['id'] or h['leader']!=q['id']:return fail('Only clan leaders negotiate alliances')
  offer={'kind':'alliance','from':q['id']}
  if a=='propose_alliance':q['offers']=(q.get('offers',[])+[{'kind':'alliance','from':p['id']}])[-20:];return done('Alliance proposed')
  if offer not in p.get('offers',[]):return fail('No alliance proposal')
  p['offers'].remove(offer)
  if q['group'] not in g['alliances']:g['alliances'].append(q['group'])
  if p['group'] not in h['alliances']:h['alliances'].append(p['group'])
 elif a=='culture':
  symbol=d.get('symbol','').strip();meaning=d.get('message','').strip()
  if not symbol or not meaning:return fail('Choose a symbol and meaning')
  if symbol in w.lexicon and w.lexicon[symbol]!=meaning:return fail('Symbol already has a different recorded meaning')
  if len(w.lexicon)>=500 and symbol not in w.lexicon:return fail('Lexicon capacity reached')
  w.lexicon[symbol[:24]]=meaning[:120];w.remember(p,'Defined '+symbol[:24]+': '+meaning[:120])
 elif a=='travel':
  x,z=d.get('x'),d.get('z')
  if 'boats' not in p['knowledge'] or s['wood']<2 or not integer(x) or not integer(z) or not land(x,z) or abs(x-p['x'])+abs(z-p['z'])>50:return fail('Boat travel requires knowledge, wood and reachable land')
  s['wood']-=2;p['x'],p['z']=x,z
 else:return fail('Unknown action')
 if a!='rest':p['energy']=cap(p['energy']-3)
 return done('Action executed under world rules')
def apply(w,p,d,tech,model):
 before=snapshot_person(p);counts=(len(w.buildings),getattr(w,'trade_count',0))
 p['goal']=d['goal'][:120];p['reflection']=d.get('reflection','')[:300]
 ok,status=resolve(w,p,d,tech)
 if not ok:p['action']='rejected'
 result=trace(w,p,before,d['action'],'Gemini',d['reason'],counts)
 result['model']=model;result['success']=ok;result['status']=status+(' · '+result['status'] if ok and result['status']!='No feasible effect' else '')
 w.remember(p,result['status'])
 return result
def finish_round(w):
 # Environmental dynamics are not decisions. All agents already acted exactly once.
 w.day+=1
 if w.day%15==1:w.weather=w.rng.choices(['clear','rain','drought','storm'],[6,3,1,1])[0];w.log('Weather: '+w.weather)
 for t in w.tiles.values():
  t['food']=min(30,t['food']+(.025 if w.weather=='drought' else .12));t['wood']=min(30,t['wood']+.035);t['water']=min(100,t['water']+(.02 if w.weather=='drought' else .35))
 for p in w.alive():
  p['age']+=1/365;p['hunger']=cap(p['hunger']+6);p['thirst']=cap(p['thirst']+9)
  stress=int(p['hunger']>85)+int(p['thirst']>85)+int(p['energy']<5)
  p['health']=cap(p['health']-stress*3+(.6 if not stress else 0))
  if p['health']<=0 or p['age']>90:p['alive']=False;w.deaths+=1;w.log(p['name']+' died')
 for p in w.alive():
  if p['partner']>=0 and not any(q['id']==p['partner'] and q['alive'] for q in w.people):p['partner']=-1
 if w.day%10==0:w.history=(w.history+[{'day':w.day,'population':len(w.alive()),'wealth':sum(p['wealth'] for p in w.alive()),'food':round(sum(p['stock']['food'] for p in w.alive()),1)}])[-365:]
