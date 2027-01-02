# Reproduksi dan inferensi lokal

[English](LIVE.md) · Bahasa Indonesia

Dari akar clone bersih, gunakan Git dan Pixi 0.87.0. Jalankan `pixi install --locked` lalu pilih perintah sesuai tujuan. Instalasi awal membutuhkan jaringan. Siapkan satu salinan kerja per proses agar `npm ci` tidak mengganti dependensi proses lain.

| Perintah | Pekerjaan | Bukti yang diperiksa |
| --- | --- | --- |
| `pixi run reproduce` | Analisis arsip dan kedua eksperimen Qwen di CPU | Laporan arsip, CPU V6 dan CPU V7 |
| `pixi run v7-smoke` | Jalankan [pilot V7](V7.id.md) di CPU termasuk validasi dan audit | `reports/v7.html` dan `logs/v7-…-report/summary.json` |
| `pixi run v7-live --config data/v7/pilot.json` | Pilot V7 di LFM3 lalu Nanbeige | Satu `logs/v7-…-report/v7.html` per model |
| `pixi run reproduce-offline` | Pulihkan [arsip](adr/archived-inputs.id.md), putar ulang evaluasi dan hitung ulang angka tanpa inferensi | `reports/capstone.html` dan `data/derived/summary.json` |
| `pixi run reproduce-cpu` | Jalankan Qwen2.5-Coder-0.5B-Instruct secara lokal pada dua soal V6 | `logs/cpu-…-report/cpu.html`, `summary.json` dalam folder yang sama dan log JSONL sesuai ID |
| `pixi run reproduce-full` | Analisis arsip dan ulangi pengukuran V6 pada LFM3-1.7B serta Nanbeige4.3-3B | `logs/<id>-report/replication.html`, `comparison.json` dan dua log GPU |

**Demo CPU.** Baca [profil, lisensi, dan kebutuhan CPU](../live/cpu/README.id.md). Pixi memasang uv, lalu peluncur memakai `live/cpu/uv.lock` untuk lingkungan terpisah. Bobot sekitar 988 MB diambil sekali dan diverifikasi setiap pemakaian. [Jadwal](../data/cpu-study.json) mencakup `js-center` dan `py-search` masing-masing dengan tujuh strategi. Program menilai jawaban, memutar ulang log dan memeriksa jumlah panggilan, waktu serta token. Untuk memeriksa lagi tanpa inferensi, ganti `ID-CPU` dengan ID lengkap yang dicetak, termasuk awalan `cpu-`, dalam `pixi run --locked node scripts/cpu-study.mts ID-CPU audit`. Hasil CPU menguji jalur inferensi. Penelitian utama memakai dua model GPU dan delapan soal, termasuk kedua soal demo.

**Replikasi GPU.** Gunakan Windows x64 dengan driver NVIDIA yang mendukung CUDA 12.8 dan `nvidia-smi`. Pengukuran awal memakai Windows 11 Pro 10.0.28000 dan RTX 4060 Laptop 8 GiB. Sediakan ruang untuk dua lingkungan CUDA, cache paket dan bobot sekitar 3,46 GB serta 8,34 GB. Baca [lisensi LFM](https://huggingface.co/LiquidAI/LFM3-1.7B/blob/f72dfe953f534820b0cbbbff63b003fd2d43ced5/LICENSE) dan [ketentuan pemuatan Nanbeige](adr/nanbeige.md) terlebih dahulu. Dua modul Python Nanbeige yang hash-nya dikunci berjalan dengan hak proses pengguna.

```powershell
pixi run --locked reproduce-full --check-only
pixi run --locked reproduce-full --run-id ulang-v6-01
```

Pemeriksaan pertama mendata prasyarat setelah analisis arsip. Status berkas tersedia belum membuktikan bobot bisa dimuat. Perintah kedua memeriksa Pi, SoL-Pi, pustaka dan checkpoint, lalu menjalankan 56 percobaan per model secara berurutan. Tanpa `--run-id`, program membuat ID dari waktu UTC. Gunakan ID baru setiap kali. Opsi `--skip-install` mengharuskan lingkungan inferensi sudah tersedia. Opsi `--skip-fetch` mewajibkan checkpoint sudah tersedia dan tetap memeriksa hash.

Pertahankan kedua log `logs/ulang-v6-01-{lfm3,nanbeige}.jsonl` beserta masing-masing `.sha256`. Jalankan `pixi run --locked reproduce-full --audit-run ulang-v6-01` untuk mengaudit ulang pasangan itu tanpa GPU ke `logs/ulang-v6-01-checked-report/`. Program menolak penimpaan. Periksa kecocokan identitas dan pasangan kelulusan serta galat. Kode keluar 0 dapat menyertai selisih skor. Kode 2 pada perbandingan menunjukkan galat eksekusi dan 3 menunjukkan identitas berbeda. Jika replay berhenti atau checksum gagal, simpan bukti dan telusuri penyebabnya sebelum mengutip hasil.

**Audit prompt tanpa inferensi.** `pixi run --locked prompt-audit` memeriksa model, urutan pesan, alat dan pembacaan cache yang tercatat. Untuk menghitung token kembali dengan tokenizer asli sesudah menyiapkan lingkungan GPU, jalankan dua perintah berikut.

```powershell
.local/infer/Scripts/python.exe scripts/audit_prompts.py --tokenize lfm3
.local/nan-infer/Scripts/python.exe scripts/audit_prompts.py --tokenize nanbeige
```

Nilai `instructionOnly` mengukur instruksi awal. `systemTokens` mencakup metadata tambahan Pi, dihitung terpisah dari percakapan. `input` sudah mencakup seluruh prompt setelah template. Jangan menjumlahkan ketiganya.

Bagian 1 sampai 10 menjelaskan langkah manual di Windows untuk menelusuri atau mengulang studi tertentu. Lewati pemasangan manual apabila peluncur otomatis sudah menyiapkan lingkungan yang cocok.

## 1. Siapkan data dan perangkat lunak

Mulai dari akar proyek. Periksa [LFM Open License 1.0](https://huggingface.co/LiquidAI/LFM3-1.7B/blob/f72dfe953f534820b0cbbbff63b003fd2d43ced5/LICENSE) sebelum mengambil bobot.

```powershell
pixi install --locked
pixi run --locked reproduce-offline
pixi run --locked uv venv .local/infer --python 3.12.15
pixi run --locked uv pip install --python .local/infer/Scripts/python.exe -r live/requirements-win.txt --extra-index-url https://download.pytorch.org/whl/cu128 --index-strategy unsafe-best-match --only-binary :all:
.local/infer/Scripts/python.exe live/checkpoint.py
pixi run npm ci --prefix live/pi --ignore-scripts --no-fund --no-audit
git clone https://github.com/NVlabs/SoL-Pi.git .local/sol
git -C .local/sol checkout --detach 9f549646f846df9a8c51980eaf0a399c31bc58d2
```

Python inferensi dan Python analisis adalah dua lingkungan terpisah. File `requirements-win.txt` mengunci versi hasil instalasi lokal. Skrip `checkpoint.py` tidak mengambil modul Python dari kartu model. Ia memeriksa SHA-256 konfigurasi, template, lisensi, tokenizer dan bobot. Bila ada berkas yang sudah ada tetapi rusak, simpan salinannya di luar direktori revisi lalu panggil ulang pengunduh. Pembacaan model memverifikasi ulang seluruh berkas.

Gunakan checkout SoL-Pi tanpa `node_modules`. Pi memasok SDK saat ekstensi dimuat. Uji SDK alternatif berjalan di [direktori khusus](adr/sol-components.id.md). Untuk konfigurasi asli installer Pi, jalur standar masih dikenali. Perintah berikut memilih Pi lokal secara eksplisit tanpa mengubah Pi global.

## 2. Menjalankan model

Setelah instalasi, cara ringkas berikut memuat server sementara dengan port loopback otomatis, memeriksa XML lalu menutup server setelah satu studi. Jalankan perintah kedua setelah perintah pertama selesai, agar hanya ada satu model di GPU. Gunakan ID baru pada setiap pengulangan.

```powershell
.local/infer/Scripts/python.exe -u live/session.py paired-01 2 retryPlain,shadowPlain,templatePlain stock,sheets,cycle
.local/infer/Scripts/python.exe -u live/batch.py gpu-01
pixi run node cli.mts audit logs/paired-01.jsonl
pixi run node cli.mts batch logs/gpu-01.jsonl
```

Baca [kontrol revisi](adr/matched.id.md) dan [pengukuran batch statis](adr/batch.id.md). Keduanya menghasilkan data yang berbeda. Nama arsip referensi adalah `matched-lfm3` dan `batch-lfm3`.

### Server untuk beberapa studi

```powershell
.local/infer/Scripts/python.exe -u live/serve.py --port 31804
```

Tunggu JSON yang mencantumkan `model`, `revision`, dan `probe`. Proses dapat membuka port sebelum selesai membaca bobot. Server hanya melayani `127.0.0.1`, dengan `GET /v1/meta` dan `POST /v1/infer`. Proxy Node menerjemahkan format chat Pi. Model menghasilkan teks XML pada probe, tidak ada fungsi yang dieksekusi. Jangan mengekspos port ini ke jaringan. Hentikan server dengan Ctrl+C setelah selesai.

## 3. Terminal percobaan

```powershell
$env:TEOHE_PI_JS=(Resolve-Path live/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js).Path
$env:TEOHE_SOL_TS=(Resolve-Path .local/sol/src/sol-pi/index.ts).Path
pixi run node cli.mts doctor
pixi run smoke
pixi run integration
pixi run live demo-01 2 pi,sol,teohe,retry,edit stock 31804
pixi run node cli.mts audit logs/demo-01.jsonl
```

`smoke` dan `integration` memakai balasan buatan. `live` mengharuskan metadata mesin lokal yang diizinkan. Jangan gunakan nama hasil yang sama. Semuanya menulis ke `logs/` dan menolak overwrite. Waktu dan teks baru dapat berbeda. Jalur legacy `pilot` hanya menerima identitas fixture dan tidak diterima analisis studi.

Argumen setelah live adalah nama, jumlah pengulangan, daftar strategi, daftar tugas dan port. Berikut contoh percobaan terpisah.

```powershell
pixi run live matrix-01 3 pi,sol,teohe,retry stock,sheets,cycle
pixi run live controls-01 1 pi,sol,teohe,sylph,council stock
pixi run live plain-01 1 pi,retryPlain,teohePlain,editPlain stock,sheets
pixi run live delegation-01 1 sol,planning,independent,targeted,rule stock,sheets,cycle
pixi run live awareness-01 1 aware,hidden stock,sheets,cycle
pixi run live search-01 1 sol,metaHarness,pareto stock
pixi run node cli.mts quix live demo-port
```

Daftar strategi ada di `src/strategies.mts`. Akhiran Plain menghilangkan ekstensi pada eksperimen terpisah. Mode utama adalah interaksi teks dengan model tetap. Ejaan `sol` berarti satu fitur dari versi yang dikunci. Tidak ada profiling produksi, backend kedua atau layanan frontier. Lihat [pembelajaran](learning.id.md) untuk B3, B4, RL dan pemilihan tim.

## 4. Penelusuran

Setiap arsip mencatat identitas mesin, urutan, checksum kode, anggaran, prompt yang diterima, respons model, biaya dan keputusan. Hanya nama berkas relatif yang boleh masuk katalog. Setelah meninjau seluruh log, masukkan satu eksperimen utuh yang aman menggunakan perintah berikut pada salinan penelitian yang sesuai.

```powershell
pixi run node scripts/archive.mts demo-01 pilot "Demo stok" "Pengembangan terpisah dari hasil utama."
pixi run --locked reproduce-offline
```

Perintah tersebut menambahkan data ke katalog lokal. Jangan menjalankannya bila hanya ingin melihat skor demo. Tipe katalog mencakup `pilot`, `quix`, `learn`, `batch`, satu `confirmation` utama dan dua arsip `transfer` utama. Analisis tidak memperbarui arsip. Eksperimen baru yang gagal tidak boleh dibuang berdasarkan hasilnya. Jangan menyertakan log mentah di luar katalog, profil mesin pribadi, kredensial atau bobot ke Git.

## 5. Mengulang perbandingan TEOHE dengan Pi

Gunakan sumber lengkap dan ikuti instalasi bagian pertama untuk inferensi. Uji pengembangan memakai tiga soal lama. Uji konfirmasi memakai jadwal tetap dari `data/confirmation-plan.json`. Jalankan berurutan di direktori utama agar model tidak dimuat ganda.

```powershell
.local/infer/Scripts/python.exe -u live/session.py dev-v2-01 1 pi,retry4Plain,teohe2Plain stock,sheets,cycle
.local/infer/Scripts/python.exe -u live/session.py dev-v3-01 1 pi,retry4Plain,teohe3Plain stock,sheets,cycle
.local/infer/Scripts/python.exe -u live/session.py --confirm replikasi-01
pixi run node cli.mts confirm audit logs/replikasi-01.jsonl
```

Untuk memeriksa rekaman asli tanpa inferensi, gunakan `pixi run node cli.mts confirm audit data/raw/confirm-lfm3.jsonl`. Proses ini memeriksa urutan dan semua giliran, lalu mengulang penilaian privat. Kesamaan waktu hanya dapat diperiksa sebagai bagian dari rekaman.

Perintah `confirm freeze` dipakai satu kali saat menyusun protokol. Ia menolak menimpa rencana yang sudah ada. Replikasi memakai rencana tersebut secara langsung. Jika set ini digunakan untuk memperbaiki metode, siapkan keluarga lain untuk konfirmasi berikutnya. Simpan seluruh replikasi secara terpisah agar hasil utama tetap dapat diaudit.

## 6. Menjalankan TEOHE v4 dan Retry pada dua model

Untuk membaca skor tanpa GPU, gunakan dua perintah audit ini setelah `pixi run --locked reproduce-offline`.

```powershell
pixi run node cli.mts transfer audit data/raw/transfer-lfm3.jsonl
pixi run node cli.mts transfer audit data/raw/transfer-qwen-coder.jsonl
```

Reproduksi mencakup [pemeriksaan kedua](../scripts/audit_transfer.py) dengan Python. Ia membaca ulang 96 percobaan dari JSONL dan mencocokkan baris CSV, penggunaan token, jumlah pemeriksaan publik, selisih skor dan nilai p eksak dengan keluaran analisis TypeScript. Jalankan `pixi run python scripts/audit_transfer.py` untuk memeriksa tabel yang sudah ada tanpa menimpanya. Pemeriksaan tersebut tidak menghasilkan respons baru.

Untuk menghasilkan jawaban baru, ikuti instalasi bagian 1. Sediakan juga ruang untuk bobot [Qwen Coder](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct) dan periksa lisensinya. Checkout SoL diperlukan untuk identifikasi versi di manifes. Jalur transfer menjalankan Pi tanpa ekstensi. Gunakan ID baru dan tunggu sampai setiap proses selesai. Periksa status keluar setiap perintah. Kode 2 dari studi yang selesai dapat menandakan kegagalan layanan dalam data.

```powershell
.local/infer/Scripts/python.exe live/fetch_profile.py data/profiles/lfm3.json
.local/infer/Scripts/python.exe live/fetch_profile.py data/profiles/qwen-coder.json
.local/infer/Scripts/python.exe -u live/transfer.py lfm3 replikasi-lfm3-01
.local/infer/Scripts/python.exe -u live/transfer.py qwen-coder replikasi-qwen-01
pixi run node cli.mts transfer audit logs/replikasi-lfm3-01.jsonl
pixi run node cli.mts transfer audit logs/replikasi-qwen-01.jsonl
```

Berkas yang diunduh harus cocok dengan profil. Bila unduhan terputus, periksa dan pindahkan berkas `.partial` dari direktori revisi sebelum mengulang. Pengunduh menolak menimpa berkas sementara. Model dimuat dari `.local/models/<revision>/`. Jangan jalankan ulang `transfer freeze`. Jadwal 48 percobaan per model sudah tetap di [rencana](../data/transfer-plan.json).

Untuk model lain, gunakan kunci baru seperti `uji-01` dan buat `data/profiles/uji-01.json` mengikuti [kontrak adapter](adr/portable.id.md). Cantumkan identitas repositori yang dipercaya, revisi model dan tokenizer yang sama serta SHA-256 setiap berkas. Jalankan pengunduh dan `live/transfer.py` dengan kunci itu. Pengukuran tambahan berstatus eksploratif. Pertahankan kedua profil utama dan katalog referensi.

## 7. Menguji Nanbeige4.3-3B melawan Pi dan Retry

Untuk membaca hasil asli tanpa GPU, jalankan `pixi run --locked reproduce-offline` lalu gunakan perintah berikut sesuai keperluan.

```powershell
pixi run node cli.mts one-shot audit data/supplement/nanbeige-pi.jsonl
pixi run node cli.mts transfer audit data/supplement/nanbeige.jsonl
pixi run node cli.mts explain-transfer data/supplement/nanbeige.jsonl matrix
```

Untuk inferensi baru, siapkan Pixi, npm lokal untuk Pi dan checkout SoL seperti bagian 1. Langkah yang memasang lingkungan LFM3 dan mengunduh bobotnya dapat dilewati bila hanya menguji Nanbeige. Pelajari [keputusan pemuatan dan konsekuensi keamanan](adr/nanbeige.md) dan [model penerbit](https://huggingface.co/Nanbeige/Nanbeige4.3-3B). Sediakan ruang untuk lingkungan kedua, cache paket dan bobot berukuran 8,34 GB. Skrip berikut menggunakan Python 3.12.15 dalam lingkungan terpisah.

```powershell
pixi run --locked uv venv .local/nan-infer --python 3.12.15
pixi run --locked uv pip install --python .local/nan-infer/Scripts/python.exe -r live/requirements-nanbeige-win.txt --only-binary :all: --extra-index-url https://download.pytorch.org/whl/cu128 --index-strategy unsafe-best-match
pixi run --locked uv pip check --python .local/nan-infer/Scripts/python.exe
.local/nan-infer/Scripts/python.exe live/nanbeige_checkpoint.py --fetch
.local/nan-infer/Scripts/python.exe -u live/nanbeige.py replikasi-nan-01
pixi run node cli.mts one-shot audit logs/replikasi-nan-01-pi.jsonl
pixi run node cli.mts transfer audit logs/replikasi-nan-01.jsonl
pixi run node --input-type=module -e "import {supplementalStudy} from './src/supplement/compare.mts'; import {supplementReport} from './src/supplement/report.mts'; console.log(supplementReport(await supplementalStudy('logs/replikasi-nan-01')).text)"
```

Pemeriksaan awal menghitung hash berkas lokal sehingga GPU bisa tampak diam selama beberapa menit. Pengunduh hanya mengambil berkas pada revisi dan hash yang tercantum dalam profil. Jika unduhan terputus, periksa berkas `.partial` lalu pindahkan keluar dari direktori revisi sebelum mengulang. Dua modul Python resmi dipertahankan di direktori bobot lokal dan dijalankan dengan hak proses pengguna. Jangan mengganti isi profil dengan kode dari sumber yang tidak dipercaya.

Gunakan ID baru setiap kali mengulang. Perintah `live/nanbeige.py` meluncurkan server loopback lalu menjalankan kedua blok secara berurutan. Kode keluar 2 menandai galat percobaan yang tetap direkam. Periksa log jika proses gagal sebelum kedua checksum ditulis. Status OK pada konsol menandakan percobaan berlangsung tanpa galat infrastruktur. Kelulusan soal ditentukan dari `result.pass`. Replikasi tambahan tetap di `logs/`.

## 8. Membandingkan delapan konfigurasi CLI

**Replay arsip.** Dari salinan sumber setelah reproduksi, jalankan `pixi run node cli.mts harness audit data/supplement/cli-nanbeige.jsonl`. Program memeriksa ulang jadwal, versi, penguji dan semua keputusan lalu menghitung ulang perbandingan dari log. Tidak dibutuhkan instalasi CLI eksternal untuk replay.

**Inferensi baru.** Siapkan Nanbeige dan Pi sesuai bagian 7. Gunakan Windows x64. Selain Pi, pengukuran ini memakai Claude Code 2.1.358, OpenCode 2.7.0, MiniMax Code 0.8.5 dan DeepSeek Harness 0.4.0-rc.2. Pastikan dua executable pertama tersedia dengan versi yang cocok. Bila lokasinya berbeda, tentukan jalur absolut di variabel lingkungan `TEOHE_CLAUDE_EXE` dan `TEOHE_OPENCODE_EXE` untuk sesi PowerShell itu saja. SHA-256 yang tercatat saat pengujian adalah `3aa9da6362ba934b2fd096415918aab8281aa8c9d0fd03341477de9fbfaf5454` untuk claude.exe dan `c5b30f63511b44e04f3d1c4a5474ee03133e2549047032f932d9e7cb4f121522` untuk opencode.exe. Periksa berkas sebelum menjalankannya. Distribusi biner kedua CLI tidak termasuk paket tugas.

Pasang dua CLI lain ke folder privat dari lock yang disertakan. Pilih direktori proyek bersih yang belum memiliki instalasi DSH. Penginstal MiniMax memeriksa modul [better-sqlite3](https://github.com/WiseLibs/better-sqlite3/releases/tag/v12.11.1) sebelum menggunakannya.

```powershell
pixi run --locked python scripts/setup-minimax.py
pixi run --locked python scripts/setup-minimax.py --verify
$dsh = '.local/harness-deepseek'
New-Item -ItemType Directory -Path $dsh -ErrorAction Stop
Copy-Item -LiteralPath live/deepseek/package.json,live/deepseek/package-lock.json -Destination $dsh
pixi run --locked npm ci --prefix .local/harness-deepseek --ignore-scripts --include=optional --no-fund --no-audit
pixi run --locked node scripts/check-client.mts claude opencode minimax deepseek
```

Perintah terakhir hanya menguji protokol dengan respons buatan. Seluruh CLI diarahkan ke alamat loopback dan direktori sementara, tanpa kredensial layanan pengguna. Pengukuran menggunakan konfigurasi terisolasi. [Keputusan teknis dan batas](adr/harness.md) menjelaskan penanganan instruksi tambahan tiap CLI. Durasi saat mengunduh atau memuat model dikecualikan dari waktu percobaan.

Jalankan server di terminal pertama dari akar proyek. Nama sesi harus baru. Server membuat berkas port setelah verifikasi bobot, pemuatan dan uji awal.

```powershell
.local/nan-infer/Scripts/python.exe -u live/harness_server.py uji-server-01
```

Pada terminal kedua dari akar proyek, tunggu nomor port muncul di terminal pertama, kemudian jalankan perintah berikut. Ganti ID setiap replikasi. Jangan menimpa rencana eksperimen.

```powershell
$portNumber = Get-Content -LiteralPath .local/uji-server-01/port -ErrorAction Stop
try {
    pixi run --locked node cli.mts harness live replikasi-cli-01 $portNumber
    pixi run --locked node cli.mts harness audit logs/replikasi-cli-01.jsonl
} finally {
    New-Item -ItemType File -Path .local/uji-server-01/stop
}
```

Uji langsung memerlukan executable dan paket sesuai versi di rencana. Seluruh 96 percobaan diacak bersama. Apabila CLI meminta kelanjutan setelah batas token, permintaan kedua ditolak. Jika CLI gagal mengembalikan teks, respons pertama yang sudah terukur disimpan dalam `unreturned` untuk perhitungan biaya. Ulangi analisis arsip dengan `pixi run python scripts/audit_harness.py`. Perintah itu mencocokkan CSV dan JSON asli dengan log, terpisah dari log replikasi.

## 9. Perbaikan lokal sebelum inferensi pada 12 soal baru

**Analisis tanpa GPU.** Setelah `pixi install --locked` dan `pixi run --locked reproduce-offline`, gunakan salah satu perintah berikut. Keluaran audit memuat semua pasangan hasil, termasuk soal yang lulus tes publik tetapi gagal pada penilaian akhir. Perintah penjelasan memeriksa checksum dan memutar ulang seluruh log sebelum menampilkan satu soal.

```powershell
pixi run --locked node cli.mts fresh audit data/fresh/lfm3.jsonl
pixi run --locked node cli.mts fresh audit data/fresh/nanbeige.jsonl
pixi run --locked node cli.mts explain-fresh data/fresh/nanbeige.jsonl seat
pixi run --locked python scripts/audit_fresh.py
```

Nama soal lain tersedia di [rencana](../data/fresh-plan.json). Gunakan satu nama yang sama untuk membandingkan jalur pengambilan keputusan dua model. Hasil angka demo memakai rekaman asli. Tes dengan respons buatan hanya menguji kontrak perangkat lunak.

**Pengukuran ulang dengan GPU.** Ikuti bagian 1 untuk menyiapkan Pi dan checkout SoL. Siapkan lingkungan LFM3 dan berkas profil LFM3 seperti bagian 6. Lalu siapkan lingkungan Nanbeige beserta verifikasi checkpoint seperti bagian 7. Tidak dibutuhkan Qwen atau empat CLI eksternal. Gunakan nama baru untuk setiap replikasi. Tunggu proses pertama berakhir sebelum proses berikutnya agar hanya satu model aktif. Jalankan dari akar proyek.

```powershell
.local/infer/Scripts/python.exe -u live/fresh.py lfm3 ulang-v5-lfm3-01
pixi run --locked node cli.mts fresh audit logs/ulang-v5-lfm3-01.jsonl
.local/nan-infer/Scripts/python.exe -u live/fresh.py nanbeige ulang-v5-nanbeige-01
pixi run --locked node cli.mts fresh audit logs/ulang-v5-nanbeige-01.jsonl
```

Bobot diverifikasi sebelum pemuatan. Setelah probe lokal, skrip memeriksa rencana beku dan menjalankan 72 kombinasi per model. Baris OK hanya menyatakan eksekusi tanpa galat. Jika ada kegagalan layanan, proses yang menyelesaikan jadwal tetap menulis semua baris, mengaudit dan mengembalikan kode 2. Jika tidak ada checksum, jangan melaporkan arsip parsial sebagai hasil lengkap. Pertahankan berkas percobaan yang gagal. Tidak perlu menjalankan `fresh freeze` pada paket yang sudah memuat rencana.

Replikasi tetap berada di `logs/`. Pembuatan arsip referensi pertama menggunakan `pixi run --locked node scripts/archive-fresh.mts fresh-v5-lfm3-01 fresh-v5-nanbeige-01` sesudah kedua pengukuran lengkap. Perintah tersebut menolak menimpa data yang sudah diterbitkan dalam paket lokal. [Protokol utama](adr/fresh.md) menetapkan pembandingan berpasangan. [Grafik tambahan](adr/fresh-budget.md) menyaring waktu dan token jawaban akhir tanpa menghasilkan jawaban baru.

## 10. V6 pada cuplikan Phaser dan QuixBugs

**Reproduksi luring.** Dari salinan bersih pasang lingkungan dengan `pixi install --locked` lalu jalankan `pixi run --locked reproduce-offline`. Unduhan diperlukan jika paket atau arsip yang dibutuhkan tidak tersedia secara lokal. Rangkaian ini memeriksa pengunci sumber, memainkan kembali keputusan dan penilaian, menguji fungsi secara terpisah, menyusun laporan beserta presentasi, lalu menghitung ulang biaya dan pasangan hasil dengan Python. Reproduksi log tidak menaksir ulang waktu GPU. Langkah khusus setelah instalasi dan reproduksi dapat dijalankan sebagai berikut.

```powershell
pixi run --locked node cli.mts v6 audit data/v6/lfm3.jsonl
pixi run --locked node cli.mts v6 audit data/v6/nanbeige.jsonl
pixi run --locked node cli.mts explain-v6 data/v6/lfm3.jsonl py-search
pixi run --locked node cli.mts explain-v6 data/v6/nanbeige.jsonl js-center
pixi run --locked python scripts/audit_v6.py
```

Gunakan ID lain dari [rencana](../data/v6/plan.json) untuk memeriksa kegagalan. Setiap baris log adalah satu pasangan tugas dan strategi setelah baris metadata. Periksa `events` untuk melihat permintaan, jawaban, tes publik, cache dan keputusan akhir. `result` memisahkan kelulusan pengembangan, penilaian akhir, waktu dan penggunaan model. Dua entri `v6-*` dalam `data/derived/summary.json` menyimpan hasil [pemeriksaan fungsi](adr/v6-integration.md) di `integration.results`. Checksum mendeteksi perubahan terhadap arsip, tanpa menjamin identitas pembuat log.

**Inferensi baru.** Siapkan Pi lokal dan SoL sesuai bagian 1, LFM3 sesuai bagian 6, Nanbeige sesuai bagian 7. Matikan pekerjaan GPU lain dan hindari instalasi ulang dependensi selama pengukuran. Pakai satu nama baru per percobaan di akar repo. Jalankan satu blok sampai selesai sebelum memulai blok berikutnya.

```powershell
.local/infer/Scripts/python.exe -u live/v6.py lfm3 ulang-v6-lfm3-01
pixi run --locked node cli.mts v6 audit logs/ulang-v6-lfm3-01.jsonl
.local/nan-infer/Scripts/python.exe -u live/v6.py nanbeige ulang-v6-nanbeige-01
pixi run --locked node cli.mts v6 audit logs/ulang-v6-nanbeige-01.jsonl
```

Satu blok berisi 56 percobaan. Pesan OK menyatakan tidak ada galat eksekusi. Lihat `pass` untuk kelulusan. Kode keluar 2 mencatat satu atau lebih galat percobaan setelah replay. Pertahankan seluruh percobaan, termasuk yang gagal. Arsip tanpa checksum belum lengkap. Arsip pertama dibuat dengan `pixi run --locked node scripts/archive-v6.mts v6-lfm3-01 v6-nanbeige-01`. Perintah ini menolak penimpaan, profil di luar rencana dan checksum yang berbeda. Jangan membekukan ulang rencana atau mengarsipkan replikasi sebagai acuan.

**Model tambahan.** Profil Transformers lokal yang kompatibel dengan [adapter](adr/portable.id.md) dan batas di bagian 6 dapat diuji terpisah. Sebagai contoh, sesudah menyiapkan checkpoint dan lingkungan Qwen, jalankan `.local/infer/Scripts/python.exe -u live/v6.py qwen-coder ekstensi-qwen-01` lalu `pixi run --locked node cli.mts v6 audit logs/ekstensi-qwen-01.jsonl`. Label `extension` menjaga agar hasil ini tidak bercampur dengan dua profil utama. Model lain memerlukan profil yang mencatat versi, template, hash, tokenizer dan aturan inferensi. Format bobot, API jarak jauh dan penggunaan alat yang belum didukung memerlukan adapter serta validasi baru.
