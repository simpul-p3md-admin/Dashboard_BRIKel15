/* Layar C · Validasi — pencocokan klaim dengan daftar resmi anchor, status kunjungan unit kerja,
   dan putusan cocok / tidak cocok beserta alasannya (masukan RO Jakarta, 12 Nov 2026). */
'use strict';

const WARNA_HASIL = { cocok: '#15803d', perlu_ditinjau: '#d97706', tidak_cocok: '#b91c1c' };
const LABEL_HASIL = { cocok: 'Cocok', perlu_ditinjau: 'Perlu ditinjau', tidak_cocok: 'Tidak cocok' };

let semuaAntrean = false;

async function layar_validasi() {
  const d = await api('validasi');
  const agregat = d.tingkat !== 'penuh';
  const antrean = agregat ? [] : (semuaAntrean ? d.antrean : d.antrean.slice(0, 10));

  /* Audit 16 Nov 2026: dulu 31 kartu masing-masing dengan tiga tombol (9,5 layar).
     Sekarang satu tabel, tombol di dalam baris, sepuluh teratas lebih dulu. */
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Pencocokan ${E(d.rantai.nama)}</h1>
    ${caraBaca('validasi', [
      'Ada usaha yang mengaku bagian jaringan ' + d.rantai.nama + ' padahal namanya tidak persis sama dengan daftar resmi anchor. Mereka masuk antrean ini.',
      'Periksa pengakuannya, lalu putuskan: cocok, atau tidak cocok dengan alasannya. Petugas di lapangan juga bisa mengisinya langsung saat berkunjung.',
      'Kemiripan nama dihitung otomatis: ' + d.ambang.cocok + ' ke atas dianggap cocok, di bawah ' + d.ambang.tinjau + ' tidak cocok, di antaranya perlu diputuskan orang.',
    ])}
    ${kepala(d)}
    ${agregat ? '<p class="ket">Peran Anda melihat jumlah saja, tanpa nama usaha.</p>' : ''}

    ${agregat ? '' : `
      <h3>Menunggu diputuskan <span class="sisa">${d.antrean.length} usaha</span></h3>
      ${d.antrean.length ? `<div class="tbl"><table class="tabel-antrean">
        <thead><tr><th>Usaha</th><th>Mengaku</th><th class="r">Kemiripan</th><th>Bukti</th><th></th></tr></thead>
        <tbody>${antrean.map(v => `<tr>
          <td><a href="#" data-p="${E(v.id_pelaku)}"><b>${E(v.nama)}</b></a>
            <span class="sub">${E(v.kode_lapisan)} · ${E(v.wilayah.replace(/^Kabupaten /, 'Kab. '))} · ${v.sudah_dikunjungi ? 'sudah didatangi' : 'belum didatangi'}</span></td>
          <td class="klaim">${E(v.klaim.replace(/^Mengaku /, ''))}</td>
          <td class="r">${v.skor}</td>
          <td>${v.adaFoto ? `<button type="button" class="tautan" data-foto-p="${E(v.id_pelaku)}">Lihat foto kunjungan</button>`
            : v.bukti ? E(v.bukti) : '<span class="sub">belum ada</span>'}</td>
          <td class="aksi">${d.bolehPutus ? `<button class="btn ok sm" data-v="${E(v.id_validasi)}" data-putus="cocok">Cocok</button>
            <button class="btn bad sm" data-tolak="${E(v.id_validasi)}" data-nama="${E(v.nama)}">Tidak cocok</button>` : '<span class="sub">diputuskan unit atau RM</span>'}</td>
        </tr>`).join('')}</tbody></table></div>
        ${d.antrean.length > 10 ? `<button class="btn sec" id="vSemua" style="margin-top:8px">
          ${semuaAntrean ? 'Tampilkan 10 saja' : `Tampilkan semua (${d.antrean.length})`}</button>` : ''}`
        : '<div class="info ok">Tidak ada usaha yang menunggu dicek.</div>'}

      ${d.diputus.length ? `<details class="lk-rinci"><summary>Sudah diputuskan (${d.diputus.length} terakhir)</summary>
        <div class="tbl"><table><thead><tr><th>Usaha</th><th>Hasil</th><th>Alasan</th><th>Oleh</th><th>Bukti</th></tr></thead>
        <tbody>${d.diputus.map(v => `<tr><td>${E(v.nama)}</td>
          <td><span class="bdg ${v.hasil === 'cocok' ? 'g' : 'b'}">${E(LABEL_HASIL[v.hasil] || v.hasil)}</span></td>
          <td>${E(v.alasan || '—')}</td><td>${E(String(v.oleh).replace(' (contoh)', ''))}</td>
          <td>${v.adaFoto ? `<button type="button" class="tautan" data-foto-p="${E(v.id_pelaku)}">Lihat foto</button>` : '—'}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
    `}

    <p class="sumber">Daftar resmi anchor di purwarupa ini adalah daftar contoh; daftar aslinya harus diminta ke ${E(d.rantai.nama)}.
      Ambang kemiripan adalah usulan tim, belum disahkan.</p>
  </section>`;
  const vs = $('#vSemua');
  if (vs) vs.onclick = () => { semuaAntrean = !semuaAntrean; layar_validasi(); };

  for (const b of document.querySelectorAll('[data-putus]')) b.onclick = async () => {
    b.disabled = true;
    try { await api('putusValidasi', b.dataset.v, 'cocok'); toast('Putusan tersimpan'); layar_validasi(); }
    catch (e) { toast(e.message, true); b.disabled = false; }
  };
  for (const b of document.querySelectorAll('[data-tolak]')) b.onclick = () => sheetAlasan(b.dataset.tolak, b.dataset.nama, d.alasanTersedia);
  for (const b of document.querySelectorAll('[data-p]')) b.onclick = (ev) => { ev.preventDefault(); kartuPelaku(b.dataset.p); };
  for (const b of document.querySelectorAll('[data-foto-p]')) b.onclick = () => lihatFoto(b.dataset.fotoP);
}

function lampuKunjungan(k) {
  if (!k.total) return 'tunggu';
  const p = (k.sudah / k.total) * 100;
  return p >= 60 ? 'hijau' : p >= 30 ? 'kuning' : 'merah';
}

/* Putusan "tidak cocok" wajib disertai alasan — permintaan RO: "tinggal pilih alasannya". */
function sheetAlasan(idValidasi, nama, alasan) {
  const { isi, tutup } = sheet('Alasan tidak cocok', `
    <p class="ket">Usaha: <b>${E(nama)}</b>. Pilih satu alasan; alasan ini terbaca oleh kantor lain yang menggarapnya.</p>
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
