/* Halaman direksi — satu halaman untuk pimpinan puncak, seluruh rantai sekaligus.

   Tiap bagian menjawab satu pertanyaan, dan tiap bagian bisa diklik untuk turun:
     angka      seberapa besar pekerjaannya
     peta       di mana saja, sampai desa di Pulau Jawa
     corong     dari sekian yang dipetakan, berapa yang jadi nasabah
     per rantai rantai mana yang diam             -> klik: buka rantai itu
     per daerah daerah mana yang paling tertinggal -> klik: peta mendekat ke daerah itu

   Dua tahap terakhir corong sengaja dibiarkan kosong berarsir. Datanya ada di sistem bank,
   dan mengisinya dengan angka karangan akan merusak satu-satunya hal yang paling dijaga
   di proyek ini. */
'use strict';

/* Warna tiap rantai dipilih supaya tetap terbaca di atas citra satelit. */
const WARNA_RANTAI = {
  'R-PUPUK': '#f2c14e', 'R-SEMEN': '#ff7b54', 'R-KONSUMSI': '#4cc9f0',
  'R-SAWIT': '#7bd389', 'R-FARMASI': '#c77dff',
};
const warnaRantai = (id) => WARNA_RANTAI[id] || '#e5e7eb';

/* Membuka kartu pelaku dari rantai mana pun: rantai aktif dipindah dulu, karena kartu
   pelaku hanya boleh dibuka dalam rantai yang sedang dibuka (pembatasan di server). */
async function bukaPelakuLintas(id, rantai) {
  if (rantai && S.saya.rantai && rantai !== S.saya.rantai.id) {
    await api('pilihRantai', rantai);
    S.saya = await api('saya');
    tulisKepalaRantai();
  }
  kartuPelaku(id);
}

function grafikCorong(corong) {
  const maks = Math.max(1, ...corong.map(c => c.nilai || 0));
  let sebelumnya = null;
  return `<div class="dx-corong">${corong.map(c => {
    const tunggu = c.nilai === null;
    const lebar = tunggu ? 100 : Math.max(4, Math.round(c.nilai / maks * 100));
    const porsi = !tunggu && sebelumnya ? Math.round(c.nilai / sebelumnya * 100) : null;
    if (!tunggu) sebelumnya = c.nilai;
    return `<div class="dx-cr${tunggu ? ' tunggu' : ''}">
      <span class="dx-cl">${E(c.tahap)}</span>
      <span class="dx-cb"><i style="width:${lebar}%"></i></span>
      <span class="dx-cv">${tunggu ? '<em>data bank</em>'
        : `<b>${angka(c.nilai)}</b>${porsi !== null ? `<small>${porsi}% dari atasnya</small>` : ''}`}</span>
    </div>`;
  }).join('')}</div>
  <p class="sumber" style="margin-top:6px">Dua tahap terakhir sengaja kosong: datanya ada di sistem bank dan belum ada izin aksesnya.</p>`;
}

function grafikRantai(perRantai) {
  const maks = Math.max(1, ...perRantai.map(r => r.terpetakan));
  return `<div class="dx-rantai">${perRantai.map(r => {
    const ada = r.terpetakan > 0;
    const lebarTotal = ada ? Math.max(6, r.terpetakan / maks * 100) : 0;
    const porsiSudah = ada ? r.didatangi / r.terpetakan * 100 : 0;
    return `<button class="dx-rb${ada ? '' : ' kosong'}" data-rantai="${E(r.id)}" ${ada ? '' : 'disabled'}>
      <span class="dx-rn"><i style="background:${warnaRantai(r.id)}"></i><b>${E(r.nama)}</b>
        <small>${E(r.sektor)}</small></span>
      <span class="dx-rt"><span class="dx-rtt" style="width:${lebarTotal}%">
        <i class="sd" style="width:${porsiSudah}%;background:${warnaRantai(r.id)}"></i></span></span>
      <span class="dx-rv">${ada
        ? `<b>${angka(r.belum)}</b> dari ${angka(r.terpetakan)} belum${r.lewat ? ` · <em>${angka(r.lewat)} lewat tenggat</em>` : ''}`
        : 'tidak ada di wilayah Anda'}</span>
    </button>`;
  }).join('')}</div>
  <p class="sumber" style="margin-top:6px">Panjang batang = jumlah calon nasabah; bagian berwarna = sudah didatangi.</p>`;
}

function grafikDaerah(perDaerah, jumlah) {
  if (!perDaerah.length) return '<div class="empty">Belum ada daerah dengan cukup calon nasabah untuk diperingkat.</div>';
  return `<div class="dx-daerah">${perDaerah.map((d, i) => `
    <button class="dx-db" data-kab="${E(d.kabupaten)}">
      <span class="dx-dn"><b>${i + 1}. ${E(d.kabupaten.replace(/^Kabupaten /, 'Kab. '))}</b><small>${E(d.provinsi)}</small></span>
      <span class="dx-dt"><i style="width:${d.porsi_belum}%"></i></span>
      <span class="dx-dv"><b>${angka(d.porsi_belum, 0)}%</b><small>${angka(d.belum)} dari ${angka(d.terpetakan)}</small></span>
    </button>`).join('')}</div>
  <p class="sumber" style="margin-top:6px">Diurut dari porsi belum didatangi, bukan jumlahnya, supaya daerah kecil tidak tenggelam.
    Daerah dengan kurang dari 8 calon nasabah tidak diperingkat. ${jumlah} daerah dinilai.</p>`;
}

async function layar_direksi() {
  const d = await api('direksi');
  S.data.direksi = d;

  $('#isi').innerHTML = `<section class="tab direksi">
    <h1 class="hal">${E(S.saya.peran === 'RO' ? 'Semua rantai di wilayah Anda' : 'Halaman direksi')}</h1>
    ${caraBaca('direksi', [
      'Kalimat paling atas adalah kesimpulan seluruh halaman. Empat angka di bawahnya ukuran pekerjaannya.',
      'Peta menunjukkan di mana calon nasabah berada. Pilih satu rantai di atas peta untuk melihat sebarannya saja, lalu perbesar sampai desa.',
      'Di bawah peta: berapa yang sudah jadi nasabah, rantai mana yang diam, dan daerah mana yang paling tertinggal. Semuanya bisa diklik.',
    ])}

    ${kepala(d, 4)}

    <div class="dx-kartu dx-peta">
      <div class="dx-jd">Di mana calon nasabahnya <span>perbesar sampai desa (Pulau Jawa)</span></div>
      <div id="petaDireksi"><div class="empty">Memuat peta…</div></div>
    </div>

    <div class="dx-grid3">
      <div class="dx-kartu">
        <div class="dx-jd">Dari dipetakan sampai jadi nasabah</div>
        ${grafikCorong(d.corong)}
      </div>
      <div class="dx-kartu">
        <div class="dx-jd">Rantai mana yang diam <span>klik untuk membuka</span></div>
        ${grafikRantai(d.perRantai)}
      </div>
      <div class="dx-kartu">
        <div class="dx-jd">Daerah paling tertinggal <span>klik untuk melihat di peta</span></div>
        ${grafikDaerah(d.perDaerah, d.jumlahDaerah)}
      </div>
    </div>

    <p class="sumber">Tenggat kunjungan ${d.tenggat} hari adalah usulan tim, belum dikalibrasi.</p>
  </section>`;

  for (const b of document.querySelectorAll('[data-rantai]')) b.onclick = async () => {
    await api('pilihRantai', b.dataset.rantai);
    await segarkanRantai('ringkasan');
  };

  const namaRantai = Object.fromEntries(d.perRantai.map(r => [r.id, r.nama]));
  let peta = null;
  try {
    peta = await PetaIndonesia.buat($('#petaDireksi'), {
      titik: d.titik.map(t => ({ ...t, keterangan: (namaRantai[t.rantai] || '') + ' · ' })),
      /* Di HP peta dipendekkan supaya corong dan daftar rantai tidak terdorong jauh ke bawah. */
      tinggi: window.innerWidth < 640 ? 360 : Math.max(460, Math.min(620, window.innerHeight - 200)),
      saring: d.perRantai.filter(r => r.terpetakan).map(r => ({ id: r.id, label: r.nama, warna: warnaRantai(r.id) })),
      warnaTitik: (t) => warnaRantai(t.rantai),
      legendaTitik: d.perRantai.filter(r => r.terpetakan).map(r => ({ warna: warnaRantai(r.id), label: r.nama })),
      ringkasTitik: (isi) => {
        const per = {};
        for (const t of isi) per[t.rantai] = (per[t.rantai] || 0) + 1;
        return `<div class="pi-per">${Object.entries(per).sort((a, b) => b[1] - a[1]).map(([id, n]) =>
          `<span><i style="background:${warnaRantai(id)}"></i>${E(namaRantai[id] || id)} <b>${n}</b></span>`).join('')}</div>`;
      },
      bukaPelaku: d.tingkat === 'penuh' ? bukaPelakuLintas : null,
    });
  } catch (e) {
    /* Tanpa internet atau CDN terblokir: tetap tampilkan sebaran titiknya. */
    $('#petaDireksi').innerHTML = `<div class="info warn">Peta satelit tidak bisa dimuat (${E(e.message)}). Ditampilkan sebaran titiknya saja.</div>`
      + gPeta(d.titik, false);
  }

  for (const b of document.querySelectorAll('[data-kab]')) b.onclick = () => {
    if (peta) peta.dekati(t => t.wilayah === b.dataset.kab);
  };
}
