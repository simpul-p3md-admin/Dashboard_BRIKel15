/* Inti: pemanggilan API, kerangka layar, dan komponen tampilan bersama. */
'use strict';

const S = { token: localStorage.getItem('dpp_token') || '', saya: null, layar: 'ringkasan', data: {} };

/* ---------- API: POST /api {fn,args,token} ---------- */
async function api(fn, ...args) {
  const bar = document.createElement('div'); bar.id = 'loading'; document.body.appendChild(bar);
  try {
    const r = await fetch('/api', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fn, args, token: S.token }),
    });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'Gagal');
    return j.hasil;
  } finally { bar.remove(); }
}

/* ---------- utilitas ---------- */
const E = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s) => document.querySelector(s);
const angka = (n, d = 0) => n === null || n === undefined || Number.isNaN(n) ? '—'
  : Number(n).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const tanggalID = (t) => !t ? '—' : new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const inisial = (n) => (n || '?').split(' ').slice(0, 2).map(x => x[0]).join('').toUpperCase();
/* Satuan volume pembelian ikut rantai yang dibuka: ton untuk pupuk dan semen, ton TBS untuk
   sawit, koli untuk farmasi. Menulis "ton" untuk vaksin akan salah. */
const satuanVol = () => (S.saya && S.saya.rantai && S.saya.rantai.satuan) || 'ton';
/* Angka indikator ditulis sepersis sumbernya: 0,46 tetap 0,46, bukan dibulatkan jadi 0,5. */
const angkaPersis = (n) => angka(n, Number.isInteger(Number(n) * 10) ? 1 : 2);

function toast(pesan, salah) {
  const t = $('#toast'); t.textContent = pesan; t.className = 'show' + (salah ? ' err' : '');
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.className = ''), 2800);
}
/* Baris tabel dan kartu yang bisa diklik juga bisa dipakai lewat keyboard: Enter atau Spasi = klik. */
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target;
  if (!(el instanceof HTMLElement) || !el.matches('tr.klik[tabindex], .nd[tabindex]')) return;
  e.preventDefault(); el.click();
});

/* ---------- komponen bersama ----------
   Label data memakai bahasa sehari-hari, sama dengan deck dan naskah (K-023, arahan
   coach 16 Nov 2026: "ini banyak kata-kata yang membingungkan"). Dulu tertulis
   PUBLIK / PROKSI / SIMULASI; sekarang:
     SUMBER UMUM    angka dari sumber terbuka bertanggal
     HITUNGAN KAMI  turunan data publik dengan asumsi yang ditulis
     ANGKA CONTOH   angka karangan, sekaligus daftar data yang diminta saat pilot
   Blok berarsir "menunggu akses data" tetap dipakai untuk field yang sama sekali
   belum punya sumber, karena di situ kami memilih tidak menampilkan angka apa pun. */
/* Audit 16 Nov 2026: label ANGKA CONTOH di tiap angka membuat layar ramai tanpa menambah arti.
   Sekarang cukup satu pita di bagian atas aplikasi (#pitaContoh); label kecil hanya dipasang
   pada yang BUKAN angka contoh, yaitu indikator dari sumber umum. */
const BADGE_CONTOH = '';
const BADGE_PUBLIK = '<span class="tcontoh pub">SUMBER UMUM</span>';
const BADGE_PROKSI = '<span class="tcontoh prx">HITUNGAN KAMI</span>';
const LEGENDA_LABEL = '';

/* Petunjuk arah ke lokasi usaha lewat aplikasi peta di HP (usul audit putaran 2).
   Hanya koordinat yang dikirim, tanpa nama usaha. */
const tombolArah = (lat, lng, lokasi) => `<a class="btn sec arah" target="_blank" rel="noopener"
  href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent((+lat).toFixed(5) + ',' + (+lng).toFixed(5))}">Petunjuk arah</a>
  ${titikPerkiraan(lokasi) ? '<p class="arah-perkiraan">Titik masih perkiraan, belum dicek di tempat. Arah bisa meleset.</p>' : ''}`;
/* Titik dari daftar anchor diacak di dalam kecamatannya sampai petugas menandainya (masukan Mantri, 12 Des 2026). */
const titikPerkiraan = (lokasi) => lokasi !== 'gps' && lokasi !== 'manual';

/* Jatuh tempo kunjungan (masukan Mantri, 12 Des 2026). Server mengirim jatuhTempo dan sisaHari. */
const tglHari = (t) => new Date(t + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' });
function teksTempo(x) {
  if (x.sudah || !x.petugas) return '';
  if (!x.jatuhTempo) return 'Tanggal penugasan belum tercatat';
  if (x.penutupan && x.penutupan.status === 'menunggu') return '';   // catatanTutup() sudah menyebutnya
  if (x.sisaHari < 0) return `Terlambat ${-x.sisaHari} hari · jatuh tempo ${tglHari(x.jatuhTempo)}`;
  if (x.sisaHari === 0) return 'Jatuh tempo hari ini';
  return `Kunjungi paling lambat ${tglHari(x.jatuhTempo)}`;
}
/* Garis waktu kecil di lembar kunjungan: ditugaskan, lalu paling lambat. */
function garisTempo(x) {
  if (x.sudah || !x.jatuhTempo) return '';
  const ditahan = x.penutupan && x.penutupan.status === 'menunggu';
  const lewat = !ditahan && x.sisaHari < 0;
  return `<ol class="lk-tempo${lewat ? ' lewat' : ''}" aria-label="Jatuh tempo kunjungan">
    <li><b>Ditugaskan</b><span>${E(tglHari(x.ditugaskan))}</span></li>
    <li><b>Paling lambat</b><span>${E(tglHari(x.jatuhTempo))}${x.targetPimpinan ? ' · ditetapkan atasan' : ''}</span></li>
    <li class="kini"><b>${ditahan ? 'Ditahan' : lewat ? 'Terlambat' : 'Sisa waktu'}</b><span>${ditahan ? 'menunggu putusan tutup'
      : lewat ? -x.sisaHari + ' hari' : x.sisaHari === 0 ? 'hari ini' : x.sisaHari + ' hari lagi'}</span></li>
  </ol>`;
}

/* "Cara membaca layar ini": tiga kalimat untuk orang yang baru pertama membuka.
   Terbuka sendiri pada kunjungan pertama ke layar itu, setelah itu terlipat. */
function caraBaca(id, kalimat) {
  let sudah = false;
  try { sudah = localStorage.getItem('dpp_cara_' + id) === '1'; } catch {}
  setTimeout(() => {
    const el = document.querySelector(`details.cara[data-cara="${id}"]`);
    if (el) el.addEventListener('toggle', () => { try { localStorage.setItem('dpp_cara_' + id, '1'); } catch {} }, { once: true });
    if (!sudah) try { localStorage.setItem('dpp_cara_' + id, '1'); } catch {}
  }, 0);
  return `<details class="cara" data-cara="${E(id)}"${sudah ? '' : ' open'}>
    <summary>Cara membaca layar ini</summary>
    <ol>${kalimat.map(k => `<li>${E(k)}</li>`).join('')}</ol>
  </details>`;
}

/* Istilah yang dipakai di aplikasi, dijelaskan untuk orang yang belum tahu. */
const ISTILAH = [
  ['JARI (Jembatan Rantai Nilai BRI)', 'Daftar calon nasabah dari jaringan anchor beserta pengawalan kunjungannya. JARI tidak tersambung ke BRISPOT dan tidak menggantikannya: pengajuan dan putusan pinjaman tetap di BRISPOT. JARI hanya memastikan calon nasabah dari anchor sampai ke petugas yang tepat dan didatangi.'],
  ['Anchor', 'Perusahaan besar di puncak rantai, misalnya Pupuk Kujang atau Wings. Di prototype ini nama anchor hanya ilustrasi, bukan pernyataan bahwa perusahaan itu nasabah BRI.'],
  ['Rantai', 'Satu anchor beserta seluruh jaringan penjualnya sampai ke usaha kecil paling bawah.'],
  ['Distributor, kios, warung, apotek', 'Tingkatan di dalam rantai. Sebutannya ikut sektornya: semen punya toko bangunan, farmasi punya apotek.'],
  ['PUD dan PPTS', 'Sebutan resmi di rantai pupuk: PUD adalah distributor resmi pupuk, PPTS adalah kios resmi tempat petani menebus pupuk.'],
  ['Calon nasabah', 'Usaha di dalam rantai yang belum tentu sudah menjadi nasabah BRI. Merekalah yang didatangi.'],
  ['Mengerjakan, mengawasi, memutus', 'Tiga nama di setiap calon nasabah. Usaha paling bawah dikerjakan Mantri, diawasi dan diputus Kepala Unit. Kios dan toko dikerjakan RM cabang, diawasi dan diputus Pimpinan Cabang. Distributor dikerjakan RM kantor wilayah.'],
  ['Belum ada petugas', 'Calon nasabah yang belum ditugaskan ke nama orang. Harus dibagi supaya tidak ada yang menggantung.'],
  ['Potensi belanja', 'Nilai belanja usaha itu ke anchor per bulan. Klaim dari lapangan baru dihitung sesudah diverifikasi tim di atas.'],
  ['Potensi CASA dan pinjaman', 'Perkiraan simpanan (CASA) dan pinjaman yang bisa diraih dari satu usaha, dalam rupiah. Boleh kosong. Diisi yang menugaskan, RM Corporate Banking dari data anchor, atau petugas sesudah berkunjung.'],
  ['Catatan tim Risk', 'Tanda hati-hati pada satu nasabah, misalnya kualitas kredit memburuk, masuk DPK atau KL, indikasi fraud, atau percaloan. Hanya tim Risk yang menulisnya, dari data nasabah akhir bulan.'],
  ['Layak didahulukan', 'Calon nasabah yang belanjanya besar, rutin, dan usahanya sudah lama, dibandingkan usaha sejenis.'],
  ['Terlambat dikunjungi', 'Sudah ditugaskan ke nama orang tetapi belum didatangi sampai lewat tanggal paling lambat. Tanggalnya tertulis di setiap kartu: tanggal ditugaskan ditambah batas hari kunjungan (bawaannya 10 hari, usulan tim), atau tanggal yang ditetapkan Kepala Unit atau Pimpinan Cabang saat menugaskan. Bila tugas dialihkan ke petugas lain, hitungannya mulai lagi dari hari itu. Bukan target jumlah kunjungan per hari.'],
  ['Ditutup dari daftar', 'Calon nasabah yang tidak bisa dikunjungi lagi, misalnya pindah ke luar wilayah, pemiliknya meninggal, atau usahanya tutup. Petugas mengusulkan dengan alasan, atasan yang membagi tugas mengesahkan. Selama menunggu tidak dihitung terlambat. Bisa dibuka lagi oleh atasan.'],
  ['Titik perkiraan, GPS, koordinat tempelan', 'Titik usaha dari daftar anchor mula-mula diacak di dalam kecamatannya, jadi belum tentu tepat. Petugas memperbaikinya dengan GPS saat di tempat, atau menempel koordinat dari Google Maps. Alamat tertulis tidak dipakai untuk menentukan titik.'],
  ['Cocok / tidak cocok', 'Hasil pengecekan di lapangan: apakah usaha itu benar bagian jaringan resmi anchor yang disebutkan.'],
  ['Layak / tidak layak', 'Penilaian petugas sesudah berkunjung: apakah usaha itu layak dibiayai. Pemutus memeriksa silang, lalu mengesahkan, meminta cek ulang, atau mengubahnya.'],
  ['Telat bayar', 'Berapa hari usaha itu terlambat membayar pinjamannya, dari laporan berkala yang diunggah pengelola risiko.'],
  ['Angka contoh', 'Angka buatan untuk memperlihatkan cara kerja aplikasi. Angka aslinya baru ada bila aplikasi dipakai sungguhan.'],
  ['Sumber umum', 'Angka dari lembaga resmi yang terbuka untuk umum, misalnya Bank Indonesia dan BPS, lengkap dengan tanggalnya.'],
];
function istilahSheet() {
  sheet('Istilah', `<div class="istilah">${ISTILAH.map(([k, v]) =>
    `<div class="ist"><b>${E(k)}</b><span>${E(v)}</span></div>`).join('')}</div>`);
}

/* Pita status data — tiap layar wajib punya (brief bagian 6). */
function pita(p) {
  if (!p) return '';
  const pr = Math.round((p.terisi / p.total) * 100);
  const blok = Object.entries(p.blok).map(([k, v]) =>
    `<span class="${v === 'tunggu' ? 'tunggu' : ''}" title="${E(v)}">${E(k.replace(/_/g, ' '))}</span>`).join('');
  return `<div class="pita">
    <div class="tr"><svg class="i" viewBox="0 0 24 24" style="width:15px;height:15px"><path d="M12 8v5M12 16h.01"/><circle cx="12" cy="12" r="9"/></svg>
      <span>Pembaruan terakhir <b>${E(tanggalID(p.pembaruan))}</b></span></div>
    <div class="tr"><span>Terisi <b>${p.terisi} dari ${p.total}</b> blok</span>
      <span class="mtr"><i style="width:${pr}%"></i></span></div>
    <div class="bl">${blok}</div>
  </div>`;
}

/* Keadaan ketiga: menunggu akses data. Jangan diisi angka, jangan disembunyikan. */
function tunggu(judul, alasan, daftar) {
  return `<div class="blok-tunggu">
    <svg class="i" viewBox="0 0 24 24" style="width:26px;height:26px;color:#9ca3af"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
    <b>Menunggu akses data</b>
    <span>${E(judul)}${alasan ? '. ' + E(alasan) : ''}</span>
    ${daftar ? `<ul>${daftar.map(d => `<li>${E(d)}</li>`).join('')}</ul>` : ''}
  </div>`;
}

function kartuMetrik(m, keadaan = 'contoh') {
  const kosong = m.nilai === null || m.nilai === undefined;
  return `<div class="${E(m.lampu || '')}">
    <div class="lbl"><span class="lampu ${E(m.lampu || 'netral')}"></span>${E(m.nama)}</div>
    <div class="val${kosong ? ' kosong' : ''}">${kosong ? 'menunggu data' : angka(m.nilai, Number.isInteger(m.nilai) ? 0 : 1) + (m.satuan ? `<small>${E(m.satuan)}</small>` : '')}</div>
    ${m.catatan ? `<div class="cat">${E(m.catatan)}</div>` : ''}</div>`;
}
/* Satu penanda [contoh] untuk satu kelompok angka, bukan satu per kartu. */
const gridMetrik = (daftar, keadaan = 'contoh') => `<div class="mtk">${daftar.map(m => kartuMetrik(m, keadaan)).join('')}
  ${keadaan === 'contoh' ? '<div class="tanda">' + BADGE_CONTOH + '</div>' : ''}</div>`;

const CATATAN_AMBANG = '<p class="sumber">Ambang warna di layar ini adalah <b>usulan tim, belum dikalibrasi dan belum disahkan</b>. Admin dapat mengubahnya di Pengaturan.</p>';

/* Kepala layar: satu kalimat kesimpulan, lalu paling banyak tiga angka.
   Arahan coach 16 Nov 2026: dashboard yang sedikit tampilannya tetapi memberi gambaran.
   Kalimatnya dihitung di server, bukan ditulis di sini, supaya ikut berubah bila datanya berubah. */
function kepala(d, maks = 5) {
  if (!d || !d.insight) return '';
  /* Kartu angka (masukan Rafi 16 Nov): label di atas, angka besar, keterangan kecil.
     nada 'perhatian' / 'bahaya' memberi warna pada angka yang perlu ditindaklanjuti.
     Angka yang bernilai 0 tidak diberi warna peringatan. */
  const angkaHtml = (d.angka || []).slice(0, maks).map(a => `<div class="kpi${a.nada && a.nilai ? ' ' + a.nada : ''}">
    <span>${E(a.nama)}</span>
    <b>${angka(a.nilai, Number.isInteger(a.nilai) ? 0 : 1)}${a.arah ? `<i class="kpi-arah ${a.arah}" aria-label="${a.arah}">${a.arah === 'naik' ? '▲' : '▼'}</i>` : ''}</b>
    ${a.satuan ? `<small>${E(a.satuan)}</small>` : ''}</div>`).join('');
  return `<div class="kepala">
    <p class="ins">${E(d.insight)}</p>
    ${angkaHtml ? `<div class="angka3">${angkaHtml}</div>` : ''}
  </div>`;
}

/* Rupiah singkat: Rp12 jt, Rp3,4 M. */
const rpS = (n) => !n ? 'Rp0' : n >= 1e12 ? 'Rp' + angka(n / 1e12, 1) + ' T' : n >= 1e9 ? 'Rp' + angka(n / 1e9, 1) + ' M'
  : n >= 1e6 ? 'Rp' + angka(n / 1e6, 0) + ' jt' : 'Rp' + angka(n, 0);
const nm = (s) => String(s ?? '').replace(' (contoh)', '');

/* Siapa mengerjakan, mengawasi, memutus (mentoring 17 Nov 2026). Kosong tampil merah. */
const tigaNama = (t) => !t ? '' : `<div class="tj">
  <div><small>Dikerjakan</small>${t.pengerja ? `<b>${E(nm(t.pengerja))}</b>` : '<b class="kosong">belum ada petugas</b>'}</div>
  <div><small>Diawasi</small>${t.pengawas ? `<b>${E(nm(t.pengawas))}</b>` : '<b class="kosong">belum ada</b>'}</div>
  <div><small>Diputus</small>${t.pemutus ? `<b>${E(nm(t.pemutus))}</b>` : '<b class="kosong">belum ada pemutus</b>'}</div></div>`;

/* Rupiah dalam miliar untuk ringkasan pimpinan (mentoring 4, 9 Des 2026: "langsung miliar"). */
const rpM = (n) => 'Rp' + angka((n || 0) / 1e9, (n || 0) < 1e9 ? 2 : 1) + ' M';

/* Status calon nasabah (mentoring 4, 9 Des 2026). Menggantikan resume empat baris yang angkanya
   saling beririsan. Tiap calon nasabah masuk tepat satu dari tiga kelompok, jadi
   belum ada petugas + ada petugas belum didatangi + sudah didatangi = total. Terlambat adalah bagian
   dari kelompok tengah. Batang di atas menunjukkan porsinya; potensi CASA dan pinjaman per kelompok. */
function htmlStatus(r) {
  const s = r.status, pot = (b) => `<span class="st-pot">CASA <b>${rpM(b.casa)}</b> · Pinjaman <b>${rpM(b.pinjaman)}</b></span>`;
  const kosongPot = s.total - s.tanpa.adaPotensi - s.tugas.adaPotensi - s.sudah.adaPotensi;
  const sel = [['tanpa', s.tanpa.n], ['tugas', s.tugas.n - s.tugas.lewat], ['lewat', s.tugas.lewat], ['sudah', s.sudah.n]].filter(x => x[1]);
  return `<div class="st">
    <div class="st-jd"><b>Sudah sampai mana ${angka(s.total)} calon nasabah?</b>
      <span>${r.dataPer ? 'data per ' + E(tanggalID(r.dataPer)) + ' · ' : ''}angka contoh</span>
      <button class="btn sec sm" type="button" data-cetak>Cetak</button></div>
    <p class="st-langkah">${E(r.langkah)}</p>
    <div class="st-bar" role="img" aria-label="${angka(s.tanpa.n)} belum ada petugas, ${angka(s.tugas.n)} ada petugas tetapi belum didatangi (${angka(s.tugas.lewat)} terlambat), ${angka(s.sudah.n)} sudah didatangi">
      ${sel.map(([k, n]) => `<i class="${k}" style="flex:${n}"></i>`).join('')}</div>
    <div class="st-isi">
      <div class="tanpa"><small>Belum ada petugas</small><b>${angka(s.tanpa.n)}</b>${pot(s.tanpa)}
        <span>${s.tanpa.n ? (s.tanpa.keUnit ? (S.saya.peran === 'KEPALA_UNIT' ? `${angka(s.tanpa.keUnit)} kios diserahkan cabang ke unit Anda` : `${angka(s.tanpa.keUnit)} sudah di unit, menunggu Kepala Unit`) : 'harus ditugaskan ke nama orang') : 'semua sudah ada petugasnya'}</span></div>
      <div class="tugas"><small>Ada petugas, belum didatangi</small><b>${angka(s.tugas.n)}</b>${pot(s.tugas)}
        <span>${s.tugas.lewat ? `<em class="st-lewat">${angka(s.tugas.lewat)} di antaranya terlambat</em> (lewat tanggal paling lambat: ${s.tenggat} hari sejak ditugaskan, atau tanggal yang Anda tetapkan)` : 'tidak ada yang lewat tanggal paling lambat'}</span></div>
      <div class="sudah"><small>Sudah didatangi</small><b>${angka(s.sudah.n)}</b>${pot(s.sudah)}
        <span>${s.sudah.menunggu ? `${angka(s.sudah.menunggu)} penilaian menunggu diputus` : 'tidak ada yang menunggu putusan'}</span></div>
    </div>
    <p class="st-rumus">${angka(s.tanpa.n)} + ${angka(s.tugas.n)} + ${angka(s.sudah.n)} = ${angka(s.total)} calon nasabah. Total potensi CASA ${rpM(s.casa)}, pinjaman ${rpM(s.pinjaman)}${kosongPot ? `; ${angka(kosongPot)} usaha belum diisi potensinya` : ''}.</p>
  </div>`;
}

/* Resume per sudut pandang (usul Pak Teguh, mentoring 17 Nov 2026), bisa dicetak. Untuk perwakilan
   anchor tetap empat baris; untuk peran bank berupa Status calon nasabah di atas. */
async function blokResume(wadah) {
  if (!wadah) return;
  try {
    const r = await api('resume');
    if (r.status) {
      wadah.innerHTML = htmlStatus(r);
      wadah.querySelector('[data-cetak]').onclick = () => cetakResume(r);
      return;
    }
    wadah.innerHTML = `<div class="resume">
      <div class="resume-jd"><b>${E(r.judul)}</b><span>${r.dataPer ? 'data per ' + E(tanggalID(r.dataPer)) : ''}</span>
        <button class="btn sec sm" type="button" data-cetak>Cetak resume</button></div>
      <div class="resume-isi">${r.baris.map(b => `<div class="${E(b.nada || '')}"><small>${E(b.label)}</small><b>${E(b.nilai)}</b><span>${E(b.ket)}</span></div>`).join('')}</div>
    </div>`;
    wadah.querySelector('[data-cetak]').onclick = () => cetakResume(r);
  } catch { wadah.innerHTML = ''; }
}
function cetakResume(r) {
  const w = window.open('', '_blank');
  if (!w) return toast('Izinkan jendela baru untuk mencetak', true);
  w.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Resume JARI Dashboard</title>
    <style>body{font-family:Inter,Arial,sans-serif;color:#1f2937;margin:32px}h1{font-size:20px;color:#13223f;margin:0 0 4px}
    p{color:#6b7280;margin:0 0 20px;font-size:13px}table{width:100%;border-collapse:collapse;font-size:14px}
    td{padding:10px 12px;border-bottom:1px solid #e5e7eb}td:first-child{color:#6b7280;width:30%}td b{font-size:16px;color:#13223f}
    .kaki{margin-top:24px;font-size:11px;color:#6b7280}</style></head><body>
    <h1>${E(r.judul)} · ${E(S.saya.nama.replace(' (contoh)', ''))}</h1>
    <p>${E(S.saya.namaPeran)} · ${E(S.saya.lingkup || '')} · ${r.dataPer ? 'data per ' + E(tanggalID(r.dataPer)) : ''}</p>
    <table>${r.baris.map(b => `<tr><td>${E(b.label)}</td><td><b>${E(b.nilai)}</b><br>${E(b.ket)}</td></tr>`).join('')}</table>
    <div class="kaki">JARI Dashboard · Prototype · seluruh angka adalah angka contoh</div>
    <script>window.onload=()=>window.print()<\/script></body></html>`);
  w.document.close();
}

/* Lencana kesiapan data satu rantai. */
const LENCANA_RANTAI = { terbuka: 'g', sebagian: 'w', menunggu: 'n' };
const lencanaRantai = (r) => `<span class="bdg ${LENCANA_RANTAI[r.status_data] || 'n'}">${E(r.label_status)}</span>`;

/* ---------- grafik SVG sederhana (tanpa pustaka luar) ---------- */
function gBatang(judul, data, opsi = {}) {
  const w = 640, h = 190, kiri = 34, bawah = 28, atas = 14;
  const maks = Math.max(1, ...data.map(d => d.jumlah));
  const lebar = (w - kiri - 10) / data.length;
  const tinggi = (v) => (h - atas - bawah) * (v / maks);
  const batang = data.map((d, i) => {
    const t = tinggi(d.jumlah), x = kiri + i * lebar + lebar * .16, lw = lebar * .68;
    return `<rect x="${x}" y="${h - bawah - t}" width="${lw}" height="${t}" rx="4" fill="${d.lewat ? '#b91c1c' : '#2c50a8'}"/>
      <text x="${x + lw / 2}" y="${h - bawah - t - 5}" text-anchor="middle" font-size="12" font-weight="700" fill="#111827">${d.jumlah}</text>
      <text x="${x + lw / 2}" y="${h - 9}" text-anchor="middle" font-size="11" fill="#6b7280">${E(d.label)}</text>`;
  }).join('');
  const garis = opsi.garisAmbang ? `<line x1="${kiri}" x2="${w - 10}" y1="${atas}" y2="${atas}" stroke="#b45309" stroke-dasharray="5 4"/>` : '';
  return `<div class="gfk">${opsi.contoh === false ? '' : BADGE_CONTOH}<div class="jd">${E(judul)}</div>
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${E(judul)}">
      <line x1="${kiri}" x2="${w - 10}" y1="${h - bawah}" y2="${h - bawah}" stroke="#e5e7eb"/>${garis}${batang}
    </svg>${opsi.ket ? `<div class="legenda">${E(opsi.ket)}</div>` : ''}</div>`;
}

function gDonat(judul, bagian) {
  const total = bagian.reduce((s, b) => s + b.jumlah, 0) || 1;
  let sudut = -Math.PI / 2;
  const R = 54, r = 34, cx = 70, cy = 70;
  const potong = bagian.map(b => {
    const a = (b.jumlah / total) * Math.PI * 2, a2 = sudut + a;
    const besar = a > Math.PI ? 1 : 0;
    const p = (rad, ang) => `${cx + rad * Math.cos(ang)} ${cy + rad * Math.sin(ang)}`;
    const d = `M ${p(R, sudut)} A ${R} ${R} 0 ${besar} 1 ${p(R, a2)} L ${p(r, a2)} A ${r} ${r} 0 ${besar} 0 ${p(r, sudut)} Z`;
    sudut = a2;
    return b.jumlah ? `<path d="${d}" fill="${b.warna}"/>` : '';
  }).join('');
  const legenda = bagian.map(b => `<span><i style="background:${b.warna}"></i>${E(b.label)} ${b.jumlah} (${Math.round(b.jumlah / total * 100)}%)</span>`).join('');
  return `<div class="gfk">${BADGE_CONTOH}<div class="jd">${E(judul)}</div>
    <svg viewBox="0 0 140 140" style="max-width:180px;margin:0 auto" role="img" aria-label="${E(judul)}">${potong}
      <text x="70" y="68" text-anchor="middle" font-size="22" font-weight="800" fill="#111827">${total}</text>
      <text x="70" y="84" text-anchor="middle" font-size="10" fill="#6b7280">klaim</text></svg>
    <div class="legenda">${legenda}</div></div>`;
}

function gMeteran(judul, nilai, ambang) {
  const w = 300, h = 170, cx = 150, cy = 140, R = 110;
  const titik = (f) => { const a = Math.PI * (1 - f); return [cx + R * Math.cos(a), cy - R * Math.sin(a)]; };
  const busur = (a, b, warna) => {
    const [x1, y1] = titik(a), [x2, y2] = titik(b);
    return `<path d="M ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2}" stroke="${warna}" stroke-width="18" fill="none" stroke-linecap="butt"/>`;
  };
  const kosong = nilai === null || nilai === undefined;
  const f = kosong ? 0 : Math.max(0, Math.min(1, nilai / 100));
  const [jx, jy] = titik(f);
  return `<div class="gfk"><div class="jd">${E(judul)}</div>
    <svg viewBox="0 0 ${w} ${h}" style="max-width:320px;margin:0 auto" role="img" aria-label="${E(judul)}">
      ${busur(0, ambang.hijau / 100, '#15803d')}${busur(ambang.hijau / 100, ambang.kuning / 100, '#d97706')}${busur(ambang.kuning / 100, 1, '#b91c1c')}
      ${kosong ? '' : `<line x1="${cx}" y1="${cy}" x2="${jx}" y2="${jy}" stroke="#111827" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="6" fill="#111827"/>`}
      <text x="${cx}" y="${cy - 26}" text-anchor="middle" font-size="${kosong ? 14 : 30}" font-weight="800" fill="${kosong ? '#9ca3af' : '#111827'}">${kosong ? 'menunggu data' : angka(nilai, 1)}</text>
      <text x="26" y="${cy + 18}" font-size="11" fill="#6b7280">0</text><text x="${w - 32}" y="${cy + 18}" font-size="11" fill="#6b7280">100</text>
    </svg>
    <div class="legenda"><span><i style="background:#15803d"></i>&lt; ${ambang.hijau}</span><span><i style="background:#d97706"></i>${ambang.hijau}–${ambang.kuning}</span><span><i style="background:#b91c1c"></i>&gt; ${ambang.kuning}</span></div></div>`;
}

function gFunnel(data) {
  const maks = Math.max(1, ...data.map(d => d.jumlah));
  const awal = data[0]?.jumlah || 0;
  return `<div class="gfk">${BADGE_CONTOH}<div class="jd">Perjalanan rujukan</div><div class="funnel">${data.map(d => `
    <div class="fr"><span class="fl">${E(d.label)}</span>
      <span class="fb"><i style="width:${Math.round(d.jumlah / maks * 100)}%"></i></span>
      <span class="fv">${d.jumlah}<small>${awal ? Math.round(d.jumlah / awal * 100) : 0}% dari awal</small></span></div>`).join('')}</div></div>`;
}

/* ---------- sheet ---------- */
function sheet(judul, isiHtml) {
  const w = $('#modalWadah');
  w.innerHTML = `<div class="modal"><div class="sheet">
    <div class="sheet-head"><b>${E(judul)}</b><button type="button" aria-label="Tutup">✕</button></div>
    <div id="sheetIsi">${isiHtml}</div></div></div>`;
  const tutup = () => (w.innerHTML = '');
  w.querySelector('.sheet-head button').onclick = tutup;
  w.querySelector('.modal').onclick = (e) => { if (e.target.classList.contains('modal')) tutup(); };
  return { tutup, isi: w.querySelector('#sheetIsi') };
}

/* ---------- daftar layar ---------- */
const LAYAR = [
  /* Beranda gaya aplikasi bank khusus Mantri (8 Des 2026), lihat 08-mantri.js. */
  { id: 'beranda', kode: '⌂', nama: 'Beranda', pelaksanaSaja: true,
    ikon: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>' },
  { id: 'kunjungan', kode: '✓', nama: 'Kunjungan saya', pendek: 'Kunjungan', modul: 'B', pelaksanaSaja: true,
    ikon: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>' },
  { id: 'cabang', kode: '▤', nama: 'Rekap cabang', pendek: 'Rekap', peran: ['CABANG'],
    ikon: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>' },
  { id: 'rekap', kode: '≡', nama: 'Rekap unit', pendek: 'Rekap', peran: ['KEPALA_UNIT'],
    ikon: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5"/><path d="M16 4a3 3 0 0 1 0 6M21 20c0-2.5-1.5-4.2-4-4.8"/>' },
  /* Mentoring 17 Nov 2026: pemeriksaan silang untuk pemutus, kinerja per petugas, akun terkendali. */
  { id: 'pemeriksaan', kode: '✓', nama: 'Pemeriksaan', pendek: 'Periksa', periksa: true,
    ikon: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>' },
  { id: 'kinerja', kode: '◔', nama: 'Kinerja petugas', pendek: 'Kinerja', peran: ['KEPALA_UNIT', 'CABANG', 'RO', 'RM_CB', 'ADMIN'],
    ikon: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>' },
  { id: 'akun', kode: '⚿', nama: 'Akun petugas', pendek: 'Akun', peran: ['CABANG', 'ADMIN'],
    ikon: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M19 8v6M16 11h6"/>' },
  { id: 'direksi', kode: '★', nama: 'Ringkasan Eksekutif', pendek: 'Eksekutif', modul: 'A', direksi: true,
    ikon: '<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/>' },
  { id: 'rantai', kode: '◆', nama: 'Pilih rantai', pendek: 'Rantai', modul: null, banyakRantai: true, bukanPelaksana: true,
    ikon: '<path d="M4 7h16M4 12h10M4 17h6"/><circle cx="19" cy="15" r="3"/>' },
  { id: 'lintas', kode: '≡', nama: 'Lintas rantai', modul: 'A', banyakRantai: true, bukanPelaksana: true,
    ikon: '<path d="M3 5h18M3 12h18M3 19h18"/><circle cx="7" cy="5" r="1.6"/><circle cx="14" cy="12" r="1.6"/><circle cx="10" cy="19" r="1.6"/>' },
  { id: 'ringkasan', kode: '0', nama: 'Ringkasan rantai', pendek: 'Ringkasan', modul: null, ikon: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 7h8V3h-8z"/>' },
  { id: 'peta', kode: 'A', nama: 'Peta', modul: 'A', ikon: '<path d="M9 20l-6 2V6l6-2m0 16 6 2m-6-2V4m6 18 6-2V4l-6 2m0 14V6m0 0L9 4"/>' },
  { id: 'pipeline', kode: 'B', nama: 'Prioritas', modul: 'B', ikon: '<path d="M3 6h18M6 12h12M10 18h4"/>' },
  { id: 'validasi', kode: 'C', nama: 'Pencocokan', modul: 'C', ikon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 11 2 2 4-4"/>' },
  /* Kebocoran digabung ke layar Risiko (audit 16 Nov 2026): isinya satu kalimat "belum bisa
     dihitung", dan satu menu yang membuka layar hampir kosong melemahkan kesan keseluruhan. */
  { id: 'kebocoran', kode: 'D', nama: 'Kebocoran', modul: 'D', sembunyi: true, ikon: '<path d="M12 2.7 7 8a7 7 0 1 0 10 0z"/>' },
  { id: 'risiko', kode: 'E', nama: 'Risiko', modul: 'E', ikon: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>' },
  { id: 'tambah', kode: '+', nama: 'Tambah data', pendek: 'Tambah', peran: ['RM_CB', 'ADMIN'],
    ikon: '<path d="M12 5v14M5 12h14"/><rect x="3" y="3" width="18" height="18" rx="2"/>' },
  { id: 'pengaturan', kode: '⚙', nama: 'Pengaturan', peran: ['ADMIN'], ikon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a1.7 1.7 0 0 0-1.6-1H1a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 2.7 9a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3V3a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 15 4.7a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.6 1h.1a2 2 0 1 1 0 4H21a1.7 1.7 0 0 0-1.6 1z"/>' },
  { id: 'jejak', kode: '⎘', nama: 'Jejak akses', peran: ['ADMIN', 'RISK'], ikon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>' },
];

/* Layar lintas rantai dan pemilih rantai hanya muncul bila peran itu memang
   memegang lebih dari satu rantai. Peran yang cuma punya satu tidak perlu memilih. */
const PELAKSANA = ['MANTRI', 'KEPALA_UNIT', 'RM_CABANG', 'CABANG'];
/* Menu pelaksana sengaja pendek (audit 16 Nov 2026). Layar lain tetap ada untuk peran lain;
   hak akses di server tidak berubah karena menu ini. */
const MENU_PERAN = {
  MANTRI: ['beranda', 'kunjungan', 'peta'],
  RM_CABANG: ['kunjungan', 'peta'],
  KEPALA_UNIT: ['kunjungan', 'rekap', 'pemeriksaan', 'kinerja', 'peta'],
  CABANG: ['cabang', 'kunjungan', 'pemeriksaan', 'kinerja', 'akun', 'peta'],
};
const bolehLayar = (l) => {
  const menu = MENU_PERAN[S.saya.peran];
  if (menu) return menu.includes(l.id);
  if (l.pelaksanaSaja || l.sembunyi) return false;
  if (l.periksa) return !!S.saya.bolehPeriksa;
  if (l.direksi && !S.saya.bolehDireksi) return false;
  /* Lintas rantai digantikan halaman direksi bagi peran yang boleh membukanya. */
  if (l.id === 'lintas' && S.saya.bolehDireksi) return false;
  if (l.banyakRantai && (S.saya.jumlahRantai || 1) < 2) return false;
  /* Pelaksana lapangan tetap bisa berpindah rantai lewat tombol di kepala halaman,
     tetapi layar perbandingan antar-rantai bukan pekerjaannya. */
  if (l.bukanPelaksana && PELAKSANA.includes(S.saya.peran)) return false;
  return l.peran ? l.peran.includes(S.saya.peran) : (!l.modul || S.saya.akses[l.modul] !== 'tidak');
};

/* Nama layar yang dibaca peran tertentu: bagi pelaksana, Peta adalah peta wilayahnya sendiri. */
function namaLayar(l) {
  if (S.saya && S.saya.pelaksana) {
    if (l.id === 'peta') return 'Peta wilayah';
    if (l.id === 'kunjungan' && S.saya.peran === 'KEPALA_UNIT') return 'Kunjungan unit';
    if (l.id === 'kunjungan' && S.saya.peran === 'CABANG') return 'Kunjungan cabang';
  }
  /* Kantor wilayah bukan direksi; isinya sama, namanya disesuaikan (audit putaran 2). */
  return l.nama;
}

function gambarMenu() {
  const boleh = LAYAR.filter(bolehLayar);
  $('#menuSide').innerHTML = boleh.map(l => `<button class="nav${l.id === S.layar ? ' on' : ''}" data-l="${l.id}" title="${E(namaLayar(l))}">
    <svg class="i" viewBox="0 0 24 24">${l.ikon}</svg><span>${E(namaLayar(l))}</span></button>`).join('');
  const utama = boleh.length > 5 ? boleh.slice(0, 4) : boleh;
  const sisa = boleh.slice(utama.length);
  $('#menuBawah').innerHTML = utama.map(l => `<button class="${l.id === S.layar ? 'on' : ''}${gayaBank() && l.id === 'kunjungan' ? ' tengah' : ''}" data-l="${l.id}">
    <svg class="i" viewBox="0 0 24 24">${l.ikon}</svg>${E(S.saya.pelaksana && l.id === 'peta' ? 'Peta' : (l.pendek || l.nama.split(' ')[0]))}</button>`).join('')
    + (sisa.length ? `<button id="btnLainnya" class="${sisa.some(l => l.id === S.layar) ? 'on' : ''}">
      <svg class="i" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>Lainnya</button>` : '');
  for (const b of document.querySelectorAll('[data-l]')) b.onclick = () => buka(b.dataset.l);
  const bl = $('#btnLainnya');
  if (bl) bl.onclick = () => {
    const { tutup } = sheet('Layar lain', sisa.map(l => `<button class="btn sec" data-ls="${l.id}" style="width:100%;justify-content:flex-start;margin-bottom:8px">
      <svg class="i" viewBox="0 0 24 24">${l.ikon}</svg>${E(l.nama)}</button>`).join(''));
    for (const b of document.querySelectorAll('[data-ls]')) b.onclick = () => { tutup(); buka(b.dataset.ls); };
  };
}

async function buka(id) {
  const l = LAYAR.find(x => x.id === id);
  if (!l || !bolehLayar(l)) return toast('Peran Anda tidak berhak membuka layar itu', true);
  S.layar = id;
  document.body.classList.toggle('di-beranda', id === 'beranda');
  $('#judulTab').textContent = namaLayar(l);
  gambarMenu();
  $('#isi').innerHTML = '<section class="tab"><div class="empty">Memuat…</div></section>';
  try {
    /* Pelaksana melihat peta wilayahnya sendiri (semua rantai), bukan peta satu rantai. */
    if (id === 'peta' && S.saya.pelaksana) await layar_petaWilayah();
    else await window['layar_' + id]();
  } catch (e) {
    $('#isi').innerHTML = `<section class="tab"><div class="info warn">${E(e.message)}</div></section>`;
  }
  window.scrollTo(0, 0);
}

/* Layar pertama setelah masuk. Pelaksana lapangan langsung ke daftar garapannya;
   peran yang memegang banyak rantai memilih rantainya dulu. */
const LAYAR_AWAL = { MANTRI: 'beranda', KEPALA_UNIT: 'kunjungan', RM_CABANG: 'kunjungan', CABANG: 'cabang' };

function layarAwal() {
  const s = S.saya;
  if (LAYAR_AWAL[s.peran]) return LAYAR_AWAL[s.peran];
  if (s.bolehDireksi) return 'direksi';
  if ((s.jumlahRantai || 1) > 1) return 'rantai';
  return bolehLayar(LAYAR.find(l => l.id === 'ringkasan')) ? 'ringkasan' : LAYAR.find(bolehLayar).id;
}

/* Dipanggil setelah rantai dipindah: perbarui kepala halaman lalu gambar ulang layar. */
async function segarkanRantai(idLayar) {
  S.saya = await api('saya');
  tulisKepalaRantai();
  await buka(idLayar || S.layar);
}

function tulisKepalaRantai() {
  const r = S.saya.rantai;
  const el = $('#rantaiNama');
  if (!el || !r) return;
  el.textContent = r.nama;
  $('#btnRantai').title = `${r.anchor} · ${r.label_status}`;
  /* Pelaksana bekerja dengan daftar gabungan semua rantai, jadi tidak perlu memilih rantai. */
  $('#btnRantai').classList.toggle('hidden', (S.saya.jumlahRantai || 1) < 2 || !!S.saya.pelaksana);
}

async function pilihRantaiSheet() {
  const { isi } = sheet('Pilih rantai distribusi', '<div class="empty">Memuat…</div>');
  const d = await api('daftarRantai');
  isi.innerHTML = `<p class="sumber" style="margin-top:0">Satu rantai berarti satu perusahaan induk (anchor) beserta
    jaringan penjualnya. Pilih satu; semua layar ikut berganti ke rantai itu.</p>
    <div class="grid-rantai" style="grid-template-columns:1fr">${d.kartu.map(kartuRantai).join('')}</div>`;
  for (const b of isi.querySelectorAll('[data-r]')) b.onclick = async () => {
    await api('pilihRantai', b.dataset.r);
    $('#modalWadah').innerHTML = '';
    await segarkanRantai(S.layar === 'rantai' ? 'ringkasan' : S.layar);
    toast('Rantai dipindah');
  };
}

function pasangApp() {
  const s = S.saya;
  $('#namaSaya').textContent = s.nama;
  $('#peranSaya').textContent = `${s.namaPeran || s.peran} · ${s.lingkup}`;
  $('#avatar').textContent = inisial(s.nama);
  document.body.classList.toggle('gaya-bank', gayaBank());
  $('#login').classList.add('hidden');
  $('#app').classList.remove('hidden');
  tulisKepalaRantai();
  $('#btnRantai').onclick = pilihRantaiSheet;
  $('#btnIstilah').onclick = istilahSheet;
  $('#btnSegar').onclick = () => buka(S.layar);
  $('#btnProfil').onclick = profilSheet;
  if (localStorage.getItem('dpp_ciut') === '1') $('#app').classList.add('ciut');
  $('#btnCiut').onclick = () => {
    const ciut = $('#app').classList.toggle('ciut');
    localStorage.setItem('dpp_ciut', ciut ? '1' : '0');
    $('#btnCiut').title = ciut ? 'Lebarkan menu' : 'Perkecil menu';
  };
  buka(layarAwal());
}

function profilSheet() {
  const s = S.saya;
  const NAMA_MODUL = { A: 'Peta', B: 'Prioritas dan kunjungan', C: 'Pencocokan (cocok / tidak cocok)', D: 'Transaksi ke bank lain', E: 'Risiko' };
  const ARTI = { penuh: 'lihat dan isi', agregat: 'hanya jumlah, tanpa nama', tidak: 'tidak boleh' };
  const baris = Object.entries(s.akses).map(([m, t]) => {
    const w = t === 'penuh' ? 'g' : t === 'agregat' ? 'w' : 'n';
    return `<div class="kv"><span class="k">${E(NAMA_MODUL[m] || m)}</span><span class="v"><span class="bdg ${w}">${E(ARTI[t] || t)}</span></span></div>`;
  }).join('');
  const { isi } = sheet('Profil dan hak akses', `
    <div class="card"><div class="kv"><span class="k">Nama</span><span class="v">${E(s.nama)}</span></div>
      <div class="kv"><span class="k">Jabatan</span><span class="v">${E(s.jabatan)}</span></div>
      <div class="kv"><span class="k">Peran</span><span class="v"><b>${E(s.namaPeran || s.peran)}</b></span></div>
      <div class="kv"><span class="k">Wilayah</span><span class="v">${E(s.lingkupRinci || s.lingkup)}</span></div>
      <div class="kv"><span class="k">Rantai yang boleh dilihat</span><span class="v">${angka(s.jumlahRantai)} rantai</span></div></div>
    <h3>Yang boleh dilakukan</h3><div class="card">${baris}</div>
    <p class="sumber">Hak akses ini masih usulan tim, belum ditinjau bagian kepatuhan dan hukum. Data di luar wilayah Anda memang tidak dikirim ke perangkat Anda.</p>
    <button class="btn sec" id="btnKeluar" style="width:100%">Keluar</button>`);
  isi.querySelector('#btnKeluar').onclick = async () => {
    try { await api('keluar'); } catch {}
    localStorage.removeItem('dpp_token'); location.reload();
  };
}

async function mulai() {
  if (S.token) {
    try { S.saya = await api('saya'); return pasangApp(); }
    catch { localStorage.removeItem('dpp_token'); S.token = ''; }
  }
  layarMasuk();
}
