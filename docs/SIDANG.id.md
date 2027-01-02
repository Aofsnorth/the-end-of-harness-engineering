# Panduan mempertanggungjawabkan eksperimen

[English](SIDANG.md) · Bahasa Indonesia

## Reproduksi dalam tiga menit

Tiga menit cukup untuk menunjukkan prosedur dan memeriksa bukti. Siapkan satu eksekusi lengkap sebelum presentasi. Tunjukkan ID dan waktu eksekusinya. Jika menjalankan ulang di depan penguji, sebutkan tahap yang sedang berjalan dan gunakan hasil terdahulu yang diberi label untuk langkah yang belum selesai.

**0.00–0.30 · Salinan bersih.** “Saya mulai di folder kosong dengan Git, Pixi dan internet. Saya menyalin repo sesuai [README](../README.id.md), lalu mencatat revisi dan memastikan berkas sumber belum diubah.” Tunjukkan `git rev-parse HEAD` dan keluaran kosong `git status --short`. Cocokkan revisinya dengan yang diuji. Jangan memakai folder lama berisi model dan laporan sebagai bukti clone bersih.

**0.30–1.00 · Perintah.** Ketik dari akar clone.

```sh
pixi install --locked
pixi run reproduce
```

“Perintah pertama memastikan versi alat cocok dengan berkas kunci. Perintah kedua memulihkan data dari revisi yang ditetapkan, memeriksa checksum, menguji kode, mengolah arsip, dan menjalankan model lokal di CPU.” Tunjukkan satu nama berkas dan SHA-256 di `metadata/raw-sha256.json`. Bila pemeriksaan gagal, simpan galat dan hentikan kesimpulan.

**1.00–1.45 · Hasil utama.** “Untuk mereproduksi angka penelitian, perangkat lunak memutar ulang jawaban yang tersimpan, memeriksa keputusan dan menilai ulang hasilnya. Python memeriksa perhitungan TypeScript. Quarto menyusun tabel dari keluaran baru.” Buka `reports/capstone.html`. Cocokkan baris V6 dengan entri `v6-lfm3` dan `v6-nanbeige` di `data/derived/summary.json`. Acuan arsip masing-masing 7/8 dan 8/8. Waktu GPU berasal dari rekaman awal. Tunjukkan satu jejak dengan perintah berikut.

```sh
pixi run --locked node cli.mts explain-v6 data/v6/lfm3.jsonl py-search
```

**1.45–2.30 · Bukti inferensi baru.** “Qwen2.5-Coder-0.5B-Instruct diunduh ketika bobot belum tersedia. Program mencocokkan hash, menjalankan model di CPU, lalu menulis log baru. Dua kasus pengembangan dan empat percobaan validasi memilih kebijakan. Setelah itu program menguji enam strategi pada dua soal.” Buka `reports/v7.html`. Tunjukkan ID di `reports/v7.json` dan salah satu respons pada `logs/<id>.jsonl`. Tunjukkan baris gagal juga, bila ada. Jumlah panggilan berbeda dari jumlah percobaan karena pemeriksaan lokal bisa menyelesaikan tugas lebih awal. Demo CPU V6 menghasilkan 14 percobaan terpisah.

**2.30–3.00 · Pemeriksaan independen.** “Python menghitung ulang biaya, pasangan dan keputusan. Node memutar ulang tiap peristiwa. Lima salinan yang dimanipulasi harus ditolak. Hasil inferensi baru bisa berbeda, jadi saya catat ID, revisi, biaya dan jumlah solusi.” Tunjukkan pesan `V7 integrity check passed`. Sebagai contoh kegagalan pemeriksaan, mengubah skor tanpa mengubah respons membuat replay menolak slot itu. Rekan mencatat hasil sendiri di [lembar replikasi](REPRODUKSI-REKAN.id.md). Pilot GPU V7 dan replikasi 112 percobaan V6 punya [perintah terpisah](V7.id.md).

## Narasi singkat

Pertanyaan penelitian saya adalah apakah agent dapat mengubah cara kerjanya untuk menyelesaikan tugas baru dengan lebih baik setelah biaya belajar ikut dihitung. Model yang sama dijalankan melalui beberapa strategi. Model mengusulkan perbaikan, pengendali membatasi sumber daya, lalu penguji terpisah menilai jawaban. Pada tugas sederhana pun, sebagian usulan gagal format dan harus ditolak. Hasil ini memberi diagnosis teknis tentang hambatan sebelum manfaat evolusi dapat diuji secara meyakinkan.

## Bagaimana mendemonstrasikannya

1. Buka `src/problems.mts` pada tugas stok. Prediksi hasil ketika jumlah yang dikeluarkan lebih besar dari persediaan. Lihat mengapa rumus awal menghasilkan angka negatif.
2. Jalankan `pixi run node --test tests/sandbox.test.mts`. Tunjukkan bahwa jawaban yang cocok dengan contoh bisa gagal pada kasus privat lain. Wadah per kasus mencegah jawaban mengingat masukan sebelumnya.
3. Jalankan `pixi run node cli.mts audit data/raw/pilot-lfm3.jsonl`. Buka satu peristiwa `policy.evolution.proposal` dan keputusan yang mengikuti. Hubungkan tag yang tidak diharapkan dengan kesalahan format. Jelaskan mengapa membuang bagian yang salah secara manual tidak sah.
4. Buka `reports/index.html` dan bandingkan dengan `data/derived/trials.csv`. Waktu seluruh kegagalan juga harus dibagi dengan jumlah sukses. Bila tidak ada sukses, nilai per sukses tidak ada.
5. Jalankan ulang satu eksperimen segar dengan panduan [LIVE](LIVE.id.md) bila GPU tersedia. Catat ID, prediksi sebelum eksekusi dan satu kegagalan yang Anda periksa sendiri.

## Demonstrasi perbandingan Pi dan TEOHE

```sh
pixi run node cli.mts compare data/raw/confirm-lfm3.jsonl
```

Perintah tersebut memutar ulang pengujian dari arsip, memeriksa urutan dan menghitung tabel. Periksa jumlah lulus dalam tabel per soal dengan menjumlahkan sendiri baris yang bertanda Lulus.

**Mengapa masih memakai Pi di dalam TEOHE?** Pi adalah sarana yang menghubungkan pekerja dengan model. Eksperimen ini mempertahankan sarana dan model yang sama, lalu membandingkan cara mengambil keputusan di sekelilingnya. Baseline Pi hanya memanggil pekerja sekali tanpa alat. Penelitian ini tidak mengukur semua kemampuan Pi di repositori sungguhan.

**Dari mana satu kemenangan berasal?** Ikuti jejak `dispatch`, `completion` dan `check` dalam arsip. Bila pekerja berhasil pada revisi pertama, pemilih belum dipanggil. Bila berhasil pada panggilan keempat, periksa `policy.adaptive.proposal` dan `policy.evolution.decision`. Pisahkan keberhasilan instruksi pilihan dari penggunaan aturan cadangan.

**Mengapa tidak mengulang konfirmasi sampai skornya bagus?** Sesudah melihat hasil satu set, rancangan berikutnya dapat menyesuaikan diri terhadap kekhasan soal itu. Pengukuran utama karena itu memakai satu jadwal yang ditentukan sebelumnya. Seluruh revisi untuk memperbaiki metode dilakukan pada bagian pengembangan. Set yang sudah pernah dilihat tidak dapat menjadi bukti independen lagi bagi revisi selanjutnya.

**Apa arti seri?** Dua metode bisa sama-sama berhasil atau sama-sama gagal. Laporkan skor mentah dan pasangan yang berbeda. Dua belas soal buatan dengan tipe masukan serupa belum cukup untuk mengklaim kesetaraan umum.

## Pertanyaan yang patut dilatih

**Apakah judul berarti semua pekerjaan merancang harness sudah hilang?** Judul menyatakan pertanyaan ambisius. Ruang kebijakan, grammar, pemeriksa, dan protokol masih dirancang manusia dengan bantuan AI. Pilot hanya menguji sebagian otomatisasi.

**Apa bedanya evolusi dan retry?** Retry memperbaiki teks jawaban pada tugas yang sama. Evolusi harus menghasilkan aturan lain yang dapat dipakai kembali, memiliki induk, dan memberi manfaat pada validasi terpisah. Pencatatan perubahan saja tidak membuktikan manfaat.

**Apa arti skor nol?** Tidak ada jawaban yang memenuhi seluruh kontrak pada kondisi itu. Kesalahan bisa berasal dari format, pemotongan keluaran, rumus, batas waktu atau layanan. Periksa trace sebelum menafsirkan kemampuan model.

**Apakah SoL-Pi terbukti buruk?** Tugas singkat tidak memicu penghematan untuk observasi panjang. Menambahkan skema alat mengubah konteks model kecil. Desain ini tidak mengukur performa SoL-Pi lengkap pada pekerjaan nyata.

**Mengapa memakai Wasm?** JavaScript bebas di proses host dapat mengakses lingkungan eksperimen. Di sini parser membatasi apa yang dapat ditulis, runtime terpisah membatasi efek, dan penguji tetap di host. Risiko kegagalan runtime atau implementasi masih ada.

**Apakah checksum menjamin rekaman dibuat oleh model?** Checksum mendeteksi perubahan terhadap referensi. Penyerang yang mengganti seluruh berkas dan semua hash sekaligus tidak dihentikan oleh checksum saja. Replikasi independen, pengawasan dan penandatanganan arsip diperlukan untuk kepercayaan lebih tinggi.

**Bagaimana mengetahui titik impas?** Pelajari `breakEven`, lalu hitung lagi dengan penghematan nol. Penghematan belum terbukti ketika kualitas turun atau biaya per sukses tidak tersedia.

**Apa kontribusi pribadi saya?** Jelaskan hanya keputusan, pengujian dan penilaian yang betul-betul dilakukan sendiri. Catat bantuan AI dan patuhi kebijakan kampus. Narasi di atas adalah draf latihan, bukan pernyataan telah melakukan eksperimen sendiri.

**Mengapa masih perlu shadow jika sudah ada retry?** Retry murah karena tidak membayar pemilih. Shadow membayar pemilih, membaca usulan dan menjalankan validasi yang sama dengan template. Hanya instruksi tambahannya yang ditahan. Bandingkan dua catatan `sheets` pada pengulangan pertama di [arsip](../data/raw/matched-lfm3.jsonl). Identifikasi teks yang diterima pekerja dan jelaskan mengapa ekspresi yang benar diikuti uraian tetap ditolak.

**Apakah batch empat membuat jawaban empat kali lebih cepat?** GPU menyelesaikan lebih banyak token jika empat permintaan pendek datang bersama. Di data ini laju dekode per pengguna berkisar 14 token per detik. Periksa [rumus dan contoh](adr/batch.id.md). Kualitas penyelesaian tugas harus diukur dengan penguji kode terpisah.

## Mengapa membandingkan dengan Retry?

Jalankan dua contoh berikut dari akar proyek setelah reproduksi. Keduanya memeriksa semua percobaan dalam arsip, kemudian hanya menampilkan satu soal. Ganti `fence` dengan ID lain dari tabel laporan. Angka di awal baris respons menunjukkan urutan panggilan pekerja.

```sh
pixi run node cli.mts explain-transfer data/raw/transfer-lfm3.jsonl fence
pixi run node cli.mts explain-transfer data/raw/transfer-qwen-coder.jsonl fence
```

Jika model mendapat kesempatan tambahan, ia bisa memperbaiki kesalahannya hanya dengan membaca hasil tes. Retry mengukur seberapa jauh cara sederhana itu berhasil. Pada uji transfer, model mulai dengan satu jawaban. Jika gagal, model menerima jawaban terakhir beserta umpan balik publik. Ia bisa merevisi hingga tiga kali. Saat jawaban lolos pemeriksaan publik, proses berhenti. Tes privat hanya menilai jawaban akhir.

**Contoh untuk latihan.** Misalkan model menulis `x + y` di baris pertama lalu penjelasan di baris kedua. Retry memeriksa seluruh teks. Retry + format dan v4 dapat memeriksa baris pertama dengan aturan yang sudah dikunci. Jika seluruh respons tetap gagal, v4 mencoba satu perubahan per kandidat, misalnya mengganti operator. Semua kandidat diuji dengan contoh publik. Jika kandidat pertama yang lolos ternyata gagal pada tes privat, percobaan tetap dihitung gagal. Contoh ini hanya ilustrasi. Gunakan jejak dari perintah tadi sebagai bukti saat sidang.

**Apa yang dipelajari model?** Bobot tidak berubah. V4 menambah prosedur pemeriksaan dan pencarian yang ditulis peneliti. Kenaikan skor sistem tidak cukup untuk membuktikan agen sudah mampu mengembangkan strateginya sendiri.

**Mengapa perlu dua model dan empat metode?** Gunakan tabel dua model di laporan. Bandingkan v4 dengan Retry pada kolom model yang sama. Lalu bandingkan dengan pemformatan saja dan pencarian tanpa model. Jika pencarian tanpa model sudah sering berhasil, sebagian pekerjaan memang dapat diselesaikan dengan aturan. Periksa juga jumlah kandidat, token dan waktu. Dua belas soal yang sama pada dua model tetap dua belas keluarga.

**Apa syarat agar model lain bisa dipakai?** Strategi menerima teks lewat fungsi yang sama. Adapter memeriksa identitas dan tokenizer setiap model. Jelaskan [syarat runtime](adr/portable.id.md), lalu tunjukkan [cara mengulang eksperimen](LIVE.id.md). Kemampuan menjalankan model dan keberhasilan menyelesaikan soal adalah dua pertanyaan berbeda.

## Kapan boleh mengatakan TEOHE mengungguli Pi?

Pi adalah perangkat lunak yang menjalankan interaksi dengan model. Di sini semua strategi berbasis model menggunakan Pi sebagai jalur komunikasi. Istilah **Pi satu panggilan** berarti menjalankan Pi tanpa ekstensi dan alat, meminta satu jawaban lalu langsung menilainya. TEOHE mengubah proses setelah model menjawab. Kesimpulan hanya berlaku untuk konfigurasi tersebut.

Pada perbandingan v3, lihat blok Pi yang dijalankan sendiri pada soal lama. Pada transfer v4 dengan LFM3 dan Qwen, angka awal berasal dari penilaian ulang jawaban pertama Retry. Pada Nanbeige, ada blok tersendiri berisi 12 panggilan Pi pada soal transfer. Periksa `data/supplement/nanbeige-pi.jsonl` dan `data/supplement/nanbeige.jsonl`. Jalankan perintah untuk [studi tambahan](LIVE.id.md) lalu baca tabel menang, seri, kalah dari sisi v4.

Perhatikan tiga pertanyaan berbeda.

1. Jika Pi gagal dan Retry lulus, apakah revisi biasa sudah cukup? Periksa giliran pertama yang lulus.
2. Jika Retry gagal dan v4 lulus, apakah Retry + format juga lulus? Jika ya, pengaruh edit lokal belum terlihat pada soal tersebut.
3. Jika hanya pencarian yang berhasil, apakah metode tanpa model menyelesaikan soal yang sama? Periksa apakah draf model memberi tambahan dibandingkan kode awal.

Keberhasilan satu metode pada sampel dapat ditunjukkan dengan hitungan. Klaim umum memerlukan soal baru, replikasi independen dan analisis ketidakpastian. Kuantisasi NF4 pada Nanbeige juga menjadi alasan untuk menahan kesimpulan mengenai peringkat kemampuan antar model.

## Menjelaskan target waktu dan biaya kepada penguji

Buka grafik pertama di laporan. Pilih waktu, kemudian token. Lihat kolom jumlah lulus sebelum membaca panjang batang. Metode yang terlalu cepat menyerah bisa mencatat waktu total rendah. Waktu per keberhasilan memperhitungkan waktu yang habis untuk jawaban gagal.

Contoh pada blok Nanbeige pertama, v4 memakai 91,235 detik untuk 10 soal yang lulus. Waktu per keberhasilan menjadi 9,12 detik. Pi memakai 48,303 detik untuk 6 soal yang lulus atau 8,05 detik per keberhasilan. V4 memberi empat penyelesaian tambahan. Untuk pembanding ini waktu per keberhasilannya masih lebih tinggi. Retry memakai 132,921 detik untuk enam penyelesaian atau 22,15 detik per keberhasilan. Keputusan tentang efisiensi bergantung pada pembanding.

**Apakah memakai Claude Code berarti menguji Claude?** Seluruh CLI pada tabel delapan konfigurasi memakai Nanbeige. Nama CLI menandai program yang membentuk pesan dan mengelola respons. Tahap ini tidak memanggil layanan Claude, DeepSeek, atau MiniMax. Untuk menyebut model frontier tertentu lebih hemat, perlu menguji model dan *effort* itu sendiri, menghitung harga masukan, cache dan keluaran, serta mengukur biaya adaptasi.

**Apa batas keadilannya?** Semua metode menerima soal, model dan penguji yang sama. Satu kelompok mengirim tepat satu permintaan. Kelompok lain boleh merevisi dan menguji kandidat. Perbandingan antarkelompok mengukur kebijakan lengkap termasuk kesempatan tambahan. Kontrol Retry + format membantu memisahkan manfaat aturan pemformatan dari pencarian lokal. Angka satu panggilan tanpa alat tidak mewakili mode agen yang dapat membuka berkas, menjalankan tes atau memanggil alat.

**Bagaimana menilai model yang lebih kuat?** Sebelum mencoba, catat hipotesis dan pilih tugas repositori yang belum pernah dipakai saat pengembangan. Ukur selisih berpasangan pada anggaran yang sama. Jika sebagian besar soal sudah lulus pada kesempatan pertama, ada sedikit ruang untuk menambah jumlah lulus. Kinerja pada tugas singkat belum menjawab hasil tugas panjang.

## Cara menjelaskan keputusan v5

**Mengapa mengubah urutan?** Jika kode awal hanya perlu perubahan satu langkah, memanggil model empat kali sebelum mencoba perbaikan itu bisa membuang waktu. V5 memeriksa kode awal lebih dulu. Jika hanya satu kandidat lolos setelah semua kemungkinan lokal diperiksa, v5 mengirimkannya langsung. Jika ragu, v5 memanggil Retry + format. Seluruh keputusan memakai tes publik. Tiga contoh publik memungkinkan sistem belajar dari kesalahan tanpa melihat delapan kasus privat.

**Kapan ini berhasil?** Jalankan `pixi run node cli.mts explain-fresh data/fresh/lfm3.jsonl seat`. Untuk kursi pada baris x kolom y, ada x−1 baris penuh sebelumnya. V5 mengganti x menjadi x−1, lalu lulus seluruh pemeriksaan tanpa panggilan model. Biaya token nol pada soal ini. Waktu pemeriksaan tetap masuk anggaran.

**Mengapa masih gagal?** Ganti `seat` dengan `snap`. Perintah itu memperlihatkan rumus v5 yang memakai x+1 untuk pembulatan. Ketika x = 8 dan y = 5, 8 berjarak 2 dari 10 dan 3 dari 5. Rumus mengembalikan 5. Kesalahan ini lolos ketiga contoh publik. Jangan mengubah penguji atau menambah contoh tersebut ke prompt untuk menaikkan nilai setelah eksperimen.

**Apa yang dikorbankan?** Periksa `circuit`. Draf LFM3 mengandung `Math.ceil((x*y)/(x+y))`. V4 bisa mencoba menghapus pembulatan dari draf model. V5 hanya menjalankan pencarian pada kode awal. Ia kehilangan kesempatan memperbaiki draf tersebut. Perbandingan ini melibatkan perubahan sumber kandidat dan urutan. Jangan menyimpulkan bahwa urutan sendirian menyebabkan selisih.

**Apa kontribusi ilmiahnya?** Pertanyaan yang diuji adalah kapan aturan tambahan membayar biaya komputasinya. Bandingkan v5 dengan Retry + format untuk mengukur dampak pemeriksaan awal, dengan pencarian tanpa model untuk menilai peran model, dan dengan v4 untuk menilai kompromi kedua rancangan. Pisahkan [diagnostik masukan baru](adr/fresh-challenge.md), [penyaringan batas biaya](adr/fresh-budget.md) dan [simulasi kelanjutan](adr/fresh-residual.id.md) dari perbandingan langsung. Dua belas soal tetap dua belas unit pembanding per model. Hasil dari dua model di soal yang sama tidak membuat 24 keluarga independen.

## Cara menjelaskan keputusan V6

**Apa yang diuji?** Bandingkan V6 dengan V4 pada delapan soal yang sama. Apakah V6 tetap lulus setiap soal yang diluluskan V4 dan menurunkan waktu serta token per solusi? Jika ada satu keberhasilan lama yang hilang, syarat tersebut gagal sekalipun skor total meningkat. Perbandingan tambahan meliputi Pi satu kali, Retry sampai empat kali, Retry dengan pemformatan, V5 dan V6 lokal tanpa model.

**Mengapa mengubah urutan?** V4 dapat mencoba revisi berulang sebelum melakukan perubahan sederhana sendiri. V5 mendahulukan pencarian tetapi kehilangan kesempatan memperbaiki draf. V6 memberi jatah awal 16 kandidat pada kode asal, lalu bergantian mencoba perubahan draf dan kode awal. Pengulangan dua draf serta umpan balik identik menghentikan permintaan model. Konsekuensinya V6 dapat melewatkan revisi ketiga yang sebenarnya berguna.

**Bagaimana membaca satu soal?** Jalankan `pixi run --locked node cli.mts explain-v6 data/v6/lfm3.jsonl py-search`. Pencarian biner sudah memeriksa indeks x. Jika nilai target lebih besar, x dan semua indeks sebelumnya tidak mungkin cocok. Awal baru harus x+1. Mengembalikan x dapat mengulang interval yang sama. Melompati dua indeks dapat membuang solusi. Periksa jumlah panggilan, putusan dan jawaban akhir masing-masing strategi. Bedakan perbaikan oleh model dengan keberhasilan yang juga dicapai kontrol lokal.

**Bagian mana yang berubah sendiri?** Hanya urutan empat operator. Program induk memakai 36 pemeriksaan dan usulan 35 pada empat soal lama, keduanya lulus tiga. Di validasi, induk butuh satu pemeriksaan dan usulan dua. Aturan penerimaan menolak tambahan biaya itu. Inilah contoh rollback yang dapat dijelaskan dari jejak. Pengembang tetap merancang operator, kontrak dan batas. Bobot model tetap sama.

**Bagaimana menghitung biaya?** Jumlahkan waktu semua percobaan, tambahkan sekali waktu kalibrasi untuk varian V6, lalu bagi jumlah yang lulus. Jangan membuang biaya kegagalan. Token mencakup masukan dan keluaran model. Waktu mesin dengan GPU lokal dan token tidak cukup untuk memperkirakan tagihan API layanan lain.

**Sejauh mana ini menguji kode asli?** Model mengisi satu ekspresi numerik di lokasi yang diketahui. Penguji utama memakai enam contoh pengembangan dan delapan kasus privat per soal. [Diagnostik tambahan](adr/v6-integration.md) memeriksa jawaban akhir dalam fungsi sumber dengan delapan skenario lain per soal. Dependensi JavaScript dibatasi, operasi Python memakai interpreter aritmetika, dan `FromPercent` hanya mencakup fraksi 3/8. Jangan menyebut hasilnya skor resmi QuixBugs atau perbaikan Phaser lengkap.

## Lembar latihan pemilik

- Pilih satu keputusan, misalnya membuang usulan yang gagal format atau menambah retry. Tulis dua alternatif, risiko masing-masing dan tes pembeda.
- Tulis tanggal dan ID eksperimen yang Anda jalankan ulang, hasil yang diperkirakan dan hasil aktual.
- Pilih satu percobaan gagal. Tulis keluaran, bagian kontrak yang dilanggar, implikasi terhadap klaim, dan satu percobaan lanjutan yang tetap adil.
