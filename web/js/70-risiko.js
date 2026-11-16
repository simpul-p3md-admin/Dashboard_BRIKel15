/* Layar E · Risiko — sinyal per lapisan, tekanan dari luar, indeks berantai. */
'use strict';

let pantauSemua = false;
let slikSemua = false;
async function layar_risiko() {
  const d = await api('risiko');

  const komponen = `<div class="card">
    ${d.komponen.map(k => `<div class="kv">
      <span class="k">${E(k.nama)} <span class="bdg n">bobot ${k.bobot}</span></span>
      <span class="v">${k.nilai === null
        ? `<span style="color:#9ca3af">belum ada datanya · ${E(k.sumber)}</span>`
        : `<b>${angka(k.nilai, 1)}</b> ${BADGE_CONTOH} · ${E(k.sumber)}`}</span></div>`).join('')}
  </div>`;

  const sinyalLapisan = `<div class="tbl"><table>
    <thead><tr><th>Tingkat</th><th class="r">Usaha</th><th class="r">Punya catatan</th><th class="r">Porsi</th><th>Status</th></tr></thead>
    <tbody>${d.perLapisan.map(l => `<tr><td><b>${E(l.kode)}</b></td><td class="r">${l.total}</td><td class="r">${l.bersinyal}</td>
      <td class="r">${l.persen === null ? '—' : angka(l.persen, 1) + '%'}</td>
      <td><span class="lampu ${E(l.lampu)}"></span> ${l.lampu === 'tunggu' ? '—' : E(l.lampu)}</td></tr>`).join('')}</tbody></table></div>`;

  const luar = d.tekananLuar.map(i => `<div class="card">${i.keadaan === 'contoh' ? BADGE_CONTOH : BADGE_PUBLIK}
    <div class="small">${E(i.nama)} · ${E(i.periode)}</div>
    <div style="font-size:22px;font-weight:700;color:#111827;margin-top:4px">${angkaPersis(i.nilai)}
      <small style="font-size:13px;color:#6b7280;font-weight:600">${E(i.satuan)}</small>
      ${i.arah ? `<span class="bdg ${i.arah === 'naik' ? 'g' : 'w'}" style="margin-left:6px">${i.arah === 'naik' ? '▲' : '▼'} ${E(i.arah)}</span>` : ''}</div>
    <div class="sumber" style="margin-bottom:0">Sumber: <a href="${E(i.sumber_url)}" target="_blank" rel="noopener">${E(i.sumber_judul)}</a> · diakses ${E(tanggalID(i.tanggal_akses))}</div>
  </div>`).join('');

  const tampilPantau = d.daftarPantau ? (pantauSemua ? d.daftarPantau : d.daftarPantau.slice(0, 10)) : [];
  const pantau = d.daftarPantau ? (d.daftarPantau.length ? `<div class="tbl"><table>
      <thead><tr><th>Usaha</th><th>Catatan</th><th>Ditangani</th><th>Sejak</th></tr></thead>
      <tbody>${tampilPantau.map(s => `<tr class="klik" data-p="${E(s.id_pelaku)}"><td><b>${E(s.nama)}</b><span class="sub">${E(s.kode_lapisan || s.lapisan)}</span></td>
        <td>${E(s.keterangan || s.jenis.replace(/_/g, ' '))}</td><td>${E(s.kantor || '—')}</td>
        <td>${E(tanggalID(s.sejak))}</td></tr>`).join('')}</tbody></table></div>
      ${d.daftarPantau.length > 10 ? `<button class="btn sec" id="pSemua" style="margin-top:8px">${pantauSemua ? 'Tampilkan 10 saja' : `Tampilkan semua (${d.daftarPantau.length})`}</button>` : ''}`
    : '<div class="info ok">Tidak ada usaha dengan catatan lapangan dalam wilayah Anda.</div>') : '';

  /* Riwayat kredit di SLIK OJK (masukan Rafi, 17 Nov 2026): sebaran kolektibilitas, lalu
     usaha yang perlu perhatian. Nama hanya tampil untuk peran yang boleh. */
  const s = d.slik;
  const maksKol = Math.max(1, ...s.perKol.map(k => k.jumlah));
  const nadaKol = (k) => k === 1 ? 'ok' : k === 2 ? 'warn' : 'bad';
  const tampilSlik = s.daftar ? (slikSemua ? s.daftar : s.daftar.slice(0, 10)) : [];
  const rp = (n) => n >= 1e9 ? 'Rp' + angka(n / 1e9, 1) + ' M' : 'Rp' + angka(n / 1e6, 0) + ' jt';
  const blokSlik = `<p class="sumber" style="margin-top:-4px">SLIK OJK mencatat semua pinjaman sebuah usaha di bank dan lembaga keuangan mana pun,
      beserta kelancaran bayarnya: kolektibilitas 1 (lancar) sampai 5 (macet).
      ${angka(s.punyaPinjaman)} dari ${angka(s.totalUsaha)} usaha di rantai ini punya pinjaman tercatat.</p>
    <div class="slik-kol">${s.perKol.map(k => `<div class="slik-baris">
      <span class="slik-lb"><b>Kol ${k.kol}</b> ${E(k.label)}</span>
      <span class="slik-bt"><i class="${nadaKol(k.kol)}" style="width:${k.jumlah ? Math.max(2, k.jumlah / maksKol * 100) : 0}%"></i></span>
      <span class="slik-n">${angka(k.jumlah)}</span></div>`).join('')}</div>
    ${s.daftar ? (s.daftar.length ? `<div class="tbl" style="margin-top:12px"><table>
      <thead><tr><th>Usaha</th><th>Kolektibilitas</th><th class="r">Sisa pinjaman</th><th>Ditangani</th></tr></thead>
      <tbody>${tampilSlik.map(x => `<tr class="klik" data-p="${E(x.id_pelaku)}"><td><b>${E(x.nama)}</b><span class="sub">${E(x.kode_lapisan || '')} · ${E(x.wilayah.replace(/^Kabupaten /, 'Kab. '))}</span></td>
        <td><span class="bdg ${x.kol >= 3 ? 'b' : 'w'}">Kol ${x.kol} · ${E(x.label)}</span></td>
        <td class="r">${rp(x.baki)}<span class="sub">${x.fasilitas} fasilitas</span></td><td>${E(x.kantor || '—')}</td></tr>`).join('')}</tbody></table></div>
      ${s.daftar.length > 10 ? `<button class="btn sec" id="slikSemua" style="margin-top:8px">${slikSemua ? 'Tampilkan 10 saja' : `Tampilkan semua (${s.daftar.length})`}</button>` : ''}`
      : '<div class="info ok">Semua pinjaman yang tercatat lancar.</div>') : ''}
    <p class="sumber">Di penerapan sungguhan, data SLIK diminta BRI sebagai pelapor dan hanya boleh dipakai untuk keperluan yang diizinkan OJK, misalnya menilai pengajuan kredit.</p>`;

  /* Kebocoran digabung ke sini (audit 16 Nov 2026). Hanya peran yang boleh melihatnya. */
  let bocor = null;
  if (S.saya.akses.D !== 'tidak') { try { bocor = await api('kebocoran'); } catch {} }

  /* Audit 16 Nov 2026: layar ini dulu dibuka dengan meteran besar yang kosong dan rumus
     "eksposur L1 ÷ total eksposur rantai". Sekarang yang perlu ditindaklanjuti di atas,
     yang belum bisa dihitung ditulis dalam kalimat, rinciannya dilipat. */
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Risiko ${E(d.rantai.nama)}</h1>
    ${caraBaca('risiko', [
      'Paling atas: usaha yang punya catatan dari lapangan, misalnya penjualannya turun atau stoknya lambat berputar. Mereka perlu diwaspadai.',
      'Lalu riwayat kredit tiap usaha di bank mana pun menurut SLIK OJK, dan empat angka ekonomi dari Bank Indonesia dan BPS. Angka ekonomi itu satu-satunya angka sungguhan di aplikasi.',
      'Paling bawah: hal yang belum bisa dihitung karena datanya ada di sistem bank, ditulis apa adanya.',
    ])}
    <div class="kepala"><p class="ins">${E(d.insight)}</p></div>

    ${d.daftarPantau ? `<h3>Perlu diwaspadai <span class="sisa">${d.daftarPantau.length} usaha</span></h3>${pantau}` : ''}

    <h3>Riwayat kredit di SLIK OJK <span class="sisa">angka contoh${s.periode ? ' · ' + E(s.periode) : ''}</span></h3>
    ${blokSlik}

    <h3>Kondisi ekonomi <span class="sisa">sumber umum</span></h3>
    <div class="grid-indikator">${luar}</div>

    <h3>Menunggu data bank</h3>
    <div class="belum-bisa">
      <div><b>Risiko yang merembet ke usaha lain di jaringannya</b><span>Tiga dari empat bahannya ada di sistem bank: tunggakan pengecer, tunggakan usaha paling bawah, dan turunnya transaksi distributor. Kalau dihitung sebagian, hasilnya menyesatkan.</span></div>
      ${bocor ? `<div><b>Transaksi yang lari ke bank lain</b><span>${E(bocor.insight)}</span></div>` : ''}
      <div><b>Ketergantungan pada satu distributor</b><span>Butuh data pinjaman per distributor dari sistem bank.</span></div>
    </div>

    <details class="lk-rinci"><summary>Rincian untuk pengelola risiko</summary>
      <h3>Bahan penilaian risiko <span class="sisa">bobot usulan tim</span></h3>
      ${komponen}
      <h3>Catatan lapangan per tingkat jaringan</h3>
      ${sinyalLapisan}
    </details>
  </section>`;
  for (const tr of document.querySelectorAll('tr[data-p]')) tr.onclick = () => kartuPelaku(tr.dataset.p);
  const ps = $('#pSemua');
  if (ps) ps.onclick = () => { pantauSemua = !pantauSemua; layar_risiko(); };
  const ss = $('#slikSemua');
  if (ss) ss.onclick = () => { slikSemua = !slikSemua; layar_risiko(); };
}
