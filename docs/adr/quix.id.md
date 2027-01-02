# Port tugas maximum subarray

[English](quix.md) · Bahasa Indonesia

Masukan dari [QuixBugs](https://github.com/jkoppel/QuixBugs/blob/4257f44b0ff1181dedaedee6a447e133219fcebf/python_programs/max_sublist_sum.py), hak cipta James Koppel, disertakan bersama [lisensi MIT](../../data/quix/LICENSE). Pengambilan hanya mengakses berkas yang rusak dan lisensi. Skrip memeriksa hash keduanya. Tidak ada pengambilan pohon jawaban acuan.

Pada setiap posisi dalam larik, x harus menyatakan jumlah terbesar dari seluruh suffix hingga posisi tersebut, termasuk suffix kosong. Versi awal terus menambah nilai baru dan membawa kerugian lama ke langkah berikutnya. Tantangan lokal hanya mengganti ekspresi pembaruan x. Kode JS tetap mengendalikan perulangan dan maksimum keseluruhan. Kasus privat dibuat dengan menghitung setiap suffix secara eksplisit. Jika setiap transisi menghasilkan nilai yang sama dengan perhitungan terpisah dari awal, maka seluruh urutan keadaan sesuai untuk masukan itu.

```sh
pixi run node cli.mts quix check
pixi run node --test tests/quix.test.mts
pixi run node cli.mts quix replay data/raw/quix-lfm3.jsonl
```

Perintah `quix fetch` hanya mengambil dua berkas yang hilang dan menolak checksum tidak cocok. Perintah `quix live NAMA` membutuhkan server lokal. Tes meliputi kondisi awal merah, perbaikan tepercaya dua kali, overfit dan penolakan manipulasi skor. Pemilihan port mengorbankan kesetiaan tugas Python lengkap demi isolasi satu ekspresi. Hasil ini tidak dapat dinyatakan sebagai skor resmi QuixBugs. Studi [Ye dkk.](https://arxiv.org/pdf/1805.03454) menunjukkan risiko patch yang lolos tes tetapi tidak benar secara umum. Untuk memperluas lingkup diperlukan sandbox per repositori dan pemisahan data jauh lebih ketat.
