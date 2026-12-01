#!/usr/bin/env python3
import json
import runpy
import unittest
from pathlib import Path

fold = runpy.run_path(str(Path(__file__).with_name("recovery-report.py")))["fold"]
SID = "session-11111111-2222-3333-4444-555555555555"


def journal(events):
    return [json.dumps({"type": "session", "version": 4, "id": SID, "cwd": "/fixture"})] + [json.dumps({"type": t, "seq": i, "data": d}) for i, (t, d) in enumerate(events)]


def call(name, ident):
    return ("tool/call", {"name": name, "callId": ident, "turn": 1, "arguments": "SECRET_FIXTURE"})


def result(ident, error=False):
    return ("tool/result", {"message": {"toolCallId": ident, "isError": error, "content": [{"text": "SECRET_FIXTURE"}]}})


class RecoveryReportTests(unittest.TestCase):
    def test_completed(self):
        report = fold(journal([("turn/start", {"turn": 1}), call("read", "a"), result("a"), ("turn/end", {"turn": 1, "reason": {"kind": "completed"}})]), SID)
        self.assertEqual(report["journalState"], "settled")
        self.assertEqual(report["successfulCalls"], 1)
        self.assertEqual(report["unresolvedCalls"], [])
        self.assertNotIn("SECRET_FIXTURE", json.dumps(report))

    def test_unresolved_effect_is_not_assumed_failed(self):
        report = fold(journal([("turn/start", {"turn": 1}), call("write", "a"), result("a"), call("edit", "b")]), SID)
        self.assertEqual(report["openTurns"], [1])
        self.assertEqual(report["lastSuccessfulTool"]["name"], "write")
        self.assertEqual(report["unresolvedCalls"][0]["name"], "edit")
        self.assertEqual(report["failedCalls"], 0)
        self.assertEqual(report["journalState"], "unsettled")

    def test_failure_and_goal(self):
        report = fold(journal([("sandbox/mode", {"mode": "read-only"}), ("turn/start", {"turn": 1}), call("read", "a"), result("a", True), ("turn/end", {"turn": 1, "reason": {"kind": "error"}}), ("goal/change", {"goal": {"phase": "active", "revision": 2, "objective": "SECRET_FIXTURE"}, "roundsStarted": 1})]), SID)
        self.assertEqual(report["failedCalls"], 1)
        self.assertEqual(report["goal"]["phase"], "active")
        self.assertEqual(report["recordedSandbox"], "read-only")
        self.assertNotIn("SECRET_FIXTURE", json.dumps(report))
        self.assertNotIn("activation", report["goal"])

    def test_completed_turn_with_unfinished_todos_and_nonzero_shell(self):
        report = fold(journal([
            ("turn/start", {"turn": 1}),
            ("todo/write", {"todos": [{"content": "SECRET_FIXTURE", "status": "completed"},
                                       {"content": "SECRET_FIXTURE", "status": "pending"}]}),
            ("job/settled", {"kind": "bash", "status": "completed", "detail": "exit code: 2"}),
            ("job/settled", {"kind": "bash", "status": "completed", "detail": "exit code: 0"}),
            ("turn/end", {"turn": 1, "reason": {"kind": "completed"}}),
        ]), SID)
        self.assertEqual(report["objectiveState"], "partial")
        self.assertEqual(report["lastTurnEnd"]["reason"], "completed")
        self.assertEqual(report["shellCounts"], {"settled": 2, "exitNonzero": 1, "exitZero": 1})
        self.assertNotIn("SECRET_FIXTURE", json.dumps(report))

    def test_blocked_goal(self):
        report = fold(journal([("goal/change", {"goal": {"phase": "blocked", "revision": 2}})]), SID)
        self.assertEqual(report["objectiveState"], "blocked")

    def test_invalid_header_and_sequence(self):
        with self.assertRaises(ValueError):
            fold(journal([]), "wrong")
        rows = journal([("turn/start", {"turn": 1})])
        with self.assertRaises(ValueError):
            fold(rows + [rows[-1]], SID)


if __name__ == "__main__":
    unittest.main()
