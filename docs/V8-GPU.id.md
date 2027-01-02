# V8 pada LFM3 dan Nanbeige di GPU lokal

[English](V8-GPU.md) · Bahasa Indonesia

Eksperimen 2 Januari 2027 ini mengukur berapa soal yang lulus dengan V8 dan berapa token yang dipakai per solusi. Dua model diuji bergantian pada satu NVIDIA GeForce RTX 4060 Laptop GPU. LFM3-1.7B memakai BF16 dan Nanbeige4.3-3B memakai bitsandbytes NF4 dengan komputasi BF16. Seluruh permintaan inferensi menuju server lokal di 127.0.0.1. Nama klien di tabel menunjukkan perangkat lunak pengirim.

## Rancangan

- [Rencana GPU](../data/v8/gpu.json) menggunakan urutan, prompt, penguji, strategi, dan batas per soal [studi V8](V8.id.md). [SHA-256 protokol GPU](../data/v8/gpu.sha256) mengikat rencana lengkap, kode eksekusi dan kedua profil sebelum inferensi. Eksekusi memakai sumber kerja pada dasar Git `4d5c30f`. Perubahan lokal tercatat di header log.
- Setiap model mendapat 63 slot dalam urutan acak yang sama dengan seed 81173. Langsung, Pi, Retry, V6, V7 Hybrid dan V8 masing-masing diuji pada delapan soal. DeepSeek Harness, MiniMax Code, OMP, OpenCode dan Claude Code masing-masing diuji pada `js-center`, `py-search` dan `py-root`. Panel 11 konfigurasi menggunakan kembali 18 hasil panel utama.
- Batas per slot adalah 180 detik, empat panggilan dan 64 pemeriksaan publik. Sebelum menghubungi model, V8 dapat mencoba 32 pemeriksaan awal, sedangkan V6 dan V7 Hybrid dapat mencoba 16. Sistem memesan 4.096 token per panggilan, termasuk maksimal 96 token keluaran. Batas agregat GPU dipilih agar setiap slot bisa memakai jatah penuh, yaitu 252 panggilan atau 1.032.192 token per model. Ini berbeda dari kuota pilot V8.
- Runtime memverifikasi SHA-256 seluruh berkas model, profil perangkat, templat, mode greedy, jumlah token dan keluaran uji. Tidak ada pemanggilan alat oleh model. Audit Python menghitung ulang pemakaian dari tanda terima, lalu Node memutar ulang semua keputusan dan penilaian. Angka token dan waktu per solusi menyertakan biaya kegagalan serta satu kalibrasi per strategi TEOHE. Pemuatan bobot tidak masuk waktu pengukuran.

## Mengulang analisis tanpa bobot model

Gunakan Windows x64, Git, PowerShell 7 dan Pixi seperti pada [panduan V8](V8.id.md#menyiapkan-lingkungan). Simpan arsip pendamping `TEOHE-V8-GPU-20270102.zip` di `reports/` atau gunakan berkas asli dari `logs/`. [Manifest](../metadata/v8-gpu-sha256.json) mencatat ukuran dan SHA-256. Arsip berisi dua log beserta checksum, HTML mandiri dan JSON hasil.

```powershell
pixi install --locked
pixi run --locked v8-gpu-reproduce
```

Gunakan `--archive JALUR_ZIP` untuk arsip di lokasi lain. Skrip memeriksa arsip dan menyalin hanya log yang hilang. Berkas lama yang berbeda menghentikan proses. Perintah ini tidak menjalankan model atau klien. Laporan Quarto akan muncul di `reports/v8-gpu-<hash>/hasil.html` bersama `hasil.json`. Nama folder bergantung pada isi dan versi alat. Laporan default berbahasa Inggris; tambahkan `--lang id` untuk templat `reports/v8-gpu.id.qmd` berbahasa Indonesia.

## Menjalankan inferensi baru

Langkah ini dapat mengunduh kembali sekitar 11,02 GiB bobot dan berkas model di `.local/models/`. Siapkan perangkat dan versi klien sesuai [panduan lokal](LIVE.id.md) dan [V8](V8.id.md#menyiapkan-lingkungan). Gunakan jalur absolut pada `TEOHE_OMP_EXE` untuk OMP 19.9.0. Dalam pengukuran ini biner terverifikasi berada di `.local/dory/bin/omp-19.9.0.exe`, dengan SHA-256 yang sama seperti pada pilot V8. Biner pihak ketiga disediakan terpisah.

```powershell
pixi run --locked npm ci --prefix live/pi --ignore-scripts --no-fund --no-audit
pixi run --locked v8-gpu
```

Gunakan `--profile lfm3` atau `--profile nanbeige` untuk satu profil. Setiap eksekusi memakai ID baru. Gunakan `pixi run --locked v8-gpu-audit ID` untuk mengaudit satu log dan `pixi run --locked v8-gpu-report ID_LFM3 ID_NANBEIGE` untuk membuat laporan gabungan.

## Batas kesimpulan

Satu pengukuran per pasangan soal dan strategi pada delapan soal yang sudah dikenal hanya mendukung kesimpulan deskriptif. Prompt, anggaran pencarian awal dan jalur pengiriman berubah bersamaan. Beberapa solusi ditemukan tanpa panggilan model. Ukuran tokenizer, presisi dan biaya komputasi berbeda antarprofil. LFM3 menggunakan implementasi referensi PyTorch untuk konvolusi kausal. Waktu bergantung pada perangkat dan beban sistem. Penghematan token tidak langsung menunjukkan penghematan listrik atau biaya uang.
