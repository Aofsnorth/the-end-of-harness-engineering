# Pilot API opsional melalui 9Router

[English](API-PILOT.md) · Bahasa Indonesia

Jalur ini mengirim pertanyaan publik terpilih ke gateway lokal yang dapat meneruskan permintaan ke penyedia eksternal berbayar. Pengujian default dan GitHub Actions tidak menjalankan inferensi API. Jangan memakai kredensial produksi untuk tes otomatis.

## Protokol

[Konfigurasi](../data/api/pilot.json) mencatat ID model, port, suhu, jumlah panggilan maksimum dan batas jawaban. Hanya alamat loopback yang digunakan. Pi berjalan dengan sesi baru setiap panggilan dan kredensial lokal pengganti. Hanya penghubung yang mengetahui kunci gateway. Penghubung memeriksa kecocokan pesan, menormalkan direktori kerja menjadi `/workspace`, melarang tool native dan menolak redirect. Contoh pengembangan boleh dikirim untuk revisi. Penguji akhir tetap di mesin lokal.

Dua tugas pertama berasal dari smoke Qwen. `py-root` dipilih karena sebelumnya membedakan strategi di LFM3. Ini pemeriksaan eksploratif dengan satu pengulangan, tanpa pemilihan tugas secara buta. Urutan merupakan subset rencana GPU V7. Keempat metode menggunakan Pi secara nyata.

- `pi` mendapat satu kesempatan. `retry4` dapat meminta revisi sampai empat panggilan dengan umpan balik pengembangan.
- `teohe6` dan `v7Hybrid` dapat menyelesaikan tugas secara lokal. Jatah awal 16 pemeriksaan, biaya kalibrasi dasar dibebankan satu kali per metode. V7 Hybrid dapat menambahkan petunjuk ketika dibutuhkan. Pilot ini tidak melakukan seleksi 16 versus 32.
- Durasi mencakup peluncuran Pi, jaringan, respons, pemeriksaan dan penilaian. Tidak ada pengurangan waktu permintaan pertama. Token berasal dari pemakaian yang dikembalikan gateway. Tidak ada penghitungan tokenizer lokal untuk model API, jaminan versi bobot atau nilai tagihan. Penghitungan ulang log tidak mengirim permintaan baru.

## Menjalankan di PowerShell

Gunakan checkout lokal cabang `experiment/loopback-api-pilot`. Siapkan gateway yang disetujui pada port dalam konfigurasi. Lihat [panduan lingkungan](toolchain.id.md) untuk pemasangan Pixi.

```powershell
pixi install --locked
pixi run --locked inputs
pixi run --locked deps
pixi run --locked npm ci --prefix live/pi --ignore-scripts --no-fund --no-audit
```

Perintah berikut memulai eksperimen baru. Jika sudah menggunakan variabel lingkungan `NINEROUTER_KEY`, cukup jalankan perintah Node di dalam blok `try`. Jika belum, gunakan terminal PowerShell 7 privat.

```powershell
$env:NINEROUTER_KEY = Read-Host -MaskInput "Kunci 9Router"
try {
    pixi run --locked node scripts/api-pilot.mts live
} finally {
    Remove-Item Env:NINEROUTER_KEY
}
```

Ganti ID berikut dengan ID eksekusi yang dicetak. Untuk audit, kedua berkas `logs/<id>.jsonl` dan `logs/<id>.jsonl.sha256` harus tersedia di checkout tersebut.

```powershell
pixi run --locked python scripts/audit_api.py api-71cbded2-4819-40c3-bdc2-59395c7e3d03
```

Replay Node memeriksa aksi, anggaran, petunjuk dan verdict setiap percobaan. Python menghitung ulang pasangan, pemakaian token serta biaya per solusi, lalu menyimpan laporan `reports/<id>.md`. Kegagalan layanan, bukti yang hilang atau pemakaian tidak valid menghentikan studi. Pertahankan log parsial dan ID awal. Jangan menafsirkan hasil parsial sebagai perbandingan lengkap.

## Batas kesimpulan

Model yang diminta adalah `cbai/deepseek-v4.1-flash`. Semua respons pilot pertama melaporkan `deepseek-v4.1-flash`. Label revisi 1214 berasal dari pemilik proyek dan tidak terkonfirmasi dari metadata respons. Tidak ada petunjuk tambahan yang aktif selama pilot tersebut. Keberhasilan di tiga soal tidak membuktikan keunggulan hibrida, kompatibilitas setiap model atau manfaat kalibrasi otomatis. Lihat juga [metode dan landasan penelitian V7](adr/v7-evidence.id.md).
