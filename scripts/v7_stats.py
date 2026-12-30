"""Recompute per-arm charges from the complete V7 ledger, outside the runner."""
from collections import Counter
from math import ceil
from statistics import median

from audit_fresh import paired
from audit_transfer import require

REFERENCE, TARGET = "teohe6", "teohe7"
BASE_SETUP = {"local6", REFERENCE, "v7Core", "v7Hybrid", TARGET}
FIELDS = ("n", "passed", "calls", "errors", "tokens", "ms", "setupMs", "setupTokens")


def count(value):
    return type(value) is int and 0 <= value <= 2**53 - 1


def totals(rows):
    results = [row["result"] for row in rows]
    failures = Counter(r["error"] for r in results if r["error"] is not None)
    return dict(n=len(results), passed=sum(r["pass"] for r in results),
                calls=sum(r["calls"] for r in results), errors=sum(failures.values()),
                errorTypes=dict(failures), ms=sum(r["ms"] for r in results),
                input=None if failures else sum(r["input"] for r in results),
                output=None if failures else sum(r["output"] for r in results),
                tokens=None if failures else sum(r["input"] + r["output"] for r in results))


def describe(arm, rows, base_ms, extra):
    stats = totals(rows)
    durations = sorted(r["result"]["ms"] for r in rows)
    require(bool(durations), "Missing V7 arm")
    setup_ms = base_ms if arm in BASE_SETUP else 0
    if arm == TARGET:
        setup_ms += extra["ms"]
    setup_tokens = extra["tokens"] if arm == TARGET else 0
    charge = None if None in (stats["tokens"], setup_tokens) else stats["tokens"] + setup_tokens
    passed = stats["passed"]
    return dict(arm=arm, **stats, setupMs=setup_ms, setupTokens=setup_tokens,
                medianMs=median(durations), p95Ms=durations[ceil(.95 * len(durations)) - 1],
                rawMsPerPass=stats["ms"] / passed if passed else None,
                msPerPass=(stats["ms"] + setup_ms) / passed if passed else None,
                rawTokensPerPass=stats["tokens"] / passed if passed and stats["tokens"] is not None else None,
                tokensPerPass=charge / passed if passed and charge is not None else None)


def check_groups(groups, reported):
    by_arm = {g["arm"]: g for g in reported}
    require(len(reported) == len(by_arm) == len(groups), "Missing or duplicate group")
    for actual in groups:
        arm = actual["arm"]
        require(arm in by_arm, "Unplanned V7 group")
        for field in FIELDS:
            value = by_arm[arm][field]
            require((value is None or count(value)) and actual[field] == value,
                    f"V7 group mismatch for {arm} {field}")


def compare(rows, repeats):
    pairs = {arm: {(r["task"], r["repeat"]): r["result"] for r in rows if r["arm"] == arm}
             for arm in (TARGET, REFERENCE)}
    require(pairs[TARGET] and pairs[TARGET].keys() == pairs[REFERENCE].keys(), "Unpaired V7 comparison")
    stats = paired(pairs[TARGET], pairs[REFERENCE])
    # Repeated observations of a task are not independent. Failed infrastructure
    # also prevents interpreting a discordance as a difference in solution quality.
    if repeats != 1 or any(r["error"] is not None for group in pairs.values() for r in group.values()):
        stats["exact"] = None
    return stats


def crossing(fixed, savings, n):
    """Costs are integers. Savings spans n paired tasks, so avoid rounding their mean."""
    require(type(fixed) is int and type(savings) is int and count(n) and n > 0, "Invalid cost pair")
    result = dict(extra=fixed, savedPerTask=savings / n)
    if savings > 0 and fixed > 0:
        return dict(result, status="crossing", even=(fixed * n + savings - 1) // savings,
                    cheaper=fixed * n // savings + 1)
    if savings < 0 and fixed < 0:
        return dict(result, status="temporary", dearer=(-fixed * n) // (-savings) + 1)
    if fixed == savings == 0:
        return dict(result, status="equal")
    return dict(result, status="cheaper" if savings >= 0 and fixed <= 0 else "never")


def break_even(groups, comparison):
    arms = {g["arm"]: g for g in groups}
    base, target = arms[REFERENCE], arms[TARGET]
    # Equal totals can conceal a change in which tasks were solved.
    if (comparison["wins"] or comparison["losses"] or not base["passed"]
            or base["errors"] or target["errors"] or target["setupTokens"] is None):
        return None
    return {unit: crossing(target[setup] - base[setup], base[unit] - target[unit], target["n"])
            for unit, setup in [("ms", "setupMs"), ("tokens", "setupTokens")]}


def recount(head, rows, footer):
    config = head["plan"]["config"]
    require(count(head["baseSetupMs"]) and count(footer["selectionMs"]), "Invalid setup duration")
    setup = [r for r in rows if r["phase"] != "evaluation"]
    evaluation = [r for r in rows if r["phase"] == "evaluation"]
    extra = totals(setup)
    extra["ms"] += footer["selectionMs"]
    groups = [describe(arm, [r for r in evaluation if r["arm"] == arm], head["baseSetupMs"], extra)
              for arm in config["arms"]]
    check_groups(groups, footer["groups"])
    comparison = compare(evaluation, config["repeats"])
    by_task = [dict(task=t, passed={g["arm"]: sum(r["result"]["pass"] for r in evaluation
                                                  if r["task"] == t and r["arm"] == g["arm"])
                                   for g in groups}) for t in config["tasks"]]
    return dict(groups=groups, setup=extra, baseSetupMs=head["baseSetupMs"],
                selectionMs=footer["selectionMs"], evaluation=totals(evaluation),
                uniqueTasks=len(config["tasks"]), repeats=config["repeats"],
                comparison=comparison, byTask=by_task, breakEven=break_even(groups, comparison))
