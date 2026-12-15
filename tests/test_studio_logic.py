import os,sys,unittest,tempfile
sys.path.insert(0,os.path.join(os.path.dirname(__file__),'..','app','src','main','python'))
from civilis import World,TECH
import agent_logic as b
class StudioLogicTests(unittest.TestCase):
 def test_daily_trace(self):
  w=World();w.step()
  for p in w.alive():
   t=p['activity'];self.assertEqual(t['day'],1);self.assertEqual(t['action'],p['action']);self.assertTrue(t['reason']);self.assertTrue(t['status']);self.assertEqual(t['to'],[p['x'],p['z']])
 def test_unsafe_model_proposal(self):
  w=World();p=w.people[0];p['thirst']=90;p['stock']['water']=2
  w.pending[str(p['id'])]='build';w.pending_meta[str(p['id'])]={'reason':'Build'}
  w.step();self.assertEqual(p['action'],'drink');self.assertEqual(p['activity']['source'],'Python planner');self.assertIn('rejected',p['activity']['reason'])
 def test_save_migration_and_trace(self):
  w=World()
  for _ in range(8):w.step()
  with tempfile.TemporaryDirectory() as d:
   f=os.path.join(d,'world.db');w.save(f);v=World.load(f);self.assertEqual(v.snapshot(),w.snapshot())
   v.step();self.assertEqual(v.people[0]['activity']['day'],9)
 def test_sustainable_planning(self):
  w=World()
  for _ in range(180):w.step()
  self.assertGreater(len(w.alive()),0)
  self.assertTrue(any(p['knowledge'] for p in w.people))
  self.assertTrue(all(len(p.get('trace',[]))<=60 for p in w.people))
if __name__=='__main__':unittest.main()
