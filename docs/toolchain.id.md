# Menjalankan ulang TEOHE

[English](toolchain.md) · Bahasa Indonesia

Mulai di direktori utama salinan bersih. Siapkan Git, [Pixi](https://pixi.prefix.dev/latest/installation/) 0.87.0 dan akses internet untuk mengambil paket pertama kali. Jalankan dua perintah berikut.

```sh
pixi install --locked
pixi run reproduce
```

[Opsi `--locked`](https://pixi.prefix.dev/latest/reference/cli/pixi/install/) menghentikan pemasangan bila manifest dan kunci tidak cocok. Perintah kedua memasang paket npm, memulihkan [arsip terverifikasi](adr/archived-inputs.id.md), memeriksa tipe, format dan lint, menjalankan tes, menghitung ulang hasil dan merender laporan. Perintah ini juga menjalankan **inferensi Qwen lokal di CPU**. Saat cache kosong, siapkan sekitar 988 MB untuk bobot serta ruang tambahan untuk pustaka dan lingkungan. Lihat [panduan CPU](../live/cpu/README.id.md) sebelum mengunduh.

Buka `reports/capstone.html` untuk analisis arsip. Laporan studi terdahulu dan presentasi ada di `reports/index.html` serta `reports/slides.html`. Inferensi CPU menghasilkan `logs/cpu-…-report/cpu.html` dan [pilot V7](V7.id.md) di `reports/v7.html`. Keduanya memakai bobot Qwen yang diverifikasi, dalam proses terpisah. Periksa ID eksekusi dan kode keluar sebelum mengutip hasil. Berkas dari percobaan lama dapat tersisa setelah kegagalan.

## Alat dan platform

| Sumber | Versi yang dikunci | Kegunaan |
| --- | --- | --- |
| `pixi.lock`, conda-forge | Node.js 26.15.1, npm bawaan Node (11.21.3 di Windows) | CLI, eksekusi TypeScript tanpa transpile terpisah dan tes |
| `pixi.lock` | TypeScript 5.9.3, Biome 2.6.9 | Pemeriksaan tipe tanpa emit, lint dan format |
| `pixi.lock` | Python 3.12.16, Quarto 1.10.20, Deno 2.7.14, Pandoc 3.10 | Interpreter untuk utilitas lokal dan perender dokumen. Laporan tidak memerlukan Jupyter |
| `pixi.lock`, `live/cpu/uv.lock` | uv 0.14.0, PyTorch 2.10.0+cpu, Transformers 4.57.6 | Demo CPU di Windows AMD64 atau Linux x86_64 dengan glibc minimal 2.28 |
| `live/pi/package-lock.json` | Pi sesuai versi dan SHA-256 bundel di kedua arsip V6 | Penghubung ke model untuk inferensi baru |
| `package-lock.json`, npm | `@types/node` 26.6.12, `quickjs-emscripten` 0.32.0 serta dependensi transitif | Tipe Node dan mesin JavaScript terpisah berbasis WebAssembly |

Pengujian lokal menggunakan Windows x86-64. Resolver Pixi juga membuat kunci `linux-64`. Workflow [Reproduce](../.github/workflows/reproduce.yml) menyiapkan Windows dan Ubuntu di runner GitHub terpisah tanpa mengambil cache lingkungan dari pekerjaan terdahulu. Kunci yang berhasil dibuat tidak membuktikan tes Linux sudah lulus. Lihat [status proyek](STATUS.id.md) untuk bukti eksperimen dan batas validasi.

Pilot awal memakai Node 26.7.0 dari sistem. `pixi search nodejs -p win-64 -l -1` tidak menampilkan versi itu. Kunci baru memakai versi 26.15.1 yang tersedia pada kedua platform. Untuk mengetahui versi yang benar-benar terpilih, gunakan `pixi run node -v`, `pixi run npm -v`, `pixi run python --version`, `pixi run biome --version` dan `pixi run quarto --version`. Di Windows, `pixi run where.exe node npm tsc quarto python biome` menampilkan jalur hasil resolusi. Pastikan urutan pertama berada di lingkungan Pixi.

Launcher `tsc.cmd` dari paket Windows gagal pada nama folder berspasi. Tugas `typecheck` menjalankan berkas CLI TypeScript langsung memakai Node dalam prefix Pixi. Launcher `quarto.cmd` mengalami masalah serupa dan nilai bawaan plugin DOM mengarah ke direktori build. Tugas `render` di Windows memanggil `quarto.js` dari paket yang sama melalui Deno yang dikunci, dengan jalur dikutip. Kedua platform memakai plugin DOM yang diaktifkan Pixi. Perender memiliki izin lokal untuk menjalankan alat pelaporan. Gunakan dokumen proyek tepercaya, jangan masukkan kode keluaran model sebagai blok eksekusi.

## Menelusuri kegagalan

| Perintah | Cakupan |
| --- | --- |
| `pixi run --dry-run reproduce` | Tampilkan urutan kerja tanpa menjalankannya |
| `pixi run inputs` | Ambil atau verifikasi arsip dan checksum sesuai `metadata/raw-sha256.json` |
| `pixi run reproduce-offline` | Tes, analisis, audit, laporan dan slide dari arsip saja. Tidak menjalankan model |
| `pixi run reproduce-cpu` | Hanya demo inferensi Qwen dan pemeriksaan hasil baru |
| `pixi run reproduce-full` | Analisis arsip dan replikasi kedua model utama pada Windows x64 dengan GPU NVIDIA. Lihat [LIVE](LIVE.id.md) |
| `pixi run prompt-audit` | Periksa model, bentuk pesan, alat dan hitungan token dalam arsip V6 |
| `pixi run typecheck` | TypeScript strict, termasuk tipe pustaka. Deklarasi DOM diperlukan untuk tipe WebAssembly |
| `pixi run format-check`, `pixi run lint` | Kode `.mts` di akar, `src`, `scripts`, dan `tests`. Peringatan lint menggagalkan tugas |
| `pixi run format` | **Menulis** format LF pada cakupan yang sama. Biome juga dapat memformat konfigurasinya sendiri |
| `pixi run test` | Tes Node akar dan setiap `tests/*.test.mts`. Tes sintetis hanya membuktikan perilaku komponen |
| `pixi run test-runtime` | Tes Python di `tests/test_*.py` |
| `pixi run check` | Gabungan pemeriksaan kode dan tes Node serta Python |
| `pixi run capstone` | Hitung ulang dan audit hasil V6, lalu render `reports/capstone.qmd` |
| `pixi run analyze`, `pixi run report` | Analisis saja atau analisis diikuti render laporan tambahan dan slide |
| `pixi run demo`, `pixi run smoke`, `pixi run integration` | Demo sintetis. Dua perintah terakhir memerlukan Pi dan ekstensi SoL-Pi lokal |
| `pixi run live` disertai argumen CLI di [LIVE](LIVE.id.md) | Inferensi baru. Bobot model, server lokal, PyTorch, Pi dan ekstensi terpisah dari lingkungan analisis |

Setiap tugas yang memerlukan paket JavaScript bergantung pada [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/). Perintah ini mengganti `node_modules` sesuai kunci dan menolak perbedaan dengan `package.json`. Instalasi menonaktifkan skrip paket. Jalankan satu proses pemasangan per salinan kerja supaya pemasangan ulang tidak mengganggu proses lain.

## Mengulang tanpa mengunduh paket npm

Sesudah satu reproduksi dengan internet, gunakan cache dan lingkungan yang sama. Nama tugas `reproduce-offline` mengacu pada analisis tanpa inferensi. Saat arsip belum ada, skrip mencoba objek Git lokal lalu HTTPS. Jalankan `pixi run --locked python scripts/fetch_data.py --offline` terlebih dahulu untuk memulihkan arsip tanpa unduhan. Hentikan prosedur jika perintah itu gagal. Dalam sesi PowerShell baru jalankan

```powershell
$env:npm_config_offline = 'true'
pixi run --locked reproduce-offline
```

Di Linux gunakan `npm_config_offline=true pixi run --locked reproduce-offline`. Mode [offline npm](https://docs.npmjs.com/cli/v11/using-npm/config/#offline) gagal bila cache tidak lengkap. Opsi standar `--prefer-offline` mengizinkan pengunduhan yang masih dibutuhkan. Jika cache kosong, jalankan kembali dua perintah instalasi awal saat terhubung. Penanda offline npm berlaku untuk npm saja. Ia tidak memblokir jaringan pada sistem operasi.

Pada 29 Desember 2026, uji alat di direktori sementara Windows berspasi memeriksa instalasi terkunci, deteksi perubahan CRLF oleh format, pengujian berkas akar dan subfolder, pemuatan QuickJS, pengabaian berkas di luar cakupan, serta lokasi keluaran HTML. Pengulangan dengan cache terisi, mode offline npm dan proxy HTTP/S yang tidak dapat dihubungi juga berhasil pada fixture tersebut. Uji ini terpisah dari reproduksi keseluruhan proyek dan dari penilaian kemampuan model.
