# Mengukur kapasitas GPU secara terpisah

[English](batch.md) · Bahasa Indonesia

## Keputusan E2

Pengukuran tanggal 30 Desember 2026 menggunakan model, bobot BF16, tokenizer, template dan batas keluaran yang sama dengan pilot. [NVIDIA, definisi metrik inferensi](https://docs.nvidia.com/nim/benchmarking/llm/metrics) menjelaskan pentingnya titik mulai, titik selesai, dan pembilang pada metrik token. [HarnessTax](https://arxiv.org/html/2612.05657v1) menjadi alasan memisahkan biaya saat menjalankan agent dari biaya komputasi model saja.

Di sini satu pemanggilan Transformers menerima matriks dengan 1, 2 atau 4 salinan prompt yang sama. Tujuannya mengukur seberapa banyak teks yang bisa diproses bersama. Setiap baris meminta XML alat lookup untuk judul Dune. Model harus melewati probe format sebelum pengukuran. Program tidak mengeksekusi alat. Penggunaan satu prompt menahan variasi panjang dan isi, tetapi membatasi generalisasi ke beban interaktif. Server HTTP pilot tetap melayani satu permintaan dalam satu waktu. Nilai concurrency di header engine merujuk pada server itu. Kolom width tiap pengukuran menunjukkan ukuran batch fisik.

Urutan pemanasan adalah 1, 2, 4. Tiga blok tercatat memakai urutan 1–2–4, 2–4–1 dan 4–1–2. Setiap ukuran menempati posisi pertama, kedua dan terakhir sekali. Seluruh pemanasan tersimpan dan dikecualikan dari statistik. Tiga pengulangan terlalu sedikit untuk klaim stabilitas. Implementasi konvolusi yang terpakai adalah jalur referensi PyTorch, sesuai peringatan saat eksekusi.

## Perhitungan yang bisa diperiksa

- TTFT adalah median waktu dari awal tokenisasi sampai callback pertama untuk ID token keluaran di CPU. Ini pengukuran internal. Waktu antrean HTTP, pembentukan template, pembacaan bobot dan dekode string tidak dihitung.
- Laju agregat membagi jumlah token keluaran semua baris, termasuk EOS, dengan jumlah durasi batch. Durasi dimulai sebelum tokenisasi dan berakhir setelah sinkronisasi CUDA dan salinan hasil ke CPU.
- Laju dekode rata-rata per aliran membagi jumlah token setelah token pertama dengan jumlah detik dekode dikalikan ukuran batch. Bila satu baris selesai lebih awal, sisa waktu bersama tetap dihitung. Padding setelah EOS dikeluarkan.
- Puncak memori adalah alokasi tensor PyTorch tertinggi. Ini tidak mencakup seluruh memori yang dipakai sistem operasi.

Contoh dari arsip, tiga batch berukuran empat menghasilkan 216 token dalam 3,973519 detik, sekitar 54,36 token per detik secara agregat. Laju dekode per aliran sekitar 13,87 token per detik. Angka pertama relevan bagi kapasitas bersama. Angka kedua membantu menjawab berapa lama satu pengguna menunggu teks. Keduanya tidak mengukur waktu hingga perbaikan kode lulus tes.

## Verifikasi dan batas

`live/batch.py` menyimpan ID token, teks, waktu, urutan dan identitas mesin. `src/batch.mts` menghitung ulang XML sah dari teks dan memeriksa EOS, jadwal, panjang, checksum dan waktu. Uji negatif ada di `tests/batch.test.mts`. Analisis offline tidak memuat tokenizer untuk menerjemahkan ulang ID. Perbandingan backend, trafik berbeda panjang, continuous batching dan replikasi lintas GPU belum dijalankan.
