# Soal konfirmasi dan pemisahan penguji

[English](confirmation-tasks.md) · Bahasa Indonesia

## Keputusan 30 Desember 2026 WIB

Pertanyaan yang diuji adalah apakah perubahan yang dipilih pada tiga soal pengembangan tetap berguna untuk tugas baru. Sebelum melihat respons model pada set ini, kami memisahkan 12 soal perbaikan ekspresi JavaScript ke dalam 12 keluarga. Setiap soal memiliki tiga contoh publik dan delapan kasus privat. Penulis soal menggunakan variasi operasi, bentuk kesalahan dan batas domain. Ada persoalan satu operasi, komposisi beberapa langkah dan fungsi yang perilakunya berubah pada ambang tertentu. Seluruh soal wajib masuk pengukuran. Tidak ada penyaringan berdasarkan keberhasilan model.

Format instruksi, daftar operasi sah, bentuk fungsi, aturan keberhasilan dan lingkungan QuickJS mengikuti pilot. Kumpulan dan penilai pilot tetap utuh. `src/confirmation/problems.mts` memuat deskripsi dan contoh publik. Pengendali hanya mengirim hasil `exposed(task)` kepada strategi, kemudian menyediakan umpan balik dari contoh publik melalui `ctx.check`. `src/confirmation/grade.mts` menolak tugas yang diganti, menjalankan jawaban akhir dengan `inspect` pada gabungan seluruh kasus dan mengembalikan satu nilai boolean. Hanya pengendali yang boleh memanggil penilai ini.

## Alasan dan konsekuensi

[EvalPlus, Liu dkk.](https://arxiv.org/abs/2305.01210v3) menunjukkan risiko peringkat model yang berubah ketika cakupan uji diperluas. Delapan kasus privat per soal menargetkan batas domain yang relevan, termasuk nilai nol, kesamaan, tanda dan perubahan cabang. Hasil yang diharapkan ditabulasi sebelum pengukuran. Implementasi acuan hanya ada dalam tes pengembangan perangkat lunak. Proyek ini mengadopsi prinsip memperluas cakupan. Tidak ada klaim menjalankan generator uji atau mereplikasi skor EvalPlus.

[Pairing Matters](https://arxiv.org/pdf/2610.32131v1) memotivasi perbandingan pada beban tugas yang sama untuk tiap pasangan model dan harness. Saat membandingkan Pi dan kandidat, hitung selisih pada setiap soal. Anggap satu soal sebagai satu unit observasi. Sebelas pemeriksaan per soal menentukan satu skor benar atau salah. Menghitung pemeriksaan sebagai sebelas tugas independen akan memperbesar ukuran sampel yang dilaporkan secara keliru.

Pengulangan soal pilot lebih murah, tetapi dapat memberi keuntungan bagi perubahan yang menyesuaikan diri dengan soal tersebut. Sebaliknya, soal baru membutuhkan inferensi tambahan serta sebelas konteks Wasm bila semua kasus lulus. Penguji berhenti saat pertama kali menemukan kegagalan. Biaya verifikasi ikut dihitung pada semua jalur. Perubahan strategi setelah hasil konfirmasi dibuka memerlukan set terpisah untuk pengujian berikutnya.

## Pemeriksaan sebelum pengukuran

```powershell
pixi run node --test tests/confirmation-problems.test.mts
pixi run biome lint --diagnostic-level=warn --error-on-warnings src/confirmation/problems.mts src/confirmation/grade.mts tests/confirmation-problems.test.mts
```

Ketiga tes lulus pada Windows, termasuk verifikasi bahwa kode awal selalu gagal pada contoh publik dan setiap perbaikan acuan lulus dua kali. Tes juga membuat satu ekspresi yang sengaja hanya cocok dengan masukan publik di setiap soal. Semua ekspresi tersebut lolos contoh publik lalu ditolak pada tes privat. Pemeriksaan TypeScript strict serta lint terarah lulus. Hasil ini memvalidasi perangkat pengujian, sedangkan kualitas model diukur dalam percobaan tersendiri.

Nilai SHA-256 berikut memakai `fileHash` dari `src/manifest.mts` dengan normalisasi LF sebelum inferensi.

| Sumber | SHA-256 |
|---|---|
| `src/confirmation/problems.mts` | `38d9b02a953f794ef73a6682924d8fb5beb7bd3a7afcf8071c4f42541d84bd07` |
| `src/confirmation/grade.mts` | `816b97ee461d349fec2eca7a75a73c0414a62c6f433af9575b20aaeaf7cf7be8` |
| `src/sandbox.mts` | `32ac69ea0afa9d52668f5cc00462dbf283bc7a5b49e92404a7535fbadf36cc09` |

Jika manifest dan isi berbeda atau ditemukan kesalahan pada soal, hentikan interpretasi skor dan simpan arsip beserta catatan masalah. Gunakan kembali versi yang terikat pada manifest untuk replay. Koreksi soal harus masuk versi baru dan diujikan ke seluruh pembanding.

## Batas

Soal ditulis dengan bantuan AI dan memakai tipe masukan serta batas bahasa yang sama. Nama keluarga berbeda tidak menjamin independensi statistik. Soal dipilih secara sengaja dan tidak mewakili seluruh pekerjaan pengembangan perangkat lunak. Kasus terbatas dapat melewatkan jawaban salah di luar masukan tersebut. Kasus privat dipisahkan dari akses model saat eksperimen, tetapi terlihat bagi pembaca kode untuk audit. Belum ada validasi pihak ketiga atau registrasi eksternal.
