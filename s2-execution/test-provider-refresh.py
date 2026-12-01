import json,runpy,tempfile,unittest
from pathlib import Path
m=runpy.run_path(str(Path(__file__).with_name("probe-owner-routes.py")))
class RefreshTests(unittest.TestCase):
 def row(self):
  provider,model=m["NVIDIA_ROUTES"][0]
  return dict(provider=provider,model=model,toolCallVerified=True,exitCode=0,outcome="completed",readCalls=1,toolFailures=0,requestedModels={provider+"/"+model:2},reportedModels={m["NVIDIA_ALIAS"]:2})
 def test_observed_alias_and_scope(self):
  r=m["nvidia_proof"](self.row());self.assertTrue(r["nativeReadVerified"]);self.assertFalse(r["toolCallVerified"]);self.assertEqual(r["capability"],"text-tools")
 def test_mismatch_and_failed_read(self):
  for overrides in ({"reportedModels":{"wrong":2}},{"toolFailures":1},{"readCalls":0},{"requestedModels":{}},{"outcome":"error"},{"provider":"other"},{"toolCallVerified":False}):
   self.assertFalse(m["nvidia_proof"]({**self.row(),**overrides})["nativeReadVerified"])
 def test_atomic_private_receipt_replaces_failure(self):
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/"receipt.json";m["publish"](p,[m["nvidia_proof"](self.row())]);self.assertTrue(json.loads(p.read_text())["routes"][0]["nativeReadVerified"]);m["publish"](p,[m["nvidia_proof"]({**self.row(),"exitCode":1})]);self.assertFalse(json.loads(p.read_text())["routes"][0]["nativeReadVerified"]);self.assertEqual(p.stat().st_mode&0o777,0o600);self.assertEqual(list(p.parent.iterdir()),[p])
if __name__=="__main__":unittest.main()
