# Uji pengaruh instruksi terpilih

[English](matched.md) · Bahasa Indonesia

Rancangan pengembangan ditulis pada 30 Desember 2026 WIB sebelum pengukuran `matched-lfm3`. Pemilihan tiga soal dan tata bahasa instruksi sudah dipengaruhi pilot. Uji ini bersifat eksploratif. Tidak ada pendaftaran eksternal atau akses ke set akhir.

## Pertanyaan dan kontrol

[Wang dkk., bagian 3 dan 4](https://arxiv.org/html/2607.12227v4) memisahkan manfaat perubahan harness dari tambahan komputasi saat pengujian. Pada pilot pertama, strategi berbeda pada lebih dari satu hal. Untuk mengukur satu pengaruh, dua kondisi memanggil pekerja, pemilih dan pekerja lagi. Keduanya menguji usulan, memberi pekerja jawaban pertama dan hasil tes pengembangan yang sama bila jawabannya sama, serta menerima revisi hanya jika usulan sah dan hasil pengembangan berubah dari gagal menjadi lulus.

- `templatePlain` meneruskan instruksi terpilih hanya ketika jawaban awal gagal dan pemilih mengirim satu digit sah.
- `shadowPlain` memanggil pemilih yang sama dan mencatat keputusan. Pengendali menahan instruksi itu dari pekerja. Biaya pemilihan tetap dihitung. Kontrol ini mengukur efek memakai instruksi, bukan efisiensi strategi termurah.
- `retryPlain` memberi kesempatan revisi dan umpan balik yang sama tanpa pemilih. Biayanya dua panggilan. Ia dapat menggunakan revisi yang berhasil tanpa validasi kebijakan. Perbandingan ini mengukur biaya total praktis.

Semua memakai Pi tanpa ekstensi, LFM3-1.7B BF16, greedy, konteks 4096, keluaran maksimum 96 per panggilan dan penguji pilot tetap. Dua blok masing-masing mengacak seluruh kombinasi tiga jalur dan tiga soal pengembangan menggunakan seed 1729. Total 18 percobaan terjadwal dan sampai 48 panggilan. Tidak mengganti percobaan gagal.

## Ukuran

Hitung selisih proporsi lulus tes privat per tugas antara template dan shadow, kemudian rata-ratakan ketiga selisih. Laporkan jumlah pasangan yang benar-benar menerima instruksi berbeda dan apakah prompt awal, usulan dan umpan balik sama. Bila kalimat tambahan tidak pernah terkirim, selisih skor tidak dapat menguji efeknya. Jumlah panggilan bisa sama saat jumlah token dan waktu berbeda. Dua ulangan greedy memeriksa kestabilan, tanpa klaim signifikansi.

```powershell
pixi run live matched-lfm3 2 retryPlain,shadowPlain,templatePlain stock,sheets,cycle 31804
```
