// =====================================================================
// 02_seed.js — Data sintetis berbenih tetap (hasil selalu sama tiap dijalankan)
// Jumlah: mata_kuliah 30, dosen 30, mahasiswa 300, jadwal_kuliah 40,
//         sesi_absensi 240, absensi ±6.000
// Koleksi dikosongkan dengan deleteMany({}) (BUKAN drop) agar validator tetap ada.
// =====================================================================
db = db.getSiblingDB("absensi_qr");

// ---------- Pembangkit acak berbenih (mulberry32) ----------
const BENIH = 20261208;
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(BENIH);
const acak = (min, max) => Math.floor(rnd() * (max - min + 1)) + min;
const pilih = arr => arr[Math.floor(rnd() * arr.length)];
function sampel(arr, n) {
  const c = arr.slice();
  for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
  return c.slice(0, n);
}
const pad = (n, w) => String(n).padStart(w, "0");
const hex = n => { let s = ""; for (let i = 0; i < n; i++) s += "0123456789ABCDEF"[Math.floor(rnd() * 16)]; return s; };
const teksAcak = (n, chars) => { let s = ""; for (let i = 0; i < n; i++) s += chars[Math.floor(rnd() * chars.length)]; return s; };
// Waktu WITA (UTC+8) -> Date UTC
const waktuWITA = (y, m, d, h, mi) => new Date(Date.UTC(y, m - 1, d, h - 8, mi));
const tambahMenit = (date, menit) => new Date(date.getTime() + menit * 60000);
function jamPlus(jam, menit) {
  const [h, m] = jam.split(":").map(Number); const t = h * 60 + m + menit;
  return pad(Math.floor(t / 60), 2) + ":" + pad(t % 60, 2);
}

// ---------- Kosongkan koleksi ----------
["absensi", "sesi_absensi", "jadwal_kuliah", "mahasiswa", "dosen", "mata_kuliah"]
  .forEach(c => db[c].deleteMany({}));

// ---------- Data referensi ----------
const NAMA_MK = ["Algoritma dan Pemrograman", "Struktur Data", "Basis Data", "Basis Data Lanjut",
  "Pemrograman Web", "Pemrograman Berorientasi Objek", "Sistem Operasi", "Jaringan Komputer",
  "Keamanan Jaringan", "Rekayasa Perangkat Lunak", "Interaksi Manusia dan Komputer", "Kecerdasan Buatan",
  "Pembelajaran Mesin", "Data Mining", "Grafika Komputer", "Matematika Diskrit", "Aljabar Linear",
  "Statistika dan Probabilitas", "Teori Bahasa dan Otomata", "Arsitektur Komputer", "Komputasi Awan",
  "Pemrograman Mobile", "Sistem Terdistribusi", "Pengolahan Citra Digital", "Visi Komputer",
  "Pemrosesan Bahasa Alami", "Internet of Things", "Manajemen Proyek TI", "Etika Profesi",
  "Metodologi Penelitian"];
const TOPIK = ["konsep dasar", "studi kasus", "praktikum", "kuis", "proyek", "diskusi", "presentasi", "review materi"];
const KEAHLIAN = ["Basis Data", "Jaringan", "Kecerdasan Buatan", "Rekayasa Perangkat Lunak", "Keamanan Siber",
  "Sistem Cerdas", "Data Science", "Komputasi Awan", "Multimedia", "IoT"];
const NAMA = ["Agung", "Arya", "Bagus", "Dewi", "Sari", "Krisna", "Dharma", "Wira", "Yoga", "Adi", "Putra",
  "Putri", "Indra", "Ayu", "Gita", "Surya", "Pradnyana", "Mahendra", "Pratama", "Wulandari", "Kusuma",
  "Saraswati", "Artha", "Budi", "Candra", "Dafa", "Eka", "Fajar", "Laksmi", "Rasya"];
const DEPAN_MHS = ["I Made", "I Wayan", "I Nyoman", "I Ketut", "I Putu", "I Gede", "I Komang",
  "Ni Made", "Ni Luh", "Ni Putu", "Ni Kadek", "Ni Komang", "Ni Wayan"];
const DEPAN_DSN = ["I Gusti Ngurah", "I Gusti Agung", "Anak Agung", "Ida Bagus", "Ni Luh", "I Made", "I Wayan", "Ni Made", "I Ketut"];
const GELAR = ["S.Kom., M.Kom.", "S.T., M.T.", "S.Kom., M.Cs.", "S.Si., M.Kom."];
const KELAS = ["A", "B", "C", "D", "E", "F"];
const HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"];
const SLOT = ["07:30", "10:00", "13:00", "15:30"];
const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789./";

// ---------- 1. mata_kuliah (30) ----------
const mataKuliah = NAMA_MK.map((nama, i) => ({
  _id: "IF" + pad(2101 + i, 4),
  nama_mk: nama,
  sks: pilih([2, 3, 3, 4]),
  semester: acak(1, 8),
  kategori: i < 22 ? "wajib" : "pilihan",
  topik: sampel(TOPIK, acak(2, 4))
}));
db.mata_kuliah.insertMany(mataKuliah);

// ---------- 2. dosen (30) ----------
const dosen = [];
for (let i = 0; i < 30; i++) {
  const nama = `${pilih(DEPAN_DSN)} ${pilih(NAMA)} ${pilih(NAMA)}, ${pilih(GELAR)}`;
  dosen.push({
    _id: "D" + pad(i + 1, 3),
    nidn: "00" + pad(acak(10000000, 99999999), 8),
    nama_lengkap: nama,
    email: `dosen${pad(i + 1, 3)}@unud.ac.id`,
    keahlian: sampel(KEAHLIAN, acak(1, 3))
  });
}
db.dosen.insertMany(dosen);

// ---------- 3. mahasiswa (300) ----------
const mahasiswa = [];
const urut = { 2022: 0, 2023: 0, 2024: 0, 2025: 0 };
for (let i = 0; i < 300; i++) {
  const angkatan = 2022 + (i % 4);
  urut[angkatan]++;
  const nim = String(angkatan).slice(2) + "08561" + pad(urut[angkatan], 3);
  const dok = {
    _id: nim,
    nama_lengkap: `${pilih(DEPAN_MHS)} ${pilih(NAMA)} ${pilih(NAMA)}`,
    program_studi: "Informatika",
    angkatan: angkatan,
    kelas: pilih(KELAS),
    kontak: { email: `${nim}@student.unud.ac.id` },
    akun: { username: nim, password_hash: "$2y$10$" + teksAcak(53, BASE64), role: "mahasiswa" } // hash dummy
  };
  if (rnd() < 0.8) dok.kontak.hp = "08" + pad(acak(100000000, 999999999), 10); // atribut bervariasi
  mahasiswa.push(dok);
}
db.mahasiswa.insertMany(mahasiswa);
const mhsById = {}; mahasiswa.forEach(m => mhsById[m._id] = m);
const semuaNim = mahasiswa.map(m => m._id);

// ---------- 4. jadwal_kuliah (40) ----------
const jadwal = [];
for (let i = 0; i < 40; i++) {
  const mk = mataKuliah[i % mataKuliah.length];
  const dsn = pilih(dosen);
  const mulai = pilih(SLOT);
  jadwal.push({
    _id: "J" + pad(i + 1, 3),
    mata_kuliah: { kode_mk: mk._id, nama_mk: mk.nama_mk, sks: mk.sks },
    dosen: { _id: dsn._id, nama_lengkap: dsn.nama_lengkap },
    kelas: KELAS[i % KELAS.length],
    semester_akademik: "2026/2027 Ganjil",
    hari: pilih(HARI),
    jam_mulai: mulai,
    jam_selesai: jamPlus(mulai, mk.sks * 50),
    ruang: "R" + acak(1, 4) + pad(acak(1, 12), 2),
    mahasiswa_ids: sampel(semuaNim, 25)
  });
}
db.jadwal_kuliah.insertMany(jadwal);

// ---------- 5. sesi_absensi (40 x 6 pertemuan = 240) ----------
const sesi = [];
let noSesi = 0;
jadwal.forEach(j => {
  const mk = mataKuliah.find(m => m._id === j.mata_kuliah.kode_mk);
  const [hh, mm] = j.jam_mulai.split(":").map(Number);
  for (let p = 1; p <= 6; p++) {
    noSesi++;
    // Senin, 7 September 2026 adalah awal semester
    const mulai = waktuWITA(2026, 9, 7 + HARI.indexOf(j.hari) + 7 * (p - 1), hh, mm);
    const dok = {
      _id: "S" + pad(noSesi, 4),
      jadwal_id: j._id,
      pertemuan_ke: p,
      topik: `Pertemuan ${p}: ${pilih(mk.topik)}`,
      tipe_kelas: rnd() < 0.75 ? "offline" : "online",
      qr: { token: "SESI-" + hex(8), dibuat: mulai, kadaluarsa: tambahMenit(mulai, 15) },
      waktu_mulai: mulai,
      waktu_berakhir: tambahMenit(mulai, j.mata_kuliah.sks * 50),
      is_active: false
    };
    if (dok.tipe_kelas === "offline") {
      // sekitar Kampus Udayana Bukit Jimbaran (GeoJSON: [longitude, latitude])
      dok.lokasi = { type: "Point", coordinates: [
        Math.round((115.1667 + (rnd() - 0.5) * 0.004) * 1e6) / 1e6,
        Math.round((-8.7987 + (rnd() - 0.5) * 0.004) * 1e6) / 1e6] };
    } else {
      dok.link_daring = "https://meet.google.com/" + teksAcak(10, "abcdefghijklmnopqrstuvwxyz");
    }
    sesi.push(dok);
  }
});
db.sesi_absensi.insertMany(sesi);

// ---------- 6. absensi (240 sesi x 25 mahasiswa = 6.000) ----------
const kerajinan = {}; semuaNim.forEach(n => kerajinan[n] = 0.55 + rnd() * 0.43);
const jadwalById = {}; jadwal.forEach(j => jadwalById[j._id] = j);
const KET = { izin: ["Acara keluarga", "Upacara adat", "Lomba mewakili kampus"], sakit: ["Demam", "Sakit perut", "Rawat jalan"] };
let batch = [], total = 0;
sesi.forEach(s => {
  jadwalById[s.jadwal_id].mahasiswa_ids.forEach(nim => {
    const m = mhsById[nim];
    let status;
    if (rnd() < kerajinan[nim]) status = rnd() < 0.15 ? "terlambat" : "hadir";
    else { const r = rnd(); status = r < 0.3 ? "izin" : (r < 0.5 ? "sakit" : "alfa"); }
    const dok = {
      sesi_id: s._id,
      jadwal_id: s.jadwal_id,
      mahasiswa: { nim: m._id, nama: m.nama_lengkap, angkatan: m.angkatan, kelas: m.kelas },
      status: status,
      tanggal_sesi: s.waktu_mulai,
      waktu_absen: null,
      metode: "manual"
    };
    if (status === "hadir" || status === "terlambat") {
      dok.waktu_absen = tambahMenit(s.waktu_mulai, status === "hadir" ? acak(0, 14) : acak(16, 45));
      dok.metode = "qr";
      dok.perangkat = { os: pilih(["Android", "iOS"]) };
      if (s.tipe_kelas === "offline") dok.perangkat.jarak_meter = acak(3, 80);
    } else if (status !== "alfa") {
      dok.keterangan = pilih(KET[status]);
    }
    batch.push(dok);
    if (batch.length === 1000) { db.absensi.insertMany(batch); total += batch.length; batch = []; }
  });
});
if (batch.length) { db.absensi.insertMany(batch); total += batch.length; }

// ---------- Ringkasan ----------
print("=== HASIL countDocuments ===");
["mata_kuliah", "dosen", "mahasiswa", "jadwal_kuliah", "sesi_absensi", "absensi"]
  .forEach(c => print(`${c.padEnd(15)} : ${db[c].countDocuments()}`));
print("Selesai 02_seed.js (benih = " + BENIH + ")");
