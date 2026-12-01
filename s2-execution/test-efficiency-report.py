import json
import runpy
import unittest
from pathlib import Path
m = runpy.run_path(str(Path(__file__).with_name("efficiency-report.py")))
report, validate = m["report"], m["validate"]

class EfficiencyTests(unittest.TestCase):
    def test_mixed_turns(self):
        r = report([{"bank":"fixture", "outcome":"completed", "calls":4, "failures":1, "exactRepeatedCalls":2, "wallMs":100, "usage":{"withUsage":1, "inputTokens":10, "outputTokens":2}, "costZar":None, "prompt":"SECRET_FIXTURE"}, {"bank":"fixture", "outcome":"error", "calls":1, "wallMs":300}])
        self.assertEqual(r["overall"]["failurePercent"], 20)
        self.assertEqual(r["overall"]["repeatPercent"], 40)
        self.assertEqual(r["overall"]["medianWallMs"], 200)
        self.assertEqual(r["overall"]["costKnownTurns"], 0)
        self.assertEqual(len(r["candidates"]), 3)
        self.assertNotIn("SECRET_FIXTURE", json.dumps(r))
    def test_empty_and_no_calls(self):
        self.assertIsNone(report([])["overall"]["failurePercent"])
        self.assertEqual(report([{"outcome":"completed"}])["candidates"], [])
    def test_invalid_receipt(self):
        for row in [{"outcome":"completed", "calls":-1}, {"outcome":"error", "calls":1,"failures":2}, {"outcome":"completed", "calls":True}]:
            with self.assertRaises(ValueError): validate(row)
    def test_project_grouping(self):
        r = report([{"outcome":"completed","bank":"a"},{"outcome":"error"}])
        self.assertEqual(set(r["byProject"]), {"a", "unassigned"})

    def test_repeat_result_distinction(self):
        events=[]
        for n,value in enumerate(['secret-a','secret-a','secret-b',None]):
            events.append({'type':'tool/call','data':{'turn':1,'name':'read','arguments':'{}','callId':str(n)}})
            if value is not None:
                events.append({'type':'tool/result','data':{'turn':1,'message':{'toolCallId':str(n),'isError':False,'content':[value]}}})
        data=m['repeat_details']([json.dumps(e) for e in events],1)
        self.assertEqual(data,{'read':{'sameResult':1,'changedResult':1,'unknown':1}})
        self.assertNotIn('secret',json.dumps(data))

if __name__ == "__main__": unittest.main()
