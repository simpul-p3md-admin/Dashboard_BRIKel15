/* Tampilan Mantri bergaya aplikasi bank di HP (keputusan Rafi, 8 Des 2026).
   Mantri sehari-hari memakai aplikasi mobile banking, jadi pola yang sama dipakai di sini:
   beranda dengan kepala biru dan menu ikon, daftar berupa kartu, isian kunjungan satu
   pertanyaan per layar seperti alur transfer, lalu bukti tersimpan seperti struk.
   Isi, urutan kerja, dan hak akses tetap sama dengan layar pelaksana lain di 06-kunjungan.js.
   Peran lain tidak memakai berkas ini. */
'use strict';

const gayaBank = () => !!S.saya && S.saya.peran === 'MANTRI';

const IKON_BANK = {
  kunjungan: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
  peta: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/>',
  tambah: '<path d="M12 5v14M5 12h14"/>',
  istilah: '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2V5zM4 19a2 2 0 0 1 2-2h12"/>',
  ulang: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>',
  jam: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  panah: '<path d="M9 6l6 6-6 6"/>',
  kembali: '<path d="M15 6l-6 6 6 6"/>',
  arah: '<path d="M3 11l18-8-8 18-2-8z"/>',
  centang: '<path d="M5 12l5 5L20 7"/>',
  tanya: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01"/>',
};
const ikonB = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IKON_BANK[n]}</svg>`;

/* Sapaan ikut jam HP. */
function sapaan() {
  const j = new Date().getHours();
  return j < 11 ? 'Selamat pagi' : j < 15 ? 'Selamat siang' : j < 18 ? 'Selamat sore' : 'Selamat malam';
}

/* Urutan "Kerjakan dulu" sama dengan daftar kunjungan: server sudah mengurutkan dari yang
   diminta cek ulang, lalu yang terlambat dikunjungi. */
const tugasPertama = (d) => d.item.filter(x => x.cekUlang || (!x.sudah && !(x.penutupan && x.penutupan.status === 'menunggu'))).slice(0, 3);

async function layar_beranda() {
  const d = await api('kunjunganSaya');
  S.petugasUnit = d.petugasUnit || null;
  S.unitCabang = d.unitCabang || null;
  S.tenggat = d.tenggat; S.alasanTutup = d.alasanTutup;
  const belum = d.item.filter(x => !x.sudah).length;
  const tugas = tugasPertama(d);
  const ikonTugas = (x) => x.cekUlang ? ['kuning', 'ulang'] : x.lewat ? ['merah', 'jam'] : ['biru', 'pin'];
  /* Baris di Beranda pendek: cukup jumlah hari terlambat; tanggalnya ada di kartu kunjungan. */
  const ketTugas = (x) => x.cekUlang ? 'Diminta cek ulang: ' + x.cekUlang : x.lewat ? `Terlambat ${-x.sisaHari} hari` : teksTempo(x) || x.alasan;

  $('#isi').innerHTML = `<section class="tab bk-beranda">
    <div class="bk-kepala">
      <div class="bk-baris">
        <span class="bk-logo"><svg aria-hidden="true"><use href="#lgRantai"/></svg>JARI</span>
        <span class="bk-tanda">Prototype · angka contoh</span>
        <button type="button" class="bk-bulat" id="bkIstilah" aria-label="Arti istilah">${ikonB('tanya')}</button>
        <button type="button" class="bk-bulat bk-av" id="bkProfil" aria-label="Profil dan keluar">${E(inisial(S.saya.nama))}</button>
      </div>
      <div class="bk-sapa">
        <small>${E(sapaan())},</small>
        <h1>${E(nm(S.saya.nama))}</h1>
        <p>${E(S.saya.lingkup || '')}</p>
      </div>
    </div>
    <div class="bk-ringkas">
      <p>${E(d.insight)}</p>
      <div class="bk-tiga">${(d.angka || []).slice(0, 3).map(a => `<div>
        <b class="${a.nada === 'bahaya' && a.nilai ? 'merah' : ''}">${angka(a.nilai)}</b><span>${E(a.nama)}</span></div>`).join('')}</div>
    </div>
    <nav class="bk-menu" aria-label="Menu Mantri">
      <button type="button" data-bk="kunjungan"><span class="bk-kotak">${ikonB('kunjungan')}${belum ? `<b>${belum}</b>` : ''}</span>Kunjungan</button>
      <button type="button" data-bk="peta"><span class="bk-kotak">${ikonB('peta')}</span>Peta</button>
      <button type="button" data-bk="tambah"><span class="bk-kotak">${ikonB('tambah')}</span>Tambah usaha</button>
      <button type="button" data-bk="istilah"><span class="bk-kotak">${ikonB('istilah')}</span>Istilah</button>
    </nav>
    <p class="bk-brispot">JARI berisi daftar calon nasabah dari jaringan anchor. Pengajuan pinjaman tetap lewat BRISPOT seperti biasa.</p>
    <div class="bk-bagian">
      <div class="bk-bagian-jd"><h2>Kerjakan dulu</h2><button type="button" class="tautan" data-bk="kunjungan">Lihat semua</button></div>
      ${tugas.length ? tugas.map(x => {
        const [warna, ik] = ikonTugas(x);
        return `<button type="button" class="bk-tugas" data-k="${E(x.id)}">
          <span class="bk-ik ${warna}">${ikonB(ik)}</span>
          <span class="bk-tx"><b>${E(x.nama)}</b><span>${E(ketTugas(x))}</span></span>
          <span class="bk-panah">${ikonB('panah')}</span></button>`;
      }).join('') : '<div class="empty">Semua calon nasabah sudah didatangi.</div>'}
    </div>
  </section>`;

  const aksi = {
    kunjungan: () => buka('kunjungan'),
    peta: () => buka('peta'),
    tambah: () => lembarTemuan(layar_beranda),
    istilah: istilahSheet,
  };
  for (const b of document.querySelectorAll('[data-bk]')) b.onclick = aksi[b.dataset.bk];
  $('#bkIstilah').onclick = istilahSheet;
  $('#bkProfil').onclick = profilSheet;
  for (const b of document.querySelectorAll('.bk-tugas')) b.onclick = () => {
    const x = d.item.find(i => i.id === b.dataset.k);
    if (x) lembarKunjungan(x, layar_beranda);
  };
}

/* Kartu daftar kunjungan Mantri: dua tombol besar, arah dan isi kunjungan. */
function kartuKunjunganBank(x, i) {
  return `<div class="bk-kartu${x.sudah ? ' sudah' : ''}">
    <button type="button" class="bk-kartu-atas" data-k="${E(x.id)}">
      <span class="kj-no">${i + 1}</span>
      <span class="bk-nm"><b>${E(x.nama)}</b>
        <span>${E(x.jenis)} · ${E(x.rantaiNama)} · ${E((x.alamat || x.wilayah || '').replace(/^Kabupaten /, 'Kab. '))}</span></span>
      <span class="kj-st">${chipHasil(x)}</span>
    </button>
    ${x.cekUlang ? `<span class="kj-cek">Diminta cek ulang: ${E(x.cekUlang)}</span>` : ''}
    ${catatanTutup(x)}
    ${teksTempo(x) ? `<span class="bk-tempo${x.lewat ? ' lewat' : ''}">${ikonB('jam')}${E(teksTempo(x))}</span>` : ''}
    ${x.sudah ? '' : `<div class="bk-alasan"><b>Kenapa didahulukan</b>${E(x.alasan)}${x.waspada ? ' · <b class="waspada">perlu hati-hati</b>' : ''}</div>`}
    ${x.lat && titikPerkiraan(x.lokasi) ? '<p class="arah-perkiraan">Titik masih perkiraan. Arah bisa meleset.</p>' : ''}
    <div class="bk-aksi">
      ${x.lat ? `<a class="btn sec" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent((+x.lat).toFixed(5) + ',' + (+x.lng).toFixed(5))}">${ikonB('arah')}Arah</a>` : ''}
      <button type="button" class="btn ${x.sudah && !x.cekUlang ? 'sec' : 'pri'}" data-k="${E(x.id)}">${x.sudah ? (x.cekUlang ? 'Cek ulang' : 'Lihat atau ubah') : 'Isi kunjungan'}</button>
    </div>
  </div>`;
}

/* Isian kunjungan satu pertanyaan per layar. Data yang dikirim sama persis dengan blokHasil. */
async function wizardKunjungan(x, setelah) {
  const alasanCocok = await daftarAlasan();
  const bolehHasil = S.saya.akses.C === 'penuh';
  const [aCocok, lainCocok] = alasanAwal(x.alasanTidakCocok);
  const [aLayak, lainLayak] = alasanAwal(x.penilaian && !x.penilaian.layak ? x.penilaian.alasan : null);
  const st = { sudah: !!x.sudah, hasil: x.hasil === 'cocok' || x.hasil === 'tidak_cocok' ? x.hasil : null,
    alasan: aCocok, lainCocok, foto: null, memproses: false,
    layak: x.penilaian ? x.penilaian.layak : null, alasanLayak: aLayak, lainLayak, langkah: 0, menyimpan: false,
    /* Potensi CASA dan pinjaman (mentoring 4): boleh kosong, diisi di langkah terakhir. */
    casa: x.potensiCasa ?? null, pinjaman: x.potensiPinjaman ?? null };
  const LANGKAH = [['datang', 'Datang'], ['foto', 'Foto'], ...(bolehHasil ? [['jaringan', 'Jaringan'], ['layak', 'Layak']] : [])];
  const wajibFoto = () => st.sudah && !x.sudah && !x.adaFoto && !st.foto;

  const w = $('#modalWadah');
  const tutup = () => { w.innerHTML = ''; document.body.classList.remove('wz-buka'); };
  document.body.classList.add('wz-buka');

  const opsi = (attr, nilai, judul, ket, on, nada = 'ok') => `<button type="button" class="wz-pil${on ? ' on ' + nada : ''}" ${attr}="${nilai}">
    <span class="wz-bulat"></span><span><b>${E(judul)}</b>${ket ? `<span>${E(ket)}</span>` : ''}</span></button>`;

  const isiLangkah = () => {
    const id = LANGKAH[st.langkah][0];
    if (id === 'datang') return `
      ${x.cekUlang ? `<div class="info warn">${E(nm(x.pemutus || 'Pemutus'))} meminta cek ulang: <b>${E(x.cekUlang)}</b></div>` : ''}
      <h2>Sudah mendatangi usaha ini?</h2>
      <p class="wz-ket">Pilih Sudah setelah Anda sampai di tempat usahanya.</p>
      <div class="wz-pilihan">
        ${opsi('data-s', '1', 'Sudah didatangi', 'Saya sedang atau sudah di tempat usaha', st.sudah)}
        ${opsi('data-s', '0', 'Belum', x.sudah ? 'Kembalikan ke daftar belum didatangi' : 'Simpan nanti setelah datang', !st.sudah, 'netral')}
      </div>
      ${garisTempo(x)}
      <div class="wz-blok"><div id="wzLokasi"></div>${x.lat ? tombolArah(x.lat, x.lng, x.lokasi) : ''}</div>
      <div class="lk-kenapa"><b>Kenapa didahulukan</b><span>${E(x.alasan)}</span></div>
      ${x.waspada ? '<div class="info warn" style="margin-top:8px">Ada catatan dari tim Risk untuk usaha ini: perlu hati-hati.</div>' : ''}
      <details class="lk-rinci"><summary>Rincian usaha</summary>
        ${tigaNama({ pengerja: x.petugas, pengawas: x.pengawas, pemutus: x.pemutus })}
        <div class="kv"><span class="k">Lama usaha</span><span class="v">${x.lamaUsaha ?? '—'} tahun</span></div>
        <div class="kv"><span class="k">Belanja ke ${E(x.rantaiNama)}</span><span class="v">${angka(x.frekuensi, 0)} kali sebulan · ${angka(x.volume, 1)} ${E(x.satuan || '')}</span></div>
        <button class="btn sec sm" type="button" id="wzKartu" style="margin-top:8px">Buka kartu lengkap</button>
      </details>
      <button type="button" class="tautan lk-ubah" id="wzUbah">Pindah, tutup, atau datanya salah? Ubah data usaha</button>`;
    if (id === 'foto') {
      const isi = st.foto
        ? `<div class="hk-foto"><img src="${st.foto}" alt="Foto bukti"><div><b>Foto siap disimpan</b>
             <button type="button" class="btn sec sm" data-foto>Ganti foto</button></div></div>`
        : x.adaFoto
          ? `<div class="hk-foto"><div class="hk-foto-ada">✓</div><div><b>Foto bukti sudah tersimpan</b>
               <span><button type="button" class="tautan" data-lihat>Lihat foto</button> · <button type="button" class="tautan" data-foto>Ganti foto</button></span></div></div>
             <div class="hk-foto-tempat"></div>`
          : `<button type="button" class="btn hk-kamera" data-foto>${st.memproses ? 'Memproses foto…' : 'Ambil foto bukti'}</button>`;
      return `<h2>Foto tempat usahanya</h2>
        <p class="wz-ket">${x.adaFoto || st.foto ? 'Foto ini disimpan sebagai bukti kunjungan.' : 'Wajib. Foto tempat usaha atau papan namanya.'}
          Prototype: jangan memotret wajah orang atau dokumen.</p>
        ${isi}<input type="file" accept="image/*" capture="environment" hidden data-berkas>`;
    }
    if (id === 'jaringan') return `<h2>Benar bagian jaringan ${E(x.rantaiNama || 'perusahaan induk')}?</h2>
      <p class="wz-ket">Tanyakan dari mana usaha ini membeli barangnya.</p>
      <div class="wz-pilihan">
        ${opsi('data-h', 'cocok', 'Ya, cocok', 'Membeli dari jaringan ' + (x.rantaiNama || 'perusahaan induk'), st.hasil === 'cocok')}
        ${opsi('data-h', 'tidak_cocok', 'Tidak cocok', 'Pilih alasannya di bawah', st.hasil === 'tidak_cocok', 'bad')}
      </div>
      ${st.hasil === 'tidak_cocok' ? `<div class="hk-jd">Alasannya</div>${pilihanAlasan(alasanCocok, st.alasan, 'data-a', st.lainCocok)}` : ''}`;
    return `<h2>Layak dibiayai?</h2>
      <p class="wz-ket">Penilaian Anda sesudah berkunjung. ${E(nm(x.pemutus || 'Pemutus'))} akan memeriksanya.</p>
      <div class="wz-pilihan">
        ${opsi('data-l', '1', 'Layak dibiayai', '', st.layak === true)}
        ${opsi('data-l', '0', 'Tidak layak', 'Pilih alasannya di bawah', st.layak === false, 'bad')}
      </div>
      ${st.layak === false ? `<div class="hk-jd">Alasan tidak layak</div>${pilihanAlasan(S.alasanTidakLayak || [], st.alasanLayak, 'data-al', st.lainLayak)}` : ''}
      ${x.penilaian ? `<p class="hk-catatan">${x.penilaian.status === 'menunggu' ? 'Menunggu diperiksa ' + E(nm(x.pemutus || 'pemutus'))
        : x.penilaian.status === 'disahkan' ? 'Sudah disahkan ' + E(nm(x.penilaian.pemutus || 'pemutus'))
        : x.penilaian.status === 'diubah' ? 'Diubah oleh ' + E(nm(x.penilaian.pemutus || 'pemutus')) : 'Diminta cek ulang'}. Menyimpan ulang mengirimnya lagi ke pemutus.</p>` : ''}`;
  };

  const terakhir = () => st.langkah === LANGKAH.length - 1;
  const labelTombol = () => {
    if (st.menyimpan) return 'Menyimpan…';
    if (st.langkah === 0 && !st.sudah) return x.sudah ? 'Simpan sebagai belum' : 'Tutup';
    return terakhir() ? 'Simpan' : 'Lanjut';
  };

  const ketik = () => {
    const a = w.querySelector('[data-a-lain]'), l = w.querySelector('[data-al-lain]');
    if (a) st.lainCocok = a.value; if (l) st.lainLayak = l.value;
    if (w.querySelector('[data-pot]')) { const p = bacaPotensi(w); st.casa = p.casa; st.pinjaman = p.pinjaman; }
  };

  /* Periksa isian langkah ini sebelum maju. Pesan gagal selalu menyebut yang harus dilakukan. */
  const periksa = () => {
    const id = LANGKAH[st.langkah][0];
    const pendek = (t) => String(t || '').trim().length < 10;
    if (id === 'foto' && wajibFoto()) return 'Ambil foto bukti dulu';
    if (terakhir() && [st.casa, st.pinjaman].some(n => n !== null && !(n >= 0))) return 'Tulis potensi sebagai angka, misalnya 25 atau 2,5';
    if (id === 'jaringan') {
      if (!st.hasil) return 'Pilih cocok atau tidak cocok';
      if (st.hasil === 'tidak_cocok' && !st.alasan) return 'Pilih alasannya dulu';
      if (st.hasil === 'tidak_cocok' && st.alasan === LAINNYA && pendek(st.lainCocok)) return 'Tulis alasan lainnya minimal satu kalimat pendek';
    }
    if (id === 'layak') {
      if (st.layak === null) return 'Pilih layak atau tidak layak';
      if (st.layak === false && !st.alasanLayak) return 'Pilih alasan tidak layak dulu';
      if (st.layak === false && st.alasanLayak === LAINNYA && pendek(st.lainLayak)) return 'Tulis alasan lainnya minimal satu kalimat pendek';
    }
    return '';
  };

  const simpan = async () => {
    st.menyimpan = true; gambar();
    try {
      await api('isiHasilKunjungan', x.id, { sudah: st.sudah, ...(st.foto ? { foto: st.foto } : {}),
        ...(st.sudah && st.hasil ? { hasil: st.hasil, alasan: alasanKirim(st.alasan, st.lainCocok) } : {}),
        ...(st.sudah && st.layak !== null ? { layak: st.layak, alasanLayak: st.layak ? null : alasanKirim(st.alasanLayak, st.lainLayak) } : {}),
        ...(st.sudah && (st.casa !== (x.potensiCasa ?? null) || st.pinjaman !== (x.potensiPinjaman ?? null)) ? { potensiCasa: st.casa, potensiPinjaman: st.pinjaman } : {}) });
      if (!st.sudah) { tutup(); toast('Dikembalikan ke belum didatangi'); if (setelah) await setelah(); return; }
      bukti();
      if (setelah) setelah().catch(() => {});
    } catch (e) { st.menyimpan = false; gambar(); toast(e.message, true); }
  };

  const maju = async () => {
    ketik();
    if (st.langkah === 0 && !st.sudah) return x.sudah ? simpan() : tutup();
    const salah = periksa();
    if (salah) return toast(salah, true);
    if (terakhir()) return simpan();
    st.langkah++; gambar();
    w.querySelector('.wz-isi').scrollTop = 0;
  };

  const gambar = () => {
    w.innerHTML = `<div class="wz" role="dialog" aria-modal="true" aria-label="Isi kunjungan">
      <div class="wz-kepala">
        <button type="button" class="iconbtn" data-kembali aria-label="${st.langkah ? 'Langkah sebelumnya' : 'Tutup'}">${ikonB('kembali')}</button>
        <b>Isi kunjungan</b>
        <button type="button" class="iconbtn" data-tutup aria-label="Tutup">✕</button>
      </div>
      <ol class="wz-langkah">${LANGKAH.map(([, l], i) => `<li class="${i < st.langkah ? 'sel' : i === st.langkah ? 'kini' : ''}"${i === st.langkah ? ' aria-current="step"' : ''}><i></i><span>${E(l)}</span></li>`).join('')}</ol>
      <div class="wz-isi">
        <div class="wz-usaha"><span class="wz-av">${E(inisial(x.nama))}</span>
          <span><b>${E(x.nama)}</b><span>${E(x.jenis)} · ${E(x.rantaiNama)}</span></span></div>
        <div class="wz-tanya">${isiLangkah()}${terakhir() && st.sudah ? isianPotensi({ potensiCasa: st.casa, potensiPinjaman: st.pinjaman }) : ''}</div>
      </div>
      <div class="wz-bawah"><button type="button" class="btn pri wz-lanjut" ${st.menyimpan || st.memproses ? 'disabled' : ''}>${labelTombol()}${!terakhir() && (st.sudah || st.langkah) && !st.menyimpan ? ikonB('panah') : ''}</button></div>
    </div>`;
    w.querySelector('[data-tutup]').onclick = tutup;
    w.querySelector('[data-kembali]').onclick = () => { ketik(); if (st.langkah) { st.langkah--; gambar(); } else tutup(); };
    w.querySelector('.wz-lanjut').onclick = maju;
    for (const b of w.querySelectorAll('[data-s]')) b.onclick = () => {
      st.sudah = b.dataset.s === '1';
      if (!st.sudah) { st.hasil = null; st.alasan = null; st.foto = null; st.layak = null; }
      gambar();
    };
    for (const b of w.querySelectorAll('[data-h]')) b.onclick = () => { ketik(); st.hasil = b.dataset.h; if (st.hasil === 'cocok') st.alasan = null; gambar(); };
    for (const b of w.querySelectorAll('[data-a]')) b.onclick = () => { ketik(); st.alasan = b.dataset.a; gambar(); };
    for (const b of w.querySelectorAll('[data-l]')) b.onclick = () => { ketik(); st.layak = b.dataset.l === '1'; if (st.layak) st.alasanLayak = null; gambar(); };
    for (const b of w.querySelectorAll('[data-al]')) b.onclick = () => { ketik(); st.alasanLayak = b.dataset.al; gambar(); };
    const lok = w.querySelector('#wzLokasi');
    if (lok) blokLokasi(lok, x);
    const ubah = w.querySelector('#wzUbah');
    if (ubah) ubah.onclick = () => { tutup(); lembarUbahData(x, setelah); };
    const kartu = w.querySelector('#wzKartu');
    if (kartu) kartu.onclick = () => { tutup(); bukaPelakuLintas(x.id, x.rantai); };
    const berkas = w.querySelector('[data-berkas]');
    for (const b of w.querySelectorAll('[data-foto]')) b.onclick = () => berkas && berkas.click();
    const lihat = w.querySelector('[data-lihat]');
    if (lihat) lihat.onclick = () => lihatFoto(x.id, w.querySelector('.hk-foto-tempat'));
    if (berkas) berkas.onchange = async () => {
      const f = berkas.files && berkas.files[0];
      if (!f) return;
      st.memproses = true; gambar();
      try { st.foto = await kecilkanFoto(f); }
      catch { toast('Foto tidak bisa dibaca. Coba ambil ulang.', true); }
      st.memproses = false; gambar();
    };
  };

  /* Bukti tersimpan, mengganti toast "Tersimpan": Mantri melihat apa yang tercatat dan siapa
     yang memeriksa berikutnya. */
  const bukti = () => {
    const waktu = new Date().toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const baris = [
      ['Didatangi', 'Sudah', 'ok'],
      ['Foto bukti', st.foto || x.adaFoto ? 'Tersimpan' : 'Belum ada', st.foto || x.adaFoto ? '' : 'warn'],
      ['Titik lokasi', x.lokasi === 'gps' ? 'Ditandai dengan GPS' : 'Masih perkiraan', x.lokasi === 'gps' ? '' : 'warn'],
      ...(st.hasil ? [['Jaringan ' + (x.rantaiNama || ''), st.hasil === 'cocok' ? 'Cocok' : 'Tidak cocok · ' + alasanKirim(st.alasan, st.lainCocok), st.hasil === 'cocok' ? 'ok' : 'bad']] : []),
      ...(st.layak !== null ? [['Penilaian', st.layak ? 'Layak dibiayai' : 'Tidak layak · ' + alasanKirim(st.alasanLayak, st.lainLayak), st.layak ? '' : 'bad']] : []),
      ...(st.casa !== null || st.pinjaman !== null ? [['Potensi', `CASA ${st.casa !== null ? 'Rp' + jutaDari(st.casa) + ' jt' : '—'} · pinjaman ${st.pinjaman !== null ? 'Rp' + jutaDari(st.pinjaman) + ' jt' : '—'}`, '']] : []),
      ['Dicatat oleh', nm(S.saya.nama), ''],
    ];
    w.innerHTML = `<div class="wz wz-bukti" role="dialog" aria-modal="true" aria-label="Kunjungan tersimpan">
      <div class="wz-isi">
        <div class="bk-sukses">
          <span class="bk-centang">${ikonB('centang')}</span>
          <h2>Kunjungan tersimpan</h2>
          <p>${E(waktu)}</p>
        </div>
        <div class="bk-struk">
          <small>Bukti kunjungan</small>
          <b>${E(x.nama)}</b>
          <dl>${baris.map(([k, v, n]) => `<dt>${E(k)}</dt><dd class="${n}">${E(v)}</dd>`).join('')}</dl>
        </div>
        ${st.layak !== null ? `<div class="info warn bk-menunggu">Menunggu diperiksa <b>${E(nm(x.pemutus || 'pemutus'))}</b>. Bila diminta cek ulang, usaha ini muncul paling atas di Beranda.</div>` : ''}
        <p class="sumber" style="margin:14px 16px 0">Prototype · seluruh nama dan angka adalah angka contoh.</p>
      </div>
      <div class="wz-bawah dua">
        <button type="button" class="btn pri" data-ke="kunjungan">Kunjungan berikutnya</button>
        <button type="button" class="btn sec" data-ke="beranda">Kembali ke Beranda</button>
      </div>
    </div>`;
    for (const b of w.querySelectorAll('[data-ke]')) b.onclick = () => { tutup(); buka(b.dataset.ke); };
    w.querySelector('[data-ke]').focus();
  };

  gambar();
}
