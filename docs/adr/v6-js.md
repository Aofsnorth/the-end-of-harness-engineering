# Empat kesalahan historis JavaScript dari Phaser

30 Desember 2026 WIB. Keempat tugas memakai cuplikan fungsi pada revisi induk tepat sebelum suatu perbaikan di [Phaser](https://github.com/phaserjs/phaser). Tidak ada bug sisipan. Pemilihan sengaja dibatasi pada perhitungan numerik dengan dua masukan yang dapat dinyatakan dalam tata bahasa penguji TEOHE. Semua tugas berasal dari satu proyek. Anggap hasilnya sebagai studi empat proyeksi perilaku, dengan kemungkinan ketergantungan antarsoal.

| Soal | Bug dan perbaikan penerbit | Bagian perilaku yang diperiksa |
|---|---|---|
| `js-center` | [GetCenter](https://github.com/phaserjs/phaser/commit/44a29197748d7c7714452c1182b341216815bb7b) | Komponen horizontal pusat persegi panjang dengan tepi kiri x dan kanan y. Output berupa objek diproyeksikan ke satu koordinat. |
| `js-fit` | [FitOutside](https://github.com/phaserjs/phaser/commit/e342480ca49de5b1190400ded8af07c5a2e8fa11) | Tinggi hasil penskalaan untuk sumber berukuran x × 1 dan rasio target y. Syarat x ≥ y memastikan cabang yang salah dijalankan. Perubahan posisi pada commit yang sama tidak diuji. |
| `js-progress` | [FromPercent](https://github.com/phaserjs/phaser/commit/cbf3957a33a36a85abd5f8ab5eab911a7949b447) | Koordinat pada fraksi tetap 3/8 dalam rentang dari x ke y. Rentang boleh berawal di posisi negatif. |
| `js-wrap` | [Wrap](https://github.com/phaserjs/phaser/commit/b4849cf4f11540f92d7cca212d16a458ac1a39f4) | Perilaku tepat pada batas atas putaran. Rentang dimulai dari nol dengan batas eksklusif y. Masukan x dibatasi dari nol hingga y termasuk kedua ujung agar cabang pengembalian dini dapat diuji. |

## Alasan dan bukti

[BugsJS, ICST 2019](https://ieeexplore.ieee.org/abstract/document/8730197) memasangkan kesalahan JavaScript dengan revisi dan tes yang bisa dijalankan ulang. Kami mengadaptasi prinsip penelusuran asal dan verifikasi dinamis. Soal ini dibuat sendiri dan tidak termasuk himpunan resmi BugsJS. Kami memeriksa perubahan penerbit untuk memahami kontrak. Pemanggilan model hanya menerima soal dan fungsi rusak versi terbatas. Nama fungsi sumber, berkas acuan, masukan privat dan perbaikan penerbit tidak disisipkan ke prompt.

Setiap soal memiliki 3 contoh publik, 3 kasus validasi dan 8 kasus privat, dengan pasangan masukan yang saling lepas dalam soal. Bilangan pecahan dapat direpresentasikan tepat dalam biner. [Tes](../../tests/v6-js.test.mts) memeriksa sidik jari, menjalankan cuplikan JS rusak di QuickJS tanpa jaringan atau akses ke mesin host, lalu mencocokkan seluruh 56 keluaran dengan proyeksi rusak. Adaptor tes menyediakan kontrak minimal untuk pembatasan nilai, rasio dimensi, titik dan perubahan ukuran objek. Ini bukan eksekusi penuh proyek Phaser. Fungsi rujukan pada berkas tes harus lulus semua contoh dan setiap fungsi awal harus gagal pada tiap bagian masukan. Jika sidik jari atau kesetaraan proyeksi gagal, batalkan pengukuran dan tinjau ulang sumber sebelum menyusun studi baru.

```sh
pixi run --locked node --test tests/v6-js.test.mts
```

## Asal dan lisensi

[Indeks sumber](../../data/v6/js/sources.json) mencatat URL revisi tetap, SHA-256 unduhan dan SHA-256 salinan lokal. Normalisasi hanya menggunakan LF, menghapus spasi akhir baris, dan memakai satu akhir baris di ujung berkas. Revisi yang memakai lisensi identik berbagi satu salinan. Hak cipta Richard Davey, Photon Storm Ltd., masing-masing menurut [MIT 2018](../../data/v6/js/license.txt) dan [MIT 2020](../../data/v6/js/LICENSE.md). Pemberitahuan hak cipta tambahan dipertahankan sesuai berkas sumber.

Tugas ini tidak mengukur pencarian lokasi bug, penyuntingan beberapa berkas, perbaikan penuh repositori, atau generalisasi ke proyek lain. Riwayat terbuka juga dapat pernah terlihat selama pelatihan model.
