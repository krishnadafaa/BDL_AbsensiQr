// =====================================================================
// 03_crud.js — 15 operasi CRUD
// 3 create | 6 read | 4 update | 2 delete
// Bagian awal membersihkan sisa data uji agar skrip aman dijalankan berulang.
// =====================================================================
db = db.getSiblingDB("absensi_qr");

const NIM_BARU = "2608561001";
db.mahasiswa.deleteOne({ _id: NIM_BARU });
db.mata_kuliah.deleteMany({ _id: { $in: ["IF9001", "IF9002", "IF9003"] } });
db.absensi.deleteMany({ "mahasiswa.nim": NIM_BARU });
db.jadwal_kuliah.updateMany({}, { $pull: { mahasiswa_ids: NIM_BARU } });

function tampil(no, judul, hasil) {
  print(`\n--- [${no}] ${judul} ---`);
  printjson(hasil);
}

const sesi1 = db.sesi_absensi.findOne({ _id: "S0001" });
const j1 = db.jadwal_kuliah.findOne({ _id: sesi1.jadwal_id });

// =================== CREATE (3) ===================
tampil("C1", "insertOne: mendaftarkan mahasiswa baru angkatan 2026",
  db.mahasiswa.insertOne({
    _id: NIM_BARU, nama_lengkap: "I Putu Uji Coba", program_studi: "Informatika",
    angkatan: 2026, kelas: "A",
    kontak: { email: NIM_BARU + "@student.unud.ac.id" },
    akun: { username: NIM_BARU, password_hash: "$2y$10$contohHashDummyUntukTugasSaja0000000000000000000", role: "mahasiswa" }
  }));

tampil("C2", "insertMany: menambah 3 mata kuliah pilihan baru",
  db.mata_kuliah.insertMany([
    { _id: "IF9001", nama_mk: "NoSQL Lanjut", sks: 2, semester: 7, kategori: "pilihan", topik: ["dokumen", "graf"] },
    { _id: "IF9002", nama_mk: "Big Data", sks: 3, semester: 7, kategori: "pilihan", topik: ["hadoop", "spark"] },
    { _id: "IF9003", nama_mk: "Blockchain", sks: 2, semester: 7, kategori: "pilihan", topik: ["kriptografi"] }
  ]));

// Daftarkan mahasiswa baru ke jadwal dulu (dipakai C3)
// (operasi array ini dihitung sebagai U3 di bawah)
const u3 = db.jadwal_kuliah.updateOne({ _id: j1._id }, { $addToSet: { mahasiswa_ids: NIM_BARU } });

tampil("C3", "upsert: mahasiswa scan QR di sesi S0001 (dibuat jika belum ada, diperbarui jika sudah)",
  db.absensi.updateOne(
    { sesi_id: "S0001", "mahasiswa.nim": NIM_BARU },
    {
      $set: { status: "hadir", waktu_absen: new Date(sesi1.waktu_mulai.getTime() + 5 * 60000), metode: "qr", "perangkat.os": "iOS" },
      $setOnInsert: { jadwal_id: j1._id, "mahasiswa.nama": "I Putu Uji Coba", "mahasiswa.angkatan": 2026,
                      "mahasiswa.kelas": "A", tanggal_sesi: sesi1.waktu_mulai }
    },
    { upsert: true }));

// =================== READ (6) ===================
tampil("R1", "Perbandingan ($gte): mahasiswa angkatan >= 2024 (3 contoh + jumlah)", {
  jumlah: db.mahasiswa.countDocuments({ angkatan: { $gte: 2024 } }),
  contoh: db.mahasiswa.find({ angkatan: { $gte: 2024 } }, { nama_lengkap: 1, angkatan: 1 }).limit(3).toArray()
});

tampil("R2", "Logika ($or + kondisi lain): absensi alfa ATAU terlambat pada jadwal J001", {
  jumlah: db.absensi.countDocuments({ jadwal_id: "J001", $or: [{ status: "alfa" }, { status: "terlambat" }] })
});

const duaMhs = j1.mahasiswa_ids.slice(0, 2);
tampil("R3", "Array ($all): jadwal yang diikuti BERSAMA oleh dua mahasiswa " + duaMhs.join(" & "),
  db.jadwal_kuliah.find({ mahasiswa_ids: { $all: duaMhs } }, { "mata_kuliah.nama_mk": 1, hari: 1 }).toArray());

tampil("R4", "$regex: mahasiswi (nama diawali 'Ni ') — 5 contoh",
  db.mahasiswa.find({ nama_lengkap: { $regex: "^Ni " } }, { nama_lengkap: 1 }).limit(5).toArray());

tampil("R5", "Notasi titik: mencari sesi dari token QR yang di-scan (qr.token)",
  db.sesi_absensi.findOne({ "qr.token": sesi1.qr.token }, { jadwal_id: 1, pertemuan_ke: 1, "qr.kadaluarsa": 1 }));

tampil("R6", "Proyeksi + sort + limit: 5 jadwal hari Senin paling pagi",
  db.jadwal_kuliah.find({ hari: "Senin" }, { "mata_kuliah.nama_mk": 1, kelas: 1, jam_mulai: 1, ruang: 1 })
    .sort({ jam_mulai: 1, _id: 1 }).limit(5).toArray());

// =================== UPDATE (4) ===================
tampil("U1", "$set: memperbarui nomor HP mahasiswa baru (field bersarang)",
  db.mahasiswa.updateOne({ _id: NIM_BARU }, { $set: { "kontak.hp": "081234567890" } }));

tampil("U2", "$inc: menambah SKS mata kuliah IF9002 sebanyak 1",
  db.mata_kuliah.updateOne({ _id: "IF9002" }, { $inc: { sks: 1 } }));

tampil("U3", "Operator array $addToSet: mendaftarkan mahasiswa baru ke jadwal " + j1._id, u3);

tampil("U4", "updateMany: menandai semua absensi izin/sakit sudah diverifikasi",
  db.absensi.updateMany({ status: { $in: ["izin", "sakit"] } },
    { $set: { verifikasi: { oleh: "sistem", waktu: new Date("2026-10-20T00:00:00Z") } } }));

// =================== DELETE (2) ===================
tampil("D1", "deleteOne: menghapus mata kuliah IF9003 yang batal dibuka",
  db.mata_kuliah.deleteOne({ _id: "IF9003" }));

tampil("D2", "deleteMany: menghapus mata kuliah pilihan semester 7 yang dibuat untuk uji",
  db.mata_kuliah.deleteMany({ _id: { $in: ["IF9001", "IF9002"] }, semester: 7 }));

print("\nSelesai 03_crud.js");
