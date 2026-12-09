// =====================================================================
// 06_pengujian.js — 15 kasus uji (11 positif, 4 negatif)
// Jalankan SETELAH 01 s.d. 05.
// =====================================================================
db = db.getSiblingDB("absensi_qr");

let lulus = 0, gagal = 0;
function uji(id, jenis, deskripsi, fn) {
  let hasil;
  try { hasil = fn(); } catch (e) { hasil = "error: " + e.message; }
  if (hasil === true) { lulus++; print(`✅ ${id} [${jenis}] ${deskripsi}`); }
  else { gagal++; print(`❌ ${id} [${jenis}] ${deskripsi} -> ${JSON.stringify(hasil)}`); }
}
function harusDitolak(koleksi, dok, kodeDiharapkan) {
  try {
    const r = db[koleksi].insertOne(dok);
    db[koleksi].deleteOne({ _id: r.insertedId });
    return "dokumen tidak ditolak";
  } catch (e) {
    return e.code === kodeDiharapkan ? true : `kode ${e.code}, diharapkan ${kodeDiharapkan}`;
  }
}
const contohAbsen = () => ({
  sesi_id: "S0002", jadwal_id: "J001",
  mahasiswa: { nim: "2608561001", nama: "I Putu Uji Coba", angkatan: 2026, kelas: "A" },
  status: "hadir", tanggal_sesi: new Date("2026-09-18T02:00:00Z"),
  waktu_absen: new Date("2026-09-18T02:05:00Z"), metode: "qr"
});
const HADIR = ["hadir", "terlambat"];

print("================ KASUS UJI POSITIF ================");

uji("P01", "positif", "Jumlah data: absensi >= 1.000 dan koleksi lain >= 30", () => {
  const n = {}; ["mata_kuliah", "dosen", "mahasiswa", "jadwal_kuliah", "sesi_absensi", "absensi"]
    .forEach(c => n[c] = db[c].countDocuments());
  return (n.absensi >= 1000 && Object.values(n).every(x => x >= 30)) || n;
});

uji("P02", "positif", "Validator $jsonSchema aktif (strict, error) pada 4 koleksi", () => {
  // Atlas M0 tidak mendukung filter $in pada listCollections, jadi disaring di JavaScript
  const target = ["mahasiswa", "jadwal_kuliah", "sesi_absensi", "absensi"];
  const info = db.getCollectionInfos().filter(i => target.includes(i.name));
  return (info.length === 4 && info.every(i => i.options.validator && i.options.validator.$jsonSchema &&
    i.options.validationLevel === "strict" && i.options.validationAction === "error")) || info.map(i => i.name);
});

uji("P03", "positif", "Dokumen absensi yang valid diterima validator", () => {
  const d = contohAbsen(); d._id = "UJI-P03"; d.sesi_id = "S0003";
  const r = db.absensi.insertOne(d);
  db.absensi.deleteOne({ _id: "UJI-P03" });
  return r.acknowledged === true;
});

uji("P04", "positif", "Keempat indeks wajib tersedia", () => {
  const a = db.absensi.getIndexes().map(i => i.name);
  const j = db.jadwal_kuliah.getIndexes().map(i => i.name);
  return (["idx_esr_jadwal_status_tanggal_angkatan", "uniq_sesi_nim", "idx_nim_tanggal"].every(n => a.includes(n))
    && j.includes("idx_multikey_mahasiswa_ids")) || { absensi: a, jadwal: j };
});

uji("P05", "positif", "Integritas referensial: tidak ada absensi dengan sesi_id yatim", () => {
  const r = db.absensi.aggregate([
    { $match: {} },
    { $lookup: { from: "sesi_absensi", localField: "sesi_id", foreignField: "_id", as: "s" } },
    { $match: { s: { $size: 0 } } }, { $count: "yatim" }]).toArray();
  return r.length === 0 || r[0];
});

uji("P06", "positif", "Konsistensi N:M: setiap mahasiswa yang absen terdaftar di mahasiswa_ids jadwalnya", () => {
  const r = db.absensi.aggregate([
    { $match: {} },
    { $lookup: { from: "jadwal_kuliah", localField: "jadwal_id", foreignField: "_id", as: "j" } },
    { $unwind: "$j" },
    { $match: { $expr: { $not: { $in: ["$mahasiswa.nim", "$j.mahasiswa_ids"] } } } },
    { $count: "tidak_konsisten" }]).toArray();
  return r.length === 0 || r[0];
});

uji("P07", "positif", "Upsert scan QR bersifat idempoten (dijalankan 2x tetap 1 dokumen)", () => {
  const f = { sesi_id: "S0002", "mahasiswa.nim": "2608561001" };
  const u = { $set: { status: "hadir", metode: "qr", waktu_absen: new Date("2026-09-18T02:05:00Z") },
              $setOnInsert: { jadwal_id: "J001", "mahasiswa.nama": "I Putu Uji Coba", "mahasiswa.angkatan": 2026,
                              tanggal_sesi: new Date("2026-09-18T02:00:00Z") } };
  db.absensi.updateOne(f, u, { upsert: true });
  db.absensi.updateOne(f, u, { upsert: true });
  const n = db.absensi.countDocuments(f);
  db.absensi.deleteMany(f);
  return n === 1 || n;
});

uji("P08", "positif", "Query cek absen ganda memakai IXSCAN dan hanya memeriksa <= 1 dokumen", () => {
  const c = db.absensi.findOne({ sesi_id: "S0105" });
  const e = db.absensi.find({ sesi_id: "S0105", "mahasiswa.nim": c.mahasiswa.nim }).explain("executionStats");
  return (JSON.stringify(e.queryPlanner.winningPlan).includes("IXSCAN") && e.executionStats.totalDocsExamined <= 1)
    || e.executionStats.totalDocsExamined;
});

uji("P09", "positif", "Aggregation persentase kehadiran menghasilkan nilai 0-100", () => {
  const r = db.absensi.aggregate([
    { $match: { status: { $exists: true } } },
    { $group: { _id: "$mahasiswa.nim", t: { $sum: 1 }, h: { $sum: { $cond: [{ $in: ["$status", HADIR] }, 1, 0] } } } },
    { $project: { p: { $multiply: [{ $divide: ["$h", "$t"] }, 100] } } }]).toArray();
  return (r.length > 0 && r.every(x => x.p >= 0 && x.p <= 100)) || r.length;
});

uji("P10", "positif", "$lookup jadwal mengembalikan nama mata kuliah untuk setiap absensi", () => {
  const r = db.absensi.aggregate([
    { $match: { jadwal_id: "J001" } },
    { $lookup: { from: "jadwal_kuliah", localField: "jadwal_id", foreignField: "_id", as: "j" } },
    { $unwind: "$j" },
    { $match: { "j.mata_kuliah.nama_mk": { $in: [null, ""] } } }, { $count: "kosong" }]).toArray();
  return r.length === 0 || r[0];
});

uji("P11", "positif", "Konsistensi waktu: waktu_absen terisi hanya untuk hadir/terlambat", () => {
  const n = db.absensi.countDocuments({ $or: [
    { status: { $in: HADIR }, waktu_absen: null },
    { status: { $in: ["izin", "sakit", "alfa"] }, waktu_absen: { $ne: null } }] });
  return n === 0 || n;
});

print("\n================ KASUS UJI NEGATIF ================");

uji("N01", "negatif", "Status di luar enum ('bolos') ditolak validator (kode 121)", () => {
  const d = contohAbsen(); d.status = "bolos"; return harusDitolak("absensi", d, 121);
});

uji("N02", "negatif", "Absensi tanpa field wajib 'mahasiswa' ditolak validator (kode 121)", () => {
  const d = contohAbsen(); delete d.mahasiswa; return harusDitolak("absensi", d, 121);
});

uji("N03", "negatif", "Sesi dengan pertemuan_ke bertipe string ditolak validator (kode 121)", () => {
  const s = db.sesi_absensi.findOne({ _id: "S0001" });
  s._id = "UJI-N03"; s.pertemuan_ke = "satu";
  return harusDitolak("sesi_absensi", s, 121);
});

uji("N04", "negatif", "Absen ganda (sesi + NIM sama) ditolak indeks unik (kode 11000)", () => {
  const ada = db.absensi.findOne({ sesi_id: "S0010" }, { _id: 0 });
  return harusDitolak("absensi", ada, 11000);
});

print(`\n================ HASIL: ${lulus + gagal} kasus | ${lulus} lulus | ${gagal} gagal ================`);
