import { api } from '/js/api.js';

const viewRoot = document.getElementById('viewRoot');
const toastHost = document.getElementById('toastHost');

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function toast(message, type = '') {
  const t = document.createElement('div');
  t.className = `toast ${type}`.trim();
  t.textContent = message;
  toastHost.appendChild(t);
  setTimeout(() => t.remove(), 4200);
}

function errMessage(err) {
  return err?.message || 'Terjadi kesalahan yang tidak diketahui.';
}

const JENIS_LABEL = {
  evaluasi_dosen: 'Evaluasi Dosen',
  kepuasan_fasilitas: 'Kepuasan Fasilitas',
  tracer_study: 'Tracer Study Alumni',
};

function fmtDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch { return iso; }
}

let currentUser = null;

const ROUTE_ORDER = ['beranda', 'kuesioner', 'template', 'daftarTemplate', 'nilai', 'sentimen'];
const NAV_LABEL = {
  beranda: 'Beranda',
  kuesioner: 'Pengisian Kuesioner',
  template: 'Kelola Template',
  daftarTemplate: 'Daftar Template',
  nilai: 'Dashboard Nilai',
  sentimen: 'Analisis Sentimen',
};
const ROLE_ACCESS = {
  beranda: ['dosen', 'mahasiswa'],
  kuesioner: ['mahasiswa'],
  template: ['dosen'],
  daftarTemplate: ['dosen'],
  nilai: ['dosen'],
  sentimen: ['dosen'],
};
const ROLE_LABEL = { dosen: 'Dosen', mahasiswa: 'Mahasiswa' };

async function boot() {
  try {
    const res = await api.me();
    currentUser = res.data;
    renderShell();
  } catch {
    currentUser = null;
    renderAuthGate();
  }
}

const authState = { mode: 'login', role: 'mahasiswa' };

function renderAuthGate() {
  document.getElementById('mainNav').innerHTML = '';
  document.getElementById('userBox').innerHTML = '';

  const loginRoles = ['mahasiswa', 'dosen'];
  const registerRoles = ['mahasiswa', 'dosen'];
  const roles = authState.mode === 'login' ? loginRoles : registerRoles;

  let fields = '';
  if (authState.role === 'mahasiswa') {
    fields = authState.mode === 'register' ? `
      <div class="field"><label>Nama</label><input class="input" id="fNama" placeholder="Nama lengkap"></div>
      <div class="field"><label>Program studi</label><input class="input" id="fProdi" placeholder="Teknik Informatika"></div>
      <div class="field"><label>NIM</label><input class="input" id="fNim" placeholder="Nomor Induk Mahasiswa"></div>` : `
      <div class="field"><label>Nama</label><input class="input" id="fNama" placeholder="Nama lengkap"></div>
      <div class="field"><label>NIM</label><input class="input" id="fNim" placeholder="Nomor Induk Mahasiswa"></div>`;
  } else if (authState.role === 'dosen') {
    fields = authState.mode === 'register' ? `
      <div class="field"><label>Nama</label><input class="input" id="fNama" placeholder="Nama lengkap"></div>
      <div class="field"><label>Program studi</label><input class="input" id="fProdi" placeholder="Teknik Informatika"></div>
      <div class="field"><label>NIDN</label><input class="input" id="fNidn" placeholder="Nomor Induk Dosen Nasional"></div>` : `
      <div class="field"><label>Nama</label><input class="input" id="fNama" placeholder="Nama lengkap"></div>
      <div class="field"><label>NIDN</label><input class="input" id="fNidn" placeholder="Nomor Induk Dosen Nasional"></div>`;
  }

  viewRoot.innerHTML = `
  <div class="auth-shell">
    <div class="auth-card">
      <div class="auth-title">Kuesioner ISB</div>
      <div class="auth-tabs">
        <button class="auth-tab ${authState.mode === 'login' ? 'is-active' : ''}" data-mode="login">Masuk</button>
        <button class="auth-tab ${authState.mode === 'register' ? 'is-active' : ''}" data-mode="register">Daftar</button>
      </div>
      <div class="role-tabs">
        ${roles.map((r) => `<button class="role-tab ${authState.role === r ? 'is-active' : ''}" data-role="${r}">${ROLE_LABEL[r]}</button>`).join('')}
      </div>
      <div id="authFields">${fields}</div>
      <button class="btn btn--primary w-full" id="authSubmit">${authState.mode === 'login' ? 'Masuk' : 'Daftar'}</button>
      <div id="authMsg" class="mt-16"></div>
    </div>
  </div>`;

  viewRoot.querySelectorAll('.auth-tab').forEach((b) => b.addEventListener('click', () => {
    authState.mode = b.dataset.mode; renderAuthGate();
  }));
  viewRoot.querySelectorAll('.role-tab').forEach((b) => b.addEventListener('click', () => {
    authState.role = b.dataset.role; renderAuthGate();
  }));

  document.getElementById('authSubmit').addEventListener('click', async () => {
    const msg = document.getElementById('authMsg');
    msg.innerHTML = '';
    const btn = document.getElementById('authSubmit');
    btn.disabled = true;
    try {
      if (authState.mode === 'register') {
        if (authState.role === 'mahasiswa') {
          const nama = document.getElementById('fNama').value.trim();
          const prodi = document.getElementById('fProdi').value.trim();
          const nim = document.getElementById('fNim').value.trim();
          if (!nama || !prodi || !nim) throw new Error('Nama, program studi, dan NIM wajib diisi.');
          await api.registerMahasiswa({ nama, prodi, nim });
        } else {
          const nama = document.getElementById('fNama').value.trim();
          const prodi = document.getElementById('fProdi').value.trim();
          const nidn = document.getElementById('fNidn').value.trim();
          if (!nama || !prodi || !nidn) throw new Error('Nama, program studi, dan NIDN wajib diisi.');
          await api.registerDosen({ nama, prodi, nidn });
        }
        toast('Registrasi berhasil, silakan masuk.', 'ok');
        authState.mode = 'login';
        renderAuthGate();
        return;
      }

      const payload = { role: authState.role };
      if (authState.role === 'mahasiswa') {
        payload.nama = document.getElementById('fNama').value.trim();
        payload.nim = document.getElementById('fNim').value.trim();
        if (!payload.nama || !payload.nim) throw new Error('Nama dan NIM wajib diisi.');
      } else {
        payload.nama = document.getElementById('fNama').value.trim();
        payload.nidn = document.getElementById('fNidn').value.trim();
        if (!payload.nama || !payload.nidn) throw new Error('Nama dan NIDN wajib diisi.');
      }
      const res = await api.login(payload);
      currentUser = res.data;
      renderShell();
    } catch (err) {
      msg.innerHTML = `<div class="status-banner status-banner--error">${esc(errMessage(err))}</div>`;
    } finally {
      btn.disabled = false;
    }
  });
}

function renderShell() {
  const nav = document.getElementById('mainNav');
  nav.innerHTML = ROUTE_ORDER
    .filter((r) => ROLE_ACCESS[r].includes(currentUser.role))
    .map((r) => `<button class="navlink" data-route="${r}">${NAV_LABEL[r]}</button>`)
    .join('');
  nav.querySelectorAll('.navlink').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.route === 'template') editingTemplate = null;
    navigate(b.dataset.route);
  }));

  document.getElementById('userBox').innerHTML = `
    <span class="user-greeting">Halo, ${esc(currentUser.nama)}</span>
    <button class="btn btn--ghost btn--sm" id="logoutBtn">Keluar</button>`;
  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try { await api.logout(); } catch { /* noop */ }
    currentUser = null;
    renderAuthGate();
  });

  navigate('beranda');
}

const routes = {
  beranda: renderBeranda,
  kuesioner: renderKuesioner,
  template: renderTemplateAdmin,
  daftarTemplate: renderDaftarTemplate,
  nilai: renderNilai,
  sentimen: renderSentimen,
};

function navigate(route) {
  if (!routes[route] || !ROLE_ACCESS[route].includes(currentUser.role)) route = 'beranda';
  document.querySelectorAll('.navlink').forEach((btn) => {
    if (btn.dataset.route === route) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
  });
  document.getElementById('mainNav').classList.remove('is-open');
  viewRoot.innerHTML = '<div class="view"><div class="skeleton" style="height:180px;border-radius:12px;"></div></div>';
  routes[route]();
}

document.getElementById('navBurger').addEventListener('click', () => {
  const nav = document.getElementById('mainNav');
  const open = nav.classList.toggle('is-open');
  document.getElementById('navBurger').setAttribute('aria-expanded', String(open));
});

function renderBeranda() {
  const items = ROUTE_ORDER.filter((r) => r !== 'beranda' && ROLE_ACCESS[r].includes(currentUser.role));
  viewRoot.innerHTML = `
  <div class="view">
    <div class="view-header"><h1>Halo, ${esc(currentUser.nama)}</h1></div>
    ${currentUser.role === 'mahasiswa' ? '<p class="text-soft" style="text-align:center;margin-top:-8px;margin-bottom:18px;">Hallo sahabat amarean</p>' : ''}
    <div class="home-grid">
      ${items.map((r) => `<button class="home-btn" data-route="${r}">${NAV_LABEL[r]}</button>`).join('')}
    </div>
  </div>`;
  viewRoot.querySelectorAll('.home-btn').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.route === 'template') editingTemplate = null;
    navigate(b.dataset.route);
  }));
}

const kState = {
  step: 1, jenisFilter: '', templates: [], selected: null,
  statusChecked: false, sudahMengisi: null, dosenId: '', jawaban: {}, esai: {}, lastResult: null,
};

function resetKState() {
  Object.assign(kState, {
    step: 1, selected: null, statusChecked: false, sudahMengisi: null,
    dosenId: '', jawaban: {}, esai: {}, lastResult: null,
  });
}

function stepperHtml() {
  const labels = ['Pilih Kuesioner', 'Isi Kuesioner', 'Terkirim'];
  return `<div class="stepper">${labels.map((l, i) => {
    const n = i + 1;
    const cls = n === kState.step ? 'is-active' : n < kState.step ? 'is-done' : '';
    return `<div class="step ${cls}"><span class="step__num">${n < kState.step ? '\u2713' : n}</span>${esc(l)}</div>`;
  }).join('')}</div>`;
}

async function renderKuesioner() {
  viewRoot.innerHTML = `
  <div class="view">
    <div class="view-header"><h1>Pengisian kuesioner</h1></div>
    ${stepperHtml()}
    <div id="kBody"></div>
  </div>`;
  renderKBody();
}

async function renderKBody() {
  const body = document.getElementById('kBody');
  if (kState.step === 1) {
    body.innerHTML = `
      <div class="filter-bar">
        ${['', 'evaluasi_dosen', 'kepuasan_fasilitas', 'tracer_study'].map((j) => `
          <button class="btn btn--sm ${kState.jenisFilter === j ? 'btn--primary' : 'btn--ghost'}" data-jenis="${j}">
            ${j ? esc(JENIS_LABEL[j]) : 'Semua Jenis'}
          </button>`).join('')}
      </div>
      <div id="tmplList" class="grid grid-3"><div class="skeleton" style="height:120px;"></div></div>`;
    body.querySelectorAll('[data-jenis]').forEach((b) => b.addEventListener('click', () => {
      kState.jenisFilter = b.dataset.jenis; renderKBody();
    }));
    try {
      const res = await api.listTemplate({ jenis: kState.jenisFilter || undefined, aktif: true });
      kState.templates = res.data || [];
      const list = document.getElementById('tmplList');
      if (!kState.templates.length) {
        list.outerHTML = '<div class="empty-state"><strong>Belum ada kuesioner aktif</strong>Coba lagi nanti.</div>';
        return;
      }
      list.innerHTML = kState.templates.map((t) => `
        <button class="tmpl-pick" data-id="${t.id}">
          <div class="tmpl-pick__top"><h4>${esc(t.judul)}</h4><span class="tag">${esc(JENIS_LABEL[t.jenis] || t.jenis)}</span></div>
          <div class="meta">${esc(t.kode_template)} \u00b7 ${esc(t.semester)} \u00b7 ${t.pertanyaan.length} pertanyaan</div>
        </button>`).join('');
      list.querySelectorAll('.tmpl-pick').forEach((btn) => btn.addEventListener('click', () => {
        kState.selected = kState.templates.find((t) => String(t.id) === btn.dataset.id);
        kState.step = 2;
        renderKuesioner();
      }));
    } catch (err) {
      document.getElementById('tmplList').outerHTML = `<div class="status-banner status-banner--error">${esc(errMessage(err))}</div>`;
    }
    return;
  }

  if (kState.step === 2) {
    const needsDosen = kState.selected.jenis === 'evaluasi_dosen';
    const q = kState.selected.pertanyaan || [];
    body.innerHTML = `
      <div class="card" style="max-width:640px;margin:0 auto;">
        <h3 style="margin-bottom:14px;">${esc(kState.selected.judul)}</h3>
        <div class="field-row">
          <div class="field"><label>NIM</label><div class="mono">${esc(currentUser.nim)}</div></div>
          <div class="field"><label>Tahun Pengajaran</label><div>${esc(kState.selected.semester)}</div></div>
        </div>
        ${needsDosen ? `
        <div class="field">
          <label for="dosenInput">Dosen yang dievaluasi</label>
          <select class="input" id="dosenInput"><option value="">Memuat\u2026</option></select>
          <div id="dosenInfo" class="text-faint mt-8" style="font-size:12.5px;"></div>
        </div>` : ''}
        <div id="statusResult"></div>
        <div id="qList" class="mt-16"></div>
        <div class="flex gap-8 mt-24">
          <button class="btn btn--ghost" id="backTo1">Kembali</button>
          <button class="btn btn--primary" id="submitBtn">Jawaban</button>
        </div>
      </div>`;
    document.getElementById('backTo1').addEventListener('click', () => { kState.step = 1; renderKuesioner(); });

    let dosenData = [];
    if (needsDosen) {
      api.listDosen().then((res) => {
        const sel = document.getElementById('dosenInput');
        if (!sel) return;
        dosenData = res.data || [];
        sel.innerHTML = dosenData.length
          ? `<option value="">\u2014 pilih dosen \u2014</option>${dosenData.map((d) => `<option value="${d.id}">${esc(d.nama)} \u00b7 ${esc(d.prodi)}</option>`).join('')}`
          : '<option value="">Belum ada data dosen</option>';
        sel.addEventListener('change', () => {
          const dosenInfo = document.getElementById('dosenInfo');
          const dosen = dosenData.find((d) => String(d.id) === sel.value);
          dosenInfo.textContent = dosen ? `Mengevaluasi: ${dosen.nama} (${dosen.prodi})` : '';
        });
      }).catch((err) => {
        const sel = document.getElementById('dosenInput');
        if (sel) sel.innerHTML = '<option value="">Gagal memuat</option>';
        toast(errMessage(err), 'error');
      });
    }

    const qList = document.getElementById('qList');
    qList.innerHTML = q.map((item, i) => {
      if (item.tipe === 'likert') {
        const skala = item.skala || 5;
        return `<div class="question-block">
          <div class="question-block__label"><span class="question-block__idx">Q${i + 1}</span>${esc(item.teks)}</div>
          <div class="likert" data-qid="${esc(item.id)}">
            ${Array.from({ length: skala }, (_, n) => n + 1).map((n) => `<button type="button" class="likert__opt" data-val="${n}">${n}</button>`).join('')}
          </div>
        </div>`;
      }
      return `<div class="question-block">
        <div class="question-block__label"><span class="question-block__idx">Q${i + 1}</span>${esc(item.teks)}</div>
        <textarea class="input" data-esai="${esc(item.id)}" placeholder="Tulis tanggapanmu\u2026"></textarea>
      </div>`;
    }).join('') || '<div class="empty-state"><strong>Kuesioner ini belum punya pertanyaan</strong>Hubungi dosen pembuatnya.</div>';

    qList.querySelectorAll('.likert').forEach((group) => {
      group.addEventListener('click', (e) => {
        const opt = e.target.closest('.likert__opt');
        if (!opt) return;
        group.querySelectorAll('.likert__opt').forEach((o) => o.classList.remove('is-selected'));
        opt.classList.add('is-selected');
        kState.jawaban[group.dataset.qid] = Number(opt.dataset.val);
      });
    });
    qList.querySelectorAll('[data-esai]').forEach((ta) => {
      ta.addEventListener('input', () => { kState.esai[ta.dataset.esai] = ta.value; });
    });

    const submitBtn = document.getElementById('submitBtn');
    const statusResult = document.getElementById('statusResult');

    api.cekStatus(kState.selected.id).then((res) => {
      kState.sudahMengisi = res.data.sudahMengisi;
      if (kState.sudahMengisi) {
        statusResult.innerHTML = '<div class="status-banner status-banner--warn mt-16">Kamu sudah mengisi kuesioner ini semester ini.</div>';
        submitBtn.disabled = true;
      }
    }).catch(() => { /* biarkan submit yang menangani kalau gagal cek status */ });

    submitBtn.addEventListener('click', async () => {
      if (!q.length) { toast('Kuesioner ini belum punya pertanyaan.', 'error'); return; }
      if (needsDosen && !document.getElementById('dosenInput').value) { toast('Dosen wajib dipilih.', 'error'); return; }
      kState.dosenId = needsDosen ? document.getElementById('dosenInput').value : '';

      const likertQuestions = q.filter((x) => x.tipe === 'likert');
      const missing = likertQuestions.filter((x) => kState.jawaban[x.id] === undefined);
      if (missing.length) { toast('Semua pertanyaan skala wajib dijawab.', 'error'); return; }

      const esaiTexts = q.filter((x) => x.tipe === 'esai')
        .map((x) => (kState.esai[x.id] || '').trim()).filter(Boolean);
      const komentarTeks = esaiTexts.join('\n\n') || null;

      const payload = { templateId: kState.selected.id, jawaban: kState.jawaban, komentarTeks };
      if (needsDosen) payload.dosenId = Number(kState.dosenId);

      submitBtn.disabled = true; submitBtn.textContent = 'Mengirim\u2026';
      try {
        const res = await api.submitJawaban(payload);
        kState.lastResult = res.data;
        kState.step = 3;
        renderKuesioner();
      } catch (err) {
        toast(errMessage(err), 'error');
        submitBtn.disabled = false; submitBtn.textContent = 'Jawaban';
      }
    });
    return;
  }

  if (kState.step === 3) {
    body.innerHTML = `
      <div class="seal-confirm">
        <h3>Jawaban tersimpan</h3>
        <p class="text-soft">Jawabanmu tersimpan dengan token acak, tidak tertaut ke NIM.</p>
        <div class="token">token: ${esc(kState.lastResult?.respondentToken)}</div>
        <button class="btn btn--primary mt-16" id="resetBtn">Isi Kuesioner Lain</button>
      </div>`;
    document.getElementById('resetBtn').addEventListener('click', () => { resetKState(); renderKuesioner(); });
  }
}

let qBuilderRows = [];
let qIdCounter = 0;
let editingTemplate = null;

function newQRow(overrides = {}) {
  qIdCounter += 1;
  return { key: `r${qIdCounter}`, id: overrides.id || `q${qBuilderRows.length + 1}`, teks: overrides.teks || '', tipe: overrides.tipe || 'likert', skala: overrides.skala || 5 };
}

function qBuilderHtml() {
  return qBuilderRows.map((row, i) => `
    <div class="qrow" data-key="${row.key}">
      <div class="qrow__idx">Q${i + 1}</div>
      <input class="input qb-teks" placeholder="Teks pertanyaan\u2026" value="${esc(row.teks)}">
      <select class="input qb-tipe">
        <option value="likert" ${row.tipe === 'likert' ? 'selected' : ''}>Skala (likert)</option>
        <option value="esai" ${row.tipe === 'esai' ? 'selected' : ''}>Esai</option>
      </select>
      <input class="input qb-skala" type="number" min="2" max="10" value="${row.skala}" ${row.tipe === 'esai' ? 'disabled placeholder="\u2014"' : ''}>
      <button type="button" class="qrow__remove" title="Hapus pertanyaan">&times;</button>
    </div>`).join('');
}

function bindQBuilder(container, onChange) {
  container.querySelectorAll('.qrow').forEach((rowEl) => {
    const row = qBuilderRows.find((r) => r.key === rowEl.dataset.key);
    rowEl.querySelector('.qb-teks').addEventListener('input', (e) => { row.teks = e.target.value; });
    rowEl.querySelector('.qb-tipe').addEventListener('change', (e) => { row.tipe = e.target.value; onChange(); });
    const skalaInput = rowEl.querySelector('.qb-skala');
    skalaInput.addEventListener('input', (e) => { row.skala = Number(e.target.value) || 5; });
    rowEl.querySelector('.qrow__remove').addEventListener('click', () => {
      qBuilderRows = qBuilderRows.filter((r) => r.key !== row.key);
      onChange();
    });
  });
}

async function renderTemplateAdmin() {
  const isEdit = !!editingTemplate;
  qBuilderRows = isEdit
    ? (Array.isArray(editingTemplate.pertanyaan) ? editingTemplate.pertanyaan : []).map((p) => newQRow(p))
    : [newQRow({ id: 'q1', tipe: 'likert' }), newQRow({ id: 'q2', tipe: 'esai' })];

  viewRoot.innerHTML = `
  <div class="view">
    <div class="view-header"><h1>${isEdit ? 'Edit kuesioner' : 'Kelola template'}</h1></div>
    <div class="card" style="max-width:640px;margin:0 auto;">
      <h3 class="section-title" style="font-size:17px;margin-bottom:14px;">${isEdit ? 'Edit Pertanyaan' : 'Buat Kuesioner'}</h3>
      ${isEdit ? '<div class="status-banner status-banner--info">Kode, semester, jenis, dan judul tidak bisa diubah di sini — hanya daftar pertanyaan.</div>' : ''}
      <div class="field-row">
        <div class="field"><label>Kode template</label><input class="input" id="fKode" placeholder="EVDSN-2026-2" value="${isEdit ? esc(editingTemplate.kode_template) : ''}" ${isEdit ? 'disabled' : ''}></div>
        <div class="field"><label>Semester</label><input class="input" id="fSemester" placeholder="Ganjil-2026" value="${isEdit ? esc(editingTemplate.semester) : ''}" ${isEdit ? 'disabled' : ''}></div>
      </div>
      <div class="field">
        <label>Jenis kuesioner</label>
        <select class="input" id="fJenis" ${isEdit ? 'disabled' : ''}>
          <option value="evaluasi_dosen" ${isEdit && editingTemplate.jenis === 'evaluasi_dosen' ? 'selected' : ''}>Evaluasi Dosen</option>
          <option value="kepuasan_fasilitas" ${isEdit && editingTemplate.jenis === 'kepuasan_fasilitas' ? 'selected' : ''}>Kepuasan Fasilitas</option>
          <option value="tracer_study" ${isEdit && editingTemplate.jenis === 'tracer_study' ? 'selected' : ''}>Tracer Study Alumni</option>
        </select>
      </div>
      <div class="field"><label>Judul</label><input class="input" id="fJudul" placeholder="Evaluasi Dosen Semester Ganjil 2026" value="${isEdit ? esc(editingTemplate.judul) : ''}" ${isEdit ? 'disabled' : ''}></div>

      <div class="field">
        <label>Daftar pertanyaan</label>
        <div id="qBuilder"></div>
        <button type="button" class="btn btn--ghost btn--sm mt-8" id="addQRow" style="align-self:flex-start;">+ Tambah pertanyaan</button>
      </div>
      <div class="flex gap-8 mt-16">
        ${isEdit ? '<button type="button" class="btn btn--ghost" id="cancelEditBtn">Batal</button>' : ''}
        <button type="button" class="btn btn--primary ${isEdit ? '' : 'w-full'}" id="createTmplBtn">${isEdit ? 'Simpan Perubahan' : 'Buat Kuesioner'}</button>
      </div>
    </div>
  </div>`;

  const qBuilderEl = document.getElementById('qBuilder');
  function refreshBuilder() {
    try {
      qBuilderEl.innerHTML = qBuilderHtml();
      bindQBuilder(qBuilderEl, refreshBuilder);
    } catch (err) {
      console.error('Gagal membangun daftar pertanyaan:', err);
    }
  }
  refreshBuilder();
  document.getElementById('addQRow').addEventListener('click', () => { qBuilderRows.push(newQRow()); refreshBuilder(); });

  if (isEdit) {
    document.getElementById('cancelEditBtn').addEventListener('click', () => {
      editingTemplate = null;
      renderTemplateAdmin();
    });
  }

  document.getElementById('createTmplBtn').addEventListener('click', async () => {
    const pertanyaan = qBuilderRows.map((r) => {
      const item = { id: r.id, teks: r.teks.trim(), tipe: r.tipe };
      if (r.tipe === 'likert') item.skala = r.skala;
      return item;
    });
    if (pertanyaan.some((p) => !p.teks)) { toast('Semua teks pertanyaan wajib diisi.', 'error'); return; }

    const btn = document.getElementById('createTmplBtn');

    if (isEdit) {
      btn.disabled = true; btn.textContent = 'Menyimpan\u2026';
      try {
        await api.perbaruiPertanyaan(editingTemplate.id, pertanyaan);
        toast('Pertanyaan berhasil diperbarui.', 'ok');
        editingTemplate = null;
        navigate('daftarTemplate');
      } catch (err) {
        toast(errMessage(err), 'error');
        btn.disabled = false; btn.textContent = 'Simpan Perubahan';
      }
      return;
    }

    const kode_template = document.getElementById('fKode').value.trim();
    const semester = document.getElementById('fSemester').value.trim();
    const jenis = document.getElementById('fJenis').value;
    const judul = document.getElementById('fJudul').value.trim();
    if (!kode_template || !semester || !judul) { toast('Kode, semester, dan judul wajib diisi.', 'error'); return; }

    btn.disabled = true; btn.textContent = 'Menyimpan\u2026';
    try {
      await api.buatTemplate({ kode_template, jenis, semester, judul, pertanyaan });
      toast('Template berhasil dibuat.', 'ok');
      document.getElementById('fKode').value = '';
      document.getElementById('fSemester').value = '';
      document.getElementById('fJudul').value = '';
      qBuilderRows = [newQRow({ id: 'q1', tipe: 'likert' }), newQRow({ id: 'q2', tipe: 'esai' })];
      refreshBuilder();
    } catch (err) {
      toast(errMessage(err), 'error');
    } finally {
      btn.disabled = false; btn.textContent = 'Buat Kuesioner';
    }
  });
}

async function renderDaftarTemplate() {
  viewRoot.innerHTML = `
  <div class="view">
    <div class="view-header"><h1>Daftar template</h1></div>
    <div class="card card--flush">
      <div style="padding:22px 22px 0;">
        <div class="filter-bar mt-16">
          <select class="input" id="lJenis"><option value="">Semua jenis</option>
            <option value="evaluasi_dosen">Evaluasi Dosen</option>
            <option value="kepuasan_fasilitas">Kepuasan Fasilitas</option>
            <option value="tracer_study">Tracer Study</option>
          </select>
          <input class="input" id="lSemester" placeholder="Semester">
          <select class="input" id="lAktif"><option value="">Semua status</option><option value="true">Aktif</option><option value="false">Nonaktif</option></select>
          <button class="btn btn--ghost btn--sm" id="lReload">Muat ulang</button>
        </div>
      </div>
      <div id="tmplAdminList"></div>
    </div>
  </div>`;

  document.getElementById('lReload').addEventListener('click', loadTmplAdminList);
  loadTmplAdminList();
}

async function loadTmplAdminList() {
  const listEl = document.getElementById('tmplAdminList');
  listEl.innerHTML = '<div style="padding:22px;"><div class="skeleton" style="height:60px;margin-bottom:10px;"></div><div class="skeleton" style="height:60px;"></div></div>';
  const jenis = document.getElementById('lJenis').value || undefined;
  const semester = document.getElementById('lSemester').value.trim() || undefined;
  const aktifRaw = document.getElementById('lAktif').value;
  const aktif = aktifRaw === '' ? undefined : aktifRaw === 'true';
  try {
    const res = await api.listTemplate({ jenis, semester, aktif });
    const data = res.data || [];
    if (!data.length) {
      listEl.innerHTML = '<div style="padding:22px;"><div class="empty-state"><strong>Tidak ada template</strong></div></div>';
      return;
    }
    listEl.innerHTML = data.map((t) => `
      <div class="tmpl-row">
        <div class="tmpl-row__top">
          <div>
            <div class="tmpl-row__title">${esc(t.judul)}</div>
            <div class="tmpl-row__meta">
              <span class="mono">${esc(t.kode_template)}</span>
              <span class="tag">${esc(JENIS_LABEL[t.jenis] || t.jenis)}</span>
              <span>${esc(t.semester)}</span>
              <span class="tag ${t.aktif ? 'tag--pos' : 'tag--neg'}">${t.aktif ? 'aktif' : 'nonaktif'}</span>
              <span>${t.pertanyaan.length} pertanyaan</span>
            </div>
          </div>
          <div class="tmpl-row__actions">
            <button class="btn btn--ghost btn--sm" data-view="${t.id}">Lihat JSON</button>
            <button class="btn btn--ghost btn--sm" data-edit="${t.id}">Edit</button>
            <button class="btn btn--danger btn--sm" data-delete="${t.id}">Hapus</button>
          </div>
        </div>
        <div class="tmpl-json" id="json-${t.id}"><code class="codeblock">${esc(JSON.stringify(t.pertanyaan, null, 2))}</code></div>
      </div>`).join('');

    listEl.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
      document.getElementById(`json-${b.dataset.view}`).classList.toggle('is-open');
    }));

    listEl.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const t = data.find((x) => String(x.id) === b.dataset.edit);
      editingTemplate = t;
      navigate('template');
    }));

    listEl.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', async () => {
      const t = data.find((x) => String(x.id) === b.dataset.delete);
      const konfirmasi = confirm(`Hapus kuesioner "${t.judul}"? Semua jawaban mahasiswa yang sudah masuk untuk kuesioner ini juga akan ikut terhapus. Tindakan ini tidak bisa dibatalkan.`);
      if (!konfirmasi) return;
      try {
        await api.hapusTemplate(t.id);
        toast('Template berhasil dihapus.', 'ok');
        loadTmplAdminList();
      } catch (err) {
        toast(errMessage(err), 'error');
      }
    }));
  } catch (err) {
    listEl.innerHTML = `<div style="padding:22px;"><div class="status-banner status-banner--error">${esc(errMessage(err))}</div></div>`;
  }
}

async function renderNilai() {
  viewRoot.innerHTML = `
  <div class="view">
    <div class="view-header"><h1>Dashboard nilai</h1></div>
    <div class="card" style="max-width:420px;margin:0 auto;">
      <h3 class="section-title" style="font-size:16px;margin-bottom:14px;">Nilai kamu</h3>
      <div class="field">
        <label for="rTemplateId">Pilih kuesioner evaluasi dosen</label>
        <select class="input" id="rTemplateId"><option value="">Memuat\u2026</option></select>
      </div>
      <button class="btn btn--primary w-full" id="rLoadBtn">Muat Nilai</button>
    </div>
    <div id="rResult" class="mt-24"></div>
  </div>`;

  const sel = document.getElementById('rTemplateId');
  try {
    const res = await api.listTemplate({ jenis: 'evaluasi_dosen' });
    const data = res.data || [];
    sel.innerHTML = data.length
      ? `<option value="">\u2014 pilih kuesioner \u2014</option>${data.map((t) => `<option value="${t.id}">${esc(t.kode_template)} \u00b7 ${esc(t.judul)} (${esc(t.semester)})</option>`).join('')}`
      : '<option value="">Belum ada kuesioner evaluasi dosen</option>';
  } catch (err) {
    sel.innerHTML = '<option value="">Gagal memuat daftar kuesioner</option>';
    toast(errMessage(err), 'error');
  }

  document.getElementById('rLoadBtn').addEventListener('click', async () => {
    const templateId = document.getElementById('rTemplateId').value;
    const box = document.getElementById('rResult');
    if (!templateId) { toast('Pilih kuesioner terlebih dahulu.', 'error'); return; }
    box.innerHTML = '<div class="skeleton" style="height:80px;"></div>';
    try {
      const res = await api.ratingDosen(currentUser.id, templateId);
      const d = res.data;
      box.innerHTML = `
        <div class="big-num">${Number(d.rata_rata || 0).toFixed(2)}</div>
        <p class="text-faint mt-8">dari ${d.total_respons || 0} respons \u00b7 semester ${esc(d.semester || '\u2014')}</p>
        <span class="tag ${d.sumber === 'cache' ? 'tag--gold' : ''} mt-16" style="display:inline-flex;">sumber: ${esc(d.sumber || 'db')}</span>`;
    } catch (err) {
      box.innerHTML = `<div class="status-banner status-banner--error">${esc(errMessage(err))}</div>`;
    }
  });
}

async function renderSentimen() {
  viewRoot.innerHTML = `
  <div class="view">
    <div class="view-header"><h1>Analisis sentimen</h1></div>
    <div class="card" style="max-width:420px;margin:0 auto;">
      <div class="field">
        <label for="stTemplateId">Pilih kuesioner</label>
        <select class="input" id="stTemplateId"><option value="">Memuat\u2026</option></select>
      </div>
      <button class="btn btn--primary" id="stLoadBtn">Muat Ringkasan</button>
    </div>
    <div id="sentBody" class="mt-24"></div>

    <div class="card mt-24" style="max-width:460px;margin:0 auto;">
      <h3 class="section-title" style="font-size:15px;margin-bottom:4px;">Kelompokkan komentar otomatis</h3>
      <p class="text-faint" style="font-size:12px;margin-bottom:14px;">Vector search: komentar dikelompokkan berdasar kemiripan makna (cosine similarity), bukan kata kunci yang sama persis.</p>
      <div class="field">
        <label for="clTemplateId">Pilih kuesioner</label>
        <select class="input" id="clTemplateId"><option value="">Memuat\u2026</option></select>
      </div>
      <div class="field"><label>Jumlah klaster (k)</label><input class="input" id="clK" type="number" min="2" max="8" value="3"></div>
      <button class="btn btn--primary" id="clLoadBtn">Kelompokkan Komentar</button>
    </div>
    <div id="clusterBody" class="mt-16"></div>
  </div>`;

  try {
    const res = await api.listTemplate({});
    const data = res.data || [];
    const optionsHtml = data.length
      ? `<option value="">\u2014 pilih kuesioner \u2014</option>${data.map((t) => `<option value="${t.id}">${esc(t.kode_template)} \u00b7 ${esc(t.judul)} (${esc(t.semester)})</option>`).join('')}`
      : '<option value="">Belum ada kuesioner</option>';
    document.getElementById('stTemplateId').innerHTML = optionsHtml;
    document.getElementById('clTemplateId').innerHTML = optionsHtml;
  } catch (err) {
    document.getElementById('stTemplateId').innerHTML = '<option value="">Gagal memuat</option>';
    document.getElementById('clTemplateId').innerHTML = '<option value="">Gagal memuat</option>';
    toast(errMessage(err), 'error');
  }

  document.getElementById('stLoadBtn').addEventListener('click', async () => {
    const templateId = document.getElementById('stTemplateId').value;
    if (!templateId) { toast('Pilih kuesioner terlebih dahulu.', 'error'); return; }
    await loadSentimenSummary(templateId);
  });

  document.getElementById('clLoadBtn').addEventListener('click', async () => {
    const templateId = document.getElementById('clTemplateId').value;
    const k = document.getElementById('clK').value || 3;
    if (!templateId) { toast('Pilih kuesioner terlebih dahulu.', 'error'); return; }
    await loadClusterKomentar(templateId, k);
  });
}

async function loadSentimenSummary(templateId) {
  const body = document.getElementById('sentBody');
  body.innerHTML = '<div class="skeleton" style="height:160px;"></div>';
  try {
    const res = await api.ringkasanSentimen(templateId);
    const rows = res.data || [];
    if (!rows.length) {
      body.innerHTML = '<div class="empty-state"><strong>Belum ada komentar</strong></div>';
      return;
    }
    const byKategori = {};
    rows.forEach((r) => {
      const k = r.sentimen_kategori || 'umum';
      byKategori[k] = byKategori[k] || {};
      byKategori[k][r.sentimen_label] = r.jumlah;
    });

    body.innerHTML = `
      <div class="grid grid-3">
        ${Object.entries(byKategori).map(([kategori, labels]) => {
          const total = Object.values(labels).reduce((a, b) => a + b, 0) || 1;
          return `<div class="card">
            <h3 style="font-size:15px;margin-bottom:14px;text-transform:capitalize;">${esc(kategori)}</h3>
            ${['positif', 'netral', 'negatif'].map((lbl) => {
              const jumlah = labels[lbl] || 0;
              const pct = Math.round((jumlah / total) * 100);
              return `<div class="sent-row"><span class="label">${lbl}</span><div class="sent-track"><div class="sent-fill ${lbl}" style="width:${pct}%"></div></div><span class="count">${jumlah}</span></div>`;
            }).join('')}
            ${kategori !== 'umum' ? `<button class="btn btn--ghost btn--sm mt-8" data-kategori="${esc(kategori)}">Lihat keluhan negatif</button>` : ''}
          </div>`;
        }).join('')}
      </div>
      <div id="complaintBox" class="mt-24"></div>`;

    body.querySelectorAll('[data-kategori]').forEach((btn) => btn.addEventListener('click', () => {
      loadKeluhanNegatif(templateId, btn.dataset.kategori);
    }));
  } catch (err) {
    body.innerHTML = `<div class="status-banner status-banner--error">${esc(errMessage(err))}</div>`;
  }
}

async function loadKeluhanNegatif(templateId, kategori) {
  const box = document.getElementById('complaintBox');
  box.innerHTML = '<div class="skeleton" style="height:100px;"></div>';
  try {
    const res = await api.keluhanNegatif(templateId, kategori);
    const rows = res.data || [];
    box.innerHTML = `
      <h3 class="section-title" style="font-size:16px;margin-bottom:12px;">Keluhan negatif \u00b7 <span style="text-transform:capitalize;">${esc(kategori)}</span></h3>
      ${!rows.length ? '<div class="empty-state"><strong>Tidak ada keluhan negatif</strong></div>' : `
      <div class="grid grid-2">
        ${rows.map((r) => `
          <div class="card complaint-card">
            <div class="complaint-card__meta"><span class="tag tag--neg">negatif</span><span class="text-faint mono">#${r.id}</span></div>
            <p class="complaint-card__text">"${esc(r.komentar_teks)}"</p>
            <div class="flex between center"><span class="text-faint" style="font-size:11.5px;">${fmtDate(r.dikirim_pada)}</span>
            <button class="btn btn--ghost btn--sm" data-mirip="${r.id}">Cari komentar mirip</button></div>
            <div class="mirip-box" id="mirip-${r.id}"></div>
          </div>`).join('')}
      </div>`}`;
    box.querySelectorAll('[data-mirip]').forEach((btn) => btn.addEventListener('click', () => loadKomentarMirip(btn.dataset.mirip)));
  } catch (err) {
    box.innerHTML = `<div class="status-banner status-banner--error">${esc(errMessage(err))}</div>`;
  }
}

async function loadKomentarMirip(responseId) {
  const box = document.getElementById(`mirip-${responseId}`);
  box.innerHTML = '<div class="skeleton mt-8" style="height:40px;"></div>';
  try {
    const res = await api.komentarMirip(responseId);
    const { mirip } = res.data;
    if (!mirip || !mirip.length) {
      box.innerHTML = '<p class="text-faint mt-8" style="font-size:12.5px;">Tidak ada komentar lain yang mirip.</p>';
      return;
    }
    box.innerHTML = `<div class="mt-8">${mirip.map((m) => `
      <div class="similar-item">
        <div style="flex:2;font-size:12.5px;">"${esc(m.komentar_teks)}"</div>
        <div class="bar"><span style="width:${Math.round(m.similarity * 100)}%"></span></div>
        <div class="score">${(m.similarity * 100).toFixed(0)}%</div>
      </div>`).join('')}</div>`;
  } catch (err) {
    box.innerHTML = `<p class="text-faint mt-8">${esc(errMessage(err))}</p>`;
  }
}

async function loadClusterKomentar(templateId, k) {
  const box = document.getElementById('clusterBody');
  box.innerHTML = '<div class="skeleton" style="height:120px;"></div>';
  try {
    const res = await api.clusterKomentar(templateId, k);
    const d = res.data;
    if (!d.cukupData) {
      box.innerHTML = `<div class="empty-state"><strong>Komentar belum cukup</strong>Ada ${d.totalKomentar} komentar, minimal ${d.kDiminta} untuk membentuk ${d.kDiminta} klaster. Kecilkan nilai k atau tunggu lebih banyak jawaban masuk.</div>`;
      return;
    }
    box.innerHTML = `
      <div class="grid grid-3">
        ${d.klaster.map((c) => `
          <div class="card">
            <div class="flex between center mt-8" style="margin-bottom:10px;">
              <h4 style="font-size:13.5px;">Klaster ${c.klaster + 1}</h4>
              <span class="tag">${c.jumlah} komentar</span>
            </div>
            ${c.komentar.slice(0, 4).map((it) => `
              <div style="padding:7px 0;border-top:1px solid var(--line-soft);font-size:12px;">
                <span class="tag ${it.sentimen === 'negatif' ? 'tag--neg' : it.sentimen === 'positif' ? 'tag--pos' : 'tag--neu'}" style="margin-bottom:5px;">${esc(it.sentimen || 'netral')}</span>
                <p style="margin-top:5px;">"${esc(it.komentarTeks)}"</p>
              </div>`).join('')}
            ${c.komentar.length > 4 ? `<p class="text-faint mt-8" style="font-size:11px;">+${c.komentar.length - 4} komentar lain di klaster ini</p>` : ''}
          </div>`).join('')}
      </div>`;
  } catch (err) {
    box.innerHTML = `<div class="status-banner status-banner--error">${esc(errMessage(err))}</div>`;
  }
}

boot();