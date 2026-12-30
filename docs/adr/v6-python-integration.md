# V6 · Pemeriksaan tambahan dalam program Python

## Tujuan dan waktu keputusan

Pemeriksaan ini disusun setelah protokol utama V6 dibekukan dan sebelum melihat skor studi. Hasilnya dilaporkan terpisah. Prosedur ini tidak memberi umpan balik ke model, mengulang inferensi, mengubah jawaban atau menimpa nilai resmi. Waktu pemeriksaan tambahan berada di luar pengukuran live.

[Lin dkk.](https://doi.org/10.1145/3135932.3135941) memperkenalkan QuixBugs untuk menguji perbaikan kode lintas bahasa. [Ye dkk.](https://doi.org/10.1016/j.jss.2020.110825) mendapati bahwa patch yang lolos satu rangkaian pengujian dapat salah secara umum. [Tugas utama](v6-py.md) menilai operasi numerik setempat. Di sini pertanyaannya adalah apakah operasi yang diusulkan menghasilkan keluaran yang benar saat dipakai berulang kali di dalam empat fungsi Python yang menjadi sumber tugas.

## Alur pelaksanaan

1. [Driver](../../scripts/v6_python.py) memeriksa SHA-256 masing-masing berkas Python dan lisensi terhadap nilai tetap dari revisi QuixBugs `4257f44b0ff1181dedaedee6a447e133219fcebf`. Jika terdapat perbedaan, pemeriksaan berhenti. Berkas asli tidak ditimpa.
2. Sebelum membaca jawaban, driver mengganti satu lokasi yang diketahui di setiap program tepercaya dengan pemanggilan fungsi tetap `step`. Hanya sumber terverifikasi dengan perubahan konstan tersebut yang dimuat sebagai kode Python. Setiap kasus memperoleh konteks, anggaran dan fungsi pembungkus baru. Tidak ada penempelan teks jawaban ke program.
3. Untuk setiap baris JSON, driver menerima dua bidang saja, yaitu `task` dan `answer`. Masukan fungsi Python, letak perubahan dan batas panggilan telah ditentukan terpisah. Jawaban tidak menentukan nama berkas, dependensi, perintah atau argumen uji.
4. Jawaban diperiksa sebagai teks aritmetika. Parser [AST Python 3.12](https://docs.python.org/3.12/library/ast.html#ast.parse) menghasilkan struktur data. Interpreter membaca pohon terbatas berisi bilangan bulat desimal, x, y, tanda unary, lima operasi aritmetika dan fungsi Math yang diizinkan. Hanya fungsi yang dicantumkan eksplisit dapat dipakai. Operator sisa memakai [math.fmod](https://docs.python.org/3.12/library/math.html#math.fmod) agar tandanya mengikuti pembilang seperti pada [JavaScript](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Remainder). Tidak ada evaluasi dinamis terhadap jawaban.
5. Setiap tugas mempunyai delapan kasus fungsi lengkap, di luar kasus penilaian transisi. Hentikan pada kegagalan pertama. Keluaran JSON memuat `pass`, jumlah kasus yang sempat dijalankan `tests` dan alasan pertama `reason`. Teks gagal parse mendapat nol kasus dan gagal. Semua jawaban akhir untuk empat tugas Python dapat diperiksa, termasuk yang gagal pada penilaian utama.

| Tugas | Kasus dan pembanding independen | Batas tiap kasus |
|---|---|---|
| py-search | Indeks hasil pencarian dibandingkan dengan pencarian linear pada larik terurut tanpa duplikat | Batas bawah baru harus bilangan bulat yang bergerak maju tanpa melewati ujung. Maksimal 16 pemanggilan |
| py-lis | Enumerasi semua subsekuens lalu pilih panjang terbesar yang meningkat | Maksimal 16 pemanggilan. Rekor tidak boleh melampaui panjang yang tersedia di tabel agar tidak muncul indeks tanpa nilai |
| py-root | Hasil akhir dibandingkan dengan akar standar dalam toleransi masukan positif | Residual nonnegatif dan maksimal 48 pemanggilan agar proses yang gagal mencapai toleransi berhenti |
| py-pack | Enumerasi subset barang yang muat dan hitung nilai total terbaik | Hanya 0 dan 1 diterima. Maksimal 128 pemanggilan |

Untuk semua kasus, panjang baris dibatasi 8.192 byte. Ekspresi dibatasi 192 karakter, 96 simpul AST, kedalaman 24, delapan argumen pada min atau max, serta nilai antara dengan besar maksimal satu triliun. Interpreter menolak hasil tidak hingga dan pembagian nol. Sebagian konstruksi legal di JavaScript bisa ditolak oleh pembatasan ini. Kegagalan dapat berasal dari representasi aritmetika, kontrak transisi, anggaran langkah atau ketidaksesuaian hasil. Program asli telah ditinjau dan dipatok dengan hash. Pengamanan tersebut tidak memberi izin menjalankan program Python bebas dari model.

## Reproduksi dan batas penafsiran

Jalankan `pixi run --locked python -B -m unittest discover -s tests -p test_v6_python.py -v` dari akar proyek. [Tes](../../tests/test_v6_python.py) memeriksa bahwa empat ekspresi awal gagal dan empat ekspresi rujukan lulus pada seluruh 32 kasus. Tes tambahan memeriksa manipulasi sumber, batas ekspresi, kesalahan indeks, terminasi, kasus angka negatif dan penolakan masukan di luar kontrak. Jalur mandiri memakai `pixi run --locked python -I scripts/v6_python.py` dengan JSONL melalui masukan standar.

Kasus fungsi lengkap dapat memanggil transisi numerik yang juga muncul pada studi utama. Keberhasilan pada delapan masukan tidak menjamin kebenaran untuk seluruh domain. Dua kelompok uji bisa berbeda hasil karena masukan, pembatasan interpreter, atau karena suatu transisi keliru tidak mengubah keluaran akhir. Ini pengujian integrasi fungsi Python yang diinstrumentasi, tanpa lokalisasi bug otomatis atau perubahan bebas di repositori. Hasil tidak mewakili skor QuixBugs resmi.
