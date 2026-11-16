/* Memecah batas kecamatan dan desa Pulau Jawa menjadi berkas kecil, supaya HP hanya mengunduh
   wilayah yang sedang terlihat (audit putaran 2: peta desa Jawa Barat dulu 3,7 MB sekaligus).
     node tools/pecah-peta.mjs
   Masukan : web/peta/kec.json, web/peta/desa-PP.json (keluaran tools/siapkan-peta.mjs)
   Keluaran: web/peta/kec/PP.json      kecamatan satu provinsi
             web/peta/desa/KKKK.json   desa satu kabupaten
             web/peta/indeks-jawa.json kotak batas tiap provinsi dan kabupaten
   Berkas masukan yang besar dihapus setelah dipecah, karena tidak lagi dipakai aplikasi. */
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const PETA = join(process.cwd(), 'web', 'peta');
const PROV = ['31', '32', '33', '34', '35', '36'];

function kotak(cincinMentah) {
  const b = [180, 90, -180, -90];
  for (const e of cincinMentah) {
    let x = 0, y = 0;
    for (let i = 0; i < e.length; i += 2) {
      x += e[i]; y += e[i + 1];
      const X = x / 1e4, Y = y / 1e4;
      if (X < b[0]) b[0] = X; if (Y < b[1]) b[1] = Y; if (X > b[2]) b[2] = X; if (Y > b[3]) b[3] = Y;
    }
  }
  return b;
}
const gabung = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const bulat = (b) => b.map(v => Math.round(v * 1e4) / 1e4);

if (!existsSync(join(PETA, 'kec.json'))) { console.log('kec.json tidak ada; sudah dipecah sebelumnya?'); process.exit(0); }
mkdirSync(join(PETA, 'kec'), { recursive: true });
mkdirSync(join(PETA, 'desa'), { recursive: true });

const indeks = { prov: {}, kab: {} };
const kec = JSON.parse(readFileSync(join(PETA, 'kec.json'), 'utf8'));
for (const pp of PROV) {
  const isi = kec.filter(k => String(k[0]).startsWith(pp));
  writeFileSync(join(PETA, 'kec', pp + '.json'), JSON.stringify(isi));
  let b = null;
  for (const k of isi) { const kb = kotak(k[3]); b = b ? gabung(b, kb) : kb; }
  if (b) indeks.prov[pp] = bulat(b);
}
let nDesa = 0;
for (const pp of PROV) {
  const f = join(PETA, `desa-${pp}.json`);
  if (!existsSync(f)) continue;
  const desa = JSON.parse(readFileSync(f, 'utf8'));
  for (const [kk, daftar] of Object.entries(desa)) {
    writeFileSync(join(PETA, 'desa', kk + '.json'), JSON.stringify(daftar));
    let b = null;
    for (const d of daftar) { const db = kotak(d[4]); b = b ? gabung(b, db) : db; }
    if (b) indeks.kab[kk] = bulat(b);
    nDesa += daftar.length;
  }
  rmSync(f);
}
rmSync(join(PETA, 'kec.json'));
writeFileSync(join(PETA, 'indeks-jawa.json'), JSON.stringify(indeks));
console.log(`kecamatan: ${Object.keys(indeks.prov).length} provinsi · desa: ${Object.keys(indeks.kab).length} kabupaten, ${nDesa} desa`);
