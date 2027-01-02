# Menukar model tanpa mengubah strategi

[English](portable.md) · Bahasa Indonesia

**Keputusan 30 Desember 2026.** Pisahkan kebijakan perbaikan dari pemuatan bobot. Eksperimen terdahulu mengikat identitas LFM3 agar arsip awal tetap dapat diperiksa. Untuk menguji transfer, pertahankan jalur itu dan tambahkan adapter teks dengan identitas yang ditentukan peneliti sebelum inferensi.

## Alur satu permintaan

1. [Strategi](../../src/transfer/strategies.mts) meminta jawaban melalui fungsi penyedia. Ia hanya melihat tugas, jawaban, anggaran dan pemeriksaan publik. Pemilihan operasi edit tidak memakai nama model maupun ID soal.
2. [Adapter](../../src/portable/adapter.mts) meminta Pi mengirim pesan sistem dan pengguna. Ia memeriksa model, isi prompt pengguna dan ketiadaan alat. Lokasi direktori kerja diseragamkan. Setiap panggilan hanya menerima satu permintaan Pi di loopback.
3. [Runtime](../../live/portable_runtime.py) memakai tokenizer dan template percakapan asli masing-masing model. Ia membaca berkas lokal yang cocok dengan daftar SHA-256 profil, menolak kode kustom jarak jauh dan memuat bobot safetensors dengan Transformers. Pemeriksaan identitas LFM3 lama mencegah bobot yang dikenal diberi nama lain.
4. Adapter memeriksa konsistensi teks Pi, hasil server, token keluaran dan metadata sebelum jawaban digunakan. Peneliti dapat membandingkan teks prompt sesudah template diterapkan di dalam satu model. Jumlah token dari dua tokenizer berbeda tidak langsung sebanding.
5. [Replay](../../src/transfer/study.mts) menjalankan ulang keputusan atas respons yang dicatat. Ia memeriksa urutan, identitas, batas pemakaian, dan penilaian jawaban akhir. Waktu perangkat dan respons GPU tetap merupakan pengukuran asal. Checksum hanya mendeteksi perubahan relatif terhadap acuan yang dipercaya.

## Dasar dan batas keputusan

[Pairing Matters](https://arxiv.org/abs/2610.32131) memotivasi pemeriksaan interaksi model dengan strategi. Pemisahan keputusan yang bisa berubah mengikuti [Parnas, 1972](https://doi.org/10.1145/361598.361623). Batas penyedia memungkinkan penggantian tokenizer dan arsitektur tanpa menyalin logika retry. Biayanya berupa dua lapis validasi dan protokol yang sengaja sempit. Jalur lama tetap bisa dipakai untuk mereproduksi perbandingan v3.

Profil mengunci [LFM3](https://huggingface.co/LiquidAI/LFM3-1.7B) serta [Qwen Coder](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct). Qwen menjadi pemeriksaan tambahan dengan model lebih kecil dan keluarga berbeda. [Nanbeige INT4](https://huggingface.co/Nanbeige/Nanbeige4.3-3B-INT4) memerlukan dukungan kuantisasi tersendiri dan belum diukur. Tidak ada klaim portabilitas untuk seluruh model.

Jalur ini memerlukan decoder kausal yang dikenali Transformers terpasang, bobot tanpa kuantisasi, tokenizer serta template yang menerima dua peran, konteks minimal 4096, EOS dan GPU CUDA dengan ruang BF16 memadai. Mode greedy meminta thinking dimatikan. Respons atas parameter tersebut ditentukan oleh template masing-masing. Probe hanya menguji adanya teks. Layanan ini belum menguji akses alat, pengeditan repositori umum atau backend lain.

## Memeriksa dan memperluas

Jalankan `pixi run check` untuk kontrak Python, validasi adapter, uji strategi dan replay arsip. Tes respons sintetis hanya memeriksa kontrak. Ikuti [panduan live](../LIVE.id.md) untuk pengukuran GPU baru. Simpan profil tambahan di berkas terpisah. Jika model atau template tidak cocok, hentikan pengujian profil itu, simpan catatan kegagalan dan kembangkan kontrak terpisah dengan pengujian baru. Jangan mengganti profil atau rekaman dalam studi yang sudah dikunci.
