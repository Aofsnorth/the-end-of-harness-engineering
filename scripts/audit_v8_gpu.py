"""Independently recount V8 GPU receipts and replay every slot without model weights."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess

from audit_transfer import require
from audit_v7 import unique
from audit_v8 import recount, verify_adapters
from replica_setup import INFER_PYTHON_VERSION, ROOT, local_path


def load(name):
    return json.loads(local_path(ROOT, Path(name)).read_bytes(), object_pairs_hook=unique)


def audit(run):
    require(re.fullmatch(r"v8gpu-[0-9a-f-]{36}", run), "Invalid GPU run ID")
    verify_adapters(ROOT)
    path = local_path(ROOT, Path("logs", run + ".jsonl"))
    sidecar = local_path(ROOT, Path("logs", run + ".jsonl.sha256"))
    raw = path.read_bytes()
    checksum = sha256(raw).hexdigest()
    require(checksum == sidecar.read_text(encoding="ascii").strip(), "Checksum mismatch")
    head, *rows, footer = [json.loads(s, object_pairs_hook=unique) for s in raw.splitlines()]
    cfg = {**load("data/v8/study.json"), **load("data/v8/gpu.json")}
    protocol = (ROOT / "data/v8/gpu.sha256").read_text(encoding="ascii").strip()
    require(head["schema"] == cfg["schema"] and head["id"] == run and head["key"] in cfg["profiles"]
            and head["backend"] == "local" and head["protocol"] == protocol, "Unexpected GPU header")
    profile = load(f"data/profiles/{head['key']}.json")
    engine = head["engine"]
    require(head["model"] == profile["model"] and engine["device"] == cfg["device"]
            and all(engine.get(k) == v for k, v in profile.items()), "Unexpected GPU profile")
    versions = {**load("data/harness-plan.json")["versions"], "omp": "19.9.0"}
    require(head["versions"] == versions, "Unexpected CLI versions")
    deps = "requirements-nanbeige-win.txt" if head["key"] == "nanbeige" else "requirements-win.txt"
    pins = (ROOT / "live" / deps).read_text(encoding="utf8").splitlines()
    require(engine["python"] == INFER_PYTHON_VERSION and
            all(f"{name}=={engine[name]}" in pins for name in ("torch", "transformers")),
            "Unexpected Python runtime")
    stats = recount(head, rows, footer, cfg, load("data/v7/pilot.json")["tasks"])
    receipts = []
    truncated = 0
    for row in rows:
        for event in row["events"]:
            if event["kind"] != "receipt" or "reply" not in event["data"]:
                continue
            data = event["data"]
            reply = data["reply"]
            require(data["sent"] and reply["model"] == profile["model"] and reply["cached"] == 0,
                    "Unexpected GPU reply")
            require(0 < reply["output"] <= profile["maxOutput"] and
                    (reply["finish"] == "stop" or
                     (reply["finish"] == "length" and reply["output"] == profile["maxOutput"])) and
                    reply["input"] + profile["maxOutput"] <= profile["context"], "Token limit")
            truncated += reply["finish"] == "length"
            receipts.append(dict(arm=row["arm"], task=row["task"], chars=data["systemChars"], finish=reply["finish"],
                                 **{k: reply[k] for k in ("input", "output", "cached")}))
    require(len(receipts) == stats["replies"], "Receipt count")
    subprocess.run(["node", "scripts/v8-gpu.mts", "replay", run], cwd=ROOT, check=True)
    require(path.read_bytes() == raw and sidecar.read_text(encoding="ascii").strip() == checksum,
            "Changed log during replay")
    return dict(id=run, checksum=checksum, pi=head["plan"]["pi"]["version"],
                plan={k: cfg[k] for k in ("maxCallsPerModel", "maxTokensPerModel")},
                receipts=receipts, truncated=truncated,
                **{k: head[k] for k in ("git", "model", "versions", "backend", "started", "setup",
                                       "engine", "protocol")}, **stats)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run")
    run = parser.parse_args().run
    result = audit(run)
    out = local_path(ROOT, Path("logs", run + "-audit.json"))
    text = json.dumps(result, indent=2, allow_nan=False) + "\n"
    if out.exists():
        require(out.read_text(encoding="utf8") == text, "Different existing audit")
    else:
        with out.open("x", encoding="utf8") as f:
            f.write(text)
    print({k: result[k] for k in ("id", "slots", "calls", "replies", "errors", "truncated")})
    return 2 if result["errors"] or not result["calls"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
