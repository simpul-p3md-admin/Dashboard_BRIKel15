/* Layar C · Validasi — pencocokan klaim pelaku dengan daftar resmi principal. */
'use strict';

const WARNA_HASIL = { cocok: '#15803d', perlu_ditinjau: '#d97706', tidak_cocok: '#b91c1c' };
const LABEL_HASIL = { cocok: 'Cocok', perlu_ditinjau: 'Perlu ditinjau', tidak_cocok: 'Tidak cocok' };

async function layar_validasi() {
  const d = await api('validasi');
  const agregat = d.tingkat !== 'penuh';
  const donat = d.hitung.map(h => ({ label: LABEL_HASIL[h.hasil], jumlah: h.jumlah, warna: WARNA_HASIL[h.hasil] }));
  const umur = d.daftarResmi.umur_hari;

  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal"><span class="kd">C ·</span> Validasi</h1>
    <p class="ket">Mencegah klaim palsu sebagai bagian rantai: nama pelaku dicocokkan dengan daftar resmi principal.
      ${agregat ? 'Peran Anda melihat modul ini pada tingkat <b>agregat</b>.' : ''}</p>
    ${pita(d.pita)}

    ${gridMetrik([
      { nama: 'Klaim cocok', nilai: d.total ? Math.round(d.hitung[0].jumlah / d.total * 1000) / 10 : null, satuan: '%',
        lampu: 'netral', catatan: `${d.hitung[0].jumlah} dari ${d.total} klaim` },
      { nama: 'Perlu ditinjau', nilai: d.hitung[1].jumlah, satuan: 'klaim', lampu: d.hitung[1].jumlah ? 'kuning' : 'hijau',
        catatan: `skor ${d.ambang.tinjau}–${d.ambang.cocok - 1}` },
      { nama: 'Tidak cocok', nilai: d.hitung[2].jumlah, satuan: 'klaim', lampu: d.hitung[2].jumlah ? 'merah' : 'hijau',
        catatan: `skor di bawah ${d.ambang.tinjau}` },
      { nama: 'Umur daftar resmi', nilai: umur, satuan: 'hari', lampu: umur > 180 ? 'merah' : umur > 90 ? 'kuning' : 'hijau',
        catatan: `${d.daftarResmi.jumlah} baris, berlaku sejak ${tanggalID(d.daftarResmi.berlaku_sejak)}` },
    ])}
    <p class="sumber">Ambang yang berlaku sekarang: skor ≥ ${d.ambang.cocok} cocok · ${d.ambang.tinjau}–${d.ambang.cocok - 1} perlu ditinjau · &lt; ${d.ambang.tinjau} tidak cocok.
      <b>Usulan tim, belum disahkan</b> — admin dapat mengubahnya di Pengaturan dan seluruh layar ini ikut berubah.</p>

    ${gDonat('Hasil pencocokan', donat)}

    ${agregat ? '' : `
      <h3>Antrean peninjauan <span class="sisa">${d.antrean.length} menunggu putusan</span></h3>
      ${d.antrean.length ? d.antrean.map(v => `<div class="card">${BADGE_CONTOH}
        <div style="font-weight:700;color:#111827">${E(v.nama)}</div>
        <div class="small"><span class="bdg">${E(v.lapisan)}</span> ${E(v.wilayah)} · skor kemiripan <b>${v.skor}</b></div>
        <div class="small" style="margin:8px 0">Klaim: ${E(v.klaim)}</div>
        <div class="small">Bukti: ${v.bukti ? E(v.bukti) : '<span style="color:#b45309">belum ada bukti pendukung</span>'}</div>
        <div class="row" style="margin-top:10px">
          <button class="btn ok sm" data-v="${E(v.id_validasi)}" data-putus="cocok">Sahkan cocok</button>
          <button class="btn bad sm" data-v="${E(v.id_validasi)}" data-putus="tidak_cocok">Tandai tidak cocok</button>
        </div></div>`).join('')
        : '<div class="info ok">Antrean kosong. Semua klaim sudah diputus atau cocok otomatis.</div>'}
      <p class="sumber">${d.sudahDiputus} klaim sudah pernah diputus. Putusan manusia tidak ditimpa oleh skor.</p>`}

    ${tunggu('Daftar resmi principal yang sahih', 'daftar resmi dari principal belum tersedia; prototipe memakai daftar seed',
      ['daftar_resmi_principal — sumber: principal, menunggu kesepakatan pertukaran data', 'bukti_pendukung — unggahan berkas belum diaktifkan di prototipe'])}
  </section>`;

  for (const b of document.querySelectorAll('[data-putus]')) b.onclick = async () => {
    b.disabled = true;
    try { await api('putusValidasi', b.dataset.v, b.dataset.putus); toast('Putusan tersimpan'); layar_validasi(); }
    catch (e) { toast(e.message, true); b.disabled = false; }
  };
}
