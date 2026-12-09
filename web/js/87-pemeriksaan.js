/* Revisi mentoring 17 Nov 2026 (Pak Teguh dan Mas Dio): untuk setiap calon nasabah harus terbaca
   siapa mengerjakan, siapa mengawasi, dan siapa memutus. Berkas ini memuat layar:
     Rekap cabang     Pimpinan Cabang: unit mana yang belum membagi tugas, petugas mana yang tertinggal
     Pemeriksaan      pemutus memeriksa silang penilaian layak; tim di atas memverifikasi klaim potensi
     Kinerja petugas  rasio per petugas dibanding rekan seunit, dengan tanda janggal
     Akun petugas     nonaktif, masa berlaku, mutasi
   JARI tetap di luar sistem inti BRI: alat pelaporan dan pemantauan. */
'use strict';

/* ---------- Kinerja per petugas (dipakai Rekap unit, Rekap cabang, dan layar Kinerja) ---------- */
function tabelKinerja(baris) {
  if (!baris.length) return '<div class="empty">Belum ada petugas yang memegang calon nasabah.</div>';
  const p = (x) => x === null || x === undefined ? '—' : angka(Math.round(x)) + '%';
  return `<div class="tbl"><table class="tabel-kinerja">
    <thead><tr><th>Petugas</th><th class="r">Didatangi</th><th class="r">Hari sampai datang</th><th class="r">Dinilai layak</th>
      <th class="r">Diubah pemutus</th><th class="r">Bertitik GPS</th></tr></thead>
    <tbody>${baris.map(b => `<tr class="${b.tanda.length ? 'janggal' : ''}">
      <td><b>${E(b.petugas)}</b><span class="sub">${E(nm(b.kelompok || ''))} · ${angka(b.ditugaskan)} tugas · potensi ${rpS(b.rp)}</span>
        ${b.tanda.map(t => `<span class="tanda">${E(t)}</span>`).join('')}</td>
      <td class="r">${angka(b.sudah)}<span class="sub">${p(b.porsiKunjungan)}</span></td>
      <td class="r">${b.rataHari === null ? '—' : angka(b.rataHari) + ' hari'}</td>
      <td class="r">${p(b.porsiLayak)}<span class="sub">rekan ${p(b.porsiLayakRekan)}</span></td>
      <td class="r">${p(b.porsiDiubah)}<span class="sub">${angka(b.diubah)} dari ${angka(b.diputus)}</span></td>
      <td class="r">${p(b.porsiGps)}</td></tr>`).join('')}</tbody></table></div>
    <p class="sumber">Tanda janggal hanya petunjuk untuk diperiksa, bukan penilaian kinerja. Perbandingan selalu dengan rekan di unit atau cabang yang sama.</p>`;
}

async function layar_kinerja() {
  const d = await api('kinerja');
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Kinerja petugas</h1>
    ${caraBaca('kinerja', [
      'Satu baris per petugas yang memegang calon nasabah: berapa yang sudah didatangi, berapa hari sampai didatangi, berapa persen dinilai layak, dan berapa yang penilaiannya diubah pemutus.',
      'Persen layak dibandingkan dengan rekan di unit atau cabang yang sama, supaya petugas di wilayah sulit tidak dirugikan.',
      'Baris bertanda perlu diperiksa, misalnya petugas yang hampir selalu menilai tidak layak padahal rekannya tidak.',
    ])}
    ${kepala(d)}
    ${tabelKinerja(d.baris)}
  </section>`;
}

/* ---------- Rekap cabang ---------- */
async function layar_cabang() {
  const d = await api('rekapCabang');
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Rekap ${E(d.cabang || 'cabang')}</h1>
    ${caraBaca('cabang', [
      'Kotak paling atas: semua kios dan usaha paling bawah di cabang Anda dalam tiga kelompok yang tidak saling beririsan, dengan potensi CASA dan pinjamannya.',
      'Tabel: satu baris per unit, ditambah kios dan toko yang dipegang cabang sendiri. Kolomnya sama dengan tiga kelompok itu; terlambat adalah bagian dari kolom tengah.',
      'Kios dan toko Anda tugaskan dari Kunjungan cabang: ke RM Cabang, atau diserahkan ke unit supaya Kepala Unit menunjuk Mantri.',
    ])}
    <div id="cbResume"></div>
    ${kepala(d)}
    <div class="tbl"><table>
      <thead><tr><th>Unit / bagian</th><th class="r">Belum ada petugas</th><th class="r">Ada petugas, belum didatangi</th>
        <th class="r">Terlambat</th><th class="r">Sudah didatangi</th><th class="r">Calon nasabah</th><th class="r">Menunggu putusan</th>
        <th class="r">Potensi CASA</th><th class="r">Potensi pinjaman</th></tr></thead>
      <tbody>${d.baris.map(b => `<tr>
        <td><b>${E(b.kantor)}</b>${b.keUnit ? `<span class="sub">${angka(b.keUnit)} kios diserahkan cabang, menunggu Kepala Unit</span>` : ''}</td>
        <td class="r">${b.tanpa ? `<b style="color:var(--bad)">${angka(b.tanpa)}</b>` : '0'}</td>
        <td class="r">${angka(b.tugas)}</td>
        <td class="r">${b.lewat ? `<b style="color:var(--bad)">${angka(b.lewat)}</b>` : '0'}</td>
        <td class="r">${angka(b.sudah)}</td><td class="r">${angka(b.calon)}</td>
        <td class="r">${angka(b.menunggu)}</td><td class="r">${rpM(b.casa)}</td><td class="r">${rpM(b.pinjaman)}</td></tr>`).join('')}</tbody></table></div>
    <h3>Penilaian per petugas <span class="sisa">dibanding rekan seunit atau secabang</span></h3>
    ${tabelKinerja(d.petugas)}
  </section>`;
  blokResume($('#cbResume'));
}

/* ---------- Pemeriksaan: pemeriksaan silang dan verifikasi potensi ---------- */
let tabPeriksa = null;
async function layar_pemeriksaan() {
  const d = await api('pemeriksaan');
  const tabs = [
    ...(d.bolehPutus ? [['antrean', 'Menunggu putusan', d.antrean.length], ['cek', 'Diminta cek ulang', d.cekUlang.length], ['selesai', 'Sudah diputus', d.selesai.length]] : []),
    ...(d.bolehVerifikasi ? [['verifikasi', 'Verifikasi potensi', d.verifikasi.length]] : []),
  ];
  if (!tabs.some(t => t[0] === tabPeriksa)) tabPeriksa = tabs[0][0];
  const barisNilai = (x) => `<button class="kj" data-periksa="${E(x.id)}">
    <span class="kj-isi"><b>${E(x.nama)}</b>
      <span class="kj-sub">${E(x.jenis || '')} · ${E(x.rantaiNama)} · ${E(String(x.wilayah).replace(/^Kabupaten /, 'Kab. '))}${x.kecamatan ? ' · ' + E(x.kecamatan) : ''}</span>
      <span class="kj-alasan">Dinilai ${x.layak ? 'layak' : 'tidak layak'} oleh ${E(x.oleh)}${x.alasan ? ': ' + E(x.alasan) : ''}</span>
      ${x.catatan ? `<span class="kj-cek">${x.status === 'cek_ulang' ? 'Pertanyaan Anda' : 'Catatan'}: ${E(x.catatan)}</span>` : ''}</span>
    <span class="kj-st">${x.status === 'menunggu' ? '<span class="bdg w">menunggu</span>' : x.status === 'cek_ulang' ? '<span class="bdg n">cek ulang</span>'
      : x.status === 'diubah' ? '<span class="bdg b">diubah</span>' : '<span class="bdg g">disahkan</span>'}</span></button>`;
  const barisKlaim = (x) => `<button class="kj" data-periksa="${E(x.id)}">
    <span class="kj-isi"><b>${E(x.nama)}</b>
      <span class="kj-sub">${E(x.jenis || '')} · ${E(x.rantaiNama)} · ${E(String(x.wilayah).replace(/^Kabupaten /, 'Kab. '))} · diusulkan ${E(x.oleh || '')}</span>
      <span class="kj-alasan">Klaim ${rpS(x.klaim)} per bulan · usaha sejenis ${rpS(x.tengah)}${x.kali ? ` · ${angka(x.kali, 1)} kali` : ''}</span></span>
    <span class="kj-st">${x.janggal ? '<span class="bdg b">janggal</span>' : '<span class="bdg n">klaim</span>'}</span></button>`;
  const isi = { antrean: d.antrean, cek: d.cekUlang, selesai: d.selesai, verifikasi: d.verifikasi }[tabPeriksa] || [];
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Pemeriksaan</h1>
    ${caraBaca('pemeriksaan', [
      'Penilaian layak atau tidak dari petugas menunggu Anda periksa. Buka satu nama untuk melihat semua sumbernya berdampingan: daftar anchor, kunjungan dan fotonya, pencocokan, telat bayar, potensi, dan kebiasaan petugasnya.',
      'Lalu pilih: sahkan, minta cek ulang (pertanyaan Anda muncul di daftar petugas), atau ubah penilaiannya dengan alasan.',
      'Klaim potensi dari lapangan diverifikasi dulu sebelum ikut dijumlahkan. Yang lebih dari tiga kali usaha sejenis ditandai janggal.',
    ])}
    ${kepala(d)}
    <div class="seg-tab">${tabs.map(([k, l, n]) => `<button data-tp="${k}" class="${tabPeriksa === k ? 'on' : ''}">${l} <b>${n}</b></button>`).join('')}</div>
    <div class="kj-daftar">${isi.length ? isi.map(tabPeriksa === 'verifikasi' ? barisKlaim : barisNilai).join('')
      : '<div class="empty">Tidak ada yang perlu diperiksa di sini.</div>'}</div>
  </section>`;
  for (const b of document.querySelectorAll('[data-tp]')) b.onclick = () => { tabPeriksa = b.dataset.tp; layar_pemeriksaan(); };
  for (const b of document.querySelectorAll('[data-periksa]')) b.onclick = () => lembarPeriksa(b.dataset.periksa, layar_pemeriksaan);
}

/* Lembar periksa: "Jangan hanya percaya pada satu sumber." */
async function lembarPeriksa(id, setelah) {
  const { isi, tutup } = sheet('Lembar periksa', '<div class="empty">Memuat…</div>');
  let d;
  try { d = await api('lembarPeriksa', id); } catch (e) { isi.innerHTML = `<div class="empty">${E(e.message)}</div>`; return; }
  const hari = (t) => t ? tanggalID(t) : '—';
  const sumber = (judul, isiHtml, nada = '') => `<div class="lp-sumber ${nada}"><small>${E(judul)}</small><div>${isiHtml}</div></div>`;
  const n = d.penilaian, k = d.kunjungan, v = d.pencocokan, pot = d.potensi, rp = d.riwayatPetugas;
  isi.innerHTML = `
    <div class="lk-sub"><b>${E(d.nama)}</b> · ${E(d.jenis)} · ${E(d.rantaiNama)} · ${E(d.alamat || d.wilayah)}</div>
    ${tigaNama(d.tanggungJawab)}
    <div class="lp-grid">
      ${sumber('Penilaian petugas', n ? `<b>${n.layak ? 'Layak' : 'Tidak layak'}</b>${n.alasan ? ` · ${E(n.alasan)}` : ''}<br>oleh ${E(n.oleh)}, ${hari(n.waktu)}
        ${n.layakAwal !== null ? `<br><span class="sub">Penilaian awal petugas: ${n.layakAwal ? 'layak' : 'tidak layak'}</span>` : ''}` : 'Belum dinilai', n && !n.layak ? 'perhatian' : '')}
      ${sumber('Daftar anchor', d.daftarAnchor.ada ? `Ada sebagai <b>${E(d.daftarAnchor.sebagai || '')}</b>${d.daftarAnchor.sejak ? ' sejak ' + hari(d.daftarAnchor.sejak) : ''}`
        : `<b>Tidak ada</b> di daftar anchor (${E(d.daftarAnchor.asal)})`, d.daftarAnchor.ada ? '' : 'perhatian')}
      ${sumber('Kunjungan', k.sudah ? `Didatangi${k.tanggal ? ' ' + hari(k.tanggal) : ''}${k.petugas ? ' oleh ' + E(k.petugas) : ''}<br>Titik: ${k.lokasi === 'gps' ? 'ditandai GPS' : 'masih perkiraan'}
        ${k.adaFoto ? '<br><button class="tautan" type="button" data-foto-periksa>Lihat foto bukti</button>' : '<br><span class="sub">tanpa foto</span>'}` : 'Belum didatangi',
        k.sudah && k.lokasi !== 'gps' ? 'perhatian' : '')}
      ${sumber('Pencocokan', v ? `<b>${v.hasil === 'cocok' ? 'Cocok' : v.hasil === 'tidak_cocok' ? 'Tidak cocok' : 'Perlu ditinjau'}</b>${v.alasan ? ' · ' + E(v.alasan) : ''}
        <br><span class="sub">${E(v.klaim || '')}${v.oleh ? ' · diputus ' + E(v.oleh) : ''}</span>` : 'Belum ada pengakuan yang dicocokkan')}
      ${sumber('Telat bayar', d.telatBayar.length ? d.telatBayar.map(b => `${E(b.periode)}: <b>${b.hari ? angka(b.hari) + ' hari' : 'tepat waktu'}</b>`).join('<br>')
        : 'Tidak ada pinjaman tercatat', d.telatBayar[0]?.hari > 30 ? 'bahaya' : d.telatBayar[0]?.hari > 0 ? 'perhatian' : '')}
      ${sumber('Potensi', pot.asal === 'klaim' ? `Klaim <b>${rpS(pot.klaim)}</b> per bulan<br><span class="sub">usaha sejenis ${rpS(pot.tengah)}</span>`
        : `<b>${rpS(pot.nilai)}</b> per bulan · ${pot.frekuensi ? angka(pot.frekuensi) + ' kali belanja' : ''}<br><span class="sub">${pot.asal === 'terverifikasi' ? 'diverifikasi ' + E(pot.oleh || '') : 'dari daftar anchor'}</span>`,
        pot.asal === 'klaim' && pot.tengah && pot.klaim > 3 * pot.tengah ? 'bahaya' : '')}
      ${sumber('Kebiasaan petugas', rp ? `Menilai layak ${rp.porsiLayak === null ? '—' : angka(Math.round(rp.porsiLayak)) + '%'} · rekan ${rp.porsiLayakRekan === null ? '—' : angka(Math.round(rp.porsiLayakRekan)) + '%'}
        <br><span class="sub">${angka(rp.dinilai)} dinilai · ${angka(rp.diubah)} diubah pemutus</span>${rp.tanda.map(t => `<br><span class="tanda">${E(t)}</span>`).join('')}`
        : 'Belum ada riwayat', rp && rp.tanda.length ? 'perhatian' : '')}
    </div>
    <div id="lpFoto"></div>
    ${d.bolehPutus ? `<div class="lp-aksi">
      <label class="lb" for="lpCatatan">Catatan untuk petugas</label>
      <textarea id="lpCatatan" rows="2" placeholder="Wajib untuk minta cek ulang atau mengubah penilaian"></textarea>
      ${n && n.layak ? `<label class="lb">Bila diubah menjadi tidak layak, alasannya</label>
        <select id="lpAlasan">${d.alasanTidakLayak.map(a => `<option>${E(a)}</option>`).join('')}</select>` : ''}
      <div class="tb-aksi">
        <button class="btn pri" data-aksi="sahkan">Sahkan</button>
        <button class="btn sec" data-aksi="cek_ulang">Minta cek ulang</button>
        <button class="btn sec" data-aksi="ubah">Ubah jadi ${n && n.layak ? 'tidak layak' : 'layak'}</button>
      </div></div>` : ''}
    ${d.bolehVerifikasi ? `<div class="lp-aksi">
      <label class="lb" for="vpNilai">Belanja ke anchor per bulan yang terverifikasi (Rp)</label>
      <input type="text" id="vpNilai" inputmode="numeric" placeholder="mis. 25.000.000">
      <label class="lb" for="vpDasar">Dasar verifikasi</label>
      <textarea id="vpDasar" rows="2" placeholder="mis. dicek ke daftar penebusan anchor bulan lalu"></textarea>
      <button class="btn pri" id="vpSimpan" style="margin-top:10px">Simpan verifikasi</button></div>` : ''}`;
  const foto = isi.querySelector('[data-foto-periksa]');
  if (foto) foto.onclick = () => lihatFoto(id, isi.querySelector('#lpFoto'));
  for (const b of isi.querySelectorAll('[data-aksi]')) b.onclick = async () => {
    b.disabled = true;
    try {
      await api('putusPenilaian', id, b.dataset.aksi, { catatan: isi.querySelector('#lpCatatan').value, alasan: isi.querySelector('#lpAlasan')?.value });
      toast(b.dataset.aksi === 'sahkan' ? 'Penilaian disahkan' : b.dataset.aksi === 'cek_ulang' ? 'Permintaan cek ulang terkirim ke petugas' : 'Penilaian diubah');
      tutup(); if (setelah) await setelah();
    } catch (e) { toast(e.message, true); b.disabled = false; }
  };
  const vp = isi.querySelector('#vpSimpan');
  if (vp) vp.onclick = async () => {
    vp.disabled = true;
    try {
      await api('verifikasiPotensi', id, isi.querySelector('#vpNilai').value, isi.querySelector('#vpDasar').value);
      toast('Potensi terverifikasi'); tutup(); if (setelah) await setelah();
    } catch (e) { toast(e.message, true); vp.disabled = false; }
  };
}

/* ---------- Akun petugas ---------- */
let saringAkun = 'semua';
async function layar_akun() {
  const d = await api('daftarAkun');
  const label = { aktif: ['g', 'aktif'], 'akan habis': ['w', 'akan habis'], habis: ['b', 'habis'], nonaktif: ['n', 'nonaktif'] };
  const tampil = saringAkun === 'semua' ? d.akun : d.akun.filter(a => saringAkun === 'perlu' ? ['akan habis', 'habis'].includes(a.status) : a.status === 'nonaktif');
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Akun petugas</h1>
    ${caraBaca('akun', [
      `Akun petugas berlaku ${d.masaBerlaku} hari. Sebelum habis, perpanjang bila orangnya masih bertugas; tanpa perpanjangan, akun berhenti sendiri.`,
      'Nonaktifkan segera bila petugas pindah tugas atau berhenti. Sesi di HP-nya langsung berakhir, dan tugas yang belum didatangi kembali ke unit tanpa petugas.',
      'Mutasi memindah petugas ke unit lain; tugas lamanya juga dikembalikan supaya tidak menggantung.',
    ])}
    ${kepala(d)}
    <div class="seg-tab">${[['semua', 'Semua'], ['perlu', 'Perlu diperpanjang'], ['nonaktif', 'Nonaktif']].map(([k, l]) =>
      `<button data-sa="${k}" class="${saringAkun === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="tbl"><table class="tabel-akun">
      <thead><tr><th>Petugas</th><th>Status</th><th>Berlaku sampai</th><th>Terakhir masuk</th><th></th></tr></thead>
      <tbody>${tampil.map(a => `<tr>
        <td><b>${E(a.nama)}</b><span class="sub">${E(a.namaPeran)} · ${E(a.unit || a.cabang || '')}</span></td>
        <td><span class="bdg ${label[a.status][0]}">${label[a.status][1]}</span>${a.alasanNonaktif ? `<span class="sub">${E(a.alasanNonaktif)}</span>` : ''}</td>
        <td>${a.berlakuSampai ? tanggalID(a.berlakuSampai) : '—'}${a.status === 'akan habis' ? `<span class="sub">${a.sisaHari} hari lagi</span>` : ''}</td>
        <td>${a.terakhirMasuk ? tanggalID(a.terakhirMasuk) : 'belum pernah'}</td>
        <td class="r">${a.status === 'nonaktif' ? `<button class="btn sec sm" data-ak="aktifkan" data-id="${E(a.id)}">Aktifkan</button>`
          : `<button class="btn sec sm" data-ak="perpanjang" data-id="${E(a.id)}">Perpanjang</button>
             ${['MANTRI', 'KEPALA_UNIT'].includes(a.peran) ? `<button class="btn sec sm" data-ak="mutasi" data-id="${E(a.id)}">Mutasi</button>` : ''}
             <button class="btn merah sm" data-ak="nonaktif" data-id="${E(a.id)}">Nonaktifkan</button>`}</td></tr>`).join('')}</tbody></table></div>
  </section>`;
  for (const b of document.querySelectorAll('[data-sa]')) b.onclick = () => { saringAkun = b.dataset.sa; layar_akun(); };
  for (const b of document.querySelectorAll('[data-ak]')) b.onclick = () => aksiAkun(d, d.akun.find(a => a.id === b.dataset.id), b.dataset.ak);
}
function aksiAkun(d, a, aksi) {
  if (aksi === 'aktifkan' || aksi === 'perpanjang') return kirimAksiAkun(a, aksi, {});
  const { isi, tutup } = sheet(aksi === 'nonaktif' ? 'Nonaktifkan akun' : 'Mutasi petugas', '');
  isi.innerHTML = aksi === 'nonaktif'
    ? `<p class="ket"><b>${E(a.nama)}</b> tidak bisa masuk lagi, sesinya di HP langsung berakhir, dan tugas yang belum didatangi kembali ke unit tanpa petugas.</p>
       <label class="lb" for="akAlasan">Alasan</label>
       <div class="hk-alasan">${['pindah tugas', 'berhenti bekerja', 'cuti panjang'].map(x => `<button type="button" class="chip" data-x="${x}">${x}</button>`).join('')}</div>
       <input type="text" id="akAlasan" placeholder="atau tulis alasannya">
       <button class="btn merah" id="akKirim" style="margin-top:12px">Nonaktifkan</button>`
    : `<p class="ket"><b>${E(a.nama)}</b> dipindah dari ${E(a.unit)}. Tugas lamanya yang belum didatangi kembali ke unit asal tanpa petugas.</p>
       <label class="lb" for="akUnit">Unit tujuan</label>
       <select id="akUnit">${d.units.filter(x => x.nama_unit !== a.unit).map(x => `<option value="${E(x.nama_unit)}">${E(x.nama_unit)} · ${E(x.kantor_cabang)}</option>`).join('')}</select>
       <button class="btn pri" id="akKirim" style="margin-top:12px">Pindahkan</button>`;
  for (const c of isi.querySelectorAll('[data-x]')) c.onclick = () => { isi.querySelector('#akAlasan').value = c.dataset.x; };
  isi.querySelector('#akKirim').onclick = async () => {
    const ok = await kirimAksiAkun(a, aksi, aksi === 'nonaktif' ? { alasan: isi.querySelector('#akAlasan').value } : { unit: isi.querySelector('#akUnit').value });
    if (ok) tutup();
  };
}
async function kirimAksiAkun(a, aksi, isian) {
  try {
    const h = await api('ubahAkun', a.id, aksi, isian);
    toast(aksi === 'nonaktif' ? `Akun ${a.nama} dinonaktifkan${h.tugasDikembalikan ? `, ${h.tugasDikembalikan} tugas dikembalikan` : ''}`
      : aksi === 'mutasi' ? `${a.nama} dipindah${h.tugasDikembalikan ? `, ${h.tugasDikembalikan} tugas dikembalikan` : ''}`
      : `Berlaku sampai ${tanggalID(h.berlakuSampai)}`);
    await layar_akun();
    return true;
  } catch (e) { toast(e.message, true); return false; }
}

/* ---------- Wilayah kerja (Admin, di layar Tambah data) ---------- */
async function gambarWilayahKerja(wadah) {
  const d = await api('wilayahKerja');
  let cari = '';
  const gambar = () => {
    const tampil = d.wilayah.filter(w => !cari || (w.kecamatan + ' ' + w.kabupaten_kota + ' ' + w.nama_unit).toLowerCase().includes(cari)).slice(0, 40);
    wadah.querySelector('#wkDaftar').innerHTML = tampil.length ? `<div class="tbl"><table>
      <thead><tr><th>Kecamatan</th><th>Unit pemilik</th><th class="r">Calon nasabah</th><th>Pindahkan ke</th></tr></thead>
      <tbody>${tampil.map((w, i) => `<tr>
        <td><b>${E(w.kecamatan || '(seluruh kabupaten)')}</b><span class="sub">${E(w.kabupaten_kota.replace(/^Kabupaten /, 'Kab. '))}</span></td>
        <td>${E(w.nama_unit)}<span class="sub">${E(w.kantor_cabang)}</span></td><td class="r">${angka(w.calon)}</td>
        <td><div class="tb-baris"><select data-wk="${i}">${d.units.filter(x => x.kabupaten_kota === w.kabupaten_kota && x.nama_unit !== w.nama_unit)
          .map(x => `<option>${E(x.nama_unit)}</option>`).join('') || '<option value="">tidak ada unit lain di kabupaten ini</option>'}</select>
          <button class="btn sec sm" data-wkp="${i}">Pindahkan</button></div></td></tr>`).join('')}</tbody></table></div>
      ${d.wilayah.length > tampil.length ? `<p class="sumber">Menampilkan ${tampil.length} dari ${angka(d.wilayah.length)}. Ketik nama kecamatan atau unit untuk mencari.</p>` : ''}`
      : '<div class="empty">Tidak ada yang cocok.</div>';
    for (const b of wadah.querySelectorAll('[data-wkp]')) b.onclick = async () => {
      const w = tampil[+b.dataset.wkp], tujuan = wadah.querySelector(`[data-wk="${b.dataset.wkp}"]`).value;
      if (!tujuan) return toast('Tidak ada unit lain di kabupaten ini', true);
      b.disabled = true;
      try {
        const h = await api('pindahWilayah', w.kabupaten_kota, w.kecamatan, tujuan);
        toast(`${w.kecamatan || w.kabupaten_kota} pindah ke ${h.unit}, ${h.dipindah} calon nasabah ikut pindah`);
        await gambarWilayahKerja(wadah);
      } catch (e) { toast(e.message, true); b.disabled = false; }
    };
  };
  wadah.innerHTML = `<h2>Wilayah kerja</h2>
    <p class="sumber">Satu kecamatan dimiliki satu unit, supaya dua unit tidak sama-sama mengambil atau sama-sama menghindari. Memindah kecamatan memindah semua calon nasabahnya; tugas yang belum didatangi kembali tanpa petugas.</p>
    <input type="text" id="wkCari" placeholder="Cari kecamatan, kabupaten, atau unit">
    <div id="wkDaftar" style="margin-top:10px"></div>`;
  wadah.querySelector('#wkCari').oninput = (e) => { cari = e.target.value.trim().toLowerCase(); gambar(); };
  gambar();
}
