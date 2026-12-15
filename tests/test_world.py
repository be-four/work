import sys,os,tempfile,unittest,struct,json
sys.path.insert(0,os.path.join(os.path.dirname(__file__),'..','app','src','main','python'))
from civilis import World,RES,ACTIONS
from terrain import land,river
from graphics import generate
from gemini import Gemini
class SimulationTests(unittest.TestCase):
 def test_founders(self):
  w=World()
  self.assertEqual(len(w.alive()),50)
  self.assertEqual(sum(p['sex']=='F' for p in w.alive()),25)
  self.assertEqual(sum(p['sex']=='M' for p in w.alive()),25)
  self.assertFalse(w.tech or w.groups or w.buildings)
  self.assertTrue(all(land(p['x'],p['z']) and p['age']>=18 for p in w.people))
  self.assertTrue(land(77,24) and land(73,73) and not land(0,0))
  self.assertTrue(any(river(x,z) for x in range(96) for z in range(96)))
 def test_world_invariants(self):
  w=World()
  for _ in range(365):w.step()
  self.assertLessEqual(len(w.alive()),500)
  self.assertEqual(len(w.alive()),50+w.births-w.deaths)
  self.assertTrue(all(land(p['x'],p['z']) and p['action'] in ACTIONS for p in w.alive()))
  self.assertTrue(all(v>=0 for t in w.tiles.values() for v in t.values()))
  self.assertTrue(all(v>=0 for p in w.people for v in p['stock'].values()))
  self.assertTrue(all(0<=p['health']<=100 for p in w.people))
 def test_determinism_save(self):
  w=World()
  for _ in range(25):w.step()
  with tempfile.TemporaryDirectory() as d:
   path=os.path.join(d,'save.db');w.save(path);b=World.load(path)
   self.assertEqual(w.snapshot(),b.snapshot())
   w.step();b.step();self.assertEqual(w.snapshot(),b.snapshot())
 def test_no_free_construction(self):
  w=World();p=w.people[0]
  w.act(p,'build',w.people);self.assertEqual(w.buildings,[])
  p['knowledge']=['shelter'];p['stock']['wood']=6
  w.act(p,'build',w.people);self.assertEqual(p['stock']['wood'],0);self.assertEqual(len(w.buildings),1)
 def test_offline(self):
  g=Gemini();result,status=g.decide({},ACTIONS);self.assertIsNone(result);self.assertEqual(g.calls,0)
 def test_glb(self):
  with tempfile.TemporaryDirectory() as d:
   path=generate(os.path.join(d,'world.glb'))
   with open(path,'rb') as f:
    magic,version,length=struct.unpack('<4sII',f.read(12));self.assertEqual((magic,version,length),(b'glTF',2,os.path.getsize(path)))
    n,typ=struct.unpack('<I4s',f.read(8));self.assertEqual(typ,b'JSON');g=json.loads(f.read(n))
    self.assertEqual(len(g['nodes']),1002)
    self.assertTrue(all(a['count']>0 for a in g['accessors']))
if __name__=='__main__':unittest.main()
