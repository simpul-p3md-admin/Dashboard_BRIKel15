/* Pengaturan ambang (Admin) dan jejak akses (Admin, pengelola risiko).

   Audit 16 Nov 2026: pengaturan dulu memakai kunci teknis (porsi_bri_hijau, bobot_tunggakan_l3)
   dan urutan kelompok acak. Sekarang diurut menurut seberapa sering diubah, tiap kelompok diberi
   satu kalimat akibatnya, dan kunci teknis tidak tampil. */
'use strict';

const KELOMPOK_PENGATURAN = [
  ['prioritas', 'Siapa yang didahulukan', 'Mengubah urutan daftar di layar Prioritas dan Kunjungan. Bobot menentukan seberapa penting lama usaha, kerapnya belanja, dan besarnya belanja.'],
  ['pipeline', 'Batas waktu kunjungan', 'Menentukan kapan sebuah calon nasabah disebut "terlambat dikunjungi" di Ringkasan Eksekutif, Prioritas, dan Rekap unit.'],
  ['validasi', 'Pencocokan dengan daftar anchor', 'Menentukan kapan kemiripan nama dianggap cocok otomatis, dan kapan harus diputuskan orang.'],
  ['peta', 'Warna di peta', 'Hanya mengubah warna lampu cakupan dan kesegaran data. Tidak mengubah angka apa pun.'],
  ['potensi', 'Klaim potensi dari lapangan', 'Kapan klaim belanja dari Mantri atau RM ditandai janggal dan wajib diverifikasi tim di atas.'],
  ['akun', 'Akun petugas', 'Berapa lama akun petugas berlaku sebelum harus diperpanjang atasannya.'],
  ['masuk', 'Halaman masuk', 'Matikan (0) sebelum uji ke pengguna sungguhan, supaya daftar PIN contoh tidak tampil di halaman masuk.'],
  ['risiko', 'Risiko', 'Batas dan bobot penilaian risiko jaringan. Baru terpakai setelah data dari sistem bank tersedia.'],
  ['kebocoran', 'Transaksi ke bank lain', 'Belum terpakai sampai data transaksi tersedia.'],
];

const BELUM_TERPAKAI = ['risiko', 'kebocoran'];

async function layar_pengaturan() {
  const daftar = await api('pengaturan');
  const blokPengaturan = ([k, judul, akibat]) => {
    const isi = daftar.filter(p => p.kelompok === k);
    if (!isi.length) return '';
    return `<h3>${E(judul)}</h3>${akibat ? `<p class="sumber" style="margin-top:-4px">${E(akibat)}</p>` : ''}
    <div class="tbl"><table><tbody>${isi.map(p => `<tr>
        <td style="white-space:normal">${E(p.label)}</td>
        <td style="width:120px"><input type="number" step="${p.batas && p.batas[1] <= 1 ? '0.05' : '1'}"
          ${p.batas ? `min="${p.batas[0]}" max="${p.batas[1]}"` : ''} value="${E(p.nilai)}" data-k="${E(p.kunci)}" data-label="${E(p.label)}"
          aria-label="${E(p.label)}" style="min-height:38px;padding:5px 8px;width:100px"></td>
        <td style="width:130px">${E(p.satuan || '')}${p.batas ? `<span class="sub">${angka(p.batas[0])}–${angka(p.batas[1])}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  };
  const dikenal = new Set(KELOMPOK_PENGATURAN.map(k => k[0]));
  const lain = [...new Set(daftar.map(p => p.kelompok))].filter(k => !dikenal.has(k)).map(k => [k, k, '']);
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Pengaturan</h1>
    ${caraBaca('pengaturan', [
      'Semua angka di sini adalah usulan tim, belum dikalibrasi dan belum disahkan.',
      'Mengubah satu angka langsung berlaku untuk seluruh pengguna, di semua layar yang memakainya.',
      'Kelompok paling atas yang paling sering perlu disesuaikan; yang bawah belum terpakai.',
    ])}
    ${[...KELOMPOK_PENGATURAN, ...lain].filter(k => !BELUM_TERPAKAI.includes(k[0])).map(blokPengaturan).join('')}
    <details class="lk-rinci"><summary>Belum terpakai: risiko dan transaksi ke bank lain</summary>
      ${KELOMPOK_PENGATURAN.filter(k => BELUM_TERPAKAI.includes(k[0])).map(blokPengaturan).join('')}
    </details>
  </section>`;

  for (const el of document.querySelectorAll('[data-k]')) el.onchange = async () => {
    try { await api('simpanPengaturan', el.dataset.k, el.value); toast('Tersimpan: ' + el.dataset.label); }
    catch (e) { toast(e.message, true); layar_pengaturan(); }
  };
}

let jejakSemua = false;
/* Nama layar di jejak memakai sebutan yang sama dengan menu. */
const NAMA_JEJAK = { 'Validasi': 'Pencocokan', 'Peta Ekosistem': 'Peta', 'Kartu pelaku': 'Kartu calon nasabah',
  'Pipeline': 'Prioritas', 'Tanda kunjungan': 'Tanda kunjungan', 'Kebocoran': 'Risiko' };
const namaJejak = (s) => { const t = String(s).replace(/^[A-E] · /, ''); return NAMA_JEJAK[t] || t; };
async function layar_jejak() {
  const daftar = await api('jejak');
  const tampil = jejakSemua ? daftar : daftar.slice(0, 30);
  const NAMA = { PRINCIPAL: 'Perwakilan anchor', RM_CB: 'RM Corporate Banking', RO: 'Kantor wilayah', KEPALA_UNIT: 'Kepala Unit',
    MANTRI: 'Mantri', RISK: 'Pengelola risiko', ADMIN: 'Admin' };
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Jejak akses</h1>
    ${caraBaca('jejak', [
      'Setiap kali seseorang membuka layar yang memuat nama usaha, tercatat di sini: siapa, kapan, layar apa, dan berapa usaha yang terlihat.',
      'Gunanya untuk memeriksa bila ada yang membuka data di luar keperluannya.',
      'Yang terbaru paling atas.',
    ])}
    ${daftar.length ? `<div class="tbl"><table>
      <thead><tr><th>Waktu</th><th>Pengguna</th><th>Peran</th><th>Layar</th><th class="r">Usaha terlihat</th></tr></thead>
      <tbody>${tampil.map(j => `<tr><td>${new Date(j.waktu).toLocaleString('id-ID')}</td><td>${E(String(j.pengguna).replace(' (contoh)', ''))}</td>
        <td>${E(NAMA[j.peran] || j.peran)}</td><td>${E(namaJejak(j.layar))}</td><td class="r">${j.jumlah}</td></tr>`).join('')}</tbody></table></div>
      ${daftar.length > 30 ? `<button class="btn sec" id="jSemua" style="margin-top:8px">${jejakSemua ? 'Tampilkan 30 saja' : `Tampilkan semua (${daftar.length})`}</button>` : ''}`
      : '<div class="empty">Belum ada yang membuka data.</div>'}
  </section>`;
  const b = $('#jSemua');
  if (b) b.onclick = () => { jejakSemua = !jejakSemua; layar_jejak(); };
}
