"""Independent V6 accounting audit. No inference or scoring of candidate code."""
import csv
from hashlib import sha256
import json
from math import ceil

from audit_fresh import paired
from audit_transfer import DATA, require

ARMS = ("pi", "retry4", "formatRetry", "teohe4", "teohe5", "local6", "teohe6")
TARGET = "teohe6"


def read_rows(key):
    path = DATA / "v6" / (key + ".jsonl")
    text = path.read_text(encoding="utf8")
    require(sha256(text.encode()).hexdigest() == path.with_suffix(".jsonl.sha256").read_text().strip(),
            "Checksum mismatch " + key)
    head, *rows = map(json.loads, text.splitlines())
    profile = json.loads((DATA / "profiles" / (key + ".json")).read_text(encoding="utf8"))
    engine = head["engine"]
    require(head["source"] == "local-inference" and head["key"] == key and
            all(engine[k] == v for k, v in profile.items()), "Unplanned model " + key)
    if key == "nanbeige":
        require(engine["effectiveMode"] == "greedy_search", "Wrong decoding mode")
    setup = head["setup"]["ms"]
    require(type(setup) is int and setup >= 0, "Invalid setup duration")
    return setup, rows


def check_usage(row):
    events, r = row["events"], row["result"]
    require(events[-1] == {"kind": "score", "data": r}, "Changed score")
    calls = [e["data"] for e in events if e["kind"] == "completion"]
    checks = [e["data"] for e in events if e["kind"] == "check"]
    require(len(calls) == r["calls"] == sum(e["kind"] == "dispatch" for e in events),
            "Call ledger mismatch")
    require(r["checks"] == len(checks) and
            r["guardRejected"] == sum(c.get("rejected") is True for c in checks) and
            r["cached"] == sum(e["kind"] == "cache" for e in events), "Check ledger mismatch")
    if r["error"] is not None:
        require(not r["pass"] and r["input"] is None and r["output"] is None, "Invalid failure")
        return None
    for field in ("input", "output"):
        require(sum(c["usage"][field] for c in calls) == r[field], "Token ledger mismatch")
    return r["input"] + r["output"]


def aggregate(group, investment):
    outcomes = list(group.values())
    count = sum(r["pass"] for r in outcomes)
    errors = sum(r["error"] is not None for r in outcomes)
    ms = sum(r["ms"] for r in outcomes)
    tokens = None if errors else sum(r["input"] + r["output"] for r in outcomes)
    totals = {k: sum(r[k] for r in outcomes) for k in ("checks", "cached", "guardRejected", "calls")}
    totals.update(n=len(group), passed=count, ms=ms, errors=errors, tokens=tokens,
                  publicOnly=sum(r["dev"] and not r["pass"] for r in outcomes),
                  skipped=sum(r["calls"] == 0 for r in outcomes),
                  short=sum(r["pass"] and r["ms"] <= 10000 and r["input"] + r["output"] <= 512
                            for r in outcomes),
                  msPerPass=ms / count if count else None,
                  tokensPerPass=tokens / count if count and tokens is not None else None,
                  chargedMsPerPass=(ms + investment) / count if count else None)
    return totals


def compare(arm, results, totals, setup):
    target, ref = totals[TARGET], totals[arm]
    expected = paired(results[TARGET], results[arm])
    eligible = (not expected["losses"] and not target["errors"] and not ref["errors"]
                and target["passed"] > 0 and ref["passed"] > 0)
    saved = ref["ms"] - target["ms"]
    investment = 0 if arm == "local6" else setup
    expected.update(delta=(expected["wins"] - expected["losses"]) / target["n"],
                    dominates=eligible and target["tokensPerPass"] < ref["tokensPerPass"]
                    and target["chargedMsPerPass"] < ref["chargedMsPerPass"],
                    breakEvenTasks=ceil(investment * target["n"] / saved)
                    if eligible and saved > 0 else None)
    return expected


def recount(name, setup, rows, summary, ledger):
    study, = [s for s in summary if s["name"] == name]
    entries = [e for e in ledger if e["study"] == name]
    results = {arm: {} for arm in ARMS}
    for row, entry in zip(rows, entries, strict=True):
        arm, task, r = row["arm"], row["task"], row["result"]
        require(arm in results and task not in results[arm], "Unknown or duplicate trial")
        results[arm][task] = r
        tokens = check_usage(row)
        require(entry == dict(study=name, task=task, arm=arm, rep="1", ms=str(r["ms"]),
                              tokens="NA" if tokens is None else str(tokens), error=r["error"] or "",
                              **{"pass": str(r["pass"]).lower()}), "CSV mismatch " + name)
    tasks = results[TARGET].keys()
    require(0 < len(tasks) <= 12 and all(g.keys() == tasks for g in results.values()),
            "Unpaired V6 results")
    require(len(study["groups"]) == len(ARMS) and len(study["contrasts"]) == len(ARMS) - 1,
            "Unexpected table size")
    totals = {arm: aggregate(g, setup if arm in ("local6", TARGET) else 0)
              for arm, g in results.items()}
    for arm, metrics in totals.items():
        group, = [g for g in study["groups"] if g["arm"] == arm]
        require(all(group[k] == v for k, v in metrics.items()), "Aggregate mismatch " + arm)
        if arm != TARGET:
            contrast, = [g for g in study["contrasts"] if g["arm"] == arm]
            expected = compare(arm, results, totals, setup)
            require(all(contrast[k] == v for k, v in expected.items()), "Contrast mismatch " + arm)


if __name__ == "__main__":
    derived = DATA / "derived"
    summary = json.loads((derived / "summary.json").read_text(encoding="utf8"))
    with (derived / "trials.csv").open(encoding="utf8", newline="") as handle:
        ledger = list(csv.DictReader(handle))
    for key in ("lfm3", "nanbeige"):
        name = "v6-" + key
        setup, rows = read_rows(key)
        recount(name, setup, rows, summary, ledger)
        print(name, len(rows), "rows, call and check ledgers, paired scores and costs verified")
