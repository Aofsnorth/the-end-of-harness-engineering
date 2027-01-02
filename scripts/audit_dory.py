"""Check a Dory log against the locked design and replay every trial without inference."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess

from audit_transfer import require
from audit_v7 import unique
from audit_v8 import recount, verify_adapters
from replica_setup import ROOT, local_path
from run_dory import arguments


def load(name):
    return json.loads(local_path(ROOT, Path(name)).read_bytes(), object_pairs_hook=unique)


def verify_runtime(head, cfg, rows):
    runtime = head["runtime"]
    k = head["loops"]
    require(type(k) is int and k in cfg["loops"] and runtime["loops"] == k, "Wrong loop count")
    require(all(runtime[field] == cfg[field] for field in ("weights", "source", "revision", "cache")),
            "Changed model or runtime revision")
    args = runtime["args"]
    require(runtime["layers"] == 28 + 24 * k and args == arguments(k, runtime["device"] == "cpu"),
            "Unexpected runtime depth or server options")
    for row in rows:
        for event in row["events"]:
            if event["kind"] != "receipt" or "reply" not in event["data"]:
                continue
            reply = event["data"]["reply"]
            require(reply["model"] == cfg["model"], "Unexpected reply model")
            require(reply["output"] <= cfg["maxOutput"] and
                    reply["input"] + reply["output"] <= cfg["context"], "Token limit")


def audit(run):
    require(re.fullmatch(r"dory-[0-9a-f-]{36}", run), "Invalid Dory run ID")
    verify_adapters(ROOT)
    path = local_path(ROOT, Path("logs", run + ".jsonl"))
    raw = path.read_bytes()
    checksum = sha256(raw).hexdigest()
    sidecar = local_path(ROOT, Path("logs", run + ".jsonl.sha256"))
    require(checksum == sidecar.read_text(encoding="ascii").strip(), "Checksum mismatch")
    head, *rows, footer = [json.loads(s, object_pairs_hook=unique) for s in raw.splitlines()]
    cfg = load("data/dory/study.json")
    require(head["id"] == run and head["schema"] == cfg["schema"] and head["model"] == cfg["model"]
            and head["backend"] == "local", "Invalid Dory header")
    verify_runtime(head, cfg, rows)
    stats = recount(head, rows, footer, {**load("data/v8/study.json"), **cfg}, load("data/v7/pilot.json")["tasks"])
    subprocess.run(["node", "scripts/dory.mts", "replay", run], cwd=ROOT, check=True)
    require(path.read_bytes() == raw, "Log changed during audit")
    stats["truncated"] = sum(e["data"].get("reply", {}).get("finish") == "length"
                             for row in rows for e in row["events"] if e["kind"] == "receipt")
    return dict(id=run, checksum=checksum, pi=head["plan"]["pi"]["version"],
                **{k: head[k] for k in ("git", "model", "versions", "backend", "started", "setup",
                                       "runtime", "protocol", "loops")}, **stats)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run")
    result = audit(parser.parse_args().run)
    output = local_path(ROOT, Path("logs", result["id"] + "-audit.json"))
    data = json.dumps(result, indent=2, allow_nan=False) + "\n"
    if output.exists():
        require(output.read_text(encoding="utf8") == data, "Different audit already exists")
    else:
        with output.open("x", encoding="utf8", newline="\n") as handle:
            handle.write(data)
    print({k: result[k] for k in ("id", "slots", "calls", "replies", "errors", "truncated")})
    if result["errors"] or not result["calls"]:
        raise SystemExit(2)
