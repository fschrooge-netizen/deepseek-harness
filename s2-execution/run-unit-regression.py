#!/usr/bin/env python3
"""Run the upstream unit inventory in bounded, non-overlapping native lanes."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import subprocess
import time
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parent.parent
STATE = Path.home() / ".local/state/s2-deepseek/regression"
VITEST = ROOT / "node_modules/.bin/vitest"
ENV = dict(os.environ, CI="true", npm_execpath=str(Path("/usr/bin/pnpm").resolve()))
GIT_ROOT = Path.home() / ".local/opt/s2-git/usr"
if (GIT_ROOT / "bin/git").is_file():
    ENV.update(PATH=str(GIT_ROOT / "bin") + os.pathsep + ENV.get("PATH", os.defpath),
               GIT_EXEC_PATH=str(GIT_ROOT / "lib/git-core"),
               GIT_TEMPLATE_DIR=str(GIT_ROOT / "share/git-core/templates"))

# Keep the upstream config, test timeouts, skip policy, and no-retry behavior.
LANES = (("process-bound", 1), ("thread-safe", 2))


def capture(args):
    return subprocess.check_output(args, cwd=ROOT, env=ENV)


def fingerprint():
    h = hashlib.sha256(capture(["git", "diff", "--binary", "HEAD", "--", "packages", "apps", "scripts", "native", "vendor", "website", "vitest.config.ts", "vitest.shared.ts", "tsconfig.base.json", "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"]))
    h.update(capture(["git", "rev-parse", "HEAD"]))
    paths = capture(["git", "ls-files", "--others", "--exclude-standard", "-z", "--", "packages", "apps", "scripts", "native", "vendor", "website"]).split(b"\0")
    for raw in sorted(filter(None, paths)):
        path = ROOT / os.fsdecode(raw)
        if path.is_file() and not path.is_symlink():
            h.update(raw + b"\0")
            with path.open("rb") as stream:
                for block in iter(lambda: stream.read(1024 * 1024), b""):
                    h.update(block)
    return h.hexdigest()


def write_json(path, data):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2) + "\n")
    tmp.replace(path)


def execute(args, logfile):
    started = time.monotonic()
    with logfile.open("wb") as stream:
        rc = subprocess.run(args, cwd=ROOT, env=ENV, stdout=stream, stderr=subprocess.STDOUT, umask=0o022).returncode
    return {"exit": rc, "seconds": round(time.monotonic() - started, 3), "log": str(logfile)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run-id", required=True)
    args = parser.parse_args()
    if not args.run_id or any(c not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_" for c in args.run_id):
        parser.error("run ID must contain only letters, digits, dash and underscore")
    os.umask(0o077)
    STATE.mkdir(parents=True, exist_ok=True)
    with (STATE / "full-regression.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            parser.error("another full regression is active")
        out = STATE / args.run_id
        out.mkdir(exist_ok=False)
        receipt = {"state": "running", "revision": capture(["git", "rev-parse", "HEAD"]).decode().strip(),
                   "fingerprint": fingerprint(), "started": datetime.now(timezone.utc).isoformat(), "lanes": {}}
        def save():
            write_json(out / "receipt.json", receipt)
        save()
        try:
            receipt["native_build"] = execute([str(ROOT / "node_modules/.bin/tsx"), "native/system/scripts/build.ts", "--host-addon-only"], out / "native-build.log")
            save()
            if receipt["native_build"]["exit"] != 0:
                raise RuntimeError("native build failed")
            for name, workers in LANES:
                inventory = out / (name + "-inventory.json")
                with inventory.open("wb") as stdout, (out / (name + "-discovery.log")).open("wb") as stderr:
                    discovered = subprocess.run([str(VITEST), "list", "--filesOnly", "--json", "--project", name], cwd=ROOT, env=ENV, stdout=stdout, stderr=stderr, umask=0o022)
                if discovered.returncode != 0:
                    raise RuntimeError(f"{name} inventory discovery failed")
                expected = {str(Path(item["file"]).resolve()) for item in json.loads(inventory.read_text())}
                if not expected:
                    raise RuntimeError(f"{name} empty inventory")
                result_path = out / (name + "-result.json")
                row = {"expected_files": len(expected), "workers": workers, "state": "running"}
                receipt["lanes"][name] = row
                save()
                print(f"{name}: {len(expected)} files, {workers} worker(s)", flush=True)
                row.update(execute([str(VITEST), "run", "--project", name, f"--maxWorkers={workers}", "--bail=0", "--reporter=dot", "--reporter=json", f"--outputFile.json={result_path}"], out / (name + ".log")))
                row["state"] = "failed"
                if result_path.exists():
                    result = json.loads(result_path.read_text())
                    actual = {str(Path(item["name"]).resolve()) for item in result.get("testResults", [])}
                    row.update({"reported_files": len(actual), "missing_files": sorted(expected - actual), "unexpected_files": sorted(actual - expected),
                                "total_tests": result.get("numTotalTests"), "passed": result.get("numPassedTests"),
                                "failed": result.get("numFailedTests"), "skipped": result.get("numPendingTests"),
                                "todo": result.get("numTodoTests"), "sha256": hashlib.sha256(result_path.read_bytes()).hexdigest()})
                    if row["exit"] == 0 and result.get("success") is True and row["passed"] and not row["failed"] and actual == expected:
                        row["state"] = "passed"
                save()
                print(f"{name}: {row['state']} (exit {row['exit']})", flush=True)
            receipt["source_unchanged"] = fingerprint() == receipt["fingerprint"]
            receipt["state"] = "passed" if receipt["source_unchanged"] and all(receipt["lanes"][name]["state"] == "passed" for name, _ in LANES) else "failed"
        except BaseException as error:
            receipt["state"] = "interrupted" if isinstance(error, KeyboardInterrupt) else "failed"
            receipt["error"] = str(error)
        finally:
            receipt["finished"] = datetime.now(timezone.utc).isoformat()
            save()
            print(f"Receipt: {out / 'receipt.json'} ({receipt['state']})", flush=True)
        return 0 if receipt["state"] == "passed" else 1


if __name__ == "__main__":
    raise SystemExit(main())
