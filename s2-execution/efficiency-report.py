#!/usr/bin/env python3
"""Read-only execution efficiency audit using native analytics receipts."""
import argparse
import collections
import json
import pathlib
import statistics
import hashlib
import subprocess


def counter(row, key):
    value = row.get(key, 0)
    if type(value) is not int or value < 0:
        raise ValueError("invalid counter")
    return value


def validate(row):
    if not isinstance(row, dict) or not isinstance(row.get("outcome"), str):
        raise ValueError("invalid receipt")
    for key in ("calls", "failures", "exactRepeatedCalls"):
        counter(row, key)
    if max(row.get("failures", 0), row.get("exactRepeatedCalls", 0)) > row.get("calls", 0):
        raise ValueError("inconsistent calls")
    return row


def summarize(rows):
    calls = sum(counter(r, "calls") for r in rows)
    failures = sum(counter(r, "failures") for r in rows)
    repeats = sum(counter(r, "exactRepeatedCalls") for r in rows)
    elapsed = [r["wallMs"] for r in rows if type(r.get("wallMs")) in (int, float) and r["wallMs"] >= 0]
    usage = [r.get("usage", {}) for r in rows if isinstance(r.get("usage"), dict) and counter(r["usage"], "withUsage") > 0]
    return {"turns": len(rows), "outcomes": dict(collections.Counter(r["outcome"] for r in rows)), "calls": calls, "failures": failures, "exactRepeatedCalls": repeats, "failurePercent": round(100*failures/calls, 2) if calls else None, "repeatPercent": round(100*repeats/calls, 2) if calls else None, "medianWallMs": statistics.median(elapsed) if elapsed else None, "turnsWithUsage": len(usage), "inputTokens": sum(counter(u, "inputTokens") for u in usage), "outputTokens": sum(counter(u, "outputTokens") for u in usage), "cacheReadTokens": sum(counter(u, "cacheReadTokens") for u in usage), "costKnownTurns": sum(r.get("costZar") is not None for r in rows)}


def report(rows):
    groups = collections.defaultdict(list)
    for row in rows:
        groups[row.get("bank") or "unassigned"].append(row)
    overall = summarize(rows)
    candidates = []
    if overall["exactRepeatedCalls"]:
        candidates.append({"action": "inspect repeated call evidence and search scope", "observed": overall["exactRepeatedCalls"], "metric": "exact repeated calls"})
    if overall["failures"]:
        candidates.append({"action": "diagnose tool errors before retrying", "observed": overall["failures"], "metric": "failed tool calls"})
    noncompleted = overall["turns"] - overall["outcomes"].get("completed", 0)
    if noncompleted:
        candidates.append({"action": "inspect noncompleted turn journals before resuming", "observed": noncompleted, "metric": "noncompleted turns"})
    return {"overall": overall, "byProject": {k: summarize(v) for k, v in sorted(groups.items())}, "candidates": candidates, "note": "Historical mixed tasks, not comparable model benchmarks. Identical calls can be legitimate. Completion is a turn outcome, not verified project success. Costs are unknown unless recorded. No configuration changes, inference or automatic retries."}


def repeat_details(lines, turn):
    groups, results = {}, {}
    for line in lines:
        e = json.loads(line)
        d = e.get("data", {})
        if d.get("turn") != turn:
            continue
        if e["type"] == "tool/call":
            try:
                args = json.loads(d["arguments"])
            except (ValueError, TypeError):
                args = d["arguments"]
            key = hashlib.sha256(json.dumps([d["name"], args], sort_keys=True).encode()).digest()
            groups.setdefault((d["name"], key), []).append(d["callId"])
        elif e["type"] == "tool/result":
            m = d["message"]
            results[m["toolCallId"]] = hashlib.sha256(json.dumps([m.get("isError"), m.get("content")], sort_keys=True).encode()).digest()
    out = collections.defaultdict(collections.Counter)
    for (name, _), ids in groups.items():
        for prev, cur in zip(ids, ids[1:]):
            status = "unknown" if prev not in results or cur not in results else "sameResult" if results[prev] == results[cur] else "changedResult"
            out[name][status] += 1
    return {k: dict(v) for k, v in sorted(out.items())}


def inspect_repeats(rows, root):
    paths = collections.defaultdict(list)
    for p in root.glob("*/*/session.v4.jsonl.zstd"):
        paths[hashlib.sha256(p.parent.name.encode()).hexdigest()].append(p)
    output = []
    for row in rows:
        if not row.get("exactRepeatedCalls"):
            continue
        item = {"project": row.get("bank") or "unassigned", "turn": row.get("turn"), "expectedRepeats": row["exactRepeatedCalls"]}
        try:
            matches = paths[row["sessionHash"]]
            if len(matches) != 1:
                raise ValueError("journal not uniquely located")
            p = matches[0]
            before = p.stat()
            proc = subprocess.run(["zstd", "-dc", str(p)], capture_output=True, text=True, timeout=30, check=True)
            after = p.stat()
            if (before.st_size, before.st_mtime_ns, before.st_ino) != (after.st_size, after.st_mtime_ns, after.st_ino):
                raise ValueError("journal changing")
            item["byTool"] = repeat_details(proc.stdout.splitlines(), row["turn"])
            item["matchedReceipt"] = sum(sum(v.values()) for v in item["byTool"].values()) == item["expectedRepeats"]
        except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as exc:
            item["error"] = type(exc).__name__
        output.append(item)
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=100)
    parser.add_argument("--project")
    parser.add_argument("--repeat-details", action="store_true")
    args = parser.parse_args()
    if not 1 <= args.limit <= 1000:
        parser.error("limit must be between 1 and 1000")
    root = pathlib.Path.home()/".local/state/s2-deepseek/analytics"
    paths = sorted(root.glob("*/*.json"), key=lambda p:p.stat().st_mtime_ns, reverse=True)
    rows, errors = [], 0
    for path in paths:
        try:
            row = validate(json.loads(path.read_text()))
            summarize([row])
            if args.project and (row.get("bank") or "unassigned") != args.project:
                continue
            rows.append(row)
        except (OSError, ValueError, TypeError, KeyError, AttributeError):
            errors += 1
        if len(rows) >= args.limit:
            break
    data = report(rows)
    data["invalidReceipts"] = errors
    if args.repeat_details:
        data["repeatDetails"] = inspect_repeats(rows, pathlib.Path.home()/".dsh/sessions")
    print(json.dumps(data, indent=2))
    return int(not rows or errors > 0 or any(not x.get("matchedReceipt") for x in data.get("repeatDetails", [])))


if __name__ == "__main__":
    raise SystemExit(main())
