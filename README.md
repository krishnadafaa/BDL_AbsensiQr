# Projek NoSQL — Sistem Absensi Kuliah dengan QR Code (MongoDB Atlas)

Basis Data Lanjut · Program Studi Informatika FMIPA Universitas Udayana
Jalur 1: melanjutkan studi kasus Projek Awal (MySQL) ke basis data dokumen MongoDB.

## Isi paket

```
README.md
jalankan_semua.sh        menjalankan 01–06 + mongodump sekaligus
skrip/
  01_schema.js           koleksi + validator $jsonSchema (4 koleksi) + 4 uji penolakan
  02_seed.js             data sintetis berbenih tetap (benih 20261208)
  03_crud.js             15 operasi CRUD
  04_aggregation.js      6 aggregation pipeline
  05_indeks_explain.js   4 indeks + explain sebelum/sesudah pada 3 query
  06_pengujian.js        15 kasus uji (4 negatif)
dump/absensi_qr/         hasil mongodump
bukti/                   output tiap skrip dan screenshot
```

## Kebutuhan

- MongoDB Atlas (klaster M0), database user, dan IP saat ini terdaftar di Network Access
- mongosh 2.x dan MongoDB Database Tools (mongodump/mongorestore)
- Nama database: `absensi_qr` (skrip memakai `db.getSiblingDB("absensi_qr")`)

## Cara menjalankan

Cara cepat (macOS/Linux), dari folder paket:

```bash
bash jalankan_semua.sh
```

Cara manual, satu per satu (password akan diminta, tidak ditulis di perintah):

```bash
URI="mongodb+srv://<alamat-klaster>/absensi_qr"
mongosh "$URI" --username <nama_user> --file skrip/01_schema.js
mongosh "$URI" --username <nama_user> --file skrip/02_seed.js
mongosh "$URI" --username <nama_user> --file skrip/03_crud.js
mongosh "$URI" --username <nama_user> --file skrip/04_aggregation.js
mongosh "$URI" --username <nama_user> --file skrip/05_indeks_explain.js
mongosh "$URI" --username <nama_user> --file skrip/06_pengujian.js
mongodump --uri="$URI" --username=<nama_user> --out=dump
```

Seluruh skrip dapat dijalankan berulang dari nol. Urutannya harus 01 → 06.
Memulihkan dari dump: `mongorestore --uri="$URI" --username=<nama_user> --drop dump/`

## Model data (6 koleksi)

| Koleksi | Jumlah | Isi penting |
|---|---|---|
| mata_kuliah | 30 | `_id` = kode MK, `topik` (array) |
| dosen | 30 | `keahlian` (array) |
| mahasiswa | 300 | `_id` = NIM, `kontak` dan `akun` (bersarang) |
| jadwal_kuliah | 40 | `mata_kuliah`, `dosen` (embedded), `mahasiswa_ids` (array, relasi N:M) |
| sesi_absensi | 240 | `jadwal_id` (reference), `qr` dan `lokasi` GeoJSON (bersarang) |
| absensi | ±6.000 | `sesi_id`, `jadwal_id` (reference), `mahasiswa` (snapshot embedded) |

Relasi 1:N: jadwal → sesi → absensi. Relasi N:M: mahasiswa ↔ jadwal (array `mahasiswa_ids`).

### Keputusan embedding dan referencing

- **Embed akun ke mahasiswa** (1:1): akun selalu dibaca bersama profil saat login.
- **Embed ringkasan mata kuliah dan dosen ke jadwal**: jadwal hampir selalu ditampilkan bersama nama MK, SKS, dan nama dosen. Data ini jarang berubah, jadi duplikasinya kecil risikonya.
- **Array `mahasiswa_ids` di jadwal** (pengganti tabel `mahasiswa_jadwal`): jumlah peserta per kelas terbatas, dibatasi validator maksimal 60, sehingga tidak tumbuh tanpa batas.
- **Snapshot mahasiswa (nim, nama, angkatan, kelas) di absensi**: rekap kehadiran tidak perlu `$lookup` ke mahasiswa.
- **Reference sesi → jadwal dan absensi → sesi**: absensi bertambah terus tiap pertemuan, sehingga jika di-embed ke sesi atau jadwal, dokumen akan membengkak. Analitik juga lebih sering per mahasiswa lintas sesi daripada per sesi.

### Peta migrasi MySQL → MongoDB

| Tabel MySQL | Koleksi MongoDB | Perlakuan |
|---|---|---|
| users | mahasiswa.akun | di-embed (1:1) |
| mahasiswa | mahasiswa | `_id` memakai NIM |
| dosen | dosen + jadwal_kuliah.dosen | koleksi referensi + snapshot embedded |
| mata_kuliah | mata_kuliah + jadwal_kuliah.mata_kuliah | koleksi referensi + snapshot embedded |
| kelas | field `kelas` (enum A–F) | tabel kecil dilebur menjadi atribut |
| jadwal_kuliah | jadwal_kuliah | jam TIME → string "HH:MM" |
| mahasiswa_jadwal | jadwal_kuliah.mahasiswa_ids | tabel penghubung → array |
| sesi_absensi | sesi_absensi | lat/long → GeoJSON `lokasi`, token → `qr.token` |
| absensi | absensi | ditambah snapshot mahasiswa dan `jadwal_id` |

## Pertanyaan analitik (04_aggregation.js)

1. Siapa 10 mahasiswa dengan persentase kehadiran tertinggi?
2. Mahasiswa mana yang kehadirannya di bawah 75% (terancam tidak boleh UAS)?
3. Mata kuliah mana yang tingkat alfanya paling tinggi?
4. Apakah kehadiran kelas online berbeda dengan offline?
5. Berapa beban mengajar tiap dosen (kelas, SKS, sesi, mahasiswa)?
6. Pada hari apa mahasiswa paling sering terlambat?

## Indeks (05_indeks_explain.js)

| Nama | Koleksi | Kunci | Jenis |
|---|---|---|---|
| idx_esr_jadwal_status_tanggal_angkatan | absensi | jadwal_id, status, tanggal_sesi(-1), mahasiswa.angkatan | majemuk ESR |
| uniq_sesi_nim | absensi | sesi_id, mahasiswa.nim | unik (mencegah scan QR ganda) |
| idx_nim_tanggal | absensi | mahasiswa.nim, tanggal_sesi(-1) | majemuk |
| idx_multikey_mahasiswa_ids | jadwal_kuliah | mahasiswa_ids | multikey |

## Keamanan

Tidak ada password atau connection string berpassword di skrip maupun README.
Nilai `password_hash` di data seed adalah hash dummy.
