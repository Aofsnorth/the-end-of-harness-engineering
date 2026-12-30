"""Independent recount of supplemental tables, including charges for failed CLI turns."""
import csv
from hashlib import sha256
import json

from audit_transfer import DATA, require


def read_rows(name):
    file = DATA / "supplement" / (name + ".jsonl")
    raw = file.read_text(encoding="utf8")
    digest = sha256(raw.encode()).hexdigest()
    require(digest == file.with_suffix(".jsonl.sha256").read_text().strip(), "Checksum " + name)
    header, *rows = map(json.loads, raw.splitlines())
    require(header["engine"]["effectiveMode"] == "greedy_search", "Wrong generation mode")
    require(header["engine"]["model"] == "Nanbeige/Nanbeige4.3-3B", "Unexpected model")
    return rows


def resources(row):
    result = row["result"]
    measured = [e["data"]["usage"] for e in row["events"]
                if e["kind"] == "completion" and "usage" in e["data"]]
    if row.get("unreturned"):
        require(result["error"] and not result["pass"] and not measured, "Double billing")
        measured.append(row["unreturned"]["usage"])
    if not result["error"]:
        require(len(measured) == result["calls"], "Lost completion")
        for key in ("input", "output"):
            require(sum(u[key] for u in measured) == result[key], "Incorrect token ledger")
    if len(measured) != result["calls"]:
        return None
    return sum(u["input"] + u["output"] for u in measured)


def recount(name, rows, summary, ledger):
    study, = [s for s in summary if s["name"] == name]
    key = "arm" if name == "nanbeige" else "method"
    entries = [e for e in ledger if e["study"] == name]
    require(len(rows) == len(entries) == len(study["groups"]) * 12, "Missing observations")
    seen = {}
    for row, entry in zip(rows, entries, strict=True):
        method, task = row[key], row["task"]
        result = row["result"]
        require((method, task) not in seen, "Duplicate task")
        tokens = resources(row)
        seen[method, task] = result, tokens
        expected = dict(study=name, task=task, rep="1", arm=method,
                        tokens="NA" if tokens is None else str(tokens),
                        error=result["error"] or "", ms=str(result["ms"]),
                        **{"pass": str(result["pass"]).lower()})
        require(entry == expected, "CSV discrepancy " + name)
    for group in study["groups"]:
        method = group[key]
        items = [(task, r, t) for (arm, task), (r, t) in seen.items() if arm == method]
        require(len(items) == 12, "Unbalanced CLI matrix")
        passes = sum(int(r["pass"]) for _, r, _ in items)
        require(passes == group["passed"], "Success count " + method)
        for field in ["ms", "checks", "calls"]:
            require(sum(r[field] for _, r, _ in items) == group[field], "Mismatched " + field)
        tokens = [cost for _, _, cost in items]
        total = None if None in tokens else sum(tokens)
        require(total == group["tokens"], "Token aggregate " + method)
        require((total / passes if passes and total is not None else None) == group["tokensPerPass"],
                "Token cost per success " + method)
        require((group["ms"] / passes if passes else None) == group["msPerPass"], "Time per success")
        if method == "teohe4":
            continue
        if key == "arm":
            ref = study[{"pi": "vsPi", "retry4": "vsRetry", "formatRetry": "vsFormat",
                         "searchOnly": "vsSearch"}[method]]
        else:
            ref, = [p for p in study["contrasts"] if p[key] == method]
        differences = [int(seen["teohe4", task][0]["pass"]) - int(r["pass"])
                       for task, r, _ in items]
        require(all(ref[k] == differences.count(d) for k, d in zip(["wins", "ties", "losses"], [1, 0, -1])),
                "Paired counts " + method)
    print(name, len(rows), "rows, cost per success and paired contrasts verified")


if __name__ == "__main__":
    derived = DATA / "derived"
    results = json.loads((derived / "summary.json").read_text(encoding="utf8"))
    with (derived / "trials.csv").open(encoding="utf8", newline="") as stream:
        entries = list(csv.DictReader(stream))
    recount("nanbeige", read_rows("nanbeige-pi") + read_rows("nanbeige"), results, entries)
    recount("cli-nanbeige", read_rows("cli-nanbeige"), results, entries)
