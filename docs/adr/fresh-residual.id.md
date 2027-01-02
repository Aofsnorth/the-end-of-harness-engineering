# Penggunaan sisa pemeriksaan publik setelah percobaan v5

[English](fresh-residual.md) · Bahasa Indonesia

**Analisis pengembangan setelah melihat hasil LFM3.** Kode ini disusun setelah memeriksa hasil LFM3 dan sebelum membuka hasil Nanbeige, pada 30 Desember 2026 WIB. Tidak ada tambahan permintaan model. Angka ini terpisah dari pengukuran utama. Kedua model menggunakan soal identik sehingga Nanbeige di sini juga tidak dapat menjadi validasi pada keluarga baru.

Pada LFM3, v4 menyelesaikan dua soal yang gagal pada v5 dengan menyunting draf model. V5 masih memiliki sisa pemeriksaan pengembangan. [Synthesize, Execute and Debug](https://arxiv.org/abs/2007.08095) memotivasi penggunaan kembali program yang gagal sebagai awal pencarian perbaikan. Di sini pencarian memakai operator mutasi v4 tanpa melatih jaringan baru.

[Modul kelanjutan](../../src/fresh/residual.mts) hanya menerima draf, jawaban induk dan pengamatan publik yang sudah ada. Berhenti jika sudah ada jawaban yang lolos tes publik, tidak tersedia draf atau anggaran habis. Jika belum ada jawaban publik yang benar, gunakan sisa dari 64 cek untuk menguji mutasi satu langkah dari ekspresi awal draf secara bergiliran. Abaikan ekspresi yang persis sama dengan yang sudah diperiksa. Ambil solusi pertama yang lulus tes publik atau kembalikan jawaban v5. Galat layanan tetap gagal. Penguji akhir yang sama baru menilai sesudah keputusan. Pencarian tidak menerima hasil privat atau diagnostik. Algoritme tidak dapat mengoreksi kasus yang sudah terlanjur lulus publik.

Jalankan `pixi run --locked reproduce`. Periksa bidang `residual` studi dengan awalan `fresh-` di `data/derived/summary.json`. Catatan mencakup kandidat baru, cek kumulatif per soal, skor penguji, dan contoh penyangkal tambahan jika ditemukan. Waktu bernilai null sebab durasi dinding gabungan dan kemungkinan melewati tenggat belum diukur. Tidak ada klaim penghematan atau peringkat metode atas dasar simulasi. Eksperimen langsung berikutnya harus membekukan aturan ini sebelum membuka tugas lain, mengukur pemeriksaan dan durasi baru, serta mempertahankan kelompok kontrol.
