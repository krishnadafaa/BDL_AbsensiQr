#!/bin/bash
# =====================================================================
# jalankan_semua.sh — menjalankan skrip 01 s.d. 06 lalu mongodump
# Cara pakai (dari dalam folder paket):  bash jalankan_semua.sh
# Password TIDAK disimpan di file ini; diminta saat skrip berjalan.
# =====================================================================
set -e
set -o pipefail

CLUSTER="krishnadafa.5x1geli.mongodb.net"   # alamat klaster Atlas
USERNAME="krishnadafa06_db_user"            # database user Atlas
NAMA_DB="absensi_qr"
URI="mongodb+srv://${CLUSTER}/${NAMA_DB}"

read -s -p "Masukkan password database user Atlas: " PW
echo

mkdir -p bukti
for f in skrip/0*.js; do
  nama=$(basename "$f" .js)
  echo ""
  echo ">>> Menjalankan $f"
  mongosh "$URI" --username "$USERNAME" --password "$PW" --quiet --file "$f" | tee "bukti/${nama}_output.txt"
done

echo ""
echo ">>> Membuat dump ke folder dump/"
rm -rf dump
mongodump --uri="$URI" --username="$USERNAME" --password="$PW" --out=dump

echo ""
echo "SELESAI. Output tiap skrip ada di folder bukti/, hasil dump di folder dump/"
