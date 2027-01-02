# The End Of Harness Engineering

[English](README.md) · Bahasa Indonesia

**TEOHE 0.2.0 · Perbandingan kualitas, biaya dan waktu pada model lokal**

Bisakah agent memperbaiki cara kerjanya sendiri dengan biaya yang masuk akal? Proyek ini membandingkan jawaban satu pekerja, upaya ulang, perubahan kebijakan dan pembagian peran. Penilaian akhir berlangsung terpisah dari model.

**Edisi eksperimen V7.** Perintah standar menghasilkan [pilot V7](docs/V7.id.md) dari inferensi Qwen baru di CPU. Bandingkan V7 dengan V6 per soal, termasuk biaya memilih kebijakan. V7 masih dalam tahap penelitian. Gunakan revisi yang menyertakan `data/v7/smoke.plan.json`. Selama cabang ini belum diterbitkan, pakai ZIP sumber V7 atau clone lokal dari cabang yang diuji.

**Studi opsional V8.** [Panduan dan hasil V8](docs/V8.id.md) membandingkan enam strategi pada delapan soal dan sebelas strategi pada tiga soal bersama. Panduan memisahkan inferensi CPU, API berbayar, penghitungan ulang log dan percobaan yang terhenti. Perintah reproduksi standar tetap menjalankan V7 tanpa kunci API.

**Dory2.0 4B lokal.** [Hasil dan reproduksi](docs/DORY.id.md) mencakup empat kedalaman model dan sebelas konfigurasi. Pada k = 2 dan 3, 61 dari 63 slot lulus, termasuk 10 solusi tanpa pemanggilan model. Dengan arsip pendamping `reports/TEOHE-Dory2-20270102.zip` atau log asli, jalankan `pixi run --locked dory-reproduce` untuk menghasilkan `reports/dory-<hash>/hasil.html` tanpa GPU. Inferensi baru melalui `pixi run --locked dory-live --cuda` memerlukan persiapan runtime dan klien lokal. [Manifest bukti](metadata/dory-sha256.json) menyimpan checksum. Perintah standar proyek tetap menjalankan V7.

**V8 pada GPU dan V9.** [V8 GPU](docs/V8-GPU.id.md) menguji LFM3 BF16 dan Nanbeige NF4. [V9](docs/V9.id.md) mempertahankan semua solusi V7 Hybrid dan V8 pada delapan panel yang dapat dibandingkan, termasuk empat pengukuran langsung Dory. LFM3 naik dari 5/8 pada V8 menjadi 8/8 pada V9. V8 lebih hemat token per solusi pada tujuh panel lainnya. Dua pengukuran `qd/mmodel_latest` disajikan terpisah karena gateway melaporkan `auto`. Simpan `TEOHE-V9-Live-20270102.zip` di `reports/` lalu jalankan `pixi run --locked v9-reproduce --live-archive` untuk merender ulang HTML tanpa GPU atau API.

## Cara mereproduksi hasil utama

1. **Apa yang diuji?** Apakah memilih jatah pemeriksaan lokal secara terpisah untuk setiap profil menghemat waktu dan token per solusi? V7 menguji enam strategi pada dua soal di CPU. Arsip V6 berisi tujuh strategi pada delapan soal untuk LFM3 dan Nanbeige.
2. **Apa kaitannya dengan publikasi?** Ini capstone yang belum diterbitkan. Lihat [pemetaan 13 paper V7](docs/adr/v7-evidence.id.md), [protokol V6](docs/adr/v6.md) serta [landasan riset](docs/RISET.id.md).
3. **Apa isi repositori?** `src/` memuat pengendali dan penguji, `data/` memuat rencana dan tugas, `metadata/` mencatat asal data, `scripts/` menjalankan audit, `tests/` memeriksa regresi. Sumber Quarto berada di `reports/capstone.qmd` dan `reports/v7.qmd`.

**Bahasa laporan.** Semua laporan yang dihasilkan (V9, V8 GPU, V8, Dory, V7, capstone, demo CPU dan replikasi penuh) memakai bahasa Inggris sebagai default (`lang: en`). Tambahkan `--lang id` pada skrip laporan atau reproduksi untuk versi bahasa Indonesia. Templat Indonesia disimpan sebagai `reports/*.id.qmd`, sedangkan templat default `reports/*.qmd` berbahasa Inggris. Dokumen di `docs/` berbahasa Inggris sebagai default dengan salinan bahasa Indonesia `docs/**/*.id.md`. ADR protokol yang terkunci checksum mempertahankan berkas asli berbahasa Indonesia dan tersedia terjemahan bahasa Inggris `docs/**/*.en.md`.
4. **Hardware dan perangkat lunak apa yang diperlukan?** Git, Pixi 0.87.0, Windows x64 atau Linux x86_64 (glibc ≥ 2.28 untuk demo CPU). Perintah baku menggunakan CPU dan mengunduh bobot Qwen sekitar 1 GB, di luar ukuran paket. Siapkan internet saat pemasangan pertama. Tidak perlu kunci API atau Pi global. Replikasi GPU memerlukan Windows x64 dan GPU NVIDIA yang mendukung runtime CUDA 12.8. Lihat [lingkungan](docs/toolchain.id.md) dan [inferensi](docs/LIVE.id.md).
5. **Bagaimana menjalankannya?** Klon revisi yang dinilai ke folder kosong. Perintah Git berikut berlaku setelah revisi itu tersedia pada cabang utama. Cocokkan SHA dengan revisi pengumpulan. Pada ZIP sumber, periksa checksum dan mulai dari langkah Pixi di dalam folder `TEOHE`.

```sh
git clone https://github.com/Aofsnorth/the-end-of-harness-engineering.git
cd the-end-of-harness-engineering
git rev-parse HEAD
pixi install --locked
pixi run reproduce
```

6. **Output apa yang diperiksa?** Buka `reports/v7.html`. Pastikan ID sesuai dengan terminal dan `reports/v7.json`. Periksa 6 percobaan persiapan, 12 evaluasi, panggilan model nyata, nol galat layanan dan keputusan validasi. Skor serta waktu boleh berubah. Demo V6 terpisah menghasilkan 14 percobaan baru di `logs/cpu-…-report/cpu.html`. Untuk arsip, cocokkan `reports/capstone.html` dengan `data/derived/v6.md`. V6 meluluskan 7/8 soal LFM3 dan 8/8 soal Nanbeige. Lihat [panduan demonstrasi tiga menit](docs/SIDANG.id.md) dan [lembar replikasi rekan](docs/REPRODUKSI-REKAN.id.md).
7. **Bagaimana mengutip dan menghubungi penulis?** Gunakan tombol *Cite this repository* atau [CITATION.cff](CITATION.cff), sertakan hash Git dan kutip penelitian asal secara terpisah. Laporkan masalah lewat [GitHub Issues](https://github.com/Aofsnorth/the-end-of-harness-engineering/issues) dengan versi sistem dan pesan galat yang telah disamarkan.

| Perintah | Pekerjaan yang dijalankan | Keluaran utama |
|---|---|---|
| `pixi run reproduce` | Analisis arsip, tes, audit, laporan dan dua eksperimen CPU berurutan | Keluaran tiga perintah berikut |
| `pixi run v7-smoke` | Uji V7 dengan Qwen lokal, validasi kebijakan, replay dan uji manipulasi | `reports/v7.html`, `logs/v7-…-report/summary.json` |
| `pixi run reproduce-offline` | Periksa hash, putar ulang jejak dan hitung ulang statistik tanpa memuat model | `reports/capstone.html`, `data/derived/` |
| `pixi run reproduce-cpu` | Unduh atau periksa Qwen2.5-Coder-0.5B-Instruct, jalankan tujuh strategi pada dua soal dan audit hasil | `logs/cpu-…-report/cpu.html` |
| `pixi run reproduce-full` | Analisis arsip, siapkan LFM3-1.7B dan Nanbeige4.3-3B, jalankan 112 percobaan baru di GPU dan bandingkan dengan arsip | `logs/<id>-report/replication.html` dan `comparison.json` |
| `pixi run v7-live --config data/v7/pilot.json` | Pilot V7 terpisah di kedua model GPU secara bergantian | `logs/v7-…-report/v7.html` per model |

Demo CPU menguji jalur inferensi pada model dan sampel berbeda. Untuk mengulang pengukuran utama dari bobot asli, pilih `reproduce-full`. Setelah `pixi run inputs`, periksa prasyarat GPU dengan `pixi run --locked python scripts/reproduce_full.py --check-only`. Hasil baru tersimpan di `logs/`. Laporan tambahan `reports/index.html` dan `reports/slides.html` mencakup riwayat studi.

### Ketersediaan data dan lisensi

`pixi run inputs` mengambil 26 log dan 26 berkas checksum dari [revisi publik tetap](https://github.com/Aofsnorth/the-end-of-harness-engineering/tree/d7fef4e/data), memeriksa [manifest SHA-256](metadata/raw-sha256.json) dan menjadikannya hanya-baca. Skrip mengutamakan objek Git lokal dan memakai HTTPS jika riwayat tidak tersedia. `reproduce-offline` berarti tanpa inferensi. Pada mesin baru, paket dan data yang belum tersedia tetap memerlukan jaringan. Untuk bekerja terputus, siapkan cache Pixi dan npm, lalu periksa data dengan `pixi run --locked python scripts/fetch_data.py --offline`. [Rincian pengarsipan](docs/adr/archived-inputs.id.md).

Kode dan dokumentasi perangkat lunak mengikuti [MIT](LICENSE). Cuplikan Phaser menyertakan [MIT 2018](data/v6/js/license.txt) dan [MIT 2020](data/v6/js/LICENSE.md), QuixBugs menyertakan [MIT](data/v6/py/LICENSE). Teks penelitian dan log eksperimen belum memiliki lisensi terbuka tersendiri. Ketersediaan publik tidak memberikan izin tambahan untuk redistribusi. Lisensi model dan bahan pihak ketiga tetap mengikuti sumbernya. Bobot, kredensial dan cache tidak disertakan.

## Versi, model dan batas penggunaan

**0.2.0** adalah versi perangkat lunak yang dicocokkan dengan `package.json`, `pixi.toml` dan `CITATION.cff` saat membuat paket. V4 hingga V7 menandai strategi. Akhiran `v7` pada ZIP menandai edisi penelitian, tanpa mengubah nomor rilis. Catat revisi sumber dengan `git rev-parse HEAD`.

Kebijakan tidak memilih jawaban berdasarkan nama model, ID soal atau tabel jawaban. Ia dirancang khusus untuk satu ekspresi aritmetika JavaScript. Operator mutasi, batas, contoh dan aturan format bersifat tetap. Profil di [jalur transfer v4](docs/adr/portable.id.md) mendukung penambahan model teks Transformers yang kompatibel melalui [bagian 6](docs/LIVE.id.md). Jalur pengukuran resmi v5 dibatasi pada dua profil yang dibekukan. Tambahkan studi terpisah jika ingin menilai v5 dengan profil baru. Dukungan untuk format bobot, adapter atau agen berkakas lain belum otomatis tersedia.

## V6 pada cuplikan Phaser dan QuixBugs

**V6 mempertahankan seluruh enam keberhasilan V4 pada masing-masing model.** Pada LFM3, V6 menambah satu solusi sambil mengurangi waktu per solusi 61,4% dan token per solusi 68,5%. Pada Nanbeige, V6 menambah dua solusi serta mengurangi waktu per solusi 72,0% dan token per solusi 72,1%. Ini pengukuran eksploratif pada delapan tugas numerik yang sama. Satu tugas mengubah skor sebesar 12,5 poin persentase.

| Strategi | LFM3 lulus | Detik/lulus | Token/lulus | Nanbeige lulus | Detik/lulus | Token/lulus |
|---|---:|---:|---:|---:|---:|---:|
| Pi | 0/8 | NA | NA | 1/8 | 37,96 | 1.881,0 |
| Retry | 1/8 | 227,17 | 9.975,0 | 1/8 | 126,83 | 7.670,0 |
| Retry + format | 3/8 | 67,44 | 3.063,7 | 4/8 | 27,77 | 1.360,8 |
| V4 | 6/8 | 37,15 | 1.531,8 | 6/8 | 17,98 | 907,2 |
| V5 | 4/8 | 47,88 | 2.028,8 | 4/8 | 25,52 | 1.304,0 |
| V6 lokal tanpa model | 5/8 | 0,17 | 0 | 5/8 | 0,17 | 0 |
| **V6** | **7/8** | **14,35** | **482,4** | **8/8** | **5,03** | **252,8** |

Biaya mencakup seluruh kegagalan dan sekali kalibrasi per varian V6. NA berarti tidak ada solusi. [Strategi V6](src/v6/strategy.mts) mencari perubahan kecil pada kode awal, lalu pada draf pekerja dan kode awal secara bergiliran. Tiga tugas selesai sebelum permintaan pertama. Pada `py-lis`, aturan lokal menemukan jawaban pada kandidat ke-17 sehingga jatah awal 16 masih memicu panggilan yang sebenarnya dapat dihindari. Usulan urutan operator ditolak pada validasi. Manfaat pembelajaran urutan belum terbukti.

Ke-112 percobaan menggunakan dua model lokal melalui Pi tanpa alat. Tujuh strategi memperoleh batas yang sama. Setiap soal menguji satu ekspresi JavaScript dengan lokasi yang diberikan termasuk ketika sumbernya Python. [Pemeriksaan tambahan](docs/adr/v6-integration.md) menguji jawaban akhir dalam fungsi asal dan memberi putusan yang sama. Uji McNemar eksak V6 melawan V4 menghasilkan p = 1,00 dan 0,50. Sampel ini belum mendukung kesimpulan umum tentang model lain, tugas repositori lengkap atau harness eksternal. Profil Transformers tambahan yang kompatibel memperoleh label `extension`.

Lihat [audit prompt dan replikasi](docs/adr/verified-reproduction.id.md), [protokol](docs/adr/v6.md), [katalog dan hash](data/v6/index.json), [analisis kegagalan](docs/STATUS.id.md), [panduan demonstrasi](docs/SIDANG.id.md), serta [cara mengulang inferensi](docs/LIVE.id.md). Sesudah reproduksi, telusuri dua contoh berikut.

```sh
pixi run --locked node cli.mts explain-v6 data/v6/nanbeige.jsonl py-lis
pixi run --locked node cli.mts explain-v6 data/v6/lfm3.jsonl py-root
```

## Perbaikan lokal lebih awal pada 12 soal baru

**TEOHE v5 menyamai Retry + format pada seluruh soal di kedua model dengan waktu dan token per keberhasilan yang lebih rendah.** Pada LFM3, v4 tetap meluluskan dua soal tambahan. Tabel merangkum inferensi lokal dengan Pi 1.12.0 tanpa alat. Seluruh 144 percobaan dan 327 panggilan selesai tanpa galat layanan. Waktu memuat model dikecualikan.

| Model | Strategi | Lulus | Panggilan | Detik/lulus | Token/lulus |
|---|---|---:|---:|---:|---:|
| LFM3 BF16 | Pi | 0/12 | 12 | NA | NA |
| LFM3 BF16 | Retry | 1/12 | 47 | 274,62 | 15.069,0 |
| LFM3 BF16 | Retry + format | 4/12 | 40 | 59,89 | 3.198,5 |
| LFM3 BF16 | TEOHE v4 | 6/12 | 40 | 41,40 | 2.132,3 |
| LFM3 BF16 | TEOHE v5 | 4/12 | 34 | 50,99 | 2.688,8 |
| Nanbeige NF4 | Pi | 1/12 | 12 | 49,68 | 2.751,0 |
| Nanbeige NF4 | Retry | 1/12 | 45 | 211,38 | 12.107,0 |
| Nanbeige NF4 | Retry + format | 5/12 | 34 | 36,28 | 1.873,8 |
| Nanbeige NF4 | TEOHE v4 | 5/12 | 34 | 38,56 | 1.873,8 |
| Nanbeige NF4 | TEOHE v5 | 5/12 | 29 | 31,92 | 1.620,4 |

Kontrol pencarian tanpa model meluluskan 1/12 di tiap blok. NA berarti rasio tidak terdefinisi karena nol keberhasilan. Waktu dan token per keberhasilan mencakup semua upaya gagal. Tidak ada pengukuran tagihan atau listrik. V5 menghemat panggilan dengan memeriksa kode awal sebelum memanggil model. Di kedua blok, satu keputusan tanpa model benar dan satu salah. Selisih tingkat keberhasilan vs Pi memiliki p eksak dua sisi 0,125 pada kedua model. Sampel ini belum membuktikan keunggulan umum.

Jalankan `pixi run --locked node cli.mts explain-fresh data/fresh/lfm3.jsonl snap` untuk melihat satu kegagalan. [Protokol](docs/adr/fresh.md), [langkah pengukuran](docs/LIVE.id.md), [rekap milestone 11](docs/STATUS.id.md) dan [bahan sidang](docs/SIDANG.id.md) menjelaskan bukti dan batasnya. Perbandingan delapan CLI dan strategi di bawah memakai keluarga soal terdahulu. Bandingkan metode pada set yang sama.

## Hasil pada delapan konfigurasi

**TEOHE v4 dan Retry + format sama-sama menyelesaikan 10/12 soal.** Semua jalur menggunakan Nanbeige4.3-3B lokal dengan NF4, tanpa alat. Nama CLI menunjukkan perangkat lunak yang dipanggil. Model Claude, DeepSeek dan MiniMax milik penyedia tidak dipanggil.

| Konfigurasi | Lulus | Token/lulus | Detik/lulus | Galat CLI |
|---|---:|---:|---:|---:|
| Pi | 6/12 | 438,5 | 7,50 | 0 |
| Retry | 6/12 | 1282,2 | 22,59 | 0 |
| Retry + format | 10/12 | 482,3 | 9,00 | 0 |
| TEOHE v4 | 10/12 | 482,3 | 8,98 | 0 |
| Claude Code | 7/12 | 380,7 | 7,72 | 2 |
| OpenCode | 4/12 | 1742,5 | 23,63 | 2 |
| MiniMax Code | 5/12 | 2404,2 | 17,21 | 0 |
| DeepSeek Harness | 5/12 | 794,6 | 13,81 | 1 |

Pi dan keempat CLI eksternal diberi satu panggilan per soal. Tiga strategi berbasis Pi dapat melakukan hingga empat panggilan. Seluruh biaya termasuk upaya gagal dibagi jumlah lulus. Waktu pemuatan model dikecualikan. Tidak ada tarif atau konsumsi energi yang diukur. Kelima galat terjadi pada batas 96 token. Ini uji mode teks untuk soal pendek. Peringkatnya tidak memprediksi kinerja mode agent penuh atau model frontier.

Jalankan `pixi run node cli.mts harness audit data/supplement/cli-nanbeige.jsonl` untuk mengaudit studi tersebut. Lihat [protokol](docs/adr/harness.md), [analisis format](docs/adr/harness-format.id.md), [pengukuran baru](docs/LIVE.id.md) dan [interpretasi](docs/STATUS.id.md). Laporan menyediakan grafik waktu dan token yang dapat dipilih.

## Nanbeige4.3-3B dengan pengukuran Pi langsung

Pada pengukuran dua blok yang memakai Nanbeige NF4, v4 lulus 10/12, Pi 6/12 dan Retry 6/12. Retry + format juga lulus 10/12. Seluruh tambahan kelulusan berasal dari pemformatan. V4 memerlukan 9,12 detik dan 482,3 token per keberhasilan, dibandingkan Pi 8,05 detik dan 438,5 token serta Retry 22,15 detik dan 1282,2 token. Hasil ini spesifik untuk 12 soal ekspresi JavaScript. Lihat [rancangan dan catatan pengulangan penuh](docs/adr/nanbeige.md).

## Hasil uji transfer pada dua model lokal

**TEOHE v4 menyelesaikan satu soal lebih banyak dari Retry pada LFM3 dan dua soal lebih banyak pada Qwen.** Semua metode menjalankan 12 soal ekspresi JavaScript yang sama di dalam studi ini. Setiap jawaban akhir harus lulus tiga contoh publik dan delapan kasus privat.

| Metode | LFM3-1.7B | Qwen2.5-Coder-0.5B-Instruct |
|---|---:|---:|
| Retry | 8/12 | 0/12 |
| Retry + format | 9/12 | 0/12 |
| TEOHE v4 | 9/12 | 2/12 |
| Pencarian tanpa model | 2/12 | 2/12 |

Retry meminta satu jawaban dan hingga tiga revisi berdasarkan hasil tes publik. V4 juga bisa mengambil ekspresi pertama dari teks yang gagal format. Bila semua upaya gagal, program menguji perubahan kecil pada draf dan kode awal. Bobot dan aturan strategi tetap selama eksperimen. V4 memakai 172 pemeriksaan publik pada LFM3 dan 416 pada Qwen. Retry memakai 30 dan 48. Batas maksimumnya sama, pekerjaan aktual berbeda.

Pada LFM3, pemformatan saja menyamai v4. Pada Qwen, pencarian tanpa model menyelesaikan dua soal yang sama dengan v4. Selisih terhadap Retry masih memiliki interval bootstrap 95% yang mencakup nol. Belum ada dasar menyimpulkan keunggulan umum, manfaat evolusi otomatis atau dukungan semua model. Baca [hasil terperinci](docs/STATUS.id.md), [batas adapter](docs/adr/portable.id.md) dan [rancangan eksperimen](docs/adr/transfer.md).

Untuk menunjukkan asal tambahan keberhasilan saat sidang, jalankan dua contoh berikut setelah reproduksi.

```sh
pixi run node cli.mts explain-transfer data/raw/transfer-lfm3.jsonl overlap
pixi run node cli.mts explain-transfer data/raw/transfer-qwen-coder.jsonl matrix
```

## Konfirmasi terdahulu pada 12 soal lain

**TEOHE v3 menyelesaikan 2 soal, Pi 1 soal dan retry bersyarat 4 soal.** Selisih terhadap Pi berasal dari satu soal, `mirror`. TEOHE berhasil pada revisi pertama, sebelum pemilih kebijakan digunakan. Pada sepuluh kesempatan pemilih selalu mengirim pilihan 3. Tidak ada tambahan keberhasilan setelah langkah tersebut.

| Metode | Lulus | Panggilan | Detik total | Detik per keberhasilan |
|---|---:|---:|---:|---:|
| Pi | 1/12 | 12 | 66,6 | 66,6 |
| Retry bersyarat | 4/12 | 43 | 260,4 | 65,1 |
| TEOHE v3 | 2/12 | 43 | 210,2 | 105,1 |

Pi di sini memakai satu panggilan tanpa alat. Model LFM3-1.7B BF16 dan prompt awal sama di seluruh jalur. TEOHE melampaui Pi untuk jumlah soal yang lulus dalam sampel, dengan lebih banyak waktu dan token per keberhasilan. Satu kemenangan, sebelas seri dan tanpa kekalahan belum membuktikan keunggulan umum. Sepuluh seri terjadi karena kedua metode gagal.

Setelah instalasi, jalankan `pixi run node cli.mts compare data/raw/confirm-lfm3.jsonl` untuk mengulang pemeriksaan dan menampilkan setiap pasangan. Baca [protokol](docs/adr/confirmation.md) dan [keterbatasan soal](docs/adr/confirmation-tasks.id.md). Versi v3 adalah nama strategi dalam rilis 0.2.0. Bobot model tetap sama.

## Temuan pilot

Tiga soal pengembangan dijalankan tiga kali per konfigurasi pada LiquidAI/LFM3-1.7B BF16. Pi dan kontrol retry masing-masing berhasil 3 dari 9 kali. Pi dengan ObservationPack dan TEOHE masing-masing berhasil 0 dari 9 kali. Kesembilan usulan TEOHE gagal kontrak format. Pengulangan berasal dari tiga soal yang sama. **Belum ada bukti evolusi mengungguli retry.** Percobaan lanjutan, termasuk perubahan kode kebijakan yang valid lalu dibatalkan, tercatat terpisah. Waktu pilot pertama juga terpengaruh aktivitas pemasangan dependensi uji. Lihat [kronologi dan batas](docs/STATUS.id.md).

### Uji lanjutan 30 Desember

Pada [18 percobaan dengan revisi setara](docs/adr/matched.id.md), dua strategi meminta usulan kebijakan yang sama. Ketika instruksi dipakai, pekerja lulus 2/6. Ketika instruksi ditahan, pekerja lulus 4/6. Retry langsung juga lulus 4/6 dengan lebih sedikit panggilan. Perbedaan muncul pada dua ulangan satu soal. Hasil ini berlaku pada tiga soal pengembangan dengan Pi tanpa ekstensi. [Pengukuran batch GPU](docs/adr/batch.id.md) berdiri sendiri.

Untuk memeriksa satu percobaan nyata tanpa memuat model, jalankan

```sh
pixi run node cli.mts audit data/raw/pilot-lfm3.jsonl
pixi run node cli.mts audit data/raw/bounded.jsonl
pixi run node cli.mts audit data/raw/matched-lfm3.jsonl
pixi run node cli.mts audit data/raw/guided-dev.jsonl
pixi run node cli.mts confirm audit data/raw/confirm-lfm3.jsonl
pixi run node cli.mts transfer audit data/raw/transfer-lfm3.jsonl
pixi run node cli.mts transfer audit data/raw/transfer-qwen-coder.jsonl
pixi run node cli.mts batch data/raw/batch-lfm3.jsonl
pixi run node cli.mts quix replay data/raw/quix-lfm3.jsonl
pixi run node cli.mts learn replay data/raw/router-lfm3.jsonl
```

Pada arsip `bounded`, cari `policy.template.selection` di tugas `sheets`. Model memilih cara memeriksa jawaban. Pengendali menyusun fungsi dari pilihan tersebut, menguji kedua cabang dan meminta pekerja mencoba lagi. Jawaban tetap gagal pada jumlah label yang tidak habis dibagi, sehingga perubahan ditolak. Ini berbeda dari hanya meminta jawaban kedua.

## Cara kerja

```mermaid
flowchart TD
    A[CLI dan manifest] --> B[Pengendali kuota]
    B --> C[Strategi dan pekerja]
    C --> D[Pi atau Pi dengan ObservationPack]
    D --> E[LFM3 lokal]
    E --> F[Patch JavaScript di QuickJS Wasm]
    F --> G[Tes pengembangan]
    G --> H[Usul perubahan dan uji ulang]
    H --> I[Terima atau pulihkan induk]
    I --> J[Penguji privat]
    J --> K[Arsip, replay dan laporan]
```

Hanya strategi adaptif melewati langkah perubahan. Pekerja menerima deskripsi dan umpan balik pengembangan. Tes privat, anggaran dan skor tidak diekspos sebagai alat. Program yang dapat diedit terbatas pada ekspresi terkontrol. Tidak ada akses shell untuk kode usulan model.

| Lokasi | Kegunaan |
|---|---|
| [Peta 13 paper](docs/RISET.id.md) dan [keputusan](docs/adr/) | Hubungan metode dengan sumber primer, bukti pembanding dan batas adopsi |
| [Strategi](src/strategies.mts), [evolusi](src/evolution/), [tim](src/teams/) | Definisi pembanding, biaya dan mekanisme pembelajaran |
| [Pengendali](src/controller.mts) dan [penilai](src/evaluator.mts) | Reservasi, replay, tes publik dan privat |
| [Strategi adaptif](src/adaptive.mts), [konfirmasi](src/confirmation/) dan [rencana terkunci](data/confirmation-plan.json) | Pi, revisi bersyarat, TEOHE v3, biaya dan perbandingan berpasangan |
| [Transfer](src/transfer/), [adapter](docs/adr/portable.id.md) dan [protokol v4](docs/adr/transfer.md) | Perbandingan dengan Retry, pemformatan dan pencarian tanpa model pada dua profil |
| [Katalog](data/index.json), [manifest data mentah](metadata/raw-sha256.json) | Pilihan percobaan lengkap dan checksum. Hasil baru di `logs/` tidak otomatis dimasukkan |
| `data/derived/` | Ringkasan, CSV percobaan utama, materi Quarto dan hash hasil |
| [Pembelajaran](docs/learning.id.md) dan [latihan sidang](docs/SIDANG.id.md) | B3, B4, C3 dan pertanyaan untuk dijelaskan sendiri |
| [Bantuan AI](docs/AI.id.md), [sitasi](CITATION.cff), [lisensi](LICENSE) | Asal kontribusi, pengutipan dan batas lisensi |

## Validasi

Paket `TEOHE-0.2.0-v7-submission.zip` memuat bahan reproduksi, keluaran analisis, laporan dan presentasi. Setelah ekstraksi, buka `TEOHE/reports/v7.html` dan `TEOHE/reports/capstone.html`. Paket `TEOHE-0.2.0-v7-source.zip` hanya berisi bahan reproduksi. Keduanya mengecualikan bobot dan log baru. Lihat [cara membuat dan memverifikasi paket](docs/V7.id.md#paket).

`pixi run check` menjalankan pemeriksaan tipe strict, format, lint dan tes. `pixi run demo` adalah simulasi. `pixi run smoke` dan `pixi run integration` memerlukan Pi dan ekstensi, tetapi menggunakan HTTP sintetis. Lihat [uji empat mekanisme SoL-Pi](docs/adr/sol-components.id.md) dan [port nonresmi QuixBugs](docs/adr/quix.id.md).

Pada Windows, `pwsh -File scripts/verify-clean.ps1 -Offline` menyiapkan dua clone lokal dari HEAD dengan salinan berkas kerja yang belum di-commit, menginstal lingkungan masing-masing dari cache dan membandingkan hash data turunan. Skrip tidak membuat commit atau memublikasikan apa pun. Untuk CI di mesin lain, salinan sumber harus menyertakan seluruh berkas baru yang terlihat oleh Git. Hasil Windows tidak menjamin Linux lulus.
