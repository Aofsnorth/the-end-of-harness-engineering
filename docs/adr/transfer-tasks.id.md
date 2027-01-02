# Soal baru untuk perbandingan dengan retry

[English](transfer-tasks.md) · Bahasa Indonesia

## Keputusan 30 Desember 2026 WIB

Hasil pengujian sebelumnya sudah diketahui saat menyusun strategi berikutnya. Kami memisahkan 12 soal baru ke dalam 12 keluarga tugas dengan nama dan tujuan berbeda dari latihan, pilot dan konfirmasi terdahulu. Seluruh soal dibuat dengan bantuan AI sebelum inferensi pada set ini. Pemilihan didasarkan pada variasi operasi, komposisi rumus dan batas domain. Tidak ada penyaringan soal berdasarkan kinerja strategi atau model. Untuk evaluasi, masukkan seluruh soal dan pertahankan setiap kegagalan.

[Dwork dkk.](https://arxiv.org/abs/1506.02629) membahas risiko penyesuaian metode terhadap set uji yang berulang kali dibuka. [Wang dkk.](https://arxiv.org/abs/2607.12227) memotivasi pemisahan tugas dan pembanding revisi dengan jatah inferensi serta umpan balik sebanding. Setelah hasil dibuka, gunakan set lain untuk menguji versi yang dikembangkan dari hasil ini.

## Pemisahan penguji

Setiap soal memiliki fungsi awal yang gagal pada contoh publik, tiga contoh publik dan delapan kasus privat dengan pasangan masukan berbeda. Format prompt mengikuti studi awal. Strategi hanya memperoleh deskripsi melalui `exposed` serta umpan balik publik melalui pengendali. `gradeTransfer` memeriksa identitas tugas, lalu memanggil sandbox yang sama untuk seluruh sebelas kasus. Penguji hanya mengembalikan nilai boolean pada tugas sah. Solusi acuan disimpan dalam tes regresi di luar jalur inferensi.

[Liu dkk. dalam EvalPlus](https://arxiv.org/abs/2305.01210) menjelaskan bagaimana cakupan pengujian memengaruhi kesimpulan tentang kode hasil generasi. Pilihan kami memperluas pemeriksaan dengan kasus batas dan nilai di luar contoh publik sambil menjaga beban pemeriksaan tetap kecil. Untuk menjaga perbandingan numerik eksak, hasil pecahan pada kasus yang dipilih dapat direpresentasikan tepat dalam bilangan biner. Pendekatan ini belum mencakup pengujian otomatis skala EvalPlus.

## Bukti dan batas

Perintah `pixi run node --test tests/transfer-problems.test.mts` meluluskan ketiga tes sebelum inferensi. Seluruh fungsi awal gagal pemeriksaan publik dan setiap solusi acuan lulus dua kali. Untuk setiap soal, tes juga menambahkan suku yang bernilai nol hanya pada nilai x dalam contoh publik. Seluruh 12 jawaban buatan tersebut lulus contoh publik lalu gagal pada kasus privat. Pengujian itu mengukur perilaku penguji. Skor kemampuan model berasal dari percobaan terpisah.

| Berkas | SHA-256 sebelum inferensi |
|---|---|
| `src/transfer/problems.mts` | `c5d590ef47e3ff02f537f45207804892444682f89432578ca7f16e0d0b20ebdc` |
| `src/transfer/grade.mts` | `5d322952333a8a72aaec64e82353d651982b5ce8142a98123486f7d02b3e8c40` |
| `tests/transfer-problems.test.mts` | `3952bb0b4b0594865abbedc43613f88864448d77dd09e9f45c75f92c2d679e2a` |

Nama keluarga berbeda tidak menjamin independensi statistik. Tugas berbagi bahasa dan bentuk fungsi yang sama. Sebelas kasus belum membuktikan kebenaran pada seluruh domain. Berkas privat dapat dibaca setelah publikasi untuk audit sehingga pemisahan hanya berlaku bagi pekerja selama pengukuran. Tidak ada penilaian pihak ketiga. Bila ada kesalahan soal atau perbedaan hash, simpan rekaman, tangguhkan kesimpulan dan terapkan koreksi dalam versi baru dengan seluruh pembanding.
