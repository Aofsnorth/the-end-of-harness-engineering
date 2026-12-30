"""Recount the published tables from the locked trials, independently of the TS replay."""
import csv
from hashlib import sha256
import json
from math import comb
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def compare_pairs(scores, tasks, arm, published):
    diffs = [int(scores[t, "teohe4"]) - int(scores[t, arm]) for t in tasks]
    wins, ties, losses = (diffs.count(x) for x in (1, 0, -1))
    n = wins + losses
    tail = sum(comb(n, i) for i in range(min(wins, losses) + 1))
    p = min(1, 2 * tail / 2**n) if n else None
    expected = dict(wins=wins, ties=ties, losses=losses, delta=sum(diffs) / len(tasks), exactP=p)
    require(all(published[k] == v for k, v in expected.items()), f"Paired result mismatch {arm}")


def recount(plan, study, ledger):
    name = study["name"]
    path = DATA / "raw" / (name + ".jsonl")
    text = path.read_text(encoding="utf8")
    digest = sha256(text.encode()).hexdigest()
    require(digest == study["checksum"] == path.with_suffix(".jsonl.sha256").read_text().strip(),
            f"Checksum mismatch {name}")
    head, *rows = map(json.loads, text.splitlines())
    require(head["protocol"] == plan and head["engine"]["model"] == study["model"], name)
    totals = {arm: dict(passed=0, checks=0, calls=0, ms=0, errors=0, input=0, output=0)
              for arm in plan["arms"]}
    scores = {}
    entries = [r for r in ledger if r["study"] == name]
    for slot, row, item in zip(plan["order"], rows, entries, strict=True):
        task, arm, result = row["task"], row["arm"], row["result"]
        require(slot == dict(arm=arm, task=task) and (task, arm) not in scores, "Invalid schedule")
        scores[task, arm] = result["pass"]
        events = row["events"]
        outputs = [e["data"] for e in events if e["kind"] == "completion"]
        require(len(outputs) == result["calls"] == sum(e["kind"] == "dispatch" for e in events),
                f"Call count {task}/{arm}")
        require(result["checks"] == sum(e["kind"] == "check" for e in events), "Check count")
        group = totals[arm]
        for key in ("calls", "ms", "checks"):
            group[key] += result[key]
        group["passed"] += int(result["pass"])
        tokens = "NA"
        if result["error"] is not None:
            require(not result["pass"], "Failed trial counted as success")
            group["errors"] += 1
        else:
            for key in ("input", "output"):
                count = sum(o["usage"][key] for o in outputs)
                require(count == result[key], f"Usage mismatch {task}/{arm}")
                group[key] += count
            tokens = str(result["input"] + result["output"])
        require(item == {"study": name, "task": task, "arm": arm, "rep": "1",
                         "pass": str(result["pass"]).lower(), "ms": str(result["ms"]),
                         "tokens": tokens, "error": result["error"] or ""}, "CSV mismatch")
    for group in study["groups"]:
        total = totals.pop(group["arm"])
        if total["errors"]:
            total.update(input=None, output=None)
        require(all(group[k] == v for k, v in total.items()), "Aggregate mismatch")
    require(not totals, "Missing aggregate")
    for arm, key in [("retry4", "vsRetry"), ("formatRetry", "vsFormat"), ("searchOnly", "vsSearch")]:
        compare_pairs(scores, plan["tasks"], arm, study[key])
    print(name, len(rows), "trials, CSV, usage, totals and paired results verified")


if __name__ == "__main__":
    plan = json.loads((DATA / "transfer-plan.json").read_text(encoding="utf8"))
    derived = DATA / "derived"
    summary = json.loads((derived / "summary.json").read_text(encoding="utf8"))
    with (derived / "trials.csv").open(encoding="utf8", newline="") as handle:
        ledger = list(csv.DictReader(handle))
    for key in plan["profiles"]:
        study, = [entry for entry in summary if entry.get("name") == "transfer-" + key]
        recount(plan, study, ledger)
