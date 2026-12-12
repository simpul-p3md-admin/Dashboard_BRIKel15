/* Layar pelaksana lapangan: Mantri dan Kepala Unit.

   Hasil audit 16 Nov 2026: Mantri disuguhi hampir semua hal (indeks risiko, pohon 100 nama,
   pemilih rantai) padahal pertanyaannya cuma satu: siapa yang saya datangi hari ini, dan apa
   yang saya catat sesudahnya. Jadi layar ini:
     - satu daftar dari SEMUA perusahaan induk di unitnya, tanpa perlu memilih rantai;
     - alasan didahulukan ditulis dengan kata, bukan angka skor;
     - ketuk nama, langsung tombol isi hasil di bagian paling atas. */
'use strict';

let saringKunjungan = 'belum';
let tampilSemuaKunjungan = false;

async function daftarAlasan() {
  if (!S.alasanTidakCocok) { const i = await api('istilah'); S.alasanTidakCocok = i.alasanTidakCocok; S.alasanTidakLayak = i.alasanTidakLayak; }
  return S.alasanTidakCocok;
}
/* Pilihan alasan beserta "Lainnya" yang membuka isian bebas (mentoring 17 Nov 2026). */
const LAINNYA = 'Lainnya';
const pilihanAlasan = (daftar, kini, atribut, teksLain) => `<div class="hk-alasan">${[...daftar, LAINNYA].map(a =>
  `<button type="button" class="chip${kini === a ? ' on' : ''}" ${atribut}="${E(a)}">${E(a)}</button>`).join('')}</div>
  ${kini === LAINNYA ? `<input type="text" class="hk-lain" ${atribut}-lain placeholder="Tulis alasannya, minimal satu kalimat pendek" value="${E(teksLain || '')}">` : ''}`;
const alasanKirim = (pilih, lain) => pilih === LAINNYA ? 'Lainnya: ' + String(lain || '').trim() : pilih;
const alasanAwal = (a) => a && /^Lainnya: /.test(a) ? [LAINNYA, a.replace(/^Lainnya: /, '')] : [a || null, ''];

const chipHasil = (x) => x.hasil === 'cocok' ? '<span class="bdg g">cocok</span>'
  : x.hasil === 'tidak_cocok' ? '<span class="bdg b">tidak cocok</span>'
  : x.hasil === 'perlu_ditinjau' ? '<span class="bdg w">perlu ditinjau</span>'
  : x.sudah ? '<span class="bdg g">sudah didatangi</span>'
  : x.penutupan && x.penutupan.status === 'menunggu' ? '<span class="bdg w">usul tutup</span>'
  : x.lewat ? '<span class="bdg b">terlambat dikunjungi</span>' : '<span class="bdg n">belum</span>';

/* Blok isi hasil kunjungan. Dipakai di lembar kunjungan (Mantri) dan di kartu calon nasabah.
   bolehHasil: peran boleh mencatat cocok / tidak cocok (hak akses Validasi penuh). */
async function blokHasil(wadah, x, { bolehHasil = true, setelah } = {}) {
  const alasan = await daftarAlasan();
  const [aCocok, lainCocok] = alasanAwal(x.alasanTidakCocok);
  const [aLayak, lainLayak] = alasanAwal(x.penilaian && !x.penilaian.layak ? x.penilaian.alasan : null);
  const st = { sudah: !!x.sudah, hasil: x.hasil === 'cocok' || x.hasil === 'tidak_cocok' ? x.hasil : null,
    alasan: aCocok, lainCocok, foto: null, memproses: false,
    layak: x.penilaian ? x.penilaian.layak : null, alasanLayak: aLayak, lainLayak };
  /* Penilaian layak atau tidak sesudah kunjungan, lalu diperiksa silang pemutus (mentoring 17 Nov 2026). */
  const blokLayak = (no) => !st.sudah || !bolehHasil ? '' : `
    <div class="hk-jd"><i>${no}</i> Layak dibiayai?</div>
    <div class="hk-pil">
      <button type="button" data-l="1" class="${st.layak === true ? 'on ok' : ''}">Layak</button>
      <button type="button" data-l="0" class="${st.layak === false ? 'on bad' : ''}">Tidak layak</button></div>
    ${st.layak === false ? `<div class="hk-jd"><i>${no + 1}</i> Alasan tidak layak</div>${pilihanAlasan(S.alasanTidakLayak || [], st.alasanLayak, 'data-al', st.lainLayak)}` : ''}
    ${x.penilaian ? `<p class="hk-catatan">${x.penilaian.status === 'menunggu' ? 'Menunggu diperiksa ' + E(nm(x.pemutus || 'pemutus'))
      : x.penilaian.status === 'disahkan' ? 'Sudah disahkan ' + E(nm(x.penilaian.pemutus || 'pemutus'))
      : x.penilaian.status === 'diubah' ? 'Diubah oleh ' + E(nm(x.penilaian.pemutus || 'pemutus')) : 'Diminta cek ulang'}. Menyimpan ulang mengirimnya lagi ke pemutus.</p>` : ''}`;
  /* Foto bukti wajib untuk setiap kunjungan baru (keputusan Rafi, 16 Nov 2026). Kunjungan lama di
     data contoh yang sudah "sudah" tanpa foto tetap bisa diubah, dengan ajakan menambah foto. */
  const wajibFoto = () => st.sudah && !x.sudah && !x.adaFoto && !st.foto;
  const blokFoto = (no) => {
    if (!st.sudah) return '';
    const isi = st.foto
      ? `<div class="hk-foto"><img src="${st.foto}" alt="Foto bukti"><div><b>Foto siap disimpan</b>
           <button type="button" class="btn sec sm" data-foto>Ganti foto</button></div></div>`
      : x.adaFoto
        ? `<div class="hk-foto"><div class="hk-foto-ada">✓</div><div><b>Foto bukti sudah tersimpan</b>
             <span><button type="button" class="tautan" data-lihat>Lihat foto</button> · <button type="button" class="tautan" data-foto>Ganti foto</button></span></div></div>
           <div class="hk-foto-tempat"></div>`
        : `<button type="button" class="btn hk-kamera" data-foto>${st.memproses ? 'Memproses foto…' : 'Ambil foto bukti'}</button>
           <p class="hk-catatan">${x.sudah ? 'Kunjungan ini belum punya foto. Tambahkan bila ada.' : 'Wajib. Foto tempat usaha atau papan namanya.'}
             Prototype: jangan memotret wajah orang atau dokumen.</p>`;
    return `<div class="hk-jd"><i>${no}</i> Foto bukti</div>${isi}
      <input type="file" accept="image/*" capture="environment" hidden data-berkas>`;
  };
  const gambar = () => {
    const noCocok = st.sudah ? 3 : 2;
    wadah.innerHTML = `<div class="hk">
      <div class="hk-jd"><i>1</i> Sudah didatangi?</div>
      <div class="hk-pil">
        <button type="button" data-s="0" class="${st.sudah ? '' : 'on'}">Belum</button>
        <button type="button" data-s="1" class="${st.sudah ? 'on ok' : ''}">Sudah</button></div>
      ${blokFoto(2)}
      ${bolehHasil ? `
      <div class="hk-jd${st.sudah ? '' : ' redup'}"><i>${noCocok}</i> Benar bagian jaringan ${E(x.rantaiNama || 'perusahaan induk')}?</div>
      <div class="hk-pil${st.sudah ? '' : ' mati'}">
        <button type="button" data-h="cocok" class="${st.hasil === 'cocok' ? 'on ok' : ''}" ${st.sudah ? '' : 'disabled'}>Ya, cocok</button>
        <button type="button" data-h="tidak_cocok" class="${st.hasil === 'tidak_cocok' ? 'on bad' : ''}" ${st.sudah ? '' : 'disabled'}>Tidak cocok</button></div>
      ${st.hasil === 'tidak_cocok' ? `<div class="hk-jd"><i>${noCocok + 1}</i> Alasannya</div>
        ${pilihanAlasan(alasan, st.alasan, 'data-a', st.lainCocok)}` : ''}` : ''}
      ${blokLayak(noCocok + (st.hasil === 'tidak_cocok' ? 2 : 1))}
      <button type="button" class="btn pri hk-simpan">Simpan</button>
    </div>`;
    const ketik = () => {
      const a = wadah.querySelector('[data-a-lain]'), l = wadah.querySelector('[data-al-lain]');
      if (a) st.lainCocok = a.value; if (l) st.lainLayak = l.value;
    };
    for (const b of wadah.querySelectorAll('[data-s]')) b.onclick = () => {
      ketik(); st.sudah = b.dataset.s === '1'; if (!st.sudah) { st.hasil = null; st.alasan = null; st.foto = null; st.layak = null; } gambar();
    };
    for (const b of wadah.querySelectorAll('[data-h]')) b.onclick = () => {
      ketik(); st.hasil = b.dataset.h; if (st.hasil === 'cocok') st.alasan = null; gambar();
    };
    for (const b of wadah.querySelectorAll('[data-a]')) b.onclick = () => { ketik(); st.alasan = b.dataset.a; gambar(); };
    for (const b of wadah.querySelectorAll('[data-l]')) b.onclick = () => { ketik(); st.layak = b.dataset.l === '1'; if (st.layak) st.alasanLayak = null; gambar(); };
    for (const b of wadah.querySelectorAll('[data-al]')) b.onclick = () => { ketik(); st.alasanLayak = b.dataset.al; gambar(); };
    const berkas = wadah.querySelector('[data-berkas]');
    for (const b of wadah.querySelectorAll('[data-foto]')) b.onclick = () => berkas && berkas.click();
    const lihat = wadah.querySelector('[data-lihat]');
    if (lihat) lihat.onclick = () => lihatFoto(x.id, wadah.querySelector('.hk-foto-tempat'));
    if (berkas) berkas.onchange = async () => {
      const f = berkas.files && berkas.files[0];
      if (!f) return;
      st.memproses = true; gambar();
      try { st.foto = await kecilkanFoto(f); }
      catch { toast('Foto tidak bisa dibaca. Coba ambil ulang.', true); }
      st.memproses = false; gambar();
    };
    wadah.querySelector('.hk-simpan').onclick = async (ev) => {
      ketik();
      if (wajibFoto()) return toast('Ambil foto bukti dulu', true);
      if (st.hasil === 'tidak_cocok' && !st.alasan) return toast('Pilih alasannya dulu', true);
      if (st.layak === false && !st.alasanLayak) return toast('Pilih alasan tidak layak dulu', true);
      if ((st.alasan === LAINNYA && st.hasil === 'tidak_cocok' && String(st.lainCocok || '').trim().length < 10)
        || (st.layak === false && st.alasanLayak === LAINNYA && String(st.lainLayak || '').trim().length < 10))
        return toast('Tulis alasan lainnya minimal satu kalimat pendek', true);
      ev.target.disabled = true;
      try {
        await api('isiHasilKunjungan', x.id, { sudah: st.sudah, ...(st.foto ? { foto: st.foto } : {}),
          ...(st.hasil ? { hasil: st.hasil, alasan: alasanKirim(st.alasan, st.lainCocok) } : {}),
          ...(st.sudah && st.layak !== null ? { layak: st.layak, alasanLayak: st.layak ? null : alasanKirim(st.alasanLayak, st.lainLayak) } : {}) });
        toast('Tersimpan');
        if (setelah) await setelah();
      } catch (e) { toast(e.message, true); ev.target.disabled = false; }
    };
  };
  gambar();
}

/* Mengecilkan foto di HP sebelum dikirim: sisi terpanjang 1280 px, JPEG. Menggambar ulang di
   kanvas sekaligus membuang data tambahan di berkas foto, termasuk lokasi. */
async function kecilkanFoto(berkas) {
  const url = URL.createObjectURL(berkas);
  try {
    const img = await new Promise((ok, gagal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = gagal; i.src = url; });
    for (const [maks, mutu] of [[1280, .72], [1024, .6], [800, .5]]) {
      const skala = Math.min(1, maks / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * skala); c.height = Math.round(img.naturalHeight * skala);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const hasil = c.toDataURL('image/jpeg', mutu);
      if (hasil.length < 650000) return hasil;
    }
    throw new Error('terlalu besar');
  } finally { URL.revokeObjectURL(url); }
}

/* Menampilkan foto bukti kunjungan. Hanya peran yang diizinkan; server menolak yang lain.
   Bila diberi wadah, foto tampil di dalam lembar yang sedang terbuka supaya isian tidak hilang. */
async function lihatFoto(id, wadah) {
  const isi = wadah || sheet('Foto bukti kunjungan', '').isi;
  isi.innerHTML = '<div class="empty">Memuat foto…</div>';
  try {
    const f = await api('fotoKunjungan', id);
    isi.innerHTML = `<img class="foto-penuh" src="${f.data}" alt="Foto bukti kunjungan">
      <p class="sumber">Diambil ${E(new Date(f.diambil).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }))} oleh ${E(f.oleh)}.</p>`;
  } catch (e) { isi.innerHTML = `<div class="empty">${E(e.message)}</div>`; }
}

/* Status usulan tutup di kartu (masukan Mantri, 12 Des 2026). */
function catatanTutup(x) {
  const t = x.penutupan;
  if (!t) return '';
  if (t.status === 'menunggu') return `<span class="kj-cek">Diusulkan tutup: ${E(t.alasan)} · menunggu ${E(x.pengesahTutup)}</span>`;
  return `<span class="kj-cek">Usul tutup ditolak ${E(nm(t.pemutus || x.pengesahTutup))}: ${E(t.catatanPemutus || '')}</span>`;
}

function barisKunjungan(x, i) {
  return `<button class="kj${x.sudah ? ' sudah' : ''}" data-k="${E(x.id)}">
    <span class="kj-no">${i + 1}</span>
    <span class="kj-isi">
      <b>${E(x.nama)}</b>
      <span class="kj-sub">${E(x.jenis)} · <em style="color:${warnaRantai(x.rantai)}">●</em> ${E(x.rantaiNama)} · ${E(x.wilayah.replace(/^Kabupaten /, 'Kab. '))}</span>
      ${x.cekUlang ? `<span class="kj-cek">Diminta cek ulang: ${E(x.cekUlang)}</span>` : ''}
      ${catatanTutup(x)}
      ${teksTempo(x) ? `<span class="kj-tempo${x.lewat ? ' lewat' : ''}">${E(teksTempo(x))}</span>` : ''}
      <span class="kj-alasan">${E(x.alasan)}${x.temuan ? ' · temuan lapangan' : ''}${x.penilaian ? (x.penilaian.layak ? ' · dinilai layak' : ' · dinilai tidak layak') : ''}${x.asalNilai === 'klaim' ? ' · potensi belum diverifikasi' : ''}${x.waspada ? ' · <b class="waspada">perlu hati-hati</b>' : ''}${!x.milikSaya && x.petugas ? ` · dipegang ${E(x.petugas.replace(' (contoh)', ''))}` : ''}${['KEPALA_UNIT', 'CABANG'].includes(S.saya.peran) && !x.petugas ? (x.keUnit && S.saya.peran === 'CABANG' ? ` · <b class="waspada">di ${E(x.keUnit)}, menunggu Kepala Unit</b>` : ` · <b class="waspada">belum ada petugas</b>${S.saya.peran === 'CABANG' && !x.bolehBagi ? ' (Kepala Unit yang menugaskan)' : ''}`) : ''}${x.sudah ? (x.adaFoto ? ' · ada foto bukti' : ' · <span style="color:var(--warn)">tanpa foto</span>') : ''}</span>
    </span>
    <span class="kj-st">${!x.petugas && x.bolehBagi ? '<span class="bdg b">Tugaskan</span>' : chipHasil(x)}</span>
  </button>`;
}

/* Potensi CASA dan pinjaman (mentoring 4, 9 Des 2026): rupiah, ditulis dalam juta supaya mudah
   diketik di HP. Boleh kosong. */
const jutaDari = (n) => n === null || n === undefined ? '' : String(Math.round(n / 1e5) / 10).replace('.', ',');
/* "2,5" dan "1.250" cara Indonesia; "2.5" juga diterima karena papan ketik HP sering hanya punya titik. */
const rupiahDariJuta = (t) => {
  let v = String(t || '').trim().replace(/\s/g, '');
  if (v === '') return null;
  v = v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(v) ? v.replace(/\./g, '') : v;
  return Math.round(Number(v) * 1e6);
};
function isianPotensi(x) {
  return `<div class="lk-pot">
    <div class="hk-jd">Perkiraan potensi <span class="sisa">boleh kosong</span></div>
    <div class="lk-pot-baris">
      <label>CASA (simpanan)<span><input type="text" inputmode="decimal" data-pot="casa" value="${E(jutaDari(x.potensiCasa))}" placeholder="0"> juta</span></label>
      <label>Pinjaman<span><input type="text" inputmode="decimal" data-pot="pinjaman" value="${E(jutaDari(x.potensiPinjaman))}" placeholder="0"> juta</span></label>
    </div></div>`;
}
const bacaPotensi = (w) => ({ casa: rupiahDariJuta(w.querySelector('[data-pot="casa"]')?.value),
  pinjaman: rupiahDariJuta(w.querySelector('[data-pot="pinjaman"]')?.value) });


function lembarKunjungan(x, setelah) {
  /* Petugas lapangan hanya mengisi tugasnya sendiri (mentoring 4). Dari peta wilayah ia bisa membuka
     usaha milik rekan atau yang belum ditugaskan; isiannya tidak ditampilkan. */
  if (['MANTRI', 'RM_CABANG'].includes(S.saya.peran) && !x.milikSaya) {
    const { isi } = sheet(x.nama, '');
    isi.innerHTML = `<div class="lk-sub">${E(x.jenis)} · ${E(x.rantaiNama)} · ${E(x.alamat || x.wilayah)}</div>
      <div class="info warn lk-kunci">${x.petugas ? `Usaha ini ditugaskan ke <b>${E(nm(x.petugas))}</b>.`
        : `Usaha ini belum ada petugasnya. ${x.lapisan === 'L2' ? 'Pimpinan Cabang' : 'Kepala Unit'} yang menugaskan.`}
        Isian kunjungan hanya untuk petugas yang ditugaskan.</div>
      ${x.lat ? tombolArah(x.lat, x.lng, x.lokasi) : ''}`;
    return;
  }
  if (gayaBank()) return wizardKunjungan(x, setelah);
  const { isi, tutup } = sheet(x.nama, '');
  const rp = (n) => n ? 'Rp' + angka(n) : '—';
  /* Yang membagi tugas (mentoring 4): Kepala Unit untuk usaha paling bawah dan kios yang diserahkan ke
     unitnya, Pimpinan Cabang untuk kios/toko (ke RM Cabang atau ke unit). Kotak tugaskan di paling atas. */
  const kaunitBoleh = !!x.bolehBagi && ((S.petugasUnit || []).length > 0 || (S.unitCabang || []).length > 0);
  const bolehPotensi = ['KEPALA_UNIT', 'CABANG'].includes(S.saya.peran) || x.milikSaya;
  isi.innerHTML = `
    <div class="lk-sub">${E(x.jenis)} · ${E(x.rantaiNama)} · ${E(x.alamat || x.wilayah)}</div>
    ${x.cekUlang ? `<div class="info warn" style="margin:8px 0">${E(nm(x.pemutus || 'Pemutus'))} meminta cek ulang: <b>${E(x.cekUlang)}</b></div>` : ''}
    <div id="lkPutusTutup"></div>
    ${garisTempo(x)}
    ${tigaNama({ pengerja: x.petugas, pengawas: x.pengawas, pemutus: x.pemutus })}
    ${kaunitBoleh ? '<div id="lkTugas"></div>' : ''}
    ${x.petugas ? '<div id="lkHasil"></div>'
      : `<div class="info warn lk-kunci">Isian kunjungan terkunci sampai ada petugasnya. ${x.keUnit ? `Kios ini sudah di ${E(x.keUnit)}; Kepala Unit yang menunjuk Mantri.` : 'Tugaskan dulu ke nama orang.'}</div>`}
    ${bolehPotensi ? `<div id="lkPot">${isianPotensi(x)}<button class="btn sec sm" type="button" data-simpan-pot>Simpan potensi</button></div>` : ''}
    ${x.lat ? tombolArah(x.lat, x.lng, x.lokasi) : ''}
    <div id="lkLokasi"></div>
    <div class="lk-kenapa"><b>Kenapa didahulukan</b><span>${E(x.alasan)}</span></div>
    ${x.waspada ? '<div class="info warn" style="margin-top:8px">Ada catatan dari tim Risk untuk usaha ini: perlu hati-hati.</div>' : ''}
    <details class="lk-rinci"><summary>Rincian usaha</summary>
      <div class="kv"><span class="k">Lama usaha</span><span class="v">${x.lamaUsaha ?? '—'} tahun</span></div>
      <div class="kv"><span class="k">Belanja ke ${E(x.rantaiNama)}</span><span class="v">${angka(x.frekuensi, 0)} kali sebulan · ${angka(x.volume, 1)} ${E(x.satuan || '')}</span></div>
      <div class="kv"><span class="k">Nilai belanja</span><span class="v">${x.asalNilai === 'klaim' ? `klaim ${rp(x.nilaiKlaimRp)} per bulan, belum diverifikasi` : rp(x.nilaiRp) + ' per bulan'}</span></div>
      <div class="kv"><span class="k">Petugas</span><span class="v">${E(x.petugas ? x.petugas.replace(' (contoh)', '') : 'belum ditugaskan')}</span></div>
      <button class="btn sec sm" id="lkKartu" style="margin-top:8px">Buka kartu lengkap</button>
    </details>
    ${x.milikSaya || x.bolehBagi ? '<button type="button" class="tautan lk-ubah" id="lkUbah">Pindah, tutup, atau datanya salah? Ubah data usaha</button>' : ''}`;
  const ubah = isi.querySelector('#lkUbah');
  if (ubah) ubah.onclick = () => { tutup(); lembarUbahData(x, setelah); };
  blokPutusTutup(isi.querySelector('#lkPutusTutup'), x, async () => { tutup(); if (setelah) await setelah(); });
  if (x.petugas) blokHasil(isi.querySelector('#lkHasil'), x, {
    bolehHasil: S.saya.akses.C === 'penuh',
    setelah: async () => { tutup(); if (setelah) await setelah(); },
  });
  const wPot = isi.querySelector('#lkPot');
  if (wPot) wPot.querySelector('[data-simpan-pot]').onclick = async (ev) => {
    const p = bacaPotensi(wPot);
    if ([p.casa, p.pinjaman].some(n => n !== null && !(n >= 0))) return toast('Tulis potensi sebagai angka, misalnya 25 atau 2,5', true);
    ev.target.disabled = true;
    try { await api('simpanPotensi', x.id, p.casa, p.pinjaman); toast('Potensi tersimpan'); x.potensiCasa = p.casa; x.potensiPinjaman = p.pinjaman; if (setelah) setelah().catch(() => {}); }
    catch (e) { toast(e.message, true); }
    ev.target.disabled = false;
  };
  isi.querySelector('#lkKartu').onclick = () => { tutup(); bukaPelakuLintas(x.id, x.rantai); };
  /* GPS saat di tempat menggantikan titik perkiraan (keputusan Rafi, 17 Nov 2026). */
  blokLokasi(isi.querySelector('#lkLokasi'), x);

  /* Kepala Unit membagi tugas langsung dari lembar ini (audit putaran 2). */
  const wTugas = isi.querySelector('#lkTugas');
  if (wTugas) {
    const kini = x.petugas || (x.keUnit ? 'unit:' + x.keUnit : '');
    const cabang = S.saya.peran === 'CABANG';
    wTugas.innerHTML = `<div class="lk-tugas">
      <label for="pilihPetugas">${x.petugas ? 'Ditugaskan ke' : 'Belum ada petugas. Tugaskan ke'}</label>
      <div class="lk-tugas-baris">
        <select id="pilihPetugas">
          ${kini ? '' : '<option value="" selected>Pilih…</option>'}
          <optgroup label="${cabang ? 'RM Cabang' : 'Mantri unit ini'}">
          ${(S.petugasUnit || []).map(n => `<option value="${E(n)}"${n === kini ? ' selected' : ''}>${E(n.replace(' (contoh)', ''))}</option>`).join('')}
          </optgroup>
          ${cabang && (S.unitCabang || []).length ? `<optgroup label="Serahkan ke unit (Kepala Unit menunjuk Mantri)">
          ${S.unitCabang.map(n => `<option value="unit:${E(n)}"${'unit:' + n === kini ? ' selected' : ''}>${E(n)}</option>`).join('')}</optgroup>` : ''}
        </select>
        <button class="btn sec" id="btnTugas">Tugaskan</button>
      </div>
      <label for="pilihTarget" class="lk-target-label">Kunjungi paling lambat <span class="sisa">kosongkan untuk ${S.tenggat || 10} hari sejak ditugaskan</span></label>
      <input type="date" id="pilihTarget" min="${hariIniLokal(0)}" max="${hariIniLokal(60)}" value="${x.targetPimpinan ? E(x.jatuhTempo) : ''}">
      </div>`;
    wTugas.querySelector('#btnTugas').onclick = async (ev) => {
      const n = wTugas.querySelector('#pilihPetugas').value;
      if (!n) return toast('Pilih petugasnya dulu', true);
      ev.target.disabled = true;
      try {
        await api('tugaskan', x.id, n, n.startsWith('unit:') ? '' : wTugas.querySelector('#pilihTarget').value);
        toast(n.startsWith('unit:') ? 'Diserahkan ke ' + n.slice(5) + '. Kepala Unit akan menunjuk Mantri.' : 'Ditugaskan ke ' + n.replace(' (contoh)', ''));
        tutup(); if (setelah) await setelah();
      } catch (e) { toast(e.message, true); ev.target.disabled = false; }
    };
  }
}

async function layar_kunjungan() {
  const d = await api('kunjunganSaya');
  S.petugasUnit = d.petugasUnit || null;
  S.unitCabang = d.unitCabang || null;
  S.tenggat = d.tenggat; S.alasanTutup = d.alasanTutup;
  const kaunit = S.saya.peran === 'KEPALA_UNIT';
  const cabang = S.saya.peran === 'CABANG';
  /* Tab untuk pimpinan mengikuti tiga kelompok Status calon nasabah (mentoring 4): belum ada petugas,
     ada petugas tetapi belum didatangi, sudah didatangi. Terlambat tetap ada sebagai saringan. */
  const pimpinan = kaunit || cabang;
  const kelompok = {
    cek: d.item.filter(x => x.cekUlang),
    usul: d.item.filter(x => x.penutupan && x.penutupan.status === 'menunggu' && x.bolehBagi),
    ditutup: d.ditutup || [],
    tanpa: d.item.filter(x => !x.sudah && !x.petugas),
    tugas: d.item.filter(x => !x.sudah && x.petugas),
    belum: d.item.filter(x => !x.sudah),
    lewat: d.item.filter(x => x.lewat),
    sudah: d.item.filter(x => x.sudah),
  };
  if (pimpinan && saringKunjungan === 'belum') saringKunjungan = kelompok.tanpa.length ? 'tanpa' : 'tugas';
  if (!pimpinan && ['tanpa', 'tugas'].includes(saringKunjungan)) saringKunjungan = 'belum';
  const daftar = kelompok[saringKunjungan] || kelompok.belum;
  const tampil = tampilSemuaKunjungan ? daftar : daftar.slice(0, 10);

  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">${kaunit ? 'Kunjungan unit' : cabang ? 'Kunjungan cabang' : 'Kunjungan saya'}</h1>
    ${caraBaca('kunjungan', [
      pimpinan ? 'Kotak paling atas membagi calon nasabah menjadi tiga kelompok yang tidak saling beririsan: belum ada petugas, ada petugas tetapi belum didatangi, dan sudah didatangi. Terlambat adalah bagian dari kelompok tengah.'
        : 'Ini daftar tugas kunjungan Anda, dari semua perusahaan induk.',
      'Yang paling atas paling perlu didatangi lebih dulu: yang diminta cek ulang pemutus, lalu yang sudah terlambat dikunjungi.',
      'Ketuk satu nama untuk mencatat: sudah didatangi, foto, benar jaringan anchor atau tidak, lalu layak dibiayai atau tidak.',
    ])}
    ${kaunit || cabang ? '<div id="kjResume"></div>' : ''}
    ${gayaBank() || pimpinan ? '' : kepala(d)}
    ${gayaBank() ? '' : `<button class="btn sec tm-tombol" id="kjTemuan">
      <svg class="i" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Tambah usaha temuan lapangan</button>`}

    <div class="seg-tab">
      ${[...(kelompok.cek.length ? [['cek', 'Diminta cek ulang']] : []),
        ...(pimpinan ? [['tanpa', 'Belum ada petugas'], ['tugas', 'Ada petugas, belum didatangi']] : [['belum', 'Belum didatangi']]),
        ['lewat', 'Terlambat'], ['sudah', 'Sudah didatangi'],
        ...(kelompok.usul.length ? [['usul', 'Usul ditutup']] : []), ...(kelompok.ditutup.length ? [['ditutup', 'Ditutup']] : [])].map(([k, l]) =>
        `<button data-sk="${k}" class="${saringKunjungan === k ? 'on' : ''}">${l} <b>${kelompok[k].length}</b></button>`).join('')}
    </div>

    <div class="kj-daftar">${tampil.length ? tampil.map(saringKunjungan === 'ditutup' ? barisDitutup : gayaBank() ? kartuKunjunganBank : barisKunjungan).join('')
      : '<div class="empty">Tidak ada calon nasabah di kelompok ini.</div>'}</div>
    ${daftar.length > 10 ? `<button class="btn sec" id="kjSemua" style="width:100%;margin-top:10px">
      ${tampilSemuaKunjungan ? 'Tampilkan 10 saja' : `Tampilkan semua (${daftar.length})`}</button>` : ''}
  </section>`;

  for (const b of document.querySelectorAll('[data-sk]')) b.onclick = () => { saringKunjungan = b.dataset.sk; tampilSemuaKunjungan = false; layar_kunjungan(); };
  if ($('#kjTemuan')) $('#kjTemuan').onclick = () => lembarTemuan(layar_kunjungan);
  blokResume($('#kjResume'));
  const bs = $('#kjSemua');
  if (bs) bs.onclick = () => { tampilSemuaKunjungan = !tampilSemuaKunjungan; layar_kunjungan(); };
  for (const b of document.querySelectorAll('[data-k]')) b.onclick = () => {
    const x = d.item.find(i => i.id === b.dataset.k);
    lembarKunjungan(x, layar_kunjungan);
  };
  for (const b of document.querySelectorAll('[data-buka-tutup]')) b.onclick = async () => {
    b.disabled = true;
    try { await api('bukaTutup', b.dataset.bukaTutup); toast('Dibuka lagi. Calon nasabah kembali ke daftar kunjungan.'); await layar_kunjungan(); }
    catch (e) { toast(e.message, true); b.disabled = false; }
  };
}

/* Yang sudah ditutup, untuk atasan yang bisa membukanya lagi. */
function barisDitutup(x) {
  return `<div class="kj kj-tutup">
    <span class="kj-isi"><b>${E(x.nama)}</b>
      <span class="kj-alasan">${E(x.alasan)}${x.catatan ? ' · ' + E(x.catatan) : ''}</span>
      <span class="kj-sub">Diusulkan ${E(nm(x.oleh))} · disahkan ${E(nm(x.pemutus))} ${E(tanggalID(x.waktu))}</span></span>
    <button type="button" class="btn sec sm" data-buka-tutup="${E(x.id)}">Buka lagi</button>
  </div>`;
}

const hariIniLokal = (n) => { const d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

/* Atasan memutus usulan tutup dari petugas, di lembar kunjungan. */
function blokPutusTutup(wadah, x, setelah) {
  if (!wadah || !x.bolehBagi || !x.penutupan || x.penutupan.status !== 'menunggu') return;
  const t = x.penutupan;
  wadah.innerHTML = `<div class="info warn lk-usul">
    <b>${E(nm(t.oleh))} mengusulkan tutup dari daftar kunjungan</b>
    <span>${E(t.alasan)}${t.catatan ? ' · ' + E(t.catatan) : ''}</span>
    <label for="lkCatTutup">Catatan untuk petugas <span class="sisa">wajib bila menolak</span></label>
    <input type="text" id="lkCatTutup" autocomplete="off" placeholder="mis. usahanya masih buka, coba datang sore">
    <div class="lk-usul-aksi"><button type="button" class="btn pri sm" data-sah="1">Sahkan tutup</button>
      <button type="button" class="btn sec sm" data-sah="0">Tolak</button></div></div>`;
  for (const b of wadah.querySelectorAll('[data-sah]')) b.onclick = async () => {
    const setuju = b.dataset.sah === '1';
    const cat = wadah.querySelector('#lkCatTutup').value;
    if (!setuju && cat.trim().length < 10) return toast('Tulis alasan menolak supaya petugas tahu langkah berikutnya', true);
    b.disabled = true;
    try {
      await api('putusTutup', x.id, setuju, cat);
      toast(setuju ? 'Disahkan. Calon nasabah keluar dari daftar kunjungan.' : 'Usulan ditolak. Tugas kembali berjalan.');
      if (setelah) await setelah();
    } catch (e) { toast(e.message, true); b.disabled = false; }
  };
}

/* Ubah data usaha dan usul tutup (masukan Mantri, 12 Des 2026). Pindah di dalam wilayah cukup ubah
   alamat; pindah ke luar wilayah, meninggal, atau tutup diusulkan keluar dari daftar. */
function lembarUbahData(x, setelah) {
  const { isi, tutup } = sheet('Ubah data usaha', '');
  const atasan = !!x.bolehBagi;
  const t = x.penutupan;
  const st = { alasan: null, lain: '' };
  const selesai = async () => { tutup(); if (setelah) await setelah(); };
  const gambar = () => {
    isi.innerHTML = `<div class="lk-sub">${E(x.nama)} · ${E(x.jenis)} · ${E(x.rantaiNama)}</div>
      <div class="hk-jd">Pindah alamat di wilayah ini, atau nama usahanya salah?</div>
      <label class="lk-lbl" for="ubAlamat">Alamat</label>
      <textarea id="ubAlamat" rows="2" autocomplete="off">${E(x.alamat || '')}</textarea>
      <label class="lk-lbl" for="ubNama">Nama usaha</label>
      <input type="text" id="ubNama" autocomplete="off" value="${E(x.nama)}">
      <button type="button" class="btn sec" id="ubSimpan">Simpan perubahan</button>
      <p class="hk-catatan">Titik di peta diubah dari lembar kunjungan: tandai dengan GPS atau tempel dari Google Maps.</p>

      <div class="hk-jd lk-jd-tutup">Tidak bisa dikunjungi lagi?</div>
      ${t && t.status === 'menunggu'
        ? `<div class="info warn">Sudah diusulkan tutup: <b>${E(t.alasan)}</b>. Menunggu ${E(x.pengesahTutup)}. Selama menunggu, usaha ini tidak dihitung terlambat.</div>
           <button type="button" class="btn sec" id="ubBatal">${atasan ? 'Buka lagi' : 'Batalkan usulan'}</button>`
        : `<p class="hk-catatan">${atasan ? 'Usaha ini langsung keluar dari daftar kunjungan dan peta wilayah. Bisa dibuka lagi dari tab Ditutup.'
            : `Usulan dikirim ke ${E(x.pengesahTutup)}. Selama menunggu, usaha ini tidak dihitung terlambat. Sesudah disahkan, keluar dari daftar kunjungan.`}</p>
           ${pilihanAlasan(S.alasanTutup || [], st.alasan, 'data-tt', st.lain)}
           <label class="lk-lbl" for="ubCatatan">Catatan <span class="sisa">boleh kosong</span></label>
           <input type="text" id="ubCatatan" autocomplete="off" placeholder="mis. pindah ke Bekasi sejak November">
           <button type="button" class="btn pri" id="ubTutup">${atasan ? 'Tutup dari daftar' : 'Usulkan tutup'}</button>`}`;
    isi.querySelector('#ubSimpan').onclick = async (ev) => {
      ev.target.disabled = true;
      try {
        const r = await api('ubahDataUsaha', x.id, { alamat: isi.querySelector('#ubAlamat').value, nama: isi.querySelector('#ubNama').value });
        toast(r.berubah ? 'Data usaha diperbarui' : 'Tidak ada yang berubah');
        if (r.berubah) await selesai(); else ev.target.disabled = false;
      } catch (e) { toast(e.message, true); ev.target.disabled = false; }
    };
    for (const b of isi.querySelectorAll('[data-tt]')) b.onclick = () => {
      const l = isi.querySelector('[data-tt-lain]'); if (l) st.lain = l.value;
      st.alasan = b.dataset.tt; gambar();
    };
    const batal = isi.querySelector('#ubBatal');
    if (batal) batal.onclick = async () => {
      batal.disabled = true;
      try { await api('bukaTutup', x.id); toast('Usulan tutup dibatalkan'); await selesai(); }
      catch (e) { toast(e.message, true); batal.disabled = false; }
    };
    const kirim = isi.querySelector('#ubTutup');
    if (kirim) kirim.onclick = async () => {
      const l = isi.querySelector('[data-tt-lain]'); if (l) st.lain = l.value;
      if (!st.alasan) return toast('Pilih alasannya dulu', true);
      if (st.alasan === LAINNYA && st.lain.trim().length < 10) return toast('Tulis alasan lainnya minimal satu kalimat pendek', true);
      kirim.disabled = true;
      try {
        const r = await api('usulTutup', x.id, { alasan: alasanKirim(st.alasan, st.lain), catatan: isi.querySelector('#ubCatatan').value });
        toast(r.status === 'disahkan' ? 'Ditutup dari daftar kunjungan' : 'Usulan terkirim ke ' + x.pengesahTutup);
        await selesai();
      } catch (e) { toast(e.message, true); kirim.disabled = false; }
    };
  };
  gambar();
}

async function layar_rekap() {
  const d = await api('rekapUnit');
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Rekap unit</h1>
    ${caraBaca('rekap', [
      'Satu baris per petugas: berapa tugas kunjungan yang ia pegang, berapa yang sudah didatangi, berapa yang terlambat dikunjungi. "Tanpa foto" berarti kunjungan lama yang belum punya foto bukti.',
      'Baris paling atas paling perlu dibantu.',
      'Calon nasabah yang belum ditugaskan belum masuk daftar Mantri mana pun. Bagikan dari layar Kunjungan: ketuk namanya, pilih petugas, lalu Tugaskan.',
    ])}
    <div id="rkStatus"></div>
    ${kepala(d)}
    <div class="tbl"><table class="tabel-rekap">
      <thead><tr><th>Petugas</th><th class="r">Tugas</th><th class="r">Belum didatangi</th><th class="r">Terlambat</th><th class="r">Sudah didatangi</th></tr></thead>
      <tbody>${d.baris.map(b => `<tr>
        <td><b>${E(b.petugas)}</b><span class="sub">${angka(b.belum)} belum · ${angka(b.porsi ?? 0, 0)}% sudah${b.tanpaFoto
          ? ` · <span style="color:var(--warn)">${angka(b.tanpaFoto)} tanpa foto</span>` : ''}</span></td>
        <td class="r">${angka(b.ditugaskan)}</td><td class="r">${angka(b.belum)}</td>
        <td class="r">${b.lewat ? `<b style="color:var(--bad)">${angka(b.lewat)}</b>` : '0'}</td><td class="r">${angka(b.sudah)}</td></tr>`).join('')}
        ${d.belumDitugaskan ? `<tr class="redup"><td><b style="color:var(--bad)">Belum ada petugas</b><span class="sub">bagikan dari layar Kunjungan unit</span></td>
          <td class="r"><b style="color:var(--bad)">${angka(d.belumDitugaskan)}</b></td><td></td><td></td><td></td></tr>` : ''}
      </tbody></table></div>
    <h3>Penilaian per petugas <span class="sisa">dibanding rekan seunit</span></h3>
    ${tabelKinerja(d.kinerja || [])}
    <p class="sumber">Batas waktu kunjungan ${d.tenggat} hari adalah usulan tim, belum dikalibrasi. Terlambat dihitung sejak tanggal penugasan ke petugas itu, atau memakai tanggal paling lambat yang ditetapkan saat menugaskan.</p>
  </section>`;
  blokResume($('#rkStatus'));
}

/* Peta wilayah untuk pelaksana: calon nasabah di unitnya dari semua perusahaan induk. */
async function layar_petaWilayah() {
  /* Peta tetap memperlihatkan semua calon nasabah di wilayahnya, bukan hanya tugas sendiri. */
  const d = await api('kunjunganSaya', { peta: true });
  const namaRantai = Object.fromEntries(d.perRantai.map(r => [r.id, r.nama]));
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Peta wilayah</h1>
    ${caraBaca('petaWilayah', [
      'Setiap titik adalah satu calon nasabah di wilayah unit Anda. Warnanya menunjukkan perusahaan induknya.',
      'Titik berisi sudah didatangi, titik berlubang belum. Perbesar peta sampai tingkat desa.',
      'Ketuk titik untuk melihat namanya dan mencatat hasil kunjungan.',
    ])}
    <div id="petaUnit"><div class="empty">Memuat peta…</div></div>
  </section>`;
  try {
    await PetaIndonesia.buat($('#petaUnit'), {
      titik: d.item.map(x => ({ ...x, keterangan: x.jenis + ' · ' + x.rantaiNama + ' · ' })),
      tinggi: Math.max(420, Math.min(640, window.innerHeight - 230)),
      warnaTitik: (t) => warnaRantai(t.rantai),
      legendaTitik: d.perRantai.map(r => ({ warna: warnaRantai(r.id), label: r.nama })),
      ringkasTitik: (isiWil) => {
        const per = {};
        for (const t of isiWil) per[t.rantai] = (per[t.rantai] || 0) + 1;
        return `<div class="pi-per">${Object.entries(per).map(([id, n]) =>
          `<span><i style="background:${warnaRantai(id)}"></i>${E(namaRantai[id] || id)} <b>${n}</b></span>`).join('')}</div>`;
      },
      bukaPelaku: (id) => { const x = d.item.find(i => i.id === id); if (x) lembarKunjungan(x, layar_petaWilayah); },
      sederhana: true,
    });
  } catch (e) {
    $('#petaUnit').innerHTML = `<div class="info warn">Peta satelit tidak bisa dimuat (${E(e.message)}).</div>`;
  }
}
