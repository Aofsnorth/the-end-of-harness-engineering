# Pengungkapan bantuan AI

[English](AI.md) · Bahasa Indonesia

Pemilik memberikan pertanyaan penelitian, spesifikasi, arsitektur yang disetujui, alur Council, prioritas dan paket awal. Codex dengan bantuan agen paralel membaca bahan, menelusuri sumber primer, menyusun kode dan soal, menjalankan perintah lokal, menganalisis masalah, dan menyiapkan draf laporan serta presentasi. Keluaran eksperimen berasal dari LFM3 dan Qwen Coder lokal, serta Nanbeige4.3-3B lokal pada studi tambahan. Kontrol pencarian tanpa model hanya memakai aturan program. Tes otomatis dengan data buatan dipisahkan.

Dokumen ini tidak menyatakan bahwa pemilik menulis, membaca, menguji atau memvalidasi sendiri bagian yang dibuat otomatis. Sebelum pengumpulan, pemilik perlu memeriksa contoh kegagalan, mereproduksi hasil, menyesuaikan pengungkapan dengan aturan kampus dan mengisi identitas resmi. Belum ada penilaian manusia independen yang dilaporkan. Sesuai permintaan pemilik, riwayat Git lokal dipisah menurut fungsi. Tidak ada atribusi kontributor Git kepada AI atau publikasi oleh asisten.

## Studi v5

Codex membantu merancang dan menulis strategi, runner, evaluasi, audit, dokumentasi dan laporan. Pembuatan 12 soal beserta kasus penilaian ditangani oleh agen terpisah yang diminta menghindari pemeriksaan strategi. Agen lain membantu audit Python dan statistik. Pemisahan ini belum menggantikan peninjauan mandiri oleh manusia. Soal dan penguji studi baru dibekukan bersama kebijakan sebelum inferensi. Analisis batas pengiriman dirancang sesudah proses LFM3 mulai berjalan dan sebelum membuka skor. Pengukuran dijalankan oleh perangkat lunak lokal. Validasi kontribusi pemilik dan persetujuan akademik masih diperlukan.

## Studi V6

Codex membantu merancang protokol, kebijakan, implementasi, pemeriksaan, dokumentasi, pengumpulan lokal dan analisis. Agen terpisah menyiapkan kasus Phaser serta QuixBugs dan memeriksa pemetaan operasi ke sumber. Pengembang meninjau tugas sebelum pembekuan. Studi ini eksploratif. Pemilihan soal dan desain kebijakan tidak sepenuhnya buta satu sama lain. Empat operator perbaikan dan aturan penghentian ditulis terlebih dahulu. Seleksi otomatis hanya mengatur urutan operator dengan contoh lama.

Pengukuran utama memakai rencana yang dibekukan sebelum inferensi. Pemeriksaan fungsi asal dirancang setelah pengukuran dimulai, dikunci terpisah sebelum melihat skor dan tidak memberi umpan balik ke model. Ekspresi rujukan dalam tes regresi menguji perangkat lunak. Tidak ada jawaban buatan yang dihitung sebagai keberhasilan model. Riwayat commit lokal mempertahankan pemisahan antara sumber, arsip dan analisis.

## Reproduksi dan audit

Pemilik melaporkan adanya bantuan AI lain pada perubahan alur reproduksi. Codex membantu meninjau alur tersebut, memisahkan analisis arsip, demo CPU dan replikasi GPU, menyusun audit pesan serta pemeriksaan integritas, dan memperbarui dokumentasi. Rencana demo CPU menggunakan dua soal yang telah diketahui. Simpan hasilnya terpisah dari studi GPU. Pengujian otomatis dan tinjauan agen AI tidak memenuhi peran rekan mahasiswa yang mengulang hasil secara mandiri dari README.

## Studi V7

Codex membantu memeriksa perubahan sebelumnya, merancang dan mengimplementasikan isolasi, pemilihan kebijakan, dua soal kalibrasi tambahan, pengujian, audit, paket dan dokumentasi. Agen terpisah membantu penelusuran literatur, pengendali kebijakan, backend dan peninjauan. Data uji otomatis untuk mekanisme tidak dihitung sebagai hasil inferensi. Jawaban yang diukur berasal dari model lokal. Delapan soal pilot GPU pernah diamati dalam V6. Audit independen di sini berarti perhitungan ulang lewat implementasi terpisah. Laporan replikasi oleh mahasiswa lain masih diperlukan.

## Pilot V8

Codex membantu merancang dan menjalankan pilot, mengembangkan adapter CLI, pemeriksaan log, laporan dan pengujian. Agen terpisah meninjau keterbatasan perbandingan dan cara menghitung biaya. Data sintetis dipakai untuk memeriksa format pesan dan perubahan log. Hasil studi berasal dari inferensi Qwen lokal, respons API atau pencarian kandidat yang dinilai tanpa model. Keberhasilan tanpa model dicatat tersendiri.

Delapan soal berasal dari V6. Pemilihan desain dilakukan dengan pengetahuan tentang eksperimen sebelumnya. Ulangan CPU disusun setelah melihat pembatasan panggilan pilot. Kedua protokol punya identitas terpisah. Lihat [panduan V8](V8.id.md) untuk keterbatasan identitas backend, penggunaan cache, waktu, jumlah soal dan interpretasi biaya.

## Pilot Dory2.0

Asisten AI membantu membaca paper, menghubungkan llama.cpp dengan matriks V8, menjalankan pengukuran, menguji validasi dan menulis laporan. Empat eksekusi CUDA memakai model lokal dan penguji TEOHE. Respons uji koneksi sintetis tidak masuk ke hasil. Audit setelah inferensi memperbaiki perhitungan waktu gabungan agar hanya memasukkan satu kalibrasi aktual per blok. Lihat [protokol dan batas studi](DORY.id.md).

## V8 GPU dan V9

Asisten AI membantu menambahkan jalur V8 untuk LFM3 dan Nanbeige di GPU lokal, memverifikasi ulang log tanpa bobot, dan merancang V9 sebagai penggabungan mekanisme V8 dengan pesan sistem V7. Pengukuran inferensi dijalankan perangkat lunak lokal pada model lokal dan rute API yang disediakan pemilik. Ulangan rute `qd/mmodel_latest` dijalankan setelah galat `context-limit` pertama terlihat dan kedua eksekusi dilaporkan. Label `auto` dari gateway tidak membuktikan identitas model. Lihat [panduan V8 GPU](V8-GPU.id.md) dan [protokol V9](V9.id.md).

## Laporan bahasa Inggris

Asisten AI menambahkan versi bahasa Inggris sebagai default untuk laporan yang dihasilkan dan memindahkan templat bahasa Indonesia ke berkas `*.id.qmd`. Teks laporan diterjemahkan tanpa mengubah log, checksum, protokol, angka atau bukti arsip. Pilihan bahasa tersedia melalui opsi `--lang id` pada skrip laporan dan reproduksi.
