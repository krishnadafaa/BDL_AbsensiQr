// =====================================================================
// 05_indeks_explain.js — 4 indeks + explain SEBELUM dan SESUDAH pada 3 query
// Indeks: (1) majemuk ESR, (2) unik, (3) majemuk riwayat mahasiswa, (4) multikey
// Waktu = nilai tengah (median) dari 3 kali eksekusi.
// =====================================================================
db = db.getSiblingDB("absensi_qr");

const IDX = {
  esr: "idx_esr_jadwal_status_tanggal_angkatan",
  unik: "uniq_sesi_nim",
  riwayat: "idx_nim_tanggal",
  multikey: "idx_multikey_mahasiswa_ids"
};

// Hapus indeks dulu supaya pengukuran "sebelum" benar-benar tanpa indeks
[IDX.esr, IDX.unik, IDX.riwayat].forEach(n => { try { db.absensi.dropIndex(n); } catch (e) {} });
try { db.jadwal_kuliah.dropIndex(IDX.multikey); } catch (e) {}

function daftarTahap(node, out) {
  out = out || [];
  if (!node) return out;
  if (node.queryPlan) daftarTahap(node.queryPlan, out);
  if (node.stage) out.push(node.stage);
  if (node.inputStage) daftarTahap(node.inputStage, out);
  if (node.inputStages) node.inputStages.forEach(n => daftarTahap(n, out));
  return out;
}
function cariNode(node, stage) {
  if (!node) return null;
  if (node.stage === stage) return node;
  return cariNode(node.queryPlan, stage) || cariNode(node.inputStage, stage) ||
         (node.inputStages || []).map(n => cariNode(n, stage)).find(x => x) || null;
}
function ukur(label, buatCursor) {
  const waktu = []; let e;
  for (let i = 0; i < 3; i++) {
    e = buatCursor().explain("executionStats");
    waktu.push(e.executionStats.executionTimeMillis);
  }
  const urut = waktu.slice().sort((a, b) => a - b);
  return {
    query: label,
    tahap: daftarTahap(e.queryPlanner.winningPlan).join(" <- "),
    nReturned: e.executionStats.nReturned,
    totalKeysExamined: e.executionStats.totalKeysExamined,
    totalDocsExamined: e.executionStats.totalDocsExamined,
    waktu_3x_ms: waktu,
    median_ms: urut[1]
  };
}

// Nilai uji diambil dari data (deterministik karena seed berbenih tetap)
const contoh = db.absensi.findOne({ sesi_id: "S0105" });
const NIM = contoh.mahasiswa.nim;

const QUERY = [
  ["Q1 (ESR) jadwal J007, status hadir, angkatan>=2024, urut tanggal terbaru",
    () => db.absensi.find({ jadwal_id: "J007", status: "hadir", "mahasiswa.angkatan": { $gte: 2024 } })
                    .sort({ tanggal_sesi: -1 }).limit(20)],
  ["Q2 (UNIK) cek apakah " + NIM + " sudah absen di sesi S0105 (dipakai saat scan QR)",
    () => db.absensi.find({ sesi_id: "S0105", "mahasiswa.nim": NIM }).limit(1)],
  ["Q3 riwayat kehadiran mahasiswa " + NIM + " urut tanggal terbaru",
    () => db.absensi.find({ "mahasiswa.nim": NIM }).sort({ tanggal_sesi: -1 })]
];

print("Jumlah dokumen absensi: " + db.absensi.countDocuments());
print("\n================ SEBELUM INDEKS ================");
const sebelum = QUERY.map(([l, f]) => ukur(l, f));
printjson(sebelum);

print("\n================ MEMBUAT 4 INDEKS ================");
// (1) Majemuk ESR: Equality (jadwal_id, status) -> Sort (tanggal_sesi) -> Range (mahasiswa.angkatan)
print(db.absensi.createIndex({ jadwal_id: 1, status: 1, tanggal_sesi: -1, "mahasiswa.angkatan": 1 }, { name: IDX.esr }));
// (2) Unik: satu mahasiswa hanya boleh absen sekali per sesi (mencegah scan QR ganda)
print(db.absensi.createIndex({ sesi_id: 1, "mahasiswa.nim": 1 }, { name: IDX.unik, unique: true }));
// (3) Majemuk untuk riwayat kehadiran per mahasiswa
print(db.absensi.createIndex({ "mahasiswa.nim": 1, tanggal_sesi: -1 }, { name: IDX.riwayat }));
// (4) Multikey pada array mahasiswa_ids (mencari jadwal milik seorang mahasiswa)
print(db.jadwal_kuliah.createIndex({ mahasiswa_ids: 1 }, { name: IDX.multikey }));

print("\n================ SESUDAH INDEKS ================");
const sesudah = QUERY.map(([l, f]) => ukur(l, f));
printjson(sesudah);

print("\n================ RINGKASAN PERBANDINGAN ================");
sebelum.forEach((s, i) => {
  const t = sesudah[i];
  print(`${s.query}`);
  print(`   Sebelum: ${s.tahap} | docsExamined=${s.totalDocsExamined} | nReturned=${s.nReturned} | median=${s.median_ms} ms`);
  print(`   Sesudah: ${t.tahap} | docsExamined=${t.totalDocsExamined} | nReturned=${t.nReturned} | median=${t.median_ms} ms`);
});

print("\n================ BUKTI INDEKS MULTIKEY ================");
const em = db.jadwal_kuliah.find({ mahasiswa_ids: NIM }).explain("executionStats");
const ix = cariNode(em.queryPlanner.winningPlan, "IXSCAN");
printjson({ query: "jadwal yang diikuti " + NIM, tahap: daftarTahap(em.queryPlanner.winningPlan).join(" <- "),
            indeks: ix && ix.indexName, isMultiKey: ix && ix.isMultiKey, nReturned: em.executionStats.nReturned });

print("\nSelesai 05_indeks_explain.js");
