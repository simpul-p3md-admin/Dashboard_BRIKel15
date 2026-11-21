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
/* Rantai yang dibuat RM CB belakangan mendapat warna cadangan yang tetap untuk id yang sama. */
const WARNA_CADANGAN = ['#f15bb5', '#00bbf9', '#fee440', '#9b5de5', '#00f5d4', '#ff9f1c', '#e07a5f', '#90be6d'];
const warnaRantai = (id) => WARNA_RANTAI[id]
  || WARNA_CADANGAN[[...String(id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % WARNA_CADANGAN.length];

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

/* Corong sebagai batang mendatar rata kiri dari nol (riset desain 17 Nov 2026): corong berbentuk
   trapesium membuat mata membandingkan luas, bukan panjang. Persen lanjut ditulis di antara tahap,
   dan langkah dengan persen lanjut terendah ditandai karena di situlah perhatian dibutuhkan. */
function grafikCorong(corong) {
  const awal = corong[0]?.nilai || 0;
  const maks = Math.max(1, awal);
  const lanjut = corong.map((c, i) => i && c.nilai !== null && corong[i - 1].nilai ? c.nilai / corong[i - 1].nilai : null);
  const terlemah = lanjut.reduce((m, v, i) => v !== null && (m < 0 || v < lanjut[m]) ? i : m, -1);
  const akhir = [...corong].reverse().find(c => c.nilai !== null);
  return `<div class="dx-corong">${corong.map((c, i) => {
    const tunggu = c.nilai === null;
    return `${lanjut[i] !== null ? `<div class="dx-lanjut${i === terlemah ? ' lemah' : ''}">↓ ${angka(Math.round(lanjut[i] * 100))}% lanjut${i === terlemah ? ' · langkah terlemah' : ''}</div>` : ''}
      <div class="dx-cr${tunggu ? ' tunggu' : ''}">
        <div class="dx-ck"><span>${E(c.tahap)}</span>${tunggu ? '<em>menunggu data bank</em>' : `<b>${angka(c.nilai)}</b>`}</div>
        <div class="dx-cb"><i style="width:${tunggu ? 100 : Math.max(1.5, c.nilai / maks * 100)}%"></i></div>
      </div>`;
  }).join('')}</div>
  <p class="sumber" style="margin-top:8px">${akhir && awal ? `Dari ${angka(awal)} yang terdata, ${angka(akhir.nilai)} (${angka(Math.round(akhir.nilai / awal * 100))}%) sudah sampai tahap "${E(akhir.tahap.toLowerCase())}". ` : ''}Semua tahap diisi dari laporan petugas; JARI tidak tersambung ke sistem inti bank.</p>`;
}

/* Kemajuan per rantai pada satu skala 0–100% (riset desain 17 Nov 2026). Dulu panjang batang
   menunjukkan jumlah dan bagian berwarna yang sudah didatangi: dua arti dalam satu batang.
   Diurutkan dari yang paling tertinggal. */
function grafikRantai(perRantai) {
  const urut = [...perRantai].sort((a, b) => (a.terpetakan ? a.didatangi / a.terpetakan : 2) - (b.terpetakan ? b.didatangi / b.terpetakan : 2));
  const rata = perRantai.reduce((s, r) => s + r.didatangi, 0) / Math.max(1, perRantai.reduce((s, r) => s + r.terpetakan, 0)) * 100;
  return `<div class="dx-rantai">${urut.map(r => {
    const ada = r.terpetakan > 0;
    const pr = ada ? r.didatangi / r.terpetakan * 100 : 0;
    return `<button class="dx-rb${ada ? '' : ' kosong'}" data-rantai="${E(r.id)}" ${ada ? '' : 'disabled'}>
      <span class="dx-rn"><i style="background:${warnaRantai(r.id)}"></i><b>${E(r.nama)}</b><small>${E(r.sektor)}</small></span>
      <span class="dx-rt"><span class="dx-rtt"><i class="sd" style="width:${pr}%"></i></span><i class="dx-rata" style="left:${rata}%" title="Rata-rata semua rantai"></i></span>
      <span class="dx-rv">${ada
        ? `<b>${angka(Math.round(pr))}%</b> sudah didatangi · ${angka(r.didatangi)} dari ${angka(r.terpetakan)}${r.lewat ? ` · <em>${angka(r.lewat)} terlambat</em>` : ''}
           <br>Potensi belum didatangi <b>${rpP(r.rpBelum)}</b>`
        : 'tidak ada di wilayah Anda'}</span>
    </button>`;
  }).join('')}</div>
  <p class="sumber" style="margin-top:6px">Batang penuh berarti semua calon nasabah sudah didatangi. Garis tegak: rata-rata semua rantai (${angka(Math.round(rata))}%).</p>`;
}

function grafikDaerah(perDaerah, jumlah) {
  if (!perDaerah.length) return '<div class="empty">Belum ada daerah dengan cukup calon nasabah untuk diperingkat.</div>';
  return `<div class="dx-daerah">${perDaerah.map((d, i) => `
    <button class="dx-db" data-kab="${E(d.kabupaten)}">
      <span class="dx-dn"><b>${i + 1}. ${E(d.kabupaten.replace(/^Kabupaten /, 'Kab. '))}</b><small>${E(d.provinsi)}</small></span>
      <span class="dx-dt"><i style="width:${d.porsi_belum}%"></i></span>
      <span class="dx-dv"><b>${angka(d.porsi_belum, 0)}%</b><small>${angka(d.belum)} dari ${angka(d.terpetakan)} · ${rpP(d.rpBelum || 0)}</small></span>
    </button>`).join('')}</div>
  <p class="sumber" style="margin-top:6px">Persen calon nasabah yang belum didatangi. Daerah dengan kurang dari 8 calon nasabah tidak diurutkan.</p>`;
}

/* Periode potensi (mentoring 17 Nov 2026: "sekian juta rupiah transaksi dalam beberapa bulan"). */
let bulanPotensi = 1;
const rpP = (n) => rpS((n || 0) * bulanPotensi);
const labelPeriode = () => bulanPotensi === 1 ? 'per bulan' : `dalam ${bulanPotensi} bulan`;

async function layar_direksi() {
  const d = await api('direksi');
  S.data.direksi = d;
  /* Kartu bernilai rupiah ditulis ulang mengikuti periode yang dipilih. */
  const total = d.angka[0]?.nilai || 0;
  const kartu = d.angka.map(a => a.rp === undefined ? a : {
    ...a,
    satuan: a.nama === 'Calon nasabah' ? `potensi ${rpP(a.rp)} ${labelPeriode()}`
      : a.nama === 'Belum didatangi' ? `${angka(Math.round(total ? a.nilai / total * 100 : 0))}% · ${rpP(a.rp)} ${labelPeriode()}`
      : `${rpP(a.rp)} ${labelPeriode()} belum dipegang siapa pun`,
  });

  $('#isi').innerHTML = `<section class="tab direksi">
    <h1 class="hal">Ringkasan Eksekutif</h1>
    <p class="dx-per">Seluruh rantai · data per ${E(tanggalID(d.dataPer))} · angka contoh</p>
    ${caraBaca('direksi', [
      'Kalimat paling atas adalah kesimpulannya. Lima kotak di bawahnya angka utamanya, dengan rupiah potensinya; kotak berwarna perlu ditindaklanjuti.',
      'Resume menyebut siapa yang tertinggal dan siapa pemutus yang ditunggu. Di bawahnya: sampai tahap mana calon nasabah berjalan, rantai mana dan daerah mana yang tertinggal.',
      'Peta paling bawah menunjukkan di mana calon nasabah berada. Warna wilayah bisa porsi belum didatangi atau rupiah potensinya.',
    ])}

    <div class="dx-periode"><span>Potensi dihitung</span>${[1, 3, 6].map(b =>
      `<button class="chip${bulanPotensi === b ? ' on' : ''}" data-bln="${b}">${b === 1 ? 'per bulan' : b + ' bulan'}</button>`).join('')}
      ${d.potensi.jumlahKlaim ? `<span class="dx-klaim">· ${angka(d.potensi.jumlahKlaim)} klaim lapangan (${rpP(d.potensi.klaim)}) belum dihitung sampai diverifikasi</span>` : ''}</div>

    ${kepala({ ...d, angka: kartu }, 5)}
    <div id="dxResume"></div>

    <div class="dx-grid3">
      <div class="dx-kartu">
        <div class="dx-jd">Tahapan sampai dinilai layak</div>
        ${grafikCorong(d.corong)}
      </div>
      <div class="dx-kartu">
        <div class="dx-jd">Kemajuan kunjungan per rantai <span>klik untuk membuka</span></div>
        ${grafikRantai(d.perRantai)}
      </div>
      <div class="dx-kartu">
        <div class="dx-jd">Daerah yang paling tertinggal <span>klik untuk melihat di peta</span></div>
        ${grafikDaerah(d.perDaerah, d.jumlahDaerah)}
      </div>
    </div>

    <div class="dx-kartu dx-peta">
      <div class="dx-jd">Sebaran calon nasabah <span>warna: porsi belum didatangi · perbesar sampai desa (Pulau Jawa)</span></div>
      <div id="petaDireksi"><div class="empty">Memuat peta…</div></div>
    </div>

    <p class="sumber">Batas waktu kunjungan ${d.tenggat} hari adalah usulan tim, belum dikalibrasi.</p>
  </section>`;

  for (const b of document.querySelectorAll('[data-bln]')) b.onclick = () => { bulanPotensi = +b.dataset.bln; layar_direksi(); };
  blokResume($('#dxResume'));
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
      tinggi: window.innerWidth < 640 ? 360 : Math.max(440, Math.min(560, window.innerHeight - 240)),
      dasarAwal: 'jalan', metrikAwal: 'belum',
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
    if (!peta) return;
    /* Peta sekarang di bawah: gulir dulu ke peta, lalu dekati daerahnya. */
    $('#petaDireksi').scrollIntoView({ behavior: 'smooth', block: 'center' });
    peta.dekati(t => t.wilayah === b.dataset.kab);
  };
}
