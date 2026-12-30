"""Reconstruct the deployment decision from public trials, independently of TypeScript."""
from audit_transfer import require


def validation(rows):
    passed = {r["task"] for r in rows if r["result"]["pass"]}
    results = [r["result"] for r in rows]
    elapsed = sum(r["ms"] for r in results)
    errors = sum(r["error"] is not None for r in results)
    tokens = None if errors else sum(r["input"] + r["output"] for r in results)
    return passed, dict(n=len(results), errors=errors, passed=len(passed), ms=elapsed, tokens=tokens,
                        msPerPass=elapsed / len(passed) if passed else None,
                        tokensPerPass=tokens / len(passed) if passed and not errors else None)


def verdict(parent, candidate, before, after, lost, thresholds):
    if parent == candidate:
        return "unchanged"
    if before["errors"] or after["errors"]:
        return "execution-error"
    if lost:
        return "regression"
    if not before["passed"] or not after["passed"]:
        return "insufficient-evidence"
    better = after["passed"] > before["passed"]
    for metric, margin in [("msPerPass", "timeTolerance"), ("tokensPerPass", "tokenTolerance")]:
        allowed = before[metric] * thresholds[margin]
        change = after[metric] - before[metric]
        if change > allowed:
            return "cost-increase"
        better |= change < -allowed
    return "improved" if better else "tie"


def check_decision(config, rows, recorded):
    development = [r["result"] for r in rows if r["phase"] == "development"]
    options = config["options"]
    initial = options[0]
    candidate = initial
    if (development and all(r["error"] is None for r in development)
            and sum(r["calls"] > 0 for r in development) * 2 >= len(development)):
        candidate = min((n for n in options if n > initial), default=initial)
    base, trial = {"initialChecks": initial}, {"initialChecks": candidate}
    groups = [[r for r in rows if r["phase"] == "validation" and r["arm"] == arm]
              for arm in ("parent", "candidate")]
    left, before = validation(groups[0])
    right, after = validation(groups[1])
    lost = len(left - right)
    reason = verdict(base, trial, before, after, lost, config["thresholds"])
    accepted = reason == "improved"
    selected = trial if accepted else base
    expected = dict(parent=base, candidate=trial, before=before, after=after,
                    lost=lost, accepted=accepted, reason=reason, selected=selected)
    require(expected == recorded and recorded["accepted"] is accepted, "Wrong V7 decision")
    policies = dict(parent=base, candidate=trial, v7Core=base, v7Hybrid=base, teohe7=selected)
    for row in rows:
        if row["arm"] in policies:
            snapshots = [e["data"]["policy"] for e in row["events"] if e["kind"] == "snapshot"]
            require(snapshots == [policies[row["arm"]]], "Unexpected V7 policy snapshot")
    return expected
