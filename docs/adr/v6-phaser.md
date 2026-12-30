# Uji integrasi tambahan di dalam fungsi JavaScript Phaser

Prosedur tambahan disusun 30 Desember 2026 WIB setelah pembekuan studi V6, tanpa membuka hasil inferensi untuk merancang kasus. Hasilnya terpisah dari skor utama. Tidak ada panggilan model, pengulangan tugas, perubahan kandidat, atau umpan balik ke agen. Biaya analisis tambahan berada di luar waktu penyelesaian tugas.

## Pertanyaan dan metode

Apakah ekspresi akhir tetap benar ketika masuk ke cabang fungsi yang menjadi asal soal? [BugsJS](https://ieeexplore.ieee.org/abstract/document/8730197) memotivasi pemeriksaan pada revisi yang rusak. [EvalPlus](https://arxiv.org/abs/2305.01210) memotivasi pemeriksaan masukan tambahan untuk mendeteksi jawaban yang hanya benar pada contoh tertentu. Penerapannya di sini mencakup empat fungsi dari satu proyek. Angka ini tidak identik dengan hasil benchmark kedua penelitian tersebut.

Setiap [berkas asal](v6-js.md) harus cocok dengan SHA-256 yang ditetapkan di [adaptor](../../src/v6/phaser.mts). Fungsi yang dicari harus memiliki tepat satu lokasi penggantian. Perubahan dilakukan dalam memori dan menyisipkan pemanggilan fungsi aritmetika calon jawaban. Setiap skenario berjalan dalam konteks QuickJS WebAssembly baru dengan batas memori 2 MiB, stack 128 KiB dan pemeriksaan interupsi 100 ms. Pemeriksaan interupsi bersifat kooperatif. Tidak ada objek Node, akses mesin host, sistem berkas atau jaringan yang diberikan kepada ekspresi kandidat. Fungsi bernama `require` di dalam VM hanya mengembalikan implementasi minimal untuk tiga dependensi yang dikenal.

| Fungsi | Cakupan uji tambahan | Batas interpretasi |
|---|---|---|
| GetCenter | Pusat horizontal, objek keluaran baru dan objek yang dipakai kembali, hasil vertikal saat tepi atas nol | Kesalahan koordinat vertikal untuk tepi atas lain tidak diperbaiki. |
| FitOutside | Ukuran, rasio, identitas objek dan posisi saat sumber di titik asal. Dua uji regresi memakai cabang lebar yang tidak disentuh. | Sumber selalu setinggi satu. Posisi sumber yang bergeser tidak dinilai. |
| FromPercent | Nilai rentang saat kemajuan 3/8, termasuk dua regresi dengan batas bawah nol | Adaptor mengikat kemajuan 3/8 sesuai definisi soal. Ekspresi tersebut tidak memulihkan fungsi umum untuk persentase lain. |
| Wrap | Batas atas, interior dan kasus di luar rentang. Jarak dihitung terhadap tiga asal trek yang berbeda. Dua uji memeriksa cabang modulo asli. | Bilangan bulat dengan panjang trek positif. |

Setiap soal memiliki delapan skenario tambahan di luar contoh publik, kasus validasi dan kasus privat utama. Beberapa skenario memanggil fungsi lebih dari sekali untuk memeriksa sifat tambahan. Bidang `tests` menghitung skenario yang dicoba hingga kegagalan pertama, termasuk yang gagal. Ekspresi ditolak pada tahap format sebelum memasuki VM jika melanggar kontrak penguji. Untuk ekspresi yang memasuki VM, kesalahan eksekusi dan hasil yang salah dibedakan. Kerusakan berkas sumber atau identitas soal asing menghentikan analisis. Lulus hanya berarti seluruh skenario tambahan untuk lingkup tersebut lolos. Ini belum membuktikan sebuah patch bisa langsung diterima proyek Phaser.

## Reproduksi

```sh
pixi run --locked node --test tests/v6-phaser.test.mts
```

[Tes regresi](../../tests/v6-phaser.test.mts) memeriksa keempat ekspresi rusak dan rujukan, penolakan format asing, serta satu contoh sengaja dibatasi pada domain sempit. Contoh tersebut lulus semua masukan resmi tetapi gagal pada kasus pusat horizontal yang lebih besar. Contoh buatan dipakai hanya untuk menguji pemeriksa. Untuk menonaktifkan diagnostik ini, keluarkan tahap integrasi dari analisis tambahan tanpa mengubah penguji utama atau menjalankan model lagi.
