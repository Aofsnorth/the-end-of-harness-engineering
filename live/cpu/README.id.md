# Inferensi CPU untuk demonstrasi V6

[English](README.md) · Bahasa Indonesia

Tujuannya adalah menguji jalur inferensi lokal dari awal pada mesin tanpa GPU.
Data utama tetap berasal dari dua blok GPU. Model, presisi, perangkat dan
jumlah soal di sini berbeda sehingga hasil demonstrasi dilaporkan terpisah.

## Prosedur

Untuk menguji pemuatan dan satu respons asli saja, jalankan dari akar proyek.

```sh
pixi install --locked
pixi run --locked python live/cpu.py --probe-only
```

Probe membutuhkan koneksi internet saat cache belum ada. Ia memakai profil
[Qwen2.5-Coder-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct/tree/ea3f2471cf1b1f0db85067f1ef93848e38e88c25).
Lihat [profil beserta SHA-256](../../data/profiles/qwen-coder.json) dan
[lisensi](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct/blob/ea3f2471cf1b1f0db85067f1ef93848e38e88c25/LICENSE)
sebelum mengunduh. Ukuran berkas bobot 988.097.824 byte. Tokenizer, Python
dan lingkungan pustaka memerlukan ruang tambahan.

1. [Peluncur](../cpu.py) menggunakan Python serta uv dari Pixi, memasang
   wheel yang terkunci di `live/cpu/uv.lock` ke `.local/cpu`. Lock mencakup
   Windows AMD64 dan Linux x86_64 dengan glibc setidaknya 2.28.
   [Indeks CPU PyTorch](https://docs.astral.sh/uv/guides/integration/pytorch/)
   dipakai secara eksplisit agar CUDA tidak menjadi dependensi.
2. [Adaptor](serve.py) memeriksa profil terhadap rencana transfer, lalu
   memanggil [pengunduh](../fetch_profile.py). Berkas yang belum tersedia
   diambil dari revisi yang dipatok. Setiap berkas termasuk salinan cache
   harus cocok dengan inventaris dan checksum. Jika transfer terputus,
   simpan berkas `.partial` di luar folder revisi sebelum mencoba kembali.
3. Model dimuat dari safetensors lokal sebagai FP32 pada CPU dengan dua
   thread komputasi. Seed 1729, konteks maksimum 4096 token, keluaran
   maksimum 96 token dan decoding greedy. Konfigurasi bawaan Qwen mengaktifkan
   sampling, sehingga implementasi memeriksa konfigurasi efektif setelah
   penggabungan. Kode model jarak jauh dan akses jaringan Hub dinonaktifkan.
4. Probe menguji adanya balasan teks. Pengukuran yang melewati pemeriksaan
   ini masih harus dinilai oleh evaluator. Kolom `peakBytes` adalah puncak
   memori residen proses sejak peluncuran. `freeBytes` menyatakan perkiraan
   RAM host yang tersedia setelah inferensi. Keduanya berbeda dari metrik
   memori GPU. Cache KV hanya digunakan dalam satu panggilan.

Pengujian kontrak perangkat lunak dapat dijalankan tanpa model dengan
`pixi run --locked python -B -m unittest discover -s tests -p test_cpu.py`.
Kasus buatan dalam tes tidak menghasilkan skor kemampuan model.
