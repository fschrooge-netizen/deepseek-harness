import importlib.util,json,pathlib,tempfile,unittest
spec=importlib.util.spec_from_file_location('quality',pathlib.Path(__file__).with_name('quality-check.py'))
q=importlib.util.module_from_spec(spec);spec.loader.exec_module(q)
class Quality(unittest.TestCase):
 def setUp(self):
  self.t=tempfile.TemporaryDirectory();self.addCleanup(self.t.cleanup);self.root=pathlib.Path(self.t.name)
 def test_scope(self):
  for path in ('../outside','/etc/passwd','.git/config'):
   with self.assertRaises((ValueError,OSError)):q.inspect_file(self.root,path,'gitleaks')
 def test_shellcheck(self):
  (self.root/'ok.sh').write_text('#!/bin/sh\nprintf "%s\\n" hello\n')
  r=q.inspect_file(self.root,'ok.sh','shellcheck');self.assertEqual(r['status'],'PASS')
  (self.root/'bad.sh').write_text('#!/bin/sh\necho $UNQUOTED\n')
  r=q.inspect_file(self.root,'bad.sh','shellcheck');self.assertEqual(r['status'],'FINDINGS')
  self.assertNotIn('UNQUOTED',json.dumps(r))
 def test_gitleaks(self):
  (self.root/'fixture.txt').write_text('github_token = "ghp_'+'aB3dE5fG7hJ9kL2mN4pQ6rS8tU0vW1xY2zA4"')
  r=q.inspect_file(self.root,'fixture.txt','gitleaks');self.assertEqual(r['status'],'FINDINGS');self.assertEqual(r['findings'],1);self.assertNotIn('aB3dE5',json.dumps(r))
if __name__=='__main__':unittest.main()
