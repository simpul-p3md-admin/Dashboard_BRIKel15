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
  if (!S.alasanTidakCocok) S.alasanTidakCocok = (await api('istilah')).alasanTidakCocok;
  return S.alasanTidakCocok;
}

const chipHasil = (x) => x.hasil === 'cocok' ? '<span class="bdg g">cocok</span>'
  : x.hasil === 'tidak_cocok' ? '<span class="bdg b">tidak cocok</span>'
  : x.hasil === 'perlu_ditinjau' ? '<span class="bdg w">perlu ditinjau</span>'
  : x.sudah ? '<span class="bdg g">sudah didatangi</span>'
  : x.lewat ? '<span class="bdg b">terlambat dikunjungi</span>' : '<span class="bdg n">belum</span>';

/* Blok isi hasil kunjungan. Dipakai di lembar kunjungan (Mantri) dan di kartu calon nasabah.
   bolehHasil: peran boleh mencatat cocok / tidak cocok (hak akses Validasi penuh). */
async function blokHasil(wadah, x, { bolehHasil = true, setelah } = {}) {
  const alasan = await daftarAlasan();
  const st = { sudah: !!x.sudah, hasil: x.hasil === 'cocok' || x.hasil === 'tidak_cocok' ? x.hasil : null,
    alasan: x.alasanTidakCocok || null };
  const gambar = () => {
    wadah.innerHTML = `<div class="hk">
      <div class="hk-jd"><i>1</i> Sudah didatangi?</div>
      <div class="hk-pil">
        <button type="button" data-s="0" class="${st.sudah ? '' : 'on'}">Belum</button>
        <button type="button" data-s="1" class="${st.sudah ? 'on ok' : ''}">Sudah</button></div>
      ${bolehHasil ? `
      <div class="hk-jd${st.sudah ? '' : ' redup'}"><i>2</i> Benar bagian jaringan ${E(x.rantaiNama || 'perusahaan induk')}?</div>
      <div class="hk-pil${st.sudah ? '' : ' mati'}">
        <button type="button" data-h="cocok" class="${st.hasil === 'cocok' ? 'on ok' : ''}" ${st.sudah ? '' : 'disabled'}>Ya, cocok</button>
        <button type="button" data-h="tidak_cocok" class="${st.hasil === 'tidak_cocok' ? 'on bad' : ''}" ${st.sudah ? '' : 'disabled'}>Tidak cocok</button></div>
      ${st.hasil === 'tidak_cocok' ? `<div class="hk-jd"><i>3</i> Alasannya</div>
        <div class="hk-alasan">${alasan.map(a => `<button type="button" class="chip${st.alasan === a ? ' on' : ''}" data-a="${E(a)}">${E(a)}</button>`).join('')}</div>` : ''}` : ''}
      <button type="button" class="btn pri hk-simpan">Simpan</button>
    </div>`;
    for (const b of wadah.querySelectorAll('[data-s]')) b.onclick = () => {
      st.sudah = b.dataset.s === '1'; if (!st.sudah) { st.hasil = null; st.alasan = null; } gambar();
    };
    for (const b of wadah.querySelectorAll('[data-h]')) b.onclick = () => {
      st.hasil = b.dataset.h; if (st.hasil === 'cocok') st.alasan = null; gambar();
    };
    for (const b of wadah.querySelectorAll('[data-a]')) b.onclick = () => { st.alasan = b.dataset.a; gambar(); };
    wadah.querySelector('.hk-simpan').onclick = async (ev) => {
      if (st.hasil === 'tidak_cocok' && !st.alasan) return toast('Pilih alasannya dulu', true);
      ev.target.disabled = true;
      try {
        await api('isiHasilKunjungan', x.id, { sudah: st.sudah, ...(st.hasil ? { hasil: st.hasil, alasan: st.alasan } : {}) });
        toast('Tersimpan');
        if (setelah) await setelah();
      } catch (e) { toast(e.message, true); ev.target.disabled = false; }
    };
  };
  gambar();
}

function barisKunjungan(x, i) {
  return `<button class="kj${x.sudah ? ' sudah' : ''}" data-k="${E(x.id)}">
    <span class="kj-no">${i + 1}</span>
    <span class="kj-isi">
      <b>${E(x.nama)}</b>
      <span class="kj-sub">${E(x.jenis)} · <em style="color:${warnaRantai(x.rantai)}">●</em> ${E(x.rantaiNama)} · ${E(x.wilayah.replace(/^Kabupaten /, 'Kab. '))}</span>
      <span class="kj-alasan">${E(x.alasan)}${x.waspada ? ' · <b class="waspada">perlu hati-hati</b>' : ''}${!x.milikSaya && x.petugas ? ` · dipegang ${E(x.petugas.replace(' (contoh)', ''))}` : ''}${S.saya.peran === 'KEPALA_UNIT' && !x.petugas ? ' · <b class="waspada">belum ada petugas</b>' : ''}</span>
    </span>
    <span class="kj-st">${chipHasil(x)}</span>
  </button>`;
}

function lembarKunjungan(x, setelah) {
  const { isi, tutup } = sheet(x.nama, '');
  const rp = (n) => n ? 'Rp' + angka(n) : '—';
  const kaunitBoleh = S.saya.peran === 'KEPALA_UNIT' && (S.petugasUnit || []).length > 0;
  isi.innerHTML = `
    <div class="lk-sub">${E(x.jenis)} · ${E(x.rantaiNama)} · ${E(x.alamat || x.wilayah)}</div>
    <div id="lkHasil"></div>
    ${x.lat ? tombolArah(x.lat, x.lng) : ''}
    ${kaunitBoleh ? '<div id="lkTugas"></div>' : ''}
    <div class="lk-kenapa"><b>Kenapa didahulukan</b><span>${E(x.alasan)}${x.lewat ? ' · sudah terlambat dikunjungi' : ''}</span></div>
    ${x.waspada ? '<div class="info warn" style="margin-top:8px">Ada catatan lapangan untuk usaha ini: perlu hati-hati.</div>' : ''}
    <details class="lk-rinci"><summary>Rincian usaha</summary>
      <div class="kv"><span class="k">Lama usaha</span><span class="v">${x.lamaUsaha ?? '—'} tahun</span></div>
      <div class="kv"><span class="k">Belanja ke ${E(x.rantaiNama)}</span><span class="v">${angka(x.frekuensi, 0)} kali sebulan · ${angka(x.volume, 1)} ${E(x.satuan || '')}</span></div>
      <div class="kv"><span class="k">Nilai belanja</span><span class="v">${rp(x.nilaiRp)} per bulan</span></div>
      <div class="kv"><span class="k">Petugas</span><span class="v">${E(x.petugas ? x.petugas.replace(' (contoh)', '') : 'belum ditugaskan')}</span></div>
      <button class="btn sec sm" id="lkKartu" style="margin-top:8px">Buka kartu lengkap</button>
    </details>`;
  blokHasil(isi.querySelector('#lkHasil'), x, {
    bolehHasil: S.saya.akses.C === 'penuh',
    setelah: async () => { tutup(); if (setelah) await setelah(); },
  });
  isi.querySelector('#lkKartu').onclick = () => { tutup(); bukaPelakuLintas(x.id, x.rantai); };

  /* Kepala Unit membagi tugas langsung dari lembar ini (audit putaran 2). */
  const wTugas = isi.querySelector('#lkTugas');
  if (wTugas) {
    const kini = x.petugas || '';
    wTugas.innerHTML = `<div class="lk-tugas">
      <label for="pilihPetugas">Ditugaskan ke</label>
      <div class="lk-tugas-baris">
        <select id="pilihPetugas">
          ${kini ? '' : '<option value="" selected>Belum ada petugas</option>'}
          ${S.petugasUnit.map(n => `<option value="${E(n)}"${n === kini ? ' selected' : ''}>${E(n.replace(' (contoh)', ''))}</option>`).join('')}
        </select>
        <button class="btn sec" id="btnTugas">Tugaskan</button>
      </div></div>`;
    wTugas.querySelector('#btnTugas').onclick = async (ev) => {
      const n = wTugas.querySelector('#pilihPetugas').value;
      if (!n) return toast('Pilih petugasnya dulu', true);
      ev.target.disabled = true;
      try {
        await api('tugaskan', x.id, n);
        toast('Ditugaskan ke ' + n.replace(' (contoh)', ''));
        tutup(); if (setelah) await setelah();
      } catch (e) { toast(e.message, true); ev.target.disabled = false; }
    };
  }
}

async function layar_kunjungan() {
  const d = await api('kunjunganSaya');
  S.petugasUnit = d.petugasUnit || null;
  const kaunit = S.saya.peran === 'KEPALA_UNIT';
  const kelompok = {
    belum: d.item.filter(x => !x.sudah),
    lewat: d.item.filter(x => x.lewat),
    sudah: d.item.filter(x => x.sudah),
  };
  const daftar = kelompok[saringKunjungan] || kelompok.belum;
  const tampil = tampilSemuaKunjungan ? daftar : daftar.slice(0, 10);

  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">${kaunit ? 'Kunjungan unit' : 'Kunjungan saya'}</h1>
    ${caraBaca('kunjungan', [
      'Ini daftar calon nasabah di wilayah unit Anda, dari semua perusahaan induk: kios pupuk, toko, warung, apotek.',
      'Yang paling atas paling perlu didatangi lebih dulu. Yang sudah terlambat dikunjungi selalu di atas.',
      'Ketuk satu nama untuk mencatat: sudah didatangi atau belum, lalu benar bagian jaringan perusahaan induknya atau tidak.',
    ])}
    ${kepala(d)}

    <div class="seg-tab">
      ${[['belum', 'Belum didatangi'], ['lewat', 'Terlambat dikunjungi'], ['sudah', 'Sudah']].map(([k, l]) =>
        `<button data-sk="${k}" class="${saringKunjungan === k ? 'on' : ''}">${l} <b>${kelompok[k].length}</b></button>`).join('')}
    </div>

    <div class="kj-daftar">${tampil.length ? tampil.map(barisKunjungan).join('')
      : '<div class="empty">Tidak ada calon nasabah di kelompok ini.</div>'}</div>
    ${daftar.length > 10 ? `<button class="btn sec" id="kjSemua" style="width:100%;margin-top:10px">
      ${tampilSemuaKunjungan ? 'Tampilkan 10 saja' : `Tampilkan semua (${daftar.length})`}</button>` : ''}
  </section>`;

  for (const b of document.querySelectorAll('[data-sk]')) b.onclick = () => { saringKunjungan = b.dataset.sk; tampilSemuaKunjungan = false; layar_kunjungan(); };
  const bs = $('#kjSemua');
  if (bs) bs.onclick = () => { tampilSemuaKunjungan = !tampilSemuaKunjungan; layar_kunjungan(); };
  for (const b of document.querySelectorAll('[data-k]')) b.onclick = () => {
    const x = d.item.find(i => i.id === b.dataset.k);
    lembarKunjungan(x, layar_kunjungan);
  };
}

async function layar_rekap() {
  const d = await api('rekapUnit');
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Rekap unit</h1>
    ${caraBaca('rekap', [
      'Satu baris per petugas: berapa tugas kunjungan yang ia pegang, berapa yang sudah didatangi, berapa yang terlambat dikunjungi.',
      'Baris paling atas paling perlu dibantu.',
      'Calon nasabah yang belum ditugaskan belum masuk daftar Mantri mana pun. Bagikan dari layar Kunjungan: ketuk namanya, pilih petugas, lalu Tugaskan.',
    ])}
    ${kepala(d)}
    <div class="tbl"><table class="tabel-rekap">
      <thead><tr><th>Petugas</th><th class="r">Tugas</th><th class="r">Sudah</th><th class="r">Lewat</th></tr></thead>
      <tbody>${d.baris.map(b => `<tr>
        <td><b>${E(b.petugas)}</b><span class="sub">${angka(b.belum)} belum · ${angka(b.porsi ?? 0, 0)}% sudah</span></td>
        <td class="r">${angka(b.ditugaskan)}</td><td class="r">${angka(b.sudah)}</td>
        <td class="r">${b.lewat ? `<b style="color:var(--bad)">${angka(b.lewat)}</b>` : '0'}</td></tr>`).join('')}
        ${d.belumDitugaskan ? `<tr class="redup"><td>Belum ditugaskan</td><td class="r">${angka(d.belumDitugaskan)}</td><td></td><td></td></tr>` : ''}
      </tbody></table></div>
    <p class="sumber">Batas waktu kunjungan ${d.tenggat} hari adalah usulan tim, belum dikalibrasi.</p>
  </section>`;
}

/* Peta wilayah untuk pelaksana: calon nasabah di unitnya dari semua perusahaan induk. */
async function layar_petaWilayah() {
  const d = await api('kunjunganSaya');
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
