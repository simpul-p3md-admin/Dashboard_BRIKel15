/* Layar masuk dengan PIN. Daftar PIN ditampilkan karena ini prototipe lokal berisi data contoh. */
'use strict';

/* Sebaran jaringan di panel kiri: anchor, PUD, PPTS, kelompok tani, dengan garis
   dari induk ke turunannya. Menggantikan foto, dan isinya bentuk rantai itu sendiri. */
function gambarPetaMasuk() {
  const svg = $('#petaMasuk');
  if (!svg) return;
  const W = 520, H = 700;
  let s = 7;
  const acak = () => (s = (s * 1664525 + 1013904223) >>> 0, s / 4294967296);
  const anchor = { x: W * 0.52, y: H * 0.3 };
  const pud = Array.from({ length: 9 }, () => ({ x: 60 + acak() * (W - 120), y: 120 + acak() * (H - 260) }));
  const ppts = Array.from({ length: 34 }, () => ({ x: 30 + acak() * (W - 60), y: 70 + acak() * (H - 140) }));
  const tani = Array.from({ length: 70 }, () => ({ x: 20 + acak() * (W - 40), y: 50 + acak() * (H - 90) }));
  const b = [];
  for (const p of pud) b.push(`<line x1="${anchor.x}" y1="${anchor.y}" x2="${p.x}" y2="${p.y}" stroke="rgba(255,255,255,.17)" stroke-width="1"/>`);
  for (const t of ppts) {
    const p = pud[Math.floor(acak() * pud.length)];
    b.push(`<line x1="${p.x}" y1="${p.y}" x2="${t.x}" y2="${t.y}" stroke="rgba(255,255,255,.09)" stroke-width=".8"/>`);
  }
  for (const t of tani) b.push(`<circle cx="${t.x}" cy="${t.y}" r="1.5" fill="rgba(201,162,39,.55)"/>`);
  for (const p of ppts) b.push(`<circle cx="${p.x}" cy="${p.y}" r="2.6" fill="rgba(255,255,255,.55)"/>`);
  for (const p of pud) b.push(`<circle cx="${p.x}" cy="${p.y}" r="4.4" fill="#fff" fill-opacity=".9"/>`);
  b.push(`<circle cx="${anchor.x}" cy="${anchor.y}" r="14" fill="rgba(201,162,39,.18)"/>`);
  b.push(`<circle cx="${anchor.x}" cy="${anchor.y}" r="7" fill="#c9a227"/>`);
  svg.innerHTML = b.join('');
}

async function layarMasuk() {
  $('#login').classList.remove('hidden');
  gambarPetaMasuk();
  $('#fLogin').onsubmit = async (e) => {
    e.preventDefault();
    const pin = $('#pin').value.trim();
    if (!pin) return toast('Isi PIN dulu', true);
    $('#btnMasuk').disabled = true;
    try {
      const h = await api('masuk', pin);
      S.token = h.token; S.saya = h.saya;
      localStorage.setItem('dpp_token', h.token);
      pasangApp();
    } catch (err) { toast(err.message, true); $('#pin').value = ''; }
    finally { $('#btnMasuk').disabled = false; }
  };
  try {
    const daftar = await api('daftarPin');
    /* Urut dari lapangan ke pimpinan, dengan nama peran yang bisa dibaca, bukan kode peran. */
    const URUT = ['MANTRI', 'KEPALA_UNIT', 'RO', 'RM_CB', 'RISK', 'ADMIN', 'PRINCIPAL'];
    const KET = { MANTRI: 'HP · daftar kunjungan', KEPALA_UNIT: 'HP · kunjungan dan rekap unit',
      RO: 'laptop · semua rantai di wilayahnya', RM_CB: 'laptop · seluruh rantai', RISK: 'laptop · peta tanpa nama usaha',
      ADMIN: 'laptop · semua, termasuk pengaturan', PRINCIPAL: 'laptop · jaringannya sendiri' };
    /* Admin bisa mematikan daftar ini sebelum uji ke pengguna sungguhan (audit putaran 2). */
    if (!daftar.length) { $('#pinList').innerHTML = ''; return; }
    daftar.sort((a, b) => URUT.indexOf(a.peran) - URUT.indexOf(b.peran));
    $('#pinList').innerHTML = '<b>Coba sebagai salah satu peran. Klik untuk langsung masuk.</b>' + daftar.map(p =>
      `<button type="button" class="pr" data-pin="${E(p.pin)}"><code>${E(p.pin)}</code>
        <span style="color:#111827;font-weight:600;margin-left:0">${E(p.namaPeran || p.peran)}</span>
        <span>${E(KET[p.peran] || '')}</span></button>`).join('');
    for (const b of $('#pinList').querySelectorAll('[data-pin]'))
      b.onclick = () => { $('#pin').value = b.dataset.pin; $('#fLogin').requestSubmit(); };
  } catch {
    $('#pinList').innerHTML = '';
  }
}
