# Protokol perbandingan dengan Pi

Disusun 30 Desember 2026 WIB sebelum menjalankan 12 soal konfirmasi. Dokumen ini, identitas tugas, hash implementasi, urutan dan batas anggaran dikunci di `data/confirmation-plan.json`. Ini pencatatan lokal tanpa cap waktu pihak ketiga. Eksperimen terbatas pada ekspresi JavaScript. Tidak ada klaim hasil SWE-bench atau noninferioritas populasi.

## Keputusan sebelum pengukuran

1. Pertanyaan utama adalah apakah proporsi lulus TEOHE v3 mencapai atau melampaui Pi **dalam sampel** pada model yang sama. Selisih nol berarti seri pada sampel. Selisih positif berarti lebih banyak tugas terselesaikan. Tampilkan pula kerugian pada tugas individual. Ukuran sekunder adalah selisih terhadap retry bersyarat. Tidak menukar ukuran utama dengan ukuran sekunder setelah hasil keluar.
2. Gunakan tepat satu putaran greedy, 12 keluarga baru dikalikan tiga strategi, dengan pengacakan Fisher-Yates seed 1729. Semua kesalahan dan timeout dihitung sebagai gagal. Jangan menghentikan jadwal saat mencapai target. Setelah dibuka, set ini menjadi data historis bagi pengembangan selanjutnya. Konfirmasi versi baru membutuhkan set lain. [Dwork dkk.](https://arxiv.org/abs/1506.02629) membahas risiko menyesuaikan metode terhadap hasil set uji yang dipakai berulang.
3. Semua memakai LFM3-1.7B BF16, Transformers lokal, Pi 1.12.0, tanpa ekstensi, tanpa alat, konteks 4096, maksimum 96 token keluaran per panggilan. Tiap strategi memperoleh plafon empat permintaan, 16384 token dan 180 detik per tugas, termasuk waktu verifikasi. Setiap giliran merupakan inferensi terpisah. Bandingkan template efektif dan teks jawaban pertama di ketiga jalur termasuk hasil yang berbeda. Catat kesamaan prompt revisi pertama bila diperlukan.
4. Terapkan [protokol soal](confirmation-tasks.md) menggunakan penilaian yang sama bagi ketiga peserta. Penguji privat tetap di luar strategi. Penguji pilot awal dan prompt untuk tugas lama tidak berubah. Semua respons pekerja dinilai sebagai teks utuh setelah trim standar Pi. Tidak ada pengambilan substring atau perbaikan jawaban oleh peneliti.

## Strategi dan biaya

- `pi` memakai satu respons sesuai baseline proyek. Batas empat panggilan tidak mengubah perilaku standar yang diuji. Hasil berlaku pada konfigurasi Pi tanpa alat dalam proyek ini.
- `retry4Plain` meminta revisi setelah tes publik gagal, hingga empat respons pekerja. Berhenti ketika lulus. Setiap revisi menerima tugas, draf terakhir dan umpan baliknya.
- `teohe3Plain` mempertahankan respons awal yang sudah lulus. Bila gagal, berikan revisi pertama yang sama seperti kontrol retry. Setelah dua kegagalan, pemilih menerima umpan balik dan contoh cara mengklasifikasikan kesalahan. Digit sah memilih satu kebijakan terbatas. Pengendali memeriksa kedua cabang perubahan dalam QuickJS. Pekerja keempat menulis ekspresi baru. Pada usulan tidak sah, pengendali menggunakan instruksi tetap untuk kesalahan format atau revisi standar untuk kesalahan lain. Pemulihan ini dilaporkan terpisah dari manfaat pemilih. Ketika tes publik tetap gagal, kembalikan jawaban pertama. State direset untuk setiap tugas.

Pengaturan ini mengadaptasi pemisahan pengendali dan perubahan kebijakan dari [Exo](https://arxiv.org/html/2611.00463v1). Pemilihan instruksi terbatas belum mencakup perubahan program bebas. [Wang dkk.](https://arxiv.org/html/2607.12227v4) memotivasi kontrol revisi di bawah plafon yang sama. Jumlah panggilan aktual dan biaya berbeda. Efek pilihan instruksi tidak bisa dipisahkan sepenuhnya dari perbedaan penggunaan kesempatan terakhir.

## Analisis

Utamakan proporsi lulus seluruh tes publik dan privat per tugas. Tampilkan pasangan menang, seri dan kalah. Laporkan interval bootstrap deskriptif 95% dengan 10000 resampling per tugas menggunakan seed 1729 serta uji McNemar eksak dua sisi pada pasangan tidak seri sebagai diagnostik eksploratif. Tampilkan NA bila informasi tidak cukup. [Fagerland dkk.](https://pubmed.ncbi.nlm.nih.gov/23848987/) membahas konservatisme metode eksak. Soal dirancang secara sengaja dan jumlahnya kecil. Tidak ada klaim signifikansi, kesetaraan populasi atau keputusan akhir D4. Periksa panggilan, waktu, token termasuk kegagalan per keberhasilan dan tahap asal jawaban. Biaya uang dan energi tidak diukur.
