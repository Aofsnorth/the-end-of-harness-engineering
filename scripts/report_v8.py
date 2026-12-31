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

NAMES = {"direct": "Langsung", "pi": "Pi", "retry4": "Retry", "teohe6": "V6",
         "v7Hybrid": "V7 Hybrid", "teohe8": "V8", "deepseek": "DeepSeek Harness",
         "minimax": "MiniMax Code", "omp": "OMP", "claude": "Claude Code", "opencode": "OpenCode"}

HEADER = """---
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


def number(x, factor=1):
    return "NA" if x is None else f"{x / factor:.3f}".replace(".", ",")


def token_chart(groups):
    """A linear scale per model. Keep costs for unsuccessful attempts in the numerator."""
    peak = max((row["tokensPerPass"] or 0 for row in groups), default=0)
    if not peak:
        return ""
    height = 42 * len(groups) + 10
    lines = ["```{=html}", "<figure>",
             f'<svg viewBox="0 0 700 {height}" role="img" style="width:100%;max-width:840px" '
             'aria-label="Token per solusi dan jumlah soal lulus per strategi. Angka lengkap pada tabel di bawah.">',
             '<g fill="currentColor" font-family="system-ui,sans-serif" font-size="15">']
    for index, group in enumerate(groups):
        cost, name = group["tokensPerPass"], NAMES[group["arm"]]
        width = (cost or 0) / peak * 366
        label = f"{name} · {group['passed']}/{group['n']}"
        color = "#06745b" if group["arm"] == "teohe8" else "#48688c"
        lines.extend([f'<g transform="translate(0 {index * 42 + 4})">',
                      f'<text x="0" y="22">{label}</text>',
                      '<rect x="158" y="5" width="366" height="22" fill="#e5eaef" rx="3"/>',
                      f'<rect x="158" y="5" width="{width:.2f}" height="22" fill="{color}" rx="3"/>',
                      f'<text x="545" y="22">{number(cost)}</text></g>'])
    lines.extend(["</g></svg>", "<figcaption>Token per solusi pada semua tugas. "
                  "Batang lebih pendek berarti lebih sedikit token. Skala berlaku untuk satu model. "
                  "Periksa juga jumlah soal yang lulus di sebelah nama strategi.</figcaption>",
                  "</figure>", "```"])
    return "\n".join(lines)


def table(groups):
    lines = ["| Strategi | Lulus | Lokal | Panggilan | Petunjuk | Token total | Token/lulus | Detik/lulus |",
             "|---|---:|---:|---:|---:|---:|---:|---:|"]
    for g in groups:
        lines.append(f"| {NAMES[g['arm']]} | {g['passed']}/{g['n']} | {g['localPass']} | {g['calls']} | "
                     f"{g['hints']} | {g['tokens']} | {number(g['tokensPerPass'])} | {number(g['msPerPass'], 1000)} |")
    return "\n".join(lines)


def breakdown(receipts, groups):
    """Describe only the common tasks. Cached tokens are already counted as input."""
    lines = ["| Strategi | Panggilan | Rerata panjang sistem | Token masuk | Dari cache | Token keluar |",
             "|---|---:|---:|---:|---:|---:|"]
    for group in groups:
        rows = [r for r in receipts if r["arm"] == group["arm"]]
        inputs = sum(r["input"] for r in rows)
        outputs = sum(r["output"] for r in rows)
        require(len(rows) == group["calls"] and inputs + outputs == group["tokens"], "Unmatched usage")
        cached = sum(r["cached"] for r in rows) if all(r["cached"] is not None for r in rows) else "NA"
        mean = number(sum(r["chars"] for r in rows), len(rows)) if rows else "NA"
        lines.append(f"| {NAMES[group['arm']]} | {len(rows)} | {mean} | {inputs} | {cached} | {outputs} |")
    return "\n".join(lines)


def provenance(r):
    """Allow only plain metadata in executable Quarto input."""
    git = r["git"]
    require(re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.\d{3}Z",
                         r["started"]), "Invalid timestamp")
    for version in [r["pi"], *r["versions"].values()]:
        require(re.fullmatch(r"[a-zA-Z0-9 .()+-]{1,80}", version), "Invalid CLI version")
    if git["head"] is None and git["dirty"] is None:
        return "tanpa metadata Git"
    require(re.fullmatch(r"(?:[0-9a-f]{40}|[0-9a-f]{64})", git["head"]) and
            type(git["dirty"]) is bool, "Invalid checkout")
    state = "ada perubahan lokal" if git["dirty"] else "bersih"
    return f"pada revisi `{git['head']}` ({state})"


def evidence(r):
    lines = [f"## `{r['model']}`", "",
             f"Eksekusi `{r['id']}` dimulai {r['started']} {provenance(r)}.",
             "", f"Protokol `{r['protocol']}`. Batas studi {r['plan']['maxCallsPerModel']} "
             f"panggilan dan {r['plan']['maxTokensPerModel']} token.",
             "", f"Jumlah slot {r['slots']}, permintaan terkirim {r['calls']}, respons terukur {r['replies']}. "
             f"Total token teramati {r['observedTokens']}, termasuk token cache "
             f"{r['cachedTokens'] if r['cachedTokens'] is not None else 'NA'}. "
             f"Persiapan lokal {r['setup']} ms.", "",
             "ID respons dan frekuensi " + (", ".join(f"`{k}` ({n})" for k, n in r["reportedModels"].items()) or "NA") + ".",
             ""]
    if r["errors"] or not r["calls"]:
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
        lines.extend(["### Semua tugas", "", token_chart(r["core"]), "", table(r["core"]), "",
                      "### Tugas bersama semua CLI", "",
                      "Tugas yang sama untuk semua strategi meliputi " + ", ".join(f"`{s}`" for s in shared) + ".",
                      "", table(r["matched"]), "", "### Penggunaan pada tugas bersama", "",
                      "Panjang pesan sistem diukur dalam unit UTF-16 di klien per panggilan. "
                      "Token masuk mencakup seluruh permintaan seperti yang dilaporkan runtime atau gateway. "
                      "Tidak diketahui apakah layanan meneruskan semua instruksi tanpa perubahan.",
                      "", breakdown(common, r["matched"]), "", "### Hasil per tugas", ""])
        items = {(item["task"], item["arm"]): item for item in r["taskResults"]}
        lines.append("| Tugas | " + " | ".join(NAMES[a] for a in arms) + " |")
        lines.append("|---|" + "---|" * len(arms))
        for task in sorted({task for task, _ in items}):
            cells = []
            for arm in arms:
                outcome = items[task, arm]
                cells.append("lokal" if outcome["pass"] and not outcome["calls"] else
                             "lulus" if outcome["pass"] else "gagal")
            lines.append(f"| `{task}` | " + " | ".join(cells) + " |")
        lines.extend(["", "### Perbandingan berpasangan terhadap V8", "",
                      "Menang dan kalah dilihat dari sisi V8. Uji McNemar eksak dua sisi menggunakan "
                      "pasangan berbeda. Semua seri menghasilkan NA. Perbandingan ini eksploratif.", "",
                      "| Pembanding | Menang | Seri | Kalah | Nilai p |", "|---|---:|---:|---:|---:|"])
        for arm, row in r["pairs"].items():
            lines.append(f"| {NAMES[arm]} | {row['wins']} | {row['ties']} | {row['losses']} | {number(row['exact'])} |")
    versions = ", ".join(f"{NAMES[k]} {v}" for k, v in r["versions"].items())
    lines.extend(["", f"Pi {r['pi']}, {versions}.", "", f"SHA-256 log `{r['checksum']}`."])
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("runs", nargs="+")
    runs = [audit(run, with_receipts=True) for run in parser.parse_args().runs]
    require(len({r["model"] for r in runs}) == len(runs), "Supply one run per model")
    markdown = "\n\n".join([HEADER, *(evidence(r) for r in runs),
                            f"Audit independen menggunakan Python {platform.python_version()}."])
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
