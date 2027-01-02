# Delegasi, pemilihan tim dan ingatan lintas tugas

[English](teams.md) · Bahasa Indonesia

Keputusan TEOHE 0.2.0, 29 Desember 2026. Modul ini menguji C3 dan B4 pada tugas perbaikan satu ekspresi JavaScript. Kode, tes dan batas eksperimen dirinci di bawah. Hasil studi yang dikutip milik penulis masing-masing.

## Kapan tambahan anggota tim berguna?

Misalkan satu worker salah menangani stok negatif. Seorang perencana dapat mengingatkan batas bawah sebelum worker menulis kode. Seorang reviewer dapat menemukan kasus yang sama sesudahnya. Menjalankan keduanya menambah waktu dan token. Untuk membedakan penyebab perbaikan, kita perlu menguji tiap tahap secara terpisah pada tugas dan batas tim yang sama.

| Strategi | Alur | Panggilan model jika semua tahap lulus langsung |
|---|---|---:|
| `solo` | Seorang worker menjawab | 1 |
| `planning` | Dua perencana bekerja paralel, worker menyatukan rencana | 3 |
| `independent` | Dua worker menghasilkan usulan sendiri. Urutan tetap memecahkan seri setelah uji pengembangan | 2 |
| `targeted` | Worker, reviewer independen, tes pengembangan. Debugger boleh merevisi sekali bila ada temuan dan anggaran tersedia | 2 |
| `council` | Peneliti, mentor, koordinator, worker, integrator dan tiga putaran pemeriksaan | 12 |

Angka ini berasal dari struktur alur di [delegation.mts](../../src/teams/delegation.mts) dan [council.mts](../../src/teams/council.mts). Ini hitungan desain. Waktu, token, energi dan tingkat keberhasilan memerlukan pengukuran tersendiri. Bila revisi `targeted` merusak kandidat yang semula lolos uji pengembangan, kandidat awal dipakai kembali.

### Council milik pemilik proyek

1. Dua peneliti membaca salinan referensi yang sama secara paralel tanpa jaringan. Koordinator hanya menerima ringkasan. Tiga mentor memeriksa logika, batas sintaks dan rencana validasi secara paralel sebelum koordinator merangkumnya.
2. Worker implementasi dan analis kasus batas bekerja paralel. Integrator menunggu keduanya lalu mengusulkan satu ekspresi.
3. Reviewer menerima tugas dan kandidat dalam konteks baru. Hanya respons `CLEAN` dengan tanda titik atau tanda seru opsional yang menandakan persetujuan. Tester berupa pemeriksa deterministik `ctx.check` menjalankan kasus pengembangan bila reviewer menyetujui. Penilaian privat tetap di luar alur.
4. Setiap temuan mengembalikan hitungan bersih ke nol. Debugger menerima masalah, memperbaiki usulan, lalu reviewer memeriksa kembali. `council.round` menyimpan temuan dan hitungan. `council.stop` membedakan tiga putaran bersih dari habisnya anggaran di dalam siklus. Kegagalan provider atau reservasi diteruskan ke pengendali.

`Promise.allSettled` menunggu semua pekerjaan yang sudah dimulai, termasuk saat salah satu gagal. Pengendali tetap memegang reservasi sumber daya. Paralelisme di sini berarti tugas tidak saling menunggu secara logis. Server GPU dengan satu slot tetap dapat memprosesnya bergiliran. Reviewer berbobot sama dengan decoding deterministik mungkin mengulangi opini yang sama. Tiga persetujuan tidak membuktikan kebenaran umum.

## C3 dengan data pengembangan

[router.mts](../../src/teams/router.mts) menyediakan kontrol `rule` yang memilih verifikasi terarah jika tersedia tiga panggilan, lalu memakai solo untuk anggaran lebih kecil. Pilihan terlatih diperoleh melalui `learned(trainRouter(samples))`. Setiap sampel berasal dari hasil pengembangan yang diukur dengan model, konfigurasi dan anggaran yang dikendalikan pemanggil.

Untuk setiap pasangan keluarga tugas dan mode, estimasi peluang lulus adalah `(1 + sukses) / (2 + percobaan)`. Dua pengamatan awal semu ini meredam pengaruh satu kemenangan. Nilai mode mengurangi peluang itu sebesar `0,2 × rata-rata(panggilan / batas)`. Koefisien 0,2 merupakan pilihan desain lokal yang harus dibekukan sebelum evaluasi. Penggunaan panggilan sebagai proksi biaya dapat menyesatkan jika konteks tiap peran berbeda panjang. Pisahkan pengukuran token, detik dan rupiah saat melaporkan.

Pencarian MCTS memakai PUCT dengan konstanta 2,5 dan 64 simulasi. Akar memilih solo atau delegasi. Cabang delegasi memilih perencanaan, implementasi independen, verifikasi atau Council. Peluang empiris menentukan prior, dengan prior delegasi berasal dari peluang terbaik di kelompoknya. Nilai terukur yang diringkas di atas dievaluasi pada daun. Kunjungan terbanyak memilih jalur. Hanya alur terpilih yang memanggil model. `team.search` merekam asal bukti, kunjungan dan mode. Keluarga baru memakai data gabungan. Tanpa bukti memadai untuk alur apa pun, pilih solo bila tersedia.

Protokol perbandingan mengunci snapshot, model, effort dan batas total, mengacak urutan antarstrategi, lalu memasangkan hasil per tugas dengan kontrol `rule`. Masukkan waktu komputasi pencarian dan biaya pembentukan sampel ke biaya keseluruhan. Tes memeriksa jalur keputusan. Keunggulan atas kontrol masih hipotesis. Pohon kecil juga memungkinkan pembanding sederhana berupa pemilihan nilai maksimum langsung.

## B4 dengan pemeriksaan regresi

[continual.mts](../../src/teams/continual.mts) memisahkan empat kelompok identitas pada setiap tahap. `runContinual(stages, strategies, evaluate, options)` meminta pemanggil menyediakan konteks baru, catatan biaya dan penegakan anggaran untuk setiap eksekusi.

1. Nilai percobaan pertama untuk `development` menggunakan kebijakan aktif. Setelah itu uji mode lain dan susun kandidat dari memori lama ditambah pengalaman tersebut.
2. Jalankan kembali induk dan kandidat pada `validation` serta `anchor` dari tahap sebelumnya. Terima bila semua hasil terkait valid, pilihan benar-benar berubah pada validasi, setidaknya satu kasus tambahan berhasil dan kehilangan kasus jangkar berada dalam batas `maxLoss` bawaan nol. Jika gagal, rujukan router lama tetap aktif. Pengalaman yang ditolak tetap tercatat di riwayat.
3. Jalankan `probe` untuk semua tahap yang sudah dilalui. Hasilnya hanya masuk laporan. Besarnya lupa dihitung dari rata-rata selisih skor terbaik dan skor terkini untuk setiap tahap lama pada skala 0–1. Satu tahap menghasilkan `null`. Ulangi urutan berbeda dengan state baru agar efek urutan terlihat.

Tes akhir tidak diterima sebagai sumber pembelajaran. Identitas harus unik sepanjang aliran. Router menolak tugas dengan ID yang sudah ada dalam memori pelatihan. Pemilik dataset tetap perlu mengaudit pemisahan keluarga atau repositori dan kesamaan isi antarkasus. Pemeriksaan label tidak mengautentikasi asal data. Snapshot hasil dapat disimpan sebagai JSON oleh pengendali, lalu peta kemampuan dibangun ulang dengan `trainRouter(snapshot.memory)`. Perubahan sesi membutuhkan penyimpanan eksplisit.

## Bukti primer dan batas adopsi

| Naskah yang dibaca | Implikasi dan keterbatasan |
|---|---|
| [Samway dkk., Teams v1, §§2–7 dan C.13](https://arxiv.org/html/2610.17471v1) | Penulis menemukan nilai tinggi pada perencanaan di ProgramBench dan implementasi di Commit0-Lite. Budget antarkonfigurasi mereka berbeda. TEOHE memakai kontrol plafon total yang sama dan memisahkan P/I/V pada satu ekspresi. Council berasal dari spesifikasi pemilik. |
| [Sagar dkk., SHIFT v1, §3 dan lampiran A–B](https://arxiv.org/html/2610.04137v1) | Penulis mengoptimalkan graf memakai policy dan value dengan LoRA dan data eksekusi. TEOHE mengadaptasi PUCT pada pohon kecil dengan estimasi tabular. Pelatihan LoRA, pembentukan graf bebas, variasi jumlah worker dan optimasi alat masih terbuka. Greedy terlatih mendekati akurasi pencarian pada studi asli. |
| [Zhao dkk., Pairing Matters v1, §§II–VI](https://arxiv.org/pdf/2610.32131v1) | Enam harness dan tiga model pada 100 kasus SWE-bench Verified memperlihatkan perubahan peringkat antarmodel. Satu percobaan per sel dan batas tambahan yang berbeda membatasi inferensi. Catat seluruh panggilan termasuk kegagalan serta bandingkan per pasangan model dan harness. Matriks pemilik lebih kecil. |
| [Krentsel dkk., Exo v1, §§3–5 dan lampiran A](https://arxiv.org/pdf/2611.00463v1) | Simpan keputusan dan pisahkan otoritas pengendali dari kebijakan. Akses revisi memberi manfaat terbatas pada percobaan model kecil penulis. Perbaikan satu jawaban oleh debugger tidak mengubah sumber harness. Modul tim membatasi revisi persisten pada konfigurasi router. |
| [Kang dkk., HCL v2, §3, lampiran B–C, persamaan 11](https://arxiv.org/html/2608.19013v2) | TEOHE mempertahankan antarmuka tugas tetap, memori hasil, peta kemampuan dan pemilihan mode. Satu kandidat per tahap diuji terhadap jangkar yang ditentukan sebelumnya. Penulis juga mengubah prompt dan keahlian serta memilih jangkar dengan model. Menjaga semua jangkar masih memungkinkan kehilangan kemampuan pada probe. |

Naskah Teams, SHIFT dan Exo memakai [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Pairing Matters dan HCL memakai [lisensi distribusi arXiv](https://arxiv.org/licenses/nonexclusive-distrib/1.0/license.html). Referensi kode yang diperiksa adalah [Exo c5c1963](https://github.com/exoharness/exo/tree/c5c1963a3445417e64938c139da88edd9154075d) dengan MIT, [HCL 692abf1](https://github.com/RL-MIND/Harness-Continual-Learning/tree/692abf122fb2bbdb52ec717c852b78819bcae537) dengan MIT untuk inti, serta [Pairing Matters 622a109](https://github.com/lisazhao-gz/pairing-matters/blob/622a1098e001e0e66322da192222ee3321e03e42/LICENSE) dengan MIT untuk skrip dan CC BY 4.0 untuk data yang berada dalam hak penulis. Kode dan dataset pihak ketiga mengikuti lisensi masing-masing. Implementasi TEOHE ditulis terpisah dari repositori tersebut.

## Bukti dan cara membatalkan

Setelah `pixi install --locked` dan `pixi run deps`, jalankan perintah berikut dari akar proyek.

```powershell
pixi run node --test "tests/teams*.test.mts"
```

Pada 29 Desember 2026, 13 tes lulus pada Node Pixi di Windows. [Tes orkestrasi](../../tests/teams.test.mts) memakai jawaban sintetis, termasuk satu integrasi dengan eksekusi QuickJS sungguhan. Uji `stock` membuktikan ekspresi awal gagal, kesalahan sampai ke debugger dan perbaikan lulus tiga kali. [Tes berurutan](../../tests/teams-continual.test.mts) memeriksa urutan, isolasi, pembatalan, pembukuan dan lupa pada skenario sintetis. Bukti ini belum mengukur performa AI. Perbandingan bermodel pada data lintas keluarga dan replikasi studi penulis masih diperlukan.

Jika biaya tim melewati plafon, pencatatan tidak lengkap atau ada indikasi kebocoran, hentikan penggunaan snapshot, simpan jejak, lalu jalankan ulang kontrol solo atau router lama dari kondisi bersih. Latihan sidang yang bisa dicoba ialah membandingkan dua pemanggilan dengan `maxLoss` nol dan satu pada tes B4. Jelaskan mengapa perbaikan satu kasus baru dapat mengorbankan kasus lama.
