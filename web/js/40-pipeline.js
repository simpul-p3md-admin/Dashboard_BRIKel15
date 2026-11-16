/* Layar Prioritas — untuk kantor wilayah, RM Corporate Banking, dan pimpinan lain.

   Audit 16 Nov 2026: layar ini dulu tujuh layar panjangnya (15 tombol saringan, tiga daftar,
   dua tabel, lalu tabel 60 baris). Pertanyaan kantor wilayah cuma satu: kantor mana kebagian
   berapa, dan mana yang tertinggal. Jadi isinya sekarang satu tabel per kantor; klik baris
   untuk melihat nama-namanya. Saringan dan daftar lengkap ada di balik satu lipatan.

   Pelaksana lapangan (Mantri, Kepala Unit) tidak memakai layar ini: mereka punya layar
   Kunjungan yang menggabungkan semua rantai. */
'use strict';

let saringPrioritas = {};
let kantorTerbuka = null;

const rupiahSingkat = (n) => {
  if (!n) return '—';
  if (n >= 1e9) return 'Rp' + angka(n / 1e9, 1) + ' M';
  if (n >= 1e6) return 'Rp' + angka(n / 1e6, 0) + ' jt';
  return 'Rp' + angka(n);
};

function barisNama(p, i) {
  return `<button class="kj${p.sudah_dikunjungi ? ' sudah' : ''}" data-p="${E(p.id)}">
    <span class="kj-no">${i + 1}</span>
    <span class="kj-isi"><b>${E(p.nama)}</b>
      <span class="kj-sub">${E(p.kode_lapisan)} · ${E(p.wilayah.replace(/^Kabupaten /, 'Kab. '))}</span>
      <span class="kj-alasan">Nilai prioritas ${p.skor ?? '—'} · usaha ${p.lama_usaha ?? '—'} tahun · belanja ${rupiahSingkat(p.nilai_rp)} sebulan</span></span>
    <span class="kj-st">${p.sudah_dikunjungi ? '<span class="bdg g">sudah</span>' : '<span class="bdg n">belum</span>'}</span>
  </button>`;
}

async function layar_pipeline() {
  const d = await api('pipeline', saringPrioritas);
  const agregat = d.tingkat !== 'penuh';
  const s = d.saring || {};
  const disaring = Object.keys(s).length > 0;

  const barisKantor = d.perKantor.map(k => {
    const buka = kantorTerbuka === k.kantor && !agregat;
    const nama = buka ? (d.prospek || []).filter(p => (p.kantor || 'belum ditentukan') === k.kantor)
      .sort((a, b) => Number(a.sudah_dikunjungi) - Number(b.sudah_dikunjungi) || (b.skor ?? -1) - (a.skor ?? -1)).slice(0, 8) : [];
    return `<tr class="${agregat ? '' : 'klik'}${buka ? ' terbuka' : ''}" data-kantor="${E(k.kantor)}">
        <td><b>${E(k.kantor)}</b>${agregat ? '' : `<span class="sub">${buka ? 'tutup' : 'lihat nama'}</span>`}</td>
        <td class="r">${angka(k.jumlah)}</td>
        <td class="r">${angka(k.belum_dikunjungi)}</td>
        <td class="r">${k.lewat ? `<b style="color:var(--bad)">${angka(k.lewat)}</b>` : '0'}</td>
        <td class="r">${angka(k.utama)}</td>
      </tr>${buka ? `<tr class="isi-kantor"><td colspan="5"><div class="kj-daftar">${nama.map(barisNama).join('')}</div>
        ${nama.length === 8 ? '<p class="sumber">Delapan teratas. Daftar lengkap ada di "Saring dan lihat semua" di bawah.</p>' : ''}</td></tr>` : ''}`;
  }).join('');

  const chip = (f, v, label) => `<button class="chip${(s[f] || '') === v ? ' on' : ''}" data-f="${f}" data-v="${E(v)}">${E(label)}</button>`;

  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Prioritas kunjungan</h1>
    ${caraBaca('prioritas', [
      'Satu baris per kantor BRI: berapa calon nasabah ' + d.rantai.nama + ' yang ditanganinya, berapa yang belum didatangi, dan berapa yang sudah terlambat dikunjungi.',
      '"Layak didahulukan" adalah calon nasabah yang belanjanya besar, rutin, dan usahanya sudah lama dibanding usaha sejenis.',
      'Klik satu kantor untuk melihat siapa saja yang perlu didatangi lebih dulu.',
    ])}
    ${kepala(d)}
    ${agregat ? '<p class="ket">Peran Anda melihat jumlah saja, tanpa nama usaha.</p>' : ''}

    <div class="tbl"><table class="tabel-kantor">
      <thead><tr><th>Kantor BRI</th><th class="r">Calon nasabah</th><th class="r">Belum didatangi</th>
        <th class="r">Terlambat dikunjungi</th><th class="r">Layak didahulukan</th></tr></thead>
      <tbody>${barisKantor}</tbody></table></div>

    ${agregat ? '' : `<details class="lk-rinci"${disaring ? ' open' : ''}><summary>Saring dan lihat semua calon nasabah (${d.prospek.length})</summary>
      <div class="saring-baris"><span>Jenis usaha</span>${chip('lapisan', '', 'Semua')}${d.pilihan.lapisan.map(l => chip('lapisan', l.kode, l.kode)).join('')}</div>
      <div class="saring-baris"><span>Status</span><button class="chip${s.belumDikunjungi ? ' on' : ''}" id="fBelum">Hanya yang belum didatangi</button>
        ${disaring ? '<button class="btn sec sm" id="fHapus">Hapus saringan</button>' : ''}</div>
      <div class="kj-daftar">${d.prospek.slice(0, 40).map(barisNama).join('')}</div>
      ${d.prospek.length > 40 ? `<p class="sumber">Menampilkan 40 teratas dari ${d.prospek.length}.</p>` : ''}
    </details>`}

    <p class="sumber">Bobot nilai prioritas (lama usaha ${angka(d.bobot.lama_usaha, 1)}, kerapnya belanja ${angka(d.bobot.frekuensi, 1)}, besarnya belanja ${angka(d.bobot.volume, 1)})
      dan batas waktu kunjungan masih usulan tim, belum diuji di lapangan.</p>
  </section>`;

  for (const tr of document.querySelectorAll('tr[data-kantor].klik')) tr.onclick = () => {
    kantorTerbuka = kantorTerbuka === tr.dataset.kantor ? null : tr.dataset.kantor;
    layar_pipeline();
  };
  for (const el of document.querySelectorAll('[data-p]')) el.onclick = (ev) => { ev.stopPropagation(); kartuPelaku(el.dataset.p); };
  for (const el of document.querySelectorAll('[data-f]')) el.onclick = () => {
    if (el.dataset.v) saringPrioritas[el.dataset.f] = el.dataset.v; else delete saringPrioritas[el.dataset.f];
    layar_pipeline();
  };
  const bBelum = $('#fBelum'), bHapus = $('#fHapus');
  if (bBelum) bBelum.onclick = () => {
    if (saringPrioritas.belumDikunjungi) delete saringPrioritas.belumDikunjungi; else saringPrioritas.belumDikunjungi = 1;
    layar_pipeline();
  };
  if (bHapus) bHapus.onclick = () => { saringPrioritas = {}; layar_pipeline(); };
}
