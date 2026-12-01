#!/usr/bin/env python3
"""Summarize recent native session context sizes without emitting prompt contents."""
import argparse
import collections
import json
import pathlib
import subprocess


def summarize(path):
    counts = collections.Counter()
    sizes = collections.Counter()
    catalog_entries = []
    proc = subprocess.Popen(["zstd", "-dc", str(path)], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    try:
        for line in proc.stdout:
            event = json.loads(line)
            data = event.get("data", {})
            if event.get("type") == "user/message":
                source = data.get("source", {})
                kind = source.get("kind", "unknown")
                counts[kind] += 1
                sizes[kind] += sum(len(part["text"].encode()) for part in data.get("content", []) if isinstance(part, dict) and isinstance(part.get("text"), str))
                if kind == "skill-catalog":
                    entries = source.get("entries", [])
                    catalog_entries.append({"count": len(entries), "maxDescriptionChars": max((len(e.get("description", "")) for e in entries), default=0)})
            elif event.get("type") == "system/message":
                counts["system-message"] += 1
                sizes["system-message"] += len(json.dumps(data.get("message"), ensure_ascii=False).encode())
    finally:
        proc.stdout.close()
        code = proc.wait()
    if code:
        raise ValueError("journal decompression failed")
    return {"session": path.parent.name, "sourceBytes": dict(sizes.most_common()), "sourceEvents": dict(counts), "catalogs": catalog_entries}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=5)
    args = parser.parse_args()
    if not 1 <= args.limit <= 50:
        parser.error("limit must be between 1 and 50")
    root = pathlib.Path.home() / ".dsh/sessions"
    paths = sorted(root.glob("*/*/session.v4.jsonl.zstd"), key=lambda p: p.stat().st_mtime, reverse=True)
    rows = []
    for path in paths[:args.limit]:
        try:
            rows.append(summarize(path))
        except (ValueError, OSError, TypeError, AttributeError, KeyError) as exc:
            rows.append({"session": path.parent.name, "error": type(exc).__name__})
    print(json.dumps({"sessions": rows, "note": "Journaled UTF-8 text bytes; not provider input tokens or billing."}, indent=2))
    return int(not rows or any("error" in row for row in rows))


if __name__ == "__main__":
    raise SystemExit(main())
