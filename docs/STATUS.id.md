# Status pengumpulan awal · TEOHE 0.2.0

[English](STATUS.md) · Bahasa Indonesia

Pembaruan 30 Desember 2026 WIB. Studi awal diukur dari HEAD `67d68e1` ditambah berkas kerja. Kedua manifest V6 mencatat `5510706` ditambah berkas kerja. Identitas Git pada log tetap mencerminkan keadaan saat pengukuran. Deadline awal 30 Desember, jam belum ditetapkan. Status ini membedakan kelulusan perangkat lunak dari kelulusan jawaban AI.

## V7 · Pilot per profil

[Panduan V7](V7.id.md) memisahkan eksperimen CPU yang berjalan lewat `pixi run reproduce` dari pilot GPU. Rencana dan kode pengukuran dikunci pada `aaf8f05`. Pengujian awal Qwen sebelum commit ini telah menyelesaikan 18 percobaan tanpa galat setelah perbaikan direktori cache Windows. Seluruh strategi menyelesaikan satu dari dua tugas. Validasi mempertahankan 16 pemeriksaan awal. Pengukuran sebelum commit merupakan bukti pengembangan. Laporan dari checkout bersih yang bersangkutan menjadi acuan pengumpulan. Klaim tentang arsip dan rilis di bagian historis di bawah tetap terkait dengan revisinya.

## Cara membaca riwayat ini

Catatan milestone 0–12 mempertahankan nama perintah dan hasil pada saat pengukuran. Di versi saat ini, gunakan `pixi run reproduce-offline` untuk analisis arsip yang dahulu disebut `reproduce`. Tugas `pixi run reproduce` sekarang juga menjalankan demo CPU. Lihat [perintah terkini](toolchain.id.md) dan [panduan tiga menit](SIDANG.id.md).

## Milestone 0 · Audit sebelum implementasi

Empat spesifikasi pada paket lokal dibaca sebelum penyalinan kode. Paket asli dikecualikan dari Git. `git status --short --branch` menunjukkan main mengikuti origin/main, README dan LICENSE sudah diubah pengguna serta paket awal belum terlacak. Judul README dan atribusi lisensi dipertahankan. Tidak ada commit baru atau perubahan di Pi global.

| Pemeriksaan sekitar 18.55 WIB | Hasil dan keputusan |
|---|---|
| `Get-CimInstance Win32_OperatingSystem`, `Get-CimInstance Win32_Processor`, `Get-PSDrive` | Windows 11 Pro build 28000, Ryzen 7 7435HS, RAM 16 GiB, sekitar 2 GiB RAM tersedia, ruang D sekitar 57 GiB dan C sekitar 46 GiB. Operasi tulis berhasil di checkout dan direktori sementara. |
| `nvidia-smi` | RTX 4060 Laptop 8.188 MiB, terpakai 2.047 MiB saat audit, driver 621.40 dan CUDA UMD 13.5. Ketersediaan aktual berubah selama pekerjaan. |
| `Get-Command`, `Get-NetTCPConnection -State Listen` | WSL, Docker, nvcc, sglang dan vllm tidak ditemukan di PATH. Tidak ada listener di port umum yang diperiksa 8000, 30000, 1234, 8080, 11434 dan 8888. Tidak mengubah fitur Windows. |
| `node -v`, `npm -v`, `python -V`, `pixi --version`, `git --version` | Node sistem 26.7.0, npm 12.2.1, Python 3.12.10, Pixi 0.87.0, Git 2.55.0.windows.5. Python awal memiliki torch 2.5.1+cu121 dengan CUDA aktif dan Transformers 4.48.3. |
| Inventaris model, `node cli.mts doctor` | Dua berkas lokal LFM3 GGUF BF16 dan Q8_0 tidak digunakan. Pi 1.12.0 dan SoL-Pi 9f549646 terdeteksi. File kunci pada checkout global berbeda, sehingga live memakai clone sumber tersendiri. |
| Dari paket awal, `node --test tests.mts`, `node cli.mts demo`, `node cli.mts smoke`, `node --test integration.mts` | 8 tes unit lulus, satu integrasi lulus. 9 simulasi menghasilkan 11 permintaan. Pi menawarkan daftar kosong dan Sol menawarkan obs_recall. Semuanya sintetis. |
| `pixi install --locked`, `pixi run --locked reproduce` dari paket awal | Lulus tetapi menggunakan Node PATH dan simulasi, tanpa laporan. Perbaikan berikutnya mengunci toolchain dan memasukkan pemeriksaan data. |

## Milestone 1 · Ekspresi kode dan penilaian privat

- **Perubahan.** Tugas stok, lembar label dan indeks siklis dimulai dari ekspresi JS yang salah. Pengendali membuat salinan berkas per pengujian dan mengeksekusi ekspresi yang lolos grammar di QuickJS Wasm. Satu port QuixBugs terpisah memakai masukan berlisensi MIT.
- **Alasan.** Parnas mendukung pemisahan keputusan. Risiko overfit patch pada QuixBugs mengharuskan pengujian privat baru. Penilai hanya dipegang controller.
- **Bukti.** `pixi run node --test tests/sandbox.test.mts tests/quix.test.mts`. Cek kode awal gagal, patch tepercaya lulus dua kali dan jawaban yang hanya cocok contoh gagal privat.
- **Batas.** Belum ada edit multi-file, instalasi dependensi usulan agent, atau sandbox untuk repositori Python lengkap.

## Milestone 2 · Inferensi dan pengukuran

- **Perubahan.** Server lokal native Transformers 5.27.1 dan PyTorch 2.10.0+cu128 memakai Python 3.12.15 terpisah. SHA-256 bobot, tokenizer dan template cocok. Probe XML untuk lookup berhasil tanpa menjalankan alat. Mesin tidak memakai llama.cpp.
- **Alasan.** SoL-Pi dan HarnessTax memerlukan bukti permintaan efektif. BATS memotivasi reservasi sumber daya di luar agent. Waktu percobaan mencakup Pi dan penguji.
- **Bukti.** `pixi run node cli.mts audit data/raw/pilot-lfm3.jsonl` mengulang 36 percobaan dan 63 panggilan. Pi dan retry masing-masing lulus 3/9. Sol dan TEOHE lulus 0/9. Sembilan perubahan TEOHE gagal grammar. Ulangan stok terpisah di `clean-pair` mengonfirmasi dua pengulangan dari kondisi baru.
- **Batas.** Saat memuat bobot, dua permintaan diagnostik awal melewati batas tunggu 120 dan 60 detik. Probe HTTP pertama menolak bentuk pesan array sebelum normalisasi diperbaiki. Semua itu terjadi sebelum jadwal pilot. Antara 19.19.45 dan 19.20.43 WIB, dependensi tes sempat dipasang pada clone sementara SoL-Pi yang dipakai pilot. Dependensi itu dipindah ke clone pengujian, kebersihan diverifikasi dan percobaan tidak dibuang. Ulangan bersih mendapat nama terpisah. Jangan menarik kesimpulan peringkat waktu.
- **Contoh biaya.** Jumlah durasi percobaan pilot sekitar 374,3 detik tanpa waktu pemuatan server. Ini observasi pada mesin ini. Aktivitas desktop dan beban lain berubah.

## Milestone 3 · Perubahan kebijakan dan delegasi

- **Perubahan.** Registri mencakup evolusi, revisi, delegasi, pemilihan tim dan perubahan fungsi JS terbatas. Pengusul, evaluasi dan keputusan menerima atau membatalkan tercatat. Mode belajar memisahkan transfer lintas tugas dari adaptasi dalam satu tugas.
- **Alasan.** SylphAI dan Hierarchical Self-Improvement memberi loop bertingkat. Meta-Harness memotivasi arsip bukti. Exo membatasi otoritas perubahan. SHIFT, Teams dan HCL mengarahkan percobaan delegasi dan pembelajaran. Rincian per paper di [peta riset](RISET.id.md).
- **Bukti.** Kelima kontrol dicoba pada stok dalam `controls`. Council kehabisan jatah 24 panggilan tanpa lolos. Latihan tabular tercatat di `rl-lfm3`, router di `router-lfm3` dan seleksi dua tingkat di `b3-lfm3`. Jalur B3 mempertahankan revisi induk. Uji dengan model mengonfirmasi alur kerja, sementara efektivitas perlu bukti pada tugas baru.
- **Batas.** Tidak ada klaim pelatihan GRPO, replikasi penuh SHIFT, atau evaluasi model kedua. SoL-Pi lengkap diuji melalui event sintetis. Tidak ada alat bebas aktif di jalur model.

## Milestone 4 · Reproduksi dan audit

- **Perubahan.** Data mentah, turunan, log dan laporan dipisahkan. `data/index.json` mengunci katalog dan hash. CI mendefinisikan pekerjaan Windows dan Linux. Quarto merender laporan dan presentasi.
- **Alasan.** Rubrik Khan Lab menekankan perhitungan ulang dan sumber yang bisa ditelusuri. Periksa [ADR engineering](adr/engineering.id.md) dan [toolchain](toolchain.id.md).
- **Bukti.** Jalankan `pixi install --locked` lalu `pixi run reproduce`. Tes negatif menggagalkan arsip hilang, checksum salah, skema asing, urutan salah dan perubahan skor walaupun checksum dihitung ulang.
- **Batas.** Pada tahap ini perubahan belum masuk commit sehingga klon publik saat itu belum memuat hasil ini. Verifikasi lokal memakai clone HEAD baru ditambah berkas sumber yang terlihat oleh Git. Tidak ada klaim GitHub Actions atau reproduksi pihak ketiga telah berjalan.

## Rekaman verifikasi awal 29 Desember 2026

Katalog mencakup 12 arsip pengembangan dan 244 panggilan model yang terekam. Jumlah ini tidak mencakup probe awal atau fixture. Identitas model dan hash data ada di setiap header dan katalog. Perintah analisis memeriksa seluruh berkas, menjalankan ulang strategi dari respons tersimpan dan memeriksa skor. Tidak ada permintaan ke provider berbayar. Server dihentikan setelah pengumpulan, sehingga GPU tidak lagi menahan bobot.

| Arsip | Perintah atau pemeriksaan | Makna |
|---|---|---|
| `pilot-lfm3`, `clean-pair`, `controls` | `pixi run node cli.mts audit data/raw/controls.jsonl` | Perbandingan utama, pengulangan bersih dan lima kontrol. Perbedaan ukuran sampel tidak boleh diabaikan. |
| `ablation-plain`, `bounded` | `pixi run node cli.mts audit data/raw/bounded.jsonl` | Tanpa ekstensi. Pada sheets model memilih digit 1. Pengendali membentuk patch `failed ? 1 : 0`, memeriksa kedua cabang, mengeksekusi kebijakan, lalu membatalkan karena skor pengembangan tidak naik. Model memilih alternatif yang ditentukan peneliti. Ia tidak menulis program JS bebas. |
| `quix-lfm3` | `pixi run node cli.mts quix replay data/raw/quix-lfm3.jsonl` | Keempat jawaban pada port JS gagal. Tidak ada skor benchmark Python resmi. |
| `router-lfm3`, `rl-lfm3`, `b3-lfm3` | `pixi run node cli.mts learn replay data/raw/b3-lfm3.jsonl` | Latihan dan evaluasi beku terpisah. Pembaruan parameter tabel tidak menjamin keberhasilan pada stok. |
| `stream-lfm3`, `reverse-lfm3` | `pixi run node cli.mts learn replay data/raw/reverse-lfm3.jsonl` | Dua urutan tahap dari memori kosong. Tidak ada kandidat lolos. Nilai forgetting nol terjadi bersama skor probe nol. |
| `mechanisms` | `pixi run node cli.mts audit data/raw/mechanisms.jsonl` | Satu uji tiap variasi pada stok. Termasuk perencanaan, verifikasi, penelusuran arsip, seleksi Pareto dan kesadaran kuota. Belum cukup untuk mengestimasi efek. |

Pada Windows, `pixi run reproduce` mengembalikan exit 0, memeriksa TypeScript, format dan lint, serta menjalankan 58 tes tanpa kegagalan. Integrasi opsional Pi dengan SDK lokal 1.12.0 dan probe terpisah empat mekanisme SoL-Pi juga lulus dengan masukan sintetis. Delapan slide dan laporan dirender, lalu tampilan pembuka laporan serta tabel pilot pada slide kelima diperiksa di Chrome. Angka dapat direproduksi tanpa server.

Perintah untuk dua snapshot adalah `pwsh -File scripts/verify-clean.ps1 -Offline`. Tiap clone berasal dari HEAD lokal dengan 124 berkas sumber dan data saat pengujian, tanpa environment lama. Cache paket dipakai kembali. Bandingkan `data/derived/SHA256SUMS`, khususnya hash `summary.json` yang diharapkan `1e16f015f5b396add850ce89a44aa840955eb39d4f89e0ae01faa0ddc298d753`. Perubahan dokumentasi sesi setelah verifikasi tidak memengaruhi perhitungan. Beberapa skrip dan strategi juga ditambahkan setelah pilot pertama, sehingga tidak semua hash sumber dari pilot pertama identik dengan pohon terakhir. Hash penilai dan replay keputusan tetap diperiksa.

## Milestone 5 · Uji pembanding dan kapasitas GPU pada 30 Desember

**Pertanyaan.** Bagaimana kita tahu perbedaan skor berasal dari instruksi yang dipilih, jika satu strategi diberi lebih banyak panggilan untuk berpikir? Berdasarkan [Wang dkk.](https://arxiv.org/html/2607.12227v4), kontrol baru menghabiskan panggilan pemilih yang sama tetapi menahan instruksinya. Lihat [protokol berpasangan](adr/matched.id.md). SHA-256 dokumen sebelum dan sesudah pengukuran adalah `986cc1d7f04e74ae0491d1afb572f06e91108068732cc86f20c5135f7b12439c`. Ini bukti lokal, tanpa cap waktu pihak ketiga.

**Bukti model.** `matched-lfm3` menambah 18 percobaan, 48 panggilan dan 171,338 detik waktu percobaan. Katalog kini memuat 13 arsip tugas dengan 292 panggilan, ditambah satu arsip kapasitas GPU terpisah. Jumlah panggilan meliputi semua peran. Jumlah tugas independen jauh lebih kecil. Periksa hasil dengan `pixi run node cli.mts audit data/raw/matched-lfm3.jsonl`.

| Pi tanpa ekstensi | Lulus tes privat | Panggilan | Token input dan output | Detik |
|---|---:|---:|---:|---:|
| Retry langsung | 4/6 | 12 | 2766 | 41,916 |
| Shadow, instruksi ditahan | 4/6 | 18 | 3726 | 59,487 |
| Template, instruksi diterapkan bila sah dan perlu | 2/6 | 18 | 3926 | 69,935 |

Semua enam pasangan cocok untuk jawaban awal dan pemilihan. Pada dua ulangan soal `sheets`, model memilih 1 dan instruksi tambahan benar-benar terkirim. Pekerja memasukkan uraian setelah rumus sehingga kontrak gagal. Kedua kontrol mengirim rumus saja dan lulus. Empat pasangan lain tidak menguji pengaruh instruksi karena pemilih mengirim usulan tidak sah. Selisih deskriptif seluruh pasangan sebesar −33,3 poin persentase berasal dari satu soal. Hasil ini tidak dapat digeneralisasi. Penguji dan batas sumber daya mempertahankan hash `4b3b196cbc5f063d64512c1835cf00483a113edfb4e3baf61cd57b7f09a3396d`.

**Bukti GPU.** `pixi run node cli.mts batch data/raw/batch-lfm3.jsonl` membaca tiga blok pengukuran setelah pemanasan. Sebanyak 21 dari 21 respons pengukuran mengikuti pola XML. Kapasitas agregat batch 1, 2 dan 4 masing-masing 13,62, 29,13 dan 54,36 token/detik. [Cara hitung dan keterbatasan](adr/batch.id.md) menjelaskan mengapa waktu penyelesaian tugas belum tentu ikut membaik.

**Verifikasi.** Pemeriksaan awal menemukan perbedaan hash adapter saat replay pembelajaran. Kode yang terikat pada percobaan dipulihkan dan validasi probe dipindah ke batas manifest. Pemeriksaan ketat sumber tetap aktif. Pengujian berikutnya meluluskan 63 tes, TypeScript, format, lint dan analisis 14 arsip. Hash `summary.json` kini `0fc4d3a755f0a7d4b3e3b8cff9030f279fcb4c190a5abccaf61e549f3090d5ee`. Angka lama di atas hanya berlaku bagi versi 12 arsip. Server sementara sudah ditutup. Tidak ada klaim tentang model atau mesin lain.

## Milestone 6 · Perbaikan bertahap pada soal pengembangan

**Masalah.** TEOHE awal menambahkan skema alat dan meminta usulan kebijakan pada setiap soal, termasuk saat pekerja pertama sudah lulus. Pilot belum memisahkan manfaat kesempatan kedua dari manfaat perubahan kebijakan. Kesempatan revisi lebih murah daripada selalu meminta diagnosis.

**Perubahan.** [Strategi adaptif](../src/adaptive.mts) memakai Pi tanpa ekstensi dan mempertahankan jawaban yang sudah lolos contoh publik. Ia meminta satu revisi saat diperlukan. Jika dua jawaban gagal, TEOHE v2 meminta model memilih instruksi berikutnya. TEOHE v3 menambah contoh klasifikasi kegagalan dan aturan cadangan. Pemilih mengusulkan digit, pengendali membangun ekspresi kebijakan terbatas dan memeriksa kedua cabang dalam QuickJS. Keberhasilan aturan cadangan dilaporkan terpisah. Penilaian ekspresi tetap memakai teks lengkap yang diberikan pekerja.

**Dasar.** [Wang dkk.](https://arxiv.org/html/2607.12227v4) mengingatkan bahwa revisi dengan feedback dapat menjelaskan peningkatan skor. Kontrol `retry4Plain` karena itu mengalokasikan hingga empat panggilan bagi pekerja. TEOHE v3 dapat membelanjakan satu panggilan untuk memilih kebijakan. Pemisahan usulan dan pengujian mengikuti gagasan [Exo](https://arxiv.org/html/2611.00463v1). Tiga pilihan dan aturan cadangan masih ditentukan peneliti.

**Bukti.** Kedua putaran di bawah memakai tiga soal pengembangan yang sama. Setiap konfigurasi dipanggil kembali melalui Pi. Waktu dan token mencakup kegagalan.

| Arsip | Metode | Lulus | Panggilan | Token | Detik |
|---|---|---:|---:|---:|---:|
| adaptive-dev | Pi | 1/3 | 3 | 611 | 9,548 |
| adaptive-dev | Retry | 2/3 | 7 | 1931 | 35,340 |
| adaptive-dev | TEOHE v2 | 2/3 | 7 | 1781 | 34,142 |
| guided-dev | Pi | 1/3 | 3 | 611 | 9,732 |
| guided-dev | Retry | 2/3 | 7 | 1931 | 33,012 |
| guided-dev | TEOHE v3 | 2/3 | 7 | 1728 | 29,230 |

Jawaban awal lulus pada stok. Pada lembar label, umpan balik cukup untuk mengubah pembulatan ke atas. Indeks siklis tetap gagal. Di soal terakhir pemilih v2 menulis paragraf panjang. Pemilih v3 menghasilkan digit 3 yang sah, namun pekerja tetap menambah penjelasan. **Pada data ini revisi pertama menjelaskan seluruh tambahan keberhasilan.** Pemeriksaan dapat diulang dengan `pixi run node cli.mts audit data/raw/guided-dev.jsonl` dan `pixi run node --test tests/adaptive.test.mts`.

**Batas.** Versi v2 dan v3 adalah strategi eksperimental dalam TEOHE 0.2.0. Membandingkan langsung skor TEOHE awal dari pilot dengan versi baru menggabungkan beberapa perubahan sekaligus. Tidak ada bobot model yang dilatih ulang.

## Milestone 7 · Konfirmasi terhadap Pi pada 12 keluarga baru

**Protokol.** Pada 30 Desember 2026 pukul 00.35.58 WIB, [rencana](../data/confirmation-plan.json) dibekukan dengan SHA-256 `c7db9623feece3ef35921cfd348cae7dc67fcdcc4340027e74ab2583037294a6`. [Keputusan teknis](adr/confirmation.md) dan [soal](adr/confirmation-tasks.id.md) memisahkan pengembangan dari konfirmasi. Dua belas soal disusun sebelum percobaan. Penguji baru hanya berlaku bagi soal tersebut. Penguji pilot tetap memiliki hash lama. Satu model LFM3-1.7B BF16 lokal dijalankan melalui Pi tanpa alat. Masing-masing soal memiliki tiga kasus publik dan delapan privat.

**Bukti.** Seluruh 36 percobaan selesai pada 00.45 WIB tanpa timeout atau galat layanan. Total waktu percobaan 537,237 detik di luar pemuatan model. SHA-256 [log](../data/raw/confirm-lfm3.jsonl) adalah `07918cc084bb56c04ae052347842a1089fa88ff53f9b8cec8ce2c263e8a1216c`. Semua 21 berkas yang terikat protokol cocok ketika diperiksa ulang. Perintah tampilan `compare` dan materi laporan ditambahkan terpisah dari jalur pengukuran. Pemeriksaan kedua dengan Python terhadap data mentah mengonfirmasi jumlah lulus, panggilan, token, waktu, kesamaan prompt dan pasangan menang, seri, kalah.

| Jalur | Lulus | Panggilan | Token | Detik | Detik/lulus | Token/lulus |
|---|---:|---:|---:|---:|---:|---:|
| Pi | 1/12 | 12 | 2874 | 66,576 | 66,576 | 2874 |
| Retry | 4/12 | 43 | 13820 | 260,445 | 65,111 | 3455 |
| TEOHE v3 | 2/12 | 43 | 11882 | 210,216 | 105,108 | 5941 |

**Makna.** Semua prompt dan respons pertama identik per soal. Kesebelas prompt revisi pertama juga identik di antara dua metode yang merevisi. TEOHE v3 menang satu kali atas Pi, seri sebelas kali dan tidak pernah kalah. Selisihnya +8,33 poin persentase. Interval bootstrap deskriptif 95% berkisar dari 0 sampai +25 poin, p eksak dua sisi 1,0. Terhadap retry, TEOHE v3 menang nol, seri sepuluh kali dan kalah dua kali. Selisih −16,67 poin persentase, interval −41,67 sampai 0 poin, p eksak 0,5. Sampel kecil dan sengaja dipilih. Angka ini belum memberi dasar untuk kesimpulan umum atau kesetaraan statistik.

**Apa yang harus dijelaskan saat sidang.** Ketiganya lulus pada `duration`. TEOHE dan retry menambah satu keberhasilan pada `mirror` setelah revisi pertama. Retry juga lulus pada `triangle` dan `series` saat percobaan keempat. Pada sepuluh pemanggilan pemilih, seluruh usulan berupa digit 3. Semua sah, tidak ada yang menambah keberhasilan. Strategi belum memperlihatkan pemilihan yang beragam dan efektif. TEOHE v3 melampaui Pi pada jumlah lulus di sampel ini. Biaya waktu dan token per keberhasilan lebih tinggi. Jika memilih strategi berdasarkan sampel ini, retry bersyarat memberi hasil tertinggi.

**Reproduksi.** Jalankan `pixi install --locked`, `pixi run reproduce-offline`, lalu `pixi run node cli.mts compare data/raw/confirm-lfm3.jsonl`. Seluruh katalog setelah perluasan memuat 16 arsip tugas dengan 424 panggilan ditambah satu arsip pengukuran batch terpisah. Rincian inferensi baru ada di [LIVE](LIVE.id.md). Untuk verifikasi paket sumber lokal, setelah pembuatan kedua ZIP gunakan `pwsh -File scripts/verify-package.ps1 -Offline` dengan cache yang sudah terisi.

## Milestone 8 · Perbandingan v4 dengan Retry pada dua model

**Apa yang berubah.** Pada 30 Desember 2026 WIB, strategi v4 mempertahankan hingga empat panggilan pekerja, menambahkan pemeriksaan format lalu mencoba edit lokal apabila respons pekerja tetap gagal. Tujuannya mengatasi kegagalan format dan biaya kesempatan pemilih v3. Eksperimen ini menguji strategi yang ditulis peneliti tanpa pembaruan bobot. Lihat [metode dan landasan riset](adr/transfer.md), [kontrak adapter](adr/portable.id.md) dan [konstruksi tugas](adr/transfer-tasks.id.md).

**Apa yang dikunci.** [Rencana](../data/transfer-plan.json) ber-SHA-256 `51625b7a9d00d33f3a461db0d206f6882b66737a756cc9317dec947d37b3b3f7` memuat dua profil, 12 keluarga baru, urutan, kode metode dan penguji. Kedua profil menjalankan Pi 1.12.0 tanpa alat, Transformers 5.27.1, PyTorch 2.10.0+cu128 BF16 pada RTX 4060 Laptop. Maksimum per soal 4 panggilan, 16.384 token, 180 detik dan 64 cek kandidat publik. Pengukuran GPU berjalan berurutan. Tidak ada pemilihan ulang hasil. [LFM3](../data/raw/transfer-lfm3.jsonl) selesai pukul 01.12 WIB dengan hash `91ab5b7dab07614b4703acff294192141ebec5fd5db0c47bce375152d8262315`. [Qwen](../data/raw/transfer-qwen-coder.jsonl) selesai pukul 01.16 WIB dengan hash `011490c9c5580660880413d8db1ba9f3ca7c8f58759f6b243edae2bbfb9df481`.

| Profil | Metode | Lulus | Panggilan | Token | Cek publik | Detik |
|---|---|---:|---:|---:|---:|---:|
| LFM3-1.7B | Retry | 8/12 | 30 | 9121 | 30 | 162,520 |
| LFM3-1.7B | Retry + format | 9/12 | 27 | 8181 | 38 | 155,894 |
| LFM3-1.7B | V4 | 9/12 | 27 | 8181 | 172 | 149,379 |
| LFM3-1.7B | Pencarian saja | 2/12 | 0 | 0 | 249 | 0,412 |
| Qwen2.5-Coder-0.5B-Instruct | Retry | 0/12 | 48 | 10328 | 48 | 82,559 |
| Qwen2.5-Coder-0.5B-Instruct | Retry + format | 0/12 | 48 | 10328 | 48 | 74,851 |
| Qwen2.5-Coder-0.5B-Instruct | V4 | 2/12 | 48 | 10328 | 416 | 79,958 |
| Qwen2.5-Coder-0.5B-Instruct | Pencarian saja | 2/12 | 0 | 0 | 249 | 0,426 |

**Cara membaca.** Seluruh 96 percobaan selesai tanpa galat layanan atau timeout. Ada 72 percobaan yang memakai model dan 24 kontrol tanpa model. Jumlah 228 panggilan baru memberi total 652 panggilan dalam 18 arsip tugas, di luar satu arsip batch, probe dan tes sintetis. Durasi percobaan tercatat 705,999 detik atau sekitar 11 menit 46 detik, di luar pemuatan layanan. Ini acuan waktu untuk replikasi, bukan jaminan. Prompt setelah template dan teks pertama ketiga jalur model cocok untuk 12/12 soal di dalam tiap profil. Pada set ini tidak ada jawaban akhir yang lolos publik lalu gagal privat. Tes regresi terpisah tetap memeriksa kemungkinan tersebut.

**Hasil berpasangan.** Pada LFM3, v4 menang 1, seri 11, kalah 0 terhadap Retry. Selisih +8,33 poin persentase, interval bootstrap 95% 0 sampai +25, p eksak dua sisi 1. Enam keberhasilan v4 berasal dari respons utuh, tiga dari pemformatan. Hanya `overlap` yang menambah jumlah lulus dibanding Retry. Pada Qwen, v4 menang 2, seri 10, kalah 0. Selisih +16,67 poin, interval 0 sampai +41,67, p eksak 0,5. Kedua keberhasilan berasal dari edit lokal di `matrix` dan `routes`. Pencarian tanpa model lulus pada dua soal yang sama dalam kedua jadwal. Hasil Qwen tidak menunjukkan nilai tambah draf model atas aturan itu. Pada LFM3, Retry + format memberi skor yang sama dengan v4 dengan 134 cek lebih sedikit. Perbedaan waktu satu kali pengukuran belum menetapkan strategi tercepat.

**Cara membuktikan.** Jalankan `pixi install --locked` dan `pixi run --locked reproduce-offline`. Replay memeriksa strategi dan penguji dari log. Python menghitung ulang biaya serta pasangan dari JSONL dan membandingkannya dengan CSV serta JSON keluaran TypeScript. Untuk pemeriksaan satu tugas, jalankan `pixi run node cli.mts explain-transfer data/raw/transfer-lfm3.jsonl overlap` dan `pixi run node cli.mts explain-transfer data/raw/transfer-qwen-coder.jsonl matrix`. Lihat [LIVE](LIVE.id.md) untuk inferensi baru. Sampel ini tidak mengukur Pi satu panggilan secara terpisah. Perbandingan dengan Pi pada milestone 7 memakai soal lain.

**Verifikasi rilis kerja.** Pada Windows, `pixi run --locked reproduce` meluluskan 87 tes TypeScript dan 5 tes Python, pemeriksaan tipe, format, lint, replay katalog dan audit Python. Quarto menghasilkan laporan serta presentasi. Kedua perintah penjelasan di atas juga dijalankan pada arsip asli. Pengujian otomatis memeriksa alur perangkat lunak. Skor model hanya diambil dari log inferensi nyata. Verifikasi ZIP dan salinan sumber menggunakan skrip di bawah `scripts/`. Belum ada bukti CI jarak jauh berjalan.

**Batas.** Ini uji sistem pada 12 soal pendek dengan satu pengukuran per kombinasi. Kedua interval terhadap Retry mencakup nol. Tidak ada klaim signifikansi, generalisasi ke seluruh model, kemenangan atas seluruh pembanding, atau evolusi kebijakan yang efektif. Pemilihan strategi berangkat dari log pengembangan LFM3. Protokol kini sudah dilihat dan memerlukan soal baru jika strategi diubah. Model tambahan Qwen belum memenuhi sasaran Nanbeige INT4.

## Milestone 9 · Nanbeige4.3-3B dan Pi satu panggilan langsung

**Perubahan dan alasan.** Model ketiga diuji pada set transfer yang sudah diketahui. Pi satu panggilan mendapat blok pengukuran tersendiri. Bobot resmi Nanbeige4.3-3B berukuran sekitar 8,34 GB sehingga digunakan kuantisasi NF4 saat memuat model dengan komputasi BF16. Dua modul arsitektur dan dua shard bobot diverifikasi bersama berkas tokenizer. [Protokol](adr/nanbeige.md) mencatat sumber, keterbatasan dan percobaan pertama yang dihentikan karena sampling. [Rencana awal](../data/nanbeige-initial-plan.json) dipertahankan. SHA-256 [rencana perbaikan](../data/nanbeige-plan.json) adalah `aca5f410c7b208fb62ad7b0550afcf45e2b7b665b51d06adc6d5ca0b49e183d1`.

**Bukti.** Pengulangan lengkap memakai `greedy_search` dengan 154 lapisan linear NF4, dua lintasan dan 22 lapisan Transformer. Seluruh 60 percobaan selesai tanpa galat. Versi greedy mulai pukul 01.55 WIB dan selesai pukul 02.09 WIB pada 30 Desember 2026, termasuk pemuatan awal. [Indeks](../data/supplement/index.json) mengikat dua log dengan checksum. Rekaman memuat 80 panggilan model. Prompt dan teks awal cocok pada kedua belas soal untuk keempat metode berbasis model.

| Jalur | Lulus | Panggilan | Cek kandidat | Token | Detik | Token/lulus | Detik/lulus |
|---|---:|---:|---:|---:|---:|---:|---:|
| Pi | 6/12 | 12 | 0 | 2631 | 48,303 | 438,5 | 8,05 |
| Retry | 6/12 | 30 | 30 | 7693 | 132,921 | 1282,2 | 22,15 |
| Retry + format | 10/12 | 19 | 30 | 4823 | 89,268 | 482,3 | 8,93 |
| TEOHE v4 | 10/12 | 19 | 142 | 4823 | 91,235 | 482,3 | 9,12 |
| Pencarian saja | 2/12 | 0 | 249 | 0 | 0,469 | 0 | 0,23 |

**Interpretasi.** Dibandingkan Pi maupun Retry, v4 menang 4, seri 8 dan kalah 0. Selisih +33,33 poin persentase, interval bootstrap eksploratif 95% +8,33 sampai +58,33, p eksak dua sisi 0,125. Uji eksak hanya memakai empat pasangan yang berbeda. Jangan mengartikan interval bootstrap pada sampel sekecil ini sebagai kepastian. Keempat tambahan berasal dari pemformatan pada `bearing`, `clip`, `days` dan `overlap`. Enam lainnya lulus sebagai respons utuh. Edit lokal tidak menambah kelulusan dan menghabiskan 112 cek kandidat tambahan dibanding Retry + format. V4 menggunakan waktu dan token per keberhasilan lebih rendah dari Retry sekaligus lebih tinggi dari Pi. Kualitas dan efisiensi belum menang bersamaan terhadap semua kontrol.

**Cara memeriksa dan batas.** Ikuti [langkah 7](LIVE.id.md) atau jalankan `pixi run node cli.mts explain-transfer data/supplement/nanbeige.jsonl bearing`. Perbandingan ini berlaku pada satu konfigurasi NF4, tanpa alat, pada tugas pendek yang sebelumnya sudah dipelajari peneliti. Tidak ada pengukuran checkpoint INT4 resmi maupun tagihan frontier.

## Milestone 10 · Biaya dan waktu pada delapan konfigurasi

**Apa yang diuji.** Pada 30 Desember 2026 WIB, server Nanbeige4.3-3B NF4 yang baru memproses seluruh pasangan soal dan konfigurasi dalam urutan acak. [Rencana](../data/harness-plan.json) dibekukan sebelum pengukuran dengan hash `064d4c4366c71a8d1391426c917f04c266cc88b78789b2ec4d80720744f58787`. Versi Pi 1.12.0, Claude Code 2.1.358, OpenCode 2.7.0, MiniMax Code 0.8.5 dan DeepSeek Harness 0.4.0-rc.2. Lihat [alasan pembatasan alat dan pemilihan konfigurasi](adr/harness.md). Di sini Claude Code berarti aplikasi CLI yang memakai Nanbeige lokal. Model penyedia tidak dipanggil. Hal yang sama berlaku bagi MiniMax dan DeepSeek.

**Hasil.** Pengukuran pukul 08.22–08.33 WIB mencatat 96 percobaan, 128 panggilan dan 664,031 detik durasi percobaan. [Log](../data/supplement/cli-nanbeige.jsonl) memiliki hash `41c1ed7c28690e5305615b275a10ac6e994ed3e0cf13974e642c2b2e76d1ad83`. Seluruh jadwal selesai. Proses mengembalikan kode 2 karena lima percobaan mengalami galat CLI. Kelima respons terkait mencapai batas 96 token dan biayanya tercatat di `unreturned`. Dua pada Claude Code, dua pada OpenCode dan satu pada DeepSeek Harness. Tidak ada penghapusan atau pengulangan selektif.

| Jalur | Lulus | Panggilan | Token | Detik | Detik/lulus | Token/lulus |
|---|---:|---:|---:|---:|---:|---:|
| Pi | 6/12 | 12 | 2631 | 45,011 | 7,50 | 438,5 |
| Retry | 6/12 | 30 | 7693 | 135,556 | 22,59 | 1282,2 |
| Retry + format | 10/12 | 19 | 4823 | 89,956 | 9,00 | 482,3 |
| TEOHE v4 | 10/12 | 19 | 4823 | 89,846 | 8,98 | 482,3 |
| Claude Code | 7/12 | 12 | 2665 | 54,030 | 7,72 | 380,7 |
| OpenCode | 4/12 | 12 | 6970 | 94,529 | 23,63 | 1742,5 |
| MiniMax Code | 5/12 | 12 | 12021 | 86,063 | 17,21 | 2404,2 |
| DeepSeek Harness | 5/12 | 12 | 3973 | 69,040 | 13,81 | 794,6 |

**Interpretasi.** Terhadap Retry, v4 menyelesaikan empat soal tambahan dengan lebih sedikit token dan waktu per keberhasilan. Terhadap Pi, v4 menambah empat kelulusan dengan pemakaian per keberhasilan yang lebih tinggi. Claude Code memiliki pemakaian token per keberhasilan terendah dan Pi waktu terendah. V4 menyamai Retry + format di seluruh soal. V4 gagal pada `admit` dan `promo`. OpenCode berhasil pada `promo`. Tidak ada perbandingan berpasangan v4 pada jadwal ini dengan p eksak dua sisi di bawah 0,05. Ini studi deskriptif berukuran kecil. Peringkat waktu antara v4 dan Retry + format berbalik dibanding studi sebelumnya. Perbedaan 0,110 detik total sangat kecil.

**Analisis tambahan.** [Pemformatan seragam](adr/harness-format.id.md) atas rekaman jawaban pertama meningkatkan jumlah lulus Pi dari 6 ke 9, Claude Code 7 ke 9, OpenCode 4 ke 6, MiniMax Code 5 ke 7 dan DeepSeek Harness 5 ke 8. Tidak ada perubahan pada skor asli. Interpretasi tambahan ini tidak memuat waktu inferensi baru. Tiga dari empat selisih terhadap Pi sudah bisa dipulihkan dari jawaban pertama. Keuntungan revisi perlu diisolasi pada lebih banyak soal.

**Batas dan reproduksi.** Perbedaan jumlah kesempatan, kebiasaan meneruskan teks setelah batas panjang dan ukuran prompt bawaan adalah faktor eksperimen. Hasil ini tidak mengukur mode penuh dengan alat. Harga API, konsumsi listrik, biaya pelatihan, dan titik impas untuk penggunaan produksi belum tersedia. Lihat [panduan replikasi](LIVE.id.md) dan [narasi sidang](SIDANG.id.md). Pada Windows, `pixi run --locked reproduce` meluluskan 100 tes TypeScript dan 8 tes Python, kompilasi tipe, lint, format, audit data dan render. Pemeriksaan ulang Python mencocokkan tabel 60 percobaan Nanbeige awal serta 96 percobaan CLI. Layanan GPU sudah ditutup.

## Milestone 11 · Mengukur biaya pemeriksaan sebelum inferensi

**Perubahan.** Pada 30 Desember 2026, [rencana v5](../data/fresh-plan.json) dibekukan dengan SHA-256 `57b264ff0d5b023b16dcf77954e872ad95e2ec92e290a650844ff60a5fab33c1`. Enam strategi × 12 keluarga baru × dua model. [Kebijakan](../src/fresh/strategy.mts) menyaring mutasi satu langkah sebelum meminta jawaban. Bila pemindaian lengkap menemukan satu kandidat saja, v5 melewati model. Bila tidak, v5 memanggil Retry + format. V4 mencari perbaikan dari draf setelah model gagal. Seluruh metode memakai [penguji baru](../src/fresh/grade.mts) yang dikunci sebelum eksperimen. Penguji studi sebelumnya tetap.

**Alasan.** Pada uji CLI lama, v4 dan Retry + format mencapai skor yang sama dengan pemakaian token identik. Hanya mengubah urutan bisa memberi kesempatan menghemat panggilan, tetapi v5 juga mengubah sumber kandidat dan kriteria penerimaan. Pembanding utama mengikuti [protokol](adr/fresh.md). Mutasi sederhana diilhami PraPR, pemisahan contoh mengikuti penelitian tentang overfitting perbaikan, pembatasan menggunakan prinsip BATS, pengukuran sumber daya mengikuti HarnessTax dan pelaporan per model mengacu pada Pairing Matters.

**Pelaksanaan.** Pengumpulan pukul 08.47.55–09.28.05 WIB termasuk pemuatan dan pemutaran ulang, satu GPU RTX 4060 Laptop. [LFM3](../data/fresh/lfm3.jsonl) memakai 173 panggilan dengan 1.041,145 detik waktu percobaan. [Nanbeige](../data/fresh/nanbeige.jsonl) memakai 154 panggilan dengan 795,434 detik. Semua 144 percobaan lengkap, tanpa galat atau timeout. Pada kedua profil, prompt dan respons pertama di jalur yang memakai model identik pada 12/12 soal masing-masing. [Indeks](../data/fresh/index.json) mengikat kedua log.

| Model | Strategi | Lulus | Panggilan | Cek | Token | Detik | Detik/lulus | Token/lulus |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| LFM3 | Pi | 0/12 | 12 | 0 | 3.120 | 74,033 | NA | NA |
| LFM3 | Retry | 1/12 | 47 | 47 | 15.069 | 274,622 | 274,62 | 15.069,0 |
| LFM3 | Retry + format | 4/12 | 40 | 68 | 12.794 | 239,579 | 59,89 | 3.198,5 |
| LFM3 | v4 | 6/12 | 40 | 338 | 12.794 | 248,411 | 41,40 | 2.132,3 |
| LFM3 | v5 | 4/12 | 34 | 389 | 10.755 | 203,964 | 50,99 | 2.688,8 |
| LFM3 | Pencarian saja | 1/12 | 0 | 315 | 0 | 0,536 | 0,54 | 0 |
| Nanbeige | Pi | 1/12 | 12 | 0 | 2.751 | 49,683 | 49,68 | 2.751,0 |
| Nanbeige | Retry | 1/12 | 45 | 45 | 12.107 | 211,384 | 211,38 | 12.107,0 |
| Nanbeige | Retry + format | 5/12 | 34 | 50 | 9.369 | 181,410 | 36,28 | 1.873,8 |
| Nanbeige | v4 | 5/12 | 34 | 329 | 9.369 | 192,819 | 38,56 | 1.873,8 |
| Nanbeige | v5 | 5/12 | 29 | 370 | 8.102 | 159,616 | 31,92 | 1.620,4 |
| Nanbeige | Pencarian saja | 1/12 | 0 | 315 | 0 | 0,522 | 0,52 | 0 |

**Pembacaan.** V5 dan Retry + format memiliki hasil identik pada semua soal. Dibanding kontrol ini, v5 menghemat 14,9% waktu dan 15,9% token per keberhasilan pada LFM3 serta 12,0% dan 13,5% pada Nanbeige. Dibanding Pi dan Retry pada Nanbeige, v5 menang 4, seri 8, kalah 0, p eksak dua sisi 0,125 pada masing-masing pembanding. Pada LFM3, v5 vs Pi memiliki 4 menang, 8 seri, 0 kalah (p 0,125) dan vs Retry 3 menang, 9 seri, 0 kalah (p 0,25). Rasio per keberhasilan Pi di LFM3 tidak terdefinisi. Dibanding v4, v5 kehilangan dua soal di LFM3 dan memakai 23,2% lebih banyak waktu serta 26,1% lebih banyak token per keberhasilan. Kesimpulan bergantung pada pasangan model dan strategi.

**Cara membuktikan.** Jalankan `pixi install --locked`, `pixi run --locked reproduce-offline` dan ikuti [bagian 9](LIVE.id.md). Gunakan `pixi run node cli.mts explain-fresh data/fresh/lfm3.jsonl circuit`. V4 membuang pembulatan dari draf model dan berhasil. V5 melewatkan peluang itu. Pada kedua model, v5 menerima perbaikan lokal di `seat` dan `snap`. Yang kedua lolos publik tetapi gagal privat. Penghematan mencakup penghentian dini pada kasus yang tetap gagal. Tidak semua panggilan yang dihindari menjadi solusi benar.

**Terpisah dari skor.** [Masukan tambahan](adr/fresh-challenge.md) tidak menemukan kesalahan pada 16 jawaban lulus di LFM3 dan 18 di Nanbeige, masing-masing diuji dengan 64 masukan lagi. Itu 34 jawaban dari beberapa metode, termasuk duplikat. [Penyaringan log](adr/fresh-budget.md) pada batas 10 detik dan 512 token menemukan 2 keberhasilan v5 di LFM3 dan 5 di Nanbeige. [Simulasi setelah melihat hasil LFM3](adr/fresh-residual.id.md) yang melanjutkan pencarian jika masih ada anggaran cek memulihkan `quote` dan `circuit` di LFM3 dengan 89 cek tambahan. Pada Nanbeige tidak ada keberhasilan baru meski menambah 73 cek. Durasi sistem gabungan tidak diukur. Hasil sekunder tidak menambah ukuran sampel.

**Batas.** Satu pengukuran per kombinasi, keluarga soal pendek dan 12 unit berpasangan per model. Belum ada evaluasi frontier, biaya uang, energi atau pembuktian D4. Keberhasilan sistem dengan aturan tetap tidak membuktikan kemampuan mempelajari kebijakan sendiri. Uji berikutnya perlu membekukan kebijakan kelanjutan sebelum menjalankan tugas repositori baru dengan sandbox terpisah dan mengukur durasi aktual.

### Reproduksi dan catatan kestabilan

Setelah pengukuran, 119 tes TypeScript, 11 tes Python dan audit independen lulus di Windows. Tujuh keluaran analisis identik saat direproduksi dari ZIP sumber dan dua salinan lokal berisi berkas kerja. Satu pemanggilan terpisah `explain-fresh` untuk LFM3 berhenti dengan `Trace mismatch: check`. Pemanggilan berikutnya berhasil. Lima pemutaran ulang lengkap per profil menghasilkan teks demo `snap` yang identik dalam setiap profil. Pemeriksaan tambahan atas 1.157 cek LFM3 dan 1.109 cek Nanbeige cocok dengan log. Penyebab kegagalan tunggal belum diisolasi. Jika terjadi lagi, pertahankan log dan selidiki perbedaan sebelum menarik kesimpulan. Penguji, ambang dan nilai tidak diubah.

## Milestone 12 · V6 pada delapan cuplikan dua proyek

**Pertanyaan.** Dapatkah kita mempertahankan semua keberhasilan V4 dan mengurangi waktu serta token per solusi? Tujuh strategi mengerjakan delapan soal yang sama, masing-masing satu kali pada dua profil. [Protokol](adr/v6.md) menetapkan syarat deskriptif sebelum pengukuran. [Katalog](../data/v6/index.json) mencatat sidik rencana, diagnostik dan arsip [LFM3](../data/v6/lfm3.jsonl) serta [Nanbeige](../data/v6/nanbeige.jsonl). Pengambilan data termasuk persiapan perangkat dan replay berlangsung sekitar 10.23–10.59 WIB, satu blok model pada satu waktu. Pekerjaan CPU termasuk pengujian lokal lain berlangsung di mesin yang sama. Waktu berpotensi terpengaruh beban latar.

**Pelaksanaan.** Kedua profil menggunakan Pi 1.12.0 tanpa alat. Semua 112 percobaan selesai tanpa galat layanan atau timeout. LFM3-1.7B BF16 menggunakan 129 panggilan dan Nanbeige4.3-3B NF4 104 panggilan. Prompt dan keluaran pertama sama di antara jalur yang memanggil model pada delapan soal untuk tiap profil. Nol panggilan berarti aturan lokal cukup atau jalur dibatasi sejak awal. [Metode](../src/v6/strategy.mts) tidak memilih solusi berdasarkan ID soal atau identitas model. Profil, operator, tata bahasa dan plafon pencarian ditentukan eksplisit.

| Model | Jalur | Lulus | Panggilan | Cek baru | Hit cache | Token | Detik tugas | Detik/lulus | Token/lulus |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| LFM3 | Pi | 0 | 8 | 0 | 0 | 2.134 | 61,730 | NA | NA |
| LFM3 | Retry | 1 | 30 | 25 | 5 | 9.975 | 227,172 | 227,17 | 9.975,0 |
| LFM3 | Retry + format | 3 | 28 | 35 | 9 | 9.191 | 202,328 | 67,44 | 3.063,7 |
| LFM3 | V4 | 6 | 28 | 171 | 9 | 9.191 | 222,895 | 37,15 | 1.531,8 |
| LFM3 | V5 | 4 | 24 | 175 | 7 | 8.115 | 191,524 | 47,88 | 2.028,8 |
| LFM3 | V6 lokal | 5 | 0 | 175 | 0 | 0 | 0,487 | 0,17 | 0 |
| LFM3 | V6 | 7 | 11 | 198 | 0 | 3.377 | 100,117 | 14,35 | 482,4 |
| Nanbeige | Pi | 1 | 8 | 0 | 0 | 1.881 | 37,961 | 37,96 | 1.881,0 |
| Nanbeige | Retry | 1 | 29 | 15 | 14 | 7.670 | 126,831 | 126,83 | 7.670,0 |
| Nanbeige | Retry + format | 4 | 20 | 18 | 18 | 5.443 | 111,089 | 27,77 | 1.360,8 |
| Nanbeige | V4 | 6 | 20 | 121 | 18 | 5.443 | 107,902 | 17,98 | 907,2 |
| Nanbeige | V5 | 4 | 19 | 159 | 18 | 5.216 | 102,094 | 25,52 | 1.304,0 |
| Nanbeige | V6 lokal | 5 | 0 | 175 | 0 | 0 | 0,459 | 0,17 | 0 |
| Nanbeige | V6 | 8 | 8 | 153 | 3 | 2.022 | 39,863 | 5,03 | 252,8 |

**Pembacaan biaya.** Jumlah detik tugas mencakup kegagalan dan pemeriksaan akhir. Untuk setiap varian V6 tambahkan 0,350 detik pada LFM3 atau 0,402 detik pada Nanbeige sebelum membagi jumlah lulus. Contohnya (100,117 + 0,350) / 7 = 14,35 detik untuk LFM3. Perkiraan titik impas terhadap V4 adalah satu tugas untuk kedua profil jika beban serupa. Pengiriman dalam 10 detik dan 512 token tanpa kalibrasi meningkat dari 0 menjadi 5 pada LFM3 dan dari 4 menjadi 6 pada Nanbeige. Tidak ada pengukuran tagihan atau energi. Waktu memuat model dan diagnostik luring berada di luar durasi tugas.

**Kualitas dan batas statistik.** LFM3 menambah `py-lis` dan Nanbeige menambah `py-lis` serta `js-progress` dibandingkan V4. Tidak ada regresi per soal. McNemar eksak dua sisi untuk perbandingan utama menghasilkan p = 1,00 dan 0,50. Terhadap Retry terdapat enam dan tujuh kemenangan tanpa kekalahan, p = 0,03125 dan 0,015625. Semua uji eksploratif tanpa koreksi multipel. Tidak ada interval bootstrap untuk delapan soal. Perbandingan dengan Pi pada LFM3 tidak memiliki rasio biaya acuan karena nol solusi. Pada Nanbeige V6 memakai waktu total lebih lama dan lebih banyak token daripada Pi satu panggilan, dengan delapan solusi dibanding satu. Pembedaan biaya total dan biaya per solusi penting saat mempertahankan temuan.

**Kontribusi mekanisme.** V6 menyelesaikan `js-fit`, `js-progress` dan `py-search` tanpa panggilan di kedua blok. Pencarian lokal hingga 56 kandidat juga meluluskan `py-lis` pada percobaan ke-17 dan `py-pack` ke-37. Di luar lima soal itu V6 meluluskan `js-center` dan `js-wrap` pada kedua model serta `py-root` pada Nanbeige. Belum ada ablasi terpisah untuk mengurai efek masing-masing operator. V6 melakukan lebih banyak cek baru daripada V4 di kedua blok. Tidak ada kandidat yang tersaring oleh kelompok kedua setelah cocok pada kelompok pertama, dan tidak terjadi penghentian akibat pengulangan identik di jalur V6. Tes regresi menguji kedua mekanisme tetapi manfaat live masing-masing belum teramati.

**Evaluasi kebijakan.** [Pemilihan](../src/v6/evolve.mts) menguji empat urutan operator pada soal lama dengan contoh publik. Usulan mendahulukan pembungkus dibanding mutasi. Keduanya lulus tiga dari empat soal, usulan mengurangi cek dari 36 ke 35. Saat validasi, kedua urutan lulus satu soal namun kebutuhan cek naik dari satu menjadi dua. Rollback mempertahankan induk. Hasil V6 tidak membuktikan pembelajaran kebijakan otomatis mengalahkan aturan induk. Dasar ilmiah dan kompromi dibahas di [peta riset](RISET.id.md).

**Kegagalan dan cakupan.** Pada LFM3, empat permintaan untuk `py-root` menghabiskan 40,830 detik dan 1.274 token. Draf ketiga membagi residual dengan y. Contoh x = 16, y = 8 memerlukan 48 tetapi hasilnya 6. Tidak ada perbaikan lolos dan sistem kembali ke respons pertama yang melanggar format. [Pemeriksaan terpisah](adr/v6-integration.md) memberikan putusan sama dengan penilaian utama pada semua 112 jawaban. Hanya ekspresi numerik tertentu yang dipasang ke fungsi asal. Uji ini tidak mencakup pencarian lokasi bug maupun tes proyek lengkap. Tugas dan model ini belum menunjukkan performa pada model frontier atau keunggulan terhadap CLI eksternal.

**Reproduksi.** Ikuti [bagian 10](LIVE.id.md). Pemanggilan penuh pertama berhenti pada proses tes lama `fresh-policy.test.mts` tanpa rincian penyebab. Keenam kasusnya lulus saat dijalankan sendiri. Setelah jumlah proses tes Node paralel dibatasi dua, `pixi run --locked reproduce` lulus di Windows dengan 147 tes Node, 23 tes Python, empat audit, laporan dan slide. Penyebab kegagalan awal belum diisolasi. Tidak ada perubahan penguji, anggaran, log, atau nilai untuk mengatasinya. Pengujian lokal tidak memastikan status CI jarak jauh.

## Verifikasi tambahan · Pemisahan arsip dan inferensi

- **Analisis.** [Manifest](../metadata/raw-sha256.json) mencatat revisi dan hash 26 log beserta berkas pendamping. `pixi run capstone` menghitung ulang tabel dan grafik dari ringkasan yang diaudit. Sumber laporan utama ada di [capstone.qmd](../reports/capstone.qmd).
- **Prompt V6.** `pixi run prompt-audit` memeriksa 129 panggilan LFM3 dan 104 panggilan Nanbeige dalam arsip, meliputi semua metode yang memanggil model. Pesan sistem beserta metadata Pi memuat 58 dan 66 token jika dihitung sendiri. Permintaan yang tercatat hanya memuat satu pesan sistem dan satu pesan pengguna, tanpa alat atau pembacaan cache eksternal. Pengukuran ini terbatas pada dua model dan protokol tersebut. Lihat [LIVE](LIVE.id.md) untuk menghitung ulang dengan tokenizer lokal.
- **Inferensi.** Demo CPU memakai [dua soal](../data/cpu-study.json) dan Qwen. Replikasi GPU memakai [rencana utama](../data/v6/plan.json). Keduanya menyimpan log terpisah. Satu demo CPU tidak membuktikan bahwa skor dua model GPU dapat diulang.
- **Bukti yang perlu dibedakan.** Catat commit, platform, kode keluar dan ID log untuk setiap eksekusi. Periksa sendiri riwayat CI pada revisi rilis dan laporan rekan yang mengikuti README. Hasil pengujian versi lama hanya berlaku untuk revisi yang diuji.

## Prioritas berikutnya

Uji jatah pencarian awal adaptif terhadap kontrol lokal dan V6 pada tugas baru. Bekukan desain sebelum membuka skor. Periksa kemungkinan memotong panggilan tanpa mengorbankan perbaikan draf dan ukur kembali latensi pada perangkat yang diisolasi.

1. Perluas kontrol sebanding ke seluruh strategi dan keluarga baru. Bekukan desain, analisis D4 dan batas keputusan sebelum menyentuh set akhir. Pertahankan semua kegagalan.
2. Validasi jalur Nanbeige INT4 dan perbandingan backend di mesin yang mendukungnya. Uji antrean interaktif dengan variasi panjang prompt. Anggaran frontier tetap terkunci.
3. Tambah keluarga repositori nyata, sandbox kode umum, subset SWE-bench Lite yang ditentukan sebelum pengukuran, ablasi penuh, dan penilaian independen. Belum ada dasar menyimpulkan kemenangan ilmiah.
4. Lengkapi kontribusi pribadi, peninjauan dosen dan penjelasan kegagalan sebelum pengumpulan. Rilis eksternal hanya atas izin pemilik.
