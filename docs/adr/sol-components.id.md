# Memeriksa perilaku ekstensi SoL-Pi

[English](sol-components.md) · Bahasa Indonesia

Sumber yang diperiksa adalah [naskah SoL-Pi v1](https://arxiv.org/html/2609.20519v1) dan [kode NVIDIA](https://github.com/NVlabs/SoL-Pi/tree/9f549646f846df9a8c51980eaf0a399c31bc58d2) berlisensi MIT. Uji ekstensi memakai SDK Pi 1.3.0 pada kunci NVIDIA. Jalur pilot memakai CLI Pi 1.12.0. Perbedaan versi ini membatasi perbandingan. Keduanya tidak boleh berbagi direktori pemasangan.

```powershell
git clone https://github.com/NVlabs/SoL-Pi.git .local/sol-check
git -C .local/sol-check checkout --detach 9f549646f846df9a8c51980eaf0a399c31bc58d2
pixi run npm ci --prefix .local/sol-check --ignore-scripts --no-audit --no-fund
pixi run node --test tests/sol-components.mts
```

Uji integrasi menjalankan handler resmi terpisah dan bersama-sama dalam proses dengan izin baca terbatas, tulis direktori sementara, tanpa jaringan dan peluncuran proses. Ini uji perilaku ekstensi dengan fixture sintetis. Probe hanya memakai data tepercaya dan tidak diberi kode agent eksternal.

| Mekanisme | Bukti yang harus dilihat |
|---|---|
| Action Fusion | Perubahan berkas tepercaya diikuti panggilan pemeriksaan dalam satu giliran. Tidak ada shell dari keluaran model. |
| ObservationPack | Dua proyeksi menampilkan observasi asli. Berikutnya berupa referensi stabil. Recall mengembalikan isi yang cocok. |
| Evidence-Preserving Reducer | Kutipan dengan bukti valid diterima. Kutipan yang tidak cocok memulihkan log asli. Permintaan model adalah fixture. |
| Online Context Compact | Plan selesai memicu jalur pemadatan pada konteks buatan. Tes memeriksa pemanggilan, bukan mutu ringkasan. |

Pada pilot, penawaran alat hanya sah bila proxy benar-benar menerima `obs_recall`. Tidak tersedia hasil alat besar. Karena itu tak ada bukti penghematan dari pemadatan di tugas ini. Varian v2 multi-model memerlukan persetujuan dan kontrol terpisah agar biaya model pendamping tidak tercampur dengan perbandingan utama.
