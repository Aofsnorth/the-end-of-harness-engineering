"""Independently recount the fresh study from events, including unsuccessful trials."""
import csv
from hashlib import sha256
import json
from math import comb

from audit_transfer import DATA, require

TARGET = "teohe5"
ARMS = ("pi", "retry4", "formatRetry", "teohe4", TARGET, "searchOnly")


def read_rows(key):
    path = DATA / "fresh" / (key + ".jsonl")
    text = path.read_text(encoding="utf8")
    require(sha256(text.encode()).hexdigest() == path.with_suffix(".jsonl.sha256").read_text().strip(),
            "Checksum mismatch " + key)
    header, *rows = map(json.loads, text.splitlines())
    profile = json.loads((DATA / "profiles" / (key + ".json")).read_text(encoding="utf8"))
    engine = header["engine"]
    require(header["source"] == "local-inference" and header["key"] == key and
            all(engine[k] == v for k, v in profile.items()), "Unexpected profile " + key)
    if key == "nanbeige":
        require(engine["effectiveMode"] == "greedy_search", "Wrong decoding mode")
    return rows


def cost(row):
    result, events = row["result"], row["events"]
    calls = [e["data"] for e in events if e["kind"] == "completion"]
    require(len(calls) == result["calls"] == sum(e["kind"] == "dispatch" for e in events),
            "Incorrect call count")
    require(result["checks"] == sum(e["kind"] == "check" for e in events), "Incorrect check count")
    require(events[-1] == {"kind": "score", "data": result}, "Score differs from trace")
    if result["error"] is not None:
        require(not result["pass"] and result["input"] is None and result["output"] is None,
                "Invalid failure")
        return None
    for field in ("input", "output"):
        require(sum(c["usage"][field] for c in calls) == result[field], "Token ledger mismatch")
    return result["input"] + result["output"]


def paired(target, other):
    differences = [int(target[t]["pass"]) - int(other[t]["pass"]) for t in target]
    wins, ties, losses = (differences.count(d) for d in (1, 0, -1))
    n = wins + losses
    tail = sum(comb(n, k) for k in range(min(wins, losses) + 1))
    exact = min(1, 2 * tail / 2**n) if n else None
    return dict(wins=wins, ties=ties, losses=losses, exact=exact)


def recount(name, rows, summary, ledger):
    study, = [s for s in summary if s["name"] == name]
    entries = [e for e in ledger if e["study"] == name]
    require(len(entries) == len(rows) == 12 * len(ARMS), "Incomplete matrix " + name)
    results = {arm: {} for arm in ARMS}
    costs = {arm: [] for arm in ARMS}
    for row, entry in zip(rows, entries, strict=True):
        arm, task, result = row["arm"], row["task"], row["result"]
        require(arm in results and task not in results[arm], "Unexpected or duplicate trial")
        results[arm][task] = result
        tokens = cost(row)
        costs[arm].append(tokens)
        require(entry == {"study": name, "task": task, "arm": arm, "rep": "1",
                          "pass": str(result["pass"]).lower(), "ms": str(result["ms"]),
                          "tokens": "NA" if tokens is None else str(tokens),
                          "error": result["error"] or ""}, "CSV mismatch " + name)
    require(all(len(group) == 12 and group.keys() == results[TARGET].keys()
                for group in results.values()), "Unpaired tasks")
    require(len(study["groups"]) == len(ARMS) and len(study["contrasts"]) == len(ARMS) - 1,
            "Unexpected table size")
    for arm, group in results.items():
        published, = [g for g in study["groups"] if g["arm"] == arm]
        totals = {field: sum(r[field] for r in group.values()) for field in ("ms", "calls", "checks")}
        passed = sum(r["pass"] for r in group.values())
        tokens = None if None in costs[arm] else sum(costs[arm])
        totals.update(passed=passed, tokens=tokens, msPerPass=totals["ms"] / passed if passed else None,
                      tokensPerPass=tokens / passed if passed and tokens is not None else None)
        require(all(published[k] == v for k, v in totals.items()), "Aggregate mismatch " + arm)
        if arm == TARGET:
            continue
        ref, = [c for c in study["contrasts"] if c["arm"] == arm]
        require(all(ref[k] == v for k, v in paired(results[TARGET], group).items()),
                "Paired result mismatch " + arm)


if __name__ == "__main__":
    derived = DATA / "derived"
    summary = json.loads((derived / "summary.json").read_text(encoding="utf8"))
    with (derived / "trials.csv").open(encoding="utf8", newline="") as handle:
        ledger = list(csv.DictReader(handle))
    for key in ("nanbeige", "lfm3"):
        name = "fresh-" + key
        rows = read_rows(key)
        recount(name, rows, summary, ledger)
        print(name, len(rows), "rows, CSV, usage, cost per success and paired exact tests verified")
