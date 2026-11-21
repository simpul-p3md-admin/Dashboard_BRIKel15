/* Peta Indonesia di atas citra satelit, bertingkat dari provinsi sampai desa.

   Cakupan batas wilayahnya tidak sama di semua tingkat, dan itu ditulis di legenda:
     provinsi, kabupaten/kota  seluruh Indonesia   geoBoundaries (OSM, ODbL; BPS/OCHA, CC BY 3.0 IGO)
     kecamatan, desa           Pulau Jawa saja     Kemendagri dan BIG 2019–2020, disederhanakan;
                                                   diolah dari repositori depfr/WEBGISATGAS
   Di luar Jawa peta berhenti di kabupaten, karena data terbuka kecamatan dan desa di luar
   Jawa belum ada yang siap pakai.

   Tingkat dipilih otomatis dari tingkat perbesaran. Warna wilayah dihitung di peramban dari
   titik pelaku yang jatuh di dalamnya, jadi tidak perlu kode wilayah yang cocok satu-satu
   antara basis data dan berkas batas. */
'use strict';

const PetaIndonesia = (() => {
  const LEAFLET = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
  const JAWA = new Set(['Jawa Barat', 'Banten', 'DKI Jakarta', 'Jawa Tengah', 'DI Yogyakarta', 'Jawa Timur']);

  const DASAR = {
    satelit: {
      nama: 'Satelit',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      label: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      atribusi: 'Citra satelit © Esri dan penyedia datanya', maks: 18,
    },
    jalan: {
      nama: 'Jalan', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      atribusi: '© OpenStreetMap contributors', maks: 19,
    },
  };
  const ATRIBUSI_BATAS = 'Batas provinsi dan kabupaten: geoBoundaries (OpenStreetMap, ODbL; BPS/OCHA, CC BY 3.0 IGO). '
    + 'Batas kecamatan dan desa Pulau Jawa: Kemendagri dan BIG 2019–2020 yang disederhanakan, diolah dari '
    + 'depfr/WEBGISATGAS. Bukan batas resmi.';

  const TINGKAT = [
    { id: 'prov', nama: 'Provinsi', dari: 0, sampai: 6.5 },
    { id: 'kab', nama: 'Kabupaten/kota', dari: 6.5, sampai: 9.5 },
    { id: 'kec', nama: 'Kecamatan', dari: 9.5, sampai: 11.5 },
    { id: 'desa', nama: 'Desa/kelurahan', dari: 11.5, sampai: 99 },
  ];

  /* ---------- memuat Leaflet sekali saja ---------- */
  let janjiLeaflet = null;
  function muatLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (janjiLeaflet) return janjiLeaflet;
    janjiLeaflet = new Promise((ok, gagal) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = LEAFLET + 'leaflet.min.css';
      document.head.appendChild(css);
      const js = document.createElement('script');
      js.src = LEAFLET + 'leaflet.min.js';
      js.onload = () => ok(window.L);
      js.onerror = () => { janjiLeaflet = null; gagal(new Error('Pustaka peta tidak bisa dimuat')); };
      document.head.appendChild(js);
      setTimeout(() => { if (!window.L) gagal(new Error('Pustaka peta terlalu lama dimuat')); }, 15000);
    });
    return janjiLeaflet;
  }

  /* ---------- berkas batas wilayah, dimuat sekali lalu disimpan ---------- */
  const simpanan = {};
  const ambil = (berkas) => (simpanan[berkas] ||= fetch('/peta/' + berkas).then(r => {
    if (!r.ok) throw new Error('Berkas batas ' + berkas + ' tidak ada');
    return r.json();
  }));

  /* Cincin disimpan sebagai selisih koordinat ×10⁻⁴ yang dijumlahkan dari nol. */
  function urai(e) {
    const c = []; let x = 0, y = 0;
    for (let i = 0; i < e.length; i += 2) { x += e[i]; y += e[i + 1]; c.push([x / 1e4, y / 1e4]); }
    return c;
  }
  function unit(tingkat, kode, nama, cincinMentah, ekstra = {}) {
    const g = cincinMentah.map(urai).filter(c => c.length > 2);
    const b = [180, 90, -180, -90];
    for (const c of g) for (const [x, y] of c) {
      if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
    }
    return { tingkat, kode, nama, g, b, ...ekstra };
  }
  function dalamCincin(lng, lat, c) {
    let ada = false;
    for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
      const [xi, yi] = c[i], [xj, yj] = c[j];
      if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) ada = !ada;
    }
    return ada;
  }
  const memuat = (u, t) => t.lng >= u.b[0] && t.lng <= u.b[2] && t.lat >= u.b[1] && t.lat <= u.b[3]
    && u.g.some(c => dalamCincin(t.lng, t.lat, c));

  /* Kecamatan dimuat per provinsi dan desa per kabupaten, hanya yang sedang terlihat
     (audit putaran 2: dulu satu berkas desa per provinsi, 1,8–2,4 MB sekali unduh di HP).
     indeks-jawa.json (5 KB) berisi kotak batas tiap provinsi dan kabupaten untuk memilihnya. */
  let PROV = null, KAB = null, INDEKS = null;
  const KEC = {}, DESA = {}, NAMA_KEC = {};
  async function provinsi() {
    return PROV ||= (await ambil('prov.json')).map(([n, g]) => unit('prov', n, n, g, { provinsi: n }));
  }
  async function kabupaten() {
    return KAB ||= (await ambil('kab.json')).map(([n, p, g]) => unit('kab', n + '|' + p, n, g, { provinsi: p, jawa: JAWA.has(p) }));
  }
  const indeksJawa = async () => INDEKS ||= await ambil('indeks-jawa.json');
  const potong = (b, bd) => b[0] < bd.getEast() && b[2] > bd.getWest() && b[1] < bd.getNorth() && b[3] > bd.getSouth();
  async function kecamatan(kodeProv) {
    if (KEC[kodeProv]) return KEC[kodeProv];
    const isi = (await ambil(`kec/${kodeProv}.json`)).map(k => unit('kec', k[0], k[1], k[3], { jawa: true }));
    for (const k of isi) NAMA_KEC[k.kode] = k.nama;
    return (KEC[kodeProv] = isi);
  }
  async function desa(kodeKab) {
    if (DESA[kodeKab]) return DESA[kodeKab];
    await kecamatan(kodeKab.slice(0, 2));   // untuk nama kecamatan di panel desa
    const isi = (await ambil(`desa/${kodeKab}.json`)).map(d => unit('desa', d[0], d[1], d[4],
      { jawa: true, kecamatan: NAMA_KEC[d[0].slice(0, 6)] || '', kelurahan: d[0].charAt(6) === '1' }));
    return (DESA[kodeKab] = isi);
  }

  /* ---------- warna ----------
     Satu warna bertingkat untuk jumlah (kuning muda ke jingga tua) dan hijau ke merah untuk porsi
     belum didatangi. Wilayah tanpa calon nasabah TIDAK diwarnai dan garisnya nyaris tak terlihat,
     supaya peta tidak tampak seperti jaring putih di atas seluruh Indonesia. */
  const SKALA_JUMLAH = ['#fde7a8', '#f8c76a', '#f1a243', '#e07a2e', '#c2521f'];
  const SKALA_BELUM = ['#2a9d8f', '#8ab17d', '#e9c46a', '#f4a261', '#e05a3a'];
  function warnaUnit(n, belum, metrik, maks) {
    if (!n) return null;
    if (metrik === 'belum') return SKALA_BELUM[Math.min(4, Math.floor((belum / n) * 5 - 1e-9))];
    const f = Math.log(n + 1) / Math.log(maks + 1);
    return SKALA_JUMLAH[Math.min(4, Math.floor(f * 5 - 1e-9))];
  }

  /* Peta dikunci ke Indonesia: sebelumnya ia membuka sampai Thailand dan Filipina. */
  const INDONESIA = [[-11.2, 94.6], [6.2, 141.2]];
  const BATAS_GESER = [[-15, 88], [10, 148]];
  /* Di bawah perbesaran ini titik usaha disembunyikan: seribuan titik di tingkat provinsi
     hanya menjadi gumpalan warna. Yang dibaca di tingkat itu adalah warna wilayahnya. */
  const ZOOM_TITIK = 6;

  /* ---------- membuat satu peta ----------
     opsi.titik        daftar titik {lat,lng,lapisan,rantai,sudah,nama?,id?,wilayah}
     opsi.warnaTitik   fungsi titik -> warna
     opsi.legendaTitik [{warna,label}]
     opsi.saring       [{id,label,warna}] — tombol "tampilkan hanya rantai ini" di atas peta
     opsi.ringkasTitik fungsi daftar titik -> html ringkas per kelompok (untuk panel wilayah)
     opsi.bukaPelaku   fungsi (id, rantai) dipanggil saat nama usaha diklik
     opsi.tinggi       tinggi peta dalam piksel
     opsi.sederhana    peta pelaksana: titik selalu tampil, langsung mendekat ke wilayahnya */
  async function buat(wadah, opsi) {
    const L = await muatLeaflet();
    const semuaTitik = opsi.titik.filter(t => t.lat && t.lng);
    let titik = semuaTitik;
    const saring = opsi.saring || null;
    /* Anchor tidak menerima status kunjungan (audit putaran 2): penanda sudah/belum dan
       pilihan "porsi belum didatangi" ikut disembunyikan. */
    const adaStatus = semuaTitik.some(t => 'sudah' in t);
    let rantaiTampil = '';
    const legendaKini = () => rantaiTampil && saring
      ? opsi.legendaTitik.filter(l => l.label === (saring.find(s => s.id === rantaiTampil) || {}).label)
      : opsi.legendaTitik;
    /* Peta dasar dan ukuran awal bisa dipilih per layar. Ringkasan Eksekutif memakai peta jalan yang
       tenang dan porsi belum didatangi (riset desain 17 Nov 2026: citra satelit menyaingi data di
       atasnya, dan warna wilayah semestinya menunjukkan rasio, bukan jumlah mentah). */
    const dasarAwal = opsi.dasarAwal || 'satelit';
    const adaRp = semuaTitik.some(t => t.rp);
    const metrikAwal = adaStatus && opsi.metrikAwal ? opsi.metrikAwal : 'jumlah';
    const garisStatus = adaStatus ? '<div class="pi-k">● sudah didatangi · ○ belum</div>' : '';
    wadah.innerHTML = `
      ${saring ? `<div class="pi-saring"><span>Tampilkan</span>
        <button data-sr="" class="on">Semua rantai</button>
        ${saring.map(s => `<button data-sr="${E(s.id)}"><i style="background:${s.warna}"></i>${E(s.label)}</button>`).join('')}</div>` : ''}
      <div class="pi">
        <div class="pi-peta" style="height:${opsi.tinggi || 480}px"></div>
        <div class="pi-atas">
          <div class="pi-seg" data-grup="dasar">
            <button data-v="satelit"${dasarAwal === 'satelit' ? ' class="on"' : ''}>Satelit</button><button data-v="jalan"${dasarAwal === 'jalan' ? ' class="on"' : ''}>Jalan</button></div>
          ${adaStatus ? `<div class="pi-seg" data-grup="metrik">
            <button data-v="jumlah"${metrikAwal === 'jumlah' ? ' class="on"' : ''}><span class="pj">Jumlah calon nasabah</span><span class="pd">Jumlah</span></button><button data-v="belum"${metrikAwal === 'belum' ? ' class="on"' : ''}><span class="pj">Porsi belum didatangi</span><span class="pd">% belum</span></button>${adaRp ? `<button data-v="potensi"${metrikAwal === 'potensi' ? ' class="on"' : ''}><span class="pj">Potensi belum didatangi</span><span class="pd">Rp</span></button>` : ''}</div>` : ''}
        </div>
        <div class="pi-legenda"></div>
        <div class="pi-panel hidden"></div>
      </div>`;
    const el = wadah.querySelector('.pi-peta');
    const peta = L.map(el, {
      zoomSnap: .25, zoomDelta: .5, minZoom: 4.5, maxZoom: 18, attributionControl: false,
      preferCanvas: true, zoomControl: false, maxBounds: BATAS_GESER, maxBoundsViscosity: .9,
    });
    L.control.zoom({ position: 'bottomleft', zoomInTitle: 'Perbesar', zoomOutTitle: 'Perkecil' }).addTo(peta);
    const kanvas = L.canvas({ padding: .3 });
    let dasar = null, label = null, metrik = metrikAwal;

    function pasangDasar(jenis) {
      if (dasar) peta.removeLayer(dasar);
      if (label) peta.removeLayer(label);
      const d = DASAR[jenis];
      dasar = L.tileLayer(d.url, { maxZoom: d.maks, crossOrigin: true }).addTo(peta);
      label = d.label ? L.tileLayer(d.label, { maxZoom: d.maks, crossOrigin: true, opacity: .85 }).addTo(peta) : null;
      dasar.bringToBack();
      wadah.dataset.dasar = jenis;
      tulisLegenda();
    }

    /* titik usaha: berisi = sudah didatangi, berlubang = belum */
    const lapisTitik = L.layerGroup();
    const jari = { L0: 7, L1: 5, L2: 3.8, L3: 2.8 };
    function gambarTitik() {
      lapisTitik.clearLayers();
      for (const t of titik) {
        const w = opsi.warnaTitik(t);
        const m = L.circleMarker([t.lat, t.lng], {
          renderer: kanvas, radius: (jari[t.lapisan] || 3) + (opsi.sederhana ? 3 : 0),
          weight: t.lapisan === 'L0' ? 2.5 : opsi.sederhana ? 2.5 : 1.5,
          /* Di peta jalan yang terang, titik berwarna muda diberi garis tepi gelap supaya tetap terlihat. */
          color: t.lapisan === 'L0' ? '#ffffff' : wadah.dataset.dasar === 'jalan' ? '#1f2937' : w, fillColor: w,
          fillOpacity: !adaStatus || t.sudah || t.lapisan === 'L0' ? .9 : opsi.sederhana ? .3 : .12, opacity: .95,
        });
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          const isi = `<b>${E(t.nama || 'Nama usaha tidak ditampilkan untuk peran Anda')}</b><br><span class="pi-k">${E(t.keterangan || '')}${E(t.wilayah || '')}</span>
            <br>${t.lapisan === 'L0' ? 'Perusahaan induk' : !adaStatus ? '' : t.sudah ? 'Sudah didatangi' : 'Belum didatangi'}${t.lewat ? ' · <b style="color:#c2521f">terlambat dikunjungi</b>' : ''}
            ${t.id && opsi.bukaPelaku ? `<br><a href="#" data-buka="${E(t.id)}" data-r="${E(t.rantai || '')}">${opsi.sederhana ? 'Catat hasil kunjungan →' : 'Buka kartu →'}</a>` : ''}`;
          L.popup({ className: 'pi-pop', maxWidth: 260 }).setLatLng(e.latlng).setContent(isi).openOn(peta);
        });
        lapisTitik.addLayer(m);
      }
    }
    const aturTitik = () => {
      const tampil = opsi.sederhana || peta.getZoom() >= ZOOM_TITIK;
      if (tampil && !peta.hasLayer(lapisTitik)) lapisTitik.addTo(peta);
      if (!tampil && peta.hasLayer(lapisTitik)) peta.removeLayer(lapisTitik);
    };
    peta.on('popupopen', (e) => {
      const a = e.popup.getElement().querySelector('[data-buka]');
      if (a) a.onclick = (ev) => { ev.preventDefault(); opsi.bukaPelaku(a.dataset.buka, a.dataset.r); };
    });

    /* wilayah: digambar ulang tiap kali peta berhenti digeser atau diperbesar */
    const lapisWilayah = L.layerGroup().addTo(peta);
    let hitungan = new Map();
    function hitung(u) {
      if (hitungan.has(u)) return hitungan.get(u);
      const isi = titik.filter(t => t.lapisan !== 'L0' && memuat(u, t));
      const h = { isi, n: isi.length, belum: isi.filter(t => !t.sudah).length,
        rpBelum: isi.filter(t => !t.sudah).reduce((s, t) => s + (t.rp || 0), 0) };
      hitungan.set(u, h);
      return h;
    }
    const tingkatKini = () => TINGKAT.find(t => peta.getZoom() >= t.dari && peta.getZoom() < t.sampai);
    let giliran = 0;

    async function gambar() {
      const nomor = ++giliran;
      const tk = tingkatKini();
      const bd = peta.getBounds();
      const terlihat = (u) => u.b[0] < bd.getEast() && u.b[2] > bd.getWest() && u.b[1] < bd.getNorth() && u.b[3] > bd.getSouth();
      let unitTampil = [];
      try {
        if (tk.id === 'prov') unitTampil = await provinsi();
        else if (tk.id === 'kab') unitTampil = (await kabupaten()).filter(terlihat);
        else {
          /* Di tingkat kecamatan dan desa, Pulau Jawa turun ke rinciannya,
             sedangkan wilayah di luar Jawa tetap tampil sebagai kabupaten. */
          const luarJawa = (await kabupaten()).filter(k => !k.jawa && terlihat(k));
          let rinci = [];
          const ind = await indeksJawa();
          if (tk.id === 'kec') {
            const provPerlu = Object.entries(ind.prov).filter(([, b]) => potong(b, bd)).map(([k]) => k);
            for (const kp of provPerlu) rinci.push(...(await kecamatan(kp)).filter(terlihat));
          } else {
            const kabPerlu = Object.entries(ind.kab).filter(([, b]) => potong(b, bd)).map(([k]) => k);
            for (const kk of kabPerlu) rinci.push(...(await desa(kk)).filter(terlihat));
          }
          unitTampil = [...luarJawa, ...rinci];
        }
      } catch (e) {
        tulisLegenda('Batas wilayah gagal dimuat: ' + e.message);
        return;
      }
      if (nomor !== giliran) return;   // sudah ada permintaan gambar yang lebih baru

      const maks = Math.max(1, ...unitTampil.map(u => metrik === 'potensi' ? hitung(u).rpBelum : hitung(u).n));
      const satelit = wadah.dataset.dasar === 'satelit';
      lapisWilayah.clearLayers();
      for (const u of unitTampil) {
        const h = hitung(u);
        /* Potensi (mentoring 17 Nov 2026): rupiah belanja ke anchor yang belum didatangi di wilayah itu. */
        const isi = metrik === 'potensi' ? (h.rpBelum ? warnaUnit(h.rpBelum, 0, 'jumlah', maks) : null) : warnaUnit(h.n, h.belum, metrik, maks);
        const tebal = u.tingkat === 'desa' ? .7 : u.tingkat === 'kec' ? .9 : 1.2;
        const gaya = isi
          ? { color: '#ffffff', weight: tebal, opacity: satelit ? .85 : .7, fillColor: isi, fillOpacity: opsi.sederhana ? .18 : .55 }
          : { color: '#ffffff', weight: .5, opacity: satelit ? .16 : .3, fillColor: '#ffffff', fillOpacity: 0 };
        const poli = L.polygon(u.g.map(c => c.map(([x, y]) => [y, x])), { renderer: kanvas, ...gaya });
        poli.on('click', () => bukaPanel(u, h));
        poli.on('mouseover', () => poli.setStyle({ weight: 2.6, opacity: 1 }));
        poli.on('mouseout', () => poli.setStyle({ weight: gaya.weight, opacity: gaya.opacity }));
        lapisWilayah.addLayer(poli);
      }
      aturTitik();
      lapisTitik.eachLayer(m => m.bringToFront && m.bringToFront());
      tulisLegenda();
    }

    function tulisLegenda(pesan) {
      const tk = tingkatKini() || TINGKAT[0];
      const skala = metrik === 'belum' ? SKALA_BELUM : SKALA_JUMLAH;
      const ujung = metrik === 'belum' ? ['semua sudah', 'semua belum'] : metrik === 'potensi' ? ['potensi kecil', 'potensi besar'] : ['sedikit', 'banyak'];
      const catatanTingkat = tk.id === 'kec' || tk.id === 'desa'
        ? `<div class="pi-k">Kecamatan dan desa hanya Pulau Jawa; di luar Jawa berhenti di kabupaten.</div>` : '';
      const titikTersembunyi = !opsi.sederhana && peta.getZoom() < ZOOM_TITIK;
      const atrTerbuka = wadah.querySelector('.pi-atr[open]') ? ' open' : '';
      if (opsi.sederhana) {
        /* Peta pelaksana: yang dibaca hanya titiknya, jadi legenda cukup warna rantai dan isi/berlubang. */
        wadah.querySelector('.pi-legenda').innerHTML = `
          <div class="pi-tk"><b>${angka(titik.filter(t => t.lapisan !== 'L0').length)}</b> calon nasabah</div>
          <div class="pi-titik">${legendaKini().map(l => `<span><i style="background:${l.warna}"></i>${E(l.label)}</span>`).join('')}</div>
          ${garisStatus}
          ${pesan ? `<div class="pi-k" style="color:#f4a261">${E(pesan)}</div>` : ''}`;
        return;
      }
      wadah.querySelector('.pi-legenda').innerHTML = `
        <div class="pi-tk"><b>${angka(titik.filter(t => t.lapisan !== 'L0').length)}</b> calon nasabah · tingkat <b>${tk.nama.toLowerCase()}</b></div>
        ${catatanTingkat}
        <div class="pi-skala">${skala.map(w => `<i style="background:${w}"></i>`).join('')}</div>
        <div class="pi-ujung"><span>${ujung[0]}</span><span>${ujung[1]}</span></div>
        ${titikTersembunyi
          ? '<div class="pi-k">Perbesar peta untuk melihat titik tiap usaha.</div>'
          : `<div class="pi-titik">${legendaKini().map(l => `<span><i style="background:${l.warna}"></i>${E(l.label)}</span>`).join('')}</div>
             ${garisStatus}`}
        ${pesan ? `<div class="pi-k" style="color:#f4a261">${E(pesan)}</div>` : ''}
        <details class="pi-atr"${atrTerbuka}><summary>Sumber peta ▾</summary>
          ${E(DASAR[wadah.dataset.dasar || 'satelit'].atribusi)}. ${E(ATRIBUSI_BATAS)}</details>`;
    }

    function bukaPanel(u, h) {
      const panel = wadah.querySelector('.pi-panel');
      const sebutan = { prov: 'Provinsi', kab: '', kec: 'Kecamatan', desa: u.kelurahan ? 'Kelurahan' : 'Desa' }[u.tingkat];
      const sub = u.tingkat === 'desa' ? `Kec. ${u.kecamatan}` : u.tingkat === 'kab' ? u.provinsi : u.tingkat === 'kec' ? 'Pulau Jawa' : '';
      const nama = h.isi.filter(t => t.nama).sort((a, b) => Number(a.sudah) - Number(b.sudah) || (b.skor ?? 0) - (a.skor ?? 0)).slice(0, 6);
      panel.innerHTML = `
        <button class="pi-tutup" aria-label="Tutup">✕</button>
        <div class="pi-k">${E(sebutan)}</div>
        <b class="pi-nama">${E(u.nama)}</b>
        ${sub ? `<div class="pi-k">${E(sub)}</div>` : ''}
        ${h.n ? `<div class="pi-angka"><div><b>${angka(h.n)}</b><span>calon nasabah</span></div>
              ${adaStatus ? `<div><b>${angka(h.belum)}</b><span>belum didatangi</span></div>` : ''}</div>
            ${opsi.ringkasTitik ? opsi.ringkasTitik(h.isi) : ''}
            ${nama.length ? `<div class="pi-k" style="margin-top:10px">${adaStatus ? 'Belum didatangi lebih dulu' : 'Usaha di wilayah ini'}</div>
              ${nama.map(t => `<a href="#" class="pi-pel" data-buka="${E(t.id)}" data-r="${E(t.rantai || '')}">
                <span>${E(t.nama)}</span>${adaStatus ? `<em>${t.sudah ? 'sudah' : 'belum'}</em>` : ''}</a>`).join('')}` : ''}`
          : '<div class="pi-k" style="margin-top:8px">Tidak ada calon nasabah di wilayah ini.</div>'}
        <button class="btn sec sm pi-dekat">Perbesar ke wilayah ini</button>`;
      panel.classList.remove('hidden');
      panel.querySelector('.pi-tutup').onclick = () => panel.classList.add('hidden');
      panel.querySelector('.pi-dekat').onclick = () => peta.fitBounds([[u.b[1], u.b[0]], [u.b[3], u.b[2]]], { padding: [20, 20] });
      for (const a of panel.querySelectorAll('[data-buka]'))
        a.onclick = (ev) => { ev.preventDefault(); opsi.bukaPelaku && opsi.bukaPelaku(a.dataset.buka, a.dataset.r); };
    }

    /* Mendekat ke titik yang sedang tampil. Bila sebarannya selebar Indonesia, tampilkan
       Indonesia utuh; bila sempit (satu rantai di Jawa Timur), perbesar ke situ. */
    function pasDenganTitik(maksZoom = 10) {
      const t = titik.filter(x => x.lapisan !== 'L0').length ? titik.filter(x => x.lapisan !== 'L0') : titik;
      if (!t.length) return peta.fitBounds(INDONESIA);
      const bt = L.latLngBounds(t.map(x => [x.lat, x.lng]));
      if (bt.getEast() - bt.getWest() > 22) peta.fitBounds(INDONESIA, { padding: [10, 10] });
      else peta.fitBounds(bt, { padding: [36, 36], maxZoom: maksZoom });
    }

    for (const grup of wadah.querySelectorAll('.pi-seg')) {
      for (const b of grup.querySelectorAll('button')) b.onclick = () => {
        for (const x of grup.querySelectorAll('button')) x.classList.toggle('on', x === b);
        if (grup.dataset.grup === 'dasar') { pasangDasar(b.dataset.v); gambar(); }
        else { metrik = b.dataset.v; gambar(); }
      };
    }
    for (const b of wadah.querySelectorAll('[data-sr]')) b.onclick = () => {
      for (const x of wadah.querySelectorAll('[data-sr]')) x.classList.toggle('on', x === b);
      rantaiTampil = b.dataset.sr;
      titik = b.dataset.sr ? semuaTitik.filter(t => t.rantai === b.dataset.sr) : semuaTitik;
      hitungan = new Map();
      wadah.querySelector('.pi-panel').classList.add('hidden');
      gambarTitik();
      pasDenganTitik(9);
      gambar();
    };

    pasangDasar(dasarAwal);
    gambarTitik();
    if (opsi.sederhana) pasDenganTitik(13); else pasDenganTitik(9);
    peta.on('moveend', gambar);
    await gambar();

    return {
      peta,
      /* Mendekat ke sekumpulan titik, dipakai saat satu daerah di tabel diklik. */
      dekati(cocok) {
        const pilih = titik.filter(cocok);
        if (pilih.length) peta.fitBounds(L.latLngBounds(pilih.map(t => [t.lat, t.lng])), { padding: [40, 40], maxZoom: 12 });
        wadah.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
    };
  }

  return { buat, muatLeaflet };
})();
