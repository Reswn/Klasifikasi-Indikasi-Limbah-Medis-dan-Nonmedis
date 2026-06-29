# PENGUJIAN BLACK-BOX SISTEM KLASIFIKASI LIMBAH

## 1. Tujuan Pengujian

Pengujian black-box dilakukan untuk memastikan seluruh fungsi pada halaman pengujian model dapat berjalan sesuai kebutuhan pengguna tanpa memeriksa struktur internal program.

Pengujian mencakup proses pemilihan citra, validasi berkas, pratinjau citra, pengiriman citra, proses klasifikasi, penyajian hasil prediksi, fungsi reset, serta penanganan kesalahan pada layanan inferensi.

## 2. Lingkungan Pengujian

| Komponen               | Keterangan                     |
| ---------------------- | ------------------------------ |
| Sistem operasi         | Windows                        |
| Browser                | Google Chrome                  |
| Antarmuka web          | EJS, HTML, CSS, dan JavaScript |
| Backend web            | Node.js dan Express            |
| Layanan inferensi      | FastAPI                        |
| Model klasifikasi      | MobileNetV2                    |
| Format model           | TensorFlow Lite Float16        |
| Ukuran input           | 224 × 224 piksel               |
| Kelas keluaran         | Medis dan Nonmedis             |
| Threshold klasifikasi  | 0,5                            |
| Format citra           | JPEG, JPG, dan PNG             |
| Ukuran berkas maksimal | 5 MB                           |

## 3. Skenario Pengujian Fungsional

| No. | Skenario Pengujian                            | Data Masukan                                        | Hasil yang Diharapkan                                           | Hasil Aktual | Status |
| --: | --------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------- | ------------ | ------ |
|   1 | Membuka halaman pengujian model               | Mengakses `/model-test`                             | Halaman pengujian model ditampilkan dengan benar                |              |        |
|   2 | Memilih citra JPG                             | Citra JPG kurang dari 5 MB                          | Sistem menerima berkas dan menampilkan pratinjau citra          |              |        |
|   3 | Memilih citra JPEG                            | Citra JPEG kurang dari 5 MB                         | Sistem menerima berkas dan menampilkan pratinjau citra          |              |        |
|   4 | Memilih citra PNG                             | Citra PNG kurang dari 5 MB                          | Sistem menerima berkas dan menampilkan pratinjau citra          |              |        |
|   5 | Memilih format berkas yang tidak didukung     | Berkas PDF, TXT, DOCX, atau format lain             | Sistem menolak berkas dan menampilkan pesan kesalahan           |              |        |
|   6 | Memilih citra berukuran lebih dari 5 MB       | Citra JPEG atau PNG lebih dari 5 MB                 | Sistem menolak citra dan menampilkan pesan batas ukuran         |              |        |
|   7 | Menjalankan prediksi tanpa memilih citra      | Tombol Uji Model ditekan tanpa citra                | Sistem meminta pengguna memilih citra terlebih dahulu           |              |        |
|   8 | Menjalankan prediksi citra medis              | Citra limbah medis                                  | Sistem menampilkan hasil prediksi Medis                         |              |        |
|   9 | Menjalankan prediksi citra nonmedis           | Citra limbah nonmedis                               | Sistem menampilkan hasil prediksi Nonmedis                      |              |        |
|  10 | Menampilkan nilai confidence                  | Citra yang valid                                    | Sistem menampilkan nilai confidence hasil prediksi              |              |        |
|  11 | Menampilkan nilai probabilitas                | Citra yang valid                                    | Sistem menampilkan nilai probabilitas hasil prediksi            |              |        |
|  12 | Menampilkan waktu inferensi                   | Citra yang valid                                    | Sistem menampilkan waktu inferensi dalam milidetik              |              |        |
|  13 | Menampilkan identitas model                   | Citra yang valid                                    | Sistem menampilkan MobileNetV2 dan TensorFlow Lite Float16      |              |        |
|  14 | Menekan tombol prediksi berulang kali         | Tombol Uji Model ditekan beberapa kali dengan cepat | Sistem mencegah pengiriman permintaan prediksi ganda            |              |        |
|  15 | Menekan tombol Reset                          | Citra dan hasil prediksi telah ditampilkan          | Sistem menghapus citra, pesan, dan hasil prediksi               |              |        |
|  16 | Menjalankan prediksi saat FastAPI tidak aktif | Layanan FastAPI dihentikan                          | Sistem menampilkan pesan bahwa layanan inferensi tidak tersedia |              |        |
|  17 | Mengunggah berkas citra rusak                 | Berkas berekstensi JPG tetapi isinya tidak valid    | Sistem menolak berkas dan menampilkan pesan kesalahan           |              |        |
|  18 | Mengunggah citra baru setelah prediksi        | Memilih citra lain setelah hasil tampil             | Sistem mengganti pratinjau dan membersihkan hasil sebelumnya    |              |        |

## 4. Pengujian Hasil Klasifikasi

Pengujian hasil klasifikasi dilakukan menggunakan beberapa citra limbah medis dan nonmedis. Setiap citra diuji melalui halaman pengujian model, kemudian hasil prediksi, confidence, probabilitas, dan waktu inferensi dicatat.

| No. | Nama Citra | Kelas Sebenarnya | Hasil Prediksi | Confidence | Probabilitas | Waktu Inferensi | Status |
| --: | ---------- | ---------------- | -------------- | ---------: | -----------: | --------------: | ------ |
|   1 |            | Medis            |                |            |              |                 |        |
|   2 |            | Medis            |                |            |              |                 |        |
|   3 |            | Medis            |                |            |              |                 |        |
|   4 |            | Medis            |                |            |              |                 |        |
|   5 |            | Medis            |                |            |              |                 |        |
|   6 |            | Nonmedis         |                |            |              |                 |        |
|   7 |            | Nonmedis         |                |            |              |                 |        |
|   8 |            | Nonmedis         |                |            |              |                 |        |
|   9 |            | Nonmedis         |                |            |              |                 |        |
|  10 |            | Nonmedis         |                |            |              |                 |        |

Status pengujian diisi menggunakan ketentuan berikut:

* **Berhasil**, apabila hasil prediksi sama dengan kelas sebenarnya.
* **Tidak berhasil**, apabila hasil prediksi berbeda dari kelas sebenarnya.

## 5. Pengujian Integrasi Sistem

Pengujian integrasi dilakukan untuk memastikan seluruh komponen sistem dapat berkomunikasi dengan benar.

Alur integrasi yang diuji adalah sebagai berikut:

```text
Pengguna memilih citra
        ↓
Frontend melakukan validasi citra
        ↓
Frontend mengirim POST /api/predict
        ↓
Backend Node.js menerima citra
        ↓
Backend meneruskan citra ke FastAPI
        ↓
FastAPI melakukan preprocessing
        ↓
Model MobileNetV2 TFLite melakukan inferensi
        ↓
FastAPI mengirim hasil prediksi ke Node.js
        ↓
Node.js mengirim hasil ke frontend
        ↓
Frontend menampilkan hasil klasifikasi
```

Tabel pengujian integrasi:

| No. | Komponen yang Diuji         | Hasil yang Diharapkan                                  | Hasil Aktual | Status |
| --: | --------------------------- | ------------------------------------------------------ | ------------ | ------ |
|   1 | Frontend ke backend Node.js | Citra berhasil dikirim melalui endpoint `/api/predict` |              |        |
|   2 | Node.js ke FastAPI          | Citra berhasil diteruskan ke endpoint `/predict`       |              |        |
|   3 | FastAPI ke model TFLite     | Model menerima tensor berukuran `[1, 224, 224, 3]`     |              |        |
|   4 | Model TFLite ke FastAPI     | Model menghasilkan probabilitas kelas medis            |              |        |
|   5 | FastAPI ke Node.js          | Hasil prediksi diterima dalam format JSON              |              |        |
|   6 | Node.js ke frontend         | Hasil prediksi berhasil ditampilkan pada halaman       |              |        |

## 6. Kriteria Keberhasilan

Sistem dinyatakan memenuhi pengujian fungsional apabila:

1. halaman pengujian model dapat diakses;
2. sistem menerima citra JPEG, JPG, dan PNG;
3. sistem menolak format berkas yang tidak didukung;
4. sistem menolak citra berukuran lebih dari 5 MB;
5. pratinjau citra dapat ditampilkan;
6. citra dapat dikirim ke backend Node.js;
7. backend dapat meneruskan citra ke layanan FastAPI;
8. model TensorFlow Lite dapat melakukan inferensi;
9. hasil klasifikasi dapat ditampilkan;
10. nilai confidence, probabilitas, dan waktu inferensi dapat ditampilkan;
11. informasi nama dan format model dapat ditampilkan;
12. fungsi reset dapat digunakan;
13. kesalahan layanan dapat ditangani tanpa menyebabkan halaman berhenti bekerja.

## 7. Kesimpulan Pengujian

Berdasarkan pengujian black-box, fungsi pada sistem pengujian model diperiksa menggunakan masukan valid dan tidak valid. Pengujian dilakukan pada proses pemilihan citra, validasi berkas, pratinjau, pengiriman citra, inferensi model, penyajian hasil, fungsi reset, dan penanganan kesalahan.

Hasil pengujian digunakan untuk memastikan bahwa integrasi antara antarmuka web, backend Node.js, layanan FastAPI, dan model MobileNetV2 dalam format TensorFlow Lite Float16 dapat berjalan sesuai dengan kebutuhan sistem.

Hasil klasifikasi yang ditampilkan bersifat indikatif dan digunakan untuk kebutuhan pengujian penelitian, bukan sebagai diagnosis atau dasar pengambilan keputusan resmi.
