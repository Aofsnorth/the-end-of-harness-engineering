# Isolasi model dan bukti reproduksi V6

[English](verified-reproduction.md) · Bahasa Indonesia

Keputusan 30 Desember 2026. Pertahankan protokol V6 yang dibekukan dan pisahkan bukti arsip, uji CPU dan replikasi GPU. Ukur pesan yang benar-benar terkirim. Pertahankan batas biaya dan waktu ketika membandingkan strategi.

## Apa yang bisa terbawa dari model lama?

[Pi](../../pi.mts) menggunakan direktori sementara per panggilan dan mematikan sesi, berkas konteks, ekstensi, keterampilan, templat serta alat bawaan dan MCP untuk jalur ini. [Adapter teks](../../src/portable/adapter.mts) memeriksa pasangan pesan sistem dan pengguna. [Pengendali](../../src/v6/trial.mts) membuat cache jawaban per percobaan. Cache KV model berlaku di dalam satu permintaan. [Proses inferensi](../../live/v6.py) dimulai tersendiri untuk tiap profil. Retry boleh memasukkan hasil tes publik ke permintaan berikutnya pada soal yang sama. Seluruh prompt pengguna dicocokkan dengan peristiwa pengiriman saat audit.

Yang dipakai bersama ialah aturan pencarian, sumber soal, kalibrasi pada latihan sebelumnya, batas dan penilai. Ini dapat memberi bias pada domain atau model yang memengaruhi rancangan awal sekalipun sesi benar-benar kosong. Usulan urutan operator pada kalibrasi V6 ditolak pada validasi. Bukti saat ini mendukung adaptasi terbatas, belum menunjukkan perbaikan mandiri terus-menerus. Mengosongkan direktori tidak menghapus bias desain.

## Biaya pesan sistem

[Tes isolasi](../../tests/test_prompt_isolation.py) dan [audit](../../scripts/audit_prompts.py) memeriksa pesan, model, pembacaan cache, daftar alat serta jumlah token di log. Untuk memeriksa ulang dengan tokenizer asli, siapkan backend serta checkpoint sesuai [panduan live](../LIVE.id.md), lalu jalankan di PowerShell.

```powershell
pixi run --locked prompt-audit
.local/infer/Scripts/python.exe scripts/audit_prompts.py --tokenize lfm3
.local/nan-infer/Scripts/python.exe scripts/audit_prompts.py --tokenize nanbeige
```

| Model pada arsip | Instruksi inti | Pesan sistem termasuk keterangan Pi | Seluruh panggilan | Panggilan strategi V6 | Token sistem V6 dibagi token input V6 |
|---|---:|---:|---:|---:|---:|
| LFM3-1.7B | 19 | 58 | 129 | 11 | 638 / 2.484 ≈ 25,7% |
| Nanbeige4.3-3B | 19 | 66 | 104 | 8 | 528 / 1.826 ≈ 28,9% |

Kedua tokenizer menghitung instruksi yang sama. Pi menambahkan identitas model, penyedia dan direktori kerja. Token pesan sistem dihitung sendiri tanpa templat percakapan. Persentase tersebut hanya menunjukkan skala. Penghematan marginal harus diukur dengan merender ulang masukan lengkap, lalu menjalankan eksperimen berpasangan. Biaya uang juga memerlukan harga, kebijakan cache dan token keluaran setiap penyedia. Tidak ada definisi alat pada 233 permintaan ini. Filter saat ini menguji struktur dan kesesuaian pesan dengan jejak, bukan keamanan terhadap semua kemungkinan kebocoran.

## Mengapa tidak memisahkan semua alat atau menambah berkas instruksi?

Pindah ke Markdown tanpa mengubah teks yang dikirim tidak menghemat token. Pertahankan instruksi inti yang pendek. Jika mengembangkan agen repositori, simpan pengetahuan panjang dalam dokumen berversi dan ambil bagian relevan saat dibutuhkan. Catat hash, teks yang terpilih dan biaya pembacaannya. Pertahankan satu katalog alat teruji dengan izin sesuai tugas dan kemampuan. Pisahkan direktori kerja, memori, kredensial dan cache berdasarkan model, revisi, tugas dan sesi. Gunakan sesi baru sebagai bawaan. Migrasi kebijakan dari model lain perlu perlakuan eksperimen tersendiri.

[Pairing Matters](https://arxiv.org/abs/2610.32131) menguji pengaruh kombinasi model dan agen ringan. [HarnessTax](https://arxiv.org/abs/2612.05657) membandingkan komponen secara terpisah termasuk biaya. Keduanya pracetak dengan tugas berbeda. Hasilnya memotivasi pengujian interaksi, tanpa memprediksi pemenang V6. Pada studi ini tugas dibatasi pada satu ekspresi, konteks 4.096, keluaran paling banyak 96 token per permintaan, maksimal empat panggilan dan 64 kandidat. Model frontier mungkin justru dibatasi ruang jawaban dan ketiadaan alat. Pemeriksaan lokal juga dapat menghabiskan waktu atau menghentikan pencarian saat contoh publik lolos terlalu dini.

Untuk studi berikutnya, bekukan soal dari repositori lain sebelum melihat hasil. Pada setiap model, bandingkan sesi baru dengan dan tanpa transfer kebijakan. Uji prompt minimal dan instruksi pilihan secara terpisah. Jika ingin menguji alat, sediakan izin yang sama ke semua strategi dalam setiap kondisi dan catat penggunaan aktual. Acak urutan, ulangi pengukuran, laporkan galat, waktu, token dan keberhasilan berpasangan. Kebijakan khusus model menambah biaya pemeliharaan dan risiko penyesuaian berlebih. Terapkan hanya setelah validasi di luar data kalibrasi.

## Bukti yang dapat diperiksa

[Rubrik capstone](https://khanlab.bio/cbio7501-f26/assessment/capstone-rubric.html) menekankan pengulangan hasil utama dari salinan bersih. [ML Test Score](https://research.google/pubs/the-ml-test-score-a-rubric-for-ml-production-readiness-and-technical-debt-reduction/) memotivasi pengujian data dan infrastruktur terpisah dari metrik kualitas model.

- [Analisis arsip](archived-inputs.id.md) memverifikasi data, menjalankan kembali penilai dan menghasilkan laporan Quarto dari statistik yang dihitung ulang. Membaca HTML saja tidak menguji reproduksi.
- Demo CPU memakai [dua tugas tetap](../../data/cpu-study.json) dan tujuh strategi pada Qwen. Ukuran unduhan dan waktu CPU menambah beban CI. Log, bukti inferensi, validasi protokol dan pemeriksaan akuntansi baru dibuat di luar arsip. Hasil ini tidak dipakai untuk menghitung skor LFM3 atau Nanbeige.
- [Replikasi penuh](../../scripts/reproduce_full.py) memeriksa versi backend dan bobot, membuat log baru dan membandingkan pasangan tugas serta strategi. Keberhasilan membutuhkan identitas eksperimen yang sesuai dan ketiadaan galat proses. Skor yang berbeda tetap dilaporkan. Dua kegagalan dengan penyebab berbeda tidak dianggap cocok. Bila proses gagal setelah log lengkap tersimpan, audit independen tetap wajib dan status proses awal tetap memengaruhi kode keluar. Mode audit log yang dipanggil belakangan tidak dapat mengetahui status proses awal. Simpan keluaran terminal bersama laporan.

Berkas kunci dan checksum mendeteksi perbedaan pada komponen yang diperiksa. Bukti lokal belum menggantikan CI pada revisi rilis dan laporan reproduksi dari rekan. Batasan waktu, versi driver dan beban sistem dapat mengubah durasi atau menyebabkan galat verifikasi. Jangan memilih hanya eksekusi yang lulus.
