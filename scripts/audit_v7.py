"""Independently account for a complete live V7 run, then require offline Node replay."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
from shutil import copyfile
import subprocess

from audit_prompts import audit_messages
from audit_transfer import require
from audit_v6 import check_usage
from replica_report import render_quarto
from replica_setup import ROOT, local_path
from report_lang import add_argument, template
from v7_decision import check_decision
from v7_stats import check_groups, count, recount


def unique(pairs):
    obj = dict(pairs)
    require(len(pairs) == len(obj), "Duplicate JSON property")
    return obj


def identifier(value):
    require(isinstance(value, str) and re.fullmatch("[a-z0-9][a-z0-9-]{0,59}", value),
            "Invalid V7 identifier")
    return value


def read_run(run_id, root=ROOT):
    path = Path("logs", identifier(run_id) + ".jsonl")
    text = local_path(root, path).read_text(encoding="utf8")
    expected = local_path(root, path.with_suffix(".jsonl.sha256")).read_text(encoding="utf8").strip()
    require(sha256(text.encode("utf8")).hexdigest() == expected, "Wrong V7 checksum")
    lines = text.splitlines()
    require(len(lines) >= 3, "Incomplete V7 log")
    head, *rows, footer = (json.loads(s, object_pairs_hook=unique) for s in lines)
    require(head["schema"] == "TEOHE-v7-1" and head["id"] == run_id and
            head["source"] == "local-inference" and footer["kind"] == "summary", "Invalid V7 run")
    key = identifier(head["key"])
    profile = local_path(root, Path("data/profiles", key + ".json"))
    expected_profile = json.loads(profile.read_text(encoding="utf8"), object_pairs_hook=unique)
    require(key in head["plan"]["config"]["profiles"] and
            all(head["engine"].get(k) == v for k, v in expected_profile.items()), "Unexpected V7 profile")
    return head, rows, footer, expected


def slot(item):
    require(count(item["repeat"]), "Invalid V7 repeat")
    return item["phase"], item["arm"], item["task"], item["repeat"]


def check_order(plan, rows):
    config = plan["config"]
    repeats = config["repeats"]
    require(count(repeats) and 1 <= repeats <= len(rows), "Invalid repetition count")
    tasks = config["development"] + config["validation"] + config["tasks"]
    arms = config["arms"]
    require(len(set(tasks)) == len(tasks) and len(set(arms)) == len(arms), "Overlapping V7 design")
    n = len(config["development"]) + 2 * len(config["validation"]) + repeats * len(arms) * len(config["tasks"])
    require(len(rows) == len(plan["order"]) == n, "Incomplete V7 schedule")
    expected = {("development", "parent", t, 0) for t in config["development"]}
    expected.update(("validation", a, t, 0) for t in config["validation"] for a in ("parent", "candidate"))
    expected.update(("evaluation", a, t, repeat)
                    for t in config["tasks"] for a in arms for repeat in range(repeats))
    require(set(map(slot, plan["order"])) == expected, "Unexpected V7 matrix")
    for i, (actual, planned) in enumerate(zip(rows, plan["order"], strict=True)):
        require(slot(actual) == slot(planned), f"Wrong V7 slot {i}")


def check_trial(row):
    result = row["result"]
    require(type(result["pass"]) is bool and
            all(count(result[k]) for k in ("ms", "verifyMs", "calls", "checks", "cached", "guardRejected")),
            "Invalid trial counters")
    if result["error"] is None:
        require(count(result["input"]) and count(result["output"]), "Invalid token counters")
    elapsed = [event["data"] for event in row["events"] if event["kind"] == "elapsed"]
    require(len(elapsed) >= 2 and all(map(count, elapsed)) and elapsed == sorted(elapsed) and
            elapsed[-1] == result["ms"] and elapsed[-1] - elapsed[-2] == result["verifyMs"],
            "Wrong V7 trial clock")
    check_usage(row)


def audit(run_id):
    head, rows, footer, digest = read_run(run_id)
    check_order(head["plan"], rows)
    for row in rows:
        check_trial(row)
    engine = head["engine"]
    messages = audit_messages(rows, engine["model"])
    stats = recount(head, rows, footer)
    decision = check_decision(head["plan"]["config"], rows, footer["decision"])
    # Replay also evaluates answers and recomputes the deployment decision.
    replay = subprocess.check_output(
        ["node", "scripts/v7.mts", "replay", "--run-id", run_id],
        cwd=ROOT, encoding="utf8",
    )
    check_groups(stats["groups"], json.loads(replay, object_pairs_hook=unique)["groups"])
    require(read_run(run_id)[-1] == digest, "Log changed during V7 replay")
    return dict(schema="TEOHE-v7-audit-1", id=run_id, checksum=digest, key=head["key"],
                model=engine["model"], revision=engine["revision"], git=head["git"],
                versions=dict(node=head["node"], pi=head["pi"]["version"],
                              python=engine["python"], torch=engine["torch"],
                              transformers=engine["transformers"]),
                messages=messages, decision=decision, config=head["plan"]["file"], **stats)


def report(summary, root=ROOT, lang="en"):
    name = identifier(summary["id"]) + "-report"
    serialized = json.dumps(summary, indent=2, allow_nan=False) + "\n"
    source = template(root, "v7", lang)
    # Reuse only a completed, identical render. Preserve older or partial directories.
    for index in range(1000):
        location = Path("logs", name if not index else f"{name}-{index}")
        folder = local_path(root, location)
        try:
            folder.mkdir(exist_ok=False)
            break
        except FileExistsError:
            files = {f: local_path(root, location / f) for f in
                     ("summary.json", "v7.lua", "v7.qmd", "v7.html", "v7.html.sha256")}
            if (all(p.is_file() for p in files.values())
                    and files["summary.json"].read_text(encoding="utf8") == serialized
                    and files["v7.lua"].read_bytes() == (root / "report/v7.lua").read_bytes()
                    and files["v7.qmd"].read_bytes() == source.read_bytes()
                    and sha256(files["v7.html"].read_bytes()).hexdigest()
                    == files["v7.html.sha256"].read_text(encoding="ascii").strip()):
                return files["v7.html"]
    else:
        raise ValueError("Too many archived renders of this run")
    (folder / "summary.json").write_text(serialized, encoding="utf8")
    copyfile(root / "report/v7.lua", folder / "v7.lua")
    copyfile(source, folder / "v7.qmd")
    html = render_quarto(folder / "v7.qmd")
    text = html.read_text(encoding="utf8")
    require(all(s in text for s in ("TEOHE", "V7", "<table", summary["checksum"])) and
            'id="v7-results"' not in text, "Incomplete V7 report")
    (folder / "v7.html.sha256").write_text(sha256(html.read_bytes()).hexdigest() + "\n", encoding="ascii")
    return html


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--report", action="store_true")
    add_argument(parser)
    args = parser.parse_args()
    summary = audit(args.run_id)
    print(json.dumps(summary, allow_nan=False))
    if args.report:
        print("V7 report", report(summary, lang=args.lang).relative_to(ROOT))
    if summary["setup"]["errors"] or summary["evaluation"]["errors"] or not summary["messages"]["all"]["calls"]:
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
