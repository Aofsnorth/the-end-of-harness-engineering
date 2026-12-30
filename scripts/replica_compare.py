"""Independent accounting and paired comparisons of V6 replications."""
from datetime import datetime, timezone
from hashlib import sha256
import json

from audit_prompts import audit_messages
from audit_transfer import DATA, require
from audit_v6 import ARMS, TARGET, aggregate, check_usage, compare
from replica_setup import MODELS

ARM_LABELS = {
    "pi": "Pi",
    "retry4": "Retry",
    "formatRetry": "Retry + format",
    "teohe4": "V4",
    "teohe5": "V5",
    "local6": "V6 local",
    "teohe6": "V6",
}


def verify_reference_inputs(data_dir=DATA):
    plan_path = data_dir / "v6/plan.json"
    index_path = data_dir / "v6/index.json"
    require(plan_path.is_file() and index_path.is_file(), "Missing V6 plan or catalog index")
    plan_hash = file_digest_lf(plan_path)
    index = json.loads(index_path.read_text(encoding="utf8"))
    require(index["plan"] == plan_hash, "data/v6/index.json plan digest mismatch")
    for spec in MODELS:
        log = data_dir / "v6" / f"{spec['key']}.jsonl"
        text = log.read_text(encoding="utf8").replace("\r\n", "\n")
        digest = sha256(text.encode("utf8")).hexdigest()
        expected = log.with_suffix(".jsonl.sha256").read_text(encoding="utf8").strip()
        require(digest == expected == index["logs"][spec["key"]], f"Reference checksum mismatch: {log}")
    return plan_hash


def file_digest_lf(path):
    text = path.read_text(encoding="utf8").replace("\r\n", "\n")
    return sha256(text.encode("utf8")).hexdigest()


def read_run(path, key, data_dir=DATA):
    text = path.read_text(encoding="utf8").replace("\r\n", "\n")
    digest = sha256(text.encode("utf8")).hexdigest()
    expected = path.with_suffix(".jsonl.sha256").read_text(encoding="utf8").strip()
    require(digest == expected, f"Checksum mismatch for {path}")
    head, *rows = (json.loads(line) for line in text.splitlines())
    plan_path = data_dir / "v6/plan.json"
    plan = json.loads(plan_path.read_text(encoding="utf8"))
    profile = json.loads((data_dir / "profiles" / f"{key}.json").read_text(encoding="utf8"))
    engine = head["engine"]
    require(head["schema"] == "TEOHE-v6-1", f"Unexpected schema in {path}")
    require(head["source"] == "local-inference" and head["key"] == key
            and head["phase"] == "exploratory", f"Unexpected run identity in {path}")
    require(head["plan"] == file_digest_lf(plan_path), f"Plan digest mismatch in {path}")
    require(head["evaluator"] == plan["evaluator"], f"Evaluator digest mismatch in {path}")
    require(head["limits"] == plan["limits"], f"Limits mismatch in {path}")
    require(head["pi"]["version"] == "1.12.0", f"Unexpected Pi version in {path}")
    require(
        head["policy"]["pack"] == "disabled" and head["policy"]["toolsExecuted"] == 0,
        f"Unexpected tool policy in {path}",
    )
    require(all(engine[k] == v for k, v in profile.items()), f"Profile mismatch in {path}")
    if key == "nanbeige":
        require(engine.get("effectiveMode") == "greedy_search", f"Wrong decoding mode in {path}")
    setup_ms = head["setup"]["ms"]
    require(type(setup_ms) is int and setup_ms >= 0, f"Invalid setup duration in {path}")
    require(len(rows) == len(plan["order"]), f"Incomplete schedule in {path}: {len(rows)} rows")
    results = {arm: {} for arm in ARMS}
    for slot, row in zip(plan["order"], rows, strict=True):
        require(row["arm"] == slot["arm"] and row["task"] == slot["task"], f"Schedule mismatch in {path}")
        require(row["task"] not in results[row["arm"]], f"Duplicate trial in {path}")
        check_usage(row)
        results[row["arm"]][row["task"]] = row["result"]
    totals = {
        arm: aggregate(group, setup_ms if arm in ("local6", TARGET) else 0)
        for arm, group in results.items()
    }
    contrasts = {
        arm: compare(arm, results, totals, setup_ms)
        for arm in ARMS
        if arm != TARGET
    }
    return {
        "path": str(path),
        "checksum": digest,
        "key": key,
        "model": profile["model"],
        "revision": profile["revision"],
        "plan": head["plan"],
        "evaluator": head["evaluator"],
        "limits": head["limits"],
        "piVersion": head["pi"]["version"],
        "piBundle": head["pi"]["bundle"],
        "node": head["environment"]["node"],
        "runtime": {k: v for k, v in engine.items() if k not in {"hardware", "probe"}},
        "messages": audit_messages(rows, engine["model"]),
        "sol": head["pi"]["sol"],
        "environment": head.get("environment", {}),
        "setupMs": setup_ms,
        "policy": head["setup"]["policy"],
        "hardware": engine.get("hardware"),
        "results": results,
        "totals": totals,
        "contrasts": contrasts,
    }


def compare_model(orig, repl):
    require(orig["key"] == repl["key"], "Mismatched model keys")
    identity = {
        "model": orig["model"] == repl["model"],
        "revision": orig["revision"] == repl["revision"],
        "plan": orig["plan"] == repl["plan"],
        "evaluator": orig["evaluator"] == repl["evaluator"],
        "limits": orig["limits"] == repl["limits"],
        "piVersion": orig["piVersion"] == repl["piVersion"],
        "piBundle": orig["piBundle"] == repl["piBundle"],
        "node": orig["node"] == repl["node"],
        "runtime": orig["runtime"] == repl["runtime"],
        "system": orig["messages"]["systemDigest"] == repl["messages"]["systemDigest"]
                  and orig["messages"]["systemTokens"] == repl["messages"]["systemTokens"],
        "sol": orig["sol"] == repl["sol"],
        "calibrationPolicy": orig["policy"] == repl["policy"],
    }
    mismatches = []
    agreed = 0
    total_trials = 0
    for arm in ARMS:
        for task in sorted(orig["results"][arm]):
            total_trials += 1
            o = orig["results"][arm][task]
            r = repl["results"][arm][task]
            if (o["pass"], o["error"]) == (r["pass"], r["error"]):
                agreed += 1
            else:
                mismatches.append(
                    {
                        "arm": arm,
                        "task": task,
                        "originalPass": o["pass"],
                        "replicationPass": r["pass"],
                        "originalError": o["error"],
                        "replicationError": r["error"],
                    }
                )
    arms_summary = []
    for arm in ARMS:
        o = orig["totals"][arm]
        r = repl["totals"][arm]
        arms_summary.append(
            {
                "arm": arm,
                "label": ARM_LABELS[arm],
                "n": o["n"],
                "originalPassed": o["passed"],
                "replicationPassed": r["passed"],
                "deltaPassed": r["passed"] - o["passed"],
                "originalErrors": o["errors"],
                "replicationErrors": r["errors"],
                "originalCalls": o["calls"],
                "replicationCalls": r["calls"],
                "originalTokens": o["tokens"],
                "replicationTokens": r["tokens"],
                "originalMs": o["ms"],
                "replicationMs": r["ms"],
                "deltaMs": r["ms"] - o["ms"],
                "originalChargedMsPerPass": o["chargedMsPerPass"],
                "replicationChargedMsPerPass": r["chargedMsPerPass"],
                "originalTokensPerPass": o["tokensPerPass"],
                "replicationTokensPerPass": r["tokensPerPass"],
            }
        )
    primary_orig = orig["contrasts"]["teohe4"]
    primary_repl = repl["contrasts"]["teohe4"]
    return {
        "key": orig["key"],
        "model": orig["model"],
        "revision": orig["revision"],
        "originalChecksum": orig["checksum"],
        "replicationChecksum": repl["checksum"],
        "referenceMessages": orig["messages"],
        "replicationMessages": repl["messages"],
        "runtimeDifferences": {
            k: [orig["runtime"].get(k), repl["runtime"].get(k)]
            for k in sorted(orig["runtime"].keys() | repl["runtime"].keys())
            if orig["runtime"].get(k) != repl["runtime"].get(k)
        },
        "identity": identity,
        "allIdentityMatched": all(identity.values()),
        "originalSetupMs": orig["setupMs"],
        "replicationSetupMs": repl["setupMs"],
        "originalHardware": orig["hardware"],
        "replicationHardware": repl["hardware"],
        "originalEnvironment": orig["environment"],
        "replicationEnvironment": repl["environment"],
        "agreedTrials": agreed,
        "totalTrials": total_trials,
        "mismatches": mismatches,
        "arms": arms_summary,
        "primaryContrastV6VsV4": {
            "original": primary_orig,
            "replication": primary_repl,
        },
        "totalErrors": sum(r["errors"] for r in repl["totals"].values()),
    }


def build_comparison(run_id, orig_runs, repl_runs, exit_codes):
    models = []
    agreed = 0
    total = 0
    for spec in MODELS:
        key = spec["key"]
        item = compare_model(orig_runs[key], repl_runs[key])
        item["runnerExitCode"] = exit_codes[key]
        models.append(item)
        agreed += item["agreedTrials"]
        total += item["totalTrials"]
    return {
        "schema": "TEOHE-reproduction-v6-2",
        "runId": run_id,
        "generatedAtUtc": datetime.now(timezone.utc).isoformat(),
        "models": models,
        "overallAgreedTrials": agreed,
        "overallTotalTrials": total,
        "allIdentityMatched": all(m["allIdentityMatched"] for m in models),
        "totalReplicationErrors": sum(m["totalErrors"] for m in models),
    }
