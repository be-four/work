import os,sys,tempfile,unittest,json
from unittest.mock import patch
sys.path.insert(0,os.path.join(os.path.dirname(__file__),'..','app','src','main','python'))
import civilis as c
import pure_agents as p
def decision(action,**kw):return {'action':action,'goal':'Experiment','reason':'Chosen by test model','reflection':'Observed conditions',**kw}
class PureExperiment(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.path=os.path.join(self.tmp.name,'world.db')
  c._world=None;c._inflight=False;c.initialize_pure(self.path)
 def tearDown(self):c._world=None;self.tmp.cleanup()
 def test_no_ai_no_activity(self):
  w=c._world;before=json.dumps(w.people)
  with patch.object(c._api,'pure_decide',return_value=(None,'No key','')):
   for _ in range(3):c.pure_tick(self.path)
  self.assertEqual(w.day,0);self.assertEqual(json.dumps(w.people),before);self.assertEqual(w.round_done,[])
 def test_round_needs_fifty_model_responses(self):
  w=c._world
  with patch.object(c._api,'pure_decide',return_value=(decision('wait'),'OK','mock')) as api:
   with patch.object(c.World,'step',side_effect=AssertionError('Legacy planner called')):
    for _ in range(49):c.pure_tick(self.path)
    self.assertEqual(w.day,0);self.assertEqual(len(w.round_done),49)
    c.pure_tick(self.path)
   self.assertEqual(api.call_count,50);self.assertEqual(w.day,1)
  self.assertTrue(all(x['activity']['source']=='Gemini' and x['activity']['action']=='wait' for x in w.people))
 def test_exact_target_and_no_replacement(self):
  w=c._world;a=w.people[0];before=(a['x'],a['z'],dict(a['stock']))
  result=p.apply(w,a,decision('move',x=0,z=0),c.TECH,'mock')
  self.assertFalse(result['success']);self.assertEqual((a['x'],a['z'],a['stock']),before)
  result=p.apply(w,a,decision('gather',resource='wood'),c.TECH,'mock')
  self.assertTrue(result['success']);self.assertGreater(a['stock']['wood'],0);self.assertEqual(a['stock']['food'],0)
 def test_no_consent_no_family(self):
  w=c._world;a,b=w.people[0],w.people[25];b['x'],b['z']=a['x'],a['z']
  self.assertFalse(p.apply(w,b,decision('accept_family',target_id=a['id']),c.TECH,'mock')['success'])
  p.apply(w,a,decision('propose_family',target_id=b['id']),c.TECH,'mock')
  self.assertTrue(p.apply(w,b,decision('accept_family',target_id=a['id']),c.TECH,'mock')['success'])
  self.assertEqual(a['partner'],b['id'])
 def test_cancel_inflight(self):
  w=c._world
  def response(*args):c.cancel_pure();return decision('wait'),'OK','mock'
  with patch.object(c._api,'pure_decide',side_effect=response):c.pure_tick(self.path)
  self.assertEqual(w.round_done,[]);self.assertFalse(any(x['trace'] for x in w.people))
 def test_global_budget_persists_after_reset(self):
  self.assertTrue(c.reserve_request(self.path,1));c.reset_pure(self.path)
  self.assertFalse(c.reserve_request(self.path,1))
 def test_round_persists(self):
  with patch.object(c._api,'pure_decide',return_value=(decision('wait'),'OK','mock')):c.pure_tick(self.path)
  done=c._world.round_done.copy();c._world=None;c.initialize_pure(self.path)
  self.assertEqual(c._world.round_done,done)
if __name__=='__main__':unittest.main()
