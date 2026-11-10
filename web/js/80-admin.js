/* Pengaturan ambang (ADMIN) dan jejak akses (ADMIN / RISK). */
'use strict';

const JUDUL_KELOMPOK = { peta: 'A · Peta', pipeline: 'B · Pipeline', validasi: 'C · Validasi', kebocoran: 'D · Kebocoran', risiko: 'E · Risiko' };

async function layar_pengaturan() {
  const daftar = await api('pengaturan');
  const kelompok = [...new Set(daftar.map(p => p.kelompok))];
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Pengaturan ambang</h1>
    <p class="ket">Seluruh ambang warna dan bobot disimpan di basis data, bukan di kode. Mengubah nilai di sini langsung mengubah lampu status di semua layar.</p>
    <div class="info warn">Semua nilai di bawah adalah <b>usulan tim, belum dikalibrasi dan belum disahkan</b>. Perubahan berlaku untuk seluruh pengguna.</div>
    ${kelompok.map(k => `<h3>${E(JUDUL_KELOMPOK[k] || k)}</h3>
      <div class="tbl"><table><thead><tr><th>Ambang</th><th style="width:120px">Nilai</th><th>Satuan</th></tr></thead>
        <tbody>${daftar.filter(p => p.kelompok === k).map(p => `<tr>
          <td style="white-space:normal">${E(p.label)}<br><span class="small" style="font-size:11.5px">${E(p.kunci)}</span></td>
          <td><input type="number" step="0.1" value="${E(p.nilai)}" data-k="${E(p.kunci)}" style="min-height:34px;padding:5px 8px"></td>
          <td>${E(p.satuan || '')}</td></tr>`).join('')}</tbody></table></div>`).join('')}
  </section>`;

  for (const el of document.querySelectorAll('[data-k]')) el.onchange = async () => {
    try { await api('simpanPengaturan', el.dataset.k, el.value); toast('Tersimpan: ' + el.dataset.k); }
    catch (e) { toast(e.message, true); }
  };
}

async function layar_jejak() {
  const daftar = await api('jejak');
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Jejak akses</h1>
    <p class="ket">Setiap pembukaan layar yang memuat identitas pelaku dicatat di sini (brief 8.3 butir 1). 200 baris terakhir.</p>
    ${daftar.length ? `<div class="tbl"><table>
      <thead><tr><th>Waktu</th><th>Pengguna</th><th>Peran</th><th>Layar</th><th class="r">Pelaku terlihat</th></tr></thead>
      <tbody>${daftar.map(j => `<tr><td>${new Date(j.waktu).toLocaleString('id-ID')}</td><td>${E(j.pengguna)}</td>
        <td><span class="bdg">${E(j.peran)}</span></td><td>${E(j.layar)}</td><td class="r">${j.jumlah}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="empty">Belum ada jejak akses.</div>'}
    <p class="sumber">Isi kolom id_pelaku_terlihat dibatasi 40 id pertama per baris agar tabel jejak tidak membengkak.</p>
  </section>`;
}
