# V6 · Empat transisi numerik dari QuixBugs

## Alasan memilih tugas

[Lin dkk., SPLASH Companion 2017](https://doi.org/10.1145/3135932.3135941) memperkenalkan 40 program dengan kesalahan satu baris dalam versi Python dan Java. Kami memilih empat fungsi Python yang kesalahan lokalnya dapat dinyatakan menggunakan paling banyak dua bilangan. Pemilihan ini dilakukan sebelum mengamati hasil V6. Tidak ada akses ke pohon solusi acuan. Program tidak dipilih secara acak dari seluruh QuixBugs.

Tujuannya menguji bagaimana harness menghadapi kesalahan yang pernah diterbitkan sambil mempertahankan pembatasan keamanan. Model mendapat deskripsi transisi dan ekspresi awal dalam dialek aritmetika JavaScript. QuickJS menjalankan usulan model dengan pembatasan di [sandbox](../../src/sandbox.mts). Berkas Python asli hanya digunakan sebagai data asal. Model tidak mencari lokasi bug, mengedit proyek Python, atau menjalankan tes resmi QuixBugs. Hasil harus disebut **uji transisi yang diadaptasi dari empat program QuixBugs**.

## Asal dan makna transisi

Semua berkas berasal dari [QuixBugs pada revisi 4257f44](https://github.com/jkoppel/QuixBugs/tree/4257f44b0ff1181dedaedee6a447e133219fcebf/python_programs) dengan [lisensi MIT, James Koppel](../../data/v6/py/LICENSE). Berkas disalin tanpa perubahan. [Tes integritas](../../tests/v6-py.test.mts) memeriksa SHA-256 keempat sumber beserta lisensi sebelum rilis. Reproduksi dari arsip menggunakan salinan lokal.

| ID | Berkas asal | Bagian yang diuji | Risiko jika salah |
|---|---|---|---|
| py-search | [find_in_sorted.py](../../data/v6/py/find_in_sorted.py) | Batas bawah baru saat nilai target melebihi nilai indeks tengah x dan batas akhir eksklusif y | Pencarian pada satu elemen bisa mengulang keadaan yang sama |
| py-lis | [lis.py](../../data/v6/py/lis.py) | Pembaruan rekor panjang x setelah nilai baru memperpanjang subsekuens dengan panjang awalan y | Rekor turun walau subsekuens yang lebih panjang masih ada |
| py-root | [sqrt.py](../../data/v6/py/sqrt.py) | Besar residual untuk masukan x dan hampiran akar y sebelum membandingkannya dengan toleransi | Iterasi bisa terus berlangsung walau hampiran sudah benar |
| py-pack | [knapsack.py](../../data/v6/py/knapsack.py) | Kelayakan memasukkan barang berbobot x ke submasalah berkapasitas y, dinyatakan sebagai 0 atau 1 | Kondisi batas menolak barang yang sebenarnya muat |

Pada knapsack, syarat lama berupa perbandingan ketat. Kami menyatakannya dengan nilai selisih yang dibatasi antara 0 dan 1, setara pada bobot dan kapasitas bilangan bulat positif. Pada soal akar, untuk x ≥ 1 dan y positif, galat absolut terhadap akar sama dengan residual absolut dibagi jumlah y dan akar x. Karena pembagi minimal satu, residual yang tidak melebihi toleransi cukup menjamin batas galat pada domain ini. Rumus lain yang langsung memenuhi kontrak pendekatan akar tanpa menghitung residual berada di luar tugas lokal.

## Apa yang diverifikasi

[Ye dkk., Journal of Systems and Software 2021](https://doi.org/10.1016/j.jss.2020.110825) menemukan banyak patch yang lolos tes tetapi tidak benar secara umum saat meneliti QuixBugs. Setiap proyeksi di [py.mts](../../src/v6/py.mts) memisahkan tiga contoh pengembangan, tiga kasus validasi dan delapan kasus privat. Keempat belas pasangan masukan per soal berbeda. Regresi memeriksa bahwa ekspresi asli gagal, ekspresi rujukan lulus, dan ekspresi yang sengaja hanya cocok dengan enam contoh nonprivat ditolak. Rujukan tersebut hanya ada di kode tes.

Jalankan `pixi run --locked node --test tests/v6-py.test.mts` setelah instalasi dependensi. Tes tambahan membangkitkan jejak dari pencarian pada larik terurut, rekor subsekuens dengan pemrograman dinamis, iterasi Newton dan tabel knapsack yang dibandingkan dengan enumerasi semua subset. Jejak memeriksa proyeksi dengan ekspresi rujukan di QuickJS. Tes ini tidak menambah skor atau peluang revisi model.

## Batas dan tindakan bila gagal

Keempat sumber berada di satu repositori yang juga pernah dipakai untuk tugas lain pada studi sebelumnya. Kondisi batas knapsack beririsan secara matematis dengan soal ambang pada studi lama. Empat ID baru tidak menjamin empat keluarga independen maupun kebaruan bagi model. Tes numerik tidak membuktikan kebenaran seluruh program. Bila hash sumber atau pemeriksaan acuan gagal, hentikan interpretasi studi dan periksa perbedaannya. Perubahan kasus atau aturan memerlukan versi studi baru agar hasil lama tetap dapat diaudit.
