# V6 · Pemeriksaan di dalam fungsi asal

Keputusan 30 Desember 2026 WIB. Pengukuran utama sudah dimulai. Spesifikasi pemeriksaan tambahan dikunci sebelum membaca skor. Berkas `data/v6/integration.json` memuat sidik sumber pemeriksa dan keputusan ini. Pemisahan dari `plan.json` mempertahankan rekam waktu keputusan. Keduanya dicocokkan dengan katalog saat membangun laporan.

Sebuah ekspresi yang cocok pada beberapa contoh dapat keliru ketika dipakai di dalam perulangan atau pada rentang angka lain. [EvalPlus](https://arxiv.org/abs/2305.01210) menguji ide memperluas cakupan kasus. [Ye dkk.](https://doi.org/10.1016/j.jss.2020.110825) membahas risiko kecocokan berlebihan pada perbaikan program. Untuk menguji risiko ini, kirim setiap jawaban akhir tanpa penyaringan skor ke [pemeriksa Phaser](v6-phaser.md) atau [pemeriksa QuixBugs](v6-python-integration.md). Masing-masing mempunyai delapan skenario per soal. Galat infrastruktur saat inferensi dicatat gagal dengan nol tes. Pemeriksaan berhenti pada kegagalan pertama tiap jawaban.

- Kolom Phaser dan QuixBugs menghitung jumlah fungsi yang lulus seluruh pemeriksaan tambahan pada proyek masing-masing.
- Irisan menghitung soal yang lulus penguji utama dan pemeriksaan tambahan. Laporkan juga identitas soal yang gugur. Lulus hanya pada pemeriksaan tambahan tidak menambah skor utama.
- Biaya ini timbul saat analisis luring. Hasil tidak digunakan untuk memilih kandidat, mengatur parameter, mengulangi inferensi atau mengganti penguji utama.

Keuntungannya ialah dapat menelusuri dampak suatu operasi pada alur fungsi. Keterbatasannya mencakup lokasi perubahan yang sudah diketahui, pembungkus dependensi, pembatasan interpreter, fungsi yang dipilih manual, dan kemungkinan tumpang tindih nilai perantara. Tidak ada proses membangun seluruh proyek, menavigasi repositori atau menjalankan keseluruhan tes hulu. Ini diagnostik eksploratif tambahan. Jalankan `pixi run --locked analyze` dan lihat `integration.results` pada kedua entri V6 dalam `data/derived/summary.json`.
