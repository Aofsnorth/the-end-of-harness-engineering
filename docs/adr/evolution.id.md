# ADR · Evolusi harness yang bisa diperiksa

[English](evolution.md) · Bahasa Indonesia

Keputusan lokal versi 0.2.0, 29 Desember 2026 WIB. Berlaku untuk tugas perbaikan ekspresi. Referensi penelitian tahun 2026 di bawah adalah prapublikasi arXiv dengan versi dipatok. Tidak ada bobot, kode penulis, ataupun data tolok ukur yang disalin.

## Pertanyaan mahasiswa

Kalau jawaban kedua benar, apa yang sebenarnya belajar? Pada kontrol `retry`, pekerja mendapat hasil tes pengembangan dan boleh mengubah jawabannya. Pada `teohe`, pengusul membaca jejak pengembangan lalu mengganti satu baris program yang menentukan cara pekerja berikutnya dipanggil. Pekerja kedua menerima soal asli dan kebijakan hasil kompilasi. Ia tidak menerima jawaban lama pada langkah itu. Bila kebijakan memerintahkan tinjauan, pemeriksa tambahan menerima draf baru.

Misalnya, dari program awal berikut.

~~~text
solve direct
audit skip
~~~

Usulan `audit challenge # periksa batas` mengaktifkan panggilan pemeriksa tambahan. Bagian setelah tanda pagar tersimpan sebagai alasan. Usulan `solve boundaries` menambahkan instruksi untuk memeriksa nilai batas. Tes memeriksa perubahan panggilan dan prompt. Biaya audit dibebankan ke tugas.

## A3 dan B3

* `src/evolution/policy.mts` memvalidasi versi, isi program dan strategi revisi. Empat instruksi pemecahan dikombinasikan dengan dua mode audit. Hanya penggantian satu baris yang dikenal bisa diterapkan. Interpretasi terbatas ini menghindari eksekusi JavaScript usulan model di proses pengendali. Ekspresi jawaban tugas melewati pemeriksa terpisah. Edit TypeScript umum, instalasi paket, akses shell dan perubahan evaluator tidak disediakan. Ini adopsi sebagian A3.
* `trial.mts` dan `adapt.mts` menyimpan program induk, usulan, alasan bila ada, perubahan, hasil menjalankan ulang, dan keputusan. Penurunan status lulus memicu pemulihan. Seri pada TEOHE mempertahankan induk. Usulan salah format tetap diikuti eksekusi ulang program lama dan tidak dapat memenangkan seleksi lewat keberuntungan. Bila pengendali menghentikan panggilan akibat batas sumber daya, kegagalan tetap tercatat dan program asal tidak termutasi.
* `predeploy.mts` membandingkan dua strategi pengusulan pada data latih. Meta-evolver dapat membatasi perubahan pada instruksi pemecahan atau audit, atau membuka keduanya. Strategi baru harus menaikkan rerata hasil terbaik. Perbaikan pertama yang mengubah gagal menjadi lulus pada urutan latih menjadi calon program awal. Keputusan ini sensitif urutan. Pemilihan akhir membutuhkan kenaikan rerata validasi tanpa kehilangan tugas yang sebelumnya lulus. Ini aturan konservatif untuk pilot, belum uji noninferioritas.
* `withSnapshot` membekukan salinan program awal untuk semua tugas mendatang. Hanya kode kebijakan, nomor revisi dan strategi pengusulan yang dibawa. Adaptasi di dalam satu tugas tidak menulis state permanen. Untuk membatalkan rilis cukup pasang snapshot induk. Nomor revisi adalah kedalaman cabang sehingga identitas pembanding harus menyertakan sumber dan strategi.

Panggilan melalui API TypeScript untuk pelatihan terpisah serta pembekuan hasil memakai konteks dari pengendali. Jangan berikan set uji ke fungsi pelatihan. Fungsi memeriksa benturan ID dan keluarga antarkelompok. Label split disaring dari antarmuka pekerja sehingga pemanggil tetap bertanggung jawab atas asal set.

~~~ts
import { predeploy, withSnapshot, trainProposer, withProposer } from './src/evolution/index.mts';
const frozen = await predeploy(training, validation);
const strategy = withSnapshot(frozen);
// Eksperimen terpisah dengan konteks dan anggaran latih baru.
const policy = await trainProposer(otherTraining, 1);
const learnedStrategy = withProposer(policy);
~~~

Panggilan satu tugas TEOHE sebanyak 3–5, Sylph sebanyak 4–6. Satu fase pradeploy menjalankan setiap tugas latih dan validasi dua kali ditambah satu permintaan meta pada konteks latih pertama. Bandingkan biaya penelusuran dan evaluasi berulang dengan manfaat pada tugas baru. `cost.ms` dan `budgetTokens` adalah selisih jatah pengendali. Token yang dicadangkan bisa berbeda dari konsumsi bila data penggunaan tidak ada. Uang tetap `null`. Jangan menjumlahkan lagi biaya rekaman bersarang yang sudah termasuk dalam biaya total.

## Bukti primer dan batas implementasi

Kelima naskah tercatat dengan [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) pada halaman arXiv masing-masing. Lisensi sebuah naskah tidak menetapkan lisensi repositori penulis. Lisensi kode dan data perlu diperiksa terpisah sebelum memakai artefak penulis.

| Sumber primer | Keputusan, pembanding dan batas |
|---|---|
| [Seong dkk., SylphAI v3, §2–3, Algoritma 1–2 dan §4](https://arxiv.org/html/2604.21003v3) | `sylph` menambahkan diagnosis model sebelum revisi, lalu membandingkan dua percobaan berdasarkan keberhasilan dan waktu saat seri. Penguji pengembangan menentukan status lulus. Untuk loop luar gunakan `predeploy(train, validation, initialSnapshot, 'sylph')` dan `withSnapshot(snapshot, 'sylph')`. Cakupan perubahan blueprint lebih kecil dari paper. Penulis merumuskan protokol dan belum memberikan hasil empiris. Masih perlu kurva konvergensi serta varians lintas tugas. |
| [Lee dkk., Meta-Harness v1, §3 Algoritma 1, §4.3 dan §5](https://arxiv.org/html/2603.28052v1) | `archive.mts` menyediakan indeks dua jejak, pilihan baca oleh model dan usulan dari bukti yang dipilih. Hanya data pengembangan tugas aktif yang masuk. Bandingkan `metaHarness` dengan `teohe`. Arsip kecil belum setara penelusuran filesystem dan puluhan kandidat dengan Claude Code. Percobaan TerminalBench-2 penulis memakai 89 tugas yang sama untuk mencari dan mengukur. Hasil itu terbatas untuk transfer ke tugas baru. |
| [Qian dkk., ParetoSaddler v1, §4 persamaan 6–9, §5.1 dan lampiran A/L](https://arxiv.org/html/2611.02079v1) | `pareto.mts` mengambil tiga ulangan per program. `screen` mengundi bobot Dirichlet secara independen per tugas dan program, menggunakan bobot sama untuk mutu dan biaya pada satu ulangan, lalu merata-ratakan tugas. `pareto` memakai waktu sebagai pengganti sumbu biaya uang yang tak terukur, 10.000 undian dengan seed 1, dukungan 0,7, toleransi kehilangan mutu 0,1 dan tanpa batas lokal kenaikan waktu. Penghematan atau kenaikan mutu lebih kecil dari toleransi numerik 10⁻¹² diabaikan. Jika waktu tidak positif promosi dilewati. Seleksi jawaban memakai eksekusi pertama dari program terpilih dan melindungi keberhasilan lama. `cheapest` memilih program termurah di atas ambang mutu validasi secara terpisah. Belum ada penelusuran AutoSaddler penuh, pengukuran USD atau uji ClawMark dan GAIA2. |
| [Zhou, Hierarchical Self-Improvement v1, §3.2–3.3 dan §4.1–4.2](https://arxiv.org/html/2608.08466v1) | Program tugas, pengusul, dan pengubah strategi pengusul punya kewenangan berbeda. Pengendali dan evaluator luar tetap. Paper memakai lima iterasi luar dan batas 80 langkah dengan reasoning berbeda antarperan. TEOHE mengontrol effort sama dan hanya satu revisi strategi per pelatihan. Pada NLE penulis melaporkan kemajuan mendekati nol. Umpan balik jarang dan kemampuan model bisa membatasi manfaat. |
| [Zhang dkk., Harness Learning v1, §4–5 dan lampiran F](https://arxiv.org/html/2609.35738v1) | `proposer.mts` melatih pengusul kecil dengan dua keadaan, empat tindakan dan gradien kebijakan. Model pemecah tetap. Laju standar 0,25 dan tiga episode per tugas. Pembanding yang diperlukan mencakup kebijakan seragam dan `teohe`. Penulis memakai GRPO pada model bahasa, membedakan pertanyaan feedback dan penilaian saat melatih, serta menemukan bahwa latihan multilangkah tidak konsisten lebih baik. Di sini pengusul melihat satu bit keberhasilan dan memakai tes pengembangan yang sama untuk reward. Tidak ada pembaruan bobot model bahasa. |

Persamaan pembaruan tabel mengikuti [Williams 1992, REINFORCE](https://people.cs.umass.edu/~barto/courses/cs687/williams92simple.pdf). Pada baris yang sesuai hasil induk, tambahkan `laju × (skor anak − skor induk) × (indikator aksi terpilih − peluang aksi)` untuk setiap aksi. Saat evaluasi, model tabel dibekukan dan menolak ID tugas latih. Bila peluang tertinggi seri, gunakan induk. Hasil yang sama pada setiap aksi dapat membuat tabel tidak belajar sama sekali. Laporkan jumlah pembaruan efektif.

### Mengapa kontrol retry wajib ada

[Wang dkk. v4, §4](https://arxiv.org/html/2607.12227v4) menemukan bahwa pencarian sederhana dapat mengungguli perubahan harness pada Terminal-Bench 2.1. Pemisahan 45 tugas latih, 10 validasi dan 34 uji memberi rerata uji yang datar. Perbedaan jumlah kesempatan dan umpan balik bisa menjelaskan kenaikan skor. Bandingkan juga dengan pengambilan sampel paralel. [Lin dkk. v2, §4](https://arxiv.org/html/2605.30621v2) memisahkan kemampuan mengusulkan perubahan dari kemampuan menjalankannya. Periksa baris program yang berubah, prompt yang benar-benar dikirim, dan panggilan pemeriksa. Pengusul terkecil dalam studi tersebut berukuran 9B sehingga hasilnya tidak dapat langsung diterapkan ke 1,7B.

## Verifikasi dan keterbatasan

~~~powershell
pixi run --locked node --test "tests/evolution*.test.mts"
~~~

Pada pemeriksaan lokal 29 Desember 2026, 12 tes lulus. `tests/evolution.test.mts` memeriksa batas interpreter, pemulihan induk, pengulangan, pengambilan bukti, pembaruan numerik, bootstrap, dan pemisahan validasi. `tests/evolution-replay.test.mts` memeriksa patch dengan eksekusi Wasm, pengendali nyata, replay tanpa jaringan, penolakan rekaman yang diubah, dan kehabisan kuota. Respons model untuk semua tes ini sintetis. Bukti inferensi harus berasal dari log eksperimen tersendiri.

Latihan sidang yang dapat dijalankan pemilik adalah mengubah satu respons sintetis `solve boundaries` menjadi instruksi yang tidak ada dalam bahasa, memprediksi perbedaan peristiwa `evolution.decision`, lalu menjalankan tes pada salinan sementara. Jelaskan mengapa jawaban kedua yang kebetulan lulus tetap tidak membuktikan perubahan harness. Bootstrap lokal hanya mengukur variasi ulangan pada tugas tetap. Klaim lintas tugas membutuhkan sampel baru dan interval yang mengambil ulang tugas, termasuk kegagalan.
