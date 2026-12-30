# Mengukur tambahan manfaat atas retry

Protokol lokal 30 Desember 2026 WIB sebelum pengukuran set baru. Kode, hash penguji, matriks, dua profil dan seed tersimpan dalam `data/transfer-plan.json`. Ini eksperimen perbaikan program berbantuan model yang memakai aturan pencarian buatan peneliti. Tidak ada optimisasi bobot. Pengujian privat tidak tersedia bagi strategi.

## Pertanyaan dan prioritas

Apakah TEOHE v4 menyelesaikan lebih banyak soal daripada retry pada 12 soal ekspresi JavaScript yang baru? Ukur tiap model secara terpisah. Perbedaan proporsi positif berarti menang dalam sampel, nol seri dan negatif kalah. Laporkan ketiga perbandingan yang telah ditentukan. Jangan memilih satu model atau satu run terbaik. Uji ini tidak membuktikan keunggulan universal dan tidak menilai seluruh arsitektur TEOHE. Nama v4 merujuk pada varian strategi dalam rilis lokal.

- LFM3-1.7B menjadi model utama yang telah dipakai sejak pilot. Qwen2.5-Coder-0.5B-Instruct menjadi pemeriksaan transfer pada tokenizer, arsitektur dan template lain. Qwen adalah tambahan terpisah. Pengukuran Nanbeige INT4 belum tersedia.
- Semua jalur model menggunakan Pi tanpa alat, Transformers BF16, greedy, 4096 konteks, 96 token keluaran, satu permintaan aktif, paling banyak empat panggilan, 16384 token dan 180 detik per percobaan. Waktu termasuk inspeksi publik, pembuatan kandidat dan pengujian akhir. Waktu pemuatan model di luar percobaan. Uji teks awal hanya memeriksa layanan menghasilkan teks.
- Acak 48 kombinasi setiap model dengan Fisher-Yates seed 1729. Tiap pasangan tugas dan metode diukur sekali. Jadwal identik lintas model. Jalankan LFM3 lalu Qwen, satu model aktif per GPU. Tidak menghentikan pengukuran setelah mencapai sasaran. Semua galat dilaporkan sebagai gagal. Soal disusun terpisah, lihat [kriteria pemilihan soal](transfer-tasks.md).

## Metode

1. `retry4` memakai fungsi yang sama dengan baseline sebelumnya. Jawaban yang lulus contoh publik menghentikan permintaan. Bila gagal, permintaan berikutnya berisi soal, jawaban terakhir dan hasil pengembangan. Setelah kegagalan keempat, jawaban awal dikembalikan.
2. `formatRetry` menambahkan batas format deterministik. Jika respons mentah gagal, ambil ekspresi awal sebelum pemisah yang ditentukan di kode. Hilangkan pembungkus kode dan kata return di awal bila ada. Jangan memilih sembarang baris berdasarkan hasil tes. Jika hasil pemformatan gagal, prompt revisi tetap memakai teks dan umpan balik mentah. Seluruh keluaran asli disimpan.
3. `teohe4` menjalankan mekanisme kedua. Hanya setelah seluruh respons gagal, uji perubahan satu langkah dari draf pekerja dan ekspresi awal soal secara bergiliran. Operasi meliputi perubahan operator, variabel, fungsi pembulatan, batas satu satuan serta nilai absolut. Kandidat pertama yang lulus contoh publik diajukan ke penguji independen tanpa umpan balik privat. Tidak ada tabel jawaban, percabangan berdasarkan nama tugas, atau pemilihan model dalam strategi.
4. `searchOnly` menerapkan pencarian yang sama hanya pada kode awal, tanpa model. Ini pembanding untuk memeriksa kontribusi aturan yang dirancang manusia. Hasilnya dilaporkan terpisah dan tidak dihitung sebagai panggilan model. Eksekusi diulang pada kedua jadwal untuk mengukur waktu dan konsistensi.

Semua metode memiliki batas 64 pemeriksaan pengembangan per soal, termasuk hingga 56 mutasi unik. Jumlah pemeriksaan aktual dapat berbeda. Pemeriksaan fungsi awal dan penilaian akhir sama bagi semua metode, di luar 64 langkah. Tidak ada penggantian penilai pada eksperimen lama. Varian baru membentuk patch sebelum penilaian, sehingga hasilnya mengukur sistem lengkap. Peningkatan bisa timbul dari pemformatan atau pencarian lokal. Kontrol kedua dan keempat memisahkan kedua faktor itu. Kode yang lulus tes publik dapat tetap salah pada kasus privat.

## Sumber dan analisis

[Synthesize, Execute and Debug](https://arxiv.org/abs/2007.08095) mengilhami urutan menghasilkan kode, menguji dan memperbaiki. Penelitian ini memakai operasi tetap tanpa pelatihan jaringan perbaikan. [Smith dkk.](https://squareslab.github.io/materials/SmithOverfitting2015.pdf) mendukung tes terpisah untuk memeriksa overfit. [Wang dkk.](https://arxiv.org/html/2607.12227v4) menjadi dasar kontrol revisi dan pemisahan contoh pengembangan. [Pairing Matters](https://arxiv.org/abs/2610.32131) menjadi alasan mengukur interaksi strategi dan model.

Perbandingan utama adalah v4 terhadap retry. Perbandingan tambahan adalah v4 terhadap retry dengan pemformatan dan pencarian tanpa model. Laporkan selisih proporsi per soal, pasangan menang, seri dan kalah, bootstrap 95% dengan 10000 sampel per tugas dan uji eksak McNemar dua sisi eksploratif per model. Jika semua selisih sama, interval bootstrap tidak ditampilkan. Tampilkan biaya waktu, token termasuk kegagalan, jumlah tes publik dan peran tempat jawaban ditemukan. Jangan memperlakukan dua model pada soal sama sebagai 24 keluarga independen. Protokol ini tidak mencakup pembuktian noninferioritas D4, perbaikan repositori bebas atau generalisasi ke seluruh model.
