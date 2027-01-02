# Pemulihan rekaman eksperimen dari revisi tetap

[English](archived-inputs.md) · Bahasa Indonesia

Keputusan 30 Desember 2026 WIB. Satu reproduksi analisis membutuhkan 26 rekaman JSONL dan 26 berkas pendamping SHA-256. Seluruh masukan tersebut berjumlah 7.768.933 bita. Revisi [d7fef4e](https://github.com/Aofsnorth/the-end-of-harness-engineering/tree/d7fef4ee2d8a922180559a370428537602e2aaae12eea5f7307ca16d9e2bdf53/data) sudah memuat rekaman tersebut. Mengacu ke revisi lengkap mempertahankan jejak sumber sekalipun cabang utama berubah.

## Alasan dan cakupan

[Panduan pengelolaan data Khan Lab](https://khanlab.bio/cbio7501-f26/pages/03-data-management.html) menganjurkan sumber eksplisit, verifikasi checksum dan masukan hanya-baca. [Prinsip FAIR](https://doi.org/10.1038/sdata.2016.18) menekankan asal data yang dapat ditelusuri dan metadata yang memungkinkan pemakaian ulang. Karena itu [manifest](../../metadata/raw-sha256.json) menyimpan repositori, revisi, lokasi, panjang dan digest setiap berkas. [Skrip pemulihan](../../scripts/fetch_data.py) memeriksa data tanpa mengubah penguji maupun skor.

| Direktori | Log | Isi |
|---|---:|---|
| `data/raw` | 19 | Pilot, pembelajaran, kontrol, konfirmasi dan transfer |
| `data/supplement` | 3 | Eksperimen Nanbeige serta perbandingan CLI |
| `data/fresh` | 2 | Eksperimen V5 |
| `data/v6` | 2 | Eksperimen V6 |

Untuk setiap log terdapat satu berkas pendamping. Nama masukan mengacu pada lokasi yang diharapkan rencana dan katalog eksperimen yang telah dibekukan. Keluaran baru tetap terpisah di `logs/`. Tidak diperlukan bobot model untuk memulihkan rekaman.

## Langkah dan risiko

1. Periksa daftar nama, digest log dan pasangan checksum. Tolak jalur yang dialihkan, tautan keras dan data lama yang berubah, termasuk apabila bagian lain dari masukan masih belum tersedia.
2. Jika semua berkas sudah cocok, gunakan berkas itu langsung. Jika ada yang kurang, coba `git archive` untuk revisi yang dipatok dari objek lokal. Clone dangkal atau distribusi tanpa Git dapat mengambil ZIP revisi yang sama dari HTTPS GitHub Codeload. Tidak perlu kredensial. Opsi `--offline` menolak unduhan.
3. Periksa seluruh entri yang dibutuhkan sebelum menulis satu pun. Hanya baca nama yang tercantum pada manifest. Jangan mengekstrak pohon sumber atau mengeksekusi apa pun dari ZIP. Setiap berkas baru dibuka secara eksklusif. Setelah verifikasi akhir, nonaktifkan izin tulis pada masukan. Opsi `--verify-only` memeriksa berkas yang sudah ada tanpa mengubah izin.
4. Jika checksum salah, hentikan proses. Selidiki dan pertahankan salinan bermasalah di lokasi terpisah sebelum meminta unduhan ulang. Untuk membatalkan pemulihan, gunakan kembali paket sumber yang telah diverifikasi di direktori baru. Jangan menimpa jejak eksperimen.

SHA-256 memeriksa konsistensi terhadap manifest. Keaslian bukti tetap bergantung pada kepercayaan terhadap revisi dan asal rekaman. Revisi lama masih berada dalam sejarah Git. Rekaman yang tersedia lewat GitHub dapat hilang apabila repositori tidak lagi tersedia. Bit hanya-baca membantu mencegah suntingan yang tidak disengaja. Pemilik berkas tetap dapat mengubah izin. Pembatasan ini membuat verifikasi ulang penting setiap kali data dibaca.

## Pembuktian

Dari akar proyek sesudah instalasi Pixi, jalankan perintah berikut.

```sh
pixi run --locked python scripts/fetch_data.py
pixi run --locked python scripts/fetch_data.py --verify-only
pixi run --locked python -B -m unittest discover -s tests -p test_fetch_data.py
```

Pada Windows, dua direktori kosong digunakan untuk memeriksa jalur independen. Unduhan HTTPS tanpa Git dan pembacaan lokal dari clone dengan objek Git tanpa checkout keduanya menghasilkan 52 berkas identik bita demi bita, tanpa izin tulis. Penggunaan ulang luring berhasil di kedua direktori. [Tes otomatis](../../tests/test_fetch_data.py) menggunakan masukan buatan untuk memeriksa penolakan kerusakan tanpa inferensi model.
