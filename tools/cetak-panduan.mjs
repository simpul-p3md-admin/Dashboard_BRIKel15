/* Mencetak panduan pengguna ke PDF.
     node tools/cetak-panduan.mjs
   Memeriksa gambar yang hilang, mengisi nomor halaman di daftar isi, dan menolak mencetak
   bila ada halaman yang isinya meluap melewati kaki halaman. */
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/* Bawaan: panduan pengguna. Dokumen lain, misalnya bank pertanyaan:
     node tools/cetak-panduan.mjs ../06_naskah/panduan/bank_pertanyaan.html ../07_output/Bank_Pertanyaan_JARI_Dashboard.pdf */
const NASKAH = resolve(process.argv[2] || resolve(process.cwd(), '..', '06_naskah', 'panduan', 'panduan_jari.html'));
const KELUAR = resolve(process.argv[3] || resolve(process.cwd(), '..', '07_output', 'Panduan_JARI_Dashboard.pdf'));

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 794, height: 1123 } });
await p.goto(pathToFileURL(NASKAH).href, { waitUntil: 'networkidle' });
await p.evaluate(() => document.fonts.ready);
/* Dokumen yang menyusun halamannya sendiri (bank pertanyaan) disusun setelah huruf termuat. */
await p.evaluate(() => window.susun && window.susun());

const hilang = await p.evaluate(() => [...document.images].filter(i => !i.complete || !i.naturalWidth).map(i => i.getAttribute('src')));
if (hilang.length) { console.log('GAMBAR HILANG:\n  ' + hilang.join('\n  ')); }

/* nomor halaman daftar isi: cari halaman pertama yang kode babnya cocok */
await p.evaluate(() => {
  const hal = [...document.querySelectorAll('section.hal')];
  const nomorBab = (kode) => hal.findIndex(h => (h.querySelector('.bab .no')?.textContent || '').trim() === kode) + 1;
  for (const tr of document.querySelectorAll('.isi-daftar tr:not(.bagian)')) {
    const kode = tr.cells[0].textContent.trim();
    if (!kode || tr.cells[0].tagName === 'TH') continue;   // baris judul tabel
    const n = nomorBab(kode);
    if (n > 0) tr.cells[tr.cells.length - 1].textContent = String(n);
  }
});

/* halaman meluap: ada isi yang turun melewati garis kaki */
const meluap = await p.evaluate(() => [...document.querySelectorAll('section.hal')].map((h, i) => {
  const kaki = h.querySelector('.kaki');
  const batas = kaki ? kaki.getBoundingClientRect().top - 2 : h.getBoundingClientRect().bottom;
  let terbawah = 0, siapa = '';
  for (const el of h.querySelectorAll('*')) {
    if (kaki && (el === kaki || kaki.contains(el))) continue;
    const r = el.getBoundingClientRect();
    if (r.height && r.bottom > terbawah) { terbawah = r.bottom; siapa = (el.className || el.tagName) + ''; }
  }
  return terbawah > batas ? { hal: i + 1, lebih: Math.round(terbawah - batas), siapa } : null;
}).filter(Boolean));
console.log('jumlah halaman:', await p.evaluate(() => document.querySelectorAll('section.hal').length));
if (meluap.length) {
  console.log('MELUAP:');
  for (const m of meluap) console.log(`  hal ${m.hal}: lebih ${m.lebih}px (${m.siapa})`);
}
if (hilang.length || meluap.length) { await b.close(); process.exit(1); }

await p.pdf({ path: KELUAR, format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
console.log('Tersimpan:', KELUAR);
await b.close();
