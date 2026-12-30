# Analisis tambahan untuk batas waktu dan token

Dirumuskan 30 Desember 2026 WIB setelah peluncuran LFM3, sebelum pembukaan skor kedua model. Ini diagnostik eksploratif di luar protokol utama. Tidak mengubah kebijakan, anggaran GPU, tugas, evaluator atau aturan keputusan yang sudah dibekukan.

[AI Agents That Matter](https://arxiv.org/abs/2407.01502) memotivasi pembacaan kualitas dan biaya secara bersamaan. [BATS](https://arxiv.org/html/2511.17006v2) membedakan kemampuan merencanakan berdasarkan sisa anggaran dari sekadar penegakan kuota. Di sini kita hanya menyaring hasil akhir yang telah diserahkan. Pengukuran ini tidak menguji perilaku model jika sejak awal diberi batas yang berbeda.

Untuk setiap pasangan metode dan model, hitung berapa dari 12 soal yang **lulus dan diserahkan** di bawah kedua batas berikut secara inklusif.

| Skenario per soal | Durasi maksimum | Total input dan output maksimum |
|---|---:|---:|
| Singkat | 10 detik | 512 token |
| Sedang | 30 detik | 1.024 token |
| Penuh | 180 detik | 16.384 token |

Dua skenario pertama adalah ilustrasi yang dipilih untuk demo, tanpa klaim ambang yang optimal atau mewakili produksi. Skenario penuh harus mengembalikan seluruh keberhasilan. Galat, pemakaian tak terukur, jawaban gagal dan respons yang terlambat bernilai nol. Hitung setiap penyelesaian satu kali, walau beberapa draf sempat diperiksa. Durasi adalah waktu sampai pemeriksaan akhir termasuk semua revisi. Tidak ada pembatalan dini, estimasi rupiah, penggantian jawaban akhir dengan draf sebelumnya atau inferensi tambahan. Penyaringan tidak memberi tahu berapa lama perangkat akan bekerja jika dibatalkan lebih awal.
