/* Layar C · Validasi — pencocokan klaim dengan daftar resmi anchor, status kunjungan unit kerja,
   dan putusan cocok / tidak cocok beserta alasannya (masukan RO Jakarta, 12 Nov 2026). */
'use strict';

const WARNA_HASIL = { cocok: '#15803d', perlu_ditinjau: '#d97706', tidak_cocok: '#b91c1c' };
const LABEL_HASIL = { cocok: 'Cocok', perlu_ditinjau: 'Perlu ditinjau', tidak_cocok: 'Tidak cocok' };

async function layar_validasi() {
  const d = await api('validasi');
  const agregat = d.tingkat !== 'penuh';
  const donat = d.hitung.map(h => ({ label: LABEL_HASIL[h.hasil], jumlah: h.jumlah, warna: WARNA_HASIL[h.hasil] }));
  const umur = d.daftarResmi.umur_hari;
  const k = d.kunjungan;

  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal"><span class="kd">C ·</span> Validasi</h1>
    <p class="ket">Dua hal di satu layar: memastikan pelaku benar bagian jaringan anchor, dan menandai
      siapa yang <b>sudah atau belum dikunjungi</b> unit kerja.
      ${agregat ? 'Peran Anda melihat modul ini pada tingkat <b>agregat</b>.' : ''}</p>
    ${pita(d.pita)}

    ${gridMetrik([
      { nama: 'Klaim cocok', nilai: d.total ? Math.round(d.hitung[0].jumlah / d.total * 1000) / 10 : null, satuan: '%',
        lampu: 'netral', catatan: `${d.hitung[0].jumlah} dari ${d.total} klaim` },
      { nama: 'Perlu ditinjau', nilai: d.hitung[1].jumlah, satuan: 'klaim', lampu: d.hitung[1].jumlah ? 'kuning' : 'hijau',
        catatan: `skor ${d.ambang.tinjau}–${d.ambang.cocok - 1}` },
      { nama: 'Sudah dikunjungi', nilai: k.total ? Math.round(k.sudah / k.total * 1000) / 10 : null, satuan: '%',
        lampu: lampuKunjungan(k), catatan: `${k.sudah} dari ${k.total} pelaku` },
      { nama: 'Umur daftar resmi', nilai: umur, satuan: 'hari', lampu: umur > 180 ? 'merah' : umur > 90 ? 'kuning' : 'hijau',
        catatan: `${d.daftarResmi.jumlah} baris, berlaku sejak ${tanggalID(d.daftarResmi.berlaku_sejak)}` },
    ])}
    <p class="sumber">Ambang yang berlaku: skor ≥ ${d.ambang.cocok} cocok · ${d.ambang.tinjau}–${d.ambang.cocok - 1} perlu ditinjau · &lt; ${d.ambang.tinjau} tidak cocok.
      <b>Usulan tim, belum disahkan</b> — admin dapat mengubahnya di Pengaturan.</p>

    ${gDonat('Hasil pencocokan', donat)}

    ${agregat ? '' : `
      <h3>Antrean peninjauan <span class="sisa">${d.antrean.length} menunggu putusan</span></h3>
      ${d.antrean.length ? d.antrean.map(v => `<div class="card">${BADGE_CONTOH}
        <div style="font-weight:700;color:#111827">${E(v.nama)}</div>
        <div class="small"><span class="bdg">${E(v.kode_lapisan)}</span> ${E(v.wilayah)} · ${E(v.kantor || '—')} · skor kemiripan <b>${v.skor}</b>
          ${v.sudah_dikunjungi ? '<span class="bdg g" style="margin-left:6px">sudah dikunjungi</span>' : '<span class="bdg w" style="margin-left:6px">belum dikunjungi</span>'}</div>
        <div class="small" style="margin:8px 0">Klaim: ${E(v.klaim)}</div>
        <div class="small">Bukti: ${v.bukti ? E(v.bukti) : '<span style="color:#b45309">belum ada bukti pendukung</span>'}</div>
        <div class="row" style="margin-top:10px">
          <button class="btn ok sm" data-v="${E(v.id_validasi)}" data-putus="cocok">Sahkan cocok</button>
          <button class="btn bad sm" data-tolak="${E(v.id_validasi)}" data-nama="${E(v.nama)}">Tandai tidak cocok</button>
          <button class="btn sec sm" data-p="${E(v.id_pelaku)}">Buka kartu</button>
        </div></div>`).join('')
        : '<div class="info ok">Antrean kosong. Semua klaim sudah diputus atau cocok otomatis.</div>'}

      ${d.diputus.length ? `<h3>Sudah diputus <span class="sisa">${d.diputus.length} terakhir</span></h3>
        <div class="tbl"><table><thead><tr><th>Pelaku</th><th>Hasil</th><th>Alasan</th><th>Oleh</th></tr></thead>
        <tbody>${d.diputus.map(v => `<tr><td>${E(v.nama)}</td>
          <td><span class="bdg ${v.hasil === 'cocok' ? 'g' : 'b'}">${E(LABEL_HASIL[v.hasil] || v.hasil)}</span></td>
          <td>${E(v.alasan || '—')}</td><td>${E(v.oleh)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    `}

    ${tunggu('Daftar resmi anchor yang sahih', 'daftar resmi dari Pupuk Kujang belum tersedia; prototipe memakai daftar contoh',
      ['daftar_resmi_principal — sumber: anchor, menunggu kesepakatan pertukaran data', 'bukti_pendukung — unggahan berkas belum diaktifkan di prototipe'])}
  </section>`;

  for (const b of document.querySelectorAll('[data-putus]')) b.onclick = async () => {
    b.disabled = true;
    try { await api('putusValidasi', b.dataset.v, 'cocok'); toast('Putusan tersimpan'); layar_validasi(); }
    catch (e) { toast(e.message, true); b.disabled = false; }
  };
  for (const b of document.querySelectorAll('[data-tolak]')) b.onclick = () => sheetAlasan(b.dataset.tolak, b.dataset.nama, d.alasanTersedia);
  for (const b of document.querySelectorAll('[data-p]')) b.onclick = () => kartuPelaku(b.dataset.p);
}

function lampuKunjungan(k) {
  if (!k.total) return 'tunggu';
  const p = (k.sudah / k.total) * 100;
  return p >= 60 ? 'hijau' : p >= 30 ? 'kuning' : 'merah';
}

/* Putusan "tidak cocok" wajib disertai alasan — permintaan RO: "tinggal pilih alasannya". */
function sheetAlasan(idValidasi, nama, alasan) {
  const { isi, tutup } = sheet('Alasan tidak cocok', `
    <p class="ket">Pelaku: <b>${E(nama)}</b>. Pilih satu alasan; ini yang akan terbaca unit kerja lain.</p>
    <div class="chips" style="flex-wrap:wrap">
      ${alasan.map(a => `<button class="chip" data-a="${E(a)}">${E(a)}</button>`).join('')}
    </div>
    <p class="sumber">Putusan tidak cocok tanpa alasan ditolak server.</p>`);
  for (const b of isi.querySelectorAll('[data-a]')) b.onclick = async () => {
    for (const x of isi.querySelectorAll('[data-a]')) x.disabled = true;
    try { await api('putusValidasi', idValidasi, 'tidak_cocok', b.dataset.a); toast('Ditandai tidak cocok'); tutup(); layar_validasi(); }
    catch (e) { toast(e.message, true); for (const x of isi.querySelectorAll('[data-a]')) x.disabled = false; }
  };
}
