-- Mengosongkan basis data sebelum skema baru dipasang.
-- Dipakai saat struktur tabel berubah (mis. K-022: tabel rantai dan kolom id_rantai),
-- karena CREATE TABLE IF NOT EXISTS tidak mengubah tabel yang sudah ada.
-- Aman dijalankan: seluruh isi basis data ini adalah data contoh.
-- Urutannya dari tabel anak ke tabel induk supaya foreign key tidak menghalangi.
DROP TABLE IF EXISTS jejak_akses;
DROP TABLE IF EXISTS percobaan_masuk;
DROP TABLE IF EXISTS foto_kunjungan;
DROP TABLE IF EXISTS sesi;
DROP TABLE IF EXISTS riwayat_tahap;
DROP TABLE IF EXISTS kunjungan;
DROP TABLE IF EXISTS rujukan;
DROP TABLE IF EXISTS validasi;
DROP TABLE IF EXISTS transaksi_bulanan;
DROP TABLE IF EXISTS sinyal_risiko;
DROP TABLE IF EXISTS slik_contoh;
DROP TABLE IF EXISTS riwayat_bayar;
DROP TABLE IF EXISTS penilaian;
DROP TABLE IF EXISTS wilayah_kerja;
DROP TABLE IF EXISTS daftar_resmi_principal;
DROP TABLE IF EXISTS indikator_publik;
DROP TABLE IF EXISTS pengguna;
DROP TABLE IF EXISTS unit_bri;
DROP TABLE IF EXISTS pengaturan;
DROP TABLE IF EXISTS pelaku;
DROP TABLE IF EXISTS rantai;
