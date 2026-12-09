// =====================================================================
// 04_aggregation.js — 6 aggregation pipeline (masing-masing >= 3 tahap,
// $match di awal, $lookup dipakai di P2-P5, $unwind di P2-P4)
// =====================================================================
db = db.getSiblingDB("absensi_qr");

const AWAL = new Date("2026-09-01T00:00:00+08:00");
const AKHIR = new Date("2027-02-01T00:00:00+08:00");
const HADIR = ["hadir", "terlambat"];

function jalankan(no, pertanyaan, koleksi, pipeline) {
  print(`\n=== ${no}. ${pertanyaan} ===`);
  printjson(db[koleksi].aggregate(pipeline).toArray());
}

// P1 — Siapa 10 mahasiswa dengan persentase kehadiran tertinggi?
jalankan("P1", "10 mahasiswa dengan persentase kehadiran tertinggi semester ini", "absensi", [
  { $match: { tanggal_sesi: { $gte: AWAL, $lt: AKHIR } } },
  { $group: { _id: "$mahasiswa.nim", nama: { $first: "$mahasiswa.nama" }, total: { $sum: 1 },
              hadir: { $sum: { $cond: [{ $in: ["$status", HADIR] }, 1, 0] } } } },
  { $project: { _id: 0, nim: "$_id", nama: 1, total: 1, hadir: 1,
                persen: { $round: [{ $multiply: [{ $divide: ["$hadir", "$total"] }, 100] }, 1] } } },
  { $sort: { persen: -1, nim: 1 } },
  { $limit: 10 }
]);

// P2 — Mahasiswa mana yang terancam tidak boleh ikut UAS (kehadiran < 75%)?
jalankan("P2", "Mahasiswa terancam tidak boleh UAS (kehadiran < 75%) + email untuk dihubungi", "absensi", [
  { $match: { tanggal_sesi: { $gte: AWAL, $lt: AKHIR } } },
  { $group: { _id: "$mahasiswa.nim", total: { $sum: 1 },
              hadir: { $sum: { $cond: [{ $in: ["$status", HADIR] }, 1, 0] } } } },
  { $project: { persen: { $round: [{ $multiply: [{ $divide: ["$hadir", "$total"] }, 100] }, 1] } } },
  { $match: { persen: { $lt: 75 } } },
  { $lookup: { from: "mahasiswa", localField: "_id", foreignField: "_id", as: "mhs" } },
  { $unwind: "$mhs" },
  { $project: { _id: 0, nim: "$_id", nama: "$mhs.nama_lengkap", email: "$mhs.kontak.email", persen: 1 } },
  { $sort: { persen: 1, nim: 1 } },
  { $limit: 15 }
]);

// P3 — Mata kuliah mana yang tingkat alfanya paling tinggi?
jalankan("P3", "5 mata kuliah dengan tingkat alfa tertinggi", "absensi", [
  { $match: { tanggal_sesi: { $gte: AWAL, $lt: AKHIR } } },
  { $lookup: { from: "jadwal_kuliah", localField: "jadwal_id", foreignField: "_id", as: "jadwal" } },
  { $unwind: "$jadwal" },
  { $group: { _id: "$jadwal.mata_kuliah.nama_mk", total: { $sum: 1 },
              alfa: { $sum: { $cond: [{ $eq: ["$status", "alfa"] }, 1, 0] } } } },
  { $project: { _id: 0, mata_kuliah: "$_id", total: 1, alfa: 1,
                persen_alfa: { $round: [{ $multiply: [{ $divide: ["$alfa", "$total"] }, 100] }, 1] } } },
  { $sort: { persen_alfa: -1, mata_kuliah: 1 } },
  { $limit: 5 }
]);

// P4 — Apakah kehadiran kelas online lebih rendah dari offline?
jalankan("P4", "Perbandingan kehadiran kelas online vs offline", "absensi", [
  { $match: { tanggal_sesi: { $gte: AWAL, $lt: AKHIR } } },
  { $lookup: { from: "sesi_absensi", localField: "sesi_id", foreignField: "_id", as: "sesi" } },
  { $unwind: "$sesi" },
  { $group: { _id: "$sesi.tipe_kelas", total: { $sum: 1 },
              hadir: { $sum: { $cond: [{ $in: ["$status", HADIR] }, 1, 0] } },
              terlambat: { $sum: { $cond: [{ $eq: ["$status", "terlambat"] }, 1, 0] } } } },
  { $project: { _id: 0, tipe_kelas: "$_id", total: 1,
                persen_hadir: { $round: [{ $multiply: [{ $divide: ["$hadir", "$total"] }, 100] }, 1] },
                persen_terlambat: { $round: [{ $multiply: [{ $divide: ["$terlambat", "$total"] }, 100] }, 1] } } },
  { $sort: { tipe_kelas: 1 } }
]);

// P5 — Berapa beban mengajar tiap dosen (mata kuliah, sesi, mahasiswa, SKS)?
jalankan("P5", "Rekap beban mengajar 10 dosen teratas", "jadwal_kuliah", [
  { $match: { semester_akademik: "2026/2027 Ganjil" } },
  { $lookup: { from: "sesi_absensi", localField: "_id", foreignField: "jadwal_id", as: "sesi" } },
  { $project: { dosen: "$dosen.nama_lengkap", sks: "$mata_kuliah.sks",
                jml_sesi: { $size: "$sesi" }, jml_mhs: { $size: "$mahasiswa_ids" } } },
  { $group: { _id: "$dosen", jumlah_kelas: { $sum: 1 }, total_sks: { $sum: "$sks" },
              total_sesi: { $sum: "$jml_sesi" }, total_mahasiswa: { $sum: "$jml_mhs" } } },
  { $sort: { total_sks: -1, _id: 1 } },
  { $limit: 10 }
]);

// P6 — Pada hari apa mahasiswa paling sering terlambat?
jalankan("P6", "Persentase keterlambatan per hari (dari mahasiswa yang scan QR)", "absensi", [
  { $match: { status: { $in: HADIR }, tanggal_sesi: { $gte: AWAL, $lt: AKHIR } } },
  { $group: { _id: { $dayOfWeek: { date: "$tanggal_sesi", timezone: "Asia/Makassar" } },
              total: { $sum: 1 },
              terlambat: { $sum: { $cond: [{ $eq: ["$status", "terlambat"] }, 1, 0] } } } },
  { $project: { _id: 0,
                hari: { $arrayElemAt: [["", "Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"], "$_id"] },
                total: 1, terlambat: 1,
                persen_terlambat: { $round: [{ $multiply: [{ $divide: ["$terlambat", "$total"] }, 100] }, 1] } } },
  { $sort: { persen_terlambat: -1 } }
]);

print("\nSelesai 04_aggregation.js");
