// Hitung rasio kontras warna (rumus WCAG 2.x) supaya kontras diukur, bukan dikira-kira.
//   node tools/kontras.mjs                   → pasangan teks utama dari token di web/gaya.css
//   node tools/kontras.mjs --redup --hover   → satu pasangan (nama token atau #hex)
// Teks biasa minimal 4,5:1; teks besar (≥18,7px tebal / 24px), tombol, ikon status, garis fokus minimal 3:1.
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../web/gaya.css', import.meta.url), 'utf8');
const token = { white: '#ffffff' };
for (const m of css.match(/:root\{([^}]*)\}/)[1].matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,6})/gi)) token[m[1]] = m[2].toLowerCase();

function hex(nilai) {
  let v = String(nilai).trim().toLowerCase().replace(/^--/, '');
  if (!v.startsWith('#')) v = token[v] ?? v;
  if (!/^#[0-9a-f]{3}([0-9a-f]{3})?$/.test(v)) throw new Error('Warna tidak dikenal: ' + nilai);
  return v.length === 4 ? '#' + [...v.slice(1)].map(c => c + c).join('') : v;
}
const luminans = (h) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const rasio = (a, b) => { const [x, y] = [luminans(a), luminans(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const tanda = (r) => (r >= 4.5 ? 'lolos teks' : r >= 3 ? 'hanya teks besar/ikon' : 'GAGAL');
const baris = (a, b) => { const r = rasio(hex(a), hex(b)); console.log(`  ${(a + ' di ' + b).padEnd(24)} ${r.toFixed(2).padStart(5)}:1  ${tanda(r)}`); };

const [fg, bg] = process.argv.slice(2);
if (fg && bg) baris(fg, bg);
else {
  console.log('Pasangan teks utama (web/gaya.css)');
  for (const [a, b] of [
    ['ink', 'kanvas'], ['teks', 'kanvas'], ['redup', 'kanvas'], ['redup', 'hover'], ['samar', 'kanvas'], ['samar', 'hover'],
    ['aksen', 'kanvas'], ['aksen2', 'aksen-lembut'], ['emas', 'kanvas'], ['emas', 'emas-bg'],
    ['ok', 'okbg'], ['warn', 'warnbg'], ['bad', 'badbg'], ['white', 'aksen'], ['white', 'sisi'],
  ]) baris(a, b);
}
