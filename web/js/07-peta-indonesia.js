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
  const KODE_PROV_JAWA = ['31', '32', '33', '34', '35', '36'];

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

  let PROV = null, KAB = null, KEC = null;
  const DESA = {};
  async function provinsi() {
    return PROV ||= (await ambil('prov.json')).map(([n, g]) => unit('prov', n, n, g, { provinsi: n }));
  }
  async function kabupaten() {
    return KAB ||= (await ambil('kab.json')).map(([n, p, g]) => unit('kab', n + '|' + p, n, g, { provinsi: p, jawa: JAWA.has(p) }));
  }
  async function kecamatan() {
    if (KEC) return KEC;
    const mentah = await ambil('kec.json');
    KEC = mentah.map(k => unit('kec', k[0], k[1], k[3], { jawa: true }));
    KEC.indeks = Object.fromEntries(KEC.map(k => [k.kode, k]));
    return KEC;
  }
  async function desa(kodeProv) {
    if (DESA[kodeProv]) return DESA[kodeProv];
    const mentah = await ambil(`desa-${kodeProv}.json`);
    const kec = await kecamatan();
    const semua = [];
    for (const daftar of Object.values(mentah))
      for (const d of daftar) {
        const k = kec.indeks[d[0].slice(0, 6)];
        semua.push(unit('desa', d[0], d[1], d[4], { jawa: true, kecamatan: k ? k.nama : '', kelurahan: d[0].charAt(6) === '1' }));
      }
    return (DESA[kodeProv] = semua);
  }

  /* ---------- warna ---------- */
  const SKALA_JUMLAH = ['#fff3c4', '#fcd581', '#f7a541', '#e8702a', '#c7401a'];
  const SKALA_BELUM = ['#2a9d8f', '#8ab17d', '#e9c46a', '#f4a261', '#e76f51'];
  function warnaUnit(n, belum, metrik, maks) {
    if (!n) return null;
    if (metrik === 'belum') return SKALA_BELUM[Math.min(4, Math.floor((belum / n) * 5 - 1e-9))];
    const f = Math.log(n + 1) / Math.log(maks + 1);
    return SKALA_JUMLAH[Math.min(4, Math.floor(f * 5 - 1e-9))];
  }

  /* ---------- membuat satu peta ----------
     opsi.titik       daftar titik {lat,lng,lapisan,rantai,sudah,nama?,id?,wilayah}
     opsi.warnaTitik  fungsi titik -> warna
     opsi.legendaTitik [{warna,label}]
     opsi.ringkasTitik fungsi daftar titik -> html ringkas per kelompok (untuk panel wilayah)
     opsi.bukaPelaku  fungsi (id, rantai) dipanggil saat nama pelaku diklik
     opsi.tinggi      tinggi peta dalam piksel */
  async function buat(wadah, opsi) {
    const L = await muatLeaflet();
    const titik = opsi.titik.filter(t => t.lat && t.lng);
    wadah.innerHTML = `
      <div class="pi">
        <div class="pi-peta" style="height:${opsi.tinggi || 420}px"></div>
        <div class="pi-atas">
          <div class="pi-seg" data-grup="dasar">
            <button data-v="satelit" class="on">Satelit</button><button data-v="jalan">Jalan</button></div>
          <div class="pi-seg" data-grup="metrik">
            <button data-v="jumlah" class="on"><span class="pj">Jumlah calon nasabah</span><span class="pd">Jumlah</span></button><button data-v="belum"><span class="pj">Porsi belum didatangi</span><span class="pd">% belum</span></button></div>
        </div>
        <div class="pi-legenda"></div>
        <div class="pi-panel hidden"></div>
      </div>`;
    const el = wadah.querySelector('.pi-peta');
    const peta = L.map(el, { zoomSnap: .25, zoomDelta: .5, minZoom: 4, maxZoom: 18, attributionControl: false,
      preferCanvas: true, zoomControl: false });
    L.control.zoom({ position: 'bottomleft', zoomInTitle: 'Perbesar', zoomOutTitle: 'Perkecil' }).addTo(peta);
    const kanvas = L.canvas({ padding: .3 });
    let dasar = null, label = null, metrik = 'jumlah';

    function pasangDasar(jenis) {
      if (dasar) peta.removeLayer(dasar);
      if (label) peta.removeLayer(label);
      const d = DASAR[jenis];
      dasar = L.tileLayer(d.url, { maxZoom: d.maks, crossOrigin: true }).addTo(peta);
      label = d.label ? L.tileLayer(d.label, { maxZoom: d.maks, crossOrigin: true, opacity: .9 }).addTo(peta) : null;
      dasar.bringToBack();
      wadah.dataset.dasar = jenis;
      tulisLegenda();
    }

    /* titik pelaku: berisi = sudah didatangi, cincin = belum */
    const lapisTitik = L.layerGroup().addTo(peta);
    const jari = { L0: 7, L1: 5, L2: 3.6, L3: 2.6 };
    for (const t of titik) {
      const w = opsi.warnaTitik(t);
      const m = L.circleMarker([t.lat, t.lng], {
        renderer: kanvas, radius: jari[t.lapisan] || 3, weight: t.lapisan === 'L0' ? 2.5 : 1.4,
        color: t.lapisan === 'L0' ? '#ffffff' : w, fillColor: w,
        fillOpacity: t.sudah || t.lapisan === 'L0' ? .95 : .15, opacity: .95,
      });
      m.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        const isi = `<b>${E(t.nama || 'Pelaku (agregat)')}</b><br><span class="pi-k">${E(t.keterangan || '')}${E(t.wilayah || '')}</span>
          <br>${t.lapisan === 'L0' ? 'Anchor' : t.sudah ? 'Sudah didatangi' : 'Belum didatangi'}${t.lewat ? ' · <b style="color:#c7401a">lewat tenggat</b>' : ''}
          ${t.id && opsi.bukaPelaku ? `<br><a href="#" data-buka="${E(t.id)}" data-r="${E(t.rantai || '')}">Buka kartu pelaku →</a>` : ''}`;
        L.popup({ className: 'pi-pop', maxWidth: 260 }).setLatLng(e.latlng).setContent(isi).openOn(peta);
      });
      lapisTitik.addLayer(m);
    }
    peta.on('popupopen', (e) => {
      const a = e.popup.getElement().querySelector('[data-buka]');
      if (a) a.onclick = (ev) => { ev.preventDefault(); opsi.bukaPelaku(a.dataset.buka, a.dataset.r); };
    });

    /* wilayah: digambar ulang tiap kali peta berhenti digeser atau diperbesar */
    const lapisWilayah = L.layerGroup().addTo(peta);
    const hitungan = new Map();
    function hitung(u) {
      if (hitungan.has(u)) return hitungan.get(u);
      const isi = titik.filter(t => t.lapisan !== 'L0' && memuat(u, t));
      const h = { isi, n: isi.length, belum: isi.filter(t => !t.sudah).length };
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
          if (tk.id === 'kec') rinci = (await kecamatan()).filter(terlihat);
          else {
            /* Berkas desa dimuat per provinsi, hanya provinsi yang sedang terlihat. */
            const kecTerlihat = (await kecamatan()).filter(terlihat);
            const provPerlu = [...new Set(kecTerlihat.map(k => k.kode.slice(0, 2)))].filter(kp => KODE_PROV_JAWA.includes(kp));
            for (const kp of provPerlu) rinci.push(...(await desa(kp)).filter(terlihat));
          }
          unitTampil = [...luarJawa, ...rinci];
        }
      } catch (e) {
        tulisLegenda('Batas wilayah gagal dimuat: ' + e.message);
        return;
      }
      if (nomor !== giliran) return;   // sudah ada permintaan gambar yang lebih baru

      const maks = Math.max(1, ...unitTampil.map(u => hitung(u).n));
      lapisWilayah.clearLayers();
      for (const u of unitTampil) {
        const h = hitung(u);
        const isi = warnaUnit(h.n, h.belum, metrik, maks);
        const poli = L.polygon(u.g.map(c => c.map(([x, y]) => [y, x])), {
          renderer: kanvas, color: '#ffffff', weight: u.tingkat === 'desa' ? .6 : u.tingkat === 'kec' ? .8 : 1.1,
          opacity: wadah.dataset.dasar === 'satelit' ? .75 : .55,
          fillColor: isi || '#ffffff', fillOpacity: isi ? .48 : .02,
        });
        poli.on('click', () => bukaPanel(u, h));
        poli.on('mouseover', () => poli.setStyle({ weight: 2.4, opacity: 1 }));
        poli.on('mouseout', () => poli.setStyle({ weight: u.tingkat === 'desa' ? .6 : u.tingkat === 'kec' ? .8 : 1.1,
          opacity: wadah.dataset.dasar === 'satelit' ? .75 : .55 }));
        lapisWilayah.addLayer(poli);
      }
      lapisTitik.eachLayer(m => m.bringToFront && m.bringToFront());
      tulisLegenda();
    }

    function tulisLegenda(pesan) {
      const tk = tingkatKini() || TINGKAT[0];
      const skala = metrik === 'belum' ? SKALA_BELUM : SKALA_JUMLAH;
      const ujung = metrik === 'belum' ? ['0%', '100% belum'] : ['sedikit', 'banyak'];
      const catatanTingkat = tk.id === 'kec' || tk.id === 'desa'
        ? `<div class="pi-k">Rincian ${tk.nama.toLowerCase()} hanya tersedia di Pulau Jawa; di luar Jawa berhenti di kabupaten.</div>` : '';
      const atrTerbuka = wadah.querySelector('.pi-atr[open]') ? ' open' : '';
      wadah.querySelector('.pi-legenda').innerHTML = `
        <div class="pi-tk">Tingkat: <b>${tk.nama}</b> <span class="pi-k">· perbesar untuk turun</span></div>
        ${catatanTingkat}
        <div class="pi-skala">${skala.map(w => `<i style="background:${w}"></i>`).join('')}</div>
        <div class="pi-ujung"><span>${ujung[0]}</span><span>${ujung[1]}</span></div>
        <div class="pi-titik">${opsi.legendaTitik.map(l => `<span><i style="background:${l.warna}"></i>${E(l.label)}</span>`).join('')}</div>
        <div class="pi-k">● sudah didatangi · ○ belum</div>
        ${pesan ? `<div class="pi-k" style="color:#f4a261">${E(pesan)}</div>` : ''}
        <details class="pi-atr"${atrTerbuka}><summary>Sumber peta ▾</summary>
          ${E(DASAR[wadah.dataset.dasar || 'satelit'].atribusi)}. ${E(ATRIBUSI_BATAS)}</details>`;
    }

    function bukaPanel(u, h) {
      const panel = wadah.querySelector('.pi-panel');
      const sebutan = { prov: 'Provinsi', kab: '', kec: 'Kecamatan', desa: u.kelurahan ? 'Kelurahan' : 'Desa' }[u.tingkat];
      const sub = u.tingkat === 'desa' ? `Kec. ${u.kecamatan}` : u.tingkat === 'kab' ? u.provinsi : u.tingkat === 'kec' ? 'Pulau Jawa' : '';
      const nama = h.isi.filter(t => t.nama).sort((a, b) => (b.skor ?? 0) - (a.skor ?? 0) || Number(a.sudah) - Number(b.sudah)).slice(0, 6);
      panel.innerHTML = `
        <button class="pi-tutup" aria-label="Tutup">✕</button>
        <div class="pi-k">${E(sebutan)}</div>
        <b class="pi-nama">${E(u.nama)}</b>
        ${sub ? `<div class="pi-k">${E(sub)}</div>` : ''}
        ${h.n ? `<div class="pi-angka"><div><b>${angka(h.n)}</b><span>calon nasabah</span></div>
              <div><b>${angka(h.belum)}</b><span>belum didatangi</span></div>
              <div><b>${angka(Math.round(h.belum / h.n * 100))}%</b><span>porsi belum</span></div></div>
            ${opsi.ringkasTitik ? opsi.ringkasTitik(h.isi) : ''}
            ${nama.length ? `<div class="pi-k" style="margin-top:8px">Didatangi lebih dulu</div>
              ${nama.map(t => `<a href="#" class="pi-pel" data-buka="${E(t.id)}" data-r="${E(t.rantai || '')}">
                <span>${E(t.nama)}</span><em>${t.sudah ? 'sudah' : 'belum'}</em></a>`).join('')}` : ''}`
          : '<div class="pi-k" style="margin-top:8px">Belum ada calon nasabah yang terpetakan di wilayah ini.</div>'}
        <button class="btn sec sm pi-dekat">Perbesar ke wilayah ini</button>`;
      panel.classList.remove('hidden');
      panel.querySelector('.pi-tutup').onclick = () => panel.classList.add('hidden');
      panel.querySelector('.pi-dekat').onclick = () => peta.fitBounds([[u.b[1], u.b[0]], [u.b[3], u.b[2]]], { padding: [20, 20] });
      for (const a of panel.querySelectorAll('[data-buka]'))
        a.onclick = (ev) => { ev.preventDefault(); opsi.bukaPelaku && opsi.bukaPelaku(a.dataset.buka, a.dataset.r); };
    }

    for (const grup of wadah.querySelectorAll('.pi-seg')) {
      for (const b of grup.querySelectorAll('button')) b.onclick = () => {
        for (const x of grup.querySelectorAll('button')) x.classList.toggle('on', x === b);
        if (grup.dataset.grup === 'dasar') pasangDasar(b.dataset.v);
        else { metrik = b.dataset.v; gambar(); }
      };
    }

    pasangDasar('satelit');
    if (titik.length) peta.fitBounds(L.latLngBounds(titik.map(t => [t.lat, t.lng])), { padding: [24, 24], maxZoom: 9 });
    else peta.setView([-2.5, 118], 5);
    peta.on('moveend', gambar);
    await gambar();

    return {
      peta,
      /* Mendekat ke sekumpulan titik, dipakai saat satu daerah di tabel diklik. */
      dekati(saring) {
        const pilih = titik.filter(saring);
        if (pilih.length) peta.fitBounds(L.latLngBounds(pilih.map(t => [t.lat, t.lng])), { padding: [40, 40], maxZoom: 12 });
        wadah.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
    };
  }

  return { buat, muatLeaflet };
})();
