# Keputusan rekayasa untuk pilot 0.2.0

[English](engineering.md) · Bahasa Indonesia

Tanggal peninjauan 29 Desember 2026. Keputusan ini membatasi apa yang bisa disimpulkan dari pilot. Angka penelitian terdahulu di bawah adalah konteks ilmiah dari sumber yang ditautkan. Hasil TEOHE hanya boleh dihitung dari arsip percobaan sendiri.

## 1. Pisahkan perubahan mekanisme dari perubahan penilaian

**Masalah.** Jika strategi juga mengurus jaringan, membaca tes akhir, dan menulis skor, penggantian model dapat mengubah arti keberhasilan. Membuat kelas untuk setiap operasi kecil juga menyulitkan pembaca mengikuti sebuah percobaan.

**Pilihan.** `src/contracts.mts` mendefinisikan operasi yang benar-benar dipakai strategi. `src/strategies.mts` mendaftarkan fungsi bertipe `Strategy`. Controller menyuntikkan fungsi untuk meminta jawaban dan memeriksa contoh pengembangan. Adapter Pi dan pemeriksaan bentuk respons berada di `pi.mts` dan `src/bridge.mts`. Hanya pengendali luar yang memanggil `grade` di `src/evaluator.mts`. Untuk memahami dependency inversion, ikuti `ctx.ask` dari strategi ke controller. Strategi cukup mengetahui bahwa hasilnya berupa teks. Ia tidak perlu mengetahui protokol HTTP atau berkas konfigurasi Pi.

**Bukti dan batas.** [Parnas, CACM 1972, bagian Efficiency and Implementation](https://www.cs.lafayette.edu/~gexia/cs301/resources/parnas.html) membandingkan dua desain untuk masalah KWIC. Ia menyarankan pengelompokan berdasarkan keputusan yang bisa berubah dan juga membahas biaya pemanggilan lintas modul. Ini argumen desain berbasis contoh. [Cabral dkk., CAIN 2024, §§5–6](https://arxiv.org/pdf/2402.05337) menguji 100 peserta dalam tiga percobaan terkontrol. Penataan ulang kode ML dengan SOLID membantu pemahaman. Perekrutan peserta dan contoh kode membatasi generalisasi. Dampak pada waktu inferensi tetap perlu diukur.

**Biaya dan pembatalan.** Lebih banyak antarmuka menambah pekerjaan membaca kode. Tambahkan port ketika ada kebutuhan nyata untuk mengganti implementasi atau membatasi hak. Untuk mencoba strategi baru, daftarkan fungsi yang menerima `Context` dan uji dengan kasus pengembangan. Jika menambah strategi mengharuskan perubahan skor, batalkan pendaftaran dan tinjau lagi batas modul. Uji pada `tests/evolution.test.mts` dan `tests/teams.test.mts` memakai masukan terprogram sehingga kegagalan alur mudah diulang.

## 2. Batasi jenis kode dan kemampuan eksekusinya

**Masalah.** Teks keluaran model bisa berisi operasi di luar tugas. Menjalankan kode langsung dalam Node atau proses anak dapat memberi hak akses sistem yang tidak dibutuhkan. [Dokumentasi Node](https://nodejs.org/api/vm.html#vm-executing-javascript) juga memperingatkan bahwa `node:vm` tidak sesuai untuk kode tak tepercaya.

**Pilihan.** `src/sandbox.mts` menyaring ekspresi aritmetika singkat dan menyisipkannya ke satu fungsi. Pengendali membuat dan membersihkan salinan sementara. Setiap kasus memperoleh konteks QuickJS baru di WebAssembly dengan batas memori, stack dan waktu. Konteks tidak menerima fungsi host untuk jaringan atau sistem berkas. Kode kebijakan memakai bahasa kecil di `src/evolution/policy.mts`. Instruksinya hanya mengatur cara pemecahan dan pemeriksaan. Agen tidak bisa menyisipkan operasi baru untuk mengubah skor atau anggaran melalui bahasa itu.

**Bukti dan batas.** [Towards Practically-Secure Tools for AI Agents](https://atlas.cs.brown.edu/pdf/haven%3Aeuromlsys%3A2026.pdf) menggabungkan pemeriksaan statis dengan pembatasan efek saat program berjalan. Pilot mengadopsi gagasan pembatasan efek untuk satu fungsi. Ia belum menerapkan analisis statis penelitian tersebut. [Model keamanan WebAssembly](https://webassembly.org/docs/security/) dan [dokumentasi QuickJS](https://github.com/justjake/quickjs-emscripten) menjelaskan peran fungsi host serta batas sumber daya. Ada risiko sisa pada runtime dan pada kode host tepercaya. Batas memori QuickJS berlaku untuk runtime tamu. Waktu interupsi mengikuti titik pemeriksaan interpreter. Tidak ada jaminan batas RSS atau waktu absolut seluruh proses.

**Biaya dan pembatalan.** Konteks baru menambah waktu verifikasi dan tata bahasa sempit menolak pula sebagian solusi yang sah. Uji `tests/sandbox.test.mts` memeriksa kegagalan awal, perbaikan dua kali, keluaran tidak valid dan contoh yang hanya lulus tes publik. Jika operasi di luar izin mencapai host atau kasus privat bocor, hentikan evaluasi kode generatif dan kembali ke pemilihan patch tepercaya. Menjalankan proyek bebas atau patch lintas berkas membutuhkan isolasi lain yang tervalidasi.

## 3. Gunakan tes privat tetap dan kontrol retry

**Masalah.** Patch bisa cocok dengan sedikit contoh namun gagal pada batas input. Strategi dengan lebih banyak panggilan juga bisa menang hanya karena mendapat kesempatan tambahan.

**Bukti.** Dalam [studi QuixBugs, Journal of Systems and Software, hlm. 10](https://arxiv.org/pdf/1805.03454), peneliti menilai 180 dari 338 patch yang lolos rangkaian tes sebagai overfit. Studi ini menguji alat perbaikan program yang berbeda dari TEOHE. [SWE-Bench Pro Verified, preprint §4.3](https://arxiv.org/pdf/2609.08149) menunjukkan bagaimana jawaban yang tersedia lewat berkas atau jaringan mengganggu pengukuran. Sebagian penjelasan kausal di sana berasal dari anotator LLM sehingga tidak boleh dianggap kepastian. [AI Agents That Matter, §2](https://arxiv.org/pdf/2407.01502) menemukan strategi sederhana seperti retry bisa bersaing dengan agen lebih kompleks pada HumanEval. Hasil itu memberi alasan menguji pembanding sederhana di sini.

**Pilihan.** Tes pengembangan menghasilkan umpan balik. Kasus privat di evaluator hanya menghasilkan keputusan akhir. Contoh `sheets` dalam `tests/sandbox.test.mts` membatasi hasil maksimum sehingga lolos contoh publik tetapi gagal untuk masukan lain. Tes privat berada di luar antarmuka model. Pembaca kode repositori tetap dapat melihatnya. Pilot ini tidak menjamin soal belum pernah dilihat manusia atau model sebelumnya.

**Biaya dan pembatalan.** `retry` mencoba jawaban kedua dengan umpan balik. Batas tim dihitung di `src/budget.mts` dan meliputi panggilan tambahan. Jumlah panggilan aktual antarstrategi dapat berbeda. Karena itu, tampilkan waktu dan pemakaian semua peran bersama tingkat kelulusan. Jika pemeriksaan menemukan kebocoran, tandai batch bermasalah dan pertahankan arsipnya. Perbaikan protokol masuk versi baru. Jangan mengubah penilai lama untuk menguntungkan kandidat.

## 4. Rekonstruksi hasil dari berkas mentah

**Masalah.** Menyalin tabel yang sudah jadi dapat menghasilkan angka yang sama walau analisis rusak. Inferensi ulang juga bisa berbeda waktu dan jawaban.

**Pilihan.** Kunci alat dalam `pixi.lock` dan `package-lock.json`. Simpan konfigurasi efektif, urutan, identitas sumber dan runtime dalam manifest sebelum eksekusi. `src/study.mts` memeriksa integritas arsip dan merekonstruksi percobaan menurut jadwal. `src/trace.mts` mengembalikan observasi model serta waktu tercatat, memeriksa urutan dan menolak peristiwa sisa. Pemeriksaan pengembangan dan penilaian dijalankan ulang. Saat mereproduksi, proses model di luar batas itu tidak dijalankan kembali. Waktu replay bukan latensi model baru.

**Bukti dan batas.** [Baek dan Pradel, ASE 2026, §1 dan Tabel 1](https://software-lab.org/publications/ase2026_Artisan.pdf) menjelaskan kebutuhan bukti eksekusi yang dapat diaudit dan risiko menyalin hasil. [Rubrik Khan Lab](https://khanlab.bio/cbio7501-f26/assessment/capstone-rubric.html) menambah pemeriksaan di salinan bersih, laporan dinamis dan pengulangan independen. Rubrik adalah pedoman pendidikan. Bobot yang ditampilkan kursus masih sementara. Menjalankan CI lokal atau memeriksa checksum sendiri belum memberi konfirmasi independen atas asal log.

**Biaya dan pembatalan.** Replay memerlukan penyimpanan jejak dan biaya CPU, tetapi tidak membutuhkan panggilan model tambahan. Jika berkas hilang, skema tidak dikenal, hash tidak cocok atau hasil berbeda, hentikan penyusunan tabel. Pulihkan versi kode dan arsip asli yang sesuai. Mengganti checksum untuk meloloskan verifikasi menghilangkan nilai pemeriksaan integritas. Prosedur dan keterbatasan platform ada di [panduan alat](../toolchain.id.md).

## 5. Gunakan tugas sebagai unit perbandingan

**Masalah.** Tiga pengulangan soal yang sama tetap mengandung satu jenis kesulitan. Menganggap semua jawaban sebagai sampel tugas independen dapat membuat hasil terlihat lebih pasti.

**Pilihan.** Bandingkan strategi pada tugas dan pengulangan yang sepadan. Hitung rerata pengulangan di dalam setiap tugas, lalu selisih berpasangan antarstrategi. Untuk studi lanjutan dengan cukup tugas independen, ambil ulang identitas tugas beserta seluruh pasangan dan pengulangannya untuk interval bootstrap. Pisahkan variasi antartugas dari variasi antarulangan. [ExpertCrowd-SWE, preprint, hlm. 9](https://arxiv.org/pdf/2611.13246) membedakan dua sumber variasi tersebut. [Quantifying Ranking Uncertainty, preprint](https://arxiv.org/pdf/2607.16259) menunjukkan bahwa pilihan kelompok soal dapat mengubah peringkat pada MMLU. Generalisasinya ke perbaikan perangkat lunak masih perlu diuji.

**Biaya dan pembatalan.** Menambah keluarga tugas membutuhkan komputasi lebih banyak daripada sekadar menambah simulasi bootstrap setelah pengumpulan. Nilai tiga tugas pilot dilaporkan secara deskriptif. Jangan menyimpulkan keunggulan populasi atau noninferioritas dari data pengembangan. Jika pasangan hilang, tampilkan kegagalan dan tunda klaim komparatif. Biaya per keberhasilan memakai seluruh biaya termasuk kegagalan. Jika tidak ada keberhasilan, rasio tidak terdefinisi.

## Matriks tes dan peninjauan

[Breck dkk., IEEE Big Data 2017, §§II–VII](https://storage.googleapis.com/gweb-research2023-media/pubtools/4156.pdf) menyusun 28 pemeriksaan pada empat area dan mewawancarai 36 tim Google. Matriks berikut mengadaptasi area yang relevan. Tidak ada skor kesiapan produksi yang diberikan kepada pilot.

| Area | Apa yang bisa diperiksa | Yang masih perlu dibuktikan |
| --- | --- | --- |
| Data | Manifest, skema, checksum, jadwal, batas pemisahan tugas | Keragaman dan asal soal dari repositori eksternal |
| Model | Model dan revisi di `src/bridge.mts`, batas token dan kecocokan jawaban dengan rekaman | Stabilitas antarperangkat dan antarmodel |
| Infrastruktur | CI, tes kontrak strategi, sandbox, replay dan rollback | Hasil runner terpisah dan pengulangan pihak lain |
| Pemantauan | Batas lokal, kegagalan provider, durasi dan penggunaan yang tersedia | Drift layanan produksi tidak berlaku pada arsip statis. Konsumsi energi perlu instrumen khusus |

Dalam review, tunjukkan masalah yang diubah, alternatif yang ditolak, contoh kegagalan, tes yang membedakannya dan cara mengembalikan versi lama. [Bacchelli dan Bird, ICSE 2013, §§VII–VIII](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ICSE202013-codereview.pdf) menyoroti pentingnya konteks dan transfer pengetahuan saat review. Studi kualitatif di satu perusahaan ini tidak membuktikan bahwa tiga putaran reviewer otomatis menjamin bebas cacat.
