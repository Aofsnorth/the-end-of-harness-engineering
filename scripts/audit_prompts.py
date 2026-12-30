"""Validate the effective, model-specific V6 message/tool envelope, not just the CLI flags."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from statistics import median

from audit_transfer import DATA, require


def system_digest(system):
    return sha256(system.encode("utf8")).hexdigest()


def reference_system(model):
    """Use the frozen Pi envelope, changing only its declared model name."""
    with (DATA / "v6/lfm3.jsonl").open(encoding="utf8") as stream:
        original = json.loads(next(stream))["engine"]["model"]
        text = next(event["data"]["request"]["messages"][0]["content"]
                    for line in stream for event in json.loads(line)["events"]
                    if event["kind"] == "completion" and "usage" in event["data"])
    require(text.count(original) == 1 and f"model {original} (provider: teohe-local)" in text
            and text.endswith("<cwd>/workspace</cwd>"), "Invalid reference envelope")
    return text.replace(original, model)


def audit_messages(rows, model):
    calls = []
    system = reference_system(model)
    for row in rows:
        prompt = None
        for event in row["events"]:
            data = event["data"]
            if event["kind"] == "dispatch":
                require(prompt is None, "Overlapping requests")
                prompt = data["prompt"]
            if event["kind"] != "completion":
                continue
            require(prompt is not None, "Unexpected completion")
            if "failure" in data:
                require(bool(row["result"]["error"]), "Unreported inference failure")
                prompt = None
                continue
            req, usage = data["request"], data["usage"]
            messages = req["messages"]
            require(req["model"] == model and len(messages) == 2 and
                    messages[0]["role"] == "system" and messages[1] == {"role": "user", "content": prompt},
                    "Wrong model, role or carried-over messages")
            require(req["tools"] == data["tools"] == [] and usage["toolDelta"] == usage["cacheRead"] == 0,
                    "Unexpected tools or external cache reads")
            text = messages[0]["content"]
            require(text == system, "Unexpected Pi system message")
            require(0 < usage["systemStandalone"] <= usage["input"], "Invalid token count")
            calls.append((row["arm"], usage))
            prompt = None
        require(prompt is None, "Missing completion")
    if not calls:
        return {"systemDigest": None, "systemTokens": None, "all": totals([]), "v6": totals([])}
    sizes = Counter(u["systemStandalone"] for _, u in calls)
    require(len(sizes) == 1, "Inconsistent system token count")
    return {
        "systemDigest": system_digest(system),
        "systemTokens": next(iter(sizes)),
        "all": totals(calls),
        "v6": totals([(arm, usage) for arm, usage in calls if arm == "teohe6"]),
    }


def totals(calls):
    inputs = [usage["input"] for _, usage in calls]
    return dict(calls=len(inputs), input=sum(inputs), medianInput=median(inputs) if inputs else None,
                systemStandalone=sum(u["systemStandalone"] for _, u in calls))


def tokenize(head, rows):
    """Optional local cross-check using the original engine's tokenizer only."""
    from transformers import AutoTokenizer
    engine = head["engine"]
    folder = DATA.parent / ".local" / "models" / engine["tokenizerRevision"]
    tokenizer = AutoTokenizer.from_pretrained(
        folder, local_files_only=True, trust_remote_code=False,
        use_fast=engine.get("tokenizerMode") != "slow")
    base = None
    for row in rows:
        for event in row["events"]:
            if event["kind"] != "completion" or "usage" not in event["data"]:
                continue
            usage = event["data"]["usage"]
            messages = event["data"]["request"]["messages"]
            system = messages[0]["content"]
            base = system.split("\n\n<model>", 1)[0]
            rendered = tokenizer.apply_chat_template(messages, tokenize=False,
                                                      add_generation_prompt=True, enable_thinking=False)
            require(usage["rendered"] == rendered, "Chat template drift")
            for text, field in [(system, "systemStandalone"), (rendered, "input")]:
                require(len(tokenizer.encode(text, add_special_tokens=False)) == usage[field],
                        f"Tokenizer drift in {field}")
    require(bool(base), "No instruction")
    return len(tokenizer.encode(base, add_special_tokens=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tokenize", choices=("lfm3", "nanbeige"))
    args = parser.parse_args()
    catalog = json.loads((DATA / "v6/index.json").read_text(encoding="utf8"))
    for key, digest in catalog["logs"].items():
        if args.tokenize and key != args.tokenize:
            continue
        raw = (DATA / "v6" / (key + ".jsonl")).read_text(encoding="utf8")
        require(system_digest(raw) == digest, "Wrong archive checksum")
        header, *rows = map(json.loads, raw.splitlines())
        stats = audit_messages(rows, header["engine"]["model"])
        if args.tokenize:
            stats["instructionOnly"] = tokenize(header, rows)
        print(key, json.dumps(stats))


if __name__ == "__main__":
    main()
