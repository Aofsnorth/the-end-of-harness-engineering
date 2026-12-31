"""Independent V8 trial accounting. Replay the immutable protocol before reporting."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess

from audit_fresh import paired
from audit_transfer import require
from audit_v7 import unique
from replica_setup import ROOT, local_path

SETUP = {"teohe6", "v7Hybrid", "teohe8"}
ADAPTERS = ("claude", "deepseek", "minimax", "opencode", "wire")


def verify_adapters(root):
    """Cross-check the pre-existing CLI adapters outside the V8 source manifest."""
    manifest = local_path(root, Path("data/harness-plan.json"))
    locked = json.loads(manifest.read_bytes(), object_pairs_hook=unique)["locked"]
    for adapter in ADAPTERS:
        name = f"src/harness/{adapter}.mts"
        data = local_path(root, Path(name)).read_bytes().replace(b"\r\n", b"\n")
        require(sha256(data).hexdigest() == locked.get(name), f"Changed CLI adapter {name}")


def validate_row(row):
    result, events = row["result"], row["events"]
    require(events[-1] == {"kind": "score", "data": result}, "Changed V8 score")
    require(type(result["pass"]) is bool and not (result["error"] and result["pass"]), "Invalid verdict")
    clocks = [e["data"] for e in events if e["kind"] == "elapsed"]
    require(clocks and clocks == sorted(clocks) and result["ms"] == clocks[-1], "Trial duration")
    receipts = [e["data"] for e in events if e["kind"] == "receipt"]
    kinds = [e["kind"] for e in events if e["kind"] in ("receipt", "dispatch")]
    require(kinds == ["dispatch", "receipt"] * len(receipts), "Missing or reordered request")
    sent = [r for r in receipts if r["sent"]]
    require(result["calls"] == len(sent), "Unaccounted calls")
    require(result["checks"] == sum(e["kind"] == "check" for e in events), "Check count")
    require(result["hintCount"] == sum(e["kind"] == "hint" and bool(e["data"]) for e in events),
            "Conditional hint count")
    known = all("reply" in r for r in sent)
    for field in ("input", "output"):
        total = sum(r["reply"][field] for r in sent) if known else None
        require(result[field] == total, f"Incorrect V8 {field}")
    require(result["error"] or all("error" not in r and "reply" in r for r in receipts), "Unreported failure")
    return sent


def group(rows, arm, setup):
    results = [row["result"] for row in rows if row["arm"] == arm]
    require(len(results) > 0, "Missing V8 arm")
    charge = setup if arm in SETUP else 0
    passed = sum(r["pass"] for r in results)
    errors = sum(r["error"] is not None for r in results)
    elapsed = charge + sum(r["ms"] for r in results)
    tokens = None if any(r["input"] is None or r["output"] is None for r in results) else sum(
        r["input"] + r["output"] for r in results)
    comparable = passed and not errors
    return dict(arm=arm, n=len(results), passed=passed, errors=errors, setup=charge, ms=elapsed,
                tokens=tokens, calls=sum(r["calls"] for r in results),
                localPass=sum(r["pass"] and not r["calls"] for r in results),
                hints=sum(r["hintCount"] for r in results),
                msPerPass=elapsed / passed if comparable else None,
                tokensPerPass=tokens / passed if comparable and tokens is not None else None)


def recount(head, rows, footer, cfg, tasks):
    arms = cfg["core"] + cfg["additional"]
    shared = cfg["sharedTasks"]
    expected = {(a, t) for t in tasks for a in (arms if t in shared else cfg["core"])}
    require(len(rows) == len(expected) and expected == {(r["arm"], r["task"]) for r in rows},
            "Incomplete or duplicate V8 pair")
    receipts = [s for row in rows for s in validate_row(row)]
    require(len(receipts) <= cfg["maxCallsPerModel"], "Exceeded V8 call limit")
    replies = [r["reply"] for r in receipts if "reply" in r]
    require(sum(r["input"] + r["output"] for r in replies) <= cfg["maxTokensPerModel"], "V8 token budget")
    matched = [r for r in rows if r["task"] in shared]
    core = [group(rows, a, head["setup"]) for a in cfg["core"]]
    common = [group(matched, a, head["setup"]) for a in arms]
    require(footer == dict(kind="summary", core=core, matched=common), "Changed summary")
    stats = {}
    by_model = Counter(r["model"] or "unknown" for r in replies)
    require(all(re.fullmatch(r"[-\w./:]{1,150}", name) for name in by_model), "Invalid model label")
    for arm in cfg["core"]:
        if arm == "teohe8":
            continue
        pair = [{r["task"]: r["result"] for r in rows if r["arm"] == a} for a in ("teohe8", arm)]
        stats[arm] = (None if any(r["error"] for p in pair for r in p.values()) else paired(*pair))
    return dict(core=core, matched=common, pairs=stats, reportedModels=dict(by_model),
                calls=len(receipts), replies=len(replies), slots=len(rows),
                errors=dict(Counter(r["result"]["error"] for r in rows if r["result"]["error"])),
                observedTokens=sum(r["input"] + r["output"] for r in replies),
                cachedTokens=(sum(r["cached"] for r in replies)
                              if all(r["cached"] is not None for r in replies) else None),
                taskResults=[dict(arm=r["arm"], task=r["task"], **{k: r["result"][k] for k in
                             ("pass", "calls", "input", "output", "ms", "checks", "error")}) for r in rows])


def audit(run, *, with_receipts=False):
    require(re.fullmatch(r"v8-[0-9a-f-]{36}", run), "Invalid run ID")
    verify_adapters(ROOT)
    path = local_path(ROOT, Path("logs", run + ".jsonl"))
    raw = path.read_bytes()
    checksum = sha256(raw).hexdigest()
    sidecar = local_path(ROOT, Path("logs", run + ".jsonl.sha256"))
    require(checksum == sidecar.read_text(encoding="ascii").strip(), "Checksum mismatch")
    head, *rows, footer = [json.loads(s, object_pairs_hook=unique) for s in raw.splitlines()]
    require(head["schema"] == "TEOHE-v8-live-1" and head["id"] == run, "Unexpected header")
    cfg = json.loads((ROOT / "data/v8/study.json").read_text(encoding="utf8"))
    tasks = json.loads((ROOT / "data/v7/pilot.json").read_text(encoding="utf8"))["tasks"]
    stats = recount(head, rows, footer, cfg, tasks)
    result = subprocess.run(["node", "scripts/v8.mts", "replay", run], cwd=ROOT, stdout=subprocess.PIPE)
    bad = bool(stats["errors"] or not stats["calls"])
    require(result.returncode == (2 if bad else 0) and b"Replayed" in result.stdout, "Replay failed")
    require(path.read_bytes() == raw, "Log changed during audit")
    if with_receipts:
        stats["receipts"] = [dict(arm=row["arm"], task=row["task"], chars=e["data"]["systemChars"],
                                  **{k: e["data"]["reply"][k] for k in ("input", "output", "cached")})
                             for row in rows for e in row["events"]
                             if e["kind"] == "receipt" and "reply" in e["data"]]
        stats["plan"] = {key: cfg[key] for key in ("maxCallsPerModel", "maxTokensPerModel")}
        stats["protocol"] = (ROOT / "data/v8/study.sha256").read_text(encoding="ascii").strip()
        require(re.fullmatch(r"[a-f0-9]{64}", stats["protocol"]), "Invalid protocol ID")
    return dict(id=run, checksum=checksum, git=head["git"], model=head["model"], versions=head["versions"],
                pi=head["plan"]["pi"]["version"], backend=head["backend"], started=head["started"],
                setup=head["setup"], **stats)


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
    print(out.name, result["slots"], "slots", result["calls"], "calls", result["errors"])
    return 2 if result["errors"] or not result["calls"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
