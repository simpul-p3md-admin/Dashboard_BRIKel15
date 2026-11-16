# Sumber batas wilayah

Berkas di folder ini dipakai peta di halaman direksi dan Peta Ekosistem. Seluruhnya **batas yang
disederhanakan, bukan batas resmi**. Dibuat ulang dengan `node tools/siapkan-peta.mjs <folder-unduhan>`,
lalu `node tools/pecah-peta.mjs` untuk memecah kecamatan per provinsi dan desa per kabupaten.

| Berkas | Isi | Sumber | Lisensi |
|---|---|---|---|
| `prov.json` | 34 provinsi, seluruh Indonesia | geoBoundaries IDN ADM1 (OpenStreetMap, Wambacher), diunduh 16 Nov 2026 | Open Database License (ODbL) 1.0 |
| `kab.json` | 519 kabupaten/kota, seluruh Indonesia | geoBoundaries IDN ADM2 (BPS, WFP, OCHA ROAP), diunduh 16 Nov 2026 | CC BY 3.0 IGO |
| `kec/31.json` … `kec/36.json` | 2.142 kecamatan, Pulau Jawa, satu berkas per provinsi | Kemendagri dan BIG 2019–2020, disederhanakan; diolah dari repositori `depfr/WEBGISATGAS` | tidak dinyatakan di repositori asal |
| `desa/KKKK.json` (119 berkas) | 25.259 desa/kelurahan, Pulau Jawa (DKI, Jabar, Jateng, DIY, Jatim, Banten), satu berkas per kabupaten/kota | sama dengan kecamatan | tidak dinyatakan di repositori asal |
| `indeks-jawa.json` | kotak batas tiap provinsi dan kabupaten di Jawa, untuk memilih berkas yang diunduh | dihitung dari dua baris di atas | — |

geoBoundaries: Runfola, D. et al. (2020) *geoBoundaries: A global database of political administrative
boundaries.* PLoS ONE 15(4): e0231866. https://www.geoboundaries.org

Pengolahan untuk `prov.json` dan `kab.json`: penyederhanaan Douglas–Peucker, nama provinsi
diterjemahkan ke bahasa Indonesia, dan tiap kabupaten diberi nama provinsinya. Format koordinat:
selisih berurutan ×10⁻⁴ yang dijumlahkan dari nol.

Batas kecamatan dan desa di luar Pulau Jawa belum ada dalam bentuk terbuka yang siap pakai, sehingga
peta di luar Jawa berhenti di tingkat kabupaten. Bila purwarupa ini diadopsi, batas resmi sebaiknya
diminta langsung ke Badan Informasi Geospasial.
