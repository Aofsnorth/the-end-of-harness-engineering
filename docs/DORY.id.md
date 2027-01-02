# Dory2.0 4B dalam sebelas konfigurasi TEOHE

[English](DORY.md) · Bahasa Indonesia

Studi ini menguji apakah jumlah putaran blok internal model mengubah jumlah solusi, panjang jawaban dan waktu per solusi pada soal singkat TEOHE. Model yang dipakai adalah NVIDIA-Nemotron-Labs Dory2.0 4B NVFP4 melalui llama.cpp lokal. Semua inferensi berjalan di mesin sendiri tanpa permintaan API berbayar. Studi ini opsional dan terpisah dari `pixi run reproduce`.

Dory2.0 membahas pengulangan satu blok model hingga beberapa kali untuk setiap token. **k** menyatakan jumlah putaran internal tersebut; retry mengirim permintaan baru dari luar model. Rancangan dan batasnya mengikuti [paper Dory2.0](https://arxiv.org/abs/2612.47240v1), sedangkan tugas, pengendali, klien dan penguji mengikuti matriks V8. Laporan Quarto disimpan sebagai `reports/dory-<hash>/hasil.html`.

## Membuat ulang HTML tanpa GPU

Sumber bukti adalah empat log inferensi CUDA dari 2 Januari 2027. [Manifest SHA-256](../metadata/dory-sha256.json) mencatat ID, ukuran dan checksum. Arsip `TEOHE-Dory2-20270102.zip` berisi empat JSONL dan empat checksum. Arsip tidak menyertakan log server, bobot atau kredensial. Kode mengikuti MIT. Hak atas teks, keluaran model dan data tetap mengikuti ketentuan sumber masing-masing.

Pada salinan baru, tempatkan arsip pendamping di `reports/`. Jika log asli sudah ada di `logs/`, arsip tidak diperlukan. Dengan Git dan Pixi 0.87.0 jalankan dari akar proyek.

```sh
pixi install --locked
pixi run --locked dory-reproduce
```

Untuk arsip di lokasi lain tambahkan `--archive JALUR_ZIP`. Skrip memverifikasi isi sebelum memulihkan berkas yang hilang sebagai hanya-baca. Berkas lama dengan checksum berbeda menghentikan proses. Node mengulang penilaian dan Python menghitung ulang hasil, lalu Quarto merender `reports/dory-<hash>/hasil.html` dan `hasil.json`. Nama direktori mengikuti isi dan versi alat. Laporan default berbahasa Inggris; tambahkan `--lang id` untuk templat `reports/dory.id.qmd` berbahasa Indonesia. Periksa empat blok, 252 slot, 257 panggilan, nol galat dan 51 perbandingan berpasangan. Salinan bersih untuk replay hanya memerlukan Pixi dan bukti ini setelah dependensi terpasang.

Keempat log mencatat perubahan lokal pada revisi dasar `01af84a` saat inferensi. Protokol mencatat hash sumber yang dipakai. Pengujian dari clone bersih memeriksa replay. Pengulangan inferensi baru dan replikasi oleh rekan adalah pemeriksaan terpisah.

## Keputusan desain

1. **Empat nilai k.** Setiap eksekusi menetapkan `dory2.num_loops` pada 1, 2, 3 atau 4 melalui argumen server. Nilai k yang sama berlaku untuk seluruh 63 slot dalam eksekusi itu. Efektif model memiliki `28 + 24*k` lapisan; angka ini diperiksa dari log pemuatan model, bukan hanya dari metadata GGUF. Cache KV memakai mode `per_loop`.
2. **Matriks yang sama dengan V8.** Enam strategi inti (`direct`, `pi`, `retry4`, `teohe6`, `v7Hybrid`, `teohe8`) menjalankan delapan tugas. Lima klien CLI (`deepseek`, `minimax`, `omp`, `opencode`, `claude`) menjalankan tiga tugas bersama. Totalnya 63 slot per k: 48 slot inti dan 15 slot CLI. Panel tiga tugas memakai kembali pengamatan tugas yang sama, bukan 11 tugas baru.
3. **Batas per slot dan per eksekusi.** Setiap slot memiliki batas 180 detik dan maksimal empat panggilan model. Setiap panggilan memakai konteks 4.096 token, maksimal 96 token keluaran, suhu 0, `reasoning off`, `cache_prompt=false`, dan decoding greedy. Satu eksekusi k dibatasi 252 panggilan dan 1.032.192 token masukan-keluaran. Batas ini ditetapkan sebelum inferensi.
4. **Verifikasi runtime.** `data/dory/study.json` menyematkan repositori Hugging Face, revisi, nama berkas, ukuran dan SHA-256 bobot, serta commit dan SHA-256 arsip llama.cpp. Runner memeriksa ukuran dan hash bobot, memeriksa manifest build terhadap hash biner, lalu mencocokkan override metadata, jumlah lapisan efektif dan offload GPU di log server. Jalur CUDA harus meng-offload seluruh lapisan; jalur CPU harus nol lapisan GPU.
5. **Perbandingan berpasangan.** Setiap tugas dan konfigurasi memiliki satu pengamatan per k. Perbandingan dilakukan pada tugas yang sama, bukan posisi acak. Acuan laporan adalah k lengkap terkecil; tambah dan hilang menghitung perubahan status lulus. Hanya eksekusi lengkap dengan protokol, versi klien, Pi, perangkat, sumber llama.cpp, biner dan bobot yang sama yang dibandingkan.
6. **Urutan dan biaya.** Urutan eksekusi k mengikuti daftar protokol `2, 1, 4, 3`; laporan mengurutkan hasil menurut k. Waktu mencakup panggilan model, proses klien, pemeriksaan lokal dan upaya gagal. Pengukuran tidak memasukkan unduhan, pemuatan model, listrik atau tarif. Biaya kalibrasi V6, V7 Hybrid dan V8 dibebankan sekali per strategi di setiap eksekusi.

## Menyiapkan inferensi baru

Gunakan checkout Windows x64, Git, Pixi 0.87.0, Visual Studio 2022 Build Tools (MSVC x64), CMake, Ninja, Python dan Node sesuai `pixi.lock`. Untuk jalur CUDA diperlukan CUDA Toolkit 12.8 dan GPU NVIDIA. Pengukuran yang dilaporkan memakai CUDA 12.8.93, MSVC 19.44 dan RTX 4060 Laptop 8 GB.

Siapkan dependensi proyek dan klien seperti pada [panduan V8](V8.id.md). Sediakan biner OMP 19.9.0 sesuai SHA-256 di panduan itu, lalu arahkan `TEOHE_OMP_EXE` ke berkas tersebut. Jalur di bawah adalah contoh. OMP 19.9.1 yang terpasang di mesin tidak memenuhi versi protokol.

```powershell
pixi install --locked
pixi run --locked inputs
pixi run --locked deps
pixi run --locked npm ci --prefix live/pi --ignore-scripts --no-fund --no-audit
$env:TEOHE_OMP_EXE = (Resolve-Path '.local/dory/bin/omp-19.9.0.exe').Path
```

Perintah berikut mengunduh dan memverifikasi bobot GGUF sesuai revisi terkunci.

```powershell
pixi run --locked python scripts/run_dory.py --fetch-only
```

Biner llama.cpp dibangun dari arsip sumber yang hash-nya diperiksa `scripts/build_dory.py`. Pada mesin uji, arsip diverifikasi terhadap `sourceZip` lalu diekstrak; CMake memakai Ninja, `GGML_CUDA=ON`, arsitektur `89-real` untuk RTX 4060, serta header NVML dari NVIDIA/go-nvml pada `.local/dory/cuda/include/nvml.h`. Tanpa header itu kompilasi backend CUDA gagal. Hasil build dipasang di `.local/dory/gpu/bin/llama-server.exe` bersama `build.json` berisi commit sumber, hash arsip dan hash biner. Jalur CPU dibangun dengan cara yang sama di `.local/dory/cpu/bin/`. Tidak ada biner atau bobot yang disimpan di Git.

```powershell
pixi run --locked dory-build
pixi run --locked dory-build --cuda
```

## Memeriksa protokol terkunci

Digest sudah ada di `data/dory/study.sha256`. Periksa nilai tersebut tanpa menggantinya. Digest mencakup konfigurasi, pelaksana studi, skrip kompilasi, sumber V8 dan rencana harness. Audit Python dan pelaporan berada di luar digest ini.

```powershell
pixi run --locked node scripts/dory.mts check
```

Studi ini memakai digest `ad7ee665c94cae0ff3cadb589da82f04af149e2dba59467e44cbd66df4034d7c`. Mengubah berkas yang di-hash setelah freeze akan membuat pemeriksaan berikutnya gagal dengan `changed-dory-protocol`; log lama tetap menyimpan digest aslinya.

## Menjalankan studi

Jalankan seluruh k dalam satu proses agar laporan dapat membandingkan keempat eksekusi. Untuk setiap k runner menyalakan llama-server pada loopback, menunggu model siap, memeriksa override dan jumlah lapisan, lalu menjalankan 63 slot melalui `scripts/dory.mts live`. Log server disimpan di `logs/dory-<id>-server.log`; log percobaan dan checksum ditulis ke `logs/dory-<id>.jsonl` dan `.sha256`.

```powershell
pixi run --locked dory-live --cuda
```

Jalur CPU tersedia dengan menghilangkan `--cuda`, tetapi pengukuran awal menunjukkan prompt 130 token memerlukan sekitar 10–13 detik (10–15 token/detik). Slot OMP mengirim prompt sistem sekitar 3.100 token, sehingga jalur CPU diperkirakan melampaui batas 178,5 detik per slot dan tidak cocok untuk studi lengkap ini. Eksekusi CUDA memakai offload penuh dan diverifikasi terpisah sebelum studi.

## Audit dan laporan

Setiap eksekusi diaudit segera setelah selesai. Audit memeriksa checksum log, header, argumen dan kedalaman runtime, batas panggilan/token, menghitung ulang ringkasan, lalu memutar ulang semua keputusan lewat Node tanpa inferensi baru. Kode keluar 2 menandakan galat operasional yang tercatat atau tidak ada panggilan; eksekusi seperti itu dipertahankan dalam laporan sebagai dikecualikan.

```powershell
pixi run --locked python scripts/audit_dory.py <id>
pixi run --locked python scripts/report_dory.py <id-k1> <id-k2> <id-k3> <id-k4>
pixi run --locked node scripts/dory.mts replay <id>
```

Pelaporan membuat `reports/dory-<hash>/hasil.html` dan `hasil.json` dari `reports/dory.qmd`. Proses ini tidak menjalankan model lagi. Untuk membandingkan semua k, sediakan satu eksekusi lengkap per k dengan protokol dan runtime yang sama; eksekusi yang mengandung galat tetap ditampilkan sebagai bukti, tetapi tidak masuk perbandingan.

## Hasil

Studi dijalankan pada 2 Januari 2027 dengan CUDA 12.8 pada RTX 4060 Laptop 8 GB. Keempat eksekusi menuntaskan 63 slot per nilai k tanpa galat operasional, jawaban terpotong atau token cache yang dilaporkan. Laporan Quarto tersimpan di `reports/dory-d474928576a0/hasil.html` beserta `hasil.json`. Angka di bawah dihitung ulang dari log yang lulus audit dan replay Node.

| k | ID eksekusi | Lapisan efektif | Lulus (63 slot) | Enam inti (48) | Lima CLI (15) | Panggilan | Token | Detik terukur |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | `dory-dad7d6a3-d835-466f-b5f5-3e83ee3644ea` | 52 | 30/63 | 22/48 | 8/15 | 84 | 29.409 | 122,625 |
| 2 | `dory-e61c0489-2767-42b7-91bc-85ab518bc1c0` | 76 | 61/63 | 46/48 | 15/15 | 56 | 22.901 | 109,684 |
| 3 | `dory-283d341e-57cc-4e03-b1e8-f48c3cf93a18` | 100 | 61/63 | 46/48 | 15/15 | 56 | 22.883 | 114,565 |
| 4 | `dory-7677290f-914a-4312-8748-bf6011c6f008` | 124 | 58/63 | 44/48 | 14/15 | 61 | 24.109 | 139,238 |

Detik terukur adalah jumlah waktu seluruh 63 slot unik ditambah satu kalibrasi aktual (366, 415, 337 dan 343 ms), tanpa waktu muat model dan unduhan. Dalam setiap blok terdapat 10 solusi tanpa panggilan model, yaitu 3 dari V6, 3 dari V7 Hybrid dan 4 dari V8. Pada k = 2 dan 3, 51 dari 53 slot yang memakai model lulus. Dua kegagalan terjadi pada `py-pack` di kontrol langsung dan Pi. Pada k = 4, Pi, Retry dan Claude Code juga gagal pada `py-root`.

Server melaporkan offload `53/53` lapisan ke GPU untuk semua k. Jumlah lapisan efektif 52, 76, 100 dan 124 sesuai `28 + 24*k`.

| Konfigurasi | Soal | k = 1 | k = 2 | k = 3 | k = 4 |
|---|---:|---:|---:|---:|---:|
| Langsung | 8 | 1 | 7 | 7 | 7 |
| Pi | 8 | 1 | 7 | 7 | 6 |
| Retry | 8 | 1 | 8 | 8 | 7 |
| V6 | 8 | 6 | 8 | 8 | 8 |
| V7 Hybrid | 8 | 6 | 8 | 8 | 8 |
| V8 | 8 | 7 | 8 | 8 | 8 |
| DeepSeek Harness | 3 | 1 | 3 | 3 | 3 |
| MiniMax Code | 3 | 2 | 3 | 3 | 3 |
| OMP | 3 | 2 | 3 | 3 | 3 |
| OpenCode | 3 | 2 | 3 | 3 | 3 |
| Claude Code | 3 | 1 | 3 | 3 | 2 |

**Semua konfigurasi memperoleh tambahan solusi terhadap k = 1.** Laporan berpasangan memilih k lengkap terkecil, k = 1, sebagai acuan. Karena itu tabel pasangan tidak menampilkan kemunduran dari k = 2 atau 3 ke k = 4: Pi turun dari 7/8 menjadi 6/8, Retry dari 8/8 menjadi 7/8 dan Claude Code dari 3/3 menjadi 2/3. Jumlah lulus total k = 2 dan k = 3 sama, 61/63; k = 4 turun ke 58/63. V6, V7 Hybrid dan V8 tetap 8/8 pada k = 2 sampai 4.

**Jawaban langsung lebih pendek setelah k = 1.** Untuk kontrol langsung, masukan tetap 1.139 token, sedangkan keluaran turun dari 95 token pada k = 1 menjadi 73, 67 dan 67 token pada k = 2, 3 dan 4. Keluar per panggilan turun dari 11,875 menjadi 9,125, 8,375 dan 8,375. Lulus naik dari 1/8 menjadi 7/8. Pada panel tiga soal bersama, perubahan panjang keluaran tidak seragam: MiniMax, OMP dan OpenCode masing-masing naik 4,8%, 10,0% dan 4,8% dari k = 1 ke k = 2, lalu tetap. Total token ketiga klien itu relatif datar karena masukan sistem mendominasi.

**Waktu terendah tercatat pada k = 2.** Waktu seluruh slot turun dari 122,625 detik pada k = 1 ke 109,684 detik pada k = 2, lalu naik ke 114,565 dan 139,238 detik. Sebagian biaya k = 1 berasal dari 84 panggilan, termasuk 29 panggilan Retry, dibandingkan 56 panggilan pada k = 2 dan 3. Waktu per jawaban lulus juga dipengaruhi jumlah lulus; pada kontrol langsung, waktu per lulus turun dari 3,763 menjadi 0,748, 0,827 dan 1,045 detik. Urutan eksekusi mengikuti protokol `2, 1, 4, 3`, hanya satu pengukuran per k dan beban latar tidak dikendalikan, sehingga selisih waktu kecil belum dapat dipisahkan dari kebisingan atau urutan.

**Contoh perhitungan biaya.** Kontrol langsung k = 2 memakai 1.139 token masukan dan 73 token keluaran, total 1.212 token untuk delapan tugas. Dibagi tujuh solusi yang lulus menghasilkan 173,143 token dan 0,748 detik per solusi. Pada k = 4, 1.206 token dibagi tujuh solusi menghasilkan 172,286 token, tetapi waktunya 1,045 detik per solusi. Model dimuat ulang di luar pengukuran untuk setiap k.

Untuk memilih keempat ID asli secara eksplisit, gunakan perintah berikut setelah memulihkan log.

```powershell
pixi run --locked python scripts/report_dory.py dory-dad7d6a3-d835-466f-b5f5-3e83ee3644ea dory-e61c0489-2767-42b7-91bc-85ab518bc1c0 dory-283d341e-57cc-4e03-b1e8-f48c3cf93a18 dory-7677290f-914a-4312-8748-bf6011c6f008
```

## Batas kesimpulan

- Delapan soal inti dan tiga soal bersama adalah sampel kecil dan sudah dipakai pada V6/V8. Satu pengamatan per pasangan tugas-k tidak menambah jumlah tugas independen ketika k bertambah.
- Paper melaporkan rerata geometrik lintas 13 tolok ukur dengan suhu 1 dan konteks 262.144 token. Pilot ini memakai soal pendek, decoding greedy, konteks 4.096 dan batas 96 token keluaran; jawaban panjang dapat terpotong.
- Perbedaan antarstrategi dapat mencerminkan beberapa perubahan sekaligus, misalnya jumlah pemeriksaan lokal, instruksi dan jalur transport. Klien CLI hanya mengirim teks tanpa alat bawaan; nama klien menunjukkan perangkat lunak yang mengakses model yang sama.
- Waktu dapat dipengaruhi beban mesin dan urutan eksekusi. Tidak ada klaim tentang penghematan biaya rupiah, listrik atau kinerja model lain.
- Untuk penilaian capstone, konsistensi bukti otomatis belum menggantikan pengujian dari salinan bersih dan laporan replikasi rekan seperti diminta rubrik Khan Lab.
