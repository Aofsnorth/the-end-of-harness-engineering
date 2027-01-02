"""Build a stand-alone Quarto report only from rechecked pilot logs."""
import argparse
from collections import Counter
from hashlib import sha256
from pathlib import Path
import platform
import re

from audit_v8 import audit
from audit_transfer import require
from replica_report import render_quarto
from replica_setup import ROOT, local_path
from report_lang import add_argument, DEFAULT_LANG

NAMES_EN = {"direct": "Direct", "pi": "Pi", "retry4": "Retry", "teohe6": "V6",
            "v7Hybrid": "V7 Hybrid", "teohe8": "V8", "deepseek": "DeepSeek Harness",
            "minimax": "MiniMax Code", "omp": "OMP", "claude": "Claude Code", "opencode": "OpenCode"}
NAMES_ID = {"direct": "Langsung", "pi": "Pi", "retry4": "Retry", "teohe6": "V6",
            "v7Hybrid": "V7 Hybrid", "teohe8": "V8", "deepseek": "DeepSeek Harness",
            "minimax": "MiniMax Code", "omp": "OMP", "claude": "Claude Code", "opencode": "OpenCode"}
NAMES = NAMES_EN


def names(lang=DEFAULT_LANG):
    return NAMES_EN if lang == "en" else NAMES_ID


HEADER_EN = """---
title: "TEOHE V8 · Cost per solution"
subtitle: "Exploratory study on repairing one JavaScript expression"
lang: en
format:
  html:
    theme: cosmo
    toc: true
    toc-title: Contents
    embed-resources: true
    page-layout: full
---

## How to read

Compare strategies **within one model and one task group**. The local column counts solutions completed without calling a model. Time covers CLI launch when used, model calls, failed attempts, local checks and verification. Base calibration is charged once to each of V6, V7 Hybrid and V8 in every scenario. The shared task panel is part of the same study. Do not add the two panels together.

Tokens are the reported input and output totals, including cached tokens in input. Division uses all group cost and the number of solutions that pass the final assessment. NA means the metric cannot be interpreted. Electricity, money, installation and model loading are not measured.

**Limits of interpretation.** This is one repetition on familiar tasks. V7 Hybrid uses 16 initial checks without adaptive policy selection. V8 uses 32 and changes the instructions and inference path at the same time. Direct calls use the same short instruction. The results do not separate the contribution of each component. All CLIs are in limited text mode without native tools. CLI names do not indicate the vendor's model.
"""

HEADER_ID = """---
title: "TEOHE V8 · Biaya per solusi"
subtitle: "Studi eksploratif pada perbaikan satu ekspresi JavaScript"
lang: id
format:
  html:
    theme: cosmo
    toc: true
    toc-title: Bagian
    embed-resources: true
    page-layout: full
---

## Cara membaca

Bandingkan strategi **dalam satu model dan satu kelompok tugas**. Kolom lokal menghitung solusi yang selesai tanpa memanggil model. Waktu mencakup peluncuran CLI jika digunakan, panggilan model, percobaan gagal, pemeriksaan lokal dan verifikasi. Kalibrasi dasar dibebankan sekali pada masing-masing V6, V7 Hybrid dan V8 dalam setiap skenario. Panel tugas bersama adalah bagian dari studi yang sama. Jangan menjumlahkan kedua panel.

Token adalah jumlah masukan dan keluaran yang dilaporkan, termasuk token cache dalam masukan. Pembagian menggunakan seluruh biaya kelompok dan jumlah solusi yang lolos penilaian akhir. NA berarti metrik tidak bisa ditafsirkan. Biaya listrik, uang, instalasi dan pemuatan model tidak diukur.

**Batas interpretasi.** Ini satu pengulangan pada soal yang sudah dikenal. V7 Hybrid memakai 16 pemeriksaan awal tanpa memilih kebijakan secara adaptif. V8 memakai 32 dan mengubah instruksi serta jalur inferensi secara bersamaan. Panggilan langsung memakai instruksi ringkas yang sama. Hasil tidak memisahkan kontribusi setiap komponen. Semua CLI berada dalam mode teks terbatas, tanpa alat native. Nama CLI tidak menunjukkan model milik vendornya.
"""


def header(lang=DEFAULT_LANG):
    return HEADER_EN if lang == "en" else HEADER_ID


def number(x, factor=1, lang=DEFAULT_LANG):
    if x is None:
        return "NA"
    text = f"{x / factor:.3f}"
    return text if lang == "en" else text.replace(".", ",")


def token_chart(groups, lang=DEFAULT_LANG):
    """A linear scale per model. Keep costs for unsuccessful attempts in the numerator."""
    peak = max((row["tokensPerPass"] or 0 for row in groups), default=0)
    if not peak:
        return ""
    height = 42 * len(groups) + 10
    labels = names(lang)
    aria = ("Tokens per solution and number of passing tasks per strategy. Full numbers are in the table below."
            if lang == "en" else
            "Token per solusi dan jumlah soal lulus per strategi. Angka lengkap pada tabel di bawah.")
    caption = ("Tokens per solution across all tasks. A shorter bar means fewer tokens. The scale applies to "
               "one model. Also check the number of passing tasks beside the strategy name."
               if lang == "en" else
               "Token per solusi pada semua tugas. Batang lebih pendek berarti lebih sedikit token. Skala "
               "berlaku untuk satu model. Periksa juga jumlah soal yang lulus di sebelah nama strategi.")
    lines = ["```{=html}", "<figure>",
             f'<svg viewBox="0 0 700 {height}" role="img" style="width:100%;max-width:840px" '
             f'aria-label="{aria}">',
             '<g fill="currentColor" font-family="system-ui,sans-serif" font-size="15">']
    for index, group in enumerate(groups):
        cost, name = group["tokensPerPass"], labels[group["arm"]]
        width = (cost or 0) / peak * 366
        label = f"{name} · {group['passed']}/{group['n']}"
        color = "#06745b" if group["arm"] == "teohe8" else "#48688c"
        lines.extend([f'<g transform="translate(0 {index * 42 + 4})">',
                      f'<text x="0" y="22">{label}</text>',
                      '<rect x="158" y="5" width="366" height="22" fill="#e5eaef" rx="3"/>',
                      f'<rect x="158" y="5" width="{width:.2f}" height="22" fill="{color}" rx="3"/>',
                      f'<text x="545" y="22">{number(cost, lang=lang)}</text></g>'])
    lines.extend(["</g></svg>", f"<figcaption>{caption}</figcaption>",
                  "</figure>", "```"])
    return "\n".join(lines)


def table(groups, lang=DEFAULT_LANG):
    labels = names(lang)
    head = ("| Strategy | Passed | Local | Calls | Hints | Total tokens | Tokens/pass | Seconds/pass |"
            if lang == "en" else
            "| Strategi | Lulus | Lokal | Panggilan | Petunjuk | Token total | Token/lulus | Detik/lulus |")
    lines = [head, "|---|---:|---:|---:|---:|---:|---:|---:|"]
    for g in groups:
        lines.append(f"| {labels[g['arm']]} | {g['passed']}/{g['n']} | {g['localPass']} | {g['calls']} | "
                     f"{g['hints']} | {g['tokens']} | {number(g['tokensPerPass'], lang=lang)} | "
                     f"{number(g['msPerPass'], 1000, lang=lang)} |")
    return "\n".join(lines)


def breakdown(receipts, groups, lang=DEFAULT_LANG):
    """Describe only the common tasks. Cached tokens are already counted as input."""
    labels = names(lang)
    head = ("| Strategy | Calls | Mean system length | Input tokens | From cache | Output tokens |"
            if lang == "en" else
            "| Strategi | Panggilan | Rerata panjang sistem | Token masuk | Dari cache | Token keluar |")
    lines = [head, "|---|---:|---:|---:|---:|---:|"]
    for group in groups:
        rows = [r for r in receipts if r["arm"] == group["arm"]]
        inputs = sum(r["input"] for r in rows)
        outputs = sum(r["output"] for r in rows)
        require(len(rows) == group["calls"] and inputs + outputs == group["tokens"], "Unmatched usage")
        cached = sum(r["cached"] for r in rows) if all(r["cached"] is not None for r in rows) else "NA"
        mean = number(sum(r["chars"] for r in rows), len(rows), lang=lang) if rows else "NA"
        lines.append(f"| {labels[group['arm']]} | {len(rows)} | {mean} | {inputs} | {cached} | {outputs} |")
    return "\n".join(lines)


def provenance(r, lang=DEFAULT_LANG):
    """Allow only plain metadata in executable Quarto input."""
    git = r["git"]
    require(re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.\d{3}Z",
                         r["started"]), "Invalid timestamp")
    for version in [r["pi"], *r["versions"].values()]:
        require(re.fullmatch(r"[a-zA-Z0-9 .()+-]{1,80}", version), "Invalid CLI version")
    if git["head"] is None and git["dirty"] is None:
        return "without Git metadata" if lang == "en" else "tanpa metadata Git"
    require(re.fullmatch(r"(?:[0-9a-f]{40}|[0-9a-f]{64})", git["head"]) and
            type(git["dirty"]) is bool, "Invalid checkout")
    if lang == "en":
        state = "has local changes" if git["dirty"] else "clean"
        return f"at revision `{git['head']}` ({state})"
    state = "ada perubahan lokal" if git["dirty"] else "bersih"
    return f"pada revisi `{git['head']}` ({state})"


def evidence(r, lang=DEFAULT_LANG):
    labels = names(lang)
    if lang == "en":
        lines = [f"## `{r['model']}`", "",
                 f"Run `{r['id']}` started {r['started']} {provenance(r, lang)}.",
                 "", f"Protocol `{r['protocol']}`. Study limits {r['plan']['maxCallsPerModel']} "
                 f"calls and {r['plan']['maxTokensPerModel']} tokens.",
                 "", f"Slots {r['slots']}, requests sent {r['calls']}, measured responses {r['replies']}. "
                 f"Observed tokens {r['observedTokens']}, including cached tokens "
                 f"{r['cachedTokens'] if r['cachedTokens'] is not None else 'NA'}. "
                 f"Local setup {r['setup']} ms.", "",
                 "Response IDs and frequencies " + (", ".join(f"`{k}` ({n})" for k, n in r["reportedModels"].items()) or "NA") + ".",
                 ""]
    else:
        lines = [f"## `{r['model']}`", "",
                 f"Eksekusi `{r['id']}` dimulai {r['started']} {provenance(r, lang)}.",
                 "", f"Protokol `{r['protocol']}`. Batas studi {r['plan']['maxCallsPerModel']} "
                 f"panggilan dan {r['plan']['maxTokensPerModel']} token.",
                 "", f"Jumlah slot {r['slots']}, permintaan terkirim {r['calls']}, respons terukur {r['replies']}. "
                 f"Total token teramati {r['observedTokens']}, termasuk token cache "
                 f"{r['cachedTokens'] if r['cachedTokens'] is not None else 'NA'}. "
                 f"Persiapan lokal {r['setup']} ms.", "",
                 "ID respons dan frekuensi " + (", ".join(f"`{k}` ({n})" for k, n in r["reportedModels"].items()) or "NA") + ".",
                 ""]
    if r["errors"] or not r["calls"]:
        if lang == "en":
            lines.extend(["### Problematic measurements", "",
                          "No ranking for this study. Errors or limits that stop requests "
                          "are not counted as wrong model answers.", "",
                          "| Status | Slots |", "|---|---:|"])
            counts = Counter(item["error"] or "completed" for item in r["taskResults"])
            lines.extend(f"| `{label}` | {n} |" for label, n in counts.items())
            lines.extend(["", "`context-limit` marks responses outside the output or context allowance. "
                          "`study-limit` marks requests blocked before sending. "
                          "The `auto` label does not confirm a specific model or revision."])
        else:
            lines.extend(["### Pengukuran bermasalah", "",
                          "Tidak ada peringkat untuk studi ini. Kesalahan atau batas yang menghentikan permintaan "
                          "tidak dihitung sebagai jawaban salah model.", "",
                          "| Status | Jumlah slot |", "|---|---:|"])
            counts = Counter(item["error"] or "selesai" for item in r["taskResults"])
            lines.extend(f"| `{label}` | {n} |" for label, n in counts.items())
            lines.extend(["", "`context-limit` menandai respons di luar jatah keluaran atau konteks. "
                          "`study-limit` menandai permintaan yang diblokir sebelum dikirim. "
                          "Label `auto` tidak memastikan model atau revisi tertentu."])
    else:
        arms = [g["arm"] for g in r["core"]]
        shared = sorted({item["task"] for item in r["taskResults"] if item["arm"] not in arms})
        common = [row for row in r["receipts"] if row["task"] in shared]
        if lang == "en":
            lines.extend(["### All tasks", "", token_chart(r["core"], lang), "", table(r["core"], lang), "",
                          "### Tasks shared by all CLIs", "",
                          "The same tasks across all strategies include " + ", ".join(f"`{s}`" for s in shared) + ".",
                          "", table(r["matched"], lang), "", "### Usage on shared tasks", "",
                          "System message length is measured in UTF-16 units in the client per call. "
                          "Input tokens cover all requests as reported by the runtime or gateway. "
                          "It is unknown whether the service forwards all instructions unchanged.",
                          "", breakdown(common, r["matched"], lang), "", "### Per-task results", ""])
        else:
            lines.extend(["### Semua tugas", "", token_chart(r["core"], lang), "", table(r["core"], lang), "",
                          "### Tugas bersama semua CLI", "",
                          "Tugas yang sama untuk semua strategi meliputi " + ", ".join(f"`{s}`" for s in shared) + ".",
                          "", table(r["matched"], lang), "", "### Penggunaan pada tugas bersama", "",
                          "Panjang pesan sistem diukur dalam unit UTF-16 di klien per panggilan. "
                          "Token masuk mencakup seluruh permintaan seperti yang dilaporkan runtime atau gateway. "
                          "Tidak diketahui apakah layanan meneruskan semua instruksi tanpa perubahan.",
                          "", breakdown(common, r["matched"], lang), "", "### Hasil per tugas", ""])
        items = {(item["task"], item["arm"]): item for item in r["taskResults"]}
        task_head = "Task" if lang == "en" else "Tugas"
        lines.append(f"| {task_head} | " + " | ".join(labels[a] for a in arms) + " |")
        lines.append("|---|" + "---|" * len(arms))
        local, passed, failed = ("local", "pass", "fail") if lang == "en" else ("lokal", "lulus", "gagal")
        for task in sorted({task for task, _ in items}):
            cells = []
            for arm in arms:
                outcome = items[task, arm]
                cells.append(local if outcome["pass"] and not outcome["calls"] else
                             passed if outcome["pass"] else failed)
            lines.append(f"| `{task}` | " + " | ".join(cells) + " |")
        if lang == "en":
            lines.extend(["", "### Paired comparison against V8", "",
                          "Wins and losses are from the V8 perspective. The two-sided exact McNemar test uses "
                          "discordant pairs. All ties yield NA. This comparison is exploratory.", "",
                          "| Comparator | Wins | Ties | Losses | p value |", "|---|---:|---:|---:|---:|"])
        else:
            lines.extend(["", "### Perbandingan berpasangan terhadap V8", "",
                          "Menang dan kalah dilihat dari sisi V8. Uji McNemar eksak dua sisi menggunakan "
                          "pasangan berbeda. Semua seri menghasilkan NA. Perbandingan ini eksploratif.", "",
                          "| Pembanding | Menang | Seri | Kalah | Nilai p |", "|---|---:|---:|---:|---:|"])
        for arm, row in r["pairs"].items():
            lines.append(f"| {labels[arm]} | {row['wins']} | {row['ties']} | {row['losses']} | "
                         f"{number(row['exact'], lang=lang)} |")
    versions = ", ".join(f"{labels[k]} {v}" for k, v in r["versions"].items())
    lines.extend(["", f"Pi {r['pi']}, {versions}.", "", f"SHA-256 log `{r['checksum']}`."])
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("runs", nargs="+")
    add_argument(parser)
    args = parser.parse_args()
    runs = [audit(run, with_receipts=True) for run in args.runs]
    require(len({r["model"] for r in runs}) == len(runs), "Supply one run per model")
    footer = (f"Independent audit uses Python {platform.python_version()}."
              if args.lang == "en" else
              f"Audit independen menggunakan Python {platform.python_version()}.")
    markdown = "\n\n".join([header(args.lang), *(evidence(r, args.lang) for r in runs), footer])
    name = "v8-" + sha256(markdown.encode("utf8")).hexdigest()[:12]
    folder = local_path(ROOT, Path("reports", name))
    folder.mkdir(parents=True, exist_ok=True)
    source = local_path(ROOT, Path("reports", name, "hasil.qmd"))
    if source.exists():
        require(source.read_text(encoding="utf8") == markdown, "Report source mismatch")
    else:
        with source.open("x", encoding="utf8") as stream:
            stream.write(markdown)
    html = render_quarto(source)
    text = html.read_text(encoding="utf8")
    require("<table" in text and all(r["checksum"] in text for r in runs), "Incomplete report")
    print("Verified", html.relative_to(ROOT))


if __name__ == "__main__":
    main()
