#!/usr/bin/env python3
"""Read-only recovery triage over existing native v4 session journals."""
import argparse
import json
import pathlib
import re
import subprocess
from collections import Counter

SESSION_ID = re.compile(r"session-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", re.I)


def fold(lines, expected_id):
    events = iter(lines)
    header = json.loads(next(events))
    if header.get("type") != "session" or header.get("version") != 4 or header.get("id") != expected_id:
        raise ValueError("unexpected session header")
    calls, results, turns = {}, {}, {}
    counts = Counter()
    last_success = None
    goal = None
    scope = None
    last_seq = None
    last_end = None
    todo_counts = Counter()
    shell_counts = Counter()
    for line in events:
        e = json.loads(line)
        t, d, seq = e["type"], e.get("data") or {}, e["seq"]
        if not isinstance(seq, int) or (last_seq is not None and seq <= last_seq):
            raise ValueError("unexpected event sequence")
        last_seq = seq
        if t == "turn/start":
            turns[d["turn"]] = "open"
        elif t == "turn/end":
            turns[d["turn"]] = d["reason"]["kind"]
            last_end = {"turn": d["turn"], "reason": d["reason"]["kind"]}
        elif t == "sandbox/mode":
            scope = d.get("mode")
        elif t == "tool/call":
            calls[d["callId"]] = {"name": d["name"], "turn": d["turn"], "seq": seq}
        elif t == "tool/result":
            message = d["message"]
            call_id = message["toolCallId"]
            failed = message.get("isError") is True
            results[call_id] = failed
            if not failed and call_id in calls:
                last_success = {**calls[call_id], "resultSeq": seq}
        elif t == "todo/write":
            todo_counts = Counter(item["status"] for item in d.get("todos", []))
        elif t == "job/settled" and d.get("kind") in ("bash", "pwsh", "shell"):
            shell_counts["settled"] += 1
            match = re.fullmatch(r"exit code: (-?\d+)", d.get("detail") or "")
            if match:
                shell_counts["exitZero" if int(match.group(1)) == 0 else "exitNonzero"] += 1
            else:
                shell_counts["other"] += 1
        elif t == "goal/change":
            g = d.get("goal")
            goal = {"phase": g.get("phase"), "revision": g.get("revision"), "roundsStarted": d.get("roundsStarted")} if isinstance(g, dict) else None
    unresolved = []
    for call_id, call in calls.items():
        if call_id not in results:
            unresolved.append(call)
        else:
            counts["failed" if results[call_id] else "successful"] += 1
    open_turns = [t for t, status in turns.items() if status == "open"]
    state = "unsettled" if open_turns or unresolved else "settled"
    phase = goal.get("phase") if goal else None
    unfinished = todo_counts["pending"] + todo_counts["in_progress"]
    if phase == "blocked":
        objective_state = "blocked"
    elif unfinished:
        objective_state = "partial" if todo_counts["completed"] else "unfinished"
    elif phase == "complete":
        objective_state = "reported_complete"
    elif phase in ("active", "paused"):
        objective_state = "unfinished"
    else:
        objective_state = "not_established"
    if state == "unsettled":
        next_action = "Check native write ownership; inspect actual effects of unresolved calls before any retry."
    elif goal and goal.get("phase") in ("active", "paused", "blocked"):
        next_action = "Inspect saved goal and dependencies; reconcile verified effects before explicit continuation."
    elif last_end and last_end["reason"] != "completed":
        next_action = "Inspect last failure and existing artifacts before continuing the same session."
    elif unfinished:
        next_action = "Reconcile unfinished checklist and acceptance requirements before continuation; do not replay verified mutations."
    else:
        next_action = "No interrupted turn evident; objective verification is separate. Do not automatically replay this session."
    return {"sessionId": expected_id, "workspace": header.get("cwd"), "recordedSandbox": scope, "journalState": state, "lastSeq": last_seq, "lastTurnEnd": last_end, "openTurns": open_turns, "successfulCalls": counts["successful"], "failedCalls": counts["failed"], "lastSuccessfulTool": last_success, "unresolvedCalls": unresolved, "goal": goal, "objectiveState": objective_state, "todoCounts": dict(todo_counts), "shellCounts": dict(shell_counts), "nextAction": next_action}


def inspect(path):
    session_id = path.parent.name
    before = path.stat()
    proc = subprocess.Popen(["zstd", "-dc", str(path)], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    try:
        data = fold(proc.stdout, session_id)
    except Exception:
        proc.kill()
        raise
    finally:
        proc.stdout.close()
        code = proc.wait()
    after = path.stat()
    if code or (before.st_size, before.st_mtime_ns, before.st_ino) != (after.st_size, after.st_mtime_ns, after.st_ino):
        raise ValueError("journal incomplete or changing")
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--session")
    parser.add_argument("--workspace", type=pathlib.Path)
    parser.add_argument("--limit", type=int, default=10)
    args = parser.parse_args()
    if not 1 <= args.limit <= 50 or args.session and not SESSION_ID.fullmatch(args.session):
        parser.error("invalid session ID or limit")
    root = pathlib.Path.home() / ".dsh/sessions"
    pattern = f"*/{args.session}/session.v4.jsonl.zstd" if args.session else "*/*/session.v4.jsonl.zstd"
    paths = sorted(root.glob(pattern), key=lambda p: p.stat().st_mtime_ns, reverse=True)
    if args.session and len(paths) != 1:
        parser.error("exact session journal not uniquely located")
    rows = []
    workspace = str(args.workspace.resolve()) if args.workspace else None
    for path in paths:
        try:
            row = inspect(path)
            if workspace and row["workspace"] != workspace:
                continue
        except (OSError, ValueError, KeyError, TypeError, StopIteration, AttributeError) as exc:
            row = {"sessionId": path.parent.name, "journalState": "unknown", "error": type(exc).__name__, "nextAction": "Preserve journal; inspect with native runtime, do not assume interrupted or retry effects."}
        rows.append(row)
        if len(rows) >= args.limit:
            break
    print(json.dumps({"sessions": rows, "note": "Read-only snapshot. Open turn may still be running; successful tool result is not proof of business completion. Goal activation is process-local and not inferred. No session is resumed or mutated."}, indent=2))
    return int(not rows or any(r["journalState"] == "unknown" for r in rows))


if __name__ == "__main__":
    raise SystemExit(main())
