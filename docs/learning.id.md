# Belajar sebelum dan selama tugas

[English](learning.md) · Bahasa Indonesia

## Mengapa dipisahkan?

Jika agent memperbaiki satu jawaban setelah melihat contoh yang gagal, ia mungkin hanya menyelesaikan contoh itu. Untuk menguji transfer, pisahkan soal yang dipakai untuk belajar, soal pemilihan perubahan dan soal tempat mengukur dampaknya. Jalur belajar memakai tiga peran data. `distance` untuk latihan, `lower` untuk validasi B3 dan `stock` untuk demonstrasi setelah pembekuan. Semuanya miniatur yang sudah diketahui pengembang. Tidak ada hasil final dari jalur ini.

### B3 dan perubahan dalam tugas

`learn live NAME b3` menjalankan `predeploy`. Dua strategi pengusul dicoba pada data latih. Blueprint terpilih mendapat pemeriksaan ulang pada validasi. Perubahan hanya dipertahankan bila rerata meningkat tanpa kehilangan keberhasilan sebelumnya. Snapshot disalin sebelum mengerjakan setiap tugas berikutnya. Di dalam satu tugas, pekerja mengusulkan jawaban, tes pengembangan memberi diagnosis, lalu evolver memilih perubahan yang dapat diperiksa. Perubahan dalam tugas direset saat tugas berakhir.

### B4 dan perubahan lintas tugas

`b4` memulai dua tahap pengembangan dari memori kosong. `b4-reverse` membalik urutan dan memulai ulang. Keduanya memisahkan tugas pertama tiap tahap, validasi, kasus lama dan probe yang hanya dibaca untuk laporan. Setiap tahap mencatat keputusan sebelum belajar. Memori yang dipertahankan tersedia di jurnal hasil. Perintah baru tidak otomatis mengambil memori lama. Kehilangan kemampuan dihitung dari selisih nilai terbaik terdahulu dengan nilai terakhir pada tiap kelompok probe lama. Lihat `src/teams/continual.mts` dan [ADR delegasi](adr/teams.id.md).

### C3 dan pemilihan tim

`router` mencatat sukses pada tes pengembangan, jumlah panggilan dan batas tim untuk solo serta dua pekerja independen. Perkiraan keberhasilan dihaluskan supaya satu kemenangan tidak memberi probabilitas sempurna. Nilai memperhitungkan fraksi kuota terpakai. Pencarian PUCT menyeimbangkan eksplorasi dan cabang dengan hasil baik. `router-full` menambahkan delegasi perencanaan, pemeriksaan dan Council. Model keputusan hanya tabel kecil. Satu tugas latih tidak cukup untuk membuktikan router belajar generalisasi.

### Pengusul RL

`rl` mengubah parameter tabel dengan REINFORCE. Keadaan menunjukkan tes awal berhasil atau gagal. Pilihan berupa perubahan satu instruksi. Jika dua pilihan mempunyai bobot terbaik sama, model menahan perubahan. Lihat bagian [evolusi](adr/evolution.id.md). Latihan ini tidak melatih LLM dengan GRPO. Sebuah update bernilai nol adalah hasil sah ketika reward sama dengan baseline.

## Urutan demo

Jalankan setelah server hidup dan prasyarat pada [panduan live](LIVE.id.md) terpenuhi.

```powershell
pixi run node cli.mts learn live demo-router router
pixi run node cli.mts learn replay logs/demo-router.jsonl
pixi run node cli.mts learn live demo-b3 b3
pixi run node cli.mts learn live demo-b4 b4
pixi run node cli.mts learn live demo-reverse b4-reverse
pixi run node cli.mts learn live demo-rl rl
```

Jangan memakai ulang nama hasil. Label `frozen` menandai pengukuran setelah strategi belajar dibekukan. Waktu tiap segmen tidak boleh dihitung ganda bila jam dua tugas saling bertumpang tindih. Total kerja pengusul, verifikasi dan model tetap ditagihkan. Batas panggilan berlaku per konteks tugas dan batas waktu B3 mulai saat kedua konteks dibuka. Kegagalan latihan menghentikan evaluasi yang bergantung padanya dan tetap tercatat.

**Latihan sidang.** Periksa segmen pertama pada arsip router. Tunjukkan variabel yang tersedia untuk pembelajaran. Temukan peristiwa `score`, lalu periksa bahwa hanya tahap evaluasi beku yang memuatnya. Jelaskan mengapa urutan tugas B4 perlu dibalik dan mengapa kemenangan satu tugas belum membuktikan penghematan lintas tugas.
