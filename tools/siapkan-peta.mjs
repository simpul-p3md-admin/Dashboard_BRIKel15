/* Menyiapkan berkas batas wilayah untuk peta di web/peta/.
     node tools/siapkan-peta.mjs <folder-sumber>
     node tools/pecah-peta.mjs          (wajib sesudahnya: memecah kecamatan dan desa)

   Folder sumber berisi berkas mentah yang sudah diunduh:
     gb-adm1.geojson   geoBoundaries IDN ADM1 (provinsi)  · OpenStreetMap, ODbL 1.0
     gb-adm2.geojson   geoBoundaries IDN ADM2 (kab/kota)  · BPS, WFP, OCHA ROAP, CC BY 3.0 IGO
     kec.json, desa-31.json … desa-36.json
                       batas kecamatan dan desa Pulau Jawa dari repositori depfr/WEBGISATGAS,
                       diolah dari data Kemendagri dan BIG 2019–2020 yang disederhanakan

   Tiga tingkat, tiga cakupan: provinsi dan kabupaten untuk seluruh Indonesia, kecamatan dan
   desa hanya Pulau Jawa. Data terbuka untuk kecamatan dan desa di luar Jawa belum ada yang
   siap pakai, jadi peta di luar Jawa berhenti di kabupaten.

   Format keluaran sama dengan referensi: tiap cincin poligon disimpan sebagai deret bilangan
   bulat [dx,dy,dx,dy,...] berisi selisih koordinat ×10⁻⁴ yang dijumlahkan dari nol. */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SUMBER = resolve(process.argv[2] || '.');
const AKAR = fileURLToPath(new URL('..', import.meta.url));
const KELUAR = join(AKAR, 'web', 'peta');
mkdirSync(KELUAR, { recursive: true });

/* Douglas–Peucker untuk menyederhanakan garis batas. */
function sederhanakan(titik, tol) {
  if (titik.length < 5) return titik;
  const tol2 = tol * tol;
  const simpan = new Uint8Array(titik.length);
  simpan[0] = simpan[titik.length - 1] = 1;
  const tumpuk = [[0, titik.length - 1]];
  while (tumpuk.length) {
    const [a, b] = tumpuk.pop();
    const [ax, ay] = titik[a], [bx, by] = titik[b];
    const dx = bx - ax, dy = by - ay, pj = dx * dx + dy * dy || 1e-12;
    let maks = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = titik[i];
      let t = ((px - ax) * dx + (py - ay) * dy) / pj;
      t = Math.max(0, Math.min(1, t));
      const ex = ax + t * dx - px, ey = ay + t * dy - py, d = ex * ex + ey * ey;
      if (d > maks) { maks = d; idx = i; }
    }
    if (maks > tol2) { simpan[idx] = 1; tumpuk.push([a, idx], [idx, b]); }
  }
  return titik.filter((_, i) => simpan[i]);
}

const luas = (c) => { let s = 0; for (let i = 0; i < c.length - 1; i++) s += c[i][0] * c[i + 1][1] - c[i + 1][0] * c[i][1]; return Math.abs(s) / 2; };

function sandikan(cincin) {
  const hasil = []; let x = 0, y = 0;
  for (const [lng, lat] of cincin) {
    const X = Math.round(lng * 1e4), Y = Math.round(lat * 1e4);
    if (hasil.length && X === x && Y === y) continue;
    hasil.push(X - x, Y - y); x = X; y = Y;
  }
  return hasil;
}

function cincinDari(geom) {
  const poli = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  return poli.map(p => p[0]);   // hanya batas luar; lubang tidak dipakai di peta ini
}

function ubah(fitur, tol, luasMin) {
  return cincinDari(fitur.geometry)
    .map(c => sederhanakan(c, tol))
    .filter(c => c.length >= 4 && luas(c) >= luasMin)
    .map(sandikan);
}

function dalamCincin(lng, lat, c) {
  let ada = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [xi, yi] = c[i], [xj, yj] = c[j];
    if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) ada = !ada;
  }
  return ada;
}

/* Nama provinsi di geoBoundaries ikut OpenStreetMap (bahasa Inggris). Disamakan dengan nama
   yang dipakai di basis data supaya peta dan tabel menyebut wilayah yang sama. */
const NAMA_PROVINSI = {
  'West Nusa Tenggara': 'Nusa Tenggara Barat', 'East Nusa Tenggara': 'Nusa Tenggara Timur',
  'West Java': 'Jawa Barat', 'Central Java': 'Jawa Tengah', 'East Java': 'Jawa Timur',
  'Special Region of Yogyakarta': 'DI Yogyakarta', 'Jakarta Special Capital Region': 'DKI Jakarta',
  'West Kalimantan': 'Kalimantan Barat', 'Central Kalimantan': 'Kalimantan Tengah',
  'South Kalimantan': 'Kalimantan Selatan', 'East Kalimantan': 'Kalimantan Timur', 'North Kalimantan': 'Kalimantan Utara',
  'North Sulawesi': 'Sulawesi Utara', 'Central Sulawesi': 'Sulawesi Tengah', 'South Sulawesi': 'Sulawesi Selatan',
  'Southeast Sulawesi': 'Sulawesi Tenggara', 'West Sulawesi': 'Sulawesi Barat',
  'North Sumatra': 'Sumatera Utara', 'West Sumatra': 'Sumatera Barat', 'South Sumatra': 'Sumatera Selatan',
  'Bangka-Belitung Islands': 'Kepulauan Bangka Belitung', 'Riau Islands': 'Kepulauan Riau',
  'North Maluku': 'Maluku Utara', 'West Papua': 'Papua Barat',
};
const namaProv = (n) => NAMA_PROVINSI[n] || n;

/* ---------- provinsi ---------- */
const adm1 = JSON.parse(readFileSync(join(SUMBER, 'gb-adm1.geojson'), 'utf8'));
const prov = adm1.features.map(f => [namaProv(f.properties.shapeName), ubah(f, 0.012, 0.0004)]).filter(p => p[1].length);
writeFileSync(join(KELUAR, 'prov.json'), JSON.stringify(prov));

/* ---------- kabupaten/kota, sekaligus ditandai provinsinya ---------- */
const cincinProv = adm1.features.map(f => ({ nama: namaProv(f.properties.shapeName), c: cincinDari(f.geometry) }));
/* Kabupaten kepulauan kecil yang titiknya seluruhnya di luar poligon provinsi yang sudah disederhanakan. */
const PROVINSI_TETAP = { 'Kepulauan Seribu': 'DKI Jakarta' };
const adm2 = JSON.parse(readFileSync(join(SUMBER, 'gb-adm2.geojson'), 'utf8'));
const kab = adm2.features.map(f => {
  const c = cincinDari(f.geometry).sort((a, b) => luas(b) - luas(a))[0];
  let sx = 0, sy = 0; for (const [x, y] of c) { sx += x; sy += y; }
  /* Titik tengah kabupaten pesisir atau berbentuk bulan sabit bisa jatuh di laut, jadi
     dicoba juga beberapa titik di garis batasnya sampai satu provinsi cocok. */
  const calon = [[sx / c.length, sy / c.length], ...c.filter((_, i) => i % Math.max(1, Math.floor(c.length / 24)) === 0)];
  let p = null;
  for (const [x, y] of calon) {
    p = cincinProv.find(pv => pv.c.some(r => dalamCincin(x, y, r)));
    if (p) break;
  }
  const nama = f.properties.shapeName;
  return [nama, PROVINSI_TETAP[nama] || (p ? p.nama : ''), ubah(f, 0.004, 0.00002)];
}).filter(k => k[2].length);
writeFileSync(join(KELUAR, 'kab.json'), JSON.stringify(kab));

/* ---------- kecamatan dan desa Pulau Jawa: disalin apa adanya ---------- */
const jawa = ['kec.json', 'desa-31.json', 'desa-32.json', 'desa-33.json', 'desa-34.json', 'desa-35.json', 'desa-36.json'];
for (const b of jawa) copyFileSync(join(SUMBER, b), join(KELUAR, b));

for (const b of ['prov.json', 'kab.json', ...jawa]) {
  const kb = Math.round(statSync(join(KELUAR, b)).size / 1024);
  console.log(`  web/peta/${b.padEnd(14)} ${String(kb).padStart(5)} KB`);
}
console.log(`  ${prov.length} provinsi · ${kab.length} kabupaten/kota · ${kab.filter(k => !k[1]).length} tanpa provinsi`);
