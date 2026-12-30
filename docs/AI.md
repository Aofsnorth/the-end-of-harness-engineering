# Pengungkapan bantuan AI

Pemilik memberikan pertanyaan penelitian, spesifikasi, arsitektur yang disetujui, alur Council, prioritas dan paket awal. Codex dengan bantuan agen paralel membaca bahan, menelusuri sumber primer, menyusun kode dan soal, menjalankan perintah lokal, menganalisis masalah, dan menyiapkan draf laporan serta presentasi. Keluaran eksperimen berasal dari LFM3 dan Qwen Coder lokal, serta Nanbeige4.3-3B lokal pada studi tambahan. Kontrol pencarian tanpa model hanya memakai aturan program. Tes otomatis dengan data buatan dipisahkan.

Dokumen ini tidak menyatakan bahwa pemilik menulis, membaca, menguji atau memvalidasi sendiri bagian yang dibuat otomatis. Sebelum pengumpulan, pemilik perlu memeriksa contoh kegagalan, mereproduksi hasil, menyesuaikan pengungkapan dengan aturan kampus dan mengisi identitas resmi. Belum ada penilaian manusia independen yang dilaporkan. Sesuai permintaan pemilik, riwayat Git lokal dipisah menurut fungsi. Tidak ada atribusi kontributor Git kepada AI atau publikasi oleh asisten.

## Studi v5

Codex membantu merancang dan menulis strategi, runner, evaluasi, audit, dokumentasi dan laporan. Pembuatan 12 soal beserta kasus penilaian ditangani oleh agen terpisah yang diminta menghindari pemeriksaan strategi. Agen lain membantu audit Python dan statistik. Pemisahan ini belum menggantikan peninjauan mandiri oleh manusia. Soal dan penguji studi baru dibekukan bersama kebijakan sebelum inferensi. Analisis batas pengiriman dirancang sesudah proses LFM3 mulai berjalan dan sebelum membuka skor. Pengukuran dijalankan oleh perangkat lunak lokal. Validasi kontribusi pemilik dan persetujuan akademik masih diperlukan.
