"""Launch one pinned V7 study sequentially. Keep all partial and failed attempts."""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import shutil
import subprocess
import sys
from uuid import uuid4

from replica_setup import ROOT, local_path
from audit_v7 import audit, report


def command(config):
    raw = subprocess.check_output(
        ["node", "scripts/v7.mts", "doctor", "--config", config], cwd=ROOT, encoding="utf8")
    result = json.loads(raw)
    if not result["frozen"]:
        raise ValueError("Expected frozen V7 plan")
    return result


def launch(key, config, smoke):
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    run = f"v7-{stamp}-{uuid4().hex[:10]}"
    print(f"Starting {key} as {run}", flush=True)
    result = subprocess.run([sys.executable, "-u", "live/v7.py", key, run, "--config", config],
                            cwd=ROOT, check=False)
    if result.returncode not in (0, 2):
        return result.returncode
    summary = audit(run)
    output = report(summary)
    print(f"Verified {output.relative_to(ROOT)}", flush=True)
    for arm in summary["groups"]:
        print(arm["arm"], f'{arm["passed"]}/{arm["n"]}', arm["ms"], "ms",
              arm["tokens"], "tokens +", arm["setupTokens"], "setup")
    if (result.returncode or summary["setup"]["errors"] or summary["evaluation"]["errors"]
            or not summary["messages"]["all"]["calls"]):
        return 2
    if smoke:
        subprocess.run(["node", "scripts/challenge-v7.mts", run], cwd=ROOT, check=True)
        latest = local_path(ROOT, Path("reports/v7.html"))
        shutil.copyfile(output, latest)
        evidence = dict(id=run, checksum=summary["checksum"], html=sha256(output.read_bytes()).hexdigest())
        local_path(ROOT, Path("reports/v7.json")).write_text(
            json.dumps(evidence, indent=2) + "\n", encoding="utf8")
        print("Latest CPU report", latest.relative_to(ROOT))
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    choice = parser.add_mutually_exclusive_group(required=True)
    choice.add_argument("--smoke", action="store_true")
    choice.add_argument("--config")
    parser.add_argument("--profile", help="Run only the named planned profile")
    args = parser.parse_args()
    config = "data/v7/smoke.json" if args.smoke else args.config.replace("\\", "/")
    plan = command(config)
    profiles = plan["profiles"]
    if args.smoke and profiles != ["qwen-coder"]:
        raise ValueError("Expected CPU smoke profile")
    if args.profile:
        if args.profile not in profiles:
            parser.error("Profile outside the approved configuration")
        profiles = [args.profile]
    for key in profiles:
        status = launch(key, config, args.smoke)
        if status:
            return status
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
