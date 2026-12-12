/* Tambah data (keputusan Rafi, 17 Nov 2026).
   Yang menambah adalah yang paling tahu datanya:
     RM CB  : membuat rantai baru dan mengunggah daftar jaringan dari anchor (layar ini)
     Mantri : menambah usaha temuan lapangan dan menandai lokasi dengan GPS (layar Kunjungan)
     Admin  : menambah unit BRI dan petugasnya (layar ini, bagian bawah)
   Nama kabupaten dicocokkan di sini dengan berkas batas wilayah yang sama dengan peta, lalu
   titiknya diacak di dalam kabupaten itu dan ditandai "perkiraan" sampai Mantri menandainya
   dengan GPS di tempat. */
'use strict';

/* ---------- wilayah: nama kabupaten dan titik perkiraan ---------- */
const Wilayah = (() => {
  let data = null;
  const urai = (e) => { const c = []; let x = 0, y = 0; for (let i = 0; i < e.length; i += 2) { x += e[i]; y += e[i + 1]; c.push([x / 1e4, y / 1e4]); } return c; };
  const bersih = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  async function muat() {
    if (data) return data;
    const mentah = await (await fetch('/peta/kab.json')).json();
    data = mentah.map(([nama, provinsi, g]) => ({
      nama, provinsi, kunci: bersih(nama),
      resmi: /^Kota /.test(nama) ? nama : 'Kabupaten ' + nama,
      cincin: g.map(urai).filter(c => c.length > 2),
    }));
    return data;
  }
  /* "Kab. Karawang", "Kabupaten Karawang", dan "Karawang" sama-sama Kabupaten Karawang;
     "Kota Bekasi" tetap kota. */
  function cari(teks) {
    let k = bersih(teks).replace(/^(kabupaten|kab)\s+/, '').replace(/^kota (administrasi|adm)\s+/, 'kota ');
    if (!k || !data) return null;
    return data.find(w => w.kunci === k) || data.find(w => w.kunci === 'kota ' + k) || null;
  }
  const didalam = (x, y, cincin) => {
    let isi = false;
    for (const c of cincin) for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
      const [xi, yi] = c[i], [xj, yj] = c[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) isi = !isi;
    }
    return isi;
  };
  function titik(w) {
    const semua = w.cincin.flat();
    const xs = semua.map(p => p[0]), ys = semua.map(p => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (let i = 0; i < 300; i++) {
      const x = x0 + Math.random() * (x1 - x0), y = y0 + Math.random() * (y1 - y0);
      if (didalam(x, y, w.cincin)) return { lat: +y.toFixed(5), lng: +x.toFixed(5) };
    }
    return { lat: +((y0 + y1) / 2).toFixed(5), lng: +((x0 + x1) / 2).toFixed(5) };
  }
  /* Pulau Jawa punya batas kecamatan (dipakai peta). Bila kolom kecamatan diisi dan cocok,
     titik perkiraan diacak di dalam kecamatan itu, bukan di seluruh kabupaten, supaya unit
     terdekatnya lebih tepat. */
  const KODE_PROV_JAWA = { 'dki jakarta': '31', 'jawa barat': '32', 'jawa tengah': '33', 'di yogyakarta': '34',
    'daerah istimewa yogyakarta': '34', 'jawa timur': '35', banten: '36' };
  const kec = {};
  async function cariKec(w, teksKec) {
    const kode = KODE_PROV_JAWA[bersih(w.provinsi)];
    const k = bersih(teksKec).replace(/^(kecamatan|kec)\s+/, '');
    if (!kode || !k) return null;
    try {
      kec[kode] ||= (await (await fetch(`/peta/kec/${kode}.json`)).json())
        .map(([, nama, , g]) => ({ kunci: bersih(nama), cincin: g.map(urai).filter(c => c.length > 2) }));
    } catch { return null; }
    /* Nama kecamatan bisa kembar di kabupaten lain. Kecamatan dianggap milik kabupaten ini bila
       sebagian besar titik batasnya di dalam kabupaten (titik pertama saja bisa jatuh tepat di
       garis batas, misalnya kecamatan pesisir). */
    const milik = (x) => {
      const t = x.cincin[0], langkah = Math.max(1, Math.floor(t.length / 24));
      let dalam = 0, n = 0;
      for (let i = 0; i < t.length; i += langkah) { n++; if (didalam(t[i][0], t[i][1], w.cincin)) dalam++; }
      return dalam / n >= 0.4;
    };
    return kec[kode].find(x => x.kunci === k && milik(x)) || null;
  }
  /* Bentuk yang dikirim ke server: kabupaten resmi, provinsi, dan titik perkiraan. */
  async function tempat(teks, teksKec) {
    const w = cari(teks);
    if (!w) return null;
    const dalamKec = teksKec ? await cariKec(w, teksKec) : null;
    return { kabupaten_kota: w.resmi, provinsi: w.provinsi, ...titik(dalamKec || w) };
  }
  const datalist = (id) => `<datalist id="${id}">${(data || []).map(w => `<option value="${E(w.resmi)}">${E(w.provinsi)}</option>`).join('')}</datalist>`;
  return { muat, cari, tempat, datalist };
})();

/* ---------- GPS HP ---------- */
function ambilGps() {
  return new Promise((ok, gagal) => {
    if (!navigator.geolocation) return gagal(new Error('HP ini tidak bisa membaca lokasi'));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, akurasi: p.coords.accuracy }),
      (e) => gagal(new Error(e.code === 1 ? 'Izin lokasi ditolak. Izinkan lokasi untuk situs ini di pengaturan peramban.'
        : e.code === 3 ? 'GPS belum dapat sinyal. Coba lagi di luar ruangan.' : 'Lokasi tidak bisa dibaca. Coba lagi.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}

/* ---------- berkas CSV ---------- */
const KOLOM_TEMPLATE = ['jenis', 'nama_usaha', 'ambil_dari', 'alamat', 'desa', 'kecamatan', 'kabupaten_kota', 'provinsi',
  'belanja_per_bulan', 'kali_belanja_per_bulan', 'tahun_berdiri', 'potensi_casa', 'potensi_pinjaman'];
const SINONIM_KOLOM = {
  jenis: 'jenis', tingkat: 'jenis', nama_usaha: 'nama', nama: 'nama', ambil_dari: 'induk', induk: 'induk',
  alamat: 'alamat', desa: 'desa', kelurahan: 'desa', desa_kelurahan: 'desa', kecamatan: 'kecamatan',
  kabupaten_kota: 'kab', kabupaten: 'kab', kota: 'kab', kab_kota: 'kab', provinsi: 'provinsi',
  belanja_per_bulan: 'belanja', belanja: 'belanja', kali_belanja_per_bulan: 'kali_belanja', kali_belanja: 'kali_belanja',
  tahun_berdiri: 'tahun_berdiri',
  /* Potensi dalam rupiah, boleh kosong (mentoring 4, 9 Des 2026). */
  potensi_casa: 'potensi_casa', casa: 'potensi_casa', potensi_simpanan: 'potensi_casa',
  potensi_pinjaman: 'potensi_pinjaman', pinjaman: 'potensi_pinjaman', potensi_kredit: 'potensi_pinjaman',
};

function bacaCsv(teks) {
  teks = teks.replace(/^﻿/, '');
  const awal = teks.split(/\r?\n/)[0] || '';
  const pemisah = [';', ',', '\t'].sort((a, b) => awal.split(b).length - awal.split(a).length)[0];
  const baris = []; let sel = '', isi = [], kutip = false;
  for (let i = 0; i < teks.length; i++) {
    const h = teks[i];
    if (kutip) {
      if (h === '"' && teks[i + 1] === '"') { sel += '"'; i++; }
      else if (h === '"') kutip = false;
      else sel += h;
    } else if (h === '"') kutip = true;
    else if (h === pemisah) { isi.push(sel); sel = ''; }
    else if (h === '\n' || h === '\r') {
      if (h === '\r' && teks[i + 1] === '\n') i++;
      isi.push(sel); sel = ''; if (isi.some(s => s.trim())) baris.push(isi); isi = [];
    } else sel += h;
  }
  isi.push(sel); if (isi.some(s => s.trim())) baris.push(isi);
  if (baris.length < 2) throw new Error('Berkas tidak berisi data. Baris pertama judul kolom, data mulai baris kedua.');
  const judul = baris[0].map(j => SINONIM_KOLOM[j.trim().toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '')] || null);
  for (const wajib of ['jenis', 'nama', 'kab'])
    if (!judul.includes(wajib)) throw new Error(`Kolom ${wajib === 'kab' ? 'kabupaten_kota' : wajib === 'nama' ? 'nama_usaha' : wajib} tidak ada. Pakai template.`);
  return baris.slice(1).map(b => Object.fromEntries(judul.map((k, i) => [k, (b[i] || '').trim()]).filter(([k]) => k)));
}

function unduhTemplate(r) {
  const contoh = [
    [r.l1, `${r.l1} Contoh Jaya`, '', 'Jl. Raya No. 1', 'Sukamaju', 'Cilamaya Wetan', 'Karawang', 'Jawa Barat', '120', '4', '2008'],
    [r.l2, `${r.l2} Contoh Makmur`, `${r.l1} Contoh Jaya`, 'Jl. Pasar No. 5', 'Sukamaju', 'Cilamaya Wetan', 'Karawang', 'Jawa Barat', '8,5', '6', '2015'],
    [r.l3, `${r.l3} Contoh Sejahtera`, `${r.l2} Contoh Makmur`, 'Dusun Krajan', 'Sukamaju', 'Cilamaya Wetan', 'Karawang', 'Jawa Barat', '0,4', '2', '2019'],
  ];
  const sel = (s) => /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  const isi = '﻿' + [KOLOM_TEMPLATE, ...contoh].map(b => b.map(sel).join(';')).join('\r\n') + '\r\n';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([isi], { type: 'text/csv;charset=utf-8' }));
  a.download = `template-daftar-${r.nama.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- layar Tambah data (RM CB, Admin) ---------- */
let tambahRantai = null;
let unggahan = null;   // { berkas, baris, hasil }

async function layar_tambah() {
  const admin = S.saya.peran === 'ADMIN';
  const [d] = await Promise.all([api('daftarRantai'), Wilayah.muat()]);
  const daftar = d.kartu;
  if (!tambahRantai || !daftar.some(r => r.id === tambahRantai)) tambahRantai = d.aktif;
  const r = daftar.find(x => x.id === tambahRantai) || daftar[0];
  const sebut = { l1: r.lapisan[0], l2: r.lapisan[1], l3: r.lapisan[2], nama: r.nama };

  $('#isi').innerHTML = `<section class="tab tambah">
    <h1 class="hal">Tambah data</h1>
    ${caraBaca('tambah', [
      'Daftar jaringan datang dari anchor lewat RM Corporate Banking: unduh template, isi atau tempel daftar dari anchor, lalu unggah.',
      'Sebelum disimpan, aplikasi menunjukkan berapa usaha yang siap masuk dan baris mana yang perlu diperbaiki. Usaha yang sudah ada dilewati, tidak ditimpa.',
      'Titik di peta mula-mula perkiraan di dalam kabupatennya. Mantri menandai titik yang tepat dengan GPS saat berkunjung.',
    ])}

    <div class="tb-blok">
      <h2>Unggah daftar dari anchor</h2>
      <label class="lb" for="tbRantai">Rantai</label>
      <div class="tb-baris">
        <select id="tbRantai">${daftar.map(x => `<option value="${E(x.id)}"${x.id === r.id ? ' selected' : ''}>${E(x.nama)} · ${angka(x.terpetakan)} usaha terdata</option>`).join('')}</select>
        <button class="btn sec" id="tbKeBaru">Rantai baru</button>
      </div>
      <ol class="tb-langkah">
        <li><span>Unduh template untuk ${E(r.nama)}. Kolom <b>jenis</b> diisi ${E(sebut.l1)}, ${E(sebut.l2)}, atau ${E(sebut.l3)}.
          Kolom <b>ambil_dari</b> diisi nama usaha di atasnya.</span>
          <button class="btn sec sm" id="tbTemplate">Unduh template</button></li>
        <li><span>Simpan sebagai CSV dari Excel, lalu pilih berkasnya. Paling banyak 500 baris sekali unggah.</span>
          <button class="btn sec sm" id="tbPilih">Pilih berkas CSV</button>
          <input type="file" id="tbBerkas" accept=".csv,text/csv" hidden></li>
      </ol>
      <div id="tbHasil"></div>
    </div>

    <details class="lk-rinci tb-blok" id="tbBaru"><summary>Buat rantai baru</summary>
      <p class="sumber">Dipakai saat BRI mulai bekerja sama dengan anchor baru. Sesudah dibuat, unggah daftar jaringannya di atas.</p>
      <div class="tb-form">
        <div><label class="lb" for="rbAnchor">Nama anchor</label><input type="text" id="rbAnchor" placeholder="mis. Indofood"></div>
        <div><label class="lb" for="rbSektor">Sektor</label><input type="text" id="rbSektor" placeholder="mis. Barang konsumsi"></div>
        <div><label class="lb" for="rbL1">Sebutan tingkat 1</label><input type="text" id="rbL1" placeholder="Distributor"></div>
        <div><label class="lb" for="rbL2">Sebutan tingkat 2</label><input type="text" id="rbL2" placeholder="Toko grosir"></div>
        <div><label class="lb" for="rbL3">Sebutan tingkat 3</label><input type="text" id="rbL3" placeholder="Warung"></div>
        <div><label class="lb" for="rbSatuan">Satuan belanja</label><input type="text" id="rbSatuan" placeholder="ton, karton, koli" value="ton"></div>
        <div class="penuh"><label class="lb" for="rbKantor">Kabupaten/kota kantor pusat anchor</label>
          <input type="text" id="rbKantor" list="dlKab" placeholder="mis. Kota Jakarta Selatan" autocomplete="off"></div>
      </div>
      <button class="btn sec" id="rbSimpan" style="margin-top:12px">Buat rantai</button>
    </details>

    ${admin ? '<div class="tb-blok" id="tbAdmin"><div class="empty">Memuat unit…</div></div><div class="tb-blok" id="tbWilayah"><div class="empty">Memuat wilayah kerja…</div></div>' : ''}
    ${Wilayah.datalist('dlKab')}
  </section>`;

  $('#tbRantai').onchange = (e) => { tambahRantai = e.target.value; unggahan = null; layar_tambah(); };
  $('#tbKeBaru').onclick = () => { const b = $('#tbBaru'); b.open = true; b.scrollIntoView({ behavior: 'smooth' }); $('#rbAnchor').focus(); };
  $('#tbTemplate').onclick = () => unduhTemplate(sebut);
  $('#tbPilih').onclick = () => $('#tbBerkas').click();
  $('#tbBerkas').onchange = async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      const baris = bacaCsv(await f.text());
      unggahan = { berkas: f.name, rantai: r.id, baris };
      await periksaUnggahan(false);
    } catch (err) { toast(err.message, true); }
    e.target.value = '';
  };
  if (unggahan && unggahan.rantai === r.id && unggahan.hasil) gambarHasilUnggah(unggahan.hasil);

  $('#rbSimpan').onclick = async (ev) => {
    const kantor = await Wilayah.tempat($('#rbKantor').value);
    if (!kantor) return toast('Kabupaten/kota kantor pusat tidak dikenali. Pilih dari daftar.', true);
    ev.target.disabled = true;
    try {
      const h = await api('buatRantai', { anchor: $('#rbAnchor').value, sektor: $('#rbSektor').value, satuan: $('#rbSatuan').value,
        l1: $('#rbL1').value, l2: $('#rbL2').value, l3: $('#rbL3').value, kantorPusat: kantor });
      toast(`Rantai ${h.nama} dibuat`);
      tambahRantai = h.id; unggahan = null;
      S.saya = await api('saya'); tulisKepalaRantai();
      await layar_tambah();
    } catch (e) { toast(e.message, true); ev.target.disabled = false; }
  };

  if (admin) { await gambarAdminUnit(); await gambarWilayahKerja($('#tbWilayah')); }
}

/* Baris CSV menjadi bentuk yang dikirim ke server: kabupaten dicocokkan di sini. */
async function siapkanBaris(b) {
  const t = await Wilayah.tempat(b.kab, b.kecamatan);
  return {
    jenis: b.jenis, nama: b.nama, induk: b.induk, alamat: b.alamat, desa: b.desa, kecamatan: b.kecamatan,
    belanja: b.belanja, kali_belanja: b.kali_belanja, tahun_berdiri: b.tahun_berdiri,
    potensi_casa: b.potensi_casa, potensi_pinjaman: b.potensi_pinjaman,
    kab_asli: b.kab, ...(t || { kabupaten_kota: '', provinsi: '' }),
  };
}

async function periksaUnggahan(simpan) {
  const wadah = $('#tbHasil');
  wadah.innerHTML = `<div class="empty">${simpan ? 'Menyimpan…' : 'Memeriksa berkas…'}</div>`;
  try {
    if (!unggahan.kirim) { unggahan.kirim = []; for (const b of unggahan.baris) unggahan.kirim.push(await siapkanBaris(b)); }
    const h = await api('unggahDaftar', unggahan.rantai, unggahan.kirim, simpan);
    if (simpan) {
      toast(`${angka(h.siap)} usaha tersimpan`);
      unggahan = null;
      S.saya = await api('saya'); tulisKepalaRantai();
      await layar_tambah();
      $('#tbHasil').innerHTML = `<div class="info ok">${angka(h.siap)} usaha dari daftar anchor tersimpan.
        Usaha di tingkat paling bawah langsung masuk daftar unit terdekatnya; Kepala Unit membagikannya ke Mantri.</div>`;
      return;
    }
    unggahan.hasil = h;
    gambarHasilUnggah(h);
  } catch (e) { wadah.innerHTML = `<div class="info warn">${E(e.message)}</div>`; }
}

function gambarHasilUnggah(h) {
  const wadah = $('#tbHasil');
  const kalimat = [`${angka(h.siap)} usaha siap disimpan.`,
    h.jumlahMasalah ? `${angka(h.jumlahMasalah)} baris perlu diperbaiki dan tidak ikut disimpan.` : '',
    h.jumlahDilewati ? `${angka(h.jumlahDilewati)} sudah ada dan akan dilewati.` : ''].filter(Boolean).join(' ');
  wadah.innerHTML = `<div class="tb-pratinjau">
    <div class="tb-berkas">${E(unggahan.berkas)} · ${angka(unggahan.baris.length)} baris</div>
    <div class="kepala"><p class="ins">${E(kalimat)}</p>
      <div class="angka3">${h.perJenis.map(j => `<div class="kpi"><span>${E(j.sebutan)}</span><b>${angka(j.jumlah)}</b><small>siap masuk</small></div>`).join('')}</div></div>
    ${h.jumlahMasalah ? `<h3>Perlu diperbaiki</h3>
      <div class="tbl"><table><thead><tr><th class="r">Baris</th><th>Nama usaha</th><th>Yang perlu diperbaiki</th></tr></thead>
        <tbody>${h.masalah.map(m => `<tr><td class="r">${m.no}</td><td>${E(m.nama)}</td><td style="white-space:normal">${E(m.alasan)}</td></tr>`).join('')}</tbody></table></div>
      ${h.jumlahMasalah > h.masalah.length ? `<p class="sumber">Menampilkan ${h.masalah.length} pertama dari ${angka(h.jumlahMasalah)}.</p>` : ''}` : ''}
    ${h.jumlahDilewati ? `<details class="lk-rinci"><summary>Sudah ada, dilewati (${angka(h.jumlahDilewati)})</summary>
      <div class="tbl"><table><tbody>${h.dilewati.map(m => `<tr><td class="r">${m.no}</td><td>${E(m.nama)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
    <div class="tb-aksi">
      <button class="btn pri" id="tbSimpan"${h.siap ? '' : ' disabled'}>${h.siap ? `Simpan ${angka(h.siap)} usaha` : 'Tidak ada yang bisa disimpan'}</button>
      <button class="btn sec" id="tbUlang">Pilih berkas lain</button>
    </div>
  </div>`;
  $('#tbSimpan').onclick = (ev) => { ev.target.disabled = true; periksaUnggahan(true); };
  $('#tbUlang').onclick = () => $('#tbBerkas').click();
}

/* ---------- Admin: unit BRI dan petugas ---------- */
async function gambarAdminUnit() {
  const w = $('#tbAdmin');
  const d = await api('daftarUnit');
  const petugasPer = {};
  for (const p of d.petugas) (petugasPer[p.unit] ||= []).push(p);
  w.innerHTML = `<h2>Unit BRI dan petugas</h2>
    <p class="sumber">Calon nasabah baru diserahkan ke unit terdekat dari titiknya. Petugas baru langsung bisa masuk dengan PIN yang dibuat di sini.</p>
    <div class="tb-dua">
      <div>
        <h3>Tambah unit</h3>
        <label class="lb" for="unNama">Nama unit</label><input type="text" id="unNama" placeholder="mis. Unit Rengasdengklok">
        <label class="lb" for="unKc">Kantor cabang induk</label><input type="text" id="unKc" placeholder="mis. KC Karawang">
        <label class="lb" for="unKab">Kabupaten/kota</label><input type="text" id="unKab" list="dlKab" autocomplete="off" placeholder="mis. Karawang">
        <button class="btn sec" id="unSimpan" style="margin-top:12px">Tambah unit</button>
      </div>
      <div>
        <h3>Tambah petugas</h3>
        <label class="lb" for="ptNama">Nama</label><input type="text" id="ptNama" placeholder="Nama lengkap">
        <label class="lb" for="ptPeran">Peran</label>
        <select id="ptPeran"><option value="MANTRI">Mantri</option><option value="KEPALA_UNIT">Kepala Unit</option>
          <option value="RM_CABANG">RM Cabang (kantor cabang dari unit yang dipilih)</option><option value="CABANG">Pimpinan Cabang (kantor cabang dari unit yang dipilih)</option></select>
        <label class="lb" for="ptUnit">Unit</label>
        <select id="ptUnit">${d.unit.map(u => `<option value="${E(u.nama_unit)}">${E(u.nama_unit)} · ${E(u.kabupaten_kota.replace(/^Kabupaten /, 'Kab. '))}</option>`).join('')}</select>
        <button class="btn sec" id="ptSimpan" style="margin-top:12px">Tambah petugas</button>
        <div id="ptHasil"></div>
      </div>
    </div>
    <details class="lk-rinci"><summary>Semua unit (${angka(d.unit.length)})</summary>
      <div class="tbl"><table><thead><tr><th>Unit</th><th>Kantor cabang</th><th>Wilayah</th><th>Petugas</th><th class="r">Calon nasabah</th></tr></thead>
        <tbody>${d.unit.map(u => `<tr><td><b>${E(u.nama_unit)}</b></td><td>${E(u.kantor_cabang)}</td>
          <td>${E(u.kabupaten_kota.replace(/^Kabupaten /, 'Kab. '))}<span class="sub">${E(u.provinsi)}</span></td>
          <td style="white-space:normal">${(petugasPer[u.nama_unit] || []).map(p => `${E(p.nama.replace(' (contoh)', ''))} <span class="sub" style="display:inline">${E(p.namaPeran)}</span>`).join('<br>') || '<span class="sub" style="display:inline">belum ada</span>'}</td>
          <td class="r">${angka(u.calon)}</td></tr>`).join('')}</tbody></table></div></details>`;

  $('#unSimpan').onclick = async (ev) => {
    const tempat = await Wilayah.tempat($('#unKab').value);
    if (!tempat) return toast('Kabupaten/kota tidak dikenali. Pilih dari daftar.', true);
    /* Titik unit diletakkan di dalam kabupatennya; cukup untuk menentukan unit terdekat. */
    ev.target.disabled = true;
    try {
      const h = await api('tambahUnit', { nama: $('#unNama').value, kantorCabang: $('#unKc').value, tempat });
      toast(`${h.nama} ditambahkan`);
      await gambarAdminUnit();
    } catch (e) { toast(e.message, true); ev.target.disabled = false; }
  };
  $('#ptSimpan').onclick = async (ev) => {
    ev.target.disabled = true;
    try {
      const h = await api('tambahPetugas', { nama: $('#ptNama').value, peran: $('#ptPeran').value, unit: $('#ptUnit').value });
      await gambarAdminUnit();
      $('#ptHasil').innerHTML = `<div class="info ok"><b>${E(h.nama)}</b> (${E(h.peran)}, ${E(h.unit)}) bisa masuk dengan PIN
        <b class="tb-pin">${E(h.pin)}</b>. Berikan langsung ke orangnya.</div>`;
    } catch (e) { toast(e.message, true); ev.target.disabled = false; }
  };
}

/* ---------- Mantri dan Kepala Unit: usaha temuan lapangan ---------- */
async function lembarTemuan(setelah) {
  const { isi, tutup } = sheet('Tambah usaha temuan lapangan', '<div class="empty">Memuat…</div>');
  const p = await api('pilihanTemuan');
  if (!p.rantai.length) { isi.innerHTML = '<div class="empty">Belum ada perusahaan induk di unit Anda.</div>'; return; }
  /* RM cabang boleh mengusulkan usaha seukuran distributor (mentoring 17 Nov 2026). */
  const boleh = p.lapisanBoleh || ['L2', 'L3'];
  const st = { rantai: p.rantai[0].id, lapisan: boleh[boleh.length - 1], induk: '', foto: null, gps: null, memproses: false };
  const isian = { nama: '', alamat: '', nilai: '' };

  const gambar = () => {
    const r = p.rantai.find(x => x.id === st.rantai);
    const pilihInduk = st.lapisan === 'L1' ? [] : st.lapisan === 'L2' ? r.indukL2 : r.indukL3;
    const sebutAtas = st.lapisan === 'L2' ? r.l1 : r.l2;
    const sebut = { L1: r.l1, L2: r.l2, L3: r.l3 };
    isi.innerHTML = `<p class="sumber" style="margin-top:0">Untuk usaha yang Anda datangi tetapi belum ada di daftar anchor.
      Setelah disimpan, usaha ini menunggu dicek di Pencocokan, dan klaim nilainya menunggu diverifikasi tim di atas.</p>
      <label class="lb" for="tmRantai">Perusahaan induk</label>
      <select id="tmRantai">${p.rantai.map(x => `<option value="${E(x.id)}"${x.id === st.rantai ? ' selected' : ''}>${E(x.nama)}</option>`).join('')}</select>
      <label class="lb">Jenis usaha</label>
      <div class="hk-pil">${boleh.map(l => `<button type="button" data-lp="${l}" class="${st.lapisan === l ? 'on' : ''}">${E(sebut[l])}</button>`).join('')}</div>
      ${st.lapisan === 'L1' ? '' : `<label class="lb" for="tmInduk">Mengambil barang dari ${E(sebutAtas.toLowerCase())}</label>
      <select id="tmInduk"><option value="">Belum tahu</option>${pilihInduk.map(x => `<option value="${E(x.id)}"${x.id === st.induk ? ' selected' : ''}>${E(x.nama)}</option>`).join('')}</select>`}
      <label class="lb" for="tmNama">Nama usaha</label><input type="text" id="tmNama" value="${E(isian.nama)}" placeholder="Nama di papan usaha">
      <label class="lb" for="tmAlamat">Alamat</label><input type="text" id="tmAlamat" value="${E(isian.alamat)}" placeholder="Jalan, dusun, desa">
      <label class="lb" for="tmNilai">Perkiraan belanja ke ${E(r.nama)} per bulan (Rp, boleh kosong)</label>
      <input type="text" id="tmNilai" inputmode="numeric" value="${E(isian.nilai)}" placeholder="mis. 15.000.000">
      <p class="hk-catatan">Dicatat sebagai klaim. Tim di atas memverifikasinya sebelum ikut dijumlahkan.</p>
      <label class="lb">Lokasi</label>
      <div class="tm-gps">${st.gps ? `<span class="ok">✓ Titik GPS didapat (±${Math.round(st.gps.akurasi)} m)</span>`
        : `<span>Belum ditandai. Tanpa GPS, titiknya memakai lokasi unit.</span>`}
        <button type="button" class="btn sec sm" id="tmGps">${st.gps ? 'Tandai ulang' : 'Pakai lokasi saya sekarang'}</button></div>
      <label class="lb">Foto bukti</label>
      ${st.foto ? `<div class="hk-foto"><img src="${st.foto}" alt="Foto bukti"><div><b>Foto siap disimpan</b>
          <button type="button" class="btn sec sm" data-foto>Ganti foto</button></div></div>`
        : `<button type="button" class="btn hk-kamera" data-foto>${st.memproses ? 'Memproses foto…' : 'Ambil foto bukti'}</button>
           <p class="hk-catatan">Wajib. Foto tempat usaha atau papan namanya. Prototype: jangan memotret wajah orang atau dokumen.</p>`}
      <input type="file" accept="image/*" capture="environment" hidden id="tmBerkas">
      <button type="button" class="btn pri hk-simpan" id="tmSimpan">Simpan temuan</button>`;

    const simpanKetikan = () => { isian.nama = $('#tmNama').value; isian.alamat = $('#tmAlamat').value; isian.nilai = $('#tmNilai').value;
      st.induk = $('#tmInduk') ? $('#tmInduk').value : ''; };
    $('#tmRantai').onchange = (e) => { simpanKetikan(); st.rantai = e.target.value; st.induk = ''; gambar(); };
    for (const b of isi.querySelectorAll('[data-lp]')) b.onclick = () => { simpanKetikan(); st.lapisan = b.dataset.lp; st.induk = ''; gambar(); };
    $('#tmGps').onclick = async (ev) => {
      simpanKetikan(); ev.target.disabled = true; ev.target.textContent = 'Mencari sinyal GPS…';
      try { st.gps = await ambilGps(); } catch (e) { toast(e.message, true); }
      gambar();
    };
    const berkas = $('#tmBerkas');
    for (const b of isi.querySelectorAll('[data-foto]')) b.onclick = () => { simpanKetikan(); berkas.click(); };
    berkas.onchange = async () => {
      const f = berkas.files && berkas.files[0];
      if (!f) return;
      st.memproses = true; gambar();
      try { st.foto = await kecilkanFoto(f); } catch { toast('Foto tidak bisa dibaca. Coba ambil ulang.', true); }
      st.memproses = false; gambar();
    };
    $('#tmSimpan').onclick = async (ev) => {
      simpanKetikan();
      if (!isian.nama.trim()) return toast('Isi nama usaha', true);
      if (!isian.alamat.trim()) return toast('Isi alamatnya', true);
      if (!st.foto) return toast('Ambil foto bukti dulu', true);
      ev.target.disabled = true;
      try {
        await api('tambahTemuan', { rantai: st.rantai, lapisan: st.lapisan, induk: st.induk || null, nama: isian.nama, alamat: isian.alamat,
          foto: st.foto, ...(st.gps ? { gps: st.gps } : {}), ...(isian.nilai.trim() ? { nilaiRp: isian.nilai } : {}) });
        toast('Temuan tersimpan');
        tutup(); if (setelah) await setelah();
      } catch (e) { toast(e.message, true); ev.target.disabled = false; }
    };
  };
  gambar();
}

/* Tandai titik usaha dengan GPS dari lembar kunjungan, atau tempel koordinat dari Google Maps bila
   tidak sedang di tempat (masukan Mantri, 12 Des 2026). Titik GPS tidak ditimpa tanpa ditegaskan. */
function bacaKoordinat(teks) {
  const t = String(teks || '').trim();
  if (/goo\.gl|maps\.app/i.test(t)) throw new Error('Tautan pendek belum bisa dibaca. Di Google Maps, tekan lama titiknya lalu salin angka koordinat yang muncul.');
  const pola = [/@(-?\d+\.\d+),(-?\d+\.\d+)/, /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /[?&](?:q|query|destination|ll)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i, /^(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)$/];
  for (const p of pola) {
    const m = t.match(p);
    if (m) return { lat: Number(m[1]), lng: Number(m[2]) };
  }
  throw new Error('Koordinat tidak terbaca. Tempel angka seperti -6.30512, 107.30871 atau tautan panjang Google Maps.');
}
function blokLokasi(wadah, x) {
  const ket = { gps: '✓ Titik usaha sudah ditandai dengan GPS', manual: '✓ Titik dari koordinat yang ditempel petugas' };
  let buka = false;
  /* Tombol arah di lembar yang sama ikut titik baru. */
  const segarkanArah = () => {
    const induk = wadah.parentElement;
    const a = induk && induk.querySelector('a.arah');
    if (a) a.href = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent((+x.lat).toFixed(5) + ',' + (+x.lng).toFixed(5));
    const ket = induk && induk.querySelector('.arah-perkiraan');
    if (ket && !titikPerkiraan(x.lokasi)) ket.remove();
  };
  const gambar = (sibuk) => {
    wadah.innerHTML = `<div class="tm-gps lk-lokasi">
      <span${ket[x.lokasi] ? ' class="ok"' : ''}>${ket[x.lokasi] || 'Titik di peta masih perkiraan'}</span>
      <button type="button" class="btn sec sm" data-gps ${sibuk ? 'disabled' : ''}>${sibuk ? 'Mencari sinyal GPS…' : x.lokasi === 'gps' ? 'Tandai ulang' : 'Tandai lokasi di sini'}</button>
      <button type="button" class="tautan" data-manual aria-expanded="${buka}">Tempel dari Google Maps</button></div>
      ${buka ? `<div class="lk-manual">
        <label for="lkKoord">Koordinat atau tautan Google Maps</label>
        <input type="text" id="lkKoord" inputmode="text" autocomplete="off" placeholder="-6.30512, 107.30871">
        <p class="hk-catatan">Di Google Maps, tekan lama lokasi usahanya, lalu salin angka koordinat yang muncul di kolom pencarian.</p>
        <button type="button" class="btn pri sm" data-simpan>Simpan titik</button></div>` : ''}`;
    wadah.querySelector('[data-gps]').onclick = async () => {
      gambar(true);
      try {
        const t = await api('simpanLokasi', x.id, await ambilGps());
        Object.assign(x, t, { lokasi: 'gps' });
        segarkanArah();
        toast('Lokasi usaha tersimpan');
      } catch (e) { toast(e.message, true); }
      gambar(false);
    };
    wadah.querySelector('[data-manual]').onclick = () => { buka = !buka; gambar(false); if (buka) wadah.querySelector('#lkKoord').focus(); };
    const simpan = wadah.querySelector('[data-simpan]');
    if (simpan) simpan.onclick = async () => {
      let k;
      try { k = bacaKoordinat(wadah.querySelector('#lkKoord').value); } catch (e) { return toast(e.message, true); }
      const timpa = x.lokasi === 'gps';
      if (timpa && !confirm('Titik ini sudah ditandai dengan GPS di tempat. Ganti dengan koordinat yang ditempel?')) return;
      simpan.disabled = true;
      try {
        const t = await api('simpanLokasi', x.id, k, { manual: true, timpaGps: timpa });
        Object.assign(x, t);
        segarkanArah();
        buka = false;
        toast('Titik usaha diperbarui');
      } catch (e) { toast(e.message, true); }
      gambar(false);
    };
  };
  gambar(false);
}
