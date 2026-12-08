/* Server untuk pengembangan lokal. Jalankan: node server.mjs -> http://localhost:8080
   Tanpa dependensi: node:http + node:sqlite. Versi yang tayang memakai src/worker.mjs + D1. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dbLokal } from './src/db-lokal.mjs';
import { buatApi, tanganiPermintaan } from './src/api.mjs';

const AKAR = fileURLToPath(new URL('.', import.meta.url));
const WEB = join(AKAR, 'web');
const PORT = Number(process.env.PORT || 8080);

/* DB_LOKAL: berkas lain untuk mencoba tanpa mengubah data contoh utama. */
const q = dbLokal(process.env.DB_LOKAL || join(AKAR, 'data', 'dashboard.db'));
const app = buatApi(q);

const TIPE = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8', '.ico': 'image/x-icon',
};

const kirim = (res, kode, data) => {
  const isi = JSON.stringify(data);
  res.writeHead(kode, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(isi) });
  res.end(isi);
};

async function tanganiApi(req, res) {
  let mentah = '';
  for await (const p of req) { mentah += p; if (mentah.length > 2e6) { res.writeHead(413).end(); return; } }
  let badan;
  try { badan = JSON.parse(mentah || '{}'); } catch { return kirim(res, 400, { ok: false, error: 'Badan permintaan bukan JSON' }); }
  const lokal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '');
  const { kode, jawab } = await tanganiPermintaan(app, badan, lokal, req.socket.remoteAddress || 'lokal');
  kirim(res, kode, jawab);
}

async function tanganiBerkas(req, res) {
  let jalur = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (jalur === '/') jalur = '/index.html';
  const berkas = join(WEB, normalize(jalur).replace(/^(\.\.[/\\])+/, ''));
  if (!berkas.startsWith(WEB)) { res.writeHead(403).end('Terlarang'); return; }
  try {
    const isi = await readFile(berkas);
    res.writeHead(200, { 'content-type': TIPE[extname(berkas)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(isi);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Berkas tidak ditemukan: ' + jalur);
  }
}

createServer((req, res) => {
  if (req.url === '/api' && req.method === 'POST') return tanganiApi(req, res);
  if (req.method !== 'GET') { res.writeHead(405).end(); return; }
  tanganiBerkas(req, res);
}).listen(PORT, async () => {
  const pin = await q.all('SELECT nama,jabatan,peran,pin FROM pengguna ORDER BY rowid');
  console.log(`\n  Dashboard Pengawalan Pipeline — pengembangan lokal`);
  console.log(`  http://localhost:${PORT}\n`);
  console.log('  PIN contoh:');
  for (const p of pin) console.log(`    ${p.pin}  ${p.peran.padEnd(12)} ${p.nama} — ${p.jabatan}`);
  console.log('\n  Seluruh isi basis data adalah DATA CONTOH (seed). Ctrl+C untuk berhenti.\n');
});
